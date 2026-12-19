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
  const ARENA = { bound: 720, altMax: 760, maxWaves: 6 };

  // --------------------------------------------------------------------------
  // R&D tree + fixed squad per-wave composition
  // --------------------------------------------------------------------------
  const RESEARCH = [
    { id: 'j10c', name: '歼-10C「猛龙」设计资料', en: 'J-10C FIGHTER RELEASE', kind: 'aircraft', aircraft: 'j10c', xp: 30, parts: 20, desc: '解锁轻型单发多用途战机：鸭式布局 + DSI 进气道，瞬时盘旋与滚转最灵活，出击成本低。' },
    { id: 'j16', name: '歼-16「潜龙」设计资料', en: 'J-16 STRIKE FIGHTER RELEASE', kind: 'aircraft', aircraft: 'j16', xp: 50, parts: 30, desc: '解锁双座双发重型多用途战机：机体更耐打，备弹与中距弹挂载更多。' },
    { id: 'j35', name: '歼-35「蓝鲨」设计资料', en: 'J-35 NAVAL STEALTH RELEASE', kind: 'aircraft', aircraft: 'j35', xp: 80, parts: 40, desc: '解锁中型隐身舰载战机：RCS 0.04，稳定性与加速优于歼-20，带尾钩与折叠机翼。' },
    { id: 'j20_fcs', name: '飞控增稳软件包', en: 'FLIGHT CONTROL STABILITY SUITE', kind: 'upgrade', xp: 60, parts: 30, desc: '升级电传飞控滤波：所有战机机炮后坐力降低 28%，连射散布更小，弹着更集中。' },
    { id: 'stealth_maint', name: '隐身涂层维护线', en: 'STEALTH COATING MAINTENANCE', kind: 'upgrade', xp: 70, parts: 35, desc: '解锁机库隐身维护：机库整备消耗 -25%，出击时受损后机体耐久损耗降低 30%。' },
    { id: 'wingman', name: '忠诚僚机协同链路', en: 'LOYAL WINGMAN DATALINK', kind: 'upgrade', xp: 90, parts: 45, desc: '为任意战机编配 2 架攻击-11 隐身无人僚机：自动伴飞、护航并协同集火玩家准星附近目标。' },
    { id: 'sat_ew', name: '卫星电子战支援', en: 'SATELLITE ELECTRONIC WARFARE', kind: 'upgrade', xp: 100, parts: 50, desc: '接入低轨电子战卫星：空战中按 R 释放 12 秒宽频压制，瘫痪敌方导弹制导并大幅降低其开火频率（冷却 38 秒）。' },
    { id: 'f47preview', name: 'F-47 六代机技术预览', en: 'F-47 6TH-GEN PREVIEW SHARE', kind: 'aircraft', aircraft: 'f47', xp: 200, parts: 100, desc: '第六代技术预览共享：解锁无尾宽体 + 鸭翼布局的 F-47「幽灵」试验平台（内置 2 架忠诚僚机）。' }
  ];
  const WAVE_DEFS = {
    1: [['fa18e', 'F/A-18E「大黄蜂」', 1, false], ['fa18e', 'F/A-18E「大黄蜂」', 1, false]],
    2: [['f35', 'F-35A「闪电 II」', 1, false], ['f35', 'F-35A「闪电 II」', 1, false], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1, true]],
    3: [['f22', 'F-22A「猛禽」', 1, false], ['f35', 'F-35A「闪电 II」', 1, false], ['f35', 'F-35A「闪电 II」', 1, false], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1, true]],
    4: [['f22', 'F-22A「猛禽」', 1, false], ['f22', 'F-22A「猛禽」', 1, false], ['f35', 'F-35A「闪电 II」', 1, false], ['f35', 'F-35A「闪电 II」', 1, false]],
    5: [['e7', 'E-7A「楔尾」预警机', 0.9, true], ['f22', 'F-22A「猛禽」', 1, false], ['f22', 'F-22A「猛禽」', 1, false], ['f35', 'F-35A「闪电 II」', 1, false], ['f35', 'F-35A「闪电 II」', 1, false]],
    6: [['f47', 'ACE · F-47「幽灵」六代机', 1.35, false], ['f22', 'F-22A「猛禽」', 1, false], ['f22', 'F-22A「猛禽」', 1, false], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1, true], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1, true]]
  };

  function langCode() { try { const q = new URLSearchParams(location.search).get('lang'); if (q) return q; } catch (e) { } return (G.lang || (G.settings && G.settings.lang) || 'zh'); }
  function isEn() { return langCode() === 'en'; }
  function tt(zh, en) { return isEn() ? en : zh; }

  // --------------------------------------------------------------------------
  // AirWar state
  // --------------------------------------------------------------------------
  const AirWar = {
    active: false, ending: false, time: 0, wave: 0, waveState: 'idle', waveT: 0, waveTotal: 0, waveKilled: 0,
    kills: 0, score: 0, contacts: [], wingmen: [], ewT: 0, ewCd: 0, landedOnce: false, aircraftId: 'j20',
    damageTaken: 0, _lastToastT: -99, _warnT: -99, _waveStartHp: 0,
    resetRuntime() {
      this.active = false; this.ending = false; this.time = 0; this.wave = 0; this.waveState = 'idle'; this.waveT = 0; this.waveTotal = 0; this.waveKilled = 0;
      this.kills = 0; this.score = 0; this.contacts = []; this.wingmen = []; this.ewT = 0; this.ewCd = 0; this.landedOnce = false; this.damageTaken = 0;
    },
    ensureSave() {
      if (!G.save) return null;
      if (!G.save.airwing) G.save.airwing = BP.defaultAirwing ? BP.defaultAirwing() : { xp: 0, parts: 35, kills: 0, sorties: 0, wins: 0, bestWave: 0, score: 0, selected: 'j20', researched: {}, hull: {}, wingmen: 0, ewUses: 0, f47PreviewSeen: false };
      const aw = G.save.airwing;
      aw.researched = aw.researched || {}; aw.hull = aw.hull || {}; aw.xp = aw.xp || 0; aw.parts = aw.parts == null ? 35 : aw.parts;
      for (const id of Object.keys(BP.AIRCRAFT)) if (aw.hull[id] == null) aw.hull[id] = 100;
      if (!aw.selected || !BP.AIRCRAFT[aw.selected]) aw.selected = 'j20';
      return aw;
    },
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
    wingmanCount(id) {
      const A = BP.AIRCRAFT[id] || BP.AIRCRAFT.j20;
      return (A.builtinWingmen || 0) + (this.hasWingmanLink() ? 2 : 0);
    },
    // ---- R&D & hangar maintenance ----
    research(itemId) {
      const aw = this.ensureSave(); const item = RESEARCH.find(r => r.id === itemId);
      if (!aw || !item) return { ok: false, reason: '未知研发项目' };
      if (aw.researched[itemId]) return { ok: false, reason: '已完成研发' };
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
    repairCost(id) { return Math.max(4, Math.ceil((100 - this.hullOf(id)) * (this.isResearched('stealth_maint') ? 0.375 : 0.5))); },
    repair(id) {
      const aw = this.ensureSave(); if (!aw) return { ok: false, reason: '无存档' };
      const hull = this.hullOf(id); if (hull >= 100) return { ok: false, reason: '机库整备度已满，无需维修' };
      const cost = this.repairCost(id);
      if (aw.parts < cost) return { ok: false, reason: `航空零件不足：维修需要 ${cost}，当前 ${aw.parts}` };
      aw.parts -= cost; aw.hull[id] = 100; BP.saveNow && BP.saveNow();
      return { ok: true, cost };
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
      // make sure campaign state is cleared
      try { if (BP.VehicleSys && BP.VehicleSys.current) BP.VehicleSys.forceExit(G.player, true); } catch (e) { }
      try { BP.Director.reset(); } catch (e) { }
      try { BP.hideOverlay && BP.hideOverlay(); } catch (e) { }
      this.resetRuntime();
      this.active = true; this.ending = false; this.aircraftId = aircraftId; this.waveState = 'ready'; this.waveT = 0; this.wave = 0;
      G.airWarActive = true; G.airWar = true; G.timeScale = 1; G.pausedFrom = null; G.runTime = 0;
      G.playerIsLeader = false;
      G.result = null; G.mission = null; G.missionDef = { id: 'airwar', num: 'AW', name: '制空权 · AIR SUPREMACY', en: 'AIR SUPREMACY', openWorld: false };
      G.deployMission = 'airwar'; G.deployInsertion = 0;
      // fixed airbase + runway life: park the selected jet at the runway threshold
      const V = BP.VehicleSys;
      const jet = V.addVehicle('jet', { x: BP.RUNWAY.x, z: BP.RUNWAY.zStart - 0.6, yaw: BP.RUNWAY.yaw, aircraft: aircraftId });
      const hull = this.hullOf(aircraftId);
      jet._awHpMul = 14; // airwar durability scale: ~6 BVR hits or sustained cannon damage before loss
      jet.maxHp = Math.round(A.hp * jet._awHpMul * (0.72 + 0.28 * hull / 100)); jet.hp = jet.maxHp; jet._awInitHp = jet.maxHp;
      jet.wingmanCd = 0;
      let p = G.player;
      if (!p) { try { p = G.player = new BP.Player(); } catch (e) { console.warn('make player failed', e); } }
      if (!p) return { ok: false, reason: '玩家初始化失败' };
      if (!p.weapon) {
        // cold boot straight into the Airwing hub: build a minimal pilot loadout so the in-vehicle controller has a runtime
        try {
          p.spawn({ primary: 'ar', primary2: 'smg', sidearmAtts: {}, atts: {}, operator: 'assault', playerSlot: 0, isLeader: false, playerRoleId: 'pilot', playerRoleLabel: '飞行员', extraStims: 0, supports: [] },
            { x: BP.RUNWAY.x, z: BP.RUNWAY.zStart - 0.6, yaw: BP.RUNWAY.yaw }, 'assault');
        } catch (e) { console.warn('pilot spawn failed', e); }
      }
      p.dead = false; p.hp = Math.max(p.hp || 100, 85); p.onGround = true; p.inVehicle = false;
      p.pos.set(jet.pos.x, jet.pos.y, jet.pos.z);
      try { V.enter(p, jet); } catch (e) { console.warn('enter jet failed', e); }
      // spawn wingmen
      const wc = this.wingmanCount(aircraftId);
      for (let i = 0; i < wc; i++) this.spawnWingman(i, wc, jet);
      // staging
      try { if (BP.Director) { BP.Director.stage = { title: '制空权 · 跑道滑跑起飞', type: 'airwar', detail: '' }; BP.Director.stageActive = false; BP.Director.prompt = ''; BP.Director.detail = ''; BP.Director.progress = 0; } } catch (e) { }
      G.stats = G.stats || {};
      G.stats.airKills = G.stats.airKills || 0; G.stats._cicIntro = true;
      try {
        if (BP.startPlaying) BP.startPlaying();
      } catch (e) { console.warn('startPlaying', e); }
      try { G.mode = 'playing'; G.timeScale = 1; BP.hideOverlay && BP.hideOverlay(); BP.setHudVisible && BP.setHudVisible(true); if (BP.showLockPrompt) BP.showLockPrompt(false); } catch (e) { }
      try { if (BP.requestLock) BP.requestLock(); } catch (e) { }
      BP.toast && BP.toast(`${A.name} 跑道就绪 · 拨轮/引擎预热完成 · 按 W 加满油门沿跑道滑跑，达到 ${Math.round(A.takeoff * 3.6)}km/h 后抬高机头起飞`, 'good', 5200);
      BP.radio && BP.radio('AEGIS-7 TOWER', `塔台：${A.short} 已获准使用 AEGIS 跑道，起飞后向 3 号空域爬升，第一波敌机 ${Math.round(A.cruise * 3.6)} km/h 级编队正在接近。`, 4600);
      return { ok: true, aircraftId };
    },
    spawnWingman(i, total, jet) {
      const A = BP.Aircraft;
      let m; try { m = BP.AircraftModels.make('gj11'); } catch (e) { return; }
      const scene = G.world && G.world.scene; if (!scene) return;
      m.root.position.set(jet.pos.x + (i === 0 ? -12 : 12), jet.pos.y + 5, jet.pos.z - 8);
      scene.add(m.root);
      const w = { id: 'wm' + i, root: m.root, pos: m.root.position, yaw: jet.yaw, alive: true, hp: 260, maxHp: 260, cd: 1.4 + i * 0.9, side: i === 0 ? -1 : 1, slot: i, tgt: null, resupplyT: 0 };
      this.wingmen.push(w);
    },
    clearWingmen() {
      for (const w of this.wingmen) { if (w.root && w.root.parent) w.root.parent.remove(w.root); }
      this.wingmen = [];
    },
    clearEnemies() {
      for (const e of (G.enemies || [])) { try { e.dispose && e.dispose(); } catch (er) { } if (e.shadow && e.shadow.parent) e.shadow.parent.remove(e.shadow); }
      if (G.enemies) G.enemies.length = 0;
      for (const r of (G.rockets || [])) if (r.mesh && r.mesh.parent) r.mesh.parent.remove(r.mesh);
      if (G.rockets) G.rockets.length = 0;
      for (const g of (G.projectiles || [])) if (g.mesh && g.mesh.parent) g.mesh.parent.remove(g.mesh);
      if (G.projectiles) G.projectiles.length = 0;
      this.contacts = [];
    },
    spawnWave(n) {
      this.wave = n; this.waveState = 'active'; this.waveT = 0; this.waveKilled = 0; this.waveTotal = 0;
      const comp = WAVE_DEFS[n] || WAVE_DEFS[ARENA.maxWaves];
      const p = G.player; const pj = p && p.vehicleRef && p.vehicleRef.type === 'jet' ? p.vehicleRef : null;
      const hpMul = 1.0 + 0.10 * (n - 1);
      const baseAng = -Math.PI / 2 + (n % 2 ? 0.25 : -0.25); // mostly north of the runway / harbor so takeoff roll meets the fight
      for (let i = 0; i < comp.length; i++) {
        const [acId, name, hpM, isDrone] = comp[i];
        const ang = baseAng + (i - (comp.length - 1) / 2) * 0.37 + rand(-0.07, 0.07);
        const R = 470 + (i % 3) * 46 + rand(-20, 20);
        let x = (pj ? pj.pos.x * 0.35 : 0) + Math.cos(ang) * R * 0.62;
        let z = -160 + Math.sin(ang) * R * 0.62;
        x = clamp(x, -520, 520); z = clamp(z, -620, 260);
        const y = acId === 'e7' ? 170 : 95 + (i % 4) * 18 + rand(-8, 8);
        const e = this.spawnAirUnit(acId, x, y, z, { name, hpMul: hpMul * hpM, wave: n, isDrone });
        if (e) this.waveTotal++;
      }
      // stage & banner
      try {
        const D = BP.Director; if (D) { D.stage = { title: `制空权 · 第 ${n}/${ARENA.maxWaves} 波 · ${tt('拦截西方联合航空队', 'INTERCEPT WESTERN AIR WING')}`, type: 'airwar' }; D.stageActive = false; D.progress = 0; D.prompt = ''; D.detail = ''; }
      } catch (er) { }
      const desc = { 1: 'F/A-18E 双机编队', 2: 'F-35A 隐身双机 + MQ-28 无人僚机', 3: 'F-22A + F-35A 混编 + 无人僚机', 4: 'F-22A 双机 + F-35A 双机', 5: 'E-7A 预警机 + 4 架隐身战机（先打预警机可削弱敌方引导）', 6: 'ACE F-47 六代机 + F-22A 双机 + MQ-28 双机' }[n] || '';
      BP.toast && BP.toast(`第 ${n}/${ARENA.maxWaves} 波来袭 · ${desc}`, 'danger', 3400);
      BP.radio && BP.radio('AEGIS-7 CIC', `空情通报：第 ${n} 波敌机进入 3 号空域，共 ${this.waveTotal} 架。${n === 5 ? '优先击落 E-7A 预警机，切断其空情引导！' : n === 6 ? '探测到六代机信号——F-47 领队进入战场！' : '保持能量机动，先手 PL-15 锁定。'}`, 4200);
      try { AudioSys.radio && AudioSys.radio(); } catch (er) { }
    },
    spawnAirUnit(acId, x, y, z, opts) {
      const AC = BP.AIRCRAFT[acId]; if (!AC || !BP.Director || !BP.Enemy) return null;
      opts = opts || {};
      const hpMul = opts.hpMul || 1;
      const e = BP.Director.spawnEnemy('jet', x, z, { y, name: opts.name || AC.name, yaw: 0, alerted: true });
      if (!e) return null;
      // swap primitive mesh for the high-fidelity procedural model
      let m = null; try { m = BP.AircraftModels.make(acId); } catch (er) { }
      if (m) {
        if (e.group && e.group.parent) e.group.parent.remove(e.group);
        e.group = m.root; e.body = m.body; e.rotors = []; e.hitMeshes = [];
        for (const mesh of m.meshes) { mesh.userData.entity = e; mesh.userData.zone = 'chest'; e.hitMeshes.push(mesh); }
        if (G.world && G.world.scene) G.world.scene.add(e.group);
        e.group.position.copy(e.pos);
      }
      const hp = Math.round(AC.hp * (1.0 + 0.10 * ((opts.wave || 1) - 1)) * hpMul * (opts.hpMul ? 1 : 1) * 2.0);
      e.maxHp = hp; e.hp = hp;
      e.def = Object.assign({}, e.def, { name: opts.name || AC.name, hp, armor: AC.armor, armorClass: 'air', jet: true, fly: true, speed: AC.cruise, score: AC.hp, stealth: AC.faction === 'west' && (AC.rcs || 1) < 0.15 });
      e.displayName = opts.name || AC.name; e.ac = AC; e.isJet = true; e.isUCAV = false; e.isHeli = false;
      e.reaction = 0.8; e.missileCd = rand(5.5, 8.5); e.cannonT = 0.5; e._awCounted = false;
      e._aw = {
        acId, name: opts.name || AC.name, speed: AC.cruise * (AC.id === 'e7' ? 0.75 : 1.12) * (AC.id === 'mq28' ? 1.16 : 1) * (AC.faction === 'west' ? 1.04 : 1),
        dir: Math.random() < 0.5 ? -1 : 1, seed: rand(0, 6.28), orbitAng: Math.atan2(e.pos.z - (G.player.pos.z), e.pos.x - (G.player.pos.x)), orbitInit: true,
        altOff: (AC.id === 'e7' ? 20 : rand(-16, 22)), roll: 0, prevYaw: 0, flareCd: rand(2, 5), gunCd: 0, missileCd: rand(4.8, 7.8),
        homeX: -60 - (Math.random() < 0.5 ? 200 : -150), homeZ: -260 + rand(-60, 60), t: rand(0, 6.28), isAwacs: AC.id === 'e7', missileAmmo: 14, score: Math.round(AC.hp * (AC.gen >= 6 ? 2.0 : 1.0)), boss: AC.id === 'f47'
      };
      e.update = function (dt) { AirWar.enemyAI(this, dt); };
      e.orbitDir = e._aw.dir;
      e._vx = 0; e._vz = 0; e.moving = true;
      this.contacts.push(e);
      return e;
    },
    enemyAI(e, dt) {
      const aw = e._aw; if (!aw) return;
      const AC = e.ac || BP.AIRCRAFT.j20; const p = G.player;
      if (!e.alive) {
        // spinning wreck trail
        e.deathT = (e.deathT || 0) + dt;
        e.pos.y = Math.max(0.8, e.pos.y - (7 + Math.min(e.deathT, 6) * 9) * dt);
        e.pos.x += (e._vx || 0) * dt * 0.45; e.pos.z += (e._vz || 0) * dt * 0.45;
        if (e.group) { e.group.position.copy(e.pos); e.group.rotation.z += dt * 3.6; e.group.rotation.x += dt * 1.1; }
        if (e.deathT < 3.4 && Math.random() < dt * 24) { try { FX.flash({ x: e.pos.x, y: e.pos.y, z: e.pos.z }, 95, 0.24, 0xff8a3c); FX.sparkBurst({ x: e.pos.x, y: e.pos.y, z: e.pos.z }, { x: 0, y: 1, z: 0 }, 5, 0xffb05a, 8, 0.08, 4, 0.5); } catch (er) { } }
        return;
      }
      e.reaction = Math.max(0, (e.reaction || 0) - dt); // reaction countdown (Enemy.update is overridden in AirWar)
      const v = p ? p.vehicleRef : null; const hasJet = !!(v && v.type === 'jet' && v.alive && p && !p.dead);
      // EW jamming weakens enemy sensors and missile cadence
      const jammed = this.ewT > 0;
      const px = hasJet ? v.pos.x : (p ? p.pos.x : 0), py = hasJet ? v.pos.y : 60, pz = hasJet ? v.pos.z : 0;
      const dx = px - e.pos.x, dy = py - e.pos.y, dz = pz - e.pos.z; const dist = Math.hypot(dx, dy, dz) || 1;
      // desired waypoint
      let tx, ty, tz;
      if (aw.isAwacs) {
        aw.t += dt; const a = aw.seed + aw.t * 0.08;
        tx = aw.homeX + Math.cos(a) * 190; tz = aw.homeZ + Math.sin(a) * 95; ty = 165 + Math.sin(aw.t * 0.25) * 8;
      } else if (!hasJet) {
        // player on foot / no jet: orbit the harbor at safe altitude until player takes off
        aw.orbitAng += aw.dir * dt * 0.18;
        tx = -26 + Math.cos(aw.orbitAng) * 260; tz = -140 + Math.sin(aw.orbitAng) * 170; ty = 120 + Math.sin(aw.t || 0) * 8;
      } else {
        // adaptive combat orbit: if player has EW active or is very fast, fight more defensively
        const wantR = AC.id === 'mq28' ? 118 : (aw.boss ? 135 : 120);
        aw.orbitAng += aw.dir * dt * (dist < 72 ? 1.05 : (jammed ? 0.32 : 0.56));
        if (Math.random() < dt * 0.06) aw.dir *= -1;
        tx = px + Math.cos(aw.orbitAng) * wantR; tz = pz + Math.sin(aw.orbitAng) * wantR;
        ty = clamp(py + aw.altOff + Math.sin(G.runTime * 0.35 + aw.seed) * 9, 52, 360);
        if (dist < 52) { // overshoot & extend
          tx = e.pos.x + Math.sin(e.yaw) * 105; tz = e.pos.z + Math.cos(e.yaw) * 105; ty = clamp(e.pos.y + 8, 60, 360);
        }
        // arena steering
        if (Math.abs(tx) > ARENA.bound - 60) tx = -tx * 0.25; if (Math.abs(tz) > ARENA.bound - 60) tz = -tz * 0.25;
      }
      const wantYaw = Math.atan2(tx - e.pos.x, tz - e.pos.z);
      const turn = clamp((AC.turn || 2.4) * 0.78, 1.15, 2.35) * (aw.boss ? 1.12 : 1);
      e.yaw = angleLerp(e.yaw, wantYaw, 1 - Math.exp(-turn * dt));
      const spd = aw.speed * (aw.isAwacs ? 0.9 : (dist > 300 ? 1.14 : dist < 120 ? 0.92 : 1.02)) * (jammed ? 0.86 : 1);
      e.pos.x = clamp(e.pos.x + Math.sin(e.yaw) * spd * dt, -ARENA.bound, ARENA.bound);
      e.pos.z = clamp(e.pos.z + Math.cos(e.yaw) * spd * dt, -ARENA.bound, ARENA.bound);
      e.pos.y = clamp(damp(e.pos.y, ty, 0.9, dt), 46, 390);
      const dyaw = normAngle(e.yaw - aw.prevYaw) / Math.max(dt, 0.008); aw.prevYaw = e.yaw;
      aw.roll = damp(aw.roll, clamp(dyaw * 0.55, -0.95, 0.95), 3.2, dt);
      if (e.group) { e.group.position.copy(e.pos); e.group.rotation.order = 'YXZ'; e.group.rotation.set(clamp((ty - e.pos.y) * 0.012, -0.22, 0.22), e.yaw, aw.roll); e.group.visible = true; }
      e.moving = true; e.state = 'combat';
      if (!hasJet || aw.isAwacs) return;
      // --- enemy stealth flares vs incoming missiles ---
      aw.flareCd -= dt;
      if (AC.faction === 'west' && (AC.rcs || 1) < 0.2 && aw.flareCd <= 0) {
        let threat = null;
        for (const r of (G.rockets || [])) {
          if (r.owner !== 'player' || !r.homing || r.life <= 0 || r.target !== e) continue;
          const dd = Math.hypot(r.pos.x - e.pos.x, r.pos.y - e.pos.y, r.pos.z - e.pos.z);
          // no-escape zone: too close to break lock; otherwise flare with probability by generation
          const ne = AC.gen >= 6 ? 52 : 70;
          if (dd > ne && dd < 150) { threat = r; break; }
        }
        if (threat) {
          aw.flareCd = AC.gen >= 6 ? 8.5 : 10.5;
          const chance = AC.gen >= 6 ? 0.38 : (AC.id === 'mq28' ? 0.5 : 0.58);
          if (Math.random() < chance) {
            let broken = 0;
            for (const r of (G.rockets || [])) {
              if (r.owner !== 'player' || !r.homing || r.target !== e) continue;
              if (Math.hypot(r.pos.x - e.pos.x, r.pos.y - e.pos.y, r.pos.z - e.pos.z) < 170) { r.homing = false; r.lostLock = true; broken++; }
            }
            try { FX.flash(e.pos, 140, 0.22, 0xfff0b8); FX.sparkBurst(e.pos, { x: 0, y: 1, z: 0 }, 26, 0xffe2a0, 14, 0.12, 9, 0.85); } catch (er) { }
            if (broken && G.runTime - this._lastToastT > 4.5) { this._lastToastT = G.runTime; BP.toast && BP.toast(`${e.displayName} 释放干扰弹！导弹丢失锁定 — 切 Q 近距弹或机炮追尾`, 'warn', 2400); }
          }
        }
      }
      // --- enemy weapons ---
      aw.missileCd -= dt; aw.gunCd -= dt;
      const dmgMul = 0.78 + 0.055 * this.wave;
      if (dist < 360 && aw.missileCd <= 0 && e.reaction <= 0 && aw.missileAmmo > 0) {
        aw.missileCd = rand(4.6, 7.4) * (AC.id === 'mq28' ? 1.5 : 1) * (jammed ? 2.6 : 1);
        aw.missileAmmo--;
        const m = { x: e.pos.x + Math.sin(e.yaw) * 6 + Math.cos(e.yaw) * 2.1, y: e.pos.y - 0.2, z: e.pos.z + Math.cos(e.yaw) * 6 - Math.sin(e.yaw) * 2.1 };
        const lead = dist / 68 * 0.42; if (!jammed) { }
        let pxp = px + (v.velX || 0) * lead, pyp = py + (v.velY || 0) * lead, pzp = pz + (v.velZ || 0) * lead;
        if (jammed) { pxp += rand(-18, 18); pyp += rand(-8, 8); pzp += rand(-18, 18); }
        let mx = pxp - m.x, my = pyp - m.y, mz = pzp - m.z; const ml = Math.hypot(mx, my, mz) || 1; mx /= ml; my /= ml; mz /= ml;
        const mspd = AC.id === 'f47' ? 78 : 66;
        BP.Director.fireRocket(m, { x: mx * mspd, y: my * mspd, z: mz * mspd }, { kind: 'jet', owner: 'enemy', dmg: (AC.id === 'f47' ? 1100 : AC.id === 'mq28' ? 450 : 820) * dmgMul, radius: 4.0, pen: 0.5, gravity: 0.2, speed: mspd, homing: true, target: hasJet ? v : null, turnRate: (AC.id === 'f47' ? 0.98 : AC.id === 'f22' ? 0.86 : 0.72) * (jammed ? 0.28 : 1), life: 14, fuse: 14, vehicleMul: 1, weapon: { name: AC.short + ' 空空导弹', pen: 0.5, antiAir: true } });
        try { FX.flash(m, 55, 0.08, 0xffa25c); const sp = AudioSys.spatial(e.pos); AudioSys.enemyShot && AudioSys.enemyShot('jet', sp.pan, sp.dist); } catch (er) { }
        if (G.runTime - this._warnT > 3.2) { this._warnT = G.runTime; BP.toast && BP.toast(`${e.displayName} 发射空空导弹！按 C 放干扰弹并大过载规避${jammed ? '（卫星电子战已削弱其制导）' : ''}`, 'danger', 2300); }
      }
      if (dist < 86 && aw.gunCd <= 0 && e.reaction <= 0 && !jammed) {
        const fw = { x: Math.sin(e.yaw), y: 0, z: Math.cos(e.yaw) };
        const dot = (dx * fw.x + dz * fw.z) / (Math.hypot(dx, dz) || 1);
        if (dot > 0.80) {
          aw.gunCd = 0.16;
          const m = { x: e.pos.x + fw.x * 5.4, y: e.pos.y - 0.05, z: e.pos.z + fw.z * 5.4 };
          const dmg = (AC.id === 'f47' ? 26 : AC.id === 'f22' ? 22 : 18) * (0.85 + 0.06 * this.wave);
          try { e.damagePlayerBullet(dmg, 0.042, m, 'jet'); } catch (er) { }
          try { const sp = AudioSys.spatial(e.pos); if (Math.random() < 0.4) AudioSys.enemyShot && AudioSys.enemyShot('jet', sp.pan, sp.dist); } catch (er) { }
        }
      }
    },
    onJetTick() { },
    onLanded(v, p) {
      if (!this.active || !v || !v.aircraft) return;
      // rearm/repair on landing at the fixed airbase (still costs time and lets enemies close in)
      const A = v.aircraft;
      v.hp = Math.min(v.maxHp, v.hp + v.maxHp * 0.42);
      v.ammo = A.gun ? A.gun.ammo : v.ammo; v.reloadT = 0;
      v.secAmmo = A.bvr ? A.bvr.count : v.secAmmo; v.secondaryCd = 0;
      v.wvrAmmo = A.wvr ? A.wvr.count : v.wvrAmmo; v.wvrCd = 0;
      v.flares = A.flares; v.flareCd = 0; v.recoilP = 0; v.recoilY = 0; v.stabPenalty = 0;
      this.landedOnce = true;
      BP.toast && BP.toast(`AEGIS 机库快速整备完成 · 机体 +42% · 机炮/导弹/干扰弹已补满 · 按 W 可再次起飞`, 'good', 3600);
      if (this.wingmen.length) for (const w of this.wingmen) { w.alive = true; w.hp = w.maxHp; w.pos.set(v.pos.x + w.side * 14, v.pos.y + 4, v.pos.z - 8); }
      this.ewCd = Math.max(0, this.ewCd - 8);
    },
    updateWingmen(dt, jet) {
      if (!this.wingmen.length) return;
      const scene = G.world && G.world.scene;
      for (const w of this.wingmen) {
        if (!w.alive) { w.root.visible = false; continue; }
        w.root.visible = true;
        // formation slot behind & to the side of the player's jet; on the ground they hover off the runway edge
        const onGround = !!(jet && (jet.airState === 'ground' || jet.airState === 'rollout'));
        const fx = Math.sin(jet ? jet.yaw : 0), fz = Math.cos(jet ? jet.yaw : 0);
        const rx = Math.cos(jet ? jet.yaw : 0), rz = -Math.sin(jet ? jet.yaw : 0);
        const tx = onGround ? (jet ? jet.pos.x : -26) + w.side * 14 : ((jet ? jet.pos.x : -26) - fx * 24 + rx * w.side * 15);
        const tz = onGround ? (jet ? jet.pos.z : -40) + 14 : ((jet ? jet.pos.z : -30) - fz * 24 + rz * w.side * 15);
        const ty = onGround ? 12 : (jet ? jet.pos.y : 70) + 5.5;
        w.pos.x = damp(w.pos.x, tx, 1.4, dt); w.pos.z = damp(w.pos.z, tz, 1.4, dt); w.pos.y = damp(w.pos.y, ty, 1.5, dt);
        const vx = tx - w.pos.x, vz = tz - w.pos.z;
        const targetYaw = (Math.abs(vx) + Math.abs(vz) > 1.5) ? Math.atan2(vx, vz) : (jet ? jet.yaw : 0);
        w.yaw = angleLerp(w.yaw, targetYaw, 1 - Math.exp(-3.5 * dt));
        w.root.position.copy(w.pos); w.root.rotation.order = 'YXZ'; w.root.rotation.set(0, w.yaw, clamp(normAngle(targetYaw - w.yaw) * 1.4, -0.5, 0.5));
        // engage the nearest target to the player's aim line (within 420m)
        w.cd -= dt;
        if (w.cd <= 0 && this.active && this.contacts.length) {
          let best = null, bs = 1e9; const pv = G.player && G.player.vehicleRef;
          const yaw = pv ? pv.yaw : 0;
          for (const e of this.contacts) {
            if (!e.alive) continue;
            const d = Math.hypot(e.pos.x - w.pos.x, e.pos.y - w.pos.y, e.pos.z - w.pos.z);
            if (d > 430 || d < 16) continue;
            let sc = d; if (e._aw && e._aw.boss) sc *= 0.6; if (e._aw && e._aw.isAwacs) sc *= 0.45;
            if (sc < bs) { bs = sc; best = e; }
          }
          if (best) {
            w.cd = rand(2.7, 3.6);
            const m = { x: w.pos.x, y: w.pos.y - 0.1, z: w.pos.z };
            const d = Math.hypot(best.pos.x - w.pos.x, best.pos.y - w.pos.y, best.pos.z - w.pos.z) || 1;
            const spd = 96, lead = d / spd * 0.5;
            let mx = best.pos.x + (best._vx || 0) * lead - m.x, my = best.pos.y + 0.2 - m.y, mz = best.pos.z + (best._vz || 0) * lead - m.z; const ml = Math.hypot(mx, my, mz) || 1;
            BP.Director.fireRocket(m, { x: mx / ml * spd, y: my / ml * spd, z: mz / ml * spd }, { kind: 'wingman', owner: 'player', dmg: 215, radius: 4.8, pen: 0.6, gravity: 0.1, speed: spd, homing: true, target: best, turnRate: 3.1, life: 7.5, vehicleMul: 1, extraDmg: 70, weapon: { name: '攻击-11 僚机 · 空空导弹', pen: 0.6, antiAir: true } });
            try { FX.flash(m, 42, 0.07, 0x9fdcff); } catch (er) { }
          } else w.cd = 0.8;
        }
      }
    },
    hudExtra(v, p) {
      const aw = this.ensureSave() || {};
      const alive = this.contacts.filter(e => e.alive).length;
      const total = this.waveTotal;
      const wTxt = this.waveState === 'ready' ? `等待起飞 · 第 1 波将在升空后进入` : this.waveState === 'active' ? `第 ${this.wave}/${ARENA.maxWaves} 波 · 剩余敌机 <b style="color:#ff8a76">${alive}/${total}</b> · 得分 <b>${this.score}</b>` : this.waveState === 'clear' ? `第 ${this.wave} 波已清空 · 下一波 ${Math.max(0, 3.2 - this.waveT).toFixed(1)}s 后进入` : '';
      let extra = `<span style="color:#f0ad2f">制空权 AIR SUPREMACY</span> · ${wTxt} · 僚机 ${this.wingmen.filter(w => w.alive).length}/${this.wingmen.length}`;
      if (this.hasSatEW()) extra += ` · 卫星电子战 [R] <b style="color:${this.ewT > 0 ? '#63ff9a' : this.ewCd > 0 ? '#9fb2b8' : '#f0ad2f'}">${this.ewT > 0 ? '压制中 ' + this.ewT.toFixed(1) + 's' : this.ewCd > 0 ? '冷却 ' + this.ewCd.toFixed(1) + 's' : '就绪'}</b>`;
      if (this.contacts.some(e => e.alive && e._aw && e._aw.isAwacs)) extra += ' · <b style="color:#ff8a76">⚠ 敌 E-7A 预警机在空（优先击落）</b>';
      return `<span style="font-size:11px">${extra}</span>`;
    },
    update(dt) {
      if (!this.active || this.ending) return;
      const p = G.player, v = p && p.vehicleRef;
      if (!p) return;
      this.time += dt;
      // cooldowns
      this.ewCd = Math.max(0, this.ewCd - dt); this.ewT = Math.max(0, this.ewT - dt);
      // satellite EW (R)
      if (this.hasSatEW() && BP.Input && BP.Input.justKeys && BP.Input.justKeys.has('KeyR') && v && v.type === 'jet') {
        BP.Input.justKeys.delete('KeyR');
        if (this.ewCd <= 0) {
          this.ewCd = 38; this.ewT = 12;
          let broken = 0;
          for (const r of (G.rockets || [])) {
            if (r.owner === 'enemy' && r.homing) { r.homing = false; r.lostLock = true; r._ew = true; broken++; }
          }
          for (const e of this.contacts) if (e.alive && e._aw) { e._aw.missileCd = Math.max(e._aw.missileCd, 8.5); e._ewJammed = true; e.aimCharge = 0; }
          const awS = this.ensureSave(); if (awS) awS.ewUses = (awS.ewUses || 0) + 1;
          BP.toast && BP.toast(`卫星电子战启动 · 宽频压制 12s · 敌方雷达/导弹制导瘫痪${broken ? ' · 已摆脱 ' + broken + ' 枚来袭导弹' : ''}`, 'good', 3200);
          BP.radio && BP.radio('ORBITAL EW', '天基电子战平台：宽频噪声注入已覆盖 3 号空域，敌机数据链与导弹导引头失效。', 3200);
          try { AudioSys.radio && AudioSys.radio(); FX.flash({ x: v.pos.x, y: v.pos.y, z: v.pos.z }, 180, 0.3, 0x63e5ea); } catch (er) { }
        } else BP.toast && BP.toast(`卫星电子战冷却中 ${this.ewCd.toFixed(1)}s`, 'warn', 1200);
      }
      if (this.ewT <= 0) { /* clear jam flags lazily */ if (this._wasJammed) { this._wasJammed = false; for (const e of this.contacts) e._ewJammed = false; } } else this._wasJammed = true;
      // wingmen follow & engage
      const jet = v && v.type === 'jet' && v.alive ? v : null;
      this.updateWingmen(dt, jet);
      // count kills
      let aliveCount = 0, aliveAwacs = false;
      for (const e of this.contacts) {
        if (e.alive) { aliveCount++; if (e._aw && e._aw.isAwacs) aliveAwacs = true; }
        else if (!e._awCounted) {
          e._awCounted = true; this.kills++; this.waveKilled++;
          const gain = e._aw ? e._aw.score : 500; this.score += gain;
          const playerKill = e.lastHitInfo && (e.lastHitInfo.byPlayer || e.lastHitInfo.source === 'player');
          try { BP.uiKillFeed && BP.uiKillFeed(e.displayName, e.lastHitInfo && e.lastHitInfo.weaponName || '空对空导弹', false, playerKill ? 'weapon' : 'ally'); } catch (er) { }
          if (e._aw && e._aw.isAwacs) { BP.toast && BP.toast('E-7A 预警机击落！敌方空情引导中断，后续波次增援延迟', 'good', 3400); BP.radio && BP.radio('AEGIS-7 CIC', '干得漂亮！E-7A 预警机已击落，敌机数据链失去空中节点。', 3000); this.score += 800; }
          else if (e._aw && e._aw.boss) { BP.toast && BP.toast('ACE F-47 六代机击落！西方联合航空队失去领队', 'good', 3600); this.score += 1200; }
          else { BP.toast && BP.toast(`${e.displayName} 击落 · +${gain} 分`, 'good', 1900); }
          try { AudioSys.objective && AudioSys.objective(); } catch (er) { }
        }
      }
      if (aliveAwacs) for (const e of this.contacts) if (e.alive) e._awacsJam = true;
      // wave state machine
      if (this.waveState === 'ready') {
        this.waveT += dt;
        if ((jet && jet.airState === 'air') || this.waveT > 10) this.spawnWave(1);
      } else if (this.waveState === 'active') {
        if (aliveCount === 0 && this.waveTotal > 0) {
          this.waveState = 'clear'; this.waveT = 0;
          const bonus = 300 * this.wave + (jet ? Math.round(jet.hp / Math.max(1, jet.maxHp) * 200) : 0);
          this.score += bonus;
          BP.toast && BP.toast(`第 ${this.wave} 波清空 · 波次奖励 +${bonus} 分`, 'good', 2600);
          if (this.wave >= ARENA.maxWaves) { this.waveState = 'winwait'; this.waveT = 0; }
        }
      } else if (this.waveState === 'clear') {
        this.waveT += dt;
        if (this.waveT > 3.2) this.spawnWave(this.wave + 1);
      } else if (this.waveState === 'winwait') {
        this.waveT += dt;
        if (this.waveT > 2.0) { this.finish(true, 'win'); return; }
      }
      // objectives feed (HUD uses Director.stage/progress)
      try {
        const D = BP.Director;
        if (D) {
          if (this.waveState === 'ready') { D.stage.title = '制空权 · 跑道滑跑起飞'; D.detail = `W 加满油门，达到 ${Math.round((jet ? jet.aircraft.takeoff : 30) * 3.6)} km/h 后抬高机头离地；起飞后首波敌机进入`; D.prompt = 'AEGIS-7 跑道 · 滑跑中'; D.progress = clamp((jet ? (jet.speedCur || 0) / (jet.aircraft.takeoff || 30) : 0), 0, 1); }
          else if (this.waveState === 'active') {
            D.stage.title = `制空权 · 第 ${this.wave}/${ARENA.maxWaves} 波`; D.detail = `剩余敌机 ${aliveCount} / ${this.waveTotal} · 僚机 ${this.wingmen.filter(w => w.alive).length} 架 · 右键 ${jet ? jet.aircraft.bvr.name : ''} · Q ${jet ? jet.aircraft.wvr.name : ''} · 左键机炮 · C 干扰弹${this.hasSatEW() ? ' · R 卫星电子战' : ''}`;
            D.prompt = jet && jet.airState === 'ground' ? '降落整备完成 · 按 W 再次起飞' : (aliveAwacs ? '优先击落 E-7A 预警机' : (jet && jet.lockWarn ? '⚠ 导弹告警 · 按 C 放干扰弹机动规避' : '保持能量 · 咬尾或超视距先手'));
            D.progress = this.waveTotal ? clamp(this.waveKilled / this.waveTotal, 0, 1) : 0;
          } else if (this.waveState === 'clear') { D.stage.title = `制空权 · 第 ${this.wave} 波清空`; D.detail = '空域暂时净空，下一波正在接近…按 F 可进入自动降落整备'; D.prompt = '保持警戒'; D.progress = 1; }
          else if (this.waveState === 'winwait') { D.stage.title = '制空权 · 任务完成'; D.detail = '全部 6 波敌机已击落，正在汇总战报…'; D.prompt = ''; D.progress = 1; }
        }
      } catch (er) { }
      // player / jet death checks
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
      const wavesCleared = win ? ARENA.maxWaves : Math.max(0, this.wave - 1) + (this.waveState === 'clear' || this.waveState === 'winwait' ? 1 : 0);
      // rewards
      const score = Math.max(0, Math.round(this.score));
      const xpGain = Math.round(score / 38 + (win ? 140 : 0) + wavesCleared * 12);
      const partsGain = Math.round(score / 130 + (win ? 28 : 6) + wavesCleared * 3);
      aw.xp = (aw.xp || 0) + xpGain; aw.parts = (aw.parts || 0) + partsGain;
      aw.kills = (aw.kills || 0) + this.kills; aw.sorties = (aw.sorties || 0) + 1; if (win) aw.wins = (aw.wins || 0) + 1;
      aw.bestWave = Math.max(aw.bestWave || 0, wavesCleared); aw.score = Math.max(aw.score || 0, score);
      // airframe wear: durability persists between sorties until repaired in hangar
      const prevHull = aw.hull[this.aircraftId] == null ? 100 : aw.hull[this.aircraftId];
      let wear = win ? Math.round(6 + (1 - hpFrac) * 40) : (reason === 'abort' ? 12 : Math.round(26 + (1 - hpFrac) * 22));
      if (this.isResearched('stealth_maint')) wear = Math.round(wear * 0.7);
      aw.hull[this.aircraftId] = clamp(Math.round(prevHull - wear), 12, 100);
      try { BP.saveNow && BP.saveNow(); } catch (e) { }
      // cleanup simulation
      this.active = false; this.ending = false;
      G.airWarActive = false; G.airWar = false;
      this.clearWingmen(); this.clearEnemies();
      try { if (p && p.vehicleRef && BP.VehicleSys) BP.VehicleSys.forceExit(p, true); } catch (e) { }
      try { BP.VehicleSys && BP.VehicleSys.clear && BP.VehicleSys.clear(); } catch (e) { }
      try { BP.Director.reset(); } catch (e) { }
      try { BP.Bases && BP.Bases.hideBanner && BP.Bases.hideBanner(); } catch (e) { }
      try { if (G.rockets) G.rockets.length = 0; if (G.smokes) G.smokes.length = 0; } catch (e) { }
      // park the player safely at the AEGIS apron for the results background
      try { if (p) { p.dead = false; p.vehicleRef = null; p.onGround = true; p.hp = Math.max(60, p.hp); p.pos.set(-31, (BP.spawnFloorAt ? BP.spawnFloorAt(-31, -27) : 0.05) + 0.02, -27); p.vel.set(0, 0, 0); p.yaw = Math.PI; p.pitch = 0.02; if (p.viewRoot) p.viewRoot.visible = true; if (p.updateCamera) p.updateCamera(0.016, true); } } catch (e) { }
      try { BP.setHudVisible && BP.setHudVisible(false); } catch (e) { }
      try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { }
      try { BP.Input && BP.Input.clear && BP.Input.clear(); } catch (e) { }
      try { const t = document.getElementById('toast'); if (t) t.className = 'toast'; const rd = document.getElementById('radio'); if (rd) rd.classList.remove('show'); const kf = document.getElementById('killfeed'); if (kf) kf.innerHTML = ''; const dl = document.getElementById('dmgLayer'); if (dl) dl.innerHTML = ''; } catch (e) { }
      G.missionDef = null; G.mode = 'results'; G._suppressBaseToastUntil = performance.now() + 5000;
      // rating
      const totalScoreRef = 11000 + (1 - hpFrac) * 8000;
      const rating = win ? ((hpFrac >= 0.55 && score >= 14000) ? 'S' : (hpFrac >= 0.25 ? 'A' : 'B')) : (wavesCleared >= 4 ? 'B' : wavesCleared >= 2 ? 'C' : 'D');
      const result = {
        win, reason, aircraftId: this.aircraftId, aircraftName: A.name, aircraftEn: A.en, kills: this.kills, wavesCleared, wavesTotal: ARENA.maxWaves, score, time: this.time,
        xpGain, partsGain, hullBefore: prevHull, hullAfter: aw.hull[this.aircraftId], hullWear: wear, rating, hpFrac, wingmenUsed: this.wingmanCount(this.aircraftId),
        xpTotal: aw.xp, partsTotal: aw.parts, nextAircraft: A.id, repairedCost: this.repairCost(this.aircraftId), satEW: this.hasSatEW(), stabilityKit: this.hasFlightStabilityUpgrade()
      };
      this.lastResult = result; G.airWarResult = result;
      if (BP.showAirWarResult) BP.showAirWarResult(result); else this.renderResult(result);
      return result;
    },
    abort() { if (this.active) { this.active = false; this.ending = false; G.airWarActive = false; G.airWar = false; this.clearWingmen(); this.clearEnemies(); } },
    // QA helpers (headless verification)
    qaStart(id) { return this.start(id || 'j20'); },
    qaSkipTakeoff() {
      const p = G.player, v = p && p.vehicleRef; if (!v || v.type !== 'jet') return false;
      v.airState = 'air'; v.pos.set(-26, 140, -180); v.yaw = Math.PI; p.yaw = 0; v.speedCur = v.aircraft.cruise; v.velX = 0; v.velZ = -v.speedCur; v.velY = 0; v.throttle = 0.5; p.pitch = 0; this.waveT = 99; return true;
    },
    qaSpawnWave(n) { if (this.active) { this.clearEnemies(); this.spawnWave(n); return true; } return false; },
    qaKillAll() { for (const e of this.contacts) if (e.alive) { try { e.takeDamage(999999, 'chest', { sourceType: 'player', weapon: { name: 'QA', pen: 0.9, antiAir: true } }); } catch (er) { } } return this.contacts.length; },
    qaState() {
      return { active: this.active, wave: this.wave, waveState: this.waveState, waveKilled: this.waveKilled, waveTotal: this.waveTotal, kills: this.kills, score: this.score, contactsAlive: this.contacts.filter(e => e.alive).length,
        wingmen: this.wingmen.length, wingmenAlive: this.wingmen.filter(w => w.alive).length, ewT: this.ewT, ewCd: this.ewCd, time: this.time,
        jet: G.player && G.player.vehicleRef && G.player.vehicleRef.type === 'jet' ? { airState: G.player.vehicleRef.airState, spd: G.player.vehicleRef.speedCur, pos: G.player.vehicleRef.pos.toArray(), hp: G.player.vehicleRef.hp, ammo: G.player.vehicleRef.ammo, bvr: G.player.vehicleRef.secAmmo, wvr: G.player.vehicleRef.wvrAmmo } : null };
    },
    renderResult(res) {
      const r = res; const ok = r.win; const col = ok ? '#63ff9a' : '#ff7a62';
      const rows = [
        [tt('出击机型', 'AIRCRAFT'), `${r.aircraftName} <small>${r.aircraftEn}</small>`],
        [tt('击落敌机', 'KILLS'), `${r.kills} ${tt('架', 'aircraft')}`],
        [tt('完成波次', 'WAVES CLEARED'), `${r.wavesCleared} / ${r.wavesTotal}`],
        [tt('空战得分', 'SCORE'), `${r.score}`],
        [tt('滞空时间', 'SORTIE TIME'), BP.fmtTime ? BP.fmtTime(r.time) : r.time.toFixed(0) + 's'],
        [tt('忠诚僚机', 'LOYAL WINGMEN'), `${r.wingmenUsed} ${tt('架', 'UCAV')}`],
        [tt('机体耐久', 'AIRFRAME HULL'), `${r.hullBefore}% → <b style="color:${r.hullAfter < 55 ? '#ffb35c' : '#63e5ea'}">${r.hullAfter}%</b> <small>(-${r.hullWear}%)</small>`],
        [tt('研发资源', 'R&D RESOURCES'), `<b style="color:#63e5ea">+${r.xpGain} XP</b> · <b style="color:#f0ad2f">+${r.partsGain} ${tt('航空零件', 'AIRFRAME PARTS')}</b>`]
      ];
      const html = `<div class="aw-result" style="max-width:760px;margin:0 auto;font-family:inherit;color:#eaf6f8">
        <style>${AW_CSS}</style>
        <div class="aw-res-head"><div><div class="aw-kicker">${tt('空战结算 // AIR SUPREMACY AFTER-ACTION', 'AIR SUPREMACY // AFTER-ACTION REPORT')}</div>
          <h2 style="color:${col}">${ok ? tt('制空权达成 · 空域已净空', 'AIR SUPERIORITY ACHIEVED') : (r.reason === 'abort' ? tt('任务中止 · 已返航', 'SORTIE ABORTED') : tt('出击失利 · 战机未能返航', 'SORTIE LOST'))}</h2>
          <p>${ok ? tt('六波西方联合航空队全部击落，AEGIS-7 上空恢复净空。', 'All six Western Air Wing waves splashed. AEGIS-7 airspace is clear.') : (r.reason === 'abort' ? tt('已安全返航，部分战果计入档案。', 'Returned safely. Partial results saved.') : tt('战机损毁。机库可维修并重新整备后再战。', 'Airframe lost. Repair and rearm in the hangar, then fly again.'))}</p></div>
          <div class="aw-grade g-${r.rating}">${r.rating}</div></div>
        <div class="aw-res-grid">${rows.map(x => `<div class="aw-res-row"><span>${x[0]}</span><b>${x[1]}</b></div>`).join('')}</div>
        <div class="aw-res-res"><span>${tt('空战经验池', 'AIRWING XP POOL')} <b>${r.xpTotal}</b></span><span>${tt('航空零件库', 'AIRFRAME PARTS')} <b>${r.partsTotal}</b></span><span>${tt('研发/维修入口', 'R&D / HANGAR')}：${tt('行动中心 › 制空权', 'HUB › AIRWING')}</span></div>
        <div class="aw-res-actions">
          <button class="aw-btn primary" data-action="airwar-again" data-aircraft="${esc(r.aircraftId)}">${tt('再次出击', 'FLY AGAIN')} →</button>
          <button class="aw-btn" data-action="hub-tab" data-tab="airwing">${tt('制空权机库 / 研发 / 维修', 'HANGAR · R&D · REPAIR')}</button>
          <button class="aw-btn" data-action="airwar-menu">${tt('返回主菜单', 'MAIN MENU')}</button>
        </div></div>`;
      // Wrap inside overlay shell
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
          const tag = !own ? `<span class="aw-tag lock">${a.aiOnly ? 'AI' : tt('敌方', 'HOSTILE')}</span>` : (!un ? `<span class="aw-tag lock">${tt('未研发', 'LOCKED')}</span>` : (isSel ? `<span class="aw-tag sel">${tt('已选中', 'SELECTED')}</span>` : `<span class="aw-tag">${tt('可用', 'READY')}</span>`));
          return `<div class="aw-jet own ${isSel ? 'sel' : ''} ${un ? '' : 'locked'}" ${own && un ? `data-action="airwar-select" data-aircraft="${a.id}"` : ''}>
            <div class="aw-jet-b"><b>${esc(a.name)}${a.gen >= 6 ? ' <span class="aw-tag ace">6TH GEN</span>' : ''}</b><em>${esc(a.en)} · ${esc(a.short)}</em><small>${esc(a.role)}</small>
              <div style="display:flex;gap:10px;margin-top:4px;align-items:center"><span style="font-size:9px;color:#7f949b">速</span>${statPips(speedPips(a))}<span style="font-size:9px;color:#7f949b">隐</span>${statPips(stealthPips(a))}<span style="font-size:9px;color:#7f949b">火</span>${statPips(firePips(a))}</div></div>
            ${tag}</div>`;
        }).join('')}</div>`;
    }).join('')}</div>`;
  }
  function selectedHTML(aw) {
    const id = aw.selected || 'j20'; const A = BP.AIRCRAFT[id] || BP.AIRCRAFT.j20; const hull = AirWar.hullOf(id);
    const cost = AirWar.repairCost(id); const lockedHull = hull < 15;
    const gun = A.gun || {}, bvr = A.bvr || {}, wvr = A.wvr || {};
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
        <div class="aw-note">${tt('固定流程：停机坪登机 → 沿 AEGIS 跑道滑跑 → 达到离地速度后抬头离地 → 空战 → 按 F 进入 ILS 自动进近降落 → 机库整备/维修 → 研发新机型。', 'Fixed flow: apron → runway ground roll → rotate at Vr → air combat → F for ILS approach & landing → hangar repair/rearm → R&D.')}</div>
      </div>
      <div>
        <table class="aw-tbl">
          <tr><td>${tt('极速 / MIL / 加力', 'CRUISE / MIL / AB')}</td><td><b>${A.cruise} / ${A.mil} / ${A.ab} m/s</b> · ${tt('离地速度', 'Vr')} <b>${Math.round(A.takeoff * 3.6)} km/h</b></td></tr>
          <tr><td>${tt('机动 / 滚转 / 稳定', 'TURN / ROLL / STAB')}</td><td><b>${A.turn} rad/s · ${A.roll} rad/s · ${Math.round(A.stability * 100)}%</b></td></tr>
          <tr><td>${tt('机炮 / 后坐力 / 恢复', 'GUN / RECOIL / RECOVER')}</td><td><b>${esc(gun.name || '—')}</b> · ${gun.ammo || 0}${tt('发', 'rds')} · ${tt('后坐', 'kick')} <b>${((gun.recoil || 0) * 57.3).toFixed(2)}°</b>/发 · ${tt('恢复', 'recover')} <b>${gun.recover || 0}</b>${AirWar.hasFlightStabilityUpgrade() ? ' · <span style="color:#63ff9a">-28%</span>' : ''}</td></tr>
          <tr><td>${tt('中距弹 BVR', 'BVR MISSILE')}</td><td><b>${esc(bvr.name || '—')}</b>${bvr.name ? ` · ×${bvr.count} · ${bvr.dmg} ${tt('伤害', 'dmg')} · ${bvr.range}m · ${bvr.speed}m/s` : ''}</td></tr>
          <tr><td>${tt('近距弹 WVR', 'WVR MISSILE')}</td><td><b>${esc(wvr.name || '—')}</b>${wvr.name ? ` · ×${wvr.count} · ${wvr.dmg} ${tt('伤害', 'dmg')} · ${wvr.range}m · ${wvr.speed}m/s` : ''}</td></tr>
          <tr><td>${tt('隐身 RCS / 干扰弹', 'RCS / FLARES')}</td><td><b>${A.rcs} m²</b> · ${A.flares}${tt('枚', '')}</td></tr>
          <tr><td>${tt('忠诚僚机 / 卫星电子战', 'WINGMEN / SAT-EW')}</td><td><b>${AirWar.wingmanCount(id)} ${tt('架', 'UCAV')}</b> · ${AirWar.hasSatEW() ? tt('已接入 (R)', 'LINKED (R)') : tt('未研发', 'LOCKED')}</td></tr>
        </table>
      </div>
    </div>`;
  }
  function researchHTML(aw) {
    return `<div class="aw-research">${RESEARCH.map(item => {
      const done = !!aw.researched[item.id]; const can = !done && aw.xp >= item.xp && aw.parts >= item.parts;
      return `<div class="aw-rd ${done ? 'done' : can ? 'ready' : ''}"><b>${esc(item.name)}</b><em>${esc(item.en)}</em><p>${esc(item.desc)}</p>
        <div class="aw-rd-f"><span class="aw-cost">${done ? '<b style="color:#63ff9a">' + tt('已完成', 'RESEARCHED') + '</b>' : `<b>${item.xp} XP</b><i>${item.parts} ${tt('零件', 'parts')}</i>`}</span>
        ${done ? '' : `<button class="aw-btn sm ${can ? 'primary' : ''}" data-action="airwar-research" data-item="${item.id}" ${can ? '' : 'disabled'}>${can ? tt('研发', 'RESEARCH') : tt('资源不足', 'INSUFFICIENT')}</button>`}</div></div>`;
    }).join('')}</div>`;
  }
  function airbaseHTML() {
    const facs = [
      ['AEGIS-7 主跑道', 'RUNWAY 01 · 132m × 8.2m · 标线/跑道灯', tt('可用', 'OP READY')],
      ['1 号加固机库', 'HANGAR · J-20/J-35/J-16/J-10C/F-47 停放与维修', tt('整备中', 'READY')],
      ['塔台 / ILS 进近台', 'TOWER · 自动进近引导与跑道调度', tt('在线', 'ONLINE')],
      ['维修与研发中心', 'MRO & R&D LAB · 研发项目 8 项 · 零件/经验结算', tt('运行中', 'ACTIVE')]
    ];
    return `<div class="aw-base">${facs.map(f => `<div class="aw-facility"><i>${f[2]}</i><b>${f[0]}</b><span>${f[1]}</span></div>`).join('')}</div>
      <div class="aw-note">${tt('另设 2 座忠诚僚机地面站（GJ-11 折叠翼机位）、1 座天基电子战卫星地面接收站与 1 座备用机堡。歼-20/歼-35 等全部机型均从主跑道滑跑起飞，不接受原地垂直升空。', 'Plus 2 loyal-wingman ground stations, an orbital EW downlink and a hardened shelter. Every aircraft — including the J-20 — must ground-roll from the main runway; no vertical take-off.')}</div>`;
  }
  function hubHTML() {
    const aw = AirWar.ensureSave() || { xp: 0, parts: 0, kills: 0, sorties: 0, wins: 0, bestWave: 0, score: 0, selected: 'j20', researched: {}, hull: {} };
    const sec = (title, en, body) => `<div class="aw-panel"><h3>${title}<em>${en}</em></h3>${body}</div>`;
    return `<style>${AW_CSS}</style><div class="aw-wrap">
      <div class="aw-head"><div><div class="aw-kicker">AIR SUPREMACY // ${tt('纯空战独立板块', 'DEDICATED AIR-COMBAT MODE')}</div><h2>${tt('制空权 · 空战作战中心', 'AIR SUPREMACY COMMAND')}<span>AIRWING · AEGIS-7 AIRBASE</span></h2>
        <p>${tt('东方空天力量 vs 西方联合航空队。6 波递增空战、固定跑道滑跑起降、机库维修与研发体系、忠诚僚机与天基电子战。两阵营均不标注国家名称，以公开航展气动外形为基准程序化建模。', 'Eastern Air Arm vs Western Air Wing. Six escalating waves, runway take-offs and ILS landings, hangar repair, R&D, loyal wingmen and orbital EW. Factions are not labelled by country; airframes follow public air-show silhouettes.')}</p></div>
        <div class="aw-res-chips"><div class="aw-chip xp">${tt('空战经验 XP', 'AIRWING XP')}<b>${aw.xp || 0}</b></div><div class="aw-chip">${tt('航空零件', 'AIRFRAME PARTS')}<b>${aw.parts || 0}</b></div><div class="aw-chip">${tt('出击/胜利', 'SORTIES / WINS')}<b>${aw.sorties || 0} / ${aw.wins || 0}</b></div><div class="aw-chip">${tt('击落', 'KILLS')}<b>${aw.kills || 0}</b></div></div>
      </div>
      <div class="aw-layout">
        <div>
          ${sec(tt('机队编制 · 东方 vs 西方', 'AIR ORDER OF BATTLE'), 'ROSTER · EAST / WEST', rosterHTML(aw))}
          ${sec(tt('当前座机 · 固定性能表', 'SELECTED AIRFRAME · FIXED PERFORMANCE TABLE'), 'FLIGHT & WEAPON PARAMS', selectedHTML(aw))}
        </div>
        <div>
          ${sec(tt('研发与维修体系', 'RESEARCH, REPAIR & DEVELOPMENT'), 'R&D / MRO', researchHTML(aw))}
          ${sec(tt('固定机场 · 机库 · 塔台', 'FIXED AIRBASE INFRASTRUCTURE'), 'AEGIS-7 AIRBASE', airbaseHTML())}
          ${sec(tt('作战档案', 'AIRWING RECORDS'), 'SQUADRON LOG', `<table class="aw-tbl"><tr><td>${tt('最高波次', 'BEST WAVE')}</td><td><b>${aw.bestWave || 0} / ${ARENA.maxWaves}</b></td></tr><tr><td>${tt('最高得分', 'BEST SCORE')}</td><td><b>${aw.score || 0}</b></td></tr><tr><td>${tt('卫星电子战使用', 'SAT-EW EMPLOYMENTS')}</td><td><b>${aw.ewUses || 0}</b></td></tr><tr><td>${tt('键位', 'CONTROLS')}</td><td><b>W/S</b> ${tt('油门', 'thr')} · <b>Shift</b> ${tt('加力', 'AB')} · <b>LMB</b> ${tt('机炮', 'gun')} · <b>RMB</b> BVR · <b>Q</b> WVR · <b>C</b> ${tt('干扰弹', 'flares')} · <b>R</b> EW · <b>F</b> ${tt('ILS 降落', 'ILS')}</td></tr></table>`)}
        </div>
      </div></div>`;
  }
  BP.AIRWING_PLAYER_IDS = ['j20', 'j35', 'j16', 'j10c', 'f47'];
  BP.AirWarUI = { hubHTML, researchHTML, rosterHTML, AW_CSS, RESEARCH, WAVE_DEFS, ARENA };

  // Action helpers wired from 08_ui onAction
  BP.airwarAction = function (action, ds) {
    ds = ds || {};
    if (action === 'airwar-select') { if (AirWar.selectAircraft(ds.aircraft)) { BP.toast && BP.toast(`已选择座机：${BP.AIRCRAFT[ds.aircraft].name}`, 'info', 1400); if (BP.renderHub) BP.renderHub('airwing'); } return true; }
    if (action === 'airwar-research') { const r = AirWar.research(ds.item); if (r.ok) { BP.toast && BP.toast(`研发完成：${r.item.name}`, 'good', 2600); try { AudioSys.objective && AudioSys.objective(); } catch (e) { } } else BP.toast && BP.toast(r.reason || '无法研发', 'warn', 2200); if (BP.renderHub) BP.renderHub('airwing'); return true; }
    if (action === 'airwar-repair') { const r = AirWar.repair(ds.aircraft); if (r.ok) BP.toast && BP.toast(`机库整备完成 · ${BP.AIRCRAFT[ds.aircraft].short} 机体恢复 100% · 消耗 ${r.cost} 零件`, 'good', 2400); else BP.toast && BP.toast(r.reason || '无需维修', 'warn', 2000); if (BP.renderHub) BP.renderHub('airwing'); return true; }
    if (action === 'airwar-start') { const r = AirWar.start(ds.aircraft || (G.save && G.save.airwing && G.save.airwing.selected) || 'j20'); if (!r.ok) BP.toast && BP.toast(r.reason || '无法出击', 'warn', 2200); return true; }
    if (action === 'airwar-again') { const r = AirWar.start(ds.aircraft || AirWar.aircraftId || 'j20'); if (!r.ok) { BP.toast && BP.toast(r.reason || '无法出击', 'warn', 2200); if (BP.renderHub) BP.renderHub('airwing'); } return true; }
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
