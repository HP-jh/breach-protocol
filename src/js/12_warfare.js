// --------------------------------------------------------------------------
// v7: Battlefield systems — field requisition upgrades, intel pickups, mortar
// barrages, radio jammer objective, jungle boss phase-2, rain & gunship flares.
// All logic runs on the CPU main thread; visuals are pooled / minimal draw calls.
// --------------------------------------------------------------------------
(function () {
  'use strict';
  const BP = window.BP, G = BP.G;
  const THREE = window.THREE;
  const clamp = BP.clamp;

  const PERKS = [
    { id: 'ap', name: '穿甲弹芯', icon: '◈', tag: '弹药', desc: '全武器穿透与伤害 +22%', apply: p => { p.dmgMul = (p.dmgMul || 1) * 1.22; } },
    { id: 'plates', name: '防弹插板', icon: '▣', tag: '防护', desc: '护甲上限 +50，并立刻充满', apply: p => { p.maxArmor = (p.maxArmor || 100) + 50; p.armor = p.maxArmor; } },
    { id: 'trauma', name: '战地急救包', icon: '✚', tag: '生存', desc: '生命上限 +20，回复 45 生命并获得 2 支刺激剂', apply: p => { p.maxHp += 20; p.hp = Math.min(p.maxHp, p.hp + 45); p.stims += 2; } },
    { id: 'uplink', name: '指挥链路', icon: '⌁', tag: '指挥', desc: '指挥点上限 +2，立即补充 2 点并重置巡飞弹冷却', apply: p => { p.maxCp += 2; p.cp = Math.min(p.maxCp, p.cp + 2); if (BP.Director) BP.Director.droneStrikeCd = 0; } },
    { id: 'adrenaline', name: '战斗肾上腺素', icon: '⚡', tag: '机动', desc: '战术技能冷却 -28%，冲刺与移动速度 +8%', apply: p => { p.skillMax = Math.max(8, (p.skillMax || 22) * 0.72); p.skillCd = 0; p.moveBonus = (p.moveBonus || 1) * 1.08; } },
    { id: 'grenadier', name: '爆破手背包', icon: '✦', tag: '爆破', desc: '破片手雷 +2，投掷距离更远', apply: p => { p.grenades += 2; p.grenadeRangeMul = (p.grenadeRangeMul || 1) * 1.18; } }
  ];

  const INTEL = [
    { id: 'ledger', name: '蝮蛇的走私账本', desc: '记账本显示武器经东栈桥与快艇泊位流入丛林，头目「蝮蛇」在村口布置了无线电干扰车。', x: 103.8, z: 82.2 },
    { id: 'mine_map', name: '东岸雷区手绘图', desc: '雷区图标注了滩头与林间小径的诡雷绊线，以及前哨和停机坪的换岗时间。', x: 135.2, z: 82.6 },
    { id: 'codebook', name: '武装分子电台密码本', desc: '密码本记录了迫击炮观察哨的呼号——他们能呼叫炮火覆盖林间开阔地。', x: 116.6, z: 60.2 }
  ];

  const CRATE_DEFS = [
    { id: 'beach', title: '滩头补给箱', x: 99.2, z: 75.8 },
    { id: 'outpost', title: '前哨补给箱', x: 110.2, z: 62.8 },
    { id: 'village', title: '村落补给箱', x: 120.8, z: 92.8 }
  ];

  function bump(key, n = 1) { if (G.stats) G.stats[key] = (G.stats[key] || 0) + n; }
  function setText(id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; }

  const Warfare = {
    active: false, prompt: '', upgrades: [], pending: null, _scene: null, _domBuilt: false,
    crates: [], intels: [], mortars: [], mortarT: 7.0,
    bossP2: false, jamActive: false, jammerHintT: 0,
    rain: null, rainDrops: null, rainPos: null,
    PERKS, INTEL,

    reset() {
      this.active = false; this.prompt = ''; this.upgrades = []; this.pending = null;
      this.clearMortars();
      if (G.jammerActive) G.jammerActive = false;
      this.jamActive = false; this.bossP2 = false;
      if (this._ov) this._ov.classList.add('hidden');
    },

    ensureDom() {
      if (this._ov) return;
      let ov = document.getElementById('reqOverlay');
      if (!ov) {
        ov = document.createElement('div'); ov.id = 'reqOverlay'; ov.className = 'req-overlay hidden';
        document.body.appendChild(ov);
      }
      this._ov = ov;
      this._ov.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-req-idx]') : null;
        if (btn) this.choose(parseInt(btn.getAttribute('data-req-idx'), 10));
      });
    },

    ensureObjects() {
      const scene = G.world && G.world.scene; if (!scene) return;
      this.ensureDom();
      if (this._scene === scene) return;
      this._scene = scene;
      const M = G.world.M || {};
      const wood = M.wood, dark = M.darkMetal, amber = M.glowAmber, cyan = M.glowCyan;
      this.crates = CRATE_DEFS.map((def, i) => {
        const root = new THREE.Group();
        const gy = BP.islandGroundH ? BP.islandGroundH(def.x, def.z) : 0;
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 0.9), wood); body.position.y = gy + 0.38;
        const lid = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.1, 0.98), dark); lid.position.y = gy + 0.77;
        const strip = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 1.02), amber); strip.position.y = gy + 0.62;
        const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), amber); beacon.position.y = gy + 1.3;
        root.add(body, lid, strip, beacon); root.position.set(def.x, 0, def.z); scene.add(root);
        return { id: def.id, title: def.title, x: def.x, z: def.z, root, beacon, opened: false, hold: 0 };
      });
      this.intels = INTEL.map((def, i) => {
        const root = new THREE.Group();
        const gy = BP.islandGroundH ? BP.islandGroundH(def.x, def.z) : 0;
        const cs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.3), dark); cs.position.y = gy + 0.32;
        const gl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.2), cyan); gl.position.y = gy + 0.47;
        const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), cyan); mark.position.y = gy + 1.05;
        root.add(cs, gl, mark); root.position.set(def.x, 0, def.z); scene.add(root);
        return { id: def.id, name: def.name, desc: def.desc, x: def.x, z: def.z, root, mark, markY: gy + 1.05, taken: false };
      });
      this.ensureRain(scene);
    },

    ensureRain(scene) {
      if (this.rain) { if (this.rain.parent !== scene) scene.add(this.rain); return; }
      const N = 220;
      const pos = new Float32Array(N * 6);
      this.rainDrops = new Array(N);
      for (let i = 0; i < N; i++) {
        const d = { x: (Math.random() - 0.5) * 34, z: (Math.random() - 0.5) * 34, y: 1 + Math.random() * 16, sp: 15 + Math.random() * 9, len: 0.45 + Math.random() * 0.55 };
        this.rainDrops[i] = d;
        pos[i * 6] = d.x; pos[i * 6 + 1] = d.y; pos[i * 6 + 2] = d.z;
        pos[i * 6 + 3] = d.x + 0.16; pos[i * 6 + 4] = d.y + d.len; pos[i * 6 + 5] = d.z + 0.04;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xb8d8dc, transparent: true, opacity: 0.24, depthWrite: false });
      const rain = new THREE.LineSegments(geo, mat); rain.frustumCulled = false; rain.visible = false; rain.renderOrder = 4;
      this.rain = rain; this.rainPos = pos; scene.add(rain);
    },

    prepare(missionDef) {
      this.active = !!(missionDef && missionDef.id === 'tidal' && G.world && G.world.island);
      this.prompt = ''; this.upgrades = []; this.pending = null;
      this.clearMortars();
      this.mortarT = 7.0; this.bossP2 = false; this.jamActive = false; this.jammerHintT = 0;
      G.jammerActive = false;
      if (this._ov) this._ov.classList.add('hidden');
      this.ensureObjects();
      for (const c of this.crates) { c.opened = false; c.hold = 0; c.root.visible = this.active; }
      for (const it of this.intels) { it.taken = false; it.root.visible = this.active; }
      const jam = G.world && G.world.jammer;
      if (jam) { jam.mesh.visible = false; jam.solid = false; jam.blocksBullets = false; jam.destroyed = false; jam.hp = jam.maxHp || 150; }
      if (this.rain) this.rain.visible = false;
    },

    clearMortars() {
      for (const m of this.mortars) {
        if (m.ring && m.ring.parent) m.ring.parent.remove(m.ring);
        if (m.disc && m.disc.parent) m.disc.parent.remove(m.disc);
        if (m.ring) m.ring.material.dispose();
        if (m.disc) m.disc.material.dispose();
      }
      this.mortars.length = 0;
    },

    showRequisition(crate, options) {
      this.ensureDom();
      const ov = this._ov;
      ov.innerHTML = `<div class="req-panel">
        <div class="req-kicker">FIELD REQUISITION // 战地补给</div>
        <div class="req-head"><span class="req-icon">▤</span><div><h2>${BP.esc(crate.title)}</h2><p>从补给箱中选择一项战术强化 · 全队仅你可使用，选择后补给箱关闭</p></div></div>
        <div class="req-cards">${options.map((o, i) => `<button class="req-card" data-req-idx="${i}" type="button">
          <span class="req-key">${i + 1}</span><span class="req-glyph">${o.icon}</span>
          <span class="req-tag">${o.tag}</span><b>${o.name}</b><small>${o.desc}</small>
        </button>`).join('')}</div>
        <div class="req-foot">按 <kbd>1</kbd> / <kbd>2</kbd> / <kbd>3</kbd> 选择 · <kbd>Esc</kbd> 放弃本次强化</div>
      </div>`;
      ov.classList.remove('hidden');
    },

    openCrate(crate) {
      if (G.mode !== 'playing' || crate.opened || !this.active) return;
      const pool = PERKS.slice(), options = [];
      while (options.length < 3 && pool.length) options.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
      crate.opened = true; crate.hold = 0; crate.root.visible = false;
      this.pending = { crate, options };
      G.mode = 'requisition'; G.timeScale = 1;
      BP.Input.clear && BP.Input.clear();
      this.showRequisition(crate, options);
      try { BP.AudioSys && BP.AudioSys.uiBig && BP.AudioSys.uiBig(); } catch (e) { }
    },

    choose(idx) {
      if (G.mode !== 'requisition' || !this.pending) return false;
      const opt = this.pending.options[idx]; if (!opt) return false;
      const p = G.player; if (!p) return false;
      try { opt.apply(p); } catch (e) { console.warn('perk apply failed', e); }
      this.upgrades.push(opt.id); bump('fieldUpgrades');
      this.pending = null;
      this.closeRequisition();
      BP.toast && BP.toast(`战术强化：${opt.name} · ${opt.desc}`, 'good', 3200);
      BP.radio && BP.radio('OVERSEER // 顾岚', `补给已领取——${opt.name}。继续保持压力，别让敌人重新组织防线。`, 3200);
      try { BP.AudioSys && BP.AudioSys.objective && BP.AudioSys.objective(); } catch (e) { }
      return true;
    },

    closeRequisition(silent = false) {
      const wasPending = !!this.pending;
      this.pending = null;
      if (this._ov) this._ov.classList.add('hidden');
      if (G.mode === 'requisition') { G.mode = 'playing'; G.timeScale = 1; BP.Input.clear && BP.Input.clear(); }
      if (wasPending && !silent) BP.toast && BP.toast('已放弃本次强化', 'info', 1600);
    },

    forceMortarAt(x, z) {
      const m = this.makeMortar(x, z);
      if (m) bump('mortarBarrages');
      return m;
    },

    makeMortar(x, z, t = 2.35) {
      const scene = G.world && G.world.scene; if (!scene) return null;
      if (BP.onLand && !BP.onLand(x, z)) return null;
      const gy = BP.islandGroundH ? BP.islandGroundH(x, z) : 0;
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4433, transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const discMat = new THREE.MeshBasicMaterial({ color: 0xff6a3c, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.55, 3.92, 40), ringMat);
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, gy + 0.55, z); ring.renderOrder = 5;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(3.9, 32), discMat);
      disc.rotation.x = -Math.PI / 2; disc.position.set(x, gy + 0.5, z); disc.renderOrder = 4;
      scene.add(ring); scene.add(disc);
      const m = { x, z, y: gy, t, dur: t, ring, disc };
      this.mortars.push(m);
      return m;
    },

    spawnBarrage() {
      const p = G.player; if (!p || p.dead || p.vehicleRef) return 0;
      const pts = [];
      const add = (x, z) => {
        if (!BP.onLand || !BP.onLand(x, z)) return;
        if (pts.some(q => Math.hypot(q.x - x, q.z - z) < 4.2)) return;
        if (Math.hypot(x - p.pos.x, z - p.pos.z) < 0.8) return;
        pts.push({ x, z });
      };
      // lead the player's current movement a little, but leave escape room
      add(p.pos.x + clamp((p.vel ? p.vel.x : 0) * 0.55, -2.6, 2.6), p.pos.z + clamp((p.vel ? p.vel.z : 0) * 0.55, -2.6, 2.6));
      const a2 = Math.random() * Math.PI * 2, d2 = 6.5 + Math.random() * 5.0;
      add(p.pos.x + Math.cos(a2) * d2, p.pos.z + Math.sin(a2) * d2);
      let anchor = null;
      for (const a of G.allies) { if (!a.alive || a.downed) continue; const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z); if (d > 4 && d < 22) { anchor = a; break; } }
      if (anchor) { const a3 = Math.random() * Math.PI * 2, d3 = 1.5 + Math.random() * 2.8; add(anchor.pos.x + Math.cos(a3) * d3, anchor.pos.z + Math.sin(a3) * d3); }
      else { const a3 = Math.random() * Math.PI * 2, d3 = 8 + Math.random() * 7; add(p.pos.x + Math.cos(a3) * d3, p.pos.z + Math.sin(a3) * d3); }
      for (const q of pts) this.makeMortar(q.x, q.z, 2.35);
      if (pts.length) {
        bump('mortarBarrages');
        BP.toast && BP.toast('迫击炮来袭！立刻离开红圈落点', 'danger', 2600);
        BP.radio && BP.radio('OVERSEER // 顾岚', '侦测到迫击炮弹道！红圈是落点——别停在同一位置，利用茅屋和岩石遮挡！', 3200);
        try { BP.AudioSys && BP.AudioSys.radio && BP.AudioSys.radio(); } catch (e) { }
      }
      return pts.length;
    },

    explodeMortar(m) {
      const gy = m.y || 0.2;
      const center = { x: m.x, y: gy + 0.35, z: m.z };
      BP.FX && BP.FX.explosion(center, 4.3);
      try { BP.AudioSys && BP.AudioSys.explosion && BP.AudioSys.explosion(0, 0.2); } catch (e) { }
      bump('mortarShells');
      const p = G.player;
      if (p && !p.dead && !p.vehicleRef) {
        const d = Math.hypot(p.pos.x - m.x, p.pos.z - m.z);
        if (d < 4.4) {
          const f = clamp(1 - d / 5.4, 0.25, 1);
          p.takeDamage(52 * f, center, { zone: 'body', sourceType: 'mortar' });
          p.shake = Math.min(1, (p.shake || 0) + 0.55 * f);
          bump('mortarHits');
        }
      }
      for (const a of G.allies) {
        if (!a.alive || a.downed) continue;
        const d = Math.hypot(a.pos.x - m.x, a.pos.z - m.z);
        if (d < 4.4) a.takeDamage(46 * Math.max(0.2, 1 - d / 5.2), center);
      }
      for (const e of G.enemies) {
        if (!e.alive || e.def.fly || e.isBoat || e.isHeli || e.isJet || e.speed === undefined) continue;
        const d = Math.hypot(e.pos.x - m.x, e.pos.z - m.z);
        if (d < 4.4) e.takeDamage(66 * Math.max(0.2, 1 - d / 5.2), 'chest', { weapon: { name: '迫击炮', pen: 0.5 }, sourceType: 'explosion' });
      }
    },

    updateJammer(D, p) {
      const w = G.world; const jam = w && w.jammer; if (!jam) return;
      const tidal = G.missionDef && G.missionDef.id === 'tidal';
      const inStage = tidal && D.stageIndex === 6;
      if (inStage) {
        if (!this.jamActive && !jam.destroyed) {
          jam.mesh.visible = true; jam.solid = true; jam.blocksBullets = true; jam.destroyed = false; jam.hp = jam.maxHp || 150;
          this.jamActive = true; G.jammerActive = true; this.jammerHintT = 16;
          if (G.squadTactics) G.squadTactics.uavActive = 0;
          D.hq && D.hq('FRAGO：敌方启动无线电干扰站！无人机链路被压制——摧毁村东的干扰天线拖车，恢复操控手的巡飞弹与侦察机。', 6000);
          BP.toast && BP.toast('无线电干扰启动 · 无人机打击暂时离线（摧毁村东干扰站）', 'danger', 3800);
          try { BP.AudioSys && BP.AudioSys.stun && BP.AudioSys.stun(); } catch (e) { }
        } else if (this.jamActive) {
          if (jam.destroyed || jam.hp <= 0) {
            jam.destroyed = true; jam.solid = false; jam.blocksBullets = false; jam.mesh.visible = false; jam.hp = 0;
            this.jamActive = false; G.jammerActive = false; bump('jammerDestroyed');
            const jx = jam.mesh.position.x, jz = jam.mesh.position.z;
            BP.FX && BP.FX.explosion({ x: jx, y: 1.1, z: jz }, 3.4);
            try { BP.AudioSys && BP.AudioSys.explosion && BP.AudioSys.explosion(0, 0.2); } catch (e) { }
            BP.toast && BP.toast('无线电干扰站已摧毁 · 无人机链路恢复', 'good', 2800);
            BP.radio && BP.radio('OVERSEER // 顾岚', '干扰源已清除，操控手重新上线！巡飞弹与侦察机恢复可用，干掉蝮蛇！', 4200);
            try { BP.AudioSys && BP.AudioSys.objective && BP.AudioSys.objective(); } catch (e) { }
          } else if (this.jammerHintT > 0) {
            this.jammerHintT -= 1;
            if (this.jammerHintT <= 0 && (D.droneStrikeCd || 0) <= 0) BP.toast && BP.toast('无人机链路被干扰 · 先摧毁村东的干扰天线拖车', 'warn', 2600);
          }
        }
      } else if (this.jamActive || G.jammerActive) {
        this.jamActive = false; G.jammerActive = false; jam.mesh.visible = false; jam.solid = false; jam.blocksBullets = false;
      }
    },

    updateBoss(D) {
      if (this.bossP2) return;
      if (!(G.missionDef && G.missionDef.id === 'tidal' && D.stageIndex === 6)) return;
      let boss = (G.boss && G.boss.alive) ? G.boss : null;
      if (!boss && G.enemies) { for (const e of G.enemies) { if (e.alive && e.tag === 'jungleBoss') { boss = e; break; } } }
      if (!boss || boss.hp > boss.maxHp * 0.52) return;
      this.bossP2 = true; bump('bossPhase2');
      try { BP.AudioSys && BP.AudioSys.stun && BP.AudioSys.stun(); } catch (e) { }
      BP.toast && BP.toast('蝮蛇进入狂暴二阶段 · 自爆无人机从两翼扑来！', 'danger', 3400);
      D.hq && D.hq('FRAGO：蝮蛇负伤进入狂暴！他放出两架自爆无人机——先用轻武器清无人机，再集火头目；注意东侧干扰车！', 5200);
      const spots = [[126.6, 84.2], [113.8, 91.0]];
      spots.forEach((s, k) => {
        const nf = BP.navNearestFree ? BP.navNearestFree(s[0], s[1], 4) : { x: s[0], z: s[1] };
        const e = D.spawnEnemy('loiter', nf.x, nf.z, { alerted: true, name: '自爆无人机', hpMul: 0.85 });
        if (e) { e.pos.y = 2.4; e.revealT = G.runTime + 20; }
      });
    },

    updateRain(dt, p) {
      const rain = this.rain; if (!rain) return;
      const q = (G.settings && G.settings.quality) || 'medium';
      const vis = this.active && q !== 'low' && p && !p.dead && p.pos.x > 62 && (G.mode === 'playing' || G.mode === 'tactical' || G.mode === 'requisition' || G.mode === 'command');
      rain.visible = vis; if (!vis) return;
      const cam = G.camera; const cx = cam ? cam.position.x : p.pos.x, cy = cam ? cam.position.y : p.pos.y + 2, cz = cam ? cam.position.z : p.pos.z;
      rain.position.set(cx, 0, cz);
      const pos = this.rainPos, drops = this.rainDrops; const top = Math.max(14, cy + 9);
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i]; d.y -= d.sp * dt; d.x -= dt * 1.6;
        if (d.y < Math.max(0.2, cy - 12)) { d.y = top; d.x = (Math.random() - 0.5) * 34; d.z = (Math.random() - 0.5) * 34; }
        if (d.x < -17) d.x += 34;
        const o = i * 6;
        pos[o] = d.x; pos[o + 1] = d.y; pos[o + 2] = d.z;
        pos[o + 3] = d.x + 0.16; pos[o + 4] = d.y + d.len; pos[o + 5] = d.z + 0.04;
      }
      rain.geometry.attributes.position.needsUpdate = true;
    },

    update(dt) {
      this.prompt = '';
      if (!this.active) return;
      const p = G.player, D = BP.Director, w = G.world;
      if (!p || !w || !w.island) return;
      if (G.mode !== 'playing' && G.mode !== 'tactical' && G.mode !== 'command') { this.updateRain(dt, p); return; }

      // intel & crate marker animation
      const t = G.runTime || 0;
      for (const it of this.intels) {
        if (it.taken) continue;
        it.mark.rotation.y += dt * 2.2; it.mark.position.y = it.markY + Math.sin(t * 2.4 + it.x) * 0.12;
      }
      for (const c of this.crates) {
        if (c.opened) continue;
        c.beacon.rotation.y -= dt * 1.6; c.beacon.position.y = (BP.islandGroundH ? BP.islandGroundH(c.x, c.z) : 0) + 1.3 + Math.sin(t * 2.8 + c.z) * 0.09;
      }

      this.updateRain(dt, p);

      // mortar barrage during foot approach / village fight (stages 5 & 6)
      const stIdx = D.stageIndex === undefined ? -1 : D.stageIndex;
      if ((stIdx === 5 || stIdx === 6) && !p.dead && !p.vehicleRef && (BP.onLand ? BP.onLand(p.pos.x, p.pos.z) : true)) {
        this.mortarT -= dt;
        if (this.mortarT <= 0) { this.spawnBarrage(); this.mortarT = 19 + Math.random() * 7; }
      } else if (stIdx >= 5) {
        this.mortarT = Math.min(this.mortarT > 0 ? this.mortarT : 6.5, 6.5);
      }
      for (let i = this.mortars.length - 1; i >= 0; i--) {
        const m = this.mortars[i]; m.t -= dt; const k = clamp(m.t / m.dur, 0, 1);
        if (m.ring) { m.ring.material.opacity = 0.48 + 0.34 * Math.abs(Math.sin(t * 16)); m.ring.scale.setScalar(1 + k * 0.16); }
        if (m.disc) m.disc.material.opacity = 0.06 + 0.17 * (1 - k);
        if (m.t <= 0) {
          if (m.ring && m.ring.parent) m.ring.parent.remove(m.ring);
          if (m.disc && m.disc.parent) m.disc.parent.remove(m.disc);
          if (m.ring) m.ring.material.dispose();
          if (m.disc) m.disc.material.dispose();
          this.mortars.splice(i, 1);
          this.explodeMortar(m);
        }
      }

      if (G.mode !== 'playing') return;
      this.updateJammer(D, p);
      this.updateBoss(D);

      // on-foot field interactions
      if (!p.dead && !p.vehicleRef) {
        let bestCrate = null, bc = 2.5;
        for (const c of this.crates) { if (c.opened) continue; const d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z); if (d < bc) { bc = d; bestCrate = c; } }
        let bestIntel = null, bi = 2.2;
        for (const it of this.intels) { if (it.taken) continue; const d = Math.hypot(p.pos.x - it.x, p.pos.z - it.z); if (d < bi) { bi = d; bestIntel = it; } }
        if (bestIntel) {
          this.prompt = `按 F 拾取情报物：${bestIntel.name}`;
          if (BP.Input.justKeys && BP.Input.justKeys.has('KeyF')) {
            BP.Input.justKeys.delete('KeyF');
            bestIntel.taken = true; bestIntel.root.visible = false;
            bump('intelFound');
            p.cp = Math.min(p.maxCp, (p.cp || 0) + 1);
            p.scanT = Math.max(p.scanT || 0, 6);
            for (const e of G.enemies) { if (!e.alive) continue; const d = Math.hypot(e.pos.x - bestIntel.x, e.pos.z - bestIntel.z); if (d < 42) { e.revealT = Math.max(e.revealT || 0, G.runTime + 8); e.markSpotted && e.markSpotted(); } }
            BP.toast && BP.toast(`情报已回收：${bestIntel.name} · 指挥点 +1 · 周围敌情已标记`, 'good', 3200);
            BP.radio && BP.radio('情报分析 · 小队频道', bestIntel.desc, 4600);
            try { BP.AudioSys && BP.AudioSys.objective && BP.AudioSys.objective(); } catch (e) { }
            return;
          }
        }
        if (bestCrate) {
          this.prompt = `按住 F 开启${bestCrate.title}（${Math.round(clamp(bestCrate.hold / 0.5, 0, 1) * 100)}%）`;
          if (BP.Input.down && BP.Input.down('KeyF')) {
            bestCrate.hold += dt;
            if (bestCrate.hold >= 0.5) { this.openCrate(bestCrate); return; }
          } else if (bestCrate.hold > 0) bestCrate.hold = Math.max(0, bestCrate.hold - dt * 2.2);
        }
      }
    }
  };


  // ==========================================================================
  // v0.9 Fixed Bases: 4 friendly FOBs/airbase + 3 enemy strongpoints, capturable in open world
  // ==========================================================================
  const BASE_DEFS = [
    { id: 'fob_heron', code: 'F1', name: '苍鹭前进基地', sub: 'FOB HERON · 西南停机坪', owner: 'friendly', x: -26.5, z: 33.5, r: 6.0, kind: 'fob', flag: [-26.5, 36.9], color: 0x4adbe2 },
    { id: 'fob_petrel', code: 'F2', name: '海燕前进基地', sub: 'FOB PETREL · 东栈桥', owner: 'friendly', x: 52.5, z: 17.0, r: 4.8, kind: 'pier', flag: [55.0, 18.6], color: 0x4adbe2 },
    { id: 'fob_shore', code: 'F3', name: '雨林滩头补给点', sub: 'FOB SHORE · 丛林登陆滩', owner: 'friendly', x: 99.5, z: 72.0, r: 5.2, kind: 'beach', flag: [101.8, 75.6], color: 0x4adbe2 },
    { id: 'air_aegis', code: 'F4', name: 'AEGIS 空军基地', sub: 'AEGIS AIRBASE · RUNWAY 01', owner: 'friendly', x: -26.0, z: -33.5, r: 5.8, kind: 'airbase', air: true, flag: [-26.0, -37.8], color: 0x4adbe2, jet: { x: -26.0, z: -44.1, yaw: Math.PI } },
    { id: 'enemy_cmd', code: 'E1', name: '赤潮港区指挥站', sub: 'CRIMSON COMMAND · 港区南侧', owner: 'enemy', x: 24.0, z: 27.5, r: 6.0, kind: 'command', flag: [26.8, 25.0], color: 0xff5648 },
    { id: 'enemy_radar', code: 'E2', name: '北港雷达基地', sub: 'NORTH RADAR BASE · 北闸门东侧', owner: 'enemy', x: 34.0, z: -33.5, r: 4.8, kind: 'radar', flag: [36.4, -36.4], color: 0xff5648 },
    { id: 'enemy_village', code: 'E3', name: '蝮蛇村落要塞', sub: 'VIPER VILLAGE · 丛林核心', owner: 'enemy', x: 121.0, z: 89.5, r: 5.8, kind: 'village', flag: [118.4, 92.4], color: 0xff5648 }
  ];

  const Bases = {
    defs: BASE_DEFS, states: {}, visuals: null, visualsWorld: null, bannerEl: null, patrolT: 16, _lastToast: {},
    buildStatic(world) {
      // Static 3D landmark dressing. Colliders are only the low cover pieces placed around the perimeter so
      // captures, vehicle spawns and FOB resupply areas stay walkable.
      const M = world.M; if (!M) return;
      world.bases = BASE_DEFS.map(b => ({ ...b }));
      const add = (o) => world.addBox(o);
      const dec = (w, h, d, x, y, z, m, ry = 0) => { const o = world.decor(w, h, d, x, y, z, m); if (ry) o.rotation.y = ry; return o; };
      const sandMat = world.M.concreteDark;
      const boxCover = (x, z, w, d, mat, ry = 0, h = 0.82) => add({ x, z, w, d, h, baseY: 0, mat: mat || sandMat, cover: true, kind: 'lowcover', rotY: ry, name: 'base sandbag' });
      const rad = (n, r) => n * Math.PI / 180;
      // ---- F1 FOB HERON (southwest pad, -26.5, 33.5) ----
      dec(3.2, 2.3, 2.4, -30.8, 1.15, 36.2, M.wood, 0.25); dec(3.4, 0.28, 2.6, -30.8, 2.36, 36.2, M.roof, 0.25);
      boxCover(-30.4, 31.0, 2.3, 0.6, sandMat, 0.25); boxCover(-22.8, 36.2, 2.3, 0.6, sandMat, -0.2);
      add({ x: -22.9, z: 36.0, w: 1.15, d: 1.15, h: 1.05, baseY: 0, mat: M.wood, cover: true, kind: 'lowcover', name: 'supply crate' });
      dec(0.12, 4.6, 0.12, -26.5, 2.3, 36.9, M.steel); dec(0.9, 0.55, 0.05, -26.0, 4.0, 36.9, M.glowCyan);
      dec(0.35, 0.2, 0.35, -24.0, 1.05, 33.0, M.glowCyan);
      // ---- F4 AEGIS AIRBASE (northwest pad, -26, -33.5) ----
      for (let i = -8; i <= 8; i += 2) dec(0.22, 0.035, 1.5, -26 + Math.cos(0.65) * i, 0.02, -33.5 + Math.sin(0.65) * i, M.glowAmber, -0.65 + Math.PI / 2);
      dec(18, 0.05, 0.18, -26 + Math.cos(0.65 + Math.PI / 2) * 4.3, 0.03, -33.5 + Math.sin(0.65 + Math.PI / 2) * 4.3, M.darkMetal, -0.65 + Math.PI / 2);
      dec(18, 0.05, 0.18, -26 - Math.cos(0.65 + Math.PI / 2) * 4.3, 0.03, -33.5 - Math.sin(0.65 + Math.PI / 2) * 4.3, M.darkMetal, -0.65 + Math.PI / 2);
      dec(8.0, 5.0, 6.4, -38.2, 2.5, -36.6, M.darkMetal, 0.12); dec(8.4, 0.4, 6.8, -38.2, 5.15, -36.6, M.roof, 0.12);
      dec(0.85, 0.5, 0.08, -38.2, 2.4, -33.3, M.glassCyan);
      dec(1.6, 7.0, 1.6, -16.6, 3.5, -37.8, M.steel); dec(2.2, 0.4, 2.2, -16.6, 7.2, -37.8, M.darkMetal); dec(1.8, 0.8, 0.2, -16.6, 6.4, -36.8, M.glassCyan);
      dec(0.12, 4.8, 0.12, -26.0, 2.4, -37.8, M.steel); dec(0.95, 0.55, 0.05, -25.5, 4.15, -37.8, M.glowCyan);
      // ---- v0.24 AEGIS-7 REAL-SCALE AIRBASE (reclaimed island, 624m x 48m runway, parallel taxiway, apron, hangars, tower, fuel farm, approach lights)
      {
        const cylinder = (r, h, x, y, z, mat, seg) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg || 12), mat); m.position.set(x, y, z); world.scene.add(m); return m; };
        const parkedJet = (id, x, z, ry) => { try { if (BP.AircraftModels && BP.AircraftModels.make) { const pm = BP.AircraftModels.make(id); if (pm && pm.root) { pm.root.position.set(x, 0.16, z); pm.root.rotation.y = ry; world.scene.add(pm.root); } } } catch (e) { } };
        // reclaimed island slab + seawall shoulders (top 0.015m, runway slab sits at 0.045..0.095)
        dec(212, 0.16, 676, 30, -0.065, -374, M.concreteDark);
        dec(214, 0.34, 4, 30, -0.10, -36, M.darkMetal); dec(214, 0.34, 4, 30, -0.10, -712, M.darkMetal);
        dec(4, 0.34, 676, -76, -0.10, -374, M.darkMetal); dec(4, 0.34, 676, 136, -0.10, -374, M.darkMetal);
        // grass / infield panels between strips (dark olive concrete-green patches break up the concrete)
        dec(18, 0.04, 610, -60, 0.045, -368, M.foliage || M.roof, 0); dec(1.2, 0.05, 610, -51, 0.05, -368, M.hazard);
        // main runway 624 x 48 m centered x=-26, z=-368
        dec(48, 0.10, 624, -26, 0.045, -368, M.darkMetal);
        dec(3.2, 0.075, 624, -51.4, 0.038, -368, M.concreteDark); dec(3.2, 0.075, 624, -0.6, 0.038, -368, M.concreteDark);
        // parallel taxiway x=9 (24m wide) + 3 connectors to runway/apron
        dec(24, 0.09, 620, 9, 0.04, -366, M.concreteDark);
        for (const cz of [-92, -356, -636]) { dec(34, 0.09, 18, 4, 0.041, cz, M.concreteDark); dec(0.34, 0.025, 16, 9, 0.095, cz, M.glowAmber); }
        dec(0.42, 0.025, 590, 9, 0.092, -366, M.glowAmber);
        // main apron 100 x 348 m east of taxiway
        dec(100, 0.09, 348, 72, 0.038, -226, M.concreteDark);
        for (let i = 0; i < 7; i++) { const pz = -70 - i * 48; dec(13, 0.025, 0.34, 29, 0.088, pz, M.glowAmber); dec(0.34, 0.025, 22, 24 + 0, 0.088, pz - 11, M.glowAmber); }
        dec(0.34, 0.025, 320, 23, 0.088, -226, M.glowAmber);
        // runway threshold piano keys (south 01 / north 19)
        for (let i = 0; i < 8; i++) { const x = -26 - 15.4 + i * 4.4; dec(2.0, 0.03, 4.2, x, 0.103, -64.2, M.roof); dec(2.0, 0.03, 4.2, x, 0.103, -671.8, M.roof); }
        // centerline dashes
        for (let z = -84; z >= -654; z -= 24) dec(0.62, 0.026, 11.5, -26, 0.103, z, M.roof);
        // aiming points + touchdown-zone markings both directions
        for (const z of [-146, -590]) { dec(3.4, 0.03, 20, -33.6, 0.104, z, M.roof); dec(3.4, 0.03, 20, -18.4, 0.104, z, M.roof); }
        for (const z of [-108, -184, -222, -514, -552, -628]) { dec(2.0, 0.03, 7.5, -35.5, 0.104, z, M.roof); dec(2.0, 0.03, 7.5, -16.5, 0.104, z, M.roof); }
        // runway designators "01" / "19" built from blocks
        for (let i = 0; i < 4; i++) { const z = -92 - i * 1.5; dec(1.1, 0.03, 0.55, -30.2, 0.105, z, M.roof); dec(1.4, 0.03, 0.55, -25.2, 0.105, z, i === 0 ? M.roof : M.roof); dec(0.55, 0.03, 1.9, -30.75, 0.105, z, M.roof); }
        for (let i = 0; i < 4; i++) { const z = -646 + i * 1.5; dec(1.1, 0.03, 0.55, -30.2, 0.105, z, M.roof); dec(1.4, 0.03, 0.55, -25.2, 0.105, z, M.roof); dec(0.55, 0.03, 1.9, -30.75, 0.105, z, M.roof); }
        // runway edge lights every 30m (both sides) + threshold bars + PAPI units
        for (let z = -72; z >= -664; z -= 30) { dec(0.34, 0.22, 0.34, -51.0, 0.18, z, M.glowAmber); dec(0.34, 0.22, 0.34, -1.0, 0.18, z, M.glowCyan); }
        for (let i = 0; i < 9; i++) { const x = -47 + i * 5.25; dec(0.42, 0.16, 0.42, x, 0.17, -59.6, M.glowCyan); dec(0.42, 0.16, 0.42, x, 0.17, -676.4, M.glowAmber); }
        for (let i = 0; i < 4; i++) { dec(0.42, 0.26, 0.42, -54.6, 0.22, -80 - i * 2.2, i < 2 ? M.glowAmber : M.glowCyan); dec(0.42, 0.26, 0.42, -54.6, 0.22, -656 + i * 2.2, i < 2 ? M.glowAmber : M.glowCyan); }
        // north approach lighting system: 12 sequenced bars with centerline strobes (extends 240m over the sea)
        for (let i = 0; i < 12; i++) {
          const z = -692 - i * 21;
          dec(26, 0.10, 1.4, -26, 0.05, z, M.darkMetal);
          for (let k = -2; k <= 2; k++) dec(0.62, 0.30, 0.62, -26 + k * 5.2, 0.24, z, i % 3 === 0 ? M.glowCyan : M.glowAmber);
          if (i % 4 === 0) dec(0.9, 0.7, 0.9, -26, 0.42, z - 1.2, M.glowCyan);
        }
        // blue taxiway edge lights
        for (let z = -76; z >= -660; z -= 36) { dec(0.30, 0.18, 0.30, -2.2, 0.16, z, M.glowCyan); dec(0.30, 0.18, 0.30, 20.2, 0.16, z, M.glowCyan); }
        // 3 large hangars along the east apron edge (illuminated doors face west toward apron)
        for (const hz of [-94, -154, -214]) {
          dec(30, 13.5, 44, 102, 6.75, hz, M.darkMetal); dec(32, 0.9, 46, 102, 13.95, hz, M.roof);
          dec(1.0, 9.6, 30, 86.7, 5.1, hz, M.glassCyan); dec(1.6, 1.0, 33, 86.4, 10.2, hz, M.hazard);
          dec(6, 1.2, 8, 108, 14.8, hz, M.steel);
        }
        // 4 hardened aircraft shelters (stepped concrete arch + amber blast door) on apron row
        for (const hz of [-270, -312, -354, -396]) {
          dec(23, 5.2, 19, 48, 2.6, hz, M.concreteDark); dec(19, 2.4, 15, 48, 6.1, hz, M.concreteDark); dec(13, 1.4, 10, 48, 7.8, hz, M.roof);
          dec(0.5, 4.2, 10, 36.3, 2.2, hz, M.glowAmber); dec(25, 0.5, 21, 48, 0.3, hz, M.darkMetal);
        }
        // control tower (16m base + 26m shaft + glass cab + radar mast)
        dec(17, 9, 15, 111, 4.5, -57, M.darkMetal); dec(5.2, 26, 5.2, 111, 22, -57, M.steel);
        dec(12, 5.0, 12, 111, 37.5, -57, M.glassCyan); dec(13.6, 0.8, 13.6, 111, 40.4, -57, M.darkMetal);
        cylinder(0.36, 14, 111, 47.6, -57, M.steel, 6); dec(2.6, 0.55, 0.8, 112.4, 46, -57, M.glowAmber);
        // operations / terminal building + radar station + fuel farm
        dec(48, 10, 26, 72, 5, -466, M.darkMetal); dec(50, 0.8, 28, 72, 10.4, -466, M.roof);
        for (let i = 0; i < 7; i++) dec(4.2, 1.6, 0.25, 53 + i * 6.2, 5.7, -452.8, M.glassCyan);
        dec(22, 6, 18, 106, 3, -446, M.warehouse); dec(24, 0.6, 20, 106, 6.3, -446, M.roof);
        cylinder(0.45, 18, 114, 15, -454, M.steel, 6); dec(6.5, 3.2, 0.5, 114, 23.5, -454, M.darkMetal); dec(4.0, 1.8, 0.35, 114, 22.4, -453.6, M.glowCyan);
        for (const fz of [-286, -314, -342]) { cylinder(8.2, 10.5, 112, 5.3, fz, M.steel, 14); cylinder(0.4, 2.2, 112, 11.6, fz, M.darkMetal, 6); }
        dec(32, 1.4, 86, 112, 0.72, -314, M.warehouse);
        // maintenance vehicles + support trucks around apron
        for (const [vx, vz, vr] of [[34, -128, 0.3], [38, -146, -0.15], [70, -246, 0.2], [86, -60, 1.2], [31, -330, -0.4], [66, -412, 0.6]]) {
          dec(2.0, 1.15, 4.6, vx, 0.68, vz, M.hazard, vr); dec(2.05, 0.72, 1.5, vx + Math.cos(vr) * 0.6, 1.5, vz - Math.sin(vr) * 0.6, M.glassCyan, vr);
        }
        // floodlight masts over apron corners
        for (const [fx, fz] of [[24, -64], [122, -64], [24, -398], [122, -398]]) { cylinder(0.35, 15, fx, 7.6, fz, M.steel, 6); dec(4.2, 0.9, 1.4, fx, 15.5, fz, M.glowAmber); }
        // windsock mast + ILS localizer antenna array + apron safety nets
        dec(0.16, 6.2, 0.16, -54.5, 3.2, -72, M.steel); dec(2.1, 0.6, 0.12, -55.8, 5.9, -72, M.hazard);
        dec(24, 1.6, 1.4, -26, 1.0, -702, M.steel); for (let i = 0; i < 6; i++) dec(0.28, 2.6, 0.28, -36.5 + i * 4.2, 2.7, -702, M.glowCyan);
        // parked aircraft on the apron (reuse detailed procedural models; static dressing only)
        parkedJet('j20', 38, -88, 0.25); parkedJet('j35', 38, -126, 0.85); parkedJet('j16', 64, -190, 0.1); parkedJet('kj500', 64, -238, -0.12);
        // AEGIS apron sandbags / fuel crate / old base props kept near threshold
        dec(0.95, 0.45, 0.06, -23.2, 4.7, -45.5, M.hazard);
        boxCover(-40.5, -45.2, 2.4, 0.6, sandMat, 0.12); boxCover(-11.6, -45.4, 2.4, 0.6, sandMat, -0.1);
        add({ x: -44.6, z: -42.0, w: 1.15, d: 1.15, h: 1.05, baseY: 0, mat: M.steel, cover: true, kind: 'lowcover', name: 'airbase fuel crate' });
      }
      // ---- F2 FOB PETREL (east pier, 52.5, 17) ----
      boxCover(50.0, 18.9, 1.9, 0.5, sandMat, 0); add({ x: 55.9, z: 15.2, w: 1.0, d: 1.0, h: 1.0, baseY: 0, mat: M.wood, cover: true, kind: 'lowcover', name: 'pier crate' });
      dec(0.1, 4.2, 0.1, 55.0, 2.1, 18.6, M.steel); dec(0.85, 0.5, 0.05, 55.5, 3.75, 18.6, M.glowCyan); dec(0.7, 0.35, 0.35, 53.7, 0.55, 15.1, M.glowCyan);
      // ---- F3 FOB SHORE (beach, 99.5, 72) ----
      dec(3.0, 2.2, 2.4, 96.0, 1.1, 67.3, M.wood, -0.15); dec(3.2, 0.28, 2.6, 96.0, 2.25, 67.3, M.roof, -0.15);
      boxCover(103.4, 74.8, 2.3, 0.55, sandMat, 0.55); boxCover(95.8, 70.2, 2.1, 0.55, sandMat, 0.4);
      add({ x: 102.9, z: 69.9, w: 1.1, d: 1.1, h: 1.0, baseY: 0, mat: M.wood, cover: true, kind: 'lowcover', name: 'beach supply crate' });
      dec(0.1, 4.4, 0.1, 101.8, 2.2, 75.6, M.steel); dec(0.85, 0.5, 0.05, 102.3, 3.95, 75.6, M.glowCyan);
      // ---- E1 CRIMSON COMMAND (harbor CMD station, 24, 27.5) ----
      boxCover(24.0, 22.6, 3.0, 0.55, M.darkMetal, 0); boxCover(29.2, 28.0, 0.55, 2.0, M.darkMetal, 0);
      dec(0.12, 4.6, 0.12, 26.8, 2.3, 25.0, M.darkMetal); dec(0.9, 0.55, 0.05, 27.3, 4.0, 25.0, M.glowAmber);
      dec(1.1, 1.5, 1.0, 21.0, 0.75, 25.8, M.darkMetal); dec(0.6, 0.35, 0.08, 21.0, 1.25, 26.32, M.glowAmber);
      // ---- E2 NORTH RADAR BASE (34, -33.5) ----
      dec(0.18, 8.6, 0.18, 37.2, 4.3, -36.8, M.steel); dec(2.6, 0.9, 0.16, 37.2, 8.2, -36.8, M.darkMetal, 0.5); dec(1.4, 0.65, 0.12, 37.2, 7.2, -36.6, M.glowAmber, 0.5);
      dec(1.0, 1.15, 0.8, 30.8, 0.58, -36.2, M.darkMetal); dec(0.55, 0.3, 0.06, 30.8, 0.95, -35.76, M.glowAmber);
      boxCover(34.0, -38.2, 3.4, 0.55, M.darkMetal, 0); boxCover(29.8, -33.5, 0.55, 2.4, M.darkMetal, 0);
      dec(0.1, 4.5, 0.1, 36.4, 2.25, -36.4, M.darkMetal); dec(0.9, 0.52, 0.05, 36.9, 3.9, -36.4, M.glowAmber);
      // ---- E3 VIPER VILLAGE (jungle village, 121, 89.5) ----
      boxCover(121.4, 94.3, 2.4, 0.55, M.wood, -0.05); boxCover(124.2, 87.2, 2.0, 0.5, M.wood, 0.4);
      dec(0.12, 4.6, 0.12, 118.4, 2.3, 92.4, M.darkMetal); dec(0.9, 0.52, 0.05, 118.9, 3.95, 92.4, M.glowAmber);
      dec(0.9, 1.3, 0.7, 117.5, 0.65, 91.2, M.wood); dec(0.5, 0.3, 0.06, 117.5, 1.05, 91.58, M.glowAmber);
    },
    init() {
      this.states = {};
      const prog = (G.save && G.save.progress) || {};
      const cap = prog.capturedBases || {};
      for (const b of this.defs) {
        let owner = b.owner;
        if (b.owner === 'enemy' && cap[b.id]) owner = 'friendly';
        this.states[b.id] = { owner, holdT: 0, inside: false, resupplyCd: 0, active: false, _warned: 0 };
      }
      this.refreshVisuals(true);
    },
    begin(def) {
      this.init();
      // In linear spec-ops, keep captured bases persistent; freshly captured in patrol carry over to OP-07.
      this.patrolT = 18;
      this._lastToast = {};
    },
    ownerOf(id) { return (this.states[id] && this.states[id].owner) || (this.defs.find(b => b.id === id) || {}).owner || 'enemy'; },
    isFriendlyAt(x, z, pad = 0) {
      for (const b of this.defs) { if (this.ownerOf(b.id) !== 'friendly') continue; if (Math.hypot(x - b.x, z - b.z) <= b.r + pad) return b; }
      return null;
    },
    nearestFriendly(x, z, filter) {
      let best = null, bd = 1e9;
      for (const b of this.defs) {
        if (this.ownerOf(b.id) !== 'friendly') continue;
        if (filter === 'air' && !b.air) continue;
        const d = Math.hypot(x - b.x, z - b.z); if (d < bd) { bd = d; best = b; }
      }
      return best ? { ...best, dist: bd } : null;
    },
    ensureVisuals() {
      if (this.visuals && this.visualsWorld === G.world) return;
      this.visuals = null; this.visualsWorld = G.world;
      if (!G.world || !G.world.scene || !THREE) return;
      const scene = G.world.scene; const out = [];
      for (const b of this.defs) {
        const grp = new THREE.Group(); grp.position.set(0, 0, 0);
        const mat = new THREE.MeshBasicMaterial({ color: b.color || 0x4adbe2, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.4, 6), new THREE.MeshPhongMaterial({ color: 0x9fb1b8 }));
        pole.position.set(b.flag[0], 2.2, b.flag[1]); grp.add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.66), mat); flag.position.set(b.flag[0] + 0.58, 3.95, b.flag[1]); flag.rotation.y = 0.25; grp.add(flag);
        const ring = new THREE.Mesh(new THREE.RingGeometry(b.r - 0.28, b.r, 36), new THREE.MeshBasicMaterial({ color: b.color || 0x4adbe2, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(b.x, 0.055, b.z); grp.add(ring);
        const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.5, 8), new THREE.MeshBasicMaterial({ color: b.color || 0x4adbe2 }));
        beacon.position.set(b.x, 0.28, b.z); grp.add(beacon);
        // small emissive marker diamond at flag top for long-distance readability
        const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: b.color || 0x4adbe2 })); mark.position.set(b.flag[0], 4.75, b.flag[1]); grp.add(mark);
        scene.add(grp); out.push({ id: b.id, grp, flag, ring, beacon, mark, flagMat: mat, ringMat: ring.material, beaconMat: beacon.material, markMat: mark.material });
      }
      this.visuals = out;
    },
    refreshVisuals(force) {
      this.ensureVisuals(); if (!this.visuals) return;
      for (const v of this.visuals) {
        const b = this.defs.find(x => x.id === v.id); const st = this.states[v.id]; if (!b || !st) continue;
        const col = st.owner === 'friendly' ? 0x4adbe2 : 0xff5648;
        v.flagMat.color.setHex(col); v.ringMat.color.setHex(col); v.beaconMat.color.setHex(col); v.markMat.color.setHex(col);
        v.ringMat.opacity = 0.26;
      }
    },
    capture(b) {
      const st = this.states[b.id]; if (!st) return;
      st.owner = 'friendly'; st.holdT = 0;
      const prog = G.save && G.save.progress; if (prog) { prog.capturedBases = prog.capturedBases || {}; prog.capturedBases[b.id] = true; if (BP.saveNow) BP.saveNow(); }
      if (G.stats) G.stats.captures = (G.stats.captures || 0) + 1;
      const p = G.player; if (p) p.cp = Math.min(p.maxCp || 6, (p.cp || 0) + 1);
      BP.toast && BP.toast(`据点已占领：${b.name} · 转为前线补给点 · 指挥点 +1`, 'good', 3600);
      BP.radio && BP.radio('OVERSEER', `${b.name}已升起友军旗。该据点现在可以补给与维修，继续推进。`, 4200);
      try { BP.AudioSys && BP.AudioSys.objective && BP.AudioSys.objective(); } catch (e) { }
      this.refreshVisuals(true);
    },
    resupply(b, p, first) {
      const v = p.vehicleRef;
      if (first) {
        p.hp = Math.min(p.maxHp, p.hp + 35); p.armor = p.maxArmor; p.stims = Math.max(p.stims || 0, 2); p.grenades = Math.max(p.grenades || 0, 2);
        for (const k of ['primary', 'sidearm']) { const w = p.weapons && p.weapons[k]; if (w && w.s) { w.reserve = Math.max(w.reserve || 0, w.s.reserve || 0); if (w.state !== 'reloading') w.ammo = Math.max(w.ammo || 0, w.s.mag || 0); } }
        if (v && v.alive) {
          v.hp = Math.min(v.maxHp, v.hp + Math.max(120, v.maxHp * 0.55));
          if (v.type === 'heli') { v.ammo = 350; v.flares = Math.max(v.flares || 0, 3); }
          else if (v.type === 'jet') { v.ammo = Math.max(v.ammo || 0, 480); v.flares = Math.max(v.flares || 0, 8); if (v.secAmmo != null) v.secAmmo = Math.max(v.secAmmo, 6); if (v.wvrAmmo != null) v.wvrAmmo = Math.max(v.wvrAmmo, 4); }
          else if (v.type === 'boat') { v.ammo = 520; }
        }
        if (G.stats) G.stats.baseResupplies = (G.stats.baseResupplies || 0) + 1;
        const key = 'enter_' + b.id; const now = G.runTime || 0;
        if (!(G._suppressBaseToastUntil && performance.now() < G._suppressBaseToastUntil) && (!this._lastToast[key] || now - this._lastToast[key] > 10)) {
          this._lastToast[key] = now;
          BP.toast && BP.toast(`已在我方基地补给整备：${b.name} · 生命/护甲/弹药${v ? ' · 载具修复' : ''}`, 'good', 2800);
          try { BP.AudioSys && BP.AudioSys.ui && BP.AudioSys.ui(); } catch (e) { }
        }
      } else {
        p.hp = Math.min(p.maxHp, p.hp + 18); p.armor = Math.min(p.maxArmor, p.armor + 24);
        for (const k of ['primary', 'sidearm']) { const w = p.weapons && p.weapons[k]; if (w && w.s && w.state !== 'reloading') { w.reserve = Math.max(w.reserve || 0, w.s.reserve || 0); w.ammo = Math.max(w.ammo || 0, w.s.mag || 0); } }
        if (v && v.alive) { v.hp = Math.min(v.maxHp, v.hp + v.maxHp * 0.25); if (v.type === 'heli') { v.ammo = Math.max(v.ammo || 0, 350); v.flares = Math.max(v.flares || 0, 3); } if (v.type === 'jet') { v.ammo = Math.max(v.ammo || 0, 480); v.flares = Math.max(v.flares || 0, 8); if (v.secAmmo != null) v.secAmmo = Math.max(v.secAmmo, 6); if (v.wvrAmmo != null) v.wvrAmmo = Math.max(v.wvrAmmo, 4); } if (v.type === 'boat') v.ammo = Math.max(v.ammo || 0, 520); }
      }
    },
    update(dt) {
      if (!G.world || !G.player) return;
      if (!this.states || !Object.keys(this.states).length) this.init();
      this.ensureVisuals();
      const p = G.player; if (p.dead) { this.hideBanner(); return; }
      let banner = '', bannerCol = '#4adbe2', show = false;
      let nearestB = null, nearestD = 1e9;
      for (const b of this.defs) {
        const st = this.states[b.id]; if (!st) continue;
        const d = Math.hypot(p.pos.x - b.x, p.pos.z - b.z);
        if (d < nearestD) { nearestD = d; nearestB = b; }
        if (st.owner === 'friendly') {
          if (d <= b.r + 0.6) {
            if (!st.inside) { st.inside = true; st.resupplyCd = 12; this.resupply(b, p, true); }
            st.resupplyCd -= dt;
            if (st.resupplyCd <= 0) { st.resupplyCd = 12; this.resupply(b, p, false); }
          } else st.inside = false;
        } else if (st.owner === 'enemy') {
          st.inside = false;
          const enemiesNear = (G.enemies || []).filter(e => e.alive && Math.hypot(e.pos.x - b.x, e.pos.z - b.z) <= b.r + 5.0).length;
          if (d <= b.r && enemiesNear === 0) {
            st.holdT += dt;
            if (st.holdT >= 4.0) { this.capture(b); st.holdT = 0; }
          } else if (st.holdT > 0) st.holdT = Math.max(0, st.holdT - dt * 0.8);
          // keep enemy base ring subtly pulsing when the player is close
        }
        // visuals proximity: hide distant rings/marks to save fill rate
        if (this.visuals) {
          const v = this.visuals.find(x => x.id === b.id);
          if (v) { const vis = d < 110; v.grp.visible = vis; if (vis) { const t = (G.runTime || 0) * 2.2; v.flag.rotation.z = Math.sin(t + b.x) * 0.05; v.flag.scale.x = 1 + Math.sin(t * 0.8) * 0.04; const pulse = 0.5 + 0.5 * Math.sin(t * 1.5); v.ringMat.opacity = st.owner === 'friendly' ? 0.2 + pulse * 0.14 : 0.22 + pulse * 0.12; v.mark.position.y = 4.75 + Math.sin(t) * 0.12; v.mark.rotation.y = t * 0.6; } }
        }
      }
      if (nearestB && nearestD <= nearestB.r + 9) {
        const st = this.states[nearestB.id]; show = true;
        if (st.owner === 'friendly') {
          banner = `<b style="color:#63e5ea">${nearestB.code} · ${escUI(nearestB.name)}</b> <span style="color:#b7c6ca">友军基地 · 自动补给 / 装甲与载具维修中 · 距中心 ${nearestD.toFixed(0)}m</span>`;
          bannerCol = '#63e5ea';
        } else {
          const enemiesNear = (G.enemies || []).filter(e => e.alive && Math.hypot(e.pos.x - nearestB.x, e.pos.z - nearestB.z) <= nearestB.r + 5.0).length;
          bannerCol = '#ff5648';
          if (st.holdT > 0.05) {
            const pct = Math.min(100, st.holdT / 4.0 * 100).toFixed(0);
            banner = `<b style="color:#f0ad2f">${nearestB.code} · ${escUI(nearestB.name)}</b> <span style="color:#fff1d0">据点占领中 ${st.holdT.toFixed(1)} / 4.0s (${pct}%) · 留在圈内直到升起友军旗</span>`;
            bannerCol = '#f0ad2f';
          } else if (enemiesNear > 0) {
            banner = `<b style="color:#ff8074">${nearestB.code} · ${escUI(nearestB.name)}</b> <span style="color:#ffd2cc">敌方据点 · 圈内仍有 ${enemiesNear} 名敌军 · 清空后站入圈内 4 秒可占领</span>`;
          } else {
            banner = `<b style="color:#ff8074">${nearestB.code} · ${escUI(nearestB.name)}</b> <span style="color:#ffd2cc">敌方据点 · 圈内已清空 · 进入旗帜圈驻守 4 秒即可占领</span>`;
          }
        }
      }
      this.showBanner(show, banner, bannerCol);
      // ---- open-world dynamic patrols ----
      const isOpen = G.missionDef && G.missionDef.openWorld;
      if (isOpen && G.mode === 'playing') {
        this.patrolT -= dt;
        if (this.patrolT <= 0) {
          this.patrolT = 17;
          const alive = (G.enemies || []).filter(e => e.alive).length;
          if (alive < 11 && BP.Director && BP.Director.spawnEnemy) {
            // v0.15: 真实动态战场——巡逻队从敌方基地步行/沿路出发，不再在锚点凭空现身
            if (BP.Battlefield && BP.Battlefield.requestPatrol) { BP.Battlefield.requestPatrol(); const alive2 = (G.enemies || []).filter(e => e.alive).length; if (alive2 < 6) BP.Battlefield.requestPatrol(); }
            else this.spawnPatrol();
          }
        }
      }
    },
    spawnPatrol() {
      const p = G.player; if (!p) return;
      const patterns = [
        ['rifleman', 'assault'], ['rifleman', 'assault'], ['assault', 'rifleman', 'sniper'], ['assault', 'rifleman', 'sniper'],
        ['heavy', 'rifleman'], ['heavy', 'assault', 'rifleman'], ['insurgent', 'insurgent'], ['tank', 'rifleman'], ['tank'], ['ucav', 'assault'], ['boat']
      ];
      const group = patterns[(Math.random() * patterns.length) | 0];
      // anchor points spread across both harbor and island, avoiding friendly bases and spawn-camping the player
      const anchors = [[38, -30], [30, 20], [-8, 2], [10, -22], [26, 8], [124, 80], [110, 60], [80, 14]];
      let a = anchors[(Math.random() * anchors.length) | 0]; let nf = BP.navNearestFree ? BP.navNearestFree(a[0], a[1], 4) : { x: a[0], z: a[1] };
      for (let tries = 0; tries < 8; tries++) {
        const dd = Math.hypot(nf.x - p.pos.x, nf.z - p.pos.z);
        const friendly = this.isFriendlyAt(nf.x, nf.z, 12);
        if (dd > 34 && !friendly) break;
        a = anchors[(Math.random() * anchors.length) | 0]; nf = BP.navNearestFree ? BP.navNearestFree(a[0] + BP.rand(-6, 6), a[1] + BP.rand(-6, 6), 4) : { x: a[0], z: a[1] };
      }
      if (this.isFriendlyAt(nf.x, nf.z, 10)) return;
      const D = BP.Director; const alert = Math.hypot(nf.x - p.pos.x, nf.z - p.pos.z) < 48;
      let spawned = 0;
      group.forEach((type, i) => {
        const px = nf.x + (i - (group.length - 1) / 2) * 2.2, pz = nf.z + (i % 2 ? 1.5 : -1.2);
        const e = D.spawnEnemy(type, px, pz, { alerted: alert, yaw: Math.random() * 6.28 });
        if (e) spawned++;
      });
      if (spawned) {
        BP.toast && BP.toast(`战区巡逻队进入：${group.map(t => t === 'rifleman' ? '步枪兵' : t === 'assault' ? '突击兵' : t === 'sniper' ? '狙击手' : t === 'heavy' ? '重装兵' : t === 'insurgent' ? '武装民兵' : t === 'tank' ? '主战坦克' : t === 'ucav' ? '察打无人机' : '突击快艇').join(' + ')}`, 'info', 2200);
        this.lastPatrol = { x: nf.x, z: nf.z };
      }
    },
    ensureBannerDom() {
      if (this.bannerEl && document.body.contains(this.bannerEl)) return this.bannerEl;
      const el = document.createElement('div'); el.id = 'bp-base-banner';
      el.style.cssText = 'position:fixed;left:50%;bottom:104px;transform:translateX(-50%);z-index:30;display:none;max-width:78vw;padding:7px 14px;border:1px solid rgba(99,229,234,.35);background:rgba(4,10,13,.82);backdrop-filter:blur(6px);font-family:var(--body,Segoe UI,sans-serif);font-size:12px;line-height:1.45;color:#e8f4f5;border-radius:3px;pointer-events:none;text-align:center;letter-spacing:.02em;box-shadow:0 2px 18px rgba(0,0,0,.45)';
      document.body.appendChild(el); this.bannerEl = el; return el;
    },
    showBanner(show, html, col) {
      const el = this.ensureBannerDom();
      if (!show) { if (el.style.display !== 'none') el.style.display = 'none'; return; }
      if (this._bannerHtml !== html) { el.innerHTML = html; this._bannerHtml = html; el.style.borderColor = (col || '#63e5ea') + '88'; }
      if (el.style.display !== 'block') el.style.display = 'block';
    },
    hideBanner() { const el = this.bannerEl; if (el && el.style.display !== 'none') el.style.display = 'none'; },
    statusText() {
      return this.defs.map(b => { const st = this.states[b.id] || {}; return `${b.code} ${b.name}: ${st.owner === 'friendly' ? '友军' : '敌方'}`; }).join(' | ');
    }
  };
  function escUI(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  BP.BASE_DEFS = BASE_DEFS; BP.Bases = Bases; BP.buildBasesStatic = (world) => Bases.buildStatic(world);
  BP.Warfare = Warfare;
  window.Warfare = Warfare;
})();
