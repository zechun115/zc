// ==================== 剧情场景页 ====================
// 缺失指标始终保留为 null；真实 0 是有效观测，不与缺失混同。
const storyIsNumber = v => typeof v === 'number' && Number.isFinite(v);
const storyMedian = values => {
  const valid = (values || []).filter(storyIsNumber);
  return valid.length && typeof statMedian === 'function' ? statMedian(valid) : null;
};
const storyFmtK = value => {
  if (!storyIsNumber(value)) return '—';
  // 单位为「千条」：真实非零但不足 1k 的值若按一位小数取整会显示成「0k」，
  // 与真实 0 值混淆（例如 15 条会显示 0k）。此处直接给出条数，精确不估算。
  if (value > 0 && value < 1) return `${Math.round(value * 1000)} 条`;
  if (value === 0) return '0 条';
  const fixed = value.toFixed(1);
  return `${fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed}k`;
};
const storyFmtWan = value => storyIsNumber(value) ? `${value.toFixed(1)}万` : '—';

// 剧情页独立提示层，避免依赖其他页面脚本。
let storyTipEl = null;
function storyShowTip(x, y, html) {
  if (!storyTipEl) {
    storyTipEl = document.createElement('div');
    storyTipEl.style.cssText = 'position:fixed;z-index:9999;max-width:280px;padding:12px 14px;background:var(--surface-elevated,#1a1712);border:1px solid var(--border-gold,#c9a22788);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.35);font-size:12px;line-height:1.6;color:var(--text-primary,#f5f0e6);pointer-events:none;';
    document.body.appendChild(storyTipEl);
  }
  storyTipEl.innerHTML = `<div style="font-weight:700;color:var(--gold-light,#e6c86e);margin-bottom:6px;">${html.title || ''}</div>` +
    (html.items || []).map(([k, v]) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span style="color:var(--text-tertiary,#a79f92);">${k}</span><span>${v}</span></div>`).join('');
  storyTipEl.style.display = 'block';
  const tw = storyTipEl.offsetWidth || 260, th = storyTipEl.offsetHeight || 100;
  storyTipEl.style.left = Math.min(window.innerWidth - tw - 10, x + 12) + 'px';
  storyTipEl.style.top = Math.min(window.innerHeight - th - 10, y + 12) + 'px';
}
function storyHideTip() {
  if (storyTipEl) storyTipEl.style.display = 'none';
}

// 与 getRealByName 使用同一套专辑曲名匹配规则，结果在 ST 初始化时复用。
function findStoryAlbumData(name) {
  if (typeof ALBUMS === 'undefined' || typeof getTrackFullData !== 'function') return null;
  const n = (name || '').trim();
  for (const album of ALBUMS) {
    const track = album.tracks.find(x => x.name === n || (x.name.split(' ')[0] || '') === n);
    if (track && track.ncmId && typeof TRACK_REAL !== 'undefined' && TRACK_REAL[track.ncmId]) {
      return getTrackFullData(album, track);
    }
  }
  return null;
}

// netease/cmt 为网易云评论数（千），biliK 为 B站对应视频播放量（千）；原始计数同时保留。
const ST = ((typeof STORY_TRACKS !== 'undefined' ? STORY_TRACKS : null) || []).map(t => {
  const r = (typeof getRealByName === 'function') ? getRealByName(t.name) : null;
  const neteaseCmt = r && storyIsNumber(r.neteaseCmt) ? r.neteaseCmt : null;
  const biliPlay = r && storyIsNumber(r.biliPlay) ? r.biliPlay : null;
  const fav = r && typeof r.neteaseFav === 'string' ? r.neteaseFav : null;
  const albumData = findStoryAlbumData(t.name);
  const heatScore = typeof getTrackHeatScore === 'function'
    ? getTrackHeatScore({ neteaseCmt, biliPlay, neteaseFav: fav })
    : 0;
  if (albumData) albumData.heatScore = heatScore;
  return {
    ...t,
    neteaseCmt,
    biliPlay,
    netease: storyIsNumber(neteaseCmt) ? neteaseCmt / 1000 : null,
    biliK: storyIsNumber(biliPlay) ? biliPlay / 1000 : null,
    cmt: storyIsNumber(neteaseCmt) ? neteaseCmt / 1000 : null,
    fav,
    albumData,
    heatScore
  };
});

// 版本节点说明：event 为版本主题（与 STORY_TRACKS 中的曲目对应），
// desc 只陈述本项目数据里能核实的曲目名与该版本专辑，不写数据外的剧情细节。
const VERSION_EVENTS = {
  "1.6": { event: "版本 OST《珍珠之歌》发行", desc: "《珍珠之歌 The Shimmering Voyage》（68 首）收录《岩壑之崩》。", region: "liyue" },
  "2.4": { event: "海灯节与稻妻主题发行", desc: "《飞彩镌流年》EP（3 首）收录《神女劈观·唤情》；《佚落迁忘之岛》（稻妻场景 OST，60 首）收录《哀息之茧》。", region: "liyue" },
  "3.0": { event: "须弥开放 · 场景 OST", desc: "《智妙明论之林》（须弥场景 OST，100 首）发行，收录《和合大梦的曲调》。", region: "sumeru" },
  "4.0": { event: "枫丹开放", desc: "《白露澈明之泉》（枫丹场景 OST，96 首）发行，收录《咏歌与凯旋》。", region: "fontaine" },
  "4.2": { event: "《轻涟》EP 发行", desc: "EP《轻涟 La vaguelette》（2 首：原曲与伴奏版）收录《轻涟》。", region: "fontaine" },
  "5.0": { event: "纳塔开放", desc: "《炽炎交逐之原》（纳塔场景 OST，78 首）发行，收录《炽烈的还魂诗·众灵颂》。", region: "natlan" },
  "6.5": { event: "6.5 版本PV「捕风的归客」", desc: "版本PV主题曲《捕风的归客》收录于持续更新的版本PV主题 OST《流星的轨迹》（专辑发布标记为 3.0，曲目随版本 PV 陆续追加）。", region: "mondstadt" },
  "7.0": { event: "至冬篇开启", desc: "7.0 版本PV「无神怜爱的雪国」主题曲收录于《流星的轨迹》；至冬篇 EP《悯宥慈怜之垠》（102 首）收录《银昼寒光》《黑雪鹄的夜梦》《琴弦呀，琴弦》。", region: "snezhnaya" },
  "7.1": { event: "7.1 版本PV「往冥府的安魂歌」", desc: "版本PV主题曲《往冥府的安魂歌》收录于《流星的轨迹》。", region: "snezhnaya" }
};

// ==================== 剧情音乐·人文注脚 ====================
// 每首剧情曲的剧情背景与情感意境，均基于官方公开剧情设定 / 官方宣传口径整理，
// 属「背景解读」而非本页统计结论；与上方数据指标（评论/播放）完全分离，不参与任何计算。
// 来源：原神官方剧情、版本前瞻、米哈游/官方百科与官方专访公开表述。
const STORY_LORE = {
  "神女劈观·唤情": {
    role: "《飞彩镌流年》EP · 2.4",
    theme: "京剧唱段 · 人声/器乐双版",
    story: "收录于《飞彩镌流年》游戏原声 EP（3 首），同时存在「无人声纯器乐版」；2.4 版本的官方剧情 PV《神女劈观》即此曲。",
    feeling: "戏腔起落之间，传统戏曲的板眼与游戏叙事接上了同一口气。"
  },
  "轻涟": {
    role: "《轻涟 La vaguelette》EP · 4.2",
    theme: "法语人声 · EP 双版",
    story: "收录于同名 EP（2 首：原曲与伴奏版），是 4.2 版本枫丹篇章的人声曲目，官方同步释出演唱版本。",
    feeling: "像谢幕时的一束水光，把神性与人间的距离唱成一线。"
  },
  "岩壑之崩": {
    role: "《珍珠之歌》· 1.6",
    theme: "官方原声",
    story: "收录于版本 OST《珍珠之歌 The Shimmering Voyage》（1.6，68 首）。",
    feeling: "低音一层层压下来，像山体在远处缓慢翻身。"
  },
  "哀息之茧": {
    role: "《佚落迁忘之岛》· 2.4",
    theme: "官方原声",
    story: "收录于稻妻场景 OST《佚落迁忘之岛 Islands of the Lost and Forgotten》（2.4，60 首）。",
    feeling: "薄薄一层弦乐裹着呼吸，安静得近乎克制。"
  },
  "和合大梦的曲调": {
    role: "《智妙明论之林》· 3.0",
    theme: "官方原声",
    story: "收录于须弥场景 OST《智妙明论之林 Forest of Jnana and Vidya》（3.0，100 首）。",
    feeling: "旋律像在林间被反复哼起，转个弯又回到原点。"
  },
  "咏歌与凯旋": {
    role: "《白露澈明之泉》· 4.0",
    theme: "官方原声",
    story: "收录于枫丹场景 OST《白露澈明之泉 Fountain of Belleau》（4.0，96 首）。",
    feeling: "前半段收着力，后半段才把整支乐队放出来。"
  },
  "炽烈的还魂诗·众灵颂": {
    role: "《炽炎交逐之原》· 5.0",
    theme: "官方原声 · 同题三版之一",
    story: "收录于纳塔场景 OST《炽炎交逐之原 Land of Tleyaoyotl》（5.0，78 首）；同一张专辑另有《炽烈的还魂诗·再现》与《炽烈的还魂诗·节录》。",
    feeling: "人声一层层叠上去，像火苗被风推着往上走。"
  },
  "捕风的归客": {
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
  },
  "银昼寒光": {
    role: "《悯宥慈怜之垠》· 7.0",
    theme: "官方原声",
    story: "收录于至冬 EP《悯宥慈怜之垠 Where Mercy Endures》（7.0，102 首）。",
    feeling: "清亮的高音划过，像雪面反光刺了一下眼睛。"
  },
  "黑雪鹄的夜梦": {
    role: "《悯宥慈怜之垠》· 7.0",
    theme: "官方原声",
    story: "收录于至冬 EP《悯宥慈怜之垠 Where Mercy Endures》（7.0，102 首）。",
    feeling: "夜色铺得很厚，旋律像远处一盏不肯灭的灯。"
  },
  "琴弦呀，琴弦": {
    role: "《悯宥慈怜之垠》· 7.0",
    theme: "官方原声",
    story: "收录于至冬 EP《悯宥慈怜之垠 Where Mercy Endures》（7.0，102 首）。",
    feeling: "拨弦一句一句地问，伴奏慢慢把答案补上。"
  }
};

// ==================== 版本时间轴数据（真实指标驱动） ====================
// 各版本上线时间与主题事件（官方公开版本节点），用于时间轴排序与事件标注
// 曲目、网易云评论、B站播放等指标全部在渲染时从 ST（真实采集数据）中读取，不预设任何模拟值
// 日期取该版本剧情曲所属官方专辑的发行月份（来源：ALBUMS.releaseDate）
const VERSION_DATES = {
  '1.6':'2021-07','2.4':'2022-01','3.0':'2022-10','4.0':'2023-10','4.2':'2023-11',
  '5.0':'2024-10','6.5':'2026-03','7.0':'2026-09','7.1':'2026-10'
};

(function () {
  renderStoryKpis();
  renderStoryConclusions();
  renderVersionTrend();
  renderVersionHotspots();
  renderVersionTimeline();
  renderStoryBars();
  renderRankShift();
  renderVersionRegionMatrix();
  renderStoryVsChar();
  renderStoryLore();
  renderDossier();
  renderStoryNav();
  renderStoryTable();
})();

// ====== 顶部 KPI：先给出样本规模，再谈结论 ======
function renderStoryKpis() {
  const el = document.getElementById('storyKpis');
  if (!el) return;
  const defined = ST.length;
  const cmtValid = ST.filter(t => storyIsNumber(t.neteaseCmt));
  const playValid = ST.filter(t => storyIsNumber(t.biliPlay));
  const favValid = ST.filter(t => t.fav);
  const cmtSum = cmtValid.reduce((s, t) => s + t.neteaseCmt, 0);
  const playSum = playValid.reduce((s, t) => s + t.biliPlay, 0);
  const versions = new Set(ST.map(t => t.version)).size;
  const medCmt = storyMedian(cmtValid.map(t => t.neteaseCmt));

  const cards = [
    { icon: 'assets/img/deco/UI_ItemIcon_210.png', v: defined, l: '剧情曲定义数', tip: 'STORY_TRACKS 中定义的剧情曲总数' },
    { icon: 'assets/img/items/UI_ItemIcon_112001.png', v: cmtValid.length, l: '评论有效 n', tip: `网易云评论有实测值的曲目数${defined > cmtValid.length ? `（缺失 ${defined - cmtValid.length} 首不按 0 计）` : ''}` },
    { icon: 'assets/img/deco/UI_NameCardIcon_0.png', v: playValid.length, l: 'B站播放有效 n', tip: 'B站有对应同曲视频（官方账号优先，其次原曲投稿）的曲目数' },
    { icon: 'assets/img/items/UI_ItemIcon_202.png', v: fmt(cmtSum), l: '评论总量', tip: `仅累计 ${cmtValid.length} 首有效样本；总播放 ${playSum ? fmt(playSum) : '—'}` },
    { icon: 'assets/img/items/UI_ItemIcon_201.png', v: versions, l: '覆盖版本数', tip: `红心实测 ${favValid.length} 首（客户端 UI 粗粒度标签）` },
    { icon: 'assets/img/deco/UI_ItemIcon_105.png', v: medCmt === null ? '—' : fmt(Math.round(medCmt)), l: '评论中位数', tip: `全样本 ${cmtValid.length} 首有效评论的中位数，代表典型水平` }
  ];
  el.innerHTML = cards.map(c => `
    <div class="kpi-card" title="${c.tip}">
      <div class="kpi-icon"><img src="${c.icon}" onerror="this.style.display='none'" class="kpi-icon-img" alt=""></div>
      <div class="kpi-content">
        <div class="kpi-value">${c.v}</div>
        <div class="kpi-label">${c.l}</div>
      </div>
    </div>`).join('');
}

// ====== 核心结论：由当前数据动态计算，随数据变化 ======
function renderStoryConclusions() {
  const el = document.getElementById('storyConclusions');
  if (!el) return;
  const cmtValid = ST.filter(t => storyIsNumber(t.neteaseCmt));
  const playValid = ST.filter(t => storyIsNumber(t.biliPlay));
  const items = [];
  const push = (title, body) => items.push(`<li class="an-concl-item"><span class="cc-idx">${items.length + 1}</span><span class="cc-body"><span class="cc-title">${title}</span>${body}</span></li>`);

  if (cmtValid.length) {
    const sum = cmtValid.reduce((s, t) => s + t.neteaseCmt, 0);
    const med = storyMedian(cmtValid.map(t => t.neteaseCmt));
    const top = [...cmtValid].sort((a, b) => b.neteaseCmt - a.neteaseCmt)[0];
    const topShare = sum > 0 ? (top.neteaseCmt / sum * 100) : null;
    const ratio = med ? (top.neteaseCmt / med) : null;
    push('剧情曲评论分布极度右偏，单一曲目主导总量',
      `评论最高的《${top.name}》为 <em>${fmt(top.neteaseCmt)}</em>，是全样本中位数（${med === null ? '—' : fmt(Math.round(med))}）的 <em>${ratio === null ? '—' : Math.round(ratio)} 倍</em>` +
      `${topShare !== null ? `，一首曲子就占全部有效样本评论总量的 <em>${topShare.toFixed(1)}%</em>` : ''}。` +
      `均值会被这一首拉高，因此本页版本聚合与分组比较一律使用<em>中位数</em>，榜单阅读时也应注意头部曲目的支配地位。`);
  }

  const defined = ST.length;
  const noCmt = defined - cmtValid.length;
  const noPlay = defined - playValid.length;
  const both = ST.filter(t => storyIsNumber(t.neteaseCmt) && storyIsNumber(t.biliPlay)).length;
  push(noCmt || noPlay ? '两个平台的覆盖范围不对齐，不能交叉填充' : '两个平台在全部剧情曲上都有实测值，但不可互相换算',
    `${defined} 首剧情曲中，评论有效 <em>${cmtValid.length}</em> 首（缺失 ${noCmt} 首）、B站对应视频播放有效 <em>${playValid.length}</em> 首（缺失 ${noPlay} 首），两项同时有效 <em>${both}</em> 首。` +
    (noCmt || noPlay
      ? `缺失一律显示“—”而不按 0 处理，评论榜与播放榜也各自只在其有效样本内排序；两榜名次不能互相比较或拼合。`
      : `样本完全重叠，但评论衡量的是网易云单曲页的互动，B站播放衡量的是该曲对应视频（官方同曲视频优先）的播放，两者不是同一件事，名次差异只描述注意力落点不同。`));

  const byVersion = {};
  cmtValid.forEach(t => { byVersion[t.version] = (byVersion[t.version] || 0) + 1; });
  const vEntries = Object.entries(byVersion);
  const n1 = vEntries.filter(([, c]) => c === 1).length;
  const maxN = vEntries.reduce((m, [, c]) => Math.max(m, c), 0);
  if (vEntries.length) {
    push('版本聚合的样本很小，跨版本比较只作描述',
      `${vEntries.length} 个有有效评论的版本中，<em>${n1} 个</em>版本仅有 1 首有效样本（最多 n=${maxN}）。` +
      `n=1 时“版本中位数”就是那一首曲子本身，不反映该版本整体；因此本页把图表明确称为<em>单次快照</em>，不做版本热度升降或趋势判断。`);
  }

  if (playValid.length && typeof REGIONS !== 'undefined') {
    // 找单条内容中位数差距最大的地区，作为描述性对照的例子
    let best = null;
    REGIONS.forEach(region => {
      const sVals = ST.filter(t => t.region === region.id && storyIsNumber(t.biliPlay)).map(t => t.biliPlay);
      const cVals = CHARACTERS.filter(c => c.region === region.id && storyIsNumber(c.pv)).map(c => c.pv * 10000);
      if (sVals.length >= 2 && cVals.length >= 3) {
        const sm = statMedian(sVals), cm = statMedian(cVals);
        const hi = Math.max(sm, cm), lo = Math.min(sm, cm);
        if (lo > 0 && (!best || hi / lo > best.ratio)) best = { name: region.name, sm, cm, ratio: hi / lo, hiIsStory: sm > cm };
      }
    });
    push('与角色视频的对照是描述性的，两侧样本来源不同',
      `同一地区内，剧情曲与官方角色视频的单条内容播放中位数分属两个集合（人工选择的剧情曲 vs 官方角色视频），选择机制不同、n 也不同。` +
      (best ? `差距最明显的是${best.name}：${best.hiIsStory ? '剧情曲' : '角色视频'}中位数（${fmt(Math.round(best.hiIsStory ? best.sm : best.cm))}）约为另一侧（${fmt(Math.round(best.hiIsStory ? best.cm : best.sm))}）的 <em>${best.ratio.toFixed(1)} 倍</em>，` : '') +
      `但这只描述当前两组内容的差异，<em>不能</em>推断剧情音乐与角色内容谁传播更强。`);
  }

  el.innerHTML = `<ol class="an-concl-list">${items.join('')}</ol>` +
    `<div class="ds-note" style="margin-top:10px;">以上结论全部由当前数据动态计算（n=${defined}，评论有效 n=${cmtValid.length}）；数据更新后数值与措辞会随之变化，不含任何人工设定的固定数值。</div>`;
}


// ====== 各版本剧情曲评论中位数（对数刻度点阵） ======
// 为什么用点阵 + 对数：9 个版本的中位数从 43 条到 22,892 条，跨度约 530 倍。
// 线性柱状图会把 5 个版本压成贴地的细线，无法比较；点阵只编码"位置"，对数轴让每个量级都看得见，
// 且不产生"柱高 = 面积"的误导。刻度上标注的是真实条数，读数不依赖换算。
function renderVersionTrend() {
  const el = document.getElementById('versionTrend');
  if (!el) return;

  const versions = [...new Set(ST.map(t => t.version))]
    .filter(v => ST.some(t => t.version === v && storyIsNumber(t.neteaseCmt)))
    .sort((a, b) => parseFloat(a) - parseFloat(b));
  const versionStats = versions.map(v => {
    const tracks = ST.filter(t => t.version === v);
    const valid = tracks.filter(t => storyIsNumber(t.neteaseCmt));
    const vals = valid.map(t => t.neteaseCmt);
    const regions = [...new Set(tracks.map(t => t.region))];
    return {
      version: v,
      val: vals.length ? statMedian(vals) / 1000 : 0,
      n: vals.length,
      trackCount: tracks.length,
      zeroCount: vals.filter(x => x === 0).length,
      region: regions[0] || 'other'
    };
  });

  if (!versionStats.length) {
    el.innerHTML = '<div class="ds-note">暂无可核实的剧情曲评论数据。</div>';
    return;
  }

  // 固定十个量级内的窗口：10 条 → 10 万条，刻度落在整数量级上
  const lo = Math.log10(0.01), hi = Math.log10(100);
  const pos = v => Math.max(0, Math.min(100, (Math.log10(Math.max(v, 0.01)) - lo) / (hi - lo) * 100));
  const ticks = [[0.01, '10'], [0.1, '100'], [1, '1 千'], [10, '1 万'], [100, '10 万']];

  const rows = versionStats.map((d, i) => {
    const c = rColor(d.region);
    const p = pos(d.val);
    const tip = `v${d.version}｜评论中位数 ${d.n ? storyFmtK(d.val) : '—'}｜有效 n=${d.n} / 定义 ${d.trackCount}｜真实 0 值 ${d.zeroCount} 首`;
    return `<div class="dt-row" style="--rk-color:${c};--rk-i:${i}">
        <div class="dt-label"><span class="dt-dot-region"></span>v${d.version}<span class="dt-n">n=${d.n}</span></div>
        <div class="dt-lane">
          <div class="dt-lead" style="left:0;width:${p}%"></div>
          <div class="dt-point" style="left:${p}%" data-tip="${tip}" role="img" aria-label="${tip}"></div>
        </div>
        <div class="dt-value${d.n ? '' : ' is-empty'}">${d.n ? Math.round(d.val * 1000).toLocaleString() : '—'}</div>
      </div>`;
  }).join('');

  const axis = ticks.map(([v, label]) =>
    `<span class="dt-tick" style="left:${pos(v)}%">${label}</span>`).join('');

  const usedRegions = [...new Set(versionStats.map(t => t.region))];
  const legend = usedRegions.map(rid =>
    `<span><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${rColor(rid)};margin-right:5px;"></i>${rName(rid)}</span>`
  ).join('');

  el.innerHTML = `<div class="dt-chart">
      <div class="dt-axis">${axis}</div>
      ${rows}
    </div>
    <div class="dv-legend" style="margin-top:12px;">${legend}
      <span style="margin-left:auto;color:var(--text-quaternary);">横轴＝评论中位数（条），对数刻度：等距代表 10 倍量级差，不代表等量差</span>
    </div>
    <div class="ds-note" style="margin-top:10px;">每行一个版本，圆点为该版本"评论有效剧情曲"的评论中位数；右侧数值为实测中位数（条）。版本之间样本量差异很大（n=1 至 n=4），中位数只描述当前这批曲目，不代表版本整体音乐水平，也不表示上线后的时间演化。</div>`;

  el.querySelectorAll('.dt-point').forEach(node => {
    node.addEventListener('mouseenter', (e) => {
      const parts = (node.dataset.tip || '').split('｜');
      storyShowTip(e.clientX, e.clientY, {
        title: parts[0],
        items: parts.slice(1).map(x => x.split(' ')).map(a => [a[0], a.slice(1).join(' ')])
      });
    });
    node.addEventListener('mouseleave', storyHideTip);
  });

  const card = el.closest('.card');
  if (card && !card.querySelector('.export-btn')) {
    const exportData = versionStats.map(t => ({
      版本: t.version,
      评论中位数条: Math.round(t.val * 1000),
      有效评论曲目数: t.n,
      该版本定义曲目数: t.trackCount,
      评论实测0值曲目数: t.zeroCount
    }));
    const btn = document.createElement('button');
    btn.className = 'export-btn';
    btn.textContent = '导出数据';
    btn.setAttribute('aria-label', '导出剧情曲目版本快照数据');
    btn.addEventListener('click', () => window.exportData(exportData, '剧情曲目版本评论快照', 'csv'));
    card.appendChild(btn);
  }
}

