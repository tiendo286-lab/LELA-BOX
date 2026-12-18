// Trang khách #/dat với ngày nghỉ / giờ riêng (đợt 3). Đồng hồ giả 19/11/2026 14:32 (khách, không đăng nhập).
// Ngày mai 20/11 nghỉ (Nghỉ Tết), ngày kia 21/11 mở 14:00–20:00 (Sửa điện). Trang mở từ trước khi quán đặt 22/11 nghỉ → đặt bị chặn.
export default async function (h) {
  // Sau restart() trang dùng kho mới: luôn lấy window.__lela.store lúc gọi (đừng giữ bản cũ)
  const store = () => window.__lela.store;
  const T = '2026-11-19', T1 = '2026-11-20', T2 = '2026-11-21', T3 = '2026-11-22';
  const asChu = async (fn) => { const s = store(); await s.login('u_chu'); try { await fn(s); } finally { await s.logout(); } };
  await asChu(async (s) => {
    await s.saveSpecialDay({ date: T1, closed: true, note: 'Nghỉ Tết' });
    await s.saveSpecialDay({ date: T2, closed: false, open: '14:00', close: '20:00', note: 'Sửa điện' });
  });
  await window.__lela.restart();
  const enter = async (phone) => {
    await h.go('#/dat');
    await h.waitFor('#dat-sdt');
    await h.fill('#dat-sdt', phone);
    await h.click('#dat-tiep');
    return h.waitFor('[data-day]');
  };
  const chip = (d) => h.$(`.dat-day[data-day="${d}"]`);
  const sel = () => h.$('.dat-day.on')?.dataset.day;
  const times = () => h.$$('[data-slot]').map((b) => b.textContent.trim());
  await enter('0987 654 321');

  // 1. Ngày mai nghỉ: thẻ mờ có chữ Nghỉ, bấm không đổi ngày đang chọn; dòng ghi chú dưới hàng ngày
  h.check(sel() === T, 'mở trang: chọn sẵn hôm nay (' + sel() + ')');
  h.check(chip(T1)?.classList.contains('nghi') && chip(T1)?.disabled && chip(T1)?.querySelector('small')?.textContent.trim() === 'Nghỉ', 'thẻ ngày mai: mờ, có chữ Nghỉ, không bấm được');
  await h.click(chip(T1));
  h.check(sel() === T, 'bấm thẻ ngày nghỉ: ngày đang chọn không đổi');
  const nghi = h.$$('.dat-nghi').map((x) => x.textContent.replace(/\s+/g, ' ').trim());
  h.check(nghi.length === 1 && nghi[0] === 'Nghỉ 20/11: Nghỉ Tết', 'dòng ghi chú ngày nghỉ (' + nghi.join(' | ') + ')');
  h.check(!h.$('.dat-gio-rieng'), 'hôm nay (giờ chung): không có dòng giờ riêng');
  h.noOverflow('(thẻ ngày nghỉ)'); h.strange();

  // 2. Ngày kia 14:00–20:00: mốc giờ 14:00 … 19:00, dòng Ngày này mở 14:00 – 20:00
  await h.click(chip(T2));
  h.check(sel() === T2, 'chọn ngày kia');
  const gr = (h.$('.dat-gio-rieng')?.textContent || '').replace(/\s+/g, ' ').trim();
  h.check(gr === 'Ngày này mở 14:00 – 20:00 · Sửa điện', 'dòng giờ riêng (' + gr + ')');
  await h.click('[data-period="0"]');
  h.check(times().length === 0 && h.has('Buổi này quán không mở'), 'buổi Sáng ngày giờ riêng: báo quán không mở (không phải "đã qua")');
  await h.click('[data-period="1"]');
  const chieu = times();
  await h.click('[data-period="2"]');
  const toi = times();
  h.check(chieu[0] === '14:00' && toi[toi.length - 1] === '19:00', 'mốc giờ từ 14:00 tới 19:00 (' + chieu[0] + ' … ' + toi[toi.length - 1] + ')');
  h.noOverflow('(ngày giờ riêng)'); h.strange();

  // 3. Trang mở từ trước: khách chọn 22/11 xong, quán mới đặt 22/11 nghỉ → bấm Đặt box thì báo Quán nghỉ ngày này, không tạo lượt
  await h.click(chip(T3));
  await h.click('[data-period="1"]');
  await h.click('[data-slot="900"]');
  await h.click('[data-kind="1-n"]');
  await h.fill('#dat-ten', 'Khách trang cũ');
  h.check(!h.$('#dat-go')?.disabled, 'đủ thông tin → nút Đặt box mở');
  await asChu((s) => s.saveSpecialDay({ date: T3, closed: true, note: '' }));
  await h.click('#dat-go');
  const err = await h.waitFor(() => h.$('.dat-bar-err')?.textContent.trim());
  h.check(err === 'Quán nghỉ ngày này' && !h.has('Đặt box thành công'), 'đặt vào ngày vừa nghỉ: báo Quán nghỉ ngày này (' + err + ')');
  await asChu(async (s) => { h.check(!(await s.visitsRange(T3, T3)).some((v) => v.status === 'dat'), 'không tạo lượt ngày 22/11'); });
  h.check(!!(await h.waitFor(() => chip(T3)?.classList.contains('nghi'))) && sel() !== T3, 'trang tự cập nhật: 22/11 thành Nghỉ, bỏ chọn ngày đó');
  h.noOverflow('(báo quán nghỉ)'); h.strange();

  // 4. Hôm nay cũng nghỉ: mở trang tự chọn ngày đầu tiên còn mở (bỏ qua hôm nay, ngày mai)
  await asChu((s) => s.saveSpecialDay({ date: T, closed: false, open: '08:00', close: '14:00', note: '' }));
  await window.__lela.restart();
  await enter('0911 222 333');
  h.check(sel() === T2, 'hôm nay hết giờ, ngày mai nghỉ → tự chọn 21/11 (' + sel() + ')');
  h.check(!chip(T) && chip(T1)?.disabled, 'hôm nay hết giờ: không có thẻ hôm nay; ngày mai vẫn hiện Nghỉ');
  h.noOverflow('(tự chọn ngày)'); h.strange();
}
