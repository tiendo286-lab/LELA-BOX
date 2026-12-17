// Chọn nơi lưu dữ liệu: 'local' = chạy thử trong trình duyệt (khách giả); 'supabase' = máy chủ thật.
// Mặc định: web trên GitHub Pages (*.github.io) dùng máy chủ thật; mở trên máy (chay_thu.command, bài thử) dùng bản chạy thử.
// Ép chọn bằng ?store=local hoặc ?store=supabase trên địa chỉ.
// anonKey là khoá công khai của Supabase (được phép để trong web). KHÔNG bao giờ để khoá service_role / sb_secret ở đây.
const loc = globalThis.location || { hostname: '', search: '' };
const ep = (loc.search.match(/[?&]store=(local|supabase)\b/) || [])[1];
const store = ep || (/\.github\.io$/.test(loc.hostname) ? 'supabase' : 'local');
export default {
  store,
  supabaseUrl: 'https://wpbqnldltmuoondncaac.supabase.co',
  // Cloudflare Turnstile (ô "Tôi không phải máy" ở trang khách tự đặt): khoá CÔNG KHAI (site key). Để trống = ẩn ô.
  // Khoá bí mật (secret) chỉ để trên máy chủ (bảng app_secrets), KHÔNG để ở đây.
  // Chỉ bật khi dùng máy chủ thật; bản chạy thử trên máy (local) không có ô này.
  turnstileSiteKey: store === 'supabase' ? '0x4AAAAAAG0lgE8bKtt-iWME' : '',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndwYnFubGRsdG11b29uZG5jYWFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyOTkwNDIsImV4cCI6MjExMTg3NTA0Mn0.R3dacZmfv06Xw-avFCLqXBCMoJ_bfn3LCw_-SukzUgA',
};
