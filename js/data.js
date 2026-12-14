// ==================== 原神音乐热度数据 ====================
/* ════════════════════════════════════════════════════════════════
 * 全局图片加载失败处理（所有页面共用）
 * 所有图片加载失败时直接隐藏，不使用自创 emoji 兜底
 * ════════════════════════════════════════════════════════════════ */
window.globalImgFallback = function (img) {
  try { if (img) img.style.display = 'none'; } catch (e) {}
};

/* ════════════════════════════════════════════════════════════════
   数据来源统一声明
   ════════════════════════════════════════════════════════════════
   角色级指标（CHARACTERS）：三项均取自 B 站「原神」官方账号（uid 401742377）
   同一支官方角色视频（角色演示 / 角色PV / 角色预告）的实测数据
   ① pv      → 播放量，单位「万」
   ② fav     → 收藏数，单位「千」
   ③ danmaku → 弹幕数，单位「千」
   未发布官方角色视频的角色，三项一律为 null，不参与任何统计与排名。

   曲目级指标（ALBUMS / TRACK_REAL / TRACK_EXTRA）：仅使用三项实测数据
   ① neteaseCmt：网易云单曲评论总数（原始条数）
   ② biliPlay：B站搜索中「标题确实包含该曲名」的最相关视频播放量（原始次数；2026-11-11 全量严格复核，逐条留存 bvid 与视频标题）
   ③ neteaseFav：网易云单曲红心/收藏数（客户端 UI 显示值原文：<1000 精确，999+/1w+/10w+/100w+ 为粗粒度标签）
   曲目热度分统一由 getTrackHeatScore() 计算（红心 0.3 / 评论 0.3 / 播放 0.4 对数归一化加权，红心按标签下限值计）。

   数据口径原则：
   ▸ 仅收录可从平台公开接口核实的数值；无真实来源的字段一律置空 / 不纳入样本，
       不估算、不插值、不填充，也不使用任何均值拟合的「参考值」。
   ▸ 曲目级与角色级指标不同源、不同样本，不可相加或换算。
   ════════════════════════════════════════════════════════════════ */
// 地区定义（含地图坐标、子区域与版本信息，适配 7.1 版本 · 至冬全域开放，数据基准 2026-10）
const REGIONS = [
  { id: "mondstadt", name: "蒙德", color: "#4A90D9", mapX: 31, mapY: 35, version: "1.0",
    areas: ["蒙德城", "风起地", "晨曦酒庄", "龙脊雪山", "达达乌帕谷"] },
  { id: "liyue",     name: "璃月", color: "#D94A4A", mapX: 39, mapY: 39, version: "1.1",
    areas: ["璃月港", "望舒客栈", "层岩巨渊", "天遒谷", "海灯节会场"] },
  { id: "inazuma",   name: "稻妻", color: "#9B4AD9", mapX: 43, mapY: 29, version: "2.0",
    areas: ["稻妻城", "神里屋敷", "珊瑚宫", "渊下宫", "鹤观"] },
  { id: "sumeru",    name: "须弥", color: "#4AD94A", mapX: 39, mapY: 50, version: "3.0",
    areas: ["须弥城", "桓那兰那", "雨林", "沙海", "赤王陵"] },
  { id: "fontaine",  name: "枫丹", color: "#4AD9D9", mapX: 30, mapY: 52, version: "4.0",
    areas: ["枫丹廷", "白露区", "梅洛彼得堡", "旧日之海", "枫丹科学院"] },
  { id: "natlan",    name: "纳塔", color: "#D9A04A", mapX: 44, mapY: 73, version: "5.0",
    areas: ["纳塔城", "火山口", "部族聚落", "远古圣山", "曜石之丘"] },
  { id: "nodkrai",   name: "挪德卡莱", color: "#8B5CF6", mapX: 53, mapY: 41, version: "6.0",
    areas: ["皮拉米达城", "霜月", "杜南纳深坑", "魔女的花园", "空之神殿"] },
  { id: "snezhnaya", name: "至冬", color: "#7ED2F7", mapX: 62, mapY: 34, version: "7.0",
    areas: ["古兽冰原", "白桦雪葬地", "永凝冻土", "焰羽谷", "霜殛寒峰"] },
  { id: "other",     name: "其他", color: "#9CA3AF", mapX: 35, mapY: 48, version: "0.0",
    areas: ["深渊", "天空岛"] }
];

// 地区 → 代表元素映射（按七国对应执政元素）
// 用于将"国家图标"统一替换为其所对应的元素图标
// 挪德卡莱（空月之国）：特殊，使用原神三月之女神 SVG 图标
const REGION_ELEMENT_MAP = {
  'mondstadt': '风',   // 巴巴托斯 · 风
  'liyue':     '岩',   // 摩拉克斯 · 岩
  'inazuma':   '雷',   // 雷电影 · 雷
  'sumeru':    '草',   // 纳西妲 · 草
  'fontaine':  '水',   // 芙卡洛斯 · 水
  'natlan':    '火',   // 玛薇卡 · 火
  'nodkrai':   '月',   // 6.x 新地区 · 空月之国：月神瞳
  'snezhnaya': '冰',   // 冰之女皇 · 冰
  'other':     '风'    // 兜底
};

/* ============================================================
 * 官方素材映射（全部来自米哈游「提瓦特观测枢」CDN 下载到本地）
 * 素材清单：tools/download_mhy_assets.py  总清单：assets/img/mhy_manifest.json
 *  优先使用官方 PNG；缺失时再回退本地 SVG 兜底，不使用任何自创图标。
 * ============================================================ */
const REGION_PNG_MAP = {
  'mondstadt': 'assets/img/regions/蒙德.png',
  'liyue':     'assets/img/regions/璃月.png',
  'inazuma':   'assets/img/regions/稻妻.png',
  'sumeru':    'assets/img/regions/须弥.png',
  'fontaine':  'assets/img/regions/枫丹.png',
  'natlan':    'assets/img/regions/纳塔.png',
  'nodkrai':   'assets/img/regions/挪德卡莱.png',
  'snezhnaya': 'assets/img/regions/至冬.png',
  'enkanomiya':'assets/img/regions/渊下宫.png',
  'chasm':     'assets/img/regions/层岩巨渊地下矿区.png',
  'old_sea':   'assets/img/regions/旧日之海.png',
  'ancient_mt':'assets/img/regions/远古圣山.png',
  'void_temple':'assets/img/regions/空之神殿.png',
  'shuangyue': 'assets/img/regions/霜月.png'
};

const ELEMENT_PNG_MAP = {
  '风': 'assets/img/icons/element_风神瞳.png',
  '岩': 'assets/img/icons/element_岩神瞳.png',
  '雷': 'assets/img/icons/element_雷神瞳.png',
  '草': 'assets/img/icons/element_草神瞳.png',
  '水': 'assets/img/icons/element_水神瞳.png',
  '火': 'assets/img/icons/element_火神瞳.png',
  '冰': 'assets/img/icons/element_冰神瞳.png',
  '月': 'assets/img/icons/element_月神瞳.png'
};

// 地区 SVG 兜底映射（已清空：所有素材均使用官方 PNG，不再使用自创 SVG）
const REGION_SVG_MAP = {};

/**
 * 根据元素中文名返回其图标 URL（优先官方神瞳 PNG，回退 enka 本地化素材）
 * 全站公用：data.js / regionElementUrl / character-detail.js / character.js 都会用到
 * 注：已移除自创 SVG fallback，所有图标均使用官方素材
 */
function getElementSvgUrl(element) {
  if (ELEMENT_PNG_MAP && ELEMENT_PNG_MAP[element]) return ELEMENT_PNG_MAP[element];
  var iconName = (typeof ELEMENT_CDN_MAP !== 'undefined') && ELEMENT_CDN_MAP[element];
  if (iconName && typeof CDN_BASE !== 'undefined') return CDN_BASE + iconName;
  return '';
}

/**
 * 根据地区 ID 返回其徽章图标
 * 优先级：①官方地区 PNG（REGION_PNG_MAP） ②对应元素神瞳 PNG
 * 注：已移除自创 SVG fallback
 */
function regionElementUrl(regionId) {
  if (REGION_PNG_MAP && REGION_PNG_MAP[regionId]) return REGION_PNG_MAP[regionId];
  var ele = REGION_ELEMENT_MAP[regionId] || '风';
  return getElementSvgUrl(ele);
}

/**
 * 地区徽章图标统一入口：
 *   优先官方七国/地区 PNG 徽章，失败再走 element PNG
 * 与 character.js 中的 getRegionSvgUrl 保持一致
 * 注：已移除自创 SVG fallback
 */
function getRegionSvgUrl(region) {
  if (typeof regionElementUrl !== 'undefined') return regionElementUrl(region);
  if (REGION_PNG_MAP && REGION_PNG_MAP[region]) return REGION_PNG_MAP[region];
  var ele = (typeof REGION_ELEMENT_MAP !== 'undefined')
    ? (REGION_ELEMENT_MAP[region] || '风')
    : '风';
  return getElementSvgUrl(ele);
}

// 角色头像URL（已改为CSS生成的头像，避免跨域问题）
const CHARACTER_AVATARS = {};

/* ════════════════════════════════════════════════════════════════
 * CHARACTERS 数据来源
 *   pv      → B站「原神」官方账号角色视频（角色演示/角色PV/角色预告）播放量（万次）
 *   fav     → 同上视频的收藏数（千）
 *   danmaku → 同上视频的弹幕数（千）
 *   三项均来自 B站公开视频接口（x/web-interface/view）实测，同一视频同源。
 *   未发布官方角色视频的角色三项为 null，不做任何估算或拟合。
 * ════════════════════════════════════════════════════════════════ */
// 角色数据（截至 7.1 版本完整列表；视频指标为 B站官方账号实测值）
const CHARACTERS = [
  // 蒙德
  { name: "温迪",   region: "mondstadt",  rarity: 5, pv: 1024.9,  fav: 108.2, danmaku: 28.2, element: "风", weapon: "弓", theme: "风与自由之歌", desc: "自由城邦蒙德的风神化身，吟游诗人的外表下隐藏着千年的守望。", version: "1.0" },
  { name: "可莉",   region: "mondstadt",  rarity: 5, pv: 2096.4,  fav: 162.5, danmaku: 50.5, element: "火", weapon: "法器", theme: "哒哒哒", desc: "火花骑士，总是带来麻烦和欢笑的小小冒险家。", version: "1.0" },
  { name: "阿贝多",  region: "mondstadt",  rarity: 5, pv: 829.0,  fav: 69.9, danmaku: 29.5, element: "岩", weapon: "单手剑", theme: "冬日叙事曲", desc: "炼金术的天才，骑士团首席炼金研究员。", version: "1.2" },
  { name: "优菈",   region: "mondstadt",  rarity: 5, pv: 671.3,  fav: 72.2, danmaku: 39.7, element: "冰", weapon: "双手剑", theme: "骑士团的饮宴", desc: "旧贵族后裔，蒙德城的复仇之舞者。", version: "1.5" },
  { name: "迪卢克",  region: "mondstadt",  rarity: 5, pv: null,  fav: null, danmaku: null, element: "火", weapon: "双手剑", theme: "拂晓的曙光", desc: "晨曦酒庄的主人，蒙德城的暗夜英雄。", version: "1.0", officialVideo: { type: "拾枝杂谈", title: "《原神》拾枝杂谈-「迪卢克：黎明」", bvid: "BV1RD4y1R7iZ", play: 3419559, favorite: 19328, danmaku: 11512, date: "2020-10-02" } },
  { name: "琴",     region: "mondstadt",  rarity: 5, pv: null,  fav: null, danmaku: null, element: "风", weapon: "单手剑", theme: "蒲公英的守护", desc: "西风骑士团代理团长，守护蒙德的坚强女性。", version: "1.0", officialVideo: { type: "拾枝杂谈", title: "《原神》拾枝杂谈-「琴：引领之风」", bvid: "BV1cy4y1C7pq", play: 1491071, favorite: 7141, danmaku: 3712, date: "2020-10-03" } },
  { name: "莫娜",   region: "mondstadt",  rarity: 5, pv: 360.8,  fav: 18.8, danmaku: 4.5, element: "水", weapon: "法器", theme: "星天水镜", desc: "神秘的占星术士，用星星的语言解读命运。", version: "1.0" },
  { name: "菲谢尔",  region: "mondstadt",  rarity: 4, pv: 405.7,  fav: 24.6, danmaku: 3.3,  element: "雷", weapon: "弓", theme: "幽夜净土", desc: "自称断罪之皇女，沉迷中二幻想的冒险家。", version: "1.0" },
  { name: "班尼特",  region: "mondstadt",  rarity: 4, pv: null,  fav: null, danmaku: null, element: "火", weapon: "双手剑", theme: "好运剑", desc: "倒霉但善良的冒险家，总能在绝境中创造奇迹。", version: "1.0" },
  { name: "诺艾尔",  region: "mondstadt",  rarity: 4, pv: null,  fav: null, danmaku: null, element: "岩", weapon: "双手剑", theme: "女仆的誓言", desc: "西风骑士团女仆，梦想成为正式骑士的勤劳少女。", version: "1.0" },
  { name: "砂糖",   region: "mondstadt",  rarity: 4, pv: null,  fav: null, danmaku: null,  element: "风", weapon: "法器", theme: "炼金的回响", desc: "对炼金术充满热情的学者，有点迷糊的助手。", version: "1.0" },
  { name: "安柏",   region: "mondstadt",  rarity: 4, pv: null,  fav: null, danmaku: null,  element: "火", weapon: "弓", theme: "侦察骑士", desc: "西风骑士团侦察骑士，热情活泼的少女。", version: "1.0" },
  { name: "凯亚",   region: "mondstadt",  rarity: 4, pv: null,  fav: null, danmaku: null,  element: "冰", weapon: "单手剑", theme: "寒冰咏叹调", desc: "西风骑士团骑兵队长，神秘优雅的贵族。", version: "1.0" },
  { name: "丽莎",   region: "mondstadt",  rarity: 4, pv: null,  fav: null, danmaku: null,  element: "雷", weapon: "法器", theme: "蔷薇魔女", desc: "西风骑士团图书管理员，博学的魔女。", version: "1.0" },
  { name: "芭芭拉",  region: "mondstadt",  rarity: 4, pv: null,  fav: null, danmaku: null, element: "水", weapon: "法器", theme: "祈礼牧师", desc: "西风教会祈礼牧师，蒙德城的偶像少女。", version: "1.0" },
  { name: "雷泽",   region: "mondstadt",  rarity: 4, pv: null,  fav: null, danmaku: null,  element: "雷", weapon: "双手剑", theme: "狼之子", desc: "在野外长大的少年，与狼为伴的战士。", version: "1.0" },
  { name: "迪奥娜",  region: "mondstadt",  rarity: 4, pv: 366.6,  fav: 20.0, danmaku: 5.0, element: "冰", weapon: "弓", theme: "猫尾特调", desc: "猫尾酒馆的调酒师，追求完美口感的猫耳少女。", version: "1.4" },
  { name: "法尔伽",  region: "mondstadt",  rarity: 5, pv: 266.8,  fav: 39.7, danmaku: 12.7, element: "风", weapon: "双手剑", theme: "北风凯歌", desc: "西风骑士团大团长，率领远征军征伐狂猎的传奇统帅。", version: "6.4" },
  { name: "罗莎莉亚",  region: "mondstadt",  rarity: 4, pv: 338.4,  fav: 24.1, danmaku: 7.2, element: "冰", weapon: "长柄武器", theme: "午夜祷告", desc: "西风教会的修女，在黑夜中执行秘密任务的冷酷刺客。", version: "1.4" },
  { name: "米卡",   region: "mondstadt",  rarity: 4, pv: 221.2,  fav: 15.6, danmaku: 5.6,  element: "冰", weapon: "长柄武器", theme: "侦察小队", desc: "西风骑士团侦察小队的成员，擅长使用长枪的后勤支援。", version: "3.5" },
  
  { name: "洛恩",   region: "mondstadt",  rarity: 5, pv: 243.1,  fav: 54.5, danmaku: 11.5, element: "冰", weapon: "长柄武器", theme: "恣锐锋镞", desc: "西风骑士团远程小队副队长，行事不拘一格，钟情于非常规战术的冰元素输出型角色。", version: "6.7" },
  { name: "布伦妮",  region: "mondstadt",  rarity: 4, pv: 158.6,  fav: 15.7, danmaku: 1.4,  element: "风", weapon: "法器", theme: "稚梦归心", desc: "小小的「魔女猎人」，从挪德卡莱跋涉而来，能为队友提供伤害加成的风元素辅助角色。", version: "6.7" },
  { name: "尼可",   region: "mondstadt",  rarity: 5, pv: 327.1,  fav: 43.2, danmaku: 22.7, element: "火", weapon: "法器", theme: "喧寂于心", desc: "无言的「魔女」，弃声的天使，可为全队提供攻击力加成与护盾的后台辅助型角色。", version: "6.7" },
  { name: "塔利雅",  region: "mondstadt",  rarity: 4, pv: 71.3,  fav: 10.9, danmaku: 1.6,  element: "水", weapon: "单手剑", theme: "颂礼祝祭", desc: "枫丹著名服装设计师千织的学徒，水元素单手剑角色。", version: "6.7" },
  { name: "杜林",   region: "mondstadt",  rarity: 5, pv: 276.2,  fav: 64.3, danmaku: 26.5, element: "火", weapon: "单手剑", theme: "不熄灭的火", desc: "在魔女M笔下诞生的龙，最终来到人类世界，可在「白化之是」与「黑度之否」两种状态间切换的火元素角色。", version: "6.2" },
  // 璃月
  { name: "钟离",   region: "liyue",  rarity: 5, pv: 5877.4,  fav: 772.2, danmaku: 319.0, element: "岩", weapon: "长柄武器", theme: "尘世闲游", desc: "往生堂的神秘客卿，实为上古岩神摩拉克斯。", version: "1.1" },
  { name: "胡桃",   region: "liyue",  rarity: 5, pv: 1119.4,  fav: 132.4, danmaku: 52.8, element: "火", weapon: "长柄武器", theme: "丘丘人之诗", desc: "往生堂第七十七代堂主，古灵精怪的送葬人。", version: "1.3" },
  { name: "甘雨",   region: "liyue",  rarity: 5, pv: 1045.5,  fav: 97.0, danmaku: 46.3, element: "冰", weapon: "弓", theme: "璃月之忆", desc: "璃月七星秘书，半仙之兽的千年守护者。", version: "1.2" },
  { name: "魈",     region: "liyue",  rarity: 5, pv: 1673.5,  fav: 180.8, danmaku: 69.2, element: "风", weapon: "长柄武器", theme: "护法夜叉", desc: "守护璃月的夜叉，三眼五显仙人之一。", version: "1.3" },
  { name: "云堇",   region: "liyue",  rarity: 4, pv: 672.8,  fav: 88.8, danmaku: 20.6, element: "岩", weapon: "长柄武器", theme: "神女劈观", desc: "璃月戏班名角，将传统戏曲融入战斗的奇女子。", version: "2.4" },
  { name: "申鹤",   region: "liyue",  rarity: 5, pv: 748.3,  fav: 80.4, danmaku: 34.5, element: "冰", weapon: "长柄武器", theme: "孤辰之霜", desc: "被仙人收养的孤女，手持红缨枪的冷冽仙子。", version: "2.4" },
  { name: "瑶瑶",   region: "liyue",  rarity: 4, pv: 360.0,  fav: 32.3, danmaku: 11.0, element: "草", weapon: "长柄武器", theme: "月桂小徒弟", desc: "绝云间的小小弟子，善良可爱的胡萝卜使者。", version: "3.4" },
  { name: "刻晴",   region: "liyue",  rarity: 5, pv: 895.8,  fav: 48.4, danmaku: 19.2, element: "雷", weapon: "单手剑", theme: "霆霓快雨", desc: "璃月七星中的玉衡星，追求效率的工作狂。", version: "1.0" },
  { name: "凝光",   region: "liyue",  rarity: 4, pv: null,  fav: null, danmaku: null, element: "岩", weapon: "法器", theme: "掩月天权", desc: "璃月七星中的天权星，掌控经济的女强人。", version: "1.0" },
  { name: "香菱",   region: "liyue",  rarity: 4, pv: null,  fav: null, danmaku: null, element: "火", weapon: "长柄武器", theme: "万民百味", desc: "万民堂的天才厨师，喜欢尝试各种新奇料理。", version: "1.0" },
  { name: "行秋",   region: "liyue",  rarity: 4, pv: null,  fav: null, danmaku: null, element: "水", weapon: "单手剑", theme: "古华剑", desc: "飞云商会的二少爷，热爱读书的文雅少年。", version: "1.0" },
  { name: "重云",   region: "liyue",  rarity: 4, pv: null,  fav: null, danmaku: null,  element: "冰", weapon: "双手剑", theme: "驱邪术师", desc: "驱邪世家的少年，天生纯阳之体的修行者。", version: "1.0" },
  { name: "北斗",   region: "liyue",  rarity: 4, pv: null,  fav: null, danmaku: null, element: "雷", weapon: "双手剑", theme: "南十字", desc: "南十字船队的大姐头，勇猛豪爽的航海家。", version: "1.0" },
  { name: "辛焱",   region: "liyue",  rarity: 4, pv: 190.6,  fav: 10.5, danmaku: 2.5,  element: "火", weapon: "双手剑", theme: "摇滚少女", desc: "璃月的摇滚歌手，用音乐点燃热情的少女。", version: "1.1" },
  { name: "白术",   region: "liyue",  rarity: 5, pv: 332.8,  fav: 31.7, danmaku: 9.7, element: "草", weapon: "法器", theme: "悬壶济世", desc: "不卜庐的主人，精通药理的神秘医师。", version: "3.6" },
  { name: "七七",   region: "liyue",  rarity: 5, pv: 613.7,  fav: 30.6, danmaku: 9.2, element: "冰", weapon: "法器", theme: "冻冻回魂夜", desc: "不卜庐的采药少女，被仙术复活的僵尸女孩。", version: "1.0" },
  { name: "烟绯",   region: "liyue",  rarity: 4, pv: 464.8,  fav: 32.6, danmaku: 18.9, element: "火", weapon: "法器", theme: "律法咨询师", desc: "璃月的律法咨询师，半人半仙的精明少女。", version: "2.3" },
  { name: "夜兰",   region: "liyue",  rarity: 5, pv: 698.7,  fav: 69.5, danmaku: 35.2, element: "水", weapon: "长柄武器", theme: "秘密情报网", desc: "璃月总务司的神秘情报官，行踪不定的干练女性。", version: "2.7" },
  { name: "嘉明",   region: "liyue",  rarity: 4, pv: 221.1,  fav: 28.4, danmaku: 10.6,  element: "火", weapon: "单手剑", theme: "戏耍江湖", desc: "云瀚社的武生，武艺高强的年轻戏子。", version: "4.4" },
  { name: "蓝砚",   region: "liyue",  rarity: 4, pv: 110.3,  fav: 13.5, danmaku: 1.6,  element: "水", weapon: "单手剑", theme: "笔墨丹青", desc: "画家行秋的同门，擅长用水元素作画的文雅少年。", version: "4.4" },
  { name: "闲云",   region: "liyue",  rarity: 5, pv: 412.1,  fav: 57.2, danmaku: 31.0, element: "风", weapon: "法器", theme: "云游四方", desc: "三眼五显仙人之一，性格跳脱的自在仙人。", version: "4.4" },
  { name: "兹白",   region: "liyue",  rarity: 5, pv: 344.9,  fav: 59.5, danmaku: 17.5, element: "岩", weapon: "单手剑", theme: "月转时隙", desc: "璃月传说中的白马仙人，璃月仙话中最神秘的一位。", version: "6.4" },
  
  // 稻妻
  { name: "早柚",   region: "inazuma",  rarity: 4, pv: 437.0,  fav: 28.8, danmaku: 17.7, element: "风", weapon: "单手剑", theme: "忍术入门", desc: "隶属于荒泷派的小忍者，总是想睡觉。", version: "2.0" },
  { name: "雷电将军",  region: "inazuma",  rarity: 5, pv: 2748.6,  fav: 311.8, danmaku: 152.7, element: "雷", weapon: "长柄武器", theme: "无念的禅心", desc: "稻妻的永恒之神，雷之三重巴的统治者。", version: "2.1" },
  { name: "神里绫华",  region: "inazuma",  rarity: 5, pv: 1131.0,  fav: 112.8, danmaku: 81.5, element: "冰", weapon: "单手剑", theme: "白鹭之舞", desc: "稻妻社奉行千金，优雅的剑舞与茶道名家。", version: "2.0" },
  { name: "八重神子",  region: "inazuma",  rarity: 5, pv: 817.5,  fav: 134.8, danmaku: 83.9, element: "雷", weapon: "法器", theme: "狐之誓约", desc: "鸣神大社的宫司，狡黠聪慧的千年狐妖。", version: "2.5" },
  { name: "荒泷一斗",  region: "inazuma",  rarity: 5, pv: 683.0,  fav: 58.5, danmaku: 27.3, element: "岩", weapon: "双手剑", theme: "鬼兜虫之魂", desc: "鬼族末裔，天领奉行最头疼的豪放浪人。", version: "2.3" },
  { name: "枫原万叶",  region: "inazuma",  rarity: 5, pv: 1141.7,  fav: 140.9, danmaku: 57.2, element: "风", weapon: "单手剑", theme: "红叶逐风", desc: "流亡的浪人武士，风与诗歌的旅人。", version: "2.0" },
  { name: "珊瑚宫心海",  region: "inazuma",  rarity: 5, pv: 598.9,  fav: 55.0, danmaku: 29.2, element: "水", weapon: "法器", theme: "深海的乐章", desc: "珊瑚宫的现人神巫女，统帅海祇岛的智将。", version: "2.1" },
  { name: "神里绫人",  region: "inazuma",  rarity: 5, pv: 580.2,  fav: 76.8, danmaku: 38.3, element: "水", weapon: "单手剑", theme: "神里流", desc: "社奉行家主，优雅而深谋远虑的政治家。", version: "2.6" },
  { name: "宵宫",   region: "inazuma",  rarity: 5, pv: 950.5,  fav: 104.0, danmaku: 58.3, element: "火", weapon: "弓", theme: "夏祭的烟火", desc: "长野原烟花店的店主，用烟花点亮夜空的少女。", version: "2.0" },
  { name: "托马",   region: "inazuma",  rarity: 4, pv: 386.9,  fav: 31.3, danmaku: 10.8, element: "火", weapon: "长柄武器", theme: "家政官", desc: "神里家的家政官，热情可靠的暖男。", version: "2.0" },
  { name: "久岐忍",  region: "inazuma",  rarity: 4, pv: 321.9,  fav: 26.1, danmaku: 6.7, element: "雷", weapon: "单手剑", theme: "荒泷派", desc: "荒泷派的二把手，冷静可靠的忍者。", version: "2.7" },
  { name: "鹿野院平藏",  region: "inazuma",  rarity: 4, pv: 396.9,  fav: 42.5, danmaku: 10.9,  element: "风", weapon: "法器", theme: "侦探物语", desc: "天领奉行的侦探，聪明机智的少年。", version: "2.8" },
  { name: "五郎",   region: "inazuma",  rarity: 4, pv: 278.3,  fav: 24.3, danmaku: 9.1,  element: "岩", weapon: "弓", theme: "海祇军", desc: "海祇军大将，忠诚勇敢的战士。", version: "2.1" },
  { name: "九条裟罗",  region: "inazuma",  rarity: 4, pv: 410.9,  fav: 28.1, danmaku: 13.3, element: "雷", weapon: "弓", theme: "天领奉行", desc: "天领奉行的大将，忠于雷电将军的鹰派武士。", version: "2.1" },
  { name: "绮良良",  region: "inazuma",  rarity: 4, pv: 411.8,  fav: 31.6, danmaku: 7.6, element: "草", weapon: "单手剑", theme: "快递公司", desc: "稻妻快递公司的员工，可爱的猫耳少女。", version: "3.7" },
  { name: "千织",   region: "inazuma",  rarity: 4, pv: 234.9,  fav: 27.8, danmaku: 3.1, element: "岩", weapon: "单手剑", theme: "织梦工坊", desc: "「千织屋」的老板，来自稻妻的服装设计师，鸣雷的裁锦师。", version: "4.5" },
  { name: "梦见月瑞希",  region: "inazuma",  rarity: 5, pv: 326.0,  fav: 69.6, danmaku: 11.8, element: "风", weapon: "法器", theme: "绮梦缱绻", desc: "「秋沙钱汤」的股东，梦貘一族的心理诊疗师，致力于驱散噩梦。", version: "5.4" },
  
  // 须弥
  { name: "赛索斯",  region: "sumeru",  rarity: 4, pv: 150.2,  fav: 15.4, danmaku: 4.3,  element: "雷", weapon: "弓", theme: "沙漠的回响", desc: "须弥沙漠的猎手，擅长使用弓箭的雷元素战士。", version: "3.7" },
  { name: "纳西妲",  region: "sumeru",  rarity: 5, pv: 1486.2,  fav: 230.1, danmaku: 57.7, element: "草", weapon: "法器", theme: "智慧之树", desc: "须弥的草神，智慧的化身，禁宫中的幼小神明。", version: "3.2" },
  { name: "艾尔海森",  region: "sumeru",  rarity: 5, pv: 1063.2,  fav: 150.9, danmaku: 41.0, element: "草", weapon: "单手剑", theme: "理性之光", desc: "教令院的贤者，冷静理性的学者。", version: "3.4" },
  { name: "妮露",   region: "sumeru",  rarity: 5, pv: 471.7,  fav: 51.7, danmaku: 17.1, element: "水", weapon: "单手剑", theme: "莲舞之音", desc: "须弥城的舞姬，用舞蹈传递情感的少女。", version: "3.1" },
  { name: "赛诺",   region: "sumeru",  rarity: 5, pv: 414.9,  fav: 36.9, danmaku: 13.7, element: "雷", weapon: "长柄武器", theme: "沙漠审判者", desc: "教令院大风纪官，严厉公正的审判者。", version: "3.1" },
  { name: "提纳里",  region: "sumeru",  rarity: 5, pv: 516.4,  fav: 61.7, danmaku: 20.0, element: "草", weapon: "弓", theme: "雨林的向导", desc: "须弥雨林的巡林官，精通植物学的学者。", version: "3.0" },
  { name: "柯莱",   region: "sumeru",  rarity: 4, pv: 573.1,  fav: 45.7, danmaku: 13.1, element: "草", weapon: "弓", theme: "新芽", desc: "须弥的见习巡林员，充满活力的少女。", version: "3.0" },
  { name: "多莉",   region: "sumeru",  rarity: 4, pv: 458.2,  fav: 33.8, danmaku: 9.9,  element: "雷", weapon: "法器", theme: "大商人", desc: "须弥的大商人，唯利是图的少女。", version: "3.0" },
  { name: "坎蒂丝",  region: "sumeru",  rarity: 4, pv: 300.2,  fav: 23.7, danmaku: 8.1,  element: "水", weapon: "长柄武器", theme: "阿如村守护者", desc: "阿如村的守护者，坚毅勇敢的战士。", version: "3.1" },
  { name: "珐露珊",  region: "sumeru",  rarity: 4, pv: 778.5,  fav: 59.0, danmaku: 12.2,  element: "风", weapon: "法器", theme: "古代学者", desc: "从古代苏醒的学者，对现代科技充满好奇。", version: "3.3" },
  { name: "莱依拉",  region: "sumeru",  rarity: 4, pv: 606.4,  fav: 36.0, danmaku: 6.9,  element: "冰", weapon: "法器", theme: "星象学者", desc: "教令院的星象学者，总是犯困的少女。", version: "3.2" },
  { name: "迪希雅",  region: "sumeru",  rarity: 5, pv: 372.7,  fav: 38.0, danmaku: 7.9, element: "火", weapon: "双手剑", theme: "沙漠玫瑰", desc: "须弥沙漠的佣兵，热情豪爽的红发少女。", version: "3.5" },
  { name: "卡维",   region: "sumeru",  rarity: 5, pv: 289.1,  fav: 35.1, danmaku: 10.5, element: "草", weapon: "单手剑", theme: "建筑天才", desc: "须弥著名建筑师，才华横溢但穷困潦倒的艺术家。", version: "3.5" },
  // 枫丹
  { name: "芙宁娜",  region: "fontaine",  rarity: 5, pv: 1878.1,  fav: 317.0, danmaku: 73.3, element: "水", weapon: "单手剑", theme: "水仙十字", desc: "枫丹的水神，戏剧性的正义化身。", version: "4.2" },
  { name: "那维莱特",  region: "fontaine",  rarity: 5, pv: 583.2,  fav: 63.6, danmaku: 19.6, element: "水", weapon: "法器", theme: "潮汐之判", desc: "枫丹最高审判官，龙裔血脉的守护者。", version: "4.1" },
  { name: "莱欧斯利",  region: "fontaine",  rarity: 5, pv: 295.9,  fav: 39.3, danmaku: 7.9, element: "冰", weapon: "法器", theme: "铁狱的拳皇", desc: "梅洛彼得堡的公爵，地下监狱的掌权者。", version: "4.1" },
  { name: "娜维娅",  region: "fontaine",  rarity: 5, pv: 380.9,  fav: 56.5, danmaku: 12.2, element: "岩", weapon: "双手剑", theme: "枫丹的旋律", desc: "刺玫会会长，热情勇敢的宝石商人。", version: "4.3" },
  { name: "克洛琳德",  region: "fontaine",  rarity: 5, pv: 241.2,  fav: 30.3, danmaku: 11.5, element: "雷", weapon: "单手剑", theme: "决斗的礼赞", desc: "枫丹最强决斗代理人，优雅的战士。", version: "4.3" },
  { name: "夏洛蒂",  region: "fontaine",  rarity: 4, pv: 194.3,  fav: 21.5, danmaku: 3.9, element: "冰", weapon: "法器", theme: "蒸汽鸟报社", desc: "蒸汽鸟报社的记者，充满好奇心的少女。", version: "4.0" },
  { name: "林尼",   region: "fontaine",  rarity: 5, pv: 498.2,  fav: 58.3, danmaku: 15.0, element: "火", weapon: "弓", theme: "魔术表演", desc: "枫丹著名魔术师，神秘优雅的表演者。", version: "4.0" },
  { name: "琳妮特",  region: "fontaine",  rarity: 4, pv: 388.8,  fav: 39.7, danmaku: 7.9, element: "风", weapon: "单手剑", theme: "魔术助手", desc: "林尼的魔术助手，冷静沉着的少女。", version: "4.0" },
  { name: "菲米尼",  region: "fontaine",  rarity: 4, pv: 164.4,  fav: 16.9, danmaku: 3.8,  element: "冰", weapon: "法器", theme: "深海潜水员", desc: "枫丹的潜水员，热爱探索海洋的少年。", version: "4.0" },
  { name: "爱可菲",  region: "fontaine",  rarity: 5, pv: 257.3,  fav: 45.9, danmaku: 5.5, element: "冰", weapon: "长柄武器", theme: "明绚千韵", desc: "前德波大饭店主厨，被誉为「甜点大校」的技术料理先驱。", version: "5.6" },
  { name: "夏沃蕾",  region: "fontaine",  rarity: 4, pv: 138.5,  fav: 12.9, danmaku: 0.7,  element: "火", weapon: "单手剑", theme: "逐影庭", desc: "逐影庭的调查员，正直勇敢的少女。", version: "4.6" },
  { name: "艾梅莉埃",  region: "fontaine",  rarity: 5, pv: 332.0,  fav: 20.4, danmaku: 47.4, element: "草", weapon: "长柄武器", theme: "千缕之踪", desc: "枫丹的调香师，同时也是隐秘的现场清理人，草元素长柄武器使用者。", version: "4.8" },
  { name: "希格雯",  region: "fontaine",  rarity: 4, pv: 424.1,  fav: 60.7, danmaku: 19.7, element: "草", weapon: "长柄武器", theme: "潮汐守望", desc: "枫丹沫芒宫护士长，温柔善良的美露莘少女。", version: "4.7" },

  // 纳塔
  { name: "玛薇卡",  region: "natlan",  rarity: 5, pv: 309.1,  fav: 55.9, danmaku: 16.6, element: "火", weapon: "双手剑", theme: "烈焰战歌", desc: "纳塔的火神，率领部族征战的女王。", version: "5.0" },
  { name: "玛拉妮",  region: "natlan",  rarity: 5, pv: 341.9,  fav: 33.3, danmaku: 12.5, element: "水", weapon: "法器", theme: "潮涌之鼓", desc: "纳塔的冲浪少女，热情奔放的战士。", version: "5.0" },
  { name: "基尼奇",  region: "natlan",  rarity: 5, pv: 474.5,  fav: 56.1, danmaku: 20.3, element: "草", weapon: "弓", theme: "丛林猎手", desc: "纳塔的精英猎手，冷静精准的弓箭手。", version: "5.0" },
  { name: "伊安珊",  region: "natlan",  rarity: 4, pv: 57.0,  fav: 6.3, danmaku: 0.8, element: "火", weapon: "单手剑", theme: "部族之舞", desc: "纳塔部族的舞者，用火焰表达热情的少女。", version: "5.0" },
  { name: "卡齐娜",  region: "natlan",  rarity: 4, pv: 304.8,  fav: 16.6, danmaku: 4.5,  element: "岩", weapon: "法器", theme: "冲浪钻钻", desc: "纳塔回声之子部族的少女，与伙伴钻钻形影不离的勇敢战士。", version: "5.0" },
  { name: "茜特菈莉",  region: "natlan",  rarity: 4, pv: 691.8,  fav: 178.2, danmaku: 87.4, element: "冰", weapon: "法器", theme: "星与烟帷", desc: "纳塔的传奇占星师，看似少女的古老长老。", version: "5.2" },
  { name: "恰斯卡",  region: "natlan",  rarity: 5, pv: 149.1,  fav: 17.6, danmaku: 16.7, element: "风", weapon: "弓", theme: "鹰之舞者", desc: "纳塔鹰之部族的战士，擅长风元素战斗的少女。", version: "5.3" },
  { name: "伊法",   region: "natlan",  rarity: 4, pv: 74.9,  fav: 11.2, danmaku: 1.7, element: "风", weapon: "法器", theme: "蔚风引灵", desc: "来自「花羽会」的兽医，擅长空中作战并具有治疗能力的风元素角色。", version: "5.6" },
  { name: "瓦雷莎",  region: "natlan",  rarity: 5, pv: 266.1,  fav: 43.6, danmaku: 6.6, element: "雷", weapon: "法器", theme: "烈焰统领", desc: "纳塔雷之部族的首领，精通下落攻击的雷系法器使用者。", version: "5.5" },
  { name: "希诺宁",  region: "natlan",  rarity: 5, pv: 341.4,  fav: 19.1, danmaku: 5.7, element: "岩", weapon: "单手剑", theme: "焮火铸魂", desc: "纳塔的铸名师，纳茨卡延的豹猫人，岩元素单手剑辅助角色。", version: "5.5" },
  { name: "欧洛伦",  region: "natlan",  rarity: 4, pv: 140.6,  fav: 19.1, danmaku: 2.2, element: "雷", weapon: "弓", theme: "夜之守望", desc: "纳塔的暗夜守望者，与曜幻图腾共生的雷元素猎手。", version: "5.2" },
  // 挪德卡莱（6.0版本起）
  { name: "菈乌玛",  region: "nodkrai",  rarity: 5, pv: 194.1,  fav: 28.4, danmaku: 14.6, element: "草", weapon: "法器", theme: "永月的祀歌", desc: "被月光与森林祝福的圣女，「霜月之子」的咏月使，可提供绽放相关反应增益并触发月绽放的草元素辅助角色。", version: "6.0" },
  { name: "菲林斯",  region: "nodkrai",  rarity: 5, pv: 276.8,  fav: 72.8, danmaku: 51.3, element: "雷", weapon: "长柄武器", theme: "诡灯陌影", desc: "挪德卡莱的「执灯人」，看守灯塔与墓地的神秘绅士，可直接造成月感电伤害的雷元素输出角色。", version: "6.0" },
  { name: "哥伦比娅",  region: "nodkrai",  rarity: 5, pv: 360.4,  fav: 83.1, danmaku: 58.4, element: "水", weapon: "法器", theme: "月之少女", desc: "愚人众执行官第三席「少女」，归乡的空月，被当地人尊为月之少女。", version: "6.4" },
  { name: "叶洛亚",  region: "nodkrai",  rarity: 4, pv: 66.3,  fav: 9.9, danmaku: 0.9,  element: "岩", weapon: "长柄武器", theme: "魘夜燃芯", desc: "调查分队魘夜之莺成员，执灯人最年轻的分队长。", version: "6.4" },
  { name: "伊涅芙",  region: "nodkrai",  rarity: 5, pv: 337.1,  fav: 48.8, danmaku: 36.1, element: "雷", weapon: "长柄武器", theme: "轰隆雷鸣波", desc: "集成了各国机关部件的全能型机器人，胸口秘源核心历经弥久岁月，月兆雷元素角色。", version: "5.8" },
  { name: "爱诺",   region: "nodkrai",  rarity: 4, pv: 89.3,  fav: 13.8, danmaku: 1.3, element: "水", weapon: "双手剑", theme: "妙械咣咣铛", desc: "叮铃哐啷蛋卷工坊的成员，水元素月反应辅助，擅长用机械装置支援队友。", version: "6.0" },
  { name: "奈芙尔",  region: "nodkrai",  rarity: 5, pv: 184.1,  fav: 27.4, danmaku: 14.3, element: "草", weapon: "法器", theme: "湮沙的秘闻", desc: "神通广大的「秘闻馆」之主，可直接打出月绽放伤害的草元素输出型角色。", version: "6.2" },
  { name: "雅珂达",  region: "nodkrai",  rarity: 4, pv: 205.5,  fav: 28.4, danmaku: 2.1, element: "风", weapon: "弓", theme: "系风攘影", desc: "「秘闻馆」的员工，自称无所不能，能提供后台持续治疗的风元素辅助角色。", version: "6.2" },
  { name: "莉奈娅",  region: "nodkrai",  rarity: 5, pv: 191.0,  fav: 35.9, danmaku: 6.4, element: "岩", weapon: "弓", theme: "博闻异旅", desc: "冒险家协会挪德卡莱分会顾问，博物学家，能使队伍触发月结晶反应的岩元素辅助角色。", version: "6.5" },

  // 至冬
  { name: "达达利亚",  region: "snezhnaya",  rarity: 5, pv: 1058.3,  fav: 89.4, danmaku: 30.4, element: "水", weapon: "弓", theme: "公子", desc: "愚人众执行官第十一席「公子」，来自至冬的战斗狂。", version: "1.1" },
  { name: "阿蕾奇诺",  region: "snezhnaya",  rarity: 5, pv: 563.4,  fav: 83.6, danmaku: 15.8, element: "火", weapon: "长柄武器", theme: "壁炉之家", desc: "愚人众执行官第四席，壁炉之家的统领者。", version: "5.1" },
  { name: "桑多涅",  region: "snezhnaya",  rarity: 5, pv: 368.3,  fav: 97.2, danmaku: 66.3, element: "冰", weapon: "双手剑", theme: "镜水析谬", desc: "愚人众执行官第七席「木偶」，以数理剖析事象的优雅淑女。", version: "6.7" },
  // 至冬 7.0 / 7.1 新角色
  { name: "奥黛塔",  region: "snezhnaya",  rarity: 5, pv: 268.9,  fav: 50.3, danmaku: 20.4, element: "冰", weapon: "单手剑", theme: "翾风回雪", desc: "至冬知名芭蕾舞者，于冰雪中绽放的凛冽之花，能为队伍提供星烁反应增伤的冰元素辅助角色。", version: "7.0" },
  { name: "阿罗夏",  region: "snezhnaya",  rarity: 4, pv: 96.8,  fav: 12.2, danmaku: 2.5, element: "雷", weapon: "长柄武器", theme: "疾掠弋缇", desc: "纵横于至冬雪原的「职业猎手」，能为队友提供治疗并持续造成雷元素攻击的辅助型角色。", version: "7.0" },
  { name: "薇斯纳",  region: "snezhnaya",  rarity: 5, pv: 420.1,  fav: 74.0, danmaku: 22.1, element: "风", weapon: "单手剑", theme: "雪宴之锋", desc: "「冬契军」司令官、女皇的锋刃，可造成星扩散反应伤害的风元素输出角色。", version: "7.1" },
  { name: "沃雅妮莎",  region: "snezhnaya",  rarity: 5, pv: 215.9,  fav: 42.5, danmaku: 17.4, element: "水", weapon: "法器", theme: "幽歌萦渊", desc: "科洛列夫茨基剧团的首席女高音，离群的水妖，在冻结和星扩散队伍中兼任治疗与辅助的水元素角色。", version: "7.1" },
  // 其他
  { name: "旅行者",  region: "other",  rarity: 5, pv: null,  fav: null, danmaku: null, element: "多元素", weapon: "单手剑", theme: "旅行者", desc: "穿越世界的旅者，在提瓦特大陆寻找失散的血亲。", version: "1.0" },
  { name: "旅行者·冰",  region: "other",  rarity: 5, pv: null,  fav: null, danmaku: null, element: "冰", weapon: "单手剑", theme: "旅行者", desc: "旅行者在至冬获得冰元素之力后的形态，7.0版本解锁。", version: "7.0" },
  { name: "埃洛伊",  region: "other",  rarity: 5, pv: 349.7,  fav: 16.2, danmaku: 9.2, element: "冰", weapon: "弓", theme: "异界来客", desc: "来自另一个世界的猎手，使用冰元素战斗的少女。", version: "2.1" },
  { name: "流浪者",  region: "other",  rarity: 5, pv: 1248.8,  fav: 206.5, danmaku: 46.9, element: "风", weapon: "法器", theme: "流浪的回响", desc: "抛弃神座的风元素行者，追寻自我的旅途。", version: "3.3" },
  { name: "丝柯克",  region: "other",  rarity: 5, pv: 499.9,  fav: 103.2, danmaku: 51.5, element: "冰", weapon: "单手剑", theme: "虚渊暗星", desc: "来自深渊的孤身女武者，达达利亚的武技导师。", version: "5.7" }
];

// ==================== 原神元素徽章（游戏原版素材，本地化） ====================
// 素材由 crawl_assets.py 从 enka.network 爬取到本地 assets/img/elements/，绕过 CORS/ORB
const ELEMENT_CDN_MAP = {
  '火': 'UI_Element_Fire.png',
  '水': 'UI_Element_Water.png',
  '冰': 'UI_Element_Ice.png',
  '雷': 'UI_Element_Electric.png',
  '风': 'UI_Element_Wind.png',
  '岩': 'UI_Element_Rock.png',
  '草': 'UI_Element_Grass.png',
  '多元素': 'UI_Element_Wind.png'
};
// 元素中文 → 英文（用于 SVG 兜底文件名）
const ELEMENT_EN_MAP = {
  '火': 'fire', '水': 'water', '冰': 'ice', '雷': 'electric',
  '风': 'wind', '岩': 'rock', '草': 'grass', '多元素': 'wind'
};
const CDN_BASE = 'assets/img/elements/';

// 生成游戏原版元素徽章（使用本地官方 PNG 素材，加载失败则隐藏）
function elementEmblem(element, size) {
  size = size || 28;
  const EC = (typeof ELEMENT_COLORS !== 'undefined') ? ELEMENT_COLORS : null;
  const color = (EC && EC[element]) || '#9B8E7B';
  const iconName = ELEMENT_CDN_MAP[element] || 'UI_Element_Wind.png';
  return `<img src="${CDN_BASE}${iconName}" class="ele-emblem-img" width="${size}" height="${size}" alt="${element}" style="filter:drop-shadow(0 0 4px ${color}44);" onerror="this.style.display='none'"/>`;
}

// 生成45°菱形元素指示器（游戏原版素材，加载失败则隐藏）
function elementDiamond(element, size) {
  size = size || 14;
  const EC = (typeof ELEMENT_COLORS !== 'undefined') ? ELEMENT_COLORS : null;
  const color = (EC && EC[element]) || '#9B8E7B';
  const iconName = ELEMENT_CDN_MAP[element] || 'UI_Element_Wind.png';
  return `<span class="ele-diamond" style="width:${size}px;height:${size}px;border-color:${color};">
    <span class="ele-diamond-inner" style="background:${color}22;"><img src="${CDN_BASE}${iconName}" width="${size}" height="${size}" style="opacity:0.8;" onerror="this.style.display='none';"/></span>
  </span>`;
}

// 元素配色（供地图、角色列表等复用）
// 排列顺序严格遵循原神游戏加载界面：火→水→冰→雷→风→岩→草
const ELEMENT_COLORS = {
  '火': '#FF6B6B',
  '水': '#4A90D9',
  '冰': '#7ED2F7',
  '雷': '#9B4AD9',
  '风': '#4AD9A0',
  '岩': '#D9A04A',
  '草': '#4AD94A',
  '多元素': '#D4C9B8'
};


// 角色地图坐标由 map.js 管理（基于 1000x850 SVG 坐标系）

/* ════════════════════════════════════════════════════════════════
 * STORY_TRACKS 剧情曲清单
 *   本表只登记曲名 / 地区 / 版本，不含任何指标字段。
 *   全部指标在渲染时由 getRealByName() 从 TRACK_REAL 读取实测值
 *   （网易云单曲评论数、B站「原神+曲名」相关视频播放量）；
 *   查不到实测值的曲目不计入任何统计与排名。
 *   数据对应官方发行 OST：
 *     「风与牧歌之城」、「皎月云间之梦」、「珍珠之歌」、
 *     「智妙明论之林」、「白露澈明之泉」、「炽烈的还魂诗」、「空月之歌」
 * ════════════════════════════════════════════════════════════════ */
// 剧情音乐
const STORY_TRACKS = [
  { name: "神女劈观",       region: "liyue",   version: "2.4" },
  { name: "轻涟",           region: "fontaine", version: "4.2" },
  { name: "岩壑之崩",       region: "liyue",   version: "1.5" },
  { name: "哀息之茧",       region: "inazuma",  version: "2.5" },
  { name: "大梦的曲调",     region: "sumeru",   version: "3.0" },
  { name: "咏歌与凯旋",     region: "fontaine", version: "4.3" },
  { name: "天穹的牧歌",     region: "mondstadt",version: "1.2" },
  { name: "炽烈的还魂诗",   region: "natlan",   version: "5.0" },
  { name: "空月之歌",       region: "nodkrai",  version: "6.0" },
  { name: "月之终曲",       region: "nodkrai",  version: "6.4" },
  { name: "北风凯歌",       region: "mondstadt",version: "6.4" },
  { name: "捕风的归客",     region: "mondstadt",version: "6.4" },
  { name: "千灵节序曲",     region: "fontaine", version: "6.7" },
  { name: "望月",           region: "nodkrai",  version: "6.7" },
  { name: "霜月降临",       region: "nodkrai",  version: "6.7" },
  { name: "无神怜爱的雪国", region: "snezhnaya", version: "7.0" },
  { name: "银昼寒光",       region: "snezhnaya", version: "7.0" },
  { name: "黑雪鹄的夜梦",   region: "snezhnaya", version: "7.0" },
  { name: "往冥府的安魂歌", region: "snezhnaya", version: "7.1" },
  { name: "琴弦呀琴弦",     region: "snezhnaya", version: "7.1" },
  { name: "愿逐月华照君明", region: "liyue",     version: "7.1" }
];

// 地区音乐（含版本信息）
/* ════════════════════════════════════════════════════════════════
 * REGION_TRACKS 地区音乐清单
 *   本表只登记曲名 / 版本，不含任何指标字段。
 *   指标一律来自 ALBUMS + TRACK_REAL 的实测值（getTracksByRegion），
 *   匹配不到专辑实测数据的曲目在页面上显示「暂无真实平台数据」。
 * ════════════════════════════════════════════════════════════════ */
const REGION_TRACKS = {
  mondstadt: [
    { name: "蒙德",       version: "1.0" },
    { name: "晨曦酒庄",   version: "1.0" },
    { name: "风起的思念", version: "1.2" },
    { name: "蒲公英的约定", version: "1.0" },
    { name: "龙脊雪山",   version: "1.2" },
    { name: "风与牧歌之城", version: "1.0" },
    { name: "北风凯歌",   version: "6.4" },
    { name: "捕风的归客", version: "6.4" },
    { name: "天穹的牧歌", version: "1.2" }
  ],
  liyue: [
    { name: "璃月",       version: "1.1" },
    { name: "杯中明月",   version: "1.1" },
    { name: "听书人",     version: "1.5" },
    { name: "神女劈观",   version: "2.4" },
    { name: "岩壑之崩",   version: "1.5" },
    { name: "天权为尊",   version: "1.1" },
    { name: "层岩巨渊",   version: "2.6" },
    { name: "海灯节",     version: "1.3" },
    { name: "愿逐月华照君明", version: "7.1" }
  ],
  inazuma: [
    { name: "稻妻",       version: "2.0" },
    { name: "寂远无妄之国", version: "2.0" },
    { name: "哀息之茧",   version: "2.5" },
    { name: "浮世之华",   version: "2.1" },
    { name: "雷电将军",   version: "2.1" },
    { name: "神里流",     version: "2.0" }
  ],
  sumeru: [
    { name: "须弥",       version: "3.0" },
    { name: "大梦的曲调", version: "3.0" },
    { name: "森林书",     version: "3.0" },
    { name: "沙海遗曲",   version: "3.1" },
    { name: "智慧之树",   version: "3.2" },
    { name: "须弥城",     version: "3.0" }
  ],
  fontaine: [
    { name: "枫丹",       version: "4.0" },
    { name: "轻涟",       version: "4.2" },
    { name: "咏歌与凯旋", version: "4.3" },
    { name: "水下华尔兹", version: "4.0" },
    { name: "审判庭",     version: "4.1" },
    { name: "梅洛彼得堡", version: "4.1" },
    { name: "千灵节序曲", version: "6.7" }
  ],
  natlan: [
    { name: "纳塔",       version: "5.0" },
    { name: "炽烈的还魂诗", version: "5.0" },
    { name: "部族之歌",   version: "5.0" },
    { name: "火山律动",   version: "5.0" }
  ],
  nodkrai: [
    { name: "挪德卡莱",   version: "6.0" },
    { name: "空月之歌",   version: "6.0" },
    { name: "霜月之子",   version: "6.0" },
    { name: "执灯人之誓", version: "6.0" },
    { name: "皮拉米达城", version: "6.0" },
    { name: "月之终曲",   version: "6.4" },
    { name: "虚海望",     version: "6.4" },
    { name: "魔女的花园", version: "6.4" },
    { name: "望月",       version: "6.7" },
    { name: "霜月降临",   version: "6.7" },
    { name: "杜南纳深坑", version: "6.7" },
    { name: "千灵节回响", version: "6.7" }
  ],
  snezhnaya: [
    { name: "至冬",       version: "1.0" },
    { name: "冰之女皇",   version: "1.0" },
    { name: "愚人众",     version: "1.1" },
    { name: "至冬城",     version: "1.0" },
    { name: "北国银行",   version: "1.1" },
    { name: "壁炉之家",   version: "5.1" },
    { name: "古兽冰原",   version: "7.0" },
    { name: "白桦雪葬地", version: "7.0" },
    { name: "永凝冻土",   version: "7.0" },
    { name: "焰羽谷",     version: "7.0" },
    { name: "霜殛寒峰",   version: "7.0" },
    { name: "夜隐晓至",   version: "7.0" },
    { name: "零露漙然",   version: "7.0" },
    { name: "往冥府的安魂歌", version: "7.1" },
    { name: "琴弦呀琴弦", version: "7.1" }
  ],
  other: [
    { name: "旅行者",     version: "1.0" },
    { name: "深渊",       version: "1.0" },
    { name: "异界来客",   version: "2.1" },
    { name: "流浪的回响", version: "3.3" },
    { name: "虚渊暗星",   version: "5.7" }
  ]
};

// 工具函数
const rColor = id => REGIONS.find(r => r.id === id)?.color || '#999';
const rName  = id => REGIONS.find(r => r.id === id)?.name  || id;
const rVer   = id => REGIONS.find(r => r.id === id)?.version || '';
const fmt    = n  => n >= 10000 ? (n/10000).toFixed(1)+'万' : n >= 1000 ? (n/1000).toFixed(1)+'k' : n+'';

const getElementClass = element => {
  // 火→水→冰→雷→风→岩→草
  const map = { '火': 'fire', '水': 'water', '冰': 'ice', '雷': 'electric', '风': 'wind', '岩': 'rock', '草': 'grass' };
  return map[element] || '';
};

const getWeaponClass = weapon => {
  const map = { '单手剑': 'sword', '双手剑': 'claymore', '长柄武器': 'polearm', '弓': 'bow', '法器': 'catalyst' };
  return map[weapon] || '';
};

// ==================== 武器类型图标（原神游戏原版素材，本地化） ====================
// 素材由 fetch_ui_assets.py 从 enka.network 爬取到本地 assets/img/deco/，绕过 CORS/ORB
// UI_ItemIcon_101~105 对应原神游戏内的五种武器类型图标
const WEAPON_ICON_MAP = {
  '单手剑': 'assets/img/deco/UI_ItemIcon_101.png',
  '双手剑': 'assets/img/deco/UI_ItemIcon_102.png',
  '长柄武器': 'assets/img/deco/UI_ItemIcon_103.png',
  '弓': 'assets/img/deco/UI_ItemIcon_104.png',
  '法器': 'assets/img/deco/UI_ItemIcon_105.png'
};

/**
 * 根据武器类型中文名返回其官方图标 URL
 * @param {string} weapon 武器类型（单手剑/双手剑/长柄武器/弓/法器）
 * @return {string} 官方 PNG 图标路径，无匹配返回 ''
 */
function getWeaponIconUrl(weapon) {
  return (WEAPON_ICON_MAP && WEAPON_ICON_MAP[weapon]) || '';
}

// ===== 安全渲染兼容（在 optimize.js 加载前提供基础实现） =====
window.safeRender = window.safeRender || function(containerId, renderFn, fallbackHtml) {
  try {
    renderFn();
  } catch (err) {
    console.error('[safeRender] 渲染失败:', err);
    if (containerId) {
      const container = typeof containerId === 'string' ? document.getElementById(containerId) : containerId;
      if (container) {
        container.innerHTML = fallbackHtml || `
          <div style="text-align:center;padding:48px 24px;color:var(--text-secondary);">
            <div style="font-size:18px;font-weight:600;color:var(--gold-light);margin-bottom:8px;">内容加载失败</div>
            <div style="font-size:13px;color:var(--text-tertiary);">${err.message || '未知错误'}</div>
          </div>`;
      }
    }
  }
};

// ==================== 官方音乐专辑数据（43张）· 严格真实性版 ====================
/* ════════════════════════════════════════════════════════════════
 * 【数据真实性承诺】
 *   ▸ 所有展示曲目均为网易云音乐 / B站两平台可直接搜索到的公开曲目，
 *     不存在任何自创、虚构的曲目标题。
 *   ▸ 曲目级指标仅保留三个真实可查值：
 *       · 网易云单曲评论总数（官方接口，TRACK_REAL.neteaseCmt）
 *       · 网易云单曲红心/收藏数（客户端 UI 显示值原文，TRACK_REAL.neteaseFav）
 *       · B站搜索中标题确实包含该曲名的最相关视频播放量（官方接口，TRACK_REAL.biliPlay；2026-11-11 全量严格复核）
 *     热度分 heatScore 由三者对数归一化加权（红心 0.3 / 评论 0.3 / 播放 0.4），
 *     红心按客户端标签下限值参与加权，缺失项按可用权重重新归一，三项皆无则不产出热度。
 *   ▸ 无法在平台上直接搜索到、或搜索结果不唯一无法核实的曲目，
 *     本文件**不展示、不填充任何数字**，一律留空（不估算、不捏造）。
 *   ▸ 每张专辑 / 每首曲目 均附带网易云音乐 / B站搜索直达链接，
 *     人工逐条核对用时 < 10 秒。
 *
 * 【字段说明】
 *   专辑级：id / name / type / region / trackCount / releaseDate / version
 *          / desc / notice（如有）/ neteaseUrl / bilibiliUrl
 *   曲目级（仅保留可直接核实的公开曲目）：
 *          name / ncmId（→ TRACK_REAL 查真实评论数与播放量）
 *          / neteaseUrl / bilibiliUrl
 *   真实指标存放于 TRACK_REAL（按 ncmId 索引）与 TRACK_EXTRA（按曲名索引），
 *   由 tools/crawl_real.py · tools/crawl_extra.py 爬取生成。
 * ════════════════════════════════════════════════════════════════ */
(function () {
  window._albumSearch = {
    neteaseAlbum: function (n) { return 'https://music.163.com/#/search/m/?s=' + encodeURIComponent(n + ' 原神 OST') + '&type=10'; },
    bilibiliAlb:  function (n) { return 'https://search.bilibili.com/all?keyword=' + encodeURIComponent('原神 ' + n + ' OST PV') + '&order=click'; },
    neteaseTrack: function (t, a) { return 'https://music.163.com/#/search/m/?s=' + encodeURIComponent(t + ' ' + (a||'原神')) + '&type=1'; },
    bilibiliTrk:  function (t)    { return 'https://search.bilibili.com/all?keyword=' + encodeURIComponent('原神 ' + t) + '&order=click'; },
    hint: function (t, a) { return '打开网易云 → 搜索"' + (a||'原神') + ' ' + t + '" → 评论区评论数即可直接比对（约10秒）'; }
  };
})();

const ALBUMS = [
  // ===== 朔望凝待之庭（ep）=====
  { id:"983714228", name:"原神-朔望凝待之庭 Where Roads Are Pledged to Cross", type:"ep", region:"nodkrai", trackCount:73, releaseDate:"2026-03-10", version:"6.5",
    neteaseUrl:"https://music.163.com/#/album?id=366066868",
    neteaseAlbumId:"366066868",
    desc:"《原神》第二张挪德卡莱篇OST《朔望凝待之庭 Where Roads Are Pledged to Cross》正式上线，专辑分为《霜尽春归 Nordic Spring》、《早至的黎明 Tidig Gryning》与《未亡者的悼亡 Requiem for the Living》3张分碟，共收录73首由HOYO-MiX音乐团队为《原神》挪德卡莱地区创作的原声音乐",
    tracks:[
      {name:"誓勇之心 Brave Vow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780004", ncmId:"3358780004", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=誓勇之心 Brave Vow 原神&order=click"},
      {name:"边地的守望者 The Watcher by the Edge", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780005", ncmId:"3358780005", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=边地的守望者 The Watcher b 原神&order=click"},
      {name:"幽灯所及之崖 Glimmer's End", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780006", ncmId:"3358780006", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽灯所及之崖 Glimmer's End 原神&order=click"},
      {name:"名为灯塔的希望 The Light We Call Hope", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780007", ncmId:"3358780007", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=名为灯塔的希望 The Light We 原神&order=click"},
      {name:"冬临之夜,灯临之夜 When Winter Arrives, When Light Rises", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358779439", ncmId:"3358779439", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冬临之夜,灯临之夜 When Winte 原神&order=click"},
      {name:"柔月下的暗鸦 Raven Beneath the Tender Moon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780008", ncmId:"3358780008", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=柔月下的暗鸦 Raven Beneath 原神&order=click"},
      {name:"无忧之眠 Where Dreams Rest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780009", ncmId:"3358780009", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无忧之眠 Where Dreams Re 原神&order=click"},
      {name:"泊船入梦 Moored in Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780010", ncmId:"3358780010", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=泊船入梦 Moored in Dream 原神&order=click"},
      {name:"茶会之余 After Tea Party", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358779440", ncmId:"3358779440", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=茶会之余 After Tea Party 原神&order=click"},
      {name:"仙境的夜想 Seelieland Nocturne", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780011", ncmId:"3358780011", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=仙境的夜想 Seelieland Noc 原神&order=click"},
      {name:"深宵未明 Nox alta malum stat", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358779441", ncmId:"3358779441", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深宵未明 Nox alta malum  原神&order=click"},
      {name:"正如彼所见证 Vidi quae ille viderat", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358779442", ncmId:"3358779442", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=正如彼所见证 Vidi quae ill 原神&order=click"},
      {name:"放逐者的吟咏 Forsaken Hymn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780012", ncmId:"3358780012", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=放逐者的吟咏 Forsaken Hymn 原神&order=click"},
      {name:"暮月雨时 Of Longing Rain and Moon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780013", ncmId:"3358780013", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮月雨时 Of Longing Rain 原神&order=click"},
      {name:"晨昏杂咏 Jahr und Tag", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358779443", ncmId:"3358779443", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晨昏杂咏 Jahr und Tag 原神&order=click"},
      {name:"浪游之夜 Wandrers Nachtlied", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358779444", ncmId:"3358779444", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浪游之夜 Wandrers Nachtl 原神&order=click"},
      {name:"牧歌如梦 Traumhafte Pastorale", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780014", ncmId:"3358780014", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=牧歌如梦 Traumhafte Past 原神&order=click"},
      {name:"朔风渐明 Der Morgen aller", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780015", ncmId:"3358780015", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=朔风渐明 Der Morgen alle 原神&order=click"},
      {name:"西风之歌 Das Favoniuslied", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358780016", ncmId:"3358780016", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=西风之歌 Das Favoniuslie 原神&order=click"},
      {name:"曦光碎影 Shattered Dawn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787316", ncmId:"3358787316", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=曦光碎影 Shattered Dawn 原神&order=click"},
      {name:"晨钟初祷 Bell at First Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787317", ncmId:"3358787317", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晨钟初祷 Bell at First L 原神&order=click"},
      {name:"颂予边地的日光 Sunlit Hymn for the Margins", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787318", ncmId:"3358787318", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=颂予边地的日光 Sunlit Hymn  原神&order=click"},
      {name:"枯叶飞旋 Withered Waltz", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787319", ncmId:"3358787319", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=枯叶飞旋 Withered Waltz 原神&order=click"},
      {name:"众人炬火之焰 Torches Together", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787320", ncmId:"3358787320", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=众人炬火之焰 Torches Toget 原神&order=click"},
      {name:"雾乡之誓 Oath of the Mist", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787321", ncmId:"3358787321", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雾乡之誓 Oath of the Mis 原神&order=click"},
      {name:"遥遥明夜之途 To the Glowing Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788978", ncmId:"3358788978", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遥遥明夜之途 To the Glowin 原神&order=click"},
      {name:"崖上薄暮 Gloaming on the Cliff", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788979", ncmId:"3358788979", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=崖上薄暮 Gloaming on the 原神&order=click"},
      {name:"朔风流月之拥 Winter's Hold, Silver Cold", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787322", ncmId:"3358787322", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=朔风流月之拥 Winter's Hold 原神&order=click"},
      {name:"谧银铃歌 Soft Silver Song", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788980", ncmId:"3358788980", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=谧银铃歌 Soft Silver Son 原神&order=click"},
      {name:"露水与沉夜 Where Dewdrops Sleep in Endless Deep", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788981", ncmId:"3358788981", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=露水与沉夜 Where Dewdrops 原神&order=click"},
      {name:"极北的余音 Echoes of the Utmost North", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788982", ncmId:"3358788982", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=极北的余音 Echoes of the  原神&order=click"},
      {name:"苦厄荒途 The Forlorn Trek of Suffering", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787323", ncmId:"3358787323", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苦厄荒途 The Forlorn Tre 原神&order=click"},
      {name:"噬身的魔魇 The Soul-Devouring Nightmare", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788983", ncmId:"3358788983", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=噬身的魔魇 The Soul-Devou 原神&order=click"},
      {name:"灯影之外 Beyond the Reach of Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788984", ncmId:"3358788984", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灯影之外 Beyond the Reac 原神&order=click"},
      {name:"战歌吟唱时 When War Songs Rise", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788985", ncmId:"3358788985", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=战歌吟唱时 When War Songs 原神&order=click"},
      {name:"亡者的行进 March of the Draugr", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787324", ncmId:"3358787324", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=亡者的行进 March of the D 原神&order=click"},
      {name:"噩梦的预兆 Presage of the Devouring Slumber", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787325", ncmId:"3358787325", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=噩梦的预兆 Presage of the 原神&order=click"},
      {name:"陌路遗踪 A Stranger Rode, One Fine Day", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787326", ncmId:"3358787326", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=陌路遗踪 A Stranger Rode 原神&order=click"},
      {name:"弃坠者的孤旅 Lonesome Road Blues", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787327", ncmId:"3358787327", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=弃坠者的孤旅 Lonesome Road 原神&order=click"},
      {name:"匣中魍魉 The Entombed Phantasms", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787328", ncmId:"3358787328", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=匣中魍魉 The Entombed Ph 原神&order=click"},
      {name:"与残月同沉 Into the Abyss With the Moon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787329", ncmId:"3358787329", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=与残月同沉 Into the Abyss 原神&order=click"},
      {name:"命运不曾允诺 Fatum Nihil Promisit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787330", ncmId:"3358787330", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=命运不曾允诺 Fatum Nihil P 原神&order=click"},
      {name:"校准实验中 Calibration in Progress", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788986", ncmId:"3358788986", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=校准实验中 Calibration in 原神&order=click"},
      {name:"似纱月光的愁绪 Moonlight, Wistfully Shed", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787331", ncmId:"3358787331", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=似纱月光的愁绪 Moonlight, W 原神&order=click"},
      {name:"共襄馀庆之刻 A Moment of Mirth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787332", ncmId:"3358787332", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=共襄馀庆之刻 A Moment of M 原神&order=click"},
      {name:"垂悬的傀丝 Threads Bound in Silence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787333", ncmId:"3358787333", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=垂悬的傀丝 Threads Bound  原神&order=click"},
      {name:"魔女的奇思遐想 Glint of Unseen Truth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787334", ncmId:"3358787334", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=魔女的奇思遐想 Glint of Uns 原神&order=click"},
      {name:"如生之不竭 Life Is Inexhaustible", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787335", ncmId:"3358787335", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如生之不竭 Life Is Inexha 原神&order=click"},
      {name:"万千星火的欢宴 With Zealous Passion We Rejoice", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788987", ncmId:"3358788987", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=万千星火的欢宴 With Zealous 原神&order=click"},
      {name:"月光的赞美诗 Moonlight's Serene Benediction", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787336", ncmId:"3358787336", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月光的赞美诗 Moonlight's S 原神&order=click"},
      {name:"月之谜,月之梦 Enigma in the Lunar Cradle", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788988", ncmId:"3358788988", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月之谜,月之梦 Enigma in th 原神&order=click"},
      {name:"月墟尘往 The Moon's Veiled Reverie", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787337", ncmId:"3358787337", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月墟尘往 The Moon's Veil 原神&order=click"},
      {name:"奇械的追忆 Du cote de chez Alain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787338", ncmId:"3358787338", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=奇械的追忆 Du cote de che 原神&order=click"},
      {name:"三有虚妄 Threefold Falsehood", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358787339", ncmId:"3358787339", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=三有虚妄 Threefold False 原神&order=click"},
      {name:"四不可说 Four Unspeakables", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358788989", ncmId:"3358788989", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=四不可说 Four Unspeakabl 原神&order=click"},
      {name:"行狩遗伤 Scars of the Hunt", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807389", ncmId:"3358807389", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=行狩遗伤 Scars of the Hu 原神&order=click"},
      {name:"流浪人的夜歌 A Drifter's Night Song", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807390", ncmId:"3358807390", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流浪人的夜歌 A Drifter's N 原神&order=click"},
      {name:"月尽天明 Do tagte ez", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358806547", ncmId:"3358806547", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月尽天明 Do tagte ez 原神&order=click"},
      {name:"无救的垂怜 Irredeemable Mercy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807391", ncmId:"3358807391", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无救的垂怜 Irredeemable M 原神&order=click"},
      {name:"谧息的片缕 Slivers of Silver", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807392", ncmId:"3358807392", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=谧息的片缕 Slivers of Sil 原神&order=click"},
      {name:"纺予你的道路 Song of the Open Road", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807393", ncmId:"3358807393", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=纺予你的道路 Song of the O 原神&order=click"},
      {name:"祈月将升 Moonrise Prayer", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807394", ncmId:"3358807394", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=祈月将升 Moonrise Prayer 原神&order=click"},
      {name:"寂落的约定 Unpromised Promise", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807395", ncmId:"3358807395", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寂落的约定 Unpromised Pro 原神&order=click"},
      {name:"无始无明 Incomplete Ignorance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807396", ncmId:"3358807396", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无始无明 Incomplete Igno 原神&order=click"},
      {name:"泪水、圣徒、谢幕 Aenigmata de larmes, de saints et d'adieux", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358806548", ncmId:"3358806548", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=泪水、圣徒、谢幕 Aenigmata d 原神&order=click"},
      {name:"衔枝的归途 Branches They Bore Homeward", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358806549", ncmId:"3358806549", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=衔枝的归途 Branches They  原神&order=click"},
      {name:"妄尽还源 Fall of Falsehood", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807397", ncmId:"3358807397", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=妄尽还源 Fall of Falseho 原神&order=click"},
      {name:"启明的祀奉 Heosphoros Hymn to Helel", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358806550", ncmId:"3358806550", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=启明的祀奉 Heosphoros Hym 原神&order=click"},
      {name:"不虞之隙 Ain't That a Hole in the Boat", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807398", ncmId:"3358807398", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不虞之隙 Ain't That a Ho 原神&order=click"},
      {name:"月失星散 Of Lost Moon and Drifting Stars", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358806551", ncmId:"3358806551", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月失星散 Of Lost Moon an 原神&order=click"},
      {name:"未至的报赎 Redemptio Numquam Adventura", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358806552", ncmId:"3358806552", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未至的报赎 Redemptio Numq 原神&order=click"},
      {name:"七见断灭智论抄 Prajnaparamitopadesa to Quell Seven Calamities", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358807399", ncmId:"3358807399", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=七见断灭智论抄 Prajnaparami 原神&order=click"},
      {name:"白鸽之诗 Columbina's Poem", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3358806553", ncmId:"3358806553", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白鸽之诗 Columbina's Poe 原神&order=click"},
    ]
  },
  // ===== 霄灯映明月（ep）=====
  { id:"592073102", name:"原神-霄灯映明月 When Lanterns Echo the Moon", type:"ep", region:"liyue", trackCount:9, releaseDate:"2026-02-05", version:"6.4",
    neteaseUrl:"https://music.163.com/#/album?id=361470462",
    neteaseAlbumId:"361470462",
    desc:"《原神》游戏原声EP专辑「霄灯映明月 When Lanterns Echo the Moon」正式上线，共收录9首由HOYO-MiX音乐团队为《原神》月之四版本海灯节活动以及角色兹白创作的相关原声音乐",
    tracks:[
      {name:"野马尘埃 Floating Mist", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3348141934", ncmId:"3348141934", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=野马尘埃 Floating Mist 原神&order=click"},
      {name:"烂柯胥梦 A Dream Within a Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3348141935", ncmId:"3348141935", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烂柯胥梦 A Dream Within  原神&order=click"},
      {name:"灯月如故 Everlasting Dawn at Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3348140476", ncmId:"3348140476", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灯月如故 Everlasting Daw 原神&order=click"},
      {name:"月照灯影阑珊处 Lanterns in the Moonlit Twilight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3348141936", ncmId:"3348141936", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月照灯影阑珊处 Lanterns in  原神&order=click"},
      {name:"云楼烟霭月斜白 The Hazy Moon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3348141937", ncmId:"3348141937", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=云楼烟霭月斜白 The Hazy Moo 原神&order=click"},
      {name:"朏魄光映处 Crescent Gildeth the Dark", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3348140477", ncmId:"3348140477", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=朏魄光映处 Crescent Gilde 原神&order=click"},
      {name:"詹诸张幕遮银阙 The Moon's Mist-Woven Veil", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3348141938", ncmId:"3348141938", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=詹诸张幕遮银阙 The Moon's M 原神&order=click"},
      {name:"银花玉鉴逐人来 Where Tender Night Embraceth Thee", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3348141939", ncmId:"3348141939", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=银花玉鉴逐人来 Where Tender 原神&order=click"},
      {name:"一宵岁起明日新 A Bright, Fresh Year", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3348141940", ncmId:"3348141940", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=一宵岁起明日新 A Bright, Fr 原神&order=click"},
    ]
  },
  // ===== 闪耀的群星6（character）=====
  { id:"354066776", name:"原神-闪耀的群星6 The Stellar Moments Vol. 6", type:"character", region:null, trackCount:30, releaseDate:"2026-01-15", version:"6.3",
    neteaseUrl:"https://music.163.com/#/album?id=358962225",
    neteaseAlbumId:"358962225",
    desc:"《原神》第六张角色主题OST「闪耀的群星6 The Stellar Moments Vol. 6」正式上线，共收录30首由HOYO-MiX音乐团队为《原神》游戏角色创作的原声音乐",
    tracks:[
      {name:"环佩琳琅 Chiming Jade", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052369", ncmId:"3341052369", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=环佩琳琅 Chiming Jade 原神&order=click"},
      {name:"梦的彼方 In Your Vision, or in None", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052370", ncmId:"3341052370", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=梦的彼方 In Your Vision, 原神&order=click"},
      {name:"九十八随眠观 Tales From the Ninety-Eight-Nights", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052371", ncmId:"3341052371", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=九十八随眠观 Tales From th 原神&order=click"},
      {name:"健体之诲 Fitness Lesson", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052372", ncmId:"3341052372", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=健体之诲 Fitness Lesson 原神&order=click"},
      {name:"勇气的飨宴 The Feast of Valor", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052373", ncmId:"3341052373", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=勇气的飨宴 The Feast of V 原神&order=click"},
      {name:"飒勇的豪斗 Valiant Duel", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051481", ncmId:"3341051481", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=飒勇的豪斗 Valiant Duel 原神&order=click"},
      {name:"祛疾的清风 Healing Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051482", ncmId:"3341051482", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=祛疾的清风 Healing Breeze 原神&order=click"},
      {name:"蛋糕上的樱桃 La cerise sur le gateau", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052374", ncmId:"3341052374", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蛋糕上的樱桃 La cerise sur 原神&order=click"},
      {name:"五味交响 La complexe symphonie en cuisine", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052375", ncmId:"3341052375", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=五味交响 La complexe sym 原神&order=click"},
      {name:"风拂水留痕 The Wind-Woven Poem Upon the Waters", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052376", ncmId:"3341052376", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风拂水留痕 The Wind-Woven 原神&order=click"},
      {name:"死生的终点 Where the Current Flows into Eternity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051483", ncmId:"3341051483", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=死生的终点 Where the Curr 原神&order=click"},
      {name:"亘古的极星 A Star to Every Wandering Bark", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051484", ncmId:"3341051484", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=亘古的极星 A Star to Ever 原神&order=click"},
      {name:"霓夜连踡 Ceaseless Banquet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052377", ncmId:"3341052377", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=霓夜连踡 Ceaseless Banqu 原神&order=click"},
      {name:"陋巷间的乐园 The Way to Elysium", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052378", ncmId:"3341052378", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=陋巷间的乐园 The Way to El 原神&order=click"},
      {name:"明晨，明晨 Goodbye, or Another Tomorrow of Chue'q Chik", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051485", ncmId:"3341051485", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=明晨，明晨 Goodbye, or An 原神&order=click"},
      {name:"山椒与梭鱼之战 War With Pepper and Fish", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052379", ncmId:"3341052379", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山椒与梭鱼之战 War With Pep 原神&order=click"},
      {name:"巧思暇逸 Ingenious Trip", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051486", ncmId:"3341051486", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=巧思暇逸 Ingenious Trip 原神&order=click"},
      {name:"若月尚未升起 Del Nepatekejusio Menulio", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052380", ncmId:"3341052380", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=若月尚未升起 Del Nepatekej 原神&order=click"},
      {name:"银雪与圣林的回舞 Lumipyhaemetsaen Polkka", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052381", ncmId:"3341052381", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=银雪与圣林的回舞 Lumipyhaeme 原神&order=click"},
      {name:"夤夜秘话 Anekdota en Nyktí", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052382", ncmId:"3341052382", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夤夜秘话 Anekdota en Nyk 原神&order=click"},
      {name:"逝往苍焰 Entombed in Pale Fire", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052383", ncmId:"3341052383", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=逝往苍焰 Entombed in Pal 原神&order=click"},
      {name:"织秘之觅 Sewing Sacred Secrets", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051487", ncmId:"3341051487", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=织秘之觅 Sewing Sacred S 原神&order=click"},
      {name:"热砂的倦戏 Machination of Mehenet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051488", ncmId:"3341051488", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=热砂的倦戏 Machination of 原神&order=click"},
      {name:"互助方案！ For Your Cash Only", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051489", ncmId:"3341051489", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=互助方案！ For Your Cash  原神&order=click"},
      {name:"未尽的心语 Unwritten Stories", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052384", ncmId:"3341052384", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未尽的心语 Unwritten Stor 原神&order=click"},
      {name:"完遂的美梦 Summa Perfectionis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051490", ncmId:"3341051490", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=完遂的美梦 Summa Perfecti 原神&order=click"},
      {name:"晴云似絮 Soft as Willow Down", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052385", ncmId:"3341052385", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晴云似絮 Soft as Willow  原神&order=click"},
      {name:"终宴不知疲 We Shall Sing All Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341051491", ncmId:"3341051491", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=终宴不知疲 We Shall Sing  原神&order=click"},
      {name:"别夜寻月 Catching the Glow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052386", ncmId:"3341052386", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=别夜寻月 Catching the Gl 原神&order=click"},
      {name:"献向镜水的月光 Song to the Mirrored Moon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3341052387", ncmId:"3341052387", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=献向镜水的月光 Song to the  原神&order=click"},
    ]
  },
  // ===== 幽暮衬映之月（scene）=====
  { id:"197166599", name:"原神-幽暮衬映之月 Outside It Is Growing Dark", type:"scene", region:"nodkrai", trackCount:97, releaseDate:"2025-10-14", version:"6.0",
    neteaseUrl:"https://music.163.com/#/album?id=288635756",
    neteaseAlbumId:"288635756",
    desc:"《原神》挪德卡莱篇OST《幽暮衬映之月 Outside It Is Growing Dark》正式上线，专辑分为《霭空下的宁处 Peace Dropping from The Veils of The Moonlight》、《近乡夜话 Evenings on a Farm Near Nasha》与《黑昼与白夜的先声 Svart eller vitt》3张分碟，共收录97首由HOYO-MiX音乐团队为《原神》挪德卡莱地区创作的原声音乐",
    tracks:[
      {name:"挪德卡莱 Nod-Krai", popularity:58, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019200", ncmId:"2756019200", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=挪德卡莱 Nod-Krai 原神&order=click"},
      {name:"繁沸之港 The Bustling Port Market", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019201", ncmId:"2756019201", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=繁沸之港 The Bustling Po 原神&order=click"},
      {name:"银鸥的回旋 Tourdion of Silver Seagulls", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019202", ncmId:"2756019202", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=银鸥的回旋 Tourdion of Si 原神&order=click"},
      {name:"船歌优稳 Sea Shanties Resounding", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018746", ncmId:"2756018746", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=船歌优稳 Sea Shanties Re 原神&order=click"},
      {name:"冀求之意 Desire's Intent", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019203", ncmId:"2756019203", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冀求之意 Desire's Intent 原神&order=click"},
      {name:"飞觥走斝 Terms of Accord", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018747", ncmId:"2756018747", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=飞觥走斝 Terms of Accord 原神&order=click"},
      {name:"海舶归港 Homecoming to Port", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019204", ncmId:"2756019204", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海舶归港 Homecoming to P 原神&order=click"},
      {name:"白夜洇润 Unfurling Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018748", ncmId:"2756018748", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白夜洇润 Unfurling Night 原神&order=click"},
      {name:"静伫的海峤 The Still Sea-Cliff", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018749", ncmId:"2756018749", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静伫的海峤 The Still Sea- 原神&order=click"},
      {name:"飘曳的眠梦 The Swinging Motion of the Hulls", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019205", ncmId:"2756019205", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=飘曳的眠梦 The Swinging M 原神&order=click"},
      {name:"浮槃与蓝穹的秘话 Shetau of Tulaytullah and Pushpavatika", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018750", ncmId:"2756018750", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浮槃与蓝穹的秘话 Shetau of T 原神&order=click"},
      {name:"闲饮酣适 A Carefree Cup", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019206", ncmId:"2756019206", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=闲饮酣适 A Carefree Cup 原神&order=click"},
      {name:"锤砧间的音符 Notes From Striking the Anvil", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019207", ncmId:"2756019207", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=锤砧间的音符 Notes From St 原神&order=click"},
      {name:"暂刻的时光 A Borrowed Hour", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018752", ncmId:"2756018752", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暂刻的时光 A Borrowed Hou 原神&order=click"},
      {name:"夜阑安暇时 At Ease Near Night's End", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019208", ncmId:"2756019208", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夜阑安暇时 At Ease Near N 原神&order=click"},
      {name:"向晚的丘甸 Fields After Dusk", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019209", ncmId:"2756019209", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=向晚的丘甸 Fields After D 原神&order=click"},
      {name:"初焙的恬脆 Fresh Baked Egg Rolls", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019210", ncmId:"2756019210", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=初焙的恬脆 Fresh Baked Eg 原神&order=click"},
      {name:"诗境所蕴的旧事 Old Tales Inscribed in Verse", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019211", ncmId:"2756019211", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=诗境所蕴的旧事 Old Tales In 原神&order=click"},
      {name:"湖色映蓝 Lakelight Turquoise", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019212", ncmId:"2756019212", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=湖色映蓝 Lakelight Turqu 原神&order=click"},
      {name:"谧宁如镜水 Reflections in a Timeless Calm", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018753", ncmId:"2756018753", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=谧宁如镜水 Reflections in 原神&order=click"},
      {name:"鳞光倏烁 Shimmering Water Like Flickering Souls", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019213", ncmId:"2756019213", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鳞光倏烁 Shimmering Wate 原神&order=click"},
      {name:"幽芒驻息 Where the Wandering Ones Rest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019214", ncmId:"2756019214", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽芒驻息 Where the Wande 原神&order=click"},
      {name:"新月的摇篮曲（其一）：伴月同眠 Lullaby of the New Moon (I): Somnias a Luna", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019215", ncmId:"2756019215", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=新月的摇篮曲（其一）：伴月同眠 Lull 原神&order=click"},
      {name:"新月的摇篮曲（其二）：宵晖下的笑颜 Lullaby of the New Moon (II): Lucens ut risus", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018754", ncmId:"2756018754", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=新月的摇篮曲（其二）：宵晖下的笑颜 Lu 原神&order=click"},
      {name:"新月的摇篮曲（其三）：眉间落英 Lullaby of the New Moon (III): Petala ceciderunt", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018755", ncmId:"2756018755", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=新月的摇篮曲（其三）：眉间落英 Lull 原神&order=click"},
      {name:"遥月孤清 The Distant Moon Sits Alone", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018756", ncmId:"2756018756", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遥月孤清 The Distant Moo 原神&order=click"},
      {name:"近月赞咏 Hymn to the Moon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018757", ncmId:"2756018757", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=近月赞咏 Hymn to the Moo 原神&order=click"},
      {name:"皎亮的边野 The Bright Frontier Land", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019216", ncmId:"2756019216", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=皎亮的边野 The Bright Fro 原神&order=click"},
      {name:"蒙泽的遐裔 Ancient Heirs of Grace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018758", ncmId:"2756018758", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蒙泽的遐裔 Ancient Heirs  原神&order=click"},
      {name:"清辉下的参礼 Rite Beneath the Radiance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018759", ncmId:"2756018759", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清辉下的参礼 Rite Beneath  原神&order=click"},
      {name:"仰月所昭之路 The Path That the Moon Reveals", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019217", ncmId:"2756019217", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=仰月所昭之路 The Path That 原神&order=click"},
      {name:"曦光所引 Led by Lucent GuIda Elinance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019218", ncmId:"2756019218", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=曦光所引 Led by Lucent G 原神&order=click"},
      {name:"涉行之刻 Wading in Hazy Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018760", ncmId:"2756018760", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=涉行之刻 Wading in Hazy  原神&order=click"},
      {name:"晚祷的铃歌 Dzwony na nieszpory", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018761", ncmId:"2756018761", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晚祷的铃歌 Dzwony na nies 原神&order=click"},
      {name:"风中的军垒 The Redoubt Amidst the Frigid Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018762", ncmId:"2756018762", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风中的军垒 The Redoubt Am 原神&order=click"},
      {name:"升于陨圮 Raised on Fallen Meteorites", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019219", ncmId:"2756019219", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=升于陨圮 Raised on Falle 原神&order=click"},
      {name:"冬霰锐冽 Keen as Winter Hail", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018763", ncmId:"2756018763", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冬霰锐冽 Keen as Winter  原神&order=click"},
      {name:"戒禁之域 The Forbidding Ground", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019220", ncmId:"2756019220", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=戒禁之域 The Forbidding  原神&order=click"},
      {name:"初霜涓涟 Whimpering Morningfrost", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018764", ncmId:"2756018764", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=初霜涓涟 Whimpering Morn 原神&order=click"},
      {name:"列岛的晓风 Dawn Breeze of Lempoinen", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019221", ncmId:"2756019221", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=列岛的晓风 Dawn Breeze of 原神&order=click"},
      {name:"萦思随白帆 Sails Set With Eagerness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019222", ncmId:"2756019222", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=萦思随白帆 Sails Set With 原神&order=click"},
      {name:"寒涌的伫望 Foresighting From the Frigid Shore", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019223", ncmId:"2756019223", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寒涌的伫望 Foresighting F 原神&order=click"},
      {name:"岬石与细浪之舞 Hopak of Cape and Wave", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018765", ncmId:"2756018765", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=岬石与细浪之舞 Hopak of Cap 原神&order=click"},
      {name:"滨海拂风 Whirling Out and Over", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018766", ncmId:"2756018766", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=滨海拂风 Whirling Out an 原神&order=click"},
      {name:"夕景伴归途 Rising When Night Falls", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019224", ncmId:"2756019224", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夕景伴归途 Rising When Ni 原神&order=click"},
      {name:"雨月夜想 Mayskaya Noch'", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018767", ncmId:"2756018767", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雨月夜想 Mayskaya Noch' 原神&order=click"},
      {name:"苔骨的寒籁 Where the Cricket Sings", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756019225", ncmId:"2756019225", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苔骨的寒籁 Where the Cric 原神&order=click"},
      {name:"游步欣愉 Gladsome Ramble", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018768", ncmId:"2756018768", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=游步欣愉 Gladsome Ramble 原神&order=click"},
      {name:"愁绪谧息 Sorrows Calmed", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018769", ncmId:"2756018769", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=愁绪谧息 Sorrows Calmed 原神&order=click"},
      {name:"牵梦的别绪 Dreams of Joy Departed", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756018770", ncmId:"2756018770", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=牵梦的别绪 Dreams of Joy  原神&order=click"},
      {name:"自外而至 From Beyond", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034884", ncmId:"2756034884", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=自外而至 From Beyond 原神&order=click"},
      {name:"荩草之途 Loafing on the Grass", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034885", ncmId:"2756034885", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荩草之途 Loafing on the  原神&order=click"},
      {name:"暮雨的沫痕 Vestige of Hurtling Foam", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036507", ncmId:"2756036507", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮雨的沫痕 Vestige of Hur 原神&order=click"},
      {name:"壤土下的安居 Cozy Home Underground", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036508", ncmId:"2756036508", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=壤土下的安居 Cozy Home Und 原神&order=click"},
      {name:"未然的乐土 Half-Finished Heaven", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036509", ncmId:"2756036509", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未然的乐土 Half-Finished  原神&order=click"},
      {name:"述往心的霜盏 Tells of the Frost-Lamp in One's Heart", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034886", ncmId:"2756034886", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=述往心的霜盏 Tells of the  原神&order=click"},
      {name:"白桦与清水之梦 Dream of Birch and Pellucid Water", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036510", ncmId:"2756036510", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白桦与清水之梦 Dream of Bir 原神&order=click"},
      {name:"雾乡哀语 Sariola's Threnody", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034887", ncmId:"2756034887", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雾乡哀语 Sariola's Thren 原神&order=click"},
      {name:"咏月者的谎言 A Lie of Aila", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036511", ncmId:"2756036511", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=咏月者的谎言 A Lie of Aila 原神&order=click"},
      {name:"荒落的祀歌 Vessel for Prayer", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036512", ncmId:"2756036512", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荒落的祀歌 Vessel for Pra 原神&order=click"},
      {name:"绿丘焕然 A Green Hill Remade", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036513", ncmId:"2756036513", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绿丘焕然 A Green Hill Re 原神&order=click"},
      {name:"风挟的预兆 Omens Brought On the Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034888", ncmId:"2756034888", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风挟的预兆 Omens Brought  原神&order=click"},
      {name:"石下暗涌 Darkness Surges Beneath the Stone", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036514", ncmId:"2756036514", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=石下暗涌 Darkness Surges 原神&order=click"},
      {name:"如霞的盐沼 Rosy Marshland", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034889", ncmId:"2756034889", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如霞的盐沼 Rosy Marshland 原神&order=click"},
      {name:"澈夜低徊 Wandering Through the Starry Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036515", ncmId:"2756036515", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=澈夜低徊 Wandering Throu 原神&order=click"},
      {name:"煦寒的惦念 Warm Remembrance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036516", ncmId:"2756036516", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=煦寒的惦念 Warm Remembran 原神&order=click"},
      {name:"驻息的孤影 The Solitary Silhouette", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034890", ncmId:"2756034890", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=驻息的孤影 The Solitary S 原神&order=click"},
      {name:"哀茕如霭 Grief Spreading Like Haze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034891", ncmId:"2756034891", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=哀茕如霭 Grief Spreading 原神&order=click"},
      {name:"海蚀的幽廊 Sea-Gnawed Hollow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034892", ncmId:"2756034892", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海蚀的幽廊 Sea-Gnawed Hol 原神&order=click"},
      {name:"深岩隐歌 Secrets Cast in a Deep Cave", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034893", ncmId:"2756034893", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深岩隐歌 Secrets Cast in 原神&order=click"},
      {name:"千湖与月的秘径 Kuunsilta of Thousand Lakes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034894", ncmId:"2756034894", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=千湖与月的秘径 Kuunsilta of 原神&order=click"},
      {name:"死荫的黯色 The Perilous Fog", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036517", ncmId:"2756036517", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=死荫的黯色 The Perilous F 原神&order=click"},
      {name:"圣仪默示之所 Hint From the Moonshadow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034895", ncmId:"2756034895", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=圣仪默示之所 Hint From the 原神&order=click"},
      {name:"空待的重逢 Votum Awaited in Vain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034896", ncmId:"2756034896", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空待的重逢 Votum Awaited  原神&order=click"},
      {name:"纤辉之纺 The Gleaming Thread", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034897", ncmId:"2756034897", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=纤辉之纺 The Gleaming Th 原神&order=click"},
      {name:"皎晶澄凝 Dalliance of Crystal Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036518", ncmId:"2756036518", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=皎晶澄凝 Dalliance of Cr 原神&order=click"},
      {name:"惶悚的灼念 Dreadful Darkness Closing In", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034898", ncmId:"2756034898", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=惶悚的灼念 Dreadful Darkn 原神&order=click"},
      {name:"匿行潜踪 Leaving No Trace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034899", ncmId:"2756034899", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=匿行潜踪 Leaving No Trac 原神&order=click"},
      {name:"灾焰忽起 Fire and Shadow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034900", ncmId:"2756034900", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灾焰忽起 Fire and Shadow 原神&order=click"},
      {name:"瓦砾与喧声 Ruinous Clamor", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034901", ncmId:"2756034901", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=瓦砾与喧声 Ruinous Clamor 原神&order=click"},
      {name:"鼓荡的街镇 The Roiling Streets", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036519", ncmId:"2756036519", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鼓荡的街镇 The Roiling St 原神&order=click"},
      {name:"柜上的淑女 A Sitting on a Gate", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034902", ncmId:"2756034902", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=柜上的淑女 A Sitting on a 原神&order=click"},
      {name:"永夜与破晓的誓刃 To Light the Aeon Dark", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034903", ncmId:"2756034903", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=永夜与破晓的誓刃 To Light th 原神&order=click"},
      {name:"雪浪驰逐 Straight Through the Snowtide", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036520", ncmId:"2756036520", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雪浪驰逐 Straight Throug 原神&order=click"},
      {name:"切心的渴求 A Thirst That Cuts", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034904", ncmId:"2756034904", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=切心的渴求 A Thirst That  原神&order=click"},
      {name:"苍银的圣咒 Syntyloitsut of Koitar", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034905", ncmId:"2756034905", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苍银的圣咒 Syntyloitsut o 原神&order=click"},
      {name:"铁铸的洪流 The Iron-Cast Torrent", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034906", ncmId:"2756034906", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=铁铸的洪流 The Iron-Cast  原神&order=click"},
      {name:"诡影蛰动 What Sleeps in Shadow Now Wakes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036521", ncmId:"2756036521", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=诡影蛰动 What Sleeps in  原神&order=click"},
      {name:"实力碾鸭 Duckle 'em Down!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036522", ncmId:"2756036522", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=实力碾鸭 Duckle 'em Down 原神&order=click"},
      {name:"未相逢的再遇 A Remeet of First Meetings", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034907", ncmId:"2756034907", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未相逢的再遇 A Remeet of F 原神&order=click"},
      {name:"深水中的伟业 The Deed That Cleft the Sea", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036523", ncmId:"2756036523", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深水中的伟业 The Deed That 原神&order=click"},
      {name:"白昼将临 Armor of Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036524", ncmId:"2756036524", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白昼将临 Armor of Light 原神&order=click"},
      {name:"巨炮铿轰 The Great Cannon Thundering", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034908", ncmId:"2756034908", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=巨炮铿轰 The Great Canno 原神&order=click"},
      {name:"深黯与幽火 Luchnos en toi Skotei", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034909", ncmId:"2756034909", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深黯与幽火 Luchnos en toi 原神&order=click"},
      {name:"凶妄的夙念 An Obsession Unriven", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034910", ncmId:"2756034910", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=凶妄的夙念 An Obsession U 原神&order=click"},
      {name:"淑女的证明，或数秘的交谊舞 La preuve d'une demoiselle, ou le bal de la numerologie", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756034911", ncmId:"2756034911", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=淑女的证明，或数秘的交谊舞 La pre 原神&order=click"},
      {name:"束光似水 Light Shines Through Fingers as a Silver Stream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756036525", ncmId:"2756036525", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=束光似水 Light Shines Th 原神&order=click"},
    ]
  },
  // ===== 回家的路（ep）=====
  { id:"560816046", name:"原神-回家的路 The Long Way Home", type:"ep", region:null, trackCount:3, releaseDate:"2025-09-27", version:"5.8",
    neteaseUrl:"https://music.163.com/#/album?id=286703869",
    neteaseAlbumId:"286703869",
    desc:"《原神》五周年主题曲EP《回家的路 The Long Way Home》正式上线，本专辑由HOYO-MiX音乐团队制作",
    tracks:[
      {name:"回家的路 The Long Way Home", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2750878526", ncmId:"2750878526", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=回家的路 The Long Way Ho 原神&order=click"},
      {name:"The Long Way Home", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2750877664", ncmId:"2750877664", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=The Long Way Home 原神&order=click"},
      {name:"回家的路 The Long Way Home (伴奏)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2750878527", ncmId:"2750878527", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=回家的路 The Long Way Ho 原神&order=click"},
    ]
  },
  // ===== 珍珠之歌5（version）=====
  { id:"971968751", name:"原神-珍珠之歌5 The Shimmering Voyage Vol. 5", type:"version", region:null, trackCount:59, releaseDate:"2025-08-12", version:"5.8",
    neteaseUrl:"https://music.163.com/#/album?id=281998299",
    neteaseAlbumId:"281998299",
    desc:"《原神》5.0回顾主题OST《珍珠之歌5 The Shimmering Voyage Vol. 5》正式上线，专辑分为《长夏晚风欣 Joy Upon the Endless Summer Draft 》、《彼此之念 Fate Drawn Asunder》与《迸跃灭劫之幸 Luck That Leaps Through the Doom》3张分碟，共收录59首由HOYO-MiX音乐团队为《原神》创作的原声音乐",
    tracks:[
      {name:"休暑且纵意 Indulgence Beneath the Sun", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530024", ncmId:"2737530024", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=休暑且纵意 Indulgence Ben 原神&order=click"},
      {name:"悠适的光景 Idle Days of Ease", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737529153", ncmId:"2737529153", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悠适的光景 Idle Days of E 原神&order=click"},
      {name:"蜜浆初酿 When the Mead First Ferments", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532154", ncmId:"2737532154", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蜜浆初酿 When the Mead F 原神&order=click"},
      {name:"铺巷间的信步 A Ramble Through the Market Lanes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530025", ncmId:"2737530025", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=铺巷间的信步 A Ramble Thro 原神&order=click"},
      {name:"如云团飘悠 Drifting Like Clusters of Cloud", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532155", ncmId:"2737532155", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如云团飘悠 Drifting Like  原神&order=click"},
      {name:"午日慵眠 Languid Noon Siesta", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530026", ncmId:"2737530026", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=午日慵眠 Languid Noon Si 原神&order=click"},
      {name:"余温驻丘原 Warmth Upon the Hills", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532156", ncmId:"2737532156", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=余温驻丘原 Warmth Upon th 原神&order=click"},
      {name:"彩染的绮绘 Tapestry of Resplendent Hues", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530027", ncmId:"2737530027", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=彩染的绮绘 Tapestry of Re 原神&order=click"},
      {name:"依风翩翻 Fluttering Upon the Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530028", ncmId:"2737530028", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=依风翩翻 Fluttering Upon 原神&order=click"},
      {name:"柔睦的晚梦 The Wild Soft Summer Darkness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530029", ncmId:"2737530029", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=柔睦的晚梦 The Wild Soft  原神&order=click"},
      {name:"如盛夏般绚缦 Splendors of High Summer", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532157", ncmId:"2737532157", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如盛夏般绚缦 Splendors of  原神&order=click"},
      {name:"热际率舞 Dance at the Realm of Heat", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530030", ncmId:"2737530030", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=热际率舞 Dance at the Re 原神&order=click"},
      {name:"客船悠悠摇曳 The Traveling Boat's Gentle Rocking", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532158", ncmId:"2737532158", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=客船悠悠摇曳 The Traveling 原神&order=click"},
      {name:"海垂的珠贝 Shells at the Hem of the Sea", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532159", ncmId:"2737532159", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海垂的珠贝 Shells at the  原神&order=click"},
      {name:"宿浪抚沙岸 Waves Curl Over Drifting Sand", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532160", ncmId:"2737532160", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=宿浪抚沙岸 Waves Curl Ove 原神&order=click"},
      {name:"沐泳鳍波 Bathing in Shifting Waves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532161", ncmId:"2737532161", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沐泳鳍波 Bathing in Shif 原神&order=click"},
      {name:"不绵的守望 The Watch of a Sleepless Sheep", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530031", ncmId:"2737530031", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不绵的守望 The Watch of a 原神&order=click"},
      {name:"灼日下的决斗 Duel at High Noon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532162", ncmId:"2737532162", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灼日下的决斗 Duel at High  原神&order=click"},
      {name:"飘尘的崖壑 Wind‑Blown Ravines", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532163", ncmId:"2737532163", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=飘尘的崖壑 Wind‑Blown Rav 原神&order=click"},
      {name:"饫饮后的醺酣 The Pleasant Tipsiness After the Feast", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532164", ncmId:"2737532164", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=饫饮后的醺酣 The Pleasant  原神&order=click"},
      {name:"晴光漫野 Sunlit Expanse", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532165", ncmId:"2737532165", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晴光漫野 Sunlit Expanse 原神&order=click"},
      {name:"入港的煦风 Harbor‑Bound Warm Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532166", ncmId:"2737532166", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=入港的煦风 Harbor‑Bound W 原神&order=click"},
      {name:"藏于海贝的心绪 Feelings Nested in a Seashell", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530032", ncmId:"2737530032", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=藏于海贝的心绪 Feelings Nes 原神&order=click"},
      {name:"软沙印下忆记 Memories Imprinted in Soft Sand", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532167", ncmId:"2737532167", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=软沙印下忆记 Memories Impr 原神&order=click"},
      {name:"海潮的闲歌 The Tide's Leisurely Tune", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530033", ncmId:"2737530033", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海潮的闲歌 The Tide's Lei 原神&order=click"},
      {name:"细浪所诉的遐思 Rippling Reveries", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530034", ncmId:"2737530034", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=细浪所诉的遐思 Rippling Rev 原神&order=click"},
      {name:"煨烬之燧 A Spark Forged in Ash", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532168", ncmId:"2737532168", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=煨烬之燧 A Spark Forged  原神&order=click"},
      {name:"辩言与讱默的对峙 The Clash of Slander and Silence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530035", ncmId:"2737530035", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=辩言与讱默的对峙 The Clash o 原神&order=click"},
      {name:"宴饮皆世间 Delices de ce monde", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530036", ncmId:"2737530036", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=宴饮皆世间 Delices de ce  原神&order=click"},
      {name:"列阵珍馐 An Array of Sumptuous Fare", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532169", ncmId:"2737532169", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=列阵珍馐 An Array of Sum 原神&order=click"},
      {name:"簇拥的暖意 Snug Bundle of Warmth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530037", ncmId:"2737530037", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=簇拥的暖意 Snug Bundle of 原神&order=click"},
      {name:"幕布下的映梦 Dream Reels Behind the Canvas", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532170", ncmId:"2737532170", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幕布下的映梦 Dream Reels B 原神&order=click"},
      {name:"锈红的注目 The Gaze of the Red Death", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532171", ncmId:"2737532171", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=锈红的注目 The Gaze of th 原神&order=click"},
      {name:"歌弦里的故星 The Homeland Held in Song", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532172", ncmId:"2737532172", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=歌弦里的故星 The Homeland  原神&order=click"},
      {name:"罅隙边缘的孑影 Alone at the Rift's Edge", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530038", ncmId:"2737530038", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=罅隙边缘的孑影 Alone at the 原神&order=click"},
      {name:"过客的轨途 The Wanderer's Trace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530039", ncmId:"2737530039", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=过客的轨途 The Wanderer's 原神&order=click"},
      {name:"临界游弋 Crossing the Liminal Threshold", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737530040", ncmId:"2737530040", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=临界游弋 Crossing the Li 原神&order=click"},
      {name:"滞于一刹的叹息 A Sigh Caught in Still Time", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737532173", ncmId:"2737532173", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=滞于一刹的叹息 A Sigh Caugh 原神&order=click"},
      {name:"悬于猎人之钩 Caught on the Hunter's Hook", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737538281", ncmId:"2737538281", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悬于猎人之钩 Caught on the 原神&order=click"},
      {name:"流动的飨宴 Fontaine est une fete", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737538282", ncmId:"2737538282", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流动的飨宴 Fontaine est u 原神&order=click"},
      {name:"覆子之上 Beyond the Royal Fork", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737538283", ncmId:"2737538283", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=覆子之上 Beyond the Roya 原神&order=click"},
      {name:"逆行的秘径 Reversed Paths to Yesod", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536422", ncmId:"2737536422", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=逆行的秘径 Reversed Paths 原神&order=click"},
      {name:"伤痍与沉寂 A Wound Unheeded in Quiet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536423", ncmId:"2737536423", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=伤痍与沉寂 A Wound Unheed 原神&order=click"},
      {name:"始末的微光 End of the Beginning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737538284", ncmId:"2737538284", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=始末的微光 End of the Beg 原神&order=click"},
      {name:"膺受的资质 The Unbearable Weight of Being", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536424", ncmId:"2737536424", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=膺受的资质 The Unbearable 原神&order=click"},
      {name:"古昔的灾虞 The Ancient Doom Descends", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737538285", ncmId:"2737538285", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=古昔的灾虞 The Ancient Do 原神&order=click"},
      {name:"良时易逝 Nothing Gold Can Stay", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737538286", ncmId:"2737538286", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=良时易逝 Nothing Gold Ca 原神&order=click"},
      {name:"闪烁的笑颜 The Sparkle in Your Smile", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536425", ncmId:"2737536425", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=闪烁的笑颜 The Sparkle in 原神&order=click"},
      {name:"系心之诺 A Promise to the Heart", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536426", ncmId:"2737536426", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=系心之诺 A Promise to th 原神&order=click"},
      {name:"黄金城的祷颂 Kathisma Chrysopoleos", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737538287", ncmId:"2737538287", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=黄金城的祷颂 Kathisma Chry 原神&order=click"},
      {name:"临月茶叙 Fortune at the Tea Table", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536427", ncmId:"2737536427", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=临月茶叙 Fortune at the  原神&order=click"},
      {name:"无谬之果 Infallibilitas Deitates", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536428", ncmId:"2737536428", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无谬之果 Infallibilitas  原神&order=click"},
      {name:"如高天安固 Flectere Si Nequeo Superos", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536429", ncmId:"2737536429", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如高天安固 Flectere Si Ne 原神&order=click"},
      {name:"堑黑将沉时 When Night Deepens, the Moon Falls", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737538288", ncmId:"2737538288", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=堑黑将沉时 When Night Dee 原神&order=click"},
      {name:"囿于棋格中 Ensnared Upon the Chessboard", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536430", ncmId:"2737536430", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=囿于棋格中 Ensnared Upon  原神&order=click"},
      {name:"方寸颠倒 Order in Chaos", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536431", ncmId:"2737536431", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=方寸颠倒 Order in Chaos 原神&order=click"},
      {name:"累棋之危 In Mating Nets", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737538289", ncmId:"2737538289", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=累棋之危 In Mating Nets 原神&order=click"},
      {name:"梭巡于渊隙 Shuttling Through the Abyssal Rift", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737538290", ncmId:"2737538290", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=梭巡于渊隙 Shuttling Thro 原神&order=click"},
      {name:"燹火的祈咏歌 Prayer in a Land of War", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2737536432", ncmId:"2737536432", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=燹火的祈咏歌 Prayer in a L 原神&order=click"},
    ]
  },
  // ===== 尘间星旅（ep）=====
  { id:"705988663", name:"原神-尘间星旅 Star Odyssey", type:"ep", region:null, trackCount:2, releaseDate:"2025-06-12", version:"5.6",
    neteaseUrl:"https://music.163.com/#/album?id=275466607",
    neteaseAlbumId:"275466607",
    desc:"《原神》游戏原声EP专辑《尘间星旅 Star Odyssey》现已正式上线。本专辑由HOYO-MiX音乐团队制作，由歌手铃木爱理演唱",
    tracks:[
      {name:"尘间星旅 Star Odyssey", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2716475457", ncmId:"2716475457", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=尘间星旅 Star Odyssey 原神&order=click"},
      {name:"尘间星旅 Star Odyssey (伴奏)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2716469000", ncmId:"2716469000", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=尘间星旅 Star Odyssey (伴 原神&order=click"},
    ]
  },
  // ===== 竟夜有辉之燎（scene）=====
  { id:"221925384", name:"原神-竟夜有辉之燎 Radiance Aflame", type:"scene", region:"natlan", trackCount:58, releaseDate:"2025-04-29", version:"5.5",
    neteaseUrl:"https://music.163.com/#/album?id=270464861",
    neteaseAlbumId:"270464861",
    desc:"《原神》第三张纳塔篇OST《竟夜有辉之燎 Radiance Aflame》正式上线，专辑分为《圣山所庇的丰壤 Where the Sacred Mountain Shelters the Fields》、《旌归永寂的战阵 In Noiseless Dreams Hundreds of Battle-Flags》与《扬光曜之燎 To Strive and Not Yield》3张分碟，共收录58首由HOYO-MiX音乐团队为《原神》纳塔沃陆之邦地区等内容创作的原声音乐",
    tracks:[
      {name:"饫沃坡野 Bounty of the Fertile Slopes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945643", ncmId:"2699945643", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=饫沃坡野 Bounty of the F 原神&order=click"},
      {name:"晨风拭惬气 The Brisk Morning Air", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944066", ncmId:"2699944066", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晨风拭惬气 The Brisk Morn 原神&order=click"},
      {name:"健行的膂力 Strength in Motion", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944067", ncmId:"2699944067", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=健行的膂力 Strength in Mo 原神&order=click"},
      {name:"晚间畅惬 Evening's Ease", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945644", ncmId:"2699945644", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晚间畅惬 Evening's Ease 原神&order=click"},
      {name:"湛火的土壤 Soil of Bright Flame", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945645", ncmId:"2699945645", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=湛火的土壤 Soil of Bright 原神&order=click"},
      {name:"果香漫径 Meandering Fruit Fragrance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945646", ncmId:"2699945646", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=果香漫径 Meandering Frui 原神&order=click"},
      {name:"勤倦之畛 Sleep After the Toil", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945647", ncmId:"2699945647", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=勤倦之畛 Sleep After the 原神&order=click"},
      {name:"夜伴微火 A Flicker in the Quiet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945648", ncmId:"2699945648", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夜伴微火 A Flicker in th 原神&order=click"},
      {name:"酣战之始 The Horn Has Sounded", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944068", ncmId:"2699944068", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=酣战之始 The Horn Has So 原神&order=click"},
      {name:"嵾峨之冠 Skyfire Circlet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944069", ncmId:"2699944069", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=嵾峨之冠 Skyfire Circlet 原神&order=click"},
      {name:"随流炎而行 Walk With the Blazing Fire", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944070", ncmId:"2699944070", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=随流炎而行 Walk With the  原神&order=click"},
      {name:"源火的深隍 Land of Primal Flame", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945649", ncmId:"2699945649", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=源火的深隍 Land of Primal 原神&order=click"},
      {name:"如铸星之业 A Deed No Less Than Star-Forging", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945650", ncmId:"2699945650", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如铸星之业 A Deed No Less 原神&order=click"},
      {name:"从游于识海 Sea of Shifting Sentience", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944071", ncmId:"2699944071", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=从游于识海 Sea of Shiftin 原神&order=click"},
      {name:"图兰的残垣 The Dream That Was Tollan", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944072", ncmId:"2699944072", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=图兰的残垣 The Dream That 原神&order=click"},
      {name:"遗宫幽寂 Of That Colossal Wreck", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945651", ncmId:"2699945651", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遗宫幽寂 Of That Colossa 原神&order=click"},
      {name:"顽傲者的喧诤 Ri Yokobal kech ri Ajaw Ch'ulel", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944073", ncmId:"2699944073", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=顽傲者的喧诤 Ri Yokobal ke 原神&order=click"},
      {name:"撼星的旅路 The Path Towards Tota'ch'imil", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945652", ncmId:"2699945652", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=撼星的旅路 The Path Towar 原神&order=click"},
      {name:"称贤者的真意 Kukulkan's Deceit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945653", ncmId:"2699945653", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=称贤者的真意 Kukulkan's De 原神&order=click"},
      {name:"他的选择 Where the Dragon Casts Its Will", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945654", ncmId:"2699945654", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=他的选择 Where the Drago 原神&order=click"},
      {name:"熠熠有辉 Radiance Unfading", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945655", ncmId:"2699945655", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=熠熠有辉 Radiance Unfadi 原神&order=click"},
      {name:"沉眠于是夜 His Rest Was in the Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945656", ncmId:"2699945656", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉眠于是夜 His Rest Was i 原神&order=click"},
      {name:"镌刻成忆 Inheritors of Memory and Legend", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944074", ncmId:"2699944074", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=镌刻成忆 Inheritors of M 原神&order=click"},
      {name:"桃符春叙 Spring Returns in Splendor", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944075", ncmId:"2699944075", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=桃符春叙 Spring Returns  原神&order=click"},
      {name:"将世事高枕 The World at Bay Beyond the Pillow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945657", ncmId:"2699945657", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=将世事高枕 The World at B 原神&order=click"},
      {name:"熏沐的香氛 Misty Redolence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945658", ncmId:"2699945658", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=熏沐的香氛 Misty Redolenc 原神&order=click"},
      {name:"缭绕于思 Entwined in Thought", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944076", ncmId:"2699944076", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=缭绕于思 Entwined in Tho 原神&order=click"},
      {name:"不觉入梦里 Drifting Into Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944077", ncmId:"2699944077", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不觉入梦里 Drifting Into  原神&order=click"},
      {name:"昕宵如游梦 A Fox's Little Daydream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944078", ncmId:"2699944078", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=昕宵如游梦 A Fox's Little 原神&order=click"},
      {name:"悄长的菌群 The Mushroom Creeps In", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945659", ncmId:"2699945659", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悄长的菌群 The Mushroom C 原神&order=click"},
      {name:"泉与岩的交奏 Duel Between the Springs and the Echoes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944079", ncmId:"2699944079", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=泉与岩的交奏 Duel Between  原神&order=click"},
      {name:"所见非同 Not All Blades Point the Same Way", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945660", ncmId:"2699945660", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=所见非同 Not All Blades  原神&order=click"},
      {name:"晦夜尽处的焰光 Where Hope Ended, Fire Began", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945661", ncmId:"2699945661", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晦夜尽处的焰光 Where Hope E 原神&order=click"},
      {name:"愚火为伍 Those That Stand With the Flame", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944080", ncmId:"2699944080", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=愚火为伍 Those That Stan 原神&order=click"},
      {name:"狩夜不熄 And We Burn as One", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944081", ncmId:"2699944081", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=狩夜不熄 And We Burn as  原神&order=click"},
      {name:"将黯黪炼作烁火 Blaze to Break the Dawn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944082", ncmId:"2699944082", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=将黯黪炼作烁火 Blaze to Bre 原神&order=click"},
      {name:"更生的焰主 Here Cometh the Flamelord", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944083", ncmId:"2699944083", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=更生的焰主 Here Cometh th 原神&order=click"},
      {name:"昭若千阳 Till a Thousand Suns Arose", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944084", ncmId:"2699944084", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=昭若千阳 Till a Thousand 原神&order=click"},
      {name:"自燎火而归 The Return Through the Fire", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944085", ncmId:"2699944085", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=自燎火而归 The Return Thr 原神&order=click"},
      {name:"赴去心如一 To the End, They Remain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944086", ncmId:"2699944086", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=赴去心如一 To the End, Th 原神&order=click"},
      {name:"为这地上的众生 Pro Vitis Horum", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944087", ncmId:"2699944087", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=为这地上的众生 Pro Vitis Ho 原神&order=click"},
      {name:"只为重逢的确守 Vigil for Reunion", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944088", ncmId:"2699944088", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=只为重逢的确守 Vigil for Re 原神&order=click"},
      {name:"远行在归处 Circle of the Journey", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945662", ncmId:"2699945662", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=远行在归处 Circle of the  原神&order=click"},
      {name:"名刻的真意 Of Truth Etched in Name", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944089", ncmId:"2699944089", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=名刻的真意 Of Truth Etche 原神&order=click"},
      {name:"生萌藏心念 Sprouting of a Gentle Wish", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945663", ncmId:"2699945663", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=生萌藏心念 Sprouting of a 原神&order=click"},
      {name:"于翼之下 Beneath My Wings", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944090", ncmId:"2699944090", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=于翼之下 Beneath My Wing 原神&order=click"},
      {name:"长明彻彻 The Flame Ever Ablaze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945664", ncmId:"2699945664", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=长明彻彻 The Flame Ever  原神&order=click"},
      {name:"烟染诸色 Woven in the Smoke of Memory", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944091", ncmId:"2699944091", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烟染诸色 Woven in the Sm 原神&order=click"},
      {name:"黑曜石的眷怜 A Favor of the Great Shaman", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699944092", ncmId:"2699944092", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=黑曜石的眷怜 A Favor of th 原神&order=click"},
      {name:"梦的享宴 Nibbling on Nightmares", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699945665", ncmId:"2699945665", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=梦的享宴 Nibbling on Nig 原神&order=click"},
      {name:"晓尔长梦 When Slumber Lifts", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699954431", ncmId:"2699954431", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晓尔长梦 When Slumber Li 原神&order=click"},
      {name:"蘑神与斗士 Eat or Be Eaten", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699953011", ncmId:"2699953011", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蘑神与斗士 Eat or Be Eate 原神&order=click"},
      {name:"这是龙的国度 Here Lies the Realm of Dragons", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699953012", ncmId:"2699953012", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=这是龙的国度 Here Lies the 原神&order=click"},
      {name:"不息的思志 The Fire That Memory Keeps", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699953013", ncmId:"2699953013", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不息的思志 The Fire That  原神&order=click"},
      {name:"莫夜却非独行 Path Lit by Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699953014", ncmId:"2699953014", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=莫夜却非独行 Path Lit by N 原神&order=click"},
      {name:"蚀形的灾祲 Vitas Corrodens Pestis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699953015", ncmId:"2699953015", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蚀形的灾祲 Vitas Corroden 原神&order=click"},
      {name:"炽烈的还魂诗·再现 Ode of Resurrection： Recapitulation", popularity:38, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699953016", ncmId:"2699953016", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炽烈的还魂诗·再现 Ode of Res 原神&order=click"},
      {name:"受龙所选的试炼 The Chosen of Dragons' Trials", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699954432", ncmId:"2699954432", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=受龙所选的试炼 The Chosen o 原神&order=click"},
    ]
  },
  // ===== 青灯玉砚（ep）=====
  { id:"482906240", name:"原神-青灯玉砚 Azure Lantern, Jade Inkstone", type:"ep", region:"liyue", trackCount:5, releaseDate:"2025-02-11", version:"5.4",
    neteaseUrl:"https://music.163.com/#/album?id=262731218",
    neteaseAlbumId:"262731218",
    desc:"《原神》游戏原声EP专辑「青灯玉砚 Azure Lantern, Jade Inkstone」正式上线，共收录5首由HOYO-MiX音乐团队为蓝砚特别EP以及5.3版本海灯节活动创作的相关原声音乐",
    tracks:[
      {name:"幽谷舟咏·其三 The Rime of the Ancient Bargeman (III)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2674775196", ncmId:"2674775196", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽谷舟咏·其三 The Rime of  原神&order=click"},
      {name:"八奇炼桃都 The Sanctification of Tao Dou", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2674775197", ncmId:"2674775197", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=八奇炼桃都 The Sanctifica 原神&order=click"},
      {name:"此身自有清浊辨 Border of Life", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2674773510", ncmId:"2674773510", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=此身自有清浊辨 Border of Li 原神&order=click"},
      {name:"心同碧水映玉鸾 As the Heart of Jade", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2674773511", ncmId:"2674773511", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=心同碧水映玉鸾 As the Heart 原神&order=click"},
      {name:"幽谷舟咏·其三 The Rime of the Ancient Bargeman (III) （伴奏）", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2674775198", ncmId:"2674775198", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽谷舟咏·其三 The Rime of  原神&order=click"},
    ]
  },
  // ===== 闪耀的群星5（character）=====
  { id:"319107311", name:"原神-闪耀的群星5 The Stellar Moments Vol. 5", type:"character", region:null, trackCount:32, releaseDate:"2025-01-14", version:"5.0",
    neteaseUrl:"https://music.163.com/#/album?id=259879146",
    neteaseAlbumId:"259879146",
    desc:"《原神》第五张角色主题OST「闪耀的群星5 The Stellar Moments Vol. 5」正式上线，共收录32首由HOYO-MiX音乐团队为《原神》游戏角色创作的原声音乐",
    tracks:[
      {name:"船明伞彩 Largo alla donzella", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551240", ncmId:"2666551240", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=船明伞彩 Largo alla donz 原神&order=click"},
      {name:"玫色的风语 Via col vento rosato", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553223", ncmId:"2666553223", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=玫色的风语 Via col vento  原神&order=click"},
      {name:"铳弹定准 Voici la grenadiere !", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553224", ncmId:"2666553224", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=铳弹定准 Voici la grenad 原神&order=click"},
      {name:"晴云漫雪袂 Drifting Clouds, Wafting Snow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553225", ncmId:"2666553225", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晴云漫雪袂 Drifting Cloud 原神&order=click"},
      {name:"春煦瑞彩时 Propitious Ardor", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553226", ncmId:"2666553226", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=春煦瑞彩时 Propitious Ard 原神&order=click"},
      {name:"闲看华池万坞云 Retaining Clouds Over a Clear Pool", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551241", ncmId:"2666551241", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=闲看华池万坞云 Retaining Cl 原神&order=click"},
      {name:"天静先借风作籁 Borrowing Winds of Harmony", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553227", ncmId:"2666553227", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=天静先借风作籁 Borrowing Wi 原神&order=click"},
      {name:"百羽缀袖 Manche de Momotsuzuri", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551242", ncmId:"2666551242", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=百羽缀袖 Manche de Momot 原神&order=click"},
      {name:"裁红落似锦 Le cramoisi coulant comme Cin", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551243", ncmId:"2666551243", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=裁红落似锦 Le cramoisi co 原神&order=click"},
      {name:"迟至的悼魂歌 Revised Requiem", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553228", ncmId:"2666553228", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=迟至的悼魂歌 Revised Requi 原神&order=click"},
      {name:"未始的供献颂 Offertorium of Fortuitum", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551244", ncmId:"2666551244", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未始的供献颂 Offertorium o 原神&order=click"},
      {name:"砂王的巡行 Menmaatre's Parade", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551245", ncmId:"2666551245", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=砂王的巡行 Menmaatre's Pa 原神&order=click"},
      {name:"律重令随 Possente legge e formidabil nume", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553229", ncmId:"2666553229", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=律重令随 Possente legge  原神&order=click"},
      {name:"秉烛贯夜 Non si levava ancor", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553230", ncmId:"2666553230", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=秉烛贯夜 Non si levava a 原神&order=click"},
      {name:"海露欢游 Romari Time!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553231", ncmId:"2666553231", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海露欢游 Romari Time! 原神&order=click"},
      {name:"轻裳闲息 Floating Breaths of the Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551246", ncmId:"2666551246", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=轻裳闲息 Floating Breath 原神&order=click"},
      {name:"余馥的秘言 Le Souffle du Parfum", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551247", ncmId:"2666551247", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=余馥的秘言 Le Souffle du  原神&order=click"},
      {name:"浅露的香调 Notes Aeriennes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551248", ncmId:"2666551248", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浅露的香调 Notes Aerienne 原神&order=click"},
      {name:"故途新知 Ho'olauna aloha!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553233", ncmId:"2666553233", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=故途新知 Ho'olauna aloha 原神&order=click"},
      {name:"暖泉的遐仰 Hot Spring Affection", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551249", ncmId:"2666551249", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暖泉的遐仰 Hot Spring Aff 原神&order=click"},
      {name:"鼠兔之舞 Pirouette of Pika's Pike", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551250", ncmId:"2666551250", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鼠兔之舞 Pirouette of Pi 原神&order=click"},
      {name:"狩龙行旅 Maverick Hunter", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553234", ncmId:"2666553234", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=狩龙行旅 Maverick Hunter 原神&order=click"},
      {name:"极效方案 Note of Effective Settlements", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551251", ncmId:"2666551251", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=极效方案 Note of Effecti 原神&order=click"},
      {name:"淬古锻名 The Antiquity of Names", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551252", ncmId:"2666551252", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=淬古锻名 The Antiquity o 原神&order=click"},
      {name:"聚光之刻 Lights on Me", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553235", ncmId:"2666553235", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=聚光之刻 Lights on Me 原神&order=click"},
      {name:"约定的此侧 This Side of Promise", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551253", ncmId:"2666551253", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=约定的此侧 This Side of P 原神&order=click"},
      {name:"调停的乐诗 Viajadora's Verse", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551254", ncmId:"2666551254", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=调停的乐诗 Viajadora's Ve 原神&order=click"},
      {name:"七帷的暮雨 Rain of Seven Curtains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553236", ncmId:"2666553236", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=七帷的暮雨 Rain of Seven  原神&order=click"},
      {name:"锦笺寄梅春 Plum Blossom Spring", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551255", ncmId:"2666551255", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=锦笺寄梅春 Plum Blossom S 原神&order=click"},
      {name:"炎霞燎彻 Scorching Haze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666553237", ncmId:"2666553237", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炎霞燎彻 Scorching Haze 原神&order=click"},
      {name:"空动的无限星 Infinite Cosmodynamics", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551256", ncmId:"2666551256", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空动的无限星 Infinite Cosm 原神&order=click"},
      {name:"曜间浮行 Interstellar Drift", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2666551257", ncmId:"2666551257", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=曜间浮行 Interstellar Dr 原神&order=click"},
    ]
  },
  // ===== 灼火之心（ep）=====
  { id:"856924556", name:"原神-灼火之心 Blazing Heart", type:"ep", region:"natlan", trackCount:5, releaseDate:"2024-12-31", version:"5.3",
    neteaseUrl:"https://music.163.com/#/album?id=258527749",
    neteaseAlbumId:"258527749",
    desc:"《原神》玛薇卡角色预告歌曲EP《灼火之心 Blazing Heart》现已正式上线。本专辑由HOYO-MiX音乐团队制作，由歌手袁娅维、Chrissy Costanza、小松未可子与MIYEON ((G)I-DLE)，分别演绎中英日韩语言版本曲目。 5首歌曲 有歌词 非首发",
    tracks:[
      {name:"灼火之心 Blazing Heart", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2662252634", ncmId:"2662252634", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灼火之心 Blazing Heart 原神&order=click"},
      {name:"Blazing Heart (英文版)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2662252635", ncmId:"2662252635", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=Blazing Heart (英文版) 原神&order=click"},
      {name:"Blazing Heart (日文版)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2662252636", ncmId:"2662252636", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=Blazing Heart (日文版) 原神&order=click"},
      {name:"Blazing Heart (韩文版)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2662251971", ncmId:"2662251971", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=Blazing Heart (韩文版) 原神&order=click"},
      {name:"Blazing Heart (伴奏)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2662251972", ncmId:"2662251972", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=Blazing Heart (伴奏) 原神&order=click"},
    ]
  },
  // ===== 遥古喁望之阳（scene）=====
  { id:"748749610", name:"原神-遥古喁望之阳 Eternal Sun, Eternal Want", type:"scene", region:"natlan", trackCount:53, releaseDate:"2024-12-15", version:"5.3",
    neteaseUrl:"https://music.163.com/#/album?id=257255106",
    neteaseAlbumId:"257255106",
    desc:"《原神》第二张纳塔篇OST《遥古喁望之阳 Eternal Sun, Eternal Want》正式上线，专辑分为《高崖与深谷的漫歌 Canto General of Cliff and Glen》、《天蛇与七火的回响 Echo of Tonatiuh and Uctokah》与《焚天的交燹 A Fiery Cross Across the Sky》3张分碟，共收录53首由HOYO-MiX音乐团队为《原神》纳塔地区创作的原声音乐",
    tracks:[
      {name:"流光的箴训 Prismatic Proverbs", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683856", ncmId:"2657683856", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流光的箴训 Prismatic Prov 原神&order=click"},
      {name:"灵与沙的密谕 Soothing of Soul and Sand", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683857", ncmId:"2657683857", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灵与沙的密谕 Soothing of S 原神&order=click"},
      {name:"镜中日暖 Springtime in a Mirror", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687361", ncmId:"2657687361", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=镜中日暖 Springtime in a 原神&order=click"},
      {name:"夜诞的花冠 Night's Crown of Flowers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683858", ncmId:"2657683858", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夜诞的花冠 Night's Crown  原神&order=click"},
      {name:"瞢暗的一极 A Fragment of Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683859", ncmId:"2657683859", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=瞢暗的一极 A Fragment of  原神&order=click"},
      {name:"如歌的秘数 Choir's Cypher", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683860", ncmId:"2657683860", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如歌的秘数 Choir's Cypher 原神&order=click"},
      {name:"烟漫露结 Where the Mists Enshroud", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683861", ncmId:"2657683861", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烟漫露结 Where the Mists 原神&order=click"},
      {name:"千载云已去 Cloud of Thirteen Katuns", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683862", ncmId:"2657683862", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=千载云已去 Cloud of Thirt 原神&order=click"},
      {name:"木樨旁的旧忆 Tanyolche's Memories", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687362", ncmId:"2657687362", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=木樨旁的旧忆 Tanyolche's M 原神&order=click"},
      {name:"游转的曙色 Touring the Dawn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683863", ncmId:"2657683863", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=游转的曙色 Touring the Da 原神&order=click"},
      {name:"悬风于心 Hanging in the Heart of the Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683864", ncmId:"2657683864", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悬风于心 Hanging in the  原神&order=click"},
      {name:"铃鼓随花 Bells in Bloom", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683865", ncmId:"2657683865", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=铃鼓随花 Bells in Bloom 原神&order=click"},
      {name:"芦笛的彼方 Beyond the Flute's Whispers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683866", ncmId:"2657683866", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=芦笛的彼方 Beyond the Flu 原神&order=click"},
      {name:"霜空曜明 Frosted Hue of Stars", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683867", ncmId:"2657683867", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=霜空曜明 Frosted Hue of  原神&order=click"},
      {name:"祭星者的梦语 Starcaller's Wishes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687363", ncmId:"2657687363", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=祭星者的梦语 Starcaller's  原神&order=click"},
      {name:"暮深天静 Hushed Canopy of Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683868", ncmId:"2657683868", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮深天静 Hushed Canopy o 原神&order=click"},
      {name:"故年往迹 Once Upon a Time in the Vale", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687364", ncmId:"2657687364", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=故年往迹 Once Upon a Tim 原神&order=click"},
      {name:"瞑色的归途 Homeward Bound", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683869", ncmId:"2657683869", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=瞑色的归途 Homeward Bound 原神&order=click"},
      {name:"芳草染夕烟 Malinalco's Dusk", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687365", ncmId:"2657687365", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=芳草染夕烟 Malinalco's Du 原神&order=click"},
      {name:"山鸣谷应 Mountain's Hymn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687366", ncmId:"2657687366", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山鸣谷应 Mountain's Hymn 原神&order=click"},
      {name:"鹿纵踏舞 Dance of the Brown Deer", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687367", ncmId:"2657687367", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鹿纵踏舞 Dance of the Br 原神&order=click"},
      {name:"风止水忘时 When the Breeze Ceases", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687368", ncmId:"2657687368", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风止水忘时 When the Breez 原神&order=click"},
      {name:"浮梦终作雨 Rain of an Ancient Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687369", ncmId:"2657687369", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浮梦终作雨 Rain of an Anc 原神&order=click"},
      {name:"舒翼乘云 All the Pretty Courses", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687370", ncmId:"2657687370", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=舒翼乘云 All the Pretty  原神&order=click"},
      {name:"苍鹫之颂 Salute of Eagles", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687371", ncmId:"2657687371", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苍鹫之颂 Salute of Eagle 原神&order=click"},
      {name:"浅斟的暇刻 Idle Hours", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683870", ncmId:"2657683870", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浅斟的暇刻 Idle Hours 原神&order=click"},
      {name:"泛羽流月 Feathered Moonlight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687372", ncmId:"2657687372", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=泛羽流月 Feathered Moonl 原神&order=click"},
      {name:"渐落的晨曦 Fading Dawn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687373", ncmId:"2657687373", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=渐落的晨曦 Fading Dawn 原神&order=click"},
      {name:"空余残晖 Afterglow of the Sky", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683871", ncmId:"2657683871", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空余残晖 Afterglow of th 原神&order=click"},
      {name:"旧乡的叹音 Sigh, the Breath of Yore", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687374", ncmId:"2657687374", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=旧乡的叹音 Sigh, the Brea 原神&order=click"},
      {name:"为一座无名的坟茔 For an Unmarked Grave", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687375", ncmId:"2657687375", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=为一座无名的坟茔 For an Unma 原神&order=click"},
      {name:"何日之梦 A Dream Yet to Come", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683872", ncmId:"2657683872", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=何日之梦 A Dream Yet to  原神&order=click"},
      {name:"苍原的巇径 Hidden Path Above the Savannah", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683873", ncmId:"2657683873", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苍原的巇径 Hidden Path Ab 原神&order=click"},
      {name:"故行已去 Someone Walked These Paths", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683874", ncmId:"2657683874", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=故行已去 Someone Walked  原神&order=click"},
      {name:"妄执的冷烬 Ashes of Presumption", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687376", ncmId:"2657687376", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=妄执的冷烬 Ashes of Presu 原神&order=click"},
      {name:"流灰地的遗声 The Fading Voices of Cinder", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687377", ncmId:"2657687377", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流灰地的遗声 The Fading Vo 原神&order=click"},
      {name:"幻象中的慰抚 Comfort in Visions", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687378", ncmId:"2657687378", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幻象中的慰抚 Comfort in Vi 原神&order=click"},
      {name:"暮火将熄 Serpent's Endgame", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687379", ncmId:"2657687379", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮火将熄 Serpent's Endga 原神&order=click"},
      {name:"僭王的威烈 Formidable Usurper", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687380", ncmId:"2657687380", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=僭王的威烈 Formidable Usu 原神&order=click"},
      {name:"圣律桓桓 Indisputable Commandments", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687381", ncmId:"2657687381", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=圣律桓桓 Indisputable Co 原神&order=click"},
      {name:"幽室泠泠 Dripping Gloom", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657683875", ncmId:"2657683875", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽室泠泠 Dripping Gloom 原神&order=click"},
      {name:"殒尘的黯星 Eclipsed Star", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687382", ncmId:"2657687382", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=殒尘的黯星 Eclipsed Star 原神&order=click"},
      {name:"造始的噩兆 Onset of Omens", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687383", ncmId:"2657687383", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=造始的噩兆 Onset of Omens 原神&order=click"},
      {name:"戢翼无归 Wingless Wail", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687384", ncmId:"2657687384", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=戢翼无归 Wingless Wail 原神&order=click"},
      {name:"沦蛰的缅忆 Hoary Hibernation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687385", ncmId:"2657687385", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沦蛰的缅忆 Hoary Hibernat 原神&order=click"},
      {name:"一别如羽 As the Feather Falls", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687386", ncmId:"2657687386", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=一别如羽 As the Feather  原神&order=click"},
      {name:"幽愿难释 Unanswered Yearning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657687387", ncmId:"2657687387", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽愿难释 Unanswered Year 原神&order=click"},
      {name:"灼夜之泪 Tears of a Scorching Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657697279", ncmId:"2657697279", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灼夜之泪 Tears of a Scor 原神&order=click"},
      {name:"为一切战争的终结 To the End of All Wars", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657695914", ncmId:"2657695914", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=为一切战争的终结 To the End  原神&order=click"},
      {name:"铸锥之刻 Shaping the Struggle", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657697280", ncmId:"2657697280", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=铸锥之刻 Shaping the Str 原神&order=click"},
      {name:"奉炽火以希望 Tumaini washa moto", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657697281", ncmId:"2657697281", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=奉炽火以希望 Tumaini washa 原神&order=click"},
      {name:"随行逐飞 Stage's Coach", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657697282", ncmId:"2657697282", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=随行逐飞 Stage's Coach 原神&order=click"},
      {name:"众灵的迷戏 Maze of Spirits", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2657697283", ncmId:"2657697283", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=众灵的迷戏 Maze of Spirit 原神&order=click"},
    ]
  },
  // ===== 炽炎交逐之原（scene）=====
  { id:"115550836", name:"原神-炽炎交逐之原 Land of Tleyaoyotl", type:"scene", region:"natlan", trackCount:78, releaseDate:"2024-10-04", version:"5.0",
    neteaseUrl:"https://music.163.com/#/album?id=250336341",
    neteaseAlbumId:"250336341",
    desc:"《原神》纳塔篇OST《炽炎交逐之原 Land of Tleyaoyotl》正式上线，专辑分为《万火燎烈的祭场 Altar of Ardor Ablaze》、《群龙争驰的灼土 Saurian-Scorched Soil of Strife》与《纳塔战簿 Battles of Natlan》3张分碟，共收录78首由HOYO-MiX音乐团队为《原神》纳塔地区创作的原声音乐",
    tracks:[
      {name:"纳塔 Natlan", popularity:45, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292773", ncmId:"2635292773", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=纳塔 Natlan 原神&order=click"},
      {name:"焚燔的欢歌 Jubilation of Calcine", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291840", ncmId:"2635291840", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=焚燔的欢歌 Jubilation of  原神&order=click"},
      {name:"炎色的祝颂 Scarlet Song", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291841", ncmId:"2635291841", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炎色的祝颂 Scarlet Song 原神&order=click"},
      {name:"圣焰的嘉赐 Thanks for the Fire", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291842", ncmId:"2635291842", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=圣焰的嘉赐 Thanks for the 原神&order=click"},
      {name:"喧声凝寂时 After So Many Words", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291843", ncmId:"2635291843", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=喧声凝寂时 After So Many  原神&order=click"},
      {name:"无舞之舞 Undanced Dance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291844", ncmId:"2635291844", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无舞之舞 Undanced Dance 原神&order=click"},
      {name:"夜影沉绵 A Night of Their Own", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292774", ncmId:"2635292774", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夜影沉绵 A Night of Thei 原神&order=click"},
      {name:"紫锦草的闲息 Campa timoyetzticah, Cempaxochitl?", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291845", ncmId:"2635291845", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=紫锦草的闲息 Campa timoyet 原神&order=click"},
      {name:"炎石的王庭 Halls of Hueyteotl", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291846", ncmId:"2635291846", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炎石的王庭 Halls of Hueyt 原神&order=click"},
      {name:"所爱者的遗赠 Bequeathed to the Beloved", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291847", ncmId:"2635291847", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=所爱者的遗赠 Bequeathed to 原神&order=click"},
      {name:"金珀的回声 Descendants of Ahkantenal", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292775", ncmId:"2635292775", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=金珀的回声 Descendants of 原神&order=click"},
      {name:"嵴石的秘藏 Arcana of Zipacna", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292776", ncmId:"2635292776", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=嵴石的秘藏 Arcana of Zipa 原神&order=click"},
      {name:"岩脉的节律 Beat of Boulders", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291848", ncmId:"2635291848", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=岩脉的节律 Beat of Boulde 原神&order=click"},
      {name:"烈阳的祷祀 Baba we Twasali", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291849", ncmId:"2635291849", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烈阳的祷祀 Baba we Twasal 原神&order=click"},
      {name:"崖砦游风 The Heights of Rumikunamanta", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292777", ncmId:"2635292777", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=崖砦游风 The Heights of  原神&order=click"},
      {name:"玉裙月帔 Whirl of Chalchiuhtlicue", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291850", ncmId:"2635291850", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=玉裙月帔 Whirl of Chalch 原神&order=click"},
      {name:"归火的传咏 Sifu Moto", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292778", ncmId:"2635292778", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=归火的传咏 Sifu Moto 原神&order=click"},
      {name:"山王的回火颂 Cuicatl of Kongamato", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292779", ncmId:"2635292779", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山王的回火颂 Cuicatl of Ko 原神&order=click"},
      {name:"浪暖风柔 Makani 'olu'olu", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291851", ncmId:"2635291851", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浪暖风柔 Makani 'olu'olu 原神&order=click"},
      {name:"木槿花的遐想 Reverie of Pua Aloalo", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291852", ncmId:"2635291852", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=木槿花的遐想 Reverie of Pu 原神&order=click"},
      {name:"流泉醉月 Dazzling Moon of Metztli", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292780", ncmId:"2635292780", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流泉醉月 Dazzling Moon o 原神&order=click"},
      {name:"蓝岸铃语 Chimes on the Blue Shore", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291853", ncmId:"2635291853", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蓝岸铃语 Chimes on the B 原神&order=click"},
      {name:"虹彩缀花 Rainbow Leis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292781", ncmId:"2635292781", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=虹彩缀花 Rainbow Leis 原神&order=click"},
      {name:"水色约定 Promises by the Spring", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292782", ncmId:"2635292782", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=水色约定 Promises by the 原神&order=click"},
      {name:"悠逸的时日 Moment of Solace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292783", ncmId:"2635292783", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悠逸的时日 Moment of Sola 原神&order=click"},
      {name:"炎威的燎告 Blazing Proclamation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291854", ncmId:"2635291854", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炎威的燎告 Blazing Procla 原神&order=click"},
      {name:"炽烈的还魂诗·众灵颂 Ode of Resurrection: Doxology", popularity:38, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292784", ncmId:"2635292784", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炽烈的还魂诗·众灵颂 Ode of Re 原神&order=click"},
      {name:"炽烈的还魂诗·节录 Ode of Resurrection: Excerpt", popularity:38, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291855", ncmId:"2635291855", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炽烈的还魂诗·节录 Ode of Res 原神&order=click"},
      {name:"时无重至 ...Times Come Again No More", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292785", ncmId:"2635292785", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=时无重至 ...Times Come A 原神&order=click"},
      {name:"幽域翛翛 Realm of Ethereal Murk", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292786", ncmId:"2635292786", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽域翛翛 Realm of Ethere 原神&order=click"},
      {name:"俾夜为火 Blaze of Fervent Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291856", ncmId:"2635291856", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=俾夜为火 Blaze of Ferven 原神&order=click"},
      {name:"继古述名 Inheritance of an Ancient Name", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292787", ncmId:"2635292787", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=继古述名 Inheritance of  原神&order=click"},
      {name:"厄境之喻 Metaphor for Calamity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292788", ncmId:"2635292788", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=厄境之喻 Metaphor for Ca 原神&order=click"},
      {name:"小小的新朋友 Introduction to a Little Friend", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291857", ncmId:"2635291857", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=小小的新朋友 Introduction  原神&order=click"},
      {name:"绵远的诀别 A Distant Farewell", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292789", ncmId:"2635292789", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绵远的诀别 A Distant Fare 原神&order=click"},
      {name:"逐火如弦 Chasing Flames Like Strings", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291858", ncmId:"2635291858", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=逐火如弦 Chasing Flames  原神&order=click"},
      {name:"述予簇花 Flower Writing", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292790", ncmId:"2635292790", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=述予簇花 Flower Writing 原神&order=click"},
      {name:"谧息之梦 Dream of Tranquility", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291859", ncmId:"2635291859", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=谧息之梦 Dream of Tranqu 原神&order=click"},
      {name:"盛宴与嘉赏 Feast and Bounty", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292791", ncmId:"2635292791", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=盛宴与嘉赏 Feast and Boun 原神&order=click"},
      {name:"邃谷泉鸣 Chirping of Canyons", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292792", ncmId:"2635292792", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=邃谷泉鸣 Chirping of Can 原神&order=click"},
      {name:"当雨云聚集时 When Rain Clouds Gather", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291860", ncmId:"2635291860", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=当雨云聚集时 When Rain Clo 原神&order=click"},
      {name:"雾霭中的节令 Fog of the Seasons", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292793", ncmId:"2635292793", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雾霭中的节令 Fog of the Se 原神&order=click"},
      {name:"绿咬鹃的游萦 Quetzal's Yearning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291861", ncmId:"2635291861", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绿咬鹃的游萦 Quetzal's Yea 原神&order=click"},
      {name:"纯稚的奇想 Delightful Whimsy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292794", ncmId:"2635292794", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=纯稚的奇想 Delightful Whi 原神&order=click"},
      {name:"夕照留歌 Eventide Chant", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292795", ncmId:"2635292795", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夕照留歌 Eventide Chant 原神&order=click"},
      {name:"静夜的轻语 Silent Voices of the Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291862", ncmId:"2635291862", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静夜的轻语 Silent Voices  原神&order=click"},
      {name:"暮色落音尘 Dust of Dusklands", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292796", ncmId:"2635292796", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮色落音尘 Dust of Duskla 原神&order=click"},
      {name:"笛中夜明 Flute of Uilacapitztli", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292797", ncmId:"2635292797", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=笛中夜明 Flute of Uilaca 原神&order=click"},
      {name:"芊萰一梦 A Harvest of Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291863", ncmId:"2635291863", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=芊萰一梦 A Harvest of Dr 原神&order=click"},
      {name:"待晓籁再度奏响 Until the Morning After", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292798", ncmId:"2635292798", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=待晓籁再度奏响 Until the Mo 原神&order=click"},
      {name:"风清月白 The Nocturnal Firmament's Luster", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292799", ncmId:"2635292799", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风清月白 The Nocturnal F 原神&order=click"},
      {name:"余霞散绮 Shedding Twilight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292800", ncmId:"2635292800", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=余霞散绮 Shedding Twilig 原神&order=click"},
      {name:"旷古的荣业 Above the Glorious Crown", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292801", ncmId:"2635292801", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=旷古的荣业 Above the Glor 原神&order=click"},
      {name:"天光煦暖 Cozy in the Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291864", ncmId:"2635291864", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=天光煦暖 Cozy in the Lig 原神&order=click"},
      {name:"柔风凝湛之地 Where the Breeze Stills", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291865", ncmId:"2635291865", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=柔风凝湛之地 Where the Bre 原神&order=click"},
      {name:"静界浅眠 Moon of Hanan Pacha", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292802", ncmId:"2635292802", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静界浅眠 Moon of Hanan P 原神&order=click"},
      {name:"溶水的铃歌 The Sea and the Bells", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291866", ncmId:"2635291866", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=溶水的铃歌 The Sea and th 原神&order=click"},
      {name:"夜愿悠远 The Nights' Wish", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292803", ncmId:"2635292803", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夜愿悠远 The Nights' Wis 原神&order=click"},
      {name:"悬木的捕风人 Striving for the Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292804", ncmId:"2635292804", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悬木的捕风人 Striving for  原神&order=click"},
      {name:"旧世流光 Glow of Nawpa Pacha", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292805", ncmId:"2635292805", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=旧世流光 Glow of Nawpa P 原神&order=click"},
      {name:"幻写游音 Whistles of Monetoo", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292806", ncmId:"2635292806", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幻写游音 Whistles of Mon 原神&order=click"},
      {name:"铄石铸金 Foundry of the Golden", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291867", ncmId:"2635291867", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=铄石铸金 Foundry of the  原神&order=click"},
      {name:"深壑的煅火 Ravine's Calcination", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291868", ncmId:"2635291868", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深壑的煅火 Ravine's Calci 原神&order=click"},
      {name:"交叠的砾岩 Land of Tecalco", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292807", ncmId:"2635292807", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=交叠的砾岩 Land of Tecalc 原神&order=click"},
      {name:"烬上筑塔 House of Cinders", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291869", ncmId:"2635291869", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烬上筑塔 House of Cinder 原神&order=click"},
      {name:"盗火者的追忆 Reminiscent of the Stolen Flame", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292808", ncmId:"2635292808", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=盗火者的追忆 Reminiscent o 原神&order=click"},
      {name:"炽土熏灼 Breath of Blazing Earth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291870", ncmId:"2635291870", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炽土熏灼 Breath of Blazi 原神&order=click"},
      {name:"坠火与浮烟 Smoke of Fallen Flames", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291871", ncmId:"2635291871", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=坠火与浮烟 Smoke of Falle 原神&order=click"},
      {name:"艰虞之途 Arduous Path", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291872", ncmId:"2635291872", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=艰虞之途 Arduous Path 原神&order=click"},
      {name:"日暮途远 A Long Way Gone", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292809", ncmId:"2635292809", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=日暮途远 A Long Way Gone 原神&order=click"},
      {name:"灵与尘的挽歌 Dirge of Soul and of Dust", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292810", ncmId:"2635292810", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灵与尘的挽歌 Dirge of Soul 原神&order=click"},
      {name:"洞隐烛微 Delving Into the Hidden", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292811", ncmId:"2635292811", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=洞隐烛微 Delving Into th 原神&order=click"},
      {name:"苍原的颂灵歌 Anthem of the Savannah", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292812", ncmId:"2635292812", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苍原的颂灵歌 Anthem of the 原神&order=click"},
      {name:"预见的征程 Venture of Tonalamatl", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292813", ncmId:"2635292813", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=预见的征程 Venture of Ton 原神&order=click"},
      {name:"炽火之舞 A Dance in Fire", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635291873", ncmId:"2635291873", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炽火之舞 A Dance in Fire 原神&order=click"},
      {name:"厄夜深冥 Grim Is the Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292814", ncmId:"2635292814", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=厄夜深冥 Grim Is the Nig 原神&order=click"},
      {name:"辉闪驰行 Lightning Racing", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292815", ncmId:"2635292815", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=辉闪驰行 Lightning Racin 原神&order=click"},
      {name:"游光逐虹 Chasing the Rainbow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2635292816", ncmId:"2635292816", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=游光逐虹 Chasing the Rai 原神&order=click"},
    ]
  },
  // ===== 经过 Passing memories（ep）=====
  { id:"654385362", name:"原神-「经过 Passing memories」四周年主题曲EP专辑", type:"ep", region:null, trackCount:8, releaseDate:"2024-09-27", version:"4.5",
    neteaseUrl:"https://music.163.com/#/album?id=249154288",
    neteaseAlbumId:"249154288",
    desc:"《原神》四周年主题曲EP《经过 Passing Memories》正式上线，本专辑由HOYO-MiX音乐团队制作，由歌手张杰、Faouzia与中岛美嘉，分别演绎中英日版本曲目",
    tracks:[
      {name:"经过", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2631333977", ncmId:"2631333977", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=经过 原神&order=click"},
      {name:"記憶の旅（Passing Memories)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2631336272", ncmId:"2631336272", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=記憶の旅（Passing Memorie 原神&order=click"},
      {name:"Passing Memories", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2631336273", ncmId:"2631336273", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=Passing Memories 原神&order=click"},
      {name:"经过 Passing Memories（伴奏 男调）", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2631336274", ncmId:"2631336274", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=经过 Passing Memories（ 原神&order=click"},
      {name:"经过 Passing Memories（伴奏 男调中文伴唱）", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2631336275", ncmId:"2631336275", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=经过 Passing Memories（ 原神&order=click"},
      {name:"经过 Passing Memories（伴奏 女调）", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2631336276", ncmId:"2631336276", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=经过 Passing Memories（ 原神&order=click"},
      {name:"经过 Passing Memories（伴奏 女调日文伴唱）", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2631336277", ncmId:"2631336277", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=经过 Passing Memories（ 原神&order=click"},
      {name:"经过 Passing Memories（伴奏 女调英文伴唱）", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2631336278", ncmId:"2631336278", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=经过 Passing Memories（ 原神&order=click"},
    ]
  },
  // ===== 珍珠之歌4（version）=====
  { id:"790732968", name:"原神-珍珠之歌4 The Shimmering Voyage Vol. 4", type:"version", region:null, trackCount:67, releaseDate:"2024-07-30", version:"4.8",
    neteaseUrl:"https://music.163.com/#/album?id=243828206",
    neteaseAlbumId:"243828206",
    desc:"《原神》4.0回顾主题OST《珍珠之歌4 The Shimmering Voyage Vol. 4》正式上线，专辑分为《炎夏的欢歌 Summertime Excursion》、《心曲无言 Romance without Words》与《臻萃的澄辉 Curiosites Esthetiques》3张分碟，共收录67首由HOYO-MiX音乐团队为《原神》创作的原声音乐",
    tracks:[
      {name:"风轻云暖 Snuggy Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484725", ncmId:"2613484725", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风轻云暖 Snuggy Breeze 原神&order=click"},
      {name:"巧遇的漫想 Romantic Encounter", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484726", ncmId:"2613484726", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=巧遇的漫想 Romantic Encou 原神&order=click"},
      {name:"夜色温柔 Tender Is the Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484727", ncmId:"2613484727", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夜色温柔 Tender Is the N 原神&order=click"},
      {name:"醺时轻斟 Tipsy Sips", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482855", ncmId:"2613482855", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=醺时轻斟 Tipsy Sips 原神&order=click"},
      {name:"炜煌的星阙 Glorious Metropole", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482856", ncmId:"2613482856", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炜煌的星阙 Glorious Metro 原神&order=click"},
      {name:"荣映的瑰景 Honorable Landscape", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482857", ncmId:"2613482857", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荣映的瑰景 Honorable Land 原神&order=click"},
      {name:"遐愿之地 The Land of Heart's Desire", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482858", ncmId:"2613482858", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遐愿之地 The Land of Hea 原神&order=click"},
      {name:"行于繁花侧畔 Down by the Forgotten Gardens", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482859", ncmId:"2613482859", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=行于繁花侧畔 Down by the F 原神&order=click"},
      {name:"夕暮漫远 Twilight Wanderings", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482860", ncmId:"2613482860", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夕暮漫远 Twilight Wander 原神&order=click"},
      {name:"画景的游憩 Leisure in Painting", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482861", ncmId:"2613482861", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=画景的游憩 Leisure in Pai 原神&order=click"},
      {name:"林中晨歌 Morning Song in the Forest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484728", ncmId:"2613484728", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=林中晨歌 Morning Song in 原神&order=click"},
      {name:"飞鼠进行曲 The Parade of Flying Squirrels", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484729", ncmId:"2613484729", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=飞鼠进行曲 The Parade of  原神&order=click"},
      {name:"鹪鹩之歌 The Songs of the Wrens", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482862", ncmId:"2613482862", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鹪鹩之歌 The Songs of th 原神&order=click"},
      {name:"松风拂煦 Gentle Breeze Through the Pines", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482863", ncmId:"2613482863", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=松风拂煦 Gentle Breeze T 原神&order=click"},
      {name:"山间悠谈 Tales From the Hills", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482864", ncmId:"2613482864", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山间悠谈 Tales From the  原神&order=click"},
      {name:"日影斑驳 Patches of Sunlight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484730", ncmId:"2613484730", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=日影斑驳 Patches of Sunl 原神&order=click"},
      {name:"晨晓的萦忆 The Hour Before the Dawn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482865", ncmId:"2613482865", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晨晓的萦忆 The Hour Befor 原神&order=click"},
      {name:"眠于柔静之月 Per Amica Silentia Lunae", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484731", ncmId:"2613484731", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=眠于柔静之月 Per Amica Sil 原神&order=click"},
      {name:"幽域的先导 Pathfinder of Darkness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484732", ncmId:"2613484732", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽域的先导 Pathfinder of  原神&order=click"},
      {name:"祝颂如梦 Benediction of Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484733", ncmId:"2613484733", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=祝颂如梦 Benediction of  原神&order=click"},
      {name:"颂梦的祝祷 Benedictio Somnii", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482866", ncmId:"2613482866", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=颂梦的祝祷 Benedictio Som 原神&order=click"},
      {name:"踏浪逐波 Tread the Tide", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484734", ncmId:"2613484734", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=踏浪逐波 Tread the Tide 原神&order=click"},
      {name:"欢夏的存念 Summer Souvenir", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484735", ncmId:"2613484735", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=欢夏的存念 Summer Souveni 原神&order=click"},
      {name:"魔女的茶话会 Teegesellschaft of the Hexenzirkel", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484736", ncmId:"2613484736", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=魔女的茶话会 Teegesellscha 原神&order=click"},
      {name:"终久的夙诺 Everlasting Promise", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484737", ncmId:"2613484737", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=终久的夙诺 Everlasting Pr 原神&order=click"},
      {name:"相遇，相别 Meeting and Passing", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484738", ncmId:"2613484738", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=相遇，相别 Meeting and Pa 原神&order=click"},
      {name:"夜中幻剧 La nuit fantastique", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482867", ncmId:"2613482867", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夜中幻剧 La nuit fantast 原神&order=click"},
      {name:"不虞之险 Unforeseen Peril", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484739", ncmId:"2613484739", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不虞之险 Unforeseen Peri 原神&order=click"},
      {name:"蔷薇与烛影之舞 Pas de deux di Rosula e Candela", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482868", ncmId:"2613482868", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蔷薇与烛影之舞 Pas de deux  原神&order=click"},
      {name:"诉辩未决 Pendente Lite", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484740", ncmId:"2613484740", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=诉辩未决 Pendente Lite 原神&order=click"},
      {name:"梦兆的鲸歌 Whale Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482869", ncmId:"2613482869", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=梦兆的鲸歌 Whale Dream 原神&order=click"},
      {name:"汹溃之刻 Surging Calamity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482870", ncmId:"2613482870", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=汹溃之刻 Surging Calamit 原神&order=click"},
      {name:"深水的晓谕 Oracle of Deep Waters", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482871", ncmId:"2613482871", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深水的晓谕 Oracle of Deep 原神&order=click"},
      {name:"失坠的征咎 La tristezza della Rosula", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482872", ncmId:"2613482872", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=失坠的征咎 La tristezza d 原神&order=click"},
      {name:"未竟的告白 La confession interrompue", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482873", ncmId:"2613482873", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未竟的告白 La confession  原神&order=click"},
      {name:"幽厄的不谐音 Lightless Dissonance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484741", ncmId:"2613484741", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽厄的不谐音 Lightless Dis 原神&order=click"},
      {name:"欢呼吧，终幕已至 La comedie ni humaine ni divine", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482874", ncmId:"2613482874", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=欢呼吧，终幕已至 La comedie  原神&order=click"},
      {name:"曲终奏雅 Tout est bien qui finit bien", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484742", ncmId:"2613484742", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=曲终奏雅 Tout est bien q 原神&order=click"},
      {name:"裂隙的丝茧 Sheaths of Void", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484743", ncmId:"2613484743", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=裂隙的丝茧 Sheaths of Voi 原神&order=click"},
      {name:"她曾梦见的晴空 Le ciel clair qu'elle avait songe", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484744", ncmId:"2613484744", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=她曾梦见的晴空 Le ciel clai 原神&order=click"},
      {name:"清泉之诗 Callirhoe's Prayer", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482875", ncmId:"2613482875", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清泉之诗 Callirhoe's Pra 原神&order=click"},
      {name:"咎证终显 Revealed Retribution", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482876", ncmId:"2613482876", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=咎证终显 Revealed Retrib 原神&order=click"},
      {name:"转生成为鬼兜虫然后撞翻世界（纯享版） I Got Reincarnated as an Onikabuto... And Flipped the World Upside Down (Instrumental)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482877", ncmId:"2613482877", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=转生成为鬼兜虫然后撞翻世界（纯享版） I 原神&order=click"},
      {name:"旧宴新歌 Twice-Told Tales", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482878", ncmId:"2613482878", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=旧宴新歌 Twice-Told Tale 原神&order=click"},
      {name:"定极的轨途 Constant Trajectory", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482879", ncmId:"2613482879", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=定极的轨途 Constant Traje 原神&order=click"},
      {name:"折轴之刻 When the Axles Break", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484745", ncmId:"2613484745", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=折轴之刻 When the Axles  原神&order=click"},
      {name:"枕上朝露 Makurakotoba of Dew", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482880", ncmId:"2613482880", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=枕上朝露 Makurakotoba of 原神&order=click"},
      {name:"秘逸之荣 Shrouded Honor", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484746", ncmId:"2613484746", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=秘逸之荣 Shrouded Honor 原神&order=click"},
      {name:"砭骨之诫 Glacial Castigation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482881", ncmId:"2613482881", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=砭骨之诫 Glacial Castiga 原神&order=click"},
      {name:"一雨洗尘痕 All Passed With the Rain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484747", ncmId:"2613484747", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=一雨洗尘痕 All Passed Wit 原神&order=click"},
      {name:"刺玫的律度 La condotta della Rosula", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484748", ncmId:"2613484748", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=刺玫的律度 La condotta de 原神&order=click"},
      {name:"染羽裁锦 Weaving Nishiki", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482882", ncmId:"2613482882", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=染羽裁锦 Weaving Nishiki 原神&order=click"},
      {name:"厄月的殛罚 Balemoon's Chastisement", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482883", ncmId:"2613482883", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=厄月的殛罚 Balemoon's Cha 原神&order=click"},
      {name:"最初的告别 The Last Promise", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484749", ncmId:"2613484749", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=最初的告别 The Last Promi 原神&order=click"},
      {name:"炽砂的密谕 Secret Orders of the Sands", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484750", ncmId:"2613484750", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炽砂的密谕 Secret Orders  原神&order=click"},
      {name:"烛影之狩 Madrigale della Candela", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484751", ncmId:"2613484751", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烛影之狩 Madrigale della 原神&order=click"},
      {name:"温恂的思愿 Beautiful, Delightful Vision", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482884", ncmId:"2613482884", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=温恂的思愿 Beautiful, Del 原神&order=click"},
      {name:"宿昔的暖意 Timeless Warmth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484752", ncmId:"2613484752", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=宿昔的暖意 Timeless Warmt 原神&order=click"},
      {name:"唯存香迹 Hidden Sillage", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482885", ncmId:"2613482885", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=唯存香迹 Hidden Sillage 原神&order=click"},
      {name:"众水的追忆 A la recherche des grandes eaux", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484753", ncmId:"2613484753", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=众水的追忆 A la recherche 原神&order=click"},
      {name:"烬中歌 The Song Burning in the Embers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482886", ncmId:"2613482886", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烬中歌 The Song Burning 原神&order=click"},
      {name:"寻星的游踪 Starlight Voyage", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484754", ncmId:"2613484754", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寻星的游踪 Starlight Voya 原神&order=click"},
      {name:"古国的残梦 Dreams of the Ancient Realm", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482887", ncmId:"2613482887", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=古国的残梦 Dreams of the  原神&order=click"},
      {name:"遗城的萦思 Memories of a Lost Castle", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484755", ncmId:"2613484755", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遗城的萦思 Memories of a  原神&order=click"},
      {name:"星界的眷盼 Astral Yearning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484756", ncmId:"2613484756", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=星界的眷盼 Astral Yearnin 原神&order=click"},
      {name:"龙与勇者的决意 Dragon and Determination", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613484757", ncmId:"2613484757", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=龙与勇者的决意 Dragon and D 原神&order=click"},
      {name:"灼夜归火 Night of the Sacred Flame", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2613482888", ncmId:"2613482888", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灼夜归火 Night of the Sa 原神&order=click"},
    ]
  },
  // ===== 未行之路（ep）=====
  { id:"321735682", name:"原神-「未行之路 The Road Not Taken」游戏原声EP专辑", type:"ep", region:null, trackCount:2, releaseDate:"2024-05-24", version:"4.6",
    neteaseUrl:"https://music.163.com/#/album?id=197660311",
    neteaseAlbumId:"197660311",
    desc:"本专辑由HOYO-MiX音乐团队制作，收录《原神》动画短片「未行之路」中的音乐及伴奏",
    tracks:[
      {name:"未行之路 The Road Not Taken", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2160850755", ncmId:"2160850755", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未行之路 The Road Not Ta 原神&order=click"},
      {name:"未行之路 The Road Not Taken（伴奏）", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2160850756", ncmId:"2160850756", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未行之路 The Road Not Ta 原神&order=click"},
    ]
  },
  // ===== 金律永谐（scene）=====
  { id:"468420020", name:"原神-金律永谐 Cantus Aeternus", type:"scene", region:"fontaine", trackCount:39, releaseDate:"2024-05-13", version:"4.6",
    neteaseUrl:"https://music.163.com/#/album?id=196145232",
    neteaseAlbumId:"196145232",
    desc:"《原神》第三张枫丹篇OST《金律永谐 Cantus Aeternus》正式上线，专辑分为《白雨覆露之诗 Versi di Petrichor》《古海的大乐章 Sumphonia Capitolii》与《赤月将升 Balemoon Rising》3张分碟，共收录39首由HOYO-MiX音乐团队为《原神》枫丹地区创作的原声音乐",
    tracks:[
      {name:"海风的馈赠 Regali teneri", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624890", ncmId:"2156624890", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海风的馈赠 Regali teneri 原神&order=click"},
      {name:"时日萦念 Giorno per giorno", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623358", ncmId:"2156623358", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=时日萦念 Giorno per gior 原神&order=click"},
      {name:"转瞬即夜色 Ed e subito sera", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624891", ncmId:"2156624891", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=转瞬即夜色 Ed e subito se 原神&order=click"},
      {name:"生息如梦 La vita e sogno", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624892", ncmId:"2156624892", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=生息如梦 La vita e sogno 原神&order=click"},
      {name:"昔时丰饶之地 Once a Land of Amoene", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624893", ncmId:"2156624893", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=昔时丰饶之地 Once a Land o 原神&order=click"},
      {name:"剧中尘寰 Storia Humana", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624894", ncmId:"2156624894", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=剧中尘寰 Storia Humana 原神&order=click"},
      {name:"褪色的秘宴 Faded Banquet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623359", ncmId:"2156623359", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=褪色的秘宴 Faded Banquet 原神&order=click"},
      {name:"此处有龙 Here Be Dragons", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623360", ncmId:"2156623360", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=此处有龙 Here Be Dragons 原神&order=click"},
      {name:"畴昔寻芳 Splendorous Heritage", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623361", ncmId:"2156623361", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=畴昔寻芳 Splendorous Her 原神&order=click"},
      {name:"唯余潮痕 Aqueous Grief", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623362", ncmId:"2156623362", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=唯余潮痕 Aqueous Grief 原神&order=click"},
      {name:"晨霞将溶 Dissolved Dawn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624895", ncmId:"2156624895", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晨霞将溶 Dissolved Dawn 原神&order=click"},
      {name:"调律师的夙愿 Metres of Boethius", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623363", ncmId:"2156623363", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=调律师的夙愿 Metres of Boe 原神&order=click"},
      {name:"聚散难期 Fortuna Variabilis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623364", ncmId:"2156623364", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=聚散难期 Fortuna Variabi 原神&order=click"},
      {name:"深水的颂荣 Doxology in the Deep", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623365", ncmId:"2156623365", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深水的颂荣 Doxology in th 原神&order=click"},
      {name:"未成一篑 Unfinished Ideal", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624896", ncmId:"2156624896", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未成一篑 Unfinished Idea 原神&order=click"},
      {name:"众水的慰藉 Consolation of Many Waters", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624897", ncmId:"2156624897", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=众水的慰藉 Consolation of 原神&order=click"},
      {name:"沉落的征程 Submerged Trumpet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624898", ncmId:"2156624898", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉落的征程 Submerged Trum 原神&order=click"},
      {name:"谕定的终幕 The Oracle's Finale", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623366", ncmId:"2156623366", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=谕定的终幕 The Oracle's F 原神&order=click"},
      {name:"哀挽的王都 Deplorable Capital", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623367", ncmId:"2156623367", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=哀挽的王都 Deplorable Cap 原神&order=click"},
      {name:"无虑的应许 Pledge of Peace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624899", ncmId:"2156624899", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无虑的应许 Pledge of Peac 原神&order=click"},
      {name:"永驻宁谧之刻 Tranquil Eternity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623368", ncmId:"2156623368", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=永驻宁谧之刻 Tranquil Eter 原神&order=click"},
      {name:"谐荣的旧梦 Harmonious Capitolium", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623369", ncmId:"2156623369", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=谐荣的旧梦 Harmonious Cap 原神&order=click"},
      {name:"僻秘之祸 Discordia Neglecta", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624900", ncmId:"2156624900", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=僻秘之祸 Discordia Negle 原神&order=click"},
      {name:"尊荣之忆 Alucinatio Gloriosa", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624901", ncmId:"2156624901", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=尊荣之忆 Alucinatio Glor 原神&order=click"},
      {name:"厄难之年 Year of Tribulation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623370", ncmId:"2156623370", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=厄难之年 Year of Tribula 原神&order=click"},
      {name:"风起潮涌 Gathering Tempest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623371", ncmId:"2156623371", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风起潮涌 Gathering Tempe 原神&order=click"},
      {name:"煌荣之期 Glory and Decay", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623372", ncmId:"2156623372", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=煌荣之期 Glory and Decay 原神&order=click"},
      {name:"金宫的絮语 Whisper of Domus Aurea", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624902", ncmId:"2156624902", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=金宫的絮语 Whisper of Dom 原神&order=click"},
      {name:"昔时泪迹 Tears of Days Past", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624903", ncmId:"2156624903", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=昔时泪迹 Tears of Days P 原神&order=click"},
      {name:"丰饶美地 Locus Amoenus", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624904", ncmId:"2156624904", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=丰饶美地 Locus Amoenus 原神&order=click"},
      {name:"征程号角 Tuba Mirum", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623373", ncmId:"2156623373", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=征程号角 Tuba Mirum 原神&order=click"},
      {name:"赫赫君王 Rex Tremendae", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623374", ncmId:"2156623374", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=赫赫君王 Rex Tremendae 原神&order=click"},
      {name:"震怒之日 Dies Irae", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624905", ncmId:"2156624905", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=震怒之日 Dies Irae 原神&order=click"},
      {name:"受判之徒 Confutatis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623375", ncmId:"2156623375", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=受判之徒 Confutatis 原神&order=click"},
      {name:"垂泪之时 Lacrimosa", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623376", ncmId:"2156623376", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=垂泪之时 Lacrimosa 原神&order=click"},
      {name:"安魂的协奏曲 Requiem Resonantia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623377", ncmId:"2156623377", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=安魂的协奏曲 Requiem Reson 原神&order=click"},
      {name:"烛烬的奉信礼 Chorus Cinericius", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624906", ncmId:"2156624906", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烛烬的奉信礼 Chorus Cineri 原神&order=click"},
      {name:"役从的继叙咏 Sequentia Sequelarum", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156623378", ncmId:"2156623378", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=役从的继叙咏 Sequentia Seq 原神&order=click"},
      {name:"终末的赦祷颂 Absolutio Absoluta Absolutissime", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2156624907", ncmId:"2156624907", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=终末的赦祷颂 Absolutio Abs 原神&order=click"},
    ]
  },
  // ===== 烬火 Emberfire（ep）=====
  { id:"651778992", name:"原神-「烬火 Emberfire」游戏原声EP专辑", type:"ep", region:null, trackCount:2, releaseDate:"2024-04-17", version:"4.6",
    neteaseUrl:"https://music.163.com/#/album?id=192733855",
    neteaseAlbumId:"192733855",
    desc:"本专辑由HOYO-MiX音乐团队制作，收录《原神》动画短片「烬中歌」中的音乐及伴奏",
    tracks:[
      {name:"烬火 Emberfire", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2147140935", ncmId:"2147140935", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烬火 Emberfire 原神&order=click"},
      {name:"烬火 Emberfire (伴奏)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2147139570", ncmId:"2147139570", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烬火 Emberfire (伴奏) 原神&order=click"},
    ]
  },
  // ===== 沉玉沐芳（scene）=====
  { id:"239180242", name:"原神-沉玉沐芳 Jadeite Redolence", type:"scene", region:"liyue", trackCount:54, releaseDate:"2024-03-26", version:"4.4",
    neteaseUrl:"https://music.163.com/#/album?id=190388692",
    neteaseAlbumId:"190388692",
    desc:"《原神》沉玉谷主题OST《沉玉沐芳 Jadeite Redolence》正式上线，专辑分为《春风几度醉翘英 Enthralled by the Spring Breeze》《翠羽云深隐灵濛 Clouds Over Lingmeng》2张分碟，共收录54首由HOYO-MiX音乐团队为《原神》沉玉谷地区、4.4版本相关剧情创作的原声音乐",
    tracks:[
      {name:"埠上风光 What a Delightful Scenery", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118664", ncmId:"2140118664", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=埠上风光 What a Delightf 原神&order=click"},
      {name:"半入江风半入云 Through Clouds and Rivers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118665", ncmId:"2140118665", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=半入江风半入云 Through Clou 原神&order=click"},
      {name:"丽日逢源 A Nice Day at the Port", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118319", ncmId:"2140118319", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=丽日逢源 A Nice Day at t 原神&order=click"},
      {name:"明月照翠珑 The Jadeite Reflection", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118320", ncmId:"2140118320", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=明月照翠珑 The Jadeite Re 原神&order=click"},
      {name:"融风渐暖 Springtide of Qiaoying", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118666", ncmId:"2140118666", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=融风渐暖 Springtide of Q 原神&order=click"},
      {name:"芳草庭闲 Verdant Longings", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118667", ncmId:"2140118667", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=芳草庭闲 Verdant Longing 原神&order=click"},
      {name:"况是花繁月正明 Camellia Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118321", ncmId:"2140118321", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=况是花繁月正明 Camellia Nig 原神&order=click"},
      {name:"锦彩之梦 Brocade Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118322", ncmId:"2140118322", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=锦彩之梦 Brocade Dreams 原神&order=click"},
      {name:"茗香悠远 The Journey of Tea Leaves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118668", ncmId:"2140118668", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=茗香悠远 The Journey of  原神&order=click"},
      {name:"蜿蜒的旧忆 Creeks of Nostalgia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118669", ncmId:"2140118669", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蜿蜒的旧忆 Creeks of Nost 原神&order=click"},
      {name:"山峦的仙语 Whispering Mountains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118323", ncmId:"2140118323", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山峦的仙语 Whispering Mou 原神&order=click"},
      {name:"清露涟涟 Melody of Morning Dew", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118324", ncmId:"2140118324", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清露涟涟 Melody of Morni 原神&order=click"},
      {name:"云暖采茶时 Teaplucker's Joy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118670", ncmId:"2140118670", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=云暖采茶时 Teaplucker's J 原神&order=click"},
      {name:"名藏仙府 The Absent Hermit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118325", ncmId:"2140118325", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=名藏仙府 The Absent Herm 原神&order=click"},
      {name:"陌路春深 On a Remote Trail", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118326", ncmId:"2140118326", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=陌路春深 On a Remote Tra 原神&order=click"},
      {name:"远山笼宿雾 Mountains of Mist", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118327", ncmId:"2140118327", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=远山笼宿雾 Mountains of M 原神&order=click"},
      {name:"玉篆之诗 A Jade-Like Ode", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118671", ncmId:"2140118671", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=玉篆之诗 A Jade-Like Ode 原神&order=click"},
      {name:"静夜流觞 Nightcap at Nightfall", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118328", ncmId:"2140118328", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静夜流觞 Nightcap at Nig 原神&order=click"},
      {name:"清润玉响 A Mild Tale Untold", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118672", ncmId:"2140118672", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清润玉响 A Mild Tale Unt 原神&order=click"},
      {name:"竹林溪涧 Dweller of Bamboo Groves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118329", ncmId:"2140118329", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=竹林溪涧 Dweller of Bamb 原神&order=click"},
      {name:"采药归乡 Herb Gatherer's Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118330", ncmId:"2140118330", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=采药归乡 Herb Gatherer's 原神&order=click"},
      {name:"曲水如鳞 Her Silhouette", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118331", ncmId:"2140118331", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=曲水如鳞 Her Silhouette 原神&order=click"},
      {name:"笑语谐趣 A Jolly Trick", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118332", ncmId:"2140118332", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=笑语谐趣 A Jolly Trick 原神&order=click"},
      {name:"村巷欢声 Pleasure of Rural Life", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118673", ncmId:"2140118673", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=村巷欢声 Pleasure of Rur 原神&order=click"},
      {name:"幽谷舟咏 The Rime of the Ancient Bargeman", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118333", ncmId:"2140118333", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽谷舟咏 The Rime of the 原神&order=click"},
      {name:"幽谷舟咏·其二 The Rime of the Ancient Bargeman (II)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118334", ncmId:"2140118334", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽谷舟咏·其二 The Rime of  原神&order=click"},
      {name:"沉玉谷渔歌 Chenyu Fisherman's Song", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118674", ncmId:"2140118674", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉玉谷渔歌 Chenyu Fisherm 原神&order=click"},
      {name:"沉玉谷渔歌·其二 Chenyu Fisherman's Song (II)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118335", ncmId:"2140118335", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉玉谷渔歌·其二 Chenyu Fish 原神&order=click"},
      {name:"王山遗威 Guhua's Legacy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118675", ncmId:"2140118675", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=王山遗威 Guhua's Legacy 原神&order=click"},
      {name:"浮光摇日月 Xuanlian's Wavering Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118676", ncmId:"2140118676", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浮光摇日月 Xuanlian's Wav 原神&order=click"},
      {name:"锦色映夜风 Night's Whispering Breath", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118336", ncmId:"2140118336", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=锦色映夜风 Night's Whispe 原神&order=click"},
      {name:"春尽水如天 Into the Yonder and Water", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118337", ncmId:"2140118337", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=春尽水如天 Into the Yonde 原神&order=click"},
      {name:"久梦随云 Ancient Slumber", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118677", ncmId:"2140118677", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=久梦随云 Ancient Slumber 原神&order=click"},
      {name:"玉磬漻漻 Jade Chimes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118678", ncmId:"2140118678", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=玉磬漻漻 Jade Chimes 原神&order=click"},
      {name:"石泉溟蒙 Spring's Tender Sigh", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118338", ncmId:"2140118338", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=石泉溟蒙 Spring's Tender 原神&order=click"},
      {name:"天光深摇溪影寒 Creek's Shade", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118679", ncmId:"2140118679", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=天光深摇溪影寒 Creek's Shad 原神&order=click"},
      {name:"云满衣裳月满身 Embracing a Misty Sheen", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118680", ncmId:"2140118680", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=云满衣裳月满身 Embracing a  原神&order=click"},
      {name:"归步过流尘 Through Ancient Veils", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118681", ncmId:"2140118681", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=归步过流尘 Through Ancien 原神&order=click"},
      {name:"雾随山色重 Amidst Foggy Mountains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118339", ncmId:"2140118339", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雾随山色重 Amidst Foggy M 原神&order=click"},
      {name:"云染夕曛轻 Dusk's Descent", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118340", ncmId:"2140118340", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=云染夕曛轻 Dusk's Descent 原神&order=click"},
      {name:"半枕灵兰落玉机 When the Herb Fades", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118682", ncmId:"2140118682", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=半枕灵兰落玉机 When the Her 原神&order=click"},
      {name:"壶中金匮 Trace of Grace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118683", ncmId:"2140118683", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=壶中金匮 Trace of Grace 原神&order=click"},
      {name:"洞天伏仙 Distant Gleam of Lingshu", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118341", ncmId:"2140118341", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=洞天伏仙 Distant Gleam o 原神&order=click"},
      {name:"沉珑的瑶庭 Garden of Jade", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118342", ncmId:"2140118342", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉珑的瑶庭 Garden of Jade 原神&order=click"},
      {name:"岸谷苍苔冷 Shaded Valley's Repose", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118684", ncmId:"2140118684", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=岸谷苍苔冷 Shaded Valley' 原神&order=click"},
      {name:"松荫白日寒 Isolated Pine", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118343", ncmId:"2140118343", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=松荫白日寒 Isolated Pine 原神&order=click"},
      {name:"锦落云升 Fujin's Chant", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118685", ncmId:"2140118685", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=锦落云升 Fujin's Chant 原神&order=click"},
      {name:"闲揽九霄云 Retaining Clouds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118686", ncmId:"2140118686", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=闲揽九霄云 Retaining Clou 原神&order=click"},
      {name:"岂愧瑟与筝 Past Yearning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118687", ncmId:"2140118687", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=岂愧瑟与筝 Past Yearning 原神&order=click"},
      {name:"风散忽经年 With the Wind, Flowing Epoch", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118688", ncmId:"2140118688", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风散忽经年 With the Wind, 原神&order=click"},
      {name:"我心孤云身野鹤 Thoughts Straying as Clouds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118344", ncmId:"2140118344", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=我心孤云身野鹤 Thoughts Str 原神&order=click"},
      {name:"灯如明月在中天 Moonlit Lanterns", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118345", ncmId:"2140118345", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灯如明月在中天 Moonlit Lant 原神&order=click"},
      {name:"肃肃宵征 Breaking the Miasma", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118689", ncmId:"2140118689", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=肃肃宵征 Breaking the Mi 原神&order=click"},
      {name:"山风御随 Mountainborn Gale", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2140118346", ncmId:"2140118346", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山风御随 Mountainborn Ga 原神&order=click"},
    ]
  },
  // ===== 万流始源之海（scene）=====
  { id:"370328996", name:"原神-万流始源之海 Pelagic Primaevality", type:"scene", region:"fontaine", trackCount:68, releaseDate:"2024-02-25", version:"4.3",
    neteaseUrl:"https://music.163.com/#/album?id=187123179",
    neteaseAlbumId:"187123179",
    desc:"《原神》第二张枫丹篇OST《万流始源之海 PelagicPrimaevality》正式上线，专辑分为《她曾见的众水 Les grandes eaux qu'elle avait veillees》《黄铜与锻铁的节律 Galliard of Brass and Iron》与《直至万水的终焉 Ad Consummationem Aquarum》3张分碟，共收录68首由HOYO-MiX音乐团队为《原神》枫丹地区创作的原声音乐",
    tracks:[
      {name:"煦风染细浪 Mellow Alize", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084890", ncmId:"2130084890", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=煦风染细浪 Mellow Alize 原神&order=click"},
      {name:"柔灯轻漾时 Lumidouce's Repose", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083946", ncmId:"2130083946", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=柔灯轻漾时 Lumidouce's Re 原神&order=click"},
      {name:"醵饮同欢 Toast to Coast", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084891", ncmId:"2130084891", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=醵饮同欢 Toast to Coast 原神&order=click"},
      {name:"枯柳的幽绪 Willow of Sorrow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084892", ncmId:"2130084892", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=枯柳的幽绪 Willow of Sorr 原神&order=click"},
      {name:"湖色的重光 Loch's Revitalization", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083947", ncmId:"2130083947", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=湖色的重光 Loch's Revital 原神&order=click"},
      {name:"泉栖谷隐 Neath the Fountain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083948", ncmId:"2130083948", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=泉栖谷隐 Neath the Fount 原神&order=click"},
      {name:"白晓的轻雾 Les fumees blanches", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083949", ncmId:"2130083949", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白晓的轻雾 Les fumees bla 原神&order=click"},
      {name:"深塔萦梦 Songe de la plus haute tour", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084893", ncmId:"2130084893", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深塔萦梦 Songe de la plu 原神&order=click"},
      {name:"欢荣的奇秘 Magick Without Tears", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083950", ncmId:"2130083950", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=欢荣的奇秘 Magick Without 原神&order=click"},
      {name:"失迷的影事 Veiled in Shadows", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084894", ncmId:"2130084894", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=失迷的影事 Veiled in Shad 原神&order=click"},
      {name:"涸浊的花迹 Narcissus Without Water", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084895", ncmId:"2130084895", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=涸浊的花迹 Narcissus With 原神&order=click"},
      {name:"秘仪与律法 Ordeals, Rituals, Laws", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083951", ncmId:"2130083951", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=秘仪与律法 Ordeals, Ritua 原神&order=click"},
      {name:"昔古的空响 Lonely Melody of Yore", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084896", ncmId:"2130084896", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=昔古的空响 Lonely Melody  原神&order=click"},
      {name:"原海的怜恕 La mer, la mere", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083952", ncmId:"2130083952", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=原海的怜恕 La mer, la mer 原神&order=click"},
      {name:"举杯吧，旅人已至！ Les voici ! Voici le duo !", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084897", ncmId:"2130084897", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=举杯吧，旅人已至！ Les voici  原神&order=click"},
      {name:"陌路新交 Incontro꞉ Bellezza e Rosula", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083953", ncmId:"2130083953", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=陌路新交 Incontro꞉ Belle 原神&order=click"},
      {name:"避影匿光 Beneath Light and Shadow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084898", ncmId:"2130084898", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=避影匿光 Beneath Light a 原神&order=click"},
      {name:"终临的殛罚 Retribution, Served Cold", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084899", ncmId:"2130084899", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=终临的殛罚 Retribution, S 原神&order=click"},
      {name:"危迫之刻 La derniere opportunite", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084900", ncmId:"2130084900", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=危迫之刻 La derniere opp 原神&order=click"},
      {name:"顺默者的离索 Les muets", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084901", ncmId:"2130084901", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=顺默者的离索 Les muets 原神&order=click"},
      {name:"逆与正的秩位 L'envers et l'endroit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083954", ncmId:"2130083954", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=逆与正的秩位 L'envers et l 原神&order=click"},
      {name:"旧世遗谶 Prophetie of Predestination", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084902", ncmId:"2130084902", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=旧世遗谶 Prophetie of Pr 原神&order=click"},
      {name:"终幕的序曲 Le commencement de la fin", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084903", ncmId:"2130084903", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=终幕的序曲 Le commencemen 原神&order=click"},
      {name:"如愿所成 Comme il vous plaira", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083955", ncmId:"2130083955", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如愿所成 Comme il vous p 原神&order=click"},
      {name:"罪人的最后一舞 The Last Rose of the Sinner", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083956", ncmId:"2130083956", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=罪人的最后一舞 The Last Ros 原神&order=click"},
      {name:"喝彩吧，谢幕之时已至 Crepuscule des idoles", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083957", ncmId:"2130083957", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=喝彩吧，谢幕之时已至 Crepuscul 原神&order=click"},
      {name:"如涓的忆恋 Clio's Memoirs", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084904", ncmId:"2130084904", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如涓的忆恋 Clio's Memoirs 原神&order=click"},
      {name:"特尔克西的轻语 Thelxie's Murmurs", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083958", ncmId:"2130083958", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=特尔克西的轻语 Thelxie's Mu 原神&order=click"},
      {name:"虹色的摇篮曲 Rainbow Cradlesong", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084905", ncmId:"2130084905", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=虹色的摇篮曲 Rainbow Cradl 原神&order=click"},
      {name:"珊瑚的加冕礼 Coral Coronation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084906", ncmId:"2130084906", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=珊瑚的加冕礼 Coral Coronat 原神&order=click"},
      {name:"梦的后日谈 Dream Anamnesis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083959", ncmId:"2130083959", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=梦的后日谈 Dream Anamnesi 原神&order=click"},
      {name:"水仙十字安眠曲 A Narcissus Lullaby", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083960", ncmId:"2130083960", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=水仙十字安眠曲 A Narcissus  原神&order=click"},
      {name:"发条的舞曲 Clockwork Waltz", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083961", ncmId:"2130083961", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=发条的舞曲 Clockwork Walt 原神&order=click"},
      {name:"齿轮的王国 The Rotating Realm", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084907", ncmId:"2130084907", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=齿轮的王国 The Rotating R 原神&order=click"},
      {name:"禁锢的劳作 Welcome to the Industry", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083962", ncmId:"2130083962", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=禁锢的劳作 Welcome to the 原神&order=click"},
      {name:"刺拳如毒蜂！ Sting Like a Bee!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083963", ncmId:"2130083963", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=刺拳如毒蜂！ Sting Like a  原神&order=click"},
      {name:"水下的公爵 Le duc sous l'eau", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083964", ncmId:"2130083964", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=水下的公爵 Le duc sous l' 原神&order=click"},
      {name:"晶蓝的帘幕 Crystal Curtains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083965", ncmId:"2130083965", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晶蓝的帘幕 Crystal Curtai 原神&order=click"},
      {name:"沉没的异乡 Submerged Meditation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083966", ncmId:"2130083966", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉没的异乡 Submerged Medi 原神&order=click"},
      {name:"无言的鲸歌 Whale's Whisper", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084908", ncmId:"2130084908", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无言的鲸歌 Whale's Whispe 原神&order=click"},
      {name:"森严之地 No Trespassing", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083967", ncmId:"2130083967", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=森严之地 No Trespassing 原神&order=click"},
      {name:"炉渣之路 Restoration Through Labor", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084909", ncmId:"2130084909", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炉渣之路 Restoration Thr 原神&order=click"},
      {name:"应得之旅 To Each What He Deserves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084910", ncmId:"2130084910", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=应得之旅 To Each What He 原神&order=click"},
      {name:"求索的残歌 Rhythm of Inquiry", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084911", ncmId:"2130084911", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=求索的残歌 Rhythm of Inqu 原神&order=click"},
      {name:"晶辉隐幽 Crystalline Path", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083968", ncmId:"2130083968", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晶辉隐幽 Crystalline Pat 原神&order=click"},
      {name:"深默的折光 Refractions of Silence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084912", ncmId:"2130084912", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深默的折光 Refractions of 原神&order=click"},
      {name:"新的希望 Un nouvel espoir", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083969", ncmId:"2130083969", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=新的希望 Un nouvel espoi 原神&order=click"},
      {name:"失误的喜剧 Comedy of Errors", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084913", ncmId:"2130084913", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=失误的喜剧 Comedy of Erro 原神&order=click"},
      {name:"牧歌的旧梦 The Faded Idyll", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084914", ncmId:"2130084914", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=牧歌的旧梦 The Faded Idyl 原神&order=click"},
      {name:"企望的流音 Resonance of Longing", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084915", ncmId:"2130084915", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=企望的流音 Resonance of L 原神&order=click"},
      {name:"林荫与泉流 The Drifting Beauty", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084916", ncmId:"2130084916", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=林荫与泉流 The Drifting B 原神&order=click"},
      {name:"精灵隐没之地 Huldra's Retreat", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083970", ncmId:"2130083970", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=精灵隐没之地 Huldra's Retr 原神&order=click"},
      {name:"白露的往迹 Vestige of Belleau", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084917", ncmId:"2130084917", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白露的往迹 Vestige of Bel 原神&order=click"},
      {name:"轻语如露 Whispering Dewdrops", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084918", ncmId:"2130084918", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=轻语如露 Whispering Dewd 原神&order=click"},
      {name:"好梦，枫丹 A Sweet Dream in Fontaine", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084919", ncmId:"2130084919", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=好梦，枫丹 A Sweet Dream  原神&order=click"},
      {name:"月夜的轻潮 Moonlit Tides", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083971", ncmId:"2130083971", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月夜的轻潮 Moonlit Tides 原神&order=click"},
      {name:"沉睡的柔波 Sink Into Slumber", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084920", ncmId:"2130084920", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉睡的柔波 Sink Into Slum 原神&order=click"},
      {name:"安眠的曲调 Floating Lullaby", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083972", ncmId:"2130083972", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=安眠的曲调 Floating Lulla 原神&order=click"},
      {name:"淡月之舞 Gymnopedies of Lune", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084921", ncmId:"2130084921", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=淡月之舞 Gymnopedies of  原神&order=click"},
      {name:"蔚蓝一梦 Par les soirs bleus d'ete", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083973", ncmId:"2130083973", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蔚蓝一梦 Par les soirs b 原神&order=click"},
      {name:"水照云光 Les rivieres aeriennes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083974", ncmId:"2130083974", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=水照云光 Les rivieres ae 原神&order=click"},
      {name:"苍色的极望 Aloft the Realm of Gears", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083975", ncmId:"2130083975", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苍色的极望 Aloft the Real 原神&order=click"},
      {name:"未竟之诗 Truncated Verse", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083976", ncmId:"2130083976", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未竟之诗 Truncated Verse 原神&order=click"},
      {name:"暮夜与遗忘 Les tenebres et l'oubli", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083977", ncmId:"2130083977", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮夜与遗忘 Les tenebres e 原神&order=click"},
      {name:"久旷的弦音 Chordal Past", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084922", ncmId:"2130084922", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=久旷的弦音 Chordal Past 原神&order=click"},
      {name:"潜深伏隩 Le secret cache", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084923", ncmId:"2130084923", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=潜深伏隩 Le secret cache 原神&order=click"},
      {name:"万象裁灭之刻 Eschatologia Iudicata", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130083978", ncmId:"2130083978", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=万象裁灭之刻 Eschatologia  原神&order=click"},
      {name:"灾蚀的痕影 Silhouette of Catastrophe", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130084924", ncmId:"2130084924", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灾蚀的痕影 Silhouette of  原神&order=click"},
    ]
  },
  // ===== 闪耀的群星4（character）=====
  { id:"513879892", name:"原神-闪耀的群星4 The Stellar Moments Vol. 4", type:"character", region:null, trackCount:26, releaseDate:"2024-01-16", version:"4.0",
    neteaseUrl:"https://music.163.com/#/album?id=183099481",
    neteaseAlbumId:"183099481",
    desc:"《原神》第四张角色主题OST「闪耀的群星4 The Stellar Moments Vol. 4」正式上线，共收录26首由HOYO-MiX音乐团队为《原神》游戏角色创作的原声音乐",
    tracks:[
      {name:"九彻生识 Novatio Novena", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865668", ncmId:"2116865668", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=九彻生识 Novatio Novena 原神&order=click"},
      {name:"无余灰断 Ashes of Anupadhisesa", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862929", ncmId:"2116862929", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无余灰断 Ashes of Anupad 原神&order=click"},
      {name:"旋蓝之舞 Whirling of Vairambhaka", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865669", ncmId:"2116865669", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=旋蓝之舞 Whirling of Vai 原神&order=click"},
      {name:"妙净明心 Serene Contemplation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862930", ncmId:"2116862930", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=妙净明心 Serene Contempl 原神&order=click"},
      {name:"琼花映蕊 Immaculate Ardency", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865670", ncmId:"2116865670", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=琼花映蕊 Immaculate Arde 原神&order=click"},
      {name:"世谛从缄 Language of Eternity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862931", ncmId:"2116862931", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=世谛从缄 Language of Ete 原神&order=click"},
      {name:"思接千载 Cogitation of Epochs", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865671", ncmId:"2116865671", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=思接千载 Cogitation of E 原神&order=click"},
      {name:"薄晓的重光 By the Dawn's First Radiance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862932", ncmId:"2116862932", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=薄晓的重光 By the Dawn's  原神&order=click"},
      {name:"骄阳炽燎 Fervent Flare", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865672", ncmId:"2116865672", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=骄阳炽燎 Fervent Flare 原神&order=click"},
      {name:"晴霜的信风 Sunfrost Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862933", ncmId:"2116862933", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晴霜的信风 Sunfrost Breez 原神&order=click"},
      {name:"天途迢遥 Empyrean Stairway", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862934", ncmId:"2116862934", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=天途迢遥 Empyrean Stairw 原神&order=click"},
      {name:"草偃风从 Whisper of Verdure", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865673", ncmId:"2116865673", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=草偃风从 Whisper of Verd 原神&order=click"},
      {name:"止极雨散 In the Wake of Rain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865674", ncmId:"2116865674", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=止极雨散 In the Wake of  原神&order=click"},
      {name:"暖云猫迹 Cat's Cosy Course", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865675", ncmId:"2116865675", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暖云猫迹 Cat's Cosy Cour 原神&order=click"},
      {name:"绮縠纷披 Resplendent Couture", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862935", ncmId:"2116862935", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绮縠纷披 Resplendent Cou 原神&order=click"},
      {name:"虚与实的秘言 Illusory Truth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862936", ncmId:"2116862936", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=虚与实的秘言 Illusory Trut 原神&order=click"},
      {name:"幻光漫戏 Lustrous Trick", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862937", ncmId:"2116862937", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幻光漫戏 Lustrous Trick 原神&order=click"},
      {name:"蹑影追风 Chasing the Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862938", ncmId:"2116862938", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蹑影追风 Chasing the Win 原神&order=click"},
      {name:"寒晶的遐梦 Frigid Reverie", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865676", ncmId:"2116865676", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寒晶的遐梦 Frigid Reverie 原神&order=click"},
      {name:"潮音流奏之日 Eleusis Dicis Gratia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862939", ncmId:"2116862939", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=潮音流奏之日 Eleusis Dicis 原神&order=click"},
      {name:"古海复涌之时 Parousia Diluvi", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862940", ncmId:"2116862940", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=古海复涌之时 Parousia Dilu 原神&order=click"},
      {name:"深水的格律 Sonnet of Profundity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865677", ncmId:"2116865677", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深水的格律 Sonnet of Prof 原神&order=click"},
      {name:"霜烈竞逐 Nippy Bout", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862941", ncmId:"2116862941", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=霜烈竞逐 Nippy Bout 原神&order=click"},
      {name:"索实逐真 Veritas Numquam Perit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862942", ncmId:"2116862942", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=索实逐真 Veritas Numquam 原神&order=click"},
      {name:"众生颂 Chantons a plusieurs", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116865678", ncmId:"2116865678", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=众生颂 Chantons a plusi 原神&order=click"},
      {name:"邀欢同游 Se mettre sur son trente-et-un !", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2116862943", ncmId:"2116862943", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=邀欢同游 Se mettre sur s 原神&order=click"},
    ]
  },
  // ===== 轻涟（ep）=====
  { id:"587717650", name:"原神-「轻涟 La vaguelette」游戏原声EP专辑", type:"ep", region:"fontaine", trackCount:2, releaseDate:"2023-11-12", version:"4.2",
    neteaseUrl:"https://music.163.com/#/album?id=179193598",
    neteaseAlbumId:"179193598",
    desc:"本专辑由HOYO-MiX音乐团队制作，收录《原神》4.2版本「罪人舞步旋」中的游戏剧情音乐及伴奏",
    tracks:[
      {name:"轻涟 La vaguelette", popularity:98, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2100334024", ncmId:"2100334024", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=轻涟 La vaguelette 原神&order=click"},
      {name:"轻涟 La vaguelette (伴奏)", popularity:98, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2100332422", ncmId:"2100332422", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=轻涟 La vaguelette (伴奏 原神&order=click"},
    ]
  },
  // ===== 白露澈明之泉（scene）=====
  { id:"191473958", name:"原神-白露澈明之泉 Fountain of Belleau", type:"scene", region:"fontaine", trackCount:96, releaseDate:"2023-10-01", version:"4.0",
    neteaseUrl:"https://music.163.com/#/album?id=175676520",
    neteaseAlbumId:"175676520",
    desc:"《原神》枫丹篇OST《白露澈明之泉 Fountain of Belleau》正式上线，专辑分为《律典的颂诗 Chanson of Justice and Impartiality》《荣辉的咏叙 Arioso of Belle Epoque》《幽泉潺湲之歌 Chapelloise of Trickling Springs》与《枫丹战记 La bataille de Fontaine》4张分碟，共收录96首由HOYO-MiX音乐团队为《原神》枫丹地区创作的原声音乐。 枫丹篇精选曲目由伦敦交响乐团与民乐艺术家演奏，分别于Abbey Road Studios、Angel Studios、Air-Edel Recording Studios等录音棚完成录制",
    tracks:[
      {name:"枫丹 Fontaine", popularity:88, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833516", ncmId:"2085833516", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=枫丹 Fontaine 原神&order=click"},
      {name:"时暮的思眷 Le Souvenir avec le crepuscule", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833517", ncmId:"2085833517", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=时暮的思眷 Le Souvenir av 原神&order=click"},
      {name:"众水之诗 Ballad of Many Waters", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833518", ncmId:"2085833518", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=众水之诗 Ballad of Many  原神&order=click"},
      {name:"百乐谐荣之城 City of Mellifluous Glory", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836726", ncmId:"2085836726", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=百乐谐荣之城 City of Melli 原神&order=click"},
      {name:"岁华悠暇 Leisurely Days in Fontaine", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836727", ncmId:"2085836727", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=岁华悠暇 Leisurely Days  原神&order=click"},
      {name:"苍水晶的行歌 Poesy of Chrysolite", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833519", ncmId:"2085833519", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苍水晶的行歌 Poesy of Chry 原神&order=click"},
      {name:"月夕花朝 Luminescence of Eventide", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836728", ncmId:"2085836728", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月夕花朝 Luminescence of 原神&order=click"},
      {name:"星灯晕染之街 Coruscating Street", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833520", ncmId:"2085833520", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=星灯晕染之街 Coruscating S 原神&order=click"},
      {name:"萦梦的絮语 Dreams' Swirling Whispers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833521", ncmId:"2085833521", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=萦梦的絮语 Dreams' Swirli 原神&order=click"},
      {name:"柔静轻俏之夜 La nuit silencieuse et paisible", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833522", ncmId:"2085833522", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=柔静轻俏之夜 La nuit silen 原神&order=click"},
      {name:"晨光初映时 Quand la lumiere resplendira", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836729", ncmId:"2085836729", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晨光初映时 Quand la lumie 原神&order=click"},
      {name:"宴饮的景序 Symposion of Spectacle", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833523", ncmId:"2085833523", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=宴饮的景序 Symposion of S 原神&order=click"},
      {name:"诸律的谐奏 Harmonia of Polysynodie", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833524", ncmId:"2085833524", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=诸律的谐奏 Harmonia of Po 原神&order=click"},
      {name:"轻雨何故落 Pluie sur la ville", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833525", ncmId:"2085833525", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=轻雨何故落 Pluie sur la v 原神&order=click"},
      {name:"匿伏之河 Le fleuve secret", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836730", ncmId:"2085836730", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=匿伏之河 Le fleuve secre 原神&order=click"},
      {name:"离逐者的谋欢 Cakes and Ale for the Exiled", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836731", ncmId:"2085836731", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=离逐者的谋欢 Cakes and Ale 原神&order=click"},
      {name:"海露的遐思 Romaritime Recollection", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833526", ncmId:"2085833526", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海露的遐思 Romaritime Rec 原神&order=click"},
      {name:"领航人的倦憩 Pilot's Rest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833527", ncmId:"2085833527", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=领航人的倦憩 Pilot's Rest 原神&order=click"},
      {name:"露景澈映 Limpide est le sanglot d'eau", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836732", ncmId:"2085836732", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=露景澈映 Limpide est le  原神&order=click"},
      {name:"月影微茫 Clair de lune", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833528", ncmId:"2085833528", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月影微茫 Clair de lune 原神&order=click"},
      {name:"清泉的礼赞 Spring Song", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833529", ncmId:"2085833529", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清泉的礼赞 Spring Song 原神&order=click"},
      {name:"万水汇流之地 Where All Waters Converge", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836733", ncmId:"2085836733", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=万水汇流之地 Where All Wat 原神&order=click"},
      {name:"暮夜的柔光 Raven Gloss of Darkness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833530", ncmId:"2085833530", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮夜的柔光 Raven Gloss of 原神&order=click"},
      {name:"永不落幕的盛典 Le spectacle doit continuer", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833531", ncmId:"2085833531", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=永不落幕的盛典 Le spectacle 原神&order=click"},
      {name:"谕示裁定之时 The Oratrice's Verdict", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836734", ncmId:"2085836734", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=谕示裁定之时 The Oratrice' 原神&order=click"},
      {name:"赜探隐索 Searching for Clues", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833532", ncmId:"2085833532", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=赜探隐索 Searching for C 原神&order=click"},
      {name:"倾危的判词 Sensational Sentence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836735", ncmId:"2085836735", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=倾危的判词 Sensational Se 原神&order=click"},
      {name:"演绎与演绎法 Deductive Rendition", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836736", ncmId:"2085836736", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=演绎与演绎法 Deductive Ren 原神&order=click"},
      {name:"彼时的证言 Contemporary Testimony", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836737", ncmId:"2085836737", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=彼时的证言 Contemporary T 原神&order=click"},
      {name:"其人之名，我已知晓！ Je sais le nom de l'etranger !", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836738", ncmId:"2085836738", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=其人之名，我已知晓！ Je sais l 原神&order=click"},
      {name:"炉火微暗 Caliginous Hearthfire", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836739", ncmId:"2085836739", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炉火微暗 Caliginous Hear 原神&order=click"},
      {name:"刺玫的诗律 Il Nome della Rosula", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833533", ncmId:"2085833533", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=刺玫的诗律 Il Nome della  原神&order=click"},
      {name:"白淞的夕暮 Il Crepuscolo di Poisson", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833534", ncmId:"2085833534", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白淞的夕暮 Il Crepuscolo  原神&order=click"},
      {name:"安逸的静水 Ann's Quiescent Residence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836740", ncmId:"2085836740", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=安逸的静水 Ann's Quiescen 原神&order=click"},
      {name:"遐睠温煦之风 Cruising in the Balmy Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836741", ncmId:"2085836741", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遐睠温煦之风 Cruising in t 原神&order=click"},
      {name:"漪澜摇漾 Rippling Wavelet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836742", ncmId:"2085836742", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=漪澜摇漾 Rippling Wavele 原神&order=click"},
      {name:"水色巡游 Cerulean Tour", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836743", ncmId:"2085836743", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=水色巡游 Cerulean Tour 原神&order=click"},
      {name:"漫徊繁荫之原 Across the Meadows", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833535", ncmId:"2085833535", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=漫徊繁荫之原 Across the Me 原神&order=click"},
      {name:"苍琅的回响 Cobalt Remembrance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836744", ncmId:"2085836744", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苍琅的回响 Cobalt Remembr 原神&order=click"},
      {name:"松林析窣 Susurrating Holt", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833536", ncmId:"2085833536", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=松林析窣 Susurrating Hol 原神&order=click"},
      {name:"涓流轻缓 Clement Rillet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833537", ncmId:"2085833537", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=涓流轻缓 Clement Rillet 原神&order=click"},
      {name:"云雀的梦觉 Reve d'alouette", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836745", ncmId:"2085836745", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=云雀的梦觉 Reve d'alouett 原神&order=click"},
      {name:"柔风的欢愿 Que le vent soit doux", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833538", ncmId:"2085833538", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=柔风的欢愿 Que le vent so 原神&order=click"},
      {name:"轻漪的节音 Ondulations du rythme", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833539", ncmId:"2085833539", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=轻漪的节音 Ondulations du 原神&order=click"},
      {name:"遥途的冀望 Expectation for Exploration", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836746", ncmId:"2085836746", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遥途的冀望 Expectation fo 原神&order=click"},
      {name:"四季的悠游 Peripatetic Peregrination", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833540", ncmId:"2085833540", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=四季的悠游 Peripatetic Pe 原神&order=click"},
      {name:"昔时的花语 Langage des fleurs", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833541", ncmId:"2085833541", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=昔时的花语 Langage des fl 原神&order=click"},
      {name:"若晨曦再度升起 Demain, des l'aube", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836747", ncmId:"2085836747", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=若晨曦再度升起 Demain, des  原神&order=click"},
      {name:"冷流潺然 Les murmures des flots", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836748", ncmId:"2085836748", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冷流潺然 Les murmures de 原神&order=click"},
      {name:"菵露落夤夜 Gloomy Drizzle", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833542", ncmId:"2085833542", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=菵露落夤夜 Gloomy Drizzle 原神&order=click"},
      {name:"行往何方 Quo Vadis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833543", ncmId:"2085833543", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=行往何方 Quo Vadis 原神&order=click"},
      {name:"雨月的晚祷 Vespers of Pluviose", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833544", ncmId:"2085833544", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雨月的晚祷 Vespers of Plu 原神&order=click"},
      {name:"寒星遥遥 Lustrous Stars", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836749", ncmId:"2085836749", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寒星遥遥 Lustrous Stars 原神&order=click"},
      {name:"白泉暮景 Sombre of the White Spring", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836750", ncmId:"2085836750", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白泉暮景 Sombre of the W 原神&order=click"},
      {name:"漂萍逐水 Floating Into Distance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836751", ncmId:"2085836751", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=漂萍逐水 Floating Into D 原神&order=click"},
      {name:"澈夜的组诗 Les Nuits", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836752", ncmId:"2085836752", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=澈夜的组诗 Les Nuits 原神&order=click"},
      {name:"深夕映繁星 Nocturnal Illumination", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833545", ncmId:"2085833545", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深夕映繁星 Nocturnal Illu 原神&order=click"},
      {name:"裁心的狡计 Intricate Ruse", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836753", ncmId:"2085836753", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=裁心的狡计 Intricate Ruse 原神&order=click"},
      {name:"缘何停驻此刻 Qui me freine a un tel moment", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836754", ncmId:"2085836754", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=缘何停驻此刻 Qui me freine 原神&order=click"},
      {name:"水仙的茶会 Nymphs' Tea Party", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836755", ncmId:"2085836755", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=水仙的茶会 Nymphs' Tea Pa 原神&order=click"},
      {name:"镜中之梦 Dream Through the Looking-Glass", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836756", ncmId:"2085836756", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=镜中之梦 Dream Through t 原神&order=click"},
      {name:"海沫的欢语 Melody of Merusea", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836757", ncmId:"2085836757", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海沫的欢语 Melody of Meru 原神&order=click"},
      {name:"幻异的轻吟 Miraculous Whisper", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833546", ncmId:"2085833546", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幻异的轻吟 Miraculous Whi 原神&order=click"},
      {name:"渊水遗落之城 La cite en la mer", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836758", ncmId:"2085836758", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=渊水遗落之城 La cite en la 原神&order=click"},
      {name:"流光过隙 Passage of an Era", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833547", ncmId:"2085833547", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流光过隙 Passage of an E 原神&order=click"},
      {name:"沈匿的旧梦 Fading Anticipation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836759", ncmId:"2085836759", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沈匿的旧梦 Fading Anticip 原神&order=click"},
      {name:"安谧的海原 Tranquil Plains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836760", ncmId:"2085836760", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=安谧的海原 Tranquil Plain 原神&order=click"},
      {name:"深泓浮湛 Ebb and Flow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833548", ncmId:"2085833548", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深泓浮湛 Ebb and Flow 原神&order=click"},
      {name:"纵然时岁流转 Throughout the Flow of Years", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836761", ncmId:"2085836761", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=纵然时岁流转 Throughout th 原神&order=click"},
      {name:"众水的誓约 Oath of Many Waters", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836762", ncmId:"2085836762", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=众水的誓约 Oath of Many W 原神&order=click"},
      {name:"悠游逐浪 Following the Torrent", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836763", ncmId:"2085836763", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悠游逐浪 Following the T 原神&order=click"},
      {name:"沧潮的溯想 Surging Reminiscence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833549", ncmId:"2085833549", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沧潮的溯想 Surging Remini 原神&order=click"},
      {name:"澄思寂虑 Diaphanous Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833550", ncmId:"2085833550", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=澄思寂虑 Diaphanous Drea 原神&order=click"},
      {name:"水中花影 Shade of Flowers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836764", ncmId:"2085836764", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=水中花影 Shade of Flower 原神&order=click"},
      {name:"沉落的残痕 Les etoiles semblent s'estomper", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836765", ncmId:"2085836765", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉落的残痕 Les etoiles se 原神&order=click"},
      {name:"深潮暗涌之刻 Calamitous Tides", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833551", ncmId:"2085833551", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深潮暗涌之刻 Calamitous Ti 原神&order=click"},
      {name:"安眠于追忆之地 Ann's Anapausis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833552", ncmId:"2085833552", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=安眠于追忆之地 Ann's Anapau 原神&order=click"},
      {name:"凋萎于昔时之花 Marcescent Floret", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836766", ncmId:"2085836766", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=凋萎于昔时之花 Marcescent F 原神&order=click"},
      {name:"镀金的夕暮 All in the Golden Afternoon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836767", ncmId:"2085836767", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=镀金的夕暮 All in the Gol 原神&order=click"},
      {name:"褪落的芳华 Withered Wreath of Flowers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836768", ncmId:"2085836768", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=褪落的芳华 Withered Wreat 原神&order=click"},
      {name:"万古的回声 Ancient Reverberation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836769", ncmId:"2085836769", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=万古的回声 Ancient Reverb 原神&order=click"},
      {name:"渡越旧日之影 The Shadow Out of Time", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833554", ncmId:"2085833554", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=渡越旧日之影 The Shadow Ou 原神&order=click"},
      {name:"直至众水之终 Till All the Seas", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836770", ncmId:"2085836770", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=直至众水之终 Till All the  原神&order=click"},
      {name:"秘象的残响 The Vision and the Voice", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833555", ncmId:"2085833555", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=秘象的残响 The Vision and 原神&order=click"},
      {name:"终焉的揭示 Revelatio Finalis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836771", ncmId:"2085836771", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=终焉的揭示 Revelatio Fina 原神&order=click"},
      {name:"熔火的遗烬 Ex Favilla Incendi", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833556", ncmId:"2085833556", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=熔火的遗烬 Ex Favilla Inc 原神&order=click"},
      {name:"泉迹斑驳 Sequestered Springs", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833557", ncmId:"2085833557", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=泉迹斑驳 Sequestered Spr 原神&order=click"},
      {name:"深眠杳寂之谷 Le dormeur du val", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833558", ncmId:"2085833558", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深眠杳寂之谷 Le dormeur du 原神&order=click"},
      {name:"幽径叠影 Trail of Shadows", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836772", ncmId:"2085836772", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽径叠影 Trail of Shadow 原神&order=click"},
      {name:"妄执之路 Path of Desolation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833559", ncmId:"2085833559", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=妄执之路 Path of Desolat 原神&order=click"},
      {name:"匿黯的深罪 Obscure Obsession", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833560", ncmId:"2085833560", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=匿黯的深罪 Obscure Obsess 原神&order=click"},
      {name:"花与剑的轮舞 Rondeau des fleurs et des rapieres", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836773", ncmId:"2085836773", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=花与剑的轮舞 Rondeau des f 原神&order=click"},
      {name:"咏歌与凯旋 Lamentation et triomphe", popularity:48, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833561", ncmId:"2085833561", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=咏歌与凯旋 Lamentation et 原神&order=click"},
      {name:"碎浪之舞 Virelai des marees", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836774", ncmId:"2085836774", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=碎浪之舞 Virelai des mar 原神&order=click"},
      {name:"歌裴莉娅的晨歌 Aubade of Coppelia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085836775", ncmId:"2085836775", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=歌裴莉娅的晨歌 Aubade of Co 原神&order=click"},
      {name:"科培琉司的辞行 Envoi of Coppelius", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2085833562", ncmId:"2085833562", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=科培琉司的辞行 Envoi of Cop 原神&order=click"},
    ]
  },
  // ===== 珍珠之歌3（version）=====
  { id:"109782606", name:"原神-珍珠之歌3 The Shimmering Voyage Vol. 3", type:"version", region:null, trackCount:68, releaseDate:"2023-07-25", version:"3.8",
    neteaseUrl:"https://music.163.com/#/album?id=170961185",
    neteaseAlbumId:"170961185",
    desc:"《原神》3.0回顾主题OST《珍珠之歌3 The Shimmering Voyage Vol. 3》正式上线，专辑分为《欢游，或流幻的梦景 La liesse, ou le fluide mirage des songes》、《世智诸相 Tathya-Samvrti》与《遐籁的轶诗 Anecdotes of Reverie》3张分碟，共收录68首由HOYO-MiX音乐团队为《原神》创作的原声音乐",
    tracks:[
      {name:"逸兴欢跃 Euphoric Ride", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982788", ncmId:"2068982788", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=逸兴欢跃 Euphoric Ride 原神&order=click"},
      {name:"飞车出发啦！ Let's Get Started!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981335", ncmId:"2068981335", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=飞车出发啦！ Let's Get Sta 原神&order=click"},
      {name:"市阛繁漫 Bustling Bazaar", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981336", ncmId:"2068981336", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=市阛繁漫 Bustling Bazaar 原神&order=click"},
      {name:"遐游香榭 Flanerie sur le marche", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982789", ncmId:"2068982789", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遐游香榭 Flanerie sur le 原神&order=click"},
      {name:"夜静更阑 Soothing Nightfall", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981337", ncmId:"2068981337", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夜静更阑 Soothing Nightf 原神&order=click"},
      {name:"暮夜绮想 Eventide Caprice", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982790", ncmId:"2068982790", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮夜绮想 Eventide Capric 原神&order=click"},
      {name:"欢笑的凯旋 Triumph of Mirth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981338", ncmId:"2068981338", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=欢笑的凯旋 Triumph of Mir 原神&order=click"},
      {name:"畅舒的行歌 Cheerful March", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982791", ncmId:"2068982791", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=畅舒的行歌 Cheerful March 原神&order=click"},
      {name:"谐惬的俚曲 Blissful Little Ditty", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981339", ncmId:"2068981339", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=谐惬的俚曲 Blissful Littl 原神&order=click"},
      {name:"适趣的韵调 Chirping With Glee", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981340", ncmId:"2068981340", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=适趣的韵调 Chirping With  原神&order=click"},
      {name:"黑水晶的远航 Voyage of the Black Crystal", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982792", ncmId:"2068982792", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=黑水晶的远航 Voyage of the 原神&order=click"},
      {name:"森萃的幻戏 Fantastical Fairytale", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981341", ncmId:"2068981341", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=森萃的幻戏 Fantastical Fa 原神&order=click"},
      {name:"澄寂的蜃梦 Soothing Slumber", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982793", ncmId:"2068982793", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=澄寂的蜃梦 Soothing Slumb 原神&order=click"},
      {name:"褪淡的思眷 Pensees tranquilles", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982794", ncmId:"2068982794", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=褪淡的思眷 Pensees tranqu 原神&order=click"},
      {name:"轻绎的柔愿 Les tendres souhaits", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982795", ncmId:"2068982795", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=轻绎的柔愿 Les tendres so 原神&order=click"},
      {name:"星芒若铃 Astral Chime", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981342", ncmId:"2068981342", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=星芒若铃 Astral Chime 原神&order=click"},
      {name:"清梦幽思 Dreamlike Reflection", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981343", ncmId:"2068981343", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清梦幽思 Dreamlike Refle 原神&order=click"},
      {name:"月露之行 Journey by the Moonlight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982796", ncmId:"2068982796", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月露之行 Journey by the  原神&order=click"},
      {name:"鸱枭孤歌之夜 The Owls' Nocturne", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982797", ncmId:"2068982797", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鸱枭孤歌之夜 The Owls' Noc 原神&order=click"},
      {name:"登临幽悄之塔 Towers of Afrasiab", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982798", ncmId:"2068982798", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=登临幽悄之塔 Towers of Afr 原神&order=click"},
      {name:"悠远的绘染 Foregone Depiction", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981344", ncmId:"2068981344", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悠远的绘染 Foregone Depic 原神&order=click"},
      {name:"遥天的图景 Distant Portrayal", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981345", ncmId:"2068981345", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遥天的图景 Distant Portra 原神&order=click"},
      {name:"险峙之刻 Moment of Conflict", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982799", ncmId:"2068982799", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=险峙之刻 Moment of Confl 原神&order=click"},
      {name:"白枝之梦 Dream of White Branches", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982800", ncmId:"2068982800", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白枝之梦 Dream of White  原神&order=click"},
      {name:"趣求法乐 With Witty Wit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981346", ncmId:"2068981346", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=趣求法乐 With Witty Wit 原神&order=click"},
      {name:"柔风浅酌 Sipping in the Soft Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982801", ncmId:"2068982801", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=柔风浅酌 Sipping in the  原神&order=click"},
      {name:"杏林静憩 Sanctuary for the Sick", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981348", ncmId:"2068981348", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=杏林静憩 Sanctuary for t 原神&order=click"},
      {name:"浮白载笔 Tipsy Poetry", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982802", ncmId:"2068982802", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浮白载笔 Tipsy Poetry 原神&order=click"},
      {name:"无忧的曲调 Melody of Utsava", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982803", ncmId:"2068982803", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无忧的曲调 Melody of Utsa 原神&order=click"},
      {name:"赤砂的承守 Descendants of Deshret", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982804", ncmId:"2068982804", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=赤砂的承守 Descendants of 原神&order=click"},
      {name:"花与梦的祝诞 Dance of Sabzeruz", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981349", ncmId:"2068981349", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=花与梦的祝诞 Dance of Sabz 原神&order=click"},
      {name:"灾咎之音 Note of Calamity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981350", ncmId:"2068981350", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灾咎之音 Note of Calamit 原神&order=click"},
      {name:"祸兆之律 Foreboding Beat", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981351", ncmId:"2068981351", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=祸兆之律 Foreboding Beat 原神&order=click"},
      {name:"虚愿难遂 Unrequited Yearning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981352", ncmId:"2068981352", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=虚愿难遂 Unrequited Year 原神&order=click"},
      {name:"诡越趋迎 Eccentric Reception", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981353", ncmId:"2068981353", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=诡越趋迎 Eccentric Recep 原神&order=click"},
      {name:"花镜百韵 Hyakuin of Blossoming Mirage", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982805", ncmId:"2068982805", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=花镜百韵 Hyakuin of Blos 原神&order=click"},
      {name:"末劫末见之刻 Moment of Tribulation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982806", ncmId:"2068982806", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=末劫末见之刻 Moment of Tri 原神&order=click"},
      {name:"窥间伺隙 Smiting Scope", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982807", ncmId:"2068982807", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=窥间伺隙 Smiting Scope 原神&order=click"},
      {name:"炽砂的崩坼 Crumbling Sands", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982808", ncmId:"2068982808", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炽砂的崩坼 Crumbling Sand 原神&order=click"},
      {name:"归风的轻语 Whisper of Weinlesefest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982809", ncmId:"2068982809", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=归风的轻语 Whisper of Wei 原神&order=click"},
      {name:"七荣的嗣世 Parcener of Heptas", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981354", ncmId:"2068981354", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=七荣的嗣世 Parcener of He 原神&order=click"},
      {name:"况复两心同 Two Hearts Rejoice", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982810", ncmId:"2068982810", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=况复两心同 Two Hearts Rej 原神&order=click"},
      {name:"指动字成 The Moving Finger Writes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982811", ncmId:"2068982811", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=指动字成 The Moving Fing 原神&order=click"},
      {name:"莲光的流沔 Inebriation of Raghs-e-Nilou", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982812", ncmId:"2068982812", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=莲光的流沔 Inebriation of 原神&order=click"},
      {name:"三时三觉 Trifaria Conscientia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981355", ncmId:"2068981355", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=三时三觉 Trifaria Consci 原神&order=click"},
      {name:"一空一切空 All in One, All in Vain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981356", ncmId:"2068981356", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=一空一切空 All in One, Al 原神&order=click"},
      {name:"幽玄有心 Heart of Yuugen", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981357", ncmId:"2068981357", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽玄有心 Heart of Yuugen 原神&order=click"},
      {name:"秋津的思忆 Remembrance of Akitsu", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981358", ncmId:"2068981358", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=秋津的思忆 Remembrance of 原神&order=click"},
      {name:"桃枝火鳞 The Blaze Lilies", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982813", ncmId:"2068982813", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=桃枝火鳞 The Blaze Lilie 原神&order=click"},
      {name:"寒木春华 First Blossom of Spring", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982814", ncmId:"2068982814", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寒木春华 First Blossom o 原神&order=click"},
      {name:"其名为群 The Name is Legion", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982815", ncmId:"2068982815", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=其名为群 The Name is Leg 原神&order=click"},
      {name:"遥世的夜歌 Serenade of the Distant Realm", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982816", ncmId:"2068982816", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遥世的夜歌 Serenade of th 原神&order=click"},
      {name:"缄锁的灾沴 Occluded Blight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981359", ncmId:"2068981359", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=缄锁的灾沴 Occluded Bligh 原神&order=click"},
      {name:"风念月思 Love Is in the Air", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981360", ncmId:"2068981360", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风念月思 Love Is in the  原神&order=click"},
      {name:"煌绚的旅路 Heliacal Path", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982817", ncmId:"2068982817", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=煌绚的旅路 Heliacal Path 原神&order=click"},
      {name:"初火的残辉 Glowing Embers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982818", ncmId:"2068982818", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=初火的残辉 Glowing Embers 原神&order=click"},
      {name:"白草的决彻 Purposeful Purity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982819", ncmId:"2068982819", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白草的决彻 Purposeful Pur 原神&order=click"},
      {name:"春脉如弦 Pulse of Spring", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981361", ncmId:"2068981361", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=春脉如弦 Pulse of Spring 原神&order=click"},
      {name:"正识的荣冕 Coronation of Providence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982820", ncmId:"2068982820", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=正识的荣冕 Coronation of  原神&order=click"},
      {name:"余叹远昔 A Pensive Sigh", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982821", ncmId:"2068982821", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=余叹远昔 A Pensive Sigh 原神&order=click"},
      {name:"共逐星华 Chasing Starlight With You", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981362", ncmId:"2068981362", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=共逐星华 Chasing Starlig 原神&order=click"},
      {name:"清晶的绮梦 Crystalline Reverie", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982822", ncmId:"2068982822", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清晶的绮梦 Crystalline Re 原神&order=click"},
      {name:"诸相忆念 Dharana Iaksana", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982823", ncmId:"2068982823", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=诸相忆念 Dharana Iaksana 原神&order=click"},
      {name:"召唤王的决意 Invokation Game", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982824", ncmId:"2068982824", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=召唤王的决意 Invokation Ga 原神&order=click"},
      {name:"千景巡歌 Voyage Suite", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981363", ncmId:"2068981363", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=千景巡歌 Voyage Suite 原神&order=click"},
      {name:"三千娑世御咏歌(演绎版) Polumnia Omnia (Performance Version)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068981364", ncmId:"2068981364", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=三千娑世御咏歌(演绎版) Polumni 原神&order=click"},
      {name:"空谷皎皎 Virtuous Guardian", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982826", ncmId:"2068982826", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空谷皎皎 Virtuous Guardi 原神&order=click"},
      {name:"致终幕的欢宴 The Final Feast", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2068982827", ncmId:"2068982827", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=致终幕的欢宴 The Final Fea 原神&order=click"},
    ]
  },
  // ===== 啁哳流变之砂（scene）=====
  { id:"380641716", name:"原神-啁哳流变之砂 The Unfathomable Sand Dunes", type:"scene", region:"sumeru", trackCount:108, releaseDate:"2023-04-18", version:"3.4",
    neteaseUrl:"https://music.163.com/#/album?id=164280393",
    neteaseAlbumId:"164280393",
    desc:"《原神》第二张须弥篇OST《啁哳流变之砂 The Unfathomable Sand Dunes》正式上线，专辑分为《风沙往事 Sandstorm Remembrances》《沙海的离民 Desert Exodus》与《须弥斗战篇2 Battles of Sumeru 2》3张分碟，共收录108首由HOYO-MiX音乐团队为《原神》须弥地区创作的原声音乐",
    tracks:[
      {name:"斯露莎的歌 Sorush's Purity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862691", ncmId:"2041862691", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=斯露莎的歌 Sorush's Purit 原神&order=click"},
      {name:"灵光的回响 Resonance of Khvarena", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862692", ncmId:"2041862692", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灵光的回响 Resonance of K 原神&order=click"},
      {name:"花与树的女儿们 Maidens of Sanctity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859147", ncmId:"2041859147", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=花与树的女儿们 Maidens of S 原神&order=click"},
      {name:"女主人的叮咛 The Caress of Three Mothers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862693", ncmId:"2041862693", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=女主人的叮咛 The Caress of 原神&order=click"},
      {name:"神鸟栖居之处 Where Simurgh Rests", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862694", ncmId:"2041862694", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=神鸟栖居之处 Where Simurgh 原神&order=click"},
      {name:"万千蕊芯之梦 Fantasy of Ten Thousand Blossoms", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862695", ncmId:"2041862695", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=万千蕊芯之梦 Fantasy of Te 原神&order=click"},
      {name:"生命受祝之所 Dirge of Newborn Life", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862696", ncmId:"2041862696", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=生命受祝之所 Dirge of Newb 原神&order=click"},
      {name:"无忧的眠梦 Undisturbed Tranquility", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862697", ncmId:"2041862697", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无忧的眠梦 Undisturbed Tr 原神&order=click"},
      {name:"绿洲的蜃影 Mirage of the Oasis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859148", ncmId:"2041859148", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绿洲的蜃影 Mirage of the  原神&order=click"},
      {name:"孤客之旅 Lonesome Road", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862698", ncmId:"2041862698", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=孤客之旅 Lonesome Road 原神&order=click"},
      {name:"迷失之叹 Grief of the Lost", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862699", ncmId:"2041862699", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=迷失之叹 Grief of the Lo 原神&order=click"},
      {name:"分歧的道路 Dividing Paths", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859149", ncmId:"2041859149", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=分歧的道路 Dividing Paths 原神&order=click"},
      {name:"沙丘上的曙光 Dawnlight Over Dunes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862700", ncmId:"2041862700", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沙丘上的曙光 Dawnlight Ove 原神&order=click"},
      {name:"沙蝎之舞 Dance of Scorpions", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862701", ncmId:"2041862701", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沙蝎之舞 Dance of Scorpi 原神&order=click"},
      {name:"荒沙与新月 Golden Crescent", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862702", ncmId:"2041862702", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荒沙与新月 Golden Crescen 原神&order=click"},
      {name:"千夜的遗珠 A Pearl Amongst Legends", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862703", ncmId:"2041862703", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=千夜的遗珠 A Pearl Amongs 原神&order=click"},
      {name:"大漠虫鸣 Hymn of Cicadas", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859150", ncmId:"2041859150", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=大漠虫鸣 Hymn of Cicadas 原神&order=click"},
      {name:"花海之梦 Simurgh's Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859151", ncmId:"2041859151", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=花海之梦 Simurgh's Dream 原神&order=click"},
      {name:"月光的祝福 Taabak Laylatak", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862704", ncmId:"2041862704", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月光的祝福 Taabak Laylata 原神&order=click"},
      {name:"浪客的安歇 Resting Rogues", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859152", ncmId:"2041859152", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浪客的安歇 Resting Rogues 原神&order=click"},
      {name:"深秘的险境 Perilous Hollow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859153", ncmId:"2041859153", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深秘的险境 Perilous Hollo 原神&order=click"},
      {name:"荒废的预言 Omen of Desolation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859154", ncmId:"2041859154", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荒废的预言 Omen of Desola 原神&order=click"},
      {name:"孤独的渊薮 Solitary Breach", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862705", ncmId:"2041862705", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=孤独的渊薮 Solitary Breac 原神&order=click"},
      {name:"荆棘丛生之地 Ghastly Badlands", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859155", ncmId:"2041859155", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荆棘丛生之地 Ghastly Badla 原神&order=click"},
      {name:"残迹幽影 Shadow in Ruins", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859156", ncmId:"2041859156", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=残迹幽影 Shadow in Ruins 原神&order=click"},
      {name:"受诅的泽地 Abominable Bog", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862706", ncmId:"2041862706", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=受诅的泽地 Abominable Bog 原神&order=click"},
      {name:"毒虫伏行之处 Where Vermin Crawl", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862707", ncmId:"2041862707", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=毒虫伏行之处 Where Vermin  原神&order=click"},
      {name:"旧梦腐朽之所 Where Dreams Putrify", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862708", ncmId:"2041862708", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=旧梦腐朽之所 Where Dreams  原神&order=click"},
      {name:"葱茏的梦乡 Pairidaeza", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862709", ncmId:"2041862709", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=葱茏的梦乡 Pairidaeza 原神&order=click"},
      {name:"她的期许 Her Wishes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862710", ncmId:"2041862710", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=她的期许 Her Wishes 原神&order=click"},
      {name:"空虚的愿景 Oracle of the Void", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862711", ncmId:"2041862711", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空虚的愿景 Oracle of the  原神&order=click"},
      {name:"往昔的乐园 Once-Joyful Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859157", ncmId:"2041859157", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=往昔的乐园 Once-Joyful Dr 原神&order=click"},
      {name:"扬尘如幕 Kingdom of Dust", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862712", ncmId:"2041862712", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=扬尘如幕 Kingdom of Dust 原神&order=click"},
      {name:"黄砂为衾 Empire of Sand", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859158", ncmId:"2041859158", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=黄砂为衾 Empire of Sand 原神&order=click"},
      {name:"香料之路 Spice Road", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862713", ncmId:"2041862713", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=香料之路 Spice Road 原神&order=click"},
      {name:"失忆的诸国 Realms of Amnesia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862714", ncmId:"2041862714", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=失忆的诸国 Realms of Amne 原神&order=click"},
      {name:"镀金的旅途 Gilded Journey", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862715", ncmId:"2041862715", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=镀金的旅途 Gilded Journey 原神&order=click"},
      {name:"众砾的汪洋 Ocean of Grains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859159", ncmId:"2041859159", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=众砾的汪洋 Ocean of Grain 原神&order=click"},
      {name:"砂海的摇篮曲 Desert Lullaby", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862716", ncmId:"2041862716", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=砂海的摇篮曲 Desert Lullab 原神&order=click"},
      {name:"褪色的眷恋 The Crescent Moon's Waning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862717", ncmId:"2041862717", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=褪色的眷恋 The Crescent M 原神&order=click"},
      {name:"故国的回忆 Memories of Gurabad", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859160", ncmId:"2041859160", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=故国的回忆 Memories of Gu 原神&order=click"},
      {name:"归巢的猎鹰 Lo, There Do I See The Falcon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862718", ncmId:"2041862718", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=归巢的猎鹰 Lo, There Do I 原神&order=click"},
      {name:"安睡之所 Where She Will Return", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862719", ncmId:"2041862719", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=安睡之所 Where She Will  原神&order=click"},
      {name:"蛇蝎无眠 Those Who Dream No Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859161", ncmId:"2041859161", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蛇蝎无眠 Those Who Dream 原神&order=click"},
      {name:"死寂的殿堂 The Temple Conquered by Death", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862720", ncmId:"2041862720", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=死寂的殿堂 The Temple Con 原神&order=click"},
      {name:"遗落的哀歌 Lamenting Torrent of Oblivion", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859162", ncmId:"2041859162", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遗落的哀歌 Lamenting Torr 原神&order=click"},
      {name:"赤砂的思慕 Debris of the Beloved", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862721", ncmId:"2041862721", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=赤砂的思慕 Debris of the  原神&order=click"},
      {name:"毒虫之穴 Vermin Nest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859163", ncmId:"2041859163", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=毒虫之穴 Vermin Nest 原神&order=click"},
      {name:"古城的低语 Gurabad's Whisper", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859164", ncmId:"2041859164", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=古城的低语 Gurabad's Whis 原神&order=click"},
      {name:"砂下秘辛 Buried Mysteries", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859165", ncmId:"2041859165", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=砂下秘辛 Buried Mysterie 原神&order=click"},
      {name:"诸绿洲中的金杯 Gold Cup of Oases", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859166", ncmId:"2041859166", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=诸绿洲中的金杯 Gold Cup of  原神&order=click"},
      {name:"流沙的缱绻 Lingering Vipers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862722", ncmId:"2041862722", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流沙的缱绻 Lingering Vipe 原神&order=click"},
      {name:"守护者的思眷 Aspiration of Guardians", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859167", ncmId:"2041859167", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=守护者的思眷 Aspiration of 原神&order=click"},
      {name:"宥谧宁息之风 Wind of Tranquility", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859168", ncmId:"2041859168", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=宥谧宁息之风 Wind of Tranq 原神&order=click"},
      {name:"沙民的庇护所 Settlement for Exiles", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859169", ncmId:"2041859169", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沙民的庇护所 Settlement fo 原神&order=click"},
      {name:"镌刻遥梦之铭 Inscription of Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862723", ncmId:"2041862723", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=镌刻遥梦之铭 Inscription o 原神&order=click"},
      {name:"千世传述之愿 Vow of a Thousand Generations", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859170", ncmId:"2041859170", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=千世传述之愿 Vow of a Thou 原神&order=click"},
      {name:"灼燃的残光 Smoldering Glow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859171", ncmId:"2041859171", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灼燃的残光 Smoldering Glo 原神&order=click"},
      {name:"余威犹存 Ruins of Scorching Might", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862724", ncmId:"2041862724", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=余威犹存 Ruins of Scorch 原神&order=click"},
      {name:"抚今惟昔 Now and Then", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862725", ncmId:"2041862725", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=抚今惟昔 Now and Then 原神&order=click"},
      {name:"旧思缅邈 Distant Retrospection", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862726", ncmId:"2041862726", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=旧思缅邈 Distant Retrosp 原神&order=click"},
      {name:"遗甃轸念 Reminiscences of Remnants", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862727", ncmId:"2041862727", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遗甃轸念 Reminiscences o 原神&order=click"},
      {name:"深黯之地 Land of Hidden Depths", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862728", ncmId:"2041862728", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深黯之地 Land of Hidden  原神&order=click"},
      {name:"缄秘的影迹 Shade of Reticent Conundrums", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862729", ncmId:"2041862729", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=缄秘的影迹 Shade of Retic 原神&order=click"},
      {name:"失殒的旧宴 Past Repast", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859172", ncmId:"2041859172", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=失殒的旧宴 Past Repast 原神&order=click"},
      {name:"沦没的誓愿 Crumbled Pledge", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862730", ncmId:"2041862730", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沦没的誓愿 Crumbled Pledg 原神&order=click"},
      {name:"诸世的阶梯 Stairway of Neterikhet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862731", ncmId:"2041862731", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=诸世的阶梯 Stairway of Ne 原神&order=click"},
      {name:"炽天的辉舟 Millennial Sails", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862732", ncmId:"2041862732", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炽天的辉舟 Millennial Sai 原神&order=click"},
      {name:"赤沙之眼 Eye of Deshret", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862733", ncmId:"2041862733", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=赤沙之眼 Eye of Deshret 原神&order=click"},
      {name:"空想的落音 Falling Fantasy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859173", ncmId:"2041859173", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空想的落音 Falling Fantas 原神&order=click"},
      {name:"消泯的终末 Fading Finality", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862734", ncmId:"2041862734", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=消泯的终末 Fading Finalit 原神&order=click"},
      {name:"远逝的回响 Echoes of Distant Past", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859174", ncmId:"2041859174", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=远逝的回响 Echoes of Dist 原神&order=click"},
      {name:"七荣的陵殿 Steps to Heptas", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862735", ncmId:"2041862735", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=七荣的陵殿 Steps to Hepta 原神&order=click"},
      {name:"伏谏之刻 Juncture of Admonition", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862736", ncmId:"2041862736", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=伏谏之刻 Juncture of Adm 原神&order=click"},
      {name:"沙衍绿碧 Emerald in the Desert", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862737", ncmId:"2041862737", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沙衍绿碧 Emerald in the  原神&order=click"},
      {name:"遐方乐土 Elusive Elysium", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862738", ncmId:"2041862738", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遐方乐土 Elusive Elysium 原神&order=click"},
      {name:"绿松石的夜歌 Serenade of Callais", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859175", ncmId:"2041859175", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绿松石的夜歌 Serenade of C 原神&order=click"},
      {name:"永世的酣梦 Reverie of Eternity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859176", ncmId:"2041859176", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=永世的酣梦 Reverie of Ete 原神&order=click"},
      {name:"惘惑漠漠 Dust-Swept Perplexity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859177", ncmId:"2041859177", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=惘惑漠漠 Dust-Swept Perp 原神&order=click"},
      {name:"望尘行迹 Following the Sands' Trail", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862739", ncmId:"2041862739", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=望尘行迹 Following the S 原神&order=click"},
      {name:"往泪尽之地 To the Land of Desperation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862740", ncmId:"2041862740", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=往泪尽之地 To the Land of 原神&order=click"},
      {name:"炀旱的岩谷 Arid Canyon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859178", ncmId:"2041859178", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炀旱的岩谷 Arid Canyon 原神&order=click"},
      {name:"荒落的沙径 Deserted Path to Desert", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859179", ncmId:"2041859179", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荒落的沙径 Deserted Path  原神&order=click"},
      {name:"艰厄漫途 Through Predicaments", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859180", ncmId:"2041859180", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=艰厄漫途 Through Predica 原神&order=click"},
      {name:"终至月明 To the Crescent Moon's Shimmer", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862741", ncmId:"2041862741", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=终至月明 To the Crescent 原神&order=click"},
      {name:"星霜的余音 Echoes of Ages", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862742", ncmId:"2041862742", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=星霜的余音 Echoes of Ages 原神&order=click"},
      {name:"遗风逸尘 Obliterated Dust", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859181", ncmId:"2041859181", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遗风逸尘 Obliterated Dus 原神&order=click"},
      {name:"邃世忧怀 Ancient Anamnesis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862743", ncmId:"2041862743", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=邃世忧怀 Ancient Anamnes 原神&order=click"},
      {name:"迢遥的蜃景 Obscure Mirage", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862744", ncmId:"2041862744", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=迢遥的蜃景 Obscure Mirage 原神&order=click"},
      {name:"瀚漠冥茫 Nebulous Dunes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859182", ncmId:"2041859182", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=瀚漠冥茫 Nebulous Dunes 原神&order=click"},
      {name:"炽风苦旅 On the Barren Sands", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859183", ncmId:"2041859183", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炽风苦旅 On the Barren S 原神&order=click"},
      {name:"逾沙轶漠 Across the Aridisols", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862745", ncmId:"2041862745", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=逾沙轶漠 Across the Arid 原神&order=click"},
      {name:"暮夜茕行 Solitary Night Wanderings", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862746", ncmId:"2041862746", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮夜茕行 Solitary Night  原神&order=click"},
      {name:"沙与月的弦音 Chords of Sand and Moon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862747", ncmId:"2041862747", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沙与月的弦音 Chords of San 原神&order=click"},
      {name:"荒夜的阵风 Breeze in the Arid Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859184", ncmId:"2041859184", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荒夜的阵风 Breeze in the  原神&order=click"},
      {name:"星月寂阒 Hushed Gleam", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862748", ncmId:"2041862748", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=星月寂阒 Hushed Gleam 原神&order=click"},
      {name:"萦思寥落 Lingering Thoughts", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862749", ncmId:"2041862749", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=萦思寥落 Lingering Thoug 原神&order=click"},
      {name:"幽壑深渺 Profound Ravines", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862750", ncmId:"2041862750", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽壑深渺 Profound Ravine 原神&order=click"},
      {name:"绝域危途 Perilous Exploration", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862751", ncmId:"2041862751", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绝域危途 Perilous Explor 原神&order=click"},
      {name:"净念相继 Benevolence Bequeathed", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859185", ncmId:"2041859185", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=净念相继 Benevolence Beq 原神&order=click"},
      {name:"流金的烈怒 Wrathful Streaming Gold", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862752", ncmId:"2041862752", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流金的烈怒 Wrathful Strea 原神&order=click"},
      {name:"星灭光离 Across Dimming Asterisms", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859186", ncmId:"2041859186", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=星灭光离 Across Dimming  原神&order=click"},
      {name:"狮尾之舞 Swirls of Shamshir", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859187", ncmId:"2041859187", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=狮尾之舞 Swirls of Shams 原神&order=click"},
      {name:"赭泉酩旋 Swirls of Sachmis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862753", ncmId:"2041862753", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=赭泉酩旋 Swirls of Sachm 原神&order=click"},
      {name:"六轮一露狂诗曲 Rhapsodia Roscida", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859188", ncmId:"2041859188", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=六轮一露狂诗曲 Rhapsodia Ro 原神&order=click"},
      {name:"五相常寂 Quintempus Niteastetae", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041862754", ncmId:"2041862754", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=五相常寂 Quintempus Nite 原神&order=click"},
      {name:"三千娑世御咏歌 Polumnia Omnia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859189", ncmId:"2041859189", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=三千娑世御咏歌 Polumnia Omn 原神&order=click"},
      {name:"噬神巨蛇的狂舞 God-Devouring Mania", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2041859190", ncmId:"2041859190", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=噬神巨蛇的狂舞 God-Devourin 原神&order=click"},
    ]
  },
  // ===== 闪耀的群星3（character）=====
  { id:"605218218", name:"原神-闪耀的群星3 The Stellar Moments Vol. 3", type:"character", region:null, trackCount:26, releaseDate:"2023-01-16", version:"3.0",
    neteaseUrl:"https://music.163.com/#/album?id=158195621",
    neteaseAlbumId:"158195621",
    desc:"《原神》角色主题OST《闪耀的群星3 The Stellar Moments Vol. 3》正式上线，共收录26首由HOYO-MiX音乐团队为《原神》游戏角色创作的原声音乐",
    tracks:[
      {name:"高光时刻 Time to Shine", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014246618", ncmId:"2014246618", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=高光时刻 Time to Shine 原神&order=click"},
      {name:"豪荡戏台 The Spotlight's on Me!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014246619", ncmId:"2014246619", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=豪荡戏台 The Spotlight's 原神&order=click"},
      {name:"犬帅稔谋 Astute and Fearless Leader", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014246620", ncmId:"2014246620", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=犬帅稔谋 Astute and Fear 原神&order=click"},
      {name:"霞袂飘飏 As Charming as Ever", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014247579", ncmId:"2014247579", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=霞袂飘飏 As Charming as  原神&order=click"},
      {name:"霜翎犹敛 Days Free of Anguish", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014246621", ncmId:"2014246621", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=霜翎犹敛 Days Free of An 原神&order=click"},
      {name:"鹤鸣清唳 The Crane Cries", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014246622", ncmId:"2014246622", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鹤鸣清唳 The Crane Cries 原神&order=click"},
      {name:"快意新词 Chapter of a New Era", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014246623", ncmId:"2014246623", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=快意新词 Chapter of a Ne 原神&order=click"},
      {name:"变化神通 As Miko Pleases", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014247580", ncmId:"2014247580", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=变化神通 As Miko Pleases 原神&order=click"},
      {name:"天狐外道 Nothing but Trickery", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014246624", ncmId:"2014246624", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=天狐外道 Nothing but Tri 原神&order=click"},
      {name:"贞木其心 Wishes Unspoken", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014246625", ncmId:"2014246625", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=贞木其心 Wishes Unspoken 原神&order=click"},
      {name:"行水盈盈 Serene and Fathomless", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014246626", ncmId:"2014246626", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=行水盈盈 Serene and Fath 原神&order=click"},
      {name:"疏而不失 There Is No Escape", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014246627", ncmId:"2014246627", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=疏而不失 There Is No Esc 原神&order=click"},
      {name:"润雨遐踪 Graceful Dexterity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014247581", ncmId:"2014247581", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=润雨遐踪 Graceful Dexter 原神&order=click"},
      {name:"捷才疾霆 Adroit Deputy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014256628", ncmId:"2014256628", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=捷才疾霆 Adroit Deputy 原神&order=click"},
      {name:"蹑风捕迹 Storm Chaser", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014247582", ncmId:"2014247582", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蹑风捕迹 Storm Chaser 原神&order=click"},
      {name:"遥夜华竞 Evening Luxury", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014256629", ncmId:"2014256629", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遥夜华竞 Evening Luxury 原神&order=click"},
      {name:"绰巡林风 Winding Through Avidya", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014256630", ncmId:"2014256630", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绰巡林风 Winding Through 原神&order=click"},
      {name:"撷萃漫想 Caprice of the Leaves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014256631", ncmId:"2014256631", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=撷萃漫想 Caprice of the  原神&order=click"},
      {name:"多谢惠顾！ Thanks for Your Patronage", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014247583", ncmId:"2014247583", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=多谢惠顾！ Thanks for You 原神&order=click"},
      {name:"九弓的弦咏 Chant of Nine Bows", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014256632", ncmId:"2014256632", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=九弓的弦咏 Chant of Nine  原神&order=click"},
      {name:"缄秘的行律 Order of Silence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014256633", ncmId:"2014256633", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=缄秘的行律 Order of Silen 原神&order=click"},
      {name:"赤沙的玉馈 Nephrite of Deshret", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014256634", ncmId:"2014256634", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=赤沙的玉馈 Nephrite of De 原神&order=click"},
      {name:"七域的蕖华 Lotus of Haftkarsvar", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014256635", ncmId:"2014256635", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=七域的蕖华 Lotus of Haftk 原神&order=click"},
      {name:"此夕星游 Surreal Noctivaga", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014247584", ncmId:"2014247584", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=此夕星游 Surreal Noctiva 原神&order=click"},
      {name:"窕梦的祝诞 Dreamy Felicitation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014247585", ncmId:"2014247585", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=窕梦的祝诞 Dreamy Felicit 原神&order=click"},
      {name:"净善的遐歌 Surasthana Fantasia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2014247586", ncmId:"2014247586", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=净善的遐歌 Surasthana Fan 原神&order=click"},
    ]
  },
  // ===== 智妙明论之林（scene）=====
  { id:"121197726", name:"原神-智妙明论之林 Forest of Jnana and Vidya", type:"scene", region:"sumeru", trackCount:100, releaseDate:"2022-10-19", version:"3.0",
    neteaseUrl:"https://music.163.com/#/album?id=153732117",
    neteaseAlbumId:"153732117",
    desc:"《原神》须弥篇OST《智妙明论之林 Forest of Jnana and Vidya》正式上线，专辑分为《掩冉众叶的居所 Dwelling Where Everlasting Spring Abides》《奥秘栖隐的林泽 Woods, Rivers and Mysteries》《死生流转真如 Eternal Antagonism Between Life and Death》与《须弥斗战篇 Battles of Sumeru》4张分碟，共收录100首由HOYO-MiX音乐团队为《原神》须弥地区创作的原声音乐。 须弥篇精选曲目由伦敦交响乐团与民乐艺术家演奏，分别于Abbey Road Studios、Redfort Studio、Air-Edel Recording Studios、Smecky Music Studio、Jintian Recording Studio 金田录音棚完成录制",
    tracks:[
      {name:"须弥 Sumeru", popularity:82, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141905", ncmId:"1992141905", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=须弥 Sumeru 原神&order=click"},
      {name:"树与花的旋舞 Whirling of Leaves and Petals", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139159", ncmId:"1992139159", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=树与花的旋舞 Whirling of L 原神&order=click"},
      {name:"清风散林缬 Flickering Shadows of Trees", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139160", ncmId:"1992139160", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清风散林缬 Flickering Sha 原神&order=click"},
      {name:"几初的智愿 For Riddles, for Wonders", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141906", ncmId:"1992141906", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=几初的智愿 For Riddles, f 原神&order=click"},
      {name:"常绿的希冀 Evergreen Wish", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139161", ncmId:"1992139161", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=常绿的希冀 Evergreen Wish 原神&order=click"},
      {name:"薄暮的欢叹 Many-Colored Smiles and Tears", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139162", ncmId:"1992139162", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=薄暮的欢叹 Many-Colored S 原神&order=click"},
      {name:"香林繁露之夜 Overnight Dew in the Woods", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139163", ncmId:"1992139163", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=香林繁露之夜 Overnight Dew 原神&order=click"},
      {name:"瑶木静意之思 Thoughts and Prayers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141907", ncmId:"1992141907", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=瑶木静意之思 Thoughts and  原神&order=click"},
      {name:"眠时光明 Those Lucid Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141908", ncmId:"1992141908", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=眠时光明 Those Lucid Dre 原神&order=click"},
      {name:"静谧的星夜 Silent Starry Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139164", ncmId:"1992139164", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静谧的星夜 Silent Starry  原神&order=click"},
      {name:"慧光启曙 Fresh Breezes of Dawn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139165", ncmId:"1992139165", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=慧光启曙 Fresh Breezes o 原神&order=click"},
      {name:"宴语韵悠悠 Halcyon Times", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139166", ncmId:"1992139166", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=宴语韵悠悠 Halcyon Times 原神&order=click"},
      {name:"于智境谛思 Return to Trueness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141909", ncmId:"1992141909", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=于智境谛思 Return to True 原神&order=click"},
      {name:"喧繁之港 Hustle and Bustle of Ormos", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139167", ncmId:"1992139167", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=喧繁之港 Hustle and Bust 原神&order=click"},
      {name:"商港晚憩 End of the Feast", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139168", ncmId:"1992139168", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=商港晚憩 End of the Feas 原神&order=click"},
      {name:"熙攘的街市 Bustling Streets", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141910", ncmId:"1992141910", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=熙攘的街市 Bustling Stree 原神&order=click"},
      {name:"阑珊夜色 Sleepless Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139169", ncmId:"1992139169", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=阑珊夜色 Sleepless Night 原神&order=click"},
      {name:"葳蕤林野间 Village Surrounded by Green", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141911", ncmId:"1992141911", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=葳蕤林野间 Village Surrou 原神&order=click"},
      {name:"黛绿的夜话 Enchanting Bedtime Stories", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141912", ncmId:"1992141912", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=黛绿的夜话 Enchanting Bed 原神&order=click"},
      {name:"郁灼的前哨 Scorching Outpost", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139170", ncmId:"1992139170", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=郁灼的前哨 Scorching Outp 原神&order=click"},
      {name:"不移的恭默 Unyielding Witness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139171", ncmId:"1992139171", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不移的恭默 Unyielding Wit 原神&order=click"},
      {name:"边沙聚垒障 In Yonder Ribat", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141913", ncmId:"1992141913", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=边沙聚垒障 In Yonder Riba 原神&order=click"},
      {name:"戒惕的注视 Vigilant Minders", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141914", ncmId:"1992141914", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=戒惕的注视 Vigilant Minde 原神&order=click"},
      {name:"深林杳杳 Forest in the Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139172", ncmId:"1992139172", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深林杳杳 Forest in the L 原神&order=click"},
      {name:"卉木萋萋 Rustling of Tender Foliage", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141915", ncmId:"1992141915", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=卉木萋萋 Rustling of Ten 原神&order=click"},
      {name:"霁野漫步 A Desultory Stroll", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141916", ncmId:"1992141916", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=霁野漫步 A Desultory Str 原神&order=click"},
      {name:"漾影逐波 Chasing the Reflection", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139173", ncmId:"1992139173", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=漾影逐波 Chasing the Ref 原神&order=click"},
      {name:"碧草柔风 As the Soft Wind Blows", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139174", ncmId:"1992139174", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=碧草柔风 As the Soft Win 原神&order=click"},
      {name:"倦慵的片刻 Languid and Quiet Moment", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139175", ncmId:"1992139175", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=倦慵的片刻 Languid and Qu 原神&order=click"},
      {name:"叶丛间的月夜 Moonlit Night in Sumeru", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141917", ncmId:"1992141917", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=叶丛间的月夜 Moonlit Night 原神&order=click"},
      {name:"无羁的漫游 Vagrant Wandering", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141918", ncmId:"1992141918", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无羁的漫游 Vagrant Wander 原神&order=click"},
      {name:"酣睡的郁林 A Drowsy Sensation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141919", ncmId:"1992141919", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=酣睡的郁林 A Drowsy Sensa 原神&order=click"},
      {name:"绿枝新柔 Ethereal Mildness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141920", ncmId:"1992141920", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绿枝新柔 Ethereal Mildne 原神&order=click"},
      {name:"若木的沈唱 Resonant Chant in the Woods", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139176", ncmId:"1992139176", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=若木的沈唱 Resonant Chant 原神&order=click"},
      {name:"盈流慈水 Varuna's Mercy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141921", ncmId:"1992141921", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=盈流慈水 Varuna's Mercy 原神&order=click"},
      {name:"茂林巡行 Jungle Wanderers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141922", ncmId:"1992141922", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=茂林巡行 Jungle Wanderer 原神&order=click"},
      {name:"仁柔的烟林 Dissipating Mist", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139177", ncmId:"1992139177", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=仁柔的烟林 Dissipating Mi 原神&order=click"},
      {name:"露湿的林莽 Dewy Morn in the Forest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139178", ncmId:"1992139178", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=露湿的林莽 Dewy Morn in t 原神&order=click"},
      {name:"流泉铮淙的夜想 Stream of Twilight Thoughts", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141923", ncmId:"1992141923", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流泉铮淙的夜想 Stream of Tw 原神&order=click"},
      {name:"林籁暮曲 Hymns of Eventide", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141924", ncmId:"1992141924", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=林籁暮曲 Hymns of Eventi 原神&order=click"},
      {name:"泠波汩汩的微语 Over the Tumbling Rivulet", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139179", ncmId:"1992139179", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=泠波汩汩的微语 Over the Tum 原神&order=click"},
      {name:"空谷传响 A Shallow Promise", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141925", ncmId:"1992141925", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空谷传响 A Shallow Promi 原神&order=click"},
      {name:"芳林徘徊 Lost in Sweet Gentle Breezes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139180", ncmId:"1992139180", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=芳林徘徊 Lost in Sweet G 原神&order=click"},
      {name:"幽谷冥冥 Into the Valley of Solitude", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141926", ncmId:"1992141926", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽谷冥冥 Into the Valley 原神&order=click"},
      {name:"青藤静掩的愁闷 Speechless Sorrows", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139181", ncmId:"1992139181", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=青藤静掩的愁闷 Speechless S 原神&order=click"},
      {name:"残夜余音 Faint Afterglow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139182", ncmId:"1992139182", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=残夜余音 Faint Afterglow 原神&order=click"},
      {name:"凉风暂歇之时 A Puff of Cool Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141927", ncmId:"1992141927", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=凉风暂歇之时 A Puff of Coo 原神&order=click"},
      {name:"暮星轻语之刻 A Whisper of Evening Star", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141928", ncmId:"1992141928", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮星轻语之刻 A Whisper of  原神&order=click"},
      {name:"远行的思愿 Distant Yearning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992139183", ncmId:"1992139183", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=远行的思愿 Distant Yearni 原神&order=click"},
      {name:"邃风的崤谷 Funneled Gorge", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992141929", ncmId:"1992141929", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=邃风的崤谷 Funneled Gorge 原神&order=click"},
      {name:"白木的追忆 Whitewood Memorabilia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343566", ncmId:"1992343566", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白木的追忆 Whitewood Memo 原神&order=click"},
      {name:"随风而逝的旧梦 Gone With the Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344583", ncmId:"1992344583", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=随风而逝的旧梦 Gone With th 原神&order=click"},
      {name:"莹澈的夜 Transparent Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343567", ncmId:"1992343567", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=莹澈的夜 Transparent Nig 原神&order=click"},
      {name:"凄寥的表记 Tangled Vines", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344584", ncmId:"1992344584", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=凄寥的表记 Tangled Vines 原神&order=click"},
      {name:"诗绪萦怀 Lingering Memories", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343568", ncmId:"1992343568", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=诗绪萦怀 Lingering Memor 原神&order=click"},
      {name:"荼诃遗旧 Vestige of Dahri", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344585", ncmId:"1992344585", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荼诃遗旧 Vestige of Dahr 原神&order=click"},
      {name:"尘封的往事 Dust-Laden Recollections", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344586", ncmId:"1992344586", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=尘封的往事 Dust-Laden Rec 原神&order=click"},
      {name:"静夜驰想 Midnight Reflections", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344587", ncmId:"1992344587", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静夜驰想 Midnight Reflec 原神&order=click"},
      {name:"孤星的憧憬 Lonely Star's Longing", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344588", ncmId:"1992344588", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=孤星的憧憬 Lonely Star's  原神&order=click"},
      {name:"弢跡匿光 In the Solemn Gloom", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343569", ncmId:"1992343569", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=弢跡匿光 In the Solemn G 原神&order=click"},
      {name:"遗诫犹在 Faith in the Percept", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344589", ncmId:"1992344589", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遗诫犹在 Faith in the Pe 原神&order=click"},
      {name:"星月之路 A Luminous Path", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344590", ncmId:"1992344590", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=星月之路 A Luminous Path 原神&order=click"},
      {name:"流萤明灭 Dance With Fireflies", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344591", ncmId:"1992344591", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流萤明灭 Dance With Fire 原神&order=click"},
      {name:"月辉低吟 Silky Crooning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344592", ncmId:"1992344592", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月辉低吟 Silky Crooning 原神&order=click"},
      {name:"劫波破执 Beyond Klesha", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343570", ncmId:"1992343570", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=劫波破执 Beyond Klesha 原神&order=click"},
      {name:"沃土新芽的曲调 Melody of Bright New Buds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343571", ncmId:"1992343571", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沃土新芽的曲调 Melody of Br 原神&order=click"},
      {name:"颠倒梦想的曲调 Melody of Sprouting Flowers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344593", ncmId:"1992344593", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=颠倒梦想的曲调 Melody of Sp 原神&order=click"},
      {name:"晨曦初露的曲调 Melody of Fresh Dewdrops", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344594", ncmId:"1992344594", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晨曦初露的曲调 Melody of Fr 原神&order=click"},
      {name:"生命之谷的曲调 Melody of Hidden Seeds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344595", ncmId:"1992344595", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=生命之谷的曲调 Melody of Hi 原神&order=click"},
      {name:"和合大梦的曲调 Melody of Brave Seeds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344596", ncmId:"1992344596", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=和合大梦的曲调 Melody of Br 原神&order=click"},
      {name:"染绿乡园的曲调 Melody of Dream Home", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343572", ncmId:"1992343572", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=染绿乡园的曲调 Melody of Dr 原神&order=click"},
      {name:"幼叶绽生的曲调 Melody of Young Leaves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343573", ncmId:"1992343573", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幼叶绽生的曲调 Melody of Yo 原神&order=click"},
      {name:"绿野纤绵的曲调 Melody of Distant Green Fields", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343574", ncmId:"1992343574", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绿野纤绵的曲调 Melody of Di 原神&order=click"},
      {name:"根子的片语 Chatter Between Roots", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343575", ncmId:"1992343575", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=根子的片语 Chatter Betwee 原神&order=click"},
      {name:"失落的歌调 Long-Lost Chapters", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343576", ncmId:"1992343576", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=失落的歌调 Long-Lost Chap 原神&order=click"},
      {name:"昔时遥忆 Nameless Days", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344597", ncmId:"1992344597", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=昔时遥忆 Nameless Days 原神&order=click"},
      {name:"细语回萦 Whispers of Immensity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343577", ncmId:"1992343577", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=细语回萦 Whispers of Imm 原神&order=click"},
      {name:"归于遗忘和泥土 Immemorial Land", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343578", ncmId:"1992343578", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=归于遗忘和泥土 Immemorial L 原神&order=click"},
      {name:"欲说还休 In a Forgotten Tongue", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344598", ncmId:"1992344598", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=欲说还休 In a Forgotten  原神&order=click"},
      {name:"迷途已远 Walk Through the Silent Path", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343579", ncmId:"1992343579", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=迷途已远 Walk Through th 原神&order=click"},
      {name:"无获的探索 A Fruitless Search", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343580", ncmId:"1992343580", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无获的探索 A Fruitless Se 原神&order=click"},
      {name:"荒寂旧土 Unbounded Barrenness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343581", ncmId:"1992343581", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荒寂旧土 Unbounded Barre 原神&order=click"},
      {name:"无名岁月 Dream of Ageless Time", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344599", ncmId:"1992344599", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无名岁月 Dream of Ageles 原神&order=click"},
      {name:"桑沧遍历 Dust and Tears", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344600", ncmId:"1992344600", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=桑沧遍历 Dust and Tears 原神&order=click"},
      {name:"行过死荫之地 Descending Into the Dark", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344601", ncmId:"1992344601", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=行过死荫之地 Descending In 原神&order=click"},
      {name:"空余回响 Hollow Echoes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344602", ncmId:"1992344602", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空余回响 Hollow Echoes 原神&order=click"},
      {name:"危惴潜流 A Sense of Furtive Unrest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343582", ncmId:"1992343582", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=危惴潜流 A Sense of Furt 原神&order=click"},
      {name:"游光澌泯 Fading Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343583", ncmId:"1992343583", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=游光澌泯 Fading Light 原神&order=click"},
      {name:"哑默的大地 Listless and Numb Ground", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343584", ncmId:"1992343584", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=哑默的大地 Listless and N 原神&order=click"},
      {name:"于无生处 In Barren Ashes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343585", ncmId:"1992343585", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=于无生处 In Barren Ashes 原神&order=click"},
      {name:"余烬的顽抗 Struggle of Dying Embers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343586", ncmId:"1992343586", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=余烬的顽抗 Struggle of Dy 原神&order=click"},
      {name:"窒滞之苦 Feelings of Smothering", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344603", ncmId:"1992344603", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=窒滞之苦 Feelings of Smo 原神&order=click"},
      {name:"沉重的恶意 Snare Awaiting", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344604", ncmId:"1992344604", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉重的恶意 Snare Awaiting 原神&order=click"},
      {name:"失梦之乡 Dreamless Earth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343587", ncmId:"1992343587", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=失梦之乡 Dreamless Earth 原神&order=click"},
      {name:"失色的灾厄 Fatal Confrontation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344605", ncmId:"1992344605", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=失色的灾厄 Fatal Confront 原神&order=click"},
      {name:"趁生烛尚未殄熄 Before the Light Fades", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344606", ncmId:"1992344606", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=趁生烛尚未殄熄 Before the L 原神&order=click"},
      {name:"洄映的漩流 Swirls of the Stream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343588", ncmId:"1992343588", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=洄映的漩流 Swirls of the  原神&order=click"},
      {name:"堙谷的铙歌 Rhymes of Vales", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343589", ncmId:"1992343589", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=堙谷的铙歌 Rhymes of Vale 原神&order=click"},
      {name:"流金疾驰 Gilded Runner", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992344607", ncmId:"1992344607", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流金疾驰 Gilded Runner 原神&order=click"},
      {name:"森芒顷动 Jolts in the Forest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992343590", ncmId:"1992343590", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=森芒顷动 Jolts in the Fo 原神&order=click"},
    ]
  },
  // ===== 流星的轨迹（version）=====
  { id:"307419059", name:"原神-流星的轨迹 Footprints of the Traveler", type:"version", region:null, trackCount:50, releaseDate:"2022-09-19", version:"3.0",
    neteaseUrl:"https://music.163.com/#/album?id=152022462",
    neteaseAlbumId:"152022462",
    desc:"《原神》版本PV主题OST《流星的轨迹 Footprints of the Traveler》正式上线，专辑收录自原神1.1版本起由HOYO-MiX音乐团队为《原神》版本PV创作的原声音乐。 本张专辑将持续更新，逐一收录后续版本PV音乐",
    tracks:[
      {name:"迫近的客星 A New Star Approaches", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983466730", ncmId:"1983466730", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=迫近的客星 A New Star App 原神&order=click"},
      {name:"白垩与黑龙 The Chalk Prince and the Dragon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983465847", ncmId:"1983465847", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白垩与黑龙 The Chalk Prin 原神&order=click"},
      {name:"明霄升海平 All That Glitters", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983466731", ncmId:"1983466731", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=明霄升海平 All That Glitt 原神&order=click"},
      {name:"风花的邀约 Invitation of Windblume", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983465848", ncmId:"1983465848", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风花的邀约 Invitation of  原神&order=click"},
      {name:"玉扉绕尘歌 Beneath the Light of Jadeite", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983465849", ncmId:"1983465849", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=玉扉绕尘歌 Beneath the Li 原神&order=click"},
      {name:"盛夏！海岛？大冒险！ Midsummer Island Adventure", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983465850", ncmId:"1983465850", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=盛夏！海岛？大冒险！ Midsummer 原神&order=click"},
      {name:"不动鸣神，泡影断灭 The Immovable God and the Eternal Euthymia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983465851", ncmId:"1983465851", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不动鸣神，泡影断灭 The Immova 原神&order=click"},
      {name:"韶光抚月，天下人间 Floating World Under the Moonlight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983465852", ncmId:"1983465852", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=韶光抚月，天下人间 Floating W 原神&order=click"},
      {name:"雾海悬谜境 Into the Perilous Labyrinth of Fog", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983466732", ncmId:"1983466732", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雾海悬谜境 Into the Peril 原神&order=click"},
      {name:"皑尘与雪影 Shadows Amidst Snowstorms", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983466733", ncmId:"1983466733", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=皑尘与雪影 Shadows Amidst 原神&order=click"},
      {name:"飞彩镌流年 Fleeting Colors in Flight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983466734", ncmId:"1983466734", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=飞彩镌流年 Fleeting Color 原神&order=click"},
      {name:"薄樱初绽时 When the Sakura Bloom", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983465853", ncmId:"1983465853", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=薄樱初绽时 When the Sakur 原神&order=click"},
      {name:"流风眷堇庭 Zephyr of the Violet Garden", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983465854", ncmId:"1983465854", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流风眷堇庭 Zephyr of the  原神&order=click"},
      {name:"荒梦藏虞渊 Hidden Dreams in the Depths", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983466735", ncmId:"1983466735", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荒梦藏虞渊 Hidden Dreams  原神&order=click"},
      {name:"仲夏！幻夜？奇想曲！ Summer Fantasia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1983466736", ncmId:"1983466736", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=仲夏！幻夜？奇想曲！ Summer Fa 原神&order=click"},
      {name:"千朵玫瑰带来的黎明 The Morn a Thousand Roses Brings", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992386227", ncmId:"1992386227", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=千朵玫瑰带来的黎明 The Morn a 原神&order=click"},
      {name:"赤土之王与三朝圣者 King Deshret and the Three Magi", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992386228", ncmId:"1992386228", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=赤土之王与三朝圣者 King Deshr 原神&order=click"},
      {name:"虚空鼓动，劫火高扬 Akasha Pulses, the Kalpa Flame Rises", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1992384417", ncmId:"1992384417", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=虚空鼓动，劫火高扬 Akasha Pul 原神&order=click"},
      {name:"六入尽明，诸相皆无 All Senses Clear, All Existence Void", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2002653659", ncmId:"2002653659", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=六入尽明，诸相皆无 All Senses 原神&order=click"},
      {name:"磬弦奏华夜 The Exquisite Night Chimes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2013998025", ncmId:"2013998025", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=磬弦奏华夜 The Exquisite  原神&order=click"},
      {name:"风花的呼吸 Windblume's Breath", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2024537584", ncmId:"2024537584", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风花的呼吸 Windblume's Br 原神&order=click"},
      {name:"盛典与慧业 A Parade of Providence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2036829659", ncmId:"2036829659", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=盛典与慧业 A Parade of Pr 原神&order=click"},
      {name:"决斗！召唤之巅！ Duel! The Summoners' Summit!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2048886981", ncmId:"2048886981", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=决斗！召唤之巅！ Duel! The S 原神&order=click"},
      {name:"清夏！乐园？大秘境！ SecretSummerParadise", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2059757870", ncmId:"2059757870", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清夏！乐园？大秘境！ SecretSum 原神&order=click"},
      {name:"仿若无因飘落的轻雨 As Light Rain Falls Without Reason", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2071274298", ncmId:"2071274298", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=仿若无因飘落的轻雨 As Light R 原神&order=click"},
      {name:"向深水中的晨星 To the Stars Shining in the Depths", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2082143960", ncmId:"2082143960", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=向深水中的晨星 To the Stars 原神&order=click"},
      {name:"罪人舞步旋 Masquerade of the Guilty", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2097222970", ncmId:"2097222970", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=罪人舞步旋 Masquerade of  原神&order=click"},
      {name:"蔷薇与铳枪 Roses and Muskets", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2106464965", ncmId:"2106464965", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蔷薇与铳枪 Roses and Musk 原神&order=click"},
      {name:"彩鹞栉春风 Vibrant Harriers Aloft in Spring Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2120088593", ncmId:"2120088593", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=彩鹞栉春风 Vibrant Harrie 原神&order=click"},
      {name:"铓锋锦间裁 Blades Weaving Betwixt Brocade", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2130942566", ncmId:"2130942566", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=铓锋锦间裁 Blades Weaving 原神&order=click"},
      {name:"两界为火，赤夜将熄 Two Worlds Aflame, the Crimson Night Fades", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2147126709", ncmId:"2147126709", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=两界为火，赤夜将熄 Two Worlds 原神&order=click"},
      {name:"纺坠终久之梦 An Everlasting Dream Intertwined", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2160839608", ncmId:"2160839608", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=纺坠终久之梦 An Everlastin 原神&order=click"},
      {name:"欢夏！邪龙？童话国！Summertide Scales and Tales", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2604634945", ncmId:"2604634945", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=欢夏！邪龙？童话国！Summertide 原神&order=click"},
      {name:"荣花与炎日之途 Flowers Resplendent on the Sun-Scorched Sojourn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2619160085", ncmId:"2619160085", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荣花与炎日之途 Flowers Resp 原神&order=click"},
      {name:"命定将焚的虹光 The Rainbow Destined to Burn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2631278498", ncmId:"2631278498", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=命定将焚的虹光 The Rainbow  原神&order=click"},
      {name:"灵与火的织卷 Tapestry of Spirit and Flame", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2645503459", ncmId:"2645503459", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灵与火的织卷 Tapestry of S 原神&order=click"},
      {name:"炽烈的还魂诗 Incandescent Ode of Resurrection", popularity:38, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2659951855", ncmId:"2659951855", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炽烈的还魂诗 Incandescent  原神&order=click"},
      {name:"梦间见月明 Moonlight Amidst Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2668322745", ncmId:"2668322745", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=梦间见月明 Moonlight Amid 原神&order=click"},
      {name:"众火溯还之日 Day of the Flame's Return", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2685545629", ncmId:"2685545629", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=众火溯还之日 Day of the Fl 原神&order=click"},
      {name:"悖理 Paralogism", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2699339976", ncmId:"2699339976", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悖理 Paralogism 原神&order=click"},
      {name:"你存在的时空 A Space and Time for You", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2714340643", ncmId:"2714340643", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=你存在的时空 A Space and T 原神&order=click"},
      {name:"绘夏！烈日？度假村！ Sunspray Summer Resort", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2728919144", ncmId:"2728919144", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绘夏！烈日？度假村！ Sunspray  原神&order=click"},
      {name:"雪浪与苍林之舞 A Dance of Snowy Tides and Hoarfrost Groves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2743125090", ncmId:"2743125090", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雪浪与苍林之舞 A Dance of S 原神&order=click"},
      {name:"回望湮灭的月光 An Elegy for Faded Moonlight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=2756039734", ncmId:"2756039734", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=回望湮灭的月光 An Elegy for 原神&order=click"},
      {name:"终北的夜行诗 A Nocturne of the Far North", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3322019694", ncmId:"3322019694", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=终北的夜行诗 A Nocturne of 原神&order=click"},
      {name:"如果在冬夜，一个旅人 A Traveler on a Winter's Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3336819023", ncmId:"3336819023", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如果在冬夜，一个旅人 A Travele 原神&order=click"},
      {name:"捕风的归客 Homeward, He Who Caught the Wind", popularity:45, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3348530646", ncmId:"3348530646", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=捕风的归客 Homeward, He W 原神&order=click"},
      {name:"逢归的谶羽 Augured Homecoming", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3365985391", ncmId:"3365985391", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=逢归的谶羽 Augured Homeco 原神&order=click"},
      {name:"虚空劫灰往世书 Truth Amongst the Pages of Purana", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3397873400", ncmId:"3397873400", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=虚空劫灰往世书 Truth Amongs 原神&order=click"},
      {name:"映夏！归乡？千灵节！Sunny Summer Fontinalia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=3397873401", ncmId:"3397873401", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=映夏！归乡？千灵节！Sunny Summ 原神&order=click"},
    ]
  },
  // ===== 珍珠之歌2（version）=====
  { id:"767852660", name:"原神-珍珠之歌2 The Shimmering Voyage Vol. 2", type:"version", region:null, trackCount:57, releaseDate:"2022-08-14", version:"2.8",
    neteaseUrl:"https://music.163.com/#/album?id=150000757",
    neteaseAlbumId:"150000757",
    desc:"《原神》2.0回顾主题OST《珍珠之歌2 The Shimmering Voyage Vol. 2》正式上线，专辑分为《幻世浮生 A Vagrant Breeze》、《海岛奇想曲 Fantasia of the Isles》与《世路风波 A Turbulent Peregrination》3张分碟，共收录57首由HOYO-MiX音乐团队为《原神》创作的原声音乐",
    tracks:[
      {name:"白鹭舒翼 Pathos of Shirasagi", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622666", ncmId:"1973622666", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白鹭舒翼 Pathos of Shira 原神&order=click"},
      {name:"妙策急袭 The Comrades' Ambush", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622667", ncmId:"1973622667", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=妙策急袭 The Comrades' A 原神&order=click"},
      {name:"雷霆之判 Trial of Thunder", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619532", ncmId:"1973619532", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雷霆之判 Trial of Thunde 原神&order=click"},
      {name:"裁决已定…？ Shogun's Abdication", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619533", ncmId:"1973619533", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=裁决已定…？ Shogun's Abdi 原神&order=click"},
      {name:"未料的密谋 Unpredicted Conspiracy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622668", ncmId:"1973622668", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未料的密谋 Unpredicted Co 原神&order=click"},
      {name:"危急的预觉 A Sense of Foreboding", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622669", ncmId:"1973622669", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=危急的预觉 A Sense of For 原神&order=click"},
      {name:"虚荣的落幕 Wreck of Eternal Bane", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619534", ncmId:"1973619534", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=虚荣的落幕 Wreck of Etern 原神&order=click"},
      {name:"向着胜利 Marching to Victory", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619535", ncmId:"1973619535", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=向着胜利 Marching to Vic 原神&order=click"},
      {name:"疾雷万钧 Approaching Thunder", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619536", ncmId:"1973619536", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=疾雷万钧 Approaching Thu 原神&order=click"},
      {name:"苦涩的凯旋 Bitter Triumph", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622670", ncmId:"1973622670", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苦涩的凯旋 Bitter Triumph 原神&order=click"},
      {name:"殊胜之身 Her Imperial Majesty", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622671", ncmId:"1973622671", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=殊胜之身 Her Imperial Ma 原神&order=click"},
      {name:"灵光乍现 Eureka Moment", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619537", ncmId:"1973619537", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灵光乍现 Eureka Moment 原神&order=click"},
      {name:"另一段旅途 Odyssey to the Uncharted", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622672", ncmId:"1973622672", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=另一段旅途 Odyssey to the 原神&order=click"},
      {name:"急转直下 Unforeseen Disaster", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622673", ncmId:"1973622673", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=急转直下 Unforeseen Disa 原神&order=click"},
      {name:"晶明的怒火 Fury Unleashed", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622674", ncmId:"1973622674", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晶明的怒火 Fury Unleashed 原神&order=click"},
      {name:"命途两歧 Separate Ways", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619538", ncmId:"1973619538", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=命途两歧 Separate Ways 原神&order=click"},
      {name:"救星登场 Take This!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622675", ncmId:"1973622675", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=救星登场 Take This! 原神&order=click"},
      {name:"爱别离苦 Suffering of Parting", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619539", ncmId:"1973619539", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=爱别离苦 Suffering of Pa 原神&order=click"},
      {name:"风定天晴 Under the Sun", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622676", ncmId:"1973622676", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风定天晴 Under the Sun 原神&order=click"},
      {name:"渐淡的旧事 Vanished Beyond Recall", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619540", ncmId:"1973619540", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=渐淡的旧事 Vanished Beyon 原神&order=click"},
      {name:"泡沫的永恒 Nothing but a Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619541", ncmId:"1973619541", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=泡沫的永恒 Nothing but a  原神&order=click"},
      {name:"郁郁的形影 Illusory Apparitions", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619542", ncmId:"1973619542", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=郁郁的形影 Illusory Appar 原神&order=click"},
      {name:"蒙德的午夜 Midnight in Mondstadt", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622677", ncmId:"1973622677", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蒙德的午夜 Midnight in Mo 原神&order=click"},
      {name:"挽夜的晓歌 Tagelied nächtlicher Gedanken", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622678", ncmId:"1973622678", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=挽夜的晓歌 Tagelied nächt 原神&order=click"},
      {name:"暮景遐思·其一 Traum durch die Dämmerung, erster Satz", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619543", ncmId:"1973619543", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮景遐思·其一 Traum durch  原神&order=click"},
      {name:"暮景遐思·其二 Traum durch die Dämmerung, zweiter Satz", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619544", ncmId:"1973619544", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暮景遐思·其二 Traum durch  原神&order=click"},
      {name:"圣眷的净土 Das Folkwanglied", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619545", ncmId:"1973619545", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=圣眷的净土 Das Folkwangli 原神&order=click"},
      {name:"鸲翮的皇庭 Ein vogellin, so wol getan", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622679", ncmId:"1973622679", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鸲翮的皇庭 Ein vogellin,  原神&order=click"},
      {name:"幽星的独言 Soliloquy of the Star", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619546", ncmId:"1973619546", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽星的独言 Soliloquy of t 原神&order=click"},
      {name:"熙焰明光 Flickering Brightness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619547", ncmId:"1973619547", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=熙焰明光 Flickering Brig 原神&order=click"},
      {name:"烈火轰雷 Burst Into Flames", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619548", ncmId:"1973619548", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烈火轰雷 Burst Into Flam 原神&order=click"},
      {name:"仲夏夜绮思 Die Mittsommernacht-Fantasie", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619549", ncmId:"1973619549", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=仲夏夜绮思 Die Mittsommer 原神&order=click"},
      {name:"且看今朝 The Liyue Romans-Fleuves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622680", ncmId:"1973622680", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=且看今朝 The Liyue Roman 原神&order=click"},
      {name:"缟鹤怀霜 Bravery and Tenderness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619550", ncmId:"1973619550", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=缟鹤怀霜 Bravery and Ten 原神&order=click"},
      {name:"雷霆猛震 Rumble of Thunder", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622681", ncmId:"1973622681", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雷霆猛震 Rumble of Thund 原神&order=click"},
      {name:"永恒的脉络 Roots of Tranquil Eternity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622682", ncmId:"1973622682", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=永恒的脉络 Roots of Tranq 原神&order=click"},
      {name:"神子的机思 Miko's Ingenuity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619551", ncmId:"1973619551", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=神子的机思 Miko's Ingenui 原神&order=click"},
      {name:"重现的国度 A Region Rediscovered", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619552", ncmId:"1973619552", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=重现的国度 A Region Redis 原神&order=click"},
      {name:"尚未消殒的光 Cold Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619553", ncmId:"1973619553", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=尚未消殒的光 Cold Light 原神&order=click"},
      {name:"破裂的剑刃 Broken Blade", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619554", ncmId:"1973619554", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=破裂的剑刃 Broken Blade 原神&order=click"},
      {name:"未竟之志 Unfulfilled Aspirations", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619555", ncmId:"1973619555", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未竟之志 Unfulfilled Asp 原神&order=click"},
      {name:"贞柏临风 Evergreen Cypress", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619556", ncmId:"1973619556", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=贞柏临风 Evergreen Cypre 原神&order=click"},
      {name:"灼灼容彩 Magnificent Irodori", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622683", ncmId:"1973622683", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灼灼容彩 Magnificent Iro 原神&order=click"},
      {name:"孤注一掷 Breaking Point", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622684", ncmId:"1973622684", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=孤注一掷 Breaking Point 原神&order=click"},
      {name:"奇诡难测 A Clueless Case", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619557", ncmId:"1973619557", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=奇诡难测 A Clueless Case 原神&order=click"},
      {name:"命悬一线 Hang by a Thread", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622685", ncmId:"1973622685", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=命悬一线 Hang by a Threa 原神&order=click"},
      {name:"夜叉的追想 Yaksha's Reminiscence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622686", ncmId:"1973622686", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夜叉的追想 Yaksha's Remin 原神&order=click"},
      {name:"知易行难 Easier Said Than Done", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619558", ncmId:"1973619558", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=知易行难 Easier Said Tha 原神&order=click"},
      {name:"一念一心 A Single Thought", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619559", ncmId:"1973619559", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=一念一心 A Single Though 原神&order=click"},
      {name:"动变的前奏 Prelude of Change", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973619560", ncmId:"1973619560", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=动变的前奏 Prelude of Cha 原神&order=click"},
      {name:"华梦组曲 Phantasm Suite", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622916", ncmId:"1973622916", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=华梦组曲 Phantasm Suite 原神&order=click"},
      {name:"无尽的挑战 The Everlasting Trail", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973622917", ncmId:"1973622917", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无尽的挑战 The Everlastin 原神&order=click"},
      {name:"煜煜连星 Dazzling Stars", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973626810", ncmId:"1973626810", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=煜煜连星 Dazzling Stars 原神&order=click"},
      {name:"浮光掠影 The Floating World", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973626811", ncmId:"1973626811", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浮光掠影 The Floating Wo 原神&order=click"},
      {name:"振飞之时 Soar in the Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973626812", ncmId:"1973626812", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=振飞之时 Soar in the Win 原神&order=click"},
      {name:"熛烬的悼咏 Elogia Cinerosa", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973626813", ncmId:"1973626813", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=熛烬的悼咏 Elogia Cineros 原神&order=click"},
      {name:"纯真的歌谣 Song of Innocence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1973626814", ncmId:"1973626814", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=纯真的歌谣 Song of Innoce 原神&order=click"},
    ]
  },
  // ===== 千岩旷望（scene）=====
  { id:"692784683", name:"原神-千岩旷望 Millelith's Watch", type:"scene", region:"liyue", trackCount:40, releaseDate:"2022-06-21", version:"2.6",
    neteaseUrl:"https://music.163.com/#/album?id=146627102",
    neteaseAlbumId:"146627102",
    desc:"《原神》层岩巨渊主题OST《千岩旷望 Millelith's Watch》正式上线，专辑分为《山嶂参差 Wrinkled Peaks》、《隅谷渊沉 Underground Adventures》与《戈剑铿然 Battles of the Chasm》3张分碟，共收录40首由HOYO-MiX音乐团队为《原神》层岩巨渊地区创作的原声音乐",
    tracks:[
      {name:"丹砂巍巍 Wordless Cliffs", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541068", ncmId:"1956541068", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=丹砂巍巍 Wordless Cliffs 原神&order=click"},
      {name:"绝域苍茫 On the Vast Earth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541069", ncmId:"1956541069", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绝域苍茫 On the Vast Ear 原神&order=click"},
      {name:"万壑千岩 Lithic Oath", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543003", ncmId:"1956543003", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=万壑千岩 Lithic Oath 原神&order=click"},
      {name:"清风朗月 Under the Clear Sky", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541070", ncmId:"1956541070", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清风朗月 Under the Clear 原神&order=click"},
      {name:"日落百嶂静 As Dusk Falls", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541071", ncmId:"1956541071", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=日落百嶂静 As Dusk Falls 原神&order=click"},
      {name:"大荒沉沉 Beyond the Distant Horizon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541072", ncmId:"1956541072", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=大荒沉沉 Beyond the Dist 原神&order=click"},
      {name:"寒夜月如霜 On a Cold Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543004", ncmId:"1956543004", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寒夜月如霜 On a Cold Nigh 原神&order=click"},
      {name:"古戍苍苍 Defenders' Volition", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541073", ncmId:"1956541073", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=古戍苍苍 Defenders' Voli 原神&order=click"},
      {name:"杳杳孤鸿 Solitary Stray Bird", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543005", ncmId:"1956543005", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=杳杳孤鸿 Solitary Stray  原神&order=click"},
      {name:"山瞑星河稀 The Starlit Dome", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543006", ncmId:"1956543006", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山瞑星河稀 The Starlit Do 原神&order=click"},
      {name:"苍岭悠悠 The Faint Distant Mountains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543007", ncmId:"1956543007", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=苍岭悠悠 The Faint Dista 原神&order=click"},
      {name:"空山霄月 Moon Above the Valley", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541074", ncmId:"1956541074", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空山霄月 Moon Above the  原神&order=click"},
      {name:"野云万里 Wandering Clouds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543008", ncmId:"1956543008", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=野云万里 Wandering Cloud 原神&order=click"},
      {name:"缄默的意义 Secret Is Held", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541075", ncmId:"1956541075", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=缄默的意义 Secret Is Held 原神&order=click"},
      {name:"无人知晓的梦 Dreaming Earth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543009", ncmId:"1956543009", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无人知晓的梦 Dreaming Eart 原神&order=click"},
      {name:"不稳的预感 Frail Peace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541076", ncmId:"1956541076", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不稳的预感 Frail Peace 原神&order=click"},
      {name:"隐映霜崖 Falls the Shadow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541077", ncmId:"1956541077", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=隐映霜崖 Falls the Shado 原神&order=click"},
      {name:"暗影潜形 Prowl the Shadows", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543010", ncmId:"1956543010", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暗影潜形 Prowl the Shado 原神&order=click"},
      {name:"穷地之险 A Moment of Unsettledness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541078", ncmId:"1956541078", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=穷地之险 A Moment of Uns 原神&order=click"},
      {name:"盲目的探索 Blind Search", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541079", ncmId:"1956541079", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=盲目的探索 Blind Search 原神&order=click"},
      {name:"虚旷之地 Into the Airless Void", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543011", ncmId:"1956543011", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=虚旷之地 Into the Airles 原神&order=click"},
      {name:"萤爝微光 A Glimmer of Hope", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543012", ncmId:"1956543012", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=萤爝微光 A Glimmer of Ho 原神&order=click"},
      {name:"尘路绮错 Crossing Roads", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541080", ncmId:"1956541080", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=尘路绮错 Crossing Roads 原神&order=click"},
      {name:"静默的土地 Stillness of the Ground", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543013", ncmId:"1956543013", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静默的土地 Stillness of t 原神&order=click"},
      {name:"行过重岩 Lost in Gravel and Stone", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541081", ncmId:"1956541081", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=行过重岩 Lost in Gravel  原神&order=click"},
      {name:"冥岩的覃思 In Gloomy Meditation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541082", ncmId:"1956541082", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冥岩的覃思 In Gloomy Medi 原神&order=click"},
      {name:"重岫而游 A Venture Into the Unknown", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543014", ncmId:"1956543014", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=重岫而游 A Venture Into  原神&order=click"},
      {name:"繁华已逝 Decayed in the Darkness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543015", ncmId:"1956543015", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=繁华已逝 Decayed in the  原神&order=click"},
      {name:"破碎的荣耀 A Shard From Past Glories", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543016", ncmId:"1956543016", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=破碎的荣耀 A Shard From P 原神&order=click"},
      {name:"向时的涟沦 Ripples of the Past", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543017", ncmId:"1956543017", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=向时的涟沦 Ripples of the 原神&order=click"},
      {name:"久已消逝之物 The Long Lost Days", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541083", ncmId:"1956541083", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=久已消逝之物 The Long Lost 原神&order=click"},
      {name:"深邃诡幻之径 A Path to Delusions", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543018", ncmId:"1956543018", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深邃诡幻之径 A Path to Del 原神&order=click"},
      {name:"觭梦沉酣之处 A Route to Fantasies", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956541084", ncmId:"1956541084", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=觭梦沉酣之处 A Route to Fa 原神&order=click"},
      {name:"深埋地心的瑰秘 Stories of Remote Antiquity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543019", ncmId:"1956543019", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深埋地心的瑰秘 Stories of R 原神&order=click"},
      {name:"势若风雷 Irresistible Force", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543020", ncmId:"1956543020", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=势若风雷 Irresistible Fo 原神&order=click"},
      {name:"临阵的战栗 Tremor of Menace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543021", ncmId:"1956543021", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=临阵的战栗 Tremor of Mena 原神&order=click"},
      {name:"腾溢的敌意 Seething Animosity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543022", ncmId:"1956543022", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=腾溢的敌意 Seething Animo 原神&order=click"},
      {name:"争斗的暗流 Undercurrents of Hostility", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543023", ncmId:"1956543023", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=争斗的暗流 Undercurrents  原神&order=click"},
      {name:"迫近的险乱 Impending Danger", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543024", ncmId:"1956543024", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=迫近的险乱 Impending Dang 原神&order=click"},
      {name:"激扬的韧战 Inevitable Conflict", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1956543025", ncmId:"1956543025", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=激扬的韧战 Inevitable Con 原神&order=click"},
    ]
  },
  // ===== 佚落迁忘之岛（scene）=====
  { id:"417397527", name:"原神-佚落迁忘之岛 Islands of the Lost and Forgotten", type:"scene", region:"inazuma", trackCount:60, releaseDate:"2022-04-12", version:"2.4",
    neteaseUrl:"https://music.163.com/#/album?id=143306893",
    neteaseAlbumId:"143306893",
    desc:"《原神》第二张稻妻篇OST《佚落迁忘之岛 Islands of the Lost and Forgotten》正式上线，专辑分为《遗忘与冥思的岛屿 Isles of Serenity and Amnesia》、《海渊之下 Beneath the Abyssal Depth》与《稻妻征战记2 Battles of Inazuma 2》3张分碟，共收录60首由HOYO-MiX音乐团队为《原神》稻妻地区创作的原声音乐，部分音乐与Sony Music Entertainment (Japan) Inc.联合制作。  特别感谢日本方合作伙伴: （以下署名采用日语书写方式，鸣谢顺序不分先后） Assistant Producer:Tomonori Hirata(Sony Music Publishing(Japan)Inc.) 平田 有了 Musician Contractor: Tsutomu Satomi (SHANGRI-LA Inc.) 里見 勉、Aki Haruyama (SHANGRI-LA Inc.) 春山 あき Coordinator: Ma Xuetong (Sony Group Corporation) 馬 雪潼、Tomoki Murata (Sony Music Entertainment (Japan) Inc.) 村田 知樹、Ryu Haku (Sony Music Entertainment (Japan) Inc.) 劉 博 Music Business Affairs: Kana Tsuji (Sony Music Publishing (Japan) Inc.) 辻 佳奈、Ichiro Murakami (Sony Music Publishing (Japan) Inc.) 村上 伊知郎 Recording Assistants: Ryuho Ichikawa (Joint1) 市川 竜帆、Ayumu Musha (Joint1) 武舎 歩、Kenta Murakami (Onkio Haus) 村上 健太 Special Thanks 鸣谢: Yi Fengyu 伊豊宇、Sumiyo Takahashi (Joint1) 髙橋 純、Yohei Horiuchi (Joint1) 堀内 陽平",
    tracks:[
      {name:"海祇之岛 Island of Crystal and Pearl", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114206", ncmId:"1937114206", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海祇之岛 Island of Cryst 原神&order=click"},
      {name:"溢彩华庭 Illuminated Coral Palace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111257", ncmId:"1937111257", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=溢彩华庭 Illuminated Cor 原神&order=click"},
      {name:"和平的祝愿 Peaceful Wishes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114188", ncmId:"1937114188", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=和平的祝愿 Peaceful Wishe 原神&order=click"},
      {name:"远离尘嚣 A Tranquil Town", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114136", ncmId:"1937114136", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=远离尘嚣 A Tranquil Town 原神&order=click"},
      {name:"信步行时 Stroll Along the Beach", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114138", ncmId:"1937114138", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=信步行时 Stroll Along th 原神&order=click"},
      {name:"清潭镜澄 In a Harmonious Atmosphere", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114227", ncmId:"1937114227", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清潭镜澄 In a Harmonious 原神&order=click"},
      {name:"待诉说的传说 Stories Untold", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114248", ncmId:"1937114248", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=待诉说的传说 Stories Untol 原神&order=click"},
      {name:"唯余遗恨 What Now Remains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114234", ncmId:"1937114234", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=唯余遗恨 What Now Remain 原神&order=click"},
      {name:"良夜岑寂 Roaming in Silence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111279", ncmId:"1937111279", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=良夜岑寂 Roaming in Sile 原神&order=click"},
      {name:"茕茕行路 Lonely Journey", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114140", ncmId:"1937114140", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=茕茕行路 Lonely Journey 原神&order=click"},
      {name:"淡月疏星共寂寥 Swath of Desolation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114137", ncmId:"1937114137", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=淡月疏星共寂寥 Swath of Des 原神&order=click"},
      {name:"孤独的回响 Echoes of Solitude", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111280", ncmId:"1937111280", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=孤独的回响 Echoes of Soli 原神&order=click"},
      {name:"悲切的低语 Mournful Whisperings", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114228", ncmId:"1937114228", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悲切的低语 Mournful Whisp 原神&order=click"},
      {name:"平静的心绪 Desire for Calm", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114237", ncmId:"1937114237", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=平静的心绪 Desire for Cal 原神&order=click"},
      {name:"宁然一隅 A Fragment of Peace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114186", ncmId:"1937114186", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=宁然一隅 A Fragment of P 原神&order=click"},
      {name:"寝子的梦 Slumbering Land of Neko", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114141", ncmId:"1937114141", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寝子的梦 Slumbering Land 原神&order=click"},
      {name:"俗世佳肴 Savory Treat", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114224", ncmId:"1937114224", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=俗世佳肴 Savory Treat 原神&order=click"},
      {name:"鸣神囃子 Narukami-Bayashi", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111269", ncmId:"1937111269", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鸣神囃子 Narukami-Bayash 原神&order=click"},
      {name:"谨言慎行 In a Cautious Way", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114205", ncmId:"1937114205", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=谨言慎行 In a Cautious W 原神&order=click"},
      {name:"静思之所 Silent Seclusion", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111283", ncmId:"1937111283", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静思之所 Silent Seclusio 原神&order=click"},
      {name:"对永恒的冥想 Contemplation on Eternity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114231", ncmId:"1937114231", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=对永恒的冥想 Contemplation 原神&order=click"},
      {name:"如堕霓雾 A Sepulchral Gloom", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111238", ncmId:"1937111238", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=如堕霓雾 A Sepulchral Gl 原神&order=click"},
      {name:"物是人非 When All Has Elapsed", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114236", ncmId:"1937114236", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=物是人非 When All Has El 原神&order=click"},
      {name:"潸怅的幽影 Sorrows of Strays", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111292", ncmId:"1937111292", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=潸怅的幽影 Sorrows of Str 原神&order=click"},
      {name:"雾锁烟迷 Misty Truth", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111155", ncmId:"1937111155", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雾锁烟迷 Misty Truth 原神&order=click"},
      {name:"弭节徘徊 Wandering in the Mist", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114240", ncmId:"1937114240", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=弭节徘徊 Wandering in th 原神&order=click"},
      {name:"曲径探幽 Walking a Pathless Path", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111289", ncmId:"1937111289", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=曲径探幽 Walking a Pathl 原神&order=click"},
      {name:"褪淡的余忆 Fading Memories", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111282", ncmId:"1937111282", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=褪淡的余忆 Fading Memorie 原神&order=click"},
      {name:"温情的遥忆 A Memorable Fancy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111284", ncmId:"1937111284", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=温情的遥忆 A Memorable Fa 原神&order=click"},
      {name:"阿瑠的歌 Ruu's Melody", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114230", ncmId:"1937114230", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=阿瑠的歌 Ruu's Melody 原神&order=click"},
      {name:"狭径缒幽 Pathway to the Hidden Isles", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114375", ncmId:"1937114375", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=狭径缒幽 Pathway to the  原神&order=click"},
      {name:"湮没的忆念 Sink Into Oblivion", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114366", ncmId:"1937114366", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=湮没的忆念 Sink Into Obli 原神&order=click"},
      {name:"重渊之深 The Abysmal Region", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111392", ncmId:"1937111392", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=重渊之深 The Abysmal Reg 原神&order=click"},
      {name:"晦蒙幽光 The Glooming Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114383", ncmId:"1937114383", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晦蒙幽光 The Glooming Li 原神&order=click"},
      {name:"游旅哀丝 The Shallow Melancholy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114362", ncmId:"1937114362", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=游旅哀丝 The Shallow Mel 原神&order=click"},
      {name:"逝川流光 Drops of Time", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111391", ncmId:"1937111391", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=逝川流光 Drops of Time 原神&order=click"},
      {name:"惚恍疑梦 Evanescent Moments", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114368", ncmId:"1937114368", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=惚恍疑梦 Evanescent Mome 原神&order=click"},
      {name:"尘梦迷漾 A Glimpse of Old Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111402", ncmId:"1937111402", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=尘梦迷漾 A Glimpse of Ol 原神&order=click"},
      {name:"雾沉海瞑 Like in a Haze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111399", ncmId:"1937111399", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雾沉海瞑 Like in a Haze 原神&order=click"},
      {name:"冥幽的细语 Chthonian Voices", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114348", ncmId:"1937114348", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冥幽的细语 Chthonian Voic 原神&order=click"},
      {name:"逝往的凝望 The Gaze of the Ancients", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111397", ncmId:"1937111397", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=逝往的凝望 The Gaze of th 原神&order=click"},
      {name:"荒墟的缅述 Soft Moans of the Remains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114363", ncmId:"1937114363", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荒墟的缅述 Soft Moans of  原神&order=click"},
      {name:"长夜难明 The Long Dark Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111395", ncmId:"1937111395", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=长夜难明 The Long Dark N 原神&order=click"},
      {name:"昔时颓响 A Dim Echo of the Past", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114367", ncmId:"1937114367", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=昔时颓响 A Dim Echo of t 原神&order=click"},
      {name:"狭间的萦思 In the Brink of Time", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114370", ncmId:"1937114370", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=狭间的萦思 In the Brink o 原神&order=click"},
      {name:"沉流之航 Drift Along the Lethe", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111412", ncmId:"1937111412", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉流之航 Drift Along the 原神&order=click"},
      {name:"无明无夜 Now and Forevermore", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114374", ncmId:"1937114374", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无明无夜 Now and Forever 原神&order=click"},
      {name:"昏晓流易 At Dawn and Dusk", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111410", ncmId:"1937111410", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=昏晓流易 At Dawn and Dus 原神&order=click"},
      {name:"哀致渊永 Tales of Woe", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114396", ncmId:"1937114396", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=哀致渊永 Tales of Woe 原神&order=click"},
      {name:"白夜的子民 Tearless Souls of Byakuya", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114394", ncmId:"1937114394", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白夜的子民 Tearless Souls 原神&order=click"},
      {name:"常世之国 The Realm of Tokoyo", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114376", ncmId:"1937114376", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=常世之国 The Realm of To 原神&order=click"},
      {name:"祈望与乡魂 Hope or Nostalgia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114373", ncmId:"1937114373", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=祈望与乡魂 Hope or Nostal 原神&order=click"},
      {name:"哀息之茧 Chrysalis Suspirii", popularity:52, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114515", ncmId:"1937114515", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=哀息之茧 Chrysalis Suspi 原神&order=click"},
      {name:"燃烬之舞 Saltatio Favillae", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114513", ncmId:"1937114513", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=燃烬之舞 Saltatio Favill 原神&order=click"},
      {name:"薙除杂妄 Bane of Ambitions", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114499", ncmId:"1937114499", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=薙除杂妄 Bane of Ambitio 原神&order=click"},
      {name:"雷霆的威光 Thunderings of the Merciless", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111535", ncmId:"1937111535", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雷霆的威光 Thunderings of 原神&order=click"},
      {name:"稻光神鸣 The Almighty Violet Thunder", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111527", ncmId:"1937111527", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=稻光神鸣 The Almighty Vi 原神&order=click"},
      {name:"寒光裂涛 Combat Beneath the Waves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937111536", ncmId:"1937111536", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寒光裂涛 Combat Beneath  原神&order=click"},
      {name:"鲸波鼍浪 Undersea Encounters", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114514", ncmId:"1937114514", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鲸波鼍浪 Undersea Encoun 原神&order=click"},
      {name:"背水一战 No Turning Back", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1937114528", ncmId:"1937114528", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=背水一战 No Turning Back 原神&order=click"},
    ]
  },
  // ===== 闪耀的群星2（character）=====
  { id:"494159723", name:"原神-闪耀的群星2 The Stellar Moments Vol. 2", type:"character", region:null, trackCount:21, releaseDate:"2022-01-25", version:"2.0",
    neteaseUrl:"https://music.163.com/#/album?id=139146666",
    neteaseAlbumId:"139146666",
    desc:"《原神》角色主题OST《闪耀的群星2 The Stellar Moments Vol. 2》正式上线，共收录21首由HOYO-MiX音乐团队为《原神》游戏角色创作的原声音乐",
    tracks:[
      {name:"捷疾之业 Path of Yaksha", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532405", ncmId:"1913532405", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=捷疾之业 Path of Yaksha 原神&order=click"},
      {name:"送往迎来 Broker Betwixt Life and Death", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532406", ncmId:"1913532406", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=送往迎来 Broker Betwixt  原神&order=click"},
      {name:"尽在吾辈 Any Last Words", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532407", ncmId:"1913532407", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=尽在吾辈 Any Last Words 原神&order=click"},
      {name:"暗夜幽影 Shadow of Nemesis", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913533269", ncmId:"1913533269", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暗夜幽影 Shadow of Nemes 原神&order=click"},
      {name:"法兽趵趵 Marching of Xiezhi", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532408", ncmId:"1913532408", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=法兽趵趵 Marching of Xie 原神&order=click"},
      {name:"冰封的徽记 The Frozen Emblem", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532409", ncmId:"1913532409", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冰封的徽记 The Frozen Emb 原神&order=click"},
      {name:"浪沫起舞 Dance of Aphros", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532410", ncmId:"1913532410", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浪沫起舞 Dance of Aphros 原神&order=click"},
      {name:"夏日虹彩 Iridescent Summer Day", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532411", ncmId:"1913532411", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夏日虹彩 Iridescent Summ 原神&order=click"},
      {name:"荒波椛叶 Drifter's Destiny", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913533270", ncmId:"1913533270", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荒波椛叶 Drifter's Desti 原神&order=click"},
      {name:"流风无涯 Flow of Autumn Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532412", ncmId:"1913532412", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=流风无涯 Flow of Autumn  原神&order=click"},
      {name:"风仪之舞 Shirasagi Princess", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532413", ncmId:"1913532413", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风仪之舞 Shirasagi Princ 原神&order=click"},
      {name:"貉貉大作战 Muji-Muji Chaos!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532414", ncmId:"1913532414", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=貉貉大作战 Muji-Muji Chao 原神&order=click"},
      {name:"霎那隽永 Eternity in a Moment", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913533271", ncmId:"1913533271", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=霎那隽永 Eternity in a M 原神&order=click"},
      {name:"硝华流焰 Blossoms of Summer Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532415", ncmId:"1913532415", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=硝华流焰 Blossoms of Sum 原神&order=click"},
      {name:"轰雷的意志 Will of Thunder", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532416", ncmId:"1913532416", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=轰雷的意志 Will of Thunde 原神&order=click"},
      {name:"新世界的猎手 Good Hunting on a New Horizon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532417", ncmId:"1913532417", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=新世界的猎手 Good Hunting  原神&order=click"},
      {name:"聪明徇智 Tactician's Grit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532418", ncmId:"1913532418", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=聪明徇智 Tactician's Gri 原神&order=click"},
      {name:"眠龙醒心 A Glorious Awakening", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532419", ncmId:"1913532419", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=眠龙醒心 A Glorious Awak 原神&order=click"},
      {name:"赤胆昭忠 Devotion of the Keeper", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913533272", ncmId:"1913533272", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=赤胆昭忠 Devotion of the 原神&order=click"},
      {name:"怅然之梦 Awake From a Nightmare", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532420", ncmId:"1913532420", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=怅然之梦 Awake From a Ni 原神&order=click"},
      {name:"何妄何执 Termination of Desires", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913532421", ncmId:"1913532421", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=何妄何执 Termination of  原神&order=click"},
    ]
  },
  // ===== 飞彩镌流年（ep）=====
  { id:"871563703", name:"原神-「飞彩镌流年」游戏原声EP专辑", type:"ep", region:"liyue", trackCount:3, releaseDate:"2022-01-14", version:"2.4",
    neteaseUrl:"https://music.163.com/#/album?id=138671335",
    neteaseAlbumId:"138671335",
    desc:"本专辑由HOYO-MiX音乐团队制作，将收录《原神》2.4版本「飞彩镌流年」中的2首剧情音乐",
    tracks:[
      {name:"神女劈观·唤情 Devastation and Redemption", popularity:152, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1910911958", ncmId:"1910911958", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=神女劈观·唤情 Devastation  原神&order=click"},
      {name:"神女劈观·唤情 Devastation and Redemption (无人声纯器乐版)", popularity:152, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1913212502", ncmId:"1913212502", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=神女劈观·唤情 Devastation  原神&order=click"},
      {name:"华灯星聚 Myriad of Lights", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1910966474", ncmId:"1910966474", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=华灯星聚 Myriad of Light 原神&order=click"},
    ]
  },
  // ===== 寂远无妄之国（scene）=====
  { id:"284903503", name:"原神-寂远无妄之国 Realm of Tranquil Eternity", type:"scene", region:"inazuma", trackCount:62, releaseDate:"2021-09-21", version:"2.0",
    neteaseUrl:"https://music.163.com/#/album?id=133409194",
    neteaseAlbumId:"133409194",
    desc:"《原神》稻妻篇OST《寂远无妄之国 Realm of Tranquil Eternity》正式上线，专辑分为《稻光与雷樱的土地 Sakura and Violet Thunder》、《浮世之枯荣 Stories of the Floating World》与《稻妻征战记 Battles of Inazuma》3张分碟，共收录62首由陈致逸@HOYO-MiX作曲，HOYO-MiX团队及Sony Music Entertainment (Japan) Inc.联合制作的《原神》原声音乐。  稻妻篇曲目由东京爱乐乐团、与日本顶尖民乐演奏家们演奏，分别于Tokyo Opera City Concert Hall、Shangri-la Studio、SoundCity、Sony Music Studio、Onkio Haus 音響ハウス、Studio Somewhere、Heartbeat Recording Studio、Jintian Recording Studio 金田录音棚、Shanghai Media Group 上海广播大厦完成录制。  特别感谢日本方合作伙伴： （以下署名采用日语书写方式，鸣谢顺序不分先后。） Musician Contractor 乐手承包人: Tsutomu Satomi (SHANGRI-LA Inc.) 里見 勉、Aki Haruyama (SHANGRI-LA Inc.) 春山 あき Coordinator 音乐协助: Ma Xuetong (Sony Group Corporation) 馬 雪潼、Tomoki Murata (Sony Music Entertainment (Japan) Inc.) 村田 知樹、Ryu Haku (Sony Music Entertainment (Japan) Inc.) 劉 博 Music Business Affairs 商务合作: Kana Tsuji (Sony Music Publishing (Japan) Inc.) 辻 佳奈、Ichiro Murakami (Sony Music Publishing (Japan) Inc.) 村上 伊知郎 Recording Assistants 录音助理: Keisuke Anan (Soundcity) 阿南 恵介、Li Chenan (Soundcity) 李 晨安、Ayumu Musha (Joint1) 武舎 歩、Ryuho Ichikawa (Joint1) 市川 竜帆、Kenta Murakami (Onkio Haus) 村上 健太、Hiroyuki Tanaka (SHANGRI-LA Inc.) 田中 宏幸 Special Thanks 鸣谢: Yi Fengyu 伊豊宇、Huang Ming 黄銘、Yohei Horiuchi (Joint1) 堀内 陽平、Sumiyo Takahashi (Joint1) 髙橋 純代、Tomonobu Kikuchi (RightTracks) 菊地 智敦、Yasuhisa inoue (RightTracks) 井上 泰久、Keniji Kato (RightTracks) 加藤 賢二、Masaaki Kasuya (Soundcity) 粕谷 雅明、Takuro Susaki (Kodo) 洲﨑 拓郎、Akiko Umegaki (Kodo) 梅垣 晶子、Tsuyako Komada 駒田 艶子、SCI Inc. 株式会社SCI",
    tracks:[
      {name:"稻妻 Inazuma", popularity:95, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098378", ncmId:"1879098378", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=稻妻 Inazuma 原神&order=click"},
      {name:"叶落荒波 Fall of Maples", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098370", ncmId:"1879098370", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=叶落荒波 Fall of Maples 原神&order=click"},
      {name:"羁留之客 Separated Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098358", ncmId:"1879098358", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=羁留之客 Separated Dream 原神&order=click"},
      {name:"风雅之里 Streets of Elegance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098371", ncmId:"1879098371", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风雅之里 Streets of Eleg 原神&order=click"},
      {name:"永远的花火 Lingering Blossom", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108667", ncmId:"1879108667", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=永远的花火 Lingering Blos 原神&order=click"},
      {name:"静谧的国土 The Land of Her Serenity", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098364", ncmId:"1879098364", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静谧的国土 The Land of He 原神&order=click"},
      {name:"异乡之樱 In the Strange Realm of Sakura", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098365", ncmId:"1879098365", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=异乡之樱 In the Strange  原神&order=click"},
      {name:"恒静之梦 Blue Dream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108672", ncmId:"1879108672", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=恒静之梦 Blue Dream 原神&order=click"},
      {name:"华散之梦 Dream of Scattered Petals", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108677", ncmId:"1879108677", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=华散之梦 Dream of Scatte 原神&order=click"},
      {name:"鸣神的思虑 Thoughts of Lightning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108678", ncmId:"1879108678", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鸣神的思虑 Thoughts of Li 原神&order=click"},
      {name:"神秘之岛 The Mysterious Islands", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098360", ncmId:"1879098360", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=神秘之岛 The Mysterious  原神&order=click"},
      {name:"余温尚存 Sakura-Scented Kiseru", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098361", ncmId:"1879098361", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=余温尚存 Sakura-Scented  原神&order=click"},
      {name:"未曾失落的回忆 Her Legacy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098353", ncmId:"1879098353", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未曾失落的回忆 Her Legacy 原神&order=click"},
      {name:"绵延的守护 Everlasting Devotion", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108673", ncmId:"1879108673", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=绵延的守护 Everlasting De 原神&order=click"},
      {name:"悠远的关怀 Kitsune's Mask", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098369", ncmId:"1879098369", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悠远的关怀 Kitsune's Mask 原神&order=click"},
      {name:"华散之缘 Hanachirusato", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108675", ncmId:"1879108675", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=华散之缘 Hanachirusato 原神&order=click"},
      {name:"终有谢时 Time to Say Farewell", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098366", ncmId:"1879098366", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=终有谢时 Time to Say Far 原神&order=click"},
      {name:"雷樱闪闪 Flickering Sakura", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108669", ncmId:"1879108669", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雷樱闪闪 Flickering Saku 原神&order=click"},
      {name:"故人的哀嗔 Sigh of an Old Friend", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098363", ncmId:"1879098363", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=故人的哀嗔 Sigh of an Old 原神&order=click"},
      {name:"闭锁之港 The Sealed Harbor", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108674", ncmId:"1879108674", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=闭锁之港 The Sealed Harb 原神&order=click"},
      {name:"外人之岛 Island for Outlanders", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108676", ncmId:"1879108676", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=外人之岛 Island for Outl 原神&order=click"},
      {name:"商人的思归 Dream of Homeland", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098355", ncmId:"1879098355", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=商人的思归 Dream of Homel 原神&order=click"},
      {name:"乡愁如丝 Interwoven Nostalgia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108670", ncmId:"1879108670", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=乡愁如丝 Interwoven Nost 原神&order=click"},
      {name:"祭典将至 Preparation of Matsuri", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098374", ncmId:"1879098374", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=祭典将至 Preparation of  原神&order=click"},
      {name:"硝彩回忆 Island of Hanabi", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098359", ncmId:"1879098359", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=硝彩回忆 Island of Hanab 原神&order=click"},
      {name:"林间清流 Murmuring Creek", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098367", ncmId:"1879098367", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=林间清流 Murmuring Creek 原神&order=click"},
      {name:"可待追忆 Remaining Tenderness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098372", ncmId:"1879098372", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=可待追忆 Remaining Tende 原神&order=click"},
      {name:"安宁的天光 A Harmonious Rest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108679", ncmId:"1879108679", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=安宁的天光 A Harmonious R 原神&order=click"},
      {name:"神狐的祝福 Hakushin's Lullaby", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098373", ncmId:"1879098373", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=神狐的祝福 Hakushin's Lul 原神&order=click"},
      {name:"神愿之所 Where the Heart Settles", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108724", ncmId:"1879108724", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=神愿之所 Where the Heart 原神&order=click"},
      {name:"空寂如常 Miko's Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098423", ncmId:"1879098423", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空寂如常 Miko's Night 原神&order=click"},
      {name:"翩翩之庭 Where the Shirasagi Dances", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098414", ncmId:"1879098414", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=翩翩之庭 Where the Shira 原神&order=click"},
      {name:"白鹭风仪 Shirasagi's Demeanor", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108714", ncmId:"1879108714", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白鹭风仪 Shirasagi's Dem 原神&order=click"},
      {name:"天领奉行御帐前 Valor & Prowess", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108716", ncmId:"1879108716", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=天领奉行御帐前 Valor & Prow 原神&order=click"},
      {name:"营垒森森 A Night Watch", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098415", ncmId:"1879098415", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=营垒森森 A Night Watch 原神&order=click"},
      {name:"无家之伤 Samurai's Sorrow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098425", ncmId:"1879098425", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无家之伤 Samurai's Sorro 原神&order=click"},
      {name:"伤痛的事话 Scarred Island", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108715", ncmId:"1879108715", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=伤痛的事话 Scarred Island 原神&order=click"},
      {name:"寂静的证言 Silent Testimony", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098416", ncmId:"1879098416", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寂静的证言 Silent Testimo 原神&order=click"},
      {name:"无灵魂处的灵魂 Soul of Soulless Conditions", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108717", ncmId:"1879108717", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无灵魂处的灵魂 Soul of Soul 原神&order=click"},
      {name:"八酝之民 Ones Who Strive to Live", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108727", ncmId:"1879108727", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=八酝之民 Ones Who Strive 原神&order=click"},
      {name:"湮没之音 Resounding of Silence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098418", ncmId:"1879098418", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=湮没之音 Resounding of S 原神&order=click"},
      {name:"无可试探 You Shall Not Tempt It", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108722", ncmId:"1879108722", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无可试探 You Shall Not T 原神&order=click"},
      {name:"无神的丘冢 The Lost Mound", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108710", ncmId:"1879108710", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无神的丘冢 The Lost Mound 原神&order=click"},
      {name:"失语的哀诉 Dirge of the Soundless", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098409", ncmId:"1879098409", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=失语的哀诉 Dirge of the S 原神&order=click"},
      {name:"葛藤无奈满石垣 Nothing but Ivy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098417", ncmId:"1879098417", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=葛藤无奈满石垣 Nothing but  原神&order=click"},
      {name:"荒丘残月阴翳浓 Shadow of War", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108711", ncmId:"1879108711", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=荒丘残月阴翳浓 Shadow of Wa 原神&order=click"},
      {name:"哀哉鼓角未曾歇 Another Conflict Incoming", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108718", ncmId:"1879108718", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=哀哉鼓角未曾歇 Another Conf 原神&order=click"},
      {name:"义军之砦 Fortification of Resistance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108712", ncmId:"1879108712", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=义军之砦 Fortification o 原神&order=click"},
      {name:"坚毅的行军 Unwavering March", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098419", ncmId:"1879098419", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=坚毅的行军 Unwavering Mar 原神&order=click"},
      {name:"名椎之滩 Caress of the Spirit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098413", ncmId:"1879098413", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=名椎之滩 Caress of the S 原神&order=click"},
      {name:"搁浅的愿景 Stranded Wish", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098421", ncmId:"1879098421", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=搁浅的愿景 Stranded Wish 原神&order=click"},
      {name:"碌碌残影 Busy Silhouettes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108723", ncmId:"1879108723", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=碌碌残影 Busy Silhouette 原神&order=click"},
      {name:"虚空的处境 A Hollowed Skull", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108719", ncmId:"1879108719", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=虚空的处境 A Hollowed Sku 原神&order=click"},
      {name:"祟神低语 Whispering Tatarigami", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098411", ncmId:"1879098411", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=祟神低语 Whispering Tata 原神&order=click"},
      {name:"牺牲的教谕 Orobashi's Teaching", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098412", ncmId:"1879098412", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=牺牲的教谕 Orobashi's Tea 原神&order=click"},
      {name:"雷隐遗事 Forgotten Epic", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098420", ncmId:"1879098420", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雷隐遗事 Forgotten Epic 原神&order=click"},
      {name:"亡者的诉说 Serpent's Tragedy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108726", ncmId:"1879108726", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=亡者的诉说 Serpent's Trag 原神&order=click"},
      {name:"熟悉的航程 Embrace of Sea Waves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108746", ncmId:"1879108746", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=熟悉的航程 Embrace of Sea 原神&order=click"},
      {name:"斩雾破竹 Duel in the Mist", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108765", ncmId:"1879108765", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=斩雾破竹 Duel in the Mis 原神&order=click"},
      {name:"难逃之阵 Against the Invisible Net", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108767", ncmId:"1879108767", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=难逃之阵 Against the Inv 原神&order=click"},
      {name:"空行不羁 Overlord of the Thunderstorm", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879108774", ncmId:"1879108774", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=空行不羁 Overlord of the 原神&order=click"},
      {name:"驱敌逐北 Fiery Pursuit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1879098466", ncmId:"1879098466", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=驱敌逐北 Fiery Pursuit 原神&order=click"},
    ]
  },
  // ===== 珍珠之歌（version）=====
  { id:"627530243", name:"原神-珍珠之歌 The Shimmering Voyage", type:"version", region:null, trackCount:68, releaseDate:"2021-07-18", version:"1.6",
    neteaseUrl:"https://music.163.com/#/album?id=130405076",
    neteaseAlbumId:"130405076",
    desc:"《原神》1.0回顾主题OST《珍珠之歌 The Shimmering Voyage》正式上线，专辑分为《海岛童话 Fairytale of the Isles》、《烁烁明星 Blazing Stars》、《激流与岩壑 Roar of the Formidable》与《陌客的旅途 A Stranger's Sojourn》4张分碟，共收录68首由陈致逸@HOYO-MiX作曲，HOYO-MiX团队制作的《原神》原声音乐",
    tracks:[
      {name:"希望的航程 What a Hopeful Voyage", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403401", ncmId:"1861403401", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=希望的航程 What a Hopeful 原神&order=click"},
      {name:"广袤的晴空 Vast and Blue", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403399", ncmId:"1861403399", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=广袤的晴空 Vast and Blue 原神&order=click"},
      {name:"微波轻摇 Mesmerizing Waves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403400", ncmId:"1861403400", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=微波轻摇 Mesmerizing Wav 原神&order=click"},
      {name:"远航入梦 Journey Into Sweet Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403397", ncmId:"1861403397", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=远航入梦 Journey Into Sw 原神&order=click"},
      {name:"海风细语 Whispering Seabreeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403393", ncmId:"1861403393", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海风细语 Whispering Seab 原神&order=click"},
      {name:"小憩沙滩 Sunshine Beach", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403398", ncmId:"1861403398", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=小憩沙滩 Sunshine Beach 原神&order=click"},
      {name:"海岛精灵 Ariel's Footprints", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861402593", ncmId:"1861402593", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海岛精灵 Ariel's Footpri 原神&order=click"},
      {name:"水母之歌 Melody of Jellyfish", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403396", ncmId:"1861403396", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=水母之歌 Melody of Jelly 原神&order=click"},
      {name:"难得的静谧 Comforting Quietude", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403389", ncmId:"1861403389", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=难得的静谧 Comforting Qui 原神&order=click"},
      {name:"海螺中的回音 Old Tales Preserved", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403394", ncmId:"1861403394", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=海螺中的回音 Old Tales Pre 原神&order=click"},
      {name:"谨慎的探索 Cautious Explorers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861402591", ncmId:"1861402591", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=谨慎的探索 Cautious Explo 原神&order=click"},
      {name:"光彩渐逝的故事 In Stories of Fading Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403390", ncmId:"1861403390", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=光彩渐逝的故事 In Stories o 原神&order=click"},
      {name:"闲适的陪伴 Cozy Company", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861402595", ncmId:"1861402595", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=闲适的陪伴 Cozy Company 原神&order=click"},
      {name:"往昔的诉说 Reminiscence of the Old Days", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861403392", ncmId:"1861403392", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=往昔的诉说 Reminiscence o 原神&order=click"},
      {name:"遥远的嘱托 Faraway Solicitude", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861402597", ncmId:"1861402597", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遥远的嘱托 Faraway Solici 原神&order=click"},
      {name:"烈风的序章 Overture of Storms", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577590", ncmId:"1861577590", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烈风的序章 Overture of St 原神&order=click"},
      {name:"火花的初遇 A Sparky Clash", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577539", ncmId:"1861577539", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=火花的初遇 A Sparky Clash 原神&order=click"},
      {name:"无虑无猜的岁月 Innocent Age", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861576557", ncmId:"1861576557", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无虑无猜的岁月 Innocent Age 原神&order=click"},
      {name:"欢愉的源泉 Whence the Flow Cometh", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577580", ncmId:"1861577580", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=欢愉的源泉 Whence the Flo 原神&order=click"},
      {name:"美食寻踪 Hunt for Delicacy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577540", ncmId:"1861577540", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=美食寻踪 Hunt for Delica 原神&order=click"},
      {name:"小小恶作剧 Sneaky & Mischievous", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861576535", ncmId:"1861576535", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=小小恶作剧 Sneaky & Misch 原神&order=click"},
      {name:"微醺的回忆 Mellow Memories", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861576558", ncmId:"1861576558", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=微醺的回忆 Mellow Memorie 原神&order=click"},
      {name:"狼般的少年 The Wolf Boy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861576536", ncmId:"1861576536", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=狼般的少年 The Wolf Boy 原神&order=click"},
      {name:"秣马厉兵 Battle Preparation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861576553", ncmId:"1861576553", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=秣马厉兵 Battle Preparat 原神&order=click"},
      {name:"候汝久时 The Astrologist Awaiting", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577560", ncmId:"1861577560", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=候汝久时 The Astrologist 原神&order=click"},
      {name:"星知晓的旧梦 The Starlit Past", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577581", ncmId:"1861577581", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=星知晓的旧梦 The Starlit P 原神&order=click"},
      {name:"炉边小憩 Fireside Rest", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861576559", ncmId:"1861576559", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=炉边小憩 Fireside Rest 原神&order=click"},
      {name:"凶险的密谋 A Wicked Plot", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577587", ncmId:"1861577587", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=凶险的密谋 A Wicked Plot 原神&order=click"},
      {name:"吟游诗人的把戏 A Cunning Trick", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861576554", ncmId:"1861576554", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=吟游诗人的把戏 A Cunning Tr 原神&order=click"},
      {name:"女士驾临 L'arrivo della Signora", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577589", ncmId:"1861577589", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=女士驾临 L'arrivo della  原神&order=click"},
      {name:"希望的和风 A Yearning Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577582", ncmId:"1861577582", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=希望的和风 A Yearning Bre 原神&order=click"},
      {name:"白日梦的涟漪 Ripples of Daydream", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577584", ncmId:"1861577584", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白日梦的涟漪 Ripples of Da 原神&order=click"},
      {name:"重归青天的歌 Welcome Back, My Companion", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861576562", ncmId:"1861576562", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=重归青天的歌 Welcome Back, 原神&order=click"},
      {name:"岩主的骤崩 The Sudden Collapse", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577586", ncmId:"1861577586", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=岩主的骤崩 The Sudden Col 原神&order=click"},
      {name:"天权为尊 The Lunar-Eclipsing Palace", popularity:52, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577583", ncmId:"1861577583", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=天权为尊 The Lunar-Eclip 原神&order=click"},
      {name:"意料之外的救星 Unexpected Savior", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577578", ncmId:"1861577578", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=意料之外的救星 Unexpected S 原神&order=click"},
      {name:"异乡的归书 A Letter From Afar", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861576556", ncmId:"1861576556", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=异乡的归书 A Letter From  原神&order=click"},
      {name:"蒲苇如丝 Lovers' Oath", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861577585", ncmId:"1861577585", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蒲苇如丝 Lovers' Oath 原神&order=click"},
      {name:"不冻的激浪 All-Conquering Tide", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579691", ncmId:"1861579691", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不冻的激浪 All-Conquering 原神&order=click"},
      {name:"永无谢幕的演出 Never-Ending Performance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578701", ncmId:"1861578701", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=永无谢幕的演出 Never-Ending 原神&order=click"},
      {name:"斩破风暴的魔鲸 Wrath of Monoceros Caeli", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578697", ncmId:"1861578697", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=斩破风暴的魔鲸 Wrath of Mon 原神&order=click"},
      {name:"同漩涡共舞 Dance with the Great Vortex", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578700", ncmId:"1861578700", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=同漩涡共舞 Dance with the 原神&order=click"},
      {name:"天遒歌 Ode to Azhdaha", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578699", ncmId:"1861578699", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=天遒歌 Ode to Azhdaha 原神&order=click"},
      {name:"岩壑之崩 Rage Beneath the Mountains", popularity:68, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578703", ncmId:"1861578703", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=岩壑之崩 Rage Beneath th 原神&order=click"},
      {name:"珍珠之歌 Hymn of the Pearl", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579781", ncmId:"1861579781", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=珍珠之歌 Hymn of the Pea 原神&order=click"},
      {name:"陨落之星 Overture of Falling Stars", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579780", ncmId:"1861579780", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=陨落之星 Overture of Fal 原神&order=click"},
      {name:"浮浪人的心机 Ominous Fandango", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579821", ncmId:"1861579821", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浮浪人的心机 Ominous Fanda 原神&order=click"},
      {name:"直面纷争的狂喜 Rapture of the Chaos", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579818", ncmId:"1861579818", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=直面纷争的狂喜 Rapture of t 原神&order=click"},
      {name:"魔王武装 Foul Legacy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579782", ncmId:"1861579782", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=魔王武装 Foul Legacy 原神&order=click"},
      {name:"黄金沉眠之处 Golden Dreams", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579820", ncmId:"1861579820", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=黄金沉眠之处 Golden Dreams 原神&order=click"},
      {name:"玉影徘徊 Palace of Jadeite", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579819", ncmId:"1861579819", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=玉影徘徊 Palace of Jadei 原神&order=click"},
      {name:"掩月之阁 Moon-Eclipsing Chamber", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579804", ncmId:"1861579804", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=掩月之阁 Moon-Eclipsing  原神&order=click"},
      {name:"凯歌的前奏 The Imminent Triumph", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578815", ncmId:"1861578815", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=凯歌的前奏 The Imminent T 原神&order=click"},
      {name:"高贵的诀别 A Noble Sacrifice", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579833", ncmId:"1861579833", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=高贵的诀别 A Noble Sacrif 原神&order=click"},
      {name:"柔情留忆 Lingering Bitterness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578817", ncmId:"1861578817", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=柔情留忆 Lingering Bitte 原神&order=click"},
      {name:"寒寂中盛放 Frostbiting Bloom", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578803", ncmId:"1861578803", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寒寂中盛放 Frostbiting Bl 原神&order=click"},
      {name:"夜叉的回叙 Tale of the Yakshas", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578818", ncmId:"1861578818", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夜叉的回叙 Tale of the Ya 原神&order=click"},
      {name:"风花的邀约 Invitation of Windblume", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579822", ncmId:"1861579822", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风花的邀约 Invitation of  原神&order=click"},
      {name:"灾厄的一击 An Inauspicious Blow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579803", ncmId:"1861579803", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=灾厄的一击 An Inauspiciou 原神&order=click"},
      {name:"深渊下的离别 Fateful Departing", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579806", ncmId:"1861579806", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=深渊下的离别 Fateful Depar 原神&order=click"},
      {name:"游击骑士 Reconnaissance Captain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578804", ncmId:"1861578804", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=游击骑士 Reconnaissance  原神&order=click"},
      {name:"磐峦的恶意 Ominous Monolith", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578821", ncmId:"1861578821", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=磐峦的恶意 Ominous Monoli 原神&order=click"},
      {name:"创龙点睛 Through the Eyes of a Dragon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579823", ncmId:"1861579823", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=创龙点睛 Through the Eye 原神&order=click"},
      {name:"特瓦林，抵达！ Dvalin Is Landing", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578765", ncmId:"1861578765", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=特瓦林，抵达！ Dvalin Is La 原神&order=click"},
      {name:"盛夏乐园 Summertime Wonderland", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579817", ncmId:"1861579817", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=盛夏乐园 Summertime Wond 原神&order=click"},
      {name:"夏日新冒险！ A New Summer Adventure!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579784", ncmId:"1861579784", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夏日新冒险！ A New Summer  原神&order=click"},
      {name:"山巅雪国的记忆 Tales From the Snow Mountain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861579836", ncmId:"1861579836", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山巅雪国的记忆 Tales From t 原神&order=click"},
      {name:"命定的离别 Destined Parting", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1861578838", ncmId:"1861578838", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=命定的离别 Destined Parti 原神&order=click"},
    ]
  },
  // ===== 漩涡、落星与冰山（scene）=====
  { id:"759741042", name:"原神-漩涡、落星与冰山  Vortex of Legends", type:"scene", region:"mondstadt", trackCount:17, releaseDate:"2021-04-01", version:"1.2",
    neteaseUrl:"https://music.163.com/#/album?id=125398111",
    neteaseAlbumId:"125398111",
    desc:"《原神》龙脊雪山主题OST《漩涡、落星与冰山  Vortex of Legends》正式上线，共收录17首由陈致逸@ HOYO-MiX为《原神》龙脊雪山地区创作的原声音乐",
    tracks:[
      {name:"雪掩的往事 Snow-Buried Tales", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833805536", ncmId:"1833805536", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雪掩的往事 Snow-Buried Ta 原神&order=click"},
      {name:"银白的希望 Fragile Fantasy", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833806442", ncmId:"1833806442", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=银白的希望 Fragile Fantas 原神&order=click"},
      {name:"霜的精灵 Chattering Snowflakes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833805557", ncmId:"1833805557", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=霜的精灵 Chattering Snow 原神&order=click"},
      {name:"在梦乡重聚 Serene and Sweet Adieu", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833806429", ncmId:"1833806429", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=在梦乡重聚 Serene and Swe 原神&order=click"},
      {name:"冰下的碎梦 Glistening Shards", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833805537", ncmId:"1833805537", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冰下的碎梦 Glistening Sha 原神&order=click"},
      {name:"遗忘的流风 Ad Oblivione", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833806443", ncmId:"1833806443", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=遗忘的流风 Ad Oblivione 原神&order=click"},
      {name:"寒潮的余响 Abiding Chills", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833805535", ncmId:"1833805535", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=寒潮的余响 Abiding Chills 原神&order=click"},
      {name:"极寒的险地 Menacing Cove", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833805539", ncmId:"1833805539", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=极寒的险地 Menacing Cove 原神&order=click"},
      {name:"雪暴中迷途 Striding in the Snowstorm", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833806433", ncmId:"1833806433", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雪暴中迷途 Striding in th 原神&order=click"},
      {name:"隐匿的凶兆 Sinister Mist", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833805541", ncmId:"1833805541", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=隐匿的凶兆 Sinister Mist 原神&order=click"},
      {name:"静谧的厅堂 In the Desolate Hallway", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833806431", ncmId:"1833806431", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静谧的厅堂 In the Desolat 原神&order=click"},
      {name:"山林的故园 The Flourishing Past", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833806430", ncmId:"1833806430", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山林的故园 The Flourishin 原神&order=click"},
      {name:"未完成的画作 Unfinished Frescoes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833805552", ncmId:"1833805552", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=未完成的画作 Unfinished Fr 原神&order=click"},
      {name:"冰风的独舞 Spin of Ice Crystals", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833805559", ncmId:"1833805559", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冰风的独舞 Spin of Ice Cr 原神&order=click"},
      {name:"雪国的终曲 Finale of the Snowtomb", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833805560", ncmId:"1833805560", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=雪国的终曲 Finale of the  原神&order=click"},
      {name:"色彩的记忆 Once-Colored Memories", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833806441", ncmId:"1833806441", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=色彩的记忆 Once-Colored M 原神&order=click"},
      {name:"皎洁的笑颜 Moonlike Smile", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1833805540", ncmId:"1833805540", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=皎洁的笑颜 Moonlike Smile 原神&order=click"},
    ]
  },
  // ===== 闪耀的群星（character）=====
  { id:"433903784", name:"原神-闪耀的群星 The Stellar Moments", type:"character", region:null, trackCount:17, releaseDate:"2021-02-03", version:"1.0",
    neteaseUrl:"https://music.163.com/#/album?id=122524667",
    neteaseAlbumId:"122524667",
    desc:"《原神》首张角色主题OST《闪耀的群星 The Stellar Moments》正式上线，共收录17首由陈致逸@ HOYO-MiX为《原神》游戏角色创作的原声音乐",
    tracks:[
      {name:"诗人的工作 Bard's Adventure", popularity:52, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817410055", ncmId:"1817410055", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=诗人的工作 Bard's Adventu 原神&order=click"},
      {name:"真红骑士，出发！ Let's Go, Crimson Knight!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817406380", ncmId:"1817406380", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=真红骑士，出发！ Let's Go, C 原神&order=click"},
      {name:"童梦历险记 Where the Sunlight Flees", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817406371", ncmId:"1817406371", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=童梦历险记 Where the Sunl 原神&order=click"},
      {name:"烈火急烹 Flaming Fry", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817410046", ncmId:"1817410046", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烈火急烹 Flaming Fry 原神&order=click"},
      {name:"永夜的序曲 Ouvertüre der ewigen Nacht", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817410053", ncmId:"1817410053", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=永夜的序曲 Ouvertüre der  原神&order=click"},
      {name:"夏宫灵囿 Sieh an, mein Sommernachtgarten!", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817406377", ncmId:"1817406377", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=夏宫灵囿 Sieh an, mein S 原神&order=click"},
      {name:"度厄童子 Preserver of Fortune", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817406372", ncmId:"1817406372", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=度厄童子 Preserver of Fo 原神&order=click"},
      {name:"星天的预告 Surge of Prophecies", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817406370", ncmId:"1817406370", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=星天的预告 Surge of Proph 原神&order=click"},
      {name:"埃阿斯的回信 Letter From Ajax", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817410056", ncmId:"1817410056", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=埃阿斯的回信 Letter From A 原神&order=click"},
      {name:"自雪国而来 From Snezhnaya With Boldness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817406381", ncmId:"1817406381", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=自雪国而来 From Snezhnaya 原神&order=click"},
      {name:"独家特调 Exclusive Specialty", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817406373", ncmId:"1817406373", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=独家特调 Exclusive Speci 原神&order=click"},
      {name:"迸发的炽焰 Rockin' With Fire", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817406376", ncmId:"1817406376", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=迸发的炽焰 Rockin' With F 原神&order=click"},
      {name:"霆霓快雨 Nimble as Lightning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817410050", ncmId:"1817410050", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=霆霓快雨 Nimble as Light 原神&order=click"},
      {name:"白皑中的冥想 Contemplation in Snow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817406390", ncmId:"1817406390", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白皑中的冥想 Contemplation 原神&order=click"},
      {name:"创生的灵慧 Genius of Takwin", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817406382", ncmId:"1817406382", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=创生的灵慧 Genius of Takw 原神&order=click"},
      {name:"麟跃幽岩 Qilin's Prance", popularity:55, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817410057", ncmId:"1817410057", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=麟跃幽岩 Qilin's Prance 原神&order=click"},
      {name:"尘世闲游 Rex Incognito", popularity:78, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1817410059", ncmId:"1817410059", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=尘世闲游 Rex Incognito 原神&order=click"},
    ]
  },
  // ===== 皎月云间之梦想（scene）=====
  { id:"973878102", name:"原神-皎月云间之梦 Jade Moon Upon a Sea of Clouds", type:"scene", region:"liyue", trackCount:69, releaseDate:"2020-11-05", version:"1.1",
    neteaseUrl:"https://music.163.com/#/album?id=97767168",
    neteaseAlbumId:"97767168",
    desc:"《原神》璃月篇OST《皎月云间之梦 Jade Moon Upon a Sea of Clouds 》正式上线，专辑分为《琉璃明月照海平 Glazed Moon Over the Tides》、《山巅清心云间月 Shimmering Sea of Clouds and Moonlight》与《璃月鏖战录 Battles of Liyue》3张分碟，共收录69首由陈致逸@ HOYO-MiX为《原神》璃月地区创作的原声音乐。璃月篇精选曲目由伦敦爱乐乐团、上海交响乐团与民乐艺术家演奏，分别于AiRStudios录音棚、上海交响乐团音乐厅完成录制",
    tracks:[
      {name:"璃月 Liyue", popularity:125, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276411", ncmId:"1492276411", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=璃月 Liyue 原神&order=click"},
      {name:"杯中明月 Moon in One's Cup", popularity:98, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276426", ncmId:"1492276426", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=杯中明月 Moon in One's C 原神&order=click"},
      {name:"商港的闲暇 Relaxation in Liyue", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276412", ncmId:"1492276412", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=商港的闲暇 Relaxation in  原神&order=click"},
      {name:"环佩凭栏望千帆 Maiden's Longing", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275678", ncmId:"1492275678", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=环佩凭栏望千帆 Maiden's Lon 原神&order=click"},
      {name:"璃月的日出 Sun Rises in Liyue", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275684", ncmId:"1492275684", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=璃月的日出 Sun Rises in L 原神&order=click"},
      {name:"晚安，璃月 Good Night, Liyue", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276419", ncmId:"1492276419", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晚安，璃月 Good Night, Li 原神&order=click"},
      {name:"璃月的一日将尽 Call It a Day in Liyue", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276418", ncmId:"1492276418", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=璃月的一日将尽 Call It a Da 原神&order=click"},
      {name:"璃月的晴空 Clear Sky Over Liyue", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276420", ncmId:"1492276420", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=璃月的晴空 Clear Sky Over 原神&order=click"},
      {name:"晶莹可掇(琉璃亭) A Transparent Moon (Liuli Pavilion)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275670", ncmId:"1492275670", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晶莹可掇(琉璃亭) A Transpar 原神&order=click"},
      {name:"北国的宝库 Treasury From the Northland", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275681", ncmId:"1492275681", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=北国的宝库 Treasury From  原神&order=click"},
      {name:"品茗尝清心(望舒昼间) Cozy Leisure Time (Wangshu Daytime)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275685", ncmId:"1492275685", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=品茗尝清心(望舒昼间) Cozy Lei 原神&order=click"},
      {name:"美梦抚归人(望舒夜间) Sojourner's Sweet Dream (Wangshu Night)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275680", ncmId:"1492275680", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=美梦抚归人(望舒夜间) Sojourne 原神&order=click"},
      {name:"逶迤绿水长 Winding River", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275672", ncmId:"1492275672", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=逶迤绿水长 Winding River 原神&order=click"},
      {name:"轻波微荡 Mild Waves", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276415", ncmId:"1492276415", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=轻波微荡 Mild Waves 原神&order=click"},
      {name:"钓客漫歌 Rhythm Amidst the Reeds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275669", ncmId:"1492275669", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=钓客漫歌 Rhythm Amidst t 原神&order=click"},
      {name:"源流汇响 Flows of Jade-Like Water", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275671", ncmId:"1492275671", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=源流汇响 Flows of Jade-L 原神&order=click"},
      {name:"幽谷多芳草 Blossoms Across the Valley", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275673", ncmId:"1492275673", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽谷多芳草 Blossoms Acros 原神&order=click"},
      {name:"多情东逝 Flow of Mildness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276421", ncmId:"1492276421", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=多情东逝 Flow of Mildnes 原神&order=click"},
      {name:"山阴漫步 Stroll in the Shadows", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276423", ncmId:"1492276423", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山阴漫步 Stroll in the S 原神&order=click"},
      {name:"古道笛声 Melodious Flute", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275674", ncmId:"1492275674", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=古道笛声 Melodious Flute 原神&order=click"},
      {name:"清昼细雨 Gentle Rain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275675", ncmId:"1492275675", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清昼细雨 Gentle Rain 原神&order=click"},
      {name:"竹林的轻语 Vague Whispers", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276417", ncmId:"1492276417", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=竹林的轻语 Vague Whispers 原神&order=click"},
      {name:"不复回的传说 Legends Swept Away", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275677", ncmId:"1492275677", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不复回的传说 Legends Swept 原神&order=click"},
      {name:"归客的轻歌 Joy of Returning", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276416", ncmId:"1492276416", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=归客的轻歌 Joy of Returni 原神&order=click"},
      {name:"离原之草 Loner's Departure", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276422", ncmId:"1492276422", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=离原之草 Loner's Departu 原神&order=click"},
      {name:"原上狐鸣 Foxes at Play", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276424", ncmId:"1492276424", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=原上狐鸣 Foxes at Play 原神&order=click"},
      {name:"怀乡的原野 Plain of Nostalgia", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275683", ncmId:"1492275683", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=怀乡的原野 Plain of Nosta 原神&order=click"},
      {name:"希望的明日 Another Hopeful Tomorrow", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275686", ncmId:"1492275686", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=希望的明日 Another Hopefu 原神&order=click"},
      {name:"小小的光 This Little Light of Mine", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275687", ncmId:"1492275687", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=小小的光 This Little Lig 原神&order=click"},
      {name:"宽怀的传说 Legend of Redemption", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276425", ncmId:"1492276425", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=宽怀的传说 Legend of Rede 原神&order=click"},
      {name:"暧暧含光 Hazy Light", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276427", ncmId:"1492276427", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=暧暧含光 Hazy Light 原神&order=click"},
      {name:"潮汐浮梦 Scattered Amongst the Tides", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275688", ncmId:"1492275688", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=潮汐浮梦 Scattered Among 原神&order=click"},
      {name:"随海风而来 Rhythms From the Conch", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275689", ncmId:"1492275689", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=随海风而来 Rhythms From t 原神&order=click"},
      {name:"山风拂萝衣(轻策昼间) Peaceful Hike (Qingce Daytime)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275845", ncmId:"1492275845", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山风拂萝衣(轻策昼间) Peaceful 原神&order=click"},
      {name:"不再年轻的村庄(轻策夜间) The Fading Stories (Qingce Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276660", ncmId:"1492276660", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不再年轻的村庄(轻策夜间) The Fa 原神&order=click"},
      {name:"倦飞之鸟 Wandering Flight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275974", ncmId:"1492275974", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=倦飞之鸟 Wandering Fligh 原神&order=click"},
      {name:"追寻仙迹 Faint Tracks", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275930", ncmId:"1492275930", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=追寻仙迹 Faint Tracks 原神&order=click"},
      {name:"无心出岫 Idle Away From Mountains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276635", ncmId:"1492276635", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无心出岫 Idle Away From  原神&order=click"},
      {name:"峭岩作歌 Humming Amidst Rocks", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276636", ncmId:"1492276636", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=峭岩作歌 Humming Amidst  原神&order=click"},
      {name:"云海之上 Above the Sea of Clouds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275928", ncmId:"1492275928", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=云海之上 Above the Sea o 原神&order=click"},
      {name:"偷闲浮生 Adeptus' Retirement", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276610", ncmId:"1492276610", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=偷闲浮生 Adeptus' Retire 原神&order=click"},
      {name:"亭台闲坐 A Casual Visit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275929", ncmId:"1492275929", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=亭台闲坐 A Casual Visit 原神&order=click"},
      {name:"偶遇归人 A Serendipitous Encounter", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276611", ncmId:"1492276611", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=偶遇归人 A Serendipitous 原神&order=click"},
      {name:"白鹤之飞 Freedom of Crane", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276641", ncmId:"1492276641", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=白鹤之飞 Freedom of Cran 原神&order=click"},
      {name:"天霁日出 Rays of Sunlight", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275966", ncmId:"1492275966", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=天霁日出 Rays of Sunligh 原神&order=click"},
      {name:"虹霞垂天 Rainbow at Summit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275967", ncmId:"1492275967", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=虹霞垂天 Rainbow at Summ 原神&order=click"},
      {name:"清泉入云海 Spring in Clouds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275979", ncmId:"1492275979", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=清泉入云海 Spring in Clou 原神&order=click"},
      {name:"仙家独酌 Adeptus' Solace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276640", ncmId:"1492276640", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=仙家独酌 Adeptus' Solace 原神&order=click"},
      {name:"洞府徘徊 The Absence of Adepti", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276629", ncmId:"1492276629", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=洞府徘徊 The Absence of  原神&order=click"},
      {name:"风静云起 Emerging Clouds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276642", ncmId:"1492276642", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风静云起 Emerging Clouds 原神&order=click"},
      {name:"岩间对饮 Drink With a Hermit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276643", ncmId:"1492276643", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=岩间对饮 Drink With a He 原神&order=click"},
      {name:"山路青苔 Moss Covered Path", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275957", ncmId:"1492275957", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山路青苔 Moss Covered Pa 原神&order=click"},
      {name:"云间孤鸿 Bird Call From Afar", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275960", ncmId:"1492275960", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=云间孤鸿 Bird Call From  原神&order=click"},
      {name:"仙人的棋局 Red Leaf on the Chessboard", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275956", ncmId:"1492275956", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=仙人的棋局 Red Leaf on th 原神&order=click"},
      {name:"幽涧泠泠 Secluded Sanctuary", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276647", ncmId:"1492276647", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=幽涧泠泠 Secluded Sanctu 原神&order=click"},
      {name:"浮影掠光映百合 Flickering Petals", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276646", ncmId:"1492276646", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=浮影掠光映百合 Flickering P 原神&order=click"},
      {name:"青云流风饰霓裳 Swinging in the Breeze", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275973", ncmId:"1492275973", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=青云流风饰霓裳 Swinging in  原神&order=click"},
      {name:"孑立的群岩 Solitude Mountains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275964", ncmId:"1492275964", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=孑立的群岩 Solitude Mount 原神&order=click"},
      {name:"悠远的鸟鸣 Distant Resonance", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276644", ncmId:"1492276644", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悠远的鸟鸣 Distant Resona 原神&order=click"},
      {name:"悠古的脚步 Foregone Giants", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275978", ncmId:"1492275978", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=悠古的脚步 Foregone Giant 原神&order=click"},
      {name:"山间回望 Linger in the Valley", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492275965", ncmId:"1492275965", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=山间回望 Linger in the V 原神&order=click"},
      {name:"沉睡的往昔 Slumbering Lore", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276659", ncmId:"1492276659", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=沉睡的往昔 Slumbering Lor 原神&order=click"},
      {name:"黯然的城塞 Silent Ruins", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276634", ncmId:"1492276634", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=黯然的城塞 Silent Ruins 原神&order=click"},
      {name:"孤独的漫行者 Lone Drifter", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276661", ncmId:"1492276661", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=孤独的漫行者 Lone Drifter 原神&order=click"},
      {name:"失落的愿景 Lost Expectation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276648", ncmId:"1492276648", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=失落的愿景 Lost Expectati 原神&order=click"},
      {name:"壶中洞天 The Realm Within", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492276672", ncmId:"1492276672", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=壶中洞天 The Realm Withi 原神&order=click"},
      {name:"疾如猛火 Rapid as Wildfires", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492283139", ncmId:"1492283139", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=疾如猛火 Rapid as Wildfi 原神&order=click"},
      {name:"激流逐浪 Chasing the Torrents", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492283138", ncmId:"1492283138", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=激流逐浪 Chasing the Tor 原神&order=click"},
      {name:"鲜衣游侠 Gallant Challenge", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1492281430", ncmId:"1492281430", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=鲜衣游侠 Gallant Challen 原神&order=click"},
    ]
  },
  // ===== 风与牧歌之城（scene）=====
  { id:"481572019", name:"原神-风与牧歌之城 City of Winds and Idylls", type:"scene", region:"mondstadt", trackCount:63, releaseDate:"2020-09-27", version:"1.0",
    neteaseUrl:"https://music.163.com/#/album?id=95790219",
    neteaseAlbumId:"95790219",
    desc:"《原神》公测纪念OST-蒙德篇专辑《风与牧歌之城 City of Winds and Idylls》正式上线，专辑分为《风与牧歌之城 City of Winds and Idylls》、《蒲公英的国度  the Horizon of Dandelion》与《蒙德战记 Saga of the West Wind》3张分碟，共收录63首由陈致逸@HOYO-MiX为《原神》蒙德地区创作的原声音乐",
    tracks:[
      {name:"宁静的黄昏 Twilight Serenity (Genshin Impact Main Theme Var.)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392130", ncmId:"1481392130", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=宁静的黄昏 Twilight Seren 原神&order=click"},
      {name:"风的传说 Legend of the Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390529", ncmId:"1481390529", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风的传说 Legend of the W 原神&order=click"},
      {name:"风所爱之城 The City Favored By Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392245", ncmId:"1481392245", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风所爱之城 The City Favor 原神&order=click"},
      {name:"蒙德城繁忙的午后 Bustling Afternoon of Mondstadt", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392262", ncmId:"1481392262", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蒙德城繁忙的午后 Bustling Af 原神&order=click"},
      {name:"蒙德的黄昏 Dusk in Mondstadt", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392257", ncmId:"1481392257", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蒙德的黄昏 Dusk in Mondst 原神&order=click"},
      {name:"星光下的蒙德 Mondstadt Starlit", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390520", ncmId:"1481390520", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=星光下的蒙德 Mondstadt Sta 原神&order=click"},
      {name:"蒙德的月光 Moonlight in Mondstadt", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392244", ncmId:"1481392244", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蒙德的月光 Moonlight in M 原神&order=click"},
      {name:"蒙德的又一日 Another Day in Mondstadt", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390511", ncmId:"1481390511", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蒙德的又一日 Another Day i 原神&order=click"},
      {name:"风带来的圣歌 Windborne Hymn", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390533", ncmId:"1481390533", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风带来的圣歌 Windborne Hym 原神&order=click"},
      {name:"西风骑士团 Knights of Favonius", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392255", ncmId:"1481392255", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=西风骑士团 Knights of Fav 原神&order=click"},
      {name:"天使的馈赠 Angel's Share", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392263", ncmId:"1481392263", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=天使的馈赠 Angel's Share 原神&order=click"},
      {name:"剪影与蹑步 Silhouette and Silk Steps", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390530", ncmId:"1481390530", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=剪影与蹑步 Silhouette and 原神&order=click"},
      {name:"危险的小径 Perilous Path", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392264", ncmId:"1481392264", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=危险的小径 Perilous Path 原神&order=click"},
      {name:"直面 Say My Name", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392261", ncmId:"1481392261", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=直面 Say My Name 原神&order=click"},
      {name:"呃，这可没想到… Welp, Didn't Expect That", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392259", ncmId:"1481392259", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=呃，这可没想到… Welp, Didn' 原神&order=click"},
      {name:"有趣的挑战 An Interesting Labour", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390532", ncmId:"1481390532", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=有趣的挑战 An Interesting 原神&order=click"},
      {name:"速度加快 Make Haste, Partner", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390531", ncmId:"1481390531", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=速度加快 Make Haste, Par 原神&order=click"},
      {name:"开心的一天 A Happy Day", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390501", ncmId:"1481390501", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=开心的一天 A Happy Day 原神&order=click"},
      {name:"低语森林的重逢 Reunion in the Whispering Woods", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390525", ncmId:"1481390525", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=低语森林的重逢 Reunion in t 原神&order=click"},
      {name:"震惊 Startled", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390500", ncmId:"1481390500", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=震惊 Startled 原神&order=click"},
      {name:"初遇安柏 Meeting Amber", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390502", ncmId:"1481390502", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=初遇安柏 Meeting Amber 原神&order=click"},
      {name:"风暴降临 Storm Befalls", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392253", ncmId:"1481392253", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风暴降临 Storm Befalls 原神&order=click"},
      {name:"淡淡的不安 Slight Distress", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390534", ncmId:"1481390534", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=淡淡的不安 Slight Distres 原神&order=click"},
      {name:"同伴的力量 Tender Strength", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392260", ncmId:"1481392260", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=同伴的力量 Tender Strengt 原神&order=click"},
      {name:"将至的凯歌 Imminent Triumph", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392254", ncmId:"1481392254", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=将至的凯歌 Imminent Trium 原神&order=click"},
      {name:"情不自禁 Beckoning (Genshin Impact Main Theme Var.)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392040", ncmId:"1481392040", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=情不自禁 Beckoning (Gens 原神&order=click"},
      {name:"旅途的开始 Hence, Begins the Journey", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390641", ncmId:"1481390641", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=旅途的开始 Hence, Begins  原神&order=click"},
      {name:"晨曦酒庄 Dawn Winery Theme", popularity:62, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390619", ncmId:"1481390619", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晨曦酒庄 Dawn Winery The 原神&order=click"},
      {name:"破晓前的流光 Before Dawn, at the Winery", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390635", ncmId:"1481390635", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=破晓前的流光 Before Dawn,  原神&order=click"},
      {name:"见惯的风景 A Familiar Sight and Leisure", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390634", ncmId:"1481390634", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=见惯的风景 A Familiar Sig 原神&order=click"},
      {name:"饰金的夜色 Cold Night", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392438", ncmId:"1481392438", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=饰金的夜色 Cold Night 原神&order=click"},
      {name:"平原的低语 Whispering Plain", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392436", ncmId:"1481392436", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=平原的低语 Whispering Pla 原神&order=click"},
      {name:"七天神像 Statue of the Seven", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390644", ncmId:"1481390644", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=七天神像 Statue of the S 原神&order=click"},
      {name:"命运的初识 Acquaintance (Statue of the Seven)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390617", ncmId:"1481390617", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=命运的初识 Acquaintance ( 原神&order=click"},
      {name:"月亮处盗来的歌 Stealing Words of the Moon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390643", ncmId:"1481390643", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月亮处盗来的歌 Stealing Wor 原神&order=click"},
      {name:"旅人的暂歇 Wayfarer's Peace", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390642", ncmId:"1481390642", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=旅人的暂歇 Wayfarer's Pea 原神&order=click"},
      {name:"风洗的群山 Wind-Washed Mountains", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392439", ncmId:"1481392439", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风洗的群山 Wind-Washed Mo 原神&order=click"},
      {name:"不散的魂灵 Wayward Souls", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390636", ncmId:"1481390636", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不散的魂灵 Wayward Souls 原神&order=click"},
      {name:"追忆 Reminiscence (Genshin Impact Main Theme Var.)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392465", ncmId:"1481392465", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=追忆 Reminiscence (Gen 原神&order=click"},
      {name:"烈日之残响 Restless Blazing Sun", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390659", ncmId:"1481390659", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=烈日之残响 Restless Blazi 原神&order=click"},
      {name:"一段回忆 Remembrance (Genshin Impact Main Theme Var.)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390660", ncmId:"1481390660", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=一段回忆 Remembrance (Ge 原神&order=click"},
      {name:"地平 The Horizon", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390656", ncmId:"1481390656", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=地平 The Horizon 原神&order=click"},
      {name:"静候未来 Awaiting for the Future", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390658", ncmId:"1481390658", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=静候未来 Awaiting for th 原神&order=click"},
      {name:"月照的荒野 Moonlit Wilderness", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390646", ncmId:"1481390646", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=月照的荒野 Moonlit Wilder 原神&order=click"},
      {name:"希望的新一天 A New Day with Hope", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390662", ncmId:"1481390662", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=希望的新一天 A New Day wit 原神&order=click"},
      {name:"希望之旅 Journey of Hope (Genshin Impact Main Theme Var.)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392464", ncmId:"1481392464", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=希望之旅 Journey of Hope 原神&order=click"},
      {name:"万古之风的弃儿 Forlorn Child of Archaic Winds (Dvalin's Nest)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392469", ncmId:"1481392469", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=万古之风的弃儿 Forlorn Chil 原神&order=click"},
      {name:"太古时光的遗孤 Forsaken Child of Ancient Times (Dvalin's Nest)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390663", ncmId:"1481390663", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=太古时光的遗孤 Forsaken Chi 原神&order=click"},
      {name:"午日的眺望 Midday Prospects", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390661", ncmId:"1481390661", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=午日的眺望 Midday Prospec 原神&order=click"},
      {name:"久住往昔 Dwelling in the Past", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392466", ncmId:"1481392466", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=久住往昔 Dwelling in the 原神&order=click"},
      {name:"永恒的回忆 Eternal Anamnesis (Genshin Impact Main Theme Var.)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392468", ncmId:"1481392468", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=永恒的回忆 Eternal Anamne 原神&order=click"},
      {name:"光辉的涨落 Photon of Fluctuation", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390929", ncmId:"1481390929", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=光辉的涨落 Photon of Fluc 原神&order=click"},
      {name:"解决之道 His Resolution", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392863", ncmId:"1481392863", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=解决之道 His Resolution 原神&order=click"},
      {name:"亘古的韵律 Rhythm from Ancient Times", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392859", ncmId:"1481392859", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=亘古的韵律 Rhythm from An 原神&order=click"},
      {name:"无尽的回响 Endless Echoes", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392861", ncmId:"1481392861", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无尽的回响 Endless Echoes 原神&order=click"},
      {name:"冲啊！无畏的勇士 Charge! Fearless Warriors", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390944", ncmId:"1481390944", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冲啊！无畏的勇士 Charge! Fea 原神&order=click"},
      {name:"水滴的节拍 Beats of Water Drops", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390947", ncmId:"1481390947", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=水滴的节拍 Beats of Water 原神&order=click"},
      {name:"魔导的深秘 Magic Intrigues", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390943", ncmId:"1481390943", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=魔导的深秘 Magic Intrigue 原神&order=click"},
      {name:"无数的逆境 Against All Odds", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390950", ncmId:"1481390950", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=无数的逆境 Against All Od 原神&order=click"},
      {name:"不休的风航 Perpetual Motion of Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392821", ncmId:"1481392821", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=不休的风航 Perpetual Moti 原神&order=click"},
      {name:"乘风前行 Riders of the Wind, Onward", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392824", ncmId:"1481392824", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=乘风前行 Riders of the W 原神&order=click"},
      {name:"冰风回荡 Whirl of Boreal Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481390930", ncmId:"1481390930", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冰风回荡 Whirl of Boreal 原神&order=click"},
      {name:"冰封交响曲 Symphony of Boreal Wind", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1481392864", ncmId:"1481392864", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=冰封交响曲 Symphony of Bo 原神&order=click"},
    ]
  },
  // ===== 风与异乡人（scene）=====
  { id:"117739064", name:"原神-风与异乡人 Le Vent et les Enfants des étoiles", type:"scene", region:"mondstadt", trackCount:15, releaseDate:"2020-06-18", version:"1.0",
    neteaseUrl:"https://music.163.com/#/album?id=90924428",
    neteaseAlbumId:"90924428",
    desc:"《原神》首张音乐专辑《原神-风与异乡人 Le Vent et les Enfants des étoiles》正式上线，共精选15首由陈致逸@HOYO-MiX为《原神》游戏创作的原声音乐",
    tracks:[
      {name:"原神 Genshin Impact Main Theme", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455706958", ncmId:"1455706958", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=原神 Genshin Impact Ma 原神&order=click"},
      {name:"晨曦酒庄 Dawn Winery Theme", popularity:62, realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455706951", ncmId:"1455706951", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=晨曦酒庄 Dawn Winery The 原神&order=click"},
      {name:"甜美的微笑 A Sweet Smile", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455707351", ncmId:"1455707351", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=甜美的微笑 A Sweet Smile 原神&order=click"},
      {name:"风暴，高塔与圣地 A Storm, A Spire, and A Sanctum (Dvalin's Nest)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455707358", ncmId:"1455707358", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=风暴，高塔与圣地 A Storm, A  原神&order=click"},
      {name:"终天的闭幕曲 Caelestinum Finale Termini", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455706968", ncmId:"1455706968", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=终天的闭幕曲 Caelestinum F 原神&order=click"},
      {name:"孤独的旅居 Lone Sojourner", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455706952", ncmId:"1455706952", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=孤独的旅居 Lone Sojourner 原神&order=click"},
      {name:"蒙德的一日 A Day in Mondstadt", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455707352", ncmId:"1455707352", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=蒙德的一日 A Day in Monds 原神&order=click"},
      {name:"梦之咏叹 Dream Aria (Genshin Impact Main Theme Var.)", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455707353", ncmId:"1455707353", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=梦之咏叹 Dream Aria (Gen 原神&order=click"},
      {name:"青空 Pure Sky", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455706956", ncmId:"1455706956", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=青空 Pure Sky 原神&order=click"},
      {name:"平原的边际 The Edge of the Prairie", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455706955", ncmId:"1455706955", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=平原的边际 The Edge of th 原神&order=click"},
      {name:"特瓦林与杜林 A Tale of Two Dragons", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455707355", ncmId:"1455707355", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=特瓦林与杜林 A Tale of Two 原神&order=click"},
      {name:"战斗的秘仪 Rite of Battle", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455706971", ncmId:"1455706971", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=战斗的秘仪 Rite of Battle 原神&order=click"},
      {name:"骑士的义举 Knighthood Excellence", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455706959", ncmId:"1455706959", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=骑士的义举 Knighthood Exc 原神&order=click"},
      {name:"快乐的旅程 Happy Journey", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455706961", ncmId:"1455706961", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=快乐的旅程 Happy Journey 原神&order=click"},
      {name:"捕风的异乡人 The Wind Catcher from a Foreign Land", realData:true, source:"netease_api", 
        neteaseUrl:"https://music.163.com/#/song?id=1455707354", ncmId:"1455707354", 
        bilibiliUrl:"https://search.bilibili.com/all?keyword=捕风的异乡人 The Wind Catc 原神&order=click"},
    ]
  },
  // ===== 珍珠之歌6（version · 6.8 六周年）=====
  { id:"shimmering-voyage-6", name:"原神-珍珠之歌6 The Shimmering Voyage Vol. 6", type:"version", region:"other", trackCount:92, releaseDate:"2026-07-22", version:"6.8",
    neteaseAlbumId:"388961122",
    neteaseUrl:"https://music.163.com/#/album?id=388961122",
    desc:"《原神》六周年纪念音乐专辑《珍珠之歌6 The Shimmering Voyage Vol. 6》于2026年7月22日上线，共4张分碟、92首曲目，收录6.x版本旅途中的代表性原声音乐。",
    tracks:[
      {name:"自穹苍而来 From the Great Sky", ncmId:"3411268912"},
      {name:"降入深冥 Descent Into the Underworld", ncmId:"3411268289"},
      {name:"失色的流岚 Tarnished Storm", ncmId:"3411268913"},
      {name:"身光微暗 Dimming Radiance", ncmId:"3411268290"},
      {name:"无秽的欣求 Immaculate Yearning", ncmId:"3411268914"},
      {name:"别离本无期 Unpromised Farewell", ncmId:"3411268915"},
      {name:"岁云夕矣 An Era Wanes", ncmId:"3411268916"},
      {name:"金屋余哀 Peptoke Chrysous Oikos", ncmId:"3411268291"},
      {name:"空梦至诚 Sincere and Empty", ncmId:"3411268917"},
      {name:"永夜的悼挽 Everlasting Dirge", ncmId:"3411268292"},
      {name:"须臾的舒闲 Transient Tranquility", ncmId:"3411268918"},
      {name:"尘落如雨 Dust Cascade", ncmId:"3411268919"},
      {name:"旧年不复 Old Long Since", ncmId:"3411268920"},
      {name:"地上的仰望 We Choose the Moon", ncmId:"3411268921"},
      {name:"四十万里的远行 Lunaric Voyager", ncmId:"3411268293"},
      {name:"八十世界环月旅 Around the Moon in Eighty Worlds", ncmId:"3411268922"},
      {name:"孤棹一声 Many Fallen Dreams", ncmId:"3411268923"},
      {name:"空花浮沤 Ephemeral Foam", ncmId:"3411268294"},
      {name:"寂石的哀忆 Memories of Stone", ncmId:"3411268295"},
      {name:"此去几时归 When to Return", ncmId:"3411268296"},
      {name:"丰饶之海 Sea of Fecundity", ncmId:"3411268924"},
      {name:"斜月如水 Lunar Ripples", ncmId:"3411268297"},
      {name:"笼中遗事 Inside the Cage", ncmId:"3411268298"},
      {name:"月阶杳杳 Stairway to the Moon", ncmId:"3411268299"},
      {name:"沦灭的悬诗 Hanging in Quiet Desperation", ncmId:"3411268300"},
      {name:"无言的忧惧 Same Old Fears", ncmId:"3411268925"},
      {name:"死夜深黯 Darker Than Night", ncmId:"3411268301"},
      {name:"望月者的心愿 Nin-Kiggia‘s Message", ncmId:"3411268302"},
      {name:"晴波跃金 Gold Waves in Sunlight", ncmId:"3411268926"},
      {name:"松籁入港 Pinesong to Harbor", ncmId:"3411268927"},
      {name:"蔚然梦萦 Bloudila blankytnymi pasky", ncmId:"3411268928"},
      {name:"幽独的喧嚣 Too Loud a Solitude", ncmId:"3411268304"},
      {name:"铃风的柔歌 A Little Song of Spring", ncmId:"3411268929"},
      {name:"春序将临 Gekommen ist der Maie", ncmId:"3411268305"},
      {name:"夜咏归途 Der Nachhauseweg", ncmId:"3411268306"},
      {name:"乡谣渐阑 Fairy Tales From Our Village", ncmId:"3411268307"},
      {name:"致幸福的愿景 The Will to Happiness", ncmId:"3411268308"},
      {name:"堕天,或早至的忧愁 Disorder and Early Sorrow", ncmId:"3411268309"},
      {name:"失佚的遥途 To the Garden of Remembrance", ncmId:"3411268310"},
      {name:"岁时何处 Tempus Carpite", ncmId:"3411268311"},
      {name:"生年不满百 Vive Hodie", ncmId:"3411268312"},
      {name:"七狱空待 Seven Tabaqat of Asmoday", ncmId:"3411268930"},
      {name:"晚来云似墨 Inkfall Clouds", ncmId:"3411268931"},
      {name:"一画开天 Brush of Creation", ncmId:"3411268313"},
      {name:"缣缃万轴 Omniscient Scripture", ncmId:"3411268314"},
      {name:"骑士王的誓言 Merciles Beaute d'Aerinny", ncmId:"3411268932"},
      {name:"无想天变 Wonderful Parinama", ncmId:"3411268315"},
      {name:"法性随妄 Erroneous Dharmata", ncmId:"3411268933"},
      {name:"寄予风的信笺 Raumhilda‘s Rhyme", ncmId:"3411268316"},
      {name:"风息的离别诗 Zeitlind’s Poem", ncmId:"3411268934"},
      {name:"是耶非耶 To Be or to Seem", ncmId:"3411282685"},
      {name:"未决的隐谜 Undetermined Myth", ncmId:"3411282686"},
      {name:"防意如城 Inner Citadel", ncmId:"3411282687"},
      {name:"万金难挽 What Gold Cannot Touch", ncmId:"3411282688"},
      {name:"泪尽夜终 La mare de larmes", ncmId:"3411283496"},
      {name:"淑女最后的答案 La derniere question, et sa reponse", ncmId:"3411282689"},
      {name:"千星远烁时 Twinkling Miliastra", ncmId:"3411282690"},
      {name:"灵光照梦 Inspiring Somnium", ncmId:"3411283497"},
      {name:"形貌的随想 Cosmetic Whimsy", ncmId:"3411282691"},
      {name:"颂愿的轻唱 Aria of Odes", ncmId:"3411283498"},
      {name:"狂欢的幽响 Echo of Revelry", ncmId:"3411282692"},
      {name:"烛影夜游 Candlelit Nightwalk", ncmId:"3411283499"},
      {name:"静谧雪庭 Tranquil Snow Courtyard", ncmId:"3411282693"},
      {name:"云端卫城 Skyward Citadel", ncmId:"3411283500"},
      {name:"鳞锋的破鸣 Scaleblade‘s Shattering Pitch", ncmId:"3411283501"},
      {name:"烽燧阵线 Beacon Front", ncmId:"3411283502"},
      {name:"花舞蝶宫 Where the Butterflies Prance", ncmId:"3411282694"},
      {name:"遗世海屿 Secluded Isle", ncmId:"3411282695"},
      {name:"听凭风引 Let the Wind Lead", ncmId:"3411282696"},
      {name:"霜结的进军 Frost King’s March", ncmId:"3411282697"},
      {name:"云映远天斜照明 As the East Wind Rises", ncmId:"3411282698"},
      {name:"妙慧无染 Unstained Jnanakanda", ncmId:"3411283503"},
      {name:"六解一亡 Discernment of Mumukshutva", ncmId:"3411283504"},
      {name:"我法俱有自性颂 Manobuddhyahankara Atmashatkam", ncmId:"3411283505"},
      {name:"火界三昧 Fire Realm Contemplation", ncmId:"3411283506"},
      {name:"众罪如霜露 Myriad Sins", ncmId:"3411283507"},
      {name:"星之所诞 Star‘s Birth", ncmId:"3411282699"},
      {name:"遐方不待 Beyond the Cradle", ncmId:"3411282700"},
      {name:"镜子的另一侧 De l’autre cote du miroir", ncmId:"3411282701"},
      {name:"水仙十字终曲 A Narcissus Postlude", ncmId:"3411283508"},
      {name:"假如她梦到你 If She‘s Dreaming About You", ncmId:"3411283509"},
      {name:"夜客的致礼 Svetilinicnaya Nosti", ncmId:"3411283510"},
      {name:"待至冬临 Till the Night Comes", ncmId:"3411282702"},
      {name:"群魔的行进 A Besy Campaign", ncmId:"3411283511"},
      {name:"冬日的安魂歌 Rekviem of Snezhnaya", ncmId:"3411282703"},
      {name:"铁铸的洪流(变奏) The Iron-Cast Torrent (Variation)", ncmId:"3411282704"},
      {name:"冰封交响曲(变奏) Symphony of Boreal Wind (Variation)", ncmId:"3411282705"},
      {name:"西风之歌(合奏) Das Favoniuslied (Ensemble)", ncmId:"3411282706"},
      {name:"天光的外典 Pseudepigrapha of Zohar", ncmId:"3411282707"},
      {name:"八苦相显 Beyond the Sphere of Duhkha", ncmId:"3411282708"},
      {name:"十界一念无二论 Advaita of the Perpetual World", ncmId:"3411283512"},
      {name:"寂夜月如锋 Selenic Ascension", ncmId:"3411283513"}
    ],
    notice:"曲目目录已通过网易云官方专辑接口核实（共92首），逐曲热力指标尚未采集，故热度列诚实留空（—），不估算。点击下方网易云/B站按钮可查看官方专辑页。" },
  // ===== 悯宥慈怜之垠（ep · 至冬 OST）=====
  { id:"102291928", name:"原神-悯宥慈怜之垠 Where Mercy Endures", type:"ep", region:"snezhnaya", trackCount:102, releaseDate:"2026-09-14", version:"7.0",
    neteaseAlbumId:"398969728",
    neteaseUrl:"https://music.163.com/#/album?id=398969728",
    desc:"《原神》至冬篇OST《悯宥慈怜之垠 Where Mercy Endures》于2026年9月14日上线，共4张分碟、102首曲目，由HOYO-MiX音乐团队为至冬地区创作。",
    tracks:[
      {name:"至冬 Snezhnaya", ncmId:"3437729502"},
      {name:"银昼寒光 A Day Filled With Frigid Light", ncmId:"3437730045"},
      {name:"夜隐晓至 Night Fades, Dawn Breaks", ncmId:"3437729503"},
      {name:"零露漙然 Heavy Is the Dew", ncmId:"3437729504"},
      {name:"隙光浮影 Light Glimmers as Shadows Shift", ncmId:"3437729505"},
      {name:"黑雪鹄的夜梦 Dream of the Black Snow Swan", ncmId:"3437729506"},
      {name:"无眠之惘 Of Slumber Bereft", ncmId:"3437730046"},
      {name:"琴弦呀，琴弦 O Strings, My Strings", ncmId:"3437729507"},
      {name:"雪中蜂鸣 The Snowy Beehive", ncmId:"3437730047"},
      {name:"自由颂（巴扬版） Ode to Liberty (Bayan Version)", ncmId:"3437730048"},
      {name:"切莫与挚爱分离 Be Not Parted From Your Beloved", ncmId:"3437729508"},
      {name:"命运的谑言 The Irony of Fate", ncmId:"3437730049"},
      {name:"车厢对白 Traincar Dialogues", ncmId:"3437729509"},
      {name:"鹰之谣咏 The Song of the Falcon", ncmId:"3437729510"},
      {name:"戍望者的歌 Manechka's Sentry Song", ncmId:"3437730050"},
      {name:"炉灰与钻石 Ashes and Diamonds", ncmId:"3437730051"},
      {name:"炉边遐思 Hearthside Reflections", ncmId:"3437730052"},
      {name:"我曾经爱过你（管弦乐版） I Loved You (Orchestral Version)", ncmId:"3437730053"},
      {name:"自由颂 Ode to Liberty", ncmId:"3437729511"},
      {name:"水上挽月 To Draw the Moon From Water", ncmId:"3437729512"},
      {name:"我曾经爱过你 I Loved You", ncmId:"3437729513"},
      {name:"面包与盐的盛待 A Feast of Bread and Salt", ncmId:"3437730054"},
      {name:"雪封的暗流 Whither, Troika", ncmId:"3437729514"},
      {name:"荣光懋勋 Glorious Triumph", ncmId:"3437730055"},
      {name:"夏至火升腾 Midsummer's Soaring Flame", ncmId:"3437730056"},
      {name:"苍镝呈光 Argent Arrows Resplendent", ncmId:"3437730057"},
      {name:"炉烟阗衢 Rising Smoke, Crowded Streets", ncmId:"3437730058"},
      {name:"攘来熙往 The Ceaseless Bustle", ncmId:"3437730059"},
      {name:"夜街、灯火与药店 A Night, a Street, a Lamp, a Drugstore", ncmId:"3437729515"},
      {name:"燃烧的蜡炬 A Candle Burning", ncmId:"3437729516"},
      {name:"环游的信使 The Wandering Postman", ncmId:"3437729517"},
      {name:"曙暮相衔 As Dawn and Dusk Merge", ncmId:"3437730060"},
      {name:"坠叶与晚星 Falling Leaves and Even-Stars", ncmId:"3437729518"},
      {name:"夜港灯明时 As Lamps Light the Harbor at Night", ncmId:"3437729519"},
      {name:"叩冰垦壤 Above Frost", ncmId:"3437729520"},
      {name:"故事中的故事 Skazka Skazok", ncmId:"3437730061"},
      {name:"昳影之间 Amidst Dappled Shadows", ncmId:"3437730062"},
      {name:"圆滚滚大冒险 Roly-Poly Adventure", ncmId:"3437730063"},
      {name:"当鹳鸟飞过 When Cranes Fly By", ncmId:"3437729521"},
      {name:"往年钟鸣 Ring Out, Ye Bells of Yore", ncmId:"3437730064"},
      {name:"无泪的哀声 Penthimos Kodonokrousia", ncmId:"3437729522"},
      {name:"没有英雄的叙事诗 Poem Without a Hero", ncmId:"3437729523"},
      {name:"凝冰的高庭 High Court of Enduring Ice", ncmId:"3437730065"},
      {name:"在荒凉的北国 In the Wild North", ncmId:"3437730066"},
      {name:"荒山皑皑 On Snow-Clad Heights", ncmId:"3437730067"},
      {name:"睡乡长梦 In Dreamland to Slumber", ncmId:"3437729524"},
      {name:"凡雪终融 Pathos of Pavlina's Pathetique", ncmId:"3437729525"},
      {name:"冰如垂棘 Ice Like Thorns", ncmId:"3437729526"},
      {name:"如霭似檬 Like Mists, Like Rain", ncmId:"3437730068"},
      {name:"渴家的小枝桠 The Little Branch Yearns for Home", ncmId:"3437730069"},
      {name:"荒谷之日 Day on the Bald Mountain", ncmId:"3437729527"},
      {name:"肉身的麦粒 The Grain of the Flesh", ncmId:"3437729528"},
      {name:"思想的苦酒 The Bitter Wine of Thought", ncmId:"3437730070"},
      {name:"叹往月光 Sigh for Sigh", ncmId:"3437729529"},
      {name:"爱得其所 Love's Labour's Won", ncmId:"3437730071"},
      {name:"小小霜精大家庭 The Little Jack Frost Clan", ncmId:"3437729530"},
      {name:"回环的水波 The Swirling Wave", ncmId:"3437729531"},
      {name:"固执的冰风 Unyielding Icy Wind", ncmId:"3437730072"},
      {name:"疾行锐进 Swift Advance", ncmId:"3437730073"},
      {name:"砥志研想 To Hone Mind and Thought", ncmId:"3437730074"},
      {name:"拂向柔风 A Gentle Wind Blows Softly", ncmId:"3437729483"},
      {name:"雪色的再会 Snowy Reunion", ncmId:"3437729484"},
      {name:"织于雾中的吟咏 Whispers Woven in Mist", ncmId:"3437730032"},
      {name:"脊骨之笛 Spine Flute", ncmId:"3437730033"},
      {name:"致松针 Ode to the Pine Needle", ncmId:"3437730034"},
      {name:"落雪无声 Snow Falls Soundlessly", ncmId:"3437730035"},
      {name:"白日已在暗中 The Sinking Day", ncmId:"3437729485"},
      {name:"烧灯续昼 As if Drenched in Moonlight", ncmId:"3437730036"},
      {name:"极光的约定 Unfulfilled Aurora", ncmId:"3437729486"},
      {name:"雪抚夜霜 Whispers to the Midnight Frost", ncmId:"3437730037"},
      {name:"如沐月中 In the Moonlight", ncmId:"3437730038"},
      {name:"坠欢莫拾 Reclaim Not Bygone Joy", ncmId:"3437730039"},
      {name:"星与舫的幽歌 Skein-Song of Stars and Sails", ncmId:"3437729487"},
      {name:"白桦林的夜曲 Nocturne of the Birch Forest", ncmId:"3437729488"},
      {name:"当晚霞染红枝头 When Sunset's Blush Dyes the Branches", ncmId:"3437730040"},
      {name:"空寂的回响 The Empty Echo", ncmId:"3437729489"},
      {name:"犹在镜中 Through a Glass Darkly", ncmId:"3437729490"},
      {name:"应无所往 Abiding Nowhere", ncmId:"3437730041"},
      {name:"月上水影 Where the Moon Kisses the Water", ncmId:"3437730042"},
      {name:"潮汐藻歌 Song of the Tidal Algae", ncmId:"3437729491"},
      {name:"相逐妄出 Forms Arise From Deluded Thoughts", ncmId:"3437729492"},
      {name:"奥黛塔，快陪我去堆个雪人吧 Dear Odette, Come and Build a Snowman With Me", ncmId:"3437729493"},
      {name:"奥黛塔，快陪我去堆个雪人吧（日） Dear Odette, Come and Build a Snowman With Me", ncmId:"3437729494"},
      {name:"奥黛塔，快陪我去堆个雪人吧（英） Dear Odette, Come and Build a Snowman With Me", ncmId:"3437729495"},
      {name:"奥黛塔，快陪我去堆个雪人吧（韩） Dear Odette, Come and Build a Snowman With Me", ncmId:"3437730043"},
      {name:"谬误与缺误 Faults and Fallacies", ncmId:"3437729496"},
      {name:"疑似之间 Caught Betwixt Possibilities", ncmId:"3437729497"},
      {name:"渡往幽世 Acrossing the River of Smorodina", ncmId:"3437729498"},
      {name:"某与某的辩题 The Parties Debate", ncmId:"3437729499"},
      {name:"失魂灵的渡口 The Ferry of Lost Souls", ncmId:"3437729500"},
      {name:"无吟者的诗章 Verse of the Verseless One", ncmId:"3437729501"},
      {name:"苍白的骑行 O Mors", ncmId:"3437730044"},
      {name:"未束的誓言 An Oath Unfettered", ncmId:"3437733163"},
      {name:"念当终亡 Memento Mori", ncmId:"3437730695"},
      {name:"无恒无生 Mors Omnia Vincit", ncmId:"3437730696"},
      {name:"既知身是梦 Behold, Life Is a Passing Dream", ncmId:"3437733164"},
      {name:"归向雪都 The Tale of Anastasya's Campaign", ncmId:"3437730697"},
      {name:"冰湖的凯旋礼 Triumph on the Ice", ncmId:"3437733165"},
      {name:"掣风揽熠 Wind Rider, Light Grasper", ncmId:"3437733166"},
      {name:"驭光裁影 Wielding Light to Sever Shadows", ncmId:"3437730698"},
      {name:"不死不灭之赐 The Boon of Immortality", ncmId:"3437733167"},
      {name:"落幕的赠礼 Gift at Curtain Call", ncmId:"3437733168"}
    ],
    notice:"曲目目录已通过网易云官方专辑接口核实（共102首），逐曲热力指标尚未采集，故热度列诚实留空（—），不估算。点击下方网易云/B站按钮可查看官方专辑页。" },
  // ===== 愿逐月华照君明（ep · 7.1 逐月节）=====
  { id:"105292823", name:"原神-愿逐月华照君明 A Lyght of the Mone for Thee", type:"ep", region:"liyue", trackCount:3, releaseDate:"2026-10-21", version:"7.1",
    neteaseAlbumId:"406082715",
    neteaseUrl:"https://music.163.com/#/album?id=406082715",
    desc:"7.1版本逐月节主题EP《愿逐月华照君明 A Lyght of the Mone for Thee》于2026年10月21日上线，共3首曲目。",
    tracks:[
      {name:"翦玉令·燕辞归 Tune: \"Sheared Jade\" - Return of the Swallow", ncmId:"3453918279"},
      {name:"月宫试云衣 The Lunar Palace Draped in Clouds", ncmId:"3453918280"},
      {name:"翦玉令 Tune: \"Sheared Jade\"", ncmId:"3453918921"}
    ],
    notice:"曲目目录已通过网易云官方专辑接口核实（共3首），逐曲热力指标尚未采集，故热度列诚实留空（—），不估算。点击下方网易云/B站按钮可查看官方专辑页。" },
];

/* 自动给每张专辑、每首曲目追加B站搜索直达链接 */
(function addPlatformLinks() {
  ALBUMS.forEach(function (a) {
    if (!a.bilibiliUrl) a.bilibiliUrl = 'https://search.bilibili.com/all?keyword=' + encodeURIComponent('原神 ' + a.name + ' OST') + '&order=click';
    a.tracks.forEach(function (t) {
      if (!t.neteaseUrl) t.neteaseUrl = 'https://music.163.com/#/search/m/?s=' + encodeURIComponent(t.name + ' 原神') + '&type=1';
      if (!t.bilibiliUrl) t.bilibiliUrl= 'https://search.bilibili.com/all?keyword=' + encodeURIComponent('原神 ' + t.name) + '&order=click';
      t.verifyHint = '网易云官方专辑直接核实';
    });
  });
})();


/* ======== 补充真实数据（按曲名索引：网易云评论数 + B站相关视频播放量） ========
 * 用于 STORY_TRACKS / REGION_TRACKS 中未纳入专辑曲目库的曲名
 * B站播放量 2026-11-11 逐首严格复核 + 逐条人工裁定：只采信「标题确实包含曲名且内容属音乐」
 * （OST / BGM / 试听 / 演奏 / 曲谱 / 无损 / 印象曲 / 音乐合集）或「官方同名 PV」的视频；
 * 攻略、任务解谜、BUG、开箱、剧集、版本展示、剧情讨论等一律不采信（这些正是旧口径把
 * 无关视频播放量算到曲目头上的原因，例如至冬 / 古兽冰原 / 永凝冻土曾共用 3988 万）。
 * 裁定明细见 tools/_biliplay_extra_log.json（含被剔除记录的原始 bvid 与标题）；
 * 确无音乐视频者 biliPlay = null，前端显示「—」，绝不估算或借用合集总播放。
 * 2026-12-14 校正：早前部分曲名匹配到的是同名二创或完全无关的歌曲（例：「水下华尔兹」命中的是
 *   超级马丽的曲子、「深渊」命中的是另一位歌手的同名歌），评论数看着有值其实张冠李戴。
 *   现改为只采信「官方 OST 专辑内的同名曲目」（以 43 张官方专辑的曲目表为准），
 *   官方没有发行的曲名，ncmId / neteaseCmt 一律置 null，不再拿同名二创的数字顶替；
 *   同日对缺失的 B站播放量逐首补采，仍按标题+音乐内容双条件裁定。
 */
const TRACK_EXTRA = {"天穹的牧歌":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"大梦的曲调":{"ncmId":"1992344596","neteaseCmt":2101,"biliPlay":72932},"月之终曲":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"千灵节序曲":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"北风凯歌":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"神女劈观":{"ncmId":"1910911958","neteaseCmt":43285,"biliPlay":38159080},"空月之歌":{"ncmId":null,"neteaseCmt":null,"biliPlay":10858455},"望月":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"霜月降临":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"无神怜爱的雪国":{"ncmId":"3417762515","neteaseCmt":120,"biliPlay":2462997},"银昼寒光":{"ncmId":"3437730045","neteaseCmt":136,"biliPlay":529},"黑雪鹄的夜梦":{"ncmId":"3437729506","neteaseCmt":131,"biliPlay":1097},"蒙德":{"ncmId":"1455707352","neteaseCmt":2578,"biliPlay":146317},"往冥府的安魂歌":{"ncmId":"3438690348","neteaseCmt":43,"biliPlay":3726332},"风起的思念":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"蒲公英的约定":{"ncmId":null,"neteaseCmt":null,"biliPlay":212451},"琴弦呀琴弦":{"ncmId":null,"neteaseCmt":null,"biliPlay":591696},"龙脊雪山":{"ncmId":null,"neteaseCmt":null,"biliPlay":4205335},"听书人":{"ncmId":null,"neteaseCmt":null,"biliPlay":59143348},"寂远无妄之国":{"ncmId":null,"neteaseCmt":null,"biliPlay":529},"风与牧歌之城":{"ncmId":null,"neteaseCmt":null,"biliPlay":792},"海灯节":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"层岩巨渊":{"ncmId":null,"neteaseCmt":null,"biliPlay":343168},"浮世之华":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"森林书":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"沙海遗曲":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"智慧之树":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"神里流":{"ncmId":null,"neteaseCmt":null,"biliPlay":92},"雷电将军":{"ncmId":null,"neteaseCmt":null,"biliPlay":27551100},"水下华尔兹":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"部族之歌":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"审判庭":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"须弥城":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"梅洛彼得堡":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"执灯人之誓":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"皮拉米达城":{"ncmId":null,"neteaseCmt":null,"biliPlay":349340},"霜月之子":{"ncmId":null,"neteaseCmt":null,"biliPlay":5594},"虚海望":{"ncmId":null,"neteaseCmt":null,"biliPlay":66030},"杜南纳深坑":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"千灵节回响":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"魔女的花园":{"ncmId":null,"neteaseCmt":null,"biliPlay":63085},"冰之女皇":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"至冬":{"ncmId":"3437729502","neteaseCmt":757,"biliPlay":2463006},"愚人众":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"北国银行":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"古兽冰原":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"至冬城":{"ncmId":null,"neteaseCmt":null,"biliPlay":2847},"壁炉之家":{"ncmId":null,"neteaseCmt":null,"biliPlay":1291},"焰羽谷":{"ncmId":null,"neteaseCmt":null,"biliPlay":325138},"霜殛寒峰":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"夜隐晓至":{"ncmId":"3437729503","neteaseCmt":46,"biliPlay":442},"永凝冻土":{"ncmId":null,"neteaseCmt":null,"biliPlay":2108},"零露漙然":{"ncmId":"3437729504","neteaseCmt":90,"biliPlay":2649},"流浪的回响":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"异界来客":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"旅行者":{"ncmId":null,"neteaseCmt":null,"biliPlay":188},"虚渊暗星":{"ncmId":null,"neteaseCmt":null,"biliPlay":null},"深渊":{"ncmId":null,"neteaseCmt":null,"biliPlay":null}};

















/* ======== 真实平台数据（网易云评论数 2026-11-04 复采；红心数 2026-11-07 首采 + 2026-11-11 客户端 UI 全量复采；B站相关视频播放量 2026-11-11 全量严格复核） ========
 * neteaseCmt → 网易云单曲评论总数（真实接口，精确值，1712/1712）
 * neteaseFav → 网易云单曲红心/收藏数（客户端迷你播放条 UI 显示值原文；<1000 精确，999+/1w+/10w+/100w+ 为客户端粗粒度标签，未做估算；1712/1712）
 * biliPlay   → B站搜索中「标题确实包含该曲名（中文全名或英文全名）」的最相关视频播放量（真实接口数值）
 *   2026-11-11 对全量逐首复核：首轮仅取搜索前 5 条最大播放数、未校验标题，会把攻略/全收集等无关视频计入，已全部重采并更正。
 *   每条采信记录（bvid / 视频标题 / 播放量 / 关键词）见 tools/_biliplay_verify_log.json 与 tools/_biliplay_retry_log.json，可逐条打开 B站核实。
 *   null 表示多档关键词下确无标题匹配视频，前端留空显示 —，绝不估算或填充。
 *   2026-12-14：对 199 首 null 逐首重新严格搜索（标题须含曲名且为音乐视频），补齐 198 首；
 *   剩余 1 首确无标题匹配的音乐视频，保持 null。补采明细见 tools/_gap_fill_applied.json。
 */
const TRACK_REAL = {
  "1455706951": {
    "neteaseCmt": 2601,
    "biliPlay": 105640,
    "neteaseFav": "1w+"
  },
  "1455706952": {
    "neteaseCmt": 530,
    "biliPlay": 2630,
    "neteaseFav": "1w+"
  },
  "1455706955": {
    "neteaseCmt": 739,
    "biliPlay": 2761,
    "neteaseFav": "1w+"
  },
  "1455706956": {
    "neteaseCmt": 1292,
    "biliPlay": 9698,
    "neteaseFav": "1w+"
  },
  "1455706958": {
    "neteaseCmt": 16595,
    "biliPlay": 26842,
    "neteaseFav": "10w+"
  },
  "1455706959": {
    "neteaseCmt": 454,
    "biliPlay": 821,
    "neteaseFav": "1w+"
  },
  "1455706961": {
    "neteaseCmt": 861,
    "biliPlay": 175924,
    "neteaseFav": "1w+"
  },
  "1455706968": {
    "neteaseCmt": 4879,
    "biliPlay": 278870,
    "neteaseFav": "10w+"
  },
  "1455706971": {
    "neteaseCmt": 2454,
    "biliPlay": 5623,
    "neteaseFav": "1w+"
  },
  "1455707351": {
    "neteaseCmt": 1254,
    "biliPlay": 5232,
    "neteaseFav": "1w+"
  },
  "1455707352": {
    "neteaseCmt": 2580,
    "biliPlay": 8565,
    "neteaseFav": "10w+"
  },
  "1455707353": {
    "neteaseCmt": 4088,
    "biliPlay": 48470,
    "neteaseFav": "10w+"
  },
  "1455707354": {
    "neteaseCmt": 1585,
    "biliPlay": 6695994,
    "neteaseFav": "1w+"
  },
  "1455707355": {
    "neteaseCmt": 543,
    "biliPlay": 2594,
    "neteaseFav": "1w+"
  },
  "1455707358": {
    "neteaseCmt": 1499,
    "biliPlay": 14941,
    "neteaseFav": "1w+"
  },
  "1481390500": {
    "neteaseCmt": 115,
    "biliPlay": 186,
    "neteaseFav": "999+"
  },
  "1481390501": {
    "neteaseCmt": 124,
    "biliPlay": 53,
    "neteaseFav": "1w+"
  },
  "1481390502": {
    "neteaseCmt": 683,
    "biliPlay": 12222,
    "neteaseFav": "1w+"
  },
  "1481390511": {
    "neteaseCmt": 254,
    "biliPlay": 4,
    "neteaseFav": "1w+"
  },
  "1481390520": {
    "neteaseCmt": 1100,
    "biliPlay": 94410,
    "neteaseFav": "1w+"
  },
  "1481390525": {
    "neteaseCmt": 69,
    "biliPlay": 1090,
    "neteaseFav": "999+"
  },
  "1481390529": {
    "neteaseCmt": 1164,
    "biliPlay": 4042,
    "neteaseFav": "1w+"
  },
  "1481390530": {
    "neteaseCmt": 725,
    "biliPlay": 2122,
    "neteaseFav": "1w+"
  },
  "1481390531": {
    "neteaseCmt": 543,
    "biliPlay": 189,
    "neteaseFav": "1w+"
  },
  "1481390532": {
    "neteaseCmt": 1075,
    "biliPlay": 148,
    "neteaseFav": "1w+"
  },
  "1481390533": {
    "neteaseCmt": 1223,
    "biliPlay": 951,
    "neteaseFav": "1w+"
  },
  "1481390534": {
    "neteaseCmt": 706,
    "biliPlay": 83476,
    "neteaseFav": "1w+"
  },
  "1481390617": {
    "neteaseCmt": 239,
    "biliPlay": 1119,
    "neteaseFav": "1w+"
  },
  "1481390619": {
    "neteaseCmt": 2058,
    "biliPlay": 105617,
    "neteaseFav": "1w+"
  },
  "1481390634": {
    "neteaseCmt": 776,
    "biliPlay": 3227,
    "neteaseFav": "1w+"
  },
  "1481390635": {
    "neteaseCmt": 854,
    "biliPlay": 1033,
    "neteaseFav": "1w+"
  },
  "1481390636": {
    "neteaseCmt": 119,
    "biliPlay": 1570,
    "neteaseFav": "1w+"
  },
  "1481390641": {
    "neteaseCmt": 361,
    "biliPlay": 2019,
    "neteaseFav": "1w+"
  },
  "1481390642": {
    "neteaseCmt": 311,
    "biliPlay": 3468,
    "neteaseFav": "1w+"
  },
  "1481390643": {
    "neteaseCmt": 348,
    "biliPlay": 2281,
    "neteaseFav": "1w+"
  },
  "1481390644": {
    "neteaseCmt": 1538,
    "biliPlay": 7273,
    "neteaseFav": "1w+"
  },
  "1481390646": {
    "neteaseCmt": 375,
    "biliPlay": 1724,
    "neteaseFav": "1w+"
  },
  "1481390656": {
    "neteaseCmt": 397,
    "biliPlay": 1531,
    "neteaseFav": "1w+"
  },
  "1481390658": {
    "neteaseCmt": 202,
    "biliPlay": 1467,
    "neteaseFav": "1w+"
  },
  "1481390659": {
    "neteaseCmt": 497,
    "biliPlay": 1590,
    "neteaseFav": "1w+"
  },
  "1481390660": {
    "neteaseCmt": 496,
    "biliPlay": 108005,
    "neteaseFav": "1w+"
  },
  "1481390661": {
    "neteaseCmt": 522,
    "biliPlay": 2379,
    "neteaseFav": "1w+"
  },
  "1481390662": {
    "neteaseCmt": 2818,
    "biliPlay": 5323,
    "neteaseFav": "1w+"
  },
  "1481390663": {
    "neteaseCmt": 1148,
    "biliPlay": 7787,
    "neteaseFav": "1w+"
  },
  "1481390929": {
    "neteaseCmt": 1848,
    "biliPlay": 5036,
    "neteaseFav": "1w+"
  },
  "1481390930": {
    "neteaseCmt": 1765,
    "biliPlay": 1333,
    "neteaseFav": "1w+"
  },
  "1481390943": {
    "neteaseCmt": 368,
    "biliPlay": 1362,
    "neteaseFav": "1w+"
  },
  "1481390944": {
    "neteaseCmt": 837,
    "biliPlay": 1017,
    "neteaseFav": "1w+"
  },
  "1481390947": {
    "neteaseCmt": 1131,
    "biliPlay": 2472,
    "neteaseFav": "1w+"
  },
  "1481390950": {
    "neteaseCmt": 1564,
    "biliPlay": 2563,
    "neteaseFav": "1w+"
  },
  "1481392040": {
    "neteaseCmt": 1187,
    "biliPlay": 2083,
    "neteaseFav": "1w+"
  },
  "1481392130": {
    "neteaseCmt": 2897,
    "biliPlay": 6137,
    "neteaseFav": "1w+"
  },
  "1481392244": {
    "neteaseCmt": 272,
    "biliPlay": 1550,
    "neteaseFav": "1w+"
  },
  "1481392245": {
    "neteaseCmt": 2022,
    "biliPlay": 5524,
    "neteaseFav": "1w+"
  },
  "1481392253": {
    "neteaseCmt": 229,
    "biliPlay": 949,
    "neteaseFav": "1w+"
  },
  "1481392254": {
    "neteaseCmt": 180,
    "biliPlay": 1088,
    "neteaseFav": "1w+"
  },
  "1481392255": {
    "neteaseCmt": 644,
    "biliPlay": 247195,
    "neteaseFav": "1w+"
  },
  "1481392257": {
    "neteaseCmt": 829,
    "biliPlay": 3430,
    "neteaseFav": "1w+"
  },
  "1481392259": {
    "neteaseCmt": 484,
    "biliPlay": 2990,
    "neteaseFav": "1w+"
  },
  "1481392260": {
    "neteaseCmt": 3289,
    "biliPlay": 105326,
    "neteaseFav": "1w+"
  },
  "1481392261": {
    "neteaseCmt": 1054,
    "biliPlay": 51829,
    "neteaseFav": "1w+"
  },
  "1481392262": {
    "neteaseCmt": 3267,
    "biliPlay": 2081,
    "neteaseFav": "10w+"
  },
  "1481392263": {
    "neteaseCmt": 1419,
    "biliPlay": 694,
    "neteaseFav": "1w+"
  },
  "1481392264": {
    "neteaseCmt": 352,
    "biliPlay": 2241,
    "neteaseFav": "1w+"
  },
  "1481392436": {
    "neteaseCmt": 165,
    "biliPlay": 1824,
    "neteaseFav": "1w+"
  },
  "1481392438": {
    "neteaseCmt": 366,
    "biliPlay": 2170,
    "neteaseFav": "1w+"
  },
  "1481392439": {
    "neteaseCmt": 953,
    "biliPlay": 3626,
    "neteaseFav": "1w+"
  },
  "1481392464": {
    "neteaseCmt": 346,
    "biliPlay": 2656,
    "neteaseFav": "1w+"
  },
  "1481392465": {
    "neteaseCmt": 1140,
    "biliPlay": 532,
    "neteaseFav": "1w+"
  },
  "1481392466": {
    "neteaseCmt": 109,
    "biliPlay": 1417,
    "neteaseFav": "1w+"
  },
  "1481392468": {
    "neteaseCmt": 666,
    "biliPlay": 4399,
    "neteaseFav": "1w+"
  },
  "1481392469": {
    "neteaseCmt": 1433,
    "biliPlay": 3071,
    "neteaseFav": "1w+"
  },
  "1481392821": {
    "neteaseCmt": 460,
    "biliPlay": 2095,
    "neteaseFav": "1w+"
  },
  "1481392824": {
    "neteaseCmt": 562,
    "biliPlay": 893,
    "neteaseFav": "1w+"
  },
  "1481392859": {
    "neteaseCmt": 622,
    "biliPlay": 798,
    "neteaseFav": "1w+"
  },
  "1481392861": {
    "neteaseCmt": 504,
    "biliPlay": 1290,
    "neteaseFav": "1w+"
  },
  "1481392863": {
    "neteaseCmt": 1479,
    "biliPlay": 2116,
    "neteaseFav": "1w+"
  },
  "1481392864": {
    "neteaseCmt": 5592,
    "biliPlay": 8941,
    "neteaseFav": "10w+"
  },
  "1492275669": {
    "neteaseCmt": 624,
    "biliPlay": 40776,
    "neteaseFav": "1w+"
  },
  "1492275670": {
    "neteaseCmt": 525,
    "biliPlay": 2411,
    "neteaseFav": "1w+"
  },
  "1492275671": {
    "neteaseCmt": 863,
    "biliPlay": 4519,
    "neteaseFav": "1w+"
  },
  "1492275672": {
    "neteaseCmt": 1668,
    "biliPlay": 8524,
    "neteaseFav": "1w+"
  },
  "1492275673": {
    "neteaseCmt": 463,
    "biliPlay": 3408,
    "neteaseFav": "1w+"
  },
  "1492275674": {
    "neteaseCmt": 798,
    "biliPlay": 33231,
    "neteaseFav": "1w+"
  },
  "1492275675": {
    "neteaseCmt": 438,
    "biliPlay": 581,
    "neteaseFav": "1w+"
  },
  "1492275677": {
    "neteaseCmt": 647,
    "biliPlay": 3229,
    "neteaseFav": "1w+"
  },
  "1492275678": {
    "neteaseCmt": 2675,
    "biliPlay": 39521,
    "neteaseFav": "10w+"
  },
  "1492275680": {
    "neteaseCmt": 1113,
    "biliPlay": 1043,
    "neteaseFav": "1w+"
  },
  "1492275681": {
    "neteaseCmt": 2310,
    "biliPlay": 34197,
    "neteaseFav": "1w+"
  },
  "1492275683": {
    "neteaseCmt": 342,
    "biliPlay": 2284,
    "neteaseFav": "1w+"
  },
  "1492275684": {
    "neteaseCmt": 948,
    "biliPlay": 5193,
    "neteaseFav": "1w+"
  },
  "1492275685": {
    "neteaseCmt": 1958,
    "biliPlay": 3335,
    "neteaseFav": "1w+"
  },
  "1492275686": {
    "neteaseCmt": 3646,
    "biliPlay": 3960,
    "neteaseFav": "10w+"
  },
  "1492275687": {
    "neteaseCmt": 1957,
    "biliPlay": 3710,
    "neteaseFav": "1w+"
  },
  "1492275688": {
    "neteaseCmt": 231,
    "biliPlay": 2168,
    "neteaseFav": "1w+"
  },
  "1492275689": {
    "neteaseCmt": 472,
    "biliPlay": 2723,
    "neteaseFav": "1w+"
  },
  "1492275845": {
    "neteaseCmt": 3206,
    "biliPlay": 558,
    "neteaseFav": "10w+"
  },
  "1492275928": {
    "neteaseCmt": 1523,
    "biliPlay": 35399,
    "neteaseFav": "1w+"
  },
  "1492275929": {
    "neteaseCmt": 392,
    "biliPlay": 3196,
    "neteaseFav": "1w+"
  },
  "1492275930": {
    "neteaseCmt": 280,
    "biliPlay": 2801,
    "neteaseFav": "1w+"
  },
  "1492275956": {
    "neteaseCmt": 254,
    "biliPlay": 1827,
    "neteaseFav": "1w+"
  },
  "1492275957": {
    "neteaseCmt": 139,
    "biliPlay": 513,
    "neteaseFav": "1w+"
  },
  "1492275960": {
    "neteaseCmt": 619,
    "biliPlay": 1852,
    "neteaseFav": "1w+"
  },
  "1492275964": {
    "neteaseCmt": 217,
    "biliPlay": 1393,
    "neteaseFav": "1w+"
  },
  "1492275965": {
    "neteaseCmt": 174,
    "biliPlay": 847,
    "neteaseFav": "1w+"
  },
  "1492275966": {
    "neteaseCmt": 1226,
    "biliPlay": 3160,
    "neteaseFav": "1w+"
  },
  "1492275967": {
    "neteaseCmt": 1074,
    "biliPlay": 26437,
    "neteaseFav": "1w+"
  },
  "1492275973": {
    "neteaseCmt": 197,
    "biliPlay": 1524,
    "neteaseFav": "1w+"
  },
  "1492275974": {
    "neteaseCmt": 246,
    "biliPlay": 3176,
    "neteaseFav": "1w+"
  },
  "1492275978": {
    "neteaseCmt": 135,
    "biliPlay": 1331,
    "neteaseFav": "1w+"
  },
  "1492275979": {
    "neteaseCmt": 353,
    "biliPlay": 2580,
    "neteaseFav": "1w+"
  },
  "1492276411": {
    "neteaseCmt": 27009,
    "biliPlay": 43328,
    "neteaseFav": "10w+"
  },
  "1492276412": {
    "neteaseCmt": 1117,
    "biliPlay": 4740,
    "neteaseFav": "1w+"
  },
  "1492276415": {
    "neteaseCmt": 314,
    "biliPlay": 3073,
    "neteaseFav": "1w+"
  },
  "1492276416": {
    "neteaseCmt": 201,
    "biliPlay": 2344,
    "neteaseFav": "1w+"
  },
  "1492276417": {
    "neteaseCmt": 491,
    "biliPlay": 6118,
    "neteaseFav": "1w+"
  },
  "1492276418": {
    "neteaseCmt": 1673,
    "biliPlay": 6910,
    "neteaseFav": "1w+"
  },
  "1492276419": {
    "neteaseCmt": 2849,
    "biliPlay": 91506,
    "neteaseFav": "10w+"
  },
  "1492276420": {
    "neteaseCmt": 3320,
    "biliPlay": 16645,
    "neteaseFav": "10w+"
  },
  "1492276421": {
    "neteaseCmt": 429,
    "biliPlay": 2424,
    "neteaseFav": "1w+"
  },
  "1492276422": {
    "neteaseCmt": 212,
    "biliPlay": 2044,
    "neteaseFav": "1w+"
  },
  "1492276423": {
    "neteaseCmt": 435,
    "biliPlay": 3184,
    "neteaseFav": "1w+"
  },
  "1492276424": {
    "neteaseCmt": 538,
    "biliPlay": 2090,
    "neteaseFav": "1w+"
  },
  "1492276425": {
    "neteaseCmt": 989,
    "biliPlay": 20018,
    "neteaseFav": "1w+"
  },
  "1492276426": {
    "neteaseCmt": 5581,
    "biliPlay": 104546,
    "neteaseFav": "10w+"
  },
  "1492276427": {
    "neteaseCmt": 437,
    "biliPlay": 2502,
    "neteaseFav": "1w+"
  },
  "1492276610": {
    "neteaseCmt": 1739,
    "biliPlay": 1333,
    "neteaseFav": "1w+"
  },
  "1492276611": {
    "neteaseCmt": 271,
    "biliPlay": 2381,
    "neteaseFav": "1w+"
  },
  "1492276629": {
    "neteaseCmt": 189,
    "biliPlay": 1664,
    "neteaseFav": "1w+"
  },
  "1492276634": {
    "neteaseCmt": 107,
    "biliPlay": 492,
    "neteaseFav": "1w+"
  },
  "1492276635": {
    "neteaseCmt": 257,
    "biliPlay": 2346,
    "neteaseFav": "1w+"
  },
  "1492276636": {
    "neteaseCmt": 603,
    "biliPlay": 1529,
    "neteaseFav": "1w+"
  },
  "1492276640": {
    "neteaseCmt": 1348,
    "biliPlay": 639,
    "neteaseFav": "1w+"
  },
  "1492276641": {
    "neteaseCmt": 744,
    "biliPlay": 2900,
    "neteaseFav": "1w+"
  },
  "1492276642": {
    "neteaseCmt": 272,
    "biliPlay": 1826,
    "neteaseFav": "1w+"
  },
  "1492276643": {
    "neteaseCmt": 341,
    "biliPlay": 1888,
    "neteaseFav": "1w+"
  },
  "1492276644": {
    "neteaseCmt": 165,
    "biliPlay": 492,
    "neteaseFav": "1w+"
  },
  "1492276646": {
    "neteaseCmt": 510,
    "biliPlay": 1677,
    "neteaseFav": "1w+"
  },
  "1492276647": {
    "neteaseCmt": 371,
    "biliPlay": 2702,
    "neteaseFav": "1w+"
  },
  "1492276648": {
    "neteaseCmt": 623,
    "biliPlay": 5058,
    "neteaseFav": "1w+"
  },
  "1492276659": {
    "neteaseCmt": 1361,
    "biliPlay": 4854,
    "neteaseFav": "1w+"
  },
  "1492276660": {
    "neteaseCmt": 2743,
    "biliPlay": 6817,
    "neteaseFav": "10w+"
  },
  "1492276661": {
    "neteaseCmt": 461,
    "biliPlay": 1502,
    "neteaseFav": "1w+"
  },
  "1492276672": {
    "neteaseCmt": 2342,
    "biliPlay": 4083,
    "neteaseFav": "1w+"
  },
  "1492281430": {
    "neteaseCmt": 6289,
    "biliPlay": 155915,
    "neteaseFav": "10w+"
  },
  "1492283138": {
    "neteaseCmt": 3376,
    "biliPlay": 2503,
    "neteaseFav": "1w+"
  },
  "1492283139": {
    "neteaseCmt": 12043,
    "biliPlay": 7277,
    "neteaseFav": "10w+"
  },
  "1817406370": {
    "neteaseCmt": 1552,
    "biliPlay": 647,
    "neteaseFav": "1w+"
  },
  "1817406371": {
    "neteaseCmt": 1699,
    "biliPlay": 2349,
    "neteaseFav": "1w+"
  },
  "1817406372": {
    "neteaseCmt": 2772,
    "biliPlay": 3571,
    "neteaseFav": "1w+"
  },
  "1817406373": {
    "neteaseCmt": 1415,
    "biliPlay": 1746,
    "neteaseFav": "1w+"
  },
  "1817406376": {
    "neteaseCmt": 1626,
    "biliPlay": 2345,
    "neteaseFav": "1w+"
  },
  "1817406377": {
    "neteaseCmt": 1151,
    "biliPlay": 7,
    "neteaseFav": "1w+"
  },
  "1817406380": {
    "neteaseCmt": 6632,
    "biliPlay": 475327,
    "neteaseFav": "10w+"
  },
  "1817406381": {
    "neteaseCmt": 1417,
    "biliPlay": 1414,
    "neteaseFav": "1w+"
  },
  "1817406382": {
    "neteaseCmt": 1245,
    "biliPlay": 999,
    "neteaseFav": "1w+"
  },
  "1817406390": {
    "neteaseCmt": 5504,
    "biliPlay": 2419,
    "neteaseFav": "10w+"
  },
  "1817410046": {
    "neteaseCmt": 1580,
    "biliPlay": 1876,
    "neteaseFav": "1w+"
  },
  "1817410050": {
    "neteaseCmt": 6466,
    "biliPlay": 10012,
    "neteaseFav": "10w+"
  },
  "1817410053": {
    "neteaseCmt": 1033,
    "biliPlay": 2761,
    "neteaseFav": "1w+"
  },
  "1817410055": {
    "neteaseCmt": 9812,
    "biliPlay": 10262353,
    "neteaseFav": "10w+"
  },
  "1817410056": {
    "neteaseCmt": 6349,
    "biliPlay": 7620,
    "neteaseFav": "10w+"
  },
  "1817410057": {
    "neteaseCmt": 8273,
    "biliPlay": 206155,
    "neteaseFav": "10w+"
  },
  "1817410059": {
    "neteaseCmt": 41997,
    "biliPlay": 758278,
    "neteaseFav": "100w+"
  },
  "1833805535": {
    "neteaseCmt": 465,
    "biliPlay": 2,
    "neteaseFav": "1w+"
  },
  "1833805536": {
    "neteaseCmt": 4560,
    "biliPlay": 6698,
    "neteaseFav": "1w+"
  },
  "1833805537": {
    "neteaseCmt": 531,
    "biliPlay": 6757,
    "neteaseFav": "1w+"
  },
  "1833805539": {
    "neteaseCmt": 842,
    "biliPlay": 1608,
    "neteaseFav": "1w+"
  },
  "1833805540": {
    "neteaseCmt": 10922,
    "biliPlay": 425945,
    "neteaseFav": "10w+"
  },
  "1833805541": {
    "neteaseCmt": 354,
    "biliPlay": 1010,
    "neteaseFav": "1w+"
  },
  "1833805552": {
    "neteaseCmt": 1479,
    "biliPlay": 6652,
    "neteaseFav": "1w+"
  },
  "1833805557": {
    "neteaseCmt": 700,
    "biliPlay": 1610,
    "neteaseFav": "1w+"
  },
  "1833805559": {
    "neteaseCmt": 674,
    "biliPlay": 2002,
    "neteaseFav": "1w+"
  },
  "1833805560": {
    "neteaseCmt": 382,
    "biliPlay": 1361,
    "neteaseFav": "1w+"
  },
  "1833806429": {
    "neteaseCmt": 521,
    "biliPlay": 2227,
    "neteaseFav": "1w+"
  },
  "1833806430": {
    "neteaseCmt": 454,
    "biliPlay": 1938,
    "neteaseFav": "1w+"
  },
  "1833806431": {
    "neteaseCmt": 280,
    "biliPlay": 1390,
    "neteaseFav": "1w+"
  },
  "1833806433": {
    "neteaseCmt": 391,
    "biliPlay": 8,
    "neteaseFav": "1w+"
  },
  "1833806441": {
    "neteaseCmt": 389,
    "biliPlay": 2187,
    "neteaseFav": "1w+"
  },
  "1833806442": {
    "neteaseCmt": 2675,
    "biliPlay": 9287,
    "neteaseFav": "10w+"
  },
  "1833806443": {
    "neteaseCmt": 487,
    "biliPlay": 22638,
    "neteaseFav": "1w+"
  },
  "1861402591": {
    "neteaseCmt": 212,
    "biliPlay": 966,
    "neteaseFav": "1w+"
  },
  "1861402593": {
    "neteaseCmt": 530,
    "biliPlay": 1585,
    "neteaseFav": "1w+"
  },
  "1861402595": {
    "neteaseCmt": 858,
    "biliPlay": 25091,
    "neteaseFav": "1w+"
  },
  "1861402597": {
    "neteaseCmt": 673,
    "biliPlay": 1754,
    "neteaseFav": "1w+"
  },
  "1861403389": {
    "neteaseCmt": 357,
    "biliPlay": 1585,
    "neteaseFav": "1w+"
  },
  "1861403390": {
    "neteaseCmt": 456,
    "biliPlay": 1583,
    "neteaseFav": "1w+"
  },
  "1861403392": {
    "neteaseCmt": 257,
    "biliPlay": 1141,
    "neteaseFav": "1w+"
  },
  "1861403393": {
    "neteaseCmt": 767,
    "biliPlay": 1893,
    "neteaseFav": "1w+"
  },
  "1861403394": {
    "neteaseCmt": 531,
    "biliPlay": 1209,
    "neteaseFav": "1w+"
  },
  "1861403396": {
    "neteaseCmt": 1188,
    "biliPlay": 4235,
    "neteaseFav": "1w+"
  },
  "1861403397": {
    "neteaseCmt": 583,
    "biliPlay": 1348,
    "neteaseFav": "1w+"
  },
  "1861403398": {
    "neteaseCmt": 564,
    "biliPlay": 3007,
    "neteaseFav": "1w+"
  },
  "1861403399": {
    "neteaseCmt": 835,
    "biliPlay": 2830,
    "neteaseFav": "1w+"
  },
  "1861403400": {
    "neteaseCmt": 830,
    "biliPlay": 278,
    "neteaseFav": "1w+"
  },
  "1861403401": {
    "neteaseCmt": 3081,
    "biliPlay": 3028,
    "neteaseFav": "1w+"
  },
  "1861576535": {
    "neteaseCmt": 119,
    "biliPlay": 2822,
    "neteaseFav": "999+"
  },
  "1861576536": {
    "neteaseCmt": 286,
    "biliPlay": 424,
    "neteaseFav": "999+"
  },
  "1861576553": {
    "neteaseCmt": 261,
    "biliPlay": 508,
    "neteaseFav": "999+"
  },
  "1861576554": {
    "neteaseCmt": 431,
    "biliPlay": 494,
    "neteaseFav": "1w+"
  },
  "1861576556": {
    "neteaseCmt": 453,
    "biliPlay": 411,
    "neteaseFav": "1w+"
  },
  "1861576557": {
    "neteaseCmt": 1697,
    "biliPlay": 24058,
    "neteaseFav": "1w+"
  },
  "1861576558": {
    "neteaseCmt": 670,
    "biliPlay": 1048,
    "neteaseFav": "1w+"
  },
  "1861576559": {
    "neteaseCmt": 770,
    "biliPlay": 2145,
    "neteaseFav": "1w+"
  },
  "1861576562": {
    "neteaseCmt": 222,
    "biliPlay": 1842,
    "neteaseFav": "1w+"
  },
  "1861577539": {
    "neteaseCmt": 278,
    "biliPlay": 717,
    "neteaseFav": "999+"
  },
  "1861577540": {
    "neteaseCmt": 137,
    "biliPlay": 469,
    "neteaseFav": "999+"
  },
  "1861577560": {
    "neteaseCmt": 172,
    "biliPlay": 382,
    "neteaseFav": "999+"
  },
  "1861577578": {
    "neteaseCmt": 347,
    "biliPlay": 645,
    "neteaseFav": "999+"
  },
  "1861577580": {
    "neteaseCmt": 545,
    "biliPlay": 12378,
    "neteaseFav": "1w+"
  },
  "1861577581": {
    "neteaseCmt": 361,
    "biliPlay": 1274,
    "neteaseFav": "1w+"
  },
  "1861577582": {
    "neteaseCmt": 237,
    "biliPlay": 565,
    "neteaseFav": "1w+"
  },
  "1861577583": {
    "neteaseCmt": 1183,
    "biliPlay": 157607,
    "neteaseFav": "1w+"
  },
  "1861577584": {
    "neteaseCmt": 553,
    "biliPlay": 355,
    "neteaseFav": "1w+"
  },
  "1861577585": {
    "neteaseCmt": 3603,
    "biliPlay": 58225,
    "neteaseFav": "1w+"
  },
  "1861577586": {
    "neteaseCmt": 395,
    "biliPlay": 682,
    "neteaseFav": "999+"
  },
  "1861577587": {
    "neteaseCmt": 169,
    "biliPlay": 444,
    "neteaseFav": "999+"
  },
  "1861577589": {
    "neteaseCmt": 1562,
    "biliPlay": 709,
    "neteaseFav": "1w+"
  },
  "1861577590": {
    "neteaseCmt": 1245,
    "biliPlay": 2978,
    "neteaseFav": "1w+"
  },
  "1861578697": {
    "neteaseCmt": 4211,
    "biliPlay": 7820,
    "neteaseFav": "1w+"
  },
  "1861578699": {
    "neteaseCmt": 3386,
    "biliPlay": 706,
    "neteaseFav": "1w+"
  },
  "1861578700": {
    "neteaseCmt": 2017,
    "biliPlay": 5567,
    "neteaseFav": "1w+"
  },
  "1861578701": {
    "neteaseCmt": 2901,
    "biliPlay": 5876,
    "neteaseFav": "1w+"
  },
  "1861578703": {
    "neteaseCmt": 15012,
    "biliPlay": 4861,
    "neteaseFav": "10w+"
  },
  "1861578765": {
    "neteaseCmt": 248,
    "biliPlay": 435,
    "neteaseFav": "999+"
  },
  "1861578803": {
    "neteaseCmt": 85,
    "biliPlay": 316,
    "neteaseFav": "999+"
  },
  "1861578804": {
    "neteaseCmt": 623,
    "biliPlay": 769,
    "neteaseFav": "1w+"
  },
  "1861578815": {
    "neteaseCmt": 258,
    "biliPlay": 549,
    "neteaseFav": "1w+"
  },
  "1861578817": {
    "neteaseCmt": 283,
    "biliPlay": 481,
    "neteaseFav": "1w+"
  },
  "1861578818": {
    "neteaseCmt": 999,
    "biliPlay": 568,
    "neteaseFav": "1w+"
  },
  "1861578821": {
    "neteaseCmt": 417,
    "biliPlay": 711,
    "neteaseFav": "1w+"
  },
  "1861578838": {
    "neteaseCmt": 2027,
    "biliPlay": 24971,
    "neteaseFav": "1w+"
  },
  "1861579691": {
    "neteaseCmt": 2815,
    "biliPlay": 4799,
    "neteaseFav": "1w+"
  },
  "1861579780": {
    "neteaseCmt": 245,
    "biliPlay": 560,
    "neteaseFav": "999+"
  },
  "1861579781": {
    "neteaseCmt": 618,
    "biliPlay": 1669486,
    "neteaseFav": "1w+"
  },
  "1861579782": {
    "neteaseCmt": 1312,
    "biliPlay": 1342,
    "neteaseFav": "1w+"
  },
  "1861579784": {
    "neteaseCmt": 182,
    "biliPlay": 596,
    "neteaseFav": "1w+"
  },
  "1861579803": {
    "neteaseCmt": 93,
    "biliPlay": 3,
    "neteaseFav": "999+"
  },
  "1861579804": {
    "neteaseCmt": 188,
    "biliPlay": 448,
    "neteaseFav": "999+"
  },
  "1861579806": {
    "neteaseCmt": 403,
    "biliPlay": 731,
    "neteaseFav": "1w+"
  },
  "1861579817": {
    "neteaseCmt": 156,
    "biliPlay": 471,
    "neteaseFav": "999+"
  },
  "1861579818": {
    "neteaseCmt": 661,
    "biliPlay": 1618,
    "neteaseFav": "1w+"
  },
  "1861579819": {
    "neteaseCmt": 673,
    "biliPlay": 9250,
    "neteaseFav": "1w+"
  },
  "1861579820": {
    "neteaseCmt": 414,
    "biliPlay": 827,
    "neteaseFav": "1w+"
  },
  "1861579821": {
    "neteaseCmt": 805,
    "biliPlay": 2976,
    "neteaseFav": "1w+"
  },
  "1861579822": {
    "neteaseCmt": 1249,
    "biliPlay": 8012,
    "neteaseFav": "1w+"
  },
  "1861579823": {
    "neteaseCmt": 2165,
    "biliPlay": 6363908,
    "neteaseFav": "1w+"
  },
  "1861579833": {
    "neteaseCmt": 516,
    "biliPlay": 962,
    "neteaseFav": "1w+"
  },
  "1861579836": {
    "neteaseCmt": 4417,
    "biliPlay": 4205332,
    "neteaseFav": "10w+"
  },
  "1879098353": {
    "neteaseCmt": 1242,
    "biliPlay": 6760,
    "neteaseFav": "1w+"
  },
  "1879098355": {
    "neteaseCmt": 199,
    "biliPlay": 5875,
    "neteaseFav": "1w+"
  },
  "1879098358": {
    "neteaseCmt": 646,
    "biliPlay": 3632,
    "neteaseFav": "1w+"
  },
  "1879098359": {
    "neteaseCmt": 178,
    "biliPlay": 1493,
    "neteaseFav": "1w+"
  },
  "1879098360": {
    "neteaseCmt": 280,
    "biliPlay": 2452,
    "neteaseFav": "1w+"
  },
  "1879098361": {
    "neteaseCmt": 283,
    "biliPlay": 2319,
    "neteaseFav": "1w+"
  },
  "1879098363": {
    "neteaseCmt": 944,
    "biliPlay": 4854,
    "neteaseFav": "1w+"
  },
  "1879098364": {
    "neteaseCmt": 671,
    "biliPlay": 4256,
    "neteaseFav": "1w+"
  },
  "1879098365": {
    "neteaseCmt": 337,
    "biliPlay": 2281,
    "neteaseFav": "1w+"
  },
  "1879098366": {
    "neteaseCmt": 1250,
    "biliPlay": 10279,
    "neteaseFav": "1w+"
  },
  "1879098367": {
    "neteaseCmt": 383,
    "biliPlay": 1803,
    "neteaseFav": "1w+"
  },
  "1879098369": {
    "neteaseCmt": 3906,
    "biliPlay": 36836,
    "neteaseFav": "10w+"
  },
  "1879098370": {
    "neteaseCmt": 1754,
    "biliPlay": 5184,
    "neteaseFav": "1w+"
  },
  "1879098371": {
    "neteaseCmt": 1831,
    "biliPlay": 521,
    "neteaseFav": "1w+"
  },
  "1879098372": {
    "neteaseCmt": 144,
    "biliPlay": 702,
    "neteaseFav": "1w+"
  },
  "1879098373": {
    "neteaseCmt": 3058,
    "biliPlay": 39204,
    "neteaseFav": "10w+"
  },
  "1879098374": {
    "neteaseCmt": 299,
    "biliPlay": 1911,
    "neteaseFav": "1w+"
  },
  "1879098378": {
    "neteaseCmt": 7843,
    "biliPlay": 20242,
    "neteaseFav": "10w+"
  },
  "1879098409": {
    "neteaseCmt": 139,
    "biliPlay": 1014,
    "neteaseFav": "999+"
  },
  "1879098411": {
    "neteaseCmt": 186,
    "biliPlay": 507,
    "neteaseFav": "999+"
  },
  "1879098412": {
    "neteaseCmt": 160,
    "biliPlay": 815,
    "neteaseFav": "999+"
  },
  "1879098413": {
    "neteaseCmt": 90,
    "biliPlay": 641,
    "neteaseFav": "999+"
  },
  "1879098414": {
    "neteaseCmt": 621,
    "biliPlay": 2069,
    "neteaseFav": "1w+"
  },
  "1879098415": {
    "neteaseCmt": 116,
    "biliPlay": 842,
    "neteaseFav": "999+"
  },
  "1879098416": {
    "neteaseCmt": 322,
    "biliPlay": 6876,
    "neteaseFav": "1w+"
  },
  "1879098417": {
    "neteaseCmt": 165,
    "biliPlay": 756,
    "neteaseFav": "999+"
  },
  "1879098418": {
    "neteaseCmt": 228,
    "biliPlay": 872,
    "neteaseFav": "999+"
  },
  "1879098419": {
    "neteaseCmt": 163,
    "biliPlay": 744,
    "neteaseFav": "1w+"
  },
  "1879098420": {
    "neteaseCmt": 398,
    "biliPlay": 1949,
    "neteaseFav": "1w+"
  },
  "1879098421": {
    "neteaseCmt": 85,
    "biliPlay": 560,
    "neteaseFav": "999+"
  },
  "1879098423": {
    "neteaseCmt": 249,
    "biliPlay": 2488,
    "neteaseFav": "1w+"
  },
  "1879098425": {
    "neteaseCmt": 138,
    "biliPlay": 877,
    "neteaseFav": "1w+"
  },
  "1879098466": {
    "neteaseCmt": 3238,
    "biliPlay": 13492,
    "neteaseFav": "1w+"
  },
  "1879108667": {
    "neteaseCmt": 2058,
    "biliPlay": 28754,
    "neteaseFav": "1w+"
  },
  "1879108669": {
    "neteaseCmt": 261,
    "biliPlay": 3953,
    "neteaseFav": "1w+"
  },
  "1879108670": {
    "neteaseCmt": 285,
    "biliPlay": 2521,
    "neteaseFav": "1w+"
  },
  "1879108672": {
    "neteaseCmt": 664,
    "biliPlay": 4045,
    "neteaseFav": "1w+"
  },
  "1879108673": {
    "neteaseCmt": 324,
    "biliPlay": 4438,
    "neteaseFav": "1w+"
  },
  "1879108674": {
    "neteaseCmt": 251,
    "biliPlay": 2103,
    "neteaseFav": "1w+"
  },
  "1879108675": {
    "neteaseCmt": 4828,
    "biliPlay": 520,
    "neteaseFav": "10w+"
  },
  "1879108676": {
    "neteaseCmt": 265,
    "biliPlay": 1850,
    "neteaseFav": "1w+"
  },
  "1879108677": {
    "neteaseCmt": 1219,
    "biliPlay": 9722,
    "neteaseFav": "1w+"
  },
  "1879108678": {
    "neteaseCmt": 453,
    "biliPlay": 2348,
    "neteaseFav": "1w+"
  },
  "1879108679": {
    "neteaseCmt": 2046,
    "biliPlay": 16863,
    "neteaseFav": "1w+"
  },
  "1879108710": {
    "neteaseCmt": 91,
    "biliPlay": 906,
    "neteaseFav": "999+"
  },
  "1879108711": {
    "neteaseCmt": 68,
    "biliPlay": 626,
    "neteaseFav": "999+"
  },
  "1879108712": {
    "neteaseCmt": 148,
    "biliPlay": 663,
    "neteaseFav": "999+"
  },
  "1879108714": {
    "neteaseCmt": 378,
    "biliPlay": 1769,
    "neteaseFav": "1w+"
  },
  "1879108715": {
    "neteaseCmt": 161,
    "biliPlay": 1060,
    "neteaseFav": "1w+"
  },
  "1879108716": {
    "neteaseCmt": 714,
    "biliPlay": 1640,
    "neteaseFav": "1w+"
  },
  "1879108717": {
    "neteaseCmt": 137,
    "biliPlay": 1021,
    "neteaseFav": "1w+"
  },
  "1879108718": {
    "neteaseCmt": 163,
    "biliPlay": 843,
    "neteaseFav": "1w+"
  },
  "1879108719": {
    "neteaseCmt": 293,
    "biliPlay": 1736,
    "neteaseFav": "1w+"
  },
  "1879108722": {
    "neteaseCmt": 107,
    "biliPlay": 725,
    "neteaseFav": "999+"
  },
  "1879108723": {
    "neteaseCmt": 132,
    "biliPlay": 627,
    "neteaseFav": "999+"
  },
  "1879108724": {
    "neteaseCmt": 507,
    "biliPlay": 1748,
    "neteaseFav": "1w+"
  },
  "1879108726": {
    "neteaseCmt": 344,
    "biliPlay": 1204,
    "neteaseFav": "1w+"
  },
  "1879108727": {
    "neteaseCmt": 646,
    "biliPlay": 7259,
    "neteaseFav": "1w+"
  },
  "1879108746": {
    "neteaseCmt": 509,
    "biliPlay": 771,
    "neteaseFav": "1w+"
  },
  "1879108765": {
    "neteaseCmt": 8475,
    "biliPlay": 4111248,
    "neteaseFav": "10w+"
  },
  "1879108767": {
    "neteaseCmt": 1489,
    "biliPlay": 4987,
    "neteaseFav": "1w+"
  },
  "1879108774": {
    "neteaseCmt": 3120,
    "biliPlay": 15286,
    "neteaseFav": "1w+"
  },
  "1910911958": {
    "neteaseCmt": 43303,
    "biliPlay": 513,
    "neteaseFav": "100w+"
  },
  "1910966474": {
    "neteaseCmt": 9122,
    "biliPlay": 534063,
    "neteaseFav": "10w+"
  },
  "1913212502": {
    "neteaseCmt": 1022,
    "biliPlay": 513,
    "neteaseFav": "1w+"
  },
  "1913532405": {
    "neteaseCmt": 5241,
    "biliPlay": 2245,
    "neteaseFav": "1w+"
  },
  "1913532406": {
    "neteaseCmt": 1564,
    "biliPlay": 1197,
    "neteaseFav": "1w+"
  },
  "1913532407": {
    "neteaseCmt": 2477,
    "biliPlay": 24392,
    "neteaseFav": "1w+"
  },
  "1913532408": {
    "neteaseCmt": 2221,
    "biliPlay": 1282,
    "neteaseFav": "1w+"
  },
  "1913532409": {
    "neteaseCmt": 1406,
    "biliPlay": 2,
    "neteaseFav": "1w+"
  },
  "1913532410": {
    "neteaseCmt": 4676,
    "biliPlay": 4079,
    "neteaseFav": "10w+"
  },
  "1913532411": {
    "neteaseCmt": 1054,
    "biliPlay": 1111,
    "neteaseFav": "1w+"
  },
  "1913532412": {
    "neteaseCmt": 2268,
    "biliPlay": 1472,
    "neteaseFav": "1w+"
  },
  "1913532413": {
    "neteaseCmt": 4819,
    "biliPlay": 39448,
    "neteaseFav": "10w+"
  },
  "1913532414": {
    "neteaseCmt": 1555,
    "biliPlay": 1362,
    "neteaseFav": "1w+"
  },
  "1913532415": {
    "neteaseCmt": 8047,
    "biliPlay": 9526,
    "neteaseFav": "10w+"
  },
  "1913532416": {
    "neteaseCmt": 904,
    "biliPlay": 896,
    "neteaseFav": "1w+"
  },
  "1913532417": {
    "neteaseCmt": 439,
    "biliPlay": 586,
    "neteaseFav": "1w+"
  },
  "1913532418": {
    "neteaseCmt": 1189,
    "biliPlay": 1062,
    "neteaseFav": "1w+"
  },
  "1913532419": {
    "neteaseCmt": 3616,
    "biliPlay": 2830,
    "neteaseFav": "1w+"
  },
  "1913532420": {
    "neteaseCmt": 1957,
    "biliPlay": 2931,
    "neteaseFav": "1w+"
  },
  "1913532421": {
    "neteaseCmt": 9844,
    "biliPlay": 19331,
    "neteaseFav": "10w+"
  },
  "1913533269": {
    "neteaseCmt": 1265,
    "biliPlay": 914,
    "neteaseFav": "1w+"
  },
  "1913533270": {
    "neteaseCmt": 4466,
    "biliPlay": 41096,
    "neteaseFav": "1w+"
  },
  "1913533271": {
    "neteaseCmt": 1904,
    "biliPlay": 16996,
    "neteaseFav": "1w+"
  },
  "1913533272": {
    "neteaseCmt": 3106,
    "biliPlay": 200604,
    "neteaseFav": "1w+"
  },
  "1937111155": {
    "neteaseCmt": 332,
    "biliPlay": 2322,
    "neteaseFav": "1w+"
  },
  "1937111238": {
    "neteaseCmt": 319,
    "biliPlay": 790,
    "neteaseFav": "999+"
  },
  "1937111257": {
    "neteaseCmt": 1003,
    "biliPlay": 8280,
    "neteaseFav": "1w+"
  },
  "1937111269": {
    "neteaseCmt": 550,
    "biliPlay": 4985,
    "neteaseFav": "1w+"
  },
  "1937111279": {
    "neteaseCmt": 273,
    "biliPlay": 2095,
    "neteaseFav": "999+"
  },
  "1937111280": {
    "neteaseCmt": 373,
    "biliPlay": 2053,
    "neteaseFav": "1w+"
  },
  "1937111282": {
    "neteaseCmt": 1157,
    "biliPlay": 28122,
    "neteaseFav": "1w+"
  },
  "1937111283": {
    "neteaseCmt": 207,
    "biliPlay": 1887,
    "neteaseFav": "999+"
  },
  "1937111284": {
    "neteaseCmt": 1905,
    "biliPlay": 10308,
    "neteaseFav": "1w+"
  },
  "1937111289": {
    "neteaseCmt": 208,
    "biliPlay": 1485,
    "neteaseFav": "999+"
  },
  "1937111292": {
    "neteaseCmt": 1321,
    "biliPlay": 17353,
    "neteaseFav": "1w+"
  },
  "1937111391": {
    "neteaseCmt": 261,
    "biliPlay": 1135,
    "neteaseFav": "1w+"
  },
  "1937111392": {
    "neteaseCmt": 334,
    "biliPlay": 1888,
    "neteaseFav": "1w+"
  },
  "1937111395": {
    "neteaseCmt": 107,
    "biliPlay": 11441,
    "neteaseFav": "999+"
  },
  "1937111397": {
    "neteaseCmt": 84,
    "biliPlay": 721,
    "neteaseFav": "999+"
  },
  "1937111399": {
    "neteaseCmt": 58,
    "biliPlay": 794,
    "neteaseFav": "999+"
  },
  "1937111402": {
    "neteaseCmt": 146,
    "biliPlay": 1688,
    "neteaseFav": "1w+"
  },
  "1937111410": {
    "neteaseCmt": 219,
    "biliPlay": 2131,
    "neteaseFav": "1w+"
  },
  "1937111412": {
    "neteaseCmt": 212,
    "biliPlay": 1368,
    "neteaseFav": "1w+"
  },
  "1937111527": {
    "neteaseCmt": 2809,
    "biliPlay": 7243,
    "neteaseFav": "1w+"
  },
  "1937111535": {
    "neteaseCmt": 5623,
    "biliPlay": 102821,
    "neteaseFav": "10w+"
  },
  "1937111536": {
    "neteaseCmt": 6449,
    "biliPlay": 112136,
    "neteaseFav": "10w+"
  },
  "1937114136": {
    "neteaseCmt": 694,
    "biliPlay": 4502,
    "neteaseFav": "1w+"
  },
  "1937114137": {
    "neteaseCmt": 230,
    "biliPlay": 1,
    "neteaseFav": "999+"
  },
  "1937114138": {
    "neteaseCmt": 292,
    "biliPlay": 3692,
    "neteaseFav": "1w+"
  },
  "1937114140": {
    "neteaseCmt": 239,
    "biliPlay": 6,
    "neteaseFav": "999+"
  },
  "1937114141": {
    "neteaseCmt": 375,
    "biliPlay": 1477,
    "neteaseFav": "1w+"
  },
  "1937114186": {
    "neteaseCmt": 215,
    "biliPlay": 1709,
    "neteaseFav": "1w+"
  },
  "1937114188": {
    "neteaseCmt": 969,
    "biliPlay": 5747,
    "neteaseFav": "1w+"
  },
  "1937114205": {
    "neteaseCmt": 217,
    "biliPlay": 867,
    "neteaseFav": "999+"
  },
  "1937114206": {
    "neteaseCmt": 2057,
    "biliPlay": 14454,
    "neteaseFav": "10w+"
  },
  "1937114224": {
    "neteaseCmt": 1045,
    "biliPlay": 43081,
    "neteaseFav": "1w+"
  },
  "1937114227": {
    "neteaseCmt": 417,
    "biliPlay": 3600,
    "neteaseFav": "1w+"
  },
  "1937114228": {
    "neteaseCmt": 160,
    "biliPlay": 1154,
    "neteaseFav": "999+"
  },
  "1937114230": {
    "neteaseCmt": 3580,
    "biliPlay": 10263,
    "neteaseFav": "1w+"
  },
  "1937114231": {
    "neteaseCmt": 132,
    "biliPlay": 924,
    "neteaseFav": "999+"
  },
  "1937114234": {
    "neteaseCmt": 297,
    "biliPlay": 2484,
    "neteaseFav": "1w+"
  },
  "1937114236": {
    "neteaseCmt": 648,
    "biliPlay": 1618,
    "neteaseFav": "1w+"
  },
  "1937114237": {
    "neteaseCmt": 503,
    "biliPlay": 1933,
    "neteaseFav": "1w+"
  },
  "1937114240": {
    "neteaseCmt": 426,
    "biliPlay": 1532,
    "neteaseFav": "999+"
  },
  "1937114248": {
    "neteaseCmt": 822,
    "biliPlay": 7374,
    "neteaseFav": "1w+"
  },
  "1937114348": {
    "neteaseCmt": 104,
    "biliPlay": 733,
    "neteaseFav": "999+"
  },
  "1937114362": {
    "neteaseCmt": 144,
    "biliPlay": 1178,
    "neteaseFav": "999+"
  },
  "1937114363": {
    "neteaseCmt": 156,
    "biliPlay": 6,
    "neteaseFav": "999+"
  },
  "1937114366": {
    "neteaseCmt": 939,
    "biliPlay": 4802,
    "neteaseFav": "1w+"
  },
  "1937114367": {
    "neteaseCmt": 90,
    "biliPlay": 1234,
    "neteaseFav": "999+"
  },
  "1937114368": {
    "neteaseCmt": 143,
    "biliPlay": 1423,
    "neteaseFav": "1w+"
  },
  "1937114370": {
    "neteaseCmt": 104,
    "biliPlay": 789,
    "neteaseFav": "999+"
  },
  "1937114373": {
    "neteaseCmt": 1241,
    "biliPlay": 183699,
    "neteaseFav": "1w+"
  },
  "1937114374": {
    "neteaseCmt": 67,
    "biliPlay": 865,
    "neteaseFav": "999+"
  },
  "1937114375": {
    "neteaseCmt": 609,
    "biliPlay": 71541,
    "neteaseFav": "1w+"
  },
  "1937114376": {
    "neteaseCmt": 479,
    "biliPlay": 4415,
    "neteaseFav": "1w+"
  },
  "1937114383": {
    "neteaseCmt": 157,
    "biliPlay": 1208,
    "neteaseFav": "999+"
  },
  "1937114394": {
    "neteaseCmt": 544,
    "biliPlay": 4010,
    "neteaseFav": "1w+"
  },
  "1937114396": {
    "neteaseCmt": 197,
    "biliPlay": 1578,
    "neteaseFav": "1w+"
  },
  "1937114499": {
    "neteaseCmt": 1653,
    "biliPlay": 10699,
    "neteaseFav": "1w+"
  },
  "1937114513": {
    "neteaseCmt": 2826,
    "biliPlay": 14724,
    "neteaseFav": "1w+"
  },
  "1937114514": {
    "neteaseCmt": 1790,
    "biliPlay": 12480,
    "neteaseFav": "1w+"
  },
  "1937114515": {
    "neteaseCmt": 2481,
    "biliPlay": 41722,
    "neteaseFav": "1w+"
  },
  "1937114528": {
    "neteaseCmt": 1489,
    "biliPlay": 9049,
    "neteaseFav": "1w+"
  },
  "1956541068": {
    "neteaseCmt": 3226,
    "biliPlay": 26312,
    "neteaseFav": "1w+"
  },
  "1956541069": {
    "neteaseCmt": 1123,
    "biliPlay": 2967,
    "neteaseFav": "1w+"
  },
  "1956541070": {
    "neteaseCmt": 531,
    "biliPlay": 2854,
    "neteaseFav": "1w+"
  },
  "1956541071": {
    "neteaseCmt": 178,
    "biliPlay": 1691,
    "neteaseFav": "999+"
  },
  "1956541072": {
    "neteaseCmt": 92,
    "biliPlay": 1082,
    "neteaseFav": "999+"
  },
  "1956541073": {
    "neteaseCmt": 178,
    "biliPlay": 978,
    "neteaseFav": "999+"
  },
  "1956541074": {
    "neteaseCmt": 166,
    "biliPlay": 807,
    "neteaseFav": "999+"
  },
  "1956541075": {
    "neteaseCmt": 536,
    "biliPlay": 2030,
    "neteaseFav": "1w+"
  },
  "1956541076": {
    "neteaseCmt": 190,
    "biliPlay": 716,
    "neteaseFav": "999+"
  },
  "1956541077": {
    "neteaseCmt": 100,
    "biliPlay": 681,
    "neteaseFav": "999+"
  },
  "1956541078": {
    "neteaseCmt": 125,
    "biliPlay": 2,
    "neteaseFav": "999+"
  },
  "1956541079": {
    "neteaseCmt": 111,
    "biliPlay": 532,
    "neteaseFav": "999+"
  },
  "1956541080": {
    "neteaseCmt": 45,
    "biliPlay": 455,
    "neteaseFav": "999+"
  },
  "1956541081": {
    "neteaseCmt": 77,
    "biliPlay": 422,
    "neteaseFav": "999+"
  },
  "1956541082": {
    "neteaseCmt": 115,
    "biliPlay": 411,
    "neteaseFav": "999+"
  },
  "1956541083": {
    "neteaseCmt": 71,
    "biliPlay": 1104,
    "neteaseFav": "999+"
  },
  "1956541084": {
    "neteaseCmt": 140,
    "biliPlay": 608,
    "neteaseFav": "999+"
  },
  "1956543003": {
    "neteaseCmt": 1426,
    "biliPlay": 18176,
    "neteaseFav": "1w+"
  },
  "1956543004": {
    "neteaseCmt": 190,
    "biliPlay": 1055,
    "neteaseFav": "999+"
  },
  "1956543005": {
    "neteaseCmt": 174,
    "biliPlay": 1046,
    "neteaseFav": "999+"
  },
  "1956543006": {
    "neteaseCmt": 104,
    "biliPlay": 795,
    "neteaseFav": "999+"
  },
  "1956543007": {
    "neteaseCmt": 238,
    "biliPlay": 804,
    "neteaseFav": "999+"
  },
  "1956543008": {
    "neteaseCmt": 1928,
    "biliPlay": 8167,
    "neteaseFav": "1w+"
  },
  "1956543009": {
    "neteaseCmt": 557,
    "biliPlay": 1727,
    "neteaseFav": "1w+"
  },
  "1956543010": {
    "neteaseCmt": 64,
    "biliPlay": 570,
    "neteaseFav": "999+"
  },
  "1956543011": {
    "neteaseCmt": 83,
    "biliPlay": 481,
    "neteaseFav": "999+"
  },
  "1956543012": {
    "neteaseCmt": 72,
    "biliPlay": 543,
    "neteaseFav": "999+"
  },
  "1956543013": {
    "neteaseCmt": 60,
    "biliPlay": 430,
    "neteaseFav": "999+"
  },
  "1956543014": {
    "neteaseCmt": 201,
    "biliPlay": 722,
    "neteaseFav": "999+"
  },
  "1956543015": {
    "neteaseCmt": 393,
    "biliPlay": 1181,
    "neteaseFav": "1w+"
  },
  "1956543016": {
    "neteaseCmt": 277,
    "biliPlay": 1408,
    "neteaseFav": "1w+"
  },
  "1956543017": {
    "neteaseCmt": 76,
    "biliPlay": 756,
    "neteaseFav": "999+"
  },
  "1956543018": {
    "neteaseCmt": 124,
    "biliPlay": 893,
    "neteaseFav": "999+"
  },
  "1956543019": {
    "neteaseCmt": 1267,
    "biliPlay": 6278,
    "neteaseFav": "1w+"
  },
  "1956543020": {
    "neteaseCmt": 1656,
    "biliPlay": 310502,
    "neteaseFav": "1w+"
  },
  "1956543021": {
    "neteaseCmt": 598,
    "biliPlay": 4019,
    "neteaseFav": "1w+"
  },
  "1956543022": {
    "neteaseCmt": 582,
    "biliPlay": 2817,
    "neteaseFav": "1w+"
  },
  "1956543023": {
    "neteaseCmt": 210,
    "biliPlay": 1620,
    "neteaseFav": "1w+"
  },
  "1956543024": {
    "neteaseCmt": 235,
    "biliPlay": 1442,
    "neteaseFav": "999+"
  },
  "1956543025": {
    "neteaseCmt": 2350,
    "biliPlay": 25720,
    "neteaseFav": "1w+"
  },
  "1973619532": {
    "neteaseCmt": 292,
    "biliPlay": 1873,
    "neteaseFav": "999+"
  },
  "1973619533": {
    "neteaseCmt": 151,
    "biliPlay": 1296,
    "neteaseFav": "999+"
  },
  "1973619534": {
    "neteaseCmt": 263,
    "biliPlay": 4698,
    "neteaseFav": "999+"
  },
  "1973619535": {
    "neteaseCmt": 566,
    "biliPlay": 225007,
    "neteaseFav": "1w+"
  },
  "1973619536": {
    "neteaseCmt": 274,
    "biliPlay": 2468,
    "neteaseFav": "1w+"
  },
  "1973619537": {
    "neteaseCmt": 65,
    "biliPlay": 266,
    "neteaseFav": "999+"
  },
  "1973619538": {
    "neteaseCmt": 137,
    "biliPlay": 46710,
    "neteaseFav": "999+"
  },
  "1973619539": {
    "neteaseCmt": 109,
    "biliPlay": 1546,
    "neteaseFav": "999+"
  },
  "1973619540": {
    "neteaseCmt": 87,
    "biliPlay": 661,
    "neteaseFav": "999+"
  },
  "1973619541": {
    "neteaseCmt": 136,
    "biliPlay": 905,
    "neteaseFav": "999+"
  },
  "1973619542": {
    "neteaseCmt": 201,
    "biliPlay": 764,
    "neteaseFav": "999+"
  },
  "1973619543": {
    "neteaseCmt": 447,
    "biliPlay": 13559,
    "neteaseFav": "1w+"
  },
  "1973619544": {
    "neteaseCmt": 356,
    "biliPlay": 2077,
    "neteaseFav": "1w+"
  },
  "1973619545": {
    "neteaseCmt": 234,
    "biliPlay": 79036,
    "neteaseFav": "1w+"
  },
  "1973619546": {
    "neteaseCmt": 235,
    "biliPlay": 3302,
    "neteaseFav": "999+"
  },
  "1973619547": {
    "neteaseCmt": 261,
    "biliPlay": 1206,
    "neteaseFav": "999+"
  },
  "1973619548": {
    "neteaseCmt": 228,
    "biliPlay": 1688,
    "neteaseFav": "1w+"
  },
  "1973619549": {
    "neteaseCmt": 1477,
    "biliPlay": 13890,
    "neteaseFav": "1w+"
  },
  "1973619550": {
    "neteaseCmt": 560,
    "biliPlay": 1744,
    "neteaseFav": "1w+"
  },
  "1973619551": {
    "neteaseCmt": 501,
    "biliPlay": 3080,
    "neteaseFav": "1w+"
  },
  "1973619552": {
    "neteaseCmt": 69,
    "biliPlay": 1580,
    "neteaseFav": "999+"
  },
  "1973619553": {
    "neteaseCmt": 52,
    "biliPlay": 2,
    "neteaseFav": "999+"
  },
  "1973619554": {
    "neteaseCmt": 59,
    "biliPlay": 606144,
    "neteaseFav": "999+"
  },
  "1973619555": {
    "neteaseCmt": 148,
    "biliPlay": 1098,
    "neteaseFav": "999+"
  },
  "1973619556": {
    "neteaseCmt": 162,
    "biliPlay": 596,
    "neteaseFav": "999+"
  },
  "1973619557": {
    "neteaseCmt": 23,
    "biliPlay": 436,
    "neteaseFav": "999+"
  },
  "1973619558": {
    "neteaseCmt": 124,
    "biliPlay": 686,
    "neteaseFav": "999+"
  },
  "1973619559": {
    "neteaseCmt": 141,
    "biliPlay": 587,
    "neteaseFav": "999+"
  },
  "1973619560": {
    "neteaseCmt": 61,
    "biliPlay": 9,
    "neteaseFav": "999+"
  },
  "1973622666": {
    "neteaseCmt": 2235,
    "biliPlay": 11912,
    "neteaseFav": "1w+"
  },
  "1973622667": {
    "neteaseCmt": 179,
    "biliPlay": 4,
    "neteaseFav": "999+"
  },
  "1973622668": {
    "neteaseCmt": 88,
    "biliPlay": 910,
    "neteaseFav": "999+"
  },
  "1973622669": {
    "neteaseCmt": 118,
    "biliPlay": 8,
    "neteaseFav": "999+"
  },
  "1973622670": {
    "neteaseCmt": 170,
    "biliPlay": 1207,
    "neteaseFav": "999+"
  },
  "1973622671": {
    "neteaseCmt": 124,
    "biliPlay": 1113,
    "neteaseFav": "999+"
  },
  "1973622672": {
    "neteaseCmt": 104,
    "biliPlay": 631,
    "neteaseFav": "999+"
  },
  "1973622673": {
    "neteaseCmt": 45,
    "biliPlay": 470238,
    "neteaseFav": "999+"
  },
  "1973622674": {
    "neteaseCmt": 202,
    "biliPlay": 4,
    "neteaseFav": "999+"
  },
  "1973622675": {
    "neteaseCmt": 179,
    "biliPlay": 724,
    "neteaseFav": "999+"
  },
  "1973622676": {
    "neteaseCmt": 98,
    "biliPlay": 1224,
    "neteaseFav": "999+"
  },
  "1973622677": {
    "neteaseCmt": 354,
    "biliPlay": 2691,
    "neteaseFav": "1w+"
  },
  "1973622678": {
    "neteaseCmt": 320,
    "biliPlay": 5879,
    "neteaseFav": "1w+"
  },
  "1973622679": {
    "neteaseCmt": 234,
    "biliPlay": 892,
    "neteaseFav": "999+"
  },
  "1973622680": {
    "neteaseCmt": 680,
    "biliPlay": 2598,
    "neteaseFav": "1w+"
  },
  "1973622681": {
    "neteaseCmt": 70,
    "biliPlay": 801,
    "neteaseFav": "999+"
  },
  "1973622682": {
    "neteaseCmt": 182,
    "biliPlay": 799,
    "neteaseFav": "999+"
  },
  "1973622683": {
    "neteaseCmt": 134,
    "biliPlay": 622,
    "neteaseFav": "999+"
  },
  "1973622684": {
    "neteaseCmt": 68,
    "biliPlay": 166289,
    "neteaseFav": "999+"
  },
  "1973622685": {
    "neteaseCmt": 1241,
    "biliPlay": 207,
    "neteaseFav": "1w+"
  },
  "1973622686": {
    "neteaseCmt": 670,
    "biliPlay": 7543,
    "neteaseFav": "1w+"
  },
  "1973622916": {
    "neteaseCmt": 464,
    "biliPlay": 1501,
    "neteaseFav": "1w+"
  },
  "1973622917": {
    "neteaseCmt": 240,
    "biliPlay": 2157,
    "neteaseFav": "999+"
  },
  "1973626810": {
    "neteaseCmt": 110,
    "biliPlay": 699,
    "neteaseFav": "999+"
  },
  "1973626811": {
    "neteaseCmt": 117,
    "biliPlay": 1687,
    "neteaseFav": "999+"
  },
  "1973626812": {
    "neteaseCmt": 854,
    "biliPlay": 9171,
    "neteaseFav": "1w+"
  },
  "1973626813": {
    "neteaseCmt": 1438,
    "biliPlay": 15162,
    "neteaseFav": "1w+"
  },
  "1973626814": {
    "neteaseCmt": 824,
    "biliPlay": 2313735,
    "neteaseFav": "1w+"
  },
  "1983465847": {
    "neteaseCmt": 338,
    "biliPlay": 3713060,
    "neteaseFav": "1w+"
  },
  "1983465848": {
    "neteaseCmt": 504,
    "biliPlay": 22263,
    "neteaseFav": "10w+"
  },
  "1983465849": {
    "neteaseCmt": 445,
    "biliPlay": 1588,
    "neteaseFav": "1w+"
  },
  "1983465850": {
    "neteaseCmt": 422,
    "biliPlay": 4853656,
    "neteaseFav": "1w+"
  },
  "1983465851": {
    "neteaseCmt": 751,
    "biliPlay": 22514,
    "neteaseFav": "1w+"
  },
  "1983465852": {
    "neteaseCmt": 357,
    "biliPlay": 558,
    "neteaseFav": "1w+"
  },
  "1983465853": {
    "neteaseCmt": 315,
    "biliPlay": 6851395,
    "neteaseFav": "1w+"
  },
  "1983465854": {
    "neteaseCmt": 337,
    "biliPlay": 505,
    "neteaseFav": "1w+"
  },
  "1983466730": {
    "neteaseCmt": 858,
    "biliPlay": 8698415,
    "neteaseFav": "1w+"
  },
  "1983466731": {
    "neteaseCmt": 519,
    "biliPlay": 1759,
    "neteaseFav": "1w+"
  },
  "1983466732": {
    "neteaseCmt": 159,
    "biliPlay": 33271,
    "neteaseFav": "999+"
  },
  "1983466733": {
    "neteaseCmt": 287,
    "biliPlay": 713902,
    "neteaseFav": "999+"
  },
  "1983466734": {
    "neteaseCmt": 1677,
    "biliPlay": 2901,
    "neteaseFav": "1w+"
  },
  "1983466735": {
    "neteaseCmt": 271,
    "biliPlay": 7243711,
    "neteaseFav": "999+"
  },
  "1983466736": {
    "neteaseCmt": 318,
    "biliPlay": 8843,
    "neteaseFav": "1w+"
  },
  "1992139159": {
    "neteaseCmt": 1158,
    "biliPlay": 3229,
    "neteaseFav": "1w+"
  },
  "1992139160": {
    "neteaseCmt": 862,
    "biliPlay": 194,
    "neteaseFav": "1w+"
  },
  "1992139161": {
    "neteaseCmt": 394,
    "biliPlay": 4101,
    "neteaseFav": "1w+"
  },
  "1992139162": {
    "neteaseCmt": 232,
    "biliPlay": 2584,
    "neteaseFav": "1w+"
  },
  "1992139163": {
    "neteaseCmt": 163,
    "biliPlay": 2111,
    "neteaseFav": "1w+"
  },
  "1992139164": {
    "neteaseCmt": 233,
    "biliPlay": 368,
    "neteaseFav": "1w+"
  },
  "1992139165": {
    "neteaseCmt": 468,
    "biliPlay": 20727,
    "neteaseFav": "1w+"
  },
  "1992139166": {
    "neteaseCmt": 413,
    "biliPlay": 3508,
    "neteaseFav": "1w+"
  },
  "1992139167": {
    "neteaseCmt": 4503,
    "biliPlay": 904889,
    "neteaseFav": "10w+"
  },
  "1992139168": {
    "neteaseCmt": 332,
    "biliPlay": 2864,
    "neteaseFav": "1w+"
  },
  "1992139169": {
    "neteaseCmt": 153,
    "biliPlay": 2351,
    "neteaseFav": "1w+"
  },
  "1992139170": {
    "neteaseCmt": 138,
    "biliPlay": 1538,
    "neteaseFav": "999+"
  },
  "1992139171": {
    "neteaseCmt": 59,
    "biliPlay": 1130,
    "neteaseFav": "999+"
  },
  "1992139172": {
    "neteaseCmt": 83,
    "biliPlay": 1159,
    "neteaseFav": "999+"
  },
  "1992139173": {
    "neteaseCmt": 71,
    "biliPlay": 1027,
    "neteaseFav": "999+"
  },
  "1992139174": {
    "neteaseCmt": 167,
    "biliPlay": 1206,
    "neteaseFav": "999+"
  },
  "1992139175": {
    "neteaseCmt": 108,
    "biliPlay": 1751,
    "neteaseFav": "1w+"
  },
  "1992139176": {
    "neteaseCmt": 368,
    "biliPlay": 1654,
    "neteaseFav": "999+"
  },
  "1992139177": {
    "neteaseCmt": 76,
    "biliPlay": 967,
    "neteaseFav": "999+"
  },
  "1992139178": {
    "neteaseCmt": 100,
    "biliPlay": 917,
    "neteaseFav": "999+"
  },
  "1992139179": {
    "neteaseCmt": 77,
    "biliPlay": 787,
    "neteaseFav": "999+"
  },
  "1992139180": {
    "neteaseCmt": 70,
    "biliPlay": 825,
    "neteaseFav": "999+"
  },
  "1992139181": {
    "neteaseCmt": 64,
    "biliPlay": 684,
    "neteaseFav": "999+"
  },
  "1992139182": {
    "neteaseCmt": 54,
    "biliPlay": 753,
    "neteaseFav": "999+"
  },
  "1992139183": {
    "neteaseCmt": 44,
    "biliPlay": 848,
    "neteaseFav": "999+"
  },
  "1992141905": {
    "neteaseCmt": 4049,
    "biliPlay": 570800,
    "neteaseFav": "10w+"
  },
  "1992141906": {
    "neteaseCmt": 4776,
    "biliPlay": 1570698,
    "neteaseFav": "10w+"
  },
  "1992141907": {
    "neteaseCmt": 195,
    "biliPlay": 2212,
    "neteaseFav": "1w+"
  },
  "1992141908": {
    "neteaseCmt": 116,
    "biliPlay": 1895,
    "neteaseFav": "1w+"
  },
  "1992141909": {
    "neteaseCmt": 88,
    "biliPlay": 1198,
    "neteaseFav": "999+"
  },
  "1992141910": {
    "neteaseCmt": 391,
    "biliPlay": 8044,
    "neteaseFav": "1w+"
  },
  "1992141911": {
    "neteaseCmt": 1120,
    "biliPlay": 6137,
    "neteaseFav": "1w+"
  },
  "1992141912": {
    "neteaseCmt": 330,
    "biliPlay": 3145,
    "neteaseFav": "1w+"
  },
  "1992141913": {
    "neteaseCmt": 156,
    "biliPlay": 1124,
    "neteaseFav": "999+"
  },
  "1992141914": {
    "neteaseCmt": 65,
    "biliPlay": 758,
    "neteaseFav": "999+"
  },
  "1992141915": {
    "neteaseCmt": 110,
    "biliPlay": 1294,
    "neteaseFav": "999+"
  },
  "1992141916": {
    "neteaseCmt": 78,
    "biliPlay": 801,
    "neteaseFav": "999+"
  },
  "1992141917": {
    "neteaseCmt": 172,
    "biliPlay": 2744,
    "neteaseFav": "1w+"
  },
  "1992141918": {
    "neteaseCmt": 459,
    "biliPlay": 5672,
    "neteaseFav": "1w+"
  },
  "1992141919": {
    "neteaseCmt": 139,
    "biliPlay": 1928,
    "neteaseFav": "1w+"
  },
  "1992141920": {
    "neteaseCmt": 371,
    "biliPlay": 5204,
    "neteaseFav": "1w+"
  },
  "1992141921": {
    "neteaseCmt": 144,
    "biliPlay": 1579,
    "neteaseFav": "999+"
  },
  "1992141922": {
    "neteaseCmt": 158,
    "biliPlay": 10,
    "neteaseFav": "999+"
  },
  "1992141923": {
    "neteaseCmt": 69,
    "biliPlay": 924,
    "neteaseFav": "999+"
  },
  "1992141924": {
    "neteaseCmt": 145,
    "biliPlay": 887,
    "neteaseFav": "999+"
  },
  "1992141925": {
    "neteaseCmt": 109,
    "biliPlay": 868,
    "neteaseFav": "999+"
  },
  "1992141926": {
    "neteaseCmt": 86,
    "biliPlay": 807,
    "neteaseFav": "999+"
  },
  "1992141927": {
    "neteaseCmt": 208,
    "biliPlay": 1960,
    "neteaseFav": "1w+"
  },
  "1992141928": {
    "neteaseCmt": 223,
    "biliPlay": 16416,
    "neteaseFav": "1w+"
  },
  "1992141929": {
    "neteaseCmt": 75,
    "biliPlay": 757,
    "neteaseFav": "999+"
  },
  "1992343566": {
    "neteaseCmt": 92,
    "biliPlay": 995,
    "neteaseFav": "999+"
  },
  "1992343567": {
    "neteaseCmt": 479,
    "biliPlay": 5406,
    "neteaseFav": "1w+"
  },
  "1992343568": {
    "neteaseCmt": 233,
    "biliPlay": 1702,
    "neteaseFav": "1w+"
  },
  "1992343569": {
    "neteaseCmt": 101,
    "biliPlay": 7,
    "neteaseFav": "999+"
  },
  "1992343570": {
    "neteaseCmt": 117,
    "biliPlay": 1216,
    "neteaseFav": "999+"
  },
  "1992343571": {
    "neteaseCmt": 668,
    "biliPlay": 3911,
    "neteaseFav": "1w+"
  },
  "1992343572": {
    "neteaseCmt": 260,
    "biliPlay": 3581,
    "neteaseFav": "1w+"
  },
  "1992343573": {
    "neteaseCmt": 182,
    "biliPlay": 2082,
    "neteaseFav": "1w+"
  },
  "1992343574": {
    "neteaseCmt": 235,
    "biliPlay": 3031,
    "neteaseFav": "1w+"
  },
  "1992343575": {
    "neteaseCmt": 553,
    "biliPlay": 68695,
    "neteaseFav": "1w+"
  },
  "1992343576": {
    "neteaseCmt": 293,
    "biliPlay": 3346,
    "neteaseFav": "1w+"
  },
  "1992343577": {
    "neteaseCmt": 226,
    "biliPlay": 118,
    "neteaseFav": "999+"
  },
  "1992343578": {
    "neteaseCmt": 51,
    "biliPlay": 569,
    "neteaseFav": "999+"
  },
  "1992343579": {
    "neteaseCmt": 38,
    "biliPlay": 453,
    "neteaseFav": "999+"
  },
  "1992343580": {
    "neteaseCmt": 74,
    "biliPlay": 454,
    "neteaseFav": "999+"
  },
  "1992343581": {
    "neteaseCmt": 20,
    "biliPlay": 1,
    "neteaseFav": "999+"
  },
  "1992343582": {
    "neteaseCmt": 41,
    "biliPlay": 324,
    "neteaseFav": "999+"
  },
  "1992343583": {
    "neteaseCmt": 44,
    "biliPlay": 314,
    "neteaseFav": "999+"
  },
  "1992343584": {
    "neteaseCmt": 41,
    "biliPlay": 349,
    "neteaseFav": "999+"
  },
  "1992343585": {
    "neteaseCmt": 148,
    "biliPlay": 472,
    "neteaseFav": "999+"
  },
  "1992343586": {
    "neteaseCmt": 221,
    "biliPlay": 569,
    "neteaseFav": "999+"
  },
  "1992343587": {
    "neteaseCmt": 77,
    "biliPlay": 729,
    "neteaseFav": "999+"
  },
  "1992343588": {
    "neteaseCmt": 2342,
    "biliPlay": 4250,
    "neteaseFav": "1w+"
  },
  "1992343589": {
    "neteaseCmt": 721,
    "biliPlay": 11760,
    "neteaseFav": "1w+"
  },
  "1992343590": {
    "neteaseCmt": 1254,
    "biliPlay": 1876,
    "neteaseFav": "1w+"
  },
  "1992344583": {
    "neteaseCmt": 358,
    "biliPlay": 3278,
    "neteaseFav": "1w+"
  },
  "1992344584": {
    "neteaseCmt": 49,
    "biliPlay": 465,
    "neteaseFav": "999+"
  },
  "1992344585": {
    "neteaseCmt": 518,
    "biliPlay": 6394,
    "neteaseFav": "1w+"
  },
  "1992344586": {
    "neteaseCmt": 67,
    "biliPlay": 545,
    "neteaseFav": "999+"
  },
  "1992344587": {
    "neteaseCmt": 188,
    "biliPlay": 1280,
    "neteaseFav": "999+"
  },
  "1992344588": {
    "neteaseCmt": 234,
    "biliPlay": 3365,
    "neteaseFav": "1w+"
  },
  "1992344589": {
    "neteaseCmt": 118,
    "biliPlay": 435,
    "neteaseFav": "999+"
  },
  "1992344590": {
    "neteaseCmt": 188,
    "biliPlay": 1022,
    "neteaseFav": "999+"
  },
  "1992344591": {
    "neteaseCmt": 247,
    "biliPlay": 3687,
    "neteaseFav": "999+"
  },
  "1992344592": {
    "neteaseCmt": 80,
    "biliPlay": 1023,
    "neteaseFav": "999+"
  },
  "1992344593": {
    "neteaseCmt": 314,
    "biliPlay": 3755,
    "neteaseFav": "1w+"
  },
  "1992344594": {
    "neteaseCmt": 198,
    "biliPlay": 1897,
    "neteaseFav": "1w+"
  },
  "1992344595": {
    "neteaseCmt": 399,
    "biliPlay": 3857,
    "neteaseFav": "1w+"
  },
  "1992344596": {
    "neteaseCmt": 2103,
    "biliPlay": 24805,
    "neteaseFav": "10w+"
  },
  "1992344597": {
    "neteaseCmt": 158,
    "biliPlay": 1401,
    "neteaseFav": "999+"
  },
  "1992344598": {
    "neteaseCmt": 63,
    "biliPlay": 287515,
    "neteaseFav": "999+"
  },
  "1992344599": {
    "neteaseCmt": 25,
    "biliPlay": 331,
    "neteaseFav": "999+"
  },
  "1992344600": {
    "neteaseCmt": 41,
    "biliPlay": 310,
    "neteaseFav": "999+"
  },
  "1992344601": {
    "neteaseCmt": 79,
    "biliPlay": 17,
    "neteaseFav": "999+"
  },
  "1992344602": {
    "neteaseCmt": 53,
    "biliPlay": 357,
    "neteaseFav": "999+"
  },
  "1992344603": {
    "neteaseCmt": 255,
    "biliPlay": 4,
    "neteaseFav": "999+"
  },
  "1992344604": {
    "neteaseCmt": 347,
    "biliPlay": 1006,
    "neteaseFav": "999+"
  },
  "1992344605": {
    "neteaseCmt": 142,
    "biliPlay": 790,
    "neteaseFav": "999+"
  },
  "1992344606": {
    "neteaseCmt": 504,
    "biliPlay": 2764,
    "neteaseFav": "1w+"
  },
  "1992344607": {
    "neteaseCmt": 942,
    "biliPlay": 18540,
    "neteaseFav": "1w+"
  },
  "1992384417": {
    "neteaseCmt": 1303,
    "biliPlay": 8214568,
    "neteaseFav": "1w+"
  },
  "1992386227": {
    "neteaseCmt": 575,
    "biliPlay": 2810206,
    "neteaseFav": "1w+"
  },
  "1992386228": {
    "neteaseCmt": 212,
    "biliPlay": 4258,
    "neteaseFav": "1w+"
  },
  "2002653659": {
    "neteaseCmt": 891,
    "biliPlay": 4216,
    "neteaseFav": "1w+"
  },
  "2013998025": {
    "neteaseCmt": 1069,
    "biliPlay": 2153,
    "neteaseFav": "1w+"
  },
  "2014246618": {
    "neteaseCmt": 843,
    "biliPlay": 360,
    "neteaseFav": "1w+"
  },
  "2014246619": {
    "neteaseCmt": 182,
    "biliPlay": 841,
    "neteaseFav": "999+"
  },
  "2014246620": {
    "neteaseCmt": 350,
    "biliPlay": 1007,
    "neteaseFav": "1w+"
  },
  "2014246621": {
    "neteaseCmt": 271,
    "biliPlay": 1002,
    "neteaseFav": "1w+"
  },
  "2014246622": {
    "neteaseCmt": 645,
    "biliPlay": 1507,
    "neteaseFav": "1w+"
  },
  "2014246623": {
    "neteaseCmt": 560,
    "biliPlay": 4178,
    "neteaseFav": "1w+"
  },
  "2014246624": {
    "neteaseCmt": 747,
    "biliPlay": 2666,
    "neteaseFav": "1w+"
  },
  "2014246625": {
    "neteaseCmt": 282,
    "biliPlay": 876,
    "neteaseFav": "1w+"
  },
  "2014246626": {
    "neteaseCmt": 1914,
    "biliPlay": 6244,
    "neteaseFav": "1w+"
  },
  "2014246627": {
    "neteaseCmt": 219,
    "biliPlay": 954,
    "neteaseFav": "999+"
  },
  "2014247579": {
    "neteaseCmt": 233,
    "biliPlay": 1034,
    "neteaseFav": "1w+"
  },
  "2014247580": {
    "neteaseCmt": 286,
    "biliPlay": 1228,
    "neteaseFav": "999+"
  },
  "2014247581": {
    "neteaseCmt": 613,
    "biliPlay": 2149,
    "neteaseFav": "1w+"
  },
  "2014247582": {
    "neteaseCmt": 595,
    "biliPlay": 1493,
    "neteaseFav": "1w+"
  },
  "2014247583": {
    "neteaseCmt": 592,
    "biliPlay": 4582441,
    "neteaseFav": "1w+"
  },
  "2014247584": {
    "neteaseCmt": 530,
    "biliPlay": 3169,
    "neteaseFav": "1w+"
  },
  "2014247585": {
    "neteaseCmt": 455,
    "biliPlay": 2504,
    "neteaseFav": "1w+"
  },
  "2014247586": {
    "neteaseCmt": 3489,
    "biliPlay": 52685,
    "neteaseFav": "10w+"
  },
  "2014256628": {
    "neteaseCmt": 278,
    "biliPlay": 738,
    "neteaseFav": "1w+"
  },
  "2014256629": {
    "neteaseCmt": 352,
    "biliPlay": 4011,
    "neteaseFav": "1w+"
  },
  "2014256630": {
    "neteaseCmt": 2985,
    "biliPlay": 107383,
    "neteaseFav": "10w+"
  },
  "2014256631": {
    "neteaseCmt": 1229,
    "biliPlay": 20900,
    "neteaseFav": "1w+"
  },
  "2014256632": {
    "neteaseCmt": 284,
    "biliPlay": 876,
    "neteaseFav": "999+"
  },
  "2014256633": {
    "neteaseCmt": 1123,
    "biliPlay": 89850,
    "neteaseFav": "1w+"
  },
  "2014256634": {
    "neteaseCmt": 434,
    "biliPlay": 1944,
    "neteaseFav": "1w+"
  },
  "2014256635": {
    "neteaseCmt": 563,
    "biliPlay": 896,
    "neteaseFav": "1w+"
  },
  "2024537584": {
    "neteaseCmt": 199,
    "biliPlay": 6762,
    "neteaseFav": "999+"
  },
  "2036829659": {
    "neteaseCmt": 241,
    "biliPlay": 1842,
    "neteaseFav": "999+"
  },
  "2041859147": {
    "neteaseCmt": 1493,
    "biliPlay": 74992,
    "neteaseFav": "1w+"
  },
  "2041859148": {
    "neteaseCmt": 39,
    "biliPlay": 1036,
    "neteaseFav": "999+"
  },
  "2041859149": {
    "neteaseCmt": 54,
    "biliPlay": 791,
    "neteaseFav": "999+"
  },
  "2041859150": {
    "neteaseCmt": 43,
    "biliPlay": 709,
    "neteaseFav": "999+"
  },
  "2041859151": {
    "neteaseCmt": 94,
    "biliPlay": 1546,
    "neteaseFav": "999+"
  },
  "2041859152": {
    "neteaseCmt": 25,
    "biliPlay": 513,
    "neteaseFav": "999+"
  },
  "2041859153": {
    "neteaseCmt": 29,
    "biliPlay": 511,
    "neteaseFav": "999+"
  },
  "2041859154": {
    "neteaseCmt": 23,
    "biliPlay": 410,
    "neteaseFav": "999+"
  },
  "2041859155": {
    "neteaseCmt": 58,
    "biliPlay": 443,
    "neteaseFav": "999+"
  },
  "2041859156": {
    "neteaseCmt": 27,
    "biliPlay": 336,
    "neteaseFav": "999+"
  },
  "2041859157": {
    "neteaseCmt": 321,
    "biliPlay": 211,
    "neteaseFav": "1w+"
  },
  "2041859158": {
    "neteaseCmt": 122,
    "biliPlay": 1299,
    "neteaseFav": "999+"
  },
  "2041859159": {
    "neteaseCmt": 60,
    "biliPlay": 538,
    "neteaseFav": "999+"
  },
  "2041859160": {
    "neteaseCmt": 162,
    "biliPlay": 2525,
    "neteaseFav": "999+"
  },
  "2041859161": {
    "neteaseCmt": 20,
    "biliPlay": 488,
    "neteaseFav": "999+"
  },
  "2041859162": {
    "neteaseCmt": 22,
    "biliPlay": 468,
    "neteaseFav": "999+"
  },
  "2041859163": {
    "neteaseCmt": 31,
    "biliPlay": 322,
    "neteaseFav": "999+"
  },
  "2041859164": {
    "neteaseCmt": 24,
    "biliPlay": 395,
    "neteaseFav": "999+"
  },
  "2041859165": {
    "neteaseCmt": 51,
    "biliPlay": 493,
    "neteaseFav": "999+"
  },
  "2041859166": {
    "neteaseCmt": 97,
    "biliPlay": 999,
    "neteaseFav": "999+"
  },
  "2041859167": {
    "neteaseCmt": 32,
    "biliPlay": 1344,
    "neteaseFav": "999+"
  },
  "2041859168": {
    "neteaseCmt": 288,
    "biliPlay": 835,
    "neteaseFav": "999+"
  },
  "2041859169": {
    "neteaseCmt": 58,
    "biliPlay": 1543,
    "neteaseFav": "999+"
  },
  "2041859170": {
    "neteaseCmt": 50,
    "biliPlay": 854,
    "neteaseFav": "999+"
  },
  "2041859171": {
    "neteaseCmt": 61,
    "biliPlay": 829,
    "neteaseFav": "999+"
  },
  "2041859172": {
    "neteaseCmt": 21,
    "biliPlay": 402,
    "neteaseFav": "999+"
  },
  "2041859173": {
    "neteaseCmt": 16,
    "biliPlay": 302,
    "neteaseFav": "999+"
  },
  "2041859174": {
    "neteaseCmt": 17,
    "biliPlay": 251,
    "neteaseFav": "999+"
  },
  "2041859175": {
    "neteaseCmt": 22,
    "biliPlay": 271,
    "neteaseFav": "999+"
  },
  "2041859176": {
    "neteaseCmt": 24,
    "biliPlay": 346,
    "neteaseFav": "999+"
  },
  "2041859177": {
    "neteaseCmt": 20,
    "biliPlay": 258,
    "neteaseFav": "999+"
  },
  "2041859178": {
    "neteaseCmt": 24,
    "biliPlay": 210,
    "neteaseFav": "999+"
  },
  "2041859179": {
    "neteaseCmt": 14,
    "biliPlay": 206,
    "neteaseFav": "999+"
  },
  "2041859180": {
    "neteaseCmt": 16,
    "biliPlay": 189,
    "neteaseFav": "999+"
  },
  "2041859181": {
    "neteaseCmt": 15,
    "biliPlay": 3,
    "neteaseFav": "999+"
  },
  "2041859182": {
    "neteaseCmt": 17,
    "biliPlay": 262,
    "neteaseFav": "999+"
  },
  "2041859183": {
    "neteaseCmt": 23,
    "biliPlay": 277,
    "neteaseFav": "999+"
  },
  "2041859184": {
    "neteaseCmt": 26,
    "biliPlay": 246,
    "neteaseFav": "999+"
  },
  "2041859185": {
    "neteaseCmt": 258,
    "biliPlay": 3240,
    "neteaseFav": "999+"
  },
  "2041859186": {
    "neteaseCmt": 642,
    "biliPlay": 318,
    "neteaseFav": "1w+"
  },
  "2041859187": {
    "neteaseCmt": 926,
    "biliPlay": 6614,
    "neteaseFav": "10w+"
  },
  "2041859188": {
    "neteaseCmt": 796,
    "biliPlay": 9212,
    "neteaseFav": "1w+"
  },
  "2041859189": {
    "neteaseCmt": 4489,
    "biliPlay": 7275582,
    "neteaseFav": "10w+"
  },
  "2041859190": {
    "neteaseCmt": 1175,
    "biliPlay": 16633,
    "neteaseFav": "1w+"
  },
  "2041862691": {
    "neteaseCmt": 768,
    "biliPlay": 17080,
    "neteaseFav": "1w+"
  },
  "2041862692": {
    "neteaseCmt": 441,
    "biliPlay": 8620,
    "neteaseFav": "1w+"
  },
  "2041862693": {
    "neteaseCmt": 330,
    "biliPlay": 8834,
    "neteaseFav": "1w+"
  },
  "2041862694": {
    "neteaseCmt": 277,
    "biliPlay": 4014,
    "neteaseFav": "1w+"
  },
  "2041862695": {
    "neteaseCmt": 114,
    "biliPlay": 1872,
    "neteaseFav": "999+"
  },
  "2041862696": {
    "neteaseCmt": 112,
    "biliPlay": 1589,
    "neteaseFav": "999+"
  },
  "2041862697": {
    "neteaseCmt": 72,
    "biliPlay": 1278,
    "neteaseFav": "999+"
  },
  "2041862698": {
    "neteaseCmt": 57,
    "biliPlay": 710,
    "neteaseFav": "999+"
  },
  "2041862699": {
    "neteaseCmt": 60,
    "biliPlay": 673,
    "neteaseFav": "999+"
  },
  "2041862700": {
    "neteaseCmt": 84,
    "biliPlay": 898,
    "neteaseFav": "999+"
  },
  "2041862701": {
    "neteaseCmt": 173,
    "biliPlay": 1681,
    "neteaseFav": "999+"
  },
  "2041862702": {
    "neteaseCmt": 101,
    "biliPlay": 1008,
    "neteaseFav": "999+"
  },
  "2041862703": {
    "neteaseCmt": 71,
    "biliPlay": 815,
    "neteaseFav": "999+"
  },
  "2041862704": {
    "neteaseCmt": 47,
    "biliPlay": 926,
    "neteaseFav": "999+"
  },
  "2041862705": {
    "neteaseCmt": 71,
    "biliPlay": 728,
    "neteaseFav": "999+"
  },
  "2041862706": {
    "neteaseCmt": 22,
    "biliPlay": 374,
    "neteaseFav": "999+"
  },
  "2041862707": {
    "neteaseCmt": 16,
    "biliPlay": 398,
    "neteaseFav": "999+"
  },
  "2041862708": {
    "neteaseCmt": 38,
    "biliPlay": 665,
    "neteaseFav": "999+"
  },
  "2041862709": {
    "neteaseCmt": 247,
    "biliPlay": 1864,
    "neteaseFav": "1w+"
  },
  "2041862710": {
    "neteaseCmt": 812,
    "biliPlay": 16209,
    "neteaseFav": "1w+"
  },
  "2041862711": {
    "neteaseCmt": 191,
    "biliPlay": 3101,
    "neteaseFav": "1w+"
  },
  "2041862712": {
    "neteaseCmt": 33,
    "biliPlay": 1216,
    "neteaseFav": "999+"
  },
  "2041862713": {
    "neteaseCmt": 56,
    "biliPlay": 694,
    "neteaseFav": "999+"
  },
  "2041862714": {
    "neteaseCmt": 38,
    "biliPlay": 637,
    "neteaseFav": "999+"
  },
  "2041862715": {
    "neteaseCmt": 12,
    "biliPlay": 536,
    "neteaseFav": "999+"
  },
  "2041862716": {
    "neteaseCmt": 106,
    "biliPlay": 1277,
    "neteaseFav": "999+"
  },
  "2041862717": {
    "neteaseCmt": 62,
    "biliPlay": 792,
    "neteaseFav": "999+"
  },
  "2041862718": {
    "neteaseCmt": 59,
    "biliPlay": 672,
    "neteaseFav": "999+"
  },
  "2041862719": {
    "neteaseCmt": 82,
    "biliPlay": 951,
    "neteaseFav": "999+"
  },
  "2041862720": {
    "neteaseCmt": 20,
    "biliPlay": 481,
    "neteaseFav": "999+"
  },
  "2041862721": {
    "neteaseCmt": 22,
    "biliPlay": 442,
    "neteaseFav": "999+"
  },
  "2041862722": {
    "neteaseCmt": 91,
    "biliPlay": 1139,
    "neteaseFav": "999+"
  },
  "2041862723": {
    "neteaseCmt": 62,
    "biliPlay": 1056,
    "neteaseFav": "999+"
  },
  "2041862724": {
    "neteaseCmt": 32,
    "biliPlay": 610,
    "neteaseFav": "999+"
  },
  "2041862725": {
    "neteaseCmt": 31,
    "biliPlay": 432,
    "neteaseFav": "999+"
  },
  "2041862726": {
    "neteaseCmt": 26,
    "biliPlay": 381,
    "neteaseFav": "999+"
  },
  "2041862727": {
    "neteaseCmt": 19,
    "biliPlay": 375,
    "neteaseFav": "999+"
  },
  "2041862728": {
    "neteaseCmt": 15,
    "biliPlay": 292,
    "neteaseFav": "999+"
  },
  "2041862729": {
    "neteaseCmt": 23,
    "biliPlay": 400,
    "neteaseFav": "999+"
  },
  "2041862730": {
    "neteaseCmt": 14,
    "biliPlay": 267,
    "neteaseFav": "999+"
  },
  "2041862731": {
    "neteaseCmt": 33,
    "biliPlay": 556,
    "neteaseFav": "999+"
  },
  "2041862732": {
    "neteaseCmt": 19,
    "biliPlay": 300,
    "neteaseFav": "999+"
  },
  "2041862733": {
    "neteaseCmt": 18,
    "biliPlay": 342,
    "neteaseFav": "999+"
  },
  "2041862734": {
    "neteaseCmt": 11,
    "biliPlay": 330,
    "neteaseFav": "999+"
  },
  "2041862735": {
    "neteaseCmt": 20,
    "biliPlay": 253,
    "neteaseFav": "999+"
  },
  "2041862736": {
    "neteaseCmt": 27,
    "biliPlay": 214,
    "neteaseFav": "999+"
  },
  "2041862737": {
    "neteaseCmt": 25,
    "biliPlay": 342,
    "neteaseFav": "999+"
  },
  "2041862738": {
    "neteaseCmt": 24,
    "biliPlay": 336,
    "neteaseFav": "999+"
  },
  "2041862739": {
    "neteaseCmt": 11,
    "biliPlay": 205,
    "neteaseFav": "999+"
  },
  "2041862740": {
    "neteaseCmt": 29,
    "biliPlay": 205,
    "neteaseFav": "999+"
  },
  "2041862741": {
    "neteaseCmt": 48,
    "biliPlay": 493,
    "neteaseFav": "999+"
  },
  "2041862742": {
    "neteaseCmt": 14,
    "biliPlay": 212,
    "neteaseFav": "999+"
  },
  "2041862743": {
    "neteaseCmt": 22,
    "biliPlay": 235,
    "neteaseFav": "999+"
  },
  "2041862744": {
    "neteaseCmt": 16,
    "biliPlay": 226,
    "neteaseFav": "999+"
  },
  "2041862745": {
    "neteaseCmt": 17,
    "biliPlay": 262,
    "neteaseFav": "999+"
  },
  "2041862746": {
    "neteaseCmt": 32,
    "biliPlay": 405,
    "neteaseFav": "999+"
  },
  "2041862747": {
    "neteaseCmt": 15,
    "biliPlay": 263,
    "neteaseFav": "999+"
  },
  "2041862748": {
    "neteaseCmt": 26,
    "biliPlay": 296,
    "neteaseFav": "999+"
  },
  "2041862749": {
    "neteaseCmt": 17,
    "biliPlay": 1,
    "neteaseFav": "999+"
  },
  "2041862750": {
    "neteaseCmt": 29,
    "biliPlay": 258,
    "neteaseFav": "999+"
  },
  "2041862751": {
    "neteaseCmt": 27,
    "biliPlay": 289,
    "neteaseFav": "999+"
  },
  "2041862752": {
    "neteaseCmt": 247,
    "biliPlay": 5772,
    "neteaseFav": "999+"
  },
  "2041862753": {
    "neteaseCmt": 210,
    "biliPlay": 3765,
    "neteaseFav": "999+"
  },
  "2041862754": {
    "neteaseCmt": 275,
    "biliPlay": 4784,
    "neteaseFav": "1w+"
  },
  "2048886981": {
    "neteaseCmt": 305,
    "biliPlay": 20912,
    "neteaseFav": "1w+"
  },
  "2059757870": {
    "neteaseCmt": 487,
    "biliPlay": 262239,
    "neteaseFav": "1w+"
  },
  "2068981335": {
    "neteaseCmt": 297,
    "biliPlay": 3663,
    "neteaseFav": "999+"
  },
  "2068981336": {
    "neteaseCmt": 468,
    "biliPlay": 6117,
    "neteaseFav": "1w+"
  },
  "2068981337": {
    "neteaseCmt": 329,
    "biliPlay": 3993,
    "neteaseFav": "1w+"
  },
  "2068981338": {
    "neteaseCmt": 233,
    "biliPlay": 2349,
    "neteaseFav": "999+"
  },
  "2068981339": {
    "neteaseCmt": 185,
    "biliPlay": 2592,
    "neteaseFav": "999+"
  },
  "2068981340": {
    "neteaseCmt": 147,
    "biliPlay": 1753,
    "neteaseFav": "999+"
  },
  "2068981341": {
    "neteaseCmt": 81,
    "biliPlay": 1233,
    "neteaseFav": "999+"
  },
  "2068981342": {
    "neteaseCmt": 248,
    "biliPlay": 4436,
    "neteaseFav": "999+"
  },
  "2068981343": {
    "neteaseCmt": 115,
    "biliPlay": 1460,
    "neteaseFav": "999+"
  },
  "2068981344": {
    "neteaseCmt": 68,
    "biliPlay": 131,
    "neteaseFav": "999+"
  },
  "2068981345": {
    "neteaseCmt": 63,
    "biliPlay": 738,
    "neteaseFav": "999+"
  },
  "2068981346": {
    "neteaseCmt": 164,
    "biliPlay": 1320,
    "neteaseFav": "999+"
  },
  "2068981348": {
    "neteaseCmt": 287,
    "biliPlay": 1738,
    "neteaseFav": "1w+"
  },
  "2068981349": {
    "neteaseCmt": 370,
    "biliPlay": 2692,
    "neteaseFav": "1w+"
  },
  "2068981350": {
    "neteaseCmt": 19,
    "biliPlay": 894,
    "neteaseFav": "999+"
  },
  "2068981351": {
    "neteaseCmt": 16,
    "biliPlay": 790,
    "neteaseFav": "999+"
  },
  "2068981352": {
    "neteaseCmt": 42,
    "biliPlay": 2,
    "neteaseFav": "999+"
  },
  "2068981353": {
    "neteaseCmt": 271,
    "biliPlay": 4935,
    "neteaseFav": "999+"
  },
  "2068981354": {
    "neteaseCmt": 23,
    "biliPlay": 575,
    "neteaseFav": "999+"
  },
  "2068981355": {
    "neteaseCmt": 144,
    "biliPlay": 1218,
    "neteaseFav": "999+"
  },
  "2068981356": {
    "neteaseCmt": 88,
    "biliPlay": 1037,
    "neteaseFav": "999+"
  },
  "2068981357": {
    "neteaseCmt": 142,
    "biliPlay": 3141,
    "neteaseFav": "999+"
  },
  "2068981358": {
    "neteaseCmt": 144,
    "biliPlay": 2553,
    "neteaseFav": "999+"
  },
  "2068981359": {
    "neteaseCmt": 20,
    "biliPlay": 416,
    "neteaseFav": "999+"
  },
  "2068981360": {
    "neteaseCmt": 94,
    "biliPlay": 1921,
    "neteaseFav": "999+"
  },
  "2068981361": {
    "neteaseCmt": 142,
    "biliPlay": 45596,
    "neteaseFav": "999+"
  },
  "2068981362": {
    "neteaseCmt": 772,
    "biliPlay": 2516,
    "neteaseFav": "1w+"
  },
  "2068981363": {
    "neteaseCmt": 91,
    "biliPlay": 1242,
    "neteaseFav": "999+"
  },
  "2068981364": {
    "neteaseCmt": 367,
    "biliPlay": 7275980,
    "neteaseFav": "1w+"
  },
  "2068982788": {
    "neteaseCmt": 580,
    "biliPlay": 10921,
    "neteaseFav": "1w+"
  },
  "2068982789": {
    "neteaseCmt": 150,
    "biliPlay": 2426,
    "neteaseFav": "999+"
  },
  "2068982790": {
    "neteaseCmt": 204,
    "biliPlay": 2227,
    "neteaseFav": "999+"
  },
  "2068982791": {
    "neteaseCmt": 327,
    "biliPlay": 7298,
    "neteaseFav": "1w+"
  },
  "2068982792": {
    "neteaseCmt": 141,
    "biliPlay": 1140,
    "neteaseFav": "999+"
  },
  "2068982793": {
    "neteaseCmt": 100,
    "biliPlay": 1046,
    "neteaseFav": "999+"
  },
  "2068982794": {
    "neteaseCmt": 106,
    "biliPlay": 1339,
    "neteaseFav": "999+"
  },
  "2068982795": {
    "neteaseCmt": 204,
    "biliPlay": 1836,
    "neteaseFav": "999+"
  },
  "2068982796": {
    "neteaseCmt": 55,
    "biliPlay": 1273,
    "neteaseFav": "999+"
  },
  "2068982797": {
    "neteaseCmt": 89,
    "biliPlay": 135,
    "neteaseFav": "999+"
  },
  "2068982798": {
    "neteaseCmt": 89,
    "biliPlay": 1199,
    "neteaseFav": "999+"
  },
  "2068982799": {
    "neteaseCmt": 38,
    "biliPlay": 618,
    "neteaseFav": "999+"
  },
  "2068982800": {
    "neteaseCmt": 93,
    "biliPlay": 1001,
    "neteaseFav": "999+"
  },
  "2068982801": {
    "neteaseCmt": 170,
    "biliPlay": 1498,
    "neteaseFav": "999+"
  },
  "2068982802": {
    "neteaseCmt": 178,
    "biliPlay": 7211,
    "neteaseFav": "999+"
  },
  "2068982803": {
    "neteaseCmt": 344,
    "biliPlay": 498,
    "neteaseFav": "1w+"
  },
  "2068982804": {
    "neteaseCmt": 62,
    "biliPlay": 1339,
    "neteaseFav": "999+"
  },
  "2068982805": {
    "neteaseCmt": 220,
    "biliPlay": 2455,
    "neteaseFav": "999+"
  },
  "2068982806": {
    "neteaseCmt": 39,
    "biliPlay": 743,
    "neteaseFav": "999+"
  },
  "2068982807": {
    "neteaseCmt": 38,
    "biliPlay": 605,
    "neteaseFav": "999+"
  },
  "2068982808": {
    "neteaseCmt": 20,
    "biliPlay": 536,
    "neteaseFav": "999+"
  },
  "2068982809": {
    "neteaseCmt": 95,
    "biliPlay": 1143,
    "neteaseFav": "999+"
  },
  "2068982810": {
    "neteaseCmt": 52,
    "biliPlay": 900,
    "neteaseFav": "999+"
  },
  "2068982811": {
    "neteaseCmt": 60,
    "biliPlay": 538,
    "neteaseFav": "999+"
  },
  "2068982812": {
    "neteaseCmt": 113,
    "biliPlay": 3489,
    "neteaseFav": "999+"
  },
  "2068982813": {
    "neteaseCmt": 236,
    "biliPlay": 1740,
    "neteaseFav": "999+"
  },
  "2068982814": {
    "neteaseCmt": 336,
    "biliPlay": 5590,
    "neteaseFav": "16"
  },
  "2068982815": {
    "neteaseCmt": 49,
    "biliPlay": 703,
    "neteaseFav": "999+"
  },
  "2068982816": {
    "neteaseCmt": 22,
    "biliPlay": 513,
    "neteaseFav": "999+"
  },
  "2068982817": {
    "neteaseCmt": 39,
    "biliPlay": 620,
    "neteaseFav": "999+"
  },
  "2068982818": {
    "neteaseCmt": 20,
    "biliPlay": 452,
    "neteaseFav": "999+"
  },
  "2068982819": {
    "neteaseCmt": 170,
    "biliPlay": 1603,
    "neteaseFav": "999+"
  },
  "2068982820": {
    "neteaseCmt": 151,
    "biliPlay": 1042,
    "neteaseFav": "999+"
  },
  "2068982821": {
    "neteaseCmt": 54,
    "biliPlay": 541,
    "neteaseFav": "999+"
  },
  "2068982822": {
    "neteaseCmt": 184,
    "biliPlay": 1720,
    "neteaseFav": "999+"
  },
  "2068982823": {
    "neteaseCmt": 137,
    "biliPlay": 1299,
    "neteaseFav": "999+"
  },
  "2068982824": {
    "neteaseCmt": 77,
    "biliPlay": 1064,
    "neteaseFav": "999+"
  },
  "2068982826": {
    "neteaseCmt": 179,
    "biliPlay": 210,
    "neteaseFav": "999+"
  },
  "2068982827": {
    "neteaseCmt": 441,
    "biliPlay": 16543303,
    "neteaseFav": "1w+"
  },
  "2071274298": {
    "neteaseCmt": 639,
    "biliPlay": 9128478,
    "neteaseFav": "1w+"
  },
  "2082143960": {
    "neteaseCmt": 674,
    "biliPlay": 8945168,
    "neteaseFav": "1w+"
  },
  "2085833516": {
    "neteaseCmt": 5038,
    "biliPlay": 95211,
    "neteaseFav": "10w+"
  },
  "2085833517": {
    "neteaseCmt": 2300,
    "biliPlay": 311820,
    "neteaseFav": "10w+"
  },
  "2085833518": {
    "neteaseCmt": 640,
    "biliPlay": 68450,
    "neteaseFav": "1w+"
  },
  "2085833519": {
    "neteaseCmt": 208,
    "biliPlay": 13578,
    "neteaseFav": "1w+"
  },
  "2085833520": {
    "neteaseCmt": 260,
    "biliPlay": 12690,
    "neteaseFav": "1w+"
  },
  "2085833521": {
    "neteaseCmt": 150,
    "biliPlay": 10382,
    "neteaseFav": "999+"
  },
  "2085833522": {
    "neteaseCmt": 254,
    "biliPlay": 9938,
    "neteaseFav": "1w+"
  },
  "2085833523": {
    "neteaseCmt": 103,
    "biliPlay": 6780,
    "neteaseFav": "999+"
  },
  "2085833524": {
    "neteaseCmt": 325,
    "biliPlay": 11089,
    "neteaseFav": "999+"
  },
  "2085833525": {
    "neteaseCmt": 2087,
    "biliPlay": 20399,
    "neteaseFav": "1w+"
  },
  "2085833526": {
    "neteaseCmt": 129,
    "biliPlay": 6919,
    "neteaseFav": "999+"
  },
  "2085833527": {
    "neteaseCmt": 113,
    "biliPlay": 5282,
    "neteaseFav": "999+"
  },
  "2085833528": {
    "neteaseCmt": 156,
    "biliPlay": 8980,
    "neteaseFav": "1w+"
  },
  "2085833529": {
    "neteaseCmt": 194,
    "biliPlay": 7712,
    "neteaseFav": "999+"
  },
  "2085833530": {
    "neteaseCmt": 169,
    "biliPlay": 11226,
    "neteaseFav": "1w+"
  },
  "2085833531": {
    "neteaseCmt": 369,
    "biliPlay": 771,
    "neteaseFav": "1w+"
  },
  "2085833532": {
    "neteaseCmt": 178,
    "biliPlay": 4993,
    "neteaseFav": "999+"
  },
  "2085833533": {
    "neteaseCmt": 215,
    "biliPlay": 7131,
    "neteaseFav": "999+"
  },
  "2085833534": {
    "neteaseCmt": 79,
    "biliPlay": 6252,
    "neteaseFav": "999+"
  },
  "2085833535": {
    "neteaseCmt": 365,
    "biliPlay": 17554,
    "neteaseFav": "1w+"
  },
  "2085833536": {
    "neteaseCmt": 151,
    "biliPlay": 7590,
    "neteaseFav": "999+"
  },
  "2085833537": {
    "neteaseCmt": 172,
    "biliPlay": 7342,
    "neteaseFav": "1w+"
  },
  "2085833538": {
    "neteaseCmt": 285,
    "biliPlay": 11437,
    "neteaseFav": "1w+"
  },
  "2085833539": {
    "neteaseCmt": 282,
    "biliPlay": 20839,
    "neteaseFav": "1w+"
  },
  "2085833540": {
    "neteaseCmt": 243,
    "biliPlay": 9923,
    "neteaseFav": "1w+"
  },
  "2085833541": {
    "neteaseCmt": 213,
    "biliPlay": 5938,
    "neteaseFav": "999+"
  },
  "2085833542": {
    "neteaseCmt": 88,
    "biliPlay": 3695,
    "neteaseFav": "999+"
  },
  "2085833543": {
    "neteaseCmt": 219,
    "biliPlay": 4529,
    "neteaseFav": "999+"
  },
  "2085833544": {
    "neteaseCmt": 218,
    "biliPlay": 7103,
    "neteaseFav": "1w+"
  },
  "2085833545": {
    "neteaseCmt": 227,
    "biliPlay": 11144,
    "neteaseFav": "1w+"
  },
  "2085833546": {
    "neteaseCmt": 211,
    "biliPlay": 10683,
    "neteaseFav": "1w+"
  },
  "2085833547": {
    "neteaseCmt": 956,
    "biliPlay": 2592,
    "neteaseFav": "1w+"
  },
  "2085833548": {
    "neteaseCmt": 130,
    "biliPlay": 7858,
    "neteaseFav": "999+"
  },
  "2085833549": {
    "neteaseCmt": 470,
    "biliPlay": 1521,
    "neteaseFav": "1w+"
  },
  "2085833550": {
    "neteaseCmt": 70,
    "biliPlay": 5981,
    "neteaseFav": "999+"
  },
  "2085833551": {
    "neteaseCmt": 38,
    "biliPlay": 3482,
    "neteaseFav": "999+"
  },
  "2085833552": {
    "neteaseCmt": 157,
    "biliPlay": 6350,
    "neteaseFav": "999+"
  },
  "2085833554": {
    "neteaseCmt": 56,
    "biliPlay": 1354,
    "neteaseFav": "999+"
  },
  "2085833555": {
    "neteaseCmt": 36,
    "biliPlay": 1952,
    "neteaseFav": "999+"
  },
  "2085833556": {
    "neteaseCmt": 38,
    "biliPlay": 1701,
    "neteaseFav": "999+"
  },
  "2085833557": {
    "neteaseCmt": 47,
    "biliPlay": 3739,
    "neteaseFav": "999+"
  },
  "2085833558": {
    "neteaseCmt": 46,
    "biliPlay": 2148,
    "neteaseFav": "999+"
  },
  "2085833559": {
    "neteaseCmt": 36,
    "biliPlay": 1874,
    "neteaseFav": "999+"
  },
  "2085833560": {
    "neteaseCmt": 70,
    "biliPlay": 2253,
    "neteaseFav": "999+"
  },
  "2085833561": {
    "neteaseCmt": 1673,
    "biliPlay": 2333386,
    "neteaseFav": "1w+"
  },
  "2085833562": {
    "neteaseCmt": 209,
    "biliPlay": 9632,
    "neteaseFav": "1w+"
  },
  "2085836726": {
    "neteaseCmt": 285,
    "biliPlay": 21258,
    "neteaseFav": "1w+"
  },
  "2085836727": {
    "neteaseCmt": 278,
    "biliPlay": 14888,
    "neteaseFav": "1w+"
  },
  "2085836728": {
    "neteaseCmt": 252,
    "biliPlay": 13712,
    "neteaseFav": "1w+"
  },
  "2085836729": {
    "neteaseCmt": 151,
    "biliPlay": 456,
    "neteaseFav": "1w+"
  },
  "2085836730": {
    "neteaseCmt": 121,
    "biliPlay": 6397,
    "neteaseFav": "999+"
  },
  "2085836731": {
    "neteaseCmt": 102,
    "biliPlay": 5707,
    "neteaseFav": "999+"
  },
  "2085836732": {
    "neteaseCmt": 193,
    "biliPlay": 263,
    "neteaseFav": "999+"
  },
  "2085836733": {
    "neteaseCmt": 164,
    "biliPlay": 10317,
    "neteaseFav": "1w+"
  },
  "2085836734": {
    "neteaseCmt": 223,
    "biliPlay": 101636,
    "neteaseFav": "1w+"
  },
  "2085836735": {
    "neteaseCmt": 54,
    "biliPlay": 4008,
    "neteaseFav": "999+"
  },
  "2085836736": {
    "neteaseCmt": 69,
    "biliPlay": 4063,
    "neteaseFav": "999+"
  },
  "2085836737": {
    "neteaseCmt": 231,
    "biliPlay": 6004,
    "neteaseFav": "999+"
  },
  "2085836738": {
    "neteaseCmt": 74,
    "biliPlay": 4769,
    "neteaseFav": "999+"
  },
  "2085836739": {
    "neteaseCmt": 219,
    "biliPlay": 7167,
    "neteaseFav": "999+"
  },
  "2085836740": {
    "neteaseCmt": 556,
    "biliPlay": 1615,
    "neteaseFav": "1w+"
  },
  "2085836741": {
    "neteaseCmt": 106,
    "biliPlay": 6129,
    "neteaseFav": "999+"
  },
  "2085836742": {
    "neteaseCmt": 42,
    "biliPlay": 4218,
    "neteaseFav": "999+"
  },
  "2085836743": {
    "neteaseCmt": 164,
    "biliPlay": 5955,
    "neteaseFav": "999+"
  },
  "2085836744": {
    "neteaseCmt": 98,
    "biliPlay": 5926,
    "neteaseFav": "999+"
  },
  "2085836745": {
    "neteaseCmt": 103,
    "biliPlay": 5777,
    "neteaseFav": "999+"
  },
  "2085836746": {
    "neteaseCmt": 78,
    "biliPlay": 4668,
    "neteaseFav": "999+"
  },
  "2085836747": {
    "neteaseCmt": 85,
    "biliPlay": 4728,
    "neteaseFav": "999+"
  },
  "2085836748": {
    "neteaseCmt": 210,
    "biliPlay": 6679,
    "neteaseFav": "1w+"
  },
  "2085836749": {
    "neteaseCmt": 356,
    "biliPlay": 11244,
    "neteaseFav": "1w+"
  },
  "2085836750": {
    "neteaseCmt": 166,
    "biliPlay": 5902,
    "neteaseFav": "999+"
  },
  "2085836751": {
    "neteaseCmt": 56,
    "biliPlay": 3561,
    "neteaseFav": "999+"
  },
  "2085836752": {
    "neteaseCmt": 73,
    "biliPlay": 3665,
    "neteaseFav": "999+"
  },
  "2085836753": {
    "neteaseCmt": 45,
    "biliPlay": 2950,
    "neteaseFav": "999+"
  },
  "2085836754": {
    "neteaseCmt": 51,
    "biliPlay": 3067,
    "neteaseFav": "999+"
  },
  "2085836755": {
    "neteaseCmt": 565,
    "biliPlay": 18664,
    "neteaseFav": "1w+"
  },
  "2085836756": {
    "neteaseCmt": 352,
    "biliPlay": 607,
    "neteaseFav": "1w+"
  },
  "2085836757": {
    "neteaseCmt": 266,
    "biliPlay": 9873,
    "neteaseFav": "1w+"
  },
  "2085836758": {
    "neteaseCmt": 166,
    "biliPlay": 8181,
    "neteaseFav": "999+"
  },
  "2085836759": {
    "neteaseCmt": 124,
    "biliPlay": 8290,
    "neteaseFav": "999+"
  },
  "2085836760": {
    "neteaseCmt": 76,
    "biliPlay": 6458,
    "neteaseFav": "999+"
  },
  "2085836761": {
    "neteaseCmt": 188,
    "biliPlay": 13257,
    "neteaseFav": "1w+"
  },
  "2085836762": {
    "neteaseCmt": 69,
    "biliPlay": 7422,
    "neteaseFav": "999+"
  },
  "2085836763": {
    "neteaseCmt": 325,
    "biliPlay": 13861,
    "neteaseFav": "1w+"
  },
  "2085836764": {
    "neteaseCmt": 606,
    "biliPlay": 3319,
    "neteaseFav": "1w+"
  },
  "2085836765": {
    "neteaseCmt": 48,
    "biliPlay": 414,
    "neteaseFav": "999+"
  },
  "2085836766": {
    "neteaseCmt": 229,
    "biliPlay": 8428,
    "neteaseFav": "999+"
  },
  "2085836767": {
    "neteaseCmt": 235,
    "biliPlay": 6815,
    "neteaseFav": "999+"
  },
  "2085836768": {
    "neteaseCmt": 152,
    "biliPlay": 5781,
    "neteaseFav": "999+"
  },
  "2085836769": {
    "neteaseCmt": 60,
    "biliPlay": 5451,
    "neteaseFav": "999+"
  },
  "2085836770": {
    "neteaseCmt": 27,
    "biliPlay": 2896,
    "neteaseFav": "999+"
  },
  "2085836771": {
    "neteaseCmt": 58,
    "biliPlay": 2387,
    "neteaseFav": "999+"
  },
  "2085836772": {
    "neteaseCmt": 32,
    "biliPlay": 2043,
    "neteaseFav": "999+"
  },
  "2085836773": {
    "neteaseCmt": 1453,
    "biliPlay": 89305,
    "neteaseFav": "1w+"
  },
  "2085836774": {
    "neteaseCmt": 622,
    "biliPlay": 31094,
    "neteaseFav": "1w+"
  },
  "2085836775": {
    "neteaseCmt": 370,
    "biliPlay": 16537,
    "neteaseFav": "1w+"
  },
  "2097222970": {
    "neteaseCmt": 1289,
    "biliPlay": 10502310,
    "neteaseFav": "10w+"
  },
  "2100332422": {
    "neteaseCmt": 179,
    "biliPlay": 31398,
    "neteaseFav": "1w+"
  },
  "2100334024": {
    "neteaseCmt": 10114,
    "biliPlay": 74127,
    "neteaseFav": "10w+"
  },
  "2106464965": {
    "neteaseCmt": 260,
    "biliPlay": 6089370,
    "neteaseFav": "999+"
  },
  "2116862929": {
    "neteaseCmt": 307,
    "biliPlay": 6225,
    "neteaseFav": "1w+"
  },
  "2116862930": {
    "neteaseCmt": 78,
    "biliPlay": 2693,
    "neteaseFav": "999+"
  },
  "2116862931": {
    "neteaseCmt": 197,
    "biliPlay": 3826,
    "neteaseFav": "999+"
  },
  "2116862932": {
    "neteaseCmt": 66,
    "biliPlay": 1577,
    "neteaseFav": "999+"
  },
  "2116862933": {
    "neteaseCmt": 261,
    "biliPlay": 3083,
    "neteaseFav": "999+"
  },
  "2116862934": {
    "neteaseCmt": 311,
    "biliPlay": 2863,
    "neteaseFav": "999+"
  },
  "2116862935": {
    "neteaseCmt": 84,
    "biliPlay": 1720,
    "neteaseFav": "999+"
  },
  "2116862936": {
    "neteaseCmt": 82,
    "biliPlay": 2201,
    "neteaseFav": "999+"
  },
  "2116862937": {
    "neteaseCmt": 294,
    "biliPlay": 4607,
    "neteaseFav": "1w+"
  },
  "2116862938": {
    "neteaseCmt": 172,
    "biliPlay": 2356,
    "neteaseFav": "999+"
  },
  "2116862939": {
    "neteaseCmt": 127,
    "biliPlay": 2492,
    "neteaseFav": "999+"
  },
  "2116862940": {
    "neteaseCmt": 772,
    "biliPlay": 19669,
    "neteaseFav": "1w+"
  },
  "2116862941": {
    "neteaseCmt": 798,
    "biliPlay": 790,
    "neteaseFav": "1w+"
  },
  "2116862942": {
    "neteaseCmt": 256,
    "biliPlay": 4504,
    "neteaseFav": "1w+"
  },
  "2116862943": {
    "neteaseCmt": 1970,
    "biliPlay": 11913,
    "neteaseFav": "10w+"
  },
  "2116865668": {
    "neteaseCmt": 2364,
    "biliPlay": 19339,
    "neteaseFav": "1w+"
  },
  "2116865669": {
    "neteaseCmt": 503,
    "biliPlay": 8256,
    "neteaseFav": "1w+"
  },
  "2116865670": {
    "neteaseCmt": 535,
    "biliPlay": 9715,
    "neteaseFav": "1w+"
  },
  "2116865671": {
    "neteaseCmt": 1111,
    "biliPlay": 11661,
    "neteaseFav": "1w+"
  },
  "2116865672": {
    "neteaseCmt": 292,
    "biliPlay": 2434,
    "neteaseFav": "999+"
  },
  "2116865673": {
    "neteaseCmt": 108,
    "biliPlay": 1845,
    "neteaseFav": "999+"
  },
  "2116865674": {
    "neteaseCmt": 369,
    "biliPlay": 2694,
    "neteaseFav": "1w+"
  },
  "2116865675": {
    "neteaseCmt": 285,
    "biliPlay": 2009,
    "neteaseFav": "999+"
  },
  "2116865676": {
    "neteaseCmt": 151,
    "biliPlay": 202,
    "neteaseFav": "999+"
  },
  "2116865677": {
    "neteaseCmt": 99,
    "biliPlay": 2189,
    "neteaseFav": "999+"
  },
  "2116865678": {
    "neteaseCmt": 288,
    "biliPlay": 5967,
    "neteaseFav": "1w+"
  },
  "2120088593": {
    "neteaseCmt": 528,
    "biliPlay": 1684407,
    "neteaseFav": "1w+"
  },
  "2130083946": {
    "neteaseCmt": 145,
    "biliPlay": 9391,
    "neteaseFav": "1w+"
  },
  "2130083947": {
    "neteaseCmt": 132,
    "biliPlay": 3431,
    "neteaseFav": "999+"
  },
  "2130083948": {
    "neteaseCmt": 117,
    "biliPlay": 4778,
    "neteaseFav": "999+"
  },
  "2130083949": {
    "neteaseCmt": 150,
    "biliPlay": 3133,
    "neteaseFav": "999+"
  },
  "2130083950": {
    "neteaseCmt": 413,
    "biliPlay": 16129,
    "neteaseFav": "999+"
  },
  "2130083951": {
    "neteaseCmt": 104,
    "biliPlay": 3521,
    "neteaseFav": "999+"
  },
  "2130083952": {
    "neteaseCmt": 42,
    "biliPlay": 2076,
    "neteaseFav": "999+"
  },
  "2130083953": {
    "neteaseCmt": 117,
    "biliPlay": 741,
    "neteaseFav": "999+"
  },
  "2130083954": {
    "neteaseCmt": 85,
    "biliPlay": 1971,
    "neteaseFav": "999+"
  },
  "2130083955": {
    "neteaseCmt": 258,
    "biliPlay": 10491,
    "neteaseFav": "999+"
  },
  "2130083956": {
    "neteaseCmt": 159,
    "biliPlay": 12946,
    "neteaseFav": "1w+"
  },
  "2130083957": {
    "neteaseCmt": 137,
    "biliPlay": 597,
    "neteaseFav": "999+"
  },
  "2130083958": {
    "neteaseCmt": 233,
    "biliPlay": 67,
    "neteaseFav": "1w+"
  },
  "2130083959": {
    "neteaseCmt": 310,
    "biliPlay": 11706,
    "neteaseFav": "1w+"
  },
  "2130083960": {
    "neteaseCmt": 1412,
    "biliPlay": 227992,
    "neteaseFav": "1w+"
  },
  "2130083961": {
    "neteaseCmt": 136,
    "biliPlay": 16475,
    "neteaseFav": "999+"
  },
  "2130083962": {
    "neteaseCmt": 197,
    "biliPlay": 3443,
    "neteaseFav": "999+"
  },
  "2130083963": {
    "neteaseCmt": 78,
    "biliPlay": 3581,
    "neteaseFav": "999+"
  },
  "2130083964": {
    "neteaseCmt": 192,
    "biliPlay": 4628,
    "neteaseFav": "999+"
  },
  "2130083965": {
    "neteaseCmt": 75,
    "biliPlay": 2503,
    "neteaseFav": "999+"
  },
  "2130083966": {
    "neteaseCmt": 51,
    "biliPlay": 2020,
    "neteaseFav": "999+"
  },
  "2130083967": {
    "neteaseCmt": 46,
    "biliPlay": 7,
    "neteaseFav": "999+"
  },
  "2130083968": {
    "neteaseCmt": 24,
    "biliPlay": 1118,
    "neteaseFav": "999+"
  },
  "2130083969": {
    "neteaseCmt": 139,
    "biliPlay": 526309,
    "neteaseFav": "999+"
  },
  "2130083970": {
    "neteaseCmt": 74,
    "biliPlay": 3144,
    "neteaseFav": "999+"
  },
  "2130083971": {
    "neteaseCmt": 38,
    "biliPlay": 1445,
    "neteaseFav": "999+"
  },
  "2130083972": {
    "neteaseCmt": 28,
    "biliPlay": 1588,
    "neteaseFav": "999+"
  },
  "2130083973": {
    "neteaseCmt": 20,
    "biliPlay": 1496,
    "neteaseFav": "999+"
  },
  "2130083974": {
    "neteaseCmt": 66,
    "biliPlay": 1537,
    "neteaseFav": "999+"
  },
  "2130083975": {
    "neteaseCmt": 36,
    "biliPlay": 1203,
    "neteaseFav": "999+"
  },
  "2130083976": {
    "neteaseCmt": 77,
    "biliPlay": 1946,
    "neteaseFav": "999+"
  },
  "2130083977": {
    "neteaseCmt": 11,
    "biliPlay": 1167,
    "neteaseFav": "999+"
  },
  "2130083978": {
    "neteaseCmt": 393,
    "biliPlay": 5846,
    "neteaseFav": "1w+"
  },
  "2130084890": {
    "neteaseCmt": 665,
    "biliPlay": 15487,
    "neteaseFav": "1w+"
  },
  "2130084891": {
    "neteaseCmt": 178,
    "biliPlay": 4270,
    "neteaseFav": "999+"
  },
  "2130084892": {
    "neteaseCmt": 45,
    "biliPlay": 2429,
    "neteaseFav": "999+"
  },
  "2130084893": {
    "neteaseCmt": 321,
    "biliPlay": 1523,
    "neteaseFav": "999+"
  },
  "2130084894": {
    "neteaseCmt": 76,
    "biliPlay": 2683,
    "neteaseFav": "999+"
  },
  "2130084895": {
    "neteaseCmt": 55,
    "biliPlay": 1818,
    "neteaseFav": "999+"
  },
  "2130084896": {
    "neteaseCmt": 68,
    "biliPlay": 1905,
    "neteaseFav": "999+"
  },
  "2130084897": {
    "neteaseCmt": 229,
    "biliPlay": 6535,
    "neteaseFav": "999+"
  },
  "2130084898": {
    "neteaseCmt": 24,
    "biliPlay": 1403,
    "neteaseFav": "999+"
  },
  "2130084899": {
    "neteaseCmt": 53,
    "biliPlay": 1609,
    "neteaseFav": "999+"
  },
  "2130084900": {
    "neteaseCmt": 63,
    "biliPlay": 1281,
    "neteaseFav": "999+"
  },
  "2130084901": {
    "neteaseCmt": 24,
    "biliPlay": 1114,
    "neteaseFav": "999+"
  },
  "2130084902": {
    "neteaseCmt": 72,
    "biliPlay": 2058,
    "neteaseFav": "999+"
  },
  "2130084903": {
    "neteaseCmt": 116,
    "biliPlay": 4791,
    "neteaseFav": "999+"
  },
  "2130084904": {
    "neteaseCmt": 124,
    "biliPlay": 4132,
    "neteaseFav": "999+"
  },
  "2130084905": {
    "neteaseCmt": 116,
    "biliPlay": 5684,
    "neteaseFav": "999+"
  },
  "2130084906": {
    "neteaseCmt": 123,
    "biliPlay": 5317,
    "neteaseFav": "999+"
  },
  "2130084907": {
    "neteaseCmt": 110,
    "biliPlay": 5774,
    "neteaseFav": "999+"
  },
  "2130084908": {
    "neteaseCmt": 33,
    "biliPlay": 1634,
    "neteaseFav": "999+"
  },
  "2130084909": {
    "neteaseCmt": 22,
    "biliPlay": 1262,
    "neteaseFav": "999+"
  },
  "2130084910": {
    "neteaseCmt": 14,
    "biliPlay": 1110,
    "neteaseFav": "999+"
  },
  "2130084911": {
    "neteaseCmt": 31,
    "biliPlay": 1268,
    "neteaseFav": "999+"
  },
  "2130084912": {
    "neteaseCmt": 10,
    "biliPlay": 988,
    "neteaseFav": "999+"
  },
  "2130084913": {
    "neteaseCmt": 95,
    "biliPlay": 2953,
    "neteaseFav": "999+"
  },
  "2130084914": {
    "neteaseCmt": 85,
    "biliPlay": 2706,
    "neteaseFav": "999+"
  },
  "2130084915": {
    "neteaseCmt": 27,
    "biliPlay": 1155,
    "neteaseFav": "999+"
  },
  "2130084916": {
    "neteaseCmt": 120,
    "biliPlay": 4550,
    "neteaseFav": "999+"
  },
  "2130084917": {
    "neteaseCmt": 46,
    "biliPlay": 1455,
    "neteaseFav": "999+"
  },
  "2130084918": {
    "neteaseCmt": 96,
    "biliPlay": 2817,
    "neteaseFav": "999+"
  },
  "2130084919": {
    "neteaseCmt": 76,
    "biliPlay": 2409,
    "neteaseFav": "999+"
  },
  "2130084920": {
    "neteaseCmt": 33,
    "biliPlay": 1501,
    "neteaseFav": "999+"
  },
  "2130084921": {
    "neteaseCmt": 101,
    "biliPlay": 5547,
    "neteaseFav": "999+"
  },
  "2130084922": {
    "neteaseCmt": 26,
    "biliPlay": 67,
    "neteaseFav": "999+"
  },
  "2130084923": {
    "neteaseCmt": 49,
    "biliPlay": 1117,
    "neteaseFav": "999+"
  },
  "2130084924": {
    "neteaseCmt": 914,
    "biliPlay": 8458,
    "neteaseFav": "1w+"
  },
  "2130942566": {
    "neteaseCmt": 91,
    "biliPlay": 1274,
    "neteaseFav": "999+"
  },
  "2140118319": {
    "neteaseCmt": 185,
    "biliPlay": 9054,
    "neteaseFav": "1w+"
  },
  "2140118320": {
    "neteaseCmt": 246,
    "biliPlay": 14482,
    "neteaseFav": "1w+"
  },
  "2140118321": {
    "neteaseCmt": 206,
    "biliPlay": 7401,
    "neteaseFav": "1w+"
  },
  "2140118322": {
    "neteaseCmt": 278,
    "biliPlay": 8169,
    "neteaseFav": "1w+"
  },
  "2140118323": {
    "neteaseCmt": 128,
    "biliPlay": 3991,
    "neteaseFav": "999+"
  },
  "2140118324": {
    "neteaseCmt": 167,
    "biliPlay": 3494,
    "neteaseFav": "999+"
  },
  "2140118325": {
    "neteaseCmt": 43,
    "biliPlay": 2266,
    "neteaseFav": "999+"
  },
  "2140118326": {
    "neteaseCmt": 134,
    "biliPlay": 2975,
    "neteaseFav": "999+"
  },
  "2140118327": {
    "neteaseCmt": 80,
    "biliPlay": 13067,
    "neteaseFav": "999+"
  },
  "2140118328": {
    "neteaseCmt": 169,
    "biliPlay": 624,
    "neteaseFav": "1w+"
  },
  "2140118329": {
    "neteaseCmt": 317,
    "biliPlay": 7647,
    "neteaseFav": "1w+"
  },
  "2140118330": {
    "neteaseCmt": 85,
    "biliPlay": 3909,
    "neteaseFav": "999+"
  },
  "2140118331": {
    "neteaseCmt": 164,
    "biliPlay": 4789,
    "neteaseFav": "1w+"
  },
  "2140118332": {
    "neteaseCmt": 117,
    "biliPlay": 3060,
    "neteaseFav": "999+"
  },
  "2140118333": {
    "neteaseCmt": 146,
    "biliPlay": 1390867,
    "neteaseFav": "999+"
  },
  "2140118334": {
    "neteaseCmt": 103,
    "biliPlay": 2471,
    "neteaseFav": "999+"
  },
  "2140118335": {
    "neteaseCmt": 168,
    "biliPlay": 1669,
    "neteaseFav": "999+"
  },
  "2140118336": {
    "neteaseCmt": 120,
    "biliPlay": 4296,
    "neteaseFav": "999+"
  },
  "2140118337": {
    "neteaseCmt": 202,
    "biliPlay": 5081,
    "neteaseFav": "1w+"
  },
  "2140118338": {
    "neteaseCmt": 61,
    "biliPlay": 2099,
    "neteaseFav": "999+"
  },
  "2140118339": {
    "neteaseCmt": 64,
    "biliPlay": 1438,
    "neteaseFav": "999+"
  },
  "2140118340": {
    "neteaseCmt": 50,
    "biliPlay": 631,
    "neteaseFav": "999+"
  },
  "2140118341": {
    "neteaseCmt": 50,
    "biliPlay": 2058,
    "neteaseFav": "999+"
  },
  "2140118342": {
    "neteaseCmt": 84,
    "biliPlay": 3245,
    "neteaseFav": "999+"
  },
  "2140118343": {
    "neteaseCmt": 44,
    "biliPlay": 1453,
    "neteaseFav": "999+"
  },
  "2140118344": {
    "neteaseCmt": 403,
    "biliPlay": 7747,
    "neteaseFav": "1w+"
  },
  "2140118345": {
    "neteaseCmt": 631,
    "biliPlay": 6723,
    "neteaseFav": "1w+"
  },
  "2140118346": {
    "neteaseCmt": 245,
    "biliPlay": 3543,
    "neteaseFav": "999+"
  },
  "2140118664": {
    "neteaseCmt": 915,
    "biliPlay": 1724,
    "neteaseFav": "1w+"
  },
  "2140118665": {
    "neteaseCmt": 357,
    "biliPlay": 12821,
    "neteaseFav": "1w+"
  },
  "2140118666": {
    "neteaseCmt": 534,
    "biliPlay": 13928,
    "neteaseFav": "1w+"
  },
  "2140118667": {
    "neteaseCmt": 213,
    "biliPlay": 7504,
    "neteaseFav": "1w+"
  },
  "2140118668": {
    "neteaseCmt": 142,
    "biliPlay": 3769,
    "neteaseFav": "999+"
  },
  "2140118669": {
    "neteaseCmt": 160,
    "biliPlay": 11918,
    "neteaseFav": "999+"
  },
  "2140118670": {
    "neteaseCmt": 220,
    "biliPlay": 4524,
    "neteaseFav": "999+"
  },
  "2140118671": {
    "neteaseCmt": 69,
    "biliPlay": 2042,
    "neteaseFav": "999+"
  },
  "2140118672": {
    "neteaseCmt": 336,
    "biliPlay": 14954,
    "neteaseFav": "1w+"
  },
  "2140118673": {
    "neteaseCmt": 257,
    "biliPlay": 9623,
    "neteaseFav": "999+"
  },
  "2140118674": {
    "neteaseCmt": 149,
    "biliPlay": 2217,
    "neteaseFav": "999+"
  },
  "2140118675": {
    "neteaseCmt": 175,
    "biliPlay": 6356,
    "neteaseFav": "999+"
  },
  "2140118676": {
    "neteaseCmt": 135,
    "biliPlay": 5909,
    "neteaseFav": "999+"
  },
  "2140118677": {
    "neteaseCmt": 42,
    "biliPlay": 2218,
    "neteaseFav": "999+"
  },
  "2140118678": {
    "neteaseCmt": 956,
    "biliPlay": 8933,
    "neteaseFav": "1w+"
  },
  "2140118679": {
    "neteaseCmt": 58,
    "biliPlay": 2026,
    "neteaseFav": "999+"
  },
  "2140118680": {
    "neteaseCmt": 73,
    "biliPlay": 2766,
    "neteaseFav": "999+"
  },
  "2140118681": {
    "neteaseCmt": 28,
    "biliPlay": 2023,
    "neteaseFav": "999+"
  },
  "2140118682": {
    "neteaseCmt": 98,
    "biliPlay": 2418,
    "neteaseFav": "999+"
  },
  "2140118683": {
    "neteaseCmt": 165,
    "biliPlay": 5252,
    "neteaseFav": "999+"
  },
  "2140118684": {
    "neteaseCmt": 19,
    "biliPlay": 1463,
    "neteaseFav": "999+"
  },
  "2140118685": {
    "neteaseCmt": 68,
    "biliPlay": 2740,
    "neteaseFav": "999+"
  },
  "2140118686": {
    "neteaseCmt": 98,
    "biliPlay": 2281,
    "neteaseFav": "999+"
  },
  "2140118687": {
    "neteaseCmt": 109,
    "biliPlay": 3471,
    "neteaseFav": "999+"
  },
  "2140118688": {
    "neteaseCmt": 47,
    "biliPlay": 1863,
    "neteaseFav": "999+"
  },
  "2140118689": {
    "neteaseCmt": 96,
    "biliPlay": 2250,
    "neteaseFav": "999+"
  },
  "2147126709": {
    "neteaseCmt": 108,
    "biliPlay": 4701951,
    "neteaseFav": "999+"
  },
  "2147139570": {
    "neteaseCmt": 55,
    "biliPlay": 74250,
    "neteaseFav": "999+"
  },
  "2147140935": {
    "neteaseCmt": 3148,
    "biliPlay": 2119,
    "neteaseFav": "10w+"
  },
  "2156623358": {
    "neteaseCmt": 145,
    "biliPlay": 3304,
    "neteaseFav": "999+"
  },
  "2156623359": {
    "neteaseCmt": 83,
    "biliPlay": 2608,
    "neteaseFav": "999+"
  },
  "2156623360": {
    "neteaseCmt": 76,
    "biliPlay": 1057,
    "neteaseFav": "999+"
  },
  "2156623361": {
    "neteaseCmt": 37,
    "biliPlay": 1348,
    "neteaseFav": "999+"
  },
  "2156623362": {
    "neteaseCmt": 128,
    "biliPlay": 2307,
    "neteaseFav": "999+"
  },
  "2156623363": {
    "neteaseCmt": 40,
    "biliPlay": 1333,
    "neteaseFav": "999+"
  },
  "2156623364": {
    "neteaseCmt": 30,
    "biliPlay": 959,
    "neteaseFav": "999+"
  },
  "2156623365": {
    "neteaseCmt": 34,
    "biliPlay": 1124,
    "neteaseFav": "999+"
  },
  "2156623366": {
    "neteaseCmt": 171,
    "biliPlay": 5586,
    "neteaseFav": "999+"
  },
  "2156623367": {
    "neteaseCmt": 121,
    "biliPlay": 5839,
    "neteaseFav": "999+"
  },
  "2156623368": {
    "neteaseCmt": 35,
    "biliPlay": 1822,
    "neteaseFav": "999+"
  },
  "2156623369": {
    "neteaseCmt": 54,
    "biliPlay": 2780,
    "neteaseFav": "999+"
  },
  "2156623370": {
    "neteaseCmt": 220,
    "biliPlay": 6301,
    "neteaseFav": "999+"
  },
  "2156623371": {
    "neteaseCmt": 64,
    "biliPlay": 2058,
    "neteaseFav": "999+"
  },
  "2156623372": {
    "neteaseCmt": 314,
    "biliPlay": 12492,
    "neteaseFav": "1w+"
  },
  "2156623373": {
    "neteaseCmt": 31,
    "biliPlay": 1722,
    "neteaseFav": "999+"
  },
  "2156623374": {
    "neteaseCmt": 33,
    "biliPlay": 2009,
    "neteaseFav": "999+"
  },
  "2156623375": {
    "neteaseCmt": 52,
    "biliPlay": 1990,
    "neteaseFav": "999+"
  },
  "2156623376": {
    "neteaseCmt": 100,
    "biliPlay": 3730,
    "neteaseFav": "999+"
  },
  "2156623377": {
    "neteaseCmt": 476,
    "biliPlay": 14298,
    "neteaseFav": "1w+"
  },
  "2156623378": {
    "neteaseCmt": 30,
    "biliPlay": 2487,
    "neteaseFav": "999+"
  },
  "2156624890": {
    "neteaseCmt": 351,
    "biliPlay": 6194,
    "neteaseFav": "1w+"
  },
  "2156624891": {
    "neteaseCmt": 139,
    "biliPlay": 2807,
    "neteaseFav": "999+"
  },
  "2156624892": {
    "neteaseCmt": 131,
    "biliPlay": 2717,
    "neteaseFav": "999+"
  },
  "2156624893": {
    "neteaseCmt": 95,
    "biliPlay": 1937,
    "neteaseFav": "999+"
  },
  "2156624894": {
    "neteaseCmt": 57,
    "biliPlay": 1885,
    "neteaseFav": "999+"
  },
  "2156624895": {
    "neteaseCmt": 77,
    "biliPlay": 2153,
    "neteaseFav": "999+"
  },
  "2156624896": {
    "neteaseCmt": 53,
    "biliPlay": 1445,
    "neteaseFav": "999+"
  },
  "2156624897": {
    "neteaseCmt": 156,
    "biliPlay": 96134,
    "neteaseFav": "999+"
  },
  "2156624898": {
    "neteaseCmt": 42,
    "biliPlay": 1405,
    "neteaseFav": "999+"
  },
  "2156624899": {
    "neteaseCmt": 48,
    "biliPlay": 2603,
    "neteaseFav": "999+"
  },
  "2156624900": {
    "neteaseCmt": 13,
    "biliPlay": 1180,
    "neteaseFav": "999+"
  },
  "2156624901": {
    "neteaseCmt": 186,
    "biliPlay": 6121,
    "neteaseFav": "1w+"
  },
  "2156624902": {
    "neteaseCmt": 360,
    "biliPlay": 15005,
    "neteaseFav": "1w+"
  },
  "2156624903": {
    "neteaseCmt": 81,
    "biliPlay": 3911,
    "neteaseFav": "999+"
  },
  "2156624904": {
    "neteaseCmt": 49,
    "biliPlay": 2282,
    "neteaseFav": "999+"
  },
  "2156624905": {
    "neteaseCmt": 63,
    "biliPlay": 2215,
    "neteaseFav": "999+"
  },
  "2156624906": {
    "neteaseCmt": 279,
    "biliPlay": 6249,
    "neteaseFav": "1w+"
  },
  "2156624907": {
    "neteaseCmt": 865,
    "biliPlay": 850,
    "neteaseFav": "1w+"
  },
  "2160839608": {
    "neteaseCmt": 69,
    "biliPlay": 1323,
    "neteaseFav": "999+"
  },
  "2160850755": {
    "neteaseCmt": 5186,
    "biliPlay": 8474794,
    "neteaseFav": "10w+"
  },
  "2160850756": {
    "neteaseCmt": 210,
    "biliPlay": 8474794,
    "neteaseFav": "999+"
  },
  "2604634945": {
    "neteaseCmt": 373,
    "biliPlay": 261334,
    "neteaseFav": "1w+"
  },
  "2613482855": {
    "neteaseCmt": 115,
    "biliPlay": 3366,
    "neteaseFav": "999+"
  },
  "2613482856": {
    "neteaseCmt": 144,
    "biliPlay": 2171,
    "neteaseFav": "999+"
  },
  "2613482857": {
    "neteaseCmt": 84,
    "biliPlay": 2211,
    "neteaseFav": "999+"
  },
  "2613482858": {
    "neteaseCmt": 55,
    "biliPlay": 1850,
    "neteaseFav": "999+"
  },
  "2613482859": {
    "neteaseCmt": 136,
    "biliPlay": 3282,
    "neteaseFav": "999+"
  },
  "2613482860": {
    "neteaseCmt": 55,
    "biliPlay": 17025,
    "neteaseFav": "999+"
  },
  "2613482861": {
    "neteaseCmt": 93,
    "biliPlay": 2190,
    "neteaseFav": "999+"
  },
  "2613482862": {
    "neteaseCmt": 108,
    "biliPlay": 26397,
    "neteaseFav": "999+"
  },
  "2613482863": {
    "neteaseCmt": 139,
    "biliPlay": 4110,
    "neteaseFav": "999+"
  },
  "2613482864": {
    "neteaseCmt": 146,
    "biliPlay": 2569,
    "neteaseFav": "999+"
  },
  "2613482865": {
    "neteaseCmt": 86,
    "biliPlay": 2369,
    "neteaseFav": "999+"
  },
  "2613482866": {
    "neteaseCmt": 102,
    "biliPlay": 2307,
    "neteaseFav": "999+"
  },
  "2613482867": {
    "neteaseCmt": 25,
    "biliPlay": 1613,
    "neteaseFav": "999+"
  },
  "2613482868": {
    "neteaseCmt": 57,
    "biliPlay": 1493,
    "neteaseFav": "999+"
  },
  "2613482869": {
    "neteaseCmt": 23,
    "biliPlay": 2523,
    "neteaseFav": "999+"
  },
  "2613482870": {
    "neteaseCmt": 59,
    "biliPlay": 1177,
    "neteaseFav": "999+"
  },
  "2613482871": {
    "neteaseCmt": 38,
    "biliPlay": 1936,
    "neteaseFav": "999+"
  },
  "2613482872": {
    "neteaseCmt": 11,
    "biliPlay": 686,
    "neteaseFav": "999+"
  },
  "2613482873": {
    "neteaseCmt": 19,
    "biliPlay": 2199,
    "neteaseFav": "999+"
  },
  "2613482874": {
    "neteaseCmt": 29,
    "biliPlay": 1120,
    "neteaseFav": "999+"
  },
  "2613482875": {
    "neteaseCmt": 484,
    "biliPlay": 1948,
    "neteaseFav": "1w+"
  },
  "2613482876": {
    "neteaseCmt": 45,
    "biliPlay": 226,
    "neteaseFav": "999+"
  },
  "2613482877": {
    "neteaseCmt": 157,
    "biliPlay": 355,
    "neteaseFav": "999+"
  },
  "2613482878": {
    "neteaseCmt": 48,
    "biliPlay": 1424,
    "neteaseFav": "999+"
  },
  "2613482879": {
    "neteaseCmt": 18,
    "biliPlay": 706,
    "neteaseFav": "999+"
  },
  "2613482880": {
    "neteaseCmt": 24,
    "biliPlay": 767,
    "neteaseFav": "999+"
  },
  "2613482881": {
    "neteaseCmt": 20,
    "biliPlay": 791,
    "neteaseFav": "999+"
  },
  "2613482882": {
    "neteaseCmt": 149,
    "biliPlay": 1722,
    "neteaseFav": "999+"
  },
  "2613482883": {
    "neteaseCmt": 69,
    "biliPlay": 1060,
    "neteaseFav": "999+"
  },
  "2613482884": {
    "neteaseCmt": 37,
    "biliPlay": 884,
    "neteaseFav": "999+"
  },
  "2613482885": {
    "neteaseCmt": 127,
    "biliPlay": 2803,
    "neteaseFav": "999+"
  },
  "2613482886": {
    "neteaseCmt": 176,
    "biliPlay": 8779185,
    "neteaseFav": "1w+"
  },
  "2613482887": {
    "neteaseCmt": 77,
    "biliPlay": 1872,
    "neteaseFav": "999+"
  },
  "2613482888": {
    "neteaseCmt": 222,
    "biliPlay": 3976,
    "neteaseFav": "999+"
  },
  "2613484725": {
    "neteaseCmt": 895,
    "biliPlay": 163,
    "neteaseFav": "1w+"
  },
  "2613484726": {
    "neteaseCmt": 162,
    "biliPlay": 5062,
    "neteaseFav": "999+"
  },
  "2613484727": {
    "neteaseCmt": 171,
    "biliPlay": 3329,
    "neteaseFav": "346"
  },
  "2613484728": {
    "neteaseCmt": 285,
    "biliPlay": 5786,
    "neteaseFav": "1w+"
  },
  "2613484729": {
    "neteaseCmt": 1834,
    "biliPlay": 375922,
    "neteaseFav": "10w+"
  },
  "2613484730": {
    "neteaseCmt": 67,
    "biliPlay": 2387,
    "neteaseFav": "999+"
  },
  "2613484731": {
    "neteaseCmt": 217,
    "biliPlay": 5417,
    "neteaseFav": "999+"
  },
  "2613484732": {
    "neteaseCmt": 65,
    "biliPlay": 1403,
    "neteaseFav": "999+"
  },
  "2613484733": {
    "neteaseCmt": 273,
    "biliPlay": 159021,
    "neteaseFav": "999+"
  },
  "2613484734": {
    "neteaseCmt": 45,
    "biliPlay": 1640,
    "neteaseFav": "999+"
  },
  "2613484735": {
    "neteaseCmt": 108,
    "biliPlay": 2058,
    "neteaseFav": "999+"
  },
  "2613484736": {
    "neteaseCmt": 293,
    "biliPlay": 12650,
    "neteaseFav": "1w+"
  },
  "2613484737": {
    "neteaseCmt": 71,
    "biliPlay": 2038,
    "neteaseFav": "999+"
  },
  "2613484738": {
    "neteaseCmt": 229,
    "biliPlay": 8569,
    "neteaseFav": "1w+"
  },
  "2613484739": {
    "neteaseCmt": 24,
    "biliPlay": 1003,
    "neteaseFav": "999+"
  },
  "2613484740": {
    "neteaseCmt": 62,
    "biliPlay": 1229,
    "neteaseFav": "999+"
  },
  "2613484741": {
    "neteaseCmt": 58,
    "biliPlay": 1278,
    "neteaseFav": "999+"
  },
  "2613484742": {
    "neteaseCmt": 1034,
    "biliPlay": 9568,
    "neteaseFav": "1w+"
  },
  "2613484743": {
    "neteaseCmt": 48,
    "biliPlay": 1084,
    "neteaseFav": "999+"
  },
  "2613484744": {
    "neteaseCmt": 263,
    "biliPlay": 7191,
    "neteaseFav": "1w+"
  },
  "2613484745": {
    "neteaseCmt": 18,
    "biliPlay": 700,
    "neteaseFav": "999+"
  },
  "2613484746": {
    "neteaseCmt": 37,
    "biliPlay": 1473,
    "neteaseFav": "999+"
  },
  "2613484747": {
    "neteaseCmt": 216,
    "biliPlay": 4973,
    "neteaseFav": "1w+"
  },
  "2613484748": {
    "neteaseCmt": 41,
    "biliPlay": 929,
    "neteaseFav": "999+"
  },
  "2613484749": {
    "neteaseCmt": 67,
    "biliPlay": 1774,
    "neteaseFav": "999+"
  },
  "2613484750": {
    "neteaseCmt": 74,
    "biliPlay": 741,
    "neteaseFav": "999+"
  },
  "2613484751": {
    "neteaseCmt": 21,
    "biliPlay": 907,
    "neteaseFav": "999+"
  },
  "2613484752": {
    "neteaseCmt": 57,
    "biliPlay": 7413,
    "neteaseFav": "999+"
  },
  "2613484753": {
    "neteaseCmt": 73,
    "biliPlay": 2426,
    "neteaseFav": "999+"
  },
  "2613484754": {
    "neteaseCmt": 31,
    "biliPlay": 992,
    "neteaseFav": "999+"
  },
  "2613484755": {
    "neteaseCmt": 68,
    "biliPlay": 1582,
    "neteaseFav": "999+"
  },
  "2613484756": {
    "neteaseCmt": 162,
    "biliPlay": 4939,
    "neteaseFav": "999+"
  },
  "2613484757": {
    "neteaseCmt": 199,
    "biliPlay": 3015,
    "neteaseFav": "999+"
  },
  "2619160085": {
    "neteaseCmt": 150,
    "biliPlay": 107,
    "neteaseFav": "999+"
  },
  "2631278498": {
    "neteaseCmt": 107,
    "biliPlay": 5036930,
    "neteaseFav": "999+"
  },
  "2631333977": {
    "neteaseCmt": 6668,
    "biliPlay": 10785517,
    "neteaseFav": "10w+"
  },
  "2631336272": {
    "neteaseCmt": 468,
    "biliPlay": 13360,
    "neteaseFav": "1w+"
  },
  "2631336273": {
    "neteaseCmt": 653,
    "biliPlay": 398,
    "neteaseFav": "1w+"
  },
  "2631336274": {
    "neteaseCmt": 23,
    "biliPlay": 886,
    "neteaseFav": "999+"
  },
  "2631336275": {
    "neteaseCmt": 27,
    "biliPlay": 1150,
    "neteaseFav": "999+"
  },
  "2631336276": {
    "neteaseCmt": 18,
    "biliPlay": 1303,
    "neteaseFav": "926"
  },
  "2631336277": {
    "neteaseCmt": 12,
    "biliPlay": 471,
    "neteaseFav": "739"
  },
  "2631336278": {
    "neteaseCmt": 11,
    "biliPlay": 617,
    "neteaseFav": "775"
  },
  "2635291840": {
    "neteaseCmt": 171,
    "biliPlay": 4608,
    "neteaseFav": "999+"
  },
  "2635291841": {
    "neteaseCmt": 87,
    "biliPlay": 91,
    "neteaseFav": "999+"
  },
  "2635291842": {
    "neteaseCmt": 107,
    "biliPlay": 3143,
    "neteaseFav": "999+"
  },
  "2635291843": {
    "neteaseCmt": 66,
    "biliPlay": 2739,
    "neteaseFav": "999+"
  },
  "2635291844": {
    "neteaseCmt": 77,
    "biliPlay": 4669,
    "neteaseFav": "999+"
  },
  "2635291845": {
    "neteaseCmt": 175,
    "biliPlay": 4671,
    "neteaseFav": "999+"
  },
  "2635291846": {
    "neteaseCmt": 148,
    "biliPlay": 5267,
    "neteaseFav": "999+"
  },
  "2635291847": {
    "neteaseCmt": 139,
    "biliPlay": 6565,
    "neteaseFav": "999+"
  },
  "2635291848": {
    "neteaseCmt": 320,
    "biliPlay": 5765,
    "neteaseFav": "1w+"
  },
  "2635291849": {
    "neteaseCmt": 89,
    "biliPlay": 2941,
    "neteaseFav": "999+"
  },
  "2635291850": {
    "neteaseCmt": 65,
    "biliPlay": 2013,
    "neteaseFav": "999+"
  },
  "2635291851": {
    "neteaseCmt": 208,
    "biliPlay": 6097,
    "neteaseFav": "1w+"
  },
  "2635291852": {
    "neteaseCmt": 60,
    "biliPlay": 4471,
    "neteaseFav": "999+"
  },
  "2635291853": {
    "neteaseCmt": 84,
    "biliPlay": 2101,
    "neteaseFav": "999+"
  },
  "2635291854": {
    "neteaseCmt": 48,
    "biliPlay": 1512,
    "neteaseFav": "999+"
  },
  "2635291855": {
    "neteaseCmt": 141,
    "biliPlay": 3706,
    "neteaseFav": "999+"
  },
  "2635291856": {
    "neteaseCmt": 62,
    "biliPlay": 1874,
    "neteaseFav": "999+"
  },
  "2635291857": {
    "neteaseCmt": 877,
    "biliPlay": 20144,
    "neteaseFav": "1w+"
  },
  "2635291858": {
    "neteaseCmt": 222,
    "biliPlay": 11389,
    "neteaseFav": "1w+"
  },
  "2635291859": {
    "neteaseCmt": 71,
    "biliPlay": 4613,
    "neteaseFav": "999+"
  },
  "2635291860": {
    "neteaseCmt": 80,
    "biliPlay": 4840,
    "neteaseFav": "999+"
  },
  "2635291861": {
    "neteaseCmt": 40,
    "biliPlay": 3356,
    "neteaseFav": "999+"
  },
  "2635291862": {
    "neteaseCmt": 490,
    "biliPlay": 131638,
    "neteaseFav": "1w+"
  },
  "2635291863": {
    "neteaseCmt": 41,
    "biliPlay": 3681,
    "neteaseFav": "999+"
  },
  "2635291864": {
    "neteaseCmt": 35,
    "biliPlay": 2919,
    "neteaseFav": "999+"
  },
  "2635291865": {
    "neteaseCmt": 63,
    "biliPlay": 3539,
    "neteaseFav": "999+"
  },
  "2635291866": {
    "neteaseCmt": 34,
    "biliPlay": 2922,
    "neteaseFav": "999+"
  },
  "2635291867": {
    "neteaseCmt": 39,
    "biliPlay": 2061,
    "neteaseFav": "999+"
  },
  "2635291868": {
    "neteaseCmt": 34,
    "biliPlay": 1948,
    "neteaseFav": "999+"
  },
  "2635291869": {
    "neteaseCmt": 24,
    "biliPlay": 1547,
    "neteaseFav": "999+"
  },
  "2635291870": {
    "neteaseCmt": 17,
    "biliPlay": 1397,
    "neteaseFav": "999+"
  },
  "2635291871": {
    "neteaseCmt": 14,
    "biliPlay": 1365,
    "neteaseFav": "999+"
  },
  "2635291872": {
    "neteaseCmt": 14,
    "biliPlay": 1241,
    "neteaseFav": "999+"
  },
  "2635291873": {
    "neteaseCmt": 653,
    "biliPlay": 48026,
    "neteaseFav": "1w+"
  },
  "2635292773": {
    "neteaseCmt": 4381,
    "biliPlay": 40682,
    "neteaseFav": "10w+"
  },
  "2635292774": {
    "neteaseCmt": 72,
    "biliPlay": 4117,
    "neteaseFav": "999+"
  },
  "2635292775": {
    "neteaseCmt": 248,
    "biliPlay": 4942,
    "neteaseFav": "1w+"
  },
  "2635292776": {
    "neteaseCmt": 253,
    "biliPlay": 4981,
    "neteaseFav": "999+"
  },
  "2635292777": {
    "neteaseCmt": 60,
    "biliPlay": 2237,
    "neteaseFav": "999+"
  },
  "2635292778": {
    "neteaseCmt": 115,
    "biliPlay": 3547,
    "neteaseFav": "999+"
  },
  "2635292779": {
    "neteaseCmt": 48,
    "biliPlay": 1996,
    "neteaseFav": "999+"
  },
  "2635292780": {
    "neteaseCmt": 69,
    "biliPlay": 2476,
    "neteaseFav": "999+"
  },
  "2635292781": {
    "neteaseCmt": 61,
    "biliPlay": 1720,
    "neteaseFav": "999+"
  },
  "2635292782": {
    "neteaseCmt": 57,
    "biliPlay": 1662,
    "neteaseFav": "999+"
  },
  "2635292783": {
    "neteaseCmt": 66,
    "biliPlay": 2244,
    "neteaseFav": "999+"
  },
  "2635292784": {
    "neteaseCmt": 139,
    "biliPlay": 2888,
    "neteaseFav": "999+"
  },
  "2635292785": {
    "neteaseCmt": 127,
    "biliPlay": 4173,
    "neteaseFav": "999+"
  },
  "2635292786": {
    "neteaseCmt": 74,
    "biliPlay": 1615,
    "neteaseFav": "999+"
  },
  "2635292787": {
    "neteaseCmt": 353,
    "biliPlay": 32227,
    "neteaseFav": "999+"
  },
  "2635292788": {
    "neteaseCmt": 254,
    "biliPlay": 5807,
    "neteaseFav": "999+"
  },
  "2635292789": {
    "neteaseCmt": 470,
    "biliPlay": 2085,
    "neteaseFav": "1w+"
  },
  "2635292790": {
    "neteaseCmt": 74,
    "biliPlay": 3827,
    "neteaseFav": "999+"
  },
  "2635292791": {
    "neteaseCmt": 133,
    "biliPlay": 5653,
    "neteaseFav": "999+"
  },
  "2635292792": {
    "neteaseCmt": 62,
    "biliPlay": 3027,
    "neteaseFav": "999+"
  },
  "2635292793": {
    "neteaseCmt": 222,
    "biliPlay": 5225,
    "neteaseFav": "999+"
  },
  "2635292794": {
    "neteaseCmt": 182,
    "biliPlay": 2788,
    "neteaseFav": "999+"
  },
  "2635292795": {
    "neteaseCmt": 164,
    "biliPlay": 6301,
    "neteaseFav": "999+"
  },
  "2635292796": {
    "neteaseCmt": 38,
    "biliPlay": 11512,
    "neteaseFav": "999+"
  },
  "2635292797": {
    "neteaseCmt": 89,
    "biliPlay": 5687,
    "neteaseFav": "999+"
  },
  "2635292798": {
    "neteaseCmt": 40,
    "biliPlay": 3859,
    "neteaseFav": "999+"
  },
  "2635292799": {
    "neteaseCmt": 529,
    "biliPlay": 50079,
    "neteaseFav": "1w+"
  },
  "2635292800": {
    "neteaseCmt": 46,
    "biliPlay": 5463,
    "neteaseFav": "999+"
  },
  "2635292801": {
    "neteaseCmt": 56,
    "biliPlay": 4257,
    "neteaseFav": "999+"
  },
  "2635292802": {
    "neteaseCmt": 33,
    "biliPlay": 2861,
    "neteaseFav": "999+"
  },
  "2635292803": {
    "neteaseCmt": 100,
    "biliPlay": 4632,
    "neteaseFav": "999+"
  },
  "2635292804": {
    "neteaseCmt": 53,
    "biliPlay": 3008,
    "neteaseFav": "999+"
  },
  "2635292805": {
    "neteaseCmt": 57,
    "biliPlay": 2063,
    "neteaseFav": "999+"
  },
  "2635292806": {
    "neteaseCmt": 156,
    "biliPlay": 7564,
    "neteaseFav": "999+"
  },
  "2635292807": {
    "neteaseCmt": 24,
    "biliPlay": 1469,
    "neteaseFav": "999+"
  },
  "2635292808": {
    "neteaseCmt": 72,
    "biliPlay": 2236,
    "neteaseFav": "999+"
  },
  "2635292809": {
    "neteaseCmt": 11,
    "biliPlay": 114922,
    "neteaseFav": "999+"
  },
  "2635292810": {
    "neteaseCmt": 19,
    "biliPlay": 2098,
    "neteaseFav": "999+"
  },
  "2635292811": {
    "neteaseCmt": 56,
    "biliPlay": 2264,
    "neteaseFav": "999+"
  },
  "2635292812": {
    "neteaseCmt": 1755,
    "biliPlay": 32774,
    "neteaseFav": "1w+"
  },
  "2635292813": {
    "neteaseCmt": 536,
    "biliPlay": 16208,
    "neteaseFav": "1w+"
  },
  "2635292814": {
    "neteaseCmt": 103,
    "biliPlay": 5449,
    "neteaseFav": "999+"
  },
  "2635292815": {
    "neteaseCmt": 94,
    "biliPlay": 4512,
    "neteaseFav": "999+"
  },
  "2635292816": {
    "neteaseCmt": 152,
    "biliPlay": 6050,
    "neteaseFav": "999+"
  },
  "2645503459": {
    "neteaseCmt": 125,
    "biliPlay": 1232,
    "neteaseFav": "999+"
  },
  "2657683856": {
    "neteaseCmt": 241,
    "biliPlay": 15319,
    "neteaseFav": "999+"
  },
  "2657683857": {
    "neteaseCmt": 106,
    "biliPlay": 8658,
    "neteaseFav": "999+"
  },
  "2657683858": {
    "neteaseCmt": 1187,
    "biliPlay": 184887,
    "neteaseFav": "1w+"
  },
  "2657683859": {
    "neteaseCmt": 181,
    "biliPlay": 20067,
    "neteaseFav": "1w+"
  },
  "2657683860": {
    "neteaseCmt": 34,
    "biliPlay": 7927,
    "neteaseFav": "999+"
  },
  "2657683861": {
    "neteaseCmt": 68,
    "biliPlay": 5666,
    "neteaseFav": "999+"
  },
  "2657683862": {
    "neteaseCmt": 37,
    "biliPlay": 5545,
    "neteaseFav": "999+"
  },
  "2657683863": {
    "neteaseCmt": 74,
    "biliPlay": 4207,
    "neteaseFav": "999+"
  },
  "2657683864": {
    "neteaseCmt": 25,
    "biliPlay": 3768,
    "neteaseFav": "999+"
  },
  "2657683865": {
    "neteaseCmt": 37,
    "biliPlay": 3791,
    "neteaseFav": "999+"
  },
  "2657683866": {
    "neteaseCmt": 146,
    "biliPlay": 8303,
    "neteaseFav": "999+"
  },
  "2657683867": {
    "neteaseCmt": 41,
    "biliPlay": 5084,
    "neteaseFav": "999+"
  },
  "2657683868": {
    "neteaseCmt": 38,
    "biliPlay": 3701,
    "neteaseFav": "999+"
  },
  "2657683869": {
    "neteaseCmt": 41,
    "biliPlay": 4108,
    "neteaseFav": "999+"
  },
  "2657683870": {
    "neteaseCmt": 112,
    "biliPlay": 3033,
    "neteaseFav": "999+"
  },
  "2657683871": {
    "neteaseCmt": 50,
    "biliPlay": 3240,
    "neteaseFav": "999+"
  },
  "2657683872": {
    "neteaseCmt": 39,
    "biliPlay": 2629,
    "neteaseFav": "999+"
  },
  "2657683873": {
    "neteaseCmt": 43,
    "biliPlay": 2272,
    "neteaseFav": "999+"
  },
  "2657683874": {
    "neteaseCmt": 14,
    "biliPlay": 2064,
    "neteaseFav": "860"
  },
  "2657683875": {
    "neteaseCmt": 34,
    "biliPlay": 1303,
    "neteaseFav": "795"
  },
  "2657687361": {
    "neteaseCmt": 125,
    "biliPlay": 11289,
    "neteaseFav": "999+"
  },
  "2657687362": {
    "neteaseCmt": 25,
    "biliPlay": 4240,
    "neteaseFav": "999+"
  },
  "2657687363": {
    "neteaseCmt": 57,
    "biliPlay": 4857,
    "neteaseFav": "999+"
  },
  "2657687364": {
    "neteaseCmt": 297,
    "biliPlay": 21121,
    "neteaseFav": "1w+"
  },
  "2657687365": {
    "neteaseCmt": 18,
    "biliPlay": 2821,
    "neteaseFav": "999+"
  },
  "2657687366": {
    "neteaseCmt": 53,
    "biliPlay": 3069,
    "neteaseFav": "999+"
  },
  "2657687367": {
    "neteaseCmt": 102,
    "biliPlay": 4477,
    "neteaseFav": "999+"
  },
  "2657687368": {
    "neteaseCmt": 69,
    "biliPlay": 3160,
    "neteaseFav": "999+"
  },
  "2657687369": {
    "neteaseCmt": 14,
    "biliPlay": 2627,
    "neteaseFav": "999+"
  },
  "2657687370": {
    "neteaseCmt": 428,
    "biliPlay": 37893,
    "neteaseFav": "1w+"
  },
  "2657687371": {
    "neteaseCmt": 111,
    "biliPlay": 7789,
    "neteaseFav": "999+"
  },
  "2657687372": {
    "neteaseCmt": 89,
    "biliPlay": 3804,
    "neteaseFav": "999+"
  },
  "2657687373": {
    "neteaseCmt": 160,
    "biliPlay": 8327,
    "neteaseFav": "999+"
  },
  "2657687374": {
    "neteaseCmt": 121,
    "biliPlay": 3946,
    "neteaseFav": "999+"
  },
  "2657687375": {
    "neteaseCmt": 98,
    "biliPlay": 5197,
    "neteaseFav": "999+"
  },
  "2657687376": {
    "neteaseCmt": 43,
    "biliPlay": 2867,
    "neteaseFav": "999+"
  },
  "2657687377": {
    "neteaseCmt": 16,
    "biliPlay": 2075,
    "neteaseFav": "999+"
  },
  "2657687378": {
    "neteaseCmt": 55,
    "biliPlay": 3812,
    "neteaseFav": "999+"
  },
  "2657687379": {
    "neteaseCmt": 38,
    "biliPlay": 2050,
    "neteaseFav": "999+"
  },
  "2657687380": {
    "neteaseCmt": 30,
    "biliPlay": 1773,
    "neteaseFav": "978"
  },
  "2657687381": {
    "neteaseCmt": 29,
    "biliPlay": 1722,
    "neteaseFav": "999+"
  },
  "2657687382": {
    "neteaseCmt": 18,
    "biliPlay": 1308,
    "neteaseFav": "921"
  },
  "2657687383": {
    "neteaseCmt": 38,
    "biliPlay": 1316,
    "neteaseFav": "904"
  },
  "2657687384": {
    "neteaseCmt": 15,
    "biliPlay": 1267,
    "neteaseFav": "892"
  },
  "2657687385": {
    "neteaseCmt": 43,
    "biliPlay": 5335,
    "neteaseFav": "999+"
  },
  "2657687386": {
    "neteaseCmt": 84,
    "biliPlay": 3879,
    "neteaseFav": "999+"
  },
  "2657687387": {
    "neteaseCmt": 40,
    "biliPlay": 2077,
    "neteaseFav": "999+"
  },
  "2657695914": {
    "neteaseCmt": 1138,
    "biliPlay": 54691,
    "neteaseFav": "1w+"
  },
  "2657697279": {
    "neteaseCmt": 200,
    "biliPlay": 4063,
    "neteaseFav": "999+"
  },
  "2657697280": {
    "neteaseCmt": 132,
    "biliPlay": 7701,
    "neteaseFav": "999+"
  },
  "2657697281": {
    "neteaseCmt": 332,
    "biliPlay": 328,
    "neteaseFav": "1w+"
  },
  "2657697282": {
    "neteaseCmt": 88,
    "biliPlay": 4432,
    "neteaseFav": "999+"
  },
  "2657697283": {
    "neteaseCmt": 52,
    "biliPlay": 3520,
    "neteaseFav": "999+"
  },
  "2659951855": {
    "neteaseCmt": 116,
    "biliPlay": 4202224,
    "neteaseFav": "999+"
  },
  "2662251971": {
    "neteaseCmt": 232,
    "biliPlay": 184,
    "neteaseFav": "999+"
  },
  "2662251972": {
    "neteaseCmt": 46,
    "biliPlay": 1378,
    "neteaseFav": "999+"
  },
  "2662252634": {
    "neteaseCmt": 1189,
    "biliPlay": 5612435,
    "neteaseFav": "10w+"
  },
  "2662252635": {
    "neteaseCmt": 414,
    "biliPlay": 4139,
    "neteaseFav": "1w+"
  },
  "2662252636": {
    "neteaseCmt": 103,
    "biliPlay": 1534,
    "neteaseFav": "999+"
  },
  "2666551240": {
    "neteaseCmt": 161,
    "biliPlay": 2582,
    "neteaseFav": "999+"
  },
  "2666551241": {
    "neteaseCmt": 65,
    "biliPlay": 1323,
    "neteaseFav": "999+"
  },
  "2666551242": {
    "neteaseCmt": 59,
    "biliPlay": 1337,
    "neteaseFav": "999+"
  },
  "2666551243": {
    "neteaseCmt": 205,
    "biliPlay": 2073,
    "neteaseFav": "999+"
  },
  "2666551244": {
    "neteaseCmt": 275,
    "biliPlay": 3671,
    "neteaseFav": "1w+"
  },
  "2666551245": {
    "neteaseCmt": 91,
    "biliPlay": 1161,
    "neteaseFav": "999+"
  },
  "2666551246": {
    "neteaseCmt": 56,
    "biliPlay": 961,
    "neteaseFav": "999+"
  },
  "2666551247": {
    "neteaseCmt": 52,
    "biliPlay": 756,
    "neteaseFav": "999+"
  },
  "2666551248": {
    "neteaseCmt": 159,
    "biliPlay": 94337,
    "neteaseFav": "999+"
  },
  "2666551249": {
    "neteaseCmt": 287,
    "biliPlay": 10869,
    "neteaseFav": "1w+"
  },
  "2666551250": {
    "neteaseCmt": 137,
    "biliPlay": 2387,
    "neteaseFav": "999+"
  },
  "2666551251": {
    "neteaseCmt": 379,
    "biliPlay": 7134,
    "neteaseFav": "1w+"
  },
  "2666551252": {
    "neteaseCmt": 54,
    "biliPlay": 1113,
    "neteaseFav": "999+"
  },
  "2666551253": {
    "neteaseCmt": 35,
    "biliPlay": 949,
    "neteaseFav": "999+"
  },
  "2666551254": {
    "neteaseCmt": 102,
    "biliPlay": 1238,
    "neteaseFav": "999+"
  },
  "2666551255": {
    "neteaseCmt": 110,
    "biliPlay": 1846,
    "neteaseFav": "999+"
  },
  "2666551256": {
    "neteaseCmt": 698,
    "biliPlay": 22481,
    "neteaseFav": "1w+"
  },
  "2666551257": {
    "neteaseCmt": 423,
    "biliPlay": 13483,
    "neteaseFav": "1w+"
  },
  "2666553223": {
    "neteaseCmt": 33,
    "biliPlay": 1217,
    "neteaseFav": "999+"
  },
  "2666553224": {
    "neteaseCmt": 81,
    "biliPlay": 1143,
    "neteaseFav": "999+"
  },
  "2666553225": {
    "neteaseCmt": 99,
    "biliPlay": 1782,
    "neteaseFav": "999+"
  },
  "2666553226": {
    "neteaseCmt": 91,
    "biliPlay": 1707,
    "neteaseFav": "999+"
  },
  "2666553227": {
    "neteaseCmt": 151,
    "biliPlay": 3607,
    "neteaseFav": "999+"
  },
  "2666553228": {
    "neteaseCmt": 46,
    "biliPlay": 1302,
    "neteaseFav": "999+"
  },
  "2666553229": {
    "neteaseCmt": 36,
    "biliPlay": 830,
    "neteaseFav": "999+"
  },
  "2666553230": {
    "neteaseCmt": 82,
    "biliPlay": 1263,
    "neteaseFav": "999+"
  },
  "2666553231": {
    "neteaseCmt": 271,
    "biliPlay": 4429,
    "neteaseFav": "1w+"
  },
  "2666553233": {
    "neteaseCmt": 48,
    "biliPlay": 740,
    "neteaseFav": "999+"
  },
  "2666553234": {
    "neteaseCmt": 79,
    "biliPlay": 1422,
    "neteaseFav": "999+"
  },
  "2666553235": {
    "neteaseCmt": 566,
    "biliPlay": 8370,
    "neteaseFav": "1w+"
  },
  "2666553236": {
    "neteaseCmt": 214,
    "biliPlay": 2232,
    "neteaseFav": "999+"
  },
  "2666553237": {
    "neteaseCmt": 111,
    "biliPlay": 2706,
    "neteaseFav": "999+"
  },
  "2668322745": {
    "neteaseCmt": 57,
    "biliPlay": 562,
    "neteaseFav": "999+"
  },
  "2674773510": {
    "neteaseCmt": 152,
    "biliPlay": 4080,
    "neteaseFav": "999+"
  },
  "2674773511": {
    "neteaseCmt": 111,
    "biliPlay": 2390,
    "neteaseFav": "999+"
  },
  "2674775196": {
    "neteaseCmt": 423,
    "biliPlay": 1820,
    "neteaseFav": "1w+"
  },
  "2674775197": {
    "neteaseCmt": 558,
    "biliPlay": 260827,
    "neteaseFav": "1w+"
  },
  "2674775198": {
    "neteaseCmt": 32,
    "biliPlay": 7052,
    "neteaseFav": "999+"
  },
  "2685545629": {
    "neteaseCmt": 48,
    "biliPlay": 617,
    "neteaseFav": "999+"
  },
  "2699339976": {
    "neteaseCmt": 47,
    "biliPlay": 4377393,
    "neteaseFav": "999+"
  },
  "2699944066": {
    "neteaseCmt": 120,
    "biliPlay": 2740,
    "neteaseFav": "999+"
  },
  "2699944067": {
    "neteaseCmt": 46,
    "biliPlay": 1612,
    "neteaseFav": "999+"
  },
  "2699944068": {
    "neteaseCmt": 28,
    "biliPlay": 1435,
    "neteaseFav": "999+"
  },
  "2699944069": {
    "neteaseCmt": 64,
    "biliPlay": 1871,
    "neteaseFav": "999+"
  },
  "2699944070": {
    "neteaseCmt": 25,
    "biliPlay": 1228,
    "neteaseFav": "999+"
  },
  "2699944071": {
    "neteaseCmt": 52,
    "biliPlay": 1904,
    "neteaseFav": "999+"
  },
  "2699944072": {
    "neteaseCmt": 34,
    "biliPlay": 1391,
    "neteaseFav": "999+"
  },
  "2699944073": {
    "neteaseCmt": 50,
    "biliPlay": 1478,
    "neteaseFav": "999+"
  },
  "2699944074": {
    "neteaseCmt": 38,
    "biliPlay": 1831,
    "neteaseFav": "999+"
  },
  "2699944075": {
    "neteaseCmt": 203,
    "biliPlay": 5748,
    "neteaseFav": "1w+"
  },
  "2699944076": {
    "neteaseCmt": 107,
    "biliPlay": 3079,
    "neteaseFav": "999+"
  },
  "2699944077": {
    "neteaseCmt": 174,
    "biliPlay": 3603,
    "neteaseFav": "999+"
  },
  "2699944078": {
    "neteaseCmt": 80,
    "biliPlay": 3097,
    "neteaseFav": "999+"
  },
  "2699944079": {
    "neteaseCmt": 49,
    "biliPlay": 1753,
    "neteaseFav": "999+"
  },
  "2699944080": {
    "neteaseCmt": 23,
    "biliPlay": 1082,
    "neteaseFav": "796"
  },
  "2699944081": {
    "neteaseCmt": 51,
    "biliPlay": 2072,
    "neteaseFav": "999+"
  },
  "2699944082": {
    "neteaseCmt": 32,
    "biliPlay": 3076,
    "neteaseFav": "999+"
  },
  "2699944083": {
    "neteaseCmt": 16,
    "biliPlay": 2026,
    "neteaseFav": "999+"
  },
  "2699944084": {
    "neteaseCmt": 55,
    "biliPlay": 2400,
    "neteaseFav": "999+"
  },
  "2699944085": {
    "neteaseCmt": 35,
    "biliPlay": 2371,
    "neteaseFav": "999+"
  },
  "2699944086": {
    "neteaseCmt": 42,
    "biliPlay": 1833,
    "neteaseFav": "999+"
  },
  "2699944087": {
    "neteaseCmt": 82,
    "biliPlay": 4090,
    "neteaseFav": "999+"
  },
  "2699944088": {
    "neteaseCmt": 10,
    "biliPlay": 990,
    "neteaseFav": "849"
  },
  "2699944089": {
    "neteaseCmt": 15,
    "biliPlay": 1099,
    "neteaseFav": "942"
  },
  "2699944090": {
    "neteaseCmt": 23,
    "biliPlay": 883,
    "neteaseFav": "841"
  },
  "2699944091": {
    "neteaseCmt": 48,
    "biliPlay": 2134,
    "neteaseFav": "999+"
  },
  "2699944092": {
    "neteaseCmt": 16,
    "biliPlay": 1499,
    "neteaseFav": "999+"
  },
  "2699945643": {
    "neteaseCmt": 397,
    "biliPlay": 6778,
    "neteaseFav": "1w+"
  },
  "2699945644": {
    "neteaseCmt": 106,
    "biliPlay": 2272,
    "neteaseFav": "999+"
  },
  "2699945645": {
    "neteaseCmt": 77,
    "biliPlay": 1622,
    "neteaseFav": "999+"
  },
  "2699945646": {
    "neteaseCmt": 85,
    "biliPlay": 2662,
    "neteaseFav": "999+"
  },
  "2699945647": {
    "neteaseCmt": 238,
    "biliPlay": 14019,
    "neteaseFav": "999+"
  },
  "2699945648": {
    "neteaseCmt": 47,
    "biliPlay": 2324,
    "neteaseFav": "999+"
  },
  "2699945649": {
    "neteaseCmt": 95,
    "biliPlay": 2740,
    "neteaseFav": "999+"
  },
  "2699945650": {
    "neteaseCmt": 96,
    "biliPlay": 2371,
    "neteaseFav": "999+"
  },
  "2699945651": {
    "neteaseCmt": 23,
    "biliPlay": 1009,
    "neteaseFav": "952"
  },
  "2699945652": {
    "neteaseCmt": 23,
    "biliPlay": 1085,
    "neteaseFav": "980"
  },
  "2699945653": {
    "neteaseCmt": 16,
    "biliPlay": 1280,
    "neteaseFav": "999+"
  },
  "2699945654": {
    "neteaseCmt": 229,
    "biliPlay": 18519,
    "neteaseFav": "999+"
  },
  "2699945655": {
    "neteaseCmt": 21,
    "biliPlay": 2369,
    "neteaseFav": "999+"
  },
  "2699945656": {
    "neteaseCmt": 53,
    "biliPlay": 1550,
    "neteaseFav": "999+"
  },
  "2699945657": {
    "neteaseCmt": 317,
    "biliPlay": 19101,
    "neteaseFav": "1w+"
  },
  "2699945658": {
    "neteaseCmt": 105,
    "biliPlay": 2925,
    "neteaseFav": "999+"
  },
  "2699945659": {
    "neteaseCmt": 40,
    "biliPlay": 1420,
    "neteaseFav": "999+"
  },
  "2699945660": {
    "neteaseCmt": 43,
    "biliPlay": 3700,
    "neteaseFav": "999+"
  },
  "2699945661": {
    "neteaseCmt": 18,
    "biliPlay": 1136,
    "neteaseFav": "898"
  },
  "2699945662": {
    "neteaseCmt": 19,
    "biliPlay": 883,
    "neteaseFav": "950"
  },
  "2699945663": {
    "neteaseCmt": 109,
    "biliPlay": 1921,
    "neteaseFav": "999+"
  },
  "2699945664": {
    "neteaseCmt": 25,
    "biliPlay": 1520,
    "neteaseFav": "999+"
  },
  "2699945665": {
    "neteaseCmt": 37,
    "biliPlay": 1209,
    "neteaseFav": "999+"
  },
  "2699953011": {
    "neteaseCmt": 79,
    "biliPlay": 1213,
    "neteaseFav": "999+"
  },
  "2699953012": {
    "neteaseCmt": 94,
    "biliPlay": 3231,
    "neteaseFav": "999+"
  },
  "2699953013": {
    "neteaseCmt": 39,
    "biliPlay": 2133,
    "neteaseFav": "999+"
  },
  "2699953014": {
    "neteaseCmt": 25,
    "biliPlay": 1951,
    "neteaseFav": "999+"
  },
  "2699953015": {
    "neteaseCmt": 287,
    "biliPlay": 10097,
    "neteaseFav": "999+"
  },
  "2699953016": {
    "neteaseCmt": 622,
    "biliPlay": 47491,
    "neteaseFav": "1w+"
  },
  "2699954431": {
    "neteaseCmt": 32,
    "biliPlay": 901,
    "neteaseFav": "999+"
  },
  "2699954432": {
    "neteaseCmt": 507,
    "biliPlay": 3530,
    "neteaseFav": "1w+"
  },
  "2714340643": {
    "neteaseCmt": 96,
    "biliPlay": 4086648,
    "neteaseFav": "999+"
  },
  "2716469000": {
    "neteaseCmt": 73,
    "biliPlay": 4781919,
    "neteaseFav": "999+"
  },
  "2716475457": {
    "neteaseCmt": 2173,
    "biliPlay": 4781919,
    "neteaseFav": "10w+"
  },
  "2728919144": {
    "neteaseCmt": 212,
    "biliPlay": 1953832,
    "neteaseFav": "999+"
  },
  "2737529153": {
    "neteaseCmt": 57,
    "biliPlay": 1887,
    "neteaseFav": "999+"
  },
  "2737530024": {
    "neteaseCmt": 167,
    "biliPlay": 3119,
    "neteaseFav": "999+"
  },
  "2737530025": {
    "neteaseCmt": 36,
    "biliPlay": 1482,
    "neteaseFav": "999+"
  },
  "2737530026": {
    "neteaseCmt": 53,
    "biliPlay": 1437,
    "neteaseFav": "999+"
  },
  "2737530027": {
    "neteaseCmt": 52,
    "biliPlay": 1555,
    "neteaseFav": "999+"
  },
  "2737530028": {
    "neteaseCmt": 47,
    "biliPlay": 1587,
    "neteaseFav": "999+"
  },
  "2737530029": {
    "neteaseCmt": 64,
    "biliPlay": 1079,
    "neteaseFav": "999+"
  },
  "2737530030": {
    "neteaseCmt": 151,
    "biliPlay": 6538,
    "neteaseFav": "999+"
  },
  "2737530031": {
    "neteaseCmt": 134,
    "biliPlay": 2622,
    "neteaseFav": "999+"
  },
  "2737530032": {
    "neteaseCmt": 21,
    "biliPlay": 1309,
    "neteaseFav": "999+"
  },
  "2737530033": {
    "neteaseCmt": 46,
    "biliPlay": 992,
    "neteaseFav": "999+"
  },
  "2737530034": {
    "neteaseCmt": 80,
    "biliPlay": 1933,
    "neteaseFav": "999+"
  },
  "2737530035": {
    "neteaseCmt": 28,
    "biliPlay": 824,
    "neteaseFav": "883"
  },
  "2737530036": {
    "neteaseCmt": 30,
    "biliPlay": 1050,
    "neteaseFav": "999+"
  },
  "2737530037": {
    "neteaseCmt": 44,
    "biliPlay": 1189,
    "neteaseFav": "999+"
  },
  "2737530038": {
    "neteaseCmt": 22,
    "biliPlay": 968,
    "neteaseFav": "999+"
  },
  "2737530039": {
    "neteaseCmt": 12,
    "biliPlay": 816,
    "neteaseFav": "746"
  },
  "2737530040": {
    "neteaseCmt": 17,
    "biliPlay": 835,
    "neteaseFav": "818"
  },
  "2737532154": {
    "neteaseCmt": 248,
    "biliPlay": 4078,
    "neteaseFav": "1w+"
  },
  "2737532155": {
    "neteaseCmt": 19,
    "biliPlay": 1289,
    "neteaseFav": "999+"
  },
  "2737532156": {
    "neteaseCmt": 32,
    "biliPlay": 398,
    "neteaseFav": "999+"
  },
  "2737532157": {
    "neteaseCmt": 54,
    "biliPlay": 394,
    "neteaseFav": "999+"
  },
  "2737532158": {
    "neteaseCmt": 57,
    "biliPlay": 1854,
    "neteaseFav": "999+"
  },
  "2737532159": {
    "neteaseCmt": 113,
    "biliPlay": 459,
    "neteaseFav": "999+"
  },
  "2737532160": {
    "neteaseCmt": 61,
    "biliPlay": 1484,
    "neteaseFav": "999+"
  },
  "2737532161": {
    "neteaseCmt": 62,
    "biliPlay": 1496,
    "neteaseFav": "999+"
  },
  "2737532162": {
    "neteaseCmt": 49,
    "biliPlay": 1431,
    "neteaseFav": "999+"
  },
  "2737532163": {
    "neteaseCmt": 37,
    "biliPlay": 721,
    "neteaseFav": "999+"
  },
  "2737532164": {
    "neteaseCmt": 18,
    "biliPlay": 1436,
    "neteaseFav": "999+"
  },
  "2737532165": {
    "neteaseCmt": 31,
    "biliPlay": 54,
    "neteaseFav": "999+"
  },
  "2737532166": {
    "neteaseCmt": 66,
    "biliPlay": 2156,
    "neteaseFav": "999+"
  },
  "2737532167": {
    "neteaseCmt": 22,
    "biliPlay": 1077,
    "neteaseFav": "999+"
  },
  "2737532168": {
    "neteaseCmt": 30,
    "biliPlay": 983,
    "neteaseFav": "869"
  },
  "2737532169": {
    "neteaseCmt": 28,
    "biliPlay": 1211,
    "neteaseFav": "999+"
  },
  "2737532170": {
    "neteaseCmt": 32,
    "biliPlay": 3032,
    "neteaseFav": "999+"
  },
  "2737532171": {
    "neteaseCmt": 28,
    "biliPlay": 1023,
    "neteaseFav": "735"
  },
  "2737532172": {
    "neteaseCmt": 75,
    "biliPlay": 5063,
    "neteaseFav": "999+"
  },
  "2737532173": {
    "neteaseCmt": 69,
    "biliPlay": 5993,
    "neteaseFav": "999+"
  },
  "2737536422": {
    "neteaseCmt": 65,
    "biliPlay": 1119,
    "neteaseFav": "999+"
  },
  "2737536423": {
    "neteaseCmt": 29,
    "biliPlay": 900,
    "neteaseFav": "773"
  },
  "2737536424": {
    "neteaseCmt": 12,
    "biliPlay": 917,
    "neteaseFav": "745"
  },
  "2737536425": {
    "neteaseCmt": 77,
    "biliPlay": 1930,
    "neteaseFav": "999+"
  },
  "2737536426": {
    "neteaseCmt": 21,
    "biliPlay": 1076,
    "neteaseFav": "883"
  },
  "2737536427": {
    "neteaseCmt": 86,
    "biliPlay": 4976,
    "neteaseFav": "999+"
  },
  "2737536428": {
    "neteaseCmt": 65,
    "biliPlay": 3211,
    "neteaseFav": "999+"
  },
  "2737536429": {
    "neteaseCmt": 60,
    "biliPlay": 6551,
    "neteaseFav": "999+"
  },
  "2737536430": {
    "neteaseCmt": 120,
    "biliPlay": 274,
    "neteaseFav": "999+"
  },
  "2737536431": {
    "neteaseCmt": 126,
    "biliPlay": 2417,
    "neteaseFav": "999+"
  },
  "2737536432": {
    "neteaseCmt": 97,
    "biliPlay": 4912,
    "neteaseFav": "999+"
  },
  "2737538281": {
    "neteaseCmt": 36,
    "biliPlay": 1303,
    "neteaseFav": "999+"
  },
  "2737538282": {
    "neteaseCmt": 33,
    "biliPlay": 2535,
    "neteaseFav": "824"
  },
  "2737538283": {
    "neteaseCmt": 28,
    "biliPlay": 940,
    "neteaseFav": "868"
  },
  "2737538284": {
    "neteaseCmt": 138,
    "biliPlay": 4919,
    "neteaseFav": "999+"
  },
  "2737538285": {
    "neteaseCmt": 7,
    "biliPlay": 938,
    "neteaseFav": "687"
  },
  "2737538286": {
    "neteaseCmt": 46,
    "biliPlay": 2091,
    "neteaseFav": "999+"
  },
  "2737538287": {
    "neteaseCmt": 388,
    "biliPlay": 238893,
    "neteaseFav": "1w+"
  },
  "2737538288": {
    "neteaseCmt": 117,
    "biliPlay": 4381,
    "neteaseFav": "999+"
  },
  "2737538289": {
    "neteaseCmt": 35,
    "biliPlay": 1179,
    "neteaseFav": "999+"
  },
  "2737538290": {
    "neteaseCmt": 32,
    "biliPlay": 1312,
    "neteaseFav": "977"
  },
  "2743125090": {
    "neteaseCmt": 197,
    "biliPlay": 4213311,
    "neteaseFav": "999+"
  },
  "2750877664": {
    "neteaseCmt": 166,
    "biliPlay": 448,
    "neteaseFav": "1w+"
  },
  "2750878526": {
    "neteaseCmt": 3112,
    "biliPlay": 5317968,
    "neteaseFav": "10w+"
  },
  "2750878527": {
    "neteaseCmt": 72,
    "biliPlay": 5317968,
    "neteaseFav": "999+"
  },
  "2756018746": {
    "neteaseCmt": 248,
    "biliPlay": 23151,
    "neteaseFav": "1w+"
  },
  "2756018747": {
    "neteaseCmt": 88,
    "biliPlay": 6857,
    "neteaseFav": "999+"
  },
  "2756018748": {
    "neteaseCmt": 320,
    "biliPlay": 29859,
    "neteaseFav": "1w+"
  },
  "2756018749": {
    "neteaseCmt": 79,
    "biliPlay": 7929,
    "neteaseFav": "999+"
  },
  "2756018750": {
    "neteaseCmt": 70,
    "biliPlay": 6008,
    "neteaseFav": "999+"
  },
  "2756018752": {
    "neteaseCmt": 114,
    "biliPlay": 8709,
    "neteaseFav": "999+"
  },
  "2756018753": {
    "neteaseCmt": 60,
    "biliPlay": 6243,
    "neteaseFav": "999+"
  },
  "2756018754": {
    "neteaseCmt": 288,
    "biliPlay": 49868,
    "neteaseFav": "1w+"
  },
  "2756018755": {
    "neteaseCmt": 320,
    "biliPlay": 25008,
    "neteaseFav": "1w+"
  },
  "2756018756": {
    "neteaseCmt": 60,
    "biliPlay": 7147,
    "neteaseFav": "999+"
  },
  "2756018757": {
    "neteaseCmt": 83,
    "biliPlay": 10097,
    "neteaseFav": "999+"
  },
  "2756018758": {
    "neteaseCmt": 56,
    "biliPlay": 7351,
    "neteaseFav": "999+"
  },
  "2756018759": {
    "neteaseCmt": 61,
    "biliPlay": 8180,
    "neteaseFav": "999+"
  },
  "2756018760": {
    "neteaseCmt": 217,
    "biliPlay": 14357,
    "neteaseFav": "1w+"
  },
  "2756018761": {
    "neteaseCmt": 721,
    "biliPlay": 45345,
    "neteaseFav": "1w+"
  },
  "2756018762": {
    "neteaseCmt": 236,
    "biliPlay": 30610,
    "neteaseFav": "999+"
  },
  "2756018763": {
    "neteaseCmt": 27,
    "biliPlay": 7142,
    "neteaseFav": "999+"
  },
  "2756018764": {
    "neteaseCmt": 45,
    "biliPlay": 7288,
    "neteaseFav": "999+"
  },
  "2756018765": {
    "neteaseCmt": 72,
    "biliPlay": 792,
    "neteaseFav": "999+"
  },
  "2756018766": {
    "neteaseCmt": 294,
    "biliPlay": 12209,
    "neteaseFav": "1w+"
  },
  "2756018767": {
    "neteaseCmt": 87,
    "biliPlay": 6355,
    "neteaseFav": "999+"
  },
  "2756018768": {
    "neteaseCmt": 527,
    "biliPlay": 68357,
    "neteaseFav": "1w+"
  },
  "2756018769": {
    "neteaseCmt": 143,
    "biliPlay": 13271,
    "neteaseFav": "999+"
  },
  "2756018770": {
    "neteaseCmt": 29,
    "biliPlay": 543,
    "neteaseFav": "999+"
  },
  "2756019200": {
    "neteaseCmt": 4274,
    "biliPlay": 7845038,
    "neteaseFav": "10w+"
  },
  "2756019201": {
    "neteaseCmt": 315,
    "biliPlay": 542,
    "neteaseFav": "1w+"
  },
  "2756019202": {
    "neteaseCmt": 131,
    "biliPlay": 2511,
    "neteaseFav": "1w+"
  },
  "2756019203": {
    "neteaseCmt": 150,
    "biliPlay": 12008,
    "neteaseFav": "999+"
  },
  "2756019204": {
    "neteaseCmt": 64,
    "biliPlay": 7853,
    "neteaseFav": "999+"
  },
  "2756019205": {
    "neteaseCmt": 468,
    "biliPlay": 22342,
    "neteaseFav": "1w+"
  },
  "2756019206": {
    "neteaseCmt": 150,
    "biliPlay": 13646,
    "neteaseFav": "999+"
  },
  "2756019207": {
    "neteaseCmt": 77,
    "biliPlay": 6269,
    "neteaseFav": "999+"
  },
  "2756019208": {
    "neteaseCmt": 283,
    "biliPlay": 1432,
    "neteaseFav": "1w+"
  },
  "2756019209": {
    "neteaseCmt": 185,
    "biliPlay": 10762,
    "neteaseFav": "1w+"
  },
  "2756019210": {
    "neteaseCmt": 171,
    "biliPlay": 13149,
    "neteaseFav": "999+"
  },
  "2756019211": {
    "neteaseCmt": 18,
    "biliPlay": 5113,
    "neteaseFav": "999+"
  },
  "2756019212": {
    "neteaseCmt": 79,
    "biliPlay": 5393,
    "neteaseFav": "999+"
  },
  "2756019213": {
    "neteaseCmt": 45,
    "biliPlay": 4683,
    "neteaseFav": "999+"
  },
  "2756019214": {
    "neteaseCmt": 34,
    "biliPlay": 4639,
    "neteaseFav": "999+"
  },
  "2756019215": {
    "neteaseCmt": 4249,
    "biliPlay": 2465693,
    "neteaseFav": "10w+"
  },
  "2756019216": {
    "neteaseCmt": 73,
    "biliPlay": 6517,
    "neteaseFav": "999+"
  },
  "2756019217": {
    "neteaseCmt": 149,
    "biliPlay": 15841,
    "neteaseFav": "999+"
  },
  "2756019218": {
    "neteaseCmt": 20,
    "biliPlay": 6207,
    "neteaseFav": "999+"
  },
  "2756019219": {
    "neteaseCmt": 209,
    "biliPlay": 15364,
    "neteaseFav": "999+"
  },
  "2756019220": {
    "neteaseCmt": 71,
    "biliPlay": 7062,
    "neteaseFav": "999+"
  },
  "2756019221": {
    "neteaseCmt": 24,
    "biliPlay": 5874,
    "neteaseFav": "999+"
  },
  "2756019222": {
    "neteaseCmt": 24,
    "biliPlay": 4943,
    "neteaseFav": "999+"
  },
  "2756019223": {
    "neteaseCmt": 28,
    "biliPlay": 5058,
    "neteaseFav": "999+"
  },
  "2756019224": {
    "neteaseCmt": 31,
    "biliPlay": 7065,
    "neteaseFav": "999+"
  },
  "2756019225": {
    "neteaseCmt": 40,
    "biliPlay": 4242,
    "neteaseFav": "999+"
  },
  "2756034884": {
    "neteaseCmt": 154,
    "biliPlay": 6009,
    "neteaseFav": "999+"
  },
  "2756034885": {
    "neteaseCmt": 24,
    "biliPlay": 4022,
    "neteaseFav": "999+"
  },
  "2756034886": {
    "neteaseCmt": 49,
    "biliPlay": 6579,
    "neteaseFav": "999+"
  },
  "2756034887": {
    "neteaseCmt": 35,
    "biliPlay": 5177,
    "neteaseFav": "999+"
  },
  "2756034888": {
    "neteaseCmt": 25,
    "biliPlay": 2856,
    "neteaseFav": "999+"
  },
  "2756034889": {
    "neteaseCmt": 32,
    "biliPlay": 2891,
    "neteaseFav": "999+"
  },
  "2756034890": {
    "neteaseCmt": 19,
    "biliPlay": 2532,
    "neteaseFav": "999+"
  },
  "2756034891": {
    "neteaseCmt": 181,
    "biliPlay": 3826,
    "neteaseFav": "999+"
  },
  "2756034892": {
    "neteaseCmt": 19,
    "biliPlay": 2565,
    "neteaseFav": "999+"
  },
  "2756034893": {
    "neteaseCmt": 47,
    "biliPlay": 2944,
    "neteaseFav": "999+"
  },
  "2756034894": {
    "neteaseCmt": 67,
    "biliPlay": 3493,
    "neteaseFav": "999+"
  },
  "2756034895": {
    "neteaseCmt": 34,
    "biliPlay": 3257,
    "neteaseFav": "999+"
  },
  "2756034896": {
    "neteaseCmt": 83,
    "biliPlay": 11984,
    "neteaseFav": "999+"
  },
  "2756034897": {
    "neteaseCmt": 30,
    "biliPlay": 3153,
    "neteaseFav": "999+"
  },
  "2756034898": {
    "neteaseCmt": 19,
    "biliPlay": 2142,
    "neteaseFav": "999+"
  },
  "2756034899": {
    "neteaseCmt": 43,
    "biliPlay": 1987,
    "neteaseFav": "999+"
  },
  "2756034900": {
    "neteaseCmt": 12,
    "biliPlay": 2086,
    "neteaseFav": "999+"
  },
  "2756034901": {
    "neteaseCmt": 54,
    "biliPlay": 2284,
    "neteaseFav": "999+"
  },
  "2756034902": {
    "neteaseCmt": 153,
    "biliPlay": 9583,
    "neteaseFav": "999+"
  },
  "2756034903": {
    "neteaseCmt": 381,
    "biliPlay": 14160,
    "neteaseFav": "1w+"
  },
  "2756034904": {
    "neteaseCmt": 199,
    "biliPlay": 7299,
    "neteaseFav": "999+"
  },
  "2756034905": {
    "neteaseCmt": 322,
    "biliPlay": 20910,
    "neteaseFav": "1w+"
  },
  "2756034906": {
    "neteaseCmt": 155,
    "biliPlay": 853,
    "neteaseFav": "999+"
  },
  "2756034907": {
    "neteaseCmt": 99,
    "biliPlay": 7659,
    "neteaseFav": "999+"
  },
  "2756034908": {
    "neteaseCmt": 23,
    "biliPlay": 2186,
    "neteaseFav": "960"
  },
  "2756034909": {
    "neteaseCmt": 37,
    "biliPlay": 2467,
    "neteaseFav": "999+"
  },
  "2756034910": {
    "neteaseCmt": 38,
    "biliPlay": 2785,
    "neteaseFav": "999+"
  },
  "2756034911": {
    "neteaseCmt": 166,
    "biliPlay": 9032,
    "neteaseFav": "999+"
  },
  "2756036507": {
    "neteaseCmt": 33,
    "biliPlay": 4405,
    "neteaseFav": "999+"
  },
  "2756036508": {
    "neteaseCmt": 12,
    "biliPlay": 3254,
    "neteaseFav": "999+"
  },
  "2756036509": {
    "neteaseCmt": 85,
    "biliPlay": 5092,
    "neteaseFav": "999+"
  },
  "2756036510": {
    "neteaseCmt": 66,
    "biliPlay": 5843,
    "neteaseFav": "999+"
  },
  "2756036511": {
    "neteaseCmt": 54,
    "biliPlay": 5136,
    "neteaseFav": "999+"
  },
  "2756036512": {
    "neteaseCmt": 52,
    "biliPlay": 3296,
    "neteaseFav": "999+"
  },
  "2756036513": {
    "neteaseCmt": 141,
    "biliPlay": 8337,
    "neteaseFav": "999+"
  },
  "2756036514": {
    "neteaseCmt": 12,
    "biliPlay": 2532,
    "neteaseFav": "999+"
  },
  "2756036515": {
    "neteaseCmt": 33,
    "biliPlay": 2708,
    "neteaseFav": "999+"
  },
  "2756036516": {
    "neteaseCmt": 56,
    "biliPlay": 3382,
    "neteaseFav": "999+"
  },
  "2756036517": {
    "neteaseCmt": 114,
    "biliPlay": 2256,
    "neteaseFav": "999+"
  },
  "2756036518": {
    "neteaseCmt": 15,
    "biliPlay": 2818,
    "neteaseFav": "999+"
  },
  "2756036519": {
    "neteaseCmt": 26,
    "biliPlay": 2141,
    "neteaseFav": "999+"
  },
  "2756036520": {
    "neteaseCmt": 216,
    "biliPlay": 16264,
    "neteaseFav": "1w+"
  },
  "2756036521": {
    "neteaseCmt": 82,
    "biliPlay": 3007,
    "neteaseFav": "999+"
  },
  "2756036522": {
    "neteaseCmt": 253,
    "biliPlay": 7385,
    "neteaseFav": "999+"
  },
  "2756036523": {
    "neteaseCmt": 15,
    "biliPlay": 2724,
    "neteaseFav": "969"
  },
  "2756036524": {
    "neteaseCmt": 35,
    "biliPlay": 2732,
    "neteaseFav": "999+"
  },
  "2756036525": {
    "neteaseCmt": 263,
    "biliPlay": 36895,
    "neteaseFav": "999+"
  },
  "2756039734": {
    "neteaseCmt": 42,
    "biliPlay": 2788249,
    "neteaseFav": "999+"
  },
  "3322019694": {
    "neteaseCmt": 106,
    "biliPlay": 2506226,
    "neteaseFav": "999+"
  },
  "3336819023": {
    "neteaseCmt": 146,
    "biliPlay": 109127,
    "neteaseFav": "999+"
  },
  "3341051481": {
    "neteaseCmt": 158,
    "biliPlay": 1093,
    "neteaseFav": "999+"
  },
  "3341051482": {
    "neteaseCmt": 107,
    "biliPlay": 595,
    "neteaseFav": "999+"
  },
  "3341051483": {
    "neteaseCmt": 101,
    "biliPlay": 3125,
    "neteaseFav": "999+"
  },
  "3341051484": {
    "neteaseCmt": 270,
    "biliPlay": 9442,
    "neteaseFav": "1w+"
  },
  "3341051485": {
    "neteaseCmt": 133,
    "biliPlay": 2154,
    "neteaseFav": "999+"
  },
  "3341051486": {
    "neteaseCmt": 66,
    "biliPlay": 2220,
    "neteaseFav": "999+"
  },
  "3341051487": {
    "neteaseCmt": 39,
    "biliPlay": 847,
    "neteaseFav": "968"
  },
  "3341051488": {
    "neteaseCmt": 171,
    "biliPlay": 6540,
    "neteaseFav": "999+"
  },
  "3341051489": {
    "neteaseCmt": 123,
    "biliPlay": 5031,
    "neteaseFav": "999+"
  },
  "3341051490": {
    "neteaseCmt": 110,
    "biliPlay": 1525,
    "neteaseFav": "999+"
  },
  "3341051491": {
    "neteaseCmt": 48,
    "biliPlay": 1462,
    "neteaseFav": "999+"
  },
  "3341052369": {
    "neteaseCmt": 121,
    "biliPlay": 1586,
    "neteaseFav": "999+"
  },
  "3341052370": {
    "neteaseCmt": 109,
    "biliPlay": 1080,
    "neteaseFav": "999+"
  },
  "3341052371": {
    "neteaseCmt": 96,
    "biliPlay": 1171,
    "neteaseFav": "999+"
  },
  "3341052372": {
    "neteaseCmt": 81,
    "biliPlay": 417,
    "neteaseFav": "936"
  },
  "3341052373": {
    "neteaseCmt": 57,
    "biliPlay": 467,
    "neteaseFav": "999+"
  },
  "3341052374": {
    "neteaseCmt": 48,
    "biliPlay": 523,
    "neteaseFav": "999+"
  },
  "3341052375": {
    "neteaseCmt": 69,
    "biliPlay": 1270,
    "neteaseFav": "999+"
  },
  "3341052376": {
    "neteaseCmt": 48,
    "biliPlay": 559,
    "neteaseFav": "999+"
  },
  "3341052377": {
    "neteaseCmt": 39,
    "biliPlay": 1345,
    "neteaseFav": "999+"
  },
  "3341052378": {
    "neteaseCmt": 44,
    "biliPlay": 803,
    "neteaseFav": "999+"
  },
  "3341052379": {
    "neteaseCmt": 93,
    "biliPlay": 2669,
    "neteaseFav": "999+"
  },
  "3341052380": {
    "neteaseCmt": 38,
    "biliPlay": 1219,
    "neteaseFav": "999+"
  },
  "3341052381": {
    "neteaseCmt": 607,
    "biliPlay": 20713,
    "neteaseFav": "1w+"
  },
  "3341052382": {
    "neteaseCmt": 85,
    "biliPlay": 1922,
    "neteaseFav": "999+"
  },
  "3341052383": {
    "neteaseCmt": 358,
    "biliPlay": 4754,
    "neteaseFav": "1w+"
  },
  "3341052384": {
    "neteaseCmt": 52,
    "biliPlay": 1318,
    "neteaseFav": "999+"
  },
  "3341052385": {
    "neteaseCmt": 36,
    "biliPlay": 897,
    "neteaseFav": "999+"
  },
  "3341052386": {
    "neteaseCmt": 133,
    "biliPlay": 4478,
    "neteaseFav": "999+"
  },
  "3341052387": {
    "neteaseCmt": 1422,
    "biliPlay": 69114,
    "neteaseFav": "1w+"
  },
  "3348140476": {
    "neteaseCmt": 27,
    "biliPlay": 2390,
    "neteaseFav": "999+"
  },
  "3348140477": {
    "neteaseCmt": 79,
    "biliPlay": 3518,
    "neteaseFav": "999+"
  },
  "3348141934": {
    "neteaseCmt": 518,
    "biliPlay": 214846,
    "neteaseFav": "1w+"
  },
  "3348141935": {
    "neteaseCmt": 63,
    "biliPlay": 3217,
    "neteaseFav": "999+"
  },
  "3348141936": {
    "neteaseCmt": 22,
    "biliPlay": 2276,
    "neteaseFav": "999+"
  },
  "3348141937": {
    "neteaseCmt": 303,
    "biliPlay": 9423,
    "neteaseFav": "1w+"
  },
  "3348141938": {
    "neteaseCmt": 179,
    "biliPlay": 4306,
    "neteaseFav": "1w+"
  },
  "3348141939": {
    "neteaseCmt": 421,
    "biliPlay": 2848,
    "neteaseFav": "1w+"
  },
  "3348141940": {
    "neteaseCmt": 228,
    "biliPlay": 6642,
    "neteaseFav": "999+"
  },
  "3348530646": {
    "neteaseCmt": 55,
    "biliPlay": 2666249,
    "neteaseFav": "999+"
  },
  "3358779439": {
    "neteaseCmt": 136,
    "biliPlay": 9921,
    "neteaseFav": "999+"
  },
  "3358779440": {
    "neteaseCmt": 127,
    "biliPlay": 6440,
    "neteaseFav": "999+"
  },
  "3358779441": {
    "neteaseCmt": 49,
    "biliPlay": 3963,
    "neteaseFav": "999+"
  },
  "3358779442": {
    "neteaseCmt": 64,
    "biliPlay": 4835,
    "neteaseFav": "999+"
  },
  "3358779443": {
    "neteaseCmt": 91,
    "biliPlay": 4821,
    "neteaseFav": "999+"
  },
  "3358779444": {
    "neteaseCmt": 20,
    "biliPlay": 2877,
    "neteaseFav": "999+"
  },
  "3358780004": {
    "neteaseCmt": 225,
    "biliPlay": 6481,
    "neteaseFav": "999+"
  },
  "3358780005": {
    "neteaseCmt": 57,
    "biliPlay": 4183,
    "neteaseFav": "999+"
  },
  "3358780006": {
    "neteaseCmt": 203,
    "biliPlay": 9165,
    "neteaseFav": "999+"
  },
  "3358780007": {
    "neteaseCmt": 39,
    "biliPlay": 3229,
    "neteaseFav": "999+"
  },
  "3358780008": {
    "neteaseCmt": 601,
    "biliPlay": 349319,
    "neteaseFav": "1w+"
  },
  "3358780009": {
    "neteaseCmt": 108,
    "biliPlay": 4948,
    "neteaseFav": "999+"
  },
  "3358780010": {
    "neteaseCmt": 69,
    "biliPlay": 4252,
    "neteaseFav": "999+"
  },
  "3358780011": {
    "neteaseCmt": 104,
    "biliPlay": 7950,
    "neteaseFav": "999+"
  },
  "3358780012": {
    "neteaseCmt": 250,
    "biliPlay": 955,
    "neteaseFav": "1w+"
  },
  "3358780013": {
    "neteaseCmt": 260,
    "biliPlay": 6161,
    "neteaseFav": "999+"
  },
  "3358780014": {
    "neteaseCmt": 23,
    "biliPlay": 3403,
    "neteaseFav": "999+"
  },
  "3358780015": {
    "neteaseCmt": 40,
    "biliPlay": 2725,
    "neteaseFav": "999+"
  },
  "3358780016": {
    "neteaseCmt": 253,
    "biliPlay": 209481,
    "neteaseFav": "999+"
  },
  "3358787316": {
    "neteaseCmt": 139,
    "biliPlay": 275,
    "neteaseFav": "999+"
  },
  "3358787317": {
    "neteaseCmt": 30,
    "biliPlay": 2738,
    "neteaseFav": "999+"
  },
  "3358787318": {
    "neteaseCmt": 82,
    "biliPlay": 5831,
    "neteaseFav": "999+"
  },
  "3358787319": {
    "neteaseCmt": 169,
    "biliPlay": 22795,
    "neteaseFav": "1w+"
  },
  "3358787320": {
    "neteaseCmt": 28,
    "biliPlay": 3769,
    "neteaseFav": "999+"
  },
  "3358787321": {
    "neteaseCmt": 45,
    "biliPlay": 2947,
    "neteaseFav": "999+"
  },
  "3358787322": {
    "neteaseCmt": 18,
    "biliPlay": 2502,
    "neteaseFav": "999+"
  },
  "3358787323": {
    "neteaseCmt": 28,
    "biliPlay": 1826,
    "neteaseFav": "999+"
  },
  "3358787324": {
    "neteaseCmt": 50,
    "biliPlay": 1743,
    "neteaseFav": "999+"
  },
  "3358787325": {
    "neteaseCmt": 33,
    "biliPlay": 1452,
    "neteaseFav": "875"
  },
  "3358787326": {
    "neteaseCmt": 55,
    "biliPlay": 1370,
    "neteaseFav": "999+"
  },
  "3358787327": {
    "neteaseCmt": 29,
    "biliPlay": 1447,
    "neteaseFav": "999+"
  },
  "3358787328": {
    "neteaseCmt": 11,
    "biliPlay": 1255,
    "neteaseFav": "713"
  },
  "3358787329": {
    "neteaseCmt": 44,
    "biliPlay": 2089,
    "neteaseFav": "999+"
  },
  "3358787330": {
    "neteaseCmt": 130,
    "biliPlay": 7755,
    "neteaseFav": "999+"
  },
  "3358787331": {
    "neteaseCmt": 35,
    "biliPlay": 2521,
    "neteaseFav": "999+"
  },
  "3358787332": {
    "neteaseCmt": 19,
    "biliPlay": 1588,
    "neteaseFav": "999+"
  },
  "3358787333": {
    "neteaseCmt": 62,
    "biliPlay": 1776,
    "neteaseFav": "999+"
  },
  "3358787334": {
    "neteaseCmt": 24,
    "biliPlay": 2457,
    "neteaseFav": "999+"
  },
  "3358787335": {
    "neteaseCmt": 583,
    "biliPlay": 38209,
    "neteaseFav": "1w+"
  },
  "3358787336": {
    "neteaseCmt": 410,
    "biliPlay": 15896,
    "neteaseFav": "1w+"
  },
  "3358787337": {
    "neteaseCmt": 31,
    "biliPlay": 2895,
    "neteaseFav": "999+"
  },
  "3358787338": {
    "neteaseCmt": 53,
    "biliPlay": 2621,
    "neteaseFav": "999+"
  },
  "3358787339": {
    "neteaseCmt": 105,
    "biliPlay": 16074,
    "neteaseFav": "999+"
  },
  "3358788978": {
    "neteaseCmt": 93,
    "biliPlay": 4890,
    "neteaseFav": "999+"
  },
  "3358788979": {
    "neteaseCmt": 64,
    "biliPlay": 3162,
    "neteaseFav": "999+"
  },
  "3358788980": {
    "neteaseCmt": 19,
    "biliPlay": 2586,
    "neteaseFav": "999+"
  },
  "3358788981": {
    "neteaseCmt": 21,
    "biliPlay": 2185,
    "neteaseFav": "999+"
  },
  "3358788982": {
    "neteaseCmt": 36,
    "biliPlay": 2838,
    "neteaseFav": "999+"
  },
  "3358788983": {
    "neteaseCmt": 25,
    "biliPlay": 1537,
    "neteaseFav": "750"
  },
  "3358788984": {
    "neteaseCmt": 71,
    "biliPlay": 2235,
    "neteaseFav": "999+"
  },
  "3358788985": {
    "neteaseCmt": 28,
    "biliPlay": 2018,
    "neteaseFav": "999+"
  },
  "3358788986": {
    "neteaseCmt": 19,
    "biliPlay": 1759,
    "neteaseFav": "999+"
  },
  "3358788987": {
    "neteaseCmt": 47,
    "biliPlay": 4377,
    "neteaseFav": "999+"
  },
  "3358788988": {
    "neteaseCmt": 58,
    "biliPlay": 6917,
    "neteaseFav": "999+"
  },
  "3358788989": {
    "neteaseCmt": 241,
    "biliPlay": 31568,
    "neteaseFav": "999+"
  },
  "3358806547": {
    "neteaseCmt": 91,
    "biliPlay": 3696,
    "neteaseFav": "999+"
  },
  "3358806548": {
    "neteaseCmt": 176,
    "biliPlay": 9309,
    "neteaseFav": "999+"
  },
  "3358806549": {
    "neteaseCmt": 156,
    "biliPlay": 11926,
    "neteaseFav": "999+"
  },
  "3358806550": {
    "neteaseCmt": 197,
    "biliPlay": 9004,
    "neteaseFav": "999+"
  },
  "3358806551": {
    "neteaseCmt": 44,
    "biliPlay": 3114,
    "neteaseFav": "999+"
  },
  "3358806552": {
    "neteaseCmt": 97,
    "biliPlay": 7998,
    "neteaseFav": "999+"
  },
  "3358806553": {
    "neteaseCmt": 780,
    "biliPlay": 82477,
    "neteaseFav": "1w+"
  },
  "3358807389": {
    "neteaseCmt": 25,
    "biliPlay": 3354,
    "neteaseFav": "999+"
  },
  "3358807390": {
    "neteaseCmt": 24,
    "biliPlay": 2368,
    "neteaseFav": "859"
  },
  "3358807391": {
    "neteaseCmt": 30,
    "biliPlay": 2144,
    "neteaseFav": "999+"
  },
  "3358807392": {
    "neteaseCmt": 12,
    "biliPlay": 1713,
    "neteaseFav": "873"
  },
  "3358807393": {
    "neteaseCmt": 22,
    "biliPlay": 2347,
    "neteaseFav": "999+"
  },
  "3358807394": {
    "neteaseCmt": 48,
    "biliPlay": 3520,
    "neteaseFav": "999+"
  },
  "3358807395": {
    "neteaseCmt": 45,
    "biliPlay": 2641,
    "neteaseFav": "999+"
  },
  "3358807396": {
    "neteaseCmt": 43,
    "biliPlay": 1991,
    "neteaseFav": "999+"
  },
  "3358807397": {
    "neteaseCmt": 47,
    "biliPlay": 2820,
    "neteaseFav": "999+"
  },
  "3358807398": {
    "neteaseCmt": 49,
    "biliPlay": 2463,
    "neteaseFav": "999+"
  },
  "3358807399": {
    "neteaseCmt": 973,
    "biliPlay": 56343,
    "neteaseFav": "1w+"
  },
  "3365985391": {
    "neteaseCmt": 38,
    "biliPlay": 13368,
    "neteaseFav": "940"
  },
  "3397873400": {
    "neteaseCmt": 86,
    "biliPlay": 130649,
    "neteaseFav": "999+"
  },
  "3397873401": {
    "neteaseCmt": 86,
    "biliPlay": 3025818,
    "neteaseFav": "999+"
  },
  "3411268289": {
    "neteaseCmt": 39,
    "biliPlay": 1766,
    "neteaseFav": "979"
  },
  "3411268290": {
    "neteaseCmt": 41,
    "biliPlay": 1383,
    "neteaseFav": "999+"
  },
  "3411268291": {
    "neteaseCmt": 45,
    "biliPlay": 1022,
    "neteaseFav": "957"
  },
  "3411268292": {
    "neteaseCmt": 235,
    "biliPlay": 6329,
    "neteaseFav": "1w+"
  },
  "3411268293": {
    "neteaseCmt": 34,
    "biliPlay": 1177,
    "neteaseFav": "999+"
  },
  "3411268294": {
    "neteaseCmt": 90,
    "biliPlay": 1581,
    "neteaseFav": "999+"
  },
  "3411268295": {
    "neteaseCmt": 127,
    "biliPlay": 2009,
    "neteaseFav": "999+"
  },
  "3411268296": {
    "neteaseCmt": 34,
    "biliPlay": 993,
    "neteaseFav": "999+"
  },
  "3411268297": {
    "neteaseCmt": 46,
    "biliPlay": 1202,
    "neteaseFav": "999+"
  },
  "3411268298": {
    "neteaseCmt": 126,
    "biliPlay": 2915,
    "neteaseFav": "999+"
  },
  "3411268299": {
    "neteaseCmt": 35,
    "biliPlay": 976,
    "neteaseFav": "999+"
  },
  "3411268300": {
    "neteaseCmt": 84,
    "biliPlay": 1018,
    "neteaseFav": "999+"
  },
  "3411268301": {
    "neteaseCmt": 37,
    "biliPlay": 714,
    "neteaseFav": "986"
  },
  "3411268302": {
    "neteaseCmt": 481,
    "biliPlay": 650,
    "neteaseFav": "1w+"
  },
  "3411268304": {
    "neteaseCmt": 46,
    "biliPlay": 374,
    "neteaseFav": "999+"
  },
  "3411268305": {
    "neteaseCmt": 40,
    "biliPlay": 738,
    "neteaseFav": "999+"
  },
  "3411268306": {
    "neteaseCmt": 20,
    "biliPlay": 580,
    "neteaseFav": "999+"
  },
  "3411268307": {
    "neteaseCmt": 26,
    "biliPlay": 744,
    "neteaseFav": "999+"
  },
  "3411268308": {
    "neteaseCmt": 36,
    "biliPlay": 1290,
    "neteaseFav": "999+"
  },
  "3411268309": {
    "neteaseCmt": 92,
    "biliPlay": 1407,
    "neteaseFav": "999+"
  },
  "3411268310": {
    "neteaseCmt": 40,
    "biliPlay": 716,
    "neteaseFav": "999+"
  },
  "3411268311": {
    "neteaseCmt": 57,
    "biliPlay": 1310,
    "neteaseFav": "999+"
  },
  "3411268312": {
    "neteaseCmt": 134,
    "biliPlay": 3380,
    "neteaseFav": "999+"
  },
  "3411268313": {
    "neteaseCmt": 51,
    "biliPlay": 832,
    "neteaseFav": "999+"
  },
  "3411268314": {
    "neteaseCmt": 44,
    "biliPlay": 661,
    "neteaseFav": "999+"
  },
  "3411268315": {
    "neteaseCmt": 97,
    "biliPlay": 52903,
    "neteaseFav": "999+"
  },
  "3411268316": {
    "neteaseCmt": 113,
    "biliPlay": 844,
    "neteaseFav": "999+"
  },
  "3411268912": {
    "neteaseCmt": 163,
    "biliPlay": 3928,
    "neteaseFav": "10w+"
  },
  "3411268913": {
    "neteaseCmt": 137,
    "biliPlay": 2683,
    "neteaseFav": "999+"
  },
  "3411268914": {
    "neteaseCmt": 108,
    "biliPlay": 1921,
    "neteaseFav": "999+"
  },
  "3411268915": {
    "neteaseCmt": 108,
    "biliPlay": 2083,
    "neteaseFav": "999+"
  },
  "3411268916": {
    "neteaseCmt": 39,
    "biliPlay": 1320,
    "neteaseFav": "999+"
  },
  "3411268917": {
    "neteaseCmt": 106,
    "biliPlay": 2513,
    "neteaseFav": "999+"
  },
  "3411268918": {
    "neteaseCmt": 331,
    "biliPlay": 10612,
    "neteaseFav": "1w+"
  },
  "3411268919": {
    "neteaseCmt": 104,
    "biliPlay": 1680,
    "neteaseFav": "999+"
  },
  "3411268920": {
    "neteaseCmt": 102,
    "biliPlay": 1533,
    "neteaseFav": "999+"
  },
  "3411268921": {
    "neteaseCmt": 115,
    "biliPlay": 2763,
    "neteaseFav": "999+"
  },
  "3411268922": {
    "neteaseCmt": 87,
    "biliPlay": 1998,
    "neteaseFav": "999+"
  },
  "3411268923": {
    "neteaseCmt": 80,
    "biliPlay": 2048,
    "neteaseFav": "999+"
  },
  "3411268924": {
    "neteaseCmt": 169,
    "biliPlay": 1254,
    "neteaseFav": "999+"
  },
  "3411268925": {
    "neteaseCmt": 45,
    "biliPlay": 675,
    "neteaseFav": "999+"
  },
  "3411268926": {
    "neteaseCmt": 83,
    "biliPlay": 2097,
    "neteaseFav": "999+"
  },
  "3411268927": {
    "neteaseCmt": 71,
    "biliPlay": 958,
    "neteaseFav": "999+"
  },
  "3411268928": {
    "neteaseCmt": 20,
    "biliPlay": 418,
    "neteaseFav": "999+"
  },
  "3411268929": {
    "neteaseCmt": 21,
    "biliPlay": 888,
    "neteaseFav": "999+"
  },
  "3411268930": {
    "neteaseCmt": 43,
    "biliPlay": 1095,
    "neteaseFav": "999+"
  },
  "3411268931": {
    "neteaseCmt": 38,
    "biliPlay": 667,
    "neteaseFav": "999+"
  },
  "3411268932": {
    "neteaseCmt": 54,
    "biliPlay": 665,
    "neteaseFav": "999+"
  },
  "3411268933": {
    "neteaseCmt": 86,
    "biliPlay": 745,
    "neteaseFav": "999+"
  },
  "3411268934": {
    "neteaseCmt": 627,
    "biliPlay": 19708,
    "neteaseFav": "1w+"
  },
  "3411282685": {
    "neteaseCmt": 45,
    "biliPlay": 2153,
    "neteaseFav": "999+"
  },
  "3411282686": {
    "neteaseCmt": 9,
    "biliPlay": 753,
    "neteaseFav": "674"
  },
  "3411282687": {
    "neteaseCmt": 20,
    "biliPlay": 597,
    "neteaseFav": "606"
  },
  "3411282688": {
    "neteaseCmt": 145,
    "biliPlay": 1956,
    "neteaseFav": "999+"
  },
  "3411282689": {
    "neteaseCmt": 116,
    "biliPlay": 1350,
    "neteaseFav": "999+"
  },
  "3411282690": {
    "neteaseCmt": 37,
    "biliPlay": 864,
    "neteaseFav": "999+"
  },
  "3411282691": {
    "neteaseCmt": 25,
    "biliPlay": 651,
    "neteaseFav": "999+"
  },
  "3411282692": {
    "neteaseCmt": 24,
    "biliPlay": 433,
    "neteaseFav": "836"
  },
  "3411282693": {
    "neteaseCmt": 26,
    "biliPlay": 419,
    "neteaseFav": "974"
  },
  "3411282694": {
    "neteaseCmt": 75,
    "biliPlay": 51,
    "neteaseFav": "999+"
  },
  "3411282695": {
    "neteaseCmt": 29,
    "biliPlay": 503,
    "neteaseFav": "999+"
  },
  "3411282696": {
    "neteaseCmt": 204,
    "biliPlay": 2240463,
    "neteaseFav": "999+"
  },
  "3411282697": {
    "neteaseCmt": 19,
    "biliPlay": 458,
    "neteaseFav": "832"
  },
  "3411282698": {
    "neteaseCmt": 68,
    "biliPlay": 509,
    "neteaseFav": "999+"
  },
  "3411282699": {
    "neteaseCmt": 38,
    "biliPlay": 770,
    "neteaseFav": "999+"
  },
  "3411282700": {
    "neteaseCmt": 29,
    "biliPlay": 353,
    "neteaseFav": "695"
  },
  "3411282701": {
    "neteaseCmt": 26,
    "biliPlay": 581,
    "neteaseFav": "999+"
  },
  "3411282702": {
    "neteaseCmt": 42,
    "biliPlay": 8762,
    "neteaseFav": "999+"
  },
  "3411282703": {
    "neteaseCmt": 187,
    "biliPlay": 6709,
    "neteaseFav": "999+"
  },
  "3411282704": {
    "neteaseCmt": 21,
    "biliPlay": 1026,
    "neteaseFav": "999+"
  },
  "3411282705": {
    "neteaseCmt": 82,
    "biliPlay": 1184,
    "neteaseFav": "999+"
  },
  "3411282706": {
    "neteaseCmt": 225,
    "biliPlay": null,
    "neteaseFav": "999+"
  },
  "3411282707": {
    "neteaseCmt": 33,
    "biliPlay": 870,
    "neteaseFav": "999+"
  },
  "3411282708": {
    "neteaseCmt": 68,
    "biliPlay": 2580,
    "neteaseFav": "999+"
  },
  "3411283496": {
    "neteaseCmt": 13,
    "biliPlay": 733,
    "neteaseFav": "845"
  },
  "3411283497": {
    "neteaseCmt": 29,
    "biliPlay": 614,
    "neteaseFav": "987"
  },
  "3411283498": {
    "neteaseCmt": 19,
    "biliPlay": 466,
    "neteaseFav": "855"
  },
  "3411283499": {
    "neteaseCmt": 34,
    "biliPlay": 496,
    "neteaseFav": "851"
  },
  "3411283500": {
    "neteaseCmt": 39,
    "biliPlay": 418,
    "neteaseFav": "999+"
  },
  "3411283501": {
    "neteaseCmt": 24,
    "biliPlay": 392,
    "neteaseFav": "679"
  },
  "3411283502": {
    "neteaseCmt": 17,
    "biliPlay": 2850,
    "neteaseFav": "609"
  },
  "3411283503": {
    "neteaseCmt": 37,
    "biliPlay": 461,
    "neteaseFav": "999+"
  },
  "3411283504": {
    "neteaseCmt": 32,
    "biliPlay": 762,
    "neteaseFav": "999+"
  },
  "3411283505": {
    "neteaseCmt": 19,
    "biliPlay": 992,
    "neteaseFav": "999+"
  },
  "3411283506": {
    "neteaseCmt": 20,
    "biliPlay": 492,
    "neteaseFav": "842"
  },
  "3411283507": {
    "neteaseCmt": 84,
    "biliPlay": 926,
    "neteaseFav": "999+"
  },
  "3411283508": {
    "neteaseCmt": 47,
    "biliPlay": 1206,
    "neteaseFav": "999+"
  },
  "3411283509": {
    "neteaseCmt": 232,
    "biliPlay": 873,
    "neteaseFav": "999+"
  },
  "3411283510": {
    "neteaseCmt": 38,
    "biliPlay": 615,
    "neteaseFav": "999+"
  },
  "3411283511": {
    "neteaseCmt": 44,
    "biliPlay": 1216,
    "neteaseFav": "999+"
  },
  "3411283512": {
    "neteaseCmt": 309,
    "biliPlay": 8750,
    "neteaseFav": "999+"
  },
  "3411283513": {
    "neteaseCmt": 578,
    "biliPlay": 345,
    "neteaseFav": "1w+"
  },
  "3437729483": {
    "neteaseCmt": 83,
    "biliPlay": 3341,
    "neteaseFav": null
  },
  "3437729484": {
    "neteaseCmt": 526,
    "biliPlay": 2303,
    "neteaseFav": null
  },
  "3437729485": {
    "neteaseCmt": 28,
    "biliPlay": 901,
    "neteaseFav": null
  },
  "3437729486": {
    "neteaseCmt": 37,
    "biliPlay": 959,
    "neteaseFav": null
  },
  "3437729487": {
    "neteaseCmt": 43,
    "biliPlay": 1125,
    "neteaseFav": null
  },
  "3437729488": {
    "neteaseCmt": 33,
    "biliPlay": 1080,
    "neteaseFav": null
  },
  "3437729489": {
    "neteaseCmt": 12,
    "biliPlay": 692,
    "neteaseFav": null
  },
  "3437729490": {
    "neteaseCmt": 20,
    "biliPlay": 643,
    "neteaseFav": "999+"
  },
  "3437729491": {
    "neteaseCmt": 53,
    "biliPlay": 960,
    "neteaseFav": null
  },
  "3437729492": {
    "neteaseCmt": 65,
    "biliPlay": 775,
    "neteaseFav": "999+"
  },
  "3437729493": {
    "neteaseCmt": 612,
    "biliPlay": 160321,
    "neteaseFav": null
  },
  "3437729494": {
    "neteaseCmt": 136,
    "biliPlay": 188,
    "neteaseFav": null
  },
  "3437729495": {
    "neteaseCmt": 71,
    "biliPlay": 188,
    "neteaseFav": "999+"
  },
  "3437729496": {
    "neteaseCmt": 61,
    "biliPlay": 527,
    "neteaseFav": "784"
  },
  "3437729497": {
    "neteaseCmt": 44,
    "biliPlay": 433,
    "neteaseFav": null
  },
  "3437729498": {
    "neteaseCmt": 48,
    "biliPlay": 407,
    "neteaseFav": null
  },
  "3437729499": {
    "neteaseCmt": 25,
    "biliPlay": 453,
    "neteaseFav": "935"
  },
  "3437729500": {
    "neteaseCmt": 18,
    "biliPlay": 522,
    "neteaseFav": "596"
  },
  "3437729501": {
    "neteaseCmt": 41,
    "biliPlay": 782,
    "neteaseFav": null
  },
  "3437729502": {
    "neteaseCmt": 816,
    "biliPlay": 5938,
    "neteaseFav": "1w+"
  },
  "3437729503": {
    "neteaseCmt": 48,
    "biliPlay": 1783,
    "neteaseFav": "999+"
  },
  "3437729504": {
    "neteaseCmt": 103,
    "biliPlay": 2183,
    "neteaseFav": "999+"
  },
  "3437729505": {
    "neteaseCmt": 51,
    "biliPlay": 2034,
    "neteaseFav": "999+"
  },
  "3437729506": {
    "neteaseCmt": 142,
    "biliPlay": 798,
    "neteaseFav": "999+"
  },
  "3437729507": {
    "neteaseCmt": 1035,
    "biliPlay": 57539,
    "neteaseFav": "1w+"
  },
  "3437729508": {
    "neteaseCmt": 51,
    "biliPlay": 1741,
    "neteaseFav": "999+"
  },
  "3437729509": {
    "neteaseCmt": 55,
    "biliPlay": 1076,
    "neteaseFav": "999+"
  },
  "3437729510": {
    "neteaseCmt": 19,
    "biliPlay": 835,
    "neteaseFav": "999+"
  },
  "3437729511": {
    "neteaseCmt": 147,
    "biliPlay": 45034,
    "neteaseFav": "1w+"
  },
  "3437729512": {
    "neteaseCmt": 178,
    "biliPlay": 34361,
    "neteaseFav": "1w+"
  },
  "3437729513": {
    "neteaseCmt": 855,
    "biliPlay": 275624,
    "neteaseFav": null
  },
  "3437729514": {
    "neteaseCmt": 28,
    "biliPlay": 1096,
    "neteaseFav": "999+"
  },
  "3437729515": {
    "neteaseCmt": 48,
    "biliPlay": 1251,
    "neteaseFav": null
  },
  "3437729516": {
    "neteaseCmt": 91,
    "biliPlay": 3811,
    "neteaseFav": "999+"
  },
  "3437729517": {
    "neteaseCmt": 60,
    "biliPlay": 1266,
    "neteaseFav": "999+"
  },
  "3437729518": {
    "neteaseCmt": 69,
    "biliPlay": 1737,
    "neteaseFav": null
  },
  "3437729519": {
    "neteaseCmt": 51,
    "biliPlay": 960,
    "neteaseFav": "999+"
  },
  "3437729520": {
    "neteaseCmt": 29,
    "biliPlay": 767,
    "neteaseFav": "999+"
  },
  "3437729521": {
    "neteaseCmt": 21,
    "biliPlay": 654,
    "neteaseFav": null
  },
  "3437729522": {
    "neteaseCmt": 212,
    "biliPlay": 5412,
    "neteaseFav": "999+"
  },
  "3437729523": {
    "neteaseCmt": 52,
    "biliPlay": 1449,
    "neteaseFav": "999+"
  },
  "3437729524": {
    "neteaseCmt": 34,
    "biliPlay": 746,
    "neteaseFav": null
  },
  "3437729525": {
    "neteaseCmt": 14,
    "biliPlay": 658,
    "neteaseFav": "999+"
  },
  "3437729526": {
    "neteaseCmt": 28,
    "biliPlay": 489,
    "neteaseFav": null
  },
  "3437729527": {
    "neteaseCmt": 105,
    "biliPlay": 1213,
    "neteaseFav": null
  },
  "3437729528": {
    "neteaseCmt": 61,
    "biliPlay": 632,
    "neteaseFav": null
  },
  "3437729529": {
    "neteaseCmt": 95,
    "biliPlay": 789,
    "neteaseFav": null
  },
  "3437729530": {
    "neteaseCmt": 177,
    "biliPlay": 1210,
    "neteaseFav": "999+"
  },
  "3437729531": {
    "neteaseCmt": 129,
    "biliPlay": 5060,
    "neteaseFav": null
  },
  "3437730032": {
    "neteaseCmt": 645,
    "biliPlay": 2896,
    "neteaseFav": null
  },
  "3437730033": {
    "neteaseCmt": 35,
    "biliPlay": 1254,
    "neteaseFav": "999+"
  },
  "3437730034": {
    "neteaseCmt": 56,
    "biliPlay": 1734,
    "neteaseFav": "999+"
  },
  "3437730035": {
    "neteaseCmt": 21,
    "biliPlay": 818,
    "neteaseFav": null
  },
  "3437730036": {
    "neteaseCmt": 56,
    "biliPlay": 1189,
    "neteaseFav": null
  },
  "3437730037": {
    "neteaseCmt": 99,
    "biliPlay": 2276,
    "neteaseFav": null
  },
  "3437730038": {
    "neteaseCmt": 24,
    "biliPlay": 1185,
    "neteaseFav": null
  },
  "3437730039": {
    "neteaseCmt": 32,
    "biliPlay": 1036,
    "neteaseFav": null
  },
  "3437730040": {
    "neteaseCmt": 98,
    "biliPlay": 7331,
    "neteaseFav": "999+"
  },
  "3437730041": {
    "neteaseCmt": 32,
    "biliPlay": 635,
    "neteaseFav": null
  },
  "3437730042": {
    "neteaseCmt": 202,
    "biliPlay": 96,
    "neteaseFav": "1w+"
  },
  "3437730043": {
    "neteaseCmt": 36,
    "biliPlay": 188,
    "neteaseFav": "744"
  },
  "3437730044": {
    "neteaseCmt": 198,
    "biliPlay": 4937,
    "neteaseFav": null
  },
  "3437730045": {
    "neteaseCmt": 152,
    "biliPlay": 2320,
    "neteaseFav": "999+"
  },
  "3437730046": {
    "neteaseCmt": 75,
    "biliPlay": 1876,
    "neteaseFav": "999+"
  },
  "3437730047": {
    "neteaseCmt": 55,
    "biliPlay": 1569,
    "neteaseFav": "999+"
  },
  "3437730048": {
    "neteaseCmt": 84,
    "biliPlay": 23560,
    "neteaseFav": "999+"
  },
  "3437730049": {
    "neteaseCmt": 53,
    "biliPlay": 1311,
    "neteaseFav": "999+"
  },
  "3437730050": {
    "neteaseCmt": 166,
    "biliPlay": 553,
    "neteaseFav": "999+"
  },
  "3437730051": {
    "neteaseCmt": 19,
    "biliPlay": 1034,
    "neteaseFav": "999+"
  },
  "3437730052": {
    "neteaseCmt": 125,
    "biliPlay": 2479,
    "neteaseFav": "999+"
  },
  "3437730053": {
    "neteaseCmt": 113,
    "biliPlay": 8298,
    "neteaseFav": "999+"
  },
  "3437730054": {
    "neteaseCmt": 54,
    "biliPlay": 2009,
    "neteaseFav": "999+"
  },
  "3437730055": {
    "neteaseCmt": 44,
    "biliPlay": 957,
    "neteaseFav": "999+"
  },
  "3437730056": {
    "neteaseCmt": 72,
    "biliPlay": 1107,
    "neteaseFav": "999+"
  },
  "3437730057": {
    "neteaseCmt": 44,
    "biliPlay": 1505,
    "neteaseFav": null
  },
  "3437730058": {
    "neteaseCmt": 78,
    "biliPlay": 1439,
    "neteaseFav": null
  },
  "3437730059": {
    "neteaseCmt": 97,
    "biliPlay": 2106,
    "neteaseFav": "999+"
  },
  "3437730060": {
    "neteaseCmt": 51,
    "biliPlay": 1312,
    "neteaseFav": "1w+"
  },
  "3437730061": {
    "neteaseCmt": 45,
    "biliPlay": 78846,
    "neteaseFav": null
  },
  "3437730062": {
    "neteaseCmt": 30,
    "biliPlay": 725,
    "neteaseFav": null
  },
  "3437730063": {
    "neteaseCmt": 54,
    "biliPlay": 785,
    "neteaseFav": "999+"
  },
  "3437730064": {
    "neteaseCmt": 30,
    "biliPlay": 736,
    "neteaseFav": null
  },
  "3437730065": {
    "neteaseCmt": 29,
    "biliPlay": 715,
    "neteaseFav": "999+"
  },
  "3437730066": {
    "neteaseCmt": 88,
    "biliPlay": 8524,
    "neteaseFav": null
  },
  "3437730067": {
    "neteaseCmt": 107,
    "biliPlay": 1041,
    "neteaseFav": "999+"
  },
  "3437730068": {
    "neteaseCmt": 43,
    "biliPlay": 633,
    "neteaseFav": null
  },
  "3437730069": {
    "neteaseCmt": 363,
    "biliPlay": 2079,
    "neteaseFav": null
  },
  "3437730070": {
    "neteaseCmt": 24,
    "biliPlay": 526,
    "neteaseFav": null
  },
  "3437730071": {
    "neteaseCmt": 39,
    "biliPlay": 595,
    "neteaseFav": null
  },
  "3437730072": {
    "neteaseCmt": 88,
    "biliPlay": 101,
    "neteaseFav": "999+"
  },
  "3437730073": {
    "neteaseCmt": 427,
    "biliPlay": 133462,
    "neteaseFav": null
  },
  "3437730074": {
    "neteaseCmt": 142,
    "biliPlay": 1293,
    "neteaseFav": null
  },
  "3437730695": {
    "neteaseCmt": 32,
    "biliPlay": 832,
    "neteaseFav": "986"
  },
  "3437730696": {
    "neteaseCmt": 47,
    "biliPlay": 776,
    "neteaseFav": null
  },
  "3437730697": {
    "neteaseCmt": 74,
    "biliPlay": 1427,
    "neteaseFav": null
  },
  "3437730698": {
    "neteaseCmt": 192,
    "biliPlay": 5941,
    "neteaseFav": "999+"
  },
  "3437733163": {
    "neteaseCmt": 17,
    "biliPlay": 746,
    "neteaseFav": "629"
  },
  "3437733164": {
    "neteaseCmt": 43,
    "biliPlay": 2487,
    "neteaseFav": null
  },
  "3437733165": {
    "neteaseCmt": 260,
    "biliPlay": 174072,
    "neteaseFav": "1w+"
  },
  "3437733166": {
    "neteaseCmt": 204,
    "biliPlay": 795,
    "neteaseFav": "999+"
  },
  "3437733167": {
    "neteaseCmt": 37,
    "biliPlay": 1736,
    "neteaseFav": null
  },
  "3437733168": {
    "neteaseCmt": 84,
    "biliPlay": 3295,
    "neteaseFav": "999+"
  },
  "3453918279": {
    "neteaseCmt": 703,
    "biliPlay": 1229,
    "neteaseFav": null
  },
  "3453918280": {
    "neteaseCmt": 63,
    "biliPlay": 786,
    "neteaseFav": null
  },
  "3453918921": {
    "neteaseCmt": 40,
    "biliPlay": 1229,
    "neteaseFav": null
  }
};

/* 获取曲目完整数据（严格真实版）
 * 曲目级只保留两个真实可查指标：
 *   neteaseCmt → 网易云单曲评论总数（TRACK_REAL，真实接口）
 *   biliPlay   → B站标题确实包含曲名的音乐视频 / 官方同名 PV 播放量（TRACK_REAL，真实接口，逐条裁定）
 * 网易云收藏数及单曲收藏/评论均无公开接口，一律置 null（前端清空不显示，不捏造）。
 * 不再使用 popularity / region_avg / version_est 等任何推算值。
 */
function getTrackFullData(album, track) {
  const real = (typeof TRACK_REAL !== 'undefined' && track.ncmId) ? TRACK_REAL[track.ncmId] : null;
  const neteaseCmt = real && typeof real.neteaseCmt === 'number' ? real.neteaseCmt : null;
  const biliPlay = real && typeof real.biliPlay === 'number' ? real.biliPlay : null;
  const hasReal = (neteaseCmt !== null) || (biliPlay !== null);

  return {
    albumId: album.id,
    albumName: album.name,
    albumType: album.type,
    albumRegion: album.region,
    albumVersion: album.version,
    trackName: track.name,
    neteaseUrl: track.neteaseUrl,
    bilibiliUrl: track.bilibiliUrl,
    ncmId: track.ncmId,
    neteaseCmt,            // 真实：网易云评论数（可能为 null）
    biliPlay,              // 真实：B站相关视频播放量（可能为 null）
    neteaseFav: real && typeof real.neteaseFav === 'string' ? real.neteaseFav : null,  // 真实：客户端 UI 红心数显示值（687/999+/1w+/10w+/100w+）
    popularity: 0,
    dataSource: hasReal ? 'real' : 'unverified'
  };
}

/* 按曲名取真实数据（先查专辑曲目库，再查补充表），返回 {neteaseCmt, biliPlay}，无则 null */
function getRealByName(name) {
  const n = (name || '').trim();
  if (!n) return null;
  if (typeof ALBUMS !== 'undefined') {
    for (const album of ALBUMS) {
      const t = album.tracks.find(x => x.name === n || (x.name.split(' ')[0] || '') === n);
      if (t && t.ncmId && typeof TRACK_REAL !== 'undefined' && TRACK_REAL[t.ncmId]) {
        const r = TRACK_REAL[t.ncmId];
        return { neteaseCmt: r.neteaseCmt, biliPlay: r.biliPlay, neteaseFav: r.neteaseFav ?? null };
      }
    }
  }
  if (typeof TRACK_EXTRA !== 'undefined' && TRACK_EXTRA[n]) {
    const r = TRACK_EXTRA[n];
    // TRACK_EXTRA 仅存评论/播放；有 ncmId 时回查 TRACK_REAL 取红心数实测标签
    const tr = (r.ncmId && typeof TRACK_REAL !== 'undefined') ? TRACK_REAL[r.ncmId] : null;
    return { neteaseCmt: r.neteaseCmt, biliPlay: r.biliPlay, neteaseFav: (tr && typeof tr.neteaseFav === 'string') ? tr.neteaseFav : null };
  }
  return null;
}

/* 从ALBUMS获取特定地区的所有曲目数据 */
function getTracksByRegion(regionId) {
  const results = [];
  ALBUMS.forEach(album => {
    if (album.region === regionId) {
      album.tracks.forEach(track => {
        if (track.realData !== false) {
          results.push(getTrackFullData(album, track));
        }
      });
    }
  });
  // 统一使用 getTrackHeatScore（网易云评论 + B站播放的对数归一化加权），避免量纲混加的旧排序
  const heatOf = t => (typeof getTrackHeatScore === 'function') ? getTrackHeatScore(t) : 0;
  return results.sort((a, b) => heatOf(b) - heatOf(a));
}

/* 从ALBUMS获取角色名直接匹配的曲目。
 * 仅保留可核实专辑条目，不用同地区热门曲补全；地区推荐须单独调用 getTracksByRegion。
 */
function getTracksByCharacter(characterName) {
  const char = CHARACTERS.find(c => c.name === characterName);
  if (!char) return [];

  const charNames = [...new Set([characterName, char.name, char.name.replace(/[·・]/g, '')]
    .filter(Boolean)
    .map(n => String(n).trim().toLowerCase())
    .filter(Boolean))];
  const directMatches = ALBUMS.flatMap(album =>
    album.tracks
      .filter(t => t.realData !== false && typeof t.name === 'string' &&
        charNames.some(n => t.name.toLowerCase().includes(n)))
      .map(t => getTrackFullData(album, t))
  );

  const heatOf = t => (typeof getTrackHeatScore === 'function') ? getTrackHeatScore(t) : 0;
  return directMatches.sort((a, b) => heatOf(b) - heatOf(a))
    .filter((t, i, arr) => arr.findIndex(x => x.trackName === t.trackName) === i);
}

/* 网易云红心数标签 → 下限值（仅用于排序/加权，展示仍用原始标签，不捏造精确值）
 * 客户端显示口径：<1000 精确；999+ = [1000,1万)；1w+ = [1万,10万)；10w+ = [10万,100万)；100w+ = ≥100万
 */
function favLowerBound(fav) {
  if (fav === null || fav === undefined) return null;
  if (typeof fav === 'number') return fav;
  const s = String(fav).trim();
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  if (s === '999+') return 1000;
  if (s === '1w+' || s === '万人') return 10000;
  if (s === '10w+' || s === '十万人') return 100000;
  if (s === '100w+' || s === '百万人') return 1000000;
  if (s === '1000w+' || s === '千万人') return 10000000;
  return null;
}

/* 曲目热度分（0-100）
 * 基于三个真实指标，按对数归一化后加权：
 *   网易云红心数（权重 0.3，按下限值计，100 万红心视为满分）
 *   网易云评论数（权重 0.3，10 万条评论视为满分）
 *   B站相关视频播放量（权重 0.4，1000 万播放视为满分）
 * 缺项时按可用指标的权重重新归一；都没有则返回 0（不估算、不捏造）。
 */
function getTrackHeatScore(trackData) {
  const cmt = typeof trackData.neteaseCmt === 'number' ? trackData.neteaseCmt : null;
  const play = typeof trackData.biliPlay === 'number' ? trackData.biliPlay : null;
  const fav = favLowerBound(trackData.neteaseFav);
  const parts = [];
  if (fav !== null) parts.push({ w: 0.3, v: Math.min(1, Math.log10(1 + fav) / 6) });
  if (cmt !== null) parts.push({ w: 0.3, v: Math.min(1, Math.log10(1 + cmt) / 5) });
  if (play !== null) parts.push({ w: 0.4, v: Math.min(1, Math.log10(1 + play) / 7) });
  if (!parts.length) return 0;
  const wsum = parts.reduce((s, p) => s + p.w, 0);
  const score = parts.reduce((s, p) => s + p.w * p.v, 0) / wsum;
  return Math.max(1, Math.min(100, Math.round(score * 100)));
}

/* 获取所有专辑的曲目汇总数据（用于全局排行榜） */
function getAllTracksSummary() {
  const allTracks = [];
  ALBUMS.forEach(album => {
    album.tracks.forEach(track => {
      if (track.realData !== false) {
        const full = getTrackFullData(album, track);
        full.heatScore = getTrackHeatScore(full);
        allTracks.push(full);
      }
    });
  });
  return allTracks.sort((a, b) => b.heatScore - a.heatScore);
}

/* ==================== 统计分析公共函数（全站统一口径） ==================== */
/* 说明：所有页面共用同一套描述统计与相关分析实现，避免各页自行计算导致口径不一致。 */
function statMean(arr) {
  const a = (arr || []).filter(v => typeof v === 'number' && isFinite(v));
  return a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
}

function statQuantile(arr, q) {
  const a = (arr || []).filter(v => typeof v === 'number' && isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return 0;
  const pos = (a.length - 1) * Math.min(1, Math.max(0, q));
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return lo === hi ? a[lo] : a[lo] + (a[hi] - a[lo]) * (pos - lo);
}

function statMedian(arr) { return statQuantile(arr, 0.5); }
function statQ1(arr) { return statQuantile(arr, 0.25); }
function statQ3(arr) { return statQuantile(arr, 0.75); }
function statIQR(arr) { return statQ3(arr) - statQ1(arr); }

/* 变异系数（离散程度 / 均值），用于跨指标可比地衡量波动 */
function statCV(arr) {
  const m = statMean(arr);
  if (!m) return null;
  const sd = Math.sqrt(statMean(arr.map(v => Math.pow(v - m, 2))));
  return sd / m;
}

/* 皮尔逊相关系数；样本量不足 3 或任一方差为 0 时返回 null */
function statPearson(xs, ys) {
  const pairs = xs.map((x, i) => [x, ys[i]]).filter(([x, y]) =>
    typeof x === 'number' && typeof y === 'number' && isFinite(x) && isFinite(y));
  if (pairs.length < 3) return null;
  const mx = statMean(pairs.map(p => p[0]));
  const my = statMean(pairs.map(p => p[1]));
  let num = 0, dx = 0, dy = 0;
  pairs.forEach(([x, y]) => {
    num += (x - mx) * (y - my);
    dx += Math.pow(x - mx, 2);
    dy += Math.pow(y - my, 2);
  });
  if (!dx || !dy) return null;
  return num / Math.sqrt(dx * dy);
}

/* 相关系数强度分级（Cohen 经验阈值，仅作描述性标注，不作因果推断） */
function statCorrLabel(r) {
  if (r === null) return '样本不足';
  const a = Math.abs(r);
  if (a >= 0.7) return '强';
  if (a >= 0.4) return '中等';
  if (a >= 0.2) return '弱';
  return '极弱/无';
}

/* 百分位排名：v 在 arr 中的位置（0-100，越高越靠前） */
function statPercentileRank(arr, v) {
  const a = (arr || []).filter(x => typeof x === 'number' && isFinite(x));
  if (!a.length) return null;
  const below = a.filter(x => x < v).length;
  const equal = a.filter(x => x === v).length;
  return ((below + equal * 0.5) / a.length) * 100;
}

/* 可核实曲目普查：合并官方专辑曲目与剧情/地区补充曲目，按中文曲名去重。
 * 仅收录至少具备一项真实指标（网易云评论数 / B站相关视频播放量）的曲目，
 * 无真实来源一律不计入样本（不估算、不插值）。 */
function getVerifiedTrackCensus() {
  const out = [];
  const baseName = n => (String(n || '').split(' ')[0] || '').trim();
  // 同曲多源去重：基础曲名完全相同或存在包含关系，且实测指标数值一致 → 判定为同一首
  //（如「神女劈观」与「神女劈观·唤情 Devastation and Redemption」、「蒙德」与「蒙德城」）
  const seenList = [];
  const isDup = (key, cmt, play) => seenList.some(s => {
    // 基础曲名完全相同视为同一首（同一曲目在多张专辑中重复收录）
    if (s.key === key) return true;
    const nameHit = s.key.indexOf(key) === 0 || key.indexOf(s.key) === 0;
    if (!nameHit) return false;
    // 优先用网易云评论数比对，缺失时才退回 B站播放量，避免不同曲目因共用同一支 PV 被误合并
    if (cmt !== null && s.cmt !== null) return s.cmt === cmt;
    if (play !== null && s.play !== null) return s.play === play;
    return false;
  });

  ALBUMS.forEach(album => {
    album.tracks.forEach(track => {
      if (track.realData === false) return;
      const real = (typeof TRACK_REAL !== 'undefined' && track.ncmId) ? TRACK_REAL[track.ncmId] : null;
      const cmt = real && typeof real.neteaseCmt === 'number' ? real.neteaseCmt : null;
      const play = real && typeof real.biliPlay === 'number' ? real.biliPlay : null;
      const fav = real && typeof real.neteaseFav === 'string' ? real.neteaseFav : null;
      if (cmt === null && play === null) return;
      const name = (track.name || '').trim();
      const key = baseName(name);
      if (!key || isDup(key, cmt, play)) return;
      seenList.push({ key, cmt, play });
      out.push({ name, region: album.region, version: album.version, type: album.type, album: album.name, cmt, play, fav });
    });
  });

  const extras = [
    ...(typeof STORY_TRACKS !== 'undefined' ? STORY_TRACKS : []).map(t => ({ ...t, type: '剧情曲' })),
    ...Object.entries(typeof REGION_TRACKS !== 'undefined' ? REGION_TRACKS : {})
      .flatMap(([rid, arr]) => arr.map(t => ({ ...t, region: rid, type: '地区BGM' })))
  ];
  extras.forEach(t => {
    const key = baseName(t.name);
    if (!key) return;
    const r = (typeof getRealByName === 'function') ? getRealByName(t.name) : null;
    if (!r || (typeof r.neteaseCmt !== 'number' && typeof r.biliPlay !== 'number')) return;
    const cmt = typeof r.neteaseCmt === 'number' ? r.neteaseCmt : null;
    const play = typeof r.biliPlay === 'number' ? r.biliPlay : null;
    const fav = typeof r.neteaseFav === 'string' ? r.neteaseFav : null;
    if (isDup(key, cmt, play)) return;
    seenList.push({ key, cmt, play });
    out.push({
      name: (t.name || '').trim(), region: t.region, version: t.version, type: t.type, album: null,
      cmt, play, fav
    });
  });
  return out;
}
