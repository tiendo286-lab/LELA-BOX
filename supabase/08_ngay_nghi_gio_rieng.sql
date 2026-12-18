-- Bước 08 (đợt 3, thiết kế 18/12/2026 "Chốt, làm đi"): ngày nghỉ, giờ riêng. Chạy lại nhiều lần không sao.
-- Bảng special_days: mỗi dòng là một ngày nghỉ cả ngày hoặc một ngày mở giờ riêng, kèm ghi chú cho khách.
-- Mọi chỗ đang lấy giờ mở / đóng chung mà đã biết ngày nay lấy giờ của chính ngày đó: app__open_min(d) / app__close_min(d).
-- Khách tự đặt / tự đổi / xem box trống vào ngày nghỉ → 'LOI: Quán nghỉ ngày này'. Nhân viên vẫn ghi phiếu ngày nghỉ (theo giờ chung).
-- Lưu / xoá ngày riêng KHÔNG tự huỷ, không tự đổi lượt nào: chỉ trả danh sách lượt đặt bị ảnh hưởng để quầy gọi báo khách.

create table if not exists public.special_days (
  day date primary key,
  closed boolean not null default false,
  open time,
  close time,
  note text not null default '',
  updated_by text,
  updated_at timestamptz not null default now(),
  constraint special_days_hours check (closed or (open is not null and close is not null and close > open))
);
alter table public.special_days enable row level security;
revoke all on public.special_days from anon, authenticated;

-- ===== Giờ của một ngày: giờ riêng nếu ngày đó có và không nghỉ; không thì giờ chung (ngày nghỉ phía nhân viên theo giờ chung) =====
create or replace function public.app__day_closed(d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from special_days where day = d and closed)
$$;

create or replace function public.app__open_min(d date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (extract(hour from open) * 60 + extract(minute from open))::int from special_days where day = d and not closed), app__open_min())
$$;

create or replace function public.app__close_min(d date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (extract(hour from close) * 60 + extract(minute from close))::int from special_days where day = d and not closed), app__close_min())
$$;

-- Quán có mở lúc khách hẹn không: ngày nghỉ, hoặc giờ hẹn trước giờ mở / từ giờ đóng của ngày → không.
-- Lượt nhả lúc quán đóng KHÔNG tính là khách không đến (không phải khách bỏ hẹn — quán nghỉ / đổi giờ sau khi khách đặt)
create or replace function public.app__open_at(d date, sm int) returns boolean
language sql stable security definer set search_path = public as $$
  select not app__day_closed(d) and sm >= app__open_min(d) and sm < app__close_min(d)
$$;

-- Số lần khách không đến (bản tệp 07 + bỏ lượt nhả lúc quán đóng). Đếm theo phiếu; lượt không có phiếu tính riêng từng lượt.
create or replace function public.app__no_shows(p_cid text) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct coalesce(v.booking_id, v.id))::int from visits v
  where v.customer_id = p_cid and v.status = 'vang' and app__open_at(v.biz_date, coalesce(v.start_min, app__open_min(v.biz_date)))
    and not (v.booking_id is not null and exists (select 1 from visits y where y.booking_id = v.booking_id and y.status in ('ngoi', 've')))
$$;

-- Danh sách ngày riêng (p_from null = mọi ngày: báo cáo xem lại tháng cũ vẫn cần biết ngày nghỉ đã qua)
create or replace function public.app__special_days_json(p_from date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', day, 'closed', closed, 'open', to_char(open, 'HH24:MI'), 'close', to_char(close, 'HH24:MI'), 'note', note)
                            order by day), '[]'::jsonb)
  from special_days where p_from is null or day >= p_from
$$;

-- Lượt còn Đã đặt của ngày d nằm ngoài giờ của ngày đó (ngày nghỉ: mọi lượt; giờ riêng: lượt bắt đầu trước giờ mở hoặc giữ box quá giờ đóng)
create or replace function public.app__special_affected(d date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'startMin', v.start_min, 'durMin', v.dur_min, 'box', b.name, 'name', c.name, 'phone', c.phone)
                            order by v.start_min, b.sort, v.id), '[]'::jsonb)
  from visits v left join boxes b on b.id = v.box_id left join customers c on c.id = v.customer_id
  where v.biz_date = d and v.status = 'dat'
    and (app__day_closed(d) or v.start_min < app__open_min(d) or v.start_min + coalesce(v.dur_min, 0) > app__close_min(d))
