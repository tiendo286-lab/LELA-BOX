# Đợt 2: Trang Khách có sẵn danh sách · nhắc gọi xác nhận khách từng không đến — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Trang Khách mở ra là thấy 3 danh sách.
- Khách đã không đến từ 1 lần trở lên thì mọi lượt đặt sau đều có dấu đỏ.
- Từ 2 tiếng trước giờ hẹn, dải nhắc việc kêu chuông nhắc nhân viên gọi xác nhận, cho tới khi nhân viên bấm "Đã gọi xác nhận".

**Architecture:**
- Máy chủ có thêm tệp `supabase/07_khach_vang_nhac_goi.sql`:
  - `app_snapshot` trả thêm `noShows` cho mỗi khách;
  - hàm mới `app_visit_called` ghi nhật ký `Đã gọi xác nhận`;
  - hàm mới `app_customers_lists` trả 3 danh sách.
- Kho thử `store/local.js` làm y như máy chủ, kèm hàm cùng tên trong `store/supabase.js`.
- Luật nhắc là hàm thuần trong `board.js` (`reminders`), nên thử được bằng jsc. Giao diện nằm ở `pages/bang.js` (dấu đỏ, nút) và `pages/khach.js` (danh sách).

**Tech Stack:** JS thuần (ES modules), Postgres / Supabase (hàm `SECURITY DEFINER`), jsc (`kiem_tra/*_test.mjs`), Chrome headless (`kiem_tra/chay_chrome.sh`), CSDL thử cục bộ (`kiem_tra/csdl_cuc_bo.py`, pgserver).

**Spec:** `tai_lieu/superpowers/specs/2026-12-18-quan-ly-them-design.md`, mục "2. Trang Khách có sẵn danh sách", "3. Nhắc gọi xác nhận khách từng không đến" và "Đợt 2".

## Global Constraints

- "Lần không đến" chỉ tính lượt có `status = 'vang'`. Lượt huỷ (`huy`) không tính.
- Mốc nhắc: khách có `noShows >= 1`.
  - Nhắc khi `status = 'dat'`, ngày hẹn là hôm nay, và `bây giờ >= giờ hẹn − 120 phút`.
  - Nhật ký lượt đó chưa có dòng `action = 'Đã gọi xác nhận'`.
- Chữ cố định:
  - dấu đỏ: `Đã N lần không đến, gọi xác nhận`;
  - sau khi gọi: `Đã gọi xác nhận lúc HH:MM`;
  - nhắc việc: `<Box> · <HH:MM>: <tên>[ (<SĐT>)] đã N lần không đến, gọi xác nhận`;
  - nút: `Đã gọi xác nhận`;
  - 3 thẻ trang Khách: `Khách mới`, `Đến nhiều nhất`, `Từng không đến`; thẻ trống: `Chưa có khách`.
- Trang Khách:
  - Khách mới = tạo trong 7 ngày gần nhất, mới nhất trước.
  - Đến nhiều nhất = số lượt `ngoi` / `ve` lớn hơn 0, nhiều nhất trước.
  - Từng không đến = `noShows >= 1`, nhiều nhất trước.
  - Mỗi thẻ tối đa 30 khách.
