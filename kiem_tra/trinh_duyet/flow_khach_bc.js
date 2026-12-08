// Tab Khách (mọi vai) + Báo cáo (Chủ). Dữ liệu mẫu: mỗi ngày trước có 4 lượt đã về
// (1 đặt trước + 3 vãng lai; ngồi 150 / 200 / 250 / 185 phút → thêm 0 / 1 / 2 / 0 giờ), ngày thứ 3 và 6 trước có 1 lượt không đến.
export default async function (h) {
  const role = h.q.get('role');
  await h.go('#/khach');
  await h.fill('#q-khach', 'Khách mẫu 1');
  const card = await h.waitFor(() => h.$$('.kcard').find((e) => e.textContent.includes('Khách mẫu 1')));
  h.check(!!card && card.textContent.includes('0900 000 001'), 'tìm ra Khách mẫu 1 kèm SĐT');
  h.check(card && /\d+ lần đến/.test(card.textContent), 'thẻ khách có số lần đến');
  await h.fill('#q-khach', '0900 000 006');
  const c6 = await h.waitFor(() => h.$$('.kcard').find((e) => e.textContent.includes('Khách mẫu 6')));
  h.check(c6 && c6.textContent.includes('2 lần không đến'), 'Khách mẫu 6: 2 lần không đến');
  await h.click(c6.querySelector('.k-head'));
  h.check(h.$$('.kvis').length >= 1, 'mở thẻ thấy các lượt của khách');
  h.check(!!h.$('.kvis .dot'), 'mỗi lượt có chấm màu trạng thái');
  await h.clickText('Đặt cho khách này');
  h.check(h.$('.sheet input[name="name"]') && h.$('.sheet input[name="name"]').value === 'Khách mẫu 6' && h.$('.sheet input[name="phone"]').value === '0900000006', 'phiếu mới điền sẵn tên + SĐT');
  await h.click('.sheet [data-act="close"]');
  h.noOverflow('(Khách)'); h.strange();
  if (role === 'nv') { h.check(!h.$('nav.tabs a[href="#/bao-cao"]'), 'nhân viên không có tab Báo cáo'); return; }

  // Thu một phiếu hôm nay để có doanh thu: Box 2 gọi 1 Coca (20.000đ), chưa quá giờ
  const st = window.__lela.store;
  const v2 = (await st.snapshot('2026-11-19')).visits.find((v) => v.boxId === 'b2' && v.status === 'ngoi');
  const o = (await st.ordersOfVisit(v2.id))[0];
  await st.addLines(o.id, [{ menuItemId: 'm_coca', qty: 1, note: '' }]);
  await st.pay([o.id], { transfer: 20000, cashGiven: 0 });

  await h.go('#/bao-cao');
  await h.clickText('7 ngày');
  h.check(h.$$('.kpi').length === 4 && h.$('.kpis')?.textContent.includes('Lượt khách') && h.$('.kpis')?.textContent.includes('Không đến'), 'đầu Báo cáo có 4 ô số tổng');
  const rows = h.$$('.t-daily tbody tr');
  h.check(rows.length === 7, 'bảng lượt khách có 7 ngày');
  const r18 = rows.find((r) => r.textContent.includes('18/11'));
  const cells = r18 ? [...r18.children].map((td) => td.textContent.trim()) : [];
  h.note('dòng 18/11: ' + cells.join(' | '));
  h.check(cells[1] === '1' && cells[2] === '3' && cells[5] === '13,1', '18/11: 1 đặt trước, 3 vãng lai, 13,1 giờ ngồi');
  h.check(h.has('Tổng giờ thêm: 18 giờ'), 'tổng giờ thêm 7 ngày = 18 giờ');
  h.check(h.$$('.t-peak tbody tr').length === 7, 'bảng giờ cao điểm có 7 hàng (T2…CN)');
  // Hiệu suất lấp box. 7 ngày mẫu: 6 ngày trước mỗi ngày 785 phút ngồi; hôm nay 3 box đang ngồi 130 + 172 + 200 phút
  // → 5212 phút ÷ (12 box × (6 × 900 + 392 phút mở cửa tới 14:32)) = 7,5%. Không đến: 2 lượt mẫu (không biết lúc bấm) × 15 phút + Box 7 hẹn 14:00 web tự nhả lúc 14:32 = 32 phút → 1g02; 3/9 lượt đặt = 33,3%.
  const occ = h.$('.occ');
  h.check(!!occ && occ.querySelector('h2')?.textContent.includes('Hiệu suất lấp box'), 'có mục Hiệu suất lấp box');
  h.note('lấp chung: ' + (h.$('.occ-big b')?.textContent || ''));
  h.check(h.$('.occ-big b')?.textContent.trim() === '7,5%', 'tỷ lệ lấp 7 ngày = 7,5%');
  h.check(!!h.$('.occ-big')?.textContent.includes('kỳ trước'), 'có so với kỳ trước');
  const parts = h.$$('.occ-part').map((e) => e.textContent);
  h.check(parts.length === 3 && parts[0].includes('Sáng') && parts[1].includes('Chiều') && parts[2].includes('Tối'), 'có 3 buổi Sáng / Chiều / Tối');
  h.check(h.$$('.occ-day').length === 7, 'lấp theo ngày có 7 dòng');
  h.check(h.$$('.t-boxocc tbody tr.occ-box').length === 12, 'bảng từng box có 12 dòng');
  h.check(h.$$('.t-boxocc tr.grp-row').length === 4, 'có 4 dòng nhóm Cửa sổ / Thường / Tầng 1 / Tầng 2');
  const lost = h.$('.occ-lost')?.textContent || ''; h.note('không đến: ' + lost);
  h.check(lost.includes('1g02') && lost.includes('33,3%') && lost.includes('3 / 9'), 'giờ mất do không đến 1g02, 3/9 lượt đặt = 33,3%');
  h.check(h.$$('.t-chan tbody tr').length === 2, 'chia 2 kênh: khách tự đặt / nhân viên ghi');
  h.check(h.$$('.t-extra tbody tr').length === 12, 'danh sách giờ thêm có 12 lượt');
  const rev = h.$$('.t-revenue tbody tr').find((r) => r.textContent.includes('19/11'));
  h.check(rev && rev.textContent.includes('20.000đ'), 'doanh thu 19/11 có 20.000đ chuyển khoản');
  h.check(h.$$('.t-items tbody tr').some((r) => r.textContent.includes('Coca')), 'bán theo món có Coca');
  await h.clickText('Hôm nay');
  h.check(h.$$('.t-daily tbody tr').length === 1, 'chọn Hôm nay còn 1 dòng');
  h.noOverflow('(Báo cáo)'); h.strange();
}
