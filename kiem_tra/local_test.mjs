import { t, eq, done } from './t.mjs';
import { atMs, addDays } from '../docs/js/time.js';
import * as clock from '../docs/js/clock.js';
import { createLocalStore } from '../docs/js/store/local.js';

const D = '2026-11-19';
const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };
const fresh = async (who = 'u_a') => { clock.set(atMs(D, 600)); const s = createLocalStore({ storage: mem(), seed: false }); await s.login(who); return s; };
const B = (o = {}) => ({ name: 'Minh', phone: '0987 654 321', tiktok: '@minh', channel: 'tiktok', date: D, startMin: 660, durMin: 180, people: 5, note: '', boxIds: ['b1', 'b2'], ...o });
const code = async (fn) => { try { await fn(); return 'OK'; } catch (e) { return e.code || String(e); } };

await t('mặc định 12 box + cài đặt', async () => { const s = await fresh(); eq([(await s.listBoxes({ all: true })).length, (await s.getSettings()).freeMin], [12, 180]); });
await t('phiếu nhóm 2 box → 2 lượt dat', async () => {
  const s = await fresh(); const r = await s.createBooking(B());
  eq([r.visits.length, r.visits.map((v) => v.status).join(), r.visits.map((v) => v.people).join()], [2, 'dat,dat', '3,2']);
});
await t('log có người làm', async () => { const s = await fresh(); const r = await s.createBooking(B()); eq(r.visits[0].log[0].by, 'Nhân viên A (thử)'); });
await t('đặt trùng → TRUNG', async () => { const s = await fresh(); await s.createBooking(B()); eq(await code(() => s.createBooking(B({ boxIds: ['b2'], startMin: 720 }))), 'TRUNG'); });
await t('thiếu SĐT → LOI', async () => { const s = await fresh(); eq(await code(() => s.createBooking(B({ phone: '' }))), 'LOI'); });
await t('khách gắn theo SĐT', async () => {
  const s = await fresh(); const a = await s.createBooking(B()); const b = await s.createBooking(B({ name: 'Minh Anh', phone: '0987654321', boxIds: ['b3'] }));
  eq([a.booking.customerId === b.booking.customerId, (await s.snapshot(D)).customers.find((c) => c.id === a.booking.customerId).name], [true, 'Minh Anh']);
});
await t('nhom_ve_lech', async () => {
  const s = await fresh(); const r = await s.createBooking(B());
  clock.set(atMs(D, 660)); await s.checkIn(r.visits[0].id); await s.checkIn(r.visits[1].id);
  clock.set(atMs(D, 660 + 185)); const x = await s.checkOut(r.visits[0].id);
  clock.set(atMs(D, 660 + 241)); const y = await s.checkOut(r.visits[1].id);
  eq([x.minutes, x.extra, y.minutes, y.extra], [185, 0, 241, 2]);
});
await t('nhom_huy chỉ huỷ lượt còn dat', async () => {
  const s = await fresh(); const r = await s.createBooking(B());
  clock.set(atMs(D, 660)); await s.checkIn(r.visits[0].id); await s.cancelBooking(r.booking.id);
  const vs = (await s.snapshot(D)).visits; eq([vs.find((v) => v.id === r.visits[0].id).status, vs.find((v) => v.id === r.visits[1].id).status], ['ngoi', 'huy']);
});
await t('walkIn vào box đang ngồi → TRUNG', async () => { const s = await fresh(); await s.walkIn({ boxId: 'b5', people: 2 }); eq(await code(() => s.walkIn({ boxId: 'b5', people: 1 })), 'TRUNG'); });
await t('walkIn vướng lượt đặt vẫn vào', async () => { const s = await fresh(); await s.createBooking(B({ boxIds: ['b1'] })); const v = await s.walkIn({ boxId: 'b1', people: 1, name: 'Khách lẻ' }); eq([v.status, v.guestName], ['ngoi', 'Khách lẻ']); });
await t('noShow', async () => { const s = await fresh(); const r = await s.createBooking(B({ boxIds: ['b1'] })); await s.noShow(r.visits[0].id); eq((await s.snapshot(D)).visits[0].status, 'vang'); });
await t('moveBox sang box đang ngồi → TRUNG, box trống → được', async () => {
  const s = await fresh(); const a = await s.walkIn({ boxId: 'b1', people: 1 }); await s.walkIn({ boxId: 'b2', people: 1 });
  eq([await code(() => s.moveBox(a.id, 'b2')), (await s.moveBox(a.id, 'b9')).boxId], ['TRUNG', 'b9']);
});
await t('editTimes tính lại giờ thêm', async () => {
  const s = await fresh(); const v = await s.walkIn({ boxId: 'b1', people: 1 }); clock.set(atMs(D, 600 + 200)); await s.checkOut(v.id);
  clock.set(atMs(D, 900)); const e = await s.editTimes(v.id, { inAt: atMs(D, 600), outAt: atMs(D, 600 + 250) }); eq([e.minutes, e.extra], [250, 2]);
});
await t('updateBooking không trùng chính nó + đổi box', async () => {
  const s = await fresh(); const r = await s.createBooking(B());
  const u = await s.updateBooking(r.booking.id, B({ boxIds: ['b2', 'b3'], people: 6 }));
  const live = u.visits.filter((v) => v.status === 'dat').map((v) => v.boxId).sort().join();
  eq([live, u.visits.find((v) => v.boxId === 'b1').status], ['b2,b3', 'huy']);
});
// 22/12: bản chạy thử kiểm giống máy chủ (tệp 03: moveBeforeMin 0–60; app__check_sit: box tạm ngừng không cho khách vào / chuyển khách đang ngồi tới)
await t('saveSettings moveBeforeMin ngoài 0–60 → LOI', async () => {
  const s = await fresh('u_chu'); const st = await s.getSettings();
  eq([await code(() => s.saveSettings({ ...st, moveBeforeMin: 90 })), await code(() => s.saveSettings({ ...st, moveBeforeMin: -5 })), await code(() => s.saveSettings({ ...st, moveBeforeMin: 30 }))], ['LOI', 'LOI', 'OK']);
});
await t('box tạm ngừng: khách vãng lai / khách đặt vào / chuyển khách đang ngồi tới → LOI', async () => {
  const s = await fresh('u_chu');
  const k = await s.createBooking(B({ boxIds: ['b6'], startMin: 600 }));
  const ngoi = await s.walkIn({ boxId: 'b1', people: 1 });
  const bx = await s.listBoxes({ all: true });
  for (const id of ['b5', 'b6']) await s.saveBox({ ...bx.find((b) => b.id === id), active: false });
  eq([await code(() => s.walkIn({ boxId: 'b5', people: 1 })), await code(() => s.checkIn(k.visits[0].id)), await code(() => s.moveBox(ngoi.id, 'b5'))], ['LOI', 'LOI', 'LOI']);
});
await t('nv saveSettings → QUYEN, chu được', async () => {
  const s = await fresh(); const st = await s.getSettings(); const a = await code(() => s.saveSettings({ ...st, close: '22:00' }));
  await s.login('u_chu'); await s.saveSettings({ ...st, close: '22:00' }); eq([a, (await s.getSettings()).close], ['QUYEN', '22:00']);
});
await t('findCustomers theo SĐT có dấu cách', async () => { const s = await fresh(); await s.createBooking(B()); eq((await s.findCustomers('987 654'))[0].customer.name, 'Minh'); });
await t('lưu bền qua storage', async () => {
  clock.set(atMs(D, 600)); const st = mem(); const a = createLocalStore({ storage: st, seed: false }); await a.login('u_a'); await a.walkIn({ boxId: 'b4', people: 1 });
  const b = createLocalStore({ storage: st, seed: false }); eq([(await b.snapshot(D)).visits.length, (await b.me()).id], [1, 'u_a']);
});
await t('storage hỏng → volatile', async () => { const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } }; const s = createLocalStore({ storage: bad, seed: false }); eq(s.volatile, true); });
await t('dữ liệu mẫu có đủ trạng thái', async () => {
  clock.set(atMs(D, 872)); const s = createLocalStore({ storage: mem(), seed: true }); const vs = (await s.snapshot(D)).visits;
  eq([vs.filter((v) => v.status === 'ngoi').length >= 3, vs.some((v) => v.status === 'dat'), (await s.visitsRange('2026-11-13', '2026-11-18')).some((v) => v.status === 've')], [true, true, true]);
});
await t('C1 checkOut với giờ ra truyền vào (quên bấm, hôm sau mới bấm)', async () => {
  const s = await fresh(); const v = await s.walkIn({ boxId: 'b1', people: 1 });
  clock.set(atMs('2026-11-20', 540)); const r = await s.checkOut(v.id, atMs(D, 600 + 250));
  eq([r.minutes, r.extra], [250, 2]);
});
await t('C1 checkOut giờ ra trước giờ vào → LOI, lượt vẫn đang ngồi', async () => {
  const s = await fresh(); const v = await s.walkIn({ boxId: 'b1', people: 1 });
  const c = await code(() => s.checkOut(v.id, atMs(D, 500)));
  eq([c, (await s.snapshot(D)).visits[0].status], ['LOI', 'ngoi']);
});
await t('I1 editTimes sai không để lại dữ liệu hỏng', async () => {
  const s = await fresh(); const v = await s.walkIn({ boxId: 'b1', people: 1 }); clock.set(atMs(D, 660)); await s.checkOut(v.id);
  const c = await code(() => s.editTimes(v.id, { outAt: atMs(D, 500) }));
  const x = (await s.snapshot(D)).visits[0]; eq([c, x.outAt, x.minutes], ['LOI', atMs(D, 660), 60]);
});
await t('giờ mở cửa phải tròn :00 / :30', async () => {
  const s = await fresh('u_chu'); const st = await s.getSettings();
  eq([await code(() => s.saveSettings({ ...st, open: '08:15' })), await code(() => s.saveSettings({ ...st, open: '08:30' }))], ['LOI', 'OK']);
});

