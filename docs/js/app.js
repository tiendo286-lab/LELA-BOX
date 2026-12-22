// Khung web: đăng nhập, thanh trên, tab, định tuyến #/...
import { makeStore } from './store/index.js';
import * as clock from './clock.js';
import { fmtMin, fromMs } from './time.js';
import { reminders } from './board.js';
import { mountReminders } from './pages/nhac.js';
import { html, str, $, on, toast, closeSheets } from './ui.js';
import { FEATURES } from './features.js';

clock.fromQuery(location.search);

const PAGES = {
  '#/bang': { title: 'Bảng box', load: () => import('./pages/bang.js') },
  '#/lich': { title: 'Lịch', load: () => import('./pages/lich.js'), hidden: true },   // bảng theo giờ thay thế; giữ trang để tra
  '#/khach': { title: 'Khách', load: () => import('./pages/khach.js') },
  '#/hoa-don': { title: 'Hoá đơn', load: () => import('./pages/hoa_don.js'), ban: true },
  '#/kho': { title: 'Kho', load: () => import('./pages/kho.js'), ban: true },
  '#/bao-cao': { title: 'Báo cáo', load: () => import('./pages/bao_cao.js'), roles: ['chu', 'ql'] },
  '#/cai-dat': { title: 'Cài đặt', load: () => import('./pages/cai_dat.js'), roles: ['chu', 'ql'] },
};
const TEST_USER = { chu: 'u_chu', ql: 'u_ql', nv: 'u_a' };

const root = $('#app');
let store = null, me = null, cleanup = null, tick = null;

function parseHash() {
  const [path, qs] = (location.hash || '#/bang').split('?');
  return { path: PAGES[path] ? path : '#/bang', params: new URLSearchParams(qs || '') };
}
const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };

// Mất mạng một nhịp lúc mở trang (anh Tiến gặp 18/12/2026 21:48 ở Bảng box: "Failed to fetch dynamically imported module"):
// báo chữ dễ hiểu + tự tải lại khi mạng thông — phần chạy nằm ở index.html (window.lelaMatMang), dùng chung với
// trường hợp chính tệp này tải hỏng. Lỗi không do mạng (lỗi máy chủ, lỗi mã) vẫn hiện như cũ.
const NET_ERR = /dynamically imported module|module script failed|failed to fetch|networkerror|load failed/i;
const isNetErr = (e) => (e && e.code === 'MANG') || NET_ERR.test(String((e && e.message) || e || ''));   // MANG: store/supabase.js
const mm = () => window.lelaMatMang;   // index.html cũ còn trong bộ nhớ đệm (≤10 phút sau khi lên bản) thì chưa có
function showNetErr(el, e) {
  console.warn('Mạng chập chờn, chưa tải được trang:', e);
  if (mm()) mm().bao(el);
  else el.innerHTML = str(html`<p class="err">Mạng chập chờn nên chưa mở được trang. Kiểm tra wifi rồi tải lại trang.</p>`);
}

async function start() {
  try {
    store = await makeStore();
    const role = new URLSearchParams(location.search).get('role');
    if (role && TEST_USER[role] && store.kind === 'local') await store.login(TEST_USER[role]);
    me = await store.me();
  } catch (e) {
    store = null;
    if (isNetErr(e)) return showNetErr(root, e);
    throw e;
  }
  window.__lela = { store, restart, ready: true };
  render();
}

async function restart() {
  if (cleanup) { try { cleanup(); } catch { /* bỏ qua */ } cleanup = null; }
  window.__lela.ready = false;
  store = await makeStore();
  me = await store.me();
  window.__lela = { store, restart, ready: true };
  await render();
}

const RECOVER_HINT = 'Nếu email có tài khoản, thư sẽ tới trong vài phút. Mở thư, bấm đường dẫn trong đó (xem cả mục Thư rác).';

