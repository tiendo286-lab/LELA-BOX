# Bàn giao — web quản lý box Lela

Cập nhật: 19/12/2026 — **trang quản lý: Danh sách khách sắp đến trên Bảng box (đợt 1/3 của 4 việc anh chốt 18/12) lên web 2026.12.19.1; bản 2026.12.19.2 sửa bấm đúp nút Khách vào ở Danh sách;** đợt 2 (trang Khách có danh sách + nhắc gọi khách từng không đến) và đợt 3 (ngày nghỉ, giờ riêng) chưa làm. 18/12/2026 — **trang khách `#/dat` giao diện mới (nhập số trước, tự đổi / tự huỷ) đã lên web 2026.12.18.2 + tệp 06;** tối 18/12 mất mạng lúc mở trang thì báo dễ hiểu + tự tải lại (web 2026.12.18.5), mất mạng không còn làm bị thoát đăng nhập (web 2026.12.18.6), trang khách mất mạng lúc mở / ô "Tôi không phải máy" tải hỏng thì tự mở lại (web 2026.12.18.7); 23:21 đã xoá mọi lượt đặt + lượt ngồi thử, 23:24 xoá cả 26 khách thử — máy chủ sạch, chỉ còn box + cài đặt + tài khoản (bản sao ở `sao_luu`). (03/12: đặt chỗ + bảng box theo giờ.)

## Tình trạng (03/12/2026)

