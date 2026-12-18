-- Chạy thử 06_khach_xem_doi_huy.sql mà KHÔNG lưu gì: gửi 06 + tệp này trong cùng một lần (CSDL đã có 01–05).
-- Kết quả là một lỗi có chủ ý 'REPORT>> …' → mọi thay đổi tự hoàn tác. Mỗi mục in ĐẠT / SAI(…) — phải ĐẠT hết.
do $$
declare
  r text := ''; ok int := 0; bad int := 0;
  d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1;
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  nm int := (extract(hour from now() at time zone 'Asia/Ho_Chi_Minh') * 60 + extract(minute from now() at time zone 'Asia/Ho_Chi_Minh'))::int;
  x jsonb; msg text; tk text; kid text; kid2 text; cid text; vid text; bk jsonb;
begin
  delete from visit_log; delete from visits; delete from bookings; delete from pub_tickets;
  update boxes set active = true, "window" = (id = 'b1'), floor = case when substring(id from 2)::int <= 6 then 1 else 2 end where id ~ '^b\d+$';
  update settings set online_on = true, open = '08:00', close = '23:00', hold_min = 180, late_min = 15, move_before_min = 15 where id = 1;
  delete from app_secrets;
  perform set_config('request.jwt.claims', '', true);

  -- 1. Che tên
  if app__mask_name('Minh  Anh') = 'M*** A**' and app__mask_name('Đức') = 'Đ**' and app__mask_name('') = '' then ok := ok + 1; r := r || 'ĐẠT che tên; ';
  else bad := bad + 1; r := r || 'SAI che tên (' || app__mask_name('Minh  Anh') || '); '; end if;

  -- 2. Bật ô xác nhận (có secret) mà không tích → từ chối tra số
  insert into app_secrets (k, v) values ('turnstile', 'khoa-thu') on conflict (k) do update set v = excluded.v;
  begin perform app_pub_lookup(jsonb_build_object('phone', '0987006001')); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Vui lòng tích ô xác nhận "Tôi không phải máy"' and not exists (select 1 from pub_tickets) then ok := ok + 1; r := r || 'ĐẠT chưa tích thì không tra; ';
  else bad := bad + 1; r := r || 'SAI chưa tích (' || msg || '); '; end if;

  -- 3. Tắt secret (như chưa bật ô) → tra được, cấp vé 64 ký tự, số mới chưa có lượt
  delete from app_secrets;
  x := app_pub_lookup(jsonb_build_object('phone', '0987 006 001'));
  tk := x ->> 'ticket';
  if tk ~ '^[0-9a-f]{64}$' and x -> 'booking' = 'null'::jsonb and (select phone from pub_tickets where token = tk) = '0987006001'
  then ok := ok + 1; r := r || 'ĐẠT tra số mới + vé; '; else bad := bad + 1; r := r || 'SAI tra số mới ' || x || '; '; end if;

  -- 4. Bật lại ô: có vé đúng số thì không cần tích lại (tra lại, đặt mới bằng vé)
  insert into app_secrets (k, v) values ('turnstile', 'khoa-thu') on conflict (k) do update set v = excluded.v;
  x := app_pub_lookup(jsonb_build_object('phone', '0987006001', 'ticket', tk));
  if x ->> 'ticket' = tk then ok := ok + 1; r := r || 'ĐẠT tra lại bằng vé; '; else bad := bad + 1; r := r || 'SAI tra lại bằng vé ' || x || '; '; end if;
  begin
    x := app_pub_book(jsonb_build_object('name', 'Minh Anh', 'phone', '0987006001', 'ticket', tk, 'date', d, 'startMin', 600, 'floor', 1, 'window', true));
    msg := x ->> 'holdTo';
  exception when others then msg := sqlerrm; end;
  if msg = '13:00' then ok := ok + 1; r := r || 'ĐẠT đặt bằng vé; '; else bad := bad + 1; r := r || 'SAI đặt bằng vé (' || msg || '); '; end if;

  -- 5. Vé của số khác → không dùng được, phải tích ô
  begin perform app_pub_book(jsonb_build_object('name', 'Người khác', 'phone', '0987006002', 'ticket', tk, 'date', d, 'startMin', 660, 'floor', 1, 'window', false)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Vui lòng tích ô xác nhận "Tôi không phải máy"' then ok := ok + 1; r := r || 'ĐẠT vé số khác; '; else bad := bad + 1; r := r || 'SAI vé số khác (' || msg || '); '; end if;

  -- 6. Tra lại thấy lượt: tên che, tầng 1 cửa sổ, tự đổi được
  bk := app_pub_lookup(jsonb_build_object('phone', '0987006001', 'ticket', tk)) -> 'booking';
  kid := bk ->> 'id';
  if bk ->> 'name' = 'M*** A**' and (bk ->> 'startMin')::int = 600 and bk ->> 'holdTo' = '13:00' and (bk ->> 'floor')::int = 1 and (bk ->> 'window')::boolean
     and (bk ->> 'canEdit')::boolean and bk ->> 'why' = '' and (bk ->> 'count')::int = 1 and not bk ? 'phone'
  then ok := ok + 1; r := r || 'ĐẠT thấy lượt đang có; '; else bad := bad + 1; r := r || 'SAI thấy lượt ' || coalesce(bk::text, 'null') || '; '; end if;

  -- 7. Đổi sang 14:00 tầng 2 box thường → box tầng 2, giờ giữ mới, nhật ký "Khách tự đổi qua link"
  x := app_pub_change(jsonb_build_object('phone', '0987006001', 'ticket', tk, 'bookingId', kid, 'date', d, 'startMin', 840, 'floor', 2, 'window', false));
  select v.id into vid from visits v where v.booking_id = kid and v.status = 'dat';
  if (x -> 'old' ->> 'startMin')::int = 600 and (x -> 'booking' ->> 'startMin')::int = 840 and x -> 'booking' ->> 'holdTo' = '17:00'
     and (select b.floor from visits v join boxes b on b.id = v.box_id where v.id = vid) = 2
     and (select start_min from bookings where id = kid) = 840 and (select want_floor from bookings where id = kid) = 2
     and (select upper(hold) from visits where id = vid) = app__vn_ts(d, 1020)
     and exists (select 1 from visit_log where visit_id = vid and by_name = 'Khách tự đổi' and action = 'Khách tự đổi qua link')
  then ok := ok + 1; r := r || 'ĐẠT tự đổi; '; else bad := bad + 1; r := r || 'SAI tự đổi ' || x || '; '; end if;

  -- 8. Đổi mà không đổi gì → báo
  begin perform app_pub_change(jsonb_build_object('phone', '0987006001', 'ticket', tk, 'bookingId', kid, 'date', d, 'startMin', 840, 'floor', 2, 'window', false)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Chưa đổi gì so với lượt đang giữ' then ok := ok + 1; r := r || 'ĐẠT chưa đổi gì; '; else bad := bad + 1; r := r || 'SAI chưa đổi gì (' || msg || '); '; end if;

  -- 9. Đổi sang loại không có box (tầng 2 cửa sổ) → TRUNG, lượt giữ nguyên
  begin perform app_pub_change(jsonb_build_object('phone', '0987006001', 'ticket', tk, 'bookingId', kid, 'date', d, 'startMin', 840, 'floor', 2, 'window', true)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'TRUNG: Vừa hết box loại này, chọn loại hoặc giờ khác' and (select start_min from visits where id = vid) = 840 then ok := ok + 1; r := r || 'ĐẠT hết box khi đổi; ';
  else bad := bad + 1; r := r || 'SAI hết box khi đổi (' || msg || '); '; end if;

  -- 10. Vé sai / hết hạn → không đổi, không huỷ được
  begin perform app_pub_cancel(jsonb_build_object('phone', '0987006001', 'ticket', repeat('a', 64), 'bookingId', kid)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Phiên đã hết hạn, nhập lại số điện thoại' then ok := ok + 1; r := r || 'ĐẠT vé sai; '; else bad := bad + 1; r := r || 'SAI vé sai (' || msg || '); '; end if;
  update pub_tickets set expires_at = now() - interval '1 minute' where token = tk;
  begin perform app_pub_change(jsonb_build_object('phone', '0987006001', 'ticket', tk, 'bookingId', kid, 'date', d, 'startMin', 900, 'floor', 1, 'window', false)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Phiên đã hết hạn, nhập lại số điện thoại' then ok := ok + 1; r := r || 'ĐẠT vé hết hạn; '; else bad := bad + 1; r := r || 'SAI vé hết hạn (' || msg || '); '; end if;
  update pub_tickets set expires_at = now() + interval '60 minutes' where token = tk;

  -- 11. Phiếu của người khác (đúng vé, sai mã phiếu) → không thấy
  insert into customers (name, phone, tiktok) values ('Khách quen 06', '0987006009', '') returning id into cid;
  insert into bookings (customer_id, biz_date, start_min, dur_min, people, channel, note, created_by) values (cid, d, 1200, 180, 1, 'tiktok', '', 'thử') returning id into kid2;
  insert into visits (booking_id, box_id, customer_id, status, biz_date, start_min, dur_min, people) values (kid2, 'b3', cid, 'dat', d, 1200, 180, 1);
  begin perform app_pub_cancel(jsonb_build_object('phone', '0987006001', 'ticket', tk, 'bookingId', kid2)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Không tìm thấy lượt đặt, có thể quán vừa đổi hoặc huỷ' and exists (select 1 from visits where booking_id = kid2 and status = 'dat')
  then ok := ok + 1; r := r || 'ĐẠT không đụng phiếu người khác; '; else bad := bad + 1; r := r || 'SAI phiếu người khác (' || msg || '); '; end if;

  -- 12. Tự huỷ → lượt thành 'huy', nhật ký, tra lại không còn lượt
  x := app_pub_cancel(jsonb_build_object('phone', '0987006001', 'ticket', tk, 'bookingId', kid));
  if (x ->> 'startMin')::int = 840 and (select status from visits where id = vid) = 'huy'
     and exists (select 1 from visit_log where visit_id = vid and by_name = 'Khách tự huỷ' and action = 'Khách tự huỷ qua link')
     and app_pub_lookup(jsonb_build_object('phone', '0987006001', 'ticket', tk)) -> 'booking' = 'null'::jsonb
  then ok := ok + 1; r := r || 'ĐẠT tự huỷ; '; else bad := bad + 1; r := r || 'SAI tự huỷ ' || x || '; '; end if;

  -- 13. Lượt giữ 2 box (nhân viên ghi) → thấy nhưng không tự đổi / huỷ
  delete from app_secrets;
  insert into customers (name, phone, tiktok) values ('Nhóm Bạn', '0987006003', '') returning id into cid;
  insert into bookings (customer_id, biz_date, start_min, dur_min, people, channel, note, created_by) values (cid, d, 900, 180, 4, 'tiktok', '', 'thử') returning id into kid;
  insert into visits (booking_id, box_id, customer_id, status, biz_date, start_min, dur_min, people) values (kid, 'b4', cid, 'dat', d, 900, 180, 2), (kid, 'b5', cid, 'dat', d, 900, 180, 2);
  x := app_pub_lookup(jsonb_build_object('phone', '0987006003'));
  begin perform app_pub_cancel(jsonb_build_object('phone', '0987006003', 'ticket', x ->> 'ticket', 'bookingId', kid)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if x -> 'booking' ->> 'why' = 'nhieu' and not (x -> 'booking' ->> 'canEdit')::boolean and (x -> 'booking' ->> 'boxes')::int = 2 and x -> 'booking' ->> 'name' = 'N*** B**'
     and msg = 'LOI: Lượt này giữ nhiều box, muốn huỷ vui lòng gọi hotline của quán' and (select count(*) from visits where booking_id = kid and status = 'dat') = 2
  then ok := ok + 1; r := r || 'ĐẠT nhiều box gọi quán; '; else bad := bad + 1; r := r || 'SAI nhiều box (' || msg || ') ' || x || '; '; end if;

  -- 14. Còn dưới 30 phút tới giờ đến → không tự đổi / huỷ
  insert into customers (name, phone, tiktok) values ('Khách Sát Giờ', '0987006004', '') returning id into cid;
  insert into bookings (customer_id, biz_date, start_min, dur_min, people, channel, note, created_by) values (cid, today, nm + 20, 180, 1, 'link', '', 'thử') returning id into kid;
  insert into visits (booking_id, box_id, customer_id, status, biz_date, start_min, dur_min, people) values (kid, 'b6', cid, 'dat', today, nm + 20, 180, 1);
  x := app_pub_lookup(jsonb_build_object('phone', '0987006004'));
  begin perform app_pub_change(jsonb_build_object('phone', '0987006004', 'ticket', x ->> 'ticket', 'bookingId', kid, 'date', d, 'startMin', 600, 'floor', 1, 'window', false)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if x -> 'booking' ->> 'why' = 'muon' and not (x -> 'booking' ->> 'canEdit')::boolean and msg = 'LOI: Đã quá giờ tự đổi, vui lòng gọi hotline của quán'
  then ok := ok + 1; r := r || 'ĐẠT sát giờ gọi quán; '; else bad := bad + 1; r := r || 'SAI sát giờ (' || msg || ') ' || x || '; '; end if;

  -- 15. Quán tắt đặt online → không tự đổi được, vẫn tự huỷ được
  update settings set online_on = false where id = 1;
  insert into customers (name, phone, tiktok) values ('Khách Tắt', '0987006005', '') returning id into cid;
  insert into bookings (customer_id, biz_date, start_min, dur_min, people, channel, note, created_by) values (cid, d, 1080, 180, 1, 'link', '', 'thử') returning id into kid;
  insert into visits (booking_id, box_id, customer_id, status, biz_date, start_min, dur_min, people) values (kid, 'b9', cid, 'dat', d, 1080, 180, 1);
  x := app_pub_lookup(jsonb_build_object('phone', '0987006005'));
  begin perform app_pub_change(jsonb_build_object('phone', '0987006005', 'ticket', x ->> 'ticket', 'bookingId', kid, 'date', d, 'startMin', 600, 'floor', 1, 'window', false)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  perform app_pub_cancel(jsonb_build_object('phone', '0987006005', 'ticket', x ->> 'ticket', 'bookingId', kid));
  if msg = 'LOI: Hiện quán nhận đặt qua tin nhắn' and (select status from visits where booking_id = kid) = 'huy' then ok := ok + 1; r := r || 'ĐẠT tắt online; ';
  else bad := bad + 1; r := r || 'SAI tắt online (' || msg || '); '; end if;
  update settings set online_on = true where id = 1;

  -- 16. Quyền: người lạ gọi được 4 hàm công khai, không gọi được hàm nội bộ, không đọc được bảng vé
  if has_function_privilege('anon', 'public.app_pub_lookup(jsonb)', 'execute') and has_function_privilege('anon', 'public.app_pub_change(jsonb)', 'execute')
     and has_function_privilege('anon', 'public.app_pub_cancel(jsonb)', 'execute') and has_function_privilege('anon', 'public.app_pub_book(jsonb)', 'execute')
     and not has_function_privilege('anon', 'public.app__pub_booking(text, text)', 'execute') and not has_function_privilege('anon', 'public.app__pub_mine(text, text, text)', 'execute')
     and not has_function_privilege('anon', 'public.app__pub_ticket_ok(text, text)', 'execute') and not has_table_privilege('anon', 'public.pub_tickets', 'select')
  then ok := ok + 1; r := r || 'ĐẠT quyền; '; else bad := bad + 1; r := r || 'SAI quyền; '; end if;

  -- 17. Hotline quán đã có
  if (select shop_phone from settings where id = 1) <> '' then ok := ok + 1; r := r || 'ĐẠT hotline; '; else bad := bad + 1; r := r || 'SAI hotline trống; '; end if;

  raise exception 'REPORT>> % — % đạt, % sai', case when bad = 0 then 'ĐẠT HẾT' else 'CÓ MỤC SAI' end || ' ' || r, ok, bad;
end $$;
