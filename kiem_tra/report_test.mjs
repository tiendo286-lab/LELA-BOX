import { t, eq, done } from './t.mjs';
import { atMs } from '../docs/js/time.js';
import { dailyCounts, totals, peakGrid, extraList, revenueDaily, itemSales, extraMoney, discountSummary, occupancy, prevRange } from '../docs/js/report.js';

const S = { open: '08:00', close: '23:00', holdMin: 180, freeMin: 180, graceMin: 10, lateMin: 15, perBox: 3 };
const ve = (id, date, inMin, mins, bookingId = null) => ({ id, bookingId, boxId: 'b1', status: 've', date, startMin: null, durMin: 180, inAt: atMs(date, inMin), outAt: atMs(date, inMin + mins), minutes: mins, people: 1 });
const V = [
  ve('a', '2026-11-16', 540, 120, 'k1'),      // T2 09:00–11:00, đặt trước
  ve('b', '2026-11-16', 600, 241),             // T2 10:00–14:01, vãng lai, +2 giờ
  ve('c', '2026-11-23', 540, 60),              // T2 tuần sau 09:00–10:00
  { id: 'd', bookingId: 'k2', boxId: 'b2', status: 'vang', date: '2026-11-16', startMin: 900, durMin: 180 },
  { id: 'e', bookingId: 'k3', boxId: 'b2', status: 'huy', date: '2026-11-17', startMin: 900, durMin: 180 },
];
await t('dailyCounts', () => {
  const r = dailyCounts(V, '2026-11-16', '2026-11-17');
  eq(r, [{ date: '2026-11-16', datTruoc: 1, vangLai: 1, khongDen: 1, huy: 0, gioNgoi: 6 }, { date: '2026-11-17', datTruoc: 0, vangLai: 0, khongDen: 0, huy: 1, gioNgoi: 0 }]);
});
await t('totals: 4 ô số tổng đầu Báo cáo', () => {
  const nha = { id: 'f', bookingId: 'k4', boxId: 'b3', status: 'vang', date: '2026-11-17', startMin: 600, durMin: 180, log: [{ action: 'Tự nhả: quá 15 phút chưa đến' }] };
  const r = totals([...V, nha], '2026-11-16', '2026-11-17');
  eq(r, { luot: 2, datTruoc: 1, vangLai: 1, khongDen: 2, tuNha: 1, phut: 361, tbPhut: 180 });
  eq(totals([], '2026-11-16', '2026-11-16'), { luot: 0, datTruoc: 0, vangLai: 0, khongDen: 0, tuNha: 0, phut: 0, tbPhut: 0 });
});
await t('peakGrid trung bình theo số ngày T2', () => {
  const g = peakGrid(V, '2026-11-16', '2026-11-23', S);
  const c0900 = g.cols.indexOf(540), c1000 = g.cols.indexOf(600), c1100 = g.cols.indexOf(660);
  eq([g.rows[0], g.rows.length, g.avg[0][c0900], g.avg[0][c1000], g.avg[0][c1100], g.avg[1][c0900]], ['T2', 7, 1, 1, 0.5, 0]);
});
await t('extraList', () => { const r = extraList(V, '2026-11-16', '2026-11-23', S); eq([r.items.map((x) => x.visit.id), r.items[0].extra, r.total], [['b'], 2, 2]); });
await t('báo cáo dùng giờ thêm đã lưu lúc khách về', () => {
  const v = { ...ve('z', '2026-11-16', 600, 241), extra: 1 };
  const r = extraList([v], '2026-11-16', '2026-11-16', S); eq([r.items.length, r.total], [1, 1]);
});
// ===== Báo cáo tiền =====
const O = (id, paidDay, o = {}) => ({ id, status: 'da_thu', paidAt: atMs(paidDay, 600), voidedAt: null, paidWith: null,
  payments: [{ method: 'tien_mat', amount: 95000 }], extraHours: 2,
  priced: { goods: 55000, extraAmount: 40000, promo: null, manualAmount: 0, total: 95000 },
  lines: [{ kind: 'mon', name: 'Trà đào', price: 35000, qty: 1 }, { kind: 'mon', name: 'Coca', price: 20000, qty: 1 }], ...o });