// ====== 版本热点曲目（当前评论快照） ======
function renderVersionHotspots() {
  const el = document.getElementById('versionHotspots');
  if (!el) return;

  // 只在评论有效样本内选每版本代表，缺失值不参与“最高”比较。
  const validTracks = ST.filter(t => storyIsNumber(t.neteaseCmt));
  if (!validTracks.length) {
    el.innerHTML = '<div class="ds-note">暂无可核实的剧情曲评论数据，无法比较版本代表曲目。</div>';
    return;
  }
  const versionTop = {};
  validTracks.forEach(t => {
    if (!versionTop[t.version] || t.neteaseCmt > versionTop[t.version].neteaseCmt) {
      versionTop[t.version] = t;
    }
  });

  const sortedVersions = Object.keys(versionTop).sort((a, b) => parseFloat(b) - parseFloat(a));
  const allHeats = validTracks.map(t => t.neteaseCmt);
  const medHeat = storyMedian(allHeats);

  el.innerHTML = sortedVersions.map(v => {
    const t = versionTop[v];
    const evt = VERSION_EVENTS[v] || { event: '版本更新', desc: '' };
    const lore = STORY_LORE[t.name] || null;
    const heatRatio = medHeat ? (t.neteaseCmt / medHeat).toFixed(1) : '—';
    const pct = (typeof statPercentileRank === 'function') ? statPercentileRank(allHeats, t.neteaseCmt) : null;
    const isHot = pct !== null && pct >= 90;
    const color = rColor(t.region);

    // 版本热点卡：左侧「曲目与故事」，右侧「数据面板」，两栏并排，避免整行卡片右半边留白
    return `<div class="vh-card" style="--vh-color:${color};">
      <div class="vh-main">
        <div class="vh-title-row">
          <span class="vh-ver">v${v}</span>
          <strong class="vh-name">${t.name}</strong>
          ${isHot ? '<span class="vh-hot"><img src="assets/img/deco/UI_ItemIcon_105.png" alt="" onerror="this.style.display=\'none\'"/> 评论前 10%</span>' : ''}
        </div>
        <div class="vh-event"><img src="assets/img/deco/UI_ItemIcon_201.png" alt="" onerror="this.style.display=\'none\'"/> ${evt.event}</div>
        <div class="vh-desc">${evt.desc} <span class="vh-note">（背景说明，非本页统计结论）</span></div>
        ${lore ? `
        <div class="vh-lore">
          <div class="vh-lore-head">✦ 剧情注脚 · ${lore.role} · ${lore.theme}</div>
          <div class="vh-lore-story">${lore.story}</div>
          <div class="vh-lore-feeling">「${lore.feeling}」</div>
        </div>` : ''}
        <div class="vh-tags">
          <span class="vh-tag"><img src="${regionElementUrl(t.region)}" alt="" onerror="this.style.display=\'none\'"/> ${rName(t.region)}</span>
          ${t.fav ? `<span class="vh-tag vh-tag-fav" title="网易云红心数（客户端 UI 显示值，2026-11-07 实测）">红心 ${t.fav}</span>` : ''}
        </div>
      </div>
      <div class="vh-panel">
        <div class="vh-panel-label"><img src="assets/img/items/UI_ItemIcon_112001.png" alt="" onerror="this.style.display=\'none\'" title="来源：music.163.com 网易云单曲评论数（真实）"/>网易云评论</div>
        <div class="vh-panel-value">${fmt(t.neteaseCmt)}</div>
        <div class="vh-panel-sub">全样本中位数 ${heatRatio} 倍 · 分位 ${pct === null ? '—' : 'P' + pct.toFixed(0)}</div>
        <div class="vh-panel-row">
          <span>B站对应视频播放</span>
          <b class="vh-bili"${storyIsNumber(t.biliPlay) ? '' : ' title="未找到符合口径的B站同曲视频（官方同曲视频优先，其次原曲投稿），缺失不按 0 处理"'}><img src="assets/img/deco/UI_NameCardIcon_0.png" alt="" onerror="this.style.display=\'none\'"/>${storyIsNumber(t.biliPlay) ? fmt(t.biliPlay) : '—'}</b>
        </div>
        <div class="vh-panel-row">
          <span>网易云评论</span>
          <b class="vh-nc"><img src="assets/img/items/UI_ItemIcon_112001.png" alt="" onerror="this.style.display=\'none\'"/>${fmt(t.neteaseCmt)}</b>
        </div>
      </div>
    </div>`;
  }).join('') + `<div class="ds-note">读法：每个版本仅在该版本“评论数有效”的剧情曲中选取评论最高者；分位基于 ${allHeats.length} 首有效样本。单次快照不能比较版本上线后的长期表现。“剧情注脚”为官方剧情背景解读，与统计数据相互独立。</div>`;
}

