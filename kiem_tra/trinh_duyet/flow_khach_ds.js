// Trang Khách có sẵn 3 danh sách (đợt 2, thiết kế 18/12/2026): Khách mới · Đến nhiều nhất · Từng không đến
// Dữ liệu mẫu: 6 khách mẫu (không có ngày tạo → không nằm trong Khách mới), mỗi người 4 lần đến (Khách mẫu 4, 5 đang ngồi: 5 lần)
// · Khách mẫu 6 đã 2 lần không đến · Khách mẫu 1 1 lần (Box 7 đặt 14:00 tự nhả). Bài thử thêm khách mới "Khách mới thử".
export default async function (h) {
  const store = window.__lela.store;
  const T = '2026-11-19';
  await store.createBooking({ date: T, startMin: 1020, durMin: 180, boxIds: ['b11'], people: 2, name: 'Khách mới thử', phone: '0900000077', channel: 'tiktok', note: '' });
  await h.go('#/khach');
  await h.waitFor('#k-tabs');
  const tabBtn = (k) => h.$(`#k-tabs [data-tab="${k}"]`);
  const names = () => h.$$('#klist .kcard .k-head b').map((b) => b.textContent.trim());

  h.check(!!h.$('#k-tabs') && tabBtn('moi')?.classList.contains('on'), 'ô tìm trống: có 3 thẻ, đang ở Khách mới');
  h.check(tabBtn('moi')?.textContent.trim() === 'Khách mới (1)' && tabBtn('nhieu')?.textContent.trim() === 'Đến nhiều nhất' && tabBtn('vang')?.textContent.trim() === 'Từng không đến (2)',
    'chữ 3 thẻ (' + h.$$('#k-tabs button').map((b) => b.textContent.trim()).join(' | ') + ')');
  h.check(names().includes('Khách mới thử') && !names().includes('Khách mẫu 1'), 'Khách mới: có Khách mới thử, không có khách mẫu (' + names().join(', ') + ')');

  await h.click(tabBtn('nhieu'));
  const counts = h.$$('#klist .kcard .k-head .small').map((s) => Number((s.textContent.match(/(\d+) lần đến/) || [])[1]));
  h.check(tabBtn('nhieu')?.classList.contains('on') && counts.length === 6 && counts.every((n, i) => n >= 1 && (i === 0 || counts[i - 1] >= n)), 'Đến nhiều nhất: 6 khách, xếp giảm dần (' + counts.join(', ') + ')');
  h.check(!names().includes('Khách mới thử'), 'Đến nhiều nhất: không có khách chưa đến lần nào');

  await h.click(tabBtn('vang'));
  const first = h.$('#klist .kcard');
  h.check(!!first && first.textContent.includes('Khách mẫu 6') && first.textContent.includes('2 lần không đến') && names().includes('Khách mẫu 1') && names().length === 2,
    'Từng không đến: Khách mẫu 6 (2 lần) đứng đầu, rồi Khách mẫu 1 (' + names().join(', ') + ')');
  await h.click(first?.querySelector('.k-head'));
  h.check(!!h.$('#klist .kcard a[href^="tel:"]') && h.$$('#klist .kcard [data-act="book"]').length === 1, 'mở thẻ: có nút Gọi + Đặt cho khách này');
  h.noOverflow('(3 thẻ)'); h.strange();

  // Gõ tìm: ẩn 3 thẻ, hiện kết quả tìm; xoá chữ: hiện lại đúng thẻ đang xem
  await h.fill('#q-khach', 'Khách mẫu 2');
  await h.waitFor(() => names().includes('Khách mẫu 2'));
  h.check(!h.$('#k-tabs') && names().length === 1 && names()[0] === 'Khách mẫu 2', 'gõ tìm: ẩn 3 thẻ, hiện kết quả tìm (' + names().join(', ') + ')');
  await h.fill('#q-khach', '');
  h.check(!!h.$('#k-tabs') && tabBtn('vang')?.classList.contains('on') && names()[0] === 'Khách mẫu 6', 'xoá chữ: hiện lại 3 thẻ, vẫn ở Từng không đến');

  // Số đếm 2 chữ số: 3 thẻ vẫn nằm một hàng, không tràn ngang (điện thoại 390px)
  const fake = (k) => Array.from({ length: 12 }, (_, i) => ({ customer: { id: `f${k}${i}`, name: `Khách thử ${i + 1}`, phone: '09000001' + String(i).padStart(2, '0'), tiktok: '' },
    visits: [], visitsCount: 3, noShows: 2, topBox: 'Box 1', createdAt: Date.now() }));
  store.customersLists = async () => ({ moi: fake('m'), nhieu: fake('n'), vang: fake('v') });
  await h.go('#/bang'); await h.go('#/khach');
  await h.waitFor('#k-tabs');
  const tops = h.$$('#k-tabs button').map((b) => b.offsetTop);
  h.check(tabBtn('moi')?.textContent.trim() === 'Khách mới (12)' && tabBtn('vang')?.textContent.trim() === 'Từng không đến (12)', 'số đếm 2 chữ số: Khách mới (12), Từng không đến (12)');
  h.check(tops.length === 3 && tops.every((t) => t === tops[0]), '3 thẻ nằm một hàng');
  h.noOverflow('(3 thẻ, số 2 chữ số)');

  // Danh sách trả null (mạng chập chờn / máy chủ chưa có hàm): trang vẫn mở, ô tìm vẫn dùng được, thẻ ghi Chưa có khách
  store.customersLists = async () => null;
  await h.go('#/bang'); await h.go('#/khach');
  await h.waitFor('#k-tabs');
  h.check(h.$('.k-empty')?.textContent.trim() === 'Chưa có khách' && !!h.$('#q-khach'), 'danh sách trả null: trang vẫn mở, ghi Chưa có khách');
  h.check(tabBtn('moi')?.textContent.trim() === 'Khách mới (0)' && tabBtn('vang')?.textContent.trim() === 'Từng không đến (0)', 'danh sách trả null: số đếm 0');
  h.noOverflow('(trống)'); h.strange();
  // Danh sách báo lỗi: trang vẫn mở, báo chưa tải được (không giả là không có khách)
  store.customersLists = async () => { throw new Error('LOI: thử lỗi'); };
  await h.go('#/bang'); await h.go('#/khach');
  await h.waitFor('#k-tabs');
  // 22/12 (A8): câu "mở lại trang để thử lại" thay bằng nút Thử lại ngay trong trang (bấm thử ở flow_ton_bk)
  h.check(h.$('.k-empty')?.textContent.trim().startsWith('Chưa tải được danh sách') && h.$('.k-empty [data-act="retry-lists"]')?.textContent.trim() === 'Thử lại' && !!h.$('#q-khach'), 'danh sách lỗi: trang vẫn mở, báo chưa tải được, có nút Thử lại');
  await h.fill('#q-khach', 'Khách mẫu 3');
  h.check(!!(await h.waitFor(() => names().includes('Khách mẫu 3'))), 'danh sách lỗi: ô tìm vẫn dùng được');
  h.strange();
}
