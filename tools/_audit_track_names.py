# -*- coding: utf-8 -*-
"""
曲目名真实性审计：对不在 43 张官方 OST 专辑曲目表中的“精选曲目名”
逐条调用网易云搜索接口，判断是否存在 HOYO-MiX / 原神 官方账号下的同名曲。
输出 tools/_audit_track_names.json（每条含候选证据）
"""
import json, re, time, urllib.parse, urllib.request

NAMES = json.load(open(r'tools\_audit_names.json', encoding='utf-8'))
OUT = r'tools\_audit_track_names.json'
OFFICIAL_ARTISTS = {'HOYO-MiX', '原神', '陈致逸', '苑迪萌', '王予曦', '姜创章', '丁谦',
                    '张亚杰', '汪梓凡', '陈思宇', '黄俊杰', '徐天阳', '李昊霖'}
CN = re.compile(r'[\u4e00-\u9fa5]')


def cn_part(n):
    return re.split(r'\s+(?=[A-Za-z])', n)[0].strip()


def norm(s):
    return re.sub(r'[\s·・:：,，.。!！?？\'"“”()（）\-—]', '', s).lower()


def search(kw, limit=20):
    url = ('https://music.163.com/api/search/get/web?s=%s&type=1&limit=%d&offset=0'
           % (urllib.parse.quote(kw), limit))
    req = urllib.request.Request(url, headers={
        'Referer': 'https://music.163.com/', 'User-Agent': 'Mozilla/5.0'})
    op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with op.open(req, timeout=20) as r:
        d = json.loads(r.read().decode('utf-8'))
    return (d.get('result') or {}).get('songs') or []


def judge(name, songs):
    tgt = norm(cn_part(name))
    exact, loose = [], []
    for s in songs:
        sname = s['name']
        artists = [a['name'] for a in s.get('artists', [])]
        album = (s.get('album') or {}).get('name', '')
        official = any(a in OFFICIAL_ARTISTS for a in artists) or '原神' in album
        rec = {'id': s['id'], 'name': sname, 'artists': artists, 'album': album,
               'official': official}
        if official and norm(cn_part(sname)) == tgt:
            exact.append(rec)
        elif official and tgt and tgt in norm(sname):
            loose.append(rec)
    return exact, loose


def main():
    res = []
    for i, name in enumerate(NAMES):
        cands = []
        for kw in [name, cn_part(name)]:
            try:
                cands += search(kw)
            except Exception as e:
                print('ERR', name, e)
            time.sleep(0.8)
            if cands:
                break
        exact, loose = judge(name, cands)
        verdict = 'exact' if exact else ('partial' if loose else 'none')
        rec = {'name': name, 'verdict': verdict, 'exact': exact[:5], 'partial': loose[:5]}
        res.append(rec)
        print('[%d/%d] %-14s %s' % (i + 1, len(NAMES), name, verdict), flush=True)
        for e in exact[:2]:
            print('      exact:', e['name'], '|', e['album'], '|', e['id'])
        for e in loose[:2]:
            print('      part :', e['name'], '|', e['album'], '|', e['id'])
    json.dump(res, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('done', len(res))


if __name__ == '__main__':
    main()
