// Bảng box theo giờ (máy quầy): mỗi box một dòng, trục giờ mở → đóng cửa, thanh màu theo lượt.
// Bấm thanh → khung lượt; bấm chỗ trống → khách vãng lai (giờ hiện tại) hoặc ghi phiếu sẵn box + giờ.
import { html, str, $, on, openSheet, toast, showError } from '../ui.js';
import { fmtMin, fmtDur, fromMs, addDays, fmtDay } from '../time.js';
import { fmtPhone } from '../board.js';
import { checkCheckIn, clashes, holdRange, suggestWalkIn } from '../rules.js';
import { bars, axis } from '../timeline.js';
import { openTimes } from './gio.js';
import { openOrder } from './goi_mon.js';
import { openPay } from './thanh_toan.js';
import { openBooking } from './phieu.js';
import { fmtMoney } from '../money.js';
import { FEATURES } from '../features.js';

const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const LEGEND = [['sit', 'Đang ngồi'], ['left', 'Còn trong 3 giờ miễn phí'], ['warn', 'Sắp hết 3 giờ'], ['over', 'Quá giờ'], ['book', 'Đã đặt (giữ box)'], ['late', 'Đặt mà chưa đến / không đến'], ['done', 'Đã về'], ['hint', 'Gợi ý cho khách vãng lai']];
const HELP = 'Khách không đặt trước: bấm Khách vào rồi chọn box. Bấm vào thanh để xem / cho khách vào, về; bấm chỗ trống để ghi phiếu. Bảng tự cập nhật mỗi 30 giây.';
const dm = (iso) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
const dowOf = (iso) => DOW[new Date(iso + 'T00:00:00Z').getUTCDay()];

