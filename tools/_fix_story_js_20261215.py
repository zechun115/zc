# -*- coding: utf-8 -*-
"""2026-12-15 剧情页文案/口径同步：版本事件、注脚、B站对应视频口径、表格链接。"""

ROOT = r'C:\Users\haofeng\Documents\新建文件夹'

# ---------------- story.js ----------------
p = ROOT + r'\js\story.js'
raw = open(p, encoding='utf-8', newline='').read()
crlf = '\r\n' in raw
s = raw.replace('\r\n', '\n')


def rep(old, new, count=1):
    global s
    assert s.count(old) == count, 'story.js pattern count=%d for: %s' % (s.count(old), old[:70])
    s = s.replace(old, new)


# 1) STORY_LORE 三首版本PV曲
rep('''  "捕风的归客": {
    role: "《流星的轨迹》· 3.0",
    theme: "官方原声",
    story: "收录于《流星的轨迹 Footprints of the Traveler》（3.0，53 首）。",
    feeling: "木管先探路，弦乐在后面慢慢把地平线铺开。"
  },
  "无神怜爱的雪国": {
    role: "《流星的轨迹》· 3.0 · 7.0 版本 PV 同名",
    theme: "官方原声 · 版本 PV 同名",
    story: "收录于《流星的轨迹》（3.0，53 首）；7.0 版本 PV 亦以「无神怜爱的雪国」为题。",
    feeling: "冷冽的开场，像推开门就是一整片没有回声的雪。"
  },
  "往冥府的安魂歌": {
    role: "《流星的轨迹》· 3.0 · 7.1 版本 PV 同名",
    theme: "官方原声 · 版本 PV 同名",
    story: "收录于《流星的轨迹》（3.0，53 首）；7.1 版本 PV 亦以「往冥府的安魂歌」为题。",
    feeling: "低音持续往下沉，旋律却始终留着一线向上的光。"
  },''',
'''  "捕风的归客": {
    role: "《流星的轨迹》· 6.5 版本PV主题曲",
    theme: "版本PV主题曲 · 官方原声",
    story: "收录于版本PV主题 OST《流星的轨迹 Footprints of the Traveler》（持续更新，53 首）；对应 6.5 版本PV「捕风的归客」（官方账号「原神」发布）。",
    feeling: "木管先探路，弦乐在后面慢慢把地平线铺开。"
  },
  "无神怜爱的雪国": {
    role: "《流星的轨迹》· 7.0 版本PV主题曲",
    theme: "版本PV主题曲 · 官方原声",
    story: "收录于版本PV主题 OST《流星的轨迹》（53 首）；对应 7.0 版本PV「无神怜爱的雪国」（官方账号「原神」发布）。",
    feeling: "冷冽的开场，像推开门就是一整片没有回声的雪。"
  },
  "往冥府的安魂歌": {
    role: "《流星的轨迹》· 7.1 版本PV主题曲",
    theme: "版本PV主题曲 · 官方原声",
    story: "收录于版本PV主题 OST《流星的轨迹》（53 首）；对应 7.1 版本PV「往冥府的安魂歌」（官方账号「原神」发布）。",
    feeling: "低音持续往下沉，旋律却始终留着一线向上的光。"
  },''')

# 2) 版本事件
rep('''const VERSION_DATES = {
  '1.2':'2020-12','1.5':'2021-04','2.4':'2022-01','2.5':'2022-02','3.0':'2022-08',
  '4.2':'2023-11','4.3':'2023-12','5.0':'2024-08','6.0':'2025-04','6.4':'2025-10',
  '6.7':'2026-06','7.0':'2026-08','7.1':'2026-09'
};''',
'''// 日期取该版本剧情曲所属官方专辑的发行月份（来源：ALBUMS.releaseDate）
const VERSION_DATES = {
  '1.6':'2021-07','2.4':'2022-01','3.0':'2022-10','4.0':'2023-10','4.2':'2023-11',
  '5.0':'2024-10','6.5':'2026-03','7.0':'2026-09','7.1':'2026-10'
};''')

