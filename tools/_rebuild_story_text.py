# -*- coding: utf-8 -*-
"""重建 story.js 中的 VERSION_EVENTS 与 STORY_LORE：只陈述官方发行可核实的信息。"""
import json

P = r'js\story.js'
s = open(P, encoding='utf-8').read()  # universal newlines -> \n

VERSION_EVENTS = {
    "1.6": ("版本 OST《珍珠之歌》发行",
            "《珍珠之歌 The Shimmering Voyage》（68 首）收录《岩壑之崩》。", "liyue"),
    "2.4": ("稻妻与海灯节双发行",
            "《佚落迁忘之岛》（稻妻场景 OST，60 首）与《飞彩镌流年》EP（3 首）发行，收录《哀息之茧》《神女劈观·唤情》。", "inazuma"),
    "3.0": ("须弥开放 · 两张专辑",
            "《智妙明论之林》（须弥场景 OST，100 首）与《流星的轨迹》（53 首）发行，收录《和合大梦的曲调》《捕风的归客》《无神怜爱的雪国》《往冥府的安魂歌》。", "sumeru"),
    "4.0": ("枫丹开放",
            "《白露澈明之泉》（枫丹场景 OST，96 首）发行，收录《咏歌与凯旋》。", "fontaine"),
    "4.2": ("《轻涟》EP 发行",
            "EP《轻涟 La vaguelette》（2 首：原曲与伴奏版）收录《轻涟》。", "fontaine"),
    "5.0": ("纳塔开放",
            "《炽炎交逐之原》（纳塔场景 OST，78 首）发行，收录《炽烈的还魂诗·众灵颂》。", "natlan"),
    "7.0": ("至冬 EP 发行",
            "《悯宥慈怜之垠》（至冬 EP，102 首）发行，收录《银昼寒光》《黑雪鹄的夜梦》《琴弦呀，琴弦》。", "snezhnaya"),
}

