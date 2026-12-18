/* ==========================================================================
   05_player.js  First-person controller, weapon state machines, hitscan combat
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { THREE, clamp, lerp, damp, rand, randInt, gauss, G, Input, AudioSys, FX } = BP;
  // v6 perf: analytic hit proxies for humanoids (replaces per-pellet Raycaster over ~140 meshes).
  function raySphereT(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    const vx = cx - ox, vy = cy - oy, vz = cz - oz;
    const tca = vx * dx + vy * dy + vz * dz;
    if (tca < -r) return Infinity;
    const d2 = vx * vx + vy * vy + vz * vz - tca * tca;
    const r2 = r * r; if (d2 > r2) return Infinity;
    const thc = Math.sqrt(r2 - d2); const t = tca - thc;
    return t >= 0 ? t : (tca + thc >= 0 ? 0 : Infinity);
  }

  const $ = BP.$;
  const WALK = 5.4, SPRINT = 8.2, CROUCH = 3.0, PRONE = 1.35, SLIDE_START = 10.4, GRAVITY = 17.5, JUMP = 5.65, STEP = 0.44;
  const H_STAND = 1.78, H_CROUCH = 1.2, H_PRONE = 0.62, RADIUS = 0.34, EYE_STAND = 1.68, EYE_CROUCH = 1.08, EYE_PRONE = 0.40, EYE_SLIDE = 0.84;
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();

  function approach(cur, target, maxDelta) { if (cur < target) return Math.min(cur + maxDelta, target); return Math.max(cur - maxDelta, target); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  // --------------------------------------------------------------------------
  // Weapon runtime: holds view model, ammo, state machine and animation pose
  // --------------------------------------------------------------------------
  class WeaponRuntime {
    constructor(stats) {
      this.s = stats;
      const built = BP.buildWeaponModel(stats.id, stats.atts || {});
      this.group = built.group; this.group.scale.setScalar(0.58); this.muzzle = built.muzzle; this.eject = built.eject; this.tipZ = built.tipZ;
      this.ammo = stats.mag; this.reserve = stats.reserve;
      this.state = 'ready';           // ready | reloading | inspecting | switching
      this.t = 0; this.dur = 0; this.reloadEmpty = false;
      this.events = {}; this.burstIndex = 0; this.lastShotAt = -99; this.boltT = 0; this.boltPlayed = true;
      this.flashT = 0;
      // procedural muzzle flash attached to weapon group
      const fg = new THREE.Group();
      const fm = new THREE.MeshBasicMaterial({ map: FX.glowTexture, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide });
      const p1 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), fm);
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), fm); p2.rotation.y = Math.PI / 2; p2.rotation.z = 0.6;
      const p3 = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.58), fm); p3.rotation.x = Math.PI / 2; p3.position.z = -0.16;
      fg.add(p1, p2, p3); fg.position.set(0, 0.028, built.tipZ - 0.09); fg.visible = false; fg.renderOrder = 12; fg.frustumCulled = false;
      this.flash = fg; this.group.add(fg);
      this.hipPos = {
        ar: new THREE.Vector3(0.25, -0.245, -0.56), smg: new THREE.Vector3(0.24, -0.235, -0.5), shotgun: new THREE.Vector3(0.26, -0.255, -0.6),
        dmr: new THREE.Vector3(0.27, -0.25, -0.62), sniper: new THREE.Vector3(0.27, -0.25, -0.6), lmg: new THREE.Vector3(0.28, -0.27, -0.62),
        gl: new THREE.Vector3(0.27, -0.28, -0.62), at: new THREE.Vector3(0.28, -0.3, -0.72), swarm: new THREE.Vector3(0.27, -0.27, -0.62), pistol: new THREE.Vector3(0.2, -0.22, -0.46)
      }[stats.id] || new THREE.Vector3(0.25, -0.245, -0.56);
      this.adsPos = stats.id === 'pistol' ? new THREE.Vector3(0, -0.085, -0.42) : stats.scope ? new THREE.Vector3(0, -0.154, -0.55) : new THREE.Vector3(0, -0.142, -0.55);
      this.group.position.copy(this.hipPos);
    }
  }

  // --------------------------------------------------------------------------
  // Player
  // --------------------------------------------------------------------------
  class Player {
    constructor() {
      this.pos = new THREE.Vector3(0, 0, -36); this.vel = new THREE.Vector3();
      this.yaw = 0; this.pitch = 0; this.onGround = true;
      this.crouched = false; this.crouchAmt = 0; this.prone = false; this.proneAmt = 0; this.standT = 0; this.sprinting = false; this.sliding = false; this.slideT = 0; this.slideCd = 0; this.slideDir = new THREE.Vector3();
      // v0.12 受伤状态：0 完好 / 1 轻伤 / 2 重伤 / 3 濒危；staggerT 为受击僵直
      this.injury = 0; this.bleed = 0; this.staggerT = 0; this.injuryShown = 0;
      this.hp = 100; this.maxHp = 100; this.armor = 100; this.maxArmor = 100; this.stims = 2; this.grenades = 2;
      this.cp = 4; this.maxCp = 6; this.cpTimer = 0;
      this.weapons = { primary: null, primary2: null, sidearm: null }; this.current = 'primary'; this.lastSlot = 'sidearm';
      this.switchState = null; this.sprintT = 0; this.adsT = 0; this.adsActive = false;
      this.shotTimer = 0; this.autoReloadDelay = 0; this.meleeCd = 0; this.meleeT = -1; this.grenadeCd = 0;
      this.bobPhase = 0; this.bobAmp = 0; this.landDip = 0; this.landVel = 0; this.stepDist = 0;
      this.shake = 0; this.shakeT = 0; this.suppressed = 0; this.damageDirs = [];
      this.lastDamageAt = -99; this.inCombatAt = -99; this.healing = 0; this.healRate = 0;
      this.skillCd = 0; this.skillMax = 24; this.skillBuffT = 0; this.scanT = 0;
      this.recoilDebtP = 0; this.recoilDebtY = 0; this.lastFireAt = -99;
      this.recoilHeat = 0; this.braceT = 0; this.roleId = 'leader'; this.roleLabel = '队长'; this.playerSlot = 0; this.isLeader = true;
      this.roleSkillCd = 0; this.roleSkillMax = 22;
      this.kickZ = 0; this.kickRX = 0; this.kickRZ = 0; this.kickRY = 0;
      this.swayX = 0; this.swayY = 0;
      this.dead = false; this.operatorId = 'assault'; this.opDef = null; this.loadout = null;
      this.triggerHeld = false; this.triggerEdge = false;
      this.nearPrompt = ''; this.nearProgress = 0;
      this.stats = { kills: 0, headshots: 0, shots: 0, hits: 0, damage: 0, damageTaken: 0, grenadeKills: 0, meleeKills: 0, cpSpent: 0, supportsUsed: 0, stimsUsed: 0, armorUsed: 0 };
      this.eye = EYE_STAND; this.baseFov = 88;
      this.vehicleRef = null;
      // v0.15 两栖：游泳/潜泳/氧气
      this.swimming = false; this.submerged = false; this.oxygen = 100; this.depth = 0; this._drownT = 0;
      // camera children
      this.viewRoot = new THREE.Group(); this.viewRoot.name = 'viewRoot';
      this.anchor = new THREE.Group(); this.viewRoot.add(this.anchor);
      this.flashLightView = null;
    }

    get weapon() { return this.weapons[this.current]; }
    get slotWeapon() { return this.weapons[this.switchState ? this.switchState.to : this.current]; }
    get isSwitching() { return !!this.switchState; }
    get height() { return this.proneAmt > 0.5 ? H_PRONE : (this.crouchAmt > 0.45 ? H_CROUCH : H_STAND); }
    get eyeHeight() { return this.sliding ? EYE_SLIDE : this.proneAmt > 0.5 ? EYE_PRONE : lerp(EYE_STAND, EYE_CROUCH, clamp(this.crouchAmt, 0, 1)); }
    // v0.12: 伤员减速系数（轻伤 0.92 / 重伤 0.78 / 濒危 0.6），拖拽队友再乘 0.85
    get injurySpeedMul() { const base = this.injury <= 0 ? 1 : this.injury === 1 ? 0.92 : this.injury === 2 ? 0.78 : 0.6; return base * (G.dragT > 0 ? 0.85 : 1); }
    get injurySpreadMul() { return this.injury <= 0 ? 1 : this.injury === 1 ? 1.06 : this.injury === 2 ? 1.24 : 1.45; }

    spawn(loadout, insertion, operatorId) {
      this.loadout = loadout; this.operatorId = operatorId || loadout.operator || 'assault';
      this.opDef = BP.OPERATORS.find(o => o.id === this.operatorId) || BP.OPERATORS[0];
      const ins = insertion || { x: 0, z: -36, yaw: Math.PI };
      const spawnY = BP.spawnFloorAt ? BP.spawnFloorAt(ins.x, ins.z) : 0;
      this.pos.set(ins.x, spawnY + 0.02, ins.z); this.vel.set(0, 0, 0); this.yaw = ins.yaw || 0; this.pitch = 0;
      // v0.11.1: 防止出生点与实心掩体重叠导致完全无法移动；若重叠则挪到最近可通行格。
      const _w = G.world;
      if (_w && _w.colliders) {
        const px = _w ? this.pos.x : 0, pz = this.pos.z; let _inside = false;
        for (let i = 0; i < _w.colliders.length; i++) {
          const c = _w.colliders[i];
          if (!c.solid || c.kind === 'roof' || c.kind === 'elevated' || c.kind === 'step' || c.maxY <= 0.55 || c.minY >= 1.7) continue;
          if (px > c.minX - 0.55 && px < c.maxX + 0.55 && pz > c.minZ - 0.55 && pz < c.maxZ + 0.55) { _inside = true; break; }
        }
        if (_inside && BP.navNearestFree && _w.nav) {
          const nf = BP.navNearestFree(px, pz, 12);
          if (nf) { this.pos.x = nf.x; this.pos.z = nf.z; this.pos.y = (BP.spawnFloorAt ? BP.spawnFloorAt(nf.x, nf.z) : 0) + 0.02; }
        }
      }
      this.hp = 100; this.maxHp = 100; this.armor = 100; this.maxArmor = 100; this.stims = 2; this.grenades = 2; this.cp = 4; this.maxCp = 6; this.cpTimer = 0;
      this.crouched = false; this.crouchAmt = 0; this.prone = false; this.proneAmt = 0; this.standT = 0; this.sprinting = false; this.sliding = false; this.slideCd = 0; this.onGround = true;
      this.injury = 0; this.bleed = 0; this.staggerT = 0;
      this.shotTimer = 0; this.adsT = 0; this.adsActive = false; this.switchState = null; this.meleeCd = 0; this.meleeT = -1; this.grenadeCd = 0; this.autoReloadDelay = 0;
      this.bobPhase = 0; this.bobAmp = 0; this.landDip = 0; this.landVel = 0; this.shake = 0; this.suppressed = 0; this.damageDirs = [];
      this.lastDamageAt = -99; this.inCombatAt = -99; this.healing = 0; this.healRate = 0; this.dead = false;
      this.skillCd = 0; this.skillBuffT = 0; this.scanT = 0; this.recoilDebtP = 0; this.recoilDebtY = 0; this.kickZ = 0; this.kickRX = 0; this.kickRZ = 0; this.kickRY = 0;
      this.swimming = false; this.submerged = false; this.oxygen = 100; this.depth = 0; this._drownT = 0;
      this.swayX = 0; this.swayY = 0; this.sprintT = 0; this.stepDist = 0; this.triggerHeld = false; this.triggerEdge = false;
      this.recoilHeat = 0; this.braceT = 0; this.triggerHeld = false; this.triggerEdge = false; this.roleSkillCd = 0;
      this.stats = { kills: 0, headshots: 0, shots: 0, hits: 0, damage: 0, damageTaken: 0, grenadeKills: 0, meleeKills: 0, cpSpent: 0, supportsUsed: 0, stimsUsed: 0, armorUsed: 0 };
      this.baseFov = (G.settings && G.settings.fov) || 88;
      // v8: 10-man slot / role identity. Any slot can be chosen; the role grants a small realistic passive.
      this.playerSlot = loadout.playerSlot != null ? (loadout.playerSlot | 0) : 0;
      this.isLeader = !!loadout.isLeader;
      this.roleId = loadout.playerRoleId || (this.isLeader ? 'leader' : 'rifleman');
      this.roleLabel = loadout.playerRoleLabel || (this.isLeader ? '队长' : '步枪手');
      this.roleSkillMax = this.roleId === 'drone' ? 22 : this.roleId === 'medic' ? 24 : 20;
      if (this.isLeader) { this.maxCp = 7; this.cp = Math.min(this.maxCp, this.cp + 1); }
      if (this.roleId === 'heavy') { this.armor += 20; this.maxArmor += 20; }
      if (this.roleId === 'medic') { this.stims += 1; }
      if (this.roleId === 'at') { this.grenades += 1; }
      if (this.roleId === 'breacher') { this.grenades += 1; }
      // Per-operator passives
      this.skillMax = 24;
      if (this.operatorId === 'assault') { this.skillMax = 22; }
      if (this.operatorId === 'recon') { this.skillMax = 20; }
      if (this.operatorId === 'support') { this.stims += 1; this.skillMax = 26; }
      if (this.operatorId === 'expert') { this.skillMax = 28; }
      this.stims += (loadout.extraStims || 0);
      // v0.12 新兵难度补给：额外护甲与一支刺激剂（只在招募档生效）
      if (G.mods && G.mods.recruit) {
        const ab = G.mods.playerArmorBonus || 0; this.armor += ab; this.maxArmor += ab;
        this.stims += (G.mods.playerStimBonus || 0);
      }
      this.injury = 0; this.bleed = 0; this.staggerT = 0; this.prone = false; this.proneAmt = 0; this.standT = 0;

      // Build weapon runtimes
      const pStats = BP.computeWeaponStats(loadout.primary, loadout.atts || {});
      const sStats = BP.computeWeaponStats('pistol', loadout.sidearmAtts || {});
      if (this.operatorId === 'assault') { pStats.reload *= 0.85; pStats.emptyReload *= 0.85; sStats.reload *= 0.85; sStats.emptyReload *= 0.85; }
      if (this.operatorId === 'expert') { pStats.adsTime *= 0.82; sStats.adsTime *= 0.82; }
      this.weapons.primary = new WeaponRuntime(pStats);
      // v0.15: second primary (backup primary) — soldiers can carry a primary, a backup primary and a sidearm.
      const p2Id = (loadout.primary2 && BP.PRIMARY_IDS.includes(loadout.primary2)) ? loadout.primary2 : (loadout.primary === 'ar' ? 'smg' : 'ar');
      const p2Stats = BP.computeWeaponStats(p2Id, {});
      if (this.operatorId === 'assault') { p2Stats.reload *= 0.85; p2Stats.emptyReload *= 0.85; }
      if (this.operatorId === 'expert') { p2Stats.adsTime *= 0.82; }
      this.weapons.primary2 = new WeaponRuntime(p2Stats);
      this.weapons.sidearm = new WeaponRuntime(sStats);
      this.current = 'primary'; this.lastSlot = 'sidearm';
      // attach viewmodel
      while (this.anchor.children.length) this.anchor.remove(this.anchor.children[0]);
      this.anchor.add(this.weapons.primary.group);
      this.weapons.primary.group.position.copy(this.weapons.primary.hipPos);
      if (G.world && G.world.scene && !this.viewRoot.parent) {
        G.camera.add(this.viewRoot); G.world.scene.add(G.camera);
      }
      if (this.viewRoot.parent !== G.camera) { G.camera.add(this.viewRoot); }
      if (G.world && G.world.scene && G.camera.parent !== G.world.scene) G.world.scene.add(G.camera);
      if (!this.viewLight) { this.viewLight = new THREE.PointLight(0xd6e6f2, 0.55, 3.4, 1.5); this.viewLight.position.set(0.22, 0.12, -0.05); G.camera.add(this.viewLight); }
      // v6 perf: the viewmodel fill light is optional; hidden by default saves one point light per pixel
      this.viewLight.visible = !!(G.settings && G.settings.quality === 'high');
      this.viewRoot.visible = true; this.vehicleRef = null;
      if (G.camera) { G.camera.fov = this.baseFov; G.camera.rotation.order = 'YXZ'; G.camera.updateProjectionMatrix(); }
      this.updateCamera(0.016, true);
    }

    // ---- Damage / healing -------------------------------------------------
    takeDamage(amount, sourcePos, opts = {}) {
      if (this.dead) return 0;
      if (this.vehicleRef && BP.VehicleSys && !opts._vehBypass) {
        const absorbed = BP.VehicleSys.absorbDamage(this, amount, sourcePos, opts);
        if (absorbed != null) return absorbed;
      }
      amount *= (opts.mult || 1);
      const canArmor = opts.zone !== 'head' || true;
      let toArmor = 0;
      if (this.armor > 0 && canArmor) {
        toArmor = Math.min(this.armor, amount * 0.58);
        this.armor -= toArmor; this.stats.armorUsed += toArmor; amount -= toArmor;
      }
      amount = Math.min(this.hp, amount);
      if (amount <= 0 && toArmor <= 0) return 0;
      this.hp -= amount; this.stats.damageTaken += amount + toArmor;
      this.lastDamageAt = G.runTime; this.inCombatAt = G.runTime; this.healing = 0;
      if (this.hp < 0) this.hp = 0;
      const s = BP.clamp(0.28 + (amount + toArmor) / 55, 0.35, 1.1) * ((G.settings && G.settings.screenShake) ?? 1);
      if (G.settings && G.settings.reducedMotion) this.shake = Math.min(1, this.shake + s * 0.35); else this.shake = Math.min(1, this.shake + s);
      if (sourcePos) this.addDamageDir(sourcePos);
      if (toArmor > 6) AudioSys.shieldHit(); AudioSys.hurt();
      BP.uiDamageFlash && BP.uiDamageFlash(amount + toArmor);
      // v0.12: 重击僵直 + 受伤分级 + 流血
      if (amount + toArmor >= 26) { this.staggerT = Math.max(this.staggerT, clamp((amount + toArmor) / 90, 0.18, 0.75)); this.sprinting = false; }
      this.updateInjury(true);
      if (this.hp <= 0) this.die();
      return amount + toArmor;
    }
    updateInjury(hit) {
      const r = this.hp / this.maxHp;
      const tier = r > 0.7 ? 0 : r > 0.4 ? 1 : r > 0.14 ? 2 : 3;
      if (tier > this.injury && BP.toast) {
        const label = ['完好', '轻伤 · 移动与换弹变慢', '重伤 · 持续流血，按 H 止血', '濒危 · 立刻找掩体使用刺激剂'][tier];
        BP.toast(`状态：${label}`, tier >= 2 ? 'danger' : 'warn', 2600);
        if (tier >= 2 && BP.radio) BP.radio('卫生员 · 白鸽', tier >= 3 ? '你伤得太重了，先找掩体！我马上过来！' : '你中弹在流血，先按 H 止血，别硬顶！', 2600);
      }
      if (tier < this.injury && BP.toast && tier === 0) BP.toast('状态恢复：行动能力正常', 'good', 1600);
      this.injury = tier;
      this.bleed = tier >= 2 ? (tier === 3 ? 1.35 : 0.55) : 0;
      if (this.healing > 0 && this.bleed > 0) this.bleed *= 0.35;
    }
    addDamageDir(sourcePos) {
      const dx = sourcePos.x - this.pos.x, dz = sourcePos.z - this.pos.z;
      // angle relative to view: 0 = ahead, +pi/2 = right
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
      this.damageDirs.push({ ang, t: 1.8 });
      if (this.damageDirs.length > 6) this.damageDirs.shift();
    }
    die() {
      if (this.vehicleRef && BP.VehicleSys) BP.VehicleSys.forceExit(this, true);
      this.dead = true; this.sprinting = false; this.sliding = false; this.adsT = 0;
      AudioSys.fail(); if (BP.Director && BP.Director.playerDied) BP.Director.playerDied();
    }
    useStim() {
      if (this.dead || this.stims <= 0 || this.healing > 0 || this.hp >= this.maxHp - 1) { if (this.stims <= 0) BP.toast('刺激剂已耗尽', 'warn'); return false; }
      this.stims--; this.stats.stimsUsed++; this.healing = 1.8; this.healRate = 28; this.bleed = 0; this.updateInjury(false); AudioSys.heal(); BP.toast('使用战地刺激剂 +50 生命 · 已止血', 'good', 1500); return true;
    }
    useSkill() {
      if (this.dead || this.skillCd > 0) return false;
      const id = this.operatorId;
      this.skillCd = this.skillMax;
      AudioSys.skill();
      if (id === 'assault') { this.skillBuffT = 8; BP.toast('突进脉冲：移速 +25% · 后坐力 -30%', 'good'); BP.radio('雷隼', '突进脉冲已启动，跟我压上去！'); }
      else if (id === 'recon') { this.scanT = 8; if (BP.Director) BP.Director.revealEnemies(this.pos, 28, 8); BP.toast('鹰眼扫描：28 米内敌军已标记', 'good'); BP.radio('夜枭', '热迹标记完成，目标在战术地图上。'); }
      else if (id === 'support') {
        const w = this.weapon; const slotW = this.weapons[this.current];
        const add = Math.ceil(slotW.s.reserve * 0.3); slotW.reserve += add; this.armor = Math.min(this.maxArmor, this.armor + 30);
        if (BP.Director) BP.Director.healAllies(25);
        BP.toast(`补给脉冲：备弹 +${add} · 护甲 +30`, 'good'); BP.radio('磐石', '补给脉冲展开，弹药和护甲已补充。');
      } else if (id === 'expert') {
        const n = BP.Director ? BP.Director.stunEnemies(this.pos, 12, 5, 1.5) : 0;
        BP.toast(`电磁干扰：瘫痪 ${n} 个目标`, 'good'); BP.radio('幽灵', '电磁脉冲释放，敌方电子设备暂时失效。');
      }
      return true;
    }

    // ---- Weapon actions ---------------------------------------------------
    switchTo(slot, silent = false) {
      if (this.dead) return false;
      if (!this.weapons[slot]) return false;
      if (this.switchState) return false;
      if (slot === this.current && this.weapon.state !== 'reloading' && this.weapon.state !== 'inspecting') return false;
      const w = this.weapon;
      w.state = 'ready'; w.t = 0; w.flash.visible = false; w.boltT = 0;
      this.autoReloadDelay = 0;
      const base = (this.operatorId === 'expert' ? 0.42 : 0.52) * (slot === 'sidearm' ? 0.88 : 1);
      this.switchState = { t: 0, dur: base, to: slot, from: this.current, swapped: false };
      this.lastSlot = this.current;
      if (!silent) AudioSys.switchWeapon();
      return true;
    }
    finishSwitch() {
      const sw = this.switchState; if (!sw) return;
      this.current = sw.to; this.switchState = null; this.weapon.state = 'ready'; this.weapon.t = 0;
      // auto reload if current weapon empty
      if (this.weapon.ammo <= 0) this.startReload();
    }
    startReload() {
      const w = this.weapon; if (!w) return false;
      if (this.switchState || w.state === 'reloading' || w.ammo >= w.s.mag || w.reserve <= 0) return false;
      w.reloadEmpty = w.ammo === 0;
      w.state = 'reloading'; w.t = 0; w.dur = w.reloadEmpty ? w.s.emptyReload : w.s.reload;
      w.events = { magout: false, magin: false, bolt: false, done: false };
      w.flash.visible = false;
      AudioSys.reload('start', w.reloadEmpty);
      return true;
    }
    startInspect() {
      const w = this.weapon; if (!w || this.switchState || w.state !== 'ready' || this.sprinting) return;
      w.state = 'inspecting'; w.t = 0; w.dur = w.s.inspectTime; AudioSys.inspect();
    }
    tryFire() {
      if (this.dead) return false;
      const w = this.weapon; if (!w) return false;
      if (this.switchState) return false;
      if (w.state === 'reloading' || w.state === 'inspecting') return false;
      if (this.meleeT >= 0 || this.healing > 0) return false;
      if (this.shotTimer > 0) return false;
      if (w.ammo <= 0) {
        this.shotTimer = 0.16; w.lastShotAt = G.runTime;
        AudioSys.dryFire();
        if (w.reserve > 0) { if (this.autoReloadDelay <= 0) this.autoReloadDelay = 0.18; }
        else BP.toast('弹药耗尽 · 击倒敌人或呼叫弹药空投', 'warn', 1600);
        return false;
      }
      const s = w.s;
      if (this.submerged && !s.underwater) {
        this.shotTimer = 0.35; AudioSys.dryFire(); BP.toast('水下无法击发常规枪械 · 按 1/2 切换 QBS-06 水下步枪或上浮', 'warn', 1900);
        return false;
      }
      // cancel sprint on firing
      this.sprinting = false;
      w.ammo--; this.shotTimer = 60 / s.rpm;
      this.triggerHeld = true;
      this.stats.shots++;
      this.lastFireAt = G.runTime; this.inCombatAt = G.runTime; w.lastShotAt = G.runTime;
      // Bolt / pump timing
      w.boltPlayed = !(s.bolt || s.pump);
      w.boltT = s.bolt ? 0.46 : (s.pump ? 0.34 : 0);
      // ---- Direction basis ----
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const baseDir = tmpV.set(-Math.sin(this.yaw) * cp, sp, -Math.cos(this.yaw) * cp).normalize();
      const right = tmpV2.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const up = tmpV3.crossVectors(right, baseDir).normalize();
      // origin = eye, nudged forward; camera world matrix is fresh after updateCamera
      const origin = { x: this.pos.x, y: this.pos.y + this.eyeHeight, z: this.pos.z };
      const fwdNudge = 0.16; origin.x += baseDir.x * fwdNudge; origin.y += baseDir.y * fwdNudge; origin.z += baseDir.z * fwdNudge;
      const spreadDeg = this.currentSpreadDeg();
      const spreadRad = THREE.MathUtils.degToRad(spreadDeg);
      // v6 perf: humanoids use analytic head/torso proxies; only hard-surface units use mesh raycasts.
      const hardMeshes = [];
      for (const en of G.enemies) if (en.alive && en.hitMeshes && en.hitMeshes.length && (en.isVehicle || en.isHeli || en.isJet || en.isBoat || en.isUCAV || en.isKamikaze || en.def.fly)) for (let hi = 0; hi < en.hitMeshes.length; hi++) hardMeshes.push(en.hitMeshes[hi]);
      // muzzle world pos for tracers
      w.group.updateWorldMatrix(true, true);
      const muzzlePos = w.muzzle.getWorldPosition(new THREE.Vector3());
      // v4 special weapons: rocket / grenade launcher / drone swarm launcher
      if (s.special) {
        this.fireSpecialShot(s, w, baseDir, right, up, muzzlePos);
        if (w.ammo <= 0) this.autoReloadDelay = 0.55;
        return true;
      }
      let anyHit = false, anyHead = false, anyKill = false; const hitEnemies = new Set();

      for (let p = 0; p < (s.pellets || 1); p++) {
        let dx = baseDir.x, dy = baseDir.y, dz = baseDir.z;
        if (spreadRad > 0.0001) {
          const a = rand(0, Math.PI * 2), rr = Math.sqrt(Math.random()) * spreadRad * 0.85;
          dx += (right.x * Math.cos(a) + up.x * Math.sin(a)) * rr; dy += (right.y * Math.cos(a) + up.y * Math.sin(a)) * rr; dz += (right.z * Math.cos(a) + up.z * Math.sin(a)) * rr;
          const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        }
        const maxT = 170;
        // world hit (bucketed by X, zero-allocation slab test)
        let wT = maxT, wCol = null, wN = null;
        BP.colliderBuckets(origin.x, origin.x + dx * maxT, (c) => {
          if (!c.blocksBullets || c.destroyed) return;
          const h = BP.rayAABB(origin.x, origin.y, origin.z, dx, dy, dz, c, wT);
          if (h && h.t < wT) { wT = h.t; wCol = c; wN = { x: h.axis === 0 ? h.sign : 0, y: h.axis === 1 ? h.sign : 0, z: h.axis === 2 ? h.sign : 0 }; }
        });
        // enemy hit: analytic proxies for humanoids, raycaster only for vehicles/aircraft/boats
        let eT = Infinity, hitEnemy = null, hitZone = 'chest', hitPoint = null;
        for (const en of G.enemies) {
          if (!en.alive) continue;
          if (en.isVehicle || en.isHeli || en.isJet || en.isBoat || en.isUCAV || en.isKamikaze || en.def.fly) continue;
          const sc = en.def && en.def.scale ? en.def.scale : 1;
          // quick broad-phase: distance from ray to chest center
          const vx = en.pos.x - origin.x, vy = en.pos.y + 1.2 * sc - origin.y, vz = en.pos.z - origin.z;
          const tca = vx * dx + vy * dy + vz * dz;
          if (tca < 0.2 || tca > Math.min(maxT, wT + 1.2)) continue;
          const px = vx - dx * tca, py = vy - dy * tca, pz = vz - dz * tca;
          if (px * px + py * py + pz * pz > 1.35 * 1.35) continue;
          // head sphere then torso + lower body spheres
          let bestT = Infinity;
          const th = raySphereT(origin.x, origin.y, origin.z, dx, dy, dz, en.pos.x, en.pos.y + 1.77 * sc, en.pos.z, 0.29 * sc);
          if (th < bestT) bestT = th;
          const tt = raySphereT(origin.x, origin.y, origin.z, dx, dy, dz, en.pos.x, en.pos.y + 1.22 * sc, en.pos.z, 0.52 * sc);
          if (tt < bestT) bestT = tt;
          const tl = raySphereT(origin.x, origin.y, origin.z, dx, dy, dz, en.pos.x, en.pos.y + 0.66 * sc, en.pos.z, 0.46 * sc);
          if (tl < bestT) bestT = tl;
          if (bestT < eT) {
            eT = bestT; hitEnemy = en;
            const hy = origin.y + dy * bestT - en.pos.y;
            const hx = origin.x + dx * bestT - en.pos.x, hz = origin.z + dz * bestT - en.pos.z;
            if (th <= bestT + 1e-4 && th < Infinity) hitZone = 'head';
            else if (hy < 0.78 * sc) hitZone = 'limb';
            else hitZone = 'chest';
            hitPoint = { x: origin.x + dx * bestT, y: origin.y + dy * bestT, z: origin.z + dz * bestT };
          }
        }
        if (hardMeshes.length) {
          raycaster.set(tmpV.set(origin.x, origin.y, origin.z), tmpV2.set(dx, dy, dz)); raycaster.near = 0; raycaster.far = Math.min(maxT, wT + 0.2);
          const hits = raycaster.intersectObjects(hardMeshes, false);
          if (hits.length) {
            for (let hi = 0; hi < hits.length; hi++) {
              const h = hits[hi]; const en = h.object.userData.entity;
              if (en && en.alive && h.distance < eT) { eT = h.distance; hitEnemy = en; hitZone = h.object.userData.zone || 'chest'; hitPoint = h.point; break; }
            }
          }
        }
        let endPoint;
        if (hitEnemy && eT < wT) {
          endPoint = hitPoint;
          const en = hitEnemy, zone = hitZone;
          const falloff = this.falloff(eT, s);
          const zoneMul = zone === 'head' ? (en.isBoss ? 1.55 : 2.0) : zone === 'limb' ? 0.72 : 1.0;
          let dmg = s.dmg * (this.dmgMul || 1) * zoneMul * falloff;
          if (s.underwater) dmg *= this.submerged ? 2.4 : 0.55;
          const res = en.takeDamage(dmg, zone, { point: endPoint, weapon: s, dir: { x: dx, y: dy, z: dz }, source: this, sourceType: 'player' });
          if (res && res.dealt > 0) {
            anyHit = true; hitEnemies.add(en); if (zone === 'head' && res.dealt > dmg * 0.9) anyHead = true;
            FX.damageNumber(endPoint, res.dealt, zone === 'head', res.killed);
            FX.sparkBurst(endPoint, { x: -dx * .5, y: 0.4, z: -dz * .5 }, res.killed ? 9 : 4, zone === 'head' ? 0xffe08a : 0xffbf6e, 3.6, 0.032, 8, 0.28);
            this.stats.damage += res.dealt;
            if (res.killed) {
              anyKill = true; this.stats.kills++; if (zone === 'head') this.stats.headshots++;
              if (BP.Director) BP.Director.onEnemyKilled(en, { source: 'player', sourceType: 'player', head: zone === 'head', weapon: s, weaponName: s.name });
            }
          }
        } else if (wCol) {
          endPoint = { x: origin.x + dx * wT, y: origin.y + dy * wT, z: origin.z + dz * wT };
          const nv = wN;
          FX.sparkBurst(endPoint, nv, s.pellets > 1 ? 3 : 6, 0xffb65a, 4.8, 0.033, 9, 0.3, 1.1);
          FX.decal(endPoint, tmpV.set(nv.x, nv.y, nv.z), 0.065 * (s.pellets > 1 ? 0.8 : 1));
          const sp = AudioSys.spatial(endPoint); AudioSys.impact(sp.pan);
          if (wCol.destructible) this.damageCollider(wCol, s.dmg * (wCol.kind === 'lowcover' && s.pellets ? 1 : 1), endPoint, nv);
        } else {
          endPoint = { x: origin.x + dx * maxT, y: origin.y + dy * maxT, z: origin.z + dz * maxT };
        }
        // Tracer: for multi-pellet, only draw most of them to avoid noise
        if (!s.pellets || s.pellets === 1 || p % 2 === 0) FX.tracer(muzzlePos, endPoint, s.pellets > 1 ? 0xffa94d : 0xffd089, s.bolt ? 0.1 : 0.055);
        if (wCol && wCol.destructible && !hitEnemy) { /* handled above */ }
      }

      // ---- v8 realistic recoil, feedback ----
      // Shot-to-shot climb (first shot highest), horizontal walk pattern, stance / movement / ADS / role mods.
      const bi = w.burstIndex++;
      const ramp = Math.min(s.auto ? 1.9 : 1.45, 1 + bi * (s.auto ? 0.075 : 0.16));
      const firstK = bi === 0 ? 1.16 : 1;
      const roleK = (this.roleId === 'heavy' && s.id === 'lmg') ? 0.84 : 1;
      const braceK = this.braceT > 0 ? 0.52 : 1;
      const moveK = (this.sprinting ? 1.25 : 1) * (this.onGround ? 1 : 1.28);
      const adsK = lerp(1, 0.68, this.adsT) * (this.skillBuffT > 0 ? 0.7 : 1) * roleK * braceK;
      const pattern = [-0.18, 0.46, -0.82, 0.95, -0.36, 0.62, -1.0, 0.74, -0.48, 0.24, 0.86, -0.66][bi % 12];
      const dp = s.recoilPitch * ramp * firstK * adsK * moveK * (this.prone ? 0.55 : this.crouched && this.onGround ? 0.78 : 1) * (this.injury >= 2 ? 1.18 : 1) * (this.staggerT > 0 ? 1.3 : 1);
      const dy = (s.recoilYaw * adsK * pattern * (s.auto ? 0.95 : 1) + rand(-0.14, 0.14) * s.recoilYaw * adsK) * ramp * moveK;
      this.pitch = clamp(this.pitch + dp, -1.45, 1.45); this.yaw += dy;
      // Only ~56% of the climb is auto-recovered after the burst: the shooter must re-aim, as in real fire.
      this.recoilDebtP += dp * 0.56; this.recoilDebtY += dy * 0.56;
      this.recoilHeat = Math.min(14, (this.recoilHeat || 0) + 1);
      const kickMul = (s.pellets > 1 ? 1.65 : 1) * (this.adsT > 0.5 ? 0.86 : 1);
      this.kickZ = Math.min(0.28, this.kickZ + s.kick * 1.65 * kickMul); this.kickRX = Math.min(0.68, this.kickRX + s.kick * 7.8 * kickMul);
      this.kickRZ = rand(-1, 1) * s.kick * 1.7; this.kickRY = rand(-1, 1) * s.kick * 1.15;
      this.shake = Math.min(1, this.shake + s.kick * 3.4 * ((G.settings && G.settings.screenShake) ?? 1));
      // Muzzle flash + light + audio + casing
      w.flashT = 0.055; w.flash.visible = true; w.flash.rotation.z = rand(0, 6.28); const fs = rand(0.75, 1.25) * (s.pellets > 1 ? 1.35 : 1); w.flash.scale.set(fs, fs, fs);
      const quiet = (s.noiseMul || 1) < 0.7;
      AudioSys.shot(s.id, 0, quiet);
      FX.flash(muzzlePos, s.pellets > 1 ? 60 : 28, 0.055, 0xffb45a);
      // casing
      const ejPos = w.eject.getWorldPosition(new THREE.Vector3());
      FX.ejectShell(ejPos, { x: right.x + baseDir.x * 0.25, z: right.z + baseDir.z * 0.25 }, 2.2 + (s.pellets > 1 ? .6 : 0));
      // hitmarker + stats
      if (anyHit) {
        this.stats.hits++;
        AudioSys.hit(anyHead, anyKill); BP.uiHitmarker && BP.uiHitmarker(anyHead, anyKill);
      }
      // noise alert
      if (BP.Director) BP.Director.noise(this.pos, s.noise);
      // auto reload when empty & trigger still held? handled via dry fire
      if (w.ammo <= 0) this.autoReloadDelay = -1; // will prompt when trying next shot
      return true;
    }
    fireSpecialShot(s, w, baseDir, right, up, muzzlePos) {
      const D = BP.Director; const rec = 1 - 0.22 * this.adsT;
      const dp = s.recoilPitch * 0.82 * rec * (this.prone ? 0.62 : this.crouched ? 0.82 : 1) * (this.braceT > 0 ? 0.55 : 1);
      const dy = s.recoilYaw * (Math.random() * 2 - 1) * 0.85 * rec;
      this.pitch = clamp(this.pitch + dp, -1.45, 1.45); this.yaw += dy;
      this.recoilDebtP += dp * 0.3; this.recoilDebtY += dy * 0.3;
      this.kickZ = Math.min(0.34, this.kickZ + s.kick * 2.3); this.kickRX = Math.min(0.8, this.kickRX + s.kick * 9.5);
      this.kickRZ = rand(-1, 1) * s.kick * 2.0;
      this.shake = Math.min(1, this.shake + s.kick * 4.2 * ((G.settings && G.settings.screenShake) ?? 1));
      w.flashT = 0.07; w.flash.visible = true; w.flash.rotation.z = rand(0, 6.28);
      const fs = s.special === 'rocket' ? 1.7 : s.special === 'gl' ? 1.25 : 1.05; w.flash.scale.set(fs, fs, fs);
      AudioSys.shot(s.id, 0, false);
      FX.flash(muzzlePos, s.special === 'rocket' ? 70 : 44, 0.07, 0xffb45a);
      const mp = { x: muzzlePos.x, y: muzzlePos.y, z: muzzlePos.z };
      if (s.special === 'rocket') {
        const bp = { x: this.pos.x - baseDir.x * 0.65, y: this.pos.y + this.eyeHeight - 0.25, z: this.pos.z - baseDir.z * 0.65 };
        FX.sparkBurst(bp, { x: -baseDir.x, y: 0.25, z: -baseDir.z }, 10, 0xffc27a, 5.5, 0.03, 7, 0.35);
        if (D) D.fireRocket(mp, { x: baseDir.x * s.speed, y: baseDir.y * s.speed, z: baseDir.z * s.speed }, { kind: 'at', owner: 'player', dmg: s.dmg, radius: s.splash, pen: s.pen, gravity: s.gravity, speed: s.speed, vehicleMul: s.vehicleMul || 1.6, weapon: s });
      } else if (s.special === 'gl') {
        if (D) D.fireRocket(mp, { x: baseDir.x * s.speed, y: baseDir.y * s.speed + 1.7, z: baseDir.z * s.speed }, { kind: 'gl', owner: 'player', dmg: s.dmg, radius: s.splash, pen: s.pen, gravity: s.gravity, speed: s.speed, vehicleMul: 1.0, weapon: s, fuse: 4 });
      } else if (s.special === 'manpads') {
        if (D) {
          // v0.15: IR seeker locks the most centred air target within 260 m (jets / helis / UCAV / loitering munitions)
          const cp0 = Math.cos(this.pitch), sp0 = Math.sin(this.pitch);
          const bd0 = { x: -Math.sin(this.yaw) * cp0, y: sp0, z: -Math.cos(this.yaw) * cp0 };
          let tgt = null, best = 1e9;
          for (const e of G.enemies) {
            if (!e.alive || !(e.isJet || e.isHeli || e.isUCAV || e.isKamikaze)) continue;
            const dx = e.pos.x - this.pos.x, dy = e.pos.y - (this.pos.y + this.eyeHeight), dz = e.pos.z - this.pos.z; const dl = Math.hypot(dx, dy, dz);
            if (dl > 260 || dl < 8) continue;
            const dot = (dx * bd0.x + dy * bd0.y + dz * bd0.z) / dl; if (dot < 0.55) continue;
            const sc = dl * (1.4 - dot); if (sc < best) { best = sc; tgt = e; }
          }
          if (!tgt) {
            BP.toast('QW-2 未锁定 · 把准星抬向 260m 内的敌机 / 直升机 / 无人机', 'info', 1900);
            w.ammo++; // return the round: no seeker lock, no launch
            return;
          }
          D.fireRocket(mp, { x: baseDir.x * s.speed, y: baseDir.y * s.speed, z: baseDir.z * s.speed }, { kind: 'manpads', owner: 'player', dmg: s.dmg, radius: s.splash, pen: s.pen, gravity: 0, speed: s.speed, homing: true, target: tgt, turnRate: 3.4, life: 8.5, vehicleMul: 1, antiAir: true, weapon: s });
          BP.toast(`QW-2 发射 → ${tgt.displayName || '空中目标'} · 红外锁定`, 'good', 2100);
          BP.radio('小队频道', '便携防空导弹发射，空中目标锁定！', 1700);
        }
      } else if (s.special === 'swarm') {
        if (D) {
          const n = D.launchSwarm({ x: this.pos.x + baseDir.x * 0.6, y: this.pos.y + this.eyeHeight + 0.35, z: this.pos.z + baseDir.z * 0.6 }, baseDir, s.swarmCount || 6, 'player', { dmg: s.swarmDmg, radius: s.swarmRadius, pen: s.pen, weapon: s, speed: 12 });
          BP.toast(`蜂群释放：${n} 架巡飞弹自主索敌`, 'good', 1900); BP.radio('小队频道', '蜂群已释放，正在分配目标。', 1800);
        }
      }
      if (s.special !== 'swarm') { const ej = w.eject.getWorldPosition(new THREE.Vector3()); FX.ejectShell(ej, { x: right.x + baseDir.x * 0.2, z: right.z + baseDir.z * 0.2 }, 2.6); }
      if (BP.Director) BP.Director.noise(this.pos, s.noise);
    }
    currentSpreadDeg() {
      const w = this.weapon; if (!w) return 1; const s = w.s;
      const ads = this.adsT;
      const speed = Math.hypot(this.vel.x, this.vel.z);
      let sp = lerp(s.spreadHip, s.spreadAds, ads);
      sp += clamp(speed / 8.2, 0, 1) * s.moveSpread * lerp(1, 0.55, ads);
      if (this.prone && this.onGround) sp *= 0.62;
      if (this.crouched && this.onGround) sp *= 0.82;
      if (this.crouched && this.sliding) sp *= 1.75;
      if (!this.onGround) sp += s.moveSpread * 1.6 + 1.2;
      sp += this.suppressed * 0.75;
      sp *= this.injurySpreadMul * (this.staggerT > 0 ? 1.35 : 1);
      // v8: sustained fire blooms the cone; heavy barrel heat / movement makes it worse, crouch-brace tames it
      const bloomK = (s.spreadBloom || 0) * (this.braceT > 0 ? 0.55 : 1) * (this.prone ? 0.7 : this.crouched && this.onGround ? 0.78 : 1);
      sp += Math.min(s.bloomCap || 2.2, (this.recoilHeat || 0) * bloomK * 0.34);
      if (this.skillBuffT > 0) sp *= 0.9;
      return Math.max(0.01, sp);
    }
    falloff(dist, s) {
      if (dist <= s.rangeStart) return 1;
      const t = clamp((dist - s.rangeStart) / Math.max(1, s.rangeEnd - s.rangeStart), 0, 1);
      return lerp(1, s.minMult, t);
    }
    damageCollider(c, dmg, point, normal) {
      if (!c.destructible || c.destroyed) return;
      c.hp -= dmg; c.mesh.scale.set(1, clamp(c.hp / c.maxHp, 0.45, 1), 1);
      c.mesh.position.y = c.bottom + (c.top - c.bottom) * clamp(c.hp / c.maxHp, 0.45, 1) / 2;
      c.mesh.updateMatrix?.();
      FX.sparkBurst(point, normal, 5, 0xc08c5a, 3.6, 0.045, 9, 0.45, 0.7);
      if (c.hp <= 0) {
        c.destroyed = true; c.solid = false; c.blocksBullets = false; c.mesh.visible = false;
        FX.sparkBurst({ x: (c.minX + c.maxX) / 2, y: c.top * 0.55, z: (c.minZ + c.maxZ) / 2 }, { x: 0, y: 1, z: 0 }, 16, 0xa97d52, 4.8, 0.07, 8, 0.8, 0.6);
        AudioSys.impact(0); BP.toast('轻掩体已摧毁', 'info', 1100);
        if (G.stats) G.stats.coversDestroyed = (G.stats.coversDestroyed || 0) + 1;
      }
    }
    // v8: role identity active ability (Z). Kept simple and CPU-cheap.
    useRoleAbility() {
      const p = this; if (this.dead || this.roleSkillCd > 0) { if (this.roleSkillCd > 0) BP.toast(`${this.roleLabel}技能冷却中 · ${Math.ceil(this.roleSkillCd)}s`, 'info', 1200); return false; }
      const rid = this.roleId;
      if (rid === 'leader') {
        // 队长激励：短暂稳住后坐力
        this.braceT = 5; this.roleSkillCd = this.roleSkillMax; BP.toast('队长口令：稳住射击 · 5 秒内后坐力 -48%', 'good', 2000); BP.radio('小队频道', '听我口令，稳住射击！', 1800); AudioSys.ui();
      } else if (rid === 'heavy') {
        this.braceT = 6; this.recoilHeat = 0; this.roleSkillCd = this.roleSkillMax; BP.toast('重武器手：架枪压制 · 6 秒后坐力 -48%', 'good', 2000); AudioSys.reload('start', false);
      } else if (rid === 'drone') {
        if (BP.Director && BP.Director.playerDroneRecon) BP.Director.playerDroneRecon();
        this.roleSkillCd = this.roleSkillMax;
      } else if (rid === 'medic') {
        const p0 = G.player; let healed = 0;
        if (p0) { p0.hp = Math.min(p0.maxHp, p0.hp + 28); healed++; }
        for (const a of G.allies) { if (a.alive && !a.downed) { const d = Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z); if (d < 11) { a.hp = Math.min(a.maxHp, a.hp + 30); healed++; } } }
        this.roleSkillCd = this.roleSkillMax; BP.toast(`卫生员：战地急救 · 治疗 ${healed} 名队员`, 'good', 2200); BP.radio('卫生员频道', '急救包已展开，附近队员包扎完毕。', 1900); AudioSys.ui();
      } else if (rid === 'at') {
        // 反装甲手：快速补给 1 发破甲火箭（若主武器是 AT-9）
        const w = this.weapons.primary; if (w && w.s.id === 'at') { w.reserve = Math.min(w.reserve + 1, 8); BP.toast('反装甲手：备用破甲弹 +1', 'good', 1900); } else BP.toast('反装甲手：检查反装甲武器与弹药', 'info', 1600);
        this.roleSkillCd = this.roleSkillMax; AudioSys.reload('start', false);
      } else if (rid === 'marksman') {
        this.braceT = 4; this.recoilHeat = 0; this.roleSkillCd = this.roleSkillMax; BP.toast('精确射手：屏息 · 4 秒后坐力 -48%', 'good', 1800); AudioSys.ui();
      } else if (rid === 'breacher') {
        this.grenades += 1; this.roleSkillCd = this.roleSkillMax; BP.toast('爆破手：追加 1 枚破片手雷', 'good', 1900); AudioSys.ui();
      } else {
        this.braceT = 3; this.roleSkillCd = this.roleSkillMax; BP.toast('步枪手：短点射姿态 · 3 秒后坐力 -48%', 'info', 1700);
      }
      return true;
    }
    throwGrenade() {
      if (this.dead || this.grenades <= 0 || this.grenadeCd > 0 || this.throwing) { if (this.grenades <= 0) BP.toast('手雷已耗尽', 'warn'); return false; }
      this.grenades--; this.grenadeCd = 1.0;
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const dir = new THREE.Vector3(-Math.sin(this.yaw) * cp, sp, -Math.cos(this.yaw) * cp);
      const origin = new THREE.Vector3(this.pos.x + dir.x * 0.5, this.pos.y + this.eyeHeight - 0.12, this.pos.z + dir.z * 0.5);
      const gs = 11 * (this.grenadeRangeMul || 1);
      if (BP.Director) BP.Director.spawnGrenade(origin, new THREE.Vector3(dir.x * gs + this.vel.x * .4, dir.y * gs + 3.6, dir.z * gs + this.vel.z * .4), 2.2, 'player');
      this.throwing = 0.55; AudioSys.switchWeapon();
      return true;
    }
    melee() {
      if (this.dead || this.meleeCd > 0 || this.switchState) return false;
      this.meleeCd = 0.68; this.meleeT = 0;
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const dir = new THREE.Vector3(-Math.sin(this.yaw) * cp, sp, -Math.cos(this.yaw) * cp);
      let best = null, bestD = 3.0;
      for (const en of G.enemies) {
        if (!en.alive) continue;
        const dx = en.pos.x - this.pos.x, dz = en.pos.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d < bestD && (dx * dir.x + dz * dir.z) / (d || 1) > 0.45 && Math.abs((en.pos.y + 1.2) - (this.pos.y + 1.2)) < 2.2) { best = en; bestD = d; }
      }
      if (best) {
        const pt = new THREE.Vector3(best.pos.x, best.pos.y + 1.3, best.pos.z);
        const res = best.takeDamage(85, 'chest', { point: pt, weapon: { name: '近战', dmg: 85, pen: 0.3 }, melee: true, dir, source: this, sourceType: 'melee' });
        if (res && res.dealt > 0) {
          this.stats.damage += res.dealt;
          FX.damageNumber(pt, res.dealt, false, res.killed);
          if (res.killed) { this.stats.kills++; this.stats.meleeKills++; if (BP.Director) BP.Director.onEnemyKilled(best, { source: 'melee', weaponName: '近战', head: false }); }
          BP.uiHitmarker && BP.uiHitmarker(false, res.killed); AudioSys.hit(false, res.killed);
          best.stun(0.35);
        }
      }
      return true;
    }

    // ---- Main update ------------------------------------------------------
    update(dt) {
      if (!this.weapon) return;
      if (this.vehicleRef) { if (BP.VehicleSys) BP.VehicleSys.updateOccupied(this, dt); return; }
      const w = this.weapon;
      // timers
      this.shotTimer = Math.max(0, this.shotTimer - dt);
      this.meleeCd = Math.max(0, this.meleeCd - dt); this.grenadeCd = Math.max(0, this.grenadeCd - dt);
      this.slideCd = Math.max(0, this.slideCd - dt); this.skillCd = Math.max(0, this.skillCd - dt); this.skillBuffT = Math.max(0, this.skillBuffT - dt); this.scanT = Math.max(0, this.scanT - dt);
      this.grenadeCd = Math.max(0, this.grenadeCd - dt); if (this.throwing > 0) this.throwing -= dt;
      this.autoReloadDelay = Math.max(0, this.autoReloadDelay - dt);
      this.suppressed = Math.max(0, this.suppressed - dt * 1.6);
      this.inCombatAt = Math.max(-99, G.runTime - 99); // no-op; kept for clarity
      // skill cooldown quick reset on new mission handled in spawn
      // combat state timer (lastDamageAt / lastFireAt compared to runTime)
      // health regen / stim
      if (this.healing > 0) {
        const add = Math.min(this.healRate * dt, this.maxHp - this.hp); this.hp += add; this.healing -= dt;
        this.bleed = 0; if (this.healing <= 0) this.updateInjury(false);
      } else if (G.runTime - this.lastDamageAt > 6 && this.hp < (this.operatorId === 'support' ? 85 : 70)) {
        this.hp = Math.min(this.operatorId === 'support' ? 85 : 70, this.hp + 7.5 * dt);
      }
      // v0.12 受伤状态：僵直衰减 + 重伤持续流血（刺激剂/治疗可止血）
      if (this.staggerT > 0) this.staggerT = Math.max(0, this.staggerT - dt);
      // v0.12 拖拽伤员 / 自行包扎的短期减速
      if (G.dragT > 0) { G.dragT = Math.max(0, G.dragT - dt); if (G.dragT <= 0 && G.dragMate) { G.dragMate.carried = false; G.dragMate = null; BP.toast('已把伤员拖到相对安全的位置', 'good', 2000); } }
      if (G.selfTriageT > 0) G.selfTriageT = Math.max(0, G.selfTriageT - dt);
      if (this.injury >= 2 && this.bleed > 0 && !this.dead) {
        this.hp -= this.bleed * dt;
        this._injTick = (this._injTick || 0) + dt;
        if (this._injTick > 0.6) { this._injTick = 0; if (this.hp > 0) this.updateInjury(false); }
        if (this.hp <= 0) { this.hp = 0; this.die(); }
      }
      // v8 role ability cooldown / brace / recoil heat decay
      if (this.roleSkillCd > 0) this.roleSkillCd = Math.max(0, this.roleSkillCd - dt);
      if (this.braceT > 0) this.braceT = Math.max(0, this.braceT - dt);
      this.recoilHeat = Math.max(0, this.recoilHeat - dt * (this.recoilHeat > 8 ? 9 : 4.2));
      // damage indicators
      for (const d of this.damageDirs) d.t -= dt; this.damageDirs = this.damageDirs.filter(d => d.t > 0);
      // command point regeneration
      this.cpTimer += dt; if (this.cpTimer >= 15 && this.cp < this.maxCp) { this.cp++; this.cpTimer = 0; BP.toast('指挥点 +1', 'info', 1000); }

      if (this.dead) { this.eye = damp(this.eye, 0.38, 4, dt); this.updateCamera(dt); this.updateViewmodel(dt); return; }

      // ---- Input-driven weapon actions ----
      if (Input.justKeys.has('KeyR')) this.startReload();
      if (Input.justKeys.has('KeyI')) this.startInspect();
      if (Input.justKeys.has('KeyG')) this.throwGrenade();
      if (Input.justKeys.has('KeyV')) this.melee();
      if (Input.justKeys.has('KeyH')) this.useStim();
      if (Input.justKeys.has('KeyE')) this.useSkill();
      if (Input.justKeys.has('KeyZ')) this.useRoleAbility();
      if (Input.justKeys.has('KeyQ')) this.switchTo(this.lastSlot);
      if (Input.justKeys.has('Digit1')) this.switchTo('primary');
      if (Input.justKeys.has('Digit2')) this.switchTo('primary2');
      if (Input.justKeys.has('Digit3')) this.switchTo('sidearm');
      for (const code of ['Digit4', 'Digit5', 'Digit6']) {
        if (Input.justKeys.has(code)) { if (!this._slotWarned || G.runTime - this._slotWarned > 3) { this._slotWarned = G.runTime; BP.toast(`槽位 ${code.slice(-1)} 未装备 · 战前部署可更换主武器`, 'info', 1600); } }
      }
      if (Input.wheel !== 0) { const order = ['primary', 'primary2', 'sidearm']; const ni = (order.indexOf(this.current) + (Input.wheel > 0 ? 1 : 2)) % 3; this.switchTo(order[ni]); }

      // ---- v0.15 两栖：入水检测 / 游泳 / 潜泳 / 氧气 ----
      const SEA_Y = -0.58;
      if (!this.swimming) {
        const overWater = !BP.onLand(this.pos.x, this.pos.z);
        // 从码头/栈桥边缘走出或从低处落入海面时转入游泳状态（舷高约 0.9m，正常行走不会穿越水岸）
        if (overWater && (this.pos.y < 0.12 || (!this.onGround && this.pos.y < 0.3))) {
          this.swimming = true; this.onGround = false; this.prone = false; this.proneAmt = 0; this.crouched = false; this.crouchAmt = 0; this.sprinting = false; this.sliding = false;
          this.submerged = false; this.pos.y = -1.85; this.vel.set(0, 0, 0); this.oxygen = Math.max(this.oxygen, 55); this.depth = 0;
          if (G.runTime - (this._swimInAt || -99) > 2) { this._swimInAt = G.runTime; BP.toast && BP.toast('已入水 · W 游动 / Shift 加速 / Ctrl 下潜 / Space 上浮 · 数字键 2 的 QBS-06 水下步枪可开火', 'info', 3000); }
          if (BP.Director) BP.Director.noise(this.pos, 6);
        }
      }
      if (this.swimming) {
        const fwdX = -Math.sin(this.yaw), fwdZ = -Math.cos(this.yaw), rightX = Math.cos(this.yaw), rightZ = -Math.sin(this.yaw);
        this.sprinting = false; this.crouched = false; this.prone = false; this.sliding = false; this.onGround = false; this.standT = 0;
        this.crouchAmt = damp(this.crouchAmt, 0, 10, dt); this.proneAmt = damp(this.proneAmt, 0, 8, dt);
        this.bobAmp = damp(this.bobAmp, 0, 8, dt);
        const swimX = (Input.down('KeyD') ? 1 : 0) - (Input.down('KeyA') ? 1 : 0), swimZ = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0);
        const brisk = Input.down('ShiftLeft') || Input.down('ShiftRight');
        const dive = Input.down('ControlLeft') || Input.down('ControlRight') || Input.down('KeyC');
        const rise = Input.down('Space') || Input.down('KeyE') && false;
        // 上浮 / 下潜（Ctrl 或 C 下潜，Space 上浮；松开时缓慢回浮）
        if (dive) this.pos.y = approach(this.pos.y, -5.8, 2.7 * dt);
        else if (rise) this.pos.y = approach(this.pos.y, -1.85, 3.6 * dt);
        else if (this.pos.y < -1.85) this.pos.y = Math.min(-1.85, this.pos.y + 0.5 * dt);
        let swx = fwdX * swimZ + rightX * swimX, swz = fwdZ * swimZ + rightZ * swimX; const swl = Math.hypot(swx, swz); if (swl > 0.001) { swx /= swl; swz /= swl; }
        const swimSpd = (brisk ? 4.5 : 3.2) * (dive ? 0.78 : 1) * this.injurySpeedMul * (this.staggerT > 0 ? 0.8 : 1) * (G.dragT > 0 ? 0.6 : 1);
        this.vel.x = approach(this.vel.x, swx * swimSpd, 18 * dt); this.vel.z = approach(this.vel.z, swz * swimSpd, 18 * dt); this.vel.y = 0;
        const WB = G.world.bounds;
        let nx = clamp(this.pos.x + this.vel.x * dt, WB.minX + 1.5, WB.maxX - 1.5), nz = clamp(this.pos.z + this.vel.z * dt, WB.minZ + 1.5, WB.maxZ - 1.5);
        // 靠岸：游到浅滩/码头边且接近水面时自动上岸
        if (BP.onLand(nx, nz) && this.pos.y > -2.5) {
          const shoreY = BP.spawnFloorAt ? BP.spawnFloorAt(nx, nz) : 0;
          if (shoreY <= 0.9) {
            this.pos.x = nx; this.pos.z = nz; this.pos.y = shoreY + 0.02; this.swimming = false; this.submerged = false; this.onGround = true; this.vel.set(0, 0, 0);
            BP.toast && BP.toast('已上岸', 'good', 1200);
          } else { this.vel.x *= -0.2; this.vel.z *= -0.2; }
        } else { this.pos.x = nx; this.pos.z = nz; }
        const headY = this.pos.y + 1.45;
        this.submerged = headY < SEA_Y - 0.12;
        this.depth = Math.max(0, SEA_Y - headY);
        if (this.submerged) {
          if (G.runTime - this.lastDamageAt > 5) this.oxygen -= dt * 6.8; // 刚受击时屏息更稳
          if (this.oxygen <= 0) {
            this.oxygen = 0; this.hp -= 8.5 * dt; this._drownT = (this._drownT || 0) + dt;
            if (this._drownT > 1.3) { this._drownT = 0; BP.toast && BP.toast('缺氧！立即按 Space 上浮换气', 'danger', 1600); }
            if (this.hp <= 0) { this.hp = 0; this.die(); }
          }
        } else { this.oxygen = Math.min(100, this.oxygen + dt * 30); this._drownT = 0; }
        if (brisk && Math.hypot(this.vel.x, this.vel.z) > 1.2) { this.stepDist += Math.hypot(this.vel.x, this.vel.z) * dt; if (this.stepDist > 2.4) { this.stepDist = 0; AudioSys.step && AudioSys.step(false, 'water'); if (BP.Director) BP.Director.noise(this.pos, 3); } }
      } else {
      // ---- Crouch / slide / jump ----
      const wantSprint = Input.down('ShiftLeft') || Input.down('ShiftRight');
      const ctrlPressed = Input.justKeys.has('ControlLeft') || Input.justKeys.has('ControlRight');
      const speedNow = Math.hypot(this.vel.x, this.vel.z);
      if (ctrlPressed && this.onGround && !this.sliding && this.slideCd <= 0 && this.crouchAmt < 0.3 && speedNow > 5.6) {
        this.sliding = true; this.slideT = 0.72; this.slideCd = 1.3; this.crouched = true;
        const sd = speedNow > 0.1 ? new THREE.Vector3(this.vel.x / speedNow, 0, this.vel.z / speedNow) : new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        this.slideDir.copy(sd); this.vel.x = sd.x * Math.max(SLIDE_START, speedNow); this.vel.z = sd.z * Math.max(SLIDE_START, speedNow);
        AudioSys.step(true); if (BP.Director) BP.Director.noise(this.pos, 8);
      }
      const holdCrouch = Input.down('KeyC');
      if (Input.justKeys.has('KeyB') && this.onGround && !this.sliding) {
        if (this.prone) {
          if (!BP.collidesAt(this.pos.x, this.pos.z, this.pos.y, H_CROUCH, RADIUS, STEP)) { this.prone = false; this.crouched = true; this.standT = 0.35; }
          else BP.toast('上方空间不足，无法起身', 'warn', 1200);
        } else {
          this.prone = true; this.crouched = false; this.sprinting = false;
          if (BP.Director) BP.Director.noise(this.pos, 2);
        }
      }
      if (this.prone && holdCrouch && !this.sliding) { this.prone = false; this.standT = 0.3; }
      const wantCrouch = (holdCrouch || this.sliding) && !this.prone;
      if (wantCrouch) this.crouched = true;
      else if (this.crouched && !this.prone) {
        if (!BP.collidesAt(this.pos.x, this.pos.z, this.pos.y, H_STAND, RADIUS, STEP)) this.crouched = false;
      }
      if (this.sliding) {
        this.slideT -= dt; if (this.slideT <= 0) { this.sliding = false; if (!holdCrouch) this.crouched = this.crouched && false; }
      }
      if (this.standT > 0) this.standT = Math.max(0, this.standT - dt);
      this.crouchAmt = damp(this.crouchAmt, this.crouched ? 1 : 0, 12, dt);
      this.proneAmt = damp(this.proneAmt, this.prone ? 1 : 0, 9, dt);

      // ---- Movement ----
      const fwdX = -Math.sin(this.yaw), fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw), rightZ = -Math.sin(this.yaw);
      let ix = 0, iz = 0;
      if (Input.down('KeyW')) iz += 1; if (Input.down('KeyS')) iz -= 1; if (Input.down('KeyD')) ix += 1; if (Input.down('KeyA')) ix -= 1;
      let wishX = fwdX * iz + rightX * ix, wishZ = fwdZ * iz + rightZ * ix; const wl = Math.hypot(wishX, wishZ);
      if (wl > 0.001) { wishX /= wl; wishZ /= wl; }
      this.sprinting = wantSprint && iz > 0 && wl > 0 && !this.crouched && !this.prone && !this.sliding && !this.dead && this.healing <= 0 && (this.adsActive === false || this.adsT < 0.2) && this.meleeT < 0 && this.staggerT <= 0;
      const spdMul = (w.s.moveMul || 1) * (this.moveBonus || 1) * (this.skillBuffT > 0 ? 1.25 : 1) * (this.healing > 0 ? 0.8 : 1) * (this.adsT > 0.5 ? 0.72 : 1) * this.injurySpeedMul * (this.staggerT > 0 ? 0.85 : 1) * (G.selfTriageT > 0 ? 0.82 : 1);
      let maxSpeed = this.sliding ? 10.4 : this.prone ? PRONE : this.crouched ? CROUCH : this.sprinting ? SPRINT : WALK;
      maxSpeed *= spdMul;
      if (this.sliding) {
        const decay = 2.4; this.vel.x *= Math.max(0, 1 - decay * dt * 0.35); this.vel.z *= Math.max(0, 1 - decay * dt * 0.35);
        if (wl > 0.1) { this.vel.x += wishX * 5.5 * dt; this.vel.z += wishZ * 5.5 * dt; }
      } else if (this.onGround) {
        const tx = wishX * maxSpeed, tz = wishZ * maxSpeed;
        const acc = wl > 0 ? 48 : 40;
        this.vel.x = approach(this.vel.x, tx, acc * dt); this.vel.z = approach(this.vel.z, tz, acc * dt);
        if (wl < 0.05) { const f = Math.max(0, 1 - 11 * dt); this.vel.x *= f; this.vel.z *= f; }
      } else {
        if (wl > 0.05) { this.vel.x += (wishX * maxSpeed - this.vel.x) * clamp(1.6 * dt, 0, 1); this.vel.z += (wishZ * maxSpeed - this.vel.z) * clamp(1.6 * dt, 0, 1); }
      }
      // Jump
      if ((Input.justKeys.has('Space') || Input.down('Space') && !this._jumpHeld) && this.onGround && !this.sliding) {
        if (this.crouched && BP.collidesAt(this.pos.x, this.pos.z, this.pos.y, H_STAND, RADIUS, STEP)) { /* no room */ }
        else { this.vel.y = JUMP; this.onGround = false; this.crouched = false; AudioSys.jump(); if (BP.Director) BP.Director.noise(this.pos, 5); }
      }
      this._jumpHeld = Input.down('Space');
      // Horizontal move with collision (x then z)
      const height = this.crouched ? H_CROUCH : H_STAND;
      const nx = this.pos.x + this.vel.x * dt;
      if (!BP.collidesAt(nx, this.pos.z, this.pos.y + 0.02, height, RADIUS, STEP)) this.pos.x = nx; else this.vel.x = 0;
      const nz = this.pos.z + this.vel.z * dt;
      if (!BP.collidesAt(this.pos.x, nz, this.pos.y + 0.02, height, RADIUS, STEP)) this.pos.z = nz; else this.vel.z = 0;
      // vertical
      const floor = BP.floorAt(this.pos.x, this.pos.z, this.pos.y, STEP);
      const overWaterNow = !BP.onLand(this.pos.x, this.pos.z);
      if (overWaterNow && this.pos.y < 0.72 && floor <= 0.02) {
        // 跳/跌入水面：直接进入游泳状态（海面 y=-0.58，浮游姿态 y=-1.85）
        this.swimming = true; this.submerged = false; this.onGround = false; this.pos.y = Math.min(this.pos.y, -1.85); this.vel.set(0, 0, 0); this.oxygen = Math.max(this.oxygen, 55);
        if (G.runTime - (this._swimInAt || -99) > 2) { this._swimInAt = G.runTime; BP.toast && BP.toast('已入水 · W 游动 / Shift 加速 / Ctrl 下潜 / Space 上浮 · 2 号槽 QBS-06 可开火', 'info', 3000); }
      } else {
      if (this.onGround) {
        if (floor < this.pos.y - 0.12) { this.onGround = false; }
        else if (floor > this.pos.y) { this.pos.y = Math.min(floor, this.pos.y + 6 * dt + 0.01); if (floor - this.pos.y < 0.03) this.pos.y = floor; }
        else this.pos.y = floor;
      }
      if (!this.onGround) {
        this.vel.y -= GRAVITY * dt; this.pos.y += this.vel.y * dt;
        const fl = BP.floorAt(this.pos.x, this.pos.z, this.pos.y, STEP);
        if (this.pos.y <= fl) {
          const impact = -this.vel.y; this.pos.y = fl; this.vel.y = 0; this.onGround = true;
          if (impact > 2.5) { this.landVel = -Math.min(0.9, impact * 0.045); this.shake = Math.min(1, this.shake + Math.min(0.45, impact * 0.035)); AudioSys.land(impact > 7); if (BP.Director) BP.Director.noise(this.pos, impact > 7 ? 10 : 5); }
        }
      } else {
        const fl2 = BP.floorAt(this.pos.x, this.pos.z, this.pos.y + 0.05, 0.2);
        if (fl2 < this.pos.y - 0.2) { this.onGround = false; }
      }
      }
      // footsteps & bob
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (this.onGround && hs > 0.6) {
        this.stepDist += hs * dt; const stride = this.sprinting ? 2.75 : this.crouched ? 1.9 : 2.25;
        if (this.stepDist >= stride) {
          this.stepDist = 0; AudioSys.step(this.sprinting, this.pos.y > 2 ? 'metal' : 'concrete');
          if (BP.Director && !this.crouched) BP.Director.noise(this.pos, this.sprinting ? 9 : 4.5);
        }
        this.bobAmp = damp(this.bobAmp, clamp(hs / 7.2, 0.25, 1), 8, dt);
        this.bobPhase += dt * (this.sprinting ? 12.6 : this.crouched ? 7.2 : 9.6) * clamp(hs / 5.4, 0.55, 1.35);
      } else { this.bobAmp = damp(this.bobAmp, 0, 8, dt); }
      // landing dip spring
      this.landVel += (-this.landDip * 90 - this.landVel * 14) * dt; this.landDip += this.landVel * dt;
      }

      // ---- ADS ----
      this.adsActive = (Input.adsDown && !this.sprinting && !this.sliding && !this.swimming && this.meleeT < 0 && this.healing <= 0 && this.grenadeCd < 0.5);
      const canAds = this.adsActive && !this.switchState && (w.state === 'ready' || (w.state === 'reloading' && false));
      const adsTarget = canAds ? 1 : 0;
      const adsRate = 1 / Math.max(0.06, w.s.adsTime * (this.operatorId === 'expert' ? 0.82 : 1));
      this.adsT = approach(this.adsT, adsTarget, adsRate * dt);
      this.sprintT = damp(this.sprintT, (this.sprinting && this.adsT < 0.1 && this.meleeT < 0) ? 1 : 0, 11, dt);

      // ---- Weapon state machine ----
      this.updateWeaponSM(dt);

      // ---- Trigger logic ----
      this.triggerEdge = Input.firePressed;
      this.triggerHeld = Input.mouseDown;
      if (!this.switchState && this.healing <= 0) {
        const canTrigger = w.state === 'ready' && this.shotTimer <= 0 && this.meleeT < 0;
        if (canTrigger) {
          if (w.s.auto && Input.mouseDown) this.tryFire();
          else if (!w.s.auto && Input.firePressed) this.tryFire();
        } else if (w.ammo <= 0 && Input.firePressed) { this.tryFire(); }
      }
      // auto reload when empty after failed shot
      if (this.autoReloadDelay > 0 && this.autoReloadDelay <= dt * 1.5 && w.ammo <= 0 && w.reserve > 0 && !this.switchState && w.state === 'ready') this.startReload();
      // melee animation timer
      if (this.meleeT >= 0) { this.meleeT += dt; if (this.meleeT > 0.5) this.meleeT = -1; }

      // v8: recoil recovery after burst pause (weapon-specific settle rate; crouch/brace settle faster)
      if (G.runTime - this.lastFireAt > 0.14 && (this.recoilDebtP > 0.0001 || Math.abs(this.recoilDebtY) > 0.0001)) {
        const recRate = (w.s.recoilRecover || 6.5) * (this.crouched && this.onGround ? 1.12 : 1) * (this.braceT > 0 ? 1.25 : 1) * 0.82;
        const k = 1 - Math.exp(-recRate * dt);
        const rp = this.recoilDebtP * k, ry = this.recoilDebtY * k;
        this.pitch = clamp(this.pitch - rp, -1.45, 1.45); this.yaw -= ry; this.recoilDebtP -= rp; this.recoilDebtY -= ry;
      }

      // ---- Camera / viewmodel ----
      this.updateCamera(dt);
      this.updateViewmodel(dt);
      // sway from mouse
      this.swayX = damp(this.swayX, clamp(Input.mouseDX * 0.0009, -0.09, 0.09), 10, dt);
      this.swayY = damp(this.swayY, clamp(Input.mouseDY * 0.0009, -0.07, 0.07), 10, dt);
    }

    updateWeaponSM(dt) {
      // switching
      if (this.switchState) {
        const sw = this.switchState; sw.t += dt;
        if (!sw.swapped && sw.t >= sw.dur * 0.5) {
          sw.swapped = true;
          const old = this.weapons[sw.from], next = this.weapons[sw.to];
          if (old && old.group.parent === this.anchor) this.anchor.remove(old.group);
          old.flash.visible = false;
          if (next.group.parent !== this.anchor) this.anchor.add(next.group);
          this.current = sw.to;
          next.flash.visible = false;
        }
        if (sw.t >= sw.dur) this.finishSwitch();
      }
      const w = this.weapon;
      // flash
      if (w.flashT > 0) { w.flashT -= dt; if (w.flashT <= 0) w.flash.visible = false; else w.flash.material && (w.flash.material.opacity = 0.9); }
      if (w.boltT > 0) { w.boltT -= dt; if (!w.boltPlayed && w.boltT <= (w.s.bolt ? 0.2 : 0.12)) { w.boltPlayed = true; AudioSys.reload('bolt', false); } }
      if (w.state === 'reloading') {
        w.t += dt; const p = clamp(w.t / w.dur, 0, 1);
        if (!w.events.magout && p > 0.16) { w.events.magout = true; AudioSys.reload('magout'); }
        if (!w.events.magin && p > 0.58) { w.events.magin = true; AudioSys.reload('magin'); }
        if (!w.events.bolt && w.reloadEmpty && p > 0.83) { w.events.bolt = true; AudioSys.reload('bolt'); }
        if (p >= 1) {
          const need = w.s.mag - w.ammo, take = Math.min(need, w.reserve); w.ammo += take; w.reserve -= take;
          w.state = 'ready'; w.t = 0; w.burstIndex = 0; AudioSys.reload('done');
          if (w.ammo === 0) BP.toast('备弹耗尽', 'warn', 1500);
        }
      } else if (w.state === 'inspecting') {
        w.t += dt; if (w.t >= w.dur || Input.firePressed || Input.mouseDown) { w.state = 'ready'; w.t = 0; }
      } else {
        // idle
        if (G.runTime - w.lastShotAt > 0.35) w.burstIndex = 0;
      }
    }

    updateCamera(dt, instant = false) {
      const cam = G.camera; if (!cam) return;
      this.eye = instant ? this.eyeHeight : damp(this.eye, this.eyeHeight, 13, dt);
      const moving = this.bobAmp;
      const bobScale = lerp(1, 0.25, this.adsT);
      const bobX = Math.sin(this.bobPhase) * 0.022 * moving * bobScale;
      const bobY = Math.abs(Math.cos(this.bobPhase)) * 0.032 * moving * bobScale;
      // shake
      this.shake = Math.max(0, this.shake - dt * 1.9); this.shakeT += dt * 31;
      const sh = this.shake * this.shake * ((G.settings && G.settings.screenShake) ?? 1);
      const rm = (G.settings && G.settings.reducedMotion) ? 0.3 : 1;
      const shakeP = Math.sin(this.shakeT * 1.3) * 0.016 * sh * rm, shakeY = Math.cos(this.shakeT * 1.7) * 0.014 * sh * rm, shakeR = Math.sin(this.shakeT * 0.9) * 0.02 * sh * rm;
      const deadDrop = this.dead ? (1 - clamp(this.eye / EYE_STAND, 0, 1)) * 0.5 : 0;
      const sup = this.suppressed;
      const supSway = Math.sin(G.time * 7.3) * 0.0035 * sup + Math.sin(G.time * 2.1) * 0.006 * sup;
      cam.position.set(this.pos.x + Math.cos(this.yaw) * bobX + Math.sin(this.shakeT) * 0.012 * sh * rm, this.pos.y + this.eye + bobY + this.landDip - deadDrop, this.pos.z - Math.sin(this.yaw) * bobX);
      cam.rotation.set(this.pitch + shakeP + supSway, this.yaw + shakeY, shakeR + (this.sliding ? 0.035 : 0) + Math.sin(this.bobPhase) * 0.004 * moving, 'YXZ');
      // FOV
      const base = this.baseFov;
      let fov = lerp(base + (this.sprinting ? 6 : 0) + (this.sliding ? 5 : 0), this.weapon.s.adsFov, this.adsT);
      fov = damp(cam.fov, fov, 12, dt);
      if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld(true);
      // scope toggle
      const scoped = !!(this.weapon.s.scope && this.adsT > 0.75 && !this.switchState);
      if (scoped !== this._scopedState) { this._scopedState = scoped; BP.uiScope && BP.uiScope(scoped); }
    }

    updateViewmodel(dt) {
      const w = this.weapon; if (!w) return;
      const g = w.group;
      // decay springs
      this.kickZ = damp(this.kickZ, 0, 12, dt); this.kickRX = damp(this.kickRX, 0, 11, dt); this.kickRZ = damp(this.kickRZ, 0, 10, dt); this.kickRY = damp(this.kickRY, 0, 10, dt);
      const adsE = easeOut(this.adsT);
      const rail = this.sliding ? 1 : 0;
      let px = lerp(w.hipPos.x, w.adsPos.x, adsE), py = lerp(w.hipPos.y, w.adsPos.y, adsE), pz = lerp(w.hipPos.z, w.adsPos.z, adsE);
      let rx = 0, ry = 0, rz = 0;
      // bob + sway
      const bobS = (1 - adsE * 0.82) * this.bobAmp;
      px += Math.sin(this.bobPhase) * 0.012 * bobS; py += -Math.abs(Math.cos(this.bobPhase)) * 0.011 * bobS;
      px += -this.swayX * (1 - adsE * 0.55); py += this.swayY * (1 - adsE * 0.55); rx += this.swayY * 0.7; ry += -this.swayX * 1.1; rz += -this.swayX * 0.9;
      // sprint pose
      if (this.sprintT > 0.001) {
        px += 0.035 * this.sprintT; py += -0.075 * this.sprintT; pz += 0.02 * this.sprintT;
        rx += 0.22 * this.sprintT; ry += -0.52 * this.sprintT; rz += 0.24 * this.sprintT;
      }
      // switch pose (lower / raise)
      if (this.switchState) {
        const sw = this.switchState, p = clamp(sw.t / sw.dur, 0, 1);
        // lower during the first half, then raise the new weapon during the second half
        const amp = p < 0.5 ? Math.pow(p * 2, 2) : 1 - Math.pow((p - 0.5) * 2, 2);
        py += -0.34 * amp; pz += 0.05 * amp; rx += -0.62 * amp; rz += 0.16 * amp;
      }
      // reload pose
      if (w.state === 'reloading') {
        const p = clamp(w.t / w.dur, 0, 1); const s = Math.sin(Math.PI * Math.min(1, p * 1.05));
        const kick = Math.sin(p * Math.PI * 3.0) * 0.015;
        py += -0.11 * s + kick; pz += 0.04 * s; rx += -0.32 * s; rz += 0.34 * s; ry += 0.22 * s;
      }
      // inspect pose
      if (w.state === 'inspecting') {
        const p = clamp(w.t / w.dur, 0, 1), s = Math.sin(Math.PI * p);
        px += -0.1 * s; py += 0.075 * s; pz += -0.04 * s;
        ry += 0.82 * s; rz += 0.5 * s; rx += 0.32 * s;
      }
      // melee swing
      if (this.meleeT >= 0) {
        const p = clamp(this.meleeT / 0.42, 0, 1), s = Math.sin(Math.PI * p);
        px += -0.16 * s; py += -0.05 * s; pz += -0.22 * s; ry += 0.9 * s; rz += -0.8 * s; rx += -0.35 * s;
      }
      // throw pose
      if (this.throwing > 0) { const s = Math.sin(Math.PI * clamp(1 - this.throwing / 0.55, 0, 1)); py += -0.1 * s; rz += -0.45 * s; px += -0.08 * s; }
      // recoil/land
      pz += this.kickZ; py += this.landDip * 0.35;
      rx += this.kickRX; rz += this.kickRZ; ry += this.kickRY;
      // gantry rail tilt
      rx += rail * 0.18; rz += rail * 0.16; py += rail * -0.02;
      g.position.set(px, py, pz); g.rotation.set(rx, ry, rz);
      // flash visibility mapping
      if (w.flash.visible) { w.flash.visible = w.flashT > 0; }
    }
  }

  BP.Player = Player;
  BP.WeaponRuntime = WeaponRuntime;
  BP.MOVEMENT = { WALK, SPRINT, CROUCH, GRAVITY, JUMP, STEP, H_STAND, H_CROUCH };
})();