rep('''const VERSION_EVENTS = {
  "1.6": { event: "版本 OST《珍珠之歌》发行", desc: "《珍珠之歌 The Shimmering Voyage》（68 首）收录《岩壑之崩》。", region: "liyue" },
  "2.4": { event: "稻妻与海灯节双发行", desc: "《佚落迁忘之岛》（稻妻场景 OST，60 首）与《飞彩镌流年》EP（3 首）发行，收录《哀息之茧》《神女劈观·唤情》。", region: "inazuma" },
  "3.0": { event: "须弥开放 · 两张专辑", desc: "《智妙明论之林》（须弥场景 OST，100 首）与《流星的轨迹》（53 首）发行，收录《和合大梦的曲调》《捕风的归客》《无神怜爱的雪国》《往冥府的安魂歌》。", region: "sumeru" },
  "4.0": { event: "枫丹开放", desc: "《白露澈明之泉》（枫丹场景 OST，96 首）发行，收录《咏歌与凯旋》。", region: "fontaine" },
  "4.2": { event: "《轻涟》EP 发行", desc: "EP《轻涟 La vaguelette》（2 首：原曲与伴奏版）收录《轻涟》。", region: "fontaine" },
  "5.0": { event: "纳塔开放", desc: "《炽炎交逐之原》（纳塔场景 OST，78 首）发行，收录《炽烈的还魂诗·众灵颂》。", region: "natlan" },
  "7.0": { event: "至冬 EP 发行", desc: "《悯宥慈怜之垠》（至冬 EP，102 首）发行，收录《银昼寒光》《黑雪鹄的夜梦》《琴弦呀，琴弦》。", region: "snezhnaya" }
};''',
'''const VERSION_EVENTS = {
  "1.6": { event: "版本 OST《珍珠之歌》发行", desc: "《珍珠之歌 The Shimmering Voyage》（68 首）收录《岩壑之崩》。", region: "liyue" },
  "2.4": { event: "海灯节与稻妻主题发行", desc: "《飞彩镌流年》EP（3 首）收录《神女劈观·唤情》；《佚落迁忘之岛》（稻妻场景 OST，60 首）收录《哀息之茧》。", region: "liyue" },
  "3.0": { event: "须弥开放 · 场景 OST", desc: "《智妙明论之林》（须弥场景 OST，100 首）发行，收录《和合大梦的曲调》。", region: "sumeru" },
  "4.0": { event: "枫丹开放", desc: "《白露澈明之泉》（枫丹场景 OST，96 首）发行，收录《咏歌与凯旋》。", region: "fontaine" },
  "4.2": { event: "《轻涟》EP 发行", desc: "EP《轻涟 La vaguelette》（2 首：原曲与伴奏版）收录《轻涟》。", region: "fontaine" },
  "5.0": { event: "纳塔开放", desc: "《炽炎交逐之原》（纳塔场景 OST，78 首）发行，收录《炽烈的还魂诗·众灵颂》。", region: "natlan" },
  "6.5": { event: "6.5 版本PV「捕风的归客」", desc: "版本PV主题曲《捕风的归客》收录于持续更新的版本PV主题 OST《流星的轨迹》（专辑发布标记为 3.0，曲目随版本 PV 陆续追加）。", region: "mondstadt" },
  "7.0": { event: "至冬篇开启", desc: "7.0 版本PV「无神怜爱的雪国」主题曲收录于《流星的轨迹》；至冬篇 EP《悯宥慈怜之垠》（102 首）收录《银昼寒光》《黑雪鹄的夜梦》《琴弦呀，琴弦》。", region: "snezhnaya" },
  "7.1": { event: "7.1 版本PV「往冥府的安魂歌」", desc: "版本PV主题曲《往冥府的安魂歌》收录于《流星的轨迹》。", region: "snezhnaya" }
};''')

# 3) KPI 提示
rep("l: 'B站播放有效 n', tip: 'B站相关视频有实测播放量的曲目数'",
    "l: 'B站播放有效 n', tip: 'B站有对应同曲视频（官方账号优先，其次原曲投稿）的曲目数'")

# 4) 热点卡
rep('<span>B站相关视频播放</span>', '<span>B站对应视频播放</span>')
rep('title="已逐首核实：B站没有标题含该曲名的音乐视频，缺失不按 0 处理"',
    'title="未找到符合口径的B站同曲视频（官方同曲视频优先，其次原曲投稿），缺失不按 0 处理"')

# 5) 排行图 tooltip 与说明
rep('''    el.querySelectorAll('.rk-row').forEach(row => {
      const t = list[+row.dataset.i];
      row.addEventListener('mouseenter', (e) => {
        storyShowTip(e.clientX, e.clientY, {
          title: `《${t.name}》 v${t.version}`,
          items: [
            ['地区', rName(t.region)],
            ['网易云评论', storyIsNumber(t.neteaseCmt) ? fmt(t.neteaseCmt) : '—'],
            ['B站播放', storyIsNumber(t.biliPlay) ? fmt(t.biliPlay) : '—'],
            ['网易云红心', t.fav || '—'],
            ['专辑', storyAlbumShort(t.name) || '—']
          ]
        });
      });''',
'''    el.querySelectorAll('.rk-row').forEach(row => {
      const t = list[+row.dataset.i];
      const bv = (typeof STORY_BILI_VIDEO !== 'undefined') ? STORY_BILI_VIDEO[t.name] : null;
      row.addEventListener('mouseenter', (e) => {
        storyShowTip(e.clientX, e.clientY, {
          title: `《${t.name}》 v${t.version}`,
          items: [
            ['地区', rName(t.region)],
            ['网易云评论', storyIsNumber(t.neteaseCmt) ? fmt(t.neteaseCmt) : '—'],
            ['B站对应视频', storyIsNumber(t.biliPlay) ? fmt(t.biliPlay) : '—'],
            ['B站视频类型', bv ? (bv.type + ' · ' + bv.author) : '—'],
            ['网易云红心', t.fav || '—'],
            ['专辑', storyAlbumShort(t.name) || '—']
          ]
        });
      });''')
