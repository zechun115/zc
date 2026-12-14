# -*- coding: utf-8 -*-
"""把补充采集结果写回 js/data.js：
  1) TRACK_REAL 中 biliPlay 为 null 的专辑曲目，用严格标题匹配结果补上；
  2) TRACK_EXTRA 补齐 biliPlay；
  3) TRACK_EXTRA 中指向「非官方 OST」的网易云条目纠正（能换官方曲目就换，否则清空）；
  4) 记录每条改动到 tools/_gap_fill_applied.json 以便溯源。
只替换确证的值，未命中的字段保持 null。
"""
import io, os, re, json, sys, time

TMP = r'C:\Users\haofeng\AppData\Local\Temp\dgap'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'js', 'data.js')


def main():
    dry = '--apply' not in sys.argv
    bili = json.load(io.open(os.path.join(TMP, 'gap_bili.json'), encoding='utf-8'))
    real_null = json.load(io.open(os.path.join(TMP, 'real_null.json'), encoding='utf-8'))
    strict = json.load(io.open(os.path.join(TMP, 'extra_strict.json'), encoding='utf-8'))
    raw = io.open(DATA, 'rb').read()
    nl = '\r\n' if b'\r\n' in raw else '\n'
    txt = raw.decode('utf-8')

    applied = {'biliReal': [], 'biliExtra': [], 'extraFix': [], 'extraNull': []}

    # ---- 1) TRACK_REAL：按 ncmId 定位对象，替换其中的 biliPlay: null
    for r in real_null:
        g = bili.get(r['name'])
        if not g or g.get('biliPlay') is None:
            continue
        nid = r['ncmId']
        key = '"%s": {' % nid
        i = txt.find(key)
        if i < 0:
            print('WARN 未找到 TRACK_REAL 条目', nid, r['name'])
            continue
        j = txt.index('}', i)
        seg = txt[i:j]
        if '"biliPlay": null' not in seg:
            print('SKIP 已有值', nid, r['name'])
            continue
        seg2 = seg.replace('"biliPlay": null', '"biliPlay": %d' % g['biliPlay'], 1)
        txt = txt[:i] + seg2 + txt[j:]
        applied['biliReal'].append({'ncmId': nid, 'name': r['name'], 'biliPlay': g['biliPlay'],
                                    'bvid': g.get('bvid'), 'title': g.get('title')})

    # ---- 2) / 3) TRACK_EXTRA 重建
    m = re.search(r'const TRACK_EXTRA = (\{.*?\});' + re.escape(nl), txt, re.S)
    assert m, 'TRACK_EXTRA not found'
    extra = json.loads(m.group(1))
    strict_by_name = {x['name']: x for x in strict if x.get('name')}

    for name, v in extra.items():
        g = bili.get(name)
        if g and g.get('biliPlay') is not None and v.get('biliPlay') is None:
            v['biliPlay'] = g['biliPlay']
            applied['biliExtra'].append({'name': name, 'biliPlay': g['biliPlay'],
                                         'bvid': g.get('bvid'), 'title': g.get('title')})
        s = strict_by_name.get(name)
        if not s or s.get('official'):
            continue
        if s.get('fix'):
            fx = s['fix']
            old = (v.get('ncmId'), v.get('neteaseCmt'))
            v['ncmId'] = fx['ncmId']
            v['neteaseCmt'] = None  # 待回填
            applied['extraFix'].append({'name': name, 'from': list(old), 'to': fx['ncmId'],
                                        'toAlbum': fx['album'], 'toSong': fx['song']})
        else:
            old = (v.get('ncmId'), v.get('neteaseCmt'))
            v['ncmId'] = None
            v['neteaseCmt'] = None
            applied['extraNull'].append({'name': name, 'removed': list(old),
                                         'why': (s.get('album') or '') + ' / ' + (s.get('song') or '')})

    body = json.dumps(extra, ensure_ascii=False, separators=(',', ':'))
    txt = txt[:m.start(1)] + body + txt[m.end(1):]

    print('TRACK_REAL 补播放 %d 条 | TRACK_EXTRA 补播放 %d 条 | 纠正映射 %d 条 | 清空错误映射 %d 条'
          % (len(applied['biliReal']), len(applied['biliExtra']),
             len(applied['extraFix']), len(applied['extraNull'])))
    json.dump(applied, io.open(os.path.join(ROOT, 'tools', '_gap_fill_applied.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    if dry:
        print('（dry-run，未写文件；加 --apply 落地）')
        return
    io.open(DATA, 'wb').write(txt.encode('utf-8'))
    print('已写入 js/data.js')


if __name__ == '__main__':
    main()
