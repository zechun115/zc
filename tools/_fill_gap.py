# -*- coding: utf-8 -*-
"""补全缺失数据：网易云评论数 / B站相关视频播放量
原则：只写入真实接口返回值，逐条留证据（ncmId+专辑名 / bvid+标题+作者），
     搜不到就保持 null，绝不估算、绝不借用其他视频。
用法：python tools/_fill_gap.py <mode> [limit]
  mode = test | story | region | album | extra
"""
import io, os, sys, re, json, time, random, urllib.request, urllib.parse, http.cookiejar

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
if __name__ == '__main__':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import _recheck_biliplay_all as B   # 复用既有的严格标题匹配 / 风控退避逻辑

UA = B.UA
NC_HDR = {'User-Agent': UA, 'Referer': 'https://music.163.com/', 'Accept': 'application/json'}

NC_OP = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
BB_OP = B.new_opener()

assert '原神'  # 说明编码


def json_get(op, url, headers, tries=3, gap=2.0):
    for i in range(tries):
        try:
            return json.load(op.open(urllib.request.Request(url, headers=headers), timeout=25))
        except Exception:
            time.sleep(gap + i * gap)
    return None


def nc_search(kw, limit=12):
    u = ('https://music.163.com/api/search/get/web?s=%s&type=1&limit=%d&offset=0'
         % (urllib.parse.quote(kw), limit))
    d = json_get(NC_OP, u, NC_HDR)
    if not d:
        return []
    return ((d.get('result') or {}).get('songs') or [])


def nc_comments(song_id):
    u = 'https://music.163.com/api/v1/resource/comments/R_SO_4_%s?limit=1&offset=0' % song_id
    d = json_get(NC_OP, u, NC_HDR)
    if not d:
        return None
    return d.get('total')


def nc_clean(s):
    return re.sub(r'[\s\u3000]', '', s or '').lower()


def nc_pick(name, songs):
    """在搜索结果里挑「原神官方 OST」单曲：专辑名或歌手含原神/HOYO-MiX，且曲名匹配。"""
    want = nc_clean(name)
    best = []
    for s in songs:
        nm = nc_clean(s.get('name'))
        album = (s.get('album') or {}).get('name') or ''
        artists = ' '.join((a.get('name') or '') for a in (s.get('artists') or []))
        official = ('原神' in album) or ('原神' in artists) or ('HOYO-MiX' in artists)
        if not official:
            continue
        # 曲名需包含中文名（允许带英文后缀或括号说明）
        base = nc_clean(name)
        if base and base not in nm:
            continue
        score = 0
        if nm == want:
            score += 4
        if nm.startswith(want):
            score += 2
        if '原神' in album:
            score += 3
        if 'HOYO' in artists.upper():
            score += 2
        if any(k in album for k in ('OST', '原声', '游戏原声')):
            score += 1
        if '伴奏' in nm or 'instrumental' in nm:
            score -= 4
        best.append((score, s, album, artists))
    if not best:
        return None
    best.sort(key=lambda x: -x[0])
    score, s, album, artists = best[0]
    return {'id': str(s.get('id')), 'songName': s.get('name'), 'album': album,
            'artists': artists, 'score': score}


def bili_pick(name):
    zh, en = B.split_name(name)
    rec, used = None, None
    for kw in B.keywords(name, zh, en):
        res = B.search(BB_OP, kw)
        if res is None:
            continue
        rec = B.pick(res, name, zh, en)
        used = kw
        if rec:
            break
        time.sleep(0.8 + random.random() * 0.8)
    return rec, used


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else 'test'
    limit = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    print(mode, limit)


if __name__ == '__main__':
    main()
