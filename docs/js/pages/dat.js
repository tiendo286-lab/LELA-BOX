// Trang khách tự đặt box qua link (#/dat) — không cần đăng nhập, không có thanh nhân viên.
// Khách chọn ngày, giờ đến (bước 15 phút), tầng + loại box, nhập tên + SĐT; web tự xếp box (máy chủ kiểm tra lại hết).
import config from '../config.js';
import * as clock from '../clock.js';
import { onlineSlots } from '../rules.js';
import { addDays, atMs, fmtMin } from '../time.js';
import { html, str, $, on, raw } from '../ui.js';

export const NOTE = 'Lela Working Box Coffee xin phép các bạn chỉ giữ chỗ trong vòng 15 phút. Nếu có thay đổi thời gian trong quá trình nhận box, vui lòng liên hệ hotline của quán.';
const PERIODS = [['Sáng', 0, 720], ['Chiều', 720, 1080], ['Tối', 1080, 1441]];
const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const ICON_WIN = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="2"></rect><path d="M12 3.5v17M4 11h16"></path></svg>';
const ICON_BOX = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3"></path><path d="M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z"></path><path d="M6 17v2M18 17v2"></path></svg>';
const ICON_OK = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>';
const ICON_TEL = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"></path></svg>';

const kindKey = (k) => `${k.floor}-${k.window ? 'w' : 'n'}`;
export const kindName = (floor, window) => `Tầng ${floor} · ${window ? 'cửa sổ' : 'box thường'}`;
export const phoneDigits = (s) => String(s || '').replace(/\D/g, '');
const dayNum = (iso) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

