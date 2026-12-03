# Đặt chỗ (khách tự đặt) + Bảng box theo giờ — Kế hoạch làm

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Khách tự đặt 1 box qua link (web tự xếp box, tự xác nhận), máy quầy xem bảng box theo giờ 8–23h, máy chủ tự nhả / tự chuyển lượt mỗi phút, Chủ đánh dấu tầng + cửa sổ.

**Architecture:** Logic thuần mới đặt ở `docs/js/rules.js` + `docs/js/timeline.js` (thử bằng jsc). Bản chạy thử `store/local.js` và bản máy chủ `store/supabase.js` có cùng hàm mới; máy chủ thêm tệp `supabase/03_dat_cho.sql` (hàm công khai cho `anon`, `pg_cron` mỗi phút). Trang khách là `#/dat` trong cùng web, không cần đăng nhập.

**Tech Stack:** JS thuần (ES modules), Supabase Postgres (plpgsql, btree_gist, pg_cron, http), Cloudflare Turnstile, jsc + Chrome headless cho bài thử.

**Spec:** `tai_lieu/superpowers/specs/2026-12-03-dat-cho-bang-gio-design.md` (bản vẽ: Design canvas "Lela Box đặt chỗ").

## Global Constraints

- Giờ mở 08:00, đóng 23:00 (lấy từ `settings`, không viết cứng). Khách đặt 08:00–22:00, **bước 15 phút**; mọi phiếu (cả nhân viên) bước 15 phút.
- Giữ box = `min(180 phút, đóng cửa − giờ đến)`; giờ đến ≤ đóng cửa − 60 phút.
- Khách tự đặt: trước ít nhất **30 phút** (làm tròn lên mốc 15), tối đa 7 ngày, **1 box**, tên + SĐT 10–11 số bắt buộc, **1 SĐT chỉ 1 lượt `dat` chưa đến**.
- Tự nhả: lượt `dat` quá **15 phút** (`settings.lateMin`) → `vang`. Tự chuyển: **15 phút** trước giờ hẹn (`settings.moveBeforeMin`) nếu box còn lượt `ngoi`.
- Lượt `ngoi` giữ box tới `max(bây giờ, vào + 180 phút)` khi đếm / kiểm trùng.
- Chữ màn thành công (nguyên văn): "Lela Working Box Coffee xin phép các bạn chỉ giữ chỗ trong vòng 15 phút. Nếu có thay đổi thời gian trong quá trình nhận box, vui lòng liên hệ hotline của quán."
- Màu xanh Lela (như bản vẽ): chính `#1f5a45`, đậm `#143d2f`, nền `#f5f8f6`, viền `#dfe9e4`, chữ `#1d2a25`, chữ phụ `#5f7169`.
- Hàm công khai chỉ trả số đếm; **không bao giờ** trả tên / SĐT khách khác. Không khoá bí mật nào trong `docs/`.
- Điện thoại 390px không tràn ngang; tiếng Việt dễ hiểu; lỗi máy chủ dạng `LOI: …` / `TRUNG: …` / `QUYEN: …`.
- Tệp SQL chạy lại nhiều lần không lỗi; 01 / 02 không sửa.

## Review Focus

1. **Hai khách bấm Đặt cùng lúc cho box cuối cùng của một loại** → một người thành công, người kia nhận "Vừa hết box loại này" (không ai được báo thành công mà không có box). Test: Task 3 `kiem_tra_03.sql` mục "đua 2 phiếu".
2. **Điện thoại khách để sai giờ / gửi giờ đã qua** → máy chủ vẫn chặn theo giờ máy chủ. Test: Task 2 `pubBook giờ đã qua`, Task 3 mục "giờ đã qua".
3. **Tự chuyển lượt mà không còn box trống** → giữ nguyên box, hiện nhắc "không chuyển được" trên bảng. Test: Task 1 `autoActions hết box`.
4. **Chủ tạm ngừng một box đang có lượt đặt** → lượt đó được tự chuyển như box còn khách. Test: Task 1 `autoActions box tạm ngừng`.
5. **SĐT nhập kiểu `+84 9…` hoặc có dấu cách** → coi là cùng số với `09…` khi chặn 1 SĐT 1 phiếu. Test: Task 2 `pubBook SĐT +84 trùng`.