rep("`红心为网易云客户端 UI 粗粒度标签（999+/1w+/10w+），仅作辅助信息。`;",
    "`红心为网易云客户端 UI 粗粒度标签（999+/1w+/10w+），仅作辅助信息。B站播放为「对应同曲视频」的播放量：官方账号（原神 / HOYO-MiX）发布的剧情PV、版本PV、OST宣传MV优先，其次该曲原声投稿，不采信翻唱与二创合集。`;")

# 6) 排名错位说明
rep('B站播放来自"曲名 + 原神"的最相关视频，二创、演奏与官方 PV 都会汇入同一条记录；',
    'B站播放取该曲对应的同曲视频（官方账号发布的剧情PV、版本PV或OST宣传MV优先，其次原曲投稿）；')

# 7) 三个坐标
rep("coordCard('B站相关视频播放最高'", "coordCard('B站对应视频播放最高'")

# 8) 时间轴文案
rep('<span class="tl-metric-label" style="font-size:11px;color:var(--text-tertiary);">B站相关视频播放',
    '<span class="tl-metric-label" style="font-size:11px;color:var(--text-tertiary);">B站对应视频播放')
rep('title="来源：bilibili.com「原神 + 曲名」搜索最相关视频播放量（真实）"',
    'title="来源：B站该曲对应视频播放量（官方同曲视频优先，其次原曲投稿）"')
rep('数据来源：网易云音乐单曲评论 · B站相关视频播放（均为实测）',
    '数据来源：网易云音乐单曲评论 · B站对应视频播放（均为实测）')

# 9) 明细表：B站链接指向对应视频并给出悬停说明
rep('''  el.innerHTML = sorted.map((t, i) => {
    const ad = t.albumData;
    const platformLinks = ad ? `
      <td>
        <div style="display:flex;gap:3px;">
          ${ad.neteaseUrl ? `<a href="${ad.neteaseUrl}" target="_blank" rel="noopener" style="color:#FE2C55;font-size:11px;text-decoration:none;" title="网易云"><img src="assets/img/items/UI_ItemIcon_112001.png" style="width:11px;height:11px;vertical-align:-1px;" onerror="this.style.display='none'"/></a>` : ''}
          ${ad.bilibiliUrl ? `<a href="${ad.bilibiliUrl}" target="_blank" rel="noopener" style="color:#FB7299;font-size:11px;text-decoration:none;" title="B站"><img src="assets/img/deco/UI_NameCardIcon_0.png" style="width:11px;height:11px;vertical-align:-1px;" onerror="this.style.display='none'"/></a>` : ''}
        </div>
      </td>` : '<td>—</td>';''',
'''  el.innerHTML = sorted.map((t, i) => {
    const ad = t.albumData;
    const bv = (typeof STORY_BILI_VIDEO !== 'undefined') ? STORY_BILI_VIDEO[t.name] : null;
    const escA = v => String(v || '').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const biliHref = bv ? ('https://www.bilibili.com/video/' + bv.bvid) : (ad ? ad.bilibiliUrl : '');
    const biliTip = bv ? `B站 · ${bv.type}：${bv.title}（UP主 ${bv.author}）` : 'B站';
    const platformLinks = ad ? `
      <td>
        <div style="display:flex;gap:3px;">
          ${ad.neteaseUrl ? `<a href="${ad.neteaseUrl}" target="_blank" rel="noopener" style="color:#FE2C55;font-size:11px;text-decoration:none;" title="网易云"><img src="assets/img/items/UI_ItemIcon_112001.png" style="width:11px;height:11px;vertical-align:-1px;" onerror="this.style.display='none'"/></a>` : ''}
          ${biliHref ? `<a href="${biliHref}" target="_blank" rel="noopener" style="color:#FB7299;font-size:11px;text-decoration:none;" title="${escA(biliTip)}"><img src="assets/img/deco/UI_NameCardIcon_0.png" style="width:11px;height:11px;vertical-align:-1px;" onerror="this.style.display='none'"/></a>` : ''}
        </div>
      </td>` : '<td>—</td>';''')

