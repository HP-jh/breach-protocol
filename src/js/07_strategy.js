/* ==========================================================================
   07_strategy.js  Operators, missions, loadouts, saves, results & meta loop
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { clamp, rand, G, AudioSys } = BP;

  const DEFAULT_SETTINGS = {
    sensitivity: 1.0, invertY: false, fov: 88, adsToggle: false, damageNumbers: true, screenShake: 1.0,
    masterVolume: 0.7, quality: 'auto', showFps: false, colorblind: false, reducedMotion: false, hudScale: 1.0, hudOpacity: 1.0,
    // v0.12: recruit | veteran | hardcore。新兵默认开启，降低敌人反应/命中与伤害，并给一点战术提示。
    difficulty: 'recruit', tacticalHints: true
  };
  const OPERATORS = [
    { id: 'assault', role: '突击', roleEn: 'ASSAULT', name: '雷隼 / KESTREL', callsign: 'KESTREL', passive: '破门本能：换弹速度 +15%', skillName: '突进脉冲', skill: '8 秒内移动速度 +25%，后坐力 -30%。', cooldown: 22, color: '#f0ad2f', req: null, reqText: '初始可用' },
    { id: 'recon', role: '侦察', roleEn: 'RECON', name: '夜枭 / NIGHTOWL', callsign: 'NIGHTOWL', passive: '热迹：小地图持续显示 22 米内的敌军', skillName: '鹰眼扫描', skill: '标记 28 米内全部敌军 8 秒，并提升威胁感知。', cooldown: 20, color: '#54dfe5', req: 'complete:silent', reqText: '完成「静默插入」解锁' },
    { id: 'support', role: '支援', roleEn: 'SUPPORT', name: '磐石 / ANVIL', callsign: 'ANVIL', passive: '战地急救：刺激剂 +1，脱战回血上限提高到 85', skillName: '补给脉冲', skill: '当前武器备弹 +30%，护甲 +30，附近队友回复 25 生命。', cooldown: 26, color: '#8ddf9a', req: null, reqText: '初始可用' },
    { id: 'expert', role: '专家', roleEn: 'SPECIALIST', name: '幽灵 / SPECTER', callsign: 'SPECTER', passive: '轻装：开镜与切枪速度 +18%', skillName: '电磁干扰', skill: '瘫痪 12 米内敌军 5 秒（Boss 1.5 秒）。', cooldown: 28, color: '#b0a4ff', req: 'complete:harbor', reqText: '完成「港口风暴」解锁' }
  ];
  const COMMANDER = { name: '顾岚', en: 'OVERSEER', callsign: 'OVERSEER', title: '上级指挥官 · 特遣指挥舰 AEGIS-7' };
  const STORY_ARCHIVE = [
    { id: 'prologue', tag: '序章', title: '阿苏尔港失联', text: '2147 年，私人港口城市 Port Azure 的自治当局突然切断了与联合特遣队的全部上行链路。情报显示，前海关情报官「灰鹭」正在向不明买家出售港口通行名单与冷链封条记录。特遣队指挥舰 AEGIS-7 在夜幕后抵达外海，你被授权接管「破阵」小队。' },
    { id: 'silent', tag: 'OP-01', title: '静默插入 · 名单', req: 'silent', text: '西仓库终端里的名单比预想更长：除了货主，还有四名自治当局的现役军官。灰鹭在终端被接入前就试图从北侧货架撤离，最终被小队截停。OVERSEER 将名单封存，要求在港口风暴行动前完成对指挥站的正面施压。' },
    { id: 'harbor', tag: 'OP-02', title: '港口风暴 · 三处支点', req: 'harbor', text: '控制点 A/B/C 被依次拿下。堆场里那辆「铁砧」坦克和头顶的「鹞鹰」无人机说明敌方已经动用合成兵种，但指挥站上行链路的最后一段日志显示：所有被切断的信道都指向同一个重装信号「WARDEN-09」。它不是雇佣兵，而是港口旧防务系统留下的半自主指挥核心，仍在执行封锁协议。' },
    { id: 'blackout', tag: 'OP-03', title: '断线 · 典狱长', req: 'blackout', text: '数据回传完成后，WARDEN-09 启动「断线」预案：宁可让整座港口失联，也不交出上行链路。小队在指挥站中庭顶住巡飞弹蜂群与装甲反扑，击倒典狱长，为 AEGIS-7 打开了进入 Port Azure 的主信道。' },
    { id: 'tidal', tag: 'OP-04', title: '潮汐制空 · 三栖突击', req: 'tidal', text: '东栈桥泊位上的坦克、武装直升机与巡逻快艇同时投入战斗。十人小队击沉「黑鲨」后驾艇抢滩东岸丛林岛，渗透东岸前哨夺取终端数据，再登上「雨林」直-9 与来袭敌机争夺雨林上空；随后徒步进入丛林，在诡雷与武装分子的伏击里击毙头目「蝮蛇」，从林间 LZ 撤离。' }
  ];
  const COMMS = {
    contact: [
      '接敌！全体寻找掩体，A 组压制，B 组准备跃进。',
      '敌方开火了。压制组先钉住他们，机动组不要走直线！',
      '雷达上出现交火热源。按交替掩护程序推进，别让一侧火力断档。'
    ],
    half: [
      'FRAGO：阶段过半。敌方预备队可能从翼侧摸上来，留一只眼睛看小地图。',
      'FRAGO：干得不错，但别停火。交替跃进，先占住下一个掩体再换弹。'
    ],
    allyDown: [
      '有人倒下了！先清掉压制点，队友 15 秒后会重新归队。',
      '注意伤员位置，压制组加大火力，给救援留出窗口。'
    ],
    lowHp: [
      '你的生命信号在掉！找掩体，用刺激剂，别单独冲。',
      'OVERSEER 提醒：先活下来，再完成任务。退到掩体后重整小队。'
    ],
    bossPhase2: [
      'FRAGO：WARDEN-09 进入过载阶段，射速和机动都在上升！保持距离，集火核心。',
      '典狱长过载了！冲击波会击退附近单位——拉开 7 米，用掩体卡视角。'
    ],
    wave: [
      'FRAGO：敌方增援正在接近，交替掩护守住当前位置。',
      'FRAGO：侦测到新热源，敌方小队分两翼压上，注意侧翼报告。'
    ],
    tank: [
      'FRAGO：敌方主战坦克进场！轻武器只会跳弹——用 AT-9 破甲弹打正面，或绕到车体后方打引擎舱。它被压制时会放烟转移，别追烟。',
      'FRAGO：装甲目标「铁砧」进入战区！步兵先散开，别和坦克停在同一条直线上；烟幕能遮断它的炮手视线，AT-9 瞄准车体后部收益最高。'
    ],
    ucav: [
      'FRAGO：高空发现「鹞鹰」察打无人机！它在给地面敌军校射，导弹靠视线锁定——进建筑、放烟幕，或者集火把它打下来。',
      'FRAGO：敌机在头顶盘旋并共享我方位置！别在开阔地停留，烟雾弹能让它的导弹丢失锁定，重武器可将其击落。'
    ],
    swarm: [
      'FRAGO：巡飞弹蜂群接近！它们血薄但会分散包抄，别让一架逼近到三米内；用自动武器或榴弹逐个击落，掩体和烟幕也能干扰近炸。',
      'FRAGO：多架巡飞弹从不同方向压上来！保持移动、背靠掩体，把火力分配到最近的两架，别在原地换弹。'
    ],
    heli: [
      'FRAGO：敌「秃鹫」武装直升机进入战区！它的 30mm 机炮会扫射开阔地，导弹靠视线锁定——用武装直升机机炮/火箭反打，或借掩体让坦克主炮解决它。',
      'FRAGO：头顶有旋翼声！「秃鹫」武直在绕圈猎杀，别站在空地中央；听到导弹告警立刻横向机动或拉烟。'
    ],
    jet: [
      'FRAGO：高速空情！「海东青」攻击机正在建立攻击航线，导弹几秒后发射；放烟幕、躲进建筑，或者升空用机炮/火箭迎头截击。',
      'FRAGO：敌攻击机掠过头顶！它转弯半径大，抓住它脱离的窗口输出；烟幕能切断导弹锁定。'
    ],
    boat: [
      'FRAGO：海面发现「水蛭」突击快艇！它们会绕着你转圈打炮，别在栈桥尽头停留——按 F 登乘巡逻艇，用甲板炮和 76mm 舰炮迎击。',
      'FRAGO：快艇编队从港外压上来了！它们的主炮是曲射弹道，航行时保持横向机动；坦克主炮和直升机火箭也能反舰。'
    ]
  };
  const INS_NORTH = [
    { id: 'gate', name: '北闸门', sub: 'NORTH GATE', desc: '正面进入中央堆场，掩体多，接敌最快。', x: 0, z: -37, yaw: Math.PI, route: '中线' },
    { id: 'west', name: '西侧通道', sub: 'SERVICE LANE', desc: '贴近西仓库北门，适合潜入或绕后。', x: -42, z: -33.5, yaw: -2.73, route: '西线' },
    { id: 'pier', name: '东栈桥', sub: 'EAST PIER', desc: '进入集装箱区北口，可利用堆叠箱体掩护。', x: 42.5, z: -35, yaw: 2.36, route: '东线' }
  ];
  const INS_SOUTH = [
    { id: 'cmd_north', name: '指挥站北门', sub: 'CMD NORTH', desc: '直接进入指挥站主入口，最快接管上行链路。', x: 22, z: 18.5, yaw: Math.PI, route: '中线' },
    { id: 'yard_west', name: '西南转运区', sub: 'SERVICE YARD', desc: '从西侧通道接近指挥站侧门，避开正面火力。', x: -13, z: 23.8, yaw: -1.66, route: '西线' },
    { id: 'cmd_east', name: '东侧码头', sub: 'EAST QUAY', desc: '沿栈桥进入指挥站东门，便于最终撤离。', x: 44, z: 22, yaw: 2.03, route: '东线' }
  ];
  // v5: littoral / vehicle-bay insertions (east pier gate, tank bay, helicopter pad)
  const INS_TIDE = [
    { id: 'tide_pier', name: '东栈桥闸口', sub: 'EAST PIER GATE', desc: '东栈桥泊位旁：巡逻快艇就在泊位外侧，坦克与直升机在港区南道 / 西南停机坪泊位，靠近后按 F 直接登乘。', x: 44.2, z: 17.2, yaw: -Math.PI / 2, route: '东线' },
    { id: 'tide_tank', name: '南道坦克泊位', sub: 'TANK BAY', desc: '出生在主战坦克旁：沿南侧大道即可驾车推进，或直接驶向港区腹地。', x: 29.0, z: 37.0, yaw: 1.57, route: '东线' },
    { id: 'tide_heli', name: '西南停机坪', sub: 'HELI PAD', desc: '紧邻武装直升机停机位，起飞即可进入空战航线。', x: -27.5, z: 31.5, yaw: -2.58, route: '西线' }
  ];
  const INS_FORTRESS = [
    { id: 'fort_beach', name: '西岸滩头', sub: 'WEST BEACH', desc: '从西岸滩头徒步渗透，沿小径直插东岸前哨；掩体多但路程最长。', x: 98.6, z: 74.2, yaw: -1.03, route: '西线' },
    { id: 'fort_pad', name: '雨林停机坪', sub: 'RAINFOREST PAD', desc: '空降到东侧停机坪，贴近前哨与要塞核心；开局即接敌。', x: 126.5, z: 78.5, yaw: 0.70, route: '东线' },
    { id: 'fort_lz', name: '林间 LZ', sub: 'JUNGLE LZ', desc: '从南侧林间 LZ 插入，位于村落要塞外围，适合近战与爆破手。', x: 118.8, z: 80.4, yaw: 3.14, route: '南线' }
  ];
  const MISSIONS = [
    {
      id: 'silent', num: '01', name: '静默插入', en: 'SILENT INSERT', tag: '渗透 / 情报 / 暗杀', difficulty: '低威胁',
      desc: '夜间从北侧泊位渗入 Port Azure。接入西仓库的海关情报终端，清除叛变情报官「灰鹭」，随后从东南停机坪撤离。',
      longDesc: '三条进入路线均可抵达西仓库。建议压低姿态、利用消音器与仓库立柱掩护；一旦触发警报，敌方小队会相互呼叫并尝试侧翼包抄。',
      threatDelta: 0, rewardMult: 1.0, req: null, reqText: '初始可用', threatBase: 1,
      reward: { xp: 480, supply: 130, intel: 40, parts: 14, reputation: 60 },
      enemySummary: '步枪兵 ×6 · 突击兵 ×2 · 狙击手 ×1 · 目标「灰鹭」×1 · 撤离阶段巡飞弹蜂群 ×4',
      enemyComp: [['步枪兵', 6, '中距离点射，会找掩体并盲射压制'], ['突击兵', 2, '快速侧翼贴近，近距离高射速'], ['狙击手', 1, '红外预警激光，远距离高伤害'], ['目标「灰鹭」', 1, '精英目标，护甲提高，击杀后掉落补给'], ['巡飞弹蜂群', 4, '撤离阶段从下方逼近，分散包抄、近炸；可被任意武器击落']],
      modifier: { name: '夜色掩护', desc: '敌方基础视野 -12%，但中弹后压制更难恢复。', enemyViewMul: 0.88, enemySpreadMul: 1.06 },
      recommended: '主武器：VK-7「游隼」 / SY-12「蜂群」；配件：红点 + 补偿器；支援：烟雾（可遮断无人机）。',
      opening: 'OVERSEER → 破阵：夜幕后从北泊位渗入 Port Azure，接入海关终端、清除「灰鹭」并带回名单。动作要轻，但别把命丢在仓库里。',
      opord: {
        situation: 'Port Azure 自治当局切断上行链路已 14 小时。前情报官「灰鹭」藏在西仓库，携带港口通行名单；北侧泊位守备薄弱，东栈桥有狙击手观察哨。',
        mission: '小队于 04:20 前从北侧渗入，接入西仓库情报终端，清除「灰鹭」，从东南停机坪撤离。',
        execution: '先接入终端，再根据名单定位灰鹭。全程利用掩体与交替掩护：A 组压制，B 组跃进。撤离阶段会遭遇巡飞弹蜂群：分散移动、用自动火力或 SY-12 蜂群抢先反制，烟雾可干扰近炸。',
        intent: '目的：夺回名单并切断敌方情报网；关键任务：终端数据完整回传、灰鹭无法带走副本。终端被触发后敌方会迅速警觉，不必强求无声。',
        support: '消音器、烟雾弹与侦察无人机能降低接敌压力；面对蜂群时可换用 SY-12 蜂群发射器以蜂制蜂。',
        signal: '无线电频道 OPS-1 全程在线；接敌按 3D 格式报告，指挥轮 X 下达指令，Tab 查看战术图。'
      },
      storyTitle: '名单',
      epilogue: 'OVERSEER：名单已封存。灰鹭的市场买家里有四名现役军官——这不是走私，而是一次里应外合的夺港行动。休息十分钟，下个目标：正面突入港口。',
      insertions: INS_NORTH,
      stages: [
        { type: 'hack', title: '潜入西仓库，接入情报终端', radio: '北侧泊位已突破。西仓库终端在冷库东侧，接入并下载海关名单。', point: [-40.0, -5.2], radius: 3.4, hold: 3.0, fragoMid: 'FRAGO：红外热源靠近西仓库。敌方巡逻队会沿中线与北门搜索，继续接入，别惊动外围。',
          spawn: [
            { type: 'rifleman', x: -32.5, z: -13.5, yaw: 2.4 }, { type: 'rifleman', x: -29.0, z: 3.5, yaw: 3.5 },
            { type: 'assault', x: -7.5, z: -21.0, yaw: Math.PI }, { type: 'rifleman', x: 6.5, z: -7.5, yaw: Math.PI },
            { type: 'sniper', x: 39.5, z: 1.5, yaw: 0.9 }
          ] },
        { type: 'kill', title: '清除目标：情报官「灰鹭」', targetId: 'hvt', radio: '终端数据确认「灰鹭」藏在仓库北侧货架后。清除他，别让他带走名单。', point: [-41.0, -14.0], radius: 4.0, fragoMid: 'FRAGO：灰鹭有贴身护卫，交火后敌方会向仓库北侧机动包抄，卡住通道。',
          spawn: [
            { type: 'hvt', x: -41.2, z: -14.8, tag: 'hvt', yaw: 0.9 }, { type: 'assault', x: -36.5, z: -6.5, yaw: 2.2 },
            { type: 'rifleman', x: -29.0, z: -15.5, yaw: 2.8 }
          ] },
        { type: 'extract', title: '前往东南停机坪撤离', radio: '名单已回传。撤离直升机正在东南停机坪待命，沿东侧栈桥或西南转运区撤离。', point: [40, 34], radius: 4.4, fragoMid: 'FRAGO：撤离区上空发现巡飞弹蜂群！它们血薄但会分散俯冲，别在一处停留，用自动火力逐个击落。',
          spawn: [ { type: 'assault', x: 30.5, z: 5.5, yaw: 3.6 }, { type: 'rifleman', x: 37.5, z: 16.5, yaw: 3.0 }, { type: 'swarm', x: 35, z: 21, count: 4, alerted: true } ] }
      ]
    },
    {
      id: 'harbor', num: '02', name: '港口风暴', en: 'HARBOR STORM', tag: '正面突击 / 区域控制', difficulty: '中威胁',
      desc: '对 Port Azure 发起正面强攻。依次压制西仓库入口、集装箱堆场与南侧指挥站，建立三个控制点后从停机坪撤离。',
      longDesc: '三个控制区必须肃清区域内敌军后才会开始累积控制进度。敌方会呼叫增援并主动侧翼，指挥小队交替推进能显著降低队友倒地概率。',
      threatDelta: 1, rewardMult: 1.15, req: 'complete:silent', reqText: '完成「静默插入」解锁', threatBase: 2,
      reward: { xp: 720, supply: 190, intel: 55, parts: 24, reputation: 95 },
      enemySummary: '步枪兵 ×8 · 突击兵 ×7 · 狙击手 ×1 · 重装兵 ×2 · 主战坦克 ×1 · 察打无人机 ×1 · 巡飞弹蜂群 ×3 · 增援若干',
      enemyComp: [['步枪兵', 8, '中距离火力与压制'], ['突击兵', 7, '近距侧翼与冲点'], ['重装兵', 2, '高护甲、长点射压制'], ['狙击手', 1, '封锁东侧集装箱通道'], ['「铁砧」主战坦克', 1, 'B 点守备：高护甲、主炮范围杀伤；轻武器跳弹，绕后打引擎舱'], ['「鹞鹰」察打无人机', 1, 'C 点上空盘旋校射，发射可被烟幕打断锁定的导弹'], ['巡飞弹蜂群', 3, '撤离阶段多向俯冲自爆']],
      modifier: { name: '强攻节奏', desc: '敌方生命 +5%，但友军伤害 +10%，控制区奖励更高。', enemyHpMul: 1.05, enemySpreadMul: 0.96, allyDmgMul: 1.1 },
      recommended: '主武器：拒马 AT-9（打坦克）或 Mk-19 榴弹；副选 Bastion；支援：烟雾 + 弹药空投；干员：专家（EMP 可瘫痪无人机与坦克观瞄）。',
      opening: 'OVERSEER → 破阵：这次不藏了。从北侧打进去，依次拿下 A/B/C 三个支点，给敌方一点真正的压力。我会看着你们的侧翼。',
      opord: {
        situation: '名单暴露后敌方加强了堆场与指挥站守备：西仓库入口机枪封锁，东部集装箱区有狙击手和重装兵，南侧指挥站三门前均筑有掩体。',
        mission: '小队强攻 Port Azure，依次控制西仓库入口（A）、集装箱堆场（B）、南侧指挥站（C），随后从东南停机坪撤离。',
        execution: '每个控制区先清内部守军再占点。B 点坦克：AT-9 正面两发或绕后打引擎舱一发，它残血放烟时停火听声辨位；C 点先打 UCAV 或放烟断锁；蜂群用 Mk-19/自动火力清。敌方投弹时立刻散开。',
        intent: '目的：让敌方相信我方主攻在正面，为后续接管上行链路创造条件。关键任务：十人小队的交叉火力不能断，优先击杀侧翼突击兵与狙击手。',
        support: '烟雾能同时遮断坦克炮手与 UCAV 导弹锁定；哨戒机枪塔可补足侧门火力；弹药空投保证反装甲弹药不断档。',
        signal: '频道 OPS-1；每阶段开始 OVERSEER 会下发 FRAGO，注意看屏幕上方无线电与目标栏。'
      },
      storyTitle: '三处支点',
      epilogue: 'OVERSEER：三个支点都拿下了。指挥站日志里全指向同一个代号——WARDEN-09。它不是人。下轮任务：接管上行链路，把它逼出来。',
      insertions: INS_NORTH,
      stages: [
        { type: 'capture', title: '压制西仓库入口（控制点 A）', zone: 'A', radio: '行动开始。先拿下西仓库入口，肃清区域内敌军后保持站位。', point: [-14.5, -9.5], radius: 5.2, hold: 5.5, fragoMid: 'FRAGO：A 点守军在呼叫增援！留下一组压制侧门，别让他们从背面进来。',
          spawn: [ { type: 'rifleman', x: -31.5, z: -11.0, yaw: 1.3 }, { type: 'assault', x: -24.0, z: -3.5, yaw: 1.8 }, { type: 'rifleman', x: -11.5, z: -19.0, yaw: 2.8 }, { type: 'assault', x: -2.5, z: -22.0, yaw: 3.2 }, { type: 'heavy', x: -16.0, z: -26.0, yaw: 3.1 } ] },
        { type: 'capture', title: '夺取集装箱堆场（控制点 B）', zone: 'B', radio: 'A 点已控制。下个目标：东侧集装箱堆场，注意高处与箱体间通道。', point: [27, -12], radius: 5.5, hold: 6.5, fragoMid: 'FRAGO：B 点有一辆「铁砧」坦克顶在堆场中央！轻武器跳弹——换 AT-9 打正面，或让机动组绕到车体后方打引擎舱；别和坦克待在同一直线上。',
          spawn: [ { type: 'rifleman', x: 22.5, z: -19.0, yaw: 2.7 }, { type: 'assault', x: 34.0, z: -16.5, yaw: 1.7 }, { type: 'rifleman', x: 37.0, z: -1.5, yaw: 1.1 }, { type: 'assault', x: 19.0, z: -14.0, yaw: 1.6 }, { type: 'heavy', x: 33.8, z: 7.0, yaw: 0.3 }, { type: 'sniper', x: 43.0, z: 12.0, yaw: 0.7 }, { type: 'tank', x: 24.2, z: -12.2, yaw: 1.45, alerted: true } ] },
        { type: 'capture', title: '控制南侧指挥站（控制点 C）', zone: 'C', radio: 'B 点已控制。指挥站有三个入口，清掉里面的守军并夺回上行链路。', point: [24, 27], radius: 5.0, hold: 7.0, fragoMid: 'FRAGO：指挥站上空有「鹞鹰」无人机校射！地面守军会得到精确方位，进建筑或放烟断锁，用重火力把它打下来。',
          spawn: [ { type: 'rifleman', x: 17.0, z: 22.5, yaw: 3.8 }, { type: 'assault', x: 31.0, z: 23.5, yaw: 3.7 }, { type: 'rifleman', x: 28.5, z: 31.5, yaw: 4.2 }, { type: 'assault', x: 18.5, z: 32.0, yaw: 4.6 }, { type: 'heavy', x: 24.0, z: 19.0, yaw: 3.14 }, { type: 'sniper', x: 44.0, z: 14.0, yaw: 0.5 }, { type: 'ucav', x: 30.5, z: 30.0, alerted: true } ] },
        { type: 'extract', title: '前往东南停机坪撤离', radio: '指挥站已控制。全员撤往东南停机坪，保持站位直到直升机确认。', point: [40, 34], radius: 4.4,
          spawn: [ { type: 'assault', x: 39.0, z: 18.5, yaw: 3.0 }, { type: 'rifleman', x: 36.5, z: 31.5, yaw: 4.2 }, { type: 'assault', x: 45.0, z: 27.0, yaw: 4.4 }, { type: 'swarm', x: 38, z: 23, count: 3, alerted: true } ] }
      ]
    },
    {
      id: 'blackout', num: '03', name: '断线', en: 'DEAD AIR', tag: '防守 / 撤离 / BOSS', difficulty: '高威胁',
      desc: '接管南侧指挥站的上行链路，在上传窗口内守住三波进攻。数据回传后，重装指挥官「典狱长 WARDEN-09」将进入战场。',
      longDesc: '防守阶段只有站在上行链路 5 米范围内才会推进上传进度。BOSS 在生命低于 50% 后进入第二阶段：射速提升、机动力增强，并周期性释放范围冲击波。',
      threatDelta: 2, rewardMult: 1.3, req: 'complete:harbor', reqText: '完成「港口风暴」解锁', threatBase: 3,
      reward: { xp: 980, supply: 300, intel: 90, parts: 42, reputation: 150 },
      enemySummary: '三波守军（约 14 人）· 主战坦克 ×1 · 巡飞弹蜂群 ×4 · 察打无人机 ×1 · 双阶段 Boss「WARDEN-09」· 护卫无人机 ×2',
      enemyComp: [['三波混编守军', 14, '突击兵与步枪兵交替压入，第二波带坦克、第三波带巡飞弹蜂群'], ['「铁砧」主战坦克', 1, '第二波从东门压入；用 AT-9 或绕后引擎舱'], ['巡飞弹蜂群', 4, '第三波与 Boss 阶段从多向俯冲自爆'], ['「鹞鹰」察打无人机', 1, 'Boss 阶段高空校射并发射导弹'], ['典狱长 WARDEN-09', 1, '阶段一重机枪压制；阶段二过载、加速并释放冲击波'], ['护卫无人机', 2, '绕飞骚扰，血薄但难以命中']],
      modifier: { name: '上行链路过载', desc: '防守持续 40 秒；Boss 阶段二射速 +22%，冲击波会造成击退。', enemySpreadMul: 0.92, bossRage: true },
      recommended: '主武器：拒马 AT-9（应对第二波坦克）或 Bastion；备选 Mk-19 清蜂群；支援：弹药空投 + 侦察无人机；干员：专家 / 支援。',
      opening: 'OVERSEER → 破阵：指挥站里有一台还在执行封锁协议的老机器。接管上行链路、守住 40 秒，它会亲自来阻止你们。',
      opord: {
        situation: 'WARDEN-09 是旧港口防务网络的半自主指挥核心，控制南侧指挥站的中庭上行链路。它正在周期性向外部发送「断线」指令，三波守军已在附近集结。',
        mission: '小队从南侧进入指挥站，接管上行链路并固守 40 秒，击败 WARDEN-09，随后从东南停机坪撤离。',
        execution: '守住链路 5 米圈。第二波坦克从东门压入：AT-9 正面或绕后引擎舱，残血烟幕时听声辨位；第三波蜂群贴近前击落；Boss 阶段先打掉头顶 UCAV 或放烟断锁，再拉开距离集火核心。',
        intent: '目的：保住主信道直到数据回传完成；关键任务：别让敌人站进链路圈，Boss 过载时小队要分散但不能脱节。',
        support: '弹药空投、侦察无人机与哨戒机枪塔优先；支援干员的补给脉冲可救活被压制的队友。',
        signal: '频道 OPS-1；Boss 进入二阶段时我会立刻下达 FRAGO，留意无线电。'
      },
      storyTitle: '典狱长',
      epilogue: 'OVERSEER：WARDEN-09 已离线，主信道打开。Port Azure 的夜还很长——但今晚，这座港口重新听到了我们的频道。行动结束，带回你的小队。',
      insertions: INS_SOUTH,
      stages: [
        { type: 'reach', title: '进入南侧指挥站，接管上行链路', radio: '南侧指挥站仍在敌方控制下。从任意入口进入中庭，靠近上行链路终端。', point: [24, 27], radius: 5.0, spawn: [ { type: 'assault', x: 29.5, z: 22.5, yaw: 4.0, alerted: true }, { type: 'rifleman', x: 19.0, z: 31.0, yaw: 4.5, alerted: true }, { type: 'rifleman', x: 31.0, z: 31.0, yaw: 4.8, alerted: true } ] },
        { type: 'defend', title: '守住上行链路，等待数据回传', radio: '上行链路接管完成。固守终端，数据回传完成前不要让敌人靠近。', point: [24, 27], radius: 5.0, duration: 40, fragoMid: 'FRAGO：上传过半！敌方正经北门与东门压入——东门有主战坦克，北门有重装兵，分组交替守住射界，反装甲武器留给坦克！',
          waves: [
            { at: 0, radio: '第一波敌军从北门和东门压入！', spawn: [ { type: 'assault', x: 20.0, z: 18.2, yaw: 3.14, alerted: true }, { type: 'rifleman', x: 28.0, z: 18.2, yaw: 3.14, alerted: true }, { type: 'rifleman', x: 36.5, z: 26.5, yaw: 4.71, alerted: true } ] },
            { at: 12, radio: '第二波增援接近，东门有装甲目标！', spawn: [ { type: 'assault', x: 18.8, z: 18.2, yaw: 3.2, alerted: true }, { type: 'assault', x: 23.5, z: 18.2, yaw: 3.14, alerted: true }, { type: 'rifleman', x: 36.2, z: 28.5, yaw: 4.7, alerted: true }, { type: 'tank', x: 39.4, z: 26.6, yaw: 4.71, alerted: true } ] },
            { at: 25, radio: '最后一波：北门重装兵，上空有巡飞弹蜂群！', spawn: [ { type: 'heavy', x: 23.0, z: 18.0, yaw: 3.14, alerted: true }, { type: 'assault', x: 11.2, z: 25.5, yaw: 1.57, alerted: true }, { type: 'rifleman', x: 36.1, z: 26.0, yaw: 4.71, alerted: true }, { type: 'assault', x: 30.0, z: 18.2, yaw: 3.14, alerted: true }, { type: 'swarm', x: 25, z: 20, count: 4, alerted: true } ] }
          ], spawn: [] },
        { type: 'boss', title: '击败「典狱长」WARDEN-09', targetId: 'boss', radio: '数据回传完成——但重型信号正在逼近。是「典狱长」，击倒他！', point: [24, 31.5], radius: 6.0, fragoMid: 'FRAGO：典狱长的装甲正在过载，注意冲击波击退；头顶有「鹞鹰」校射，先放烟或把它打下来，再拉开距离打核心！',
          spawn: [ { type: 'boss', x: 15.6, z: 31.4, tag: 'boss', yaw: -1.4, alerted: true, hpMul: 1.0 }, { type: 'drone', x: 18.2, z: 28.6, alerted: true }, { type: 'drone', x: 31.0, z: 29.0, alerted: true }, { type: 'ucav', x: 33.0, z: 33.0, alerted: true } ] },
        { type: 'extract', title: '前往东南停机坪撤离', radio: 'WARDEN-09 已失联！所有单位撤往东南停机坪。', point: [40, 34], radius: 4.4,
          spawn: [ { type: 'assault', x: 39.5, z: 19.0, yaw: 3.1 }, { type: 'rifleman', x: 42.8, z: 27.0, yaw: 4.2 }, { type: 'swarm', x: 36, z: 26, count: 3, alerted: true } ] }
      ]
    },
    {
      id: 'tidal', num: '04', name: '潮汐夺岛', en: 'TIDAL ASSAULT', tag: '海战 / 抢滩 / 空战 / 丛林战', difficulty: '高威胁 · 三栖纵深突击',
      desc: 'OP-04：击沉旗舰「黑鲨」→ 驾艇抢滩东岸丛林岛 → 渗透夺取东岸前哨终端 → 登机迎战敌机夺回雨林上空 → 徒步进入丛林（战地补给三选一 / 隐藏情报 / 红圈迫击炮弹幕 / 敌方无线电干扰站）→ 击毙头目「蝮蛇」→ 林间 LZ 撤离。',
      longDesc: '按 F 登乘/离开载具。坦克：W/S 行驶、A/D 转向、鼠标操炮、左键 125mm 主炮。直升机：鼠标控制航向与俯仰，W/S/A/D 机动，空格上升 / Ctrl 下降，左键 30mm 机炮，右键 AKD-9 火箭。快艇：鼠标控制航向，W 加速，左键甲板炮，右键 76mm 舰炮。丛林内按住 F 拆除非触发诡雷；滩头/前哨/村落有 3 个补给箱，按住 F 开箱三选一战地强化（穿甲弹芯/防弹插板/急救包/指挥链路/肾上腺素/爆破手背包）；林间藏有 3 份情报物，按 F 拾取可 +1 指挥点并标记周边敌情。第 5-6 阶段进入迫击炮观察哨覆盖区，红圈落点约 2.3 秒后落地，必须持续移动或借茅屋/岩石遮挡；头目战开始敌方会启动干扰站让无人机打击离线，先摧毁村东干扰天线拖车。直升机按 C 释放热诱弹可诱骗来袭跟踪导弹。',
      threatDelta: 2, rewardMult: 1.55, req: 'complete:blackout', reqText: '完成「断线」解锁', threatBase: 3,
      reward: { xp: 1520, supply: 440, intel: 140, parts: 70, reputation: 240 },
      enemySummary: '港区守军 ·「秃鹫」武直 ×4 ·「海东青」攻击机 ×4 ·「水蛭」快艇 ×5 · 旗舰「黑鲨」×1 · 丛林武装分子 ×5 · 头目「蝮蛇」×1 · 自爆无人机×2（二阶段）· 无线电干扰站 ×1 · 迫击炮观察哨 · 诡雷 ×7',
      enemyComp: [
        ['「秃鹫」武装直升机', 4, '绕圈猎杀：30mm 机炮扫射 + 视线锁定的跟踪导弹；岛上空战阶段 2 架 + 港区 2 架'],
        ['「海东青」攻击机', 4, '高速攻击航线：掠过扫射并释放空地导弹；岛上空战阶段 2 架 + 港区 2 架'],
        ['「水蛭」突击快艇', 5, '绕圈游走，主炮曲射；会绕开丛林岛岸线，可被舰炮/直升机火箭击沉'],
        ['指挥艇「黑鲨」', 1, '双倍血量的旗舰快艇；击沉后开放东岸抢滩阶段'],
        ['丛林武装分子', 5, '丛林伏击组：SMG 近战、依托沙袋/木屋/树干掩护，与头目「蝮蛇」组成口袋阵'],
        ['头目「蝮蛇」', 1, '560HP 丛林头目：轻机枪持续压制，不撤退，被击毙后开放 LZ 撤离'],
        ['诡雷 IED', 7, '滩头→前哨→停机坪→LZ 小径上的诱爆炸弹：靠近 2 米触发，0.55 秒蜂鸣后爆炸（半径 5.5m/55 伤害）；3.4m 内按住 F 可提前拆除'],
        ['迫击炮观察哨', 1, '第 5-6 阶段岛内警戒炮击：红圈预警 2.3 秒后落弹（半径约 4m，伤害 52 对玩家 / 46 对队友 / 66 对敌人），移动即可脱离'],
        ['无线电干扰站', 1, '头目战激活，压制小队侦察 UAV 与「无人机打击」指令（指挥轮盘会提示离线）；位于村东（126.8, 92.2），150HP 可摧毁，摧毁后链路恢复'],
        ['自爆无人机 ×2', 2, '头目「蝮蛇」血量低于 52% 的二阶段增援：从两翼低空扑来，优先用自动武器击落']
      ],
      modifier: { name: '三栖纵深', desc: '海战→抢滩→渗透夺点→直升机空战→丛林伏击/IED/补给三选一/情报收集/红圈迫击炮→干扰站+头目二阶段→LZ 撤离；10 人小队分工协同（火力组长/重武器手/反装甲手/无人机操控手/卫生员/精确射手/爆破手/步枪手）。', allyDmgMul: 1.05, enemySpreadMul: 0.95 },
      recommended: '先登乘快艇或直升机击沉「黑鲨」；抢滩后沿小径拾取 3 份情报物（+指挥点并标记敌人）并开启 3 个补给箱（优先防弹插板/指挥链路/穿甲弹芯）；前哨终端按 F 交互；空战登上直-9「雨林」，导弹告警时按 C 放热诱弹。进丛林后红圈炮击不断落地，别在开阔地停留；头目战先绕东摧毁干扰站恢复无人机打击，再把「蝮蛇」打至半血应对两架自爆无人机。',
      opening: 'OVERSEER → 破阵：敌旗舰「黑鲨」还在港外锚地，东边丛林岛就是他们的退路。先夺海，再抢滩，把岛上的前哨、天空和丛林一并拿下来。',
      opord: {
        situation: '敌海上编队以旗舰「黑鲨」为核心在港外锚地集结，东侧丛林岛设有东岸前哨指挥终端、「雨林」停机坪与林间 LZ。敌武装直升机、攻击机与丛林武装分子在岛上布防，小径埋设了诡雷，头目「蝮蛇」藏身于 LZ 附近村落。',
        mission: '十人小队先在东栈桥登乘载具，于港外锚地击沉旗舰「黑鲨」；随后驶向东岸滩头登陆，渗透东岸前哨夺取终端数据；在雨林停机坪登乘直-9「雨林」，击落来袭的 2 架武直与 2 架攻击机；最后下机徒步进入丛林，清除或规避 IED，击毙头目「蝮蛇」，从林间 LZ 撤离。',
        execution: '阶段 1 海战：巡游艇 76mm/直升机火箭集火「黑鲨」。阶段 2 抢滩：快艇驶入滩头 12.5m 圈即自动离艇登陆。阶段 3 渗透：沿小径抵达东岸前哨终端并按住 F 完成 3.2 秒入侵；沿路可开滩头/前哨补给箱三选一强化并拾取隐藏情报物。阶段 4 空战：停机坪直-9「雨林」可用，按 C 释放热诱弹诱骗跟踪导弹、击落全部来袭敌机。阶段 5 徒步：LZ 北侧空地降落并下机，进入丛林集结点，途中红色炮击圈约 2.3 秒后落地。阶段 6 清剿：先摧毁村东干扰站恢复无人机链路，击毙头目「蝮蛇」（半血进入二阶段召唤 2 架自爆无人机）；阶段 7 在 LZ 守 1.8 秒撤离。',
        intent: '目的：彻底拔除 Port Azure 东侧海上与丛林纵深支点；关键任务：注意载具血量，快艇冲滩后会留在滩头；丛林小径的诡雷与迫击炮弹幕会同时伤害敌我；补给箱三选一、3 份情报物、村东干扰站是 v7 的战场变量，善用它们。',
        support: '10 人小队分工随队：重武器手对空对地压制，反装甲手自动打载具/敌机，无人机操控手周期放侦察 UAV 并响应「无人机打击」，卫生员周期救治，组长存活提供全队伤害加成。支援空投/烟幕照常可用。',
        signal: '频道 OPS-1。海情/空情/丛林敌情由 OVERSEER 逐阶段通报；HUD 右侧显示 10 人分工与状态，X 键指挥轮盘可下达 6 条指令；补给箱开箱时按 1/2/3 选择强化，按 Esc 放弃。'
      },
      storyTitle: '潮汐夺岛',
      epilogue: 'OVERSEER：旗舰沉没、前哨失守、雨林上空清空，头目「蝮蛇」被确认击毙。直-9 从林间 LZ 拉起，丛林岛重新沉入夜色。Port Azure 的潮水，终于回到了联合特遣队这一边。干得漂亮，破阵。',
      insertions: INS_TIDE,
      stages: [
        { type: 'reach', title: '抵达东栈桥登乘区', detail: '穿过码头闸口，前往东栈桥中段', radio: '东栈桥在指挥站正东，穿过码头闸口就是载具泊位。靠近坦克/直升机/快艇按 F 登乘，先到栈桥中段集合。',
          point: [53, 17], radius: 6.0,
          spawn: [ { type: 'heli', x: 78, z: 22, alerted: true }, { type: 'jet', x: 86, z: 54, alerted: true }, { type: 'boat', x: 88, z: 28, alerted: true }, { type: 'rifleman', x: 45.0, z: 11.0, alerted: true }, { type: 'assault', x: 41.6, z: 21.8, alerted: true }, { type: 'heavy', x: 42.2, z: 26.4, alerted: true } ] },
        { type: 'kill', title: '击沉指挥快艇「黑鲨」', targetId: 'flagship', radio: '港外锚地发现敌旗舰「黑鲨」！它带着两条突击快艇和空中掩护。用巡逻艇 76mm 舰炮、直升机火箭或坦克主炮击沉它。',
          point: [86, 18], radius: 10, fragoMid: 'FRAGO：「黑鲨」正在转向逃窜！保持追击，先清掉护航快艇，别让空中单位咬住尾巴。',
          spawn: [ { type: 'boat', x: 86, z: 18, tag: 'flagship', name: '指挥快艇「黑鲨」', hpMul: 2.1, alerted: true }, { type: 'boat', x: 78, z: 34, alerted: true }, { type: 'boat', x: 96, z: 30, alerted: true }, { type: 'heli', x: 72, z: 44, name: '「秃鹫」武直 · 猎手', alerted: true }, { type: 'jet', x: 82, z: -12, alerted: true }, { type: 'rifleman', x: 45.6, z: 22.8, alerted: true } ] },
        { type: 'reach', title: '抢滩登陆：驶向东岸滩头', detail: '驾驶快艇或直升机抵达丛林岛西岸滩头（半径 12.5m，自动离艇登陆）', radio: 'FRAGO：「黑鲨」沉了，但他们的指挥终端还在东岸丛林岛！立刻转向东北，驶向东岸滩头抢滩，全队准备登陆渗透。',
          point: [96.8, 70.5], radius: 12.5, autoBeach: true,
          spawn: [ { type: 'boat', x: 103, z: 48, alerted: true }, { type: 'heli', x: 94, z: 56, name: '「秃鹫」武直 · 滩头游猎', alerted: true } ] },
        { type: 'hack', title: '渗透东岸前哨，夺取指挥终端', detail: '沿丛林小径抵达东岸前哨终端，按住 F 入侵 3.2 秒（注意小径诡雷）', radio: '滩头暂时安全。沿泥泞小径向东北渗透东岸前哨，终端里有「蝮蛇」和岛上防御部署的全部数据。注意脚下诡雷，看到可疑装置提前按住 F 拆除。滩头、前哨和村里各有一个空投补给箱（按住 F 开箱，按 1/2/3 三选一战术强化）；林间还藏着 3 份情报物，按 F 拾取可补充指挥点并标记周围敌人。',
          point: [114.6, 64.5], radius: 3.4, hold: 3.2, approach: '前往东岸前哨的指挥终端（沿途按住 F 开补给箱 / 拾取情报物）',
          spawn: [ { type: 'insurgent', x: 112.8, z: 66.6, alerted: false, tag: 'outpostGuard' }, { type: 'insurgent', x: 117.6, z: 66.0, alerted: false, tag: 'outpostGuard' }, { type: 'rifleman', x: 119.2, z: 62.8, alerted: false, tag: 'outpostGuard' } ] },
        { type: 'airclear', title: '雨林上空清场：击落来袭敌机', detail: '登乘停机坪上的直-9「雨林」，击落 2 架「秃鹫」武直与 2 架「海东青」攻击机（C 热诱弹 ×3）', radio: 'FRAGO：终端数据已回传！敌方增援机群正扑向丛林岛——停机坪上留了一架直-9「雨林」，立刻登机升空，把雨林上空夺回来！空战中被跟踪导弹咬住时按 C 释放热诱弹。',
          point: [128, 76], radius: 6.5,
          spawn: [ { type: 'heli', x: 144, z: 64, name: '「秃鹫」武直 · 雨林一号', alerted: true }, { type: 'heli', x: 140, z: 94, name: '「秃鹫」武直 · 雨林二号', alerted: true }, { type: 'jet', x: 150, z: 78, name: '「海东青」攻击机 · 雨林三号', alerted: true }, { type: 'jet', x: 118, z: 104, name: '「海东青」攻击机 · 雨林四号', alerted: true } ] },
        { type: 'reach', title: '下机徒步，进入丛林集结点', detail: '在 LZ 北侧空地降落并按 F 离机，徒步进入丛林集结点（半径 4.5m，必须下机；红圈迫击炮会持续落地）', radio: '空情清空，干得漂亮！但「蝮蛇」还躲在南边丛林里——在 LZ 北侧空地降落，全员下机，徒步进入丛林搜剿。警告：武装分子有迫击炮观察哨，丛林里出现红圈就立刻转移！',
          point: [121.5, 83.0], radius: 4.5, requireFoot: true,
          spawn: [ { type: 'insurgent', x: 116.2, z: 86.6, alerted: false, tag: 'jungleAmbusher' }, { type: 'insurgent', x: 125.2, z: 85.6, alerted: false, tag: 'jungleAmbusher' } ] },
        { type: 'kill', title: '击毙丛林头目「蝮蛇」', targetId: 'jungleBoss', radio: '热源确认：头目「蝮蛇」就在 LZ 附近村落！他手里有轻机枪，周围都是伏击组和诡雷。小心——村里有敌方无线电干扰站，会压掉无人机链路；先摧毁村东的干扰天线拖车（地图东南），再让重武器手压制、无人机侦察。',
          point: [119.6, 88.4], radius: 8.0, fragoMid: 'FRAGO：「蝮蛇」受伤后在木屋和沙袋之间转移，别追进诡雷区！他进入狂暴二阶段会放出两架自爆无人机，先打无人机再集火头目；干扰站没拆的话无人机打击仍然离线。',
          spawn: [ { type: 'warlord', x: 118.6, z: 88.2, tag: 'jungleBoss', name: '头目「蝮蛇」', alerted: true, hpMul: 1.0 }, { type: 'insurgent', x: 122.8, z: 86.6, alerted: true, tag: 'jungleViper' }, { type: 'insurgent', x: 124.0, z: 90.8, alerted: true, tag: 'jungleViper' }, { type: 'insurgent', x: 117.2, z: 92.6, alerted: true, tag: 'jungleViper' }, { type: 'insurgent', x: 120.6, z: 93.4, alerted: true, tag: 'jungleViper' }, { type: 'sniper', x: 112.8, z: 88.4, alerted: true, tag: 'jungleViper' } ] },
        { type: 'extract', title: '丛林 LZ 登机撤离', detail: '在 LZ 圈内坚守 1.8 秒，等待救援直升机接应撤离', radio: '「蝮蛇」已被击毙！武装分子正在溃散，救援直升机已转向 LZ——进入撤离圈，守住 1.8 秒，我们回家。',
          point: [121.5, 89.5], radius: 5.2, hold: 1.8, forbidSpawn: true }
      ]
    },
    {
      id: 'tempest', num: '05', name: '铁幕风暴', en: 'IRON TEMPEST', tag: '风暴夜战 / 海空联合 / 饱和蜂群', difficulty: '很高威胁 · 夜战三栖',
      desc: 'OP-05：风暴夜，敌方雇佣舰队「赤潮」突入 Port Azure。东栈桥固守 30 秒 → 驶艇出海击沉旗舰「风暴先锋」→ 港区停机坪重夺雨林般制空权 → 击毙督战官「雷锤」→ 东栈桥登艇撤离。',
      longDesc: '风暴夜降低能见度：远距离肉眼识别更困难，但闪电会短暂照亮战场。海战可登乘巡逻艇 76mm、坦克 125mm 或直升机火箭；空战使用港区东南停机坪的直-9，按 C 释放热诱弹对抗跟踪导弹。第 3、5、6 阶段会出现 5–9 架规模的协调蜂群：领航机高空标定、诱饵机佯动、主攻与左右两翼错时俯冲——听无线电判断来袭方向，别让它们贴脸。',
      threatDelta: 2, rewardMult: 1.5, req: 'complete:tidal', reqText: '完成「潮汐夺岛」解锁', threatBase: 3, theme: 'storm',
      reward: { xp: 1460, supply: 420, intel: 130, parts: 62, reputation: 230 },
      enemySummary: '突击队 · 重装兵 · 主战坦克 ×1 ·「水蛭」快艇 ×5 · 旗舰「风暴先锋」×1 ·「秃鹫」武直 ×3 ·「海东青」攻击机 ×3 · 协调蜂群 ×22（分 5 波）· 督战官「雷锤」×1',
      enemyComp: [
        ['「水蛭」突击快艇', 5, '风暴夜从多个方位压入，主炮曲射；可用舰炮、坦克主炮与直升机火箭击沉'],
        ['旗舰「风暴先锋」', 1, '双倍血量旗舰，击沉后夺回港外锚地；伴随 2 艘护航艇与空中掩护'],
        ['「秃鹫」武直', 3, '绕圈猎杀与跟踪导弹；第 4 阶段空战主力'],
        ['「海东青」攻击机', 3, '高速掠袭与空地导弹；可用热诱弹摆脱锁定'],
        ['协调蜂群', 22, '领航机高空标定 + 诱饵机高速佯动 + 主攻/左右两翼错时俯冲；受击会侧向抖振规避'],
        ['督战官「雷锤」', 1, '重甲督战官，带重装兵与蜂群护卫；击毙后开放撤离']
      ],
      modifier: { name: '风暴夜袭', desc: '夜间风暴：能见度下降、闪电致盲瞬间；敌方增援更凶，蜂群按真实角色分工多轴突击。', enemyViewMul: 0.9, enemySpreadMul: 0.93, allyDmgMul: 1.05 },
      recommended: '主武器：Bastion / SY-12「蜂群」反蜂群，备一把拒马 AT-9 打护航艇；东栈桥固守时贴近掩体，听到领航机电机声优先打领航与诱饵；空战按 C 放热诱弹。',
      opening: 'OVERSEER → 破阵：气象台发出风暴警告，但敌雇佣舰队「赤潮」正趁夜摸进 Port Azure。上级命令：东栈桥固守 30 秒，随后出海击沉旗舰「风暴先锋」，再把港区上空和守军指挥链一起拔掉。',
      opord: {
        situation: '敌雇佣舰队「赤潮」借风暴夜掩护，以旗舰「风暴先锋」为首进入港外锚地；港区守军与装甲、蜂群分队同时反扑，试图重新夺回东栈桥载具泊位。',
        mission: '十人小队在东栈桥坚守 30 秒，登艇/登机击沉旗舰「风暴先锋」与护航艇；夺回东南停机坪制空权，击毙督战官「雷锤」，最后从东栈桥撤离。',
        execution: '第 2 阶段围绕东栈桥泊位固守，坦克与巡逻艇可直接覆盖海面；第 3 阶段集中舰炮/火箭先打旗舰；第 4 阶段登直-9清空敌机，导弹告警按 C 热诱弹；第 5 阶段蜂群多轴来袭，优先击落领航机并用自动火力拦截；第 6 阶段撤离时两侧同时压上两波蜂群，保持移动。',
        intent: '目的：把「赤潮」舰队挡在港外并打断其指挥链；关键任务：旗舰必须击沉、港区上空必须清空、督战官必须击毙。蜂群是消耗品，别用单发狙击枪硬追。',
        support: '10 人小队、无人机操控手侦察、重武器手对空压制；玩家若是无人机操控手可按 Z 释放单兵侦察无人机，队长模式下按 X 下达成套指令。',
        signal: '频道 OPS-1；风暴与空情由 OVERSEER 播报；蜂群来袭时无线电会提示领航/诱饵/两翼角色。'
      },
      storyTitle: '风暴里的舰队',
      epilogue: 'OVERSEER：旗舰火光映在风暴云上，督战官「雷锤」被确认击毙。赤潮舰队残部掉头逃向公海——Port Azure 的灯还亮着。天亮之前，把阵亡名单带回去。',
      insertions: INS_TIDE,
      stages: [
        { type: 'reach', title: '风暴夜集结：抵达东栈桥', detail: '前往东栈桥中段载具泊位（可按 F 登艇/登机/上坦克）', radio: '风暴来了，抓紧时间。先到东栈桥中段集合——巡逻艇、坦克和直升机都泊在那里，下一分钟海面就会忙起来。',
          point: [53, 17], radius: 6.0,
          spawn: [ { type: 'heli', x: 78, z: 22, alerted: true }, { type: 'jet', x: 86, z: 54, alerted: true }, { type: 'boat', x: 86, z: 28, alerted: true }, { type: 'rifleman', x: 45.0, z: 11.0, alerted: true }, { type: 'assault', x: 41.6, z: 21.8, alerted: true }, { type: 'heavy', x: 42.2, z: 26.4, alerted: true } ] },
        { type: 'defend', title: '守住东栈桥泊位 30 秒', detail: '留在泊位 7 米圈内，掩护补给艇靠泊', radio: '补给艇正在靠泊！守军、快艇和蜂群会一起压上来，固守 30 秒。',
          point: [53, 17], radius: 7.0, duration: 30, fragoMid: 'FRAGO：蜂群从港外低空切入！注意领航机在高处盘旋，诱饵机会绕圈佯动——优先打领航机，再处理两翼！',
          waves: [
            { at: 0, radio: '第一波：突击队沿码头压上，海面有快艇！', spawn: [ { type: 'assault', x: 46.0, z: 11.2, yaw: 1.57, alerted: true }, { type: 'rifleman', x: 42.0, z: 22.0, yaw: 4.71, alerted: true }, { type: 'boat', x: 74, z: 25, alerted: true } ] },
            { at: 9, radio: '第二波：重装兵与武装直升机接近，空中出现蜂群！', spawn: [ { type: 'heavy', x: 43.0, z: 27.0, yaw: 4.71, alerted: true }, { type: 'assault', x: 40.2, z: 17.0, yaw: 1.57, alerted: true }, { type: 'heli', x: 78, z: 20, alerted: true }, { type: 'swarm', x: 62, z: 26, count: 5, alerted: true } ] },
            { at: 20, radio: '最后一波：坦克与两翼蜂群同时压上，顶住！', spawn: [ { type: 'tank', x: 33, z: 27, yaw: 1.57, alerted: true }, { type: 'assault', x: 46.2, z: 11.4, yaw: 1.57, alerted: true }, { type: 'boat', x: 80, z: 18, alerted: true }, { type: 'swarm', x: 60, z: 8, count: 6, alerted: true } ] }
          ], spawn: [] },
        { type: 'kill', title: '出海击沉旗舰「风暴先锋」', targetId: 'stormFlag', detail: '登乘快艇/直升机或坦克，集中火力击沉旗舰', radio: '泊位守住了！敌旗舰「风暴先锋」就在港外锚地，带两艘护航艇和空中掩护。出海，把它打到海里去！',
          point: [86, 22], radius: 11, fragoMid: 'FRAGO：「风暴先锋」在转向！先清护航艇再集火旗舰；导弹咬住直升机时按 C 放热诱弹。',
          spawn: [ { type: 'boat', x: 86, z: 18, tag: 'stormFlag', name: '旗舰「风暴先锋」', hpMul: 1.85, alerted: true }, { type: 'boat', x: 77, z: 35, alerted: true }, { type: 'boat', x: 96, z: 18, alerted: true }, { type: 'heli', x: 80, z: 40, name: '「秃鹫」武直 · 风暴猎手', alerted: true }, { type: 'jet', x: 68, z: 48, alerted: true } ] },
        { type: 'airclear', title: '夺回风暴上空：击落增援机群', detail: '登乘港区东南停机坪的直-9「风暴」，击落来袭武直与攻击机', radio: 'FRAGO：旗舰沉没！敌增援机群正扑向港区，东南停机坪的直-9「风暴」已热车——升空，把风暴上空夺回来！',
          point: [40, 34], radius: 6.5, pad: [40, 34],
          spawn: [ { type: 'heli', x: 78, z: 12, name: '「秃鹫」武直 · 风暴一号', alerted: true }, { type: 'heli', x: 72, z: 42, name: '「秃鹫」武直 · 风暴二号', alerted: true }, { type: 'jet', x: 86, z: 54, name: '「海东青」攻击机 · 风暴三号', alerted: true }, { type: 'jet', x: 60, z: 58, name: '「海东青」攻击机 · 风暴四号', alerted: true } ] },
        { type: 'kill', title: '击毙督战官「雷锤」', targetId: 'stormBoss', detail: '敌督战官在南侧指挥站中庭，带重装兵与蜂群护卫', radio: '空中清场！督战官「雷锤」正在南侧指挥站重整守军。下机或驾坦克压过去，打断「赤潮」的指挥链。',
          point: [24, 27], radius: 8.5, fragoMid: 'FRAGO：「雷锤」放出两翼蜂群，别在开阔中庭站桩——绕到掩体后先打领航机！',
          spawn: [ { type: 'warlord', x: 24, z: 30, tag: 'stormBoss', name: '督战官「雷锤」', alerted: true, hpMul: 1.15 }, { type: 'heavy', x: 18, z: 29, alerted: true }, { type: 'assault', x: 31, z: 25, alerted: true }, { type: 'assault', x: 29, z: 33, alerted: true }, { type: 'swarm', x: 31, z: 20, count: 7, alerted: true } ] },
        { type: 'extract', title: '返回东栈桥登艇撤离', detail: '进入东栈桥撤离圈并坚守 1.8 秒', radio: '「雷锤」倒下了！残部正在放蜂群拖延——返回东栈桥，救援艇在等你们，撑住最后 1.8 秒！',
          point: [53, 17], radius: 5.5, hold: 1.8, forbidSpawn: true,
          spawn: [ { type: 'swarm', x: 66, z: 13, count: 4, alerted: true }, { type: 'swarm', x: 66, z: 24, count: 5, alerted: true } ] }
      ]
    },
    {
      id: 'fortress', num: '06', name: '赤潮要塞', en: 'CRIMSON FORTRESS', tag: '丛林登陆 / 要塞攻坚 / 蜂群防空', difficulty: '极高威胁 · 终局攻坚',
      desc: 'OP-06：趁黄昏强攻「赤潮」要塞所在的雨林岛。滩头渗透 → 夺取东岸前哨终端 → 固守 34 秒顶住多轴蜂群 → 夺回雨林上空 → 攻入村落击毙要塞指挥官「赤鲨」→ LZ 撤离。',
      longDesc: '三条插入路线（西岸滩头 / 雨林停机坪 / 林间 LZ）任选。第 3 阶段是 v8 蜂群战术的集中展示：5–10 架规模的蜂群分两到三个轴向先后压入，每群都有领航机、诱饵机与两翼主攻组；优先击落领航机会让诱饵与主攻失去标定节奏。第 4 阶段可登直-9进行空战，第 5 阶段村落要塞有重兵、狙击手与第二波蜂群，黄昏光照让远距离目标更难辨认。',
      threatDelta: 2, rewardMult: 1.7, req: 'complete:tempest', reqText: '完成「铁幕风暴」解锁', threatBase: 4, theme: 'dusk',
      reward: { xp: 1750, supply: 500, intel: 160, parts: 82, reputation: 280 },
      enemySummary: '丛林守军 ×20+ · 多轴协调蜂群 ×32（4 波）· 察打无人机 ×1 ·「秃鹫」武直 ×2 ·「海东青」攻击机 ×2 · 指挥官「赤鲨」×1',
      enemyComp: [
        ['丛林守军 / 重装兵', 12, '依托沙袋、前哨和木屋掩护；黄昏下视野略降但更会包抄'],
        ['多轴协调蜂群', 32, '第 3 阶段三波 + 第 5 阶段反扑：领航标定、诱饵佯动、主攻与两翼错时俯冲；单群最多 10 架'],
        ['「鹞鹰」察打无人机', 1, '高空侦察共享目标并发射导弹，优先用精确射手或防空火力处理'],
        ['「秃鹫」武直 ×2 /「海东青」攻击机 ×2', 4, '第 4 阶段空战主力；直-9 可登机迎战，按 C 热诱弹'],
        ['指挥官「赤鲨」', 1, '425 HP 重甲指挥官，村落核心；半血后呼叫第二波蜂群']
      ],
      modifier: { name: '黄昏要塞', desc: '日落逆光与密集丛林掩体；敌方蜂群协同度更高、波次更密。', enemyViewMul: 0.94, enemySpreadMul: 0.9, allyDmgMul: 1.08 },
      recommended: '主武器：Bastion / VK-7 + SY-12 蜂群反制；第 3 阶段固守前哨时别站屋顶，优先清领航机；第 4 阶段尽快登上停机坪直-9；第 5 阶段让重武器手与无人机手先压制村落屋顶狙击手。',
      opening: 'OVERSEER → 破阵：确认了，「赤潮」残部的老巢就是这座雨林岛。黄昏前拿下滩头，夺回前哨、天空和村落要塞，指挥官「赤鲨」不能活着离开。这是最后一块硬骨头。',
      opord: {
        situation: '「赤潮」雇佣兵残部退守雨林岛，把东岸前哨、停机坪与南侧村落改造成三层要塞；他们在林间部署了多轴蜂群发射巢，黄昏后可能趁夜突围。',
        mission: '十人小队选择滩头/停机坪/LZ 插入，建立滩头阵地，夺取东岸前哨终端；固守 34 秒顶住三波蜂群反扑；清理雨林上空；攻入村落击毙「赤鲨」；LZ 撤离。',
        execution: '第 1-2 阶段沿西岸或南线渗透，避免在开阔滩头久留；第 3 阶段在前哨半径 7 米内固守，听到无线电提示“领航机”即抬头搜索高空盘旋目标；第 4 阶段登直-9迎战 2 武直 2 攻击机；第 5 阶段村落近战前先放无人机侦察、让重武器手压制屋顶，击毙「赤鲨」后立即转移防蜂群报复。',
        intent: '目的：彻底摧毁「赤潮」在雨林岛的最后指挥节点；关键任务：前哨终端数据、天空控制权、斩首「赤鲨」。玩家可以是 10 人中的任何一个岗位——队友时会收到 AI 队长实时下令，必须执行。',
        support: '前哨附近有补给箱与情报物可拾取（按住 F）；无人机操控手周期放 UAV，玩家选无人机岗位时可按 Z 放单兵侦察机；按 X 打开指挥/受令面板。',
        signal: '频道 OPS-1；蜂群来袭会播报轴向与角色；玩家受令时 HUD 左上角显示队长命令与倒计时。'
      },
      storyTitle: '赤潮要塞',
      epilogue: 'OVERSEER：前哨失守、天空清空、指挥官「赤鲨」被击毙——「赤潮」在雨林岛的最后据点完了。直-9 从 LZ 拉起，天边还剩最后一线晚霞。破阵，你们把这座岛从敌人手里拿了回来。',
      insertions: INS_FORTRESS,
      stages: [
        { type: 'reach', title: '滩头渗透：建立登陆场', detail: '从插入点向岛内推进，占领西岸滩头集结点', radio: '别指望从大门走进去。先在西岸滩头站稳脚跟，再沿小径摸向东岸前哨——滩头、前哨和村落都有掩体和补给箱。',
          point: [104.5, 72.0], radius: 6.0,
          spawn: [ { type: 'insurgent', x: 108.0, z: 71.5, alerted: false }, { type: 'insurgent', x: 109.5, z: 74.0, alerted: false }, { type: 'rifleman', x: 112.0, z: 69.5, alerted: false } ] },
        { type: 'hack', title: '夺取东岸前哨终端', detail: '进入东岸前哨，按住 F 入侵终端 3.2 秒', radio: '前哨就在小径尽头，终端里有蜂群发射巢的坐标。按住 F 入侵 3.2 秒；小心诡雷和屋顶狙击手。',
          point: [114.6, 64.5], radius: 3.4, hold: 3.2,
          spawn: [ { type: 'insurgent', x: 112.8, z: 66.6, alerted: false, tag: 'fortGuard' }, { type: 'rifleman', x: 117.6, z: 66.0, alerted: false, tag: 'fortGuard' }, { type: 'sniper', x: 119.2, z: 62.8, alerted: false, tag: 'fortGuard' } ] },
        { type: 'defend', title: '固守前哨：顶住蜂群三波反扑', detail: '留在前哨 7 米圈内坚守 34 秒；注意来自东北和南侧的多轴蜂群', radio: '终端数据到手了，但敌方已经发现我们！固守前哨 34 秒，顶住三波蜂群——听清楚：领航机在高空盘旋，诱饵机绕圈佯动，主攻和两翼会错时俯冲。优先打领航机！',
          point: [114.6, 64.5], radius: 7.0, duration: 34, fragoMid: 'FRAGO：第二波从东北低空切入！领航机正在标定前哨，抬头找那个不俯冲、只在 14 米外绕圈的目标！',
          waves: [
            { at: 0, radio: '第一波：两翼蜂群同时接近，前哨东北与南侧各一群！', spawn: [ { type: 'swarm', x: 140, z: 70, count: 5, alerted: true }, { type: 'swarm', x: 128, z: 96, count: 5, alerted: true }, { type: 'insurgent', x: 117.0, z: 67.0, yaw: 3.6, alerted: true } ] },
            { at: 12, radio: '第二波：蜂群 6 架 + 武装直升机，先打领航和诱饵！', spawn: [ { type: 'swarm', x: 134, z: 60, count: 6, alerted: true }, { type: 'assault', x: 111.0, z: 68.0, yaw: 0.8, alerted: true }, { type: 'heavy', x: 121.0, z: 64.0, yaw: 3.6, alerted: true }, { type: 'heli', x: 140, z: 62, alerted: true } ] },
            { at: 24, radio: '最后一波：两个轴向 11 架 + 察打无人机！别挤在一起，分开射界！', spawn: [ { type: 'swarm', x: 138, z: 84, count: 6, alerted: true }, { type: 'swarm', x: 124, z: 98, count: 5, alerted: true }, { type: 'ucav', x: 136, z: 80, alerted: true }, { type: 'assault', x: 112.0, z: 62.0, yaw: 1.2, alerted: true } ] }
          ], spawn: [] },
        { type: 'airclear', title: '雨林上空清场：夺回制空权', detail: '登乘停机坪的直-9「赤潮克星」，击落 2 架武直与 2 架攻击机', radio: 'FRAGO：前哨守住了！敌机群正从东面压来，停机坪上的直-9已热车——升空迎战，按 C 放热诱弹！',
          point: [128, 76], radius: 6.5, pad: [128, 76],
          spawn: [ { type: 'heli', x: 144, z: 64, name: '「秃鹫」武直 · 要塞一号', alerted: true }, { type: 'heli', x: 140, z: 94, name: '「秃鹫」武直 · 要塞二号', alerted: true }, { type: 'jet', x: 148, z: 78, name: '「海东青」攻击机 · 要塞三号', alerted: true }, { type: 'jet', x: 118, z: 102, name: '「海东青」攻击机 · 要塞四号', alerted: true } ] },
        { type: 'kill', title: '攻入村落：击毙指挥官「赤鲨」', targetId: 'fortBoss', detail: '村落要塞核心在南侧，周围有重装兵、狙击手与第二波蜂群', radio: '空情清空！「赤鲨」就在南边村落要塞里。下机徒步进入，先清屋顶狙击手和沙袋后的重装兵，再集火「赤鲨」。',
          point: [119.2, 88.2], radius: 9.0, fragoMid: 'FRAGO：「赤鲨」半血了，他呼叫了两翼蜂群反扑！退到木屋和沙袋后，先打高空领航机——它不死，蜂群会一直有节奏地贴上来！',
          spawn: [ { type: 'warlord', x: 118.8, z: 88.4, tag: 'fortBoss', name: '指挥官「赤鲨」', alerted: true, hpMul: 1.25 }, { type: 'heavy', x: 122.4, z: 86.8, alerted: true }, { type: 'insurgent', x: 117.2, z: 92.4, alerted: true }, { type: 'insurgent', x: 123.6, z: 90.6, alerted: true }, { type: 'sniper', x: 112.8, z: 88.2, alerted: true }, { type: 'sniper', x: 125.0, z: 92.2, alerted: true }, { type: 'swarm', x: 132, z: 90, count: 6, alerted: true } ] },
        { type: 'extract', title: '林间 LZ 登机撤离', detail: '进入 LZ 撤离圈并坚守 2 秒', radio: '「赤鲨」被击毙了！「赤潮」的指挥链断了，残部正在溃散。进 LZ 圈，守 2 秒，我们回家。',
          point: [121.5, 89.5], radius: 5.2, hold: 2.0, forbidSpawn: true }
      ]
    },
    {
      id: 'skies', num: '07', name: '苍穹断链', en: 'BROKEN SKY', tag: '终局 / 隐身空战 / 联合夺点', difficulty: '极限威胁 · 终局总攻',
      desc: 'OP-07：赤潮残部把最后指挥节点缩进港区。登歼-20「威龙」击落 F-35 隐身编队，摧毁北港雷达站，攻占指挥站击毙司令「铁幕」，返回苍鹭基地撤离。',
      longDesc: 'v0.9 终局：以港区开放战场为核心，空中与地面目标联动。AEGIS 空军基地的歼-20已热车，可先升空清理隐身敌机，再降落支援地面；也可以从北闸门或东栈桥徒步推进。敌雷达基地、港区指挥站均为可争夺的固定据点。',
      threatDelta: 2, rewardMult: 1.95, req: 'complete:fortress', reqText: '完成「赤潮要塞」解锁', threatBase: 5, theme: 'dusk',
      reward: { xp: 2300, supply: 680, intel: 220, parts: 110, reputation: 380 },
      enemySummary: 'F-35A 隐身敌机 ×4 · 防空指挥车 ×1 · 港区守军 ×12+ · 蜂群 ×6 · 司令「铁幕」×1',
      enemyComp: [
        ['F-35A「魅影」隐身编队', 4, '高速盘旋并发射空空导弹；会释放干扰弹诱骗 PL-15，拉近用 PL-10 或机炮'],
        ['防空指挥车「天幕」', 1, '北港雷达站核心，可被空空导弹、机炮或反装甲武器摧毁'],
        ['港区守军 / 重装兵 / 狙击手', 12, '分布雷达站与指挥站，进入据点前先用空中火力削弱'],
        ['蜂群反扑', 6, '指挥站守军释放的巡飞蜂群，优先打领航机'],
        ['司令「铁幕」', 1, '高血量重甲指挥官，半血后呼叫护卫增援']
      ],
      modifier: { name: '风暴终局', desc: '风暴夜战与全港区联动；敌方空情更密、据点守军更硬。', enemyViewMul: 1.02, enemySpreadMul: 0.9, enemyDmgMul: 1.08, allyDmgMul: 1.05 },
      recommended: '优先在 AEGIS 空军基地登歼-20：右键 PL-15 中距锁定、Q PL-10 近距补射、C 干扰弹、左键 30mm 机炮；落地后利用我方基地补给再推进。',
      opening: 'OVERSEER → 破阵：赤潮残部把最后指挥节点缩回港区，雷达站还在给外海残舰指路。AEGIS 空军基地的歼-20「威龙」已经完成热车——升空，把天空先拿回来，再拆掉他们的地面指挥链。',
      opord: {
        situation: '赤潮残部退守 Port Azure 港区，以北港雷达站与指挥站构成最后防线；外海有隐身战机编队提供空中掩护。',
        mission: '登上歼-20击落 4 架 F-35A 隐身战机；摧毁北港雷达站防空指挥车并占领 E2 据点；攻入港区指挥站击毙司令「铁幕」；返回苍鹭基地停机坪撤离。',
        execution: '阶段 1 前往北侧 AEGIS 空军基地按 F 登机；阶段 2 用 PL-15 超视距先手，敌机放干扰弹后切 PL-10 或机炮追尾；阶段 3-4 可对地发射导弹/机炮或返航降落步战；阶段 5 先清重装兵与蜂群领航机。',
        intent: '目的：切断赤潮残部最后的通信与空中掩护，完成港区战役收口；关键：制空权、北港雷达站、斩首「铁幕」。',
        support: '苍鹭停机坪、海燕东栈桥、雨林滩头、AEGIS 空军基地为我方固定基地，进入范围自动补给修复；敌据点清空后驻守可占领并转为补给点。',
        signal: '频道 OPS-1；空中导弹告警会提示按 C 放干扰弹；按 X 在 10 人小队中下令或受令。'
      },
      storyTitle: '苍穹断链',
      epilogue: 'OVERSEER：雷达站熄灭，指挥站升起我们的旗。歼-20 落在 AEGIS 跑道上，风暴云裂开一道口子——Port Azure 的天空，第一次安静下来。',
      insertions: [
        { id: 'sky_airbase', name: 'AEGIS 空军基地', sub: 'J-20 AIRBASE', desc: '出生在空军基地旁，步行数米即可登歼-20升空；高评分自动推荐。', x: -21.5, z: -30.0, yaw: 0.65, route: '空战' },
        { id: 'sky_gate', name: '北闸门', sub: 'NORTH GATE', desc: '从北闸门进入港区，可先占领补给点再前往空军基地或雷达站。', x: 0, z: -37, yaw: Math.PI, route: '中线' },
        { id: 'sky_pier', name: '东栈桥', sub: 'EAST PIER', desc: '从东栈桥泊位进入，贴近海燕前进站与东侧敌据点。', x: 44.2, z: 17.2, yaw: -Math.PI / 2, route: '东线' }
      ],
      stages: [
        { type: 'reach', title: '登上歼-20「威龙」升空', detail: '前往港区北侧 AEGIS 空军基地，靠近歼-20 按 F 登机', point: [-21.5, -30.0], radius: 6.5,
          radio: '歼-20就在北侧 AEGIS 空军基地，靠近按 F 登机。升空后右键 PL-15，Q PL-10，C 干扰弹，左键 30mm 机炮。', spawn: [] },
        { type: 'airclear', fighter: true, title: '苍穹对决：击落隐身敌机编队', detail: '驾驶歼-20击落来袭的 F-35A 隐身编队', radio: 'FRAGO：四架 F-35A 从东北与外海切入！右键 PL-15 中距锁定，敌机放干扰弹后切 Q 近距 PL-10 或机炮追尾。',
          point: [48, -24], radius: 12, pad: [-22, -31], padYaw: 0.65, heliName: '歼-20「威龙」',
          spawn: [ { type: 'stealthJet', x: 62, z: -22, name: 'F-35A「魅影」长机', alerted: true, yaw: 1.4 }, { type: 'stealthJet', x: 76, z: -6, name: 'F-35A「魅影」二号', alerted: true, yaw: 1.8 }, { type: 'stealthJet', x: 80, z: 18, name: 'F-35A「魅影」三号', alerted: true, yaw: 2.2 }, { type: 'stealthJet', x: 64, z: 30, name: 'F-35A「魅影」四号', alerted: true, yaw: 2.6 } ] },
        { type: 'kill', title: '摧毁北港雷达站：击毁防空指挥车', targetId: 'skyRadar', detail: '摧毁北港雷达站的防空指挥车「天幕」', radio: 'FRAGO：空情清空！北港雷达站还在指引外海残舰，指挥车「天幕」停在雷达阵地中央——用导弹或机炮拔掉它。',
          point: [34, -33.0], radius: 7.5,
          spawn: [ { type: 'tank', x: 34, z: -33, tag: 'skyRadar', name: '防空指挥车「天幕」', alerted: true, hpMul: 1.15, yaw: 0.7 }, { type: 'heavy', x: 30, z: -31, alerted: true }, { type: 'insurgent', x: 37, z: -30, alerted: true }, { type: 'assault', x: 31, z: -35.5, alerted: true } ] },
        { type: 'capture', title: '占领北港雷达基地（E2）', zone: 'E2', detail: '肃清雷达基地并站稳 5 秒，将敌据点转为前线补给点', radio: 'FRAGO：指挥车起火！雷达站还有残余守军，清空并站在阵地中央 5 秒，把 E2 改成我们的前线补给点。',
          point: [34, -33.0], radius: 5.0, hold: 5.0,
          spawn: [ { type: 'insurgent', x: 35, z: -32, alerted: true }, { type: 'heavy', x: 32, z: -34, alerted: true }, { type: 'sniper', x: 38, z: -34, alerted: true } ] },
        { type: 'kill', title: '攻入港区指挥站：击毙「铁幕」', targetId: 'skyWarlord', detail: '指挥站中庭，先清重装兵与蜂群领航机', radio: 'FRAGO：北港拿下了！「铁幕」缩进南侧指挥站中庭，重装兵和蜂群正在布防。下机或驾坦克压进去，斩断赤潮最后的指挥链。',
          point: [24, 28], radius: 8.5, fragoMid: 'FRAGO：「铁幕」重甲半血，蜂群领航机在指挥站上空盘旋——先打领航机，再集火「铁幕」！',
          spawn: [ { type: 'warlord', x: 24, z: 29, tag: 'skyWarlord', name: '赤潮残部司令「铁幕」', alerted: true, hpMul: 1.45 }, { type: 'heavy', x: 19, z: 29, alerted: true }, { type: 'heavy', x: 30, z: 26, alerted: true }, { type: 'assault', x: 31, z: 33, alerted: true }, { type: 'swarm', x: 31, z: 19, count: 6, alerted: true } ] },
        { type: 'extract', title: '返回苍鹭基地停机坪撤离', detail: '进入苍鹭基地撤离圈并坚守 2 秒', radio: '「铁幕」倒下了！赤潮残部正在瓦解。返回西南苍鹭基地停机坪，守 2 秒，我们收队。',
          point: [-27.5, 31.5], radius: 5.5, hold: 2.0, forbidSpawn: true }
      ]
    }
  ];
  // v0.9: open-world patrol theater — auto-deployed, no map selection, persistent capture points.
  const PATROL_MISSION = {
    id: 'patrol', num: '00', name: '战区巡航', en: 'OPEN THEATER', tag: '开放世界 / 自由巡逻 / 据点争夺', difficulty: '动态威胁 · 自由探索', openWorld: true,
    desc: '开放战区巡航：在 Port Azure 港区自由行动，进入我方基地补给修复，清空并占领敌方据点，驾驶坦克、直-9、快艇和歼-20。',
    longDesc: '战区会根据你的位置持续派出巡逻队；已占领的敌方据点会保存到战役进度并转为前线补给点。没有固定路线，按 Esc 暂停后可从行动中心继续战役。',
    threatDelta: 0, rewardMult: 1.0, req: null, reqText: '随时可进入', threatBase: 2, theme: 'dusk',
    reward: { xp: 0, supply: 0, intel: 0, parts: 0, reputation: 0 },
    enemySummary: '动态巡逻队 · 防空与装甲混编 · 据点守军', enemyComp: [
      ['动态巡逻队', 6, '步枪兵、突击兵、重装兵与狙击手沿港区随机出现'],
      ['机动支援', 3, '主战坦克、察打无人机与突击快艇持续巡逻'],
      ['敌方固定据点', 3, '港区指挥站、北港雷达站、雨林村落要塞，可清空后占领']
    ],
    modifier: { name: '开放战区', desc: '没有固定目标顺序；所有载具可用，动态巡逻队会持续进入战区。', enemyViewMul: 1.0, enemySpreadMul: 1.0, allyDmgMul: 1.0 },
    recommended: '先到最近的苍鹭基地 / AEGIS 空军基地补给，再逐个清空据点；歼-20 停在 AEGIS 空军基地北侧。',
    opening: 'OVERSEER：战区巡航已开放。你可以自由探索港区与离岛，占领敌据点、试用全部载具；如果准备好推进主线，返回行动中心继续自动指派的任务。',
    opord: { situation: 'Port Azure 战区处于动态对峙。', mission: '自由巡逻、占领据点、熟悉载具与武器。', execution: '无固定顺序；按 Esc 返回行动中心可继续战役。', intent: '为即将到来的终局行动积累战区控制权。', support: '四个我方固定基地提供补给与维修。', signal: '频道 OPS-1 自由调用。' },
    storyTitle: '战区巡航', epilogue: '',
    insertions: [
      { id: 'patrol_airbase', name: 'AEGIS 空军基地', sub: 'AIRBASE', desc: '出生在空军基地与歼-20停机位旁。', x: -21.5, z: -30.0, yaw: 0.65, route: '空军' },
      { id: 'patrol_gate', name: '北闸门', sub: 'NORTH GATE', desc: '从北闸门进入中央堆场。', x: 0, z: -37, yaw: Math.PI, route: '中线' },
      { id: 'patrol_pier', name: '东栈桥', sub: 'EAST PIER', desc: '从东栈桥泊位进入，靠近海燕前进站。', x: 44.2, z: 17.2, yaw: -Math.PI / 2, route: '东线' }
    ],
    stages: [
      { type: 'stay', title: '自由战区巡航', detail: '自由探索 · 友军基地补给 · 清空敌据点并驻守占领', duration: 999999, point: [-21.5, -30.0], radius: 10,
        radio: '战区巡航开始。北侧空军基地停着歼-20，西南苍鹭基地、东栈桥海燕基地和雨林滩头基地可以补给修复。',
        spawn: [ { type: 'rifleman', x: 12, z: -10, alerted: false }, { type: 'assault', x: 26, z: -7, alerted: false }, { type: 'heavy', x: 34, z: -28, alerted: false }, { type: 'rifleman', x: 24, z: 24, alerted: false }, { type: 'insurgent', x: -10, z: 20, alerted: false }, { type: 'sniper', x: 15, z: 12, alerted: false }, { type: 'tank', x: 14, z: 6, alerted: false, yaw: 1.2 }, { type: 'ucav', x: 66, z: 4, alerted: false }, { type: 'boat', x: 84, z: 22, alerted: false } ] }
    ]
  };
  // v8: 10-man special-forces roster. Any slot can be chosen by the player.
  // Slot 0 = commander (issues orders with X); slots 1-9 = team members who receive orders from the AI commander.
  const SQUAD_POSITIONS = [
    { slot: 0, id: 'leader', roleId: 'leader', callsign: '顾锋', name: '队长 · 顾锋', short: '队长', label: '队长 / 总指挥', desc: '指挥全队：X 下达 8 种指令、3 项条令与协同战术 · Z「稳住射击」减后坐力', passive: '全队火力 +8%，指挥点上限 +1', groupLeader: true },
    { slot: 1, id: 'deputy', roleId: 'leader', callsign: '楚澜', name: '副队长 · 楚澜', short: '副队长', label: '副队长 / A组组长', groupLeader: true, desc: '接受队长命令；Z 口令稳住射击；队长倒下时接替指挥', passive: '与队长同享稳定口令' },
    { slot: 2, id: 'heavy', roleId: 'heavy', callsign: '磐石', name: '重武器手 · 磐石', short: '重武器', label: '重武器手', desc: '接受队长命令；Z 架枪压制 6 秒，后坐力 -48%，额外 20 护甲', passive: '轻机枪后坐力 -16%，护甲 +20' },
    { slot: 3, id: 'at', roleId: 'at', callsign: '拒马', name: '反装甲手 · 拒马', short: '反装甲', label: '反装甲手', desc: '接受队长命令；优先处理坦克/舰艇；Z 补充 1 发破甲火箭', passive: '额外 1 枚手雷' },
    { slot: 4, id: 'drone', roleId: 'drone', callsign: '蜂眼', name: '无人机操控手 · 蜂眼', short: '无人机', label: '无人机操控手', desc: '接受队长命令；Z 放飞单兵侦察无人机标记敌情', passive: '单兵侦察机 CD 22 秒' },
    { slot: 5, id: 'medic', roleId: 'medic', callsign: '白鸽', name: '卫生员 · 白鸽', short: '卫生员', label: '卫生员', desc: '接受队长命令；Z 展开战地急救，治疗附近队员；靠近倒地队友按 F 扶起', passive: '额外 1 支急救针' },
    { slot: 6, id: 'marksman', roleId: 'marksman', callsign: '鹰眼', name: '精确射手 · 鹰眼', short: '精确射手', label: '精确射手', desc: '接受队长命令；Z 屏息 4 秒稳住后坐力与散布', passive: '远距离击杀更稳定' },
    { slot: 7, id: 'breacher', roleId: 'breacher', callsign: '破门', name: '爆破手 · 破门', short: '爆破手', label: '爆破手', desc: '接受队长命令；Z 追加 1 枚破片手雷清掩体', passive: '额外 1 枚手雷' },
    { slot: 8, id: 'rifleman1', roleId: 'rifleman', callsign: '游隼', name: '步枪手 · 游隼', short: '步枪手', label: '步枪手', desc: '接受队长命令；Z 短点射姿态 3 秒稳住后坐力', passive: '均衡的机动与火力' },
    { slot: 9, id: 'rifleman2', roleId: 'rifleman', callsign: '夜枭', name: '步枪手 · 夜枭', short: '步枪手', label: '步枪手 / B组组长', desc: '接受队长命令；Z 短点射姿态 3 秒稳住后坐力', passive: '均衡的机动与火力', groupLeader: true },
    // v0.16 增援编制（14 人加强分队 / 18 人战斗群）：C、D 两个预备火力组，槽位 10–17 仅在扩编时登场
    { slot: 10, id: 'c_leader', roleId: 'leader', callsign: '青锋', name: 'C组组长 · 青锋', short: 'C组长', label: 'C组组长 · 增援分队', desc: '14/18 人编制登场；接受总指挥命令，可被单独下达班组指令；Z 稳住射击', passive: 'C 组火力 +6%，增援班组士气 +', groupLeader: true, reserve: true, team: 2 },
    { slot: 11, id: 'c_heavy', roleId: 'heavy', callsign: '铸铁', name: '重武器手 · 铸铁', short: '重武器', label: 'C组重武器手 · 增援', desc: 'C 组持续压制 · 接受总指挥与 C 组组长的双重指挥', passive: '轻机枪对群体压制 +10%', reserve: true, team: 2 },
    { slot: 12, id: 'c_medic', roleId: 'medic', callsign: '青囊', name: '卫生员 · 青囊', short: '卫生员', label: 'C组卫生员 · 增援', desc: 'C 组战地急救 · 靠近倒地队友按 F 扶起', passive: '治疗冷却更短', reserve: true, team: 2 },
    { slot: 13, id: 'c_rifle', roleId: 'rifleman', callsign: '灰鹭', name: '步枪手 · 灰鹭', short: '步枪手', label: 'C组步枪手 · 增援', desc: 'C 组步枪手 · 服从班组与全队命令', passive: '均衡的机动与火力', reserve: true, team: 2 },
    { slot: 14, id: 'd_leader', roleId: 'leader', callsign: '黑曜', name: 'D组组长 · 黑曜', short: 'D组长', label: 'D组组长 · 战斗群', desc: '18 人战斗群登场；可独立指挥 D 组包抄或固守；Z 稳住射击', passive: 'D 组火力 +6%，指挥点上限 +2（队长）', groupLeader: true, reserve: true, team: 3 },
    { slot: 15, id: 'd_at', roleId: 'at', callsign: '雷矛', name: '反装甲手 · 雷矛', short: '反装甲', label: 'D组反装甲手 · 战斗群', desc: 'D 组反装甲 · 优先摧毁坦克、舰艇与武直', passive: '破甲火箭冷却 -8%', reserve: true, team: 3 },
    { slot: 16, id: 'd_breacher', roleId: 'breacher', callsign: '震雷', name: '爆破手 · 震雷', short: '爆破手', label: 'D组爆破手 · 战斗群', desc: 'D 组近距突击 · 清掩体', passive: '破片手雷 +1', reserve: true, team: 3 },
    { slot: 17, id: 'd_rifle', roleId: 'rifleman', callsign: '苍狼', name: '步枪手 · 苍狼', short: '步枪手', label: 'D组步枪手 · 战斗群', desc: 'D 组步枪手 · 服从班组与全队命令', passive: '均衡的机动与火力', reserve: true, team: 3 }
  ];
  // v0.16 可扩充编制：10 标准 / 14 加强分队 / 18 战斗群
  const SQUAD_SIZES = [10, 14, 18];
  const TEAM_NAMES = ['A组', 'B组', 'C组', 'D组'];
  const TEAM_DEFS = [
    { id: 0, name: 'A组', role: '主攻火力组', size: [0, 4] },
    { id: 1, name: 'B组', role: '支援掩护组', size: [5, 9] },
    { id: 2, name: 'C组', role: '增援突击组', size: [10, 13] },
    { id: 3, name: 'D组', role: '战斗群机动组', size: [14, 17] }
  ];
  function squadPositions(size) { const n = SQUAD_SIZES.includes(size | 0) ? (size | 0) : 10; return SQUAD_POSITIONS.slice(0, n); }
  function teamOfSlot(slot) { return slot <= 4 ? 0 : slot <= 9 ? 1 : slot <= 13 ? 2 : 3; }
  function activeTeams(size) { const n = SQUAD_SIZES.includes(size | 0) ? (size | 0) : 10; return n >= 18 ? 4 : n >= 14 ? 3 : 2; }
  const MISSIONS_BY_ID = Object.fromEntries(MISSIONS.map(m => [m.id, m]));
  MISSIONS_BY_ID[PATROL_MISSION.id] = PATROL_MISSION;
  const PRESET_IDS = ['assault', 'recon', 'suppression', 'antiarmor'];
  const START_UNLOCKED_ATTS = ['rds', 'holo', 'compensator', 'angled', 'vertical', 'extended', 'quickdraw', 'light'];
  const DEFAULT_LOADOUTS = {
    assault: { primary: 'ar', primary2: 'shotgun', atts: { optic: 'rds', muzzle: 'compensator', grip: 'angled', mag: 'extended', stock: 'light' }, sidearmAtts: {}, supports: ['smoke'] },
    recon: { primary: 'dmr', primary2: 'ar', atts: { optic: 'rds', muzzle: 'compensator', grip: 'angled', mag: 'quickdraw', stock: 'light' }, sidearmAtts: {}, supports: ['drone'] },
    support: { primary: 'lmg', primary2: 'gl', atts: { optic: 'holo', muzzle: 'compensator', grip: 'vertical', mag: 'extended', stock: 'light' }, sidearmAtts: {}, supports: ['ammo'] },
    expert: { primary: 'smg', primary2: 'bullpup', atts: { optic: 'holo', muzzle: 'compensator', grip: 'angled', mag: 'quickdraw', stock: 'light' }, sidearmAtts: {}, supports: ['smoke'] }
  };

  function defaultAirwing() {
    return {
      xp: 0, parts: 35, kills: 0, sorties: 0, wins: 0, bestWave: 0, score: 0,
      selected: 'j20', researched: {}, hull: { j20: 100, j35: 100, f47: 100, f35: 100 },
      wingmen: 0, ewUses: 0, f47PreviewSeen: false,
      campaign: { sortie: 0, day: 1, cycle: 1, control: 50, enemyMorale: 60, streak: 0, bestStreak: 0, threat: 1, wingXp: 0, wingLevel: 1, log: [] }
    };
  }
  function defaultSave() {
    const s = {
      version: 2, settings: { ...DEFAULT_SETTINGS },
      airwing: defaultAirwing(),
      progress: {
        level: 1, xp: 0, resources: { supply: 260, intel: 45, parts: 18 }, reputation: 0, completed: {}, best: {},
        unlockedAtts: [...START_UNLOCKED_ATTS], unlockedOps: ['assault', 'support'], threat: 0, extraBudget: 0,
        operatorLevels: { assault: 1, recon: 1, support: 1, expert: 1 }, operatorXp: { assault: 0, recon: 0, support: 0, expert: 0 },
        weaponLevels: {}, weaponXp: {}, lastMission: 'silent', deployCount: 0, totalMissions: 0, fails: 0, picks: {}, squadSize: 10, _v5mig: true,
        lastRating: null, lastCompleted: null, lastInsertionIndex: 0, lastScore: 0, capturedBases: {}, missionFails: {}
      },
      loadouts: JSON.parse(JSON.stringify(DEFAULT_LOADOUTS)), selectedOperator: 'assault'
    };
    return s;
  }
  function mergeSave(base, raw) {
    if (!raw || typeof raw !== 'object') return base;
    if (raw.settings) Object.assign(base.settings, raw.settings);
    if (raw.progress) {
      const p = base.progress; for (const k of Object.keys(raw.progress)) {
        const v = raw.progress[k];
        if (['resources', 'completed', 'best', 'operatorLevels', 'operatorXp', 'weaponLevels', 'weaponXp', 'picks', 'capturedBases', 'missionFails'].includes(k) && v && typeof v === 'object') p[k] = { ...p[k], ...v };
        else if (v !== undefined) p[k] = v;
      }
      // ensure arrays
      for (const k of ['unlockedAtts', 'unlockedOps']) if (!Array.isArray(p[k])) p[k] = base.progress[k];
      if (!p.unlockedAtts.includes('rds')) p.unlockedAtts.push('rds');
      if (!p.unlockedOps.includes('assault')) p.unlockedOps.push('assault');
      // v5: 10-man Special Forces squad by default; old saves are lifted once to 10, after that 10/5/3 is the player's choice
      // NOTE: check the RAW save flag — base.progress already has _v5mig=true, so checking p._v5mig would never migrate.
      if (!raw.progress._v5mig) { p.squadSize = 10; p._v5mig = true; }
      if (!SQUAD_SIZES.includes(p.squadSize)) p.squadSize = 10;
      if ((p.playerSlot | 0) >= p.squadSize || (p.playerSlot | 0) < 0) p.playerSlot = 0;
    }
    if (raw.airwing && typeof raw.airwing === 'object') {
      const aw = base.airwing; const src = raw.airwing;
      for (const k of ['xp', 'parts', 'kills', 'sorties', 'wins', 'bestWave', 'score', 'wingmen', 'ewUses']) if (typeof src[k] === 'number' && isFinite(src[k])) aw[k] = Math.max(0, Math.round(src[k]));
      if (src.selected) aw.selected = String(src.selected);
      if (src.researched && typeof src.researched === 'object') aw.researched = { ...aw.researched, ...src.researched };
      if (src.hull && typeof src.hull === 'object') { for (const k of Object.keys(aw.hull)) if (typeof src.hull[k] === 'number' && isFinite(src.hull[k])) aw.hull[k] = clamp(Math.round(src.hull[k]), 0, 100); }
      aw.f47PreviewSeen = !!src.f47PreviewSeen;
      if (src.campaign && typeof src.campaign === 'object') {
        const c = src.campaign, baseC = aw.campaign || {};
        for (const k of ['sortie', 'day', 'cycle', 'control', 'enemyMorale', 'streak', 'bestStreak', 'threat', 'wingXp', 'wingLevel']) if (typeof c[k] === 'number' && isFinite(c[k])) baseC[k] = c[k];
        if (Array.isArray(c.log)) baseC.log = c.log.slice(-6);
        aw.campaign = baseC;
      }
    }
    if (raw.loadouts) for (const op of OPERATORS.map(o => o.id)) if (raw.loadouts[op]) base.loadouts[op] = { ...base.loadouts[op], ...raw.loadouts[op], atts: { ...(raw.loadouts[op].atts || {}) }, supports: Array.isArray(raw.loadouts[op].supports) ? raw.loadouts[op].supports : ['smoke'] };
    for (const op of OPERATORS.map(o => o.id)) { const lo = base.loadouts[op]; if (!BP.PRIMARY_IDS.includes(lo.primary2)) lo.primary2 = lo.primary === 'ar' ? 'smg' : 'ar'; }
    if (raw.selectedOperator && OPERATORS.some(o => o.id === raw.selectedOperator)) base.selectedOperator = raw.selectedOperator;
    base.settings = { ...DEFAULT_SETTINGS, ...base.settings };
    return base;
  }
  function initSave() {
    const base = defaultSave(); const raw = BP.loadSave();
    G.save = mergeSave(base, raw); G.settings = G.save.settings;
    // sanitize selected loadout based on locked attachments/operators
    for (const op of OPERATORS.map(o => o.id)) sanitizeLoadout(op);
    if (!isOperatorUnlocked(base.selectedOperator)) base.selectedOperator = 'assault';
    if (!MISSIONS_BY_ID[base.progress.lastMission]) base.progress.lastMission = 'silent';
    saveNow();
    return G.save;
  }
  function saveNow() { return BP.writeSave(G.save); }
  function xpNeedLevel(lv) { return 700 + (lv - 1) * 260; }
  function opXpNeed(lv) { return 360 + (lv - 1) * 150; }
  function wpXpNeed(lv) { return 300 + (lv - 1) * 140; }
  function budgetTotal() { return 8 + Math.min(2, G.save.progress.extraBudget || 0); }
  function computeLoadoutCost(loadout) { return BP.attachmentCost(loadout.atts || {}) + (loadout.supports || []).length * 2; }
  function sanitizeLoadout(opId) {
    const lo = G.save.loadouts[opId]; if (!lo) return;
    if (!BP.WEAPONS[lo.primary] || lo.primary === 'pistol') lo.primary = 'ar';
    const unlocked = G.save.progress.unlockedAtts || [];
    const a = lo.atts || {}; for (const slot of Object.keys(a)) { if (!a[slot]) { delete a[slot]; continue; } const att = BP.getAttachment(a[slot]); if (!att || att.slot !== slot || !unlocked.includes(a[slot])) delete a[slot]; }
    lo.atts = a;
    if (!Array.isArray(lo.supports)) lo.supports = [];
    lo.supports = [...new Set(lo.supports.filter(s => ['drone', 'smoke', 'ammo', 'turret'].includes(s)))].slice(0, 3);
    // trim supports if over budget
    let guard = 0; while (computeLoadoutCost(lo) > budgetTotal() && guard++ < 6) { if (lo.supports.length) lo.supports.pop(); else { const keys = Object.keys(lo.atts); if (keys.length) delete lo.atts[keys[keys.length - 1]]; else break; } }
    return lo;
  }
  function isOperatorUnlocked(id) { const op = OPERATORS.find(o => o.id === id); if (!op) return false; if (!op.req) return true; if (op.req.startsWith('complete:')) return !!G.save.progress.completed[op.req.slice(9)]; return (G.save.progress.unlockedOps || []).includes(id); }
  function isAttachmentUnlocked(id) { return (G.save.progress.unlockedAtts || []).includes(id); }
  function isMissionUnlocked(id) { const m = MISSIONS_BY_ID[id]; if (!m) return false; if (!m.req) return true; if (m.req.startsWith('complete:')) return !!G.save.progress.completed[m.req.slice(9)]; return true; }
  // ===== v0.9 Campaign Director: automatic mission assignment, gradual difficulty, score-driven insertion =====
  const DIFF_TIERS = [
    { id: 0, label: '新兵 · 轻度接触', brief: '首次接触 · 敌军稀疏、反应慢' },
    { id: 1, label: '标准 · 逐步加压', brief: '常规警戒 · 开始出现协同小组' },
    { id: 2, label: '老兵 · 多轴协同', brief: '多轴火力 · 重武器与无人机加入' },
    { id: 3, label: '精英 · 重装合成', brief: '重装掩护 · 装甲与空地协同' },
    { id: 4, label: '极限 · 终局总攻', brief: '全战区联动 · 精英与隐身空情' }
  ];
  function missionStage(missionId) {
    if (missionId === 'patrol') return clamp(G.save && G.save.progress ? (G.save.progress.threat || 2) : 2, 1, 4);
    const idx = MISSIONS.findIndex(m => m.id === missionId);
    if (idx < 0) return clamp((G.save && G.save.progress && G.save.progress.threat) || 0, 0, 4);
    return clamp(idx, 0, 4);
  }
  function stageTier(stage) { return DIFF_TIERS[clamp(stage | 0, 0, 4)]; }
  function getCampaignState() {
    const prog = (G.save && G.save.progress) || defaultSave().progress;
    const unlocked = MISSIONS.filter(m => isMissionUnlocked(m.id));
    const doneCount = unlocked.filter(m => prog.completed[m.id]).length;
    const nextId = getNextMissionId({ forDisplay: true, stateOnly: true, prog });
    const nextDef = MISSIONS_BY_ID[nextId] || MISSIONS[0];
    const stage = missionStage(nextId);
    return {
      unlockedCount: doneCount, total: MISSIONS.length, nextMissionId: nextId, nextMissionName: nextDef.name,
      lastRating: prog.lastRating || null, lastCompleted: prog.lastCompleted || null,
      stage, difficultyLabel: stageTier(stage).label, difficultyBrief: stageTier(stage).brief,
      allMainCleared: MISSIONS.every(m => !!prog.completed[m.id]),
      capturedCount: Object.keys(prog.capturedBases || {}).filter(k => prog.capturedBases[k]).length
    };
  }
  function getNextMissionId(opts = {}) {
    const prog = opts.prog || (G.save && G.save.progress) || defaultSave().progress;
    const unlocked = MISSIONS.filter(m => isMissionUnlocked(m.id));
    const fresh = unlocked.find(m => !prog.completed[m.id]);
    if (fresh) return fresh.id;
    // Main line cleared: route into the open theater; when returning from patrol, offer the finale replay.
    if (opts.forDisplay) return prog.lastMission === 'skies' ? 'patrol' : 'skies';
    return prog.lastMission === 'patrol' ? 'skies' : 'patrol';
  }
  function pickAutoInsertion(def, stateOverride) {
    const prog = (G.save && G.save.progress) || defaultSave().progress;
    const n = def.insertions ? def.insertions.length : 1;
    if (n <= 1) return { index: 0, reason: '单一主攻路线 · 自动部署', rating: prog.lastRating || '首战' };
    const st = stateOverride || getCampaignState();
    const rating = prog.lastRating || null;
    const firstTime = !prog.completed[def.id] && !(prog.lastCompleted === def.id);
    let idx = 0, why = '';
    const fails = (prog.missionFails || {})[def.id] || 0;
    if (def.id === 'skies') {
      if (!rating || firstTime) { idx = fails > 0 ? 1 : 0; why = fails > 0 ? `上一轮 ${rating || 'F'} · 自动改走北闸门稳步推进` : '终局首战 · 自动选择 AEGIS 空军基地，直接登歼-20'; }
      else if (rating === 'S' || rating === 'A') { idx = 0; why = `上轮评分 ${rating} · 自动选择 AEGIS 空军基地，直取空战主线`; }
      else if (rating === 'B') { idx = 1; why = '上轮评分 B · 自动选择北闸门，先清地面再夺机'; }
      else { idx = 2; why = `上轮评分 ${rating} · 自动选择东栈桥侧翼，降低正面压力`; }
      if (prog.lastCompleted === def.id && prog.lastInsertionIndex === idx && fails > 0) idx = (idx + 1) % n;
      return { index: idx, reason: why, rating: rating || '首战' };
    }
    if (!rating) { idx = 0; why = '战役开场 · 自动选择默认主攻路线'; }
    else if (rating === 'S' || rating === 'A') { idx = 0; why = `上轮评分 ${rating} · 自动选择高机降主攻路线`; }
    else if (rating === 'B' || rating === 'C') { idx = Math.min(n - 1, 1); why = `上轮评分 ${rating} · 自动改走侧翼路线`; }
    else { idx = n - 1; why = `上轮评分 ${rating} · 自动改走低风险绕行路线`; }
    if (prog.lastCompleted === def.id && (prog.lastInsertionIndex | 0) === idx) { idx = (idx + 1) % n; why += ' · 重玩自动换线'; }
    return { index: idx, reason: why, rating: rating || '首战' };
  }
  function autoDirector(missionId) {
    const st = getCampaignState();
    const targetId = missionId || st.nextMissionId;
    const def = MISSIONS_BY_ID[targetId] || MISSIONS[0];
    const ins = pickAutoInsertion(def, st);
    const unlocked = isMissionUnlocked(def.id);
    return {
      missionId: def.id, missionName: def.name, missionEn: def.en, num: def.num || '', tag: def.tag || '', difficulty: def.difficulty || '',
      desc: def.longDesc || def.desc || '', unlocked, stage: missionStage(def.id),
      difficultyLabel: stageTier(missionStage(def.id)).label, difficultyBrief: stageTier(missionStage(def.id)).brief,
      insertionIndex: ins.index, insertion: def.insertions[ins.index] || def.insertions[0], insertionReason: ins.reason,
      rating: ins.rating, lastRating: st.lastRating, lastCompleted: st.lastCompleted || '—', lastCompletedName: (MISSIONS_BY_ID[st.lastCompleted] || {}).name || '—',
      threatDelta: def.threatDelta || 0, rewardMult: def.rewardMult || 1, openWorld: !!def.openWorld,
      unlockedCount: st.unlockedCount, total: st.total, allMainCleared: st.allMainCleared, capturedCount: st.capturedCount
    };
  }
  function openPatrol(insertionIndex = 0) { return prepareMission('patrol', insertionIndex, { auto: true }); }
  function getLoadout(opId) { return G.save.loadouts[opId || G.save.selectedOperator]; }
  function nextSquadSize(n) { const i = SQUAD_SIZES.indexOf(n | 0); return SQUAD_SIZES[(i + 1) % SQUAD_SIZES.length]; }
  function setSquadSize(n) {
    const v = SQUAD_SIZES.includes(n | 0) ? (n | 0) : 10;
    if (G.save && G.save.progress) {
      G.save.progress.squadSize = v; G.save.progress._v5mig = true;
      if ((G.save.progress.playerSlot | 0) >= v) G.save.progress.playerSlot = 0;
      saveNow();
    }
    return v;
  }
  function setPrimary(weaponId) { const lo = getLoadout(); if (BP.PRIMARY_IDS.includes(weaponId)) { lo.primary = weaponId; saveNow(); } }
  function setPrimary2(weaponId) { const lo = getLoadout(); if (BP.PRIMARY_IDS.includes(weaponId)) { lo.primary2 = weaponId; saveNow(); } }
  function setAttachment(slot, attId) {
    const lo = getLoadout(); if (attId && !isAttachmentUnlocked(attId)) { BP.toast('该配件尚未解锁', 'warn'); return false; }
    const att = attId ? BP.getAttachment(attId) : null; if (att && att.slot !== slot) return false;
    const old = lo.atts[slot]; if (attId) lo.atts[slot] = attId; else delete lo.atts[slot];
    if (computeLoadoutCost(lo) > budgetTotal()) { if (attId) lo.atts[slot] = old; else if (old) lo.atts[slot] = old; BP.toast('部署预算不足 · 先移除其他配件或支援资产', 'warn', 2000); AudioSys.dryFire(); return false; }
    saveNow(); return true;
  }
  function applyPreset(presetId) {
    const preset = BP.PRESETS.find(p => p.id === presetId); if (!preset) return;
    const lo = getLoadout(); const old = JSON.parse(JSON.stringify(lo.atts)); lo.atts = {}; let skipped = 0;
    for (const slot of Object.keys(preset.atts)) { const id = preset.atts[slot]; if (isAttachmentUnlocked(id)) lo.atts[slot] = id; else skipped++; }
    if (computeLoadoutCost(lo) > budgetTotal()) { lo.atts = old; BP.toast('该预设超出当前部署预算', 'warn'); return; }
    saveNow(); BP.toast(skipped ? `已应用「${preset.name}」，跳过 ${skipped} 个未解锁配件` : `已应用「${preset.name}」`, skipped ? 'info' : 'good', 2000);
  }
  function toggleSupport(kind) {
    if (!['drone', 'smoke', 'ammo', 'turret'].includes(kind)) return false;
    const lo = getLoadout(); const i = lo.supports.indexOf(kind);
    if (i >= 0) { lo.supports.splice(i, 1); saveNow(); return true; }
    if (lo.supports.length >= 2) { BP.toast('最多携带 2 项支援资产', 'warn'); return false; }
    lo.supports.push(kind);
    if (computeLoadoutCost(lo) > budgetTotal()) { lo.supports.pop(); BP.toast('部署预算不足 · 每项支援资产消耗 2 点预算', 'warn'); return false; }
    saveNow(); return true;
  }
  function selectOperator(id) {
    if (!isOperatorUnlocked(id)) { BP.toast('该干员尚未解锁', 'warn'); return false; }
    G.save.selectedOperator = id; sanitizeLoadout(id); saveNow(); return true;
  }
  function upgradeBudget() {
    const p = G.save.progress; if ((p.extraBudget || 0) >= 2) { BP.toast('小队预算已达上限（10 点）', 'info'); return false; }
    if (p.resources.supply < 120) { BP.toast('军需资源不足（需要 120）', 'warn'); return false; }
    p.resources.supply -= 120; p.extraBudget = (p.extraBudget || 0) + 1; saveNow(); AudioSys.uiBig(); BP.toast(`后勤升级完成：部署预算 +1（当前 ${budgetTotal()}）`, 'good'); return true;
  }
  function predictedThreat(missionId) { const m = MISSIONS_BY_ID[missionId]; if (!m) return 0; if (m.openWorld) return clamp(G.save.progress.threat || 2, 1, 4); return missionStage(missionId); }
  function predictedRewardMult(missionId) { const m = MISSIONS_BY_ID[missionId]; if (!m) return 1; const st = missionStage(missionId); return +(m.rewardMult * (1 + st * 0.12) * (G.veteran ? 1.35 : 1)).toFixed(2); }
  function toggleVeteran() { G.veteran = !G.veteran; return !!G.veteran; }
  function threatPressureText(missionId) {
    const t = G.save.progress.threat || 0, d = MISSIONS_BY_ID[missionId] ? MISSIONS_BY_ID[missionId].threatDelta : 0;
    return { before: t, delta: d, after: clamp(t + d, 0, 5) };
  }
  function missionRewardPreview(missionId) {
    const m = MISSIONS_BY_ID[missionId]; const mult = predictedRewardMult(missionId);
    if (!m.reward) return { xp: 0, supply: 0, intel: 0, parts: 0, reputation: 0 };
    return { xp: Math.round(m.reward.xp * mult), supply: Math.round(m.reward.supply * mult), intel: Math.round(m.reward.intel * mult), parts: Math.round(m.reward.parts * mult), reputation: Math.round(m.reward.reputation * mult) };
  }

  function setPlayerSlot(slot) {
    const ss = (G.save && G.save.progress && G.save.progress.squadSize) || 10;
    const v = clamp(slot | 0, 0, Math.max(0, ss - 1));
    if (G.save && G.save.progress) { G.save.progress.playerSlot = v; saveNow(); }
    return v;
  }
  function prepareMission(missionId, insertionIndex = 0, opts = {}) {
    const def = MISSIONS_BY_ID[missionId]; if (!def) return { ok: false, reason: '未知任务' };
    if (!isMissionUnlocked(missionId) && !opts.force) return { ok: false, reason: '任务尚未解锁' };
    const opId = G.save.selectedOperator; sanitizeLoadout(opId); const lo = getLoadout(opId);
    if (computeLoadoutCost(lo) > budgetTotal()) return { ok: false, reason: '配装超出预算' };
    const ins = def.insertions[clamp(insertionIndex | 0, 0, def.insertions.length - 1)];
    const ssNow = SQUAD_SIZES.includes((G.save.progress.squadSize | 0)) ? (G.save.progress.squadSize | 0) : 10;
    const playerSlot = clamp((G.save.progress.playerSlot != null ? G.save.progress.playerSlot | 0 : 0), 0, ssNow - 1);
    const slotDef = SQUAD_POSITIONS[playerSlot] || SQUAD_POSITIONS[0];
    G.missionDef = def; G.mission = def.id; G.insertion = insertionIndex; G.selectedInsertion = ins; G.loadout = JSON.parse(JSON.stringify(lo)); G.loadout.operator = opId; G.loadout.extraStims = 0;
    G.loadout.playerSlot = playerSlot; G.loadout.isLeader = playerSlot === 0; G.loadout.playerRoleId = slotDef.roleId; G.loadout.playerRoleLabel = slotDef.label; G.loadout.playerSquadDef = slotDef;
    if (BP.applyMissionTheme) BP.applyMissionTheme(def.theme || 'night');
    // v0.9: difficulty is tied to campaign progress (not random threat jumps); stored threat mirrors it for legacy systems.
    G.threat = def.openWorld ? clamp((G.save.progress.threat || 2), 1, 4) : missionStage(def.id);
    if (!def.openWorld) G.save.progress.threat = G.threat;
    G.stage = G.threat;
    G.campaign = getCampaignState();
    G.mods = { enemyViewMul: 1, enemyHpMul: 1, enemySpreadMul: 1, enemyDmgMul: 1, allyDmgMul: 1, bossRage: false, ...(def.modifier || {}) };
    if (G.veteran) { G.mods.enemyHpMul *= 1.25; G.mods.enemyViewMul *= 1.1; G.mods.enemySpreadMul *= 0.85; G.mods.enemyDmgMul *= 1.2; G.mods.veteran = true; }
    // v0.12 难度档：新兵 / 老兵 / 硬核。只调敌人感知、散布、伤害与玩家补给，不改任务结构与递增曲线。
    const diff = (G.settings && G.settings.difficulty) || 'recruit';
    G.difficulty = diff;
    if (diff === 'recruit') {
      G.mods.enemyDmgMul *= 0.72; G.mods.enemySpreadMul *= 1.34; G.mods.enemyViewMul *= 0.9; G.mods.enemyHpMul *= 0.94;
      G.mods.playerArmorBonus = 25; G.mods.playerStimBonus = 1; G.mods.enemyReactAdd = 0.32; G.mods.recruit = true;
    } else if (diff === 'hardcore') {
      G.mods.enemyDmgMul *= 1.22; G.mods.enemySpreadMul *= 0.86; G.mods.enemyViewMul *= 1.08; G.mods.enemyHpMul *= 1.08;
      G.mods.enemyReactAdd = -0.08;
    }
    G.runTime = 0; G.result = null; G.stats = {}; G.missionRuntime = { missionId: def.id, insertionIndex, auto: !!opts.auto };
    const p = BP.Director.begin(def, G.loadout, ins, G.player);
    G.save.progress.deployCount = (G.save.progress.deployCount || 0) + 1; G.save.progress.lastMission = def.id; saveNow();
    return { ok: true, def, insertion: ins, loadout: G.loadout };
  }

  // ===== v0.18 Configuration / save sync =====================================
  // Save data is browser-local by default (localStorage). Export/import lets the
  // archive travel across browsers, profiles, machines and GitHub versions.
  function saveSummary(save) {
    const sv = save || G.save; const pr = (sv && sv.progress) || {}; const aw = (sv && sv.airwing) || defaultAirwing();
    return {
      level: pr.level || 1, threat: pr.threat || 0, completed: Object.keys(pr.completed || {}).filter(k => pr.completed[k]).length,
      squadSize: pr.squadSize || 10, missions: pr.totalMissions || 0, deployCount: pr.deployCount || 0,
      resources: { ...(pr.resources || {}) }, airwingXp: aw.xp || 0, airwingSorties: aw.sorties || 0, airwingKills: aw.kills || 0,
      lastMission: pr.lastMission || 'silent', updatedAt: sv && sv.updatedAt || null
    };
  }
  function exportSaveBundle() {
    if (G.save) G.save.updatedAt = new Date().toISOString();
    return { format: BP.SAVE_FORMAT || 'breach-protocol-save', version: 2, gameVersion: BP.VERSION, exportedAt: new Date().toISOString(), save: G.save };
  }
  function serializeSave() { return JSON.stringify(exportSaveBundle(), null, 2); }
  function normalizeImportedSave(input) {
    let raw = input;
    if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch (e) { return { ok: false, reason: '不是有效的 JSON 存档文本' }; } }
    if (!raw || typeof raw !== 'object') return { ok: false, reason: '存档内容为空或格式错误' };
    if (raw.format === (BP.SAVE_FORMAT || 'breach-protocol-save') || (raw.save && raw.exportedAt)) raw = raw.save;
    if (!raw || typeof raw !== 'object') return { ok: false, reason: '存档包缺少 save 字段' };
    if (!raw.progress || typeof raw.progress !== 'object') return { ok: false, reason: '存档缺少 progress 段落，已拒绝导入' };
    const merged = mergeSave(defaultSave(), raw);
    return { ok: true, save: merged };
  }
  function importSaveObject(input, opts = {}) {
    const res = normalizeImportedSave(input);
    if (!res.ok) return res;
    const prev = JSON.stringify(G.save);
    try { localStorage.setItem(BP.SAVE_BACKUP_KEY || 'breach_protocol_save_v1_backup', prev); } catch (e) { }
    G.save = res.save; G.settings = G.save.settings;
    for (const op of OPERATORS.map(o => o.id)) sanitizeLoadout(op);
    if (!isOperatorUnlocked(G.save.selectedOperator)) G.save.selectedOperator = 'assault';
    if (!MISSIONS_BY_ID[G.save.progress.lastMission]) G.save.progress.lastMission = 'silent';
    G.save.importedAt = new Date().toISOString(); G.save.updatedAt = G.save.importedAt;
    BP.writeSave(G.save);
    if (opts.apply !== false && BP.applySettings) { try { BP.applySettings(); } catch (e) { } }
    return { ok: true, summary: saveSummary(G.save) };
  }
  function restoreSaveBackup() {
    const raw = BP.loadSaveBackup ? BP.loadSaveBackup() : null;
    if (!raw) return { ok: false, reason: '没有可恢复的上一份自动备份' };
    return importSaveObject(raw);
  }

  function finishMission(success) {
    if (G.result && G.result._active) return G.result;
    const def = G.missionDef; if (!def) return null;
    const p = G.player; const s = p ? p.stats : { kills: 0, headshots: 0, shots: 0, hits: 0, damage: 0, damageTaken: 0, grenadeKills: 0, meleeKills: 0, cpSpent: 0, supportsUsed: 0, stimsUsed: 0, armorUsed: 0 };
    const gs = G.stats || {};
    const prog = G.save.progress;
    const acc = s.shots > 0 ? clamp(s.hits / s.shots, 0, 2) : 0;
    const time = G.runTime;
    const score = Math.round(s.kills * 10 + s.headshots * 16 + acc * 85 + (gs.objectives || 0) * 28 + (gs.allyKills || 0) * 6 + (gs.ordersCompleted || 0) * 7 - Math.max(0, Math.floor((time - 480) / 15)) - (gs.allyDowns || 0) * 8);
    const rating = !success ? 'F' : score >= 250 ? 'S' : score >= 190 ? 'A' : score >= 130 ? 'B' : score >= 70 ? 'C' : 'D';
    const isOpenWorld = !!def.openWorld;
    prog.lastRating = rating; prog.lastCompleted = def.id; prog.lastScore = Math.max(0, Math.round(score)); prog.lastInsertionIndex = G.insertion | 0;
    const rewardMult = predictedRewardMult(def.id);
    const ratingMult = { S: 1.25, A: 1.12, B: 1.0, C: 0.9, D: 0.82, F: 0 }[rating];
    const rw = def.reward || { xp: 0, supply: 0, intel: 0, parts: 0, reputation: 0 };
    const xpGain = success ? Math.round(rw.xp * rewardMult * ratingMult) : Math.round(rw.xp * 0.12);
    const resGain = success ? {
      supply: Math.round(rw.supply * rewardMult * ratingMult * (0.82 + acc * 0.28)),
      intel: Math.round(rw.intel * rewardMult * ratingMult),
      parts: Math.round(rw.parts * rewardMult * ratingMult)
    } : { supply: 18, intel: 4, parts: 0 };
    const repGain = success ? Math.round(rw.reputation * ratingMult) : 0;
    const before = { level: prog.level, threat: prog.threat || 0, operatorLevel: prog.operatorLevels[G.loadout.operator] || 1, resources: { ...prog.resources } };
    // ---- apply progression ----
    prog.xp += xpGain; let leveled = false;
    while (prog.level < 30 && prog.xp >= xpNeedLevel(prog.level)) { prog.xp -= xpNeedLevel(prog.level); prog.level++; leveled = true; }
    if (prog.level >= 30) prog.xp = Math.min(prog.xp, xpNeedLevel(30));
    prog.resources.supply += resGain.supply; prog.resources.intel += resGain.intel; prog.resources.parts += resGain.parts;
    prog.reputation = (prog.reputation || 0) + repGain;
    // operator xp
    const opXpGain = success ? Math.round(xpGain * 0.9) : Math.round(xpGain * 0.4);
    prog.operatorXp[G.loadout.operator] = (prog.operatorXp[G.loadout.operator] || 0) + opXpGain;
    let opLevelUp = false;
    while ((prog.operatorLevels[G.loadout.operator] || 1) < 30 && prog.operatorXp[G.loadout.operator] >= opXpNeed(prog.operatorLevels[G.loadout.operator] || 1)) {
      prog.operatorXp[G.loadout.operator] -= opXpNeed(prog.operatorLevels[G.loadout.operator] || 1); prog.operatorLevels[G.loadout.operator] = (prog.operatorLevels[G.loadout.operator] || 1) + 1; opLevelUp = true;
    }
    // weapon xp
    const wid = G.loadout.primary;
    prog.weaponXp[wid] = (prog.weaponXp[wid] || 0) + (success ? s.kills * 34 + s.hits * 9 + 40 : 25);
    let wLevel = prog.weaponLevels[wid] || 1;
    while (wLevel < 20 && prog.weaponXp[wid] >= wpXpNeed(wLevel)) { prog.weaponXp[wid] -= wpXpNeed(wLevel); wLevel++; }
    prog.weaponLevels[wid] = wLevel;
    // challenges
    prog.challenges = prog.challenges || { headshots: 0, kills: 0, boss: 0 };
    prog.challenges.kills = (prog.challenges.kills || 0) + s.kills;
    prog.challenges.headshots = (prog.challenges.headshots || 0) + s.headshots;
    prog.challenges.boss = (prog.challenges.boss || 0) + (gs.bossKills || 0);
    prog.missionFails = prog.missionFails || {};
    if (isOpenWorld) {
      // Patrol has no fail state; record its last sortie snapshot without breaking campaign progression.
      prog.lastEndless = { time: Math.round(time), kills: s.kills, score: Math.max(0, score), rating };
    } else if (success) {
      prog.completed[def.id] = true; prog.totalMissions = (prog.totalMissions || 0) + 1; prog.missionFails[def.id] = 0;
      const prev = prog.best[def.id]; if (!prev || score > prev.score) prog.best[def.id] = { rating, score, time: Math.round(time), accuracy: +(acc * 100).toFixed(1) };
      prog.threat = missionStage(def.id);
    } else { prog.fails = (prog.fails || 0) + 1; prog.missionFails[def.id] = (prog.missionFails[def.id] || 0) + 1; prog.threat = Math.max(0, missionStage(def.id)); }
    // unlock checks
    const unlocks = [];
    const unlockAtt = (id, cond, reason) => { if (cond && !prog.unlockedAtts.includes(id)) { prog.unlockedAtts.push(id); unlocks.push({ kind: 'attachment', id, name: BP.getAttachment(id).name, desc: BP.getAttachment(id).desc, reason }); } };
    const unlockOp = (id, cond, reason) => { if (cond && !prog.unlockedOps.includes(id)) { prog.unlockedOps.push(id); const op = OPERATORS.find(o => o.id === id); unlocks.push({ kind: 'operator', id, name: op.name, desc: op.skillName + ' · ' + op.passive, reason }); } };
    unlockAtt('acog', prog.challenges.headshots >= 5, '累计 5 次爆头');
    unlockAtt('suppressor', prog.challenges.kills >= 15, '累计击杀 15 名敌人');
    unlockAtt('muzzlebrake', !!prog.completed.harbor, '完成「港口风暴」');
    unlockAtt('heavy', prog.challenges.boss >= 1, '击败 Boss「典狱长」');
    unlockOp('recon', !!prog.completed.silent, '完成「静默插入」');
    unlockOp('expert', !!prog.completed.harbor, '完成「港口风暴」');
    const opAfter = prog.operatorLevels[G.loadout.operator] || 1;
    const after = { level: prog.level, threat: prog.threat || 0, operatorLevel: opAfter, resources: { ...prog.resources } };
    // v0.9 auto campaign director: the next mission is always assigned, never hand-picked.
    let nextMissionId = getNextMissionId();
    if (nextMissionId === def.id && def.openWorld && !MISSIONS.every(m => prog.completed[m.id])) nextMissionId = MISSIONS.find(m => !prog.completed[m.id])?.id || nextMissionId;
    const nextMission = MISSIONS_BY_ID[nextMissionId] || def;
    const nextAuto = pickAutoInsertion(nextMission);
    const result = {
      _active: true, success, veteran: !!G.veteran, missionId: def.id, missionName: def.name, missionEn: def.en, rating, score: Math.max(0, score), accuracy: acc, time,
      kills: s.kills, headshots: s.headshots, shots: s.shots, hits: s.hits, damage: Math.round(s.damage), damageTaken: Math.round(s.damageTaken || 0),
      assists: Math.round(gs.allyKills || 0), objectives: gs.objectives || 0, allyDowns: gs.allyDowns || 0, bossKills: gs.bossKills || 0,
      coversDestroyed: gs.coversDestroyed || 0, cpSpent: s.cpSpent || 0, supportsUsed: s.supportsUsed || 0,
      xpGain, opXpGain, resGain, repGain, unlocks, before, after, leveled, opLevelUp, opId: G.loadout.operator, operatorName: (OPERATORS.find(o => o.id === G.loadout.operator) || {}).name,
      weaponId: wid, weaponLevel: wLevel, threatDelta: def.threatDelta, nextMission: nextMission.id, nextMissionName: nextMission.name, nextInsertionIndex: nextAuto.index, nextInsertionReason: nextAuto.reason, nextRewardMult: predictedRewardMult(nextMission.id), nextThreat: predictedThreat(nextMission.id), lastRating: rating, openWorld: isOpenWorld, baseCaptures: prog.capturedBases || {},
      best: prog.best[def.id] || null, timestamp: Date.now(),
      epilogue: success ? (def.epilogue || '') : 'OVERSEER：行动失败。小队重新集结，整理教训后再来一次——Port Azure 还没关灯。',
      squadSize: (prog.squadSize || 10), squadRoleStats: G.squadRoleStats || null, warStats: gs,
      // v0.12 指挥威信 / 临场决策
      authority: Math.round(G.authority != null ? G.authority : 70), decisions: gs.decisions || 0,
      abandoned: gs.abandoned || 0, decisionLog: (G.decisionLog || []).slice(-6),
      grudgeMax: Math.round(G.allies.reduce((m, a) => Math.max(m, a.grudge || 0), 0))
    };
    G.result = result;
    G.save.lastResult = { success, rating, score: result.score, xpGain, resGain, unlocks };
    saveNow();
    G.mode = 'results'; G.timeScale = 1;
    if (BP.showResults) BP.showResults(result);
    return result;
  }
  function unlockAll() {
    const p = G.save.progress; for (const a of BP.ATTACHMENTS) if (!p.unlockedAtts.includes(a.id)) p.unlockedAtts.push(a.id);
    for (const o of OPERATORS) if (!p.unlockedOps.includes(o.id)) p.unlockedOps.push(o.id);
    if (!p.completed.silent) p.completed.silent = true; if (!p.completed.harbor) p.completed.harbor = true;
    saveNow(); return true;
  }

  BP.DEFAULT_SETTINGS = DEFAULT_SETTINGS; BP.OPERATORS = OPERATORS; BP.MISSIONS = MISSIONS; BP.MISSIONS_BY_ID = MISSIONS_BY_ID; BP.PRESET_IDS = PRESET_IDS;
  BP.DEFAULT_LOADOUTS = DEFAULT_LOADOUTS;
  BP.COMMANDER = COMMANDER; BP.STORY_ARCHIVE = STORY_ARCHIVE; BP.COMMS = COMMS; BP.setSquadSize = setSquadSize;
  BP.initSave = initSave; BP.saveNow = saveNow; BP.defaultSave = defaultSave; BP.xpNeedLevel = xpNeedLevel; BP.opXpNeed = opXpNeed; BP.wpXpNeed = wpXpNeed;
  BP.budgetTotal = budgetTotal; BP.computeLoadoutCost = computeLoadoutCost; BP.sanitizeLoadout = sanitizeLoadout;
  BP.isOperatorUnlocked = isOperatorUnlocked; BP.isAttachmentUnlocked = isAttachmentUnlocked; BP.isMissionUnlocked = isMissionUnlocked; BP.getLoadout = getLoadout;
  BP.setPrimary = setPrimary; BP.setPrimary2 = setPrimary2; BP.setAttachment = setAttachment; BP.applyPreset = applyPreset; BP.toggleSupport = toggleSupport; BP.toggleVeteran = toggleVeteran; BP.selectOperator = selectOperator; BP.upgradeBudget = upgradeBudget;
  BP.predictedThreat = predictedThreat; BP.predictedRewardMult = predictedRewardMult; BP.threatPressureText = threatPressureText; BP.missionRewardPreview = missionRewardPreview;
  BP.SQUAD_POSITIONS = SQUAD_POSITIONS; BP.SQUAD_SIZES = SQUAD_SIZES; BP.TEAM_NAMES = TEAM_NAMES; BP.TEAM_DEFS = TEAM_DEFS;
  BP.squadPositions = squadPositions; BP.teamOfSlot = teamOfSlot; BP.activeTeams = activeTeams; BP.nextSquadSize = nextSquadSize;
  BP.setSquadSize = setSquadSize; BP.setPlayerSlot = setPlayerSlot; BP.prepareMission = prepareMission; BP.finishMission = finishMission; BP.unlockAll = unlockAll;
  BP.defaultAirwing = defaultAirwing; BP.saveSummary = saveSummary; BP.exportSaveBundle = exportSaveBundle; BP.serializeSave = serializeSave; BP.normalizeImportedSave = normalizeImportedSave; BP.importSaveObject = importSaveObject; BP.restoreSaveBackup = restoreSaveBackup;
  BP.PATROL_MISSION = PATROL_MISSION; BP.DIFF_TIERS = DIFF_TIERS; BP.getCampaignState = getCampaignState; BP.getNextMissionId = getNextMissionId; BP.pickAutoInsertion = pickAutoInsertion; BP.autoDirector = autoDirector; BP.missionStage = missionStage; BP.stageTier = stageTier; BP.openPatrol = openPatrol;
})();