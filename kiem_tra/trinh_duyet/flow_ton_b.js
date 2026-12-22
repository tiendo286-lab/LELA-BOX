// Sửa tồn 22/12 — đợt B (tệp 09) trên bản chạy thử. Đồng hồ giả 19/11/2026 14:32.
// B2 sửa phiếu nhóm có box đã vào: ô chọn box tính cả box đã vào (tối đa 3 cả phiếu) · B3 đã gọi xác nhận rồi đổi sang ngày khác → nhắc gọi lại
export default async function (h) {
  const clock = await import('/js/clock.js');
  const st = window.__lela.store;
  const T = '2026-11-19', T1 = '2026-11-20';
  await h.go('#/bang');

  // B2. Phiếu 2 box (Box 8, Box 9) 15:00 hôm nay, Box 8 khách đã vào
  const k = await st.createBooking({ date: T, startMin: 900, durMin: 120, boxIds: ['b8', 'b9'], people: 4, name: 'Khách Nhóm Chín', phone: '0911000901', channel: 'goi', note: '' });
  await st.checkIn(k.visits.find((v) => v.boxId === 'b8').id);
  const { openBooking } = await import('/js/pages/phieu.js');
  openBooking({ store: st, now: () => clock.now(), params: new URLSearchParams() }, { bookingId: k.booking.id });
  const fp = await h.waitFor('#f-phieu');
  const box = (id) => fp.querySelector(`input[name="box"][value="${id}"]`);
  const errText = () => (fp.querySelector('#f-err')?.textContent || '').trim();
  const saveBtn = () => fp.querySelector('[data-act="save"]');
  h.check(box('b9')?.checked && !box('b8')?.checked, 'mở sửa phiếu: Box 9 đang chọn, Box 8 (đã vào) không nằm trong ô chọn');
  await h.fill(box('b10'), true);
  h.check(errText() === '' && saveBtn()?.disabled === false, '1 box đã vào + 2 box đặt = 3: được (' + errText() + ')');
  await h.fill(box('b11'), true);
  h.check(errText() === 'Phiếu đã có 1 box vào, cả phiếu tối đa 3 box' && saveBtn()?.disabled === true, '1 box đã vào + 3 box đặt = 4: báo lỗi, khoá nút Lưu (' + errText() + ')');
  h.noOverflow('(phiếu quá 3 box)');
  await h.fill(box('b11'), false);
  h.check(errText() === '' && saveBtn()?.disabled === false, 'bỏ bớt 1 box: hết lỗi');
  await h.click(saveBtn());
  await h.waitFor(() => !h.$('#f-phieu'));
  const snap = await st.snapshot(T);
  const dat = snap.visits.filter((v) => v.bookingId === k.booking.id && v.status === 'dat').map((v) => v.boxId).sort().join(',');
  h.check(dat === 'b10,b9', 'lưu: phiếu còn đặt Box 9 + Box 10 (' + dat + ')');

  // B3. Khách mẫu 6 (2 lần không đến) đặt Box 12 16:00 hôm nay; nhân viên đã gọi; rồi đổi phiếu sang ngày mai → nhắc gọi lại
  const c6 = ((await st.findCustomers('Khách mẫu 6'))[0] || {}).customer || {};
  h.check(!!c6.phone, 'có Khách mẫu 6 (đã 2 lần không đến) trong dữ liệu mẫu');
  const kk = await st.createBooking({ date: T, startMin: 960, durMin: 120, boxIds: ['b12'], people: 2, name: c6.name, phone: c6.phone, channel: 'goi', note: '' });
  const vid = kk.visits[0].id;
  await st.visitCalled(vid);
  await st.updateBooking(kk.booking.id, { date: T1, startMin: 960, durMin: 120, boxIds: ['b12'], people: 2, name: c6.name, phone: c6.phone, channel: 'goi', note: '' });
  localStorage.setItem('lelabox.bangView', 'list');
  await h.go('#/bang?date=' + T1);
  const row = await h.waitFor(() => h.$(`#bb-list .up-row[data-visit="${vid}"]`));
  const flag = row?.querySelector('.up-vang');
  h.check(!!flag && !flag.classList.contains('ok') && flag.textContent.includes('không đến'), 'danh sách ngày 20/11: lại nhắc khách từng không đến, chưa gọi (' + (flag?.textContent || '').trim() + ')');
  // Bấm Đã gọi xác nhận lần nữa ở lượt mới → hiện "Đã gọi xác nhận lúc …"
  localStorage.setItem('lelabox.bangView', 'grid');
  await h.go("#/bang?date=" + T1 + "&box=b12&visit=" + vid);
  const btn = await h.waitFor('.sheet [data-act="called"]');
  h.check(!!btn, 'mở lượt ngày 20/11: có nút Đã gọi xác nhận');
  const hist = (h.$('.sheet')?.textContent || '');
  h.check(hist.includes('Đổi sang ngày khác, cần gọi lại'), 'lịch sử lượt ghi "Đổi sang ngày khác, cần gọi lại"');
  if (btn) await h.click(btn);
  await h.settle();
  const v2 = (await st.snapshot(T1)).visits.find((v) => v.id === vid);
  h.check(v2.log.filter((l) => l.action === 'Đã gọi xác nhận').length === 2, 'gọi lại: ghi cuộc gọi thứ 2');
  h.noOverflow(); h.strange();
}
