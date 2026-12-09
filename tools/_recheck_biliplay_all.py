# -*- coding: utf-8 -*-
"""B站曲目播放量「严格真实性」全量复核 / 重采。

背景：首轮 crawl_real.py 取「原神+曲名」搜索前 5 条结果的最大播放数，
      未校验标题，导致大量曲目误取攻略/全收集等无关视频的播放量（张冠李戴）。
      本脚本对这些记录逐首重采，口径与 _retry_biliplay.py 一致并加强：
        biliPlay = B站搜索结果中「标题确实包含该曲名（中文全名或英文全名）」
                  的最相关视频播放量（搜索接口真实数值）。
      同时把 bvid / 标题 / 关键词 / 命中档位写入 _biliplay_verify_log.json，
      每条都可回溯核实；搜不到标题匹配视频则记 null（前端显示 —，绝不编造）。

断点续跑：checkpoint 写 _biliplay_verify_log.json，重跑自动跳过已完成条目。
用法：python tools/_recheck_biliplay_all.py [LIMIT]   # LIMIT 可选，仅调试
"""
import io, os, sys, re, json, time, random, threading
import http.cookiejar, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REAL = os.path.join(ROOT, 'tools', 'tracks_real.json')
OLDLOG = os.path.join(ROOT, 'tools', '_biliplay_retry_log.json')
CKPT = os.path.join(ROOT, 'tools', '_biliplay_verify_log.json')

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36')
HDR = {'User-Agent': UA, 'Referer': 'https://search.bilibili.com/',
       'Accept': 'application/json', 'Accept-Language': 'zh-CN,zh;q=0.9'}

BAD_TITLE = ('考研英语', '背单词', '听歌学单词', '四六级', '英语词汇', '雅思', '托福')
GOOD_AUTHOR = ('原神', 'HOYO-MiX', '原神官方')
# 攻略 / 任务流程类视频：播放量与该曲目无关，必须排除（首轮数据错配的主要来源）
GUIDE_TITLE = ('攻略', '宝箱', '全收集', '一条龙', '神瞳', '领跑', '速刷', '突破材料',
               '副本', '魔神任务', '任务全流程', '全剧情', '剧情流程', '隐藏成就',
               '探索度', '地灵龛', '通关', '配队', '命座', '技能机制', '原石',
               '抽卡', '成就', '任务流程', '解密', '路线', '材料', '开荒')


def clean(t):
    t = re.sub('<[^>]+>', '', t or '')
    return (t.replace('&#x27;', "'").replace('&quot;', '"')
             .replace('&amp;', '&').replace('&#39;', "'"))


def norm(s):
    return re.sub(r'[\s·・\-—_｜|【】\[\]（）()「」『』,，.。…!！?？\'"’:;：/\\+]', '', s or '').lower()


def split_name(name):
    """拆成中文名 + 英文名。例：「未料的密谋 Unpredicted Conspiracy」"""
    m = re.match(r'^([^A-Za-z]*?)\s*([A-Za-z].*)$', name or '')
    if m:
        zh = m.group(1).strip(' ·-—…')
        en = m.group(2).strip()
    else:
        zh, en = (name or '').strip(), ''
    return zh, en


def keywords(name, zh, en):
    z = zh.strip(' …,，')
    kws = []
    if len(norm(z)) >= 2:
        kws.append('原神 ' + z)
        kws.append(z)
    if z and en:
        kws.append(z + ' ' + en)        # 双语全名最易命中 OST 单曲投稿
    if len(norm(en)) >= 6:
        kws.append(en)
    if z:
        kws.append(z + ' OST')
        kws.append('原神 OST ' + z)
    # 去重保序
    out, seen = [], set()
    for k in kws:
        if k not in seen:
            seen.add(k); out.append(k)
    return out[:6]


def new_opener():
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    try:
        op.open(urllib.request.Request('https://www.bilibili.com/',
                                       headers={'User-Agent': UA}), timeout=15)
    except Exception:
        pass
    # 注入 buvid3/buvid4，降低被 WAF 412 拦截的概率
    try:
        spi = json.load(op.open(urllib.request.Request(
            'https://api.bilibili.com/x/frontend/finger/spi', headers=HDR), timeout=15))
        for k, v in (('buvid3', spi['data']['b_3']), ('buvid4', spi['data']['b_4'])):
            cj.set_cookie(http.cookiejar.Cookie(
                0, k, v, None, False, '.bilibili.com', False, False, '/',
                True, False, None, None, None, None, {}))
    except Exception:
        pass
    return op


def _fetch(op, url, tries=2):
    for i in range(tries):
        try:
            d = json.load(op.open(urllib.request.Request(url, headers=HDR), timeout=20))
            if d.get('code') == 0:
                return d
            time.sleep(6 + i * 6 + random.random() * 4)  # -799 等风控退避
        except Exception:
            time.sleep(4 + i * 4 + random.random() * 3)
    return None


def search(op, kw, tries=2):
    """优先综合搜索接口（老 search/type 端点易被 WAF 412 拦截），失败再回落老接口。"""
    q = urllib.parse.quote(kw)
    d = _fetch(op, 'https://api.bilibili.com/x/web-interface/search/all/v2?keyword=' + q, tries)
    if d is not None:
        for m in ((d.get('data') or {}).get('result') or []):
            if m.get('result_type') == 'video':
                return m.get('data') or []
        return []  # 有响应但无视频模块
    d2 = _fetch(op, ('https://api.bilibili.com/x/web-interface/search/type'
                     '?search_type=video&keyword=%s&page=1&page_size=20' % q), tries)
    if d2 is not None:
        return ((d2.get('data') or {}).get('result') or [])
    return None  # 接口彻底不可用，区别于「搜到但无匹配」


