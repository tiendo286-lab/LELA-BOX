// Trạng thái từng box lúc này + danh sách nhắc việc (thuần).
import { atMs, fromMs, fmtMin, fmtDur, dayWindow, daySettings } from './time.js';
import { holdRange, extraHours, normPhone } from './rules.js';

const MIN = 60000;
const elapsedOf = (v, now) => Math.floor((now - v.inAt) / MIN);

export function fmtPhone(p) {
  const d = normPhone(p);
  return d.length === 10 ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : d;
}

// Lượt đặt sớm nhất của box còn giữ chỗ trong khoảng [nay, nay + giờ miễn phí] (gồm cả lượt đang trễ)
function nextBooking(boxId, visits, now, s) {
  return visits
    .filter((v) => v.boxId === boxId && v.status === 'dat')
    .map((v) => ({ v, r: holdRange(v, now, s) }))
    .filter(({ r }) => r[0] <= now + s.freeMin * MIN && r[1] > now)
    .sort((a, b) => a.r[0] - b.r[0])
    .map(({ v }) => v)[0] || null;
}

export function boxState(box, visits, now, s) {
  const next = nextBooking(box.id, visits, now, s);
  if (box.active === false) return { kind: 'tam_ngung', visit: null, next, elapsed: 0 };
  const visit = visits.find((v) => v.boxId === box.id && v.status === 'ngoi');
  if (!visit) return { kind: 'trong', visit: null, next, elapsed: 0 };
  const elapsed = elapsedOf(visit, now);
  let kind = 'ngoi';
  if (elapsed > s.freeMin + s.graceMin) kind = 'qua_gio';
  else if (elapsed >= s.freeMin - 15) kind = 'sap_het';
  return { kind, visit, next, elapsed };
}

export function summary(states) {
  const busy = (k) => ['ngoi', 'sap_het', 'qua_gio'].includes(k);
  return {
    trong: states.filter((x) => x.kind === 'trong').length,
    ngoi: states.filter((x) => busy(x.kind)).length,
    sapDat: states.filter((x) => x.kind === 'trong' && x.next).length,
  };
}

const ORDER = ['khong_chuyen', 'tre', 'goi_xn', 'sap_luot', 'qua_gio', 'sap_het', 'tu_nha', 'tu_chuyen', 'online_dung', 'quen_ve', 'chua_goi'];
const RECENT = 60 * MIN;   // việc web tự làm: nhắc trong 60 phút
const CALL_BEFORE = 120 * MIN;   // khách từng không đến: nhắc gọi xác nhận từ 2 tiếng trước giờ hẹn

// Nhật ký lượt ghi khi nhân viên bấm "Đã gọi xác nhận" (máy chủ: app_visit_called)
export const CALLED = 'Đã gọi xác nhận';
// Đã gọi rồi mà lượt bị đổi sang ngày khác (máy chủ: trigger visits_recall, tệp 09) → cần gọi lại
export const RECALL = 'Đổi sang ngày khác, cần gọi lại';
// Cuộc gọi còn tính: cuộc gọi đầu tiên sau dấu "cần gọi lại" gần nhất (giống app__called ở máy chủ)
export function calledLog(v) {
  let got = null;
  for (const l of (v && v.log) || []) { if (l.action === RECALL) got = null; else if (l.action === CALLED && !got) got = l; }
  return got;
}
// Số lần khách của lượt đã không đến (snapshot.customers[i].noShows); khách lẻ / không rõ → 0
export function noShowsOf(v, customers) {
  const c = v && v.customerId ? (customers || []).find((x) => x.id === v.customerId) : null;
  return (c && Number(c.noShows)) || 0;
}

