# -*- coding: utf-8 -*-
"""2026-12-15 剧情曲版本归属与 B 站对应视频校准。"""
import re, json

ROOT = r'C:\Users\haofeng\Documents\新建文件夹'
p = ROOT + r'\js\data.js'
s = open(p, encoding='utf-8').read()
nl = '\r\n' if '\r\n' in s else '\n'

old_start = s.index('// 剧情音乐（2026-12-14 校正')
old_end = s.index('// 地区音乐（含版本信息）')
new_block = '''// 剧情音乐（2026-12-14 校正；2026-12-15 复核版本归属）
// 版本＝曲目所属官方专辑的版本；《流星的轨迹》是持续更新的版本PV主题OST（专辑发布版标记 3.0），
// 其中《捕风的归客》《无神怜爱的雪国》《往冥府的安魂歌》分别对应 6.5 / 7.0 / 7.1 版本PV，按各自版本标注。
const STORY_TRACKS = [
  { name: "岩壑之崩", region: "liyue", version: "1.6" },
  { name: "神女劈观·唤情", region: "liyue", version: "2.4" },
  { name: "哀息之茧", region: "inazuma", version: "2.4" },
  { name: "和合大梦的曲调", region: "sumeru", version: "3.0" },
  { name: "咏歌与凯旋", region: "fontaine", version: "4.0" },
  { name: "轻涟", region: "fontaine", version: "4.2" },
  { name: "炽烈的还魂诗·众灵颂", region: "natlan", version: "5.0" },
  { name: "捕风的归客", region: "mondstadt", version: "6.5" },
  { name: "无神怜爱的雪国", region: "snezhnaya", version: "7.0" },
  { name: "银昼寒光", region: "snezhnaya", version: "7.0" },
  { name: "黑雪鹄的夜梦", region: "snezhnaya", version: "7.0" },
  { name: "琴弦呀，琴弦", region: "snezhnaya", version: "7.0" },
  { name: "往冥府的安魂歌", region: "snezhnaya", version: "7.1" }
];

/* ════════════════════════════════════════════════════════════════
 * STORY_BILI_VIDEO 剧情曲 ↔ B站对应视频（2026-12-15 逐首人工核对）
 *   口径：官方账号（原神 / HOYO-MiX）发布的同曲视频优先——官方视频标题常与网易云曲名不同
 *         （如网易云《神女劈观·唤情》对应官方剧情PV《神女劈观》、《轻涟》对应官方剧情PV《轻涟》、
 *          《咏歌与凯旋》对应官方 OST 宣传 MV、版本PV主题曲对应同名版本PV）；
 *         官方没有同曲视频的曲目，取该曲原声投稿/试听/现场演奏，不采信翻唱、二创合集与攻略视频。
 *   每条的 bvid / 视频标题 / UP主 / 播放量见 tools/_story_bili_curated.json，可逐条打开核实。
 * ════════════════════════════════════════════════════════════════ */
const STORY_BILI_VIDEO = {
  "岩壑之崩": { bvid: "BV1d8411a7na", title: "燃爆！圣彼得堡原神交响音乐会现场【若陀龙王主题曲 岩壑之崩】", author: "托利亞", type: "现场演奏", play: 971929 },
  "神女劈观·唤情": { bvid: "BV1kS4y1T7kK", title: "《原神》剧情PV-「神女劈观」", author: "原神", type: "官方剧情PV", play: 38247824 },
  "哀息之茧": { bvid: "BV1HN411C7Zq", title: "双语｜Chrysalis Suspirii 哀息之茧", author: "silomia", type: "原曲投稿", play: 7286 },
  "和合大梦的曲调": { bvid: "BV12V4y1U7Bt", title: "Melody of Brave Seeds 和合大梦的曲调", author: "silomia", type: "原曲投稿", play: 24805 },
  "咏歌与凯旋": { bvid: "BV1pF411U7mn", title: "「咏歌与凯旋」：《原神》枫丹篇OST宣传MV", author: "原神", type: "官方OST MV", play: 2338178 },
  "轻涟": { bvid: "BV1Jg4y197YW", title: "《原神》剧情PV-「轻涟」", author: "原神", type: "官方剧情PV", play: 21360857 },
  "炽烈的还魂诗·众灵颂": { bvid: "BV1xD1zY3EyD", title: "双语｜炽烈的还魂诗·众灵颂 Ode of Resurrection Doxology", author: "silomia", type: "原曲投稿", play: 2954 },
  "捕风的归客": { bvid: "BV1mpcezbE1i", title: "《原神》「空月之歌·变奏」版本PV：「捕风的归客」", author: "原神", type: "官方版本PV", play: 2672436 },
  "无神怜爱的雪国": { bvid: "BV1EpGA6uEDX", title: "《原神》7.0版本PV：「无神怜爱的雪国」", author: "原神", type: "官方版本PV", play: 4352739 },
  "银昼寒光": { bvid: "BV16AaT6KEX3", title: "银昼寒光 A Day Filled With Frigid Light", author: "silomia", type: "原曲投稿", play: 2340 },
  "黑雪鹄的夜梦": { bvid: "BV1cAaT6TEXE", title: "黑雪鹄的夜梦 Dream of the Black Snow Swan", author: "silomia", type: "原曲投稿", play: 5115 },
  "琴弦呀，琴弦": { bvid: "BV1vUe76AEvL", title: "《原神》至冬堡夜晚主题曲「琴弦呀，琴弦」百万级录音棚试听", author: "JLRS-jayfm", type: "原曲试听", play: 930285 },
  "往冥府的安魂歌": { bvid: "BV1yuY96rEL7", title: "《原神》7.1版本PV：「往冥府的安魂歌」", author: "原神", type: "官方版本PV", play: 3759385 }
};

'''.replace('\n', nl)
s = s[:old_start] + new_block + s[old_end:]

