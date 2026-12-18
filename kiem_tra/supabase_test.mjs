import { t, eq, done } from './t.mjs';
import { createLocalStore } from '../docs/js/store/local.js';
import { createSupabaseStore } from '../docs/js/store/supabase.js';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }; };
const fns = (o) => Object.keys(o).filter((k) => typeof o[k] === 'function').sort();
await t('bản máy chủ có đủ hàm như bản chạy thử', () => {
  const a = fns(createLocalStore({ storage: mem(), seed: false })), b = fns(createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' }));
  eq(a.filter((k) => !b.includes(k)), []);
});
await t('chưa đăng nhập → me() = null', async () => eq(await createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' }).me(), null));
await t('chưa đăng nhập → gọi hàm báo QUYEN', async () => {
  try { await createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' }).snapshot('2026-11-19'); eq('không lỗi', 'QUYEN'); }
  catch (e) { eq(e.code, 'QUYEN'); }
});
// Máy chủ trả {__error} (không ném lỗi) khi PIN sai để bộ đếm sai PIN không bị hoàn tác → web phải coi là lỗi
await t('kết quả {__error: "QUYEN: …"} → báo lỗi QUYEN', async () => {
  const store = createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' });
  const realLS = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 3600000 }), setItem() {}, removeItem() {} };
  const s2 = createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' });
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ __error: 'QUYEN: PIN không đúng' }) });
  try { await s2.removeLine('o1', 'l1', { pin: '1', reason: 'x' }); eq('không lỗi', 'QUYEN'); }
  catch (e) { eq([e.code, e.message], ['QUYEN', 'PIN không đúng']); }
  globalThis.localStorage = realLS; void store;
});

// Quên mật khẩu
await t('recover gửi email + địa chỉ quay về', async () => {
  const s = createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' });
  let call = null;
  globalThis.fetch = async (url, o) => { call = { url, o }; return { ok: true, status: 200, json: async () => ({}) }; };
  eq(await s.recover('a@b.vn', 'https://tiendo286-lab.github.io/LELA-BOX/'), true);
  eq(call.url, 'https://x.supabase.co/auth/v1/recover?redirect_to=https%3A%2F%2Ftiendo286-lab.github.io%2FLELA-BOX%2F');
  eq(JSON.parse(call.o.body), { email: 'a@b.vn' });
});
await t('recover bị giới hạn (429) → báo chờ', async () => {
  const s = createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' });
  globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({ msg: 'rate limit' }) });
  try { await s.recover('a@b.vn', 'x'); eq('không lỗi', 'LOI'); } catch (e) { eq(e.code, 'LOI'); eq(/chờ/.test(e.message), true); }
});
await t('takeRecovery: đường dẫn hợp lệ / hết hạn / không liên quan', async () => {
  const realLS = globalThis.localStorage; globalThis.localStorage = mem();
  const s = createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' });
  eq(s.takeRecovery('#/bang'), null);
  eq(s.takeRecovery('#error=access_denied&error_code=otp_expired&error_description=x'), { error: 'otp_expired' });
  eq(s.takeRecovery('#access_token=AT&expires_in=3600&refresh_token=RT&token_type=bearer&type=recovery'), { ok: true });
  let call = null;
  globalThis.fetch = async (url, o) => { call = { url, o }; return { ok: true, status: 200, json: async () => ({ id: 'u' }) }; };
  eq(await s.setPassword('moi123'), true);
  eq([call.url, call.o.method, call.o.headers.Authorization, JSON.parse(call.o.body).password], ['https://x.supabase.co/auth/v1/user', 'PUT', 'Bearer AT', 'moi123']);
  globalThis.fetch = async () => ({ ok: false, status: 422, json: async () => ({ msg: 'New password should be different from the old password.' }) });
  try { await s.setPassword('moi123'); eq('không lỗi', 'LOI'); } catch (e) { eq(e.message, 'Mật khẩu mới phải khác mật khẩu cũ'); }
  globalThis.localStorage = realLS;
});
await t('setPassword khi chưa có phiên → báo hết hạn', async () => {
  const s = createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' });
  try { await s.setPassword('moi123'); eq('không lỗi', 'QUYEN'); } catch (e) { eq(e.code, 'QUYEN'); }
});