// ===== Đặt chỗ công khai (03/12) =====
const NOWP = atMs(D, 872); // 14:32
const pubStore = async () => {
  clock.set(NOWP); const s = createLocalStore({ storage: mem(), seed: false });
  await s.login('u_chu');
  for (const n of [1, 2]) await s.saveBox({ id: 'b' + n, name: 'Box ' + n, active: true, sort: n, floor: 1, window: true });
  await s.logout(); return s;
};
const P = (o = {}) => ({ name: 'Lan', phone: '0987654321', date: D, startMin: 915, floor: 1, window: true, captcha: 'x', ...o });
const msg = async (fn) => { try { await fn(); return 'OK'; } catch (e) { return `${e.code}: ${e.message}`; } };

await t('saveBox lưu tầng / cửa sổ', async () => {
  const s = await pubStore(); const b = (await s.listBoxes({ all: true }));
  eq([b[0].floor, b[0].window, b[6].floor, b[6].window], [1, true, 2, false]);
});
await t('pubInfo không cần đăng nhập', async () => { const s = await pubStore(); const i = await s.pubInfo(); eq([i.onlineOn, i.today, i.nowMin, i.open, i.close], [true, D, 872, '08:00', '23:00']); });
await t('pubBook hợp lệ', async () => { const s = await pubStore(); eq(await s.pubBook(P()), { date: D, startMin: 915, holdTo: '18:15', floor: 1, window: true }); });
await t('pubBook ghi kênh link + nhật ký', async () => {
  const s = await pubStore(); await s.pubBook(P()); await s.login('u_a');
  const snap = await s.snapshot(D); const v = snap.visits.find((x) => x.status === 'dat');
  const k = snap.bookings.find((x) => x.id === v.bookingId);
  eq([k.channel, k.createdBy, v.log[0].action, v.boxId], ['link', 'Khách tự đặt', 'Khách tự đặt qua link', 'b1']);
});
await t('pubBook ghi chú của khách: lưu ở phiếu, dài quá thì báo', async () => {
  const s = await pubStore(); await s.pubBook(P({ note: '  cần ổ cắm  ' }));
  await s.login('u_a'); const k = (await s.snapshot(D)).bookings.find((x) => x.channel === 'link');
  eq(k.note, 'Khách ghi: cần ổ cắm');
  const s2 = await pubStore(); let m = '';
  try { await s2.pubBook(P({ note: 'x'.repeat(201) })); } catch (e) { m = e.message; }
  eq(m, 'Ghi chú dài quá (tối đa 200 chữ)');
});
await t('pubBook SĐT khách cũ: giữ tên cũ, tên gõ ghi ở phiếu', async () => {
  const s = await pubStore(); await s.login('u_a');
  const w = await s.walkIn({ boxId: 'b5', people: 1, name: 'Khách quen', phone: '0911000020' }); await s.checkOut(w.id); await s.logout();
  await s.pubBook(P({ name: 'abc', phone: '0911 000 020', startMin: 1200, floor: 2, window: false }));
  await s.login('u_a'); const sn = await s.snapshot(D);
  const c = sn.customers.find((x) => x.phone === '0911000020'), k = sn.bookings.find((x) => x.customerId === c.id && x.channel === 'link');
  eq([c.name, /abc/.test(k.note)], ['Khách quen', true]);
});
await t('pubBook SĐT +84 trùng', async () => { const s = await pubStore(); await s.pubBook(P()); eq(await msg(() => s.pubBook(P({ phone: '+84 987 654 321', startMin: 1200 }))), 'LOI: Số này đã có lượt đặt, nhắn quán để đổi'); });
await t('pubBook giờ đã qua', async () => { const s = await pubStore(); eq(await msg(() => s.pubBook(P({ startMin: 840 }))), 'LOI: Giờ này đã qua'); });
await t('pubBook sát giờ', async () => { const s = await pubStore(); eq(await msg(() => s.pubBook(P({ startMin: 885 }))), 'LOI: Phải đặt trước ít nhất 30 phút'); });
await t('pubBook tắt online', async () => {
  const s = await pubStore(); await s.login('u_chu'); await s.saveSettings({ onlineOn: false }); await s.logout();
  eq(await msg(() => s.pubBook(P())), 'LOI: Hiện quán nhận đặt qua tin nhắn');
});
await t('pubBook hết loại', async () => {
  const s = await pubStore(); await s.pubBook(P()); await s.pubBook(P({ phone: '0911111111' }));
  eq(await msg(() => s.pubBook(P({ phone: '0922222222' }))), 'TRUNG: Vừa hết box loại này, chọn loại hoặc giờ khác');
});
await t('pubAvail đếm theo loại', async () => {
  const s = await pubStore(); await s.pubBook(P());
  eq((await s.pubAvail(D, 915)).slice(0, 2), [{ floor: 1, window: true, left: 1 }, { floor: 1, window: false, left: 4 }]);
});
await t('tick nhả + chuyển', async () => {
  clock.set(atMs(D, 690)); const s = createLocalStore({ storage: mem(), seed: false }); await s.login('u_a');
  await s.createBooking(B({ boxIds: ['b3'], startMin: 855, people: 1 }));
  await s.walkIn({ boxId: 'b1', people: 1 });
  await s.createBooking(B({ phone: '0911111111', boxIds: ['b1'], startMin: 885, people: 1 }));
  clock.set(NOWP); const r = await s.tick();
  const snap = await s.snapshot(D);
  const nha = (await s.visitsRange(D, D)).find((v) => v.boxId === 'b3');
  const moved = snap.visits.find((v) => v.status === 'dat' && v.startMin === 885);
  eq([r.nha, r.chuyen, nha.status, nha.log.at(-1).action, moved.boxId, moved.log.at(-1).action], [1, 1, 'vang', 'Tự nhả: quá 15 phút chưa đến', 'b2', 'Tự chuyển từ Box 1 vì còn khách']);
});
await t('tick chuyển khỏi box tạm ngừng: nhật ký ghi đúng lý do (22/12)', async () => {
  clock.set(atMs(D, 690)); const s = createLocalStore({ storage: mem(), seed: false }); await s.login('u_chu');
  await s.createBooking(B({ boxIds: ['b1'], startMin: 885, people: 1 }));
  const b1 = (await s.listBoxes({ all: true })).find((b) => b.id === 'b1');
  await s.saveBox({ ...b1, active: false });
  clock.set(NOWP); const r = await s.tick();
  const moved = (await s.snapshot(D)).visits.find((v) => v.status === 'dat' && v.startMin === 885);
  eq([r.chuyen, moved.boxId !== 'b1', moved.log.at(-1).action], [1, true, 'Tự chuyển từ Box 1 vì box tạm ngừng']);
});
await t('đặt 21:00 giữ 120 phút', async () => {
  const s = await fresh(); const r = await s.createBooking(B({ startMin: 1260, boxIds: ['b3'], people: 1 }));
  eq(r.visits[0].durMin, 120);
});
await t('dồn dập → tạm dừng đặt online', async () => {
  const s = await pubStore(); const times = [915, 1095, 1275];
  for (let i = 0; i < 10; i++) await s.pubBook(P({ phone: '09000001' + String(i).padStart(2, '0'), floor: 1, window: false, startMin: times[Math.floor(i / 4)] }));
  eq(await msg(() => s.pubBook(P({ phone: '0933333333' }))), 'LOI: Đặt online đang tạm dừng, vui lòng nhắn quán');
});
await t('dồn dập → tạm dừng 30 phút rồi tự mở', async () => {
  const s = await pubStore();
  const kinds = [[1, true], [1, true], [1, false], [1, false], [1, false], [1, false], [2, false], [2, false], [2, false], [2, false]];   // còn 2 box tầng 2 thường
  for (let i = 0; i < 10; i++) await s.pubBook(P({ phone: '09000002' + String(i).padStart(2, '0'), floor: kinds[i][0], window: kinds[i][1], startMin: 1230 }));
  clock.set(atMs(D, 872 + 20)); const a = await msg(() => s.pubBook(P({ phone: '0933333334', startMin: 1230, floor: 2, window: false })));
  clock.set(atMs(D, 872 + 31)); const b = await msg(() => s.pubBook(P({ phone: '0933333335', startMin: 1230, floor: 2, window: false })));
  eq([a, b], ['LOI: Đặt online đang tạm dừng, vui lòng nhắn quán', 'OK']);
});
// ===== Khách xem / đổi / huỷ lượt của mình (18/12, giống tệp 06) =====
await t('pubLookup số mới: cấp vé, chưa có lượt', async () => {
  const s = await pubStore(); const r = await s.pubLookup({ phone: '0987 654 321' });
  eq([/^[0-9a-f]{64}$/.test(r.ticket), r.booking], [true, null]);
});
await t('pubLookup SĐT sai', async () => { const s = await pubStore(); eq(await msg(() => s.pubLookup({ phone: '0987' })), 'LOI: Số điện thoại chưa đúng'); });
await t('pubLookup thấy lượt: tên che, tự đổi được', async () => {
  const s = await pubStore(); await s.pubBook(P({ name: 'Minh Anh' }));
  const b = (await s.pubLookup({ phone: '0987654321' })).booking;
  eq([b.name, b.startMin, b.holdTo, b.floor, b.window, b.canEdit, b.why, b.count, 'phone' in b], ['M*** A**', 915, '18:15', 1, true, true, '', 1, false]);
});
await t('pubChange đổi giờ + loại, nhật ký Khách tự đổi', async () => {
  const s = await pubStore(); await s.pubBook(P());
  const r = await s.pubLookup({ phone: '0987654321' });
  const x = await s.pubChange({ phone: '0987654321', ticket: r.ticket, bookingId: r.booking.id, date: D, startMin: 1200, floor: 2, window: false });
  await s.login('u_a'); const v = (await s.snapshot(D)).visits.find((y) => y.status === 'dat');
  eq([x.old.startMin, x.booking.startMin, x.booking.holdTo, x.booking.floor, ['b7', 'b8', 'b9', 'b10', 'b11', 'b12'].includes(v.boxId), v.log.pop().action],
    [915, 1200, '23:00', 2, true, 'Khách tự đổi qua link']);
});
await t('pubChange không đổi gì / vé sai', async () => {
  const s = await pubStore(); await s.pubBook(P());
  const r = await s.pubLookup({ phone: '0987654321' });
  const same = { phone: '0987654321', ticket: r.ticket, bookingId: r.booking.id, date: D, startMin: 915, floor: 1, window: true };
  eq([await msg(() => s.pubChange(same)), await msg(() => s.pubChange({ ...same, ticket: 'a'.repeat(64), startMin: 960 }))],
    ['LOI: Chưa đổi gì so với lượt đang giữ', 'LOI: Phiên đã hết hạn, nhập lại số điện thoại']);
});
await t('pubCancel huỷ, tra lại không còn lượt', async () => {
  const s = await pubStore(); await s.pubBook(P());
  const r = await s.pubLookup({ phone: '0987654321' });
  const x = await s.pubCancel({ phone: '0987654321', ticket: r.ticket, bookingId: r.booking.id });
  eq([x.startMin, (await s.pubLookup({ phone: '0987654321', ticket: r.ticket })).booking], [915, null]);
});
await t('pubLookup lượt 2 box → gọi quán; sát giờ → gọi quán', async () => {
  const s = await pubStore(); await s.login('u_a');
  await s.createBooking({ name: 'Nhóm Bạn', phone: '0911000031', tiktok: '', channel: 'tiktok', date: D, startMin: 1200, durMin: 180, people: 4, note: '', boxIds: ['b3', 'b4'] });
  await s.createBooking({ name: 'Sát Giờ', phone: '0911000032', tiktok: '', channel: 'tiktok', date: D, startMin: 885, durMin: 180, people: 1, note: '', boxIds: ['b5'] });
  await s.logout();
  const a = await s.pubLookup({ phone: '0911000031' }), b = await s.pubLookup({ phone: '0911000032' });
  eq([a.booking.why, a.booking.canEdit, b.booking.why, await msg(() => s.pubCancel({ phone: '0911000031', ticket: a.ticket, bookingId: a.booking.id })),
    await msg(() => s.pubCancel({ phone: '0911000032', ticket: b.ticket, bookingId: b.booking.id }))],
    ['nhieu', false, 'muon', 'LOI: Lượt này giữ nhiều box, muốn huỷ vui lòng gọi hotline của quán', 'LOI: Đã quá giờ tự huỷ, vui lòng gọi hotline của quán']);
});