bili = {
    "1910911958": 38247824,
    "2100334024": 21360857,
    "1861578703": 971929,
    "1937114515": 7286,
    "1992344596": 24805,
    "2085833561": 2338178,
    "2635292784": 2954,
    "3348530646": 2672436,
    "3417762515": 4352739,
    "3438690348": 3759385,
    "3437730045": 2340,
    "3437729506": 5115,
    "3437729507": 930285,
}
for nid, val in bili.items():
    pat = re.compile(r'("%s": \{\r?\n    "neteaseCmt": \d+,\r?\n    "biliPlay": )(\d+)' % nid)
    s2, n = pat.subn(lambda m: m.group(1) + str(val), s)
    if n != 1:
        print('WARN', nid, 'matches', n)
    s = s2

old_note = ' *   2026-12-14：对 199 首 null 逐首重新严格搜索（标题须含曲名且为音乐视频），补齐 198 首；\n *   剩余 1 首确无标题匹配的音乐视频，保持 null。补采明细见 tools/_gap_fill_applied.json。'
new_note = old_note + '\n *   2026-12-15：逐首复核 13 首剧情曲的 B站对应关系。原先按曲名硬匹配，导致《神女劈观·唤情》命中俄语翻唱（513）、\n *   《轻涟》命中英文翻唱（7.4 万）、《流星的轨迹》曲目把版本PV或合集误记为 3.0 专辑曲。现改为\n *   「官方同曲视频优先（含剧情PV/版本PV/OST宣传MV），否则取该曲原声投稿」，明细见 STORY_BILI_VIDEO 与 tools/_story_bili_curated.json。'
assert old_note in s, 'header note not found'
s = s.replace(old_note, new_note)
open(p, 'w', encoding='utf-8', newline='').write(s)
print('data.js patched, CRLF=', '\r\n' in s)

