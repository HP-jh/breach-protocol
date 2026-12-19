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

  // v0.25 — 7th-gen high-energy laser beam (single reusable additive cylinder in the world scene).
  let _laserBeam = null;
  function hideLaserBeam() { if (_laserBeam) _laserBeam.visible = false; }
  function ensureLaserBeam() {
    if (_laserBeam) return _laserBeam;
    const scene = G.world && G.world.scene; if (!scene) return null;
    const geo = new THREE.CylinderGeometry(0.10, 0.17, 1, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0x7ffcff, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh); _laserBeam = mesh; return mesh;
  }
  function drawLaserBeam(active, ax, ay, az, bx, by, bz, colHex) {
    if (!active) { hideLaserBeam(); return; }
    const bm = ensureLaserBeam(); if (!bm) return;
    const ax0 = ax, ay0 = ay, az0 = az; const dx = bx - ax, dy = by - ay, dz = bz - az; const len = Math.hypot(dx, dy, dz);
    if (len < 0.01) { bm.visible = false; return; }
    bm.visible = true; bm.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    bm.scale.set(1, len, 1);
    const from = new THREE.Vector3(0, 1, 0), to = new THREE.Vector3(dx / len, dy / len, dz / len);
    bm.quaternion.setFromUnitVectors(from, to);
    bm.material.color.setHex(colHex || 0x7ffcff);
    bm.material.opacity = 0.62 + Math.sin((G.runTime || 0) * 46) * 0.16;
  }
  BP.hideJetLaser = hideLaserBeam;

  const STYLE_TANK = { cloth: 0x35525a, armor: 0x18262b, accent: 0x55dfe6, visor: 0x7df3ff, gunAccent: 0x55dfe6 };
  const STYLE_HELI = { cloth: 0x2c4a55, armor: 0x142229, accent: 0x5fe6ea, visor: 0x8ff7ff, gunAccent: 0x5fe6ea };
  const STYLE_BOAT = { cloth: 0x2c4a52, armor: 0x14242a, accent: 0x5fe6ea, visor: 0x8ff7ff, gunAccent: 0x5fe6ea };
  // v0.24 REAL-SCALE AEGIS-7 AIRBASE: 624 m x 48 m runway (x=-26, z -58..-678), parallel taxiway x=9,
  // 100x348 m apron x22..122 z-400..-52, ILS entry fix 215 m north of the threshold. (4.7x longer than v0.23's 132m strip.)
  const RUNWAY = {
    x: -26, zStart: -58, zEnd: -678, width: 48, groundY: 0.10, yaw: Math.PI, length: 624,
    entryZ: -893, entryAlt: 68, glideDist: 200,
    runway: { x0: -49.6, x1: -2.4, z0: -680, z1: -54 },
    taxiway: { x0: -4, x1: 20.5, z0: -672, z1: -50 },
    apron: { x0: 20, x1: 124, z0: -402, z1: -50 },
    connectors: [[-102, -82], [-366, -346], [-646, -626]]
  };
  BP.RUNWAY = RUNWAY;
  function onPaved(x, z) {
    const R = RUNWAY;
    if (Math.abs(x - R.x) <= R.width * 0.5 + 1.2 && z <= R.zStart + 4 && z >= R.zEnd - 4) return 'runway';
    if (x >= R.taxiway.x0 && x <= R.taxiway.x1 && z >= R.taxiway.z0 && z <= R.taxiway.z1) return 'taxiway';
    if (x >= R.apron.x0 && x <= R.apron.x1 && z >= R.apron.z0 && z <= R.apron.z1) return 'apron';
    for (const c of R.connectors) if (x >= -8.5 && x <= 26 && z >= c[0] && z <= c[1]) return 'connector';
    return null;
  }
  BP.onAirbasePaved = onPaved;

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
    makeJet(aircraftId) {
      // v0.18: high-fidelity procedural aircraft (17_aircraft.js). Falls back to J-20.
      const id = (BP.AIRCRAFT && BP.AIRCRAFT[aircraftId]) ? aircraftId : 'j20';
      if (BP.AircraftModels) { const m = BP.AircraftModels.make(id); m.aircraftId = id; return m; }
      const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
      part(body, GEO.box, mat(0x3b4b55, 0.5, 0.46), 1.4, 0.5, 6.2, 0, 0, 0);
      return { root, body, rotors: [], exhausts: [], gear: null };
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
      const acId = (type === 'jet') ? ((cfg.aircraft && BP.AIRCRAFT && BP.AIRCRAFT[cfg.aircraft]) ? cfg.aircraft : 'j20') : null;
      const AC = acId ? BP.AIRCRAFT[acId] : null;
      if (type === 'tank') { m = this.makeTank(); name = 'M1「铁砧」主战坦克'; maxHp = 950; armor = 0.6; radius = 2.5; }
      else if (type === 'heli') { m = this.makeHeli(); name = '直-9「海鹞」武装直升机'; maxHp = 400; armor = 0.32; radius = 2.5; }
      else if (type === 'jet') { m = this.makeJet(acId); name = AC.name; maxHp = AC.hp; armor = AC.armor; radius = 3.3; }
      else { m = this.makeBoat(); name = '「海燕」巡逻快艇'; maxHp = 460; armor = 0.42; radius = 2.6; }
      if (cfg.name) name = cfg.name; if (cfg.maxHp) maxHp = cfg.maxHp;
      const jetGroundY = (RUNWAY.groundY + (AC ? AC.clearance : 1.2));
      const jetStartY = (type === 'jet') ? (cfg.y != null && cfg.airborne ? cfg.y : jetGroundY) : (cfg.y != null ? cfg.y : 0);
      const v = {
        id: BP.uid('veh'), type, name, root: m.root, turret: m.turret || null, barrel: m.barrel || null, barrelBaseZ: m.barrelBaseZ || 3.05,
        wheels: m.wheels || [], rotors: m.rotors || [], tailRotor: m.tailRotor || null, wake: m.wake || null, shadowLocal: m.shadowLocal || null,
        pos: new THREE.Vector3(cfg.x, jetStartY, cfg.z), yaw: cfg.yaw || 0, roll: 0, pitch: 0,
        hp: maxHp, maxHp, armor, radius, alive: true, occupied: false, speedCur: 0, velX: 0, velZ: 0, velY: 0,
        fireCd: 0, secondaryCd: 0, wvrCd: 0, reloadT: 0, ammo: type === 'heli' ? 350 : type === 'jet' ? AC.gun.ammo : type === 'boat' ? 520 : 0, shots: 0,
        secAmmo: type === 'jet' ? AC.bvr.count : 0, wvrAmmo: type === 'jet' ? AC.wvr.count : 0, heavyAmmo: type === 'jet' && AC.heavy ? AC.heavy.count : 0, heavyCd: 0, autoWeapon: false, autoDef: false, camZoom: 0, camView: 0, awManualTarget: null, _heavyFor: null, exhausts: m.exhausts || [],
        armAmmo: type === 'jet' ? 3 : 0, armCd: 0, breakT: 0, breakCd: 0, breakDir: 1, energy: 1, gLoad: 1,
        laserHeat: 0, laserLockout: 0, laserOn: false, _aiFlareCd: 0,
        recoil: 0, justBoarded: 0, hudT: 0, seed: rand(0, 6.28), lastHitAt: -99, seaBlockT: -99,
        flares: type === 'jet' ? AC.flares : 3, flareCd: 0, flareT: 0, lockWarn: false, abFuel: type === 'jet' ? 1 : 0, awLockT: 0, awLockHold: false, awLockTarget: null,
        // v0.18 realistic airfield lifecycle + fixed table
        aircraftId: acId, aircraft: AC, airState: type === 'jet' ? (cfg.airState || (cfg.airborne ? 'air' : 'ground')) : null,
        gear: m.gear || null, throttle: type === 'jet' ? 0 : 0, groundY: jetGroundY,
        recoilP: 0, recoilY: 0, stabPenalty: 0, landing: null, wingmanCd: 0, _prevCamYaw: null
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
      // v0.18: J-20 parks at AEGIS north apron facing the runway. It must taxi/take off
      // with a real ground roll — no vertical teleport lift.
      this.addVehicle('jet', { x: RUNWAY.x, z: RUNWAY.zStart - 0.6, yaw: RUNWAY.yaw, aircraft: 'j20' });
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
      if (v.type === 'jet') {
        // v0.18: keep the airframe exactly where it is parked. Ground state requires a real takeoff roll.
        if (!v.airState) v.airState = (v.pos.y <= (v.aircraft ? v.aircraft.clearance : 1.2) + 0.6) ? 'ground' : 'air';
        v.speedCur = 0; v.velX = 0; v.velZ = 0; v.velY = 0; v.roll = 0; v.pitch = 0; v._prevCamYaw = p.yaw; v.landing = null; v.throttle = 0;
        p.onGround = (v.airState === 'ground' || v.airState === 'rollout');
      }
      v.root.position.copy(v.pos); v.root.rotation.y = v.yaw;
      if (G.camera) { G.camera.fov = v.type === 'tank' ? 70 : v.type === 'heli' ? 76 : v.type === 'jet' ? 78 : 72; G.camera.updateProjectionMatrix(); }
      if (G.stats) G.stats.vehicleBoards = (G.stats.vehicleBoards || 0) + 1;
      this.current = v; this.lastBoardT = G.runTime;
      if (Input.justKeys) Input.justKeys.delete('KeyF');
      try { AudioSys.radio(); } catch (e) { }
      if (v.type === 'jet') {
        const g = v.aircraft.gun, b = v.aircraft.bvr, w = v.aircraft.wvr;
        BP.toast && BP.toast(p.onGround ? `${v.name} 停机坪就绪 · W 加油门沿跑道滑跑 · A/D 前轮转向 · 速度达 ${Math.round(v.aircraft.takeoff * 3.6)}km/h 后抬高机头拉起 · F 离机` : `${v.name} 飞行中 · 左键 ${g.name} · 右键 ${b.name} · Q ${w.name} · C 干扰弹 · F 降落引导`, 'good', 3800);
      } else {
        BP.toast && BP.toast(`已登乘 ${v.name} · 按 F 离开`, 'good', 1900);
      }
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
      if (v.type === 'jet') hideLaserBeam();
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
        // v0.18: F in the air engages ILS landing assist (never teleports/vertically lands).
        if (v.airState === 'air') {
          v.airState = 'landing'; v.landing = { phase: 'approach', t: 0, wp: 0 };
          BP.toast && BP.toast('ILS 降落引导接管：自动对准 AEGIS 跑道进近并落地，再按 F 可取消', 'good', 2800);
          return;
        }
        if (v.airState === 'landing') {
          v.airState = 'air'; v.landing = null; v.velY = Math.max(v.velY || 0, 2);
          BP.toast && BP.toast('已取消降落引导 · 手动飞行', 'info', 1600);
          return;
        }
        if (v.airState === 'rollout') { BP.toast && BP.toast('跑道滑行减速中，停稳后按 F 离机', 'info', 1400); return; }
        // ground: only leave at the AEGIS apron taxi area
        const base = (BP.Bases && (BP.Bases.nearestFriendly(v.pos.x, v.pos.z, 'air') || BP.Bases.nearestFriendly(v.pos.x, v.pos.z))) || { x: -26, z: -33.5, r: 30 };
        const d = Math.hypot(v.pos.x - base.x, v.pos.z - base.z);
        if (d > 44) { BP.toast && BP.toast(`滑回 ${base.name || 'AEGIS 空军基地'} 停机坪（44 米内）停稳后再按 F 离机`, 'warn', 2400); return; }
        let sp = this.findExitSpot(v, p);
        if (!this.walkable(sp.x, sp.z)) { const nf = BP.navNearestFree ? BP.navNearestFree(base.x, base.z, 6) : base; sp = { x: nf.x, y: (BP.spawnFloorAt ? BP.spawnFloorAt(nf.x, nf.z) : 0.04) + 0.02, z: nf.z }; }
        v.occupied = false; v.speedCur = 0; v.throttle = 0; v.justBoarded = 0.3; p.vehicleRef = null;
        if (p.viewRoot) p.viewRoot.visible = true;
        if (G.camera) { G.camera.fov = p.baseFov || 88; G.camera.updateProjectionMatrix(); G.camera.rotation.order = 'YXZ'; }
        p.pitch = 0; p.onGround = true; p.vel.set(0, 0, 0); p.pos.set(sp.x, sp.y, sp.z);
        this.current = null; this.hideUi(); BP.toast && BP.toast(`已离机 · ${v.name}`, 'info', 1500);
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
      if (v.wvrCd > 0) v.wvrCd = Math.max(0, v.wvrCd - dt); if (v.heavyCd > 0) v.heavyCd = Math.max(0, v.heavyCd - dt);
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

    updateJetGround(p, v, dt, A) {
      if (!v.airState) v.airState = 'ground';
      const RW = RUNWAY;
      // v0.23: ground-crew recovery — B tows the jet back to the AEGIS take-off threshold (facing north) from anywhere on the apron/runway.
      if (Input.justKeys && Input.justKeys.has('KeyB') && v.justBoarded <= 0) {
        v.pos.set(RW.x, RW.groundY + A.clearance, RW.zStart - 0.6); v.yaw = RW.yaw; v.speedCur = 0; v.throttle = 0; v.velX = 0; v.velZ = 0; v.velY = 0; v._vrHold = 0;
        p.yaw = v.yaw - Math.PI; p.pitch = 0;
        BP.toast && BP.toast('地面牵引 · 已滑回 AEGIS 起飞位（面向跑道北端）· 按 W 重新滑跑', 'info', 2200);
      }
      const thr = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0);
      const boost = !!(Input.down('ShiftLeft') || Input.down('ShiftRight'));
      const thrPrev = v.throttle || 0;
      v.throttle = clamp(thrPrev + (thr > 0 ? dt * 0.72 : thr < 0 ? -dt * 1.15 : -dt * 0.12), 0, 1);
      if (thr > 0 && thrPrev < 0.015 && (v.speedCur || 0) < 2.5 && G.runTime - (v._ignT || -99) > 1.8) {
        v._ignT = G.runTime;
        BP.toast && BP.toast('发动机重启 · 滑跑加速中 · 达到离地速度自动抬轮（或鼠标上拉提前拉起）', 'info', 1900);
      }
      const steer = (Input.down('KeyA') ? 1 : 0) - (Input.down('KeyD') ? 1 : 0);
      const sp = v.speedCur || 0;
      const steerRate = (0.42 + Math.min(1, sp / 26) * 0.62) * (sp > 1.2 ? 1 : 0.25);
      v.yaw += steer * dt * steerRate;
      // normalise heading so the HUD/lock orientation stays bounded
      v.yaw = ((v.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      const target = v.throttle * (boost && v.throttle > 0.72 ? 55 : 44);
      // v0.24: heavier, longer ground roll on the 624m runway (about 10-12s to Vr from the south threshold, ~180m roll)
      if (thr > 0) v.speedCur = Math.min(target, sp + A.accel * (boost && sp > 12 ? 4.0 : 3.15) * dt);
      else if (thr < 0) v.speedCur = Math.max(0, sp - 15.5 * dt);
      else v.speedCur = Math.max(0, sp - 2.4 * dt);
      if (v.speedCur < 0.05) v.speedCur = 0;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const ox = v.pos.x, oz = v.pos.z;
      let nx = ox + fx * v.speedCur * dt, nz = oz + fz * v.speedCur * dt;
      // v0.24: paved-surface containment across the runway, parallel taxiway, connectors and 100x348m apron
      let surf = onPaved(nx, nz);
      if (!surf) {
        const sx = onPaved(nx, oz) ? 'x' : null, sz = onPaved(ox, nz) ? 'z' : null;
        if (sx) { nz = oz; surf = 'taxiway'; }
        else if (sz) { nx = ox; surf = 'apron'; }
        else { nx = ox; nz = oz; v.speedCur *= 0.25; surf = onPaved(ox, oz) || 'apron'; }
        v.speedCur *= 0.72;
        if (G.runTime - (v._rwyToast || -99) > 3) { v._rwyToast = G.runTime; BP.toast && BP.toast('离开铺装面 / 跑道边界 · 前轮打滑，速度下降', 'warn', 1400); }
      }
      const onRunway = surf === 'runway';
      if (onRunway) nx = clamp(nx, RW.x - RW.width * 0.5 + 0.2, RW.x + RW.width * 0.5 - 0.2);
      // runway end overshoot in either direction: lift off if Vr is met, otherwise brake-stop at the end
      const overEnd = onRunway && ((fz < -0.2 && nz < RW.zEnd - 1.2) || (fz > 0.2 && nz > RW.zStart + 1.2));
      if (overEnd) {
        nz = fz < 0 ? Math.max(nz, RW.zEnd - 1.2) : Math.min(nz, RW.zStart + 1.2);
        if (v.speedCur >= A.takeoff) { p.pitch = Math.max(p.pitch, 0.12); }
        else { v.speedCur *= 0.25; if (G.runTime - (v._endToast || -99) > 2.5) { v._endToast = G.runTime; BP.toast && BP.toast('跑道末端！速度不足，已紧急刹停 · 按 B 牵引回起飞位', 'warn', 2200); } }
      }
      v.pos.x = nx; v.pos.z = nz;
      const gy = (RW.groundY + A.clearance);
      v.pos.y = damp(v.pos.y, gy, 12, dt);
      v.velX = fx * v.speedCur; v.velZ = fz * v.speedCur; v.velY = 0;
      // camera follows the airframe on the ground (mouse look is damped)
      const wantYaw = v.yaw - Math.PI;
      p.yaw = angleLerp(p.yaw, wantYaw, 1 - Math.exp(-5.5 * dt));
      p.pitch = clamp(p.pitch, -0.08, 0.55);
      // rotate at Vr: player pulls nose up (mouse up = positive pitch), auto-rotate at Vr, or near the runway end in either direction
      const nearEnd = onRunway && (fz >= 0 ? nz > RW.zStart - 45 : nz < RW.zEnd + 45);
      if (onRunway && v.speedCur >= A.takeoff) v._vrHold = (v._vrHold || 0) + dt; else v._vrHold = 0;
      if (onRunway && v.speedCur >= A.takeoff && (p.pitch > 0.09 || nearEnd || v._vrHold > 0.22)) {
        v._vrHold = 0;
        v.airState = 'air'; v.landing = null; v.liftOffT = G.runTime; v.throttle = Math.max(v.throttle, 0.7);
        v.velX = fx * v.speedCur; v.velZ = fz * v.speedCur; v.velY = 3.4 + Math.max(0, p.pitch) * v.speedCur * 0.5;
        p.yaw = v.yaw - Math.PI; p.pitch = Math.max(p.pitch, 0.10);
        BP.toast && BP.toast(`离地爬升 · ${v.name} · 收起落架 · 左键机炮 / 右键 ${A.bvr.name}`, 'good', 2600);
        try { AudioSys.ui && AudioSys.ui(); } catch (e) { }
        return;
      }
      const root = v.root; root.visible = true; root.position.copy(v.pos); root.rotation.order = 'YXZ';
      root.rotation.set(-p.pitch * 0.25, v.yaw, 0);
      if (v.gear) v.gear.visible = true;
      if (v.exhausts) for (const ex of v.exhausts) { ex.mesh.visible = v.throttle > 0.55; if (ex.mesh.visible) { const th = v.throttle; ex.mesh.scale.set(0.2, 0.2, 0.25 + th * 1.35); ex.mat.opacity = clamp(0.25 + th * 0.6, 0.2, 0.95); ex.mat.color.setHex(boost && thr > 0 ? 0x9fdcff : 0xffb15c); } }
      const cam = G.camera;
      if (cam) {
        const cf = { x: Math.sin(v.yaw), z: Math.cos(v.yaw) }, fwd = { x: Math.sin(v.yaw) * Math.cos(p.pitch), y: Math.sin(p.pitch), z: Math.cos(v.yaw) * Math.cos(p.pitch) };
        const camY = v.pos.y + 3.0 + Math.sin(p.pitch) * 3.4;
        cam.position.set(v.pos.x - cf.x * 11.5, camY, v.pos.z - cf.z * 11.5);
        cam.up.set(0, 1, 0); cam.lookAt(v.pos.x + fwd.x * 48, camY + fwd.y * 48 - Math.sin(p.pitch) * 3.6, v.pos.z + fwd.z * 48);
        cam.fov = damp(cam.fov, 68, 6, dt); cam.updateProjectionMatrix();
      }
      v._prevCamYaw = p.yaw;
    },

    updateJetLanding(p, v, dt, A) {
      const L = v.landing || (v.landing = { phase: 'aisle', t: 0 });
      const RW = RUNWAY, gY = RW.groundY + A.clearance;
      if (v.airState === 'rollout') {
        if (L.phase === 'turn') {
          // v0.24: after stopping near the touchdown end of the 624m runway, the jet turns 180° in place,
          // faces back down the remaining runway (500m+ ahead) and re-arms. No teleport to the far threshold.
          L.t = (L.t || 0) + dt;
          const stopX = L.stopX != null ? L.stopX : RW.x, stopZ = L.stopZ != null ? L.stopZ : RW.zEnd + 110;
          const reYaw = L.reYaw != null ? L.reYaw : normAngle(RW.yaw + Math.PI);
          v.speedCur = 0; v.throttle = 0; v.velX = 0; v.velZ = 0; v.velY = 0;
          v.pos.x = damp(v.pos.x, stopX, 6, dt); v.pos.z = damp(v.pos.z, stopZ, 5, dt); v.pos.y = damp(v.pos.y, gY, 10, dt);
          v.yaw = angleLerp(v.yaw, reYaw, 1 - Math.exp(-2.8 * dt));
          v.roll = damp(v.roll || 0, 0, 5, dt);
          p.yaw = angleLerp(p.yaw, v.yaw - Math.PI, 1 - Math.exp(-5 * dt)); p.pitch = damp(p.pitch, 0, 5, dt);
          if (L.t >= 1.65) {
            v.pos.set(stopX, gY, stopZ); v.yaw = normAngle(reYaw); p.yaw = normAngle(v.yaw - Math.PI); v.roll = 0;
            v.airState = 'ground'; v.landing = null; v.throttle = 0; v.speedCur = 0; v._vrHold = 0; v._prevCamYaw = p.yaw;
            const southFacing = Math.abs(normAngle(v.yaw)) < Math.PI / 2; const remain = Math.round(southFacing ? (RW.zStart - stopZ) : (stopZ - RW.zEnd));
            BP.toast && BP.toast(`已降落 AEGIS · 跑道中段掉头整备完成（前方剩余 ${remain}m 跑道）· 机体 +42% / 弹药·燃料补满 · 按 W 重启发动机再次起飞`, 'good', 4400);
            if (BP.AirWar && BP.AirWar.onLanded) BP.AirWar.onLanded(v, p);
          }
        } else {
          v.speedCur = Math.max(0, (v.speedCur || 0) - 8.0 * dt);
          const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
          v.pos.x = damp(v.pos.x, RW.x, 3.0, dt);
          v.pos.z = clamp(v.pos.z + fz * v.speedCur * dt, RW.zEnd, RW.zStart - 0.6);
          v.pos.y = damp(v.pos.y, gY, 10, dt);
          v.velX = 0; v.velZ = 0; v.velY = 0; v.throttle = 0;
          p.yaw = angleLerp(p.yaw, v.yaw - Math.PI, 1 - Math.exp(-5 * dt)); p.pitch = damp(p.pitch, 0, 5, dt);
          if (v.speedCur < 1.4) {
            v.speedCur = 0;
            const stopZ = clamp(v.pos.z, RW.zEnd + 30, RW.zStart - 120);
            v.landing = { phase: 'turn', t: 0, stopX: RW.x, stopZ, reYaw: normAngle(RW.yaw + Math.PI) }; v.throttle = 0;
            BP.toast && BP.toast('AEGIS 地勤引导 · 跑道内 180° 调头并整备 · 稍候片刻', 'info', 2200);
          }
        }
      } else {
        // deterministic ILS: join the north entry fix (215m out), then fly a stabilized approach south to the threshold
        v.landing.t = (v.landing.t || 0) + dt;
        if (!v.landing.wp) v.landing.wp = 1;
        const targetX = RW.x, entryZ = RW.entryZ, entryAlt = RW.entryAlt, gd = RW.glideDist;
        const tAltGlide = (z) => { const t = clamp((z - (RW.zEnd - gd)) / gd, 0, 1); return entryAlt + (gY + 0.35 - entryAlt) * t; };
        if (v.landing.wp === 1) {
          const dz = entryZ - v.pos.z; const dirZ = Math.abs(dz) > 4 ? Math.sign(dz) : 1; const spd = 46, step = spd * dt;
          v.yaw = angleLerp(v.yaw, dirZ >= 0 ? 0 : Math.PI, 1 - Math.exp(-3.0 * dt));
          if (Math.abs(dz) <= step) v.pos.z = entryZ; else v.pos.z += dirZ * step;
          v.pos.x = damp(v.pos.x, targetX, 1.9, dt);
          v.pos.y = damp(v.pos.y, entryAlt, 1.7, dt);
          v.speedCur = damp(v.speedCur, spd, 1.6, dt);
          v.roll = damp(v.roll, -dirZ * 0.22, 3, dt);
          if (Math.abs(v.pos.z - entryZ) < 14 && Math.abs(v.pos.x - targetX) < 34) { v.landing.wp = 2; v.landing.t = 0; }
        } else {
          const spd = 42;
          v.yaw = angleLerp(v.yaw, 0, 1 - Math.exp(-3.4 * dt));
          v.pos.x = damp(v.pos.x, targetX, 2.2, dt);
          v.pos.z = Math.min(v.pos.z + spd * dt, RW.zEnd + 16);
          v.pos.y = damp(v.pos.y, tAltGlide(v.pos.z), 1.8, dt);
          v.speedCur = damp(v.speedCur, spd, 1.6, dt);
          v.roll = damp(v.roll, 0, 4, dt);
          if (v.pos.z >= RW.zEnd + 1 && v.pos.z <= RW.zEnd + 32 && v.pos.y <= gY + 3.4) {
            v.airState = 'rollout'; v.landing = { phase: 'rollout' }; v.speedCur = Math.min(v.speedCur || 40, 40); v.pos.y = Math.max(v.pos.y, gY);
          }
          if (v.landing.t > 32 && v.pos.z > RW.zEnd - 10 && v.pos.z < RW.zEnd + 90) { v.airState = 'rollout'; v.landing = { phase: 'rollout' }; }
        }
        const fxL = Math.sin(v.yaw), fzL = Math.cos(v.yaw);
        v.velX = fxL * v.speedCur; v.velZ = fzL * v.speedCur; v.velY = 0;
        p.yaw = angleLerp(p.yaw, v.yaw - Math.PI, 1 - Math.exp(-5 * dt));
        p.pitch = damp(p.pitch, v.landing && v.landing.wp === 1 ? clamp((entryZ - v.pos.z) * 0.0016, -0.2, 0.2) : 0, 3, dt);
      }
      const root = v.root; root.visible = true; root.position.copy(v.pos); root.rotation.order = 'YXZ'; root.rotation.set(-p.pitch * 0.45, v.yaw, v.roll);
      if (v.gear) v.gear.visible = true;
      if (v.exhausts) for (const ex of v.exhausts) { ex.mesh.visible = v.airState !== 'rollout'; if (ex.mesh.visible) { ex.mesh.scale.set(0.28, 0.28, 0.7); ex.mat.opacity = 0.42; ex.mat.color.setHex(0xffb15c); } }
      const cam = G.camera;
      if (cam) {
        const cf = camFwd(p.yaw), dir = camDir(p.yaw, p.pitch);
        cam.position.set(v.pos.x - cf.x * 13.8, v.pos.y + 4.6 - p.pitch * 2.0, v.pos.z - cf.z * 13.8);
        cam.up.set(0, 1, 0); cam.lookAt(cam.position.x + dir.x * 48, cam.position.y + dir.y * 48, cam.position.z + dir.z * 48);
        cam.fov = damp(cam.fov, 70, 5, dt); cam.updateProjectionMatrix();
      }
    },

    updateJet(p, v, dt) {
      // v0.18: table-driven flight model. Ground roll -> rotate -> air -> ILS -> rollout.
      const A = v.aircraft || (BP.AIRCRAFT ? BP.AIRCRAFT.j20 : null);
      if (!A) return;
      const DEW = A.dew || null;
      const st0 = v.airState || 'ground';
      if (st0 === 'ground') { hideLaserBeam(); v.laserOn = false; this.updateJetGround(p, v, dt, A); return; }
      if (st0 === 'landing' || st0 === 'rollout') { hideLaserBeam(); v.laserOn = false; this.updateJetLanding(p, v, dt, A); return; }
      p.pitch = clamp(p.pitch, -A.pitchLimit, A.pitchLimit);
      const awMode = !!(G.airWar && BP.AirWar && BP.AirWar.active);
      // v0.24 defensive break cooldown + active turn; A/D roll/yaw assist as before
      v.breakCd = Math.max(0, (v.breakCd || 0) - dt);
      v.armCd = Math.max(0, (v.armCd || 0) - dt);
      v.laserLockout = Math.max(0, (v.laserLockout || 0) - dt);
      v._aiFlareCd = Math.max(0, (v._aiFlareCd || 0) - dt);
      if (v.breakT > 0) {
        v.breakT = Math.max(0, v.breakT - dt);
        if (awMode) p.yaw -= (v.breakDir || 1) * 1.26 * dt;
      }
      if (awMode) { const rud = (Input.down('KeyD') ? 1 : 0) - (Input.down('KeyA') ? 1 : 0); if (rud) p.yaw -= rud * 1.05 * dt; }
      // v0.20 air-combat toggles & manual target selection; v0.24 cockpit view (T) and defensive break (Space)
      if (awMode && Input.justKeys && v.justBoarded <= 0) {
        const jk = Input.justKeys;
        if (jk.has('KeyG')) { v.autoWeapon = !v.autoWeapon; BP.toast && BP.toast(`[G] 自动武器 ${v.autoWeapon ? 'ON · 自动索敌并发射' : 'OFF · 手动锁定'}`, v.autoWeapon ? 'good' : 'info', 1700); }
        if (jk.has('KeyH')) { v.autoDef = !v.autoDef; BP.toast && BP.toast(`[H] 自动防御 ${v.autoDef ? 'ON · 被锁定自动放干扰弹' : 'OFF'}`, v.autoDef ? 'good' : 'info', 1700); }
        if (jk.has('KeyT')) { v.camZoom = ((v.camZoom || 0) + 1) % 4; v.camView = v.camZoom; BP.toast && BP.toast(`[T] 视角 → ${['追尾标准 77°', '座舱视角 82°', '追尾望远 55°', '追尾广角 93°'][v.camZoom]}`, 'info', 1600); }
        if (jk.has('KeyM')) { if (BP.AirWar) BP.AirWar.mapOpen = !BP.AirWar.mapOpen; BP.toast && BP.toast(`[M] 战术地图 ${BP.AirWar && BP.AirWar.mapOpen ? '开启' : '关闭'}`, 'info', 1300); }
        if (jk.has('KeyZ')) { if (BP.AirWar && BP.AirWar.cycleRoe) BP.AirWar.cycleRoe(); }
        if (jk.has('KeyV')) { if (BP.AirWar && BP.AirWar.cycleTarget) BP.AirWar.cycleTarget(v, 1); }
        if (jk.has('KeyB')) { if (BP.AirWar && BP.AirWar.cycleTarget) BP.AirWar.cycleTarget(v, -1); }
        if (jk.has('KeyX')) { if (BP.AirWar && BP.AirWar.wingSwarmStrike) BP.AirWar.wingSwarmStrike(v); }
        if (jk.has('KeyN')) { if (BP.AirWar && BP.AirWar.fireArm) BP.AirWar.fireArm(v); jk.delete('KeyN'); }
        if (jk.has('Space')) {
          if ((v.breakCd || 0) <= 0) {
            v.breakT = 1.65; v.breakCd = 8.0; v.breakDir = Input.down('KeyD') ? 1 : (Input.down('KeyA') ? -1 : (Math.random() < 0.5 ? 1 : -1));
            v._breakFlareReq = true; v._breakInitYaw = p.yaw;
            BP.toast && BP.toast(`[Space] 战术急转 · ${v.breakDir > 0 ? '右' : '左'}满舵破 S（掉速换指向 · 8s 冷却）`, 'good', 1800);
            try { AudioSys.ui && AudioSys.ui(); } catch (e) { }
          } else BP.toast && BP.toast(`战术急转冷却中 ${v.breakCd.toFixed(1)}s`, 'warn', 1100);
          jk.delete('Space');
        }
        for (const k of ['KeyG', 'KeyH', 'KeyT', 'KeyM', 'KeyZ', 'KeyV', 'KeyB', 'KeyX', 'KeyN']) jk.delete(k);
      }
      const AD = (BP.AirDims && A) ? BP.AirDims.modsOf(A) : null;
      const tech = (awMode && BP.AirWar && BP.AirWar.techMods) ? BP.AirWar.techMods() : null;
      const spreadMod = awMode ? ((A.mods && A.mods.spreadMul) || 1) * (tech ? tech.gunSpreadMul : 1) : 1;
      const turnMod = ((A.mods && A.mods.turnMul) || 1) * (AD ? AD.turn : 1) * (tech ? tech.turnMul : 1);
      const cf = camFwd(p.yaw), cr = camRight(p.yaw);
      const dir = camDir(p.yaw, p.pitch);
      const thr = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0);
      const boostKey = !!(Input.down('ShiftLeft') || Input.down('ShiftRight'));
      if (v.abFuel == null) v.abFuel = 1;
      // v0.19 afterburner fuel: continuous AB drains the tank; release Shift to recharge (decision: when to spend energy)
      if (boostKey && thr >= 0 && v.abFuel > 0.02) { v.abFuel = Math.max(0, v.abFuel - dt * (awMode ? 0.115 : 0.16) * (AD ? AD.abBurn : 1)); v._abEmptyToast = false; }
      else { v.abFuel = Math.min(1, v.abFuel + dt * (awMode ? 0.052 : 0.065) * (AD ? AD.abRecharge : 1)); if (boostKey && thr >= 0 && v.abFuel <= 0.02 && !v._abEmptyToast && G.runTime - (v._abEmptyT || -99) > 4) { v._abEmptyT = G.runTime; v._abEmptyToast = true; BP.toast && BP.toast('加力燃料耗尽 · 松开 Shift 等待回充', 'warn', 1500); } }
      const boost = boostKey && v.abFuel > 0.001;
      const thrN = clamp((v.throttle || 0) + dt * (thr > 0 ? 1.4 : thr < 0 ? -1.8 : 0), 0, 1);
      v.throttle = thrN;
      // fixed throttle table: cruise / military / afterburner (AB gated by fuel)
      const targetSpd = thr > 0 ? (boost ? A.ab * (AD ? AD.abSpeed : 1) : A.mil * (AD ? AD.milMul : 1)) : thr < 0 ? A.minSpeed : A.cruise;
      // v0.24 energy management: climbing bleeds speed, diving recovers it, defensive break trades speed for nose authority
      let effSpd = targetSpd;
      if (dir.y > 0.06) effSpd *= (1 - Math.min(0.18, dir.y * 0.16));
      else if (dir.y < -0.06) effSpd *= (1 + Math.min(0.10, -dir.y * 0.09));
      if (v.breakT > 0) effSpd *= 0.84;
      v.speedCur = damp(v.speedCur, effSpd, 0.9 + A.accel * (AD ? AD.accel : 1) * 0.42, dt);
      if (v.breakT > 0) v.speedCur = Math.max(A.minSpeed * 0.78, v.speedCur - 5.8 * dt);
      // gun recoil settle: pitch climbs from each shot, recovers with fixed stability
      if (v.recoilP > 0.00001 || Math.abs(v.recoilY || 0) > 0.00001) {
        const rec = 1 - Math.exp(-A.gun.recover * dt);
        const rp = v.recoilP * rec, ry = (v.recoilY || 0) * rec;
        p.pitch = clamp(p.pitch - rp, -A.pitchLimit, A.pitchLimit); p.yaw -= ry; v.recoilP -= rp; v.recoilY -= ry;
      }
      v.stabPenalty = damp(v.stabPenalty || 0, 0, A.gun.recover * 0.9, dt);
      const tvx = dir.x * v.speedCur, tvy = dir.y * v.speedCur, tvz = dir.z * v.speedCur;
      const steerK = 1 - Math.exp(-(A.turn * turnMod * 0.58 + 1.15) * (v.breakT > 0 ? 1.75 : 1) * dt);
      v.velX += (tvx - v.velX) * steerK; v.velY += (tvy - v.velY) * steerK; v.velZ += (tvz - v.velZ) * steerK;
      let nx = v.pos.x + v.velX * dt, ny = v.pos.y + v.velY * dt, nz = v.pos.z + v.velZ * dt;
      const land = BP.onLand ? BP.onLand(nx, nz) : false;
      const groundY = land ? (BP.spawnFloorAt ? BP.spawnFloorAt(nx, nz) : 0.2) : -0.58;
      const minAlt = Math.max(6.0, groundY + A.clearance + 3.6);
      const inAirWar = !!(G.airWar && BP.AirWar && BP.AirWar.active);
      const airMax = inAirWar ? 1120 : 165, bound = inAirWar ? 1110 : 430;
      if (ny < minAlt) {
        ny = minAlt; if (v.velY < 0) v.velY = 0; p.pitch = Math.max(p.pitch, 0.04);
        if (G.runTime - (v._pullToast || -99) > 4.5) { v._pullToast = G.runTime; BP.toast && BP.toast('高度过低 · 电传自动拉起！', 'warn', 1400); }
      }
      if (ny > airMax) { ny = airMax; if (v.velY > 0) v.velY = 0; }
      // low-altitude obstacle collision over the harbor
      { const WBJ = G.world.bounds; if (ny < 21 && nx > WBJ.minX - 40 && nx < WBJ.maxX + 40 && nz > WBJ.minZ - 40 && nz < WBJ.maxZ + 40 && BP.collidesAt && BP.collidesAt(nx, nz, ny, 1.9, 3.0, 0.45)) {
        if (!BP.collidesAt(nx, v.pos.z, ny, 1.9, 3.0, 0.45)) { nz = v.pos.z; v.velZ *= -0.22; }
        else if (!BP.collidesAt(v.pos.x, nz, ny, 1.9, 3.0, 0.45)) { nx = v.pos.x; v.velX *= -0.22; }
        else { ny = Math.max(ny, 22.0); v.velY = Math.max(v.velY, 3); }
        if (G.runTime - (v._hitToast || -99) > 3) { v._hitToast = G.runTime; BP.toast && BP.toast(`${A.short} 接近障碍 · 拉高规避！`, 'warn', 1300); }
      } }
      v.pos.set(clamp(nx, -bound, bound), ny, clamp(nz, -bound, bound));
      // attitude follows heading + bank from turn rate
      const dyaw = normAngle(p.yaw - (v._prevCamYaw != null ? v._prevCamYaw : p.yaw)); v._prevCamYaw = p.yaw;
      v.yaw = angleLerp(v.yaw, p.yaw + Math.PI, 1 - Math.exp(-(6.8 + A.stability * 2.0) * dt));
      const turnRateG = Math.abs(dyaw) / Math.max(dt, 0.008);
      v.roll = damp(v.roll, clamp(dyaw / Math.max(dt, 0.008) * 0.42, -1.0, 1.0), (4.8 + A.roll * 0.22) * Math.sqrt(AD ? AD.turn : 1), dt);
      v.gLoad = damp(v.gLoad || 1, clamp(1 + turnRateG * 0.42 + Math.max(0, p.pitch) * 0.35 + (v.breakT > 0 ? 2.4 : 0), 1, 9), 4.5, dt);
      v.energy = clamp((v.speedCur || 0) / Math.max(1, (A.ab || 60)), 0, 1.25);
      const root = v.root; root.position.copy(v.pos); root.rotation.order = 'YXZ';
      root.rotation.y = v.yaw; root.rotation.x = -p.pitch; root.rotation.z = v.roll;
      if (v.gear) v.gear.visible = (v.pos.y - groundY) < 16;
      // afterburner flicker
      if (v.exhausts) for (const ex of v.exhausts) {
        ex.mesh.visible = true; const th = boost && thr >= 0 ? 1.25 : 0.42 + Math.max(0, thr) * 0.36;
        ex.mesh.scale.set(0.30, 0.30, 0.50 + th * 1.22 + rand(-0.1, 0.1));
        ex.mat.opacity = clamp(0.32 + th * 0.5, 0.2, 0.95);
        ex.mat.color.setHex(boost && thr >= 0 ? 0x9fdcff : 0xffb15c);
      }
      // --- missile warning + flares (KeyC) ---
      let lockWarn = false;
      const ewShield = !!(G.airWar && BP.AirWar && BP.AirWar.ewT > 0);
      for (const r of (G.rockets || [])) {
        if (r.alive === false || r.owner !== 'enemy' || !r.homing) continue;
        const dx0 = r.pos.x - v.pos.x, dy0 = r.pos.y - v.pos.y, dz0 = r.pos.z - v.pos.z;
        const wrD = (BP.AirWar && BP.AirWar.awacsLockWarnRadius) ? BP.AirWar.awacsLockWarnRadius() : ((BP.AirWar && BP.AirWar.awacsOnline && BP.AirWar.awacsOnline()) ? 132 : 95);
        if (dx0 * dx0 + dy0 * dy0 + dz0 * dz0 < wrD * wrD) { if (ewShield && (r.lostLock || r._ew)) continue; lockWarn = true; break; }
      }
      if (lockWarn && !v._prevLockWarn) { BP.toast && BP.toast('导弹告警！按 C 放干扰弹或大过载机动规避', 'danger', 2200); v.hudT = 0; }
      v._prevLockWarn = lockWarn; v.lockWarn = lockWarn;
      const popFlares = (auto, ai) => {
        if (v.flares > 0 && v.flareCd <= 0) {
          v.flares--; v.flareCd = 3.8 * (AD ? AD.flareCd : 1); v.flareT = 2.5; v.hudT = 0;
          if (G.stats) G.stats.heliFlares = (G.stats.heliFlares || 0) + 1;
          let broken = 0;
          for (const r of (G.rockets || [])) {
            if (r.owner === 'enemy' && r.homing) {
              const dd = Math.hypot(r.pos.x - v.pos.x, r.pos.y - v.pos.y, r.pos.z - v.pos.z);
              if (dd < 105 * (AD ? AD.flareRadius : 1)) { r.homing = false; r.lostLock = true; broken++; }
            }
          }
          try {
            FX.flash({ x: v.pos.x, y: v.pos.y - 0.3, z: v.pos.z }, 95, 0.2, 0xffc06a);
            FX.sparkBurst({ x: v.pos.x, y: v.pos.y - 0.4, z: v.pos.z }, { x: 0, y: 1, z: 0 }, 26, 0xffd27a, 13, 0.085, 2.6, 0.95, 0.8);
            AudioSys.enemyShot && AudioSys.enemyShot('ucav', 0, 2);
          } catch (e) { }
          BP.toast && BP.toast(`${ai ? 'AI 副驾驶 · ' : auto ? '自动防御 · ' : ''}${A.short} ${A.faction === 'east' ? '干扰弹' : '箔条/热焰弹'}发射 · 剩余 ×${v.flares}${broken ? ' · 已诱骗 ' + broken + ' 枚导弹' : ''}`, 'good', 2200);
          return true;
        } else if (!auto) {
          if (v.flareCd > 0) BP.toast && BP.toast(`干扰弹装填中 ${v.flareCd.toFixed(1)}s`, 'warn', 1100);
          else if (v.flares <= 0) BP.toast && BP.toast('干扰弹已耗尽 · 返回基地补给', 'warn', 1500);
        }
        return false;
      };
      if (Input.justKeys && Input.justKeys.has('KeyC') && v.justBoarded <= 0) popFlares(false);
      if (awMode && v._breakFlareReq) { v._breakFlareReq = false; if (lockWarn) popFlares(true); }
      if (awMode && v.autoDef && lockWarn && v.justBoarded <= 0 && v.flareCd <= 0 && v.flares > 0) popFlares(true);
      if (awMode && lockWarn && (v._aiFlareCd || 0) <= 0 && v.justBoarded <= 0 && v.flareCd <= 0 && v.flares > 0 && BP.AirDims && BP.AirDims.hasTrait(A, 'aiCopilot')) { if (popFlares(true, true)) v._aiFlareCd = 7.5; }
      // --- air target acquisition ---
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
      const lockTgt = pickAir(A.bvr.range, A.bvr.lock);
      v.lockTargetName = lockTgt ? lockTgt.displayName : '';
      // --- cannon (LMB) ---
      const GUN = A.gun;
      // --- v0.19/v0.20 air-combat sensors: target select, progressive BVR lock, auto-weapon, gun lead ---
      let wvrPrev = null;
      if (awMode) {
        const BVRc = A.bvr;
        const lockMod = (A.mods && A.mods.lockMul) || 1;
        const wetMul = (BP.AirWar && BP.AirWar.weatherBvrMul) ? BP.AirWar.weatherBvrMul() : 1;
        const bvrRangeEff = BVRc.range * wetMul * ((BP.AirWar && BP.AirWar.awacsBvrRangeMul) ? BP.AirWar.awacsBvrRangeMul() : 1);
        const manualHold = !!(Input.adsDown || Input.adsPressed);
        const manualTgt = (v.awManualTarget && v.awManualTarget.alive) ? v.awManualTarget : null;
        let lockTgt = null;
        if (manualTgt) { const md = Math.hypot(manualTgt.pos.x - v.pos.x, manualTgt.pos.y - v.pos.y, manualTgt.pos.z - v.pos.z); if (md <= bvrRangeEff) lockTgt = manualTgt; }
        if (!lockTgt) lockTgt = pickAir(bvrRangeEff, BVRc.lock);
        let hold = manualHold;
        if (v.autoWeapon) {
          if (!lockTgt) lockTgt = pickAir(bvrRangeEff * 0.95, -0.25);
          if (lockTgt) hold = true;
        }
        v.lockTargetName = (v.awLockTarget && v.awLockTarget.alive ? v.awLockTarget.displayName : '') || (lockTgt ? lockTgt.displayName : '');
        if (!hold) { v.awLockHold = false; v._awLockFired = false; v.awLockT = Math.max(0, (v.awLockT || 0) - dt * 3.2); }
        if (hold && BVRc) {
          if (lockTgt) {
            v.awLockHold = true;
            if (v.awLockTarget !== lockTgt) { v.awLockTarget = lockTgt; v.awLockT = 0; v._awLockFired = false; }
            const awT = lockTgt._aw || {};
            let dur = (0.46 + clamp((lockTgt.ac ? (lockTgt.ac.rcs || 0.5) : 0.5) * 0.42, 0, 0.3) + (awT.isAwacs ? 0.15 : 0) + (awT.ace ? 0.16 : 0) + (awT.boss ? 0.2 : 0) + (awT.evadeT > 0 ? 0.28 : 0)) * lockMod * ((lockTgt.ac && lockTgt.ac.mods && lockTgt.ac.mods.lockResistMul) || 1) * (AD ? AD.sensorLock : 1) * (tech ? tech.lockMul : 1);
            // v0.23 — systems-of-systems support: AWACS datalink (x0.90, x0.78 on AWACS-designated target) + alive wingman swarm sensor fusion (-3% each, up to -12%).
            if (BP.AirWar) { if (BP.AirWar.awacsLockMul) dur *= BP.AirWar.awacsLockMul(lockTgt); if (BP.AirWar.wingLinkLockMul) dur *= BP.AirWar.wingLinkLockMul(); }
            const deb = (BP.AirWar && BP.AirWar.lockDebuffT) || 0; if (deb > 0) dur *= 2;
            v.awLockDur = dur;
            v.awLockT = v._awLockFired ? dur : Math.min(dur, (v.awLockT || 0) + dt);
            const pctL = clamp(v.awLockT / dur, 0, 1);
            if (pctL > 0.05 && G.runTime - (v._awToneT || -99) > (pctL >= 1 ? 0.11 : 0.18)) {
              v._awToneT = G.runTime;
              try { AudioSys.tone && AudioSys.tone(pctL >= 1 ? 1260 : 480 + pctL * 620, pctL >= 1 ? 1260 : 480 + pctL * 620, pctL >= 1 ? 0.09 : 0.045, pctL >= 1 ? 0.055 : 0.035, 'square'); } catch (e) { }
            }
          } else {
            v.awLockHold = false; v.awLockTarget = null; v.awLockT = 0; v.awLockDur = 0.8; v._awLockFired = false;
            if (manualHold && G.runTime - (v._lockMsgT || -99) > 1.8) { v._lockMsgT = G.runTime; BP.toast && BP.toast(`${BVRc.name} 扫描中 · V/B 切目标，将准星对准 ${Math.round(bvrRangeEff)}m 内敌机并按住右键锁定`, 'info', 1600); }
          }
        }
        if (A.wvr) {
          const wm = (v.awManualTarget && v.awManualTarget.alive && Math.hypot(v.awManualTarget.pos.x - v.pos.x, v.awManualTarget.pos.y - v.pos.y, v.awManualTarget.pos.z - v.pos.z) <= A.wvr.range) ? v.awManualTarget : null;
          wvrPrev = wm || pickAir(A.wvr.range, A.wvr.lock);
        }
        v.awWvrTarget = wvrPrev;
        v.awLead = null;
        if (GUN) {
          const lt = (v.awLockTarget && v.awLockTarget.alive) ? v.awLockTarget : (lockTgt || wvrPrev || pickAir(560, 0.45));
          if (lt && lt.alive) {
            const dl = Math.hypot(lt.pos.x - v.pos.x, lt.pos.y - v.pos.y, lt.pos.z - v.pos.z);
            if (dl < 760 && dl > 6) {
              const tt0 = dl / (GUN.speed || 235);
              v.awLead = { tgt: lt, p: { x: lt.pos.x + (lt._vx || 0) * tt0, y: lt.pos.y + (lt._vy || 0) * tt0, z: lt.pos.z + (lt._vz || 0) * tt0 } };
            }
          }
        }
      } else { v.awLockHold = false; v.awLockTarget = null; v.awLockT = 0; v.awLockDur = 0.8; v.awWvrTarget = null; v.awLead = null; }
      if (GUN && Input.mouseDown && v.justBoarded <= 0 && v.reloadT <= 0) {
        if (v.ammo <= 0) { v.reloadT = 2.8; v.hudT = 0; BP.toast && BP.toast(`${GUN.name} 装填中…`, 'info', 1100); try { AudioSys.reload && AudioSys.reload(); } catch (e) { } }
        else if (v.fireCd <= 0) {
          v.fireCd = GUN.cd; v.ammo--; v.shots++;
          const spread = GUN.spread * spreadMod * (1 + (v.stabPenalty || 0) * 0.35);
          const dir2 = camDir(p.yaw + rand(-spread, spread), p.pitch + rand(-spread, spread)); const side = v.shots % 2 ? 1 : -1;
          const origin = { x: v.pos.x + dir2.x * 5.2 + cr.x * side * 0.72, y: v.pos.y + dir2.y * 5.2 + 0.02, z: v.pos.z + dir2.z * 5.2 + cr.z * side * 0.72 };
          const speed = GUN.speed;
          BP.Director.fireRocket(origin, { x: dir2.x * speed, y: dir2.y * speed, z: dir2.z * speed }, { kind: 'jetMG', light: true, owner: 'player', dmg: GUN.dmg, radius: 1.45, pen: 0.62, gravity: 0, speed, life: 1.35, extraDmg: 6, weapon: { name: `${A.short} ${GUN.name}`, pen: 0.62 } });
          FX.flash(origin, 18, 0.04, 0xffd08a);
          if (v.shots % 3 === 1) { try { AudioSys.shot('ar', 0, true); } catch (e) { } }
          // fixed recoil & stability model: each burst pitches nose up + slight lateral yaw wander, recovered by gun.recover
          const rec = GUN.recoil * (tech ? tech.gunRecoilMul : 1);
          v.recoilP = Math.min(0.09, (v.recoilP || 0) + rec);
          v.recoilY = clamp((v.recoilY || 0) + (v.shots % 2 ? 1 : -1) * rec * 0.45, -0.035, 0.035);
          v.stabPenalty = Math.min(1, (v.stabPenalty || 0) + rec * 15);
          p.pitch = clamp(p.pitch - rec * 0.65, -A.pitchLimit, A.pitchLimit); p.yaw += rec * 0.25 * (v.shots % 2 ? 1 : -1);
          p.shake = Math.min(1, p.shake + 0.012); v.hudT = 0;
          if (G.stats) G.stats.playerJetShots = (G.stats.playerJetShots || 0) + 1;
        }
      }
      // --- BVR missile (RMB): Air Supremacy 2.0 = hold RMB to build lock, auto-launch at 100% ---
      const BVR = A.bvr;
      const fireBvr = (tgt) => {
        if (!BVR || !tgt || v.secAmmo <= 0 || v.secondaryCd > 0 || v.justBoarded > 0) return false;
        v.secAmmo--; v.secondaryCd = BVR.cd * (AD ? AD.reload : 1) * (tech ? tech.reloadMul : 1); v.hudT = 0;
        const side = v.secAmmo % 2 ? 1 : -1;
        const origin = { x: v.pos.x + dir.x * 2.4 + cr.x * side * 2.15, y: v.pos.y - 0.16 + dir.y * 1.2, z: v.pos.z + dir.z * 2.4 + cr.z * side * 2.15 };
        const speed = BVR.speed;
        const g7 = !!(BP.AirWar && BP.AirWar.isAwacs7 && BP.AirWar.isAwacs7());
        BP.Director.fireRocket(origin, { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed }, { kind: 'pl15', owner: 'player', dmg: BVR.dmg, radius: BVR.radius, pen: 0.72, gravity: 0, speed, homing: true, target: tgt, turnRate: BVR.turn * (g7 ? 1.15 : 1), life: 11 + (g7 ? 1.2 : 0), vehicleMul: 1, dualPulse: !!BVR.dualPulse, flareResist: Math.min(0.9, (BVR.flareResist || 0) + (g7 ? 0.18 : 0)), awGuided: g7, weapon: { name: BVR.name, pen: 0.72, antiAir: true } });
        FX.flash(origin, 70, 0.09, 0xffb15c); FX.sparkBurst(origin, { x: -dir.x, y: -dir.y, z: -dir.z }, 6, 0xffd08a, 6, 0.05, 5, 0.35);
        try { AudioSys.enemyShot('ucav', 0, 4); } catch (e) { }
        p.shake = Math.min(1, p.shake + 0.20);
        BP.toast && BP.toast(`${BVR.name} 发射 → ${tgt.displayName}${BVR.dualPulse ? ' · 双脉冲' : ''}${(BVR.flareResist || 0) > 0 ? ' · 抗干扰 ' + Math.round((BVR.flareResist || 0) * 100) + '%' : ''}${g7 ? ' · A射B导' : ''}`, 'good', 2000);
        if (G.stats) G.stats.playerJetMissiles = (G.stats.playerJetMissiles || 0) + 1;
        return true;
      };
      // v0.20 — heavy ultra-long-range missile (E / auto at long range)
      const HVY = A.heavy || null;
      const fireHeavy = (tgt) => {
        if (!HVY || !tgt || v.heavyAmmo <= 0 || (v.heavyCd || 0) > 0 || v.justBoarded > 0) return false;
        v.heavyAmmo--; v.heavyCd = HVY.cd * (AD ? AD.reload : 1) * (tech ? tech.heavyReloadMul : 1); v.hudT = 0;
        const side = v.heavyAmmo % 2 ? 1 : -1;
        const origin = { x: v.pos.x + dir.x * 2.4 + cr.x * side * 2.15, y: v.pos.y - 0.16 + dir.y * 1.2, z: v.pos.z + dir.z * 2.4 + cr.z * side * 2.15 };
        const speed = HVY.speed;
        const g7 = !!(BP.AirWar && BP.AirWar.isAwacs7 && BP.AirWar.isAwacs7());
        BP.Director.fireRocket(origin, { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed }, { kind: 'pl15', owner: 'player', dmg: HVY.dmg, radius: HVY.radius, pen: 0.76, gravity: 0, speed, homing: true, target: tgt, turnRate: HVY.turn * (g7 ? 1.15 : 1), life: 14 + (g7 ? 1.2 : 0), vehicleMul: 1, dualPulse: !!HVY.dualPulse, flareResist: Math.min(0.9, (HVY.flareResist || 0) + (g7 ? 0.18 : 0)), awGuided: g7, weapon: { name: HVY.name, pen: 0.76, antiAir: true } });
        FX.flash(origin, 86, 0.1, 0xffc27a); FX.sparkBurst(origin, { x: -dir.x, y: -dir.y, z: -dir.z }, 8, 0xffd08a, 7, 0.05, 6, 0.4);
        try { AudioSys.enemyShot('ucav', 0, 5); } catch (e) { }
        p.shake = Math.min(1, p.shake + 0.28);
        BP.toast && BP.toast(`${HVY.name} 发射 → ${tgt.displayName}${HVY.dualPulse ? ' · 双脉冲' : ''}${(HVY.flareResist || 0) > 0 ? ' · 抗干扰 ' + Math.round((HVY.flareResist || 0) * 100) + '%' : ''}${g7 ? ' · A射B导' : ''}`, 'good', 2200);
        if (G.stats) G.stats.playerJetMissiles = (G.stats.playerJetMissiles || 0) + 1;
        return true;
      };
      if (awMode && HVY) {
        const heavyRangeEff = HVY.range * ((BP.AirWar && BP.AirWar.awacsBvrRangeMul) ? BP.AirWar.awacsBvrRangeMul() : 1);
        if (Input.justKeys && Input.justKeys.has('KeyE') && v.justBoarded <= 0) {
          Input.justKeys.delete('KeyE');
          if (v.heavyAmmo <= 0) { BP.toast && BP.toast(`${HVY.name} 已打光 · 按 F 返航整备`, 'warn', 1800); }
          else if ((v.heavyCd || 0) > 0) { BP.toast && BP.toast(`${HVY.name} 再装填 ${v.heavyCd.toFixed(1)}s`, 'warn', 1200); }
          else {
            let ht = null; const mt = (v.awManualTarget && v.awManualTarget.alive) ? v.awManualTarget : null;
            if (mt && Math.hypot(mt.pos.x - v.pos.x, mt.pos.y - v.pos.y, mt.pos.z - v.pos.z) <= heavyRangeEff) ht = mt;
            if (!ht) ht = pickAir(heavyRangeEff, 0.18);
            if (!ht) { BP.toast && BP.toast(`${HVY.name} 未锁定 · V/B 选目标，射程 ${Math.round(heavyRangeEff)}m`, 'info', 1600); }
            else fireHeavy(ht);
          }
        }
        if (v.autoWeapon && v.heavyAmmo > 0 && (v.heavyCd || 0) <= 0 && v.justBoarded <= 0) {
          const at = (v.awLockTarget && v.awLockTarget.alive) ? v.awLockTarget : ((v.awManualTarget && v.awManualTarget.alive) ? v.awManualTarget : null);
          if (at && v._heavyFor !== at) {
            const hd = Math.hypot(at.pos.x - v.pos.x, at.pos.y - v.pos.y, at.pos.z - v.pos.z);
            if (hd >= 280 && hd <= heavyRangeEff * 0.95) { if (fireHeavy(at)) v._heavyFor = at; }
          }
        }
      }
      if (BVR && awMode) {
        if (v.awLockHold && (v.awLockT || 0) >= (v.awLockDur || 0) - 1e-4 && !v._awLockFired && v.awLockTarget && v.awLockTarget.alive) {
          if (v.secondaryCd > 0) { /* launcher cooldown: keep the lock, fire as soon as ready */ }
          else if (v.secAmmo <= 0) { if (G.runTime - (v._lockMsgT || -99) > 1.8) { v._lockMsgT = G.runTime; BP.toast && BP.toast(`${BVR.name} 已打光 · 按 Q 使用近距弹，或按 F 返航整备`, 'warn', 1800); } v._awLockFired = true; }
          else if (fireBvr(v.awLockTarget)) { v._awLockFired = true; v.awLockT = 0; v.awLockHold = false; v.awLockTarget = null; }
        }
      } else if (BVR && Input.adsPressed && v.secondaryCd <= 0 && v.justBoarded <= 0) {
        const tgt = pickAir(BVR.range, BVR.lock);
        if (!tgt) {
          if (G.runTime - (v._lockMsgT || -99) > 1.4) { v._lockMsgT = G.runTime; BP.toast && BP.toast(`${BVR.name} 未锁定 · 将准星指向 ${BVR.range}m 内的敌机`, 'info', 1500); }
        } else if (v.secAmmo <= 0) {
          if (G.runTime - (v._lockMsgT || -99) > 1.4) { v._lockMsgT = G.runTime; BP.toast && BP.toast(`${BVR.name} 已打光 · 返回基地补给，或按 Q 使用近距弹`, 'warn', 1800); }
        } else fireBvr(tgt);
      }
      // --- WVR missile (Q / auto-weapon when close) ---
      const WVR = A.wvr;
      const fireWvr = (tgt) => {
        if (!WVR || !tgt || v.wvrAmmo <= 0 || (v.wvrCd || 0) > 0 || v.justBoarded > 0) return false;
        v.wvrAmmo--; v.wvrCd = WVR.cd * (AD ? AD.reload : 1) * (tech ? tech.reloadMul : 1); v.hudT = 0;
        const origin = { x: v.pos.x + dir.x * 2.0 + cr.x * 1.25, y: v.pos.y - 0.22 + dir.y * 1.0, z: v.pos.z + dir.z * 2.0 + cr.z * 1.25 };
        const speed = WVR.speed;
        const g7 = !!(BP.AirWar && BP.AirWar.isAwacs7 && BP.AirWar.isAwacs7());
        BP.Director.fireRocket(origin, { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed }, { kind: 'pl10', owner: 'player', dmg: WVR.dmg, radius: WVR.radius, pen: 0.68, gravity: 0, speed, homing: true, target: tgt, turnRate: WVR.turn * (g7 ? 1.12 : 1), life: 8.5 + (g7 ? 0.8 : 0), vehicleMul: 1, dualPulse: !!WVR.dualPulse, flareResist: Math.min(0.9, (WVR.flareResist || 0) + (g7 ? 0.18 : 0)), awGuided: g7, weapon: { name: WVR.name, pen: 0.68, antiAir: true } });
        FX.flash(origin, 58, 0.08, 0xffb15c);
        try { AudioSys.enemyShot('ucav', 0, 4); } catch (e) { }
        p.shake = Math.min(1, p.shake + 0.15);
        BP.toast && BP.toast(`${WVR.name} 发射 → ${tgt.displayName} · 红外近距锁定`, 'good', 2000);
        if (G.stats) G.stats.playerJetMissiles = (G.stats.playerJetMissiles || 0) + 1;
        return true;
      };
      if (WVR && Input.justKeys && Input.justKeys.has('KeyQ') && (v.wvrCd || 0) <= 0 && v.justBoarded <= 0) {
        Input.justKeys.delete('KeyQ');
        const mtW = (awMode && v.awManualTarget && v.awManualTarget.alive && Math.hypot(v.awManualTarget.pos.x - v.pos.x, v.awManualTarget.pos.y - v.pos.y, v.awManualTarget.pos.z - v.pos.z) <= WVR.range) ? v.awManualTarget : null;
        const tgt = mtW || pickAir(WVR.range, WVR.lock);
        if (!tgt) {
          if (G.runTime - (v._wvrMsgT || -99) > 1.3) { v._wvrMsgT = G.runTime; BP.toast && BP.toast(`${WVR.name} 未锁定 · 把敌机拉进 ${WVR.range}m 准星锥内`, 'info', 1500); }
        } else if (v.wvrAmmo <= 0) {
          BP.toast && BP.toast(`${WVR.name} 已打光 · 返回基地补给`, 'warn', 1800);
        } else fireWvr(tgt);
      }
      if (awMode && WVR && v.autoWeapon && v.wvrAmmo > 0 && (v.wvrCd || 0) <= 0 && v.justBoarded <= 0) {
        let wt = null, wd = 1e9;
        const mtW = (v.awManualTarget && v.awManualTarget.alive) ? v.awManualTarget : null;
        if (mtW) { wd = Math.hypot(mtW.pos.x - v.pos.x, mtW.pos.y - v.pos.y, mtW.pos.z - v.pos.z); if (wd <= WVR.range * 0.95) wt = mtW; }
        if (!wt) { wt = pickAir(WVR.range * 0.92, WVR.lock + 0.04); if (wt) wd = Math.hypot(wt.pos.x - v.pos.x, wt.pos.y - v.pos.y, wt.pos.z - v.pos.z); }
        if (wt && wd <= WVR.range * 0.9 && (v.secAmmo <= 0 || wd < 95 || (v.awLockT || 0) < (v.awLockDur || 1) * 0.45)) fireWvr(wt);
      }
      // --- v0.25 7th-gen high-energy laser (hold L): offensive beam / anti-missile burn / heat management ---
      v.laserOn = false;
      if (DEW && awMode) {
        const wantL = Input.down('KeyL') && v.justBoarded <= 0 && (v.laserLockout || 0) <= 0 && (v.laserHeat || 0) < 99.5 && !p.dead;
        if (wantL) {
          v.laserHeat = clamp((v.laserHeat || 0) + DEW.heatRate * dt, 0, 100);
          let tgtE = null, tgtM = null, minM = 1e9;
          for (const r of (G.rockets || [])) {
            if (r.alive === false || r.owner !== 'enemy' || !r.homing || r.life <= 0) continue;
            const dx = r.pos.x - v.pos.x, dy = r.pos.y - v.pos.y, dz = r.pos.z - v.pos.z; const dl = Math.hypot(dx, dy, dz);
            if (dl > DEW.range || dl < 1) continue;
            const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / dl;
            if (dot >= 0.80 && dl < 260 && dl < minM) { minM = dl; tgtM = r; }
          }
          if (!tgtM && awMode) {
            const mt = (v.awManualTarget && v.awManualTarget.alive) ? v.awManualTarget : null;
            const lt = (v.awLockTarget && v.awLockTarget.alive) ? v.awLockTarget : ((v.awWvrTarget && v.awWvrTarget.alive) ? v.awWvrTarget : null);
            for (const cand of [mt, lt]) {
              if (!cand) continue;
              const dx = cand.pos.x - v.pos.x, dy = cand.pos.y - v.pos.y, dz = cand.pos.z - v.pos.z; const dl = Math.hypot(dx, dy, dz);
              if (dl > 4 && dl <= DEW.range && (dx * dir.x + dy * dir.y + dz * dir.z) / dl >= (DEW.cone || 0.90) - 0.10) { tgtE = cand; break; }
            }
            if (!tgtE) tgtE = pickAir(DEW.range, DEW.cone || 0.90);
          }
          let hx = 0, hy = 0, hz = 0, hasHit = false;
          if (tgtM) {
            hx = tgtM.pos.x; hy = tgtM.pos.y; hz = tgtM.pos.z; hasHit = true;
            tgtM._laserT = (tgtM._laserT || 0) + dt * (DEW.missileMul || 2.2);
            if (tgtM._laserT >= 0.42) { tgtM.homing = false; tgtM.lostLock = true; tgtM._de = true; }
            if (G.runTime - (v._laserFxT || -99) > 0.07) { v._laserFxT = G.runTime; try { FX.flash({ x: hx, y: hy, z: hz }, 58, 0.07, 0x8ffcff); } catch (er) { } }
          } else if (tgtE) {
            hx = tgtE.pos.x; hy = tgtE.pos.y; hz = tgtE.pos.z; hasHit = true;
            const res = tgtE.takeDamage(DEW.dps * dt, 'chest', { weapon: { name: DEW.name, pen: 0.86, antiAir: true }, sourceType: 'player', source: p, dir: { x: dir.x, y: dir.y, z: dir.z } });
            if (res && res.dealt > 0) {
              v._laserDmgAcc = (v._laserDmgAcc || 0) + res.dealt;
              if (G.player && G.player.stats) G.player.stats.damage = (G.player.stats.damage || 0) + res.dealt;
              if (G.runTime - (v._laserNumT || -99) > 0.30) { v._laserNumT = G.runTime; try { FX.damageNumber && FX.damageNumber({ x: hx, y: hy + 1, z: hz }, v._laserDmgAcc, false, !!res.killed); } catch (er) { } v._laserDmgAcc = 0; }
            }
            if (G.runTime - (v._laserFxT || -99) > 0.07) { v._laserFxT = G.runTime; try { FX.sparkBurst({ x: hx, y: hy, z: hz }, { x: -dir.x, y: 0.3, z: -dir.z }, 4, 0x9ffcff, 3.4, 0.04, 7, 0.26); } catch (er) { } }
          }
          if (hasHit) {
            v.laserOn = true;
            const ox = v.pos.x + dir.x * 3.8, oy = v.pos.y + 0.25 + dir.y * 3.8, oz = v.pos.z + dir.z * 3.8;
            drawLaserBeam(true, ox, oy, oz, hx, hy, hz, 0x7ffcff);
            if (G.stats) G.stats.playerLaserT = (G.stats.playerLaserT || 0) + dt;
          } else hideLaserBeam();
          if (v.laserHeat >= 100) { v.laserHeat = 100; v.laserLockout = DEW.lockout || 2.2; hideLaserBeam(); v.laserOn = false; BP.toast && BP.toast(`${DEW.name} 过热 · 强制冷却 ${v.laserLockout.toFixed(1)}s`, 'warn', 1600); }
        } else {
          if ((v.laserLockout || 0) > 0 || v.laserHeat > 0) v.laserHeat = Math.max(0, (v.laserHeat || 0) - DEW.coolRate * dt);
          hideLaserBeam();
        }
      } else { hideLaserBeam(); if (DEW) v.laserHeat = Math.max(0, (v.laserHeat || 0) - DEW.coolRate * dt); }

      // --- chase / cockpit camera (bank-shifted, smoothed; T cycles chase / cockpit / zoom / wide) ---
      const cam = G.camera;
      const viewMode = v.camZoom || 0, cockpit = viewMode === 1;
      if (v.root) v.root.visible = !cockpit;
      if (cam) {
        const shakeK = (G.settings && G.settings.screenShake) != null ? G.settings.screenShake : 1;
        const sh = v.lockWarn ? 0.06 : 0; const sx2 = (Math.random() - 0.5) * sh * shakeK, sy2 = (Math.random() - 0.5) * sh * shakeK;
        const turbK = awMode && BP.AirWar && BP.AirWar.turbulence ? BP.AirWar.turbulence() : 0;
        const tb = G.runTime * 8.5, jx = Math.sin(tb) * 0.22 * turbK, jy = Math.cos(tb * 1.27) * 0.16 * turbK;
        if (cockpit) {
          const ex = v.pos.x + dir.x * 1.85 + cf.x * 0.35, ey = v.pos.y + 0.92 + Math.sin(p.pitch) * 0.2, ez = v.pos.z + dir.z * 1.85 + cf.z * 0.35;
          cam.position.set(ex + sx2 * 0.5 + jx, ey + sy2 * 0.5 + jy, ez);
          cam.up.set(-cr.x * Math.sin(v.roll || 0), Math.cos(v.roll || 0), -cr.z * Math.sin(v.roll || 0));
          cam.lookAt(ex + dir.x * 52, ey + dir.y * 52 - 0.38, ez + dir.z * 52);
          cam.fov = damp(cam.fov, (boost && thr >= 0 ? 90 : 82), 7, dt);
        } else {
          cam.position.set(v.pos.x - cf.x * 13.2 + cr.x * v.roll * 2.2 + sx2 + jx, v.pos.y + 4.1 - p.pitch * 2.8 + sy2 + jy, v.pos.z - cf.z * 13.2 + cr.z * v.roll * 2.2);
          cam.up.set(Math.sin(v.roll * 0.12), 1, 0);
          cam.lookAt(cam.position.x + dir.x * 48, cam.position.y + dir.y * 48 - 0.5, cam.position.z + dir.z * 48);
          cam.fov = damp(cam.fov, (boost && thr >= 0 ? 86 : 77) + ([0, 0, -22, 16][viewMode] || 0), 6, dt);
        }
        cam.updateProjectionMatrix();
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
      if (v.type === 'jet') {
        const A = v.aircraft || BP.AIRCRAFT.j20, st = v.airState || 'ground';
        const kmh = Math.round((v.speedCur || 0) * 3.6), alt = Math.max(0, Math.round(v.pos.y));
        const gun = A.gun || { name: '机炮', ammo: 0 }, bvr = A.bvr, wvr = A.wvr;
        const stab = Math.round(clamp(1 - (v.stabPenalty || 0), 0, 1) * 100);
        const gNow = (v.gLoad || 1), enPct = Math.round(clamp(v.energy == null ? 1 : v.energy, 0, 1.2) * 100);
        const stTxt = st === 'ground' ? `跑道/滑行道/停机坪 · W 油门滑跑(≥${Math.round(A.takeoff * 3.6)}km/h 自动抬轮) · A/D 转向 · B 牵引回南端起飞位` :
          st === 'landing' ? 'ILS 自动进近降落中 · 再按 F 取消' : st === 'rollout' ? '跑道减速滑行 → 跑道内 180° 掉头并整备…' :
            `W/S 油门 · Shift 加力 · A/D 急转 · Space 战术急转(${(v.breakCd || 0) > 0 ? (v.breakCd || 0).toFixed(1) + 's' : '就绪'}) · 右键锁定 · V/B 目标 · E 超远程弹 · N 反辐射弹 ×${v.armAmmo == null ? 3 : v.armAmmo} · X 蜂群齐射 · G 自动武器 · H 自动防御 · C 干扰 · Z 僚机ROE · T 视角 ${['追尾', '座舱', '望远', '广角'][v.camZoom || 0]} · M 战术地图${A.dew ? ` · [L] ${A.dew.name}` : ''} · 过载 ${gNow.toFixed(1)}G · 能量 ${enPct}% · 机炮后坐 ${((v.recoilP || 0) * 57.3).toFixed(1)}° · 稳定 ${stab}%`;
        const abP = Math.round((v.abFuel == null ? 1 : v.abFuel) * 100);
        txt = `<b>${A.name}</b> <span style="color:#9fb2b8;font-size:11px">${A.tag}</span> · 机体 <b style="color:#63e5ea">${hp}/${v.maxHp}</b> · <b>${kmh}km/h</b> · ${alt}m · <b style="color:${gNow > 7 ? '#ff8a76' : '#63e5ea'}">${gNow.toFixed(1)}G</b> · 能量 <b>${enPct}%</b> · 油门 ${Math.round((v.throttle || 0) * 100)}% · 加力 <b style="color:${abP < 25 ? '#ff8a76' : '#63e5ea'}">${abP}%</b><br>` +
          `${gun.name} <b style="color:#63e5ea">${v.reloadT > 0 ? '装填中' : v.ammo + '/' + gun.ammo}</b> · ${A.dew ? `<b style="color:${(v.laserLockout || 0) > 0 || (v.laserHeat || 0) >= 95 ? '#ff6a52' : '#7ffcff'}">[L] ${A.dew.name} ${(v.laserLockout || 0) > 0 ? '过热 ' + (v.laserLockout || 0).toFixed(1) + 's' : '热量 ' + Math.round(v.laserHeat || 0) + '%'}${v.laserOn ? ' · 灼烧中' : ''}</b> · ` : ''}${gun.name} <b style="color:#63e5ea">${v.reloadT > 0 ? '装填中' : v.ammo + '/' + gun.ammo}</b> · ${bvr.name} <b style="color:${v.secondaryCd > 0 ? '#9fb2b8' : '#f0ad2f'}">${v.secAmmo}${v.secondaryCd > 0 ? ' (' + v.secondaryCd.toFixed(1) + 's)' : ''}</b> · ${wvr.name} <b style="color:${(v.wvrCd || 0) > 0 ? '#9fb2b8' : '#f0ad2f'}">${v.wvrAmmo}${(v.wvrCd || 0) > 0 ? ' (' + (v.wvrCd || 0).toFixed(1) + 's)' : ''}</b> · ${A.heavy ? `${A.heavy.name} <b style="color:${(v.heavyCd || 0) > 0 ? '#9fb2b8' : '#f0ad2f'}">${v.heavyAmmo}${(v.heavyCd || 0) > 0 ? ' (' + (v.heavyCd || 0).toFixed(1) + 's)' : ''}</b> · ` : ''}<b style="color:${v.lockWarn ? '#ff6a52' : (v.flares > 0 ? '#f0ad2f' : '#9fb2b8')}">${v.lockWarn ? '⚠ 导弹告警 · ' : ''}干扰弹 ×${v.flares}</b> · <b style="color:${(v.armCd || 0) > 0 ? '#9fb2b8' : '#ffb45a'}">[N] 反辐射弹 ×${v.armAmmo == null ? 3 : v.armAmmo}${(v.armCd || 0) > 0 ? ' (' + (v.armCd || 0).toFixed(1) + 's)' : ''}</b> · <b style="color:${v.autoWeapon ? '#63ff9a' : '#9fb2b8'}">[G] 自动武器 ${v.autoWeapon ? 'ON' : 'OFF'}</b> · <b style="color:${v.autoDef ? '#63ff9a' : '#9fb2b8'}">[H] 自动防御 ${v.autoDef ? 'ON' : 'OFF'}</b> · 视角 ${['追尾标准', '座舱', '追尾望远', '追尾广角'][v.camZoom || 0]}${v.lockTargetName ? ` · <b style="color:${v.awLockHold ? '#63ff9a' : '#f0ad2f'}">${v.awLockHold ? '锁定 ' + Math.round(clamp((v.awLockT || 0) / (v.awLockDur || 0.6), 0, 1) * 100) + '% ' : '瞄准 '}${v.lockTargetName}</b>` : ''}<br><span style="color:#9fb2b8;font-size:11px">${stTxt} · F ${st === 'air' ? '降落引导' : st === 'landing' ? '取消降落' : '离机'}</span>`;
        if (G.airWar && BP.AirWar && BP.AirWar.active && BP.AirWar.hudExtra) { try { txt += '<br>' + BP.AirWar.hudExtra(v, p); } catch (e) { } }
      }
      else if (v.type === 'tank') txt = `M1「铁砧」主战坦克 · 车体 <b style="color:#63e5ea">${hp}/${v.maxHp}</b> · ${v.fireCd > 0 ? `125mm 主炮装填 ${v.fireCd.toFixed(1)}s` : '<b style="color:#f0ad2f">125mm 主炮就绪</b>'} &nbsp;·&nbsp; W/S 行驶 · A/D 转向 · 左键 主炮 · 右键 瞄准 · F 下车`;
      else if (v.type === 'heli') txt = `${v.name} · 机体 <b style="color:#63e5ea">${hp}/${v.maxHp}</b> · 30mm 机炮 <b style="color:#63e5ea">${v.reloadT > 0 ? '装填中' : v.ammo + '/350'}</b> · 火箭 <b style="color:${v.secondaryCd > 0 ? '#9fb2b8' : '#f0ad2f'}">${v.secondaryCd > 0 ? v.secondaryCd.toFixed(1) + 's' : '就绪'}</b> · <b style="color:${v.lockWarn ? '#ff6a52' : (v.flares > 0 ? '#f0ad2f' : '#9fb2b8')}">${v.lockWarn ? '⚠ 导弹告警 · ' : ''}C 热诱弹 ×${v.flares}${v.flareCd > 0 ? ' (' + v.flareCd.toFixed(1) + 's)' : ''}</b> &nbsp;·&nbsp; W/S/A/D 机动 · 空格升 / Ctrl 降 · 左键机炮 · 右键火箭 · C 热诱弹 · F 降落`;
      else txt = `「海燕」巡逻快艇 · 艇体 <b style="color:#63e5ea">${hp}/${v.maxHp}</b> · 甲板炮 <b style="color:#63e5ea">${v.reloadT > 0 ? '装填中' : v.ammo + '/520'}</b> · 76mm <b style="color:${v.secondaryCd > 0 ? '#9fb2b8' : '#f0ad2f'}">${v.secondaryCd > 0 ? v.secondaryCd.toFixed(1) + 's' : '就绪'}</b> &nbsp;·&nbsp; 鼠标航向 · W 加速 · 左键甲板炮 · 右键 76mm 舰炮 · F 靠泊离艇`;
      this.hudEl.innerHTML = txt;
    }
  };

  BP.VehicleSys = VehicleSys;
})();