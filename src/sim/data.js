// All tunable numbers and player-facing text for the rules live here.
// Distances are world units (one hex step is about 1.73), times are seconds.

export const ELEMENTS = {
  thorn: { name: "棘", color: 0xb8e06a },
  water: { name: "水", color: 0x4fc3ff },
  frost: { name: "霜", color: 0xa8ecff },
  fire: { name: "火", color: 0xff7a3c },
  volt: { name: "雷", color: 0xc89bff },
  spore: { name: "孢", color: 0xb5e34a },
  heavy: { name: "岩", color: 0xd9b98a },
  wind: { name: "风", color: 0xc9ffe6 },
  light: { name: "光", color: 0xffe9a0 },
};

export const WARDENS = {
  thorn: {
    name: "棘弩", title: "蕨弓手", element: "thorn", cost: 50, hp: 260, unlock: 1,
    range: 5.2, rate: 0.72, dmg: 12,
    desc: "把两片蕨叶拉成弓，向单个敌人射出尖棘。便宜可靠，也能打到飞行敌人。",
    evo: [
      { name: "连珠棘", desc: "每次连射三支棘刺", burst: 3, dmgMul: 0.72 },
      { name: "穿云棘", desc: "重弩：伤害 ×3.2，贯穿一线，射程 +2，带「岩」属性，射速减半", pierce: true, dmgMul: 3.2, rateMul: 2, rangeAdd: 2, element: "heavy" },
    ],
  },
  dew: {
    name: "露铃", title: "聚光者", element: "light", cost: 60, hp: 180, unlock: 1,
    range: 3, rate: 9, dmg: 0, yield: 9,
    desc: "夜里每 9 秒摇响一次，凝出露光。越早种下，后面越宽裕。",
    evo: [
      { name: "丰露铃", desc: "产量 ×2.2", yieldMul: 2.2 },
      { name: "安魂铃", desc: "铃声减速周围敌人，并为附近芽灵疗伤", soothe: true, rangeAdd: 1, yieldMul: 1.1 },
    ],
  },
  tide: {
    name: "潮笛", title: "管风琴", element: "water", cost: 80, hp: 280, unlock: 1,
    range: 4.9, rate: 1.35, dmg: 13, splash: 1.25, wet: 4.5,
    desc: "喷出水弹，溅湿一片敌人。唯一能种在浅水里的芽灵，在水中射速 +30%。",
    evo: [
      { name: "海啸管", desc: "溅射范围 +70%，把敌人往回冲", splashMul: 1.7, knock: 0.7, dmgMul: 1.15 },
      { name: "涌泉管", desc: "落点留下 5 秒水洼，持续打湿并减速", puddle: true },
    ],
  },
  stone: {
    name: "岩根", title: "老树桩", element: "heavy", cost: 80, hp: 950, unlock: 1,
    range: 2.3, rate: 1.9, dmg: 34, taunt: 4,
    desc: "吸引身边 4 个地面敌人停下来打它，并挥拳砸地。能砸碎冻结的敌人。",
    evo: [
      { name: "山岳", desc: "生命 ×2.2，持续自愈，反弹近战伤害", hpMul: 2.2, regen: 28, reflect: 14 },
      { name: "震地者", desc: "范围 +0.9，砸地令敌人眩晕 0.7 秒", rangeAdd: 0.9, stun: 0.7, dmgMul: 1.35 },
    ],
  },
  cinder: {
    name: "烬百合", title: "吐火花", element: "fire", cost: 100, hp: 260, unlock: 2,
    range: 3.5, rate: 0.2, dmg: 5, cone: 0.62, burn: 3,
    desc: "近距离扇形喷火，点燃扫过的每一个敌人。怕远，喜欢拐角。",
    evo: [
      { name: "龙焰百合", desc: "射程 +1.3，伤害再提高 25%", rangeAdd: 1.3, dmgMul: 1.25 },
      { name: "熔种百合", desc: "脚下路面持续燃烧，踏过就受伤", lava: true },
    ],
  },
  frost: {
    name: "霜莲", title: "冰晶舞者", element: "frost", cost: 90, hp: 240, unlock: 2,
    range: 3.2, rate: 1.7, dmg: 9, chill: 2.6,
    desc: "旋转绽放，寒气让周围敌人慢 38%。遇到潮湿的敌人会直接冻住。",
    evo: [
      { name: "永冻莲", desc: "每第 4 次绽放直接冻结范围内敌人", deepFreeze: true },
      { name: "冰棱莲", desc: "改为射出三枚追踪冰棱，射程 +2.2", shards: 3, rangeAdd: 2.2, dmgMul: 1.7 },
    ],
  },
  spore: {
    name: "孢伞", title: "蘑菇臼炮", element: "spore", cost: 110, hp: 280, unlock: 3,
    range: 7.6, min: 2, rate: 2.7, dmg: 24, splash: 1.45, cloud: 3.2, cloudDps: 8,
    desc: "超远距离抛射孢子弹，留下毒雾。毒雾遇火会爆炸。不能攻击贴身敌人与飞行敌人。",
    evo: [
      { name: "群孢伞", desc: "一次抛出三枚孢子弹", bombs: 3, dmgMul: 0.75 },
      { name: "蚀菌伞", desc: "毒雾溶解护甲，中毒者受到的伤害 +25%", corrode: true },
    ],
  },
  volt: {
    name: "雷蕨", title: "卷芽线圈", element: "volt", cost: 120, hp: 240, unlock: 3,
    range: 5, rate: 1.45, dmg: 25, chain: 2,
    desc: "闪电在敌人间跳跃。打中潮湿的敌人会感电，一路传给所有湿漉漉的同伴。",
    evo: [
      { name: "雷网蕨", desc: "跳跃次数 +4，跳跃不衰减", chainAdd: 4, noFalloff: true },
      { name: "天罚蕨", desc: "召来落雷：伤害 ×3.4 并眩晕 0.8 秒，射速减慢", dmgMul: 3.4, rateMul: 2, stun: 0.8, strike: true },
    ],
  },
  gale: {
    name: "风絮", title: "旋转绒球", element: "wind", cost: 100, hp: 220, unlock: 4,
    range: 3.9, rate: 3.2, dmg: 10, knock: 1.15, aura: 0.2, auraRange: 2.7,
    desc: "周围芽灵攻速 +20%，并定期吹出狂风把敌人往回推，把毒和火一起吹散。",
    evo: [
      { name: "风眼", desc: "攻速光环提升到 +38%", auraMul: 1.9 },
      { name: "飓风", desc: "推力 ×1.8，伤害 ×4，射程 +0.8", knockMul: 1.8, dmgMul: 4, rangeAdd: 0.8 },
    ],
  },
  dawn: {
    name: "曦塔", title: "棱镜之花", element: "light", cost: 170, hp: 260, unlock: 5,
    range: 6.2, rate: 0.1, dmg: 2.6, ramp: 5, rampTime: 3.2,
    desc: "聚焦一道光束，盯得越久越烫，3 秒后达到 5 倍伤害。首领克星。",
    evo: [
      { name: "三棱曦塔", desc: "光束同时照射 3 个目标", beams: 3, dmgMul: 0.8 },
      { name: "曜日曦塔", desc: "升温上限提高到 9 倍", ramp: 9 },
    ],
  },
};
export const WARDEN_KEYS = Object.keys(WARDENS);
export const LEVEL_POWER = [1, 1.65, 2.5];
export const LEVEL_HP = [1, 1.4, 1.9];