- Không khoá box, không chặn đặt. Mọi nhân viên đã đăng nhập (`app__need()`) đều bấm được Đã gọi xác nhận.
- Tệp SQL viết để chạy lại nhiều lần không lỗi. Hàm `app__*` thu hồi quyền của `public`, `anon`, `authenticated`. Hàm `app_*` mới chỉ cho `authenticated`.
- Máy chủ chạy tệp 07 thật **trước** khi đưa web lên. Chạy thật chỉ sau khi đã chạy thử tự hoàn tác trên máy chủ thật **và anh Tiến ok**.
- Hàm mới ở `local.js` phải có hàm cùng tên ở `supabase.js` (bài `supabase_test.mjs` so tên).
- Điện thoại 390px không tràn ngang. Commit tên `Tien Do <tiendo286@gmail.com>`, dòng cuối `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Bấm Đã gọi xác nhận hai lần, hoặc hai máy cùng bấm**: nhật ký chỉ có 1 dòng, không báo lỗi lần thứ hai.
2. **Lượt của khách từng vắng mà khách tự huỷ / nhân viên huỷ**: không còn dấu, không còn nhắc. Lượt huỷ cũng không cộng vào số lần không đến.
3. **Máy chủ giả trả `null` cho hàm danh sách** (`gia_sb.js` trả `null` với hàm lạ; mạng chập chờn cũng có thể vậy): trang Khách vẫn mở được, thẻ ghi "Chưa có khách", không có chữ `undefined`.
4. **Khách không có số điện thoại**: dòng nhắc không có ngoặc `()` trống, không có chữ `null`.
5. **Ba thẻ trang Khách trên điện thoại 390px, số đếm 2 chữ số**: không tràn ngang.

---

### Task 1: Tệp máy chủ 07 + bài thử SQL

**Files:**
- Create: `supabase/07_khach_vang_nhac_goi.sql`
- Create: `supabase/kiem_tra_07.sql`

**Interfaces:**
- Produces (máy chủ):
  - `app__customer_card(c public.customers) returns jsonb` → `{ customer: {id,name,phone,tiktok}, visits: [app__visit_json…, mới nhất trước], visitsCount, noShows, topBox, createdAt }`;
  - `app_customers_find(p_q text)`: giữ nguyên lọc + `limit 20`, mỗi phần tử là `app__customer_card`;
  - `app_customers_lists() returns jsonb` → `{ moi: [...], nhieu: [...], vang: [...] }`;
  - `app_snapshot(p_date date)`: như tệp 03, mỗi khách có thêm `noShows`;
  - `app_visit_called(p_id text) returns jsonb`: trả `app__visit_json` của lượt sau khi ghi.
- Lỗi:
  - lượt không ở trạng thái `dat` → `LOI: Lượt này không ở trạng thái Đã đặt`;
  - chưa đăng nhập → `QUYEN: …` (từ `app__need`).

- [ ] **Step 1: Viết `kiem_tra_07.sql`**

  Khối `do $$ … raise exception 'REPORT>> …' $$`, theo mẫu `kiem_tra_06.sql`:
  - Đầu khối: xoá `visit_log`, `visits`, `bookings`, khách thử; thêm nhân viên `nv.thu@vi-du.local` (`'NV thử'`, `nv`) rồi đăng nhập bằng `request.jwt.claims`.
  - Các mục kiểm tra, mỗi mục ĐẠT / SAI:
    1. `app_snapshot(hôm nay)`: khách 2 lượt `vang` + 1 `ve` + 1 `huy` có `noShows = 2`; khách không vắng có `noShows = 0`.
    2. `app_visit_called` lần 1 → nhật ký có đúng 1 dòng `Đã gọi xác nhận`, `by_name = 'NV thử'`, `detail` bắt đầu bằng `Hẹn `; trả `log` có dòng đó.
    3. Gọi lần 2 → vẫn 1 dòng, không lỗi (Review Focus 1).
    4. Gọi với lượt `ve` → lỗi `LOI: Lượt này không ở trạng thái Đã đặt`.
    5. Bỏ đăng nhập rồi gọi → lỗi bắt đầu bằng `QUYEN:`.
    6. `app_customers_lists()`:
       - `moi` có khách tạo hôm nay, không có khách tạo 8 ngày trước;
       - `nhieu` xếp giảm dần theo `visitsCount`, không có khách 0 lượt;
       - `vang` chỉ khách `noShows >= 1`, khách 2 lần đứng trước khách 1 lần;
       - phần tử đủ 6 khoá `customer, visits, visitsCount, noShows, topBox, createdAt`.
    7. Có 35 khách mới → `moi` dài 30.
    8. `app_customers_find('0900')` vẫn trả phần tử đủ 6 khoá.
    9. Quyền:
       - `anon` không chạy được `app_customers_lists()` / `app_visit_called(text)` / `app__customer_card(customers)`;
       - `authenticated` chạy được 2 hàm `app_*`, không chạy được `app__customer_card`.

- [ ] **Step 2: Chạy thử trên CSDL cục bộ, thấy hỏng**

  Chạy:
  ```
  PG_DIR=<scratchpad>/pg07 ~/milano-pg/pgv/bin/python kiem_tra/csdl_cuc_bo.py --fresh supabase/01_khoi_tao.sql supabase/02_tinh_tien_kho.sql supabase/03_dat_cho.sql supabase/04_ghi_chu_khach.sql supabase/05_sua_o_xac_minh.sql supabase/06_khach_xem_doi_huy.sql supabase/kiem_tra_07.sql
  ```
  Mong đợi: bài thử lỗi vì chưa có `app_customers_lists` / `app_visit_called`. Đây là chạy khi chưa có tệp 07.

- [ ] **Step 3: Viết `07_khach_vang_nhac_goi.sql`**

  - `app_snapshot` chép nguyên tệp 03 (đã so khớp bản đang chạy thật), chỉ thêm `'noShows'`.
  - `app_visit_called`:
    - `select … for update`;
    - chỉ gọi `app__log(v.id, 'Đã gọi xác nhận', 'Hẹn ' || app__fmt_min(v.start_min) || ' · ' || <tên box>)` khi chưa có dòng đó.
  - Cuối tệp: `revoke` / `grant` như Global Constraints, kèm `grant` lại cho `app_snapshot(date)` và `app_customers_find(text)`.
  - Soát cú pháp: `python3 kiem_tra/soat_sql.py supabase/07_khach_vang_nhac_goi.sql`.

- [ ] **Step 4: Chạy lại, thấy đạt**

  Chạy: lệnh như Step 2, thêm `supabase/07_khach_vang_nhac_goi.sql` trước `kiem_tra_07.sql`; rồi chạy thêm một lần nữa tệp 07 (chạy lại không lỗi).
  Mong đợi: `REPORT>> ĐẠT HẾT … — 9 đạt, 0 sai`.

- [ ] **Step 5: Commit** `supabase/07_khach_vang_nhac_goi.sql`, `supabase/kiem_tra_07.sql`.

### Task 2: Kho dữ liệu (local + supabase) và luật nhắc

**Files:**
- Modify: `docs/js/store/local.js`
- Modify: `docs/js/store/supabase.js`
- Modify: `docs/js/board.js`
- Test: `kiem_tra/local_test.mjs`, `kiem_tra/board_test.mjs`, `kiem_tra/supabase_test.mjs` (đã có, so tên hàm)

**Interfaces:**
- Consumes: hàm máy chủ ở Task 1.
- Produces:
  - `store.customersLists(): Promise<{moi, nhieu, vang}>` và `store.visitCalled(visitId): Promise<Visit>`;
  - `snapshot().customers[i].noShows: number`;
  - trong `board.js`: `export const CALLED = 'Đã gọi xác nhận'`, `export function calledLog(v)` (trả dòng nhật ký `{at, by, action, detail}` hoặc `null`), `export function noShowsOf(v, customers)` (trả số);
  - `reminders()` có thêm loại `goi_xn` (khoá `goi_xn:<visitId>`), xếp ngay sau `tre` trong `ORDER`.

- [ ] **Step 1: Viết bài thử jsc**

  `board_test.mjs` (khách `c2` có `noShows: 1`, lượt `dat` lúc 16:00):
  - `goi_xn chưa tới 2 tiếng`: lúc 13:59 không có `goi_xn`.
  - `goi_xn đúng 2 tiếng + chữ`: lúc 14:00 có đúng chữ `Box 4 · 16:00: Hoa (0912 000 222) đã 1 lần không đến, gọi xác nhận`.
  - `goi_xn đã gọi`: nhật ký có `Đã gọi xác nhận` thì không có.
  - `goi_xn khách chưa vắng`: `noShows: 0` thì không có.
  - `goi_xn ngày khác`: lượt ngày mai thì không có.
  - `goi_xn lượt huỷ`: `status: 'huy'` thì không có (Review Focus 2).
  - `goi_xn khách không số`: khách `phone: ''` thì chữ không có `()` (Review Focus 4).
  - `goi_xn sau tre`: có cả `tre` và `goi_xn` thì `tre` đứng trước.

  `local_test.mjs`:
  - `visitCalled ghi 1 lần`: gọi 2 lần → nhật ký 1 dòng, `by` là tên người đăng nhập.
  - `visitCalled lượt không dat` → mã `LOI`.
  - `snapshot noShows`: 1 lượt `vang` + 1 `huy` → `noShows 1`.
  - `customersLists`: khách mới tạo nằm trong `moi`; khách 0 lượt không nằm trong `nhieu`; `vang` xếp giảm dần.

- [ ] **Step 2: Chạy, thấy hỏng**

  Chạy: `kiem_tra/chay_jsc.sh board_test.mjs`, `kiem_tra/chay_jsc.sh local_test.mjs`, `kiem_tra/chay_jsc.sh supabase_test.mjs`.
  Mong đợi: FAIL ở các mục mới; `supabase_test` FAIL nếu chỉ thêm ở một bên.

- [ ] **Step 3: Làm**

  - `local.js`:
    - `upsertCustomer` gán `createdAt: clock.now()` cho khách mới;
    - tách hàm `card(c)` từ `findCustomers` (thêm `createdAt`);
    - thêm `customersLists()` và `visitCalled(visitId)` (log `Hẹn HH:MM · <box>`);
    - `snapshot` trả khách kèm `noShows`.
  - `supabase.js`:
    - `customersLists: () => rpc('app_customers_lists')`;
    - `visitCalled: (id) => rpc('app_visit_called', { p_id: id })`.
  - `board.js`: thêm `CALLED`, `calledLog`, `noShowsOf`, loại `goi_xn` trong vòng `v.status === 'dat' && v.date === today`.

- [ ] **Step 4: Chạy, thấy đạt**

  Chạy: `kiem_tra/chay_jsc.sh`.
  Mong đợi: mọi nhóm `== N đạt, 0 hỏng`, mã thoát 0.

- [ ] **Step 5: Commit** 3 tệp mã + 2 tệp bài thử.

### Task 3: Bảng box — dấu đỏ, nút Đã gọi xác nhận, màu nhắc

**Files:**
- Modify: `docs/js/pages/bang.js`
- Modify: `docs/css/app.css`
- Create: `kiem_tra/trinh_duyet/flow_goi_xn.js`
- Modify: `kiem_tra/trinh_duyet/danh_sach.txt` (+ `flow_goi_xn nv`, `flow_goi_xn nv phone`, `flow_goi_xn chu`)

**Interfaces:**
- Consumes: `noShowsOf`, `calledLog`, `CALLED` (Task 2), `store.visitCalled`.
- Produces:
  - `.vang-mark` (dấu trong khung lượt đặt; có thêm lớp `ok` khi đã gọi);
  - `.up-vang` (dòng trong Danh sách);
  - `.bar .vang-dot` (chấm đỏ trên thanh, chỉ khi chưa gọi);
  - nút `.sheet [data-act="called"]`;
  - `.nhac-item.k-goi_xn` (màu đỏ như `k-tre`).

- [ ] **Step 1: Viết `flow_goi_xn.js`**

  Dữ liệu mẫu lúc 14:32:
  - Khách mẫu 6 đã 2 lần không đến (lịch sử mẫu);
  - Khách mẫu 1 có 1 lần không đến sau khi Box 7 tự nhả;
  - Khách mẫu 2 chưa vắng, đặt Box 4 + 5 lúc 16:30.

  Thêm bằng `createBooking`:
  - Khách mẫu 6 (`0900000006`) Box 9 lúc 16:00;
  - Khách mẫu 1 (`0900000001`) Box 10 lúc 18:00.

  Kiểm tra:
  - Nhắc việc:
    - có `.nhac-item[data-key^="goi_xn:"]` chữ `Box 9 · 16:00: Khách mẫu 6 (0900 000 006) đã 2 lần không đến, gọi xác nhận`;
    - không có nhắc của Box 10 (18:00 còn hơn 2 tiếng), không có nhắc cho Khách mẫu 2.
  - Bảng giờ: thanh Box 9 có `.vang-dot`; thanh Box 10 cũng có (khách từng vắng, chưa gọi); thanh Box 4 không có.
  - Danh sách: dòng Box 9 có `.up-vang` chữ `Đã 2 lần không đến, gọi xác nhận`; dòng Box 4 không có.
  - Bấm thanh Box 9:
    - `.sheet .vang-mark` chữ `Đã 2 lần không đến, gọi xác nhận`;
    - bấm `[data-act="called"]` → nhắc `goi_xn` của Box 9 mất;
    - mở lại khung → `.vang-mark.ok` chữ `Đã gọi xác nhận lúc 14:32`, không còn nút `called`; thanh Box 9 không còn `.vang-dot`.
  - `clock.set(16:05)` rồi vẽ lại → có nhắc `goi_xn` cho Box 10.
  - `h.noOverflow(); h.strange()`.

- [ ] **Step 2: Chạy, thấy hỏng**

  Chạy: `kiem_tra/chay_chrome.sh flow_goi_xn nv -`.
  Mong đợi: HỎNG ở `.vang-dot` / `.sheet .vang-mark`. Nhắc `goi_xn` đã có từ Task 2 nên có thể đạt sẵn.

- [ ] **Step 3: Làm trong `bang.js` + `app.css`**

  - Hàm trang `flagOf(v): { n: number, called: Log|null }` (dùng `noShowsOf(v, snap.customers)` + `calledLog(v)`).
  - `sheetBooked`: thêm dấu và nút. Nút gọi `act(() => store.visitCalled(v.id), 'Đã ghi: đã gọi xác nhận')`.
  - `drawList`: thêm `.up-vang`.
  - `drawGrid` `bar()`: thêm `<i class="vang-dot">` cho lượt `dat` có `n ≥ 1` và chưa gọi.
  - CSS cho `.vang-mark`, `.vang-mark.ok`, `.up-vang`, `.vang-dot`, `.nhac-item.k-goi_xn`.

- [ ] **Step 4: Chạy, thấy đạt**

  Chạy: `flow_goi_xn` (nv, nv phone, chu), `flow_sap_den nv -`, `flow_bang nv -`.
  Mong đợi: ĐẠT hết.

- [ ] **Step 5: Commit.**

### Task 4: Trang Khách có sẵn danh sách

**Files:**
- Modify: `docs/js/pages/khach.js`
- Modify: `docs/css/app.css`
- Create: `kiem_tra/trinh_duyet/flow_khach_ds.js`
- Không sửa `gia_sb.js`: máy chủ giả trả `null` cho hàm lạ, đúng là trường hợp Review Focus 3. `flow_mang_dn` (đang có, mở `#/khach`) phải vẫn đạt.
- Modify: `kiem_tra/trinh_duyet/danh_sach.txt` (+ `flow_khach_ds nv`, `flow_khach_ds nv phone`, `flow_khach_ds chu`)

