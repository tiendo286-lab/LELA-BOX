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
const INFO = { name: () => 'Lan', chan: () => 'đặt qua link' };
const tx = (list) => list.map((b) => [b.kind, b.text, b.sub]);
await t('chữ 2 dòng đang ngồi: tên / vào · số người', () => eq(tx(bars([ngoi(792)], box, D, NOW, S, INFO))[0], ['sit', 'Lan', 'vào 13:12 · 2 người']));
await t('quá giờ: "Quá giờ" / +phút', () => eq(tx(bars([ngoi(677)], box, D, NOW, S, INFO))[1], ['over', 'Quá giờ', '+15 phút']));
await t('quá giờ hơn 1 tiếng ghi theo giờ: +1g05', () => eq(tx(bars([ngoi(627)], box, D, NOW, S, INFO))[1][2], '+1g05'));
await t('khách vào hôm trước, quên về: quá giờ tính từ lúc vào (+15g28)', () => {
  const v = { id: 'v9', boxId: 'b1', status: 'ngoi', date: '2026-11-19', inAt: atMs('2026-11-19', 872), people: 1 };
  eq(tx(bars([v], box, '2026-11-20', atMs('2026-11-20', 540), S, INFO)).find((b) => b[0] === 'over')[2], '+15g28');
});
await t('đã đặt: tên / giờ · kênh', () => eq(tx(bars([{ id: 'v2', boxId: 'b1', status: 'dat', date: D, startMin: 1140, durMin: 180 }], box, D, NOW, S, INFO)), [['book', 'Lan', '19:00 · đặt qua link']]));
await t('đã về: tên / vào · về', () => eq(tx(bars([{ id: 'v3', boxId: 'b1', status: 've', date: D, inAt: atMs(D, 570), outAt: atMs(D, 720) }], box, D, NOW, S, INFO)), [['done', 'Lan', 'vào 09:30 · về 12:00']]));
await t('không đến: "Không đến" / tên · hẹn', () => eq(tx(bars([{ id: 'v7', boxId: 'b1', status: 'vang', date: D, startMin: 600, durMin: 180, log: [] }], box, D, NOW, S, INFO)), [['gone', 'Không đến', 'Lan · hẹn 10:00']]));
await t('không truyền tên → vẫn vẽ, dòng dưới không lỗi', () => eq(tx(bars([ngoi(792, { people: 1 })], box, D, NOW, S)), [['sit', '', 'vào 13:12'], ['left', '', '']]));
await t('khách vừa vào → vẫn có thanh xanh 1 phút', () => eq(k(bars([ngoi(872)], box, D, NOW, S)), [['sit', 872, 873], ['left', 873, 1052]]));
await t('quá 3 giờ → xanh 3 giờ + đỏ tới bây giờ', () => eq(k(bars([ngoi(677)], box, D, NOW, S)), [['sit', 677, 857], ['over', 857, 872]]));
await t('còn 13 phút → cam rồi nét đứt', () => eq(k(bars([ngoi(705)], box, D, NOW, S)), [['warn', 705, 872], ['left', 872, 885]]));
await t('còn 13 phút ghi số phút', () => eq(bars([ngoi(705, { people: 1 })], box, D, NOW, S)[0].sub, 'vào 11:45 · còn 13 phút'));
await t('đã đặt → xanh dương theo giờ giữ', () => eq(k(bars([{ id: 'v2', boxId: 'b1', status: 'dat', date: D, startMin: 1140, durMin: 180 }], box, D, NOW, S)), [['book', 1140, 1320]]));
await t('đã qua giờ hẹn mà chưa đến → đỏ "Chưa đến"', () => eq(bars([{ id: 'v5', boxId: 'b1', status: 'dat', date: D, startMin: 865, durMin: 180 }], box, D, NOW, S, INFO).map((b) => [b.kind, b.fromMin, b.toMin, b.text]), [['late', 865, 1045, 'Chưa đến · Lan']]));
await t('chưa đến: dòng dưới hẹn · tự nhả', () => eq(bars([{ id: 'v5', boxId: 'b1', status: 'dat', date: D, startMin: 865, durMin: 180 }], box, D, NOW, S, INFO)[0].sub, 'hẹn 14:25 · tự nhả 14:40'));
await t('đặt ngày mai cùng giờ → vẫn xanh dương', () => eq(k(bars([{ id: 'v6', boxId: 'b1', status: 'dat', date: '2026-11-20', startMin: 600, durMin: 180 }], box, '2026-11-20', NOW, S)), [['book', 600, 780]]));
await t('đã về → xám', () => eq(bars([{ id: 'v3', boxId: 'b1', status: 've', date: D, inAt: atMs(D, 570), outAt: atMs(D, 720) }], box, D, NOW, S).map((b) => [b.kind, b.fromMin, b.toMin, b.text]), [['done', 570, 720, '']]));
await t('tự nhả → gạch', () => {
  const v = { id: 'v4', boxId: 'b1', status: 'vang', date: D, startMin: 855, durMin: 180, log: [{ at: atMs(D, 871), by: 'Hệ thống', action: 'Tự nhả: quá 15 phút chưa đến' }] };
  eq(bars([v], box, D, NOW, S).map((b) => [b.kind, b.fromMin, b.toMin, b.text]), [['gone', 855, 870, 'Tự nhả']]);
});
await t('bỏ lượt box khác, ngày khác, đã huỷ', () => eq(bars([
  { id: 'a', boxId: 'b2', status: 'dat', date: D, startMin: 900, durMin: 180 },
  { id: 'b', boxId: 'b1', status: 'dat', date: '2026-11-20', startMin: 900, durMin: 180 },
  { id: 'c', boxId: 'b1', status: 'huy', date: D, startMin: 900, durMin: 180 }], box, D, NOW, S), []));
await t('xem ngày khác thì không vẽ khách đang ngồi', () => eq(bars([ngoi(792)], box, '2026-11-20', NOW, S), []));
await t('axis 08:00–23:00 mỗi giờ', () => {
  const a = axis(S);
  eq([a.openMin, a.closeMin, a.ticks.length, a.ticks[0], a.ticks[15]], [480, 1380, 16, 480, 1380]);
});
await t('axis thu gọn từ 18:00 (bỏ giờ trước)', () => { const a = axis(S, 1080); eq([a.openMin, a.closeMin, a.ticks.length], [1080, 1380, 6]); });
await t('axis thu gọn không sớm hơn giờ mở cửa', () => eq(axis(S, 300).openMin, 480));
await t('axis thu gọn làm tròn xuống giờ chẵn', () => eq(axis(S, 1095).openMin, 1080));

done();