export const FOES = {
  scuttler: { name: "锈壳虫", hp: 46, speed: 1.12, reward: 4, toll: 1, threat: 1, size: 0.42,
    desc: "齿轮腿的小东西，单个不起眼，成群最烦。" },
  springer: { name: "簧跃者", hp: 40, speed: 1.75, reward: 5, toll: 1, threat: 1.5, size: 0.42, leap: true,
    desc: "弹簧独脚，再高的断崖也能一跃而上，不理会你抬高的地形。" },
  kettle: { name: "壶甲兵", hp: 190, speed: 0.78, reward: 9, toll: 2, threat: 3.4, size: 0.6, armor: 7,
    desc: "厚铁壶身，每次受击减免 7 点。用重击、持续伤害或蚀菌对付。" },
  moth: { name: "灯蛾机", hp: 72, speed: 1.15, reward: 7, toll: 1, threat: 2.2, size: 0.5, fly: true,
    desc: "扑着铁皮翅膀直线飞向心树，无视地形。" },
  saw: { name: "伐根锯", hp: 270, speed: 0.85, reward: 13, toll: 2, threat: 4.4, size: 0.62, siege: 46, armor: 2,
    desc: "见到芽灵就停下来锯。让岩根顶在前面。" },
  mender: { name: "补伞匠", hp: 150, speed: 0.86, reward: 11, toll: 1, threat: 3.4, size: 0.5, heal: 0.09,
    desc: "撑着破伞的修理工，每 3 秒修好周围同伴。优先处理。" },
  brood: { name: "罐巢", hp: 210, speed: 0.72, reward: 8, toll: 2, threat: 4.2, size: 0.62, spawn: 4,
    desc: "一只塞满锈壳虫的罐子，打碎后会涌出 4 只。" },
  magnet: { name: "磁冠", hp: 220, speed: 0.8, reward: 12, toll: 1, threat: 4.6, size: 0.55, ward: 2.5,
    desc: "磁场让周围同伴受到的伤害减半，但保护不了它自己。" },
  dredger: { name: "掘岛蟹", hp: 1700, speed: 0.5, reward: 90, toll: 10, threat: 20, size: 1.25, armor: 4, boss: true,
    desc: "首领。每隔几秒重踏地面，震伤并震晕周围芽灵；半血后狂暴并抖落锈壳虫。" },
  bell: { name: "空钟", hp: 2100, speed: 0.42, reward: 110, toll: 10, threat: 24, size: 1.2, fly: true, boss: true,
    desc: "首领。悬在半空的无舌巨钟，钟声让附近芽灵沉默，让锈潮加速。" },
  sun: { name: "锈日", hp: 5200, speed: 0.34, reward: 200, toll: 20, threat: 50, size: 1.5, armor: 4, boss: true,
    desc: "最终首领。三重铁环裹着将熄的太阳，会用光矛点杀芽灵，两次日蚀时无敌并召来援军。" },
};

