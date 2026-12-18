-- Bước 07 (đợt 2, thiết kế 18/12/2026 "Chốt, làm đi"): trang Khách có sẵn 3 danh sách + nhắc gọi xác nhận khách từng không đến.
-- Không đổi bảng, không đổi dữ liệu (chỉ thêm 1 chỉ mục cho nhanh). Chạy lại nhiều lần không sao.
-- "Không đến" đếm theo PHIẾU (người duyệt 19/12): phiếu có box bị nhả 'vang' mà không box nào của phiếu có khách vào (ngồi / đã về);
--   phiếu 2–3 box cùng bị nhả là 1 lần; đoàn đặt 2 box chỉ ngồi 1 box (box kia tự nhả) không tính. Lượt huỷ không tính.

-- Tìm các lượt của một khách cho nhanh (thẻ khách, 3 danh sách, số lần không đến trên bảng box)
create index if not exists visits_customer_idx on public.visits (customer_id);

-- Số lần khách không đến (theo phiếu, như trên). Lượt không có phiếu (dữ liệu cũ) tính riêng từng lượt.
create or replace function public.app__no_shows(p_cid text) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct coalesce(v.booking_id, v.id))::int from visits v
  where v.customer_id = p_cid and v.status = 'vang'
    and not (v.booking_id is not null and exists (select 1 from visits y where y.booking_id = v.booking_id and y.status in ('ngoi', 've')))
$$;

-- Thẻ một khách, dùng chung cho Tìm khách và 3 danh sách: khách · 15 lượt gần nhất (trang chỉ hiện 15; khách quen lâu năm không làm nặng trang)
--   · số lần đến · số lần không đến · box hay ngồi · ngày tạo
create or replace function public.app__customer_card(c public.customers) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'customer', jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'tiktok', c.tiktok),
    'visits', coalesce((select jsonb_agg(app__visit_json(v) order by coalesce(v.in_at, app__vn_ts(v.biz_date, coalesce(v.start_min, 0))) desc)
                        from visits v
                        where v.id in (select x.id from visits x where x.customer_id = c.id
                                       order by coalesce(x.in_at, app__vn_ts(x.biz_date, coalesce(x.start_min, 0))) desc, x.id limit 15)), '[]'::jsonb),
    'visitsCount', (select count(*) from visits v where v.customer_id = c.id and v.status in ('ngoi', 've')),
    'noShows', app__no_shows(c.id),
    'topBox', (select b.name from visits v join boxes b on b.id = v.box_id where v.customer_id = c.id and v.status in ('ngoi', 've')
               group by b.name order by count(*) desc limit 1),
    'createdAt', app__ms(c.created_at))
$$;

-- Tìm khách: như cũ (tên / SĐT / TikTok, tối đa 20), thẻ khách lấy từ hàm chung (thêm createdAt)
create or replace function public.app_customers_find(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q text := app__fold(trim(coalesce(p_q, ''))); d text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g');
begin
  perform app__need();
  if length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(app__customer_card(c))
    from customers c
    where c.id in (select x.id from customers x
                   where app__fold(x.name) like '%' || q || '%' or (length(d) >= 3 and x.phone like '%' || d || '%')
                      or (x.tiktok <> '' and app__fold(x.tiktok) like '%' || ltrim(q, '@') || '%')
                   limit 20)), '[]'::jsonb);
end $$;

-- Ba danh sách của trang Khách, mỗi danh sách tối đa 30:
--   moi   = khách tạo trong 7 ngày, mới nhất trước
--   nhieu = khách đã đến (ngồi / đã về) nhiều lần nhất trước; bằng nhau thì người đến gần đây hơn lên trước
--   vang  = khách từng không đến (đếm theo phiếu, app__no_shows), nhiều lần nhất trước; bằng nhau thì người vắng gần đây hơn lên trước
create or replace function public.app_customers_lists() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform app__need();
  return jsonb_build_object(
    'moi', coalesce((select jsonb_agg(app__customer_card(c) order by c.created_at desc, c.id)
                     from customers c
                     where c.id in (select x.id from customers x where x.created_at >= now() - interval '7 days'
                                    order by x.created_at desc, x.id limit 30)), '[]'::jsonb),
    'nhieu', coalesce((select jsonb_agg(app__customer_card(c) order by t.n desc, t.last desc, c.id)
                       from (select v.customer_id, count(*) n, max(coalesce(v.in_at, app__vn_ts(v.biz_date, coalesce(v.start_min, 0)))) last
                             from visits v where v.status in ('ngoi', 've') and v.customer_id is not null
                             group by v.customer_id order by 2 desc, 3 desc, 1 limit 30) t
                       join customers c on c.id = t.customer_id), '[]'::jsonb),
    'vang', coalesce((select jsonb_agg(app__customer_card(c) order by t.n desc, t.last desc, c.id)
                      from (select g.customer_id, g.n, g.last from (
                              select v.customer_id, app__no_shows(v.customer_id) n, max(app__vn_ts(v.biz_date, coalesce(v.start_min, 0))) last
                              from visits v where v.status = 'vang' and v.customer_id is not null group by v.customer_id) g
                            where g.n > 0 order by 2 desc, 3 desc, 1 limit 30) t
                      join customers c on c.id = t.customer_id), '[]'::jsonb));