---

### Task 1: Luật thuần mới (giờ 15 phút, giữ tới đóng cửa, đếm box, xếp box, gợi ý vãng lai, tự nhả / tự chuyển)

**Files:**
- Modify: `docs/js/rules.js`
- Create: `kiem_tra/dat_cho_test.mjs`
- Modify: `kiem_tra/rules_test.mjs` (đổi các ca "bước 30 phút" / "ngoài giờ" theo luật mới)

**Interfaces:**
- Produces (đều export từ `rules.js`, `ctx` = `{settings, boxes, visits, now, customers?, ignoreVisitIds?}` như hiện tại; box có thêm `floor: 1|2`, `window: boolean`):
  - `holdMinutes(startMin: number, s): number` — `min(s.holdMin, closeMin − startMin)`.
  - `onlineSlots(date: string, ctx, lead = 30): number[]` — mốc 15 phút từ open tới close−60, bỏ mốc `< now + lead` (làm tròn lên 15) khi `date` là hôm nay.
  - `availByKind(date, startMin, ctx): {floor, window, left}[]` — chỉ loại có ít nhất 1 box `active`; thứ tự tầng 1 cửa sổ, tầng 1 thường, tầng 2 cửa sổ, tầng 2 thường.
  - `pickBox(date, startMin, durMin, want: {floor, window}, ctx, fallback = false): string|null` — box trống đúng loại, "khít nhất" (6.4); `fallback=true` thì lần lượt: đúng loại → cùng cửa sổ/thường tầng khác → mọi box.
  - `suggestWalkIn(ctx): {boxId, freeUntilMin}|null` — box `active`, không `ngoi`, khoảng trống từ now dài nhất (tới lượt `dat` kế tiếp hoặc close); hoà → `sort` nhỏ nhất.
  - `autoActions(ctx): {type: 'nha'|'chuyen'|'ket', visitId, toBoxId?}[]` — `nha`: `dat` quá `lateMin`; `chuyen`: `dat` có giờ hẹn trong `moveBeforeMin` tới mà box đó có `ngoi` hoặc box `active=false`, có box thay (pickBox fallback); `ket`: như trên nhưng không có box thay.
- `checkBooking` đổi: bước 15 phút; `durMin` được cắt bằng `holdMinutes`; lỗi giờ: "Giờ đến phải từ HH:MM tới HH:MM" khi `startMin < open` hoặc `> close − 60`.

