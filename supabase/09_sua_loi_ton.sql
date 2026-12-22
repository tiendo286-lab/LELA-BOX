-- Bước 09 (22/12/2026, anh Tiến chọn "Sửa cả hai đợt"): sửa 4 lỗi nhỏ còn tồn. Chạy lại nhiều lần không sao.
-- B1. Số "+84 0366…" (gõ cả 84 lẫn số 0) không còn đọc thành "00366…": bỏ 84, còn lại đã có 0 thì không thêm 0 nữa.
-- B2. Sửa phiếu nhóm đã có box vào ngồi / đã về: box đã vào + box còn đặt của cả phiếu tối đa 3 (trước chỉ đếm box còn đặt).
-- B3. Lượt đã "Đã gọi xác nhận" mà bị đổi sang ngày khác (nhân viên sửa phiếu hoặc khách tự đổi qua link):
--     ghi nhật ký "Đổi sang ngày khác, cần gọi lại" → web nhắc gọi lại như chưa gọi; app_visit_called cho ghi cuộc gọi mới sau dấu đó.
-- B4. Lưu nhân viên trùng email: báo "Email này đã có trong danh sách nhân viên" thay cho lỗi thô của máy chủ.
-- B5 (người duyệt 22/12, cùng gốc A2): web tự chuyển lượt khỏi box TẠM NGỪNG thì nhật ký ghi "vì box tạm ngừng" (trước luôn ghi "vì còn khách").
-- Thân hàm chép từ bản đang chạy trên máy chủ (pg_get_functiondef 22/12), chỉ thêm đúng phần sửa.

-- ===== B1. Chuẩn hoá số điện thoại (giống normPhone ở web rules.js) =====
create or replace function public.app__norm_phone(p text) returns text
language sql immutable as $$
  select case when d like '84%' and length(d) >= 11
              then case when substr(d, 3, 1) = '0' then substr(d, 3) else '0' || substr(d, 3) end
              else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') d) x
$$;

