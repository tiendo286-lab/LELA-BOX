// Cờ bật / tắt phần việc của web. Mã các phần đang tắt vẫn giữ nguyên để bật lại sau.
// ban = tính tiền: gọi món, thanh toán, hoá đơn, kho, mục bán hàng trong Cài đặt, phần tiền của Báo cáo.
// Đang tắt (anh Tiến 03/12: trước mắt chỉ đặt chỗ + bảng box). Bài thử cũ của phần tính tiền bật lại bằng ?ban=1.
const q = (globalThis.location && globalThis.location.search) || '';
export const FEATURES = { ban: /[?&]ban=1\b/.test(q) };