- [ ] **Step 1: Viết bài thử hỏng** trong `kiem_tra/dat_cho_test.mjs` (dùng `t, eq, done` của `t.mjs`, S như `rules_test.mjs` + `moveBeforeMin: 15`; boxes 1–6 tầng 1, 7–12 tầng 2, cửa sổ = 1, 2, 7, 8; NOW = 2026-11-19 14:32):
  - `holdMinutes`: `[holdMinutes(1200,S), holdMinutes(1260,S), holdMinutes(840,S)]` = `[180, 120, 180]`.
  - `onlineSlots hôm nay`: phần tử đầu = `915` (14:32 + 30 = 15:02 → làm tròn lên 15:15); phần tử cuối = `1320`; độ dài `28`.
  - `onlineSlots ngày mai`: đầu 480, cuối 1320, độ dài 57.
  - `availByKind`: không lượt nào → `[{1,true,2},{1,false,4},{2,true,2},{2,false,4}]`; box 1 `ngoi` vào 13:00 → tầng 1 cửa sổ lúc 15:00 còn 1; lúc 16:00 (ngoi 13:00 giữ tới 16:00, chạm mép) còn 2.
  - `pickBox khít nhất`: box 1 có `dat` 12:00–15:00, box 2 trống → đặt 15:00 cửa sổ tầng 1 chọn `b1`.
  - `pickBox hết loại`: cả b1, b2 bận → `null`; `fallback=true` → `b7`.
  - `suggestWalkIn`: b3 có `dat` 19:00, mọi box khác (trừ b3) có `dat` trước 19:00 hoặc đang `ngoi` → `{boxId:'b3', freeUntilMin:1140}`; không box nào trống → `null`.
  - `autoActions nhả`: `dat` 14:15 lúc 14:32 → `[{type:'nha', visitId}]`; `dat` 14:20 lúc 14:32 → `[]`.
  - `autoActions chuyển`: b1 `ngoi` từ 11:30, b1 có `dat` 14:45 → `[{type:'chuyen', visitId, toBoxId:'b2'}]`.
  - `autoActions hết box`: như trên nhưng mọi box khác bận → `[{type:'ket', visitId}]`.
  - `autoActions box tạm ngừng`: b2 `active=false`, có `dat` 14:40 → `chuyen` sang box cửa sổ khác.
  - `checkBooking bước 15`: startMin 855 hợp lệ; 850 → "Giờ phải theo bước 15 phút".
  - `checkBooking đặt 21:00`: hợp lệ, `durMin` 180 bị cắt còn 120 (hàm trả `{error:null, durMin:120}`).
- [ ] **Step 2: Chạy** `kiem_tra/chay_jsc.sh dat_cho_test.mjs` → nhiều FAIL "không có hàm".
- [ ] **Step 3: Viết các hàm** ở `rules.js` theo Interfaces. `pickBox` "khít nhất": điểm = (khoảng trống trước giờ đến tới lượt trước) + (khoảng trống sau giờ giữ tới lượt sau), lấy điểm nhỏ nhất; hoà → `sort` nhỏ nhất. `checkBooking` trả thêm `durMin` đã cắt.
- [ ] **Step 4: Sửa `rules_test.mjs`** cho luật mới (ca 30 phút, ca "ngoài giờ mở cửa"), chạy `kiem_tra/chay_jsc.sh` → mọi bài đạt.
- [ ] **Step 5: Commit** `Luật đặt chỗ mới: bước 15 phút, giữ tới đóng cửa, xếp box, gợi ý vãng lai, tự nhả / chuyển`.

### Task 2: Bản chạy thử (local store): tầng / cửa sổ, đặt công khai, việc mỗi phút

**Files:**
- Modify: `docs/js/store/local.js`, `docs/js/store/supabase.js` (khai báo hàm cùng tên, nối ở Task 3)
- Modify: `kiem_tra/local_test.mjs`

**Interfaces:**
- Consumes: Task 1 (`pickBox`, `availByKind`, `onlineSlots`, `autoActions`, `holdMinutes`).
- Produces (cả `local.js` và `supabase.js`):
  - `DEFAULT_SETTINGS` thêm `onlineOn: true, moveBeforeMin: 15, shopPhone: '', tiktokUrl: ''`; box thêm `floor`, `window` (mặc định 1–6 tầng 1, 7–12 tầng 2, `window:false`).
  - `saveBox(b)` nhận `floor`, `window`.
  - `pubInfo(): {onlineOn, open, close, shopPhone, tiktokUrl, today: 'YYYY-MM-DD', nowMin}` — không cần đăng nhập.
  - `pubAvail(date, startMin): {floor, window, left}[]` — không cần đăng nhập.
  - `pubBook({name, phone, date, startMin, floor, window, captcha}): {date, startMin, holdTo, floor, window}` — không cần đăng nhập; lỗi `LOI`/`TRUNG`. Tạo booking `channel:'link'`, `createdBy:'Khách tự đặt'`, `wantFloor`, `wantWindow`; log "Khách tự đặt qua link".
  - `tick(): {nha: number, chuyen: number, ket: string[]}` — áp `autoActions`; log "Tự nhả: quá 15 phút chưa đến" / "Tự chuyển từ Box X vì còn khách".
  - Chặn dồn dập: quá 10 lượt `link` trong 10 phút → lỗi "Đặt online đang tạm dừng, vui lòng nhắn quán" trong 30 phút.