await t('nhân viên ghi 5 giờ → lưu 3 giờ', async () => { const s = await fresh(); const r = await s.createBooking(B({ durMin: 300 })); eq(r.visits.map((v) => v.durMin), [180, 180]); });

// ===== Đợt 2 (thiết kế 18/12): Đã gọi xác nhận, số lần không đến, 3 danh sách trang Khách =====
await t('visitCalled ghi 1 lần', async () => {
  const s = await fresh(); const r = await s.createBooking(B({ boxIds: ['b1'] }));
  await s.visitCalled(r.visits[0].id); const v = await s.visitCalled(r.visits[0].id);
  const ls = v.log.filter((l) => l.action === 'Đã gọi xác nhận');
  eq([ls.length, ls[0].by, ls[0].detail], [1, 'Nhân viên A (thử)', 'Hẹn 11:00 · Box 1']);
});
await t('visitCalled lượt không dat → LOI', async () => {
  const s = await fresh(); const r = await s.createBooking(B({ boxIds: ['b1'] })); await s.noShow(r.visits[0].id);
  eq(await code(() => s.visitCalled(r.visits[0].id)), 'LOI');
});
await t('snapshot noShows: 1 vang + 1 huy → 1', async () => {
  const s = await fresh();
  const a = await s.createBooking(B({ boxIds: ['b1'] })); await s.noShow(a.visits[0].id);
  const b = await s.createBooking(B({ boxIds: ['b2'], startMin: 900 })); await s.cancelBooking(b.booking.id);
  eq((await s.snapshot(D)).customers.find((c) => c.id === a.booking.customerId).noShows, 1);
});
await t('customersLists: moi / nhieu / vang', async () => {
  const s = await fresh(); const O = '2026-11-11';
  clock.set(atMs(O, 600));   // khách cũ: tạo 8 ngày trước, 2 lần không đến
  for (const startMin of [660, 900]) { const o = await s.createBooking(B({ name: 'Cũ', phone: '0911000101', boxIds: ['b1'], date: O, startMin })); await s.noShow(o.visits[0].id); }
  clock.set(atMs(D, 600));
  const m = await s.createBooking(B({ name: 'Mới', phone: '0911000102', boxIds: ['b2'] })); await s.noShow(m.visits[0].id);   // khách mới, 1 lần không đến
  const n = await s.createBooking(B({ name: 'Đến', phone: '0911000103', boxIds: ['b3'] })); await s.checkIn(n.visits[0].id);   // khách mới, đến 1 lần
  const L = await s.customersLists(), names = (a) => a.map((x) => x.customer.name);
  eq([names(L.moi).includes('Mới') && names(L.moi).includes('Đến') && !names(L.moi).includes('Cũ'), names(L.nhieu), names(L.vang), Object.keys(L.vang[0]).sort(), L.vang[0].noShows],
    [true, ['Đến'], ['Cũ', 'Mới'], ['createdAt', 'customer', 'noShows', 'topBox', 'visits', 'visitsCount'], 2]);
});

