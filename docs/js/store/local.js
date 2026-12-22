// Bản cắm dữ liệu CHẠY THỬ: lưu trong trình duyệt (localStorage). Cùng giao diện với store/supabase.js.
import * as clock from '../clock.js';
import { atMs, fromMs, addDays, fmtDur, fmtMin, daySettings, dayWindow, openAt } from '../time.js';
import { checkBooking, checkCheckIn, clashes, holdRange, extraHours, normPhone, STATUS_LABEL, holdMinutes, onlineSlots, availByKind, pickBox, autoActions, maskName, groupBoxError } from '../rules.js';
import { addSales, ensureSales, addSalesSample, orderStatsOf, SALES_DEFAULTS } from './local_ban.js';
import { calledLog, RECALL } from '../board.js';

const KEY = 'lelabox.v1';
const MIN = 60000;

export class StoreError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const err = (code, message) => { throw new StoreError(code, message); };
const clashCode = (msg) => (/trùng với|đang có khách/.test(msg) ? 'TRUNG' : 'LOI');
const copy = (x) => JSON.parse(JSON.stringify(x));

export const DEFAULT_SETTINGS = { open: '08:00', close: '23:00', holdMin: 180, freeMin: 180, graceMin: 10, lateMin: 15, perBox: 3, onlineOn: true, moveBeforeMin: 15, shopPhone: '', tiktokUrl: '', ...SALES_DEFAULTS };
const DEFAULT_STAFF = [
  { id: 'u_chu', name: 'Chủ (thử)', role: 'chu', email: 'chu@vi-du.local' },
  { id: 'u_ql', name: 'Quản lý (thử)', role: 'ql', email: 'ql@vi-du.local' },
  { id: 'u_a', name: 'Nhân viên A (thử)', role: 'nv', email: 'a@vi-du.local' },
  { id: 'u_b', name: 'Nhân viên B (thử)', role: 'nv', email: 'b@vi-du.local' },
];

function baseState() {
  return {
    v: 1, seq: 0, me: null, settings: { ...DEFAULT_SETTINGS }, staff: copy(DEFAULT_STAFF),
    boxes: Array.from({ length: 12 }, (_, i) => ({ id: 'b' + (i + 1), name: 'Box ' + (i + 1), active: true, sort: i + 1, floor: i < 6 ? 1 : 2, window: false })),
    customers: [], bookings: [], visits: [],
  };
}