// Mất mạng / máy chủ trục trặc khi ĐANG đăng nhập (anh Tiến 18/12): không coi là đã thoát, không xoá phiên.
// Chỉ khi máy chủ trả lời TỪ CHỐI phiên cũ (4xx) mới xoá phiên và về màn đăng nhập.
const PHIEN = 'lelabox.sb';
const phien = (conMs) => JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: Date.now() + conMs });
const matMang = async () => { throw new TypeError('Failed to fetch'); };
const voiPhien = async (conMs, fn) => {   // localStorage riêng có sẵn phiên đăng nhập
  const realLS = globalThis.localStorage; globalThis.localStorage = mem();
  globalThis.localStorage.setItem(PHIEN, phien(conMs));
  try { await fn(createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' }), globalThis.localStorage); }
  finally { globalThis.localStorage = realLS; }
};
const laMang = (e) => [e.code, /Mạng chập chờn/.test(e.message)];   // lỗi mạng: mã MANG + chữ tiếng Việt
await t('mở web lúc mất mạng: me() báo lỗi mạng (không trả null → không hiện màn đăng nhập), phiên còn giữ', () => voiPhien(3600000, async (s, ls) => {
  globalThis.fetch = matMang;
  let kq = 'không lỗi';
  try { kq = await s.me(); } catch (e) { kq = laMang(e); }
  eq(kq, ['MANG', true]);
  eq(JSON.parse(ls.getItem(PHIEN)).refresh_token, 'RT');
}));
await t('làm mới phiên lúc mất mạng: không xoá phiên; có mạng lại thì làm mới rồi chạy tiếp', () => voiPhien(10000, async (s, ls) => {
  globalThis.fetch = matMang;
  let kq = 'không lỗi';
  try { await s.getSettings(); } catch (e) { kq = laMang(e); }
  eq(kq, ['MANG', true]);
  eq(JSON.parse(ls.getItem(PHIEN)).refresh_token, 'RT');
  const goi = [];
  globalThis.fetch = async (url) => {
    goi.push(String(url).replace('https://x.supabase.co', ''));
    if (/\/auth\/v1\/token/.test(url)) return { ok: true, status: 200, json: async () => ({ access_token: 'AT2', refresh_token: 'RT2', expires_in: 3600 }) };
    return { ok: true, status: 200, json: async () => ({ openMin: 480 }) };
  };
  eq(await s.getSettings(), { openMin: 480 });
  eq(goi, ['/auth/v1/token?grant_type=refresh_token', '/rest/v1/rpc/app_settings_get']);
  eq(JSON.parse(ls.getItem(PHIEN)).refresh_token, 'RT2');
}));
await t('làm mới phiên lúc máy chủ trục trặc (503): không xoá phiên, báo máy chủ đang bận', () => voiPhien(10000, async (s, ls) => {
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({ msg: 'upstream connect' }) });
  let kq = 'không lỗi';
  try { await s.getSettings(); } catch (e) { kq = [e.code, /bận/.test(e.message)]; }
  eq(kq, ['LOI', true]);
  eq(JSON.parse(ls.getItem(PHIEN)).refresh_token, 'RT');
}));
await t('máy chủ từ chối phiên cũ (400) → xoá phiên, về màn đăng nhập (như cũ)', () => voiPhien(10000, async (s, ls) => {
  globalThis.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error_description: 'Invalid Refresh Token: Refresh Token Not Found' }) });
  eq(await s.me(), null);
  eq(ls.getItem(PHIEN), null);
}));

await t('bấm nút lúc mất mạng (khách đặt chỗ, đăng nhập, quên mật khẩu) → báo tiếng Việt, không phải "Failed to fetch"', async () => {
  const s = createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' });
  globalThis.fetch = matMang;
  const kq = [];
  for (const f of [() => s.pubInfo(), () => s.pubBook({ phone: '0912345678' }), () => s.login('a@b.vn', 'x'), () => s.recover('a@b.vn', 'x')]) {
    try { await f(); kq.push('không lỗi'); } catch (e) { kq.push(laMang(e).join(' ')); }
  }
  eq(kq, ['MANG true', 'MANG true', 'MANG true', 'MANG true']);
});

// Đợt 3: tên hàm + tham số lưu / xoá ngày riêng
await t('saveSpecialDay / deleteSpecialDay gọi đúng hàm máy chủ', async () => {
  const realLS = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 3600000 }), setItem() {}, removeItem() {} };
  const s = createSupabaseStore({ supabaseUrl: 'https://x.supabase.co', anonKey: 'k' });
  const calls = [];
  globalThis.fetch = async (url, o) => { calls.push([url.replace('https://x.supabase.co/rest/v1/rpc/', ''), JSON.parse(o.body)]); return { ok: true, status: 200, json: async () => ({ days: [], affected: [] }) }; };
  const p = { date: '2026-12-24', closed: true, open: null, close: null, note: 'Nghỉ' };
  await s.saveSpecialDay?.(p); await s.deleteSpecialDay?.('2026-12-24');
  globalThis.localStorage = realLS;
  eq(calls, [['app_special_day_save', { p }], ['app_special_day_delete', { p_day: '2026-12-24' }]]);
});

done();
