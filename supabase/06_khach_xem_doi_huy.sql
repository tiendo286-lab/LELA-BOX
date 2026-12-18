-- Lela Box — 06 (18/12/2026, anh Tiến chốt giao diện mới trang khách tự đặt):
-- khách nhập số điện thoại trước → xem lượt đặt đang có (tên che bớt), tự đổi ngày / giờ / box, tự huỷ.
-- Ô "Tôi không phải máy" chỉ tích 1 lần lúc tra số: máy chủ cấp "vé" 60 phút gắn với đúng số đó,
-- đặt / đổi / huỷ dùng vé (mã của Cloudflare chỉ dùng được 1 lần). app_pub_book vẫn nhận mã Cloudflare như cũ
-- để trang cũ còn trong máy khách vẫn đặt được.
-- Tự đổi / huỷ được tới trước giờ đến 30 phút; lượt giữ nhiều box (nhân viên ghi) phải gọi quán.
-- Chạy SAU 01–05. Chạy lại nhiều lần không sao.

-- ===== Vé sau khi tích ô xác nhận =====
create table if not exists public.pub_tickets (
  token text primary key,
  phone text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.pub_tickets enable row level security;
revoke all on public.pub_tickets from anon, authenticated;

-- Hotline quán (anh Tiến 18/12, lấy từ menu) — chỉ điền khi đang trống
update public.settings set shop_phone = '0366 928 097' where id = 1 and coalesce(shop_phone, '') = '';

-- "Minh Anh" → "M*** A**"
create or replace function public.app__mask_name(t text) returns text
language sql immutable as $$
  select coalesce(string_agg(left(w, 1) || repeat('*', greatest(char_length(w) - 1, 0)), ' ' order by i), '')
  from regexp_split_to_table(trim(coalesce(t, '')), '\s+') with ordinality as x(w, i) where w <> ''
$$;

create or replace function public.app__pub_ticket_ok(p_phone text, p_ticket text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(p_ticket, '') !~ '^[0-9a-f]{64}$' then return false; end if;
  return exists (select 1 from pub_tickets where token = p_ticket and phone = p_phone and expires_at > now());
end $$;

-- Lượt đặt gần nhất của số này (hoặc đúng phiếu p_booking) — chỉ trả tên che bớt, không trả tên box / SĐT
create or replace function public.app__pub_booking(p_phone text, p_booking text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', k.id, 'date', v.biz_date, 'startMin', v.start_min, 'durMin', v.dur_min,
    'holdTo', app__fmt_min(v.start_min + v.dur_min), 'floor', b.floor, 'window', b."window",
    'name', app__mask_name(c.name), 'boxes', n.cnt,
    'count', (select count(distinct x.booking_id)::int from visits x join customers y on y.id = x.customer_id where x.status = 'dat' and y.phone = p_phone),
    'canEdit', n.cnt = 1 and app__vn_ts(v.biz_date, v.start_min) - interval '30 minutes' > now(),
    'why', case when n.cnt > 1 then 'nhieu' when app__vn_ts(v.biz_date, v.start_min) - interval '30 minutes' <= now() then 'muon' else '' end)
  from visits v
  join customers c on c.id = v.customer_id
  join bookings k on k.id = v.booking_id
  join boxes b on b.id = v.box_id
  cross join lateral (select count(*)::int cnt from visits x where x.booking_id = v.booking_id and x.status in ('dat', 'ngoi')) n
  where v.status = 'dat' and c.phone = p_phone and (p_booking is null or v.booking_id = p_booking)
  order by v.biz_date, v.start_min, b.sort
  limit 1
$$;

-- ===== Tra số: tích ô xác nhận (hoặc vé còn hạn của đúng số đó) → vé + lượt đặt đang có =====
create or replace function public.app_pub_lookup(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ph text := app__norm_phone(p ->> 'phone'); tk text := p ->> 'ticket';
begin
  if length(ph) not between 10 and 11 then raise exception 'LOI: Số điện thoại chưa đúng'; end if;
  if app__pub_ticket_ok(ph, tk) then
    update pub_tickets set expires_at = now() + interval '60 minutes' where token = tk;
  else
    if not app__captcha_ok(p ->> 'captcha') then raise exception 'LOI: Vui lòng tích ô xác nhận "Tôi không phải máy"'; end if;
    delete from pub_tickets where expires_at < now() - interval '1 day';
    tk := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    insert into pub_tickets (token, phone, expires_at) values (tk, ph, now() + interval '60 minutes');
  end if;
  perform app__tick();
  return jsonb_build_object('ticket', tk, 'booking', app__pub_booking(ph));
end $$;

-- ===== Đặt mới: như bản 04, nhận vé (trang mới) hoặc mã Cloudflare (trang cũ) =====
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
  if app__vn_ts(d, sm) < now() then raise exception 'LOI: Giờ này đã qua'; end if;
  if app__vn_ts(d, sm) < now() + interval '30 minutes' then raise exception 'LOI: Phải đặt trước ít nhất 30 phút'; end if;
  if d > today + 6 then raise exception 'LOI: Chỉ đặt trước tối đa 7 ngày'; end if;
  if sm % 15 <> 0 or sm < app__open_min() or sm > app__close_min() - 60 then raise exception 'LOI: Giờ này quán không nhận đặt online'; end if;
  if exists (select 1 from visits v join customers c on c.id = v.customer_id where v.status = 'dat' and c.phone = ph) then
    raise exception 'LOI: Số này đã có lượt đặt, nhắn quán để đổi';
  end if;
  du := least(s.hold_min, app__close_min() - sm);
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

-- Lượt (một box) khách được tự đổi / huỷ; báo lỗi nếu không được
create or replace function public.app__pub_mine(p_phone text, p_booking text, p_what text) returns public.visits
language plpgsql security definer set search_path = public as $$
declare v visits; n int;
begin
  select x.* into v from visits x join customers c on c.id = x.customer_id
  where x.status = 'dat' and c.phone = p_phone and x.booking_id = coalesce(p_booking, '') limit 1;
  if v.id is null then raise exception 'LOI: Không tìm thấy lượt đặt, có thể quán vừa đổi hoặc huỷ'; end if;
  select count(*) into n from visits where booking_id = v.booking_id and status in ('dat', 'ngoi');
  if n > 1 then raise exception 'LOI: Lượt này giữ nhiều box, muốn % vui lòng gọi hotline của quán', p_what; end if;
  if app__vn_ts(v.biz_date, v.start_min) - interval '30 minutes' <= now() then
    raise exception 'LOI: Đã quá giờ tự %, vui lòng gọi hotline của quán', p_what;
  end if;
  return v;
end $$;

-- ===== Tự đổi ngày / giờ / loại box =====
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
  if app__vn_ts(d, sm) < now() then raise exception 'LOI: Giờ này đã qua'; end if;
  if app__vn_ts(d, sm) < now() + interval '30 minutes' then raise exception 'LOI: Phải đặt trước ít nhất 30 phút'; end if;
  if d > today + 6 then raise exception 'LOI: Chỉ đặt trước tối đa 7 ngày'; end if;
  if sm % 15 <> 0 or sm < app__open_min() or sm > app__close_min() - 60 then raise exception 'LOI: Giờ này quán không nhận đặt online'; end if;
  select * into b from boxes where id = v.box_id;
  if d = v.biz_date and sm = v.start_min and f = b.floor and w = b."window" then raise exception 'LOI: Chưa đổi gì so với lượt đang giữ'; end if;
  du := least(s.hold_min, app__close_min() - sm);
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

-- ===== Tự huỷ =====
create or replace function public.app_pub_cancel(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ph text := app__norm_phone(p ->> 'phone'); v visits; b boxes;
begin
  if not app__pub_ticket_ok(ph, p ->> 'ticket') then raise exception 'LOI: Phiên đã hết hạn, nhập lại số điện thoại'; end if;
  perform pg_advisory_xact_lock(4242);
  perform app__tick();
  v := app__pub_mine(ph, p ->> 'bookingId', 'huỷ');
  select * into b from boxes where id = v.box_id;
  update visits set status = 'huy' where id = v.id;
  insert into visit_log (visit_id, by_name, action, detail)
  values (v.id, 'Khách tự huỷ', 'Khách tự huỷ qua link', to_char(v.biz_date, 'DD/MM') || ' ' || app__fmt_min(v.start_min) || ' ' || b.name);
  return jsonb_build_object('date', v.biz_date, 'startMin', v.start_min, 'holdTo', app__fmt_min(v.start_min + v.dur_min), 'floor', b.floor, 'window', b."window");
end $$;

-- ===== Quyền =====
revoke all on function public.app__mask_name(text), public.app__pub_ticket_ok(text, text), public.app__pub_booking(text, text),
  public.app__pub_mine(text, text, text) from public, anon, authenticated;
revoke all on function public.app_pub_lookup(jsonb), public.app_pub_change(jsonb), public.app_pub_cancel(jsonb), public.app_pub_book(jsonb) from public;
grant execute on function public.app_pub_lookup(jsonb), public.app_pub_change(jsonb), public.app_pub_cancel(jsonb), public.app_pub_book(jsonb) to anon, authenticated;
