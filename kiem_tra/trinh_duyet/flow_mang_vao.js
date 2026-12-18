// Mất mạng ngay lúc vừa mở web: một tệp js tải hỏng 1 lần (máy chủ thử đặt qua ?hong=<tệp>, xem may_chu.py):
//  - js/store/supabase.js: tệp nối máy chủ, app.js tải lúc khởi động → app.js báo mất mạng;
//  - js/ui.js: tệp phần khung cần ngay từ đầu → app.js không chạy được → index.html báo mất mạng.
// Trước: trang đứng mãi ở "Đang tải…". Nay: báo mất mạng, mạng thông thì tự tải lại trang → vào được màn đăng nhập.
export default async function (h) {
  const tep = h.q.get('hong');
  const dem = async (p) => Number(await (await fetch('/__dem?p=' + encodeURIComponent(p))).text());
  h.check(await dem(tep) >= 2, `tệp ${tep} được tải lại sau lần hỏng`);
  h.check(await dem('index.html') >= 2, 'trang đã tự tải lại');
  h.check(!!(await h.waitFor(() => h.has('Đăng nhập'), 4000)), 'vào được màn đăng nhập');
  h.check(!h.has('Mạng chập chờn') && !h.has('Đang tải…'), 'không còn khung báo mất mạng / Đang tải…');
  h.noOverflow(); h.strange();
}
