# Đợt 3: Ngày nghỉ, giờ riêng — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Chủ đặt trước được ngày nghỉ cả ngày, hoặc ngày mở giờ riêng (kèm ghi chú cho khách) ở trang Cài đặt.
- Trang khách đặt qua link không cho chọn ngày nghỉ. Ngày giờ riêng chỉ cho chọn giờ trong khoảng mở. Máy chủ cũng chặn.
- Bảng box, phiếu, nhắc việc, tính giờ, báo cáo dùng giờ của chính ngày đó.
- Nhân viên vẫn ghi phiếu vào ngày nghỉ được, có cảnh báo. Lượt đặt sẵn không bị tự huỷ / tự đổi: web chỉ liệt kê để gọi khách.

**Architecture:**
- Máy chủ có thêm tệp `supabase/08_ngay_nghi_gio_rieng.sql`:
  - bảng `special_days`;
  - `app__open_min(d)` / `app__close_min(d)` thay cho bản không ngày ở mọi chỗ đã biết ngày;
  - `app__settings_json` trả thêm `specialDays`, `app_pub_info` trả thêm `days` (7 ngày);
  - 2 hàm lưu / xoá ngày, trả kèm lượt đặt bị ảnh hưởng.
- Web: một hàm thuần `daySettings(s, date)` trong `time.js` trả cài đặt của đúng ngày. Mọi chỗ đang gọi `dayWindow(s)` / `slots(s)` mà biết ngày thì truyền `daySettings(s, ngày)`.
  - Kho thử `store/local.js` giữ `settings.specialDays` và làm y như máy chủ.
  - Mục Cài đặt mới nằm ở `pages/cai_dat.js`.

**Tech Stack:** JS thuần (ES modules), Postgres / Supabase (hàm `SECURITY DEFINER`), jsc (`kiem_tra/*_test.mjs`, `kiem_tra/chay_jsc.sh`), Chrome headless (`kiem_tra/chay_chrome.sh`), CSDL thử cục bộ (`kiem_tra/csdl_cuc_bo.py`).

**Spec:** `tai_lieu/superpowers/specs/2026-12-18-quan-ly-them-design.md`, mục "4. Ngày nghỉ, giờ riêng" và "Đợt 3".

## Global Constraints

- Một ngày riêng là `{ date: 'YYYY-MM-DD', closed: boolean, open: 'HH:MM', close: 'HH:MM', note: string }`.
  - Ngày nghỉ (`closed = true`): `open` / `close` không dùng. Phía nhân viên vẫn theo giờ chung.
  - Ngày giờ riêng: giờ tròn hoặc rưỡi, đóng sau mở (cùng luật giờ chung).
- Giờ của một ngày = giờ riêng nếu ngày đó có và không nghỉ, nếu không thì giờ chung.
- Chữ cố định:
  - máy chủ chặn khách tự đặt / tự đổi / xem box trống ngày nghỉ: `LOI: Quán nghỉ ngày này`;
  - Bảng box ngày nghỉ: `Quán nghỉ ngày này` (+ ghi chú);
  - Bảng box ngày giờ riêng: `Giờ riêng ngày này: HH:MM – HH:MM` (+ ghi chú);
  - phiếu ghi vào ngày nghỉ: `Ngày này quán nghỉ` (+ ` (ghi chú)`) + `, vẫn ghi phiếu được`;
  - Cài đặt: tiêu đề `Ngày nghỉ, giờ riêng`, nút `+ Thêm ngày`, lựa chọn `Nghỉ cả ngày` / `Mở từ … đến …`;
  - lượt bị ảnh hưởng: `Ngày này đang có N lượt đặt`, kèm `Web không tự huỷ hay đổi lượt nào, gọi báo khách giúp quán.`;
  - trang khách: thẻ ngày nghỉ có chữ `Nghỉ`, bấm không được.
