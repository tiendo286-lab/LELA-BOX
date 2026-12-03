# Thiết kế: Đặt chỗ (khách tự đặt + nhân viên ghi) và Bảng box theo giờ — Lela Box

Ngày: 03/12/2026 · Người quyết định: anh Tiến (chủ quán, không phải lập trình viên)
Bản vẽ mẫu anh đã xem: Design canvas "Lela Box đặt chỗ" (3 màn hình: Khách tự đặt · Cài đặt box · Bảng box theo giờ).
Nền: kho này (nhánh `main`, bản 19–20/11). Thiết kế gốc phần box: `2026-11-19-dat-box-design.md` — mọi điều ở đó vẫn giữ, trừ chỗ tài liệu này ghi khác.

## 1. Vì sao làm

Khách Lela Box chủ yếu nhắn TikTok để hỏi / đặt box. Nhân viên phải trả lời từng tin, dễ sót, khách phải chờ. Anh Tiến muốn:
- **Khách tự đặt qua một đường link** (gắn ở TikTok): tự xem còn box không, đặt xong là có chỗ, không cần chờ nhân viên.
- **Nhân viên vẫn ghi hộ được** khi khách nhắn / gọi.
- **Máy quầy nhìn bảng theo giờ** để biết box nào đang có khách, ai sắp đến, box nào quá giờ.

Trước mắt chỉ làm đặt chỗ + bảng box. Tính tiền, kho, hoá đơn (đã có mã ở bản cũ) **để sau, ẩn đi**.

Bối cảnh: 03/12 máy chủ cũ (dự án Supabase `twavnihbqzggvqrftfzj`) đã bị xoá theo yêu cầu, rồi anh đổi ý làm tiếp trên kho mã cũ → phải dựng máy chủ mới. Chưa có dữ liệu thật nào cần giữ.

## 2. Mục tiêu / Không làm / Thất bại nếu

**Mục tiêu:**
- Khách mở link trên điện thoại, đặt xong trong dưới 1 phút, biết ngay "Đã giữ box".
- Web tự xếp box, không cần nhân viên duyệt; nhân viên đổi box được.
- Máy quầy: một màn hình thấy cả 12 box theo trục giờ 8:00–23:00 của một ngày.
- Box tự nhả khi khách đặt đến muộn quá 15 phút, kể cả khi không ai mở web.

**Không làm (đợt này):** tiền (giá, cọc, giờ thêm thành tiền), tính tiền / kho / hoá đơn (ẩn), khách tự huỷ / đổi giờ trên web (nhắn quán), nhắn tin / gửi mã xác nhận cho khách (SMS, Zalo), gom tin nhắn TikTok, nối web Milano.

**Thất bại nếu (dù chạy được):**
- Hai lượt chồng giờ trên cùng box (kể cả hai khách bấm cùng lúc).
- Khách được báo "Đã giữ box" mà thực ra không có box.
- Người lạ dùng máy gửi phiếu ảo chiếm hết box.
- Trang khách lộ tên / số điện thoại của khách khác.
- Khách đến đúng hẹn mà box của mình đang có người ngồi, nhân viên không được báo trước.
- Trên điện thoại 390px phải kéo ngang.

## 3. Ràng buộc

- Web tĩnh GitHub Pages (`docs/`), JS thuần như hiện tại; máy chủ Supabase, mọi bảng bật RLS, web chỉ gọi hàm `app_*`.
- **Máy chủ mới tạo trong tài khoản trả phí của anh Tiến** (cùng tổ chức với Milano, vùng Singapore) — anh chấp nhận thêm khoảng 10 đô / tháng (03/12). Tên dự án: "LELA BOX". Không đụng dự án Milano.
- Kho mã công khai: không đưa khoá bí mật, dữ liệu thật, tên nhân viên thật. Khoá anon + site key Turnstile được phép để trong web; **secret key Turnstile chỉ để trên máy chủ**.
- Giờ Việt Nam; quán mở 8:00, đóng 23:00 (đã là mặc định trong `settings`).

## 4. Các cách đã cân nhắc

