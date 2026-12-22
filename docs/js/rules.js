// Quy tắc thuần: khoảng giữ box, chống trùng, kiểm phiếu đặt, khách vào, giờ thêm.
import { atMs, fromMs, addDays, dayWindow, daySettings, fmtMin, fmtDur } from './time.js';

export const STATUS_LABEL = { dat: 'Đã đặt', ngoi: 'Đang ngồi', ve: 'Đã về', huy: 'Huỷ', vang: 'Không đến' };
const MIN = 60000;

export function normPhone(s) {
  let d = String(s || '').replace(/\D/g, '');
  // "+84 0366…" (gõ cả 84 lẫn số 0): bỏ 84, phần còn lại đã có 0 thì không thêm 0 nữa (giống app__norm_phone, tệp 09)
  if (d.startsWith('84') && d.length >= 11) d = d[2] === '0' ? d.slice(2) : '0' + d.slice(2);
  return d;
}

// Một phiếu tối đa 3 box, tính cả box đã vào ngồi / đã về của phiếu (giống app_booking_update, tệp 09). '' = được
export function groupBoxError(visitsOfBooking, nBoxes) {
  const used = (visitsOfBooking || []).filter((v) => v.status === 'ngoi' || v.status === 've').length;
  return used && used + nBoxes > 3 ? `Phiếu đã có ${used} box vào, cả phiếu tối đa 3 box` : '';
}

// Che tên khách cho trang công khai: "Minh Anh" → "M*** A**" (giống app__mask_name ở máy chủ)
export function maskName(s) {
  return String(s || '').trim().split(/\s+/).filter(Boolean).map((w) => { const a = Array.from(w); return a[0] + '*'.repeat(a.length - 1); }).join(' ');
}

// Giờ tính thêm: cho phép graceMin sau giờ miễn phí, quá thì làm tròn lên từng giờ tính từ mốc miễn phí
export function extraHours(minutes, s) {
  if (minutes <= s.freeMin + s.graceMin) return 0;
  return Math.ceil((minutes - s.freeMin) / 60);
}

export function suggestBoxCount(people, perBox) {
  return Math.min(3, Math.max(1, Math.ceil((Number(people) || 1) / perBox)));
}

export function holdRange(v, now, s) {
  if (v.status === 'dat') { const from = atMs(v.date, v.startMin); return [from, from + v.durMin * MIN]; }
  if (v.status === 'ngoi') return [v.inAt, Math.max(now, v.inAt + (v.durMin || s.freeMin) * MIN)];
  return null;
}

export function clashes(boxId, range, visits, now, s, ignoreIds = []) {
  return visits.filter((v) => {
    if (v.boxId !== boxId || ignoreIds.includes(v.id)) return false;
    const r = holdRange(v, now, s);
    return r && range[0] < r[1] && r[0] < range[1];
  });
}

const boxName = (boxes, id) => (boxes.find((b) => b.id === id) || { name: id }).name;
const custName = (customers, id) => ((customers || []).find((c) => c.id === id) || { name: 'khách khác' }).name;

function clashText(v, ctx) {
  const name = boxName(ctx.boxes, v.boxId);
  if (v.status === 'ngoi') return `${name} đang có khách ngồi`;
  return `${name} trùng với ${custName(ctx.customers, v.customerId)}, ${fmtMin(v.startMin)}–${fmtMin(v.startMin + v.durMin)}`;
}

