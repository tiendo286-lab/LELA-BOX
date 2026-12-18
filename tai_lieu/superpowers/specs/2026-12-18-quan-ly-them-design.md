# Trang quản lý: danh sách khách sắp đến · trang Khách có sẵn danh sách · nhắc gọi khách từng không đến · ngày nghỉ, giờ riêng

18/12/2026 · anh Tiến chọn qua ô chọn trong phiên VS Code. Trạng thái: **anh đã chốt 18/12/2026** ("Chốt, làm đi"), làm theo 3 đợt.

## Vì sao

- Link cho khách tự đặt vừa mở (web 2026.12.18.2 → .9). Quán **không thu cọc**, nên khách không đến là mất box. Quầy cần thấy nhanh ai sắp đến, và gọi xác nhận trước với khách đã từng không đến.
- Tết, ngày lễ cần nghỉ hoặc mở giờ khác cho riêng một ngày. Hiện chỉ có một giờ mở / đóng chung cho mọi ngày.
- Lịch sử lượt đặt và khách thử đã xoá tối 18/12, nên mọi khách bắt đầu từ 0 lần không đến và trang Khách lúc đầu trống.

## Anh chọn làm

1. Danh sách khách sắp đến.
2. Trang Khách có sẵn danh sách.
3. Ghi nhận khách đặt mà không đến; **không khoá box**, chỉ nhắc nhân viên gọi điện xác nhận. Lời anh: "lưu lại lượt khách đặt k đến…, sẽ k khoá box mà nhắc nhân viên gọi điện lại xác nhận".
   - Mốc: khách **đã không đến từ 1 lần** là mọi lần đặt sau đều nhắc.
   - Lúc nhắc: **trước giờ hẹn 2 tiếng**; nếu khách đặt sát giờ hơn thì nhắc ngay.
4. Ngày nghỉ, giờ riêng.

## Không làm (anh không chọn)

- Chuông khi khách tự đặt / đổi / huỷ qua link.
- Giới hạn số box khách được đặt qua link (giữ box cho khách vãng lai).
- Chặn khách hay vắng tự đặt qua link.

## Anh sẽ thấy gì

### 1. Danh sách khách sắp đến (trang Bảng box)

- Đầu trang có nút chuyển "Bảng giờ | Danh sách". Máy nhớ lựa chọn lần trước.
- Danh sách gồm các lượt **đã đặt mà khách chưa đến** của ngày đang xem (mặc định hôm nay), xếp theo giờ hẹn.
- Mỗi dòng có:
  - giờ hẹn, tên khách;
  - số điện thoại, bấm là gọi;
  - box, số người;
  - "đặt qua link" hoặc "nhân viên ghi";
  - ghi chú phiếu, nếu có.
- Hôm nay mỗi dòng có thêm nút **Khách vào** và **Không đến**. Ngày khác chỉ xem và gọi, giống trên bảng.
- Bấm vào dòng thì mở đúng khung chi tiết như khi bấm thanh trên bảng.
- Lượt trong 1 giờ tới in đậm. Lượt đã quá giờ hẹn ghi "trễ … phút".
- Trên điện thoại 390px hiện một cột, không tràn ngang.

### 2. Trang Khách có sẵn danh sách

- Ô tìm vẫn giữ ở trên. Khi ô tìm trống thì hiện 3 thẻ:
  - **Khách mới**: khách có lần đầu trong 7 ngày gần nhất, mới nhất trước.
  - **Đến nhiều nhất**: xếp theo số lần đến.
  - **Từng không đến**: khách có từ 1 lần không đến, nhiều nhất trước.
- Mỗi khách hiện giống kết quả tìm hiện nay: tên, số điện thoại, số lần đến, số lần không đến, box hay ngồi. Bấm vào thì mở lịch sử, có nút Gọi và Đặt cho khách này.
- Thẻ chưa có ai thì ghi "Chưa có khách".

### 3. Nhắc gọi xác nhận khách từng không đến

- **Lần không đến** là lượt bị nhả vì khách không đến: nhân viên bấm Không đến, hoặc web tự nhả sau thời gian chờ. Khách tự huỷ qua link hay nhân viên huỷ phiếu thì **không tính**.
- Khách đã không đến từ 1 lần trở lên thì **mọi lượt đặt sau** (qua link hay nhân viên ghi) có dấu đỏ "Đã … lần không đến, gọi xác nhận". Dấu này hiện ở 3 chỗ:
  - dòng của khách trong Danh sách sắp đến;
  - khung chi tiết lượt đặt;
  - một chấm đỏ trên thanh ở Bảng giờ.
- Từ **2 tiếng trước giờ hẹn** (khách đặt sát giờ hơn thì ngay khi có lượt đặt):
  - dải nhắc việc hiện ví dụ "Box 5 · 16:00: khách … (09xx…) đã 1 lần không đến, gọi xác nhận";
  - chuông kêu một lần, giống các nhắc khác.
