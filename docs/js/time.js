// Hàm thuần về giờ và "ngày làm việc".
// Giờ trong ngày làm việc tính bằng phút kể từ 00:00 của ngày đó; ca qua đêm có phút > 1440.

export const DAY = 1440;
const pad = (n) => String(n).padStart(2, '0');

export function toMin(hhmm) {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  return h * 60 + (m || 0);
}

export function fmtMin(min) {
  const m = ((min % DAY) + DAY) % DAY;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

// Giờ đóng ≤ giờ mở nghĩa là đóng vào sáng hôm sau
export function dayWindow(settings) {
  const openMin = toMin(settings.open);
  let closeMin = toMin(settings.close);
  if (closeMin <= openMin) closeMin += DAY;
  return { openMin, closeMin };
}

// Cài đặt của đúng một ngày (đợt 3): ngày giờ riêng dùng giờ riêng; ngày nghỉ giữ giờ chung (nhân viên vẫn ghi phiếu)
// s.specialDays: [{ date: 'YYYY-MM-DD', closed, open: 'HH:MM', close: 'HH:MM', note }]
export function daySettings(s, date) {
  const x = ((s && s.specialDays) || []).find((d) => d.date === date);
  if (!x) return { ...s, closed: false, note: '' };
  if (x.closed) return { ...s, closed: true, note: x.note || '' };
  return { ...s, open: x.open, close: x.close, closed: false, note: x.note || '' };
}

// Dòng báo ngày riêng cho Bảng box / Lịch: null nếu ngày thường
export function dayNote(s, date) {
  const x = ((s && s.specialDays) || []).find((d) => d.date === date);
  if (!x) return null;
  return x.closed ? { closed: true, title: 'Quán nghỉ ngày này', note: x.note || '' } : { closed: false, title: `Giờ riêng ngày này: ${x.open} – ${x.close}`, note: x.note || '' };
}

// Khung giờ để VẼ một ngày (trục Bảng box, hàng Lịch): giờ của ngày, nới tròn giờ cho đủ các lượt [từ, đến] (phút) nằm ngoài.
// Vd lượt đặt trước khi quán đổi sang giờ riêng hẹp hơn: vẫn phải thấy trên bảng để gọi khách (đợt 3). Không lượt nào ngoài → giữ nguyên.
export function fitDay(ds, spans) {
  const w = dayWindow(ds);
  let lo = w.openMin, hi = w.closeMin;
  for (const [a, b] of spans || []) { if (a < lo) lo = a; if (b > hi) hi = b; }
  if (lo === w.openMin && hi === w.closeMin) return ds;
  if (lo < w.openMin) lo = Math.max(0, Math.floor(lo / 60) * 60);
  if (hi > w.closeMin) hi = Math.ceil(hi / 60) * 60;
  return { ...ds, open: fmtMin(lo), close: fmtMin(hi) };
}

// Quán có mở lúc khách hẹn không: ngày nghỉ, hoặc giờ hẹn trước giờ mở / từ giờ đóng của ngày → không (như app__open_at).
// Lượt nhả lúc quán đóng KHÔNG tính là khách không đến (quán nghỉ / đổi giờ sau khi khách đặt)
export function openAt(s, date, startMin) {
  const ds = daySettings(s, date);
  if (ds.closed) return false;
  const w = dayWindow(ds);
  return startMin >= w.openMin && startMin < w.closeMin;
}

export function slots(settings, step = 30) {
  const { openMin, closeMin } = dayWindow(settings);
  const out = [];
  for (let m = openMin; m + step <= closeMin; m += step) out.push(m);
  return out;
}

const parse = (iso) => { const [y, mo, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, mo - 1, d)); };
const iso = (dt) => `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;

export function addDays(isoDate, n) {
  const dt = parse(isoDate);
  dt.setUTCDate(dt.getUTCDate() + n);
  return iso(dt);
}

// Ngày làm việc hiện tại theo giờ Việt Nam (UTC+7).
// Trong ca qua đêm (vd 00:30 khi đóng cửa 01:00) vẫn thuộc ngày làm việc hôm trước.
export function todayIso(now = new Date(), settings = null) {
  const vn = new Date(now.getTime() + 7 * 3600 * 1000);
  const today = iso(vn);
  if (settings) {
    const { closeMin } = dayWindow(settings);
    const nowMin = vn.getUTCHours() * 60 + vn.getUTCMinutes();
    if (closeMin > DAY && nowMin < closeMin - DAY) return addDays(today, -1);
  }
  return today;
}

const THU = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
export function fmtDay(isoDate) {
  const dt = parse(isoDate);
  return `${THU[dt.getUTCDay()]}, ${pad(dt.getUTCDate())}/${pad(dt.getUTCMonth() + 1)}`;
}

// Mốc thời gian thật (epoch ms) ↔ ngày + phút theo giờ Việt Nam
const VN = 7 * 3600 * 1000;
export function atMs(isoDate, min) { return parse(isoDate).getTime() + min * 60000 - VN; }
export function fromMs(ms) {
  const vn = new Date(ms + VN);
  return { date: iso(vn), min: vn.getUTCHours() * 60 + vn.getUTCMinutes() };
}
export function fmtDur(min) {
  const m = Math.max(0, Math.floor(min));
  return `${Math.floor(m / 60)}g${pad(m % 60)}`;
}