**Interfaces:**
- Consumes: `store.customersLists()` (Task 2).
- Produces:
  - thanh thẻ `#k-tabs [data-tab="moi"|"nhieu"|"vang"]`, thẻ đang chọn có lớp `on`;
  - nút ghi `Khách mới (N)` / `Đến nhiều nhất` / `Từng không đến (N)`;
  - thẻ được hiện bằng các `.kcard` như kết quả tìm;
  - thẻ trống: `.k-empty` chữ `Chưa có khách`.

- [ ] **Step 1: Viết `flow_khach_ds.js`**

  Mở `#/khach` lúc 14:32 sau khi `createBooking` cho khách mới "Khách mới thử" (`0900000077`), rồi kiểm tra:
  - ô tìm trống có `#k-tabs`, thẻ `moi` đang chọn;
  - `moi` có "Khách mới thử", không có "Khách mẫu 1" (khách mẫu không có ngày tạo);
  - bấm `nhieu`: các thẻ xếp theo số lần đến giảm dần (đọc số ở chữ `N lần đến`), không có "Khách mới thử" (0 lượt);
  - bấm `vang`: thẻ đầu là "Khách mẫu 6" (`2 lần không đến`), có "Khách mẫu 1";
  - bấm mở thẻ đầu: có nút `Gọi` + `Đặt cho khách này`;
  - gõ `Khách mẫu 2` vào `#q-khach`: không còn `#k-tabs`, có thẻ Khách mẫu 2; xoá chữ thì `#k-tabs` hiện lại, vẫn ở thẻ `vang`;
  - `h.noOverflow('(3 thẻ)'); h.strange()`.

  - Danh sách trả `null` (Review Focus 3): đặt `window.__lela.store.customersLists = async () => null`, rồi `h.go('#/bang')` → `h.go('#/khach')`. Mong đợi: trang mở được, có `.k-empty` chữ `Chưa có khách`.

