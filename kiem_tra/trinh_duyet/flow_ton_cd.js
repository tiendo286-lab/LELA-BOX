// Sửa tồn 22/12 — Cài đặt (Chủ): tạm ngừng box còn lượt đặt thì hỏi lại (A1) · nhân viên mới bấm Lưu 2 lần không trùng (A12)
// · hotline kiểm dạng, bỏ ô Link TikTok không còn dùng, chữ "nhận đặt qua hotline" (A13). Đồng hồ giả 19/11/2026 14:32.
export default async function (h) {
  const store = window.__lela.store;
  const T1 = '2026-11-20';
  const st0 = await store.getSettings();
  await store.saveSettings({ ...st0, tiktokUrl: 'https://www.tiktok.com/@lela.thu' });
  await store.createBooking({ date: T1, startMin: 1140, durMin: 120, boxIds: ['b3'], people: 1, name: 'Khách Tạm Ngừng', phone: '0911000301', channel: 'goi', note: '' });
  await h.go('#/bang'); await h.go('#/cai-dat');
  await h.waitFor('#sec-online');
  const toasts = (kind) => h.$$('#toasts .toast' + (kind ? '.' + kind : '')).map((t) => t.textContent);
  const clearToasts = () => h.$$('#toasts .toast').forEach((t) => t.remove());

  // A13. Khách tự đặt qua link: hotline kiểm dạng; không còn ô Link TikTok; chữ đúng với trang khách
  const sec = (h.$('#sec-online')?.textContent || '').replace(/\s+/g, ' ');
  h.check(!h.$('#set-tiktok') && !sec.includes('Link TikTok'), 'không còn ô Link TikTok (trang khách không dùng nữa)');
  h.check(sec.includes('Hiện quán nhận đặt qua hotline') && !sec.includes('qua tin nhắn'), 'chữ khi tắt đặt online: nhận đặt qua hotline');
  clearToasts();
  await h.fill('#set-phone', 'abc');
  await h.click('[data-act="save-online"]');
  h.check(toasts('err').some((t) => t.includes('Hotline')) && (await store.getSettings()).shopPhone === (st0.shopPhone || ''),
    'hotline "abc": báo lỗi, không lưu (' + toasts('err').join(' | ') + ')');
  clearToasts();
  await h.fill('#set-phone', '0366 928 097');
  await h.click('[data-act="save-online"]');
  const st1 = await store.getSettings();
  h.check(st1.shopPhone === '0366 928 097' && toasts('ok').includes('Đã lưu'), 'hotline đúng dạng: lưu được');
  h.check(st1.tiktokUrl === 'https://www.tiktok.com/@lela.thu', 'lưu không xoá link TikTok cũ ở máy chủ');

  // A12. Nhân viên mới: bấm Lưu 2 lần liền chỉ tạo 1 người; lưu xong dòng nhận mã, sửa tiếp là sửa đúng người đó
  const n0 = (await store.listStaff()).length;
  await h.click('[data-act="add-staff"]');
  const sr = h.$$('#staff .staff-row').pop();
  await h.fill(sr.querySelector('[name=name]'), 'Thử Hai Lần');
  await h.fill(sr.querySelector('[name=email]'), 'hai.lan@example.com');
  const sb = sr.querySelector('[data-act="save-staff"]');
  sb.click(); sb.click();
  await h.sleep(150); await h.settle();
  const s1 = await store.listStaff();
  h.check(s1.length === n0 + 1, `bấm Lưu 2 lần: chỉ thêm 1 nhân viên (${n0} → ${s1.length})`);
  h.check(!!sr.dataset.id && s1.some((u) => u.id === sr.dataset.id), 'lưu xong dòng mới nhận mã nhân viên');
  await h.fill(sr.querySelector('[name=name]'), 'Thử Đổi Tên');
  await h.click(sr.querySelector('[data-act="save-staff"]'));
  const s2 = await store.listStaff();
  h.check(s2.length === n0 + 1 && s2.some((u) => u.name === 'Thử Đổi Tên') && !s2.some((u) => u.name === 'Thử Hai Lần'), 'sửa tên dòng vừa thêm: sửa đúng người, không thêm mới');

  // A1. Tạm ngừng box còn lượt đặt trong 7 ngày tới → hỏi lại, liệt kê lượt; Thôi thì giữ box đang dùng
  const boxRow = (id) => h.$(`.box-row[data-id="${id}"]`);
  const boxOf = async (id) => (await store.listBoxes({ all: true })).find((b) => b.id === id);
  await h.fill(boxRow('b3').querySelector('[name=active]'), false);
  await h.click(boxRow('b3').querySelector('[data-act="save-box"]'));
  const p1 = await h.waitFor('#box-pause'), p1t = (p1?.textContent || '').replace(/\s+/g, ' ');
  h.check(!!p1 && p1t.includes('Box 3') && p1t.includes('1 lượt đặt') && p1t.includes('Khách Tạm Ngừng') && p1t.includes('19:00') && p1t.includes('20/11'),
    'tạm ngừng Box 3 còn lượt: hỏi lại, liệt kê lượt (' + p1t.slice(0, 200) + ')');
  h.check(p1t.includes('tự chuyển'), 'khung hỏi nói rõ web tự chuyển lượt sang box trống');
  h.noOverflow('(khung tạm ngừng box)'); h.strange();
  await h.click('#box-pause [data-act="pause-no"]');
  h.check(!h.$('#box-pause') && boxRow('b3').querySelector('[name=active]').checked && (await boxOf('b3')).active !== false, 'bấm Thôi: Box 3 vẫn đang dùng');
  // Bỏ tích rồi bấm Tầng: cũng hỏi lại; Vẫn tạm ngừng → lưu cả tạm ngừng lẫn tầng
  const f0 = Number((await boxOf('b3')).floor) === 2 ? 2 : 1;
  await h.fill(boxRow('b3').querySelector('[name=active]'), false);
  await h.click(boxRow('b3').querySelector('[data-act="floor"]'));
  h.check(!!(await h.waitFor('#box-pause')), 'bỏ tích rồi bấm Tầng: cũng hỏi lại');
  await h.click('#box-pause [data-act="pause-yes"]');
  await h.settle();
  const b3 = await boxOf('b3');
  h.check(!h.$('#box-pause') && b3.active === false && (Number(b3.floor) === 2 ? 2 : 1) !== f0, 'Vẫn tạm ngừng: Box 3 tạm ngừng và đổi tầng');
  const lv = (await store.visitsRange(T1, T1)).find((v) => v.boxId === 'b3' && v.status === 'dat');
  h.check(!!lv, 'lượt đặt của Box 3 vẫn còn (web tự chuyển khi tới gần giờ)');
  // Box không có lượt đặt (dữ liệu mẫu: Box 4, 5 có nhóm đặt sẵn — dùng Box 10): tạm ngừng luôn, không hỏi
  h.check(!(await store.visitsRange('2026-11-19', '2026-11-25')).some((v) => v.boxId === 'b10' && v.status === 'dat'), 'Box 10 không có lượt đặt (đầu bài)');
  clearToasts();
  await h.fill(boxRow('b10').querySelector('[name=active]'), false);
  await h.click(boxRow('b10').querySelector('[data-act="save-box"]'));
  h.check(!h.$('#box-pause') && (await boxOf('b10')).active === false && toasts('ok').includes('Đã lưu'), 'Box 10 không có lượt: tạm ngừng luôn, không hỏi');
  // Bật lại không hỏi
  await h.fill(boxRow('b10').querySelector('[name=active]'), true);
  await h.click(boxRow('b10').querySelector('[data-act="save-box"]'));
  h.check(!h.$('#box-pause') && (await boxOf('b10')).active !== false, 'bật lại Box 10: không hỏi');
  h.noOverflow(); h.strange();
}