- Máy chủ cũ `twavnihbqzggvqrftfzj` đã XOÁ (03/12). **Máy chủ mới: Supabase `wpbqnldltmuoondncaac` (LELA BOX, Singapore, cùng tổ chức trả phí với Milano).** Đã chạy thử tự hoàn tác 01+02+03+kiem_tra_03 trên máy chủ thật (22/22 đạt) rồi chạy thật 01 → 02 → 03; `kiem_tra_01` / `02` tự hoàn tác đúng như mong. Việc mỗi phút `lela-tick` (pg_cron) đang chạy. Đã tắt đăng ký tài khoản tự do.
- **Thứ tự tệp: 01 → 02 → 03.** Chạy lại 02 sau 03 sẽ thu quyền anon của `app_pub_*` → phải chạy lại 03. Tệp SQL mới từ nay là `07_...sql` (01–06 đã chạy, không sửa).
- Mật khẩu CSDL, khoá service, tài khoản: chỉ lưu trên Mac của anh (`~/.lela_db_pass`, `~/.lela_service`, `~/.lela_tai_khoan`), KHÔNG đưa lên GitHub.
- Đang bật: Bảng box theo giờ, Khách, Báo cáo (không phần tiền), Cài đặt, trang khách `#/dat`. **Đang ẩn tính tiền / gọi món / hoá đơn / kho** (`docs/js/features.js`, bật lại bằng `?ban=1` khi thử).
- Ô "Tôi không phải máy" (Cloudflare Turnstile): **ĐÃ BẬT 18/12** (xem dòng 18/12 bên dưới).
- Thiết kế: `tai_lieu/superpowers/specs/2026-12-03-dat-cho-bang-gio-design.md`; kế hoạch: `tai_lieu/superpowers/plans/2026-12-03-dat-cho-bang-gio.md`.
- Anh chốt 03/12: phiếu nhân viên ghi cũng giữ tối đa 3 giờ; tạm dừng đặt online 30 phút khi dồn 10 phiếu / 10 phút.
- Lỗi nhỏ để sau: SĐT "+84 0…" đọc sai; link TikTok / hotline chưa kiểm dạng; nhắc "không chuyển được" luôn ghi "box còn khách"; tạm ngừng box còn lượt đặt xa chưa cảnh báo.
- 10/12/2026 (web 2026.12.10.1): màn đăng nhập có nút **Quên mật khẩu?** — gửi thư (`/auth/v1/recover`, quay về `location.origin + pathname`), đường dẫn trong thư mở màn Đặt mật khẩu mới (`takeRecovery` trong `app.js`, `PUT /auth/v1/user`). Cần ở Supabase › Authentication › URL Configuration: Site URL = `https://tiendo286-lab.github.io/LELA-BOX/` (chưa xác nhận anh đã đặt). Bài thử `flow_quen_mk` (máy chủ giả bằng fetch, `store=supabase`).
- 18/12/2026 (web 2026.12.18.1): đã điền Site Key Turnstile vào `config.js` (chỉ bật khi `store = supabase`; bản chạy thử trên máy không có ô). Widget Cloudflare tên "Lela Box", hostname `tiendo286-lab.github.io`. Secret Key anh Tiến tự dán vào `app_secrets` (k = 'turnstile'); sau tệp 05, anh đặt thử thật ĐẠT (18/12, ô tự tích "Thành công!" ở chế độ Managed → Đặt box thành công). Tắt khẩn: `delete from app_secrets where k = 'turnstile';`. Mã `~/.milano_sbp` (lưu 17/12) KHÔNG vào được dự án Lela (Management API báo thiếu quyền).
- 18/12/2026 — **tệp 05** (`05_sua_o_xac_minh.sql`): hàm `app__captcha_ok` ở tệp 03 dùng mẫu lọc `{1,2048}` — Postgres chỉ cho lặp tối đa 255 → hàm luôn lỗi → có secret là từ chối mọi khách (bắt được khi anh Tiến thử thật; bài thử cũ chỉ thử chiều từ chối nên không lộ). Sửa: `length()` + mẫu chỉ kiểm ký tự. Bài thử `kiem_tra_05.sql` dùng mã thử công khai của Cloudflare (`1x000…AA` + `XXXX.DUMMY.TOKEN.XXXX`), thử cả chiều ĐƯỢC. CSDL thử trên máy: `~/milano-pg/pgv/bin/python kiem_tra/csdl_cuc_bo.py`. Anh Tiến tự dán SQL ở trang Supabase (AI không có quyền ghi máy chủ Lela) — tệp SQL mới từ nay là `06_...`.
- 18/12/2026 — **trang khách `#/dat` giao diện mới** (anh Tiến chốt bản vẽ 7 màn, thiết kế `tai_lieu/superpowers/specs/2026-12-18-trang-dat-giao-dien-moi.md`): vào trang thấy ảnh quán, logo, địa chỉ, ô số điện thoại, hotline 0366 928 097, menu (bấm xem lớn), ảnh không gian; nhập số → số mới thì đặt mới, số đã có lượt thì xem (tên che "M*** A**"), tự đổi ngày / giờ / box, tự huỷ tới trước giờ đến 30 phút. Máy chủ **tệp 06** (`06_khach_xem_doi_huy.sql`): bảng `pub_tickets` (vé 60 phút gắn với số, cấp khi tích ô Cloudflare ở bước tra số — mã Cloudflare chỉ dùng 1 lần), `app_pub_lookup` / `app_pub_change` / `app_pub_cancel`, `app_pub_book` nhận vé hoặc mã Cloudflare (trang cũ vẫn đặt được), nhật ký quầy ghi "Khách tự đổi / tự huỷ qua link", lượt giữ nhiều box phải gọi quán, điền `shop_phone` nếu trống. Bài thử `kiem_tra_06.sql` (19 mục), `flow_dat_co` (đổi + huỷ). Ảnh trang ở `docs/img/dat/` (logo PNG đã bỏ phần màu nhúng — để nguyên thì Chrome vẽ nền logo lệch màu với nền xanh). Link Google Maps: anh gửi 18/12 (`https://share.google/DwqoohXGdbFOdcy2W`, mở trang LELA WORKING BOX COFFEE trên Google) → `MAP_URL` trong `docs/js/pages/dat.js`, nút "Chỉ đường" lên web 2026.12.18.3. Ảnh ô chọn box: anh Tiến báo ảnh dọc bị cắt thành dải mỏng không nhìn rõ → dùng ảnh ngang cắt riêng phần trong box (`docs/img/dat/kind_cua_so.jpg`, `kind_thuong.jpg`), cao 112 — web 2026.12.18.4 (bài học: ô ảnh thấp thì phải có ảnh ngang cắt sẵn, đừng cắt ảnh dọc bằng CSS). Tệp 06 **ĐÃ CHẠY THẬT 18/12** (anh Tiến dán: lần 1 tự hoàn tác 19/19 đạt ngay trên máy chủ thật → lần 2 Success); kiểm lại bằng khoá anon: `shopPhone` = 0366 928 097, tra số không tích ô bị từ chối, vé giả bị từ chối, `app__pub_booking` trả 401. Web lên bản **2026.12.18.2** sau khi chạy tệp 06 (web mới gọi `app_pub_lookup`).
- 18/12/2026 21:48 — **mất mạng một nhịp lúc mở trang**: anh Tiến báo trang quản lý hiện "Không mở được trang: Failed to fetch dynamically imported module: …/js/pages/bang.js". Đã dò: 33 tệp js trên web thật đều tải được và giống kho, Chrome sạch mở được cả 4 trang, không có lần dựng web hay sự cố GitHub lúc đó → trình duyệt mất mạng đúng lúc tải tệp trang (chặn 1 tệp là ra y chữ đó). **Safari (WebKit) nhớ lần tải hỏng tới khi tải lại cả trang** (Chrome thì tự tải lại). Sửa — web 2026.12.18.5: `docs/index.html` có đoạn `window.lelaMatMang` (báo "Mạng chập chờn nên chưa mở được trang" + nút Tải lại trang; mạng thông lại — tải được `version.json` — thì tự tải lại cả trang; tự tải lại mà vẫn hỏng thì chờ 1 phút mới tự thử lại; bắt cả khi chính `js/app.js` hoặc tệp nó cần tải hỏng — trước đứng mãi "Đang tải…"); `app.js` gọi nó khi gặp lỗi mạng ở 4 chỗ (khởi động, lấy cài đặt, mở trang quản lý, trang khách `#/dat`). Lỗi không do mạng vẫn hiện như cũ. Bài thử: `flow_mang` (Bảng box + trang khách, 3 chặng qua lần tự tải lại, ghi chặng vào sessionStorage), `flow_mang_vao` (`store/supabase.js` hoặc `ui.js` hỏng lúc mở web); máy chủ thử `kiem_tra/may_chu.py` giả mất mạng (`POST /__hong` thân "tệp số_lần", `index.html?hong=tệp`, `GET /__dem?p=tệp`). Thử thêm bằng WebKit (lõi Safari): đạt cả 3 trường hợp.
- 18/12/2026 — **đăng nhập khi mất mạng — web 2026.12.18.6** (anh Tiến bảo "sửa luôn 2 chỗ đăng nhập"): trước, mất mạng lúc mở web khi đang đăng nhập thì `me()` nuốt lỗi → hiện màn đăng nhập như bị thoát; mất mạng đúng lúc làm mới phiên thì `token()` xoá phiên → phải gõ lại mật khẩu. Nay mọi lần gọi máy chủ trong `docs/js/store/supabase.js` đi qua `net()`: mất mạng → lỗi mã `MANG` chữ "Mạng chập chờn, chưa gửi được — kiểm tra mạng rồi thử lại" (trước: "Failed to fetch" — cả ở nút Đăng nhập, Gửi thư quên mật khẩu, khách bấm Đặt). `me()` gặp MANG thì báo lên (app.js `isNetErr` nhận mã MANG → khung mất mạng + tự tải lại) thay vì trả null. `token()` chỉ xoá phiên khi máy chủ TRẢ LỜI từ chối (4xx trừ 429); mất mạng → giữ phiên, báo MANG; máy chủ 5xx / 429 → giữ phiên, báo "Máy chủ đang bận…". Bài thử: `supabase_test.mjs` (+5 mục), `flow_mang_dn` (máy chủ giả `kiem_tra/trinh_duyet/gia_sb.js`, `?gia_sb=me | lam_moi`, `chen_test.py` chèn trước app.js, chỉ chạy khi có `gia_sb`), `flow_quen_mk` thêm phần mất mạng khi bấm Đăng nhập / Gửi thư.
- 18/12/2026 — **trang khách gặp mạng chập chờn — web 2026.12.18.7** (dò thêm sau bản .6, cùng gốc "mất mạng một nhịp thì kẹt, không có đường ra"): (1) mất mạng đúng lúc trang khách hỏi thông tin quán (`app_pub_info`) → trước hiện khung riêng "Chưa mở được trang đặt box" không nút, không tự mở lại; nay `dat.js` trả lỗi `MANG` cho `app.js` → khung "Mạng chập chờn" chung + tự tải lại khi mạng thông. (2) Máy chủ lỗi (vd 503) lúc đó → khung cũ có thêm nút "Tải lại trang". (3) **Ô "Tôi không phải máy" (tệp `api.js` của Cloudflare) tải hỏng, hoặc tải "được" mà không có ô (wifi bắt đăng nhập trả trang khác) → trước ô trống mãi, nút Tiếp tục không bấm được, không báo gì**; nay báo ngay trong ô "Mạng chập chờn nên chưa hiện được ô xác nhận. Lela đang thử lại…" và 4 giây sau tự tải lại (`loadTs` trong `dat.js`; vẽ ô lúc tải xong vào đúng khung đang hiện, không vẽ trùng nhờ `tsId`). Đã kiểm: `api.js` thật của Cloudflare có sẵn `window.turnstile` ngay lúc tải xong (Chrome + WebKit 3/3) nên "tải xong mà không có ô" coi là hỏng là an toàn. Bài thử `flow_mang_khach` (`?gia_sb=khach | khach_loi | ts | ts_rong`); `gia_sb.js` nay thay ô Cloudflare bằng ô giả `kiem_tra/trinh_duyet/ts_gia.js` (bài thử không tải gì từ Cloudflare).
- 18/12/2026 23:21 — **anh Tiến bảo "xoá toàn bộ lịch sử", chọn "Mọi lượt đặt + lượt ngồi"** (giữ danh sách khách, box, cài đặt, tài khoản): đã xoá trên máy chủ thật 20 lượt đặt (`bookings`), 27 lượt (`visits`: 20 không đến, 6 "đang ngồi" thử chưa bấm Về, 1 đã về), 55 dòng nhật ký (`visit_log`); không có lượt nào đặt cho hôm nay / ngày tới. Còn 26 khách (có cả khách thử "Thử …"), 12 box, cài đặt. Chạy thử tự hoàn tác trước (anh xem số rồi "ok xoá đi"). **Bản sao** ở schema `sao_luu` (web không đọc được): `bookings_20261218`, `visits_20261218`, `visit_log_20261218` (20 + 27 + 55 dòng). Lấy lại (đúng thứ tự): `insert into public.bookings select * from sao_luu.bookings_20261218; insert into public.visits select * from sao_luu.visits_20261218; insert into public.visit_log select * from sao_luu.visit_log_20261218;` — chắc không cần nữa thì `drop schema sao_luu cascade;`. Lệnh xoá dừng nếu có hoá đơn (`orders`) gắn với lượt (đụng tiền) — lúc chạy là 0.
- 18/12/2026 23:24 — anh Tiến "xoá luôn khách thử đi", chọn **xoá cả 26 khách**: 24 khách "Thử …" (SĐT 09000001xx, tạo 08/12) + 2 khách anh Tiến tạo khi thử đặt trên trang khách đêm 18/12 (00:12, 00:26). Danh sách khách nay TRỐNG. Bản sao `sao_luu.customers_20261218` (26 dòng). Lấy lại cả khách lẫn lượt thì chạy khách TRƯỚC: `insert into public.customers select * from sao_luu.customers_20261218;` rồi mới tới 3 lệnh lượt đặt / lượt / nhật ký ở dòng trên.
- 18/12/2026 — **câu Lưu ý trang khách — web 2026.12.18.8** (anh Tiến gửi ảnh câu cuối trang đầu "Giữ box 3 giờ từ giờ đến. Đến muộn quá 15 phút box sẽ tự nhả cho khách khác." + câu mới): bỏ câu đó ở cuối trang đầu; khung "Lưu ý" ở màn Đặt box thành công / Đã đổi lượt (`NOTE` trong `dat.js`) nay là câu anh viết: "Chúng mình không thu tiền cọc nên xin phép giữ box trong vòng 15 phút kể từ giờ bạn đặt. Nếu có sự thay đổi về thời gian, vui lòng báo trước cho chúng mình qua số hotline hoặc sửa booking tại link đặt box này." (em sửa nhẹ: "15p" → "15 phút", "lúc mình đặt" → "giờ bạn đặt" cho khỏi hiểu nhầm là 15 phút sau lúc bấm đặt — chưa xác nhận với anh). Bản **2026.12.18.9** (anh "bỏ luôn 2 dòng ở màn chọn giờ"): bỏ dòng "Giữ box 3 giờ từ giờ đến · quán đóng cửa …" (chung cho màn đặt mới + màn đổi lượt) và dòng cuối màn đặt mới "Đến muộn quá 15 phút box sẽ tự nhả cho khách khác."; màn đổi lượt vẫn giữ "Đổi xong, box cũ sẽ nhả cho khách khác.".
- **AI vào được CSDL Lela trực tiếp** (18/12): qua pooler `aws-1-ap-southeast-1.pooler.supabase.com:5432`, user `postgres.<mã dự án trong ~/.lela_project>`, mật khẩu `~/.lela_db_pass`, Python `~/milano-pg/pgv/bin/python` (có psycopg2); máy chủ trực tiếp `db.<mã>.supabase.co` chỉ có IPv6, Mac không vào được. Từ nay khỏi nhờ anh dán SQL — nhưng chạy thật vẫn phải chạy thử tự hoàn tác trước và chờ anh "ok"; luôn rollback ở bản chạy thử.
- 19/12/2026 — **trang quản lý: 4 việc anh Tiến chốt 18/12** (thiết kế `tai_lieu/superpowers/specs/2026-12-18-quan-ly-them-design.md`, làm 3 đợt): (1) danh sách khách sắp đến; (2) trang Khách có sẵn danh sách; (3) khách đã không đến **từ 1 lần** thì mọi lần đặt sau nhắc nhân viên gọi xác nhận **trước giờ hẹn 2 tiếng** (không khoá box, không chặn đặt); (4) ngày nghỉ / giờ riêng. Anh KHÔNG chọn: chuông khi khách tự đặt / đổi / huỷ, giới hạn số box đặt qua link, chặn khách hay vắng. **Đợt 1 — web 2026.12.19.1:** trang Bảng box có nút chuyển "Bảng giờ | Danh sách (N)" (máy nhớ `localStorage['lelabox.bangView']`). Danh sách = lượt `dat` của ngày đang xem, xếp theo giờ rồi thứ tự box. Mỗi dòng có giờ, tên, SĐT bấm gọi, box, số người, kênh, ghi chú phiếu. Hôm nay có nút Khách vào / Không đến; Không đến hỏi lại bằng khung, vì vòng tự cập nhật 30 giây dừng khi có khung (em tự quyết thêm bước hỏi lại). Lượt trong 1 giờ tới in đậm + viền trái; quá giờ hẹn ghi "trễ N phút". Kế hoạch: `tai_lieu/superpowers/plans/2026-12-18-dot1-danh-sach-sap-den.md`. Bài thử `flow_sap_den` (nv, nv 390px, chu). **Web 2026.12.19.2** (người duyệt cuối đợt 1 tìm thấy): bấm đúp nút "Khách vào" ở Danh sách khi máy chủ chậm làm gửi 2 lần → báo đỏ "Lượt này không ở trạng thái Đã đặt" dù khách đã vào; nay bấm là khoá nút ngay (bài thử giả máy chủ chậm 400ms + bấm đúp). **Chưa làm:** đợt 2 (tệp 07: `noShows` trong `app_snapshot`, `app_visit_called`, `app_customers_lists`) và đợt 3 (tệp 08: bảng `special_days`, giờ mở / đóng theo ngày). Bài học: chạy thử bằng vòng lặp `for a in "nv -" …; do chay_chrome.sh flow $a` trong zsh KHÔNG tách chữ → vai thành "nv -", không đăng nhập, bài thử báo lỗi lạ (`needMe`) → gọi từng lệnh riêng.
- Bài thử: `kiem_tra/chay_het.sh` (56 bài giao diện, cột 4–6 của `danh_sach.txt` = giờ / trang / thêm vào địa chỉ như `ban=1`); SQL cục bộ: `kiem_tra/csdl_cuc_bo.py` (pgserver).

