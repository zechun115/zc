# -*- coding: utf-8 -*-
"""把 _fav_missing.jsonl / _fav_new.jsonl 里采集到的红心数写回 data.js 的 TRACK_REAL。"""
import json, re, sys

SRC = r'js\data.js'


def load_favs():
    favs = {}
    for f in (r'tools\_fav_new.jsonl', r'tools\_fav_missing.jsonl'):
        try:
            lines = open(f, encoding='utf-8').read().splitlines()
        except FileNotFoundError:
            continue
        for line in lines:
            try:
                r = json.loads(line)
            except Exception:
                continue
            v = r.get('neteaseFav')
            if v:
                favs[str(r['ncmId'])] = v
    return favs


def main():
    favs = load_favs()
    s = open(SRC, encoding='utf-8').read()
    start = s.index('const TRACK_REAL = {')
    end = s.index('\n};', start)
    blk = s[start:end]
    n = 0
    for nid, val in favs.items():
        pat = re.compile(r'("%s":\s*\{[^}]*?"neteaseFav":\s*)null' % re.escape(nid))
        blk2, k = pat.subn(lambda m: m.group(1) + json.dumps(val, ensure_ascii=False), blk)
        if k:
            n += k
            blk = blk2
    s = s[:start] + blk + s[end:]
    open(SRC, 'w', encoding='utf-8', newline='\n').write(s)
    left = blk.count('"neteaseFav": null')
    print('写入 %d 条, 剩余 null %d 条, 共 %d 条' % (n, left, blk.count('"neteaseCmt"')))


if __name__ == '__main__':
    main()