- Lượt bị ảnh hưởng = lượt `dat` của ngày đó; ngày nghỉ thì mọi lượt, ngày giờ riêng thì lượt có `startMin < mở` hoặc `startMin + durMin > đóng`.
- Không tự huỷ, không tự đổi lượt nào khi lưu / xoá ngày riêng.
- Tệp SQL chạy lại nhiều lần không lỗi. Bảng mới bật RLS, thu hồi quyền `anon` / `authenticated`. Hàm `app__*` thu hồi quyền `public` / `anon` / `authenticated`. Hàm `app_*` mới chỉ cho `authenticated`. Hàm `app_pub_*` vẫn cho `anon`.
- Máy chủ chạy tệp 08 thật **trước** khi đưa web lên. Chạy thật chỉ sau khi đã chạy thử tự hoàn tác trên máy chủ thật **và anh Tiến ok**.
- Hàm mới ở `local.js` phải có hàm cùng tên ở `supabase.js` (bài `supabase_test.mjs`).
- Điện thoại 390px không tràn ngang. Commit tên `Tien Do <tiendo286@gmail.com>`, dòng cuối `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Đổi một ngày đã có khách đặt sang ngày nghỉ / giờ hẹp hơn**: lượt cũ giữ nguyên (không huỷ, không cắt giờ giữ box), danh sách gọi hiện đủ giờ, tên, số bấm gọi được.
2. **Khách đang mở trang đặt từ trước khi quán đặt ngày nghỉ** (trang còn giờ cũ): bấm đặt / đổi sang ngày nghỉ thì máy chủ báo `Quán nghỉ ngày này`, không tạo lượt.
3. **Hôm nay là ngày giờ riêng, quán đóng sớm**: nhắc "chưa bấm Khách về" theo giờ đóng riêng; gợi ý box cho khách vãng lai và tính giờ ngồi theo giờ đóng riêng.
4. **Ngày giờ riêng rộng hơn giờ chung** (vd mở 06:00, đóng 23:30): thanh thời gian, mốc giờ phiếu, giờ khách tự đặt mở rộng theo; bảng giờ cao điểm của báo cáo (giữ cột giờ chung) không lỗi.
5. **Báo cáo xem lại khoảng có ngày nghỉ đã qua**: ngày nghỉ không tính vào mức lấp box; ngày đã qua không còn hiện ở mục Cài đặt nhưng vẫn được báo cáo dùng.

---

### Task 1: Tệp máy chủ 08 + bài thử SQL

**Files:**
- Create: `supabase/08_ngay_nghi_gio_rieng.sql`
- Create: `supabase/kiem_tra_08.sql`

**Interfaces:**
- Produces (máy chủ):
  - bảng `special_days (day date primary key, closed boolean not null default false, open time, close time, note text not null default '', updated_by text, updated_at timestamptz not null default now(), check (closed or (open is not null and close is not null and close > open)))`;
  - `app__day_closed(d date) returns boolean`;
  - `app__open_min(d date) returns int`, `app__close_min(d date) returns int` (bản không ngày vẫn giữ, làm giá trị dự phòng);
  - `app__special_days_json(p_from date) returns jsonb`: mảng ngày riêng `{date, closed, open, close, note}` xếp theo ngày, `p_from` null thì lấy hết;
  - `app__special_affected(d date) returns jsonb`: mảng `{id, startMin, durMin, box, name, phone}` theo Global Constraints, xếp theo giờ rồi box;
  - `app__settings_json()` thêm `specialDays` (mọi ngày);
  - `app_pub_info()` thêm `days`: 7 ngày từ hôm nay, mỗi ngày `{date, closed, open, close, note}` với `open` / `close` là giờ của ngày đó;
  - `app_special_day_save(p jsonb) returns jsonb` (`p = {date, closed, open, close, note}`) và `app_special_day_delete(p_day date) returns jsonb`: cả hai trả `{ days: app__special_days_json(hôm nay), affected: app__special_affected(ngày) }`.
- Lỗi:
  - `QUYEN: Chỉ Chủ được làm việc này` (`app__need('chu')`, như `app_settings_save`);
  - `LOI: Chọn ngày`, `LOI: Ngày đã qua` (lưu hoặc xoá ngày trước hôm nay);
  - `LOI: Giờ mở / đóng cửa phải tròn giờ hoặc rưỡi (vd 08:00, 08:30)`, `LOI: Giờ đóng cửa phải sau giờ mở cửa`;
  - `LOI: Ghi chú dài quá (tối đa 100 chữ)`;
  - xoá ngày không có thì không lỗi (bấm đúp không báo đỏ).

- [ ] **Step 1: Dò mọi chỗ dùng giờ chung trên máy chủ thật (chỉ đọc)**

  Qua pooler, đọc `pg_get_functiondef` mọi hàm `public` có nguồn chứa `app__open_min()`, `app__close_min()`, `s.open`, `s.close`. Ghi danh sách vào sổ (ledger). Mong đợi: `app__clip_dur`, `app__check_booking`, `app__pick_box`, `app_pub_avail`, `app_pub_book`, `app_pub_change`. Hàm nào ngoài danh sách thì thêm vào Step 3.

- [ ] **Step 2: Viết `kiem_tra_08.sql`, chạy trên CSDL cục bộ (01→07 + bài thử), thấy hỏng vì chưa có `app_special_day_save`**

  Khối `do $$ … raise exception 'REPORT>> …' $$` theo mẫu `kiem_tra_07.sql` (dừng nếu đã có đơn hàng; xoá `special_days` + lượt / phiếu / khách thử trong giao dịch; đăng nhập Chủ / QL / NV thử bằng `request.jwt.claims`). Ngày thử tính từ hôm nay giờ VN: `D2` = +2, `D3` = +3, `D4` = +4.
  1. Chủ lưu `D2` nghỉ, ghi chú `Nghỉ Tết` → `days` có `D2`; `app__settings_json()->'specialDays'` có `D2`.
  2. Chủ lưu `D3` mở `14:00`–`20:00` → được.
  3. Sai luật → đúng lỗi: `14:15`; đóng `13:00` mở `14:00`; ngày hôm qua (`Ngày đã qua`); ghi chú 101 chữ.
  4. QL và NV lưu → lỗi bắt đầu bằng `QUYEN:`.
  5. `app_pub_info()->'days'`: 7 phần tử; `D2` `closed = true`, `note = 'Nghỉ Tết'`; `D3` `open = '14:00'`, `close = '20:00'`; ngày thường theo giờ chung.
  6. `app_pub_avail(D2, 600)` và `app_pub_book` vào `D2` → `LOI: Quán nghỉ ngày này`.
  7. `app_pub_book` vào `D3` lúc `13:00` và `19:15` → `Giờ này quán không nhận đặt online`; lúc `18:00` → được, `holdTo = '20:00'`.
  8. `app_pub_change` lượt ở bước 7 sang `D2` → `LOI: Quán nghỉ ngày này`.
  9. NV `app_booking_create` vào `D2` lúc `10:00` → được (giờ chung); vào `D3` lúc `10:00` → `LOI: Giờ đến phải từ 14:00 tới 19:00`.
  10. NV ghi phiếu `D3` lúc `18:30`, giữ 180 phút → lượt có `dur_min = 90` (cắt theo giờ đóng riêng).
  11. `D4` có 2 lượt `dat` lúc `10:00` và `18:00` (mỗi lượt 120 phút). Lưu `D4` mở `12:00`–`22:00` → `affected` chỉ có lượt `10:00`, có `name`, `phone`, `box`; lưu `D4` nghỉ → cả 2; 2 lượt vẫn `dat`, `dur_min` không đổi (Review Focus 1).
  12. Xoá `D4` → `affected` rỗng, không còn trong `days`; xoá lần 2 không lỗi; xoá ngày hôm qua → `Ngày đã qua`.
  13. Quyền:
      - `anon` không chạy được 2 hàm lưu / xoá, mọi hàm `app__*` mới, không đọc được `special_days`;
      - `authenticated` chạy được 2 hàm lưu / xoá, không đọc được `special_days`;
      - `anon` vẫn chạy được `app_pub_info()`.
  14. Không còn hàm `public` nào (trừ chính `app__open_min` / `app__close_min`) có nguồn chứa `app__open_min()` hoặc `app__close_min()`.

  Chạy (từ `~/Lela Box`):
  ```
  PG_DIR=<scratchpad>/pg08 ~/milano-pg/pgv/bin/python kiem_tra/csdl_cuc_bo.py --fresh supabase/01_khoi_tao.sql supabase/02_tinh_tien_kho.sql supabase/03_dat_cho.sql supabase/04_ghi_chu_khach.sql supabase/05_sua_o_xac_minh.sql supabase/06_khach_xem_doi_huy.sql supabase/07_khach_vang_nhac_goi.sql supabase/kiem_tra_08.sql
  ```
  Mong đợi: hỏng vì chưa có hàm / bảng mới.

- [ ] **Step 3: Viết `08_ngay_nghi_gio_rieng.sql`**

  - Hàm có sẵn: chép bản đang chạy thật (Step 1), chỉ đổi `app__open_min()` / `app__close_min()` thành bản có ngày (`new.biz_date`, `d`, `p_date`), thêm `if app__day_closed(d) then raise exception 'LOI: Quán nghỉ ngày này'; end if;` vào `app_pub_avail`, `app_pub_book`, `app_pub_change`, đặt ngay sau chỗ đã có ngày (trước kiểm giờ).
  - `app__check_booking` **không** chặn ngày nghỉ (nhân viên vẫn ghi phiếu).
  - `app__settings_json` chép bản tệp 03, thêm `specialDays`. `app_pub_info` chép bản tệp 03, thêm `days`.
  - Cuối tệp: `revoke` / `grant` như Global Constraints, kể cả `app__open_min(date)`, `app__close_min(date)`; `grant` lại `app_pub_info()`, `app_pub_avail(date,int)`, `app_pub_book(jsonb)`, `app_pub_change(jsonb)` cho `anon, authenticated`.

- [ ] **Step 4: Chạy lại, thấy đạt; chạy tệp 08 thêm một lần nữa (chạy lại không lỗi)**

  Chạy: lệnh Step 2, thêm `supabase/08_ngay_nghi_gio_rieng.sql` trước `kiem_tra_08.sql`, rồi `kiem_tra/csdl_cuc_bo.py supabase/08_ngay_nghi_gio_rieng.sql supabase/kiem_tra_08.sql` (không `--fresh`).
  Mong đợi: hai lần đều `REPORT>> ĐẠT HẾT … — 14 đạt, 0 sai`. Chạy thêm `kiem_tra_07.sql` sau tệp 08 → vẫn `9 đạt`.

- [ ] **Step 5: Commit** `supabase/08_ngay_nghi_gio_rieng.sql`, `supabase/kiem_tra_08.sql`.

### Task 2: Hàm thuần — giờ của từng ngày

**Files:**
- Modify: `docs/js/time.js`, `docs/js/rules.js`, `docs/js/board.js`, `docs/js/report.js`
- Test: `kiem_tra/time_test.mjs`, `kiem_tra/rules_test.mjs`, `kiem_tra/board_test.mjs`, `kiem_tra/report_test.mjs`

**Interfaces:**
- Produces:
  - `daySettings(s, date) → { ...s, open, close, closed: boolean, note: string }`: ngày nghỉ giữ `open` / `close` chung; không có ngày riêng thì `closed: false`, `note: ''`; `s.specialDays` thiếu thì coi như `[]`.
  - `rules.js`, giữ nguyên chữ ký:
    - `checkBooking` dùng giờ của `input.date`;
    - `onlineSlots(date, ctx)` trả `[]` cho ngày nghỉ, ngày giờ riêng thì theo giờ riêng;
    - `availByKind`, `pickBox`, `suggestWalkIn` dùng giờ của ngày đang tính;
    - `holdMinutes(startMin, s)` giữ nguyên: nơi gọi truyền `daySettings(...)`.
  - `board.js` `reminders`: `quen_ve` theo giờ đóng của ngày vào (`fromMs(v.inAt).date`).
  - `report.js` `occupancy`: ngày nghỉ không tính (không cộng phút, không cộng sức chứa); ngày giờ riêng tính theo giờ riêng. `peakGrid` giữ cột giờ chung.

- [ ] **Step 1: Viết bài thử, chạy thấy hỏng**
  - `time_test`: `daySettings` cho ngày thường, ngày nghỉ (giữ giờ chung, `closed`, `note`), ngày giờ riêng; `specialDays` thiếu.
  - `rules_test`:
    - `checkBooking` ngày `14:00`–`20:00`: `10:00` → lỗi `Giờ đến phải từ 14:00 tới 19:00`; `18:30` giữ 180 → `durMin = 90`;
    - `onlineSlots` ngày nghỉ → `[]`; ngày giờ riêng → mốc đầu `840`, mốc cuối `1140`;
    - `availByKind` ngày đóng `20:00` không vướng lượt bắt đầu `20:00`;
    - `suggestWalkIn` hôm nay đóng `20:00` → `freeUntilMin` không quá `1200`;
    - ngày rộng hơn giờ chung `06:00`–`23:30` (Review Focus 4): `onlineSlots` mốc đầu `360`, cuối `1350`; `checkBooking` `06:00` được.
  - `board_test`: hôm nay đóng `20:00`, khách ngồi từ `17:00`, lúc `20:05` có `quen_ve`; giờ chung thì không.
  - `report_test`: 2 ngày, ngày nghỉ có lượt ngồi → mức lấp chỉ tính ngày kia; ngày giờ riêng 6 tiếng → sức chứa theo 6 tiếng; `peakGrid` có ngày `06:00`–`23:30` không lỗi, vẫn đủ cột giờ chung.

  Chạy: `kiem_tra/chay_jsc.sh`. Mong đợi: các mục mới hỏng (chưa có `daySettings`), mục cũ vẫn đạt.

- [ ] **Step 2: Làm `daySettings` và đổi các chỗ trên.** Chạy lại `kiem_tra/chay_jsc.sh`. Mong đợi: mọi nhóm `0 hỏng`.

- [ ] **Step 3: Commit.**

### Task 3: Kho dữ liệu — ngày riêng ở kho thử và kho máy chủ

**Files:**
- Modify: `docs/js/store/local.js`, `docs/js/store/supabase.js`
- Test: `kiem_tra/local_test.mjs`, `kiem_tra/supabase_test.mjs`

**Interfaces:**
- Consumes: `daySettings` (Task 2); tên hàm máy chủ Task 1.
- Produces (cả 2 kho, cùng tên):
  - `saveSpecialDay({ date, closed, open, close, note }) → { days, affected }`;
  - `deleteSpecialDay(date) → { days, affected }`;
  - `getSettings()` / `snapshot().settings` có `specialDays`;
  - `pubInfo()` có `days` (7 ngày);
  - `pubAvail` / `pubBook` / `pubChange` ngày nghỉ → lỗi `LOI` `Quán nghỉ ngày này` (kiểm trước mốc giờ online).
  - `supabase.js`: `saveSpecialDay: (p) => rpc('app_special_day_save', { p })`, `deleteSpecialDay: (date) => rpc('app_special_day_delete', { p_day: date })`.

- [ ] **Step 1: Viết bài thử `local_test`, chạy thấy hỏng.**
  - Chủ lưu được; QL / NV → `QUYEN`; luật sai → đúng chữ lỗi Task 1.
  - `affected` như mục 11 Task 1.
  - `pubInfo().days` 7 phần tử.
  - `pubBook` vào ngày nghỉ → `Quán nghỉ ngày này`.
  - `createBooking` của NV vào ngày nghỉ vẫn được.
  - Xoá 2 lần không lỗi.

- [ ] **Step 2: Làm ở `local.js` + `supabase.js`.** Chạy `kiem_tra/chay_jsc.sh`. Mong đợi: mọi nhóm `0 hỏng`, `supabase_test` khớp tên.

- [ ] **Step 3: Commit.**

### Task 4: Mục Cài đặt "Ngày nghỉ, giờ riêng"

**Files:**
- Modify: `docs/js/pages/cai_dat.js`, `docs/css/app.css`
- Create: `kiem_tra/trinh_duyet/flow_ngay_nghi.js`
- Modify: `kiem_tra/trinh_duyet/danh_sach.txt`

**Interfaces:**
- Consumes: `store.saveSpecialDay`, `store.deleteSpecialDay`, `getSettings().specialDays` (Task 3).
- Produces: thẻ `<section class="card" id="sec-nghi">` ngay sau thẻ "Giờ mở cửa và quy định" (chỉ Chủ, như cả trang).
  - Mỗi dòng `.nghi-row[data-date]`: ngày (`fmtDay`), `Nghỉ cả ngày` hoặc `Mở HH:MM – HH:MM`, ghi chú, nút `Sửa` (`data-act="nghi-edit"`), `Xoá` (`data-act="nghi-del"`). Chỉ ngày từ hôm nay trở đi.
  - Nút `+ Thêm ngày` (`data-act="nghi-add"`) mở khung (`openSheet`) `#f-nghi`: ô ngày (`type=date`, `min` = hôm nay), 2 lựa chọn, 2 ô giờ (`type=time`, `step=1800`), ô ghi chú (`maxlength=100`, gợi ý `Ví dụ: Nghỉ Tết`), nút Lưu. Sửa thì ô ngày khoá.
  - Lưu / xoá xong mà `affected` không rỗng: khung `#nghi-anh` hiện `Ngày này đang có N lượt đặt`, mỗi dòng giờ · box · tên · `<a href="tel:…">` số, cùng câu `Web không tự huỷ hay đổi lượt nào, gọi báo khách giúp quán.`