export function checkBooking(input, ctx) {
  const s = ctx.settings;
  const fail = (error) => ({ error, warn: null });
  if (!String(input.name || '').trim()) return fail('Nhập tên khách');
  const p = normPhone(input.phone);
  if (p.length < 10 || p.length > 11) return fail('Số điện thoại chưa đúng');
  const ids = input.boxIds || [];
  if (ids.length < 1 || ids.length > 3) return fail('Chọn 1–3 box');
  const today = fromMs(ctx.now).date;
  if (input.date > addDays(today, 6)) return fail('Chỉ đặt trước tối đa 7 ngày');
  const from = atMs(input.date, input.startMin);
  if (from < ctx.now) return fail('Giờ này đã qua');
  const w = dayWindow(daySettings(s, input.date));
  if (input.startMin % 15 || input.durMin % 15 || input.durMin < 15) return fail('Giờ phải theo bước 15 phút');
  if (input.startMin < w.openMin || input.startMin > w.closeMin - 60) return fail(`Giờ đến phải từ ${fmtMin(w.openMin)} tới ${fmtMin(w.closeMin - 60)}`);
  // Giữ box tối đa holdMin (3 giờ) — cả phiếu nhân viên ghi (anh Tiến 03/12) — và không quá giờ đóng cửa
  const durMin = Math.min(input.durMin, s.holdMin || input.durMin, w.closeMin - input.startMin);
  for (const id of ids) {
    const b = ctx.boxes.find((x) => x.id === id);
    if (!b || b.active === false) return fail(`${boxName(ctx.boxes, id)} đang tạm ngừng`);
  }
  const range = [from, from + durMin * MIN];
  for (const id of ids) {
    const c = clashes(id, range, ctx.visits, ctx.now, s, ctx.ignoreVisitIds || []);
    if (c.length) return fail(clashText(c[0], ctx));
  }
  const cap = s.perBox * ids.length;
  return { error: null, warn: Number(input.people) > cap ? `${ids.length} box chỉ chứa ${cap} người` : null, durMin };
}

// Khách vào box lúc này: chặn nếu box đang có người; báo nếu vướng lượt đặt sắp tới
export function checkCheckIn(boxId, ctx, selfVisitId = null) {
  const s = ctx.settings, now = ctx.now, end = now + s.freeMin * MIN;
  const others = ctx.visits.filter((v) => v.id !== selfVisitId);
  const busy = (id) => others.some((v) => v.boxId === id && v.status === 'ngoi');
  const nextDat = (id) => others
    .filter((v) => v.boxId === id && v.status === 'dat')
    .filter((v) => { const r = holdRange(v, now, s); return r[0] < end && r[1] > now; })
    .sort((a, b) => holdRange(a, now, s)[0] - holdRange(b, now, s)[0])[0];
  const alternatives = ctx.boxes.filter((b) => b.active !== false && b.id !== boxId && !busy(b.id) && !nextDat(b.id)).map((b) => b.id);
  const name = boxName(ctx.boxes, boxId);
  if (busy(boxId)) return { block: `${name} đang có khách`, warn: null, alternatives };
  const n = nextDat(boxId);
  let warn = null;
  if (n) {
    const start = holdRange(n, now, s)[0];
    warn = start <= now
      ? `${name} đang giữ cho khách đặt ${fmtMin(n.startMin)}`
      : `${name} có khách đặt ${fmtMin(n.startMin)} — chỉ ngồi được ${fmtDur((start - now) / MIN)}`;
  }
  return { block: null, warn, alternatives };
}

export function freeBoxes(date, startMin, durMin, ctx) {
  const from = atMs(date, startMin), range = [from, from + durMin * MIN];
  return ctx.boxes.filter((b) => b.active !== false && !clashes(b.id, range, ctx.visits, ctx.now, ctx.settings, ctx.ignoreVisitIds || []).length);
}

// ===== Đặt chỗ mới (03/12): giữ tới đóng cửa, khách tự đặt, xếp box, gợi ý vãng lai, tự nhả / tự chuyển =====

export function holdMinutes(startMin, s) {
  return Math.max(0, Math.min(s.holdMin, dayWindow(s).closeMin - startMin));
}

// Mốc giờ khách tự đặt: bước 15 phút từ giờ mở tới đóng cửa − 60; hôm nay bỏ mốc chưa đủ `lead` phút
export function onlineSlots(date, ctx, lead = 30) {
  const ds = daySettings(ctx.settings, date);
  if (ds.closed) return [];
  const { openMin, closeMin } = dayWindow(ds);
  const now = fromMs(ctx.now);
  const earliest = date === now.date ? Math.ceil((now.min + lead) / 15) * 15 : 0;
  const out = [];
  for (let m = openMin; m <= closeMin - 60; m += 15) if (m >= earliest) out.push(m);
  return out;
}

const KINDS = [[1, true], [1, false], [2, true], [2, false]];
const isKind = (b, f, w) => (b.floor || 1) === f && !!b.window === w;
const freeAt = (b, range, ctx) => b.active !== false && !clashes(b.id, range, ctx.visits, ctx.now, ctx.settings, ctx.ignoreVisitIds || []).length;