-- ===== B2. Sửa phiếu: box đã vào / đã về của phiếu + box đặt mới ≤ 3 =====
create or replace function public.app_booking_update(p_id text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k bookings; open_ids text[]; same boolean; cid text; bid text; v visits; i int := 0; n int; left_p int; ppl int; s settings; v_out jsonb; nu int;
begin
  perform app__need();
  perform pg_advisory_xact_lock(4242);
  select * into k from bookings where id = p_id;
  if k.id is null then raise exception 'LOI: Không tìm thấy phiếu'; end if;
  select * into s from settings where id = 1;
  select coalesce(array_agg(id), '{}') into open_ids from visits where booking_id = p_id and status = 'dat';
  same := (p ->> 'date')::date = k.biz_date and (p ->> 'startMin')::int = k.start_min;
  perform app__check_booking(p, open_ids, same);
  -- Box của phiếu đã vào ngồi / đã về vẫn tính vào giới hạn 3 box của một phiếu (giống groupBoxError ở web rules.js)
  select count(*) into nu from visits where booking_id = p_id and status in ('ngoi', 've');
  if nu > 0 and nu + jsonb_array_length(coalesce(p -> 'boxIds', '[]'::jsonb)) > 3 then
    raise exception 'LOI: Phiếu đã có % box vào, cả phiếu tối đa 3 box', nu;
  end if;
  cid := app__customer_upsert(p ->> 'name', p ->> 'phone', p ->> 'tiktok');
  update bookings set customer_id = cid, biz_date = (p ->> 'date')::date, start_min = (p ->> 'startMin')::int, dur_min = (p ->> 'durMin')::int,
    people = greatest(1, coalesce((p ->> 'people')::int, 1)), channel = coalesce(p ->> 'channel', channel), note = coalesce(p ->> 'note', '')
  where id = p_id;
  n := jsonb_array_length(p -> 'boxIds'); left_p := greatest(1, coalesce((p ->> 'people')::int, 1));
  -- Bỏ box không còn trong phiếu trước, để không vướng ràng buộc trùng
  for v in select * from visits where booking_id = p_id and status = 'dat' and not (box_id = any (select jsonb_array_elements_text(p -> 'boxIds'))) loop
    update visits set status = 'huy' where id = v.id; perform app__log(v.id, 'Bỏ box khỏi phiếu');
  end loop;
  for bid in select jsonb_array_elements_text(p -> 'boxIds') loop
    i := i + 1;
    ppl := case when i = n then greatest(1, left_p) else least(s.per_box, greatest(1, left_p - (n - i))) end;
    left_p := left_p - ppl;
    select * into v from visits where booking_id = p_id and status = 'dat' and box_id = bid limit 1;
    if v.id is null then
      insert into visits (booking_id, box_id, customer_id, status, biz_date, start_min, dur_min, people)
      values (p_id, bid, cid, 'dat', (p ->> 'date')::date, (p ->> 'startMin')::int, (p ->> 'durMin')::int, ppl) returning * into v;
      perform app__log(v.id, 'Thêm box vào phiếu');
    else
      update visits set customer_id = cid, biz_date = (p ->> 'date')::date, start_min = (p ->> 'startMin')::int, dur_min = (p ->> 'durMin')::int, people = ppl where id = v.id;
      perform app__log(v.id, 'Sửa phiếu');
    end if;
  end loop;
  select coalesce(jsonb_agg(app__visit_json(x)), '[]'::jsonb) into v_out from visits x where x.booking_id = p_id;
  return jsonb_build_object('booking', (select jsonb_build_object('id', id, 'customerId', customer_id, 'date', biz_date, 'startMin', start_min, 'durMin', dur_min,
    'people', people, 'channel', channel, 'note', note, 'createdBy', created_by, 'createdAt', app__ms(created_at)) from bookings where id = p_id), 'visits', v_out);
exception when exclusion_violation then
  raise exception 'TRUNG: Vừa có người đặt giờ này';
end $$;

-- ===== B3. Đã gọi xác nhận → đổi sang ngày khác thì cần gọi lại =====
-- Lượt đang được tính là "đã gọi": có cuộc gọi ghi SAU dấu "Đổi sang ngày khác, cần gọi lại" gần nhất (giống calledLog ở web board.js)
create or replace function public.app__called(p_visit text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from visit_log l where l.visit_id = p_visit and l.action = 'Đã gọi xác nhận'
                   and l.id > coalesce((select max(m.id) from visit_log m where m.visit_id = p_visit and m.action = 'Đổi sang ngày khác, cần gọi lại'), 0))
$$;

-- Mọi đường đổi ngày của lượt còn Đã đặt (nhân viên sửa phiếu, khách tự đổi qua link) đều đi qua đây
create or replace function public.app__visit_recall() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'dat' and new.biz_date is distinct from old.biz_date and app__called(new.id) then
    insert into visit_log (visit_id, by_name, action, detail)
    values (new.id, coalesce(nullif((app__me()).name, ''), 'Khách tự đổi'), 'Đổi sang ngày khác, cần gọi lại',
            'Hẹn mới ' || to_char(new.biz_date, 'DD/MM') || ' ' || app__fmt_min(new.start_min));
  end if;
  return null;
end $$;
drop trigger if exists visits_recall on public.visits;
create trigger visits_recall after update of biz_date on public.visits for each row execute function public.app__visit_recall();

create or replace function public.app_visit_called(p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v visits; x visits; bx text;
begin
  perform app__need();
  -- Cùng khoá với các việc ghi khác (đặt, đổi, tự nhả): hai máy cùng bấm thì máy sau chờ, rồi thấy dòng máy trước đã ghi
  perform pg_advisory_xact_lock(4242);
  select * into v from visits where id = p_id;
  if v.id is null then raise exception 'LOI: Không tìm thấy lượt'; end if;
  if v.status <> 'dat' then raise exception 'LOI: Lượt này không ở trạng thái Đã đặt'; end if;
  for x in select * from visits where (id = v.id or (v.booking_id is not null and booking_id = v.booking_id)) and status = 'dat' order by id loop
    -- Mỗi box một lần; đã đổi sang ngày khác (có dấu cần gọi lại) thì ghi cuộc gọi mới
    if not app__called(x.id) then
      select name into bx from boxes where id = x.box_id;
      perform app__log(x.id, 'Đã gọi xác nhận', 'Hẹn ' || app__fmt_min(x.start_min) || coalesce(' · ' || bx, ''));
    end if;
  end loop;
  return app__visit_json(v);
end $$;

-- ===== B4. Lưu nhân viên: email trùng → báo dễ hiểu =====
create or replace function public.app_staff_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform app__need('chu');
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'LOI: Nhập tên nhân viên'; end if;
  if coalesce(p ->> 'role', '') not in ('chu', 'ql', 'nv') then raise exception 'LOI: Chọn vai trò'; end if;
  if coalesce(trim(p ->> 'email'), '') = '' then raise exception 'LOI: Nhập email đăng nhập'; end if;
  if exists (select 1 from staff where lower(email) = lower(trim(p ->> 'email')) and id is distinct from nullif(p ->> 'id', '')) then
    raise exception 'LOI: Email này đã có trong danh sách nhân viên';
  end if;
  if coalesce(p ->> 'id', '') <> '' and exists (select 1 from staff where id = p ->> 'id') then
    update staff set name = trim(p ->> 'name'), role = p ->> 'role', email = lower(trim(p ->> 'email')) where id = p ->> 'id';
  else
    insert into staff (name, role, email) values (trim(p ->> 'name'), p ->> 'role', lower(trim(p ->> 'email')));
  end if;
  return app_staff_list();
exception when unique_violation then
  -- Hai máy cùng lưu một email trong cùng lúc: máy sau gặp ràng buộc trùng
  raise exception 'LOI: Email này đã có trong danh sách nhân viên';
end $$;

-- ===== B5. Tự nhả / tự chuyển (chạy mỗi phút): chép từ bản đang chạy, chỉ đổi lý do trong nhật ký Tự chuyển =====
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
      values (v.id, 'Hệ thống', 'Tự chuyển từ ' || b.name || case when coalesce(b.active, true) then ' vì còn khách' else ' vì box tạm ngừng' end,
              b.name || ' → ' || (select name from boxes where id = tobox));
      n_chuyen := n_chuyen + 1;
    end if;
  end loop;
  return jsonb_build_object('nha', n_nha, 'chuyen', n_chuyen, 'ket', app__stuck());
end $$;

-- ===== Quyền: hàm nội bộ mới không ai gọi từ web (hàm cũ thay thân giữ nguyên quyền) =====
revoke all on function public.app__called(text), public.app__visit_recall() from public, anon, authenticated;