| Cách | Mô tả | Được | Mất |
|---|---|---|---|
| **1. Trang khách nằm trong web Lela Box** ✅ *anh chọn 03/12* | Thêm trang `#/dat` không cần đăng nhập, cùng web, cùng máy chủ | Một chỗ sửa; phiếu hiện ngay trên bảng | Trang khách và trang nhân viên chung địa chỉ (khác đuôi) |
| 2. Trang khách là web riêng | Web thứ hai gửi về cùng máy chủ | Tách hẳn, link gọn | Hai web phải sửa song song |
| 3. Google Form / công cụ đặt lịch ngoài | | Nhanh | Không tự xếp box, không chặn trùng → loại |

## 5. Anh Tiến đã quyết (03/12)

| Việc | Quyết định |
|---|---|
| Ai đặt | **Cả hai**: khách tự đặt qua link + nhân viên ghi hộ |
| Xác nhận | **Web tự xác nhận luôn**, không chờ nhân viên (anh đổi từ "chờ nhân viên" sang) |
| Xếp box | **Web tự chọn** box trống; nhân viên **đổi được** |
| Khách chọn gì | Ngày, giờ đến, **tầng + loại** (Tầng 1/2 × cửa sổ/thường) — không chọn số box |
| Số box mỗi lần khách tự đặt | **1 box** (tối đa 3 người). Nhóm đông nhắn quán, nhân viên ghi phiếu nhiều box như cũ |
| Loại hết chỗ | **Bôi xám**, không bấm được |
| Đến muộn | Quá **15 phút** → **web tự nhả box** (mọi phiếu, cả phiếu nhân viên ghi — em đề xuất, anh chưa phản đối) |
| Tầng / loại của box | **Chủ tự đánh dấu** trong Cài đặt |
| Giờ khách đặt | **08:00–22:00**, **mỗi 15 phút một mốc** (anh chốt 03/12: "khoảng cách 15p là đẹp nhất"); box giữ 3 giờ, đặt sau 20:00 thì giữ tới lúc đóng cửa; **khách ngồi bao lâu tuỳ khách** |
| Đặt sát giờ | Khách tự đặt phải **trước ít nhất 30 phút** |
| Chống phiếu ảo | Ô **"Tôi không phải máy"** (Cloudflare Turnstile, miễn phí) **+ mỗi số điện thoại chỉ 1 phiếu chưa đến** |
| Khách ngồi quá giờ, lượt sau sắp tới | **Web tự chuyển lượt sau** sang box trống (cùng tầng + loại, hết thì loại khác) **trước giờ hẹn 15 phút** và báo nhân viên; không còn box nào thì nhắc nhân viên |
| Bảng máy quầy | **Bảng theo giờ**: mỗi box một dòng (chia tầng), trục **8:00–23:00**, vạch "bây giờ" |
| Phần tiền / kho / hoá đơn | Ẩn, làm sau |
| Máy chủ | Tạo trong tài khoản trả phí (thêm ~10 đô/tháng) |
| Kho mã cũ | Giữ làm nền, **không xoá** |
| Khách vãng lai | Như 19/11: tên / SĐT không bắt buộc; box sắp có lượt đặt thì báo rõ, vẫn cho vào. **Thêm: web gợi ý box cho khách vãng lai** (anh đồng ý 03/12) |

## 6. Thiết kế

### 6.1 Dữ liệu (tệp mới `supabase/03_dat_cho.sql`)

- `boxes`: thêm `floor int not null default 1` (1 hoặc 2), `window boolean not null default false`. Mặc định ban đầu: box 1–6 tầng 1, 7–12 tầng 2, chưa box nào là cửa sổ (Chủ tự đánh dấu).
- `settings`: thêm `online_on boolean default true` (bật / tắt khách tự đặt), `online_lead_min int default 30`, `move_before_min int default 15`.
- `bookings.channel`: thêm giá trị `'link'` (khách tự đặt). Bảng box ghi "đặt qua link" / "nhân viên ghi".
- `bookings`: thêm `want_floor int`, `want_window boolean` (loại khách chọn — để chuyển box đúng loại).
- Bảng `online_hits (at timestamptz, phone text, ok boolean)` để đếm / chặn dồn dập (nội bộ, không cấp quyền).

### 6.2 Giữ box khi đặt muộn

