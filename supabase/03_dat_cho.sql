-- Lela Box — 03: khách tự đặt qua link, tầng / cửa sổ, bước 15 phút, giữ box tới giờ đóng cửa,
-- máy chủ tự nhả lượt đặt quá giờ và tự chuyển lượt sắp tới khỏi box còn khách (mỗi phút).
-- Chạy SAU 01 + 02. Chạy lại nhiều lần không sao. Câu báo lỗi giống docs/js/rules.js + store/local.js.

-- ===== Cột / bảng =====
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'boxes' and column_name = 'floor') then
    alter table public.boxes add column floor int not null default 1;
    update public.boxes set floor = 2 where id ~ '^b\d+$' and substring(id from 2)::int between 7 and 12;
  end if;
end $$;
alter table public.boxes add column if not exists "window" boolean not null default false;
alter table public.settings add column if not exists online_on boolean not null default true;
alter table public.settings add column if not exists move_before_min int not null default 15;
alter table public.settings add column if not exists shop_phone text not null default '';
alter table public.settings add column if not exists tiktok_url text not null default '';
alter table public.bookings add column if not exists want_floor int;
alter table public.bookings add column if not exists want_window boolean;

create table if not exists public.app_secrets (k text primary key, v text not null default '');
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

do $$ begin create extension if not exists http with schema extensions; exception when others then raise notice 'Không bật được http: %', sqlerrm; end $$;
do $$ begin create extension if not exists pg_cron; exception when others then raise notice 'Không bật được pg_cron: %', sqlerrm; end $$;

-- ===== Giữ box tối đa tới giờ đóng cửa =====
create or replace function public.app__close_min() returns int
language sql stable security definer set search_path = public as $$
  select (extract(hour from close) * 60 + extract(minute from close))::int from settings where id = 1
$$;
create or replace function public.app__open_min() returns int
language sql stable security definer set search_path = public as $$
  select (extract(hour from open) * 60 + extract(minute from open))::int from settings where id = 1
$$;

create or replace function public.app__clip_dur() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.start_min is not null and new.dur_min is not null then
    -- Phiếu đặt (cả nhân viên ghi) giữ box tối đa hold_min (anh Tiến 03/12); lượt đang ngồi không cắt theo hold_min
    if TG_TABLE_NAME = 'bookings' then new.dur_min := least(new.dur_min, (select hold_min from settings where id = 1));
    elsif new.status = 'dat' then new.dur_min := least(new.dur_min, (select hold_min from settings where id = 1));
    end if;
    new.dur_min := greatest(15, least(new.dur_min, app__close_min() - new.start_min));
  end if;
  return new;
end $$;
drop trigger if exists bookings_clip on public.bookings;
create trigger bookings_clip before insert or update on public.bookings for each row execute function public.app__clip_dur();
-- Tên 'visits_a_clip' để chạy trước 'visits_hold' (trigger chạy theo thứ tự tên)
drop trigger if exists visits_a_clip on public.visits;
create trigger visits_a_clip before insert or update on public.visits for each row execute function public.app__clip_dur();

-- Khoảng một lượt đang giữ box (đặt: giờ hẹn → +thời lượng; đang ngồi: vào → max(nay, vào + thời lượng))
create or replace function public.app__hold(v public.visits) returns tstzrange
language sql stable security definer set search_path = public as $$
  select case when v.status = 'dat' then v.hold
              when v.status = 'ngoi' then tstzrange(v.in_at, greatest(now(), v.in_at + make_interval(mins => v.dur_min)), '[)')
         end
$$;