- `snapshot()` của local gọi `tick()` trước khi trả (để bản thử giống máy chủ).

- [ ] **Step 1: Viết bài thử hỏng** ở `local_test.mjs`: `pubBook hợp lệ` (trả `holdTo` "18:15" khi đặt 15:15); `pubBook SĐT +84 trùng` (lần 2 với `+84 987 654 321` khi lần 1 `0987654321` → "Số này đã có lượt đặt, nhắn quán để đổi"); `pubBook giờ đã qua` (14:00 lúc 14:32 → LOI); `pubBook sát giờ` (14:45 lúc 14:32 → "Phải đặt trước ít nhất 30 phút"); `pubBook tắt online` (onlineOn false → "Hiện quán nhận đặt qua tin nhắn"); `pubBook hết loại` (2 box cửa sổ tầng 1 bận → TRUNG "Vừa hết box loại này, chọn loại hoặc giờ khác"); `pubAvail` khớp `availByKind`; `tick nhả + chuyển`; `saveBox floor/window`; `dồn dập` (lượt 11 bị chặn).
- [ ] **Step 2: Chạy** `kiem_tra/chay_jsc.sh local_test.mjs` → FAIL.
- [ ] **Step 3: Viết** các hàm trên trong `local.js`; `supabase.js` thêm `pubInfo/pubAvail/pubBook` gọi `app_pub_info`, `app_pub_avail {p_date,p_start_min}`, `app_pub_book {p}` qua một hàm `rpcAnon` (chỉ header `apikey`, không cần token); `tick` gọi `app_tick`.
- [ ] **Step 4: Chạy** `kiem_tra/chay_jsc.sh` → mọi bài đạt.
- [ ] **Step 5: Commit** `Bản chạy thử: đặt công khai, tầng / cửa sổ, tự nhả / chuyển`.

### Task 3: Máy chủ — tệp `03_dat_cho.sql` + bài thử tự hoàn tác

**Files:**
- Create: `supabase/03_dat_cho.sql`, `supabase/kiem_tra_03.sql`

**Interfaces:**
- Consumes: bảng / hàm của 01 + 02.
- Produces:
  - Cột: `boxes.floor int default 1`, `boxes.window boolean default false` (cập nhật box 7–12 `floor=2` chỉ khi mới thêm cột); `settings.online_on bool default true`, `move_before_min int default 15`, `shop_phone text default ''`, `tiktok_url text default ''`; `bookings.want_floor int`, `want_window boolean`, check `channel` cho phép `'link'`.
  - Bảng nội bộ `online_hits(at timestamptz default now(), phone text)`, `app_secrets(k text primary key, v text)` — RLS bật, thu hồi quyền.
  - Sửa `app__check_booking` (bước 15, cắt giờ giữ, giờ đến ≤ close−60), `app__settings_json`, `app_settings_save`, `app_boxes_list`, `app_box_save` (floor, window), `app_snapshot` (gọi `app__tick()` trước) — **định nghĩa lại sau 02** để không bị 02 ghi đè.
  - Hàm nội bộ: `app__pick_box(d date, sm int, du int, f int, w boolean, fallback boolean) returns text`, `app__tick() returns jsonb`, `app__captcha_ok(token text) returns boolean` (gọi `https://challenges.cloudflare.com/turnstile/v0/siteverify` bằng extension `http`, secret ở `app_secrets` khoá `turnstile`; chưa có secret → trả `true`).
  - Hàm công khai, `grant execute ... to anon, authenticated`: `app_pub_info()`, `app_pub_avail(p_date date, p_start_min int)`, `app_pub_book(p jsonb)`.
  - `app_tick()` cho nhân viên (dự phòng khi không có pg_cron) gọi `app__tick()`.
  - `create extension if not exists pg_cron; select cron.schedule('lela-tick', '* * * * *', 'select public.app__tick()')` — bọc `do $$ … exception when others then raise notice … $$` để chạy lại không lỗi.