end $$;

-- Bảng box: như tệp 03, mỗi khách thêm noShows (số lần không đến) để hiện dấu và nhắc gọi xác nhận
create or replace function public.app_snapshot(p_date date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare vs jsonb;
begin
  perform app__need();
  perform app__tick();
  select coalesce(jsonb_agg(app__visit_json(v)), '[]'::jsonb) into vs from visits v where v.biz_date = p_date or v.status = 'ngoi';
  return jsonb_build_object(
    'settings', app__settings_json(),
    'boxes', app__boxes_json(true),
    'customers', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'tiktok', c.tiktok,
                             'noShows', app__no_shows(c.id))) from customers c
                           where c.id in (select customer_id from visits where biz_date = p_date or status = 'ngoi')), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'customerId', k.customer_id, 'date', k.biz_date, 'startMin', k.start_min,
                           'durMin', k.dur_min, 'people', k.people, 'channel', k.channel, 'note', k.note, 'createdBy', k.created_by, 'createdAt', app__ms(k.created_at),
                           'wantFloor', k.want_floor, 'wantWindow', k.want_window))
                          from bookings k where k.id in (select booking_id from visits where biz_date = p_date or status = 'ngoi')), '[]'::jsonb),
    'visits', vs,
    'orderStats', app__order_stats(),
    'auto', jsonb_build_object('ket', app__stuck(), 'onlinePaused', app__online_paused()));
end $$;

-- Nhân viên đã gọi xác nhận khách từng không đến: một cuộc gọi cho cả phiếu — mọi box còn Đã đặt của cùng phiếu đều ghi nhật ký,
-- mỗi box một lần (phiếu 2–3 box chỉ bấm một lần; bấm lại / hai máy cùng bấm không ghi thêm, không báo lỗi)
create or replace function public.app_visit_called(p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v visits; x visits; bx text;
begin
  perform app__need();
  -- Cùng khoá với các việc ghi khác (đặt, đổi, tự nhả): hai máy cùng bấm thì máy sau chờ, rồi thấy dòng máy trước đã ghi
  perform pg_advisory_xact_lock(4242);
  select * into v from visits where id = p_id;
  if v.id is null then raise exception 'LOI: Không tìm thấy lượt'; end if;
  if v.status <> 'dat' then raise exception 'LOI: Lượt này không ở trạng thái Đã đặt'; end if;
  for x in select * from visits where (id = v.id or (v.booking_id is not null and booking_id = v.booking_id)) and status = 'dat' order by id loop
    if not exists (select 1 from visit_log where visit_id = x.id and action = 'Đã gọi xác nhận') then
      select name into bx from boxes where id = x.box_id;
      perform app__log(x.id, 'Đã gọi xác nhận', 'Hẹn ' || app__fmt_min(x.start_min) || coalesce(' · ' || bx, ''));
    end if;
  end loop;
  return app__visit_json(v);
end $$;

-- ===== Quyền: web khách (anon) không gọi được; nhân viên đã đăng nhập gọi được hàm app_*; hàm nội bộ app__ không ai gọi từ web =====
revoke all on function public.app__customer_card(public.customers), public.app__no_shows(text) from public, anon, authenticated;
revoke all on function public.app_customers_lists(), public.app_visit_called(text), public.app_snapshot(date), public.app_customers_find(text) from public, anon;
grant execute on function public.app_customers_lists(), public.app_visit_called(text), public.app_snapshot(date), public.app_customers_find(text) to authenticated;
