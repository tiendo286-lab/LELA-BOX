// Trang khách tự đặt box qua link (#/dat) — giao diện mới, anh Tiến chốt 18/12/2026. Không cần đăng nhập.
// ① Vào trang: giới thiệu + ô số điện thoại (+ ô "Tôi không phải máy") → máy chủ trả "vé" + lượt đang có của số đó.
// ② Chưa có lượt: chọn ngày, giờ, box, tên → Đặt box.  ③ Đã có lượt: xem (tên che bớt), tự đổi ④ / tự huỷ ⑤ tới trước giờ đến 30 phút.
// Máy chủ kiểm tra lại hết (tệp 06): vé gắn với đúng số, giờ, box còn trống.
import config from '../config.js';
import * as clock from '../clock.js';
import { onlineSlots } from '../rules.js';
import { addDays, atMs, fmtMin, daySettings, dayWindow } from '../time.js';
import { html, str, $, on, raw } from '../ui.js';

// Lưu ý ở màn Đặt box thành công / Đã đổi lượt (anh Tiến 18/12; câu "Giữ box 3 giờ… tự nhả" ở cuối trang đầu bỏ, chuyển ý vào đây)
export const NOTE = 'Chúng mình không thu tiền cọc nên xin phép giữ box trong vòng 15 phút kể từ giờ bạn đặt. Nếu có sự thay đổi về thời gian, vui lòng báo trước cho chúng mình qua số hotline hoặc sửa booking tại link đặt box này.';
export const HOTLINE = '0366 928 097';   // lấy từ menu (anh Tiến 18/12); máy chủ có shop_phone thì dùng số đó
export const ADDRESS = 'Tầng 3 · 32 Lô 11 Lê Hồng Phong, Hải An, Hải Phòng';
export const MAP_URL = 'https://share.google/DwqoohXGdbFOdcy2W';   // link Google của quán (anh Tiến gửi 18/12) — nút "Chỉ đường"
const IMG = 'img/dat/';
const HOLD = 180;                        // giữ box 3 giờ (hold_min ở máy chủ)
const PERIODS = [['Sáng', 0, 720], ['Chiều', 720, 1080], ['Tối', 1080, 1441]];
const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const DOW_FULL = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

const svg = (w, body, stroke = 'currentColor', sw = 2) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON_TEL = svg(20, '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"></path>');
const ICON_PIN = svg(18, '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"></path><circle cx="12" cy="9.5" r="2.5"></circle>');
const ICON_GO = svg(20, '<path d="M5 12h14M13 6l6 6-6 6"></path>', 'currentColor', 2.2);
const ICON_BACK = svg(18, '<path d="M15 18l-6-6 6-6"></path>', 'currentColor', 2.2);
const ICON_CLOCK = svg(20, '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>');
const ICON_OK = svg(30, '<path d="M5 12.5l4.5 4.5L19 7.5"></path>', 'currentColor', 2.8);
const ICON_X = svg(22, '<path d="M6 6l12 12M18 6L6 18"></path>', 'currentColor', 2.4);

const kindKey = (k) => `${k.floor}-${k.window ? 'w' : 'n'}`;
// Ảnh ngang cắt đúng phần bên trong box (anh Tiến 18/12: ảnh dọc cắt mỏng nhìn không rõ)
const kindPhoto = (k) => (k.window ? 'kind_cua_so.jpg' : 'kind_thuong.jpg');
export const kindName = (floor, window) => `Tầng ${floor} · ${window ? 'cửa sổ' : 'box thường'}`;
export const phoneDigits = (s) => String(s || '').replace(/\D/g, '');
// "0912345678" → "0912 *** 678"
export const phoneMask = (d) => (d.length >= 7 ? `${d.slice(0, 4)} *** ${d.slice(-3)}` : d);
const dayNum = (iso) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
const dowOf = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay();
const hm = (t) => String(t || '').replace(/^0(\d):/, '$1:');   // "08:00" → "8:00"
const periodOf = (m) => Math.max(0, PERIODS.findIndex(([, a, b]) => m >= a && m < b));

