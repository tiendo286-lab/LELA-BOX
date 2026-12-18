-- Chạy thử 08_ngay_nghi_gio_rieng.sql mà KHÔNG lưu gì: gửi 08 + tệp này trong cùng một lần (CSDL đã có 01–07).
-- Kết quả là một lỗi có chủ ý 'REPORT>> …' → mọi thay đổi tự hoàn tác. Mỗi mục in ĐẠT / SAI(…) — phải ĐẠT hết.
-- Trong giao dịch: đặt giờ chung 08:00–23:00, giữ box 180 phút, bật đặt online; vé khách bơm thẳng (khỏi cần ô Cloudflare).
do $$
declare
  r text := ''; ok int := 0; bad int := 0;
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  d2 date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 2;
  d3 date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 3;
  d4 date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 4;
  as_chu text := json_build_object('email', 'chu.thu08@vi-du.local', 'role', 'authenticated')::text;
  as_ql text := json_build_object('email', 'ql.thu08@vi-du.local', 'role', 'authenticated')::text;
  as_nv text := json_build_object('email', 'nv.thu08@vi-du.local', 'role', 'authenticated')::text;
  tk text := repeat('ab', 32);
  x jsonb; y jsonb; m1 text; m2 text; m3 text; m4 text; m5 text; m6 text; v1 text; v2 text; kid text;