// ====== 版本 × 地区 评论快照矩阵 ======
function renderVersionRegionMatrix() {
  const el = document.getElementById('versionRegionMatrix');
  if (!el) return;

  const versions = [...new Set(ST.map(t => t.version))].sort((a, b) => parseFloat(a) - parseFloat(b));
  const regions = [...new Set(ST.map(t => t.region))];

  // 中位数只使用评论有效值（含真实 0）；定义曲目数、有效 n、0 值数分别记录。
  const matrix = {};
  let maxVal = 0;
  let minVal = Infinity;
  versions.forEach(v => {
    matrix[v] = {};
    regions.forEach(r => {
      const tracks = ST.filter(t => t.version === v && t.region === r);
      const vals = tracks.map(t => t.neteaseCmt).filter(storyIsNumber);
      const val = vals.length ? statMedian(vals) / 1000 : null;
      matrix[v][r] = {
        val,
        defined: tracks.length,
        n: vals.length,
        zeroCount: vals.filter(x => x === 0).length
      };
      if (val !== null && val > maxVal) maxVal = val;
      if (val !== null && val > 0 && val < minVal) minVal = val;
    });
  });
  // 数值从 43 条到 4.3 万条、跨度约 1,000 倍：在线性比例下中段曲目会被压成同一档，
  // 这里按对数位置分 5 档，让"极高 / 高 / 中 / 低"在颜色上真正拉开。
  const logMax = maxVal > 0 ? Math.log(maxVal) : 0;
  const logMin = isFinite(minVal) && minVal > 0 && minVal < maxVal ? Math.log(minVal) : logMax - 1;

  let html = `<div class="heatmap-scroll" style="overflow-x:auto;"><div class="story-heatmap" style="display:grid;grid-template-columns:68px repeat(${regions.length},1fr);gap:1px;background:var(--border);border-radius:12px;overflow:hidden;border:1.5px solid var(--border-gold);box-shadow:var(--shadow-sm);min-width:560px;">`;
  html += `<div style="background:var(--surface-elevated);padding:12px 8px;font-size:11.5px;font-weight:600;text-align:center;color:var(--gold-light);white-space:nowrap;">版本\\地区</div>`;
  regions.forEach(r => {
    html += `<div style="background:var(--surface-elevated);padding:12px 8px;font-size:12px;font-weight:600;text-align:center;color:var(--gold-light);border-left:1px solid rgba(201,162,39,0.15);">${rName(r)}</div>`;
  });

  versions.forEach(v => {
    html += `<div style="background:var(--surface-elevated);padding:12px 8px;font-size:12px;font-weight:600;text-align:center;color:var(--gold-light);">v${v}</div>`;
    regions.forEach(r => {
      const cell = matrix[v][r];
      if (cell.defined === 0) {
        html += `<div class="heatmap-cell heat-cell hlvl-0 is-empty" data-v="0" title="v${v} ${rName(r)}：该版本此地区未定义剧情曲"></div>`;
      } else if (cell.val === null) {
        html += `<div class="heatmap-cell heat-cell hlvl-0" data-v="0" title="v${v} ${rName(r)}：定义 ${cell.defined} 首，均无有效评论数">无数据</div>`;
      } else {
        const ratio = maxVal > 0 ? cell.val / maxVal : 0;
        const pos = cell.val > 0 && logMax > logMin ? (Math.log(cell.val) - logMin) / (logMax - logMin) : 0;
        let lvl = pos < 0.22 ? 1 : (pos < 0.45 ? 2 : (pos < 0.66 ? 3 : (pos < 0.85 ? 4 : 5)));
        html += `<div class="heatmap-cell heat-cell hlvl-${lvl}" data-v="${Math.round(ratio * 100)}" title="v${v} ${rName(r)}：评论中位数 ${storyFmtK(cell.val)}；有效 n=${cell.n}/${cell.defined}（真实 0 值 ${cell.zeroCount} 首）">${storyFmtK(cell.val)}</div>`;
      }
    });
  });
  html += '</div></div>';
  html += `<div class="legend legend-bottom" style="margin-top:12px;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
    <span style="font-size:11px;color:var(--text-tertiary);margin-right:6px;">相对评论强度</span>
    <span class="legend-item"><span class="legend-swatch" style="background:rgba(255,255,255,0.02);border:1px solid var(--border);"></span>无数据</span>
    <span class="legend-item"><span class="legend-swatch hlvl-1"></span>低</span>
    <span class="legend-item"><span class="legend-swatch hlvl-2"></span>较低</span>
    <span class="legend-item"><span class="legend-swatch hlvl-3"></span>中</span>
    <span class="legend-item"><span class="legend-swatch hlvl-4"></span>较高</span>
    <span class="legend-item"><span class="legend-swatch hlvl-5"></span>极高</span>
  </div>`;
  el.innerHTML = html;
}

