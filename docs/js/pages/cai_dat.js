// Cài đặt (chỉ Chủ): khách tự đặt qua link, giờ mở cửa + quy định, ngày nghỉ / giờ riêng, danh sách box (tầng / cửa sổ), nhân viên
import { html, str, $, on, toast, showError, openSheet } from '../ui.js';
import { fmtDay, fmtMin, fromMs } from '../time.js';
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
        <span><b>Cho khách tự đặt box qua link</b><br><span class="muted small">Tắt thì trang đặt báo "Hiện quán nhận đặt qua tin nhắn".</span></span></label>
      <label>Link trang đặt box (gắn vào TikTok)<div class="link-row"><input id="dat-link" readonly value="${location.origin + location.pathname + '#/dat'}"><button type="button" data-act="copy-link">Chép link</button></div></label>
      <div class="row">
        <label>Hotline của quán (hiện ở màn đặt thành công)<input id="set-phone" inputmode="tel" value="${s.shopPhone || ''}" placeholder="09xx xxx xxx"></label>
        <label>Link TikTok của quán (khi tắt đặt online)<input id="set-tiktok" value="${s.tiktokUrl || ''}" placeholder="https://www.tiktok.com/@..."></label>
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
  function showAffected(list, done) {
    const { el } = openSheet(`Ngày này đang có ${list.length} lượt đặt`, html`
      <p>${done}</p>
      <ul class="nghi-anh-list">${list.map((a) => html`<li><b>${fmtMin(a.startMin)}</b> · ${a.box || ''} · ${a.name || 'Khách'}${a.phone ? html` · <a href="tel:${a.phone}">${fmtPhone(a.phone)}</a>` : ''}</li>`)}</ul>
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

  on(root, 'click', '[data-act="save-online"]', async () => {
    try {
      await store.saveSettings({ onlineOn: $('#set-online', root).checked, shopPhone: $('#set-phone', root).value, tiktokUrl: $('#set-tiktok', root).value });
      toast('Đã lưu');
    } catch (err) { showError(err); }
  });
  on(root, 'click', '[data-act="copy-link"]', async () => {
    const i = $('#dat-link', root);
    try { await navigator.clipboard.writeText(i.value); toast('Đã chép link'); }
    catch { i.select(); toast('Chọn link rồi chép (giữ ngón tay → Sao chép)'); }
  });
  // Đổi tầng / cửa sổ: lưu ngay
  on(root, 'click', '[data-act="floor"], [data-act="window"]', async (e, btn) => {
    const r = btn.closest('.box-row'), b = boxes.find((y) => y.id === r.dataset.id);
    Object.assign(b, { name: $('[name=name]', r).value, active: $('[name=active]', r).checked });   // theo đúng dòng đang thấy (đừng bật lại box đã tạm ngừng)
    const next = btn.dataset.act === 'floor' ? { floor: Number(b.floor) === 2 ? 1 : 2 } : { window: !b.window };
    try {
      await store.saveBox({ id: b.id, name: b.name, active: b.active, sort: b.sort, floor: b.floor, window: b.window, ...next });
      Object.assign(b, next);
      $('[data-act="floor"]', r).textContent = `Tầng ${Number(b.floor) === 2 ? 2 : 1}`;
      const w = $('[data-act="window"]', r); w.textContent = b.window ? 'Cửa sổ' : 'Thường'; w.classList.toggle('is-win', !!b.window);
      toast(`Đã lưu ${b.name}: Tầng ${b.floor} · ${b.window ? 'cửa sổ' : 'thường'}`);
    } catch (err) { showError(err); }
  });
  const rowBox = (el) => { const r = el.closest('.box-row'); return { r, id: r.dataset.id, name: $('[name=name]', r).value, active: $('[name=active]', r).checked }; };
  on(root, 'click', '[data-act="save-box"]', async (e, b) => {
    const x = rowBox(b);
    const cur = boxes.find((y) => y.id === x.id);
    try { await store.saveBox({ id: x.id, name: x.name, active: x.active, sort: cur.sort, floor: cur.floor, window: cur.window }); Object.assign(cur, { name: x.name, active: x.active }); toast('Đã lưu'); } catch (err) { showError(err); }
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
  on(root, 'click', '[data-act="save-staff"]', async (e, b) => {
    const r = b.closest('.staff-row');
    try { await store.saveStaff({ id: r.dataset.id || undefined, name: $('[name=name]', r).value, email: $('[name=email]', r).value, role: $('[name=role]', r).value }); toast('Đã lưu'); } catch (err) { showError(err); }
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
