// Bản cắm dữ liệu MÁY CHỦ THẬT (Supabase). Cùng giao diện với store/local.js.
// Chỉ dùng khoá công khai (anon). Đăng nhập email + mật khẩu qua Supabase Auth; mọi việc đi qua hàm app_* trên máy chủ.
import { StoreError } from './local.js';
import { STATUS_LABEL } from '../rules.js';

const TOKEN = 'lelabox.sb';
// Mọi lần gọi máy chủ đi qua net(): mất mạng (trình duyệt không gửi được / không nhận được trả lời) → lỗi MANG chữ tiếng Việt,
// thay cho "Failed to fetch" / "Load failed" của trình duyệt (anh Tiến 18/12). app.js gặp MANG lúc mở trang thì báo + tự tải lại.
const MANG = 'Mạng chập chờn, chưa gửi được — kiểm tra mạng rồi thử lại';
async function net(url, opts) {
  try { return await fetch(url, opts); } catch { throw new StoreError('MANG', MANG); }
}

export function createSupabaseStore({ supabaseUrl, anonKey }) {
  const base = String(supabaseUrl || '').replace(/\/$/, '');
  let session = null;
  try { session = JSON.parse(localStorage.getItem(TOKEN) || 'null'); } catch { session = null; }
  const keep = (s) => { session = s; try { if (s) localStorage.setItem(TOKEN, JSON.stringify(s)); else localStorage.removeItem(TOKEN); } catch { /* chỉ nhớ trong phiên */ } };

  async function auth(path, body) {
    const r = await net(`${base}/auth/v1/${path}`, { method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new StoreError('QUYEN', j.error_description || j.msg || 'Sai email hoặc mật khẩu'); e.status = r.status; throw e; }
    keep({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 });
  }
  async function token() {
    if (!session) return null;
    if (Date.now() > session.expires_at - 60000) {
      try { await auth('token?grant_type=refresh_token', { refresh_token: session.refresh_token }); }
      catch (e) {
        // Chỉ bỏ phiên khi máy chủ TRẢ LỜI từ chối phiên cũ (4xx: hết hạn / bị thu hồi) → đăng nhập lại.
        // Mất mạng (không có trả lời) hoặc máy chủ trục trặc tạm thời (5xx, 429): GIỮ phiên, lần sau làm mới lại (anh Tiến 18/12).
        if (e.code === 'MANG') throw e;
        if (e.status >= 400 && e.status < 500 && e.status !== 429) { keep(null); return null; }
        throw new StoreError('LOI', 'Máy chủ đang bận, chưa làm mới được phiên đăng nhập — thử lại sau ít phút');
      }
    }
    return session.access_token;
  }
  async function rpc(fn, args = {}) {
    const t = await token();
    if (!t) throw new StoreError('QUYEN', 'Phiên đăng nhập đã hết, đăng nhập lại');
    const r = await net(`${base}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      const m = String((j && (j.message || j.hint)) || `Lỗi máy chủ (${r.status})`);
      const x = m.match(/^(TRUNG|LOI|QUYEN):\s*(.*)$/s);
      throw new StoreError(x ? x[1] : 'LOI', x ? x[2] : m);
    }
    // Lỗi "mềm": máy chủ không ném lỗi (để giữ bộ đếm PIN sai) mà trả {__error: 'QUYEN: …'}
    if (j && typeof j === 'object' && !Array.isArray(j) && typeof j.__error === 'string') {
      const x = j.__error.match(/^(TRUNG|LOI|QUYEN):\s*(.*)$/s);
      throw new StoreError(x ? x[1] : 'LOI', x ? x[2] : j.__error);
    }
    return j;
  }
  // Hàm công khai cho trang khách: chỉ khoá anon, không cần đăng nhập
  async function rpcAnon(fn, args = {}) {
    const r = await net(`${base}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      const m = String((j && (j.message || j.hint)) || `Lỗi máy chủ (${r.status})`);
      const x = m.match(/^(TRUNG|LOI|QUYEN):\s*(.*)$/s);
      throw new StoreError(x ? x[1] : 'LOI', x ? x[2] : m);
    }
    return j;
  }

  return {
    kind: 'supabase',
    volatile: false,
    statusLabel: STATUS_LABEL,

    // Máy chủ trả lời lỗi (phiên hết hạn, bị thu hồi…) → coi như chưa đăng nhập. Mất mạng (không có trả lời) → báo lỗi mạng,
    // GIỮ phiên: web báo "Mạng chập chờn" rồi tự tải lại, không hiện màn đăng nhập như bị thoát (anh Tiến 18/12).
    async me() { if (!session) return null; try { return await rpc('app_me'); } catch (e) { if (e.code === 'MANG') throw e; return null; } },
    async login(email, password) { await auth('token?grant_type=password', { email, password }); const u = await rpc('app_me'); if (!u) { keep(null); throw new StoreError('QUYEN', 'Email này chưa được Chủ gán vai trò'); } return u; },
    // Quên mật khẩu: máy chủ gửi thư có đường dẫn quay về đúng trang web này (Supabase › URL Configuration phải cho phép địa chỉ web).
    async recover(email, back) {
      const r = await net(`${base}/auth/v1/recover?redirect_to=${encodeURIComponent(back)}`, { method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      if (r.ok) return true;
      const j = await r.json().catch(() => ({}));
      if (r.status === 429) throw new StoreError('LOI', 'Gửi thư nhiều lần quá — chờ khoảng 1 giờ rồi thử lại');
      throw new StoreError('LOI', j.msg || j.error_description || `Không gửi được thư (${r.status})`);
    },
    // Đường dẫn trong thư mở web với #access_token=…&type=recovery (hoặc #error_code=… khi hết hạn)
    takeRecovery(hash) {
      const kv = {};
      for (const part of String(hash || '').replace(/^#/, '').split('&')) {
        const i = part.indexOf('=');
        if (i > 0) { try { kv[decodeURIComponent(part.slice(0, i))] = decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' ')); } catch { /* bỏ qua */ } }
      }
      const h = { get: (k) => kv[k] || null };
      if (h.get('error_code') || h.get('error')) return { error: h.get('error_code') || h.get('error') };
      if (h.get('type') !== 'recovery' || !h.get('access_token')) return null;
      keep({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_at: Date.now() + (Number(h.get('expires_in')) || 3600) * 1000 });
      return { ok: true };
    },
    async setPassword(pw) {
      const t = await token();
      if (!t) throw new StoreError('QUYEN', 'Đường dẫn đặt lại đã hết hạn — bấm Quên mật khẩu để lấy thư mới');
      const r = await net(`${base}/auth/v1/user`, { method: 'PUT', headers: { apikey: anonKey, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) });
      if (r.ok) return true;
      const j = await r.json().catch(() => ({}));
      const m = String(j.msg || j.error_description || '');
      if (/different from the old/i.test(m)) throw new StoreError('LOI', 'Mật khẩu mới phải khác mật khẩu cũ');
      if (/at least|weak/i.test(m)) throw new StoreError('LOI', 'Mật khẩu quá ngắn hoặc quá dễ — dùng ít nhất 6 ký tự');
      throw new StoreError('LOI', m || `Không đổi được mật khẩu (${r.status})`);
    },
    async logout() { try { const t = await token(); if (t) await net(`${base}/auth/v1/logout`, { method: 'POST', headers: { apikey: anonKey, Authorization: `Bearer ${t}` } }); } catch { /* bỏ qua */ } keep(null); },
    listStaff: () => rpc('app_staff_list'),
    saveStaff: (u) => rpc('app_staff_save', { p: u }),

    pubInfo: () => rpcAnon('app_pub_info'),
    pubAvail: (date, startMin) => rpcAnon('app_pub_avail', { p_date: date, p_start_min: startMin }),
    pubBook: (p) => rpcAnon('app_pub_book', { p }),
    pubLookup: (p) => rpcAnon('app_pub_lookup', { p }),
    pubChange: (p) => rpcAnon('app_pub_change', { p }),
    pubCancel: (p) => rpcAnon('app_pub_cancel', { p }),
    tick: () => rpc('app_tick'),
    getSettings: () => rpc('app_settings_get'),
    saveSettings: (s) => rpc('app_settings_save', { p: s }),
    saveSpecialDay: (p) => rpc('app_special_day_save', { p }),
    deleteSpecialDay: (date) => rpc('app_special_day_delete', { p_day: date }),
    listBoxes: ({ all = false } = {}) => rpc('app_boxes_list', { p_all: all }),
    saveBox: (b) => rpc('app_box_save', { p: b }),

    snapshot: (date) => rpc('app_snapshot', { p_date: date }),
    visitsRange: (from, to) => rpc('app_visits_range', { p_from: from, p_to: to }),

    createBooking: (input) => rpc('app_booking_create', { p: input }),
    updateBooking: (id, input) => rpc('app_booking_update', { p_id: id, p: input }),
    cancelBooking: (id) => rpc('app_booking_cancel', { p_id: id }),
    walkIn: (input) => rpc('app_walk_in', { p: input }),
    checkIn: (id) => rpc('app_check_in', { p_id: id }),
    checkOut: (id, outAt = null) => rpc('app_check_out', { p_id: id, p_out_ms: outAt }),
    noShow: (id) => rpc('app_no_show', { p_id: id }),
    moveBox: (id, boxId) => rpc('app_move_box', { p_id: id, p_box: boxId }),
    editTimes: (id, t) => rpc('app_edit_times', { p_id: id, p: t }),
    // Bán hàng + kho
    setPin: (pin) => rpc('app_pin_set', { p_pin: pin }),
    listMenu: ({ all = false } = {}) => rpc('app_menu_list', { p_all: all }),
    saveMenuItem: (item) => rpc('app_menu_save', { p: item }),
    importMenu: (items) => rpc('app_menu_import', { p_items: items }),
    listPromotions: () => rpc('app_promo_list'),
    savePromotion: (p) => rpc('app_promo_save', { p }),
    listVouchers: () => rpc('app_voucher_list'),
    saveVoucher: (v) => rpc('app_voucher_save', { p: v }),
    ordersOfVisit: (visitId) => rpc('app_orders_of_visit', { p_visit: visitId }),
    addLines: (id, items) => rpc('app_order_add', { p_id: id, p_items: items }),
    removeLine: (id, lineId, auth = null) => rpc('app_order_remove_line', { p_id: id, p_line: lineId, p_auth: auth }),
    bumpLine: (id, lineId, delta) => rpc('app_order_line_bump', { p_id: id, p_line: lineId, p_delta: delta }),
    billsOfDay: (date) => rpc('app_bills_of_day', { p_date: date }),
    sendToBar: (id) => rpc('app_order_send', { p_id: id }),
    splitOrder: (id, lineIds) => rpc('app_order_split', { p_id: id, p_lines: lineIds }),
    setVoucher: (id, code) => rpc('app_order_voucher', { p_id: id, p_code: code }),
    setManualDiscount: (id, x) => rpc('app_order_manual', { p_id: id, p: x }),
    quote: (ids, outAt = null) => rpc('app_order_quote', { p_ids: ids, p_out_ms: outAt }),
    pay: (ids, p) => rpc('app_order_pay', { p_ids: ids, p }),
    voidOrder: (id, auth) => rpc('app_order_void', { p_id: id, p_auth: auth }),
    receiptOf: (id) => rpc('app_order_receipt', { p_id: id }),
    movesList: (from, to) => rpc('app_stock_moves', { p_from: from, p_to: to }),
    listStock: () => rpc('app_stock_list'),
    saveStockItem: (it) => rpc('app_stock_save', { p: it }),
    receiveStock: (p) => rpc('app_stock_receive', { p }),
    stockOverview: () => rpc('app_stock_overview'),
    saveCount: (p) => rpc('app_stock_count', { p }),
    countsList: (from, to) => rpc('app_stock_counts', { p_from: from, p_to: to }),
    ordersRange: (from, to) => rpc('app_orders_range', { p_from: from, p_to: to }),
    approvalsRange: (from, to) => rpc('app_approvals_range', { p_from: from, p_to: to }),
    findCustomers: (q) => (String(q || '').trim().length < 2 ? Promise.resolve([]) : rpc('app_customers_find', { p_q: q })),
    customersLists: () => rpc('app_customers_lists'),
    visitCalled: (id) => rpc('app_visit_called', { p_id: id }),
  };
}