$$;

-- ===== Cài đặt: thêm specialDays (mọi ngày) — bảng box, phiếu, báo cáo dùng giờ của từng ngày =====
create or replace function public.app__settings_json() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('open', to_char(open, 'HH24:MI'), 'close', to_char(close, 'HH24:MI'), 'holdMin', hold_min, 'freeMin', free_min,
    'graceMin', grace_min, 'lateMin', late_min, 'perBox', per_box,
    'extraPrice', extra_price, 'minPerPerson', min_per_person, 'noOrderMin', no_order_min, 'shopName', shop_name, 'billFooter', bill_footer, 'paper', paper,
    'onlineOn', online_on, 'moveBeforeMin', move_before_min, 'shopPhone', shop_phone, 'tiktokUrl', tiktok_url,
    'specialDays', app__special_days_json(null))
  from settings where id = 1
$$;

-- ===== Trang khách: thêm days = 7 ngày khách đặt được, mỗi ngày có giờ của chính ngày đó =====
create or replace function public.app_pub_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('onlineOn', online_on, 'open', to_char(open, 'HH24:MI'), 'close', to_char(close, 'HH24:MI'),
    'shopPhone', shop_phone, 'tiktokUrl', tiktok_url,
    'today', (now() at time zone 'Asia/Ho_Chi_Minh')::date,
    'nowMin', (extract(hour from now() at time zone 'Asia/Ho_Chi_Minh') * 60 + extract(minute from now() at time zone 'Asia/Ho_Chi_Minh'))::int,
    'days', (select jsonb_agg(jsonb_build_object('date', g.d, 'closed', app__day_closed(g.d), 'open', app__fmt_min(app__open_min(g.d)),
                                                 'close', app__fmt_min(app__close_min(g.d)), 'note', coalesce((select note from special_days where day = g.d), ''))
                              order by g.d)
             from (select (now() at time zone 'Asia/Ho_Chi_Minh')::date + i as d from generate_series(0, 6) i) g))
  from settings where id = 1
$$;

-- ===== Giữ box tối đa tới giờ đóng của chính ngày đó (bản tệp 03, chỉ đổi app__close_min() → app__close_min(new.biz_date)) =====
create or replace function public.app__clip_dur() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Sửa dòng mà không đổi ngày / giờ đến / thời gian (Đổi box, đổi trạng thái…): giữ nguyên thời gian giữ box. Lượt đặt trước khi
  -- quán đổi sang giờ riêng hẹp hơn không bị cắt giờ ngầm (đợt 3) — chỉ cắt khi ghi mới hoặc khi chính giờ của lượt thay đổi
  if TG_OP = 'UPDATE' and new.biz_date is not distinct from old.biz_date and new.start_min is not distinct from old.start_min
     and new.dur_min is not distinct from old.dur_min then return new; end if;
  if new.start_min is not null and new.dur_min is not null then
    -- Phiếu đặt (cả nhân viên ghi) giữ box tối đa hold_min (anh Tiến 03/12); lượt đang ngồi không cắt theo hold_min
    if TG_TABLE_NAME = 'bookings' then new.dur_min := least(new.dur_min, (select hold_min from settings where id = 1));
    elsif new.status = 'dat' then new.dur_min := least(new.dur_min, (select hold_min from settings where id = 1));
    end if;
    new.dur_min := greatest(15, least(new.dur_min, app__close_min(new.biz_date) - new.start_min));
  end if;
  return new;
end $$;