// 曲名 → 官方专辑条目（与 getRealByName 同一套匹配顺序，保证指标与专辑信息指向同一条目）
function storyAlbumOf(name) {
  if (typeof ALBUMS === 'undefined') return null;
  for (const album of ALBUMS) {
    const tracks = album.tracks || [];
    const idx = tracks.findIndex(x => x.name === name || (x.name.split(' ')[0] || '') === name);
    if (idx >= 0) {
      const copies = tracks.filter(x => x.name === name || (x.name.split(' ')[0] || '') === name).length;
      return { album, idx, count: tracks.length, copies };
    }
  }
  return null;
}
function storyAlbumShort(name) {
  const hit = storyAlbumOf(name);
  if (!hit) return '';
  let n = hit.album.name.replace(/^原神-/, '');
  // 官方专辑名形如「珍珠之歌 The Shimmering Voyage」，表格里只保留中文主语，避免截断英文
  const m = n.match(/^(.*?)\s+[A-Za-z「]/);
  if (m) n = m[1].trim();
  return n.replace(/游戏原声EP专辑$/, ' EP').trim();
}

function renderStoryBars() {
  const el = document.getElementById('storyBars');
  if (!el) return;

  const rows = ST.filter(t => storyIsNumber(t.neteaseCmt) || storyIsNumber(t.biliPlay));
  if (!rows.length) {
    el.innerHTML = '<div class="ds-note">暂无可核实的剧情曲数据。</div>';
    return;
  }

  const METRICS = {
    cmt: { name: '网易云评论', get: t => t.neteaseCmt },
    bili: { name: 'B站播放', get: t => t.biliPlay }
  };
  let metric = 'cmt';
  let scale = 'sqrt';

  el.innerHTML = `
    <div class="rk-toolbar">
      <div class="rk-tabs" role="group" aria-label="选择指标">
        <button type="button" class="rk-tab active" data-metric="cmt">网易云评论</button>
        <button type="button" class="rk-tab" data-metric="bili">B站播放</button>
      </div>
      <div class="rk-tabs" role="group" aria-label="选择柱长刻度">
        <button type="button" class="rk-tab active" data-scale="sqrt">平方根</button>
        <button type="button" class="rk-tab" data-scale="linear">等比</button>
      </div>
      <span class="rk-hint" id="rkHint"></span>
    </div>
    <div class="rk-chart" id="rkList"></div>
    <div class="rk-axis">
      <span></span><span></span>
      <div class="rk-axis-ticks" id="rkAxisTicks"></div>
      <span></span>
    </div>
    <div class="ds-note" style="margin-top:8px;" id="rkNote"></div>`;

  function draw() {
    const get = METRICS[metric].get;
    const list = rows.filter(t => storyIsNumber(get(t))).sort((a, b) => get(b) - get(a));
    const max = Math.max(...list.map(get), 1);

    document.getElementById('rkHint').textContent = scale === 'sqrt'
      ? `最高 ${fmt(max)} · 柱长为平方根压缩，用来看清量级差异`
      : `最高 ${fmt(max)} · 柱长与数值严格成正比`;

    const tickRatios = scale === 'sqrt' ? [0, 1] : [0, 0.25, 0.5, 0.75, 1];
    document.getElementById('rkAxisTicks').innerHTML = tickRatios.map(r => {
      const v = scale === 'sqrt' ? max * r * r : max * r;
      if (r === 1) return `<span style="color:var(--text-tertiary);">最高 ${fmt(Math.round(v))}</span>`;
      return `<span>${r === 0 ? '0' : fmt(Math.round(v))}</span>`;
    }).join('');

    document.getElementById('rkList').innerHTML = list.map((t, i) => {
      const v = get(t);
      const p = scale === 'sqrt' ? Math.sqrt(v / max) * 100 : v / max * 100;
      const color = rColor(t.region);
      const secondary = metric === 'cmt'
        ? `B站 ${storyIsNumber(t.biliPlay) ? fmt(t.biliPlay) : '—'}`
        : `评论 ${storyIsNumber(t.neteaseCmt) ? fmt(t.neteaseCmt) : '—'}`;
      const rankCls = i < 3 ? ` is-top is-${i + 1}` : '';
      return `<div class="rk-row" data-i="${i}" style="--rk-color:${color};--rk-i:${i}">
          <div class="rk-rank${rankCls}">${i + 1}</div>
          <div class="rk-main">
            <div class="rk-name">${t.name}<span class="rk-tag">${rName(t.region)}</span></div>
            <div class="rk-sub">v${t.version}${storyAlbumShort(t.name) ? ' · 《' + storyAlbumShort(t.name) + '》' : ''}</div>
          </div>
          <div class="rk-track"><div class="rk-bar" style="width:${p.toFixed(2)}%"></div></div>
          <div class="rk-val">${fmt(v)}<small>${secondary}${t.fav ? ' · 红心 ' + t.fav : ''}</small></div>
        </div>`;
    }).join('');

    const missing = rows.length - list.length;
    document.getElementById('rkNote').innerHTML =
      `有效样本 n=${list.length}${missing ? `；另有 ${missing} 首缺该项实测值，不参与排序、不按 0 计入` : ''}。` +
      `柱上数值为实测原始值；${scale === 'sqrt' ? '柱长经平方根压缩，不能按长度比例直接读倍数，倍数以数值为准。' : '柱长与数值成正比，可直接目测倍数，但极小值会被压得几乎不可见。'}` +
      `红心为网易云客户端 UI 粗粒度标签（999+/1w+/10w+），仅作辅助信息。B站播放为「对应同曲视频」的播放量：官方账号（原神 / HOYO-MiX）发布的剧情PV、版本PV、OST宣传MV优先，其次该曲原声投稿，不采信翻唱与二创合集。`;

    el.querySelectorAll('.rk-row').forEach(row => {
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
      });
      row.addEventListener('mouseleave', storyHideTip);
    });
  }

  el.querySelector('.rk-toolbar').addEventListener('click', (e) => {
    const btn = e.target.closest('.rk-tab');
    if (!btn) return;
    if (btn.dataset.metric) {
      metric = btn.dataset.metric;
      el.querySelectorAll('[data-metric]').forEach(b => b.classList.toggle('active', b === btn));
    } else if (btn.dataset.scale) {
      scale = btn.dataset.scale;
      el.querySelectorAll('[data-scale]').forEach(b => b.classList.toggle('active', b === btn));
    }
    draw();
  });

  draw();
}