## Lịch sử cũ (19–20/11)

## Tình trạng

- **Bản chạy thử trên máy đã có đủ: quản lý box + gọi món / thanh toán + hoá đơn (in lại, huỷ, huỷ & thu lại) + kho + báo cáo tiền.** Dữ liệu nằm trong trình duyệt, chưa có máy chủ thật, chưa đưa lên mạng.
- Nhánh: `dat-box` (quản lý box) → `tinh-tien` (tính tiền + kho, làm tiếp từ `dat-box`). Kho Git riêng ở `~/Lela Box`, chưa có bản trên GitHub. Chưa gộp vào `main` — chờ anh Tiến duyệt.
- Anh Tiến chốt (19/11): **web riêng**, không gộp vào web Milano; **thay hẳn KiotViet** ở Lela Box (LLB vẫn chốt ca bên Milano như cũ).
- **Máy chủ thật đã có (20/11/2026):** Supabase dự án `twavnihbqzggvqrftfzj` (tên LELA BOX, Singapore). Đã chạy thử `kiem_tra_01` (13/13 mục đúng) + `kiem_tra_02` (30/30 mục đúng) rồi chạy thật `01_khoi_tao.sql` + `02_tinh_tien_kho.sql`. Kiểm: 16 bảng đều bật RLS, 49 hàm `app_*`, khoá anon không đọc được bảng / không gọi được hàm. `docs/js/config.js` đã có địa chỉ + khoá anon; web trên `*.github.io` tự dùng máy chủ thật, mở trên máy vẫn là bản chạy thử (ép bằng `?store=`). Tệp SQL mới từ nay là `03_...sql` (01/02 đã chạy, không sửa).
- Kho GitHub: https://github.com/tiendo286-lab/LELA-BOX (công khai), nhánh `main` = bản đầy đủ.
- Tài khoản Chủ đầu tiên đã tạo (20/11, email của anh Tiến, vai trò `chu`) — đã thử đăng nhập + gọi hàm thành công. Nhân viên / Quản lý khác: tạo ở Supabase › Authentication › Users rồi Chủ thêm email trong web (Cài đặt › Nhân viên). Còn chờ: anh Tiến bật GitHub Pages (Settings › Pages › main /docs).