begin
  if exists (select 1 from orders) then raise exception 'REPORT>> DỪNG: đang có hoá đơn, không chạy thử (bài thử xoá lượt)'; end if;
  delete from visit_log; delete from visits; delete from bookings; delete from pub_tickets; delete from customers; delete from special_days;
  update boxes set active = true where id ~ '^b\d+$';
  update settings set open = '08:00', close = '23:00', hold_min = 180, online_on = true where id = 1;
  insert into staff (email, name, role) values ('chu.thu08@vi-du.local', 'Chủ thử', 'chu'), ('ql.thu08@vi-du.local', 'QL thử', 'ql'), ('nv.thu08@vi-du.local', 'NV thử', 'nv')
    on conflict (email) do update set name = excluded.name, role = excluded.role;
  insert into pub_tickets (token, phone, expires_at) values (tk, '0900000801', now() + interval '1 hour');
  perform set_config('request.jwt.claims', as_chu, true);

  -- 1. Chủ lưu D2 nghỉ cả ngày, ghi chú "Nghỉ Tết": có trong days và trong cài đặt (specialDays)
  x := app_special_day_save(jsonb_build_object('date', d2, 'closed', true, 'note', ' Nghỉ Tết '));
  if exists (select 1 from jsonb_array_elements(x->'days') e where (e->>'date')::date = d2 and (e->>'closed')::boolean and e->>'note' = 'Nghỉ Tết')
     and exists (select 1 from jsonb_array_elements(app__settings_json()->'specialDays') e where (e->>'date')::date = d2 and (e->>'closed')::boolean)
     and jsonb_typeof(x->'affected') = 'array' and jsonb_array_length(x->'affected') = 0
     and (select updated_by from special_days where day = d2) = 'Chủ thử'
  then ok := ok + 1; r := r || 'ĐẠT lưu ngày nghỉ; ';
  else bad := bad + 1; r := r || 'SAI lưu ngày nghỉ (' || coalesce(x::text, 'null') || '); '; end if;

  -- 2. Chủ lưu D3 mở 14:00–20:00
  x := app_special_day_save(jsonb_build_object('date', d3, 'closed', false, 'open', '14:00', 'close', '20:00', 'note', 'Mở muộn'));
  if exists (select 1 from jsonb_array_elements(x->'days') e where (e->>'date')::date = d3 and not (e->>'closed')::boolean
               and e->>'open' = '14:00' and e->>'close' = '20:00' and e->>'note' = 'Mở muộn')
  then ok := ok + 1; r := r || 'ĐẠT lưu giờ riêng; ';
  else bad := bad + 1; r := r || 'SAI lưu giờ riêng (' || coalesce(x::text, 'null') || '); '; end if;

  -- 3. Sai luật → đúng chữ lỗi, không lưu gì
  begin perform app_special_day_save(jsonb_build_object('date', d4, 'closed', false, 'open', '14:15', 'close', '20:00')); m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  begin perform app_special_day_save(jsonb_build_object('date', d4, 'closed', false, 'open', '14:00', 'close', '13:00')); m2 := 'không lỗi'; exception when others then m2 := sqlerrm; end;
  begin perform app_special_day_save(jsonb_build_object('date', today - 1, 'closed', true)); m3 := 'không lỗi'; exception when others then m3 := sqlerrm; end;
  begin perform app_special_day_save(jsonb_build_object('date', d4, 'closed', true, 'note', repeat('a', 101))); m4 := 'không lỗi'; exception when others then m4 := sqlerrm; end;
  begin perform app_special_day_save(jsonb_build_object('closed', true)); m5 := 'không lỗi'; exception when others then m5 := sqlerrm; end;
  begin perform app_special_day_save(jsonb_build_object('date', d4, 'closed', false, 'open', '14:00')); m6 := 'không lỗi'; exception when others then m6 := sqlerrm; end;
  if m1 = 'LOI: Giờ mở / đóng cửa phải tròn giờ hoặc rưỡi (vd 08:00, 08:30)' and m2 = 'LOI: Giờ đóng cửa phải sau giờ mở cửa'
     and m3 = 'LOI: Ngày đã qua' and m4 = 'LOI: Ghi chú dài quá (tối đa 100 chữ)' and m5 = 'LOI: Chọn ngày' and m6 = 'LOI: Chọn giờ mở và giờ đóng cửa'
     and not exists (select 1 from special_days where day in (d4, today - 1))
  then ok := ok + 1; r := r || 'ĐẠT sai luật thì báo lỗi; ';
  else bad := bad + 1; r := r || 'SAI sai luật (' || m1 || ' | ' || m2 || ' | ' || m3 || ' | ' || m4 || ' | ' || m5 || ' | ' || m6 || '); '; end if;

  -- 4. Quản lý / nhân viên không lưu, không xoá được
  perform set_config('request.jwt.claims', as_ql, true);
  begin perform app_special_day_save(jsonb_build_object('date', d4, 'closed', true)); m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  begin perform app_special_day_delete(d2); m2 := 'không lỗi'; exception when others then m2 := sqlerrm; end;
  perform set_config('request.jwt.claims', as_nv, true);
  begin perform app_special_day_save(jsonb_build_object('date', d4, 'closed', true)); m3 := 'không lỗi'; exception when others then m3 := sqlerrm; end;
  if m1 like 'QUYEN:%' and m2 like 'QUYEN:%' and m3 like 'QUYEN:%'
     and not exists (select 1 from special_days where day = d4) and exists (select 1 from special_days where day = d2)
  then ok := ok + 1; r := r || 'ĐẠT chỉ Chủ được lưu / xoá; ';
  else bad := bad + 1; r := r || 'SAI quyền lưu (' || m1 || ' | ' || m2 || ' | ' || m3 || '); '; end if;

  -- 5. Trang khách: 7 ngày từ hôm nay, mỗi ngày có giờ của chính ngày đó
  x := app_pub_info()->'days';
  if jsonb_array_length(x) = 7 and (x->0->>'date')::date = today and (x->6->>'date')::date = today + 6
     and (select (e->>'closed')::boolean and e->>'note' = 'Nghỉ Tết' from jsonb_array_elements(x) e where (e->>'date')::date = d2)
     and (select not (e->>'closed')::boolean and e->>'open' = '14:00' and e->>'close' = '20:00' and e->>'note' = 'Mở muộn' from jsonb_array_elements(x) e where (e->>'date')::date = d3)
     and (select not (e->>'closed')::boolean and e->>'open' = '08:00' and e->>'close' = '23:00' and e->>'note' = '' from jsonb_array_elements(x) e where (e->>'date')::date = d4)
  then ok := ok + 1; r := r || 'ĐẠT trang khách có 7 ngày; ';
  else bad := bad + 1; r := r || 'SAI 7 ngày (' || coalesce(x::text, 'null') || '); '; end if;

  -- 6. Ngày nghỉ: khách xem box trống / tự đặt → "Quán nghỉ ngày này", không tạo lượt
  begin perform app_pub_avail(d2, 600); m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  begin perform app_pub_book(jsonb_build_object('name', 'Khách thử 08', 'phone', '0900000801', 'ticket', tk, 'date', d2, 'startMin', 600, 'floor', 1, 'window', false));
    m2 := 'không lỗi'; exception when others then m2 := sqlerrm; end;
  if m1 = 'LOI: Quán nghỉ ngày này' and m2 = 'LOI: Quán nghỉ ngày này' and not exists (select 1 from visits where biz_date = d2)
  then ok := ok + 1; r := r || 'ĐẠT khách không đặt được ngày nghỉ; ';
  else bad := bad + 1; r := r || 'SAI khách đặt ngày nghỉ (' || m1 || ' | ' || m2 || '); '; end if;

  -- 7. Ngày giờ riêng 14:00–20:00: 13:00 và 19:15 không nhận; 18:00 được, giữ box tới 20:00
  begin perform app_pub_book(jsonb_build_object('name', 'Khách thử 08', 'phone', '0900000801', 'ticket', tk, 'date', d3, 'startMin', 780, 'floor', 1, 'window', false));
    m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  begin perform app_pub_book(jsonb_build_object('name', 'Khách thử 08', 'phone', '0900000801', 'ticket', tk, 'date', d3, 'startMin', 1155, 'floor', 1, 'window', false));
    m2 := 'không lỗi'; exception when others then m2 := sqlerrm; end;
  y := app_pub_avail(d3, 1080);
  x := app_pub_book(jsonb_build_object('name', 'Khách thử 08', 'phone', '0900000801', 'ticket', tk, 'date', d3, 'startMin', 1080, 'floor', 1, 'window', false));
  if m1 = 'LOI: Giờ này quán không nhận đặt online' and m2 = 'LOI: Giờ này quán không nhận đặt online' and x->>'holdTo' = '20:00'
     and (select dur_min from visits where biz_date = d3 and status = 'dat' and start_min = 1080) = 120 and jsonb_array_length(y) >= 1
  then ok := ok + 1; r := r || 'ĐẠT khách đặt theo giờ riêng; ';
  else bad := bad + 1; r := r || 'SAI giờ riêng (' || m1 || ' | ' || m2 || ' | ' || coalesce(x::text, 'null') || '); '; end if;

  -- 8. Khách tự đổi lượt sang ngày nghỉ → "Quán nghỉ ngày này", lượt giữ nguyên
  select booking_id into kid from visits where biz_date = d3 and status = 'dat' and start_min = 1080;
  begin perform app_pub_change(jsonb_build_object('phone', '0900000801', 'ticket', tk, 'bookingId', kid, 'date', d2, 'startMin', 600, 'floor', 1, 'window', false));
    m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  if m1 = 'LOI: Quán nghỉ ngày này' and (select biz_date from visits where booking_id = kid) = d3
  then ok := ok + 1; r := r || 'ĐẠT khách không đổi sang ngày nghỉ; ';
  else bad := bad + 1; r := r || 'SAI đổi sang ngày nghỉ (' || m1 || '); '; end if;

  -- 9. Nhân viên vẫn ghi phiếu vào ngày nghỉ (giờ chung); vào ngày giờ riêng lúc 10:00 → báo giờ riêng
  perform set_config('request.jwt.claims', as_nv, true);
  x := app_booking_create(jsonb_build_object('name', 'Đoàn riêng thử', 'phone', '0900000802', 'date', d2, 'startMin', 600, 'durMin', 120,
                                             'boxIds', jsonb_build_array('b1'), 'people', 2, 'channel', 'tiktok'));
  begin perform app_booking_create(jsonb_build_object('name', 'Khách thử 08b', 'phone', '0900000803', 'date', d3, 'startMin', 600, 'durMin', 120,
                                                      'boxIds', jsonb_build_array('b2'), 'people', 1));
    m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  if jsonb_array_length(x->'visits') = 1 and m1 = 'LOI: Giờ đến phải từ 14:00 tới 19:00'
  then ok := ok + 1; r := r || 'ĐẠT nhân viên ghi phiếu ngày nghỉ được, ngày giờ riêng theo giờ riêng; ';
  else bad := bad + 1; r := r || 'SAI nhân viên ghi phiếu (' || coalesce(x::text, 'null') || ' | ' || m1 || '); '; end if;

  -- 10. Giữ box không quá giờ đóng riêng: 18:30 giữ 180 phút → còn 90 phút (cả phiếu lẫn lượt)
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 08c', 'phone', '0900000804', 'date', d3, 'startMin', 1110, 'durMin', 180,
                                             'boxIds', jsonb_build_array('b3'), 'people', 1));
  if (x->'visits'->0->>'durMin')::int = 90 and (select dur_min from bookings where id = x->'booking'->>'id') = 90
  then ok := ok + 1; r := r || 'ĐẠT giữ box tới giờ đóng riêng; ';
  else bad := bad + 1; r := r || 'SAI giữ box (' || coalesce(x::text, 'null') || '); '; end if;

  -- 11. D4 có 2 lượt đặt 10:00 và 18:00 (mỗi lượt 120 phút): giờ riêng 12:00–22:00 → chỉ lượt 10:00; nghỉ → cả 2; lượt giữ nguyên
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 08d', 'phone', '0900000805', 'date', d4, 'startMin', 600, 'durMin', 120,
                                             'boxIds', jsonb_build_array('b4'), 'people', 1));
  v1 := x->'visits'->0->>'id';
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 08e', 'phone', '0900000806', 'date', d4, 'startMin', 1080, 'durMin', 120,
                                             'boxIds', jsonb_build_array('b5'), 'people', 1));
  v2 := x->'visits'->0->>'id';
  perform set_config('request.jwt.claims', as_chu, true);
  x := app_special_day_save(jsonb_build_object('date', d4, 'closed', false, 'open', '12:00', 'close', '22:00'));
  y := app_special_day_save(jsonb_build_object('date', d4, 'closed', true));
  if jsonb_array_length(x->'affected') = 1 and x->'affected'->0->>'id' = v1 and x->'affected'->0->>'name' = 'Khách thử 08d'
     and x->'affected'->0->>'phone' = '0900000805' and x->'affected'->0->>'box' = (select name from boxes where id = 'b4')
     and (x->'affected'->0->>'startMin')::int = 600 and (x->'affected'->0->>'durMin')::int = 120
     and jsonb_array_length(y->'affected') = 2 and y->'affected'->0->>'id' = v1 and y->'affected'->1->>'id' = v2
     and (select count(*) from visits where id in (v1, v2) and status = 'dat' and dur_min = 120) = 2
  then ok := ok + 1; r := r || 'ĐẠT lượt bị ảnh hưởng, không tự huỷ / đổi; ';
  else bad := bad + 1; r := r || 'SAI lượt bị ảnh hưởng (' || coalesce(x::text, 'null') || ' | ' || coalesce(y::text, 'null') || '); '; end if;

  -- 12. Xoá D4 → không còn lượt bị ảnh hưởng (giờ chung chứa cả 2), mất khỏi days; xoá lần 2 không lỗi; xoá ngày đã qua → lỗi
  x := app_special_day_delete(d4);
  begin perform app_special_day_delete(d4); m1 := 'ok'; exception when others then m1 := sqlerrm; end;
  begin perform app_special_day_delete(today - 1); m2 := 'không lỗi'; exception when others then m2 := sqlerrm; end;
  if jsonb_array_length(x->'affected') = 0 and not exists (select 1 from jsonb_array_elements(x->'days') e where (e->>'date')::date = d4)
     and exists (select 1 from jsonb_array_elements(x->'days') e where (e->>'date')::date = d2)
     and m1 = 'ok' and m2 = 'LOI: Ngày đã qua' and not exists (select 1 from special_days where day = d4)
  then ok := ok + 1; r := r || 'ĐẠT xoá ngày riêng; ';
  else bad := bad + 1; r := r || 'SAI xoá (' || coalesce(x::text, 'null') || ' | ' || m1 || ' | ' || m2 || '); '; end if;

  -- 13. Quyền: web khách (anon) không lưu / xoá được, không đọc bảng; nhân viên đăng nhập gọi được hàm app_*, không gọi hàm nội bộ
  if not has_function_privilege('anon', 'public.app_special_day_save(jsonb)', 'execute')
     and not has_function_privilege('anon', 'public.app_special_day_delete(date)', 'execute')
     and has_function_privilege('authenticated', 'public.app_special_day_save(jsonb)', 'execute')
     and has_function_privilege('authenticated', 'public.app_special_day_delete(date)', 'execute')
     and not has_function_privilege('anon', 'public.app__open_min(date)', 'execute') and not has_function_privilege('authenticated', 'public.app__open_min(date)', 'execute')
     and not has_function_privilege('anon', 'public.app__close_min(date)', 'execute') and not has_function_privilege('authenticated', 'public.app__close_min(date)', 'execute')
     and not has_function_privilege('anon', 'public.app__day_closed(date)', 'execute') and not has_function_privilege('authenticated', 'public.app__day_closed(date)', 'execute')
     and not has_function_privilege('anon', 'public.app__special_days_json(date)', 'execute') and not has_function_privilege('authenticated', 'public.app__special_days_json(date)', 'execute')
     and not has_function_privilege('anon', 'public.app__special_affected(date)', 'execute') and not has_function_privilege('authenticated', 'public.app__special_affected(date)', 'execute')
     and not has_table_privilege('anon', 'public.special_days', 'select') and not has_table_privilege('authenticated', 'public.special_days', 'select')
     and not has_table_privilege('anon', 'public.special_days', 'insert') and not has_table_privilege('authenticated', 'public.special_days', 'insert')
     and has_function_privilege('anon', 'public.app_pub_info()', 'execute') and has_function_privilege('anon', 'public.app_pub_avail(date, integer)', 'execute')
     and has_function_privilege('anon', 'public.app_pub_book(jsonb)', 'execute') and has_function_privilege('anon', 'public.app_pub_change(jsonb)', 'execute')
  then ok := ok + 1; r := r || 'ĐẠT quyền; '; else bad := bad + 1; r := r || 'SAI quyền; '; end if;

  -- 14. Không còn hàm nào gọi bản giờ chung không có ngày (trừ chính 2 hàm giờ, dùng làm giá trị dự phòng)
  select string_agg(p.proname, ', ') into m1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and (p.prosrc like '%app\_\_open\_min()%' or p.prosrc like '%app\_\_close\_min()%') and p.proname not in ('app__open_min', 'app__close_min');
  if m1 is null then ok := ok + 1; r := r || 'ĐẠT mọi chỗ dùng giờ của chính ngày đó; ';
  else bad := bad + 1; r := r || 'SAI còn hàm dùng giờ chung (' || m1 || '); '; end if;

  -- 15. Lượt đặt trước khi quán đổi giờ riêng hẹp hơn (D5: lượt 19:00–21:00, sau đó giờ riêng 12:00–20:00):
  --     sửa dòng mà không đổi giờ (Đổi box) KHÔNG cắt giờ giữ box; sửa giờ đến thì mới cắt theo giờ đóng của ngày
  perform set_config('request.jwt.claims', as_nv, true);
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 08f', 'phone', '0900000807', 'date', today + 5, 'startMin', 1140, 'durMin', 120,
                                             'boxIds', jsonb_build_array('b6'), 'people', 1));
  v1 := x->'visits'->0->>'id';
  perform set_config('request.jwt.claims', as_chu, true);
  perform app_special_day_save(jsonb_build_object('date', today + 5, 'closed', false, 'open', '12:00', 'close', '20:00'));
  perform set_config('request.jwt.claims', as_nv, true);
  perform app_move_box(v1, 'b7');
  m1 := (select box_id || ' ' || dur_min from visits where id = v1);
  update visits set start_min = 1110 where id = v1;   -- đổi giờ đến 18:30 → giữ tới giờ đóng riêng 20:00 = 90 phút
  m2 := (select dur_min::text from visits where id = v1);
  if m1 = 'b7 120' and m2 = '90'
  then ok := ok + 1; r := r || 'ĐẠT đổi box không cắt giờ giữ box của lượt ngoài giờ riêng; ';
  else bad := bad + 1; r := r || 'SAI cắt giờ giữ box (sau đổi box: ' || coalesce(m1, 'null') || ' | sau đổi giờ: ' || coalesce(m2, 'null') || '); '; end if;

  -- 16. Nhập sai không lộ lỗi máy: ngày trống → 'Chọn ngày' (kiểm quyền TRƯỚC khi đọc ngày); giờ 24:00 / chữ lạ → luật giờ tròn;
  --     lưu / xoá ngày riêng giữ khoá ghi chung 4242 (lượt khách đặt cùng lúc không lọt khỏi danh sách gọi)
  perform set_config('request.jwt.claims', as_chu, true);
  begin perform app_special_day_save(jsonb_build_object('date', '', 'closed', true)); m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  begin perform app_special_day_save(jsonb_build_object('date', today + 6, 'closed', false, 'open', '12:00', 'close', '24:00')); m2 := 'không lỗi'; exception when others then m2 := sqlerrm; end;
  begin perform app_special_day_save(jsonb_build_object('date', today + 6, 'closed', false, 'open', 'abc', 'close', '20:00')); m3 := 'không lỗi'; exception when others then m3 := sqlerrm; end;
  perform set_config('request.jwt.claims', as_nv, true);
  begin perform app_special_day_save(jsonb_build_object('date', '', 'closed', true)); m4 := 'không lỗi'; exception when others then m4 := sqlerrm; end;
  if m1 = 'LOI: Chọn ngày' and m2 = 'LOI: Giờ mở / đóng cửa phải tròn giờ hoặc rưỡi (vd 08:00, 08:30)' and m3 = m2 and m4 like 'QUYEN%'
     and pg_get_functiondef('public.app_special_day_save(jsonb)'::regprocedure) like '%pg_advisory_xact_lock(4242)%'
     and pg_get_functiondef('public.app_special_day_delete(date)'::regprocedure) like '%pg_advisory_xact_lock(4242)%'
     and not exists (select 1 from special_days where day = today + 6)
  then ok := ok + 1; r := r || 'ĐẠT nhập sai báo chữ dễ hiểu, kiểm quyền trước, có khoá ghi; ';
  else bad := bad + 1; r := r || 'SAI nhập sai (' || coalesce(m1, 'null') || ' | ' || coalesce(m2, 'null') || ' | ' || coalesce(m3, 'null') || ' | ' || coalesce(m4, 'null') || '); '; end if;
  delete from special_days where day = today + 6;   -- dọn nếu lỡ lưu được (để mục sau chạy độc lập)

  -- 17. 'Không đến' không tính lượt nhả do quán đóng: ngày quán nghỉ (D6), giờ hẹn ngoài giờ mở riêng (D1 mở 12:00–20:00, hẹn 10:00);
  --     hẹn trong giờ mở (D1 13:00) vẫn tính; danh sách Khách › Từng không đến chỉ có người hẹn trong giờ
  perform set_config('request.jwt.claims', as_nv, true);
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 08g', 'phone', '0900000808', 'date', today + 6, 'startMin', 600, 'durMin', 120,
                                             'boxIds', jsonb_build_array('b8'), 'people', 1));
  v1 := x->'visits'->0->>'id';
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 08h', 'phone', '0900000809', 'date', today + 1, 'startMin', 600, 'durMin', 120,
                                             'boxIds', jsonb_build_array('b9'), 'people', 1));
  v2 := x->'visits'->0->>'id';
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 08i', 'phone', '0900000810', 'date', today + 1, 'startMin', 780, 'durMin', 120,
                                             'boxIds', jsonb_build_array('b10'), 'people', 1));
  kid := x->'visits'->0->>'id';
  perform set_config('request.jwt.claims', as_chu, true);
  perform app_special_day_save(jsonb_build_object('date', today + 6, 'closed', true));
  perform app_special_day_save(jsonb_build_object('date', today + 1, 'closed', false, 'open', '12:00', 'close', '20:00'));
  update visits set status = 'vang' where id in (v1, v2, kid);
  perform set_config('request.jwt.claims', as_nv, true);
  m1 := app__no_shows((select customer_id from visits where id = v1)) || '/' || app__no_shows((select customer_id from visits where id = v2))
        || '/' || app__no_shows((select customer_id from visits where id = kid));
  m2 := (select string_agg(e->'customer'->>'name', ',' order by e->'customer'->>'name') from jsonb_array_elements(app_customers_lists()->'vang') e);
  if m1 = '0/0/1' and m2 = 'Khách thử 08i'
     and (case when to_regprocedure('public.app__open_at(date, integer)') is null then false
               else not has_function_privilege('anon', 'public.app__open_at(date, integer)', 'execute')
                and not has_function_privilege('authenticated', 'public.app__open_at(date, integer)', 'execute') end)
  then ok := ok + 1; r := r || 'ĐẠT lượt nhả do quán đóng không tính là khách không đến; ';
  else bad := bad + 1; r := r || 'SAI đếm không đến (' || coalesce(m1, 'null') || ' | ' || coalesce(m2, 'null') || '); '; end if;

  raise exception 'REPORT>> % — % đạt, % sai', case when bad = 0 then 'ĐẠT HẾT' else 'CÓ MỤC SAI' end || ' ' || r, ok, bad;
end $$;