// ====== 两个平台的排名错位：同一批曲目，在评论区与视频区的位置并不一致 ======
function renderRankShift() {
  const el = document.getElementById('rankShift');
  if (!el) return;

  const rows = ST.filter(t => storyIsNumber(t.neteaseCmt) && storyIsNumber(t.biliPlay));
  if (rows.length < 3) {
    el.innerHTML = '<div class="ds-note">两个平台都有实测值的曲目不足 3 首，无法比较排名。</div>';
    return;
  }

  const byCmt = [...rows].sort((a, b) => b.neteaseCmt - a.neteaseCmt);
  const byBili = [...rows].sort((a, b) => b.biliPlay - a.biliPlay);
  const rankCmt = new Map(byCmt.map((t, i) => [t.name, i + 1]));
  const rankBili = new Map(byBili.map((t, i) => [t.name, i + 1]));

  const data = rows.map(t => ({
    t,
    rc: rankCmt.get(t.name),
    rb: rankBili.get(t.name),
    d: rankCmt.get(t.name) - rankBili.get(t.name)
  })).sort((a, b) => b.d - a.d);

  const maxAbs = Math.max(...data.map(x => Math.abs(x.d)), 1);
  const samePlace = data.filter(x => x.d === 0).length;

  el.innerHTML = `
    <div class="dv-head">
      <span>曲目 · 两个平台的排名</span>
      <span class="dv-h-center">← B站更靠前　　｜　　网易云更靠前 →</span>
      <span class="dv-h-right">名次差</span>
    </div>
    ${data.map(x => {
      const w = Math.max(Math.abs(x.d) / maxAbs * 50, x.d === 0 ? 0 : 1.2);
      const cls = x.d > 0 ? 'up' : (x.d < 0 ? 'down' : '');
      const bar = x.d === 0
        ? '<div class="dv-bar" style="left:50%;width:3px;transform:translate(-50%,-50%);background:rgba(227,190,107,0.5);"></div>'
        : `<div class="dv-bar ${cls}" style="width:${w.toFixed(2)}%"></div>`;
      return `<div class="dv-row">
          <div class="dv-name">${x.t.name}<span class="dv-ranks">评论 #${x.rc} · 播放 #${x.rb}</span></div>
          <div class="dv-lane"><div class="dv-zero"></div>${bar}</div>
          <div class="dv-delta ${cls}">${x.d > 0 ? '+' : ''}${x.d === 0 ? '持平' : x.d}</div>
        </div>`;
    }).join('')}
    <div class="dv-legend">
      <span><i style="background:#E2556E;"></i>B站排名更靠前</span>
      <span><i style="background:#4AD9D9;"></i>网易云排名更靠前</span>
      <span style="margin-left:auto;color:var(--text-quaternary);">共 ${rows.length} 首两平台都有实测值的曲目，其中 ${samePlace} 首名次相同 · 最长条 = 名次差 ${maxAbs}</span>
    </div>
    <div class="ds-note" style="margin-top:10px;">名次由本页这 ${rows.length} 首曲目内部排定，不是全站榜单。B站播放取该曲对应的同曲视频（官方账号发布的剧情PV、版本PV或OST宣传MV优先，其次原曲投稿）；网易云评论则更贴近单曲页的互动。两边衡量的不是同一件事，名次差只能说明"两个平台的注意力落点不同"，不能据此判断哪首更受欢迎，也不构成因果。</div>`;

  el.querySelectorAll('.dv-row').forEach((row, i) => {
    const x = data[i];
    row.addEventListener('mouseenter', (e) => {
      storyShowTip(e.clientX, e.clientY, {
        title: `《${x.t.name}》`,
        items: [
          ['网易云评论', fmt(x.t.neteaseCmt)],
          ['B站播放', fmt(x.t.biliPlay)],
          ['评论排名', `#${x.rc} / ${rows.length}`],
          ['播放排名', `#${x.rb} / ${rows.length}`],
          ['名次差', x.d === 0 ? '持平' : (x.d > 0 ? '+' + x.d : String(x.d))]
        ]
      });
    });
    row.addEventListener('mouseleave', storyHideTip);
  });
}

