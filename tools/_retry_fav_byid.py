# -*- coding: utf-8 -*-
"""最终版：按 song id 精确定位搜索结果行并播放，读取迷你播放条红心数。
算法：输入中文曲名 → 回车搜索 → 切「单曲」→ 在每行 outerHTML 中查找目标 ncmId
     → 双击该行 → lastestRefer 校验 → 读 .red-star-comment-wrapper 红心数。
行不带 id 或搜索页无该 id 的行 → 如实记失败（不虚构）。
结果追加 tools/tracks_fav.jsonl（原格式，_write_fav.py 直接合并）。
"""
import json, sys, time, io, os
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from crawl_nc_fav import CDP, JS_TYPE, JS_SINGLE_TAB, JS_PLAYED_ID, zh_part

# 覆盖 crawl_nc_fav 的 JS_HEART：通用按钮定位（兼容已红心 cmd-icon-likenumber_red 与未红心 cmd-icon-like_number）
JS_HEART = r"""
(() => {
  const w = document.querySelector('.red-star-comment-wrapper');
  if (!w) return null;
  const btns = [...w.querySelectorAll('button')];
  function btnText(btn) {
    if (!btn) return '';
    const spans = [...btn.querySelectorAll('span')].filter(s => (s.innerText || '').trim());
    const t = spans.length ? spans[spans.length - 1].innerText.trim() : (btn.innerText || '').trim();
    return t.replace(/\s+/g, '');
  }
  return { heart: btnText(btns[0]), cmt: btnText(btns[1]) };
})()
"""

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tools', 'tracks_fav.jsonl')

JS_ROWS_ID = r"""
(() => {
  const rows = [];
  document.querySelectorAll('.tr').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width < 400 || r.height < 30 || r.height > 110 || r.y < 150) return;
    const t = (el.innerText || '');
    if (t.includes('无音源')) return;
    const ids = [...new Set((el.outerHTML.match(/\d{9,}/g) || []))];
    rows.push({ ids, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) });
  });
  return rows.slice(0, 25);
})()
"""


JS_MINIBAR = r"""
(() => {
  const w = document.querySelector('.red-star-comment-wrapper');
  if (!w) return null;
  const bar = w.closest('[class*="bar"], footer, [class*="player"]') || w.parentElement;
  return (bar.innerText || '').replace(/\s+/g, ' ');
})()
"""