Bước giờ đổi từ 30 phút sang **15 phút** (`start_min % 15 = 0`) cho mọi phiếu. Thời lượng giữ = `least(3 giờ, giờ đóng cửa − giờ đến)`. Sửa `app__check_booking`: bỏ lỗi "Ngoài giờ mở cửa" khi `start + dur > close` — thay bằng cắt `dur` về giờ đóng cửa; giờ đến phải trong `[open, close − 60 phút]`. Áp cho cả phiếu nhân viên ghi. Lượt đang ngồi: vẫn giữ box tới `max(bây giờ, vào + 3 giờ)` khi kiểm trùng (như cũ).

### 6.3 Trang khách `#/dat`

Không đăng nhập. Mẫu: màn hình "Khách tự đặt" trên canvas (bản chỉnh chu 03/12: đầu trang nâu, khung trắng nổi, mỗi tầng một hàng 2 ô có hình cửa sổ / ghế, thanh dưới cùng tóm tắt + nút Đặt box, màn xong có "Giữ box tới").
1. **Ngày**: hôm nay + 6 ngày.
2. **Giờ đến**: gọn, không thành bảng to — ba nút Sáng (08:00–11:45) · Chiều (12:00–17:45) · Tối (18:00–22:00), dưới là một hàng mốc 15 phút cuộn ngang. Mốc sớm hơn `bây giờ + 30 phút` (làm tròn lên 15 phút) bị ẩn; buổi đã qua hết thì báo "chọn buổi khác".
3. **Chọn box**: 4 ô (Tầng 1 cửa sổ · Tầng 1 thường · Tầng 2 cửa sổ · Tầng 2 thường), mỗi ô ghi "Còn N box" hoặc xám "Hết box giờ này". Ô không có box nào thuộc loại đó (Chủ chưa đánh dấu) thì ẩn.
4. **Tên + số điện thoại** (bắt buộc, SĐT 10–11 số) + ô Turnstile.
5. Nút **Đặt box** → màn **"Đặt box thành công"** (ngày, giờ đến, giữ box tới, tầng + loại) + khung Lưu ý, chữ anh Tiến chốt 03/12: *"Lela Working Box Coffee xin phép các bạn chỉ giữ chỗ trong vòng 15 phút. Nếu có thay đổi thời gian trong quá trình nhận box, vui lòng liên hệ hotline của quán."* kèm số hotline (`settings.shop_phone`).
- Tắt `online_on` → trang chỉ hiện "Hiện quán nhận đặt qua tin nhắn" + link TikTok.
- Hai hàm công khai, **cấp cho `anon`**, chỉ trả số đếm, không trả tên / SĐT:
  - `app_pub_avail(p_date date, p_start_min int)` → `[{floor, window, left}]`.
  - `app_pub_book(p jsonb)` (name, phone, date, startMin, floor, window, captcha) → `{ok, date, startMin, floor, window}` hoặc lỗi dạng câu dễ hiểu.
- `app_pub_book` làm theo thứ tự: kiểm Turnstile (xem 6.6) → `online_on` → luật 30 phút / 7 ngày / giờ mở cửa → SĐT đã có phiếu `dat` chưa đến thì từ chối ("Số này đã có lượt đặt, nhắn quán để đổi") → **tự xếp box** (6.4) trong cùng giao dịch → tạo `bookings` (channel `link`) + `visits` (status `dat`) → ghi `visit_log` ("Khách tự đặt qua link"). Ràng buộc `visits_no_overlap` vẫn là chốt chặn cuối: hai khách bấm cùng lúc thì một người nhận "Vừa hết box loại này, chọn loại / giờ khác".

### 6.4 Tự xếp box

Trong các box `active`, đúng tầng + loại, không trùng giờ: chọn box **ít bị xen nhất** — ưu tiên box mà khoảng trống quanh giờ đặt sát nhất với lượt trước / sau (để chừa box rảnh dài cho người khác); hoà thì số box nhỏ nhất. *(Cách chọn là của em, anh chưa quyết — có thể đơn giản thành "box số nhỏ nhất còn trống".)*

### 6.5 Việc máy chủ tự làm mỗi phút (pg_cron)