- [ ] **Step 1: Viết `flow_ngay_nghi.js`, chạy thấy hỏng.**
  - Chủ thêm ngày mai nghỉ, ghi chú `Nghỉ Tết` → dòng mới đúng chữ.
  - Thêm ngày kia mở `14:00`–`20:00`; sửa thành `15:00`.
  - Ngày có lượt đặt `10:00` → lưu giờ riêng `12:00`–`22:00` thì hiện khung lượt bị ảnh hưởng, có link `tel:`; lượt vẫn còn trên Bảng box.
  - Xoá → dòng mất.
  - Lỗi máy chủ (`14:15`) hiện chữ đỏ.
  - Vai `ql` không thấy `#sec-nghi`.
  - Ngày đã qua (bơm thẳng vào kho thử) không hiện ở thẻ, nhưng `getSettings().specialDays` vẫn còn (Review Focus 5).
  - `h.noOverflow`, `h.strange`.

  Chạy: `kiem_tra/chay_chrome.sh flow_ngay_nghi chu -` và `… chu phone`. Mong đợi: hỏng (chưa có thẻ).

- [ ] **Step 2: Làm thẻ ở `cai_dat.js` + CSS.** Chạy lại 2 lệnh + `flow_ngay_nghi ql -`. Mong đợi: `ĐẠT`. Thêm 3 dòng vào `danh_sach.txt`.

