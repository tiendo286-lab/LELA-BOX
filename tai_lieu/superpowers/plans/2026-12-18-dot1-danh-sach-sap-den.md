# Đợt 1: Danh sách khách sắp đến (trang Bảng box) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trên trang Bảng box có nút chuyển "Bảng giờ | Danh sách". Danh sách hiện các lượt đã đặt mà khách chưa đến của ngày đang xem, xếp theo giờ, bấm gọi và cho khách vào ngay.

**Architecture:** Chỉ sửa giao diện, dùng dữ liệu đã có của `store.snapshot(date)` (`visits`, `bookings`, `customers`, `boxes`). Mọi thứ nằm trong `docs/js/pages/bang.js`: thêm trạng thái `view`, hàm `drawList()` và `drawView()`; `draw()` gọi `drawView()` thay cho `drawGrid()`. Không đổi máy chủ, không thêm hàm store.

**Tech Stack:** JS thuần (ES modules), mẫu `html\`\`` của `docs/js/ui.js`, CSS ở `docs/css/app.css`. Bài thử chạy trên Chrome headless (`kiem_tra/chay_chrome.sh`), kho thử `store/local.js`, giờ giả `?now=2026-11-19T14:32`.

**Spec:** `tai_lieu/superpowers/specs/2026-12-18-quan-ly-them-design.md`, mục "1. Danh sách khách sắp đến" và "Đợt 1".

## Global Constraints

- Chữ trên màn hình là tiếng Việt, đúng như spec: "Bảng giờ", "Danh sách", "đặt qua link" / "nhân viên ghi", "trễ … phút", "Khách vào", "Không đến".
- Danh sách chỉ gồm lượt có `status === 'dat'` và `date ===` ngày đang xem, xếp theo `startMin`, rồi theo thứ tự box trong `snap.boxes`.
- Lượt in đậm khi `0 ≤ giờ hẹn − bây giờ ≤ 60 phút` (chỉ hôm nay). Lượt đã quá giờ hẹn (hôm nay) ghi "trễ N phút".
- Nút Khách vào / Không đến chỉ có khi ngày đang xem là hôm nay.
- Máy nhớ lựa chọn bằng `localStorage['lelabox.bangView']` (`'grid'` | `'list'`, mặc định `'grid'`). Lỗi `localStorage` thì nhớ trong phiên.
- Điện thoại 390px không tràn ngang; không có chữ `undefined` / `null` / `NaN`.
- Mỗi lần đưa lên web: tăng `docs/version.json`; commit tên `Tien Do <tiendo286@gmail.com>`, dòng cuối `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; không đưa tên thật, khoá bí mật.

## Review Focus

1. **Một phiếu đặt nhiều box** (mẫu: Khách mẫu 2 đặt Box 4 + Box 5 lúc 16:30): mỗi box là một dòng riêng; cho khách vào Box 5 thì dòng Box 4 vẫn còn.
2. **Bảng tự cập nhật 30 giây đúng lúc đang hỏi "Không đến"**: câu hỏi xác nhận phải mở bằng `openSheet`, vì vòng tự cập nhật bỏ qua khi có `.sheet-bg`. Hỏi bằng chữ ngay trong dòng sẽ bị xoá mất.
3. **Ghi chú phiếu dài trên điện thoại**: chữ xuống dòng, không tràn ngang.
4. **Ngày khác hôm nay / ngày không có lượt**: không có nút Khách vào / Không đến; ngày trống ghi "Không có lượt đặt nào đang chờ khách đến."
5. **Đổi ngày khi đang ở Danh sách**: vẫn ở Danh sách và vẽ lại đúng ngày mới. Chuyển về Bảng giờ thì các thanh hiện lại đúng chỗ, vì vẽ khi khung đang ẩn sẽ đo sai chiều rộng.

---

### Task 1: Danh sách khách sắp đến (bài thử + mã)

**Files:**
- Create: `kiem_tra/trinh_duyet/flow_sap_den.js`
- Modify: `kiem_tra/trinh_duyet/danh_sach.txt` (thêm 3 dòng `flow_sap_den nv`, `flow_sap_den nv phone`, `flow_sap_den chu`)
- Modify: `docs/js/pages/bang.js`
- Modify: `docs/css/app.css`

**Interfaces:**
- Consumes:
  - `window.__lela.store.createBooking({ date, startMin, boxIds, people, name, phone, channel, note })`;
  - `clock.set(ms)` từ `/js/clock.js`, `atMs(date, min)` từ `/js/time.js`;
  - các hàm sẵn có trong `bang.js`: `openVisit(id)`, `act(fn, ok)`, `who(v)`, `cust(id)`, `chanOf(v)`, `noteOf(v)`, `boxOf(id)`.
- Produces (bài thử và đợt 2 dựa vào):
  - nút `#bb-view [data-view="grid"|"list"]`, nút đang chọn có lớp `on`; nút Danh sách ghi `Danh sách (N)`, N là số dòng của ngày đang xem;
  - khung `#bb-list` (ẩn khi xem Bảng giờ); `.bb-card` ẩn khi xem Danh sách;
  - mỗi dòng `.up-row[data-visit="<visitId>"]`, có thêm lớp `soon` / `late`;
  - trong dòng: `.up-time`, `a[href^="tel:"]` (khi khách có số), `.up-meta` ("Box 4 · 3 người · nhân viên ghi"), `.bk-note` (khi có ghi chú);
  - nút `button[data-up-in]` và `button[data-up-noshow]`, chỉ có ở hôm nay;
  - ngày trống: `.up-empty` với chữ "Không có lượt đặt nào đang chờ khách đến.";
  - đợt 2 sẽ thêm dấu đỏ vào `.up-row`.

