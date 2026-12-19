/* ==========================================================================
   17_aircraft.js  v0.18 — fixed aircraft performance tables + procedural
   high-fidelity 3D aircraft models (lofted chined fuselages, DSI bumps,
   DSI inlet lips, swept extruded airfoils, canted fins, serrated nozzles,
   panel-line textures, landing gear). No external assets, zero network.
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP, THREE = window.THREE, G = BP.G;
  const clamp = BP.clamp;

  // Fixed flight / weapon performance table. Every aircraft uses the same
  // field names so the flight model, HUD, research screen and QA read one source.
  const AIRCRAFT = {
    j20: {
      id: 'j20', model: 'j20', faction: 'east', gen: 5, name: '歼-20「威龙」', short: 'J-20', en: 'J-20 MIGHTY DRAGON', role: '重型隐身制空战机', tag: '5TH GEN · 重型制空',
      desc: '鸭翼 + 边条翼 + 升力体机身，DSI 无附面层隔道进气道，双发加力，内置弹舱。超音速截击与超视距空战核心。',
      enemy: false, unlock: null, clearance: 1.26,
      doctrine: { name: '空优制空 · 鸭翼格斗', en: 'AIR SUPERIORITY', pro: '鸭翼 + 升力体布局：盘旋 +10%、机炮散布 -14%、AESA 锁定速度 +15%，带 2 枚 PL-17 超远程弹', con: '对跑道/地面打击弱（毁伤 -25%）；无机载僚机（需研发协同链路）' },
      mods: { turnMul: 1.10, lockMul: 0.85, spreadMul: 0.86, baseMul: 0.75 },
      hp: 560, armor: 0.30, rcs: 0.05, stability: 0.86,
      cruise: 42, mil: 52, ab: 66, minSpeed: 30, takeoff: 31, accel: 0.95, brake: 0.62, climb: 0.95, turn: 2.75, roll: 5.2, pitchLimit: 0.92,
      gun: { name: '30mm 转管机炮', dmg: 26, cd: 0.06, speed: 235, spread: 0.0036, ammo: 480, recoil: 0.0014, recover: 4.2 },
      bvr: { name: 'PL-15 中距空空导弹', dmg: 280, speed: 142, turn: 2.35, count: 6, range: 360, lock: 0.12, cd: 1.7, radius: 5.6 },
      wvr: { name: 'PL-10 近距格斗弹', dmg: 195, speed: 104, turn: 4.4, count: 4, range: 135, lock: 0.02, cd: 1.05, radius: 4.8 },
      heavy: { name: 'PL-17 超远程空空导弹', dmg: 360, speed: 165, turn: 2.1, count: 2, range: 470, lock: 0.10, cd: 3.0, radius: 6.4 },
      flares: 8, missilesVisible: 4
    },
    j35: {
      id: 'j35', model: 'j35', faction: 'east', gen: 5, name: '歼-35「蓝鲨」', short: 'J-35', en: 'J-35 BLUE SHARK', role: '中型隐身多用途战机', tag: '5TH GEN · 舰载多用途',
      desc: '单座双发中型隐身战机，DSI 进气道、梯形主翼、全动平尾与外倾双垂尾，可折叠机翼与尾钩。珠海航展公开亮相的空军型改型。',
      enemy: false, unlock: { xp: 80, parts: 40, label: '歼-35 设计资料' }, clearance: 1.18,
      doctrine: { name: '隐身多用途 · 均衡', en: 'STEALTH MULTIROLE', pro: 'RCS 0.04 + 稳定性 90%，PL-10E ×6 近距火力足，锁定速度 +5%', con: '中距弹仅 4 枚，无超远程弹，爆发火力有限' },
      mods: { lockMul: 0.95, spreadMul: 0.95 },
      hp: 520, armor: 0.28, rcs: 0.04, stability: 0.90,
      cruise: 40, mil: 50, ab: 64, minSpeed: 28, takeoff: 29, accel: 1.02, brake: 0.68, climb: 1.02, turn: 2.95, roll: 5.6, pitchLimit: 0.94,
      gun: { name: '25mm 机炮', dmg: 23, cd: 0.055, speed: 225, spread: 0.0032, ammo: 500, recoil: 0.0011, recover: 4.6 },
      bvr: { name: 'PL-15E 中距弹', dmg: 255, speed: 136, turn: 2.4, count: 4, range: 330, lock: 0.13, cd: 1.8, radius: 5.4 },
      wvr: { name: 'PL-10E 格斗弹', dmg: 190, speed: 104, turn: 4.5, count: 6, range: 132, lock: 0.015, cd: 1.0, radius: 4.8 },
      flares: 8, missilesVisible: 4
    },
    j16: {
      id: 'j16', model: 'j16', faction: 'east', gen: 4.5, name: '歼-16「潜龙」', short: 'J-16', en: 'J-16 GADFLY', role: '双座重型多用途战机', tag: '4.5 GEN · 重型打击',
      desc: '双座双发重型多用途平台，大航程、大载弹量，翼下重型挂架可执行制空与对海突击。',
      enemy: false, unlock: { xp: 50, parts: 30, label: '歼-16 飞行手册' }, clearance: 1.22,
      doctrine: { name: '重型打击 · 载弹平台', en: 'HEAVY STRIKE', pro: '反跑道/对地毁伤 +30%，机体 600 最耐打，中距弹 ×6 + PL-17 ×2', con: 'RCS 0.9、盘旋 -8%，易被远距锁定（敌锁定时间 -15%）' },
      mods: { turnMul: 0.92, baseMul: 1.30, lockResistMul: 0.85, spreadMul: 1.05 },
      hp: 600, armor: 0.34, rcs: 0.9, stability: 0.82,
      cruise: 41, mil: 50, ab: 62, minSpeed: 29, takeoff: 32, accel: 0.86, brake: 0.58, climb: 0.88, turn: 2.45, roll: 4.6, pitchLimit: 0.9,
      gun: { name: '30mm 机炮', dmg: 28, cd: 0.065, speed: 225, spread: 0.0042, ammo: 420, recoil: 0.0017, recover: 3.7 },
      bvr: { name: 'PL-15 中距弹', dmg: 270, speed: 140, turn: 2.2, count: 6, range: 350, lock: 0.12, cd: 1.9, radius: 5.6 },
      wvr: { name: 'PL-10 格斗弹', dmg: 185, speed: 102, turn: 4.1, count: 4, range: 125, lock: 0.02, cd: 1.15, radius: 4.8 },
      heavy: { name: 'PL-17 超远程空空导弹', dmg: 360, speed: 165, turn: 2.1, count: 2, range: 470, lock: 0.10, cd: 3.0, radius: 6.4 },
      flares: 8, missilesVisible: 6
    },
    j10c: {
      id: 'j10c', model: 'j10c', faction: 'east', gen: 4.5, name: '歼-10C「猛龙」', short: 'J-10C', en: 'J-10C VIGOROUS DRAGON', role: '轻型单发多用途战机', tag: '4.5 GEN · 轻量化',
      desc: '鸭式布局 + 三角翼 + 单发，DSI 进气道，轻巧灵活，瞬时盘旋与滚转响应突出。',
      enemy: false, unlock: { xp: 30, parts: 20, label: '歼-10C 飞控参数' }, clearance: 1.12,
      doctrine: { name: '轻型格斗 · 高机动', en: 'LIGHTWEIGHT DOGFIGHTER', pro: '盘旋 3.25 + 滚转 6.2 + 特性加成：瞬时指向最佳，机炮散布 -6%', con: '单发推力小、耐久 470、挂载少（中距 ×4），无超远程弹' },
      mods: { turnMul: 1.06, spreadMul: 0.94 },
      hp: 470, armor: 0.24, rcs: 0.4, stability: 0.94,
      cruise: 40, mil: 50, ab: 65, minSpeed: 27, takeoff: 28, accel: 1.06, brake: 0.7, climb: 1.05, turn: 3.25, roll: 6.2, pitchLimit: 0.96,
      gun: { name: '23mm 机炮', dmg: 21, cd: 0.05, speed: 220, spread: 0.0030, ammo: 500, recoil: 0.0009, recover: 4.8 },
      bvr: { name: 'PL-15 中距弹', dmg: 250, speed: 138, turn: 2.4, count: 4, range: 320, lock: 0.13, cd: 1.8, radius: 5.2 },
      wvr: { name: 'PL-10 格斗弹', dmg: 185, speed: 102, turn: 4.5, count: 4, range: 130, lock: 0.015, cd: 1.0, radius: 4.8 },
      flares: 6, missilesVisible: 2
    },
    j36: {
      id: 'j36', model: 'j36', faction: 'east', gen: 6, name: '歼-36「玄鸮」六代战机', short: 'J-36', en: 'J-36 NEXT-GEN AIR DOMINANCE', role: '第六代重型制空平台 · 三发超巡', tag: '6TH GEN · 三发无尾',
      desc: '无尾菱形翼身融合布局、三台发动机（背部进气道 + 两侧 DSI）、双轮纵列主起落架与大型内置弹舱。三发超音速巡航、PL-17 超远程弹 ×4 与 2 架攻击-11 僚机——东方阵营的六代制空答案。',
      enemy: false, unlock: { xp: 180, parts: 90, label: '歼-36 六代机工程资料' }, clearance: 1.15,
      doctrine: { name: '六代制空 · 三发超巡/重火力', en: '6TH-GEN AIR DOMINANCE', pro: '三发超巡 + 4 枚 PL-17，锁定速度 +20%，盘旋 +4%，内置 2 架 GJ-11 僚机，RCS 0.008', con: '近距格斗弹仍为 4 枚；对跑道打击一般（毁伤 -10%），产能有限' },
      mods: { turnMul: 1.04, lockMul: 0.80, lockResistMul: 0.90, baseMul: 0.90 },
      hp: 660, armor: 0.33, rcs: 0.008, stability: 0.93,
      cruise: 47, mil: 58, ab: 74, minSpeed: 28, takeoff: 30, accel: 1.15, brake: 0.66, climb: 1.10, turn: 3.08, roll: 5.9, pitchLimit: 0.96,
      gun: { name: '30mm 转管机炮', dmg: 27, cd: 0.055, speed: 242, spread: 0.0026, ammo: 540, recoil: 0.0010, recover: 5.0 },
      bvr: { name: 'PL-15 改进型中距弹', dmg: 300, speed: 150, turn: 2.6, count: 6, range: 400, lock: 0.11, cd: 1.55, radius: 5.8 },
      wvr: { name: 'PL-10 格斗弹', dmg: 200, speed: 106, turn: 4.7, count: 4, range: 140, lock: 0.01, cd: 0.95, radius: 4.9 },
      heavy: { name: 'PL-17 超远程空空导弹', dmg: 360, speed: 165, turn: 2.1, count: 4, range: 470, lock: 0.12, cd: 3.0, radius: 6.4 },
      flares: 10, missilesVisible: 4, builtinWingmen: 2
    },
    j50: {
      id: 'j50', model: 'j50', faction: 'east', gen: 6, name: '歼-50「玄隼」六代战机', short: 'J-50', en: 'J-50 CELESTIAL FALCON', role: '第六代无尾矢量制空战机', tag: '6TH GEN · 无尾矢量制空',
      desc: '公开试飞影像中出现的无尾兰姆达翼六代制空平台：翼身融合、两侧 DSI 进气道、双发二维矢量喷口与全动翼尖，强调超巡、瞬时指向与近距空战。与歼-36 的重型三发远程制空形成轻重互补，中国六代机不再只有歼-36 一架。',
      enemy: false, unlock: { xp: 150, parts: 70, label: '歼-50 六代机工程资料' }, clearance: 1.14,
      doctrine: { name: '六代制空 · 兰姆达无尾/矢量指向', en: '6TH-GEN AIR SUPERIORITY', pro: '制空评级 94 为全机队最高：无尾兰姆达翼 + 二维矢量 + 全动翼尖，盘旋与指向极佳，近距格斗弹 ×6 与中距弹 ×6，超巡省油', con: '内置弹舱与航程小于歼-36（挂载 86 / 续航 90），对地突防不是强项，隐身略逊 F-47' },
      mods: { turnMul: 1.06, lockMul: 0.85, lockResistMul: 0.92 },
      hp: 620, armor: 0.31, rcs: 0.010, stability: 0.95,
      cruise: 46, mil: 57, ab: 73, minSpeed: 27, takeoff: 29, accel: 1.18, brake: 0.68, climb: 1.14, turn: 3.18, roll: 6.2, pitchLimit: 0.98,
      gun: { name: '30mm 转管机炮', dmg: 26, cd: 0.052, speed: 244, spread: 0.0024, ammo: 520, recoil: 0.0009, recover: 5.2 },
      bvr: { name: 'PL-15 改进型中距弹', dmg: 295, speed: 150, turn: 2.65, count: 6, range: 395, lock: 0.10, cd: 1.55, radius: 5.7 },
      wvr: { name: 'PL-10 格斗弹', dmg: 205, speed: 108, turn: 4.9, count: 6, range: 145, lock: 0.01, cd: 0.90, radius: 4.9 },
      heavy: { name: 'PL-17 超远程空空导弹', dmg: 355, speed: 164, turn: 2.15, count: 2, range: 465, lock: 0.12, cd: 3.0, radius: 6.3 },
      flares: 10, missilesVisible: 4, builtinWingmen: 1
    },
    j36b: {
      id: 'j36b', model: 'j36b', faction: 'east', gen: 6, name: '歼-36B「玄鸮」双座指挥型', short: 'J-36B', en: 'J-36B TWIN-SEAT COMMAND', role: '第六代双座指挥 / 电子战平台', tag: '6TH GEN · 双座指挥/电子战',
      desc: '在歼-36 三发无尾平台基础上改出的双座指挥验证型（游戏内衍生）：后座任务官专职操控无人僚机、电子战与多源融合。机背增设保形数据链脊与电子战天线阵列，可同时指挥更多忠诚僚机，是中国六代机家族里的“空中指挥所”。',
      enemy: false, unlock: { xp: 220, parts: 110, label: '歼-36B 双座指挥型工程资料' }, clearance: 1.16,
      doctrine: { name: '六代指挥 · 双座任务官/宽频电子战', en: '6TH-GEN COMMAND & EW', pro: '态势感知 98 / 体系协同 99，机背保形电子战阵列 + 双座任务官，僚机指挥加成，内置 2 架僚机，三发超巡与 4 枚 PL-17', con: '机动低于歼-50（84），隐身略降至 0.011 m²，研发与维护成本最高' },
      mods: { turnMul: 0.98, lockMul: 0.78, lockResistMul: 0.88, baseMul: 0.88 },
      hp: 680, armor: 0.34, rcs: 0.011, stability: 0.92,
      cruise: 46, mil: 57, ab: 72, minSpeed: 29, takeoff: 31, accel: 1.10, brake: 0.64, climb: 1.06, turn: 2.96, roll: 5.4, pitchLimit: 0.94,
      gun: { name: '30mm 转管机炮', dmg: 27, cd: 0.055, speed: 240, spread: 0.0026, ammo: 540, recoil: 0.0010, recover: 5.0 },
      bvr: { name: 'PL-15 改进型中距弹', dmg: 300, speed: 150, turn: 2.6, count: 6, range: 405, lock: 0.10, cd: 1.5, radius: 5.8 },
      wvr: { name: 'PL-10 格斗弹', dmg: 200, speed: 106, turn: 4.7, count: 4, range: 140, lock: 0.01, cd: 0.95, radius: 4.9 },
      heavy: { name: 'PL-17 超远程空空导弹', dmg: 360, speed: 165, turn: 2.1, count: 4, range: 475, lock: 0.11, cd: 2.9, radius: 6.4 },
      flares: 10, missilesVisible: 4, builtinWingmen: 2
    },
    f47: {
      id: 'f47', model: 'f47', faction: 'west', gen: 6, name: 'F-47「幽灵」六代战机', short: 'F-47', en: 'F-47 NEXT-GEN AIR DOMINANCE', role: '第六代有人-无人协同制空平台', tag: '6TH GEN · NGAD 预览',
      desc: '无尾宽体升力布局 + 前置鸭翼 + 融合机身，第六代数字孪生预览平台。具备忠诚僚机协同、宽频隐身与电子战套件；敌方空优中队列装。',
      enemy: false, preview: true, unlock: { xp: 200, parts: 100, label: '六代机技术预览共享' }, clearance: 1.12,
      doctrine: { name: '六代制空 · 电子战/无人协同', en: '6TH-GEN AIR DOMINANCE', pro: 'RCS 0.012 + JATM 400m + AIM-174B ×2，内置 2 架 MQ-28 僚机，干扰弹 10，敌锁定时间 +10%', con: '对跑道打击一般（毁伤 -15%），较依赖电子战与僚机配合' },
      mods: { lockMul: 0.85, lockResistMul: 1.10, baseMul: 0.85 },
      hp: 640, armor: 0.33, rcs: 0.012, stability: 0.92,
      cruise: 45, mil: 56, ab: 72, minSpeed: 29, takeoff: 30, accel: 1.12, brake: 0.66, climb: 1.08, turn: 3.1, roll: 5.8, pitchLimit: 0.96,
      gun: { name: '27mm 智能机炮', dmg: 26, cd: 0.055, speed: 240, spread: 0.0026, ammo: 520, recoil: 0.0010, recover: 5.0 },
      bvr: { name: 'JATM 远程空空导弹', dmg: 300, speed: 150, turn: 2.6, count: 6, range: 400, lock: 0.12, cd: 1.6, radius: 5.8 },
      wvr: { name: 'AIM-9X 格斗弹', dmg: 200, speed: 106, turn: 4.7, count: 4, range: 140, lock: 0.01, cd: 0.95, radius: 4.9 },
      heavy: { name: 'AIM-174B 超远程空空导弹', dmg: 350, speed: 162, turn: 2.15, count: 2, range: 455, lock: 0.11, cd: 3.0, radius: 6.2 },
      flares: 10, missilesVisible: 4, builtinWingmen: 2
    },
    faxx: {
      id: 'faxx', model: 'faxx', faction: 'west', gen: 6, name: 'F/A-XX「海影」六代舰载机', short: 'F/A-XX', en: 'F/A-XX SEA SHADE', role: '第六代舰载多用途战机', tag: '6TH GEN · 舰载多用途',
      desc: '西方海军六代舰载机概念预览：无尾兰姆达翼、双发、可折叠翼尖与强化起落架，主打舰队防空、传感器融合与远程打击。与空军的 F-47 形成“空军电子战协同 / 海军舰载感知打击”的分工，让西方六代机也不再只有 F-47 一种。',
      enemy: false, preview: true, unlock: { xp: 170, parts: 85, label: 'F/A-XX 舰载六代机预览共享' }, clearance: 1.16,
      doctrine: { name: '六代舰载 · 感知融合/多用途', en: '6TH-GEN CARRIER MULTIROLE', pro: '感知 96 / 制空 93，JATM ×6 + AIM-174B ×2，RCS 0.014，可指挥 MQ-28，舰载多用途均衡', con: '隐身 91 与电子战 90 不及 F-47（95 / 98），单项不极端，依赖体系配合' },
      mods: { turnMul: 1.03, lockMul: 0.86, lockResistMul: 1.08, baseMul: 1.04 },
      hp: 600, armor: 0.30, rcs: 0.014, stability: 0.93,
      cruise: 44, mil: 55, ab: 71, minSpeed: 28, takeoff: 29, accel: 1.08, brake: 0.66, climb: 1.02, turn: 3.05, roll: 5.8, pitchLimit: 0.96,
      gun: { name: '25mm 智能机炮', dmg: 25, cd: 0.055, speed: 238, spread: 0.0028, ammo: 520, recoil: 0.0010, recover: 4.8 },
      bvr: { name: 'JATM 远程空空导弹', dmg: 296, speed: 148, turn: 2.55, count: 6, range: 395, lock: 0.11, cd: 1.55, radius: 5.7 },
      wvr: { name: 'AIM-9X 格斗弹', dmg: 200, speed: 106, turn: 4.7, count: 4, range: 140, lock: 0.01, cd: 0.95, radius: 4.9 },
      heavy: { name: 'AIM-174B 超远程空空导弹', dmg: 345, speed: 162, turn: 2.15, count: 2, range: 455, lock: 0.11, cd: 3.0, radius: 6.2 },
      flares: 10, missilesVisible: 4, builtinWingmen: 1
    },
    f35: {
      id: 'f35', model: 'f35', faction: 'west', gen: 5, name: 'F-35A「闪电 II」', short: 'F-35A', en: 'F-35A LIGHTNING II', role: '隐身打击战斗机 · 反跑道专精', tag: '5TH GEN · 战略打击',
      desc: '单发隐身多用途战机，DSI 进气道与融合航电，可挂载联合防区外反跑道布撒弹。空战格斗平庸，但一架漏网就足以重创 AEGIS-7 跑道。',
      enemy: true, unlock: null, clearance: 1.15,
      doctrine: { name: '隐身打击 · 反跑道专精', en: 'STEALTH STRIKE', pro: '反跑道布撒弹：对 AEGIS 跑道毁伤 +25%（单机 63%），RCS 0.06 可隐蔽突防，可指挥 MQ-28 蜂群', con: '空战格斗弱：盘旋 -10%、近距弹仅 2 枚、机炮备弹 400、干扰弹 6' },
      mods: { turnMul: 0.90, baseMul: 1.25, lockResistMul: 1.05, spreadMul: 1.08 },
      hp: 480, armor: 0.26, rcs: 0.06, stability: 0.88,
      cruise: 40, mil: 49, ab: 62, minSpeed: 28, takeoff: 29, accel: 0.94, brake: 0.64, climb: 0.92, turn: 2.7, roll: 5.1, pitchLimit: 0.91,
      gun: { name: '25mm 机炮', dmg: 23, cd: 0.065, speed: 220, spread: 0.0038, ammo: 400, recoil: 0.0012, recover: 4.2 },
      bvr: { name: 'AIM-120D 中距弹', dmg: 245, speed: 134, turn: 2.2, count: 4, range: 310, lock: 0.13, cd: 2.0, radius: 5.2 },
      wvr: { name: 'AIM-9X 格斗弹', dmg: 180, speed: 100, turn: 4.2, count: 2, range: 120, lock: 0.02, cd: 1.2, radius: 4.6 },
      flares: 6, missilesVisible: 2
    },
    f22: {
      id: 'f22', model: 'f22', faction: 'west', gen: 5, name: 'F-22A「猛禽」', short: 'F-22A', en: 'F-22A RAPTOR', role: '重型隐身制空战机', tag: '5TH GEN · 西方阵营',
      desc: '双发矢量推力、菱形机翼、外倾双垂尾与二元矩形喷口，超音速巡航与过失速机动兼备。',
      enemy: true, unlock: null, clearance: 1.18,
      doctrine: { name: '空优格斗 · 矢量机动', en: 'AIR SUPERIORITY', pro: '盘旋 +6%，超音速巡航与过失速机动兼备，中距弹 ×6', con: '近距弹仅 2 枚，航电较老、无超远程弹' },
      mods: { turnMul: 1.06 },
      hp: 540, armor: 0.28, rcs: 0.04, stability: 0.89,
      cruise: 43, mil: 53, ab: 68, minSpeed: 29, takeoff: 30, accel: 1.04, brake: 0.64, climb: 1.0, turn: 3.0, roll: 5.6, pitchLimit: 0.94,
      gun: { name: '20mm M61 机炮', dmg: 25, cd: 0.06, speed: 230, spread: 0.0032, ammo: 480, recoil: 0.0012, recover: 4.4 },
      bvr: { name: 'AIM-120D 中距弹', dmg: 265, speed: 140, turn: 2.4, count: 6, range: 340, lock: 0.12, cd: 1.8, radius: 5.5 },
      wvr: { name: 'AIM-9X 格斗弹', dmg: 190, speed: 104, turn: 4.5, count: 2, range: 128, lock: 0.015, cd: 1.1, radius: 4.7 },
      flares: 8, missilesVisible: 4
    },
    fa18e: {
      id: 'fa18e', model: 'fa18e', faction: 'west', gen: 4.5, name: 'F/A-18E「超级大黄蜂」', short: 'F/A-18E', en: 'F/A-18E SUPER HORNET', role: '舰载多用途战机', tag: '4.5 GEN · 西方阵营',
      desc: '舰载双发多用途战机，大边条翼与双外倾垂尾，格斗与对海打击均衡。',
      enemy: true, unlock: null, clearance: 1.20,
      doctrine: { name: '舰载多用途 · 均衡', en: 'CARRIER MULTIROLE', pro: '盘旋 +4%，对跑道打击标准（100%），载弹均衡', con: 'RCS 1.1 最大、无隐身，容易被早期锁定' },
      mods: { turnMul: 1.04, baseMul: 1.0 },
      hp: 500, armor: 0.30, rcs: 1.1, stability: 0.9,
      cruise: 38, mil: 47, ab: 59, minSpeed: 27, takeoff: 29, accel: 0.9, brake: 0.66, climb: 0.86, turn: 2.9, roll: 5.4, pitchLimit: 0.93,
      gun: { name: '20mm M61 机炮', dmg: 22, cd: 0.055, speed: 225, spread: 0.0036, ammo: 480, recoil: 0.0010, recover: 4.5 },
      bvr: { name: 'AIM-120C 中距弹', dmg: 235, speed: 132, turn: 2.2, count: 4, range: 300, lock: 0.13, cd: 2.0, radius: 5.2 },
      wvr: { name: 'AIM-9X 格斗弹', dmg: 180, speed: 100, turn: 4.3, count: 2, range: 120, lock: 0.02, cd: 1.15, radius: 4.6 },
      flares: 6, missilesVisible: 4
    },
    gj11: {
      id: 'gj11', model: 'gj11', faction: 'east', gen: 5, drone: true, name: '攻击-11「利剑」僚机', short: 'GJ-11', en: 'GJ-11 SHARP SWORD', role: '飞翼隐身无人作战飞机', tag: 'UCAV · 隐身忠诚僚机',
      desc: '飞翼布局隐身无人作战飞机，内置弹舱与低可探测进气道，可与有人战机编队执行侦察、诱饵与协同突击。v0.22 补强：换装改进型小型空空弹与多源融合光电，不再只是廉价诱饵。',
      enemy: false, aiOnly: true, clearance: 1.0, hp: 380, armor: 0.20, rcs: 0.022, stability: 1.0,
      cruise: 42, mil: 52, ab: 60, minSpeed: 25, takeoff: 26, accel: 1.02, brake: 0.72, climb: 0.90, turn: 2.80, roll: 4.9, pitchLimit: 0.9,
      gun: null, bvr: { name: '改进型小型空空弹 · 强化', dmg: 150, speed: 118, turn: 2.75, count: 4, range: 215, lock: 0.11, cd: 4.2, radius: 4.6 }, wvr: null, flares: 4, missilesVisible: 0
    },
    fh97a: {
      id: 'fh97a', model: 'fh97a', faction: 'east', gen: 5, drone: true, name: '飞鸿-97A「玄蜂」忠诚僚机', short: 'FH-97A', en: 'FH-97A LOYAL WINGMAN', role: '隐身高速无人僚机', tag: 'UCAV · 高端忠诚僚机',
      desc: '珠海航展公开展示的飞鸿-97A 隐身无人僚机：菱形隐身机身、DSI 进气道、后掠兰姆达翼与外倾 V 尾，具备内埋弹舱与协同数据链。相比飞翼布局的攻击-11，它速度更快、机动更灵活，是歼-20 / 歼-36 / 歼-50 的“带刀护卫”；研发「飞鸿-97A 忠诚僚机」后东方阵营僚机将换装此型。',
      enemy: false, aiOnly: true, clearance: 1.0, hp: 450, armor: 0.20, rcs: 0.021, stability: 1.0,
      cruise: 44, mil: 54, ab: 63, minSpeed: 25, takeoff: 26, accel: 1.05, brake: 0.72, climb: 0.92, turn: 2.95, roll: 5.1, pitchLimit: 0.92,
      gun: null, bvr: { name: 'PL-15E 协同空空弹 · 强化', dmg: 180, speed: 124, turn: 2.95, count: 5, range: 245, lock: 0.10, cd: 3.7, radius: 4.8 }, wvr: null, flares: 5, missilesVisible: 0
    },
    mq28: {
      id: 'mq28', model: 'mq28', faction: 'west', gen: 5, drone: true, name: 'MQ-28「幽灵蝙蝠」僚机', short: 'MQ-28', en: 'MQ-28 GHOST BAT', role: '协同作战无人机', tag: 'UCAV · 忠诚僚机',
      desc: '西方阵营低成本可消耗协同作战无人机，鸭翼/V 尾布局，充当诱饵与传感器前哨。',
      enemy: true, aiOnly: true, clearance: 1.0, hp: 290, armor: 0.16, rcs: 0.06, stability: 1.0,
      cruise: 40, mil: 48, ab: 54, minSpeed: 24, takeoff: 24, accel: 0.95, brake: 0.72, climb: 0.82, turn: 2.50, roll: 4.4, pitchLimit: 0.84,
      gun: null, bvr: { name: '小型空空弹 · 强化', dmg: 120, speed: 112, turn: 2.50, count: 4, range: 190, lock: 0.12, cd: 4.8, radius: 4.5 }, wvr: null, flares: 3, missilesVisible: 0
    },
    td7e: {
      id: 'td7e', model: 'td7e', faction: 'east', gen: 7, name: '「苍穹」七代机技术验证机', short: 'TD-7E', en: 'TD-7E CELESTIAL DEMONSTRATOR', role: '第七代制空技术验证机', tag: '7TH GEN · 定向能激光/量子协同',
      desc: '游戏内东方阵营第七代制空验证平台（概念设定，非现役型号）：无尾翼身融合 + 自适应变循环双发。v0.25 实装完整七代作战包：机鼻高能激光炮（按住 L 持续灼烧战机/来袭导弹）、240m/2.8s 定向能反导、AI 副驾驶自动干扰、量子数据链（3 架 FH-97Q 僚机 + 空警-3000 预警机 + 双脉冲抗干扰导弹 + A 射 B 导）。',
      enemy: false, preview: true, unlock: { xp: 320, parts: 160, label: '七代机技术验证计划（东）' }, clearance: 1.15,
      doctrine: { name: '七代制空 · 高能激光/量子蜂群/AI 副驾驶', en: '7TH-GEN LASER & QUANTUM PACKAGE', pro: '制空 99 / 能量 100；[L] 苍穹激光炮 520m·145dps（烧导弹 ×2.6，过热后冷却）；定向能反导 240m/2.8s；AI 副驾驶自动干扰；量子数据链：3 架 FH-97Q + 空警-3000 七代预警（BVR 射程 +15%、锁定 -34%）、双脉冲抗干扰导弹（PL-16A/PL-21 首轮干扰 55%/65% 免疫）', con: '激光连射会过热（2.2s 锁死）；隐身 94 略逊 TD-7W（97）；仅技术验证机，研发与维护成本极高' },
      mods: { turnMul: 1.08, lockMul: 0.75, lockResistMul: 0.86, baseMul: 0.95 },
      hp: 720, armor: 0.36, rcs: 0.006, stability: 0.96,
      cruise: 48, mil: 60, ab: 78, minSpeed: 27, takeoff: 30, accel: 1.22, brake: 0.68, climb: 1.18, turn: 3.26, roll: 6.4, pitchLimit: 0.98,
      gun: { name: '30mm 转管机炮', dmg: 28, cd: 0.05, speed: 250, spread: 0.0022, ammo: 560, recoil: 0.0008, recover: 5.4 },
      bvr: { name: 'PL-16A 双脉冲高超声速中距弹', dmg: 355, speed: 166, turn: 2.95, count: 8, range: 500, lock: 0.08, cd: 1.25, radius: 6.0, dualPulse: true, flareResist: 0.55 },
      wvr: { name: 'PL-10C 智能格斗弹', dmg: 245, speed: 120, turn: 5.4, count: 6, range: 170, lock: 0.006, cd: 0.72, radius: 5.2, flareResist: 0.45 },
      heavy: { name: 'PL-21 高超音速超远程弹', dmg: 460, speed: 188, turn: 2.45, count: 4, range: 620, lock: 0.09, cd: 2.4, radius: 6.8, dualPulse: true, flareResist: 0.65 },
      dew: { name: '苍穹高能激光炮', short: 'DEW-L', range: 520, dps: 145, heatRate: 18, coolRate: 16, lockout: 2.2, cone: 0.90, missileMul: 2.6 },
      flares: 14, missilesVisible: 4, builtinWingmen: 3
    },
    td7w: {
      id: 'td7w', model: 'td7w', faction: 'west', gen: 7, name: '「天罚」七代机技术验证机', short: 'TD-7W', en: 'TD-7W NEMESIS DEMONSTRATOR', role: '第七代制空技术验证机', tag: '7TH GEN · 定向能激光/量子协同',
      desc: '游戏内西方阵营第七代制空验证平台（概念设定，非现役型号）：无尾折箭翼身融合 + 自适应变循环双发。v0.25 实装完整七代作战包：天罚高能激光炮（L）、240m/2.8s 定向能反导、AI 副驾驶自动干扰、量子数据链（3 架 MQ-28X 僚机 + E-7X 七代预警机 + 双脉冲抗干扰导弹 + A 射 B 导）。',
      enemy: false, preview: true, unlock: { xp: 340, parts: 170, label: '七代机技术验证计划（西）' }, clearance: 1.15,
      doctrine: { name: '七代验证 · 宽频隐身/高能激光/量子蜂群', en: '7TH-GEN STEALTH & LASER PACKAGE', pro: '隐身 97 / 电子战 99；[L] 天罚激光炮 500m·158dps（烧导弹 ×2.8）；定向能反导 240m/2.8s；AI 副驾驶自动干扰；量子数据链：3 架 MQ-28X + E-7X 七代预警（BVR 射程 +15%、锁定 -34%）、JATM-2/AIM-260X 双脉冲抗干扰弹（首轮干扰 55%/65% 免疫）', con: '激光过热 2.3s 冷却；机动 92 与能量 96 略逊 TD-7E（94/100）；仅技术验证机，研发与维护成本极高' },
      mods: { turnMul: 1.04, lockMul: 0.78, lockResistMul: 1.12, baseMul: 0.90 },
      hp: 710, armor: 0.35, rcs: 0.005, stability: 0.95,
      cruise: 47, mil: 59, ab: 76, minSpeed: 28, takeoff: 30, accel: 1.16, brake: 0.66, climb: 1.10, turn: 3.16, roll: 6.0, pitchLimit: 0.96,
      gun: { name: '27mm 智能机炮', dmg: 27, cd: 0.052, speed: 246, spread: 0.0024, ammo: 540, recoil: 0.0009, recover: 5.2 },
      bvr: { name: 'JATM-2 双脉冲高超声速弹', dmg: 350, speed: 164, turn: 2.90, count: 8, range: 495, lock: 0.085, cd: 1.28, radius: 5.9, dualPulse: true, flareResist: 0.55 },
      wvr: { name: 'AIM-9X Block IV 智能格斗弹', dmg: 242, speed: 120, turn: 5.30, count: 6, range: 168, lock: 0.007, cd: 0.74, radius: 5.2, flareResist: 0.45 },
      heavy: { name: 'AIM-260X 高超音速远程弹', dmg: 455, speed: 186, turn: 2.40, count: 4, range: 610, lock: 0.09, cd: 2.45, radius: 6.7, dualPulse: true, flareResist: 0.65 },
      dew: { name: '天罚高能激光炮', short: 'DEW-L', range: 500, dps: 158, heatRate: 20, coolRate: 15, lockout: 2.3, cone: 0.90, missileMul: 2.8 },
      flares: 14, missilesVisible: 4, builtinWingmen: 3
    },
    fh97q: {
      id: 'fh97q', model: 'fh97a', faction: 'east', gen: 7, drone: true, name: '飞鸿-97A「量子玄蜂」七代僚机', short: 'FH-97Q', en: 'FH-97A QUANTUM SWARM', role: '第七代量子协同无人僚机', tag: '7TH GEN UCAV · 量子协同',
      desc: '在飞鸿-97A 平台上换装量子数据链终端、双脉冲小型弹与强化光电的七代僚机（游戏内设定）。随七代机出击自动列装，3 架编队由量子数据链共享火控级航迹，可在 285m 外自主接敌；首轮干扰弹对其协同弹 50% 无效。',
      enemy: false, aiOnly: true, clearance: 1.0, hp: 560, armor: 0.22, rcs: 0.016, stability: 1.0,
      cruise: 46, mil: 57, ab: 66, minSpeed: 25, takeoff: 26, accel: 1.10, brake: 0.74, climb: 0.96, turn: 3.10, roll: 5.3, pitchLimit: 0.94,
      gun: null, bvr: { name: 'PL-21 量子协同空空弹', dmg: 225, speed: 138, turn: 3.0, count: 5, range: 285, lock: 0.09, cd: 3.1, radius: 4.8, dualPulse: true, flareResist: 0.5 }, wvr: null, flares: 6, missilesVisible: 0
    },
    mq28q: {
      id: 'mq28q', model: 'mq28', faction: 'west', gen: 7, drone: true, name: 'MQ-28X「量子幽灵」七代僚机', short: 'MQ-28X', en: 'MQ-28X QUANTUM GHOST', role: '第七代量子协同无人僚机', tag: '7TH GEN UCAV · 量子协同',
      desc: 'MQ-28 的七代改进型（游戏内设定）：量子数据链终端、双脉冲小型弹与全向光电。随 TD-7W 自动列装 3 架，275m 外自主接敌，首轮干扰弹对协同弹 50% 无效。',
      enemy: true, aiOnly: true, clearance: 1.0, hp: 500, armor: 0.19, rcs: 0.045, stability: 1.0,
      cruise: 43, mil: 53, ab: 60, minSpeed: 24, takeoff: 24, accel: 1.02, brake: 0.74, climb: 0.88, turn: 2.98, roll: 4.8, pitchLimit: 0.9,
      gun: null, bvr: { name: 'AIM-260X 量子协同弹', dmg: 220, speed: 134, turn: 2.95, count: 5, range: 275, lock: 0.09, cd: 3.3, radius: 4.7, dualPulse: true, flareResist: 0.5 }, wvr: null, flares: 5, missilesVisible: 0
    },
    kj3000: {
      id: 'kj3000', model: 'e7', faction: 'east', gen: 7, name: '空警-3000「天穹」七代预警机', short: 'KJ-3000', en: 'KJ-3000 SKYDOME AEW&C', role: '第七代量子预警指挥机', tag: '7TH GEN · 量子预警指挥',
      desc: '游戏内七代空基预警指挥节点（概念设定）：共形量子有源相控阵 + 多源融合。七代机出击时自动替换空警-500：雷达与标记范围 +45%、对标记目标锁定 -34%、BVR 射程 +15%，并作为 A 射 B 导中继提升七代导弹抗干扰能力。',
      enemy: false, aiOnly: true, clearance: 1.7, hp: 7800, armor: 0.20, rcs: 3.2, stability: 1.0,
      cruise: 25, mil: 28, ab: 30, minSpeed: 20, takeoff: 25, accel: 0.42, brake: 0.5, climb: 0.36, turn: 0.92, roll: 1.2, pitchLimit: 0.4,
      gun: null, bvr: null, wvr: null, flares: 4, missilesVisible: 0
    },
    e7x: {
      id: 'e7x', model: 'e7', faction: 'west', gen: 7, name: 'E-7X「天穹」七代预警机', short: 'E-7X', en: 'E-7X SKYDOME AWACS', role: '第七代量子预警指挥机', tag: '7TH GEN · 量子预警指挥',
      desc: '游戏内西方阵营七代预警指挥节点（概念设定）。与东方空警-3000 对位：七代机出击时自动接替 E-7A，提供更强的量子数据链、BVR 延长与 A 射 B 导中继。',
      enemy: true, aiOnly: true, clearance: 1.7, hp: 7800, armor: 0.20, rcs: 3.2, stability: 1.0,
      cruise: 25, mil: 28, ab: 30, minSpeed: 20, takeoff: 25, accel: 0.42, brake: 0.5, climb: 0.36, turn: 0.92, roll: 1.2, pitchLimit: 0.4,
      gun: null, bvr: null, wvr: null, flares: 4, missilesVisible: 0
    },
    e7: {
      id: 'e7', model: 'e7', faction: 'west', gen: 4.5, name: 'E-7A「楔尾」预警机', short: 'E-7A', en: 'E-7A WEDGETAIL AWACS', role: '空中预警指挥机', tag: 'AWACS · 高价值目标',
      desc: '背负式有源相控阵雷达预警机。击落可瘫痪敌方空情指挥，是空战波次的关键目标。',
      enemy: true, aiOnly: true, clearance: 1.7, hp: 520, armor: 0.18, rcs: 4.0, stability: 1.0,
      cruise: 24, mil: 27, ab: 29, minSpeed: 20, takeoff: 25, accel: 0.4, brake: 0.5, climb: 0.35, turn: 0.9, roll: 1.2, pitchLimit: 0.4,
      gun: null, bvr: null, wvr: null, flares: 2, missilesVisible: 0
    },
    kj500: {
      id: 'kj500', model: 'e7', faction: 'east', gen: 4.5, name: '空警-500 预警机', short: 'KJ-500', en: 'KJ-500 AEW&C', role: '空中预警指挥机', tag: 'AWACS · 友军支援',
      desc: '三面有源相控阵固定圆盘雷达，为东方阵营提供远距空情与电子战支援。',
      enemy: false, aiOnly: true, clearance: 1.7, hp: 480, armor: 0.18, rcs: 4.0, stability: 1.0,
      cruise: 24, mil: 27, ab: 29, minSpeed: 20, takeoff: 25, accel: 0.4, brake: 0.5, climb: 0.35, turn: 0.9, roll: 1.2, pitchLimit: 0.4,
      gun: null, bvr: null, wvr: null, flares: 2, missilesVisible: 0
    }
  };

  // --------------------------------------------------------------------------
  // v0.21 — 8-dimension airframe profile. Dimensions are not flavor text:
  // every value feeds BP.AirDims.modsOf() which is consumed by the flight
  // model, sensors, missiles, flares, endurance and wingman AI.
  // --------------------------------------------------------------------------
  const DIM_META = [
    { key: 'stealth', zh: '隐身', en: 'STEALTH', note: '低可探测：缩小敌方发现/开火距离' },
    { key: 'sensor', zh: '雷达感知', en: 'SENSOR', note: '雷达/标记范围与锁定速度' },
    { key: 'energy', zh: '能量超巡', en: 'ENERGY', note: '加速、极速与加力效率' },
    { key: 'maneuver', zh: '机动', en: 'MANEUVER', note: '盘旋、滚转与机头指向' },
    { key: 'ew', zh: '电子战', en: 'EW', note: '干扰弹效果、削弱敌导弹制导' },
    { key: 'payload', zh: '挂载火力', en: 'PAYLOAD', note: '弹药再装填速度与火力持续性' },
    { key: 'endurance', zh: '续航', en: 'ENDURANCE', note: '加力油箱容量与回充效率' },
    { key: 'coop', zh: '体系协同', en: 'COOP', note: '僚机伤害、射速与数据链协同' }
  ];
  const TRAIT_LABELS = {
    supercruise: ['超音速巡航', 'SUPERCRUISE'], canard: ['鸭式布局', 'CANARD'], aesa: ['有源相控阵', 'AESA'], datalink: ['数据链协同', 'DATALINK'],
    naval: ['舰载化', 'CARRIER-CAPABLE'], heavyStrike: ['重型打击平台', 'HEAVY STRIKE'], ewPod: ['电子战吊舱', 'EW POD'], dsi: ['DSI 进气道', 'DSI INLET'],
    lightDogfighter: ['轻型格斗机', 'LIGHT DOGFIGHTER'], triEngine: ['三发超巡', 'TRI-ENGINE'], tailless: ['无尾布局', 'TAILLESS'],
    droneMother: ['无人僚机母机', 'DRONE MOTHER'], sensorFusion: ['多源融合感知', 'SENSOR FUSION'], ewSuite: ['宽频电子战套件', 'EW SUITE'],
    stealthStrike: ['隐身反跑道专精', 'STEALTH STRIKE'], tvc: ['矢量推力', 'TVC'], stealthAir: ['隐身制空', 'STEALTH AIR SUPERIORITY'],
    stealthUCAV: ['隐身无人僚机', 'STEALTH UCAV'], cheapUCAV: ['低成本消耗型', 'ATTRITABLE UCAV'], carrier: ['舰载起降', 'CARRIER'],
    multirole: ['多用途', 'MULTIROLE'], awacs: ['空中预警节点', 'AWACS NODE'],
    commandVariant: ['双座指挥平台', 'TWO-SEAT COMMAND'], adaptiveEngine: ['自适应变循环发动机', 'ADAPTIVE-CYCLE ENGINE'],
    aiCopilot: ['AI 副驾驶', 'AI COPILOT'], directedEnergy: ['机载定向能反导', 'DIRECTED-ENERGY PD'], quantumDatalink: ['量子数据链', 'QUANTUM DATALINK'], highEnergyLaser: ['机载高能激光炮', 'HIGH-ENERGY LASER']
  };
  // dims order: stealth, sensor, energy, maneuver, ew, payload, endurance, coop
  const DIM_DATA = {
    j20:   { dims: { stealth: 88, sensor: 92, energy: 90, maneuver: 92, ew: 78, payload: 82, endurance: 88, coop: 80 }, traits: ['supercruise', 'canard', 'aesa', 'datalink'] },
    j35:   { dims: { stealth: 86, sensor: 84, energy: 80, maneuver: 84, ew: 78, payload: 70, endurance: 82, coop: 84 }, traits: ['aesa', 'naval', 'datalink'] },
    j16:   { dims: { stealth: 25, sensor: 88, energy: 78, maneuver: 74, ew: 88, payload: 96, endurance: 92, coop: 82 }, traits: ['heavyStrike', 'ewPod', 'aesa'] },
    j10c:  { dims: { stealth: 42, sensor: 78, energy: 74, maneuver: 90, ew: 66, payload: 60, endurance: 66, coop: 60 }, traits: ['canard', 'dsi', 'lightDogfighter'] },
    j36:   { dims: { stealth: 82, sensor: 98, energy: 99, maneuver: 86, ew: 88, payload: 94, endurance: 94, coop: 95 }, traits: ['triEngine', 'supercruise', 'tailless', 'aesa', 'droneMother', 'sensorFusion'] },
    j50:   { dims: { stealth: 88, sensor: 95, energy: 98, maneuver: 97, ew: 88, payload: 86, endurance: 90, coop: 92 }, traits: ['tailless', 'supercruise', 'tvc', 'aesa', 'datalink'] },
    j36b:  { dims: { stealth: 84, sensor: 99, energy: 97, maneuver: 84, ew: 96, payload: 96, endurance: 95, coop: 99 }, traits: ['triEngine', 'supercruise', 'tailless', 'aesa', 'droneMother', 'sensorFusion', 'ewSuite', 'datalink', 'commandVariant'] },
    f47:   { dims: { stealth: 95, sensor: 96, energy: 94, maneuver: 88, ew: 98, payload: 80, endurance: 90, coop: 98 }, traits: ['supercruise', 'tailless', 'ewSuite', 'droneMother', 'sensorFusion'] },
    faxx:  { dims: { stealth: 91, sensor: 96, energy: 94, maneuver: 93, ew: 90, payload: 88, endurance: 92, coop: 94 }, traits: ['supercruise', 'tailless', 'naval', 'sensorFusion', 'datalink'] },
    td7e:  { dims: { stealth: 94, sensor: 99, energy: 100, maneuver: 94, ew: 96, payload: 97, endurance: 99, coop: 99 }, traits: ['adaptiveEngine', 'supercruise', 'tailless', 'aesa', 'droneMother', 'sensorFusion', 'ewSuite', 'aiCopilot', 'directedEnergy', 'highEnergyLaser', 'quantumDatalink'] },
    td7w:  { dims: { stealth: 97, sensor: 98, energy: 96, maneuver: 92, ew: 99, payload: 93, endurance: 97, coop: 100 }, traits: ['adaptiveEngine', 'supercruise', 'tailless', 'aesa', 'droneMother', 'sensorFusion', 'ewSuite', 'aiCopilot', 'directedEnergy', 'highEnergyLaser', 'quantumDatalink'] },
    f35:   { dims: { stealth: 92, sensor: 97, energy: 70, maneuver: 68, ew: 88, payload: 76, endurance: 82, coop: 92 }, traits: ['sensorFusion', 'stealthStrike', 'ewSuite', 'datalink'] },
    f22:   { dims: { stealth: 90, sensor: 78, energy: 93, maneuver: 97, ew: 68, payload: 78, endurance: 76, coop: 70 }, traits: ['supercruise', 'tvc', 'stealthAir'] },
    fa18e: { dims: { stealth: 35, sensor: 80, energy: 70, maneuver: 84, ew: 74, payload: 84, endurance: 82, coop: 78 }, traits: ['carrier', 'multirole'] },
    gj11:  { dims: { stealth: 86, sensor: 84, energy: 76, maneuver: 84, ew: 70, payload: 74, endurance: 78, coop: 97 }, traits: ['tailless', 'stealthUCAV', 'sensorFusion'] },
    fh97a: { dims: { stealth: 88, sensor: 92, energy: 84, maneuver: 90, ew: 84, payload: 82, endurance: 82, coop: 99 }, traits: ['stealthUCAV', 'sensorFusion', 'datalink'] },
    mq28:  { dims: { stealth: 80, sensor: 84, energy: 74, maneuver: 84, ew: 70, payload: 80, endurance: 76, coop: 94 }, traits: ['cheapUCAV', 'sensorFusion', 'datalink'] },
    fh97q: { dims: { stealth: 92, sensor: 98, energy: 90, maneuver: 94, ew: 90, payload: 88, endurance: 90, coop: 100 }, traits: ['stealthUCAV', 'sensorFusion', 'datalink', 'quantumDatalink'] },
    mq28q: { dims: { stealth: 86, sensor: 96, energy: 88, maneuver: 92, ew: 84, payload: 86, endurance: 84, coop: 99 }, traits: ['cheapUCAV', 'sensorFusion', 'datalink', 'quantumDatalink'] },
    e7:    { dims: { stealth: 8, sensor: 99, energy: 36, maneuver: 22, ew: 76, payload: 10, endurance: 86, coop: 99 }, traits: ['awacs'] },
    kj500: { dims: { stealth: 8, sensor: 97, energy: 36, maneuver: 22, ew: 72, payload: 10, endurance: 84, coop: 96 }, traits: ['awacs'] },
    kj3000: { dims: { stealth: 10, sensor: 100, energy: 42, maneuver: 22, ew: 96, payload: 10, endurance: 92, coop: 100 }, traits: ['awacs', 'quantumDatalink', 'sensorFusion', 'ewSuite'] },
    e7x:   { dims: { stealth: 10, sensor: 100, energy: 42, maneuver: 22, ew: 96, payload: 10, endurance: 92, coop: 100 }, traits: ['awacs', 'quantumDatalink', 'sensorFusion', 'ewSuite'] }
  };
  for (const id of Object.keys(DIM_DATA)) { if (AIRCRAFT[id]) { AIRCRAFT[id].dims = DIM_DATA[id].dims; AIRCRAFT[id].traits = DIM_DATA[id].traits; } }

  function dimsOf(ac) { return (ac && ac.dims) || { stealth: 50, sensor: 50, energy: 50, maneuver: 50, ew: 50, payload: 50, endurance: 50, coop: 50 }; }
  function traitsOf(ac) { return Array.isArray(ac && ac.traits) ? ac.traits : []; }
  function hasTrait(ac, t) { return traitsOf(ac).indexOf(t) >= 0; }
  // Five derived captain-facing ratings (0-100) for quick comparison.
  function derivedOf(ac) {
    const d = dimsOf(ac), t = traitsOf(ac);
    const air = Math.round(0.30 * d.maneuver + 0.25 * d.energy + 0.20 * d.sensor + 0.15 * d.payload + 0.10 * d.ew);
    let strike = 0.30 * d.stealth + 0.25 * d.payload + 0.15 * d.energy + 0.15 * d.ew + 0.15 * d.coop;
    if (t.indexOf('stealthStrike') >= 0) strike += 12;
    if (t.indexOf('heavyStrike') >= 0) strike += 8;
    const aware = Math.round(0.45 * d.sensor + 0.30 * d.coop + 0.25 * d.ew);
    const survive = Math.round(0.35 * d.stealth + 0.30 * d.ew + 0.20 * d.maneuver + 0.15 * d.endurance);
    const sustain = Math.round(0.55 * d.endurance + 0.25 * d.coop + 0.20 * d.payload);
    return { air, strike: Math.round(clamp(strike, 0, 100)), aware, survive, sustain };
  }
  // Runtime multipliers derived from dimensions + signature traits. Every
  // consumer reads these values; they are intentionally bounded for balance.
  function modsOf(ac) {
    const d = dimsOf(ac), t = traitsOf(ac);
    const has = k => t.indexOf(k) >= 0;
    const supercruise = has('supercruise'), tri = has('triEngine'), tvc = has('tvc'), canard = has('canard');
    const fusion = has('sensorFusion'), ewSuite = has('ewSuite'), mother = has('droneMother'), datalink = has('datalink');
    const adaptive = has('adaptiveEngine'), aiCopilot = has('aiCopilot'), directedEnergy = has('directedEnergy'), quantum = has('quantumDatalink'), commandVar = has('commandVariant');
    const clampf = (v, a, b) => clamp(v, a, b);
    const sensorLock = clampf(1 + (80 - d.sensor) * 0.004, 0.78, 1.22) * (fusion ? 0.92 : 1) * (aiCopilot ? 0.90 : 1) * (quantum ? 0.96 : 1) * (commandVar ? 0.96 : 1);
    const turn = clampf(1 + (d.maneuver - 80) * 0.004, 0.78, 1.22) * (tvc ? 1.05 : 1) * (canard ? 1.03 : 1);
    const accel = clampf(1 + (d.energy - 80) * 0.0045, 0.78, 1.2) * (adaptive ? 1.06 : 1);
    const milMul = clampf(1 + (d.energy - 80) * 0.002, 0.90, 1.08) * (supercruise ? 1.04 : 1) * (adaptive ? 1.05 : 1);
    const abSpeed = clampf(1 + (d.energy - 80) * 0.002, 0.92, 1.08) * (tri ? 1.03 : 1) * (adaptive ? 1.04 : 1);
    const abBurn = clampf(1 + (80 - d.energy) * 0.005, 0.62, 1.32) * clampf(1 + (80 - d.endurance) * 0.006, 0.72, 1.35) * (supercruise ? 0.90 : 1) * (tri ? 0.92 : 1) * (adaptive ? 0.80 : 1);
    const abRecharge = clampf(1 + (d.endurance - 80) * 0.004, 0.8, 1.25) * (adaptive ? 1.12 : 1);
    const reload = clampf(1.18 - d.payload / 400, 0.8, 1.2) * (aiCopilot ? 0.88 : 1) * (quantum ? 0.95 : 1);
    const flareRadius = clampf(0.78 + d.ew / 260, 0.85, 1.30) * (ewSuite ? 1.12 : 1);
    const flareCd = clampf(1.16 - d.ew / 300, 0.72, 1.25);
    const stealthAcq = clampf(0.48 + 0.72 * (1 - d.stealth / 100), 0.42, 1.15);
    const ewRange = clampf(1.06 - d.ew * 0.0015, 0.86, 1.06) * (ewSuite ? 0.92 : 1);
    const enemyMissileRange = stealthAcq * ewRange;
    const enemyMissileTurn = clampf(0.80 + d.ew * 0.0022, 0.82, 1.05) * (ewSuite ? 0.9 : 1) * (directedEnergy ? 0.92 : 1);
    const markerRange = 580 * clampf(0.72 + d.sensor / 250, 0.82, 1.22);
    const radarMul = clampf(0.72 + d.sensor / 300, 0.85, 1.15);
    const wingDmg = clampf(1 + (d.coop - 75) * 0.004, 0.88, 1.15) * (mother ? 1.10 : 1) * (quantum ? 1.22 : 1) * (commandVar ? 1.10 : 1);
    const wingCd = clampf(1.12 - d.coop / 450, 0.76, 1.05) * (datalink ? 0.95 : 1) * (quantum ? 0.78 : 1) * (commandVar ? 0.88 : 1);
    const wearMul = clampf(1.12 - d.endurance / 500, 0.82, 1.05) * (adaptive ? 0.92 : 1);
    const debuffMul = clampf(1.35 - d.ew / 160, 0.45, 1.15) * (quantum ? 0.90 : 1);
    // v0.22 — 7th-gen directed-energy point defence (consumed by AirWar.update)
    const deRadius = directedEnergy ? 240 : 0;
    const deCd = directedEnergy ? 2.8 : 0;
    return { sensorLock, turn, accel, milMul, abSpeed, abBurn, abRecharge, reload, flareRadius, flareCd, stealthAcq, ewRange, enemyMissileRange, enemyMissileTurn, markerRange, radarMul, wingDmg, wingCd, wearMul, debuffMul, deRadius, deCd };
  }
  function traitLabels(ac) { return traitsOf(ac).map(k => TRAIT_LABELS[k] ? TRAIT_LABELS[k][0] : k); }
  function traitLabelsEn(ac) { return traitsOf(ac).map(k => TRAIT_LABELS[k] ? TRAIT_LABELS[k][1] : k); }
  BP.AirDims = { META: DIM_META, TRAIT_LABELS, dimsOf, traitsOf, hasTrait, derivedOf, modsOf, traitLabels, traitLabelsEn };
  const AIRCRAFT_LIST = Object.keys(AIRCRAFT).map(k => AIRCRAFT[k]);
  const PLAYER_IDS = ['j20', 'j35', 'j16', 'j10c', 'j36', 'j50', 'j36b', 'td7e', 'f47', 'faxx', 'td7w'];

  // --------------------------------------------------------------------------
  // Procedural model helpers
  // --------------------------------------------------------------------------
  const texCache = new Map(), matCache = new Map(), geoCache = new Map();
  function panelTexture(key, baseHex, lineHex, accentHex) {
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const base = '#' + baseHex.toString(16).padStart(6, '0');
    x.fillStyle = base; x.fillRect(0, 0, 256, 256);
    // subtle tonal noise / weathering
    for (let i = 0; i < 120; i++) {
      x.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},${0.012 + (i % 5) * 0.004})`;
      x.fillRect((i * 53) % 256, (i * 97) % 256, 12 + (i % 4) * 18, 2 + (i % 3) * 3);
    }
    // panel seams
    x.strokeStyle = 'rgba(' + ((lineHex >> 16) & 255) + ',' + ((lineHex >> 8) & 255) + ',' + (lineHex & 255) + ',0.52)';
    x.lineWidth = 1.2;
    for (let i = 0; i <= 256; i += 32) { x.beginPath(); x.moveTo(i + 0.5, 0); x.lineTo(i + 0.5, 256); x.stroke(); x.beginPath(); x.moveTo(0, i + 0.5); x.lineTo(256, i + 0.5); x.stroke(); }
    x.strokeStyle = 'rgba(0,0,0,0.30)'; x.lineWidth = 2;
    for (let i = 16; i < 256; i += 64) { x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
    // rivet dots
    x.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 8; i < 256; i += 32) for (let j = 8; j < 256; j += 32) { x.beginPath(); x.arc(i, j, 1.0, 0, 6.28); x.fill(); }
    // low-vis hazard / formation accent strip
    if (accentHex != null) { x.fillStyle = 'rgba(' + ((accentHex >> 16) & 255) + ',' + ((accentHex >> 8) & 255) + ',' + (accentHex & 255) + ',0.34)'; x.fillRect(0, 118, 256, 5); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.anisotropy = 4;
    texCache.set(key, t); return t;
  }
  function insigniaTexture(key, side) {
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.clearRect(0, 0, 128, 128); x.globalAlpha = 0.58;
    const col = side === 'east' ? '#d8b34a' : '#b7c4cc';
    const drawStar = (cx, cy, r, rot) => { x.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.42 : r; const a = -Math.PI / 2 + i * Math.PI / 5 + (rot || 0); const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); } x.closePath(); };
    x.fillStyle = col; x.strokeStyle = col; x.lineWidth = 6;
    if (side === 'east') { drawStar(64, 42, 23, 0); x.fill(); x.beginPath(); x.moveTo(22, 84); x.lineTo(106, 84); x.stroke(); x.beginPath(); x.moveTo(34, 98); x.lineTo(94, 98); x.stroke(); }
    else { drawStar(46, 64, 24, 0); x.fill(); x.fillRect(66, 56, 42, 16); x.strokeStyle = '#1b2329'; x.lineWidth = 3; x.strokeRect(66, 56, 42, 16); x.fillStyle = col; x.fillRect(84, 48, 6, 32); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; texCache.set(key, t); return t;
  }
  function getMats(id) {
    if (matCache.has(id)) return matCache.get(id);
    const cfg = {
      j20: [0x59646b, 0x2b3338, 0x3d484f, 0x7a5a2c], j35: [0x6d7d88, 0x2e3940, 0x4f5f6a, 0x8a6b38], j16: [0x4e5f6c, 0x242e35, 0x34454f, 0x7d6236],
      j10c: [0x87959d, 0x39454c, 0x5e6b73, 0x8f7540], j36: [0x46535c, 0x1d2429, 0x2f3a40, 0x66757c], f47: [0x3e4448, 0x1c2023, 0x2b3135, 0x606a70], f35: [0x4d565c, 0x242b2f, 0x373f44, 0x6f787e],
      j50: [0x4e5f68, 0x202a30, 0x34444c, 0x5a8a92], j36b: [0x414e57, 0x1a2227, 0x2c373d, 0x75603a], faxx: [0x536069, 0x222a30, 0x3a4650, 0x7d858a],
      fh97a: [0x3f4a52, 0x1b2227, 0x2c363d, 0x0d1012], td7e: [0x3a4852, 0x141b20, 0x25323b, 0x4fb9c4], td7w: [0x353f46, 0x13181c, 0x222c32, 0x8d989f],
      f22: [0x485258, 0x22292d, 0x333c42, 0x697278], fa18e: [0x64737c, 0x2c363d, 0x46535c, 0x76848c], gj11: [0x40494f, 0x1e2428, 0x2d353a, 0x0d1012],
      mq28: [0x7d8a91, 0x3a444a, 0x5d686e, 0x22292d], e7: [0x7c898f, 0x3b464c, 0x59666d, 0x4f5a60]
    }[id] || [0x59646b, 0x2b3338, 0x3d484f, 0x7a5a2c];
    const [base, dark, wing, line] = cfg; const side = (AIRCRAFT[id] && AIRCRAFT[id].faction) || 'east';
    const tx = panelTexture('tex_' + id, base, line, side === 'east' ? 0x55b7c0 : 0x909aa0);
    const txW = panelTexture('texW_' + id, wing, line, null);
    const m = {
      skin: new THREE.MeshStandardMaterial({ map: tx, color: 0xffffff, metalness: 0.46, roughness: 0.44 }),
      wing: new THREE.MeshStandardMaterial({ map: txW, color: 0xffffff, metalness: 0.42, roughness: 0.47, side: THREE.DoubleSide }),
      dark: new THREE.MeshStandardMaterial({ color: dark, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide }),
      glass: new THREE.MeshStandardMaterial({ color: 0x12262f, metalness: 0.9, roughness: 0.08, emissive: 0x123a46, emissiveIntensity: 0.55, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
      nozzle: new THREE.MeshStandardMaterial({ color: 0x3c4145, metalness: 0.85, roughness: 0.34, side: THREE.DoubleSide }),
      inner: new THREE.MeshBasicMaterial({ color: 0x090c0e }),
      accent: new THREE.MeshStandardMaterial({ color: side === 'east' ? 0x4ba9b3 : 0x8a9499, metalness: 0.4, roughness: 0.45 }),
      tire: new THREE.MeshStandardMaterial({ color: 0x141719, roughness: 0.9 }),
      strut: new THREE.MeshStandardMaterial({ color: 0x8e979c, metalness: 0.8, roughness: 0.32 }),
      decalE: new THREE.MeshBasicMaterial({ map: insigniaTexture('ins_east', 'east'), transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      decalW: new THREE.MeshBasicMaterial({ map: insigniaTexture('ins_west', 'west'), transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      red: new THREE.MeshBasicMaterial({ color: 0xff5148, toneMapped: false }), green: new THREE.MeshBasicMaterial({ color: 0x63ff9a, toneMapped: false }),
      white: new THREE.MeshBasicMaterial({ color: 0xfff0c8, toneMapped: false })
    };
    matCache.set(id, m); return m;
  }
  function cacheGeo(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }

  function loftGeometry(sections, radial = 16) {
    const pos = [], uv = [], idx = []; const rings = sections.length;
    for (let s = 0; s < rings; s++) {
      const sec = sections[s], n = sec.n || 2.5;
      for (let j = 0; j <= radial; j++) {
        const a = j / radial * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const x = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / n) * sec.w;
        const y = (sec.y || 0) + Math.sign(sa) * Math.pow(Math.abs(sa), 2 / n) * (sa >= 0 ? sec.ht : sec.hb);
        pos.push(x, y, sec.z); uv.push(j / radial * 2, s / Math.max(1, rings - 1) * 2);
      }
    }
    const row = radial + 1;
    for (let s = 0; s < rings - 1; s++) for (let j = 0; j < radial; j++) {
      const a = s * row + j, b = a + row, c = a + 1, d = b + 1; idx.push(a, b, c, b, d, c);
    }
    // nose and tail caps
    for (const [s, flip] of [[0, false], [rings - 1, true]]) {
      const sec = sections[s]; const ci = pos.length / 3; pos.push(0, sec.y || 0, sec.z); uv.push(0.5, 0.5);
      for (let j = 0; j < radial; j++) { const a = s * row + j, b = a + 1; if (flip) idx.push(ci, a, b); else idx.push(ci, b, a); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function planformGeometry(pts, thick, bevel) {
    const shape = new THREE.Shape(); pts.forEach((p, i) => { if (i === 0) shape.moveTo(p[0], -p[1]); else shape.lineTo(p[0], -p[1]); }); shape.closePath();
    const b = bevel != null ? bevel : Math.min(0.06, thick * 0.42);
    const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: b > 0, bevelThickness: b * 0.65, bevelSize: b, bevelSegments: 1, curveSegments: 2 });
    g.rotateX(-Math.PI / 2); g.translate(0, -thick / 2, 0); g.computeVertexNormals(); return g;
  }
  function finGeometry(ptsZY, thick) {
    const shape = new THREE.Shape(); ptsZY.forEach((p, i) => { const sx = -p[0], sy = p[1]; if (i === 0) shape.moveTo(sx, sy); else shape.lineTo(sx, sy); }); shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1 });
    g.translate(0, 0, -thick / 2); g.rotateY(Math.PI / 2); g.computeVertexNormals(); return g;
  }
  function intakeLipGeometry(w, h, d) {
    const shape = new THREE.Shape();
    shape.moveTo(-w * 0.5, -h * 0.42); shape.lineTo(w * 0.48, -h * 0.46); shape.lineTo(w * 0.42, h * 0.46); shape.lineTo(-w * 0.46, h * 0.4); shape.closePath();
    const hole = new THREE.Path(); hole.moveTo(-w * 0.34, -h * 0.28); hole.lineTo(w * 0.32, -h * 0.31); hole.lineTo(w * 0.28, h * 0.3); hole.lineTo(-w * 0.31, h * 0.26); hole.closePath(); shape.holes.push(hole);
    return new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.025, bevelSegments: 1 });
  }
  function addMesh(parent, geo, material, x, y, z, rx, ry, rz, sx, sy, sz) {
    const m = new THREE.Mesh(geo, material); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); parent.add(m); return m;
  }
  function addCylZ(parent, mat, r1, r2, len, x, y, z, seg) {
    const g = cacheGeo('cyl_' + r1 + '_' + r2 + '_' + len + '_' + (seg || 16), () => { const c = new THREE.CylinderGeometry(r1, r2, len, seg || 16, 1, true); c.rotateX(Math.PI / 2); return c; });
    return addMesh(parent, g, mat, x, y, z);
  }
  function addDSI(body, M, sx, x, y, z, w, h, zBack) {
    // DSI bump (compression hump) + trapezoid inlet lip + dark duct
    const bump = addMesh(body, cacheGeo('dsiBump', () => new THREE.SphereGeometry(1, 14, 10)), M.skin, x, y, z + 0.42, 0, sx * 0.06, 0, w * 0.6, h * 0.56, 1.02);
    const lip = addMesh(body, cacheGeo('dsiLip_' + w + '_' + h, () => intakeLipGeometry(w, h, 0.30)), M.wing, x, y - 0.03, z - 0.14, 0, sx * -0.07, 0);
    const duct = addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, x, y - 0.03, z + 0.30, 0, sx * -0.07, 0, w * 0.62, h * 0.56, 1.3);
    const hole = addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, x + sx * 0.01, y - 0.03, z + 0.02, 0, sx * -0.07, 0, w * 0.50, h * 0.44, 0.12);
    return [bump, lip, duct, hole];
  }
  function addGear(body, M, A, cfg) {
    const gear = new THREE.Group(); body.add(gear);
    const wheelGeo = cacheGeo('wheel', () => { const g = new THREE.CylinderGeometry(0.26, 0.26, 0.15, 14); g.rotateZ(Math.PI / 2); return g; });
    const strutGeo = cacheGeo('strut', () => new THREE.CylinderGeometry(0.045, 0.045, 1, 6));
    const one = (x, z, len, pair) => {
      addMesh(gear, strutGeo, M.strut, x, -len * 0.5, z, 0, 0, 0, 1, len, 1);
      if (pair) { addMesh(gear, wheelGeo, M.tire, x - 0.14, -len, z); addMesh(gear, wheelGeo, M.tire, x + 0.14, -len, z); }
      else addMesh(gear, wheelGeo, M.tire, x, -len, z);
      // gear bay door hint
      addMesh(gear, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, x, -len * 0.35, z, 0, 0, 0, pair ? 0.72 : 0.42, 0.025, 0.72);
    };
    const cl = cfg.clearance || 1.15;
    one(0, cfg.noseZ != null ? cfg.noseZ : 3.2, cl - 0.26, false);
    one(-(cfg.mainX || 1.15), cfg.mainZ != null ? cfg.mainZ : -0.55, cl - 0.26, true);
    one((cfg.mainX || 1.15), cfg.mainZ != null ? cfg.mainZ : -0.55, cl - 0.26, true);
    return gear;
  }
  function addMissile(body, M, x, y, z, len, light) {
    const g = new THREE.Group(); g.position.set(x, y, z); body.add(g);
    addCylZ(g, light ? M.accent : M.white, 0.07, 0.07, len, 0, 0, 0, 8);
    addMesh(g, cacheGeo('noseCone', () => { const c = new THREE.ConeGeometry(0.07, 0.28, 8); c.rotateX(Math.PI / 2); return c; }), M.white, 0, 0, len * 0.5 + 0.12);
    for (let k = 0; k < 4; k++) addMesh(g, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, Math.cos(k * Math.PI / 2) * 0.10, Math.sin(k * Math.PI / 2) * 0.10, -len * 0.38, 0, 0, k * Math.PI / 2, 0.02, 0.17, 0.28);
    return g;
  }
  function addNozzle(body, M, x, y, z, r, len, flat) {
    const g = new THREE.Group(); g.position.set(x, y, z); body.add(g);
    const outer = cacheGeo('noz_' + r + '_' + len + '_' + (flat ? 'f' : 'c'), () => { const c = new THREE.CylinderGeometry(r * 0.84, r, len, 16, 1, true); c.rotateX(Math.PI / 2); return c; });
    const n = addMesh(g, outer, M.nozzle, 0, 0, 0, 0, 0, 0, flat ? 1.22 : 1, flat ? 0.62 : 1, 1);
    addMesh(g, cacheGeo('innerCone', () => { const c = new THREE.ConeGeometry(0.72, 1, 16, 1, true); c.rotateX(-Math.PI / 2); return c; }), M.inner, 0, 0, -0.1, 0, 0, 0, r * 0.9, r * 0.9, len * 0.72);
    // serrated petals
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; addMesh(g, cacheGeo('petal', () => new THREE.BoxGeometry(0.09, 0.035, 0.18)), M.nozzle, Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98 * (flat ? 0.62 : 1), -len * 0.5, 0, 0, a + Math.PI / 2); }
    return g;
  }
  function addDecal(body, M, side, x, y, z, scale, sx) {
    const mat = side === 'east' ? M.decalE : M.decalW;
    const g = cacheGeo('decal', () => new THREE.PlaneGeometry(1, 1));
    return addMesh(body, g, mat, x, y, z, -Math.PI / 2, 0, 0, scale, scale, 1);
  }
  function addCanopy(body, M, x, y, z, w, h, l) {
    addMesh(body, cacheGeo('canopy', () => new THREE.SphereGeometry(1, 18, 12)), M.glass, x, y, z, 0, 0, 0, w, h, l);
    // canopy sill frame
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, x, y - h * 0.42, z, 0, 0, 0, w * 1.72, 0.06, l * 1.3);
    // pilot helmet + ejection seat silhouette
    addMesh(body, cacheGeo('helmet', () => new THREE.SphereGeometry(1, 10, 8)), M.dark, x, y + 0.02, z + l * 0.26, 0, 0, 0, 0.16, 0.17, 0.18);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, x, y - h * 0.22, z - l * 0.08, 0, 0, 0, w * 0.8, h * 0.36, l * 0.42);
  }

  // --------------------------------------------------------------------------
  // Individual airframes — planforms follow published / air-show silhouettes
  // --------------------------------------------------------------------------
  function buildJ20(M, root, body) {
    const fus = cacheGeo('j20_fus', () => loftGeometry([
      { z: 5.75, w: 0.03, ht: 0.03, hb: 0.03, y: 0.0, n: 2 }, { z: 5.15, w: 0.15, ht: 0.13, hb: 0.11, y: 0.0, n: 2.4 }, { z: 4.2, w: 0.35, ht: 0.27, hb: 0.23, y: 0.02, n: 2.8 },
      { z: 3.0, w: 0.62, ht: 0.39, hb: 0.37, y: 0.04, n: 2.8 }, { z: 2.1, w: 0.84, ht: 0.48, hb: 0.44, y: 0.04, n: 2.7 }, { z: 0.8, w: 1.04, ht: 0.48, hb: 0.50, y: 0.0, n: 2.6 },
      { z: -1.2, w: 1.18, ht: 0.42, hb: 0.48, y: 0.0, n: 2.7 }, { z: -3.3, w: 1.12, ht: 0.36, hb: 0.42, y: 0.0, n: 2.7 }, { z: -4.92, w: 0.80, ht: 0.30, hb: 0.31, y: 0.0, n: 2.5 }
    ], 18));
    addMesh(body, fus, M.skin);
    // sharp chined forebody
    const chinePts = [[0.34, 4.65], [0.72, 3.35], [0.98, 1.5], [0.92, 0.1], [0.58, 4.65], [0.34, 0.1]];
    for (const sx of [-1, 1]) { const m = addMesh(body, cacheGeo('j20_chine', () => planformGeometry(chinePts, 0.075, 0.02)), M.wing, 0, -0.02, 0); m.scale.x = sx; }
    addCanopy(body, M, 0, 0.43, 2.38, 0.43, 0.34, 1.18);
    for (const sx of [-1, 1]) {
      addDSI(body, M, sx, sx * 1.02, -0.12, 1.55, 0.56, 0.48, -0.7);
      // canards
      const can = cacheGeo('j20_canard', () => planformGeometry([[0.84, 2.35], [2.16, 2.20], [2.04, 1.56], [0.88, 1.44]], 0.075, 0.025));
      const cm = addMesh(body, can, M.wing, 0.06, 0.20, 0, 0, sx * -0.08, sx * 0.095); cm.scale.x = sx;
      // cropped delta main wing
      const wingG = cacheGeo('j20_wing', () => planformGeometry([[0.86, 1.32], [5.98, -1.78], [5.74, -2.56], [1.02, -3.06]], 0.13, 0.045));
      const wm = addMesh(body, wingG, M.wing, 0, -0.03, 0, 0, 0, -0.035); wm.scale.x = sx;
      // flap seam strip + nav light
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.4, -0.03, -2.52, 0, sx * 0.45, 0, 3.0, 0.02, 0.06);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 5.92, -0.05, -1.96, 0, 0, 0, 0.09);
      // canted twin vertical tails (all-moving)
      const finG = cacheGeo('j20_fin', () => finGeometry([[-1.72, 0.35], [-3.42, 0.35], [-4.48, 1.78], [-3.10, 1.78]], 0.09));
      addMesh(body, finG, M.wing, sx * 1.04, 0.05, 0, 0, 0, -sx * 0.27);
      // under-wing pylon + PL-15
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 2.55, -0.22, -1.30, 0, sx * 0.48, 0, 0.13, 0.22, 1.25);
      addMissile(body, M, sx * 2.58, -0.40, -1.28, 2.7, false);
      // tail ventral strake
      const vs = cacheGeo('j20_ventral', () => finGeometry([[-2.9, -0.28], [-4.75, -0.30], [-4.55, -0.62], [-3.0, -0.52]], 0.06));
      addMesh(body, vs, M.wing, sx * 0.52, 0.02, 0, 0, 0, sx * 0.22);
      // weapon-bay door seam
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 0.36, -0.49, -0.5, 0, 0, 0, 0.45, 0.025, 2.45);
      // nozzles + afterburner anchors
      addNozzle(body, M, sx * 0.50, 0.0, -5.28, 0.42, 0.95, false);
    }
    addDecal(body, M, 'east', 3.75, 0.045, -1.72, 1.15);
    addDecal(body, M, 'east', -3.75, 0.045, -1.72, 1.15);
    // nose pitot + IRST + EOTS
    addCylZ(body, M.strut, 0.018, 0.03, 0.7, 0, 0.02, 6.05, 6);
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 12, 8)), M.dark, 0, 0.14, 3.95, 0, 0, 0, 0.16, 0.12, 0.28);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, 0, -0.40, 3.15, 0.3, 0, 0, 0.34, 0.12, 0.52);
    // aft beavertail / spine IFF
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.accent, 0, 0.45, -2.3, 0, 0, 0, 0.30, 0.04, 2.4);
    return addGear(body, M, AIRCRAFT.j20, { clearance: 1.26, noseZ: 3.1, mainX: 1.22, mainZ: -0.65 });
  }
  function buildJ35(M, root, body) {
    const fus = cacheGeo('j35_fus', () => loftGeometry([
      { z: 5.35, w: 0.03, ht: 0.03, hb: 0.03, y: 0, n: 2 }, { z: 4.8, w: 0.14, ht: 0.12, hb: 0.11, y: 0, n: 2.4 }, { z: 3.9, w: 0.33, ht: 0.26, hb: 0.23, y: 0.02, n: 2.8 },
      { z: 2.8, w: 0.60, ht: 0.39, hb: 0.37, y: 0.04, n: 2.8 }, { z: 1.95, w: 0.80, ht: 0.50, hb: 0.44, y: 0.03, n: 2.7 }, { z: 0.6, w: 0.97, ht: 0.46, hb: 0.48, y: 0, n: 2.6 },
      { z: -1.3, w: 1.02, ht: 0.38, hb: 0.42, y: 0, n: 2.7 }, { z: -3.1, w: 0.95, ht: 0.32, hb: 0.36, y: 0, n: 2.7 }, { z: -4.6, w: 0.68, ht: 0.27, hb: 0.27, y: 0, n: 2.5 }
    ], 18));
    addMesh(body, fus, M.skin);
    const chinePts = [[0.32, 4.35], [0.7, 3.05], [0.92, 1.4], [0.86, 0.2], [0.55, 4.35], [0.31, 0.2]];
    for (const sx of [-1, 1]) { const m = addMesh(body, cacheGeo('j35_chine', () => planformGeometry(chinePts, 0.07, 0.02)), M.wing, 0, -0.02, 0); m.scale.x = sx; }
    addCanopy(body, M, 0, 0.45, 2.25, 0.45, 0.38, 1.28);
    for (const sx of [-1, 1]) {
      addDSI(body, M, sx, sx * 0.94, -0.11, 1.35, 0.52, 0.46, -0.65);
      // clipped trapezoid wing with fold line
      const wingG = cacheGeo('j35_wing', () => planformGeometry([[0.82, 1.28], [5.28, -1.55], [5.02, -2.24], [0.96, -2.72]], 0.115, 0.04));
      const wm = addMesh(body, wingG, M.wing, 0, -0.025, 0, 0, 0, -0.03); wm.scale.x = sx;
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.55, 0.0, -1.78, 0, sx * 0.44, 0, 0.045, 0.025, 1.15); // wing-fold seam
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.0, -0.025, -2.2, 0, sx * 0.44, 0, 2.5, 0.02, 0.05);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 5.23, -0.04, -1.72, 0, 0, 0, 0.08);
      // canted twin tails (shorter than J-20)
      const finG = cacheGeo('j35_fin', () => finGeometry([[-1.55, 0.3], [-3.05, 0.3], [-4.05, 1.62], [-2.86, 1.62]], 0.085));
      addMesh(body, finG, M.wing, sx * 0.92, 0.05, 0, 0, 0, -sx * 0.30);
      const vs = cacheGeo('j35_ventral', () => finGeometry([[-2.5, -0.26], [-4.25, -0.28], [-4.05, -0.56], [-2.6, -0.46]], 0.055));
      addMesh(body, vs, M.wing, sx * 0.46, 0.02, 0, 0, 0, sx * 0.22);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 2.25, -0.2, -1.1, 0, sx * 0.46, 0, 0.12, 0.2, 1.15);
      addMissile(body, M, sx * 2.28, -0.37, -1.08, 2.45, false);
      addNozzle(body, M, sx * 0.46, 0.0, -4.92, 0.37, 0.86, false);
    }
    addDecal(body, M, 'east', 3.35, 0.04, -1.52, 1.0); addDecal(body, M, 'east', -3.35, 0.04, -1.52, 1.0);
    addCylZ(body, M.strut, 0.016, 0.028, 0.6, 0, 0.02, 5.62, 6);
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 12, 8)), M.dark, 0, 0.12, 3.72, 0, 0, 0, 0.14, 0.11, 0.24);
    // arrestor hook under tail
    addCylZ(body, M.strut, 0.025, 0.03, 1.1, 0, -0.42, -4.2, 6);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.accent, 0, 0.41, -2.1, 0, 0, 0, 0.24, 0.035, 2.1);
    return addGear(body, M, AIRCRAFT.j35, { clearance: 1.18, noseZ: 3.0, mainX: 1.05, mainZ: -0.55 });
  }
  function buildJ36(M, root, body) {
    // J-36 (Chengdu 6th-gen demonstrator): tailless blended diamond wing, three engines
    // (dorsal intake + two side DSI), wide flat fuselage, no vertical tails, twin-wheel nose gear.
    const fus = cacheGeo('j36_fus', () => loftGeometry([
      { z: 5.95, w: 0.035, ht: 0.035, hb: 0.035, y: 0, n: 2 }, { z: 5.25, w: 0.22, ht: 0.14, hb: 0.14, y: 0, n: 2.7 }, { z: 4.25, w: 0.54, ht: 0.24, hb: 0.22, y: 0.01, n: 3.0 },
      { z: 2.95, w: 0.92, ht: 0.35, hb: 0.31, y: 0.02, n: 3.0 }, { z: 1.35, w: 1.30, ht: 0.40, hb: 0.33, y: 0, n: 2.8 }, { z: -0.7, w: 1.50, ht: 0.34, hb: 0.30, y: 0, n: 2.7 },
      { z: -2.7, w: 1.28, ht: 0.26, hb: 0.24, y: 0, n: 2.7 }, { z: -4.30, w: 0.80, ht: 0.20, hb: 0.17, y: 0, n: 2.5 }
    ], 18));
    addMesh(body, fus, M.skin);
    // wide chined forebody blending into the diamond wing
    for (const sx of [-1, 1]) {
      const chinePts = [[0.42, 4.55], [0.98, 3.0], [1.36, 1.15], [1.14, -0.65], [0.52, 4.55], [0.42, -0.65]];
      const cm = addMesh(body, cacheGeo('j36_chine', () => planformGeometry(chinePts, 0.115, 0.035)), M.wing, 0, -0.01, 0); cm.scale.x = sx;
      // broad blended diamond wing (single-piece cropped delta)
      const wingG = cacheGeo('j36_wing', () => planformGeometry([[0.92, 2.05], [5.98, -0.92], [5.62, -2.42], [1.28, -3.30]], 0.155, 0.058));
      const wm = addMesh(body, wingG, M.wing, 0, -0.01, 0, 0, 0, -0.02); wm.scale.x = sx;
      // split elevon / rudder seams on the aft trailing edge
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.45, -0.005, -2.34, 0, sx * 0.52, 0, 3.0, 0.025, 0.06);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 1.95, -0.005, -2.95, 0, sx * 0.22, 0, 1.3, 0.022, 0.05);
      // wingtip navigation light
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 5.90, -0.02, -1.02, 0, 0, 0, 0.085);
      // side DSI intakes under the chine
      addDSI(body, M, sx, sx * 0.98, -0.16, 1.25, 0.55, 0.42, -0.55);
      // flank 2D serrated nozzles
      addNozzle(body, M, sx * 0.66, -0.02, -4.86, 0.38, 0.74, true);
      // internal weapons bay seams
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 0.42, -0.33, -0.55, 0, 0, 0, 0.55, 0.025, 2.8);
      // conformal long-range missile rail (PL-17 pair per side)
      addMissile(body, M, sx * 2.95, -0.16, -1.28, 2.8, false);
      addMissile(body, M, sx * 2.95, -0.36, -1.28, 2.55, false);
    }
    // dorsal intake: raised spine hump + intake mouth at the leading edge
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.skin, 0, 0.35, 1.0, 0.10, 0, 0, 0.66, 0.30, 1.55);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, 0, 0.43, 1.68, 0.10, 0, 0, 0.48, 0.22, 0.34);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, 0, 0.43, 1.72, 0.10, 0, 0, 0.40, 0.16, 0.06);
    addCanopy(body, M, 0, 0.35, 2.48, 0.42, 0.25, 1.16);
    // center engine nozzle (third engine) set slightly higher under the aft deck
    addNozzle(body, M, 0, 0.08, -4.98, 0.34, 0.68, true);
    // dorsal spine accent + insignia
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.accent, 0, 0.40, -2.2, 0, 0, 0, 0.28, 0.035, 2.2);
    addDecal(body, M, 'east', 3.68, 0.052, -1.55, 1.15); addDecal(body, M, 'east', -3.68, 0.052, -1.55, 1.15);
    addCylZ(body, M.strut, 0.018, 0.03, 0.6, 0, 0.01, 5.98, 6);
    // electro-optical apertures
    for (const sx of [-1, 1]) addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.glass, sx * 0.26, 0.10, 4.36, 0, sx * 0.18, 0, 0.22, 0.07, 0.55);
    return addGear(body, M, AIRCRAFT.j36, { clearance: 1.18, noseZ: 3.1, mainX: 1.38, mainZ: -0.7 });
  }
  function buildF47(M, root, body) {
    // NGAD / F-47: tailless broad blended lambda planform + forward canards, no vertical tails.
    const fus = cacheGeo('f47_fus', () => loftGeometry([
      { z: 5.65, w: 0.04, ht: 0.04, hb: 0.04, y: 0, n: 2 }, { z: 5.0, w: 0.28, ht: 0.15, hb: 0.15, y: 0, n: 2.8 }, { z: 3.95, w: 0.66, ht: 0.24, hb: 0.23, y: 0.01, n: 3.0 },
      { z: 2.55, w: 1.04, ht: 0.34, hb: 0.32, y: 0.02, n: 3.0 }, { z: 1.0, w: 1.42, ht: 0.38, hb: 0.34, y: 0, n: 2.8 }, { z: -1.0, w: 1.58, ht: 0.32, hb: 0.30, y: 0, n: 2.7 },
      { z: -3.0, w: 1.32, ht: 0.24, hb: 0.22, y: 0, n: 2.7 }, { z: -4.45, w: 0.84, ht: 0.18, hb: 0.16, y: 0, n: 2.5 }
    ], 18));
    addMesh(body, fus, M.skin);
    // flattened chined leading-edge blending into lambda wing
    for (const sx of [-1, 1]) {
      const chinePts = [[0.48, 4.2], [1.05, 2.8], [1.50, 1.0], [1.16, -0.7], [0.54, 4.2], [0.44, -0.7]];
      const cm = addMesh(body, cacheGeo('f47_chine', () => planformGeometry(chinePts, 0.10, 0.03)), M.wing, 0, -0.01, 0); cm.scale.x = sx;
      // broad blended lambda wing (mostly one piece with fuselage reference)
      const wingG = cacheGeo('f47_wing', () => planformGeometry([[1.0, 1.9], [5.85, -1.42], [5.48, -2.55], [1.42, -3.28]], 0.15, 0.055));
      const wm = addMesh(body, wingG, M.wing, 0, -0.01, 0, 0, 0, -0.02); wm.scale.x = sx;
      // forward canards (small, swept)
      const canG = cacheGeo('f47_canard', () => planformGeometry([[0.62, 3.05], [1.86, 2.72], [1.72, 2.22], [0.66, 2.12]], 0.07, 0.025));
      const cm2 = addMesh(body, canG, M.wing, 0.04, 0.12, 0, 0, sx * -0.06, sx * 0.04); cm2.scale.x = sx;
      // no vertical tail; wingtip control surfaces & nav lights
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.55, -0.01, -2.42, 0, sx * 0.5, 0, 3.0, 0.025, 0.055);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 5.78, -0.01, -1.55, 0, 0, 0, 0.085);
      // flush 2D serrated nozzles under blended aft body
      addNozzle(body, M, sx * 0.55, -0.04, -4.60, 0.40, 0.72, true);
      // flush DSI intake along lower chine
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, sx * 1.05, -0.20, 1.25, 0, sx * 0.12, 0, 0.44, 0.18, 0.5);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 1.02, -0.23, 1.0, 0, sx * 0.12, 0, 0.52, 0.24, 1.0);
      // internal weapons bay seams
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 0.38, -0.32, -0.6, 0, 0, 0, 0.5, 0.025, 2.8);
      addMissile(body, M, sx * 3.1, -0.18, -1.48, 2.5, false);
    }
    addCanopy(body, M, 0, 0.34, 2.35, 0.43, 0.26, 1.15);
    addDecal(body, M, 'west', 3.72, 0.055, -1.62, 1.15); addDecal(body, M, 'west', -3.72, 0.055, -1.62, 1.15);
    addCylZ(body, M.strut, 0.018, 0.03, 0.55, 0, 0.01, 5.92, 6);
    // electro-optical windows
    for (const sx of [-1, 1]) addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.glass, sx * 0.34, 0.12, 4.42, 0, sx * 0.2, 0, 0.24, 0.08, 0.6);
    return addGear(body, M, AIRCRAFT.f47, { clearance: 1.12, noseZ: 3.15, mainX: 1.35, mainZ: -0.75 });
  }
  function buildJ50(M, root, body) {
    // v0.22 J-50 (Shenyang tailless 6th-gen): lambda wing, twin 2D TVC nozzles,
    // all-moving wingtip surfaces, side DSI intakes, no vertical tails.
    const fus = cacheGeo('j50_fus', () => loftGeometry([
      { z: 5.70, w: 0.035, ht: 0.035, hb: 0.035, y: 0, n: 2 }, { z: 5.05, w: 0.20, ht: 0.14, hb: 0.14, y: 0, n: 2.7 }, { z: 4.05, w: 0.52, ht: 0.24, hb: 0.22, y: 0.01, n: 3.0 },
      { z: 2.80, w: 0.88, ht: 0.35, hb: 0.31, y: 0.02, n: 3.0 }, { z: 1.25, w: 1.24, ht: 0.40, hb: 0.33, y: 0, n: 2.8 }, { z: -0.60, w: 1.42, ht: 0.34, hb: 0.30, y: 0, n: 2.7 },
      { z: -2.50, w: 1.18, ht: 0.26, hb: 0.24, y: 0, n: 2.7 }, { z: -4.05, w: 0.70, ht: 0.20, hb: 0.17, y: 0, n: 2.5 }
    ], 18));
    addMesh(body, fus, M.skin);
    for (const sx of [-1, 1]) {
      const chinePts = [[0.40, 4.55], [0.98, 3.0], [1.36, 1.15], [1.14, -0.65], [0.50, 4.55], [0.40, -0.65]];
      const cm = addMesh(body, cacheGeo('j50_chine', () => planformGeometry(chinePts, 0.11, 0.034)), M.wing, 0, -0.01, 0); cm.scale.x = sx;
      // lambda wing with cranked trailing edge
      const wingG = cacheGeo('j50_wing', () => planformGeometry([[0.94, 2.02], [5.42, -0.92], [5.18, -2.30], [3.10, -2.62], [1.26, -3.10]], 0.145, 0.052));
      const wm = addMesh(body, wingG, M.wing, 0, -0.01, 0, 0, 0, -0.022); wm.scale.x = sx;
      // split elevon seams
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.30, -0.005, -2.40, 0, sx * 0.50, 0, 2.65, 0.024, 0.055);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 1.85, -0.005, -2.86, 0, sx * 0.22, 0, 1.25, 0.022, 0.048);
      // all-moving wingtip surfaces (small, outward canted)
      const tipG = cacheGeo('j50_tip', () => finGeometry([[-1.55, 0.0], [-2.75, 0.0], [-3.28, 0.58], [-2.46, 0.58]], 0.065));
      addMesh(body, tipG, M.wing, sx * 5.18, 0.02, 0, 0, 0, -sx * 0.42);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 5.36, -0.02, -1.00, 0, 0, 0, 0.085);
      addDSI(body, M, sx, sx * 0.94, -0.16, 1.16, 0.54, 0.42, -0.55);
      addNozzle(body, M, sx * 0.56, -0.01, -4.66, 0.37, 0.72, true);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 0.40, -0.32, -0.55, 0, 0, 0, 0.52, 0.025, 2.7);
      addMissile(body, M, sx * 2.75, -0.16, -1.22, 2.7, false);
    }
    addCanopy(body, M, 0, 0.35, 2.46, 0.43, 0.29, 1.22);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.skin, 0, 0.34, 0.85, 0.06, 0, 0, 0.58, 0.24, 1.55);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, 0, 0.42, 1.42, 0.06, 0, 0, 0.42, 0.18, 0.26);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.accent, 0, 0.40, -2.05, 0, 0, 0, 0.24, 0.035, 2.1);
    addDecal(body, M, 'east', 3.55, 0.052, -1.52, 1.12); addDecal(body, M, 'east', -3.55, 0.052, -1.52, 1.12);
    addCylZ(body, M.strut, 0.018, 0.03, 0.58, 0, 0.01, 5.76, 6);
    for (const sx of [-1, 1]) addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.glass, sx * 0.25, 0.10, 4.25, 0, sx * 0.18, 0, 0.22, 0.07, 0.52);
    return addGear(body, M, AIRCRAFT.j50, { clearance: 1.14, noseZ: 3.05, mainX: 1.34, mainZ: -0.68 });
  }
  function buildJ36B(M, root, body) {
    // v0.22 J-36B: twin-seat command variant of the tri-engine J-36 airframe.
    const gear = buildJ36(M, root, body);
    // second cockpit / mission-operator station + raised canopy sill
    addCanopy(body, M, 0, 0.38, 1.42, 0.36, 0.22, 0.86);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, 0, 0.47, 1.42, 0, 0, 0, 0.62, 0.035, 0.96);
    // conformal EW / datalink spine fairing + antenna blades
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.skin, 0, 0.42, -0.95, 0, 0, 0, 0.48, 0.16, 2.8);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.accent, 0, 0.52, -0.95, 0, 0, 0, 0.20, 0.035, 2.5);
    for (const sx of [-1, 1]) {
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 0.34, 0.54, -0.45, 0, 0, 0, 0.06, 0.22, 0.9);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.glass, sx * 0.58, 0.22, 3.55, 0, sx * 0.2, 0, 0.16, 0.06, 0.42);
    }
    addCylZ(body, M.dark, 0.035, 0.025, 1.25, 0, 0.62, -1.45, 6);
    return gear;
  }
  function buildFAXX(M, root, body) {
    // v0.22 F/A-XX (6th-gen carrier multirole concept): tailless lambda,
    // twin engines, no canards, small outward-canted wingtip fins + arrestor hook.
    const fus = cacheGeo('faxx_fus', () => loftGeometry([
      { z: 5.55, w: 0.04, ht: 0.04, hb: 0.04, y: 0, n: 2 }, { z: 4.92, w: 0.26, ht: 0.15, hb: 0.15, y: 0, n: 2.8 }, { z: 3.92, w: 0.62, ht: 0.24, hb: 0.23, y: 0.01, n: 3.0 },
      { z: 2.55, w: 1.00, ht: 0.35, hb: 0.32, y: 0.02, n: 3.0 }, { z: 1.0, w: 1.38, ht: 0.39, hb: 0.34, y: 0, n: 2.8 }, { z: -1.0, w: 1.52, ht: 0.32, hb: 0.30, y: 0, n: 2.7 },
      { z: -2.95, w: 1.25, ht: 0.24, hb: 0.22, y: 0, n: 2.7 }, { z: -4.35, w: 0.78, ht: 0.18, hb: 0.16, y: 0, n: 2.5 }
    ], 18));
    addMesh(body, fus, M.skin);
    for (const sx of [-1, 1]) {
      const chinePts = [[0.46, 4.25], [1.02, 2.85], [1.46, 1.0], [1.16, -0.68], [0.53, 4.25], [0.43, -0.68]];
      const cm = addMesh(body, cacheGeo('faxx_chine', () => planformGeometry(chinePts, 0.10, 0.032)), M.wing, 0, -0.01, 0); cm.scale.x = sx;
      const wingG = cacheGeo('faxx_wing', () => planformGeometry([[0.98, 1.92], [5.42, -1.12], [5.16, -2.38], [1.36, -3.14]], 0.145, 0.052));
      const wm = addMesh(body, wingG, M.wing, 0, -0.01, 0, 0, 0, -0.02); wm.scale.x = sx;
      // wing-fold seam + small outward-canted wingtip fin
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.72, -0.005, -1.78, 0, sx * 0.44, 0, 0.04, 0.025, 1.25);
      const tipG = cacheGeo('faxx_tip', () => finGeometry([[-1.55, 0.0], [-2.62, 0.0], [-2.98, 0.44], [-2.32, 0.44]], 0.06));
      addMesh(body, tipG, M.wing, sx * 5.14, 0.02, 0, 0, 0, -sx * 0.46);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.35, -0.005, -2.34, 0, sx * 0.50, 0, 2.8, 0.024, 0.055);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 5.36, -0.02, -1.25, 0, 0, 0, 0.085);
      addDSI(body, M, sx, sx * 1.0, -0.17, 1.22, 0.54, 0.42, -0.55);
      addNozzle(body, M, sx * 0.55, -0.04, -4.52, 0.39, 0.72, true);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 0.38, -0.32, -0.6, 0, 0, 0, 0.5, 0.025, 2.75);
      addMissile(body, M, sx * 2.95, -0.17, -1.38, 2.5, false);
    }
    addCanopy(body, M, 0, 0.34, 2.33, 0.43, 0.27, 1.15);
    // arrestor hook under tail
    addCylZ(body, M.strut, 0.024, 0.028, 1.05, 0, -0.40, -4.05, 6);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.accent, 0, 0.39, -2.05, 0, 0, 0, 0.24, 0.035, 2.1);
    addDecal(body, M, 'west', 3.62, 0.055, -1.58, 1.12); addDecal(body, M, 'west', -3.62, 0.055, -1.58, 1.12);
    addCylZ(body, M.strut, 0.018, 0.03, 0.55, 0, 0.01, 5.84, 6);
    for (const sx of [-1, 1]) addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.glass, sx * 0.32, 0.12, 4.32, 0, sx * 0.2, 0, 0.23, 0.075, 0.58);
    return addGear(body, M, AIRCRAFT.faxx, { clearance: 1.16, noseZ: 3.1, mainX: 1.32, mainZ: -0.72 });
  }
  function buildF35(M, root, body) {
    const fus = cacheGeo('f35_fus', () => loftGeometry([
      { z: 5.25, w: 0.03, ht: 0.03, hb: 0.03, y: 0, n: 2 }, { z: 4.75, w: 0.16, ht: 0.13, hb: 0.12, y: 0, n: 2.4 }, { z: 3.85, w: 0.38, ht: 0.27, hb: 0.24, y: 0.02, n: 2.8 },
      { z: 2.65, w: 0.66, ht: 0.42, hb: 0.39, y: 0.04, n: 2.8 }, { z: 1.65, w: 0.86, ht: 0.50, hb: 0.45, y: 0.03, n: 2.7 }, { z: 0.2, w: 1.05, ht: 0.50, hb: 0.50, y: 0, n: 2.6 },
      { z: -1.6, w: 1.05, ht: 0.42, hb: 0.45, y: 0, n: 2.7 }, { z: -3.2, w: 0.86, ht: 0.34, hb: 0.36, y: 0, n: 2.6 }, { z: -4.45, w: 0.54, ht: 0.28, hb: 0.28, y: 0, n: 2.4 }
    ], 18));
    addMesh(body, fus, M.skin);
    addCanopy(body, M, 0, 0.46, 2.3, 0.42, 0.36, 1.2);
    for (const sx of [-1, 1]) {
      addDSI(body, M, sx, sx * 1.0, -0.12, 1.42, 0.58, 0.50, -0.8);
      const wingG = cacheGeo('f35_wing', () => planformGeometry([[0.9, 1.38], [4.82, -1.36], [4.55, -2.15], [1.0, -2.62]], 0.125, 0.04));
      const wm = addMesh(body, wingG, M.wing, 0, -0.03, 0, 0, 0, -0.03); wm.scale.x = sx;
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 2.8, -0.03, -2.08, 0, sx * 0.48, 0, 2.5, 0.02, 0.055);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 4.78, -0.04, -1.52, 0, 0, 0, 0.08);
      const finG = cacheGeo('f35_fin', () => finGeometry([[-1.55, 0.3], [-3.0, 0.3], [-3.9, 1.55], [-2.82, 1.55]], 0.085));
      addMesh(body, finG, M.wing, sx * 0.96, 0.05, 0, 0, 0, -sx * 0.28);
      const vs = cacheGeo('f35_ventral', () => finGeometry([[-2.45, -0.26], [-4.05, -0.28], [-3.85, -0.54], [-2.55, -0.45]], 0.055));
      addMesh(body, vs, M.wing, sx * 0.45, 0.02, 0, 0, 0, sx * 0.22);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 2.2, -0.2, -1.0, 0, sx * 0.46, 0, 0.12, 0.2, 1.1);
      addMissile(body, M, sx * 2.22, -0.37, -0.98, 2.2, false);
      addNozzle(body, M, 0, 0, -4.82, 0.48, 0.88, false);
    }
    addDecal(body, M, 'west', 3.15, 0.04, -1.35, 1.0); addDecal(body, M, 'west', -3.15, 0.04, -1.35, 1.0);
    addCylZ(body, M.strut, 0.018, 0.028, 0.55, 0, 0.01, 5.52, 6);
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 12, 8)), M.dark, 0, 0.12, 4.2, 0, 0, 0, 0.18, 0.10, 0.55); // EOTS prism
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, 0, 0.49, 0.35, 0, 0, 0, 0.28, 0.1, 1.3);
    return addGear(body, M, AIRCRAFT.f35, { clearance: 1.15, noseZ: 3.0, mainX: 1.1, mainZ: -0.5 });
  }
  function buildF22(M, root, body) {
    const fus = cacheGeo('f22_fus', () => loftGeometry([
      { z: 5.45, w: 0.03, ht: 0.03, hb: 0.03, y: 0, n: 2 }, { z: 4.9, w: 0.17, ht: 0.13, hb: 0.12, y: 0, n: 2.4 }, { z: 3.95, w: 0.44, ht: 0.28, hb: 0.25, y: 0.02, n: 2.8 },
      { z: 2.7, w: 0.74, ht: 0.43, hb: 0.36, y: 0.03, n: 2.8 }, { z: 1.5, w: 1.02, ht: 0.50, hb: 0.40, y: 0.03, n: 2.8 }, { z: 0, w: 1.30, ht: 0.46, hb: 0.38, y: 0, n: 2.8 },
      { z: -1.8, w: 1.22, ht: 0.36, hb: 0.34, y: 0, n: 2.7 }, { z: -3.4, w: 0.88, ht: 0.28, hb: 0.28, y: 0, n: 2.5 }
    ], 18));
    addMesh(body, fus, M.skin);
    for (const sx of [-1, 1]) {
      // caret-style trapezoid intakes blended into chine
      const inl = addMesh(body, cacheGeo('f22_inlet', () => intakeLipGeometry(0.66, 0.50, 0.34)), M.wing, sx * 1.04, -0.14, 1.22, 0, sx * -0.12, sx * 0.10);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, sx * 1.08, -0.14, 1.18, 0, sx * -0.12, sx * 0.10, 0.46, 0.32, 0.12);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 1.03, -0.14, 1.48, 0, sx * -0.12, sx * 0.10, 0.6, 0.42, 1.15);
      // diamond wing
      const wingG = cacheGeo('f22_wing', () => planformGeometry([[1.12, 1.35], [5.35, -1.32], [5.08, -2.12], [1.18, -2.58]], 0.13, 0.045));
      const wm = addMesh(body, wingG, M.wing, 0, -0.02, 0, 0, 0, -0.035); wm.scale.x = sx;
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.2, -0.02, -2.0, 0, sx * 0.47, 0, 2.8, 0.02, 0.06);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 5.3, -0.03, -1.46, 0, 0, 0, 0.085);
      // canted tails
      const finG = cacheGeo('f22_fin', () => finGeometry([[-1.55, 0.32], [-3.2, 0.32], [-4.1, 1.72], [-2.9, 1.72]], 0.095));
      addMesh(body, finG, M.wing, sx * 1.12, 0.06, 0, 0, 0, -sx * 0.29);
      const hs = cacheGeo('f22_stab', () => planformGeometry([[1.0, -1.9], [3.3, -2.95], [3.05, -3.5], [0.95, -2.8]], 0.08, 0.025));
      const sm = addMesh(body, hs, M.wing, 0, 0.02, 0); sm.scale.x = sx;
      addNozzle(body, M, sx * 0.56, 0.0, -4.12, 0.46, 0.82, true);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 2.55, -0.19, -1.15, 0, sx * 0.46, 0, 0.12, 0.2, 1.15);
      addMissile(body, M, sx * 2.55, -0.36, -1.15, 2.4, false);
    }
    addCanopy(body, M, 0, 0.46, 2.38, 0.42, 0.33, 1.14);
    addDecal(body, M, 'west', 3.55, 0.04, -1.4, 1.05); addDecal(body, M, 'west', -3.55, 0.04, -1.4, 1.05);
    addCylZ(body, M.strut, 0.016, 0.028, 0.52, 0, 0.01, 5.7, 6);
    return addGear(body, M, AIRCRAFT.f22, { clearance: 1.18, noseZ: 3.05, mainX: 1.25, mainZ: -0.6 });
  }
  function buildFA18(M, root, body) {
    const fus = cacheGeo('f18_fus', () => loftGeometry([
      { z: 5.15, w: 0.04, ht: 0.04, hb: 0.04, y: 0, n: 2 }, { z: 4.65, w: 0.19, ht: 0.16, hb: 0.14, y: 0, n: 2.3 }, { z: 3.7, w: 0.43, ht: 0.32, hb: 0.29, y: 0.02, n: 2.5 },
      { z: 2.4, w: 0.72, ht: 0.48, hb: 0.44, y: 0.03, n: 2.5 }, { z: 0.8, w: 0.92, ht: 0.48, hb: 0.48, y: 0, n: 2.5 }, { z: -1.4, w: 0.96, ht: 0.40, hb: 0.42, y: 0, n: 2.5 },
      { z: -3.2, w: 0.76, ht: 0.32, hb: 0.33, y: 0, n: 2.4 }, { z: -4.35, w: 0.42, ht: 0.25, hb: 0.25, y: 0, n: 2.3 }
    ], 18));
    addMesh(body, fus, M.skin);
    addCanopy(body, M, 0, 0.45, 2.35, 0.45, 0.38, 1.45);
    for (const sx of [-1, 1]) {
      // LEX (leading-edge extension)
      const lex = cacheGeo('f18_lex', () => planformGeometry([[0.6, 2.8], [1.35, 1.9], [1.54, 1.2], [0.9, 1.25], [0.56, 2.8], [0.88, 1.2]], 0.11, 0.035));
      const lm = addMesh(body, lex, M.wing, 0, 0.01, 0); lm.scale.x = sx;
      // trapezoid wing with folded tip
      const wingG = cacheGeo('f18_wing', () => planformGeometry([[0.9, 1.28], [4.65, -0.92], [4.45, -1.98], [0.96, -2.5]], 0.13, 0.045));
      const wm = addMesh(body, wingG, M.wing, 0, -0.02, 0, 0, 0, -0.03); wm.scale.x = sx;
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.4, 0.0, -1.55, 0, sx * 0.42, 0, 0.04, 0.025, 1.05);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 4.6, -0.03, -1.05, 0, 0, 0, 0.08);
      // canted twin tails (large)
      const finG = cacheGeo('f18_fin', () => finGeometry([[-1.35, 0.28], [-3.0, 0.28], [-3.95, 1.58], [-2.62, 1.58]], 0.09));
      addMesh(body, finG, M.wing, sx * 0.92, 0.05, 0, 0, 0, -sx * 0.38);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 2.6, -0.18, -0.95, 0, sx * 0.4, 0, 0.12, 0.2, 1.1);
      addMissile(body, M, sx * 2.62, -0.35, -0.95, 2.2, false);
      addNozzle(body, M, sx * 0.44, 0.0, -4.72, 0.35, 0.8, false);
    }
    addDecal(body, M, 'west', 3.25, 0.045, -1.35, 1.0); addDecal(body, M, 'west', -3.25, 0.045, -1.35, 1.0);
    addCylZ(body, M.strut, 0.018, 0.03, 0.55, 0, 0.0, 5.4, 6);
    return addGear(body, M, AIRCRAFT.fa18e, { clearance: 1.2, noseZ: 3.0, mainX: 1.05, mainZ: -0.55 });
  }
  function buildJ16(M, root, body) {
    const fus = cacheGeo('j16_fus', () => loftGeometry([
      { z: 5.5, w: 0.04, ht: 0.04, hb: 0.04, y: 0, n: 2 }, { z: 5.0, w: 0.18, ht: 0.15, hb: 0.14, y: 0, n: 2.3 }, { z: 4.05, w: 0.46, ht: 0.31, hb: 0.28, y: 0.02, n: 2.5 },
      { z: 2.7, w: 0.82, ht: 0.48, hb: 0.42, y: 0.03, n: 2.5 }, { z: 1.0, w: 1.02, ht: 0.50, hb: 0.48, y: 0, n: 2.5 }, { z: -1.2, w: 1.05, ht: 0.42, hb: 0.44, y: 0, n: 2.5 },
      { z: -3.3, w: 0.86, ht: 0.32, hb: 0.34, y: 0, n: 2.4 }, { z: -4.9, w: 0.42, ht: 0.24, hb: 0.24, y: 0, n: 2.3 }
    ], 18));
    addMesh(body, fus, M.skin);
    // twin-seat canopy (two bubble humps)
    addCanopy(body, M, 0, 0.48, 2.55, 0.42, 0.34, 0.9);
    addMesh(body, cacheGeo('canopy', () => new THREE.SphereGeometry(1, 18, 12)), M.glass, 0, 0.47, 1.55, 0, 0, 0, 0.4, 0.32, 0.85);
    for (const sx of [-1, 1]) {
      // LERX + wing + twin tails + twin engines spaced apart
      const lex = cacheGeo('j16_lex', () => planformGeometry([[0.66, 2.5], [1.65, 1.55], [1.72, 0.85], [0.75, 0.85], [0.5, 2.5], [0.7, 0.85]], 0.12, 0.035));
      const lm = addMesh(body, lex, M.wing, 0, 0.02, 0); lm.scale.x = sx;
      const wingG = cacheGeo('j16_wing', () => planformGeometry([[1.0, 1.35], [5.35, -0.8], [5.15, -2.05], [1.02, -2.75]], 0.13, 0.045));
      const wm = addMesh(body, wingG, M.wing, 0, 0.02, 0, 0, 0, 0.035); wm.scale.x = sx;
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.3, 0.03, -2.0, 0, sx * 0.4, 0, 2.8, 0.02, 0.06);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 5.3, 0.0, -0.92, 0, 0, 0, 0.08);
      const finG = cacheGeo('j16_fin', () => finGeometry([[-1.5, 0.32], [-3.1, 0.32], [-4.15, 1.85], [-2.82, 1.85]], 0.095));
      addMesh(body, finG, M.wing, sx * 1.04, 0.06, 0, 0, 0, -sx * 0.10);
      addNozzle(body, M, sx * 0.58, 0.0, -4.92, 0.43, 0.9, false);
      // heavy under-wing stores
      for (let k = 0; k < 2; k++) { addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * (2.3 + k * 1.25), -0.18, -1.05 - k * 0.2, 0, sx * 0.42, 0, 0.13, 0.22, 1.2); addMissile(body, M, sx * (2.3 + k * 1.25), -0.36, -1.05 - k * 0.2, 2.7, false); }
    }
    // tail sting between engines
    addCylZ(body, M.dark, 0.1, 0.13, 1.8, 0, 0.02, -4.9, 8);
    addDecal(body, M, 'east', 3.7, 0.085, -1.45, 1.1); addDecal(body, M, 'east', -3.7, 0.085, -1.45, 1.1);
    addCylZ(body, M.strut, 0.018, 0.03, 0.6, 0, 0.0, 5.75, 6);
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 12, 8)), M.dark, 0, 0.13, 4.2, 0, 0, 0, 0.15, 0.11, 0.3);
    return addGear(body, M, AIRCRAFT.j16, { clearance: 1.22, noseZ: 3.25, mainX: 1.15, mainZ: -0.55 });
  }
  function buildJ10(M, root, body) {
    const fus = cacheGeo('j10_fus', () => loftGeometry([
      { z: 5.2, w: 0.03, ht: 0.03, hb: 0.03, y: 0, n: 2 }, { z: 4.7, w: 0.16, ht: 0.14, hb: 0.13, y: 0, n: 2.4 }, { z: 3.85, w: 0.38, ht: 0.29, hb: 0.27, y: 0.02, n: 2.7 },
      { z: 2.65, w: 0.62, ht: 0.46, hb: 0.42, y: 0.03, n: 2.7 }, { z: 1.5, w: 0.76, ht: 0.48, hb: 0.46, y: 0.02, n: 2.6 }, { z: 0, w: 0.84, ht: 0.42, hb: 0.46, y: 0, n: 2.6 },
      { z: -1.9, w: 0.78, ht: 0.34, hb: 0.38, y: 0, n: 2.6 }, { z: -3.5, w: 0.56, ht: 0.28, hb: 0.3, y: 0, n: 2.4 }, { z: -4.5, w: 0.36, ht: 0.24, hb: 0.24, y: 0, n: 2.3 }
    ], 18));
    addMesh(body, fus, M.skin);
    addCanopy(body, M, 0, 0.46, 2.35, 0.42, 0.36, 1.22);
    // chin-mounted DSI intake
    addMesh(body, cacheGeo('dsiBump', () => new THREE.SphereGeometry(1, 14, 10)), M.skin, 0, -0.34, 2.05, 0, 0, 0, 0.62, 0.38, 0.95);
    addMesh(body, cacheGeo('j10_intake', () => intakeLipGeometry(0.78, 0.48, 0.34)), M.wing, 0, -0.46, 1.62, 0, 0, 0);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, 0, -0.46, 1.68, 0, 0, 0, 0.56, 0.32, 0.14);
    for (const sx of [-1, 1]) {
      const canG = cacheGeo('j10_canard', () => planformGeometry([[0.58, 2.65], [1.72, 2.5], [1.62, 2.04], [0.62, 1.96]], 0.068, 0.022));
      const cm = addMesh(body, canG, M.wing, 0.03, 0.22, 0, 0, sx * -0.06, sx * 0.08); cm.scale.x = sx;
      const wingG = cacheGeo('j10_wing', () => planformGeometry([[0.7, 1.45], [4.65, -1.55], [4.35, -2.5], [0.82, -2.92]], 0.115, 0.04));
      const wm = addMesh(body, wingG, M.wing, 0, 0.0, 0, 0, 0, -0.045); wm.scale.x = sx;
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 2.9, 0.0, -2.35, 0, sx * 0.42, 0, 2.4, 0.02, 0.055);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 4.6, -0.02, -1.72, 0, 0, 0, 0.08);
      // ventral fins
      const vs = cacheGeo('j10_ventral', () => finGeometry([[-2.1, -0.28], [-3.8, -0.3], [-3.55, -0.58], [-2.2, -0.48]], 0.055));
      addMesh(body, vs, M.wing, sx * 0.42, 0.02, 0, 0, 0, sx * 0.25);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 2.25, -0.13, -1.32, 0, sx * 0.46, 0, 0.12, 0.2, 1.1);
      addMissile(body, M, sx * 2.28, -0.3, -1.3, 2.3, false);
    }
    // single tall vertical tail
    const finG = cacheGeo('j10_fin', () => finGeometry([[-1.35, 0.3], [-3.25, 0.32], [-4.15, 2.22], [-2.85, 2.22]], 0.095));
    addMesh(body, finG, M.wing, 0, 0.08, 0);
    addNozzle(body, M, 0, 0.0, -4.84, 0.46, 0.85, false);
    addDecal(body, M, 'east', 3.1, 0.04, -1.5, 0.95); addDecal(body, M, 'east', -3.1, 0.04, -1.5, 0.95);
    addCylZ(body, M.strut, 0.016, 0.028, 0.9, 0, 0.0, 5.65, 6);
    return addGear(body, M, AIRCRAFT.j10c, { clearance: 1.12, noseZ: 3.0, mainX: 1.02, mainZ: -0.45 });
  }
  function buildGJ11(M, root, body) {
    // flying-wing stealth UCAV (cranked kite)
    const fus = cacheGeo('gj11_body', () => loftGeometry([
      { z: 4.3, w: 0.04, ht: 0.05, hb: 0.04, y: 0, n: 2.4 }, { z: 3.4, w: 0.36, ht: 0.22, hb: 0.18, y: 0, n: 3.0 }, { z: 1.8, w: 0.86, ht: 0.30, hb: 0.24, y: 0, n: 3.0 },
      { z: -0.8, w: 1.10, ht: 0.28, hb: 0.22, y: 0, n: 3.0 }, { z: -2.9, w: 0.72, ht: 0.20, hb: 0.16, y: 0, n: 2.8 }, { z: -3.7, w: 0.3, ht: 0.12, hb: 0.1, y: 0, n: 2.5 }
    ], 16));
    addMesh(body, fus, M.skin);
    const wingG = cacheGeo('gj11_wing', () => planformGeometry([[0.8, 1.8], [4.55, -1.45], [4.05, -2.55], [1.5, -2.72], [0.55, -3.55]], 0.14, 0.055));
    for (const sx of [-1, 1]) { const wm = addMesh(body, wingG, M.wing, 0, 0, 0); wm.scale.x = sx; }
    // dorsal intake hump + exhaust slit
    addMesh(body, cacheGeo('dsiBump', () => new THREE.SphereGeometry(1, 14, 10)), M.skin, 0, 0.25, 1.25, 0, 0, 0, 0.46, 0.25, 1.15);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, 0, 0.23, 2.1, -0.2, 0, 0, 0.38, 0.14, 0.12);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, 0, 0.04, -3.28, 0, 0, 0, 1.05, 0.14, 0.5);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, 0, 0.04, -3.56, 0, 0, 0, 0.86, 0.10, 0.06);
    // EO turret + LEO / IFF
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 12, 8)), M.glass, 0, -0.2, 2.5, 0, 0, 0, 0.22, 0.13, 0.3);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.accent, 0, 0.26, -0.5, 0, 0, 0, 0.12, 0.035, 2.6);
    addDecal(body, M, 'east', 2.7, 0.09, -1.46, 0.9); addDecal(body, M, 'east', -2.7, 0.09, -1.46, 0.9);
    const ex = new THREE.Group(); ex.position.set(0, 0.04, -3.64); body.add(ex); ex.visible = false;
    return { gear: null, exhaustGroup: ex };
  }
  function buildFH97A(M, root, body) {
    // v0.22 FH-97A loyal wingman: slender stealth fuselage, cranked delta wing,
    // DSI intakes, outward-canted twin V-tails, internal bay + EO turret.
    const fus = cacheGeo('fh97a_fus', () => loftGeometry([
      { z: 4.35, w: 0.035, ht: 0.04, hb: 0.035, y: 0, n: 2.1 }, { z: 3.75, w: 0.18, ht: 0.16, hb: 0.14, y: 0, n: 2.5 }, { z: 2.7, w: 0.42, ht: 0.29, hb: 0.24, y: 0.01, n: 2.8 },
      { z: 1.3, w: 0.68, ht: 0.34, hb: 0.28, y: 0.02, n: 2.9 }, { z: -0.5, w: 0.76, ht: 0.30, hb: 0.25, y: 0, n: 2.8 }, { z: -2.2, w: 0.60, ht: 0.24, hb: 0.20, y: 0, n: 2.7 },
      { z: -3.35, w: 0.34, ht: 0.16, hb: 0.13, y: 0, n: 2.4 }
    ], 16));
    addMesh(body, fus, M.skin);
    // chined forebody
    for (const sx of [-1, 1]) {
      const cp = [[0.26, 3.35], [0.58, 2.2], [0.78, 0.8], [0.58, -0.15], [0.32, 3.35], [0.24, -0.15]];
      const cm = addMesh(body, cacheGeo('fh97a_chine', () => planformGeometry(cp, 0.08, 0.025)), M.wing, 0, -0.01, 0); cm.scale.x = sx;
      // cranked delta / lambda wing
      const wingG = cacheGeo('fh97a_wing', () => planformGeometry([[0.62, 1.62], [3.62, -0.86], [3.40, -1.72], [1.0, -2.22]], 0.115, 0.045));
      const wm = addMesh(body, wingG, M.wing, 0, -0.01, 0, 0, 0, -0.018); wm.scale.x = sx;
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 2.25, -0.005, -1.72, 0, sx * 0.48, 0, 1.8, 0.022, 0.05);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 3.56, -0.02, -0.96, 0, 0, 0, 0.075);
      // outward-canted V-tails
      const finG = cacheGeo('fh97a_vtail', () => finGeometry([[-1.72, 0.12], [-3.02, 0.12], [-3.42, 0.94], [-2.62, 0.94]], 0.06));
      addMesh(body, finG, M.wing, sx * 0.56, 0.08, 0, 0, 0, -sx * 0.50);
      // DSI side intakes
      addDSI(body, M, sx, sx * 0.56, -0.13, 1.35, 0.40, 0.31, -0.42);
      // internal bay seam + long-range wing missile rail
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 0.24, -0.24, -1.15, 0, 0, 0, 0.36, 0.022, 1.95);
      addMissile(body, M, sx * 1.95, -0.14, -0.78, 2.25, false);
    }
    // dorsal spine + flush intake hump, EO turret, pitot
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.skin, 0, 0.26, 0.9, 0.08, 0, 0, 0.46, 0.20, 1.55);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, 0, 0.34, 1.48, 0.08, 0, 0, 0.34, 0.14, 0.26);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, 0, 0.34, 1.53, 0.08, 0, 0, 0.27, 0.10, 0.05);
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 12, 8)), M.glass, 0, -0.16, 2.72, 0, 0, 0, 0.18, 0.13, 0.27);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.accent, 0, 0.24, -1.15, 0, 0, 0, 0.14, 0.03, 2.3);
    addCylZ(body, M.dark, 0.25, 0.22, 0.52, 0, 0.01, -3.36, 12);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, 0, 0.01, -3.63, 0, 0, 0, 0.34, 0.20, 0.08);
    addDecal(body, M, 'east', 2.20, 0.052, -1.26, 0.86); addDecal(body, M, 'east', -2.20, 0.052, -1.26, 0.86);
    addCylZ(body, M.strut, 0.014, 0.024, 0.48, 0, 0.0, 4.45, 6);
    return { gear: null };
  }
  function buildMQ28(M, root, body) {
    const fus = cacheGeo('mq28_fus', () => loftGeometry([
      { z: 3.4, w: 0.03, ht: 0.03, hb: 0.03, y: 0, n: 2.2 }, { z: 2.7, w: 0.18, ht: 0.15, hb: 0.13, y: 0, n: 2.6 }, { z: 1.4, w: 0.34, ht: 0.26, hb: 0.22, y: 0, n: 2.6 },
      { z: -0.6, w: 0.32, ht: 0.22, hb: 0.19, y: 0, n: 2.4 }, { z: -2.6, w: 0.22, ht: 0.16, hb: 0.14, y: 0, n: 2.3 }, { z: -3.2, w: 0.1, ht: 0.1, hb: 0.08, y: 0, n: 2.1 }
    ], 14));
    addMesh(body, fus, M.skin);
    // gull wing
    for (const sx of [-1, 1]) {
      const wingG = cacheGeo('mq28_wing', () => planformGeometry([[0.25, 0.8], [3.85, -0.35], [3.78, -1.05], [0.28, -1.2]], 0.09, 0.03));
      const wm = addMesh(body, wingG, M.wing, 0, 0.02, 0, 0, 0, 0.06); wm.scale.x = sx;
      // V-tail fins
      const finG = cacheGeo('mq28_vtail', () => finGeometry([[-1.6, 0.16], [-2.95, 0.16], [-3.35, 0.95], [-2.6, 0.95]], 0.06));
      addMesh(body, finG, M.wing, sx * 0.42, 0.08, 0, 0, 0, -sx * 0.52);
      // forward canard / sensor
      const canG = cacheGeo('mq28_canard', () => planformGeometry([[0.3, 2.0], [1.18, 1.88], [1.1, 1.56], [0.32, 1.48]], 0.055, 0.02));
      const cm = addMesh(body, canG, M.wing, 0, 0.12, 0); cm.scale.x = sx;
      addCylZ(body, M.accent, 0.045, 0.045, 0.75, sx * 1.9, -0.15, -0.25, 8);
    }
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 12, 8)), M.glass, 0, -0.1, 2.78, 0, 0, 0, 0.18, 0.14, 0.28);
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 10, 8)), M.skin, 0, 0.24, 1.05, 0, 0, 0, 0.2, 0.14, 0.42);
    addCylZ(body, M.dark, 0.24, 0.20, 0.5, 0, 0, -3.1, 10);
    addDecal(body, M, 'west', 2.1, 0.105, -0.78, 0.62); addDecal(body, M, 'west', -2.1, 0.105, -0.78, 0.62);
    return { gear: null };
  }
  function buildTD7E(M, root, body) {
    // v0.22 7th-gen East tech demonstrator (concept): tailless blended diamond,
    // adaptive-cycle twin engines, DE turret + wingtip DE emitter pods.
    const fus = cacheGeo('td7e_fus', () => loftGeometry([
      { z: 6.05, w: 0.035, ht: 0.035, hb: 0.035, y: 0, n: 2 }, { z: 5.35, w: 0.22, ht: 0.14, hb: 0.14, y: 0, n: 2.8 }, { z: 4.30, w: 0.56, ht: 0.24, hb: 0.22, y: 0.01, n: 3.0 },
      { z: 2.95, w: 0.96, ht: 0.35, hb: 0.31, y: 0.02, n: 3.0 }, { z: 1.25, w: 1.38, ht: 0.40, hb: 0.33, y: 0, n: 2.8 }, { z: -0.75, w: 1.58, ht: 0.33, hb: 0.29, y: 0, n: 2.7 },
      { z: -2.75, w: 1.26, ht: 0.25, hb: 0.22, y: 0, n: 2.7 }, { z: -4.30, w: 0.74, ht: 0.19, hb: 0.16, y: 0, n: 2.5 }
    ], 18));
    addMesh(body, fus, M.skin);
    for (const sx of [-1, 1]) {
      const cp = [[0.42, 4.65], [1.04, 3.0], [1.48, 1.0], [1.12, -0.72], [0.52, 4.65], [0.40, -0.72]];
      const cm = addMesh(body, cacheGeo('td7e_chine', () => planformGeometry(cp, 0.11, 0.036)), M.wing, 0, -0.01, 0); cm.scale.x = sx;
      const wingG = cacheGeo('td7e_wing', () => planformGeometry([[1.02, 2.12], [6.15, -0.72], [5.82, -2.18], [3.40, -2.62], [1.38, -3.22]], 0.155, 0.058));
      const wm = addMesh(body, wingG, M.wing, 0, -0.01, 0, 0, 0, -0.018); wm.scale.x = sx;
      // wingtip DE emitter pods + sensor window
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 5.42, 0.0, -1.34, 0, sx * 0.34, 0, 0.16, 0.13, 1.55);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 10, 8)), M.glass, sx * 5.46, 0.02, -0.62, 0, 0, 0, 0.13, 0.09, 0.28);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 5.98, -0.02, -0.86, 0, 0, 0, 0.085);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.55, -0.005, -2.42, 0, sx * 0.50, 0, 2.9, 0.024, 0.06);
      addDSI(body, M, sx, sx * 1.02, -0.16, 1.22, 0.56, 0.43, -0.56);
      addNozzle(body, M, sx * 0.55, -0.02, -4.74, 0.37, 0.72, true);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 0.40, -0.32, -0.66, 0, 0, 0, 0.52, 0.026, 2.85);
      addMissile(body, M, sx * 2.95, -0.17, -1.38, 2.75, false);
    }
    addCanopy(body, M, 0, 0.35, 2.50, 0.42, 0.25, 1.18);
    // raised adaptive intake spine + conformal EW/datalink fairing
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.skin, 0, 0.36, 0.90, 0.10, 0, 0, 0.66, 0.28, 1.65);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, 0, 0.44, 1.60, 0.10, 0, 0, 0.46, 0.20, 0.30);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, 0, 0.44, 1.65, 0.10, 0, 0, 0.38, 0.14, 0.05);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.accent, 0, 0.42, -2.05, 0, 0, 0, 0.26, 0.035, 2.4);
    // chin-mounted directed-energy turret + EO windows
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 12, 8)), M.glass, 0, -0.30, 3.20, 0, 0, 0, 0.24, 0.14, 0.34);
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 10, 8)), M.accent, 0, -0.38, 2.86, 0, 0, 0, 0.13, 0.10, 0.16);
    for (const sx of [-1, 1]) addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.glass, sx * 0.28, 0.10, 4.44, 0, sx * 0.18, 0, 0.22, 0.07, 0.55);
    addDecal(body, M, 'east', 3.86, 0.056, -1.64, 1.18); addDecal(body, M, 'east', -3.86, 0.056, -1.64, 1.18);
    addCylZ(body, M.strut, 0.018, 0.03, 0.6, 0, 0.01, 6.08, 6);
    return addGear(body, M, AIRCRAFT.td7e, { clearance: 1.15, noseZ: 3.2, mainX: 1.42, mainZ: -0.78 });
  }
  function buildTD7W(M, root, body) {
    // v0.22 7th-gen West tech demonstrator (concept): cranked arrow tailless
    // planform with small forward canards, twin engines, DE turret + sensor spine.
    const fus = cacheGeo('td7w_fus', () => loftGeometry([
      { z: 5.90, w: 0.035, ht: 0.035, hb: 0.035, y: 0, n: 2 }, { z: 5.22, w: 0.24, ht: 0.14, hb: 0.14, y: 0, n: 2.8 }, { z: 4.15, w: 0.62, ht: 0.24, hb: 0.22, y: 0.01, n: 3.0 },
      { z: 2.75, w: 1.0, ht: 0.35, hb: 0.31, y: 0.02, n: 3.0 }, { z: 1.05, w: 1.42, ht: 0.39, hb: 0.33, y: 0, n: 2.8 }, { z: -0.95, w: 1.62, ht: 0.32, hb: 0.29, y: 0, n: 2.7 },
      { z: -2.95, w: 1.30, ht: 0.24, hb: 0.21, y: 0, n: 2.7 }, { z: -4.42, w: 0.78, ht: 0.18, hb: 0.15, y: 0, n: 2.5 }
    ], 18));
    addMesh(body, fus, M.skin);
    for (const sx of [-1, 1]) {
      const cp = [[0.46, 4.35], [1.02, 2.85], [1.48, 0.95], [1.16, -0.72], [0.54, 4.35], [0.42, -0.72]];
      const cm = addMesh(body, cacheGeo('td7w_chine', () => planformGeometry(cp, 0.10, 0.032)), M.wing, 0, -0.01, 0); cm.scale.x = sx;
      const wingG = cacheGeo('td7w_wing', () => planformGeometry([[1.0, 1.86], [5.82, -1.28], [5.46, -2.52], [3.15, -2.72], [1.36, -3.24]], 0.15, 0.055));
      const wm = addMesh(body, wingG, M.wing, 0, -0.01, 0, 0, 0, -0.022); wm.scale.x = sx;
      // small forward canards (evolved F-47 lineage)
      const canG = cacheGeo('td7w_canard', () => planformGeometry([[0.62, 3.02], [1.82, 2.72], [1.68, 2.20], [0.66, 2.10]], 0.07, 0.024));
      const cm2 = addMesh(body, canG, M.wing, 0.04, 0.11, 0, 0, sx * -0.06, sx * 0.04); cm2.scale.x = sx;
      // wingtip sensor / EW pods + small outward fin
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 5.18, 0.0, -1.72, 0, sx * 0.36, 0, 0.15, 0.12, 1.35);
      const tipG = cacheGeo('td7w_tip', () => finGeometry([[-2.05, 0.0], [-3.05, 0.0], [-3.42, 0.46], [-2.78, 0.46]], 0.055));
      addMesh(body, tipG, M.wing, sx * 5.34, 0.02, 0, 0, 0, -sx * 0.42);
      addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), sx < 0 ? M.red : M.green, sx * 5.74, -0.02, -1.36, 0, 0, 0, 0.085);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 3.45, -0.005, -2.44, 0, sx * 0.50, 0, 2.85, 0.024, 0.06);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.inner, sx * 1.02, -0.18, 1.22, 0, sx * 0.12, 0, 0.42, 0.17, 0.5);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 1.0, -0.22, 0.98, 0, sx * 0.12, 0, 0.5, 0.23, 1.0);
      addNozzle(body, M, sx * 0.55, -0.03, -4.60, 0.39, 0.72, true);
      addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, sx * 0.38, -0.31, -0.66, 0, 0, 0, 0.5, 0.025, 2.8);
      addMissile(body, M, sx * 3.0, -0.17, -1.46, 2.55, false);
    }
    addCanopy(body, M, 0, 0.34, 2.38, 0.43, 0.26, 1.15);
    // dorsal sensor / EW fairing
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.skin, 0, 0.38, -0.65, 0, 0, 0, 0.54, 0.21, 2.6);
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.accent, 0, 0.49, -0.65, 0, 0, 0, 0.22, 0.035, 2.2);
    // chin DE turret + EO apertures
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 12, 8)), M.glass, 0, -0.30, 3.10, 0, 0, 0, 0.24, 0.14, 0.34);
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 10, 8)), M.accent, 0, -0.38, 2.76, 0, 0, 0, 0.13, 0.10, 0.16);
    for (const sx of [-1, 1]) addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.glass, sx * 0.32, 0.12, 4.32, 0, sx * 0.2, 0, 0.24, 0.08, 0.58);
    addDecal(body, M, 'west', 3.74, 0.056, -1.66, 1.16); addDecal(body, M, 'west', -3.74, 0.056, -1.66, 1.16);
    addCylZ(body, M.strut, 0.018, 0.03, 0.55, 0, 0.01, 5.93, 6);
    return addGear(body, M, AIRCRAFT.td7w, { clearance: 1.15, noseZ: 3.15, mainX: 1.38, mainZ: -0.78 });
  }
  function buildAWACS(M, root, body, aid) {
    // 4-engine AWACS with rotodome (E-7 / KJ-500 silhouette)
    const fus = cacheGeo('awacs_fus', () => loftGeometry([
      { z: 7.8, w: 0.08, ht: 0.08, hb: 0.08, y: 0.3, n: 2.2 }, { z: 6.9, w: 0.58, ht: 0.50, hb: 0.48, y: 0.35, n: 2.5 }, { z: 5.4, w: 0.95, ht: 0.82, hb: 0.76, y: 0.35, n: 2.6 },
      { z: 2.2, w: 1.02, ht: 0.86, hb: 0.80, y: 0.35, n: 2.7 }, { z: -2.0, w: 1.0, ht: 0.84, hb: 0.78, y: 0.38, n: 2.6 }, { z: -5.2, w: 0.7, ht: 0.6, hb: 0.55, y: 0.55, n: 2.4 },
      { z: -7.2, w: 0.32, ht: 0.34, hb: 0.28, y: 0.78, n: 2.2 }, { z: -8.0, w: 0.08, ht: 0.12, hb: 0.1, y: 0.9, n: 2 }
    ], 16));
    addMesh(body, fus, M.skin);
    // flight deck windows
    addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.glass, 0, 0.82, 5.85, 0.18, 0, 0, 1.25, 0.28, 0.52);
    // long straight high wing + 4 turbofans
    for (const sx of [-1, 1]) {
      const wingG = cacheGeo('awacs_wing', () => planformGeometry([[0.7, 2.1], [7.2, 0.45], [7.2, -0.95], [0.7, -1.55]], 0.2, 0.06));
      const wm = addMesh(body, wingG, M.wing, 0, 0.78, 0); wm.scale.x = sx;
      // vertical winglets
      const wl = cacheGeo('awacs_winglet', () => finGeometry([[-0.4, 0.0], [-1.2, 0.0], [-1.25, 0.9], [-0.7, 0.9]], 0.08));
      addMesh(body, wl, M.wing, sx * 7.15, 0.82, 0.1, 0, 0, -sx * 0.1);
      for (let k = 0; k < 2; k++) {
        const ex = sx * (3.0 + k * 2.35);
        addCylZ(body, M.wing, 0.34, 0.38, 1.75, ex, 0.58, 1.05, 12);
        addCylZ(body, M.inner, 0.27, 0.27, 0.1, ex, 0.58, 1.94, 12);
        addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 8, 6)), M.white, ex, 0.58, 1.92, 0, 0, 0, 0.16, 0.16, 0.16);
      }
      // horizontal stabilizers + twin fins
      const hs = cacheGeo('awacs_stab', () => planformGeometry([[0.42, -6.4], [2.8, -6.9], [2.7, -7.6], [0.42, -7.5]], 0.12, 0.04));
      const hm = addMesh(body, hs, M.wing, 0, 0.86, 0); hm.scale.x = sx;
      const fin = cacheGeo('awacs_fin', () => finGeometry([[-6.2, 0.7], [-7.8, 0.72], [-8.1, 2.15], [-7.05, 2.15]], 0.1));
      addMesh(body, fin, M.wing, sx * 0.48, 0.4, 0, 0, 0, -sx * 0.12);
    }
    // rotodome on twin pylons
    addMesh(body, cacheGeo('rotodome', () => new THREE.CylinderGeometry(2.45, 2.45, 0.36, 28)), M.wing, 0, 1.75, -0.2, 0, 0, 0, 1, 1, 1);
    addMesh(body, cacheGeo('rotodomeCap', () => new THREE.CylinderGeometry(1.65, 2.45, 0.16, 28)), M.skin, 0, 1.97, -0.2);
    for (const z of [0.65, -1.05]) addMesh(body, cacheGeo('box', () => new THREE.BoxGeometry(1, 1, 1)), M.dark, 0, 1.42, z, 0, 0, 0, 0.32, 0.55, 0.20);
    // refuel probe / radome nose detail
    addMesh(body, cacheGeo('sph', () => new THREE.SphereGeometry(1, 12, 8)), M.dark, 0, 0.3, 7.65, 0, 0, 0, 0.2, 0.2, 0.35);
    // landing gear sponsons
    const gear = new THREE.Group(); body.add(gear);
    for (const [x, z, len] of [[-1.05, 1.3, 1.15], [1.05, 1.3, 1.15], [0, 6.2, 1.05]]) {
      addMesh(gear, cacheGeo('strut', () => new THREE.CylinderGeometry(0.045, 0.045, 1, 6)), M.strut, x, -len * 0.5, z, 0, 0, 0, 2.2, len, 2.2);
      addMesh(gear, cacheGeo('wheelBig', () => { const g = new THREE.CylinderGeometry(0.32, 0.32, 0.3, 14); g.rotateZ(Math.PI / 2); return g; }), M.tire, x - 0.2, -len, z); addMesh(gear, cacheGeo('wheelBig', () => { const g = new THREE.CylinderGeometry(0.32, 0.32, 0.3, 14); g.rotateZ(Math.PI / 2); return g; }), M.tire, x + 0.2, -len, z);
    }
    const _side = (AIRCRAFT[aid] && AIRCRAFT[aid].faction) || 'west'; addDecal(body, M, _side, 4.2, 0.99, 0.45, 1.35); addDecal(body, M, _side, -4.2, 0.99, 0.45, 1.35);
    return gear;
  }

  const BUILDERS = { j20: buildJ20, j35: buildJ35, j36: buildJ36, j36b: buildJ36B, j50: buildJ50, f47: buildF47, faxx: buildFAXX, td7e: buildTD7E, td7w: buildTD7W, f35: buildF35, f22: buildF22, fa18e: buildFA18, j16: buildJ16, j10c: buildJ10, gj11: buildGJ11, fh97a: buildFH97A, mq28: buildMQ28, e7: buildAWACS };

  const AircraftModels = {
    AIRCRAFT, LIST: AIRCRAFT_LIST, PLAYER_IDS,
    get(id) { return AIRCRAFT[id] || AIRCRAFT.j20; },
    make(id) {
      const A = AIRCRAFT[id] || AIRCRAFT.j20; const M = getMats(A.model);
      const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
      const builder = BUILDERS[A.model] || buildJ20;
      let ret;
      try { ret = builder(M, root, body, id) || {}; } catch (e) { console.error('aircraft build failed', id, e); ret = {}; }
      // afterburner flames (anchored at tail; existing updateJet animates exhausts)
      const afterMat = new THREE.MeshBasicMaterial({ color: 0xffb15c, toneMapped: false, transparent: true, opacity: 0.78 });
      const afterMat2 = afterMat.clone(); const exhausts = [];
      if (!A.drone && A.model !== 'e7') {
        const xo = A.model === 'j36' || A.model === 'j36b' ? [-0.66, 0.66, 0] : (A.model === 'j50' || A.model === 'faxx' || A.model === 'td7e' || A.model === 'td7w') ? [-0.55, 0.55] : (A.model === 'f35' || A.model === 'j10c') ? [0] : [-0.5, 0.5];
        const zTail = { j20: -5.85, j35: -5.45, j36: -5.42, j36b: -5.42, j50: -5.04, f47: -5.02, faxx: -4.90, td7e: -5.12, td7w: -4.98, f35: -5.36, f22: -4.62, fa18e: -5.18, j16: -5.48, j10c: -5.38 }[A.model] || -5.7;
        const fsc = (A.model === 'f35' || A.model === 'j10c') ? 0.36 : (A.model === 'j36' || A.model === 'j36b' ? 0.27 : 0.31);
        for (let i = 0; i < xo.length; i++) {
          const mm = i === 0 ? afterMat : i === 1 ? afterMat2 : afterMat2.clone();
          const yy = ((A.model === 'j36' || A.model === 'j36b') && i === 2) ? 0.08 : (A.model === 'f47' ? -0.04 : 0.0);
          const fl = addMesh(body, cacheGeo('flame', () => new THREE.SphereGeometry(1, 10, 8)), mm, xo[i], yy, zTail, 0, 0, 0, fsc, fsc, 0.95);
          exhausts.push({ mesh: fl, mat: mm });
        }
      }
      const gear = ret.gear !== undefined ? ret.gear : (body.children.find(o => o.isGroup && o.children.length >= 6 && o.position.y === 0) || null);
      // tag every mesh for raycast damage
      const meshes = []; root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = true; o.userData.zone = 'chest'; meshes.push(o); } });
      root.userData.aircraftId = id; root.userData.meshes = meshes;
      return { root, body, exhausts, gear, meshes, aircraft: A, height: 1.2 };
    }
  };

  BP.AIRCRAFT = AIRCRAFT; BP.AIRCRAFT_LIST = AIRCRAFT_LIST; BP.AircraftModels = AircraftModels;
})();
