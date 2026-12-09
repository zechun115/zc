# -*- coding: utf-8 -*-
"""
针对新增197首曲目(珍珠之歌6/悯宥慈怜之垠/愿逐月华照君明)的红心数采集
复用 crawl_nc_fav.py 的 CDP 逻辑，目标指向 _fav_targets_197.json，
输出到独立文件 _fav_new.jsonl，不污染已有 tracks_fav.jsonl。
"""
import json, os, sys, time
import crawl_nc_fav as base

TARGETS = r'tools\_fav_targets_197.json'
OUT = r'tools\_fav_new.jsonl'
HEARTBEAT = r'tools\_fav_new_heartbeat.json'


def main():
    limit = None
    if '--limit' in sys.argv:
        limit = int(sys.argv[sys.argv.index('--limit') + 1])

    tracks = json.load(open(TARGETS, encoding='utf-8'))
    done = {}
    if os.path.exists(OUT):
        for line in open(OUT, encoding='utf-8'):
            try:
                r = json.loads(line)
                if r.get('neteaseFav'):
                    done[r['ncmId']] = r
            except Exception:
                pass
    queue = [t for t in tracks if str(t['ncmId']) not in done]
    if limit:
        queue = queue[:limit]
    print('目标 %d, 已完成 %d, 待抓 %d' % (len(tracks), len(done), len(queue)), flush=True)

    cdp = base.CDP()
    n_done = len(done)
    fw = open(OUT, 'a', encoding='utf-8')
    try:
        for t in queue:
            name, nid = t['name'], str(t['ncmId'])
            rec, err = None, None
            for attempt in range(2):
                try:
                    rec, err = base.crawl_track(cdp, name, nid)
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
            tag = out['neteaseFav'] if rec else ('FAIL:' + str(err))
            print('[%d/%d] %s -> %s' % (n_done, len(tracks), name[:38], tag), flush=True)
            json.dump({'done': n_done, 'total': len(tracks), 'last': name, 'fav': out['neteaseFav'], 'ts': int(time.time())},
                      open(HEARTBEAT, 'w', encoding='utf-8'), ensure_ascii=False)
            time.sleep(0.6)
    finally:
        fw.close()


if __name__ == '__main__':
    main()
