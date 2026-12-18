// Ô "Tôi không phải máy" (Cloudflare Turnstile) GIẢ cho bài thử: gia_sb.js đổi địa chỉ tải ô sang tệp này, bài thử không tải gì
// từ Cloudflare. Vẽ một ô, 30 ms sau trả mã như khách đã tích.
window.turnstile = {
  render: function (el, o) {
    var d = document.createElement('div');
    d.className = 'ts-gia';
    d.textContent = 'Ô xác nhận (giả)';
    el.appendChild(d);
    setTimeout(function () { if (o && o.callback) o.callback('ma-gia'); }, 30);
    return 'ts-gia';
  },
  remove: function () {},
  reset: function () {},
};