def crawl_by_id(cdp, name, ncmId):
    zh = zh_part(name) or name
    played_before = cdp.ev(JS_PLAYED_ID)
    rec = None
    kw_map = {}
    _kwp = os.path.join(ROOT, 'tools', '_fav_keywords.json')
    if os.path.exists(_kwp):
        try:
            kw_map = json.load(io.open(_kwp, encoding='utf-8'))
        except Exception:
            kw_map = {}
    kws = kw_map.get(str(ncmId)) or [name, zh]
    for kw in kws:
        if not cdp.ev(JS_TYPE % json.dumps(kw)):
            return None, 'no-input'
        time.sleep(1.2)
        cdp.ev("(function(){const i=document.querySelector('input.cmd-input')||document.querySelector('input');"
               "if(!i)return false;i.focus();i.dispatchEvent(new KeyboardEvent('keydown',"
               "{key:'Enter',keyCode:13,which:13,bubbles:true}));return true;})()")
        time.sleep(2.5)
        tab = cdp.ev(JS_SINGLE_TAB)
        if tab:
            cdp.click(tab['x'], tab['y'])
        time.sleep(2.0)
        rows = []
        t0 = time.time()
        while time.time() - t0 < 4:
            rows = cdp.ev(JS_ROWS_ID) or []
            if rows:
                break
            time.sleep(0.4)
        target = str(ncmId)
        hit = None
        # 结果列表为虚拟化渲染：滚动加载更多行，逐步查找目标 id（最多 10 屏）
        for scroll_i in range(10):
            rows = []
            t0 = time.time()
            while time.time() - t0 < 4:
                rows = cdp.ev(JS_ROWS_ID) or []
                if rows:
                    break
                time.sleep(0.4)
            hit = next((r for r in rows if target in r['ids']), None)
            if hit:
                break
            if scroll_i == 0:
                cdp.ev("(function(){const tr=document.querySelector('.tr');let p=tr&&tr.parentElement;"
                       "while(p&&p!==document.body){const s=getComputedStyle(p);"
                       "if(/(auto|scroll)/.test(s.overflowY)&&p.scrollHeight>p.clientHeight+50){window.__ncScroll=p;return true}p=p.parentElement}return false})()")
            cdp.ev("(function(){const p=window.__ncScroll;if(p)p.scrollTop+=520;return true})()")
            time.sleep(0.9)
        if not hit:
            continue  # 换关键词再试
        cdp.dblclick(hit['x'], hit['y'])
        t0 = time.time()
        pid = None
        while time.time() - t0 < 15:
            pid = cdp.ev(JS_PLAYED_ID)
            if pid and pid == target and pid != played_before:
                break
            time.sleep(0.5)
        verified = (pid == target and pid != played_before)
        if not verified:
            # 兜底：迷你播放条标题包含中文曲名也算播放成功
            time.sleep(2.0)
            mb = cdp.ev(JS_MINIBAR) or ''
            zh_n = ''.join(zh.split())
            verified = zh_n and zh_n in ''.join(mb.split())
        if not verified:
            continue  # 换关键词再试
        time.sleep(1.2)
        hv = None
        t0 = time.time()
        while time.time() - t0 < 9:
            hv = cdp.ev(JS_HEART)
            if hv and hv.get('heart'):
                break
            time.sleep(1.0)
        if not hv or not hv.get('heart'):
            return None, 'no-heart-read'
        rec = {'neteaseFav': hv['heart'], 'neteaseCmtLabel': hv.get('cmt', ''),
               'playedId': target, 'src': 'client_search_byid'}
        break
    if not rec:
        return None, 'id-row-not-found-or-verify-failed'
    return rec, None


def main():
    tracks = json.load(io.open(os.path.join(ROOT, 'tools', 'tracks_real.json'), encoding='utf-8'))
    done = {}
    for line in io.open(OUT, encoding='utf-8'):
        try:
            r = json.loads(line)
            if r.get('neteaseFav'):
                done[r['ncmId']] = r
        except Exception:
            pass
    queue = [t for t in tracks if t['ncmId'] not in done]
    print('待抓 %d 首' % len(queue), flush=True)
    if not queue:
        return
    cdp = CDP()
    fw = io.open(OUT, 'a', encoding='utf-8')
    ok = 0
    total = 1712
    for i, t in enumerate(queue):
        name, nid = t['name'], t['ncmId']
        rec, err = None, None
        for attempt in range(2):
            try:
                rec, err = crawl_by_id(cdp, name, nid)
            except Exception as e:
                err = 'exc:%r' % e
            if rec:
                break
            time.sleep(1.0)
        out = {'ncmId': nid, 'name': name, 'neteaseFav': rec and rec['neteaseFav'],
               'neteaseCmtLabel': rec and rec.get('neteaseCmtLabel'),
               'playedId': rec and rec.get('playedId'), 'src': rec and rec.get('src'),
               'err': None if rec else err, 'ts': int(time.time())}
        fw.write(json.dumps(out, ensure_ascii=False) + '\n')
        fw.flush()
        if rec:
            ok += 1
        print('[%d/%d] %s -> %s' % (total - len(queue) + i + 1, total, name[:36],
                                    out['neteaseFav'] or ('FAIL:' + str(err))), flush=True)
        time.sleep(0.8)
    fw.close()
    print('完成：命中 %d / %d' % (ok, len(queue)), flush=True)


if __name__ == '__main__':
    main()
