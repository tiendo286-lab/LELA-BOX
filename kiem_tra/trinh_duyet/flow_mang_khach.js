// Trang khách tự đặt (#/dat) gặp mạng chập chờn (anh Tiến 18/12). Máy chủ giả: test/gia_sb.js
//   gia_sb=khach     : lần mở 1 hỏi thông tin quán thì mất mạng. Trước đây hiện khung "Chưa mở được trang đặt box" không có nút,
//                      mạng thông lại cũng không tự mở. Nay: khung "Mạng chập chờn" + nút Tải lại trang, mạng thông là trang tự tải lại.
//   gia_sb=khach_loi : máy chủ lỗi lúc hỏi thông tin quán → khung "Chưa mở được trang đặt box" có nút Tải lại trang.
//   gia_sb=ts        : tải ô "Tôi không phải máy" hỏng lần đầu. Trước đây ô trống mãi, nút Tiếp tục không bấm được.
//                      Nay: báo ngay trong ô, tự tải lại ô.
//   gia_sb=ts_rong   : như ts nhưng lần đầu tải "được" mà không có ô (wifi bắt đăng nhập) — cũng phải báo + tự tải lại.
// Trang tải lại giữa chừng: kết quả lần mở 1 ghi vào sessionStorage để lần mở 2 đọc lại.
const K = 'flow_mang_khach';

export default async function (h) {
  const kb = h.q.get('gia_sb');
  const lan = Number(sessionStorage.getItem('gia_sb_lan') || 0);
  const st = JSON.parse(sessionStorage.getItem(K) || '{"errs":[],"notes":[]}');
  h.errs.push(...st.errs); h.notes.push(...st.notes);
  const choTaiLai = async (loi) => {   // chờ trang tải lại; quá 15 giây không tải lại → báo lỗi, kết thúc bài
    sessionStorage.setItem(K, JSON.stringify({ errs: h.errs, notes: h.notes }));
    await h.sleep(15000);
    sessionStorage.removeItem(K);
    h.check(false, loi);
  };
  const moDuoc = async (ten) => {
    h.check(!!(await h.waitFor('#dat-sdt', 6000)), `${ten}: mở được ô nhập số điện thoại`);
    h.check(!h.has('Mạng chập chờn') && !h.$('.dat-closed') && !h.$('.net-err'), `${ten}: hết khung báo lỗi`);
  };
  const tiengAnh = () => /Failed to fetch|NetworkError|Load failed|Importing a module/i.test(h.text());

  if (kb === 'khach') {
    if (lan === 1) {
      h.check(!!(await h.waitFor('.net-err [data-reload]', 5000)), 'mất mạng lúc hỏi thông tin quán: hiện khung "Mạng chập chờn" có nút Tải lại trang');
      h.check(!h.$('.dat-closed'), 'không hiện khung "Chưa mở được trang đặt box" (khung đó không tự mở lại)');
      h.check(!tiengAnh(), 'không có chữ tiếng Anh');
      h.noOverflow('(khung báo mất mạng)'); h.strange();
      return choTaiLai('mạng thông lại mà trang khách không tự tải lại');
    }
    h.check(sessionStorage.getItem('gia_sb_hop_1') === '1', 'lần mở 1: đã hiện khung "Mạng chập chờn" có nút Tải lại trang');
    h.check(!sessionStorage.getItem('gia_sb_cu_1'), 'lần mở 1: không hiện khung "Chưa mở được trang đặt box"');
    await moDuoc('mạng thông lại, trang tự tải lại');
  } else if (kb === 'khach_loi') {
    if (lan === 1) {
      const card = await h.waitFor('.dat-closed', 5000);
      h.check(!!card && h.has('Chưa mở được trang đặt box'), 'máy chủ lỗi: hiện khung "Chưa mở được trang đặt box"');
      h.check(!tiengAnh(), 'không có chữ tiếng Anh');
      const b = card && card.querySelector('[data-tai-lai]');
      h.check(!!b && b.textContent.includes('Tải lại trang'), 'khung có nút Tải lại trang');
      h.noOverflow('(khung lỗi máy chủ)'); h.strange();
      if (b) { sessionStorage.setItem(K, JSON.stringify({ errs: h.errs, notes: h.notes })); b.click(); }
      return choTaiLai('bấm Tải lại trang mà trang không tải lại');
    }
    await moDuoc('bấm Tải lại trang');
  } else if (kb === 'ts' || kb === 'ts_rong') {
    const tsText = () => (h.$('#dat-ts') || {}).textContent || '';
    h.check(!!(await h.waitFor(() => tsText().includes('Mạng chập chờn'), 5000)), 'tải ô "Tôi không phải máy" hỏng: báo ngay trong ô là mạng chập chờn, đang thử lại');
    h.noOverflow('(đang báo trong ô xác nhận)');
    h.check(!!(await h.waitFor('#dat-ts .ts-gia', 10000)), 'tự tải lại được ô "Tôi không phải máy"');
    h.check(!tsText().includes('Mạng chập chờn'), 'hiện được ô rồi thì bỏ dòng báo');
    h.note('số lần tải ô: ' + sessionStorage.getItem('gia_sb_ts_1'));
    await h.fill('#dat-sdt', '0912345678');
    h.check(!!(await h.waitFor(() => { const b = h.$('#dat-tiep'); return b && !b.disabled; }, 3000)), 'gõ số điện thoại xong bấm được Tiếp tục');
  } else h.check(false, 'thiếu kịch bản gia_sb (khach | khach_loi | ts | ts_rong)');
  h.noOverflow(); h.strange();
}