// ====== 曲目档案：曲目 ↔ 官方专辑的坐标（可逐条核对） ======
function renderDossier() {
  const el = document.getElementById('dossier');
  if (!el) return;

  const TYPE = { ep: 'EP', scene: '场景 OST', character: '角色 OST', version: '版本合集' };
  const items = ST.map(t => ({ t, hit: storyAlbumOf(t.name) })).filter(x => x.hit);
  if (!items.length) {
    el.innerHTML = '<div class="ds-note">暂无专辑档案数据。</div>';
    return;
  }

  const sorted = [...items].sort((a, b) =>
    (a.hit.album.releaseDate || '').localeCompare(b.hit.album.releaseDate || ''));

  const cards = sorted.map(x => {
    const { album, idx, count, copies } = x.hit;
    const albumName = album.name.replace(/^原神-/, '');
    const pct = Math.round((idx + 1) / count * 100);
    const typeName = TYPE[album.type] || album.type || '专辑';
    // 《流星的轨迹》是持续更新的版本PV主题OST：专辑首发标记 3.0，但单曲按各自版本PV标注
    const rolling = album.type === 'version' && album.region === null && String(album.version) !== String(x.t.version);
    const verChips = rolling
      ? `<span class="dd-chip">v${x.t.version} 版本PV</span><span class="dd-chip">专辑首发 v${album.version}</span>`
      : `<span class="dd-chip">v${album.version || x.t.version}</span>`;
    const dateChip = rolling
      ? `${album.releaseDate || '—'} 专辑首版`
      : `${album.releaseDate || '—'} 发行`;
    return `<div class="dd-card" style="--rk-color:${rColor(x.t.region)}">
        <div class="dd-name">《${x.t.name}》</div>
        <div class="dd-album">${albumName}</div>
        <div class="dd-meta">
          <span class="dd-chip is-type">${typeName}</span>
          ${verChips}
          <span class="dd-chip">${dateChip}</span>
          <span class="dd-chip">曲序 ${idx + 1} / ${count}</span>
        </div>
        <div class="dd-progress"><span style="width:${pct}%"></span></div>
        <div class="dd-foot">${copies > 1 ? '同专辑另含伴奏版（同名条目）· ' : ''}全辑 ${count} 首 · ${rName(x.t.region)}</div>
      </div>`;
  }).join('');

  const firstDate = sorted[0].hit.album.releaseDate || '';
  const lastDate = sorted[sorted.length - 1].hit.album.releaseDate || '';

  el.innerHTML = `<div class="dossier">${cards}</div>
    <div class="ds-note" style="margin-top:12px;">曲目与专辑的对应关系直接取自官方专辑曲目表（先按同名、再按中文曲名前缀匹配，与页面指标同一套规则），曲序为该曲在专辑中的位置，进度条表示"曲目在专辑中的相对位置"而不是热度。${firstDate && lastDate ? `这 ${sorted.length} 首曲目分布在 ${firstDate} 至 ${lastDate} 发行的专辑里。` : ''}其中《流星的轨迹》是持续更新的版本PV主题OST（专辑 2022-09-19 首版、标记 v3.0），《捕风的归客》《无神怜爱的雪国》《往冥府的安魂歌》随 6.5 / 7.0 / 7.1 版本PV追加，故版本与发行时间按各自版本PV标注。</div>`;
}

function renderStoryVsChar() {
  const el = document.getElementById('storyVsChar');
  if (!el) return;
  // 两侧分别计算“每首曲目”和“每名角色”的中位数，不把不同样本量的总量直接比较。
  const rows = REGIONS.map(region => {
    const storyVals = ST.filter(t => t.region === region.id && storyIsNumber(t.biliPlay)).map(t => t.biliPlay);
    const charVals = CHARACTERS.filter(c => c.region === region.id && storyIsNumber(c.pv)).map(c => c.pv * 10000);
    return {
      name: region.name,
      storyMedian: storyVals.length ? statMedian(storyVals) : null,
      storyN: storyVals.length,
      charMedian: charVals.length ? statMedian(charVals) : null,
      charN: charVals.length
    };
  }).filter(r => r.storyMedian !== null || r.charMedian !== null);
  if (!rows.length) {
    el.innerHTML = '<div class="ds-note">暂无可比较的 B站播放数据。</div>';
    return;
  }
  const vmax = Math.max(...rows.flatMap(r => [r.storyMedian || 0, r.charMedian || 0]), 1);
  el.innerHTML = rows.map(r => `
    <div style="padding:10px 0;border-bottom:1px solid var(--border);">
      <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:600;margin-bottom:6px;"><span>${r.name}</span><span style="color:var(--text-quaternary);">各集合中位数</span></div>
      <div style="display:flex;align-items:center;gap:8px;font-size:11px;margin-bottom:4px;">
        <span style="width:78px;color:var(--chart-1);">剧情曲 n=${r.storyN}</span>
        <div style="flex:1;height:12px;background:var(--surface);border-radius:4px;overflow:hidden;"><div style="width:${r.storyMedian === null ? 0 : r.storyMedian / vmax * 100}%;height:100%;" class="svc-bar svc-story"></div></div>
        <span style="width:80px;text-align:right;color:var(--text-secondary);">${r.storyMedian === null ? '—' : fmt(Math.round(r.storyMedian))}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;font-size:11px;">
        <span style="width:78px;color:var(--chart-3);">角色视频 n=${r.charN}</span>
        <div style="flex:1;height:12px;background:var(--surface);border-radius:4px;overflow:hidden;"><div style="width:${r.charMedian === null ? 0 : r.charMedian / vmax * 100}%;height:100;" class="svc-bar svc-char"></div></div>
        <span style="width:80px;text-align:right;color:var(--text-secondary);">${r.charMedian === null ? '—' : fmt(Math.round(r.charMedian))}</span>
      </div>
    </div>
  `).join('') + `<div class="ds-note" style="margin-top:10px;">比较单位均为“单条内容的中位数播放量”，不是地区总量。两侧样本来自不同视频集合（人工选择的剧情曲 vs 官方角色视频），样本规模与选择机制不同，只能描述当前两组内容的差异，不能据此判断剧情音乐与角色内容谁传播更强。</div>`;
}

