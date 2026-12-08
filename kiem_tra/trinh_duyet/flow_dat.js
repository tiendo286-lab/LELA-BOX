// Trang khách tự đặt #/dat lúc 14:32 ngày 19/11 (không đăng nhập).
// Dựng thêm: Box 1, Box 2 là cửa sổ tầng 1, cả hai có khách đặt 19:00.
export default async function (h) {
  const L = window.__lela;
  await L.store.login('u_chu');
  for (const id of ['b1', 'b2']) await L.store.saveBox({ id, name: id === 'b1' ? 'Box 1' : 'Box 2', active: true, window: true, floor: 1 });
  await L.store.createBooking({ name: 'Khách mẫu 5', phone: '0900000005', date: '2026-11-19', startMin: 1140, durMin: 180, people: 1, boxIds: ['b1', 'b2'], channel: 'tiktok' });
  await L.store.logout();
  await L.restart();
  // Ghi lại dữ liệu trang gửi lên máy chủ; lần hỏi box trống đầu tiên giả mạng hỏng
  const st = window.__lela.store, realBook = st.pubBook.bind(st), realAvail = st.pubAvail.bind(st);
  let sent = null, failOnce = false;
  st.pubBook = (p) => { sent = p; return realBook(p); };
  st.pubAvail = (d, m) => { if (failOnce) { failOnce = false; return Promise.reject(new Error('Failed to fetch')); } return realAvail(d, m); };
  await h.go('#/dat');
  await h.waitFor('#dat-page');

  h.check(!h.$('.topbar') && !h.$('nav.tabs'), 'không có thanh nhân viên');
  h.check(h.has('Đặt box trước, miễn phí 3 giờ đầu khi gọi đồ'), 'đầu trang đúng chữ');
  h.check(h.$$('[data-day]').length === 7, 'có 7 ngày');
  h.check(h.$('[data-day="2026-11-19"]')?.textContent.includes('Hôm nay'), 'ngày đầu là Hôm nay');
  h.check(h.$('[data-period="1"]')?.classList.contains('on'), 'buổi Chiều mở sẵn');
  const slots = h.$$('[data-slot]').map((b) => b.textContent.trim());
  h.check(slots[0] === '15:15' && !slots.includes('15:00'), 'mốc đầu 15:15, không có 15:00 (đang ' + slots[0] + ')');
  const go = h.$('#dat-go');
  h.check(go && go.disabled, 'nút Đặt box khoá khi chưa chọn gì');

  await h.click('[data-period="2"]');
  failOnce = true;
  await h.click('[data-slot="1125"]');
  h.check(h.has('Mạng chậm'), 'mạng hỏng → báo "Mạng chậm", không im lặng');
  await h.click('[data-slot="1140"]');
  const w1 = h.$('[data-kind="1-w"]');
  h.check(w1 && w1.disabled && w1.textContent.includes('Hết giờ này'), 'Tầng 1 cửa sổ xám lúc 19:00');
  h.check(!h.$('[data-kind="2-w"]'), 'ẩn loại không có box (tầng 2 cửa sổ)');
  // Box 4, 5 giữ cho khách đặt 16:30 tới 19:30 → tầng 1 box thường còn Box 3, Box 6
  h.check(h.$('[data-kind="1-n"]')?.textContent.includes('Còn 2 box'), 'Tầng 1 box thường còn 2 (Box 4, 5 đang giữ tới 19:30)');

  await h.click('[data-slot="1155"]');
  await h.click('[data-kind="2-n"]');
  h.check(h.$('#dat-go').disabled, 'chưa nhập tên / SĐT → vẫn khoá');
  h.check(h.has('Nhập tên và số điện thoại'), 'nhắc bước còn thiếu');
  await h.fill('#dat-ten', 'Minh Anh');
  await h.fill('#dat-sdt', '0987 654 321');
  h.check(h.$('#dat-ghi')?.getAttribute('maxlength') === '200', 'có ô Ghi chú (không bắt buộc), tối đa 200 chữ');
  await h.fill('#dat-ghi', 'Cần ổ cắm');
  h.check(!h.$('#dat-go').disabled, 'đủ thông tin → nút Đặt box mở');
  await h.click('#dat-go');
  await h.waitFor(() => h.has('Đặt box thành công'));
  h.check(h.has('Đặt box thành công'), 'thấy Đặt box thành công');
  h.check(sent && sent.note === 'Cần ổ cắm', 'gửi kèm ghi chú của khách');
  h.check(sent && 'captcha' in sent && !('token' in sent), 'gửi mã xác nhận đúng tên trường captcha (máy chủ đọc captcha)');
  h.check(/Giữ box tới\s*22:15/.test(h.text()), 'Giữ box tới 22:15');
  h.check(/Box\s*Tầng 2 · box thường/.test(h.text()), 'ghi Tầng 2 · box thường');
  h.check(h.has('Lela Working Box Coffee xin phép các bạn chỉ giữ chỗ trong vòng 15 phút. Nếu có thay đổi thời gian trong quá trình nhận box, vui lòng liên hệ hotline của quán.'), 'đúng câu Lưu ý');
  h.noOverflow('màn thành công');

  await h.clickText('Đặt thêm cho người khác');
  await h.click('[data-period="2"]');
  await h.click('[data-slot="1200"]');
  await h.click('[data-kind="1-n"]');
  await h.fill('#dat-ten', 'Minh Anh');
  await h.fill('#dat-sdt', '0987654321');
  await h.click('#dat-go');
  await h.waitFor(() => h.has('Số này đã có lượt đặt'));
  h.check(h.has('Số này đã có lượt đặt'), 'cùng SĐT → báo đã có lượt đặt');
  h.check(!h.has('Đặt box thành công'), 'không sang màn thành công');

  const snap = await window.__lela.store.snapshot('2026-11-19');   // store mới sau restart
  const mine = snap.visits.filter((v) => v.status === 'dat' && v.startMin === 1155);
  h.check(mine.length === 1 && ['b7', 'b8', 'b9', 'b10', 'b11', 'b12'].includes(mine[0].boxId), 'lượt 19:15 nằm ở một box tầng 2');
  h.noOverflow(); h.strange();
}