## Đã kiểm

- Hàm thuần: `kiem_tra/chay_jsc.sh` — giờ, đồng hồ, quy tắc, bảng box / nhắc việc, lưu chạy thử, báo cáo, **tiền** (`money_test`), **kho + đọc file menu** (`stock_test`), **mẫu in** (`print_test`), **bán hàng** (`ban_test`), bản máy chủ. Tất cả đạt.
- Duyệt cuối (người duyệt mới, 19/11): sửa 1 lỗi nghiêm trọng (chưa có chỗ in lại / huỷ hoá đơn) + 4 lỗi quan trọng (huỷ xong không thu lại được; voucher khi trả chung; bấm nhanh mất số lượng; in lại sai giá ngồi thêm).
- Giao diện: `kiem_tra/chay_het.sh` — 25 bài trên Chrome ẩn (Nhân viên / Quản lý / Chủ, máy tính / khung điện thoại 390px), gồm `flow_ban_hang`, `flow_cai_dat_ban`, `flow_kho`, `flow_hoa_don`. (Thỉnh thoảng một bài báo "quá 60 giây" do máy bận — chạy lại bài đó.) Tất cả đạt, không tràn ngang, không có chữ lạ.
- SQL: `kiem_tra/soat_sql.py supabase/*.sql` (cần pglast) — đạt cú pháp.

