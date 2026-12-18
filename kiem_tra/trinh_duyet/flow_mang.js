// Mất mạng một nhịp lúc mở trang (anh Tiến gặp 18/12 21:48 ở Bảng box: "Failed to fetch dynamically imported module"):
// web báo chữ dễ hiểu + nút Tải lại trang, mạng thông lại thì TỰ tải lại cả trang (Safari nhớ lần tải hỏng tới khi tải lại trang).
// Máy chủ thử (may_chu.py) trả lỗi 503 đúng 1 lần cho tệp được chỉ định. Trang tự tải lại giữa chừng nên bài chia 3 chặng,
// ghi chặng + kết quả vào sessionStorage để chặng sau đọc lại.
const K = 'flow_mang';

export default async function (h) {
  const st = JSON.parse(sessionStorage.getItem(K) || '{"chang":1,"errs":[],"notes":[]}');
  h.errs.push(...st.errs); h.notes.push(...st.notes);
  const hong = (p) => fetch('/__hong', { method: 'POST', body: p + ' 1' });
  const dem = async (p) => Number(await (await fetch('/__dem?p=' + encodeURIComponent(p))).text());
  const sang = async (chang) => {   // chờ trang tự tải lại; quá 15 giây không tải lại → báo lỗi, kết thúc bài
    sessionStorage.setItem(K, JSON.stringify({ chang, errs: h.errs, notes: h.notes }));
    await h.sleep(15000);
    sessionStorage.removeItem(K);
    h.check(false, 'mạng thông lại mà trang không tự tải lại');
  };
  const chup = async (nhan) => h.note(`[${nhan}] hash=${location.hash} ready=${!!(window.__lela && window.__lela.ready)} `
    + `index=${await dem('index.html')} app=${await dem('js/app.js')} bang=${await dem('js/pages/bang.js')} dat=${await dem('js/pages/dat.js')} `
    + `version=${await dem('version.json')} · ` + h.text().replace(/\s+/g, ' ').slice(0, 200)
    + ' · đếm: ' + (await (await fetch('/__dem')).text()).replace(/js\//g, ''));
  const baoMang = async (ten) => {
    h.check(!!(await h.waitFor(() => h.has('Mạng chập chờn'), 4000)), `${ten}: mất mạng → báo "Mạng chập chờn"`);
    h.check(!/Failed to fetch|dynamically|module script|Không mở được trang/i.test(h.text()), `${ten}: không hiện chữ tiếng Anh / chữ lỗi khó hiểu`);
    const b = h.$('[data-reload]');
    h.check(!!b && b.textContent.includes('Tải lại trang'), `${ten}: có nút Tải lại trang`);
    h.noOverflow(`(${ten}, khung báo mất mạng)`);
    h.strange();
  };

  if (st.chang === 1) {
    h.check(location.hash === '#/khach' && !h.$('.lane[data-box]'), 'đang ở trang Khách, chưa mở Bảng box');
    await hong('js/pages/bang.js');
    await h.go('#/bang');
    await baoMang('Bảng box');
    return sang(2);
  }
  if (st.chang === 2) {
    h.check(await dem('index.html') >= 2, 'Bảng box: trang đã tự tải lại');
    const okBang = !!(await h.waitFor('.lane[data-box]', 6000)) && !h.has('Mạng chập chờn');
    if (!okBang) await chup('chặng 2 không thấy bảng');
    h.check(okBang, 'Bảng box: tự tải lại xong thì mở được bảng box');
    h.check(await dem('js/pages/bang.js') >= 2, 'Bảng box: tệp Bảng box được tải lại sau lần hỏng');
    await hong('js/pages/dat.js');
    await h.go('#/dat');
    await baoMang('Trang khách đặt');
    return sang(3);
  }
  sessionStorage.removeItem(K);
  h.check(await dem('index.html') >= 3, 'Trang khách đặt: trang đã tự tải lại');
  const ok = !!(await h.waitFor('#dat-sdt', 6000)) && !h.has('Mạng chập chờn');
  if (!ok) await chup('chặng 3 không thấy ô số');
  h.check(ok, 'Trang khách đặt: tự tải lại xong thì hiện ô nhập số điện thoại');
  h.noOverflow(); h.strange();
}
