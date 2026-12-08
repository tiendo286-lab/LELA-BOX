-- Chạy thử 04_ghi_chu_khach.sql mà KHÔNG lưu gì: gửi 04 + tệp này trong cùng một lần (CSDL đã có 01–03).
-- Kết quả là một lỗi có chủ ý 'REPORT>> …' → mọi thay đổi tự hoàn tác. Mỗi mục in ĐẠT / SAI(…) — phải ĐẠT hết.
do $$
declare
  r text := ''; ok int := 0; bad int := 0;
  d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1;
  msg text; cid text; nt text;
begin
  delete from visit_log; delete from visits; delete from bookings;
  update boxes set active = true where id ~ '^b\d+$';
  update settings set online_on = true, open = '08:00', close = '23:00', hold_min = 180, late_min = 15 where id = 1;
  delete from app_secrets;
  perform set_config('request.jwt.claims', '', true);

  -- 1. Ghi chú có khoảng trắng thừa → lưu gọn "Khách ghi: …"
  perform app_pub_book(jsonb_build_object('name', 'Khách thử 04', 'phone', '0987004001', 'date', d, 'startMin', 600, 'floor', 1, 'window', false, 'note', '  cần   ổ cắm  '));
  select k.note into nt from bookings k join customers c on c.id = k.customer_id where c.phone = '0987004001';
  if nt = 'Khách ghi: cần ổ cắm' then ok := ok + 1; r := r || 'ĐẠT lưu ghi chú; '; else bad := bad + 1; r := r || 'SAI lưu ghi chú (' || coalesce(nt, 'null') || '); '; end if;

  -- 2. Không ghi chú → phiếu để trống
  perform app_pub_book(jsonb_build_object('name', 'Khách thử 04b', 'phone', '0987004002', 'date', d, 'startMin', 660, 'floor', 1, 'window', false));
  select k.note into nt from bookings k join customers c on c.id = k.customer_id where c.phone = '0987004002';
  if nt = '' then ok := ok + 1; r := r || 'ĐẠT không ghi chú; '; else bad := bad + 1; r := r || 'SAI không ghi chú (' || coalesce(nt, 'null') || '); '; end if;

  -- 3. Khách cũ gõ tên khác + ghi chú → giữ tên cũ, phiếu ghi cả hai
  insert into customers (name, phone, tiktok) values ('Khách quen 04', '0987004003', '') returning id into cid;
  perform app_pub_book(jsonb_build_object('name', 'abc', 'phone', '0987004003', 'date', d, 'startMin', 720, 'floor', 2, 'window', false, 'note', 'đi 2 người'));
  select k.note into nt from bookings k where k.customer_id = cid;
  if nt = 'Tên khách nhập: abc · Khách ghi: đi 2 người' and (select name from customers where id = cid) = 'Khách quen 04'
  then ok := ok + 1; r := r || 'ĐẠT khách cũ + ghi chú; '; else bad := bad + 1; r := r || 'SAI khách cũ + ghi chú (' || coalesce(nt, 'null') || '); '; end if;

  -- 4. Ghi chú quá 200 chữ → báo lỗi, không tạo phiếu
  begin perform app_pub_book(jsonb_build_object('name', 'Khách thử 04d', 'phone', '0987004004', 'date', d, 'startMin', 780, 'floor', 1, 'window', false, 'note', repeat('x', 201))); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Ghi chú dài quá (tối đa 200 chữ)' and not exists (select 1 from customers where phone = '0987004004')
  then ok := ok + 1; r := r || 'ĐẠT ghi chú dài; '; else bad := bad + 1; r := r || 'SAI ghi chú dài (' || msg || '); '; end if;

  -- 5. Người lạ (anon) vẫn được gọi app_pub_book
  if has_function_privilege('anon', 'public.app_pub_book(jsonb)', 'execute') then ok := ok + 1; r := r || 'ĐẠT anon gọi được; ';
  else bad := bad + 1; r := r || 'SAI anon mất quyền; '; end if;

  raise exception 'REPORT>> % — % đạt, % sai', case when bad = 0 then 'ĐẠT HẾT' else 'CÓ MỤC SAI' end || ' ' || r, ok, bad;
end $$;