export async function mount(outer, store) {
  // Vùng riêng mỗi lần mở: bộ bắt sự kiện gắn vào đây nên không bị chồng khi mở lại trang
  const root = document.createElement('div');
  outer.replaceChildren(root);
  document.body.classList.add('dat-mode');
  const S = {
    info: null, offset: 0, view: 'vao',
    phone: '', ph: '', ticket: '', token: '', booking: null,   // số khách gõ · số đã tra · vé máy chủ cấp · mã Cloudflare · lượt đang có
    date: '', period: 0, slot: null, kind: '', avail: [], name: '', note: '',
    busy: false, msg: '', ask: false, done: null,
  };
  let timer = null, alive = true, tsId = null;
  const now = () => clock.now() + S.offset;
  // 7 ngày từ máy chủ (đợt 3): ngày nghỉ / giờ riêng; máy chủ cũ chưa có days thì mọi ngày theo giờ chung
  const ctxOf = () => ({ settings: { open: S.info.open, close: S.info.close, specialDays: S.info.days || [] }, now: now() });
  const slotsOf = (date) => onlineSlots(date, ctxOf());
  const hotline = () => S.info?.shopPhone || HOTLINE;
  const dayInfo = (d) => (S.info.days || []).find((x) => x.date === d) || null;
  const isClosed = (d) => !!(dayInfo(d) && dayInfo(d).closed);
  const days = () => {
    const out = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(S.info.today, i), closed = isClosed(d);
      if (i === 0 && !closed && !slotsOf(d).length) continue;   // hôm nay hết giờ đặt: bỏ thẻ; hôm nay nghỉ: vẫn hiện thẻ Nghỉ
      out.push({ d, closed, note: (dayInfo(d) || {}).note || '', label: i === 0 ? 'Hôm nay' : i === 1 ? 'Ngày mai' : DOW[dowOf(d)] });
    }
    return out;
  };
  // Ngày tự chọn: bỏ qua ngày nghỉ / ngày hết mốc giờ
  const openDays = () => days().filter((x) => !x.closed && slotsOf(x.d).length);
  // Cả 7 ngày đều nghỉ: ngày đang chọn nghỉ và không còn ngày nào mở
  const offAll = () => isClosed(S.date) && !openDays().length;
  const rel = (iso) => (iso === S.info.today ? 'Hôm nay' : iso === addDays(S.info.today, 1) ? 'Ngày mai' : '');
  const dateLong = (iso) => `${rel(iso) || DOW_FULL[dowOf(iso)]}, ${dayNum(iso)}`;
  const dateShort = (iso) => `${rel(iso) || DOW[dowOf(iso)]} ${dayNum(iso)}`;
  const firstPeriod = (date) => { const s = slotsOf(date); return s.length ? periodOf(s[0]) : 0; };
  const phoneOk = () => { const n = phoneDigits(S.phone).length; return n >= 10 && n <= 11; };
  const needTs = () => !!config.turnstileSiteKey;
  // Đã có vé của đúng số này (vd quay lại từ màn sau) thì không phải tích lại
  const needToken = () => needTs() && !(S.ticket && phoneDigits(S.phone) === S.ph);
  const unchanged = () => { const b = S.booking; return !!b && S.date === b.date && S.slot === b.startMin && S.kind === kindKey(b); };
  const missing = () => (isClosed(S.date) ? 'Quán nghỉ ngày này' : S.slot == null ? 'Chọn giờ đến' : !S.kind ? 'Chọn box'
    : S.view === 'moi' && !S.name.trim() ? 'Nhập tên của bạn' : S.view === 'doi' && unchanged() ? 'Chọn ngày, giờ hoặc box mới' : '');

  async function loadAvail() {
    const at = S.slot != null ? S.slot : slotsOf(S.date)[0];
    if (at == null) { S.avail = []; return; }
    const d = S.date, s = S.slot;
    const a = await store.pubAvail(d, at);
    if (d !== S.date || s !== S.slot) return;   // khách đã đổi lựa chọn trong lúc chờ
    // Đang đổi lượt: box của chính khách không tính là bận (máy chủ cũng bỏ qua lượt của khách khi xếp lại)
    const b = S.view === 'doi' && S.booking;
    if (b && d === b.date && at < b.startMin + b.durMin && b.startMin < at + Math.min(HOLD, 1440 - at)) {
      const k = a.find((x) => kindKey(x) === kindKey(b));
      if (k) k.left += 1;
    }
    S.avail = a;
    const cur = a.find((k) => kindKey(k) === S.kind);
    if (S.kind && (!cur || (S.slot != null && cur.left <= 0))) S.kind = '';
  }

  // ===== Mẩu dùng chung =====
  const telHtml = (label) => html`<a class="dat-tel" href="tel:${phoneDigits(hotline())}" aria-label="Gọi hotline ${hotline()}">
      <span class="dat-tel-ic">${raw(ICON_TEL)}</span>
      <span class="dat-tel-tx"><small>${label}</small><b>${hotline()}</b></span><span class="dat-tel-go">Gọi</span></a>`;
  const brandTop = (chip) => html`<header class="dat-top"><img src="${IMG}logo_mark.png" alt="" width="38" height="42">
      <span class="dat-brand"><b>LELA</b><small>WORKING BOX COFFEE</small></span>${chip || ''}</header>`;
  const okHead = (title, sub) => html`<header class="dat-okhead"><img class="dat-okhead-art" src="${IMG}logo_mark.png" alt="">
      <div class="dat-okmark">${raw(ICON_OK)}</div><h1>${title}</h1><div class="dat-okhead-sub">${sub}</div></header>`;
  const factsHtml = (b, old) => html`<div class="dat-facts">
      <div><small>Giờ đến</small><b>${fmtMin(b.startMin)}</b>${old && (old.startMin !== b.startMin || old.date !== b.date)
        ? html`<s>${old.date !== b.date ? dayNum(old.date) + ' · ' : ''}${fmtMin(old.startMin)}</s>` : ''}</div>
      <div><small>Giữ tới</small><b>${b.holdTo}</b></div>
      <div><small>Box</small><b class="dat-facts-kind">${b.boxes > 1 ? b.boxes + ' box · ' : ''}${kindName(b.floor, b.window)}</b>${old && (old.floor !== b.floor || old.window !== b.window)
        ? html`<s>${kindName(old.floor, old.window)}</s>` : ''}</div></div>`;
  const photoOf = (b) => kindPhoto(b);

  // ===== ① Vào trang =====
  function goBtn() {
    const dis = S.busy || !phoneOk() || (needToken() && !S.token);
    return html`<button type="submit" id="dat-tiep" class="dat-btn" ${raw(dis ? 'disabled' : '')}>${S.busy ? 'Đang tìm…' : raw('Tiếp tục ' + ICON_GO)}</button>`;
  }
  function vaoHtml() {
    const i = S.info;
    return html`
      <div class="dat-hero"><img src="${IMG}box03.jpg" alt="Box số 03 ở Lela: nệm xanh, bàn gỗ, đèn bàn">
        <div class="dat-hero-fade"></div>
        <div class="dat-open"><span></span>Mở cửa ${hm(i.open || '08:00')} – ${hm(i.close || '23:00')}</div></div>
      <div class="dat-band"><img src="${IMG}logo_full.png" alt="LELA Working Box Coffee" width="230" height="171">
        <div class="dat-addr">${ADDRESS}</div>
        ${MAP_URL ? html`<a class="dat-map" href="${MAP_URL}" target="_blank" rel="noopener" aria-label="Chỉ đường đến Lela trên Google Maps">${raw(ICON_PIN)}Chỉ đường (Google Maps)</a>` : ''}</div>
      <div class="dat-sheet">
        <div class="dat-intro"><div class="dat-eye">ĐẶT BOX TRƯỚC</div><h1>Giữ box của bạn</h1>
          <p>Nhập số điện thoại để đặt box, hoặc xem, đổi giờ, huỷ lượt bạn đã đặt.</p></div>
        ${i.onlineOn ? html`<form id="dat-sdt-form" class="dat-card dat-phone" novalidate>
            <label for="dat-sdt">Số điện thoại</label>
            <input id="dat-sdt" inputmode="tel" autocomplete="tel" placeholder="09xx xxx xxx" value="${S.phone}">
            ${needTs() ? html`<div id="dat-ts" class="dat-ts"></div>` : ''}
            <div id="dat-err" class="dat-err" role="alert">${S.msg}</div>
            <span id="dat-tiep-box">${goBtn()}</span></form>`
          : html`<div class="dat-card dat-closed"><b>Hiện quán nhận đặt qua hotline</b>
            <p>Gọi hotline để giữ box, quán trả lời trong giờ mở cửa ${i.open || '08:00'} – ${i.close || '23:00'}.</p></div>`}
        ${telHtml('Cần hỗ trợ? Gọi hotline')}
        <section class="dat-sec"><div class="dat-sec-head"><h2>Menu</h2><span>Bấm để xem lớn</span></div>
          <button type="button" class="dat-menu" data-menu aria-label="Xem menu Lela cỡ lớn">
            <img src="${IMG}menu.jpg" alt="Menu Lela: cà phê, trà, đồ uống, khu coworking và khu box" loading="lazy" width="1079" height="764"></button></section>
        <section class="dat-sec"><h2>Không gian Lela</h2>
          <div class="dat-strip">
            ${[['box12.jpg', 'Box số 12 có cửa sổ', 'Box riêng cạnh cửa sổ'], ['coworking.jpg', 'Khu coworking với sofa và bàn dài', 'Khu coworking'],
               ['ban_cua_so.jpg', 'Bàn làm việc cạnh cửa sổ', 'Bàn cạnh cửa sổ']].map(([f, alt, cap]) =>
              html`<figure><img src="${IMG}${f}" alt="${alt}" loading="lazy"><figcaption>${cap}</figcaption></figure>`)}
          </div></section>
      </div>`;
  }
  const renderGo = () => {
    const b = $('#dat-tiep-box', root); if (b) b.innerHTML = str(goBtn());
    const e = $('#dat-err', root); if (e) e.textContent = S.msg;
  };

  // ===== ② Đặt mới · ④ Đổi =====
  function pickHtml() {
    const sl = slotsOf(S.date), [, pa, pb] = PERIODS[S.period];
    const times = sl.filter((m) => m >= pa && m < pb);
    const ds = days(), di = dayInfo(S.date);
    // Ngày nghỉ có ghi chú: các ngày liền nhau cùng ghi chú gộp một dòng (vd nghỉ Tết: "Nghỉ 16/02 – 20/02: Nghỉ Tết")
    const nghi = [];
    for (const x of ds.filter((y) => y.closed && y.note)) {
      const last = nghi[nghi.length - 1];
      if (last && last.note === x.note && addDays(last.to, 1) === x.d) last.to = x.d;
      else nghi.push({ from: x.d, to: x.d, note: x.note });
    }
    // Cả 7 ngày đều nghỉ: không bảo "chọn ngày khác", không hiện phần chọn box (thay bằng nút gọi hotline)
    const allOff = offAll();
    // Ngày đang chọn mở giờ riêng (khác giờ chung hoặc có ghi chú)
    const gio = di && !di.closed && (di.open !== S.info.open || di.close !== S.info.close || di.note) ? di : null;
    const w = dayWindow(daySettings(ctxOf().settings, S.date));
    const notOpen = pb <= w.openMin || pa > w.closeMin - 60;   // buổi nằm ngoài giờ mở của ngày (không phải đã qua)
    const floors = [1, 2].map((f) => ({ f, kinds: S.avail.filter((k) => k.floor === f) })).filter((x) => x.kinds.length);
    const nw = S.view === 'doi' ? ' mới' : '';
    return html`
      <div class="dat-card">
        <section><div class="dat-lab">Ngày${nw}</div>
          <div class="dat-row">${ds.map((x) => html`<button type="button" class="dat-day ${x.d === S.date ? 'on' : ''} ${x.closed ? 'nghi' : ''}" data-day="${x.d}" ${raw(x.closed ? 'disabled' : '')}><span>${x.label}</span><b>${dayNum(x.d)}</b>${x.closed ? html`<small>Nghỉ</small>` : ''}</button>`)}</div>
          ${nghi.length ? html`<div class="dat-nghi-list">${nghi.map((g) => html`<div class="dat-nghi">Nghỉ ${dayNum(g.from)}${g.to !== g.from ? ` – ${dayNum(g.to)}` : ''}: ${g.note}</div>`)}</div>` : ''}
          ${gio ? html`<div class="dat-gio-rieng">Ngày này mở <b>${hm(gio.open)} – ${hm(gio.close)}</b>${gio.note ? html` · ${gio.note}` : ''}</div>` : ''}
        </section>
        <section><div class="dat-lab-row"><div class="dat-lab">Giờ đến${nw}</div>
          <div class="dat-seg">${PERIODS.map(([lab], i) => html`<button type="button" class="${i === S.period ? 'on' : ''}" data-period="${i}">${lab}</button>`)}</div></div>
          ${times.length
            ? html`<div class="dat-row dat-times">${times.map((m) => html`<button type="button" class="dat-time ${m === S.slot ? 'on' : ''}" data-slot="${m}">${fmtMin(m)}</button>`)}</div>`
            : html`<div class="dat-empty">${allOff ? 'Quán nghỉ cả 7 ngày tới, bạn gọi hotline của quán giúp Lela nhé.' : !sl.length && isClosed(S.date) ? 'Quán nghỉ ngày này, chọn ngày khác.' : notOpen ? 'Buổi này quán không mở, chọn buổi khác.' : 'Buổi này đã qua giờ đặt, chọn buổi khác.'}</div>`}
        </section>
      </div>
      ${isClosed(S.date) ? (allOff ? telHtml('Hotline quán') : '') : html`<div class="dat-card">
        <section><div class="dat-lab">Chọn box <span>· tối đa 3 người</span></div>
          ${floors.length ? floors.map((x) => html`<div class="dat-floor"><div class="dat-fno"><span>Tầng</span><b>${x.f}</b></div>
            ${x.kinds.map((k) => {
              const key = kindKey(k), noSlot = S.slot == null, off = !noSlot && k.left <= 0;
              const note = noSlot ? 'Chọn giờ để xem còn box' : off ? 'Hết giờ này' : `Còn ${k.left} box`;
              return html`<button type="button" class="dat-kind ${key === S.kind ? 'on' : ''} ${noSlot ? 'wait' : ''}" data-kind="${key}" ${raw(off ? 'disabled' : '')}>
                <img src="${IMG}${kindPhoto(k)}" alt="" loading="lazy">
                <span class="dat-kind-tx"><b>${k.window ? 'Cửa sổ' : 'Box thường'}</b><span>${note}</span></span></button>`;
            })}</div>`) : html`<div class="dat-empty">Quán chưa mở box nào để đặt.</div>`}
        </section>
      </div>`}`;
  }
  function barHtml() {
    const m = missing(), k = S.avail.find((x) => kindKey(x) === S.kind);
    const sub = S.msg ? html`<span class="dat-bar-err" role="alert">${S.msg}</span>` : html`<span>${m || (k ? kindName(k.floor, k.window) : '')}</span>`;
    const label = S.view === 'doi' ? (S.busy ? 'Đang lưu…' : 'Lưu thay đổi') : (S.busy ? 'Đang đặt…' : 'Đặt box');
    return html`<div class="dat-bar-text"><b>${dateLong(S.date)}${S.slot != null ? ' · ' + fmtMin(S.slot) : ''}</b>${sub}</div>
      <button type="button" id="dat-go" class="dat-go" ${raw(m || S.busy ? 'disabled' : '')}>${label}</button>`;
  }
  const renderBar = () => { const b = $('#dat-bar', root); if (b) b.innerHTML = str(barHtml()); };

  function moiHtml() {
    return html`${brandTop(html`<button type="button" class="dat-chip" data-doi-so>${S.phone.trim() || S.ph} · <b>Đổi</b></button>`)}
      <div class="dat-body">
        <div class="dat-title"><h1>Chọn giờ và box</h1><p>Số này chưa có lượt đặt nào.</p></div>
        ${pickHtml()}
        <div class="dat-card"><section><div class="dat-lab">Thông tin của bạn</div>
          <label class="dat-field">Tên<input id="dat-ten" autocomplete="name" placeholder="Ví dụ: Minh Anh" maxlength="60" value="${S.name}"></label>
          <label class="dat-field">Ghi chú (không bắt buộc)<textarea id="dat-ghi" rows="2" maxlength="200" placeholder="Ví dụ: đi 2 người, cần ổ cắm, đến muộn 10 phút">${S.note}</textarea></label>
        </section></div>
      </div>
      <div id="dat-bar" class="dat-bar">${barHtml()}</div>`;
  }
  function doiHtml() {
    const b = S.booking;
    return html`<header class="dat-dhead"><img class="dat-dhead-art" src="${IMG}logo_mark.png" alt="">
        <button type="button" class="dat-back" data-back>${raw(ICON_BACK)}Quay lại</button>
        <h1>Đổi lượt đặt</h1>
        <div class="dat-pill">Đang giữ: ${dateShort(b.date)} · ${fmtMin(b.startMin)} · ${kindName(b.floor, b.window)}</div></header>
      <div class="dat-body">
        ${pickHtml()}
        <p class="dat-foot">Đổi xong, box cũ sẽ nhả cho khách khác.</p>
      </div>
      <div id="dat-bar" class="dat-bar">${barHtml()}</div>`;
  }

  // ===== ③ Lượt đang có · ⑤ hỏi lại khi huỷ =====
  // Lượt của khách rơi vào ngày quán nghỉ / ngoài giờ riêng (quán đổi sau khi khách đặt): báo ngay trên màn lượt đặt (đợt 3)
  function luuYOf(b) {
    const di = dayInfo(b.date);
    if (!di) return '';
    const act = (doi) => (b.canEdit ? `Bạn ${doi} giúp Lela nhé.` : 'Vui lòng gọi hotline của quán để đổi hoặc huỷ.');
    if (di.closed) return `Ngày này quán nghỉ${di.note ? ` (${di.note})` : ''}. ${act('đổi sang ngày khác hoặc huỷ')}`;
    const w = dayWindow(daySettings(ctxOf().settings, b.date));
    if (b.startMin < w.openMin || b.startMin >= w.closeMin) return `Ngày này quán mở ${hm(di.open)} – ${hm(di.close)}, giờ hẹn của bạn ngoài giờ mở. ${act('đổi giờ')}`;
    return '';
  }

  function coHtml() {
    const b = S.booking;
    const cut = b.startMin - 30, luuY = luuYOf(b);
    const cutTx = fmtMin(Math.max(0, cut)) + (b.date !== S.info.today ? ' ngày ' + dayNum(b.date) : '');
    return html`
      <div class="dat-hero dat-hero-s"><img src="${IMG}box12.jpg" alt="Box số 12 có cửa sổ">
        <div class="dat-hero-fade"></div>
        <div class="dat-hero-brand"><img src="${IMG}logo_mark.png" alt="" width="30" height="33"><span>LELA</span></div>
        <div class="dat-hero-hi"><h1>Chào ${b.name || 'bạn'}</h1>
          <div>Bạn đang có ${b.count || 1} lượt đặt ở Lela${b.count > 1 ? ' · lượt gần nhất ở dưới' : ''}</div></div></div>
      <div class="dat-body dat-body-up">
        <div class="dat-ticket">
          <div class="dat-ticket-top">
            <div class="dat-ticket-day"><span>${dateLong(b.date)}</span><em>Đã giữ chỗ</em></div>
            ${factsHtml(b)}
          </div>
          <div class="dat-ticket-cut"><span></span><span></span></div>
          <div class="dat-ticket-foot"><span>Tên: <b>${b.name || '—'}</b></span><span class="dat-num">${phoneMask(S.ph)}</span></div>
        </div>
        ${luuY ? html`<div class="dat-luu-y" role="alert">${luuY}</div>` : ''}
        ${b.canEdit ? html`
          <button type="button" class="dat-btn" data-doi>${raw(ICON_CLOCK)}Đổi ngày, giờ hoặc box</button>
          <button type="button" class="dat-btn-red" data-huy>Huỷ lượt đặt</button>
          <div class="dat-note">Bạn tự đổi hoặc huỷ được tới <b>${cutTx}</b> (trước giờ đến 30 phút). Sau đó vui lòng gọi hotline của quán.</div>`
        : html`<div class="dat-note">${b.why === 'nhieu'
            ? `Lượt này giữ ${b.boxes} box. Muốn đổi hoặc huỷ, vui lòng gọi hotline của quán.`
            : 'Đã gần tới giờ đến nên không tự đổi hoặc huỷ được nữa. Cần đổi, vui lòng gọi hotline của quán.'}</div>`}
        ${S.msg ? html`<div class="dat-err" role="alert">${S.msg}</div>` : ''}
        ${telHtml('Hotline quán')}
        <div class="dat-center"><button type="button" class="dat-link" data-so-khac>Không phải bạn? Nhập số khác</button></div>
      </div>
      ${S.ask ? html`<div class="dat-dim" data-giu></div>
        <div class="dat-sheet-ask" role="dialog" aria-modal="true" aria-labelledby="dat-ask-t" tabindex="-1">
          <div class="dat-grab"></div>
          <h2 id="dat-ask-t">Huỷ lượt đặt này?</h2>
          <div class="dat-ask-row"><img src="${IMG}${photoOf(b)}" alt="">
            <span><b>${dateLong(b.date)} · ${fmtMin(b.startMin)}</b><small>${kindName(b.floor, b.window)} · giữ tới ${b.holdTo}</small></span></div>
          <p>Huỷ xong box sẽ nhả cho khách khác. Muốn đến giờ khác thì chọn <b>Đổi ngày, giờ hoặc box</b> thay vì huỷ.</p>
          ${S.msg ? html`<div class="dat-err" role="alert">${S.msg}</div>` : ''}
          <button type="button" id="dat-huy-ok" class="dat-btn dat-btn-danger" ${raw(S.busy ? 'disabled' : '')}>${S.busy ? 'Đang huỷ…' : 'Huỷ lượt đặt'}</button>
          <button type="button" class="dat-btn-line" data-giu>Giữ lại</button></div>` : ''}`;
  }

  // ===== Kết quả: đặt xong · ⑥ đã đổi · ⑦ đã huỷ =====
  function xongHtml() {
    const r = S.done;
    return html`${okHead('Đặt box thành công', `Cảm ơn ${r.name}, Lela đã nhận lượt đặt của bạn`)}
      <div class="dat-body dat-body-up">
        <div class="dat-ticket"><img class="dat-ticket-img" src="${IMG}${photoOf(r)}" alt="">
          <div class="dat-ticket-top"><div class="dat-ticket-day"><span>${dateLong(r.date)}</span></div>${factsHtml(r)}</div></div>
        <div class="dat-note dat-note-l"><b>Lưu ý</b><p>${NOTE}</p></div>
        ${telHtml('Hotline quán')}
        <button type="button" class="dat-btn-line" data-xem>Xem, đổi hoặc huỷ lượt này</button>
      </div>`;
  }
  function daDoiHtml() {
    const { old, booking: b } = S.done;
    return html`${okHead('Đã đổi lượt đặt', 'Lela đã giữ box giờ mới cho bạn')}
      <div class="dat-body dat-body-up">
        <div class="dat-ticket"><img class="dat-ticket-img" src="${IMG}${photoOf(b)}" alt="">
          <div class="dat-ticket-top"><div class="dat-ticket-day"><span>${dateLong(b.date)}</span></div>${factsHtml(b, old)}</div></div>
        <div class="dat-note dat-note-l"><b>Lưu ý</b><p>${NOTE}</p></div>
        ${telHtml('Hotline quán')}
        <button type="button" class="dat-btn-line" data-xem>Về trang đầu</button>
      </div>`;
  }
  function daHuyHtml() {
    const r = S.done;
    return html`${okHead('Đã huỷ lượt đặt', `Lela đã nhả box ${dateLong(r.date)} · ${fmtMin(r.startMin)}.`)}
      <div class="dat-body dat-body-up">
        <div class="dat-ticket"><img class="dat-ticket-img dat-ticket-img-l" src="${IMG}sofa.jpg" alt="Góc sofa cạnh cửa sổ ở Lela">
          <div class="dat-ticket-top"><div class="dat-ticket-day"><span>Hẹn gặp bạn lần sau</span></div>
            <button type="button" class="dat-btn" data-moi>Đặt lượt mới</button></div></div>
        ${telHtml('Hotline quán')}
      </div>`;
  }

  // ===== Vẽ =====
  const BAR = { moi: 1, doi: 1 };
  function paint() {
    if (!alive) return;
    if (tsId != null && window.turnstile) { try { window.turnstile.remove(tsId); } catch { /* bỏ qua */ } }
    tsId = null;
    const body = { vao: vaoHtml, moi: moiHtml, doi: doiHtml, co: coHtml, xong: xongHtml, da_doi: daDoiHtml, da_huy: daHuyHtml }[S.view]();
    root.innerHTML = str(html`<div id="dat-page" class="dat-page dat-v-${S.view} ${BAR[S.view] ? 'has-bar' : ''}">${body}</div>`);
    if (S.view === 'vao' && S.info.onlineOn && needTs()) mountTurnstile();
    if (S.ask) { const d = $('.dat-sheet-ask', root); if (d) d.focus(); }
  }
  const show = (view) => { S.view = view; S.msg = ''; S.ask = false; paint(); window.scrollTo(0, 0); };

  function mountTurnstile() {
    const el = $('#dat-ts', root);
    if (!el || tsId != null) return;   // đã vẽ ô vào khung này (paint() vẽ lại khung thì đặt tsId = null)
    if (!window.turnstile) return loadTs();
    el.textContent = '';
    S.token = '';
    tsId = window.turnstile.render(el, { sitekey: config.turnstileSiteKey, language: 'vi',
      callback: (t) => { S.token = t; renderGo(); }, 'expired-callback': () => { S.token = ''; renderGo(); } });
  }
  // Tải ô xác nhận của Cloudflare (một lần cho cả trang). Tải hỏng (mạng chập chờn) hoặc tải "được" mà không có ô (wifi bắt
  // đăng nhập trả trang khác) thì báo ngay trong ô và 4 giây sau tự tải lại (18/12: trước đây ô trống mãi, khách không bấm được Tiếp tục).
  function loadTs() {
    if (document.querySelector('script[data-ts]')) return;   // đang tải: tải xong tự vẽ
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.dataset.ts = '1';
    const fail = () => {
      s.remove();
      if (!alive) return;
      const el = $('#dat-ts', root);
      if (el) el.innerHTML = str(html`<p class="dat-ts-note">Mạng chập chờn nên chưa hiện được ô xác nhận. Lela đang thử lại…</p>`);
      setTimeout(() => { if (alive && S.view === 'vao') mountTurnstile(); }, 4000);
    };
    s.onload = () => { if (!window.turnstile) return fail(); if (alive && S.view === 'vao') mountTurnstile(); };
    s.onerror = fail;
    document.head.appendChild(s);
  }
  const resetTs = () => { if (needTs() && window.turnstile && tsId != null) { S.token = ''; try { window.turnstile.reset(tsId); } catch { /* bỏ qua */ } } };

  // Mở xem menu lớn: lớp phủ riêng, không vẽ lại trang (giữ ô số điện thoại + ô xác nhận)
  function openMenu() {
    const lb = document.createElement('div');
    lb.className = 'dat-lb'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Menu Lela');
    lb.innerHTML = `<button type="button" class="dat-lb-x" aria-label="Đóng menu">${ICON_X}</button><img src="${IMG}menu.jpg" alt="Menu Lela">`;
    const close = () => { lb.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.closest('.dat-lb-x')) close(); });
    document.addEventListener('keydown', onKey);
    root.appendChild(lb);
    lb.querySelector('.dat-lb-x').focus();
  }

  // ===== Việc =====
  const expired = (e) => /Phiên đã hết hạn|Tôi không phải máy/.test((e && e.message) || '');
  function backToStart(msg) { S.ticket = ''; S.ph = ''; S.view = 'vao'; S.ask = false; S.busy = false; S.msg = msg || ''; paint(); window.scrollTo(0, 0); }

  async function lookup() {
    if (S.busy || !phoneOk() || (needToken() && !S.token)) return;
    const phone = phoneDigits(S.phone);
    S.busy = true; S.msg = ''; renderGo();
    try {
      const r = await store.pubLookup({ phone, captcha: S.token, ticket: phone === S.ph ? S.ticket : '' });
      Object.assign(S, { ticket: r.ticket, ph: phone, booking: r.booking || null, busy: false, token: '' });
      if (S.booking) show('co'); else await startPick('moi');
    } catch (e) {
      S.busy = false; S.msg = (e && e.message) || 'Mạng chậm, thử lại giúp Lela nhé';
      if (expired(e)) S.ticket = '';
      resetTs(); renderGo();
    }
  }
  // Tra lại bằng vé (sau khi đặt / đổi) → màn lượt đang có hoặc đặt mới
  async function refresh() {
    try {
      const r = await store.pubLookup({ phone: S.ph, ticket: S.ticket });
      S.ticket = r.ticket; S.booking = r.booking || null;
      if (S.booking) show('co'); else await startPick('moi');
    } catch (e) { if (expired(e)) backToStart('Phiên đã hết hạn, bấm Tiếp tục lại giúp Lela nhé'); else { S.msg = (e && e.message) || 'Mạng chậm, thử lại giúp Lela nhé'; paint(); } }
  }

  async function startPick(view) {
    const b = view === 'doi' ? S.booking : null;
    Object.assign(S, { view, slot: null, kind: '', avail: [], msg: '', ask: false, busy: false });
    const ds = openDays(), all = days();
    S.date = b && ds.some((x) => x.d === b.date) ? b.date : (ds[0] || all[0]).d;
    S.period = firstPeriod(S.date);
    if (b && b.date === S.date && slotsOf(S.date).includes(b.startMin)) { S.slot = b.startMin; S.period = periodOf(b.startMin); S.kind = kindKey(b); }
    await loadAvail(); paint(); window.scrollTo(0, 0);
  }
  async function pickDate(d) {
    if (isClosed(d)) return;
    Object.assign(S, { date: d, slot: null, kind: '', msg: '', period: firstPeriod(d) });
    await loadAvail(); paint();
  }

  // Quán vừa đặt ngày nghỉ trong lúc trang đang mở: lấy lại 7 ngày, bỏ chọn ngày đã nghỉ (giữ câu báo)
  async function reloadDays() {
    try { const i = await store.pubInfo(); if (i && i.days) S.info.days = i.days; } catch { return; }
    if (!isClosed(S.date)) return;
    const od = openDays();
    if (od.length) Object.assign(S, { date: od[0].d, slot: null, kind: '', period: firstPeriod(od[0].d) });
    await loadAvail().catch(() => {});
  }
  const closedMsg = (m) => /Quán nghỉ ngày này/.test(m || '');

  async function submit() {
    if (missing() || S.busy) return;
    const k = S.avail.find((x) => kindKey(x) === S.kind);
    S.busy = true; S.msg = ''; renderBar();
    try {
      if (S.view === 'doi') {
        const r = await store.pubChange({ phone: S.ph, ticket: S.ticket, bookingId: S.booking.id, date: S.date, startMin: S.slot, floor: k.floor, window: k.window });
        S.booking = r.booking; S.done = r; S.busy = false; show('da_doi');
      } else {
        const r = await store.pubBook({ date: S.date, startMin: S.slot, floor: k.floor, window: k.window, name: S.name.trim(), phone: S.ph, note: S.note.trim(), ticket: S.ticket });
        S.done = { ...r, name: S.name.trim() }; S.busy = false; show('xong');
      }
    } catch (e) {
      S.busy = false;
      if (expired(e)) return backToStart('Phiên đã hết hạn, bấm Tiếp tục lại giúp Lela nhé');
      if (/đã có lượt đặt|Không tìm thấy lượt đặt/.test((e && e.message) || '')) return refresh();
      S.msg = (e && e.message) || 'Chưa lưu được, thử lại';
      if (closedMsg(S.msg)) { await reloadDays(); return paint(); }
      if (e && e.code === 'TRUNG') { await loadAvail().catch(() => {}); paint(); } else renderBar();
    }
  }

  async function cancel() {
    if (S.busy) return;
    S.busy = true; S.msg = ''; paint();
    try {
      const r = await store.pubCancel({ phone: S.ph, ticket: S.ticket, bookingId: S.booking.id });
      S.done = r; S.booking = null; S.busy = false; show('da_huy');
    } catch (e) {
      S.busy = false;
      if (expired(e)) return backToStart('Phiên đã hết hạn, bấm Tiếp tục lại giúp Lela nhé');
      S.msg = (e && e.message) || 'Chưa huỷ được, thử lại'; paint();
    }
  }

  // Đồng hồ: mốc đã trôi qua thì tự bỏ chọn; hôm nay hết mốc thì sang ngày mai; tới giờ khoá thì thôi cho tự đổi / huỷ.
  async function tickClock() {
    if (!alive || !S.info || !S.info.onlineOn) return;
    if (S.view === 'co' && S.booking && S.booking.canEdit && atMs(S.booking.date, S.booking.startMin) - 30 * 60000 <= now()) {
      Object.assign(S.booking, { canEdit: false, why: 'muon' }); S.ask = false; return paint();
    }
    if (!BAR[S.view] || S.busy) return;
    const sl = slotsOf(S.date);
    if (!sl.length) { const od = openDays(); return od.length && od[0].d !== S.date ? pickDate(od[0].d) : undefined; }
    if (S.slot != null && !sl.includes(S.slot)) { Object.assign(S, { slot: null, kind: '', msg: 'Giờ đã chọn vừa qua, chọn giờ khác' }); await loadAvail(); return paint(); }
    if (S.slot != null) {
      const before = S.kind; await loadAvail();
      if (before !== S.kind) { S.msg = 'Loại box đã chọn vừa hết, chọn loại khác'; paint(); }
    }
  }

  // Lỗi khi đổi ngày / giờ: báo ở thanh dưới, không im lặng. Quán vừa đặt ngày nghỉ thì báo đúng chữ + tải lại 7 ngày;
  // lỗi khác (mạng, máy chủ bận — có khi kèm chữ kỹ thuật) vẫn báo Mạng chậm
  const safe = (fn) => async (...a) => {
    try { await fn(...a); } catch (e) {
      const off = closedMsg(e && e.message);
      S.msg = off ? 'Quán nghỉ ngày này' : 'Mạng chậm, thử lại giúp Lela nhé';
      if (off) await reloadDays();
      paint();
    }
  };
  on(root, 'submit', '#dat-sdt-form', (e) => { e.preventDefault(); lookup(); });
  on(root, 'click', '[data-day]', safe((e, b) => pickDate(b.dataset.day)));
  on(root, 'click', '[data-period]', (e, b) => { S.period = Number(b.dataset.period); paint(); });
  on(root, 'click', '[data-slot]', safe(async (e, b) => { S.slot = Number(b.dataset.slot); S.msg = ''; await loadAvail(); paint(); }));
  on(root, 'click', '[data-kind]', (e, b) => { if (b.disabled) return; S.kind = b.dataset.kind; S.msg = ''; paint(); });
  on(root, 'click', '#dat-go', submit);
  on(root, 'click', '[data-menu]', openMenu);
  on(root, 'click', '[data-doi-so]', () => show('vao'));
  on(root, 'click', '[data-so-khac]', () => { S.phone = ''; show('vao'); });
  on(root, 'click', '[data-doi]', safe(() => startPick('doi')));
  on(root, 'click', '[data-back]', () => show('co'));
  on(root, 'click', '[data-huy]', () => { S.ask = true; S.msg = ''; paint(); });
  on(root, 'click', '[data-giu]', () => { if (S.busy) return; S.ask = false; S.msg = ''; paint(); });
  on(root, 'click', '#dat-huy-ok', cancel);
  on(root, 'click', '[data-xem]', refresh);
  on(root, 'click', '[data-moi]', safe(() => startPick('moi')));
  on(root, 'click', '[data-tai-lai]', () => location.reload());
  const onKey = (e) => { if (e.key === 'Escape' && S.ask && !S.busy) { S.ask = false; S.msg = ''; paint(); } };
  document.addEventListener('keydown', onKey);
  const onInput = (e) => {
    if (e.target.id === 'dat-sdt') { S.phone = e.target.value; S.msg = ''; return renderGo(); }
    if (e.target.id === 'dat-ten') S.name = e.target.value;
    else if (e.target.id === 'dat-ghi') { S.note = e.target.value; return; }
    else return;
    S.msg = ''; renderBar();
  };
  root.addEventListener('input', onInput);

  try {
    S.info = await store.pubInfo();
    S.offset = atMs(S.info.today, S.info.nowMin) - clock.now();
    if (Math.abs(S.offset) < 120000) S.offset = 0;   // lệch dưới 2 phút: theo giờ máy
    if (!S.info.close) S.info.close = '23:00';
    paint();
  } catch (e) {
    // Mất mạng: để app.js hiện khung "Mạng chập chờn" — mạng thông lại là trang tự tải lại (khung dưới không tự mở lại được).
    // Trang chưa mở nên gỡ những gì đã gắn.
    if (e && e.code === 'MANG') { alive = false; document.removeEventListener('keydown', onKey); document.body.classList.remove('dat-mode'); throw e; }
    root.innerHTML = str(html`<div id="dat-page" class="dat-page dat-v-vao">${brandTop()}
      <div class="dat-body"><div class="dat-card dat-closed"><b>Chưa mở được trang đặt box</b><p>${(e && e.message) || 'Mạng chậm, tải lại trang giúp Lela nhé'}</p>
        <button type="button" class="dat-btn" data-tai-lai>Tải lại trang</button></div></div></div>`);
  }
  timer = setInterval(() => tickClock().catch(() => {}), 30000);
  return () => {
    alive = false; clearInterval(timer); root.removeEventListener('input', onInput); document.removeEventListener('keydown', onKey);
    if (tsId != null && window.turnstile) { try { window.turnstile.remove(tsId); } catch { /* bỏ qua */ } }
    document.body.classList.remove('dat-mode');
  };
}
