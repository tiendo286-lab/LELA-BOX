import { t, eq, done } from './t.mjs';
import { atMs } from '../docs/js/time.js';
import { holdMinutes, onlineSlots, availByKind, pickBox, suggestWalkIn, autoActions, checkBooking } from '../docs/js/rules.js';

const S = { open: '08:00', close: '23:00', holdMin: 180, freeMin: 180, graceMin: 10, lateMin: 15, perBox: 3, moveBeforeMin: 15 };
const D = '2026-11-19', D2 = '2026-11-20';
const NOW = atMs(D, 872); // 14:32
const WIN = ['b1', 'b2', 'b7', 'b8'];
const mkBoxes = () => Array.from({ length: 12 }, (_, i) => ({ id: 'b' + (i + 1), name: 'Box ' + (i + 1), active: true, sort: i + 1, floor: i < 6 ? 1 : 2, window: WIN.includes('b' + (i + 1)) }));
const boxes = mkBoxes();
const dat = (id, box, startMin, durMin = 180, date = D) => ({ id, bookingId: 'k' + id, boxId: box, customerId: 'c1', status: 'dat', date, startMin, durMin, inAt: null, outAt: null, people: 1 });
const ngoi = (id, box, inMin, durMin = 180) => ({ id, bookingId: null, boxId: box, customerId: null, status: 'ngoi', date: D, startMin: null, durMin, inAt: atMs(D, inMin), outAt: null, people: 1 });
const ctx = (visits, extra = {}) => ({ settings: S, boxes, customers: [], visits, now: NOW, ignoreVisitIds: [], ...extra });
const others = (except, make) => boxes.filter((b) => !except.includes(b.id)).map((b, i) => make(b.id, i));

await t('holdMinutes cắt theo giờ đóng cửa', () => eq([holdMinutes(1200, S), holdMinutes(1260, S), holdMinutes(840, S)], [180, 120, 180]));

await t('onlineSlots hôm nay bỏ mốc chưa đủ 30 phút', () => {
  const x = onlineSlots(D, ctx([]));
  eq([x[0], x[x.length - 1], x.length], [915, 1320, 28]);
});
await t('onlineSlots ngày mai đủ 08:00–22:00', () => {
  const x = onlineSlots(D2, ctx([]));
  eq([x[0], x[x.length - 1], x.length], [480, 1320, 57]);
});

await t('availByKind trống hết', () => eq(availByKind(D2, 600, ctx([])), [
  { floor: 1, window: true, left: 2 }, { floor: 1, window: false, left: 4 },
  { floor: 2, window: true, left: 2 }, { floor: 2, window: false, left: 4 }]));
await t('availByKind khách vãng lai giữ 3 giờ', () => {
  const v = [ngoi('n1', 'b1', 780)];
  eq([availByKind(D, 900, ctx(v))[0].left, availByKind(D, 960, ctx(v))[0].left], [1, 2]);
});
await t('availByKind bỏ loại không có box', () => {
  const bx = mkBoxes().map((b) => ({ ...b, window: false }));
  eq(availByKind(D2, 600, ctx([], { boxes: bx })), [{ floor: 1, window: false, left: 6 }, { floor: 2, window: false, left: 6 }]);
});

await t('pickBox chọn box khít nhất', () => eq(pickBox(D, 900, 180, { floor: 1, window: true }, ctx([dat('v1', 'b1', 720)])), 'b1'));
await t('pickBox hết loại → null', () => eq(pickBox(D, 900, 180, { floor: 1, window: true }, ctx([dat('v1', 'b1', 840), dat('v2', 'b2', 840)])), null));
await t('pickBox hết loại + fallback → cửa sổ tầng khác', () => eq(pickBox(D, 900, 180, { floor: 1, window: true }, ctx([dat('v1', 'b1', 840), dat('v2', 'b2', 840)]), true), 'b7'));

await t('suggestWalkIn box trống lâu nhất', () => {
  const v = [dat('x3', 'b3', 1140), ...others(['b3'], (id, i) => (i % 2 ? dat('d' + id, id, 960) : ngoi('n' + id, id, 800)))];
  eq(suggestWalkIn(ctx(v)), { boxId: 'b3', freeUntilMin: 1140 });
});
await t('suggestWalkIn hết box → null', () => eq(suggestWalkIn(ctx(boxes.map((b) => ngoi('n' + b.id, b.id, 800)))), null));

