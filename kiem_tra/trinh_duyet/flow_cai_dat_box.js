// Cài đặt (Chủ): tầng / cửa sổ từng box, bật tắt khách tự đặt, hotline, chép link; menu không còn Hoá đơn / Kho.
export default async function (h) {
  const store = () => window.__lela.store;
  await h.go('#/cai-dat');
  const tabs = h.$$('nav.tabs a').map((a) => a.textContent.trim());
  h.check(!tabs.includes('Hoá đơn') && !tabs.includes('Kho'), 'menu không còn Hoá đơn / Kho (đang ẩn tính tiền)');
  h.check(!h.has('Bán hàng') && !h.has('Thực đơn'), 'Cài đặt không còn mục bán hàng');
  await h.go('#/hoa-don');
  h.check(location.hash === '#/bang', 'vào #/hoa-don bị đưa về bảng box');

  await h.go('#/cai-dat');
  await h.waitFor('#set-online');
  h.check(h.$('#set-online').checked, 'khách tự đặt đang bật');
  h.check(/#\/dat$/.test(h.$('#dat-link')?.value || ''), 'đường link trang khách kết thúc #/dat');
  await h.click('[data-act="copy-link"]');
  h.check(h.has('Đã chép link') || h.has('Chọn link rồi chép'), 'bấm Chép link có báo');

  // Đổi Box 8 sang Cửa sổ, Box 3 sang Tầng 2 (lưu ngay)
  await h.click('.box-row[data-id="b8"] [data-act="window"]');
  h.check(h.$('.box-row[data-id="b8"] [data-act="window"]').textContent.includes('Cửa sổ'), 'Box 8 hiện Cửa sổ');
  await h.click('.box-row[data-id="b3"] [data-act="floor"]');
  h.check(h.$('.box-row[data-id="b3"] [data-act="floor"]').textContent.includes('Tầng 2'), 'Box 3 hiện Tầng 2');
  // Box 12 tạm ngừng rồi đổi tầng: vẫn phải tạm ngừng
  await h.fill('.box-row[data-id="b12"] input[name="active"]', false);
  await h.click('.box-row[data-id="b12"] [data-act="save-box"]');
  await h.click('.box-row[data-id="b12"] [data-act="floor"]');
  const b12 = (await store().listBoxes({ all: true })).find((b) => b.id === 'b12');
  h.check(b12.active === false && b12.floor === 1, 'Box 12 đổi tầng mà vẫn tạm ngừng');
  const bx = await store().listBoxes({ all: true });
  h.check(bx.find((b) => b.id === 'b8').window === true && bx.find((b) => b.id === 'b3').floor === 2, 'đã lưu Box 8 cửa sổ, Box 3 tầng 2');

  await h.fill('#set-phone', '0901 234 567');
  await h.click('[data-act="save-online"]');
  h.check((await store().getSettings()).shopPhone === '0901 234 567', 'đã lưu hotline');

  // Trang khách: số đếm theo cài đặt mới
  await h.go('#/dat');
  await h.waitFor('#dat-sdt');
  await h.fill('#dat-sdt', '0912345678');   // trang mới (18/12): nhập số trước rồi mới chọn giờ
  await h.click('#dat-tiep');
  await h.waitFor('[data-day]');
  await h.click('[data-period="2"]');
  await h.click('[data-slot="1200"]');
  h.check(h.$('[data-kind="2-w"]')?.textContent.includes('Còn 1 box'), 'Tầng 2 cửa sổ còn 1 box (Box 8)');
  h.check(h.$('[data-kind="2-n"]')?.textContent.includes('Còn 5 box'), 'Tầng 2 thường còn 5 box (có Box 3, Box 12 tạm ngừng)');
  await h.click('[data-kind="2-w"]');
  await h.fill('#dat-ten', 'Thu');
  await h.fill('#dat-ghi', 'Đi 2 người, cần ổ cắm');
  await h.click('#dat-go');
  await h.waitFor(() => h.has('Đặt box thành công'));
  h.check(h.has('0901 234 567'), 'màn thành công hiện hotline');
  const kv = (await store().snapshot('2026-11-19')).visits.find((v) => v.status === 'dat' && v.startMin === 1200 && v.boxId === 'b8');
  await h.go('#/bang'); await h.waitFor('.lane[data-box]');
  await h.click(`.bar[data-visit="${kv && kv.id}"]`);
  h.check(h.$('.sheet')?.textContent.includes('Khách ghi: Đi 2 người, cần ổ cắm'), 'khung lượt đặt hiện ghi chú của khách');
  await h.click('.sheet [data-act="close"]');

  // Tắt khách tự đặt
  await h.go('#/cai-dat');
  await h.waitFor('#set-online');
  await h.fill('#set-online', false);
  await h.click('[data-act="save-online"]');
  await h.go('#/dat');
  await h.waitFor('#dat-page');
  h.check(h.has('Hiện quán nhận đặt qua hotline') && !h.$('#dat-sdt') && !h.$('#dat-go'), 'tắt → trang khách chỉ còn hotline, không có ô số điện thoại');
  h.check(h.has('0901 234 567') && h.$('a.dat-tel')?.getAttribute('href') === 'tel:0901234567', 'màn tắt đặt có hotline bấm gọi được');
  await h.go('#/cai-dat');
  h.noOverflow(); h.strange();
}