const ORDERS = [
  O('o1', '2026-11-19', { status: 'huy', voidedAt: atMs('2026-11-20', 600) }),
  O('o2', '2026-11-20', { payments: [{ method: 'tien_mat', amount: 95000 }, { method: 'chuyen_khoan', amount: 100000 }],
    priced: { goods: 155000, extraAmount: 40000, promo: { source: 'voucher', amount: 5000 }, manualAmount: 10000, total: 195000 },
    lines: [{ kind: 'mon', name: 'Trà đào', price: 35000, qty: 1 }, { kind: 'combo', name: 'Combo 3 người', price: 150000, qty: 1 }] }),
  O('o3', '2026-11-20', { paidWith: 'o2', payments: [], priced: { goods: 0, extraAmount: 20000, promo: { source: 'tu_dong', amount: 3000 }, manualAmount: 0, total: 20000 }, extraHours: 1, lines: [] }),
];
await t('doanh thu: huỷ hôm sau → hôm trước giữ, hôm huỷ ghi âm', () => {
  const r = revenueDaily(ORDERS, '2026-11-19', '2026-11-20');
  eq(r.map((d) => [d.date, d.cash, d.transfer, d.voids, d.total, d.count]), [['2026-11-19', 95000, 0, 0, 95000, 1], ['2026-11-20', 95000, 100000, -95000, 100000, 1]]);
});
await t('bán theo món: phiếu huỷ không tính, combo một dòng', () => eq(itemSales(ORDERS, '2026-11-19', '2026-11-20'), [{ name: 'Combo 3 người', qty: 1, amount: 150000 }, { name: 'Trà đào', qty: 1, amount: 35000 }]));
await t('tiền ngồi thêm (bỏ phiếu huỷ)', () => eq(extraMoney(ORDERS, '2026-11-19', '2026-11-20'), { hours: 3, amount: 60000 }));
await t('tổng giảm giá theo loại', () => eq(discountSummary(ORDERS.filter((o) => o.status === 'da_thu')), { promo: 3000, voucher: 5000, manual: 10000 }));