Hàm `app__tick()` chạy mỗi phút:
1. **Tự nhả**: lượt `dat` mà `bây giờ > giờ hẹn + 15 phút` → `vang`, ghi log "Tự nhả: quá 15 phút chưa đến".
2. **Tự chuyển lượt sau**: lượt `dat` có giờ hẹn trong 15 phút tới mà box đó còn lượt `ngoi` → tìm box trống khác theo 6.4 (cùng tầng + loại → cùng loại tầng khác → loại khác) → đổi `box_id`, ghi log "Tự chuyển từ Box X vì còn khách". Không còn box → không đổi, để nhắc nhân viên (6.7).
3. Xoá `online_hits` cũ hơn 1 ngày.
Bật extension `pg_cron` trên dự án mới. Nếu sau này không dùng được pg_cron: web máy quầy gọi `app__tick` qua một hàm `app_tick()` mỗi phút (dự phòng, ghi trong kế hoạch).

### 6.6 Chống phiếu ảo

- **Cloudflare Turnstile**: anh tạo tài khoản Cloudflare miễn phí → lấy *site key* (để trong `docs/js/config.js`) và *secret key* (lưu ở máy chủ, bảng nội bộ `secrets` không cấp quyền, hoặc Supabase Vault). `app_pub_book` gọi `https://challenges.cloudflare.com/turnstile/v0/siteverify` qua extension `http` (pg_net / http) để kiểm mã. Mã sai → "Vui lòng tích ô xác nhận".
- **1 SĐT 1 phiếu chưa đến** (6.3).
- **Chặn dồn dập** (dự phòng): quá 10 phiếu `link` trong 10 phút → tạm từ chối đặt online 30 phút, báo nhân viên trên bảng.

### 6.7 Bảng box theo giờ `#/bang` (thay bảng ô vuông cũ)

Mẫu: màn hình "Bảng box (máy quầy)" trên canvas.
- Thanh trên: số box có khách / trống; chọn ngày (Hôm nay, 3 ngày tới, Chọn ngày…); nút **+ Ghi phiếu** (mở khung ghi phiếu cũ).
- Dòng **Cần làm ngay** (từ `board.js` `reminders`, thêm loại mới): quá 3 giờ · sắp hết 3 giờ (≤15 phút) · vừa tự nhả · vừa tự chuyển box · khách sắp đến mà box còn người và **không chuyển được** · bị chặn đặt online dồn dập. Có chuông như cũ.
- **Lưới**: mỗi box một dòng, chia Tầng 1 / Tầng 2, đầu dòng số box + nhãn Cửa sổ / Thường; trục 8:00–23:00 (lấy từ `settings.open/close`); vạch đỏ "bây giờ" (chỉ khi xem hôm nay).
- Thanh màu: xanh lá đang ngồi (+ phần nét đứt còn trong 3 giờ miễn phí) · cam còn ≤15 phút · đỏ quá giờ (dài theo thời gian thật) · xanh dương đã đặt (ghi tên + "đặt qua link"/"nhân viên ghi") · xám đã về / tự nhả · box tạm ngừng: sọc chéo cả dòng.
- **Bấm vào thanh** → khung lượt (đã có ở bản cũ: Khách vào, Khách về, Không đến, Đổi box, Sửa giờ, Huỷ, nhật ký). **Bấm vào chỗ trống** của một dòng → khách vãng lai vào box đó (nếu giờ hiện tại) hoặc ghi phiếu sẵn box + giờ đó.
- Điện thoại 390px: lưới cuộn ngang **trong khung riêng** (cột tên box đứng yên), trang không tràn ngang; trục giờ hiển thị mỗi 2 giờ.
- Thẻ "Lịch" cũ: bỏ khỏi menu (bảng theo giờ thay thế); giữ mã để tra.

### 6.7b Khách vãng lai và gợi ý box