- [ ] **Step 3: Commit.**

### Task 5: Bảng box, phiếu, lịch, thanh toán, báo cáo theo giờ của ngày

**Files:**
- Modify: `docs/js/pages/bang.js`, `docs/js/pages/phieu.js`, `docs/js/pages/lich.js`, `docs/js/pages/thanh_toan.js`, `docs/js/pages/bao_cao.js`, `docs/css/app.css`
- Create: `kiem_tra/trinh_duyet/flow_bang_nghi.js`
- Modify: `kiem_tra/trinh_duyet/danh_sach.txt`

**Interfaces:**
- Consumes: `daySettings`, các hàm `rules.js` / `report.js` (Task 2), `specialDays` trong `snapshot().settings` (Task 3).
- Produces:
  - `bang.js`: `axis(daySettings(s, date), …)` ở cả 2 chỗ (vẽ và bấm vào khoảng trống); dòng `#day-note` trên thanh thời gian: `.day-note.nghi` (`Quán nghỉ ngày này` + ghi chú) hoặc `.day-note` (`Giờ riêng ngày này: …` + ghi chú); ngày thường không có dòng.
  - `phieu.js`: `startsOf(d)` theo giờ ngày `d`; `#f-warn` thêm câu ngày nghỉ (Global Constraints) đứng trước cảnh báo cũ, hiện ngay khi chọn ngày (không chờ điền tên).
  - `lich.js`: mốc giờ, lưới và cảnh báo quá giờ đóng theo ngày đang xem; ngày nghỉ có dòng `Quán nghỉ ngày này`.
  - `thanh_toan.js`: `closeMs` theo ngày vào.
  - `bao_cao.js`: câu giải thích mức lấp box thêm `Ngày nghỉ không tính, ngày giờ riêng tính theo giờ riêng.` khi khoảng xem có ngày riêng.