await t('visitCalled phiếu 2 box: ghi cả 2 box, phiếu khác không đụng', async () => {
  const s = await fresh(); const r = await s.createBooking(B()); const o = await s.createBooking(B({ boxIds: ['b3'], startMin: 900 }));
  await s.visitCalled(r.visits[0].id);   // gọi một lần ở Box 1
  let snap = await s.snapshot(D); const calls = (id) => snap.visits.find((v) => v.id === id).log.filter((l) => l.action === 'Đã gọi xác nhận');
  const sau1 = [calls(r.visits[0].id).length, calls(r.visits[1].id).length, (calls(r.visits[1].id)[0] || {}).detail, calls(o.visits[0].id).length];
  await s.visitCalled(r.visits[1].id);   // bấm lại ở Box 2: không ghi thêm
  snap = await s.snapshot(D);
  eq([...sau1, calls(r.visits[0].id).length, calls(r.visits[1].id).length], [1, 1, 'Hẹn 11:00 · Box 2', 0, 1, 1]);
});
await t('noShows đếm theo phiếu: 2 box cùng nhả = 1 lần; phiếu có box khách vào = 0', async () => {
  const s = await fresh();
  const a = await s.createBooking(B({ name: 'Hai Box', phone: '0911000111' })); await s.noShow(a.visits[0].id); await s.noShow(a.visits[1].id);
  const b = await s.createBooking(B({ name: 'Có Đến', phone: '0911000112', boxIds: ['b3', 'b4'] }));
  clock.set(atMs(D, 660)); await s.checkIn(b.visits[0].id); await s.noShow(b.visits[1].id);
  const L = await s.customersLists(), f = async (q) => (await s.findCustomers(q))[0].noShows;
  eq([await f('0911000111'), await f('0911000112'), (await s.snapshot(D)).customers.find((c) => c.id === a.booking.customerId).noShows, L.vang.map((x) => x.customer.name)],
    [1, 0, 1, ['Hai Box']]);
});
await t('thẻ khách chỉ mang 15 lượt gần nhất, số lần đến vẫn đủ', async () => {
  const s = await fresh();
  for (let i = 0; i < 20; i++) {
    clock.set(atMs(addDays(D, i - 20), 600)); const v = await s.walkIn({ boxId: 'b1', people: 1, name: 'Hay Đến', phone: '0911000121' });
    clock.set(atMs(addDays(D, i - 20), 660)); await s.checkOut(v.id);
  }
  clock.set(atMs(D, 600));
  const c = (await s.findCustomers('0911000121'))[0];
  eq([c.visits.length, c.visitsCount, c.visits[0].date], [15, 20, addDays(D, -1)]);
});

