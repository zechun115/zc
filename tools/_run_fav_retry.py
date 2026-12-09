# -*- coding: utf-8 -*-
"""一次常驻会话内完成：带调试端口启动网易云客户端 → 等待 CDP → 执行 61 首缺失红心数的爬取。
客户端进程必须挂在存活的本进程下, 否则会随工具会话被回收。"""
import subprocess, time, urllib.request, json, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)

ROOT = r'C:\Users\haofeng\Documents\新建文件夹'
EXE = r'E:\LenovoSoftstore\Install\wangyiyunyinyue\cloudmusic.exe'
WD = r'E:\LenovoSoftstore\Install\wangyiyunyinyue'

subprocess.run(['taskkill', '/F', '/IM', 'cloudmusic.exe'], capture_output=True)
time.sleep(4)
proc = subprocess.Popen([EXE, '--remote-debugging-port=9222'], cwd=WD)
print('client launched pid', proc.pid, flush=True)

op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
ok = False
for i in range(36):
    time.sleep(5)
    try:
        ts = json.load(op.open('http://127.0.0.1:9222/json', timeout=4))
        if any('pub/app.html' in t.get('url', '') for t in ts):
            print('CDP ready at %ds' % ((i + 1) * 5), flush=True)
            ok = True
            break
    except Exception:
        pass
    if i % 6 == 5:
        print('waiting CDP... %ds' % ((i + 1) * 5), flush=True)
if not ok:
    print('CDP NOT ready, abort', flush=True)
    sys.exit(1)

time.sleep(8)  # 等客户端 UI 完全就绪
print('=== 开始爬取缺失红心数（按 song id 精确定位行） ===', flush=True)
r = subprocess.run([sys.executable, ROOT + r'\tools\_retry_fav_byid.py'],
                   cwd=ROOT, timeout=3600)
print('crawl exit code:', r.returncode, flush=True)