- Khung chi tiết lượt đặt có nút **Đã gọi xác nhận**. Bấm vào thì:
  - nhật ký của lượt đó ghi tên nhân viên và giờ gọi;
  - nhắc biến mất trên **mọi máy**;
  - dấu đỏ đổi thành "Đã gọi xác nhận lúc …".
- Khách báo không đến thì nhân viên huỷ phiếu như hiện nay, không tính là lần không đến.
- Gọi không được thì để nguyên; đến giờ, luật tự nhả chạy như cũ.
- Không khoá box, không chặn khách tự đặt, vẫn giữ box như thường.
- Nút "Đã xem" trên dải nhắc chỉ ẩn trên máy đó, như cũ.

### 4. Ngày nghỉ, giờ riêng

- Trang Cài đặt có thêm mục **Ngày nghỉ, giờ riêng** (Chủ và Quản lý, như các mục Cài đặt khác).
  - Mục này hiện các ngày từ hôm nay trở đi; ngày đã qua tự ẩn.
  - Nút **+ Thêm ngày**:
    - chọn ngày;
    - chọn "Nghỉ cả ngày" hoặc "Mở từ … đến …" (bước 30 phút, như giờ chung);
    - ghi chú cho khách, không bắt buộc (ví dụ "Nghỉ Tết").
  - Sửa và xoá được.
- Khi lưu một ngày **đã có lượt đặt** (ngày nghỉ, hoặc lượt nằm ngoài giờ riêng mới):
  - web hiện "Ngày này đang có … lượt đặt" kèm danh sách giờ, tên, số điện thoại bấm gọi, để quầy gọi báo khách;
  - web **không tự huỷ, không tự đổi** lượt nào.
- Trang khách đặt qua link:
  - ngày nghỉ hiện mờ, có chữ "Nghỉ" và ghi chú, không bấm được;
  - ngày giờ riêng chỉ cho chọn giờ trong khoảng mở, giữ box không quá giờ đóng riêng;
  - máy chủ cũng chặn: khách tự đặt hoặc tự đổi sang ngày nghỉ thì báo "Quán nghỉ ngày này".
- Bảng box ngày đó:
  - khung giờ theo giờ riêng;
  - ngày nghỉ có dòng chữ "Quán nghỉ ngày này" và ghi chú;
  - nhân viên **vẫn ghi phiếu và cho khách vào được**, ví dụ mở cho đoàn riêng; khi ghi phiếu vào ngày nghỉ thì có cảnh báo.
- Mọi luật đang dựa vào giờ đóng cửa sẽ dùng giờ của chính ngày đó:
  - giữ box tối đa tới giờ đóng;
  - nhắc "chưa bấm Khách về" sau giờ đóng;
  - tính giờ ngồi thêm;
  - báo cáo lấp box: ngày nghỉ không tính, ngày giờ riêng tính theo giờ riêng.

## Em tự quyết (anh xem lại)

- Danh sách sắp đến đặt ở trang Bảng box bằng nút chuyển, không thêm mục mới trên thanh menu.
- In đậm lượt trong 1 giờ tới.
- Trang Khách có 3 thẻ, mỗi thẻ tối đa 30 khách.
- Lần không đến chỉ tính lượt bị nhả vì khách không đến; huỷ thì không tính.
- Nút Đã gọi xác nhận: mọi nhân viên đã đăng nhập đều bấm được, giống nút Khách vào.
- Ngày nghỉ: nhân viên vẫn ghi phiếu được (có cảnh báo), còn khách qua link thì không.
- Ngày đã có lượt đặt mà đổi thành ngày nghỉ hoặc đổi giờ thì web không tự huỷ, chỉ liệt kê để gọi.

## Cách làm (phần cho người làm)

Chia 3 đợt. Mỗi đợt viết bài thử trước (thấy hỏng đúng lý do), sửa, chạy lại cả bộ bài thử (hiện 53 bài giao diện và 13 nhóm jsc), xem ảnh máy tính và 390px, rồi mới đưa lên web.

### Đợt 1: việc 1, chỉ giao diện

- Làm trong `pages/bang.js`, dùng `snap.visits` của ngày đang xem với `status === 'dat'`, cùng `snap.bookings` (kênh, ghi chú) và `snap.customers` (tên, số điện thoại).
- Bấm dòng thì gọi đúng hàm mở khung chi tiết đang dùng khi bấm thanh.
- Nhớ lựa chọn trong `localStorage`; hỏng thì nhớ trong phiên.
- Thử đạt thì đưa lên web luôn, vì chỉ đổi phần hiển thị.

### Đợt 2: việc 2 và 3, có tệp máy chủ `07_khach_vang_nhac_goi.sql`

