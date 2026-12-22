// Cài đặt › Ngày nghỉ, giờ riêng (đợt 3, thiết kế 18/12/2026): Chủ đặt trước ngày nghỉ cả ngày / ngày mở giờ riêng.
// Lượt đặt sẵn không bị huỷ / đổi: chỉ hiện danh sách để gọi khách. Đồng hồ giả 19/11/2026 14:32 → ngày mai 20/11 (Thứ 6).
export default async function (h) {
  const store = window.__lela.store;
  const clock = await import('/js/clock.js');
  const time = await import('/js/time.js');
  const role = h.q.get('role');
  const T = '2026-11-19', T1 = '2026-11-20', T2 = '2026-11-21', T3 = '2026-11-22', QUA = '2026-11-18';
  await h.go('#/cai-dat');
  await h.waitFor('h1');
  if (role !== 'chu') {
    h.check(!h.$('#sec-nghi') && !h.has('Ngày nghỉ, giờ riêng'), 'Quản lý không thấy mục Ngày nghỉ, giờ riêng');
    h.noOverflow(); h.strange();
    return;
  }
  const sec = () => h.$('#sec-nghi');
  if (!h.check(!!(await h.waitFor('#sec-nghi')), 'Chủ thấy mục #sec-nghi')) return;
  const row = (d) => h.$(`#sec-nghi .nghi-row[data-date="${d}"]`);
  const rowText = (d) => (row(d)?.textContent || '').replace(/\s+/g, ' ').trim();
  h.check(sec()?.querySelector('h2')?.textContent.trim() === 'Ngày nghỉ, giờ riêng', 'có mục Ngày nghỉ, giờ riêng');
  h.check(sec()?.previousElementSibling?.querySelector('h2')?.textContent.trim() === 'Giờ mở cửa và quy định', 'nằm ngay sau Giờ mở cửa và quy định');
  h.check(h.$('[data-act="nghi-add"]')?.textContent.trim() === '+ Thêm ngày', 'nút + Thêm ngày');
  const openAdd = async () => { await h.click('[data-act="nghi-add"]'); return h.waitFor('#f-nghi'); };
  const save = async () => { await h.click('#f-nghi [type="submit"]'); await h.settle(); };

  // 1. Ngày mai nghỉ cả ngày, ghi chú Nghỉ Tết
  const f = await openAdd();
  const dIn = f?.querySelector('input[name="date"]'), nIn = f?.querySelector('input[name="note"]');
  h.check(!!dIn && dIn.type === 'date' && dIn.min === T && !dIn.disabled, 'khung thêm: ô ngày từ hôm nay');
  h.check(!!nIn && nIn.maxLength === 100 && nIn.placeholder === 'Ví dụ: Nghỉ Tết', 'khung thêm: ghi chú tối đa 100 chữ, gợi ý Ví dụ: Nghỉ Tết');
  h.check(!!f?.querySelector('input[name="kind"][value="nghi"]') && !!f?.querySelector('input[name="kind"][value="gio"]') && (f?.textContent || '').includes('Nghỉ cả ngày') && (f?.textContent || '').includes('Mở từ'),
    'khung thêm: 2 lựa chọn Nghỉ cả ngày / Mở từ … đến …');
  h.check(['open', 'close'].every((n) => { const x = f?.querySelector(`input[name="${n}"]`); return x && x.type === 'time' && x.step === '1800'; }), 'khung thêm: 2 ô giờ bước 30 phút');
  h.noOverflow('(khung thêm ngày)'); h.strange();
  await h.fill('#f-nghi input[name="date"]', T1);
  await h.click('#f-nghi input[name="kind"][value="nghi"]');
  await h.fill('#f-nghi input[name="note"]', 'Nghỉ Tết');
  await save();
  await h.waitFor(() => row(T1));
  h.check(!h.$('#f-nghi'), 'lưu xong đóng khung');
  h.check(rowText(T1).includes('Thứ 6, 20/11') && rowText(T1).includes('Nghỉ cả ngày') && rowText(T1).includes('Nghỉ Tết'), 'dòng ngày mai: Thứ 6, 20/11 · Nghỉ cả ngày · Nghỉ Tết (' + rowText(T1) + ')');
  // Dữ liệu mẫu có Khách mẫu 3 đặt Box 1 lúc 10:00 ngày mai → ngày nghỉ: mọi lượt của ngày đó cần gọi báo
  const a1 = await h.waitFor('#nghi-anh'), a1t = (a1?.textContent || '').replace(/\s+/g, ' ');
  h.check(!!a1 && a1t.includes('Ngày này đang có 1 lượt đặt') && a1t.includes('10:00') && a1t.includes('Box 1') && !!a1.querySelector('a[href="tel:0900000003"]'),
    'ngày nghỉ có lượt mẫu 10:00: khung gọi khách (' + a1t.slice(0, 120) + ')');
  // Lưu xong mà có lượt cần gọi: chữ Đã lưu nằm ngay trong khung, không bật dòng báo nổi (trên điện thoại dòng báo đè lên cuối khung)
  const toastOf = (s) => h.$$('#toasts .toast').filter((t) => t.textContent.includes(s));
  h.check(a1t.includes('Đã lưu Thứ 6, 20/11') && !toastOf('20/11').length,
    'có lượt cần gọi: chữ Đã lưu trong khung, không bật dòng báo nổi đè lên khung (' + toastOf('20/11').length + ' dòng báo)');
  await h.click('#nghi-anh [data-act="close"]');

  // 2. Ngày kia mở 14:00–20:00, sửa thành 15:00 (ô ngày khoá khi sửa)
  await openAdd();
  await h.fill('#f-nghi input[name="date"]', T2);
  await h.click('#f-nghi input[name="kind"][value="gio"]');
  await h.fill('#f-nghi input[name="open"]', '14:00');
  await h.fill('#f-nghi input[name="close"]', '20:00');
  await save();
  await h.waitFor(() => row(T2));
  h.check(rowText(T2).includes('Mở 14:00 – 20:00'), 'dòng ngày kia: Mở 14:00 – 20:00 (' + rowText(T2) + ')');
  h.check(!h.$('#nghi-anh'), 'ngày không có lượt đặt: không hiện khung gọi khách');
  h.check(h.$$('#sec-nghi .nghi-row').map((r) => r.dataset.date).join() === [T1, T2].join(), 'các dòng xếp theo ngày');
  await h.click(row(T2)?.querySelector('[data-act="nghi-edit"]'));
  await h.waitFor('#f-nghi');
  h.check(h.$('#f-nghi input[name="date"]')?.value === T2 && h.$('#f-nghi input[name="date"]')?.disabled === true, 'khung sửa: ô ngày khoá');
  h.check(h.$('#f-nghi input[name="kind"][value="gio"]')?.checked && h.$('#f-nghi input[name="open"]')?.value === '14:00' && h.$('#f-nghi input[name="close"]')?.value === '20:00', 'khung sửa: đúng giờ đang lưu');
  await h.fill('#f-nghi input[name="open"]', '15:00');
  await save();
  await h.waitFor(() => rowText(T2).includes('Mở 15:00 – 20:00'));
  h.check(rowText(T2).includes('Mở 15:00 – 20:00'), 'sửa thành Mở 15:00 – 20:00');
  const sd = ((await store.getSettings()).specialDays || []).find((d) => d.date === T2);
  h.check(!!sd && sd.open === '15:00' && sd.close === '20:00' && sd.closed === false, 'đã lưu 15:00 – 20:00');

  // 3. Lỗi máy chủ (14:15): chữ đỏ trong khung, khung còn mở
  await openAdd();
  await h.fill('#f-nghi input[name="date"]', T3);
  await h.click('#f-nghi input[name="kind"][value="gio"]');
  await h.fill('#f-nghi input[name="open"]', '14:15');
  await h.fill('#f-nghi input[name="close"]', '20:00');
  await save();
  const e = await h.waitFor(() => h.$('#f-nghi .err')?.textContent.trim());
  h.check(e === 'Giờ mở / đóng cửa phải tròn giờ hoặc rưỡi (vd 08:00, 08:30)' && !!h.$('#f-nghi'), 'lỗi máy chủ hiện chữ đỏ trong khung, khung còn mở (' + e + ')');
  await h.click('.sheet [data-act="close"]');

  // 4. Ngày có lượt đặt 10:00 → lưu giờ riêng 12:00–22:00: khung gọi khách, lượt vẫn còn trên Bảng box
  await store.createBooking({ date: T3, startMin: 600, durMin: 120, boxIds: ['b3'], people: 2, name: 'Khách sáng thử', phone: '0900000088', channel: 'tiktok', note: '' });
  await openAdd();
  await h.fill('#f-nghi input[name="date"]', T3);
  await h.click('#f-nghi input[name="kind"][value="gio"]');
  await h.fill('#f-nghi input[name="open"]', '12:00');
  await h.fill('#f-nghi input[name="close"]', '22:00');
  await save();
  const anh = await h.waitFor('#nghi-anh');
  const at = (anh?.textContent || '').replace(/\s+/g, ' ');
  h.check(!!anh && at.includes('Ngày này đang có 1 lượt đặt') && at.includes('Web không tự huỷ hay đổi lượt nào, gọi báo khách giúp quán.'), 'khung lượt bị ảnh hưởng: đúng câu (' + at.slice(0, 160) + ')');
  h.check(at.includes('10:00') && at.includes('Box 3') && at.includes('Khách sáng thử') && !!anh?.querySelector('a[href="tel:0900000088"]'), 'dòng lượt: 10:00 · Box 3 · tên · số bấm gọi');
  h.check(!!row(T3) && rowText(T3).includes('Mở 12:00 – 22:00'), 'ngày giờ riêng đã lưu dù có lượt bị ảnh hưởng');
  h.check(at.includes('Đã lưu') && !toastOf('22/11').length, 'khung gọi khách (giờ riêng): chữ Đã lưu trong khung, không bật dòng báo nổi');
  h.noOverflow('(khung gọi khách)'); h.strange();
  await h.click('#nghi-anh [data-act="close"]');
  h.check(!h.$('#nghi-anh'), 'đóng khung gọi khách');
  const v = (await store.visitsRange(T3, T3)).find((x) => x.customerId && x.status === 'dat');
  h.check(!!v && v.startMin === 600 && v.durMin === 120, 'lượt 10:00 vẫn Đã đặt, không đổi giờ');
  await h.go('#/bang?date=' + T3);
  h.check(!!(await h.waitFor(() => v && h.$(`#tl [data-visit="${v.id}"]`))), 'lượt 10:00 vẫn còn trên Bảng box');

  // 5. Xoá → dòng mất
  await h.go('#/cai-dat');
  await h.waitFor(() => row(T1));
  await h.click(row(T1)?.querySelector('[data-act="nghi-del"]'));
  await h.waitFor(() => !row(T1));
  h.check(!row(T1) && !!row(T2), 'xoá ngày mai: dòng mất, ngày kia còn');
  h.check(!((await store.getSettings()).specialDays || []).some((d) => d.date === T1), 'đã xoá trong kho');

  // 5b. Xoá ngày riêng mở sớm 06:00 có lượt 06:30 (ngoài giờ chung 08:00): khung gọi khách báo đã bỏ ngày riêng ngay trong khung, không bật dòng báo nổi
  const T4 = '2026-11-23';
  await store.saveSpecialDay({ date: T4, closed: false, open: '06:00', close: '23:00', note: '' });
  await store.createBooking({ date: T4, startMin: 390, durMin: 120, boxIds: ['b4'], people: 1, name: 'Khách sớm thử', phone: '0900000077', channel: 'tiktok', note: '' });
  await h.go('#/bang'); await h.go('#/cai-dat');
  await h.waitFor(() => row(T4));
  await h.click(row(T4)?.querySelector('[data-act="nghi-del"]'));
  const a5 = await h.waitFor('#nghi-anh'), a5t = (a5?.textContent || '').replace(/\s+/g, ' ');
  h.check(!!a5 && a5t.includes('Đã bỏ ngày riêng') && a5t.includes('06:30') && !toastOf('23/11').length,
    'xoá ngày riêng có lượt ngoài giờ chung: khung gọi khách báo đã bỏ, không bật dòng báo nổi (' + a5t.slice(0, 140) + ')');
  h.check(!row(T4), 'xoá xong: dòng 23/11 mất');
  h.noOverflow('(khung gọi khách khi xoá)'); h.strange();
  await h.click('#nghi-anh [data-act="close"]');

  // 5c. (22/12) Phiếu 2 box ngoài giờ riêng: khung gọi khách ghi MỘT dòng cho phiếu (cả 2 box), đếm theo phiếu
  const T5 = '2026-11-24';
  await store.createBooking({ date: T5, startMin: 600, durMin: 120, boxIds: ['b5', 'b6'], people: 4, name: 'Khách hai box', phone: '0900000055', channel: 'goi', note: '' });
  await openAdd();
  await h.fill('#f-nghi input[name="date"]', T5);
  await h.click('#f-nghi input[name="kind"][value="gio"]');
  await h.fill('#f-nghi input[name="open"]', '12:00');
  await h.fill('#f-nghi input[name="close"]', '22:00');
  await save();
  const a6 = await h.waitFor('#nghi-anh'), a6t = (a6?.textContent || '').replace(/\s+/g, ' ');
  const li6 = a6 ? Array.from(a6.querySelectorAll('.nghi-anh-list li')) : [];
  h.check(!!a6 && a6t.includes('Ngày này đang có 1 lượt đặt') && li6.length === 1 && li6[0].textContent.includes('Box 5, Box 6')
    && a6.querySelectorAll('a[href="tel:0900000055"]').length === 1, 'phiếu 2 box: một dòng ghi Box 5, Box 6, một số gọi (' + a6t.slice(0, 160) + ')');
  h.noOverflow('(khung gọi khách phiếu 2 box)'); h.strange();
  await h.click('#nghi-anh [data-act="close"]');

  // 6. Ngày đã qua: không hiện ở thẻ, kho vẫn giữ (báo cáo còn dùng)
  clock.set(time.atMs('2026-11-17', 600));
  await store.saveSpecialDay({ date: QUA, closed: true, note: 'Đã qua' });
  clock.set(time.atMs(T, 872));
  await h.go('#/bang'); await h.go('#/cai-dat');
  await h.waitFor('#sec-nghi');
  h.check(!row(QUA) && !!row(T2), 'ngày đã qua không hiện ở thẻ');
  h.check(((await store.getSettings()).specialDays || []).some((d) => d.date === QUA), 'ngày đã qua vẫn còn trong kho');
  h.noOverflow('(danh sách ngày)'); h.strange();
}
