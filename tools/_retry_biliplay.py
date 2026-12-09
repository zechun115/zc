# -*- coding: utf-8 -*-
"""对 tracks_real.json 中 biliPlay 为 null 的曲目做 B站重采（严格真实版）。

与首轮 crawl_real.py 的差异（首轮缺陷 → 本轮对策）：
  1. 首轮取「搜索前5条结果的最大播放数」且不校验标题 → 会把无关视频（攻略/网课）当结果
     → 本轮只在「结果标题确实包含该曲目中文名」时才采信，且优先带 原神/HOYO-MiX 语境的结果
  2. 首轮被限流(code!=0)时直接记 null → 本轮退避重试，并对每首曲目尝试两档关键词
     （「原神+中文名」/「中文名」）
  3. 采信时同步记录 bvid+标题+播放量到 _biliplay_retry_log.json，可人工抽查核实

口径不变：biliPlay = B站「原神+曲名」搜索中标题确认包含该曲名的最相关视频播放量（真实接口数值）。
搜不到标题匹配的视频 → 保持 null（前端显示 —，不虚构）。
"""
import io, json, re, sys, time, random
import http.cookiejar, urllib.request, urllib.parse

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

ROOT = r'C:\Users\haofeng\Documents\新建文件夹'
REAL = ROOT + r'\tools\tracks_real.json'
LOG = ROOT + r'\tools\_biliplay_retry_log.json'

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
HDR = {'User-Agent': UA, 'Referer': 'https://search.bilibili.com/',
       'Accept': 'application/json', 'Accept-Language': 'zh-CN,zh;q=0.9'}


def bootstrap():
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    op.open(urllib.request.Request('https://www.bilibili.com/', headers={'User-Agent': UA}), timeout=15)
    return op


def fetch(op, url, retries=4):
    for i in range(retries):
        try:
            d = json.load(op.open(urllib.request.Request(url, headers=HDR), timeout=20))
            if isinstance(d, dict) and d.get('code') == 0:
                return d
            # 风控/限流 → 长退避
            wait = 20 + i * 20 + random.random() * 10
            print('    code=%s, backoff %.0fs' % (d.get('code'), wait), flush=True)
            time.sleep(wait)
        except Exception as e:
            time.sleep(8 + i * 6 + random.random() * 4)
    return None


def clean(t):
    return re.sub('<[^>]+>', '', t or '').replace('&quot;', '"').replace('&amp;', '&')


def norm(s):
    return re.sub(r'[\s·・\-—_｜|【】\[\]（）()]', '', s or '')


def zh_part(name):
    for i, ch in enumerate(name):
        if ch.isascii() and ch.isalpha():
            return name[:i].strip(' ·-—')
    return name.strip()


def en_part(name):
    m = re.search(r'([A-Za-z][A-Za-z0-9\'’,\.\-! ]{3,})', name)
    return (m.group(1).strip() if m else '')


def search(op, kw, ps=20):
    u = ('https://api.bilibili.com/x/web-interface/search/type?search_type=video'
         '&keyword=%s&page=1&page_size=%d' % (urllib.parse.quote(kw), ps))
    d = fetch(op, u)
    if not d:
        return None  # 接口彻底失败（区别于搜到但无匹配）
    return ((d.get('data') or {}).get('result') or [])


def pick(results, name, zh):
    """从搜索结果里挑选标题确实包含曲名的视频；返回 {bvid,title,play,tier} 或 None"""
    if not results:
        return None
    zn = norm(zh)
    if len(zn) < 2:
        return None
    en = en_part(name)
    cands = []
    for rank, v in enumerate(results):
        if not isinstance(v.get('play'), int):
            continue
        title = clean(v.get('title'))
        tn = norm(title)
        if zn not in tn:
            continue
        score = 0
        if '原神' in title or 'Genshin' in title:
            score += 3
        if en and norm(en.split()[0]) in tn:
            score += 3
        if 'OST' in title.upper() or 'HOYO' in title.upper() or '纯音乐' in title or 'BGM' in title.upper():
            score += 2
        if v.get('author') in ('原神', 'HOYO-MiX', '原神官方'):
            score += 3
        score += max(0, 3 - rank)  # 越靠前（越相关）加分
        cands.append({'bvid': v.get('bvid'), 'title': title, 'play': v['play'],
                      'score': score, 'rank': rank})
    if not cands:
        return None
    cands.sort(key=lambda c: (-c['score'], -c['play']))
    best = cands[0]
    best['tier'] = 'title-match'
    return best


def main():
    real = json.load(io.open(REAL, encoding='utf-8'))
    queue = [t for t in real if t.get('biliPlay') is None]
    print('待重试曲目: %d' % len(queue), flush=True)

    log = []
    if __import__('os').path.exists(LOG):
        log = json.load(io.open(LOG, encoding='utf-8'))
    done_ids = {r['ncmId'] for r in log}
    queue = [t for t in queue if t['ncmId'] not in done_ids]
    print('去除已重试后本批: %d' % len(queue), flush=True)

    op = bootstrap()
    time.sleep(1.5)
    ok = 0
    t0 = time.time()
    for i, t in enumerate(queue):
        name, nid = t['name'], t['ncmId']
        zh = zh_part(name)
        rec = None
        for kw in ('原神 ' + zh, zh):
            res = search(op, kw)
            if res is None:
                continue  # 接口失败换关键词再试
            rec = pick(res, name, zh)
            if rec:
                break
        entry = {'ncmId': nid, 'name': name, 'kw': zh}
        if rec:
            entry.update({'biliPlay': rec['play'], 'bvid': rec['bvid'],
                          'title': rec['title'], 'tier': rec['tier'], 'ts': int(time.time())})
            t['biliPlay'] = rec['play']
            ok += 1
        else:
            entry.update({'biliPlay': None, 'reason': 'no-title-match'})
        log.append(entry)
        n = i + 1
        if n % 10 == 0 or n == len(queue):
            json.dump(real, io.open(REAL, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            json.dump(log, io.open(LOG, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            el = time.time() - t0
            print('[%d/%d] 命中%d | %.0fs | %s -> %s' %
                  (n, len(queue), ok, el, name[:32], rec['play'] if rec else 'null'), flush=True)
        time.sleep(2.2 + random.random() * 1.8)

    json.dump(real, io.open(REAL, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(log, io.open(LOG, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    total_null = sum(1 for t in real if t.get('biliPlay') is None)
    print('完成：本批命中 %d / %d；全量仍有 %d 首 null' % (ok, len(queue), total_null), flush=True)


if __name__ == '__main__':
    main()