- Luật y hệt Task 1 / Task 2 (cùng câu báo lỗi).

- [ ] **Step 1: Viết `kiem_tra_03.sql`** dạng `do $$ … raise exception 'REPORT>> %', kq; $$` (tự hoàn tác), mỗi mục ghi "mong: …": đặt online hợp lệ; SĐT trùng (+84); giờ đã qua; sát 30 phút; 21:00 giữ 120 phút; bước 15; hết loại; **đua 2 phiếu** (gọi `app_pub_book` hai lần liền cho box cuối → lần 2 TRUNG); tick nhả; tick chuyển; tick hết box (không đổi box); `anon` không `select` được `visits`, không gọi được `app_booking_create`; `app_pub_avail` không có khoá tên / SĐT.
- [ ] **Step 2: Soát cú pháp** `python3 kiem_tra/soat_sql.py supabase/03_dat_cho.sql supabase/kiem_tra_03.sql` → đạt.
- [ ] **Step 3: Viết `03_dat_cho.sql`** theo Interfaces.
- [ ] **Step 4: Chạy thử trên Postgres cục bộ** (Supabase giả lập hoặc `postgres` + btree_gist; bỏ phần pg_cron / http nếu không có): `01 → 02 → 03 → kiem_tra_03` → mọi mục khớp "mong".
- [ ] **Step 5: Commit** `Máy chủ 03: đặt chỗ công khai, tầng / cửa sổ, tự nhả / chuyển mỗi phút`.

### Task 4: Trang khách `#/dat`

**Files:**
- Create: `docs/js/pages/dat.js`, `docs/css/dat.css`
- Modify: `docs/js/app.js` (nhánh `#/dat` trước `showLogin`), `docs/index.html` (link css), `docs/js/config.js` (`turnstileSiteKey: ''`)
- Create: `kiem_tra/trinh_duyet/flow_dat.js`; Modify: `kiem_tra/chay_chrome.sh` (tham số hash, mặc định `#/bang`), `kiem_tra/trinh_duyet/danh_sach.txt`

**Interfaces:**
- Consumes: `store.pubInfo`, `store.pubAvail`, `store.pubBook` (Task 2); `onlineSlots` (Task 1).
- Produces: `export async function mount(root, store)` trong `pages/dat.js`.

Giao diện đúng bản vẽ "Khách tự đặt": đầu trang xanh (Lela Box · Hải Phòng · "Đặt box trước, miễn phí 3 giờ đầu khi gọi đồ"), khung trắng nổi: Ngày (7 nút, "Hôm nay"/"Ngày mai"/thứ; ẩn hôm nay khi hết mốc) · Giờ đến (Sáng/Chiều/Tối + một hàng mốc 15 phút cuộn ngang, mở sẵn buổi đầu còn mốc; tự bỏ chọn khi mốc trôi qua — đồng hồ 30 giây) · Chọn box (mỗi tầng một hàng, ô Cửa sổ / Box thường, "Còn N box" / xám "Hết giờ này", ẩn loại không có box) · Tên, SĐT, ô Turnstile (không có site key → ẩn ô) · thanh dưới cố định (tóm tắt + nhắc bước còn thiếu + nút Đặt box). Màn "Đặt box thành công": ngày, giờ đến, giữ box tới, box (tầng · loại), khung Lưu ý (chữ ở Global Constraints) + dòng Hotline (`shopPhone`), nút "Đặt thêm cho người khác". `onlineOn=false` → chỉ hiện "Hiện quán nhận đặt qua tin nhắn" + link TikTok. Không topbar / tab nhân viên.

