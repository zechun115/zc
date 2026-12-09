# -*- coding: utf-8 -*-
"""TRACK_EXTRA（剧情曲 / 地区曲，58 首）B站播放量严格复核。

原 crawl_extra.py 口径为「原神+曲名」搜索前 5 条的最大播放数，未校验标题，
导致多首曲目共用同一攻略视频播放量（如至冬/焰羽谷/永凝冻土同为 3988 万）。
本脚本逐首严格重采：只采信「标题确实包含该曲名且属音乐语境」的视频播放量，
并记录 bvid / 标题 / 关键词到 tools/_biliplay_extra_log.json 供人工核实。

本脚本只产出结果文件，不直接改 data.js；由 _write_bili.py 统一写回。
"""
import io, os, re, sys, json, time, random
import http.cookiejar, urllib.request, urllib.parse

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_JS = os.path.join(ROOT, 'js', 'data.js')
LOG = os.path.join(ROOT, 'tools', '_biliplay_extra_log.json')

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36')
HDR = {'User-Agent': UA, 'Referer': 'https://search.bilibili.com/',
       'Accept': 'application/json', 'Accept-Language': 'zh-CN,zh;q=0.9'}

GUIDE_WORDS = ('攻略', '宝箱', '全收集', '一条龙', '解密', '突破材料', '速刷',
               '领跑', '神瞳', '路线', '成就', '任务流程', '原石', '抽卡',
               '强度', '测评', '开荒', '配队', '圣遗物', '周本', '材料')
MUSIC_WORDS = ('ost', 'bgm', 'hoyo', '纯音乐', '原声', '音乐', '主题曲',
               '演奏', '翻弹', '钢琴', '曲', '歌', '试听', '无损', 'hi-res')


def clean(t):
    t = re.sub('<[^>]+>', '', t or '')
    return (t.replace('&#x27;', "'").replace('&quot;', '"')
             .replace('&amp;', '&').replace('&#39;', "'"))


def norm(s):
    return re.sub(r'[\s·・\-—_｜|【】\[\]（）()「」『』,，.。…!！?？\'"’:;：/\\+]', '', s or '').lower()


def new_opener():
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    try:
        op.open(urllib.request.Request('https://www.bilibili.com/',
                                       headers={'User-Agent': UA}), timeout=15)
    except Exception:
        pass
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
            time.sleep(6 + i * 6 + random.random() * 4)
        except Exception:
            time.sleep(4 + i * 4 + random.random() * 3)
    return None


def search(op, kw, tries=2):
    q = urllib.parse.quote(kw)
    d = _fetch(op, 'https://api.bilibili.com/x/web-interface/search/all/v2?keyword=' + q, tries)
    if d is not None:
        for m in ((d.get('data') or {}).get('result') or []):
            if m.get('result_type') == 'video':
                return m.get('data') or []
        return []
    d2 = _fetch(op, ('https://api.bilibili.com/x/web-interface/search/type'
                     '?search_type=video&keyword=%s&page=1&page_size=20' % q), tries)
    if d2 is not None:
        return ((d2.get('data') or {}).get('result') or [])
    return None


def pick(results, name):
    nm = norm(name)
    if len(nm) < 2 or not results:
        return None
    cands = []
    for rank, v in enumerate(results):
        if not isinstance(v.get('play'), int) or v['play'] <= 0:
            continue
        title = clean(v.get('title'))
        tn = norm(title)
        if nm not in tn:
            continue
        if any(w in title for w in GUIDE_WORDS):
            continue
        # 2 字通用词（至冬/蒙德/深渊）必须有明确音乐语境，避免误取通用热门视频
        music = any(w in tn for w in MUSIC_WORDS)
        if len(nm) <= 2 and not music:
            continue
        score = 0
        if '原神' in title or 'genshin' in tn:
            score += 3
        if music:
            score += 3
        if (v.get('author') or '') in ('原神', 'HOYO-MiX', '原神官方'):
            score += 3
        if len(tn) <= len(nm) + 14:
            score += 3
        score += max(0, 3 - rank)
        cands.append({'bvid': v.get('bvid'), 'title': title, 'play': v['play'],
                      'author': v.get('author'), 'score': score})
    if not cands:
        return None
    cands.sort(key=lambda c: (-c['score'], -c['play']))
    return cands[0]


def load_extra():
    s = io.open(DATA_JS, encoding='utf-8').read()
    m = re.search(r'const TRACK_EXTRA = (\{.*?\});\n', s, re.S)
    if not m:
        raise SystemExit('未找到 TRACK_EXTRA')
    return json.loads(m.group(1))


def main():
    extra = load_extra()
    log = {}
    if os.path.exists(LOG):
        log = json.load(io.open(LOG, encoding='utf-8'))
    queue = [n for n in extra if n not in log]
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    if limit:
        queue = queue[:limit]
    print('TRACK_EXTRA %d 首 | 已完成 %d | 本批 %d' % (len(extra), len(log), len(queue)), flush=True)
    op = new_opener()
    t0 = time.time()
    for i, name in enumerate(queue):
        kws = ['原神 ' + name, name + ' OST', name, '原神 OST ' + name, name + ' BGM 原神']
        rec, used = None, None
        for kw in kws:
            res = search(op, kw)
            if res is None:
                continue
            rec = pick(res, name)
            used = kw
            if rec:
                break
            time.sleep(0.7 + random.random() * 0.6)
        entry = {'name': name, 'kw': used, 'biliPlay': rec['play'] if rec else None}
        if rec:
            entry.update({'bvid': rec['bvid'], 'title': rec['title'],
                          'author': rec['author'], 'tier': 'strict-title-match',
                          'ts': int(time.time())})
        else:
            entry['reason'] = 'no-title-match-after-multi-kw'
        log[name] = entry
        json.dump(log, io.open(LOG, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        if (i + 1) % 10 == 0 or i + 1 == len(queue):
            hit = sum(1 for v in log.values() if v.get('biliPlay') is not None)
            print('[%d/%d] 命中 %d | %.0fs | %s -> %s'
                  % (i + 1, len(queue), hit, time.time() - t0, name,
                     rec['play'] if rec else 'null'), flush=True)
        time.sleep(1.2 + random.random())
    json.dump(log, io.open(LOG, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('完成：%d 条，命中 %d，未命中 %d，耗时 %.0fs'
          % (len(log), sum(1 for v in log.values() if v.get('biliPlay') is not None),
             sum(1 for v in log.values() if v.get('biliPlay') is None), time.time() - t0), flush=True)


if __name__ == '__main__':
    main()
