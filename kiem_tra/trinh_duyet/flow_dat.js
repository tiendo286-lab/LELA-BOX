// Trang khách tự đặt #/dat lúc 14:32 ngày 19/11 (không đăng nhập) — giao diện mới 18/12: nhập số trước rồi mới chọn giờ.
// Dựng thêm: Box 1, Box 2 là cửa sổ tầng 1, cả hai có khách đặt 19:00.
export default async function (h) {
  const L = window.__lela;
  await L.store.login('u_chu');
  for (const id of ['b1', 'b2']) await L.store.saveBox({ id, name: id === 'b1' ? 'Box 1' : 'Box 2', active: true, window: true, floor: 1 });
  await L.store.createBooking({ name: 'Khách mẫu 5', phone: '0900000005', date: '2026-11-19', startMin: 1140, durMin: 180, people: 1, boxIds: ['b1', 'b2'], channel: 'tiktok' });
  await L.store.logout();
  await L.restart();
  // Ghi lại dữ liệu trang gửi lên máy chủ; lần hỏi box trống được chỉ định thì giả mạng hỏng
  const st = window.__lela.store, realBook = st.pubBook.bind(st), realAvail = st.pubAvail.bind(st);
  let sent = null, failOnce = false;
  st.pubBook = (p) => { sent = p; return realBook(p); };
  st.pubAvail = (d, m) => { if (failOnce) { failOnce = false; return Promise.reject(new Error('Failed to fetch')); } return realAvail(d, m); };
  await h.go('#/dat');
  await h.waitFor('#dat-page');

  // ① Vào trang
  h.check(!h.$('.topbar') && !h.$('nav.tabs'), 'không có thanh nhân viên');
  h.check(h.$('.dat-band img')?.getAttribute('alt') === 'LELA Working Box Coffee', 'đầu trang là logo LELA Working Box Coffee');
  h.check(h.has('Giữ box của bạn') && h.has('Mở cửa 8:00 – 23:00'), 'có lời giới thiệu + giờ mở cửa');
  h.check(!h.has('box sẽ tự nhả'), 'trang đầu bỏ câu "Giữ box 3 giờ… tự nhả" (anh Tiến 18/12: chuyển sang màn Đặt box thành công)');
  h.check(h.has('0366 928 097') && h.$('a.dat-tel')?.getAttribute('href') === 'tel:0366928097', 'có hotline 0366 928 097 bấm gọi được');
  const map = h.$('a.dat-map');
  h.check(map && /^https:\/\//.test(map.getAttribute('href')) && map.target === '_blank' && /noopener/.test(map.rel) && map.textContent.includes('Chỉ đường'),
    'có nút Chỉ đường (Google Maps) mở tab mới');
  h.check(!h.has('Nhóm trên 3 người') && !/tiktok/i.test(h.text()) && !h.has('miễn phí 3 giờ'), 'bỏ câu nhóm trên 3 người, bỏ TikTok, bỏ giá');
  h.check(h.has('Không gian Lela') && h.$$('.dat-strip img').length === 3, 'có 3 ảnh không gian quán');
  h.check(!h.$('[data-day]') && !h.$('#dat-ten'), 'chưa nhập số thì chưa hiện phần chọn giờ');
  h.check(h.$('#dat-tiep')?.disabled, 'nút Tiếp tục khoá khi chưa nhập số');
  await h.click('[data-menu]');
  h.check(!!h.$('.dat-lb img'), 'bấm menu → xem lớn');
  await h.click('.dat-lb-x');
  h.check(!h.$('.dat-lb'), 'đóng xem menu');
  await h.fill('#dat-sdt', '0987 654');
  h.check(h.$('#dat-tiep')?.disabled, 'số chưa đủ → vẫn khoá');
  await h.fill('#dat-sdt', '0987 654 321');
  h.check(!h.$('#dat-tiep')?.disabled, 'đủ số → mở nút Tiếp tục');
  h.noOverflow('màn vào trang');
  await h.click('#dat-tiep');
  await h.waitFor(() => h.has('Chọn giờ và box'));

  // ② Số mới → đặt lượt mới
  h.check(h.has('Số này chưa có lượt đặt nào'), 'số mới → màn đặt mới');
  h.check(!h.has('Giữ box 3 giờ') && !h.has('quán đóng cửa') && !h.has('tự nhả cho khách khác'), 'màn chọn giờ bỏ 2 dòng "Giữ box 3 giờ… quán đóng cửa" + "Đến muộn quá 15 phút… tự nhả" (anh Tiến 18/12)');
  h.check(h.$('[data-doi-so]')?.textContent.includes('0987 654 321'), 'thanh trên hiện số đã nhập + nút Đổi');
  h.check(h.$$('[data-day]').length === 7, 'có 7 ngày');
  h.check(h.$('[data-day="2026-11-19"]')?.textContent.includes('Hôm nay'), 'ngày đầu là Hôm nay');
  h.check(h.$('[data-period="1"]')?.classList.contains('on'), 'buổi Chiều mở sẵn');
  const slots = h.$$('[data-slot]').map((b) => b.textContent.trim());
  h.check(slots[0] === '15:15' && !slots.includes('15:00'), 'mốc đầu 15:15, không có 15:00 (đang ' + slots[0] + ')');
  h.check(h.$('#dat-go')?.disabled, 'nút Đặt box khoá khi chưa chọn gì');

  await h.click('[data-period="2"]');
  failOnce = true;
  await h.click('[data-slot="1125"]');
  h.check(h.has('Mạng chậm'), 'mạng hỏng → báo "Mạng chậm", không im lặng');
  await h.click('[data-slot="1140"]');
  const w1 = h.$('[data-kind="1-w"]');
  h.check(w1 && w1.disabled && w1.textContent.includes('Hết giờ này'), 'Tầng 1 cửa sổ xám lúc 19:00');
  h.check(!h.$('[data-kind="2-w"]'), 'ẩn loại không có box (tầng 2 cửa sổ)');
  h.check(h.$('[data-kind="1-n"]')?.textContent.includes('Còn 2 box'), 'Tầng 1 box thường còn 2 (Box 4, 5 đang giữ tới 19:30)');
  h.check(!!h.$('[data-kind="1-w"] img') && !!h.$('[data-kind="1-n"] img'), 'mỗi loại box có ảnh');

  await h.click('[data-slot="1155"]');
  await h.click('[data-kind="2-n"]');
  h.check(h.$('#dat-go').disabled, 'chưa nhập tên → vẫn khoá');
  h.check(h.has('Nhập tên của bạn'), 'nhắc bước còn thiếu');
  h.check(!h.$('#dat-sdt'), 'không hỏi lại số điện thoại');
  await h.fill('#dat-ten', 'Minh Anh');
  h.check(h.$('#dat-ghi')?.getAttribute('maxlength') === '200', 'có ô Ghi chú (không bắt buộc), tối đa 200 chữ');
  await h.fill('#dat-ghi', 'Cần ổ cắm');
  h.check(!h.$('#dat-go').disabled, 'đủ thông tin → nút Đặt box mở');
  h.noOverflow('màn đặt mới');
  await h.click('#dat-go');
  await h.waitFor(() => h.has('Đặt box thành công'));
  h.check(h.has('Đặt box thành công'), 'thấy Đặt box thành công');
  h.check(sent && sent.note === 'Cần ổ cắm' && sent.phone === '0987654321', 'gửi kèm ghi chú + số đã nhập');
  h.check(sent && /^[0-9a-f]{64}$/.test(sent.ticket || ''), 'gửi vé lấy lúc tra số (không bắt tích lại ô xác nhận)');
  h.check(/Giữ tới\s*22:15/.test(h.text()), 'Giữ tới 22:15');
  h.check(/Box\s*Tầng 2 · box thường/.test(h.text()), 'ghi Tầng 2 · box thường');
  h.check(h.has('Chúng mình không thu tiền cọc nên xin phép giữ box trong vòng 15 phút kể từ giờ bạn đặt. Nếu có sự thay đổi về thời gian, vui lòng báo trước cho chúng mình qua số hotline hoặc sửa booking tại link đặt box này.'), 'đúng câu Lưu ý mới (anh Tiến 18/12)');
  h.noOverflow('màn thành công');

  // Xem lại lượt vừa đặt
  await h.clickText('Xem, đổi hoặc huỷ lượt này');
  await h.waitFor(() => h.has('Chào '));
  h.check(h.has('Chào M*** A**'), 'tên che bớt M*** A**');
  h.check(h.has('0987 *** 321'), 'số điện thoại che giữa');
  h.check(!h.has('Minh Anh'), 'không lộ tên đầy đủ');
  h.check(!!h.$('[data-doi]') && !!h.$('[data-huy]'), 'có nút Đổi và Huỷ');

  const snap = await window.__lela.store.snapshot('2026-11-19');   // store mới sau restart
  const mine = snap.visits.filter((v) => v.status === 'dat' && v.startMin === 1155);
  h.check(mine.length === 1 && ['b7', 'b8', 'b9', 'b10', 'b11', 'b12'].includes(mine[0].boxId), 'lượt 19:15 nằm ở một box tầng 2');
  h.noOverflow(); h.strange();
}