-- ===== Kiểm phiếu nhân viên: bước 15 phút, giờ đến tới đóng cửa − 60 theo giờ của ngày đặt; ngày nghỉ vẫn ghi được (theo giờ chung) =====
create or replace function public.app__check_booking(p jsonb, p_ignore text[], p_same_time boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  s settings; d date := (p ->> 'date')::date; sm int := (p ->> 'startMin')::int; du int := (p ->> 'durMin')::int;
  ph text := app__norm_phone(p ->> 'phone'); ids text[]; bid text; b boxes; c visits; r tstzrange; today date;
  om int := app__open_min(d); cm int := app__close_min(d); cname text;
begin
  select * into s from settings where id = 1;
  today := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  select coalesce(array_agg(x), '{}') into ids from jsonb_array_elements_text(coalesce(p -> 'boxIds', '[]'::jsonb)) x;
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'LOI: Nhập tên khách'; end if;
  if length(ph) not between 10 and 11 then raise exception 'LOI: Số điện thoại chưa đúng'; end if;
  if coalesce(array_length(ids, 1), 0) not between 1 and 3 then raise exception 'LOI: Chọn 1–3 box'; end if;
  if d > today + 6 then raise exception 'LOI: Chỉ đặt trước tối đa 7 ngày'; end if;
  if not coalesce(p_same_time, false) and app__vn_ts(d, sm) < now() then raise exception 'LOI: Giờ này đã qua'; end if;
  if sm % 15 <> 0 or du % 15 <> 0 or du < 15 then raise exception 'LOI: Giờ phải theo bước 15 phút'; end if;
  if sm < om or sm > cm - 60 then raise exception 'LOI: Giờ đến phải từ % tới %', app__fmt_min(om), app__fmt_min(cm - 60); end if;
  du := least(du, s.hold_min, cm - sm);
  foreach bid in array ids loop
    select * into b from boxes where id = bid;
    if b.id is null or not b.active then raise exception 'LOI: % đang tạm ngừng', coalesce(b.name, bid); end if;
  end loop;
  r := tstzrange(app__vn_ts(d, sm), app__vn_ts(d, sm + du), '[)');
  foreach bid in array ids loop
    c := app__clash(bid, r, p_ignore);
    if c.id is not null then
      select name into b.name from boxes where id = bid;
      if c.status = 'ngoi' then raise exception 'TRUNG: % đang có khách ngồi', b.name; end if;
      select name into cname from customers where id = c.customer_id;
      raise exception 'TRUNG: % trùng với %, %–%', b.name, coalesce(cname, 'khách khác'), app__fmt_min(c.start_min), app__fmt_min(c.start_min + c.dur_min);
    end if;
  end loop;
end $$;

-- ===== Xếp box "khít nhất" (bản tệp 03, khoảng trống đầu / cuối ngày theo giờ của ngày d) =====
create or replace function public.app__pick_box(d date, sm int, du int, f int, w boolean, p_fallback boolean, p_ignore text default null, p_move boolean default false)
returns text language plpgsql stable security definer set search_path = public as $$
declare r tstzrange := tstzrange(app__vn_ts(d, sm), app__vn_ts(d, sm + du), '[)');
  lo timestamptz := app__vn_ts(d, app__open_min(d)); hi timestamptz := app__vn_ts(d, app__close_min(d)); tier int; got text;
begin
  for tier in 1 .. (case when p_fallback then 3 else 1 end) loop
    select b.id into got from boxes b
    where b.active
      and (tier = 3 or (b."window" = w and (tier = 2 or b.floor = f)))
      and (app__clash(b.id, r, array[coalesce(p_ignore, '')])).id is null
      and not (p_move and exists (select 1 from visits x where x.box_id = b.id and x.status = 'ngoi'))
    order by
      extract(epoch from (lower(r) - coalesce((select max(upper(app__hold(x))) from visits x where x.box_id = b.id and x.id <> coalesce(p_ignore, '')
                                                and x.status in ('dat', 'ngoi') and upper(app__hold(x)) <= lower(r)), lo)))
      + extract(epoch from (coalesce((select min(lower(app__hold(x))) from visits x where x.box_id = b.id and x.id <> coalesce(p_ignore, '')
                                       and x.status in ('dat', 'ngoi') and lower(app__hold(x)) >= upper(r)), hi) - upper(r))),
      b.sort
    limit 1;
    if got is not null then return got; end if;
  end loop;
  return null;
end $$;

-- ===== Trang khách: box trống theo loại (bản tệp 03 + chặn ngày nghỉ, giữ box tới giờ đóng của ngày đó) =====
create or replace function public.app_pub_avail(p_date date, p_start_min int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s settings; du int; r tstzrange;
begin
  if app__day_closed(p_date) then raise exception 'LOI: Quán nghỉ ngày này'; end if;
  perform app__tick();
  select * into s from settings where id = 1;
  du := least(s.hold_min, app__close_min(p_date) - p_start_min);
  if du < 15 then return '[]'::jsonb; end if;
  r := tstzrange(app__vn_ts(p_date, p_start_min), app__vn_ts(p_date, p_start_min + du), '[)');
  return coalesce((
    select jsonb_agg(jsonb_build_object('floor', floor, 'window', "window", 'left', n) order by floor, "window" desc)
    from (select b.floor, b."window", count(*) filter (where (app__clash(b.id, r, '{}')).id is null)::int n
          from boxes b where b.active group by b.floor, b."window") g), '[]'::jsonb);
end $$;

-- ===== Khách tự đặt (bản tệp 06 đang chạy + chặn ngày nghỉ, giờ theo ngày đặt) =====
create or replace function public.app_pub_book(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s settings; nm text := trim(coalesce(p ->> 'name', '')); ph text := app__norm_phone(p ->> 'phone');
  d date := (p ->> 'date')::date; sm int := (p ->> 'startMin')::int; f int := case when (p ->> 'floor') = '2' then 2 else 1 end;
  w boolean := coalesce((p ->> 'window')::boolean, false); today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  du int; bid text; cid text; kid text; vid text; ghi text;
  kg text := trim(regexp_replace(coalesce(p ->> 'note', ''), '\s+', ' ', 'g'));   -- ghi chú khách tự gõ
begin
  -- Kiểm tra không cần khoá trước (gồm gọi Cloudflare): người lạ gửi dồn không làm treo bảng box của quầy
  select * into s from settings where id = 1;
  if not s.online_on then raise exception 'LOI: Hiện quán nhận đặt qua tin nhắn'; end if;
  if nm = '' then raise exception 'LOI: Nhập tên của bạn'; end if;
  if length(nm) > 60 then raise exception 'LOI: Tên dài quá'; end if;
  if length(kg) > 200 then raise exception 'LOI: Ghi chú dài quá (tối đa 200 chữ)'; end if;
  if length(ph) not between 10 and 11 then raise exception 'LOI: Số điện thoại chưa đúng'; end if;
  if not app__pub_ticket_ok(ph, p ->> 'ticket') then
    if not app__captcha_ok(p ->> 'captcha') then raise exception 'LOI: Vui lòng tích ô xác nhận "Tôi không phải máy"'; end if;
  end if;
  perform pg_advisory_xact_lock(4242);
  perform app__tick();
  if app__online_paused() then raise exception 'LOI: Đặt online đang tạm dừng, vui lòng nhắn quán'; end if;
  if d is null or sm is null then raise exception 'LOI: Chọn ngày và giờ đến'; end if;
  if app__day_closed(d) then raise exception 'LOI: Quán nghỉ ngày này'; end if;
  if app__vn_ts(d, sm) < now() then raise exception 'LOI: Giờ này đã qua'; end if;
  if app__vn_ts(d, sm) < now() + interval '30 minutes' then raise exception 'LOI: Phải đặt trước ít nhất 30 phút'; end if;
  if d > today + 6 then raise exception 'LOI: Chỉ đặt trước tối đa 7 ngày'; end if;
  if sm % 15 <> 0 or sm < app__open_min(d) or sm > app__close_min(d) - 60 then raise exception 'LOI: Giờ này quán không nhận đặt online'; end if;
  if exists (select 1 from visits v join customers c on c.id = v.customer_id where v.status = 'dat' and c.phone = ph) then
    raise exception 'LOI: Số này đã có lượt đặt, nhắn quán để đổi';
  end if;
  du := least(s.hold_min, app__close_min(d) - sm);
  bid := app__pick_box(d, sm, du, f, w, false);
  if bid is null then raise exception 'TRUNG: Vừa hết box loại này, chọn loại hoặc giờ khác'; end if;
  -- SĐT đã có: giữ tên khách cũ (người lạ không đổi được tên), tên gõ vào ghi ở phiếu để nhân viên so
  select id, case when name <> nm then 'Tên khách nhập: ' || nm else '' end into cid, ghi from customers where phone = ph;
  if cid is null then insert into customers (name, phone, tiktok) values (nm, ph, '') returning id into cid; ghi := ''; end if;
  ghi := concat_ws(' · ', nullif(ghi, ''), case when kg <> '' then 'Khách ghi: ' || kg end);
  insert into bookings (customer_id, biz_date, start_min, dur_min, people, channel, note, created_by, want_floor, want_window)
  values (cid, d, sm, du, 1, 'link', ghi, 'Khách tự đặt', f, w) returning id into kid;
  insert into visits (booking_id, box_id, customer_id, status, biz_date, start_min, dur_min, people)
  values (kid, bid, cid, 'dat', d, sm, du, 1) returning id into vid;
  insert into visit_log (visit_id, by_name, action, detail)
  values (vid, 'Khách tự đặt', 'Khách tự đặt qua link', 'Tầng ' || f || ' · ' || case when w then 'cửa sổ' else 'thường' end);
  return jsonb_build_object('date', d, 'startMin', sm, 'holdTo', app__fmt_min(sm + du), 'floor', f, 'window', w);
exception when exclusion_violation then
  raise exception 'TRUNG: Vừa hết box loại này, chọn loại hoặc giờ khác';
end $$;

-- ===== Khách tự đổi (bản tệp 06 đang chạy + chặn ngày nghỉ, giờ theo ngày mới) =====
create or replace function public.app_pub_change(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s settings; ph text := app__norm_phone(p ->> 'phone');
  d date := (p ->> 'date')::date; sm int := (p ->> 'startMin')::int; f int := case when (p ->> 'floor') = '2' then 2 else 1 end;
  w boolean := coalesce((p ->> 'window')::boolean, false); today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v visits; b boxes; du int; bid text; cu text;
begin
  select * into s from settings where id = 1;
  if not app__pub_ticket_ok(ph, p ->> 'ticket') then raise exception 'LOI: Phiên đã hết hạn, nhập lại số điện thoại'; end if;
  if not s.online_on then raise exception 'LOI: Hiện quán nhận đặt qua tin nhắn'; end if;
  perform pg_advisory_xact_lock(4242);
  perform app__tick();
  v := app__pub_mine(ph, p ->> 'bookingId', 'đổi');
  if d is null or sm is null then raise exception 'LOI: Chọn ngày và giờ đến'; end if;
  if app__day_closed(d) then raise exception 'LOI: Quán nghỉ ngày này'; end if;
  if app__vn_ts(d, sm) < now() then raise exception 'LOI: Giờ này đã qua'; end if;
  if app__vn_ts(d, sm) < now() + interval '30 minutes' then raise exception 'LOI: Phải đặt trước ít nhất 30 phút'; end if;
  if d > today + 6 then raise exception 'LOI: Chỉ đặt trước tối đa 7 ngày'; end if;
  if sm % 15 <> 0 or sm < app__open_min(d) or sm > app__close_min(d) - 60 then raise exception 'LOI: Giờ này quán không nhận đặt online'; end if;
  select * into b from boxes where id = v.box_id;
  if d = v.biz_date and sm = v.start_min and f = b.floor and w = b."window" then raise exception 'LOI: Chưa đổi gì so với lượt đang giữ'; end if;
  du := least(s.hold_min, app__close_min(d) - sm);
  bid := app__pick_box(d, sm, du, f, w, false, v.id);
  if bid is null then raise exception 'TRUNG: Vừa hết box loại này, chọn loại hoặc giờ khác'; end if;
  cu := to_char(v.biz_date, 'DD/MM') || ' ' || app__fmt_min(v.start_min) || ' ' || b.name;
  update bookings set biz_date = d, start_min = sm, dur_min = du, want_floor = f, want_window = w where id = v.booking_id;
  update visits set box_id = bid, biz_date = d, start_min = sm, dur_min = du where id = v.id;
  insert into visit_log (visit_id, by_name, action, detail)
  values (v.id, 'Khách tự đổi', 'Khách tự đổi qua link', cu || ' → ' || to_char(d, 'DD/MM') || ' ' || app__fmt_min(sm) || ' ' || (select name from boxes where id = bid));
  return jsonb_build_object('old', jsonb_build_object('date', v.biz_date, 'startMin', v.start_min, 'holdTo', app__fmt_min(v.start_min + v.dur_min), 'floor', b.floor, 'window', b."window"),
    'booking', app__pub_booking(ph, v.booking_id));
exception when exclusion_violation then
  raise exception 'TRUNG: Vừa hết box loại này, chọn loại hoặc giờ khác';
end $$;

-- ===== Chủ lưu / xoá ngày riêng (như app_settings_save: chỉ Chủ). Không cho đụng ngày đã qua (giữ số báo cáo cũ). =====
-- Trả { days: các ngày từ hôm nay, affected: lượt đặt của ngày đó nằm ngoài giờ mới } — không tự huỷ, không tự đổi lượt nào.
create or replace function public.app_special_day_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u staff; d date; cl boolean;
  o time; c time; nt text := trim(regexp_replace(coalesce(p ->> 'note', ''), '\s+', ' ', 'g'));
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  hh constant text := '^([01][0-9]|2[0-3]):(00|30)$';   -- giờ trong ngày (00:00–23:30), tròn giờ hoặc rưỡi
begin
  u := app__need('chu');                 -- kiểm quyền TRƯỚC khi đọc dữ liệu gửi lên
  perform pg_advisory_xact_lock(4242);   -- cùng khoá với khách tự đặt / đổi: lượt đặt cùng lúc không lọt khỏi danh sách gọi
  begin d := nullif(p ->> 'date', '')::date; exception when others then d := null; end;
  if d is null then raise exception 'LOI: Chọn ngày'; end if;
  if d < today then raise exception 'LOI: Ngày đã qua'; end if;
  cl := coalesce((p ->> 'closed')::boolean, false);
  if length(nt) > 100 then raise exception 'LOI: Ghi chú dài quá (tối đa 100 chữ)'; end if;
  if not cl then
    if coalesce(p ->> 'open', '') = '' or coalesce(p ->> 'close', '') = '' then raise exception 'LOI: Chọn giờ mở và giờ đóng cửa'; end if;
    if (p ->> 'open') !~ hh or (p ->> 'close') !~ hh then
      raise exception 'LOI: Giờ mở / đóng cửa phải tròn giờ hoặc rưỡi (vd 08:00, 08:30)';
    end if;
    o := (p ->> 'open')::time; c := (p ->> 'close')::time;
    if c <= o then raise exception 'LOI: Giờ đóng cửa phải sau giờ mở cửa'; end if;
  end if;
  insert into special_days (day, closed, open, close, note, updated_by, updated_at)
  values (d, cl, case when cl then null else o end, case when cl then null else c end, nt, u.name, now())
  on conflict (day) do update set closed = excluded.closed, open = excluded.open, close = excluded.close, note = excluded.note,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return jsonb_build_object('days', app__special_days_json(today), 'affected', app__special_affected(d));
end $$;

create or replace function public.app_special_day_delete(p_day date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  perform app__need('chu');
  perform pg_advisory_xact_lock(4242);   -- cùng khoá với khách tự đặt / đổi
  if p_day is null then raise exception 'LOI: Chọn ngày'; end if;
  if p_day < today then raise exception 'LOI: Ngày đã qua'; end if;
  delete from special_days where day = p_day;   -- không có thì thôi (bấm đúp không báo lỗi)
  return jsonb_build_object('days', app__special_days_json(today), 'affected', app__special_affected(p_day));
end $$;

-- ===== Quyền: hàm nội bộ app__ không ai gọi từ web; hàm Chủ chỉ cho người đã đăng nhập; hàm trang khách vẫn cho anon =====
revoke all on function public.app__day_closed(date), public.app__open_min(date), public.app__close_min(date),
  public.app__special_days_json(date), public.app__special_affected(date), public.app__open_at(date, int), public.app__no_shows(text)
  from public, anon, authenticated;
revoke all on function public.app_special_day_save(jsonb), public.app_special_day_delete(date) from public, anon;
grant execute on function public.app_special_day_save(jsonb), public.app_special_day_delete(date) to authenticated;
revoke all on function public.app__settings_json(), public.app__clip_dur(), public.app__check_booking(jsonb, text[], boolean),
  public.app__pick_box(date, int, int, int, boolean, boolean, text, boolean) from public, anon, authenticated;
revoke all on function public.app_pub_info(), public.app_pub_avail(date, int), public.app_pub_book(jsonb), public.app_pub_change(jsonb) from public;
grant execute on function public.app_pub_info(), public.app_pub_avail(date, int), public.app_pub_book(jsonb), public.app_pub_change(jsonb) to anon, authenticated;
