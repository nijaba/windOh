# dev/link-server.py: pages for dev/m8-test.sh. Logs which browser asked for which page; the pages close themselves.
import http.server, sys
log = open(sys.argv[2], 'a', buffering=1)
PAGE = b'<title>windOh link test</title><p>windOh link test: this page closes itself.<script>setTimeout(() => window.close(), 1500)</script>'
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        ua = self.headers.get('User-Agent', '')
        if self.path != '/favicon.ico':
            log.write(self.path + ' ' + ('Chrome' if 'Chrome/' in ua else 'Safari' if 'Safari/' in ua else ua) + '\n')
        self.send_response(200); self.send_header('Content-Type', 'text/html'); self.end_headers(); self.wfile.write(PAGE)
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
