# -*- coding: utf-8 -*-
"""用无头 Edge 打开各页面，收集 JS 异常并截图。"""
import json, os, subprocess, sys, time, urllib.request

import websocket

EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if not os.path.exists(EDGE):
    EDGE = r'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
PORT = 9333
BASE = 'http://127.0.0.1:8123/'
PAGES = ['index.html', 'story.html', 'region.html', 'album.html', 'character.html',
         'character-detail.html', 'insight.html']
OUT = r'tools\_shots'


class CDP:
    def __init__(self, url):
        self.ws = websocket.create_connection(url, suppress_origin=True, timeout=40)
        self.mid = 0
        self.events = []
        self._req('Page.enable')
        self._req('Runtime.enable')
        self._req('Log.enable')

    def _req(self, method, params=None):
        self.mid += 1
        i = self.mid
        self.ws.send(json.dumps({'id': i, 'method': method, 'params': params or {}}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('id') == i:
                return m
            self.events.append(m)

    def drain(self, sec=1.2):
        self.ws.settimeout(sec)
        t0 = time.time()
        while time.time() - t0 < sec:
            try:
                self.events.append(json.loads(self.ws.recv()))
            except Exception:
                break
        self.ws.settimeout(40)

    def errors(self):
        out = []
        for e in self.events:
            if e.get('method') == 'Runtime.exceptionThrown':
                d = e['params']['exceptionDetails']
                out.append('EXC: ' + (d.get('exception', {}).get('description') or d.get('text'))[:200])
            if e.get('method') == 'Log.entryAdded':
                en = e['params']['entry']
                if en.get('level') == 'error':
                    out.append('LOG: ' + (en.get('text') or '')[:160] + ' @' + str(en.get('url'))[-50:])
        return out


def main():
    os.makedirs(OUT, exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8123', '--bind', '127.0.0.1'],
                           cwd='.', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    proc = subprocess.Popen([EDGE, '--headless=new', '--disable-gpu', '--no-first-run',
                             '--remote-debugging-port=%d' % PORT,
                             '--user-data-dir=' + os.path.abspath(r'tools\_edge_profile'),
                             'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    t0 = time.time()
    while time.time() - t0 < 20:
        try:
            targets = json.load(op.open('http://127.0.0.1:%d/json' % PORT))
            page = [t for t in targets if t['type'] == 'page'][0]
            break
        except Exception:
            time.sleep(0.5)
    else:
        raise RuntimeError('Edge 调试端口未就绪')

    cdp = CDP(page['webSocketDebuggerUrl'])
    cdp._req('Network.enable')
    cdp._req('Network.setCacheDisabled', {'cacheDisabled': True})
    cdp._req('Emulation.setDeviceMetricsOverride',
             {'width': 1440, 'height': 1000, 'deviceScaleFactor': 1, 'mobile': False})
    report = {}
    for p in PAGES:
        cdp.events.clear()
        cdp._req('Page.navigate', {'url': BASE + p})
        time.sleep(3.5)
        cdp.drain(1.0)
        errs = cdp.errors()
        h = cdp._req('Runtime.evaluate', {'expression': 'document.body.scrollHeight',
                                          'returnByValue': True})
        height = h['result']['result'].get('value')
        shot = cdp._req('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': True})
        data = shot.get('result', {}).get('data')
        if data:
            import base64
            open(os.path.join(OUT, p.replace('.html', '.png')), 'wb').write(base64.b64decode(data))
        report[p] = {'height': height, 'errors': errs}
        print('[%s] height=%s errors=%d' % (p, height, len(errs)), flush=True)
        for e in errs[:4]:
            print('    ', e)
    json.dump(report, open(r'tools\_render_report.json', 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    proc.terminate()
    srv.terminate()


if __name__ == '__main__':
    main()