// ===== Đợt 3: ngày nghỉ, giờ riêng (giống tệp máy chủ 08) =====
const D2n = addDays(D, 2), D3n = addDays(D, 3), D4n = addDays(D, 4);
await t('ngày riêng: chỉ Chủ lưu / xoá; Chủ lưu nghỉ → days + cài đặt + bảng box có ngày đó', async () => {
  const s = await fresh('u_ql');
  const a = await code(() => s.saveSpecialDay({ date: D2n, closed: true, note: '' })), a2 = await code(() => s.deleteSpecialDay(D2n));
  await s.login('u_a'); const b = await code(() => s.saveSpecialDay({ date: D2n, closed: true, note: '' }));
  await s.login('u_chu'); const r = await s.saveSpecialDay({ date: D2n, closed: true, note: '  Nghỉ   Tết ' });
  const one = { date: D2n, closed: true, open: null, close: null, note: 'Nghỉ Tết' };
  eq([a, a2, b, r.days, r.affected, (await s.getSettings()).specialDays, (await s.snapshot(D)).settings.specialDays], ['QUYEN', 'QUYEN', 'QUYEN', [one], [], [one], [one]]);
});
await t('ngày riêng sai luật → đúng chữ lỗi; hôm nay vẫn lưu được', async () => {
  const s = await fresh('u_chu');
  const m = (p) => msg(() => s.saveSpecialDay(p));
  eq([await m({ closed: true }), await m({ date: addDays(D, -1), closed: true }), await m({ date: D3n, closed: true, note: 'x'.repeat(101) }),
    await m({ date: D3n, closed: false, open: '14:00' }), await m({ date: D3n, closed: false, open: '14:15', close: '20:00' }),
    await m({ date: D3n, closed: false, open: '14:00', close: '13:00' }), await msg(() => s.deleteSpecialDay(addDays(D, -1))),
    await code(() => s.saveSpecialDay({ date: D, closed: false, open: '08:00', close: '20:00', note: '' }))],
  ['LOI: Chọn ngày', 'LOI: Ngày đã qua', 'LOI: Ghi chú dài quá (tối đa 100 chữ)', 'LOI: Chọn giờ mở và giờ đóng cửa',
    'LOI: Giờ mở / đóng cửa phải tròn giờ hoặc rưỡi (vd 08:00, 08:30)', 'LOI: Giờ đóng cửa phải sau giờ mở cửa', 'LOI: Ngày đã qua', 'OK']);
});
await t('ngày riêng: lượt bị ảnh hưởng (giờ riêng chỉ lượt ngoài giờ, nghỉ thì mọi lượt), lượt giữ nguyên', async () => {
  const s = await fresh('u_a');
  const x = await s.createBooking(B({ name: 'Sớm', phone: '0911000801', date: D4n, startMin: 600, durMin: 120, boxIds: ['b1'] }));
  await s.createBooking(B({ name: 'Tối', phone: '0911000802', date: D4n, startMin: 1080, durMin: 120, boxIds: ['b2'] }));
  await s.login('u_chu');
  const r1 = await s.saveSpecialDay({ date: D4n, closed: false, open: '12:00', close: '22:00', note: '' });
  const r2 = await s.saveSpecialDay({ date: D4n, closed: true, note: '' });
  eq([r1.affected, r2.affected.map((a) => a.name), (await s.visitsRange(D4n, D4n)).map((v) => [v.status, v.durMin])],
    [[{ id: x.visits[0].id, startMin: 600, durMin: 120, box: 'Box 1', name: 'Sớm', phone: '0911000801' }], ['Sớm', 'Tối'], [['dat', 120], ['dat', 120]]]);
});
await t('ngày riêng: xoá → hết ảnh hưởng (theo giờ chung), xoá 2 lần không lỗi', async () => {
  const s = await fresh('u_chu');
  await s.createBooking(B({ date: D4n, startMin: 600, durMin: 120, boxIds: ['b1'] }));
  await s.saveSpecialDay({ date: D4n, closed: true, note: '' });
  const r = await s.deleteSpecialDay(D4n), r2 = await code(() => s.deleteSpecialDay(D4n));
  eq([r.days, r.affected, r2, (await s.getSettings()).specialDays], [[], [], 'OK', []]);
});
await t('ngày riêng: lưu Cài đặt chung không làm mất ngày riêng', async () => {
  const s = await fresh('u_chu'); await s.saveSpecialDay({ date: D2n, closed: true, note: '' });
  const st = await s.getSettings(); await s.saveSettings({ ...st, specialDays: [], close: '22:00' });
  eq([(await s.getSettings()).close, (await s.getSettings()).specialDays.map((d) => d.date)], ['22:00', [D2n]]);
});
await t('pubInfo có 7 ngày: ngày thường, ngày nghỉ (giờ chung), ngày giờ riêng', async () => {
  const s = await pubStore(); await s.login('u_chu');
  await s.saveSpecialDay({ date: D2n, closed: true, note: 'Nghỉ Tết' }); await s.saveSpecialDay({ date: D3n, closed: false, open: '14:00', close: '20:00', note: '' });
  await s.logout(); const i = await s.pubInfo();
  eq([i.days && i.days.length, i.days && i.days[0], i.days && i.days[2], i.days && i.days[3]], [7, { date: D, closed: false, open: '08:00', close: '23:00', note: '' },
    { date: D2n, closed: true, open: '08:00', close: '23:00', note: 'Nghỉ Tết' }, { date: D3n, closed: false, open: '14:00', close: '20:00', note: '' }]);
});
await t('ngày nghỉ: khách không xem / đặt / đổi được, nhân viên vẫn ghi phiếu', async () => {
  const s = await pubStore(); await s.login('u_chu'); await s.saveSpecialDay({ date: D2n, closed: true, note: '' }); await s.logout();
  const a = await msg(() => s.pubAvail(D2n, 600)), b = await msg(() => s.pubBook(P({ date: D2n, startMin: 600 })));
  await s.pubBook(P()); const r = await s.pubLookup({ phone: '0987654321' });
  const c = await msg(() => s.pubChange({ phone: '0987654321', ticket: r.ticket, bookingId: r.booking.id, date: D2n, startMin: 600, floor: 1, window: true }));
  await s.login('u_a'); const d = await code(() => s.createBooking(B({ date: D2n, startMin: 600, boxIds: ['b3'] })));
  eq([a, b, c, d], ['LOI: Quán nghỉ ngày này', 'LOI: Quán nghỉ ngày này', 'LOI: Quán nghỉ ngày này', 'OK']);
});
await t('ngày giờ riêng: khách đặt ngoài giờ bị báo, trong giờ giữ tới giờ đóng riêng (cả khi đổi)', async () => {
  const s = await pubStore(); await s.login('u_chu'); await s.saveSpecialDay({ date: D3n, closed: false, open: '14:00', close: '20:00', note: '' }); await s.logout();
  const a = await msg(() => s.pubBook(P({ date: D3n, startMin: 780 }))), b = await msg(() => s.pubBook(P({ date: D3n, startMin: 1155 })));
  const c = (await s.pubBook(P({ date: D3n, startMin: 1080 }))).holdTo;
  const r = await s.pubLookup({ phone: '0987654321' });
  const x = await s.pubChange({ phone: '0987654321', ticket: r.ticket, bookingId: r.booking.id, date: D3n, startMin: 1110, floor: 1, window: true });
  eq([a, b, c, x.booking.holdTo], ['LOI: Giờ này quán không nhận đặt online', 'LOI: Giờ này quán không nhận đặt online', '20:00', '20:00']);
});