export default async function render(root, ctx) {
  const { store } = ctx;
  const today = () => fromMs(ctx.now()).date;
  let date = ctx.params.get('date') || today();
  let snap = null, live0 = null;   // snap: ngày đang xem; live0: hôm nay (gợi ý khách vãng lai)

  root.innerHTML = str(html`<div class="bb">
    <div class="bb-top"><h2 class="bb-sum" id="bb-sum"></h2><div class="bb-days" id="bb-days"></div>
      <div class="bb-acts"><button type="button" id="btn-walk" class="bb-walk"></button><button type="button" id="btn-new" class="primary">+ Ghi phiếu</button></div></div>
    <div class="bb-card"><div class="grid-scroll"><div class="tl" id="tl"></div></div>
      <div class="bb-legend">${LEGEND.map(([k, t]) => html`<span class="${k === 'hint' ? 'lg-today' : ''}"><i class="sw k-${k}"></i>${t}</span>`)}<span class="lg-today"><i class="sw sw-now"></i>Bây giờ</span></div></div>
    <p class="muted small" id="bb-help">${HELP}</p></div>`);

  const cust = (id) => snap.customers.find((c) => c.id === id) || (live0 && live0.customers.find((c) => c.id === id));
  const who = (v) => (v.customerId ? (cust(v.customerId) || {}).name : v.guestName) || 'Khách lẻ';
  const boxOf = (id) => snap.boxes.find((b) => b.id === id) || {};
  const liveOf = (sn) => sn.visits.filter((v) => v.status === 'dat' || v.status === 'ngoi');
  const cctx = () => ({ settings: live0.settings, boxes: live0.boxes, customers: live0.customers, visits: liveOf(live0), now: ctx.now(), ignoreVisitIds: [] });
  const chanOf = (v) => { const k = snap.bookings.find((x) => x.id === v.bookingId); return k && k.channel === 'link' ? 'đặt qua link' : 'nhân viên ghi'; };
  const noteOf = (v) => ((snap.bookings.find((x) => x.id === v.bookingId) || {}).note || '').trim();
  const findVisit = (id) => snap.visits.find((v) => v.id === id) || live0.visits.find((v) => v.id === id);

  // Hàng nút ngày: ‹ Ngày trước · Hôm nay + 6 ngày sau (đặt trước tối đa 7 ngày) · Chọn ngày (cả ngày đã qua)
  function drawDays() {
    const t = today(), list = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(t, i));
    const past = date < t, later = date > list[6];   // ngày đã qua đứng ngay trước Hôm nay (theo thứ tự ngày)
    const box = $('#bb-days', root);
    box.innerHTML = str(html`<button type="button" class="day day-prev" id="bb-prev" title="Xem ngày trước">‹ Ngày trước</button>
      ${past ? html`<span class="day day-past on">${fmtDay(date)}</span>` : ''}
      ${list.map((d, i) => html`<button type="button" class="day ${d === date ? 'on' : ''}" data-date="${d}">${i === 0 ? 'Hôm nay' : `${dowOf(d)} ${dm(d)}`}</button>`)}
      <label class="day day-pick ${later ? 'on' : ''}">${later ? fmtDay(date) : 'Chọn ngày…'}<input type="date" id="bb-date" value="${date}" max="${list[6]}"></label>`);
    // Điện thoại: cuộn hàng nút cho thấy nút đang chọn (chỉ cuộn trong hàng, không cuộn trang)
    const on = box.querySelector('.on');
    if (on && box.scrollWidth > box.clientWidth) {
      const l = on.offsetLeft - box.offsetLeft, r = l + on.offsetWidth;
      if (l < box.scrollLeft) box.scrollLeft = l - 8; else if (r > box.scrollLeft + box.clientWidth) box.scrollLeft = r - box.clientWidth + 8;
    }
  }

  function drawGrid() {
    const s = snap.settings, ax = axis(s), span = ax.closeMin - ax.openMin;
    const pct = (m) => ((Math.min(Math.max(m, ax.openMin), ax.closeMin) - ax.openMin) / span * 100).toFixed(3) + '%';
    const wid = (a, b) => ((Math.min(b, ax.closeMin) - Math.max(a, ax.openMin)) / span * 100).toFixed(3) + '%';
    const isToday = date === today(), nowMin = fromMs(ctx.now()).min;
    const hint = isToday ? suggestWalkIn(cctx()) : null;
    const label = (v) => `${who(v)} · ${chanOf(v)}`;
    const visits = isToday ? snap.visits : snap.visits.filter((v) => v.status !== 'ngoi');
    const floors = [1, 2].map((f) => ({ f, rows: snap.boxes.filter((b) => (Number(b.floor) === 2 ? 2 : 1) === f) })).filter((x) => x.rows.length);
    const money = (b) => { const os = FEATURES.ban && snap.orderStats && snap.orderStats[b.visitId]; return (b.kind === 'sit' || b.kind === 'warn') && os && os.total ? `${b.text} · ${fmtMoney(os.total)}` : b.text; };
    const bar = (b) => html`<button type="button" class="bar k-${b.kind}" data-visit="${b.visitId}" style="${`left:${pct(b.fromMin)};width:${wid(b.fromMin, b.toMin)}`}" title="${money(b)}">${money(b)}</button>`;
    $('#tl', root).innerHTML = str(html`
      <div class="tl-row tl-head"><div class="tl-name">Box</div><div class="tl-axis">${ax.ticks.map((m, i) => html`<span class="tick ${i % 2 ? 'odd' : ''} ${i === 0 ? 'first' : i === ax.ticks.length - 1 ? 'last' : ''}" style="${`left:${pct(m)}`}">${fmtMin(m)}</span>`)}</div></div>
      ${floors.map((x) => html`<div class="tl-floor"><span>Tầng ${x.f}</span></div>
        ${x.rows.map((b) => {
          const off = b.active === false;
          return html`<div class="tl-row"><div class="tl-name"><b>${b.name}</b><span class="tag ${b.window ? 'w' : ''}">${b.window ? 'Cửa sổ' : 'Thường'}</span></div>
            <div class="lane ${off ? 'off' : ''}" data-box="${b.id}" style="${`--h:${span / 60}`}">
              ${off ? html`<span class="lane-off">Tạm ngừng</span>` : ''}
              ${bars(visits, b, date, ctx.now(), s, label).filter((r) => r.toMin > ax.openMin && r.fromMin < ax.closeMin).map(bar)}
              ${hint && hint.boxId === b.id && hint.freeUntilMin > nowMin ? html`<button type="button" class="bar k-hint" data-hint="${b.id}" style="${`left:${pct(nowMin)};width:${wid(nowMin, hint.freeUntilMin)}`}">Gợi ý khách vãng lai · trống tới ${fmtMin(hint.freeUntilMin)}</button>` : ''}
              ${isToday && nowMin >= ax.openMin && nowMin <= ax.closeMin ? html`<i class="now-line" style="${`left:${pct(nowMin)}`}"></i>` : ''}
            </div></div>`;
        })}`)}`);
  }

  function drawTop() {
    const act = live0.boxes.filter((b) => b.active !== false);
    const busy = act.filter((b) => live0.visits.some((v) => v.boxId === b.id && v.status === 'ngoi')).length;
    const t = today(), n = (st) => snap.visits.filter((v) => v.date === date && v.status === st).length;
    $('#bb-sum', root).textContent = date === t
      ? `${busy} box có khách · ${act.length - busy} trống`
      : date < t ? `${fmtDay(date)}: ${n('ve')} lượt đã về · ${n('vang')} không đến`
        : `${fmtDay(date)}: ${n('dat')} lượt đặt`;
    const past = date < t;
    root.querySelectorAll('.bb-legend .lg-today').forEach((e) => { e.hidden = date !== t; });
    $('#bb-help', root).textContent = past ? 'Ngày đã qua: chỉ xem. Bấm vào thanh để xem lượt khách.' : HELP;
    const sg = suggestWalkIn(cctx()), btn = $('#btn-walk', root);
    btn.disabled = !sg;
    btn.dataset.box = sg ? sg.boxId : '';
    btn.textContent = sg ? `+ Khách vào (${(live0.boxes.find((b) => b.id === sg.boxId) || {}).name})` : 'Hết box trống';
  }

  async function draw() {
    const t = today();
    live0 = await store.snapshot(t);
    snap = date === t ? live0 : await store.snapshot(date);
    drawDays(); drawTop(); drawGrid();
    if (ctx.refreshReminders) ctx.refreshReminders();
  }

  const act = async (fn, ok) => {
    try { const r = await fn(); if (ok) toast(typeof ok === 'function' ? ok(r) : ok); await draw(); return r; }
    catch (e) { showError(e); await draw(); return null; }
  };
  const logHtml = (v) => (v.log && v.log.length ? html`<details class="log"><summary>Nhật ký (${v.log.length})</summary><ul>${v.log.map((l) => html`
    <li>${fmtMin(fromMs(l.at).min)} ${fmtDay(fromMs(l.at).date)} · ${l.by} · ${l.action}${l.detail ? ' · ' + l.detail : ''}</li>`)}</ul></details>` : '');

  // Mở theo box (từ nhắc việc): đang ngồi → khung khách ngồi; có lượt đặt gần nhất → khung lượt đặt; còn lại → khách vãng lai
  function openBox(boxId) {
    const vs = liveOf(live0).filter((v) => v.boxId === boxId);
    const sit = vs.find((v) => v.status === 'ngoi');
    if (sit) return sheetSitting(sit);
    const d = vs.filter((v) => v.status === 'dat').sort((a, b) => holdRange(a, ctx.now(), live0.settings)[0] - holdRange(b, ctx.now(), live0.settings)[0])[0];
    return d ? sheetBooked(d) : sheetWalk(boxId);
  }

  function sheetWalk(boxId, keep = {}) {
    const b = live0.boxes.find((x) => x.id === boxId), s = live0.settings;
    if (!b || b.active === false) return toast('Box đang tạm ngừng', 'err');
    const chk = checkCheckIn(b.id, cctx());
    if (chk.block) { const sit = liveOf(live0).find((v) => v.boxId === b.id && v.status === 'ngoi'); return sit ? sheetSitting(sit) : toast(chk.block, 'err'); }
    // Lưới chọn box: mọi box đang trống (không có người ngồi), box đang chọn tô đậm
    const sitting = (id) => liveOf(live0).some((v) => v.boxId === id && v.status === 'ngoi');
    const freeNow = live0.boxes.filter((x) => x.active !== false && !sitting(x.id));
    const noteOf = (x) => (checkCheckIn(x.id, cctx()).warn ? 'Có khách đặt sau' : `Trống đủ ${s.freeMin / 60} giờ`);
    const sh = openSheet(`Khách vào · ${b.name}`, html`
      <p class="small muted">Khách không đặt trước. Chọn box khách muốn ngồi:</p>
      <div class="wgrid">${freeNow.map((x) => html`<button type="button" class="wpick ${x.id === b.id ? 'on' : ''}" data-alt="${x.id}"><b>${x.name}</b><small>${x.id === b.id ? 'Đang chọn' : noteOf(x)}</small></button>`)}</div>
      ${chk.warn ? html`<p class="warntext">⚠ ${chk.warn}</p>` : ''}
      <div class="row">
        <label>Số người<select name="people">${Array.from({ length: s.perBox }, (_, i) => html`<option value="${i + 1}" ${String(i + 1) === String(keep.people) ? 'selected' : ''}>${i + 1}</option>`)}</select></label>
        <label>Tên (không bắt buộc)<input name="name" autocomplete="off" value="${keep.name || ''}"></label>
        <label>SĐT (không bắt buộc)<input name="phone" inputmode="tel" autocomplete="off" value="${keep.phone || ''}"></label>
      </div>
      <div class="actions"><button class="primary" data-act="walkin">Khách vào</button><button data-act="book">Đặt trước box này</button></div>`);
    const el = sh.el, val = (k) => $(`[name="${k}"]`, el).value;
    on(el, 'click', '[data-act="walkin"]', async () => {
      const input = { boxId: b.id, people: val('people'), name: val('name'), phone: val('phone') };
      sh.close(); await act(() => store.walkIn(input), `${b.name}: khách đã vào`);
    });
    on(el, 'click', '[data-alt]', (e, x) => {
      if (x.dataset.alt === b.id) return;
      const keep = { people: val('people'), name: val('name'), phone: val('phone') };   // đổi box giữ chữ đã gõ
      sh.close(); sheetWalk(x.dataset.alt, keep);
    });
    on(el, 'click', '[data-act="book"]', async () => { sh.close(); if (await openBooking(ctx, { date: today(), boxIds: [b.id] })) await draw(); });
  }

  function sheetBooked(v) {
    const b = boxOf(v.boxId), c = cust(v.customerId), s = snap.settings;
    const sh = openSheet(`${b.name} — ${who(v)} đặt ${fmtMin(v.startMin)}`, html`
      <span class="st-badge st-dat">Đã đặt</span>
      <div class="card book"><b>${who(v)}</b>${c && c.phone ? html` · <a href="tel:${c.phone}">${fmtPhone(c.phone)}</a>` : ''}<br>
        <span class="muted small">${fmtDay(v.date)} · giữ box ${fmtMin(v.startMin)}–${fmtMin(v.startMin + v.durMin)} · ${v.people} người · ${chanOf(v)}</span>
        ${noteOf(v) ? html`<p class="bk-note">${noteOf(v)}</p>` : ''}</div>
      <div id="step" class="actions">
        ${v.date === today() ? html`<button class="primary" data-act="in">Khách vào</button><button data-act="noshow">Không đến</button>` : ''}
        <button data-act="move">Đổi box</button>${v.bookingId ? html`<button data-act="edit">Sửa phiếu</button>` : ''}
        ${c && c.phone ? html`<a class="btn" href="tel:${c.phone}">Gọi khách</a>` : ''}</div>
      ${logHtml(v)}`);
    const el = sh.el, step = $('#step', el);
    on(el, 'click', '[data-act="in"]', async () => { sh.close(); await act(() => store.checkIn(v.id), `${b.name}: khách đã vào`); });
    on(el, 'click', '[data-act="noshow"]', async () => { sh.close(); await act(() => store.noShow(v.id), `${b.name}: đã nhả box`); });
    on(el, 'click', '[data-act="edit"]', async () => { sh.close(); if (await openBooking(ctx, { bookingId: v.bookingId })) await draw(); });
    on(el, 'click', '[data-act="move"]', () => {
      const lv = snap.visits.filter((x) => x.status === 'dat' || x.status === 'ngoi'), r = holdRange(v, ctx.now(), s);
      const free = snap.boxes.filter((x) => x.active !== false && x.id !== v.boxId && !clashes(x.id, r, lv, ctx.now(), s, [v.id]).length);
      step.innerHTML = str(free.length ? html`<p class="small muted">Chọn box trống giờ này:</p><div class="actions">${free.map((x) => html`<button data-move="${x.id}">${x.name}${x.window ? ' · cửa sổ' : ''}</button>`)}</div>`
        : html`<p class="warntext">Không còn box nào trống giờ này.</p>`);
    });
    on(el, 'click', '[data-move]', async (e, x) => { sh.close(); await act(() => store.moveBox(v.id, x.dataset.move), `Đã đổi sang ${boxOf(x.dataset.move).name}`); });
  }

  function sheetSitting(v) {
    const b = boxOf(v.boxId), s = live0.settings, c = cust(v.customerId);
    const elapsed = Math.floor((ctx.now() - v.inAt) / 60000);
    const next = liveOf(live0).filter((x) => x.boxId === v.boxId && x.status === 'dat').sort((a, x) => a.startMin - x.startMin)[0];
    const sh = openSheet(`${b.name} — đang ngồi ${fmtDur(elapsed)}`, html`
      <span class="st-badge st-ngoi">Đang ngồi</span>
      <div class="card sit"><b>${who(v)}</b>${c && c.phone ? html` · <a href="tel:${c.phone}">${fmtPhone(c.phone)}</a>` : ''} · ${v.people} người<br>
      <span class="muted small">Vào lúc ${fmtMin(fromMs(v.inAt).min)} · hết ${s.freeMin / 60} giờ miễn phí lúc ${fmtMin(fromMs(v.inAt + s.freeMin * 60000).min)}</span></div>
      ${next ? html`<p class="warntext">⚠ ${fmtMin(next.startMin)} có khách đặt box này (${who(next)})</p>` : ''}
      <div id="step" class="actions">${FEATURES.ban ? html`<button class="primary" data-act="order">Gọi món</button><button data-act="pay">Thanh toán & khách về</button>` : html`<button class="primary" data-act="out">Khách về</button>`}<button data-act="move">Đổi box</button><button data-act="edit">Sửa giờ vào</button></div>
      ${logHtml(v)}`);
    const el = sh.el, step = $('#step', el);
    on(el, 'click', '[data-act="order"]', () => { sh.close(); openOrder(ctx, v, b.name, draw, () => openPay(ctx, v.id, draw)); });
    on(el, 'click', '[data-act="pay"]', () => { sh.close(); openPay(ctx, v.id, draw); });
    // Không tính tiền: Khách về chỉ ghi giờ ra (hỏi lại một lần)
    on(el, 'click', '[data-act="out"]', () => {
      step.innerHTML = str(html`<p>Khách về lúc ${fmtMin(fromMs(ctx.now()).min)} · đã ngồi ${fmtDur(Math.floor((ctx.now() - v.inAt) / 60000))}</p>
        <div class="actions"><button class="primary" data-act="out-ok">Xác nhận khách về</button><button data-act="close">Thôi</button></div>`);
    });
    on(el, 'click', '[data-act="out-ok"]', async () => { sh.close(); await act(() => store.checkOut(v.id), `${b.name}: khách đã về`); });
    on(el, 'click', '[data-act="move"]', () => {
      const alts = checkCheckIn(b.id, cctx(), v.id).alternatives;
      const free = live0.boxes.filter((x) => x.active !== false && x.id !== b.id && !liveOf(live0).some((y) => y.boxId === x.id && y.status === 'ngoi'));
      step.innerHTML = str(html`<p class="small muted">Chọn box mới (★ = trống đủ ${s.freeMin / 60} giờ):</p>
        <div class="actions">${free.map((x) => html`<button data-move="${x.id}">${x.name}${alts.includes(x.id) ? ' ★' : ''}</button>`)}</div>`);
    });
    on(el, 'click', '[data-move]', async (e, x) => { sh.close(); await act(() => store.moveBox(v.id, x.dataset.move), `Đã đổi sang ${boxOf(x.dataset.move).name}`); });
    on(el, 'click', '[data-act="edit"]', () => { sh.close(); openTimes(ctx, v, b.name, s, draw); });
  }

  function sheetPast(v) {
    const b = boxOf(v.boxId);
    const head = v.status === 've' ? `Vào ${fmtMin(fromMs(v.inAt).min)} · về ${fmtMin(fromMs(v.outAt).min)}` : `Đặt ${fmtMin(v.startMin)} · ${(v.log || []).some((l) => /^Tự nhả/.test(l.action || '')) ? 'tự nhả (không đến)' : 'không đến'}`;
    const sh = openSheet(`${b.name} — ${who(v)}`, html`<p>${head} · ${v.people} người</p>
      ${v.status === 've' ? html`<div class="actions"><button data-act="edit">Sửa giờ</button></div>` : ''}${logHtml(v)}`);
    on(sh.el, 'click', '[data-act="edit"]', () => { sh.close(); openTimes(ctx, v, b.name, snap.settings, draw); });
  }

  function openVisit(id) {
    const v = findVisit(id);
    if (!v) return;
    if (v.status === 'ngoi') sheetSitting(v); else if (v.status === 'dat') sheetBooked(v); else sheetPast(v);
  }

  // Bấm chỗ trống: phút theo vị trí bấm
  async function laneClick(e, laneEl) {
    if (e.target.closest('.bar')) return;
    const b = boxOf(laneEl.dataset.box);
    if (b.active === false) return toast(`${b.name} đang tạm ngừng`, 'err');
    const ax = axis(snap.settings), r = laneEl.getBoundingClientRect();
    const m = Math.round(ax.openMin + (e.clientX - r.left) / r.width * (ax.closeMin - ax.openMin));
    const t = today(), nowMin = fromMs(ctx.now()).min;
    if (date < t) return toast('Ngày này đã qua', 'err');
    if (date === t && m < nowMin - 30) return toast('Giờ này đã qua', 'err');
    if (date === t && m <= nowMin + 15) return sheetWalk(b.id);
    const startMin = Math.min(Math.floor(m / 15) * 15, ax.closeMin - 60);
    if (await openBooking(ctx, { date, startMin, boxIds: [b.id] })) await draw();
  }

  on(root, 'click', '[data-date]', async (e, b) => { date = b.dataset.date; await draw(); });
  on(root, 'click', '#bb-prev', async () => { const t = today(); date = addDays(date < t ? date : t, -1); await draw(); });
  on(root, 'change', '#bb-date', async (e, i) => { if (i.value) { date = i.value; await draw(); } });
  on(root, 'click', '.day-pick', (e, l) => { const i = $('#bb-date', l); if (e.target === i) return; try { i.showPicker(); } catch { i.focus(); } });
  on(root, 'click', '#btn-walk', (e, b) => { if (b.dataset.box) sheetWalk(b.dataset.box); });
  on(root, 'click', '#btn-new', async () => { if (await openBooking(ctx, { date: date < today() ? today() : date })) await draw(); });
  on(root, 'click', '.bar[data-visit]', (e, b) => openVisit(b.dataset.visit));
  on(root, 'click', '.bar[data-hint]', (e, b) => sheetWalk(b.dataset.hint));
  on(root, 'click', '.lane', laneClick);

  await draw();
  const want = ctx.params.get('box');
  if (want && live0.boxes.some((b) => b.id === want)) { history.replaceState(null, '', '#/bang'); openBox(want); }
  const timer = setInterval(() => { if (!document.querySelector('.sheet-bg')) draw(); }, 30000);
  return () => clearInterval(timer);
}