- [ ] **Step 1: Viết bài thử `flow_sap_den.js`**

  Khung giống `flow_bang.js`: `export default async function (h)`, mở `#/bang`, chờ `.lane[data-box]`.

  Dựng dữ liệu lúc 14:32 (mẫu sẵn có: Box 7 đặt 14:00 đã tự nhả; Box 4 + 5 của Khách mẫu 2 lúc 16:30; ngày mai Box 1 lúc 10:00 của Khách mẫu 3):
  - `createBooking` Box 9 lúc 15:00, người tên "Khách gần", số `0900000099`, `channel: 'link'`, `note` dài khoảng 120 chữ, bắt đầu bằng "Cần ổ cắm";
  - `createBooking` Box 10 lúc 14:45, tên "Khách trễ", số `0900000098`;
  - rồi `clock.set(atMs('2026-11-19', 892))` (14:52) và `await h.go('#/khach'); await h.go('#/bang')` để vẽ lại.

  Kiểm tra:
  - `#bb-view [data-view="grid"].on` (mặc định Bảng giờ), `#bb-list` đang ẩn.
  - Bấm `[data-view="list"]`:
    - `.bb-card` ẩn, `#bb-list` hiện, nút ghi `Danh sách (4)`;
    - thứ tự `data-visit` theo box: Box 10 (14:45), Box 9 (15:00), Box 4, Box 5 (16:30);
    - không có dòng của Box 7, của box đang ngồi, hay của Box 1 ngày mai.
  - Dòng Box 10: có lớp `late`, chữ `trễ 7 phút`.
  - Dòng Box 9:
    - có lớp `soon`, chữ `đặt qua link`, `.bk-note` bắt đầu bằng "Cần ổ cắm";
    - `a[href="tel:0900000099"]`.
  - Dòng Box 4: không có lớp `soon`; `.up-meta` có `Box 4`, `3 người`, `nhân viên ghi`; có `Khách mẫu 2`.
  - Nhớ lựa chọn: `h.go('#/khach')` rồi `h.go('#/bang')` → vẫn `[data-view="list"].on`.
  - Bấm `[data-up-in]` ở dòng Box 5:
    - dòng Box 5 biến mất, dòng Box 4 vẫn còn (Review Focus 1);
    - `window.__lela.store.snapshot('2026-11-19')` cho lượt Box 5 có `status === 'ngoi'`.
  - Bấm `[data-up-noshow]` ở dòng Box 10:
    - mở khung có `.sheet-bg` (Review Focus 2), chữ có `Box 10` và `Không đến`;
    - bấm nút xác nhận `.sheet [data-act="noshow-ok"]` → dòng Box 10 biến mất, lượt đó `status === 'vang'`.
  - Bấm vào chữ tên ở dòng Box 4 → mở khung lượt đặt có `.sheet .st-badge` = `Đã đặt`; đóng bằng `.sheet [data-act="close"]`.
  - Bấm `[data-date="2026-11-20"]`:
    - vẫn ở Danh sách (Review Focus 5);
    - có đúng 1 dòng, chữ `Khách mẫu 3`, `10:00`;
    - không có `[data-up-in]`, `[data-up-noshow]`, lớp `soon`, lớp `late` (Review Focus 4).
  - Bấm `[data-date="2026-11-22"]` → `.up-empty` có chữ "Không có lượt đặt nào đang chờ khách đến." (Review Focus 4).
  - Về hôm nay, bấm `[data-view="grid"]`:
    - `.bb-card` hiện, `#bb-list` ẩn;
    - `.lane[data-box="b4"] .bar.k-book` có `offsetWidth > 40` (Review Focus 5).
  - Ở Danh sách: `h.noOverflow('(danh sách)')` (Review Focus 3, chạy cả 390px); cuối bài `h.noOverflow(); h.strange()`.

