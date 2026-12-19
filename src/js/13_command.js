/* ==========================================================================
   13_command.js  v0.10/v0.11 Joint Theater Command layer
   - Theater: live campaign metrics, sector picture, shared map renderer, CIC feed
   - Ambient: animated 3D battlefield panorama for menu / command hub
   - JointOps: satellite ISR, 155mm artillery, J-20 strike and AEGIS-7 naval gunfire
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP, G = BP.G, THREE = window.THREE;
  const { clamp, rand, esc, fmtTime } = BP;
  const MW = 1020, MH = 800, MX0 = -52, MZ0 = -56, MS = 5;
  const W2M = (wx, wz) => [(wx - MX0) * MS, (wz - MZ0) * MS];
  const MAIN_IDS = ['silent', 'harbor', 'blackout', 'tidal', 'tempest', 'fortress', 'skies'];
  const HOTSPOT = { silent: [-38, -12], harbor: [6, -8], blackout: [22, 24], tidal: [121, 78], tempest: [109, 67], fortress: [121, 88], skies: [-25, -28], patrol: [82, 36] };

  // --------------------------------------------------------------------------
  // THEATER — campaign situation model shared by menu, hub and HUD
  // --------------------------------------------------------------------------
  const Theater = {
    _menuAcc: 0, _lastFeed: '', _hubDrawT: 0,

    metrics() {
      const pr = (G.save && G.save.progress) || {};
      const comp = pr.completed || {};
      const capObj = pr.capturedBases || {};
      const cap = Object.keys(capObj).filter(k => capObj[k]).length;
      const mainDone = MAIN_IDS.filter(id => comp[id]).length;
      const air = clamp(34 + (comp.tidal ? 14 : 0) + (comp.tempest ? 10 : 0) + (comp.skies ? 22 : 0) + Math.round(cap * 2.2), 18, 98);
      const sea = clamp(29 + (comp.harbor ? 12 : 0) + (comp.tidal ? 20 : 0) + (comp.tempest ? 12 : 0) + (comp.fortress ? 7 : 0) + Math.round(cap * 2.4), 18, 98);
      const land = clamp(21 + (comp.silent ? 9 : 0) + (comp.harbor ? 15 : 0) + (comp.blackout ? 13 : 0) + (comp.tidal ? 12 : 0) + (comp.tempest ? 8 : 0) + (comp.fortress ? 11 : 0) + (comp.skies ? 6 : 0) + Math.round(cap * 2.8), 14, 98);
      const readiness = clamp(46 + mainDone * 6 + Math.min(4, cap) * 3, 30, 96);
      const isr = clamp(36 + (comp.silent ? 15 : 0) + (comp.blackout ? 14 : 0) + (comp.skies ? 12 : 0) + Math.round(cap * 3), 20, 97);
      return { air: Math.round(air), sea: Math.round(sea), land: Math.round(land), readiness: Math.round(readiness), isr: Math.round(isr), captured: cap, mainDone };
    },

    sectors() {
      const pr = (G.save && G.save.progress) || {}; const comp = pr.completed || {}; const capObj = pr.capturedBases || {};
      const cap = id => !!(capObj[id] && (typeof capObj[id] !== 'object' || capObj[id].captured !== false));
      const harbor = clamp(28 + (comp.harbor ? 18 : 0) + (comp.blackout ? 16 : 0) + (cap('enemy_cmd') ? 20 : 0) + (cap('enemy_radar') ? 14 : 0) + (comp.fortress ? 8 : 0), 8, 98);
      const roadstead = clamp(24 + (comp.harbor ? 10 : 0) + (comp.tidal ? 22 : 0) + (comp.tempest ? 14 : 0) + Math.round((comp.skies ? 14 : 0)) + (cap('enemy_cmd') ? 6 : 0), 8, 98);
      const island = clamp(12 + (comp.tidal ? 18 : 0) + (comp.tempest ? 14 : 0) + (comp.fortress ? 20 : 0) + (comp.skies ? 12 : 0) + (cap('enemy_village') ? 20 : 0), 5, 98);
      return [
        { id: 'harbor', name: '港区', en: 'PORT AZURE', control: Math.round(harbor), state: harbor > 70 ? '已控制' : harbor > 45 ? '争夺中' : '敌占优', desc: '赤潮港区 · 指挥站 / 雷达 / 栈桥', x: 5, z: 0 },
        { id: 'roadstead', name: '外海航道', en: 'ROADSTEAD', control: Math.round(roadstead), state: roadstead > 68 ? '已控制' : roadstead > 40 ? '争夺中' : '敌占优', desc: 'AEGIS-7 驱逐舰战位 · 两栖通道', x: 82, z: 36 },
        { id: 'island', name: '雨林岛', en: 'JUNGLE ISLAND', control: Math.round(island), state: island > 68 ? '已控制' : island > 40 ? '争夺中' : '敌占优', desc: '蝮蛇村落 · 高脚屋 · 林间阵地', x: 117, z: 78 }
      ];
    },

    feedLines() {
      let d = null; try { d = BP.autoDirector ? BP.autoDirector() : null; } catch (e) { d = null; }
      const size = (G.save && G.save.progress && G.save.progress.squadSize) || 10;
      const teamTxt = size >= 18 ? 'A/B/C/D 四个火力组' : size >= 14 ? 'A/B/C 三个火力组' : 'A/B 两个火力组';
      const cap = this.metrics().captured;
      return [
        `AEGIS-7 CIC // 战役导演指派：${d ? `OP-${d.num || '00'} ${d.missionName} · ${d.difficultyLabel}` : '动态战区待命'}`,
        '联合指挥网 // OVERLORD 顾岚：先夺控港区与北港雷达，再向雨林岛纵深推进；注意控制附带损伤。',
        '空情 // 歼-20「威龙」双机挂载 PL-15 / PL-10 在 F4 AEGIS 空军基地待命，随时可执行对地支援。',
        `海军 // AEGIS-7 驱逐舰在东部外海战位，127mm 舰炮与战斧对地频道开放${cap ? `；已夺控敌据点 ${cap} 处` : ''}。`,
        '陆航 // 直-9 武装直升机与主战坦克可在 F1 苍鹭基地完成补给，热诱弹与主动防护系统在线。',
        `特种小队 // 破阵小队 ${size} 人编成，${teamTxt}指挥链同步；班组指令与作战计划已接入（X 键）；重武器手、反装甲手、无人机操控手就绪。`,
        '战区气象 // 黄昏，海况 3 级，能见度 400m，北风 3.2m/s；低空无人机侦察条件良好。'
      ];
    },

    currentFeed(offset) {
      const f = this.feedLines(); const i = Math.abs(Math.floor(G.time / 5.5) + (offset || 0)) % f.length;
      return f[i];
    },

    drawTheater(canvas, opts) {
      if (!canvas) return;
      const cw = canvas.clientWidth || 520, ch = canvas.clientHeight || 250;
      if (cw < 12 || ch < 12) return;
      const dpr = Math.min(1.75, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
      const x = canvas.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, cw, ch);
      const bg = x.createLinearGradient(0, 0, 0, ch); bg.addColorStop(0, '#071116'); bg.addColorStop(1, '#04090c'); x.fillStyle = bg; x.fillRect(0, 0, cw, ch);
      // plotting grid
      x.strokeStyle = 'rgba(86,220,226,.055)'; x.lineWidth = 1;
      for (let gx = 24; gx < cw; gx += 30) { x.beginPath(); x.moveTo(gx + .5, 0); x.lineTo(gx + .5, ch); x.stroke(); }
      for (let gy = 24; gy < ch; gy += 30) { x.beginPath(); x.moveTo(0, gy + .5); x.lineTo(cw, gy + .5); x.stroke(); }
      const pad = 12;
      const s = Math.min((cw - pad * 2) / MW, (ch - pad * 2) / MH);
      const ox = (cw - MW * s) / 2, oy = (ch - MH * s) / 2;
      const art = BP.buildMapArt ? BP.buildMapArt() : null;
      if (art) { x.globalAlpha = 0.94; x.drawImage(art, ox, oy, MW * s, MH * s); x.globalAlpha = 1; }
      // vignette
      const vg = x.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .25, cw / 2, ch / 2, Math.max(cw, ch) * .72);
      vg.addColorStop(0, 'rgba(4,9,11,0)'); vg.addColorStop(1, 'rgba(4,9,11,.55)'); x.fillStyle = vg; x.fillRect(0, 0, cw, ch);
      x.strokeStyle = 'rgba(120,185,195,.26)'; x.lineWidth = 1; x.strokeRect(ox + .5, oy + .5, MW * s - 1, MH * s - 1);
      const P = (wx, wz) => { const [mx, my] = W2M(wx, wz); return [ox + mx * s, oy + my * s]; };
      // radar sweep
      if (opts && opts.live) {
        const c = P(40, 10), R = Math.max(cw, ch) * .6, a = (G.time * .6) % (Math.PI * 2);
        x.save(); x.beginPath(); x.arc(c[0], c[1], R, a - .34, a); x.lineTo(c[0], c[1]); x.closePath();
        x.fillStyle = 'rgba(86,220,226,.075)'; x.fill(); x.strokeStyle = 'rgba(86,220,226,.28)'; x.lineWidth = 1; x.beginPath(); x.moveTo(c[0], c[1]); x.lineTo(c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R); x.stroke();
        x.restore();
        x.strokeStyle = 'rgba(86,220,226,.08)'; x.lineWidth = 1;
        for (const rr of [.25, .5, .75]) { x.beginPath(); x.arc(c[0], c[1], Math.min(cw, ch) * rr, 0, Math.PI * 2); x.stroke(); }
      }
      // supply lanes and attack arrows
      const pr = (G.save && G.save.progress) || {}; const capObj = pr.capturedBases || {};
      const cp = id => !!(capObj[id] && (typeof capObj[id] !== 'object' || capObj[id].captured !== false));
      const lane = (a, b, col, dash) => { const [ax, ay] = P(a[0], a[1]), [bx, by] = P(b[0], b[1]); x.save(); x.strokeStyle = col; x.globalAlpha = .55; x.lineWidth = 1.5; x.setLineDash(dash || [5, 5]); x.beginPath(); x.moveTo(ax, ay); x.quadraticCurveTo((ax + bx) / 2 + (by - ay) * .12, (ay + by) / 2 - (bx - ax) * .12, bx, by); x.stroke(); x.restore(); };
      lane([-26.5, 33.5], [52.5, 17], 'rgba(86,220,226,.55)', [4, 4]);
      lane([52.5, 17], [99.5, 72], 'rgba(86,220,226,.5)', [4, 4]);
      lane([-26, -33.5], [34, -33.5], 'rgba(240,173,47,.65)', [7, 4]);
      lane([52.5, 17], [24, 27.5], 'rgba(255,112,90,.6)', [7, 4]);
      lane([99.5, 72], [121, 89.5], 'rgba(255,112,90,.6)', [7, 4]);
      // next mission hot spot
      let nextId = null; try { nextId = BP.getCampaignState().nextMissionId; } catch (e) { }
      const hs = HOTSPOT[nextId] || HOTSPOT.silent; const [hx, hy] = P(hs[0], hs[1]); const pulse = 1 + Math.sin(G.time * 4) * .22;
      x.save(); x.strokeStyle = '#ffc24a'; x.lineWidth = 2; x.globalAlpha = .92; x.beginPath(); x.arc(hx, hy, 11 * pulse, 0, Math.PI * 2); x.stroke();
      x.globalAlpha = .22; x.fillStyle = '#ffc24a'; x.beginPath(); x.arc(hx, hy, 19 * pulse, 0, Math.PI * 2); x.fill(); x.restore();
      // base markers
      const bases = BP.BASE_DEFS || [];
      for (const b of bases) {
        const [bx, by] = P(b.x, b.z); const owner = b.owner === 'enemy' && cp(b.id) ? 'friendly' : b.owner;
        const col = owner === 'friendly' ? '#56dce2' : '#ff6554';
        x.save(); x.translate(bx, by);
        x.fillStyle = 'rgba(4,9,11,.86)'; x.strokeStyle = col; x.lineWidth = 1.6; x.beginPath(); x.arc(0, 0, 9.5, 0, Math.PI * 2); x.fill(); x.stroke();
        x.fillStyle = col; x.beginPath(); x.arc(0, 0, 3.2, 0, Math.PI * 2); x.fill();
        x.fillStyle = 'rgba(5,11,13,.9)'; const lw = 24; x.fillRect(-lw / 2, 12, lw, 12);
        x.fillStyle = '#e8f2f3'; x.font = '700 9px "DejaVu Sans Mono",monospace'; x.textAlign = 'center'; x.fillText(b.code, 0, 21.5);
        x.restore();
      }
      // corner labels
      x.fillStyle = '#e8f2f3'; x.font = '700 10px "DejaVu Sans Mono",monospace'; x.textAlign = 'left'; x.fillText(opts && opts.title ? opts.title : 'LIVE THEATER // PORT AZURE', 12, 19);
      x.fillStyle = 'rgba(160,195,202,.72)'; x.font = '9px "DejaVu Sans Mono",monospace'; x.fillText('GRID 5M · C2 LINK AEGIS-7 · v0.16.1', 12, ch - 10);
      x.textAlign = 'right'; x.fillStyle = '#ffc24a'; x.fillText('◆ NEXT OP', cw - 12, 19);
      x.fillStyle = 'rgba(160,195,202,.8)'; x.fillText(`FRIENDLY ${bases.filter(b => b.owner === 'friendly').length + bases.filter(b => b.owner === 'enemy' && cp(b.id)).length} / ${bases.length}`, cw - 12, ch - 10);
      // corner brackets
      x.strokeStyle = 'rgba(86,220,226,.5)'; x.lineWidth = 2; const bl = 14;
      for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [cw, 0, -1, 1], [0, ch, 1, -1], [cw, ch, -1, -1]]) { x.beginPath(); x.moveTo(cx + sx * bl, cy + sy * 2); x.lineTo(cx + sx * 2, cy + sy * 2); x.lineTo(cx + sx * 2, cy + sy * bl); x.stroke(); }
      canvas._theaterView = { ox, oy, s, cw, ch };
    },

    drawHubTheater(canvas) { this.drawTheater(canvas, { live: false, title: 'THEATER COMMAND MAP // LIVE' }); },

    updateMenu(dt) {
      if (G.mode !== 'menu') return;
      this._menuAcc += dt;
      if (this._menuAcc >= 0.11) {
        this._menuAcc = 0;
        const cv = document.getElementById('menuTheaterCanvas'); if (cv) this.drawTheater(cv, { live: true, title: 'LIVE THEATER // PORT AZURE' });
        const el = document.getElementById('menuCicMain'); if (el) { const line = this.currentFeed(0); if (line !== this._lastFeed) { this._lastFeed = line; el.textContent = line; } }
      }
    },

    // -------- 3D panorama used behind menu / command hub --------
    ensureAmbient() {
      if (this._amb || !G.world || !G.world.scene) return this._amb;
      const scene = G.world.scene;
      const cam = new THREE.PerspectiveCamera(40, 16 / 10, 0.15, 700);
      G.commandCam = cam;
      const grp = new THREE.Group(); grp.name = 'v10_ambient'; scene.add(grp);
      const A = { cam, group: grp, boats: [], heli: null, jet: null, jetT: 0, jetDur: 0, jetFrom: new THREE.Vector3(), jetTo: new THREE.Vector3(), beams: [], fires: [], made: 0 };
      const fill = new THREE.HemisphereLight(0xffc9a0, 0x263a44, 1.55); grp.add(fill);
      const key = new THREE.DirectionalLight(0xffb27a, 2.2); key.position.set(54, 92, 158); grp.add(key);
      const st = { armor: 0x3e4a50, cloth: 0x26343a, accent: 0xe0a83e, visor: 0x7befff };
      const mkBoat = (cx, cz, rx, rz, speed, phase, friendly) => {
        const mesh = BP.createBoatMesh({ ...st, armor: friendly ? 0x4a6068 : 0x4b433c, cloth: 0x2e3f45, accent: 0x56dce2 });
        const root = mesh.root; root.scale.setScalar(0.78); grp.add(root);
        // wake strip
        const wake = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 9), new THREE.MeshBasicMaterial({ color: 0xd8f2f4, transparent: true, opacity: 0.22, depthWrite: false }));
        wake.rotation.x = -Math.PI / 2; wake.position.set(0, -0.12, -5.2); root.add(wake);
        A.boats.push({ root, cx, cz, rx, rz, speed, phase, y: -0.56 });
      };
      mkBoat(80, 33, 18, 7.5, 0.115, 0.4, true);
      mkBoat(118, 26, 10, 6.5, -0.16, 2.2, true);
      // heli
      const hm = BP.createHeliMesh({ ...st, armor: 0x3c4d52, cloth: 0x26373b, accent: 0x56dce2 });
      hm.root.scale.setScalar(0.72); grp.add(hm.root);
      A.heli = { root: hm.root, rotors: hm.rotors, tail: hm.tailRotor, cx: 6, cz: 8, r: 26, speed: 0.18, t: 0.7, y: 18 };
      // jet
      try { const jm = BP.createJetMesh({ ...st, armor: 0x3a454b, cloth: 0x253035, accent: 0xd6a13a, visor: 0x79eeff }); jm.root.scale.setScalar(1.15); jm.root.visible = false; grp.add(jm.root); A.jet = jm.root; } catch (e) { A.jet = null; }
      // searchlight cones
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const coneGeo = new THREE.ConeGeometry(1, 1, 12, 1, true); coneGeo.translate(0, 0.5, 0);
      const addBeam = (x, y, z) => { const m = new THREE.Mesh(coneGeo, beamMat.clone()); m.position.set(x, y, z); grp.add(m); A.beams.push({ mesh: m, x, y, z, phase: A.beams.length * 2.1 }); };
      addBeam(-18, 9.5, -34); addBeam(120, 11, 86);
      // distant fires / AA bursts
      for (let i = 0; i < 3; i++) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffb35a : 0xff7d4a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        f.position.set([104, 118, 36][i], [2.5, 3.2, 2.2][i], [70, 86, -26][i]); f.scale.setScalar(0.01); grp.add(f);
        A.fires.push({ mesh: f, t: 1 + i * 2.3, period: 6.5 + i * 2.1, x: f.position.x, y: f.position.y, z: f.position.z });
      }
      this._amb = A;
      return A;
    },

    activateAmbient() {
      const A = this.ensureAmbient(); if (!A) return;
      G.sceneKind = 'cinematic'; A.group.visible = true;
      if (G.world && G.world.applyTheme) { try { G.world.applyTheme('dusk'); G.world.scene.fog.density = 0.0026; } catch (e) { } }
    },

    hideAmbient() { if (this._amb && this._amb.group) this._amb.group.visible = false; },

    updateAmbient(dt, t) {
      const A = this._amb; if (!A) return;
      if (!A.group.visible) A.group.visible = true;
      // camera: slow cinematic drift over harbor
      const cam = A.cam; const aspect = (G.renderer && G.renderer.domElement) ? G.renderer.domElement.width / Math.max(1, G.renderer.domElement.height) : 1.6;
      cam.aspect = aspect; cam.fov = aspect > 1.85 ? 44 : 42;
      const ox = Math.sin(t * 0.035) * 7, oz = Math.cos(t * 0.028) * 4.5, oy = Math.sin(t * 0.05) * 1.6;
      cam.position.set(36 + ox * 0.8, 65 + oy, 150 + oz); cam.lookAt(78, 1.0, 34); cam.updateProjectionMatrix();
      for (const b of A.boats) {
        const a = t * b.speed + b.phase;
        const x = b.cx + Math.cos(a) * b.rx, z = b.cz + Math.sin(a) * b.rz;
        const dx = -Math.sin(a) * b.rx, dz = Math.cos(a) * b.rz * (b.speed < 0 ? -1 : 1);
        b.root.position.set(x, b.y + Math.sin(t * 1.7 + b.phase) * 0.06, z);
        b.root.rotation.y = Math.atan2(dx, dz); b.root.rotation.z = Math.sin(t * 1.4 + b.phase) * 0.045;
      }
      if (A.heli) {
        const h = A.heli; const a = t * h.speed + h.t;
        h.root.position.set(h.cx + Math.cos(a) * h.r, h.y + Math.sin(t * .8) * .8, h.cz + Math.sin(a) * h.r * .72);
        h.root.rotation.y = -a + Math.PI; h.root.rotation.z = 0.18;
        for (const r of h.rotors) r.rotation.y += dt * 30; if (h.tail) h.tail.rotation.x += dt * 48;
      }
      if (A.jet) {
        A.jetT -= dt;
        if (A.jetT <= 0) {
          if (!A.jet.visible) {
            A.jetFrom.set(-120, 40 + rand(-3, 5), 96 + rand(-24, 10)); A.jetTo.set(185, 44 + rand(-2, 6), -62 + rand(-18, 12));
            A.jetDur = 10.5; A.jetRun = 0; A.jet.visible = true; A.jetT = 13.5;
          }
        }
        if (A.jet.visible) {
          A.jetRun = (A.jetRun || 0) + dt; const k = clamp(A.jetRun / A.jetDur, 0, 1);
          A.jet.position.lerpVectors(A.jetFrom, A.jetTo, k);
          A.jet.rotation.y = Math.atan2(A.jetTo.x - A.jetFrom.x, A.jetTo.z - A.jetFrom.z);
          A.jet.rotation.z = Math.sin(t * 1.2) * 0.05;
          if (k >= 1) { A.jet.visible = false; A.jetT = 2.5; }
        }
      }
      for (const b of A.beams) {
        const ang = t * 0.22 + b.phase; const dir = new THREE.Vector3(Math.sin(ang) * 0.85, 0.22 + Math.sin(ang * 0.7) * 0.12, Math.cos(ang) * 0.65).normalize();
        b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); b.mesh.scale.set(2.2, 46, 2.2); b.mesh.material.opacity = 0.055 + 0.025 * Math.sin(t * 1.8 + b.phase);
      }
      for (const f of A.fires) {
        f.t -= dt; if (f.t <= 0) f.t = f.period * rand(0.8, 1.2);
        const p = 1 - clamp(f.t / 0.7, 0, 1); // burst near t<=0.7
        const a = f.t <= 0.7 ? (1 - f.t / 0.7) : 0;
        f.mesh.scale.setScalar(0.2 + a * 2.4); f.mesh.material.opacity = a * 0.85;
        f.mesh.position.set(f.x, f.y, f.z);
      }
    },

    renderAmbient() {
      const A = this._amb; if (!A || !G.renderer || !G.world) return;
      G.renderer.render(G.world.scene, A.cam);
    },

    init() { this.ensureAmbient(); }
  };

  // --------------------------------------------------------------------------
  // JOINT OPS — off-map joint fire support, coordinated via the tactical console
  // --------------------------------------------------------------------------
  const FIRE_ORDER = ['sat', 'arty', 'air', 'airclear', 'naval'];
  const FIRES = [
    { id: 'sat', name: '侦察卫星', short: '卫星侦察', en: 'ISR SWEEP', key: '7', cost: 1, cd: 20, radius: 42, color: '#56dce2', desc: '过顶扫描 42m 区域，标记敌军 16 秒。不造成伤害。' },
    { id: 'arty', name: '155mm 炮兵营', short: '炮兵营', en: 'ARTILLERY', key: '8', cost: 2, cd: 30, radius: 8.5, color: '#f0ad2f', desc: '5 发校射炮弹覆盖 8.5m 区域，摧毁集群与轻装甲。' },
    { id: 'air', name: '歼-20 对地打击', short: '歼-20 空袭', en: 'J-20 STRIKE', key: '9', cost: 3, cd: 42, radius: 10, color: '#ff9062', desc: '3 枚精确制导炸弹，重创 10m 内目标；电子干扰时链路受限。' },
    { id: 'airclear', name: '制空清扫', short: '制空清扫', en: 'AIR SWEEP', key: 'Q', cost: 3, cd: 45, radius: 0, global: true, color: '#62d7ff', desc: '呼叫航空兵制空编队：固定 3 秒后进入空域，清扫当时全部敌方空中目标（武直 / 攻击机 / 无人机）。电子干扰时链路受限。' },
    { id: 'naval', name: 'AEGIS-7 舰炮', short: '舰炮支援', en: 'NAVAL GUNFIRE', key: '0', cost: 2, cd: 34, radius: 7.5, color: '#b7a7ff', desc: '4 发 127mm 舰炮弹幕，压制 7.5m 区域。' }
  ];

  const JointOps = {
    defs: FIRES,
    cds: {}, pending: [], zones: [], tacTarget: null, targetMission: null, lastKind: 'arty', strikeJet: null, strikeJetT: 0,
    airSweepAt: 0, airCue: {},
    resetForMission() {
      this.cds = {}; this.pending.length = 0; this.clearZones(); this.tacTarget = null; this.targetMission = null; this.lastKind = 'arty';
      this.airSweepAt = 0; this.airCue = {};
      if (this.strikeJet) { this.strikeJet.visible = false; this.strikeJetT = 0; }
    },
    airThreatList() { return (G.enemies || []).filter(e => e.alive && e.def && e.def.fly && e.pos.y > 2.2); },
    airThreatCount() { return this.airThreatList().length; },
    airSweepIn() { return Math.max(0, (this.airSweepAt || 0) - (G.runTime || 0)); },
    def(id) { return FIRES.find(f => f.id === id) || null; },
    cd(id) { return Math.max(0, this.cds[id] || 0); },
    clearZones() {
      for (const z of this.zones) { if (z.mesh && z.mesh.parent) z.mesh.parent.remove(z.mesh); if (z.mesh && z.mesh.geometry) z.mesh.geometry.dispose(); if (z.mesh && z.mesh.material) z.mesh.material.dispose(); }
      this.zones.length = 0;
    },
    ensureTarget() {
      if (!this.tacTarget || this.targetMission !== G.mission) {
        const p = G.player;
        if (G.objectivePos) this.tacTarget = { x: clamp(G.objectivePos.x, -46, 148), z: clamp(G.objectivePos.z, -38, 100) };
        else if (p) { const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); this.tacTarget = { x: clamp(p.pos.x + fx * 26, -46, 148), z: clamp(p.pos.z + fz * 26, -38, 100) }; }
        else this.tacTarget = { x: 20, z: 10 };
        this.targetMission = G.mission || 'none';
      }
      return this.tacTarget;
    },
    setTarget(x, z) { this.tacTarget = { x: clamp(x, -46, 148), z: clamp(z, -38, 100) }; this.targetMission = G.mission || 'none'; return this.tacTarget; },
    enemyCount(x, z, r) { let n = 0; for (const e of G.enemies || []) if (e.alive && !e.def.fly && Math.hypot(e.pos.x - x, e.pos.z - z) <= r) n++; return n; },
    canCall(id) {
      const d = this.def(id); if (!d) return { ok: false, reason: '未知火力资产' };
      const p = G.player; if (!p || p.dead) return { ok: false, reason: '无法呼叫' };
      if (G.mode !== 'playing' && G.mode !== 'tactical' && G.mode !== 'command') return { ok: false, reason: '当前不在战斗状态' };
      if (this.cd(id) > 0.05) return { ok: false, reason: `${d.name} 冷却中 ${Math.ceil(this.cd(id))}s` };
      if (p.cp < d.cost) return { ok: false, reason: `指挥点不足（需要 ${d.cost} CP）` };
      if ((id === 'sat' || id === 'air' || id === 'airclear') && (G.jammerActive || (BP.Warfare && BP.Warfare.jamActive))) return { ok: false, reason: '敌方电子干扰中：卫星 / 空军链路受限（可呼叫炮兵或舰炮）' };
      if (id === 'airclear' && !this.airThreatCount()) return { ok: false, reason: '当前空域无敌方空中目标' };
      return { ok: true };
    },
    ensureStrikeJet() {
      if (this.strikeJet || !G.world || !G.world.scene || !BP.createJetMesh) return;
      try {
        const jm = BP.createJetMesh({ armor: 0x3d484d, cloth: 0x222c30, accent: 0xe0a83e, visor: 0x7befff });
        jm.root.visible = false; jm.root.scale.setScalar(1.35); G.world.scene.add(jm.root); this.strikeJet = jm.root;
      } catch (e) { this.strikeJet = null; }
    },
    call(id, x, z) {
      const d = this.def(id); if (!d) return false;
      const c = this.canCall(id);
      if (!c.ok) { BP.toast(c.reason, 'warn', 1800); try { window.AudioSys && window.AudioSys.ui && window.AudioSys.ui(); } catch (e) { } return false; }
      const p = G.player; p.cp -= d.cost; this.cds[id] = d.cd;
      if (G.stats) { G.stats.cpSpent = (G.stats.cpSpent || 0) + d.cost; G.stats.jointFires = (G.stats.jointFires || 0) + 1; }
      if (p.stats) p.stats.cpSpent = (p.stats.cpSpent || 0) + d.cost;
      const tx = clamp(x, -46, 148), tz = clamp(z, -38, 100);
      const now = G.runTime;
      const push = (ev) => { ev.at = now + ev.delay; this.pending.push(ev); };
      const gy = (x2, z2) => { if (BP.onLand && BP.onLand(x2, z2)) { try { return BP.islandGroundH && x2 > 63 ? Math.max(0.35, BP.islandGroundH(x2, z2)) : 0.4; } catch (e) { return 0.4; } } return 0.18; };
      if (id === 'sat') {
        try { if (BP.Director && BP.Director.revealEnemies) BP.Director.revealEnemies(tx, tz, d.radius, 16); } catch (e) { for (const e of G.enemies) if (e.alive && !e.def.fly && Math.hypot(e.pos.x - tx, e.pos.z - tz) <= d.radius) e.reveal(16); }
        this.addZone(tx, tz, d.radius, d.color, 2.2);
        BP.toast(`${d.name}过顶：已标记 ${this.enemyCount(tx, tz, d.radius)} 个地面目标`, 'good', 2400);
        BP.radio('AEGIS-7 CIC', '侦察卫星过顶扫描完成，目标数据已下传至小队终端。', 2600);
        try { window.AudioSys && window.AudioSys.radio && window.AudioSys.radio(); } catch (e) { }
      } else if (id === 'arty') {
        const n = 5; for (let i = 0; i < n; i++) { const ang = rand(0, Math.PI * 2), rr = rand(0, 4.2); const ex = tx + Math.cos(ang) * rr, ez = tz + Math.sin(ang) * rr; push({ kind: 'shell', delay: 0.8 + i * 0.38 + rand(0, 0.14), x: ex, z: ez, y: gy(ex, ez), radius: 7.2, dmg: 76, style: d }); }
        this.addZone(tx, tz, d.radius, d.color, 3.1);
        BP.toast(`155mm 炮兵营火力请求已批准 · 5 发校射弹`, 'info', 2400);
        BP.radio('AEGIS-7 CIC', '炮兵营收到，校射开始。坐标已装订，注意冲击波。', 2600);
        try { window.AudioSys && window.AudioSys.radio && window.AudioSys.radio(); } catch (e) { }
      } else if (id === 'naval') {
        const n = 4; for (let i = 0; i < n; i++) { const ang = rand(0, Math.PI * 2), rr = rand(0, 3.8); const ex = tx + Math.cos(ang) * rr, ez = tz + Math.sin(ang) * rr; push({ kind: 'shell', delay: 0.9 + i * 0.44 + rand(0, 0.12), x: ex, z: ez, y: gy(ex, ez), radius: 8.0, dmg: 96, style: d }); }
        this.addZone(tx, tz, d.radius, d.color, 3.2);
        BP.toast(`AEGIS-7 舰炮支援已开火 · 4 发 127mm 弹幕`, 'info', 2400);
        BP.radio('AEGIS-7 舰炮席', '舰炮开火！127mm 弹着观测中，地面小队注意避开目标区。', 2600);
        try { window.AudioSys && window.AudioSys.radio && window.AudioSys.radio(); } catch (e) { }
      } else if (id === 'air') {
        const n = 3; for (let i = 0; i < n; i++) { const ang = rand(0, Math.PI * 2), rr = rand(0, 3.4); const ex = tx + Math.cos(ang) * rr, ez = tz + Math.sin(ang) * rr; push({ kind: 'air', delay: 1.25 + i * 0.32 + rand(0, 0.1), x: ex, z: ez, y: gy(ex, ez), radius: 10.5, dmg: 150, style: d }); }
        this.addZone(tx, tz, d.radius, d.color, 2.6);
        this.launchStrikeJet(tx, tz);
        BP.toast(`歼-20「威龙」已进入对地攻击航线 · 3 枚制导炸弹`, 'info', 2400);
        BP.radio('歼-20 01', '威龙收到，正在进入轰炸航线，目标坐标已确认。', 2600);
        try { window.AudioSys && window.AudioSys.radio && window.AudioSys.radio(); } catch (e) { }
      } else if (id === 'airclear') {
        this.airSweepAt = now + 3; this.airCue = {};
        push({ kind: 'airclear', delay: 3, style: d });
        BP.toast('制空清扫已批准 · 3 秒后航空兵进入空域', 'info', 2800);
        BP.radio('AEGIS-7 CIC', '空军制空编队已起飞，3 秒后进入战区，届时清扫空域内全部敌机。', 3000);
        try { window.AudioSys && window.AudioSys.radio && window.AudioSys.radio(); } catch (e) { }
      }
      if (G.mode === 'tactical' && BP.closeTransient) BP.closeTransient('tactical');
      return true;
    },
    addZone(x, z, r, color, dur) {
      if (!G.world || !G.world.scene) return;
      const geo = new THREE.RingGeometry(r * 0.86, r, 48);
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
      const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.28, z); m.renderOrder = 5; G.world.scene.add(m);
      this.zones.push({ mesh: m, t: 0, dur, x, z, r });
    },
    launchStrikeJet(tx, tz) {
      this.ensureStrikeJet(); if (!this.strikeJet) return;
      const j = this.strikeJet; j.visible = true;
      const ang = rand(-0.4, 0.4); const dx = Math.cos(ang), dz = Math.sin(ang);
      j.userData.from = new THREE.Vector3(tx - dx * 95, 36, tz - dz * 95);
      j.userData.to = new THREE.Vector3(tx + dx * 95, 24, tz + dz * 95);
      j.position.copy(j.userData.from); j.rotation.y = Math.atan2(dx, dz);
      this.strikeJetT = 2.6;
    },
    airSweep(style) {
      const p = G.player; const list = this.airThreatList(); const d = style || this.def('airclear');
      let killed = 0;
      for (const e of list) {
        if (!e.alive) continue;
        try {
          BP.FX && BP.FX.tracer && BP.FX.tracer({ x: e.pos.x + rand(-16, 16), y: e.pos.y + rand(18, 30), z: e.pos.z + rand(-16, 16) }, { x: e.pos.x, y: e.pos.y, z: e.pos.z }, 0x8be9ff, 0.14);
          BP.FX && BP.FX.explosion && BP.FX.explosion({ x: e.pos.x, y: e.pos.y, z: e.pos.z }, 5.4);
          const sp = window.AudioSys && window.AudioSys.spatial ? window.AudioSys.spatial(e.pos) : { pan: 0, dist: 20 };
          window.AudioSys && window.AudioSys.explosion && window.AudioSys.explosion(sp.pan, sp.dist);
        } catch (err) { }
        const res = e.takeDamage(99999, 'chest', { weapon: { name: '制空清扫', pen: 0.95, antiAir: true }, sourceType: 'player', source: p });
        if (res && res.killed) killed++;
        try { if (res && res.dealt > 0 && BP.FX && BP.FX.damageNumber) BP.FX.damageNumber({ x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z }, Math.round(Math.min(res.dealt, 9999)), false, !!(res && res.killed)); } catch (err) { }
      }
      const cx = p ? p.pos.x : 0, cz = p ? p.pos.z : 0;
      this.launchStrikeJet(cx, cz);
      if (G.stats) G.stats.airSweeps = (G.stats.airSweeps || 0) + 1;
      BP.toast('制空清扫完成 · 击落 ' + killed + ' 个空中目标', killed ? 'good' : 'info', 2800);
      BP.radio('AEGIS-7 CIC', killed ? ('空域清扫完成，' + killed + ' 个空中目标已击落。') : '空域清扫完成，未发现空中目标。', 3000);
      try { window.AudioSys && window.AudioSys.uiBig && window.AudioSys.uiBig(); } catch (err) { }
    },
    explodeAt(x, z, y, radius, dmg, style) {
      const pos = { x, y: Math.max(0.4, y), z };
      try { BP.FX && BP.FX.explosion(pos, radius); BP.FX && BP.FX.shockwave && BP.FX.shockwave({ x, y: 0.35, z }, radius * .4, radius * 1.15, .5, style.color ? 0xff9a52 : 0xffa53e); } catch (e) { }
      try { const sp = window.AudioSys && window.AudioSys.spatial ? window.AudioSys.spatial(pos) : { pan: 0, dist: 18 }; window.AudioSys && window.AudioSys.explosion && window.AudioSys.explosion(sp.pan, sp.dist); } catch (e) { }
      const p = G.player;
      for (const e of G.enemies || []) {
        if (!e.alive) continue;
        if (e.def.fly && e.pos.y > 7) continue;
        const cy = e.pos.y + (e.isVehicle ? 1.2 : e.isBoat ? 1.0 : 1.0);
        let d = Math.hypot(e.pos.x - x, e.pos.y + 0.8 - y, e.pos.z - z);
        if (d > radius + 2.2) continue;
        let mul = e.isVehicle ? (style.id === 'air' ? 1.65 : style.id === 'naval' ? 1.35 : 1.0) : 1;
        let finalDmg = dmg * (1 - clamp((d - 0.7) / Math.max(1, radius), 0, 1) * 0.55) * mul;
        const zone = e.isVehicle ? 'hull' : 'chest';
        const res = e.takeDamage(finalDmg, zone, { weapon: { name: style.name, pen: 0.86 }, sourceType: 'player', source: p });
        if (res && res.dealt > 0) {
          try { BP.FX && BP.FX.damageNumber && BP.FX.damageNumber({ x: e.pos.x, y: cy + 0.6, z: e.pos.z }, res.dealt, false, res.killed); } catch (err) { }
        }
      }
      if (p && !p.dead) { const d = Math.hypot(p.pos.x - x, p.pos.z - z); if (d < radius * 1.9) p.shake = Math.min(1, (p.shake || 0) + 0.32 * (1 - d / (radius * 1.9))); }
      if (G.stats) G.stats.jointShells = (G.stats.jointShells || 0) + 1;
    },
    update(dt) {
      for (const id of FIRE_ORDER) if (this.cds[id] > 0) this.cds[id] = Math.max(0, this.cds[id] - dt);
      if (G.mode !== 'playing' && G.mode !== 'tactical' && G.mode !== 'command') return;
      const now = G.runTime;
      if (this.airSweepAt > 0) {
        const left = this.airSweepAt - now;
        if (left <= 1.5 && !this.airCue.c3) { this.airCue.c3 = true; BP.radio('AEGIS-7 CIC', '制空编队 1 秒后进入空域，各小队注意空情。', 2000); }
        if (left <= 1 && !this.airCue.c1) { this.airCue.c1 = true; BP.toast('制空清扫进入倒计时 · 1 秒', 'info', 1400); }
        if (left <= 0) this.airSweepAt = 0;
      }
      if (this.pending.length) {
        for (let i = this.pending.length - 1; i >= 0; i--) {
          const ev = this.pending[i];
          if (now >= ev.at) { this.pending.splice(i, 1); if (ev.kind === 'airclear') this.airSweep(ev.style); else this.explodeAt(ev.x, ev.z, ev.y, ev.radius, ev.dmg, ev.style); }
        }
      }
      // zones
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i]; z.t += dt; const k = z.t / z.dur;
        if (k >= 1) { if (z.mesh.parent) z.mesh.parent.remove(z.mesh); z.mesh.geometry.dispose(); z.mesh.material.dispose(); this.zones.splice(i, 1); continue; }
        z.mesh.material.opacity = (0.35 + 0.45 * Math.abs(Math.sin(k * Math.PI * 4))) * (1 - k * .35);
        const sc = 1 + Math.sin(k * Math.PI * 5) * .025; z.mesh.scale.setScalar(sc);
      }
      if (this.strikeJet && this.strikeJet.visible) {
        this.strikeJetT -= dt; const j = this.strikeJet; const u = j.userData;
        const k = 1 - clamp(this.strikeJetT / 2.6, 0, 1);
        j.position.lerpVectors(u.from, u.to, k);
        if (k > 0.42 && k < 0.68) { try { BP.FX && BP.FX.tracer({ x: j.position.x, y: j.position.y - 1, z: j.position.z }, { x: j.position.x + rand(-3, 3), y: 1, z: j.position.z + rand(-3, 3) }, 0xffd08a, 0.12); } catch (e) { } }
        if (this.strikeJetT <= 0) j.visible = false;
      }
    },
    targetInfo(id) {
      const t = this.ensureTarget(); const d = this.def(id) || this.def(this.lastKind); const p = G.player;
      return { x: t.x, z: t.z, radius: d.radius, count: this.enemyCount(t.x, t.z, d.radius), dist: p ? Math.hypot(p.pos.x - t.x, p.pos.z - t.z) : 0, kind: d.id, air: this.airThreatCount(), sweeping: this.airSweepIn() };
    },
    callFromUI(id) {
      const t = this.ensureTarget(); this.lastKind = id;
      return this.call(id, t.x, t.z);
    },
    mapClickToWorld(canvas, clientX, clientY) {
      const v = canvas._theaterView; if (!v) return null;
      const r = canvas.getBoundingClientRect();
      const cxp = clientX - r.left, cyp = clientY - r.top;
      const mx = (cxp - (canvas._tacOx != null ? canvas._tacOx : v.ox)) / v.s;
      const my = (cyp - (canvas._tacOy != null ? canvas._tacOy : v.oy)) / v.s;
      if (mx < 0 || mx > MW || my < 0 || my > MH) return null;
      return { x: clamp(mx / MS + MX0, -46, 148), z: clamp(my / MS + MZ0, -38, 100) };
    }
  };

  BP.Theater = Theater;
  BP.JointOps = JointOps;
})();