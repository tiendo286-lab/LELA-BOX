import { t, eq, done } from './t.mjs';
import * as tm from '../docs/js/time.js';
import { toMin, fmtMin, dayWindow, slots, addDays, todayIso, fmtDay, atMs, fromMs, fmtDur } from '../docs/js/time.js';
await t('toMin', () => eq(toMin('08:30'), 510));
await t('fmtMin qua 24h', () => eq(fmtMin(1470), '00:30'));
await t('dayWindow qua nửa đêm', () => eq(dayWindow({ open: '08:00', close: '01:00' }), { openMin: 480, closeMin: 1500 }));
await t('dayWindow trong ngày', () => eq(dayWindow({ open: '08:00', close: '23:00' }).closeMin, 1380));
await t('slots', () => eq(slots({ open: '08:00', close: '10:00' }), [480, 510, 540, 570]));
await t('fmtDay thứ 5', () => eq(fmtDay('2026-11-19'), 'Thứ 5, 19/11'));
await t('fmtDay CN', () => eq(fmtDay('2026-11-22'), 'CN, 22/11'));
await t('addDays sang tháng', () => eq(addDays('2026-11-30', 1), '2026-12-01'));
await t('todayIso ca qua đêm', () => eq(todayIso(new Date('2026-11-19T17:30:00Z'), { open: '08:00', close: '01:00' }), '2026-11-19'));
await t('todayIso ca trong ngày', () => eq(todayIso(new Date('2026-11-19T17:30:00Z'), { open: '08:00', close: '23:00' }), '2026-11-20'));
await t('atMs giờ VN', () => eq(atMs('2026-11-19', 870), Date.UTC(2026, 10, 19, 7, 30)));
await t('fromMs qua nửa đêm VN', () => eq(fromMs(Date.UTC(2026, 10, 19, 17, 30)), { date: '2026-11-20', min: 30 }));
await t('fmtDur', () => eq(fmtDur(130), '2g10'));
await t('fmtDur dưới 1 giờ', () => eq(fmtDur(45), '0g45'));
// Đợt 3: giờ của từng ngày
const SD = { open: '08:00', close: '23:00', holdMin: 180, specialDays: [
  { date: '2026-12-24', closed: true, open: null, close: null, note: 'Nghỉ Noel' },
  { date: '2026-12-25', closed: false, open: '14:00', close: '20:00', note: 'Sửa điện' },
] };
const pick = (x) => x && [x.open, x.close, x.closed, x.note, x.holdMin];
await t('daySettings ngày thường: giờ chung, không nghỉ', () => eq(pick(tm.daySettings?.(SD, '2026-12-23')), ['08:00', '23:00', false, '', 180]));
await t('daySettings ngày nghỉ: giữ giờ chung, closed + ghi chú', () => eq(pick(tm.daySettings?.(SD, '2026-12-24')), ['08:00', '23:00', true, 'Nghỉ Noel', 180]));
await t('daySettings ngày giờ riêng', () => eq([pick(tm.daySettings?.(SD, '2026-12-25')), tm.daySettings && dayWindow(tm.daySettings(SD, '2026-12-25'))], [['14:00', '20:00', false, 'Sửa điện', 180], { openMin: 840, closeMin: 1200 }]));
await t('daySettings thiếu specialDays', () => eq(pick(tm.daySettings?.({ open: '08:00', close: '23:00' }, '2026-12-25')), ['08:00', '23:00', false, '', undefined]));
await t('dayNote: ngày thường null, ngày nghỉ, ngày giờ riêng', () => eq([tm.dayNote?.(SD, '2026-12-23'), tm.dayNote?.(SD, '2026-12-24'), tm.dayNote?.(SD, '2026-12-25'), tm.dayNote?.({ open: '08:00', close: '23:00' }, '2026-12-25')],
  [null, { closed: true, title: 'Quán nghỉ ngày này', note: 'Nghỉ Noel' }, { closed: false, title: 'Giờ riêng ngày này: 14:00 – 20:00', note: 'Sửa điện' }, null]));
// fitDay: khung giờ để VẼ một ngày, nới tròn giờ cho đủ các lượt nằm ngoài giờ của ngày (lượt đặt trước khi quán đổi giờ riêng)
const G = { open: '12:00', close: '20:00', holdMin: 180 };
const win = (x) => x && dayWindow(x);
await t('fitDay: không có lượt ngoài giờ thì giữ nguyên', () => eq([tm.fitDay?.(G, []) === G, tm.fitDay?.(G, [[720, 840], [1080, 1200]]) === G], [true, true]));
await t('fitDay: lượt 10:00–12:00 trước giờ mở 12:00 → mở 10:00', () => eq(win(tm.fitDay?.(G, [[600, 720]])), { openMin: 600, closeMin: 1200 }));
await t('fitDay: lượt 21:00–23:00 sau giờ đóng 20:00 → đóng 23:00', () => eq(win(tm.fitDay?.(G, [[1260, 1380]])), { openMin: 720, closeMin: 1380 }));
await t('fitDay: lượt lẻ 15 phút nới tròn giờ', () => eq(win(tm.fitDay?.(G, [[615, 705], [1215, 1245]])), { openMin: 600, closeMin: 1260 }));
await t('fitDay: lượt tới nửa đêm → đóng 00:00 (= 24:00)', () => eq(win(tm.fitDay?.({ open: '08:00', close: '22:00' }, [[1350, 1440]])), { openMin: 480, closeMin: 1440 }));
await t('fitDay: giữ các cài đặt khác của ngày', () => eq((tm.fitDay?.({ ...G, closed: false, note: 'Sửa điện' }, [[600, 720]]) || {}).note, 'Sửa điện'));
// openAt: quán có mở lúc khách hẹn không — lượt nhả lúc quán đóng (ngày nghỉ / ngoài giờ riêng) không tính là khách không đến
await t('openAt: ngày thường / ngày nghỉ / trước giờ mở riêng / từ giờ đóng riêng / trong giờ riêng', () => eq(
  [tm.openAt?.(SD, '2026-12-23', 600), tm.openAt?.(SD, '2026-12-24', 600), tm.openAt?.(SD, '2026-12-25', 780), tm.openAt?.(SD, '2026-12-25', 1200), tm.openAt?.(SD, '2026-12-25', 840)],
  [true, false, false, false, true]));
done();
