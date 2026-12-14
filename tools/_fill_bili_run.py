# -*- coding: utf-8 -*-
"""补全 B 站播放量：对缺失曲目逐首严格搜索，命中即记录证据，未命中保持 null。
输出 tools/_gap_bili.json（按曲名索引），可断点续跑。
用法：python tools/_fill_bili_run.py <limit>
"""
import io, os, sys, re, json, time, random

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _fill_gap as G

TMP = r'C:\Users\haofeng\AppData\Local\Temp\dgap'
OUT = os.path.join(TMP, 'gap_bili.json')


def load_names():
    need = json.load(io.open(os.path.join(TMP, 'need_names.json'), encoding='utf-8'))
    # 追加：TRACK_REAL 中 biliPlay 为 null 的专辑曲目
    alb = json.load(io.open(os.path.join(TMP, 'album_tracks.json'), encoding='utf-8'))
    real = json.load(io.open(os.path.join(TMP, 'real_null.json'), encoding='utf-8'))
    names = list(need)
    for r in real:
        if r['name'] not in names:
            names.append(r['name'])
    return names


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    names = load_names()
    done = {}
    if os.path.exists(OUT):
        done = json.load(io.open(OUT, encoding='utf-8'))
    queue = [n for n in names if n not in done]
    if limit:
        queue = queue[:limit]
    print('待补 %d / 总 %d（已完成 %d）' % (len(queue), len(names), len(done)), flush=True)
    t0 = time.time()
    for i, name in enumerate(queue, 1):
        rec, kw = G.bili_pick(name)
        entry = {'name': name, 'kw': kw, 'biliPlay': rec['play'] if rec else None,
                 'ts': int(time.time())}
        if rec:
            entry.update({'bvid': rec['bvid'], 'title': rec['title'],
                          'author': rec['author'], 'score': rec['score']})
        done[name] = entry
        if i % 5 == 0 or i == len(queue):
            json.dump(done, io.open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            hit = sum(1 for v in done.values() if v.get('biliPlay'))
            print('[%d/%d] 命中 %d | %.0fs | %s -> %s'
                  % (i, len(queue), hit, time.time() - t0, name[:26],
                     rec['play'] if rec else 'null'), flush=True)
        time.sleep(1.5 + random.random() * 1.5)
    json.dump(done, io.open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('完成，命中 %d / %d' % (sum(1 for v in done.values() if v.get('biliPlay')), len(done)), flush=True)


if __name__ == '__main__':
    main()
