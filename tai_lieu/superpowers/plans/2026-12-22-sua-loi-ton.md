# Sửa các lỗi nhỏ còn tồn (22/12/2026) — kế hoạch

> Anh Tiến 22/12: "Tổng hợp lại toàn bộ các vấn đề còn tồn đọng để nay xử lý" → chọn **Sửa cả hai đợt**; tầng / cửa sổ box đúng rồi; câu Lưu ý giữ như em sửa; bản sao dữ liệu thử `sao_luu` **xoá hẳn** (đã xoá 22/12, chạy thử trước).
> Nguồn danh sách: `tai_lieu/BAN_GIAO.md` › Lỗi nhỏ, sổ việc các đợt (`minor (deferred)`), soát lại mã 22/12. Máy chủ chưa có khách / lượt nào từ 18/12.

**Cách làm:** nhánh `sua-loi-ton` từ `origin/main`. Mỗi lỗi: bài thử hỏng trước → sửa → đạt. Đợt A chỉ giao diện: thử đạt (máy tính + 390px + `chay_het.sh`) là đưa lên (bản `2026.12.22.1`). Đợt B có tệp `09_sua_loi_ton.sql`: thử CSDL cục bộ, chạy thử tự hoàn tác trên máy thật, hỏi anh rồi mới chạy thật, sau đó đưa web (bản `2026.12.22.2`).

## Đợt A — chỉ giao diện

| # | Lỗi | Sửa | Bài thử |
|---|-----|-----|---------|
| A1 | Tạm ngừng box còn lượt đặt 7 ngày tới, Cài đặt không báo | Khung hỏi lại liệt kê lượt (ngày · giờ · tên), nói rõ web sẽ tự chuyển sang box trống trước giờ hẹn, hết box thì nhắc; Thôi = bật lại ô Đang dùng. Áp cả nút Lưu lẫn Tầng / Cửa sổ khi ô Đang dùng vừa bỏ tích | `flow_ton_a` |
| A2 | Nhắc "không chuyển được" luôn ghi "box còn khách" | Box tạm ngừng → "box đang tạm ngừng mà hết box trống để chuyển" | `board_test` |
| A3 | Bấm nhắc việc của box tạm ngừng | Đã có chặn (`sheetWalk`) — không sửa | — |
| A4 | Danh sách: ghi chú có link dài bị cắt trên điện thoại | `.up-main` co được + xuống dòng giữa chữ | `flow_sap_den` (390px) |
| A5 | Bấm Bảng giờ / Danh sách trước khi tải xong → lỗi ngầm; nhớ Danh sách thì thoáng thấy bảng giờ trống | `drawView` chờ có số liệu; khung ban đầu theo chế độ đã nhớ | `flow_ton_a` |
| A6 | Sửa phiếu ngày ngoài 7 ngày tới: ô ngày nhảy về hôm nay | Ngày của phiếu luôn có trong ô (như giờ ở đợt 3) | `flow_ton_a` |
| A7 | Trang Khách: gõ nhanh lúc mạng chậm hiện kết quả của chữ cũ | Chỉ nhận kết quả của lần tìm mới nhất | `flow_ton_a` |
| A8 | Thẻ dừng ở 30 không ghi 30+; "Chưa tải được danh sách" không có nút Thử lại | "30+" khi đủ 30; nút Thử lại | `flow_ton_a` |
| A9 | Bảng cao điểm tính cả ngày nghỉ vào trung bình | Ngày nghỉ không khách không vào mẫu số | `report_test` |
| A10 | Đặt hôm nay nghỉ khi đã có khách → mất công suất hôm đó | Ngày nghỉ mà có khách ngồi: tính như ngày mở theo giờ chung; "giờ mất do không đến" chỉ đếm khách bỏ hẹn (như ô Không đến) | `report_test` |
| A11 | Danh sách cần gọi: phiếu 2 box ghi 2 dòng | Gộp theo phiếu (cùng giờ + cùng số): một dòng ghi các box; tiêu đề đếm theo phiếu | `flow_ngay_nghi` |
| A12 | Nhân viên: dòng mới bấm Lưu 2 lần tạo trùng / lỗi thô | Khoá nút lúc lưu; lưu xong dòng mới nhận mã nhân viên | `flow_ton_a` |
| A13 | Hotline không kiểm dạng; ô Link TikTok không còn hiện ở đâu (trang khách mới 18/12); chữ "đặt qua tin nhắn" cũ | Kiểm hotline (8–11 số); bỏ ô Link TikTok (giữ giá trị cũ ở máy chủ); chữ "Hiện quán nhận đặt qua hotline" | `flow_ton_a` |
| A14 | Bản chạy thử lệch máy chủ: moveBeforeMin 0–60; khách vào box tạm ngừng; đăng xuất / vào lại nhiều lần gắn sự kiện lặp | Bản chạy thử kiểm như máy chủ; gắn sự kiện chọn người vào khung đăng nhập | `local_test`, `flow_ton_a` |

## Đợt B — tệp `09_sua_loi_ton.sql` + web

| # | Lỗi | Sửa | Bài thử |
|---|-----|-----|---------|
| B1 | "+84 0366…" đọc thành số sai | `app__norm_phone` + `normPhone`: bỏ 84, đã có 0 thì không thêm 0 | `rules_test`, `kiem_tra_09` |
| B2 | Sửa phiếu nhóm đã có box vào: thêm được quá 3 box | Máy chủ: box đã vào + box đặt ≤ 3; web: ô chọn box tính cả box đã vào | `kiem_tra_09`, `flow_ton_b` |
| B3 | Đã gọi xác nhận rồi đổi sang ngày khác vẫn tính đã gọi | Trigger: lượt đã gọi mà đổi ngày → ghi nhật ký "Đổi sang ngày khác, cần gọi lại"; `app_visit_called` cho gọi lại; web / bản chạy thử đọc cuộc gọi sau lần đổi ngày | `kiem_tra_09`, `board_test`, `local_test` |
| B4 | (cùng gốc A12) Email nhân viên trùng → lỗi thô của máy chủ | `app_staff_save` báo "Email này đã có trong danh sách nhân viên" | `kiem_tra_09` |
