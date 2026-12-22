// Số liệu báo cáo (thuần).
import { atMs, addDays, slots, fromMs, dayWindow, daySettings, openAt } from './time.js';
import { extraHours } from './rules.js';

const MIN = 60000;
const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const used = (v) => v.status === 'ngoi' || v.status === 've';
const minutesOf = (v) => (v.outAt && v.inAt ? Math.floor((v.outAt - v.inAt) / MIN) : 0);

function eachDate(from, to) { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; }
// Thứ trong tuần: T2 = 0 … CN = 6
const weekdayIdx = (iso) => (new Date(atMs(iso, 12 * 60)).getUTCDay() + 6) % 7;

// Không đến = khách bỏ hẹn: bỏ lượt nhả lúc quán đóng (ngày nghỉ / hẹn ngoài giờ riêng) khi có cài đặt s (đợt 3)
const khachVang = (v, s) => v.status === 'vang' && (!s || v.startMin == null || openAt(s, v.date, v.startMin));
// Ngày có khách ngồi thật (đã vào / đã về)
const seatedDates = (visits) => new Set(visits.filter((v) => used(v) && v.inAt).map((v) => v.date));

export function dailyCounts(visits, from, to, s) {
  return eachDate(from, to).map((date) => {
    const vs = visits.filter((v) => v.date === date);
    const mins = vs.filter((v) => v.status === 've').reduce((a, v) => a + minutesOf(v), 0);
    return {
      date,
      datTruoc: vs.filter((v) => used(v) && v.bookingId).length,
      vangLai: vs.filter((v) => used(v) && !v.bookingId).length,
      khongDen: vs.filter((v) => khachVang(v, s)).length,
      huy: vs.filter((v) => v.status === 'huy').length,
      gioNgoi: Math.round((mins / 60) * 10) / 10,
    };
  });
}

// 4 ô số tổng đầu trang Báo cáo: lượt khách (đặt trước / vãng lai), không đến (web tự nhả), phút ngồi (tổng, trung bình mỗi lượt đã về)
export function totals(visits, from, to, s) {
  const vs = visits.filter((v) => v.date >= from && v.date <= to);
  const ve = vs.filter((v) => v.status === 've');
  const phut = ve.reduce((a, v) => a + minutesOf(v), 0);
  const kd = vs.filter((v) => khachVang(v, s));
  return {
    luot: vs.filter(used).length,
    datTruoc: vs.filter((v) => used(v) && v.bookingId).length,
    vangLai: vs.filter((v) => used(v) && !v.bookingId).length,
    khongDen: kd.length,
    tuNha: kd.filter((v) => (v.log || []).some((l) => /^Tự nhả/.test(l.action || ''))).length,
    phut,
    tbPhut: ve.length ? Math.floor(phut / ve.length) : 0,
  };
}

// Số box có người trung bình theo thứ × mốc 30 phút
export function peakGrid(visits, from, to, s) {
  const cols = slots(s, 30);
  const dates = eachDate(from, to);
  const occur = Array(7).fill(0);
  // Ngày nghỉ không có khách ngồi không vào mẫu số; nghỉ mà đã có khách ngồi (đặt nghỉ giữa ngày) vẫn tính (22/12)
  const seated = seatedDates(visits);
  dates.filter((d) => !daySettings(s, d).closed || seated.has(d)).forEach((d) => occur[weekdayIdx(d)]++);
  const cnt = DAYS.map(() => cols.map(() => 0));
  for (const v of visits) {
    if (!used(v) || !v.inAt || v.date < from || v.date > to) continue;
    const end = v.outAt || v.inAt + (v.durMin || s.freeMin) * MIN;
    const r = weekdayIdx(v.date);
    cols.forEach((m, c) => { const a = atMs(v.date, m); if (v.inAt < a + 30 * MIN && a < end) cnt[r][c]++; });
  }
  const avg = cnt.map((row, r) => row.map((n) => (occur[r] ? Math.round((n / occur[r]) * 10) / 10 : 0)));
  return { rows: DAYS, cols, avg };
}

export function extraList(visits, from, to, s) {
  const items = visits
    .filter((v) => v.status === 've' && v.date >= from && v.date <= to)
    // Dùng giờ thêm đã lưu lúc khách về (đổi cài đặt sau này không làm đổi số cũ)
    .map((v) => { const minutes = minutesOf(v); return { visit: v, minutes, extra: v.extra ?? extraHours(minutes, s) }; })
    .filter((x) => x.extra > 0)
    .sort((a, b) => a.visit.inAt - b.visit.inAt);
  return { items, total: items.reduce((a, x) => a + x.extra, 0) };
}

