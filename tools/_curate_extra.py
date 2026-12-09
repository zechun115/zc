# -*- coding: utf-8 -*-
"""对 TRACK_EXTRA（58 首剧情曲 / 地区曲）的 B站播放量做最终人工裁定。

背景：
  TRACK_EXTRA 的键多为「地区名 / 剧情标签」（至冬、层岩巨渊、森林书、须弥城…），
  并非都有对应的单曲视频。早期「搜索前 5 条取最大播放」的做法会把攻略、任务解谜、
  BUG、开箱、剧集等无关视频的播放量算到曲目头上（例如至冬 / 古兽冰原 / 永凝冻土
  曾共用 3988 万，实际来自同一条攻略视频），属于张冠李戴。

本脚本的裁定标准（可逐条复核）：
  ACCEPT：视频标题确实包含曲名，且内容属音乐（OST / BGM / 试听 / 演奏 / 钢琴 /
          曲谱 / 扒谱 / 无损 / 印象曲 / 音乐合集）或为官方同名 PV（《原神》…「曲名」）。
  REJECT：攻略 / 任务 / 解谜 / BUG / 开箱 / 剧集 / 版本展示 / 剧情讨论 / 非本曲翻弹，
          以及仅有整张 OST 合集、无法对应到单曲者 → biliPlay 置 null（前端显示 —）。

结果写回 tools/_biliplay_extra_log.json，再由 _write_bili.py 统一落到 js/data.js。
"""
import io, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOG = os.path.join(ROOT, 'tools', '_biliplay_extra_log.json')

# 采信名单：曲名 -> 裁定理由（视频标题见 log，可到 B站逐条核对）
ACCEPT = {
    '神女劈观': '官方剧情PV「神女劈观」，曲名即 PV 名',
    '空月之歌': '官方空月之歌PV，曲名即 PV 名',
    '往冥府的安魂歌': '官方 7.1 版本PV，曲名即 PV 名',
    '听书人': '官方钟离角色演示，PV 名即曲名',
    '雷电将军': '官方雷电将军角色演示',
    '龙脊雪山': '官方龙脊雪山 OST 印象曲 MV',
    '琴弦呀琴弦': '至冬堡夜晚主题曲 录音棚试听',
    '皮拉米达城': '皮拉米达城夜晚 BGM 试听',
    '虚海望': '月之四版本 OST 试听（含虚海望）',
    '焰羽谷': '7.0 OST「焰羽谷」BGM 合集',
    '无神怜爱的雪国': '7.0 至冬地区音乐合集',
    '至冬': '至冬地区音乐合集（与雪国合集同源，已注明）',
    '风与牧歌之城': '《风与牧歌之城》专辑全曲视频',
    '蒙德': '蒙德篇 OST 介绍',
    '寂远无妄之国': '稻妻音乐专辑《寂远无妄之国》',
    '霜月之子': '霜月之子 BGM 纯享版',
    '壁炉之家': '壁炉之家印象歌曲',
    '大梦的曲调': '桓那兰那 BGM 演奏',
    '银昼寒光': '至冬篇 OST 诗琴演奏',
    '黑雪鹄的夜梦': '钢琴改编',
    '零露漙然': '至冬堡 钢琴谱',
    '夜隐晓至': '扒谱（Night Fades, Dawn Breaks）',
}

# 明确剔除：原值为无关视频/非本曲内容，必须置 null
REJECT = {
    '蒲公英的约定': '非原神 OST，是他人歌曲的原神乐器翻弹',
    '望月': '视频为「望月者的心愿」，与曲目《望月》不是同一首',
    '海灯节': '原神海灯节活动建议类视频',
    '层岩巨渊': '世界任务解谜合集',
    '森林书': '须弥开图主线攻略',
    '智慧之树': '角色剧情解读视频',
    '神里流': '角色演示片段，非该曲音乐视频',
    '水下华尔兹': '无关动画剪辑',
    '审判庭': '剧集分集视频',
    '须弥城': '隐藏任务攻略',
    '梅洛彼得堡': '枫丹主线任务合集',
    '杜南纳深坑': '地图介绍视频',
    '魔女的花园': '解谜攻略',
    '冰之女皇': '剧情搞笑视频',
    '至冬城': '版本主城展示视频，非音乐',
    '愚人众': '愚人众招新向二创',
    '北国银行': '玩梗短视频',
    '古兽冰原': 'BUG 教程',
    '霜殛寒峰': '区域任务视频',
    '永凝冻土': '探索补漏攻略',
    '异界来客': '植物大战僵尸改版视频',
    '旅行者': '剧情讨论视频',
    '虚渊暗星': '周边开箱视频',
    '深渊': '跑跑卡丁车 OST，非原神',
}

log = json.load(io.open(LOG, encoding='utf-8'))
kept = dropped = 0
for name, rec in log.items():
    if name in ACCEPT:
        if rec.get('biliPlay') is None:
            raise SystemExit('采信名单里的 %s 当前无播放值，需先补采' % name)
        rec['tier'] = 'curated-music-or-official-pv'
        rec['reason'] = ACCEPT[name]
        kept += 1
    elif name in REJECT:
        if rec.get('biliPlay') is not None:
            rec['rejected'] = {'biliPlay': rec['biliPlay'], 'title': rec.get('title'),
                               'bvid': rec.get('bvid'), 'why': REJECT[name]}
        rec['biliPlay'] = None
        rec.pop('bvid', None); rec.pop('title', None); rec.pop('author', None)
        rec['tier'] = 'rejected-non-music'
        rec['reason'] = REJECT[name]
        dropped += 1
    else:
        # 未列入两者：保持 null（多档关键词下确无标题匹配视频）
        if rec.get('biliPlay') is not None:
            raise SystemExit('未裁定的命中记录：%s（%s）' % (name, rec.get('title')))
        rec['reason'] = rec.get('reason') or 'no-title-match-after-multi-kw'

json.dump(log, io.open(LOG, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

hit = sum(1 for v in log.values() if v.get('biliPlay') is not None)
print('裁定完成：采信 %d 条，剔除 %d 条，留空 %d 条（合计 %d）'
      % (kept, dropped, len(log) - kept - dropped, len(log)))
print('当前有播放值 %d / %d' % (hit, len(log)))