## Quyết định anh Tiến đã chốt

- Quản lý box: xem mục 5 của `tai_lieu/superpowers/specs/2026-11-19-dat-box-design.md`.
- Tính tiền + kho: xem mục 5 và 8 của `tai_lieu/superpowers/specs/2026-11-19-tinh-tien-kho-design.md`. Chính:
  - Gọi món ở máy tính quầy; trả tiền lúc về (mỗi lượt box một phiếu); tiền mặt / chuyển khoản / chia / tách bill.
  - Giờ ngồi thêm: một giá mỗi giờ mỗi box (Chủ cài, mẫu 20.000đ), tự cộng vào hoá đơn.
  - Combo giá cố định, khách tự chọn món trong combo. Khuyến mãi theo giờ / ngày, voucher, giảm tay. **Chỉ 1 khuyến mãi mỗi hoá đơn** (lấy cái lợi hơn cho khách).
  - Giảm tay / huỷ món đã gửi / huỷ hoá đơn đã thu: chỉ Quản lý / Chủ (nhân viên cần PIN).
  - Bắt buộc gọi món tối thiểu (web nhắc, không chặn). 1 máy in cả hoá đơn + phiếu pha chế; in thẳng từ Chrome.
  - Kho: nhập số lượng, chỉ hàng bán nguyên tự trừ, kiểm kê ra chênh lệch. Không hoá đơn điện tử. Tích điểm, chốt ca: làm sau. Mất mạng: phát Wi-Fi điện thoại.
  - Chuyển đổi: chạy song song với KiotViet 1 tuần rồi mới bỏ.

