# -*- coding: utf-8 -*-
import json, os, subprocess, sys, time, urllib.request
import websocket
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
PORT=9366; BASE='http://127.0.0.1:8126/'
srv=subprocess.Popen([sys.executable,'-m','http.server','8126','--bind','127.0.0.1'],cwd='.',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(1)
proc=subprocess.Popen([EDGE,'--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=%d'%PORT,'--user-data-dir='+os.path.abspath(r'tools\_edge_profile_v'),'about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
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
req('Emulation.setDeviceMetricsOverride',{'width':1440,'height':1000,'deviceScaleFactor':1,'mobile':False})
def ev(expr):
    r=req('Runtime.evaluate',{'expression':expr,'returnByValue':True})
    res=r.get('result',{}).get('result',{})
    return res.get('value')

for p in ['index.html','story.html','region.html','album.html','character.html','character-detail.html?name=迪卢克','insight.html']:
    req('Page.navigate',{'url':BASE+p}); time.sleep(5)
    out=ev("""JSON.stringify((function(){
      var t=document.getElementById('pageToc')||document.getElementById('storyNav');
      var links=t?[].slice.call(t.querySelectorAll('a')).map(function(a){return a.textContent.replace(/\s+/g,' ').trim();}):[];
      var prev=t&&t.previousElementSibling;
      var prevLabel=prev?(prev.querySelector('h3,h4')?prev.querySelector('h3,h4').textContent.replace(/\s+/g,' ').trim().slice(0,20):prev.className):null;
      return {toc:t?t.id:null,n:links.length,links:links,prev:prevLabel,top:t?Math.round(t.getBoundingClientRect().top+window.scrollY):null};
    })())""")
    print('##',p,out)
    if p=='story.html':
        rows=ev("""JSON.stringify([].slice.call(document.querySelectorAll('#storyTable tr')).map(function(tr){return [].slice.call(tr.children).map(function(td){return td.textContent.replace(/\s+/g,' ').trim();}).slice(0,7).join(' | ');}))""")
        rows=json.loads(rows)
        for r in rows: print('   ',r)
        kpi=ev("JSON.stringify([].slice.call(document.querySelectorAll('#storyKpis .kpi-card')).map(function(c){return c.textContent.replace(/\s+/g,' ').trim();}))")
        print('   KPI',kpi)
        concl=ev("document.getElementById('storyConclusions').innerText.slice(0,400)")
        print('   CONCL',concl.replace('\n',' / ')[:400])
        ls=ev("JSON.stringify([].slice.call(document.querySelectorAll('#rkList .rk-row')).map(function(r){return r.innerText.replace(/\s+/g,' ').trim().slice(0,70);}))")
        print('   RANK',ls[:700])
proc.terminate(); srv.terminate()
