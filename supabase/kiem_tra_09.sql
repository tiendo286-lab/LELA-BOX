-- Chạy thử 09_sua_loi_ton.sql mà KHÔNG lưu gì: gửi 09 + tệp này trong cùng một lần (CSDL đã có 01–08).
-- Kết quả là một lỗi có chủ ý 'REPORT>> …' → mọi thay đổi tự hoàn tác. Mỗi mục in ĐẠT / SAI(…) — phải ĐẠT hết.
-- Trong giao dịch: giờ chung 08:00–23:00, giữ box 180 phút, bật đặt online; vé khách bơm thẳng (khỏi cần ô Cloudflare).
do $$
declare
  r text := ''; ok int := 0; bad int := 0;
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  d1 date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1;
  d2 date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 2;
  d3 date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 3;
  as_chu text := json_build_object('email', 'chu.thu09@vi-du.local', 'role', 'authenticated')::text;
  as_nv text := json_build_object('email', 'nv.thu09@vi-du.local', 'role', 'authenticated')::text;
  as_anon text := json_build_object('role', 'anon')::text;
  tk text := repeat('cd', 32);
  x jsonb; m1 text; m2 text; m3 text; m4 text; kid text; k2 text; v1 text; sid text; n1 int; n2 int; n3 int;
  pd jsonb;