- [ ] **Step 1: Viết `flow_dat.js`** (không đăng nhập, `now=2026-11-19T14:32`): thấy 7 ngày; buổi Chiều mở sẵn, mốc đầu "15:15", không có "15:00"; chọn 19:00 khi 2 box cửa sổ tầng 1 bận (dữ liệu mẫu) → ô đó xám, `disabled`; nút Đặt box `disabled` tới khi đủ giờ + box + tên + SĐT; đặt xong thấy "Đặt box thành công", "Giữ box tới 22:15" (khi đặt 19:15), đúng câu Lưu ý; đặt lại cùng SĐT → báo "Số này đã có lượt đặt"; không có `.topbar`; điện thoại: `document.documentElement.scrollWidth <= 390`.
- [ ] **Step 2: Chạy** `kiem_tra/chay_chrome.sh flow_dat - - 2026-11-19T14:32 '#/dat'` và bản `phone` → FAIL.
- [ ] **Step 3: Viết** `pages/dat.js`, `dat.css`, nhánh trong `app.js`.
- [ ] **Step 4: Chạy lại** máy tính + phone → đạt.
- [ ] **Step 5: Commit** `Trang khách tự đặt #/dat`.

### Task 5: Bảng box theo giờ + khách vãng lai gợi ý

**Files:**
- Create: `docs/js/timeline.js`, `kiem_tra/timeline_test.mjs`
- Modify: `docs/js/pages/bang.js` (thay bảng ô vuông), `docs/js/board.js` (`reminders` thêm loại), `docs/css/app.css`
- Modify: `kiem_tra/trinh_duyet/flow_bang.js`

**Interfaces:**
- Consumes: `suggestWalkIn` (Task 1); store `snapshot`, `walkIn`, khung lượt hiện có trong `bang.js` / `phieu.js`.
- Produces (`timeline.js`): `bars(visits, box, date, now, s): {visitId, kind: 'sit'|'left'|'warn'|'over'|'book'|'done'|'gone', fromMin, toMin, text}[]` và `axis(s): {openMin, closeMin, ticks: number[]}`; `reminders` thêm `kind`: `tu_nha`, `tu_chuyen`, `khong_chuyen`, `online_dung` (đọc từ log / cờ trong snapshot: `snapshot.auto = {nha:[visitId], chuyen:[{visitId, from, to}], ket:[visitId], onlinePaused: bool}`).

Giao diện đúng bản vẽ "Bảng box (máy quầy)": tóm tắt "N box có khách · M trống", nút ngày (Hôm nay + 3 ngày + Chọn ngày), nút "Khách vãng lai → Box N" (xám "Hết box trống"), "+ Ghi phiếu"; dòng Cần làm ngay; lưới chia Tầng 1/2, nhãn Cửa sổ/Thường, thanh màu theo `kind`, thanh gợi ý vàng nét đứt, vạch đỏ "bây giờ" (chỉ hôm nay), box tạm ngừng sọc chéo; bấm thanh → khung lượt cũ; bấm chỗ trống → vãng lai (giờ hiện tại) hoặc ghi phiếu sẵn box + giờ (làm tròn 15). Điện thoại: lưới cuộn ngang trong khung, cột tên box đứng yên, trục mỗi 2 giờ. Bỏ tab "Lịch" khỏi menu.

