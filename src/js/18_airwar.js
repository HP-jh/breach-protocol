/* ==========================================================================
   18_airwar.js  v0.18 — AIR SUPREMACY (pure air-combat mode) + AIRWING
   Persistent R&D / repair / fixed airbase, progressive 6-wave sorties,
   wingmen (loyal wingman UCAV), satellite EW jamming, and save/config sync UI.
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP, THREE = window.THREE, G = BP.G;
  const clamp = BP.clamp, damp = BP.damp, rand = BP.rand;
  const normAngle = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
  const angleLerp = (a, b, t) => a + normAngle(b - a) * t;
  const angleDiff = (a, b) => normAngle(b - a);
  const esc = BP.esc || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const ARENA = { bound: 1150, altMax: 1180, maxWaves: 6 };
  // v0.20 — asymmetric air combat: per-wave environment (time of day / weather) and wingman ROE.
  // bvrMul modifies BVR acquisition / lock range; lighting comes from 03_level THEMES.
  const ENV_DEFS = {
    1: { theme: 'dawn', name: '黎明 · 能见度良好', en: 'DAWN · CLEAR', bvrMul: 1.0, cloudC: 0xffd2b8, cloudOp: 0.30 },
    2: { theme: 'day', name: '正午 · 晴空', en: 'MIDDAY · CLEAR', bvrMul: 1.0, cloudC: 0xffffff, cloudOp: 0.34 },
    3: { theme: 'dusk', name: '黄昏 · 逆光', en: 'DUSK · BACKLIGHT', bvrMul: 0.95, cloudC: 0xffb48a, cloudOp: 0.26 },
    4: { theme: 'storm', name: '雷暴 · 低能见度', en: 'THUNDERSTORM · LOW VIS', bvrMul: 0.88, cloudC: 0x8898a4, cloudOp: 0.42 },
    5: { theme: 'night', name: '深夜 · 月夜', en: 'NIGHT · MOONLIT', bvrMul: 1.0, cloudC: 0xdbe8ee, cloudOp: 0.22 },
    6: { theme: 'daybreak', name: '破晓决战 · 晨光', en: 'DAYBREAK · SHOWDOWN', bvrMul: 1.0, cloudC: 0xffd7b0, cloudOp: 0.30 }
  };
  const ROE_DEFS = [
    { key: 'auto', name: '自主交战', en: 'FREE AUTO', desc: '威胁评分自主选敌：优先基地突防机 / 预警机猎手 / 逼近长机的敌机' },
    { key: 'escort', name: '护航贴身', en: 'ESCORT', desc: '紧贴长机两翼，仅在敌机逼近或锁定长机时开火' },
    { key: 'focus', name: '集火长机目标', en: 'FOCUS', desc: '只打玩家当前锁定/选中的目标，集中火力' },
    { key: 'hunt', name: '自由猎杀', en: 'HUNT', desc: '前出自主猎杀：优先敌方预警机、猎手与残血目标' }
  ];

  // --------------------------------------------------------------------------
  // v0.22 — EXPANDED R&D TREE (24 projects in 4 branches, with prerequisites).
  // Every project has a real runtime effect (unlock, weapon/airframe stats,
  // sensors/EW, wingmen, maintenance) wired through AirWar.techMods() and the
  // flight/weapon/AI code. Old 9 project IDs and costs are preserved.
  // --------------------------------------------------------------------------
  const RESEARCH_BRANCHES = [
    { key: 'aircraft', name: '制空机型', en: 'AIRFRAMES' },
    { key: 'weapons', name: '武器与动力', en: 'WEAPONS & PROPULSION' },
    { key: 'avionics', name: '航电与电子战', en: 'AVIONICS & EW' },
    { key: 'support', name: '僚机与后勤', en: 'WINGMEN & LOGISTICS' }
  ];
  const RESEARCH = [
    { id: 'j10c', branch: 'aircraft', name: '歼-10C「猛龙」设计资料', en: 'J-10C FIGHTER RELEASE', kind: 'aircraft', aircraft: 'j10c', xp: 30, parts: 20, desc: '解锁轻型单发多用途战机：鸭式布局 + DSI 进气道，瞬时盘旋与滚转最灵活，出击成本低。' },
    { id: 'j16', branch: 'aircraft', name: '歼-16「潜龙」设计资料', en: 'J-16 STRIKE FIGHTER RELEASE', kind: 'aircraft', aircraft: 'j16', xp: 50, parts: 30, desc: '解锁双座双发重型多用途战机：机体更耐打，备弹与中距弹挂载更多。' },
    { id: 'j35', branch: 'aircraft', name: '歼-35「蓝鲨」设计资料', en: 'J-35 NAVAL STEALTH RELEASE', kind: 'aircraft', aircraft: 'j35', xp: 80, parts: 40, desc: '解锁中型隐身舰载战机：RCS 0.04，稳定性与加速优于歼-20，带尾钩与折叠机翼。' },
    { id: 'j36', branch: 'aircraft', name: '歼-36「玄鸮」六代机工程资料', en: 'J-36 6TH-GEN FIGHTER RELEASE', kind: 'aircraft', aircraft: 'j36', xp: 180, parts: 90, desc: '解锁东方阵营第六代重型制空平台：三发超巡、无尾菱形翼身融合、4 枚 PL-17 与 2 架内置僚机，锁定速度 +20%。' },
    { id: 'j50', branch: 'aircraft', name: '歼-50「玄隼」六代机工程资料', en: 'J-50 6TH-GEN FIGHTER RELEASE', kind: 'aircraft', aircraft: 'j50', req: ['j36'], xp: 150, parts: 70, desc: '解锁第二款东方六代机：无尾兰姆达翼 + 双发二维矢量 + 全动翼尖，制空评级 94 为全机队最高，主打超巡与近距空战（需先完成歼-36 工程）。' },
    { id: 'j36b', branch: 'aircraft', name: '歼-36B「玄鸮」双座指挥型', en: 'J-36B TWIN-SEAT COMMAND RELEASE', kind: 'aircraft', aircraft: 'j36b', req: ['j36'], xp: 220, parts: 110, desc: '解锁第三款东方六代机（游戏内衍生）：双座任务官 + 机背保形电子战/数据链脊，态势感知 98 / 体系协同 99，是空中指挥所型六代机。' },
    { id: 'f47preview', branch: 'aircraft', name: 'F-47 六代机技术预览', en: 'F-47 6TH-GEN PREVIEW SHARE', kind: 'aircraft', aircraft: 'f47', xp: 200, parts: 100, desc: '第六代技术预览共享：解锁无尾宽体 + 鸭翼布局的 F-47「幽灵」试验平台（内置 2 架忠诚僚机）。' },
    { id: 'faxx', branch: 'aircraft', name: 'F/A-XX「海影」六代舰载机预览', en: 'F/A-XX 6TH-GEN CARRIER PREVIEW', kind: 'aircraft', aircraft: 'faxx', req: ['f47preview'], xp: 170, parts: 85, desc: '解锁西方第二款六代机：无尾兰姆达翼舰载多用途平台，感知 96 / 制空 93，可指挥 MQ-28（需先完成 F-47 预览）。' },
    { id: 'td7e', branch: 'aircraft', name: '「苍穹」七代机技术验证计划', en: 'TD-7E 7TH-GEN DEMONSTRATOR PROGRAM', kind: 'aircraft', aircraft: 'td7e', req: ['j36', 'j50'], xp: 320, parts: 160, desc: '解锁东方七代机技术验证机（概念设定，非现役型号）：自适应变循环、AI 副驾驶自动干扰、240m 定向能反导、可按住 L 发射的高能激光炮、量子数据链与 3 架自动列装的七代无人僚机；需先完成歼-36 与歼-50。' },
    { id: 'td7w', branch: 'aircraft', name: '「天罚」七代机技术验证计划', en: 'TD-7W 7TH-GEN DEMONSTRATOR PROGRAM', kind: 'aircraft', aircraft: 'td7w', req: ['f47preview', 'faxx'], xp: 340, parts: 170, desc: '解锁西方七代机技术验证机（概念设定，非现役型号）：隐身 97 / 电子战 99，同样具备 AI 副驾驶自动干扰、240m 定向能反导、主动高能激光炮、量子数据链与 3 架 MQ-28X 无人僚机；需先完成 F-47 与 F/A-XX。' },
    { id: 'pl17_rack', branch: 'weapons', name: '超远程弹双联挂架', en: 'DUAL HEAVY-MISSILE RACK', kind: 'upgrade', xp: 110, parts: 55, desc: '所有携带超远程弹的战机出击时多带 2 枚（例如歼-36 的 PL-17 由 4 枚增至 6 枚），超远程弹再装填时间 -18%。' },
    { id: 'bvr_autoload', branch: 'weapons', name: '中距弹智能装填机', en: 'BVR / WVR AUTOLOADER', kind: 'upgrade', xp: 100, parts: 50, desc: '中距弹与近距弹再装填时间 -15%，连续发射窗口更密。' },
    { id: 'pilot_g', branch: 'weapons', name: '高过载抗荷训练', en: 'HIGH-G TOLERANCE TRAINING', kind: 'upgrade', xp: 90, parts: 45, desc: '飞行员抗荷代偿与飞控协同：所有战机盘旋/转向效率 +4%。' },
    { id: 'j20_fcs', branch: 'avionics', name: '飞控增稳软件包', en: 'FLIGHT CONTROL STABILITY SUITE', kind: 'upgrade', xp: 60, parts: 30, desc: '升级电传飞控滤波：所有战机机炮后坐力降低 28%，连射散布降低 20%，弹着更集中。' },
    { id: 'aesa_gan', branch: 'avionics', name: '氮化镓有源相控阵升级', en: 'GaN AESA UPGRADE', kind: 'upgrade', xp: 130, parts: 60, desc: '全机队雷达换装氮化镓 T/R 组件：锁定速度 +12%，空战 HUD 目标标记距离 +10%。' },
    { id: 'stealth_paint', branch: 'avionics', name: '下一代隐身吸波涂层', en: 'NEXT-GEN RADAR-ABSORBENT COATING', kind: 'upgrade', xp: 150, parts: 70, desc: '全机队吸波涂层升级：敌方发现/开火距离 -10%，敌导弹转向能力 -6%。' },
    { id: 'sat_ew', branch: 'avionics', name: '卫星电子战支援', en: 'SATELLITE ELECTRONIC WARFARE', kind: 'upgrade', xp: 100, parts: 50, desc: '接入低轨电子战卫星：空战中按 R 释放 12 秒宽频压制，瘫痪敌方导弹制导并大幅降低其开火频率（冷却 38 秒）。' },
    { id: 'sat_ew2', branch: 'avionics', name: '双星组网电子战', en: 'DUAL-SAT ORBITAL EW', kind: 'upgrade', req: ['sat_ew'], xp: 160, parts: 80, desc: '第二颗电子战卫星入轨：卫星电子战压制时长 12→16 秒，冷却 38→28 秒（需先完成卫星电子战支援）。' },
    { id: 'wingman', branch: 'support', name: '忠诚僚机协同链路', en: 'LOYAL WINGMAN DATALINK', kind: 'upgrade', xp: 90, parts: 45, desc: '为任意战机编配 2 架隐身无人僚机：空战中按 Z 切换「自主交战 / 护航贴身 / 集火长机目标 / 自由猎杀」四种 ROE，僚机按威胁评分自主接敌、规避与放干扰弹；七代机则自动列装 3 架七代量子僚机（FH-97Q / MQ-28X）。' },
    { id: 'fh97a', branch: 'support', name: '飞鸿-97A 忠诚僚机', en: 'FH-97A LOYAL WINGMAN UPGRADE', kind: 'upgrade', req: ['wingman'], xp: 120, parts: 60, desc: '东方阵营僚机由攻击-11 换装为飞鸿-97A「玄蜂」：更高耐久、更快导弹与更强协同（制空 82 / 感知 88 / 协同 97 全面高于 MQ-28）；需先完成忠诚僚机协同链路。' },
    { id: 'wing_swarm', branch: 'support', name: '僚机蜂群编队扩容', en: 'WINGMAN SWARM EXPANSION', kind: 'upgrade', req: ['fh97a'], xp: 140, parts: 70, desc: '数据链扩容：每架战机可多编配 1 架僚机（上限 5 架），僚机出击耐久 +15%（需先完成飞鸿-97A）。' },
    { id: 'armor_plate', branch: 'support', name: '钛合金机体补强', en: 'TITANIUM AIRFRAME REINFORCEMENT', kind: 'upgrade', xp: 120, parts: 65, desc: '所有战机出击最大耐久 +12%，机体磨损 -20%。' },
    { id: 'stealth_maint', branch: 'support', name: '隐身涂层维护线', en: 'STEALTH COATING MAINTENANCE', kind: 'upgrade', xp: 70, parts: 35, desc: '解锁机库隐身维护：机库整备消耗 -25%，出击时受损后机体耐久损耗降低 30%。' },
    { id: 'repair_bot', branch: 'support', name: '机库抢修机器人', en: 'HANGAR REPAIR ROBOTS', kind: 'upgrade', req: ['stealth_maint'], xp: 100, parts: 50, desc: '维修机器人与隐身维护线协同：维修费用再 -25%，机体磨损再 -15%（需先完成隐身涂层维护线）。' }
  ];
// v0.19 — AIR SUPREMACY 3.0: six distinct missions with real objectives,
  // roles (strike / escort / hunter / ace / awacs / boss), an escort VIP,
  // evasive & breaking enemy AI, progressive BVR lock-on, afterburner fuel,
  // and a dedicated 3D marker + radar + RWR tactical HUD.
  const MISSION_DEFS = {
    1: { mode: 'intercept', title: '拦截 · 反跑道突防', enTitle: 'INTERCEPT · ANTI-RUNWAY RAID',
      brief: '2 架 F-35A 携带联合防区外反跑道布撒弹扑向 AEGIS-7。F-35 格斗平庸但隐身突防、单机就能毁伤跑道 63%——在它们抵达投弹点（距跑道 62m）前全部击落！',
      enBrief: 'Two F-35A strike fighters with anti-runway dispensers are inbound on AEGIS-7. Poor dogfighters, but one leak costs 63% of the runway — splash both before release (62m).',
      tip: '用 J-20 的空优格斗优势：V/B 切目标，E 打 PL-17 超远程弹先手，按住右键锁定、满条自动发射 PL-15。',
      enTip: 'Use the J-20 air-superiority edge: V/B cycle targets, E ripples a PL-17, hold RMB to lock and auto-fire PL-15.' },
    2: { mode: 'swarm', title: '正午蜂群 · 隐身打击编队', enTitle: 'SWARM · STEALTH STRIKE PACKAGE',
      brief: '2 架 F-35A 率领 3 架 MQ-28 无人僚机压上。MQ-28 会自主护航长机、卡位挡在你和 F-35 之间；F-35 空战一般，但反跑道弹仍在挂架上。',
      enBrief: 'Two F-35A lead three MQ-28. The drones autonomously screen their leads, interposing between you and the F-35s. Split them up before they turn toward the runway.',
      tip: '按 Z 给僚机下 ROE 指令；善用 Q 近距弹与机炮前置黄圈。锁定 F-35 时它可能会放干扰弹，贴近到不可逃逸区再打。',
      enTip: 'Press Z to set wingman ROE; use Q WVR and the yellow gun lead pipper. Stealth fighters flare — hit inside the no-escape zone.' },
    3: { mode: 'escort', title: '黄昏护航 · 保卫空警-500', enTitle: 'ESCORT · PROTECT THE KJ-500',
      brief: '友军空警-500 在黄昏空域盘旋，2 架 F-35A 猎手与 2 架 MQ-28 专程来猎杀它。黄昏逆光让 BVR 锁定距离 -5%，优先截杀猎手（Z 切「集火」或「自主」）！',
      enBrief: 'A friendly KJ-500 orbits at dusk. Two F-35A hunters and two MQ-28 are sent to kill it. Backlight cuts BVR lock range by 5% — intercept the hunters first.',
      tip: 'HUNTER 会绕过你去打预警机——雷达上的青色三角就是它；导弹来袭按 C 放干扰弹，或按 H 交给自动防御。',
      enTip: 'Hunters bypass you to shoot the AWACS (cyan triangle on radar). Press C for flares or H for automatic countermeasures.' },
    4: { mode: 'ace', title: '雷暴王牌 · 能量对决', enTitle: 'STORM ACE · ENERGY DUEL',
      brief: '2 架 ACE F-22A「赤隼 / 夜枭」在雷暴中进入空域。F-22 盘旋 +6%、矢量机动，被咬尾会急转脱离、导弹来袭会放干扰弹；雷暴让 BVR 锁定距离 -12%。',
      enBrief: 'Two ACE F-22A fighters enter a thunderstorm. Six percent better turn, vectored thrust, defensive breaks and flares — the storm cuts BVR range by 12%.',
      tip: '按 T 切视野（标准/望远/广角），用 Q 近距弹或机炮黄圈解决；按住 A/D 可以做滚转修正，M 打开战术地图。',
      enTip: 'Press T to cycle FOV, finish with Q WVR or the yellow gun pipper; hold A/D to roll-correct, M opens the tactical map.' },
    5: { mode: 'awacs', title: '深夜猎杀 · 体系破击', enTitle: 'NIGHT RAID · KILL THE AWACS',
      brief: 'E-7A 预警机在夜色中为 4 架隐身战机提供数据链（导弹更准更快）。击落 E-7A 可瘫痪敌数据链 10 秒，再逐个击破 F-22 与 F-35 护航机！',
      enBrief: 'An E-7A AWACS feeds targeting data to four stealth fighters under moonlight. Kill it to collapse their datalink for 10s, then sweep the F-22 / F-35 escorts.',
      tip: '按 M 打开战术地图看全局，E-7A 机动性差不放干扰弹，但护航机很多；用 G 自动武器、H 自动防御降低操作压力。',
      enTip: 'Press M for the tactical map. The E-7A is slow and does not flare but is heavily escorted; G auto-weapons and H auto-countermeasures cut workload.' },
    6: { mode: 'boss', title: '破晓决战 · 六代机猎杀', enTitle: 'DAYBREAK SHOWDOWN · 6TH-GEN HUNT',
      brief: 'ACE F-47「幽灵」六代机在 2 架 F-22A 与 2 架 MQ-28 自主护航下进入空域。F-47 强在电子战与僚机协同；我们也有歼-36——用 PL-17 和能量优势把它打下来！',
      enBrief: 'The ACE F-47 with two F-22A and two autonomously screening MQ-28 is overhead. The F-47 leans on electronic warfare and loyal wingmen; our answer is the J-36.',
      tip: 'F-47 在 66% / 32% 血量进入新阶段：宽频干扰并召唤 MQ-28 增援。保留近距弹，Z 切「集火」让僚机一起打 BOSS。',
      enTip: 'The F-47 shifts phases at 66% / 32% HP: jamming + MQ-28 reinforcements. Save WVR missiles and use Z FOCUS to pile wingmen on the boss.' },
    sead: { mode: 'sead', title: '防空压制 · 摧毁 SAM 阵地', enTitle: 'SEAD · SUPPRESS THE SAM NETWORK',
      brief: '敌方在战区部署了多部机动 SAM 防空导弹阵地，为后续突击编队撑起防空伞。逼近后 SAM 会雷达锁定并发射地空导弹——用 N 发射反辐射导弹（ARM）摧毁全部 SAM 雷达，同时击落护航战机。',
      enBrief: 'Mobile SAM batteries cover the theater and will radar-lock and launch surface-to-air missiles as you close in. Use N to fire anti-radiation missiles (ARM) at every SAM radar and clear the escort fighters.',
      tip: '按 M 看红色 SAM 阵地与射程圈；N 反辐射弹自动追踪最近 SAM 雷达（每架次 3 枚，落地补满）。被 SAM 锁定时按 C 放干扰弹并用 Space 急转或贴海低空甩开。',
      enTip: 'Press M for red SAM sites and range rings; N launches an ARM at the nearest SAM radar (3 per sortie, rearmed on landing). When a SAM locks you, flare with C and break hard with Space or dive low.' }
  };
  const WAVE_DEFS = {
    1: [['f35', 'F-35A「闪电 II」反跑道突防机 1', 0.95, false, 'strike'], ['f35', 'F-35A「闪电 II」反跑道突防机 2', 0.95, false, 'strike']],
    2: [['f35', 'F-35A「闪电 II」长机', 1, false, 'escort'], ['f35', 'F-35A「闪电 II」僚机', 1, false, 'escort'], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1, true, 'drone'], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1, true, 'drone'], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1, true, 'drone']],
    3: [['f35', 'F-35A「闪电 II」猎手 1', 1.02, false, 'hunter'], ['f35', 'F-35A「闪电 II」猎手 2', 1.02, false, 'hunter'], ['mq28', 'MQ-28「幽灵蝙蝠」猎手僚机', 1, true, 'drone'], ['mq28', 'MQ-28「幽灵蝙蝠」猎手僚机', 1, true, 'drone']],
    4: [['f22', 'ACE · F-22A「赤隼」', 1.28, false, 'ace'], ['f22', 'ACE · F-22A「夜枭」', 1.28, false, 'ace']],
    5: [['e7', 'E-7A「楔尾」预警机', 0.9, true, 'awacs'], ['f22', 'F-22A「猛禽」护航机', 1.05, false, 'escort'], ['f22', 'F-22A「猛禽」护航机', 1.05, false, 'escort'], ['f35', 'F-35A「闪电 II」护航机', 1.05, false, 'escort'], ['f35', 'F-35A「闪电 II」护航机', 1.05, false, 'escort']],
    6: [['f47', 'ACE · F-47「幽灵」六代机', 1.35, false, 'boss'], ['f22', 'F-22A「猛禽」护航机', 1.05, false, 'escort'], ['f22', 'F-22A「猛禽」护航机', 1.05, false, 'escort'], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1.1, true, 'drone'], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1.1, true, 'drone']]
  };

  // v0.24 — enemy integrated air-defence network (SEAD targets). Each site is a visible armoured pad
  // with a rotating acquisition radar, four launcher tubes and its own SAM engagement cycle.
  const SAM_SITES = [
    { id: 'S1', name: '北岭防空阵地', en: 'NORTHRIDGE SAM', short: 'SAM-N', x: -380, z: -560 },
    { id: 'S2', name: '东湾防空阵地', en: 'EASTBAY SAM', short: 'SAM-E', x: 500, z: -480 },
    { id: 'S3', name: '西礁防空阵地', en: 'WESTREEF SAM', short: 'SAM-W', x: -560, z: -170 },
    { id: 'S4', name: '东北滩防空阵地', en: 'NORTHEAST SAM', short: 'SAM-NE', x: 440, z: -760 }
  ];

  function langCode() { try { const q = new URLSearchParams(location.search).get('lang'); if (q) return q; } catch (e) { } return (G.lang || (G.settings && G.settings.lang) || 'zh'); }
  function isEn() { return langCode() === 'en'; }
  function tt(zh, en) { return isEn() ? en : zh; }
  function mTitle(m) { return isEn() ? m.enTitle : m.title; }
  function mBrief(m) { return isEn() ? m.enBrief : m.brief; }
  function mTip(m) { return isEn() ? m.enTip : m.tip; }

  // --------------------------------------------------------------------------
  // v0.21 — ENDURING AIR CAMPAIGN (AIR SUPREMACY 6.0)
  // The old 6-wave chain stays as the tutorial/story mission set. The
  // campaign is an endless, persistent theater: each sortie auto-generates
  // 3-5 phases from live theater state, rotates environments, advances the
  // war day, shifts air control / enemy morale and escalates when a cycle
  // is won. It never dead-ends after a fixed number of rounds.
  // --------------------------------------------------------------------------
  function defaultCampaignState() {
    return { sortie: 0, day: 1, cycle: 1, control: 50, enemyMorale: 60, streak: 0, bestStreak: 0, threat: 1, wingXp: 0, wingLevel: 1, log: [] };
  }
  function normalizeCampaign(c) {
    const d = defaultCampaignState(); if (!c || typeof c !== 'object') return d;
    const num = (k, lo, hi) => { const v = Number(c[k]); return isFinite(v) ? clamp(Math.round(v), lo, hi) : d[k]; };
    const out = {
      sortie: num('sortie', 0, 99999), day: num('day', 1, 99999), cycle: num('cycle', 1, 9999),
      control: num('control', 0, 100), enemyMorale: num('enemyMorale', 0, 100), streak: num('streak', 0, 9999), bestStreak: num('bestStreak', 0, 9999),
      threat: num('threat', 1, 8), wingXp: num('wingXp', 0, 999999), wingLevel: num('wingLevel', 1, 10), log: []
    };
    if (out.bestStreak < out.streak) out.bestStreak = out.streak;
    if (Array.isArray(c.log)) out.log = c.log.filter(x => x && typeof x === 'object').slice(-6).map(x => ({ sortie: Number(x.sortie) || 0, day: Number(x.day) || 1, win: !!x.win, rating: String(x.rating || '-'), score: Number(x.score) || 0, title: String(x.title || ''), delta: Number(x.delta) || 0, threat: Number(x.threat) || 1 }));
    return out;
  }
  function campaignThreatOf(cp) {
    return clamp(1 + Math.floor((cp.sortie + (cp.cycle - 1) * 4) / 3) + Math.floor(Math.max(0, cp.control - 60) / 25), 1, 8);
  }
  function campaignRng(seed) { let a = (seed >>> 0) || 1; return function () { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; }
  function makeCampaignWave(mode, envN, w, len, threat, cp) {
    const env = ENV_DEFS[envN] || ENV_DEFS[1];
    const hm = n => +Math.max(0.5, n).toFixed(3);
    const base = 1 + 0.09 * (threat - 1) + 0.04 * (w - 1);
    const ph = w + '/' + len;
    const P = (zh, en) => ({ zh, en });
    let title, enTitle, brief, enBrief, tip, enTip, comp = [], roleTag = '';
    if (mode === 'intercept') {
      title = `拦截 · 第 ${ph} 阶段反跑道突防`; enTitle = `INTERCEPT · PHASE ${ph} ANTI-RUNWAY RAID`;
      brief = `「${env.name}」——2 架 F-35A 反跑道编队（战区威胁 ${threat}）扑向 AEGIS-7。F-35A 格斗平庸但每漏一架就毁伤跑道 63%，务必在投弹点前全部击落！`;
      enBrief = `${env.en} — two F-35A anti-runway strikers (theater threat ${threat}) are inbound on AEGIS-7. Poor dogfighters, but each leak costs 63% of the runway. Splash them before release.`;
      tip = 'V/B 切目标优先打 STRIKE；E 超远程弹先手，右键锁满自动发射 BVR。'; enTip = 'Use V/B to prioritise STRIKE contacts; open with E heavy missiles, then hold RMB for BVR.';
      comp.push(['f35', 'F-35A「闪电 II」反跑道突防机 1', hm(base * 0.98), false, 'strike']);
      comp.push(['f35', 'F-35A「闪电 II」反跑道突防机 2', hm(base * 0.98), false, 'strike']);
      if (threat >= 3) comp.push(['mq28', 'MQ-28「幽灵蝙蝠」护航机', hm(base), true, 'drone']);
    } else if (mode === 'swarm') {
      const dn = Math.min(4, 2 + Math.floor(threat / 2));
      title = `蜂群 · 第 ${ph} 阶段隐身打击编队`; enTitle = `SWARM · PHASE ${ph} STEALTH STRIKE PACKAGE`;
      brief = `2 架 F-35A 在 ${dn} 架 MQ-28 无人僚机护航下压上（${env.name}）。MQ-28 会自主卡位挡在你与长机之间，并替 F-35 分担火力；注意隐身目标锁定距离更远。`;
      enBrief = `Two F-35A with ${dn} MQ-28 wingmen (${env.en}). The drones autonomously screen their leads; stealth targets are harder to hold at range.`;
      tip = '按 Z 切僚机 ROE；用 Q 近距弹和机炮黄圈清理蜂群，别让 F-35 靠近跑道。'; enTip = 'Press Z for wingman ROE; use Q WVR and the yellow gun pipper to clear the swarm.';
      comp.push(['f35', 'F-35A「闪电 II」长机', hm(base), false, 'escort']);
      comp.push(['f35', 'F-35A「闪电 II」僚机', hm(base), false, 'escort']);
      for (let i = 0; i < dn; i++) comp.push(['mq28', `MQ-28「幽灵蝙蝠」僚机 ${i + 1}`, hm(base * 0.95), true, 'drone']);
    } else if (mode === 'sweep') {
      title = `空优扫荡 · 第 ${ph} 阶段清除战斗机屏障`; enTitle = `FIGHTER SWEEP · PHASE ${ph} CLEAR THE SCREEN`;
      brief = `敌方战斗机编队在「${env.name}」建立屏障（威胁 ${threat}），为后续打击编队开路。清除全部护航战斗机，为下一阶段打开走廊——它们会急转、放干扰弹并优先咬尾。`;
      enBrief = `Hostile fighters establish a screen in ${env.en} (threat ${threat}). Break the screen to open the corridor; expect defensive breaks, flares and aggressive turns.`;
      tip = '保持能量：加力燃料有限，松开 Shift 回充；Q 近距弹留给急转后的破绽。'; enTip = 'Manage energy: release Shift to recharge AB fuel; save Q for post-break shots.';
      if (threat <= 2) {
        comp.push(['fa18e', 'F/A-18E「超级大黄蜂」1', hm(base), false, 'escort']);
        comp.push(['fa18e', 'F/A-18E「超级大黄蜂」2', hm(base), false, 'escort']);
        comp.push(['f22', 'F-22A「猛禽」1', hm(base * 1.04), false, 'escort']);
      } else if (threat <= 4) {
        comp.push(['f22', 'F-22A「猛禽」1', hm(base * 1.04), false, 'escort']);
        comp.push(['f22', 'F-22A「猛禽」2', hm(base * 1.04), false, 'escort']);
        comp.push(['f35', 'F-35A「闪电 II」1', hm(base), false, 'escort']);
        if (threat >= 4) comp.push(['mq28', 'MQ-28「幽灵蝙蝠」僚机', hm(base), true, 'drone']);
      } else {
        comp.push(['f22', 'F-22A「猛禽」1', hm(base * 1.06), false, 'escort']);
        comp.push(['f22', 'F-22A「猛禽」2', hm(base * 1.06), false, 'escort']);
        comp.push(['f35', 'F-35A「闪电 II」1', hm(base), false, 'escort']);
        comp.push(['f35', 'F-35A「闪电 II」2', hm(base), false, 'escort']);
        // v0.22 — 5+ threat screens add the Western 6th-gen F/A-XX; 7+ threat adds the 7th-gen demonstrator
        if (threat >= 5) comp.push(['faxx', 'F/A-XX「海影」六代舰载机', hm(base * 1.06), false, 'escort']);
        comp.push(['mq28', 'MQ-28「幽灵蝙蝠」僚机', hm(base), true, 'drone']);
        if (threat >= 7) comp.push(['td7w', 'TD-7W「天罚」七代验证机', hm(base * 1.12), false, 'escort']);
      }
    } else if (mode === 'escort') {
      const dn = Math.min(3, 1 + Math.floor(threat / 2));
      title = `护航 · 第 ${ph} 阶段保卫空警-500`; enTitle = `ESCORT · PHASE ${ph} PROTECT THE KJ-500`;
      brief = `友军空警-500 在「${env.name}」空域盘旋并为我方提供雷达支援。2 架 F-35A 猎手与 ${dn} 架 MQ-28 专程来猎杀它——击落猎手，保住预警机；失去它会让雷达范围骤降。`;
      enBrief = `A friendly KJ-500 orbits in ${env.en}, feeding our radar picture. Two F-35A hunters and ${dn} MQ-28 are sent to kill it — stop the hunters and keep the AWACS alive.`;
      tip = '按 Z 设「集火」或「自主」，优先击落青色三角标记的 HUNTER；H 自动防御。'; enTip = 'Use Z FOCUS/AUTO, kill cyan-triangle HUNTERs first, and enable H auto-defence.';
      comp.push(['f35', 'F-35A「闪电 II」猎手 1', hm(base * 1.02), false, 'hunter']);
      comp.push(['f35', 'F-35A「闪电 II」猎手 2', hm(base * 1.02), false, 'hunter']);
      for (let i = 0; i < dn; i++) comp.push(['mq28', `MQ-28「幽灵蝙蝠」猎手僚机 ${i + 1}`, hm(base), true, 'drone']);
    } else if (mode === 'awacs') {
      const esc = threat <= 2 ? [['f22', 'F-22A 护航机 1', 1.04], ['f35', 'F-35A 护航机 1', 1.0]] : threat <= 4 ? [['f22', 'F-22A 护航机 1', 1.05], ['f22', 'F-22A 护航机 2', 1.05], ['f35', 'F-35A 护航机 1', 1.02]] : [['f22', 'F-22A 护航机 1', 1.06], ['f22', 'F-22A 护航机 2', 1.06], ['f35', 'F-35A 护航机 1', 1.03], ['f35', 'F-35A 护航机 2', 1.03]];
      title = `体系破击 · 第 ${ph} 阶段猎杀 E-7A`; enTitle = `SYSTEM BREAK · PHASE ${ph} KILL THE E-7A`;
      brief = `E-7A 预警机在「${env.name}」为 ${esc.length} 架隐身护航机提供数据链（导弹更快更准）。击落 E-7A 可使其数据链瘫痪 10 秒，再逐个击破护航机！`;
      enBrief = `An E-7A AWACS in ${env.en} feeds targeting data to ${esc.length} escorts. Kill it to collapse their datalink for 10s, then sweep the escorts.`;
      tip = '按 M 看战术地图；E-7A 机动差且不放干扰弹，但护航很厚——先远距点掉护航再收 AWACS。'; enTip = 'Press M for the tactical map; the E-7A is slow and flareless but heavily escorted.';
      comp.push(['e7', 'E-7A「楔尾」预警机', hm(base * 0.92), true, 'awacs']);
      for (const [id, nm, m] of esc) comp.push([id, nm, hm(base * m), false, 'escort']);
      if (threat >= 4) comp.push(['mq28', 'MQ-28「幽灵蝙蝠」僚机', hm(base), true, 'drone']);
    } else if (mode === 'sead') {
      const nS = 2 + (threat >= 5 ? 1 : 0);
      title = `防空压制 · 第 ${ph} 阶段摧毁 SAM 阵地`; enTitle = `SEAD · PHASE ${ph} SUPPRESS THE SAM NETWORK`;
      brief = `敌方在「${env.name}」部署了 ${nS} 处防空导弹阵地（威胁 ${threat}），为后续突击编队撑起防空伞。用 N 发射反辐射导弹摧毁全部 SAM 雷达，并击落护航机——SAM 会雷达锁定并发射地空导弹，按 C 放干扰弹或 Space 急转/贴海低空甩开！`;
      enBrief = `The enemy has deployed ${nS} SAM batteries in ${env.en} (threat ${threat}) to shield its strike packages. Destroy every SAM radar with N anti-radiation missiles and clear the escorts — expect radar locks and SAM launches; flare with C and break with Space or go low.`;
      tip = '按 M 看红色 SAM 阵地与射程圈；N 反辐射弹自动追踪最近 SAM 雷达（每架次 3 枚，落地补满），先敲雷达再清护航机。';
      enTip = 'Press M for red SAM sites and range rings; N homes on the nearest SAM radar (3 per sortie, rearmed on landing). Kill the radars before the escorts.';
      comp.push(['f35', 'F-35A「闪电 II」护航机 1', hm(base), false, 'escort']);
      if (threat >= 3) comp.push(['f22', 'F-22A「猛禽」护航机 2', hm(base * 1.04), false, 'escort']);
      if (threat >= 5) comp.push(['mq28', 'MQ-28「幽灵蝙蝠」僚机', hm(base), true, 'drone']);
    } else if (mode === 'ace') {
      title = `王牌对决 · 第 ${ph} 阶段双机拦截`; enTitle = `ACE DUEL · PHASE ${ph} TWIN INTERCEPT`;
      brief = `2 架 ACE F-22A「赤隼 / 夜枭」在「${env.name}」空域拦截你（威胁 ${threat}）。矢量机动 + 急转脱离 + 干扰弹，别和它拼转弯，用能量与导弹逼它进入你的节奏。`;
      enBrief = `Two ACE F-22A fighters intercept you in ${env.en} (threat ${threat}). Vectored thrust, defensive breaks and flares — win with energy and missiles, not turn fights.`;
      tip = 'Q 近距弹和机炮留给反咬瞬间；被导弹锁定时 C 放干扰弹并大过载转向。'; enTip = 'Save Q and gun for the reversal; flare with C and break hard when launched on.';
      const aceHp = hm(base * (1.16 + 0.03 * threat));
      comp.push(['f22', 'ACE · F-22A「赤隼」', aceHp, false, 'ace']);
      comp.push(['f22', 'ACE · F-22A「夜枭」', aceHp, false, 'ace']);
      if (threat >= 4) comp.push(['mq28', 'MQ-28「幽灵蝙蝠」僚机', hm(base), true, 'drone']);
    } else {
      const boss7 = threat >= 7;
      title = boss7 ? `七代机猎杀 · 第 ${ph} 阶段「天罚」验证机编队` : `六代机猎杀 · 第 ${ph} 阶段 F-47 编队`;
      enTitle = boss7 ? `7TH-GEN HUNT · PHASE ${ph} TD-7W PACKAGE` : `6TH-GEN HUNT · PHASE ${ph} F-47 PACKAGE`;
      brief = boss7
        ? `敌方「天罚」七代机技术验证机在 2 架 F-22A 与 2 架 MQ-28 自主护航下进入「${env.name}」（周期 ${cp.cycle} · 威胁 ${threat}）。它拥有宽频电子战与约每 5 秒一次的定向能反导——用超远程弹饱和攻击、近距弹与僚机集火把它打下来！`
        : `ACE F-47「幽灵」六代机在 2 架 F-22A 与 2 架 MQ-28 自主护航下进入「${env.name}」（周期 ${cp.cycle} · 威胁 ${threat}）。F-47 强在宽频电子战、融合感知与忠诚僚机母机能力；用歼-36 / 歼-50 的 PL-17 或能量优势把它打下来！（威胁 7 以上将出现「天罚」七代验证机）`;
      enBrief = boss7
        ? `The Western TD-7W 7th-gen demonstrator enters ${env.en} (cycle ${cp.cycle}, threat ${threat}) with two F-22A and two MQ-28. It combines broadband EW with directed-energy missile defence every ~5s — saturate it with heavy missiles and focused wingmen.`
        : `The ACE F-47 enters ${env.en} (cycle ${cp.cycle}, threat ${threat}) with two F-22A and two autonomously screening MQ-28. It leans on broadband EW, sensor fusion and drone-mother coordination — answer with J-36/J-50 PL-17s or raw energy. At threat 7+ the TD-7W 7th-gen demonstrator leads the package.`;
      tip = boss7 ? '先用 E 超远程弹骗出定向能反导，再让僚机「集火」、用 PL-15/PL-17 连续饱和；WVR 格斗弹留到 150m 内。' : 'F-47 在 66% / 32% 血量进入干扰/狂暴阶段；Z 切「集火」让僚机一起打，保留近距弹。';
      enTip = boss7 ? 'Bait the directed-energy intercept with an E heavy missile, then Z FOCUS wingmen and saturate with BVR/heavy shots; save WVR for under 150m.' : 'The F-47 shifts phases at 66% / 32% HP; Z FOCUS piles wingmen onto it, save WVR missiles.';
      const bossId = boss7 ? 'td7w' : 'f47';
      comp.push([bossId, boss7 ? 'ACE · TD-7W「天罚」七代技术验证机' : 'ACE · F-47「幽灵」六代机', hm(base * (boss7 ? 1.16 : 1.28 + 0.02 * threat)), false, 'boss']);
      comp.push(['f22', 'F-22A「猛禽」护航机 1', hm(base * 1.04), false, 'escort']);
      comp.push(['f22', 'F-22A「猛禽」护航机 2', hm(base * 1.04), false, 'escort']);
      comp.push(['mq28', 'MQ-28「幽灵蝙蝠」僚机 1', hm(base * 1.05), true, 'drone']);
      comp.push(['mq28', 'MQ-28「幽灵蝙蝠」僚机 2', hm(base * 1.05), true, 'drone']);
    }
    return { m: { mode, title, enTitle, brief, enBrief, tip, enTip, campaign: true, phase: w, phases: len, threat, envKey: envN, samCount: mode === 'sead' ? (2 + (threat >= 5 ? 1 : 0)) : 0 }, comp, env: envN };
  }
  function buildCampaignPlan(cpIn) {
    const c = normalizeCampaign(cpIn);
    const threat = campaignThreatOf(c);
    const len = 3 + (threat >= 3 ? 1 : 0) + (threat >= 5 ? 1 : 0);
    const baseEnv = ((c.sortie * 2 + (c.cycle - 1) * 3) % 6) + 1;
    const modes = [];
    const bossSortie = (c.sortie % 4 === 3) || c.cycle >= 2 || threat >= 5;
    const firstPool = ['intercept', 'swarm', 'sweep'];
    modes.push(firstPool[(c.sortie + c.cycle - 1) % firstPool.length]);
    const midPool = ['sweep', 'escort', 'swarm', 'awacs', 'ace'];
    let k = (c.sortie * 2 + c.cycle) % midPool.length, guard = 0;
    while (modes.length < len - 1 && guard < 40) {
      guard++;
      const m = midPool[k % midPool.length]; k++;
      if (modes.indexOf(m) >= 0) continue;
      if (m === 'ace' && !bossSortie) continue; // keep the final ace duel distinct
      modes.push(m);
    }
    while (modes.length < len - 1) { const fb = midPool.find(x => modes.indexOf(x) < 0 && (x !== 'ace' || bossSortie)); modes.push(fb || 'sweep'); }
    // v0.24 SEAD insertion: deterministic (some sorties / later cycles), swaps out a non-sweep mid phase so
    // existing plan variety and high-threat sweep coverage stay intact.
    const wantSead = (c.sortie % 3 === 2) || (c.cycle >= 2) || ((c.sortie + c.cycle) % 5 === 0);
    if (wantSead && modes.indexOf('sead') < 0) {
      let swapped = false;
      for (let i = modes.length - 1; i >= 1; i--) {
        if (modes[i] !== 'sweep' && modes[i] !== 'ace') { modes[i] = 'sead'; swapped = true; break; }
      }
      if (!swapped) { const fi = modes.findIndex((m, i) => i > 0 && m !== 'sweep'); if (fi > 0) modes[fi] = 'sead'; }
    }
    modes.push(bossSortie ? 'boss' : 'ace');
    const plan = [];
    for (let w = 1; w <= len; w++) {
      const envN = ((baseEnv - 1 + w - 1) % 6) + 1;
      plan.push(makeCampaignWave(modes[w - 1], envN, w, len, threat, c));
    }
    return plan;
  }

  // --------------------------------------------------------------------------
  // AirHud — 3D target markers, off-screen arrows, lock ring, gun lead pipper,
  // damage numbers, directional radar scope and RWR warning strip.
  // --------------------------------------------------------------------------
  const AirHud = {
    el: null, mk: null, warn: null, card: null, cv: null, ctx: null, cardT: 0, _lastWarn: '', _lastModes: '', _popups: [], _v3: null, _v3b: null,
    modes: null, mapEl: null, mapCv: null, mapCtx: null, mapInfo: null,
    ensure() {
      if (this.el) return;
      const d = document.createElement('div'); d.id = 'awHud';
      d.innerHTML = `<div id="awWarn"></div><div id="awMarkers"></div><canvas id="awRadar" width="380" height="380"></canvas>
        <div id="awModes"></div>
        <div id="awMap"><div class="aw-map-hd"><b>战术地图 // TACTICAL MAP</b><span id="awMapInfo"></span></div><canvas id="awMapCv" width="1040" height="760"></canvas></div>
        <div id="awCard"><div class="k"></div><div class="t"></div><div class="d"></div><div class="tip"></div></div>`;
      document.body.appendChild(d);
      this.el = d; this.mk = d.querySelector('#awMarkers'); this.warn = d.querySelector('#awWarn'); this.card = d.querySelector('#awCard');
      this.cv = d.querySelector('#awRadar'); this.ctx = this.cv.getContext('2d');
      this.modes = d.querySelector('#awModes'); this.mapEl = d.querySelector('#awMap'); this.mapCv = d.querySelector('#awMapCv'); this.mapCtx = this.mapCv.getContext('2d'); this.mapInfo = d.querySelector('#awMapInfo');
      this._v3 = new THREE.Vector3(); this._v3b = new THREE.Vector3();
    },
    show() { this.ensure(); this.el.style.display = 'block'; },
    hide() { if (!this.el) return; this.el.style.display = 'none'; this.el.classList.remove('cockpit'); this.mk.innerHTML = ''; this.warn.innerHTML = ''; this.modes.innerHTML = ''; this._popups.length = 0; this._lastWarn = ''; this._lastModes = ''; this.mapEl.style.display = 'none'; this.card.classList.remove('show'); },
    // v0.20 — full-sector tactical map (M): arena, AEGIS base, contacts w/ roles, wingmen, missiles, ROE.
    drawTacticalMap(aw) {
      const c = this.mapCtx, v = G.player && G.player.vehicleRef; if (!c || !v) return;
      const W = 1040, H = 760, cx = W / 2, cy = H / 2 + 8, BND = ARENA.bound, sc = Math.min(W - 70, H - 64) / (BND * 2);
      const P = (x, z) => [cx + x * sc, cy + z * sc];
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.fillStyle = 'rgba(4,12,17,.94)'; c.fillRect(0, 0, W, H);
      // grid + arena border
      c.strokeStyle = 'rgba(99,229,234,.10)'; c.lineWidth = 1;
      const gs = BND / 6;
      for (let g = -BND + gs; g < BND; g += gs) { let a = P(g, -BND), b = P(g, BND); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); a = P(-BND, g); b = P(BND, g); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      c.strokeStyle = 'rgba(99,229,234,.5)'; c.lineWidth = 2; const c0 = P(-BND, -BND), c1 = P(BND, BND); c.strokeRect(c0[0], c0[1], c1[0] - c0[0], c1[1] - c0[1]);
      // compass
      c.fillStyle = 'rgba(159,178,184,.75)'; c.font = '700 17px "DejaVu Sans Mono",monospace'; c.textAlign = 'center'; c.fillText('N', cx, 24); c.fillText('S', cx, H - 16); c.fillText('W', 20, cy); c.fillText('E', W - 20, cy);
      // BVR range ring around player
      const [px0, py0] = P(v.pos.x, v.pos.z); const env = ENV_DEFS[aw.envWave] || ENV_DEFS[1];
      const bvrRange = ((v.aircraft && v.aircraft.bvr && v.aircraft.bvr.range) || 340) * env.bvrMul;
      c.strokeStyle = 'rgba(240,173,47,.32)'; c.setLineDash([8, 8]); c.lineWidth = 1.5; c.beginPath(); c.arc(px0, py0, bvrRange * sc, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      c.fillStyle = 'rgba(240,173,47,.65)'; c.font = '600 13px "DejaVu Sans Mono",monospace'; c.textAlign = 'left'; c.fillText(`BVR ${Math.round(bvrRange)}m`, px0 + 8, py0 - bvrRange * sc - 6);
      // AEGIS-7 airbase: 624m runway + apron footprint drawn to scale
      { const r0 = P(-52, -680), r1 = P(0, -54), ap0 = P(22, -402), ap1 = P(124, -50);
        c.fillStyle = 'rgba(99,229,234,.13)'; c.fillRect(ap0[0], ap0[1], ap1[0] - ap0[0], ap1[1] - ap0[1]); c.strokeStyle = 'rgba(99,229,234,.35)'; c.lineWidth = 1.2; c.strokeRect(ap0[0], ap0[1], ap1[0] - ap0[0], ap1[1] - ap0[1]);
        c.fillStyle = 'rgba(99,229,234,.34)'; c.fillRect(r0[0], r0[1], Math.max(4, r1[0] - r0[0]), r1[1] - r0[1]); c.strokeStyle = '#63e5ea'; c.lineWidth = 1.8; c.strokeRect(r0[0], r0[1], Math.max(4, r1[0] - r0[0]), r1[1] - r0[1]);
        c.save(); c.translate((r0[0] + r1[0]) / 2, (r0[1] + r1[1]) / 2); c.rotate(-Math.PI / 2); c.fillStyle = 'rgba(159,234,240,.75)'; c.font = '700 12px "DejaVu Sans Mono",monospace'; c.textAlign = 'center'; c.fillText('AEGIS-7 RWY 01/19 · 624m', 0, 4); c.restore();
      }
      const [bx, by] = P(-26, -46); c.strokeStyle = '#63e5ea'; c.lineWidth = 2.4; c.strokeRect(bx - 10, by - 10, 20, 20); c.fillStyle = 'rgba(99,229,234,.18)'; c.fillRect(bx - 10, by - 10, 20, 20);
      c.fillStyle = '#63e5ea'; c.font = '700 14px "DejaVu Sans Mono",monospace'; c.textAlign = 'center'; c.fillText(`AEGIS-7 ${Math.round(aw.baseHp)}%`, bx, by + 28);
      // hostile SAM sites: range ring, diamond icon and label
      for (const sm of (aw.sams || [])) {
        const [sx, sy] = P(sm.x, sm.z);
        if (!sm.alive) { c.strokeStyle = 'rgba(255,106,82,.45)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(sx - 7, sy - 7); c.lineTo(sx + 7, sy + 7); c.moveTo(sx + 7, sy - 7); c.lineTo(sx - 7, sy + 7); c.stroke(); continue; }
        c.strokeStyle = 'rgba(255,106,82,.32)'; c.setLineDash([5, 6]); c.lineWidth = 1.4; c.beginPath(); c.arc(sx, sy, 460 * sc, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
        c.fillStyle = 'rgba(255,106,82,.16)'; c.beginPath(); c.arc(sx, sy, 460 * sc, 0, Math.PI * 2); c.fill();
        const pulse = 1 + 0.16 * Math.sin(G.runTime * 5 + sm.x);
        c.fillStyle = '#ff6a52'; c.strokeStyle = '#ffd0c8'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(sx, sy - 10 * pulse); c.lineTo(sx + 10 * pulse, sy); c.lineTo(sx, sy + 10 * pulse); c.lineTo(sx - 10 * pulse, sy); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,214,204,.9)'; c.font = '700 12px "DejaVu Sans Mono",monospace'; c.fillText(`SAM ${sm.short || ''} · N ARM`, sx, sy - 15); c.fillStyle = '#ffd0c8'; c.font = '600 10px "DejaVu Sans Mono",monospace'; c.fillText('4', sx, sy + 18);
      }
      // friendly AWACS: VIP (escort) and/or persistent support
      for (const vp of [aw.vip, (aw.awacs && aw.awacs !== aw.vip ? aw.awacs : null)]) {
        if (!vp || !vp.alive) continue;
        const [vx, vy] = P(vp.pos.x, vp.pos.z); c.fillStyle = '#63e5ea'; c.beginPath(); c.moveTo(vx, vy - 11); c.lineTo(vx + 10, vy + 8); c.lineTo(vx - 10, vy + 8); c.closePath(); c.fill();
        c.font = '600 13px "DejaVu Sans Mono",monospace'; c.fillText(`${vp.short || 'KJ-500'}${vp === aw.vip ? ' VIP' : ' AWACS'}`, vx, vy - 15);
      }
      // enemy contacts
      c.textAlign = 'center';
      for (const e of (aw.contacts || [])) {
        if (!e.alive || !e._aw) continue; const a = e._aw; const [ex, ey] = P(e.pos.x, e.pos.z);
        const col = a.boss ? '#ff9b5e' : a.isAwacs ? '#ffd45e' : a.stealth && a.isDrone ? '#ff8fb0' : '#ff6a52';
        c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 2;
        if (a.isAwacs) { c.strokeRect(ex - 8, ey - 8, 16, 16); c.fillRect(ex - 3, ey - 3, 6, 6); }
        else if (a.boss) { c.beginPath(); c.moveTo(ex, ey - 11); c.lineTo(ex + 11, ey); c.lineTo(ex, ey + 11); c.lineTo(ex - 11, ey); c.closePath(); c.fill(); }
        else { c.beginPath(); c.arc(ex, ey, a.isDrone ? 3.8 : 5.5, 0, Math.PI * 2); c.fill(); }
        if (a.isStrike && !a.strikeDone) { c.fillStyle = '#ffd45e'; c.fillRect(ex - 2.5, ey - 13, 5, 5); }
        if (v.awManualTarget === e) { c.strokeStyle = '#eaf6f8'; c.lineWidth = 1.6; c.strokeRect(ex - 12, ey - 12, 24, 24); }
        if (e === aw.awacsMark) { c.strokeStyle = '#63e5ea'; c.lineWidth = 1.6; c.beginPath(); c.arc(ex, ey, 16, 0, Math.PI * 2); c.stroke(); }
        c.fillStyle = 'rgba(234,246,248,.85)'; c.font = '600 12px "DejaVu Sans Mono",monospace';
        const rl = a.role === 'drone' ? 'UAV' : a.boss ? 'BOSS' : a.isAwacs ? 'AWACS' : a.isStrike ? 'STRIKE' : a.isHunter ? 'HUNTER' : a.ace ? 'ACE' : '';
        c.fillText(`${a.short} ${rl} ${Math.round(e.pos.y)}m`, ex, ey - 15);
      }
      // incoming missiles
      for (const r of (G.rockets || [])) if (r.owner === 'enemy' && r.homing && r.life > 0) { const [rx, ry] = P(r.pos.x, r.pos.z); c.fillStyle = '#ff2f26'; c.beginPath(); c.arc(rx, ry, 3, 0, Math.PI * 2); c.fill(); }
      // wingmen
      for (const w of (aw.wingmen || [])) if (w.alive && w.root && w.root.visible) { const [wx, wy] = P(w.pos.x, w.pos.z); c.fillStyle = '#63ff9a'; c.beginPath(); c.moveTo(wx, wy - 8); c.lineTo(wx + 7, wy + 6); c.lineTo(wx - 7, wy + 6); c.closePath(); c.fill(); c.font = '600 12px "DejaVu Sans Mono",monospace'; c.fillText(`W${w.slot + 1}`, wx, wy + 20); }
      // friendly escort fighters
      for (const a of (aw.airAllies || [])) if (a.alive && a.root && a.root.visible) { const [ax, ay] = P(a.pos.x, a.pos.z); c.fillStyle = '#8fd8ff'; c.save(); c.translate(ax, ay); c.rotate(Math.PI / 4); c.fillRect(-5.5, -5.5, 11, 11); c.restore(); c.font = '600 12px "DejaVu Sans Mono",monospace'; c.fillText(`A${a.slot + 1}`, ax, ay + 20); }
      // player + target line
      const tgt = v.awLockTarget || v.awManualTarget; if (tgt && tgt.alive) { const [tx, ty] = P(tgt.pos.x, tgt.pos.z); c.strokeStyle = 'rgba(240,173,47,.8)'; c.lineWidth = 1.8; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(px0, py0); c.lineTo(tx, ty); c.stroke(); c.setLineDash([]); }
      c.save(); c.translate(px0, py0); c.rotate(Math.atan2(v.velX || 0, -(v.velZ || 0)));
      c.fillStyle = '#eaf6f8'; c.beginPath(); c.moveTo(0, -13); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath(); c.fill(); c.restore();
      // legend
      c.textAlign = 'left'; c.fillStyle = 'rgba(159,178,184,.8)'; c.font = '600 13px "DejaVu Sans Mono",monospace';
      c.fillText('▮ AEGIS-7 624m跑道  ● 敌机  ◆ 红色菱形=SAM(460m射程环)  ▲ 僚机  ◆ 友机  ▲青=预警机  ○青环=AWACS引导  ◇=F-47  ✦=STRIKE  红线=来袭导弹', 22, H - 22);
      const roe = ROE_DEFS[aw.roe || 0]; const m = aw.mission || MISSION_DEFS[aw.wave] || MISSION_DEFS[1];
      const samAliveN = (aw.sams || []).filter(x => x.alive).length;
      if (this.mapInfo) this.mapInfo.textContent = `WAVE ${aw.wave}/${aw.maxWaves || ARENA.maxWaves} · ${mTitle(m)} · ${tt(env.name, env.en)} · ${tt('僚机 ROE', 'WINGMAN ROE')}: ${tt(roe.name, roe.en)} · ${tt('敌机', 'BANDITS')} ${aw.contacts.filter(e => e.alive).length}${samAliveN ? ' · SAM ' + samAliveN : ''}`;
    },
    cardFor(n, mIn, maxW) {
      const m = mIn || MISSION_DEFS[n]; if (!m || !this.el) return; const mw = maxW || ARENA.maxWaves;
      this.card.querySelector('.k').textContent = (isEn() ? `WAVE ${n} / ${mw} // ` : `第 ${n}/${mw} 波 // `) + mTitle(m);
      this.card.querySelector('.t').textContent = isEn() ? m.enTitle : m.title;
      this.card.querySelector('.d').textContent = mBrief(m);
      this.card.querySelector('.tip').textContent = '▶ ' + mTip(m);
      this.card.classList.remove('show'); void this.card.offsetWidth; this.card.classList.add('show'); this.cardT = 5.4;
    },
    render(dt, aw) {
      this.ensure();
      const p = G.player, v = p && p.vehicleRef;
      if (!v || v.type !== 'jet' || !G.airWarActive) { if (this.el.style.display !== 'none') this.hide(); return; }
      if (this.el.style.display !== 'block') this.show();
      { const ck = (v.camZoom || 0) === 1 && v.airState === 'air'; if (this.el.classList.contains('cockpit') !== ck) this.el.classList.toggle('cockpit', ck); }
      if (this.cardT > 0) { this.cardT -= dt; if (this.cardT <= 0) this.card.classList.remove('show'); }
      // v0.20 mode strip: auto-weapon / auto-defence / wingman ROE / FOV / map / environment
      { const roe = ROE_DEFS[aw.roe || 0], env = ENV_DEFS[aw.envWave] || ENV_DEFS[1];
        const swRd = (aw.wingStrikeCd || 0) > 0;
        const mStr = `<span class="${v.autoWeapon ? 'on' : ''}">[G] ${tt('自动武器', 'AUTO WPN')} ${v.autoWeapon ? 'ON' : 'OFF'}</span><span class="${v.autoDef ? 'on' : ''}">[H] ${tt('自动防御', 'AUTO DEF')} ${v.autoDef ? 'ON' : 'OFF'}</span><span>[Z] ${tt('僚机', 'WING')} ${tt(roe.name, roe.en)}</span><span class="${swRd ? '' : 'on'}">[X] ${tt('蜂群齐射', 'SWARM SALVO')} ${swRd ? Math.ceil(aw.wingStrikeCd) + 's' : tt('就绪', 'READY')}</span><span>[T] ${tt('视角', 'VIEW')} ${tt(['追尾', '座舱', '望远', '广角'][v.camZoom || 0], ['CHASE', 'COCKPIT', 'ZOOM', 'WIDE'][v.camZoom || 0])}</span><span>[Space] ${tt('急转', 'BREAK')} ${(v.breakCd || 0) > 0 ? Math.ceil(v.breakCd) + 's' : tt('就绪', 'READY')}</span><span class="${(v.armAmmo || 0) > 0 ? 'on' : ''}">[N] ARM ${v.armAmmo == null ? 3 : v.armAmmo}</span><span>[M] ${tt('战术地图', 'MAP')}</span><span class="env">${tt(env.name, env.en)}${env.bvrMul < 1 ? ' · BVR -' + Math.round((1 - env.bvrMul) * 100) + '%' : ''}</span>`;
        if (mStr !== this._lastModes) { this._lastModes = mStr; this.modes.innerHTML = mStr; } }
      const cam = G.camera, W = window.innerWidth, H = window.innerHeight;
      const v3 = this._v3, v3b = this._v3b;
      cam.getWorldDirection(v3b);
      const fx = v3b.x, fy = v3b.y, fz = v3b.z;
      const hf = Math.hypot(fx, fz) || 1, hfx = fx / hf, hfz = fz / hf;
      const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
      const project = (x, y, z) => {
        const dx = x - cx, dy = y - cy, dz = z - cz;
        const front = dx * fx + dy * fy + dz * fz;
        v3.set(x, y, z).project(cam);
        const on = front > 0.6 && v3.z < 1 && Math.abs(v3.x) < 1.02 && Math.abs(v3.y) < 1.02;
        return { on, sx: (v3.x * 0.5 + 0.5) * W, sy: (-v3.y * 0.5 + 0.5) * H };
      };
      const offPos = (x, z) => {
        const dx = x - v.pos.x, dz = z - v.pos.z;
        const f = dx * hfx + dz * hfz; const rt = dx * hfz - dz * hfx; // screen-right on heading-up radar
        const ang = Math.atan2(rt, f); // 0 = ahead (top), + = right
        return { x: W * 0.5 + Math.sin(ang) * W * 0.42, y: H * 0.47 - Math.cos(ang) * H * 0.36, ang };
      };
      let html = '';
      const mk = (cls, x, y, inner, style) => `<div class="aw-mk ${cls}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;${style || ''}">${inner}</div>`;
      // ---- enemy markers ----
      const pAD = (BP.AirDims && v.aircraft) ? BP.AirDims.modsOf(v.aircraft) : null;
      const techHud = this.techMods ? this.techMods() : null;
      const sensorCut = pAD ? pAD.markerRange * ((techHud && techHud.markerMul) || 1) * (aw.wingLinkSensorMul ? aw.wingLinkSensorMul() : 1) * (aw.awacsMarkerMul ? aw.awacsMarkerMul() : (aw.awacsOnline() ? 1.25 : 1)) : 9999;
      let nearestMissile = null, missileCount = 0;
      for (const e of (aw.contacts || [])) {
        if (!e.alive || !e._aw) continue;
        const ex = e.pos.x, ey = e.pos.y, ez = e.pos.z;
        const dist = Math.hypot(ex - v.pos.x, ey - v.pos.y, ez - v.pos.z);
        const isSel = v.awManualTarget === e;
        const isLock = v.awLockTarget === e && v.awLockHold;
        // v0.21 sensor dimension: contacts beyond radar marker range stay unseen (unless selected/boss); degraded radar after losing own AWACS
        const hidden = (aw.vipLost && dist > 260 && !e._aw.boss) || (dist > sensorCut && !e._aw.boss && !isSel);
        const pr = project(ex, ey, ez);
        const pct = isLock ? clamp((v.awLockT || 0) / (v.awLockDur || 0.6), 0, 1) : 0;
        const locked = isLock && pct >= 1;
        const isAwMark = e === aw.awacsMark;
        const cls = `enemy ${hidden ? 'ghost' : ''} ${locked ? 'locked' : isLock ? 'locking' : ''} ${e._aw.stealth && dist > 260 ? 'stealth' : ''} ${isSel ? 'selected' : ''} ${isAwMark ? 'guided' : ''}`;
        if (!pr.on) {
          const op = offPos(ex, ez);
          const dTxt = `${e._aw.short || '?'} ${Math.round(dist)}m`;
          html += `<div class="aw-mk off ${cls}" style="left:${op.x.toFixed(1)}px;top:${op.y.toFixed(1)}px"><div class="arrow" style="transform:translate(-50%,-50%) rotate(${op.ang}rad)"></div><div class="offtag">${esc(dTxt)}</div></div>`;
          continue;
        }
        const hpPct = clamp(e.hp / Math.max(1, e.maxHp), 0, 1) * 100;
        const roleTag = e._aw.isAwacs ? 'AWACS' : e._aw.boss ? 'ACE' : e._aw.isStrike && !e._aw.strikeDone ? 'STRIKE' : e._aw.isHunter ? 'HUNTER' : e._aw.role === 'ace' ? 'ACE' : '';
        const lockTxt = isLock ? `<div class="aw-mk-lock">${locked ? (isEn() ? 'LOCKED · FIRE' : '锁定完成 · 发射') : (isEn() ? 'LOCKING ' : '锁定 ') + Math.round(pct * 100) + '%'}</div>` : '';
        const wvrTxt = v.awWvrTarget === e ? `<div class="aw-mk-wvr">Q ${esc(v.aircraft.wvr.name.split(' ')[0])}</div>` : '';
        const ring = isLock ? `<div class="ring" style="--deg:${(pct * 360).toFixed(0)}deg"></div>` : '';
        const hdE = Math.hypot(ex - v.pos.x, ez - v.pos.z) || 1; const closingE = -((e._aw.vx || 0) * (ex - v.pos.x) + (e._aw.vz || 0) * (ez - v.pos.z)) / hdE;
        const aspect = closingE > 14 ? tt('迎头', 'HOT') : closingE < -10 ? tt('尾追', 'TAIL') : tt('侧向', 'BEAM');
        html += mk(cls, pr.sx, pr.sy, `${ring}<div class="box"></div><div class="tag">${isSel ? '◎ ' : ''}${isAwMark ? `<em>AWACS 引导</em> ` : ''}${roleTag ? `<em>${roleTag}</em> ` : ''}${esc(e._aw.short || '')} · ${Math.round(dist)}m · <span style="color:#9fb2b8">${aspect}</span></div><div class="hp"><i style="width:${hpPct.toFixed(0)}%"></i></div>${lockTxt}${wvrTxt}`);
        // damage numbers (throttled per enemy)
        if (e._awHpLast != null && e.hp < e._awHpLast - 0.5) { e._awPopAcc = (e._awPopAcc || 0) + (e._awHpLast - e.hp); e._awPopAt = G.runTime; }
        e._awHpLast = e.hp;
        if (e._awPopAcc && G.runTime - (e._awPopAt || 0) < dt + 0.002 && G.runTime - (e._awPopShownT || -99) > 0.13) {
          e._awPopShownT = G.runTime; this._popups.push({ x: pr.sx + rand(-12, 12), y: pr.sy - 18, txt: '-' + Math.round(e._awPopAcc), t: 0.75 }); e._awPopAcc = 0;
          if (this._popups.length > 18) this._popups.shift();
        }
      }
      // ---- v0.24 enemy SAM sites: 3D diamond markers + radar range hint ----
      for (const sm of (aw.sams || [])) {
        if (!sm.alive) continue;
        const distS = Math.hypot(sm.x - v.pos.x, sm.z - v.pos.z);
        const prS = project(sm.x, 4.6, sm.z);
        const hpS = clamp(sm.hp / Math.max(1, sm.maxHp), 0, 1) * 100;
        const hotS = G.runTime - (sm.hitT || -99) < 1.2;
        if (prS.on) html += mk('sam ' + (hotS ? 'hot' : ''), prS.sx, prS.sy, `<div class="box"></div><div class="tag"><em>SAM</em> ${esc(isEn() ? sm.en : sm.name)} · ${Math.round(distS)}m · N ARM</div><div class="hp sam"><i style="width:${hpS.toFixed(0)}%"></i></div>`);
        else { const opS = offPos(sm.x, sm.z); html += `<div class="aw-mk off sam" style="left:${opS.x.toFixed(1)}px;top:${opS.y.toFixed(1)}px"><div class="arrow" style="transform:translate(-50%,-50%) rotate(${opS.ang}rad)"></div><div class="offtag">SAM · ${Math.round(distS)}m</div></div>`; }
      }
      // ---- friendly AWACS: VIP (escort wave) and/or persistent datalink support ----
      { const awacsList = [];
        if (aw.vip && aw.vip.alive) awacsList.push({ vp: aw.vip, vip: true });
        if (aw.awacs && aw.awacs.alive && aw.awacs !== aw.vip) awacsList.push({ vp: aw.awacs, vip: false });
        for (const ent of awacsList) {
          const vp = ent.vp, pr = project(vp.pos.x, vp.pos.y, vp.pos.z); const sNm = vp.short || '空警-500';
          if (pr.on) {
            const hpPct = clamp(vp.hp / vp.maxHp, 0, 1) * 100; const hot = G.runTime - (vp.hitT || -99) < 1.3;
            html += mk('vip ' + (hot ? 'hot' : ''), pr.sx, pr.sy, `<div class="box"></div><div class="tag"><em>${ent.vip ? 'VIP' : 'AWACS'}</em> ${esc(sNm)}${ent.vip ? '' : ' · 数据链'} · ${Math.round(hpPct)}%</div><div class="hp vip"><i style="width:${hpPct.toFixed(0)}%"></i></div>`);
          } else {
            const op = offPos(vp.pos.x, vp.pos.z);
            html += `<div class="aw-mk off vip" style="left:${op.x.toFixed(1)}px;top:${op.y.toFixed(1)}px"><div class="arrow" style="transform:translate(-50%,-50%) rotate(${op.ang}rad)"></div><div class="offtag">${esc(sNm)} · ${Math.round(Math.hypot(vp.pos.x - v.pos.x, vp.pos.z - v.pos.z))}m</div></div>`;
          }
        }
      }
      // ---- wingmen (UCAV swarm) ----
      for (const w of (aw.wingmen || [])) {
        if (!w.alive || !w.root || !w.root.visible) continue;
        const pr = project(w.pos.x, w.pos.y, w.pos.z);
        if (pr.on) html += mk('wing' + (w.evadeT > 0 ? ' evading' : ''), pr.sx, pr.sy, `<div class="dot"></div><div class="tag">僚机 ${w.slot + 1}${w.evadeT > 0 ? ' · 规避' : ''} · 弹${w.ammo == null ? '∞' : w.ammo}</div>`);
      }
      // ---- friendly escort fighters (2-ship flight) ----
      for (const a of (aw.airAllies || [])) {
        if (!a.alive || !a.root || !a.root.visible) continue;
        const pr = project(a.pos.x, a.pos.y, a.pos.z);
        if (!pr.on) continue;
        const hpA = clamp(a.hp / Math.max(1, a.maxHp), 0, 1) * 100;
        const hotA = G.runTime - (a.hitT || -99) < 1.3;
        html += mk('ally' + (a.evadeT > 0 ? ' evading' : '') + (hotA ? ' hot' : ''), pr.sx, pr.sy, `<div class="dot"></div><div class="tag">友机 ${esc(a.short)}${a.evadeT > 0 ? ' · 规避' : ''} · ${Math.round(hpA)}%</div><div class="hp ally"><i style="width:${hpA}%"></i></div>`);
      }
      // ---- incoming missiles ----
      for (const r of (G.rockets || [])) {
        if (r.owner !== 'enemy' || !r.homing || r.life <= 0) continue;
        const dd = Math.hypot(r.pos.x - v.pos.x, r.pos.y - v.pos.y, r.pos.z - v.pos.z);
        if (dd > 520) continue;
        missileCount++;
        if (!nearestMissile || dd < nearestMissile.d) {
          const dx = r.pos.x - v.pos.x, dz = r.pos.z - v.pos.z; const f = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw); const rt = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw);
          let clock = Math.round(((Math.atan2(rt, f) / Math.PI * 6 + 12) % 12) || 12); if (clock <= 0) clock += 12;
          nearestMissile = { d: dd, clock, bearing: Math.atan2(rt, f) };
        }
        const pr = project(r.pos.x, r.pos.y, r.pos.z);
        if (pr.on) html += mk('missile', pr.sx, pr.sy, `<div class="box"></div><div class="tag">⚠ 来袭导弹 ${Math.round(dd)}m</div>`);
        else {
          const dx = r.pos.x - v.pos.x, dz = r.pos.z - v.pos.z; const f = dx * hfx + dz * hfz, rt = dx * hfz - dz * hfx; const ang = Math.atan2(rt, f);
          html += `<div class="aw-mk off missile" style="left:${(W * 0.5 + Math.sin(ang) * W * 0.42).toFixed(1)}px;top:${(H * 0.47 - Math.cos(ang) * H * 0.36).toFixed(1)}px"><div class="arrow" style="transform:translate(-50%,-50%) rotate(${ang}rad)"></div><div class="offtag">导弹 ${Math.round(dd)}m</div></div>`;
        }
      }
      // ---- gun lead pipper ----
      if (v.awLead && v.awLead.tgt && v.awLead.tgt.alive) {
        const lp = v.awLead.p; const pr = project(lp.x, lp.y, lp.z);
        if (pr.on) html += `<div class="aw-lead" style="left:${pr.sx.toFixed(1)}px;top:${pr.sy.toFixed(1)}px"><i></i><span>机炮前置</span></div>`;
      }
      // ---- damage popups ----
      for (let i = this._popups.length - 1; i >= 0; i--) {
        const q = this._popups[i]; q.t -= dt; q.y -= 30 * dt;
        if (q.t <= 0) { this._popups.splice(i, 1); continue; }
        html += `<div class="aw-dmg" style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px;opacity:${clamp(q.t / 0.75, 0, 1).toFixed(2)}">${q.txt}</div>`;
      }
      this.mk.innerHTML = html;

      // ---- radar scope ----
      const c = this.ctx; if (c) {
        const S = 380, R = 150, cxr = 190, cyr = 190;
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S); c.save(); c.translate(cxr, cyr);
        const pADr = (BP.AirDims && v.aircraft) ? BP.AirDims.modsOf(v.aircraft) : null;
        const range = (aw.vipLost ? 340 : 560) * (pADr ? pADr.radarMul : 1) * (aw.awacsSensorMul ? aw.awacsSensorMul() : (aw.awacsOnline() ? 1.22 : 1));
        c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fillStyle = 'rgba(4,14,18,.78)'; c.fill(); c.strokeStyle = 'rgba(99,229,234,.65)'; c.lineWidth = 2.5; c.stroke();
        c.strokeStyle = 'rgba(99,229,234,.16)'; c.lineWidth = 1.5;
        for (const rr of [R / 3, R * 2 / 3]) { c.beginPath(); c.arc(0, 0, rr, 0, Math.PI * 2); c.stroke(); }
        c.beginPath(); c.moveTo(-R, 0); c.lineTo(R, 0); c.moveTo(0, -R); c.lineTo(0, R); c.stroke();
        // sweep
        const sw = (G.runTime * 1.9) % (Math.PI * 2); c.save(); c.rotate(sw); c.strokeStyle = 'rgba(99,229,234,.28)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -R); c.stroke(); c.restore();
        const yawP = v.yaw || 0, pfx = Math.sin(yawP), pfz = Math.cos(yawP);
        const sc = R / range;
        const blip = (wx, wz, color, r, clampEdge) => {
          const dx = wx - v.pos.x, dz = wz - v.pos.z; const f = dx * pfx + dz * pfz, rt = dx * pfz - dz * pfx;
          let px = rt * sc, py = -f * sc; const rr = Math.hypot(px, py);
          if (rr > R - 5) { if (!clampEdge) return; px *= (R - 5) / rr; py *= (R - 5) / rr; c.globalAlpha = 0.45; } else c.globalAlpha = 1;
          c.fillStyle = color; c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
          return { px, py, rr };
        };
        // enemy contacts
        for (const e of (aw.contacts || [])) {
          if (!e.alive || !e._aw) continue;
          const awE = e._aw; const dx = e.pos.x - v.pos.x, dz = e.pos.z - v.pos.z; const d = Math.hypot(dx, dz);
          if (aw.vipLost && d > 300 && !awE.boss) continue;
          const stealthy = awE.stealth && d > 260;
          const col = awE.boss ? '#ff9b5e' : awE.isAwacs ? '#ffd45e' : stealthy ? 'rgba(255,106,82,.42)' : '#ff6a52';
          const b = blip(e.pos.x, e.pos.z, col, awE.isAwacs || awE.boss ? 6 : 4.5, true); if (!b) continue;
          // altitude tick
          const altDiff = (e.pos.y - v.pos.y); c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.moveTo(b.px, b.py); c.lineTo(b.px + clamp(-altDiff * 0.12, -10, 10), b.py - clamp(altDiff * 0.12, -10, 10)); c.stroke();
          if (awE.isAwacs) { c.strokeStyle = col; c.lineWidth = 2; c.strokeRect(b.px - 7, b.py - 7, 14, 14); }
          if (awE.boss) { c.beginPath(); c.moveTo(b.px, b.py - 8); c.lineTo(b.px + 8, b.py); c.lineTo(b.px, b.py + 8); c.lineTo(b.px - 8, b.py); c.closePath(); c.fillStyle = 'rgba(255,155,94,.3)'; c.fill(); c.strokeStyle = col; c.stroke(); }
          if (awE.isStrike && !awE.strikeDone) { c.fillStyle = '#ffd45e'; c.fillRect(b.px - 2, b.py - 9, 4, 4); }
        }
        // hostile SAM sites (red hollow squares)
        for (const sm of (aw.sams || [])) {
          if (!sm.alive) continue; const b = blip(sm.x, sm.z, '#ff6a52', 4.2, true); if (!b) continue;
          c.strokeStyle = '#ff6a52'; c.lineWidth = 2; c.strokeRect(b.px - 5.5, b.py - 5.5, 11, 11); c.fillStyle = 'rgba(255,106,82,.28)'; c.fillRect(b.px - 5.5, b.py - 5.5, 11, 11);
        }
        // friendly AWACS (VIP and/or support)
        for (const vp of [aw.vip, (aw.awacs && aw.awacs !== aw.vip ? aw.awacs : null)]) {
          if (!vp || !vp.alive) continue;
          const dx = vp.pos.x - v.pos.x, dz = vp.pos.z - v.pos.z; const f = dx * pfx + dz * pfz, rt = dx * pfz - dz * pfx;
          let px = rt * sc, py = -f * sc; const rr = Math.hypot(px, py); if (rr > R - 6) { px *= (R - 6) / rr; py *= (R - 6) / rr; }
          c.fillStyle = '#63e5ea'; c.beginPath(); c.moveTo(px, py - 8); c.lineTo(px + 7, py + 6); c.lineTo(px - 7, py + 6); c.closePath(); c.fill();
        }
        // AEGIS-7 base marker
        { const dxB = -26 - v.pos.x, dzB = -46 - v.pos.z; const fB = dxB * pfx + dzB * pfz, rtB = dxB * pfz - dzB * pfx; let pxB = rtB * sc, pyB = -fB * sc; const rrB = Math.hypot(pxB, pyB); if (rrB > R - 6) { pxB *= (R - 6) / rrB; pyB *= (R - 6) / rrB; } c.strokeStyle = '#63e5ea'; c.lineWidth = 2.4; c.strokeRect(pxB - 6, pyB - 6, 12, 12); c.fillStyle = 'rgba(99,229,234,.22)'; c.fillRect(pxB - 6, pyB - 6, 12, 12); }
        // wingmen
        for (const w of (aw.wingmen || [])) if (w.alive && w.root && w.root.visible) blip(w.pos.x, w.pos.z, '#63ff9a', 3.2, false);
        // friendly escort fighters (cyan-blue diamonds)
        for (const a of (aw.airAllies || [])) if (a.alive && a.root && a.root.visible) {
          const b = blip(a.pos.x, a.pos.z, '#8fd8ff', 3.8, false);
          if (b) { c.strokeStyle = '#8fd8ff'; c.lineWidth = 2; c.save(); c.translate(b.px, b.py); c.rotate(Math.PI / 4); c.strokeRect(-4.5, -4.5, 9, 9); c.restore(); }
        }
        // incoming missiles
        for (const r of (G.rockets || [])) if (r.owner === 'enemy' && r.homing && r.life > 0) {
          if (Math.hypot(r.pos.x - v.pos.x, r.pos.z - v.pos.z) > range * 1.3) continue;
          blip(r.pos.x, r.pos.z, '#ff3b30', 2.6, true);
        }
        // player
        c.fillStyle = '#eaf6f8'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6.5, 7); c.lineTo(0, 3.5); c.lineTo(-6.5, 7); c.closePath(); c.fill();
        c.fillStyle = 'rgba(159,178,184,.85)'; c.font = '700 19px "DejaVu Sans Mono",monospace'; c.textAlign = 'center';
        c.fillText(`R ${Math.round(range)}m`, 0, R - 12);
        c.restore();
      }

      // ---- warning strip ----
      const wr = [];
      { const envW = ENV_DEFS[aw.envWave] || ENV_DEFS[1], roeW = ROE_DEFS[aw.roe || 0];
        wr.push(`<span class="env">${tt(envW.name, envW.en)}${envW.bvrMul < 1 ? ' · BVR -' + Math.round((1 - envW.bvrMul) * 100) + '%' : ''}</span>`);
        wr.push(`<span class="wing">${tt('僚机', 'WING')} ${tt(roeW.name, roeW.en)} · ${aw.wingmen.filter(w => w.alive).length}/${aw.wingmen.length} · ${v.autoWeapon ? tt('自动武器 ON', 'AUTO WPN ON') : tt('手动武器', 'MANUAL WPN')}${v.autoDef ? ' · ' + tt('自动防御 ON', 'AUTO DEF ON') : ''}</span>`); }
      if (nearestMissile) wr.push(`<span class="bad">⚠ 导弹来袭 ×${missileCount} · ${Math.round(nearestMissile.d)}m · ${nearestMissile.clock}点钟</span>`);
      if ((!aw.campaignMode && aw.wave === 1) || aw.baseHp < 100 || (aw.mission && aw.mission.mode === 'intercept')) wr.push(`<span class="${aw.baseHp < 100 ? 'bad' : 'ok'}">AEGIS 基地 ${Math.round(aw.baseHp)}%</span>`);
      { let near = 1e9; for (const e of aw.contacts) if (e.alive && e._aw && e._aw.isStrike && !e._aw.strikeDone) { near = Math.min(near, Math.hypot(e.pos.x + 26, e.pos.z + 46)); } if (near < 230) wr.push(`<span class="bad">突防机距跑道 ${Math.round(near)}m</span>`); }
      if (aw.vip) wr.push(`<span class="${aw.vip.alive ? 'ok' : 'bad'}">VIP ${esc(aw.vip.short || '空警-500')} ${aw.vip.alive ? Math.round(aw.vip.hp / aw.vip.maxHp * 100) + '%' : '已损失'}</span>`);
      if (aw.awacs) wr.push(`<span class="${aw.awacs.alive ? 'ok' : 'bad'}">${aw.awacs.alive ? `预警机 ${esc(aw.awacs.short)} 数据链 ONLINE · 锁定 -10%` : '预警机离线 · 雷达/锁定支援中断'}</span>`);
      if (aw.airAllies && aw.airAllies.length) wr.push(`<span class="${aw.aliveAirAllies() ? 'wing' : 'bad'}">友机 ${aw.aliveAirAllies()}/${aw.airAllies.length} · 中距拦截</span>`);
      if (aw.wingmen && aw.wingmen.length) wr.push(`<span class="${aw.wingStrikeCd > 0 ? '' : 'ok'}">[X] 蜂群齐射 ${aw.wingStrikeCd > 0 ? '冷却 ' + aw.wingStrikeCd.toFixed(1) + 's' : '就绪'} · 存活僚机锁定 -${Math.round((1 - aw.wingLinkLockMul()) * 100)}%</span>`);
      { const sl = (aw.sams || []).filter(x => x.alive); if (sl.length) { let nd = 1e9, hot = false; for (const sm of sl) { const dd = Math.hypot(sm.x - v.pos.x, sm.z - v.pos.z); nd = Math.min(nd, dd); if (G.runTime - (sm.lastFireT || -99) < 2.4) hot = true; } wr.push(`<span class="${hot ? 'bad' : ''}">${hot ? '⚠ SAM 导弹来袭 · ' : ''}敌 SAM 阵地 ×${sl.length} · 最近 ${Math.round(nd)}m${(v.armAmmo || 0) > 0 ? ' · [N] ARM ×' + (v.armAmmo || 0) : ' · ARM 耗尽'}</span>`); } }
      if (aw.datalinkUp) wr.push(`<span class="bad">敌 E-7A 数据链 ONLINE</span>`);
      if (aw.datalinkDownT > 0) wr.push(`<span class="ok">敌数据链瘫痪 ${aw.datalinkDownT.toFixed(1)}s</span>`);
      if (aw.lockDebuffT > 0) wr.push(`<span class="bad">雷达受扰 · 锁定 -50% ${aw.lockDebuffT.toFixed(1)}s</span>`);
      if (aw.ewT > 0) wr.push(`<span class="ok">卫星电子战 ${aw.ewT.toFixed(1)}s</span>`);
      const ws = wr.join('');
      if (ws !== this._lastWarn) { this._lastWarn = ws; this.warn.innerHTML = ws; }
      if (aw.mapOpen) { if (this.mapEl.style.display !== 'block') this.mapEl.style.display = 'block'; this.drawTacticalMap(aw); }
      else if (this.mapEl.style.display !== 'none') this.mapEl.style.display = 'none';
    },
  };
  BP.AirHud = AirHud;

  // --------------------------------------------------------------------------
  // AirWar 2.0 state
  // --------------------------------------------------------------------------
  const AirWar = {
    active: false, ending: false, time: 0, wave: 0, waveState: 'idle', waveT: 0, waveTotal: 0, waveKilled: 0,
    kills: 0, score: 0, contacts: [], wingmen: [], airAllies: [], awacs: null, awacsMark: null, awacsMarkT: 0, wingStrikeCd: 0, ewT: 0, ewCd: 0, landedOnce: false, aircraftId: 'j20',
    damageTaken: 0, _lastToastT: -99, _warnT: -99, _waveStartHp: 0,
    sams: [], arms: [], samsKilled: 0, _samWarnT: -99,
    baseHp: 100, vip: null, vipLost: false, datalinkUp: false, datalinkDownT: 0, lockDebuffT: 0, _bossDown: false,
    mission: null, skyGroup: null, _baseDestroyedPending: false, _toneT: -99, _warnToneT: -99, _vipWarnT: -99, _datalinkMsgT: -99,
    roe: 0, envWave: 1, mapOpen: false, _lastWmToastT: -99, _lastWmState: {},
    resetRuntime() {
      try { this.clearSams(); } catch (e) { }
      this.sams = []; this.arms = []; this.samsKilled = 0; this._samWarnT = -99;
      this.active = false; this.ending = false; this.time = 0; this.wave = 0; this.waveState = 'idle'; this.waveT = 0; this.waveTotal = 0; this.waveKilled = 0;
      this.kills = 0; this.score = 0; this.contacts = []; this.wingmen = []; this.airAllies = []; this.awacs = null; this.awacsMark = null; this.awacsMarkT = 0; this.wingStrikeCd = 0; this.ewT = 0; this.ewCd = 0; this.landedOnce = false; this.damageTaken = 0;
      this.baseHp = 100; this.vip = null; this.vipLost = false; this.datalinkUp = false; this.datalinkDownT = 0; this.lockDebuffT = 0; this._bossDown = false;
      this.mission = null; this._baseDestroyedPending = false; this._toneT = -99; this._warnToneT = -99; this._vipWarnT = -99; this._datalinkMsgT = -99;
      this.roe = 0; this.envWave = 1; this.mapOpen = false; this._lastWmToastT = -99; this._lastWmState = {};
      this.campaignMode = false; this.campaignPlan = null; this.maxWaves = ARENA.maxWaves; this._hadAwacs = false; this._bossPhaseFired = false;
      if (this.skyGroup) this.skyGroup.visible = false;
    },
    aliveSams() { return (this.sams || []).filter(s => s.alive).length; },
    clearSams() {
      for (const sm of (this.sams || [])) { if (sm.group && sm.group.parent) sm.group.parent.remove(sm.group); }
      this.sams = []; this.arms = [];
    },
    makeSamSite(def, hp, idx) {
      const scene = G.world && G.world.scene; if (!scene) return null;
      const grp = new THREE.Group(); grp.position.set(def.x, 0, def.z);
      const matPad = new THREE.MeshPhongMaterial({ color: 0x4c5a5f, shininess: 8 });
      const matDark = new THREE.MeshPhongMaterial({ color: 0x1d282d, shininess: 22 });
      const matMetal = new THREE.MeshPhongMaterial({ color: 0x39484d, shininess: 40 });
      const matHaz = new THREE.MeshPhongMaterial({ color: 0xc99535, shininess: 18 });
      const matRed = new THREE.MeshBasicMaterial({ color: 0xff4a36, toneMapped: false });
      const matGlow = new THREE.MeshBasicMaterial({ color: 0xff7a52, toneMapped: false });
      const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, destruct = false) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.userData.destructible = destruct; grp.add(o); return o; };
      add(new THREE.CylinderGeometry(31, 33, 1.8, 8), matPad, 0, -0.15, 0);
      add(new THREE.CylinderGeometry(25, 25, 0.5, 8), matDark, 0, 0.95, 0);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; add(new THREE.BoxGeometry(2.2, 0.16, 7.5), matHaz, Math.cos(a) * 27, 0.8, Math.sin(a) * 27, 0, -a, 0); }
      add(new THREE.BoxGeometry(9, 3.1, 4.6), matDark, -3, 2.8, 4, 0, 0.2, 0, true);
      add(new THREE.BoxGeometry(3.0, 1.6, 2.4), matMetal, 0.5, 4.9, 4, 0, 0.2, 0, true);
      add(new THREE.BoxGeometry(0.7, 4.6, 0.7), matMetal, 0, 7.2, 3.8, 0, 0, 0, true);
      const dish = add(new THREE.BoxGeometry(10.5, 2.0, 0.8), matMetal, 0, 9.6, 3.8, 0, 0.35, 0.12, true);
      add(new THREE.BoxGeometry(8.0, 1.2, 0.35), matGlow, 0, 9.6, 3.35, 0, 0.35, 0.12, true);
      add(new THREE.SphereGeometry(0.65, 8, 6), matRed, 0, 12.2, 3.8, 0, 0, 0, true);
      add(new THREE.BoxGeometry(6.5, 2.2, 10.5), matDark, 15, 2.3, -5, 0, -0.35, 0, true);
      for (let i = 0; i < 4; i++) {
        add(new THREE.BoxGeometry(1.55, 1.55, 11.5), matMetal, 12.2 + i * 1.7, 5.0, -3.4, -0.62, -0.35, 0, true);
        add(new THREE.BoxGeometry(1.25, 1.25, 1.0), matHaz, 12.2 + i * 1.7, 8.35, 0.55, -0.62, -0.35, 0, true);
      }
      add(new THREE.BoxGeometry(6.0, 2.0, 7.5), matDark, -13, 2.2, -8, 0, 0.5, 0, true);
      add(new THREE.BoxGeometry(5.0, 2.6, 4.2), matMetal, -13, 4.5, -8, 0, 0.5, 0, true);
      add(new THREE.BoxGeometry(2.2, 3.0, 2.2), matDark, 10, 2.7, 12, 0, 0.2, 0, true);
      add(new THREE.BoxGeometry(1.8, 2.6, 1.8), matDark, -8, 2.5, 14, 0, -0.3, 0, true);
      add(new THREE.BoxGeometry(0.6, 17, 0.6), matMetal, 17, 9, 10, 0, 0, 0, true);
      add(new THREE.BoxGeometry(2.2, 0.5, 2.2), matRed, 17, 17.8, 10, 0, 0.4, 0, true);
      scene.add(grp);
      return { ...def, pos: { x: def.x, y: 5.5, z: def.z }, y: 5.5, hp, maxHp: hp, alive: true, group: grp, dish, fireCd: rand(4.6, 7.2), lastFireT: -99, hitT: -99, idx, pulse: 0 };
    },
    spawnSamsForWave(m, n) {
      if (!m || m.mode !== 'sead') return;
      const threat = (m.threat != null ? m.threat : (this.campaignMode ? campaignThreatOf(this.campaignState()) : 2)) || 2;
      const count = clamp(m.samCount || (2 + (threat >= 5 ? 1 : 0)), 1, SAM_SITES.length);
      const off = (Math.max(1, n || 1) - 1) % SAM_SITES.length;
      const hp = 2100 + 260 * clamp(threat, 1, 9);
      for (let i = 0; i < count; i++) {
        const def = SAM_SITES[(i + off) % SAM_SITES.length];
        const sm = this.makeSamSite(def, hp, i); if (!sm) continue;
        this.sams.push(sm); this.waveTotal++;
      }
      if (this.sams.length) { BP.toast && BP.toast(`SEAD：探测到 ${this.sams.length} 处敌方 SAM 阵地（地图红色菱形 / 射程环 460m）· 用 N 发射反辐射弹摧毁雷达`, 'danger', 3800); BP.radio && BP.radio('AEGIS-7 CIC', `反辐射任务：敌方 ${this.sams.length} 部 SAM 雷达正在开机搜索。保持低空接近，锁定后按 N 发射反辐射导弹。`, 3600); }
    },
    fireArm(v) {
      if (!v || !this.active) return false;
      if (v.airState !== 'air') { BP.toast && BP.toast('[N] 反辐射弹需在飞行状态下发射', 'warn', 1400); return false; }
      if ((v.armCd || 0) > 0) { BP.toast && BP.toast(`反辐射弹再装填 ${v.armCd.toFixed(1)}s`, 'warn', 1100); return false; }
      if ((v.armAmmo || 0) <= 0) { BP.toast && BP.toast('反辐射弹已耗尽 · 返航落地整备补给，或先清护航机', 'warn', 1800); return false; }
      let tgt = null, bd = 1e9;
      for (const sm of (this.sams || [])) { if (!sm.alive) continue; const d = Math.hypot(sm.x - v.pos.x, sm.z - v.pos.z); if (d < bd) { bd = d; tgt = sm; } }
      if (!tgt) { BP.toast && BP.toast('[N] 当前空域没有可攻击的 SAM 雷达', 'warn', 1500); return false; }
      if (bd > 700) { BP.toast && BP.toast(`[N] 最近 SAM 阵地「${tgt.name}」距离 ${Math.round(bd)}m，进入 700m 内再发射`, 'warn', 1700); return false; }
      const pP = G.player || {}; const yawP = pP.yaw != null ? pP.yaw : (v.yaw || 0) - Math.PI, pitchP = pP.pitch || 0;
      const cp = Math.cos(pitchP), dx = -Math.sin(yawP) * cp, dy = Math.max(-0.08, Math.sin(pitchP)), dz = -Math.cos(yawP) * cp;
      const o = { x: v.pos.x + dx * 5.2, y: v.pos.y + 0.2 + dy * 2, z: v.pos.z + dz * 5.2 };
      this.arms.push({ x: o.x, y: o.y, z: o.z, vx: dx * 55, vy: dy * 55 + 8, vz: dz * 55, tgt, life: 9.0, age: 0 });
      v.armAmmo--; v.armCd = 2.0;
      BP.toast && BP.toast(`[N] 反辐射导弹发射 → ${tgt.name} · ${Math.round(bd)}m · 剩余 ${v.armAmmo} 枚`, 'good', 2000);
      try { FX.flash(o, 60, 0.1, 0xffd27a); FX.sparkBurst(o, { x: dx, y: dy, z: dz }, 10, 0xffd9a0, 12, 0.07, 6, 0.5); AudioSys.enemyShot && AudioSys.enemyShot('ucav', 0, 5); } catch (e) { }
      if (G.player) G.player.shake = Math.min(1, (G.player.shake || 0) + 0.16);
      return true;
    },
    updateArms(dt) {
      if (!this.arms || !this.arms.length) return;
      for (let i = this.arms.length - 1; i >= 0; i--) {
        const a = this.arms[i]; a.age += dt; a.life -= dt;
        const t = a.tgt;
        if (!t || !t.alive || a.life <= 0) { this.arms.splice(i, 1); continue; }
        const px = a.x, py = a.y, pz = a.z;
        let dx = t.x - a.x, dy = 5.2 - a.y, dz = t.z - a.z; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
        const spd = 116, k = 1 - Math.exp(-4.6 * dt);
        a.vx += (dx * spd - a.vx) * k; a.vy += (dy * spd - a.vy) * k; a.vz += (dz * spd - a.vz) * k;
        a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
        try { FX.tracer({ x: px, y: py, z: pz }, { x: a.x, y: a.y, z: a.z }, 0xffd27a, 0.08); if (Math.random() < dt * 28) FX.sparkBurst({ x: a.x, y: a.y, z: a.z }, { x: 0, y: 0.3, z: 0 }, 2, 0xcfd8dc, 4, 0.06, 2, 0.35); } catch (e) { }
        if (Math.hypot(t.x - a.x, t.z - a.z) < 22 || a.y < 1.2) {
          this.arms.splice(i, 1);
          try { FX.explosion({ x: a.x, y: Math.max(2, a.y), z: a.z }, 22); FX.flash({ x: a.x, y: Math.max(2, a.y), z: a.z }, 160, 0.35, 0xffb45a); const sp = AudioSys.spatial ? AudioSys.spatial({ x: a.x, y: a.y, z: a.z }) : { pan: 0, dist: 60 }; AudioSys.explosion && AudioSys.explosion(sp.pan, sp.dist); } catch (e) { }
          this.destroySam(t);
        }
      }
    },
    destroySam(sm) {
      if (!sm || !sm.alive) return;
      sm.alive = false; sm.hp = 0; sm.hitT = G.runTime;
      try { FX.explosion({ x: sm.x, y: 6, z: sm.z }, 28); FX.flash({ x: sm.x, y: 8, z: sm.z }, 220, 0.55, 0xff8a3c); const sp = AudioSys.spatial ? AudioSys.spatial({ x: sm.x, y: 6, z: sm.z }) : { pan: 0, dist: 80 }; AudioSys.explosion && AudioSys.explosion(sp.pan, sp.dist); AudioSys.objective && AudioSys.objective(); } catch (e) { }
      if (sm.group) { sm.group.traverse(o => { if (o.isMesh && o.userData.destructible) o.visible = false; }); sm.group.rotation.z = 0.14; sm.group.position.y = -0.8; }
      this.samsKilled = (this.samsKilled || 0) + 1;
      this.waveKilled = Math.min(this.waveTotal, this.waveKilled + 1);
      this.score += 900;
      BP.toast && BP.toast(`SAM 阵地「${sm.name}」被摧毁 · 防空伞出现缺口 · +900 分`, 'good', 2600);
      BP.radio && BP.radio('AEGIS-7 CIC', `反辐射导弹命中：${sm.name} 雷达关机，该扇区地空导弹威胁解除。`, 2800);
      try { BP.uiKillFeed && BP.uiKillFeed('SAM 阵地 · ' + sm.name, 'AGM 反辐射导弹', false, 'weapon'); } catch (e) { }
    },
    updateSams(dt, jet) {
      if (!this.sams || !this.sams.length) return;
      const nowT = G.runTime || 0;
      for (const sm of this.sams) {
        if (!sm.alive) continue;
        if (sm.dish) sm.dish.rotation.y += dt * (jet && jet.airState === 'air' ? 2.2 : 0.8);
        if (!jet || jet.airState !== 'air' || !G.player || G.player.dead) continue;
        if (jet.pos.y < 22) { sm.fireCd = Math.max(sm.fireCd, 1.2); continue; }
        const dx = jet.pos.x - sm.x, dz = jet.pos.z - sm.z; const dist = Math.hypot(dx, dz);
        if (dist > 470) { sm.fireCd = Math.min(sm.fireCd, 2.4); continue; }
        if (this.ewT > 0) { sm.fireCd += dt * 1.7; continue; }
        sm.fireCd -= dt;
        if (sm.fireCd <= 0) {
          sm.fireCd = 6.6 + rand(0, 2.6); sm.lastFireT = nowT;
          const m = { x: sm.x + dx / (dist || 1) * 16, y: 7.5, z: sm.z + dz / (dist || 1) * 16 };
          let mx = jet.pos.x - m.x, my = jet.pos.y - m.y, mz = jet.pos.z - m.z; const ml = Math.hypot(mx, my, mz) || 1; const mspd = 72;
          BP.Director.fireRocket(m, { x: mx / ml * mspd, y: my / ml * mspd + 6, z: mz / ml * mspd }, { kind: 'sam', owner: 'enemy', dmg: 760 * (0.9 + 0.06 * (this.wave || 1)), radius: 5.0, pen: 0.6, gravity: 0.04, speed: mspd, homing: true, target: jet, turnRate: 0.66, life: 12, fuse: 12, vehicleMul: 1, weapon: { name: sm.name + ' 地空导弹', pen: 0.6, antiAir: true } });
          try { FX.flash(m, 110, 0.16, 0xffa25c); FX.sparkBurst(m, { x: 0, y: 1, z: 0 }, 14, 0xffc27a, 10, 0.1, 5, 0.6); const sp = AudioSys.spatial ? AudioSys.spatial({ x: sm.x, y: 6, z: sm.z }) : { pan: 0, dist: 80 }; AudioSys.enemyShot && AudioSys.enemyShot('jet', sp.pan, sp.dist); } catch (e) { }
          if (nowT - (this._samWarnT || -99) > 4.0) { this._samWarnT = nowT; BP.toast && BP.toast(`⚠ ${sm.name} 雷达锁定 · 发射地空导弹！按 C 放干扰弹并用 Space 急转/俯冲甩开，或用 N 发射 ARM 拔掉它`, 'danger', 3200); BP.radio && BP.radio('RWR', `SAM 雷达照射：方位 ${Math.round((Math.atan2(sm.x - jet.pos.x, sm.z - jet.pos.z) * 180 / Math.PI + 360) % 360)}° · 地空导弹升空！`, 2600); }
        }
      }
    },
    ensureSave() {
      if (!G.save) return null;
      if (!G.save.airwing) G.save.airwing = BP.defaultAirwing ? BP.defaultAirwing() : { xp: 0, parts: 35, kills: 0, sorties: 0, wins: 0, bestWave: 0, score: 0, selected: 'j20', researched: {}, hull: {}, wingmen: 0, ewUses: 0, f47PreviewSeen: false };
      const aw = G.save.airwing;
      aw.researched = aw.researched || {}; aw.hull = aw.hull || {}; aw.xp = aw.xp || 0; aw.parts = aw.parts == null ? 35 : aw.parts;
      for (const id of Object.keys(BP.AIRCRAFT)) if (aw.hull[id] == null) aw.hull[id] = 100;
      if (!aw.selected || !BP.AIRCRAFT[aw.selected]) aw.selected = 'j20';
      aw.campaign = normalizeCampaign(aw.campaign);
      return aw;
    },
    campaignState() { const aw = this.ensureSave(); return aw ? aw.campaign : defaultCampaignState(); },
    campaignThreat() { return campaignThreatOf(this.campaignState()); },
    campaignPreview() { const cp = normalizeCampaign(this.campaignState()); const plan = buildCampaignPlan(cp); return { cp, plan, threat: campaignThreatOf(cp), len: plan.length, envs: plan.map(p => p.env) }; },
    campaignWingLevelBonus() { const cp = this.campaignState(); return 1 + Math.max(0, (cp.wingLevel || 1) - 1) * 0.06; },
    startCampaign(aircraftId) { return this.start(aircraftId, { campaign: true }); },
    isResearched(itemId) { const aw = this.ensureSave(); return !!(aw && aw.researched && aw.researched[itemId]); },
    isAircraftUnlocked(id) {
      if (id === 'j20') return true;
      const aw = this.ensureSave(); if (!aw) return false;
      const item = RESEARCH.find(r => r.kind === 'aircraft' && r.aircraft === id);
      if (!item) return false;
      return !!(aw.researched[item.id] || aw.researched[id]);
    },
    hasFlightStabilityUpgrade() { return this.isResearched('j20_fcs'); },
    hasSatEW() { return this.isResearched('sat_ew'); },
    hasWingmanLink() { return this.isResearched('wingman'); },
    hullOf(id) { const aw = this.ensureSave(); return aw ? clamp(aw.hull[id] == null ? 100 : aw.hull[id], 0, 100) : 100; },
    // v0.22 — aggregated non-airframe R&D modifiers. Read by flight, weapons,
    // enemy AI, orbital EW, maintenance and the hangar UI.
    techMods() {
      const aw = this.ensureSave(); const R = id => !!(aw && aw.researched && aw.researched[id]);
      return {
        hpMul: R('armor_plate') ? 1.12 : 1,
        reloadMul: R('bvr_autoload') ? 0.85 : 1,
        heavyReloadMul: R('pl17_rack') ? 0.82 : 1,
        heavyAmmoBonus: R('pl17_rack') ? 2 : 0,
        lockMul: R('aesa_gan') ? 0.88 : 1,
        markerMul: R('aesa_gan') ? 1.10 : 1,
        gunSpreadMul: R('j20_fcs') ? 0.80 : 1,
        gunRecoilMul: R('j20_fcs') ? 0.72 : 1,
        turnMul: R('pilot_g') ? 1.04 : 1,
        enemyRangeMul: R('stealth_paint') ? 0.90 : 1,
        enemyTurnMul: R('stealth_paint') ? 0.94 : 1,
        wearMul: (R('armor_plate') ? 0.80 : 1) * (R('repair_bot') ? 0.85 : 1),
        repairMul: (R('stealth_maint') ? 0.75 : 1) * (R('repair_bot') ? 0.75 : 1),
        ewDur: R('sat_ew2') ? 16 : 12,
        ewCd: R('sat_ew2') ? 28 : 38,
        wingHpMul: R('wing_swarm') ? 1.15 : 1,
        wingmanModel: R('fh97a') ? 'fh97a' : 'gj11'
      };
    },
    wingmanCount(id) {
      const A = BP.AIRCRAFT[id] || BP.AIRCRAFT.j20;
      const base = (A.builtinWingmen || 0) + (this.hasWingmanLink() ? 2 : 0) + (this.isResearched('wing_swarm') ? 1 : 0);
      return Math.min(5, base);
    },
    // v0.23 — SYSTEM-OF-SYSTEMS SUPPORT: friendly AWACS datalink, 2-ship friendly fighter escort, swarm salvo.
    awacsOnline() { return !!(this.awacs && this.awacs.alive); },
    aliveWingmen() { return (this.wingmen || []).filter(w => w.alive).length; },
    aliveAirAllies() { return (this.airAllies || []).filter(a => a.alive).length; },
    wingLinkLockMul() { return 1 - 0.03 * Math.min(4, this.aliveWingmen()); },
    wingLinkSensorMul() { return 1 + 0.03 * Math.min(4, this.aliveWingmen()); },
    isAwacs7() { return !!(this.awacs && this.awacs.alive && this.awacs.gen7); },
    awacsSensorMul() { return this.isAwacs7() ? 1.45 : (this.awacsOnline() ? 1.22 : 1); },
    awacsMarkerMul() { return this.isAwacs7() ? 1.45 : (this.awacsOnline() ? 1.25 : 1); },
    awacsBvrRangeMul() { return this.isAwacs7() ? 1.15 : 1; },
    awacsLockWarnRadius() { return this.isAwacs7() ? 190 : 132; },
    awacsLockMul(tgt) { if (!this.awacsOnline()) return 1; const q = this.isAwacs7(); if (tgt && tgt === this.awacsMark) return q ? 0.66 : 0.78; return q ? 0.82 : 0.90; },
    // ---- R&D & hangar maintenance ----
    research(itemId) {
      const aw = this.ensureSave(); const item = RESEARCH.find(r => r.id === itemId);
      if (!aw || !item) return { ok: false, reason: '未知研发项目' };
      if (aw.researched[itemId]) return { ok: false, reason: '已完成研发' };
      if (Array.isArray(item.req) && item.req.length) {
        const missing = item.req.filter(r => !aw.researched[r]).map(r => { const it = RESEARCH.find(x => x.id === r); return it ? it.name : r; });
        if (missing.length) return { ok: false, reason: `需要先完成前置研发：${missing.join(' / ')}` };
      }
      if (aw.xp < item.xp) return { ok: false, reason: `空战经验不足：需要 ${item.xp}，当前 ${aw.xp}` };
      if (aw.parts < item.parts) return { ok: false, reason: `航空零件不足：需要 ${item.parts}，当前 ${aw.parts}` };
      aw.xp -= item.xp; aw.parts -= item.parts; aw.researched[itemId] = true;
      if (item.kind === 'aircraft' && item.aircraft) { aw.hull[item.aircraft] = 100; aw.selected = item.aircraft; if (item.aircraft === 'f47') aw.f47PreviewSeen = true; }
      if (itemId === 'wingman') aw.wingmen = 2;
      BP.saveNow && BP.saveNow();
      return { ok: true, item };
    },
    selectAircraft(id) {
      const aw = this.ensureSave(); if (!aw || !this.isAircraftUnlocked(id)) return false;
      aw.selected = id; BP.saveNow && BP.saveNow(); return true;
    },
    repairCost(id) { return Math.max(4, Math.ceil((100 - this.hullOf(id)) * 0.5 * this.techMods().repairMul)); },
    repair(id) {
      const aw = this.ensureSave(); if (!aw) return { ok: false, reason: '无存档' };
      const hull = this.hullOf(id); if (hull >= 100) return { ok: false, reason: '机库整备度已满，无需维修' };
      const cost = this.repairCost(id);
      if (aw.parts < cost) return { ok: false, reason: `航空零件不足：维修需要 ${cost}，当前 ${aw.parts}` };
      aw.parts -= cost; aw.hull[id] = 100; BP.saveNow && BP.saveNow();
      return { ok: true, cost };
    },
    ensureSky() {
      try {
        if (!this.skyGroup) {
          const scene = G.world && G.world.scene; if (!scene) return;
          const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
          for (let i = 0; i < 5; i++) { const gx = 20 + i * 21 + rand(-6, 6), gy = 30 + rand(-9, 9), gr = 22 + rand(-4, 4); const gd = x.createRadialGradient(gx, gy, 2, gx, gy, gr); gd.addColorStop(0, 'rgba(255,255,255,.9)'); gd.addColorStop(.5, 'rgba(255,255,255,.4)'); gd.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gd; x.beginPath(); x.arc(gx, gy, gr, 0, 6.3); x.fill(); }
          const tex = new THREE.CanvasTexture(c); const grp = new THREE.Group(); grp.name = 'awClouds';
          for (let i = 0; i < 46; i++) {
            const op0 = 0.14 + rand(0, 0.14);
            const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: op0, depthWrite: false, color: 0xdbe8ee });
            const sp = new THREE.Sprite(mat); const s = 70 + rand(0, 95); sp.scale.set(s, s * 0.42, 1);
            sp.position.set(rand(-1150, 1150), 140 + rand(0, 560), rand(-1150, 1150)); sp.userData.vx = rand(1.8, 4.4); sp.userData.op0 = op0; grp.add(sp);
          }
          grp.visible = false; scene.add(grp); this.skyGroup = grp;
        }
        this.skyGroup.visible = true;
      } catch (e) { }
    },
    // ---- v0.20 environment (time of day / weather) & wingman ROE / target cycling ----
    applyEnvironment(n) {
      const e = ENV_DEFS[n] || ENV_DEFS[1]; this.envWave = n; this.env = e;
      try { BP.applyMissionTheme(e.theme); } catch (er) { }
      if (this.skyGroup) for (const sp of this.skyGroup.children) {
        if (sp.userData.op0 == null) sp.userData.op0 = sp.material.opacity;
        sp.material.color.setHex(e.cloudC); sp.material.opacity = clamp(e.cloudOp * (0.55 + sp.userData.op0 * 2.2), 0.04, 0.62);
      }
    },
    restoreEnvironment() {
      try { BP.applyMissionTheme('night'); } catch (er) { }
      if (this.skyGroup) for (const sp of this.skyGroup.children) { sp.material.color.setHex(0xdbe8ee); sp.material.opacity = sp.userData.op0 == null ? 0.2 : sp.userData.op0; }
    },
    currentEnv() { return ENV_DEFS[this.envWave] || ENV_DEFS[1]; },
    weatherBvrMul() { return (this.currentEnv().bvrMul || 1); },
    turbulence() { const t = this.currentEnv().theme; return t === 'storm' ? 1 : t === 'daybreak' || t === 'dawn' ? 0.25 : 0; },
    cycleRoe() {
      this.roe = ((this.roe || 0) + 1) % ROE_DEFS.length; const r = ROE_DEFS[this.roe];
      for (const w of this.wingmen) { if (w.alive) w.cd = Math.max(w.cd || 0, 0.45); }
      BP.toast && BP.toast(`僚机 ROE → ${r.name}：${r.desc}`, 'info', 3000);
      BP.radio && BP.radio('AEGIS-7 CIC', `僚机编队收到指令：${r.name}。`, 2200);
      try { AudioSys.ui && AudioSys.ui(); } catch (er) { }
      return r;
    },
    setRoe(key) {
      const i = ROE_DEFS.findIndex(r => r.key === key); if (i >= 0) this.roe = i;
      return ROE_DEFS[this.roe];
    },
    cycleTarget(v, dir) {
      if (!v) return null;
      const list = (this.contacts || []).filter(e => e.alive && e._aw).sort((a, b) => Math.hypot(a.pos.x - v.pos.x, a.pos.y - v.pos.y, a.pos.z - v.pos.z) - Math.hypot(b.pos.x - v.pos.x, b.pos.y - v.pos.y, b.pos.z - v.pos.z));
      if (!list.length) { v.awManualTarget = null; BP.toast && BP.toast('当前空域没有可锁定的敌机', 'info', 1200); return null; }
      let idx = list.indexOf(v.awManualTarget);
      idx = idx < 0 ? (dir > 0 ? 0 : list.length - 1) : (idx + dir + list.length) % list.length;
      const e = list[idx]; v.awManualTarget = e;
      const d = Math.round(Math.hypot(e.pos.x - v.pos.x, e.pos.y - v.pos.y, e.pos.z - v.pos.z));
      const role = e._aw.boss ? ' · ACE' : e._aw.isAwacs ? ' · AWACS' : e._aw.isStrike ? ' · STRIKE' : e._aw.isHunter ? ' · HUNTER' : e._aw.ace ? ' · ACE' : '';
      BP.toast && BP.toast(`◎ 目标切换 → ${e.displayName} · ${d}m${role}`, 'info', 1500);
      try { AudioSys.ui && AudioSys.ui(); } catch (er) { }
      return e;
    },
    // ---- sortie lifecycle ----
    start(aircraftId, opts) {
      opts = opts || {};
      if (!G.ready) return { ok: false, reason: '游戏尚未初始化' };
      if (this.active) { return { ok: false, reason: '空战出击已在进行中' }; }
      const aw = this.ensureSave(); if (!aw) return { ok: false, reason: '存档尚未初始化' };
      if (!this.isAircraftUnlocked(aircraftId)) return { ok: false, reason: '该机型尚未研发解锁' };
      const A = BP.AIRCRAFT[aircraftId];
      if (this.hullOf(aircraftId) < 15) return { ok: false, reason: '机体已濒临报废，请先在机库维修（需要航空零件）' };
      try { if (BP.VehicleSys && BP.VehicleSys.current) BP.VehicleSys.forceExit(G.player, true); } catch (e) { }
      try { BP.Director.reset(); } catch (e) { }
      try { BP.hideOverlay && BP.hideOverlay(); } catch (e) { }
      this.resetRuntime();
      this.campaignMode = !!opts.campaign;
      if (this.campaignMode) { this.campaignPlan = buildCampaignPlan(this.campaignState()); this.maxWaves = this.campaignPlan.length; this.mission = this.campaignPlan[0].m; }
      else { this.maxWaves = ARENA.maxWaves; this.mission = MISSION_DEFS[1]; }
      this.active = true; this.ending = false; this.aircraftId = aircraftId; this.waveState = 'ready'; this.waveT = 0; this.wave = 0;
      G.airWarActive = true; G.airWar = true; G.timeScale = 1; G.pausedFrom = null; G.runTime = 0;
      G.playerIsLeader = false;
      G.result = null; G.mission = null; G.missionDef = this.campaignMode ? { id: 'airwar', num: 'AW', name: '制空权 6.0 · 持久制空战役', en: 'AIR SUPREMACY 6.0 · ENDURING AIR CAMPAIGN', openWorld: false } : { id: 'airwar', num: 'AW', name: '制空权 6.0 · 八维空战', en: 'AIR SUPREMACY 6.0', openWorld: false };
      G.deployMission = 'airwar'; G.deployInsertion = 0;
      const V = BP.VehicleSys;
      const jet = V.addVehicle('jet', { x: BP.RUNWAY.x, z: BP.RUNWAY.zStart - 0.6, yaw: BP.RUNWAY.yaw, aircraft: aircraftId });
      const hull = this.hullOf(aircraftId);
      const tech0 = this.techMods();
      jet._awHpMul = 14;
      jet.maxHp = Math.round(A.hp * jet._awHpMul * (0.72 + 0.28 * hull / 100) * tech0.hpMul); jet.hp = jet.maxHp; jet._awInitHp = jet.maxHp;
      if (tech0.heavyAmmoBonus && A.heavy) jet.heavyAmmo = A.heavy.count + tech0.heavyAmmoBonus;
      jet.wingmanCd = 0; jet.abFuel = 1;
      let p = G.player;
      if (!p) { try { p = G.player = new BP.Player(); } catch (e) { console.warn('make player failed', e); } }
      if (!p) return { ok: false, reason: '玩家初始化失败' };
      if (!p.weapon) {
        try {
          p.spawn({ primary: 'ar', primary2: 'smg', sidearmAtts: {}, atts: {}, operator: 'assault', playerSlot: 0, isLeader: false, playerRoleId: 'pilot', playerRoleLabel: '飞行员', extraStims: 0, supports: [] },
            { x: BP.RUNWAY.x, z: BP.RUNWAY.zStart - 0.6, yaw: BP.RUNWAY.yaw }, 'assault');
        } catch (e) { console.warn('pilot spawn failed', e); }
      }
      p.dead = false; p.hp = Math.max(p.hp || 100, 85); p.onGround = true; p.inVehicle = false;
      p.pos.set(jet.pos.x, jet.pos.y, jet.pos.z);
      try { V.enter(p, jet); } catch (e) { console.warn('enter jet failed', e); }
      const wc = this.wingmanCount(aircraftId);
      for (let i = 0; i < wc; i++) this.spawnWingman(i, wc, jet);
      this.spawnSupportAWACS(jet);
      this.spawnFighterFlight(jet);
      try { if (BP.Director) { BP.Director.stage = { title: '制空权 6.0 · 跑道滑跑起飞', type: 'airwar', detail: '' }; BP.Director.stageActive = false; BP.Director.prompt = ''; BP.Director.detail = ''; BP.Director.progress = 0; } } catch (e) { }
      G.stats = G.stats || {};
      G.stats.airKills = G.stats.airKills || 0; G.stats._cicIntro = true;
      try { if (BP.startPlaying) BP.startPlaying(); } catch (e) { console.warn('startPlaying', e); }
      try { G.mode = 'playing'; G.timeScale = 1; BP.hideOverlay && BP.hideOverlay(); BP.setHudVisible && BP.setHudVisible(true); if (BP.showLockPrompt) BP.showLockPrompt(false); } catch (e) { }
      try { if (BP.requestLock) BP.requestLock(); } catch (e) { }
      this.ensureSky(); this.applyEnvironment(this.campaignMode ? this.campaignPlan[0].env : 1); AirHud.show();
      if (this.campaignMode) {
        const cp = this.campaignState();
        BP.toast && BP.toast(`${A.name} 跑道就绪 · 持久战役 第 ${cp.day} 作战日 / 第 ${cp.sortie + 1} 架次 · ${this.maxWaves} 阶段 · 按 W 起飞`, 'good', 5600);
        BP.radio && BP.radio('AEGIS-7 TOWER', `塔台：${A.short} 获准使用 AEGIS 跑道。持久战役第 ${cp.day} 作战日、周期 ${cp.cycle}、威胁等级 ${campaignThreatOf(cp)}，本架次自动生成 ${this.maxWaves} 阶段任务——起飞后查看简报，祝好运。`, 4800);
      } else {
        BP.toast && BP.toast(`${A.name} 跑道就绪 · 按 W 加油门滑跑，达到 ${Math.round(A.takeoff * 3.6)}km/h 后抬起机头起飞 · 空中按住右键锁定目标`, 'good', 5600);
        BP.radio && BP.radio('AEGIS-7 TOWER', `塔台：${A.short} 获准使用 AEGIS 跑道。本次任务为 6 阶段递进空战——起飞后查看任务简报，祝好运。`, 4800);
      }
      return { ok: true, aircraftId };
    },
    spawnWingman(i, total, jet) {
      // v0.22 — eastern wingmen upgrade from GJ-11 to FH-97A after research;
      // western wingmen stay MQ-28. Wingman stats now come from the UCAV table.
      const isWest = !!(jet && jet.aircraft && jet.aircraft.faction === 'west');
      const tm = this.techMods();
      const pA0 = jet && jet.aircraft || null;
      const quantumWing = !!(pA0 && (pA0.gen || 0) >= 7);
      const modelId = quantumWing ? (isWest ? 'mq28q' : 'fh97q') : (isWest ? 'mq28' : (tm.wingmanModel || 'gj11'));
      const WAC = BP.AIRCRAFT[modelId] || BP.AIRCRAFT.gj11 || {};
      let m; try { m = BP.AircraftModels.make(modelId); } catch (e) { return; }
      const scene = G.world && G.world.scene; if (!scene) return;
      const sl = [[-16, -12], [16, -12], [-28, -24], [28, -24], [0, -34]][i % 5];
      m.root.position.set(jet.pos.x + sl[0], jet.pos.y + 5, jet.pos.z + sl[1]);
      scene.add(m.root);
      let wDmg = 1, wCd = 1;
      try {
        const pAD = (BP.AirDims && jet && jet.aircraft) ? BP.AirDims.modsOf(jet.aircraft) : null;
        if (pAD) { wDmg *= pAD.wingDmg; wCd *= pAD.wingCd; }
        wDmg *= this.campaignWingLevelBonus();
        wDmg *= ((WAC.bvr && WAC.bvr.dmg) || 95) / 95;
        wCd *= ((WAC.bvr && WAC.bvr.cd) || 6) / 6;
      } catch (e) { }
      const baseHp = 260 * ((WAC.hp || 220) / 220) * (tm.wingHpMul || 1);
      const ammoMax = quantumWing ? 9 : 6;
      const w = { id: 'wm' + i, root: m.root, pos: m.root.position, yaw: jet.yaw, alive: true, hp: Math.round(baseHp), maxHp: Math.round(baseHp), cd: 1.4 + i * 0.9, side: i % 2 ? 1 : -1, slot: i, tgt: null, resupplyT: 0, isWingman: true, _vx: 0, _vy: 0, _vz: 0, ammo: ammoMax, ammoMax, flares: WAC.flares || 4, flareCd: 0, evadeT: 0, evadeDir: 1, state: 'escort', modelId, short: WAC.short || modelId.toUpperCase(), _lastShot: -99, _lastHit: -99, _dmgMul: wDmg, _cdMul: wCd, quantum: quantumWing, mslSpd: (WAC.bvr && WAC.bvr.speed) || 98, mslTurn: 2.8 + (((WAC.bvr && WAC.bvr.turn) || 2.2) * 0.2) };
      this.wingmen.push(w);
    },
    clearWingmen() {
      for (const w of this.wingmen) { if (w.root && w.root.parent) w.root.parent.remove(w.root); }
      this.wingmen = [];
    },
    clearVip() { if (this.vip && this.vip !== this.awacs) { if (this.vip.root && this.vip.root.parent) this.vip.root.parent.remove(this.vip.root); } this.vip = null; },
    clearAwacs() {
      if (this.vip && this.vip !== this.awacs && this.vip.root && this.vip.root.parent) this.vip.root.parent.remove(this.vip.root);
      if (this.awacs && this.awacs.root && this.awacs.root.parent) this.awacs.root.parent.remove(this.awacs.root);
      this.awacs = null; this.vip = null;
    },
    clearEnemies() {
      for (const e of (G.enemies || [])) { try { e.dispose && e.dispose(); } catch (er) { } if (e.group && e.group.parent) e.group.parent.remove(e.group); if (e.shadow && e.shadow.parent) e.shadow.parent.remove(e.shadow); }
      if (G.enemies) G.enemies.length = 0;
      for (const r of (G.rockets || [])) if (r.mesh && r.mesh.parent) r.mesh.parent.remove(r.mesh);
      if (G.rockets) G.rockets.length = 0;
      for (const g of (G.projectiles || [])) if (g.mesh && g.mesh.parent) g.mesh.parent.remove(g.mesh);
      if (G.projectiles) G.projectiles.length = 0;
      this.contacts = [];
      // v0.23 — a new wave invalidates the previous AWACS fire-control track immediately
      this.awacsMark = null; this.awacsMarkT = 0;
    },
    spawnSupportAWACS(jet, fresh) {
      if (this.awacs && this.awacs.alive && !fresh) return this.awacs;
      this.clearAwacs();
      try {
        const isWest = !!(jet && jet.aircraft && jet.aircraft.faction === 'west');
        const is7 = !!(jet && jet.aircraft && (jet.aircraft.gen || 0) >= 7);
        const modelId = is7 ? (isWest ? 'e7x' : 'kj3000') : (isWest ? 'e7' : 'kj500');
        const m = BP.AircraftModels.make(modelId); if (!m) return null;
        m.root.position.set(140, 195, -320); m.root.rotation.order = 'YXZ';
        if (G.world && G.world.scene) G.world.scene.add(m.root);
        const short = is7 ? (isWest ? 'E-7X' : 'KJ-3000') : (isWest ? 'E-7A' : '空警-500');
        const hpMax = is7 ? 7800 : 5200;
        const aw = { isAwVip: true, alive: true, gen7: is7, hp: hpMax, maxHp: hpMax, pos: m.root.position, root: m.root, yaw: 0, ang: 0.4, hitT: -99, name: is7 ? (isWest ? 'E-7X「天穹」七代预警机' : '空警-3000「天穹」七代预警机') : `${short} 预警机`, short, modelId, support: true };
        this.awacs = aw;
        return aw;
      } catch (e) { return null; }
    },
    spawnVip() {
      if (this.awacs && this.awacs.alive) { this.vip = this.awacs; this.vipLost = false; return; }
      const aw = this.spawnSupportAWACS(G.player && G.player.vehicleRef, true);
      if (aw) { this.vip = aw; this.vipLost = false; }
    },
    updateVip(dt) {
      const vp = this.vip || this.awacs; if (!vp || !vp.alive) return;
      vp.ang += dt * 0.095; const cx = 140, cz = -320, rx = 160, rz = 120;
      const nx = cx + Math.cos(vp.ang) * rx, nz = cz + Math.sin(vp.ang) * rz;
      const dx = -Math.sin(vp.ang) * rx, dz = Math.cos(vp.ang) * rz;
      vp.yaw = angleLerp(vp.yaw || 0, Math.atan2(dx, dz), 1 - Math.exp(-2.2 * dt));
      vp.pos.set(nx, 195 + Math.sin(G.runTime * 0.3) * 4, nz);
      if (vp.root) { vp.root.position.copy(vp.pos); vp.root.rotation.set(0, vp.yaw, -0.2); }
    },
    updateSupportAWACS(dt) {
      this.awacsMarkT = Math.max(0, (this.awacsMarkT || 0) - dt);
      if (!this.awacsOnline()) { this.awacsMark = null; return; }
      const cur = this.awacsMark;
      if (!cur || !cur.alive || this.awacsMarkT <= 0) {
        let best = null, bs = 1e9; const p = G.player; const v = p && p.vehicleRef;
        const px = v ? v.pos.x : 0, pz = v ? v.pos.z : 0;
        for (const e of this.contacts) {
          if (!e.alive || !e._aw) continue;
          const ae = e._aw; let sc = Math.hypot(e.pos.x - px, e.pos.z - pz);
          if (ae.isAwacs) sc *= 0.45;
          if (ae.isStrike && !ae.strikeDone) sc *= 0.40;
          if (ae.isHunter && this.vip && this.vip.alive) sc *= 0.50;
          if (ae.boss) sc *= 0.62;
          if (ae.role === 'drone') sc *= 1.15;
          if (sc < bs) { bs = sc; best = e; }
        }
        const changed = best !== cur; this.awacsMark = best; this.awacsMarkT = this.isAwacs7() ? 15 : 11;
        if (best && changed && this.waveState === 'active' && G.runTime - (this._awacsMsgT || -99) > 6.5) {
          this._awacsMsgT = G.runTime;
          BP.toast && BP.toast(`${this.awacs.short} ${this.isAwacs7() ? '量子数据链' : '数据链'}引导：高价值目标 ${best.displayName} · ${this.isAwacs7() ? '锁定 -34% · BVR 射程 +15% · 持续 15s' : '火控级航迹已下发（锁定 -22%）'}`, 'info', 2500);
          try { AudioSys.ui && AudioSys.ui(); } catch (er) { }
        }
      }
    },
    spawnFighterFlight(jet) {
      const isWest = !!(jet && jet.aircraft && jet.aircraft.faction === 'west');
      const ids = isWest ? ['f22', 'f35'] : ['j20', 'j35'];
      const names = isWest ? ['F-22A', 'F-35A'] : ['歼-20', '歼-35'];
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i]; if (!BP.AIRCRAFT[id]) continue;
        let m; try { m = BP.AircraftModels.make(id); } catch (e) { continue; }
        const scene = G.world && G.world.scene; if (!scene) continue;
        const side = i ? 1 : -1;
        const fx = Math.sin(jet.yaw), fz = Math.cos(jet.yaw), rx = Math.cos(jet.yaw), rz = -Math.sin(jet.yaw);
        m.root.position.set(jet.pos.x + fx * (-24) + rx * side * 34, jet.pos.y + 4.2, jet.pos.z + fz * (-24) + rz * side * 34);
        scene.add(m.root);
        const a = { isAirAlly: true, id: 'ally' + i, root: m.root, pos: m.root.position, yaw: jet.yaw, alive: true, hp: 2600, maxHp: 2600, cd: 2.4 + i * 1.7, side, slot: i, tgt: null, ammo: 10, ammoMax: 10, flares: 6, flareCd: 0, evadeT: 0, evadeDir: side, _vx: 0, _vy: 0, _vz: 0, modelId: id, short: names[i], name: `友军 ${names[i]} 护航机`, hitT: -99, _lastShot: -99, state: 'escort' };
        this.airAllies.push(a);
      }
    },
    clearAirAllies() { for (const a of (this.airAllies || [])) { if (a.root && a.root.parent) a.root.parent.remove(a.root); } this.airAllies = []; },
    damageAirAlly(a, dmg) {
      if (!a || !a.alive) return;
      a.hp -= dmg; a.hitT = G.runTime;
      if (a.hp <= 0) {
        a.hp = 0; a.alive = false; if (a.root) a.root.visible = false;
        try { FX.explosion({ x: a.pos.x, y: a.pos.y, z: a.pos.z }, 18); } catch (e) { }
        BP.toast && BP.toast(`${a.name} 被击落！友军护航编队减员`, 'danger', 3000);
        BP.radio && BP.radio('AEGIS-7 CIC', `${a.name} 信号消失，剩余友机继续掩护。`, 2600);
      } else if (G.runTime - (a.lastWarnT || -99) > 4) {
        a.lastWarnT = G.runTime;
        BP.toast && BP.toast(`⚠ ${a.name} 遭导弹锁定 · 机体 ${Math.round(a.hp / a.maxHp * 100)}%`, 'warn', 1800);
      }
    },
    updateFighterFlight(dt, jet) {
      if (!this.airAllies || !this.airAllies.length) return;
      const roe = ROE_DEFS[this.roe || 0].key;
      const px = jet ? jet.pos.x : 0, py = jet ? jet.pos.y : 80, pz = jet ? jet.pos.z : 0;
      const fx = Math.sin(jet ? jet.yaw : 0), fz = Math.cos(jet ? jet.yaw : 0), rx = Math.cos(jet ? jet.yaw : 0), rz = -Math.sin(jet ? jet.yaw : 0);
      const onGround = !!(jet && (jet.airState === 'ground' || jet.airState === 'rollout' || jet.airState === 'landing'));
      const focusTgt = (jet && ((jet.awLockTarget && jet.awLockTarget.alive && jet.awLockTarget) || (jet.awManualTarget && jet.awManualTarget.alive && jet.awManualTarget))) || null;
      const parkedAl = !!(jet && jet.airState === 'ground');
      for (const a of this.airAllies) {
        if (!a.alive) { if (a.root && a.root.visible) a.root.visible = false; continue; }
        a.cd -= dt; a.flareCd = Math.max(0, a.flareCd - dt); a.evadeT = Math.max(0, a.evadeT - dt);
        // v0.23 — escorts also hold in the hangar while the lead jet is parked on the apron.
        if (parkedAl) { if (a.root && a.root.visible) a.root.visible = false; if (a.ammo < (a.ammoMax || 10) && a.cd <= 0) { a.ammo = a.ammoMax || 10; a.cd = 2.4; } continue; }
        if (a.root) a.root.visible = true;
        if (a.flareCd <= 0) {
          let inb = null;
          for (const r of (G.rockets || [])) if (r.owner === 'enemy' && r.homing && r.target === a && r.life > 0) { const dd = Math.hypot(r.pos.x - a.pos.x, r.pos.y - a.pos.y, r.pos.z - a.pos.z); if (dd < 150 && (!inb || dd < inb.d)) inb = { d: dd, r }; }
          if (inb) {
            a.flareCd = 5.2; a.flares = Math.max(0, (a.flares || 0) - 1); a.evadeT = 1.2; a.evadeDir = Math.random() < 0.5 ? -1 : 1;
            let broken = 0;
            for (const r of (G.rockets || [])) if (r.owner === 'enemy' && r.homing && r.target === a && Math.hypot(r.pos.x - a.pos.x, r.pos.y - a.pos.y, r.pos.z - a.pos.z) < 130) { r.homing = false; r.lostLock = true; broken++; }
            try { FX.flash({ x: a.pos.x, y: a.pos.y, z: a.pos.z }, 80, 0.18, 0xffd27a); } catch (e) { }
            if (broken && G.runTime - (this._allyToastT || -99) > 5) { this._allyToastT = G.runTime; BP.toast && BP.toast(`${a.name} 释放干扰弹摆脱来袭导弹`, 'good', 1900); }
          }
        }
        let target = null;
        if (!onGround && this.contacts.length) {
          let best = null, bs = 1e9;
          for (const e of this.contacts) {
            if (!e.alive || !e._aw) continue;
            const d = Math.hypot(e.pos.x - a.pos.x, e.pos.y - a.pos.y, e.pos.z - a.pos.z);
            if (d > 460 || d < 20) continue;
            const ae = e._aw;
            if (roe === 'focus' && e !== focusTgt) continue;
            let sc = d;
            if (e === focusTgt) sc *= 0.35;
            if (e === this.awacsMark) sc *= 0.62;
            if (e === a.tgt) sc *= 0.88;
            if (ae.isStrike && !ae.strikeDone) sc *= 0.50;
            if (ae.isHunter && this.vip && this.vip.alive) sc *= 0.55;
            if (ae.isAwacs) sc *= 0.65;
            if (ae.boss) sc *= 0.80;
            if (e.hp / Math.max(1, e.maxHp) < 0.35) sc *= 0.72;
            if (sc < bs) { bs = sc; best = e; }
          }
          target = best;
          if (target && a.ammo > 0 && a.cd <= 0 && a.evadeT <= 0) {
            a.ammo--; a.cd = rand(5.2, 6.8) * (roe === 'escort' ? 1.18 : 1);
            const m = { x: a.pos.x, y: a.pos.y - 0.1, z: a.pos.z };
            const d = Math.hypot(target.pos.x - m.x, target.pos.y - m.y, target.pos.z - m.z) || 1; const spd = 106, lead = d / spd * 0.5;
            let mx = target.pos.x + (target._vx || 0) * lead - m.x, my = target.pos.y + 0.2 - m.y, mz = target.pos.z + (target._vz || 0) * lead - m.z; const ml = Math.hypot(mx, my, mz) || 1;
            BP.Director.fireRocket(m, { x: mx / ml * spd, y: my / ml * spd, z: mz / ml * spd }, { kind: 'allyJet', owner: 'player', dmg: 128, radius: 4.6, pen: 0.6, gravity: 0.1, speed: spd, homing: true, target, turnRate: 3.0, life: 8.2, vehicleMul: 1, extraDmg: 48, weapon: { name: `${a.short} 友机 · 中距空空导弹`, pen: 0.6, antiAir: true } });
            try { FX.flash(m, 46, 0.07, 0x9fdcff); } catch (e) { }
            a._lastShot = G.runTime;
          }
        }
        if ((!target || onGround) && a.ammo < a.ammoMax && a.cd <= 0) { a.ammo++; a.cd = 2.4; }
        a.tgt = target;
        const sl = a.side * 36, sf = -26;
        let tx, ty, tz;
        if (onGround) { tx = px + rx * sl * 0.8 + fx * (-34); tz = pz + rz * sl * 0.8 + fz * (-34); ty = 14 + a.slot * 3; }
        else if (a.evadeT > 0) { tx = px + rx * (sl + a.evadeDir * 70) + fx * (-38); tz = pz + rz * (sl + a.evadeDir * 70) + fz * (-38); ty = py + 6 + a.slot * 4 + Math.sin(G.runTime * 5 + a.slot) * 10; }
        else if ((roe === 'auto' || roe === 'hunt') && target) {
          const push = roe === 'hunt' ? 40 : 20; const fwd = Math.atan2(target.pos.x - px, target.pos.z - pz); const tfx = Math.sin(fwd), tfz = Math.cos(fwd), trx = Math.cos(fwd), trz = -Math.sin(fwd);
          tx = px + tfx * push + trx * sl; tz = pz + tfz * push + trz * sl; ty = py + 4.5 + clamp((target.pos.y - py) * 0.2, -10, 12);
        } else { tx = px + rx * sl + fx * sf; tz = pz + rz * sl + fz * sf; ty = py + 4.2; }
        const ox = a.pos.x, oz = a.pos.z;
        a.pos.x = damp(a.pos.x, tx, 1.55, dt); a.pos.z = damp(a.pos.z, tz, 1.55, dt); a.pos.y = damp(a.pos.y, ty, 1.55, dt);
        a._vx = (a.pos.x - ox) / Math.max(dt, 0.008); a._vz = (a.pos.z - oz) / Math.max(dt, 0.008);
        const vx = tx - a.pos.x, vz = tz - a.pos.z; let wantYaw = (Math.abs(vx) + Math.abs(vz) > 1.5) ? Math.atan2(vx, vz) : (jet ? jet.yaw : 0);
        if (target && !onGround && roe !== 'escort' && a.evadeT <= 0) { const tdx = target.pos.x - a.pos.x, tdz = target.pos.z - a.pos.z; if (Math.hypot(tdx, tdz) < 360) wantYaw = Math.atan2(tdx, tdz); }
        a.yaw = angleLerp(a.yaw, wantYaw, 1 - Math.exp(-3.6 * dt));
        if (a.root) { a.root.position.copy(a.pos); a.root.rotation.order = 'YXZ'; a.root.rotation.set(0, a.yaw, clamp(normAngle(wantYaw - a.yaw) * 1.4, -0.5, 0.5)); }
      }
    },
    wingSwarmStrike(v) {
      if (!this.active || !v) return false;
      if ((this.wingStrikeCd || 0) > 0) { BP.toast && BP.toast(`蜂群协同指令冷却中 ${this.wingStrikeCd.toFixed(1)}s`, 'warn', 1300); return false; }
      const alive = (this.wingmen || []).filter(w => w.alive);
      if (!alive.length) { BP.toast && BP.toast('当前没有可用无人僚机 · 研发「忠诚僚机协同链路」并保持僚机存活', 'warn', 1800); return false; }
      let tgt = null;
      if (v.awLockTarget && v.awLockTarget.alive) tgt = v.awLockTarget;
      else if (v.awManualTarget && v.awManualTarget.alive) tgt = v.awManualTarget;
      else if (this.awacsMark && this.awacsMark.alive) tgt = this.awacsMark;
      if (!tgt) { let bd = 1e9; for (const e of this.contacts) if (e.alive && e._aw) { const dd = Math.hypot(e.pos.x - v.pos.x, e.pos.y - v.pos.y, e.pos.z - v.pos.z); if (dd < 560 && dd < bd) { bd = dd; tgt = e; } } }
      if (!tgt) { BP.toast && BP.toast('蜂群齐射未找到目标 · 先用 V/B 选定或靠近敌机', 'warn', 1600); return false; }
      let fired = 0;
      for (const w of alive) {
        if ((w.ammo || 0) <= 0) continue;
        w.ammo--; w.cd = Math.max(w.cd || 0, 2.2);
        const m = { x: w.pos.x, y: w.pos.y - 0.1, z: w.pos.z };
        const d = Math.hypot(tgt.pos.x - w.pos.x, tgt.pos.y - w.pos.y, tgt.pos.z - w.pos.z) || 1;
        const spd = (w.mslSpd || 98) + (w.quantum ? 22 : 12), lead = d / spd * 0.55;
        let mx = tgt.pos.x + (tgt._vx || 0) * lead - m.x, my = tgt.pos.y + 0.25 - m.y, mz = tgt.pos.z + (tgt._vz || 0) * lead - m.z; const ml = Math.hypot(mx, my, mz) || 1;
        BP.Director.fireRocket(m, { x: mx / ml * spd, y: my / ml * spd, z: mz / ml * spd }, { kind: 'wingman', owner: 'player', dmg: (w.quantum ? 325 : 240) * (w._dmgMul || 1), radius: w.quantum ? 5.8 : 5.2, pen: 0.64, gravity: 0.08, speed: spd, homing: true, target: tgt, turnRate: w.quantum ? 3.9 : 3.4, life: w.quantum ? 10 : 8.5, vehicleMul: 1, extraDmg: (w.quantum ? 125 : 90) * (w._dmgMul || 1), dualPulse: !!w.quantum, flareResist: w.quantum ? 0.5 : 0, weapon: { name: `${w.short || '僚机'} ${w.quantum ? '量子' : ''}蜂群协同齐射`, pen: 0.64, antiAir: true } });
        try { FX.flash(m, 50, 0.07, 0xffe08a); } catch (er) { }
        fired++;
      }
      if (!fired) { BP.toast && BP.toast('蜂群齐射无法执行 · 僚机弹药耗尽，脱离交战可自动补弹', 'warn', 2000); return false; }
      const wsCd = this.isAwacs7() ? 14 : 18;
      this.wingStrikeCd = wsCd;
      if (tgt._aw) { tgt._aw.missileCd = Math.max(tgt._aw.missileCd || 0, 2.8); tgt._aw.gunCd = Math.max(tgt._aw.gunCd || 0, 3.0); }
      tgt._awSwarmT = G.runTime + 5;
      try { FX.flash({ x: v.pos.x, y: v.pos.y, z: v.pos.z }, 120, 0.2, 0xffd45e); } catch (er) { }
      BP.toast && BP.toast(`[X] 蜂群协同齐射 · ${fired} 架僚机集火 ${tgt.displayName} · 电子压制 3s · 冷却 ${wsCd}s`, 'good', 2800);
      BP.radio && BP.radio('WINGMAN DATALINK', `${fired} 架忠诚僚机收到协同齐射指令，数据链校准完毕，导弹离架！`, 2600);
      if (G.stats) G.stats.swarmStrikes = (G.stats.swarmStrikes || 0) + 1;
      return true;
    },
    damageWingman(w, dmg) {
      if (!w || !w.alive) return;
      w.hp -= dmg; w.hitT = G.runTime;
      if (w.hp <= 0) {
        w.alive = false; w.hp = 0; if (w.root) w.root.visible = false;
        try { FX.explosion({ x: w.pos.x, y: w.pos.y, z: w.pos.z }, 11); } catch (e) { }
        BP.toast && BP.toast(`忠诚僚机 ${w.slot + 1} 被击落！`, 'danger', 2600);
      }
    },
    damageVip(dmg) {
      const vp = this.vip; if (!vp || !vp.alive) return;
      vp.hp -= dmg; vp.hitT = G.runTime;
      if (vp.hp <= 0) {
        vp.hp = 0; vp.alive = false; if (vp.root) vp.root.visible = false;
        try { FX.explosion({ x: vp.pos.x, y: vp.pos.y, z: vp.pos.z }, 26); } catch (e) { }
        this.vipLost = true; this.score = Math.max(0, this.score - 1000);
        const vShort = vp.short || '空警-500';
        BP.toast && BP.toast(`${vShort} 被击落！护航失败 · 空情雷达与数据链支援中断 · 得分 -1000`, 'danger', 3800);
        BP.radio && BP.radio('AEGIS-7 CIC', `${vShort} 信号消失……我方空情支援中断，雷达探测范围缩减至 300m，目标锁定变慢。继续完成任务！`, 3800);
      } else if (G.runTime - (vp.lastWarnT || -99) > 3.2) {
        vp.lastWarnT = G.runTime;
        BP.toast && BP.toast(`⚠ ${vp.short || '空警-500'} 遭导弹攻击！机体 ${Math.round(vp.hp / vp.maxHp * 100)}%`, 'danger', 2200);
      }
    },
    spawnWave(n, entryOverride) {
      this.wave = n; this.waveState = 'active'; this.waveT = 0; this.waveKilled = 0; this.waveTotal = 0;
      this.clearSams();
      const entry = entryOverride || (this.campaignMode ? (this.campaignPlan && (this.campaignPlan[n - 1] || this.campaignPlan[this.campaignPlan.length - 1])) : null);
      const m = entry ? entry.m : (MISSION_DEFS[n] || MISSION_DEFS[ARENA.maxWaves]); this.mission = m;
      const envN = entry ? entry.env : n;
      this.applyEnvironment(envN);
      this.clearVip();
      const comp = entry ? entry.comp : (WAVE_DEFS[n] || WAVE_DEFS[ARENA.maxWaves]);
      const p = G.player; const pj = p && p.vehicleRef && p.vehicleRef.type === 'jet' ? p.vehicleRef : null;
      const hpMul = entry ? 1.0 : 1.0 + 0.08 * (n - 1);
      this._hadAwacs = false; this._bossPhaseFired = false; this._bossDown = false;
      const baseAng = -Math.PI / 2 + (n % 2 ? 0.25 : -0.25);
      for (let i = 0; i < comp.length; i++) {
        const [acId, name, hpM, isDrone, role] = comp[i];
        let x, y, z;
        if (role === 'strike') { x = -26 + (i === 0 ? -150 : 150) + rand(-16, 16); z = -900 - i * 26; y = 150; }
        else if (role === 'hunter') { x = 560 + i * 56; z = -620 - i * 22; y = 160; }
        else {
          const ang = baseAng + (i - (comp.length - 1) / 2) * 0.46 + rand(-0.07, 0.07);
          // v0.24 — expanded 2300m theater: raids spawn 650-850m out from the north/east/west horizon (never pop in)
          const R = 700 + (i % 3) * 58 + rand(-22, 22);
          x = clamp((pj ? pj.pos.x * 0.22 : 0) + Math.cos(ang) * R * 0.82, -1010, 1010);
          z = clamp(-320 + Math.sin(ang) * R * 0.82, -1020, 960);
          y = acId === 'e7' ? 190 : 120 + (i % 4) * 22 + rand(-8, 8);
          if (pj) {
            let sdx = x - pj.pos.x, sdz = z - pj.pos.z; const sd = Math.hypot(sdx, sdz) || 1; const minD = role === 'boss' ? 560 : 500;
            if (sd < minD) { x = clamp(pj.pos.x + sdx / sd * minD, -1010, 1010); z = clamp(pj.pos.z + sdz / sd * minD, -1020, 960); }
          }
        }
        const e = this.spawnAirUnit(acId, x, y, z, { name, hpMul: hpMul * hpM, wave: n, isDrone, role });
        if (e) this.waveTotal++;
      }
      this.spawnSamsForWave(m, n);
      if (m.mode === 'escort' && !this.vip) this.spawnVip();
      try { const D = BP.Director; if (D) { D.stage = { title: `制空权 6.0 · 第 ${n}/${this.maxWaves} 波 · ${mTitle(m)}`, type: 'airwar' }; D.stageActive = false; D.progress = 0; D.prompt = ''; D.detail = ''; } } catch (er) { }
      AirHud.cardFor(n, m, this.maxWaves);
      BP.toast && BP.toast(`第 ${n}/${this.maxWaves} 波 · ${mTitle(m)} · ${this.currentEnv().name}`, 'danger', 3200);
      BP.radio && BP.radio('AEGIS-7 CIC', `${this.currentEnv().name}。${mBrief(m)}`, 5200);
      try { AudioSys.radio && AudioSys.radio(); } catch (er) { }
    },
    spawnAirUnit(acId, x, y, z, opts) {
      const AC = BP.AIRCRAFT[acId]; if (!AC || !BP.Director || !BP.Enemy) return null;
      opts = opts || {};
      const hpMul = opts.hpMul || 1;
      const role = opts.role || 'escort';
      const e = BP.Director.spawnEnemy('jet', x, z, { y, name: opts.name || AC.name, yaw: 0, alerted: true });
      if (!e) return null;
      let m = null; try { m = BP.AircraftModels.make(acId); } catch (er) { }
      if (m) {
        if (e.group && e.group.parent) e.group.parent.remove(e.group);
        e.group = m.root; e.body = m.body; e.rotors = []; e.hitMeshes = [];
        for (const mesh of m.meshes) { mesh.userData.entity = e; mesh.userData.zone = 'chest'; e.hitMeshes.push(mesh); }
        if (G.world && G.world.scene) G.world.scene.add(e.group);
        e.group.position.copy(e.pos);
      }
      const hp = Math.round(AC.hp * (1.0 + 0.08 * ((opts.wave || 1) - 1)) * hpMul * 2.0);
      e.maxHp = hp; e.hp = hp;
      e.def = Object.assign({}, e.def, { name: opts.name || AC.name, hp, armor: AC.armor, armorClass: 'air', jet: true, fly: true, speed: AC.cruise, score: AC.hp, stealth: AC.faction === 'west' && (AC.rcs || 1) < 0.15 });
      e.displayName = opts.name || AC.name; e.ac = AC; e.isJet = true; e.isUCAV = false; e.isHeli = false;
      e.reaction = 0.8; e.missileCd = rand(4.8, 7.4); e.cannonT = 0.5; e._awCounted = false;
      const isAwacs = acId === 'e7', boss = role === 'boss', isStrike = role === 'strike', isHunter = role === 'hunter', ace = role === 'ace';
      e._aw = {
        acId, short: AC.short, name: opts.name || AC.name, role, isDrone: !!opts.isDrone, isAwacs, boss, isStrike, isHunter, ace,
        speed: AC.cruise * (isAwacs ? 0.75 : 1.12) * (acId === 'mq28' ? 1.18 : 1) * (ace || boss ? 1.06 : 1),
        dir: Math.random() < 0.5 ? -1 : 1, seed: rand(0, 6.28), orbitAng: Math.atan2(e.pos.z - (G.player ? G.player.pos.z : 0), e.pos.x - (G.player ? G.player.pos.x : 0)), orbitInit: true,
        altOff: (isAwacs ? 20 : rand(-16, 22)), roll: 0, prevYaw: 0, flareCd: rand(2, 5), gunCd: 0, missileCd: rand(4.2, 7.0),
        homeX: -60 - (Math.random() < 0.5 ? 200 : -150), homeZ: -260 + rand(-60, 60), t: rand(0, 6.28), isAwacs, missileAmmo: 14, score: Math.round(AC.hp * (AC.gen >= 6 ? 2.0 : 1.0)), boss,
        strikeDone: false, evadeT: 0, evadeDir: 1, breakT: 0, breakDir: 1, breakCd: rand(2.5, 5), phase: 0, incoming: false, threatScanT: 0,
        vx: 0, vy: 0, vz: 0, stealth: AC.faction === 'west' && (AC.rcs || 1) < 0.15
      };
      e.update = function (dt) { AirWar.enemyAI(this, dt); };
      e.orbitDir = e._aw.dir; e._vx = 0; e._vz = 0; e.moving = true;
      this.contacts.push(e);
      return e;
    },
    spawnReinforcements(n) {
      const boss = this.contacts.find(e => e.alive && e._aw && e._aw.boss); if (!boss) return;
      let spawned = 0;
      for (let i = 0; i < n; i++) {
        const x = clamp(boss.pos.x + (i ? 42 : -42), -980, 980), z = clamp(boss.pos.z - 60, -980, 980), y = clamp(boss.pos.y - 12 + rand(-5, 5), 80, 320);
        const e = this.spawnAirUnit('mq28', x, y, z, { name: 'MQ-28 增援僚机', hpMul: 1.15, wave: 6, isDrone: true, role: 'drone' });
        if (e) { this.waveTotal++; spawned++; }
      }
      if (spawned) BP.toast && BP.toast(`F-47 释放 ${spawned} 架 MQ-28 增援无人僚机！`, 'warn', 2600);
    },
    onBaseHit(e) {
      if (!this.active || !e || (e._aw && e._aw.strikeDone)) return;
      const baseMul = (e.ac && e.ac.mods && e.ac.mods.baseMul) || 1;
      const baseDmg = Math.round(50 * baseMul);
      e._aw.strikeDone = true; e._aw.role = 'escort'; e._aw.missileCd = Math.max(e._aw.missileCd, 3);
      this.baseHp = Math.max(0, this.baseHp - baseDmg);
      try { FX.explosion({ x: -26, y: 6, z: -58 }, 24); FX.flash({ x: -26, y: 10, z: -58 }, 180, 0.5, 0xff8a3c); const sp = AudioSys.spatial ? AudioSys.spatial({ x: -26, y: 4, z: -58 }) : { pan: 0, dist: 40 }; AudioSys.explosion && AudioSys.explosion(sp.pan, sp.dist); } catch (er) { }
      BP.toast && BP.toast(`⚠ ${e.displayName} 投放反跑道布撒弹！AEGIS-7 跑道 -${baseDmg}% → ${this.baseHp}%${baseMul > 1 ? '（F-35 反跑道专精 ×' + baseMul.toFixed(2) + '）' : ''}`, 'danger', 3800);
      BP.radio && BP.radio('AEGIS-7 TOWER', '跑道遭袭！损伤管制小组就位——击落剩余突防机！', 3400);
      if (G.player) G.player.shake = Math.min(1, (G.player.shake || 0) + 0.45);
      if (this.baseHp <= 0) this._baseDestroyedPending = true;
    },
    enemyAI(e, dt) {
      const aw = e._aw; if (!aw) return;
      const AC = e.ac || BP.AIRCRAFT.j20; const p = G.player;
      if (!e.alive) {
        e.deathT = (e.deathT || 0) + dt;
        e.pos.y = Math.max(0.8, e.pos.y - (7 + Math.min(e.deathT, 6) * 9) * dt);
        e.pos.x += (aw.vx || 0) * dt * 0.45; e.pos.z += (aw.vz || 0) * dt * 0.45;
        if (e.group) { e.group.position.copy(e.pos); e.group.rotation.z += dt * 3.6; e.group.rotation.x += dt * 1.1; }
        if (e.deathT < 3.4 && Math.random() < dt * 24) { try { FX.flash({ x: e.pos.x, y: e.pos.y, z: e.pos.z }, 95, 0.24, 0xff8a3c); FX.sparkBurst({ x: e.pos.x, y: e.pos.y, z: e.pos.z }, { x: 0, y: 1, z: 0 }, 5, 0xffb05a, 8, 0.08, 4, 0.5); } catch (er) { } }
        return;
      }
      aw.t = (aw.t || 0) + dt;
      const x0 = e.pos.x, y0 = e.pos.y, z0 = e.pos.z;
      e.reaction = Math.max(0, (e.reaction || 0) - dt);
      const v = p ? p.vehicleRef : null; const hasJet = !!(v && v.type === 'jet' && v.alive && p && !p.dead);
      const pAD = (hasJet && v.aircraft && BP.AirDims) ? BP.AirDims.modsOf(v.aircraft) : null;
      const eAD = (BP.AirDims && AC) ? BP.AirDims.modsOf(AC) : null;
      const jammed = this.ewT > 0;
      const dl = !!(this.datalinkUp && this.datalinkDownT <= 0 && !jammed);
      const bossRage = !!(aw.boss && aw.phase >= 2);
      const px = hasJet ? v.pos.x : (p ? p.pos.x : 0), py = hasJet ? v.pos.y : 60, pz = hasJet ? v.pos.z : 0;
      const dx = px - e.pos.x, dy = py - e.pos.y, dz = pz - e.pos.z; const dist = Math.hypot(dx, dy, dz) || 1;
      // --- threat scan & defensive reactions ---
      if (G.runTime > (aw.threatScanT || 0)) {
        aw.threatScanT = G.runTime + 0.12; aw.incoming = false;
        for (const r of (G.rockets || [])) { if (r.owner === 'player' && r.homing && r.target === e) { const dd = Math.hypot(r.pos.x - e.pos.x, r.pos.y - e.pos.y, r.pos.z - e.pos.z); if (dd < 255) { aw.incoming = true; break; } } }
      }
      if (aw.incoming && aw.evadeT <= 0 && aw.breakT <= 0) { aw.evadeT = 0.95 + Math.random() * 0.45; aw.evadeDir = Math.random() < 0.5 ? -1 : 1; }
      if (aw.evadeT > 0) aw.evadeT = Math.max(0, aw.evadeT - dt);
      if (aw.breakT > 0) aw.breakT = Math.max(0, aw.breakT - dt);
      aw.breakCd -= dt;
      if (!aw.isAwacs && !aw.isStrike && aw.evadeT <= 0 && aw.breakT <= 0 && aw.breakCd <= 0) {
        const hd = Math.hypot(dx, dz) || 1; const fdot = (dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw)) / hd;
        if (fdot < -0.55 && dist < 220) { aw.breakT = rand(0.9, 1.4); aw.breakDir = Math.random() < 0.5 ? -1 : 1; aw.breakCd = rand(4.2, 7.0); }
      }
      // v0.22 — safety stand-off: if a contact still gets inside 132m, break away
      // from the player immediately instead of merging nose-to-nose.
      if (hasJet && !aw.isAwacs && dist < 132 && aw.evadeT <= 0 && aw.breakT <= 0) {
        const bx = e.pos.x - px, bz = e.pos.z - pz; const awayYaw = Math.atan2(bx, bz);
        const rel = normAngle(awayYaw - e.yaw);
        aw.breakDir = rel >= 0 ? 1 : -1; aw.breakT = rand(0.95, 1.35); aw.breakCd = Math.max(aw.breakCd, 1.8);
      }
      if (hasJet) aw.minPlayerDist = Math.min(aw.minPlayerDist == null ? 99999 : aw.minPlayerDist, dist);
      const evading = aw.evadeT > 0, breaking = aw.breakT > 0;
      // --- choose steering target by role ---
      let tx, ty, tz, turnMul = 1, spdMul = 1;
      aw.screen = null;
      if (aw.role === 'drone') { let bs = 1e9; for (const c of this.contacts) { if (!c.alive || c === e || !c._aw || c._aw.role === 'drone' || c._aw.isAwacs) continue; const dd = Math.hypot(c.pos.x - px, c.pos.z - pz); const pri = c._aw.boss ? 0.35 : c._aw.isHunter ? 0.6 : c._aw.ace ? 0.8 : 1; if (dd * pri < bs) { bs = dd * pri; aw.screen = c; } } }
      if (aw.isAwacs) {
        const a = aw.seed + aw.t * 0.08; tx = aw.homeX + Math.cos(a) * 190; tz = aw.homeZ + Math.sin(a) * 95; ty = 165 + Math.sin(aw.t * 0.25) * 8;
      } else if (aw.isStrike && !aw.strikeDone && hasJet) {
        tx = -26; tz = -46; ty = 88; spdMul = 1.14;
        if (Math.hypot(e.pos.x - tx, e.pos.z - tz) < 62) this.onBaseHit(e);
      } else if (aw.isHunter && this.vip && this.vip.alive && hasJet) {
        const vx = this.vip.pos.x, vz = this.vip.pos.z, vd = Math.hypot(vx - e.pos.x, vz - e.pos.z);
        aw.orbitAng += aw.dir * dt * (vd < 310 ? 0.52 : 0.24);
        tx = vx + Math.cos(aw.orbitAng) * 225; tz = vz + Math.sin(aw.orbitAng) * 225; ty = clamp(this.vip.pos.y + 22 + Math.sin(aw.t * 0.5) * 9, 120, 320); spdMul = 1.05;
      } else if (evading) {
        const dir = aw.evadeDir; turnMul = 1.32; spdMul = 1.08;
        tx = e.pos.x + Math.sin(e.yaw + dir * 1.5) * 115; tz = e.pos.z + Math.cos(e.yaw + dir * 1.5) * 115; ty = clamp(e.pos.y + (dir > 0 ? 10 : -24), 62, 345);
      } else if (breaking) {
        const dir = aw.breakDir; turnMul = 1.28; spdMul = 1.07;
        tx = e.pos.x + Math.sin(e.yaw + dir * 1.55) * 105; tz = e.pos.z + Math.cos(e.yaw + dir * 1.55) * 105; ty = clamp(e.pos.y + (dir > 0 ? 20 : -16), 62, 345);
      } else if (!hasJet) {
        aw.orbitAng += aw.dir * dt * 0.18; tx = -26 + Math.cos(aw.orbitAng) * 260; tz = -140 + Math.sin(aw.orbitAng) * 170; ty = 120 + Math.sin(aw.t) * 8;
      } else if (aw.role !== 'drone' && !aw.engaged && dist > 330 && !evading && !breaking) {
        // v0.24 approach phase: raids close on a lead-pursuit intercept at high speed, then break into the fight
        const leadT = clamp(dist / 95, 0.6, 4.2);
        tx = clamp((hasJet ? px + (v.velX || 0) * leadT * 0.55 : px), -1000, 1000); tz = clamp((hasJet ? pz + (v.velZ || 0) * leadT * 0.55 : pz), -1000, 1000);
        ty = clamp(py + 10 + Math.sin(aw.seed) * 10, 70, 360); spdMul = 1.15; turnMul = 1.04; aw.approach = true;
      } else if (aw.role === 'drone' && aw.screen) {
        // v0.20 enemy loyal-wingman autonomy: orbit & screen the lead; interpose when the player closes in.
        const ld = aw.screen; const pdistL = Math.hypot(px - e.pos.x, pz - e.pos.z);
        if (pdistL < 165) {
          tx = ld.pos.x + (px - ld.pos.x) * 0.40 + Math.cos(aw.seed + aw.t * 0.7) * 24; tz = ld.pos.z + (pz - ld.pos.z) * 0.40 + Math.sin(aw.seed + aw.t * 0.7) * 24;
          ty = clamp(ld.pos.y + 10 + Math.sin(aw.t * 0.8 + aw.seed) * 5, 60, 345); spdMul = 1.06; turnMul = 1.12;
        } else {
          aw.orbitAng += aw.dir * dt * 0.42; const R = 95 + (aw.seed % 1) * 35;
          tx = ld.pos.x + Math.cos(aw.orbitAng) * R; tz = ld.pos.z + Math.sin(aw.orbitAng) * R; ty = clamp(ld.pos.y + aw.altOff * 0.5, 60, 345);
        }
      } else {
        aw.engaged = true; aw.approach = false;
        // v0.22 — wider orbit stand-off (no more 100m knife-edge orbit / merge)
        const wantR = AC.id === 'mq28' ? 152 : (aw.boss ? 176 : (aw.ace ? 184 : 190));
        aw.orbitAng += aw.dir * dt * (dist < 115 ? 0.88 : (jammed ? 0.32 : 0.55));
        if (Math.random() < dt * 0.055) aw.dir *= -1;
        tx = px + Math.cos(aw.orbitAng) * wantR; tz = pz + Math.sin(aw.orbitAng) * wantR;
        ty = clamp(py + aw.altOff + Math.sin(aw.t * 0.42 + aw.seed) * 14, 54, 350);
        if (dist < 125) { const bd = Math.hypot(e.pos.x - px, e.pos.z - pz) || 1; tx = e.pos.x + (e.pos.x - px) / bd * 150; tz = e.pos.z + (e.pos.z - pz) / bd * 150; ty = clamp(e.pos.y + (e.pos.y >= py ? 12 : -8), 64, 350); spdMul = 1.15; }
      }
      if (bossRage) { turnMul *= 1.18; spdMul *= 1.16; } else if (aw.boss && aw.phase >= 1) { turnMul *= 1.07; spdMul *= 1.06; }
      if (aw.ace) turnMul *= 1.12;
      if (jammed) spdMul *= 0.9;
      // keep steering point inside arena
      const lim = ARENA.bound - 60; tx = clamp(tx, -lim, lim); tz = clamp(tz, -lim, lim);
      const wantYaw = Math.atan2(tx - e.pos.x, tz - e.pos.z);
      let turn = clamp((AC.turn || 2.4) * 0.78, 1.12, 2.35) * turnMul * (eAD ? Math.sqrt(eAD.turn) : 1);
      if (aw.boss) turn *= 1.08;
      turn = clamp(turn, 1.05, 3.1);
      e.yaw = angleLerp(e.yaw, wantYaw, 1 - Math.exp(-turn * dt));
      let spd = aw.speed * spdMul;
      if (!aw.isStrike || aw.strikeDone) spd *= (dist > 300 ? 1.12 : dist < 120 ? 0.93 : 1.02) * (jammed ? 0.86 : 1);
      let nx = clamp(e.pos.x + Math.sin(e.yaw) * spd * dt, -ARENA.bound, ARENA.bound);
      let nz = clamp(e.pos.z + Math.cos(e.yaw) * spd * dt, -ARENA.bound, ARENA.bound);
      // v0.22 — hard minimum-separation bubble: player 118m (drones 88m), friendly
      // AWACS 74m, player wingmen 66m, other contacts 55m. Violations override the
      // steering target and push the aircraft directly away, so AI never merges.
      {
        let sx = 0, sz = 0;
        const addSep = (ox, oz, minD, wgt, seed) => {
          let ddx = nx - ox, ddz = nz - oz; let dd = Math.hypot(ddx, ddz);
          if (dd < 0.02) { ddx = Math.sin(seed || 1.3) * 0.05; ddz = Math.cos(seed || 1.3) * 0.05; dd = 0.05; }
          if (dd < minD) { const k = (minD - dd) / minD * wgt; sx += ddx / dd * k; sz += ddz / dd * k; }
        };
        if (hasJet) addSep(v.pos.x, v.pos.z, aw.role === 'drone' || aw.isStrike ? 88 : 118, 1.0, aw.seed);
        if (this.vip && this.vip.alive) addSep(this.vip.pos.x, this.vip.pos.z, 74, 0.9, aw.seed + 1);
        for (const w of this.wingmen) if (w.alive) addSep(w.pos.x, w.pos.z, 66, 0.85, aw.seed + 2);
        for (const c of this.contacts) if (c !== e && c.alive) addSep(c.pos.x, c.pos.z, 55, 0.8, aw.seed + 3);
        if (sx || sz) {
          const sl = Math.hypot(sx, sz) || 1;
          const pushSpd = Math.max(spd, 60) * 1.1;
          nx = clamp(e.pos.x + sx / sl * pushSpd * dt, -ARENA.bound, ARENA.bound);
          nz = clamp(e.pos.z + sz / sl * pushSpd * dt, -ARENA.bound, ARENA.bound);
          e.yaw = angleLerp(e.yaw, Math.atan2(sx, sz), 1 - Math.exp(-4.2 * dt));
          aw.sepT = 0.35;
        }
      }
      e.pos.x = nx; e.pos.z = nz; e.pos.y = clamp(damp(e.pos.y, ty, 0.9, dt), 46, 390);
      aw.vx = (e.pos.x - x0) / Math.max(dt, 0.008); aw.vy = (e.pos.y - y0) / Math.max(dt, 0.008); aw.vz = (e.pos.z - z0) / Math.max(dt, 0.008);
      e._vx = aw.vx; e._vy = aw.vy; e._vz = aw.vz;
      const dyaw = normAngle(e.yaw - aw.prevYaw) / Math.max(dt, 0.008); aw.prevYaw = e.yaw;
      aw.roll = damp(aw.roll, clamp(dyaw * 0.55, -0.95, 0.95) + (evading || breaking ? (evading ? aw.evadeDir : aw.breakDir) * 0.35 : 0), 3.2, dt);
      if (e.group) { e.group.position.copy(e.pos); e.group.rotation.order = 'YXZ'; e.group.rotation.set(clamp((ty - e.pos.y) * 0.012, -0.22, 0.22), e.yaw, aw.roll); e.group.visible = true; }
      e.moving = true; e.state = 'combat';
      if (!hasJet || aw.isAwacs) return;
      aw.flareCd -= dt; aw.gunCd -= dt; aw.missileCd -= dt;
      // --- hunter fires specially at the friendly AWACS ---
      if (aw.isHunter && this.vip && this.vip.alive) {
        const vp = this.vip; const vd = Math.hypot(vp.pos.x - e.pos.x, vp.pos.y - e.pos.y, vp.pos.z - e.pos.z);
        if (vd < 340 && aw.missileCd <= 0 && aw.missileAmmo > 0 && e.reaction <= 0) {
          aw.missileCd = rand(5.4, 7.8) * (jammed ? 2.4 : 1) * (dl ? 0.85 : 1); aw.missileAmmo--;
          const m = { x: e.pos.x + Math.sin(e.yaw) * 6, y: e.pos.y - 0.2, z: e.pos.z + Math.cos(e.yaw) * 6 };
          let mx = vp.pos.x - m.x, my = vp.pos.y - m.y, mz = vp.pos.z - m.z; const ml = Math.hypot(mx, my, mz) || 1; const mspd = 66;
          BP.Director.fireRocket(m, { x: mx / ml * mspd, y: my / ml * mspd, z: mz / ml * mspd }, { kind: 'jet', owner: 'enemy', dmg: 560 * (0.82 + 0.05 * this.wave), radius: 4.4, pen: 0.5, gravity: 0.15, speed: mspd, homing: true, target: vp, turnRate: 0.86 * (jammed ? 0.3 : 1), life: 13, fuse: 13, vehicleMul: 1, weapon: { name: AC.short + ' 反预警机导弹', pen: 0.5, antiAir: true } });
          try { FX.flash(m, 50, 0.08, 0xffa25c); } catch (er) { }
          if (G.runTime - this._vipWarnT > 4.2) { this._vipWarnT = G.runTime; BP.toast && BP.toast(`⚠ ${e.displayName} 向 ${this.vip.short || '空警-500'} 发射导弹！优先击落猎手！`, 'danger', 2400); }
        }
        return;
      }
      // --- enemy defensive flares vs player/wingman homing missiles ---
      if ((AC.faction === 'west' && (AC.rcs || 1) < 0.2) || aw.ace || aw.boss) {
        if (aw.flareCd <= 0) {
          let threat = null;
          for (const r of (G.rockets || [])) {
            if (r.owner !== 'player' || !r.homing || r.life <= 0 || r.target !== e) continue;
            const dd = Math.hypot(r.pos.x - e.pos.x, r.pos.y - e.pos.y, r.pos.z - e.pos.z);
            const ne = AC.gen >= 6 || aw.ace || aw.boss ? 50 : 60;
            if (dd > ne && dd < (AC.gen >= 6 || aw.ace ? 155 : 138)) { threat = r; break; }
          }
          if (threat) {
            aw.flareCd = (AC.gen >= 6 || aw.boss) ? (aw.phase >= 1 ? 6.2 : 8.2) : (aw.ace ? 7.6 : 9.8);
            const chance = (AC.gen >= 6 || aw.boss) ? 0.36 : (aw.ace ? 0.34 : (AC.id === 'mq28' ? 0.48 : 0.54));
            if (AC.id === 'mq28' && !aw.ace && !aw.boss) { /* MQ-28 has no flares */ }
            else if (Math.random() < chance) {
              let broken = 0;
              for (const r of (G.rockets || [])) {
                if (r.owner !== 'player' || !r.homing || r.target !== e) continue;
                if (Math.hypot(r.pos.x - e.pos.x, r.pos.y - e.pos.y, r.pos.z - e.pos.z) < 175) { const fr = (r.spec && r.spec.flareResist) || 0; if (fr > 0 && !r._eccmUsed && Math.random() < fr) { r._eccmUsed = true; continue; } r.homing = false; r.lostLock = true; broken++; }
              }
              try { FX.flash(e.pos, 140, 0.22, 0xfff0b8); FX.sparkBurst(e.pos, { x: 0, y: 1, z: 0 }, 26, 0xffe2a0, 14, 0.12, 9, 0.85); } catch (er) { }
              if (broken && G.runTime - this._lastToastT > 4.5) { this._lastToastT = G.runTime; BP.toast && BP.toast(`${e.displayName} 释放干扰弹！导弹丢失锁定 — 贴近到不可逃逸区或切 Q 近距弹`, 'warn', 2400); }
            }
          }
        }
      }
      // --- enemy missile vs player / friendly escort fighters ---
      aw.missileAmmo = aw.missileAmmo == null ? 14 : aw.missileAmmo;
      const mRange = (dl ? 385 : 345) * (pAD ? pAD.enemyMissileRange : 1) * (this.techMods().enemyRangeMul || 1);
      if (dist < mRange && aw.missileCd <= 0 && e.reaction <= 0 && aw.missileAmmo > 0) {
        aw.missileCd = rand(5.4, 8.2) * (AC.id === 'mq28' ? 1.55 : 1) * (jammed ? 2.6 : 1) * (dl ? 0.8 : 1) * (bossRage ? 0.85 : 1) * (aw.ace ? 1.12 : 1);
        aw.missileAmmo--;
        // v0.23 — friendly escort fighters are real participants: every 2nd (escort/ace/boss) or 3rd shot targets a nearby alive ally fighter.
        let tgtEnt = hasJet ? v : null, tgtName = '你', txp = px, typ = py, tzp = pz, tvx = hasJet ? (v.velX || v._vx || 0) : 0, tvy = hasJet ? (v.velY || v._vy || 0) : 0, tvz = hasJet ? (v.velZ || v._vz || 0) : 0;
        if (hasJet && this.airAllies && this.airAllies.length) {
          let bestA = null, bdA = 1e9;
          for (const a of this.airAllies) if (a.alive) { const ad = Math.hypot(a.pos.x - e.pos.x, a.pos.y - e.pos.y, a.pos.z - e.pos.z); if (ad < bdA) { bdA = ad; bestA = a; } }
          const every = (aw.role === 'escort' || aw.role === 'ace' || aw.ace || aw.boss) ? 2 : 3;
          const shotN = (aw._shotN = (aw._shotN || 0) + 1);
          if (bestA && bdA < mRange + 35 && shotN % every === 0) { tgtEnt = bestA; tgtName = bestA.name; txp = bestA.pos.x; typ = bestA.pos.y; tzp = bestA.pos.z; tvx = bestA._vx || 0; tvy = 0; tvz = bestA._vz || 0; }
        }
        const m = { x: e.pos.x + Math.sin(e.yaw) * 6 + Math.cos(e.yaw) * 2.1, y: e.pos.y - 0.2, z: e.pos.z + Math.cos(e.yaw) * 6 - Math.sin(e.yaw) * 2.1 };
        const tdist = Math.hypot(txp - e.pos.x, typ - e.pos.y, tzp - e.pos.z) || dist;
        const mspd = AC.gen >= 7 ? 84 : AC.id === 'f47' ? 78 : 66;
        const lead = tdist / mspd * 0.42;
        let pxp = txp + tvx * lead, pyp = typ + tvy * lead, pzp = tzp + tvz * lead;
        if (jammed) { pxp += rand(-18, 18); pyp += rand(-8, 8); pzp += rand(-18, 18); } else if (!dl) { pxp += rand(-4, 4); pzp += rand(-4, 4); }
        let mx = pxp - m.x, my = pyp - m.y, mz = pzp - m.z; const ml = Math.hypot(mx, my, mz) || 1; mx /= ml; my /= ml; mz /= ml;
        BP.Director.fireRocket(m, { x: mx * mspd, y: my * mspd, z: mz * mspd }, { kind: 'jet', owner: 'enemy', dmg: (AC.gen >= 7 ? 1120 : AC.id === 'f47' ? 1100 : AC.id === 'mq28' ? 450 : 820) * (0.78 + 0.05 * this.wave), radius: 4.0, pen: 0.5, gravity: 0.2, speed: mspd, homing: true, target: tgtEnt, turnRate: (AC.gen >= 7 ? 1.02 : AC.id === 'f47' ? 0.98 : AC.id === 'f22' ? 0.86 : 0.72) * (dl ? 1.14 : 1) * (bossRage ? 1.07 : 1) * (jammed ? 0.28 : 1) * (pAD ? pAD.enemyMissileTurn : 1) * (this.techMods().enemyTurnMul || 1), life: 14, fuse: 14, vehicleMul: 1, weapon: { name: AC.short + ' 空空导弹', pen: 0.5, antiAir: true } });
        try { FX.flash(m, 55, 0.08, 0xffa25c); const sp = AudioSys.spatial(e.pos); AudioSys.enemyShot && AudioSys.enemyShot('jet', sp.pan, sp.dist); } catch (er) { }
        if (G.runTime - this._warnT > 3.4) {
          this._warnT = G.runTime;
          if (tgtEnt !== v) BP.toast && BP.toast(`⚠ ${e.displayName} 向 ${tgtName} 发射导弹！按 X 蜂群齐射或 C 干扰弹协助拦截`, 'warn', 2200);
          else BP.toast && BP.toast(`${e.displayName} 发射空空导弹！按 C 放干扰弹并大过载规避${jammed ? '（卫星电子战已削弱其制导）' : dl ? '（敌数据链引导 · 更精准）' : ''}`, 'danger', 2300);
        }
      }
      // --- enemy cannon (effective envelope extended to 210m so the 118m stand-off does not disable guns) ---
      if (dist < 210 && aw.gunCd <= 0 && e.reaction <= 0 && !jammed) {
        const fw = { x: Math.sin(e.yaw), y: 0, z: Math.cos(e.yaw) };
        const dot = (dx * fw.x + dz * fw.z) / (Math.hypot(dx, dz) || 1);
        if (dot > (dl ? 0.78 : 0.80)) {
          aw.gunCd = 0.16;
          const m = { x: e.pos.x + fw.x * 5.4, y: e.pos.y - 0.05, z: e.pos.z + fw.z * 5.4 };
          const dmg = (AC.gen >= 7 ? 28 : AC.id === 'f47' ? 26 : AC.id === 'f22' ? 22 : 18) * (0.85 + 0.06 * this.wave) * (aw.ace ? 1.1 : 1);
          try { e.damagePlayerBullet(dmg, 0.042, m, 'jet'); } catch (er) { }
          try { const sp = AudioSys.spatial(e.pos); if (Math.random() < 0.4) AudioSys.enemyShot && AudioSys.enemyShot('jet', sp.pan, sp.dist); } catch (er) { }
        }
      }
    },
    onJetTick() { },
    onLanded(v, p) {
      if (!this.active || !v || !v.aircraft) return;
      const A = v.aircraft;
      v.hp = Math.min(v.maxHp, v.hp + v.maxHp * 0.42);
      v.ammo = A.gun ? A.gun.ammo : v.ammo; v.reloadT = 0;
      v.secAmmo = A.bvr ? A.bvr.count : v.secAmmo; v.secondaryCd = 0;
      v.wvrAmmo = A.wvr ? A.wvr.count : v.wvrAmmo; v.wvrCd = 0;
      v.flares = A.flares; v.flareCd = 0; v.recoilP = 0; v.recoilY = 0; v.stabPenalty = 0; v.abFuel = 1;
      v.heavyAmmo = A.heavy ? A.heavy.count + this.techMods().heavyAmmoBonus : 0; v.heavyCd = 0;
      v.armAmmo = 3; v.armCd = 0; v.breakT = 0; v.breakCd = 0; v._breakFlareReq = false; v.gLoad = 1;
      v.laserHeat = 0; v.laserLockout = 0; v.laserOn = false; v._aiFlareCd = 0; if (BP.hideJetLaser) BP.hideJetLaser();
      this.landedOnce = true;
      BP.toast && BP.toast(`AEGIS 机库整备完成 · 机体 +42% · 弹药/干扰弹/超远程弹/加力燃料已补满`, 'good', 3000);
      if (this.wingmen.length) for (const w of this.wingmen) { w.alive = true; w.hp = w.maxHp; w.ammo = w.ammoMax || 6; w.flares = w.quantum ? 6 : 4; w.evadeT = 0; w.pos.set(v.pos.x + w.side * 14, v.pos.y + 4, v.pos.z - 8); if (w.root) w.root.visible = true; }
      // v0.23 — ground crew also resets the friendly fighter flight and tops up the support AWACS if it survived.
      if (this.airAllies.length) for (const a of this.airAllies) { a.alive = true; a.hp = a.maxHp; a.ammo = a.ammoMax || 10; a.flares = 6; a.evadeT = 0; a.cd = 2.4 + a.slot * 1.5; a.pos.set(v.pos.x + a.side * 34, v.pos.y + 4.2, v.pos.z - 26); if (a.root) a.root.visible = true; }
      if (this.awacs && this.awacs.alive) this.awacs.hp = this.awacs.maxHp;
      this.wingStrikeCd = 0;
      this.ewCd = Math.max(0, this.ewCd - 8);
    },
    updateWingmen(dt, jet) {
      if (!this.wingmen.length) return;
      const roe = this.roe || 0, roeDef = ROE_DEFS[roe], roeKey = roeDef.key;
      const px = jet ? jet.pos.x : (G.player ? G.player.pos.x : 0), py = jet ? jet.pos.y : 60, pz = jet ? jet.pos.z : -30;
      const fx = Math.sin(jet ? jet.yaw : 0), fz = Math.cos(jet ? jet.yaw : 0), rx = Math.cos(jet ? jet.yaw : 0), rz = -Math.sin(jet ? jet.yaw : 0);
      const onGround = !!(jet && (jet.airState === 'ground' || jet.airState === 'rollout'));
      const parked = !!(jet && jet.airState === 'ground');
      const focusTgt = (jet && ((jet.awLockTarget && jet.awLockTarget.alive && jet.awLockTarget) || (jet.awManualTarget && jet.awManualTarget.alive && jet.awManualTarget))) || null;
      const rangeW = 430;
      for (const w of this.wingmen) {
        if (!w.alive) { if (w.root && w.root.visible) w.root.visible = false; continue; }
        w.cd = (w.cd || 0) - dt; w.flareCd = Math.max(0, (w.flareCd || 0) - dt); w.evadeT = Math.max(0, (w.evadeT || 0) - dt);
        if (w.flares == null) w.flares = 4; if (w.ammo == null) { w.ammo = 6; w.ammoMax = 6; }
        // v0.23 — while the player jet is parked/rearming at AEGIS, the UCAV swarm waits in the hangar bay (no clutter around the camera).
        if (parked) { if (w.root && w.root.visible) w.root.visible = false; if (w.ammo < (w.ammoMax || 6) && w.cd <= 0) { w.ammo = w.ammoMax || 6; w.cd = 0; } continue; }
        w.root.visible = true;
        // --- autonomous threat reaction: inbound missile targeting THIS wingman → evade + flare ---
        if (w.evadeT <= 0) for (const r of (G.rockets || [])) {
          if (r.owner === 'enemy' && r.homing && r.target === w && r.life > 0) {
            if (Math.hypot(r.pos.x - w.pos.x, r.pos.y - w.pos.y, r.pos.z - w.pos.z) < 170) { w.evadeT = 1.1; w.evadeDir = (w.slot % 2 ? 1 : -1) * (Math.random() < 0.3 ? -1 : 1); break; }
          }
        }
        if (w.evadeT > 0 && w.flareCd <= 0 && w.flares > 0) {
          w.flares--; w.flareCd = 5.5; let broken = 0;
          for (const r of (G.rockets || [])) if (r.owner === 'enemy' && r.homing && r.target === w && Math.hypot(r.pos.x - w.pos.x, r.pos.y - w.pos.y, r.pos.z - w.pos.z) < 125) { r.homing = false; r.lostLock = true; broken++; }
          try { FX.flash({ x: w.pos.x, y: w.pos.y, z: w.pos.z }, 70, 0.18, 0xffd27a); } catch (er) { }
          if (broken && G.runTime - this._lastWmToastT > 4.2) { this._lastWmToastT = G.runTime; BP.toast && BP.toast(`僚机 ${w.slot + 1} 自主释放干扰弹 · 摆脱来袭导弹`, 'good', 2000); }
        }
        // --- ROE target selection: threat-score algorithm (no aim-bot, only scored priorities) ---
        let target = null;
        if (!onGround && this.contacts.length) {
          let best = null, bs = 1e9;
          for (const e of this.contacts) {
            if (!e.alive || !e._aw) continue;
            const d = Math.hypot(e.pos.x - w.pos.x, e.pos.y - w.pos.y, e.pos.z - w.pos.z);
            if (d > rangeW || d < 14) continue;
            const ae = e._aw;
            if (roeKey === 'focus' && e !== focusTgt) continue;
            const dP = Math.hypot(e.pos.x - px, e.pos.z - pz);
            if (roeKey === 'escort') { if (!(dP < 175 || e === focusTgt || (ae.evadeT > 0 && dP < 260)) || d > 320) continue; }
            let sc = d;
            if (e === focusTgt) sc *= 0.30;
            if (e === this.awacsMark) sc *= 0.72;
            if (roeKey === 'auto') {
              if (ae.isStrike && !ae.strikeDone) sc *= Math.hypot(e.pos.x + 26, e.pos.z + 46) < 210 ? 0.22 : 0.42;
              if (ae.isHunter && this.vip && this.vip.alive) sc *= 0.42;
              if (dP < 205) sc *= 0.55;
              if (e.hp / Math.max(1, e.maxHp) < 0.35) sc *= 0.72;
              if (ae.isAwacs) sc *= 0.55; if (ae.boss) sc *= 0.78;
            } else if (roeKey === 'escort') { sc = dP * 0.8 + d * 0.2; }
            else if (roeKey === 'hunt') { if (ae.isAwacs) sc *= 0.32; if (ae.isHunter) sc *= 0.48; if (e.hp / Math.max(1, e.maxHp) < 0.4) sc *= 0.55; if (ae.boss) sc *= 0.8; }
            if (sc < bs) { bs = sc; best = e; }
          }
          target = best;
          if (target && w.ammo > 0 && w.cd <= 0 && w.evadeT <= 0) {
            w.ammo--; w.cd = rand(2.5, 3.5) * (roeKey === 'escort' ? 1.25 : 1) * (w._cdMul || 1);
            const m = { x: w.pos.x, y: w.pos.y - 0.1, z: w.pos.z };
            const d = Math.hypot(target.pos.x - w.pos.x, target.pos.y - w.pos.y, target.pos.z - w.pos.z) || 1;
            const spd = w.mslSpd || 98, lead = d / spd * 0.5;
            let mx = target.pos.x + (target._vx || 0) * lead - m.x, my = target.pos.y + 0.2 - m.y, mz = target.pos.z + (target._vz || 0) * lead - m.z; const ml = Math.hypot(mx, my, mz) || 1;
            BP.Director.fireRocket(m, { x: mx / ml * spd, y: my / ml * spd, z: mz / ml * spd }, { kind: 'wingman', owner: 'player', dmg: (w.quantum ? 270 : 205) * (w._dmgMul || 1), radius: w.quantum ? 5.4 : 4.8, pen: 0.6, gravity: 0.1, speed: spd, homing: true, target, turnRate: (w.mslTurn || 3.1) * (w.quantum ? 1.22 : 1), life: w.quantum ? 9.2 : 7.5, vehicleMul: 1, dualPulse: !!w.quantum, flareResist: w.quantum ? 0.5 : 0, extraDmg: (w.quantum ? 95 : 70) * (w._dmgMul || 1), weapon: { name: `${w.short || (w.modelId === 'mq28' ? 'MQ-28' : 'GJ-11')} 僚机 · ${w.quantum ? '量子' : ''}空空导弹`, pen: 0.6, antiAir: true } });
            try { FX.flash(m, 42, 0.07, w.modelId === 'mq28' ? 0xffc27a : 0x9fdcff); } catch (er) { }
            if (G.runTime - this._lastWmToastT > 6.5) { this._lastWmToastT = G.runTime; BP.toast && BP.toast(`僚机 ${w.slot + 1}「${roeDef.name}」→ ${target.displayName} · 剩余弹 ${w.ammo}`, 'info', 1700); }
          }
        }
        // slow autonomous rearm while no target / on the ground (finite but not dead-ended)
        if ((!target || onGround) && w.ammo < (w.ammoMax || 6) && w.cd <= 0) { w.ammo++; w.cd = 1.8 * (w._cdMul || 1); }
        w.tgt = target;
        // --- movement: formation slot / ROE positioning / evasion ---
        const sl = [[-16, -12], [16, -12], [-28, -24], [28, -24], [0, -34]][w.slot % 5];
        let tx, ty, tz;
        if (onGround) { tx = px + sl[0]; tz = pz + sl[1]; ty = 12; }
        else if (w.evadeT > 0) { tx = px + fx * (sl[1] - 22) + rx * (sl[0] + w.evadeDir * 62); tz = pz + fz * (sl[1] - 22) + rz * (sl[0] + w.evadeDir * 62); ty = py + 2 + Math.sin(G.runTime * 5 + w.slot) * 12; }
        else if (roeKey === 'escort' || !target) { tx = px + fx * sl[1] + rx * sl[0]; tz = pz + fz * sl[1] + rz * sl[0]; ty = py + 5.5; }
        else if (roeKey === 'auto' || roeKey === 'hunt') {
          const td = Math.hypot(target.pos.x - px, target.pos.z - pz);
          const push = roeKey === 'hunt' ? clamp(td * 0.24, 22, 120) : clamp(td * 0.12, 10, 55);
          const fwd = Math.atan2(target.pos.x - px, target.pos.z - pz);
          const tfx = Math.sin(fwd), tfz = Math.cos(fwd), trx = Math.cos(fwd), trz = -Math.sin(fwd);
          const curD = Math.hypot(w.pos.x - px, w.pos.z - pz);
          const offR2 = (w.slot % 2 ? 1 : -1) * (24 + (w.slot > 1 ? 10 : 0)), offF2 = (w.slot > 1 ? -16 : 0);
          if (curD > 185) { tx = px + fx * sl[1] + rx * sl[0]; tz = pz + fz * sl[1] + rz * sl[0]; }
          else if (roeKey === 'hunt') { tx = px + tfx * push + trx * offR2; tz = pz + tfz * push + trz * offR2; }
          else { tx = px + tfx * (push + offF2) + rx * offR2; tz = pz + tfz * (push + offF2) + rz * offR2; }
          ty = py + 5.5 + clamp((target.pos.y - py) * 0.25, -14, 18) + (w.slot > 1 ? -4 : 0);
        } else { // focus: stay on the lead's wing, nose on the shared target
          tx = px + fx * (sl[1] - 4) + rx * sl[0]; tz = pz + fz * (sl[1] - 4) + rz * sl[0]; ty = py + 5.5;
        }
        const ox = w.pos.x, oz = w.pos.z;
        w.pos.x = damp(w.pos.x, tx, 1.6, dt); w.pos.z = damp(w.pos.z, tz, 1.6, dt); w.pos.y = damp(w.pos.y, ty, 1.6, dt);
        w._vx = (w.pos.x - ox) / Math.max(dt, 0.008); w._vz = (w.pos.z - oz) / Math.max(dt, 0.008);
        const vx = tx - w.pos.x, vz = tz - w.pos.z;
        let wantYaw = (Math.abs(vx) + Math.abs(vz) > 1.5) ? Math.atan2(vx, vz) : (jet ? jet.yaw : 0);
        if (target && !onGround && roeKey !== 'escort' && w.evadeT <= 0) { const tdx = target.pos.x - w.pos.x, tdz = target.pos.z - w.pos.z; if (Math.hypot(tdx, tdz) < 320) wantYaw = Math.atan2(tdx, tdz); }
        w.yaw = angleLerp(w.yaw, wantYaw, 1 - Math.exp(-3.5 * dt));
        w.root.position.copy(w.pos); w.root.rotation.order = 'YXZ'; w.root.rotation.set(0, w.yaw, clamp(normAngle(wantYaw - w.yaw) * 1.4, -0.55, 0.55));
      }
    },
    hudExtra(v, p) {
      const alive = this.contacts.filter(e => e.alive).length;
      const m = this.mission || MISSION_DEFS[1];
      const wTxt = this.waveState === 'ready' ? '跑道待命 · 起飞后进入第 1 波' : this.waveState === 'active' ? `第 ${this.wave}/${this.maxWaves || ARENA.maxWaves} 波「${esc(mTitle(m))}」 · 敌机 <b style="color:#ff8a76">${alive}/${this.waveTotal}</b> · 得分 <b>${this.score}</b>` : this.waveState === 'clear' ? `第 ${this.wave} 波清空 · 下一波 ${Math.max(0, 3.4 - this.waveT).toFixed(1)}s` : '';
      const envC = this.currentEnv(), roeC = ROE_DEFS[this.roe || 0];
      const cpC = this.campaignMode ? this.campaignState() : null;
      const campTxt = cpC ? ` · 持久战役 第 ${cpC.day} 作战日 / 制空权 ${cpC.control}% / 威胁 ${campaignThreatOf(cpC)}` : '';
      let extra = `<span style="color:#f0ad2f">制空权 6.0${campTxt}</span> · ${wTxt} · ${tt(envC.name, envC.en)}${envC.bvrMul < 1 ? ' (BVR -' + Math.round((1 - envC.bvrMul) * 100) + '%)' : ''} · 僚机 <b style="color:#63ff9a">${tt(roeC.name, roeC.en)}</b> [Z] · 自动武器 <b style="color:${v.autoWeapon ? '#63ff9a' : '#9fb2b8'}">${v.autoWeapon ? 'ON' : 'OFF'}</b>[G] · 自动防御 <b style="color:${v.autoDef ? '#63ff9a' : '#9fb2b8'}">${v.autoDef ? 'ON' : 'OFF'}</b>[H] · 加力燃料 <b style="color:${(v.abFuel ?? 1) < 0.25 ? '#ff8a76' : '#63e5ea'}">${Math.round((v.abFuel ?? 1) * 100)}%</b>`;
      if ((!this.campaignMode && this.wave === 1) || this.baseHp < 100 || (this.mission && this.mission.mode === 'intercept')) extra += ` · 基地完整度 <b style="color:${this.baseHp < 100 ? '#ff8a76' : '#63ff9a'}">${Math.round(this.baseHp)}%</b>`;
      if (this.vip) extra += ` · VIP ${esc(this.vip.short || '空警-500')} <b style="color:${this.vip.alive ? '#63e5ea' : '#ff8a76'}">${this.vip.alive ? Math.round(this.vip.hp / this.vip.maxHp * 100) + '%' : '已损失'}</b>`;
      { const sa = (this.sams || []).filter(sm => sm.alive).length; if (sa) extra += ` · SAM 阵地 <b style="color:#ff8a76">${sa}</b> 部 <b style="color:#ffb45a">[N] ARM ×${v ? (v.armAmmo == null ? 3 : v.armAmmo) : 0}</b>`; }
      if (this.datalinkUp) extra += ' · <b style="color:#ff8a76">敌数据链 ONLINE</b>';
      if (this.datalinkDownT > 0) extra += ` · <b style="color:#63ff9a">敌数据链瘫痪 ${this.datalinkDownT.toFixed(1)}s</b>`;
      if (this.hasSatEW()) extra += ` · 卫星电子战 [R] <b style="color:${this.ewT > 0 ? '#63ff9a' : this.ewCd > 0 ? '#9fb2b8' : '#f0ad2f'}">${this.ewT > 0 ? '压制中 ' + this.ewT.toFixed(1) + 's' : this.ewCd > 0 ? '冷却 ' + this.ewCd.toFixed(1) + 's' : '就绪'}</b>`;
      let sup = '';
      if (this.awacs) sup += `${this.awacs.gen7 ? '七代预警机' : '预警机'} ${esc(this.awacs.short)} <b style="color:${this.awacs.alive ? '#63e5ea' : '#ff8a76'}">${this.awacs.alive ? (this.awacs.gen7 ? '量子数据链 ON · 锁定×' + this.awacsLockMul(null).toFixed(2) + ' / 引导×0.66 · BVR+15%' : '数据链 ON · 锁定×' + this.awacsLockMul(null).toFixed(2) + ' / 引导×0.78') : '离线 · 雷达/锁定支援中断'}</b>`;
      if (this.airAllies && this.airAllies.length) sup += ` · 友机 <b style="color:${this.aliveAirAllies() ? '#8fd8ff' : '#ff8a76'}">${this.aliveAirAllies()}/${this.airAllies.length}</b> 中距拦截`;
      if (this.wingmen && this.wingmen.length) sup += ` · 蜂群锁定 <b style="color:#63ff9a">×${this.wingLinkLockMul().toFixed(2)}</b> · [X]齐射 <b style="color:${this.wingStrikeCd > 0 ? '#9fb2b8' : '#f0ad2f'}">${this.wingStrikeCd > 0 ? '冷却 ' + this.wingStrikeCd.toFixed(1) + 's' : '就绪'}</b>`;
      return `<span style="font-size:11px">${extra}</span>${sup ? '<br><span style="font-size:11px">' + sup + '</span>' : ''}`;
    },
    update(dt) {
      if (!this.active || this.ending) return;
      const p = G.player, v = p && p.vehicleRef;
      if (!p) return;
      if (v && v.type === 'jet' && v.awManualTarget && !v.awManualTarget.alive) v.awManualTarget = null;
      this.time += dt;
      this.ewCd = Math.max(0, this.ewCd - dt); this.ewT = Math.max(0, this.ewT - dt);
      this.wingStrikeCd = Math.max(0, (this.wingStrikeCd || 0) - dt);
      this.lockDebuffT = Math.max(0, this.lockDebuffT - dt); this.datalinkDownT = Math.max(0, this.datalinkDownT - dt);
      // satellite EW (R)
      if (this.hasSatEW() && BP.Input && BP.Input.justKeys && BP.Input.justKeys.has('KeyR') && v && v.type === 'jet') {
        BP.Input.justKeys.delete('KeyR');
        if (this.ewCd <= 0) {
          const tm = this.techMods();
          this.ewCd = tm.ewCd; this.ewT = tm.ewDur;
          let broken = 0;
          for (const r of (G.rockets || [])) if (r.owner === 'enemy' && r.homing && !r.target?.isAwVip) { r.homing = false; r.lostLock = true; r._ew = true; broken++; }
          for (const e of this.contacts) if (e.alive && e._aw) { e._aw.missileCd = Math.max(e._aw.missileCd, 8.5); e._ewJammed = true; e.aimCharge = 0; }
          const awS = this.ensureSave(); if (awS) awS.ewUses = (awS.ewUses || 0) + 1;
          BP.toast && BP.toast(`卫星电子战启动 · 宽频压制 ${tm.ewDur}s · 敌方雷达/导弹制导瘫痪${broken ? ' · 已摆脱 ' + broken + ' 枚来袭导弹' : ''}`, 'good', 3200);
          BP.radio && BP.radio('ORBITAL EW', '天基电子战平台：宽频噪声注入已覆盖空域，敌机数据链与导弹导引头失效。', 3200);
          try { AudioSys.radio && AudioSys.radio(); FX.flash({ x: v.pos.x, y: v.pos.y, z: v.pos.z }, 180, 0.3, 0x63e5ea); } catch (er) { }
        } else BP.toast && BP.toast(`卫星电子战冷却中 ${this.ewCd.toFixed(1)}s`, 'warn', 1200);
      }
      if (this.ewT <= 0) { if (this._wasJammed) { this._wasJammed = false; for (const e of this.contacts) e._ewJammed = false; } } else this._wasJammed = true;
      // sky clouds drift
      if (this.skyGroup && this.skyGroup.visible) for (const sp of this.skyGroup.children) { sp.position.x += sp.userData.vx * dt; if (sp.position.x > 1180) sp.position.x = -1180; }
      const jet = v && v.type === 'jet' && v.alive ? v : null;
      // v0.22 — 7th-gen directed-energy point defence: auto-burns incoming missiles
      if (jet && jet.aircraft && BP.AirDims && BP.AirDims.hasTrait && BP.AirDims.hasTrait(jet.aircraft, 'directedEnergy')) {
        jet._deCd = Math.max(0, (jet._deCd == null ? 0 : jet._deCd) - dt);
        if (jet._deCd <= 0) {
          const dm = BP.AirDims.modsOf(jet.aircraft);
          const rad = dm.deRadius || 240;
          for (const r of (G.rockets || [])) {
            if (r.owner !== 'enemy' || !r.homing) continue;
            const dd = Math.hypot(r.pos.x - jet.pos.x, r.pos.y - jet.pos.y, r.pos.z - jet.pos.z);
            if (dd <= rad) {
              r.homing = false; r.lostLock = true; r._de = true;
              try { FX.flash(r.pos, 70, 0.12, 0x7ffcff); FX.sparkBurst(r.pos, { x: 0, y: 1, z: 0 }, 12, 0x9ff6ff, 8, 0.08, 7, 0.5); } catch (e) { }
              jet._deCd = dm.deCd || 2.8;
              if (G.runTime - (this._deToastT || -99) > 1.2) { this._deToastT = G.runTime; BP.toast && BP.toast(`机载定向能反导拦截成功 · 来袭导弹导引头烧毁（半径 ${Math.round(rad)}m · 冷却 ${(dm.deCd || 2.8).toFixed(1)}s）`, 'good', 2200); }
              if (G.stats) G.stats.deIntercepts = (G.stats.deIntercepts || 0) + 1;
              break;
            }
          }
        }
      }
      this.updateVip(dt);
      this.updateSupportAWACS(dt);
      this.updateWingmen(dt, jet);
      this.updateFighterFlight(dt, jet);
      this.updateSams(dt, jet);
      this.updateArms(dt);
      // contacts: phase triggers, kills, AWACS
      let aliveCount = 0, aliveAwacs = false, bossAlive = false;
      for (const e of this.contacts) {
        if (e.alive) {
          aliveCount++; const aw = e._aw; if (aw.isAwacs) aliveAwacs = true;
          if (aw.boss) {
            bossAlive = true; const frac = e.hp / Math.max(1, e.maxHp);
            if (aw.phase < 1 && frac <= 0.66) {
              aw.phase = 1;
              const pDMb = (G.player && G.player.vehicleRef && G.player.vehicleRef.aircraft && BP.AirDims) ? BP.AirDims.modsOf(G.player.vehicleRef.aircraft) : null;
              this.lockDebuffT = 8 * (pDMb ? pDMb.debuffMul : 1); aw.missileCd = Math.max(aw.missileCd, 1.4);
              BP.toast && BP.toast(`F-47 释放机载宽频干扰 · 我方雷达锁定速度下降 50%（${this.lockDebuffT.toFixed(1)}s，受本机电子战抗性影响）并释放增援！`, 'danger', 3400);
              BP.radio && BP.radio('AEGIS-7 CIC', '告警：六代机电子战吊舱全功率开机——缩短交战距离，用 Q 近距弹和机炮解决它！', 3400);
              try { AudioSys.tone && AudioSys.tone(180, 90, 0.5, 0.08, 'sawtooth'); } catch (er) { }
              if (!aw.reinforced) { aw.reinforced = true; this.spawnReinforcements(2); }
            }
            if (aw.phase < 2 && frac <= 0.32) {
              aw.phase = 2; aw.missileCd = Math.min(aw.missileCd, 1.0); aw.breakCd = 1.2;
              BP.toast && BP.toast('F-47 进入狂暴机动！推力和盘旋率大幅提升——小心它的反咬！', 'danger', 3200);
              BP.radio && BP.radio('AEGIS-7 CIC', '六代机在垂死挣扎！保持能量，抓它转弯后的破绽！', 2800);
            }
          }
        } else if (!e._awCounted) {
          e._awCounted = true; this.kills++; this.waveKilled++;
          const gain = e._aw ? e._aw.score : 500; this.score += gain;
          const playerKill = e.lastHitInfo && (e.lastHitInfo.byPlayer || e.lastHitInfo.source === 'player');
          try { BP.uiKillFeed && BP.uiKillFeed(e.displayName, e.lastHitInfo && e.lastHitInfo.weaponName || '空对空导弹', false, playerKill ? 'weapon' : 'ally'); } catch (er) { }
          if (e._aw && e._aw.isAwacs) { BP.toast && BP.toast('E-7A 预警机击落！敌方数据链中断 10 秒，后续导弹更慢更散', 'good', 3600); BP.radio && BP.radio('AEGIS-7 CIC', '干得漂亮！E-7A 预警机已击落，敌机数据链失去空中节点。', 3000); this.score += 800; }
          else if (e._aw && e._aw.boss) { BP.toast && BP.toast('ACE F-47 六代机击落！西方联合航空队失去领队', 'good', 3600); this.score += 1500; }
          else if (e._aw && e._aw.ace) { BP.toast && BP.toast(`${e.displayName} 王牌击落 · +${gain} 分`, 'good', 2400); }
          else { BP.toast && BP.toast(`${e.displayName} 击落 · +${gain} 分`, 'good', 1800); }
          try { AudioSys.objective && AudioSys.objective(); } catch (er) { }
          // wave 1 clean intercept bonus (killed before release)
          if (this.mission && this.mission.mode === 'intercept' && e._aw && e._aw.isStrike && !e._aw.strikeDone) { this.score += 150; }
        }
      }
      if (aliveAwacs) this._hadAwacs = true;
      if (this.datalinkUp && !aliveAwacs && this._hadAwacs) {
        this._hadAwacs = false; this.datalinkDownT = 10;
        BP.toast && BP.toast('敌数据链瘫痪 10 秒！剩余敌机导弹装填变慢、制导精度下降', 'good', 3000);
      }
      this.datalinkUp = aliveAwacs;
      // boss down → remaining escorts scatter
      if (this.mission && this.mission.mode === 'boss' && this.waveTotal > 0 && !bossAlive && !this._bossDown) {
        this._bossDown = true; let fled = 0;
        for (const e of this.contacts) { if (e.alive && !(e._aw && e._aw.boss)) { e.alive = false; e._awCounted = true; if (e._aw) e._aw._fled = true; if (e.group) e.group.visible = false; fled++; } }
        if (fled) { BP.toast && BP.toast(`F-47 长机被击落 · 残余 ${fled} 架敌机脱离空域`, 'good', 3000); this.score += 600; }
        aliveCount = 0;
      }
      // wave state machine
      if (this.waveState === 'ready') {
        this.waveT += dt;
        if ((jet && jet.airState === 'air') || this.waveT > 10) this.spawnWave(1);
      } else if (this.waveState === 'active') {
        if (this._baseDestroyedPending) { this._baseDestroyedPending = false; this.finish(false, 'base_destroyed'); return; }
        if (aliveCount === 0 && this.aliveSams() === 0 && this.waveTotal > 0) {
          this.waveState = 'clear'; this.waveT = 0;
          let bonus = 300 * this.wave + (jet ? Math.round(jet.hp / Math.max(1, jet.maxHp) * 200) : 0); let bTxt = '';
          const mMode = this.mission && this.mission.mode;
          if (mMode === 'intercept' && this.baseHp >= 100) { bonus += 700; bTxt += ' · 无伤拦截 +700'; }
          if (mMode === 'escort' && this.vip && this.vip.alive) { bonus += 1200 + Math.round(this.vip.hp / this.vip.maxHp * 600); bTxt += ' · 护航成功'; }
          else if (mMode === 'escort' && this.vipLost) bTxt += ' · 空警-500 已损失';
          if (mMode === 'awacs') bonus += 400;
          if (mMode === 'boss') bonus += 1200;
          if (mMode === 'sead') bonus += 500 + 250 * (this.samsKilled || 0);
          this.score += bonus;
          BP.toast && BP.toast(`第 ${this.wave} 波「${mTitle(this.mission || MISSION_DEFS[this.wave])}」完成 · 波次奖励 +${bonus} 分${bTxt}`, 'good', 3000);
          if (this.wave >= this.maxWaves) { this.waveState = 'winwait'; this.waveT = 0; }
        }
      } else if (this.waveState === 'clear') {
        this.waveT += dt;
        if (this.waveT > 3.4) this.spawnWave(this.wave + 1);
      } else if (this.waveState === 'winwait') {
        this.waveT += dt;
        if (this.waveT > 2.0) { this.finish(true, 'win'); return; }
      }
      // HUD audio cues (lock tone, missile warning)
      if (this.waveState !== 'ready') {
        let incomingN = 0;
        for (const r of (G.rockets || [])) if (r.owner === 'enemy' && r.homing && r.life > 0 && Math.hypot(r.pos.x - (v ? v.pos.x : 0), r.pos.y - (v ? v.pos.y : 0), r.pos.z - (v ? v.pos.z : 0)) < 160) incomingN++;
        if (incomingN && G.runTime - this._warnToneT > (v && v.lockWarn ? 0.42 : 0.75)) {
          this._warnToneT = G.runTime; try { AudioSys.tone && AudioSys.tone(1240, 1240, 0.065, 0.055, 'square'); AudioSys.tone && AudioSys.tone(930, 930, 0.065, 0.045, 'square', 0, 0.11); } catch (er) { }
        }
      }
      // objectives feed
      try {
        const D = BP.Director; const m = this.mission || MISSION_DEFS[this.wave] || MISSION_DEFS[1];
        if (D) {
          if (this.waveState === 'ready') { D.stage.title = '制空权 6.0 · 跑道滑跑起飞'; D.detail = `W 加满油门，达到 ${Math.round((jet ? jet.aircraft.takeoff : 30) * 3.6)} km/h 自动抬轮离地（附近在空：预警机 ${this.awacs ? this.awacs.short : '—'} + 2 架友军护航机）；起飞后进入第 1 波「${mTitle(m)}」`; D.prompt = 'AEGIS-7 跑道 · 滑跑中'; D.progress = clamp((jet ? (jet.speedCur || 0) / (jet.aircraft.takeoff || 30) : 0), 0, 1); }
          else if (this.waveState === 'active') {
            D.stage.title = `制空权 6.0 · 第 ${this.wave}/${this.maxWaves} 波 · ${mTitle(m)}`; D.detail = `${mBrief(m)}`; D.prompt = jet && jet.airState === 'ground' ? '整备完成 · 按 W 重启发动机再次起飞 · B 牵引回起飞位' : (jet && jet.lockWarn ? '⚠ 导弹告警 · C 放干扰弹 + 大过载规避' : (this.vip && this.vip.alive ? `保护 ${this.vip.short || '空警-500'} · 优先击落 HUNTER` : '右键锁定 · E 超远程弹 · X 蜂群齐射 · Q 近距弹 · 左键机炮 · V/B 切目标 · Z 僚机 ROE')); D.progress = this.waveTotal ? clamp(this.waveKilled / this.waveTotal, 0, 1) : 0;
          } else if (this.waveState === 'clear') { D.stage.title = `第 ${this.wave} 波「${mTitle(m)}」完成`; D.detail = '空域暂时净空，下一波正在接近…按 F 可进入自动降落整备'; D.prompt = '保持警戒'; D.progress = 1; }
          else if (this.waveState === 'winwait') { D.stage.title = this.campaignMode ? `制空权 6.0 · 本架次 ${this.maxWaves} 阶段完成` : '制空权 6.0 · 全部 6 阶段完成'; D.detail = this.campaignMode ? '本架次所有阶段完成，正在结算战区态势与战报…' : '六波不同任务全部达成，正在汇总战报…'; D.prompt = ''; D.progress = 1; }
        }
      } catch (er) { }
      AirHud.render(dt, this);
      const down = !jet || !v || (v.hp <= 0) || p.dead;
      if (down) { this.finish(false, p.dead ? 'killed' : 'jet_lost'); return; }
    },
    finish(win, reason) {
      if (this.ending) return;
      if (!this.active) { this.ending = false; return; }
      this.ending = true;
      const p = G.player, v = p && p.vehicleRef; const A = BP.AIRCRAFT[this.aircraftId] || BP.AIRCRAFT.j20;
      const aw = this.ensureSave() || BP.defaultAirwing();
      let hpFrac = 0; try { hpFrac = v ? clamp(v.hp / Math.max(1, v.maxHp), 0, 1) : 0; } catch (e) { }
      const isCampaign = !!this.campaignMode;
      const maxW = this.maxWaves || (isCampaign && this.campaignPlan ? this.campaignPlan.length : ARENA.maxWaves);
      const wavesCleared = win ? maxW : Math.min(maxW, Math.max(0, this.wave - 1) + (this.waveState === 'clear' || this.waveState === 'winwait' ? 1 : 0));
      const score = Math.max(0, Math.round(this.score));
      const xpGain = Math.round(score / 34 + (win ? 160 : 0) + wavesCleared * 12);
      const partsGain = Math.round(score / 120 + (win ? 30 : 6) + wavesCleared * 3);
      aw.xp = (aw.xp || 0) + xpGain; aw.parts = (aw.parts || 0) + partsGain;
      aw.kills = (aw.kills || 0) + this.kills; aw.sorties = (aw.sorties || 0) + 1; if (win) aw.wins = (aw.wins || 0) + 1;
      aw.bestWave = Math.max(aw.bestWave || 0, wavesCleared); aw.score = Math.max(aw.score || 0, score);
      const prevHull = aw.hull[this.aircraftId] == null ? 100 : aw.hull[this.aircraftId];
      let wear = win ? Math.round(6 + (1 - hpFrac) * 40) : (reason === 'abort' ? 12 : Math.round(26 + (1 - hpFrac) * 22));
      if (this.isResearched('stealth_maint')) wear = Math.round(wear * 0.7);
      wear = Math.round(wear * (this.techMods().wearMul || 1));
      { const wAD = (BP.AirDims && A) ? BP.AirDims.modsOf(A) : null; if (wAD) wear = Math.round(wear * wAD.wearMul); }
      aw.hull[this.aircraftId] = clamp(Math.round(prevHull - wear), 12, 100);
      const objOkPre = this.baseHp >= 100 && !this.vipLost;
      const sThreshold = isCampaign ? Math.max(8000, Math.round(14500 * maxW / 6)) : 14500;
      let rating = win ? ((hpFrac >= 0.5 && score >= sThreshold && objOkPre) ? 'S' : (hpFrac >= 0.25 ? 'A' : 'B')) : (isCampaign ? (wavesCleared >= maxW - 1 ? 'B' : wavesCleared >= Math.max(1, Math.floor(maxW / 2)) ? 'C' : 'D') : (wavesCleared >= 4 ? 'B' : wavesCleared >= 2 ? 'C' : 'D'));
      if (win && rating === 'S' && !objOkPre) rating = 'A';
      // v0.21 ENDURING CAMPAIGN state transition: persistent theater, never a hard dead-end.
      let campaignInfo = null, repairBill = 0;
      if (isCampaign) {
        const cp = aw.campaign = normalizeCampaign(aw.campaign);
        const prevControl = cp.control, prevMorale = cp.enemyMorale, prevCycle = cp.cycle;
        const modeTitle = this.mission ? mTitle(this.mission) : '制空作战';
        cp.sortie += 1;
        const delta = win ? (6 + (rating === 'S' ? 5 : rating === 'A' ? 3 : 0) + (this.baseHp >= 100 ? 2 : 0) + (this.vip && this.vip.alive ? 1 : 0)) : -(4 + (this.baseHp <= 0 ? 5 : 0));
        cp.control = clamp(cp.control + delta, 0, 100);
        if (win) { cp.enemyMorale = clamp(cp.enemyMorale - (rating === 'S' ? 12 : 8), 0, 100); cp.streak = (cp.streak || 0) + 1; cp.bestStreak = Math.max(cp.bestStreak || 0, cp.streak); }
        else { cp.enemyMorale = clamp(cp.enemyMorale + (reason === 'abort' ? 3 : 7), 0, 100); cp.streak = 0; }
        cp.wingXp = (cp.wingXp || 0) + (win ? (rating === 'S' ? 45 : rating === 'A' ? 35 : 25) : 8);
        const newLv = clamp(1 + Math.floor(cp.wingXp / 100), 1, 10); cp.wingLevel = Math.max(cp.wingLevel || 1, newLv);
        repairBill = Math.round((100 - this.baseHp) * 0.12);
        if (repairBill > 0) aw.parts = Math.max(0, aw.parts - repairBill);
        let cycleNote = '';
        if (cp.control >= 100) { cp.cycle += 1; cp.control = 45; cp.enemyMorale = 65; cycleNote = tt('战区制空权已达 100%——敌方重组防线，进入下一周期，威胁等级继续上升！', 'AIR CONTROL REACHED 100% — the enemy reconstitutes its line; the next cycle begins at higher threat.'); }
        else if (cp.control <= 0) { cp.control = 12; cycleNote = tt('制空权跌至 0%——我方退守 AEGIS-7 最后防线，下一架次将遭到反扑。', 'AIR CONTROL HIT 0% — fall back to the AEGIS-7 last line; expect a counter-push next sortie.'); }
        cp.day = 1 + Math.floor(cp.sortie / 2);
        cp.threat = campaignThreatOf(cp);
        const rec = { sortie: cp.sortie, day: cp.day, win, rating, score, title: modeTitle, delta: cp.control - prevControl, threat: cp.threat, cycle: cp.cycle };
        cp.log.push(rec); if (cp.log.length > 6) cp.log = cp.log.slice(-6);
        campaignInfo = { sortie: cp.sortie, day: cp.day, cycle: cp.cycle, control: cp.control, prevControl, controlDelta: cp.control - prevControl, enemyMorale: cp.enemyMorale, streak: cp.streak, bestStreak: cp.bestStreak, threat: cp.threat, wingLevel: cp.wingLevel, wingXp: cp.wingXp, cycleNote, repairBill, modeTitle };
      }
      try { BP.saveNow && BP.saveNow(); } catch (e) { }
      this.active = false; this.ending = false;
      G.airWarActive = false; G.airWar = false;
      this.clearWingmen(); this.clearAirAllies(); this.clearEnemies(); this.clearVip(); this.clearAwacs(); this.clearSams();
      try { AirHud.hide(); } catch (e) { }
      this.restoreEnvironment();
      try { if (BP.hideJetLaser) BP.hideJetLaser(); } catch (e) { }
      try { if (p && p.vehicleRef && BP.VehicleSys) BP.VehicleSys.forceExit(p, true); } catch (e) { }
      try { BP.VehicleSys && BP.VehicleSys.clear && BP.VehicleSys.clear(); } catch (e) { }
      try { BP.Director.reset(); } catch (e) { }
      try { BP.Bases && BP.Bases.hideBanner && BP.Bases.hideBanner(); } catch (e) { }
      try { if (G.rockets) G.rockets.length = 0; if (G.smokes) G.smokes.length = 0; } catch (e) { }
      try { if (p) { p.dead = false; p.vehicleRef = null; p.onGround = true; p.hp = Math.max(60, p.hp); p.pos.set(-31, (BP.spawnFloorAt ? BP.spawnFloorAt(-31, -27) : 0.05) + 0.02, -27); p.vel.set(0, 0, 0); p.yaw = Math.PI; p.pitch = 0.02; if (p.viewRoot) p.viewRoot.visible = true; if (p.updateCamera) p.updateCamera(0.016, true); } } catch (e) { }
      try { BP.setHudVisible && BP.setHudVisible(false); } catch (e) { }
      try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { }
      try { BP.Input && BP.Input.clear && BP.Input.clear(); } catch (e) { }
      try { const t = document.getElementById('toast'); if (t) t.className = 'toast'; const rd = document.getElementById('radio'); if (rd) rd.classList.remove('show'); const kf = document.getElementById('killfeed'); if (kf) kf.innerHTML = ''; const dl = document.getElementById('dmgLayer'); if (dl) dl.innerHTML = ''; } catch (e) { }
      G.missionDef = null; G.mode = 'results'; G._suppressBaseToastUntil = performance.now() + 5000;
      const objOk = objOkPre;
      const result = {
        win, reason, aircraftId: this.aircraftId, aircraftName: A.name, aircraftEn: A.en, kills: this.kills, wavesCleared, wavesTotal: maxW, score, time: this.time,
        campaignMode: isCampaign, campaign: campaignInfo, baseRepairBill: repairBill,
        xpGain, partsGain, hullBefore: prevHull, hullAfter: aw.hull[this.aircraftId], hullWear: wear, rating, hpFrac, wingmenUsed: this.wingmanCount(this.aircraftId),
        baseHp: this.baseHp, vipLost: this.vipLost, objectivesOk: objOk,
        xpTotal: aw.xp, partsTotal: aw.parts, nextAircraft: A.id, repairedCost: this.repairCost(this.aircraftId), satEW: this.hasSatEW(), stabilityKit: this.hasFlightStabilityUpgrade()
      };
      this.lastResult = result; G.airWarResult = result;
      if (BP.showAirWarResult) BP.showAirWarResult(result); else this.renderResult(result);
      return result;
    },
    abort() { if (this.active) { this.active = false; this.ending = false; G.airWarActive = false; G.airWar = false; try { if (BP.hideJetLaser) BP.hideJetLaser(); } catch (e) { } this.clearWingmen(); this.clearAirAllies(); this.clearEnemies(); this.clearVip(); this.clearAwacs(); this.clearSams(); try { AirHud.hide(); } catch (e) { } this.restoreEnvironment(); if (this.skyGroup) this.skyGroup.visible = false; } },
    // QA helpers
    qaStart(id) { return this.start(id || 'j20'); },
    qaSkipTakeoff() {
      const p = G.player, v = p && p.vehicleRef; if (!v || v.type !== 'jet') return false;
      v.airState = 'air'; v.pos.set(-26, 140, -180); v.yaw = Math.PI; p.yaw = 0; v.speedCur = v.aircraft.cruise; v.velX = 0; v.velZ = -v.speedCur; v.velY = 0; v.throttle = 0.5; p.pitch = 0; this.waveT = 99; return true;
    },
    qaSpawnWave(n) { if (this.active) { this.clearEnemies(); this.spawnWave(n); return true; } return false; },
    qaSpawnSead(threat) {
      if (!this.active) return false;
      this.clearEnemies(); this.clearSams();
      const cp = this.campaignMode ? this.campaignState() : defaultCampaignState();
      const entry = makeCampaignWave('sead', 2, 1, 1, threat || 2, cp);
      this.spawnWave(1, entry);
      return true;
    },
    qaDestroySams() { let n = 0; for (const sm of (this.sams || [])) if (sm.alive) { this.destroySam(sm); n++; } return n; },
    qaKillAll() { for (const e of this.contacts) if (e.alive) { try { e.takeDamage(999999, 'chest', { sourceType: 'player', weapon: { name: 'QA', pen: 0.9, antiAir: true } }); } catch (er) { } } return this.contacts.length; },
    qaState() {
      return { active: this.active, wave: this.wave, waveState: this.waveState, waveKilled: this.waveKilled, waveTotal: this.waveTotal, kills: this.kills, score: this.score, baseHp: this.baseHp,
        vip: this.vip ? { alive: this.vip.alive, hp: Math.round(this.vip.hp), max: this.vip.maxHp } : null, vipLost: this.vipLost, datalinkUp: this.datalinkUp, datalinkDownT: this.datalinkDownT, lockDebuffT: this.lockDebuffT,
        contactsAlive: this.contacts.filter(e => e.alive).length, wingmen: this.wingmen.length, wingmenAlive: this.wingmen.filter(w => w.alive).length,
        awacs: this.awacs ? { alive: this.awacs.alive, hp: Math.round(this.awacs.hp), max: this.awacs.maxHp, short: this.awacs.short, model: this.awacs.modelId } : null,
        awacsMark: this.awacsMark && this.awacsMark.alive ? this.awacsMark.displayName : null, awacsOnline: this.awacsOnline(), awacsGen7: this.isAwacs7(), awacsBvrRangeMul: this.awacsBvrRangeMul(), awacsLockWarnRadius: this.awacsLockWarnRadius(), awacsSensorMul: this.awacsSensorMul(),
        airAllies: (this.airAllies || []).map(a => ({ short: a.short, alive: a.alive, hp: Math.round(a.hp), max: a.maxHp, ammo: a.ammo, tgt: a.tgt ? a.tgt.displayName : null })),
        wingStrikeCd: +(this.wingStrikeCd || 0).toFixed(2), wingLinkLockMul: +this.wingLinkLockMul().toFixed(3), awacsLockMul: +this.awacsLockMul(null).toFixed(3),
        ewT: this.ewT, ewCd: this.ewCd, time: this.time,
        roe: ROE_DEFS[this.roe || 0].key, envWave: this.envWave, envTheme: this.currentEnv().theme, bvrMul: this.weatherBvrMul(), mapOpen: !!this.mapOpen,
        sams: (this.sams || []).map(sm => ({ id: sm.id, name: sm.name, alive: sm.alive, hp: Math.round(sm.hp), max: sm.maxHp, x: sm.x, z: sm.z, fireCd: +(sm.fireCd || 0).toFixed(2), lastFireT: sm.lastFireT })),
        samsAlive: this.aliveSams(), samsKilled: this.samsKilled || 0, arms: (this.arms || []).length,
        wingAmmo: this.wingmen.map(w => w.ammo), wingFlares: this.wingmen.map(w => w.flares), wingTargets: this.wingmen.map(w => w.tgt ? w.tgt.displayName : null),
        jet: G.player && G.player.vehicleRef && G.player.vehicleRef.type === 'jet' ? { airState: G.player.vehicleRef.airState, spd: G.player.vehicleRef.speedCur, pos: G.player.vehicleRef.pos.toArray(), hp: G.player.vehicleRef.hp, ammo: G.player.vehicleRef.ammo, bvr: G.player.vehicleRef.secAmmo, wvr: G.player.vehicleRef.wvrAmmo, heavy: G.player.vehicleRef.heavyAmmo, abFuel: G.player.vehicleRef.abFuel, autoWeapon: !!G.player.vehicleRef.autoWeapon, autoDef: !!G.player.vehicleRef.autoDef, camZoom: G.player.vehicleRef.camZoom || 0, manual: G.player.vehicleRef.awManualTarget ? G.player.vehicleRef.awManualTarget.displayName : null, armAmmo: G.player.vehicleRef.armAmmo == null ? 3 : G.player.vehicleRef.armAmmo, armCd: +(G.player.vehicleRef.armCd || 0).toFixed(2), breakT: +(G.player.vehicleRef.breakT || 0).toFixed(2), breakCd: +(G.player.vehicleRef.breakCd || 0).toFixed(2), gLoad: +(G.player.vehicleRef.gLoad || 1).toFixed(2), energy: +(G.player.vehicleRef.energy || 0).toFixed(2), laserHeat: +(G.player.vehicleRef.laserHeat || 0).toFixed(1), laserLockout: +(G.player.vehicleRef.laserLockout || 0).toFixed(2), laserOn: !!G.player.vehicleRef.laserOn, aiFlareCd: +(G.player.vehicleRef._aiFlareCd || 0).toFixed(2), rootVisible: G.player.vehicleRef.root ? G.player.vehicleRef.root.visible : true } : null,
        wingModels: this.wingmen.map(w => w.modelId), wingQuantum: this.wingmen.map(w => !!w.quantum), wingAmmoMax: this.wingmen.map(w => w.ammoMax) };
    },
    renderResult(res) {
      const r = res; const ok = r.win; const col = ok ? '#63ff9a' : '#ff7a62'; const c = r.campaign;
      const rows = [
        ...(c ? [[tt('战区态势', 'THEATER STATE'), `${tt('作战日', 'DAY')} ${c.day} · ${tt('第', 'SORTIE')} ${c.sortie} ${tt('架次', '')} · ${tt('周期', 'CYCLE')} ${c.cycle} · ${tt('制空权', 'AIR CONTROL')} <b>${c.control}%</b> (${c.controlDelta >= 0 ? '+' : ''}${c.controlDelta}) · ${tt('敌士气', 'ENEMY MORALE')} ${c.enemyMorale}% · ${tt('威胁', 'THREAT')} ${c.threat} · ${tt('僚机', 'WING')} Lv.${c.wingLevel}`]] : []),
        ...(c && c.repairBill > 0 ? [[tt('跑道抢修扣费', 'RUNWAY REPAIR CHARGE'), `<b style="color:#f0ad2f">-${c.repairBill} ${tt('航空零件', 'AIRFRAME PARTS')}</b>`]] : []),
        [tt('出击机型', 'AIRCRAFT'), `${r.aircraftName} <small>${r.aircraftEn}</small>`],
        [tt('击落敌机', 'KILLS'), `${r.kills} ${tt('架', 'aircraft')}`],
        [tt('完成阶段', 'WAVES CLEARED'), `${r.wavesCleared} / ${r.wavesTotal}`],
        [tt('空战得分', 'SCORE'), `${r.score}`],
        [tt('滞空时间', 'SORTIE TIME'), BP.fmtTime ? BP.fmtTime(r.time) : r.time.toFixed(0) + 's'],
        [tt('基地完整度 / 护航', 'BASE / ESCORT'), `${r.baseHp != null ? r.baseHp + '%' : '—'} · ${r.vipLost ? tt('空警-500 损失', 'KJ-500 LOST') : tt('护航目标完好', 'ESCORT OK')}`],
        [tt('机体耐久', 'AIRFRAME HULL'), `${r.hullBefore}% → <b style="color:${r.hullAfter < 55 ? '#ffb35c' : '#63e5ea'}">${r.hullAfter}%</b> <small>(-${r.hullWear}%)</small>`],
        [tt('研发资源', 'R&D RESOURCES'), `<b style="color:#63e5ea">+${r.xpGain} XP</b> · <b style="color:#f0ad2f">+${r.partsGain} ${tt('航空零件', 'AIRFRAME PARTS')}</b>`]
      ];
      const html = `<div class="aw-result" style="max-width:760px;margin:0 auto;font-family:inherit;color:#eaf6f8">
        <style>${AW_CSS}</style>
        <div class="aw-res-head"><div><div class="aw-kicker">${c ? tt('制空权 6.0 持久战役结算 // AIR SUPREMACY 6.0 CAMPAIGN REPORT', 'AIR SUPREMACY 6.0 // ENDURING CAMPAIGN REPORT') : tt('空战 6.0 结算 // AIR SUPREMACY 6.0 AFTER-ACTION', 'AIR SUPREMACY 6.0 // AFTER-ACTION REPORT')}</div>
          <h2 style="color:${col}">${c ? (ok ? tt('架次完成 · 战区态势推进', 'SORTIE COMPLETE · THEATER SHIFTED') : (r.reason === 'abort' ? tt('架次中止 · 已返航', 'SORTIE ABORTED') : r.reason === 'base_destroyed' ? tt('架次失败 · AEGIS-7 跑道被毁', 'SORTIE FAILED · RUNWAY LOST') : tt('架次失利 · 战机未能返航', 'SORTIE LOST'))) : (ok ? tt('制空权达成 · 六阶段全部完成', 'AIR SUPERIORITY ACHIEVED') : (r.reason === 'abort' ? tt('任务中止 · 已返航', 'SORTIE ABORTED') : r.reason === 'base_destroyed' ? tt('任务失败 · AEGIS-7 跑道被毁', 'SORTIE FAILED · RUNWAY LOST') : tt('出击失利 · 战机未能返航', 'SORTIE LOST')))}</h2>
          <p>${c ? `${tt('第', 'Day')} ${c.day} ${tt('作战日 · 累计第', '·')} ${c.sortie} ${tt('架次', 'sorties')}：${c.modeTitle}。${tt('制空权', 'Air control')} ${c.prevControl}% → <b>${c.control}%</b>（${c.controlDelta >= 0 ? '+' : ''}${c.controlDelta}）· ${tt('敌士气', 'enemy morale')} ${c.enemyMorale}% · ${tt('威胁等级', 'threat')} ${c.threat} · ${tt('僚机老练度', 'wing veterancy')} Lv.${c.wingLevel}。${c.cycleNote || tt('持久战役继续：下一架次将按当前战区态势自动生成 3–5 个阶段。', 'The campaign continues: the next sortie is generated from live theater state.')}` : (ok ? tt('六波不同任务全部达成——反跑道突防拦截、F-35 蜂群、黄昏护航、雷暴王牌、夜间体系破击与破晓六代机决战。', 'All six objective-driven waves cleared: anti-runway raid, F-35 swarm, dusk escort, storm ace duel, night system break and daybreak 6th-gen showdown.') : (r.reason === 'abort' ? tt('已安全返航，部分战果计入档案。', 'Returned safely. Partial results saved.') : r.reason === 'base_destroyed' ? tt('突防机成功投弹摧毁了 AEGIS-7 跑道。下次优先拦截 STRIKE 目标。', 'Strikers destroyed the AEGIS-7 runway. Intercept STRIKE contacts first next time.') : tt('战机损毁。机库可维修并重新整备后再战。', 'Airframe lost. Repair and rearm in the hangar, then fly again.')))}</p></div>
          <div class="aw-grade g-${r.rating}">${r.rating}</div></div>
        <div class="aw-res-grid">${rows.map(x => `<div class="aw-res-row"><span>${x[0]}</span><b>${x[1]}</b></div>`).join('')}</div>
        <div class="aw-res-res"><span>${tt('空战经验池', 'AIRWING XP POOL')} <b>${r.xpTotal}</b></span><span>${tt('航空零件库', 'AIRFRAME PARTS')} <b>${r.partsTotal}</b></span><span>${tt('研发/维修入口', 'R&D / HANGAR')}：${tt('行动中心 › 制空权', 'HUB › AIRWING')}</span></div>
        <div class="aw-res-actions">
          ${c ? `<button class="aw-btn primary" data-action="airwar-campaign-next" data-aircraft="${esc(r.aircraftId)}">${tt('继续战役 · 下一架次', 'CONTINUE CAMPAIGN · NEXT SORTIE')} →</button>` : `<button class="aw-btn primary" data-action="airwar-again" data-aircraft="${esc(r.aircraftId)}">${tt('再次出击', 'FLY AGAIN')} →</button><button class="aw-btn" data-action="airwar-campaign-start" data-aircraft="${esc(r.aircraftId)}">${tt('进入持久战役 · 第 1 架次', 'ENTER ENDURING CAMPAIGN')} →</button>`}
          <button class="aw-btn" data-action="hub-tab" data-tab="airwing">${tt('制空权机库 / 研发 / 维修', 'HANGAR · R&D · REPAIR')}</button>
          <button class="aw-btn" data-action="airwar-menu">${tt('返回主菜单', 'MAIN MENU')}</button>
        </div></div>`;
      const wrap = `<div class="overlay-scroll" style="padding:28px 18px;overflow:auto;max-height:100%">${html}</div>`;
      if (BP.showOverlay) BP.showOverlay('airresult', wrap);
      else { const ov = document.getElementById('overlay'); if (ov) { ov.dataset.mode = 'airresult'; ov.innerHTML = wrap; } }
    }
  };
  BP.AirWar = AirWar;

  // --------------------------------------------------------------------------
  // Styling for the Airwing hub & result card (injected inline; no external CSS)
  // --------------------------------------------------------------------------
  const AW_CSS = `
  .aw-wrap{color:#eaf6f8;font-family:inherit}
  .aw-kicker{font-size:10px;letter-spacing:.16em;color:#63e5ea;font-family:"DejaVu Sans Mono",monospace;margin-bottom:4px}
  .aw-head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:14px;flex-wrap:wrap}
  .aw-head h2{margin:0;font-size:26px;letter-spacing:.02em}
  .aw-head h2 span{font-size:12px;color:#9fb2b8;margin-left:10px;letter-spacing:.12em;font-family:"DejaVu Sans Mono",monospace}
  .aw-head p{margin:6px 0 0;color:#9fb2b8;font-size:12.5px;max-width:700px;line-height:1.6}
  .aw-res-chips{display:flex;gap:8px;flex-wrap:wrap}
  .aw-chip{border:1px solid rgba(99,229,234,.28);background:rgba(10,24,30,.72);padding:7px 12px;border-radius:4px;font-size:11.5px;color:#9fb2b8}
  .aw-chip b{color:#f0ad2f;font-family:"DejaVu Sans Mono",monospace;font-size:14px;margin-left:5px}
  .aw-chip.xp b{color:#63e5ea}
  .aw-layout{display:grid;grid-template-columns:1.08fr .92fr;gap:14px;align-items:start}
  @media(max-width:980px){.aw-layout{grid-template-columns:1fr}}
  .aw-panel{border:1px solid rgba(140,180,190,.18);background:linear-gradient(160deg,rgba(12,24,30,.86),rgba(8,16,21,.78));border-radius:6px;padding:14px 14px 12px;margin-bottom:12px}
  .aw-panel h3{margin:0 0 10px;font-size:13.5px;letter-spacing:.05em;display:flex;align-items:center;justify-content:space-between}
  .aw-panel h3 em{font-style:normal;font-size:10px;color:#9fb2b8;font-family:"DejaVu Sans Mono",monospace;letter-spacing:.12em}
  .aw-factions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  @media(max-width:700px){.aw-factions{grid-template-columns:1fr}}
  .aw-fac{border:1px solid rgba(140,180,190,.14);border-radius:5px;padding:9px;background:rgba(8,15,20,.55)}
  .aw-fac.east{border-top:2px solid #63e5ea}
  .aw-fac.west{border-top:2px solid #ff9b5e}
  .aw-fac-t{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;margin-bottom:7px}
  .aw-fac-t span{font-size:9.5px;color:#9fb2b8;font-family:"DejaVu Sans Mono",monospace;letter-spacing:.08em}
  .aw-jet{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:6px 7px;border-radius:4px;border:1px solid transparent;margin-bottom:5px;background:rgba(255,255,255,.022)}
  .aw-jet.own{cursor:pointer}
  .aw-jet.own:hover{background:rgba(99,229,234,.08)}
  .aw-jet.sel{border-color:rgba(99,229,234,.55);background:rgba(99,229,234,.10)}
  .aw-jet.locked{opacity:.55}
  .aw-jet-b b{display:block;font-size:12.5px;line-height:1.2}
  .aw-jet-b em{font-style:normal;font-size:9.5px;color:#9fb2b8;font-family:"DejaVu Sans Mono",monospace;letter-spacing:.06em}
  .aw-jet-b small{display:block;font-size:10px;color:#7f949b;margin-top:1px}
  .aw-stat{display:flex;gap:3px;margin-top:3px}
  .aw-stat i{display:block;height:3px;width:15px;background:rgba(140,180,190,.18);border-radius:1px}
  .aw-stat i.on{background:#63e5ea}
  .aw-fac.west .aw-stat i.on{background:#ff9b5e}
  .aw-tag{font-size:9.5px;padding:2px 6px;border-radius:3px;border:1px solid rgba(99,229,234,.35);color:#63e5ea;white-space:nowrap;font-family:"DejaVu Sans Mono",monospace}
  .aw-tag.lock{border-color:rgba(159,178,184,.3);color:#9fb2b8}
  .aw-tag.sel{background:rgba(99,229,234,.16)}
  .aw-tag.ace{border-color:rgba(255,155,94,.55);color:#ff9b5e}
  .aw-selected{display:grid;grid-template-columns:1.1fr .9fr;gap:12px}
  @media(max-width:700px){.aw-selected{grid-template-columns:1fr}}
  .aw-sel-title{display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:6px}
  .aw-sel-title b{font-size:16px;display:block}
  .aw-sel-title em{font-style:normal;font-size:10px;color:#9fb2b8;font-family:"DejaVu Sans Mono",monospace}
  .aw-desc{font-size:11.5px;color:#a9bcc2;line-height:1.6;margin:4px 0 8px}
  .aw-tbl{width:100%;border-collapse:collapse;font-size:11px}
  .aw-tbl td{padding:4px 2px;border-bottom:1px dashed rgba(140,180,190,.14);vertical-align:top}
  .aw-tbl td:first-child{color:#8ea3aa;width:40%;font-family:"DejaVu Sans Mono",monospace;font-size:10px;letter-spacing:.03em}
  .aw-tbl td b{color:#eaf6f8;font-family:"DejaVu Sans Mono",monospace;font-weight:600}
  .aw-hull{height:8px;border-radius:2px;background:rgba(140,180,190,.14);overflow:hidden;margin:5px 0 4px}
  .aw-hull i{display:block;height:100%;background:linear-gradient(90deg,#63e5ea,#63ff9a)}
  .aw-hull.low i{background:linear-gradient(90deg,#ff8a5c,#ff5a4a)}
  .aw-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:9px}
  .aw-btn{border:1px solid rgba(140,180,190,.3);background:rgba(15,30,37,.8);color:#eaf6f8;padding:8px 12px;border-radius:4px;font-family:inherit;font-size:12px;cursor:pointer;transition:.15s;letter-spacing:.02em}
  .aw-btn:hover{border-color:#63e5ea;background:rgba(99,229,234,.12)}
  .aw-btn.primary{background:linear-gradient(90deg,#1f7f8a,#2aa7b3);border-color:#63e5ea;color:#031114;font-weight:700}
  .aw-btn.primary:hover{filter:brightness(1.12)}
  .aw-btn.amber{border-color:rgba(240,173,47,.5);color:#f0ad2f}
  .aw-btn:disabled{opacity:.42;cursor:not-allowed}
  .aw-btn.sm{padding:5px 9px;font-size:11px}
  .aw-base{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
  @media(max-width:700px){.aw-base{grid-template-columns:1fr 1fr}}
  .aw-facility{border:1px solid rgba(140,180,190,.14);border-radius:4px;padding:8px;background:rgba(8,15,20,.5)}
  .aw-facility b{display:block;font-size:11.5px;margin-bottom:3px}
  .aw-facility span{font-size:10px;color:#8ea3aa;line-height:1.45;display:block}
  .aw-facility i{font-style:normal;font-size:9.5px;color:#63ff9a;font-family:"DejaVu Sans Mono",monospace}
  .aw-research{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  @media(max-width:700px){.aw-research{grid-template-columns:1fr}}
  .aw-rd{border:1px solid rgba(140,180,190,.16);border-radius:4px;padding:9px;background:rgba(8,15,20,.5);display:flex;flex-direction:column;gap:5px}
  .aw-rd.done{border-color:rgba(99,255,154,.32)}
  .aw-rd.ready{border-color:rgba(240,173,47,.42)}
  .aw-rd-head{grid-column:1/-1;display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-top:6px;padding:4px 2px 2px;border-bottom:1px solid rgba(99,229,234,.22)}
  .aw-rd-head b{font-size:12px;color:#9beef2;letter-spacing:.06em}
  .aw-rd-head em{font-style:normal;font-size:9.5px;color:#8ea3aa;font-family:"DejaVu Sans Mono",monospace}
  .aw-rd-req{font-size:9.5px;color:#ffb35c;line-height:1.4}
  .aw-rd-req.ok{color:#63ff9a}
  .aw-rd b{font-size:12px}
  .aw-rd em{font-style:normal;font-size:9.5px;color:#7f949b;font-family:"DejaVu Sans Mono",monospace}
  .aw-rd p{margin:0;font-size:10.5px;color:#9fb2b8;line-height:1.55;flex:1}
  .aw-rd-f{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:2px}
  .aw-cost{font-size:10px;font-family:"DejaVu Sans Mono",monospace;color:#9fb2b8}
  .aw-cost b{color:#63e5ea;margin-right:5px}.aw-cost i{font-style:normal;color:#f0ad2f}
  .aw-res-head{display:flex;justify-content:space-between;gap:14px;align-items:center;border:1px solid rgba(140,180,190,.2);background:linear-gradient(140deg,rgba(12,26,32,.9),rgba(8,15,20,.85));border-radius:6px;padding:16px 18px;margin-bottom:12px}
  .aw-res-head h2{margin:3px 0 4px;font-size:23px}
  .aw-res-head p{margin:0;color:#9fb2b8;font-size:12px}
  .aw-grade{font-size:48px;font-weight:800;font-family:"DejaVu Sans Mono",monospace;line-height:1;padding:6px 16px;border-radius:6px;border:2px solid currentColor;text-shadow:0 0 22px currentColor}
  .aw-grade.g-S{color:#ffd45e}.aw-grade.g-A{color:#63ff9a}.aw-grade.g-B{color:#63e5ea}.aw-grade.g-C{color:#f0ad2f}.aw-grade.g-D{color:#ff7a62}
  .aw-res-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:10px}
  .aw-res-row{display:flex;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid rgba(140,180,190,.14);background:rgba(10,20,26,.72);border-radius:4px;font-size:11.5px}
  .aw-res-row span{color:#8ea3aa}.aw-res-row b{font-family:"DejaVu Sans Mono",monospace;text-align:right}.aw-res-row small{color:#9fb2b8;font-size:10px;font-weight:400}
  .aw-res-res{display:flex;gap:14px;flex-wrap:wrap;font-size:11px;color:#9fb2b8;border-top:1px dashed rgba(140,180,190,.2);padding-top:9px;margin-bottom:12px}
  .aw-res-res b{color:#63e5ea;font-family:"DejaVu Sans Mono",monospace}
  .aw-res-actions{display:flex;gap:8px;flex-wrap:wrap}
  .aw-note{font-size:10.5px;color:#7f949b;line-height:1.55;margin-top:6px}
  .aw-save-box{border:1px solid rgba(140,180,190,.18);background:rgba(10,22,28,.78);border-radius:5px;padding:11px;margin-bottom:10px}
  .aw-save-box b{font-size:12.5px}.aw-save-box p{margin:4px 0 8px;font-size:11px;color:#9fb2b8;line-height:1.55}
  .aw-save-ta{width:100%;min-height:92px;background:#071116;color:#d8eaee;border:1px solid rgba(140,180,190,.25);border-radius:4px;padding:8px;font-family:"DejaVu Sans Mono",monospace;font-size:10.5px;resize:vertical}
  .aw-save-sum{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:8px 0}
  @media(max-width:700px){.aw-save-sum{grid-template-columns:1fr 1fr}}
  .aw-save-kv{border:1px solid rgba(140,180,190,.14);border-radius:4px;padding:7px 8px;background:rgba(8,15,20,.55)}
  .aw-save-kv span{display:block;font-size:9.5px;color:#8ea3aa;font-family:"DejaVu Sans Mono",monospace;letter-spacing:.05em}
  .aw-save-kv b{font-size:14px;color:#63e5ea;font-family:"DejaVu Sans Mono",monospace}
  .aw-missions{display:grid;grid-template-columns:1fr 1fr;gap:7px}
  @media(max-width:700px){.aw-missions{grid-template-columns:1fr}}
  .aw-ms{border:1px solid rgba(140,180,190,.16);border-left:2px solid #f0ad2f;border-radius:4px;padding:7px 9px;background:rgba(8,15,20,.55)}
  .aw-ms b{display:block;font-size:12px;color:#eaf6f8;margin-bottom:2px}
  .aw-ms b i{font-style:normal;font-family:"DejaVu Sans Mono",monospace;color:#f0ad2f;margin-right:6px;font-size:10.5px}
  .aw-ms span{display:block;font-size:10.5px;line-height:1.5;color:#9fb2b8}
  .aw-dims{display:grid;grid-template-columns:1fr;gap:4px;margin:7px 0 5px}
  .aw-dim{display:grid;grid-template-columns:76px 1fr 30px;align-items:center;gap:6px;font-size:10.5px}
  .aw-dim .nm{color:#9fb2b8;font-family:"DejaVu Sans Mono",monospace;font-size:10px}
  .aw-dim .bar{height:7px;border-radius:4px;background:rgba(140,180,190,.12);overflow:hidden}
  .aw-dim .bar i{display:block;height:100%;background:linear-gradient(90deg,#2a96a8,#63e5ea)}
  .aw-dim.hi .bar i{background:linear-gradient(90deg,#c98a1c,#ffd45e)}
  .aw-dim.lo .bar i{background:linear-gradient(90deg,#8b3c30,#ff8a76)}
  .aw-dim b{font-family:"DejaVu Sans Mono",monospace;text-align:right;font-size:10.5px;color:#dfeff2}
  .aw-deriv{display:flex;gap:5px;flex-wrap:wrap;margin:5px 0 4px}
  .aw-deriv .d{flex:1;min-width:52px;border:1px solid rgba(99,229,234,.24);background:rgba(8,20,26,.72);border-radius:4px;padding:3px 5px;font-size:9px;color:#8ea3aa;text-align:center}
  .aw-deriv .d b{display:block;font-size:15px;color:#eaf6f8;font-family:"DejaVu Sans Mono",monospace;line-height:1.15}
  .aw-traits{display:flex;flex-wrap:wrap;gap:4px;margin:5px 0 3px}
  .aw-traits span{font-size:9.5px;border:1px solid rgba(240,173,47,.35);color:#ffd98a;border-radius:3px;padding:1px 5px;background:rgba(40,28,8,.4);font-family:"DejaVu Sans Mono",monospace}
  .aw-roster-pips{display:flex;gap:7px;flex-wrap:wrap;margin-top:5px;align-items:center}
  .aw-mini{display:flex;gap:3px;align-items:baseline;font-size:9px;color:#7f949b}
  .aw-mini b{font-family:"DejaVu Sans Mono",monospace;color:#cfe3e7;font-size:10.5px}
  .aw-campaign{border:1px solid rgba(240,173,47,.34);background:linear-gradient(135deg,rgba(28,22,8,.65),rgba(8,18,24,.8));border-radius:6px;padding:10px 11px}
  .aw-campaign-top{display:flex;gap:6px;flex-wrap:wrap;margin:7px 0}
  .aw-camp-stat{flex:1;min-width:80px;border:1px solid rgba(140,180,190,.15);background:rgba(6,14,18,.6);border-radius:4px;padding:5px 7px}
  .aw-camp-stat span{display:block;font-size:9px;color:#8ea3aa;letter-spacing:.04em}
  .aw-camp-stat b{font-size:14px;font-family:"DejaVu Sans Mono",monospace;color:#ffd45e}
  .aw-bar{height:8px;border-radius:4px;background:rgba(140,180,190,.13);overflow:hidden;margin:4px 0 6px}
  .aw-bar i{display:block;height:100%;background:linear-gradient(90deg,#c9881a,#63e5ea)}
  .aw-camp-plan{display:flex;flex-direction:column;gap:2px;margin:5px 0 6px;font-size:10.5px}
  .aw-camp-plan .cp-row{display:flex;justify-content:space-between;gap:8px;border-bottom:1px dashed rgba(140,180,190,.15);padding:3px 0}
  .aw-camp-plan .cp-row em{font-style:normal;color:#8ea3aa;font-family:"DejaVu Sans Mono",monospace;font-size:9.5px;white-space:nowrap}
  .aw-camp-log{font-size:10px;color:#9fb2b8;line-height:1.55;margin-top:5px;border-top:1px dashed rgba(140,180,190,.18);padding-top:5px}
  .aw-camp-log b{color:#eaf6f8}
  `;

  // --------------------------------------------------------------------------
  // Hub tab HTML (armory/research/hangar/airbase/records)
  // --------------------------------------------------------------------------
  function statPips(n) { let s = ''; for (let i = 0; i < 5; i++) s += `<i class="${i < n ? 'on' : ''}"></i>`; return `<div class="aw-stat">${s}</div>`; }
  function speedPips(ac) { return clamp(Math.round((ac.mil - 38) / 4.6), 2, 5); }
  function agilPips(ac) { return clamp(Math.round((ac.turn - 2.2) / 0.23), 2, 5); }
  function stealthPips(ac) { const r = ac.rcs || 1; return r <= 0.06 ? 5 : r <= 0.2 ? 4 : r <= 0.6 ? 3 : r <= 1.2 ? 2 : 1; }
  function firePips(ac) { return clamp(Math.round(((ac.bvr ? ac.bvr.count : 0) + (ac.wvr ? ac.wvr.count : 0) + (ac.gun ? ac.gun.ammo / 160 : 0)) / 3.2), 1, 5); }

  function rosterHTML(aw) {
    const sel = aw.selected || 'j20';
    const groups = [['east', tt('东方空天力量', 'EASTERN AIR ARM'), 'EASTERN AIR ARM'], ['west', tt('西方联合航空队', 'WESTERN AIR WING'), 'WESTERN AIR WING']];
    return `<div class="aw-factions">${groups.map(([fac, name, en]) => {
      const list = BP.AIRCRAFT_LIST.filter(a => a.faction === fac);
      return `<div class="aw-fac ${fac}"><div class="aw-fac-t"><b>${name}</b><span>${en}${fac === 'west' ? ' · ' + tt('敌役/预览', 'HOSTILE / PREVIEW') : ' · ' + tt('我方', 'FRIENDLY')}</span></div>
        ${list.map(a => {
          const own = BP.AIRWING_PLAYER_IDS.includes(a.id);
          const un = own && AirWar.isAircraftUnlocked(a.id);
          const isSel = a.id === sel && own && un;
          const tag = !own ? `<span class="aw-tag lock">${a.aiOnly ? tt('AI 僚机/支援', 'AI SUPPORT') : tt('敌方', 'HOSTILE')}</span>` : (!un ? `<span class="aw-tag lock">${tt('未研发', 'LOCKED')}</span>` : (isSel ? `<span class="aw-tag sel">${tt('已选中', 'SELECTED')}</span>` : `<span class="aw-tag">${tt('可用', 'READY')}</span>`));
          const genTag = a.gen >= 7 ? ' <span class="aw-tag ace">7TH GEN</span>' : a.gen >= 6 ? ' <span class="aw-tag ace">6TH GEN</span>' : (a.drone ? ' <span class="aw-tag">UCAV</span>' : '');
          return `<div class="aw-jet own ${isSel ? 'sel' : ''} ${un ? '' : 'locked'}" ${own && un ? `data-action="airwar-select" data-aircraft="${a.id}"` : ''}>
            <div class="aw-jet-b"><b>${esc(a.name)}${genTag}</b><em>${esc(a.en)} · ${esc(a.short)}</em><small>${esc(a.role)}</small>${a.doctrine ? `<small style="color:#ffd98a">${esc(a.doctrine.name)}</small>` : ''}
              <div class="aw-roster-pips">${(() => { const dv = BP.AirDims.derivedOf(a); const mn = (l, v) => `<span class="aw-mini">${l}<b>${v}</b></span>`; return mn(tt('制空', 'AIR'), dv.air) + mn(tt('突防', 'STK'), dv.strike) + mn(tt('感知', 'AWR'), dv.aware) + mn(tt('生存', 'SUR'), dv.survive) + mn(tt('持续', 'SUS'), dv.sustain); })()}</div></div>
            ${tag}</div>`;
        }).join('')}</div>`;
    }).join('')}</div>`;
  }
  function AirDimsHasTraitSafe(A, t) { try { return !!(BP.AirDims && BP.AirDims.hasTrait && BP.AirDims.hasTrait(A, t)); } catch (e) { return false; } }
  function selectedHTML(aw) {
    const id = aw.selected || 'j20'; const A = BP.AIRCRAFT[id] || BP.AIRCRAFT.j20; const hull = AirWar.hullOf(id);
    const cost = AirWar.repairCost(id); const lockedHull = hull < 15;
    const gun = A.gun || {}, bvr = A.bvr || {}, wvr = A.wvr || {};
    const tech = AirWar.techMods();
    return `<div class="aw-selected">
      <div>
        <div class="aw-sel-title"><div><b>${esc(A.name)}</b><em>${esc(A.en)} · ${esc(A.tag)}</em></div><span class="aw-tag ${lockedHull ? 'lock' : 'sel'}">${lockedHull ? tt('机体濒临报废', 'UNFLYABLE') : tt('跑道就绪', 'READY ON RUNWAY')}</span></div>
        <p class="aw-desc">${esc(A.desc)}</p>
        <div style="font-size:10px;color:#8ea3aa;font-family:'DejaVu Sans Mono',monospace;display:flex;justify-content:space-between"><span>${tt('机库整备度 / HULL', 'AIRFRAME HULL')}</span><b style="color:${hull < 55 ? '#ffb35c' : '#63e5ea'}">${hull}%</b></div>
        <div class="aw-hull ${hull < 55 ? 'low' : ''}"><i style="width:${hull}%"></i></div>
        <div class="aw-row">
          <button class="aw-btn ${lockedHull ? '' : 'primary'}" data-action="airwar-start" data-aircraft="${id}" ${lockedHull ? 'disabled' : ''}>${tt('滑跑起飞 · 出击', 'TAKE OFF · SORTIE')} →</button>
          <button class="aw-btn amber sm" data-action="airwar-repair" data-aircraft="${id}" ${hull >= 100 ? 'disabled' : ''}>${tt('机库维修', 'REPAIR')} · ${cost} ${tt('零件', 'parts')} → ${tt('整备度 100%', 'HULL 100%')}</button>
        </div>
        <div class="aw-note">${tt('流程：624m 跑道滑跑起飞 → 阶段简报 → V/B 切目标 · E 超远程弹 · N 反辐射弹打 SAM 雷达 · 右键锁满自动发射 BVR → Q 近距弹 / 左键机炮（黄圈前置）→ 七代机按住 L 高能激光炮（可烧敌机/来袭导弹，注意热量过热）→ Space 战术急转 · C 干扰弹 · G 自动武器 · H 自动防御 · Z 僚机 ROE · T 视角（追尾/座舱/望远/广角）· M 战术地图 · R 卫星电子战 · F 自动进近整备。加力燃料有限，松开 Shift 回充；爬升/急转掉速，俯冲回能。', 'Flow: 624m runway take-off → briefing → V/B cycle target · E heavy missile · N ARM vs SAM radars · hold RMB to auto-fire BVR at 100% → Q WVR / LMB gun (yellow pipper) → 7th-gen hold L high-energy laser (burns aircraft or incoming missiles; watch heat) → Space defensive break · C flares · G auto-weapons · H auto-defence · Z wingman ROE · T view (chase/cockpit/zoom/wide) · M tactical map · R orbital EW · F ILS landing. AB fuel is limited; climbing/breaking bleeds speed, diving recovers it.')}</div>
      </div>
      <div>
        ${(() => {
          const d = BP.AirDims.dimsOf(A), dv = BP.AirDims.derivedOf(A), dm = BP.AirDims.modsOf(A);
          const lbls = isEn() ? BP.AirDims.traitLabelsEn(A) : BP.AirDims.traitLabels(A);
          const bars = BP.AirDims.META.map(m => { const val = d[m.key]; const cls = val >= 90 ? 'hi' : val < 55 ? 'lo' : ''; return `<div class="aw-dim ${cls}"><span class="nm">${esc(tt(m.zh, m.en))}</span><div class="bar"><i style="width:${val}%"></i></div><b>${val}</b></div>`; }).join('');
          const der = [['air', tt('制空', 'AIR')], ['strike', tt('突防打击', 'STRIKE')], ['aware', tt('态势感知', 'AWARE')], ['survive', tt('生存', 'SURVIVE')], ['sustain', tt('持续', 'SUSTAIN')]].map(x => `<div class="d">${x[1]}<b>${dv[x[0]]}</b></div>`).join('');
          const deTxt = dm.deRadius ? tt(` · 定向能反导 半径${Math.round(dm.deRadius)}m/冷却${dm.deCd}s`, ` · DE point-defence ${Math.round(dm.deRadius)}m/${dm.deCd}s`) + (A.dew ? tt(` · 高能激光炮[L] ${A.dew.range}m/${A.dew.dps}DPS/过热${A.dew.lockout}s`, ` · HEL laser [L] ${A.dew.range}m/${A.dew.dps} DPS/lockout ${A.dew.lockout}s`) : '') : '';
          const modTxt = tt(`实装修正：雷达锁定 ×${dm.sensorLock.toFixed(2)} · 机动 ×${dm.turn.toFixed(2)} · 极速/加力 ×${dm.milMul.toFixed(2)}/${dm.abSpeed.toFixed(2)} · 加力油耗 ×${dm.abBurn.toFixed(2)} · 敌方发现/开火距离 ×${dm.enemyMissileRange.toFixed(2)} · 装填 ×${dm.reload.toFixed(2)} · 干扰弹半径 ×${dm.flareRadius.toFixed(2)} · 僚机伤害 ×${dm.wingDmg.toFixed(2)}${deTxt}｜研发修正：锁定 ×${tech.lockMul.toFixed(2)} · 转填 ×${tech.reloadMul.toFixed(2)} · 敌方开火距离 ×${tech.enemyRangeMul.toFixed(2)}`, `LIVE MODS: lock ×${dm.sensorLock.toFixed(2)} · turn ×${dm.turn.toFixed(2)} · speed/AB ×${dm.milMul.toFixed(2)}/${dm.abSpeed.toFixed(2)} · AB burn ×${dm.abBurn.toFixed(2)} · enemy detection/fire range ×${dm.enemyMissileRange.toFixed(2)} · reload ×${dm.reload.toFixed(2)} · flare radius ×${dm.flareRadius.toFixed(2)} · wingman dmg ×${dm.wingDmg.toFixed(2)}${deTxt} | R&D: lock ×${tech.lockMul.toFixed(2)} · reload ×${tech.reloadMul.toFixed(2)} · enemy fire range ×${tech.enemyRangeMul.toFixed(2)}`);
          return `<div class="aw-kicker">${tt('八维性能维度 // 8-DIMENSION PROFILE', '8-DIMENSION PROFILE // NOT JUST WEAPON COUNTS')}</div><div class="aw-dims">${bars}</div><div class="aw-deriv">${der}</div><div class="aw-traits">${lbls.map(x => `<span>${esc(x)}</span>`).join('')}</div><div class="aw-note" style="margin:2px 0 7px">${esc(modTxt)}</div>`;
        })()}
        <table class="aw-tbl">
          <tr><td>${tt('特性 / 短板', 'DOCTRINE / TRADE-OFF')}</td><td>${A.doctrine ? `<b>${esc(A.doctrine.name)}</b><br><span style="color:#63ff9a">${esc(A.doctrine.pro)}</span><br><span style="color:#ffb35c">${tt('短板：', 'Trade-off: ')}${esc(A.doctrine.con)}</span>` : '—'}</td></tr>
          <tr><td>${tt('极速 / MIL / 加力', 'CRUISE / MIL / AB')}</td><td><b>${A.cruise} / ${A.mil} / ${A.ab} m/s</b> · ${tt('离地速度', 'Vr')} <b>${Math.round(A.takeoff * 3.6)} km/h</b></td></tr>
          <tr><td>${tt('机动 / 滚转 / 稳定', 'TURN / ROLL / STAB')}</td><td><b>${A.turn} rad/s · ${A.roll} rad/s · ${Math.round(A.stability * 100)}%</b></td></tr>
          <tr><td>${tt('机炮 / 后坐力 / 恢复', 'GUN / RECOIL / RECOVER')}</td><td><b>${esc(gun.name || '—')}</b> · ${gun.ammo || 0}${tt('发', 'rds')} · ${tt('后坐', 'kick')} <b>${((gun.recoil || 0) * 57.3).toFixed(2)}°</b>/发 · ${tt('恢复', 'recover')} <b>${gun.recover || 0}</b>${AirWar.hasFlightStabilityUpgrade() ? ' · <span style="color:#63ff9a">-28%</span>' : ''}</td></tr>
          <tr><td>${tt('中距弹 BVR', 'BVR MISSILE')}</td><td><b>${esc(bvr.name || '—')}</b>${bvr.name ? ` · ×${bvr.count} · ${bvr.dmg} ${tt('伤害', 'dmg')} · ${bvr.range}m · ${bvr.speed}m/s` : ''}</td></tr>
          <tr><td>${tt('近距弹 WVR', 'WVR MISSILE')}</td><td><b>${esc(wvr.name || '—')}</b>${wvr.name ? ` · ×${wvr.count} · ${wvr.dmg} ${tt('伤害', 'dmg')} · ${wvr.range}m · ${wvr.speed}m/s` : ''}</td></tr>
          <tr><td>${tt('超远程弹 [E]', 'HEAVY MISSILE [E]')}</td><td>${A.heavy ? `<b>${esc(A.heavy.name)}</b> · ×${A.heavy.count + (tech.heavyAmmoBonus || 0)}${tech.heavyAmmoBonus ? ` <span style="color:#63ff9a">(+${tech.heavyAmmoBonus})</span>` : ''} · ${A.heavy.dmg} ${tt('伤害', 'dmg')} · ${A.heavy.range}m` : tt('该机型无超远程弹', 'none on this airframe')}</td></tr>
          ${A.dew ? `<tr><td>${tt('主动高能激光 [L]', 'HIGH-ENERGY LASER [L]')}</td><td><b>${esc(A.dew.name)}</b> · ${A.dew.range}m · ${A.dew.dps} DPS · ${tt('热量', 'heat')} +${A.dew.heatRate}/s · ${tt('冷却', 'cool')} ${A.dew.coolRate}/s · ${tt('过热锁死', 'lockout')} ${A.dew.lockout}s · ${tt('反导倍率', 'vs missiles')} ×${A.dew.missileMul}</td></tr>` : ''}
          <tr><td>${tt('隐身 RCS / 干扰弹', 'RCS / FLARES')}</td><td><b>${A.rcs} m²</b> · ${A.flares}${tt('枚', '')}${AirDimsHasTraitSafe(A, 'aiCopilot') ? tt(' · AI 副驾驶自动干扰', ' · AI copilot auto-flare') : ''}</td></tr>
          <tr><td>${tt('忠诚僚机 / 电子战', 'WINGMEN / SAT-EW')}</td><td><b>${AirWar.wingmanCount(id)} ${tt('架', 'UCAV')}</b>（${(A.gen || 0) >= 7 ? (A.faction === 'west' ? 'MQ-28X 量子僚机 · 自动列装' : 'FH-97Q 量子僚机 · 自动列装') : (A.faction === 'west' ? 'MQ-28' : (tech.wingmanModel === 'fh97a' ? 'FH-97A' : 'GJ-11'))}，Z 切 ROE）· ${AirWar.hasSatEW() ? tt(`卫星电子战已接入 (R · ${tech.ewDur}s/${tech.ewCd}s)`, `SAT-EW LINKED (R · ${tech.ewDur}s/${tech.ewCd}s)`) : tt('卫星电子战未研发', 'SAT-EW LOCKED')}</td></tr>
        </table>
      </div>
    </div>`;
  }
  function researchHTML(aw) {
    return `<div class="aw-research">${RESEARCH_BRANCHES.map(br => {
      const items = RESEARCH.filter(x => x.branch === br.key); if (!items.length) return '';
      const doneN = items.filter(i => aw.researched[i.id]).length;
      return `<div class="aw-rd-head"><b>${esc(tt(br.name, br.en))}</b><em>${esc(br.en)} · ${doneN}/${items.length}</em></div>` + items.map(item => {
        const done = !!aw.researched[item.id];
        const reqMiss = (item.req || []).filter(r => !aw.researched[r]);
        const afford = aw.xp >= item.xp && aw.parts >= item.parts;
        const can = !done && afford && !reqMiss.length;
        let btn = '';
        if (!done) {
          if (reqMiss.length) btn = `<button class="aw-btn sm" disabled>${tt('需前置研发', 'PREREQUISITE')}</button>`;
          else if (afford) btn = `<button class="aw-btn sm primary" data-action="airwar-research" data-item="${item.id}">${tt('研发', 'RESEARCH')}</button>`;
          else btn = `<button class="aw-btn sm" disabled>${tt('资源不足', 'INSUFFICIENT')}</button>`;
        }
        const reqTxt = reqMiss.length
          ? `<div class="aw-rd-req">${tt('前置未完成：', 'REQUIRES: ')}${reqMiss.map(r => { const it = RESEARCH.find(x => x.id === r); return esc(it ? it.name : r); }).join(' / ')}</div>`
          : ((item.req && item.req.length) ? `<div class="aw-rd-req ok">${tt('前置已满足', 'PREREQUISITES MET')}</div>` : '');
        return `<div class="aw-rd ${done ? 'done' : can ? 'ready' : ''}" data-item="${item.id}" data-branch="${item.branch}"><b>${esc(item.name)}</b><em>${esc(item.en)}</em><p>${esc(item.desc)}</p>${reqTxt}
          <div class="aw-rd-f"><span class="aw-cost">${done ? '<b style="color:#63ff9a">' + tt('已完成', 'RESEARCHED') + '</b>' : `<b>${item.xp} XP</b><i>${item.parts} ${tt('零件', 'parts')}</i>`}</span>${btn}</div></div>`;
      }).join('');
    }).join('')}</div>`;
  }
  function missionsHTML() {
    return `<div class="aw-missions">${[1,2,3,4,5,6].map(n => { const m = MISSION_DEFS[n], ev = ENV_DEFS[n]; return `<div class="aw-ms"><b><i>0${n}</i>${esc(mTitle(m))}</b><span class="aw-ms-env" style="color:#ffd98a;font-family:'DejaVu Sans Mono',monospace;font-size:10px;margin-bottom:3px">${esc(tt(ev.name, ev.en))}${ev.bvrMul < 1 ? ' · BVR -' + Math.round((1 - ev.bvrMul) * 100) + '%' : ''}</span><span>${esc(mBrief(m))}</span></div>`; }).join('')}</div>`;
  }
  function airbaseHTML() {
    const facs = [
      ['AEGIS-7 主跑道 01/19', 'RUNWAY 01/19 · 624m × 48m · 两端号码/接地区标线/PAPI/进近顺序灯 12 组', tt('可用', 'OP READY')],
      ['平行滑行道 + 3 条联络道', 'PARALLEL TAXIWAY 24m · 3 CONNECTORS · 蓝色滑行灯 · 100×348m 主机坪', tt('可用', 'READY')],
      ['3 座大型机库 + 4 座加固机堡', '3 HANGARS · 4 HARDENED SHELTERS · 停机坪静态停放 J-20/J-35/J-16/KJ-500 与地勤车辆', tt('整备中', 'READY')],
      ['塔台 / ILS 进近台', 'TOWER 48m · ILS 215m 北进近定位点 · 自动进近/长跑道中段掉头整备', tt('在线', 'ONLINE')],
      ['油库 / 远程雷达 / 维修研发中心', 'FUEL FARM · RADAR · MRO & R&D 24 项（4 分支 · 含六代/七代验证机 · 七代激光/量子僚机/七代预警机）', tt('运行中', 'ACTIVE')],
      ['忠诚僚机站 / 天基电子战接收站', 'UCAV STATIONS (GJ-11/FH-97A · 七代 FH-97Q/MQ-28X) · ORBITAL EW DOWNLINK · 备用机堡', tt('在线', 'ONLINE')]
    ];
    return `<div class="aw-base">${facs.map(f => `<div class="aw-facility"><i>${f[2]}</i><b>${f[0]}</b><span>${f[1]}</span></div>`).join('')}</div>
      <div class="aw-note">${tt('AEGIS-7 是一座 212×676m 的人工岛机场：624m 主跑道（约为旧版 132m 跑道的 4.7 倍长、5.6 倍宽）、24m 平行滑行道、100×348m 停机坪、3 座 30×44m 机库、4 座加固机堡、48m 塔台、3 座储油罐、雷达站、12 组进近灯与 40 余盏跑道/滑行灯。全部机型均从主跑道滑跑起飞；降落采用 215m 北进近点 ILS，触地减速后在跑道内 180° 掉头并整备，剩余 500m 跑道可直接再次起飞。', 'AEGIS-7 is a 212x676m reclaimed-island airbase: a 624m main runway (4.7x longer and 5.6x wider than the old 132m strip), a 24m parallel taxiway, a 100x348m apron, three 30x44m hangars, four hardened shelters, a 48m control tower, fuel tanks, a radar station, 12 approach-light bars and 40+ runway/taxi lights. Every aircraft ground-rolls from the main runway; landings fly a 215m ILS final, decelerate, turn 180° on the runway and rearm with 500m+ of runway remaining for an immediate re-takeoff.')}</div>`;
  }
  function campaignHTML(aw) {
    let pv; try { pv = AirWar.campaignPreview(); } catch (e) { return ''; }
    const c = pv.cp, plan = pv.plan, log = (c.log || []).slice(-3).reverse();
    const envName = e => { const ev = ENV_DEFS[e.env] || ENV_DEFS[1]; return isEn() ? ev.en : ev.name; };
    const rows = plan.map((e, i) => `<div class="cp-row"><span><b style="color:#f0ad2f">0${i + 1}</b> ${esc(mTitle(e.m))}</span><em>${esc(envName(e))}</em></div>`).join('');
    const logs = log.length ? `<div class="aw-camp-log">${log.map(x => `<div><b>${tt('第', 'D')} ${x.day} ${tt('作战日', '')} / ${x.sortie} ${tt('架次', '')}</b> · ${x.win ? '✔' : '✘'} ${esc(x.title)} · ${tt('评级', 'RATING')} ${x.rating} · ${tt('制空权', 'CONTROL')} ${x.delta >= 0 ? '+' : ''}${x.delta}% · ${x.score}</div>`).join('')}</div>` : '';
    return `<div class="aw-campaign">
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:flex-start">
        <div><div class="aw-kicker">THEATER PERSISTENCE 6.0 // NO FIXED END</div><b style="font-size:15px;color:#ffd45e">${tt('持久制空战役 · 战区态势持续演化', 'ENDURING AIR CAMPAIGN · LIVE THEATER')}</b></div>
        <span class="aw-tag sel">${tt('第', 'DAY')} ${c.day} ${tt('作战日', '')} · ${tt('周期', 'CYCLE')} ${c.cycle} · ${tt('威胁', 'THREAT')} ${pv.threat}</span>
      </div>
      <div class="aw-campaign-top">
        <div class="aw-camp-stat"><span>${tt('战区制空权', 'AIR CONTROL')}</span><b>${c.control}%</b></div>
        <div class="aw-camp-stat"><span>${tt('敌方士气', 'ENEMY MORALE')}</span><b>${c.enemyMorale}%</b></div>
        <div class="aw-camp-stat"><span>${tt('累计架次', 'SORTIES')}</span><b>${c.sortie}</b></div>
        <div class="aw-camp-stat"><span>${tt('僚机老练度', 'WING VETERANCY')}</span><b>Lv.${c.wingLevel}</b></div>
      </div>
      <div class="aw-bar"><i style="width:${c.control}%"></i></div>
      <div class="aw-camp-plan">
        <b style="font-size:11px;color:#eaf6f8">${tt('下一架次自动任务包', 'NEXT SORTIE AUTO-GENERATED')} · ${plan.length} ${tt('阶段', 'PHASES')} · ${tt('当前连胜', 'STREAK')} ${c.streak}${c.bestStreak ? ` (${tt('最佳', 'BEST')} ${c.bestStreak})` : ''}</b>
        ${rows}
      </div>
      <div class="aw-row" style="margin:7px 0 2px"><button class="aw-btn primary" data-action="airwar-campaign-start" data-aircraft="${esc(aw.selected || 'j20')}">${tt('起飞 · 持续战役下一架次', 'LAUNCH · NEXT CAMPAIGN SORTIE')} →</button></div>
      <div class="aw-note">${tt('每架次按战区态势自动生成 3–5 个阶段（反跑道拦截 / 防空压制 SEAD / 隐身蜂群 / 空优扫荡 / 护航空警-500 / 体系破击 / 王牌对决 / 六代机猎杀），环境与敌情连续轮转；SEAD 阶段会出现可见的敌方 SAM 阵地与 460m 射程圈，用 N 反辐射导弹拔点。胜利推高制空权、压低敌士气并提升僚机老练度，失败会招致反扑与跑道抢修扣费。制空权达到 100% 不会结束游戏——敌方重组防线，进入更高威胁的新周期，直到你不想再飞。', 'Each sortie auto-generates 3–5 phases from live theater state with rotating environments, including SEAD phases with visible SAM sites and 460m range rings — kill them with N anti-radiation missiles. Wins raise air control, lower enemy morale and veteranise wingmen; defeats trigger counter-pushes and runway repair costs. At 100% air control the enemy reconstitutes and a higher-threat cycle begins — the campaign has no fixed end.')}</div>
      ${logs}
    </div>`;
  }
  function hubHTML() {
    const aw = AirWar.ensureSave() || { xp: 0, parts: 0, kills: 0, sorties: 0, wins: 0, bestWave: 0, score: 0, selected: 'j20', researched: {}, hull: {} };
    const sec = (title, en, body) => `<div class="aw-panel"><h3>${title}<em>${en}</em></h3>${body}</div>`;
    return `<style>${AW_CSS}</style><div class="aw-wrap">
      <div class="aw-head"><div><div class="aw-kicker">AIR SUPREMACY 6.0 // 7TH-GEN HEL LASER · AI COPILOT · QUANTUM DATALINK · 7TH-GEN AWACS & UCAV · 624m AIRBASE</div><h2>${tt('制空权 · 空战作战中心', 'AIR SUPREMACY COMMAND')}<span>AIRWING · AEGIS-7 AIRBASE</span></h2>
        <p>${tt('空战 6.0 · 七代作战体系全面成形：TD-7E「苍穹」/ TD-7W「天罚」新增可主动使用的机载高能激光炮（按住 L 持续灼烧准星内敌机，或秒烧来袭导弹，带热量条与过热锁死）、AI 副驾驶在导弹告警时自动接管干扰弹（7.5s 内部冷却，即使关闭 H 自动防御也会救你一次）、定向能反导升级为 240m 半径 / 2.8s 冷却。七代机自动列装 3 架七代量子无人僚机（FH-97Q / MQ-28X，耐久 500+、9 发弹、双脉冲 + 抗干扰弹），七代预警机 KJ-3000 / E-7X「天穹」提供 15s 火控标记、锁定 ×0.66、BVR 射程 +15%、190m 导弹告警与 1.45× 雷达/标记距离；量子数据链下的导弹获得 A 射 B 导（转向 +15%、射程 +15%）与 50%+ 抗干扰概率，末端双脉冲增速 22%。普通无人机 GJ-11 / FH-97A / MQ-28 同步补强。完整保留 v0.24 的 212×676m 人工岛机场、624m 跑道、2300m 战区、座舱/急转/能量/SEAD 玩法。', 'AIR SUPREMACY 6.0 — the 7th-generation combat system is now fully realised. TD-7E / TD-7W gain an actively aimed onboard high-energy laser (hold L to burn aircraft in the reticle or destroy incoming missiles in roughly half a second, with heat build-up and overheat lockout), an AI copilot that automatically takes over flares on missile warning (7.5s internal cooldown, even with H auto-defence off), and 240m / 2.8s directed-energy missile defence. 7th-gen fighters automatically field three 7th-gen quantum wingmen (FH-97Q / MQ-28X: 500+ HP, 9 missiles, dual-pulse and flare-resistant), while KJ-3000 / E-7X 7th-gen AWACS provide a 15s fire-control mark, lock x0.66, +15% BVR range, 190m warning radius and 1.45x radar/marker range. Quantum datalink grants A-shoot/B-guide (turn +15%, range +15%), 50%+ flare resistance (rising with AWACS), and a 22% terminal dual-pulse boost. Baseline GJ-11 / FH-97A / MQ-28 are buffed too. All v0.24 features remain: 212x676m island airbase, 624m runway, 2300m theater, cockpit view, break turn, energy management and SEAD.')}</p></div>
        <div class="aw-res-chips"><div class="aw-chip xp">${tt('空战经验 XP', 'AIRWING XP')}<b>${aw.xp || 0}</b></div><div class="aw-chip">${tt('航空零件', 'AIRFRAME PARTS')}<b>${aw.parts || 0}</b></div><div class="aw-chip">${tt('出击/胜利', 'SORTIES / WINS')}<b>${aw.sorties || 0} / ${aw.wins || 0}</b></div><div class="aw-chip">${tt('击落', 'KILLS')}<b>${aw.kills || 0}</b></div></div>
      </div>
      <div class="aw-layout">
        <div>
          ${sec(tt('机队编制 · 东方 vs 西方', 'AIR ORDER OF BATTLE'), 'ROSTER · EAST / WEST', rosterHTML(aw))}
          ${sec(tt('当前座机 · 八维性能档案', 'SELECTED AIRFRAME · 8-DIMENSION PROFILE'), 'FLIGHT, SENSOR & WEAPON PARAMS', selectedHTML(aw))}
        </div>
        <div>
          ${sec(tt('持久制空战役 · 战区态势', 'ENDURING AIR CAMPAIGN'), 'THEATER 6.0 · NO FIXED END', campaignHTML(aw))}
          ${sec(tt('六阶段教学任务链 · 空战 6.0', 'SIX-STAGE STORY TASKING'), 'MISSION SET', missionsHTML())}
          ${sec(tt('研发与维修体系', 'RESEARCH, REPAIR & DEVELOPMENT'), 'R&D / MRO', researchHTML(aw))}
          ${sec(tt('固定机场 · 机库 · 塔台', 'FIXED AIRBASE INFRASTRUCTURE'), 'AEGIS-7 AIRBASE', airbaseHTML())}
          ${sec(tt('作战档案', 'AIRWING RECORDS'), 'SQUADRON LOG', `<table class="aw-tbl"><tr><td>${tt('最高波次', 'BEST WAVE')}</td><td><b>${aw.bestWave || 0} / ${ARENA.maxWaves}</b></td></tr><tr><td>${tt('最高得分', 'BEST SCORE')}</td><td><b>${aw.score || 0}</b></td></tr><tr><td>${tt('卫星电子战使用', 'SAT-EW EMPLOYMENTS')}</td><td><b>${aw.ewUses || 0}</b></td></tr><tr><td>${tt('键位', 'CONTROLS')}</td><td><b>W/S</b> ${tt('油门', 'thr')} · <b>Shift</b> ${tt('加力', 'AB')} · <b>A/D</b> ${tt('急转', 'break-turn')} · <b>LMB</b> ${tt('机炮', 'gun')} · <b>RMB</b> ${tt('按住锁定 BVR', 'hold to lock BVR')} · <b>L</b> ${tt('七代高能激光', '7th-gen HEL laser')} · <b>Q</b> WVR · <b>E</b> ${tt('超远程弹', 'heavy')} · <b>V/B</b> ${tt('切目标', 'cycle target')} · <b>G</b> ${tt('自动武器', 'auto weapons')} · <b>H</b> ${tt('自动防御', 'auto defence')} · <b>C</b> ${tt('干扰弹', 'flares')} · <b>Z</b> ${tt('僚机 ROE', 'wingman ROE')} · <b>Space</b> ${tt('战术急转', 'break turn')} · <b>N</b> ARM · <b>T</b> ${tt('视角', 'view')} · <b>M</b> ${tt('战术地图', 'tactical map')} · <b>R</b> EW · <b>F</b> ${tt('ILS 降落', 'ILS')}</td></tr></table>`)}
        </div>
      </div></div>`;
  }
  BP.AIRWING_PLAYER_IDS = ['j20', 'j35', 'j16', 'j10c', 'j36', 'j50', 'j36b', 'td7e', 'f47', 'faxx', 'td7w'];
  BP.AirWarUI = { hubHTML, campaignHTML, selectedHTML, researchHTML, rosterHTML, AW_CSS, RESEARCH, RESEARCH_BRANCHES, WAVE_DEFS, MISSION_DEFS, ARENA, ENV_DEFS, ROE_DEFS };

  // Action helpers wired from 08_ui onAction
  BP.airwarAction = function (action, ds) {
    ds = ds || {};
    if (action === 'airwar-select') { if (AirWar.selectAircraft(ds.aircraft)) { BP.toast && BP.toast(`已选择座机：${BP.AIRCRAFT[ds.aircraft].name}`, 'info', 1400); if (BP.renderHub) BP.renderHub('airwing'); } return true; }
    if (action === 'airwar-research') { const r = AirWar.research(ds.item); if (r.ok) { BP.toast && BP.toast(`研发完成：${r.item.name}`, 'good', 2600); try { AudioSys.objective && AudioSys.objective(); } catch (e) { } } else BP.toast && BP.toast(r.reason || '无法研发', 'warn', 2200); if (BP.renderHub) BP.renderHub('airwing'); return true; }
    if (action === 'airwar-repair') { const r = AirWar.repair(ds.aircraft); if (r.ok) BP.toast && BP.toast(`机库整备完成 · ${BP.AIRCRAFT[ds.aircraft].short} 机体恢复 100% · 消耗 ${r.cost} 零件`, 'good', 2400); else BP.toast && BP.toast(r.reason || '无需维修', 'warn', 2000); if (BP.renderHub) BP.renderHub('airwing'); return true; }
    if (action === 'airwar-start') { const r = AirWar.start(ds.aircraft || (G.save && G.save.airwing && G.save.airwing.selected) || 'j20'); if (!r.ok) BP.toast && BP.toast(r.reason || '无法出击', 'warn', 2200); return true; }
    if (action === 'airwar-again') { const r = AirWar.start(ds.aircraft || AirWar.aircraftId || 'j20'); if (!r.ok) { BP.toast && BP.toast(r.reason || '无法出击', 'warn', 2200); if (BP.renderHub) BP.renderHub('airwing'); } return true; }
    if (action === 'airwar-campaign-start' || action === 'airwar-campaign-next') { const id = ds.aircraft || AirWar.aircraftId || (G.save && G.save.airwing && G.save.airwing.selected) || 'j20'; const r = AirWar.startCampaign(id); if (!r.ok) { BP.toast && BP.toast(r.reason || '无法出击', 'warn', 2400); if (BP.renderHub) BP.renderHub('airwing'); } return true; }
    if (action === 'airwar-hub') { if (BP.quitToHub) BP.quitToHub(); return true; }
    if (action === 'airwar-menu') { if (BP.quitToMenu) BP.quitToMenu(); return true; }
    if (action === 'airwar-finish') { if (AirWar.active) AirWar.finish(false, 'abort'); else if (BP.quitToHub) BP.quitToHub(); return true; }
    return false;
  };

  // --------------------------------------------------------------------------
  // Save / configuration sync UI (Settings → 存档同步 tab)
  // --------------------------------------------------------------------------
  function fmtTimeIso(s) { if (!s) return '—'; try { const d = new Date(s); return isNaN(d.getTime()) ? String(s) : d.toLocaleString(); } catch (e) { return String(s); } }
  function svHTML(sum, tag) {
    const s = sum || {};
    const res = s.resources || {};
    return `<div class="aw-save-sum">
      <div class="aw-save-kv"><span>${tt('等级 / LEVEL', 'LEVEL')}</span><b>LV ${s.level || 1}</b></div>
      <div class="aw-save-kv"><span>${tt('已完成任务', 'MISSIONS CLEARED')}</span><b>${s.completed || 0}</b></div>
      <div class="aw-save-kv"><span>${tt('部署 / 失败', 'DEPLOYS / FAILS')}</span><b>${s.deployCount || 0} / ${s.fails || 0}</b></div>
      <div class="aw-save-kv"><span>${tt('小队编制', 'SQUAD SIZE')}</span><b>${s.squadSize || 10}</b></div>
      <div class="aw-save-kv"><span>${tt('空战出击 / 击落', 'SORTIES / KILLS')}</span><b>${s.airwingSorties || 0} / ${s.airwingKills || 0}</b></div>
      <div class="aw-save-kv"><span>${tt('空战经验', 'AIRWING XP')}</span><b>${s.airwingXp || 0}</b></div>
      <div class="aw-save-kv"><span>${tt('军需 / 情报 / 零件', 'SUPPLY / INTEL / PARTS')}</span><b>${res.supply || 0} / ${res.intel || 0} / ${res.parts || 0}</b></div>
      <div class="aw-save-kv"><span>${tt('最近任务 / 更新时间', 'LAST / UPDATED')}</span><b style="font-size:11px">${esc(s.lastMission || 'silent')} · ${esc(fmtTimeIso(s.updatedAt))}</b></div>
    </div><div style="font-size:10px;color:#7f949b">${esc(tag || '')}</div>`;
  }
  function settingsSaveHTML() {
    const bk = BP.loadSaveBackup ? BP.loadSaveBackup() : null;
    const cur = BP.saveSummary ? BP.saveSummary() : {};
    let bsum = null; if (bk) { const n = BP.normalizeImportedSave ? BP.normalizeImportedSave(bk) : null; if (n && n.ok) bsum = BP.saveSummary(n.save); }
    return `<style>${AW_CSS}</style><div class="aw-wrap">
      <div class="aw-save-box"><b>${tt('当前存档（localStorage）', 'CURRENT SAVE (localStorage)')}</b>
        ${svHTML(cur, `KEY: ${BP.SAVE_KEY || 'breach_protocol_save_v1'} · FORMAT: ${BP.SAVE_FORMAT || 'breach-protocol-save'} · BUILD ${BP.VERSION || ''}`)}
        <div class="aw-row">
          <button class="aw-btn primary sm" data-action="save-export">${tt('导出存档文件 (.json)', 'EXPORT SAVE FILE (.json)')} ↓</button>
          <button class="aw-btn sm" data-action="save-copy">${tt('复制到剪贴板', 'COPY TO CLIPBOARD')}</button>
        </div>
      </div>
      <div class="aw-save-box"><b>${tt('导入 / 跨浏览器同步', 'IMPORT / CROSS-BROWSER SYNC')}</b>
        <p>${tt('之前 Firefox 里的进度不会丢：把旧存档 JSON 文件（或导出的存档包）导入即可；导入前会自动把当前存档写入自动备份键。也可直接粘贴 JSON 文本。', 'Your previous Firefox progress is recoverable: import the old save JSON file (or an exported bundle). The current save is auto-backed up before import. You can also paste JSON text.')}</p>
        <div class="aw-row" style="margin-top:0;margin-bottom:8px">
          <input type="file" id="saveImportFile" accept=".json,application/json,text/plain" style="font-size:11px;color:#cfdee2;max-width:280px">
          <button class="aw-btn sm" data-action="save-import-file">${tt('导入所选文件', 'IMPORT SELECTED FILE')}</button>
          <button class="aw-btn sm amber" data-action="save-restore-backup" ${bsum ? '' : 'disabled'}>${tt('恢复上一份自动备份', 'RESTORE AUTO BACKUP')}${bsum ? ` (LV ${bsum.level} · ${bsum.completed} ${tt('任务', 'missions')})` : ` (${tt('无备份', 'none')})`}</button>
        </div>
        <textarea id="saveImportText" class="aw-save-ta" placeholder="${tt('在此粘贴存档 JSON（导出包或裸存档均可）…', 'Paste save JSON here (bundle or raw save)…')}"></textarea>
        <div class="aw-row"><button class="aw-btn sm" data-action="save-import-text">${tt('从文本导入', 'IMPORT FROM TEXT')}</button>
          <button class="aw-btn sm" data-action="save-export-download-legacy">${tt('下载兼容副本 (Firefox / Edge / Chrome 通用)', 'DOWNLOAD PORTABLE COPY')}</button></div>
      </div>
      <div class="aw-save-box"><b>${tt('自动备份说明', 'AUTO-BACKUP POLICY')}</b><p>${tt('每次写入存档前，游戏会把上一份有效存档写入自动备份键（breach_protocol_save_v1_backup）。旧版本（v0.17 及以前）的进度会在首次运行 v0.18 时自动合并，空战研发 data 单独保存在 airwing 段，不会覆盖你的战役进度。', 'Before every save write, the previous valid save is copied to the backup key. Progress from v0.17 and earlier is merged automatically on first v0.18 launch; airwing data lives in its own section and never overwrites campaign progress.')}</p></div>
    </div>`;
  }
  BP.SaveUI = {
    settingsHTML: settingsSaveHTML,
    summaryHTML: () => svHTML(BP.saveSummary ? BP.saveSummary() : {}),
    bind() {
      const inp = document.getElementById('saveImportFile'); if (!inp || inp._awBound) return; inp._awBound = true;
      inp.addEventListener('change', () => {
        const f = inp.files && inp.files[0]; if (!f) return;
        const fr = new FileReader(); fr.onload = () => { const ta = document.getElementById('saveImportText'); if (ta) ta.value = String(fr.result || ''); BP.toast && BP.toast(`已读取 ${f.name} · 点击「从文本导入」或「导入所选文件」生效`, 'info', 2200); }; fr.onerror = () => BP.toast && BP.toast('读取文件失败', 'danger', 2000); fr.readAsText(f);
      });
    }
  };
  function applyImported(res, label) {
    if (!res || !res.ok) { BP.toast && BP.toast('导入失败：' + ((res && res.reason) || '格式错误'), 'danger', 2800); return false; }
    const s = res.summary || (BP.saveSummary ? BP.saveSummary() : {});
    AirWar.ensureSave();
    BP.toast && BP.toast(`${label || '存档导入'}成功 · LV ${s.level || 1} · 已完成 ${s.completed || 0} 个任务 · 空战出击 ${s.airwingSorties || 0} 次（旧存档已自动备份）`, 'good', 3600);
    try { AudioSys.objective && AudioSys.objective(); } catch (e) { }
    // refresh the visible UI if we're in a menu/hub/settings screen
    try {
      if (G.mode === 'hub' && BP.renderHub) BP.renderHub(G.hubTab || 'map');
      else if (G.mode === 'menu' && BP.renderMenu) BP.renderMenu();
      else if (G.settingsReturn === 'hub' && BP.renderSettings) BP.renderSettings('hub', 'save');
      else if (G.settingsReturn === 'menu' && BP.renderSettings) BP.renderSettings('menu', 'save');
    } catch (e) { }
    return true;
  }
  function downloadSaveFile() {
    const txt = BP.serializeSave ? BP.serializeSave() : JSON.stringify(BP.exportSaveBundle ? BP.exportSaveBundle() : G.save, null, 2);
    try {
      const blob = new Blob([txt], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a');
      const d = new Date(); const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
      a.href = url; a.download = `BREACH_PROTOCOL_save_v${(BP.VERSION || '0.18.0').replace(/\./g, '')}_${stamp}.json`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { } }, 3000);
      return true;
    } catch (e) { return false; }
  }
  BP.saveAction = function (action, ds) {
    if (action === 'save-export' || action === 'save-export-download-legacy') {
      BP.saveNow && BP.saveNow();
      const ok = downloadSaveFile();
      // also best-effort clipboard copy
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(BP.serializeSave()).catch(() => { }); } catch (e) { }
      const s = BP.saveSummary ? BP.saveSummary() : {};
      BP.toast && BP.toast(ok ? `存档已导出：LV ${s.level || 1} · ${s.completed || 0} 个任务 · 空战出击 ${s.airwingSorties || 0} 次（并尝试复制到剪贴板）` : '浏览器阻止了下载，请改用「复制到剪贴板」或控制台 JSON 导出', ok ? 'good' : 'warn', 3000);
      try { AudioSys.ui && AudioSys.ui(); } catch (e) { }
      return true;
    }
    if (action === 'save-copy') {
      const txt = BP.serializeSave ? BP.serializeSave() : '';
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => BP.toast && BP.toast('存档 JSON 已复制到剪贴板 · 可粘贴到另一浏览器或备份文件', 'good', 2600)).catch(() => { const ta = document.getElementById('saveImportText'); if (ta) { ta.value = txt; ta.select(); BP.toast && BP.toast('剪贴板不可用，已填入下方文本框，请按 Ctrl+C 复制', 'info', 2400); } });
        else { const ta = document.getElementById('saveImportText'); if (ta) { ta.value = txt; ta.select(); } BP.toast && BP.toast('剪贴板不可用，已填入下方文本框，请按 Ctrl+C 复制', 'info', 2400); }
      } catch (e) { }
      return true;
    }
    if (action === 'save-import-text' || action === 'save-import-file') {
      const ta = document.getElementById('saveImportText'); const txt = ta ? ta.value.trim() : '';
      if (!txt) { BP.toast && BP.toast('请先选择存档文件或在文本框粘贴 JSON 存档', 'warn', 2200); return true; }
      const res = BP.importSaveObject ? BP.importSaveObject(txt) : { ok: false, reason: '导入接口缺失' };
      applyImported(res, '存档导入');
      return true;
    }
    if (action === 'save-restore-backup') {
      const res = BP.restoreSaveBackup ? BP.restoreSaveBackup() : { ok: false, reason: '无备份' };
      applyImported(res, '自动备份恢复');
      return true;
    }
    return false;
  };

  // expose CSS injection helper so settings result cards can reuse
  BP.AirWarCSS = AW_CSS;
})();