## Lỗi nhỏ còn để lại (chưa sửa)

Phiên 2 (tính tiền + kho):
- Khung thanh toán ghi tên box cũ sau khi đổi box (hoá đơn in vẫn đúng box mới).
- Huỷ hoá đơn không trả lại lượt dùng của voucher.
- Ô kiểm kê gõ sai (vd "1O") bị bỏ qua, không báo.
- Bỏ chọn hết ngày của khuyến mãi = áp mọi ngày.
- Huỷ món đã gửi pha chế không in phiếu huỷ cho quầy.
- Phím Esc trong hộp PIN đóng luôn khung bên dưới.
- Máy chủ: giá ngồi thêm gửi rỗng → lỗi thô thay vì câu dễ hiểu; xem tiền (quote) có thể hiếm khi kẹt với lệnh thu cùng lúc (Postgres tự gỡ, một bên báo lỗi).
- Combo-only + voucher: báo "Đã áp mã" nhưng giảm 0đ.
- Nhập menu KiotViet chưa cho chọn cột bằng tay (chờ file mẫu).
- Hai quản lý đặt trùng PIN thì duyệt ghi tên người tạo trước.
- Lệch nhỏ bản thử / máy chủ: 2 hàng kho cùng gắn 1 món; mã voucher không tồn tại trên phiếu; hoà giữa 2 khuyến mãi tự động.

