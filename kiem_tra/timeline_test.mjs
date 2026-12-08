import { t, eq, done } from './t.mjs';
import { atMs } from '../docs/js/time.js';
import { bars, axis } from '../docs/js/timeline.js';

const S = { open: '08:00', close: '23:00', holdMin: 180, freeMin: 180, graceMin: 10, lateMin: 15, perBox: 3 };
const D = '2026-11-19';
const NOW = atMs(D, 872); // 14:32
const box = { id: 'b1', name: 'Box 1', active: true };
const ngoi = (inMin, extra = {}) => ({ id: 'v1', boxId: 'b1', status: 'ngoi', date: D, startMin: null, durMin: 180, inAt: atMs(D, inMin), outAt: null, people: 2, ...extra });
const k = (list) => list.map((b) => [b.kind, b.fromMin, b.toMin]);

await t('đang ngồi 1g20 → xanh tới bây giờ, nét đứt tới hết 3 giờ', () => eq(k(bars([ngoi(792)], box, D, NOW, S)), [['sit', 792, 872], ['left', 872, 972]]));
await t('chữ thanh đang ngồi', () => eq(bars([ngoi(792)], box, D, NOW, S)[0].text, 'Vào 13:12 · 2 người'));
await t('khách vừa vào → vẫn có thanh xanh 1 phút', () => eq(k(bars([ngoi(872)], box, D, NOW, S)), [['sit', 872, 873], ['left', 873, 1052]]));
await t('quá 3 giờ → xanh 3 giờ + đỏ tới bây giờ', () => eq(k(bars([ngoi(677)], box, D, NOW, S)), [['sit', 677, 857], ['over', 857, 872]]));
await t('còn 13 phút → cam rồi nét đứt', () => eq(k(bars([ngoi(705)], box, D, NOW, S)), [['warn', 705, 872], ['left', 872, 885]]));
await t('còn 13 phút ghi số phút', () => eq(bars([ngoi(705, { people: 1 })], box, D, NOW, S)[0].text, 'Vào 11:45 · còn 13 phút'));
await t('đã đặt → xanh dương theo giờ giữ', () => eq(k(bars([{ id: 'v2', boxId: 'b1', status: 'dat', date: D, startMin: 1140, durMin: 180 }], box, D, NOW, S)), [['book', 1140, 1320]]));
await t('đã qua giờ hẹn mà chưa đến → đỏ "Chưa đến"', () => eq(bars([{ id: 'v5', boxId: 'b1', status: 'dat', date: D, startMin: 865, durMin: 180 }], box, D, NOW, S, () => 'Lan').map((b) => [b.kind, b.fromMin, b.toMin, b.text]), [['late', 865, 1045, 'Chưa đến · Lan']]));
await t('đặt ngày mai cùng giờ → vẫn xanh dương', () => eq(k(bars([{ id: 'v6', boxId: 'b1', status: 'dat', date: '2026-11-20', startMin: 600, durMin: 180 }], box, '2026-11-20', NOW, S)), [['book', 600, 780]]));
await t('đã về → xám', () => eq(bars([{ id: 'v3', boxId: 'b1', status: 've', date: D, inAt: atMs(D, 570), outAt: atMs(D, 720) }], box, D, NOW, S).map((b) => [b.kind, b.fromMin, b.toMin, b.text]), [['done', 570, 720, 'Về 12:00']]));
await t('tự nhả → gạch', () => {
  const v = { id: 'v4', boxId: 'b1', status: 'vang', date: D, startMin: 855, durMin: 180, log: [{ at: atMs(D, 871), by: 'Hệ thống', action: 'Tự nhả: quá 15 phút chưa đến' }] };
  eq(bars([v], box, D, NOW, S).map((b) => [b.kind, b.fromMin, b.toMin, b.text]), [['gone', 855, 870, 'Tự nhả']]);
});
await t('bỏ lượt box khác, ngày khác, đã huỷ', () => eq(bars([
  { id: 'a', boxId: 'b2', status: 'dat', date: D, startMin: 900, durMin: 180 },
  { id: 'b', boxId: 'b1', status: 'dat', date: '2026-11-20', startMin: 900, durMin: 180 },
  { id: 'c', boxId: 'b1', status: 'huy', date: D, startMin: 900, durMin: 180 }], box, D, NOW, S), []));
await t('xem ngày khác thì không vẽ khách đang ngồi', () => eq(bars([ngoi(792)], box, '2026-11-20', NOW, S), []));
await t('nhãn khách đặt qua hàm label', () => eq(bars([{ id: 'v2', boxId: 'b1', status: 'dat', date: D, startMin: 1140, durMin: 180 }], box, D, NOW, S, () => 'Lan · đặt qua link')[0].text, 'Lan · đặt qua link'));
await t('axis 08:00–23:00 mỗi giờ', () => {
  const a = axis(S);
  eq([a.openMin, a.closeMin, a.ticks.length, a.ticks[0], a.ticks[15]], [480, 1380, 16, 480, 1380]);
});

done();
