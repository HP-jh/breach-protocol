/* ==========================================================================
   16_battlefield.js  v0.15 — Persistent Dynamic Battlefield & AI Vehicle Crews
   - 持久战区扇区（可占领/争夺）代替"凭空刷怪"的单一波次逻辑
   - 敌方兵力从固定基地真实出发：徒步巡逻队 → 装甲纵队(主战坦克+步兵) → 武直紧急升空 → 突击艇
   - 友军 AI 装甲车组：由 CPU 驾驶「铁砧」车组沿港区道路巡逻并自动压制敌人
   - 纯 CPU 逻辑 + 极低 draw call；所有动态单位受总量上限约束，保护低端设备帧率
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { clamp, damp, rand, G, FX, AudioSys } = BP;
  const THREE = window.THREE;

  const SECTORS = [
    { id: 'westgate', name: '港区西闸', x: -38, z: 4, r: 7.5, owner: 'enemy' },
    { id: 'depot', name: '货运堆场', x: -8, z: -10, r: 8.5, owner: 'enemy' },
    { id: 'fuel', name: '南侧油库', x: 4, z: 32, r: 7.5, owner: 'enemy' },
    { id: 'northgate', name: '北闸口', x: 12, z: -24, r: 7.5, owner: 'enemy' },
    { id: 'cmd', name: '中央指挥院', x: 26, z: 16, r: 7.5, owner: 'enemy' },
    { id: 'beach', name: '丛林滩头', x: 97, z: 68, r: 7.0, owner: 'enemy' },
    { id: 'outpost', name: '丛林哨站', x: 114.6, z: 64.5, r: 6.5, owner: 'enemy' },
    { id: 'relay', name: '信号塔', x: 123, z: 82, r: 6.5, owner: 'enemy' },
    { id: 'ridge', name: '北林山脊', x: 128, z: 70, r: 6.5, owner: 'enemy' }
  ];

  const Battlefield = {
    active: false, worldRef: null, sceneRef: null,
    sectors: [], states: {}, visuals: [], apc: null,
    patrolT: 20, convoyT: 34, heliT: 46, boatT: 78, slowT: 0,
    radioThrottle: {}, _secFlashT: -99,

    begin(missionDef) {
      this.active = true;
      this.slowT = 0;
      this.patrolT = 20 + rand(0, 6); this.convoyT = 32 + rand(0, 8); this.heliT = 44 + rand(0, 10); this.boatT = 76;
      this.radioThrottle = {};
      // 清理上一关的扇区可视化与 APC
      for (const v of this.visuals) { if (v.grp && v.grp.parent) v.grp.parent.remove(v.grp); }
      this.visuals = [];
      if (this.apc && this.apc.root && this.apc.root.parent) this.apc.root.parent.remove(this.apc.root);
      this.apc = null;
      this.worldRef = G.world; this.sceneRef = G.world && G.world.scene;
      // 扇区初始归属：开放世界沿用存档占领；线性任务按任务开局重置为敌方/中立
      const prog = (G.save && G.save.progress) || {};
      const cap = prog.capturedSectors || {};
      const isOpen = !!(missionDef && missionDef.openWorld);
      this.sectors = SECTORS.map(s => ({ ...s }));
      this.states = {};
      for (const s of this.sectors) this.states[s.id] = { owner: (isOpen && cap[s.id]) ? 'friendly' : s.owner, holdT: 0, contested: false };
      this.buildVisuals();
      this.spawnAPC();
    },

    buildVisuals() {
      if (!this.sceneRef) return;
      const COL = { friendly: 0x4adbe2, enemy: 0xff5648, neutral: 0xf0ad2f };
      for (const s of this.sectors) {
        const grp = new THREE.Group();
        const st = this.states[s.id];
        const col = COL[st.owner] || COL.enemy;
        const ring = new THREE.Mesh(new THREE.RingGeometry(s.r - 0.22, s.r, 36), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(s.x, 0.07, s.z); grp.add(ring);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 3.8, 6), new THREE.MeshPhongMaterial({ color: 0x9fb1b8 })); pole.position.set(s.x, 1.9, s.z); grp.add(pole);
        const fm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide });
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.58), fm); flag.position.set(s.x + 0.5, 3.45, s.z); flag.rotation.y = 0.25; grp.add(flag);
        const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), new THREE.MeshBasicMaterial({ color: col })); mark.position.set(s.x, 4.15, s.z); grp.add(mark);
        this.sceneRef.add(grp);
        this.visuals.push({ id: s.id, grp, ring, flag, flagMat: fm, ringMat: ring.material, markMat: mark.material });
      }
    },
    refreshSectorVisual(id) {
      const st = this.states[id]; const v = this.visuals.find(x => x.id === id); if (!st || !v) return;
      const col = st.owner === 'friendly' ? 0x4adbe2 : st.owner === 'neutral' ? 0xf0ad2f : 0xff5648;
      v.flagMat.color.setHex(col); v.ringMat.color.setHex(col); v.markMat.color.setHex(col);
    },

    // ---- 敌方兵力：全部从固定基地真实出发 ------------------------------------
    enemyBases() {
      if (!BP.Bases) return [];
      return BP.Bases.defs.filter(b => BP.Bases.ownerOf(b.id) === 'enemy');
    },
    nearestOwnedBase(x, z) {
      let best = null, bd = 1e9;
      for (const b of this.enemyBases()) { const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } }
      return best;
    },
    dynCount() { return (G.enemies || []).filter(e => e.alive && e._dyn).length; },
    say(key, minGap, fn) { const now = G.runTime || 0; if ((this.radioThrottle[key] || -999) + minGap < now) { this.radioThrottle[key] = now; fn(); } },

    assignWaypoint(e, x, z, searchT) {
      if (!e || !e.alive || e.state !== 'idle') return;
      const nf = BP.navNearestFree ? BP.navNearestFree(x, z, 4) : { x, z };
      e.state = 'search'; e.searchT = searchT || 999; e.lastKnown.set(nf.x, 0, nf.z); e.setPath(nf.x, nf.z);
    },

    requestPatrol(force) {
      const p = G.player; if (!p || p.dead || G.mode !== 'playing') return null;
      if (!force && ((G.enemies || []).length > 44 || this.dynCount() > 6)) return null;
      const bases = this.enemyBases(); if (!bases.length) return null;
      // 选一个离玩家 26m 以外的敌方/中立扇区，从最近的敌方基地出发
      const cand = this.sectors.filter(s => this.states[s.id].owner !== 'friendly' && Math.hypot(s.x - p.pos.x, s.z - p.pos.z) > 26);
      let target = null, base = null;
      if (cand.length) {
        target = cand[(Math.random() * cand.length) | 0];
        base = this.nearestOwnedBase(target.x, target.z);
        if (base && Math.hypot(base.x - target.x, base.z - target.z) > 95) target = null;
      }
      if (!target || !base) {
        // 没有合适扇区：从离玩家最远的敌方基地派出一支短程巡逻
        let bb = null, bd = -1;
        for (const b of bases) { const d = Math.hypot(b.x - p.pos.x, b.z - p.pos.z); if (d > bd && d > 30) { bd = d; bb = b; } }
        if (!bb) return null;
        base = bb; target = { x: clamp(bb.x + rand(-14, 14), -40, 42), z: clamp(bb.z + rand(-12, 12), -34, 36), name: '基地外围' };
      }
      // 岛上的敌方基地只派岛内巡逻，港区基地只派港区巡逻（避免步兵横渡海面）
      const baseIsIsland = base.x > 64, targetIsIsland = target.x > 64;
      if (baseIsIsland !== targetIsIsland) return null;
      const group = Math.random() < 0.3 ? ['assault', 'rifleman', 'sniper'] : Math.random() < 0.25 ? ['heavy', 'rifleman'] : ['rifleman', 'assault'];
      const members = [];
      for (let i = 0; i < group.length; i++) {
        const ox = rand(-2.2, 2.2), oz = rand(-2.2, 2.2);
        const e = BP.Director.spawnEnemy(group[i], base.x + ox, base.z + oz, { alerted: false, yaw: Math.atan2(target.x - base.x, target.z - base.z) });
        if (!e) continue;
        e._dyn = { kind: 'patrol', target, base, wi: 0, wob: i * 1.7 };
        members.push(e);
      }
      if (members.length) {
        const near = Math.hypot(base.x - p.pos.x, base.z - p.pos.z) < 62;
        this.say('patrol', 14, () => {
          BP.toast && BP.toast(`侦察：${base.code} 基地出动巡逻队（${members.length} 人），向「${target.name}」搜索前进`, 'warn', 2400);
          if (near) BP.radio && BP.radio('SIGINT 电子侦听', `${base.name}方向侦测到敌方徒步巡逻队正在集结出动，注意侧翼。`, 2600);
        });
      }
      return members;
    },

    spawnConvoy(force) {
      const p = G.player; if (!p || p.dead || G.mode !== 'playing') return null;
      if (!force && ((G.enemies || []).length > 42 || (G.enemies || []).some(e => e.alive && e._dyn && e._dyn.kind === 'convoy'))) return null;
      const bases = this.enemyBases().filter(b => b.x < 64); if (!bases.length) return null;
      // 目标：离玩家最近的敌方港区扇区（反攻/增援被争夺的区域）
      let target = null, td = 1e9;
      for (const s of this.sectors) { if (s.x > 64) continue; if (this.states[s.id].owner === 'friendly') continue; const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z); if (d < td) { td = d; target = s; } }
      if (!target) target = this.sectors[0];
      const base = this.nearestOwnedBase(target.x, target.z) || bases[0];
      const tank = BP.Director.spawnEnemy('tank', base.x + rand(-2, 2), base.z + rand(-2, 2), { alerted: true, yaw: Math.atan2(target.x - base.x, target.z - base.z) });
      if (!tank) return null;
      tank.state = 'combat'; tank.reaction = 1.6;
      const mid = { x: clamp((base.x + target.x) * 0.5 + rand(-5, 5), -38, 38), z: clamp((base.z + target.z) * 0.5 + rand(-5, 5), -32, 34) };
      const route = [{ x: base.x, z: base.z }, mid, { x: target.x, z: target.z }];
      tank._dyn = { kind: 'convoy', route, wi: 1, target };
      tank.home.set(mid.x + rand(-3, 3), 0, mid.z + rand(-3, 3));
      const escorts = [];
      for (let i = 0; i < 2; i++) {
        const e = BP.Director.spawnEnemy(i === 0 ? 'assault' : 'rifleman', base.x + rand(-3.5, 3.5), base.z + rand(-3.5, 3.5), { alerted: false });
        if (e) { e._dyn = { kind: 'escort', tank, offX: i === 0 ? -2.6 : 2.6, offZ: i === 0 ? -2.2 : -2.8 }; escorts.push(e); }
      }
      this.say('convoy', 8, () => {
        BP.toast && BP.toast(`【敌情】装甲纵队自 ${base.code} 出发：1 辆主战坦克 + ${escorts.length} 名步兵，正向「${target.name}」机动增援！`, 'danger', 3600);
        BP.radio && BP.radio('OVERSEER 联合指挥', `无人机发现敌方装甲纵队正沿港区道路向你所在方位机动。反坦克武器准备，攻击车体后部与炮塔座圈！`, 3800);
      });
      if (G.stats) G.stats.dynConvoys = (G.stats.dynConvoys || 0) + 1;
      return tank;
    },

    spawnHeliSortie(force) {
      const p = G.player; if (!p || p.dead || G.mode !== 'playing') return null;
      if (!force && ((G.enemies || []).some(e => e.alive && e._dyn && e._dyn.kind === 'heli') || (G.enemies || []).length > 42)) return null;
      const bases = this.enemyBases().filter(b => b.x < 64); if (!bases.length) return null;
      const base = bases.sort((a, b) => Math.hypot(b.x - p.pos.x, b.z - p.pos.z) - Math.hypot(a.x - p.pos.x, a.z - p.pos.z))[0] || bases[0];
      // 从最远的敌方港区基地起飞（约 55-95m 外），给玩家留出预警与反应时间
      const e = BP.Director.spawnEnemy('heli', base.x + rand(-2, 2), base.z + rand(-2, 2), { alerted: true, y: 17 });
      if (!e) return null;
      e._dyn = { kind: 'heli', base };
      this.say('heli', 8, () => {
        BP.toast && BP.toast(`【空情】${base.name} 起飞 1 架「秃鹫」武装直升机，正朝你所在空域扑来！可登直-9/歼-20 迎战或用 QW-2 便携防空导弹`, 'danger', 3400);
        BP.radio && BP.radio('SIGINT 电子侦听', `敌方旋翼机从${base.name}紧急升空。便携防空导弹已解锁——听到旋翼声就抬头锁定。`, 3200);
      });
      if (G.stats) G.stats.dynHeliSorties = (G.stats.dynHeliSorties || 0) + 1;
      return e;
    },

    spawnBoatRaid(force) {
      const p = G.player; if (!p || p.dead || G.mode !== 'playing') return null;
      if (!force && ((G.enemies || []).some(e => e.alive && e._dyn && e._dyn.kind === 'boat') || (G.enemies || []).length > 42)) return null;
      const anchor = p.pos.x > 60 ? { x: 82, z: 48 } : { x: 72, z: 6 };
      const e = BP.Director.spawnEnemy('boat', anchor.x, anchor.z, { alerted: true });
      if (!e) return null;
      e._dyn = { kind: 'boat', anchor };
      this.say('boat', 10, () => {
        BP.toast && BP.toast('【海情】敌方突击快艇自外海驶入港区！登「海燕」快艇或直-9 迎击', 'warn', 3200);
      });
      if (G.stats) G.stats.dynBoatRaids = (G.stats.dynBoatRaids || 0) + 1;
      return e;
    },

    // ---- 友军 AI 装甲车组（CPU 驾驶）----------------------------------------
    spawnAPC() {
      if (!this.sceneRef) return;
      const style = { cloth: 0x35525a, armor: 0x18262b, accent: 0x55dfe6, visor: 0x7df3ff, gunAccent: 0x55dfe6 };
      const m = BP.createTankMesh(style);
      const root = new THREE.Group(); root.add(m.root); root.scale.setScalar(0.86);
      // 青蓝识别条与信标：与友军单兵同色
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0x7df3ff, toneMapped: false }));
      beacon.position.set(0, 2.55, -0.7); m.turret.add(beacon);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.09, 1.5), new THREE.MeshBasicMaterial({ color: 0x2b8b96 }));
      stripe.position.set(0, 1.42, -1.5); m.root.add(stripe);
      root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      const route = [[-30, 22], [-16, 12], [-2, 5], [12, -5], [18, -20], [5, -29], [-14, -23], [-30, -5]];
      this.sceneRef.add(root);
      this.apc = {
        root, mesh: m, pos: new THREE.Vector3(-30, 0, 22), yaw: Math.PI * 0.25, wi: 1, route,
        speed: 4.6, fireCd: 1.8, turretYaw: 0, alive: true, hp: 1200, maxHp: 1200, kills: 0, spottedOnce: false,
        wheelSpin: 0, shotT: 0, name: '「铁砧-2」AI 装甲车组'
      };
      root.position.copy(this.apc.pos);
      this.say('apc', 6, () => {
        BP.toast && BP.toast('友军 AI 装甲车组「铁砧-2」已接管 F1 苍鹭基地巡逻路线，会自动压制港区敌军', 'good', 2800);
      });
    },

    updateAPC(dt) {
      const a = this.apc; if (!a || !a.alive) return;
      const p = G.player;
      // 找最近的敌方地面目标
      let tgt = null, td = 30;
      for (const e of (G.enemies || [])) {
        if (!e.alive || e.def.fly || e.isHeli || e.isJet || e.isBoat || e.isUCAV || e.isKamikaze) continue;
        const d = Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z);
        if (d < td) { td = d; tgt = e; }
      }
      // 行进：有目标时在 14-24m 处停车/短停射击；否则沿港区道路循环巡逻
      let moving = false;
      if (tgt) {
        const want = Math.atan2(tgt.pos.x - a.pos.x, tgt.pos.z - a.pos.z);
        a.yaw = BP.angleLerp(a.yaw, want, 1 - Math.exp(-2.2 * dt));
        if (td > 24) { a.pos.x += Math.sin(a.yaw) * a.speed * 0.55 * dt; a.pos.z += Math.cos(a.yaw) * a.speed * 0.55 * dt; moving = true; }
        a.turretYaw = BP.angleLerp(a.turretYaw, want - a.yaw, 1 - Math.exp(-5 * dt));
        a.fireCd -= dt;
        if (a.fireCd <= 0) {
          a.fireCd = rand(1.25, 1.9);
          const mz = { x: a.pos.x + Math.sin(a.yaw + a.turretYaw) * 4.2, y: 2.1, z: a.pos.z + Math.cos(a.yaw + a.turretYaw) * 4.2 };
          const tp = { x: tgt.pos.x + rand(-0.35, 0.35), y: tgt.pos.y + 1.1, z: tgt.pos.z + rand(-0.35, 0.35) };
          const dmg = (tgt.isVehicle ? 30 : 22) * (G.veteran ? 0.85 : 1);
          const res = tgt.takeDamage(dmg, 'chest', { point: tp, weapon: { name: '30mm 车组机炮', dmg, pen: 0.58 }, dir: { x: tp.x - mz.x, y: 0, z: tp.z - mz.z }, source: 'apc', sourceType: 'ally' });
          FX.flash && FX.flash(mz, 42, 0.06, 0xffc46b);
          if (FX.tracer) FX.tracer(mz, tp, 0xffd18a, 0.06);
          if (G.runTime - (a.shotT || 0) > 0.5) { a.shotT = G.runTime; try { const sp = AudioSys.spatial(a.pos); AudioSys.enemyShot('heliMG', sp.pan, sp.dist); } catch (e) { } }
          if (res && res.killed) { a.kills++; if (G.stats) G.stats.apcKills = (G.stats.apcKills || 0) + 1; }
          if (!a.spottedOnce) { a.spottedOnce = true; BP.radio && BP.radio('「铁砧-2」车组', '苍鹭车组已接敌，30mm 机炮压制中——你们从侧翼包抄！', 2600); }
        }
      } else {
        const wp = a.route[a.wi];
        const dx = wp[0] - a.pos.x, dz = wp[1] - a.pos.z, d = Math.hypot(dx, dz);
        if (d < 2.6) { a.wi = (a.wi + 1) % a.route.length; }
        else { a.yaw = BP.angleLerp(a.yaw, Math.atan2(dx, dz), 1 - Math.exp(-1.8 * dt)); const spd = a.speed; a.pos.x += Math.sin(a.yaw) * spd * dt; a.pos.z += Math.cos(a.yaw) * spd * dt; moving = true; }
        a.turretYaw = BP.angleLerp(a.turretYaw, 0, 1 - Math.exp(-2.5 * dt));
      }
      a.yaw = Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw));
      a.pos.x = clamp(a.pos.x, -40, 42); a.pos.z = clamp(a.pos.z, -34, 36);
      a.pos.y = (BP.floorAt ? BP.floorAt(a.pos.x, a.pos.z, 0.3, 0.7) : 0.2);
      a.root.position.copy(a.pos); a.root.rotation.y = a.yaw;
      if (a.mesh.turret) a.mesh.turret.rotation.y = a.turretYaw;
      if (moving) { a.wheelSpin += dt * 4.2; if (a.mesh.wheels) for (let i = 0; i < a.mesh.wheels.length; i++) a.mesh.wheels[i].rotation.x = a.wheelSpin; }
    },

    // ---- 每帧更新（重逻辑 0.2s 节流）-------------------------------------------
    update(dt) {
      if (!this.active) return;
      const p = G.player; if (!p || !this.worldRef) return;
      if (G.world !== this.worldRef) { this.begin(G.missionDef); }
      if (G.mode !== 'playing' || p.dead) { if (this.apc && this.apc.root) this.apc.root.visible = G.mode === 'playing'; return; }
      this.slowT -= dt;
      if (this.slowT <= 0) {
        this.slowT = 0.18;
        this.think();
      }
      this.updateAPC(dt);
      // 扇区视觉：仅对 95m 内扇区做脉冲，远处隐藏以省填充率
      const now = G.runTime || 0;
      for (const v of this.visuals) {
        const s = this.sectors.find(x => x.id === v.id); if (!s) continue;
        const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
        const vis = d < 95; if (v.grp.visible !== vis) v.grp.visible = vis;
        if (vis) {
          const st = this.states[s.id];
          v.flag.rotation.z = Math.sin(now * 2.1 + s.x) * 0.06;
          v.ringMat.opacity = st.contested ? 0.2 + 0.16 * (0.5 + 0.5 * Math.sin(now * 6)) : 0.16 + 0.06 * Math.sin(now * 1.8 + s.z);
        }
      }
    },

    think() {
      const p = G.player; const now = G.runTime || 0;
      // ---- 1. 扇区争夺 / 占领 ----
      for (const s of this.sectors) {
        const st = this.states[s.id];
        const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
        st.contested = false;
        if (d <= s.r) {
          let foes = 0; for (const e of (G.enemies || [])) if (e.alive && !e.def.fly && !e.isVehicle && !e.isBoat && Math.hypot(e.pos.x - s.x, e.pos.z - s.z) <= s.r + 2) foes++;
          if (st.owner !== 'friendly') {
            if (foes === 0) {
              st.holdT += 0.18;
              if (st.holdT >= 8) {
                st.owner = 'friendly'; st.holdT = 0; this.refreshSectorVisual(s.id);
                if (G.player) { G.player.cp = Math.min(G.player.maxCp || 6, (G.player.cp || 0) + 1); }
                const prog = G.save && G.save.progress; if (prog) { prog.capturedSectors = prog.capturedSectors || {}; prog.capturedSectors[s.id] = true; if (BP.saveNow) BP.saveNow(); }
                BP.toast && BP.toast(`战区已控制：${s.name} · 敌方增援路线被压缩 · 指挥点 +1`, 'good', 3200);
                BP.radio && BP.radio('OVERSEER 联合指挥', `${s.name}已被我方控制。敌方会从最近的基地派兵反扑，稳住阵地。`, 3400);
                if (G.stats) G.stats.sectorsCaptured = (G.stats.sectorsCaptured || 0) + 1;
              }
            } else { st.contested = true; if (st.holdT > 0) st.holdT = Math.max(0, st.holdT - 0.12); }
          } else if (foes > 0) { st.contested = true; }
        } else if (st.holdT > 0) { st.holdT = Math.max(0, st.holdT - 0.06); }
      }

      // ---- 2. 动态单位行为：巡逻 / 护送 / 装甲纵队 ----
      let dynAlive = 0, convoyTank = null;
      for (const e of (G.enemies || [])) {
        if (!e.alive) continue;
        const d = e._dyn; if (!d) continue;
        dynAlive++;
        if (d.kind === 'patrol' || d.kind === 'escort') {
          // 到达/失去战斗后（idle）继续前往下一个路点；战斗中完全交由原 AI 状态机
          if (e.state === 'idle' && now - (e.lastSeen || -99) > 2.5) {
            if (d.kind === 'patrol') {
              if (d.wi === 0) { d.wi = 1; this.assignWaypoint(e, d.target.x + rand(-3, 3), d.target.z + rand(-3, 3), 999); }
              else {
                // 已抵达目标：在扇区附近绕圈警戒；若该扇区已被我军控制则回撤到下一个敌方扇区
                const st = this.states[d.target.id]; let tx, tz;
                if (st && st.owner === 'friendly') { const nxt = this.sectors.filter(s => this.states[s.id].owner !== 'friendly' && (s.x > 64) === (d.base.x > 64)); const t2 = nxt.length ? nxt[(Math.random() * nxt.length) | 0] : d.target; tx = t2.x; tz = t2.z; }
                else { const a = rand(0, 6.283), rr = rand(2, 6.5); tx = d.target.x + Math.cos(a) * rr; tz = d.target.z + Math.sin(a) * rr; }
                this.assignWaypoint(e, tx, tz, 999);
              }
            } else if (d.tank && d.tank.alive) {
              const tx = d.tank.pos.x + (d.offX || 2.5) + rand(-1, 1), tz = d.tank.pos.z + (d.offZ || -2.5) + rand(-1, 1);
              if (Math.hypot(e.pos.x - tx, e.pos.z - tz) > 3.5) this.assignWaypoint(e, tx, tz, 999);
            }
          }
        } else if (d.kind === 'convoy') {
          convoyTank = e;
          const tank = e;
          if (!tank.alive) continue;
          // 坦克沿道路推进：updateTank 在未发现玩家时会向 home 移动
          const wp = d.route[d.wi];
          if (wp) {
            tank.home.set(wp.x, 0, wp.z);
            if (Math.hypot(tank.pos.x - wp.x, tank.pos.z - wp.z) < 4.2) {
              d.wi++; if (d.wi >= d.route.length) { d.wi = 0; } // 抵达目标后原地驻守（home=目标点附近）
            }
          }
        }
      }
      // 装甲纵队被击毁播报
      for (const e of (G.enemies || [])) {
        if (!e.alive && e._dyn && e._dyn.kind === 'convoy') { if (!e._dyn.endAnnounced) { e._dyn.endAnnounced = true; this.say('convoyKill', 4, () => { BP.toast && BP.toast('敌方装甲纵队已被击毁！增援受阻', 'good', 3000); BP.radio && BP.radio('OVERSEER 联合指挥', '敌方装甲纵队失去战斗力。干得好，继续推进下一个扇区。', 2600); }); } }
      }

      // ---- 3. 动态增援计时器（以真实出兵替代凭空刷怪）----
      this.patrolT -= 0.18; this.convoyT -= 0.18; this.heliT -= 0.18; this.boatT -= 0.18;
      const openWorld = !!(G.missionDef && G.missionDef.openWorld);
      if (this.patrolT <= 0) {
        this.patrolT = openWorld ? 9999 : 28 + rand(0, 10); // 开放世界由 Bases 的节奏调用 requestPatrol
        if (!openWorld) this.requestPatrol();
      }
      if (this.convoyT <= 0) {
        const kills = (G.stats && G.stats.kills) || 0;
        this.convoyT = 46 + rand(0, 14);
        if (kills >= 2 || this.dynCount() < 3) this.spawnConvoy();
      }
      if (this.heliT <= 0) {
        this.heliT = 58 + rand(0, 16);
        const threatOk = ((G.stats && G.stats.kills) || 0) >= 2 || G.threat >= 1;
        if (threatOk) this.spawnHeliSortie();
      }
      if (this.boatT <= 0) { this.boatT = 86 + rand(0, 20); if (((G.stats && G.stats.kills) || 0) >= 3) this.spawnBoatRaid(); }
    },

    hudLine() {
      const p = G.player; if (!p || !this.active) return '';
      let sec = null, sd = 1e9;
      for (const s of this.sectors) { const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z); if (d < sd) { sd = d; sec = s; } }
      if (!sec) return '';
      const st = this.states[sec.id];
      const own = st.owner === 'friendly' ? '我方' : st.owner === 'neutral' ? '中立' : '敌方';
      const cap = st.owner !== 'friendly' && st.holdT > 0.05 ? ` 占领${Math.min(100, Math.round(st.holdT / 8 * 100))}%` : '';
      const dyn = (G.enemies || []).filter(e => e.alive && e._dyn).length;
      const apc = this.apc && this.apc.alive ? ` · 铁砧-2 ${Math.round(Math.hypot(this.apc.pos.x - p.pos.x, this.apc.pos.z - p.pos.z))}m` : '';
      return `扇区 ${sec.name}·${own}${st.contested ? '·争夺中' : ''}${cap} · 动态敌 ${dyn}${apc}`;
    },
    status() {
      return {
        active: this.active, sectors: this.sectors.map(s => ({ id: s.id, owner: this.states[s.id].owner, holdT: +this.states[s.id].holdT.toFixed(2), contested: this.states[s.id].contested })),
        dyn: (G.enemies || []).filter(e => e.alive && e._dyn).map(e => ({ type: e.type, kind: e._dyn.kind, x: +e.pos.x.toFixed(1), z: +e.pos.z.toFixed(1), state: e.state })),
        apc: this.apc ? { alive: this.apc.alive, x: +this.apc.pos.x.toFixed(1), z: +this.apc.pos.z.toFixed(1), kills: this.apc.kills, hp: this.apc.hp } : null
      };
    },
    reset() {
      for (const v of this.visuals) if (v.grp && v.grp.parent) v.grp.parent.remove(v.grp);
      this.visuals = []; if (this.apc && this.apc.root && this.apc.root.parent) this.apc.root.parent.remove(this.apc.root);
      this.apc = null; this.active = false; this.worldRef = null; this.sceneRef = null;
    }
  };

  BP.Battlefield = Battlefield;
})();