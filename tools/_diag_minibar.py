# -*- coding: utf-8 -*-
"""诊断：播放指定曲目后 dump 迷你播放条 DOM，定位红心元素为何读不到"""
import subprocess, time, urllib.request, json, io, sys, base64
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)
EXE = r'E:\LenovoSoftstore\Install\wangyiyunyinyue\cloudmusic.exe'
WD = r'E:\LenovoSoftstore\Install\wangyiyunyinyue'
subprocess.run(['taskkill', '/F', '/IM', 'cloudmusic.exe'], capture_output=True)
time.sleep(4)
subprocess.Popen([EXE, '--remote-debugging-port=9222'], cwd=WD)
op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
for i in range(40):
    time.sleep(4)
    try:
        ts = json.load(op.open('http://127.0.0.1:9222/json', timeout=4))
        if any('pub/app.html' in t.get('url', '') for t in ts):
            break
    except Exception:
        pass
time.sleep(8)
ts = json.load(op.open('http://127.0.0.1:9222/json', timeout=5))
page = [t for t in ts if 'pub/app.html' in t.get('url', '')][0]
import websocket
ws = websocket.create_connection(page['webSocketDebuggerUrl'], suppress_origin=True, timeout=25)
mid = [0]
def send(method, params=None):
    mid[0] += 1
    i = mid[0]
    ws.send(json.dumps({'id': i, 'method': method, 'params': params or {}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == i:
            return m
def ev(expr):
    r = send('Runtime.evaluate', {'expression': expr, 'returnByValue': True})
    if r.get('result', {}).get('exceptionDetails'):
        return 'EXC'
    return r.get('result', {}).get('result', {}).get('value')

TARGET = '2756019200'   # 挪德卡莱 Nod-Krai
# 搜索
ev("(function(){const i=document.querySelector('input.cmd-input')||document.querySelector('input');"
   "const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;s.call(i,'挪德卡莱 Nod-Krai');"
   "i.dispatchEvent(new Event('input',{bubbles:true}));i.focus();"
   "i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',keyCode:13,which:13,bubbles:true}));})()")
time.sleep(3.5)
tab = ev("(function(){const els=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&(e.innerText||'').trim()==='单曲');for(const e of els){const r=e.getBoundingClientRect();if(r.y>100&&r.y<260)return{x:r.x+r.width/2,y:r.y+r.height/2}}return null})()")
if tab:
    send('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': tab['x'], 'y': tab['y'], 'button': 'left', 'clickCount': 1})
    send('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': tab['x'], 'y': tab['y'], 'button': 'left', 'clickCount': 1})
time.sleep(2.5)
rows = ev("(function(){const out=[];document.querySelectorAll('.tr').forEach(el=>{const r=el.getBoundingClientRect();"
          "const ids=[...new Set((el.outerHTML.match(/\\d{9,}/g)||[]))];out.push({ids:ids,x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)})});return out})()") or []
hit = next((r for r in rows if TARGET in r['ids']), None)
print('row found:', bool(hit), flush=True)
if hit:
    send('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': hit['x'], 'y': hit['y'], 'button': 'left', 'clickCount': 1})
    send('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': hit['x'], 'y': hit['y'], 'button': 'left', 'clickCount': 1})
    time.sleep(0.05)
    send('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': hit['x'], 'y': hit['y'], 'button': 'left', 'clickCount': 2})
    send('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': hit['x'], 'y': hit['y'], 'button': 'left', 'clickCount': 2})
    time.sleep(6)
print('now playing refer:', ev("localStorage.getItem('lastestRefer')") , flush=True)
print()
print('=== .red-star-comment-wrapper ===')
print(ev("(function(){const w=document.querySelector('.red-star-comment-wrapper');return w?w.outerHTML.slice(0,1800):'NULL'})()"), flush=True)
print()
print('=== minibar 区域文本 ===')
print(ev("(function(){const w=document.querySelector('.red-star-comment-wrapper');if(!w)return 'NULL';const bar=w.closest('[class*=\"bar\"],footer,[class*=\"player\"]');return bar?bar.innerText.slice(0,200):'no-bar'})()"), flush=True)
print()
print('=== 底部区域 class 索引 ===')
print(ev("(function(){const out=[];document.querySelectorAll('[class*=\"play\"],[class*=\"bar\"]').forEach(el=>{const r=el.getBoundingClientRect();if(r.y>700&&r.height<200&&r.width>600)out.push({cls:String(el.className).slice(0,80),txt:(el.innerText||'').replace(/\\s+/g,' ').slice(0,80)})});return out.slice(0,8)})()"), flush=True)
mid[0] += 1
ws.send(json.dumps({'id': mid[0], 'method': 'Page.captureScreenshot', 'params': {'format': 'png'}}))
while True:
    m = json.loads(ws.recv())
    if m.get('id') == mid[0]:
        io.open('_nc_diag2.png', 'wb').write(base64.b64decode(m['result']['data']))
        print('shot saved')
        break
ws.close()
