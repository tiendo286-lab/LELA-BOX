// Bảng box, phiếu, nhắc việc theo giờ của từng ngày (đợt 3). Đồng hồ giả 19/11/2026 14:32 (nhân viên).
// Ngày mai 20/11 nghỉ (ghi chú Nghỉ Tết), ngày kia 21/11 mở 14:00–20:00; cuối bài: hôm nay đóng 14:00 (sớm hơn bây giờ).
export default async function (h) {
  const store = window.__lela.store;
  const T = '2026-11-19', T1 = '2026-11-20', T2 = '2026-11-21';
  const asChu = async (fn) => { await store.login('u_chu'); try { await fn(); } finally { await store.login('u_a'); } };
  await asChu(async () => {
    await store.saveSpecialDay({ date: T1, closed: true, note: 'Nghỉ Tết' });
    await store.saveSpecialDay({ date: T2, closed: false, open: '14:00', close: '20:00', note: 'Sửa điện' });
  });
  const note = () => h.$('#day-note');
  const noteText = () => (note() && !note().hidden ? note().textContent.replace(/\s+/g, ' ').trim() : '');
  const warn = () => (h.$('#f-phieu #f-warn')?.textContent || '').trim();

  // Hôm nay (ngày thường): không có dòng ngày riêng
  await h.go('#/bang');
  await h.waitFor('#tl .lane');
  h.check(!noteText(), 'ngày thường: không có dòng ngày riêng');

  // 1. Ngày mai nghỉ: dòng Quán nghỉ ngày này + ghi chú; phiếu vẫn ghi được, có câu cảnh báo ngay khi chọn ngày
  await h.click('#btn-new');
  await h.waitFor('#f-phieu');
  h.check(!warn().includes('quán nghỉ'), 'phiếu hôm nay: chưa có câu ngày nghỉ');
  await h.fill('#f-phieu select[name="date"]', T1);
  await h.waitFor(() => warn().includes('Ngày này quán nghỉ'));
  h.check(warn().startsWith('Ngày này quán nghỉ (Nghỉ Tết), vẫn ghi phiếu được'), 'chọn ngày nghỉ: cảnh báo hiện ngay, chưa cần điền tên (' + warn() + ')');
  await h.click('.sheet [data-act="close"]');
  await h.go('#/bang?date=' + T1);
  await h.waitFor('#tl .lane');
  h.check(note()?.classList.contains('nghi') && noteText().includes('Quán nghỉ ngày này') && noteText().includes('Nghỉ Tết'), 'Bảng box ngày mai: Quán nghỉ ngày này · Nghỉ Tết (' + noteText() + ')');
  h.noOverflow('(ngày nghỉ)'); h.strange();
  await h.click('#btn-new');
  await h.waitFor('#f-phieu');
  h.check(warn().startsWith('Ngày này quán nghỉ (Nghỉ Tết), vẫn ghi phiếu được'), 'mở phiếu từ ngày nghỉ: có câu ngày nghỉ');
  await h.fill('#f-phieu input[name="name"]', 'Khách ngày nghỉ');
  await h.fill('#f-phieu input[name="phone"]', '0900000066');
  await h.fill('#f-phieu select[name="start"]', '720');
  await h.click('#f-phieu .bx input[value="b9"]');
  h.check(warn().startsWith('Ngày này quán nghỉ (Nghỉ Tết), vẫn ghi phiếu được') && !h.$('#f-phieu [data-act="save"]')?.disabled, 'đủ thông tin: câu ngày nghỉ vẫn đứng đầu, nút Đặt bấm được');
  h.noOverflow('(phiếu ngày nghỉ)');
  await h.click('#f-phieu [data-act="save"]');
  await h.waitFor(() => !h.$('#f-phieu'));
  const got = (await store.visitsRange(T1, T1)).find((v) => v.boxId === 'b9' && v.status === 'dat');
  h.check(!!got && got.startMin === 720, 'nhân viên ghi phiếu ngày nghỉ được (Box 9, 12:00)');

  // 2. Ngày kia 14:00–20:00: thanh giờ và mốc giờ phiếu theo giờ riêng
  await h.go('#/bang?date=' + T2);
  await h.waitFor('#tl .lane');
  h.check(note() && !note().classList.contains('nghi') && noteText().includes('Giờ riêng ngày này: 14:00 – 20:00') && noteText().includes('Sửa điện'), 'Bảng box ngày kia: Giờ riêng ngày này: 14:00 – 20:00 · Sửa điện (' + noteText() + ')');
  const ticks = h.$$('#tl .tl-axis .tick').map((x) => x.textContent.trim());
  h.check(ticks[0] === '14:00' && ticks[ticks.length - 1] === '20:00', 'thanh giờ từ 14:00 tới 20:00 (' + ticks.join(' ') + ')');
  h.noOverflow('(ngày giờ riêng)'); h.strange();
  await h.click('#btn-new');
  await h.waitFor('#f-phieu');
  const opts = h.$$('#f-phieu select[name="start"] option').map((o) => o.textContent.trim());
  h.check(opts[0] === '14:00' && opts[opts.length - 1] === '19:00', 'mốc giờ phiếu từ 14:00 tới 19:00 (' + opts[0] + ' … ' + opts[opts.length - 1] + ')');
  h.check(!warn().includes('quán nghỉ'), 'ngày giờ riêng: không có câu ngày nghỉ');
  await h.click('.sheet [data-act="close"]');

  // 3. Hôm nay đóng 14:00, bây giờ 14:32, còn khách ngồi → dải nhắc "chưa bấm Khách về"
  await asChu(() => store.saveSpecialDay({ date: T, closed: false, open: '08:00', close: '14:00', note: '' }));
  await h.go('#/khach'); await h.go('#/bang');
  await h.waitFor('#tl .lane');
  const nhac = await h.waitFor(() => h.$$('.nhac-text').map((x) => x.textContent).find((t) => t.includes('chưa bấm Khách về')), 6000);
  h.check(!!nhac, 'hôm nay đóng 14:00: dải nhắc có "chưa bấm Khách về" (' + (nhac || h.$$('.nhac-text').map((x) => x.textContent).join(' | ')) + ')');
  h.check(noteText().includes('Giờ riêng ngày này: 08:00 – 14:00'), 'Bảng box hôm nay: Giờ riêng ngày này: 08:00 – 14:00');
  h.noOverflow('(hôm nay đóng sớm)'); h.strange();
}