def pick(results, name, zh, en):
    """挑选标题确实含曲名的最相关视频；返回 dict 或 None"""
    if not results:
        return None
    zhn, enn = norm(zh), norm(en)
    cands = []
    for rank, v in enumerate(results):
        if not isinstance(v.get('play'), int) or v['play'] <= 0:
            continue
        title = clean(v.get('title'))
        if any(b in title for b in BAD_TITLE):
            continue
        if any(b in title for b in GUIDE_TITLE):
            continue
        tn = norm(title)
        ok_zh = len(zhn) >= 3 and zhn in tn
        ok_en = len(enn) >= 6 and enn in tn
        # 短中文名（≤2 字）不能单独作为依据，必须辅以英文全名或严格等价
        if not ok_zh and len(zhn) >= 2 and zhn in tn and enn and ok_en:
            ok_zh = True
        if not (ok_zh or ok_en):
            continue
        score = 0
        if '原神' in title or 'genshin' in tn:
            score += 3
        if ok_en:
            score += 3
        if any(x in tn for x in ('ost', 'hoyo', 'bgm', '纯音乐', '原声')):
            score += 2
        author = v.get('author') or ''
        if author in GOOD_AUTHOR:
            score += 3
        if author == 'silomia':       # 该 UP 专发原神 OST 单曲，标题即曲名
            score += 2
        if len(tn) <= len(norm(name)) + 12:   # 标题基本就是曲名，非攻略长标题
            score += 2
        score += max(0, 3 - rank)
        cands.append({'bvid': v.get('bvid'), 'title': title, 'play': v['play'],
                      'author': author, 'score': score, 'rank': rank})
    if not cands:
        return None
    cands.sort(key=lambda c: (-c['score'], -c['play']))
    return cands[0]


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    real = json.load(io.open(REAL, encoding='utf-8'))
    oldlog = json.load(io.open(OLDLOG, encoding='utf-8'))
    # 旧日志中命中攻略/任务流程视频的记录一律作废，重新严格采集
    trusted = {r['ncmId'] for r in oldlog
               if r.get('biliPlay') is not None
               and not any(w in (r.get('title') or '') for w in GUIDE_TITLE)}
    ckpt = {}
    if os.path.exists(CKPT):
        ckpt = json.load(io.open(CKPT, encoding='utf-8'))
        # 早期 checkpoint 若混入了攻略视频，同样作废重采
        ckpt = {k: v for k, v in ckpt.items()
                if not any(w in (v.get('title') or '') for w in GUIDE_TITLE)}

    queue = [r for r in real if r['ncmId'] not in trusted and r['ncmId'] not in ckpt]
    if limit:
        queue = queue[:limit]
    print('总数 %d | 已严格采信 %d | 已完成 checkpoint %d | 本批待处理 %d'
          % (len(real), len(trusted), len(ckpt), len(queue)), flush=True)

    lock = threading.Lock()
    done = [0]
    openers = [new_opener()]  # 单线程，避免高频触发 B站 WAF 风控
    t0 = time.time()

    def work(idx_t):
        idx, t = idx_t
        op = openers[idx % len(openers)]
        name, nid = t['name'], t['ncmId']
        zh, en = split_name(name)
        rec, used_kw = None, None
        for kw in keywords(name, zh, en):
            res = search(op, kw)
            if res is None:
                continue
            rec = pick(res, name, zh, en)
            used_kw = kw
            if rec:
                break
            time.sleep(0.8 + random.random() * 0.8)
        entry = {'ncmId': nid, 'name': name, 'kw': used_kw,
                 'biliPlay': rec['play'] if rec else None}
        if rec:
            entry.update({'bvid': rec['bvid'], 'title': rec['title'],
                          'author': rec['author'], 'score': rec['score'],
                          'tier': 'strict-title-match', 'ts': int(time.time())})
        else:
            entry['reason'] = 'no-title-match-after-multi-kw'
        with lock:
            ckpt[nid] = entry
            t['biliPlay'] = rec['play'] if rec else None
            done[0] += 1
            n = done[0]
            if n % 10 == 0 or n == len(queue):
                json.dump(real, io.open(REAL, 'w', encoding='utf-8'),
                          ensure_ascii=False, indent=1)
                json.dump(ckpt, io.open(CKPT, 'w', encoding='utf-8'),
                          ensure_ascii=False, indent=1)
                hit = sum(1 for v in ckpt.values() if v.get('biliPlay') is not None)
                print('[%d/%d] 累计命中 %d | %.0fs | %s -> %s'
                      % (n, len(queue), hit, time.time() - t0, name[:28],
                         rec['play'] if rec else 'null'), flush=True)
        time.sleep(1.2 + random.random() * 1.2)
        return entry

    json.dump(ckpt, io.open(CKPT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    with ThreadPoolExecutor(max_workers=1) as ex:
        list(ex.map(work, enumerate(queue)))

    json.dump(real, io.open(REAL, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(ckpt, io.open(CKPT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    nulls = sum(1 for r in real if r.get('biliPlay') is None)
    print('完成：checkpoint %d 条，全量 null %d 首，耗时 %.0fs'
          % (len(ckpt), nulls, time.time() - t0), flush=True)


if __name__ == '__main__':
    main()