export const REACTIONS = {
  shock: { name: "感电", color: "#c89bff", how: "潮湿 + 雷", desc: "电流传遍附近所有潮湿敌人" },
  freeze: { name: "冻结", color: "#a8ecff", how: "潮湿 + 霜", desc: "原地冻住 1.8 秒" },
  shatter: { name: "碎冰", color: "#ffffff", how: "冻结 + 岩", desc: "巨额伤害并溅射冰屑" },
  sporeburst: { name: "孢爆", color: "#d6f25a", how: "中毒 + 火", desc: "毒雾引爆，范围伤害" },
  steam: { name: "蒸汽", color: "#ffd9c0", how: "燃烧 + 水", desc: "灼伤并减速 2 秒" },
  melt: { name: "融击", color: "#ff9b5c", how: "受寒 + 火", desc: "剥掉寒气，伤害 ×2.4" },
  spread: { name: "扩散", color: "#c9ffe6", how: "燃烧 / 中毒 + 风", desc: "把状态吹给周围敌人" },
};

export const SPELLS = {
  star: { name: "星坠", key: "Z", cd: 32, radius: 2.4, dmg: 150, desc: "召下一颗星，对范围内敌人造成 150 点岩属性伤害" },
  rain: { name: "唤雨", key: "X", cd: 26, radius: 3.6, dur: 5, desc: "降雨 5 秒，持续打湿敌人并治疗芽灵" },
  lull: { name: "凝时", key: "C", cd: 45, dur: 5, desc: "全场敌人减速 60%，持续 5 秒" },
};

