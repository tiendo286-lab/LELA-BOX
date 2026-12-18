// Quên mật khẩu (bản máy chủ thật, máy chủ giả bằng fetch): nút trên màn đăng nhập → gửi thư → mở đường dẫn trong thư → đặt mật khẩu mới
export default async function (h) {
  const calls = [], realFetch = window.fetch;
  const reply = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
  window.fetch = async (url, o = {}) => {
    calls.push({ url: String(url), method: o.method || 'GET', body: o.body ? JSON.parse(o.body) : null });
    if (/\/auth\/v1\/recover/.test(url)) return reply({});
    if (/\/auth\/v1\/user/.test(url)) return reply({ id: 'u1' });
    if (/\/auth\/v1\/logout/.test(url)) return reply({});
    return reply(null);   // app_me → null: đặt xong quay về màn đăng nhập
  };
  h.check(h.has('Đăng nhập') && !!h.$('#f-login'), 'màn đăng nhập email + mật khẩu');
  await h.fill('#f-login input[name=email]', 'chu@vi-du.local');
  await h.click('#forgot');
  h.check(h.has('Quên mật khẩu') && !!h.$('#f-forgot'), 'bấm "Quên mật khẩu?" mở khung gõ email');
  h.check(h.$('#f-forgot input[name=email]').value === 'chu@vi-du.local', 'email đã gõ được điền sẵn');
  h.noOverflow('(khung quên)');
  h.$('#f-forgot').requestSubmit(); await h.settle();
  const rc = calls.find((c) => /recover/.test(c.url));
  h.check(rc && rc.body.email === 'chu@vi-du.local', 'gửi yêu cầu thư tới đúng email');
  h.check(rc && rc.url.includes('redirect_to=' + encodeURIComponent(location.origin + location.pathname)), 'thư quay về đúng trang web');
  h.check(h.has('Đã gửi thư tới chu@vi-du.local'), 'báo đã gửi thư');
  await h.click('#back-login2');
  h.check(!!h.$('#f-login'), 'quay lại đăng nhập được');

  // Đường dẫn hết hạn
  await h.go('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid');
  h.check(!!h.$('#f-login') && h.has('đã hết hạn'), 'đường dẫn hết hạn → báo và về màn đăng nhập');
  h.check(location.hash === '#/bang', 'xoá mã khỏi thanh địa chỉ');

  // Đường dẫn đúng
  await h.go('#access_token=AT&expires_in=3600&refresh_token=RT&token_type=bearer&type=recovery');
  h.check(h.has('Đặt mật khẩu mới') && !!h.$('#f-reset'), 'mở đường dẫn trong thư → màn đặt mật khẩu mới');
  h.check(location.hash === '#/bang' && !location.href.includes('AT'), 'mã đặt lại không còn trên thanh địa chỉ');
  h.noOverflow('(đặt mới)');
  await h.fill('#f-reset input[name=pw]', 'moi1234');
  await h.fill('#f-reset input[name=pw2]', 'khac999');
  h.$('#f-reset').requestSubmit(); await h.settle();
  h.check(h.has('Hai lần gõ không giống nhau') && !calls.some((c) => /auth\/v1\/user/.test(c.url)), 'gõ lại khác → báo, chưa gửi');
  await h.fill('#f-reset input[name=pw2]', 'moi1234');
  h.$('#f-reset').requestSubmit(); await h.settle();
  const up = calls.find((c) => /auth\/v1\/user/.test(c.url));
  h.check(up && up.method === 'PUT' && up.body.password === 'moi1234', 'lưu mật khẩu mới lên máy chủ');
  h.check(h.has('Đã đổi mật khẩu') && !!h.$('#f-login'), 'báo đã đổi, về màn đăng nhập');

  // Mất mạng lúc bấm Đăng nhập / Gửi thư (18/12): báo tiếng Việt, không phải "Failed to fetch"
  window.fetch = async (url, o) => { if (/supabase\.co\//.test(url)) throw new TypeError('Failed to fetch'); return realFetch(url, o); };
  const toastMoi = async () => (await h.waitFor(() => h.$$('.toast.err').map((t) => t.textContent).join(' | '), 3000)) || '';
  h.$$('.toast').forEach((t) => t.remove());
  await h.fill('#f-login input[name=email]', 'chu@vi-du.local');
  await h.fill('#f-login input[name=pw]', 'moi1234');
  h.$('#f-login').requestSubmit(); await h.settle();
  const t1 = await toastMoi();
  h.check(/Mạng chập chờn/.test(t1) && !/Failed to fetch/i.test(t1), `bấm Đăng nhập lúc mất mạng → báo "Mạng chập chờn…" (thấy: ${t1})`);
  h.check(!!h.$('#f-login'), 'vẫn ở màn đăng nhập để bấm lại');
  h.$$('.toast').forEach((t) => t.remove());
  await h.click('#forgot');
  h.$('#f-forgot').requestSubmit(); await h.settle();
  const t2 = await toastMoi();
  h.check(/Mạng chập chờn/.test(t2) && !/Failed to fetch/i.test(t2), `gửi thư quên mật khẩu lúc mất mạng → báo "Mạng chập chờn…" (thấy: ${t2})`);
  h.noOverflow(); h.strange();
  window.fetch = realFetch;   // trả lại để bài thử gửi kết quả
}
