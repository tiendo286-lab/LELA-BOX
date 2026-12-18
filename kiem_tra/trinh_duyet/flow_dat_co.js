// Trang khách #/dat lúc 14:32 ngày 19/11: số đã có lượt đặt → xem (tên che bớt), tự đổi giờ, tự huỷ (giao diện mới 18/12, tệp 06).
// Dựng: Lan Anh 0911222333 đặt ngày mai 10:00 Box 3 · Nhóm 0911222444 giữ 2 box · Sát Giờ 0911222555 đặt 14:45 hôm nay.
export default async function (h) {
  const L = window.__lela;
  const cur = () => window.__lela.store;   // store mới sau mỗi lần restart
  await L.store.login('u_chu');
  const B = (o) => ({ tiktok: '', channel: 'tiktok', durMin: 180, people: 1, note: '', ...o });
  await L.store.createBooking(B({ name: 'Lan Anh', phone: '0911222333', date: '2026-11-20', startMin: 600, boxIds: ['b3'] }));
  await L.store.createBooking(B({ name: 'Nhóm Bạn', phone: '0911222444', date: '2026-11-20', startMin: 900, people: 4, boxIds: ['b4', 'b5'] }));
  await L.store.createBooking(B({ name: 'Sát Giờ', phone: '0911222555', date: '2026-11-19', startMin: 885, boxIds: ['b6'] }));
  await L.store.logout();
  await L.restart();
  await h.go('#/dat');
  await h.waitFor('#dat-sdt');
  const enter = async (num) => { await h.fill('#dat-sdt', num); await h.click('#dat-tiep'); await h.waitFor(() => !h.$('#dat-sdt')); };

  // ③ Thấy lượt đang có
  await enter('0911 222 333');
  h.check(h.has('Chào L** A**'), 'chào bằng tên che bớt');
  h.check(h.has('Bạn đang có 1 lượt đặt ở Lela'), 'đếm số lượt đặt');
  h.check(h.has('Ngày mai, 20/11') && h.has('Đã giữ chỗ'), 'ngày + Đã giữ chỗ');
  h.check(/Giờ đến\s*10:00/.test(h.text()) && /Giữ tới\s*13:00/.test(h.text()) && h.has('Tầng 1 · box thường'), 'giờ đến, giữ tới, loại box');
  h.check(h.has('0911 *** 333') && !h.has('Lan Anh'), 'số che giữa, không lộ tên đầy đủ');
  h.check(/tới\s*09:30 ngày 20\/11/.test(h.text()), 'hạn tự đổi / huỷ: 09:30 ngày 20/11');
  h.noOverflow('màn lượt đang có');

  // ④ Đổi giờ
  await h.click('[data-doi]');
  await h.waitFor(() => h.has('Đổi lượt đặt'));
  h.check(!h.has('Giữ box 3 giờ') && !h.has('quán đóng cửa'), 'màn đổi lượt cũng bỏ dòng "Giữ box 3 giờ… quán đóng cửa" (anh Tiến 18/12)');
  h.check(h.has('Đang giữ: Ngày mai 20/11 · 10:00 · Tầng 1 · box thường'), 'nhắc lượt đang giữ');
  h.check(h.$('[data-day="2026-11-20"]')?.classList.contains('on') && h.$('[data-slot="600"]')?.classList.contains('on') && h.$('[data-kind="1-n"]')?.classList.contains('on'),
    'chọn sẵn ngày, giờ, loại box đang giữ');
  const free = (await cur().pubAvail('2026-11-20', 600)).find((k) => k.floor === 1 && !k.window).left;
  h.check(h.$('[data-kind="1-n"]')?.textContent.includes(`Còn ${free + 1} box`), `box của chính mình không tính là bận (còn ${free} + 1 box thường tầng 1)`);
  h.check(h.$('#dat-go')?.disabled && h.has('Chọn ngày, giờ hoặc box mới'), 'chưa đổi gì → nút Lưu khoá');
  h.noOverflow('màn đổi');
  await h.click('[data-slot="660"]');
  h.check(!h.$('#dat-go')?.disabled && h.$('#dat-go')?.textContent.includes('Lưu thay đổi'), 'chọn giờ mới → mở nút Lưu thay đổi');
  await h.click('#dat-go');
  await h.waitFor(() => h.has('Đã đổi lượt đặt'));
  h.check(/Giờ đến\s*11:00/.test(h.text()) && h.$('.dat-facts s')?.textContent.trim() === '10:00', 'giờ mới 11:00, giờ cũ 10:00 gạch ngang');
  h.check(/Giữ tới\s*14:00/.test(h.text()), 'giữ tới 14:00');
  h.noOverflow('màn đã đổi');
  await h.clickText('Về trang đầu');
  await h.waitFor(() => h.has('Chào L** A**'));
  h.check(/Giờ đến\s*11:00/.test(h.text()), 'xem lại thấy giờ mới');

  // ⑤ Huỷ: hỏi lại, Giữ lại thì không huỷ
  await h.click('[data-huy]');
  h.check(h.has('Huỷ lượt đặt này?') && !!h.$('[role="dialog"]'), 'hỏi lại trước khi huỷ');
  h.noOverflow('hộp hỏi lại');
  await h.clickText('Giữ lại');
  h.check(!h.has('Huỷ lượt đặt này?'), 'Giữ lại → đóng hộp, không huỷ');
  await h.click('[data-huy]');
  await h.click('#dat-huy-ok');
  await h.waitFor(() => h.has('Đã huỷ lượt đặt'));
  h.check(h.has('Lela đã nhả box Ngày mai, 20/11 · 11:00.'), 'báo đã nhả box');
  h.check(h.has('Hẹn gặp bạn lần sau') && h.has('0366 928 097'), 'hẹn gặp lại + hotline');
  h.noOverflow('màn đã huỷ');
  await cur().login('u_chu');
  const snap = await cur().snapshot('2026-11-20'), cid = snap.customers.find((c) => c.phone === '0911222333')?.id;
  const v = snap.visits.find((x) => x.customerId === cid);
  h.check(v && v.status === 'huy' && v.log.some((l) => l.action === 'Khách tự đổi qua link') && v.log[v.log.length - 1].action === 'Khách tự huỷ qua link',
    'nhật ký quầy ghi Khách tự đổi / tự huỷ qua link' + (v ? ` (${v.status}: ${(v.log || []).map((l) => l.action).join(' / ')})` : ' (không thấy lượt)'));
  await cur().logout();
  await h.clickText('Đặt lượt mới');
  await h.waitFor(() => h.has('Chọn giờ và box'));
  h.check(h.has('Chọn giờ và box'), 'huỷ xong đặt lượt mới được ngay');

  // Lượt giữ 2 box / sát giờ → không tự đổi, gọi quán
  await h.click('[data-doi-so]');
  await enter('0911222444');
  h.check(h.has('Lượt này giữ 2 box') && !h.$('[data-doi]') && !h.$('[data-huy]'), 'lượt 2 box → gọi quán, không có nút đổi / huỷ');
  h.check(h.has('2 box · Tầng 1 · box thường'), 'ghi số box');
  await h.click('[data-so-khac]');
  h.check(h.$('#dat-sdt')?.value === '', 'Nhập số khác → ô số để trống');
  await enter('0911222555');
  h.check(h.has('Đã gần tới giờ đến') && !h.$('[data-doi]'), 'sát giờ → không tự đổi / huỷ nữa');
  h.noOverflow(); h.strange();

  // Quán tắt đặt online → không có ô số điện thoại, chỉ hotline
  await cur().login('u_chu'); await cur().saveSettings({ onlineOn: false }); await cur().logout();
  await L.restart();
  await h.go('#/dat');
  await h.waitFor('#dat-page');
  h.check(h.has('Hiện quán nhận đặt qua hotline') && !h.$('#dat-sdt'), 'tắt online → chỉ hotline');
  h.noOverflow('tắt online'); h.strange();
}
