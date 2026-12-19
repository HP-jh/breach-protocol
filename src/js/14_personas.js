/* ==========================================================================
   14_personas.js  v0.11 — Living squad: personalities, banter, doctrines, FRAGO
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { G, clamp, esc, rand, choose } = BP;

  // --------------------------------------------------------------------------
  // 10-man roster personalities (keyed by SQUAD_POSITIONS slot id)
  // --------------------------------------------------------------------------
  const PERSONAS = {
    leader: {
      slotId: 'leader', callsign: '顾锋', en: 'GLACIER', traitTag: '定海',
      personality: '定海神针', traitName: '不动如山',
      traitDesc: '队长在场时全队换弹速度 +8%；你担任队长时指挥点上限 +1。',
      motto: '阵脚不乱，队伍就不会散。',
      bio: '前陆战侦察营连长，带过两届国际侦察兵竞赛队。话少，习惯把最危险的位置留给自己。',
      likes: '准时、简洁的无线电、热咖啡', dislikes: '无谓冒险、临阵慌乱', bond: 'deputy',
      bondNote: '与副队长楚澜搭档七年，一个下令、一个补位，几乎不用多说第二句。',
      voice: {
        ack: ['收到，按这个节奏打。', '明白，各就各位。', '命令清楚，执行。'],
        contact: ['接敌，稳住阵线。', '前沿有动静，别慌。'],
        kill: ['目标清除，继续警戒。', '干掉一个，别松劲。'],
        down: ['我中弹了……楚澜，队伍交给你！'],
        revive: ['还能打，回到位置。'],
        banter: ['保持间距，别都挤在一起。', '检查弹药和队形，下一波不会等我们。']
      }
    },
    deputy: {
      slotId: 'deputy', callsign: '楚澜', en: 'LEDGER', traitTag: '缜密',
      personality: '第二大脑', traitName: '备份指挥官',
      traitDesc: '她在场时小队服从度恢复 +20%；队长倒下后由她无缝接替指挥。',
      motto: '队长看前面，我盯着所有人。',
      bio: '参谋军官出身，记忆力和地图感惊人，能背出全队每把枪的弹匣余量。',
      likes: '有序的频道、整理情报、薄荷糖', dislikes: '重复犯错、含糊的口令', bond: 'leader',
      bondNote: '顾锋的老搭档，也是唯一敢当面纠正队长的人。',
      voice: {
        ack: ['收到，我来盯两翼。', '明白，已经同步给各组。', '指令确认，执行。'],
        contact: ['注意，有敌情。', '目标出现，上报指挥席。'],
        kill: ['命中，威胁下降。', '确认击杀，继续观察。'],
        down: ['我倒下了……别管我，先完成任务！'],
        revive: ['数据还在，继续指挥。'],
        banter: ['顾锋，你的侧翼空了半米。', '全队报数，确认弹匣。']
      }
    },
    heavy: {
      slotId: 'heavy', callsign: '磐石', en: 'ANVIL', traitTag: '厚道',
      personality: '人形掩体', traitName: '铁壁压制',
      traitDesc: '重机枪压制力 +12%，受到的伤害 -4%，生命 +10。',
      motto: '我在这儿，火线就别想过去。',
      bio: '前重装步兵班机枪手，臂力惊人。平常笑呵呵，一上机枪就像换了个人。',
      likes: '大份热饭、擦枪油味、实在人', dislikes: '浪费弹药、花架子', bond: 'medic',
      bondNote: '总被白鸽念叨旧伤，嘴上嫌烦，却每次都老老实实伸手换药。',
      voice: {
        ack: ['来了来了，机枪就位！', '收到，我压住他们。', '明白，看我的。'],
        contact: ['听见没？他们踩到石子了。', '前面有人影，我来压！'],
        kill: ['压住了，继续走！', '哈哈哈，还想探头？'],
        down: ['我……得歇一下……'],
        revive: ['没事，皮糙肉厚。'],
        banter: ['白鸽，我肩膀那点旧伤不碍事。', '谁帮我递个弹链？算了，我自己来。']
      }
    },
    at: {
      slotId: 'at', callsign: '拒马', en: 'PIKE', traitTag: '暴躁',
      personality: '一点就炸', traitName: '猎车本能',
      traitDesc: '反装甲火箭冷却 -12%，对载具伤害 +10%。',
      motto: '铁皮壳子，一发不够就两发。',
      bio: '脾气比火箭尾焰还冲，见到装甲目标会两眼放光。写检讨的次数全队第一。',
      likes: '大口径、直来直去、辣味口粮', dislikes: '拖泥带水、官僚腔调', bond: 'breacher',
      bondNote: '和破门凑在一起就是移动的爆破现场，楚澜对此很头疼。',
      voice: {
        ack: ['收到！看我把他们轰上天。', '来活了，炸就完事！', '明白，火药上膛。'],
        contact: ['终于有动静了！', '敌人在哪？给我个方向！'],
        kill: ['漂亮，下一个！', '听见那声没？这就是效率。'],
        down: ['该死，火箭筒还没打完……'],
        revive: ['帮我扶一下，我还能轰。'],
        banter: ['破门，你那手雷离我远点！', '什么时候让我炸坦克啊？']
      }
    },
    drone: {
      slotId: 'drone', callsign: '蜂眼', en: 'HIVE', traitTag: '话痨',
      personality: '电子话痨', traitName: '全频段在线',
      traitDesc: '单兵侦察无人机冷却 -15%，更频繁地播报敌情。',
      motto: '只要频道没静默，敌人就藏不住。',
      bio: '电子信息专业的无线狂人，能一边操作无人机一边解说战况，语速快到需要副队长打断。',
      likes: '满格信号、新电池、被叫“老师”', dislikes: '无线电静默、电磁干扰', bond: 'marksman',
      bondNote: '总想撬开鹰眼的嘴，整个小队只有他能让冷面射手多说两句。',
      voice: {
        ack: ['收到收到，链路已接入！', '明白，我盯着热源图像。', '指令收到，数据同步中。'],
        contact: ['有热源！我看到了！', '信号异常——是敌人！'],
        kill: ['目标信号消失，漂亮！', '击杀确认，数据回传。'],
        down: ['哎呀，我的图传……中断了……'],
        revive: ['设备重启完成，继续值班。'],
        banter: ['鹰眼，鹰眼，听到请回答？……好吧。', '诸位，我刚截到一段敌人频道，杂音很大但很有趣。']
      }
    },
    medic: {
      slotId: 'medic', callsign: '白鸽', en: 'DOVE', traitTag: '温柔',
      personality: '护犊子', traitName: '战地白衣',
      traitDesc: '治疗量 +15%，扶起队友时速度更快。',
      motto: '谁也不许倒在我前面。',
      bio: '临床急救出身，说话轻声细语，但一旦有人受伤会突然变得非常凶。',
      likes: '干净的绷带、薄荷茶、大家平安', dislikes: '逞强不吭声、浪费急救包', bond: 'heavy',
      bondNote: '嘴上叫磐石“大块头”，却总把最厚的那卷绷带留给他。',
      voice: {
        ack: ['收到，药箱已经背好。', '明白，我会盯着大家的。', '好，随时能救人。'],
        contact: ['有人受伤吗？先找掩体！', '别硬冲，先护住自己！'],
        kill: ['我讨厌开枪……但没办法。', '威胁解除，我去检查伤员。'],
        down: ['对不起……药箱……交给你们了……'],
        revive: ['包扎好了，慢一点动。'],
        banter: ['磐石，肩膀别硬扛，过来换药。', '游隼，头盔带系好，说了多少遍。']
      }
    },
    marksman: {
      slotId: 'marksman', callsign: '鹰眼', en: 'TALON', traitTag: '冷静',
      personality: '冷面观察手', traitName: '一息一弹',
      traitDesc: '对集火目标伤害 +8%，远距离射击更稳定。',
      motto: '风、距离、呼吸。剩下的交给扳机。',
      bio: '射手出身，惜字如金。别人聊天时他在数风速，别人吃饭时他还在擦瞄准镜。',
      likes: '安静、无风天气、精确的弹道', dislikes: '废话、抖动、被催着开枪', bond: 'drone',
      bondNote: '和蜂眼是极端反差组合：一个说个不停，一个只回“嗯”。',
      voice: {
        ack: ['收到。', '明白，射界已清。', '嗯，交给我。'],
        contact: ['目标确认。', '距离合适，可以打。'],
        kill: ['命中。', '下一个。'],
        down: ['视线……丢失……'],
        revive: ['谢谢，镜没歪。'],
        banter: ['……嗯。', '风向变了，左侧有尘。']
      }
    },
    breacher: {
      slotId: 'breacher', callsign: '破门', en: 'RAM', traitTag: '爆裂',
      personality: '火爆脾气', traitName: '开路先锋',
      traitDesc: '爆炸物伤害 +10%，清掩体与近距离突击更强。',
      motto: '没有门是一块炸药解决不了的。',
      bio: '工兵出身，痴迷各种爆破方式，口头禅是“退后，我来”。据说他的背包里永远有“多余”的雷管。',
      likes: '巨响、清晰的破门口令、肉罐头', dislikes: '磨蹭、哑弹、被当成普通步兵', bond: 'at',
      bondNote: '和拒马互为爆破搭子，两人在一起时楚澜会默默把掩体加厚。',
      voice: {
        ack: ['收到！炸开口子！', '明白，手雷准备好了。', '来，让我给他们开个门。'],
        contact: ['有敌人？让开，我来！', '交火！听我口令退后！'],
        kill: ['响不响？这才叫干活。', '清理完毕，继续走！'],
        down: ['雷管……别碰我的包……'],
        revive: ['咳，还没炸够呢。'],
        banter: ['拒马，下次让我先来一发。', '谁看见我的备用雷管了？']
      }
    },
    rifleman1: {
      slotId: 'rifleman1', callsign: '游隼', en: 'SWIFT', traitTag: '乐天',
      personality: '阳光新兵', traitName: '轻装快跑',
      traitDesc: '移动速度 +5%，在高压下仍保持轻快节奏。',
      motto: '跟紧队长，多练几次就会了！',
      bio: '队里最年轻的成员，第一次上战场却兴奋多过紧张。跑得快，嘴也快，喜欢记每个人的习惯。',
      likes: '夜宵、听老兵讲故事、新装备', dislikes: '拖后腿、被叫小孩、沉闷气氛', bond: 'rifleman2',
      bondNote: '总缠着夜枭问东问西，后者虽然不搭理，但每次都会默默等他跟上。',
      voice: {
        ack: ['好嘞，马上到位！', '明白！跟紧你！', '收到，看我跑得快不快。'],
        contact: ['来了来了！三点钟方向？', '敌人！我看到了！'],
        kill: ['中了！我打中了！', '耶，配合漂亮！'],
        down: ['我……我还能跑……'],
        revive: ['谢谢，下次我一定更小心。'],
        banter: ['夜枭哥，你以前真的一个人守过整晚？', '今天打完这仗，回去吃火锅吧！']
      }
    },
    rifleman2: {
      slotId: 'rifleman2', callsign: '夜枭', en: 'OWL', traitTag: '寡言',
      personality: '夜猫子', traitName: '暗处老手',
      traitDesc: '换弹速度 +8%，担任 B 组组长，沉着老练。',
      motto: '天黑之后，才是我的白天。',
      bio: '沉默寡言的老兵，习惯夜间行动，视力极好。没人知道他的全名，也没人见过他慌乱。',
      likes: '夜色、安静、旧式指北针', dislikes: '刺眼灯光、喧闹、空谈', bond: 'rifleman1',
      bondNote: 'B 组组长，游隼的“半个师傅”，嘴上嫌吵，行动上永远照应。',
      voice: {
        ack: ['收到。', '明白，B 组跟上。', '行，按计划走。'],
        contact: ['暗处有人。', '目标在移动。'],
        kill: ['清除。', '安静了。'],
        down: ['……视线模糊。'],
        revive: ['没事，继续。'],
        banter: ['游隼，脚步放轻。', '夜里行动，眼睛比枪重要。']
      }
    }
  };

  // Two-line exchanges between bonded teammates (shown as radio + squad feed)
  const BOND_BANTER = [
    { pair: ['leader', 'deputy'], lines: ['顾锋，全队弹匣我核对过了，还够打两轮。', '好，按你的表来。'] },
    { pair: ['leader', 'deputy'], lines: ['你还记得上次在雨林里，我们也是这么打的。', '记得。那次你欠我半壶咖啡。'] },
    { pair: ['heavy', 'medic'], lines: ['白鸽，我真没事，这点擦伤……', '磐石，坐下。别让我说第三遍。'] },
    { pair: ['heavy', 'medic'], lines: ['大块头，把背挺直，我看看伤口。', '行行行，听你的。'] },
    { pair: ['at', 'breacher'], lines: ['拒马，前面那辆铁皮归我了！', '破门，那是坦克，归我的火箭！'] },
    { pair: ['at', 'breacher'], lines: ['我数三下，一起扔。', '数什么数，直接炸！'] },
    { pair: ['drone', 'marksman'], lines: ['鹰眼，十一点方向热源，看到了吗？', '……看到了。别吵。'] },
    { pair: ['drone', 'marksman'], lines: ['嘿，鹰眼，你说句话呗？', '在瞄准。'] },
    { pair: ['rifleman1', 'rifleman2'], lines: ['夜枭哥，你眼睛怎么练的？', '少玩手机，多睡觉。'] },
    { pair: ['rifleman1', 'rifleman2'], lines: ['打完这仗，我请你吃夜宵！', '……先活到打完。'] }
  ];

  // --------------------------------------------------------------------------
  // Doctrine definitions (ROE / formation / posture)
  // --------------------------------------------------------------------------
  const DOCTRINE_DEFS = {
    roe: [
      { id: 'balanced', name: '均衡交火', short: '均衡', desc: '标准射速与精度，按战场情况自由开火。' },
      { id: 'steady', name: '精准点射', short: '点射', desc: '小队伤害 +6%、压制 +10%，射速略降。' },
      { id: 'storm', name: '火力全开', short: '压制', desc: '小队射速 +12%、压制 +15%，伤害略降。' }
    ],
    formation: [
      { id: 'auto', name: '自动队形', short: '自动', desc: '狭窄地形自动纵队，其余情况楔形突击。' },
      { id: 'wedge', name: '楔形', short: '楔形', desc: '标准突击楔形，兼顾正面火力与两翼。' },
      { id: 'line', name: '散兵线', short: '散兵线', desc: '宽正面散兵线，适合开阔地搜索推进。' },
      { id: 'file', name: '纵队', short: '纵队', desc: '单列纵队，适合室内、栈桥与狭道。' }
    ],
    posture: [
      { id: 'balanced', name: '均衡姿态', short: '均衡', desc: '移速、火力与防御保持均衡。' },
      { id: 'assault', name: '突击姿态', short: '突击', desc: '移速 +10%、伤害 +5%，但受到的伤害 +5%。' },
      { id: 'defensive', name: '稳守姿态', short: '稳守', desc: '受伤 -10%、压制 +10%，移速 -5%。' }
    ]
  };
  const DEFAULT_DOCTRINE = { roe: 'balanced', formation: 'auto', posture: 'balanced' };
  function defaultDoctrine() { return { ...DEFAULT_DOCTRINE }; }
  function ensureDoctrine() {
    if (!G.squadDoctrine) G.squadDoctrine = defaultDoctrine();
    const d = G.squadDoctrine;
    if (!DOCTRINE_DEFS.roe.some(x => x.id === d.roe)) d.roe = 'balanced';
    if (!DOCTRINE_DEFS.formation.some(x => x.id === d.formation)) d.formation = 'auto';
    if (!DOCTRINE_DEFS.posture.some(x => x.id === d.posture)) d.posture = 'balanced';
    return d;
  }
  function doctrineDef(key, id) { return (DOCTRINE_DEFS[key] || []).find(x => x.id === id) || null; }

  // Squad combos (cost CP, shared cooldown)
  const COMBOS = [
    { id: 'blitz', name: '协同突击', short: '突击', cost: 2, cd: 22, desc: '全队获得 7 秒火力增益，并集火准星/最近目标。' },
    { id: 'bulwark', name: '铁壁防线', short: '防线', cost: 2, cd: 26, desc: '全队立即补充 25 护甲并转入固守，持续 6 秒压制。' },
    { id: 'triage', name: '战地急救', short: '急救', cost: 2, cd: 30, desc: '治疗所有存活队友，并缩短倒地队友的等待时间。' },
    { id: 'swarm', name: '蜂群突击', short: '蜂群', cost: 2, cd: 26, desc: '无人机操控手向准星目标齐射 5 架巡飞弹，适合拔除火力点与轻装甲。' },
    { id: 'medevac', name: '火线后送', short: '后送', cost: 3, cd: 38, desc: '立即召回一名倒地队友并以 65% 生命重新投入战斗（优先救回组长）。' }
  ];
  // v0.16 作战计划：连排级指挥方案，切换消耗 1 CP；影响全队加成并可与班组指令叠加
  const PLANS = [
    { id: 'standard', name: '常规部署', short: '常规', cost: 0, desc: '不附加额外加成或惩罚，按条令与班组指令灵活作战。' },
    { id: 'blitz', name: '闪电突击', short: '闪电突击', cost: 1, desc: '全队移速 +10%、伤害 +8%，但受到伤害 +8%。适合兵力占优时快速碾压。' },
    { id: 'hammer', name: '分进合击', short: '分进合击', cost: 1, desc: 'A/C 组自动包抄、B/D 组自动压制，全队伤害 +6%，包抄组额外 +8%。切换时立即整队。' },
    { id: 'anvil', name: '弹性防御', short: '弹性防御', cost: 1, desc: '全队受伤 -14%、压制 +12%，切换时全队转入固守。适合守住要点、等待火力支援。' },
    { id: 'ghost', name: '渗透斩首', short: '渗透斩首', cost: 1, desc: '全队移速 +6%，精确射手与爆破手伤害 +15%，无人机侦察冷却 -20%；切换时立即释放一次侦察。' }
  ];
  // v0.16 班组（火力组）独立指令
  const TEAM_ORDERS = [
    { id: 'advance', name: '推进', short: '推进', desc: '该组恢复跟随全队指令与队形推进。' },
    { id: 'hold', name: '固守', short: '固守', desc: '该组原地固守，不跟随队形移动。' },
    { id: 'flank', name: '包抄', short: '包抄', desc: '该组绕向威胁侧翼，与正面火力形成夹击。' },
    { id: 'suppress', name: '压制', short: '压制', desc: '该组占领掩体持续压制，不主动跃进。' },
    { id: 'focus', name: '集火', short: '集火', desc: '该组优先集火准星目标（伤害 +25%）。' },
    { id: 'retreat', name: '撤退', short: '撤退', desc: '该组脱离接触，向你靠拢重新整队。' },
    { id: 'regroup', name: '收拢', short: '收拢', desc: '该组脱离接敌，向队长身边 6 米内收拢成环形警戒。' },
    { id: 'scout', name: '前哨侦察', short: '前哨', desc: '该组前出 8–14 米展开搜索，标记 20 米内敌情并提前预警。' }
  ];
  // v0.17 全队战术指令（消耗指挥点 + 独立冷却）
  const TACTICAL_ORDERS = [
    { id: 'smoke', name: '烟雾掩护', short: '烟幕', cost: 2, cd: 18, key: '9', desc: '向队伍前方 17 米投掷三枚烟幕弹，形成 13 秒烟幕走廊，掩护推进或撤退。' },
    { id: 'fortify', name: '掘壕固守', short: '掘壕', cost: 1, cd: 24, key: '0', desc: '全队立即转入固守：护甲 +20，12 秒内受到伤害 -25%，适合顶住反扑。' },
    { id: 'decap', name: '斩首指令', short: '斩首', cost: 2, cd: 22, key: '-', desc: '自动识别 85 米内最高价值目标（指挥官 / 重武器手 / 精英 / 载具），全队集火 9 秒且伤害 +25%。' },
    { id: 'ambush', name: '设伏待击', short: '设伏', cost: 2, cd: 26, key: '=', desc: '全队隐蔽停止射击 12 秒；敌军进入 19 米内立即触发伏击，全队首轮齐射伤害 +50% 并压制周围敌军。' }
  ];

  // --------------------------------------------------------------------------
  // HQ Directives (FRAGO): rotating theatre-level objectives from OVERSEER
  // --------------------------------------------------------------------------
  const DIRECTIVES = [
    { id: 'suppress', title: '压住敌人的头', metric: 'suppressBursts', target: 16, desc: '小队完成 16 次压制射击', reward: 'CP +1' },
    { id: 'teamkill', title: '清剿前沿火力点', metric: 'allyKills', target: 3, desc: 'AI 队友击毙 3 名敌军', reward: 'CP +1' },
    { id: 'recon', title: '让战场透明', metric: 'uavSorties', target: 1, desc: '放飞 1 次侦察无人机', reward: 'CP +1' },
    { id: 'orders', title: '保持指挥顺畅', metric: 'ordersCompleted', target: 2, desc: '完成 2 次小队指令 / 受令', reward: 'CP +1' },
    { id: 'atwork', title: '解除装甲威胁', metric: 'atRockets', target: 1, desc: '反装甲手发射 1 枚火箭', reward: 'CP +1' },
    { id: 'fireteams', title: '班组协同', metric: 'teamOrders', target: 2, desc: '对火力组下达 2 次班组指令', reward: 'CP +1' }
  ];

  function getPersona(slotIdOrDef) {
    if (!slotIdOrDef) return null;
    const id = typeof slotIdOrDef === 'string' ? slotIdOrDef : (slotIdOrDef.id || slotIdOrDef.slotId);
    return PERSONAS[id] || null;
  }

  // Gameplay modifiers derived from persona + doctrine. Cheap; pure scalar math.
  function personaMods(a) {
    const d = ensureDoctrine();
    const m = {
      moveMul: 1, dmgMul: 1, fireRateMul: 1, reloadMul: 1, dmgTakenMul: 1,
      vehicleDmgMul: 1, focusDmgMul: 1, suppressMul: 1, healMul: 1,
      uavCdMul: 1, rocketCdMul: 1, blastMul: 1, reviveMul: 1
    };
    const id = a ? (a.slotId || (a.persona && a.persona.slotId) || '') : '';
    if (G.allies && G.allies.some(x => x && x.alive && !x.downed && x.slotId === 'leader')) m.reloadMul *= 0.92;
    switch (id) {
      case 'heavy': m.suppressMul *= 1.12; m.dmgTakenMul *= 0.96; break;
      case 'at': m.rocketCdMul *= 0.88; m.vehicleDmgMul *= 1.10; break;
      case 'drone': m.uavCdMul *= 0.85; break;
      case 'medic': m.healMul *= 1.15; m.reviveMul *= 1.10; break;
      case 'marksman': m.focusDmgMul *= 1.08; break;
      case 'breacher': m.blastMul *= 1.10; break;
      case 'rifleman1': m.moveMul *= 1.05; break;
      case 'rifleman2': m.reloadMul *= 0.92; break;
      case 'deputy': m.dmgMul *= 1.04; break;
      default: break;
    }
    if (d.roe === 'steady') { m.dmgMul *= 1.06; m.suppressMul *= 1.10; m.fireRateMul *= 0.94; }
    else if (d.roe === 'storm') { m.fireRateMul *= 1.12; m.suppressMul *= 1.15; m.dmgMul *= 0.97; }
    if (d.posture === 'assault') { m.moveMul *= 1.10; m.dmgMul *= 1.05; m.dmgTakenMul *= 1.05; }
    else if (d.posture === 'defensive') { m.moveMul *= 0.95; m.dmgTakenMul *= 0.90; m.suppressMul *= 1.10; }
    // v0.16 作战计划加成
    const pl = (typeof G !== 'undefined' && G.squadPlan) || 'standard';
    if (pl === 'blitz') { m.moveMul *= 1.10; m.dmgMul *= 1.08; m.dmgTakenMul *= 1.08; }
    else if (pl === 'hammer') { m.dmgMul *= 1.06; if (a && (a.team | 0) % 2 === 0) m.dmgMul *= 1.08; }
    else if (pl === 'anvil') { m.dmgTakenMul *= 0.86; m.suppressMul *= 1.12; }
    else if (pl === 'ghost') { m.moveMul *= 1.06; m.uavCdMul *= 0.8; if (a && (a.roleId === 'marksman' || a.roleId === 'breacher')) m.dmgMul *= 1.15; }
    return m;
  }

  // --------------------------------------------------------------------------
  // SquadVoice: personality radio, feed, banter, acknowledgements
  // --------------------------------------------------------------------------
  const SquadVoice = {
    reset() {
      G.squadFeed = [];
      G.squadComboCd = { blitz: 0, bulwark: 0, triage: 0 };
      this._cool = {};
      this._lastImportant = -99;
      this._lastCmd = -99;
      this._lastBanter = -99;
      this._banterT = rand(24, 34);
      this._contactIdx = 0;
      this._banterIdx = 0;
    },
    feed(speaker, text) {
      if (!G.squadFeed) G.squadFeed = [];
      G.squadFeed.push({ t: Math.round(G.runTime || 0), speaker: String(speaker || '小队频道'), text: String(text || '') });
      while (G.squadFeed.length > 24) G.squadFeed.shift();
    },
    speaker(a) {
      if (!a) return '小队频道';
      const tn = a.teamName || (a.team === 0 ? 'A组' : 'B组');
      return `${tn} · ${a.callsign || (a.persona && a.persona.callsign) || a.name}`;
    },
    aliveSlot(slotId) {
      return (G.allies || []).find(a => a.alive && !a.downed && a.slotId === slotId) || null;
    },
    cool(key, sec) {
      const t = G.runTime || 0;
      if (t - (this._cool[key] === undefined ? -99 : this._cool[key]) < sec) return false;
      this._cool[key] = t; return true;
    },
    sayPersona(a, text, ms = 2300, opts = {}) {
      const sp = this.speaker(a);
      this.feed(sp, text);
      if (opts.radio !== false) {
        BP.radio(sp, text, ms);
        if (G.squadStats) G.squadStats.radios = (G.squadStats.radios || 0) + 1;
      }
      if (G.squadStats) G.squadStats.personaLines = (G.squadStats.personaLines || 0) + 1;
    },
    pickVoiceLine(a, kind) {
      const p = a && a.persona; if (!p || !p.voice) return '';
      const arr = p.voice[kind];
      if (!arr || !arr.length) return '';
      return arr[(a.index + (this._cool['v_' + kind] || 0)) % arr.length];
    },
    // Player (commander) issues an order -> a couple of squad members respond in character.
    onCommand(cmd, focus, opts = {}) {
      this._lastCmd = G.runTime || 0; this._lastImportant = G.runTime || 0;
      const alive = (G.allies || []).filter(a => a.alive && !a.downed && a.persona);
      if (!alive.length) return;
      // Prefer the specialist most relevant to the command
      const prefer = cmd === 'drone' ? 'drone' : cmd === 'flank' ? 'rifleman2' : cmd === 'recon' ? 'marksman'
        : cmd === 'hold' ? 'heavy' : cmd === 'retreat' ? 'medic' : cmd === 'focus' ? 'at' : 'rifleman1';
      let first = alive.find(a => a.slotId === prefer) || alive[0];
      if (first.slotId === 'leader' && alive.length > 1) first = alive.find(a => a.slotId !== 'leader') || first;
      const line = this.pickVoiceLine(first, 'ack');
      this._cool['v_ack'] = (this._cool['v_ack'] || 0) + 1;
      if (line) this.sayPersona(first, line, opts.ms || 2200);
      // Second personality quip goes to the feed only (avoid stomping radio).
      if (alive.length > 1) {
        const second = alive[(alive.indexOf(first) + 1 + (alive.length > 2 ? 1 : 0)) % alive.length];
        const l2 = this.pickVoiceLine(second, 'ack');
        if (l2) this.feed(this.speaker(second), l2);
      }
    },
    // AI commander issues an order to the player (member mode)
    onAiOrder(cmdr, o) {
      this._lastImportant = G.runTime || 0;
      const cName = cmdr ? `${cmdr.roleLabel} · ${cmdr.callsign || cmdr.name}` : '队长';
      this.feed(cName, o.radio || o.label || '');
      const dep = this.aliveSlot('deputy'), owl = this.aliveSlot('rifleman2');
      const relay = (cmdr && cmdr.slotId === 'leader') ? dep : owl;
      if (relay && relay.persona) {
        const line = this.pickVoiceLine(relay, 'ack');
        if (line) this.feed(this.speaker(relay) + ' · 转达', line);
      }
    },
    onOrderComplete(ok, cmdr) {
      const cName = cmdr ? `${cmdr.roleLabel} · ${cmdr.callsign || cmdr.name}` : '队长';
      this.feed(cName, ok ? '受令确认，继续下一步。' : '未按令执行，记录在案。');
      const actor = { 0: 'deputy', 1: 'rifleman2' }[Math.floor(Math.random() * 2)];
      const a = this.aliveSlot(actor); if (a && a.persona && this.cool('order_' + actor, 9)) {
        this.feed(this.speaker(a), this.pickVoiceLine(a, ok ? 'ack' : 'banter') || '');
      }
    },
    // Used by SquadTactics when contact begins
    contactCall(threat, clock, dist) {
      const alive = (G.allies || []).filter(a => a.alive && !a.downed && a.persona);
      if (!alive.length) return null;
      const a = alive[(this._contactIdx++) % alive.length];
      const p = a.persona;
      const line = (p.voice.contact && p.voice.contact[(this._contactIdx + a.index) % p.voice.contact.length]) || '接敌！';
      const over = this.aliveSlot('leader') && a.slotId !== 'leader' ? this.aliveSlot('leader') : null;
      const text = `${line.replace(/[。！!]+$/, '')}！${clock} 点方向，${dist} 米，${threat.displayName}！`;
      this.feed(this.speaker(a), text);
      if (G.squadStats) { G.squadStats.radios = (G.squadStats.radios || 0) + 1; G.squadStats.personaLines = (G.squadStats.personaLines || 0) + 1; }
      return { speaker: '小队频道 · ' + a.callsign, ack: text, over };
    },
    onDown(a) {
      const p = a && a.persona; const line = (p && p.voice.down && p.voice.down[0]) || '我中弹了，暂时失去战斗力！';
      this.feed(this.speaker(a), line);
      return line;
    },
    onRevive(a) {
      const p = a && a.persona; const line = (p && p.voice.revive && p.voice.revive[0]) || '已重新投入战斗。';
      this.feed(this.speaker(a), line);
    },
    onKill(ally, target) {
      if (!ally || !ally.persona) return;
      if (!this.cool('kill_' + ally.index, 12)) return;
      const p = ally.persona; const arr = p.voice.kill || []; if (!arr.length) return;
      const line = arr[Math.floor(Math.random() * arr.length)];
      this.feed(this.speaker(ally), `${line}${target ? '（' + target.displayName + '）' : ''}`);
      if (Math.random() < 0.35) BP.toast(`${ally.callsign || ally.name}：${line}`, 'info', 1700);
    },
    update(dt) {
      if (G.mode !== 'playing' || !G.player || G.player.dead) return;
      if (!G.squadFeed) this.reset();
      // Shared cooldown decay for combos
      if (G.squadComboCd) for (const k of Object.keys(G.squadComboCd)) if (G.squadComboCd[k] > 0) G.squadComboCd[k] = Math.max(0, G.squadComboCd[k] - dt);
      this._banterT -= dt; if (this._banterT > 0) return;
      this._banterT = rand(26, 40);
      if (G.runTime - this._lastImportant < 12) return;
      if (G.squadOrder && G.squadOrder.active && G.squadOrder.timeLeft < 9) return;
      const combat = !!(G.squadTactics && G.squadTactics.combat);
      if (combat && Math.random() < 0.55) return; // keep chatter mostly in lulls
      // Prefer a bonded pair exchange if both are alive; otherwise a solo quip.
      const pairStart = this._banterIdx++ % BOND_BANTER.length;
      for (let k = 0; k < BOND_BANTER.length; k++) {
        const b = BOND_BANTER[(pairStart + k) % BOND_BANTER.length];
        const a1 = this.aliveSlot(b.pair[0]), a2 = this.aliveSlot(b.pair[1]);
        if (!a1 || !a2) continue;
        this.feed(this.speaker(a1), b.lines[0]); this.feed(this.speaker(a2), b.lines[1]);
        BP.radio(`${this.speaker(a1)} → ${a2.callsign}`, `${b.lines[0]}  「${b.lines[1]}」`, 3600);
        this._lastImportant = G.runTime; this._lastBanter = G.runTime;
        if (G.squadStats) G.squadStats.banter = (G.squadStats.banter || 0) + 1;
        return;
      }
      const alive = (G.allies || []).filter(a => a.alive && !a.downed && a.persona);
      if (!alive.length) return;
      const a = alive[Math.floor(Math.random() * alive.length)];
      const arr = (a.persona.voice.banter || []); if (!arr.length) return;
      const line = arr[Math.floor(Math.random() * arr.length)];
      this.sayPersona(a, line, 3000);
      this._lastImportant = G.runTime; this._lastBanter = G.runTime;
    },
    feedHTML(n = 4) {
      const rows = (G.squadFeed || []).slice(-n).map(f => `<div class="sf-row"><em>${String(Math.max(0, f.t)).padStart(3, '0')}s</em><b>${esc(f.speaker)}</b><span>${esc(f.text)}</span></div>`).join('');
      return rows || '<div class="sf-empty">频道静默 · 等待接敌或指令</div>';
    }
  };

  // --------------------------------------------------------------------------
  // v0.15 队员分级档案：等级 / 性格底色 / 成长成因 / 执行风格 / 压力反应 / 成长弧线
  // 分级不是战力数值，而是“把谁放在哪个位置、能扛多重的担子”的档案评价：
  // S = 可独立指挥方向的老兵；A = 关键岗位骨干；B = 可靠作战员；C = 有潜力但仍在成型
  // --------------------------------------------------------------------------
  const PERSONA_DEPTH = {
    leader: {
      grade: 'S', rankLabel: '一级军士长 · 指挥评级 S', roleFit: '队长 / 全局指挥',
      nature: '外冷内热的“稳定器”。天生低反应阈值，枪声越密脑子越静；不靠热血鼓舞人，靠每一步判断都兑现承诺赢得信任。',
      origin: '海军陆战队出身，两次远海护航与一次港口反渗透让他带过的兵一个不少地回来了。他见过指挥失误的代价，所以养成了“先算退路、再压上去”的执念。',
      commandStyle: '指令短、节奏稳：先侦察再合围，习惯把最危险的位置留给自己或最能扛的人。不喜欢临场改计划，但一旦改就会立刻给出理由。',
      stressResponse: '高压下语速反而变慢，会反复确认“谁还在、弹药多少”。真正失控时不是吼叫，而是沉默过久——副队长楚澜是唯一敢在这时顶他一句的人。',
      growthArc: '从“什么都自己扛”学会把权限真正下放：当队员临场判断被证明正确时，他会公开承认并记进战报，这让破阵小队从一支精锐班变成能自我修复的作战体系。'
    },
    deputy: {
      grade: 'S', rankLabel: '上尉 · 指挥评级 S（参谋/副指）', roleFit: '副队长 / 接替指挥',
      nature: '克制、缜密、带一点让人放松不下来的幽默。脑子里永远开着三张表：人员状态、弹药余量、时间窗口。',
      origin: '作战参谋转任一线，曾在联合演习中因为一份标错的海图让整个登陆梯队偏航两公里；从那以后她把“核对”刻进本能，海图、口令、弹匣数量都要亲自过一遍。',
      commandStyle: '计划型执行者：先给清晰条件，再给明确授权。她下达的命令通常带数字（几时几分、几个街口、几发弹药），也会给下一位留出容错。',
      stressResponse: '压力越大越像一台精密仪器，会把复杂局面拆成清单逐一处理；真正的弱点是过度承担，容易把别人的生死算成自己的错。',
      growthArc: '从“必须由我算对”到学会相信队员的现场判断，把参谋桌的缜密和突击队的果断融合成自己的指挥风格——顾锋不在时，她能无缝接手全队。'
    },
    heavy: {
      grade: 'A', rankLabel: '三级军士长 · 战斗评级 A+', roleFit: '重武器手 / 压制锚点',
      nature: '沉、实、慢热，像一堵会呼吸的墙。平日话少，讲起家人和面食会突然滔滔不绝；对“被需要”这件事格外敏感。',
      origin: '从小在内河码头扛货，18 岁参军靠的是比别人多一倍的耐力。新兵连投弹第一，却在第一次实弹对抗中因为动作太慢被全排笑过——他把那一课记住了：火力不是快，是到位。',
      commandStyle: '执行时只问三个字“打哪边”。一旦接到压制任务，会像钉子一样钉在位置，除非命令他转移或队友被压制到无法脱身。',
      stressResponse: '扛得住持续火力，扛不住队友在自己眼前倒下；一旦触发会进入“猛打”状态，命中下降但压制力翻倍，需要副队长或队长口令把他拉回来。',
      growthArc: '从“人形掩体”成长为真正懂得火力节奏的重武器手：学会点射、留弹、给队友让射界，也开始主动提醒年轻队员别硬顶。'
    },
    at: {
      grade: 'A', rankLabel: '二级中士 · 战斗评级 A', roleFit: '反装甲手 / 载具猎手',
      nature: '一点就炸的直脾气，嘴欠但心不坏。对“大家伙”有近乎执拗的猎手欲，对磨磨唧唧的流程极度没耐心。',
      origin: '西北戈壁装甲旅出身，当了好几年坦克驾驶员，后来因为一次演习中一炮打穿蓝军指挥车被选进特战。他最清楚坦克背后那几条线从哪断最疼，所以转成猎人。',
      commandStyle: '先打再报告，报告中夹着骂骂咧咧；但该等命令时能忍，尤其是只剩一发火箭的时候。',
      stressResponse: '压力会让他更冲动，容易追着载具残骸往前压；给他一个明确目标或在无线电里叫他“拒马，停”，他立刻刹得住。',
      growthArc: '从只想“敲掉最响的那个”到懂得先保步兵通道：会先打履带、打观瞄、打补给，再挑最重要的那台。'
    },
    drone: {
      grade: 'A', rankLabel: '中士 · 技术评级 A+（电子战专精）', roleFit: '无人机操控手 / 侦察与电子支援',
      nature: '话痨、好奇、手欠。永远在摆弄遥控器或改电池，嘴上停不下来，但眼睛始终盯着屏幕上的小亮点。',
      origin: '航空模型队出身，大学读了一年电子工程就跑去参军。他在新兵营用自制的四轴偷看教官查寝，被罚扫了一个月厕所，也被侦察连直接要走。',
      commandStyle: '执行时先问“给我几分钟”再动手；习惯用坐标和方位说话，也喜欢在频道里实时播报敌人位置，偶尔太啰嗦。',
      stressResponse: '自己中弹会手忙脚乱，但一旦进入操控状态反而异常冷静；最大的软肋是设备被干扰或无人机被击落时会短暂走神。',
      growthArc: '从“把无人机当玩具”到真正成为小队的信息中枢：学会先报最有价值的目标，也学会在无人机打光后拿起步枪站好自己那一班岗。'
    },
    medic: {
      grade: 'A', rankLabel: '中尉（卫生）· 医疗评级 A+', roleFit: '卫生员 / 战地救护',
      nature: '温柔但有底线，天生护犊子。说话轻声细语，战场上却是最敢往火力下钻的人。',
      origin: '军医大学毕业后主动申请下基层，因为她觉得“在帐篷里等伤员”不是她要的。第一次抢救失败后哭了整晚，第二天把所有止血带的位置重新背了一遍。',
      commandStyle: '非战斗指令几乎没人会拒绝她：她说“趴下”，连最暴躁的反装甲手都会趴下。战斗中只下达必要的医疗优先级判断。',
      stressResponse: '面对伤亡会短暂红眼眶，但手不会抖；真正的压力来自“资源不够时先救谁”，这种选择她会记很久。',
      growthArc: '从“想把每个人都救回来”到学会在残酷条件下做出最合理的分诊，同时仍然拒绝把伤员当数字——她是小队人性的最后一道防线。'
    },
    marksman: {
      grade: 'S', rankLabel: '三级军士长 · 射击评级 S', roleFit: '精确射手 / 观察手',
      nature: '冷面、话少、观察力可怕。别人看风景，他看射界、看反光、看哪个窗口比旁边暗半度。',
      origin: '猎户家庭出身，少年时在山里追踪过受伤的野猪。入伍后被选进射击队，却因为“不爱说话”被认为不合群；后来在一次远距离人质事件中一枪打断歹徒的枪绳，才没人再质疑他。',
      commandStyle: '极少主动下命令，一旦开口就是关键判断（风向、距离、威胁顺序）。习惯把观察结果先报给队长，不擅自开火。',
      stressResponse: '越高压越像石头，呼吸会自动放慢；唯一的情绪波动是瞄准镜里看到队友被压制却因为射界/风速无法出枪。',
      growthArc: '从独来独往的“冷面观察手”学会主动分享信息、信任副射手，也开始愿意把射击技巧一点点教给新兵。'
    },
    breacher: {
      grade: 'A', rankLabel: '二级中士 · 突击评级 A', roleFit: '爆破手 / 开路先锋',
      nature: '火爆、直接、行动先于思考。喜欢巨响、喜欢当第一个进门的人，笑起来很大声。',
      origin: '矿工家庭出身，从小跟着父亲摆弄炸药和雷管。参军后去了工兵连，因为一次排爆中手很稳被调入特战；他嘴上说喜欢破坏，实际上每一次装药都算得比谁都细。',
      commandStyle: '最愿意执行“冲进去”的命令，对复杂协同的耐心有限；一旦被指定为开路手，会提前把爆破点、撤离路线用最简短的话说清楚。',
      stressResponse: '高压下反而兴奋，容易冒进、爆粗口；能让他冷静下来的通常是楚澜的数字化倒计时，或者队长一句“破门，等我信号”。',
      growthArc: '从只想着“炸开”到理解“炸得刚刚好”：学会为后续队员留通道、留掩体，也学会在没命令时压住自己的手。'
    },
    rifleman1: {
      grade: 'B', rankLabel: '上等兵 · 战斗评级 B+（潜力 C→A）', roleFit: '步枪手 / 机动支援',
      nature: '阳光、爱笑、不服输，带点年轻人特有的毛躁。总想证明自己不比老兵差，偶尔会因为冲太快挨骂。',
      origin: '体育特长生入伍，体能全连前三。第一次上实弹任务时因为太兴奋差点把弹匣打空，被磐石按着肩膀骂了一顿；他没记仇，转头就缠着鹰眼教他控枪。',
      commandStyle: '执行命令快、接受修正也快；需要更明确的边界感——告诉他“跟在我右后方”比“自由发挥”更有效。',
      stressResponse: '紧张时会话更多、动作更快，容易忽略观察周围；被老兵压一句反而能立刻稳住。',
      growthArc: '从“想当英雄的新兵”慢慢学会看队形、看掩体、看队友的位置，正在长成能独自带一个火力组的人。'
    },
    rifleman2: {
      grade: 'A', rankLabel: '中士 · 战斗评级 A（夜战/渗透）', roleFit: '步枪手 / 渗透与夜战',
      nature: '寡言、慢热、存在感低，但总在你最需要的时候出现在侧翼。习惯独处，对声音和光影变化极敏感。',
      origin: '在边境小城长大，夜里常独自骑车穿过山路。入伍后因夜视与静音行动成绩突出被选进侦察营，参与过两次夜间边境抓捕。他不喜欢说自己做过什么。',
      commandStyle: '很少说话，回复命令常只有“收到”。习惯自己找角度完成任务，偶尔需要队长追问才能拿到他掌握的信息。',
      stressResponse: '高压之下更安静、更精准；但长期睡眠不足和连续的夜战会让他变得过度警觉，甚至把风声当脚步声。',
      growthArc: '从习惯独自行动到愿意把背后交给队友，开始主动用简短句子分享观察，也慢慢成为年轻队员夜里最信任的依靠。'
    }
  };
  for (const k of Object.keys(PERSONAS)) {
    if (PERSONA_DEPTH[k]) Object.assign(PERSONAS[k], PERSONA_DEPTH[k]);
  }

  // --------------------------------------------------------------------------
  // Extra helpers exported to other modules / UI
  // --------------------------------------------------------------------------
  BP.PERSONAS = PERSONAS;
  BP.PERSONA_DEPTH = PERSONA_DEPTH;
  BP.DOCTRINE_DEFS = DOCTRINE_DEFS;
  BP.COMBOS = COMBOS;
  BP.PLANS = PLANS;
  BP.TEAM_ORDERS = TEAM_ORDERS; BP.TACTICAL_ORDERS = TACTICAL_ORDERS;
  BP.DIRECTIVES = DIRECTIVES;
  BP.defaultDoctrine = defaultDoctrine;
  BP.ensureDoctrine = ensureDoctrine;
  BP.doctrineDef = doctrineDef;
  BP.getPersona = getPersona;
  BP.personaMods = personaMods;
  BP.SquadVoice = SquadVoice;
})();