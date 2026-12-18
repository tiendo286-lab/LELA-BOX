// Máy chủ Supabase GIẢ cho bài flow_mang_dn (mất mạng khi ĐANG đăng nhập) và flow_mang_khach (trang khách tự đặt).
// Chỉ chạy khi địa chỉ có ?gia_sb=<kịch bản>, mọi bài khác bỏ qua. Chèn trước js/app.js (chen_test.py) để kịp thay fetch
// trước khi web khởi động.
//   gia_sb=me        : phiên còn hạn; lần mở 1 hỏi "đang đăng nhập là ai" (app_me) thì mất mạng.
//   gia_sb=lam_moi   : phiên sắp hết hạn; lần mở 1 làm mới phiên (auth/v1/token) thì mất mạng.
//   gia_sb=khach     : trang khách; lần mở 1 hỏi thông tin quán (app_pub_info) thì mất mạng.
//   gia_sb=khach_loi : trang khách; lần mở 1 hỏi thông tin quán thì máy chủ trả lỗi 503.
//   gia_sb=ts        : trang khách; lần đầu tải ô "Tôi không phải máy" của Cloudflare thì hỏng.
//   gia_sb=ts_rong   : như ts nhưng lần đầu tải "được" mà không có ô (vd wifi bắt đăng nhập trả trang khác).
// Lần mở thứ 2 trở đi máy chủ giả trả lời bình thường. Ô "Tôi không phải máy" luôn thay bằng ô giả test/ts_gia.js.
// Mỗi lần mở ghi lại đã hiện gì (sessionStorage gia_sb_<dấu>_<lần>) để bài thử ở lần mở sau đọc lại:
//   mang = chữ "Mạng chập chờn" · dn = màn đăng nhập · hop = khung báo mất mạng có nút Tải lại trang (index.html)
//   cu = khung "Chưa mở được trang đặt box" của trang khách · ts = số lần đã tải ô "Tôi không phải máy".
(function () {
  var q = new URLSearchParams(location.search), kb = q.get('gia_sb');
  if (!kb) return;
  var lan = Number(sessionStorage.getItem('gia_sb_lan') || 0) + 1;
  sessionStorage.setItem('gia_sb_lan', String(lan));
  if (lan === 1) {
    localStorage.setItem('lelabox.sb', JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: Date.now() + (kb === 'lam_moi' ? 10000 : 3600000) }));
  }
  var now = q.get('now') || '2026-11-19T14:32';
  var info = { onlineOn: true, open: '08:00', close: '23:00', shopPhone: '', today: now.slice(0, 10), nowMin: Number(now.slice(11, 13)) * 60 + Number(now.slice(14, 16)) };
  var tra = function (v) { return Promise.resolve(new Response(JSON.stringify(v), { status: 200, headers: { 'Content-Type': 'application/json' } })); };
  var matMang = function () { return Promise.reject(new TypeError('Failed to fetch')); };
  var that = window.fetch;
  window.fetch = function (url) {
    var u = String(url);
    if (u.indexOf('.supabase.co/') < 0) return that.apply(this, arguments);
    if (/\/auth\/v1\/token/.test(u)) return (kb === 'lam_moi' && lan === 1) ? matMang() : tra({ access_token: 'AT2', refresh_token: 'RT2', expires_in: 3600 });
    if (/\/rpc\/app_me$/.test(u)) return (kb === 'me' && lan === 1) ? matMang() : tra({ id: 'u_thu', name: 'Quầy thử', role: 'nv' });
    if (/\/rpc\/app_pub_info$/.test(u)) {
      if (kb === 'khach' && lan === 1) return matMang();
      if (kb === 'khach_loi' && lan === 1) return Promise.resolve(new Response('gia loi may chu', { status: 503 }));
      return tra(info);
    }
    if (/\/rpc\/app_settings_get$/.test(u)) return tra({});
    if (/\/rpc\/app_boxes_list$/.test(u)) return tra([]);
    if (/\/rpc\/app_snapshot$/.test(u)) return tra({ visits: [], boxes: [], customers: [], settings: {} });
    return tra(null);
  };
  // Ô "Tôi không phải máy": đổi địa chỉ tải sang ô giả; kịch bản ts thì lần tải đầu trỏ vào tệp không có (hỏng như mất mạng)
  var tsLan = 0, gan = Node.prototype.appendChild;
  Node.prototype.appendChild = function (el) {
    if (el && el.tagName === 'SCRIPT' && String(el.src).indexOf('challenges.cloudflare.com/turnstile') >= 0) {
      tsLan++;
      sessionStorage.setItem('gia_sb_ts_' + lan, String(tsLan));
      el.src = tsLan > 1 ? '/test/ts_gia.js' : kb === 'ts' ? '/test/khong_co_tep_nay.js' : kb === 'ts_rong' ? 'data:text/javascript,//rong' : '/test/ts_gia.js';
    }
    return gan.apply(this, arguments);
  };
  var ghi = function () {
    if (document.body && document.body.innerText.indexOf('Mạng chập chờn') >= 0) sessionStorage.setItem('gia_sb_mang_' + lan, '1');
    if (document.getElementById('f-login')) sessionStorage.setItem('gia_sb_dn_' + lan, '1');
    if (document.querySelector('.net-err [data-reload]')) sessionStorage.setItem('gia_sb_hop_' + lan, '1');
    if (document.querySelector('.dat-closed')) sessionStorage.setItem('gia_sb_cu_' + lan, '1');
  };
  new MutationObserver(ghi).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
})();