export async function mount(outer, store) {
  // Vùng riêng mỗi lần mở: bộ bắt sự kiện gắn vào đây nên không bị chồng khi mở lại trang
  const root = document.createElement('div');
  outer.replaceChildren(root);
  document.body.classList.add('dat-mode');
  const S = { info: null, offset: 0, date: '', period: 0, slot: null, kind: '', avail: [], name: '', phone: '', note: '', token: '', done: null, sending: false, msg: '' };
  let timer = null, alive = true, tsId = null;
  const now = () => clock.now() + S.offset;
  const ctxOf = () => ({ settings: { open: S.info.open, close: S.info.close }, now: now() });
  const slotsOf = (date) => onlineSlots(date, ctxOf());
  const days = () => {
    const out = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(S.info.today, i);
      if (i === 0 && !slotsOf(d).length) continue;
      out.push({ d, label: i === 0 ? 'Hôm nay' : i === 1 ? 'Ngày mai' : DOW[new Date(d + 'T00:00:00Z').getUTCDay()] });
    }
    return out;
  };
  const periodOf = (m) => PERIODS.findIndex(([, a, b]) => m >= a && m < b);
  const firstPeriod = (date) => { const s = slotsOf(date); return s.length ? periodOf(s[0]) : 0; };
  const dayLabel = () => { const x = days().find((y) => y.d === S.date); return (x ? x.label + ', ' : '') + dayNum(S.date); };
  const phoneOk = () => { const n = phoneDigits(S.phone).length; return n >= 10 && n <= 11; };
  const needTs = () => !!config.turnstileSiteKey;
  const missing = () => (S.slot == null ? 'Chọn giờ đến' : !S.kind ? 'Chọn box' : (!S.name.trim() || !phoneOk()) ? 'Nhập tên và số điện thoại' : (needTs() && !S.token) ? 'Tích ô "Tôi không phải máy"' : '');

  async function loadAvail() {
    const at = S.slot != null ? S.slot : slotsOf(S.date)[0];
    if (at == null) { S.avail = []; return; }
    const d = S.date, s = S.slot;
    const a = await store.pubAvail(d, at);
    if (d !== S.date || s !== S.slot) return;   // khách đã đổi lựa chọn trong lúc chờ
    S.avail = a;
    const cur = a.find((k) => kindKey(k) === S.kind);
    if (S.kind && (!cur || (S.slot != null && cur.left <= 0))) S.kind = '';
  }

  function barHtml() {
    const m = missing(), k = S.avail.find((x) => kindKey(x) === S.kind);
    const sub = S.msg ? html`<span class="dat-bar-err">${S.msg}</span>` : html`<span>${m || (k ? kindName(k.floor, k.window) : '')}</span>`;
    return html`<div class="dat-bar-text"><b>${dayLabel()}${S.slot != null ? ' · ' + fmtMin(S.slot) : ''}</b>${sub}</div>
      <button type="button" id="dat-go" class="dat-go" ${raw(m || S.sending ? 'disabled' : '')}>${S.sending ? 'Đang đặt…' : 'Đặt box'}</button>`;
  }
  const renderBar = () => { const b = $('#dat-bar', root); if (b) b.innerHTML = str(barHtml()); };

  function headHtml(sub) {
    return html`<header class="dat-head"><svg class="dat-head-art" width="180" height="180" viewBox="0 0 180 180" aria-hidden="true"><rect x="20" y="20" width="140" height="140" rx="22" fill="none" stroke="#fff" stroke-width="10"></rect><path d="M90 20v140M20 90h140" stroke="#fff" stroke-width="10"></path></svg>
      <div class="dat-city">Hải Phòng</div><h1>Lela Box</h1><div class="dat-sub">${sub}</div></header>`;
  }

  function formHtml() {
    const sl = slotsOf(S.date), [, pa, pb] = PERIODS[S.period];
    const times = sl.filter((m) => m >= pa && m < pb);
    const floors = [1, 2].map((f) => ({ f, kinds: S.avail.filter((k) => k.floor === f) })).filter((x) => x.kinds.length);
    const hold = S.info.close;
    return html`
      ${headHtml('Đặt box trước, miễn phí 3 giờ đầu khi gọi đồ')}
      <div class="dat-card">
        <section><div class="dat-lab">Ngày</div>
          <div class="dat-row">${days().map((x) => html`<button type="button" class="dat-day ${x.d === S.date ? 'on' : ''}" data-day="${x.d}"><span>${x.label}</span><b>${dayNum(x.d)}</b></button>`)}</div>
        </section>
        <section><div class="dat-lab-row"><div class="dat-lab">Giờ đến</div>
          <div class="dat-seg">${PERIODS.map(([lab], i) => html`<button type="button" class="${i === S.period ? 'on' : ''}" data-period="${i}">${lab}</button>`)}</div></div>
          ${times.length
            ? html`<div class="dat-row dat-times">${times.map((m) => html`<button type="button" class="dat-time ${m === S.slot ? 'on' : ''}" data-slot="${m}">${fmtMin(m)}</button>`)}</div>`
            : html`<div class="dat-empty">Buổi này đã qua giờ đặt, chọn buổi khác.</div>`}
          <div class="dat-hint">Giữ box 3 giờ từ giờ đến · quán đóng cửa ${hold}</div>
        </section>
        <section><div class="dat-lab">Chọn box <span>· tối đa 3 người</span></div>
          ${floors.length ? floors.map((x) => html`<div class="dat-floor"><div class="dat-fno"><span>Tầng</span><b>${x.f}</b></div>
            ${x.kinds.map((k) => {
              const key = kindKey(k), noSlot = S.slot == null, off = !noSlot && k.left <= 0;
              const note = noSlot ? 'Chọn giờ để xem còn box' : off ? 'Hết giờ này' : `Còn ${k.left} box`;
              return html`<button type="button" class="dat-kind ${key === S.kind ? 'on' : ''} ${noSlot ? 'wait' : ''}" data-kind="${key}" ${raw(off ? 'disabled' : '')}>
                ${raw(k.window ? ICON_WIN : ICON_BOX)}<b>${k.window ? 'Cửa sổ' : 'Box thường'}</b><span>${note}</span></button>`;
            })}</div>`) : html`<div class="dat-empty">Quán chưa mở box nào để đặt.</div>`}
        </section>
        <section><div class="dat-lab">Thông tin của bạn</div>
          <label class="dat-field">Tên<input id="dat-ten" autocomplete="name" placeholder="Ví dụ: Minh Anh" value="${S.name}"></label>
          <label class="dat-field">Số điện thoại<input id="dat-sdt" inputmode="tel" autocomplete="tel" placeholder="09xx xxx xxx" value="${S.phone}"></label>
          <label class="dat-field">Ghi chú (không bắt buộc)<textarea id="dat-ghi" rows="2" maxlength="200" placeholder="Ví dụ: đi 2 người, cần ổ cắm, đến muộn 10 phút">${S.note}</textarea></label>
          ${needTs() ? html`<div id="dat-ts" class="dat-ts"></div>` : ''}
        </section>
      </div>
      <p class="dat-foot">Đến muộn quá 15 phút box sẽ tự nhả cho khách khác. Nhóm trên 3 người, nhắn Lela Box qua TikTok để giữ nhiều box.</p>
      <div id="dat-bar" class="dat-bar">${barHtml()}</div>`;
  }

  function doneHtml() {
    const r = S.done;
    return html`<header class="dat-head dat-head-ok"><div class="dat-ok">${raw(ICON_OK)}</div>
        <h1>Đặt box thành công</h1><div class="dat-sub">Cảm ơn ${r.name}, Lela đã nhận lượt đặt của bạn</div></header>
      <div class="dat-card dat-sum">
        <div><span>Ngày</span><b>${r.dayLabel}</b></div>
        <div><span>Giờ đến</span><b>${fmtMin(r.startMin)}</b></div>
        <div><span>Giữ box tới</span><b>${r.holdTo}</b></div>
        <div><span>Box</span><b>${kindName(r.floor, r.window)}</b></div>
      </div>
      <div class="dat-note"><b>Lưu ý</b><p>${NOTE}</p>
        ${S.info.shopPhone ? html`<a class="dat-tel" href="tel:${phoneDigits(S.info.shopPhone)}">${raw(ICON_TEL)}<span>Hotline</span><b>${S.info.shopPhone}</b></a>` : ''}
      </div>
      <div class="dat-again"><button type="button" data-again>Đặt thêm cho người khác</button></div>`;
  }

  const ICON_CHAT = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/></svg>';
  function closedHtml() {
    return html`${headHtml('Đặt box trước, miễn phí 3 giờ đầu khi gọi đồ')}
      <div class="dat-card dat-closed dat-closed-on">
        <div class="dat-closed-ic" aria-hidden="true">${raw(ICON_CHAT)}</div>
        <b>Hiện quán nhận đặt qua tin nhắn</b>
        <p>Nhắn Lela Box để giữ box, quán trả lời trong giờ mở cửa ${S.info.open || '08:00'} – ${S.info.close || '23:00'}.</p>
        ${S.info.tiktokUrl ? html`<a class="dat-closed-go" href="${S.info.tiktokUrl}" target="_blank" rel="noopener">Nhắn Lela Box qua TikTok</a>` : ''}
        ${S.info.shopPhone ? html`<a class="dat-closed-tel" href="tel:${phoneDigits(S.info.shopPhone)}">Hotline ${S.info.shopPhone}</a>` : ''}</div>`;
  }

  function paint() {
    if (!alive) return;
    const body = !S.info.onlineOn ? closedHtml() : S.done ? doneHtml() : formHtml();
    root.innerHTML = str(html`<div id="dat-page" class="dat-page ${S.done || !S.info.onlineOn ? '' : 'has-bar'}">${body}</div>`);
    if (!S.done && S.info.onlineOn && needTs()) mountTurnstile();
  }

  function mountTurnstile() {
    const el = $('#dat-ts', root);
    if (!el) return;
    const draw = () => {
      if (!window.turnstile || !el.isConnected) return;
      S.token = '';
      tsId = window.turnstile.render(el, { sitekey: config.turnstileSiteKey, language: 'vi',
        callback: (t) => { S.token = t; renderBar(); }, 'expired-callback': () => { S.token = ''; renderBar(); } });
    };
    if (window.turnstile) return draw();
    if (!document.querySelector('script[data-ts]')) {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true; s.dataset.ts = '1'; s.onload = draw;
      document.head.appendChild(s);
    } else setTimeout(draw, 400);
  }

  async function pickDate(d) {
    Object.assign(S, { date: d, slot: null, kind: '', msg: '', period: firstPeriod(d) });
    await loadAvail(); paint();
  }

  // Đồng hồ: mốc đã trôi qua thì tự bỏ chọn; hôm nay hết mốc thì sang ngày mai.
  async function tickClock() {
    if (!alive || !S.info || S.done || !S.info.onlineOn) return;
    const sl = slotsOf(S.date);
    if (!sl.length) return pickDate(days()[0].d);
    if (S.slot != null && !sl.includes(S.slot)) { Object.assign(S, { slot: null, kind: '', msg: 'Giờ đã chọn vừa qua, chọn giờ khác' }); await loadAvail(); return paint(); }
    if (S.slot != null) {
      const before = S.kind; await loadAvail();
      if (before !== S.kind) { S.msg = 'Loại box đã chọn vừa hết, chọn loại khác'; paint(); }
    }
  }

  async function submit() {
    if (missing() || S.sending) return;
    const k = S.avail.find((x) => kindKey(x) === S.kind);
    S.sending = true; S.msg = ''; renderBar();
    try {
      const r = await store.pubBook({ date: S.date, startMin: S.slot, floor: k.floor, window: k.window, name: S.name.trim(), phone: phoneDigits(S.phone), note: S.note.trim(), captcha: S.token });
      S.done = { ...r, name: S.name.trim(), dayLabel: dayLabel() };
      S.sending = false; paint(); window.scrollTo(0, 0);
    } catch (e) {
      S.sending = false; S.msg = (e && e.message) || 'Chưa đặt được, thử lại';
      if (e && e.code === 'TRUNG') { await loadAvail(); paint(); } else renderBar();
      if (needTs() && window.turnstile && tsId != null) { S.token = ''; window.turnstile.reset(tsId); renderBar(); }
    }
  }

  // Lỗi mạng khi đổi ngày / giờ: báo ở thanh dưới, không im lặng
  const safe = (fn) => async (...a) => { try { await fn(...a); } catch (e) { S.msg = 'Mạng chậm, thử lại giúp Lela nhé'; paint(); } };
  on(root, 'click', '[data-day]', safe((e, b) => pickDate(b.dataset.day)));
  on(root, 'click', '[data-period]', (e, b) => { S.period = Number(b.dataset.period); paint(); });
  on(root, 'click', '[data-slot]', safe(async (e, b) => { S.slot = Number(b.dataset.slot); S.msg = ''; await loadAvail(); paint(); }));
  on(root, 'click', '[data-kind]', (e, b) => { if (b.disabled) return; S.kind = b.dataset.kind; S.msg = ''; paint(); });
  on(root, 'click', '#dat-go', submit);
  on(root, 'click', '[data-again]', safe(async () => { Object.assign(S, { done: null, slot: null, kind: '', name: '', phone: '', note: '', token: '', msg: '' }); await pickDate(days()[0].d); }));
  const onInput = (e) => {
    if (e.target.id === 'dat-ten') S.name = e.target.value;
    else if (e.target.id === 'dat-sdt') S.phone = e.target.value;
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
    if (S.info.onlineOn) await pickDate(days()[0].d); else paint();
  } catch (e) {
    root.innerHTML = str(html`<div id="dat-page" class="dat-page">${headHtml('Đặt box trước, miễn phí 3 giờ đầu khi gọi đồ')}
      <div class="dat-card dat-closed"><b>Chưa mở được trang đặt box</b><span>${(e && e.message) || 'Mạng chậm, tải lại trang giúp Lela nhé'}</span></div></div>`);
  }
  timer = setInterval(() => tickClock().catch(() => {}), 30000);
  return () => { alive = false; clearInterval(timer); root.removeEventListener('input', onInput); document.body.classList.remove('dat-mode'); };
}