- Nhân viên bấm nút **"Khách vãng lai → Box N"** trên thanh trên (một chạm vào box gợi ý), hoặc bấm chỗ trống của bất kỳ dòng nào ở giờ hiện tại. Khung nhỏ: tên / SĐT không bắt buộc, số người (mặc định 1), nút **Khách vào** (`app_walk_in`, đã có).
- **Box gợi ý** = box `active`, đang trống, có **khoảng trống từ bây giờ dài nhất** (tới lượt đặt kế tiếp hoặc đóng cửa); hoà thì box số nhỏ nhất. Không xét tầng / loại. Trên lưới: một thanh vàng nét đứt từ "bây giờ" tới hết khoảng trống, ghi "Gợi ý khách vãng lai · trống tới HH:MM". Tính ở web từ dữ liệu bảng (hàm thuần trong `board.js`), không cần máy chủ.
- Box có lượt đặt trong 3 giờ tới: khung Khách vào hiện "Box này có khách đặt lúc HH:MM" (vẫn cho vào). Đến trước giờ hẹn 15 phút mà khách vãng lai chưa về → tự chuyển lượt đặt (6.5).
- Khách vãng lai đang ngồi được tính là bận ít nhất 3 giờ từ lúc vào (tới lúc về nếu lâu hơn) khi trang khách đếm box còn trống và khi tự xếp box.
- Không còn box trống: nút gợi ý đổi thành "Hết box trống" (xám).

### 6.8 Cài đặt (Chủ)

- Mục **Box**: mỗi box nút đổi Tầng 1/2, nút Cửa sổ/Thường, công tắc tạm ngừng (đã có). Lưu qua `app_box_save` (thêm `floor`, `window`).
- Công tắc **Khách tự đặt qua link** (`online_on`). Hiện đường link trang khách + nút Chép link để gắn TikTok.
- Số điện thoại quán hiện ở màn "Đã giữ box" (thêm `settings.shop_phone`).

### 6.9 Ẩn tính tiền / kho / hoá đơn

Bỏ `#/hoa-don`, `#/kho`, `#/bao-cao` phần tiền và mục bán hàng trong Cài đặt khỏi menu bằng một cờ `FEATURES.ban = false` trong `app.js` (mã giữ nguyên để bật lại sau). Trên bảng không hiện nút Gọi món / Thanh toán.

### 6.10 Dựng máy chủ mới

1. Tạo dự án Supabase "LELA BOX" (Singapore) trong tổ chức trả phí (em làm qua Management API khi anh bảo).
2. Chạy thử tự hoàn tác rồi chạy thật: `01_khoi_tao.sql` → `02_tinh_tien_kho.sql` (giữ để vai trò `ql` và phần bán hàng sẵn cho sau; chưa hiện) → `03_dat_cho.sql`.
3. Tạo tài khoản Chủ (email anh Tiến) + `insert into staff`.
4. `docs/js/config.js`: địa chỉ + khoá anon mới, site key Turnstile.
5. Bật lại GitHub Pages (`main` / `docs`).
6. Bài thử máy chủ `kiem_tra_03.sql`: đặt online đúng / trùng / SĐT trùng / quá 30 phút / sau 20:00 cắt giờ / tự nhả / tự chuyển / anon không đọc được bảng, không gọi được hàm nhân viên.

## 7. Phần để người làm tự quyết

- Chia nhỏ hàm / tệp JS, tên hàm nội bộ, cách vẽ lưới (HTML theo % như mẫu).
- Giờ giả lập cho bài thử (`?now=`), bộ bài thử Chrome mới cho `#/dat` và `#/bang` (máy tính + 390px, vai trò chu / ql / nv / khách chưa đăng nhập).
- Câu chữ báo lỗi, miễn tiếng Việt dễ hiểu.

## 8. Còn chờ anh

- Tạo tài khoản Cloudflare (miễn phí) để lấy mã Turnstile — **anh Tiến 03/12: làm sau**. Trước đó trang khách chạy không có ô "Tôi không phải máy" (web tự ẩn ô, máy chủ tự bỏ qua); vẫn còn chặn 1 SĐT 1 phiếu và tạm dừng 30 phút khi dồn 10 phiếu / 10 phút. Có mã thì chỉ cần điền, không sửa mã.
- Số điện thoại quán + link TikTok để hiện trên trang khách.
- Đánh dấu tầng / cửa sổ của từng box thật trong Cài đặt sau khi web chạy.
- Cách chọn box ở 6.4 (giữ đề xuất hay đơn giản hoá).