- [ ] **Step 2: Chạy bài thử, thấy hỏng đúng lý do**

  Chạy: `kiem_tra/chay_chrome.sh flow_sap_den nv` và `kiem_tra/chay_chrome.sh flow_sap_den nv phone`.
  Mong đợi: HỎNG ở `#bb-view` / `không thấy để bấm: [data-view="list"]`, không phải lỗi cú pháp bài thử.

- [ ] **Step 3: Làm trong `bang.js` và `app.css`**

  - `let view = readView()`; hai hàm `readView(): 'grid'|'list'` và `saveView(v: string): void` dùng `localStorage['lelabox.bangView']`, có `try/catch` và biến nhớ trong phiên.
  - Khung HTML thêm 2 phần:
    - ngay dưới `.bb-top`: `<div class="bb-view"><span class="seg2" id="bb-view">` với 2 nút `data-view`;
    - sau `.bb-card`: `<div class="bb-list" id="bb-list" hidden>`.
  - `waiting(): Visit[]` trả các lượt chờ của ngày đang xem, đúng luật ở Global Constraints. Dùng chung cho số đếm và `drawList()`.
  - `drawList(): void` vẽ các dòng theo Interfaces.
    - Tên khách dùng `who(v)`, số điện thoại dùng `fmtPhone`.
    - `trễ N phút` với `N = Math.floor((ctx.now() − atMs(v.date, v.startMin)) / 60000)`.
    - Thêm `atMs` vào dòng `import` từ `../time.js`.
  - `drawView(): void`:
    - đặt `hidden` cho `.bb-card` / `#bb-list` và lớp `on` cho `#bb-view`;
    - cập nhật chữ `Danh sách (N)`;
    - gọi `drawGrid()` khi `view === 'grid'`, `drawList()` khi `'list'`;
    - `#bb-help` ở Danh sách ghi: "Bấm vào dòng để xem lượt đặt, bấm số điện thoại để gọi khách."
  - `draw()` gọi `drawView()` thay cho `drawGrid()`.
  - Các sự kiện:
    - `[data-view]` → đổi `view`, `saveView`, `drawView()`;
    - `.up-row` → `openVisit(id)`, trừ khi bấm trúng `a` / `button`;
    - `[data-up-in]` → `act(() => store.checkIn(id), \`${box}: khách đã vào\`)`;
    - `[data-up-noshow]` → `openSheet` hỏi "Nhả box, ghi là khách không đến?", có nút `data-act="noshow-ok"` (gọi `act(() => store.noShow(id), \`${box}: đã nhả box\`)`) và `data-act="close"` (Thôi).
  - CSS (`app.css`, đặt gần `.bb-range`):
    - `.bb-view` (khoảng cách dưới);
    - `.bb-list` dạng thẻ như `.bb-card`;
    - `.up-row` là lưới 3 cột (giờ · thông tin · nút); dưới 600px thành 1 cột và nút giãn đều;
    - `.up-row.soon` chữ đậm, có viền trái màu thương hiệu; `.up-row.late .up-time small` màu đỏ;
    - `.up-empty`;
    - `.bk-note` vẫn xuống dòng (`white-space: pre-wrap` sẵn có).