// Each relic is a plain bag of modifiers folded into World.mods.
export const RELICS = {
  dewpouch: { name: "晨露囊", icon: "◒", rare: 0, desc: "立刻获得 70 露光，之后每个黎明 +18", add: { dawnDew: 18 }, now: { dew: 70 } },
  highheart: { name: "高地之心", icon: "▲", rare: 0, desc: "高度带来的伤害与射程加成翻倍", add: { high: 1 } },
  monsoon: { name: "雨季", icon: "☂", rare: 0, desc: "潮湿持续时间翻倍，潮湿敌人受到的伤害 +12%", add: { wetDur: 1, wetVuln: 0.12 } },
  rod: { name: "导雷针", icon: "ϟ", rare: 0, desc: "闪电多跳 2 次，感电伤害 +50%", add: { chain: 2, shock: 0.5 } },
  deepcold: { name: "深寒", icon: "❄", rare: 0, desc: "冻结时间 +60%，受寒敌人更慢", add: { freeze: 0.6, chill: 0.12 } },
  ember: { name: "余烬不熄", icon: "♨", rare: 0, desc: "燃烧伤害 +90%，燃烧的敌人倒下时点燃周围", add: { burn: 0.9, burnSpread: 1 } },
  revel: { name: "孢子狂欢", icon: "❋", rare: 0, desc: "孢爆范围 +40%，伤害 +60%", add: { burstR: 0.4, burstD: 0.6 } },
  briar: { name: "双生棘", icon: "⋔", rare: 0, desc: "棘弩每次多射一支", add: { thornShots: 1 } },
  kinship: { name: "根系相连", icon: "⬡", rare: 0, desc: "每与一种不同的芽灵相邻，伤害 +8%", add: { kin: 0.08 } },
  solitude: { name: "孤芳", icon: "◌", rare: 0, desc: "身边没有邻居的芽灵伤害 +40%", add: { solo: 0.4 } },
  tears: { name: "心树之泪", icon: "♥", rare: 0, desc: "心树上限 +5，并恢复 8 点生命", add: {}, now: { heart: 8, heartMax: 5 } },
  psalm: { name: "星语", icon: "✧", rare: 0, desc: "所有夜歌冷却 -30%", add: { spellCd: 0.3 } },
  twinstar: { name: "双星", icon: "✦", rare: 1, desc: "星坠会落下第二颗星", add: { twin: 1 } },
  shaper: { name: "塑地者", icon: "⛰", rare: 0, desc: "塑地花费减半，并立刻得到 40 露光", add: { terra: 0.5 }, now: { dew: 40 } },
  leyline: { name: "灵脉涌动", icon: "◈", rare: 0, desc: "灵脉加成翻倍，岛上新增 3 处灵脉", add: { ley: 1 }, now: { ley: 3 } },
  icestorm: { name: "碎冰风暴", icon: "✱", rare: 1, desc: "碎冰伤害与范围大幅提高", add: { shatter: 1 } },
  boiler: { name: "沸腾悖论", icon: "≋", rare: 0, desc: "蒸汽反应额外眩晕 0.8 秒", add: { steamStun: 0.8 } },
  acid: { name: "蚀铁露", icon: "⚗", rare: 0, desc: "所有敌人护甲 -4", add: { shred: 4 } },
  kingslayer: { name: "猎王", icon: "♛", rare: 1, desc: "对首领与精英伤害 +45%", add: { boss: 0.45 } },
  zephyr: { name: "长风", icon: "≈", rare: 0, desc: "全体攻速 +12%", add: { haste: 0.12 } },
  bark: { name: "坚韧树皮", icon: "▣", rare: 0, desc: "芽灵生命 +60%，每秒恢复 1.5%", add: { hp: 0.6, regen: 0.015 } },
  bounty: { name: "拾荒灯", icon: "✺", rare: 0, desc: "击败敌人获得的露光 +35%", add: { bounty: 0.35 } },
  vigil: { name: "夜的序曲", icon: "☾", rare: 0, desc: "每夜前 15 秒，全体攻速 +60%", add: { prelude: 0.6 } },
  chorus: { name: "共鸣钟", icon: "♪", rare: 0, desc: "露铃让相邻芽灵伤害 +15%", add: { chorus: 0.15 } },
  zenith: { name: "天顶之光", icon: "☀", rare: 1, desc: "全体伤害 +22%", add: { dmg: 0.22 } },
};

