-- Chạy thử 07_khach_vang_nhac_goi.sql mà KHÔNG lưu gì: gửi 07 + tệp này trong cùng một lần (CSDL đã có 01–06).
-- Kết quả là một lỗi có chủ ý 'REPORT>> …' → mọi thay đổi tự hoàn tác. Mỗi mục in ĐẠT / SAI(…) — phải ĐẠT hết.
do $$
declare
  r text := ''; ok int := 0; bad int := 0;
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  d1 date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1;
  as_nv text := json_build_object('email', 'nv.thu07@vi-du.local', 'role', 'authenticated')::text;
  ca text; cb text; cc text; k text; vd text; vve text; x jsonb; msg text;
begin
  if exists (select 1 from orders) then raise exception 'REPORT>> DỪNG: đang có hoá đơn, không chạy thử (bài thử xoá lượt)'; end if;
  delete from visit_log; delete from visits; delete from bookings; delete from pub_tickets; delete from customers;
  update boxes set active = true where id ~ '^b\d+$';
  insert into staff (email, name, role) values ('nv.thu07@vi-du.local', 'NV thử', 'nv')
    on conflict (email) do update set name = excluded.name, role = excluded.role;
  perform set_config('request.jwt.claims', as_nv, true);

  -- Khách A: 2 lần không đến + 1 lần đến + 1 lượt huỷ (không tính), tạo 20 ngày trước, đặt ngày mai 15:00
  -- Khách B: mới tạo hôm nay, chưa đến, chưa vắng, đặt ngày mai 16:00
  -- Khách C: tạo 8 ngày trước, 3 lần đến, 1 lần không đến
  insert into customers (name, phone, created_at) values ('Khách A thử', '0900000701', now() - interval '20 days') returning id into ca;
  insert into customers (name, phone, created_at) values ('Khách B thử', '0900000702', now()) returning id into cb;
  insert into customers (name, phone, created_at) values ('Khách C thử', '0900000703', now() - interval '8 days') returning id into cc;
  insert into visits (box_id, customer_id, status, biz_date, start_min) values
    ('b1', ca, 'vang', today - 10, 600), ('b1', ca, 'vang', today - 5, 600), ('b2', ca, 've', today - 3, 600), ('b3', ca, 'huy', today - 2, 600),
    ('b2', cc, 'vang', today - 4, 900), ('b4', cc, 've', today - 4, 600), ('b4', cc, 've', today - 6, 600), ('b4', cc, 've', today - 7, 600);
  insert into bookings (customer_id, biz_date, start_min, dur_min) values (ca, d1, 900, 180) returning id into k;
  insert into visits (booking_id, box_id, customer_id, status, biz_date, start_min) values (k, 'b5', ca, 'dat', d1, 900) returning id into vd;
  insert into bookings (customer_id, biz_date, start_min, dur_min) values (cb, d1, 960, 180) returning id into k;
  insert into visits (booking_id, box_id, customer_id, status, biz_date, start_min) values (k, 'b6', cb, 'dat', d1, 960);

  -- 1. app_snapshot: mỗi khách có noShows (chỉ đếm 'vang', lượt huỷ không tính)
  x := app_snapshot(d1);
  if (select (e->>'noShows')::int from jsonb_array_elements(x->'customers') e where e->>'id' = ca) = 2
     and (select (e->>'noShows')::int from jsonb_array_elements(x->'customers') e where e->>'id' = cb) = 0
  then ok := ok + 1; r := r || 'ĐẠT noShows trong bảng box; ';
  else bad := bad + 1; r := r || 'SAI noShows (' || coalesce((x->'customers')::text, 'null') || '); '; end if;

  -- 2. Đã gọi xác nhận lần 1: nhật ký 1 dòng, tên nhân viên, "Hẹn 15:00 · Box …"
  x := app_visit_called(vd);
  if (select count(*) from visit_log where visit_id = vd and action = 'Đã gọi xác nhận') = 1
     and (select by_name from visit_log where visit_id = vd and action = 'Đã gọi xác nhận') = 'NV thử'
     and (select detail from visit_log where visit_id = vd and action = 'Đã gọi xác nhận') like 'Hẹn 15:00 · %'
     and exists (select 1 from jsonb_array_elements(x->'log') l where l->>'action' = 'Đã gọi xác nhận')
  then ok := ok + 1; r := r || 'ĐẠT đã gọi xác nhận; ';
  else bad := bad + 1; r := r || 'SAI đã gọi xác nhận (' || coalesce((x->'log')::text, 'null') || '); '; end if;

  -- 3. Bấm lần 2 (hai máy cùng bấm): không lỗi, vẫn 1 dòng
  begin x := app_visit_called(vd); msg := 'ok'; exception when others then msg := sqlerrm; end;
  if msg = 'ok' and (select count(*) from visit_log where visit_id = vd and action = 'Đã gọi xác nhận') = 1
  then ok := ok + 1; r := r || 'ĐẠT bấm 2 lần vẫn 1 dòng; ';
  else bad := bad + 1; r := r || 'SAI bấm 2 lần (' || msg || '); '; end if;

  -- 4. Lượt không ở trạng thái Đã đặt (đã về) → báo lỗi
  select id into vve from visits where customer_id = ca and status = 've' limit 1;
  begin perform app_visit_called(vve); msg := 'không lỗi'; exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Lượt này không ở trạng thái Đã đặt' then ok := ok + 1; r := r || 'ĐẠT lượt đã về thì báo lỗi; ';
  else bad := bad + 1; r := r || 'SAI lượt đã về (' || msg || '); '; end if;

  -- 5. Chưa đăng nhập → QUYEN
  perform set_config('request.jwt.claims', '', true);
  begin perform app_visit_called(vd); msg := 'không lỗi'; exception when others then msg := sqlerrm; end;
  perform set_config('request.jwt.claims', as_nv, true);
  if msg like 'QUYEN:%' then ok := ok + 1; r := r || 'ĐẠT chưa đăng nhập bị chặn; ';
  else bad := bad + 1; r := r || 'SAI chưa đăng nhập (' || msg || '); '; end if;

  -- 6. Ba danh sách: mới (7 ngày), đến nhiều nhất (bỏ khách 0 lượt), từng không đến (nhiều nhất trước); đủ 6 khoá
  x := app_customers_lists();
  if exists (select 1 from jsonb_array_elements(x->'moi') e where e->'customer'->>'id' = cb)
     and not exists (select 1 from jsonb_array_elements(x->'moi') e where e->'customer'->>'id' in (ca, cc))
     and jsonb_array_length(x->'nhieu') = 2 and x->'nhieu'->0->'customer'->>'id' = cc and x->'nhieu'->1->'customer'->>'id' = ca
     and jsonb_array_length(x->'vang') = 2 and x->'vang'->0->'customer'->>'id' = ca and x->'vang'->1->'customer'->>'id' = cc
     and (select array_agg(kk order by kk) from jsonb_object_keys(x->'vang'->0) kk) = array['createdAt', 'customer', 'noShows', 'topBox', 'visits', 'visitsCount']
  then ok := ok + 1; r := r || 'ĐẠT ba danh sách; ';
  else bad := bad + 1; r := r || 'SAI ba danh sách (' || coalesce(x::text, 'null') || '); '; end if;

  -- 7. Mỗi danh sách tối đa 30 khách
  insert into customers (name, phone) select 'Mới thử ' || g, '09007100' || lpad(g::text, 2, '0') from generate_series(1, 35) g;
  x := app_customers_lists();
  if jsonb_array_length(x->'moi') = 30 then ok := ok + 1; r := r || 'ĐẠT tối đa 30; ';
  else bad := bad + 1; r := r || 'SAI tối đa 30 (' || jsonb_array_length(x->'moi') || '); '; end if;

  -- 8. Tìm khách vẫn chạy, cùng dạng (thêm createdAt)
  x := app_customers_find('0900000701');
  if jsonb_array_length(x) = 1 and (x->0->>'noShows')::int = 2 and (x->0->>'visitsCount')::int = 1 and x->0 ? 'createdAt' and x->0->>'topBox' = 'Box 2'
  then ok := ok + 1; r := r || 'ĐẠT tìm khách; ';
  else bad := bad + 1; r := r || 'SAI tìm khách (' || coalesce(x::text, 'null') || '); '; end if;

  -- 9. Quyền: web khách (anon) không gọi được; nhân viên gọi được hàm app_*, không gọi được hàm nội bộ
  if not has_function_privilege('anon', 'public.app_customers_lists()', 'execute')
     and not has_function_privilege('anon', 'public.app_visit_called(text)', 'execute')
     and not has_function_privilege('anon', 'public.app__customer_card(public.customers)', 'execute')
     and not has_function_privilege('anon', 'public.app_snapshot(date)', 'execute')
     and has_function_privilege('authenticated', 'public.app_customers_lists()', 'execute')
     and has_function_privilege('authenticated', 'public.app_visit_called(text)', 'execute')
     and has_function_privilege('authenticated', 'public.app_snapshot(date)', 'execute')
     and has_function_privilege('authenticated', 'public.app_customers_find(text)', 'execute')
     and not has_function_privilege('authenticated', 'public.app__customer_card(public.customers)', 'execute')
  then ok := ok + 1; r := r || 'ĐẠT quyền; '; else bad := bad + 1; r := r || 'SAI quyền; '; end if;

  raise exception 'REPORT>> % — % đạt, % sai', case when bad = 0 then 'ĐẠT HẾT' else 'CÓ MỤC SAI' end || ' ' || r, ok, bad;
end $$;