export function availByKind(date, startMin, ctx) {
  const from = atMs(date, startMin), range = [from, from + holdMinutes(startMin, daySettings(ctx.settings, date)) * MIN];
  const act = ctx.boxes.filter((b) => b.active !== false);
  return KINDS.filter(([f, w]) => act.some((b) => isKind(b, f, w)))
    .map(([f, w]) => ({ floor: f, window: w, left: act.filter((b) => isKind(b, f, w) && freeAt(b, range, ctx)).length }));
}

// Box trống "khít nhất": tổng khoảng trống trước + sau lượt mới nhỏ nhất; hoà → sort nhỏ nhất.
// fallback: đúng loại → cùng cửa sổ/thường tầng khác → mọi box. exclude: box không được chọn.
export function pickBox(date, startMin, durMin, want, ctx, fallback = false, exclude = []) {
  const s = ctx.settings, { openMin, closeMin } = dayWindow(daySettings(s, date));
  const from = atMs(date, startMin), to = from + durMin * MIN, range = [from, to];
  const lo = atMs(date, openMin), hi = atMs(date, closeMin);
  const score = (b) => {
    let before = from - lo, after = hi - to;
    for (const v of ctx.visits) {
      if (v.boxId !== b.id || (ctx.ignoreVisitIds || []).includes(v.id)) continue;
      const r = holdRange(v, ctx.now, s);
      if (!r) continue;
      if (r[1] <= from) before = Math.min(before, from - r[1]);
      if (r[0] >= to) after = Math.min(after, r[0] - to);
    }
    return before + after;
  };
  const tiers = [(b) => isKind(b, want.floor, !!want.window)];
  if (fallback) tiers.push((b) => !!b.window === !!want.window, () => true);
  for (const ok of tiers) {
    const c = ctx.boxes.filter((b) => !exclude.includes(b.id) && ok(b) && freeAt(b, range, ctx))
      .sort((a, b) => score(a) - score(b) || a.sort - b.sort);
    if (c.length) return c[0].id;
  }
  return null;
}

// Box gợi ý cho khách vãng lai: đang trống, trống lâu nhất từ bây giờ
export function suggestWalkIn(ctx) {
  const s = ctx.settings, now = ctx.now, { date, min } = fromMs(now);
  const closeMs = atMs(date, dayWindow(daySettings(s, date)).closeMin);
  let best = null;
  for (const b of [...ctx.boxes].sort((a, c) => a.sort - c.sort)) {
    if (b.active === false) continue;
    let until = closeMs, busy = false;
    for (const v of ctx.visits) {
      if (v.boxId !== b.id) continue;
      if (v.status === 'ngoi') { busy = true; break; }
      const r = holdRange(v, now, s);
      if (!r) continue;
      if (r[0] <= now && r[1] > now) { busy = true; break; }
      if (r[0] > now) until = Math.min(until, r[0]);
    }
    if (busy || until <= now) continue;
    if (!best || until > best.until) best = { boxId: b.id, until };
  }
  return best && { boxId: best.boxId, freeUntilMin: Math.round((best.until - atMs(date, 0)) / MIN) };
}

// Việc tự làm mỗi phút: nhả lượt đặt quá giờ; chuyển lượt sắp tới khỏi box còn khách / tạm ngừng
export function autoActions(ctx) {
  const s = ctx.settings, now = ctx.now, out = [];
  const sitting = new Set(ctx.visits.filter((v) => v.status === 'ngoi').map((v) => v.boxId));
  const off = new Set(ctx.boxes.filter((b) => b.active === false).map((b) => b.id));
  for (const v of ctx.visits) {
    if (v.status !== 'dat') continue;
    const start = atMs(v.date, v.startMin);
    if (now - start > s.lateMin * MIN) { out.push({ type: 'nha', visitId: v.id }); continue; }
    if (start - now > (s.moveBeforeMin ?? 15) * MIN) continue;
    if (!sitting.has(v.boxId) && !off.has(v.boxId)) continue;
    const box = ctx.boxes.find((b) => b.id === v.boxId) || {};
    const want = { floor: v.wantFloor ?? box.floor ?? 1, window: v.wantWindow ?? !!box.window };
    const to = pickBox(v.date, v.startMin, v.durMin, want, { ...ctx, ignoreVisitIds: [v.id] }, true, [v.boxId, ...sitting]);
    out.push(to ? { type: 'chuyen', visitId: v.id, toBoxId: to } : { type: 'ket', visitId: v.id });
  }
  return out;
}