-- ===== Kiểm phiếu nhân viên: bước 15 phút, giờ đến tới đóng cửa − 60 =====
create or replace function public.app__check_booking(p jsonb, p_ignore text[], p_same_time boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  s settings; d date := (p ->> 'date')::date; sm int := (p ->> 'startMin')::int; du int := (p ->> 'durMin')::int;
  ph text := app__norm_phone(p ->> 'phone'); ids text[]; bid text; b boxes; c visits; r tstzrange; today date;
  om int := app__open_min(); cm int := app__close_min(); cname text;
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

-- ===== Xếp box "khít nhất" (giống pickBox ở rules.js) =====
-- p_fallback: đúng loại → cùng cửa sổ/thường tầng khác → mọi box. p_ignore: lượt bỏ qua. p_move: bỏ box đang có khách ngồi.
create or replace function public.app__pick_box(d date, sm int, du int, f int, w boolean, p_fallback boolean, p_ignore text default null, p_move boolean default false)
returns text language plpgsql stable security definer set search_path = public as $$
declare r tstzrange := tstzrange(app__vn_ts(d, sm), app__vn_ts(d, sm + du), '[)');
  lo timestamptz := app__vn_ts(d, app__open_min()); hi timestamptz := app__vn_ts(d, app__close_min()); tier int; got text;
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

-- ===== Việc mỗi phút: tự nhả + tự chuyển =====
create or replace function public.app__tick() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s settings; v visits; b boxes; k bookings; tobox text; fromname text; n_nha int := 0; n_chuyen int := 0;
begin
  perform pg_advisory_xact_lock(4242);
  select * into s from settings where id = 1;
  for v in select * from visits where status = 'dat' and app__vn_ts(biz_date, start_min) + make_interval(mins => s.late_min) < now() loop
    update visits set status = 'vang' where id = v.id;
    insert into visit_log (visit_id, by_name, action) values (v.id, 'Hệ thống', 'Tự nhả: quá 15 phút chưa đến');
    n_nha := n_nha + 1;
  end loop;
  for v in select x.* from visits x join boxes bx on bx.id = x.box_id
           where x.status = 'dat' and app__vn_ts(x.biz_date, x.start_min) - make_interval(mins => s.move_before_min) <= now()
             and (not bx.active or exists (select 1 from visits y where y.box_id = x.box_id and y.status = 'ngoi')) loop
    select * into b from boxes where id = v.box_id;
    select * into k from bookings where id = v.booking_id;
    tobox := app__pick_box(v.biz_date, v.start_min, v.dur_min, coalesce(k.want_floor, b.floor), coalesce(k.want_window, b."window"), true, v.id, true);
    if tobox is not null and tobox <> v.box_id then
      update visits set box_id = tobox where id = v.id;
      insert into visit_log (visit_id, by_name, action, detail)
      values (v.id, 'Hệ thống', 'Tự chuyển từ ' || b.name || ' vì còn khách', b.name || ' → ' || (select name from boxes where id = tobox));
      n_chuyen := n_chuyen + 1;
    end if;
  end loop;
  return jsonb_build_object('nha', n_nha, 'chuyen', n_chuyen, 'ket', app__stuck());
end $$;

-- Lượt sắp tới mà box còn khách / tạm ngừng và không chuyển được
create or replace function public.app__stuck() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.id), '[]'::jsonb) from visits x join boxes bx on bx.id = x.box_id, settings s
  where s.id = 1 and x.status = 'dat' and app__vn_ts(x.biz_date, x.start_min) - make_interval(mins => s.move_before_min) <= now()
    and (not bx.active or exists (select 1 from visits y where y.box_id = x.box_id and y.status = 'ngoi'))
$$;

create or replace function public.app__online_paused() returns boolean
language sql stable security definer set search_path = public as $$
  -- Tạm dừng 30 phút kể từ phiếu link thứ 10 trong vòng 10 phút (tính từ dữ liệu, không cần lưu mốc)
  select exists (select 1 from bookings k where k.channel = 'link' and k.created_at > now() - interval '30 minutes'
    and (select count(*) from bookings j where j.channel = 'link' and j.created_at <= k.created_at and j.created_at > k.created_at - interval '10 minutes') >= 10)
$$;