// ===== Hiệu suất lấp box (số tính tay) =====
// 3 box hoạt động (b1 tầng 1 cửa sổ, b2 tầng 1 thường, b3 tầng 2 thường) + b4 ngừng. Mở 08:00–23:00 = 900 phút.
// Khoảng 16–17/11, bây giờ 17/11 14:00 → sức chứa: 16/11 = 900×3 = 2700; 17/11 = 360×3 = 1080 (chỉ tính tới giờ hiện tại).
const BX = [
  { id: 'b1', name: 'Box 1', floor: 1, window: true, active: true },
  { id: 'b2', name: 'Box 2', floor: 1, window: false, active: true },
  { id: 'b3', name: 'Box 3', floor: 2, window: false, active: true },
  { id: 'b4', name: 'Box 4', floor: 2, window: true, active: false },
];
const D1 = '2026-11-16', D2 = '2026-11-17';
const NOW = atMs(D2, 840);
const sit = (id, boxId, date, a, b, o = {}) => ({ id, bookingId: null, boxId, status: 've', date, startMin: null, durMin: 180, inAt: atMs(date, a), outAt: b == null ? null : atMs(date, b), log: [], ...o });
const LINK = { at: 0, by: 'Khách tự đặt', action: 'Khách tự đặt qua link' };
const OV = [
  sit('A', 'b1', D1, 420, 600, { bookingId: 'k1', log: [LINK] }), // 07:00–10:00 → cắt còn 08–10 = 120; ngồi thật 180
  sit('B', 'b1', D1, 1320, 1410),                                  // 22:00–23:30 → cắt còn 60; ngồi thật 90
  sit('C', 'b2', D1, 720, 1080),                                   // 12–18 = 360
  sit('D', 'b3', D2, 780, null, { status: 'ngoi' }),               // đang ngồi từ 13:00 → tới 14:00 = 60
  sit('E', 'b4', D1, 540, 600),                                    // box ngừng → bỏ
  { id: 'F', bookingId: 'k2', boxId: 'b2', status: 'vang', date: D2, startMin: 600, durMin: 180, inAt: null, outAt: null,
    log: [LINK, { at: atMs(D2, 630), by: 'Hệ thống', action: 'Tự nhả: quá 15 phút chưa đến' }] }, // khách tự đặt, giữ thật 30 phút
  { id: 'G', bookingId: 'k3', boxId: 'b3', status: 'vang', date: D1, startMin: 900, durMin: 180, inAt: null, outAt: null,
    log: [{ at: atMs('2026-11-19', 600), by: 'NV', action: 'Không đến' }] },                  // nhân viên ghi, bấm khác ngày → tính 15 phút
  { id: 'I', bookingId: 'k4', boxId: 'b2', status: 'huy', date: D2, startMin: 900, durMin: 180, inAt: null, outAt: null, log: [] },
  { id: 'J', bookingId: 'k5', boxId: 'b3', status: 'dat', date: D2, startMin: 1200, durMin: 180, inAt: null, outAt: null, log: [] },
];
await t('lấp box: tỷ lệ chung + theo ngày (cắt ngoài giờ mở, đang ngồi tính tới bây giờ)', () => {
  const r = occupancy(OV, BX, D1, D2, S, NOW);
  eq([r.minutes, r.capMin, r.pct], [600, 3780, 15.9]);
  eq(r.days.map((d) => [d.date, d.minutes, d.capMin, d.pct]), [[D1, 540, 2700, 20], [D2, 60, 1080, 5.6]]);
});
await t('lấp box: theo buổi Sáng / Chiều / Tối', () => {
  const r = occupancy(OV, BX, D1, D2, S, NOW);
  eq(r.parts.map((p) => [p.key, p.fromMin, p.toMin, p.minutes, p.capMin, p.pct]),
    [['sang', 480, 720, 120, 1440, 8.3], ['chieu', 720, 1080, 420, 1440, 29.2], ['toi', 1080, 1380, 60, 900, 6.7]]);
});
await t('lấp box: từng box (thấp nhất lên đầu) + nhóm', () => {
  const r = occupancy(OV, BX, D1, D2, S, NOW);
  eq(r.boxes.map((b) => [b.id, b.minutes, b.pct, b.visits, b.perDay, b.avgMin]),
    [['b3', 60, 4.8, 1, 0.5, null], ['b1', 180, 14.3, 2, 1, 135], ['b2', 360, 28.6, 1, 0.5, 360]]);
  eq(r.groups.map((g) => [g.key, g.n, g.minutes, g.pct, g.perDay, g.avgMin]),
    [['cua_so', 1, 180, 14.3, 1, 135], ['thuong', 2, 420, 16.7, 0.5, 360], ['tang1', 2, 540, 21.4, 0.8, 210], ['tang2', 1, 60, 4.8, 0.5, null]]);
});
await t('lấp box: giờ mất do đặt không đến, chia kênh', () => {
  const r = occupancy(OV, BX, D1, D2, S, NOW);
  eq(r.lost, { booked: 3, count: 2, pct: 66.7, minutes: 45,
    link: { booked: 2, count: 1, pct: 50, minutes: 30 }, staff: { booked: 1, count: 1, pct: 100, minutes: 15 } });
});
await t('lấp box: ngày chưa tới không có sức chứa → không có %', () => {
  const r = occupancy([], BX, '2026-11-20', '2026-11-20', S, NOW);
  eq([r.capMin, r.pct, r.days[0].pct, r.parts[0].pct, r.boxes[0].pct, r.lost.pct], [0, null, null, null, null, null]);
});
await t('khoảng trước cùng độ dài', () => {
  eq(prevRange('2026-11-13', '2026-11-19'), ['2026-11-06', '2026-11-12']);
  eq(prevRange('2026-11-19', '2026-11-19'), ['2026-11-18', '2026-11-18']);
});