// ===== Hiệu suất lấp box =====
// % lấp = phút khách ngồi thật ÷ (số box đang hoạt động × phút mở cửa). Phần ngồi ngoài giờ mở cắt bỏ;
// lượt đang ngồi tính tới bây giờ; hôm nay chỉ tính sức chứa tới bây giờ, ngày chưa tới không tính.
// Giờ mất do không đến: mỗi lượt không đến giữ box từ giờ hẹn tới lúc bấm Không đến / web tự nhả (nếu bấm cùng ngày),
// không thì tính lateMin phút. Kênh: lượt có nhật ký "Khách tự đặt qua link" là khách tự đặt, còn lại nhân viên ghi.
const r1 = (x) => Math.round(x * 10) / 10;
const pctOf = (a, b) => (b > 0 ? r1((a / b) * 100) : null);
const ovMin = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1)) / MIN;
const PARTS = [['sang', 'Sáng', null, 12 * 60], ['chieu', 'Chiều', 12 * 60, 18 * 60], ['toi', 'Tối', 18 * 60, null]];
const isLink = (v) => (v.log || []).some((l) => l.action === 'Khách tự đặt qua link');

export function prevRange(from, to) {
  const n = Math.round((atMs(to, 0) - atMs(from, 0)) / 86400000) + 1;
  return [addDays(from, -n), addDays(from, -1)];
}

export function occupancy(visits, boxes, from, to, s, now = Infinity) {
  const { openMin, closeMin } = dayWindow(s);
  const act = boxes.filter((b) => b.active);
  const actIds = new Set(act.map((b) => b.id));
  // Buổi: nhãn theo giờ chung; mỗi ngày cắt theo giờ của chính ngày đó (đợt 3)
  const parts = PARTS.map(([key, label, a, b]) => ({ key, label, a, b, fromMin: Math.max(openMin, a ?? openMin), toMin: Math.min(closeMin, b ?? closeMin), minutes: 0, capMin: 0 }))
    .filter((p) => p.toMin > p.fromMin);
  // Sức chứa 1 box mỗi ngày (phút mở cửa đã qua). Ngày nghỉ không tính (không phút, không sức chứa, không lượt);
  // ngày giờ riêng tính theo giờ riêng. Ngày nghỉ mà đã có khách ngồi (đặt nghỉ giữa ngày): tính như ngày mở theo giờ chung (22/12).
  const win = {}, dwin = {};
  const seated = seatedDates(visits);
  const partOf = (p, date) => { const w = dwin[date]; return [atMs(date, Math.max(w.openMin, p.a ?? w.openMin)), atMs(date, Math.min(w.closeMin, p.b ?? w.closeMin))]; };
  const days = eachDate(from, to).map((date) => {
    const ds = daySettings(s, date);
    if (ds.closed && !seated.has(date)) return { date, minutes: 0, capMin: 0, one: 0, closed: true };
    const w = dwin[date] = dayWindow(ds.closed ? s : ds);
    const a = atMs(date, w.openMin), b = Math.min(atMs(date, w.closeMin), now);
    win[date] = [a, b];
    const one = b > a ? (b - a) / MIN : 0;
    parts.forEach((p) => { const [pa, pb] = partOf(p, date); p.capMin += ovMin(pa, pb, a, b) * act.length; });
    return { date, minutes: 0, capMin: one * act.length, one };
  });
  const oneCap = days.reduce((x, d) => x + d.one, 0);
  const nDays = days.filter((d) => d.one > 0).length;
  const byDate = Object.fromEntries(days.filter((d) => !d.closed).map((d) => [d.date, d]));
  const per = Object.fromEntries(act.map((b) => [b.id, { minutes: 0, visits: 0, veN: 0, veMin: 0 }]));
  for (const v of visits) {
    if (!used(v) || !v.inAt || !byDate[v.date] || !actIds.has(v.boxId)) continue;
    const end = v.outAt || now;
    const [a, b] = win[v.date];
    const m = ovMin(v.inAt, end, a, b);
    byDate[v.date].minutes += m;
    parts.forEach((p) => { const [pa, pb] = partOf(p, v.date); p.minutes += ovMin(v.inAt, end, Math.max(a, pa), Math.min(b, pb)); });
    const x = per[v.boxId];
    x.minutes += m; x.visits++;
    if (v.status === 've' && v.outAt) { x.veN++; x.veMin += minutesOf(v); }
  }
  const sumRow = (ids) => {
    const xs = ids.map((id) => per[id]);
    const minutes = xs.reduce((a, x) => a + x.minutes, 0), visits = xs.reduce((a, x) => a + x.visits, 0);
    const veN = xs.reduce((a, x) => a + x.veN, 0), veMin = xs.reduce((a, x) => a + x.veMin, 0);
    return { n: ids.length, minutes: Math.round(minutes), pct: pctOf(minutes, oneCap * ids.length), visits,
      perDay: nDays && ids.length ? r1(visits / nDays / ids.length) : 0, avgMin: veN ? Math.floor(veMin / veN) : null };
  };
  const boxRows = act.map((b) => {
    const { n, ...r } = sumRow([b.id]);
    return { id: b.id, name: b.name, floor: b.floor, window: !!b.window, ...r };
  }).sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0) || a.minutes - b.minutes);
  const grp = (key, label, f) => ({ key, label, ...sumRow(act.filter(f).map((b) => b.id)) });
  const groups = [grp('cua_so', 'Cửa sổ', (b) => b.window), grp('thuong', 'Thường', (b) => !b.window),
    grp('tang1', 'Tầng 1', (b) => Number(b.floor) !== 2), grp('tang2', 'Tầng 2', (b) => Number(b.floor) === 2)];
  // Đặt không đến
  const lostOf = (vs) => {
    // Chỉ đếm khách bỏ hẹn (như ô Không đến): lượt bị nhả vì quán nghỉ / hẹn ngoài giờ riêng không tính
    const booked = vs.filter((v) => v.bookingId && (used(v) || khachVang(v, s)));
    const no = booked.filter((v) => v.status === 'vang');
    const minutes = no.reduce((acc, v) => {
      const st = atMs(v.date, v.startMin ?? dwin[v.date].openMin);
      const mark = (v.log || []).filter((l) => /^(Tự nhả|Không đến)/.test(l.action || '')).pop();
      const end = mark && mark.at && fromMs(mark.at).date === v.date ? Math.min(mark.at, st + (v.durMin || s.holdMin) * MIN) : st + (s.lateMin || 15) * MIN;
      const w = dwin[v.date];
      return acc + ovMin(st, end, atMs(v.date, w.openMin), atMs(v.date, w.closeMin));
    }, 0);
    return { booked: booked.length, count: no.length, pct: pctOf(no.length, booked.length), minutes: Math.round(minutes) };
  };
  const inR = visits.filter((v) => byDate[v.date]);
  const lost = { ...lostOf(inR), link: lostOf(inR.filter(isLink)), staff: lostOf(inR.filter((v) => !isLink(v))) };
  const total = days.reduce((a, d) => a + d.minutes, 0), cap = days.reduce((a, d) => a + d.capMin, 0);
  return {
    minutes: Math.round(total), capMin: cap, pct: pctOf(total, cap), nDays,
    days: days.map((d) => ({ date: d.date, minutes: Math.round(d.minutes), capMin: d.capMin, pct: pctOf(d.minutes, d.capMin), ...(d.closed ? { closed: true } : {}) })),
    parts: parts.map(({ a, b, ...p }) => ({ ...p, minutes: Math.round(p.minutes), pct: pctOf(p.minutes, p.capMin) })),
    boxes: boxRows, groups, lost,
  };
}

