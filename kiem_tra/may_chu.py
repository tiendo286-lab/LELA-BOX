"""Máy chủ nhỏ cho bài thử: phục vụ thư mục, nhận kết quả POST /ketqua rồi ghi ra tệp.

Giả mất mạng (bài flow_mang*): tệp nằm trong HONG bị trả lỗi 503 đúng số lần đặt.
  - POST /__hong, thân "js/pages/bang.js 1" → lần tải tới của tệp đó hỏng 1 lần.
  - Mở index.html?...&hong=js/store/supabase.js → hỏng 1 lần ngay lúc web khởi động (mỗi tệp chỉ đặt 1 lần).
  - GET /__dem?p=js/pages/bang.js → số lần trình duyệt đã tải tệp đó.
"""
import functools
import http.server
import os
import socketserver
import sys
import threading
import urllib.parse

root, port, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
HONG, DEM, DA_DAT, KHOA = {}, {}, set(), threading.Lock()


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def _text(self, code, body):
        self.send_response(code)
        self.end_headers()
        self.wfile.write(body.encode('utf-8'))

    def do_GET(self):
        u = urllib.parse.urlsplit(self.path)
        p = urllib.parse.unquote(u.path).lstrip('/')
        q = urllib.parse.parse_qs(u.query)
        if p == '__dem':
            with KHOA:   # không chỉ tệp: trả cả bảng đếm (để dò lỗi)
                body = str(DEM.get(q['p'][0], 0)) if 'p' in q else ' '.join(f'{k}={v}' for k, v in sorted(DEM.items()))
            return self._text(200, body)
        with KHOA:
            DEM[p] = DEM.get(p, 0) + 1
            if p == 'index.html':
                for t in ','.join(q.get('hong', [])).split(','):
                    if t and t not in DA_DAT:
                        DA_DAT.add(t)
                        HONG[t] = HONG.get(t, 0) + 1
            hong = HONG.get(p, 0) > 0
            if hong:
                HONG[p] -= 1
        if hong:
            return self._text(503, 'gia mat mang')
        return super().do_GET()

    def do_POST(self):
        if self.path.startswith('/__hong'):
            n = int(self.headers.get('Content-Length', 0))
            t, _, k = self.rfile.read(n).decode('utf-8').strip().partition(' ')
            with KHOA:
                HONG[t] = HONG.get(t, 0) + int(k or 1)
            return self._text(200, 'ok')
        if self.path.startswith('/ketqua'):
            n = int(self.headers.get('Content-Length', 0))
            data = self.rfile.read(n)
            with open(out + '.tmp', 'wb') as f:
                f.write(data)
            os.replace(out + '.tmp', out)
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'ok')
        else:
            self.send_response(404)
            self.end_headers()


class S(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    # Hàng chờ kết nối mặc định chỉ 5: trình duyệt mở cả chục kết nối một lúc (tải lại trang, khung điện thoại)
    # thì kết nối thừa bị ngắt (ERR_CONNECTION_RESET) → thiếu một tệp js → web đứng "Đang tải…", bài thử lúc được lúc không (18/12).
    request_queue_size = 128


S(('127.0.0.1', port), functools.partial(H, directory=root)).serve_forever()
