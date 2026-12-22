// Danh sách khách sắp đến trên trang Bảng box (nút chuyển Bảng giờ | Danh sách) — thiết kế 18/12/2026, đợt 1
// Dữ liệu mẫu lúc 14:32: Box 7 đặt 14:00 (đã tự nhả) · Box 4 + 5 Khách mẫu 2 đặt 16:30 · ngày mai Box 1 Khách mẫu 3 lúc 10:00
// Bài thử thêm: Box 9 lúc 15:00 (qua link, ghi chú dài) · Box 10 lúc 14:45, rồi chỉnh đồng hồ sang 14:52 (Box 10 trễ 7 phút)
export default async function (h) {
  const clock = await import('/js/clock.js');
  const time = await import('/js/time.js');
  const store = window.__lela.store;
  const T = '2026-11-19';
  await h.go('#/bang');
  await h.waitFor('.lane[data-box]');
  const note = 'Cần ổ cắm gần chỗ ngồi, nhóm mình mang 3 máy tính, có thể đến sớm 5 phút; nhờ quán để box gần cửa sổ nếu còn trống nhé';
  await store.createBooking({ date: T, startMin: 900, boxIds: ['b9'], people: 2, name: 'Khách gần', phone: '0900000099', channel: 'link', note });
  await store.createBooking({ date: T, startMin: 885, boxIds: ['b10'], people: 1, name: 'Khách trễ', phone: '0900000098' });
  clock.set(time.atMs(T, 892));   // 14:52
  await h.go('#/khach'); await h.go('#/bang');
  await h.waitFor('.lane[data-box]');

  const snap0 = await store.snapshot(T);
  const vid = (b) => (snap0.visits.find((v) => v.boxId === b && v.date === T && v.status === 'dat') || {}).id;
  const row = (b) => h.$(`.up-row[data-visit="${vid(b)}"]`);
  const viewBtn = (k) => h.$(`#bb-view [data-view="${k}"]`);
  const statusOf = async (id) => ((await store.snapshot(T)).visits.find((v) => v.id === id) || {}).status;

  h.check(viewBtn('grid')?.classList.contains('on') && !!viewBtn('list'), 'có nút Bảng giờ | Danh sách, mặc định Bảng giờ');
  h.check(h.$('#bb-list')?.hidden === true, 'mặc định: danh sách đang ẩn');
  await h.click('#bb-view [data-view="list"]');
  h.check(h.$('.bb-card')?.hidden === true && h.$('#bb-list')?.hidden === false, 'bấm Danh sách: ẩn bảng giờ, hiện danh sách');
  h.check(viewBtn('list')?.classList.contains('on') && viewBtn('list').textContent.trim() === 'Danh sách (4)', 'nút ghi Danh sách (4) (' + viewBtn('list')?.textContent.trim() + ')');
  h.check(h.$$('.up-row').map((r) => r.dataset.visit).join() === ['b10', 'b9', 'b4', 'b5'].map(vid).join(), 'xếp theo giờ: Box 10 14:45 · Box 9 15:00 · Box 4, Box 5 16:30');
  const gone7 = (snap0.visits.find((v) => v.boxId === 'b7' && v.date === T) || {}).id;
  h.check(!!gone7 && !h.$(`.up-row[data-visit="${gone7}"]`), 'không có Box 7 (đã tự nhả)');
  h.check(!h.$$('.up-row').some((r) => /Khách mẫu [345]/.test(r.textContent)), 'không có khách đang ngồi, không có khách ngày mai');

  // Dòng trễ, dòng sắp đến (in đậm), dòng thường
  h.check(row('b10')?.classList.contains('late') && row('b10').textContent.includes('trễ 7 phút'), 'Box 10 quá giờ hẹn: ghi trễ 7 phút');
  h.check(!row('b10')?.classList.contains('soon'), 'Box 10 trễ thì không tính là sắp đến');
  const lateTag = row('b10')?.querySelector('.up-time small');
  h.check(lateTag && lateTag.offsetHeight > 0 && lateTag.offsetHeight < 26, 'chữ "trễ 7 phút" nằm trên một dòng (cao ' + lateTag?.offsetHeight + 'px)');
  const r9 = row('b9');
  h.check(r9?.classList.contains('soon'), 'Box 9 trong 1 giờ tới: in đậm');
  h.check(r9?.textContent.includes('đặt qua link'), 'Box 9 ghi đặt qua link');
  h.check(r9?.querySelector('.bk-note')?.textContent.trim().startsWith('Cần ổ cắm'), 'Box 9 có ghi chú phiếu');
  h.check(!!r9?.querySelector('a[href="tel:0900000099"]'), 'Box 9 có số điện thoại bấm gọi');
  const r4 = row('b4'), m4 = r4?.querySelector('.up-meta')?.textContent || '';
  h.check(r4 && !r4.classList.contains('soon') && !r4.classList.contains('late'), 'Box 4 (16:30) không in đậm, không trễ');
  h.check(m4.includes('Box 4') && m4.includes('3 người') && m4.includes('nhân viên ghi'), 'Box 4: Box 4 · 3 người · nhân viên ghi (' + m4 + ')');
  h.check(r4?.textContent.includes('Khách mẫu 2') && r4.textContent.includes('16:30'), 'Box 4: tên khách và giờ hẹn');
  h.noOverflow('(danh sách)'); h.strange();

  // Máy nhớ lựa chọn
  await h.go('#/khach'); await h.go('#/bang');
  await h.waitFor('.up-row');
  h.check(viewBtn('list')?.classList.contains('on') && h.$('#bb-list')?.hidden === false, 'mở lại trang: vẫn ở Danh sách');

  // Khách vào ở một box của phiếu 2 box: box kia vẫn còn.
  // Máy chủ trả lời chậm (giả 400ms) mà nhân viên bấm đúp: chỉ gửi 1 lần, không hiện báo lỗi đỏ
  const realIn = store.checkIn, pend = []; let inCalls = 0;
  store.checkIn = (...a) => { inCalls++; const p = h.sleep(400).then(() => realIn.apply(store, a)); pend.push(p); return p; };
  const inBtn = row('b5')?.querySelector('[data-up-in]');
  inBtn?.click(); inBtn?.click();
  await h.sleep(50); await Promise.allSettled(pend); await h.settle();
  store.checkIn = realIn;
  h.check(inCalls === 1, 'bấm đúp Khách vào khi máy chủ chậm: chỉ gửi 1 lần (gửi ' + inCalls + ' lần)');
  h.check(!h.$('#toasts .toast.err'), 'bấm đúp Khách vào: không hiện báo lỗi đỏ' + (h.$('#toasts .toast.err') ? ' (' + h.$('#toasts .toast.err').textContent + ')' : ''));
  h.check(!row('b5') && !!row('b4'), 'Khách vào Box 5: dòng Box 5 mất, dòng Box 4 còn');
  h.check(await statusOf(vid('b5')) === 'ngoi', 'Box 5 đã ghi khách vào');

  // Không đến: hỏi lại bằng khung (bảng tự cập nhật không xoá câu hỏi)
  await h.click(row('b10')?.querySelector('[data-up-noshow]'));
  const ask = h.$('.sheet')?.textContent || '';
  h.check(!!h.$('.sheet-bg') && ask.includes('Box 10') && ask.includes('Không đến'), 'bấm Không đến: mở khung hỏi lại');
  await h.click('.sheet [data-act="noshow-ok"]');
  h.check(!row('b10'), 'xác nhận Không đến: dòng Box 10 mất');
  h.check(await statusOf(vid('b10')) === 'vang', 'Box 10 đã ghi không đến');

  // Bấm vào dòng: mở khung lượt đặt như bấm thanh trên bảng
  await h.click(row('b4')?.querySelector('.up-who b'));
  h.check(h.$('.sheet .st-badge')?.textContent.trim() === 'Đã đặt', 'bấm dòng Box 4: mở khung lượt đặt');
  await h.click('.sheet [data-act="close"]');

  // Ngày mai: chỉ xem và gọi
  await h.click('[data-date="2026-11-20"]');
  h.check(viewBtn('list')?.classList.contains('on') && h.$('#bb-list')?.hidden === false, 'đổi ngày: vẫn ở Danh sách');
  const rows20 = h.$$('.up-row');
  h.check(rows20.length === 1 && rows20[0].textContent.includes('Khách mẫu 3') && rows20[0].textContent.includes('10:00'), 'ngày mai: 1 dòng Khách mẫu 3 lúc 10:00');
  h.check(!h.$('#bb-list [data-up-in]') && !h.$('#bb-list [data-up-noshow]') && !h.$('.up-row.soon') && !h.$('.up-row.late'), 'ngày khác hôm nay: không có nút Khách vào / Không đến, không in đậm, không trễ');
  await h.click('[data-date="2026-11-22"]');
  h.check(h.$('.up-empty')?.textContent.trim() === 'Không có lượt đặt nào đang chờ khách đến.', 'ngày không có lượt: ghi Không có lượt đặt nào đang chờ khách đến.');

  // 22/12: ghi chú có đường link dài liền (dán từ TikTok) xuống dòng trong khung, không tràn / bị cắt trên điện thoại
  const url = 'https://www.tiktok.com/@lela.working.box.coffee.haiphong/video/7311234567890123456?is_from_webapp=1&sender_device=pc';
  await store.createBooking({ date: '2026-11-22', startMin: 600, durMin: 120, boxIds: ['b2'], people: 1, name: 'Khách link dài', phone: '0900000066', note: url });
  await h.click('[data-date="2026-11-21"]'); await h.click('[data-date="2026-11-22"]');
  const nEl = h.$('.up-row .bk-note'), rEl = nEl?.closest('.up-row');
  const nr = nEl?.getBoundingClientRect(), rr = rEl?.getBoundingClientRect();
  h.check(!!nEl && nEl.textContent.includes('tiktok.com') && nEl.scrollWidth <= nEl.clientWidth + 1 && nr.right <= rr.right + 1,
    `ghi chú link dài: xuống dòng trong dòng, không tràn (chữ ${nEl?.scrollWidth}/${nEl?.clientWidth}, mép ${Math.round(nr?.right)}/${Math.round(rr?.right)})`);
  h.noOverflow('(ghi chú link dài)');

  // Về hôm nay, chuyển lại Bảng giờ: thanh vẽ đúng
  await h.click('[data-date="2026-11-19"]');
  await h.click('#bb-view [data-view="grid"]');
  h.check(h.$('.bb-card')?.hidden === false && h.$('#bb-list')?.hidden === true, 'bấm Bảng giờ: hiện lại bảng, ẩn danh sách');
  h.check((h.$('.lane[data-box="b4"] .bar.k-book')?.offsetWidth || 0) > 40, 'Bảng giờ: thanh Box 4 vẽ đủ rộng (' + h.$('.lane[data-box="b4"] .bar.k-book')?.offsetWidth + ')');
  h.noOverflow(); h.strange();
}