// Quên mật khẩu (chỉ bản máy chủ thật): gõ email → máy chủ gửi thư → đường dẫn trong thư mở lại web để đặt mật khẩu mới
function showForgot(email = '') {
  root.innerHTML = str(html`<div class="login-page"><div class="login-hero"><h1>Lela Box</h1><p>Máy quầy và quản lý</p></div>
  <div class="login card">
    <h2>Quên mật khẩu</h2>
    <form id="f-forgot"><p class="muted small">Gõ email đăng nhập. Web gửi thư có đường dẫn để anh/chị đặt mật khẩu mới.</p>
      <label>Email<input name="email" type="email" required autocomplete="username" value="${email}"></label>
      <button class="primary" type="submit">Gửi thư đặt lại mật khẩu</button>
      <button type="button" class="linkish" id="back-login">← Quay lại đăng nhập</button></form>
  </div></div>`);
  $('#back-login', root).onclick = () => showLogin();
  const f = $('#f-forgot', root);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = f.querySelector('button[type=submit]'); b.disabled = true;
    try {
      await store.recover(f.email.value.trim(), location.origin + location.pathname);
      f.innerHTML = str(html`<p class="ok-box"><b>Đã gửi thư tới ${f.email.value.trim()}</b>${RECOVER_HINT}</p>
        <button type="button" class="linkish" id="back-login2">← Quay lại đăng nhập</button>`);
      $('#back-login2', root).onclick = () => showLogin();
    } catch (err) { b.disabled = false; toast(err.message, 'err'); }
  });
}

function showReset() {
  root.innerHTML = str(html`<div class="login-page"><div class="login-hero"><h1>Lela Box</h1><p>Máy quầy và quản lý</p></div>
  <div class="login card">
    <h2>Đặt mật khẩu mới</h2>
    <form id="f-reset"><label>Mật khẩu mới<input name="pw" type="password" required minlength="6" autocomplete="new-password"></label>
      <label>Gõ lại mật khẩu mới<input name="pw2" type="password" required minlength="6" autocomplete="new-password"></label>
      <p class="muted small">Ít nhất 6 ký tự.</p>
      <button class="primary" type="submit">Lưu mật khẩu mới</button></form>
  </div></div>`);
  const f = $('#f-reset', root);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (f.pw.value.length < 6) return toast('Mật khẩu cần ít nhất 6 ký tự', 'err');
    if (f.pw.value !== f.pw2.value) return toast('Hai lần gõ không giống nhau', 'err');
    const b = f.querySelector('button[type=submit]'); b.disabled = true;
    try {
      await store.setPassword(f.pw.value);
      me = await store.me();
      if (me) { toast('Đã đổi mật khẩu'); render(); }
      else { await store.logout(); await showLogin(); toast('Đã đổi mật khẩu. Đăng nhập bằng mật khẩu mới.'); }
    } catch (err) { b.disabled = false; toast(err.message, 'err'); }
  });
}

// Mở web từ đường dẫn trong thư: lấy phiên đặt lại, xoá mã khỏi thanh địa chỉ
function takeRecovery() {
  const hash = location.hash || '';
  if (store.kind !== 'supabase' || !/[#&](type=recovery|error_code=|error=)/.test(hash)) return false;
  const r = store.takeRecovery(hash);
  history.replaceState(null, '', location.pathname + location.search + '#/bang');
  if (!r) return false;
  if (r.error) { showLogin().then(() => toast('Đường dẫn đặt lại mật khẩu đã hết hạn hoặc đã dùng — bấm "Quên mật khẩu?" để lấy thư mới', 'err')); return true; }
  me = null; showReset(); return true;
}

async function showLogin() {
  const staff = store.kind === 'local' ? await store.listStaff() : [];
  root.innerHTML = str(html`<div class="login-page"><div class="login-hero"><h1>Lela Box</h1><p>Máy quầy và quản lý</p></div>
  <div class="login card">
    <h2>Đăng nhập</h2>
    ${store.kind === 'local'
      ? html`<p class="muted small">Bản chạy thử — chọn người để vào:</p>
        ${staff.map((u) => html`<button type="button" data-login="${u.id}">${u.name}</button>`)}`
      : html`<form id="f-login"><label>Email<input name="email" type="email" required autocomplete="username"></label>
        <label>Mật khẩu<input name="pw" type="password" required autocomplete="current-password"></label>
        <button class="primary" type="submit">Đăng nhập</button>
        <button type="button" class="linkish" id="forgot">Quên mật khẩu?</button></form>`}
  </div>
  <div class="login-info"><div><b>Máy quầy</b>Dùng tài khoản chung của quầy. Vào Bảng box và Khách.</div>
    <div><b>Chủ</b>Thêm Báo cáo và Cài đặt (tầng, cửa sổ, bật tắt khách tự đặt).</div></div>
  </div>`);
  // Gắn vào khung đăng nhập (vẽ mới mỗi lần) chứ không vào root: đăng xuất / vào lại nhiều lần không gắn lặp sự kiện
  on($('.login', root), 'click', '[data-login]', async (e, b) => { me = await store.login(b.dataset.login); render(); });
  const f = $('#f-login', root);
  const fg = $('#forgot', root);
  if (fg) fg.onclick = () => showForgot(f.email.value.trim());
  if (f) f.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { me = await store.login(f.email.value, f.pw.value); render(); } catch (err) { toast(err.message, 'err'); }
  });
}