// Đợt 3: ngày nghỉ không tính; ngày giờ riêng tính theo giờ riêng; bảng cao điểm giữ cột giờ chung
await t('lấp box: ngày nghỉ (không có khách ngồi) không tính phút, sức chứa, lượt, đặt không đến', () => {
  const OVn = OV.filter((v) => !(v.date === D1 && (v.status === 've' || v.status === 'ngoi')));   // D1 chỉ còn lượt G bị nhả
  const r = occupancy(OVn, BX, D1, D2, { ...S, specialDays: [{ date: D1, closed: true, open: null, close: null, note: 'Nghỉ' }] }, NOW);
  eq([r.minutes, r.capMin, r.pct, r.nDays], [60, 1080, 5.6, 1]);
  eq(r.days.map((d) => [d.date, d.minutes, d.capMin, d.pct, !!d.closed]), [[D1, 0, 0, null, true], [D2, 60, 1080, 5.6, false]]);
  eq(r.boxes.map((b) => [b.id, b.minutes, b.visits]), [['b1', 0, 0], ['b2', 0, 0], ['b3', 60, 1]]);
  eq([r.lost.booked, r.lost.count, r.lost.minutes], [1, 1, 30]);
});
// 22/12 (anh duyệt sửa): đặt nghỉ sau khi đã có khách ngồi → ngày đó vẫn tính công suất theo giờ chung;
// lượt bị nhả vì quán nghỉ không tính "đặt không đến" (như ô Không đến)
await t('lấp box: ngày nghỉ mà đã có khách ngồi → tính như ngày mở theo giờ chung', () => {
  const r = occupancy(OV, BX, D1, D2, { ...S, specialDays: [{ date: D1, closed: true, open: null, close: null, note: 'Nghỉ' }] }, NOW);
  eq([r.minutes, r.capMin, r.pct, r.nDays], [600, 3780, 15.9, 2]);
  eq(r.days.map((d) => [d.date, d.minutes, d.capMin, d.pct, !!d.closed]), [[D1, 540, 2700, 20, false], [D2, 60, 1080, 5.6, false]]);
  eq(r.boxes.map((b) => [b.id, b.minutes, b.visits]), [['b3', 60, 1], ['b1', 180, 2], ['b2', 360, 1]]);
  eq([r.lost.booked, r.lost.count, r.lost.minutes], [2, 1, 30]);
});
await t('lấp box: giờ mất do không đến bỏ lượt hẹn ngoài giờ riêng (quán chưa mở)', () => {
  const K = { id: 'K', bookingId: 'k6', boxId: 'b2', status: 'vang', date: D1, startMin: 600, durMin: 180, inAt: null, outAt: null,
    log: [{ at: atMs(D1, 615), by: 'Hệ thống', action: 'Tự nhả: quá 15 phút chưa đến' }] };
  const r = occupancy([...OV, K], BX, D1, D2, { ...S, specialDays: [{ date: D1, closed: false, open: '12:00', close: '18:00', note: '' }] }, NOW);
  eq([r.lost.booked, r.lost.count], [3, 2]);
});
await t('bảng cao điểm: ngày nghỉ không có khách không vào mẫu số; có khách ngồi thì vẫn tính', () => {
  const nghi23 = { ...S, specialDays: [{ date: '2026-11-23', closed: true, open: null, close: null, note: '' }] };
  const g1 = peakGrid(V.filter((v) => v.id !== 'c'), '2026-11-16', '2026-11-23', nghi23);
  const g2 = peakGrid(V, '2026-11-16', '2026-11-23', nghi23);
  const c0900 = g1.cols.indexOf(540), c1000 = g1.cols.indexOf(600);
  eq([g1.avg[0][c0900], g1.avg[0][c1000], g2.avg[0][c0900], g2.avg[0][c1000]], [1, 2, 1, 1]);
});
await t('lấp box: ngày giờ riêng 12:00–18:00 tính sức chứa 6 tiếng', () => {
  const r = occupancy(OV, BX, D1, D2, { ...S, specialDays: [{ date: D1, closed: false, open: '12:00', close: '18:00', note: '' }] }, NOW);
  eq(r.days.map((d) => [d.date, d.minutes, d.capMin, d.pct]), [[D1, 360, 1080, 33.3], [D2, 60, 1080, 5.6]]);
  eq(r.parts.map((p) => [p.key, p.minutes, p.capMin]), [['sang', 0, 720], ['chieu', 420, 1440], ['toi', 0, 0]]);
});
await t('bảng cao điểm: có ngày 06:00–23:30 vẫn giữ cột giờ chung, không lỗi', () => {
  const r = peakGrid([...OV, sit('Z', 'b1', D1, 360, 420)], D1, D2, { ...S, specialDays: [{ date: D1, closed: false, open: '06:00', close: '23:30', note: '' }] });
  eq([r.cols[0], r.cols[r.cols.length - 1], r.cols.length], [480, 1350, 30]);
});

await t('dailyCounts / totals: lượt nhả do quán đóng (ngày nghỉ, hẹn ngoài giờ riêng) không tính Không đến', () => {
  const SD = { ...S, specialDays: [{ date: '2026-11-18', closed: true, open: null, close: null, note: '' }, { date: '2026-11-19', closed: false, open: '12:00', close: '20:00', note: '' }] };
  const vg = (id, date, startMin) => ({ id, bookingId: 'k' + id, boxId: 'b2', status: 'vang', date, startMin, durMin: 120, log: [{ action: 'Tự nhả: quá 15 phút chưa đến' }] });
  const W = [vg('n1', '2026-11-18', 600), vg('n2', '2026-11-19', 600), vg('n3', '2026-11-19', 780)];
  const d = dailyCounts(W, '2026-11-18', '2026-11-19', SD), tt = totals(W, '2026-11-18', '2026-11-19', SD);
  eq([d.map((x) => x.khongDen), tt.khongDen, tt.tuNha, totals(W, '2026-11-18', '2026-11-19').khongDen], [[0, 1], 1, 1, 3]);
});

done();
