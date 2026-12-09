# -*- coding: utf-8 -*-
"""把严格复核后的 B站播放量统一写回 js/data.js（不改其它字段）。

依赖：
  tools/tracks_real.json            1712 首曲目三项实测指标
  tools/_biliplay_extra_log.json   TRACK_EXTRA 58 首的严格复核结果
动作：
  1) 重建 TRACK_REAL 块（ncmId -> neteaseCmt / biliPlay / neteaseFav），注释更新口径
  2) 只更新 TRACK_EXTRA 的 biliPlay 字段（ncmId / neteaseCmt 原样保留）
  3) 更新文件头部与专辑段的「数据来源统一声明」文字
"""
import io, os, re, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_JS = os.path.join(ROOT, 'js', 'data.js')
REAL = os.path.join(ROOT, 'tools', 'tracks_real.json')
EXTRA_LOG = os.path.join(ROOT, 'tools', '_biliplay_extra_log.json')

real = json.load(io.open(REAL, encoding='utf-8'))
src = io.open(DATA_JS, encoding='utf-8').read()

# ---------- 1) TRACK_REAL ----------
realmap = {r['ncmId']: {'neteaseCmt': r.get('neteaseCmt'),
                        'biliPlay': r.get('biliPlay'),
                        'neteaseFav': r.get('neteaseFav')} for r in real}
src, n = re.subn(r'\n/\* =+ 真实平台数据[\s\S]*?const TRACK_REAL[\s\S]*?;\n', '\n', src)
if n != 1:
    raise SystemExit('TRACK_REAL 块定位异常: %d' % n)

block = ('\n/* ======== 真实平台数据（网易云评论数 2026-11-04 复采；'
         '红心数 2026-11-07 首采 + 2026-11-11 客户端 UI 全量复采；'
         'B站相关视频播放量 2026-11-11 全量严格复核） ========\n')
block += ' * neteaseCmt → 网易云单曲评论总数（真实接口，精确值，1712/1712）\n'
block += ' * neteaseFav → 网易云单曲红心/收藏数（客户端迷你播放条 UI 显示值原文；<1000 精确，999+/1w+/10w+/100w+ 为客户端粗粒度标签，未做估算；1712/1712）\n'
block += ' * biliPlay   → B站搜索中「标题确实包含该曲名（中文全名或英文全名）」的最相关视频播放量（真实接口数值）\n'
block += ' *   2026-11-11 对全量逐首复核：首轮仅取搜索前 5 条最大播放数、未校验标题，会把攻略/全收集等无关视频计入，已全部重采并更正。\n'
block += ' *   每条采信记录（bvid / 视频标题 / 播放量 / 关键词）见 tools/_biliplay_verify_log.json 与 tools/_biliplay_retry_log.json，可逐条打开 B站核实。\n'
block += ' *   null 表示多档关键词下确无标题匹配视频，前端留空显示 —，绝不估算或填充。\n'
block += ' */\n'
block += 'const TRACK_REAL = ' + json.dumps(realmap, ensure_ascii=False, separators=(',', ':')) + ';\n'

idx = -1
for anchor in ('/* 获取曲目完整数据（严格真实版）', '/* 曲目平台热度数据'):
    idx = src.find(anchor)
    if idx >= 0:
        break
if idx < 0:
    raise SystemExit('未找到插入锚点')
src = src[:idx] + block + '\n' + src[idx:]

# ---------- 2) TRACK_EXTRA ----------
m = re.search(r'const TRACK_EXTRA = (\{.*?\});\n', src, re.S)
if not m:
    raise SystemExit('未找到 TRACK_EXTRA')
extra = json.loads(m.group(1))
elog = json.load(io.open(EXTRA_LOG, encoding='utf-8')) if os.path.exists(EXTRA_LOG) else {}
changed = 0
for name, v in extra.items():
    rec = elog.get(name)
    if not rec:
        continue
    newplay = rec.get('biliPlay')
    if v.get('biliPlay') != newplay:
        v['biliPlay'] = newplay
        changed += 1
new_extra = 'const TRACK_EXTRA = ' + json.dumps(extra, ensure_ascii=False, separators=(',', ':')) + ';\n'
src = src[:m.start()] + new_extra + src[m.end():]

# ---------- 3) 口径文字 ----------
src = src.replace(
    '② biliPlay：B站「原神+曲名」相关视频播放量（原始次数）',
    '② biliPlay：B站搜索中「标题确实包含该曲名」的最相关视频播放量（原始次数；2026-11-11 全量严格复核，逐条留存 bvid 与视频标题）')
src = src.replace(
    '· B站「原神+曲名」相关视频播放量（官方接口，TRACK_REAL.biliPlay）',
    '· B站搜索中标题确实包含该曲名的最相关视频播放量（官方接口，TRACK_REAL.biliPlay；2026-11-11 全量严格复核）')
src = src.replace(
    '/* ======== 补充真实数据（按曲名索引：网易云评论数 + B站相关视频播放量，2026-10 爬取） ========\n'
    ' * 用于 STORY_TRACKS / REGION_TRACKS 中未纳入专辑曲目库的曲名\n */',
    '/* ======== 补充真实数据（按曲名索引：网易云评论数 + B站相关视频播放量） ========\n'
    ' * 用于 STORY_TRACKS / REGION_TRACKS 中未纳入专辑曲目库的曲名\n'
    ' * B站播放量 2026-11-11 逐首严格复核（仅采信标题含曲名且属音乐语境的视频），\n'
    ' * 采信记录见 tools/_biliplay_extra_log.json；无匹配视频者留空，不估算。\n */')

io.open(DATA_JS, 'w', encoding='utf-8').write(src)

withplay = sum(1 for v in realmap.values() if isinstance(v['biliPlay'], (int, float)))
withfav = sum(1 for v in realmap.values() if isinstance(v['neteaseFav'], str))
extraplay = sum(1 for v in extra.values() if isinstance(v.get('biliPlay'), (int, float)))
print('写回完成：TRACK_REAL %d 条 | biliPlay %d/%d | neteaseFav %d/%d'
      % (len(realmap), withplay, len(realmap), withfav, len(realmap)))
print('TRACK_EXTRA %d 条 | 更新 %d 条 | biliPlay 有值 %d/%d'
      % (len(extra), changed, extraplay, len(extra)))