// ====== 剧情音乐·人文注脚（背景解读，独立于统计数据） ======
function renderStoryLore() {
  const el = document.getElementById('storyLore');
  if (!el) return;
  // 按曲目所在版本排序，同版本内保持原清单顺序
  const loreByName = ST.filter(t => STORY_LORE[t.name]).map(t => ({ ...t, lore: STORY_LORE[t.name] }));
  const sorted = [...loreByName].sort((a, b) => parseFloat(a.version) - parseFloat(b.version));
  if (!sorted.length) {
    el.innerHTML = '<div class="ds-note">暂无人文注脚数据。</div>';
    return;
  }

  // 「数据与故事的三个坐标」：三项均由当前数据实时计算，引文取自下方人文注脚（背景解读）
  const cmtValid = ST.filter(t => storyIsNumber(t.neteaseCmt));
  const playValid = ST.filter(t => storyIsNumber(t.biliPlay));
  const pickMax = (arr, key) => arr.length ? arr.reduce((a, b) => (b[key] > a[key] ? b : a)) : null;
  const topCmt = pickMax(cmtValid, 'neteaseCmt');
  const topPlay = pickMax(playValid, 'biliPlay');
  const byRegion = {};
  ST.forEach(t => { byRegion[t.region] = (byRegion[t.region] || 0) + 1; });
  const maxN = Math.max(0, ...Object.values(byRegion));
  const topRegions = Object.keys(byRegion).filter(r => byRegion[r] === maxN);
  const coordCard = (label, value, name, text, color) => `
    <div class="coord-card" style="--coord-color:${color};">
      <div class="coord-label">${label}</div>
      <div class="coord-value">${value}</div>
      <div class="coord-name">${name}</div>
      ${text ? `<div class="coord-text">${text}</div>` : ''}
    </div>`;
  const coordsHtml = `
    <div class="coord-head">
      <div class="coord-title">✦ 数据与故事的三个坐标</div>
      <div class="coord-sub">先看数字停在哪里，再去读它所在的故事</div>
    </div>
    <div class="coord-grid">
      ${topCmt ? coordCard('网易云评论最多', fmt(topCmt.neteaseCmt),
        `《${topCmt.name}》 · v${topCmt.version} · ${rName(topCmt.region)}`,
        `在 ${cmtValid.length} 首评论有效的剧情曲中位列第 1。` + (STORY_LORE[topCmt.name] ? `<span class="coord-quote">「${STORY_LORE[topCmt.name].feeling}」</span>` : ''),
        rColor(topCmt.region)) : ''}
      ${topPlay ? coordCard('B站对应视频播放最高', fmt(topPlay.biliPlay),
        `《${topPlay.name}》 · v${topPlay.version} · ${rName(topPlay.region)}`,
        `在 ${playValid.length} 首播放有效的剧情曲中位列第 1。` + (STORY_LORE[topPlay.name] ? `<span class="coord-quote">「${STORY_LORE[topPlay.name].feeling}」</span>` : ''),
        rColor(topPlay.region)) : ''}
      ${maxN ? coordCard('剧情曲最集中的地区', `${maxN} 首`,
        topRegions.map(r => rName(r)).join('、'),
        ST.filter(t => topRegions.includes(t.region)).map(t => `《${t.name}》`).join(' '),
        rColor(topRegions[0])) : ''}
    </div>
    <div class="ds-note coord-note">三项坐标由当前数据实时计算（并列时全部列出）；引文为背景解读，与统计指标相互独立。</div>`;

  // 地区筛选：只影响下方注脚卡片的显示，不改变任何数据
  const regionIds = REGIONS.map(r => r.id).filter(id => sorted.some(t => t.region === id));
  const chipsHtml = `<div class="lore-filter" id="loreFilter">
      <span class="lore-filter-lead">按地区浏览</span>
      <button type="button" class="chip active" data-lore-region="all">全部 <i>${sorted.length}</i></button>
      ${regionIds.map(id => `<button type="button" class="chip" data-lore-region="${id}">${rName(id)} <i>${sorted.filter(t => t.region === id).length}</i></button>`).join('')}
    </div>`;

  const cardsHtml = sorted.map(t => {
    const color = rColor(t.region);
    return `<div class="lore-card" style="--lore-color:${color};" data-lore-region="${t.region}">
        <div class="lore-head">
          <strong class="lore-name">${t.name}</strong>
          <span class="lore-region">${rName(t.region)}</span>
          <span class="lore-ver">v${t.version}</span>
        </div>
        <div class="lore-theme">${t.lore.theme} · ${t.lore.role}</div>
        <div class="lore-story">${t.lore.story}</div>
        <div class="lore-feeling">「${t.lore.feeling}」</div>
      </div>`;
  }).join('');

  el.innerHTML = coordsHtml + chipsHtml +
    `<div class="lore-grid">${cardsHtml}</div>` +
    `<div class="ds-note" style="margin-top:12px;">以上人文注脚依据原神官方剧情、版本前瞻与官方百科/专访的公开表述整理，仅作背景解读，与上方评论/播放等统计指标相互独立，不参与任何计算或排名。</div>`;

  const filter = el.querySelector('#loreFilter');
  if (filter && !filter.dataset.bound) {
    filter.dataset.bound = '1';
    filter.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-lore-region]');
      if (!btn) return;
      const rid = btn.dataset.loreRegion;
      filter.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
      el.querySelectorAll('.lore-card').forEach(c => {
        c.style.display = (rid === 'all' || c.dataset.loreRegion === rid) ? '' : 'none';
      });
    });
  }
}

