// Lượt đặt từ trước nằm ngoài giờ riêng của ngày (đợt 3, Review Focus 1). Đồng hồ giả 19/11/2026 14:32 (nhân viên).
// Đã có lượt 10:00 và 21:00 ngày 22/11, sau đó Chủ đổi ngày đó sang 12:00–20:00 → Bảng box, Lịch vẫn thấy đủ 2 lượt;
// mở Sửa phiếu lượt 10:00 không tự đổi giờ (ô giờ giữ 10:00, báo lỗi, khoá Lưu).
export default async function (h) {
  const store = window.__lela.store;
  const T3 = '2026-11-22', T4 = '2026-11-23';
  const asChu = async (fn) => { await store.login('u_chu'); try { await fn(); } finally { await store.login('u_a'); } };
  await store.createBooking({ date: T3, startMin: 600, durMin: 120, boxIds: ['b3'], people: 2, name: 'Khách sáng thử', phone: '0900000088', channel: 'tiktok', note: '' });
  await store.createBooking({ date: T3, startMin: 1260, durMin: 120, boxIds: ['b4'], people: 2, name: 'Khách tối thử', phone: '0900000099', channel: 'tiktok', note: '' });
  await asChu(() => store.saveSpecialDay({ date: T3, closed: false, open: '12:00', close: '20:00', note: 'Sửa điện' }));
  const vs = (await store.visitsRange(T3, T3)).filter((x) => x.status === 'dat' && x.customerId);
  const sang = vs.find((x) => x.startMin === 600), toi = vs.find((x) => x.startMin === 1260);
  if (!h.check(!!sang && !!toi, 'có 2 lượt 10:00 và 21:00 ngày 22/11')) return;
  const ticks = () => h.$$('#tl .tl-axis .tick').map((x) => x.textContent.trim());

  // 1. Bảng box: trục nới 10:00 → 23:00, thấy đủ 2 lượt, vẫn có dòng giờ riêng
  await h.go('#/bang?date=' + T3);
  await h.waitFor('#tl .lane');
  h.check(!!h.$(`#tl .bar[data-visit="${sang.id}"]`), 'Bảng box: thấy lượt 10:00 (trước giờ mở riêng)');
  h.check(!!h.$(`#tl .bar[data-visit="${toi.id}"]`), 'Bảng box: thấy lượt 21:00 (sau giờ đóng riêng)');
  const tk = ticks();
  h.check(tk[0] === '10:00' && tk[tk.length - 1] === '23:00', 'trục giờ nới 10:00 → 23:00 (' + tk[0] + ' → ' + tk[tk.length - 1] + ')');
  h.check(h.has('Giờ riêng ngày này: 12:00 – 20:00'), 'vẫn có dòng giờ riêng');
  h.noOverflow('(Bảng box nới trục)'); h.strange();

  // 2. Sửa phiếu lượt 10:00: ô giờ giữ 10:00, báo lỗi giờ, khoá Lưu; lượt không đổi
  if (h.$(`#tl .bar[data-visit="${sang.id}"]`)) {
    await h.click(`#tl .bar[data-visit="${sang.id}"]`);
    await h.waitFor('.sheet [data-act="edit"]');
    await h.click('.sheet [data-act="edit"]');
    await h.waitFor('#f-phieu');
    const sel = h.$('#f-phieu select[name="start"]');
    h.check(sel?.value === '600', 'ô giờ giữ 10:00, không tự nhảy sang 12:00 (' + sel?.value + ')');
    const err = await h.waitFor(() => h.$('#f-phieu #f-err')?.textContent.trim());
    h.check(err === 'Giờ đến phải từ 12:00 tới 19:00' && !!h.$('#f-phieu [data-act="save"]')?.disabled, 'báo lỗi giờ, khoá Lưu (' + err + ')');
    h.noOverflow('(phiếu lượt ngoài giờ)'); h.strange();
    h.$('#f-phieu').closest('.sheet').querySelector('[data-act="close"]').click();
    await h.waitFor(() => !h.$('#f-phieu'));
  }
  const sau = (await store.visitsRange(T3, T3)).find((x) => x.id === sang.id);
  h.check(!!sau && sau.startMin === 600 && sau.durMin === 120 && sau.status === 'dat', 'lượt 10:00 giữ nguyên');

  // 3. Ngày thường không có lượt ngoài giờ: trục giữ giờ chung
  await h.go('#/bang?date=' + T4);
  await h.waitFor(() => ticks()[0] === '08:00');
  const t4 = ticks();
  h.check(t4[0] === '08:00' && t4[t4.length - 1] === '23:00', 'ngày thường: trục giờ chung 08:00 → 23:00 (' + t4[0] + ' → ' + t4[t4.length - 1] + ')');

  // 4. Lịch ngày 22/11: lưới thấy đủ 2 lượt, hàng đầu 10:00
  await h.go('#/lich?d=' + T3);
  await h.waitFor('.grid-view');
  h.check(!!h.$(`.grid-view [data-booking="${sang.bookingId}"]`) && !!h.$(`.grid-view [data-booking="${toi.bookingId}"]`), 'Lịch: lưới thấy đủ 2 lượt');
  h.check(h.$('.grid-view .tcell')?.textContent.trim() === '10:00', 'Lịch: hàng giờ đầu 10:00 (' + h.$('.grid-view .tcell')?.textContent.trim() + ')');
  h.noOverflow('(Lịch nới hàng)'); h.strange();
}