-- ===== Mã "Tôi không phải máy" (Cloudflare Turnstile). Chưa có secret → bỏ qua. =====
create or replace function public.app__captcha_ok(p_token text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare sec text; body text;
begin
  select v into sec from app_secrets where k = 'turnstile';
  if coalesce(sec, '') = '' then return true; end if;
  if coalesce(p_token, '') = '' then return false; end if;
  -- Mã của Cloudflare chỉ gồm chữ, số và . _ : - ; ký tự khác (vd '&secret=...') = cố chèn tham số → từ chối, không gửi đi
  if p_token !~ '^[A-Za-z0-9._:-]{1,2048}$' then return false; end if;
  execute 'select content from extensions.http_post($1, $2, $3)' into body
    using 'https://challenges.cloudflare.com/turnstile/v0/siteverify', 'secret=' || sec || '&response=' || p_token, 'application/x-www-form-urlencoded';
  return coalesce((body::jsonb ->> 'success')::boolean, false);
exception when others then return false;
end $$;

-- ===== Cài đặt / box (thêm trường mới) =====
create or replace function public.app__settings_json() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('open', to_char(open, 'HH24:MI'), 'close', to_char(close, 'HH24:MI'), 'holdMin', hold_min, 'freeMin', free_min,
    'graceMin', grace_min, 'lateMin', late_min, 'perBox', per_box,
    'extraPrice', extra_price, 'minPerPerson', min_per_person, 'noOrderMin', no_order_min, 'shopName', shop_name, 'billFooter', bill_footer, 'paper', paper,
    'onlineOn', online_on, 'moveBeforeMin', move_before_min, 'shopPhone', shop_phone, 'tiktokUrl', tiktok_url)
  from settings where id = 1
$$;

create or replace function public.app_settings_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m jsonb;
begin
  perform app__need('chu');
  m := app__settings_json() || coalesce(p, '{}'::jsonb);
  if extract(minute from (m ->> 'open')::time) not in (0, 30) or extract(minute from (m ->> 'close')::time) not in (0, 30) then
    raise exception 'LOI: Giờ mở / đóng cửa phải tròn giờ hoặc rưỡi (vd 08:00, 08:30)';
  end if;
  if (m ->> 'close')::time <= (m ->> 'open')::time then raise exception 'LOI: Giờ đóng cửa phải sau giờ mở cửa'; end if;
  if (m ->> 'perBox')::int < 1 or (m ->> 'freeMin')::int < 30 or (m ->> 'holdMin')::int < 30 then raise exception 'LOI: Số chưa hợp lệ'; end if;
  if (m ->> 'extraPrice') !~ '^\d+$' or (m ->> 'minPerPerson')::numeric not between 0 and 5 or (m ->> 'noOrderMin')::numeric < 0
     or coalesce(m ->> 'paper', '') not in ('58', '80') or (m ->> 'moveBeforeMin')::numeric not between 0 and 60 then raise exception 'LOI: Số chưa hợp lệ'; end if;
  update settings set open = (m ->> 'open')::time, close = (m ->> 'close')::time, hold_min = (m ->> 'holdMin')::int,
    free_min = (m ->> 'freeMin')::int, grace_min = (m ->> 'graceMin')::int, late_min = (m ->> 'lateMin')::int, per_box = (m ->> 'perBox')::int,
    extra_price = (m ->> 'extraPrice')::int, min_per_person = (m ->> 'minPerPerson')::int, no_order_min = (m ->> 'noOrderMin')::int,
    shop_name = coalesce(nullif(trim(m ->> 'shopName'), ''), 'Lela Box'), bill_footer = coalesce(trim(m ->> 'billFooter'), ''), paper = m ->> 'paper',
    online_on = coalesce((m ->> 'onlineOn')::boolean, true), move_before_min = (m ->> 'moveBeforeMin')::int,
    shop_phone = coalesce(trim(m ->> 'shopPhone'), ''), tiktok_url = coalesce(trim(m ->> 'tiktokUrl'), '')
  where id = 1;
  return app__settings_json();
end $$;

create or replace function public.app__boxes_json(p_all boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', active, 'sort', sort, 'floor', floor, 'window', "window") order by sort), '[]'::jsonb)
  from boxes where p_all or active
$$;

create or replace function public.app_boxes_list(p_all boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin perform app__need(); return app__boxes_json(p_all); end $$;

create or replace function public.app_box_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare nid text; f int := case when (p ->> 'floor') = '2' then 2 else 1 end;
begin
  perform app__need('chu');
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'LOI: Nhập tên box'; end if;
  if p ->> 'id' is not null and exists (select 1 from boxes where id = p ->> 'id') then
    update boxes set name = trim(p ->> 'name'), active = coalesce((p ->> 'active')::boolean, true), sort = coalesce((p ->> 'sort')::int, sort),
      floor = case when p ? 'floor' then f else floor end, "window" = coalesce((p ->> 'window')::boolean, "window")
    where id = p ->> 'id';
  else
    nid := 'b' || (select coalesce(max(substring(id from 2)::int), 0) + 1 from boxes where id ~ '^b\d+$');
    insert into boxes (id, name, active, sort, floor, "window")
    values (nid, trim(p ->> 'name'), coalesce((p ->> 'active')::boolean, true), (select coalesce(max(sort), 0) + 1 from boxes), f, coalesce((p ->> 'window')::boolean, false));
  end if;
  return app__boxes_json(true);
end $$;

-- Bảng box: chạy việc mỗi phút trước khi trả (dự phòng khi pg_cron chậm) + danh sách lượt kẹt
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
    'customers', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'tiktok', c.tiktok)) from customers c
                           where c.id in (select customer_id from visits where biz_date = p_date or status = 'ngoi')), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'customerId', k.customer_id, 'date', k.biz_date, 'startMin', k.start_min,
                           'durMin', k.dur_min, 'people', k.people, 'channel', k.channel, 'note', k.note, 'createdBy', k.created_by, 'createdAt', app__ms(k.created_at),
                           'wantFloor', k.want_floor, 'wantWindow', k.want_window))
                          from bookings k where k.id in (select booking_id from visits where biz_date = p_date or status = 'ngoi')), '[]'::jsonb),
    'visits', vs,
    'orderStats', app__order_stats(),
    'auto', jsonb_build_object('ket', app__stuck(), 'onlinePaused', app__online_paused()));
