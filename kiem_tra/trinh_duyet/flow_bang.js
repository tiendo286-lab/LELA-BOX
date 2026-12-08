// Bảng box theo giờ lúc 14:32 với dữ liệu mẫu:
// Box 2 ngồi 2g10 · Box 3 ngồi 2g52 (còn 8 phút) · Box 6 ngồi 3g20 (quá giờ) · Box 7 đặt 14:00 (trễ 32' → web tự nhả) · Box 4+5 đặt 16:30
const OPEN = 480, CLOSE = 1380, NOW = 872;
export default async function (h) {
  await h.go('#/bang');
  await h.waitFor('.lane[data-box]');
  const lane = (id) => h.$(`.lane[data-box="${id}"]`);
  const bar = (id, k) => h.$(`.lane[data-box="${id}"] .bar.k-${k}`);
  // Bấm vào chỗ trống của một dòng ở phút m
  const clickAt = async (id, m) => {
    const el = lane(id), r = el.getBoundingClientRect();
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
  h.check(!!bar('b7', 'gone'), 'Box 7 tự nhả → thanh gạch');
  h.check(h.has('Box 7 tự nhả lúc 14:32'), 'nhắc tự nhả');
  h.check(!h.has('chưa gọi món'), 'không nhắc gọi món khi ẩn tính tiền');
  h.check(!!h.$('.now-line'), 'có vạch bây giờ');
  h.check(!!h.$('.bar.k-hint'), 'có thanh gợi ý vàng');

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
  h.check(!h.$('.now-line') && !h.$('.bar.k-hint'), 'ngày khác: không vạch bây giờ, không gợi ý');
  const sc = h.$('.grid-scroll');
  if (innerWidth <= 500) h.check(sc && sc.scrollWidth > sc.clientWidth, 'điện thoại: lưới cuộn ngang trong khung');
  h.noOverflow(); h.strange();
}