// salesSeed: nạp menu / khuyến mãi / kho mẫu (mặc định theo seed)
export function createLocalStore({ storage = globalThis.localStorage, seed = true, salesSeed = seed } = {}) {
  let volatile = false;
  let st = null;
  try {
    // ?reset=1 chỉ xoá dữ liệu một lần mỗi lần mở trang
    if (!globalThis.__lelaReset && /[?&]reset=1/.test(globalThis.location?.search || '')) { globalThis.__lelaReset = true; storage.removeItem(KEY); }
    const raw = storage.getItem(KEY);
    if (raw) st = JSON.parse(raw);
  } catch { volatile = true; }
  if (!st) { st = baseState(); if (seed) addSample(st); }
  ensureSales(st);
  st.settings = { ...DEFAULT_SETTINGS, ...st.settings };
  if (!Array.isArray(st.settings.specialDays)) st.settings.specialDays = [];   // ngày nghỉ / giờ riêng (đợt 3, máy chủ: bảng special_days)
  st.boxes.forEach((b, i) => { if (b.floor == null) b.floor = i < 6 ? 1 : 2; if (b.window == null) b.window = false; });
  if (salesSeed) addSalesSample(st);
  const save = () => { if (volatile) return; try { storage.setItem(KEY, JSON.stringify(st)); } catch { volatile = true; api.volatile = true; } };
  save();

  const id = () => 'x' + (++st.seq);
  const me = () => st.staff.find((u) => u.id === st.me) || null;
  const needMe = () => me() || err('QUYEN', 'Chưa đăng nhập');
  const needChu = () => { const u = needMe(); if (u.role !== 'chu') err('QUYEN', 'Chỉ Chủ được làm việc này'); return u; };
  const visit = (vid) => st.visits.find((v) => v.id === vid) || err('LOI', 'Không tìm thấy lượt');
  // Như app__check_sit ở máy chủ: box tạm ngừng không cho khách vào / chuyển khách đang ngồi tới
  const needActive = (boxId) => { const b = st.boxes.find((x) => x.id === boxId); if (!b || b.active === false) err('LOI', 'Box này đang tạm ngừng'); };
  const log = (v, action, detail = '') => { (v.log ||= []).push({ at: clock.now(), by: needMe().name, action, detail }); };
  const live = () => st.visits.filter((v) => v.status === 'dat' || v.status === 'ngoi');
  const ctx = (extra = {}) => ({ settings: st.settings, boxes: st.boxes, customers: st.customers, visits: live(), now: clock.now(), ignoreVisitIds: [], ...extra });
  // ===== Ngày nghỉ / giờ riêng (đợt 3, giống app_special_day_* + app__special_affected ở máy chủ) =====
  const closedGuard = (date) => { if (daySettings(st.settings, date).closed) err('LOI', 'Quán nghỉ ngày này'); };
  const todayVn = () => fromMs(clock.now()).date;
  const dayArg = (d) => { const x = String(d || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(x)) err('LOI', 'Chọn ngày'); if (x < todayVn()) err('LOI', 'Ngày đã qua'); return x; };
  // Lượt còn Đã đặt của ngày nằm ngoài giờ của ngày đó: ngày nghỉ mọi lượt; giờ riêng lượt bắt đầu trước giờ mở / giữ box quá giờ đóng
  const affectedOf = (date) => {
    const ds = daySettings(st.settings, date), w = dayWindow(ds);
    const bx = (v) => st.boxes.find((b) => b.id === v.boxId), cu = (v) => st.customers.find((c) => c.id === v.customerId);
    return st.visits.filter((v) => v.date === date && v.status === 'dat' && (ds.closed || v.startMin < w.openMin || v.startMin + (v.durMin || 0) > w.closeMin))
      .sort((a, b) => a.startMin - b.startMin || ((bx(a) || {}).sort || 0) - ((bx(b) || {}).sort || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((v) => ({ id: v.id, startMin: v.startMin, durMin: v.durMin, box: bx(v) ? bx(v).name : null, name: cu(v) ? cu(v).name : null, phone: cu(v) ? cu(v).phone : null }));
  };
  const daysFrom = () => st.settings.specialDays.filter((d) => d.date >= todayVn());

  function upsertCustomer({ name, phone, tiktok }) {
    const p = normPhone(phone);
    let c = p && st.customers.find((x) => normPhone(x.phone) === p);
    if (c) { c.name = String(name).trim() || c.name; if (tiktok) c.tiktok = tiktok; return c; }
    c = { id: id(), name: String(name).trim(), phone: p, tiktok: tiktok || '', createdAt: clock.now() };
    st.customers.push(c);
    return c;
  }
  // Thẻ một khách (như app__customer_card): 15 lượt gần nhất (mới nhất trước), số lần đến, số lần không đến, box hay ngồi, ngày tạo
  const visitAt = (v) => v.inAt || atMs(v.date, v.startMin || 0);
  function card(c) {
    const vs = st.visits.filter((v) => v.customerId === c.id).sort((a, b) => visitAt(b) - visitAt(a));
    const count = {}; vs.filter((v) => v.status === 've' || v.status === 'ngoi').forEach((v) => { count[v.boxId] = (count[v.boxId] || 0) + 1; });
    const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
    return copy({ customer: c, visits: vs.slice(0, 15), visitsCount: Object.values(count).reduce((a, x) => a + x, 0), noShows: noShowsOfC(c.id),
      topBox: top ? (st.boxes.find((b) => b.id === top[0]) || {}).name : null, createdAt: c.createdAt ?? null });
  }
  // Số lần không đến (như app__no_shows): đếm theo PHIẾU — phiếu có box bị nhả mà không box nào của phiếu có khách vào;
  // phiếu 2–3 box cùng bị nhả là 1 lần; lượt không có phiếu tính riêng từng lượt; lượt nhả lúc quán đóng (ngày nghỉ / hẹn ngoài giờ riêng) không tính
  const noShowsOfC = (cid) => {
    const came = new Set(st.visits.filter((v) => v.bookingId && (v.status === 'ngoi' || v.status === 've')).map((v) => v.bookingId));
    return new Set(st.visits.filter((v) => v.customerId === cid && v.status === 'vang' && !(v.bookingId && came.has(v.bookingId))
      && openAt(st.settings, v.date, v.startMin ?? dayWindow(daySettings(st.settings, v.date)).openMin)).map((v) => v.bookingId || v.id)).size;
  };
  function splitPeople(people, n) {
    const out = []; let left = Math.max(1, Number(people) || 1);
    for (let i = 0; i < n; i++) { const k = i === n - 1 ? Math.max(1, left) : Math.min(st.settings.perBox, Math.max(1, left - (n - 1 - i))); out.push(k); left -= k; }
    return out;
  }
  function finish(v) {
    v.minutes = Math.floor((v.outAt - v.inAt) / MIN);
    v.extra = extraHours(v.minutes, st.settings);
    return { visit: copy(v), minutes: v.minutes, extra: v.extra };
  }

  // Khách về (dùng chung cho nút Khách về cũ và Thanh toán)
  function checkOutVisit(v, outAt = null) {
    if (v.status !== 'ngoi') err('LOI', 'Lượt này không đang ngồi');
    const out = outAt == null ? Math.max(clock.now(), v.inAt) : Number(outAt);
    if (outAt != null && !(out > v.inAt)) err('LOI', 'Giờ ra phải sau giờ vào');
    if (out > clock.now() + MIN) err('LOI', 'Giờ ra chưa tới');
    v.status = 've'; v.outAt = out;
    const res = finish(v);
    log(v, 'Khách về', `Ngồi ${fmtDur(res.minutes)} → thêm ${res.extra} giờ`);
    res.visit = copy(v); return res;
  }

  const sysLog = (v, by, action, detail = '') => { (v.log ||= []).push({ at: clock.now(), by, action, detail }); };
  const bname = (bid) => (st.boxes.find((b) => b.id === bid) || { name: bid }).name;
  // Quá 10 lượt khách tự đặt trong 10 phút → tạm dừng (giống app__online_paused ở máy chủ)
  // Tạm dừng đặt online 30 phút kể từ lúc có ≥10 phiếu link trong 10 phút (tính từ dữ liệu, không cần lưu mốc)
  const onlinePaused = () => {
    const link = st.bookings.filter((k) => k.channel === 'link').map((k) => k.createdAt);
    return link.some((t) => clock.now() - t < 30 * MIN && link.filter((u) => u <= t && t - u < 10 * MIN).length >= 10);
  };
  function runTick() {
    const acts = autoActions(ctx());
    const res = { nha: 0, chuyen: 0, ket: [] };
    for (const a of acts) {
      const v = st.visits.find((x) => x.id === a.visitId);
      if (a.type === 'nha') { v.status = 'vang'; sysLog(v, 'Hệ thống', 'Tự nhả: quá 15 phút chưa đến'); res.nha++; }
      else if (a.type === 'chuyen') {
        // Lý do đúng như app__tick (tệp 09): box tạm ngừng hay box còn khách
        const from = bname(v.boxId), off = (st.boxes.find((b) => b.id === v.boxId) || {}).active === false;
        v.boxId = a.toBoxId; sysLog(v, 'Hệ thống', `Tự chuyển từ ${from} vì ${off ? 'box tạm ngừng' : 'còn khách'}`, `${from} → ${bname(a.toBoxId)}`); res.chuyen++;
      }
      else res.ket.push(a.visitId);
    }
    st.lastAuto = { at: clock.now(), ket: res.ket };
    if (acts.length) save();
    return res;
  }

  // ===== Khách xem / đổi / huỷ lượt của mình (giống tệp 06 ở máy chủ) =====
  const tickets = new Map();   // vé → { phone, exp }
  const ticketOk = (phone, t) => { const x = t && tickets.get(t); return !!x && x.phone === phone && x.exp > clock.now(); };
  const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const phoneOfVisit = (v) => normPhone((st.customers.find((c) => c.id === v.customerId) || {}).phone);
  const mineOf = (phone) => st.visits.filter((v) => v.status === 'dat' && v.customerId && phoneOfVisit(v) === phone);
  const boxesOf = (bookingId) => st.visits.filter((x) => x.bookingId === bookingId && (x.status === 'dat' || x.status === 'ngoi')).length;
  const tooLate = (v) => atMs(v.date, v.startMin) - 30 * MIN <= clock.now();
  function pubBookingOf(phone, bookingId = null) {
    const sortOf = (v) => (st.boxes.find((b) => b.id === v.boxId) || {}).sort || 0;
    const mine = mineOf(phone).filter((v) => !bookingId || v.bookingId === bookingId)
      .sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin || sortOf(a) - sortOf(b));
    if (!mine.length) return null;
    const v = mine[0], b = st.boxes.find((x) => x.id === v.boxId) || {}, c = st.customers.find((x) => x.id === v.customerId);
    const n = boxesOf(v.bookingId), late = tooLate(v);
    return { id: v.bookingId, date: v.date, startMin: v.startMin, durMin: v.durMin, holdTo: fmtMin(v.startMin + v.durMin), floor: b.floor || 1, window: !!b.window,
      name: maskName(c && c.name), boxes: n, count: new Set(mineOf(phone).map((x) => x.bookingId)).size,
      canEdit: n === 1 && !late, why: n > 1 ? 'nhieu' : late ? 'muon' : '' };
  }
  function pubMine(phone, bookingId, what) {
    const v = mineOf(phone).find((x) => x.bookingId === bookingId);
    if (!v) err('LOI', 'Không tìm thấy lượt đặt, có thể quán vừa đổi hoặc huỷ');
    if (boxesOf(v.bookingId) > 1) err('LOI', `Lượt này giữ nhiều box, muốn ${what} vui lòng gọi hotline của quán`);
    if (tooLate(v)) err('LOI', `Đã quá giờ tự ${what}, vui lòng gọi hotline của quán`);
    return v;
  }

  const api = {
    volatile,
    kind: 'local',

    // ===== Khách tự đặt (không cần đăng nhập) =====
    async pubInfo() {
      const s = st.settings, n = fromMs(clock.now());
      const days = Array.from({ length: 7 }, (_, i) => { const date = addDays(n.date, i), ds = daySettings(s, date); return { date, closed: ds.closed, open: ds.open, close: ds.close, note: ds.note }; });
      return { onlineOn: s.onlineOn !== false, open: s.open, close: s.close, shopPhone: s.shopPhone || '', tiktokUrl: s.tiktokUrl || '', today: n.date, nowMin: n.min, days };
    },
    async pubAvail(date, startMin) { closedGuard(String(date)); runTick(); return availByKind(date, Number(startMin), ctx()); },
    async pubBook(p) {
      const s = st.settings, now = clock.now();
      if (s.onlineOn === false) err('LOI', 'Hiện quán nhận đặt qua tin nhắn');
      if (onlinePaused()) err('LOI', 'Đặt online đang tạm dừng, vui lòng nhắn quán');
      const name = String(p.name || '').trim(), phone = normPhone(p.phone);
      if (!name) err('LOI', 'Nhập tên của bạn');
      if (name.length > 60) err('LOI', 'Tên dài quá');
      const ghiKh = String(p.note || '').replace(/\s+/g, ' ').trim();
      if (ghiKh.length > 200) err('LOI', 'Ghi chú dài quá (tối đa 200 chữ)');
      if (phone.length < 10 || phone.length > 11) err('LOI', 'Số điện thoại chưa đúng');
      const date = String(p.date), startMin = Number(p.startMin), start = atMs(date, startMin);
      closedGuard(date);
      if (start < now) err('LOI', 'Giờ này đã qua');
      if (start < now + 30 * MIN) err('LOI', 'Phải đặt trước ít nhất 30 phút');
      if (date > addDays(fromMs(now).date, 6)) err('LOI', 'Chỉ đặt trước tối đa 7 ngày');
      if (!onlineSlots(date, ctx()).includes(startMin)) err('LOI', 'Giờ này quán không nhận đặt online');
      runTick();
      const dup = live().some((v) => v.status === 'dat' && v.customerId && normPhone((st.customers.find((c) => c.id === v.customerId) || {}).phone) === phone);
      if (dup) err('LOI', 'Số này đã có lượt đặt, nhắn quán để đổi');
      const want = { floor: Number(p.floor) === 2 ? 2 : 1, window: !!p.window };
      const durMin = holdMinutes(startMin, daySettings(s, date));
      const boxId = pickBox(date, startMin, durMin, want, ctx());
      if (!boxId) err('TRUNG', 'Vừa hết box loại này, chọn loại hoặc giờ khác');
      // SĐT đã có: giữ tên khách cũ (người lạ không đổi được tên), tên gõ vào ghi ở phiếu để nhân viên so
      const old = st.customers.find((x) => normPhone(x.phone) === phone);
      const c = old || upsertCustomer({ name, phone });
      const note = [old && old.name !== name ? `Tên khách nhập: ${name}` : '', ghiKh ? `Khách ghi: ${ghiKh}` : ''].filter(Boolean).join(' · ');
      const k = { id: id(), customerId: c.id, date, startMin, durMin, people: 1, channel: 'link', note, createdBy: 'Khách tự đặt', createdAt: now, wantFloor: want.floor, wantWindow: want.window };
      st.bookings.push(k);
      const v = { id: id(), bookingId: k.id, boxId, customerId: c.id, status: 'dat', date, startMin, durMin, inAt: null, outAt: null, people: 1, wantFloor: want.floor, wantWindow: want.window, log: [] };
      sysLog(v, 'Khách tự đặt', 'Khách tự đặt qua link', `${want.floor === 2 ? 'Tầng 2' : 'Tầng 1'} · ${want.window ? 'cửa sổ' : 'thường'}`);
      st.visits.push(v); save();
      return { date, startMin, holdTo: fmtMin(startMin + durMin), floor: want.floor, window: want.window };
    },
    // Tra số: cấp vé 60 phút gắn với số đó (giống app_pub_lookup; bản thử không có ô Cloudflare)
    async pubLookup(p) {
      const phone = normPhone(p && p.phone);
      if (phone.length < 10 || phone.length > 11) err('LOI', 'Số điện thoại chưa đúng');
      let t = p.ticket;
      if (!ticketOk(phone, t)) t = Array.from({ length: 4 }, () => Math.random().toString(16).slice(2, 18).padEnd(16, '0')).join('');
      tickets.set(t, { phone, exp: clock.now() + 60 * MIN });
      runTick();
      return { ticket: t, booking: pubBookingOf(phone) };
    },
    async pubChange(p) {
      const s = st.settings, now = clock.now(), phone = normPhone(p.phone);
      if (!ticketOk(phone, p.ticket)) err('LOI', 'Phiên đã hết hạn, nhập lại số điện thoại');
      if (s.onlineOn === false) err('LOI', 'Hiện quán nhận đặt qua tin nhắn');
      runTick();
      const v = pubMine(phone, p.bookingId, 'đổi');
      const date = String(p.date), startMin = Number(p.startMin), start = atMs(date, startMin);
      closedGuard(date);
      if (start < now) err('LOI', 'Giờ này đã qua');
      if (start < now + 30 * MIN) err('LOI', 'Phải đặt trước ít nhất 30 phút');
      if (date > addDays(fromMs(now).date, 6)) err('LOI', 'Chỉ đặt trước tối đa 7 ngày');
      if (!onlineSlots(date, ctx()).includes(startMin)) err('LOI', 'Giờ này quán không nhận đặt online');
      const b = st.boxes.find((x) => x.id === v.boxId) || {};
      const want = { floor: Number(p.floor) === 2 ? 2 : 1, window: !!p.window };
      if (date === v.date && startMin === v.startMin && want.floor === (b.floor || 1) && want.window === !!b.window) err('LOI', 'Chưa đổi gì so với lượt đang giữ');
      const durMin = holdMinutes(startMin, daySettings(s, date));
      const boxId = pickBox(date, startMin, durMin, want, ctx({ ignoreVisitIds: [v.id] }));
      if (!boxId) err('TRUNG', 'Vừa hết box loại này, chọn loại hoặc giờ khác');
      const old = { date: v.date, startMin: v.startMin, holdTo: fmtMin(v.startMin + v.durMin), floor: b.floor || 1, window: !!b.window };
      const from = `${dm(v.date)} ${fmtMin(v.startMin)} ${bname(v.boxId)}`;
      const k = st.bookings.find((x) => x.id === v.bookingId);
      if (k) Object.assign(k, { date, startMin, durMin, wantFloor: want.floor, wantWindow: want.window });
      if (date !== v.date && calledLog(v)) sysLog(v, 'Khách tự đổi', RECALL, `Hẹn mới ${dm(date)} ${fmtMin(startMin)}`);   // như trigger visits_recall
      Object.assign(v, { boxId, date, startMin, durMin, wantFloor: want.floor, wantWindow: want.window });
      sysLog(v, 'Khách tự đổi', 'Khách tự đổi qua link', `${from} → ${dm(date)} ${fmtMin(startMin)} ${bname(boxId)}`);
      save();
      return { old, booking: pubBookingOf(phone, v.bookingId) };
    },
    async pubCancel(p) {
      const phone = normPhone(p.phone);
      if (!ticketOk(phone, p.ticket)) err('LOI', 'Phiên đã hết hạn, nhập lại số điện thoại');
      runTick();
      const v = pubMine(phone, p.bookingId, 'huỷ');
      const b = st.boxes.find((x) => x.id === v.boxId) || {};
      v.status = 'huy';
      sysLog(v, 'Khách tự huỷ', 'Khách tự huỷ qua link', `${dm(v.date)} ${fmtMin(v.startMin)} ${bname(v.boxId)}`);
      save();
      return { date: v.date, startMin: v.startMin, holdTo: fmtMin(v.startMin + v.durMin), floor: b.floor || 1, window: !!b.window };
    },
    async tick() { return runTick(); },

    async me() { return me() && copy(me()); },
    async login(userId) { if (!st.staff.some((u) => u.id === userId)) err('LOI', 'Không có người này'); st.me = userId; save(); return copy(me()); },
    async logout() { st.me = null; save(); },
    async listStaff() { return copy(st.staff); },
    async saveStaff(u) {
      needChu();
      if (!String(u.name || '').trim()) err('LOI', 'Nhập tên nhân viên');
      if (!['chu', 'ql', 'nv'].includes(u.role)) err('LOI', 'Chọn vai trò');
      const cur = u.id && st.staff.find((x) => x.id === u.id);
      // Email trùng người khác (không kể chữ hoa / khoảng trắng) → báo như app_staff_save (tệp 09)
      const em = String(u.email || '').trim().toLowerCase();
      if (em && st.staff.some((x) => x !== cur && String(x.email || '').trim().toLowerCase() === em)) err('LOI', 'Email này đã có trong danh sách nhân viên');
      if (cur) Object.assign(cur, { name: u.name.trim(), role: u.role, email: u.email || '' });
      else st.staff.push({ id: id(), name: u.name.trim(), role: u.role, email: u.email || '' });
      save(); return copy(st.staff);
    },

    async getSettings() { return copy(st.settings); },
    async saveSettings(s) {
      needChu();
      const n = { ...st.settings, ...s, specialDays: st.settings.specialDays };   // ngày riêng lưu riêng (saveSpecialDay)
      for (const k of ['holdMin', 'freeMin', 'graceMin', 'lateMin', 'perBox', 'extraPrice', 'minPerPerson', 'noOrderMin', 'moveBeforeMin']) n[k] = Number(n[k]);
      n.onlineOn = n.onlineOn !== false && n.onlineOn !== 'false'; n.shopPhone = String(n.shopPhone || '').trim(); n.tiktokUrl = String(n.tiktokUrl || '').trim();
      n.paper = String(n.paper); n.shopName = String(n.shopName || '').trim() || 'Lela Box'; n.billFooter = String(n.billFooter || '').trim();
      if (!Number.isInteger(n.extraPrice) || n.extraPrice < 0 || !(n.minPerPerson >= 0 && n.minPerPerson <= 5) || !(n.noOrderMin >= 0) || !['58', '80'].includes(n.paper)) err('LOI', 'Số chưa hợp lệ');
      if (!/^\d{2}:(00|30)$/.test(n.open) || !/^\d{2}:(00|30)$/.test(n.close)) err('LOI', 'Giờ mở / đóng cửa phải tròn giờ hoặc rưỡi (vd 08:00, 08:30)');
      if (n.close <= n.open) err('LOI', 'Giờ đóng cửa phải sau giờ mở cửa');
      if (n.perBox < 1 || n.freeMin < 30 || n.holdMin < 30) err('LOI', 'Số chưa hợp lệ');
      if (!(n.moveBeforeMin >= 0 && n.moveBeforeMin <= 60)) err('LOI', 'Số chưa hợp lệ');   // như tệp 03: 0–60 phút
      st.settings = n; save(); return copy(n);
    },

    async saveSpecialDay(p) {
      needChu();
      const date = dayArg(p && p.date);
      const note = String(p.note || '').replace(/\s+/g, ' ').trim();
      if (note.length > 100) err('LOI', 'Ghi chú dài quá (tối đa 100 chữ)');
      const closed = p.closed === true || p.closed === 'true';
      let open = null, close = null;
      if (!closed) {
        open = String(p.open || ''); close = String(p.close || '');
        if (!open || !close) err('LOI', 'Chọn giờ mở và giờ đóng cửa');
        if (!/^([01]\d|2[0-3]):(00|30)$/.test(open) || !/^([01]\d|2[0-3]):(00|30)$/.test(close)) err('LOI', 'Giờ mở / đóng cửa phải tròn giờ hoặc rưỡi (vd 08:00, 08:30)');
        if (close <= open) err('LOI', 'Giờ đóng cửa phải sau giờ mở cửa');
      }
      st.settings.specialDays = [...st.settings.specialDays.filter((d) => d.date !== date), { date, closed, open, close, note }]
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      save(); return copy({ days: daysFrom(), affected: affectedOf(date) });
    },
    async deleteSpecialDay(day) {
      needChu();
      const date = dayArg(day);
      st.settings.specialDays = st.settings.specialDays.filter((d) => d.date !== date);   // không có thì thôi (bấm đúp không báo lỗi)
      save(); return copy({ days: daysFrom(), affected: affectedOf(date) });
    },

    async listBoxes({ all = false } = {}) { return copy(st.boxes.filter((b) => all || b.active).sort((a, b) => a.sort - b.sort)); },
    async saveBox(b) {
      needChu();
      if (!String(b.name || '').trim()) err('LOI', 'Nhập tên box');
      const cur = b.id && st.boxes.find((x) => x.id === b.id);
      const fw = (x) => ({ floor: Number(b.floor ?? x.floor ?? 1) === 2 ? 2 : 1, window: b.window != null ? !!b.window : !!x.window });
      if (cur) Object.assign(cur, { name: b.name.trim(), active: b.active !== false, sort: Number(b.sort ?? cur.sort), ...fw(cur) });
      else st.boxes.push({ id: id(), name: b.name.trim(), active: b.active !== false, sort: Math.max(0, ...st.boxes.map((x) => x.sort)) + 1, ...fw({}) });
      save(); return copy(st.boxes);
    },

    async snapshot(date) {
      runTick();
      return copy({
        settings: st.settings, boxes: [...st.boxes].sort((a, b) => a.sort - b.sort), customers: st.customers.map((c) => ({ ...c, noShows: noShowsOfC(c.id) })), bookings: st.bookings,
        visits: st.visits.filter((v) => v.date === date || v.status === 'ngoi'),
        orderStats: orderStatsOf(st),
        auto: { ket: (st.lastAuto && st.lastAuto.ket) || [], onlinePaused: onlinePaused() },
      });
    },
    async visitsRange(from, to) { return copy(st.visits.filter((v) => v.date >= from && v.date <= to)); },

    async createBooking(input) {
      needMe();
      const r = checkBooking(input, ctx());
      if (r.error) err(clashCode(r.error), r.error);
      const c = upsertCustomer(input);
      const k = { id: id(), customerId: c.id, date: input.date, startMin: input.startMin, durMin: r.durMin, people: Number(input.people) || 1, channel: input.channel || 'tiktok', note: input.note || '', createdBy: needMe().name, createdAt: clock.now() };
      st.bookings.push(k);
      const ppl = splitPeople(k.people, input.boxIds.length);
      const vs = input.boxIds.map((boxId, i) => {
        const v = { id: id(), bookingId: k.id, boxId, customerId: c.id, status: 'dat', date: k.date, startMin: k.startMin, durMin: k.durMin, inAt: null, outAt: null, people: ppl[i], log: [] };
        log(v, 'Đặt trước', `${input.boxIds.length} box`); st.visits.push(v); return v;
      });
      save(); return copy({ booking: k, visits: vs });
    },

    async updateBooking(bookingId, input) {
      needMe();
      const k = st.bookings.find((x) => x.id === bookingId) || err('LOI', 'Không tìm thấy phiếu');
      const mine = st.visits.filter((v) => v.bookingId === k.id);
      const open = mine.filter((v) => v.status === 'dat');
      const sameTime = input.date === k.date && input.startMin === k.startMin;
      const now = clock.now();
      // Phiếu đang trễ mà không đổi giờ thì vẫn sửa được thông tin
      const ctxNow = sameTime ? Math.min(now, atMs(k.date, k.startMin)) : now;
      const r = checkBooking(input, ctx({ ignoreVisitIds: open.map((v) => v.id), now: ctxNow }));
      if (r.error) err(clashCode(r.error), r.error);
      const gb = groupBoxError(mine, input.boxIds.length);
      if (gb) err('LOI', gb);
      const c = upsertCustomer(input);
      Object.assign(k, { customerId: c.id, date: input.date, startMin: input.startMin, durMin: r.durMin, people: Number(input.people) || 1, channel: input.channel || k.channel, note: input.note || '' });
      const ppl = splitPeople(k.people, input.boxIds.length);
      input.boxIds.forEach((boxId, i) => {
        let v = open.find((x) => x.boxId === boxId);
        if (!v) { v = { id: id(), bookingId: k.id, boxId, status: 'dat', inAt: null, outAt: null, log: [] }; st.visits.push(v); log(v, 'Thêm box vào phiếu'); }
        else {
          if (v.date !== k.date && calledLog(v)) log(v, RECALL, `Hẹn mới ${dm(k.date)} ${fmtMin(k.startMin)}`);   // như trigger visits_recall
          log(v, 'Sửa phiếu');
        }
        Object.assign(v, { customerId: c.id, date: k.date, startMin: k.startMin, durMin: k.durMin, people: ppl[i] });
      });
      open.filter((v) => !input.boxIds.includes(v.boxId)).forEach((v) => { v.status = 'huy'; log(v, 'Bỏ box khỏi phiếu'); });
      save(); return copy({ booking: k, visits: st.visits.filter((v) => v.bookingId === k.id) });
    },

    async cancelBooking(bookingId) {
      needMe();
      st.visits.filter((v) => v.bookingId === bookingId && v.status === 'dat').forEach((v) => { v.status = 'huy'; log(v, 'Huỷ phiếu'); });
      save(); return true;
    },

    async walkIn({ boxId, people, name, phone }) {
      needMe();
      needActive(boxId);
      const r = checkCheckIn(boxId, ctx());
      if (r.block) err('TRUNG', r.block);
      const now = clock.now();
      const c = normPhone(phone).length >= 10 ? upsertCustomer({ name: name || 'Khách', phone }) : null;
      const v = { id: id(), bookingId: null, boxId, customerId: c ? c.id : null, guestName: c ? '' : String(name || '').trim(), status: 'ngoi', date: fromMs(now).date, startMin: null, durMin: st.settings.freeMin, inAt: now, outAt: null, people: Number(people) || 1, log: [] };
      log(v, 'Khách vào (vãng lai)', r.warn || ''); st.visits.push(v); save(); return copy(v);
    },

    async checkIn(visitId) {
      needMe();
      const v = visit(visitId);
      if (v.status !== 'dat') err('LOI', 'Lượt này không ở trạng thái Đã đặt');
      needActive(v.boxId);
      const r = checkCheckIn(v.boxId, ctx(), v.id);
      if (r.block) err('TRUNG', r.block);
      v.status = 'ngoi'; v.inAt = clock.now(); log(v, 'Khách vào'); save(); return copy(v);
    },

    // outAt: giờ ra thật (mặc định lúc này) — dùng khi quên bấm, hôm sau mới bấm
    async checkOut(visitId, outAt = null) {
      needMe();
      const v = visit(visitId);
      const res = checkOutVisit(v, outAt);
      save(); return res;
    },

    // Nhân viên đã gọi xác nhận khách từng không đến: một cuộc gọi cho cả phiếu — mọi box còn Đã đặt của cùng phiếu đều ghi, mỗi box một lần
    async visitCalled(visitId) {
      needMe();
      const v = visit(visitId);
      if (v.status !== 'dat') err('LOI', 'Lượt này không ở trạng thái Đã đặt');
      let changed = false;
      for (const x of st.visits.filter((y) => y.status === 'dat' && (y.id === v.id || (v.bookingId && y.bookingId === v.bookingId)))) {
        if (calledLog(x)) continue;   // đã gọi (và chưa đổi sang ngày khác)
        log(x, 'Đã gọi xác nhận', `Hẹn ${fmtMin(x.startMin)} · ${(st.boxes.find((b) => b.id === x.boxId) || { name: x.boxId }).name}`);
        changed = true;
      }
      if (changed) save();
      return copy(v);
    },

    async noShow(visitId) {
      needMe();
      const v = visit(visitId);
      if (v.status !== 'dat') err('LOI', 'Lượt này không ở trạng thái Đã đặt');
      v.status = 'vang'; log(v, 'Không đến'); save(); return copy(v);
    },

    async moveBox(visitId, boxId) {
      needMe();
      const v = visit(visitId), tb = st.boxes.find((b) => b.id === boxId);
      // như app_move_box (tệp 10): box không có → LOI; đổi sang chính box đang giữ → không làm gì
      if (!tb) err('LOI', 'Không tìm thấy box này, tải lại trang');
      if (v.status !== 'ngoi' && v.status !== 'dat') err('LOI', 'Lượt này đã xong');
      if (v.boxId === boxId) return copy(v);
      if (v.status === 'ngoi') { needActive(boxId); const r = checkCheckIn(boxId, ctx(), v.id); if (r.block) err('TRUNG', r.block); }
      else {
        if (tb.active === false) err('LOI', `${tb.name} đang tạm ngừng`);
        const c = clashes(boxId, holdRange(v, clock.now(), st.settings), live(), clock.now(), st.settings, [v.id]);
        if (c.length) err('TRUNG', `${tb.name} đã có người giữ giờ này`);
      }
      const from = (st.boxes.find((b) => b.id === v.boxId) || {}).name;
      v.boxId = boxId;
      // Lượt khách tự đặt (có loại box khách chọn): nhân viên đổi box thì nhớ loại box mới — máy tự chuyển sau này không kéo về loại cũ
      if (v.status === 'dat' && (v.wantFloor != null || v.wantWindow != null)) {
        const want = { wantFloor: tb.floor || 1, wantWindow: !!tb.window };
        Object.assign(v, want);
        const k = st.bookings.find((x) => x.id === v.bookingId); if (k) Object.assign(k, want);
      }
      log(v, 'Đổi box', `${from} → ${tb.name}`); save(); return copy(v);
    },

    async editTimes(visitId, { inAt, outAt }) {
      needMe();
      const v = visit(visitId);
      if (!['ngoi', 've'].includes(v.status)) err('LOI', 'Chỉ sửa giờ của lượt đã vào');
      const nIn = inAt ? Number(inAt) : v.inAt, nOut = outAt ? Number(outAt) : v.outAt;
      if (nOut && nIn && nOut <= nIn) err('LOI', 'Giờ ra phải sau giờ vào');
      if ((nIn && nIn > clock.now() + MIN) || (nOut && nOut > clock.now() + MIN)) err('LOI', 'Giờ này chưa tới');
      v.inAt = nIn; v.outAt = nOut;
      let res = { visit: v, minutes: null, extra: null };
      if (v.status === 've') res = finish(v);
      log(v, 'Sửa giờ vào/ra', v.minutes != null ? `Ngồi ${fmtDur(v.minutes)} → thêm ${v.extra} giờ` : '');
      save(); return { visit: copy(v), minutes: res.minutes, extra: res.extra };
    },

    async findCustomers(q) {
      const s = String(q || '').trim();
      if (s.length < 2) return [];
      const n = norm(s), d = s.replace(/\D/g, '');
      return st.customers
        .filter((c) => norm(c.name).includes(n) || (d.length >= 3 && normPhone(c.phone).includes(d)) || (c.tiktok && norm(c.tiktok).includes(n.replace(/^@/, ''))))
        .slice(0, 20)
        .map(card);
    },

    // Ba danh sách trang Khách (như app_customers_lists), mỗi danh sách tối đa 30:
    // moi = tạo trong 7 ngày, mới nhất trước · nhieu = đến nhiều nhất · vang = từng không đến; bằng số thì gần đây hơn lên trước
    async customersLists() {
      needMe();
      const cards = st.customers.map(card), weekAgo = clock.now() - 7 * 24 * 60 * MIN;
      const last = (x, sts) => Math.max(0, ...st.visits.filter((v) => v.customerId === x.customer.id && sts.includes(v.status)).map(visitAt));   // mọi lượt, không chỉ 15 lượt trên thẻ
      const most = (key, sts) => cards.filter((x) => x[key] > 0).sort((a, b) => b[key] - a[key] || last(b, sts) - last(a, sts)).slice(0, 30);
      return {
        moi: cards.filter((x) => x.createdAt != null && x.createdAt >= weekAgo).sort((a, b) => b.createdAt - a.createdAt).slice(0, 30),
        nhieu: most('visitsCount', ['ngoi', 've']),
        vang: most('noShows', ['vang']),
      };
    },
  };
  addSales(api, { st: () => st, save, id, needMe, err, copy, log, clock, visit, live, ctx, checkOutVisit });
  api.volatile = volatile;
  api.statusLabel = STATUS_LABEL;
  return api;
}

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

// Dữ liệu mẫu (khách giả) quanh thời điểm hiện tại của đồng hồ
function addSample(st) {
  const now = clock.now();
  const { date: today, min: nowMin } = fromMs(now);
  let n = 0; const nid = () => 's' + (++n);
  const by = 'Dữ liệu mẫu';
  const cust = Array.from({ length: 6 }, (_, i) => ({ id: 'c' + (i + 1), name: 'Khách mẫu ' + (i + 1), phone: '090000000' + (i + 1), tiktok: '@khach.mau' + (i + 1) }));
  st.customers.push(...cust);
  const L = (action) => [{ at: now, by, action, detail: '' }];
  const sit = (box, agoMin, people, customerId = null) => st.visits.push({ id: nid(), bookingId: null, boxId: box, customerId, guestName: customerId ? '' : '', status: 'ngoi', date: today, startMin: null, durMin: 180, inAt: now - agoMin * MIN, outAt: null, people, log: L('Khách vào (mẫu)') });
  const book = (customerId, boxes, date, startMin, people) => {
    const k = { id: nid(), customerId, date, startMin, durMin: 180, people, channel: 'tiktok', note: '', createdBy: by, createdAt: now };
    st.bookings.push(k);
    boxes.forEach((b) => st.visits.push({ id: nid(), bookingId: k.id, boxId: b, customerId, status: 'dat', date, startMin, durMin: 180, inAt: null, outAt: null, people: Math.min(3, people), log: L('Đặt trước (mẫu)') }));
  };
  sit('b2', 130, 3, 'c4');
  sit('b3', 172, 2);
  sit('b6', 200, 1, 'c5');
  book('c1', ['b7'], today, Math.floor((nowMin - 20) / 30) * 30, 2);        // đặt trước đang trễ
  const later = Math.ceil((nowMin + 90) / 30) * 30;
  if (later + 180 <= 23 * 60) book('c2', ['b4', 'b5'], today, later, 5);     // nhóm 2 box chiều nay
  else book('c2', ['b4', 'b5'], addDays(today, 1), 15 * 60, 5);
  book('c3', ['b1'], addDays(today, 1), 10 * 60, 2);
  // Lịch sử 6 ngày trước cho báo cáo (mỗi phiếu mẫu một mã riêng: số lần không đến đếm theo phiếu)
  for (let d = 1; d <= 6; d++) {
    const date = addDays(today, -d);
    [[540, 150, 'b1'], [780, 200, 'b2'], [1080, 250, 'b3'], [600, 185, 'b8']].forEach(([inMin, mins, box], i) => {
      const inAt = atMs(date, inMin), outAt = inAt + mins * MIN;
      st.visits.push({ id: nid(), bookingId: i === 0 ? `hist-${d}` : null, boxId: box, customerId: cust[(d + i) % 6].id, status: 've', date, startMin: i === 0 ? inMin : null, durMin: 180, inAt, outAt, minutes: mins, extra: extraHours(mins, DEFAULT_SETTINGS), people: 2, log: L('Lịch sử (mẫu)') });
    });
    if (d % 3 === 0) st.visits.push({ id: nid(), bookingId: `hist-vang-${d}`, boxId: 'b9', customerId: 'c6', status: 'vang', date, startMin: 900, durMin: 180, inAt: null, outAt: null, people: 2, log: L('Không đến (mẫu)') });
  }
  st.seq = 1000;
}
