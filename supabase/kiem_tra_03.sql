-- Chạy thử 03_dat_cho.sql mà KHÔNG lưu gì: gửi 01 + 02 + 03 + tệp này trong cùng một lần (hoặc trên CSDL đã có 01–03).
-- Kết quả là một lỗi có chủ ý 'REPORT>> …' → mọi thay đổi tự hoàn tác. Mỗi mục in ĐẠT / SAI(…) — phải ĐẠT hết.
do $$
declare
  r text := ''; ok int := 0; bad int := 0;
  d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1;
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  nm int := (extract(hour from now() at time zone 'Asia/Ho_Chi_Minh') * 60 + extract(minute from now() at time zone 'Asia/Ho_Chi_Minh'))::int;
  as_chu text := json_build_object('email', 'chu.thu03@vi-du.local', 'role', 'authenticated')::text;
  x jsonb; msg text; vid text; vid2 text; kid text; cid text; t jsonb;
begin
  -- Dọn sạch dữ liệu thử (mọi thứ tự hoàn tác cuối cùng)
  delete from visit_log; delete from visits; delete from bookings;
  update boxes set active = true, "window" = (id in ('b1', 'b2', 'b7', 'b8')), floor = case when substring(id from 2)::int <= 6 then 1 else 2 end where id ~ '^b\d+$';
  update settings set online_on = true, open = '08:00', close = '23:00', hold_min = 180, late_min = 15, move_before_min = 15 where id = 1;
  delete from app_secrets;
  insert into staff (email, name, role) values ('chu.thu03@vi-du.local', 'Chủ thử 03', 'chu') on conflict (email) do nothing;

  -- 1. Đặt hợp lệ (ngày mai 10:00, tầng 1 cửa sổ). mong: holdTo 13:00, box b1 hoặc b2
  perform set_config('request.jwt.claims', '', true);
  x := app_pub_book(jsonb_build_object('name', 'Khách thử', 'phone', '0987654321', 'date', d, 'startMin', 600, 'floor', 1, 'window', true));
  if x ->> 'holdTo' = '13:00' then ok := ok + 1; r := r || 'ĐẠT đặt hợp lệ; '; else bad := bad + 1; r := r || 'SAI đặt hợp lệ ' || x || '; '; end if;
  if (select k.channel || '|' || k.created_by || '|' || l.action from bookings k join visits v on v.booking_id = k.id join visit_log l on l.visit_id = v.id limit 1)
     = 'link|Khách tự đặt|Khách tự đặt qua link' then ok := ok + 1; r := r || 'ĐẠT kênh link + nhật ký; ';
  else bad := bad + 1; r := r || 'SAI kênh link; '; end if;

  -- 2. SĐT +84 trùng. mong: LOI Số này đã có lượt đặt
  begin perform app_pub_book(jsonb_build_object('name', 'Khách thử', 'phone', '+84 987 654 321', 'date', d, 'startMin', 900, 'floor', 1, 'window', false)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Số này đã có lượt đặt, nhắn quán để đổi' then ok := ok + 1; r := r || 'ĐẠT SĐT trùng; '; else bad := bad + 1; r := r || 'SAI SĐT trùng (' || msg || '); '; end if;

  -- 3. Giờ đã qua (hôm qua). mong: LOI Giờ này đã qua
  begin perform app_pub_book(jsonb_build_object('name', 'A', 'phone', '0911000001', 'date', today - 1, 'startMin', 600, 'floor', 1, 'window', false)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Giờ này đã qua' then ok := ok + 1; r := r || 'ĐẠT giờ đã qua; '; else bad := bad + 1; r := r || 'SAI giờ đã qua (' || msg || '); '; end if;

  -- 4. Sát giờ (bây giờ + 15 phút, làm tròn lên 15). mong: LOI Phải đặt trước ít nhất 30 phút (bỏ qua nếu đã gần nửa đêm)
  if nm < 1380 then
    begin perform app_pub_book(jsonb_build_object('name', 'A', 'phone', '0911000001', 'date', today, 'startMin', (nm + 29) / 15 * 15, 'floor', 1, 'window', false)); msg := 'không lỗi';
    exception when others then msg := sqlerrm; end;
    if msg in ('LOI: Phải đặt trước ít nhất 30 phút', 'LOI: Giờ này đã qua') then ok := ok + 1; r := r || 'ĐẠT sát giờ; '; else bad := bad + 1; r := r || 'SAI sát giờ (' || msg || '); '; end if;
  end if;

  -- 5. Bước 15 phút. mong: LOI không nhận đặt online
  begin perform app_pub_book(jsonb_build_object('name', 'A', 'phone', '0911000001', 'date', d, 'startMin', 610, 'floor', 1, 'window', false)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Giờ này quán không nhận đặt online' then ok := ok + 1; r := r || 'ĐẠT bước 15; '; else bad := bad + 1; r := r || 'SAI bước 15 (' || msg || '); '; end if;

  -- 6. Đặt 21:00 giữ tới 23:00. mong: holdTo 23:00
  x := app_pub_book(jsonb_build_object('name', 'B', 'phone', '0911000002', 'date', d, 'startMin', 1260, 'floor', 2, 'window', false));
  if x ->> 'holdTo' = '23:00' then ok := ok + 1; r := r || 'ĐẠT 21:00 giữ tới 23:00; '; else bad := bad + 1; r := r || 'SAI 21:00 ' || x || '; '; end if;

  -- 7. Hết loại + đua 2 phiếu cho box cuối. mong: lần 2 cùng loại cùng giờ OK, lần 3 TRUNG
  perform app_pub_book(jsonb_build_object('name', 'C', 'phone', '0911000003', 'date', d, 'startMin', 600, 'floor', 1, 'window', true));
  begin perform app_pub_book(jsonb_build_object('name', 'D', 'phone', '0911000004', 'date', d, 'startMin', 615, 'floor', 1, 'window', true)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'TRUNG: Vừa hết box loại này, chọn loại hoặc giờ khác' then ok := ok + 1; r := r || 'ĐẠT hết loại / đua; '; else bad := bad + 1; r := r || 'SAI hết loại (' || msg || '); '; end if;

  -- 8. Đếm còn box. mong: tầng 1 cửa sổ 0, tầng 1 thường 4, không có khoá tên / SĐT
  t := app_pub_avail(d, 600);
  if t -> 0 ->> 'left' = '0' and t -> 1 ->> 'left' = '4' and t::text !~ '(name|phone|Khách)' then ok := ok + 1; r := r || 'ĐẠT đếm box; ';
  else bad := bad + 1; r := r || 'SAI đếm box ' || t || '; '; end if;

  -- 9. Tự nhả: lượt đặt hôm nay, giờ hẹn cách đây 20 phút (chèn thẳng). mong: vang + nhật ký
  if nm between 500 and 1320 then
    insert into customers (name, phone) values ('Trễ', '0911000009') returning id into cid;
    insert into bookings (customer_id, biz_date, start_min, dur_min, channel, created_by) values (cid, today, (nm - 20) / 15 * 15, 180, 'tiktok', 'thử') returning id into kid;
    insert into visits (booking_id, box_id, customer_id, status, biz_date, start_min, dur_min) values (kid, 'b5', cid, 'dat', today, (nm - 20) / 15 * 15, 180) returning id into vid;
    perform app__tick();
    if (select status from visits where id = vid) = 'vang' and exists (select 1 from visit_log where visit_id = vid and action = 'Tự nhả: quá 15 phút chưa đến')
    then ok := ok + 1; r := r || 'ĐẠT tự nhả; '; else bad := bad + 1; r := r || 'SAI tự nhả; '; end if;

    -- 10. Tự chuyển: b7 có khách ngồi, lượt đặt b7 sau 10 phút. mong: chuyển sang b8
    insert into visits (box_id, status, biz_date, dur_min, in_at) values ('b7', 'ngoi', today, 180, now() - interval '200 minutes');
    insert into bookings (customer_id, biz_date, start_min, dur_min, channel, created_by) values (cid, today, (nm + 10) / 15 * 15 + 15, 180, 'tiktok', 'thử') returning id into kid;
    insert into visits (booking_id, box_id, customer_id, status, biz_date, start_min, dur_min) values (kid, 'b7', cid, 'dat', today, (nm + 10) / 15 * 15 + 15, 180) returning id into vid2;
    if (select app__vn_ts(today, start_min) - now() <= interval '15 minutes' from visits where id = vid2) then
      perform app__tick();
      if (select box_id from visits where id = vid2) = 'b8' then ok := ok + 1; r := r || 'ĐẠT tự chuyển; '; else bad := bad + 1; r := r || 'SAI tự chuyển (' || (select box_id from visits where id = vid2) || '); '; end if;
    else
      update visits set start_min = start_min - 15 where id = vid2;
      perform app__tick();
      if (select box_id from visits where id = vid2) = 'b8' then ok := ok + 1; r := r || 'ĐẠT tự chuyển; '; else bad := bad + 1; r := r || 'SAI tự chuyển (' || (select box_id from visits where id = vid2) || '); '; end if;
    end if;

    -- 11. Hết box để chuyển: mọi box khác có khách. mong: không đổi box, nằm trong danh sách kẹt
    update visits set box_id = 'b7' where id = vid2;
    insert into visits (box_id, status, biz_date, dur_min, in_at) select id, 'ngoi', today, 180, now() - interval '10 minutes' from boxes where id not in ('b7') and not exists (select 1 from visits y where y.box_id = boxes.id and y.status = 'ngoi');
    perform app__tick();
    if (select box_id from visits where id = vid2) = 'b7' and app__stuck() ? vid2 then ok := ok + 1; r := r || 'ĐẠT kẹt không chuyển; ';
    else bad := bad + 1; r := r || 'SAI kẹt; '; end if;
  else
    r := r || '(bỏ qua tự nhả / chuyển: ngoài giờ mở cửa); ';
  end if;

  -- 12. Quyền anon: không đọc bảng, không gọi hàm nhân viên; gọi được hàm công khai
  begin perform app_booking_create(jsonb_build_object('name', 'X', 'phone', '0911000020', 'date', d, 'startMin', 600, 'durMin', 180, 'boxIds', jsonb_build_array('b9'))); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if not has_table_privilege('anon', 'public.visits', 'select') and msg like 'QUYEN:%'
     and has_function_privilege('anon', 'public.app_pub_book(jsonb)', 'execute') and not has_function_privilege('anon', 'public.app__tick()', 'execute')
     and not has_function_privilege('anon', 'public.app_tick()', 'execute') and not has_function_privilege('anon', 'public.app__pick_box(date, int, int, int, boolean, boolean, text, boolean)', 'execute')
  then ok := ok + 1; r := r || 'ĐẠT quyền anon; '; else bad := bad + 1; r := r || 'SAI quyền anon (' || msg || '); '; end if;

  -- 13. Nhân viên: bước 15 + cắt giờ giữ
  perform set_config('request.jwt.claims', as_chu, true);
  x := app_booking_create(jsonb_build_object('name', 'NV ghi', 'phone', '0911000010', 'date', d, 'startMin', 1275, 'durMin', 180, 'boxIds', jsonb_build_array('b3')));
  if (x -> 'visits' -> 0 ->> 'durMin') = '105' then ok := ok + 1; r := r || 'ĐẠT phiếu NV 21:15 giữ 105 phút; '; else bad := bad + 1; r := r || 'SAI phiếu NV ' || (x -> 'visits' -> 0 ->> 'durMin') || '; '; end if;
  begin perform app_booking_create(jsonb_build_object('name', 'NV ghi', 'phone', '0911000011', 'date', d, 'startMin', 610, 'durMin', 180, 'boxIds', jsonb_build_array('b4'))); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Giờ phải theo bước 15 phút' then ok := ok + 1; r := r || 'ĐẠT NV bước 15; '; else bad := bad + 1; r := r || 'SAI NV bước 15 (' || msg || '); '; end if;

  -- 14. Box có tầng / cửa sổ; tắt đặt online
  x := app_box_save(jsonb_build_object('id', 'b3', 'name', 'Box 3', 'active', true, 'sort', 3, 'floor', 2, 'window', true));
  if (select floor || '|' || "window" from boxes where id = 'b3') = '2|true' then ok := ok + 1; r := r || 'ĐẠT lưu tầng / cửa sổ; '; else bad := bad + 1; r := r || 'SAI lưu tầng; '; end if;
  perform app_settings_save(jsonb_build_object('onlineOn', false, 'shopPhone', '0900 000 000'));
  perform set_config('request.jwt.claims', '', true);
  begin perform app_pub_book(jsonb_build_object('name', 'E', 'phone', '0911000012', 'date', d, 'startMin', 1200, 'floor', 1, 'window', false)); msg := 'không lỗi';
  exception when others then msg := sqlerrm; end;
  if msg = 'LOI: Hiện quán nhận đặt qua tin nhắn' and app_pub_info() ->> 'shopPhone' = '0900 000 000' then ok := ok + 1; r := r || 'ĐẠT tắt online + hotline; ';
  else bad := bad + 1; r := r || 'SAI tắt online (' || msg || '); '; end if;

  -- 15. Kiểm mã "Tôi không phải máy" (gọi Cloudflare) TRƯỚC khi khoá chung — không để người lạ làm treo bảng box
  t := to_jsonb(pg_get_functiondef('public.app_pub_book(jsonb)'::regprocedure));
  if position('app__captcha_ok' in t #>> '{}') < position('pg_advisory_xact_lock' in t #>> '{}') then ok := ok + 1; r := r || 'ĐẠT kiểm mã trước khi khoá; ';
  else bad := bad + 1; r := r || 'SAI kiểm mã sau khi khoá; '; end if;

  -- 16. Mã có ký tự lạ (chèn tham số) → từ chối, không gửi đi
  insert into app_secrets (k, v) values ('turnstile', 'bi-mat-thu') on conflict (k) do update set v = excluded.v;
  if not app__captcha_ok('abc&secret=khac') then ok := ok + 1; r := r || 'ĐẠT mã lạ bị từ chối; '; else bad := bad + 1; r := r || 'SAI mã lạ lọt; '; end if;
  delete from app_secrets;

  -- 17. Khách tự đặt bằng SĐT của khách cũ: KHÔNG đổi tên khách cũ, tên gõ vào ghi ở ghi chú phiếu
  update settings set online_on = true where id = 1;
  insert into customers (name, phone, tiktok) values ('Khách quen', '0911000020', '') returning id into cid;
  perform app_pub_book(jsonb_build_object('name', 'abc', 'phone', '0911000020', 'date', d, 'startMin', 1200, 'floor', 2, 'window', false));
  if (select name from customers where id = cid) = 'Khách quen' and (select note from bookings where customer_id = cid order by created_at desc limit 1) like '%abc%'
  then ok := ok + 1; r := r || 'ĐẠT giữ tên khách cũ; '; else bad := bad + 1; r := r || 'SAI đổi tên khách cũ (' || (select name from customers where id = cid) || '); '; end if;

  -- 18. Nhân viên ghi 5 giờ → giữ 3 giờ (anh Tiến 03/12: phiếu nhân viên cũng tối đa 3 giờ)
  perform set_config('request.jwt.claims', as_chu, true);
  x := app_booking_create(jsonb_build_object('name', 'NV ghi', 'phone', '0911000030', 'date', d, 'startMin', 480, 'durMin', 300, 'boxIds', jsonb_build_array('b6')));
  if (x -> 'visits' -> 0 ->> 'durMin') = '180' then ok := ok + 1; r := r || 'ĐẠT NV giữ tối đa 3 giờ; '; else bad := bad + 1; r := r || 'SAI NV giữ ' || (x -> 'visits' -> 0 ->> 'durMin') || '; '; end if;
  perform set_config('request.jwt.claims', '', true);

  -- 19. Tạm dừng đặt online 30 phút sau đợt dồn 10 phiếu / 10 phút
  update bookings set created_at = now() - interval '1 day' where channel = 'link';
  insert into customers (name, phone, tiktok) values ('Dồn', '0911000040', '') returning id into cid;
  for i in 1..10 loop
    insert into bookings (customer_id, biz_date, start_min, dur_min, people, channel, note, created_by, created_at)
      values (cid, d + 2, 480 + i * 15, 60, 1, 'link', '', 'thử', now() - interval '20 minutes' - make_interval(secs => i));
  end loop;
  msg := app__online_paused()::text;
  update bookings set created_at = created_at - interval '11 minutes' where customer_id = cid;
  if msg = 'true' and not app__online_paused() then ok := ok + 1; r := r || 'ĐẠT tạm dừng 30 phút; '; else bad := bad + 1; r := r || 'SAI tạm dừng (' || msg || '); '; end if;

  raise exception 'REPORT>> % — % đạt, % sai', case when bad = 0 then 'ĐẠT HẾT' else 'CÓ MỤC SAI' end || ' ' || r, ok, bad;
end $$;
