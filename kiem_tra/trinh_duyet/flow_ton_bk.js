// Sửa tồn 22/12 — Bảng box / phiếu / Khách / đăng nhập bản chạy thử. Đồng hồ giả 19/11/2026 14:32.
// A5 bấm Bảng giờ | Danh sách lúc chưa tải xong không lỗi, nhớ Danh sách thì không thoáng thấy bảng giờ trống
// A6 sửa phiếu có ngày ngoài 7 ngày tới: ô ngày giữ đúng ngày của phiếu · A7 tìm khách: chỉ nhận kết quả lần gõ mới nhất
// A8 thẻ Khách ghi 30+ khi đủ 30, có nút Thử lại khi chưa tải được · A14 đăng xuất / vào lại nhiều lần không gắn sự kiện lặp
export default async function (h) {
  const clock = await import('/js/clock.js');
  const time = await import('/js/time.js');
  const st = window.__lela.store;
  const T = '2026-11-19', QUA = '2026-11-18';
  const errN = () => (window.__ERR || []).length;

  // A5. Máy nhớ Danh sách, số liệu chưa tải xong
  await h.go('#/khach');
  localStorage.setItem('lelabox.bangView', 'list');
  const snapOrig = st.snapshot, pend = [];
  st.snapshot = (d) => new Promise((res) => pend.push(() => res(snapOrig.call(st, d))));
  location.hash = '#/bang';
  await h.waitFor('#bb-view'); await h.sleep(200);
  const card = h.$('.bb-card'), list = h.$('#bb-list');
  h.check(!!card && card.hidden === true && !!list && list.hidden === false, 'nhớ Danh sách: lúc chưa tải xong không hiện bảng giờ trống');
  h.check(h.$('#bb-view [data-view="list"]')?.classList.contains('on'), 'nút Danh sách sáng ngay từ đầu');
  const e0 = errN();
  h.$('#bb-view [data-view="grid"]').click();
  await h.sleep(100);
  h.check(errN() === e0, 'bấm Bảng giờ lúc chưa tải xong: không lỗi');
  st.snapshot = snapOrig; pend.splice(0).forEach((f) => f());
  await h.waitFor('.lane[data-box]'); await h.settle();
  h.check(h.$('.bb-card')?.hidden === false && h.$('#bb-list')?.hidden === true, 'tải xong: hiện Bảng giờ (lựa chọn vừa bấm)');
  localStorage.setItem('lelabox.bangView', 'grid');

  // A6. Phiếu có ngày ngoài 7 ngày tới (hôm qua, chưa ai bấm): ô ngày giữ đúng ngày của phiếu, không nhảy về hôm nay
  const now0 = clock.now();
  clock.set(time.atMs(QUA, 600));
  const k = await st.createBooking({ date: QUA, startMin: 1200, durMin: 120, boxIds: ['b8'], people: 1, name: 'Khách Hôm Qua', phone: '0911000801', channel: 'goi', note: '' });
  clock.set(now0);
  const { openBooking } = await import('/js/pages/phieu.js');
  openBooking({ store: st, now: () => clock.now(), params: new URLSearchParams() }, { bookingId: k.booking.id });
  const fp = await h.waitFor('#f-phieu');
  const sel = fp?.querySelector('select[name="date"]');
  h.check(sel?.value === QUA, 'sửa phiếu ngày 18/11 (đã qua): ô ngày vẫn là 18/11 (' + sel?.value + ')');
  h.noOverflow('(phiếu ngày đã qua)');
  await h.click('.sheet [data-act="close"]');

  // A7. Gõ nhanh lúc mạng chậm: kết quả của chữ cũ về sau không đè kết quả mới
  await st.createBooking({ date: '2026-11-21', startMin: 600, durMin: 120, boxIds: ['b2'], people: 1, name: 'Khách Một', phone: '0911000701', channel: 'goi', note: '' });
  await st.createBooking({ date: '2026-11-21', startMin: 600, durMin: 120, boxIds: ['b3'], people: 1, name: 'Khách Hai Ba', phone: '0911000702', channel: 'goi', note: '' });
  await h.go('#/khach');
  const q = await h.waitFor('#q-khach');
  const findOrig = st.findCustomers;
  st.findCustomers = async (x) => { const r = await findOrig.call(st, x); await h.sleep(String(x).trim() === 'Khách' ? 700 : 40); return r; };
  q.value = 'Khách'; q.dispatchEvent(new Event('input', { bubbles: true }));
  await h.sleep(60);
  q.value = 'Khách Hai'; q.dispatchEvent(new Event('input', { bubbles: true }));
  await h.sleep(1100); await h.settle();
  const names = h.$$('#klist .kcard .k-head b').map((b) => b.textContent.trim());
  h.check(names.length === 1 && names[0] === 'Khách Hai Ba', 'gõ "Khách" rồi "Khách Hai": chỉ còn Khách Hai Ba (' + names.join(', ') + ')');
  st.findCustomers = findOrig;
  q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true }));
  await h.settle();

  // A8. Thẻ dừng ở 30 ghi 30+; chưa tải được danh sách có nút Thử lại
  const listsOrig = st.customersLists;
  const fake = Array.from({ length: 30 }, (_, i) => ({ customer: { id: 'gia' + i, name: 'Khách giả ' + (i + 1), phone: '09110009' + String(i).padStart(2, '0'), tiktok: '' }, visitsCount: 1, noShows: 0, topBox: '', visits: [] }));
  st.customersLists = async () => ({ moi: fake, nhieu: fake.slice(0, 3), vang: [] });
  await h.go('#/bang'); await h.go('#/khach');
  await h.waitFor('#k-tabs');
  const tabTxt = (k) => h.$(`#k-tabs [data-tab="${k}"]`)?.textContent.trim();
  h.check(tabTxt('moi') === 'Khách mới (30+)' && tabTxt('vang') === 'Từng không đến (0)', 'đủ 30 khách: ghi Khách mới (30+) (' + tabTxt('moi') + ')');
  st.customersLists = async () => { throw Object.assign(new Error('Mạng chập chờn'), { code: 'MANG' }); };
  await h.go('#/bang'); await h.go('#/khach');
  const retry = await h.waitFor('.k-empty [data-act="retry-lists"]');
  h.check(!!retry && retry.textContent.trim() === 'Thử lại', 'chưa tải được danh sách: có nút Thử lại');
  st.customersLists = async () => ({ moi: fake.slice(0, 2), nhieu: [], vang: [] });
  await h.click(retry);
  h.check(tabTxt('moi') === 'Khách mới (2)' && h.$$('#klist .kcard').length === 2, 'bấm Thử lại: tải lại được danh sách');
  st.customersLists = listsOrig;
  h.noOverflow(); h.strange();

  // A14. Bản chạy thử: đăng xuất / vào lại 2 lần rồi bấm chọn người một lần → chỉ đăng nhập 1 lần
  const meId = h.q.get('role') === 'nv' ? 'u_a' : 'u_chu';
  let n = 0; const loginOrig = st.login;
  st.login = async (...a) => { n++; return loginOrig.apply(st, a); };
  for (let i = 0; i < 3; i++) {
    if (i === 2) n = 0;
    await h.click('#logout');
    await h.click(await h.waitFor(`[data-login="${meId}"]`));
    await h.waitFor('#logout');
  }
  h.check(n === 1, 'đăng xuất / vào lại nhiều lần: bấm chọn người chỉ đăng nhập 1 lần (' + n + ')');
  st.login = loginOrig;
}