// ===== Báo cáo tiền =====
// Phiếu thu chung: tiền trả nằm ở phiếu đầu nhóm (paidWith = null). Huỷ: cộng vào ngày thu, trừ ở ngày huỷ.
const dayOf = (ms) => (ms ? fromMs(ms).date : null);
const paidSum = (o, m) => (o.payments || []).filter((p) => p.method === m).reduce((a, p) => a + p.amount, 0);

export function revenueDaily(orders, from, to) {
  return eachDate(from, to).map((date) => {
    const roots = orders.filter((o) => !o.paidWith && (o.status === 'da_thu' || o.status === 'huy'));
    const paid = roots.filter((o) => dayOf(o.paidAt) === date);
    const voided = roots.filter((o) => o.status === 'huy' && dayOf(o.voidedAt) === date);
    const cash = paid.reduce((a, o) => a + paidSum(o, 'tien_mat'), 0);
    const transfer = paid.reduce((a, o) => a + paidSum(o, 'chuyen_khoan'), 0);
    const voids = -voided.reduce((a, o) => a + paidSum(o, 'tien_mat') + paidSum(o, 'chuyen_khoan'), 0);
    return { date, cash, transfer, voids, total: cash + transfer + voids, count: paid.length };
  });
}

const inRange = (o, from, to) => o.status === 'da_thu' && dayOf(o.paidAt) >= from && dayOf(o.paidAt) <= to;

export function itemSales(orders, from, to) {
  const m = new Map();
  for (const o of orders.filter((x) => inRange(x, from, to))) {
    for (const l of o.lines || []) {
      if (l.voided) continue;
      const cur = m.get(l.name) || { name: l.name, qty: 0, amount: 0 };
      cur.qty += l.qty; cur.amount += l.price * l.qty; m.set(l.name, cur);
    }
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount || (a.name < b.name ? -1 : 1));
}

export function extraMoney(orders, from, to) {
  const os = orders.filter((x) => inRange(x, from, to));
  return { hours: os.reduce((a, o) => a + (o.extraHours || 0), 0), amount: os.reduce((a, o) => a + ((o.priced && o.priced.extraAmount) || 0), 0) };
}

export function discountSummary(orders) {
  const out = { promo: 0, voucher: 0, manual: 0 };
  for (const o of orders) {
    const p = o.priced || {};
    if (p.promo) out[p.promo.source === 'voucher' ? 'voucher' : 'promo'] += p.promo.amount;
    out.manual += p.manualAmount || 0;
  }
  return out;
}
