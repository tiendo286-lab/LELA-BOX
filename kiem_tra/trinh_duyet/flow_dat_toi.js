// Trang khách tự đặt lúc 21:50: hôm nay hết mốc (mốc sớm nhất 22:30 > 22:00) → không hiện Hôm nay, mở sẵn Ngày mai buổi Sáng.
export default async function (h) {
  await h.go('#/dat');
  await h.waitFor('#dat-page');
  await h.fill('#dat-sdt', '0987111222');
  await h.click('#dat-tiep');
  await h.waitFor('[data-day]');
  h.check(!h.$('[data-day="2026-11-19"]'), 'ẩn Hôm nay khi hết mốc');
  h.check(h.$('[data-day="2026-11-20"]')?.classList.contains('on'), 'chọn sẵn Ngày mai');
  h.check(h.$('[data-period="0"]')?.classList.contains('on'), 'mở sẵn buổi Sáng');
  h.check(h.$('[data-slot]')?.textContent.trim() === '08:00', 'mốc đầu 08:00');
  await h.click('[data-period="2"]');
  h.check(h.$$('[data-slot]').pop()?.textContent.trim() === '22:00', 'mốc cuối 22:00');
  h.noOverflow(); h.strange();
}
