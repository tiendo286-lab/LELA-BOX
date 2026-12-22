// Rà soát Đổi box 22/12 — đợt giao diện, trên bản chạy thử. Đồng hồ giả 19/11/2026 14:32.
// Nút chọn box ghi tầng / cửa sổ · đổi box cho khách đang ngồi: box có khách đặt sắp tới ghi "có đặt HH:MM" + câu báo lượt đó sẽ được máy tự chuyển ·
// hết box trống thì báo "Không còn box trống".
export default async function (h) {
  const st = window.__lela.store;
  const T = '2026-11-19';
  // Box 11 có cửa sổ (chỉ Chủ sửa được box; vai khác bỏ qua phần cửa sổ)
  let win = false;
  try { const bx = await st.listBoxes({ all: true }); await st.saveBox({ ...bx.find((b) => b.id === 'b11'), window: true }); win = true; } catch { win = false; }
  // Box 9 có khách đặt 15:00 hôm nay (28 phút nữa)
  const k = await st.createBooking({ date: T, startMin: 900, durMin: 120, boxIds: ['b9'], people: 1, name: 'Khách Đặt Chín', phone: '0911000909', channel: 'goi', note: '' });
  const sit = (await st.snapshot(T)).visits.find((v) => v.boxId === 'b2' && v.status === 'ngoi');
  h.check(!!sit, 'dữ liệu mẫu: Box 2 đang có khách ngồi');

  const btn = (id) => h.$(`.sheet [data-move="${id}"]`);
  const tx = (id) => (btn(id)?.textContent || '').replace(/\s+/g, ' ').trim();
  const step = () => (h.$('.sheet #step')?.textContent || '').replace(/\s+/g, ' ').trim();

  // 1. Khách đang ngồi Box 2 → Đổi box
  await h.go(`#/bang?box=b2&visit=${sit.id}`);
  await h.click(await h.waitFor('.sheet [data-act="move"]'));
  await h.waitFor(() => btn('b10'));
  h.check(tx('b1').includes('Tầng 1') && tx('b10').includes('Tầng 2'), 'khách đang ngồi → Đổi box: nút ghi tầng (' + tx('b1') + ' | ' + tx('b10') + ')');
  if (win) h.check(tx('b11').includes('cửa sổ') && !tx('b10').includes('cửa sổ'), 'Box 11 ghi cửa sổ, Box 10 không (' + tx('b11') + ')');
  h.check(tx('b9').includes('có đặt 15:00') && !tx('b9').includes('★'), 'Box 9 có khách đặt 15:00: ghi "có đặt 15:00", không có ★ (' + tx('b9') + ')');
  h.check(tx('b10').includes('★') && !tx('b10').includes('có đặt'), 'Box 10 trống đủ 3 giờ: có ★ (' + tx('b10') + ')');
  h.check(/tự chuyển/.test(step()), 'có câu báo lượt đặt ở box ghi "có đặt" sẽ được máy tự chuyển sang box khác (' + step().slice(0, 140) + ')');
  h.check(!btn('b3') && !btn('b6') && !btn('b2'), 'không có box đang có khách (Box 3, 6) và chính Box 2');
  h.noOverflow('(đổi box khách đang ngồi)');
  await h.click(btn('b9'));
  await h.settle();
  h.check((await st.snapshot(T)).visits.find((v) => v.id === sit.id).boxId === 'b9', 'chọn Box 9: khách sang Box 9');

  // 2. Lượt đã đặt 15:00 (vẫn ở Box 9 tới 14:45 máy mới tự chuyển) → Đổi box: nút ghi tầng
  const vid = k.visits[0].id;
  await h.go(`#/bang?box=b9&visit=${vid}`);
  await h.click(await h.waitFor('.sheet [data-act="move"]'));
  await h.waitFor(() => btn('b10'));
  h.check(tx('b10').includes('Tầng 2') && tx('b1').includes('Tầng 1'), 'lượt đã đặt → Đổi box: nút ghi tầng (' + tx('b1') + ' | ' + tx('b10') + ')');
  if (win) h.check(tx('b11').includes('cửa sổ'), 'lượt đã đặt: Box 11 ghi cửa sổ (' + tx('b11') + ')');
  h.noOverflow('(đổi box lượt đã đặt)');
  await h.click(btn('b10'));
  await h.settle();
  h.check((await st.snapshot(T)).visits.find((v) => v.id === vid).boxId === 'b10', 'chọn Box 10: lượt đặt 15:00 sang Box 10');

  // 3. Mọi box khác đều có khách → Đổi box cho khách đang ngồi Box 3: báo "Không còn box trống"
  const s3 = await st.snapshot(T);
  for (const b of s3.boxes) {
    if (!s3.visits.some((v) => v.boxId === b.id && v.status === 'ngoi')) await st.walkIn({ boxId: b.id, people: 1 });
  }
  const sit3 = (await st.snapshot(T)).visits.find((v) => v.boxId === 'b3' && v.status === 'ngoi');
  await h.go(`#/bang?box=b3&visit=${sit3.id}`);
  await h.click(await h.waitFor('.sheet [data-act="move"]'));
  await h.settle();
  h.check(step().includes('Không còn box trống') && !h.$('.sheet [data-move]'), 'hết box trống: báo "Không còn box trống" (' + step().slice(0, 80) + ')');
  h.noOverflow('(hết box trống)');
  h.strange();
}