curated = {
    "说明": "2026-12-15 剧情曲 B站对应视频逐首核对；播放量为 B站搜索接口 2026-12-15 快照值",
    "口径": "官方账号（原神/HOYO-MiX）同曲视频（剧情PV/版本PV/OST宣传MV）优先，其次该曲原声投稿/试听/现场演奏；不采信翻唱、二创合集、攻略",
    "tracks": {
        "岩壑之崩": {"ncmId": "1861578703", "bvid": "BV1d8411a7na", "title": "燃爆！圣彼得堡原神交响音乐会现场【若陀龙王主题曲 岩壑之崩】", "author": "托利亞", "play": 971929, "type": "现场演奏", "old": 4861},
        "神女劈观·唤情": {"ncmId": "1910911958", "bvid": "BV1kS4y1T7kK", "title": "《原神》剧情PV-「神女劈观」", "author": "原神", "play": 38247824, "type": "官方剧情PV", "old": 513, "note": "官方视频名省去副标题「·唤情」"},
        "哀息之茧": {"ncmId": "1937114515", "bvid": "BV1HN411C7Zq", "title": "双语｜Chrysalis Suspirii 哀息之茧", "author": "silomia", "play": 7286, "type": "原曲投稿", "old": 41722, "note": "旧值为钢琴独奏翻奏视频"},
        "和合大梦的曲调": {"ncmId": "1992344596", "bvid": "BV12V4y1U7Bt", "title": "Melody of Brave Seeds 和合大梦的曲调", "author": "silomia", "play": 24805, "type": "原曲投稿", "old": 24805},
        "咏歌与凯旋": {"ncmId": "2085833561", "bvid": "BV1pF411U7mn", "title": "「咏歌与凯旋」：《原神》枫丹篇OST宣传MV", "author": "原神", "play": 2338178, "type": "官方OST MV", "old": 2333386},
        "轻涟": {"ncmId": "2100334024", "bvid": "BV1Jg4y197YW", "title": "《原神》剧情PV-「轻涟」", "author": "原神", "play": 21360857, "type": "官方剧情PV", "old": 74127, "note": "旧值为英文翻唱"},
        "炽烈的还魂诗·众灵颂": {"ncmId": "2635292784", "bvid": "BV1xD1zY3EyD", "title": "双语｜炽烈的还魂诗·众灵颂 Ode of Resurrection Doxology", "author": "silomia", "play": 2954, "type": "原曲投稿", "old": 2888},
        "捕风的归客": {"ncmId": "3348530646", "bvid": "BV1mpcezbE1i", "title": "《原神》「空月之歌·变奏」版本PV：「捕风的归客」", "author": "原神", "play": 2672436, "type": "官方版本PV", "old": 2666249, "note": "6.5 版本PV，非 3.0 专辑曲"},
        "无神怜爱的雪国": {"ncmId": "3417762515", "bvid": "BV1EpGA6uEDX", "title": "《原神》7.0版本PV：「无神怜爱的雪国」", "author": "原神", "play": 4352739, "type": "官方版本PV", "old": 2462997, "note": "7.0 版本PV，旧值为二创合集"},
        "银昼寒光": {"ncmId": "3437730045", "bvid": "BV16AaT6KEX3", "title": "银昼寒光 A Day Filled With Frigid Light", "author": "silomia", "play": 2340, "type": "原曲投稿", "old": 2320},
        "黑雪鹄的夜梦": {"ncmId": "3437729506", "bvid": "BV1cAaT6TEXE", "title": "黑雪鹄的夜梦 Dream of the Black Snow Swan", "author": "silomia", "play": 5115, "type": "原曲投稿", "old": 798},
        "琴弦呀，琴弦": {"ncmId": "3437729507", "bvid": "BV1vUe76AEvL", "title": "《原神》至冬堡夜晚主题曲「琴弦呀，琴弦」百万级录音棚试听", "author": "JLRS-jayfm", "play": 930285, "type": "原曲试听", "old": 57539},
        "往冥府的安魂歌": {"ncmId": "3438690348", "bvid": "BV1yuY96rEL7", "title": "《原神》7.1版本PV：「往冥府的安魂歌」", "author": "原神", "play": 3759385, "type": "官方版本PV", "old": 3726332, "note": "7.1 版本PV，旧值非官方同曲视频"},
    },
}
json.dump(curated, open(ROOT + r'\tools\_story_bili_curated.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('curated json written')
