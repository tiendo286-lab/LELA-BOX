# Trang khách tự đặt (`#/dat`) — giao diện mới

Trạng thái: **ĐÃ CHỐT 18/12** (anh Tiến: "dùng menu này luôn, chốt") — đã làm: web `docs/js/pages/dat.js` + `docs/css/dat.css`, máy chủ tệp 06.

## Ý anh Tiến đã nói (18/12/2026)

1. Khách vào trang thấy **phần giới thiệu** và **ô nhập số điện thoại trước** (trước phần chọn ngày / giờ / box).
3. Nhập SĐT trước để **xem lượt đặt đang có**: số đó đang có lượt đặt chưa đến thì web hiện lượt đó (giờ, box) thay vì cho đặt mới.
   - Khách được **xem + tự huỷ + tự đổi giờ** (đổi ngày, giờ, box) ngay trên trang. Anh đã nghe rủi ro "ai biết số của khách cũng huỷ / đổi được" và vẫn chọn.
   - Hiện **tên che bớt** (vd "M*** A**").
4. **Bỏ câu** "Nhóm trên 3 người, nhắn Lela Box qua TikTok để giữ nhiều box".
6. (18/12) Anh gửi logo + ảnh quán + menu, bảo "thiết kế lại giao diện cho thật đẹp" → **dùng lại ảnh quán** (thay cho ý "không cần ảnh" lúc trước). Hotline lấy từ menu: **0366 928 097**. Em tự thêm (chưa hỏi): địa chỉ "Tầng 3 · 32 Lô 11 Lê Hồng Phong, Hải An, Hải Phòng" + "Mở cửa 8:00 – 23:00" (lấy từ menu). Màu theo logo: xanh `#113f1d`, kem `#f8f0dc`. Ảnh đã thu nhỏ để ở `tai_lieu/anh_trang_dat/` (chưa đưa lên git).
7. (18/12) Anh đưa **link Google Maps** (`https://share.google/DwqoohXGdbFOdcy2W`) — đã gắn vào nút "Chỉ đường" (web 2026.12.18.3). Đã vẽ nút "Chỉ đường (Google Maps)" dưới địa chỉ ở màn ① (chưa gắn link).
8. (18/12) **Đưa menu tham khảo vào trang**: màn ① có mục "Menu" (ảnh menu anh gửi, bấm xem lớn) — trên menu có giá, anh tự yêu cầu nên đây là ngoại lệ của ý "bỏ giá". Ảnh menu đang ghi "chạy thử đến hết 08/11" — hỏi anh có bản mới không.
5. Đầu trang **chỉ còn "LELA WORKING BOX COFFEE"** (thay tên "Lela Box", bỏ dòng "Đặt box trước, miễn phí 3 giờ đầu khi gọi đồ"); vẫn giữ chữ nhỏ "Hải Phòng" ở trên.
2. Phần giới thiệu gồm: **hotline quán**. (Lúc đầu có ảnh quán, giá, TikTok — anh bảo **bỏ giá**, **bỏ link TikTok**, **không cần ảnh quán**.)

## Ghi chú của em (chưa hỏi anh)

- Cài đặt máy chủ đã có sẵn ô hotline (`shop_phone`) và link TikTok (`tiktok_url`) nhưng 18/12 cả hai đang **trống**.
- Ảnh quán và bảng giá hiện chưa có chỗ lưu trên web.

## Mẫu đã vẽ (18/12)

Bản vẽ Lela Box, hàng "Trang khách tự đặt · giao diện mới": 7 màn `DatMoi1`–`DatMoi7` (① vào trang · ② đặt mới · ③ lượt đang có · ④ đổi · ⑤ hỏi lại khi huỷ · ⑥ đã đổi · ⑦ đã huỷ). Ô Cloudflare chỉ tích 1 lần ở màn ①.

## Giữ nguyên từ bản đang chạy

- Ô "Tôi không phải máy" (Cloudflare Turnstile, bật 18/12) — máy chủ kiểm ở `app_pub_book`.
- Luật đặt ở máy chủ (tệp 03–05): đặt trước ≥ 30 phút, tối đa 7 ngày, bước 15 phút, 1 SĐT 1 phiếu chưa đến, tạm dừng 30 phút khi dồn 10 phiếu / 10 phút.

## Em đã tự quyết khi làm (theo bản vẽ anh đã chốt)

- Ô "Tôi không phải máy" chỉ tích 1 lần ở bước nhập số; máy chủ cấp vé 60 phút gắn với đúng số đó để đặt / đổi / huỷ (mã Cloudflare chỉ dùng được 1 lần). Người lạ không dò số hàng loạt được vì mỗi số mới phải tích ô.
- Tự đổi / huỷ được tới trước giờ đến 30 phút (đúng chữ trên bản vẽ); giờ mới theo luật đặt mới (trước ≥ 30 phút, trong 7 ngày, bước 15 phút).
- Lượt nhân viên ghi giữ nhiều box: khách xem được, muốn đổi / huỷ thì gọi hotline (tránh tách nhóm sai).
- Quán tắt đặt online: trang không hiện ô số, chỉ hiện hotline; máy chủ vẫn cho tự huỷ, không cho tự đổi.
- Nhật ký quầy ghi "Khách tự đổi qua link" (giờ / box cũ → mới) và "Khách tự huỷ qua link".
- Đặt xong có nút "Xem, đổi hoặc huỷ lượt này"; bỏ nút "Đặt thêm cho người khác" (đặt cho số khác thì bấm "Đổi" số ở thanh trên).
- Có số đã nhập rồi quay lại màn đầu (vẫn còn vé) thì không phải tích ô lại.

## Còn hỏi (cũ, đã làm theo đề xuất)

- (Em đề xuất, chưa hỏi) Bắt tích ô "Tôi không phải máy" cả khi tra số / huỷ / đổi, để máy không dò số hàng loạt; nhật ký ghi "khách tự huỷ / tự đổi qua link" để quầy thấy.
- (Em đề xuất, chưa hỏi) Luật đổi giờ giống đặt mới: trước ≥ 30 phút, trong 7 ngày, bước 15 phút; quá giờ hẹn thì không tự đổi / huỷ được nữa.