rep('''      <td>${storyIsNumber(t.biliPlay) ? fmt(t.biliPlay) : '<span style="color:var(--text-quaternary);" title="已逐首核实：B站没有标题含该曲名的音乐视频">—</span>'}</td>''',
'''      <td title="${escA(bv ? bv.type + '：' + bv.title + '（' + bv.author + '）' : '未找到符合口径的B站同曲视频')}">${storyIsNumber(t.biliPlay) ? fmt(t.biliPlay) : '<span style="color:var(--text-quaternary);">—</span>'}</td>''')

out = s.replace('\n', '\r\n') if crlf else s
open(p, 'w', encoding='utf-8', newline='').write(out)
print('story.js patched, CRLF=', crlf)

# ---------------- story.html ----------------
p = ROOT + r'\story.html'
s = open(p, encoding='utf-8', newline='').read()
crlf = '\r\n' in s
s = s.replace('\r\n', '\n')


def reph(old, new):
    global s
    assert s.count(old) == 1, 'html pattern count=%d for: %s' % (s.count(old), old[:60])
    s = s.replace(old, new)


reph('7 个版本的中位数相差约 500 倍，线性柱状图会把多数版本压成一条贴地的细线',
     '9 个版本的中位数从 43 条到 2.29 万条、相差约 530 倍，线性柱状图会把多数版本压成一条贴地的细线')
reph('卡片同时展示网易云红心标签与 B站播放（缺失则明确标注）。',
     '卡片同时展示网易云红心标签与 B站对应视频播放（官方账号同曲视频优先；缺失则明确标注）。')
reph('沿版本顺序排列各版本代表剧情曲的<strong>当前评论快照</strong>与 B站相关视频播放；',
     '沿版本顺序排列各版本代表剧情曲的<strong>当前评论快照</strong>与 B站对应视频播放；')
reph('缺失项一律留空，不借用攻略、任务或合集视频的播放量。',
     'B站播放取该曲对应的同曲视频（官方账号发布的剧情PV、版本PV、OST宣传MV优先，其次原曲投稿），不借用翻唱、二创合集或同名版本PV误配的播放量。')
reph('评论从 43 条到 4.3 万、播放从 798 到 372 万，都是长尾分布',
     '评论从 43 条到 4.3 万、B站对应视频播放从 2,340 到 3,825 万，都是长尾分布')
reph('同一批曲目，在“网易云评论”和“B站相关视频播放”里的名次并不一致。',
     '同一批曲目，在“网易云评论”和“B站对应视频播放”里的名次并不一致。')
reph('''        <tbody id="storyTable"></tbody>
      </table>
    </div>
  </div>''',
'''        <tbody id="storyTable"></tbody>
      </table>
    </div>
    <div class="ds-note" style="margin-top:10px;">B站播放取该曲对应的同曲视频：官方账号（原神 / HOYO-MiX）发布的剧情PV、版本PV、OST宣传MV优先，官方没有同曲视频时取该曲原声投稿 / 试听 / 现场演奏；不采信翻唱、二创合集与攻略视频。网易云曲名与B站视频名可能不同（如《神女劈观·唤情》↔ 官方剧情PV「神女劈观」、《轻涟》↔ 官方剧情PV「轻涟」），逐条对应关系与 bvid 见 tools/_story_bili_curated.json，点击每行 B站图标可直接打开对应视频。</div>
  </div>''')
reph('<span class="ds-value">网易云评论 · B站视频播放（逐条标题校验 + 音乐内容裁定）</span>',
     '<span class="ds-value">网易云评论 · B站对应视频播放（官方同曲视频优先，逐首核对 bvid）</span>')
reph('B站播放 11-11）；2026-12-14 校正曲名（仅保留官方专辑曲目）并重写版本说明与注脚</span>',
     'B站播放 11-11）；2026-12-14 校正曲名（仅保留官方专辑曲目）并重写版本说明与注脚；2026-12-15 复核 13 首剧情曲的版本归属与 B站对应视频（官方同曲视频优先）</span>')
reph('<link rel="stylesheet" href="css/unify.css?v=20261214a">', '<link rel="stylesheet" href="css/unify.css?v=20261215a">')
reph('<script src="js/data.js?v=20261214"></script>', '<script src="js/data.js?v=20261215a"></script>')
reph('<script src="js/story.js?v=20261214c"></script>', '<script src="js/story.js?v=20261215a"></script>')
reph('<script src="js/page-shell.js?v=20261214a"></script>', '<script src="js/page-shell.js?v=20261215a"></script>')
out = s.replace('\n', '\r\n') if crlf else s
open(p, 'w', encoding='utf-8', newline='').write(out)
print('story.html patched, CRLF=', crlf)