- [ ] **Step 1: Bài thử hỏng** `timeline_test.mjs`: lượt `ngoi` vào 13:12 lúc 14:32 → `[sit 792–872, left 872–972]`; vào 11:17 → `[sit 677–857, over 857–872]`; vào 11:45 (còn 13 phút) → `warn` rồi `left`; `vang` có log tự nhả → `gone`; `axis` → open 480, close 1380.
- [ ] **Step 2: Chạy** `chay_jsc.sh timeline_test.mjs` → FAIL; viết `timeline.js`; chạy → đạt.
- [ ] **Step 3: Viết lại `flow_bang.js`**: 12 dòng `.lane[data-box]`; thanh `.bar.k-over` ở box quá giờ; nút "Khách vãng lai → Box …" mở khung có sẵn box đó, bấm Khách vào → thanh `.k-sit` mới; bấm thanh đặt → khung lượt có "Khách vào"; nhắc "tự nhả" sau khi `tick`; phone: `scrollWidth <= 390`, `.grid-scroll` cuộn được.
- [ ] **Step 4: Viết** `bang.js`, css, `reminders` mới; chạy `flow_bang` (chu / nv × máy tính / phone) → đạt.
- [ ] **Step 5: Commit** `Bảng box theo giờ + gợi ý box cho khách vãng lai`.

### Task 6: Cài đặt (tầng, cửa sổ, đặt online, hotline) + ẩn tính tiền / kho

**Files:**
- Modify: `docs/js/pages/cai_dat.js`, `docs/js/app.js` (`FEATURES = { ban: false }`, lọc PAGES / menu), `docs/js/pages/phieu.js` (mốc 15 phút, ẩn nút Gọi món / Thanh toán khi `!FEATURES.ban`)
- Create: `kiem_tra/trinh_duyet/flow_cai_dat_box.js`

**Interfaces:**
- Consumes: `saveBox` (floor, window), `saveSettings` (onlineOn, shopPhone, tiktokUrl) — Task 2/3.

- [ ] **Step 1: Bài thử hỏng** `flow_cai_dat_box.js` (role chu): đổi Box 8 sang Cửa sổ, Box 3 sang Tầng 2 → mở `#/dat` thấy số đếm đổi; tắt "Khách tự đặt qua link" → `#/dat` hiện "Hiện quán nhận đặt qua tin nhắn"; nhập hotline → hiện ở màn thành công; nút Chép link có địa chỉ kết thúc `#/dat`; menu không có Hoá đơn / Kho; role nv không thấy Cài đặt.
- [ ] **Step 2: Chạy** → FAIL; **Step 3: Viết**; **Step 4: Chạy** `chay_het.sh` (cả bộ cũ còn dùng) → đạt.
- [ ] **Step 5: Commit** `Cài đặt box tầng / cửa sổ, bật tắt đặt online; ẩn tính tiền / kho`.

### Task 7: Dựng máy chủ thật + đưa lên web (CẦN ANH TIẾN BẢO TỪNG BƯỚC)

**Files:**
- Modify: `docs/js/config.js` (địa chỉ + khoá anon mới, `turnstileSiteKey`), `tai_lieu/BAN_GIAO.md`, `README.md`

- [ ] **Step 1:** Hỏi anh → tạo dự án "LELA BOX" (Singapore, tổ chức trả phí) qua Management API; lấy URL + khoá anon.
- [ ] **Step 2:** Chạy thử tự hoàn tác `01+02+03+kiem_tra_03` trên máy chủ thật → đủ mục; rồi chạy thật 01 → 02 → 03; kiểm `cron.job` có `lela-tick`.
- [ ] **Step 3:** Tạo tài khoản Chủ (email anh) + `insert into staff`. Anh tạo Cloudflare Turnstile → site key vào `config.js`, secret vào `app_secrets` (chạy SQL, không vào kho mã).
- [ ] **Step 4:** Soát tên thật / khoá bí mật trong diff; hỏi anh → gộp nhánh vào `main`, đẩy lên, bật GitHub Pages (`main` / `docs`).
- [ ] **Step 5:** Mở web thật: đặt thử 1 lượt trên điện thoại, thấy trên bảng; huỷ lượt thử. Cập nhật `BAN_GIAO.md`, báo anh link trang khách để gắn TikTok.
