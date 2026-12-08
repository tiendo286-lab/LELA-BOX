// Bảng box theo giờ (thuần): các thanh màu của một box trong một ngày + trục giờ.
import { atMs, fromMs, fmtMin, fmtDur, dayWindow } from './time.js';

const MIN = 60000;

// fromMin (không bắt buộc): bỏ phần giờ trước đó (làm tròn xuống giờ chẵn, không sớm hơn giờ mở cửa)
export function axis(s, fromMin) {
  const w = dayWindow(s), closeMin = w.closeMin;
  const openMin = fromMin == null ? w.openMin : Math.min(Math.max(w.openMin, Math.floor(fromMin / 60) * 60), closeMin);
  const ticks = [];
  for (let m = openMin; m <= closeMin; m += 60) ticks.push(m);
  return { openMin, closeMin, ticks };
}

// kind: sit (đang ngồi) · left (phần còn trong giờ miễn phí, nét đứt) · warn (còn ≤15 phút) · over (quá giờ)
//       book (đã đặt, giữ box) · late (đã qua giờ hẹn, chưa đến) · done (đã về) · gone (không đến / tự nhả)
// Chữ 2 dòng: text (dòng trên, đậm) + sub (dòng dưới). info = { name(v), chan(v) }: tên khách, kênh đặt.
export function bars(visits, box, date, now, s, info = {}) {
  const n = fromMs(now), out = [];
  const name = (v) => (info.name ? info.name(v) || '' : ''), chan = (v) => (info.chan ? info.chan(v) || '' : '');
  const dot = (...a) => a.filter(Boolean).join(' · ');
  const add = (v, kind, fromMin, toMin, text = '', sub = '') => { if (toMin > fromMin) out.push({ visitId: v.id, kind, fromMin, toMin, text, sub }); };
  for (const v of visits) {
    if (v.boxId !== box.id) continue;
    if (v.status === 'ngoi') {
      if (date !== n.date) continue;
      const from = Math.max(0, Math.round((v.inAt - atMs(date, 0)) / MIN));
      const end = from + s.freeMin, nowMin = n.min;
      const head = [`vào ${fmtMin(fromMs(v.inAt).min)}`];
      if ((v.people || 1) > 1) head.push(`${v.people} người`);
      if (nowMin >= end) { add(v, 'sit', from, end, name(v), head.join(' · ')); const om = Math.round((now - v.inAt) / MIN) - s.freeMin; add(v, 'over', end, nowMin, 'Quá giờ', om < 60 ? `+${om} phút` : `+${fmtDur(om)}`); }
      else if (end - nowMin <= 15) { head.push(`còn ${end - nowMin} phút`); add(v, 'warn', from, nowMin, name(v), head.join(' · ')); add(v, 'left', nowMin, end); }
      else { const cut = Math.max(nowMin, from + 1); add(v, 'sit', from, cut, name(v), head.join(' · ')); add(v, 'left', cut, end); }   // vừa vào: tối thiểu 1 phút để thấy thanh
      continue;
    }
    if (v.date !== date) continue;
    if (v.status === 'dat') {
      const late = date === n.date && n.min > v.startMin;
      if (late) add(v, 'late', v.startMin, v.startMin + v.durMin, dot('Chưa đến', name(v)), `hẹn ${fmtMin(v.startMin)} · tự nhả ${fmtMin(v.startMin + (s.lateMin || 15))}`);
      else add(v, 'book', v.startMin, v.startMin + v.durMin, name(v), dot(fmtMin(v.startMin), chan(v)));
    } else if (v.status === 've' && v.inAt && v.outAt) {
      const a = Math.max(0, Math.round((v.inAt - atMs(date, 0)) / MIN)), b = Math.round((v.outAt - atMs(date, 0)) / MIN);
      add(v, 'done', a, b, name(v), `vào ${fmtMin(fromMs(v.inAt).min)} · về ${fmtMin(fromMs(v.outAt).min)}`);
    } else if (v.status === 'vang') {
      const auto = (v.log || []).some((l) => /^Tự nhả/.test(l.action || ''));
      add(v, 'gone', v.startMin, v.startMin + (s.lateMin || 15), auto ? 'Tự nhả' : 'Không đến', dot(name(v), `hẹn ${fmtMin(v.startMin)}`));
    }
  }
  return out.sort((a, b) => a.fromMin - b.fromMin);
}
