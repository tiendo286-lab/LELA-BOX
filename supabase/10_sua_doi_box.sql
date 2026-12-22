-- 10 — Rà soát Đổi box (anh Tiến "Sửa cả hai đợt", 22/12/2026). Chạy lại nhiều lần không sao.
-- Sửa app_move_box (thân hàm chép từ máy chủ thật, chỉ đổi phần ghi chú dưới):
--   (1) lượt ĐÃ ĐẶT đổi sang box đang tạm ngừng → chặn 'LOI: Box N đang tạm ngừng' (trước chỉ khách đang ngồi mới bị chặn);
--   (2) box không có → 'LOI: Không tìm thấy box này, tải lại trang' (trước lộ lỗi khoá ngoại visits_box_id_fkey);
--   (3) đổi sang chính box đang giữ → không làm gì, không ghi nhật ký "Box 2 → Box 2";
--   (4) lượt khách tự đặt (phiếu có loại box khách chọn: want_floor / want_window) mà nhân viên đổi box → phiếu nhớ loại box mới,
--       để máy tự chuyển (app__tick) sau này không kéo khách về loại cũ ngược ý nhân viên. Phiếu nhân viên ghi (không có loại chọn) giữ nguyên.
-- CREATE OR REPLACE giữ nguyên quyền gọi cũ (authenticated được gọi, anon không).

create or replace function public.app_move_box(p_id text, p_box text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v visits; c visits; tb boxes; from_name text;
begin
  perform app__need();
  perform pg_advisory_xact_lock(4242);
  select * into v from visits where id = p_id;
  if v.id is null then raise exception 'LOI: Không tìm thấy lượt'; end if;
  select * into tb from boxes where id = p_box;
  if tb.id is null then raise exception 'LOI: Không tìm thấy box này, tải lại trang'; end if;
  if v.status not in ('ngoi', 'dat') then raise exception 'LOI: Lượt này đã xong'; end if;
  if v.box_id = p_box then return app__visit_json(v); end if;
  if v.status = 'ngoi' then perform app__check_sit(p_box, v.id);
  else
    if not coalesce(tb.active, true) then raise exception 'LOI: % đang tạm ngừng', tb.name; end if;
    c := app__clash(p_box, v.hold, array[v.id]);
    if c.id is not null then raise exception 'TRUNG: % đã có người giữ giờ này', tb.name; end if;
  end if;
  select name into from_name from boxes where id = v.box_id;
  update visits set box_id = p_box where id = p_id returning * into v;
  if v.status = 'dat' and v.booking_id is not null then
    update bookings set want_floor = tb.floor, want_window = tb."window"
    where id = v.booking_id and (want_floor is not null or want_window is not null);
  end if;
  perform app__log(v.id, 'Đổi box', from_name || ' → ' || tb.name);
  return app__visit_json(v);
exception when exclusion_violation then
  raise exception 'TRUNG: Vừa có người đặt giờ này';
end $function$;
