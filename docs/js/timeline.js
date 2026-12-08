// Bảng box theo giờ (thuần): các thanh màu của một box trong một ngày + trục giờ.
import { atMs, fromMs, fmtMin, dayWindow } from './time.js';

const MIN = 60000;

export function axis(s) {
  const { openMin, closeMin } = dayWindow(s);
  const ticks = [];
  for (let m = openMin; m <= closeMin; m += 60) ticks.push(m);
  return { openMin, closeMin, ticks };
}

// kind: sit (đang ngồi) · left (phần còn trong giờ miễn phí, nét đứt) · warn (còn ≤15 phút) · over (quá giờ)
//       book (đã đặt, giữ box) · late (đã qua giờ hẹn, chưa đến) · done (đã về) · gone (không đến / tự nhả)
// label(v): chữ cho thanh đặt trước (tên khách · kênh); không có thì để trống.
export function bars(visits, box, date, now, s, label = () => '') {
  const n = fromMs(now), out = [];
  const add = (v, kind, fromMin, toMin, text = '') => { if (toMin > fromMin) out.push({ visitId: v.id, kind, fromMin, toMin, text }); };
  for (const v of visits) {
    if (v.boxId !== box.id) continue;
    if (v.status === 'ngoi') {
      if (date !== n.date) continue;
      const from = Math.max(0, Math.round((v.inAt - atMs(date, 0)) / MIN));
      const end = from + s.freeMin, nowMin = n.min;
      const head = [`Vào ${fmtMin(fromMs(v.inAt).min)}`];
      if ((v.people || 1) > 1) head.push(`${v.people} người`);
      if (nowMin >= end) { add(v, 'sit', from, end, head.join(' · ')); add(v, 'over', end, nowMin, 'Quá giờ'); }
      else if (end - nowMin <= 15) { head.push(`còn ${end - nowMin} phút`); add(v, 'warn', from, nowMin, head.join(' · ')); add(v, 'left', nowMin, end); }
      else { const cut = Math.max(nowMin, from + 1); add(v, 'sit', from, cut, head.join(' · ')); add(v, 'left', cut, end); }   // vừa vào: tối thiểu 1 phút để thấy thanh
      continue;
    }
    if (v.date !== date) continue;
    if (v.status === 'dat') {
      const late = date === n.date && n.min > v.startMin;
      add(v, late ? 'late' : 'book', v.startMin, v.startMin + v.durMin, late ? ['Chưa đến', label(v)].filter(Boolean).join(' · ') : label(v));
    }
    else if (v.status === 've' && v.inAt && v.outAt) {
      const a = Math.max(0, Math.round((v.inAt - atMs(date, 0)) / MIN)), b = Math.round((v.outAt - atMs(date, 0)) / MIN);
      add(v, 'done', a, b, `Về ${fmtMin(fromMs(v.outAt).min)}`);
    } else if (v.status === 'vang') {
      const auto = (v.log || []).some((l) => /^Tự nhả/.test(l.action || ''));
      add(v, 'gone', v.startMin, v.startMin + (s.lateMin || 15), auto ? 'Tự nhả' : 'Không đến');
    }
  }
  return out.sort((a, b) => a.fromMin - b.fromMin);
}