end $$;

create or replace function public.app_tick() returns jsonb
language plpgsql security definer set search_path = public as $$
begin perform app__need(); return app__tick(); end $$;

-- ===== Hàm công khai cho trang khách (không cần đăng nhập). Chỉ trả số đếm, không trả tên / SĐT. =====
create or replace function public.app_pub_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('onlineOn', online_on, 'open', to_char(open, 'HH24:MI'), 'close', to_char(close, 'HH24:MI'),
    'shopPhone', shop_phone, 'tiktokUrl', tiktok_url,
    'today', (now() at time zone 'Asia/Ho_Chi_Minh')::date,
    'nowMin', (extract(hour from now() at time zone 'Asia/Ho_Chi_Minh') * 60 + extract(minute from now() at time zone 'Asia/Ho_Chi_Minh'))::int)
  from settings where id = 1
$$;

create or replace function public.app_pub_avail(p_date date, p_start_min int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s settings; du int; r tstzrange;
begin
  perform app__tick();
  select * into s from settings where id = 1;
  du := least(s.hold_min, app__close_min() - p_start_min);
  if du < 15 then return '[]'::jsonb; end if;
  r := tstzrange(app__vn_ts(p_date, p_start_min), app__vn_ts(p_date, p_start_min + du), '[)');
  return coalesce((
    select jsonb_agg(jsonb_build_object('floor', floor, 'window', "window", 'left', n) order by floor, "window" desc)
    from (select b.floor, b."window", count(*) filter (where (app__clash(b.id, r, '{}')).id is null)::int n
          from boxes b where b.active group by b.floor, b."window") g), '[]'::jsonb);
end $$;

create or replace function public.app_pub_book(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s settings; nm text := trim(coalesce(p ->> 'name', '')); ph text := app__norm_phone(p ->> 'phone');
  d date := (p ->> 'date')::date; sm int := (p ->> 'startMin')::int; f int := case when (p ->> 'floor') = '2' then 2 else 1 end;
  w boolean := coalesce((p ->> 'window')::boolean, false); today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  du int; bid text; cid text; kid text; vid text; ghi text;
begin
  -- Kiểm tra không cần khoá trước (gồm gọi Cloudflare): người lạ gửi dồn không làm treo bảng box của quầy
  select * into s from settings where id = 1;
  if not s.online_on then raise exception 'LOI: Hiện quán nhận đặt qua tin nhắn'; end if;
  if nm = '' then raise exception 'LOI: Nhập tên của bạn'; end if;
  if length(nm) > 60 then raise exception 'LOI: Tên dài quá'; end if;
  if length(ph) not between 10 and 11 then raise exception 'LOI: Số điện thoại chưa đúng'; end if;
  if not app__captcha_ok(p ->> 'captcha') then raise exception 'LOI: Vui lòng tích ô xác nhận "Tôi không phải máy"'; end if;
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

-- ===== Quyền =====
revoke all on function public.app__close_min(), public.app__open_min(), public.app__clip_dur(), public.app__hold(public.visits),
  public.app__pick_box(date, int, int, int, boolean, boolean, text, boolean), public.app__tick(), public.app__stuck(), public.app__online_paused(),
  public.app__captcha_ok(text), public.app__boxes_json(boolean), public.app__check_booking(jsonb, text[], boolean), public.app__settings_json()
  from public, anon, authenticated;
revoke all on function public.app_pub_info(), public.app_pub_avail(date, int), public.app_pub_book(jsonb) from public;
grant execute on function public.app_pub_info(), public.app_pub_avail(date, int), public.app_pub_book(jsonb) to anon, authenticated;
revoke all on function public.app_tick(), public.app_snapshot(date), public.app_boxes_list(boolean), public.app_box_save(jsonb), public.app_settings_save(jsonb) from public, anon;
grant execute on function public.app_tick(), public.app_snapshot(date), public.app_boxes_list(boolean), public.app_box_save(jsonb), public.app_settings_save(jsonb) to authenticated;

-- ===== Lịch chạy mỗi phút =====
do $$ begin
  begin perform cron.unschedule('lela-tick'); exception when others then null; end;
  perform cron.schedule('lela-tick', '* * * * *', 'select public.app__tick()');
exception when others then raise notice 'Chưa đặt được lịch mỗi phút (pg_cron): %', sqlerrm;
end $$;
