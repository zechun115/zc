# -*- coding: utf-8 -*-
import json, os, subprocess, sys, time, urllib.request, base64
import websocket
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
PORT=9377; BASE='http://127.0.0.1:8127/'
srv=subprocess.Popen([sys.executable,'-m','http.server','8127','--bind','127.0.0.1'],cwd='.',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(1)
proc=subprocess.Popen([EDGE,'--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=%d'%PORT,'--user-data-dir='+os.path.abspath(r'tools\_edge_profile_o'),'about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
op=urllib.request.build_opener(urllib.request.ProxyHandler({}))
t0=time.time()
while time.time()-t0<20:
    try:
        targets=json.load(op.open('http://127.0.0.1:%d/json'%PORT)); page=[t for t in targets if t['type']=='page'][0]; break
    except Exception: time.sleep(0.5)
ws=websocket.create_connection(page['webSocketDebuggerUrl'],suppress_origin=True,timeout=60)
mid=0
def req(method,params=None):
    global mid; mid+=1; i=mid
    ws.send(json.dumps({'id':i,'method':method,'params':params or {}}))
    while True:
        m=json.loads(ws.recv())
        if m.get('id')==i: return m
req('Page.enable'); req('Runtime.enable'); req('Network.enable'); req('Network.setCacheDisabled',{'cacheDisabled':True})
def ev(expr):
    r=req('Runtime.evaluate',{'expression':expr,'returnByValue':True})
    return r.get('result',{}).get('result',{}).get('value')
for w in (1000,1440):
    req('Emulation.setDeviceMetricsOverride',{'width':w,'height':900,'deviceScaleFactor':1,'mobile':False})
    for p in ['index.html','story.html','region.html','album.html','character.html','insight.html','character-detail.html?name=迪卢克']:
        req('Page.navigate',{'url':BASE+p}); time.sleep(3.5)
        v=ev("JSON.stringify({sw:document.documentElement.scrollWidth,iw:window.innerWidth,body:document.body.scrollWidth,toc:!!(document.getElementById('pageToc')||document.getElementById('storyNav'))})")
        d=json.loads(v or '{}')
        flag='' if d.get('sw',0)<=d.get('iw',0)+1 else ' <-- OVERFLOW'
        print(w,p,d,flag)
        if w==1440 and p=='index.html':
            # 截取导览区域附近
            r=ev("(function(){var t=document.getElementById('pageToc');if(!t)return null;var y=t.getBoundingClientRect().top+window.scrollY;return y;})()")
            req('Runtime.evaluate',{'expression':'window.scrollTo(0,%d)'%max(0,int(r)-120)})
            time.sleep(0.8)
            shot=req('Page.captureScreenshot',{'format':'png'})
            open(r'tools/_shots/_index_toc.png','wb').write(base64.b64decode(shot['result']['data']))
proc.terminate(); srv.terminate()