- [ ] **Step 1: Viết `flow_bang_nghi.js`, chạy thấy hỏng.**
  - Ngày mai nghỉ có ghi chú → Bảng box ngày mai có dòng `Quán nghỉ ngày này` + ghi chú; vẫn mở được phiếu, `#f-warn` có câu ngày nghỉ, lưu phiếu được.
  - Ngày kia `14:00`–`20:00` → mốc đầu của thanh là `14:00`, mốc cuối `20:00`; mốc giờ trong phiếu bắt đầu `14:00`, cuối `19:00`.
  - Hôm nay đóng sớm hơn giờ hiện tại có khách đang ngồi → dải nhắc có `chưa bấm Khách về`.
  - `h.noOverflow`, `h.strange`.

  Chạy: `kiem_tra/chay_chrome.sh flow_bang_nghi nv -` và `… nv phone`. Mong đợi: hỏng.

- [ ] **Step 2: Làm các trang trên.** Chạy lại 2 lệnh + `flow_bang nv -`, `flow_lich nv -`, `flow_sap_den nv -`, `flow_khung nv -`. Mong đợi: `ĐẠT`. Thêm 2 dòng vào `danh_sach.txt`.

- [ ] **Step 3: Commit.**

### Task 6: Trang khách đặt qua link

**Files:**
- Modify: `docs/js/pages/dat.js`, `docs/css/dat.css` (hoặc tệp CSS trang khách đang dùng)
- Create: `kiem_tra/trinh_duyet/flow_dat_nghi.js`
- Modify: `kiem_tra/trinh_duyet/danh_sach.txt`