Phiên 1:

- Sửa phiếu nhóm đã có box vào rồi: có thể thêm box vượt quá 3 cho cả phiếu.
- Bản chạy thử cho khách vào box đang tạm ngừng (máy chủ thì chặn).
- Đăng xuất / đăng nhập nhiều lần trong bản chạy thử: nút chọn người bị gắn sự kiện lặp.
- Cài đặt › Nhân viên: dòng mới bấm Lưu 2 lần sẽ tạo trùng nhân viên.
- Sửa phiếu có ngày ngoài 7 ngày tới: ô ngày tự chọn hôm nay.
- Bấm nhắc việc của box tạm ngừng: chưa chặn.
- Hàm máy chủ nên đặt `search_path = public, pg_temp` để an toàn hơn.

## Việc còn mở

1. Anh Tiến bấm thử (Chủ / Quản lý / Nhân viên), góp ý.
2. **Gửi file Excel "Hàng hoá" xuất từ KiotViet** (để ngoài kho mã) để khớp tên cột khi nhập menu. Đọc file .xlsx dùng thư viện SheetJS tải từ mạng — chưa thử với file thật.
3. Khổ giấy máy in thật (xem tem máy in), giá ngồi thêm thật, giờ mở / đóng cửa thật.
4. Đưa lên dùng thật (các bước dưới) rồi chạy song song KiotViet 1 tuần.
5. Sau này: tích điểm khách thân; trang cho khách tự đặt box (link TikTok); gom tin nhắn TikTok / Facebook / Zalo (Pancake hoặc xin TikTok Business Messaging API).

## Đưa lên dùng thật (khi anh đồng ý)

1. **Tạo dự án Supabase mới** (supabase.com › New project, vùng Singapore). Ghi lại *Project URL* và *anon public key* — hai giá trị này được để trong web. **Không** dùng khoá `service_role`.
2. **Chạy SQL:**
   - Gửi `01_khoi_tao.sql` + `02_tinh_tien_kho.sql` + `kiem_tra_01.sql` (rồi một lần khác `01` + `02` + `kiem_tra_02.sql`) — xem dòng `REPORT>>`, đối chiếu từng mục "mong:". Có lỗi thì sửa bằng tệp mới `03_...sql`, không sửa 01/02 nếu đã chạy thật.
   - Đúng hết mới gửi riêng `01_khoi_tao.sql`, rồi `02_tinh_tien_kho.sql` để chạy thật.
   - **Lưu ý:** nếu sau này chạy lại `01` thì phải chạy lại `02` ngay sau (01 ghi đè vài hàm của 02 → mất cài đặt bán hàng, vai trò Quản lý bị từ chối).
3. **Tạo Chủ đầu tiên:** Authentication › Users › *Add user* (email + mật khẩu của Chủ), rồi chạy:
   `insert into staff (email, name, role) values ('<email chủ>', 'Chủ', 'chu');`
   Nhân viên / Quản lý khác: tạo tài khoản ở Authentication, rồi Chủ thêm email trong web (Cài đặt › Nhân viên). Chủ và Quản lý vào Cài đặt › **PIN của tôi** đặt PIN.
