# -*- coding: utf-8 -*-
"""用 B 站官方账号（原神 / HOYO-MiX / 陈致逸等）检索，判断曲名是否有官方音乐视频。"""
import json, re, time, urllib.parse, urllib.request

NAMES = [n for n in json.load(open(r'tools\_audit_names.json', encoding='utf-8'))]
OUT = r'tools\_audit_bili_official.json'
OP = urllib.request.build_opener(urllib.request.ProxyHandler({}))
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120.0 Safari/537.36')
OFFICIAL = {'原神', 'HOYO-MiX', '陈致逸', 'HOYO-MiX官方', '苑迪萌', '原神官方'}
MUSIC_HINT = ('OST', 'BGM', '原声', '纯音乐', '演奏', '诗琴', '4K', 'PV', '主题曲', '角色曲', 'EP')


def fetch(url, cookie=''):
    h = {'User-Agent': UA, 'Referer': 'https://www.bilibili.com/'}
    if cookie:
        h['Cookie'] = cookie
    r = OP.open(urllib.request.Request(url, headers=h), timeout=20)
    return json.loads(r.read().decode('utf-8'))


def get_cookie():
    try:
        r = OP.open(urllib.request.Request('https://www.bilibili.com/', headers={'User-Agent': UA}),
                    timeout=15)
        return '; '.join('%s=%s' % (c.name, c.value) for c in (r.headers.get_all('Set-Cookie') or []))
    except Exception:
        return ''


def clean(t):
    return re.sub(r'<[^>]+>', '', t)


def main():
    ck = get_cookie()
    out = []
    for i, name in enumerate(NAMES):
        res, err = [], None
        for attempt in range(2):
            try:
                u = ('https://api.bilibili.com/x/web-interface/search/type?search_type=video'
                     '&keyword=%s&page=1' % urllib.parse.quote(name + ' 原神'))
                d = fetch(u, ck)
                if d.get('code') != 0:
                    err = 'code:%s' % d.get('code')
                    ck = get_cookie()
                    time.sleep(4)
                    continue
                res = (d.get('data') or {}).get('result') or []
                err = None
                break
            except Exception as e:
                err = repr(e)
                ck = get_cookie()
                time.sleep(4)
        off, mus = [], []
        for v in res[:30]:
            title = clean(v.get('title') or '')
            author = v.get('author') or ''
            item = {'bvid': v.get('bvid'), 'title': title, 'author': author,
                    'play': v.get('play'), 'pubdate': v.get('pubdate')}
            if author in OFFICIAL and name in title:
                off.append(item)
            elif name in title and any(k in title.upper() for k in MUSIC_HINT):
                mus.append(item)
        verdict = 'official' if off else ('music' if mus else 'none')
        out.append({'name': name, 'verdict': verdict, 'official': off[:3],
                    'music': mus[:3], 'err': err})
        print('[%d/%d] %-12s %s' % (i + 1, len(NAMES), name, verdict), flush=True)
        for o in off[:2]:
            print('    官方:', o['title'][:50], '|', o['author'], '|', o['bvid'])
        if verdict == 'none' and mus:
            print('    音乐:', mus[0]['title'][:50], '|', mus[0]['author'])
        time.sleep(2.2)
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    from collections import Counter
    print(Counter(x['verdict'] for x in out))


if __name__ == '__main__':
    main()