**Interfaces:**
- Consumes: `pubInfo().days` (Task 3), `onlineSlots` (Task 2).
- Produces:
  - `ctxOf()` truyền `specialDays: S.info.days || []` (máy chủ cũ thiếu `days` thì như cũ).
  - Thẻ ngày nghỉ: `button.dat-day.nghi[disabled]`, có `<small>Nghỉ</small>`.
  - Dưới hàng ngày: mỗi ngày nghỉ có ghi chú một dòng `.dat-nghi` `Nghỉ <D/M>: <ghi chú>`.
  - Ngày giờ riêng đang chọn: một dòng `Ngày này mở HH:MM – HH:MM` (+ ghi chú).
  - Tự chọn ngày (lúc mở trang, khi hết giờ hôm nay) bỏ qua ngày nghỉ / ngày hết mốc.

- [ ] **Step 1: Viết `flow_dat_nghi.js`, chạy thấy hỏng.**
  - Ngày mai nghỉ có ghi chú → thẻ ngày mai mờ, có `Nghỉ`, bấm không đổi ngày đang chọn; có dòng ghi chú.
  - Ngày kia `14:00`–`20:00` → mốc giờ đầu `14:00`, cuối `19:00`, có dòng `Ngày này mở 14:00 – 20:00`.
  - Trang mở từ trước khi đặt ngày nghỉ, khách bấm đặt vào ngày đó → hiện `Quán nghỉ ngày này`, không tạo lượt (Review Focus 2).
  - `h.noOverflow`, `h.strange`.

  Chạy: `kiem_tra/chay_chrome.sh flow_dat_nghi khach phone` và `… khach -` (theo cách gọi của `flow_dat`). Mong đợi: hỏng.