await t('noShows bỏ lượt nhả do quán đóng (ngày nghỉ / hẹn ngoài giờ riêng), hẹn trong giờ vẫn tính', async () => {
  const s = await fresh('u_chu'), D1 = '2026-11-20', D6 = '2026-11-25';
  const one = (o) => s.createBooking(B({ durMin: 120, people: 1, ...o }));
  const a = await one({ name: 'Nghỉ', phone: '0900000808', date: D6, startMin: 600, boxIds: ['b8'] });
  const b = await one({ name: 'Sớm', phone: '0900000809', date: D1, startMin: 600, boxIds: ['b9'] });
  const c = await one({ name: 'Trong', phone: '0900000810', date: D1, startMin: 780, boxIds: ['b10'] });
  await s.saveSpecialDay({ date: D6, closed: true, note: '' });
  await s.saveSpecialDay({ date: D1, closed: false, open: '12:00', close: '20:00', note: '' });
  for (const r of [a, b, c]) await s.noShow(r.visits[0].id);
  const cs = (await s.snapshot(D1)).customers, n = (r) => cs.find((x) => x.id === r.booking.customerId).noShows;
  eq([n(a), n(b), n(c), (await s.customersLists()).vang.map((x) => x.customer.name)], [0, 0, 1, ['Trong']]);
});
await t('saveSpecialDay: giờ ngoài 00:00–23:30 (24:00, 99:30) → LOI', async () => {
  const s = await fresh('u_chu'), g = (close) => code(() => s.saveSpecialDay({ date: '2026-11-21', closed: false, open: '12:00', close, note: '' }));
  eq([await g('24:00'), await g('99:30')], ['LOI', 'LOI']);
});