// ====== 本页导览：长页面的分区快捷导航（吸顶），只做页面内跳转 ======
function renderStoryNav() {
  const holder = document.getElementById('storyNav');
  const container = document.querySelector('.container');
  if (!holder || !container) return;
  // 第一张卡是「核心结论」，紧随导览之后，不重复列入
  const cards = [...container.children].filter(c => c.classList.contains('card') && c.querySelector(':scope > h3'));
  if (cards.length < 2) { holder.style.display = 'none'; return; }
  const items = cards.slice(1).map((c, i) => {
    if (!c.id) c.id = 'storySec' + (i + 1);
    const h = c.querySelector(':scope > h3');
    const first = h.childNodes[0];
    const label = (first && first.nodeType === 3 ? first.textContent : h.textContent).replace(/\s+/g, ' ').trim();
    return { id: c.id, label };
  });
  holder.innerHTML = '<span class="sec-nav-lead">本页导览</span>' +
    items.map((it, i) => `<a class="sec-nav-link" href="#${it.id}" title="${it.label}"><span class="sec-nav-count">${i + 1 < 10 ? '0' : ''}${i + 1}</span>${it.label}</a>`).join('');
  holder.addEventListener('click', (e) => {
    const a = e.target.closest('a.sec-nav-link');
    if (!a) return;
    const target = document.getElementById(a.getAttribute('href').slice(1));
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (history.replaceState) history.replaceState(null, '', '#' + target.id);
  });
  // 滚动时高亮当前所在分区
  const links = [...holder.querySelectorAll('a.sec-nav-link')];
  let ticking = false;
  const update = () => {
    ticking = false;
    const line = window.scrollY + 64 + 90;
    let cur = -1;
    items.forEach((it, i) => {
      const t = document.getElementById(it.id);
      if (t && t.getBoundingClientRect().top + window.scrollY <= line) cur = i;
    });
    links.forEach((l, i) => l.classList.toggle('active', i === cur));
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
  }, { passive: true });
  window.addEventListener('load', update);
  update();
}
function renderStoryTable() {
  const el = document.getElementById('storyTable');
  if (!el) return;

  // ST 初始化时已完成统一的曲名匹配与热度计算，明细表不再二次精确匹配。
  const sorted = [...ST].sort((a, b) => {
    const ha = storyIsNumber(a.heatScore) ? a.heatScore : 0;
    const hb = storyIsNumber(b.heatScore) ? b.heatScore : 0;
    if (ha !== hb) return hb - ha;
    return (storyIsNumber(b.neteaseCmt) ? b.neteaseCmt : -1) - (storyIsNumber(a.neteaseCmt) ? a.neteaseCmt : -1);
  });

  el.innerHTML = sorted.map((t, i) => {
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
      </td>` : '<td>—</td>';

    const heatCell = storyIsNumber(t.heatScore) && t.heatScore > 0
      ? `<td><span style="color:var(--gold);font-weight:600;">${t.heatScore}/100</span></td>`
      : `<td>—</td>`;

    return `
    <tr>
      <td>${i + 1}</td>
      <td style="font-weight:500;">${t.name}${ad ? '<span style="margin-left:4px;color:var(--gold);font-size:10px;">✓</span>' : ''}</td>
      <td>${rName(t.region)}</td>
      <td>v${t.version}</td>
      ${heatCell}
      <td style="font-size:11px;">
        ${t.fav ? `<span style="color:#E2556E;" title="网易云红心/收藏数（客户端 UI 显示值）">红心${t.fav}</span> ` : ''}${storyIsNumber(t.neteaseCmt) ? `<span style="color:#FE2C55;"><img src="assets/img/items/UI_ItemIcon_112001.png" style="width:11px;height:11px;vertical-align:-1px;" onerror="this.style.display='none'"/>评${fmt(t.neteaseCmt)}</span>` : '<span style="color:var(--text-quaternary);">评论缺失</span>'}
      </td>
      <td title="${escA(bv ? bv.type + '：' + bv.title + '（' + bv.author + '）' : '未找到符合口径的B站同曲视频')}">${storyIsNumber(t.biliPlay) ? fmt(t.biliPlay) : '<span style="color:var(--text-quaternary);">—</span>'}</td>
      ${platformLinks}
    </tr>`;
  }).join('');
}

// ==================== 版本时间轴·真实指标驱动 ====================
function renderVersionTimeline() {
  const el = document.getElementById('versionTimeline');
  if (!el) return;

  // 每个版本仅在“评论数有效”的剧情曲中取最高者作为代表；缺失值不冒充 0。
  const byVersion = {};
  ST.forEach(t => {
    if (!VERSION_EVENTS[t.version] || !storyIsNumber(t.neteaseCmt)) return;
    if (!byVersion[t.version] || t.neteaseCmt > byVersion[t.version].neteaseCmt) byVersion[t.version] = t;
  });
  const versions = Object.keys(byVersion).sort((a, b) => parseFloat(a) - parseFloat(b));
  if (!versions.length) {
    el.innerHTML = '<div class="insight-card" style="padding:28px;text-align:center;"><div class="insight-label">暂无可核实的剧情曲评论数据</div></div>';
    return;
  }

  const heats = ST.map(t => t.neteaseCmt).filter(storyIsNumber);
  const median = storyMedian(heats);
  const maxHeat = Math.max(...heats, 1);
  const maxPlay = Math.max(...versions.map(v => byVersion[v].biliPlay).filter(storyIsNumber), 1);

  let html = versions.map((v, idx) => {
    const t = byVersion[v];
    const color = rColor(t.region);
    const realHeat = t.neteaseCmt;
    const play = storyIsNumber(t.biliPlay) ? t.biliPlay : null;
    const heatPct = (realHeat / maxHeat) * 100;
    const playPct = play !== null ? (play / maxPlay) * 100 : 0;
    const pct = typeof statPercentileRank === 'function' ? statPercentileRank(heats, realHeat) : null;
    const level = pct === null ? '样本不足'
      : pct >= 90 ? '头部（前 10%）'
      : pct >= 70 ? '高位（前 30%）'
      : pct >= 50 ? '中上水平'
      : pct >= 30 ? '中下水平' : '尾部（后 30%）';
    const evt = VERSION_EVENTS[v] || { event: '版本更新', desc: '' };
    const isLeft = idx % 2 === 0;

    return `
    <div class="tl-item ${isLeft ? 'tl-left' : 'tl-right'}">
      <div class="tl-node" style="border-color:${color};box-shadow:0 0 12px ${color}66;">
        <span class="tl-node-icon" style="color:${color};display:inline-flex;align-items:center;justify-content:center;">
          <img src="assets/img/deco/UI_ItemIcon_210.png" style="width:14px;height:14px;object-fit:contain;" onerror="this.style.display='none'"/>
        </span>
      </div>
      <div class="tl-card" style="border-left:3px solid ${color};background:var(--surface-elevated);backdrop-filter:blur(10px);">
        <div class="tl-card-header">
          <div class="tl-version">
            <span class="tl-ver-badge" style="background:${color};color:#fff;font-size:11px;padding:3px 10px;border-radius:12px;font-weight:700;">v${v}</span>
            <span class="tl-date" style="color:var(--text-tertiary);font-size:11px;margin-left:6px;">${VERSION_DATES[v] || '—'}</span>
          </div>
          <span class="tl-sentiment" style="border:1px solid ${color};color:${color};padding:4px 12px;border-radius:16px;font-size:11px;font-weight:600;">
            评论分位 ${pct === null ? '—' : 'P' + pct.toFixed(0)} · ${level}
          </span>
        </div>

        <div class="tl-event" style="font-size:15px;font-weight:600;color:var(--text-primary);margin:10px 0;">${evt.event}</div>
        <div class="tl-track">
          <span class="tl-track-icon" style="font-size:14px;margin-right:6px;">
            <img src="assets/img/items/UI_ItemIcon_112001.png" style="width:14px;height:14px;vertical-align:-2px;" onerror="this.style.display='none'"/>
          </span>
          <span class="tl-track-name" style="font-size:14px;font-weight:500;color:var(--text-primary);">${t.name}</span>
          <span class="tl-track-region" style="color:${color};font-size:12px;margin-left:8px;padding:2px 8px;border-radius:8px;background:${color}22;">${rName(t.region)}</span>
        </div>

        <div class="tl-summary" style="font-size:13px;color:var(--text-secondary);line-height:1.6;margin-top:10px;">${evt.desc || ''}</div>

        ${(STORY_LORE[t.name] ? `
        <div class="tl-lore" style="margin-top:10px;padding:9px 12px;border-radius:8px;background:rgba(227,190,107,0.04);border:1px solid rgba(227,190,107,0.10);">
          <div style="font-size:11px;color:var(--gold-light);font-weight:600;margin-bottom:3px;">✦ ${STORY_LORE[t.name].theme} · ${STORY_LORE[t.name].role}</div>
          <div style="font-size:12.5px;color:var(--text-primary);line-height:1.75;">${STORY_LORE[t.name].story}</div>
        </div>` : '')}

        <div class="tl-metrics">
          <div class="tl-metric">
            <div class="tl-metric-header">
              <span class="tl-metric-label" style="font-size:11px;color:var(--text-tertiary);">网易云评论
                <span class="tl-metric-src" title="来源：music.163.com 网易云单曲评论总数（真实）"
                      style="font-size:9px;padding:1px 4px;border-radius:4px;background:rgba(254,44,85,0.08);color:#FE2C55;font-weight:600;margin-left:3px;">
                  <img src="assets/img/items/UI_ItemIcon_112001.png" style="width:8px;height:8px;vertical-align:-1px;" onerror="this.style.display='none'"/>网易云
                </span>
              </span>
              <span class="tl-metric-val" style="font-size:13px;font-weight:700;color:${color};">${fmt(realHeat)}</span>
            </div>
            <div class="tl-metric-bar" style="height:6px;background:var(--surface);border-radius:3px;overflow:hidden;">
              <div class="tl-metric-fill" style="width:${heatPct}%;background:linear-gradient(90deg,${color}88,${color});border-radius:3px;transition:width 0.6s ease;"></div>
            </div>
          </div>
          <div class="tl-metric">
            <div class="tl-metric-header">
              <span class="tl-metric-label" style="font-size:11px;color:var(--text-tertiary);">B站对应视频播放
                <span class="tl-metric-src" title="来源：B站该曲对应视频播放量（官方同曲视频优先，其次原曲投稿）"
                      style="font-size:9px;padding:1px 4px;border-radius:4px;background:rgba(251,114,153,0.08);color:#FB7299;font-weight:600;margin-left:3px;">
                  <img src="assets/img/deco/UI_NameCardIcon_0.png" style="width:8px;height:8px;vertical-align:-1px;" onerror="this.style.display='none'"/>B站
                </span>
              </span>
              <span class="tl-metric-val" style="font-size:13px;font-weight:700;color:#FB7299;">${play !== null ? fmt(play) : '—'}</span>
            </div>
            <div class="tl-metric-bar" style="height:6px;background:var(--surface);border-radius:3px;overflow:hidden;">
              <div class="tl-metric-fill" style="width:${playPct}%;background:linear-gradient(90deg,#FB729988,#FB7299);border-radius:3px;transition:width 0.6s ease;"></div>
            </div>
          </div>
        </div>

        <div class="tl-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:12px;border-top:1px solid var(--border);font-size:12px;color:var(--text-tertiary);">
          <div>
            <span>剧情曲评论中位数 ${median === null ? '—' : fmt(Math.round(median))}（n=${heats.length}）</span>
          </div>
          <div class="tl-source" style="font-size:10px;color:var(--text-quaternary);">数据来源：网易云音乐单曲评论 · B站对应视频播放（均为实测）</div>
        </div>
      </div>
    </div>`;
  }).join('');

  html += `<div class="tl-source-note" style="text-align:center;padding:16px;font-size:11px;color:var(--text-quaternary);border-top:1px solid var(--border);margin-top:20px;">
    <img src="assets/img/deco/UI_ItemIcon_202.png" style="width:12px;height:12px;vertical-align:-2px;margin-right:4px;" onerror="this.style.display='none'"/>
    读法：每个版本只在评论有效的剧情曲中取最高者为代表，评论分位基于全部可核实剧情曲样本（n = ${heats.length}）计算；分位越高表示该曲越接近分布右端。B站播放缺失显示“—”，不按 0 处理。样本为单次快照，不反映版本上线后的长期累积变化。
  </div>`;

  el.innerHTML = html;
}