- [ ] **Step 2: Chạy, thấy hỏng**

  Chạy: `kiem_tra/chay_chrome.sh flow_khach_ds nv -`.
  Mong đợi: HỎNG ở `#k-tabs`.

- [ ] **Step 3: Làm**

  - `khach.js`:
    - `let lists = null, tab = 'moi'`; `async function loadLists()` dùng `(await store.customersLists()) || {}`;
    - `shown()` trả `results` khi đang tìm, hoặc `lists[tab] || []` khi không tìm;
    - các chỗ đang dùng `results.find` / `results.flatMap` đổi sang `shown()`;
    - sau khi đặt / sửa giờ thì tải lại cả kết quả tìm lẫn danh sách.
  - CSS: `.k-tabs` (dưới 600px: 3 nút chia đều, chữ được xuống dòng); `.k-empty`.

- [ ] **Step 4: Chạy, thấy đạt**

  Chạy: `flow_khach_ds` (nv, nv phone, chu), `flow_khach_bc` (3 dòng đang có trong `danh_sach.txt`), `flow_mang nv -`, `flow_mang_dn` (4 dòng đang có).
  Mong đợi: ĐẠT hết.

- [ ] **Step 5: Commit.**

### Task 5: Thử cả bộ, chạy thử máy chủ thật, chờ anh ok, chạy thật, đưa web lên

