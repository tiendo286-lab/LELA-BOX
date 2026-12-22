// Bảng box theo giờ (máy quầy): mỗi box một dòng, trục giờ mở → đóng cửa, thanh màu theo lượt.
// Bấm thanh → khung lượt; bấm chỗ trống → khách vãng lai (giờ hiện tại) hoặc ghi phiếu sẵn box + giờ.
import { html, str, $, on, openSheet, toast, showError } from '../ui.js';
import { fmtMin, fmtDur, fromMs, addDays, fmtDay, atMs, daySettings, dayNote, fitDay, dayWindow } from '../time.js';
import { fmtPhone, noShowsOf, calledLog } from '../board.js';
import { checkCheckIn, clashes, holdRange, suggestWalkIn } from '../rules.js';
import { bars, axis } from '../timeline.js';
import { openTimes } from './gio.js';
import { openOrder } from './goi_mon.js';
import { openPay } from './thanh_toan.js';
import { openBooking } from './phieu.js';
import { fmtMoney } from '../money.js';
import { FEATURES } from '../features.js';

const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const LEGEND = [['sit', 'Đang ngồi'], ['left', 'Còn trong 3 giờ miễn phí'], ['warn', 'Sắp hết 3 giờ'], ['over', 'Quá giờ'], ['book', 'Đã đặt (giữ box)'], ['late', 'Đặt mà chưa đến / không đến'], ['done', 'Đã về'], ['free', 'Trống: bấm để cho khách vào / ghi phiếu']];
const HELP = 'Khách không đặt trước: bấm Khách vào rồi chọn box. Bấm vào thanh để xem / cho khách vào, về; bấm chỗ trống để ghi phiếu. Bảng tự cập nhật mỗi 30 giây.';
const PAST_HELP = 'Ngày đã qua: chỉ xem. Bấm vào thanh để xem lượt khách.';
const LIST_HELP = 'Bấm vào dòng để xem lượt đặt, bấm số điện thoại để gọi khách.';
// Xem Bảng giờ hay Danh sách khách sắp đến (máy nhớ lựa chọn; không lưu được thì nhớ trong phiên)
const VIEW_KEY = 'lelabox.bangView';
let memView = 'grid';
function readView() { try { const v = localStorage.getItem(VIEW_KEY); return v === 'list' || v === 'grid' ? v : memView; } catch { return memView; } }
function saveView(v) { memView = v; try { localStorage.setItem(VIEW_KEY, v); } catch { /* chỉ nhớ trong phiên */ } }
const dm = (iso) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
const dowOf = (iso) => DOW[new Date(iso + 'T00:00:00Z').getUTCDay()];