function clockText() { return fmtMin(fromMs(clock.now()).min); }

async function render() {
  if (!store) return;   // web chưa khởi động xong (đang báo mất mạng)
  mm()?.huy();   // đang chờ mạng để tự tải lại mà đã sang trang khác → thôi
  if (cleanup) { try { cleanup(); } catch { /* bỏ qua */ } cleanup = null; }
  closeSheets();
  if (takeRecovery()) return;
  // Trang khách tự đặt: không cần đăng nhập, không có thanh / tab nhân viên
  if ((location.hash || '').split('?')[0] === '#/dat') {
    try { const m = await import('./pages/dat.js'); cleanup = (await m.mount(root, store)) || null; mm()?.ok(); }
    catch (e) {
      if (isNetErr(e)) return showNetErr(root, e);
      root.innerHTML = str(html`<p class="err">Không mở được trang: ${e.message}</p>`); console.error(e);
    }
    return;
  }
  if (!me) { mm()?.ok(); return showLogin(); }
  let { path, params } = parseHash();
  const allowed = (p) => (!p.roles || p.roles.includes(me.role)) && (!p.ban || FEATURES.ban);
  if (!allowed(PAGES[path])) { location.replace('#/bang'); path = '#/bang'; }
  let settings;
  try { settings = await store.getSettings(); }
  catch (e) { if (isNetErr(e)) return showNetErr(root, e); throw e; }
  root.innerHTML = str(html`
    <header class="topbar"><span class="brand">Lela Box</span><span class="clock" id="clock">${clockText()}</span>
      <span class="who">${me.name}</span><button type="button" id="logout">Đăng xuất</button></header>
    ${store.volatile ? html`<div class="volatile">Dữ liệu chạy thử sẽ mất khi tải lại trang (trình duyệt chặn lưu).</div>` : ''}
    <nav class="tabs">${Object.entries(PAGES).filter(([, p]) => allowed(p) && !p.hidden)
      .map(([h, p]) => html`<a href="${h}" class="${h === path ? 'on' : ''}">${p.title}</a>`)}</nav>
    <div id="nhac-app" class="nhac-wrap"></div>
    <main id="page"><p class="loading">Đang tải…</p></main>`);
  $('#logout').onclick = async () => { await store.logout(); me = null; render(); };
  const page = $('#page');
  const ctx = { store, me, settings, params, go, refresh: render, now: clock.now, refreshReminders: pollReminders };
  try {
    const mod = await PAGES[path].load();
    cleanup = (await mod.default(page, ctx)) || null;
    mm()?.ok();   // mở được trang → lần mất mạng sau lại được tự tải lại ngay
    await pollReminders();
  } catch (e) {
    if (isNetErr(e)) return showNetErr(page, e);
    page.innerHTML = str(html`<p class="err">Không mở được trang: ${e.message}</p>`);
    console.error(e);
  }
}

// Nhắc việc + chuông chạy ở MỌI tab (nhân viên hay ở tab Lịch khi chat TikTok)
async function pollReminders() {
  const el = $('#nhac-app');
  if (!el || !me) return;
  try {
    const now = clock.now();
    const snap = await store.snapshot(fromMs(now).date);
    const vs = snap.visits.filter((v) => v.status === 'dat' || v.status === 'ngoi' || v.status === 'vang');
    mountReminders(el, reminders(vs, snap.boxes, snap.customers, now, snap.settings, FEATURES.ban ? snap.orderStats : null, snap.auto), (boxId, visitId) => boxId && go('#/bang?box=' + boxId + (visitId ? '&visit=' + visitId : '')));
  } catch (e) { /* lần sau thử lại */ }
}
setInterval(pollReminders, 30000);

window.addEventListener('hashchange', render);
clearInterval(tick);
tick = setInterval(() => { const c = $('#clock'); if (c) c.textContent = clockText(); }, 15000);
start();