// foes: [type, first night it may appear]. boss: { night: type }.
export const ISLES = [
  { id: "moss", name: "苔光屿", sub: "第一盏灯", biome: "moss", nights: 5, radius: 6, gates: 1, water: 0.0, relief: 0.75, dew: 210, base: 14, grow: 0.6, seed: 11,
    foes: [["scuttler", 1], ["springer", 2], ["kettle", 3], ["moth", 4]], boss: { 5: "dredger" }, bossHp: 0.95,
    story: "心树的灯已经三十年没有亮过。今夜，雾里又传来齿轮声。" },
  { id: "tide", name: "潮镜屿", sub: "会唱歌的浅滩", biome: "tide", nights: 6, radius: 7, gates: 2, water: 0.3, relief: 0.6, dew: 230, base: 21, grow: 0.62, seed: 27,
    foes: [["scuttler", 1], ["springer", 1], ["moth", 2], ["kettle", 3], ["saw", 4]], boss: { 6: "bell" }, bossHp: 1.2,
    story: "涉过浅水的敌人会一直潮湿。这对你是好事。" },
  { id: "frost", name: "霜脊屿", sub: "断崖与回声", biome: "frost", nights: 6, radius: 7, gates: 2, water: 0.12, relief: 1.15, dew: 250, base: 27, grow: 0.62, seed: 43,
    foes: [["scuttler", 1], ["kettle", 1], ["springer", 2], ["brood", 3], ["mender", 4], ["moth", 4]], boss: { 6: "dredger" }, bossHp: 1.9,
    story: "这里的崖壁最高。谁占住高处，谁就能看见天亮。" },
  { id: "ember", name: "烬谷屿", sub: "红叶不落", biome: "ember", nights: 7, radius: 7, gates: 3, water: 0.08, relief: 0.95, dew: 270, base: 24, grow: 0.6, seed: 58,
    foes: [["scuttler", 1], ["springer", 1], ["saw", 2], ["moth", 2], ["magnet", 3], ["mender", 4], ["brood", 4], ["kettle", 2]], boss: { 4: "dredger", 7: "bell" }, bossHp: 2.1,
    story: "地底的炉火从未熄灭，锈潮在这里学会了结伴。" },
  { id: "star", name: "星根", sub: "世界的末梢", biome: "star", nights: 8, radius: 8, gates: 3, water: 0.15, relief: 1.05, dew: 300, base: 31, grow: 0.62, seed: 77,
    foes: [["scuttler", 1], ["kettle", 1], ["springer", 1], ["moth", 2], ["saw", 2], ["magnet", 3], ["mender", 3], ["brood", 3]], boss: { 4: "bell", 8: "sun" }, bossHp: 1.9,
    story: "所有浮屿的根都通向这里。那颗锈蚀的太阳，也是。" },
];
export const ENDLESS = {
  id: "endless", name: "无尽漂流", sub: "每次都是新的岛", nights: Infinity, radius: 7, gates: 3, water: 0.16, relief: 0.95, dew: 280, base: 18, grow: 0.62,
  foes: [["scuttler", 1], ["springer", 2], ["moth", 3], ["kettle", 3], ["saw", 4], ["brood", 5], ["mender", 6], ["magnet", 7]], bossHp: 1.4,
  story: "随机地形，没有终点。看看你能守到第几个黎明。",
};
export const BIOMES = ["moss", "tide", "frost", "ember", "star"];

export const DIFFICULTIES = {
  gentle: { name: "温和", hp: 0.75, dew: 60, desc: "敌人生命 -25%，开局露光 +60" },
  normal: { name: "守夜", hp: 1, dew: 0, desc: "标准体验" },
  harsh: { name: "长夜", hp: 1.35, dew: 0, desc: "敌人生命 +35%，留给熟练的守夜人" },
};
