# -*- coding: utf-8 -*-
"""为 3 张新专辑的曲目采集网易云真实评论数(neteaseCmt)，写入 TRACK_REAL。"""
import json, urllib.request, time, random, sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
ck = json.load(open(os.path.join(ROOT, 'nc_cookie.json')))
music_u = ck.get('MUSIC_U')
HDR = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
       'Referer': 'https://music.163.com/', 'Cookie': 'MUSIC_U=' + music_u}

newt = json.load(open(os.path.join(ROOT, '_albums_tracks_new.json'), encoding='utf-8'))
# 去重 ncmId -> 是否真实存在
nids = {}
for lst in newt.values():
    for t in lst:
        nids[t['ncmId']] = True
nid_list = list(nids.keys())
print('去重后曲目数:', len(nid_list))

OUT = os.path.join(ROOT, '_new_cmt.json')
if os.path.exists(OUT):
    done = json.load(open(OUT, encoding='utf-8'))
else:
    done = {}
todo = [n for n in nid_list if n not in done]
print('已完成', len(done), '待采', len(todo))

def fetch(nid):
    url = 'https://music.163.com/api/v1/resource/comments/R_SO_4_%s?limit=1' % nid
    for i in range(4):
        try:
            req = urllib.request.Request(url, headers=HDR)
            j = json.loads(urllib.request.urlopen(req, timeout=15).read().decode('utf-8', 'ignore'))
            if j.get('code') == 200 and 'total' in j:
                return j['total']
            if j.get('code') in (301, 302, -462, 415):  # 需要登录/限流
                time.sleep(2 + random.random() * 2)
                continue
            return None
        except Exception:
            time.sleep(1.5 + random.random() * 2)
    return None

cnt = 0
for nid in todo:
    cmt = fetch(nid)
    done[nid] = cmt
    cnt += 1
    if cnt % 20 == 0:
        json.dump(done, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
        print('进度 %d/%d' % (cnt, len(todo)), flush=True)
    time.sleep(0.35 + random.random() * 0.5)

json.dump(done, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
hit = sum(1 for v in done.values() if v is not None)
print('完成。评论命中 %d/%d' % (hit, len(done)))
