-- 04 (08/12/2026, anh Tiến): trang khách tự đặt có ô "Ghi chú (không bắt buộc)", tối đa 200 chữ.
-- Ghi chú lưu vào phiếu (bookings.note) dạng "Khách ghi: …", nhân viên thấy ở khung lượt đặt trên bảng box.
-- Chỉ thay hàm app_pub_book (bản 03 + ghi chú). Chạy lại nhiều lần không sao.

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

revoke all on function public.app_pub_book(jsonb) from public;
grant execute on function public.app_pub_book(jsonb) to anon, authenticated;