begin
  if exists (select 1 from orders) then raise exception 'REPORT>> DỪNG: đang có hoá đơn, không chạy thử (bài thử xoá lượt)'; end if;
  delete from visit_log; delete from visits; delete from bookings; delete from pub_tickets; delete from customers; delete from special_days;
  update boxes set active = true where id ~ '^b\d+$';
  update settings set open = '08:00', close = '23:00', hold_min = 180, online_on = true, per_box = 3 where id = 1;
  insert into staff (email, name, role) values ('chu.thu09@vi-du.local', 'Chủ thử', 'chu'), ('nv.thu09@vi-du.local', 'NV thử', 'nv')
    on conflict (email) do update set name = excluded.name, role = excluded.role;
  perform set_config('request.jwt.claims', as_nv, true);

  -- 1. B1: "+84 0366…" → 0366…; các dạng khác giữ như cũ; khách lưu đúng số
  m1 := app__norm_phone('+84 0366 928 097') || '|' || app__norm_phone('+84 366 928 097') || '|' || app__norm_phone('84366928097') || '|'
        || app__norm_phone('0366928097') || '|' || app__norm_phone('0846 123 456') || '|' || app__norm_phone('') || '|' || app__norm_phone(null);
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 09a', 'phone', '+84 0366 928 097', 'date', d1, 'startMin', 600, 'durMin', 120, 'people', 2, 'boxIds', jsonb_build_array('b1')));
  m2 := (select phone from customers where id = x->'booking'->>'customerId');
  if m1 = '0366928097|0366928097|0366928097|0366928097|0846123456||' and m2 = '0366928097'
  then ok := ok + 1; r := r || 'ĐẠT số +84 0…; ';
  else bad := bad + 1; r := r || 'SAI số +84 (' || coalesce(m1, 'null') || ' | ' || coalesce(m2, 'null') || '); '; end if;

  -- 2. B2: phiếu 2 box, Box 2 đã vào ngồi → sửa phiếu giữ Box 3 + thêm 2 box (1 + 3 = 4) bị chặn; thêm 1 box (1 + 2 = 3) được
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 09b', 'phone', '0900000902', 'date', d1, 'startMin', 600, 'durMin', 120, 'people', 4, 'boxIds', jsonb_build_array('b2', 'b3')));
  kid := x->'booking'->>'id';
  update visits set status = 'ngoi', in_at = now() where booking_id = kid and box_id = 'b2';
  pd := jsonb_build_object('name', 'Khách thử 09b', 'phone', '0900000902', 'date', d1, 'startMin', 600, 'durMin', 120, 'people', 4);
  begin perform app_booking_update(kid, pd || jsonb_build_object('boxIds', jsonb_build_array('b3', 'b4', 'b5'))); m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  begin perform app_booking_update(kid, pd || jsonb_build_object('boxIds', jsonb_build_array('b3', 'b4'))); m2 := 'không lỗi'; exception when others then m2 := sqlerrm; end;
  -- Phiếu chưa box nào vào: 3 box vẫn được như cũ
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 09c', 'phone', '0900000903', 'date', d1, 'startMin', 900, 'durMin', 120, 'people', 2, 'boxIds', jsonb_build_array('b6')));
  begin perform app_booking_update(x->'booking'->>'id', jsonb_build_object('name', 'Khách thử 09c', 'phone', '0900000903', 'date', d1, 'startMin', 900, 'durMin', 120, 'people', 6,
                                   'boxIds', jsonb_build_array('b6', 'b7', 'b8'))); m3 := 'không lỗi'; exception when others then m3 := sqlerrm; end;
  if m1 = 'LOI: Phiếu đã có 1 box vào, cả phiếu tối đa 3 box' and m2 = 'không lỗi' and m3 = 'không lỗi'
     and (select string_agg(box_id, ',' order by box_id) from visits where booking_id = kid and status = 'dat') = 'b3,b4'
     and (select count(*) from visits where booking_id = kid and box_id = 'b5') = 0
     and (select count(*) from visits where booking_id = x->'booking'->>'id' and status = 'dat') = 3
  then ok := ok + 1; r := r || 'ĐẠT sửa phiếu tính cả box đã vào; ';
  else bad := bad + 1; r := r || 'SAI box đã vào (' || coalesce(m1, 'null') || ' | ' || coalesce(m2, 'null') || ' | ' || coalesce(m3, 'null') || '); '; end if;

  -- 3. B3: đã gọi xác nhận → đổi giờ cùng ngày vẫn tính đã gọi; đổi sang ngày khác → ghi dấu cần gọi lại (người ghi là nhân viên), gọi lại được một lần
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 09d', 'phone', '0900000904', 'date', d1, 'startMin', 660, 'durMin', 120, 'people', 2, 'boxIds', jsonb_build_array('b9')));
  k2 := x->'booking'->>'id'; v1 := x->'visits'->0->>'id';
  perform app_visit_called(v1);
  m1 := app__called(v1)::text;
  pd := jsonb_build_object('name', 'Khách thử 09d', 'phone', '0900000904', 'durMin', 120, 'people', 2, 'boxIds', jsonb_build_array('b9'));
  perform app_booking_update(k2, pd || jsonb_build_object('date', d1, 'startMin', 720));
  m2 := app__called(v1)::text;
  perform app_booking_update(k2, pd || jsonb_build_object('date', d2, 'startMin', 720));
  m3 := app__called(v1)::text;
  n1 := (select count(*) from visit_log where visit_id = v1 and action = 'Đổi sang ngày khác, cần gọi lại' and by_name = 'NV thử'
           and detail = 'Hẹn mới ' || to_char(d2, 'DD/MM') || ' 12:00');
  perform app_visit_called(v1);
  m4 := app__called(v1)::text;
  perform app_visit_called(v1);   -- bấm lần nữa: không ghi thêm
  n2 := (select count(*) from visit_log where visit_id = v1 and action = 'Đã gọi xác nhận');
  if m1 = 'true' and m2 = 'true' and m3 = 'false' and n1 = 1 and m4 = 'true' and n2 = 2
  then ok := ok + 1; r := r || 'ĐẠT đổi ngày thì cần gọi lại; ';
  else bad := bad + 1; r := r || 'SAI gọi lại (' || coalesce(m1, 'null') || '/' || coalesce(m2, 'null') || '/' || coalesce(m3, 'null') || '/' || n1 || '/' || coalesce(m4, 'null') || '/' || n2 || '); '; end if;

  -- 4. B3: khách tự đổi qua link sang ngày khác sau khi đã gọi → dấu cần gọi lại, người ghi "Khách tự đổi"
  insert into pub_tickets (token, phone, expires_at) values (tk, '0900000904', now() + interval '1 hour');
  perform set_config('request.jwt.claims', as_anon, true);
  begin
    x := app_pub_change(jsonb_build_object('phone', '0900000904', 'ticket', tk, 'bookingId', k2, 'date', d3, 'startMin', 720, 'floor', 1, 'window', false));
    m1 := 'không lỗi';
  exception when others then m1 := sqlerrm; end;
  perform set_config('request.jwt.claims', as_nv, true);
  m2 := app__called(v1)::text;
  n1 := (select count(*) from visit_log where visit_id = v1 and action = 'Đổi sang ngày khác, cần gọi lại');
  n2 := (select count(*) from visit_log where visit_id = v1 and action = 'Đổi sang ngày khác, cần gọi lại' and by_name = 'Khách tự đổi'
           and detail = 'Hẹn mới ' || to_char(d3, 'DD/MM') || ' 12:00');
  if m1 = 'không lỗi' and m2 = 'false' and n1 = 2 and n2 = 1 and (select biz_date from visits where id = v1) = d3
  then ok := ok + 1; r := r || 'ĐẠT khách tự đổi ngày thì cần gọi lại; ';
  else bad := bad + 1; r := r || 'SAI khách tự đổi (' || coalesce(m1, 'null') || ' | ' || coalesce(m2, 'null') || ' | ' || n1 || ' | ' || n2 || '); '; end if;

  -- 5. B3: lượt chưa gọi mà đổi ngày → không ghi dấu; huỷ phiếu đã gọi → không ghi dấu
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 09e', 'phone', '0900000905', 'date', d1, 'startMin', 780, 'durMin', 120, 'people', 2, 'boxIds', jsonb_build_array('b10')));
  perform app_booking_update(x->'booking'->>'id', jsonb_build_object('name', 'Khách thử 09e', 'phone', '0900000905', 'date', d2, 'startMin', 780, 'durMin', 120, 'people', 2,
                             'boxIds', jsonb_build_array('b10')));
  n3 := (select count(*) from visit_log l join visits v on v.id = l.visit_id where v.booking_id = x->'booking'->>'id' and l.action = 'Đổi sang ngày khác, cần gọi lại');
  if n3 = 0
  then ok := ok + 1; r := r || 'ĐẠT chưa gọi thì không ghi dấu; ';
  else bad := bad + 1; r := r || 'SAI chưa gọi mà có dấu (' || n3 || '); '; end if;

  -- 6. B4: email nhân viên trùng (kể cả chữ hoa / khoảng trắng) → báo dễ hiểu; sửa người cũ giữ email của mình vẫn được
  perform set_config('request.jwt.claims', as_chu, true);
  begin perform app_staff_save(jsonb_build_object('name', 'NV trùng', 'role', 'nv', 'email', ' NV.Thu09@Vi-du.local ')); m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  sid := (select id from staff where email = 'nv.thu09@vi-du.local');
  begin perform app_staff_save(jsonb_build_object('id', sid, 'name', 'NV thử đổi tên', 'role', 'nv', 'email', 'nv.thu09@vi-du.local')); m2 := 'không lỗi'; exception when others then m2 := sqlerrm; end;
  begin perform app_staff_save(jsonb_build_object('id', sid, 'name', 'NV thử', 'role', 'nv', 'email', 'chu.thu09@vi-du.local')); m3 := 'không lỗi'; exception when others then m3 := sqlerrm; end;
  begin perform app_staff_save(jsonb_build_object('name', 'NV mới 09', 'role', 'nv', 'email', 'nv2.thu09@vi-du.local')); m4 := 'không lỗi'; exception when others then m4 := sqlerrm; end;
  if m1 = 'LOI: Email này đã có trong danh sách nhân viên' and m2 = 'không lỗi' and m3 = 'LOI: Email này đã có trong danh sách nhân viên' and m4 = 'không lỗi'
     and (select count(*) from staff where lower(email) = 'nv.thu09@vi-du.local') = 1
     and (select name from staff where id = sid) = 'NV thử đổi tên'
     and (select email from staff where id = sid) = 'nv.thu09@vi-du.local'
  then ok := ok + 1; r := r || 'ĐẠT email nhân viên trùng; ';
  else bad := bad + 1; r := r || 'SAI email trùng (' || coalesce(m1, 'null') || ' | ' || coalesce(m2, 'null') || ' | ' || coalesce(m3, 'null') || ' | ' || coalesce(m4, 'null') || '); '; end if;

  -- 8. B5: web tự chuyển lượt khỏi box tạm ngừng → nhật ký "vì box tạm ngừng"; khỏi box còn khách → "vì còn khách" như cũ
  perform set_config('request.jwt.claims', as_nv, true);
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 09f', 'phone', '0900000906', 'date', d1, 'startMin', 1200, 'durMin', 120, 'people', 1, 'boxIds', jsonb_build_array('b12')));
  v1 := x->'visits'->0->>'id';
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 09g', 'phone', '0900000907', 'date', d1, 'startMin', 1200, 'durMin', 120, 'people', 1, 'boxIds', jsonb_build_array('b5')));
  kid := x->'visits'->0->>'id';
  insert into visits (box_id, status, biz_date, start_min, dur_min, people, in_at) values ('b5', 'ngoi', today, null, 180, 1, now());   -- khách lẻ đang ngồi Box 5
  update boxes set active = false where id = 'b12';
  update settings set move_before_min = 10080 where id = 1;   -- (trong giao dịch) cho lượt ngày mai vào diện tự chuyển ngay
  perform app__tick();
  m1 := (select l.action from visit_log l where l.visit_id = v1 and l.action like 'Tự chuyển%' order by l.id desc limit 1);
  m2 := (select l.action from visit_log l where l.visit_id = kid and l.action like 'Tự chuyển%' order by l.id desc limit 1);
  if m1 = 'Tự chuyển từ ' || (select name from boxes where id = 'b12') || ' vì box tạm ngừng'
     and m2 = 'Tự chuyển từ ' || (select name from boxes where id = 'b5') || ' vì còn khách'
     and (select box_id from visits where id = v1) <> 'b12' and (select box_id from visits where id = kid) <> 'b5'
  then ok := ok + 1; r := r || 'ĐẠT nhật ký tự chuyển ghi đúng lý do; ';
  else bad := bad + 1; r := r || 'SAI lý do tự chuyển (' || coalesce(m1, 'null') || ' | ' || coalesce(m2, 'null') || '); '; end if;

  -- 7. Quyền: hàm nội bộ mới không gọi được từ web; trigger có mặt
  if (case when to_regprocedure('public.app__called(text)') is null or to_regprocedure('public.app__visit_recall()') is null then false
           else not has_function_privilege('anon', 'public.app__called(text)', 'execute') and not has_function_privilege('authenticated', 'public.app__called(text)', 'execute')
            and not has_function_privilege('anon', 'public.app__visit_recall()', 'execute') and not has_function_privilege('authenticated', 'public.app__visit_recall()', 'execute') end)
     and exists (select 1 from pg_trigger where tgname = 'visits_recall' and tgrelid = 'public.visits'::regclass and not tgisinternal)
  then ok := ok + 1; r := r || 'ĐẠT quyền hàm nội bộ; ';
  else bad := bad + 1; r := r || 'SAI quyền / trigger; '; end if;

  raise exception 'REPORT>> % — % đạt, % sai', case when bad = 0 then 'ĐẠT HẾT' else 'CÓ MỤC SAI' end || ' ' || r, ok, bad;
end $$;