await t('autoActions nhả khi quá 15 phút', () => eq(autoActions(ctx([dat('v1', 'b1', 855)])), [{ type: 'nha', visitId: 'v1' }]));
await t('autoActions chưa quá 15 phút → không làm gì', () => eq(autoActions(ctx([dat('v1', 'b1', 860)])), []));
await t('autoActions chuyển khi box còn khách', () => eq(autoActions(ctx([ngoi('n1', 'b1', 690), dat('v1', 'b1', 885)])), [{ type: 'chuyen', visitId: 'v1', toBoxId: 'b2' }]));
await t('autoActions hết box → kẹt', () => {
  const v = [ngoi('n1', 'b1', 690), dat('v1', 'b1', 885), ...others(['b1'], (id) => ngoi('n' + id, id, 800))];
  eq(autoActions(ctx(v)), [{ type: 'ket', visitId: 'v1' }]);
});
await t('autoActions box tạm ngừng → chuyển', () => {
  const bx = mkBoxes().map((b) => (b.id === 'b2' ? { ...b, active: false } : b));
  eq(autoActions(ctx([dat('v1', 'b2', 880)], { boxes: bx })), [{ type: 'chuyen', visitId: 'v1', toBoxId: 'b1' }]);
});

const input = (o = {}) => ({ name: 'Minh', phone: '0987654321', date: D, startMin: 900, durMin: 180, people: 1, boxIds: ['b3'], ...o });
await t('checkBooking bước 15 phút hợp lệ', () => eq(checkBooking(input({ startMin: 915 }), ctx([])).error, null));
await t('checkBooking lệch bước 15', () => eq(checkBooking(input({ startMin: 910 }), ctx([])).error, 'Giờ phải theo bước 15 phút'));
await t('checkBooking đặt 21:00 cắt còn 120 phút', () => eq(checkBooking(input({ startMin: 1260 }), ctx([])), { error: null, warn: null, durMin: 120 }));
await t('checkBooking nhân viên ghi 5 giờ → giữ tối đa 3 giờ (anh Tiến 03/12)', () => eq(checkBooking(input({ startMin: 900, durMin: 300 }), ctx([])).durMin, 180));
await t('checkBooking sau 22:00 bị chặn', () => eq(checkBooking(input({ startMin: 1335 }), ctx([])).error, 'Giờ đến phải từ 08:00 tới 22:00'));

// Đợt 3: giờ của từng ngày (D2 nghỉ, 21/11 giờ riêng 14:00–20:00, 22/11 rộng 06:00–23:30, hôm nay đóng 20:00)
const S3 = { ...S, specialDays: [
  { date: D, closed: false, open: '08:00', close: '20:00', note: '' },
  { date: D2, closed: true, open: null, close: null, note: 'Nghỉ' },
  { date: '2026-11-21', closed: false, open: '14:00', close: '20:00', note: '' },
  { date: '2026-11-22', closed: false, open: '06:00', close: '23:30', note: '' },
] };
const c3 = (visits) => ctx(visits, { settings: S3 });
const ends = (xs) => [xs[0], xs[xs.length - 1], xs.length];
await t('onlineSlots ngày nghỉ → không có mốc', () => eq(onlineSlots(D2, c3([])), []));
await t('onlineSlots ngày giờ riêng 14:00–20:00 → 14:00 … 19:00', () => eq(ends(onlineSlots('2026-11-21', c3([]))), [840, 1140, 21]));
await t('onlineSlots ngày rộng 06:00–23:30 → 06:00 … 22:30', () => eq(ends(onlineSlots('2026-11-22', c3([]))), [360, 1350, 67]));
await t('availByKind ngày đóng 20:00 không vướng lượt bắt đầu 20:00', () => eq(availByKind('2026-11-21', 1080, c3([dat('x', 'b1', 1200, 180, '2026-11-21')])).find((k) => k.floor === 1 && k.window).left, 2));
await t('pickBox tính khoảng trống tới giờ đóng của ngày', () => eq(pickBox('2026-11-21', 1020, 60, { floor: 1, window: true }, c3([dat('y', 'b2', 1260, 180, '2026-11-21')])), 'b1'));
await t('suggestWalkIn hôm nay đóng 20:00 → trống tới 20:00', () => eq(suggestWalkIn(c3([])).freeUntilMin, 1200));

done();
