// Cài đặt (chỉ Chủ): khách tự đặt qua link, giờ mở cửa + quy định, ngày nghỉ / giờ riêng, danh sách box (tầng / cửa sổ), nhân viên
import { html, str, $, $$, on, toast, showError, openSheet } from '../ui.js';
import { fmtDay, fmtMin, fromMs, addDays } from '../time.js';
import { fmtPhone } from '../board.js';
import { mountSales, pinSection, bindPin } from './cai_dat_ban.js';
import { FEATURES } from '../features.js';

const HOURS = [60, 90, 120, 150, 180, 210, 240, 300, 360];
const hLabel = (m) => (m % 60 ? `${Math.floor(m / 60)} giờ ${m % 60}` : `${m / 60} giờ`);

export default async function render(root, ctx) {
  const { store } = ctx;
  // Quản lý: chỉ đổi PIN của mình
  if (ctx.me.role !== 'chu') {
    root.innerHTML = str(html`<h1>Cài đặt</h1>${pinSection()}`);
    bindPin(root, ctx);
    return;
  }
  const s = await store.getSettings();
  const boxes = await store.listBoxes({ all: true });
  const staff = await store.listStaff();
  const sel = (name, list, val, fmt) => html`<select name="${name}">${list.map((m) => html`<option value="${m}" ${m === val ? 'selected' : ''}>${fmt(m)}</option>`)}</select>`;

  root.innerHTML = str(html`
    <h1>Cài đặt</h1>
    <section class="card" id="sec-online"><h2>Khách tự đặt qua link</h2>
      <label class="switch-row"><input type="checkbox" id="set-online" ${s.onlineOn !== false ? 'checked' : ''}>
        <span><b>Cho khách tự đặt box qua link</b><br><span class="muted small">Tắt thì trang đặt báo "Hiện quán nhận đặt qua hotline".</span></span></label>
      <label>Link trang đặt box (gắn vào TikTok)<div class="link-row"><input id="dat-link" readonly value="${location.origin + location.pathname + '#/dat'}"><button type="button" data-act="copy-link">Chép link</button></div></label>
      <div class="row">
        <label>Hotline của quán (hiện trên trang đặt box)<input id="set-phone" inputmode="tel" value="${s.shopPhone || ''}" placeholder="09xx xxx xxx"></label>
      </div>
      <button type="button" class="primary" data-act="save-online">Lưu</button>
    </section>
    <section class="card"><h2>Giờ mở cửa và quy định</h2>
      <form id="f-set">
        <div class="row">
          <label>Giờ mở cửa<input id="f-open" name="open" type="time" step="1800" value="${s.open}"></label>
          <label>Giờ đóng cửa<input id="f-close" name="close" type="time" step="1800" value="${s.close}"></label>
        </div>
        <div class="row">
          <label>Giữ box khi đặt trước (mặc định)${sel('holdMin', HOURS, s.holdMin, hLabel)}</label>
          <label>Miễn phí${sel('freeMin', HOURS, s.freeMin, hLabel)}</label>
        </div>
        <div class="row">
          <label>Cho phép quá giờ (phút)${sel('graceMin', [0, 5, 10, 15, 20, 30], s.graceMin, String)}</label>
          <label>Giữ box khi khách đến muộn (phút)${sel('lateMin', [10, 15, 20, 30], s.lateMin, String)}</label>
          <label>Tối đa người / box${sel('perBox', [1, 2, 3, 4, 5, 6], s.perBox, String)}</label>
        </div>
        <p class="muted small">Ví dụ với cài đặt hiện tại: ngồi đến ${hLabel(s.freeMin)} ${s.graceMin} phút không tính thêm; quá thì tính tròn lên từng giờ kể từ mốc ${hLabel(s.freeMin)}.</p>
        <button class="primary" type="submit">Lưu giờ và quy định</button>
      </form>
    </section>
    <section class="card" id="sec-nghi"><h2>Ngày nghỉ, giờ riêng</h2>
      <div id="nghi-list"></div>
      <p class="muted small">Khách tự đặt không chọn được ngày nghỉ; ngày giờ riêng chỉ chọn được giờ trong khoảng mở. Nhân viên vẫn ghi phiếu được. Lượt đã đặt không bị huỷ hay đổi.</p>
      <button type="button" data-act="nghi-add">+ Thêm ngày</button>
    </section>

    <section class="card"><h2>Box</h2>
      <div id="boxes">${boxes.map((b, i) => html`
        <div class="box-row" data-id="${b.id}">
          <input name="name" value="${b.name}" aria-label="Tên box">
          <button type="button" data-act="floor" aria-label="Đổi tầng">Tầng ${Number(b.floor) === 2 ? 2 : 1}</button>
          <button type="button" data-act="window" class="${b.window ? 'is-win' : ''}" aria-label="Đổi cửa sổ / thường">${b.window ? 'Cửa sổ' : 'Thường'}</button>
          <label class="act-label"><input type="checkbox" name="active" ${b.active ? 'checked' : ''}> Đang dùng</label>
          <button type="button" data-act="up" ${i === 0 ? 'disabled' : ''} aria-label="Lên">↑</button>
          <button type="button" data-act="down" ${i === boxes.length - 1 ? 'disabled' : ''} aria-label="Xuống">↓</button>
          <button type="button" data-act="save-box">Lưu</button>
        </div>`)}</div>
      <p class="muted small">Bấm Tầng / Cửa sổ để đổi (lưu ngay). Khách tự đặt chọn theo tầng + loại này. Box tạm ngừng không nhận khách đặt; lượt cũ vẫn còn.</p>
      <button type="button" data-act="add-box">+ Thêm box</button>
    </section>

    <section class="card"><h2>Nhân viên</h2>
      <div id="staff">${staff.map((u) => html`
        <div class="staff-row" data-id="${u.id}">
          <input name="name" value="${u.name}" aria-label="Tên">
          <input name="email" type="email" value="${u.email}" aria-label="Email" placeholder="Email đăng nhập">
          <select name="role" aria-label="Vai trò"><option value="nv" ${u.role === 'nv' ? 'selected' : ''}>Nhân viên</option><option value="ql" ${u.role === 'ql' ? 'selected' : ''}>Quản lý</option><option value="chu" ${u.role === 'chu' ? 'selected' : ''}>Chủ</option></select>
          <button type="button" data-act="save-staff">Lưu</button>
        </div>`)}</div>
      <button type="button" data-act="add-staff">+ Thêm nhân viên</button>
      <p class="muted small">Khi có máy chủ thật: tài khoản đăng nhập tạo trong trang quản trị Supabase (Authentication › Users), rồi ghi đúng email ở đây để gán vai trò.</p>
    </section>
    <div id="sales"></div>`);
  if (FEATURES.ban) await mountSales($('#sales', root), ctx);

  // ===== Ngày nghỉ, giờ riêng (đợt 3): chỉ hiện ngày từ hôm nay; ngày đã qua vẫn giữ trong kho cho báo cáo =====
  let special = s.specialDays || [];
  const todayIso = () => fromMs(ctx.now()).date;
  const keep = (days) => { const t = todayIso(); special = [...special.filter((d) => d.date < t), ...(days || [])]; };
  function drawNghi() {
    const t = todayIso(), list = special.filter((d) => d.date >= t);
    $('#nghi-list', root).innerHTML = str(list.length ? html`${list.map((d) => html`
      <div class="nghi-row" data-date="${d.date}">
        <div class="nghi-info"><b>${fmtDay(d.date)}</b><span class="${d.closed ? 'nghi-off' : 'nghi-gio'}">${d.closed ? 'Nghỉ cả ngày' : `Mở ${d.open} – ${d.close}`}</span>${d.note ? html`<span class="muted small nghi-note">${d.note}</span>` : ''}</div>
        <span class="nghi-acts"><button type="button" data-act="nghi-edit">Sửa</button><button type="button" data-act="nghi-del">Xoá</button></span>
      </div>`)}` : html`<p class="muted small">Chưa có ngày nào: mọi ngày theo giờ mở cửa ở trên.</p>`);
  }
  // Lượt đặt nằm ngoài giờ mới: chỉ liệt kê để gọi khách (web không tự huỷ / đổi).
  // Chữ báo đã lưu / đã bỏ nằm ngay đầu khung, không bật dòng báo nổi (trên điện thoại dòng báo đè lên cuối khung)
  // Gộp theo phiếu (22/12): cùng giờ hẹn + cùng số điện thoại = một phiếu → phiếu 2–3 box một dòng ghi các box, đếm theo phiếu
  function showAffected(list, done) {
    const groups = [];
    for (const a of list) {
      const g = a.phone ? groups.find((x) => x.phone === a.phone && x.startMin === a.startMin) : null;
      if (g) g.boxes.push(a.box || ''); else groups.push({ ...a, boxes: [a.box || ''] });
    }
    const { el } = openSheet(`Ngày này đang có ${groups.length} lượt đặt`, html`
      <p>${done}</p>
      <ul class="nghi-anh-list">${groups.map((a) => html`<li><b>${fmtMin(a.startMin)}</b> · ${a.boxes.filter(Boolean).join(', ')} · ${a.name || 'Khách'}${a.phone ? html` · <a href="tel:${a.phone}">${fmtPhone(a.phone)}</a>` : ''}</li>`)}</ul>
      <p class="muted">Web không tự huỷ hay đổi lượt nào, gọi báo khách giúp quán.</p>`);
    el.id = 'nghi-anh';
  }
  function sheetNghi(d) {
    const edit = !!d, cur = d || { date: '', closed: true, open: null, close: null, note: '' };
    const { el, close } = openSheet(edit ? `Sửa ${fmtDay(cur.date)}` : 'Thêm ngày nghỉ / giờ riêng', html`
      <form id="f-nghi" novalidate>
        <label>Ngày<input name="date" type="date" min="${todayIso()}" value="${cur.date}" ${edit ? 'disabled' : ''}></label>
        <label class="nghi-opt"><input type="radio" name="kind" value="nghi" ${cur.closed ? 'checked' : ''}><span>Nghỉ cả ngày</span></label>
        <div class="nghi-opt nghi-time"><label class="nghi-opt"><input type="radio" name="kind" value="gio" ${cur.closed ? '' : 'checked'}><span>Mở từ</span></label>
          <input name="open" type="time" step="1800" value="${cur.open || s.open}" aria-label="Giờ mở cửa"><span>đến</span><input name="close" type="time" step="1800" value="${cur.close || s.close}" aria-label="Giờ đóng cửa"></div>
        <label>Ghi chú cho khách (không bắt buộc)<input name="note" maxlength="100" value="${cur.note || ''}" placeholder="Ví dụ: Nghỉ Tết"></label>
        <p class="err" id="nghi-err"></p>
        <button class="primary" type="submit">Lưu</button>
      </form>`);
    const f = $('#f-nghi', el), fe = (n) => f.elements.namedItem(n);
    const dim = () => $('.nghi-time', f).classList.toggle('off', fe('kind').value !== 'gio');
    dim();
    f.addEventListener('change', dim);
    // Bấm vào ô giờ là chọn luôn "Mở từ … đến …"
    f.addEventListener('focusin', (e) => { if (e.target.type === 'time') { f.querySelector('input[value="gio"]').checked = true; dim(); } });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const closed = fe('kind').value !== 'gio', btn = f.querySelector('[type=submit]');
      const p = { date: fe('date').value, closed, open: closed ? null : fe('open').value, close: closed ? null : fe('close').value, note: fe('note').value };
      btn.disabled = true; $('#nghi-err', f).textContent = '';
      try {
        const r = await store.saveSpecialDay(p);
        close(); keep(r.days); drawNghi();
        if (r.affected && r.affected.length) showAffected(r.affected, html`Đã lưu <b>${fmtDay(p.date)}</b>.`);
        else toast(`Đã lưu ${fmtDay(p.date)}`);
      } catch (err) { $('#nghi-err', f).textContent = (err && err.message) || 'Có lỗi, thử lại'; btn.disabled = false; }
    });
  }
  drawNghi();
  on(root, 'click', '[data-act="nghi-add"]', () => sheetNghi(null));
  on(root, 'click', '[data-act="nghi-edit"]', (e, b) => sheetNghi(special.find((d) => d.date === b.closest('.nghi-row').dataset.date)));
  on(root, 'click', '[data-act="nghi-del"]', async (e, b) => {
    const date = b.closest('.nghi-row').dataset.date;
    if (!confirm(`Bỏ ngày riêng ${fmtDay(date)}? Ngày này sẽ theo giờ mở cửa chung.`)) return;
    b.disabled = true;
    try {
      const r = await store.deleteSpecialDay(date);
      keep(r.days); drawNghi();
      if (r.affected && r.affected.length) showAffected(r.affected, html`Đã bỏ ngày riêng <b>${fmtDay(date)}</b>, ngày này theo giờ mở cửa chung.`);
      else toast(`Đã xoá ${fmtDay(date)}`);
    } catch (err) { b.disabled = false; showError(err); }
  });

  $('#f-set', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await store.saveSettings({ open: f.open.value, close: f.close.value, holdMin: f.holdMin.value, freeMin: f.freeMin.value, graceMin: f.graceMin.value, lateMin: f.lateMin.value, perBox: f.perBox.value });
      toast('Đã lưu'); ctx.refresh();
    } catch (err) { showError(err); }
  });

  // Hotline: trống (trang khách dùng số mặc định) hoặc số điện thoại 8–11 chữ số. Link TikTok cũ: trang khách mới (18/12) không dùng,
  // bỏ ô nhập nhưng giữ nguyên giá trị đang lưu. Gõ dạng +84 thì đổi về 0… (nút gọi trên trang khách bỏ dấu + → gọi sai số).
  const localHotline = (p) => (/^\+?\s*84/.test(p) && p.replace(/\D/g, '').length >= 11 ? p.replace(/^\+?\s*84[\s.-]*0?/, '0') : p);
  const okHotline = (p) => { const n = p.replace(/\D/g, '').length; return !p || (/^[\d\s.()-]+$/.test(p) && n >= 8 && n <= 11); };
  on(root, 'click', '[data-act="save-online"]', async () => {
    const phone = localHotline($('#set-phone', root).value.trim());
    if (!okHotline(phone)) return toast('Hotline chưa đúng: nhập số điện thoại (8–11 chữ số)', 'err');
    try {
      await store.saveSettings({ onlineOn: $('#set-online', root).checked, shopPhone: phone, tiktokUrl: s.tiktokUrl || '' });
      $('#set-phone', root).value = phone;
      toast('Đã lưu');
    } catch (err) { showError(err); }
  });
  on(root, 'click', '[data-act="copy-link"]', async () => {
    const i = $('#dat-link', root);
    try { await navigator.clipboard.writeText(i.value); toast('Đã chép link'); }
    catch { i.select(); toast('Chọn link rồi chép (giữ ngón tay → Sao chép)'); }
  });
  // Tạm ngừng box còn lượt đặt trong 7 ngày tới (22/12): hỏi lại, liệt kê lượt. true = vẫn tạm ngừng; Thôi / đóng khung = false.
  // Không tải được lượt thì cho tạm ngừng luôn (như trước) — máy chủ vẫn tự chuyển lượt khỏi box tạm ngừng.
  async function confirmPause(boxId, boxName) {
    const t = todayIso();
    let vs;
    try { vs = (await store.visitsRange(t, addDays(t, 6))).filter((v) => v.boxId === boxId && v.status === 'dat'); } catch { return true; }
    if (!vs.length) return true;
    const names = {};
    await Promise.all([...new Set(vs.map((v) => v.date))].map(async (d) => {
      try { (await store.snapshot(d)).customers.forEach((c) => { names[c.id] = c.name; }); } catch { /* thiếu tên vẫn hỏi */ }
    }));
    vs.sort((a, b) => (a.date === b.date ? a.startMin - b.startMin : a.date < b.date ? -1 : 1));
    return new Promise((resolve) => {
      let done = false;
      const sh = openSheet(`${boxName} còn ${vs.length} lượt đặt`, html`
        <p>Trong 7 ngày tới ${boxName} còn ${vs.length} lượt đặt:</p>
        <ul class="nghi-anh-list">${vs.map((v) => html`<li><b>${fmtDay(v.date)} · ${fmtMin(v.startMin)}</b> · ${names[v.customerId] || v.guestName || 'Khách'}</li>`)}</ul>
        <p class="muted">Tạm ngừng thì gần tới giờ hẹn, web tự chuyển các lượt này sang box trống khác; hết box trống thì Bảng box nhắc nhân viên.</p>
        <div class="actions"><button type="button" class="danger" data-act="pause-yes">Vẫn tạm ngừng</button><button type="button" data-act="pause-no">Thôi</button></div>`);
      sh.el.id = 'box-pause';
      const fin = (x) => { if (done) return; done = true; mo.disconnect(); sh.close(); resolve(x); };
      // Đóng bằng ✕ / bấm ra ngoài / Esc = Thôi
      const mo = new MutationObserver(() => { if (!sh.el.isConnected) fin(false); });
      mo.observe(document.body, { childList: true });
      sh.el.addEventListener('click', (e) => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'pause-yes') fin(true); else if (a === 'pause-no') fin(false); });
    });
  }

  // Khoá mọi nút của dòng box trong lúc hỏi / lưu: mạng chậm mà bấm 2 lần hoặc bấm nút khác của dòng thì không mở 2 khung hỏi
  const lockRow = (r, v) => $$('button', r).forEach((x) => { x.disabled = v; });
  // Đổi tầng / cửa sổ: lưu ngay
  on(root, 'click', '[data-act="floor"], [data-act="window"]', async (e, btn) => {
    const r = btn.closest('.box-row'), b = boxes.find((y) => y.id === r.dataset.id), chk = $('[name=active]', r);
    lockRow(r, true);
    try {
      // Ô Đang dùng vừa bỏ tích (chưa lưu) mà box còn lượt đặt: hỏi lại trước; Thôi thì bật lại ô, chỉ đổi tầng / cửa sổ
      if (!chk.checked && b.active !== false && !(await confirmPause(b.id, $('[name=name]', r).value))) chk.checked = true;
      Object.assign(b, { name: $('[name=name]', r).value, active: chk.checked });   // theo đúng dòng đang thấy (đừng bật lại box đã tạm ngừng)
      const next = btn.dataset.act === 'floor' ? { floor: Number(b.floor) === 2 ? 1 : 2 } : { window: !b.window };
      await store.saveBox({ id: b.id, name: b.name, active: b.active, sort: b.sort, floor: b.floor, window: b.window, ...next });
      Object.assign(b, next);
      $('[data-act="floor"]', r).textContent = `Tầng ${Number(b.floor) === 2 ? 2 : 1}`;
      const w = $('[data-act="window"]', r); w.textContent = b.window ? 'Cửa sổ' : 'Thường'; w.classList.toggle('is-win', !!b.window);
      toast(`Đã lưu ${b.name}: Tầng ${b.floor} · ${b.window ? 'cửa sổ' : 'thường'}`);
    } catch (err) { showError(err); } finally { lockRow(r, false); }
  });
  const rowBox = (el) => { const r = el.closest('.box-row'); return { r, id: r.dataset.id, name: $('[name=name]', r).value, active: $('[name=active]', r).checked }; };
  on(root, 'click', '[data-act="save-box"]', async (e, b) => {
    const x = rowBox(b);
    const cur = boxes.find((y) => y.id === x.id);
    lockRow(x.r, true);
    try {
      if (!x.active && cur.active !== false && !(await confirmPause(x.id, x.name))) { $('[name=active]', x.r).checked = true; return; }
      await store.saveBox({ id: x.id, name: x.name, active: x.active, sort: cur.sort, floor: cur.floor, window: cur.window }); Object.assign(cur, { name: x.name, active: x.active }); toast('Đã lưu');
    } catch (err) { showError(err); } finally { lockRow(x.r, false); }
  });
  on(root, 'click', '[data-act="up"], [data-act="down"]', async (e, b) => {
    const x = rowBox(b);
    const i = boxes.findIndex((y) => y.id === x.id), j = i + (b.dataset.act === 'up' ? -1 : 1);
    const a = boxes[i], c = boxes[j];
    if (!c) return;
    try {
      await store.saveBox({ ...a, sort: c.sort });
      await store.saveBox({ ...c, sort: a.sort });
      ctx.refresh();
    } catch (err) { showError(err); }
  });
  on(root, 'click', '[data-act="add-box"]', async () => {
    try { await store.saveBox({ name: 'Box ' + (boxes.length + 1), active: true }); toast('Đã thêm box'); ctx.refresh(); } catch (err) { showError(err); }
  });
  // Khoá nút lúc lưu (bấm 2 lần liền không gửi 2 lần); dòng mới lưu xong nhận mã → lần Lưu sau là sửa, không thêm người nữa
  on(root, 'click', '[data-act="save-staff"]', async (e, b) => {
    const r = b.closest('.staff-row');
    const p = { id: r.dataset.id || undefined, name: $('[name=name]', r).value, email: $('[name=email]', r).value, role: $('[name=role]', r).value };
    b.disabled = true;
    try {
      const list = await store.saveStaff(p);
      if (!p.id && Array.isArray(list)) {
        // Lấy mã SAU khi lưu (dòng khác có thể vừa nhận mã; máy khác có thể vừa thêm người): khớp email trước (máy chủ: email không trùng,
        // chữ thường), không có email thì lấy người mới nhất chưa có trên trang
        const have = new Set($$('#staff .staff-row', root).map((x) => x.dataset.id).filter(Boolean));
        const em = String(p.email || '').trim().toLowerCase(), fresh = list.filter((x) => !have.has(x.id));
        const u = (em && fresh.find((x) => String(x.email || '').trim().toLowerCase() === em)) || fresh[fresh.length - 1];
        if (u) r.dataset.id = u.id;
      }
      toast('Đã lưu');
    } catch (err) { showError(err); } finally { b.disabled = false; }
  });
  on(root, 'click', '[data-act="add-staff"]', () => {
    const div = document.createElement('div');
    div.className = 'staff-row'; div.dataset.id = '';
    div.innerHTML = str(html`<input name="name" placeholder="Tên" aria-label="Tên"><input name="email" type="email" placeholder="Email đăng nhập" aria-label="Email">
      <select name="role" aria-label="Vai trò"><option value="nv">Nhân viên</option><option value="ql">Quản lý</option><option value="chu">Chủ</option></select>
      <button type="button" data-act="save-staff">Lưu</button>`);
    $('#staff', root).appendChild(div);
  });
}