- [ ] **Step 2: Làm ở `dat.js` + CSS.** Chạy lại + `flow_dat`, `flow_dat_co`, `flow_dat_toi`, `flow_mang_khach` (đủ vai / khung như `danh_sach.txt`). Mong đợi: `ĐẠT`. Thêm 2 dòng vào `danh_sach.txt`.

- [ ] **Step 3: Commit.**

### Task 7: Thử cả bộ, chạy thử máy chủ thật, chờ anh ok, chạy thật, đưa web lên

- [ ] **Step 1:** `kiem_tra/chay_het.sh` → mọi bài giao diện `ĐẠT`, mọi nhóm jsc `0 hỏng`.
- [ ] **Step 2:** Chụp ảnh máy tính + 390px: Cài đặt (danh sách, khung thêm, khung lượt bị ảnh hưởng), Bảng box ngày nghỉ / ngày giờ riêng, phiếu có cảnh báo, trang khách thẻ `Nghỉ`. Xem bằng mắt, không tràn ngang.
- [ ] **Step 3:** Chạy thử trên máy chủ thật qua pooler: tệp 08 + `kiem_tra_08.sql` trong một giao dịch rồi hoàn tác. Đếm bảng trước / sau (không đổi gì). Mong đợi: `14 đạt, 0 sai`.
- [ ] **Step 4:** Người duyệt cuối (cả nhánh). Sửa Critical / Important.
- [ ] **Step 5:** Báo anh Tiến số chạy thử, **chờ anh ok**. Rồi chạy thật tệp 08, soát bằng `pg_get_functiondef`.
- [ ] **Step 6:** `git fetch`; `docs/version.json` = bản của `origin/main` + 1; cập nhật `tai_lieu/BAN_GIAO.md`; soát tên thật / khoá bí mật; đẩy lên `main`; mở web thật kiểm tra (bản, tệp mới, Chrome + WebKit).
