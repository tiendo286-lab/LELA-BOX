-- Chạy thử 10_sua_doi_box.sql mà KHÔNG lưu gì: gửi 10 + tệp này trong cùng một lần (CSDL đã có 01–09).
-- Kết quả là một lỗi có chủ ý 'REPORT>> …' → mọi thay đổi tự hoàn tác. Mỗi mục in ĐẠT / SAI(…) — phải ĐẠT hết.
-- Không xoá dữ liệu có sẵn: dùng ngày kia + 3 và box tự chọn; tầng / cửa sổ / tạm ngừng chỉnh trong giao dịch.
do $$
declare
  r text := ''; ok int := 0; bad int := 0;
  d3 date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 3;
  as_nv text := json_build_object('email', 'nv.thu10@vi-du.local', 'role', 'authenticated')::text;
  x jsonb; v1 text; v2 text; v3 text; k3 text; g text; m1 text; m2 text; m3 text; n1 int; n2 int; fb text; sb text;
begin
  insert into staff (email, name, role) values ('nv.thu10@vi-du.local', 'NV thử 10', 'nv') on conflict (email) do update set name = excluded.name, role = excluded.role;
  perform set_config('request.jwt.claims', as_nv, true);
  update boxes set active = true, floor = 1, "window" = false where id in ('b1', 'b2', 'b3', 'b4');
  update boxes set active = true, floor = 2, "window" = false where id = 'b9';
  update boxes set active = true, floor = 1, "window" = true where id = 'b11';
  -- ngày d3 dọn trong giao dịch để chắc chắn trống (tự hoàn tác)
  delete from visit_log where visit_id in (select id from visits where biz_date = d3);
  delete from visits where biz_date = d3; delete from bookings where biz_date = d3;

  -- 1. Lượt đã đặt đổi sang box tạm ngừng → chặn
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 10a', 'phone', '0900000981', 'date', d3, 'startMin', 600, 'durMin', 120, 'people', 1, 'boxIds', jsonb_build_array('b1')));
  v1 := x->'visits'->0->>'id';
  update boxes set active = false where id = 'b4';
  begin perform app_move_box(v1, 'b4'); m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  update boxes set active = true where id = 'b4';
  if m1 = 'LOI: Box 4 đang tạm ngừng' and (select box_id from visits where id = v1) = 'b1'
  then ok := ok + 1; r := r || 'ĐẠT lượt đặt → box tạm ngừng bị chặn; ';
  else bad := bad + 1; r := r || 'SAI box tạm ngừng (' || m1 || '); '; end if;

  -- 2. Box không có → câu dễ hiểu
  begin perform app_move_box(v1, 'bx'); m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  if m1 = 'LOI: Không tìm thấy box này, tải lại trang' then ok := ok + 1; r := r || 'ĐẠT box không có; ';
  else bad := bad + 1; r := r || 'SAI box không có (' || m1 || '); '; end if;

  -- 3. Đổi sang chính box đang giữ → không ghi nhật ký (cả lượt đặt lẫn khách đang ngồi)
  select b.id into fb from boxes b where b.active and b.id not in ('b4', 'b9', 'b11') and not exists (select 1 from visits y where y.box_id = b.id and y.status = 'ngoi') order by b.sort limit 1;
  x := app_walk_in(jsonb_build_object('boxId', fb, 'name', 'Khách thử 10c', 'people', 1)); g := x->>'id';
  select count(*) into n1 from visit_log where visit_id in (v1, g);
  perform app_move_box(v1, 'b1'); perform app_move_box(g, fb);
  select count(*) into n2 from visit_log where visit_id in (v1, g);
  if n1 = n2 and (select box_id from visits where id = v1) = 'b1' and (select box_id from visits where id = g) = fb
  then ok := ok + 1; r := r || 'ĐẠT đổi sang chính box: không ghi thừa; ';
  else bad := bad + 1; r := r || 'SAI chính box (' || n1 || ' → ' || n2 || '); '; end if;

  -- 4. Lượt khách tự đặt (muốn tầng 1 cửa sổ, Box 11) bị nhân viên đổi sang Box 9 (tầng 2 thường) → phiếu nhớ tầng 2 thường; phiếu nhân viên ghi giữ trống
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 10d', 'phone', '0900000984', 'date', d3, 'startMin', 840, 'durMin', 180, 'people', 1, 'boxIds', jsonb_build_array('b11'), 'channel', 'link'));
  k3 := x->'booking'->>'id'; v3 := x->'visits'->0->>'id';
  update bookings set want_floor = 1, want_window = true where id = k3;
  perform app_move_box(v3, 'b9');
  m1 := (select coalesce(want_floor::text, 'null') || '/' || coalesce(want_window::text, 'null') from bookings where id = k3);
  perform app_move_box(v1, 'b2');
  m2 := (select coalesce(want_floor::text, 'null') || '/' || coalesce(want_window::text, 'null') from bookings where id = (select booking_id from visits where id = v1));
  if m1 = '2/false' and m2 = 'null/null' and (select box_id from visits where id = v3) = 'b9'
  then ok := ok + 1; r := r || 'ĐẠT nhân viên đổi box: phiếu khách tự đặt nhớ loại mới; ';
  else bad := bad + 1; r := r || 'SAI nhớ loại box (' || m1 || ' | ' || m2 || '); '; end if;

  -- 5. Như cũ: lượt đặt sang box có người giữ giờ đó → TRUNG; sang box trống → được, nhật ký "Đổi box"
  x := app_booking_create(jsonb_build_object('name', 'Khách thử 10e', 'phone', '0900000985', 'date', d3, 'startMin', 660, 'durMin', 60, 'people', 1, 'boxIds', jsonb_build_array('b3')));
  v2 := x->'visits'->0->>'id';
  begin perform app_move_box(v2, 'b2'); m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  perform app_move_box(v2, 'b4');
  m2 := (select action || ' ' || detail from visit_log where visit_id = v2 order by id desc limit 1);
  if m1 = 'TRUNG: Box 2 đã có người giữ giờ này' and m2 = 'Đổi box Box 3 → Box 4'
  then ok := ok + 1; r := r || 'ĐẠT trùng giờ vẫn chặn, đổi được ghi nhật ký; ';
  else bad := bad + 1; r := r || 'SAI trùng / nhật ký (' || m1 || ' | ' || coalesce(m2, 'null') || '); '; end if;

  -- 6. Như cũ: khách đang ngồi sang box tạm ngừng → LOI; sang box đang có khách → TRUNG
  select b.id into sb from boxes b where b.active and b.id not in ('b4', 'b9', 'b11') and b.id <> fb and not exists (select 1 from visits y where y.box_id = b.id and y.status = 'ngoi') order by b.sort limit 1;
  x := app_walk_in(jsonb_build_object('boxId', sb, 'name', 'Khách thử 10f', 'people', 1));
  update boxes set active = false where id = 'b4';
  begin perform app_move_box(g, 'b4'); m1 := 'không lỗi'; exception when others then m1 := sqlerrm; end;
  update boxes set active = true where id = 'b4';
  begin perform app_move_box(g, sb); m2 := 'không lỗi'; exception when others then m2 := sqlerrm; end;
  m3 := (select name from boxes where id = sb);
  if m1 = 'LOI: Box này đang tạm ngừng' and m2 = 'TRUNG: ' || m3 || ' đang có khách'
  then ok := ok + 1; r := r || 'ĐẠT khách đang ngồi: tạm ngừng / có khách vẫn chặn; ';
  else bad := bad + 1; r := r || 'SAI khách đang ngồi (' || m1 || ' | ' || m2 || '); '; end if;

  -- 7. Quyền gọi giữ như cũ
  if has_function_privilege('authenticated', 'public.app_move_box(text, text)', 'execute')
     and not has_function_privilege('anon', 'public.app_move_box(text, text)', 'execute')
  then ok := ok + 1; r := r || 'ĐẠT quyền gọi; ';
  else bad := bad + 1; r := r || 'SAI quyền gọi; '; end if;

  raise exception 'REPORT>> % — % đạt, % sai', (case when bad = 0 then 'ĐẠT HẾT ' else '' end) || r, ok, bad;
end $$;
