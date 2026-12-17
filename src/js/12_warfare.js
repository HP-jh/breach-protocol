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

  BP.Warfare = Warfare;
  window.Warfare = Warfare;
})();
