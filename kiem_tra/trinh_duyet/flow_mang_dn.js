// Mất mạng khi ĐANG đăng nhập (anh Tiến 18/12): trước đây web hiện màn đăng nhập như bị thoát (hỏi tên lúc mất mạng),
// hoặc xoá luôn phiên — phải gõ lại mật khẩu (làm mới phiên lúc mất mạng). Nay: báo "Mạng chập chờn", tự tải lại khi có mạng,
// vẫn đăng nhập. Máy chủ giả: test/gia_sb.js (?gia_sb=me | lam_moi). Bài chạy ở lần mở thứ 2 (sau khi trang tự tải lại).
export default async function (h) {
  const kb = h.q.get('gia_sb');
  const lan = Number(sessionStorage.getItem('gia_sb_lan') || 0);
  h.check(lan >= 2, 'trang đã tự tải lại sau lần mất mạng');
  h.check(sessionStorage.getItem('gia_sb_mang_1') === '1', 'lần mất mạng: báo "Mạng chập chờn"');
  h.check(!sessionStorage.getItem('gia_sb_dn_1'), 'lần mất mạng: KHÔNG hiện màn đăng nhập');
  h.check(!!(await h.waitFor(() => h.has('Quầy thử'), 4000)) && !h.$('#f-login'), 'mạng thông lại: vẫn đăng nhập (thấy tên Quầy thử), không phải gõ lại mật khẩu');
  h.check(!!(await h.waitFor('#q-khach', 4000)), 'mở được trang Khách');
  const s = JSON.parse(localStorage.getItem('lelabox.sb') || 'null');
  h.check(!!s, 'phiên đăng nhập còn giữ');
  if (kb === 'lam_moi') h.check(!!s && s.refresh_token === 'RT2', 'có mạng lại thì phiên được làm mới');
  h.noOverflow(); h.strange();
}
