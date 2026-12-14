# -*- coding: utf-8 -*-
"""补齐 _fav_targets_197 中尚未采集到红心数的曲目（客户端迷你播放条 UI 值）。

用法: python tools/_fill_fav_50.py [--limit N]
产出: tools/_fav_missing.jsonl 每行 {ncmId,name,neteaseFav,neteaseCmtLabel,playedId,src,err}
"""
import json, os, sys, time

sys.path.insert(0, 'tools')
import crawl_nc_fav as base
import _retry_fav as retry

TARGETS = r'tools\_fav_targets_197.json'
OUT = r'tools\_fav_missing.jsonl'


def load_missing():
    targets = json.load(open(TARGETS, encoding='utf-8'))
    done = set()
    for f in (r'tools\_fav_new.jsonl', OUT):
        if not os.path.exists(f):
            continue
        for line in open(f, encoding='utf-8'):
            try:
                r = json.loads(line)
            except Exception:
                continue
            if r.get('neteaseFav'):
                done.add(str(r['ncmId']))
    return [t for t in targets if str(t['ncmId']) not in done]


def main():
    limit = None
    if '--limit' in sys.argv:
        limit = int(sys.argv[sys.argv.index('--limit') + 1])
    queue = load_missing()
    if limit:
        queue = queue[:limit]
    print('待补 %d 首' % len(queue), flush=True)

    cdp = base.CDP()
    fw = open(OUT, 'a', encoding='utf-8')
    ok = 0
    for i, t in enumerate(queue):
        name, nid = t['name'], str(t['ncmId'])
        rec, err = None, None
        try:
            rec, err = base.crawl_track(cdp, name, nid)
        except Exception as e:
            err = 'exc:%r' % e
        if not rec:
            try:
                r2, e2, term = retry.crawl_retry(cdp, name, nid)
                if r2:
                    rec = r2
            except Exception as e:
                err = 'retry-exc:%r' % e
        out = {'ncmId': nid, 'name': name,
               'neteaseFav': rec and rec['neteaseFav'],
               'neteaseCmtLabel': rec and rec.get('neteaseCmtLabel'),
               'playedId': rec and rec.get('playedId'),
               'src': rec and rec.get('src'), 'err': None if rec else err,
               'ts': int(time.time())}
        fw.write(json.dumps(out, ensure_ascii=False) + '\n')
        fw.flush()
        if rec:
            ok += 1
        print('[%d/%d] %-40s %s' % (i + 1, len(queue), name[:38],
                                    out['neteaseFav'] if rec else 'FAIL:' + str(err)), flush=True)
        time.sleep(0.5)
    fw.close()
    print('完成 %d/%d' % (ok, len(queue)), flush=True)


if __name__ == '__main__':
    main()
