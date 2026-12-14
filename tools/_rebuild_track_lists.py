# -*- coding: utf-8 -*-
"""按官方发行数据重建 STORY_TRACKS / REGION_TRACKS / VERSION_EVENTS / STORY_LORE。

原则：只保留能对上官方专辑（或官方 PV）的曲名，曲名一律用官方原名；
地区代表曲按该地区官方专辑曲目的网易云评论数取前 6（other 取前 5）。
"""
import json, re, subprocess

DATA = r'js\data.js'
STORY = r'js\story.js'

# ---------- 1. 从 data.js 读取曲目与指标 ----------
dump = subprocess.run(
    ['node', '-e', r'''
const fs=require('fs'),vm=require('vm');
const src=fs.readFileSync('js/data.js','utf8');
const ctx={window:{},console};vm.createContext(ctx);
vm.runInContext(src+';this.__={ALBUMS,TRACK_REAL};',ctx);
const {ALBUMS,TRACK_REAL}=ctx.__;
const out=ALBUMS.map(a=>({region:a.region,version:a.version,name:a.name,tracks:a.tracks.map(t=>{
  const m=TRACK_REAL[t.ncmId]||{};
  return {name:t.name,ncmId:t.ncmId,cmt:m.neteaseCmt,bili:m.biliPlay,fav:m.neteaseFav};})}));
process.stdout.write(JSON.stringify(out));
'''],
    capture_output=True, text=True, encoding='utf-8')
albums = json.loads(dump.stdout)
cn = lambda n: re.split(r'\s+(?=[A-Za-z])', n)[0].strip()

# ---------- 2. 新 STORY_TRACKS（13 首，全部为官方专辑曲目） ----------
STORY_NEW = [
    ("神女劈观·唤情", "liyue", "2.4"),
    ("轻涟", "fontaine", "4.2"),
    ("岩壑之崩", "liyue", "1.6"),
    ("哀息之茧", "inazuma", "2.4"),
    ("和合大梦的曲调", "sumeru", "3.0"),
    ("咏歌与凯旋", "fontaine", "4.0"),
    ("炽烈的还魂诗·众灵颂", "natlan", "5.0"),
    ("捕风的归客", "mondstadt", "3.0"),
    ("无神怜爱的雪国", "snezhnaya", "3.0"),
    ("往冥府的安魂歌", "snezhnaya", "3.0"),
    ("银昼寒光", "snezhnaya", "7.0"),
    ("黑雪鹄的夜梦", "snezhnaya", "7.0"),
    ("琴弦呀，琴弦", "snezhnaya", "7.0"),
]
# 校验：每首都能在官方专辑里找到，且版本与专辑一致
all_tracks = {}
for a in albums:
    for t in a['tracks']:
        all_tracks.setdefault(cn(t['name']), []).append((a['version'], a['region'], t['name'], t['ncmId']))
for name, reg, ver in STORY_NEW:
    assert name in all_tracks, name
    vs = {v for v, _, _, _ in all_tracks[name]}
    assert ver in vs, (name, ver, vs)

# ---------- 3. 新 REGION_TRACKS（按评论数取前 N，排除剧情曲） ----------
N = {'mondstadt': 6, 'liyue': 6, 'inazuma': 6, 'sumeru': 6, 'fontaine': 6,
     'natlan': 6, 'nodkrai': 6, 'snezhnaya': 6, 'other': 5}
story_names = {s[0] for s in STORY_NEW}
pool = {}
for a in albums:
    if not a['region']:
        continue
    for t in a['tracks']:
        c = cn(t['name'])
        if c in story_names or t['cmt'] is None:
            continue
        pool.setdefault(a['region'], []).append((t['cmt'], c, a['version']))
region_entries = {}
for rid, n in N.items():
    items = sorted(pool.get(rid, []), key=lambda x: -x[0])[:n]
    region_entries[rid] = [(c, v) for _, c, v in items]

# ---------- 4. 生成 JS 文本 ----------
def story_block():
    lines = ['// 剧情音乐（2026-12-14 校正：仅保留可在官方专辑中逐条核实的曲目，曲名用官方原名）',
             'const STORY_TRACKS = [']
    for i, (name, reg, ver) in enumerate(STORY_NEW):
        sep = ',' if i < len(STORY_NEW) - 1 else ''
        lines.append('  { name: %s, region: %s, version: %s }%s' % (
            json.dumps(name, ensure_ascii=False).ljust(26),
            ('"%s"' % reg).ljust(14), ('"%s"' % ver).ljust(7), sep))
    lines.append('];')
    return '\n'.join(lines)


def region_block():
    lines = ['const REGION_TRACKS = {']
    rids = list(region_entries)
    for i, rid in enumerate(rids):
        lines.append('  %s: [' % rid)
        items = region_entries[rid]
        for j, (c, v) in enumerate(items):
            sep = ',' if j < len(items) - 1 else ''
            lines.append('    { name: %s, version: %s }%s' % (
                json.dumps(c, ensure_ascii=False).ljust(30), ('"%s"' % v).ljust(8), sep))
        lines.append('  ]%s' % (',' if i < len(rids) - 1 else ''))
    lines.append('};')
    return '\n'.join(lines)


s = open(DATA, encoding='utf-8').read()

# STORY_TRACKS
i = s.index('const STORY_TRACKS = [')
j = s.index('\n];', i) + len('\n];')
s = s[:i] + story_block() + s[j:]

# REGION_TRACKS
i = s.index('const REGION_TRACKS = {')
j = s.index('\n};', i) + len('\n};')
s = s[:i] + region_block() + s[j:]

# TRACK_EXTRA 清空（曲目均已并入官方专辑，不再需要补充表）
i = s.index('const TRACK_EXTRA = ')
j = s.index('\n', i)
s = s[:i] + 'const TRACK_EXTRA = {};' + s[j:]
open(DATA, 'w', encoding='utf-8', newline='\n').write(s)
print('data.js 重建完成：剧情 %d 首，地区 %d 条' % (len(STORY_NEW), sum(len(v) for v in region_entries.values())))

with open(r'tools\_region_new.json', 'w', encoding='utf-8') as f:
    json.dump(region_entries, f, ensure_ascii=False, indent=1)
