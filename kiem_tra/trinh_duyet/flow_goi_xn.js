// Nhắc gọi xác nhận khách từng không đến (đợt 2, thiết kế 18/12/2026): dấu đỏ trên Bảng box, nút Đã gọi xác nhận, nhắc việc từ 2 tiếng trước giờ hẹn
// Dữ liệu mẫu lúc 14:32: Khách mẫu 6 đã 2 lần không đến (lịch sử) · Khách mẫu 1 có 1 lần không đến (Box 7 đặt 14:00 tự nhả) · Khách mẫu 2 chưa vắng, đặt Box 4 + 5 lúc 16:30
// Bài thử thêm: Khách mẫu 6 đặt Box 9 lúc 16:00 · Khách mẫu 1 đặt Box 10 lúc 18:00, rồi chỉnh đồng hồ sang 16:05
export default async function (h) {
  const clock = await import('/js/clock.js');
  const time = await import('/js/time.js');
  const store = window.__lela.store;
  const T = '2026-11-19';
  await h.go('#/bang');
  await h.waitFor('.lane[data-box]');
  await store.createBooking({ date: T, startMin: 960, durMin: 180, boxIds: ['b9'], people: 2, name: 'Khách mẫu 6', phone: '0900000006', channel: 'tiktok', note: '' });
  await store.createBooking({ date: T, startMin: 1080, durMin: 180, boxIds: ['b10'], people: 2, name: 'Khách mẫu 1', phone: '0900000001', channel: 'tiktok', note: '' });
  await h.go('#/khach'); await h.go('#/bang');   // vẽ lại bảng + dải nhắc
  await h.waitFor('.lane[data-box="b9"] .bar');
  const snap = await store.snapshot(T);
  const vid = (box) => (snap.visits.find((v) => v.boxId === box && v.date === T && v.status === 'dat') || {}).id;
  const nhacOf = (box) => h.$(`.nhac-item[data-key="goi_xn:${vid(box)}"]`);
  const nhacText = (box) => nhacOf(box)?.querySelector('.nhac-text')?.textContent.trim() || '';
  const barOf = (box) => h.$(`.lane[data-box="${box}"] .bar[data-visit="${vid(box)}"]`);
  const row = (box) => h.$(`.up-row[data-visit="${vid(box)}"]`);

  // Nhắc việc: Box 9 (16:00, còn dưới 2 tiếng) nhắc, chữ đúng, màu đỏ như nhắc trễ; Box 10 (18:00) chưa; Khách mẫu 2 không
  h.check(nhacText('b9').endsWith('Box 9 · 16:00: Khách mẫu 6 (0900 000 006) đã 2 lần không đến, gọi xác nhận'), 'nhắc Box 9 đúng chữ (' + nhacText('b9') + ')');
  const probe = document.createElement('div'); probe.style.background = 'var(--over)'; document.body.appendChild(probe);
  const red = getComputedStyle(probe).backgroundColor; probe.remove();
  h.check(nhacOf('b9')?.classList.contains('k-goi_xn') && getComputedStyle(nhacOf('b9')).backgroundColor === red, 'nhắc gọi xác nhận màu đỏ như nhắc trễ');
  h.check(!nhacOf('b10'), 'Box 10 (18:00) còn hơn 2 tiếng: chưa nhắc');
  h.check(!h.$$('.nhac-item').some((x) => x.textContent.includes('Khách mẫu 2')), 'Khách mẫu 2 chưa từng vắng: không nhắc');

  // Bảng giờ: chấm đỏ trên thanh lượt đặt của khách từng vắng (chưa gọi)
  h.check(!!barOf('b9')?.querySelector('.vang-dot'), 'thanh Box 9 có chấm đỏ');
  h.check(!!barOf('b10')?.querySelector('.vang-dot'), 'thanh Box 10 có chấm đỏ (khách từng vắng, chưa gọi)');
  h.check(!h.$('.lane[data-box="b4"] .vang-dot') && !h.$('.lane[data-box="b5"] .vang-dot'), 'thanh Box 4, 5 (khách chưa vắng) không có chấm');

  // Danh sách: dòng có dấu, dòng khách chưa vắng không có
  await h.click('#bb-view [data-view="list"]');
  h.check(row('b9')?.querySelector('.up-vang')?.textContent.trim() === 'Đã 2 lần không đến, gọi xác nhận', 'Danh sách: dòng Box 9 ghi Đã 2 lần không đến, gọi xác nhận');
  h.check(row('b10')?.querySelector('.up-vang')?.textContent.trim() === 'Đã 1 lần không đến, gọi xác nhận', 'Danh sách: dòng Box 10 ghi Đã 1 lần không đến, gọi xác nhận');
  h.check(!!row('b4') && !row('b4').querySelector('.up-vang'), 'Danh sách: dòng Box 4 không có dấu');
  h.noOverflow('(danh sách)'); h.strange();
  await h.click('#bb-view [data-view="grid"]');

  // Khung lượt đặt Box 9: dấu + nút; bấm nút → đóng khung, hết nhắc, hết chấm
  await h.click(barOf('b9'));
  h.check((h.$('.sheet .vang-mark')?.textContent || '').includes('Đã 2 lần không đến, gọi xác nhận') && !h.$('.sheet .vang-mark.ok'), 'khung Box 9: dấu Đã 2 lần không đến, gọi xác nhận');
  h.check(h.$('.sheet [data-act="called"]')?.textContent.trim() === 'Đã gọi xác nhận', 'khung Box 9: có nút Đã gọi xác nhận');
  h.noOverflow('(khung lượt đặt)');
  await h.click('.sheet [data-act="called"]');
  h.check(!h.$('.sheet-bg'), 'bấm Đã gọi xác nhận: đóng khung');
  h.check(!nhacOf('b9'), 'bấm Đã gọi xác nhận: hết nhắc Box 9');
  h.check(!!barOf('b9') && !barOf('b9').querySelector('.vang-dot'), 'thanh Box 9 hết chấm đỏ');
  await h.click(barOf('b9'));
  h.check(h.$('.sheet .vang-mark.ok')?.textContent.trim() === 'Đã gọi xác nhận lúc 14:32', 'mở lại khung: Đã gọi xác nhận lúc 14:32 (' + (h.$('.sheet .vang-mark')?.textContent.trim() || '') + ')');
  h.check(!h.$('.sheet [data-act="called"]'), 'mở lại khung: không còn nút Đã gọi xác nhận');
  const log9 = ((await store.snapshot(T)).visits.find((v) => v.id === vid('b9')).log || []).filter((l) => l.action === 'Đã gọi xác nhận');
  h.check(log9.length === 1 && log9[0].detail === 'Hẹn 16:00 · Box 9', 'nhật ký Box 9: 1 dòng Đã gọi xác nhận, Hẹn 16:00 · Box 9');
  await h.click('.sheet [data-act="close"]');
  await h.click('#bb-view [data-view="list"]');
  h.check(row('b9')?.querySelector('.up-vang.ok')?.textContent.trim() === 'Đã gọi xác nhận lúc 14:32', 'Danh sách: dòng Box 9 đổi thành Đã gọi xác nhận lúc 14:32');
  await h.click('#bb-view [data-view="grid"]');

  // Phiếu 2 box (Box 2 đang có khách ngồi + Box 11) lúc 16:15 của Khách mẫu 6 (người duyệt 19/12):
  // bấm dòng nhắc Box 2 → mở khung lượt đặt (có nút), không mở khung khách đang ngồi; bấm Đã gọi xác nhận MỘT lần → hết nhắc + hết chấm cả 2 box
  await store.createBooking({ date: T, startMin: 975, durMin: 120, boxIds: ['b2', 'b11'], people: 2, name: 'Khách mẫu 6', phone: '0900000006', channel: 'tiktok', note: '' });
  await h.go('#/khach'); await h.go('#/bang');
  await h.waitFor('.lane[data-box="b11"] .bar');
  const snap2 = await store.snapshot(T);
  const vid2 = (box) => (snap2.visits.find((v) => v.boxId === box && v.startMin === 975 && v.status === 'dat') || {}).id;
  const nhac2 = (box) => h.$(`.nhac-item[data-key="goi_xn:${vid2(box)}"]`);
  h.check(snap2.visits.some((v) => v.boxId === 'b2' && v.status === 'ngoi'), 'Box 2 đang có khách ngồi (dữ liệu mẫu)');
  h.check(!!nhac2('b2') && !!nhac2('b11'), 'phiếu 2 box: có nhắc ở Box 2 và Box 11');
  await h.click(nhac2('b2')?.querySelector('.nhac-text'));
  await h.waitFor('.sheet');
  h.check(!!h.$('.sheet [data-act="called"]'), 'bấm nhắc Box 2 (box đang có khách ngồi): mở khung lượt đặt có nút Đã gọi xác nhận (' + (h.$('.sheet h2, .sheet h3')?.textContent.trim() || 'không có khung') + ')');
  if (h.$('.sheet [data-act="called"]')) await h.click('.sheet [data-act="called"]');
  h.check(!nhac2('b2') && !nhac2('b11'), 'bấm một lần: hết nhắc cả Box 2 và Box 11');
  h.check(!!h.$(`.lane[data-box="b11"] .bar[data-visit="${vid2('b11')}"]`) && !h.$(`.lane[data-box="b11"] .bar[data-visit="${vid2('b11')}"] .vang-dot`), 'thanh Box 11 hết chấm đỏ');
  const snap3 = await store.snapshot(T), calls2 = (box) => ((snap3.visits.find((v) => v.id === vid2(box)) || {}).log || []).filter((l) => l.action === 'Đã gọi xác nhận');
  h.check(calls2('b2').length === 1 && calls2('b11').length === 1 && (calls2('b11')[0] || {}).detail === 'Hẹn 16:15 · Box 11', 'nhật ký: Box 2 và Box 11 mỗi box 1 dòng');
  if (h.$('.sheet-bg')) await h.click('.sheet [data-act="close"]');

  // 16:05: tới 2 tiếng trước 18:00 → nhắc Box 10; Box 9 đã gọi thì không nhắc lại
  clock.set(time.atMs(T, 965));
  await h.go('#/khach'); await h.go('#/bang');
  await h.waitFor('.lane[data-box]');
  h.check(nhacText('b10').endsWith('Box 10 · 18:00: Khách mẫu 1 (0900 000 001) đã 1 lần không đến, gọi xác nhận'), '16:05: nhắc Box 10 (' + nhacText('b10') + ')');
  h.check(!nhacOf('b9'), '16:05: Box 9 đã gọi → không nhắc lại');
  h.noOverflow(); h.strange();
}