// orderStats (không bắt buộc): {visitId: {have, need}} từ snapshot → nhắc box chưa gọi đủ món
// auto (không bắt buộc): snapshot.auto = {ket: [visitId không chuyển được], onlinePaused}
// visits có thể gồm cả lượt đã nhả (vang) để nhắc "tự nhả" (đọc nhật ký "Hệ thống").
export function reminders(visits, boxes, customers, now, s, orderStats = null, auto = null) {
  const bn = (id) => (boxes.find((b) => b.id === id) || { name: id }).name;
  const cu = (id) => (customers || []).find((c) => c.id === id) || { name: 'Khách', phone: '' };
  const today = fromMs(now).date;
  const closeOf = (date) => dayWindow(daySettings(s, date)).closeMin;
  const hours = s.freeMin / 60;
  const out = [];
  const add = (kind, v, text) => out.push({ key: `${kind}:${v.id}`, kind, boxId: v.boxId, visitId: v.id, text });

  const sysLog = (v, re) => (v.log || []).filter((l) => l.by === 'Hệ thống' && re.test(l.action || '') && now - l.at >= 0 && now - l.at <= RECENT).pop();
  for (const id of (auto && auto.ket) || []) {
    const v = visits.find((x) => x.id === id);
    // Lý do không chuyển được: box tạm ngừng hay box còn khách (máy chủ chuyển lượt khỏi cả hai)
    const off = (boxes.find((b) => b.id === v?.boxId) || {}).active === false;
    if (v) add('khong_chuyen', v, `${bn(v.boxId)}: ${cu(v.customerId).name} hẹn ${fmtMin(v.startMin)}, ${off ? 'box đang tạm ngừng' : 'box còn khách'} mà hết box trống để chuyển`);
  }
  if (auto && auto.onlinePaused) out.push({ key: `online_dung:${today}`, kind: 'online_dung', boxId: null, visitId: null, text: 'Đặt online đang tạm dừng: quá 10 lượt trong 10 phút, khách cần nhắn quán' });

  for (const v of visits) {
    if (v.status === 'vang') {
      const l = sysLog(v, /^Tự nhả/);
      if (l) add('tu_nha', v, `${bn(v.boxId)} tự nhả lúc ${fmtMin(fromMs(l.at).min)} — ${cu(v.customerId).name} đặt ${fmtMin(v.startMin)} không đến`);
      continue;
    }
    if (v.status === 'dat') {
      const l = sysLog(v, /^Tự chuyển/);
      if (l) add('tu_chuyen', v, `${cu(v.customerId).name} đặt ${fmtMin(v.startMin)}: tự chuyển ${l.detail || bn(v.boxId)}`);
    }
    if (v.status === 'dat' && v.date === today) {
      const late = Math.floor((now - atMs(v.date, v.startMin)) / MIN);
      if (late > s.lateMin) { const c = cu(v.customerId); add('tre', v, `${bn(v.boxId)}: ${c.name}${c.phone ? ` (${fmtPhone(c.phone)})` : ''} trễ ${late} phút`); }
      const n = noShowsOf(v, customers);
      if (n >= 1 && now >= atMs(v.date, v.startMin) - CALL_BEFORE && !calledLog(v)) {
        const c = cu(v.customerId);
        add('goi_xn', v, `${bn(v.boxId)} · ${fmtMin(v.startMin)}: ${c.name}${c.phone ? ` (${fmtPhone(c.phone)})` : ''} đã ${n} lần không đến, gọi xác nhận`);
      }
    }
    if (v.status !== 'ngoi') continue;
    const e = elapsedOf(v, now);
    const endFree = fmtMin(fromMs(v.inAt + s.freeMin * MIN).min);
    if (e > s.freeMin + s.graceMin) add('qua_gio', v, `${bn(v.boxId)} đã ngồi ${fmtDur(e)} (+${extraHours(e, s)} giờ)`);
    else if (e >= s.freeMin - 15) add('sap_het', v, e < s.freeMin
      ? `${bn(v.boxId)} hết ${hours} giờ lúc ${endFree}`
      : `${bn(v.boxId)} đã hết ${hours} giờ lúc ${endFree} — còn ${s.freeMin + s.graceMin - e} phút cho phép`);
    const nxt = visits
      .filter((x) => x.boxId === v.boxId && x.status === 'dat')
      .map((x) => ({ x, start: atMs(x.date, x.startMin) }))
      .filter(({ start }) => start > now && start - now <= 15 * MIN)
      .sort((a, b) => a.start - b.start)[0];
    if (nxt) add('sap_luot', v, `${bn(v.boxId)} còn khách, ${fmtMin(nxt.x.startMin)} có khách đặt (${cu(nxt.x.customerId).name})`);
    const inDate = fromMs(v.inAt).date;
    if (now > atMs(inDate, closeOf(inDate))) add('quen_ve', v, `${bn(v.boxId)} chưa bấm Khách về`);
    const os = orderStats && orderStats[v.id];
    if (os && os.have < os.need && e >= (s.noOrderMin ?? 10)) add('chua_goi', v, os.have ? `${bn(v.boxId)} mới gọi ${os.have}/${os.need} món` : `${bn(v.boxId)} vào ${e} phút chưa gọi món`);
  }
  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}