- `app_snapshot`: thêm `noShows` cho mỗi khách, bằng số lượt `status = 'vang'` của khách đó tính trên mọi ngày.
- Hàm mới `app_visit_called(p_id uuid)`:
  - kiểm tra đăng nhập bằng `app__need()`;
  - chỉ nhận lượt `dat`, chưa ghi lần nào;
  - ghi `visit_log` với `by` là nhân viên và `action` là `Đã gọi xác nhận`, chi tiết là giờ hẹn và box;
  - trả về lượt đó.
- Hàm mới `app_customers_lists()` trả `{ moi, nhieu, vang }`. Mỗi phần tối đa 30 khách, cùng dạng phần tử với `app_customers_find` (thêm `createdAt`). Kiểm tra bằng `app__need()`.
- Nhắc việc (`board.js` `reminders`) thêm loại `goi_xn`:
  - điều kiện: `v.status === 'dat'`, `v.date === hôm nay`, `customer.noShows >= 1`, `now >= giờ hẹn − 120 phút`, và nhật ký chưa có `Đã gọi xác nhận`;
  - xếp ngay sau `tre` trong `ORDER`.
- Dấu đỏ và nút Đã gọi xác nhận nằm ở `bang.js` (khung chi tiết, dòng danh sách, chấm trên thanh qua `timeline.js`). Trang Khách nằm ở `pages/khach.js`.
- Cả kho thử `store/local.js` và `gia_sb.js` cũng làm tương tự, để bài thử chạy được.
- Bài thử máy chủ `supabase/kiem_tra_07.sql` chạy trên CSDL cục bộ (`kiem_tra/csdl_cuc_bo.py`).
- Chạy thật trên máy chủ:
  - chạy thử tự hoàn tác qua pooler, gửi anh kết quả;
  - anh ok mới chạy thật.

### Đợt 3: việc 4, có tệp máy chủ `08_ngay_nghi_gio_rieng.sql`

- Bảng mới `special_days`:
  - cột: `day date primary key`, `closed boolean`, `open time`, `close time`, `note text`, `updated_by`, `updated_at`;
  - bật RLS, thu hồi quyền `anon` / `authenticated`.
- `app__open_min(d date)` và `app__close_min(d date)`: lấy giờ riêng nếu có, không thì giờ chung.
- Đổi **mọi chỗ** gọi bản không có ngày sang bản có ngày, ở những chỗ đã biết ngày. Hiện có 15 chỗ trong các tệp 03, 04, 06, phải dò lại bằng `pg_get_functiondef` của bản đang chạy, gồm:
  - `app__clip_dur`, `app__check_booking`, `app__pick_box`, `app__tick`;
  - `app_pub_avail`, `app_pub_book`, `app_pub_change`;
  - `app_booking_create`, `app_booking_update`, `app_walk_in`.
- `app__settings_json`: thêm `specialDays` gồm **mọi ngày** trong bảng (bảng nhỏ, mỗi năm vài chục dòng). Báo cáo xem lại tháng cũ vẫn cần biết ngày nghỉ đã qua; còn mục Cài đặt chỉ hiện các ngày từ hôm nay trở đi.
- `app_pub_info`: thêm `days`, gồm 7 ngày khách đặt được, mỗi ngày có `date`, `closed`, `open`, `close`, `note`.
- `app_pub_avail`, `app_pub_book`, `app_pub_change`:
  - ngày nghỉ thì báo lỗi "Quán nghỉ ngày này";
  - ngày giờ riêng thì kẹp theo giờ riêng.
- Hàm mới `app_special_day_save(p jsonb)` và `app_special_day_delete(p_day date)`:
  - kiểm tra quyền giống `app_settings_save`;
  - trả kèm danh sách lượt `dat` bị ảnh hưởng.
- Phía web:
  - thêm `daySettings(s, date)` trong `time.js`, trả `{ ...s, open, close, closed, note }`;
  - mọi chỗ gọi `dayWindow(s)` / `slots(s)` mà đã biết ngày thì dùng `daySettings`, gồm `board.js`, `rules.js`, `timeline.js`, `bang.js`, `phieu.js`, `lich.js`, `thanh_toan.js`, `report.js`, `bao_cao.js`;
  - trang khách `dat.js` dùng `S.info.days`;
  - mục Cài đặt mới nằm ở `cai_dat.js`.
- Bài thử máy chủ `supabase/kiem_tra_08.sql`. Chạy thật trên máy chủ cũng như đợt 2: chạy thử, gửi anh, anh ok.

## Kiểm tra

- Mỗi đợt có bài thử trình duyệt mới, chạy ở máy tính và 390px, thêm vào `kiem_tra/trinh_duyet/danh_sach.txt`.
- Bài thử trang khách hiện có (`flow_dat`, `flow_dat_co`, `flow_dat_toi`, `flow_mang_khach`) phải vẫn đạt.
- Sau mỗi lần lên web, mở web thật kiểm tra lại.
