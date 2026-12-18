/* ==========================================================================
   02_weapons.js  Weapon data, 12 attachments, stat resolver, procedural 3D models
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { THREE } = BP;

  const ATTACHMENTS = [
    { id: 'rds', name: 'RDS-2 红点', slot: 'optic', code: 'OPT-01', cost: 1, desc: '单点红点，开镜更快更稳。', mods: { adsFovAdd: -3, spreadAdsMul: 0.86 }, req: null },
    { id: 'holo', name: 'HX 全息', slot: 'optic', code: 'OPT-02', cost: 1, desc: '宽视野全息分划，适合中近距离。', mods: { adsFovAdd: -2, spreadAdsMul: 0.82, adsTimeMul: 1.08 }, req: null },
    { id: 'acog', name: 'ACOG 4×', slot: 'optic', code: 'OPT-03', cost: 1, desc: '4 倍战术镜，远距精准但开镜较慢。', mods: { adsFovAdd: -16, spreadAdsMul: 0.65, adsTimeMul: 1.18 }, req: 'challenge:headshots:5' },
    { id: 'compensator', name: '制退补偿器', slot: 'muzzle', code: 'MZL-01', cost: 1, desc: '压低垂直后坐，枪声略微增大。', mods: { recoilMul: 0.72, noiseMul: 1.05 }, req: null },
    { id: 'suppressor', name: '战术消音器', slot: 'muzzle', code: 'MZL-02', cost: 1, desc: '大幅降低枪声传播，伤害 -6%。', mods: { noiseMul: 0.45, damageMul: 0.94, recoilMul: 0.9, spreadHipMul: 0.95 }, req: 'challenge:kills:15' },
    { id: 'muzzlebrake', name: '双室制退器', slot: 'muzzle', code: 'MZL-03', cost: 1, desc: '显著压低垂直后坐，但横向跳动增加。', mods: { recoilPitchMul: 0.62, recoilYawMul: 1.15, noiseMul: 1.15, spreadHipMul: 1.05 }, req: 'complete:harbor' },
    { id: 'angled', name: '斜角前握把', slot: 'grip', code: 'GRP-01', cost: 1, desc: '提升腰射与举枪速度。', mods: { spreadHipMul: 0.82, adsTimeMul: 0.92 }, req: null },
    { id: 'vertical', name: '垂直握把', slot: 'grip', code: 'GRP-02', cost: 1, desc: '降低整体后坐与开镜散布。', mods: { recoilMul: 0.82, spreadAdsMul: 0.9, moveMul: 0.97 }, req: null },
    { id: 'extended', name: '加长弹匣', slot: 'mag', code: 'MAG-01', cost: 1, desc: '弹匣容量 +35%，换弹稍慢。', mods: { magMul: 1.35, reloadMul: 1.08, moveMul: 0.98 }, req: null },
    { id: 'quickdraw', name: '快拔弹匣', slot: 'mag', code: 'MAG-02', cost: 1, desc: '换弹时间 -22%，腰射散布略增。', mods: { reloadMul: 0.78, spreadHipMul: 1.05, adsTimeMul: 0.93 }, req: null },
    { id: 'light', name: '轻量化枪托', slot: 'stock', code: 'STK-01', cost: 1, desc: '举枪更快、移动更灵活，后坐略增。', mods: { adsTimeMul: 0.88, spreadHipMul: 0.92, recoilMul: 1.08 }, req: null },
    { id: 'heavy', name: '重型稳定枪托', slot: 'stock', code: 'STK-02', cost: 1, desc: '大幅压低后坐与开镜散布，举枪变慢。', mods: { recoilMul: 0.78, spreadAdsMul: 0.88, adsTimeMul: 1.1, moveMul: 0.96 }, req: 'challenge:boss:1' }
  ];
  const ATT_MAP = Object.fromEntries(ATTACHMENTS.map(a => [a.id, a]));
  const ATT_SLOTS = [
    { id: 'optic', label: '瞄具', code: 'OPTICS' },
    { id: 'muzzle', label: '枪口', code: 'MUZZLE' },
    { id: 'grip', label: '握把', code: 'GRIP' },
    { id: 'mag', label: '弹匣', code: 'MAGAZINE' },
    { id: 'stock', label: '枪托', code: 'STOCK' }
  ];

  const WEAPONS = {
    ar: {
      id: 'ar', slot: 'primary', name: 'VK-7「游隼」', short: 'VK-7', cls: '突击步枪', code: 'AR-01', auto: true, bolt: false, pellets: 1,
      dmg: 28, rpm: 600, mag: 30, reserve: 150, reload: 2.15, emptyReload: 2.55, spreadHip: 1.25, spreadAds: 0.18,
      moveSpread: 0.5, recoilPitch: 0.024, recoilYaw: 0.0105, recoilRecover: 7.5, spreadBloom: 2.4, bloomCap: 1.35, adsFov: 54, adsTime: 0.22,
      rangeStart: 34, rangeEnd: 62, minMult: 0.62, pen: 0.25, noise: 36, kick: 0.055, inspectTime: 2.2, zoom: 1,
      color: 0x2a343b, accent: 0x49b7bd, tagline: '均衡可靠的全距离主武器', model: 'ar'
    },
    smg: {
      id: 'smg', slot: 'primary', name: 'Kestrel「雀鹰」', short: 'Kestrel', cls: '冲锋枪', code: 'SMG-02', auto: true, bolt: false, pellets: 1,
      dmg: 18, rpm: 860, mag: 32, reserve: 192, reload: 1.65, emptyReload: 2.0, spreadHip: 1.0, spreadAds: 0.32,
      moveSpread: 0.28, recoilPitch: 0.017, recoilYaw: 0.01, recoilRecover: 9, spreadBloom: 2.0, bloomCap: 1.15, adsFov: 62, adsTime: 0.16,
      rangeStart: 16, rangeEnd: 34, minMult: 0.48, pen: 0.15, noise: 30, kick: 0.032, inspectTime: 1.9, zoom: 1,
      color: 0x20262b, accent: 0xe6a23a, tagline: '高射速、强机动的近战清扫器', model: 'smg'
    },
    shotgun: {
      id: 'shotgun', slot: 'primary', name: 'Mako-12「短吻」', short: 'Mako-12', cls: '霰弹枪', code: 'SG-03', auto: false, bolt: false, pump: true, pellets: 9,
      dmg: 11, rpm: 78, mag: 7, reserve: 42, reload: 2.9, emptyReload: 3.25, spreadHip: 5.6, spreadAds: 4.1,
      moveSpread: 0.4, recoilPitch: 0.085, recoilYaw: 0.028, recoilRecover: 5, spreadBloom: 4.6, bloomCap: 3.2, adsFov: 68, adsTime: 0.24,
      rangeStart: 10, rangeEnd: 24, minMult: 0.16, pen: 0.1, noise: 46, kick: 0.1, inspectTime: 2.3, zoom: 1,
      color: 0x2c2e2b, accent: 0xb7773f, tagline: '室内与拐角的一击清场工具', model: 'shotgun'
    },
    dmr: {
      id: 'dmr', slot: 'primary', name: 'SR-338「苍鹭」', short: 'SR-338', cls: '精确射手步枪', code: 'DMR-04', auto: false, bolt: false, pellets: 1,
      dmg: 48, rpm: 240, mag: 12, reserve: 96, reload: 2.35, emptyReload: 2.72, spreadHip: 2.35, spreadAds: 0.07,
      moveSpread: 0.75, recoilPitch: 0.044, recoilYaw: 0.014, recoilRecover: 6.5, spreadBloom: 2.6, bloomCap: 2.1, adsFov: 38, adsTime: 0.26,
      rangeStart: 55, rangeEnd: 95, minMult: 0.78, pen: 0.5, noise: 42, kick: 0.075, inspectTime: 2.4, zoom: 2,
      color: 0x2c352b, accent: 0x9eaa6b, tagline: '中远距离半自动点杀利器', model: 'dmr'
    },
    sniper: {
      id: 'sniper', slot: 'primary', name: 'Longbow .50「长弓」', short: 'Longbow', cls: '狙击枪', code: 'SR-05', auto: false, bolt: true, pellets: 1,
      dmg: 145, rpm: 46, mag: 5, reserve: 40, reload: 3.1, emptyReload: 3.55, spreadHip: 4.5, spreadAds: 0.012,
      moveSpread: 1.2, recoilPitch: 0.115, recoilYaw: 0.022, recoilRecover: 4.5, spreadBloom: 5.0, bloomCap: 2.8, adsFov: 20, adsTime: 0.34,
      rangeStart: 90, rangeEnd: 140, minMult: 0.85, pen: 0.8, noise: 52, kick: 0.14, inspectTime: 2.8, zoom: 4, scope: true,
      color: 0x171d22, accent: 0x4cd6dc, tagline: '一枪定音的栓动反器材步枪', model: 'sniper'
    },
    lmg: {
      id: 'lmg', slot: 'primary', name: 'Bastion「壁垒」', short: 'Bastion', cls: '轻机枪', code: 'LMG-06', auto: true, bolt: false, pellets: 1,
      dmg: 31, rpm: 560, mag: 80, reserve: 240, reload: 4.4, emptyReload: 5.0, spreadHip: 2.3, spreadAds: 0.35,
      moveSpread: 0.65, recoilPitch: 0.021, recoilYaw: 0.013, recoilRecover: 6, spreadBloom: 2.7, bloomCap: 1.45, adsFov: 52, adsTime: 0.34,
      rangeStart: 42, rangeEnd: 75, minMult: 0.7, pen: 0.45, noise: 44, kick: 0.06, inspectTime: 2.6, zoom: 1, moveMul: 0.86,
      color: 0x292824, accent: 0xf0a72e, tagline: '持续压制与穿透掩体的火力核心', model: 'lmg'
    },
    gl: {
      id: 'gl', slot: 'primary', name: 'Mk-19「铁砧」', short: 'Mk-19', cls: '自动榴弹发射器', code: 'GL-07', auto: true, bolt: false, pellets: 1,
      dmg: 130, rpm: 105, mag: 6, reserve: 24, reload: 3.3, emptyReload: 3.7, spreadHip: 2.6, spreadAds: 0.5,
      moveSpread: 0.8, recoilPitch: 0.052, recoilYaw: 0.018, recoilRecover: 5, spreadBloom: 2.8, bloomCap: 2.2, adsFov: 58, adsTime: 0.3,
      rangeStart: 55, rangeEnd: 80, minMult: 0.75, pen: 0.7, noise: 50, kick: 0.085, inspectTime: 2.6, zoom: 1, moveMul: 0.84,
      special: 'gl', splash: 4.0, speed: 36, gravity: 9,
      color: 0x2f332c, accent: 0xf2a63c, tagline: '曲射面杀伤，专治掩体后的步兵与集群', model: 'gl'
    },
    at: {
      id: 'at', slot: 'primary', name: '拒马 AT-9「破城」', short: 'AT-9', cls: '反坦克火箭', code: 'AT-08', auto: false, bolt: false, pellets: 1,
      dmg: 360, rpm: 32, mag: 1, reserve: 4, reload: 2.9, emptyReload: 3.25, spreadHip: 3.2, spreadAds: 0.15,
      moveSpread: 1.1, recoilPitch: 0.095, recoilYaw: 0.026, recoilRecover: 4, spreadBloom: 3.8, bloomCap: 2.4, adsFov: 38, adsTime: 0.36,
      rangeStart: 90, rangeEnd: 150, minMult: 1, pen: 0.95, noise: 60, kick: 0.17, inspectTime: 2.8, zoom: 2, moveMul: 0.9,
      special: 'rocket', splash: 5.0, speed: 52, gravity: 2.2, vehicleMul: 1.8,
      color: 0x3c4634, accent: 0xff9a3c, tagline: '高穿透破甲弹头，打穿主战坦克的正面与引擎舱', model: 'at'
    },
    swarm: {
      id: 'swarm', slot: 'primary', name: 'SY-12「蜂群」', short: 'SY-12', cls: '无人机蜂群发射器', code: 'UAV-09', auto: false, bolt: false, pellets: 1,
      dmg: 24, rpm: 62, mag: 1, reserve: 2, reload: 4.4, emptyReload: 4.8, spreadHip: 1.3, spreadAds: 0.3,
      moveSpread: 0.4, recoilPitch: 0.02, recoilYaw: 0.008, recoilRecover: 8, spreadBloom: 1.8, bloomCap: 0.9, adsFov: 62, adsTime: 0.28,
      rangeStart: 45, rangeEnd: 75, minMult: 1, pen: 0.34, noise: 18, kick: 0.035, inspectTime: 2.2, zoom: 1,
      special: 'swarm', swarmCount: 6, swarmDmg: 74, swarmRadius: 2.7, speed: 12,
      color: 0x24362f, accent: 0x6ff0a8, tagline: '一次释放 6 架巡飞微无人机，自动分配目标俯冲攻击', model: 'swarm'
    },
    bullpup: {
      id: 'bullpup', slot: 'primary', name: 'QBZ-191「龙骧」', short: 'QBZ-191', cls: '模块化步枪', code: 'AR-10', auto: true, bolt: false, pellets: 1,
      dmg: 31, rpm: 680, mag: 30, reserve: 180, reload: 2.05, emptyReload: 2.45, spreadHip: 1.15, spreadAds: 0.16,
      moveSpread: 0.45, recoilPitch: 0.021, recoilYaw: 0.0092, recoilRecover: 7.8, spreadBloom: 2.2, bloomCap: 1.3, adsFov: 55, adsTime: 0.21,
      rangeStart: 38, rangeEnd: 70, minMult: 0.66, pen: 0.3, noise: 35, kick: 0.05, inspectTime: 2.2, zoom: 1,
      color: 0x28332f, accent: 0x6fe0b0, tagline: 'v0.9 新世代模块化步枪：更高单发伤害与远距保持', model: 'bullpup'
    },
    amr: {
      id: 'amr', slot: 'primary', name: 'QBU-10「穿云」', short: 'QBU-10', cls: '反器材步枪', code: 'AMR-11', auto: false, bolt: false, pellets: 1,
      dmg: 118, rpm: 72, mag: 5, reserve: 30, reload: 2.9, emptyReload: 3.35, spreadHip: 3.4, spreadAds: 0.03,
      moveSpread: 0.95, recoilPitch: 0.078, recoilYaw: 0.02, recoilRecover: 5.5, spreadBloom: 3.4, bloomCap: 2.4, adsFov: 32, adsTime: 0.3,
      rangeStart: 100, rangeEnd: 170, minMult: 0.86, pen: 0.92, noise: 55, kick: 0.115, inspectTime: 2.7, zoom: 2,
      color: 0x2b302c, accent: 0xe7b34a, tagline: 'v0.9 大口径反器材步枪：半自动点杀重装兵、载具与远距目标', model: 'amr'
    },
    manpads: {
      id: 'manpads', slot: 'primary', name: 'QW-2「前卫」便携防空导弹', short: 'QW-2', cls: '便携式防空导弹', code: 'MANPADS-12', auto: false, bolt: false, pellets: 1,
      dmg: 310, rpm: 18, mag: 1, reserve: 3, reload: 3.6, emptyReload: 4.1, spreadHip: 1.2, spreadAds: 0.05,
      moveSpread: 0.7, recoilPitch: 0.05, recoilYaw: 0.015, recoilRecover: 5, spreadBloom: 2.2, bloomCap: 1.4, adsFov: 28, adsTime: 0.36,
      rangeStart: 140, rangeEnd: 260, minMult: 1, pen: 0.9, antiAir: true, noise: 58, kick: 0.12, inspectTime: 2.6, zoom: 2, moveMul: 0.9,
      special: 'manpads', splash: 4.6, speed: 86, gravity: 0,
      color: 0x334034, accent: 0x7ee3ff, tagline: 'v0.15 专打直升机、战机与无人机的红外制导导弹 · 锁定准星内 260m 内的空中目标', model: 'manpads'
    },
    qbs06: {
      id: 'qbs06', slot: 'primary', name: 'QBS-06「潜龙」水下步枪', short: 'QBS-06', cls: '水下步枪', code: 'UW-13', auto: true, bolt: false, pellets: 1,
      dmg: 62, rpm: 320, mag: 20, reserve: 120, reload: 2.3, emptyReload: 2.7, spreadHip: 2.4, spreadAds: 0.85,
      moveSpread: 0.35, recoilPitch: 0.016, recoilYaw: 0.008, recoilRecover: 9, spreadBloom: 1.6, bloomCap: 1.1, adsFov: 60, adsTime: 0.2,
      rangeStart: 14, rangeEnd: 26, minMult: 0.4, pen: 0.38, noise: 20, kick: 0.03, inspectTime: 2.1, zoom: 1, underwater: true,
      color: 0x1f2f33, accent: 0x66e0d0, tagline: 'v0.15 专用水下箭形弹：水下伤害 ×2.4，陆上衰减严重；换弹后可在水中与敌潜水员交战', model: 'qbs06'
    },
    pistol: {
      id: 'pistol', slot: 'sidearm', name: 'P9「袖刺」', short: 'P9', cls: '副武器 · 手枪', code: 'PST-07', auto: false, bolt: false, pellets: 1,
      dmg: 27, rpm: 320, mag: 15, reserve: 90, reload: 1.5, emptyReload: 1.85, spreadHip: 1.3, spreadAds: 0.3,
      moveSpread: 0.3, recoilPitch: 0.034, recoilYaw: 0.011, recoilRecover: 10, spreadBloom: 2.2, bloomCap: 1.5, adsFov: 62, adsTime: 0.15,
      rangeStart: 22, rangeEnd: 45, minMult: 0.55, pen: 0.2, noise: 26, kick: 0.045, inspectTime: 1.8, zoom: 1,
      color: 0x252c31, accent: 0x9aa8b1, tagline: '快速切换的贴身副武器', model: 'pistol'
    }
  };
  const PRIMARY_IDS = ['ar', 'smg', 'shotgun', 'dmr', 'sniper', 'lmg', 'gl', 'at', 'swarm', 'bullpup', 'amr', 'manpads', 'qbs06'];
  const WEAPON_LIST = [...PRIMARY_IDS, 'pistol'].map(id => WEAPONS[id]);

  const PRESETS = [
    { id: 'assault', name: '突击配装', desc: '红点 + 补偿器：均衡、易控，适合正面推进。', atts: { optic: 'rds', muzzle: 'compensator', grip: 'angled', mag: 'extended', stock: 'light' } },
    { id: 'recon', name: '侦察配装', desc: '4× 镜 + 消音器：远距点杀，降低暴露。', atts: { optic: 'acog', muzzle: 'suppressor', grip: 'angled', mag: 'quickdraw', stock: 'light' } },
    { id: 'suppression', name: '压制配装', desc: '全息 + 重型枪托：长点射稳定，适合机枪。', atts: { optic: 'holo', muzzle: 'muzzlebrake', grip: 'vertical', mag: 'extended', stock: 'heavy' } },
    { id: 'antiarmor', name: '反装甲配装', desc: '红点 + 快速弹匣 + 制退器：开镜快、换弹快，适合 AT-9 对抗坦克与蜂群。', atts: { optic: 'rds', muzzle: 'muzzlebrake', grip: 'vertical', mag: 'quickdraw', stock: 'heavy' } }
  ];

  function computeWeaponStats(id, atts) {
    const base = WEAPONS[id];
    const s = { ...base, id, atts: atts || {}, mods: [] };
    s.mag = base.mag; s.reload = base.reload; s.emptyReload = base.emptyReload;
    s.spreadHip = base.spreadHip; s.spreadAds = base.spreadAds; s.spreadAdsMul = 1; s.spreadHipMul = 1;
    s.recoilMul = 1; s.recoilPitchMul = 1; s.recoilYawMul = 1; s.adsFov = base.adsFov;
    s.adsTime = base.adsTime; s.reloadMul = 1; s.adsTimeMul = 1; s.moveMul = base.moveMul || 1; s.damageMul = 1; s.noiseMul = 1;
    const a = atts || {};
    for (const slot of Object.keys(a)) {
      const att = ATT_MAP[a[slot]];
      if (!att) continue;
      const m = att.mods;
      if (m.adsFovAdd !== undefined) s.adsFov += m.adsFovAdd;
      if (m.spreadAdsMul !== undefined) s.spreadAdsMul *= m.spreadAdsMul;
      if (m.spreadHipMul !== undefined) s.spreadHipMul *= m.spreadHipMul;
      if (m.recoilMul !== undefined) s.recoilMul *= m.recoilMul;
      if (m.recoilPitchMul !== undefined) s.recoilPitchMul *= m.recoilPitchMul;
      if (m.recoilYawMul !== undefined) s.recoilYawMul *= m.recoilYawMul;
      if (m.adsTimeMul !== undefined) s.adsTimeMul *= m.adsTimeMul;
      if (m.reloadMul !== undefined) s.reloadMul *= m.reloadMul;
      if (m.moveMul !== undefined) s.moveMul *= m.moveMul;
      if (m.damageMul !== undefined) s.damageMul *= m.damageMul;
      if (m.noiseMul !== undefined) s.noiseMul *= m.noiseMul;
      if (m.magMul !== undefined) s.mag = Math.round(s.mag * m.magMul);
      s.mods.push(att.name);
    }
    s.dmg = +(base.dmg * s.damageMul).toFixed(2);
    s.reload = +(base.reload * s.reloadMul).toFixed(2);
    s.emptyReload = +(base.emptyReload * s.reloadMul).toFixed(2);
    s.spreadHip = +(base.spreadHip * s.spreadHipMul).toFixed(3);
    s.spreadAds = +(base.spreadAds * s.spreadAdsMul).toFixed(3);
    s.recoilPitch = +(base.recoilPitch * s.recoilMul * s.recoilPitchMul).toFixed(5);
    s.recoilYaw = +(base.recoilYaw * s.recoilMul * s.recoilYawMul).toFixed(5);
    // v8: continuous-fire dispersion bloom (degrees of extra cone per shot), capped per weapon
    s.spreadBloom = +(base.spreadBloom * (0.72 + 0.28 * s.spreadAdsMul)).toFixed(3);
    s.bloomCap = +(base.bloomCap * (0.8 + 0.2 * s.recoilMul)).toFixed(2);
    s.adsFov = Math.max(14, Math.round(s.adsFov));
    s.adsTime = +(base.adsTime * s.adsTimeMul).toFixed(3);
    s.noise = Math.round(base.noise * s.noiseMul);
    if (s.mag < 1) s.mag = 1;
    return s;
  }

  function attachmentCost(atts) {
    let c = 0;
    for (const k of Object.keys(atts || {})) if (ATT_MAP[atts[k]]) c += ATT_MAP[atts[k]].cost;
    return c;
  }
  function getAttachment(id) { return ATT_MAP[id] || null; }

  // ---- Procedural weapon meshes -------------------------------------------
  const matCache = new Map();
  function wMat(color, metal = 0.55, rough = 0.42, emissive = 0x000000, ei = 0) {
    const key = `${color}_${metal}_${rough}_${emissive}_${ei}`;
    if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, metalness: Math.min(0.24, metal * 0.34), roughness: Math.max(0.3, rough), emissive, emissiveIntensity: ei }));
    return matCache.get(key);
  }
  function box(g, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
  }
  function cyl(g, rTop, rBot, len, x, y, z, mat, axis = 'z', seg = 10, rx = 0, rz = 0) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, seg), mat);
    if (axis === 'z') m.rotation.x = Math.PI / 2; else if (axis === 'x') m.rotation.z = Math.PI / 2;
    m.position.set(x, y, z); if (rx) m.rotation.x += rx; if (rz) m.rotation.z += rz; g.add(m); return m;
  }
  function ball(g, r, x, y, z, mat, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m;
  }

  // Builds a 3D model pointing toward -Z. Returns group + muzzle/eject hooks.
  function buildWeaponModel(id, atts = {}, opts = {}) {
    const w = WEAPONS[id] || WEAPONS.ar;
    const style = { ar: [0x303b43, 0x53c5cb, 0x171c20, 0x697782], smg: [0x20262b, 0xe8a63a, 0x101417, 0x57616a], shotgun: [0x34352f, 0xc68445, 0x161713, 0x7b5a3b], dmr: [0x303a2f, 0xa5b271, 0x151913, 0x667061], sniper: [0x182026, 0x54d4da, 0x0c1013, 0x50616d], lmg: [0x2d2c28, 0xf0a72e, 0x121210, 0x66645d], gl: [0x2f332c, 0xf2a63c, 0x141613, 0x676a5c], at: [0x3c4634, 0xff9a3c, 0x171a14, 0x6c7564], swarm: [0x24362f, 0x6ff0a8, 0x101915, 0x5f8072], bullpup: [0x28332f, 0x6fe0b0, 0x121715, 0x63746e], amr: [0x2b302c, 0xe7b34a, 0x121412, 0x6f7166], manpads: [0x334034, 0x7ee3ff, 0x131914, 0x617066], qbs06: [0x1f2f33, 0x66e0d0, 0x0d1517, 0x4e6a6e], pistol: [0x262e34, 0xa6b4bd, 0x111518, 0x677782] }[w.model];
    const body = wMat(style[0], 0.62, 0.38), accent = wMat(style[1], 0.45, 0.4), dark = wMat(style[2], 0.25, 0.72), steel = wMat(style[3], 0.85, 0.26);
    const g = new THREE.Group();
    const baseTip = { ar: -0.86, smg: -0.54, shotgun: -0.9, dmr: -1.0, sniper: -1.15, lmg: -0.98, gl: -0.78, at: -1.12, swarm: -0.62, bullpup: -0.9, amr: -1.22, manpads: -0.96, qbs06: -0.86, pistol: -0.34 }[w.model];
    const m = w.model;
    let tipZ = baseTip;

    if (m === 'ar') {
      box(g, 0.125, 0.145, 0.46, 0, 0, 0.02, body); box(g, 0.11, 0.075, 0.43, 0, 0.105, 0.0, dark);
      box(g, 0.105, 0.11, 0.38, 0, 0.005, -0.36, body); box(g, 0.08, 0.028, 0.44, 0, 0.155, -0.15, steel);
      box(g, 0.05, 0.035, 0.5, 0.07, 0.025, -0.32, dark);
      cyl(g, 0.021, 0.021, 0.42, 0, 0.025, -0.71, steel); cyl(g, 0.03, 0.03, 0.12, 0, 0.025, -0.5, dark);
      box(g, 0.1, 0.12, 0.3, 0, 0.01, 0.38, body); box(g, 0.075, 0.09, 0.18, 0, -0.005, 0.59, dark);
      box(g, 0.075, 0.19, 0.095, 0, -0.155, 0.1, dark, -0.28); box(g, 0.06, 0.055, 0.12, 0, -0.08, -0.02, steel);
      box(g, 0.07, 0.2, 0.1, 0, -0.165, -0.085, wMat(0x1a2227, 0.3, 0.55), 0.16);
      box(g, 0.085, 0.035, 0.09, 0, -0.238, -0.055, accent, 0.16);
      box(g, 0.02, 0.02, 0.35, 0.079, 0.075, 0.02, accent);
      box(g, 0.035, 0.05, 0.06, 0, 0.145, 0.29, steel);
    } else if (m === 'bullpup') {
      // QBZ-191 / bullpup modular rifle: thick handguard, long top rail, rear magazine, compact stock
      box(g, 0.12, 0.14, 0.48, 0, 0.0, 0.04, body); box(g, 0.11, 0.07, 0.56, 0, 0.105, -0.05, dark);
      box(g, 0.1, 0.095, 0.4, 0, 0.01, -0.45, body); box(g, 0.082, 0.028, 0.62, 0, 0.15, -0.22, steel);
      for (let k = 0; k < 4; k++) box(g, 0.104, 0.022, 0.055, 0, -0.055, -0.3 - k * 0.085, dark);
      cyl(g, 0.021, 0.021, 0.48, 0, 0.025, -0.82, steel); cyl(g, 0.032, 0.032, 0.14, 0, 0.025, -0.56, dark); cyl(g, 0.03, 0.03, 0.12, 0, 0.025, -1.02, accent);
      box(g, 0.09, 0.11, 0.24, 0, 0.015, 0.36, body); box(g, 0.085, 0.13, 0.06, 0, 0.01, 0.5, dark);
      box(g, 0.07, 0.17, 0.095, 0, -0.145, 0.12, dark, -0.26); box(g, 0.06, 0.05, 0.12, 0, -0.075, -0.02, steel);
      // rear-mounted magazine (bullpup silhouette)
      box(g, 0.072, 0.24, 0.105, 0, -0.17, 0.24, wMat(0x1a2220, 0.3, 0.55), 0.13); box(g, 0.08, 0.035, 0.09, 0, -0.29, 0.22, accent, 0.13);
      box(g, 0.02, 0.02, 0.42, 0.08, 0.07, 0.02, accent); box(g, 0.04, 0.045, 0.07, 0, 0.145, 0.3, steel);
    } else if (m === 'amr') {
      // QBU-10 anti-materiel rifle: massive long receiver, huge muzzle brake, bipod, optic rail, large magazine
      box(g, 0.145, 0.17, 0.62, 0, 0.0, 0.0, body); box(g, 0.12, 0.08, 0.5, 0, 0.125, 0.02, dark);
      box(g, 0.11, 0.12, 0.45, 0, 0.0, -0.52, body); box(g, 0.075, 0.035, 0.82, 0, 0.155, -0.32, steel);
      cyl(g, 0.034, 0.034, 0.92, 0, 0.025, -1.1, steel); cyl(g, 0.052, 0.052, 0.26, 0, 0.025, -1.12, dark);
      box(g, 0.115, 0.09, 0.22, 0, 0.025, -1.38, steel); box(g, 0.09, 0.06, 0.04, 0, 0.025, -1.5, dark);
      box(g, 0.11, 0.13, 0.3, 0, 0.0, 0.42, body); box(g, 0.095, 0.15, 0.07, 0, -0.015, 0.6, dark);
      box(g, 0.075, 0.22, 0.11, 0, -0.16, 0.11, dark, -0.24);
      box(g, 0.085, 0.26, 0.14, 0, -0.19, -0.07, wMat(0x1b1f1c, 0.3, 0.55), 0.1); box(g, 0.098, 0.04, 0.11, 0, -0.325, -0.09, accent, 0.1);
      // folded bipod & carry handle
      box(g, 0.035, 0.035, 0.55, 0.095, -0.09, -0.75, steel, 0.2); box(g, 0.035, 0.035, 0.55, -0.095, -0.09, -0.75, steel, 0.2);
      box(g, 0.04, 0.05, 0.4, 0, 0.2, -0.2, accent); box(g, 0.02, 0.025, 0.5, 0.082, 0.085, 0.05, accent);
    } else if (m === 'manpads') {
      // v0.15 QW-2 man-portable air-defence system: long fibre-glass launch tube, battery/cooling grip, IFF antenna, seeker dome
      cyl(g, 0.09, 0.09, 1.5, 0, 0.03, -0.18, body, 'z', 12);
      cyl(g, 0.115, 0.115, 0.16, 0, 0.03, -0.98, dark, 'z', 12); cyl(g, 0.115, 0.115, 0.2, 0, 0.03, 0.56, dark, 'z', 12);
      // frontal seeker head with transparent IR dome
      cyl(g, 0.085, 0.07, 0.2, 0, 0.03, -1.16, dark, 'z', 12);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.074, 12, 8), new THREE.MeshBasicMaterial({ color: 0x7ee3ff, transparent: true, opacity: 0.55 }));
      dome.position.set(0, 0.03, -1.27); dome.scale.z = 0.75; g.add(dome);
      // grip / trigger / battery pack & cooling unit under tube
      box(g, 0.06, 0.15, 0.08, 0, -0.12, 0.05, dark, -0.25); box(g, 0.09, 0.13, 0.22, 0.11, -0.1, 0.12, body);
      box(g, 0.03, 0.03, 0.07, 0.11, -0.02, 0.12, accent); box(g, 0.07, 0.07, 0.26, -0.12, 0.02, 0.12, dark);
      // flip-up targeting sight + antenna
      box(g, 0.075, 0.075, 0.09, 0.08, 0.13, 0.1, dark); box(g, 0.05, 0.05, 0.02, 0.08, 0.13, 0.055, accent);
      box(g, 0.012, 0.18, 0.012, -0.1, 0.2, 0.2, steel, 0.2); box(g, 0.02, 0.02, 0.42, 0.092, 0.09, -0.3, accent);
      // shoulder rest
      box(g, 0.12, 0.08, 0.08, 0, -0.1, 0.44, dark);
    } else if (m === 'qbs06') {
      // v0.15 QBS-06 underwater rifle: skeletonised long barrel, big straight arrow-dart magazine, open muzzle brake
      box(g, 0.105, 0.13, 0.44, 0, 0.02, 0.02, body); box(g, 0.08, 0.05, 0.4, 0, 0.115, -0.02, dark);
      box(g, 0.085, 0.09, 0.38, 0, 0.02, -0.38, body);
      cyl(g, 0.02, 0.02, 0.78, 0, 0.03, -0.9, steel, 'z', 10); cyl(g, 0.038, 0.038, 0.18, 0, 0.03, -1.22, dark, 'z', 10);
      // muzzle slots
      box(g, 0.055, 0.02, 0.04, 0, 0.07, -1.22, accent); box(g, 0.055, 0.02, 0.04, 0, -0.01, -1.22, accent);
      // long straight 20-round arrow magazine, angled slightly forward
      box(g, 0.07, 0.31, 0.1, 0, -0.2, -0.08, wMat(0x15242a, 0.3, 0.55), 0.08); box(g, 0.082, 0.035, 0.09, 0, -0.355, -0.06, accent, 0.08);
      box(g, 0.05, 0.13, 0.1, 0, -0.11, 0.12, dark, 0.3);
      // folding stock + grip + diving light rail
      box(g, 0.03, 0.035, 0.28, 0.06, 0.03, 0.38, steel); box(g, 0.03, 0.035, 0.28, -0.06, 0.03, 0.38, steel);
      box(g, 0.1, 0.11, 0.07, 0, 0.01, 0.54, dark); box(g, 0.06, 0.05, 0.12, 0.085, 0.09, -0.42, accent);
      box(g, 0.02, 0.02, 0.5, 0.072, 0.065, -0.25, accent);
    } else if (m === 'smg') {
      box(g, 0.105, 0.13, 0.36, 0, 0.01, 0.02, body); box(g, 0.09, 0.055, 0.3, 0, 0.1, -0.02, dark);
      box(g, 0.085, 0.085, 0.2, 0, 0.005, -0.24, body); cyl(g, 0.019, 0.019, 0.23, 0, 0.025, -0.42, steel);
      cyl(g, 0.03, 0.03, 0.1, 0, 0.025, -0.34, dark);
      box(g, 0.05, 0.04, 0.3, 0.055, 0.02, -0.26, dark);
      box(g, 0.055, 0.1, 0.12, 0, -0.09, 0.05, dark, 0.38);
      box(g, 0.06, 0.25, 0.085, 0, -0.17, -0.075, wMat(0x191f23, 0.3, 0.55), 0.2);
      box(g, 0.065, 0.035, 0.085, 0, -0.285, -0.1, accent, 0.2);
      box(g, 0.085, 0.10, 0.2, 0, 0.005, 0.29, body); box(g, 0.035, 0.08, 0.035, 0, 0.0, 0.41, dark);
      box(g, 0.018, 0.022, 0.28, 0.068, 0.07, -0.02, accent);
      // folded stock bars
      box(g, 0.03, 0.025, 0.22, 0.065, 0.03, 0.27, steel);
    } else if (m === 'shotgun') {
      box(g, 0.135, 0.14, 0.36, 0, 0.01, 0.0, body); box(g, 0.125, 0.12, 0.52, 0, 0.02, -0.42, dark);
      cyl(g, 0.032, 0.032, 0.62, 0, 0.065, -0.68, steel); cyl(g, 0.026, 0.026, 0.48, 0, -0.015, -0.62, dark);
      box(g, 0.14, 0.105, 0.27, 0, -0.015, -0.48, wMat(0x71492d, 0.15, 0.65));
      box(g, 0.05, 0.13, 0.36, 0, -0.065, 0.4, wMat(0x71492d, 0.15, 0.65), -0.16);
      box(g, 0.07, 0.2, 0.11, 0, -0.13, 0.12, wMat(0x71492d, 0.15, 0.65), -0.3);
      box(g, 0.06, 0.05, 0.13, 0, -0.07, 0.0, steel); ball(g, 0.022, 0, 0.115, -0.92, accent);
    } else if (m === 'dmr') {
      box(g, 0.12, 0.14, 0.5, 0, 0.0, 0.02, body); box(g, 0.10, 0.09, 0.44, 0, 0.005, -0.43, body);
      box(g, 0.075, 0.028, 0.56, 0, 0.145, -0.08, steel);
      cyl(g, 0.022, 0.022, 0.55, 0, 0.02, -0.92, steel); cyl(g, 0.038, 0.038, 0.19, 0, 0.02, -0.72, dark);
      box(g, 0.09, 0.13, 0.34, 0, 0.0, 0.4, body); box(g, 0.07, 0.15, 0.06, 0, -0.02, 0.58, dark);
      box(g, 0.07, 0.19, 0.1, 0, -0.155, 0.11, dark, -0.24); box(g, 0.07, 0.22, 0.105, 0, -0.17, -0.09, wMat(0x1d241b, 0.3, 0.55), 0.13);
      box(g, 0.08, 0.035, 0.09, 0, -0.255, -0.06, accent, 0.13);
      box(g, 0.022, 0.022, 0.35, 0.075, 0.06, -0.02, accent);
      box(g, 0.06, 0.04, 0.1, 0, 0.11, 0.27, steel);
    } else if (m === 'sniper') {
      box(g, 0.12, 0.14, 0.58, 0, 0.0, 0.0, body); box(g, 0.1, 0.09, 0.5, 0, 0.0, -0.5, body);
      box(g, 0.025, 0.03, 0.75, 0, 0.02, -0.72, steel); cyl(g, 0.024, 0.024, 0.86, 0, 0.02, -1.01, steel);
      cyl(g, 0.045, 0.045, 0.2, 0, 0.02, -0.86, dark); box(g, 0.07, 0.035, 0.26, 0, 0.1, -0.5, accent);
      box(g, 0.095, 0.16, 0.42, 0, -0.005, 0.45, body); box(g, 0.065, 0.17, 0.055, 0, -0.04, 0.68, dark);
      box(g, 0.08, 0.08, 0.22, 0, 0.07, 0.44, dark); box(g, 0.07, 0.19, 0.1, 0, -0.155, 0.12, dark, -0.25);
      box(g, 0.065, 0.16, 0.11, 0, -0.15, -0.1, dark, 0.1);
      box(g, 0.02, 0.02, 0.72, 0.068, 0.065, -0.2, accent);
      // scope mount
      box(g, 0.03, 0.07, 0.045, 0, 0.15, -0.24, steel); box(g, 0.03, 0.07, 0.045, 0, 0.15, 0.1, steel);
    } else if (m === 'lmg') {
      box(g, 0.16, 0.19, 0.56, 0, 0.0, 0.02, body); box(g, 0.13, 0.13, 0.5, 0, 0.01, -0.48, body);
      box(g, 0.11, 0.035, 0.56, 0, 0.165, -0.12, steel);
      cyl(g, 0.035, 0.035, 0.56, 0, 0.03, -0.95, steel); cyl(g, 0.05, 0.05, 0.25, 0, 0.03, -0.72, dark);
      cyl(g, 0.044, 0.044, 0.16, 0, 0.03, -1.08, steel);
      // box magazine
      box(g, 0.17, 0.25, 0.22, 0, -0.2, -0.03, wMat(0x202422, 0.45, 0.5)); box(g, 0.18, 0.055, 0.14, 0, -0.13, -0.03, accent);
      box(g, 0.075, 0.19, 0.1, 0, -0.155, 0.15, dark, -0.24);
      box(g, 0.12, 0.16, 0.32, 0, 0.0, 0.45, body); box(g, 0.085, 0.11, 0.2, 0, 0.02, 0.67, dark);
      // folded bipod
      box(g, 0.03, 0.03, 0.38, 0.07, -0.05, -0.72, steel, 0.25); box(g, 0.03, 0.03, 0.38, -0.07, -0.05, -0.72, steel, 0.25);
      box(g, 0.15, 0.03, 0.05, 0, 0.2, -0.1, dark); box(g, 0.04, 0.05, 0.12, 0, 0.185, -0.28, accent);
    } else if (m === 'gl') {
      // Mk-19 automatic grenade launcher: heavy receiver, cylinder drum, short fat barrel, bipod
      box(g, 0.17, 0.19, 0.52, 0, 0.0, 0.02, body); box(g, 0.13, 0.09, 0.46, 0, 0.14, 0.0, dark);
      box(g, 0.13, 0.13, 0.34, 0, 0.0, -0.34, body);
      cyl(g, 0.185, 0.185, 0.2, 0, -0.04, -0.06, steel, 'z', 14);
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; box(g, 0.075, 0.075, 0.21, Math.cos(a) * 0.13, -0.04 + Math.sin(a) * 0.13, -0.06, dark); }
      cyl(g, 0.085, 0.085, 0.46, 0, 0.015, -0.62, steel, 'z', 12); cyl(g, 0.105, 0.105, 0.1, 0, 0.015, -0.84, dark, 'z', 12);
      box(g, 0.11, 0.1, 0.4, 0.15, -0.02, 0.1, dark);
      box(g, 0.07, 0.19, 0.1, 0, -0.155, 0.12, dark, -0.26); box(g, 0.08, 0.17, 0.3, 0, 0.0, 0.42, body); box(g, 0.09, 0.15, 0.06, 0, -0.02, 0.59, dark);
      box(g, 0.11, 0.04, 0.24, 0, 0.2, -0.04, accent);
      box(g, 0.03, 0.03, 0.42, 0.09, -0.11, -0.56, steel, 0.25); box(g, 0.03, 0.03, 0.42, -0.09, -0.11, -0.56, steel, 0.25);
    } else if (m === 'at') {
      // AT-9 anti-tank rocket launcher: long olive tube, flared ends, warhead cone, thermal sight
      cyl(g, 0.085, 0.085, 1.55, 0, 0.03, -0.18, body, 'z', 12);
      cyl(g, 0.115, 0.085, 0.16, 0, 0.03, -1.02, dark, 'z', 12); cyl(g, 0.115, 0.09, 0.22, 0, 0.03, 0.58, dark, 'z', 12);
      cyl(g, 0.036, 0.02, 0.26, 0, 0.03, -1.24, accent, 'z', 10);
      cyl(g, 0.06, 0.075, 0.2, 0, 0.03, -1.12, accent, 'z', 10);
      box(g, 0.07, 0.11, 0.34, 0.1, 0.1, 0.02, dark); box(g, 0.09, 0.075, 0.16, 0.1, 0.18, 0.02, steel);
      box(g, 0.055, 0.17, 0.09, 0, -0.13, 0.14, dark, -0.3); box(g, 0.055, 0.17, 0.09, 0, -0.13, -0.12, dark, 0.28);
      box(g, 0.05, 0.12, 0.08, 0, -0.11, -0.2, steel); box(g, 0.02, 0.03, 0.56, 0.088, 0.1, -0.36, accent);
      box(g, 0.11, 0.035, 0.07, 0.1, 0.215, 0.09, steel);
    } else if (m === 'swarm') {
      // SY-12 swarm launcher: boxy 3x2 launch cell rack, control screen, folded antennas
      box(g, 0.24, 0.3, 0.5, 0, 0.02, -0.02, body); box(g, 0.2, 0.08, 0.42, 0, 0.2, 0.0, dark);
      for (let ix = -1; ix <= 1; ix++) for (let iy = 0; iy < 2; iy++) {
        const cx = ix * 0.073, cy = -0.02 + iy * 0.13;
        cyl(g, 0.048, 0.048, 0.14, cx, cy, -0.34, dark, 'z', 10);
        cyl(g, 0.03, 0.03, 0.03, cx, cy, -0.42, accent, 'z', 8);
      }
      box(g, 0.03, 0.12, 0.2, 0.15, 0.12, 0.08, dark); box(g, 0.012, 0.085, 0.15, 0.168, 0.125, 0.08, new THREE.MeshBasicMaterial({ color: 0x6ff0a8, transparent: true, opacity: 0.45 }));
      box(g, 0.07, 0.18, 0.1, 0, -0.16, 0.1, dark, -0.25); box(g, 0.075, 0.16, 0.28, 0, 0.0, 0.42, body); box(g, 0.085, 0.13, 0.05, 0, -0.01, 0.58, dark);
      box(g, 0.025, 0.22, 0.025, -0.09, 0.34, 0.16, steel, 0.15); box(g, 0.025, 0.22, 0.025, 0.09, 0.34, 0.16, steel, 0.15);
      box(g, 0.19, 0.04, 0.06, 0, 0.12, -0.26, accent);
    } else if (m === 'pistol') {
      box(g, 0.075, 0.1, 0.33, 0, 0.04, -0.04, body); box(g, 0.065, 0.06, 0.3, 0, 0.11, -0.05, steel);
      box(g, 0.068, 0.22, 0.105, 0, -0.11, 0.05, dark, 0.2); box(g, 0.04, 0.055, 0.085, 0, -0.065, -0.04, steel);
      cyl(g, 0.017, 0.017, 0.1, 0, 0.06, -0.245, steel); box(g, 0.015, 0.07, 0.04, 0, 0.06, -0.24, dark);
      box(g, 0.05, 0.02, 0.075, 0, 0.147, 0.09, accent); box(g, 0.04, 0.02, 0.06, 0, 0.148, -0.17, accent);
      box(g, 0.068, 0.04, 0.08, 0, 0.0, -0.17, steel);
    }

    // Weapon-specific default iron sights (minimal, always present unless optic mounted).
    const hasOptic = atts && atts.optic && ATT_MAP[atts.optic];
    if (!hasOptic && m !== 'pistol' && m !== 'sniper') {
      box(g, 0.018, 0.05, 0.025, 0, 0.175, 0.12, steel); box(g, 0.018, 0.06, 0.025, 0, 0.175, -0.58, steel);
    }

    // ---- Attachment meshes ----
    const topY = 0.19;
    if (atts && atts.optic) {
      const o = atts.optic;
      if (o === 'rds') {
        box(g, 0.095, 0.035, 0.11, 0, topY - 0.015, -0.04, dark); box(g, 0.085, 0.075, 0.03, 0, topY + 0.045, 0.0, dark);
        box(g, 0.022, 0.085, 0.035, 0.043, topY + 0.045, -0.045, dark); box(g, 0.022, 0.085, 0.035, -0.043, topY + 0.045, -0.045, dark);
        box(g, 0.078, 0.055, 0.012, 0, topY + 0.052, -0.06, new THREE.MeshBasicMaterial({ color: 0x6ee7ff, transparent: true, opacity: 0.32 }));
        ball(g, 0.008, 0, topY + 0.052, -0.03, new THREE.MeshBasicMaterial({ color: 0xff4b3e }), 1, 1, 0.3);
      } else if (o === 'holo') {
        box(g, 0.105, 0.04, 0.14, 0, topY - 0.012, -0.04, dark); box(g, 0.11, 0.02, 0.04, 0, topY + 0.105, 0.015, dark);
        box(g, 0.11, 0.02, 0.04, 0, topY + 0.015, 0.015, dark);
        box(g, 0.022, 0.1, 0.04, 0.046, topY + 0.06, 0.015, dark); box(g, 0.022, 0.1, 0.04, -0.046, topY + 0.06, 0.015, dark);
        box(g, 0.085, 0.075, 0.01, 0, topY + 0.06, -0.08, new THREE.MeshBasicMaterial({ color: 0x66e7ff, transparent: true, opacity: 0.28 }));
      } else if (o === 'acog') {
        box(g, 0.065, 0.055, 0.17, 0, topY, -0.06, dark);
        cyl(g, 0.045, 0.045, 0.3, 0, topY + 0.075, -0.05, dark, 'z', 12);
        cyl(g, 0.058, 0.045, 0.09, 0, topY + 0.075, -0.22, steel, 'z', 12); cyl(g, 0.055, 0.04, 0.08, 0, topY + 0.075, 0.12, dark, 'z', 12);
        cyl(g, 0.046, 0.046, 0.012, 0, topY + 0.075, -0.27, new THREE.MeshBasicMaterial({ color: 0x4fd9ff, transparent: true, opacity: 0.4 }), 'z', 14);
      }
    }
    if (atts && atts.muzzle) {
      const mu = atts.muzzle;
      if (mu === 'suppressor') {
        cyl(g, 0.043, 0.043, 0.28, 0, 0.025, baseTip - 0.1, dark, 'z', 12);
        cyl(g, 0.045, 0.045, 0.035, 0, 0.025, baseTip - 0.21, accent, 'z', 12);
        tipZ = baseTip - 0.25;
      } else if (mu === 'compensator') {
        cyl(g, 0.033, 0.033, 0.13, 0, 0.025, baseTip - 0.045, steel, 'z', 10);
        cyl(g, 0.036, 0.036, 0.02, 0, 0.025, baseTip - 0.055, dark, 'z', 10);
        cyl(g, 0.036, 0.036, 0.02, 0, 0.025, baseTip - 0.095, dark, 'z', 10);
        tipZ = baseTip - 0.12;
      } else if (mu === 'muzzlebrake') {
        box(g, 0.085, 0.07, 0.13, 0, 0.025, baseTip - 0.045, steel);
        box(g, 0.095, 0.022, 0.028, 0, 0.025, baseTip - 0.035, dark); box(g, 0.095, 0.022, 0.028, 0, 0.025, baseTip - 0.075, dark);
        tipZ = baseTip - 0.12;
      }
    }
    if (atts && atts.grip && m !== 'pistol') {
      if (atts.grip === 'angled') box(g, 0.07, 0.085, 0.15, 0, -0.085, -0.43, dark, 0.42);
      else box(g, 0.06, 0.16, 0.075, 0, -0.13, -0.43, dark, -0.08);
    }
    if (atts && atts.mag && m !== 'pistol' && m !== 'lmg') {
      if (atts.mag === 'extended') {
        const extra = 0.11;
        box(g, 0.074, 0.31, 0.105, 0, -0.215, -0.095, wMat(0x1a2227, 0.3, 0.55), 0.16);
        box(g, 0.082, 0.03, 0.095, 0, -0.35, -0.11, accent, 0.16);
      } else {
        box(g, 0.085, 0.035, 0.09, 0, -0.115, -0.06, accent, 0.15);
        box(g, 0.02, 0.11, 0.04, 0.05, -0.17, -0.075, accent, 0.15);
      }
    } else if (atts && atts.mag && m === 'lmg') {
      if (atts.mag === 'extended') box(g, 0.19, 0.31, 0.23, 0, -0.24, -0.03, wMat(0x1a1d1b, 0.45, 0.5));
      else box(g, 0.03, 0.18, 0.16, 0.105, -0.17, -0.03, accent);
    }
    if (atts && atts.stock && m !== 'pistol') {
      if (atts.stock === 'heavy') {
        box(g, 0.12, 0.18, 0.34, 0, 0.0, 0.47, body); box(g, 0.13, 0.055, 0.26, 0, 0.06, 0.4, dark);
        box(g, 0.13, 0.15, 0.05, 0, -0.02, 0.63, dark);
      } else {
        box(g, 0.045, 0.05, 0.34, 0.045, 0.03, 0.43, body); box(g, 0.045, 0.05, 0.34, -0.045, 0.03, 0.43, body);
        box(g, 0.115, 0.13, 0.045, 0, 0.02, 0.61, dark);
      }
    }

    const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.025, tipZ - 0.01); g.add(muzzle);
    const eject = new THREE.Object3D(); eject.position.set(0.085, 0.055, 0.0); g.add(eject);
    g.userData.weaponId = id; g.userData.tipZ = tipZ; g.userData.attachmentCount = atts ? Object.keys(atts).filter(k => atts[k]).length : 0;
    return { group: g, muzzle, eject, tipZ };
  }

  // Simplified enemy gun silhouette (points toward +Z in character space).
  function buildPropGun(kind = 'rifle', accentColor = 0xe6a23a) {
    const g = new THREE.Group();
    const dark = wMat(0x12171b, 0.35, 0.55), steel = wMat(0x4a555d, 0.8, 0.32), accent = wMat(accentColor, 0.4, 0.4, 0x000000, 0.2);
    box(g, 0.09, 0.12, 0.65, 0, 0, 0.26, dark); box(g, 0.045, 0.045, 0.46, 0, 0.02, 0.74, steel);
    box(g, 0.07, 0.22, 0.1, 0, -0.14, 0.24, dark, 0.2); box(g, 0.08, 0.14, 0.28, 0, -0.02, -0.2, dark);
    box(g, 0.02, 0.035, 0.32, 0, 0.075, 0.3, accent);
    if (kind === 'sniper' || kind === 'dmr') { cyl(g, 0.045, 0.045, 0.28, 0, 0.15, 0.3, dark, 'z', 10); box(g, 0.035, 0.05, 0.5, 0, 0.02, 0.86, steel); }
    if (kind === 'lmg' || kind === 'boss') { box(g, 0.18, 0.22, 0.2, 0, -0.17, 0.3, dark); cyl(g, 0.055, 0.055, 0.5, 0, 0.02, 0.86, steel, 'z', 10); box(g, 0.16, 0.035, 0.46, 0, 0.1, 0.32, accent); }
    if (kind === 'smg') { g.scale.set(0.9, 0.9, 0.7); }
    return g;
  }

  BP.ATTACHMENTS = ATTACHMENTS; BP.ATT_MAP = ATT_MAP; BP.ATT_SLOTS = ATT_SLOTS; BP.WEAPONS = WEAPONS;
  BP.PRIMARY_IDS = PRIMARY_IDS; BP.WEAPON_LIST = WEAPON_LIST; BP.PRESETS = PRESETS;
  BP.computeWeaponStats = computeWeaponStats; BP.attachmentCost = attachmentCost; BP.getAttachment = getAttachment;
  BP.buildWeaponModel = buildWeaponModel; BP.buildPropGun = buildPropGun; BP.wMat = wMat;
})();