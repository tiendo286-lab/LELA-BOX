// Máy chủ Supabase GIẢ cho bài flow_mang_dn (mất mạng khi ĐANG đăng nhập). Chỉ chạy khi địa chỉ có ?gia_sb=<kịch bản>,
// mọi bài khác bỏ qua. Chèn trước js/app.js (chen_test.py) để kịp thay fetch trước khi web khởi động.
//   gia_sb=me      : phiên còn hạn; lần mở 1 hỏi "đang đăng nhập là ai" (app_me) thì mất mạng.
//   gia_sb=lam_moi : phiên sắp hết hạn; lần mở 1 làm mới phiên (auth/v1/token) thì mất mạng.
// Lần mở thứ 2 trở đi máy chủ giả trả lời bình thường. Mỗi lần mở ghi lại đã hiện "Mạng chập chờn" / màn đăng nhập chưa
// (sessionStorage gia_sb_mang_<lần>, gia_sb_dn_<lần>) để bài thử ở lần mở sau đọc lại.
(function () {
  var kb = new URLSearchParams(location.search).get('gia_sb');
  if (!kb) return;
  var lan = Number(sessionStorage.getItem('gia_sb_lan') || 0) + 1;
  sessionStorage.setItem('gia_sb_lan', String(lan));
  if (lan === 1) {
    localStorage.setItem('lelabox.sb', JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: Date.now() + (kb === 'lam_moi' ? 10000 : 3600000) }));
  }
  var tra = function (v) { return Promise.resolve(new Response(JSON.stringify(v), { status: 200, headers: { 'Content-Type': 'application/json' } })); };
  var matMang = function () { return Promise.reject(new TypeError('Failed to fetch')); };
  var that = window.fetch;
  window.fetch = function (url) {
    var u = String(url);
    if (u.indexOf('.supabase.co/') < 0) return that.apply(this, arguments);
    if (/\/auth\/v1\/token/.test(u)) return (kb === 'lam_moi' && lan === 1) ? matMang() : tra({ access_token: 'AT2', refresh_token: 'RT2', expires_in: 3600 });
    if (/\/rpc\/app_me$/.test(u)) return (kb === 'me' && lan === 1) ? matMang() : tra({ id: 'u_thu', name: 'Quầy thử', role: 'nv' });
    if (/\/rpc\/app_settings_get$/.test(u)) return tra({});
    if (/\/rpc\/app_boxes_list$/.test(u)) return tra([]);
    if (/\/rpc\/app_snapshot$/.test(u)) return tra({ visits: [], boxes: [], customers: [], settings: {} });
    return tra(null);
  };
  var ghi = function () {
    if (document.body && document.body.innerText.indexOf('Mạng chập chờn') >= 0) sessionStorage.setItem('gia_sb_mang_' + lan, '1');
    if (document.getElementById('f-login')) sessionStorage.setItem('gia_sb_dn_' + lan, '1');
  };
  new MutationObserver(ghi).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
})();