// ===== Sửa tồn 22/12 (đợt B) — bản chạy thử làm như máy chủ tệp 09 =====
await t('B1: khách gõ +84 0… lưu đúng số 0…', async () => {
  const s = await fresh(); const r = await s.createBooking(B({ phone: '+84 0987 654 321', boxIds: ['b1'] }));
  eq((await s.snapshot(D)).customers.find((c) => c.id === r.booking.customerId).phone.replace(/\D/g, ''), '0987654321');
});
await t('B2: phiếu có box đã vào: box đã vào + box đặt ≤ 3', async () => {
  const s = await fresh(); const r = await s.createBooking(B({ boxIds: ['b1', 'b2'], people: 4 }));
  clock.set(atMs(D, 660)); await s.checkIn(r.visits[0].id);
  const over = await msg(() => s.updateBooking(r.booking.id, B({ boxIds: ['b2', 'b3', 'b4'], people: 4 })));
  const okv = await code(() => s.updateBooking(r.booking.id, B({ boxIds: ['b2', 'b3'], people: 4 })));
  const o = await s.createBooking(B({ boxIds: ['b5'], startMin: 900, people: 2 }));
  const ok3 = await code(() => s.updateBooking(o.booking.id, B({ boxIds: ['b5', 'b6', 'b7'], startMin: 900, people: 6 })));
  eq([over, okv, ok3], ['LOI: Phiếu đã có 1 box vào, cả phiếu tối đa 3 box', 'OK', 'OK']);
});
await t('B3: đã gọi rồi nhân viên đổi sang ngày khác → ghi dấu cần gọi lại, gọi lại được 1 lần; đổi giờ cùng ngày giữ nguyên', async () => {
  const s = await fresh(); const r = await s.createBooking(B({ boxIds: ['b1'], people: 2 })); const id = r.visits[0].id;
  await s.visitCalled(id);
  await s.updateBooking(r.booking.id, B({ boxIds: ['b1'], people: 2, startMin: 720 }));
  const D2 = addDays(D, 2);
  const u = await s.updateBooking(r.booking.id, B({ boxIds: ['b1'], people: 2, startMin: 720, date: D2 }));
  const v1 = u.visits.find((v) => v.id === id), marks = (v) => v.log.filter((l) => l.action === 'Đổi sang ngày khác, cần gọi lại');
  await s.visitCalled(id); const v2 = await s.visitCalled(id);
  eq([marks(v1).length, marks(v1)[0]?.detail, marks(v1)[0]?.by, v2.log.filter((l) => l.action === 'Đã gọi xác nhận').length],
     [1, 'Hẹn mới 21/11 12:00', 'Nhân viên A (thử)', 2]);
});
await t('B3: chưa gọi mà đổi ngày → không ghi dấu', async () => {
  const s = await fresh(); const r = await s.createBooking(B({ boxIds: ['b1'], people: 2 }));
  const u = await s.updateBooking(r.booking.id, B({ boxIds: ['b1'], people: 2, date: addDays(D, 1) }));
  eq(u.visits[0].log.some((l) => l.action === 'Đổi sang ngày khác, cần gọi lại'), false);
});
await t('B3: đã gọi rồi khách tự đổi sang ngày khác → dấu cần gọi lại, người ghi Khách tự đổi', async () => {
  const s = await pubStore(); await s.pubBook(P());
  await s.login('u_a'); const v0 = (await s.snapshot(D)).visits.find((y) => y.status === 'dat'); await s.visitCalled(v0.id); await s.logout();
  const r = await s.pubLookup({ phone: '0987654321' });
  const D2 = addDays(D, 1);
  await s.pubChange({ phone: '0987654321', ticket: r.ticket, bookingId: r.booking.id, date: D2, startMin: 900, floor: 1, window: true });
  await s.login('u_a'); const v = (await s.snapshot(D2)).visits.find((y) => y.id === v0.id);
  const m = v.log.filter((l) => l.action === 'Đổi sang ngày khác, cần gọi lại');
  eq([m.length, m[0]?.by, m[0]?.detail], [1, 'Khách tự đổi', 'Hẹn mới 20/11 15:00']);
});
await t('B4: email nhân viên trùng → LOI dễ hiểu; sửa người cũ giữ email của mình được', async () => {
  const s = await fresh('u_chu');
  const l = await s.saveStaff({ name: 'NV thử 09', role: 'nv', email: 'nv.thu09@vi-du.local' });
  const me = l.find((u) => u.email === 'nv.thu09@vi-du.local');
  eq([await msg(() => s.saveStaff({ name: 'NV trùng', role: 'nv', email: ' NV.Thu09@Vi-du.local ' })),
      await code(() => s.saveStaff({ id: me.id, name: 'NV thử đổi tên', role: 'nv', email: 'nv.thu09@vi-du.local' })),
      (await s.saveStaff({ name: 'Không email', role: 'nv' })).filter((u) => u.name === 'Không email').length],
     ['LOI: Email này đã có trong danh sách nhân viên', 'OK', 1]);
});

