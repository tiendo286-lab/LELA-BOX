// Bảng box theo giờ lúc 14:32 với dữ liệu mẫu:
// Box 2 ngồi 2g10 · Box 3 ngồi 2g52 (còn 8 phút) · Box 6 ngồi 3g20 (quá giờ) · Box 7 đặt 14:00 (trễ 32' → web tự nhả) · Box 4+5 đặt 16:30
// Hôm nay mặc định thu gọn giờ đã qua (từ 11:00) → đọc trục giờ đang vẽ từ nhãn giờ đầu / cuối
const NOW = 872;
const mOf = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export default async function (h) {
  await h.go('#/bang');
  await h.waitFor('.lane[data-box]');
  const lane = (id) => h.$(`.lane[data-box="${id}"]`);
  const bar = (id, k) => h.$(`.lane[data-box="${id}"] .bar.k-${k}`);
  // Bấm vào chỗ trống của một dòng ở phút m
  const clickAt = async (id, m) => {
    const el = lane(id), r = el.getBoundingClientRect(), tk = h.$$('.tick').map((e) => mOf(e.textContent.trim()));
    const OPEN = tk[0], CLOSE = tk[tk.length - 1];
    const x = r.left + r.width * (m - OPEN) / (CLOSE - OPEN);
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: r.top + r.height / 2 }));
    await h.settle();
  };

  h.check(h.$$('.lane[data-box]').length === 12, 'có 12 dòng box');
  h.check(h.has('Tầng 1') && h.has('Tầng 2'), 'chia Tầng 1 / Tầng 2');
  h.check(h.has('3 box có khách · 9 trống'), 'tóm tắt 3 box có khách · 9 trống');
  h.check(!h.$('nav.tabs a[href="#/lich"]'), 'bỏ tab Lịch khỏi menu');
  h.check(!!bar('b2', 'sit') && !!bar('b2', 'left'), 'Box 2 xanh + nét đứt phần còn lại');
  h.check(!!bar('b3', 'warn'), 'Box 3 cam (còn 8 phút)');
  h.check(!!bar('b6', 'over'), 'Box 6 đỏ quá giờ');
  h.check(bar('b4', 'book')?.textContent.includes('Khách mẫu'), 'Box 4 thanh đặt có tên khách');
  h.check(!!bar('b7', 'gone'), 'Box 7 tự nhả → thanh đỏ');
  h.check(h.has('Box 7 tự nhả lúc 14:32'), 'nhắc tự nhả');
  h.check(!h.has('chưa gọi món'), 'không nhắc gọi món khi ẩn tính tiền');
  h.check(!!h.$('.now-line'), 'có vạch bây giờ');
  h.check(!h.$('.bar.k-hint'), 'bỏ thanh gợi ý vàng (ô trắng là trống)');
  h.check(h.has('Trống: bấm để cho khách vào'), 'chú thích: ô trắng là trống');
  // Chữ 2 dòng: tên / giờ · kênh
  h.check(bar('b4', 'book')?.querySelector('b')?.textContent === 'Khách mẫu 2' && bar('b4', 'book')?.querySelector('small')?.textContent.startsWith('16:30'), 'thanh đặt 2 dòng: tên / 16:30 · kênh');
  h.check(bar('b2', 'sit')?.querySelector('small')?.textContent.startsWith('vào 12:22'), 'thanh đang ngồi dòng dưới: vào 12:22');
  // Thanh hẹp (Box 7 tự nhả 15 phút): chữ hiện bên cạnh
  const side7 = h.$('.lane[data-box="b7"] .bar-side');
  h.check(bar('b7', 'gone')?.classList.contains('narrow') && side7 && !side7.hidden && side7.textContent.includes('Tự nhả'), 'thanh hẹp: chữ "Tự nhả" hiện bên cạnh');
  h.check(h.$('.lane[data-box="b4"] .bar-side')?.hidden, 'thanh đủ rộng: không hiện nhãn bên cạnh');
  // Hôm nay thu gọn giờ đã qua: bắt đầu 11:00 (14:32 − 3 tiếng), có nút Cả ngày
  h.check(h.$('.tick')?.textContent.trim() === '11:00' && !h.$('#bb-range').hidden, 'Hôm nay: trục giờ bắt đầu 11:00');
  await h.click('[data-full="1"]');
  h.check(h.$('.tick')?.textContent.trim() === '08:00' && h.$('[data-full="1"]').classList.contains('on'), 'bấm Cả ngày → từ 08:00');
  await h.click('[data-full="0"]');
  h.check(h.$('.tick')?.textContent.trim() === '11:00', 'bấm lại → thu gọn từ 11:00');
  if (innerWidth <= 500) {
    const g = h.$('.grid-scroll'), ln = h.$('.lane');
    h.check(ln.offsetWidth >= 12 * 120 - 2, 'điện thoại: mỗi giờ rộng 120px (' + ln.offsetWidth + ')');
    h.check(g.scrollLeft > 0, 'điện thoại: tự cuộn tới giờ hiện tại (' + g.scrollLeft + ')');
    const nl = h.$('.now-line').getBoundingClientRect(), gr = g.getBoundingClientRect();
    h.check(nl.left > gr.left && nl.left < gr.right, 'điện thoại: thấy vạch bây giờ trong khung');
  }
  // Số lượt đặt dưới mỗi ngày
  h.check(/^\d+ đặt$/.test(h.$('[data-date="2026-11-19"] small')?.textContent || ''), 'ô Hôm nay ghi số lượt đặt (' + h.$('[data-date="2026-11-19"] small')?.textContent + ')');

  // Khách vào (không đặt trước): nút Khách vào, chọn box nào cũng được
  const sug = h.$('#btn-walk');
  h.check(sug && sug.textContent.includes('Khách vào') && sug.textContent.includes('Box 1'), 'nút Khách vào, gợi ý Box 1 (trống lâu nhất, số nhỏ nhất)');
  await h.click('#btn-walk');
  h.check(h.$('.sheet .wpick.on')?.textContent.includes('Box 1'), 'khung Khách vào chọn sẵn Box 1');
  const picks = h.$$('.sheet .wpick').map((e) => e.dataset.alt);
  h.check(picks.includes('b4') && picks.includes('b9') && !picks.includes('b2') && !picks.includes('b6'), 'lưới box: có box trống, không có box đang ngồi');
  h.check(h.$('.sheet .wpick[data-alt="b4"]')?.textContent.includes('Có khách đặt'), 'box có lượt đặt sau ghi Có khách đặt');
  await h.click('.sheet .wpick[data-alt="b9"]');
  h.check(h.$('.sheet .wpick.on')?.textContent.includes('Box 9'), 'bấm Box 9 → chọn Box 9');
  await h.click('.sheet .wpick[data-alt="b1"]');
  await h.fill('.sheet select[name="people"]', '2');
  await h.clickText('Khách vào', '.sheet button');
  h.check(!!bar('b1', 'sit'), 'Box 1 có thanh xanh mới');
  h.check(!h.$('#btn-walk').textContent.includes('Box 1'), 'gợi ý đổi sang box khác');

  // Bấm chỗ trống giờ hiện tại ở box có lượt đặt sau: cảnh báo nhưng vẫn cho vào
  await clickAt('b4', NOW + 3);
  h.check(h.$('.sheet')?.textContent.includes('có khách đặt 16:30'), 'cảnh báo Box 4 có khách đặt 16:30');
  await h.clickText('Khách vào', '.sheet button');
  h.check(!!bar('b4', 'sit'), 'vẫn cho khách vào Box 4');

  // Bấm chỗ trống giờ sau → phiếu đặt sẵn box + giờ (làm tròn 15 phút)
  await clickAt('b9', 1145);
  await h.waitFor('.sheet #f-phieu');
  h.check(h.$$('.sheet .bx.busy').some((e) => e.textContent.includes('Có khách giờ này')) && h.$('.sheet .bx.on')?.textContent.includes('Box 9'), 'ô box: bận ghi Có khách giờ này, box đã chọn tô đậm');
  h.check(h.$('.sheet select[name="start"]')?.value === '1140' && h.$('.sheet input[name="box"][value="b9"]')?.checked, 'phiếu đặt sẵn Box 9, 19:00');
  const opts = () => h.$$('.sheet select[name="start"] option').map((o) => o.value);
  h.check(opts()[0] === '885' && !opts().includes('870'), 'hôm nay (14:32): giờ đến bắt đầu 14:45, không hiện giờ đã qua');
  await h.fill('.sheet select[name="date"]', '2026-11-20');
  h.check(opts()[0] === '480' && opts().includes('1140'), 'ngày mai: hiện đủ giờ từ 08:00');
  await h.click('.sheet [data-act="close"]');

  // Bấm thanh đặt → khung lượt, Khách vào
  await h.click(bar('b5', 'book'));
  h.check(h.$('.sheet')?.textContent.includes('Khách mẫu'), 'khung lượt đặt có tên khách');
  h.check(h.$('.sheet .st-badge')?.textContent.trim() === 'Đã đặt', 'khung lượt đặt có nhãn Đã đặt');
  await h.clickText('Khách vào', '.sheet button');
  h.check(!!bar('b5', 'sit'), 'khách đặt Box 5 đã vào');

  // Đổi box
  await h.click(bar('b5', 'sit'));
  h.check(h.$('.sheet .st-badge')?.textContent.trim() === 'Đang ngồi', 'khung đang ngồi có nhãn Đang ngồi');
  await h.clickText('Đổi box', '.sheet button');
  await h.click('.sheet [data-move="b8"]');
  h.check(!!bar('b8', 'sit') && !bar('b5', 'sit'), 'đổi khách từ Box 5 sang Box 8');

  // Khách về ở box quá giờ (đang ẩn tính tiền: không có Gọi món / Thanh toán)
  await h.click(bar('b6', 'over'));
  h.check(!h.$('.sheet [data-act="order"]') && !h.$('.sheet [data-act="pay"]'), 'không có nút Gọi món / Thanh toán');
  await h.clickText('Khách về', '.sheet button');
  h.check(h.$('.sheet')?.textContent.includes('đã ngồi 3g20'), 'hỏi lại: đã ngồi 3g20');
  await h.click('.sheet [data-act="out-ok"]');
  h.check(!bar('b6', 'over') && !!bar('b6', 'done'), 'Box 6 về → thanh xám');

  // Đã xem nhắc
  const before = h.$$('.nhac-item').length;
  await h.click('.nhac-item[data-key^="tu_nha:"] [data-act="seen"]');
  h.check(!h.$('.nhac-item[data-key^="tu_nha:"]') && h.$$('.nhac-item').length === before - 1, 'Đã xem ẩn nhắc');

  // Xem ngày mai: không có vạch bây giờ, không có gợi ý
  await h.click('[data-date="2026-11-20"]');
  h.check(!h.$('.now-line') && !h.$('#bb-range:not([hidden])') && h.$('.tick')?.textContent.trim() === '08:00', 'ngày khác: không vạch bây giờ, xem cả ngày từ 08:00');
  const sc = h.$('.grid-scroll');
  if (innerWidth <= 500) h.check(sc && sc.scrollWidth > sc.clientWidth, 'điện thoại: lưới cuộn ngang trong khung');

  // Đủ 7 ngày: Hôm nay + 6 ngày sau, một hàng (điện thoại cuộn ngang trong khung)
  const days = h.$$('[data-date]').map((e) => e.dataset.date);
  h.check(days.length === 7 && days[0] === '2026-11-19' && days[6] === '2026-11-25', 'hàng nút đủ 7 ngày: 19/11 → 25/11 (' + days.join(',') + ')');
  h.check(h.$('[data-date="2026-11-19"] b')?.textContent.trim() === 'Hôm nay', 'nút đầu là Hôm nay');
  const tops = new Set(h.$$('#bb-days > *').map((e) => e.offsetTop));
  h.check(tops.size === 1, 'nút ngày nằm trên một hàng');
  h.noOverflow('(hàng 7 ngày)');

  // Xem lịch sử: nút Ngày trước
  h.check(!!h.$('#bb-prev'), 'có nút xem ngày trước');
  await h.click('[data-date="2026-11-19"]');
  await h.click('#bb-prev');
  h.check(h.has('Thứ 4, 18/11: 4 lượt đã về · 0 không đến'), 'hôm qua: tóm tắt 4 lượt đã về · 0 không đến');
  h.check(h.$$('.bar.k-done').length === 4, 'hôm qua: 4 thanh xám Đã về');
  h.check(!h.$('.now-line') && !h.$('.bar.k-sit'), 'ngày đã qua: không vạch bây giờ, không thanh đang ngồi');
  const chip = h.$('#bb-days .day.on');
  h.check(chip && chip.textContent.includes('18/11') && chip.nextElementSibling?.dataset.date === '2026-11-19', 'ngày đã qua tô đậm, đứng ngay trước Hôm nay');
  if (innerWidth <= 500) { const r = h.$('#bb-prev').getBoundingClientRect(), bx = h.$('#bb-days').getBoundingClientRect(); h.check(r.left >= bx.left - 1 && r.right <= bx.right + 1, 'điện thoại: nút Ngày trước vẫn thấy khi xem ngày đã qua'); }
  await h.click('#bb-prev'); await h.click('#bb-prev');
  h.check(h.has('Thứ 2, 16/11: 4 lượt đã về · 1 không đến'), '16/11: 4 lượt đã về · 1 không đến');
  h.check(!!bar('b9', 'gone'), '16/11: Box 9 không đến → thanh đỏ');
  // Bấm chỗ trống ngày đã qua: không mở phiếu, báo đã qua
  await clickAt('b5', 720);
  h.check(!h.$('.sheet') && h.has('Ngày này đã qua'), 'bấm chỗ trống ngày đã qua: báo Ngày này đã qua, không mở phiếu');
  // Bấm thanh Đã về: vẫn mở khung xem lượt
  await h.click(bar('b1', 'done'));
  h.check(h.$('.sheet')?.textContent.includes('Vào 09:00'), 'bấm thanh Đã về mở khung xem lượt');
  await h.click('.sheet [data-act="close"]');
  // Ghi phiếu khi xem ngày đã qua → phiếu ngày hôm nay
  await h.click('#btn-new');
  await h.waitFor('.sheet #f-phieu');
  h.check(h.$('.sheet select[name="date"]')?.value === '2026-11-19', 'Ghi phiếu khi xem ngày đã qua → phiếu hôm nay');
  await h.click('.sheet [data-act="close"]');
  // Ô chọn ngày cho chọn ngày quá khứ
  await h.fill('#bb-date', '2026-11-13');
  h.check(h.has('Thứ 6, 13/11: 4 lượt đã về · 1 không đến'), 'chọn ngày 13/11 trong ô Chọn ngày');
  h.check(!h.$('#bb-date').min, 'ô chọn ngày không chặn ngày quá khứ');
  await h.click('[data-date="2026-11-19"]');
  h.check(h.has('box có khách') && !!h.$('.now-line'), 'về Hôm nay: lại có vạch bây giờ');
  h.noOverflow(); h.strange();
}