**Files:**
- Modify: `docs/version.json`, `tai_lieu/BAN_GIAO.md`

- [ ] **Step 1: Chạy cả bộ.**

  Chạy: `kiem_tra/chay_het.sh`.
  Mong đợi: 62/62 giao diện, jsc đạt.

- [ ] **Step 2: Chụp ảnh và xem.**

  Chụp 1280 + 390 cho: khung lượt đặt có dấu đỏ, Danh sách có `.up-vang`, trang Khách 3 thẻ.

- [ ] **Step 3: Chạy thử trên máy chủ thật.**

  Qua pooler, gửi 07 + `kiem_tra_07.sql` trong cùng một giao dịch, rồi `rollback`.
  Mong đợi: `REPORT>> ĐẠT HẾT`. Sau đó đếm lại số khách / lượt (0 / 0) để chắc không đổi gì.

- [ ] **Step 4: Báo anh Tiến số chạy thử, CHỜ anh ok.**

- [ ] **Step 5: Chạy thật và kiểm tra.**

  Chạy thật riêng tệp 07. Kiểm tra bằng đăng nhập thường không được (không có tài khoản thử trên máy thật), nên dùng `pg_get_functiondef` cho thấy `noShows` + hai hàm mới có quyền đúng.

- [ ] **Step 6: Đưa web lên.**

  - Tăng bản, ghi bàn giao, soát khoá / tên thật.
  - Gộp vào `main`, đẩy lên.
  - Kiểm tra web thật (bản mới; `bang.js` có `vang-dot`, `khach.js` có `k-tabs`).
