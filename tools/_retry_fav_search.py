# -*- coding: utf-8 -*-
"""修复版：对 61 首缺失红心数的曲目重采。
与 crawl_nc_fav.py 的差异：这些新曲点击搜索建议会落到 歌手页/专辑页（无 TrackCardWrapper），
改为 回车直达搜索结果页 → 切「单曲」标签 → 按评分双击播放 → 校验 songId → 读迷你播放条红心数。
结果追加进 tools/tracks_fav.jsonl（与原格式一致，_write_fav.py 直接合并）。
"""
import json, sys, time, io, os
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from crawl_nc_fav import (CDP, JS_TYPE, JS_SINGLE_TAB, JS_ROWS, JS_HEART,
                          JS_PLAYED_ID, zh_part, score_card)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRACKS = os.path.join(ROOT, 'tools', 'tracks_real.json')
OUT = os.path.join(ROOT, 'tools', 'tracks_fav.jsonl')

KEY_ENTER = [
    {'type': 'rawKeyDown', 'windowsKeyCode': 13, 'code': 'Enter', 'key': 'Enter'},
    {'type': 'keyUp', 'windowsKeyCode': 13, 'code': 'Enter', 'key': 'Enter'},
]


def crawl_track_enter(cdp, name, ncmId):
    zh = zh_part(name) or name
    played_before = cdp.ev(JS_PLAYED_ID)

    # 1. 输入曲名
    if not cdp.ev(JS_TYPE % json.dumps(zh)):
        return None, 'no-input'
    time.sleep(1.2)

    # 2. 回车直达搜索结果页（先页面事件，再 CDP 原始键）
    cdp.ev("(function(){const i=document.querySelector('input.cmd-input')||document.querySelector('input');"
           "if(!i)return false;i.focus();i.dispatchEvent(new KeyboardEvent('keydown',"
           "{key:'Enter',keyCode:13,which:13,bubbles:true}));return true;})()")
    time.sleep(2.0)
    def has_results():
        return cdp.ev("(function(){return document.querySelectorAll('[class*=\"TrackCardWrapper\"], .tr').length})()")
    if not has_results():
        cdp.send('Input.dispatchKeyEvent', KEY_ENTER[0])
        cdp.send('Input.dispatchKeyEvent', KEY_ENTER[1])
        time.sleep(2.5)
    if not has_results():
        return None, 'no-results-page'

    # 3. 切「单曲」标签
    tab = cdp.ev(JS_SINGLE_TAB)
    if not tab:
        # 有些版本标签文案节点位置不同，重试一次
        time.sleep(1.5)
        tab = cdp.ev(JS_SINGLE_TAB)
    if tab:
        cdp.click(tab['x'], tab['y'])
    rows = []
    t0 = time.time()
    while time.time() - t0 < 4:
        rows = cdp.ev(JS_ROWS) or []
        if rows:
            break
        time.sleep(0.4)
    if not rows:
        return None, 'no-rows'

    scored = sorted(((score_card(r['lines'], name, zh), r) for r in rows), key=lambda x: -x[0])

    def try_play(cands):
        for c in cands:
            cdp.dblclick(c['x'], c['y'])
            t0 = time.time()
            while time.time() - t0 < 7:
                pid = cdp.ev(JS_PLAYED_ID)
                if pid and pid != played_before:
                    if pid == str(ncmId):
                        time.sleep(1.2)  # 等红心数刷新
                        return pid
                    break
                time.sleep(0.4)
        return None

    pid = try_play([r for s, r in scored if s >= 1][:8])
    if not pid:
        # 评分过严时放宽到 >=0 的前 5 个再试
        pid = try_play([r for s, r in scored if s >= 0][:5])
    if not pid:
        return None, 'no-match'

    # 4. 读红心数
    hv = cdp.ev(JS_HEART)
    if not hv or not hv.get('heart'):
        time.sleep(1.5)
        hv = cdp.ev(JS_HEART)
    if not hv or not hv.get('heart'):
        return None, 'no-heart-read'
    return {'neteaseFav': hv['heart'], 'neteaseCmtLabel': hv.get('cmt', ''),
            'playedId': pid, 'src': 'client_search_enter'}, None


def main():
    tracks = json.load(io.open(TRACKS, encoding='utf-8'))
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
        print('全部已完成', flush=True)
        return
    cdp = CDP()
    n_done = 1651
    fw = io.open(OUT, 'a', encoding='utf-8')
    ok = 0
    for i, t in enumerate(queue):
        name, nid = t['name'], t['ncmId']
        rec, err = None, None
        for attempt in range(2):
            try:
                rec, err = crawl_track_enter(cdp, name, nid)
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
        n_done += 1
        if rec:
            ok += 1
        print('[%d/%d] %s -> %s' % (n_done, 1712, name[:38], out['neteaseFav'] or ('FAIL:' + str(err))), flush=True)
        time.sleep(0.8)
    fw.close()
    print('完成：命中 %d / %d' % (ok, len(queue)), flush=True)


if __name__ == '__main__':
    main()
