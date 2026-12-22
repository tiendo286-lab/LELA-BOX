// Tab Khách: tìm theo SĐT / tên / TikTok, xem các lượt, đặt cho khách.
// Ô tìm trống: 3 danh sách có sẵn (đợt 2, thiết kế 18/12/2026) — Khách mới · Đến nhiều nhất · Từng không đến.
import { html, str, $, on, showError } from '../ui.js';
import { fmtMin, fmtDay, fromMs, fmtDur } from '../time.js';
import { STATUS_LABEL } from '../rules.js';
import { fmtPhone } from '../board.js';
import { openBooking } from './phieu.js';
import { openTimes } from './gio.js';

export default async function render(root, ctx) {
  const { store } = ctx;
  const boxes = await store.listBoxes({ all: true });
  const settings = await store.getSettings();
  const boxName = (id) => (boxes.find((b) => b.id === id) || {}).name || id;
  let results = [], lists = {}, listErr = false, tab = 'moi', seq = 0;
  const open = new Set();
  const TABS = [['moi', 'Khách mới'], ['nhieu', 'Đến nhiều nhất'], ['vang', 'Từng không đến']];
  const LIST_MAX = 30;   // máy chủ trả tối đa 30 khách mỗi thẻ: đủ 30 thì ghi 30+
  const tabLabel = (k, t) => { if (k === 'nhieu') return t; const n = (lists[k] || []).length; return `${t} (${n >= LIST_MAX ? LIST_MAX + '+' : n})`; };
  const searching = () => $('#q-khach', root).value.trim().length >= 2;
  const shown = () => (searching() ? results : lists[tab] || []);

  root.innerHTML = str(html`<h1>Khách</h1>
    <input id="q-khach" type="search" aria-label="Tìm khách" placeholder="Gõ số điện thoại, tên hoặc TikTok (ít nhất 2 ký tự)" autocomplete="off">
    <div id="klist"></div>`);

  const when = (v) => (v.inAt ? `${fmtDay(fromMs(v.inAt).date)} ${fmtMin(fromMs(v.inAt).min)}` : `${fmtDay(v.date)} ${fmtMin(v.startMin)}`);

  const cards = (list) => html`${list.map((r) => html`
      <div class="card kcard" data-id="${r.customer.id}">
        <button type="button" class="ghost k-head">
          <b>${r.customer.name}</b> · ${fmtPhone(r.customer.phone)}${r.customer.tiktok ? html` · ${r.customer.tiktok}` : ''}<br>
          <span class="small muted">${r.visitsCount} lần đến · ${r.noShows ? html`<span class="k-vang">${r.noShows} lần không đến</span>` : '0 lần không đến'}${r.topBox ? html` · hay ngồi ${r.topBox}` : ''}</span>
        </button>
        ${open.has(r.customer.id) ? html`<div class="k-body">
          <div class="actions"><a class="btn" href="tel:${r.customer.phone}">Gọi</a><button type="button" class="primary" data-act="book">Đặt cho khách này</button></div>
          <ul class="kvis-list">${r.visits.slice(0, 15).map((v) => html`<li class="kvis"><span class="dot s-${v.status}" aria-hidden="true"></span>
            ${v.bookingId && v.status === 'dat' ? html`<button type="button" class="ghost" data-booking="${v.bookingId}">${when(v)} · ${boxName(v.boxId)} · ${STATUS_LABEL[v.status]} ✎</button>`
              : v.status === 've' ? html`<button type="button" class="ghost" data-visit="${v.id}">${when(v)} · ${boxName(v.boxId)} · ${STATUS_LABEL[v.status]} · ngồi ${fmtDur(v.minutes || 0)}${v.extra ? html` · thêm ${v.extra} giờ` : ''} · Sửa giờ ✎</button>`
              : html`<span>${when(v)} · ${boxName(v.boxId)} · ${STATUS_LABEL[v.status]}</span>`}
          </li>`)}</ul>
        </div>` : ''}
      </div>`)}`;

  function draw() {
    $('#klist', root).innerHTML = str(searching()
      ? (results.length ? cards(results) : html`<p class="muted">Không tìm thấy khách.</p>`)
      : html`<div class="seg2 k-tabs" id="k-tabs">${TABS.map(([k, t]) => html`<button type="button" data-tab="${k}" class="${k === tab ? 'on' : ''}">${tabLabel(k, t)}</button>`)}</div>
        ${shown().length ? cards(shown()) : listErr
          ? html`<p class="k-empty">Chưa tải được danh sách. <button type="button" data-act="retry-lists">Thử lại</button></p>`
          : html`<p class="k-empty">Chưa có khách</p>`}`);
  }

  // Gõ nhanh lúc mạng chậm: chỉ nhận kết quả của lần tìm mới nhất (kết quả cũ về sau không đè)
  async function search() {
    const my = ++seq;
    let r;
    try { r = await store.findCustomers($('#q-khach', root).value); } catch (e) { if (my === seq) showError(e); return; }
    if (my !== seq) return;
    results = r || []; draw();
  }
  // Danh sách lỗi / trả null thì trang vẫn mở, ô tìm vẫn dùng được (như số đếm ngày ở Bảng box)
  async function loadLists() {
    try { lists = (await store.customersLists()) || {}; listErr = false; } catch { lists = {}; listErr = true; }
  }
  async function reload() { await loadLists(); await search(); }

  $('#q-khach', root).addEventListener('input', search);
  on(root, 'click', '[data-tab]', (e, b) => { tab = b.dataset.tab; draw(); });
  on(root, 'click', '[data-act="retry-lists"]', async (e, b) => { b.disabled = true; await loadLists(); draw(); });
  on(root, 'click', '.k-head', (e, b) => { const id = b.closest('.kcard').dataset.id; if (open.has(id)) open.delete(id); else open.add(id); draw(); });
  on(root, 'click', '[data-act="book"]', async (e, b) => {
    const r = shown().find((x) => x.customer.id === b.closest('.kcard').dataset.id);
    if (r && await openBooking(ctx, { customer: r.customer })) await reload();
  });
  on(root, 'click', '[data-visit]', (e, b) => {
    const v = shown().flatMap((r) => r.visits).find((x) => x.id === b.dataset.visit);
    if (v) openTimes(ctx, v, boxName(v.boxId), settings, reload);
  });
  on(root, 'click', '[data-booking]', async (e, b) => { if (await openBooking(ctx, { bookingId: b.dataset.booking })) await reload(); });
  await loadLists();
  draw();
}
