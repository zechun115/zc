# -*- coding: utf-8 -*-
"""最终校验：B 站播放量必须满足
   标题包含曲名（中文全名或英文全名），且
   ① 标题含音乐类标记（OST/BGM/原声/主题曲/诗琴/钢琴/演奏/纯音乐/4K/无损/翻唱/音乐），或
   ② 标题基本就是曲名本身（去符号后长度不超过曲名 + 8 字）。
不满足则视为误命中，置 null（宁可留空也不张冠李戴）。"""
import io, os, sys, json, re

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _fill_gap as G

TMP = r'C:\Users\haofeng\AppData\Local\Temp\dgap'
OUT = os.path.join(TMP, 'gap_bili.json')
MUSIC = ('ost', 'bgm', '原声', '主题曲', '诗琴', '钢琴', '演奏', '纯音乐', '4k',
         '无损', '翻唱', '音乐', '音轨', 'hires', 'hi-res', '试听', '曲谱')


def norm(s):
    return re.sub(r'[\s·・\-—_｜|【】\[\]（）()「」『』,，.。…!！?？\'"’:;：/\\+～~]', '', s or '').lower()


def ok(name, title):
    if not title:
        return False
    zh, en = G.B.split_name(name)
    tn = norm(title)
    name_hit = (len(norm(zh)) >= 2 and norm(zh) in tn) or (len(norm(en)) >= 6 and norm(en) in tn)
    if not name_hit:
        return False
    if any(m in tn for m in MUSIC):
        return True
    return len(tn) <= len(norm(name)) + 8


def main():
    data = json.load(io.open(OUT, encoding='utf-8'))
    drop = []
    for k, v in data.items():
        if v.get('biliPlay') and not ok(k, v.get('title')):
            drop.append((k, v.get('title'), v.get('biliPlay')))
            v.update({'biliPlay': None, 'bvid': None, 'title': None, 'author': None,
                      'reason': 'title-not-music'})
    json.dump(data, io.open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('剔除 %d 条误命中：' % len(drop))
    for k, t, p in drop:
        print('  ', k[:24], '|', p, '|', (t or '')[:50])
    print('最终命中 %d / %d' % (sum(1 for v in data.values() if v.get('biliPlay')), len(data)))


if __name__ == '__main__':
    main()