LORE = {
    "神女劈观·唤情": {
        "role": "《飞彩镌流年》EP · 2.4",
        "theme": "京剧唱段 · 人声/器乐双版",
        "story": "收录于《飞彩镌流年》游戏原声 EP（3 首），同时存在「无人声纯器乐版」；2.4 版本的官方剧情 PV《神女劈观》即此曲。",
        "feeling": "戏腔起落之间，传统戏曲的板眼与游戏叙事接上了同一口气。"
    },
    "轻涟": {
        "role": "《轻涟 La vaguelette》EP · 4.2",
        "theme": "法语人声 · EP 双版",
        "story": "收录于同名 EP（2 首：原曲与伴奏版），是 4.2 版本枫丹篇章的人声曲目，官方同步释出演唱版本。",
        "feeling": "像谢幕时的一束水光，把神性与人间的距离唱成一线。"
    },
    "岩壑之崩": {
        "role": "《珍珠之歌》· 1.6",
        "theme": "官方原声",
        "story": "收录于版本 OST《珍珠之歌 The Shimmering Voyage》（1.6，68 首）。",
        "feeling": "低音一层层压下来，像山体在远处缓慢翻身。"
    },
    "哀息之茧": {
        "role": "《佚落迁忘之岛》· 2.4",
        "theme": "官方原声",
        "story": "收录于稻妻场景 OST《佚落迁忘之岛 Islands of the Lost and Forgotten》（2.4，60 首）。",
        "feeling": "薄薄一层弦乐裹着呼吸，安静得近乎克制。"
    },
    "和合大梦的曲调": {
        "role": "《智妙明论之林》· 3.0",
        "theme": "官方原声",
        "story": "收录于须弥场景 OST《智妙明论之林 Forest of Jnana and Vidya》（3.0，100 首）。",
        "feeling": "旋律像在林间被反复哼起，转个弯又回到原点。"
    },
    "咏歌与凯旋": {
        "role": "《白露澈明之泉》· 4.0",
        "theme": "官方原声",
        "story": "收录于枫丹场景 OST《白露澈明之泉 Fountain of Belleau》（4.0，96 首）。",
        "feeling": "前半段收着力，后半段才把整支乐队放出来。"
    },
    "炽烈的还魂诗·众灵颂": {
        "role": "《炽炎交逐之原》· 5.0",
        "theme": "官方原声 · 同题三版之一",
        "story": "收录于纳塔场景 OST《炽炎交逐之原 Land of Tleyaoyotl》（5.0，78 首）；同一张专辑另有《炽烈的还魂诗·再现》与《炽烈的还魂诗·节录》。",
        "feeling": "人声一层层叠上去，像火苗被风推着往上走。"
    },
    "捕风的归客": {
        "role": "《流星的轨迹》· 3.0",
        "theme": "官方原声",
        "story": "收录于《流星的轨迹 Footprints of the Traveler》（3.0，53 首）。",
        "feeling": "木管先探路，弦乐在后面慢慢把地平线铺开。"
    },
    "无神怜爱的雪国": {
        "role": "《流星的轨迹》· 3.0 · 7.0 版本 PV 同名",
        "theme": "官方原声 · 版本 PV 同名",
        "story": "收录于《流星的轨迹》（3.0，53 首）；7.0 版本 PV 亦以「无神怜爱的雪国」为题。",
        "feeling": "冷冽的开场，像推开门就是一整片没有回声的雪。"
    },
    "往冥府的安魂歌": {
        "role": "《流星的轨迹》· 3.0 · 7.1 版本 PV 同名",
        "theme": "官方原声 · 版本 PV 同名",
        "story": "收录于《流星的轨迹》（3.0，53 首）；7.1 版本 PV 亦以「往冥府的安魂歌」为题。",
        "feeling": "低音持续往下沉，旋律却始终留着一线向上的光。"
    },
    "银昼寒光": {
        "role": "《悯宥慈怜之垠》· 7.0",
        "theme": "官方原声",
        "story": "收录于至冬 EP《悯宥慈怜之垠 Where Mercy Endures》（7.0，102 首）。",
        "feeling": "清亮的高音划过，像雪面反光刺了一下眼睛。"
    },
    "黑雪鹄的夜梦": {
        "role": "《悯宥慈怜之垠》· 7.0",
        "theme": "官方原声",
        "story": "收录于至冬 EP《悯宥慈怜之垠 Where Mercy Endures》（7.0，102 首）。",
        "feeling": "夜色铺得很厚，旋律像远处一盏不肯灭的灯。"
    },
    "琴弦呀，琴弦": {
        "role": "《悯宥慈怜之垠》· 7.0",
        "theme": "官方原声",
        "story": "收录于至冬 EP《悯宥慈怜之垠 Where Mercy Endures》（7.0，102 首）。",
        "feeling": "拨弦一句一句地问，伴奏慢慢把答案补上。"
    },
}


def build_version_events():
    lines = ['const VERSION_EVENTS = {']
    keys = list(VERSION_EVENTS)
    for i, k in enumerate(keys):
        ev, desc, reg = VERSION_EVENTS[k]
        sep = ',' if i < len(keys) - 1 else ''
        lines.append('  "%s": { event: %s, desc: %s, region: "%s" }%s' % (
            k, json.dumps(ev, ensure_ascii=False), json.dumps(desc, ensure_ascii=False), reg, sep))
    lines.append('};')
    return '\n'.join(lines)


def build_lore():
    lines = ['const STORY_LORE = {']
    keys = list(LORE)
    for i, k in enumerate(keys):
        d = LORE[k]
        lines.append('  "%s": {' % k)
        lines.append('    role: %s,' % json.dumps(d['role'], ensure_ascii=False))
        lines.append('    theme: %s,' % json.dumps(d['theme'], ensure_ascii=False))
        lines.append('    story: %s,' % json.dumps(d['story'], ensure_ascii=False))
        lines.append('    feeling: %s' % json.dumps(d['feeling'], ensure_ascii=False))
        lines.append('  }%s' % (',' if i < len(keys) - 1 else ''))
    lines.append('};')
    return '\n'.join(lines)


i = s.index('const VERSION_EVENTS = {')
j = s.index('\n};', i) + len('\n};')
s = s[:i] + build_version_events() + s[j:]

i = s.index('const STORY_LORE = {')
j = s.index('\n};', i) + len('\n};')
s = s[:i] + build_lore() + s[j:]

open(P, 'w', encoding='utf-8', newline='\r\n').write(s)
print('story.js 重建完成：版本 %d 个，注脚 %d 条' % (len(VERSION_EVENTS), len(LORE)))
