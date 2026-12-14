# -*- coding: utf-8 -*-
"""清洗 B 站播放量补采结果：剔除标题像「探索 / 攻略 / 实况」等非音乐视频的误命中，
对可疑条目用更严的关键词重搜一次，仍不达标则置 null。"""
import io, os, sys, json, re, time, random

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _fill_gap as G

TMP = r'C:\Users\haofeng\AppData\Local\Temp\dgap'
OUT = os.path.join(TMP, 'gap_bili.json')
BAD = ('探索', '地图', '攻略', '实况', '直播', '解说', '盘点', '排行', '强度',
       '养成', '教学', '教程', '前瞻', '联动', '抽卡', '配队', '任务', '活动',
       '剧情', '版本', '开箱', '汇总', '合集推荐')

G.B.GUIDE_TITLE = tuple(set(G.B.GUIDE_TITLE) | set(BAD))


def main():
    data = json.load(io.open(OUT, encoding='utf-8'))
    sus = [k for k, v in data.items() if v.get('title') and any(b in v['title'] for b in BAD)]
    print('可疑条目', len(sus))
    for name in sus:
        old = data[name]
        rec, kw = G.bili_pick(name)
        if rec:
            data[name].update({'biliPlay': rec['play'], 'bvid': rec['bvid'], 'title': rec['title'],
                               'author': rec['author'], 'score': rec['score'], 'kw': kw, 'cleaned': True})
            print('  重取', name[:26], '->', rec['play'], '|', rec['title'][:46])
        else:
            data[name].update({'biliPlay': None, 'bvid': None, 'title': None, 'author': None,
                               'cleaned': True, 'reason': 'guide-like-title-rejected'})
            print('  剔除', name[:26], '| 原:', (old.get('title') or '')[:46])
        json.dump(data, io.open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        time.sleep(1.8 + random.random())
    hits = sum(1 for v in data.values() if v.get('biliPlay'))
    print('清洗完成，命中 %d / %d' % (hits, len(data)))


if __name__ == '__main__':
    main()