4. **Sửa `docs/js/config.js`:** `store: 'supabase'`, điền `supabaseUrl` và `anonKey`.
5. **Tạo kho GitHub mới** rồi đẩy lên. Bật GitHub Pages, chọn thư mục `docs/` trên nhánh `main`.
6. **Chuẩn bị bán:** Cài đặt › Menu › nhập file KiotViet; tạo combo (ô chọn món), khuyến mãi, voucher; giá ngồi thêm; khổ giấy; In thử. Kho › thêm hàng bán nguyên (gắn món) + nguyên liệu; làm một lần **Kiểm kê** để có tồn đầu.
7. **Máy quầy:** tạo biểu tượng Chrome in thẳng (README › Máy in bill).
8. Thử lại trên web thật: hai máy cùng đặt một giờ thì một máy bị chặn; hai máy cùng thu một phiếu thì một máy báo "Phiếu đã thu".
9. **Chạy song song KiotViet 1 tuần**, cuối mỗi ngày so tổng doanh thu. Đủ 1 tuần không lỗi → ngừng gia hạn KiotViet.

## Ghi chú cho phiên AI sau

- Kiểm tra trước khi đẩy: `kiem_tra/chay_het.sh` phải đạt hết. Bài giao diện mới thì thêm vào `kiem_tra/trinh_duyet/danh_sach.txt`. Vai trò thử: `chu`, `ql`, `nv` (`?role=`).
- Giờ giả lập: `?now=2026-11-19T14:32` (Thứ 5 — khuyến mãi mẫu "Giờ vàng 14–17h −20% Trà" đang chạy). Dữ liệu mẫu: Box 2 ngồi 2g10 (3 người, chưa gọi món), Box 3 ngồi 2g52, Box 6 ngồi 3g20, Box 7 đặt 14:00 đang trễ, Box 4 + 5 đặt 16:30. PIN thử: Chủ 1111, Quản lý 2222.
- Bài thử đặt `window.__lelaNoPrint = true` (không mở hộp in); nội dung in ghi vào `window.__lelaPrints`.
- Duyệt PIN trên máy chủ trả `{__error}` thay vì ném lỗi (để giữ bộ đếm sai PIN); `supabase.js` tự đổi thành lỗi.
- Chrome ẩn không cho cửa sổ hẹp dưới 500px → thử khung điện thoại qua iframe (`test/phone.html`, `kiem_tra/chup.sh`).
- `jsc` không có `URLSearchParams`. Hàm thuần dùng chung jsc + trình duyệt phải tránh nó.
- Lệnh shell có `rm`/`rsync --delete` lẫn trong heredoc dài đôi khi bị chặn an toàn → tách lệnh, sửa tệp bằng công cụ Edit.
- 18/12: bài thử lúc được lúc không, web đứng "Đang tải…" → thủ phạm là máy chủ thử: hàng chờ kết nối mặc định 5, trình duyệt mở cả chục kết nối một lúc (tải lại trang, khung điện thoại) thì kết nối thừa bị ngắt (`ERR_CONNECTION_RESET`), thiếu 1 tệp js. Đã nâng `request_queue_size = 128` trong `may_chu.py` (20/20 lượt đạt, trước ~1/10 kẹt). Gặp lại kiểu kẹt này: ghi sự kiện mạng bằng Playwright (`requestfailed`) trước khi nghi mã web.
- Playwright đã cài WebKit (lõi Safari) ngày 18/12: `~/Milano_tien_ich/venv_pw/bin/python` + `p.webkit.launch()` — dùng khi cần xem Safari / iPhone xử lý khác Chrome.
- 18/12 (thử web thật bản .7): ô Cloudflare Turnstile đặt khung ô trong vùng kín (shadow DOM đóng) → `#dat-ts iframe` / `querySelectorAll('iframe')` KHÔNG thấy dù ô đang hiện; dò ô mã trả lời nó gắn kèm `#dat-ts [id^="cf-chl-widget-"]`. Chrome chạy ngầm chụp ở `device_scale_factor=2` thì ô Cloudflare bị vẽ lệch, cắt chữ (bản cũ .6 cũng y vậy, WebKit và Chrome độ nét 1 thì đủ) — muốn xem ô thì chụp độ nét 1.