- [ ] **Step 4: Chạy lại bài thử, thấy đạt**

  Chạy: `kiem_tra/chay_chrome.sh flow_sap_den nv`, `kiem_tra/chay_chrome.sh flow_sap_den nv phone`, `kiem_tra/chay_chrome.sh flow_sap_den chu`, `kiem_tra/chay_chrome.sh flow_bang nv`, `kiem_tra/chay_chrome.sh flow_bang nv phone`.
  Mong đợi: cả 5 lượt ĐẠT, không có dòng lỗi.

- [ ] **Step 5: Commit**

  ```bash
  git add -- kiem_tra/trinh_duyet/flow_sap_den.js kiem_tra/trinh_duyet/danh_sach.txt docs/js/pages/bang.js docs/css/app.css
  git commit -m "Bảng box: thêm Danh sách khách sắp đến (nút chuyển Bảng giờ | Danh sách)" -- <các tệp trên>
  ```

### Task 2: Thử cả bộ, xem ảnh, đưa lên web

**Files:**
- Modify: `docs/version.json` (số bản: `2026.12.18.10` nếu còn ngày 18/12; sang 19/12 thì `2026.12.19.1`)
- Modify: `tai_lieu/BAN_GIAO.md` (thêm đoạn đợt 1: đã làm gì, bài thử, số bản)

**Interfaces:**
- Consumes: các tệp đã commit ở Task 1.
- Produces: bản web mới, để đợt 2 làm tiếp trên đó.

- [ ] **Step 1: Chạy cả bộ**

  Chạy: `kiem_tra/chay_het.sh`.
  Mong đợi: 56/56 bài giao diện (53 cũ + 3 mới) và 13/13 nhóm jsc ĐẠT.

- [ ] **Step 2: Chụp ảnh và xem bằng mắt**

  Chụp Danh sách ở 1280px và 390px (cùng dữ liệu bài thử, lúc 14:52), lưu vào thư mục nháp.
  Mong đợi:
  - dòng đậm và dòng "trễ" nhìn rõ;
  - nút không bị cắt;
  - không tràn ngang.

- [ ] **Step 3: Tăng số bản, ghi bàn giao, soát tên thật và khoá, commit, đẩy lên `main`**

  - `git pull --ff-only`, rồi tăng `docs/version.json`.
  - Soát `git diff --stat origin/main`: chỉ có các tệp của đợt này.
  - Soát tên thật và khoá trong các tệp sửa.
  - Commit rồi `git push`.

- [ ] **Step 4: Kiểm tra web thật**

  Chờ khoảng 1–2 phút, rồi tải `https://tiendo286-lab.github.io/LELA-BOX/version.json` và `docs/js/pages/bang.js` trên web.
  Mong đợi:
  - số bản mới;
  - mã trên web có `bb-view` / `drawList`.

  Báo anh Tiến bằng lời thường: đã thêm gì, ở đâu, đã thử gì.
