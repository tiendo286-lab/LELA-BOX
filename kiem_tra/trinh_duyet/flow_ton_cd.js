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
  // Hotline gõ dạng +84 (người duyệt 22/12): lưu thành số 0… — nút gọi trên trang khách bỏ dấu +, để nguyên thì gọi sai số
  for (const [inp, want] of [['+84 366 928 097', '0366 928 097'], ['+84 0366 928 097', '0366 928 097'], ['84366928097', '0366928097']]) {
    clearToasts();
    await h.fill('#set-phone', inp);
    await h.click('[data-act="save-online"]');
    const got = (await store.getSettings()).shopPhone;
    h.check(got === want && h.$('#set-phone').value === want && toasts('ok').includes('Đã lưu'), `hotline "${inp}" → lưu "${want}" (${got})`);
  }
  clearToasts();
  await h.fill('#set-phone', '+1 555 123 4567');
  await h.click('[data-act="save-online"]');
  h.check(toasts('err').some((t) => t.includes('Hotline')) && (await store.getSettings()).shopPhone === '0366928097', 'hotline số nước ngoài (+1 …): báo lỗi, không lưu');
  await h.fill('#set-phone', '0366 928 097');
  await h.click('[data-act="save-online"]');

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
  // (người duyệt 22/12) Máy khác vừa thêm một người sau khi trang đã mở: dòng mới lưu xong phải nhận đúng mã của chính nó (khớp email)
  await store.saveStaff({ name: 'Người Máy Khác', role: 'nv', email: 'may.khac@example.com' });
  await h.click('[data-act="add-staff"]');
  const sr2 = h.$$('#staff .staff-row').pop();
  await h.fill(sr2.querySelector('[name=name]'), 'Thử Dòng Hai');
  await h.fill(sr2.querySelector('[name=email]'), 'dong.hai@example.com');
  await h.click(sr2.querySelector('[data-act="save-staff"]'));
  const idOf = async (em) => ((await store.listStaff()).find((u) => u.email === em) || {}).id;
  h.check(!!sr2.dataset.id && sr2.dataset.id === (await idOf('dong.hai@example.com')), 'máy khác vừa thêm người: dòng mới vẫn nhận đúng mã của mình');
  await h.fill(sr2.querySelector('[name=name]'), 'Thử Dòng Hai Sửa');
  await h.click(sr2.querySelector('[data-act="save-staff"]'));
  const s4 = await store.listStaff();
  h.check(s4.some((u) => u.name === 'Người Máy Khác' && u.email === 'may.khac@example.com') && s4.some((u) => u.name === 'Thử Dòng Hai Sửa'), 'sửa dòng mới không đè lên người của máy khác');
  // Hai dòng mới bấm Lưu gần nhau lúc mạng chậm: mỗi dòng nhận mã của chính nó
  const ss0 = store.saveStaff;
  store.saveStaff = async (u) => { await h.sleep(250); return ss0.call(store, u); };
  await h.click('[data-act="add-staff"]'); await h.click('[data-act="add-staff"]');
  const [ra, rb] = h.$$('#staff .staff-row').slice(-2);
  await h.fill(ra.querySelector('[name=name]'), 'Dòng A'); await h.fill(ra.querySelector('[name=email]'), 'dong.a@example.com');
  await h.fill(rb.querySelector('[name=name]'), 'Dòng B'); await h.fill(rb.querySelector('[name=email]'), 'dong.b@example.com');
  ra.querySelector('[data-act="save-staff"]').click(); await h.sleep(30); rb.querySelector('[data-act="save-staff"]').click();
  await h.sleep(800); await h.settle();
  store.saveStaff = ss0;
  h.check(ra.dataset.id === (await idOf('dong.a@example.com')) && rb.dataset.id === (await idOf('dong.b@example.com')) && ra.dataset.id !== rb.dataset.id,
    'hai dòng mới lưu chồng nhau: mỗi dòng đúng mã của mình');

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
  // (người duyệt 22/12) Mạng chậm: bấm Lưu 2 lần + Cửa sổ lúc đang tải lượt đặt → chỉ một khung hỏi, nút của dòng khoá tới khi xong
  const vr0 = store.visitsRange, wn0 = !!(await boxOf('b3')).window;
  store.visitsRange = async (...a) => { await h.sleep(400); return vr0.apply(store, a); };
  await h.fill(boxRow('b3').querySelector('[name=active]'), false);
  const sv = boxRow('b3').querySelector('[data-act="save-box"]');
  sv.click(); sv.click(); boxRow('b3').querySelector('[data-act="window"]').click();
  await h.sleep(900); await h.settle();
  h.check(h.$$('#box-pause').length === 1, 'bấm Lưu 2 lần + Cửa sổ lúc đang tải: chỉ một khung hỏi (' + h.$$('#box-pause').length + ')');
  h.check(sv.disabled === true && boxRow('b3').querySelector('[data-act="window"]').disabled === true, 'đang hỏi: nút Lưu / Cửa sổ của dòng bị khoá');
  // Đóng khung bằng ✕ = Thôi: box vẫn dùng, ô tích bật lại, cửa sổ không đổi, mở khoá nút
  await h.click('#box-pause [data-act="close"]');
  await h.sleep(80); await h.settle();
  const b3x = await boxOf('b3');
  h.check(!h.$('#box-pause') && boxRow('b3').querySelector('[name=active]').checked && b3x.active !== false && !!b3x.window === wn0 && sv.disabled === false,
    'đóng khung bằng ✕: như Thôi, không đổi gì, mở khoá nút');
  store.visitsRange = vr0;
  // Bỏ tích rồi bấm Cửa sổ, đóng khung bằng Esc: box vẫn dùng, vẫn đổi cửa sổ (đã bấm Cửa sổ)
  await h.fill(boxRow('b3').querySelector('[name=active]'), false);
  await h.click(boxRow('b3').querySelector('[data-act="window"]'));
  await h.waitFor('#box-pause');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await h.sleep(80); await h.settle();
  const b3w = await boxOf('b3');
  h.check(!h.$('#box-pause') && b3w.active !== false && !!b3w.window !== wn0 && boxRow('b3').querySelector('[name=active]').checked, 'bỏ tích rồi bấm Cửa sổ, Esc: box vẫn dùng, vẫn đổi cửa sổ');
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
  // (người duyệt 22/12, cùng gốc A10) Báo cáo: chú thích nói đúng cách tính mới — ngày nghỉ đã có khách ngồi vẫn tính
  const clock = await import('/js/clock.js'), time = await import('/js/time.js');
  const now0 = clock.now();
  clock.set(time.atMs('2026-11-18', 480));
  await store.saveSpecialDay({ date: '2026-11-18', closed: true, note: '' });
  clock.set(now0);
  await h.go('#/bao-cao');
  await h.waitFor('.occ');
  const occNote = (h.$('.occ > p.small.muted')?.textContent || '').replace(/\s+/g, ' ');
  h.check(occNote.includes('Ngày nghỉ không có khách không tính') && occNote.includes('vẫn có khách ngồi thì tính theo giờ chung'), 'Báo cáo: chú thích ngày nghỉ đúng cách tính mới (' + occNote + ')');
  const lostNote = h.$$('.occ p.small.muted').map((p) => p.textContent).find((t) => t.startsWith('Cách tính')) || '';
  h.check(lostNote.includes('quán nghỉ') && lostNote.includes('ngoài giờ mở'), 'Báo cáo: giờ mất không tính lượt nhả vì quán nghỉ / ngoài giờ mở (' + lostNote.slice(-120) + ')');
  h.noOverflow(); h.strange();
}
