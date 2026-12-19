/* ==========================================================================
   10_vehicles.js  v5 — player-operable tank / attack helicopter / patrol boat
   CPU-side driving, gunnery, absorption & chase cameras. No extra GPU post FX.
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { THREE, clamp, damp, rand, angleLerp, G, FX, AudioSys, Input } = BP;

  const GEO = {
    box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 12, 9),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 12), plane: new THREE.PlaneGeometry(1, 1)
  };
  const matCache = new Map();
  function mat(color, metal = 0.4, rough = 0.6, emissive = 0, ei = 0) {
    const k = `${color}_${metal}_${rough}_${emissive}_${ei}`;
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive, emissiveIntensity: ei }));
    return matCache.get(k);
  }
  function part(parent, geo, m, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
    const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o;
  }
  const normAngle = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
  const camFwd = yaw => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
  const camRight = yaw => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });
  const camDir = (yaw, pitch) => { const cp = Math.cos(pitch); return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp }; };

  const STYLE_TANK = { cloth: 0x35525a, armor: 0x18262b, accent: 0x55dfe6, visor: 0x7df3ff, gunAccent: 0x55dfe6 };
  const STYLE_HELI = { cloth: 0x2c4a55, armor: 0x142229, accent: 0x5fe6ea, visor: 0x8ff7ff, gunAccent: 0x5fe6ea };
  const STYLE_BOAT = { cloth: 0x2c4a52, armor: 0x14242a, accent: 0x5fe6ea, visor: 0x8ff7ff, gunAccent: 0x5fe6ea };

  const VehicleSys = {
    promptEl: null, hudEl: null, lastBoardT: -99, seaToastT: -99,

    ensureDom() {
      if (this.promptEl || typeof document === 'undefined') return;
      const mk = (id) => { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); return d; };
      const p = mk('vehPrompt');
      p.style.cssText = 'position:fixed;left:50%;bottom:21%;transform:translateX(-50%);display:none;z-index:32;pointer-events:none;padding:7px 14px;border:1px solid rgba(99,229,234,.55);background:rgba(6,14,17,.82);color:#d9f5f6;font:600 13px/1.35 "Barlow Condensed","Noto Sans SC",sans-serif;letter-spacing:.03em;border-radius:2px;text-align:center;max-width:80vw;box-shadow:0 0 18px rgba(0,0,0,.45)';
      const h = mk('vehHud');
      h.style.cssText = 'position:fixed;left:50%;bottom:150px;transform:translateX(-50%);display:none;z-index:31;pointer-events:none;padding:6px 16px;border:1px solid rgba(99,229,234,.42);background:rgba(5,11,14,.84);color:#d7f6f7;font:600 12.5px/1.5 "Barlow Condensed","Noto Sans SC",sans-serif;letter-spacing:.04em;border-radius:2px;text-align:center;white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis;box-shadow:0 4px 18px rgba(0,0,0,.35)';
      this.promptEl = p; this.hudEl = h;
    },
    hideUi() { if (this.promptEl) this.promptEl.style.display = 'none'; if (this.hudEl) this.hudEl.style.display = 'none'; },

    clear() {
      for (const v of (G.vehicles || [])) {
        if (v.root && v.root.parent) v.root.parent.remove(v.root);
        if (v.wake && v.wake.parent) v.wake.parent.remove(v.wake);
        if (v.shadow && v.shadow.parent) v.shadow.parent.remove(v.shadow);
      }
      G.vehicles = [];
      this.current = null; this.lastBoardT = -99; this.seaToastT = -99;
      this.ensureDom(); this.hideUi();
      const p = G.player;
      if (p && p.vehicleRef) { p.vehicleRef = null; if (p.viewRoot) p.viewRoot.visible = true; if (G.camera) { G.camera.fov = p.baseFov || 88; G.camera.updateProjectionMatrix(); G.camera.rotation.order = 'YXZ'; } }
    },

    makeTank() {
      const m = BP.createTankMesh(STYLE_TANK);
      const glow = new THREE.MeshBasicMaterial({ color: 0x7df3ff, toneMapped: false });
      part(m.root, GEO.box, mat(0x2b6c74, 0.5, 0.4, 0x1d8d99, 0.35), 1.9, 0.06, 0.5, 0, 1.38, -1.5);   // hull IFF stripe
      part(m.turret, GEO.sph, glow, 0.11, 0.11, 0.11, 0, 0.68, -0.9);                              // turret beacon
      part(m.turret, GEO.box, glow, 0.5, 0.06, 0.16, 0, 0.64, -1.35);
      part(m.turret, GEO.box, mat(0x2b6c74, 0.45, 0.45, 0x1d8d99, 0.25), 0.55, 0.045, 1.4, 0, 0.57, 0.5);
      const lamp = new THREE.MeshBasicMaterial({ color: 0xfff1c9, toneMapped: false }), tail = new THREE.MeshBasicMaterial({ color: 0xff5a4a, toneMapped: false });
      part(m.root, GEO.sph, lamp, 0.16, 0.11, 0.07, -1.38, 1.05, 3.02);
      part(m.root, GEO.sph, lamp, 0.16, 0.11, 0.07, 1.38, 1.05, 3.02);
      part(m.root, GEO.box, tail, 0.45, 0.07, 0.05, -1.25, 1.12, -3.02);
      part(m.root, GEO.box, tail, 0.45, 0.07, 0.05, 1.25, 1.12, -3.02);
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.1, 18), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.34, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.05; m.root.add(shadow);
      return { root: m.root, body: m.root, turret: m.turret, barrel: m.barrel, barrelBaseZ: m.barrelBaseZ, wheels: m.wheels, rotors: [] };
    },
    makeHeli() {
      const m = BP.createHeliMesh(STYLE_HELI);
      const glow = new THREE.MeshBasicMaterial({ color: 0x8ff7ff, toneMapped: false });
      part(m.body, GEO.box, mat(0x2b6c74, 0.45, 0.4, 0x1d8d99, 0.3), 1.0, 0.05, 0.5, 0, 1.12, -1.45);
      part(m.body, GEO.sph, glow, 0.1, 0.1, 0.1, 0, 1.48, -1.5);
      // navigation / anti-collision lights make the friendly airframe readable in the dark
      part(m.body, GEO.box, mat(0x2b6c74, 0.45, 0.4, 0x1d8d99, 0.35), 0.9, 0.045, 1.9, 0, 0.62, -0.2);
      part(m.body, GEO.sph, new THREE.MeshBasicMaterial({ color: 0xff5a4a, toneMapped: false }), 0.11, 0.08, 0.11, -2.05, 0.62, 0.5);
      part(m.body, GEO.sph, new THREE.MeshBasicMaterial({ color: 0x63ff9a, toneMapped: false }), 0.11, 0.08, 0.11, 2.05, 0.62, 0.5);
      part(m.body, GEO.box, new THREE.MeshBasicMaterial({ color: 0xfff1c9, toneMapped: false }), 0.6, 0.07, 0.08, 0, 0.28, 2.2);
      part(m.body, GEO.box, new THREE.MeshBasicMaterial({ color: 0xffd18a, toneMapped: false }), 0.12, 0.12, 0.12, -0.75, 0.34, -3.4);
      part(m.body, GEO.box, new THREE.MeshBasicMaterial({ color: 0xffd18a, toneMapped: false }), 0.12, 0.12, 0.12, 0.75, 0.34, -3.4);
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.0, 16), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2; m.body.add(shadow); shadow.position.y = -1.9; // drops below fuselage; hidden at altitude by scale
      return { root: m.root, body: m.body, rotors: m.rotors, tailRotor: m.tailRotor, shadowLocal: shadow };
    },
    makeJet() {
      // v0.9 歼-20「威龙」 stealth fighter — twin-engine, canards, delta wings, canted twin tails.
      const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
      const dark = mat(0x2a363e, 0.58, 0.42), panel = mat(0x3b4b55, 0.5, 0.46), deep = mat(0x1d2830, 0.35, 0.6), steel = mat(0x9aa6ac, 0.8, 0.3);
      const iff = mat(0x2b6c74, 0.45, 0.4, 0x1d8d99, 0.4);
      const canopy = mat(0x0a1e28, 0.25, 0.14, 0x1c8fa3, 0.85);
      const glow = new THREE.MeshBasicMaterial({ color: 0x8ff7ff, toneMapped: false });
      const afterMat = new THREE.MeshBasicMaterial({ color: 0xffb15c, toneMapped: false, transparent: true, opacity: 0.78 });
      const afterMat2 = afterMat.clone();
      // fuselage + chined nose
      part(body, GEO.box, dark, 1.55, 0.62, 6.6, 0, 0, -0.35);
      part(body, GEO.box, panel, 1.08, 0.34, 2.8, 0, 0.32, -0.9);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.66, 3.2, 4), panel);
      nose.rotation.x = Math.PI / 2; nose.rotation.y = Math.PI / 4; nose.position.set(0, -0.02, 4.55); nose.scale.set(1.05, 1.0, 0.68); body.add(nose);
      // canopy + cockpit spine
      part(body, GEO.sph, canopy, 0.5, 0.36, 1.05, 0, 0.36, 2.35);
      part(body, GEO.box, deep, 0.3, 0.12, 1.9, 0, 0.53, 0.8);
      // delta wings (swept, with cyan IFF leading-edge strips)
      const wl = part(body, GEO.box, panel, 4.6, 0.085, 2.55, -2.6, -0.02, -1.7, 0, 0.52, 0);
      const wr = part(body, GEO.box, panel, 4.6, 0.085, 2.55, 2.6, -0.02, -1.7, 0, -0.52, 0);
      part(body, GEO.box, iff, 4.3, 0.03, 0.14, -2.48, 0.04, -1.05, 0, 0.52, 0);
      part(body, GEO.box, iff, 4.3, 0.03, 0.14, 2.48, 0.04, -1.05, 0, -0.52, 0);
      part(body, GEO.box, deep, 0.85, 0.07, 1.2, -4.35, 0.0, -2.55, 0, 0.52, 0); part(body, GEO.box, deep, 0.85, 0.07, 1.2, 4.35, 0.0, -2.55, 0, -0.52, 0);
      // canards
      for (const sx of [-1, 1]) {
        part(body, GEO.box, panel, 1.55, 0.06, 0.85, sx * 1.28, 0.16, 2.7, 0, sx * 0.38, 0);
        part(body, GEO.box, iff, 1.45, 0.03, 0.09, sx * 1.28, 0.195, 2.94, 0, sx * 0.38, 0);
        // intakes
        part(body, GEO.box, deep, 0.52, 0.48, 1.5, sx * 0.86, -0.12, 0.65);
        part(body, GEO.box, steel, 0.46, 0.36, 0.08, sx * 0.86, -0.12, 1.42);
        // canted twin vertical tails
        part(body, GEO.box, panel, 0.1, 1.75, 1.45, sx * 1.08, 1.0, -3.0, 0, 0, sx * -0.24);
        part(body, GEO.box, iff, 0.115, 0.16, 1.35, sx * 1.27, 1.82, -3.0, 0, 0, sx * -0.24);
        // under-wing missile pylons
        part(body, GEO.box, deep, 0.14, 0.22, 1.25, sx * 2.35, -0.16, -1.55, 0, sx * 0.52, 0);
        part(body, GEO.cyl, steel, 0.055, 1.35, 0.055, sx * 2.42, -0.3, -1.5, Math.PI / 2, 0, 0);
        // twin engines / nozzles
        part(body, GEO.cyl, deep, 0.43, 2.1, 0.43, sx * 0.46, 0.0, -4.1, Math.PI / 2, 0, 0);
        part(body, GEO.cyl, steel, 0.38, 0.34, 0.38, sx * 0.46, 0.0, -5.17, Math.PI / 2, 0, 0);
      }
      // weapon-bay belly + IFF spine + nav lights
      part(body, GEO.box, deep, 0.9, 0.05, 2.6, 0, -0.33, -0.4);
      part(body, GEO.box, iff, 0.16, 0.035, 2.9, 0, 0.56, -1.1);
      part(body, GEO.box, glow, 0.34, 0.05, 0.12, 0, 0.42, -2.8);
      part(body, GEO.sph, new THREE.MeshBasicMaterial({ color: 0xff5a4a, toneMapped: false }), 0.1, 0.08, 0.1, -2.05, 0.08, -1.9);
      part(body, GEO.sph, new THREE.MeshBasicMaterial({ color: 0x63ff9a, toneMapped: false }), 0.1, 0.08, 0.1, 2.05, 0.08, -1.9);
      // afterburner flames (flicker with throttle in updateJet)
      const exL = part(body, GEO.sph, afterMat, 0.32, 0.32, 0.95, -0.46, 0, -5.42);
      const exR = part(body, GEO.sph, afterMat2, 0.32, 0.32, 0.95, 0.46, 0, -5.42);
      body.scale.setScalar(1.05);
      root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      return { root, body, rotors: [], exhausts: [{ mesh: exL, mat: afterMat }, { mesh: exR, mat: afterMat2 }] };
    },
    makeBoat() {
      const m = BP.createBoatMesh(STYLE_BOAT);
      const glow = new THREE.MeshBasicMaterial({ color: 0x8ff7ff, toneMapped: false });
      part(m.body, GEO.box, mat(0x2b6c74, 0.45, 0.4, 0x1d8d99, 0.3), 2.35, 0.08, 0.5, 0, 1.02, 1.5);
      part(m.body, GEO.box, glow, 0.4, 0.07, 0.1, 0, 2.4, -1.65);
      part(m.body, GEO.sph, new THREE.MeshBasicMaterial({ color: 0xfff1c9, toneMapped: false }), 0.22, 0.16, 0.12, 0, 1.12, 3.38);
      part(m.body, GEO.sph, new THREE.MeshBasicMaterial({ color: 0xff5a4a, toneMapped: false }), 0.12, 0.12, 0.12, -1.1, 2.1, -2.4);
      part(m.body, GEO.sph, new THREE.MeshBasicMaterial({ color: 0x63ff9a, toneMapped: false }), 0.12, 0.12, 0.12, 1.1, 2.1, -2.4);
      const wakeMat = new THREE.MeshBasicMaterial({ color: 0xbfeef3, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false });
      const wake = new THREE.Mesh(GEO.plane, wakeMat);
      wake.rotation.x = -Math.PI / 2; wake.position.set(0, -0.5, -6.4); wake.scale.set(4.2, 9.5, 1); wake.visible = false;
      m.root.add(wake);
      return { root: m.root, body: m.body, turret: m.turret, rotors: [], wake };
    },

    addVehicle(type, cfg) {
      let m, name, maxHp, armor, radius;
      if (type === 'tank') { m = this.makeTank(); name = 'M1「铁砧」主战坦克'; maxHp = 950; armor = 0.6; radius = 2.5; }
      else if (type === 'heli') { m = this.makeHeli(); name = '直-9「海鹞」武装直升机'; maxHp = 400; armor = 0.32; radius = 2.5; }
      else if (type === 'jet') { m = this.makeJet(); name = '歼-20「威龙」隐身战斗机'; maxHp = 560; armor = 0.3; radius = 3.3; }
      else { m = this.makeBoat(); name = '「海燕」巡逻快艇'; maxHp = 460; armor = 0.42; radius = 2.6; }
      if (cfg.name) name = cfg.name; if (cfg.maxHp) maxHp = cfg.maxHp;
      const v = {
        id: BP.uid('veh'), type, name, root: m.root, turret: m.turret || null, barrel: m.barrel || null, barrelBaseZ: m.barrelBaseZ || 3.05,
        wheels: m.wheels || [], rotors: m.rotors || [], tailRotor: m.tailRotor || null, wake: m.wake || null, shadowLocal: m.shadowLocal || null,
        pos: new THREE.Vector3(cfg.x, cfg.y != null ? cfg.y : 0, cfg.z), yaw: cfg.yaw || 0, roll: 0, pitch: 0,
        hp: maxHp, maxHp, armor, radius, alive: true, occupied: false, speedCur: 0, velX: 0, velZ: 0, velY: 0,
        fireCd: 0, secondaryCd: 0, wvrCd: 0, reloadT: 0, ammo: type === 'heli' ? 350 : type === 'jet' ? 480 : type === 'boat' ? 520 : 0, shots: 0,
        secAmmo: type === 'jet' ? 6 : 0, wvrAmmo: type === 'jet' ? 4 : 0, exhausts: m.exhausts || [],
        recoil: 0, justBoarded: 0, hudT: 0, seed: rand(0, 6.28), lastHitAt: -99, seaBlockT: -99,
        flares: type === 'jet' ? 8 : 3, flareCd: 0, flareT: 0, lockWarn: false
      };
      m.root.position.copy(v.pos); m.root.rotation.order = 'YXZ'; m.root.rotation.y = v.yaw;
      m.root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      G.world.scene.add(m.root);
      G.vehicles.push(v);
      return v;
    },

    reset() {
      this.clear();
      this.ensureDom();
      if (!G.world || !G.world.scene) return;
      // South road ("南道") open lane (z=37, x=-9..31): good north-south clearance, heading west
      this.addVehicle('tank', { x: 25, y: 0, z: 37, yaw: -Math.PI / 2 });
      // South-west helipad area near the original EX pad
      this.addVehicle('heli', { x: -25, y: 0.12, z: 35.5, yaw: 1.15 });
      // Berth B on the east pier (outer side of the pier head)
      this.addVehicle('boat', { x: 65.2, y: -0.58, z: 17, yaw: Math.PI / 2 });
      // v0.9: J-20 stealth fighter parked hot at AEGIS airbase (northwest pad)
      this.addVehicle('jet', { x: -26.0, y: 0, z: -33.5, yaw: 0.65 });
    },

    walkable(x, z) {
      // v6: harbor apron + east pier + jungle island land
      if (BP.onLand) return BP.onLand(x, z);
      if (Math.abs(x) < 47.0 && Math.abs(z) < 40.2) return true;
      if (x >= 48.6 && x <= 61.2 && z >= 14.1 && z <= 19.9) return true; // east pier deck
      return false;
    },
    freeSpot(x, z, feetY, clearVeh) {
      if (!this.walkable(x, z)) return false;
      if (BP.collidesAt(x, z, feetY, 1.75, 0.36, 0.38)) return false;
      if (clearVeh) for (const v of (G.vehicles || [])) if (v.alive && Math.hypot(v.pos.x - x, v.pos.z - z) < 3.2) return false;
      return true;
    },
    findExitSpot(v, p) {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = -Math.cos(v.yaw), rz = Math.sin(v.yaw);
      const cands = [[rx * 3.4, rz * 3.4], [-rx * 3.4, -rz * 3.4], [-fx * 4.2, -fz * 4.2], [fx * 4.2, fz * 4.2], [rx * 5.2, rz * 5.2], [-rx * 5.2, -rz * 5.2]];
      for (const [ox, oz] of cands) {
        const x = v.pos.x + ox, z = v.pos.z + oz;
        if (!this.walkable(x, z)) continue;
        const y = BP.floorAt(x, z, v.type === 'tank' ? 0.35 : 0.3, 0.6);
        if (!BP.collidesAt(x, z, y + 0.05, 1.75, 0.36, 0.38)) return { x, y: y + 0.02, z };
      }
      return { x: v.pos.x + rx * 3.0, y: Math.max(0.04, BP.floorAt(v.pos.x, v.pos.z, 0.3, 0.6)), z: v.pos.z + rz * 3.0 };
    },

    enter(p, v) {
      if (!p || !v || !v.alive || v.occupied || p.dead) return false;
      if (p.vehicleRef) return false;
      v.occupied = true; p.vehicleRef = v;
      p.vel.set(0, 0, 0); p.crouched = false; p.crouchAmt = 0; p.sprinting = false; p.sliding = false; p.adsT = 0; p.adsActive = false; p.triggerHeld = false;
      if (p.viewRoot) p.viewRoot.visible = false;
      p.yaw = v.yaw - Math.PI; p.pitch = 0; p.pos.copy(v.pos);
      p.onGround = v.type !== 'heli' && v.type !== 'jet';
      v.justBoarded = 0.28; v.speedCur = 0; v.velX = 0; v.velZ = 0; v.velY = 0; v.fireCd = Math.max(v.fireCd, 0.2); v.hudT = 0;
      if (v.type === 'jet') { v.pos.y = Math.max(v.pos.y, 15); v.speedCur = 56; v.velX = Math.sin(v.yaw) * v.speedCur; v.velZ = Math.cos(v.yaw) * v.speedCur; v.velY = 2.5; v.roll = 0; v.pitch = 0; v._prevCamYaw = p.yaw; p.onGround = false; }
      v.root.position.copy(v.pos); v.root.rotation.y = v.yaw;
      if (G.camera) { G.camera.fov = v.type === 'tank' ? 70 : v.type === 'heli' ? 76 : v.type === 'jet' ? 78 : 72; G.camera.updateProjectionMatrix(); }
      if (G.stats) G.stats.vehicleBoards = (G.stats.vehicleBoards || 0) + 1;
      this.current = v; this.lastBoardT = G.runTime;
      if (Input.justKeys) Input.justKeys.delete('KeyF');
      try { AudioSys.radio(); } catch (e) { }
      BP.toast && BP.toast(v.type === 'jet' ? '歼-20 升空 · 左键 30mm 机炮 · 右键 PL-15 · Q PL-10 · C 干扰弹 · F 返航降落' : `已登乘 ${v.name} · 按 F 离开`, 'good', v.type === 'jet' ? 3400 : 1900);
      this.showHud(v, p);
      return true;
    },
    tryBoard(p) {
      if (!p || p.dead || p.vehicleRef) return false;
      let best = null, bd = 1e9;
      for (const v of (G.vehicles || [])) {
        if (!v.alive || v.occupied) continue;
        const dy = (v.type === 'heli' || v.type === 'jet') ? Math.abs(v.pos.y - p.pos.y) : Math.abs(Math.max(-0.5, v.pos.y) - p.pos.y);
        if (dy > 3.0) continue;
        if (v.type === 'jet' && v.pos.y > (BP.floorAt ? BP.floorAt(v.pos.x, v.pos.z, 0.3, 0.6) : 0) + 2.2) continue;
        const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z);
        const R = v.type === 'jet' ? 11.5 : v.type === 'tank' ? 6.2 : v.type === 'heli' ? 7.0 : 12.6;
        if (v.type === 'boat' && p.pos.x < 48.2) continue;
        if (d < R && d < bd) { bd = d; best = v; }
      }
      if (!best) return false;
      return this.enter(p, best);
    },
    forceBoard(p, index) {
      const list = (G.vehicles || []).filter(v => v.alive);
      const v = index != null ? list[index | 0] : list[0];
      if (!v) return false;
      if (p.vehicleRef) this.forceExit(p, true);
      v.occupied = false; p.pos.set(v.pos.x + 1.5, v.type === 'heli' ? 0.05 : Math.max(0.02, v.pos.y), v.pos.z);
      return this.enter(p, v);
    },
    forceExit(p, silent) {
      if (!p || !p.vehicleRef) return;
      const v = p.vehicleRef;
      v.occupied = false; v.speedCur = 0; v.velX = v.velZ = v.velY = 0; v.justBoarded = 0.3;
      p.vehicleRef = null;
      if (p.viewRoot) p.viewRoot.visible = true;
      if (G.camera) { G.camera.fov = p.baseFov || 88; G.camera.updateProjectionMatrix(); G.camera.rotation.order = 'YXZ'; }
      p.pitch = 0; p.onGround = true; p.vel.set(0, 0, 0);
      this.current = null; this.hideUi();
      if (!silent) BP.toast && BP.toast(`已离开 ${v.name}`, 'info', 1300);
    },
    exit(p) {
      const v = p.vehicleRef; if (!v) return;
      if (v.type === 'boat') {
        if (Math.hypot(v.pos.x - 55.5, v.pos.z - 17) > 15.0) { BP.toast && BP.toast('把快艇开回东栈桥泊位附近（15 米内）再按 F 离艇', 'warn', 2000); return; }
        let spot = null;
        for (const [x, z] of [[60.0, 17], [58.2, 17], [56.2, 17], [60.4, 16.2], [60.4, 17.8], [56.0, 18.3]]) if (this.freeSpot(x, z, 0.05, false)) { spot = { x, y: 0.03, z }; break; }
        if (!spot) spot = { x: 55, y: 0.03, z: 17 };
        this.forceExit(p, true); p.pos.set(spot.x, spot.y, spot.z); p.vel.set(0, 0, 0); p.onGround = true;
        BP.toast && BP.toast('已离艇 · 东栈桥', 'info', 1300); return;
      }
      if (v.type === 'jet') {
        const base = (BP.Bases && (BP.Bases.nearestFriendly(v.pos.x, v.pos.z, 'air') || BP.Bases.nearestFriendly(v.pos.x, v.pos.z))) || { x: -26, z: -33.5, r: 30, jet: { x: -26, z: -33.5, yaw: 0.65 } };
        const d = Math.hypot(v.pos.x - base.x, v.pos.z - base.z);
        if (d > 34 || v.pos.y > 44) { BP.toast && BP.toast(`飞回 ${base.name || 'AEGIS 空军基地'}上空（高度 44m 以下、基地 34m 内）再按 F 返航降落`, 'warn', 2400); return; }
        const fy = BP.floorAt ? BP.floorAt(base.x, base.z, 0.3, 0.6) : 0;
        v.pos.set(base.x, fy, base.z); v.yaw = (base.jet && base.jet.yaw != null) ? base.jet.yaw : 0.65; v.speedCur = 0; v.velX = v.velZ = v.velY = 0; v.roll = 0; v.pitch = 0; v._prevCamYaw = null;
        v.root.rotation.set(0, v.yaw, 0); v.root.position.copy(v.pos);
        p.pitch = 0; p.yaw = v.yaw - Math.PI;
        const sp = this.findExitSpot(v, p);
        this.forceExit(p, true); p.pos.set(sp.x, sp.y, sp.z); p.vel.set(0, 0, 0); p.onGround = true;
        BP.toast && BP.toast('歼-20已返航降落 · 接近我方基地，自动整备中', 'good', 2600);
        return;
      }
      if (v.type === 'heli') {
        if (v.pos.y > 4.6) { BP.toast && BP.toast('降低高度至 4 米以下再按 F 降落离机', 'warn', 1800); return; }
        if (!this.walkable(v.pos.x, v.pos.z)) { BP.toast && BP.toast('飞回陆地或停机坪上方再降落', 'warn', 1800); return; }
        v.pos.y = BP.floorAt(v.pos.x, v.pos.z, 0.5, 0.65); v.pitch = 0; v.roll = 0; v.velX = v.velY = v.velZ = 0;
      }
      const sp = this.findExitSpot(v, p);
      this.forceExit(p, true);
      p.pos.set(sp.x, sp.y, sp.z); p.vel.set(0, 0, 0); p.onGround = true;
      BP.toast && BP.toast(`已离开 ${v.name}`, 'info', 1300);
    },

    absorbDamage(p, amount, sourcePos, opts) {
      const v = p.vehicleRef; if (!v || !v.alive) return null;
      const inc = Math.max(0, amount * ((opts && opts.mult) || 1));
      if (inc <= 0) return 0;
      const vehPart = inc * (1 - v.armor * 0.55);
      v.hp -= vehPart; v.lastHitAt = G.runTime;
      const toPlayer = Math.min(p.hp, inc * 0.10);
      p.hp -= toPlayer; p.stats.damageTaken = (p.stats.damageTaken || 0) + inc * 0.35;
      p.lastDamageAt = G.runTime; p.inCombatAt = G.runTime; p.healing = 0;
      if (sourcePos && p.addDamageDir) p.addDamageDir(sourcePos);
      const s = clamp(0.2 + inc / 75, 0.22, 0.9) * ((G.settings && G.settings.screenShake) ?? 1);
      if (G.settings && G.settings.reducedMotion) p.shake = Math.min(1, p.shake + s * 0.35); else p.shake = Math.min(1, p.shake + s);
      if (vehPart > 3) { try { AudioSys.shieldHit(); AudioSys.hurt(); } catch (e) { } }
      BP.uiDamageFlash && BP.uiDamageFlash(inc * 0.35);
      if (G.stats) G.stats.timesHit = (G.stats.timesHit || 0) + 1;
      FX.sparkBurst({ x: v.pos.x, y: v.pos.y + (v.type === 'tank' ? 1.6 : 0.4), z: v.pos.z }, { x: 0, y: 1, z: 0 }, 4, 0xffc46b, 3.2, 0.03, 7, 0.28);
      v.hudT = 0;
      if (v.hp <= 0) this.destroy(v, p);
      else if (p.hp <= 0) p.die();
      return inc;
    },
    destroy(v, p) {
      if (!v.alive) return;
      v.alive = false; v.occupied = false; v.hp = 0;
      const py = v.pos.y + (v.type === 'tank' ? 1.2 : 0.7);
      FX.explosion({ x: v.pos.x, y: py, z: v.pos.z }, 9.5); FX.explosion({ x: v.pos.x + rand(-1, 1), y: py + 0.6, z: v.pos.z + rand(-1, 1) }, 6.2);
      FX.flash({ x: v.pos.x, y: py + 0.4, z: v.pos.z }, 220, 0.5, 0xff9848);
      FX.sparkBurst({ x: v.pos.x, y: py, z: v.pos.z }, { x: 0, y: 1, z: 0 }, 28, 0xffb05a, 11, 0.08, 5, 0.8);
      try { const sp = AudioSys.spatial(v.pos); AudioSys.explosion(sp.pan, sp.dist); } catch (e) { }
      if (v.root) v.root.visible = false;
      if (p && p.vehicleRef === v) {
        this.forceExit(p, true);
        if (!p.dead) {
          p.shake = Math.min(1, p.shake + 0.7);
          if (v.type === 'jet') { const b = (BP.Bases && (BP.Bases.nearestFriendly(v.pos.x, v.pos.z, 'air') || BP.Bases.nearestFriendly(v.pos.x, v.pos.z))) || { x: -26, z: -33.5 }; const WB = G.world.bounds; const nf = BP.navNearestFree ? BP.navNearestFree(clamp(b.x + 2, WB.minX + 2, WB.maxX - 2), clamp(b.z + 2, WB.minZ + 2, WB.maxZ - 2), 6) : b; p.pos.set(nf.x, (BP.spawnFloorAt ? BP.spawnFloorAt(nf.x, nf.z) : 0.03) + 0.02, nf.z); }
          else if (v.type === 'boat' || (v.type === 'heli' && (Math.abs(v.pos.x) >= 47 || Math.abs(v.pos.z) >= 40))) p.pos.set(59.5, 0.04, 17);
          else if (v.type === 'heli') { const nf = BP.navNearestFree(v.pos.x, v.pos.z, 8); p.pos.set(nf.x, BP.spawnFloorAt ? BP.spawnFloorAt(nf.x, nf.z) : BP.floorAt(nf.x, nf.z, 0.3), nf.z); }
          else { const sp = this.findExitSpot(v, p); p.pos.set(sp.x, sp.y, sp.z); }
          p.vel.set(0, 0, 0); p.onGround = true;
          p.hp = Math.max(9, p.hp - 22);
        }
      }
      if (G.stats) G.stats.vehicleLost = (G.stats.vehicleLost || 0) + 1;
      BP.toast && BP.toast(`${v.name} 被摧毁！已弃车`, 'danger', 2800);
    },

    update(dt) {
      this.ensureDom();
      const p = G.player;
      const list = G.vehicles || [];
      for (const v of list) {
        if (!v.alive) continue;
        if (v.occupied) continue;
        if (v.type === 'heli') {
          for (const r of v.rotors) r.rotation.y += dt * 1.6;
          if (v.tailRotor) v.tailRotor.rotation.x += dt * 2.2;
          v.pos.y = damp(v.pos.y, Math.max(0.12, BP.floorAt(v.pos.x, v.pos.z, 0.5, 0.7)), 2.2, dt);
          if (v.root) { v.root.position.copy(v.pos); v.root.rotation.set(0, v.yaw, 0); }
          if (v.shadowLocal) v.shadowLocal.scale.setScalar(1);
        } else if (v.type === 'boat') {
          v.pos.y = -0.58 + Math.sin(G.time * 1.8 + v.seed) * 0.055;
          if (v.root) { v.root.position.copy(v.pos); v.root.rotation.set(Math.sin(G.time * 1.25 + v.seed + 1) * 0.022, v.yaw, Math.sin(G.time * 1.6 + v.seed) * 0.035); }
          if (v.wake) v.wake.visible = false;
        } else {
          if (v.recoil > 0) { v.recoil = damp(v.recoil, 0, 6, dt); if (v.barrel) v.barrel.position.z = v.barrelBaseZ - v.recoil * 0.6; }
          if (v.type === 'jet' && BP.floorAt) v.pos.y = damp(v.pos.y, BP.floorAt(v.pos.x, v.pos.z, 0.3, 0.6), 3, dt);
          if (v.root) { v.root.position.copy(v.pos); if (v.type === 'jet') { v.root.rotation.set(0, v.yaw, 0); if (v.exhausts) for (const ex of v.exhausts) ex.mesh.visible = false; } else v.root.rotation.y = v.yaw; }
        }
      }
      // Boarding prompt
      if (this.promptEl) {
        let best = null, bd = 1e9;
        if (p && !p.dead && !p.vehicleRef && G.mode === 'playing' && G.runTime - this.lastBoardT > 0.25) {
          for (const v of list) {
            if (!v.alive || v.occupied) continue;
            const dy = (v.type === 'heli' || v.type === 'jet') ? Math.abs(v.pos.y - p.pos.y) : Math.abs(Math.max(-0.5, v.pos.y) - p.pos.y);
            if (dy > 3.0) continue;
            if (v.type === 'jet' && v.pos.y > (BP.floorAt ? BP.floorAt(v.pos.x, v.pos.z, 0.3, 0.6) : 0) + 2.2) continue;
            const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z);
            const R = v.type === 'jet' ? 11.5 : v.type === 'tank' ? 6.2 : v.type === 'heli' ? 7.0 : 12.6;
            if (v.type === 'boat' && p.pos.x < 48.2) continue;
            if (d < R && d < bd) { bd = d; best = v; }
          }
        }
        if (best) {
          const k = best.type === 'tank' ? 'W/S 行驶 · A/D 转向 · 鼠标操炮 · 左键 125mm 主炮' : best.type === 'heli' ? 'W/S/A/D 机动 · 空格升 / Ctrl 降 · 左键机炮 · 右键火箭 · C 热诱弹' : best.type === 'jet' ? 'W 加油门 · S 减速 · Shift 加力 · 左键 30mm 机炮 · 右键 PL-15 · Q PL-10 · C 干扰弹 · F 返航降落' : '鼠标航向 · W 加速 · 左键甲板炮 · 右键 76mm 舰炮';
          this.promptEl.innerHTML = `<b style="color:#63e5ea">F</b> 登乘 ${best.name} <span style="opacity:.72;font-weight:500">· ${k}</span>`;
          this.promptEl.style.display = 'block';
        } else if (this.promptEl.style.display !== 'none') this.promptEl.style.display = 'none';
      }
      if (p && !p.dead && !p.vehicleRef && G.mode === 'playing' && Input.justKeys && Input.justKeys.has('KeyF') && G.runTime - this.lastBoardT > 0.3) {
        if (this.tryBoard(p)) Input.justKeys.delete('KeyF');
      }
    },

    updateOccupied(p, dt) {
      const v = p.vehicleRef; if (!v) return;
      if (!v.alive || p.dead) { this.forceExit(p, true); return; }
      if (v.justBoarded > 0) v.justBoarded -= dt;
      if (Input.justKeys && Input.justKeys.has('KeyF') && v.justBoarded <= 0) {
        Input.justKeys.delete('KeyF'); this.lastBoardT = G.runTime + 0.05;
        this.exit(p); if (!p.vehicleRef) return;
      }
      // shared timers & status
      v.fireCd = Math.max(0, v.fireCd - dt); v.secondaryCd = Math.max(0, v.secondaryCd - dt);
      if (v.flareCd > 0) v.flareCd = Math.max(0, v.flareCd - dt); if (v.flareT > 0) v.flareT = Math.max(0, v.flareT - dt); v.lockWarn = false;
      if (v.reloadT > 0) { v.reloadT -= dt; if (v.reloadT <= 0) { v.ammo = v.type === 'heli' ? 350 : v.type === 'jet' ? 480 : 520; BP.toast && BP.toast(v.type === 'heli' || v.type === 'jet' ? '30mm 机炮装填完毕' : '甲板炮装填完毕', 'info', 1100); } }
      if (v.wvrCd > 0) v.wvrCd = Math.max(0, v.wvrCd - dt);
      p.shake = Math.max(0, p.shake - dt * 1.8); p.suppressed = Math.max(0, p.suppressed - dt * 1.6);
      for (const d of p.damageDirs) d.t -= dt; p.damageDirs = p.damageDirs.filter(d => d.t > 0);
      p.pos.copy(v.pos); p.vel.set(0, 0, 0);
      if (v.type === 'tank') this.updateTank(p, v, dt);
      else if (v.type === 'heli') this.updateHeli(p, v, dt);
      else if (v.type === 'jet') this.updateJet(p, v, dt);
      else this.updateBoat(p, v, dt);
      if (v.occupied && p.vehicleRef === v) {
        p.pos.copy(v.pos);
        if (v.type !== 'heli' && v.type !== 'jet') p.onGround = true;
        v.hudT -= dt; if (v.hudT <= 0) { v.hudT = 0.09; this.updateHud(v, p); }
      }
    },

    updateTank(p, v, dt) {
      p.pitch = clamp(p.pitch, -0.36, 0.42);
      const th = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0);
      const st = (Input.down('KeyA') ? 1 : 0) - (Input.down('KeyD') ? 1 : 0);
      v.speedCur = damp(v.speedCur, th > 0 ? 10.5 : th < 0 ? -5.5 : 0, th !== 0 ? 1.7 : 2.5, dt);
      if (Math.abs(v.speedCur) > 0.05) v.yaw += st * 1.02 * dt * (v.speedCur < -0.4 ? -1 : 1);
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const nx = v.pos.x + fx * v.speedCur * dt, nz = v.pos.z + fz * v.speedCur * dt;
      const blocked = BP.collidesAt(nx, nz, v.pos.y + 0.1, 2.0, 2.52, 0.6) || !this.walkable(nx, nz);
      if (!blocked) { v.pos.x = nx; v.pos.z = nz; }
      else { v.speedCur = 0; p.shake = Math.min(1, p.shake + 0.25); }
      v.pos.y = damp(v.pos.y, BP.floorAt(v.pos.x, v.pos.z, 0.45, 0.55), 8, dt);
      const root = v.root; root.position.copy(v.pos); root.rotation.y = v.yaw;
      // wheels
      for (const w of v.wheels) w.rotation.x += dt * (v.speedCur * 1.3 + 0.02);
      // turret independent from hull, follows camera aim
      if (v.turret) {
        v.turret.rotation.order = 'YXZ';
        const relY = normAngle((p.yaw + Math.PI) - v.yaw);
        v.turret.rotation.y = angleLerp(v.turret.rotation.y, relY, 1 - Math.exp(-16 * dt));
        v.turret.rotation.x = -p.pitch;
      }
      if (v.recoil > 0) { v.recoil = damp(v.recoil, 0, 6.5, dt); if (v.barrel) v.barrel.position.z = v.barrelBaseZ - v.recoil * 0.62; }
      // main gun
      if (Input.firePressed && v.fireCd <= 0 && v.justBoarded <= 0) {
        const dir = camDir(p.yaw, p.pitch);
        const origin = { x: v.pos.x + dir.x * 5.2 + Math.sin(v.yaw + (v.turret ? v.turret.rotation.y : 0)) * 1.9, y: v.pos.y + 2.28 + dir.y * 1.6, z: v.pos.z + dir.z * 5.2 + Math.cos(v.yaw + (v.turret ? v.turret.rotation.y : 0)) * 1.9 };
        const speed = 95;
        BP.Director.fireRocket(origin, { x: dir.x * speed, y: dir.y * speed + 0.9, z: dir.z * speed }, { kind: 'tank', owner: 'player', dmg: 240, radius: 5.6, pen: 0.92, gravity: 4.5, speed, life: 3.2, vehicleMul: 1.75, weapon: { name: '125mm 滑膛炮', pen: 0.92 } });
        v.fireCd = 1.9; v.recoil = 1; v.hudT = 0;
        FX.flash(origin, 95, 0.1, 0xffb35a); FX.sparkBurst(origin, { x: dir.x, y: dir.y + 0.1, z: dir.z }, 10, 0xffd18a, 9, 0.06, 6, 0.4);
        try { AudioSys.enemyShot('tank', 0, 5); } catch (e) { }
        p.shake = Math.min(1, p.shake + 0.42);
        if (G.stats) G.stats.playerTankShots = (G.stats.playerTankShots || 0) + 1;
      }
      // chase camera
      const cf = camFwd(p.yaw), dir = camDir(p.yaw, p.pitch);
      const cam = G.camera; if (cam) {
        cam.position.set(v.pos.x - cf.x * 9.8, v.pos.y + 5.7 - p.pitch * 2.2, v.pos.z - cf.z * 9.8);
        cam.up.set(0, 1, 0); cam.lookAt(cam.position.x + dir.x * 45, cam.position.y + dir.y * 45, cam.position.z + dir.z * 45);
        const wantFov = Input.adsDown ? 52 : 70; cam.fov = damp(cam.fov, wantFov, 8, dt); cam.updateProjectionMatrix();
      }
    },

    updateHeli(p, v, dt) {
      p.pitch = clamp(p.pitch, -0.72, 0.72);
      const cf = camFwd(p.yaw), cr = camRight(p.yaw);
      const ix = (Input.down('KeyD') ? 1 : 0) - (Input.down('KeyA') ? 1 : 0);
      const iz = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0);
      const iy = (Input.down('Space') ? 1 : 0) - ((Input.down('ControlLeft') || Input.down('ControlRight')) ? 1 : 0);
      const boost = (Input.down('ShiftLeft') || Input.down('ShiftRight')) ? 1.35 : 1;
      const tvx = cf.x * (iz > 0 ? 24 * boost : iz < 0 ? -9 : 0) + cr.x * ix * 10.5;
      const tvz = cf.z * (iz > 0 ? 24 * boost : iz < 0 ? -9 : 0) + cr.z * ix * 10.5;
      const tvy = iy > 0 ? 9.2 : iy < 0 ? -8.4 : 0;
      v.velX = damp(v.velX, tvx, 2.2, dt); v.velZ = damp(v.velZ, tvz, 2.2, dt); v.velY = damp(v.velY, tvy, 2.4, dt);
      let nx = v.pos.x + v.velX * dt, nz = v.pos.z + v.velZ * dt, ny = clamp(v.pos.y + v.velY * dt, 0.62, 58);
      const hitAt = (x, z, y) => y < 21 && BP.collidesAt(x, z, y, 1.8, 2.25, 0.55);
      if (!hitAt(nx, nz, ny)) { v.pos.x = nx; v.pos.z = nz; }
      else if (!hitAt(nx, v.pos.z, ny)) { v.pos.x = nx; v.velZ *= -0.15; if (G.runTime - (v._hitToast || -99) > 3) { v._hitToast = G.runTime; BP.toast && BP.toast('旋翼擦碰障碍！拉起或绕开', 'warn', 1400); } }
      else if (!hitAt(v.pos.x, nz, ny)) { v.pos.z = nz; v.velX *= -0.15; }
      else { v.velX *= -0.1; v.velZ *= -0.1; if (G.runTime - (v._hitToast || -99) > 3) { v._hitToast = G.runTime; BP.toast && BP.toast('高度过低，撞上障碍！', 'warn', 1400); } }
      { const WB = G.world.bounds; v.pos.x = clamp(v.pos.x, WB.minX + 2, WB.maxX - 2); v.pos.z = clamp(v.pos.z, WB.minZ + 2, WB.maxZ - 2); }
      v.pos.y = ny;
      // model follows camera heading with bank
      const H = p.yaw + Math.PI;
      v.yaw = angleLerp(v.yaw, H, 1 - Math.exp(-5 * dt));
      v.roll = damp(v.roll, -ix * 0.3 - clamp(v.velX * cr.x + v.velZ * cr.z, -10, 10) * 0.012, 4, dt);
      const root = v.root; root.position.copy(v.pos); root.rotation.order = 'YXZ';
      root.rotation.y = v.yaw; root.rotation.x = -p.pitch * 0.5 + damp(root.rotation.x, 0, 4, dt) * 0.0; root.rotation.z = v.roll;
      // keep root.rotation.x tied to camera pitch + tiny hover bob
      root.rotation.x = -p.pitch * 0.5 + Math.sin(G.time * 1.7 + v.seed) * 0.018;
      for (const r of v.rotors) r.rotation.y += dt * (v.reloadT > 0 ? 24 : 48);
      if (v.tailRotor) v.tailRotor.rotation.x += dt * 70;
      if (v.shadowLocal) v.shadowLocal.position.y = -(v.pos.y - 0.05) - 0.05; // shadow hugs ground
      // v7: missile warning + countermeasure flares (KeyC breaks incoming homing locks)
      let lockWarn = false;
      for (const r of (G.rockets || [])) { if (r.alive !== false && r.owner === 'enemy' && r.homing) { const dx0 = r.pos.x - v.pos.x, dy0 = r.pos.y - v.pos.y, dz0 = r.pos.z - v.pos.z; if (dx0 * dx0 + dy0 * dy0 + dz0 * dz0 < 58 * 58) { lockWarn = true; break; } } }
      if (lockWarn !== !!v._prevLockWarn) { v._prevLockWarn = lockWarn; v.hudT = 0; }
      v.lockWarn = lockWarn;
      if (lockWarn && G.runTime - (v._lockToastT || -99) > 3.0) { v._lockToastT = G.runTime; BP.toast && BP.toast('导弹告警！按 C 释放热诱弹', 'danger', 1700); try { AudioSys.stun && AudioSys.stun(); } catch (e) { } }
      if (Input.justKeys && Input.justKeys.has('KeyC') && v.justBoarded <= 0) {
        if (v.flares > 0 && v.flareCd <= 0) {
          v.flares--; v.flareCd = 4.2; v.flareT = 2.6; v.hudT = 0;
          if (G.stats) G.stats.heliFlares = (G.stats.heliFlares || 0) + 1;
          let broken = 0;
          for (const r of (G.rockets || [])) {
            if (r.owner === 'enemy' && r.homing) { const dd = Math.hypot(r.pos.x - v.pos.x, r.pos.y - v.pos.y, r.pos.z - v.pos.z); if (dd < 75) { r.homing = false; r.lostLock = true; broken++; } }
          }
          try {
            FX.flash({ x: v.pos.x, y: v.pos.y - 0.2, z: v.pos.z }, 85, 0.2, 0xffc06a);
            FX.sparkBurst({ x: v.pos.x, y: v.pos.y - 0.3, z: v.pos.z }, { x: 0, y: 1, z: 0 }, 22, 0xffd27a, 11, 0.085, 2.6, 0.9, 0.8);
          } catch (e) { }
          try { AudioSys.enemyShot && AudioSys.enemyShot('ucav', 0, 2); } catch (e) { }
          BP.toast && BP.toast(`热诱弹发射 · 剩余 ×${v.flares}${broken ? ' · 已诱骗 ' + broken + ' 枚导弹' : ''}`, 'good', 2300);
        } else if (v.flareCd > 0) BP.toast && BP.toast(`热诱弹装填中 ${v.flareCd.toFixed(1)}s`, 'warn', 1200);
        else BP.toast && BP.toast('热诱弹已耗尽', 'warn', 1400);
      }
      // 30mm autocannon
      if (Input.mouseDown && v.justBoarded <= 0 && v.reloadT <= 0) {
        if (v.ammo <= 0) { v.reloadT = 3.0; v.hudT = 0; BP.toast && BP.toast('30mm 机炮装填中…', 'info', 1200); try { AudioSys.reload && AudioSys.reload(); } catch (e) { } }
        else if (v.fireCd <= 0) {
          v.fireCd = 0.075; v.ammo--; v.shots++;
          const dir = camDir(p.yaw + rand(-0.0035, 0.0035), p.pitch + rand(-0.0035, 0.0035)); const side = v.shots % 2 ? 0.55 : -0.55;
          const origin = { x: v.pos.x + dir.x * 3.0 + cr.x * side, y: v.pos.y + 0.08 + dir.y * 1.4, z: v.pos.z + dir.z * 3.0 + cr.z * side };
          const speed = 175;
          BP.Director.fireRocket(origin, { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed }, { kind: 'heliMG', light: true, owner: 'player', dmg: 24, radius: 1.15, pen: 0.56, gravity: 0.8, speed, life: 1.35, weapon: { name: '30mm 机炮', pen: 0.56 } });
          FX.flash(origin, 20, 0.045, 0xffc46b);
          if (v.shots % 3 === 1) { try { AudioSys.shot('ar', 0, true); } catch (e) { } }
          p.shake = Math.min(1, p.shake + 0.022); v.hudT = 0;
          if (G.stats) G.stats.playerHeliShots = (G.stats.playerHeliShots || 0) + 1;
        }
      }
      // AKD-9 rocket pair
      if (Input.adsPressed && v.secondaryCd <= 0 && v.justBoarded <= 0) {
        v.secondaryCd = 1.15; v.hudT = 0;
        const dir = camDir(p.yaw, p.pitch);
        for (const side of [-1, 1]) {
          const origin = { x: v.pos.x + cr.x * side * 1.85 + dir.x * 1.6, y: v.pos.y - 0.18 + dir.y * 1.2, z: v.pos.z + cr.z * side * 1.85 + dir.z * 1.6 };
          const speed = 78;
          BP.Director.fireRocket(origin, { x: dir.x * speed + cr.x * side * 3.2, y: dir.y * speed, z: dir.z * speed + cr.z * side * 3.2 }, { kind: 'heliRocket', owner: 'player', dmg: 95, radius: 3.2, pen: 0.85, gravity: 1.1, speed, life: 3.6, vehicleMul: 1.55, weapon: { name: 'AKD-9 空地火箭', pen: 0.85 } });
          FX.flash(origin, 52, 0.07, 0xffa25c);
        }
        try { AudioSys.enemyShot('ucav', 0, 4); } catch (e) { }
        p.shake = Math.min(1, p.shake + 0.22);
        if (G.stats) G.stats.playerHeliShots = (G.stats.playerHeliShots || 0) + 1;
      }
      // chase camera
      const dir = camDir(p.yaw, p.pitch);
      const cam = G.camera; if (cam) {
        cam.position.set(v.pos.x - cf.x * 12.6, v.pos.y + 2.95 - p.pitch * 0.9, v.pos.z - cf.z * 12.6);
        cam.up.set(0, 1, 0); cam.lookAt(cam.position.x + dir.x * 45, cam.position.y + dir.y * 45, cam.position.z + dir.z * 45);
        cam.fov = damp(cam.fov, 76, 6, dt); cam.updateProjectionMatrix();
      }
    },

    updateJet(p, v, dt) {
      // v0.9 歼-20「威龙」: mouse fly-by-wire, throttle W/S, afterburner Shift, 30mm cannon, PL-15/PL-10, flares.
      p.pitch = clamp(p.pitch, -0.95, 0.95);
      const cf = camFwd(p.yaw), cr = camRight(p.yaw);
      const dir = camDir(p.yaw, p.pitch);
      const thr = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0);
      const boost = !!(Input.down('ShiftLeft') || Input.down('ShiftRight'));
      const targetSpd = thr > 0 ? (boost ? 64 : 50) : thr < 0 ? 28 : 40;
      v.speedCur = damp(v.speedCur, targetSpd, 1.15, dt);
      const tvx = dir.x * v.speedCur, tvy = dir.y * v.speedCur, tvz = dir.z * v.speedCur;
      const steerK = 1 - Math.exp(-2.7 * dt);
      v.velX += (tvx - v.velX) * steerK; v.velY += (tvy - v.velY) * steerK; v.velZ += (tvz - v.velZ) * steerK;
      let nx = v.pos.x + v.velX * dt, ny = v.pos.y + v.velY * dt, nz = v.pos.z + v.velZ * dt;
      // terrain floor: harbor platform / pier / jungle island + mandatory pull-up margin
      const land = BP.onLand ? BP.onLand(nx, nz) : false;
      const groundY = land ? (BP.spawnFloorAt ? BP.spawnFloorAt(nx, nz) : 0.2) : -0.58;
      const minAlt = Math.max(6.0, groundY + 4.4);
      if (ny < minAlt) {
        ny = minAlt; if (v.velY < 0) v.velY = 0; p.pitch = Math.max(p.pitch, 0.04);
        if (G.runTime - (v._pullToast || -99) > 4.5) { v._pullToast = G.runTime; BP.toast && BP.toast('高度过低 · 电传自动拉起！', 'warn', 1400); }
      }
      if (ny > 165) { ny = 165; if (v.velY > 0) v.velY = 0; }
      // low-altitude obstacle collision (only when below rooftop/obstacle height and inside the harbor area)
      { const WBJ = G.world.bounds; if (ny < 21 && nx > WBJ.minX - 40 && nx < WBJ.maxX + 40 && nz > WBJ.minZ - 40 && nz < WBJ.maxZ + 40 && BP.collidesAt && BP.collidesAt(nx, nz, ny, 1.9, 3.0, 0.45)) {
        if (!BP.collidesAt(nx, v.pos.z, ny, 1.9, 3.0, 0.45)) { nz = v.pos.z; v.velZ *= -0.22; }
        else if (!BP.collidesAt(v.pos.x, nz, ny, 1.9, 3.0, 0.45)) { nx = v.pos.x; v.velX *= -0.22; }
        else { ny = Math.max(ny, 22.0); v.velY = Math.max(v.velY, 3); }
        if (G.runTime - (v._hitToast || -99) > 3) { v._hitToast = G.runTime; BP.toast && BP.toast(v.type === 'heli' ? '航空器接近障碍 · 拉高规避！' : '歼-20接近障碍 · 拉高规避！', 'warn', 1300); }
      } }
      v.pos.set(clamp(nx, -430, 430), ny, clamp(nz, -430, 430)); // v0.15: expanded 860×860 m air combat box over open sea
      // attitude follows camera heading/pitch with bank from turn rate
      const dyaw = normAngle(p.yaw - (v._prevCamYaw != null ? v._prevCamYaw : p.yaw)); v._prevCamYaw = p.yaw;
      v.yaw = angleLerp(v.yaw, p.yaw + Math.PI, 1 - Math.exp(-8 * dt));
      v.roll = damp(v.roll, clamp(dyaw / Math.max(dt, 0.008) * 0.42, -1.0, 1.0), 5.5, dt);
      const root = v.root; root.position.copy(v.pos); root.rotation.order = 'YXZ';
      root.rotation.y = v.yaw; root.rotation.x = -p.pitch; root.rotation.z = v.roll;
      // afterburner flicker
      if (v.exhausts) for (const ex of v.exhausts) {
        ex.mesh.visible = true; const th = boost && thr >= 0 ? 1.25 : 0.46 + Math.max(0, thr) * 0.34;
        ex.mesh.scale.set(0.32, 0.32, 0.55 + th * 1.25 + rand(-0.12, 0.12));
        ex.mat.opacity = clamp(0.35 + th * 0.5, 0.2, 0.95);
        ex.mat.color.setHex(boost && thr >= 0 ? 0x9fdcff : 0xffb15c);
      }
      // --- missile warning + flares (KeyC) ---
      let lockWarn = false;
      for (const r of (G.rockets || [])) {
        if (r.alive === false || r.owner !== 'enemy' || !r.homing) continue;
        const dx0 = r.pos.x - v.pos.x, dy0 = r.pos.y - v.pos.y, dz0 = r.pos.z - v.pos.z;
        if (dx0 * dx0 + dy0 * dy0 + dz0 * dz0 < 95 * 95) { lockWarn = true; break; }
      }
      if (lockWarn && !v._prevLockWarn) { BP.toast && BP.toast('导弹告警！按 C 放干扰弹或大过载机动规避', 'danger', 2200); v.hudT = 0; }
      v._prevLockWarn = lockWarn; v.lockWarn = lockWarn;
      if (Input.justKeys && Input.justKeys.has('KeyC') && v.justBoarded <= 0) {
        if (v.flares > 0 && v.flareCd <= 0) {
          v.flares--; v.flareCd = 3.8; v.flareT = 2.5; v.hudT = 0;
          if (G.stats) G.stats.heliFlares = (G.stats.heliFlares || 0) + 1;
          let broken = 0;
          for (const r of (G.rockets || [])) {
            if (r.owner === 'enemy' && r.homing) {
              const dd = Math.hypot(r.pos.x - v.pos.x, r.pos.y - v.pos.y, r.pos.z - v.pos.z);
              if (dd < 105) { r.homing = false; r.lostLock = true; broken++; }
            }
          }
          try {
            FX.flash({ x: v.pos.x, y: v.pos.y - 0.3, z: v.pos.z }, 95, 0.2, 0xffc06a);
            FX.sparkBurst({ x: v.pos.x, y: v.pos.y - 0.4, z: v.pos.z }, { x: 0, y: 1, z: 0 }, 26, 0xffd27a, 13, 0.085, 2.6, 0.95, 0.8);
            AudioSys.enemyShot && AudioSys.enemyShot('ucav', 0, 2);
          } catch (e) { }
          BP.toast && BP.toast(`歼-20 干扰弹发射 · 剩余 ×${v.flares}${broken ? ' · 已诱骗 ' + broken + ' 枚导弹' : ''}`, 'good', 2300);
        } else if (v.flareCd > 0) BP.toast && BP.toast(`干扰弹装填中 ${v.flareCd.toFixed(1)}s`, 'warn', 1200);
        else BP.toast && BP.toast('干扰弹已耗尽 · 返回基地补给', 'warn', 1500);
      }
      // --- air target acquisition (single helper reused by PL-15 / PL-10 / HUD) ---
      const pickAir = (maxDist, minDot) => {
        let best = null, bs = 1e9;
        for (const e of G.enemies) {
          if (!e.alive || !(e.isJet || e.isHeli || e.isUCAV || e.isKamikaze)) continue;
          const dx = e.pos.x - v.pos.x, dy = e.pos.y - v.pos.y, dz = e.pos.z - v.pos.z; const dl = Math.hypot(dx, dy, dz);
          if (dl > maxDist || dl < 8) continue;
          const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / dl;
          if (dot < minDot) continue;
          let sc = dl * (1.35 - dot); if (e.isKamikaze) sc *= 1.25; if (e.isUCAV) sc *= 1.15;
          if (sc < bs) { bs = sc; best = e; }
        }
        return best;
      };
      const lockTgt = pickAir(360, 0.25);
      v.lockTargetName = lockTgt ? lockTgt.displayName : '';
      // --- 30mm cannon (LMB) ---
      if (Input.mouseDown && v.justBoarded <= 0 && v.reloadT <= 0) {
        if (v.ammo <= 0) { v.reloadT = 2.8; v.hudT = 0; BP.toast && BP.toast('30mm 机炮装填中…', 'info', 1200); try { AudioSys.reload && AudioSys.reload(); } catch (e) { } }
        else if (v.fireCd <= 0) {
          v.fireCd = 0.06; v.ammo--; v.shots++;
          const dir2 = camDir(p.yaw + rand(-0.0038, 0.0038), p.pitch + rand(-0.0038, 0.0038)); const side = v.shots % 2 ? 1 : -1;
          const origin = { x: v.pos.x + dir2.x * 5.2 + cr.x * side * 0.72, y: v.pos.y + dir2.y * 5.2 + 0.02, z: v.pos.z + dir2.z * 5.2 + cr.z * side * 0.72 };
          const speed = 230;
          BP.Director.fireRocket(origin, { x: dir2.x * speed, y: dir2.y * speed, z: dir2.z * speed }, { kind: 'jetMG', light: true, owner: 'player', dmg: 26, radius: 1.45, pen: 0.62, gravity: 0, speed, life: 1.25, extraDmg: 6, weapon: { name: '歼-20 30mm 机炮', pen: 0.62 } });
          FX.flash(origin, 18, 0.04, 0xffd08a);
          if (v.shots % 3 === 1) { try { AudioSys.shot('ar', 0, true); } catch (e) { } }
          p.shake = Math.min(1, p.shake + 0.012); v.hudT = 0;
          if (G.stats) G.stats.playerJetShots = (G.stats.playerJetShots || 0) + 1;
        }
      }
      // --- PL-15 medium-range missile (RMB) ---
      if (Input.adsPressed && v.secondaryCd <= 0 && v.justBoarded <= 0) {
        const tgt = pickAir(360, 0.12);
        if (!tgt) {
          if (G.runTime - (v._lockMsgT || -99) > 1.4) { v._lockMsgT = G.runTime; BP.toast && BP.toast('PL-15 未锁定目标 · 将准星指向 360m 内的敌机', 'info', 1500); }
        } else if (v.secAmmo <= 0) {
          if (G.runTime - (v._lockMsgT || -99) > 1.4) { v._lockMsgT = G.runTime; BP.toast && BP.toast('PL-15 已打光 · 返回基地补给，或按 Q 使用 PL-10', 'warn', 1800); }
        } else {
          v.secAmmo--; v.secondaryCd = 1.7; v.hudT = 0;
          const side = v.secAmmo % 2 ? 1 : -1;
          const origin = { x: v.pos.x + dir.x * 2.4 + cr.x * side * 2.15, y: v.pos.y - 0.16 + dir.y * 1.2, z: v.pos.z + dir.z * 2.4 + cr.z * side * 2.15 };
          const speed = 140; // PL-15: faster so 350 m shots connect before the target crosses the whole map
          // extend PL-15 life for 360 m engagements
          BP.Director.fireRocket(origin, { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed }, { kind: 'pl15', owner: 'player', dmg: 280, radius: 5.6, pen: 0.72, gravity: 0, speed, homing: true, target: tgt, turnRate: 2.35, life: 11, vehicleMul: 1, weapon: { name: 'PL-15 中距空空导弹', pen: 0.72, antiAir: true } });
          FX.flash(origin, 70, 0.09, 0xffb15c); FX.sparkBurst(origin, { x: -dir.x, y: -dir.y, z: -dir.z }, 6, 0xffd08a, 6, 0.05, 5, 0.35);
          try { AudioSys.enemyShot('ucav', 0, 4); } catch (e) { }
          p.shake = Math.min(1, p.shake + 0.22);
          BP.toast && BP.toast(`PL-15 发射 → ${tgt.displayName} · 中距主动锁定`, 'good', 2200);
          if (G.stats) G.stats.playerJetMissiles = (G.stats.playerJetMissiles || 0) + 1;
        }
      }
      // --- PL-10 short-range missile (Q) ---
      if (Input.justKeys && Input.justKeys.has('KeyQ') && (v.wvrCd || 0) <= 0 && v.justBoarded <= 0) {
        Input.justKeys.delete('KeyQ');
        const tgt = pickAir(130, 0.02);
        if (!tgt) {
          if (G.runTime - (v._wvrMsgT || -99) > 1.3) { v._wvrMsgT = G.runTime; BP.toast && BP.toast('PL-10 未锁定 · 把敌机拉进 130m 准星锥内', 'info', 1500); }
        } else if (v.wvrAmmo <= 0) {
          BP.toast && BP.toast('PL-10 已打光 · 返回基地补给', 'warn', 1800);
        } else {
          v.wvrAmmo--; v.wvrCd = 1.05; v.hudT = 0;
          const origin = { x: v.pos.x + dir.x * 2.0 + cr.x * 1.25, y: v.pos.y - 0.22 + dir.y * 1.0, z: v.pos.z + dir.z * 2.0 + cr.z * 1.25 };
          const speed = 102;
          BP.Director.fireRocket(origin, { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed }, { kind: 'pl10', owner: 'player', dmg: 195, radius: 4.8, pen: 0.68, gravity: 0, speed, homing: true, target: tgt, turnRate: 4.4, life: 8.5, vehicleMul: 1, weapon: { name: 'PL-10 近距空空导弹', pen: 0.68 } });
          FX.flash(origin, 58, 0.08, 0xffb15c);
          try { AudioSys.enemyShot('ucav', 0, 4); } catch (e) { }
          p.shake = Math.min(1, p.shake + 0.16);
          BP.toast && BP.toast(`PL-10 发射 → ${tgt.displayName} · 红外近距锁定`, 'good', 2000);
          if (G.stats) G.stats.playerJetMissiles = (G.stats.playerJetMissiles || 0) + 1;
        }
      }
      // --- chase camera ---
      const cam = G.camera;
      if (cam) {
        cam.position.set(v.pos.x - cf.x * 11.8, v.pos.y + 4.0 - p.pitch * 2.4, v.pos.z - cf.z * 11.8);
        cam.up.set(0, 1, 0);
        cam.lookAt(cam.position.x + dir.x * 46, cam.position.y + dir.y * 46 - 0.5, cam.position.z + dir.z * 46);
        cam.fov = damp(cam.fov, boost && thr >= 0 ? 86 : 77, 6, dt); cam.updateProjectionMatrix();
      }
    },

    updateBoat(p, v, dt) {
      p.pitch = clamp(p.pitch, -0.4, 0.4);
      const cf = camFwd(p.yaw), cr = camRight(p.yaw);
      const ix = (Input.down('KeyD') ? 1 : 0) - (Input.down('KeyA') ? 1 : 0);
      const iz = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0);
      const tvx = cf.x * (iz > 0 ? 16 : iz < 0 ? -6 : 0) + cr.x * ix * 7.5;
      const tvz = cf.z * (iz > 0 ? 16 : iz < 0 ? -6 : 0) + cr.z * ix * 7.5;
      v.velX = damp(v.velX, tvx, 2.0, dt); v.velZ = damp(v.velZ, tvz, 2.0, dt);
      const OUTER_SEA_ISLES = (BP.OUTER_ISLANDS || []).map(o => [o.x, o.z, Math.max(o.rx, o.rz)]);
      const seaOK = (x, z) => {
        if (x < 54.6 && Math.abs(z) < 47.5) return false; // inner harbour platform + quay buffer
        if (x > 430 || x < -390 || z < -390 || z > 420) return false; // v0.17: wide open-sea theater around the 600×540 m map
        if (BP.onLand && BP.onLand(x, z)) return false; // jungle island + outer island shorelines block boats
        if (Math.hypot(x - 470, z + 200) < 24 || Math.hypot(x + 400, z - 340) < 24) return false; // horizon platforms
        for (const o of (G.world.seaObstacles || [])) if (Math.hypot(x - o.x, z - o.z) < o.r + 2.7) return false;
        return true;
      };
      const nx = v.pos.x + v.velX * dt, nz = v.pos.z + v.velZ * dt;
      if (seaOK(nx, nz)) { v.pos.x = nx; v.pos.z = nz; }
      else if (seaOK(nx, v.pos.z)) { v.pos.x = nx; v.velZ *= -0.2; }
      else if (seaOK(v.pos.x, nz)) { v.pos.z = nz; v.velX *= -0.2; }
      else { v.velX *= -0.25; v.velZ *= -0.25; }
      v.pos.x = clamp(v.pos.x, -390, 430); v.pos.z = clamp(v.pos.z, -390, 420);
      if (G.runTime - (v._seaToast || -99) > 3.5 && (Math.abs(nx - v.pos.x) > 0.05 || Math.abs(nz - v.pos.z) > 0.05)) { v._seaToast = G.runTime; BP.toast && BP.toast('前方浅滩/障碍，注意规避', 'info', 1200); }
      const spd = Math.hypot(v.velX, v.velZ);
      const H = p.yaw + Math.PI;
      if (spd > 2.2) v.yaw = angleLerp(v.yaw, Math.atan2(v.velX, v.velZ), 1 - Math.exp(-3.2 * dt));
      else v.yaw = angleLerp(v.yaw, H, 1 - Math.exp(-2.0 * dt));
      v.pos.y = -0.58 + Math.sin(G.time * 2.1 + v.seed) * 0.062;
      const root = v.root; root.position.copy(v.pos); root.rotation.order = 'YXZ';
      root.rotation.y = v.yaw;
      root.rotation.x = -clamp(spd / 110, 0, 0.09) + Math.sin(G.time * 1.5 + v.seed + 1) * 0.024;
      root.rotation.z = Math.sin(G.time * 1.7 + v.seed) * 0.032 - ix * 0.07;
      if (v.wake) { v.wake.visible = spd > 1.6; if (v.wake.visible) { v.wake.material.opacity = clamp(spd / 28, 0.12, 0.5); const sc = 1 + spd * 0.16; v.wake.scale.set(4.2, 8.5 * sc, 1); } }
      if (v.turret) {
        v.turret.rotation.order = 'YXZ';
        const relY = normAngle((p.yaw + Math.PI) - v.yaw);
        v.turret.rotation.y = angleLerp(v.turret.rotation.y, relY, 1 - Math.exp(-14 * dt));
        v.turret.rotation.x = -p.pitch * 0.7;
      }
      // 30mm deck gun
      if (Input.mouseDown && v.justBoarded <= 0 && v.reloadT <= 0) {
        if (v.ammo <= 0) { v.reloadT = 2.6; BP.toast && BP.toast('甲板炮装填中…', 'info', 1100); try { AudioSys.reload && AudioSys.reload(); } catch (e) { } }
        else if (v.fireCd <= 0) {
          v.fireCd = 0.14; v.ammo--; v.shots++;
          const dir = camDir(p.yaw + rand(-0.004, 0.004), p.pitch + rand(-0.003, 0.003));
          const origin = { x: v.pos.x + dir.x * 4.4, y: v.pos.y + 1.55 + dir.y * 1.3, z: v.pos.z + dir.z * 4.4 };
          const speed = 120;
          BP.Director.fireRocket(origin, { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed }, { kind: 'boatMG', light: true, owner: 'player', dmg: 26, radius: 1.25, pen: 0.58, gravity: 2.2, speed, life: 1.7, weapon: { name: '30mm 甲板炮', pen: 0.58 } });
          FX.flash(origin, 24, 0.05, 0xffc46b);
          if (v.shots % 2 === 1) { try { AudioSys.enemyShot('heliMG', 0, 3); } catch (e) { } }
          p.shake = Math.min(1, p.shake + 0.03); v.hudT = 0;
          if (G.stats) G.stats.playerBoatShots = (G.stats.playerBoatShots || 0) + 1;
        }
      }
      // 76mm main gun
      if (Input.adsPressed && v.secondaryCd <= 0 && v.justBoarded <= 0) {
        v.secondaryCd = 2.2; v.hudT = 0;
        const dir = camDir(p.yaw, p.pitch);
        const origin = { x: v.pos.x + dir.x * 4.6, y: v.pos.y + 1.75 + dir.y * 1.3, z: v.pos.z + dir.z * 4.6 };
        const speed = 88;
        BP.Director.fireRocket(origin, { x: dir.x * speed, y: dir.y * speed + 0.6, z: dir.z * speed }, { kind: 'boatHeavy', owner: 'player', dmg: 120, radius: 4.2, pen: 0.85, gravity: 3.4, speed, life: 4.2, vehicleMul: 1.55, weapon: { name: '76mm 舰炮', pen: 0.85 } });
        FX.flash(origin, 80, 0.09, 0xffb35a); FX.sparkBurst(origin, { x: dir.x, y: dir.y + 0.1, z: dir.z }, 9, 0xffd18a, 8, 0.055, 6, 0.36);
        try { AudioSys.enemyShot('boatHeavy', 0, 4); } catch (e) { }
        p.shake = Math.min(1, p.shake + 0.34);
        if (G.stats) G.stats.playerBoatShots = (G.stats.playerBoatShots || 0) + 1;
      }
      // chase camera
      const dir = camDir(p.yaw, p.pitch);
      const cam = G.camera; if (cam) {
        cam.position.set(v.pos.x - cf.x * 13.5, v.pos.y + 5.2 - p.pitch * 1.6, v.pos.z - cf.z * 13.5);
        cam.up.set(0, 1, 0); cam.lookAt(cam.position.x + dir.x * 48, cam.position.y + dir.y * 48, cam.position.z + dir.z * 48);
        cam.fov = damp(cam.fov, 72, 6, dt); cam.updateProjectionMatrix();
      }
    },

    showHud(v, p) { this.ensureDom(); if (this.hudEl) { this.hudEl.style.display = 'block'; this.updateHud(v, p); } },
    updateHud(v, p) {
      if (!this.hudEl) return;
      const hp = Math.max(0, Math.round(v.hp));
      let txt = '';
      if (v.type === 'jet') txt = `${v.name} · 机体 <b style="color:#63e5ea">${hp}/${v.maxHp}</b> · ${Math.round(v.speedCur * 3.6)}km/h · ${Math.round(v.pos.y)}m · 30mm <b style="color:#63e5ea">${v.reloadT > 0 ? '装填中' : v.ammo + '/480'}</b> · PL-15 <b style="color:${v.secondaryCd > 0 ? '#9fb2b8' : '#f0ad2f'}">${v.secAmmo}${v.secondaryCd > 0 ? ' (' + v.secondaryCd.toFixed(1) + 's)' : ''}</b> · PL-10 <b style="color:${(v.wvrCd || 0) > 0 ? '#9fb2b8' : '#f0ad2f'}">${v.wvrAmmo}${(v.wvrCd || 0) > 0 ? ' (' + v.wvrCd.toFixed(1) + 's)' : ''}</b> · <b style="color:${v.lockWarn ? '#ff6a52' : (v.flares > 0 ? '#f0ad2f' : '#9fb2b8')}">${v.lockWarn ? '⚠ 导弹告警 · ' : ''}干扰弹 ×${v.flares}</b>${v.lockTargetName ? ` · <b style="color:#63ff9a">锁定 ${v.lockTargetName}</b>` : ''}`;
      else if (v.type === 'tank') txt = `M1「铁砧」主战坦克 · 车体 <b style="color:#63e5ea">${hp}/${v.maxHp}</b> · ${v.fireCd > 0 ? `125mm 主炮装填 ${v.fireCd.toFixed(1)}s` : '<b style="color:#f0ad2f">125mm 主炮就绪</b>'} &nbsp;·&nbsp; W/S 行驶 · A/D 转向 · 左键 主炮 · 右键 瞄准 · F 下车`;
      else if (v.type === 'heli') txt = `${v.name} · 机体 <b style="color:#63e5ea">${hp}/${v.maxHp}</b> · 30mm 机炮 <b style="color:#63e5ea">${v.reloadT > 0 ? '装填中' : v.ammo + '/350'}</b> · 火箭 <b style="color:${v.secondaryCd > 0 ? '#9fb2b8' : '#f0ad2f'}">${v.secondaryCd > 0 ? v.secondaryCd.toFixed(1) + 's' : '就绪'}</b> · <b style="color:${v.lockWarn ? '#ff6a52' : (v.flares > 0 ? '#f0ad2f' : '#9fb2b8')}">${v.lockWarn ? '⚠ 导弹告警 · ' : ''}C 热诱弹 ×${v.flares}${v.flareCd > 0 ? ' (' + v.flareCd.toFixed(1) + 's)' : ''}</b> &nbsp;·&nbsp; W/S/A/D 机动 · 空格升 / Ctrl 降 · 左键机炮 · 右键火箭 · C 热诱弹 · F 降落`;
      else txt = `「海燕」巡逻快艇 · 艇体 <b style="color:#63e5ea">${hp}/${v.maxHp}</b> · 甲板炮 <b style="color:#63e5ea">${v.reloadT > 0 ? '装填中' : v.ammo + '/520'}</b> · 76mm <b style="color:${v.secondaryCd > 0 ? '#9fb2b8' : '#f0ad2f'}">${v.secondaryCd > 0 ? v.secondaryCd.toFixed(1) + 's' : '就绪'}</b> &nbsp;·&nbsp; 鼠标航向 · W 加速 · 左键甲板炮 · 右键 76mm 舰炮 · F 靠泊离艇`;
      this.hudEl.innerHTML = txt;
    }
  };

  BP.VehicleSys = VehicleSys;
})();