export default async function render(root, ctx) {
  const { store } = ctx;
  const today = () => fromMs(ctx.now()).date;
  let date = ctx.params.get('date') || today();
  let snap = null, live0 = null;   // snap: ngày đang xem; live0: hôm nay (gợi ý khách vãng lai)
  let full = false, curAx = null, cnt = {}, scrolled = '';   // full: xem cả ngày (mặc định Hôm nay thu gọn giờ đã qua); cnt: số lượt đặt mỗi ngày
  let view = readView();   // 'grid' Bảng giờ | 'list' Danh sách khách sắp đến

  root.innerHTML = str(html`<div class="bb">
    <div class="bb-top"><h2 class="bb-sum" id="bb-sum"></h2><div class="bb-days" id="bb-days"></div>
      <div class="bb-acts"><button type="button" id="btn-walk" class="bb-walk"></button><button type="button" id="btn-new" class="primary">+ Ghi phiếu</button></div></div>
    <div class="day-note" id="day-note" hidden></div>
    <div class="bb-view"><span class="seg2" id="bb-view"><button type="button" data-view="grid" class="${view === 'grid' ? 'on' : ''}">Bảng giờ</button><button type="button" data-view="list" class="${view === 'list' ? 'on' : ''}">Danh sách</button></span></div>
    <div class="bb-card" ${view === 'list' ? 'hidden' : ''}><div class="bb-range" id="bb-range" hidden></div><div class="grid-scroll"><div class="tl" id="tl"></div></div>
      <div class="bb-legend">${LEGEND.map(([k, t]) => html`<span><i class="sw k-${k}"></i>${t}</span>`)}<span class="lg-today"><i class="sw sw-now"></i>Bây giờ</span></div></div>
    <div class="bb-list" id="bb-list" ${view === 'list' ? '' : 'hidden'}><p class="up-empty">Đang tải…</p></div>
    <p class="muted small" id="bb-help">${view === 'list' ? LIST_HELP : HELP}</p></div>`);

  const cust = (id) => snap.customers.find((c) => c.id === id) || (live0 && live0.customers.find((c) => c.id === id));
  const who = (v) => (v.customerId ? (cust(v.customerId) || {}).name : v.guestName) || 'Khách lẻ';
  const boxOf = (id) => snap.boxes.find((b) => b.id === id) || {};
  const liveOf = (sn) => sn.visits.filter((v) => v.status === 'dat' || v.status === 'ngoi');
  const cctx = () => ({ settings: live0.settings, boxes: live0.boxes, customers: live0.customers, visits: liveOf(live0), now: ctx.now(), ignoreVisitIds: [] });
  const chanOf = (v) => { const k = snap.bookings.find((x) => x.id === v.bookingId); return k && k.channel === 'link' ? 'đặt qua link' : 'nhân viên ghi'; };
  const noteOf = (v) => ((snap.bookings.find((x) => x.id === v.bookingId) || {}).note || '').trim();
  const findVisit = (id) => snap.visits.find((v) => v.id === id) || live0.visits.find((v) => v.id === id);
  // Khách từng không đến (đợt 2): lượt đặt có dấu đỏ tới khi nhân viên bấm Đã gọi xác nhận
  const flagOf = (v) => ({ n: v && v.status === 'dat' ? noShowsOf(v, [cust(v.customerId)].filter(Boolean)) : 0, called: calledLog(v) });
  const vangText = (n) => `Đã ${n} lần không đến, gọi xác nhận`;
  const calledText = (l) => { const t = fromMs(l.at); return `Đã gọi xác nhận lúc ${fmtMin(t.min)}${t.date !== today() ? ` ngày ${dm(t.date)}` : ''}`; };

  // Hàng nút ngày: ‹ Ngày trước · Hôm nay + 6 ngày sau (đặt trước tối đa 7 ngày) · Chọn ngày (cả ngày đã qua)
  function drawDays() {
    const t = today(), list = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(t, i));
    const past = date < t, later = date > list[6];   // ngày đã qua đứng ngay trước Hôm nay (theo thứ tự ngày)
    const box = $('#bb-days', root);
    box.innerHTML = str(html`<button type="button" class="day day-prev" id="bb-prev" title="Xem ngày trước">‹ Ngày trước</button>
      ${past ? html`<span class="day day-past on">${fmtDay(date)}</span>` : ''}
      ${list.map((d, i) => html`<button type="button" class="day day-n ${d === date ? 'on' : ''}" data-date="${d}"><b>${i === 0 ? 'Hôm nay' : `${dowOf(d)} ${dm(d)}`}</b><small>${cnt[d] ? `${cnt[d]} đặt` : '–'}</small></button>`)}
      <label class="day day-pick ${later ? 'on' : ''}">${later ? fmtDay(date) : 'Chọn ngày…'}<input type="date" id="bb-date" value="${date}" max="${list[6]}"></label>`);
    // Điện thoại: cuộn hàng nút cho thấy nút đang chọn (chỉ cuộn trong hàng, không cuộn trang)
    const on = box.querySelector('.on');
    if (on && box.scrollWidth > box.clientWidth) {
      const l = on.offsetLeft - box.offsetLeft, r = l + on.offsetWidth;
      if (l < box.scrollLeft) box.scrollLeft = l - 8; else if (r > box.scrollLeft + box.clientWidth) box.scrollLeft = r - box.clientWidth + 8;
    }
  }

  function drawGrid() {
    const s = snap.settings, isToday = date === today(), nowMin = fromMs(ctx.now()).min;
    const info = { name: who, chan: chanOf };
    const visits = isToday ? snap.visits : snap.visits.filter((v) => v.status !== 'ngoi');
    const barsOf = new Map(snap.boxes.map((b) => [b.id, bars(visits, b, date, ctx.now(), s, info)]));
    // Lượt nằm ngoài giờ của ngày (đợt 3): lượt đặt trước khi quán đổi giờ riêng, khách vào sau giờ đóng sớm → nới trục cho vẫn thấy.
    // Lượt đặt: cả thanh; khách ngồi / đã về: chỉ khi thanh bắt đầu hẳn ngoài giờ (ngồi quá giờ đóng vẫn cắt ở giờ đóng như cũ)
    const d0 = daySettings(s, date), w0 = dayWindow(d0), all = [...barsOf.values()].flat();
    const ds = fitDay(d0, all.filter((r) => ['book', 'late', 'gone'].includes(r.kind)).map((r) => [r.fromMin, r.toMin])
      .concat(all.filter((r) => ['sit', 'done'].includes(r.kind) && (r.fromMin >= w0.closeMin || r.toMin <= w0.openMin)).map((r) => [r.fromMin, r.fromMin + 15])));
    const ax0 = axis(ds), cut = isToday ? Math.floor(nowMin / 60) * 60 - 180 : null;   // Hôm nay: bỏ giờ cách đây hơn 3 tiếng
    const canCut = cut != null && cut > ax0.openMin && cut < ax0.closeMin - 60;
    const ax = canCut && !full ? axis(ds, cut) : ax0, span = ax.closeMin - ax.openMin;
    curAx = ax;
    const rg = $('#bb-range', root);
    rg.hidden = !canCut;
    if (canCut) rg.innerHTML = str(html`<span class="muted">Khung giờ:</span><span class="seg2"><button type="button" class="${full ? '' : 'on'}" data-full="0">Từ ${fmtMin(axis(ds, cut).openMin)}</button><button type="button" class="${full ? 'on' : ''}" data-full="1">Cả ngày ${fmtMin(ax0.openMin)}–${fmtMin(ax0.closeMin)}</button></span>`);
    $('#tl', root).style.setProperty('--hours', span / 60);
    const pct = (m) => ((Math.min(Math.max(m, ax.openMin), ax.closeMin) - ax.openMin) / span * 100).toFixed(3) + '%';
    const wid = (a, b) => ((Math.min(b, ax.closeMin) - Math.max(a, ax.openMin)) / span * 100).toFixed(3) + '%';
    const floors = [1, 2].map((f) => ({ f, rows: snap.boxes.filter((b) => (Number(b.floor) === 2 ? 2 : 1) === f) })).filter((x) => x.rows.length);
    const money = (b) => { const os = FEATURES.ban && snap.orderStats && snap.orderStats[b.visitId]; return (b.kind === 'sit' || b.kind === 'warn') && os && os.total ? `${b.sub} · ${fmtMoney(os.total)}` : b.sub; };
    // Thanh: chữ 2 dòng. Kèm nhãn bên cạnh (ẩn), hiện khi thanh hẹp quá không đủ chỗ (xem fitBars)
    const bar = (b) => { const sub = money(b), tip = [b.text, sub].filter(Boolean).join(' · '), f = flagOf(findVisit(b.visitId));
      return html`<button type="button" class="bar k-${b.kind}" data-visit="${b.visitId}" style="${`left:${pct(b.fromMin)};width:${wid(b.fromMin, b.toMin)}`}" title="${tip}">${b.text ? html`<b>${b.text}</b>` : ''}${sub ? html`<small>${sub}</small>` : ''}${f.n && !f.called ? html`<i class="vang-dot" title="${vangText(f.n)}"></i>` : ''}</button>${tip ? html`<button type="button" class="bar-side k-${b.kind}" data-visit="${b.visitId}" style="${`left:${pct(b.toMin)}`}" tabindex="-1" hidden>${b.text ? html`<b>${b.text}</b>` : ''}${sub ? html`<small>${sub}</small>` : ''}</button>` : ''}`; };
    $('#tl', root).innerHTML = str(html`
      <div class="tl-row tl-head"><div class="tl-name">Box</div><div class="tl-axis">${ax.ticks.map((m, i) => html`<span class="tick ${i % 2 ? 'odd' : ''} ${i === 0 ? 'first' : i === ax.ticks.length - 1 ? 'last' : ''}" style="${`left:${pct(m)}`}">${fmtMin(m)}</span>`)}</div></div>
      ${floors.map((x) => html`<div class="tl-floor"><span>Tầng ${x.f}</span></div>
        ${x.rows.map((b) => {
          const off = b.active === false;
          return html`<div class="tl-row"><div class="tl-name"><b>${b.name}</b><span class="tag ${b.window ? 'w' : ''}">${b.window ? 'Cửa sổ' : 'Thường'}</span></div>
            <div class="lane ${off ? 'off' : ''}" data-box="${b.id}" style="${`--h:${span / 60}`}">
              ${off ? html`<span class="lane-off">Tạm ngừng</span>` : ''}
              ${barsOf.get(b.id).filter((r) => r.toMin > ax.openMin && r.fromMin < ax.closeMin).map(bar)}
              ${isToday && nowMin >= ax.openMin && nowMin <= ax.closeMin ? html`<i class="now-line" style="${`left:${pct(nowMin)}`}"></i>` : ''}
            </div></div>`;
        })}`)}`);
    fitBars();
    // Điện thoại (bảng rộng hơn khung): mở ngày / đổi khung giờ thì cuộn tới giờ hiện tại một lần, không giật khi tự cập nhật
    const sc = $('.grid-scroll', root), key = `${date}|${full}`;
    if (scrolled !== key) {
      scrolled = key;
      if (isToday && sc.scrollWidth > sc.clientWidth) {
        const lane = $('.lane', root);
        const nameW = $('.tl-name', root).offsetWidth, view = sc.clientWidth - nameW;   // giờ hiện tại đứng giữa phần thấy được
        if (lane) sc.scrollLeft = Math.max(0, lane.offsetLeft + (nowMin - ax.openMin) / span * lane.offsetWidth - nameW - view * 0.5);
      } else sc.scrollLeft = 0;
    }
    stickText();
  }

  // Vuốt ngang (điện thoại): chữ trong thanh bám mép trái phần thấy được, không bị khuất cùng đầu thanh
  function stickText() {
    const sc = $('.grid-scroll', root), nm = $('.tl-name', root);
    if (!sc || !nm) return;
    const from = nm.getBoundingClientRect().right;   // mép phải cột tên box (đứng yên khi vuốt)
    root.querySelectorAll('.lane .bar').forEach((b) => {
      const shift = Math.max(0, Math.min(from - b.getBoundingClientRect().left + 4, b.offsetWidth - 44));   // phần thấy được ngắn: chữ vẫn bắt đầu ở mép, cắt "…"
      b.style.paddingLeft = shift > 0 ? `${8 + shift}px` : '';
    });
  }
  let stickRaf = 0;
  $('.grid-scroll', root).addEventListener('scroll', () => { cancelAnimationFrame(stickRaf); stickRaf = requestAnimationFrame(stickText); }, { passive: true });

  // Thanh hẹp (không đủ chỗ cho chữ) → ẩn chữ trong thanh, hiện nhãn ngay bên phải (sát mép phải thì sang bên trái)
  function fitBars() {
    root.querySelectorAll('.lane .bar[data-visit]').forEach((b) => {
      const side = b.nextElementSibling && b.nextElementSibling.classList.contains('bar-side') ? b.nextElementSibling : null;
      const narrow = b.offsetWidth < 104 && !!side;
      b.classList.toggle('narrow', narrow);
      if (!side) return;
      side.hidden = !narrow;
      if (!narrow) return;
      // Chỗ trống bên phải / bên trái tới thanh kế bên (thanh nét đứt "còn giờ miễn phí" thì được đè lên); thiếu chỗ thì cắt chữ, chật quá thì ẩn
      side.style.maxWidth = '';
      const a = b.offsetLeft, end = a + b.offsetWidth, others = [...b.parentElement.querySelectorAll('.bar')].filter((x) => x !== b && !x.classList.contains('k-left'));
      const rightTo = Math.min(b.parentElement.clientWidth, ...others.filter((x) => x.offsetLeft >= end - 1).map((x) => x.offsetLeft));
      const leftFrom = Math.max(0, ...others.filter((x) => x.offsetLeft + x.offsetWidth <= a + 1).map((x) => x.offsetLeft + x.offsetWidth));
      const w = side.offsetWidth, rRoom = rightTo - end - 10, lRoom = a - leftFrom - 10;
      if (w <= rRoom || (rRoom >= 64 && rRoom >= lRoom)) { side.style.left = `${end}px`; if (w > rRoom) side.style.maxWidth = `${rRoom}px`; }
      else if (lRoom >= 64) { const ww = Math.min(w, lRoom); side.style.maxWidth = `${ww}px`; side.style.left = `${a - ww - 12}px`; }
      else side.hidden = true;
    });
  }

  // Danh sách khách sắp đến: lượt đã đặt, khách chưa đến của ngày đang xem; theo giờ hẹn rồi thứ tự box
  function waiting() {
    const pos = (id) => snap.boxes.findIndex((b) => b.id === id);
    return snap.visits.filter((v) => v.date === date && v.status === 'dat').sort((a, b) => a.startMin - b.startMin || pos(a.boxId) - pos(b.boxId));
  }

  // Hôm nay: in đậm lượt trong 1 giờ tới, ghi "trễ N phút" khi đã quá giờ hẹn, có nút Khách vào / Không đến. Ngày khác: chỉ xem và gọi.
  function drawList() {
    const list = waiting(), isToday = date === today(), now = ctx.now();
    $('#bb-list', root).innerHTML = str(list.length ? html`${list.map((v) => {
      const c = cust(v.customerId), start = atMs(v.date, v.startMin), f = flagOf(v);
      const late = isToday && now > start, soon = isToday && start >= now && start - now <= 60 * 60000;
      return html`<div class="up-row ${soon ? 'soon' : ''} ${late ? 'late' : ''}" data-visit="${v.id}">
        <div class="up-time"><b>${fmtMin(v.startMin)}</b>${late ? html`<small>trễ ${Math.max(1, Math.floor((now - start) / 60000))} phút</small>` : ''}</div>
        <div class="up-main"><div class="up-who"><b>${who(v)}</b>${c && c.phone ? html` · <a href="tel:${c.phone}">${fmtPhone(c.phone)}</a>` : ''}</div>
          <div class="up-meta">${boxOf(v.boxId).name} · ${v.people} người · ${chanOf(v)}</div>
          ${f.n ? html`<div class="up-vang ${f.called ? 'ok' : ''}">${f.called ? calledText(f.called) : vangText(f.n)}</div>` : ''}
          ${noteOf(v) ? html`<p class="bk-note">${noteOf(v)}</p>` : ''}</div>
        ${isToday ? html`<div class="up-acts"><button type="button" class="primary" data-up-in="${v.id}">Khách vào</button><button type="button" data-up-noshow="${v.id}">Không đến</button></div>` : ''}
      </div>`;
    })}` : html`<p class="up-empty">Không có lượt đặt nào đang chờ khách đến.</p>`);
  }

  // Vẽ Bảng giờ hoặc Danh sách (phần kia ẩn; Bảng giờ chỉ vẽ khi đang hiện để đo đúng chiều rộng)
  function drawView() {
    const isList = view === 'list';
    // Chưa tải xong lần đầu: chỉ đổi nút sáng, phần còn lại vẽ khi số liệu về (draw gọi lại drawView)
    root.querySelectorAll('#bb-view [data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
    if (!snap) return;
    $('.bb-card', root).hidden = isList;
    $('#bb-list', root).hidden = !isList;
    $('#bb-view [data-view="list"]', root).textContent = `Danh sách (${waiting().length})`;
    $('#bb-help', root).textContent = isList ? LIST_HELP : date < today() ? PAST_HELP : HELP;
    if (isList) drawList(); else drawGrid();
  }

  function drawTop() {
    const act = live0.boxes.filter((b) => b.active !== false);
    const busy = act.filter((b) => live0.visits.some((v) => v.boxId === b.id && v.status === 'ngoi')).length;
    const t = today(), n = (st) => snap.visits.filter((v) => v.date === date && v.status === st).length;
    $('#bb-sum', root).textContent = date === t
      ? `${busy} box có khách · ${act.length - busy} trống`
      : date < t ? `${fmtDay(date)}: ${n('ve')} lượt đã về · ${n('vang')} không đến`
        : `${fmtDay(date)}: ${n('dat')} lượt đặt`;
    root.querySelectorAll('.bb-legend .lg-today').forEach((e) => { e.hidden = date !== t; });
    // Ngày nghỉ / giờ riêng (đợt 3): dòng báo trên bảng, cả Bảng giờ lẫn Danh sách
    const dn = dayNote(snap.settings, date), dnEl = $('#day-note', root);
    dnEl.hidden = !dn; dnEl.classList.toggle('nghi', !!(dn && dn.closed));
    dnEl.innerHTML = dn ? str(html`<b>${dn.title}</b>${dn.note ? html`<span>${dn.note}</span>` : ''}`) : '';
    const sg = suggestWalkIn(cctx()), btn = $('#btn-walk', root);
    btn.disabled = !sg;
    btn.dataset.box = sg ? sg.boxId : '';
    // Điện thoại: ẩn "(Box …)" cho nút gọn một dòng (bấm vào vẫn chọn sẵn box đó)
    btn.innerHTML = sg ? str(html`+ Khách vào<span class="bw-box"> (${(live0.boxes.find((b) => b.id === sg.boxId) || {}).name})</span>`) : 'Hết box trống';
  }

  async function draw() {
    const t = today();
    live0 = await store.snapshot(t);
    snap = date === t ? live0 : await store.snapshot(date);
    cnt = {};
    try { (await store.visitsRange(t, addDays(t, 6))).forEach((v) => { if (v.status === 'dat') cnt[v.date] = (cnt[v.date] || 0) + 1; }); } catch { /* không có số đếm vẫn vẽ bảng */ }
    drawDays(); drawTop(); drawView();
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

  // Nút chọn box khi Đổi box: ghi tầng / cửa sổ (số box không theo tầng)
  const boxTag = (x) => `${x.name} · Tầng ${x.floor || 1}${x.window ? ' · cửa sổ' : ''}`;

  function sheetBooked(v) {
    const b = boxOf(v.boxId), c = cust(v.customerId), s = snap.settings, f = flagOf(v);
    const sh = openSheet(`${b.name} — ${who(v)} đặt ${fmtMin(v.startMin)}`, html`
      <span class="st-badge st-dat">Đã đặt</span>
      <div class="card book"><b>${who(v)}</b>${c && c.phone ? html` · <a href="tel:${c.phone}">${fmtPhone(c.phone)}</a>` : ''}<br>
        <span class="muted small">${fmtDay(v.date)} · giữ box ${fmtMin(v.startMin)}–${fmtMin(v.startMin + v.durMin)} · ${v.people} người · ${chanOf(v)}</span>
        ${noteOf(v) ? html`<p class="bk-note">${noteOf(v)}</p>` : ''}</div>
      ${f.n ? (f.called ? html`<p class="vang-mark ok">${calledText(f.called)}</p>`
        : html`<div class="vang-mark"><span>${vangText(f.n)}</span><button type="button" data-act="called">Đã gọi xác nhận</button></div>`) : ''}
      <div id="step" class="actions">
        ${v.date === today() ? html`<button class="primary" data-act="in">Khách vào</button><button data-act="noshow">Không đến</button>` : ''}
        <button data-act="move">Đổi box</button>${v.bookingId ? html`<button data-act="edit">Sửa phiếu</button>` : ''}
        ${c && c.phone ? html`<a class="btn" href="tel:${c.phone}">Gọi khách</a>` : ''}</div>
      ${logHtml(v)}`);
    const el = sh.el, step = $('#step', el);
    on(el, 'click', '[data-act="in"]', async () => { sh.close(); await act(() => store.checkIn(v.id), `${b.name}: khách đã vào`); });
    on(el, 'click', '[data-act="noshow"]', async () => { sh.close(); await act(() => store.noShow(v.id), `${b.name}: đã nhả box`); });
    on(el, 'click', '[data-act="called"]', async () => { sh.close(); await act(() => store.visitCalled(v.id), `${b.name}: đã ghi gọi xác nhận`); });
    on(el, 'click', '[data-act="edit"]', async () => { sh.close(); if (await openBooking(ctx, { bookingId: v.bookingId })) await draw(); });
    on(el, 'click', '[data-act="move"]', () => {
      const lv = snap.visits.filter((x) => x.status === 'dat' || x.status === 'ngoi'), r = holdRange(v, ctx.now(), s);
      const free = snap.boxes.filter((x) => x.active !== false && x.id !== v.boxId && !clashes(x.id, r, lv, ctx.now(), s, [v.id]).length);
      step.innerHTML = str(free.length ? html`<p class="small muted">Chọn box trống giờ này:</p><div class="actions">${free.map((x) => html`<button data-move="${x.id}">${boxTag(x)}</button>`)}</div>`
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
      const alts = checkCheckIn(b.id, cctx(), v.id).alternatives, now = ctx.now(), lv = liveOf(live0);
      const free = live0.boxes.filter((x) => x.active !== false && x.id !== b.id && !lv.some((y) => y.boxId === x.id && y.status === 'ngoi'));
      // Box không có ★ mà còn trống: vướng lượt đặt sắp tới (hoặc đang giữ) → ghi giờ đặt; máy sẽ tự chuyển lượt đó sang box khác
      const bookedAt = (id) => {
        if (alts.includes(id)) return null;
        const n = lv.filter((y) => y.boxId === id && y.status === 'dat' && holdRange(y, now, s)[1] > now).sort((a, c) => a.startMin - c.startMin)[0];
        return n ? n.startMin : null;
      };
      const marks = free.map((x) => ({ x, at: bookedAt(x.id) }));
      step.innerHTML = str(free.length ? html`<p class="small muted">Chọn box mới (★ = trống đủ ${s.freeMin / 60} giờ):</p>
        <div class="actions">${marks.map(({ x, at }) => html`<button data-move="${x.id}">${boxTag(x)}${alts.includes(x.id) ? ' ★' : ''}${at != null ? ` · có đặt ${fmtMin(at)}` : ''}</button>`)}</div>
        ${marks.some((m) => m.at != null) ? html`<p class="small muted">Box ghi "có đặt": máy sẽ tự chuyển lượt đặt đó sang box trống khác từ ${s.moveBeforeMin ?? 15} phút trước giờ hẹn.</p>` : ''}`
        : html`<p class="warntext">Không còn box trống.</p>`);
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

  // Danh sách: Không đến hỏi lại bằng khung (bảng tự cập nhật 30 giây dừng khi có khung, không xoá mất câu hỏi)
  function askNoShow(v) {
    const b = boxOf(v.boxId);
    const sh = openSheet(`${b.name} — ${who(v)} đặt ${fmtMin(v.startMin)}`, html`<p>Nhả box, ghi là khách không đến?</p>
      <div class="actions"><button class="primary" data-act="noshow-ok">Không đến</button><button data-act="close">Thôi</button></div>`);
    on(sh.el, 'click', '[data-act="noshow-ok"]', async () => { sh.close(); await act(() => store.noShow(v.id), `${b.name}: đã nhả box`); });
  }

  // Bấm chỗ trống: phút theo vị trí bấm
  async function laneClick(e, laneEl) {
    if (e.target.closest('.bar, .bar-side')) return;
    const b = boxOf(laneEl.dataset.box);
    if (b.active === false) return toast(`${b.name} đang tạm ngừng`, 'err');
    const ax = curAx || axis(daySettings(snap.settings, date)), r = laneEl.getBoundingClientRect();
    const m = Math.round(ax.openMin + (e.clientX - r.left) / r.width * (ax.closeMin - ax.openMin));
    const t = today(), nowMin = fromMs(ctx.now()).min;
    if (date < t) return toast('Ngày này đã qua', 'err');
    if (date === t && m < nowMin - 30) return toast('Giờ này đã qua', 'err');
    if (date === t && m <= nowMin + 15) return sheetWalk(b.id);
    // Trục có thể đã nới cho lượt ngoài giờ (đợt 3): bấm ngoài giờ mở thật của ngày thì báo, không mở phiếu với giờ sai
    const w = dayWindow(daySettings(snap.settings, date));
    if (m < w.openMin || m > w.closeMin) return toast('Ngoài giờ mở ngày này', 'err');
    const startMin = Math.min(Math.floor(m / 15) * 15, w.closeMin - 60);
    if (await openBooking(ctx, { date, startMin, boxIds: [b.id] })) await draw();
  }

  on(root, 'click', '[data-date]', async (e, b) => { date = b.dataset.date; await draw(); });
  on(root, 'click', '#bb-prev', async () => { const t = today(); date = addDays(date < t ? date : t, -1); await draw(); });
  on(root, 'change', '#bb-date', async (e, i) => { if (i.value) { date = i.value; await draw(); } });
  on(root, 'click', '.day-pick', (e, l) => { const i = $('#bb-date', l); if (e.target === i) return; try { i.showPicker(); } catch { i.focus(); } });
  on(root, 'click', '#btn-walk', (e, b) => { if (b.dataset.box) sheetWalk(b.dataset.box); });
  on(root, 'click', '#btn-new', async () => { if (await openBooking(ctx, { date: date < today() ? today() : date })) await draw(); });
  on(root, 'click', '.bar[data-visit], .bar-side[data-visit]', (e, b) => openVisit(b.dataset.visit));
  on(root, 'click', '[data-full]', (e, b) => { full = b.dataset.full === '1'; drawGrid(); });
  on(root, 'click', '[data-view]', (e, b) => { const v = b.dataset.view === 'list' ? 'list' : 'grid'; if (v === view) return; view = v; saveView(v); drawView(); });
  on(root, 'click', '.up-row', (e, r) => { if (!e.target.closest('a, button')) openVisit(r.dataset.visit); });
  // Khoá nút ngay khi bấm (máy chủ chậm thì bấm đúp không gửi 2 lần); vẽ lại sau đó tạo nút mới
  on(root, 'click', '[data-up-in]', async (e, b) => { const v = findVisit(b.dataset.upIn); if (!v) return; b.disabled = true; await act(() => store.checkIn(v.id), `${boxOf(v.boxId).name}: khách đã vào`); });
  on(root, 'click', '[data-up-noshow]', (e, b) => { const v = findVisit(b.dataset.upNoshow); if (v) askNoShow(v); });
  on(root, 'click', '.lane', laneClick);

  await draw();
  const want = ctx.params.get('box'), wantVisit = ctx.params.get('visit');
  if (want && live0.boxes.some((b) => b.id === want)) {
    history.replaceState(null, '', '#/bang');
    const wv = wantVisit && findVisit(wantVisit);   // nhắc gọi xác nhận: mở đúng lượt đặt (box có thể đang có khách ngồi)
    if (wv && wv.status === 'dat') sheetBooked(wv); else openBox(want);
  }
  const timer = setInterval(() => { if (!document.querySelector('.sheet-bg')) draw(); }, 30000);
  const onResize = () => { fitBars(); stickText(); };
  window.addEventListener('resize', onResize);
  return () => { clearInterval(timer); window.removeEventListener('resize', onResize); };
}