// ===== Đổi box (rà soát 22/12, như tệp 10 ở máy chủ) =====
await t('moveBox lượt đặt sang box tạm ngừng → LOI, box không có → LOI', async () => {
  const s = await fresh(); const k = await s.createBooking(B({ boxIds: ['b1'], people: 1 }));
  await s.login('u_chu'); const bx = await s.listBoxes({ all: true });
  await s.saveBox({ ...bx.find((b) => b.id === 'b4'), active: false }); await s.login('u_a');
  eq([await msg(() => s.moveBox(k.visits[0].id, 'b4')), await msg(() => s.moveBox(k.visits[0].id, 'bx')), (await s.moveBox(k.visits[0].id, 'b9')).boxId],
     ['LOI: Box 4 đang tạm ngừng', 'LOI: Không tìm thấy box này, tải lại trang', 'b9']);
});
await t('moveBox sang chính box đang giữ: không ghi nhật ký thừa', async () => {
  const s = await fresh(); const k = await s.createBooking(B({ boxIds: ['b1'], people: 1 })); const n0 = k.visits[0].log.length;
  const v = await s.moveBox(k.visits[0].id, 'b1'); const w = await s.walkIn({ boxId: 'b3', people: 1 }); const w2 = await s.moveBox(w.id, 'b3');
  eq([v.boxId, v.log.length, w2.log.length], ['b1', n0, w.log.length]);
});
await t('moveBox lượt khách tự đặt: nhân viên đổi box thì nhớ loại box mới', async () => {
  const s = await pubStore(); await s.pubBook(P()); await s.login('u_a');
  const v0 = (await s.snapshot(D)).visits.find((x) => x.status === 'dat');
  await s.moveBox(v0.id, 'b9');
  const snap = await s.snapshot(D), v = snap.visits.find((x) => x.id === v0.id), k = snap.bookings.find((x) => x.id === v.bookingId);
  eq([v.boxId, v.wantFloor, v.wantWindow, k.wantFloor, k.wantWindow], ['b9', 2, false, 2, false]);
});

done();
