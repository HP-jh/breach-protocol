/* ==========================================================================
   06_ai.js  Enemies, two-phase boss, AI squadmates, pickups, grenades, Director
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { THREE, clamp, lerp, damp, rand, randInt, choose, gauss, angleLerp, dist2D, G, FX, AudioSys } = BP;

  const GEO_BOX = new THREE.BoxGeometry(1, 1, 1);
  const GEO_SPH = new THREE.SphereGeometry(1, 12, 9);
  const GEO_CYL = new THREE.CylinderGeometry(1, 1, 1, 10);
  const GEO_CONE = new THREE.ConeGeometry(1, 1, 10);
  const sp_lightKind = (k) => k === 'heliMG' || k === 'boatMG' || k === 'jetMG';
  const GEO_SHADOW = new THREE.CircleGeometry(1, 18);
  const matCache = new Map();
  function cMat(color, metal = 0.3, rough = 0.72, emissive = 0x000000, ei = 0) {
    const k = `${color}_${metal}_${rough}_${emissive}_${ei}`;
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive, emissiveIntensity: ei }));
    return matCache.get(k);
  }
  const GEO_MAT = { shadow: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }) };

  const ENEMY_TYPES = {
    rifleman: { key: 'rifleman', name: '步枪兵', hp: 95, armor: 0.14, speed: 3.25, radius: 0.42, view: 43, fov: 2.15, dmg: 9, rpm: 420, burst: [3, 5], pause: [1.15, 1.85], spread: 2.7, range: 34, pref: [15, 26], score: 100, gun: 'rifle', call: true },
    assault: { key: 'assault', name: '突击兵', hp: 82, armor: 0.08, speed: 4.55, radius: 0.4, view: 40, fov: 2.3, dmg: 7, rpm: 740, burst: [5, 8], pause: [0.95, 1.55], spread: 3.7, range: 27, pref: [7, 14], score: 120, gun: 'smg', call: true },
    sniper: { key: 'sniper', name: '狙击手', hp: 78, armor: 0.05, speed: 2.75, radius: 0.42, view: 68, fov: 1.75, dmg: 50, rpm: 28, burst: [1, 1], pause: [2.4, 3.3], spread: 0.35, range: 64, pref: [28, 44], score: 150, gun: 'sniper', laser: true },
    drone: { key: 'drone', name: '侦察无人机', hp: 46, armor: 0.06, speed: 4.4, radius: 0.52, view: 38, fov: 2.9, dmg: 5, rpm: 470, burst: [4, 7], pause: [0.9, 1.5], spread: 4.2, range: 22, pref: [7, 14], score: 80, gun: 'drone', fly: true },
    heavy: { key: 'heavy', name: '重装兵', hp: 215, armor: 0.42, speed: 2.15, radius: 0.52, view: 41, fov: 2.25, dmg: 8, rpm: 620, burst: [10, 15], pause: [1.25, 1.95], spread: 4.1, range: 31, pref: [11, 20], score: 200, gun: 'lmg', noRetreat: true },
    insurgent: { key: 'insurgent', name: '「蝮蛇」武装分子', hp: 85, armor: 0.08, speed: 3.6, radius: 0.42, view: 42, fov: 2.2, dmg: 8, rpm: 520, burst: [3, 6], pause: [0.9, 1.5], spread: 3.4, range: 28, pref: [8, 17], score: 130, gun: 'smg', call: true },
    warlord: { key: 'warlord', name: '头目「蝮蛇」', hp: 500, armor: 0.22, speed: 2.9, radius: 0.5, view: 56, fov: 2.5, dmg: 13, rpm: 500, burst: [5, 8], pause: [0.9, 1.4], spread: 2.6, range: 36, pref: [12, 26], score: 550, gun: 'lmg', scale: 1.14, elite: true, noRetreat: true },
    hvt: { key: 'hvt', name: '情报官「灰鹭」', hp: 240, armor: 0.2, speed: 3.35, radius: 0.44, view: 48, fov: 2.25, dmg: 12, rpm: 480, burst: [3, 5], pause: [0.95, 1.5], spread: 2.1, range: 38, pref: [12, 24], score: 300, gun: 'rifle', scale: 1.05, elite: true },
    boss: { key: 'boss', name: '典狱长 WARDEN-09', hp: 1120, armor: 0.32, speed: 2.35, radius: 0.7, view: 60, fov: 2.9, dmg: 11, rpm: 560, burst: [6, 10], pause: [0.95, 1.45], spread: 2.5, range: 38, pref: [11, 28], score: 1000, gun: 'boss', scale: 1.32, boss: true, noRetreat: true },
    tank: { key: 'tank', name: '「铁砧」主战坦克', hp: 1560, armor: 0.62, speed: 3.15, radius: 2.5, view: 66, fov: 2.9, dmg: 40, rpm: 36, burst: [1, 1], pause: [2.9, 3.9], spread: 0.55, range: 56, pref: [18, 34], score: 520, gun: 'tank', vehicle: true, armorClass: 'vehicle', noRetreat: true },
    ucav: { key: 'ucav', name: '「鹞鹰」察打无人机', hp: 360, armor: 0.24, speed: 12, radius: 1.6, view: 72, fov: 3.1, dmg: 36, rpm: 26, burst: [1, 1], pause: [4.8, 6.8], spread: 0.45, range: 58, pref: [22, 36], score: 360, gun: 'ucav', fly: true, ucav: true, armorClass: 'air' },
    loiter: { key: 'loiter', name: '「蜂群」巡飞弹', hp: 30, armor: 0.02, speed: 8.4, radius: 0.6, view: 44, fov: 3.2, dmg: 24, rpm: 18, burst: [1, 1], pause: [9, 9], spread: 0.5, range: 30, pref: [9, 28], score: 60, gun: 'drone', fly: true, kamikaze: true, armorClass: 'air' },
    // v5: air & naval combat units
    heli: { key: 'heli', name: '「秃鹫」武装直升机', hp: 270, armor: 0.24, speed: 16, radius: 3.0, view: 88, fov: 3.2, dmg: 5, rpm: 360, burst: [4, 5], pause: [2.2, 3.2], spread: 3.0, range: 78, pref: [20, 44], score: 430, gun: 'heli', fly: true, heli: true, armorClass: 'air', noRetreat: true },
    jet: { key: 'jet', name: '「海东青」攻击机', hp: 220, armor: 0.16, speed: 32, radius: 3.2, view: 110, fov: 3.3, dmg: 28, rpm: 20, burst: [1, 1], pause: [9.0, 12.0], spread: 3.2, range: 92, pref: [30, 60], score: 470, gun: 'jet', fly: true, jet: true, armorClass: 'air', noRetreat: true },
    // v0.9 stealth fighter for the finale / open-world air war
    stealthJet: { key: 'stealthJet', name: 'F-35A「魅影」隐身战机', hp: 340, armor: 0.24, speed: 46, radius: 3.2, view: 150, fov: 3.5, dmg: 30, rpm: 20, burst: [1, 1], pause: [11.0, 14.0], spread: 3.0, range: 130, pref: [34, 70], score: 680, gun: 'jet', fly: true, jet: true, stealth: true, armorClass: 'air', noRetreat: true },
    boat: { key: 'boat', name: '「水蛭」突击快艇', hp: 340, armor: 0.34, speed: 11.5, radius: 2.6, view: 82, fov: 3.0, dmg: 18, rpm: 42, burst: [1, 1], pause: [2.4, 3.4], spread: 2.2, range: 84, pref: [24, 52], score: 390, gun: 'boat', boat: true, armorClass: 'boat', noRetreat: true }
  };
  const STYLES = {
    rifleman: { cloth: 0x33454e, armor: 0x1c282e, accent: 0x5ba9b4, visor: 0x77e6ff, gunAccent: 0x5ba9b4 },
    assault: { cloth: 0x4a332c, armor: 0x291d19, accent: 0xe7773f, visor: 0xff8b4c, gunAccent: 0xe7773f },
    sniper: { cloth: 0x2c3a2c, armor: 0x19241b, accent: 0x8fa36c, visor: 0xc9ef92, gunAccent: 0x8fa36c },
    heavy: { cloth: 0x303436, armor: 0x161a1c, accent: 0xe4a434, visor: 0xffc457, gunAccent: 0xe4a434 },
    insurgent: { cloth: 0x3a3c2a, armor: 0x241d16, accent: 0x9b7b3c, visor: 0xd7b06a, gunAccent: 0x9b7b3c },
    warlord: { cloth: 0x2a211d, armor: 0x171210, accent: 0xc8442e, visor: 0xff7a4d, gunAccent: 0xd0553a },

    hvt: { cloth: 0x403a2d, armor: 0x242017, accent: 0xf0bd45, visor: 0xffd66b, gunAccent: 0xf0bd45 },
    boss: { cloth: 0x2e2220, armor: 0x131415, accent: 0xff5c33, visor: 0xff6b3d, gunAccent: 0xff5c33 },
    ally: { cloth: 0x2c4652, armor: 0x16272f, accent: 0x54dfe5, visor: 0x86f3f5, gunAccent: 0x54dfe5 },
    tank: { cloth: 0x3a4634, armor: 0x1d251b, accent: 0xd08d3a, visor: 0xffc457, gunAccent: 0xd99a3f },
    ucav: { cloth: 0x2a3034, armor: 0x151a1e, accent: 0xff7a3c, visor: 0xff9b54, gunAccent: 0xff7a3c },
    loiter: { cloth: 0x2a2320, armor: 0x171311, accent: 0xff5c33, visor: 0xff6b3d, gunAccent: 0xff5c33 },
    heli: { cloth: 0x333b3a, armor: 0x151b1c, accent: 0xd87035, visor: 0xff8f4d, gunAccent: 0xd87035 },
    jet: { cloth: 0x2e383d, armor: 0x121a1e, accent: 0xd85535, visor: 0xff7a4d, gunAccent: 0xd85535 },
    stealthJet: { cloth: 0x242c31, armor: 0x0b1013, accent: 0xff7d45, visor: 0xff9257, gunAccent: 0xff7d45, stealth: true },
    boat: { cloth: 0x2f3b40, armor: 0x131a1e, accent: 0xe1963d, visor: 0xffb35e, gunAccent: 0xe1963d }
  };

  function part(parent, geo, mat, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
  }
  function makeShadow(radius) {
    const m = new THREE.Mesh(GEO_SHADOW, GEO_MAT.shadow); m.rotation.x = -Math.PI / 2; m.scale.setScalar(radius); m.renderOrder = 1; return m;
  }

  const EMPTY_SET = new Set();
  // v6 perf: batch static humanoid body details by material (cuts ~10 draw calls per soldier).
  function mergeBodyDetails(body, skip) {
    const buckets = new Map();
    for (const o of body.children.slice()) {
      if (!o.isMesh || skip.has(o) || o.userData.noMerge) continue;
      let list = buckets.get(o.material); if (!list) buckets.set(o.material, list = []); list.push(o);
    }
    for (const [mat, list] of buckets) {
      if (list.length < 2) continue;
      let total = 0;
      for (const o of list) { o.updateMatrix(); const g = o.geometry; total += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
      let vOff = 0; const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), nm = new THREE.Matrix3();
      for (const o of list) {
        const g = o.geometry, pAttr = g.attributes.position, nAttr = g.attributes.normal, uAttr = g.attributes.uv, idx = g.index;
        nm.getNormalMatrix(o.matrix); const count = idx ? idx.count : pAttr.count;
        for (let i = 0; i < count; i++) {
          const vi = idx ? idx.getX(i) : i; const k = vOff + i;
          v3.fromBufferAttribute(pAttr, vi).applyMatrix4(o.matrix); pos[k * 3] = v3.x; pos[k * 3 + 1] = v3.y; pos[k * 3 + 2] = v3.z;
          n3.fromBufferAttribute(nAttr, vi).applyMatrix3(nm).normalize(); nor[k * 3] = n3.x; nor[k * 3 + 1] = n3.y; nor[k * 3 + 2] = n3.z;
          if (uAttr) { uv[k * 2] = uAttr.getX(vi); uv[k * 2 + 1] = uAttr.getY(vi); }
        }
        vOff += count;
      }
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); mg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); mg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      mg.computeBoundingSphere();
      body.add(new THREE.Mesh(mg, mat));
      for (const o of list) body.remove(o);
    }
  }

  // Procedural humanoid (low-poly, readable silhouettes per class)
  function createHumanoid(styleKey, gunKind, opts = {}) {
    const st = STYLES[styleKey] || STYLES.rifleman;
    const cloth = cMat(st.cloth, 0.12, 0.86), armor = cMat(st.armor, 0.42, 0.52), accent = cMat(st.accent, 0.4, 0.42, st.accent, 0.12);
    const dark = cMat(0x111619, 0.3, 0.7), visor = new THREE.MeshBasicMaterial({ color: st.visor, toneMapped: false, fog: true });
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    // --- legs ---
    const legL = new THREE.Group(); legL.position.set(-0.16, 0.9, 0); body.add(legL);
    const legR = new THREE.Group(); legR.position.set(0.16, 0.9, 0); body.add(legR);
    const legMeshL = part(legL, GEO_BOX, cloth, 0.21, 0.78, 0.23, 0, -0.40, 0);
    part(legL, GEO_BOX, dark, 0.24, 0.18, 0.34, 0, -0.82, 0.06);
    const legMeshR = part(legR, GEO_BOX, cloth, 0.21, 0.78, 0.23, 0, -0.40, 0);
    part(legR, GEO_BOX, dark, 0.24, 0.18, 0.34, 0, -0.82, 0.06);
    // --- torso ---
    const torso = part(body, GEO_BOX, cloth, 0.56, 0.68, 0.32, 0, 1.2, 0);
    const vest = part(body, GEO_BOX, armor, 0.64, 0.47, 0.41, 0, 1.26, 0.01);
    part(body, GEO_BOX, accent, 0.1, 0.36, 0.03, -0.2, 1.25, 0.22); part(body, GEO_BOX, armor, 0.2, 0.16, 0.07, 0.18, 1.18, 0.22);
    part(body, GEO_BOX, armor, 0.5, 0.16, 0.36, 0, 0.9, 0);
    // --- head ---
    const head = part(body, GEO_SPH, armor, 0.19, 0.21, 0.19, 0, 1.77, 0);
    part(body, GEO_BOX, visor, 0.24, 0.07, 0.05, 0, 1.79, 0.165);
    const helmet = part(body, GEO_SPH, armor, 0.25, 0.16, 0.27, 0, 1.88, -0.015);
    part(body, GEO_BOX, cloth, 0.31, 0.3, 0.13, 0, 1.62, -0.2);
    // style extras
    let core = null;
    if (styleKey === 'sniper') { part(body, GEO_CONE, cloth, 0.35, 0.4, 0.37, 0, 1.95, -0.1, -0.12); part(body, GEO_BOX, cloth, 0.32, 0.72, 0.08, 0, 1.35, -0.27, 0.08); }
    if (styleKey === 'heavy') {
      part(body, GEO_BOX, armor, 0.3, 0.22, 0.38, -0.45, 1.55, 0); part(body, GEO_BOX, armor, 0.3, 0.22, 0.38, 0.45, 1.55, 0);
      part(body, GEO_BOX, accent, 0.08, 0.3, 0.03, 0.27, 1.58, 0.2); part(body, GEO_BOX, armor, 0.58, 0.6, 0.18, 0, 1.32, -0.28);
      part(body, GEO_BOX, armor, 0.3, 0.16, 0.08, 0, 1.67, 0.17);
    }
    if (styleKey === 'hvt') { part(body, GEO_BOX, accent, 0.36, 0.09, 0.38, 0, 1.95, 0.02); part(body, GEO_BOX, accent, 0.13, 0.08, 0.03, 0.23, 1.46, 0.2); }
    if (styleKey === 'ally') { part(body, GEO_BOX, accent, 0.08, 0.32, 0.03, -0.16, 1.6, 0.2); part(body, GEO_BOX, accent, 0.08, 0.32, 0.03, 0.16, 1.6, 0.2); }
    // --- arms + gun ---
    const armL = new THREE.Group(); armL.position.set(-0.4, 1.46, 0); body.add(armL);
    const armMeshL = part(armL, GEO_BOX, cloth, 0.18, 0.54, 0.19, 0, -0.21, 0.1, -0.95);
    const armR = new THREE.Group(); armR.position.set(0.4, 1.46, 0); body.add(armR);
    const armMeshR = part(armR, GEO_BOX, cloth, 0.18, 0.54, 0.19, 0, -0.21, 0.11, -1.02);
    const gun = BP.buildPropGun(opts.gunOverride || gunKind, st.gunAccent || st.accent); gun.position.set(0.2, 1.28, 0.28); gun.rotation.set(0.02, 0, 0.08); body.add(gun);
    mergeBodyDetails(gun, EMPTY_SET);
    if (styleKey === 'boss') {
      // shoulder pauldrons, back reactor, chest core
      part(body, GEO_SPH, armor, 0.3, 0.22, 0.34, -0.49, 1.55, 0); part(body, GEO_SPH, armor, 0.3, 0.22, 0.34, 0.49, 1.55, 0);
      part(body, GEO_CONE, accent, 0.12, 0.36, 0.12, -0.54, 1.82, 0, 0, 0, 0.35); part(body, GEO_CONE, accent, 0.12, 0.36, 0.12, 0.54, 1.82, 0, 0, 0, -0.35);
      part(body, GEO_BOX, armor, 0.7, 0.78, 0.24, 0, 1.38, -0.32);
      part(body, GEO_BOX, accent, 0.12, 0.62, 0.12, -0.28, 1.6, -0.46); part(body, GEO_BOX, accent, 0.12, 0.62, 0.12, 0.28, 1.6, -0.46);
      core = part(body, GEO_SPH, new THREE.MeshBasicMaterial({ color: 0xff8a3d, toneMapped: false }), 0.13, 0.13, 0.07, 0, 1.34, 0.225);
      part(body, GEO_BOX, dark, 0.78, 0.13, 0.09, 0, 1.68, 0.19);
    }
    // shadow + back unit
    const shadow = makeShadow(opts.shadowRadius || 0.52); shadow.position.y = 0.035; root.add(shadow);
    part(body, GEO_BOX, dark, 0.34, 0.4, 0.13, 0, 1.34, -0.24);
    // v6 perf: merge ALL static body parts (incl. torso/vest/head — humanoids use analytic hit proxies) into 1 mesh per material
    if (core) mergeBodyDetails(body, new Set([core])); else mergeBodyDetails(body, EMPTY_SET);
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return { root, body, legL, legR, armL, armR, gun, head, torso, vest, legMeshL, legMeshR, armMeshL, armMeshR, core, shadow, headMesh: head };
  }

  function createDroneMesh(st) {
    const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
    const armor = cMat(st.armor, 0.55, 0.4), accent = cMat(st.accent, 0.5, 0.35, st.accent, 0.25), dark = cMat(0x101416, 0.4, 0.5);
    const eye = new THREE.MeshBasicMaterial({ color: st.visor, toneMapped: false });
    const main = part(body, GEO_SPH, armor, 0.48, 0.24, 0.58, 0, 0, 0);
    part(body, GEO_SPH, accent, 0.3, 0.14, 0.38, 0, 0.12, -0.02);
    part(body, GEO_BOX, dark, 0.18, 0.12, 0.05, 0, 0.02, 0.55);
    part(body, GEO_SPH, eye, 0.055, 0.055, 0.03, 0, 0.02, 0.58);
    part(body, GEO_BOX, dark, 0.95, 0.055, 0.075, 0, 0.05, 0); part(body, GEO_BOX, dark, 0.075, 0.055, 0.95, 0, 0.05, 0);
    const rotors = [];
    [[-0.48, 0.0, -0.48], [0.48, 0.0, -0.48], [-0.48, 0.0, 0.48], [0.48, 0.0, 0.48]].forEach(([x, y, z]) => {
      part(body, GEO_CYL, dark, 0.09, 0.16, 0.09, x, y + 0.1, z);
      const rot = part(body, GEO_CYL, accent, 0.34, 0.018, 0.34, x, y + 0.2, z); rot.userData.rotor = true; rotors.push(rot);
      part(body, GEO_CYL, cMat(0x233136, 0.5, 0.3), 0.27, 0.018, 0.27, x, y + 0.17, z);
    });
    // gun pods
    part(body, GEO_CYL, dark, 0.055, 0.5, 0.055, -0.34, -0.15, 0.3, Math.PI / 2, 0, 0); part(body, GEO_CYL, dark, 0.055, 0.5, 0.055, 0.34, -0.15, 0.3, Math.PI / 2, 0, 0);
    return { root, body, hitMeshes: [main], rotors };
  }

  function createTankMesh(st) {
    // v0.15 写实化主战坦克（ZTZ-99A 风格三代谢尔）：楔形炮塔、倾斜首上装甲、侧裙板、爆反模块、炮塔尾舱与热像仪
    const root = new THREE.Group(); const hullG = new THREE.Group(); root.add(hullG);
    const armor = cMat(st.armor, 0.62, 0.46), cloth = cMat(st.cloth, 0.42, 0.66), dark = cMat(0x0e1110, 0.35, 0.72), steel = cMat(0x4b5348, 0.78, 0.36);
    const accent = cMat(st.accent, 0.4, 0.4, st.accent, 0.16); const glow = new THREE.MeshBasicMaterial({ color: st.visor, toneMapped: false });
    // ---- 车体：承载式底盘 + 倾斜装甲 ----
    const lower = part(hullG, GEO_BOX, cloth, 3.05, 0.62, 5.25, 0, 0.88, 0);
    const glacis = part(hullG, GEO_BOX, armor, 2.95, 0.22, 2.0, 0, 1.34, 1.92, -0.58, 0, 0);           // 大倾角首上装甲
    part(hullG, GEO_BOX, armor, 2.85, 0.2, 0.86, 0, 1.06, 2.9, -0.95, 0, 0);                              // 首下迎弹板
    part(hullG, GEO_BOX, dark, 2.6, 0.12, 0.22, 0, 0.72, 3.12);                                           // 推土铲/下挂
    part(hullG, GEO_BOX, armor, 2.9, 0.24, 1.35, 0, 1.34, -1.95, 0.08, 0, 0);                             // 发动机顶甲板
    const rear = part(hullG, GEO_BOX, dark, 2.35, 0.13, 0.95, 0, 1.48, -2.22);                            // 引擎格栅（弱点）
    for (let i = 0; i < 5; i++) { part(hullG, GEO_BOX, steel, 2.2, 0.035, 0.09, 0, 1.56, -2.55 + i * 0.18); }
    for (let i = 0; i < 4; i++) { part(hullG, GEO_BOX, armor, 0.52, 0.1, 0.4, -1.08 + i * 0.72, 1.58, -1.28); } // 动力舱盖板
    // 首上爆反模块（两块楔形）
    for (const sx of [-1, 1]) {
      part(hullG, GEO_BOX, cloth, 1.28, 0.12, 0.5, sx * 0.76, 1.52, 1.58, -0.58, 0, 0);
      part(hullG, GEO_BOX, armor, 1.28, 0.06, 0.5, sx * 0.76, 1.585, 1.6, -0.58, 0, 0);
    }
    // 车侧裙板 + 负重轮 + 履带
    const wheels = [];
    for (const sx of [-1.48, 1.48]) {
      part(hullG, GEO_BOX, dark, 0.64, 0.78, 5.85, sx, 0.6, -0.02);                                      // 履带
      for (let i = 0; i < 7; i++) { part(hullG, GEO_BOX, armor, 0.2, 0.46, 0.72, sx * 1.82, 0.82, -2.4 + i * 0.78); } // 侧裙板段
      for (let i = 0; i < 6; i++) { const wh = part(hullG, GEO_CYL, steel, 0.31, 0.16, 0.31, sx * 1.48, 0.54, -2.15 + i * 0.86, 0, 0, Math.PI / 2); wheels.push(wh); part(hullG, GEO_CYL, dark, 0.12, 0.19, 0.12, sx * 1.48, 0.54, -2.15 + i * 0.86, 0, 0, Math.PI / 2); }
      part(hullG, GEO_CYL, steel, 0.25, 0.15, 0.25, sx * 1.48, 0.68, 2.58, 0, 0, Math.PI / 2);           // 诱导轮
      part(hullG, GEO_CYL, dark, 0.22, 0.16, 0.22, sx * 1.48, 0.7, -2.62, 0, 0, Math.PI / 2);             // 主动轮
      part(hullG, GEO_BOX, accent, 0.66, 0.12, 0.9, sx * 1.5, 1.1, 1.1);                                   // 敌我识别条
      part(hullG, GEO_BOX, armor, 0.2, 0.2, 0.45, sx * 1.5, 0.95, 2.75, 0.2, 0, 0);                        // 前挡泥板
    }
    // 车体前灯组 + 拖钩
    for (const sx of [-1, 1]) {
      part(hullG, GEO_BOX, armor, 0.4, 0.16, 0.1, sx * 0.95, 1.08, 3.26); part(hullG, GEO_SPH, new THREE.MeshBasicMaterial({ color: 0xfff1c9, toneMapped: false }), 0.11, 0.09, 0.05, sx * 0.95, 1.1, 3.33);
      part(hullG, GEO_BOX, dark, 0.12, 0.16, 0.22, sx * 0.8, 0.78, 3.3);
    }
    // ---- 炮塔：楔形正面 + 尾舱 + 观瞄 + 爆反 ----
    const turret = new THREE.Group(); turret.position.set(0, 1.62, -0.2); hullG.add(turret);
    const turretMesh = part(turret, GEO_BOX, armor, 2.1, 0.5, 2.35, 0, 0.12, -0.08);                     // 炮塔主体
    // 楔形正面装甲（左右颊）
    for (const sx of [-1, 1]) {
      part(turret, GEO_BOX, armor, 0.86, 0.46, 1.15, sx * 0.82, 0.14, 1.02, 0, sx * -0.42, 0);
      for (let i = 0; i < 3; i++) part(turret, GEO_BOX, cloth, 0.32, 0.3, 0.24, sx * (0.48 + i * 0.26), 0.15, 1.3 - i * 0.2, 0, sx * -0.42, 0); // 楔形爆反
      part(turret, GEO_BOX, armor, 0.26, 0.44, 2.0, sx * 1.02, 0.1, -0.25);                                // 炮塔侧装甲
      for (let i = 0; i < 4; i++) part(turret, GEO_BOX, cloth, 0.14, 0.36, 0.4, sx * 1.18, 0.1, -0.9 + i * 0.46); // 侧爆反块
      // 烟雾弹发射器（每组 4 管，向后倾斜）
      for (let i = 0; i < 4; i++) part(turret, GEO_CYL, dark, 0.055, 0.22, 0.055, sx * (0.98 + i * 0.055), 0.34, 0.66, 0.55, 0, sx * 0.28);
      // 激光告警接收器
      part(turret, GEO_BOX, dark, 0.12, 0.1, 0.12, sx * 0.86, 0.48, 0.3);
    }
    // 炮塔顶部：车长周视镜、炮长热像仪、舱盖、天线
    part(turret, GEO_BOX, armor, 1.5, 0.14, 1.0, 0, 0.41, -0.55);                                        // 顶甲板
    part(turret, GEO_CYL, armor, 0.36, 0.12, 0.36, -0.5, 0.5, -0.3);                                      // 车长舱盖
    part(turret, GEO_CYL, dark, 0.09, 0.28, 0.09, -0.5, 0.68, -0.3); part(turret, GEO_SPH, glow, 0.075, 0.075, 0.06, -0.5, 0.82, -0.3); // 周视镜
    part(turret, GEO_BOX, dark, 0.3, 0.22, 0.34, 0.62, 0.55, 0.28);                                       // 炮长热像仪罩
    part(turret, GEO_BOX, new THREE.MeshBasicMaterial({ color: 0x6fd8e6, toneMapped: false, transparent: true, opacity: 0.55 }), 0.2, 0.13, 0.04, 0.62, 0.55, 0.46);
    part(turret, GEO_BOX, steel, 0.05, 0.72, 0.05, -0.92, 0.86, -0.85, 0.12, 0, 0.08);                     // 电台天线
    part(turret, GEO_BOX, steel, 0.045, 0.58, 0.045, 0.9, 0.78, -0.95, -0.08, 0, -0.06);
    // 尾舱 + 栅栏储物篮（尾舱是真实弱点位置）
    part(turret, GEO_BOX, dark, 1.75, 0.42, 0.62, 0, 0.1, -1.42);
    for (let i = 0; i < 5; i++) { part(turret, GEO_BOX, steel, 0.05, 0.36, 0.05, -0.8 + i * 0.4, 0.1, -1.74); }
    part(turret, GEO_BOX, steel, 1.7, 0.05, 0.05, 0, 0.28, -1.74); part(turret, GEO_BOX, steel, 1.7, 0.05, 0.6, 0, -0.08, -1.5);
    part(turret, GEO_BOX, cloth, 0.5, 0.26, 0.36, 0.52, 0.18, -1.48); part(turret, GEO_BOX, cloth, 0.44, 0.22, 0.32, -0.5, 0.16, -1.48);
    // 炮盾 + 125mm 滑膛炮（热护套分段 / 抽烟装置 / 炮口制退器）
    part(turret, GEO_BOX, dark, 0.62, 0.46, 0.46, 0, 0.12, 1.28);                                          // 防盾
    const barrel = part(turret, GEO_CYL, steel, 0.115, 4.2, 0.115, 0, 0.1, 3.3, Math.PI / 2, 0, 0);
    for (let i = 0; i < 4; i++) part(turret, GEO_CYL, dark, 0.145, 0.42, 0.145, 0, 0.1, 1.8 + i * 0.7, Math.PI / 2, 0, 0); // 热护套
    part(turret, GEO_CYL, armor, 0.205, 0.56, 0.205, 0, 0.1, 2.5, Math.PI / 2, 0, 0);                     // 抽烟装置
    part(turret, GEO_CYL, dark, 0.19, 0.36, 0.19, 0, 0.1, 5.24, Math.PI / 2, 0, 0);                        // 炮口制退器
    part(turret, GEO_BOX, dark, 0.06, 0.26, 0.34, 0, 0.1, 5.24);
    part(turret, GEO_BOX, armor, 0.68, 0.5, 0.12, 0, 0.12, 1.36, 0, 0, 0);                                  // 防盾附加块
    part(turret, GEO_SPH, glow, 0.07, 0.06, 0.04, 0.62, 0.55, 0.49);                                       // 热像仪镜片
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return { root, hullG, turret, barrel, turretMesh, glacis, lower, rear, wheels, barrelBaseZ: 3.3 };
  }

  function createUCAVMesh(st) {
    const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
    const armor = cMat(st.armor, 0.55, 0.42), dark = cMat(0x101416, 0.4, 0.55), accent = cMat(st.accent, 0.45, 0.4, st.accent, 0.2), steel = cMat(0x5f6a70, 0.75, 0.35);
    const glow = new THREE.MeshBasicMaterial({ color: st.visor, toneMapped: false });
    const fus = part(body, GEO_BOX, armor, 0.95, 0.55, 3.4, 0, 0.05, 0); part(body, GEO_SPH, armor, 0.5, 0.35, 0.6, 0, 0.02, 1.55);
    part(body, GEO_SPH, glow, 0.2, 0.16, 0.12, 0, -0.1, 2.05); // sensor ball
    part(body, GEO_BOX, accent, 0.97, 0.08, 1.6, 0, 0.34, 0.15);
    const wingL = part(body, GEO_BOX, armor, 2.5, 0.09, 1.15, -1.65, 0.12, 0.1); const wingR = part(body, GEO_BOX, armor, 2.5, 0.09, 1.15, 1.65, 0.12, 0.1);
    part(body, GEO_BOX, accent, 0.5, 0.11, 1.17, -2.55, 0.12, 0.1); part(body, GEO_BOX, accent, 0.5, 0.11, 1.17, 2.55, 0.12, 0.1);
    for (const sx of [-1, 1]) {
      part(body, GEO_BOX, dark, 0.08, 0.55, 0.9, sx * 0.95, 0.45, -1.25, 0.2, 0, 0);
      part(body, GEO_CYL, dark, 0.3, 0.95, 0.3, sx * 1.55, -0.08, 0.55, Math.PI / 2, 0, 0);
      part(body, GEO_CYL, accent, 0.31, 0.14, 0.31, sx * 1.55, -0.08, 0.98, Math.PI / 2, 0, 0);
      part(body, GEO_BOX, dark, 0.35, 0.22, 1.4, sx * 1.55, -0.28, 0.25);
      part(body, GEO_CYL, steel, 0.1, 0.36, 0.1, sx * 0.55, -0.22, -1.25, Math.PI / 2, 0, 0);
    }
    const rotors = [];
    for (const sx of [-1, 1]) for (const sz of [-0.55, 0.7]) {
      part(body, GEO_CYL, dark, 0.1, 0.18, 0.1, sx * 1.9, -0.16, sz);
      const rot = part(body, GEO_CYL, cMat(0x4a555a, 0.7, 0.34), 0.78, 0.025, 0.78, sx * 1.9, -0.24, sz); rotors.push(rot);
      part(body, GEO_CYL, accent, 0.17, 0.09, 0.17, sx * 1.9, -0.23, sz);
    }
    // V-tail
    part(body, GEO_BOX, armor, 0.08, 0.75, 0.7, -0.55, 0.45, -1.55, 0.3, 0, 0.25); part(body, GEO_BOX, armor, 0.08, 0.75, 0.7, 0.55, 0.45, -1.55, 0.3, 0, -0.25);
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return { root, body, hitMeshes: [{ mesh: fus, zone: 'chest' }, { mesh: wingL, zone: 'limb' }, { mesh: wingR, zone: 'limb' }], rotors };
  }

  function createLoiterMesh(st) {
    // Low draw-call kamikaze drone: 3 meshes only (body, wing bar, warhead glow)
    const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
    const armor = cMat(st.armor, 0.45, 0.5), accent = cMat(st.accent, 0.4, 0.4, st.accent, 0.3);
    const glow = new THREE.MeshBasicMaterial({ color: st.visor, toneMapped: false });
    const main = part(body, GEO_SPH, armor, 0.46, 0.22, 0.62, 0, 0, 0);
    part(body, GEO_BOX, accent, 1.35, 0.06, 0.22, 0, 0.1, 0); // rotor arms / wing bar
    part(body, GEO_SPH, glow, 0.14, 0.14, 0.2, 0, -0.18, 0.16); // warhead
    part(body, GEO_BOX, armor, 0.34, 0.3, 0.06, 0, 0.12, -0.42);
    return { root, body, hitMeshes: [{ mesh: main, zone: 'chest' }] };
  }

  // ---- v5: attack helicopter / strike jet / fast attack boat meshes ---------
  function createHeliMesh(st) {
    const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
    const armor = cMat(st.armor, 0.55, 0.42), cloth = cMat(st.cloth, 0.38, 0.66), dark = cMat(0x0e1113, 0.35, 0.7), steel = cMat(0x5d6668, 0.72, 0.38);
    const accent = cMat(st.accent, 0.42, 0.4, st.accent, 0.18); const glow = new THREE.MeshBasicMaterial({ color: st.visor, toneMapped: false });
    const fus = part(body, GEO_BOX, cloth, 1.7, 1.45, 4.2, 0, 0.15, 0.2);
    part(body, GEO_SPH, armor, 0.85, 0.75, 1.25, 0, 0.15, 2.25);
    part(body, GEO_BOX, glow, 0.75, 0.36, 0.08, 0, 0.42, 2.66, 0.3, 0, 0);
    part(body, GEO_BOX, armor, 1.5, 0.6, 2.6, 0, 1.02, -0.2);
    part(body, GEO_CYL, dark, 0.3, 0.8, 0.3, -0.78, 1.12, -0.9); part(body, GEO_CYL, dark, 0.3, 0.8, 0.3, 0.78, 1.12, -0.9);
    part(body, GEO_BOX, cloth, 0.52, 0.55, 5.0, 0, 0.35, -4.5);
    part(body, GEO_BOX, armor, 0.16, 1.5, 1.25, 0, 0.98, -7.1, 0.28, 0, 0);
    part(body, GEO_BOX, accent, 0.2, 0.5, 0.4, 0, 0.4, -7.15);
    const wingL = part(body, GEO_BOX, armor, 2.3, 0.16, 1.0, -1.65, 0.12, 0.35); const wingR = part(body, GEO_BOX, armor, 2.3, 0.16, 1.0, 1.65, 0.12, 0.35);
    for (const sx of [-1, 1]) {
      part(body, GEO_CYL, dark, 0.32, 1.25, 0.32, sx * 2.1, -0.18, 0.35, Math.PI / 2, 0, 0);
      part(body, GEO_CYL, accent, 0.33, 0.16, 0.33, sx * 2.1, -0.18, 0.92, Math.PI / 2, 0, 0);
      part(body, GEO_CYL, steel, 0.09, 0.9, 0.09, sx * 1.0, -0.38, 1.2, Math.PI / 2, 0, 0);
      part(body, GEO_CYL, dark, 0.1, 2.8, 0.1, sx * 0.95, -0.95, 0.25, Math.PI / 2, 0, 0);
      part(body, GEO_BOX, dark, 0.1, 0.7, 0.12, sx * 0.82, -0.62, 0.9); part(body, GEO_BOX, dark, 0.1, 0.7, 0.12, sx * 0.82, -0.62, -0.5);
      part(body, GEO_SPH, glow, 0.09, 0.09, 0.08, sx * 2.1, -0.22, 1.28);
      part(body, GEO_SPH, glow, 0.1, 0.1, 0.1, sx * 2.95, 0.18, 0.35);
    }
    part(body, GEO_SPH, glow, 0.22, 0.22, 0.22, 0, -0.58, 2.5);
    const rotor = new THREE.Group(); rotor.position.set(0, 1.42, 0.1); body.add(rotor);
    part(rotor, GEO_CYL, dark, 0.34, 0.4, 0.34, 0, 0.16, 0);
    for (let k = 0; k < 4; k++) { const bl = part(rotor, GEO_BOX, steel, 0.24, 0.05, 7.6, 0, 0.32, 0); bl.rotation.y = k * Math.PI / 4; }
    const tailRotor = new THREE.Group(); tailRotor.position.set(0.28, 0.95, -7.05); body.add(tailRotor);
    part(tailRotor, GEO_BOX, steel, 0.06, 1.55, 0.2, 0.05, 0, 0); part(tailRotor, GEO_BOX, steel, 0.06, 0.2, 1.55, 0.05, 0, 0);
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return { root, body, hitMeshes: [{ mesh: fus, zone: 'chest' }, { mesh: wingL, zone: 'limb' }, { mesh: wingR, zone: 'limb' }], rotors: [rotor], tailRotor };
  }

  function createJetMesh(st) {
    // v0.15 敌方隐身战机重做：鸭翼 + 三角翼 + 外倾双垂尾 + DSI 进气道 + 双发尾喷口，远看也能辨认五代机轮廓
    const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
    const armor = cMat(st.armor, 0.55, 0.42), cloth = cMat(st.cloth, 0.4, 0.62), dark = cMat(0x0d1114, 0.35, 0.7), steel = cMat(0x68737a, 0.75, 0.38);
    const accent = cMat(st.accent, 0.42, 0.4, st.accent, 0.18); const glow = new THREE.MeshBasicMaterial({ color: st.visor, toneMapped: false });
    const canopy = cMat(0x081a22, 0.25, 0.14, 0x1c7d8e, 0.65);
    // 机身：菱形截面（上下两条压扁的棱线）+ 前机身收窄 + 尾段双发
    const fus = part(body, GEO_BOX, cloth, 1.55, 0.7, 7.1, 0, 0.02, 0.25);
    const spine = part(body, GEO_BOX, armor, 1.08, 0.34, 3.3, 0, 0.33, 0.55);
    const fore = part(body, GEO_BOX, cloth, 1.05, 0.42, 2.0, 0, -0.01, 4.25, 0, 0, Math.PI / 4);           // 旋转 45° 的菱形前机身
    fore.scale.set(0.78, 0.78, 2.1);
    part(body, GEO_CONE, armor, 0.5, 2.1, 0.5, 0, -0.02, 5.95, Math.PI / 2, 0, 0);                         // 尖锥机头
    part(body, GEO_BOX, dark, 0.95, 0.1, 0.55, 0, 0.16, 5.1, 0, 0, Math.PI / 4);                            // 菱形截面过渡
    // 座舱盖 + 风挡 + 脊背
    part(body, GEO_SPH, canopy, 0.5, 0.36, 1.1, 0, 0.38, 3.35);
    part(body, GEO_BOX, dark, 0.52, 0.1, 0.7, 0, 0.55, 2.95);
    part(body, GEO_BOX, armor, 0.34, 0.1, 2.1, 0, 0.54, 1.3);
    // 主三角翼（后缘前掠切角）
    const wl = part(body, GEO_BOX, armor, 4.9, 0.09, 2.7, -2.72, 0.0, -1.35, 0, 0.46, 0);
    const wr = part(body, GEO_BOX, armor, 4.9, 0.09, 2.7, 2.72, 0.0, -1.35, 0, -0.46, 0);
    part(body, GEO_BOX, accent, 4.6, 0.035, 0.16, -2.6, 0.055, -1.02, 0, 0.46, 0);
    part(body, GEO_BOX, accent, 4.6, 0.035, 0.16, 2.6, 0.055, -1.02, 0, -0.46, 0);
    part(body, GEO_BOX, dark, 0.85, 0.07, 1.2, -4.5, 0.0, -2.35, 0, 0.46, 0);
    part(body, GEO_BOX, dark, 0.85, 0.07, 1.2, 4.5, 0.0, -2.35, 0, -0.46, 0);
    // 鸭翼（前后缘切角）
    for (const sx of [-1, 1]) {
      part(body, GEO_BOX, armor, 1.62, 0.065, 0.9, sx * 1.38, 0.15, 2.55, 0, sx * 0.34, 0);
      part(body, GEO_BOX, accent, 1.5, 0.035, 0.11, sx * 1.38, 0.19, 2.82, 0, sx * 0.34, 0);
      // DSI 进气道（外侧唇口 + 内凹）
      part(body, GEO_BOX, cloth, 0.58, 0.52, 1.5, sx * 0.95, -0.12, 1.1);
      part(body, GEO_BOX, dark, 0.46, 0.4, 0.16, sx * 0.95, -0.12, 1.8);
      part(body, GEO_BOX, steel, 0.52, 0.05, 0.12, sx * 0.95, 0.14, 1.83);
      // 外倾双垂尾 + 方向舵
      part(body, GEO_BOX, armor, 0.1, 1.8, 1.5, sx * 1.02, 0.98, -2.75, 0, 0, sx * -0.27);
      part(body, GEO_BOX, accent, 0.11, 0.2, 1.35, sx * 1.26, 1.8, -2.8, 0, 0, sx * -0.27);
      part(body, GEO_BOX, dark, 0.08, 0.5, 0.36, sx * 1.36, 0.6, -3.35, 0, 0, sx * -0.27);
      // 腹鳍
      part(body, GEO_BOX, armor, 0.08, 0.62, 0.9, sx * 0.8, -0.48, -2.8, 0, 0, sx * 0.32);
      // 翼下挂架 + 导弹
      part(body, GEO_BOX, dark, 0.13, 0.2, 1.2, sx * 2.5, -0.17, -1.35, 0, sx * 0.46, 0);
      part(body, GEO_CYL, steel, 0.06, 1.4, 0.06, sx * 2.58, -0.3, -1.3, Math.PI / 2, 0, 0);
      part(body, GEO_CONE, accent, 0.065, 0.26, 0.065, sx * 2.58, -0.3, 0.42, Math.PI / 2, 0, 0);
      // 双发动机喷口（带矢量喷口环）
      part(body, GEO_CYL, dark, 0.44, 2.2, 0.44, sx * 0.48, 0.0, -3.85, Math.PI / 2, 0, 0);
      part(body, GEO_CYL, steel, 0.4, 0.38, 0.4, sx * 0.48, 0.0, -5.05, Math.PI / 2, 0, 0);
      part(body, GEO_SPH, glow, 0.25, 0.25, 0.24, sx * 0.48, 0.0, -5.28);
      // 进气口/机翼航行灯
      part(body, GEO_SPH, glow, 0.09, 0.06, 0.09, sx * 2.56, 0.0, -0.9);
    }
    // 机腹弹舱门缝 + 翼根边条 + 敌我识别灯条
    part(body, GEO_BOX, dark, 1.05, 0.05, 2.7, 0, -0.34, 0.1);
    part(body, GEO_BOX, dark, 0.04, 0.045, 2.55, 0, -0.37, 0.1);
    part(body, GEO_BOX, accent, 0.16, 0.035, 2.4, 0, 0.53, -0.4);
    part(body, GEO_BOX, accent, 0.45, 0.11, 0.1, 0, 0.52, 0.4);
    part(body, GEO_SPH, new THREE.MeshBasicMaterial({ color: 0xff5a4a, toneMapped: false }), 0.1, 0.08, 0.1, -2.1, 0.02, -2.2);
    part(body, GEO_SPH, new THREE.MeshBasicMaterial({ color: 0x63ff9a, toneMapped: false }), 0.1, 0.08, 0.1, 2.1, 0.02, -2.2);
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return { root, body, hitMeshes: [{ mesh: fus, zone: 'chest' }, { mesh: wl, zone: 'limb' }, { mesh: wr, zone: 'limb' }], rotors: [] };
  }

  function createBoatMesh(st) {
    const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
    const armor = cMat(st.armor, 0.52, 0.46), cloth = cMat(st.cloth, 0.36, 0.66), dark = cMat(0x0d1113, 0.35, 0.7), steel = cMat(0x5c676c, 0.72, 0.4);
    const accent = cMat(st.accent, 0.42, 0.4, st.accent, 0.16); const glow = new THREE.MeshBasicMaterial({ color: st.visor, toneMapped: false });
    const hull = part(body, GEO_BOX, armor, 2.9, 1.15, 6.6, 0, 0.25, 0.2);
    part(body, GEO_BOX, cloth, 2.2, 0.55, 1.8, 0, 0.12, 3.85, 0.18, 0, 0);
    part(body, GEO_BOX, dark, 2.45, 0.5, 1.2, 0, 0.32, -3.25);
    part(body, GEO_BOX, cloth, 2.55, 0.18, 6.2, 0, 0.9, 0.2);
    const cabin = part(body, GEO_BOX, cloth, 1.65, 1.25, 2.1, 0, 1.6, -0.55);
    part(body, GEO_BOX, glow, 1.5, 0.34, 0.06, 0, 1.92, 0.52);
    part(body, GEO_BOX, armor, 2.05, 0.16, 2.5, 0, 2.28, -0.6);
    part(body, GEO_BOX, steel, 0.12, 2.1, 0.12, 0, 3.1, -0.9); part(body, GEO_BOX, dark, 1.3, 0.12, 0.26, 0, 4.12, -0.9); part(body, GEO_SPH, glow, 0.14, 0.14, 0.14, 0, 4.32, -0.9);
    const turret = new THREE.Group(); turret.position.set(0, 1.38, 2.25); body.add(turret);
    part(turret, GEO_CYL, armor, 0.75, 0.45, 0.75, 0, 0.15, 0);
    part(turret, GEO_BOX, armor, 0.62, 0.42, 0.7, 0, 0.45, 0.1);
    part(turret, GEO_CYL, steel, 0.09, 2.4, 0.09, -0.14, 0.46, 1.55, Math.PI / 2, 0, 0); part(turret, GEO_CYL, steel, 0.09, 2.4, 0.09, 0.14, 0.46, 1.55, Math.PI / 2, 0, 0);
    part(body, GEO_BOX, accent, 0.56, 0.55, 1.5, -0.92, 1.28, -2.0); part(body, GEO_BOX, accent, 0.56, 0.55, 1.5, 0.92, 1.28, -2.0);
    for (const sx of [-1, 1]) { part(body, GEO_SPH, glow, 0.1, 0.1, 0.1, sx * 1.47, 0.55, 3.1); part(body, GEO_BOX, accent, 0.08, 0.55, 3.8, sx * 1.36, 1.08, 0.1); }
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return { root, body, turret, hitMeshes: [{ mesh: hull, zone: 'chest' }, { mesh: cabin, zone: 'chest' }], rotors: [] };
  }

  function createCrewTransitMesh() { return null; }

  function smokeBlocks(ax, ay, az, bx, by, bz) {
    if (!G.smokes || !G.smokes.length) return false;
    const dx = bx - ax, dy = by - ay, dz = bz - az; const l2 = dx * dx + dy * dy + dz * dz || 1;
    for (const s of G.smokes) {
      if (s.life <= 0) continue;
      const t = clamp(((s.pos.x - ax) * dx + (s.pos.y - ay) * dy + (s.pos.z - az) * dz) / l2, 0, 1);
      const px = ax + dx * t - s.pos.x, py = (ay + dy * t - s.pos.y) * 0.7, pz = az + dz * t - s.pos.z;
      if (px * px + py * py + pz * pz < (s.r * 0.72) * (s.r * 0.72)) return true;
    }
    return false;
  }

  // --------------------------------------------------------------------------
  // Enemy
  // --------------------------------------------------------------------------
  class Enemy {
    constructor(type, x, z, opts = {}) {
      this.id = BP.uid('enemy'); this.type = type; this.def = ENEMY_TYPES[type] || ENEMY_TYPES.rifleman;
      this.isBoss = !!this.def.boss; this.elite = !!this.def.elite;
      this.isVehicle = !!this.def.vehicle; this.isUCAV = !!this.def.ucav; this.isKamikaze = !!this.def.kamikaze;
      this.isHeli = !!this.def.heli; this.isJet = !!this.def.jet; this.isBoat = !!this.def.boat;
      this.tag = opts.tag || null; this.displayName = opts.name || this.def.name;
      if (this.isBoat) { this.pos = new THREE.Vector3(x, -0.58, z); }
      else if (this.isHeli) { this.pos = new THREE.Vector3(x, opts.y != null ? opts.y : 15.5 + rand(0, 2.2), z); }
      else if (this.isJet) { this.pos = new THREE.Vector3(x, opts.y != null ? opts.y : 25 + rand(0, 3.5), z); }
      else {
        const nf = BP.navNearestFree(x, z, this.isVehicle ? 6 : 5); this.pos = new THREE.Vector3(nf.x, 0, nf.z);
        if (this.isUCAV) this.pos.y = 14.4 + rand(0, 0.8);
        else if (this.def.fly) this.pos.y = 3.0 + rand(0, 0.8);
        else this.pos.y = (BP.spawnFloorAt ? BP.spawnFloorAt(nf.x, nf.z) : BP.floorAt(nf.x, nf.z, 0.2)) + 0.02;
      }
      this.home = this.pos.clone();
      this.yaw = opts.yaw !== undefined ? opts.yaw : rand(-Math.PI, Math.PI);
      const _diff = Math.max(0, Math.min(4, G.threat || 0));
      const hpMul = (opts.hpMul || 1) * (1.0 + _diff * 0.055) * ((G.mods && G.mods.enemyHpMul) || 1);
      this.maxHp = Math.round(this.def.hp * hpMul); this.hp = this.maxHp;
      this.alive = true; this.state = 'idle'; this.tactic = 'idle';
      this.target = new THREE.Vector3().copy(G.player.pos);
      this.lastKnown = this.target.clone(); this.lastSeen = -99; this.lostT = 0;
      this.coverPoint = null; this.coverTimer = rand(0.4, 1.6); this.coverCd = 0; this.atGoal = false;
      this.path = []; this.pathIdx = 0; this.pathTimer = 0; this.moveTarget = null; this.moving = false; this.stuckT = 0; this.lastPos = this.pos.clone();
      this.flankTimer = rand(3.5, 7.5) * (type === 'assault' ? 0.65 : 1); this.flankT = 0; this.flankSide = Math.random() < 0.5 ? -1 : 1;
      this.reaction = opts.alerted ? 0.35 : 0.0; this.alertedAt = opts.alerted ? G.runTime : -99;
      this.burstLeft = 0; this.shotTimer = 0; this.burstPause = rand(0.4, 1.0);
      this.seeT = Math.random() * 0.09; this.seesCache = false;
      this.revealT = opts.alerted ? G.runTime + 30 : 0; this.stunned = 0; this.suppressed = 0; this.retreatT = 0;
      this.walkPhase = rand(0, 6); this.orbitDir = Math.random() < .5 ? -1 : 1; this.orbitR = rand(7, 12); this.seed = rand(0, 100);
      this.aimCharge = 0; this.laserT = 0; this.phase = 1; this.shockCd = 4.5; this.deathT = 0; this.called = false;
      this.squadRole = null; this.squadSide = null; this.squadSquad = null;
      this.lastHitInfo = {}; this.searchT = 0; this.stuckCount = 0; this.tacticTimer = 0; this.visibleToPlayer = false; this.spotted = false;
      this.turretYaw = this.yaw; this.turretCd = rand(1.4, 2.4); this.turretCharge = 0; this.tankMoveT = 0; this.tankStrafe = Math.random() < 0.5 ? -1 : 1;
      this.missileCd = rand(3.2, 5.2); this.shareT = 0; this.detonateT = 0; this.barrelRecoil = 0; this.ricochetToastT = -99;
      // v8: coordinated loitering-munition swarm state (lead / decoy / strike / flank)
      this.swarmGroup = opts.swarmGroup || null; this.swarmRole = opts.swarmRole || 'strike'; this.swarmSlot = opts.swarmSlot || 0;
      this.swarmAxis = opts.swarmAxis || (this.seed > 50 ? 1 : -1); this.swarmDelay = opts.swarmDelay || 0;
      this.swarmPhase = this.swarmRole === 'lead' ? 'paint' : this.swarmRole === 'decoy' ? 'feint' : 'muster';
      this.swarmT = this.swarmDelay; this.swarmTarget = null; this.swarmTargetT = 0; this.evadeT = 0; this.evadeSide = 1;
      this.feintT = 2.6 + (this.swarmSlot % 3) * 0.35; this.paintedT = 0;
      // v5 air / naval unit state
      this.orbitAng = Math.atan2(this.pos.z - (opts._tz || 0), this.pos.x - (opts._tx || 0));
      if (!Number.isFinite(this.orbitAng)) this.orbitAng = rand(0, 6.28);
      this.cannonT = 0; this.airBurst = 0; this.airBurstPause = rand(0.5, 1.2); this.bank = 0; this.boatWp = null; this.boatWpT = 0; this.boatWakeT = 0; this.boatOrbitDir = Math.random() < 0.5 ? -1 : 1;
      if (this.isBoss) { this.revealT = 1e9; G.boss = this; }
      if (this.isUCAV) this.revealT = 1e9;
      this.build();
      if (this.isHeli || this.isJet || this.isBoat) {
        // dedicated air/sea hunters are always in the fight once spawned
        this.state = 'combat'; this.alertedAt = G.runTime; this.spotted = true; this.reaction = opts.alerted ? 0.5 : 1.1; this.revealT = G.runTime + 30;
        if (this.isHeli) { this.missileCd = rand(3.5, 5.5); this.airBurstPause = rand(0.4, 1.0); }
        if (this.isJet) { this.missileCd = this.def.stealth ? rand(3.2, 4.8) : rand(4.5, 7.0); this.flareCd = 0; this.flareT = 0; this._flareToastT = 0; }
        if (this.isBoat) { this.turretCd = rand(0.6, 1.4); }
      }
      if (opts.alerted) { this.state = 'combat'; this.alertedAt = G.runTime; this.spotted = true; }
      if (this.def.fly || this.isVehicle) this.buildShadowSeparate();
      this.group.position.copy(this.pos); this.group.rotation.y = this.yaw; this.group.updateMatrixWorld(true);
    }
    build() {
      const st = STYLES[this.type] || STYLES.rifleman;
      if (this.isVehicle) {
        const m = createTankMesh(st);
        this.group = m.root; this.hullG = m.hullG; this.turret = m.turret; this.barrel = m.barrel; this.barrelBaseZ = m.barrelBaseZ; this.tankWheels = m.wheels; this.rotors = []; this.parts = {};
        const tag = (mesh, zone) => { if (mesh) { mesh.userData.entity = this; mesh.userData.zone = zone; } };
        tag(m.lower, 'hull'); tag(m.rear, 'engine'); tag(m.turretMesh, 'turret'); tag(m.barrel, 'turret');
        this.hitMeshes = [m.lower, m.rear, m.turretMesh, m.barrel];
      } else if (this.isUCAV) {
        const m = createUCAVMesh(st);
        this.group = m.root; this.body = m.body; this.rotors = m.rotors; this.parts = {};
        this.hitMeshes = [];
        for (const h of m.hitMeshes) { h.mesh.userData.entity = this; h.mesh.userData.zone = h.zone; this.hitMeshes.push(h.mesh); }
      } else if (this.isKamikaze) {
        const m = createLoiterMesh(st);
        this.group = m.root; this.body = m.body; this.rotors = []; this.parts = {};
        const bm = m.hitMeshes[0].mesh; bm.userData.entity = this; bm.userData.zone = 'chest'; this.hitMeshes = [bm];
      } else if (this.isHeli) {
        const m = createHeliMesh(st);
        this.group = m.root; this.body = m.body; this.rotors = m.rotors; this.tailRotor = m.tailRotor; this.parts = {}; this.hitMeshes = [];
        for (const h of m.hitMeshes) { h.mesh.userData.entity = this; h.mesh.userData.zone = h.zone; this.hitMeshes.push(h.mesh); }
      } else if (this.isJet) {
        const m = createJetMesh(st);
        this.group = m.root; this.body = m.body; this.rotors = m.rotors; this.parts = {}; this.hitMeshes = [];
        for (const h of m.hitMeshes) { h.mesh.userData.entity = this; h.mesh.userData.zone = h.zone; this.hitMeshes.push(h.mesh); }
      } else if (this.isBoat) {
        const m = createBoatMesh(st);
        this.group = m.root; this.body = m.body; this.turret = m.turret; this.rotors = []; this.parts = {}; this.hitMeshes = [];
        for (const h of m.hitMeshes) { h.mesh.userData.entity = this; h.mesh.userData.zone = h.zone; this.hitMeshes.push(h.mesh); }
      } else if (this.def.fly) {
        const m = createDroneMesh(st);
        this.group = m.root; this.body = m.body; this.rotors = m.rotors; this.parts = {};
        this.body.scale.setScalar(1.0);
        const bodyMesh = m.hitMeshes[0]; bodyMesh.userData.entity = this; bodyMesh.userData.zone = 'chest';
        this.hitMeshes = [bodyMesh];
      } else {
        const h = createHumanoid(this.type, this.def.gun, { shadowRadius: 0.55 * (this.def.scale || 1.08) });
        this.group = h.root; this.parts = h; this.rotors = [];
        const sc = this.def.scale || 1.0; this.parts.body.scale.setScalar(sc);
        // For boss, scale body but keep shadow at proper size
        this.parts.shadow.scale.setScalar(0.58);
        this.parts.head.userData.entity = this; this.parts.head.userData.zone = 'head';
        this.parts.torso.userData.entity = this; this.parts.torso.userData.zone = 'chest';
        this.parts.vest.userData.entity = this; this.parts.vest.userData.zone = 'chest';
        this.parts.legMeshL.userData.entity = this; this.parts.legMeshL.userData.zone = 'limb';
        this.parts.legMeshR.userData.entity = this; this.parts.legMeshR.userData.zone = 'limb';
        this.parts.armMeshL.userData.entity = this; this.parts.armMeshL.userData.zone = 'limb';
        this.parts.armMeshR.userData.entity = this; this.parts.armMeshR.userData.zone = 'limb';
        this.hitMeshes = [this.parts.head, this.parts.torso, this.parts.vest, this.parts.legMeshL, this.parts.legMeshR, this.parts.armMeshL, this.parts.armMeshR];
        // sniper laser
      }
      if (this.def.laser) {
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
        this.laser = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xff4b3e, transparent: true, opacity: 0.7, toneMapped: false, depthWrite: false })); this.laser.frustumCulled = false; this.laser.visible = false; if (G.world) G.world.scene.add(this.laser);
      }
      if (G.world) G.world.scene.add(this.group);
    }
    buildShadowSeparate() {
      if (this.isBoat) { this.shadow = null; return; }
      const r = this.isVehicle ? 3.0 : this.isHeli ? 3.2 : this.isJet ? 2.8 : this.isUCAV ? 3.2 : 0.72; this.shadow = makeShadow(r); this.shadow.position.set(this.pos.x, this.isVehicle ? this.pos.y + 0.05 : 0.04, this.pos.z); G.world.scene.add(this.shadow);
    }
    dispose() {
      if (this.group && this.group.parent) this.group.parent.remove(this.group);
      if (this.shadow && this.shadow.parent) this.shadow.parent.remove(this.shadow);
      if (this.laser && this.laser.parent) this.laser.parent.remove(this.laser);
      if (this.coverPoint) { this.coverPoint.owner = null; this.coverPoint = null; }
      this.laser = null; this.group = null; this.shadow = null;
    }
    eyePos() {
      if (this.isVehicle) return { x: this.pos.x, y: this.pos.y + 3.0, z: this.pos.z };
      if (this.isBoat) return { x: this.pos.x, y: this.pos.y + 2.4, z: this.pos.z };
      if (this.def.fly) return { x: this.pos.x, y: this.pos.y, z: this.pos.z };
      const s = this.def.scale || 1; return { x: this.pos.x, y: this.pos.y + 1.68 * s, z: this.pos.z };
    }
    chestPos() {
      if (this.isVehicle) return new THREE.Vector3(this.pos.x, this.pos.y + 1.45, this.pos.z);
      if (this.isBoat) return new THREE.Vector3(this.pos.x, this.pos.y + 1.5, this.pos.z);
      if (this.def.fly) return new THREE.Vector3(this.pos.x, this.pos.y, this.pos.z);
      const s = this.def.scale || 1; return new THREE.Vector3(this.pos.x, this.pos.y + 1.22 * s, this.pos.z);
    }
    canSeePlayer() {
      if (!G.player || G.player.dead || !this.alive) return false;
      const p = G.player; const e = this.eyePos();
      const tx = p.pos.x, ty = p.pos.y + (p.crouched ? 0.88 : 1.28), tz = p.pos.z;
      const dx = tx - e.x, dy = ty - e.y, dz = tz - e.z; const d = Math.hypot(dx, dy, dz);
      let range = this.def.view * 0.94 * (1 + Math.min(4, Math.max(0, G.threat || 0)) * 0.018) * ((G.mods && G.mods.enemyViewMul) || 1);
      if (p.crouched) range *= 0.72; if (p.sliding) range *= 0.8;
      if (G.runTime - p.lastFireAt < 0.5) range *= 1.35;
      if (this.state === 'idle' && !this.spotted) {
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        const dot = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1);
        if (d > range || dot < Math.cos(this.def.fov / 2)) return false;
      } else {
        if (G.runTime - this.alertedAt > 2.5) { // combat awareness has a generous radius
          if (d > range * 1.1) return false;
        } else if (d > range * 1.4) return false;
      }
      if (smokeBlocks(e.x, e.y, e.z, tx, ty, tz)) return false;
      if (BP.lineBlocked(e.x, e.y, e.z, tx, ty, tz, 0.05)) return false;
      return true;
    }
    hear(pos, radius) {
      if (!this.alive || this.stunned > 0 || this.isUCAV || this.isHeli || this.isJet || this.isBoat) return;
      if (this.isVehicle) radius *= 0.55; // armored crew buttoned up: less sensitive to distant small-arms noise
      const d = Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z);
      if (d > radius) return;
      const full = radius >= 11;
      if (this.state === 'idle') {
        this.lastKnown.set(pos.x + rand(-1.5, 1.5), pos.y + 1.2, pos.z + rand(-1.5, 1.5));
        if (full) this.enterCombat(pos, 0.25 + d / Math.max(16, radius) * 0.55, true);
        else { this.state = 'search'; this.searchT = 4.5; this.reaction = 0.2; this.setPath(this.lastKnown.x, this.lastKnown.z); }
      } else if (this.state === 'combat' && full) {
        this.lastKnown.copy(pos); this.lastSeen = Math.max(this.lastSeen, G.runTime - 0.5);
      }
    }
    enterCombat(pos, reaction = 0.35, fromSound = false) {
      if (!this.alive) return;
      const wasIdle = this.state === 'idle' || this.state === 'search';
      this.state = 'combat'; this.spotted = true; this.reaction = Math.max(this.reaction, reaction) + ((G.mods && G.mods.enemyReactAdd) || 0);
      this.lastKnown.set(pos.x, pos.y + 1.2, pos.z); if (!fromSound) this.lastSeen = G.runTime;
      if (this.state === 'search') this.reaction = reaction;
      if (wasIdle) {
        this.alertedAt = G.runTime; this.coverTimer = rand(0.25, 0.75); this.flankTimer = rand(4, 7);
        if (this.def.call && !this.called) {
          this.called = true;
          for (const e of G.enemies) {
            if (e === this || !e.alive || e.state === 'combat' || e.def.fly || e.isBoss) continue;
            if (Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < 15) e.enterCombat(this.lastKnown, 0.6, true);
          }
        }
      }
    }
    markSpotted() { if (!this.spotted) { this.spotted = true; if (G.stats) G.stats.spotted = (G.stats.spotted || 0) + 1; } }
    setPath(x, z) {
      if (this.def.fly) { this.moveTarget = { x, z }; return; }
      const path = BP.navFindPath(this.pos, { x, z });
      if (path && path.length) { this.path = path; this.pathIdx = 0; this.moveTarget = { x, z }; this.stuckT = 0; }
    }
    releaseCover() { if (this.coverPoint) { this.coverPoint.owner = null; this.coverPoint = null; } }
    chooseCover() {
      const p = G.player;
      const pt = BP.findCoverPoint(this.pos, p.pos, { self: this, prefDist: rand(this.def.pref[0], this.def.pref[1]), maxRange: this.def.range + 16, maxTravel: this.retreatT > 0 ? 24 : 28, objective: G.objectivePos, exclude: this.excludeCover });
      if (this.retreatT > 0) this.excludeCover = this.excludeCover || new Set();
      if (pt) {
        this.releaseCover(); this.coverPoint = pt; pt.owner = this; this.atGoal = false; this.tactic = this.retreatT > 0 ? 'retreat' : 'cover';
        this.setPath(pt.x, pt.z); return true;
      }
      return false;
    }
    chooseFlank() {
      const p = G.player; const px = p.pos.x - this.pos.x, pz = p.pos.z - this.pos.z; const dist = Math.hypot(px, pz) || 1;
      const ang = Math.atan2(this.pos.x - p.pos.x, this.pos.z - p.pos.z) + this.flankSide * rand(0.65, 1.15);
      const r = clamp(dist, 7, 13);
      let tx = p.pos.x + Math.sin(ang) * r, tz = p.pos.z + Math.cos(ang) * r;
      const nf = BP.navNearestFree(tx, tz, 4); tx = nf.x; tz = nf.z;
      this.releaseCover(); this.atGoal = false; this.tactic = 'flank'; this.flankT = rand(2.0, 2.9);
      this.setPath(tx, tz); this.flankSide *= -1; return true;
    }
    moveAlongPath(dt, speed) {
      if (this.def.fly) { this.moving = false; return false; }
      if (!this.path || this.pathIdx >= this.path.length) { this.moving = false; this.atGoal = true; return true; }
      let remain = speed * dt; let guard = 0;
      while (remain > 0 && this.pathIdx < this.path.length && guard++ < 4) {
        const wp = this.path[this.pathIdx]; const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z; const d = Math.hypot(dx, dz);
        if (d < 0.32) { this.pathIdx++; continue; }
        const step = Math.min(remain, d);
        this.pos.x += dx / d * step; this.pos.z += dz / d * step; remain -= step;
        // no clipping into obstacles: if collides, snap to nav free and recompute next think
        if (BP.collidesAt(this.pos.x, this.pos.z, this.pos.y + 0.05, 1.6, 0.32, 0.45)) {
          const nf = BP.navNearestFree(this.pos.x, this.pos.z, 3); this.pos.x = nf.x; this.pos.z = nf.z; this.path = []; this.pathTimer = 0; break;
        }
        if (d <= step + 0.05) this.pathIdx++;
      }
      this.moving = true;
      if (this.pathIdx >= this.path.length) { this.atGoal = true; this.moving = false; return true; }
      return false;
    }
    relocateBossArena(tx, tz) { return { x: clamp(tx, 13.6, 34.4), z: clamp(tz, 20.7, 35.2) }; }
    update(dt) {
      if (!this.alive) {
        this.deathT += dt; if (this.group) {
          if (this.isHeli || this.isJet) {
            this.fallVel = (this.fallVel || 0) - 15 * dt; this.pos.y += this.fallVel * dt;
            this.group.position.copy(this.pos); this.group.rotation.z += dt * 4.2; this.group.rotation.x = 0;
            if (this.pos.y <= -0.25) { this.pos.y = -0.25; if (this.deathT > 1.2) this.group.visible = false; }
            if (this.deathT > 5.5) this.group.visible = false;
          } else if (this.isBoat) {
            this.group.rotation.z = damp(this.group.rotation.z, 0.78 * (this.deathDir || 1), 1.2, dt);
            if (this.deathT > 1.2) { this.pos.y -= dt * 1.1; this.group.position.copy(this.pos); }
            if (this.deathT > 8) this.group.visible = false;
          } else {
            this.group.rotation.x = damp(this.group.rotation.x, -Math.PI / 2 * (this.deathDir || 1), 3.2, dt);
            if (this.deathT > 3.2) this.group.position.y -= dt * 0.18;
            if (this.deathT > 7 && this.group.visible) this.group.visible = false;
          }
          if (this.shadow) this.shadow.visible = false;
        }
        return;
      }
      if (this.stunned > 0) {
        this.stunned -= dt; this.moving = false; this.shouldFire = false;
        if (this.laser) this.laser.visible = false; this.aimCharge = 0;
        if (this.def.fly && !this.isHeli && !this.isJet) this.pos.y = damp(this.pos.y, 0.75, this.isUCAV ? 0.9 : 2.5, dt); // drops when EMP'd
        if (Math.random() < dt * 8) FX.sparkBurst({ x: this.pos.x, y: this.pos.y + (this.def.fly ? 0 : (this.isBoat ? 1.5 : 1.2)), z: this.pos.z }, { x: 0, y: 1, z: 0 }, 1, 0x6fe9ff, 1.8, 0.03, 2, 0.25);
        this.suppressed = Math.max(0, this.suppressed - dt);
        this.animate(dt); return;
      }
      if (this.def.fly && this.stunned <= 0 && this.wasStunned) this.pos.y = Math.max(this.pos.y, 2.2);
      if (this.stunned <= 0) this.wasStunned = false;
      this.reaction = Math.max(0, this.reaction - dt); this.coverTimer -= dt; this.shotTimer -= dt; this.burstPause -= dt; this.flankTimer -= dt; this.pathTimer -= dt; this.suppressed = Math.max(0, this.suppressed - dt * 0.75);
      // v6 perf: LOS cached for 60-180ms instead of a full collider sweep every frame
      this.seeT -= dt;
      if (this.seeT <= 0) { this.seeT = (this.state === 'idle' ? 0.16 : 0.06) + Math.random() * 0.03; this.seesCache = this.canSeePlayer(); }
      const sees = this.seesCache;
      if (sees) {
        this.lastSeen = G.runTime; this.lastKnown.copy(G.player.pos);
        if (this.state === 'idle' || this.state === 'search') { this.enterCombat(G.player.pos, 0.45, false); }
        if (this.state === 'combat') this.lostT = 0;
      } else if (this.state === 'combat') this.lostT += dt;

      this.shouldFire = false; this.aimKnown = false; this.shouldFire = false;
      if (this.state === 'idle' && !this.def.fly) {
        // slow scan around the post
        this.yaw += Math.sin(G.runTime * 0.55 + this.seed) * dt * 0.35; this.moving = false;
      } else if (this.state === 'search') {
        this.searchT -= dt;
        if (this.path.length && this.pathIdx < this.path.length) {
          const arrived = this.moveAlongPath(dt, this.def.speed * 0.82); if (arrived) this.searchT = Math.min(this.searchT, 2.2);
          this.turnTo(Math.atan2(this.pos.x - (this.lastKnown.x || 0) + (this.lastKnown.x - this.pos.x), this.lastKnown.z - this.pos.z), dt, 5);
        } else {
          this.yaw += Math.sin(G.runTime * 2.1 + this.seed) * dt * 1.5;
        }
        if (sees) this.enterCombat(G.player.pos, 0.2);
        else if (this.searchT <= 0) { this.state = 'idle'; this.tactic = 'idle'; this.releaseCover(); }
        this.shouldFire = sees && this.reaction <= 0; this.aimKnown = false;
      } else if (this.state === 'combat') {
        if (this.isBoss) this.updateBoss(dt, sees);
        else if (this.isHeli) this.updateHeli(dt, sees);
        else if (this.isJet) this.updateJet(dt, sees);
        else if (this.isBoat) this.updateBoat(dt, sees);
        else if (this.isVehicle) this.updateTank(dt, sees);
        else if (this.isUCAV) this.updateUCAV(dt, sees);
        else if (this.isKamikaze) this.updateKamikaze(dt, sees);
        else if (this.def.fly) this.updateDrone(dt, sees);
        else this.updateGround(dt, sees);
        if (!this.isBoss && !this.def.fly && !this.isVehicle && !this.isBoat && this.lostT > 11) { this.state = 'search'; this.searchT = 6.5; this.releaseCover(); this.setPath(this.lastKnown.x, this.lastKnown.z); }
      }
      if (this.isBoss) this.updateShockwave(dt);
      this.updateShooting(dt, sees);
      this.animate(dt);
    }
    turnTo(targetYaw, dt, rate = 8) { if (!Number.isFinite(targetYaw) || !Number.isFinite(dt)) return; this.yaw = angleLerp(this.yaw, targetYaw, 1 - Math.exp(-rate * dt)); }
    updateGround(dt, sees) {
      const p = G.player, px = p.pos.x - this.pos.x, pz = p.pos.z - this.pos.z, pd = Math.hypot(px, pz) || 1;
      // retreat at critical health
      if (this.hp / this.maxHp < 0.28 && this.retreatT <= 0 && !this.def.noRetreat && !this.elite && this.retreatCd !== true) {
        this.retreatT = 3.8; this.retreatCd = true; this.releaseCover(); this.coverTimer = 0; this.tactic = 'retreat'; this.atGoal = false;
        // pick cover farther from player
        let best = null, bs = -1e9;
        for (let k = 0; k < 26; k++) {
          const c = BP.findCoverPoint(this.pos, p.pos, { self: this, prefDist: 26, maxRange: 55, maxTravel: 22, exclude: this.excludeCover || null });
          if (c) { const sc = Math.hypot(c.x - p.pos.x, c.z - p.pos.z) - Math.hypot(c.x - this.pos.x, c.z - this.pos.z) * 0.4; if (sc > bs) { bs = sc; best = c; } }
        }
        if (best) { this.coverPoint = best; best.owner = this; this.setPath(best.x, best.z); this.atGoal = false; }
        else { const ang = Math.atan2(this.pos.x - p.pos.x, this.pos.z - p.pos.z); const nf = BP.navNearestFree(p.pos.x + Math.sin(ang) * 18, p.pos.z + Math.cos(ang) * 18, 4); this.setPath(nf.x, nf.z); }
        return;
      }
      if (this.retreatT > 0) {
        this.retreatT -= dt; this.tactic = 'retreat';
        const arrived = this.moveAlongPath(dt, this.def.speed * 1.15);
        if (arrived && this.coverPoint && this.path.length === 0) this.releaseCover();
        this.turnTo(Math.atan2(px, pz), dt, 6);
        this.shouldFire = sees && this.reaction <= 0; this.aimKnown = false;
        if (this.retreatT <= 0) { this.atGoal = false; this.coverTimer = 0; this.tactic = 'cover'; }
        return;
      }
      // Boss-style flank cycle (skipped for heavy/sniper at long range)
      if (this.flankT > 0) {
        this.flankT -= dt; this.tactic = 'flank';
        const arrived = this.moveAlongPath(dt, this.def.speed * 1.12);
        this.turnTo(sees ? Math.atan2(px, pz) : (this.moving ? this.moveYaw() : this.yaw), dt, 8);
        this.shouldFire = sees && this.reaction <= 0; this.aimKnown = !sees && this.reaction <= 0;
        if (arrived || this.flankT <= 0) { this.flankT = 0; this.atGoal = false; this.coverTimer = 0; this.flankTimer = rand(6.5, 10.5) * (this.type === 'assault' ? 0.62 : 1); }
        return;
      }
      // Pick / refresh cover
      if (this.coverTimer <= 0 || (!this.coverPoint && !this.moveTarget) || (this.atGoal && !this.coverPoint)) {
        this.coverTimer = rand(2.4, 3.8) * (this.type === 'sniper' ? 1.4 : 1);
        if (this.atGoal && !sees && this.coverPoint) { /* stay in cover and suppress */ }
        else if (!this.chooseCover()) {
          // no cover found: push to a flank point
          this.flankTimer = 0;
        }
      }
      // trigger flank periodically when comfortable. Squad role: one element is base of fire (holds + suppresses),
      // the other is the maneuver element (flanks on its assigned wing). This mirrors fire-and-movement drills.
      const isBase = this.squadRole === 'base';
      if (this.flankTimer <= 0 && this.flankT <= 0 && (sees || G.runTime - this.lastSeen < 2) && this.type !== 'sniper') {
        if (isBase) { this.flankTimer = rand(1.4, 2.1); this.tactic = sees ? 'suppress' : 'cover'; }
        else if (this.squadRole === 'maneuver' || this.type === 'assault' && pd > 7 || this.type === 'rifleman' && pd > 12 || this.type === 'heavy' && pd > 16) {
          if (pd > (this.type === 'assault' ? 7 : 11)) { this.chooseFlank(); }
          else this.flankTimer = 2.2;
        } else this.flankTimer = 2.5;
        if (this.flankT > 0) return;
      }
      // Heavy/sniper special: sniper relocates if player gets too close
      if (this.type === 'sniper' && sees && pd < 11 && this.coverTimer <= 0.2) { this.chooseCover(); }
      const arrived = this.moveAlongPath(dt, this.def.speed * (this.suppressed > 0.5 ? 0.8 : 1));
      if (arrived) {
        // arrived at cover / current target
        if (this.coverPoint && this.moveTarget && Math.hypot(this.coverPoint.x - this.moveTarget.x, this.coverPoint.z - this.moveTarget.z) < 1.2) this.tactic = 'cover';
        else this.tactic = 'cover';
      } else this.tactic = this.flankT > 0 ? 'flank' : 'cover';
      // Face: enemy or movement
      if (sees) this.turnTo(Math.atan2(px, pz), dt, 9);
      else if (this.moving) this.turnTo(this.moveYaw(), dt, 7);
      else if (this.coverPoint) this.turnTo(Math.atan2(px, pz), dt, 5);
      // Fire eligibility
      if (sees && pd <= this.def.range + 9) { this.shouldFire = this.reaction <= 0; this.aimKnown = false; }
      else if (!sees && arrived && G.runTime - this.lastSeen < 5 && pd <= this.def.range + 16) {
        // blind suppression toward last known location
        this.shouldFire = this.reaction <= 0; this.aimKnown = true; this.tactic = 'suppress';
      }
      // if at cover and player visible, crouch (reduce profile visually)
      if (this.parts && this.parts.body) {
        const low = this.atGoal && this.coverPoint && this.coverPoint.cover && this.coverPoint.cover.top <= 1.25 && sees;
        this.parts.body.position.y = damp(this.parts.body.position.y, low ? -0.36 : 0, 8, dt);
      }
    }
    moveYaw() { const wp = this.path[this.pathIdx] || this.moveTarget; if (!wp) return this.yaw; return Math.atan2(wp.x - this.pos.x, wp.z - this.pos.z); }
    updateDrone(dt, sees) {
      const p = G.player; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const pd = Math.hypot(dx, dz) || 1;
      // orbit around player; advance if far, back off if too close
      let wantR = this.orbitR; if (sees) wantR = clamp(pd, 6.5, 11.5);
      const ang = Math.atan2(dz, dx) + this.orbitDir * dt * (this.def.speed / Math.max(4, pd)) * 1.25;
      let tx = p.pos.x + Math.cos(ang) * wantR, tz = p.pos.z + Math.sin(ang) * wantR;
      { const WB = G.world.bounds; tx = clamp(tx, WB.minX + 2, WB.maxX - 2); tz = clamp(tz, WB.minZ + 2, WB.maxZ - 2); }
      const yTarget = 2.35 + Math.sin(G.runTime * 1.1 + this.seed) * 0.38 + (p.pos.y > 1.5 ? 1.0 : 0);
      this.pos.x += (tx - this.pos.x) * clamp(dt * 1.35, 0, 1); this.pos.z += (tz - this.pos.z) * clamp(dt * 1.35, 0, 1);
      this.pos.y = damp(this.pos.y, yTarget, 2.4, dt);
      this.tactic = 'flank'; this.moving = true;
      this.turnTo(Math.atan2(dx, dz), dt, 6);
      this.shouldFire = sees && pd <= this.def.range + 3 && this.reaction <= 0; this.aimKnown = false;
      if (this.shadow) { const fl = BP.floorAt(this.pos.x, this.pos.z, 1, 2); this.shadow.position.set(this.pos.x, Math.max(0.04, fl + 0.04), this.pos.z); }
    }
    // ---- v4: Main Battle Tank 「铁砧」 -----------------------------------------
    updateTank(dt, sees) {
      const p = G.player; const px = p.pos.x - this.pos.x, pz = p.pos.z - this.pos.z; const pd = Math.hypot(px, pz) || 1;
      // v0.15：主战坦克没有防空火控——玩家在战机/直升机上时，炮手只能继续搜索地面目标，不会朝天开炮
      const pAir = !!(p.vehicleRef && (p.vehicleRef.type === 'jet' || p.vehicleRef.type === 'heli')) || (!p.vehicleRef && p.pos.y > 4.2);
      if (pAir) {
        sees = false;
        let ga = null, gd = 44;
        for (const a of G.allies) { if (!a.alive || a.downed) continue; const d = Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z); if (d < gd) { gd = d; ga = a; } }
        this.airHoldT = (this.airHoldT || 0) + dt;
        if (ga) { this.lastKnown.copy(ga.pos); this.lastSeen = G.runTime - 3; this.turretYaw = angleLerp(this.turretYaw, Math.atan2(ga.pos.x - this.pos.x, ga.pos.z - this.pos.z), 1 - Math.exp(-1.2 * dt)); }
        else if (this.airHoldT > 2.6 && this.moving) { /* keep moving on patrol route */ }
      }
      const desiredYaw = Math.atan2(px, pz);
      // turret traverses independently and slower when suppressed
      const aimYaw = (sees || this.lostT < 4) ? desiredYaw : (this.moving ? this.moveYaw() : this.turretYaw);
      const rate = this.suppressed > 0.45 ? 0.85 : 1.45;
      this.turretYaw = angleLerp(this.turretYaw, aimYaw, 1 - Math.exp(-rate * dt));
      // reposition every ~1.4s: keep 18-34m standoff, strafe when in the pocket
      this.tankMoveT -= dt;
      if (this.tankMoveT <= 0) {
        this.tankMoveT = rand(1.2, 1.9);
        let tx = this.pos.x, tz = this.pos.z;
        if (sees || this.lostT < 5) {
          let moveAng = desiredYaw;
          if (pd < 15) moveAng = desiredYaw + Math.PI;              // too close: back off hull-down
          else if (pd > 35) moveAng = desiredYaw;                   // close the distance
          else { moveAng = desiredYaw + this.tankStrafe * Math.PI / 2; if (Math.random() < 0.22) this.tankStrafe *= -1; }
          const step = clamp(Math.abs(pd - 25), 5, 13);
          tx = this.pos.x + Math.sin(moveAng) * step; tz = this.pos.z + Math.cos(moveAng) * step;
        } else { tx = this.home.x + rand(-5, 5); tz = this.home.z + rand(-5, 5); }
        const nf = BP.navNearestFree(clamp(tx, -41, 41), clamp(tz, -35, 35), 6);
        this.setPath(nf.x, nf.z); this.atGoal = false;
      }
      this.moveAlongPath(dt, this.def.speed * (this.suppressed > 0.6 ? 0.72 : 1));
      if (this.moving) this.turnTo(this.moveYaw(), dt, 1.3); else this.turnTo(this.turretYaw, dt, 0.9);
      this.tactic = pd < 15 ? 'backoff' : pd > 35 ? 'push' : 'overwatch';
      // main gun: align check + shell flight time; exposes weak rear when repositioning
      this.turretCd -= dt;
      if (sees && this.reaction <= 0 && this.turretCd <= 0 && pd < 58) {
        const diff = Math.abs(Math.atan2(Math.sin(desiredYaw - this.turretYaw), Math.cos(desiredYaw - this.turretYaw)));
        if (diff < 0.13) {
          this.turretCd = rand(this.def.pause[0], this.def.pause[1]) * (this.suppressed > 0.5 ? 1.35 : 1);
          this.fireTankShot(sees);
        }
      }
      this.shouldFire = false; this.aimKnown = false;
    }
    fireTankShot(sees) {
      const p = G.player; if (!p) return;
      const m = this.muzzlePos(); const speed = 44;
      const target = { x: p.pos.x + p.vel.x * 0.38, y: p.pos.y + 0.95, z: p.pos.z + p.vel.z * 0.38 };
      if (!sees) { target.x = this.lastKnown.x; target.y = 1.0; target.z = this.lastKnown.z; }
      let dx = target.x - m.x, dy = target.y - m.y + 0.8, dz = target.z - m.z; const dl = Math.hypot(dx, dy, dz) || 1;
      const spr = THREE.MathUtils.degToRad(this.def.spread * (this.moving ? 1.9 : 1) * (this.suppressed > 0.4 ? 1.7 : 1) * (p.sliding ? 1.3 : 1));
      dx = dx / dl + gauss() * spr; dy = dy / dl + gauss() * spr * 0.45; dz = dz / dl + gauss() * spr;
      const nl = Math.hypot(dx, dy, dz) || 1; dx /= nl; dy /= nl; dz /= nl;
      BP.Director && BP.Director.fireRocket(m, { x: dx * speed, y: dy * speed, z: dz * speed }, { kind: 'tank', owner: 'enemy', dmg: this.def.dmg, radius: 5.2, pen: 0.5, gravity: 3.6, speed, vehicleMul: 1 });
      FX.flash(m, 95, 0.12, 0xffa64a); FX.sparkBurst(m, { x: dx, y: 0.25, z: dz }, 12, 0xffc070, 7.5, 0.05, 9, 0.45, 1.2);
      const sp = AudioSys.spatial(this.pos); AudioSys.enemyShot('tank', sp.pan, sp.dist);
      this.barrelRecoil = 1.2;
      if (G.stats) G.stats.tankShots = (G.stats.tankShots || 0) + 1;
    }
    // ---- v4: UCAV 「鹞鹰」: high-altitude orbit, target sharing, missile runs ----
    updateUCAV(dt, sees) {
      const p = G.player; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const pd = Math.hypot(dx, dz) || 1;
      const ang = Math.atan2(dz, dx) + this.orbitDir * dt * 0.32;
      const WB0 = G.world.bounds; const tx = clamp(p.pos.x + Math.cos(ang) * 25, WB0.minX + 4, WB0.maxX - 4), tz = clamp(p.pos.z + Math.sin(ang) * 25, WB0.minZ + 4, WB0.maxZ - 4);
      this.pos.x = damp(this.pos.x, tx, 0.5, dt); this.pos.z = damp(this.pos.z, tz, 0.5, dt);
      this.pos.y = damp(this.pos.y, 14.6 + Math.sin(G.runTime * 0.7 + this.seed) * 0.8, 1.1, dt);
      this.turnTo(Math.atan2(dx, dz), dt, 1.7); this.moving = true; this.tactic = 'orbit';
      if (sees) {
        this.lastKnown.copy(p.pos); this.lastSeen = G.runTime;
        this.shareT -= dt;
        if (this.shareT <= 0) {
          this.shareT = 1.3;
          let shared = 0;
          for (const e of G.enemies) if (e !== this && e.alive && !e.def.fly && e.state === 'idle' && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 44) { e.enterCombat(p.pos, 0.6, true); shared++; }
          if (shared > 0 && G.stats) G.stats.ucavShared = (G.stats.ucavShared || 0) + shared;
        }
      }
      this.missileCd -= dt;
      if (sees && this.missileCd <= 0 && pd < 54) {
        this.missileCd = rand(this.def.pause[0], this.def.pause[1]) * ((G.mods && G.mods.bossRage) ? 0.88 : 1);
        this.fireUCAVMissile();
      }
      this.shouldFire = false; this.aimKnown = false;
    }
    fireUCAVMissile() {
      const p = G.player; if (!p) return;
      const m = this.muzzlePos(); const target = { x: p.pos.x, y: p.pos.y + 0.9, z: p.pos.z };
      let dx = target.x - m.x, dy = target.y - m.y, dz = target.z - m.z; const dl = Math.hypot(dx, dy, dz) || 1;
      const speed = 26; dx /= dl; dy /= dl; dz /= dl;
      BP.Director && BP.Director.fireRocket(m, { x: dx * speed, y: dy * speed, z: dz * speed }, { kind: 'ucav', owner: 'enemy', dmg: this.def.dmg, radius: 4.4, pen: 0.35, gravity: 1.2, speed, homing: true, turnRate: 1.05, life: 7.5, vehicleMul: 1 });
      FX.flash(m, 60, 0.09, 0xff8a3d); FX.sparkBurst(m, { x: dx, y: 0.15, z: dz }, 6, 0xff9b54, 5, 0.04, 8, 0.3);
      const sp = AudioSys.spatial(this.pos); AudioSys.enemyShot('ucav', sp.pan, sp.dist);
      BP.toast && BP.toast('UCAV 发射空地导弹 · 用烟幕或掩体切断锁定！', 'danger', 2600);
      BP.radio && BP.radio('小队频道', '空中导弹来袭！进掩体，放烟！', 2200);
      if (G.stats) G.stats.ucavMissiles = (G.stats.ucavMissiles || 0) + 1;
    }
    // ---- v5: air / naval hunters ------------------------------------------
    damagePlayerBullet(dmg, spreadRad, m, kind) {
      const p = G.player; if (!p || p.dead) return false;
      const tx = p.pos.x + (p.vel ? p.vel.x * 0.1 : 0), ty = p.pos.y + (p.vehicleRef ? 1.5 : 1.05), tz = p.pos.z + (p.vel ? p.vel.z * 0.1 : 0);
      let dx = tx - m.x, dy = ty - m.y, dz = tz - m.z; const len = Math.hypot(dx, dy, dz) || 1; dx /= len; dy /= len; dz /= len;
      const a = rand(0, 6.2832), sr = Math.sqrt(Math.random()) * spreadRad;
      dx += Math.cos(a) * sr; dy += Math.sin(a) * sr * 0.65; dz += Math.sin(a * 1.7) * sr; const nl = Math.hypot(dx, dy, dz) || 1; dx /= nl; dy /= nl; dz /= nl;
      const t = clamp((tx - m.x) * dx + (ty - m.y) * dy + (tz - m.z) * dz, 0, 130);
      const cx = m.x + dx * t, cy = m.y + dy * t, cz = m.z + dz * t;
      const vref = p.vehicleRef;
      const hitR = vref ? (vref.type === 'tank' ? 1.9 : vref.type === 'boat' ? 1.9 : 1.5) : 0.55;
      const aimY = p.pos.y + (vref ? (vref.type === 'tank' ? 1.2 : 0.2) : 1.05);
      const miss = Math.hypot(cx - tx, cy - aimY, cz - tz);
      FX.tracer(m, { x: m.x + dx * 95, y: m.y + dy * 95, z: m.z + dz * 95 }, kind === 'jet' ? 0xff8a4a : 0xffd18a, 0.07);
      if (miss < hitR) { p.takeDamage(dmg, m, { zone: 'body' }); return true; }
      return false;
    }
    updateHeli(dt, sees) {
      const p = G.player; if (!p || p.dead) return;
      if (!this._orbitInit) { this._orbitInit = true; this.orbitAng = Math.atan2(this.pos.z - p.pos.z, this.pos.x - p.pos.x); }
      const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const pd = Math.hypot(dx, dz) || 1;
      this.tactic = 'air_hunt';
      this.orbitAng += this.orbitDir * dt * 0.42;
      const R = 27 + Math.sin(G.runTime * 0.23 + this.seed) * 4.5;
      const tx = p.pos.x + Math.cos(this.orbitAng) * R, tz = p.pos.z + Math.sin(this.orbitAng) * R;
      this.pos.x = damp(this.pos.x, tx, 0.72, dt); this.pos.z = damp(this.pos.z, tz, 0.72, dt);
      const tAlt = clamp(p.pos.y + 15 + Math.sin(G.runTime * 0.7 + this.seed) * 2.2, 10, 44);
      this.pos.y = damp(this.pos.y, tAlt, 0.85, dt);
      this.turnTo(Math.atan2(dx, dz), dt, 2.4); this.moving = true;
      const dist3 = Math.hypot(dx, p.pos.y - this.pos.y, dz);
      if (this.airBurst > 0) {
        this.cannonT -= dt;
        if (this.cannonT <= 0) {
          this.cannonT = 60 / this.def.rpm;
          const m = this.muzzlePos();
          this.damagePlayerBullet(this.def.dmg, THREE.MathUtils.degToRad(this.def.spread), m, 'heli');
          if (this.airBurst % 2 === 0) { const sp = AudioSys.spatial(this.pos); AudioSys.enemyShot('heliMG', sp.pan, sp.dist); }
          FX.flash(m, 26, 0.05, 0xffb05a);
          this.airBurst--;
          if (this.airBurst <= 0) this.airBurstPause = rand(this.def.pause[0], this.def.pause[1]);
        }
      } else {
        this.airBurstPause -= dt;
        if (this.airBurstPause <= 0 && dist3 < 82 && this.reaction <= 0) { this.airBurst = randInt(this.def.burst[0], this.def.burst[1]); this.cannonT = 0; }
      }
      this.missileCd -= dt;
      if (this.missileCd <= 0 && dist3 < 76 && this.reaction <= 0) {
        this.missileCd = rand(7.5, 10.5);
        const m = this.muzzlePos(); const speed = 31;
        let mx = p.pos.x - m.x, my = (p.pos.y + 1.0) - m.y, mz = p.pos.z - m.z; const ml = Math.hypot(mx, my, mz) || 1; mx /= ml; my /= ml; mz /= ml;
        BP.Director.fireRocket(m, { x: mx * speed, y: my * speed, z: mz * speed }, { kind: 'heli', owner: 'enemy', dmg: 24, radius: 3.4, pen: 0.4, gravity: 0.8, speed, homing: true, turnRate: 0.82, life: 7, vehicleMul: 1 });
        FX.flash(m, 55, 0.08, 0xff9b54); const sp = AudioSys.spatial(this.pos); AudioSys.enemyShot('ucav', sp.pan, sp.dist);
        if (G.runTime - (G._airThreatToastT || -99) > 3.5) { G._airThreatToastT = G.runTime; BP.toast && BP.toast('「秃鹫」武直发射导弹！机动规避或进掩体', 'danger', 2200); }
        if (G.stats) G.stats.heliMissiles = (G.stats.heliMissiles || 0) + 1;
      }
      this.shouldFire = false; this.aimKnown = false;
    }
    updateJet(dt, sees) {
      const p = G.player; if (!p || p.dead) return;
      const vr = p.vehicleRef;
      const inJet = !!(vr && vr.type === 'jet' && vr.alive);
      const stealth = !!this.def.stealth;
      const jetNm = this.displayName || this.def.name;
      // v0.9: stealth fighters deploy flares against incoming player missiles (PL-15/PL-10).
      this.flareCd = Math.max(0, (this.flareCd || 0) - dt); this.flareT = Math.max(0, (this.flareT || 0) - dt);
      if (stealth) {
        let threat = null;
        for (const r of (G.rockets || [])) {
          if (r.owner !== 'player' || !r.homing || r.life <= 0) continue;
          if (r.target !== this) continue;
          const d = Math.hypot(r.pos.x - this.pos.x, r.pos.y - this.pos.y, r.pos.z - this.pos.z);
          // v0.9: no-escape zone — stealth jets cannot react to missiles already inside ~70m (or reacting after launch < 0.35s)
          if (d < 95 && d > 70) { threat = r; break; }
        }
        if (threat && this.flareCd <= 0) {
          this.flareCd = 9.5; this.flareT = 2.3;
          let broken = 0;
          for (const r of (G.rockets || [])) {
            if (r.owner !== 'player' || !r.homing) continue;
            if (r.target !== this) continue;
            if (Math.hypot(r.pos.x - this.pos.x, r.pos.y - this.pos.y, r.pos.z - this.pos.z) < 120) {
              const fr = (r.spec && r.spec.flareResist) || 0;
              if (fr > 0 && !r._eccmUsed && Math.random() < fr) { r._eccmUsed = true; continue; }
              r.homing = false; r.lostLock = true; broken++;
            }
          }
          FX.flash(this.pos, 150, 0.24, 0xfff0b0);
          FX.shockwave(this.pos, 0.8, 5.6, 0.34, 0xfff2c0);
          FX.sparkBurst(this.pos, { x: 0, y: 1, z: 0 }, 38, 0xffe2a0, 17, 0.14, 12, 0.95);
          if (G.stats) G.stats.enemyFlares = (G.stats.enemyFlares || 0) + 1;
          if (G.runTime - (this._flareToastT || -99) > 8) { this._flareToastT = G.runTime; BP.toast && BP.toast(`${jetNm}释放干扰弹！${broken ? '导弹已丢失锁定 — 切 Q PL-10 或机炮追尾' : '注意重新锁定'}`, 'warn', 2600); }
        }
      }
      if (!this._orbitInit) { this._orbitInit = true; this.orbitAng = Math.atan2(this.pos.z - p.pos.z, this.pos.x - p.pos.x); }
      this.tactic = 'air_strike';
      this.orbitAng += this.orbitDir * dt * (inJet ? 0.86 : (stealth ? 0.62 : 0.54));
      const R = inJet ? 72 + Math.sin(G.runTime * 0.21 + this.seed) * 10 : (stealth ? 64 : 54) + Math.sin(G.runTime * 0.17 + this.seed) * 8;
      const tx = p.pos.x + Math.cos(this.orbitAng) * R, tz = p.pos.z + Math.sin(this.orbitAng) * R;
      const prevX = this.pos.x, prevZ = this.pos.z;
      const dampK = inJet ? 2.35 : 1.65;
      this.pos.x = damp(this.pos.x, tx, dampK, dt); this.pos.z = damp(this.pos.z, tz, dampK, dt);
      const tAlt = inJet ? clamp(p.pos.y + (stealth ? 5 : 10) + Math.sin(G.runTime * 0.41 + this.seed) * 4, 18, 80)
        : clamp(p.pos.y + 25 + Math.sin(G.runTime * 0.41 + this.seed) * 3, 20, 52);
      this.pos.y = damp(this.pos.y, tAlt, inJet ? 1.9 : 1.2, dt);
      const vx = this.pos.x - prevX, vz = this.pos.z - prevZ; if (Math.hypot(vx, vz) > 0.01) this.turnTo(Math.atan2(vx, vz), dt, inJet ? 4.4 : 3.2);
      this.moving = true;
      const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const dist3 = Math.hypot(dx, p.pos.y - this.pos.y, dz);
      if (dist3 < (inJet ? 58 : 42) && this.reaction <= 0) {
        this.cannonT -= dt;
        if (this.cannonT <= 0) {
          this.cannonT = stealth ? 0.11 : 0.14; const m = this.muzzlePos();
          this.damagePlayerBullet(stealth ? 8 : 6, THREE.MathUtils.degToRad(stealth ? 2.6 : 3.2), m, 'jet');
          if (Math.random() < 0.35) { const sp = AudioSys.spatial(this.pos); AudioSys.enemyShot('jet', sp.pan, sp.dist); }
        }
      }
      this.missileCd -= dt;
      if (this.missileCd <= 0 && dist3 < (stealth ? 132 : 100) && this.reaction <= 0) {
        this.missileCd = rand(this.def.pause[0], this.def.pause[1]);
        const m = this.muzzlePos(); const speed = stealth ? 62 : 40;
        let px = p.pos.x, py = p.pos.y + 1.0, pz = p.pos.z;
        if (inJet && vr) { px += (vr.velX || 0) * 0.32; pz += (vr.velZ || 0) * 0.32; py += (vr.velY || 0) * 0.32; }
        let mx = px - m.x, my = py - m.y, mz = pz - m.z; const ml = Math.hypot(mx, my, mz) || 1; mx /= ml; my /= ml; mz /= ml;
        BP.Director.fireRocket(m, { x: mx * speed, y: my * speed, z: mz * speed }, { kind: 'jet', owner: 'enemy', dmg: stealth ? 44 : 28, radius: 3.8, pen: 0.45, gravity: 0.5, speed, homing: true, turnRate: stealth ? 0.8 : 0.58, life: 8.5, vehicleMul: 1 });
        FX.flash(m, 60, 0.08, 0xffa25c); const sp = AudioSys.spatial(this.pos); AudioSys.enemyShot('jet', sp.pan, sp.dist);
        if (G.runTime - (G._airThreatToastT || -99) > 3.5) { G._airThreatToastT = G.runTime; BP.toast && BP.toast(`${jetNm}发射空空导弹！${inJet ? '按 C 放干扰弹' : '烟幕或建筑可断锁'}`, 'danger', 2300); }
        if (G.stats) G.stats.jetMissiles = (G.stats.jetMissiles || 0) + 1;
      }
      this.shouldFire = false; this.aimKnown = false;
    }
    updateBoat(dt, sees) {
      const p = G.player; if (!p || p.dead) return;
      if (!this._orbitInit) { this._orbitInit = true; this.orbitAng = Math.atan2(this.pos.z - p.pos.z, this.pos.x - p.pos.x); }
      this.tactic = 'sea_hunt';
      const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const pd = Math.hypot(dx, dz) || 1;
      this.orbitAng += this.boatOrbitDir * dt * 0.36;
      const R = 30 + Math.sin(G.runTime * 0.23 + this.seed) * 5;
      let tx = p.pos.x + Math.cos(this.orbitAng) * R, tz = p.pos.z + Math.sin(this.orbitAng) * R;
      tx = clamp(tx, 64, 410); tz = clamp(tz, -400, 410);
      for (const o of (G.world.seaObstacles || [])) { const ddx = tx - o.x, ddz = tz - o.z, dd = Math.hypot(ddx, ddz) || 1; const min = o.r + 4; if (dd < min) { tx = o.x + ddx / dd * min; tz = o.z + ddz / dd * min; } }
      if (BP.ISLAND) { const I = BP.ISLAND, ddx = tx - I.x, ddz = tz - I.z; const e = (ddx * ddx) / ((I.rx + 6) * (I.rx + 6)) + (ddz * ddz) / ((I.rz + 6) * (I.rz + 6)); if (e < 1) { const dd = Math.hypot(ddx, ddz) || 1; tx = I.x + ddx / dd * (I.rx + 8); tz = I.z + ddz / dd * (I.rz + 8); } }
      if (!this.boatWp) this.boatWp = { x: tx, z: tz };
      this.boatWp.x = damp(this.boatWp.x, tx, 0.7, dt); this.boatWp.z = damp(this.boatWp.z, tz, 0.7, dt);
      const wx = this.boatWp.x - this.pos.x, wz = this.boatWp.z - this.pos.z; const wd = Math.hypot(wx, wz) || 1;
      this.turnTo(Math.atan2(wx, wz), dt, 0.95);
      const spd = this.def.speed * (wd < 7 ? 0.5 : 1);
      const nx = this.pos.x + Math.sin(this.yaw) * spd * dt, nz = this.pos.z + Math.cos(this.yaw) * spd * dt;
      const safe = (x, z) => {
        if (x < 57.5 && Math.abs(z) < 48) return false;
        if (x > 178 || x < 44 || Math.abs(z) > 135) return false;
        if (BP.onLand && BP.onLand(x, z)) return false; // v6: avoid beaching on the jungle island
        for (const o of (G.world.seaObstacles || [])) if (Math.hypot(x - o.x, z - o.z) < o.r + 2.8) return false;
        return true;
      };
      if (safe(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
      else if (safe(nx, this.pos.z)) this.pos.x = nx;
      else if (safe(this.pos.x, nz)) this.pos.z = nz;
      else { this.boatWp = null; this.yaw += 0.9 * dt * 3; }
      this.pos.y = -0.58 + Math.sin(G.runTime * 2.2 + this.seed) * 0.06;
      this.moving = true;
      if (this.turret) { const rel = Math.atan2(dx, dz) - this.yaw; this.turret.rotation.y = angleLerp(this.turret.rotation.y, rel, 1 - Math.exp(-6 * dt)); }
      this.turretCd -= dt;
      const inRange = pd < 92 || (p.vehicleRef && p.vehicleRef.type === 'boat' && pd < 118);
      if (this.turretCd <= 0 && this.reaction <= 0 && inRange) {
        this.turretCd = rand(this.def.pause[0], this.def.pause[1]);
        const m = this.muzzlePos(); const speed = 40;
        const tx2 = p.pos.x + (p.vel ? p.vel.x * 0.25 : 0), ty2 = p.pos.y + 1.0, tz2 = p.pos.z + (p.vel ? p.vel.z * 0.25 : 0);
        const sx = tx2 - m.x, sy = ty2 - m.y, sz = tz2 - m.z; const sd = Math.hypot(sx, sz) || 1;
        const T = clamp(sd / speed, 0.4, 2.4), grav = 3.2;
        const vy = (sy + 0.5 * grav * T * T) / T;
        const spread = 0.038 * (this.def.spread / 2.2) * sd;
        BP.Director.fireRocket(m, { x: sx / T + rand(-1, 1) * spread, y: vy + rand(-.6, .6), z: sz / T + rand(-1, 1) * spread }, { kind: 'boat', owner: 'enemy', dmg: this.def.dmg, radius: 3.8, pen: 0.42, gravity: grav, speed, life: 4.5, vehicleMul: 1 });
        FX.flash(m, 48, 0.09, 0xffb05a); FX.sparkBurst(m, { x: Math.sin(this.yaw), y: .2, z: Math.cos(this.yaw) }, 8, 0xffc070, 6, .05, 8, .35);
        const sp = AudioSys.spatial(this.pos); AudioSys.enemyShot('boat', sp.pan, sp.dist);
        if (G.stats) G.stats.boatShots = (G.stats.boatShots || 0) + 1;
      }
      this.shouldFire = false; this.aimKnown = false;
    }
    // ---- v4/v8: coordinated Kamikaze loitering-munition swarm 「蜂群」 --------
    pickSwarmTarget() {
      const p = G.player; if (!p) { this.swarmTarget = null; return; }
      const cands = [];
      if (!p.dead) cands.push(p);
      for (const a of G.allies) if (a.alive && !a.downed) cands.push(a);
      if (!cands.length) { this.swarmTarget = null; return; }
      const counts = new Map();
      for (const e of G.enemies) if (e.alive && e.isKamikaze && e !== this && e.swarmTarget) counts.set(e.swarmTarget, (counts.get(e.swarmTarget) || 0) + 1);
      const role = this.swarmRole; let best = cands[0], bs = -1e9;
      for (const c of cands) {
        const d = Math.hypot(c.pos.x - this.pos.x, c.pos.z - this.pos.z);
        let sc = -Math.abs(d - ((role === 'flankL' || role === 'flankR') ? 14 : 9)) * 0.25;
        if (c === p) sc += 6;
        sc -= (counts.get(c) || 0) * 10;
        if (role === 'lead' || role === 'decoy') sc = (c === p ? 12 : -d * 0.2) - (counts.get(c) || 0) * 1.5;
        if (role === 'flankL' && c !== p) sc += (c.pos.x < p.pos.x ? 5 : -4);
        if (role === 'flankR' && c !== p) sc += (c.pos.x > p.pos.x ? 5 : -4);
        if (sc > bs) { bs = sc; best = c; }
      }
      this.swarmTarget = best;
    }
    updateKamikaze(dt, sees) {
      const p = G.player; if (!p) return;
      this.swarmTargetT -= dt;
      const tgt0 = this.swarmTarget;
      if (!tgt0 || this.swarmTargetT <= 0 || tgt0.dead || tgt0.downed || tgt0.alive === false) { this.pickSwarmTarget(); this.swarmTargetT = 0.9 + (this.swarmSlot % 4) * 0.19; }
      const tgt = this.swarmTarget || p;
      const tx = tgt.pos.x, tz = tgt.pos.z, ty = tgt.pos.y + 1.05;
      const dx = tx - this.pos.x, dz = tz - this.pos.z; const td = Math.hypot(dx, dz) || 1;
      const ux = dx / td, uz = dz / td, perpX = -uz, perpZ = ux;
      const role = this.swarmRole;
      if (this.evadeT > 0) this.evadeT -= dt;
      this.swarmT -= dt;
      let desiredX = tx, desiredZ = tz, alt = 2.5, speed = this.def.speed, faceTarget = false;
      if (role === 'lead') {
        // 领航机：14-16m 高空盘旋、标记目标；9.5 秒后或重伤后转入俯冲
        if (this.swarmPhase !== 'attack' && this.swarmPhase !== 'evade') this.swarmPhase = 'paint';
        if (this.swarmPhase === 'paint') {
          const R = 14.5 + Math.sin(G.runTime * 0.7 + this.seed) * 1.4;
          const ang = Math.atan2(dz, dx) + 0.55 * this.swarmAxis;
          desiredX = tx + Math.cos(ang) * R; desiredZ = tz + Math.sin(ang) * R;
          alt = 8.2 + Math.sin(G.runTime * 1.3 + this.seed) * 0.9; speed = this.def.speed * 0.9; faceTarget = true;
          this.paintedT = 0.5; if (this.swarmGroup) this.swarmGroup.paintedT = 0.5;
          if (this.swarmT <= -9.5 || this.hp < this.maxHp * 0.45) this.swarmPhase = 'attack';
        } else { desiredX = tx + perpX * this.swarmAxis * 2.2; desiredZ = tz + perpZ * this.swarmAxis * 2.2; alt = 1.35; speed = this.def.speed * 1.36; }
      } else if (role === 'decoy') {
        // 诱饵机：先做 11m 高速佯动吸引火力，佯动结束后从侧后方切入
        if (this.swarmPhase !== 'attack' && this.swarmPhase !== 'evade') this.swarmPhase = this.feintT > 0 ? 'feint' : 'attack';
        if (this.swarmPhase === 'feint') {
          this.feintT -= dt;
          const R = 11.2 + Math.sin(G.runTime * 2.0 + this.seed) * 1.1;
          const ang = (this.seed + G.runTime * 1.15 * this.swarmAxis);
          desiredX = tx + Math.cos(ang) * R; desiredZ = tz + Math.sin(ang) * R;
          alt = 5.1 + Math.sin(G.runTime * 3.1 + this.seed) * 1.0; speed = this.def.speed * 1.1; faceTarget = true;
          if (this.feintT <= 0) this.swarmPhase = 'attack';
        } else { desiredX = tx - perpX * this.swarmAxis * 1.5; desiredZ = tz - perpZ * this.swarmAxis * 1.5; alt = 1.2; speed = this.def.speed * 1.38; }
      } else {
        // 主攻 / 两翼：在 20m 外错时待机，按 swarmDelay 依次进入；两翼保持切向偏移再收拢
        const isFlank = role === 'flankL' || role === 'flankR';
        if (this.swarmPhase === 'muster') {
          if (this.swarmT > 0) {
            const R = 20 + (this.swarmSlot % 3) * 2.1;
            const ang = Math.atan2(dz, dx) + 0.4 * this.swarmAxis;
            desiredX = tx + Math.cos(ang) * R; desiredZ = tz + Math.sin(ang) * R;
            alt = 4.4 + Math.sin(G.runTime * 1.7 + this.seed) * 0.8; speed = this.def.speed * 0.74; faceTarget = true;
          } else this.swarmPhase = 'attack';
        }
        if (this.swarmPhase === 'attack') {
          const side = role === 'flankL' ? -1 : role === 'flankR' ? 1 : this.swarmAxis;
          const off = isFlank ? clamp(td - 8, 0, 13) * 0.74 * side : Math.sin(G.runTime * 2.4 + this.seed) * clamp(td - 8, 0, 12) * 0.12;
          desiredX = tx + perpX * off; desiredZ = tz + perpZ * off;
          alt = td < 9 ? 1.15 + (this.swarmSlot % 2) * 0.3 : 3.6 + (this.swarmSlot % 3) * 0.35 + Math.sin(G.runTime * 2.6 + this.seed) * 0.5;
          speed = this.def.speed * (td < 9 ? 1.38 : 1.12);
        }
      }
      // 受击规避：横向抖振 + 提速 + 拉升，打乱玩家预瞄
      if (this.evadeT > 0) {
        desiredX += perpX * this.evadeSide * 4.4; desiredZ += perpZ * this.evadeSide * 4.4; alt += 1.3; speed *= 1.16;
        this.swarmPhase = 'evade'; faceTarget = false;
      } else if (this.swarmPhase === 'evade') this.swarmPhase = 'attack';
      const engage = this.swarmPhase === 'attack' || this.swarmPhase === 'evade';
      // 蜂群间距：相互排斥 + 高度分层，避免叠在一起
      const members = this.swarmGroup ? this.swarmGroup.members : null;
      if (members) for (let i = 0; i < members.length; i++) {
        const o = members[i]; if (o === this || !o.alive) continue;
        const sx = this.pos.x - o.pos.x, sz = this.pos.z - o.pos.z; const sd = Math.hypot(sx, sz);
        if (sd > 0.01 && sd < 2.7) { const push = (2.7 - sd) * 1.8; desiredX += sx / sd * push; desiredZ += sz / sd * push; if (Math.abs(this.pos.y - o.pos.y) < 1.1) alt += (this.swarmSlot > o.swarmSlot ? 1 : -1) * 0.75; }
      }
      const wx = desiredX - this.pos.x, wz = desiredZ - this.pos.z;
      let wantYaw = Math.atan2(wx, wz);
      if (faceTarget && td < 22) wantYaw = Math.atan2(dx, dz);
      this.turnTo(wantYaw, dt, role === 'lead' ? 2.8 : 4.3);
      const stableOrbit = this.swarmPhase === 'paint' || this.swarmPhase === 'feint' || this.swarmPhase === 'muster';
      const wob = Math.sin(G.runTime * (stableOrbit ? 2.2 : 6.4) + this.seed) * (stableOrbit ? 0.16 : (this.swarmPhase === 'evade' ? 0.3 : 0.12));
      const nx = this.pos.x + Math.sin(this.yaw + wob) * speed * dt, nz = this.pos.z + Math.cos(this.yaw + wob) * speed * dt;
      const inHarbor = nx > -50 && nx < 64 && nz > -44 && nz < 44;
      const inIsland = nx > 62 && nx < 152 && nz > 40 && nz < 102;
      if (inHarbor || inIsland) { this.pos.x = nx; this.pos.z = nz; }
      else { this.pos.x = clamp(nx, 62, 150); this.pos.z = clamp(nz, 42, 100); }
      const wantAlt = clamp(alt, 0.85, 9.8);
      this.pos.y = damp(this.pos.y, wantAlt, engage ? 4.0 : 1.8, dt);
      this.tactic = 'swarm-' + (this.swarmRole === 'strike' ? (this.swarmPhase === 'muster' ? 'muster' : 'strike') : this.swarmRole) + (this.swarmPhase === 'evade' ? '-evade' : '');
      this.moving = true;
      if (this.shadow) { const fl = BP.floorAt(this.pos.x, this.pos.z, 1, 2); this.shadow.position.set(this.pos.x, Math.max(0.04, fl + 0.04), this.pos.z); this.shadow.visible = true; }
      const d2 = Math.hypot(tx - this.pos.x, tz - this.pos.z), dy = Math.abs(this.pos.y - ty);
      if (engage && ((d2 < 1.35 && dy < 1.55) || (d2 < 3.0 && dy < 2.0 && Math.random() < dt * 3.4))) this.detonate();
    }
    detonate() {
      if (!this.alive) return;
      const pos = { x: this.pos.x, y: Math.max(0.3, this.pos.y), z: this.pos.z }; const radius = 3.4;
      FX.explosion(pos, radius); const sp = AudioSys.spatial(pos); AudioSys.explosion(sp.pan, sp.dist);
      const p = G.player;
      for (const a of G.allies) if (a.alive && !a.downed && Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) < radius * 0.75) a.takeDamage(20, pos);
      if (p && !p.dead) { const d = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z); if (d < radius) p.takeDamage((1 - d / radius) * 30 + 8, pos, { zone: 'body' }); }
      for (const e of G.enemies) if (e !== this && e.alive && e.def.fly && Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z) < 2.4) e.takeDamage(40, 'chest', { weapon: { pen: 0.2, name: '巡飞弹殉爆' }, sourceType: 'enemy' });
      this.alive = false; this.deathT = 0; this.hitMeshes = []; this.releaseCover();
      if (this.group) this.group.visible = false; if (this.shadow) this.shadow.visible = false;
      if (G.stats) G.stats.enemyDroneHits = (G.stats.enemyDroneHits || 0) + 1;
    }
    updateBoss(dt, sees) {
      const p = G.player; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const pd = Math.hypot(dx, dz) || 1;
      // move to preferred range ring, strafing
      if (this.pathTimer <= 0) {
        this.pathTimer = 1.25;
        const toBossX = this.pos.x - p.pos.x, toBossZ = this.pos.z - p.pos.z; const inv = 1 / (Math.hypot(toBossX, toBossZ) || 1);
        const pref = this.phase === 2 ? 9.5 : 16;
        const strafe = Math.sin(G.runTime * 0.8 + this.seed) * 4.5;
        const tx0 = p.pos.x + toBossX * inv * pref + (-toBossZ * inv) * strafe, tz0 = p.pos.z + toBossZ * inv * pref + (toBossX * inv) * strafe;
        const c = this.relocateBossArena(tx0, tz0); const nf = BP.navNearestFree(c.x, c.z, 4);
        this.setPath(nf.x, nf.z);
      }
      this.moveAlongPath(dt, this.def.speed * (this.phase === 2 ? 1.35 : 1));
      this.turnTo(Math.atan2(dx, dz), dt, 7);
      this.tactic = this.phase === 2 ? 'phase2' : 'push';
      this.shouldFire = (sees || this.lostT < 1.5) && pd <= this.def.range + 12 && this.reaction <= 0; this.aimKnown = !sees;
    }
    updateShockwave(dt) {
      if (this.phase !== 2) return;
      this.shockCd -= dt;
      if (this.shockCd <= 0) {
        this.shockCd = 6.4;
        const p = G.player; const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
        FX.shockwave({ x: this.pos.x, y: this.pos.y + 0.4, z: this.pos.z }, 0.7, 8.0, 0.5, 0xff5b32);
        FX.sparkBurst({ x: this.pos.x, y: this.pos.y + 0.6, z: this.pos.z }, { x: 0, y: 1, z: 0 }, 26, 0xff6b3d, 9, 0.07, 5, 0.55);
        const sp = AudioSys.spatial(this.pos); AudioSys.explosion(sp.pan, sp.dist);
        if (d < 7.6) {
          const nx = (p.pos.x - this.pos.x) / (d || 1), nz = (p.pos.z - this.pos.z) / (d || 1);
          p.takeDamage(26, this.pos, { zone: 'body' }); p.vel.x += nx * 9; p.vel.z += nz * 9; p.vel.y = Math.max(p.vel.y, 3.4); p.onGround = false;
        }
        if (G.stats) G.stats.bossShocks = (G.stats.bossShocks || 0) + 1;
      }
    }
    updateShooting(dt, sees) {
      if (!this.alive) return;
      if (this.isVehicle || this.isUCAV || this.isKamikaze || this.isHeli || this.isJet || this.isBoat) return; // handled in dedicated update paths
      // laser snipers: charge visible warning then one heavy shot
      if (this.def.laser) {
        if (this.shouldFire && sees && this.reaction <= 0) {
          const m = this.muzzlePos(), t = G.player.pos;
          if (this.aimCharge <= 0) { this.aimCharge = 0.95; this.laserT = 0; if (this.laser) this.laser.visible = true; }
          this.aimCharge -= dt;
          // update laser endpoint to player's chest while charging (slight wobble)
          if (this.laser) {
            const pos = this.laser.geometry.attributes.position;
            const ex = t.x + Math.sin(G.time * 17 + this.seed) * 0.08, ey = t.y + G.player.eyeHeight * 0.72, ez = t.z + Math.cos(G.time * 13 + this.seed) * 0.08;
            if (Number.isFinite(m.x + m.y + m.z + ex + ey + ez)) { pos.setXYZ(0, m.x, m.y, m.z); pos.setXYZ(1, ex, ey, ez); pos.needsUpdate = true; }
            this.laser.material.opacity = 0.45 + 0.35 * Math.sin(G.time * 20);
          }
          if (this.aimCharge <= 0) { this.fireOneShot(true, sees); this.burstLeft = 0; this.burstPause = rand(this.def.pause[0], this.def.pause[1]); if (this.laser) this.laser.visible = false; this.aimCharge = 0; this.shotTimer = 0.25; }
        } else {
          this.aimCharge = 0; if (this.laser && this.laser.visible) this.laser.visible = false;
        }
        return;
      }
      if (!this.shouldFire) { if (this.burstLeft > 0 && this.aimKnown === false && !sees) this.burstLeft = 0; return; }
      if (this.shotTimer > 0) return;
      if (this.burstLeft <= 0) {
        if (this.burstPause > 0) return;
        this.burstLeft = randInt(this.def.burst[0], this.def.burst[1]);
        if (this.isBoss && this.phase === 2) this.burstLeft = Math.ceil(this.burstLeft * 1.15);
        if (this.squadRole === 'base' && !this.isBoss) this.burstLeft = Math.ceil(this.burstLeft * 1.16);
        if (this.squadRole === 'maneuver' && !this.isBoss) this.burstLeft = Math.max(2, Math.floor(this.burstLeft * 0.8));
      }
      this.fireOneShot(false, sees);
      this.burstLeft--;
      const rpm = this.def.rpm * (this.isBoss && this.phase === 2 ? 1.22 : 1);
      this.shotTimer = 60 / rpm;
      if (this.burstLeft <= 0) {
        const pm = this.def.pause;
        this.burstPause = rand(pm[0], pm[1]) * (this.isBoss && this.phase === 2 ? 0.68 : 1) + (this.suppressed > 0.4 ? 0.35 : 0);
      }
    }
    muzzlePos() {
      if (this.isVehicle) {
        const ty = this.turretYaw !== undefined ? this.turretYaw : this.yaw; const fx = Math.sin(ty), fz = Math.cos(ty);
        return { x: this.pos.x + fx * 4.95, y: this.pos.y + 2.28, z: this.pos.z + fz * 4.95 };
      }
      if (this.isHeli || this.isJet) {
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
        const fwd = this.isHeli ? 1.6 : 2.4, down = this.isHeli ? -0.4 : 0.0;
        return { x: this.pos.x + fx * fwd + rx * 1.1, y: this.pos.y + down, z: this.pos.z + fz * fwd + rz * 1.1 };
      }
      if (this.isBoat) {
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        return { x: this.pos.x + fx * 3.2, y: this.pos.y + 1.78, z: this.pos.z + fz * 3.2 };
      }
      if (this.isUCAV) {
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
        return { x: this.pos.x + fx * 0.55 + rx * 1.55, y: this.pos.y - 0.42, z: this.pos.z + fz * 0.55 + rz * 1.55 };
      }
      const s = this.def.fly ? 1 : (this.def.scale || 1); const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      if (this.def.fly) return { x: this.pos.x + fx * 0.55 + rx * 0.3, y: this.pos.y - 0.15, z: this.pos.z + fz * 0.55 + rz * 0.3 };
      return { x: this.pos.x + fx * 0.95 * s + rx * 0.3 * s, y: this.pos.y + 1.34 * s, z: this.pos.z + fz * 0.95 * s + rz * 0.3 * s };
    }
    fireOneShot(sniper = false, sees = false) {
      const p = G.player; if (!p) return;
      const m = this.muzzlePos(); const s = this.def.scale || 1;
      const target = { x: p.pos.x, y: p.pos.y + p.eyeHeight * 0.74, z: p.pos.z };
      if (this.aimKnown || !sees) { target.x = this.lastKnown.x; target.y = (this.lastKnown.y || 1) - 0.2 + rand(-0.5, 0.7); target.z = this.lastKnown.z; }
      const d0 = Math.hypot(target.x - m.x, target.y - m.y, target.z - m.z);
      let spread = (sniper ? 0.42 : this.def.spread) * ((G.mods && G.mods.enemySpreadMul) || 1) * (this.moving && !this.isBoss ? 1.28 : 1) * (this.suppressed > 0.3 ? 1.35 : 1);
      if (this.aimKnown) spread *= 1.75;
      if (this.isBoss && this.phase === 2) spread *= 0.85;
      if (smokeBlocks(m.x, m.y, m.z, target.x, target.y, target.z)) spread *= 2.2;
      if (p.sliding) spread *= 1.15; if (p.crouched) spread *= 1.02;
      const dx = target.x - m.x, dy = target.y - m.y, dz = target.z - m.z; const dl = Math.hypot(dx, dy, dz) || 1;
      const fx = dx / dl, fy = dy / dl, fz = dz / dl;
      // orthonormal right/up for spread offset
      let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
      const ux = -fy * rz, uy = fy * rx - fx * rz, uz = fx * rz; // cross(f, right) approx
      const spr = THREE.MathUtils.degToRad(spread);
      const ox = gauss() * spr * dl * 0.55, oy = gauss() * spr * dl * 0.55;
      let dirx = fx + rx * ox - fy * fx * 0, diry = fy + oy, dirz = fz + rz * ox; // vertical offset in world y is fine at these ranges
      const nl = Math.hypot(dirx, diry, dirz); dirx /= nl; diry /= nl; dirz /= nl;
      // world collision
      let wT = 110, wHit = null;
      for (const c of G.world.colliders) {
        if (!c.blocksBullets || c.destroyed) continue;
        const h = BP.rayAABB(m.x, m.y, m.z, dirx, diry, dirz, c, wT);
        if (h && h.t < wT) { wT = h.t; wHit = c; }
      }
      // player capsule test (closest approach to torso + head spheres)
      let hit = null, hitHead = false;
      const testSphere = (cx, cy, cz, r) => {
        const vx = cx - m.x, vy = cy - m.y, vz = cz - m.z; const t = vx * dirx + vy * diry + vz * dirz;
        if (t < 0.3 || t > wT + 0.05) return null;
        const px = m.x + dirx * t - cx, py = m.y + diry * t - cy, pz = m.z + dirz * t - cz; const d2 = px * px + py * py + pz * pz;
        return d2 <= r * r ? { t, d: Math.sqrt(d2) } : null;
      };
      const headY = p.pos.y + (p.prone ? 0.38 : p.sliding ? 0.72 : p.eyeHeight * 0.93);
      const bodyY = p.pos.y + (p.prone ? 0.22 : p.sliding ? 0.45 : p.crouched ? 0.72 : 0.98);
      const bodyR = p.prone ? 0.36 : p.crouched ? 0.42 : 0.46;
      const hh = testSphere(p.pos.x, headY, p.pos.z, 0.24);
      const hb = testSphere(p.pos.x, bodyY, p.pos.z, bodyR);
      if (hb && hb.t < wT + 0.05) { hit = hb; hitHead = false; }
      if (hh && hh.t < wT + 0.05 && (!hit || hh.t < hit.t) && (!hb || Math.abs(hh.t - hb.t) < 0.5)) { hit = hh; hitHead = true; }
      // near miss suppression
      if (!hit) {
        const vx = p.pos.x - m.x, vy = (bodyY) - m.y, vz = p.pos.z - m.z; const t = clamp(vx * dirx + vy * diry + vz * dirz, 0, wT);
        const qx = m.x + dirx * t - p.pos.x, qy = m.y + diry * t - bodyY, qz = m.z + dirz * t - p.pos.z; const nd = Math.hypot(qx, qy, qz);
        if (t > 0 && nd < 1.35) {
          p.suppressed = Math.min(1.3, p.suppressed + (nd < 0.85 ? 0.3 : 0.17) * (this.aimKnown ? 1.15 : 1));
          if (nd < 0.95 && Math.random() < 0.4) { const sp = AudioSys.spatial(this.pos); AudioSys.whiz(sp.pan); }
        }
      }
      let end;
      if (hit) {
        end = { x: p.pos.x, y: hitHead ? headY : bodyY, z: p.pos.z };
        let dmg = this.def.dmg * (0.9 + Math.min(4, Math.max(0, G.threat || 0)) * 0.026) * (hitHead ? 1.32 : 1) * ((G.mods && G.mods.enemyDmgMul) || 1);
        if (this.aimKnown) dmg *= 0.65;
        p.takeDamage(dmg, this.pos, { zone: hitHead ? 'head' : 'body' });
        FX.sparkBurst(end, { x: -dirx, y: 0.3, z: -dirz }, 3, 0xffb06a, 2.5, 0.03, 8, 0.25);
        if (G.stats) G.stats.timesHit = (G.stats.timesHit || 0) + 1;
      } else if (wHit !== undefined && wT < 108) {
        end = { x: m.x + dirx * wT, y: m.y + diry * wT, z: m.z + dirz * wT };
        FX.sparkBurst(end, null, 2, 0xffb05a, 3, 0.03, 9, 0.25);
      } else end = { x: m.x + dirx * 70, y: m.y + diry * 70, z: m.z + dirz * 70 };
      FX.tracer(m, end, this.def.laser ? 0xff5a4a : (this.isBoss ? 0xff7740 : 0xff9c5c), this.def.laser ? 0.12 : 0.06);
      const sp = AudioSys.spatial(this.pos);
      AudioSys.enemyShot(this.type === 'hvt' ? 'rifleman' : this.type, sp.pan, sp.dist);
      // occasional ally hit (makes squadmates feel vulnerable)
      if (!hit && !this.isBoss && Math.random() < 0.07) {
        let bestA = null, bd = 9;
        for (const a of G.allies) if (a.alive && !a.downed) { const dd = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z); if (dd < bd) { bd = dd; bestA = a; } }
        if (bestA && !BP.lineBlocked(m.x, m.y, m.z, bestA.pos.x, bestA.pos.y + 1.2, bestA.pos.z, 0)) bestA.takeDamage(this.def.dmg * 0.7, this.pos);
      }
    }
    takeDamage(dmg, zone = 'chest', opts = {}) {
      if (!this.alive) return { dealt: 0, killed: false, head: false };
      const pen = clamp((opts.weapon && opts.weapon.pen) ?? 0.2, 0, 0.95);
      let final;
      // v0.15 防空规则：步枪/冲锋枪/手枪等轻武器打不到高速空中目标，只有 MANPADS、机炮、导弹等防空武器有效
      if (this.def.armorClass === 'air' && pen < 0.42 && !(opts.weapon && opts.weapon.antiAir)) {
        this.lastHitInfo = { source: opts.sourceType || 'other', head: false, weaponName: opts.weapon && opts.weapon.name ? opts.weapon.name : '轻武器', byPlayer: opts.sourceType === 'player' };
        if (G.runTime - (this.airRicochetToastT || -99) > 3.8) {
          this.airRicochetToastT = G.runTime;
          FX.sparkBurst({ x: this.pos.x, y: this.pos.y, z: this.pos.z }, { x: 0, y: 1, z: 0 }, 4, 0xbfd7e0, 3.2, 0.03, 6, 0.22);
          BP.toast && BP.toast('轻武器无法命中空中目标 · 换 QW-2 便携防空导弹，或登上直-9 / 歼-20 空战', 'warn', 2400);
        }
        return { dealt: 0, killed: false, head: false, ricochet: true };
      }
      if (this.def.armorClass === 'vehicle') {
        // small arms ricochet off MBT armour; only AT rockets / autocannon / HEAT can penetrate
        if (pen < 0.4) {
          this.lastHitInfo = { source: opts.sourceType || 'other', head: false, weaponName: opts.weapon && opts.weapon.name ? opts.weapon.name : '轻武器', byPlayer: opts.sourceType === 'player' };
          if (this.state === 'idle' || this.state === 'search') this.enterCombat(G.player.pos, 0.2, false);
          if (G.runTime - this.ricochetToastT > 3.5) {
            this.ricochetToastT = G.runTime;
            FX.sparkBurst({ x: this.pos.x, y: this.pos.y + 1.7, z: this.pos.z }, { x: 0, y: 1, z: 0 }, 6, 0xffd27a, 3.6, 0.035, 8, 0.28);
            BP.toast && BP.toast('跳弹！轻武器打不穿主战坦克 · 换 AT-9 / 榴弹，或绕后打引擎舱', 'warn', 2400);
          }
          return { dealt: 0, killed: false, head: false, ricochet: true };
        }
        const zMul = zone === 'engine' ? 1.75 : zone === 'turret' ? 1.12 : zone === 'track' ? 0.55 : 0.82;
        final = dmg * zMul * (1 - this.def.armor * (1 - pen));
        if (G.stats && zone === 'engine') G.stats.tankEngineHits = (G.stats.tankEngineHits || 0) + 1;
      } else {
        const armorFactor = this.def.armor * (1 - pen);
        let mul = 1;
        if (this.def.armorClass === 'air' && zone === 'limb') mul = 0.65;
        final = dmg * (1 - armorFactor) * mul;
        if (this.isBoss && this.phase === 2) final *= 1.06;
      }
      final = Math.max(1, final);
      this.hp -= final;
      this.lastHitInfo = { source: opts.sourceType || (opts.melee ? 'melee' : 'other'), head: zone === 'head', weaponName: opts.weapon && opts.weapon.name ? opts.weapon.name : '未知', byPlayer: opts.sourceType === 'player' || opts.sourceType === 'grenade' || opts.melee, zone };
      if (this.state === 'idle' || this.state === 'search') this.enterCombat(G.player.pos, 0.16, false);
      // v8 swarm: effective hits make a loitering munition jink and press the attack early
      if (this.isKamikaze && final > 0 && this.hp > 0) {
        this.evadeT = 1.15; this.evadeSide = Math.random() < 0.5 ? -1 : 1; this.swarmPhase = 'evade'; this.swarmT = 0;
        if (G.stats) G.stats.swarmEvasions = (G.stats.swarmEvasions || 0) + 1;
      }
      // v4: battle drill — troops receiving effective fire immediately re-hug cover instead of standing in the open
      if (!this.isVehicle && !this.isBoss && final > 8) {
        if (this.coverTimer > 0.9 && Math.random() < 0.5) this.coverTimer = 0.12;
        if (this.state === 'combat') this.reaction = Math.max(0, this.reaction - 0.18);
      }
      if (this.isBoss && this.phase === 1 && this.hp <= this.maxHp * 0.5 && this.hp > 0) this.enterPhase2();
      let killed = false;
      if (this.hp <= 0) { this.hp = 0; this.kill(this.lastHitInfo, opts); killed = true; }
      return { dealt: final, killed, head: zone === 'head', zone };
    }
    enterPhase2() {
      this.phase = 2; this.shockCd = 1.5; this.reaction = 0.25; this.revealT = 1e9; this.speedBoost = 1.35;
      if (this.parts && this.parts.core) this.parts.core.material.color.setHex(0xff3322);
      if (this.group) this.group.scale.setScalar(1.0);
      FX.shockwave({ x: this.pos.x, y: this.pos.y + 0.5, z: this.pos.z }, 0.8, 9, 0.6, 0xff4a2a);
      FX.sparkBurst({ x: this.pos.x, y: this.pos.y + 1.6, z: this.pos.z }, { x: 0, y: 1, z: 0 }, 30, 0xff5b32, 8, 0.07, 6, 0.6);
      AudioSys.stun(); AudioSys.radio();
      BP.radio('典狱长 WARDEN-09', '第二阶段解锁。启动过载协议——清空这片码头。');
      BP.toast('BOSS 进入第二阶段 · 过载协议', 'danger', 3200);
      if (G.stats) G.stats.bossPhase = 2;
    }
    kill(info, opts) {
      if (!this.alive) return;
      this.alive = false; this.deathT = 0; this.hitMeshes = []; this.releaseCover();
      if (this.laser) this.laser.visible = false;
      // collapse direction away from killer / random
      this.deathDir = opts && opts.dir && opts.dir.x > 0 ? 1 : -1;
      if (this.def.fly) { this.fallVel = 0; }
      if (BP.Director) BP.Director.onEnemyKilled(this, info || {});
    }
    stun(sec) {
      if (!this.alive) return;
      if (this.isVehicle) sec = Math.min(sec, 0.45); // hardened electronics
      this.stunned = Math.max(this.stunned, this.isBoss ? Math.min(sec, 1.5) : sec);
      this.wasStunned = true; this.aimCharge = 0; if (this.laser) this.laser.visible = false; this.burstLeft = 0;
      if (this.def.fly) this.pos.y = Math.min(this.pos.y, 1.4);
    }
    reveal(sec) { this.revealT = Math.max(this.revealT, G.runTime + sec); }
    animate(dt) {
      if (!this.group) return;
      this.group.position.copy(this.pos); this.group.rotation.y = this.yaw;
      if (!this.alive) {
        if (this.isVehicle) {
          if (this.turret) this.turret.rotation.z = damp(this.turret.rotation.z, 0.34, 1.2, dt);
          if (this.shadow) this.shadow.visible = false;
          if (this.deathT > 6) this.pos.y -= dt * 0.16; this.group.position.copy(this.pos);
          return;
        }
        if (this.def.fly) { this.fallVel = (this.fallVel || 0) - 12 * dt; this.pos.y = Math.max(0.35, this.pos.y + this.fallVel * dt); this.group.position.copy(this.pos); this.group.rotation.z += dt * 3.5; }
        return;
      }
      if (this.isVehicle) {
        if (this.turret) this.turret.rotation.y = this.turretYaw - this.yaw;
        if (this.barrel) { this.barrelRecoil = damp(this.barrelRecoil || 0, 0, 5, dt); this.barrel.position.z = this.barrelBaseZ - (this.barrelRecoil || 0) * 0.55; }
        if (this.tankWheels) { const sp = Math.hypot(this._vx || 0, this._vz || 0); for (const w of this.tankWheels) w.rotation.x += dt * (sp * 1.6 + 0.02); }
        if (this.shadow) { const fl = BP.floorAt(this.pos.x, this.pos.z, 0.5, 1.5); this.shadow.position.set(this.pos.x, fl + 0.05, this.pos.z); }
        return;
      }
      if (this.isUCAV) {
        this.body.rotation.z = Math.sin(G.runTime * 1.4 + this.seed) * 0.12 + (this.stunned > 0 ? Math.sin(G.runTime * 30) * 0.25 : 0);
        this.body.rotation.x = 0.08 + Math.sin(G.runTime * 1.1 + this.seed) * 0.05;
        for (const r of this.rotors) r.rotation.y += dt * (this.stunned > 0 ? 3 : 42);
        if (this.shadow) { const fl = BP.floorAt(this.pos.x, this.pos.z, 0.5, 1.5); this.shadow.position.set(this.pos.x, fl + 0.06, this.pos.z); }
        return;
      }
      if (this.isHeli) {
        for (const r of this.rotors) r.rotation.y += dt * (this.stunned > 0 ? 6 : 38);
        if (this.tailRotor) this.tailRotor.rotation.x += dt * 62;
        this.body.rotation.z = damp(this.body.rotation.z, this.bank || 0, 3, dt);
        this.body.rotation.x = damp(this.body.rotation.x, 0.07 + Math.sin(G.runTime * 1.6 + this.seed) * 0.025, 3, dt);
        if (this.shadow) { const fl = BP.floorAt(this.pos.x, this.pos.z, 0.5, 1.5); this.shadow.position.set(this.pos.x, Math.max(0, fl) + 0.05, this.pos.z); this.shadow.scale.setScalar(clamp(1 - (this.pos.y - 8) / 55, 0.4, 1)); }
        return;
      }
      if (this.isJet) {
        this.body.rotation.z = damp(this.body.rotation.z, (this.orbitDir || 1) * 0.42, 2.2, dt);
        this.body.rotation.x = Math.sin(G.runTime * 1.2 + this.seed) * 0.025;
        if (this.shadow) { const fl = BP.floorAt(this.pos.x, this.pos.z, 0.5, 1.5); this.shadow.position.set(this.pos.x, Math.max(0, fl) + 0.05, this.pos.z); this.shadow.scale.setScalar(0.65); }
        return;
      }
      if (this.isBoat) {
        this.body.rotation.z = Math.sin(G.time * 1.9 + this.seed) * 0.045;
        this.body.rotation.x = Math.sin(G.time * 1.3 + this.seed + 1) * 0.03;
        return;
      }
      const sp = Math.hypot(this._vx || 0, this._vz || 0);
      const moving = this.moving && !this.def.fly && this.stunned <= 0;
      this.walkPhase += dt * (moving ? 8.5 : 1.5);
      const swing = moving ? Math.sin(this.walkPhase) * 0.62 : 0;
      if (this.parts && this.parts.legL) {
        this.parts.legL.rotation.x = damp(this.parts.legL.rotation.x, swing, 12, dt); this.parts.legR.rotation.x = damp(this.parts.legR.rotation.x, -swing, 12, dt);
        const stunShake = this.stunned > 0 ? Math.sin(G.time * 42 + this.seed) * 0.07 : 0;
        this.parts.body.rotation.z = stunShake;
        // aim gun up/down based on player relative height
        const dy = (G.player.pos.y + 1.2) - (this.pos.y + 1.3 * (this.def.scale || 1));
        this.parts.armL.rotation.x = -clamp(dy * 0.08, -0.45, 0.45) + (sniperAimPose(this) ? -0.08 : 0);
        this.parts.armR.rotation.x = -clamp(dy * 0.08, -0.45, 0.45);
      }
      if (this.def.fly) {
        this.body.rotation.z = Math.sin(G.runTime * 2 + this.seed) * 0.06 + (this.stunned > 0 ? Math.sin(G.time * 35) * 0.2 : 0);
        this.body.rotation.x = 0.12;
        for (const r of this.rotors) r.rotation.y += dt * (this.stunned > 0 ? 2 : 34);
      }
      if (this.isBoss && this.parts.core) { const pulse = 0.85 + Math.sin(G.time * (this.phase === 2 ? 11 : 4)) * 0.22; this.parts.core.scale.setScalar(0.13 * pulse * 6); }
    }
  }
  function sniperAimPose(e) { return e.def.laser; }
  function updateEnemyMovementVisuals(e, dt) { e._vx = (e.pos.x - e.lastPos.x) / Math.max(dt, 0.0001); e._vz = (e.pos.z - e.lastPos.z) / Math.max(dt, 0.0001); }

  // --------------------------------------------------------------------------
  // Ally (AI squadmate)
  // --------------------------------------------------------------------------
  // v6: explicit 10-man squad specialisations (CPU-controlled) — the player commands them via the wheel.
  const SQUAD_ROLES = {
    leader:    { name: '火力组长', en: 'TEAM LEAD', desc: '协调 A/B 组交替掩护与火力纪律' },
    heavy:     { name: '重武器手', en: 'MG GUNNER', desc: 'LMG 持续压制，可对低空直升机/无人机与轻装甲开火' },
    at:        { name: '反装甲手', en: 'AT SPECIALIST', desc: '自动对敌方载具/快艇/直升机发射破甲火箭' },
    drone:     { name: '无人机操控手', en: 'UAV OPERATOR', desc: '周期放飞侦察无人机；受命时发射 3 架巡飞弹' },
    medic:     { name: '卫生员', en: 'COMBAT MEDIC', desc: '靠近队友时自动止血，倒地恢复更快' },
    marksman:  { name: '精确射手', en: 'MARKSMAN', desc: '精确步枪优先处理远距离目标与指挥单位' },
    breacher:  { name: '爆破手', en: 'BREACHER', desc: '近距突击与掩体清除' },
    rifleman:  { name: '步枪手', en: 'RIFLEMAN', desc: '标准步兵，服从 A/B 组交替跃进' }
  };
  function pickRoleIds(chosen, teams) {
    const n = chosen.length, roles = new Array(n).fill('rifleman'), used = new Array(n).fill(false);
    const pick = (preds) => {
      for (const pred of preds) for (let i = 0; i < n; i++) if (!used[i] && pred(chosen[i], i)) return i;
      for (let i = 0; i < n; i++) if (!used[i]) return i;
      return -1;
    };
    // Team leaders: one per team; small squads only need one.
    if (n <= 4) { if (n) { used[0] = true; roles[0] = 'leader'; } }
    else {
      for (const t of [0, 1]) { const i = teams.indexOf(t); if (i >= 0) { used[i] = true; roles[i] = 'leader'; } }
    }
    const set = (role, preds) => { const i = pick(preds); if (i >= 0) { used[i] = true; roles[i] = role; } };
    set('heavy', [id => id === 'support', id => id === 'assault', id => id === 'rook']);
    set('drone', [id => id === 'rook', id => id === 'assault', id => id === 'expert']);
    set('medic', [id => id === 'assault', id => id === 'rook', id => id === 'expert']);
    set('marksman', [id => id === 'recon', id => id === 'rook', id => id === 'assault']);
    if (n >= 6) {
      set('at', [id => id === 'expert', id => id === 'assault', id => id === 'rook']);
      set('breacher', [id => id === 'expert', id => id === 'support', id => id === 'rook']);
    }
    return roles;
  }

  class Ally {
    constructor(opId, index, spawnPos, yaw, teamOverride, roleId, slotDef) {
      this.id = BP.uid('ally'); this.index = index; this.opId = opId;
      this.roleId = roleId || 'rifleman'; this.roleDef = SQUAD_ROLES[this.roleId] || SQUAD_ROLES.rifleman;
      this.slotId = slotDef ? slotDef.id : '';
      this.persona = BP.getPersona ? BP.getPersona(slotDef || this.slotId) : null;
      const ROOK = { id: 'rook', role: '步枪', roleEn: 'RIFLEMAN', name: '新兵 / ROOK', callsign: 'ROOK', passive: '纪律射手：服从 A/B 火力组交替掩护', skillName: '压制纪律', skill: '换弹与跃进严格听令。', cooldown: 0, color: '#9bb0b8' };
      this.opDef = BP.OPERATORS.find(o => o.id === opId) || ROOK;
      this.name = opId === 'rook' ? ('新兵' + (index + 1)) : (this.opDef.name.split(/[ /]/)[0] || '队友');
      this.team = teamOverride != null ? teamOverride : (index % 2); this.teamName = (BP.TEAM_NAMES && BP.TEAM_NAMES[this.team]) || (this.team === 0 ? 'A组' : 'B组'); this.slot = Math.floor(index / 2); this.teamOrder = null;
      this.roleLabel = this.roleId === 'leader' ? (this.teamName + '组长') : this.roleDef.name;
      let gunKind, weaponId;
      if (this.roleId === 'heavy') { gunKind = 'lmg'; weaponId = 'lmg'; }
      else if (this.roleId === 'marksman') { gunKind = 'sniper'; weaponId = 'dmr'; }
      else if (this.roleId === 'drone' || this.roleId === 'medic' || this.roleId === 'breacher') { gunKind = 'smg'; weaponId = 'smg'; }
      else if (this.roleId === 'at') { gunKind = 'rifle'; weaponId = 'ar'; }
      else { gunKind = opId === 'recon' ? 'sniper' : opId === 'support' ? 'lmg' : opId === 'expert' ? 'smg' : 'rifle'; weaponId = opId === 'recon' ? 'dmr' : opId === 'support' ? 'lmg' : opId === 'expert' ? 'smg' : 'ar'; }
      this.h = createHumanoid('ally', gunKind, { shadowRadius: 0.52 });
      this.group = this.h.root; this.parts = this.h; this.parts.body.scale.setScalar(0.97);
      this.group.position.set(spawnPos.x, (BP.spawnFloorAt ? BP.spawnFloorAt(spawnPos.x, spawnPos.z) : BP.floorAt(spawnPos.x, spawnPos.z, 0.2)) + 0.02, spawnPos.z); this.group.rotation.y = yaw || 0;
      G.world.scene.add(this.group);
      this.pos = this.group.position.clone(); this.yaw = yaw || 0;
      const baseHp = ({ leader: 145, heavy: 170, at: 130, drone: 110, medic: 120, marksman: 115, breacher: 132, rifleman: 125 })[this.roleId] || 120;
      const baseArmor = ({ leader: 60, heavy: 72, at: 55, drone: 40, medic: 50, marksman: 40, breacher: 60, rifleman: 50 })[this.roleId] || 50;
      if (this.slotId === 'heavy') { this.hp = baseHp + 10; this.maxHp = baseHp + 10; } else { this.hp = baseHp; this.maxHp = baseHp; }
      this.armor = baseArmor; this.alive = true; this.downed = false; this.downT = 0;
      // v0.12: 队员受伤状态与"复仇率"（grudge 越高越激进，但更不听指挥）
      this.wounded = false; this.immobile = false; this.grudge = 0; this.abandoned = false; this.carried = false;
      this.path = []; this.pathIdx = 0; this.pathTimer = rand(0, .5); this.anchor = this.pos.clone(); this.holdPos = this.pos.clone();
      this.coverPoint = null; this.coverTimer = rand(0, .8); this.excludeCover = new Set();
      this.target = null; this.fireTimer = rand(.2, .8); this.walkPhase = rand(0, 6); this.moving = false; this.stuckT = 0;
      this.skillCd = rand(9, 15); this.skillMax = this.opId === 'recon' ? 18 : this.opId === 'support' ? 20 : this.opId === 'expert' ? 19 : 15;
      this.weaponId = weaponId;
      const atts = this.weaponId === 'dmr' ? { optic: 'acog', muzzle: 'suppressor', stock: 'light' } : { optic: 'rds', grip: 'vertical' };
      this.stats = BP.computeWeaponStats(this.weaponId, atts);
      this.buffT = 0; this.lastPos = this.pos.clone(); this.tactic = 'follow'; this.squadRole = 'follow';
      this.dmgBody = this.roleId === 'heavy' ? 13 : this.weaponId === 'dmr' ? 26 : this.weaponId === 'lmg' ? 12 : this.weaponId === 'smg' ? (this.roleId === 'breacher' ? 10 : 9) : 14;
      this.magSize = this.weaponId === 'lmg' ? (this.roleId === 'heavy' ? 80 : 60) : this.weaponId === 'dmr' ? 10 : this.weaponId === 'smg' ? 32 : 30;
      this.mag = this.magSize; this.reloadT = 0; this.reloadCd = 0; this.sector = index % 2 === 0 ? -0.26 : 0.26;
      this.followLag = 0; this.radioT = 0; this.boundGoal = null; this.suppressT = 0;
      // v6 role abilities (CPU): drone recon sorties, AT rockets, medic triage
      this.uavCd = this.roleId === 'drone' ? rand(6, 9) : 0;
      this.rocketCd = this.roleId === 'at' ? rand(1.4, 2.6) : 0;
      this.medicCd = this.roleId === 'medic' ? 2.0 : 0; this.medicT = 0; this.atCallT = 0;
    }
    get displayState() {
      if (this.downed) return '倒地';
      if (this.abandoned) return '失联';
      if (this.immobile) return '重伤·无法行动';
      if (this.wounded) return '负伤';
      if (this.roleId === 'medic' && this.medicT > 0) return '救治中';
      if (this.reloadT > 0) return this.teamName + '·换弹';
      if (this.roleId === 'heavy' && this.squadRole === 'overwatch') return this.teamName + '·机枪压制';
      if (this.roleId === 'drone' && G.squadTactics && G.squadTactics.uavActive > 0) return '无人机侦察中';
      if (this.roleId === 'at' && this.rocketCd < 0.5) return '火箭待发';
      if (this.teamOrder && this.teamOrder !== 'advance') { const tm = { hold: '固守', focus: '集火', suppress: '压制', retreat: '撤退', flank: '包抄', recon: '侦察' }; return this.teamName + '·' + (tm[this.teamOrder] || this.teamOrder); }
      if (this.squadRole === 'bound') return this.teamName + '·跃进';
      if (this.squadRole === 'overwatch') return this.teamName + '·掩护';
      if (this.squadRole === 'flank') return this.teamName + '·包抄';
      const map = { advance: '楔形跟随', hold: '固守', focus: '集火', suppress: '压制', retreat: '撤退', flank: this.teamName + '·侧翼包抄', recon: '侦察散开' };
      return map[G.command] || '跟随';
    }
    releaseCover() { if (this.coverPoint) { if (this.coverPoint.owner === this) this.coverPoint.owner = null; this.coverPoint = null; } }
    radioCall(text) { BP.radio(this.teamName + ' · ' + this.name, text, 2300); }
    setCommand(cmd, focusTarget) {
      this.holdPos.copy(this.pos); this.anchor.copy(this.pos); this.path = []; this.pathIdx = 0; this.pathTimer = 0; this.coverTimer = 0;
      if (focusTarget) this.target = focusTarget;
      if (cmd === 'hold' || cmd === 'focus' || cmd === 'suppress' || cmd === 'regroup' || cmd === 'scout') { this.releaseCover(); this.excludeCover.clear(); }
      this.boundGoal = null;
    }
    takeDamage(dmg, sourcePos) {
      if (!this.alive || this.downed) return;
      if (BP.personaMods) dmg *= BP.personaMods(this).dmgTakenMul;
      if ((G.fortifyT || 0) > 0) dmg *= 0.75;
      let toArmor = Math.min(this.armor, dmg * 0.5); this.armor -= toArmor; dmg -= toArmor;
      this.hp -= dmg;
      // v0.12: 队员负伤/失去行动能力分级（轻伤减准度，重伤爬行，无法行动会触发队长决策）
      const r = this.hp / this.maxHp;
      this.wounded = r < 0.35;
      if (r < 0.13 && !this.immobile) {
        this.immobile = true;
        BP.toast(`${this.name} 重伤 · 已无法自主行动`, 'danger', 3000);
        this.radioCall('我动不了了……腿被打断了，队长，我需要有人拖我一把！');
        if (BP.Decisions) BP.Decisions.triggerWounded(this);
      }
      if (this.hp <= 0) {
        this.hp = 0; this.downed = true; this.downT = 15; this.path = []; this.target = null; this.releaseCover(); this.reloadT = 0;
        if (G.stats) G.stats.allyDowns = (G.stats.allyDowns || 0) + 1;
        const downLine = BP.SquadVoice ? BP.SquadVoice.onDown(this) : '我中弹了，暂时失去战斗力！';
        BP.toast(`${this.name} 倒地 · 15 秒后重新投入战斗`, 'warn', 2400); this.radioCall(downLine); AudioSys.radio();
      }
    }
    revive() {
      this.downed = false; this.hp = Math.round(this.maxHp * 0.65); this.armor = 20; this.downT = 0; this.mag = this.magSize; this.reloadT = 0;
      this.group.visible = true; this.group.rotation.x = 0;
      const p = G.player; const side = this.team % 2 === 0 ? -1 : 1; const back = 1.8 + this.slot * 1.5; const lat = side * (1.8 + this.slot * 0.6);
      const nf = BP.navNearestFree(p.pos.x + Math.cos(p.yaw) * lat + Math.sin(p.yaw) * back, p.pos.z - Math.sin(p.yaw) * lat + Math.cos(p.yaw) * back, 5);
      this.pos.set(nf.x, (BP.spawnFloorAt ? BP.spawnFloorAt(nf.x, nf.z) : BP.floorAt(nf.x, nf.z, 0.2)) + 0.02, nf.z); this.holdPos.copy(this.pos); this.anchor.copy(this.pos);
      BP.toast(`${this.name} 已重新投入战斗`, 'good', 1800); if (BP.SquadVoice) BP.SquadVoice.onRevive(this);
    }
    pickCover(threat, opts = {}) {
      if (!threat) return null;
      const pt = BP.findCoverPoint(this.pos, threat.pos, { self: this, prefDist: opts.prefDist || 14, maxRange: opts.maxRange || 36, maxTravel: opts.maxTravel || 15, objective: opts.objective !== undefined ? opts.objective : G.objectivePos, exclude: this.excludeCover, within: opts.within || null });
      if (pt) {
        if (this.coverPoint === pt) return pt;
        this.releaseCover(); this.coverPoint = pt; pt.owner = this;
        this.boundGoal = { x: pt.x, z: pt.z };
        const path = BP.navFindPath(this.pos, { x: pt.x, z: pt.z });
        if (path && path.length) { this.path = path; this.pathIdx = 0; }
      } else if (opts.fallback) {
        const nf = BP.navNearestFree(opts.fallback.x, opts.fallback.z, 5);
        this.boundGoal = { x: nf.x, z: nf.z };
        const path = BP.navFindPath(this.pos, { x: nf.x, z: nf.z });
        if (path && path.length) { this.path = path; this.pathIdx = 0; }
      }
      return pt;
    }
    defendAnchor(threat, sq, spread = 0) {
      const d = sq && sq.defend; if (!d || !threat) return null;
      const ang = Math.atan2(d.x - threat.pos.x, d.z - threat.pos.z) + (this.team % 2 === 0 ? -0.55 : 0.55) + spread;
      const r = Math.min(d.r * 0.62, 3.1);
      const nf = BP.navNearestFree(d.x + Math.sin(ang) * r, d.z + Math.cos(ang) * r, 3);
      return { x: nf.x, z: nf.z };
    }
    startReload(why) {
      if (this.reloadT > 0 || this.reloadCd > 0) return false;
      // Buddy rule: buddies in the same fire team never reload at the same time.
      const mate = G.allies.find(a => a !== this && a.alive && !a.downed && a.team === this.team && a.reloadT > 0);
      if (mate) { this.reloadCd = 0.45; return false; }
      this.reloadT = (this.weaponId === 'lmg' ? 2.15 : this.weaponId === 'dmr' ? 1.9 : 1.65) * (BP.personaMods ? BP.personaMods(this).reloadMul : 1);
      this.reloadCd = 0.1; this.suppressT = 0;
      if (this.radioT <= 0) { this.radioT = 3.2; this.radioCall(this.team === 0 ? 'A 组换弹，掩护我！' : 'B 组换弹，掩护我！'); }
      return true;
    }
    update(dt) {
      if (!this.alive) return;
      const p = G.player;
      if (this.downed) {
        this.downT -= dt * (this.roleId === 'medic' ? 1.35 : 1); this.group.rotation.x = damp(this.group.rotation.x, -Math.PI / 2, 4, dt); this.group.position.y = damp(this.group.position.y, this.pos.y + 0.18, 4, dt);
        if (this.downT <= 0) this.revive(); return;
      }
      // v0.12: 重伤队员只能原地趴着打，不能跟队移动；被拖拽时贴着玩家
      if (this.immobile || this.abandoned) {
        this.path = []; this.moving = false;
        if (this.carried && G.player) {
          const nx = G.player.pos.x + Math.sin(G.player.yaw + 1.7) * 1.1, nz = G.player.pos.z + Math.cos(G.player.yaw + 1.7) * 1.1;
          const nf = BP.navNearestFree ? BP.navNearestFree(nx, nz, 3) : { x: nx, z: nz };
          this.pos.x = damp(this.pos.x, nf.x, 6, dt); this.pos.z = damp(this.pos.z, nf.z, 6, dt);
        }
        this.group.position.copy(this.pos); this.group.rotation.x = damp(this.group.rotation.x, this.abandoned ? -Math.PI / 2 : -0.9, 4, dt);
        if (this.radioT <= 0 && !this.abandoned) { this.radioT = 9; this.radioCall(this.carried ? '我还能撑住，别停下！' : '我动不了了，队长……别把我留在这儿。'); }
        return;
      }
      // timers
      this.pathTimer -= dt; this.fireTimer -= dt; this.coverTimer -= dt; this.reloadCd -= dt; this.radioT -= dt; this.atCallT -= dt; this.skillCd = Math.max(0, this.skillCd - dt); if (this.buffT > 0) { this.buffT -= dt; this.skillCd = Math.min(this.skillCd, 1.0); }
      if (this.ambushDamageT > 0) this.ambushDamageT = Math.max(0, this.ambushDamageT - dt);
      // v6 role abilities — all local CPU state, throttled
      if (this.roleId === 'drone') {
        this.uavCd -= dt;
        if (this.uavCd <= 0) {
          const D = BP.Director;
          if (D && D.deploySquadUAV && D.deploySquadUAV(this)) this.uavCd = rand(14, 18) * (BP.personaMods ? BP.personaMods(this).uavCdMul : 1); else this.uavCd = 2.2;
        }
      } else if (this.roleId === 'at') {
        this.rocketCd -= dt;
        if (this.rocketCd <= 0) this.tryAtRocket();
      } else if (this.roleId === 'medic') {
        if (this.medicT > 0) this.medicT -= dt;
        this.medicCd -= dt;
        if (this.medicCd <= 0) this.medicTick();
      }
      if (this.reloadT > 0) {
        this.reloadT -= dt;
        if (this.reloadT <= 0) { this.mag = this.magSize; this.reloadT = 0; this.radioT = 0.8; }
      }
      const sq = G.squadTactics || {};
      this.squadRole = sq.roles && sq.roles[this.index] ? sq.roles[this.index] : 'follow';
      const cmd = this.teamOrder || G.command || 'advance';
      let living = null; const getLiving = () => living || (living = G.enemies.filter(e => e.alive && !e.def.fly && !e.isBoat));
      // choose target — heavy gunner also engages low-flying aircraft; AT focuses armour
      if (!this.target || !this.target.alive) {
        let best = null, bs = -1e9;
        const heavyAA = this.roleId === 'heavy';
        const maxR = heavyAA ? 52 : 40;
        for (const e of G.enemies) {
          if (!e.alive || e.isBoat) continue;
          const air = !!(e.def.fly || e.isHeli || e.isJet || e.isUCAV || e.isKamikaze);
          if (air && !heavyAA) continue;
          if (air && e.pos.y > 34) continue;
          const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z); if (d > maxR) continue;
          let s = maxR - d;
          if (cmd === 'focus' && G.focusTarget === e) s += 35;
          if (G.decapT > 0 && G.decapTarget === e) s += 55;
          if (G.ambush && G.ambush.triggered && G.ambush.target === e) s += 45;
          if (e === this.target) s += 8; if (e.isBoss) s += 10;
          if (e.isVehicle) s += this.roleId === 'at' ? 18 : 2;
          if (air) { s -= 6; if (p.vehicleRef && p.vehicleRef.type === 'heli') s += 22; }
          if (this.roleId === 'marksman' && d > 18) s += 6;
          if (BP.lineBlocked(this.pos.x, this.pos.y + 1.5, this.pos.z, e.pos.x, e.pos.y + (air ? 0.2 : 1.2), e.pos.z, 0)) s -= 12;
          if (sq.threat === e) s += 6;
          if (s > bs) { bs = s; best = e; }
        }
        this.target = (cmd === 'focus' && G.focusTarget && G.focusTarget.alive) ? G.focusTarget : best;
      }
      const threat = this.target || sq.threat;
      const role = this.squadRole;
      let speed = 4.5, wantMove = true, faceThreat = false;
      const fwdX = -Math.sin(p.yaw), fwdZ = -Math.cos(p.yaw), rightX = Math.cos(p.yaw), rightZ = -Math.sin(p.yaw);

      if (role === 'follow' || role === 'recon') {
        this.releaseCover(); this.boundGoal = null;
        let targets = cmd === 'hold' ? null : (sq.formationTargets && sq.formationTargets[this.index]);
        const tOrdFollow = this.teamOrder || cmd;
        if (tOrdFollow === 'regroup' || G.command === 'regroup') {
          // v0.17 fireteam order: 收拢 — tightly ring the commander
          const idx = (this.index || 0), ang = p.yaw + idx * 0.85, rad = 1.6 + (idx % 3) * 0.85;
          let gx = p.pos.x + Math.sin(ang) * rad, gz = p.pos.z + Math.cos(ang) * rad;
          if (BP.clampLand) { const cl = BP.clampLand(gx, gz, p.pos.x, p.pos.z); gx = cl.x; gz = cl.z; }
          targets = { x: gx, z: gz };
        } else if (tOrdFollow === 'scout' || (G.command === 'scout' && !this.teamOrder)) {
          // v0.17 fireteam order: 前哨 — fan out 8–14 m ahead of the commander as a screening line
          const idx = (this.index || 0), fwd = 8.5 + (idx % 3) * 3.0, lat = ((idx % 5) - 2) * 2.1;
          let gx = p.pos.x + fwdX * fwd + rightX * lat, gz = p.pos.z + fwdZ * fwd + rightZ * lat;
          if (BP.clampLand) { const cl = BP.clampLand(gx, gz, p.pos.x, p.pos.z); gx = cl.x; gz = cl.z; }
          targets = { x: gx, z: gz };
        }
        if (targets) {
          const dT = Math.hypot(targets.x - this.pos.x, targets.z - this.pos.z);
          if (dT > 1.25) {
            if (this.pathTimer <= 0) { this.pathTimer = 0.55; const path = BP.navFindPath(this.pos, { x: targets.x, z: targets.z }); if (path && path.length) { this.path = path; this.pathIdx = 0; } }
            speed = dT > 9 ? 5.3 : 4.3; if (this.buffT > 0) speed *= 1.22;
          } else { this.path = []; this.pathIdx = 0; wantMove = false; }
        } else wantMove = false;
        this.tactic = cmd === 'hold' ? 'hold' : (role === 'recon' ? 'recon' : (sq.formation === 'file' ? 'file' : (sq.formation === 'line' ? 'line' : 'wedge')));
      } else if (role === 'overwatch') {
        // Base of fire: occupy cover and suppress the threat while the other team bounds.
        faceThreat = !!threat;
        if (!this.coverPoint || (this.coverPoint.cover && this.coverPoint.cover.destroyed)) {
          if (this.coverTimer <= 0 && threat) {
            this.coverTimer = 1.1;
            const within = sq.defend || null;
            const got = this.pickCover(threat, { prefDist: 13, maxTravel: sq.defend ? 7 : (cmd === 'hold' || cmd === 'suppress' ? 8 : 11), objective: null, within });
            if (!got) {
              const anchor = this.defendAnchor(threat, sq);
              if (anchor) this.holdPos.set(anchor.x, 0, anchor.z);
              else {
                const ang = Math.atan2(this.pos.x - threat.pos.x, this.pos.z - threat.pos.z) + (this.team % 2 === 0 ? 0.45 : -0.45);
                const tx = threat.pos.x + Math.sin(ang) * 14, tz = threat.pos.z + Math.cos(ang) * 14;
                const nf = BP.navNearestFree(tx, tz, 4);
                this.holdPos.set(nf.x, 0, nf.z);
              }
            }
          }
          if (this.coverPoint) {
            const dC = Math.hypot(this.coverPoint.x - this.pos.x, this.coverPoint.z - this.pos.z);
            if (dC > 0.55) { if (this.pathTimer <= 0) { this.pathTimer = 0.7; const path = BP.navFindPath(this.pos, { x: this.coverPoint.x, z: this.coverPoint.z }); if (path && path.length) { this.path = path; this.pathIdx = 0; } } }
            else { this.path = []; this.pathIdx = 0; wantMove = false; }
          } else if (Math.hypot(this.holdPos.x - this.pos.x, this.holdPos.z - this.pos.z) > 1.0) {
            if (this.pathTimer <= 0) { this.pathTimer = 0.7; const path = BP.navFindPath(this.pos, { x: this.holdPos.x, z: this.holdPos.z }); if (path && path.length) { this.path = path; this.pathIdx = 0; } }
          } else wantMove = false;
        } else {
          const dC = Math.hypot(this.coverPoint.x - this.pos.x, this.coverPoint.z - this.pos.z);
          if (dC > 0.7) { if (this.pathTimer <= 0) { this.pathTimer = 0.7; const path = BP.navFindPath(this.pos, { x: this.coverPoint.x, z: this.coverPoint.z }); if (path && path.length) { this.path = path; this.pathIdx = 0; } } }
          else wantMove = false;
        }
        this.tactic = 'overwatch'; speed = 4.7;
      } else if (role === 'bound') {
        // Maneuver element: 3-5s rush to the next covered overwatch position.
        faceThreat = false;
        if (threat) {
          if (this.coverTimer <= 0 || !this.boundGoal || Math.hypot(this.boundGoal.x - this.pos.x, this.boundGoal.z - this.pos.z) < 0.8) {
            this.coverTimer = 0.85;
            let target = null;
            if (cmd === 'focus' && G.focusTarget) target = G.focusTarget;
            if (cmd === 'advance' || cmd === 'focus') {
              const ox = G.objectivePos ? G.objectivePos.x - p.pos.x : 0, oz = G.objectivePos ? G.objectivePos.z - p.pos.z : 0;
              const ol = Math.hypot(ox, oz) || 1;
              const sideSign = this.team % 2 === 0 ? -1 : 1;
              const want = threat.pos ? {
                x: this.pos.x + (threat.pos.x - this.pos.x) * 0.55 + (threat.pos.z - this.pos.z) / Math.max(1, Math.hypot(threat.pos.x - this.pos.x, threat.pos.z - this.pos.z)) * sideSign * 5.2 + (ox / ol) * 2.2,
                z: this.pos.z + (threat.pos.z - this.pos.z) * 0.55 - (threat.pos.x - this.pos.x) / Math.max(1, Math.hypot(threat.pos.x - this.pos.x, threat.pos.z - this.pos.z)) * sideSign * 5.2 + (oz / ol) * 2.2
              } : null;
              let got = false;
              if (sq.defend) {
                // Defending a zone: bound only between cover spots inside the objective ring.
                const anchor = this.defendAnchor(threat, sq, (this.slot % 2 ? 0.5 : -0.5));
                got = !!this.pickCover(threat, { prefDist: 10, maxTravel: 6, objective: null, within: sq.defend, fallback: anchor });
              } else if (cmd === 'advance' && G.objectivePos) got = !!this.pickCover(threat, { prefDist: 12, maxTravel: 13, objective: G.objectivePos, fallback: want });
              if (!got && want && !sq.defend) got = !!this.pickCover({ pos: want }, { prefDist: 10, maxTravel: 12, objective: null });
              if (this.coverPoint && Math.hypot(this.coverPoint.x - this.pos.x, this.coverPoint.z - this.pos.z) < 1.2) { this.excludeCover.add(this.coverPoint.id); if (this.excludeCover.size > 10) this.excludeCover.delete(this.excludeCover.values().next().value); this.coverPoint.owner = null; this.coverPoint = null; this.coverTimer = 0; }
            } else if (cmd === 'retreat') {
              // break contact by bounds: next covered spot farther from the threat
              const ang = Math.atan2(this.pos.x - threat.pos.x, this.pos.z - threat.pos.z) + (this.team % 2 === 0 ? 0.35 : -0.35);
              const tx = this.pos.x + Math.sin(ang) * 7.5, tz = this.pos.z + Math.cos(ang) * 7.5;
              const nf = BP.navNearestFree(tx, tz, 4);
              this.releaseCover(); this.boundGoal = { x: nf.x, z: nf.z };
              const path = BP.navFindPath(this.pos, { x: nf.x, z: nf.z }); if (path && path.length) { this.path = path; this.pathIdx = 0; }
            } else if (cmd === 'hold' || cmd === 'suppress') {
              if (!this.coverPoint) this.pickCover(threat, { prefDist: 12, maxTravel: 7, objective: null });
            }
          }
          const goal = this.boundGoal;
          if (goal && Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) <= 0.6) { this.path = []; this.pathIdx = 0; wantMove = false; faceThreat = true; this.tactic = 'bound-cover'; }
          else { speed = (cmd === 'retreat' ? 5.4 : 5.0) * (this.buffT > 0 ? 1.22 : 1); this.tactic = 'bound'; }
          if (this.pathTimer <= 0 && goal) { this.pathTimer = 0.65; if (!this.path || this.pathIdx >= this.path.length) { const path = BP.navFindPath(this.pos, { x: goal.x, z: goal.z }); if (path && path.length) { this.path = path; this.pathIdx = 0; } } }
        } else wantMove = false;
      } else if (role === 'flank') {
        // v0.11: wide flanking manoeuvre — A/B teams swing around the threat's left/right and close in.
        faceThreat = false;
        if (threat) {
          if (this.coverTimer <= 0 || !this.boundGoal || Math.hypot(this.boundGoal.x - this.pos.x, this.boundGoal.z - this.pos.z) < 1.0) {
            this.coverTimer = 1.45;
            const dx = threat.pos.x - p.pos.x, dz = threat.pos.z - p.pos.z, dl = Math.hypot(dx, dz) || 1;
            const side = this.team % 2 === 0 ? -1 : 1;
            // stand-off point off the threat's flank, slightly behind it relative to the squad
            const wx = threat.pos.x + (-dz / dl) * side * 9.5 - (dx / dl) * 3.2;
            const wz = threat.pos.z + (dx / dl) * side * 9.5 - (dz / dl) * 3.2;
            const cl = BP.clampLand ? BP.clampLand(wx, wz, p.pos.x, p.pos.z) : { x: wx, z: wz };
            const nf = BP.navNearestFree(cl.x, cl.z, 8);
            this.releaseCover(); this.boundGoal = { x: nf.x, z: nf.z };
            const path = BP.navFindPath(this.pos, { x: nf.x, z: nf.z }); if (path && path.length) { this.path = path; this.pathIdx = 0; }
          }
          const goal = this.boundGoal;
          if (goal && Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) <= 0.85) { this.path = []; this.pathIdx = 0; wantMove = false; faceThreat = true; this.tactic = 'flank-cover'; }
          else { speed = (cmd === 'retreat' ? 5.4 : 5.35) * (this.buffT > 0 ? 1.2 : 1); this.tactic = 'flank'; }
          if (this.pathTimer <= 0 && goal) { this.pathTimer = 0.55; if (!this.path || this.pathIdx >= this.path.length) { const path = BP.navFindPath(this.pos, { x: goal.x, z: goal.z }); if (path && path.length) { this.path = path; this.pathIdx = 0; } } }
        } else {
          // no threat: redeploy using formation while holding fire discipline
          this.releaseCover(); this.boundGoal = null;
          const targets = sq.formationTargets && sq.formationTargets[this.index];
          if (targets) {
            const dT = Math.hypot(targets.x - this.pos.x, targets.z - this.pos.z);
            if (dT > 1.1) {
              if (this.pathTimer <= 0) { this.pathTimer = 0.55; const path = BP.navFindPath(this.pos, { x: targets.x, z: targets.z }); if (path && path.length) { this.path = path; this.pathIdx = 0; } }
              speed = dT > 8 ? 5.2 : 4.5;
            } else { this.path = []; this.pathIdx = 0; wantMove = false; }
          } else wantMove = false;
          this.tactic = 'flank';
        }
      }

      if (BP.personaMods) speed *= BP.personaMods(this).moveMul;
      // move along path
      this.moving = false; const prevX = this.pos.x, prevZ = this.pos.z;
      if (wantMove && this.path && this.pathIdx < this.path.length) {
        let remain = speed * dt, guard = 0;
        while (remain > 0 && this.pathIdx < this.path.length && guard++ < 3) {
          const wp = this.path[this.pathIdx]; const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z, d = Math.hypot(dx, dz);
          if (d < 0.3) { this.pathIdx++; continue; }
          const st = Math.min(remain, d); this.pos.x += dx / d * st; this.pos.z += dz / d * st; remain -= st; if (d <= st + .05) this.pathIdx++; this.moving = true;
        }
        this.pos.y = BP.floorAt(this.pos.x, this.pos.z, this.pos.y, 0.45);
      }
      if (wantMove && !this.moving) {
        this.stuckT += dt;
        if (this.stuckT > 1.4) { this.stuckT = 0; this.pathTimer = 0; this.coverTimer = 0; this.boundGoal = null; this.excludeCover.clear(); }
      } else this.stuckT = 0;

      // facing
      let tyaw = this.yaw;
      if (faceThreat && threat) tyaw = Math.atan2(threat.pos.x - this.pos.x, threat.pos.z - this.pos.z);
      else if (this.moving) { const wp = this.path[this.pathIdx]; if (wp) tyaw = Math.atan2(wp.x - this.pos.x, wp.z - this.pos.z); }
      else if (threat && Math.hypot(threat.pos.x - this.pos.x, threat.pos.z - this.pos.z) < 26) tyaw = Math.atan2(threat.pos.x - this.pos.x, threat.pos.z - this.pos.z);
      else if (!this.moving) tyaw = p.yaw;
      this.yaw = angleLerp(this.yaw, tyaw, 1 - Math.exp(-7 * dt));

      // firing: overwatch lays suppressive fire; bounding team holds fire while moving unless enemy is danger-close.
      const ambushHoldFire = this.ambushWait && G.ambush && G.ambush.armed && !G.ambush.triggered;
      if (this.target && this.target.alive && this.reloadT <= 0 && !ambushHoldFire) {
        const t = this.target; const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z; const d = Math.hypot(dx, dz);
        const airT = !!(t.def.fly || t.isHeli || t.isJet || t.isUCAV || t.isKamikaze);
        const maxLos = this.roleId === 'heavy' ? 52 : 38;
        const los = d < maxLos && !BP.lineBlocked(this.pos.x, this.pos.y + 1.5, this.pos.z, t.pos.x, t.pos.y + (airT ? 0.2 : 1.25), t.pos.z, 0);
        const suppressMode = (cmd === 'suppress') || (role === 'overwatch') || (role === 'bound' && !this.moving && cmd === 'hold');
        const movingHold = (role === 'bound' || role === 'flank' || role === 'recon') && this.moving && d > (role === 'flank' ? 8.0 : 9.5);
        if (!movingHold && los && this.fireTimer <= 0 && this.mag > 0) {
          const cdBase = this.weaponId === 'dmr' ? 0.62 : this.weaponId === 'lmg' ? 0.17 : this.weaponId === 'smg' ? 0.13 : 0.19;
          const pm = BP.personaMods ? BP.personaMods(this) : null;
          const cd = cdBase * (suppressMode ? (this.weaponId === 'dmr' ? 0.62 : 0.82) : 1.08) / ((this.buffT > 0 ? 1.25 : 1) * (pm ? pm.fireRateMul : 1));
          this.fireTimer = cd * rand(0.84, 1.18);
          this.mag--;
          this.allyShoot(t, true, suppressMode);
          if (this.mag <= 0) this.startReload('empty');
        } else if (!movingHold && !los && suppressMode && this.fireTimer <= 0 && d < 42 && this.mag > 0) {
          this.fireTimer = 0.24; this.mag--; this.allyShoot(t, false, true);
          if (this.mag <= 0) this.startReload('empty');
        } else if (this.mag <= 0 && this.reloadT <= 0) this.startReload('empty');
      } else if (this.mag <= 0 && this.reloadT <= 0 && !this.target) this.startReload('refill');

      // auto operator skill
      if (this.skillCd <= 0) this.tryAutoSkill(getLiving());

      // animate
      this.walkPhase += dt * (this.moving ? 9.2 : 1.4);
      const sw = this.moving ? Math.sin(this.walkPhase) * 0.58 : 0;
      const h = this.parts; h.legL.rotation.x = damp(h.legL.rotation.x, sw, 12, dt); h.legR.rotation.x = damp(h.legR.rotation.x, -sw, 12, dt);
      const dy = (p.pos.y + 1.2) - (this.pos.y + 1.3); const ar = -clamp(dy * 0.07, -0.4, 0.4);
      h.armL.rotation.x = damp(h.armL.rotation.x, ar, 10, dt); h.armR.rotation.x = damp(h.armR.rotation.x, ar, 10, dt);
      this.group.position.copy(this.pos); this.group.rotation.y = this.yaw;
    }
    allyShoot(t, canShoot, suppressMode) {
      const m = { x: this.pos.x + Math.sin(this.yaw) * 0.8 + Math.cos(this.yaw) * 0.25, y: this.pos.y + 1.33, z: this.pos.z + Math.cos(this.yaw) * 0.8 - Math.sin(this.yaw) * 0.25 };
      const spread = suppressMode ? 0.85 : 0.35;
      const airT = !!(t.def.fly || t.isHeli || t.isJet || t.isUCAV || t.isKamikaze);
      const baseY = t.pos.y + (airT ? 0.2 : 1.2);
      const target = suppressMode || !canShoot ? { x: t.pos.x + rand(-spread, spread) * 1.4, y: baseY + rand(airT ? -.3 : 0.7, airT ? .3 : 1.7) - (airT ? 0.3 : 0.5), z: t.pos.z + rand(-spread, spread) * 1.4 } : { x: t.pos.x + rand(-.35, .35), y: baseY + (airT ? 0 : rand(-.3, .5)), z: t.pos.z + rand(-.35, .35) };
      let hit = canShoot && (!suppressMode || Math.random() < 0.36) && !BP.lineBlocked(m.x, m.y, m.z, target.x, target.y, target.z, 0);
      const end = hit ? target : { x: target.x, y: target.y, z: target.z };
      FX.tracer(m, end, this.opId === 'rook' ? 0x9fdce2 : 0x74e6ec, 0.055);
      const sp = AudioSys.spatial(m); AudioSys.shot(this.weaponId, sp.pan, (this.stats.noiseMul || 1) < 0.7);
      const pm = BP.personaMods ? BP.personaMods(this) : null;
      if (suppressMode) {
        t.suppressed = Math.min(1.4, t.suppressed + ((this.roleId === 'heavy' ? 0.3 : 0.2) * (pm ? pm.suppressMul : 1)));
        if (G.squadStats) G.squadStats.suppressBursts = (G.squadStats.suppressBursts || 0) + 1;
      }
      if (hit) {
        const head = !suppressMode && Math.random() < (this.roleId === 'marksman' && this.slotId === 'marksman' ? 0.18 : (this.roleId === 'marksman' ? 0.16 : 0.1));
        const airT = !!(t.def.fly || t.isHeli || t.isJet || t.isUCAV || t.isKamikaze);
        const armT = !!(t.isVehicle || t.isBoat);
        const leaderAlive = G.allies.some(x => x.alive && !x.downed && x.roleId === 'leader');
        const cmdNow = this.teamOrder || G.command || 'advance';
        let dmg = this.dmgBody * (head ? 1.55 : 1) * (suppressMode ? 0.62 : 1) * (cmdNow === 'focus' ? 1.25 : 1) * (this.buffT > 0 ? 1.2 : 1) * (this.weaponId === 'dmr' ? 1.08 : 1) * ((G.mods && G.mods.allyDmgMul) || 1);
        // v0.12: 威信（服从与协同）与复仇率（队员个性）共同影响输出
        dmg *= (0.9 + clamp((G.authority != null ? G.authority : 70), 0, 100) / 500) * (1 + clamp(this.grudge || 0, 0, 100) / 600) * (this.wounded ? 0.86 : 1);
        if (leaderAlive) dmg *= 1.08;
        if (pm) { dmg *= pm.dmgMul; if (cmdNow === 'focus' && G.focusTarget === t) dmg *= pm.focusDmgMul; }
        if (G.decapT > 0 && G.decapTarget === t) dmg *= 1.25;
        if (this.ambushDamageT > 0) dmg *= 1.5;
        if (armT) { dmg *= this.roleId === 'heavy' ? 0.75 : 0.45; if (pm) dmg *= pm.vehicleDmgMul; }
        if (airT) dmg *= this.roleId === 'heavy' ? 0.6 : 0.5;
        const res = t.takeDamage(dmg, head ? 'head' : 'chest', { point: target, weapon: { name: this.name + ' 的 ' + this.stats.short, pen: 0.32 }, sourceType: 'ally', source: this });
        if (res && res.dealt > 0) {
          FX.damageNumber(target, res.dealt, head, res.killed);
          if (res.killed) { BP.uiHitmarker && BP.uiHitmarker(head, true); if (BP.SquadVoice) BP.SquadVoice.onKill(this, t); }
        }
      } else {
        FX.sparkBurst(end, null, 1, 0xffb65a, 2.5, 0.03, 9, 0.22);
      }
    }
    tryAutoSkill(living) {
      const p = G.player; const px = p.pos.x, pz = p.pos.z;
      if (this.opId === 'rook') {
        if (G.squadTactics && G.squadTactics.combat) { this.buffT = 4; this.skillCd = 12; this.radioCall('收到，按火力组交替掩护！'); } else this.skillCd = 1.6;
      } else if (this.opId === 'assault') {
        const near = living.some(e => Math.hypot(e.pos.x - px, e.pos.z - pz) < 16);
        if (near) { this.buffT = 6; this.skillCd = this.skillMax; AudioSys.skill(); BP.toast(`${this.name} 发动「突进脉冲」`, 'good', 1600); this.radioCall('突进脉冲启动，前压！'); }
      } else if (this.opId === 'recon') {
        const n = BP.Director.revealEnemies(this.pos, 26, 6, true);
        if (n > 0) { this.skillCd = this.skillMax; AudioSys.radio(); BP.toast(`${this.name} 标记了 ${n} 个目标`, 'info', 1600); this.radioCall('鹰眼扫描完成，目标已标记。'); } else this.skillCd = 2.5;
      } else if (this.opId === 'support') {
        const w = p.weapon; const need = p.hp < 78 || p.armor < 45 || (w && w.reserve < w.s.reserve * 0.35);
        if (need) {
          this.skillCd = this.skillMax; p.hp = Math.min(p.maxHp, p.hp + 18); p.armor = Math.min(p.maxArmor, p.armor + 18);
          p.weapons.primary.reserve += Math.ceil(p.weapons.primary.s.reserve * 0.22); p.weapons.sidearm.reserve += Math.ceil(p.weapons.sidearm.s.reserve * 0.22);
          AudioSys.heal(); BP.toast(`${this.name} 提供了补给脉冲`, 'good', 1600); this.radioCall('补给脉冲展开，护甲与备弹已补。');
        } else this.skillCd = 2.2;
      } else if (this.opId === 'expert') {
        const near = living.filter(e => Math.hypot(e.pos.x - px, e.pos.z - pz) < 11);
        if (near.length >= 2 || near.some(e => e.isBoss)) { const n = BP.Director.stunEnemies(this.pos, 11, 2.4, 1.2); this.skillCd = this.skillMax; AudioSys.stun(); BP.toast(`${this.name} 瘫痪了 ${n} 个目标`, 'good', 1600); this.radioCall('电磁干扰释放，敌方电子设备瘫痪。'); }
        else this.skillCd = 2.0;
      }
    }
    tryAtRocket() {
      const D = BP.Director; if (!D || !D.fireRocket) { this.rocketCd = 1.2; return; }
      let best = null, bd = 44, bdist = 0;
      for (const e of G.enemies) {
        if (!e.alive) continue;
        if (!(e.isVehicle || e.isBoat || e.isHeli)) continue;
        const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
        if (d < 5 || d > bd) continue;
        const ty = e.isHeli ? e.pos.y : e.pos.y + 1.2;
        if (BP.lineBlocked(this.pos.x, this.pos.y + 1.55, this.pos.z, e.pos.x, ty, e.pos.z, 0)) continue;
        bd = d; best = e; bdist = d;
      }
      if (!best) { this.rocketCd = 0.8; return; }
      const lead = bdist / 36; const tx = best.pos.x + (best._vx || 0) * lead * 0.4, tz = best.pos.z + (best._vz || 0) * lead * 0.4, ty = best.isHeli ? best.pos.y : best.pos.y + 1.25;
      const mx = this.pos.x + Math.sin(this.yaw) * 0.7, my = this.pos.y + 1.55, mz = this.pos.z + Math.cos(this.yaw) * 0.7;
      let dx = tx - mx, dy = ty - my, dz = tz - mz; const dl = Math.hypot(dx, dy, dz) || 1; dx = dx / dl + rand(-0.018, 0.018); dy = dy / dl + rand(-0.012, 0.012); dz = dz / dl + rand(-0.018, 0.018);
      const v = 36, vl = Math.hypot(dx, dy, dz) || 1; dx /= vl; dy /= vl; dz /= vl;
      const pmAt = BP.personaMods ? BP.personaMods(this) : null;
      D.fireRocket({ x: mx, y: my, z: mz }, { x: dx * v, y: dy * v + 0.5, z: dz * v }, { kind: 'at', owner: 'player', allyOwned: true, dmg: 108 * (pmAt ? pmAt.dmgMul * pmAt.vehicleDmgMul : 1), radius: 3.4, pen: 0.82, gravity: 0.75, speed: v, life: 3.0, vehicleMul: 1.9, weapon: { name: this.name + ' · 反装甲火箭', pen: 0.82 } });
      FX.flash({ x: mx, y: my, z: mz }, 30, 0.05, 0xffc07a);
      const sp = AudioSys.spatial({ x: mx, z: mz }); AudioSys.shot('ar', sp.pan);
      if (this.atCallT <= 0) { this.atCallT = 8; this.radioCall('反装甲火箭发射，压制载具！'); }
      if (G.squadStats) G.squadStats.atRockets = (G.squadStats.atRockets || 0) + 1;
      this.rocketCd = rand(5.8, 7.4) * (pmAt ? pmAt.rocketCdMul : 1);
    }
    medicTick() {
      const p = G.player; if (!p) { this.medicCd = 2.5; return; }
      let best = null, frac = 0.86;
      for (const a of G.allies) {
        if (a === this || !a.alive || a.downed) continue;
        if (Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z) > 7.5) continue;
        const f = a.hp / a.maxHp; if (f < frac) { frac = f; best = a; }
      }
      if (p && !p.dead && !p.vehicleRef && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 7.5) {
        const f = p.hp / (p.maxHp || 100); if (f < frac) { frac = f; best = p; }
      }
      if (best) {
        const pmM = BP.personaMods ? BP.personaMods(this) : null;
        const heal = Math.round((best === p ? 7 : 12) * (pmM ? pmM.healMul : 1));
        best.hp = Math.min(best === p ? (p.maxHp || 100) : best.maxHp, best.hp + heal);
        this.medicT = 1.4; this.medicCd = 3.4;
        if (best === p) BP.toast('卫生员：已为你处理伤口 +' + heal, 'good', 1700);
        else { FX.sparkBurst({ x: best.pos.x, y: best.pos.y + 1.1, z: best.pos.z }, { x: 0, y: 1, z: 0 }, 2, 0x7cf0a2, 1.4, 0.03, 4, 0.3); }
        if (G.squadStats) G.squadStats.medicHeals = (G.squadStats.medicHeals || 0) + 1;
      } else this.medicCd = 1.6;
    }
    dispose() { this.releaseCover(); if (this.group && this.group.parent) this.group.parent.remove(this.group); }
  }

  // --------------------------------------------------------------------------
  // SquadTactics (CPU-only): bounding overwatch, formations, sectors, enemy squads
  // All decisions are throttled (0.25-0.5s ticks) and cached on the JS heap.
  // --------------------------------------------------------------------------
  const SquadTactics = {
    reset() {
      G.squadTactics = { combat: false, boundTeam: 0, boundT: 3.8, roles: [], formation: 'wedge', formationTargets: [], formT: 0, fx: 0, fz: 0, fyaw: 0, threat: null, tick: 0, enemyTick: 0, calloutT: 0, wasCombat: false, calmT: 0, serial: 0, enemyGrenadeT: 7, enemySmokeT: 0, enemyGrenades: 0, enemySmokes: 0, swarmLaunches: 0, uavActive: 0, uavT: 0, uavOp: null };
    },
    ensureUavMesh() {
      if (this._uavMesh && this._uavMesh.parent) return this._uavMesh;
      if (!G.world || !G.world.scene) return null;
      const g = new THREE.Group();
      const dark = new THREE.MeshBasicMaterial({ color: 0x18242a, fog: true });
      const glow = new THREE.MeshBasicMaterial({ color: 0x6ef2f5, toneMapped: false });
      const b = (sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), dark); m.position.set(x, y, z); g.add(m); return m; };
      b(0.34, 0.1, 0.34, 0, 0, 0); b(0.9, 0.04, 0.06, 0, 0.02, 0); b(0.06, 0.04, 0.9, 0, 0.02, 0);
      for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 8), glow); r.position.set(x, 0.06, z); g.add(r); }
      g.visible = false; G.world.scene.add(g); this._uavMesh = g; return g;
    },
    deploySquadUAV(op) {
      if (G.jammerActive) return false;
      const sq = G.squadTactics; if (!sq || sq.uavActive > 0.8) return false;
      sq.uavActive = 5.6; sq.uavT = 0; sq.uavOp = op || null;
      BP.radio && BP.radio('无人机操控手 · ' + (op ? op.name : '小队'), '小型侦察机升空，前方热源标记中。', 2300);
      if (G.squadStats) G.squadStats.uavSorties = (G.squadStats.uavSorties || 0) + 1;
      return true;
    },
    update(dt) {
      const p = G.player; if (!p) return;
      const sq = G.squadTactics || (this.reset(), G.squadTactics);
      // v6: drone operator's recon UAV (one pooled mesh, reveals nearby contacts, runs on CPU)
      if (sq.uavActive > 0) {
        sq.uavActive -= dt; sq.uavT += dt;
        const mesh = this.ensureUavMesh();
        if (mesh) {
          const ang = sq.uavT * 1.35; const rad = 7.5;
          const cy = p.pos.y + ((p.vehicleRef && p.vehicleRef.type === 'heli') ? 4.6 : 3.3) + Math.sin(sq.uavT * 2.1) * 0.35;
          const ux = p.pos.x + Math.cos(ang) * rad, uz = p.pos.z + Math.sin(ang) * rad;
          mesh.visible = true; mesh.position.set(ux, cy, uz); mesh.rotation.y = -ang;
          for (const e of G.enemies) {
            if (!e.alive) continue;
            if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) <= 30 || Math.hypot(e.pos.x - ux, e.pos.z - uz) <= 30) {
              e.revealT = Math.max(e.revealT || 0, G.runTime + 0.8); if (e.markSpotted) e.markSpotted();
            }
          }
          if (sq.uavActive <= 0) { mesh.visible = false; BP.radio && BP.radio('无人机操控手', '侦察机返航，数据已同步。', 1900); }
        } else sq.uavActive = 0;
      }
      const allies = G.allies.filter(a => a.alive && !a.downed);
      // 1) Threat detection (nearest combat enemy to the player)
      let threat = null, bd = 42;
      for (const e of G.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
        const active = e.state === 'combat' || e.state === 'search' || (e.isBoss && d < 46);
        if (active && d < bd) { bd = d; threat = e; }
      }
      const combat = !!threat;
      if (combat && !sq.wasCombat) {
        sq.boundTeam = 0; sq.boundT = 3.9; sq.serial++;
        if (G.squadStats) G.squadStats.contacts = (G.squadStats.contacts || 0) + 1;
        const dx = threat.pos.x - p.pos.x, dz = threat.pos.z - p.pos.z;
        const fdot = dx * (-Math.sin(p.yaw)) + dz * (-Math.cos(p.yaw));
        const rdot = dx * Math.cos(p.yaw) + dz * (-Math.sin(p.yaw));
        const rel = Math.atan2(rdot, fdot); // + = right of player facing
        let clock = Math.round(rel / (Math.PI / 6)); clock = ((clock % 12) + 12) % 12; if (clock === 0) clock = 12;
        const dist = Math.round(Math.hypot(dx, dz));
        const tacticLine = sq.boundTeam === 0 ? 'B 组掩护，A 组准备跃进。' : 'A 组掩护，B 组准备跃进。';
        const cv = BP.SquadVoice ? BP.SquadVoice.contactCall(threat, clock, dist) : null;
        const line = cv ? `${cv.ack} ${tacticLine}` : `3D 接敌：${clock} 点方向，${dist} 米，${threat.displayName}！${tacticLine}`;
        BP.radio(cv ? cv.speaker : '小队频道 · 接敌报告', line, 3600); AudioSys.radio();
        if (G.squadStats) G.squadStats.radios = (G.squadStats.radios || 0) + 1;
      }
      if (!combat) { sq.calmT += dt; if (sq.calmT > 5) sq.wasCombat = false; } else { sq.calmT = 0; sq.wasCombat = true; }
      sq.threat = threat; sq.combat = combat;
      const Dst = BP.Director && BP.Director.stage;
      sq.defend = (Dst && Dst.type === 'defend' && G.objectivePos) ? { x: G.objectivePos.x, z: G.objectivePos.z, r: Math.min(4.8, (Dst.radius || 5) - 0.2) } : null;

      // 2) Alternate bounding teams while in contact (3.8-5.0 s bounds, contact expected)
      if (combat) {
        sq.boundT -= dt;
        if (sq.boundT <= 0) {
          sq.boundTeam = 1 - sq.boundTeam; sq.boundT = 3.8 + rand(0, 1.1); sq.serial++;
          if (G.squadStats) G.squadStats.bounds = (G.squadStats.bounds || 0) + 1;
        }
      }

      // 3) Roles by command + fireteam specialisation (v0.16: per-fireteam order overrides global command)
      const cmd = G.command || 'advance';
      if (!sq.roles) sq.roles = [];
      const roleArr = sq.roles;
      for (const a of G.allies) {
        const tcmd = (a.teamOrder && a.teamOrder !== 'auto') ? a.teamOrder : cmd;
        if (tcmd === 'regroup') { roleArr[a.index] = 'follow'; continue; }
        if (tcmd === 'scout') { roleArr[a.index] = (a.roleId === 'medic' || a.roleId === 'drone' || a.roleId === 'heavy') ? 'overwatch' : 'recon'; continue; }
        if (!combat) { roleArr[a.index] = 'follow'; continue; }
        if (tcmd === 'recon') { roleArr[a.index] = (a.roleId === 'medic' || a.roleId === 'drone') ? 'overwatch' : 'recon'; continue; }
        if (tcmd === 'flank') {
          if (a.roleId === 'heavy' || a.roleId === 'drone' || a.roleId === 'medic') roleArr[a.index] = 'overwatch';
          else roleArr[a.index] = 'flank';
          continue;
        }
        if (a.roleId === 'heavy' || a.roleId === 'drone' || a.roleId === 'medic') { roleArr[a.index] = 'overwatch'; continue; }
        if (tcmd === 'hold' || tcmd === 'suppress') roleArr[a.index] = 'overwatch';
        else roleArr[a.index] = ((a.team % 2) === sq.boundTeam ? 'bound' : 'overwatch');
      }

      // 4) Formation targets relative to the player — cached & recomputed ~6 Hz / on movement (no per-frame arrays/objects)
      sq.formT = (sq.formT || 0) - dt;
      const inside = (p.pos.x < -21.5 && p.pos.z > -20 && p.pos.z < 8) || (p.pos.x > 12 && p.pos.x < 36 && p.pos.z > 19 && p.pos.z < 35);
      const docForm = (G.squadDoctrine && G.squadDoctrine.formation) || 'auto';
      const form = docForm === 'auto' ? (inside ? 'file' : 'wedge') : docForm; const n = G.allies.length;
      const dyaw = Math.atan2(Math.sin(p.yaw - (sq.fyaw || 0)), Math.cos(p.yaw - (sq.fyaw || 0)));
      const needForm = sq.formT <= 0 || sq.formation !== form || !sq.formationTargets || sq.formationTargets.length !== n
        || Math.hypot(p.pos.x - (sq.fx || 0), p.pos.z - (sq.fz || 0)) > 0.85 || Math.abs(dyaw) > 0.1;
      if (needForm) {
        sq.formT = 0.16; sq.formation = form; sq.fx = p.pos.x; sq.fz = p.pos.z; sq.fyaw = p.yaw;
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
        // v0.16: procedural formation offsets for 2–17 allies (10/14/18-man squads)
        let offsets;
        if (form === 'file') offsets = Array.from({ length: n }, (_, k) => [k % 2 ? 0.55 : -0.55, 1.7 + 1.15 * k]);
        else if (form === 'line') offsets = n <= 2 ? [[-2.6, 1.1], [2.6, 1.1]].slice(0, n)
          : [[-5.0, 2.0], [-2.5, 1.5], [0, 1.25], [2.5, 1.5], [5.0, 2.0], [-3.8, 3.7], [3.8, 3.7], [-1.3, 3.5], [1.3, 3.5],
             [-3.2, 5.2], [3.2, 5.2], [-1.6, 6.3], [1.6, 6.3], [-4.8, 6.6], [4.8, 6.6], [0, 7.5], [6.4, 7.5]].slice(0, n);
        else offsets = n <= 2 ? [[-2.1, 1.15], [2.1, 1.15]].slice(0, n)
          : [[-2.3, 1.35], [2.3, 1.35], [-3.9, 2.1], [3.9, 2.1], [-1.3, 3.25], [1.3, 3.25], [-5.3, 3.35], [5.3, 3.35], [0, 4.9],
             [-3.2, 6.1], [3.2, 6.1], [-1.6, 6.9], [1.6, 6.9], [-4.8, 7.3], [4.8, 7.3], [0, 8.1], [6.4, 8.3]].slice(0, n);
        if (!sq.formationTargets) sq.formationTargets = [];
        for (let i = 0; i < offsets.length; i++) {
          const [lat, back] = offsets[i];
          let tx = p.pos.x + rx * lat - fx * back, tz = p.pos.z + rz * lat - fz * back;
          if (BP.clampLand) { const cl = BP.clampLand(tx, tz, p.pos.x, p.pos.z); tx = cl.x; tz = cl.z; } else { tx = clamp(tx, -45.5, 45.5); tz = clamp(tz, -39.5, 39.5); }
          if (i < n) { const dToP = Math.hypot(tx - p.pos.x, tz - p.pos.z); if (dToP < 1.1) tx += rx * (i % 2 ? 1 : -1) * 1.4; }
          const slot = sq.formationTargets[i] || (sq.formationTargets[i] = { x: 0, z: 0 });
          slot.x = tx; slot.z = tz;
        }
        sq.formationTargets.length = offsets.length;
      }

      // 5) Radio callouts during bounds (throttled)
      if (combat) {
        sq.calloutT -= dt;
        if (sq.calloutT <= 0) {
          sq.calloutT = 7.8;
          const over = sq.boundTeam === 0 ? 'B/C 组' : 'A/D 组', mov = sq.boundTeam === 0 ? 'A/D 组' : 'B/C 组';
          BP.radio('小队频道', `${over}压制，${mov}跃进！`, 1900);
          if (G.squadStats) G.squadStats.radios = (G.squadStats.radios || 0) + 1;
        }
      }

      // 6) Enemy squad roles (CPU, every 0.55s): base-of-fire + maneuver element with opposite wings
      sq.enemyTick -= dt;
      if (sq.enemyTick <= 0) {
        sq.enemyTick = 0.55;
        const list = G.enemies.filter(e => e.alive && !e.isBoss && !e.def.fly && !e.def.vehicle && !e.isBoat && (e.state === 'combat' || e.state === 'search'));
        list.sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z));
        // v0.17: scout fireteams paint nearby contacts on the tactical feed
        for (const a of allies) {
          if (a.teamOrder !== 'scout' && !(cmd === 'scout' && !a.teamOrder)) continue;
          for (const e of G.enemies) {
            if (!e.alive) continue;
            if (Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z) < 20) { e.revealT = Math.max(e.revealT || 0, G.runTime + 1.2); if (e.markSpotted) e.markSpotted(); }
          }
        }
        for (let i = 0; i < list.length; i++) {
          const e = list[i]; const grp = i % 3; e.squadSquad = Math.floor(i / 3);
          if (list.length <= 1) { e.squadRole = null; e.squadSide = null; continue; }
          if (grp === 0) { e.squadRole = 'base'; e.squadSide = null; }
          else { e.squadRole = 'maneuver'; e.squadSide = grp === 1 ? -1 : 1; if (e.flankT <= 0 && e.flankTimer < 0.9) e.flankTimer = rand(1.4, 3.0); }
        }
        for (const e of G.enemies) if (!e.alive || e.isBoss || e.def.fly || e.def.vehicle || e.isBoat) { e.squadRole = null; e.squadSide = null; }
        const groundCombat = G.enemies.filter(e => e.alive && !e.isBoss && !e.def.fly && !e.def.vehicle && !e.isBoat && (e.state === 'combat' || e.state === 'search'));
        // 6a) contact report relay (delayed + position fuzz): a spotter shares with squadmates who lost sight
        const spotters = groundCombat.filter(e => e.lastSeen >= G.runTime - 0.7);
        if (spotters.length) {
          const s0 = spotters[0]; const sx = s0.lastKnown.x, sz = s0.lastKnown.z;
          for (const e of groundCombat) {
            if (e === s0) continue;
            if (e.lastSeen < G.runTime - 4.5 && Math.hypot(e.pos.x - s0.pos.x, e.pos.z - s0.pos.z) < 28) {
              e.lastKnown.set(sx + Math.sin(G.runTime * 0.9 + e.seed) * 1.8, 1, sz + Math.cos(G.runTime * 1.1 + e.seed) * 1.8);
              e.lastSeen = G.runTime - 1.2;
              if (e.state !== 'combat') e.enterCombat(e.lastKnown, 0.4, true);
            }
          }
          // 6b) forward observers / UCAV calls corrected target data to tanks
          for (const t of G.enemies) if (t.alive && t.isVehicle && t.lastSeen < G.runTime - 2 && Math.hypot(t.pos.x - s0.pos.x, t.pos.z - s0.pos.z) < 65) {
            t.lastKnown.copy(s0.lastKnown); t.lastSeen = G.runTime - 1.8; if (t.state !== 'combat') t.enterCombat(t.lastKnown, 0.5, true);
          }
        }
        // 6c) enemy smoke screen: squad bloodied (>=2 losses in 5.5s) or tank crippled -> smoke & reposition
        sq.enemySmokeT = Math.max(0, (sq.enemySmokeT || 0) - 0.55);
        const recent = (BP.Director && BP.Director.recentDeaths) ? BP.Director.recentDeaths.length : 0;
        const hurtTank = G.enemies.find(e => e.alive && e.isVehicle && e.hp < e.maxHp * 0.58);
        if (sq.enemySmokeT <= 0 && groundCombat.length && (recent >= 2 || hurtTank)) {
          sq.enemySmokeT = 23;
          let cx = 0, cz = 0, cn = 0;
          if (hurtTank) { cx = hurtTank.pos.x + Math.sin(G.runTime * 0.8) * 2; cz = hurtTank.pos.z + Math.cos(G.runTime * 0.8) * 2; }
          else for (const e of groundCombat) if (e.state === 'combat') { cx += e.pos.x; cz += e.pos.z; cn++; }
          if (cn) { cx /= cn; cz /= cn; }
          BP.Director && BP.Director.spawnSmokeAt({ x: cx, z: cz });
          if (BP.Director) BP.Director.recentDeaths = [];
          BP.toast && BP.toast(hurtTank ? '敌方坦克释放烟幕 · 掩护转移' : '敌方施放烟幕 · 小队正在脱离接触', 'warn', 2100);
          BP.radio && BP.radio('小队频道', '敌方烟幕！别盲目前压，用热像和手雷清掩体。', 2200);
          if (G.squadStats) G.squadStats.enemySmokes = (G.squadStats.enemySmokes || 0) + 1;
        }
        // 6d) enemy grenadier: flush player out of cover when contact is close and visual is broken
        sq.enemyGrenadeT = (sq.enemyGrenadeT !== undefined ? sq.enemyGrenadeT : 7) - 0.55;
        if (sq.enemyGrenadeT <= 0 && groundCombat.length && p && !p.dead) {
          let thrower = null, best = 24;
          for (const e of groundCombat) {
            if (e.type !== 'rifleman' && e.type !== 'assault') continue;
            if (G.runTime - e.lastSeen > 3.5) continue;
            const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
            if (d > 8 && d < 22 && d < best && e.coverTimer > 0.4) { best = d; thrower = e; }
          }
          if (thrower) {
            sq.enemyGrenadeT = rand(11, 16);
            if (!Number.isFinite(thrower.yaw) || !Number.isFinite(thrower.pos.x) || !Number.isFinite(thrower.pos.z) || !Number.isFinite(p.pos.x) || !Number.isFinite(p.pos.z)) { sq.enemyGrenadeT = 2.2; return; }
            const fx = Math.sin(thrower.yaw), fz = Math.cos(thrower.yaw);
            const sx = thrower.pos.x + fx * 0.6, sy = thrower.pos.y + 1.75, sz = thrower.pos.z + fz * 0.6;
            const tx = p.pos.x + rand(-2.1, 2.1), tz = p.pos.z + rand(-2.1, 2.1); const ty = BP.floorAt(tx, tz, p.pos.y + 0.8, 0.9) + 0.2;
            const dx = tx - sx, dz = tz - sz; const T = clamp(Math.hypot(dx, dz) / 10.5, 0.6, 1.65), g = 15;
            BP.Director.spawnGrenade(new THREE.Vector3(sx, sy, sz), new THREE.Vector3(dx / T, (ty - sy + 0.5 * g * T * T) / T, dz / T), rand(1.45, 1.8), 'enemy');
            BP.toast && BP.toast('敌方投弹！离开当前掩体！', 'danger', 1900);
            BP.radio && BP.radio('小队频道', '手雷！散开——', 1600);
            AudioSys.radio && AudioSys.radio();
            if (G.squadStats) G.squadStats.enemyGrenades = (G.squadStats.enemyGrenades || 0) + 1;
            thrower.coverTimer = Math.max(thrower.coverTimer, 0.9);
          } else sq.enemyGrenadeT = 2.2;
        }
      }
    }
  };

  // --------------------------------------------------------------------------
  // Director: mission stage runner, spawning, supports, commands
  // --------------------------------------------------------------------------
  const Director = {
    init() {
      this.stageIndex = -1; this.stage = null; this.progress = 0; this.stageDelay = 0; this.stageActive = false;
      this.prompt = ''; this.detail = ''; this.deadT = 0; this.endHandled = false;
      this.defendElapsed = 0; this.wavesDone = []; this.boss = null; this.reconT = 0; this.reconMesh = null; this.reconScanT = 0;
      this.stageFlash = 0; this.spottedShown = false;
      this.commandWheelCooldown = 0;
      this.fragoFlags = new Set(); this.narrativeT = 0; this._contactCount = 0; this._contactLineT = -99;
      this.lowHpT = -99; this.lowHpLines = 0; this._downSeen = 0; this._bossP2 = false;
      this.reinforceCount = 0; this.lastReinforceT = -99; this._midStageShown = false;
      this.recentDeaths = []; this._tankLine = false; this._ucavLine = false; this._swarmLine = false; this._loiterLine = false; this._heliLine = false; this._jetLine = false; this._boatLine = false;
      this.swarmSeq = 0; this.orderNextT = 0; this.orderSeq = 0; this.compliance = 100; this.orderStats = { issued: 0, completed: 0, failed: 0 }; this._swarmTacticLine = false; this._orderAcc = 0;
    },
    reset() {
      this.init();
      if (BP.VehicleSys) BP.VehicleSys.clear();
      // remove world entities
      for (const e of G.enemies) e.dispose();
      for (const a of G.allies) a.dispose();
      for (const pk of G.pickups) if (pk.mesh && pk.mesh.parent) pk.mesh.parent.remove(pk.mesh);
      for (const g of G.projectiles) if (g.mesh && g.mesh.parent) g.mesh.parent.remove(g.mesh);
      for (const s of G.smokes) if (s.mesh && s.mesh.parent) s.mesh.parent.remove(s.mesh);
      for (const r of (G.rockets || [])) if (r.mesh && r.mesh.parent) r.mesh.parent.remove(r.mesh);
      for (const d of (G.friendlyDrones || [])) if (d.mesh && d.mesh.parent) d.mesh.parent.remove(d.mesh);
      if (this.reconMesh && this.reconMesh.parent) this.reconMesh.parent.remove(this.reconMesh);
      if (G.turrets) for (const t of G.turrets) if (t.group && t.group.parent) t.group.parent.remove(t.group);
      G.turrets = []; G.enemies = []; G.allies = []; G.pickups = []; G.projectiles = []; G.smokes = []; G.rockets = []; G.friendlyDrones = []; G.swarmGroups = []; G.squadOrder = null; G.reconT = 0; G.focusTarget = null; G.boss = null; G.command = 'advance'; G.objectivePos = null;
      G.teamOrders = {}; G.squadPlan = 'standard'; G.planCd = 0; G.squadBuffT = 0;
      G.squadStats = { contacts: 0, bounds: 0, suppressBursts: 0, radios: 0, enemyGrenades: 0, enemySmokes: 0, tankKills: 0, droneKills: 0, ucavShared: 0, swarmLaunches: 0, airKills: 0, boatKills: 0, uavSorties: 0, atRockets: 0, medicHeals: 0, droneStrikes: 0, heavyAA: 0, personaLines: 0, banter: 0, doctrineChanges: 0, combos: 0, teamOrders: 0, planChanges: 0, tacticalOrders: 0, decapOrders: 0, ambushOrders: 0, ambushTriggers: 0 }; G.squadRoleStats = G.squadStats; G.frago = ''; G.commanderLog = [];
      G.squadDoctrine = BP.ensureDoctrine ? BP.ensureDoctrine() : { roe: 'balanced', formation: 'auto', posture: 'balanced' };
      G.hqDirective = null; G.hqDirectiveCount = 0;
      if (BP.SquadVoice) BP.SquadVoice.reset();
      if (BP.Decisions) BP.Decisions.reset();
      SquadTactics.reset();
      FX.reset();
      if (BP.Jungle) BP.Jungle.reset();
      if (BP.Battlefield) BP.Battlefield.reset();
      if (BP.Warfare) BP.Warfare.reset();
      G.jammerActive = false;
      if (BP.Bases) BP.Bases.hideBanner();
      this.airTargets = []; this.prompt = ''; this.detail = '';
      this.droneStrikeCd = 0;
    },
    // ------------------------------------------------------------------------
    // v8: two-way squad command chain (all CPU logic)
    //  - player in slot 0: commander, X opens the command wheel (issueCommand)
    //  - player in slots 1-9: AI commander issues timed orders; player must execute
    // ------------------------------------------------------------------------
    getCommander() {
      if (G.playerIsLeader) return null;
      let c = G.aiLeader;
      if (c && c.alive && !c.downed) return c;
      let next = G.allies.find(a => a.alive && !a.downed && a.roleId === 'leader') || G.allies.find(a => a.alive && !a.downed);
      if (next) { for (const a of G.allies) a.isCommander = false; next.isCommander = true; G.aiLeader = next; return next; }
      G.aiLeader = null; return null;
    },
    completeOrder(success, customLine) {
      const o = G.squadOrder; if (!o || !o.active) return;
      o.active = false; const cmdr = G.aiLeader; const cName = cmdr ? `${cmdr.roleLabel} · ${cmdr.name.split('·').pop().trim()}` : '队长';
      if (success) {
        this.orderStats.completed++; G.stats.ordersCompleted = (G.stats.ordersCompleted || 0) + 1;
        const depAlive = G.allies.some(a => a.alive && !a.downed && a.slotId === 'deputy');
        const cGain = depAlive ? 5 : 4;
        G.compliance = Math.min(100, (G.compliance || 100) + cGain);
        if (G.player) G.player.cp = Math.min(G.player.maxCp, G.player.cp + 1);
        BP.toast(`受令完成：${o.short} · 服从度 +${cGain} / 指挥点 +1`, 'good', 2500);
        BP.radio(cName, customLine || o.okLine || '执行到位，按计划继续推进。', 2000); AudioSys.objective();
      } else {
        this.orderStats.failed++; G.stats.ordersFailed = (G.stats.ordersFailed || 0) + 1;
        G.compliance = Math.max(0, (G.compliance || 100) - 12);
        BP.toast(`命令超时：${o.short} · 服从度 -12`, 'danger', 2800);
        BP.radio(cName, o.failLine || '破阵，你偏出命令了！回到队伍里，听我口令行动。', 2400); AudioSys.dryFire();
      }
      G.squadOrder = Object.assign({}, o, { active: false, done: success });
      if (BP.SquadVoice) BP.SquadVoice.onOrderComplete(success, cmdr);
      this.orderNextT = 7.0 + rand(0, 1.8);
    },
    issueNextOrder(cmdr) {
      const p = G.player; if (!p || p.dead || G.playerIsLeader) return null;
      const role = G.playerRoleId || p.roleId;
      const last = G.squadOrder ? G.squadOrder.type : '';
      const stage = this.stage || {}; const obj = G.objectivePos;
      let o = null;
      const push = (d) => { o = Object.assign({ active: true, progress: 0, timeMax: 22, timeLeft: 22, issued: G.runTime }, d); o.timeLeft = o.timeLeft || o.timeMax; return o; };
      // 1) downed teammate first — anyone can hold F to help, medic is faster
      const downed = G.allies.find(a => a.alive && a.downed && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 34);
      if (downed && last !== 'medic') {
        push({ type: 'medic', target: downed, short: `扶起 ${downed.callsign || downed.name}`, label: `队长命令：扶起倒地队友【${downed.name}】`, detail: `靠近后按住 F 扶起（1.6 秒）`, timeMax: 20, reviveT: 0, radio: `破阵，${downed.name} 倒下了！立刻过去把他扶起来，按住 F 别松手！`, okLine: '救回来了！继续守住位置。', failLine: '队友还倒在地上，你为什么没过去？' });
      } else if (role === 'drone' && last !== 'drone' && (G.reconT || 0) <= 0 && p.roleSkillCd <= 0) {
        push({ type: 'drone', short: '放飞侦察无人机', label: '队长命令：放飞单兵侦察无人机', detail: '按 Z 释放侦察机，标记前方敌情', timeMax: 16, radio: '蜂眼，这里是指挥席。前方情况不明——按 Z 放飞你的侦察无人机，把敌情标出来！', okLine: '侦察数据收到，射界清楚了。', failLine: '无人机还没升空，我们就是在盲打！' });
      } else {
        // priority target: vehicles for AT, otherwise nearest enemy in contact range
        let tgt = null, bd = 1e9;
        if (role === 'at') {
          for (const e of G.enemies) if (e.alive && (e.isVehicle || e.isBoat || e.isHeli || e.isJet || e.isUCAV) && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 70) { const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d < bd) { bd = d; tgt = e; } }
        }
        if (!tgt) for (const e of G.enemies) {
          if (!e.alive) continue; const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
          if (d < 48) { const sc = d - (e.revealT > G.runTime ? 8 : 0) - (e.isKamikaze ? 10 : 0) - (e.isBoss ? 5 : 0) - (e.tag ? 4 : 0); if (sc < bd) { bd = sc; tgt = e; } }
        }
        const pDistObj = obj ? Math.hypot(p.pos.x - obj.x, p.pos.z - obj.z) : 0;
        const defend = stage.type === 'defend', r = (stage.radius || 5) + 1.6;
        if (defend && obj && pDistObj > r && last !== 'move') {
          push({ type: 'move', x: obj.x, z: obj.z, radius: r, startDist: pDistObj, short: '回到防守圈', label: `队长命令：回到${stage.holdText || '目标区'}防御圈`, detail: `你离防守位置 ${Math.round(pDistObj)} 米，立刻归位`, timeMax: 16, radio: `破阵，别离开防御圈！立刻回到${stage.holdText || '目标区'}位置，我们得一起守住这里！`, okLine: '归位了，注意射界。', failLine: '你离防线太远了，下一波怎么顶？' });
        } else if (defend && obj && pDistObj <= r && last !== 'cover') {
          push({ type: 'cover', short: '靠拢队长掩护', label: '队长命令：靠拢队长，保持掩护距离', detail: '在队长 8 米内停留 4.5 秒，别单独暴露', timeMax: 16, holdT: 0, radio: '保持队形，靠到我附近来，别一个人站在空地上——贴着我守 4.5 秒。', okLine: '队形稳了，继续守住！', failLine: '队形散了，你想被蜂群单独盯上吗？' });
        } else if (tgt && (last === 'focus' || last === 'cover' || last === 'move') && role !== 'heavy' && role !== 'marksman') {
          // suppress alternates with focus for automatic weapons
          push({ type: 'suppress', target: tgt, needShots: 12, startShots: p.stats.shots || 0, short: `压制 ${tgt.displayName}`, label: `队长命令：火力压制【${tgt.displayName}】`, detail: '朝目标方向打出 12 发子弹，压住它的掩体', timeMax: 18, radio: `自动武器压制！瞄准 ${tgt.displayName} 打 12 发，把它的头按下去！`, okLine: '压住了，机动组上！', failLine: '火力没压上去，敌人要探头了！' });
        } else if (tgt && last !== 'focus') {
          push({ type: 'focus', target: tgt, startHp: tgt.hp, short: `集火 ${tgt.displayName}`, label: `队长命令：集火【${tgt.displayName}】`, detail: role === 'at' ? '用反装甲武器攻击该目标，或配合队友将其压制' : '瞄准并射击该目标，将其打至 72% 血以下或击毙', timeMax: 22, radio: `目标 ${tgt.displayName}！集中火力，先把它打掉，别让它输出！`, okLine: '目标被打掉了，换下一个！', failLine: '目标还在开火，集中注意力！' });
        } else if (obj && pDistObj > 8 && last !== 'move') {
          push({ type: 'move', x: obj.x, z: obj.z, radius: Math.max(4.5, (stage.radius || 5) - 0.8), startDist: pDistObj, short: '随队推进', label: `队长命令：随队推进至【${stage.title ? stage.title.slice(0, 10) : '任务点'}】`, detail: `跟随任务标记推进到目标 ${Math.max(4.5, (stage.radius || 5) - 0.8).toFixed(1)} 米内`, timeMax: 28, radio: `目标在 ${Math.round(pDistObj)} 米外，随队推进！别掉队，注意两翼。`, okLine: '到位置了，散开警戒。', failLine: '推进太慢，任务窗口在关闭！' });
        } else if (tgt) {
          push({ type: 'focus', target: tgt, startHp: tgt.hp, short: `集火 ${tgt.displayName}`, label: `队长命令：集火【${tgt.displayName}】`, detail: '瞄准并射击该目标，将其打至 72% 血以下或击毙', timeMax: 22, radio: `目标 ${tgt.displayName}！集中火力，先打掉它！`, okLine: '目标被压制，继续！', failLine: '目标还在移动，别放空枪！' });
        } else {
          push({ type: 'cover', short: '靠拢队长掩护', label: '队长命令：靠拢队长，保持掩护距离', detail: '在队长 8 米内停留 4.5 秒，保持队形', timeMax: 16, holdT: 0, radio: '暂时没有接敌，靠过来保持队形，检查弹药。', okLine: '队形保持得不错。', failLine: '保持队形，别走散。' });
        }
      }
      if (!o) return null;
      o.id = ++this.orderSeq; G.squadOrder = o; this.orderStats.issued++; G.stats.ordersIssued = (G.stats.ordersIssued || 0) + 1;
      BP.toast(`队长命令：${o.short}`, 'objective', 2600);
      BP.radio(`${cmdr.roleLabel} · ${cmdr.name.split('·').pop().trim()}`, o.radio, 2600); AudioSys.uiBig();
      if (BP.SquadVoice) BP.SquadVoice.onAiOrder(cmdr, o);
      return o;
    },
    updateSquadOrder(dt) {
      if (!G.player) return;
      if (G.playerIsLeader) { if (G.squadOrder) G.squadOrder = null; return; }
      this._orderAcc = (this._orderAcc || 0) + dt;
      if (this._orderAcc < 0.2) return;
      const step = this._orderAcc; this._orderAcc = 0;
      const p = G.player; if (p.dead) return;
      const cmdr = this.getCommander(); if (!cmdr) return;
      const o = G.squadOrder;
      if (o && o.active) {
        o.timeLeft -= step; o.elapsed = (o.elapsed || 0) + step;
        let done = false, prog = o.progress || 0;
        if (o.type === 'move') {
          const d = Math.hypot(p.pos.x - o.x, p.pos.z - o.z);
          prog = clamp(1 - d / Math.max(1, o.startDist), 0, 1); o.dist = d;
          if (d <= o.radius) done = true;
        } else if (o.type === 'focus') {
          const t = o.target;
          if (!t || !t.alive) done = true;
          else { prog = clamp((o.startHp - t.hp) / Math.max(1, o.startHp * 0.28), 0, 1); if (t.hp <= o.startHp * 0.72) done = true; }
        } else if (o.type === 'suppress') {
          const t = o.target; const shots = (p.stats.shots || 0) - o.startShots;
          prog = clamp(shots / Math.max(1, o.needShots), 0, 1); o.shots = shots;
          const near = !t || !t.alive || Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) < 32;
          if (shots >= o.needShots && near) done = true;
        } else if (o.type === 'cover') {
          const d = Math.hypot(cmdr.pos.x - p.pos.x, cmdr.pos.z - p.pos.z); o.dist = d;
          if (d < 8.5) o.holdT = (o.holdT || 0) + step; else o.holdT = Math.max(0, (o.holdT || 0) - step * 0.5);
          prog = clamp((o.holdT || 0) / 4.5, 0, 1); if ((o.holdT || 0) >= 4.5) done = true;
        } else if (o.type === 'medic') {
          const t = o.target;
          if (!t || !t.downed || !t.alive) done = true;
          else {
            const d = Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z); o.dist = d;
            if (d < 3.2 && BP.Input.down('KeyF')) {
              o.reviveT = (o.reviveT || 0) + step * (p.roleId === 'medic' ? 1.3 : 0.9);
              if (o.reviveT >= 1.6) { t.revive(); done = true; BP.toast(`扶起队友：${t.name}`, 'good', 2200); }
            } else if (o.reviveT > 0) o.reviveT = Math.max(0, o.reviveT - step * 0.4);
            prog = clamp((o.reviveT || 0) / 1.6, 0, 1);
            if (d < 3.2) this.prompt = `按住 F 扶起 ${t.name} (${Math.round(prog * 100)}%)`;
          }
        } else if (o.type === 'drone') {
          prog = o.doneFlag ? 1 : 0; if (o.doneFlag) done = true;
        }
        o.progress = clamp(prog, 0, 1);
        if (done) { this.completeOrder(true); return; }
        if (o.timeLeft <= 0) { this.completeOrder(false); return; }
        return;
      }
      // idle: countdown to next order
      this.orderNextT = (this.orderNextT || 0) - step;
      if (this.orderNextT <= 0) this.issueNextOrder(cmdr);
    },
    playerDroneRecon() {
      const p = G.player; if (!p) return false;
      if (G.reconT > 2) { BP.toast('单兵侦察无人机仍在执行任务', 'info', 1500); return false; }
      G.reconT = Math.max(G.reconT || 0, 9); this.reconScanT = 0;
      this.ensureReconMesh();
      this.revealEnemies(p.pos, 32, 3, true);
      G.stats.uavSorties = (G.stats.uavSorties || 0) + 1;
      BP.toast('无人机操控手：单兵侦察机升空 · 敌情已标记 9s', 'good', 2300); BP.radio('无人机操控手 · 蜂眼', '侦察机上线，前方热迹回传中。', 2000); AudioSys.uiBig();
      if (G.squadOrder && G.squadOrder.active && G.squadOrder.type === 'drone') { G.squadOrder.doneFlag = true; this.completeOrder(true); }
      return true;
    },
    begin(missionDef, loadout, insertion, player) {
      this.reset();
      G.missionDef = missionDef; G.mission = missionDef.id;
      G.stats = G.stats || {};
      G.stats.totalKills = 0; G.stats.allyKills = 0; G.stats.allyDowns = 0; G.stats.grenadesThrown = 0; G.stats.coversDestroyed = 0; G.stats.timesHit = 0; G.stats.spotted = 0; G.stats.bossKills = 0; G.stats.bossPhase = 0; G.stats.bossShocks = 0; G.stats.stageReached = 0; G.stats.objectives = 0; G.stats.tankShots = 0; G.stats.ucavMissiles = 0; G.stats.ucavShared = 0; G.stats.enemyDroneHits = 0; G.stats.tankEngineHits = 0; G.stats.tankKills = 0; G.stats.droneKills = 0; G.stats.swarmLaunches = 0; G.stats.rocketKills = 0; G.stats.airKills = 0; G.stats.boatKills = 0; G.stats.flagshipKilled = 0; G.stats.heliMissiles = 0; G.stats.jetMissiles = 0; G.stats.boatShots = 0; G.stats.playerTankShots = 0; G.stats.playerHeliShots = 0; G.stats.playerBoatShots = 0; G.stats.vehicleBoards = 0; G.stats.vehicleKills = 0; G.stats.airKills = 0; G.stats.droneStrikes = 0; G.stats.medicHeals = 0; G.stats.atRockets = 0; G.stats.uavSorties = 0; G.stats.iedsDefused = 0; G.stats.iedsTriggered = 0; G.stats.jungleBossKills = 0; G.stats.fieldUpgrades = 0; G.stats.intelFound = 0; G.stats.mortarBarrages = 0; G.stats.mortarShells = 0; G.stats.mortarHits = 0; G.stats.jammerDestroyed = 0; G.stats.bossPhase2 = 0; G.stats.heliFlares = 0; G.stats.swarmWaves = 0; G.stats.swarmCoordinated = 0; G.stats.swarmEvasions = 0; G.stats.ordersIssued = 0; G.stats.ordersCompleted = 0; G.stats.ordersFailed = 0; G.stats.enemyFlares = 0; G.stats.captures = 0; G.stats.baseResupplies = 0; G.stats.playerJetShots = 0; G.stats.playerJetMissiles = 0; G.stats.playerJetKills = 0; G.jammerActive = false;
      G.focusTarget = null; G.boss = null; G.command = 'advance';
      G.teamOrders = {}; G.commandCd = {}; G.fortifyT = 0; G.decapT = 0; G.decapTarget = null; G.ambush = null; this.droneStrikeCd = 0;
      G.smokes = [];
      if (this.reconMesh && this.reconMesh.parent) this.reconMesh.parent.remove(this.reconMesh);
      this.reconMesh = null;
      // v8: 10-man slot identity — any slot can be the player; slot 0 is the commander, others receive orders
      const ss = (G.save && G.save.progress && BP.SQUAD_SIZES && BP.SQUAD_SIZES.includes((G.save.progress.squadSize | 0))) ? (G.save.progress.squadSize | 0) : 10;
      const slotIdx = clamp((loadout.playerSlot != null ? loadout.playerSlot | 0 : 0), 0, ss - 1);
      const slotTable = (BP.squadPositions ? BP.squadPositions(ss) : (BP.SQUAD_POSITIONS || []).slice(0, ss));
      const slotDef = slotTable[slotIdx] || slotTable[0] || { slot: 0, roleId: 'leader', label: '队长', callsign: '顾锋', name: '队长 · 顾锋', short: '队长' };
      G.playerSlot = slotIdx; G.playerIsLeader = slotIdx === 0; G.playerRoleId = slotDef.roleId; G.playerRoleLabel = slotDef.label; G.playerSquadDef = slotDef; G.aiLeader = null;
      G.squadOrder = null; G.compliance = 100; G.orderStats = this.orderStats; G.orderSeq = 0;
      // v0.12: 威信与临场决策从本场开始重置
      G.authority = 70; G.decisionLog = []; G.decisionsUsed = 0; G.dragT = 0; G.dragMate = null;
      loadout.playerSlot = slotIdx; loadout.isLeader = G.playerIsLeader; loadout.playerRoleId = slotDef.roleId; loadout.playerRoleLabel = slotDef.label;
      // Player
      if (!G.player) G.player = new BP.Player();
      G.player.spawn(loadout, insertion, loadout.operator);
      // Player support inventory from loadout
      const sup = { drone: 0, smoke: 0, ammo: 0, turret: 0 };
      for (const s of loadout.supports || []) if (sup[s] !== undefined) sup[s]++;
      G.player.supports = sup;
      // v5: spawn player-operable vehicles (tank / attack helicopter / patrol boat) after the player exists
      if (BP.VehicleSys) BP.VehicleSys.reset();
      if (BP.Bases) BP.Bases.begin(missionDef);
      if (BP.Battlefield) BP.Battlefield.begin(missionDef);
      // Allies: v0.16 可扩充编制 — 10 标准 (9 AI) / 14 加强分队 (13 AI) / 18 战斗群 (17 AI)
      // A/B/C/D 火力组按槽位分队，每组有组长；支持全队指令与班组独立指令。
      const wantN = ss - 1;
      const order = ['assault', 'recon', 'support', 'expert'].filter(id => id !== G.player.operatorId);
      const chosen = [];
      for (let i = 0; i < wantN; i++) chosen.push(i < order.length ? order[i] : 'rook');
      const BASE_OFFS = [[-2.2, 1.3], [2.2, 1.3], [-3.8, 2.2], [3.8, 2.2], [-1.2, 3.0], [1.2, 3.0], [-5.2, 3.4], [5.2, 3.4], [0, 4.6]];
      const EXTRA_OFFS = [[-3.2, 5.6], [3.2, 5.6], [-1.6, 6.4], [1.6, 6.4], [-4.8, 6.9], [4.8, 6.9], [0, 7.6], [6.4, 7.8]];
      const offs = [];
      for (let i = 0; i < wantN; i++) offs.push(i < 9 ? BASE_OFFS[i] : EXTRA_OFFS[(i - 9) % EXTRA_OFFS.length]);
      const cy = Math.cos(insertion.yaw), sy = Math.sin(insertion.yaw);
      const allySlots = slotTable.filter(sp => sp.slot !== slotIdx);
      const teamList = allySlots.map(sp => (BP.teamOfSlot ? BP.teamOfSlot(sp.slot) : (sp.team != null ? sp.team : 0)));
      const roleIds = pickRoleIds(chosen, teamList);
      for (let i = 0; i < wantN; i++) {
        const sx = insertion.x + cy * offs[i][0] + sy * offs[i][1];
        const sz = insertion.z - sy * offs[i][0] + cy * offs[i][1];
        const nf = BP.navNearestFree(sx, sz, 5);
        const useSlot = allySlots[i] || null;
        const teamOv = teamList[i] != null ? teamList[i] : (i % 2);
        const a = new Ally(chosen[i], i, { x: nf.x, z: nf.z }, insertion.yaw, teamOv, useSlot ? useSlot.roleId : roleIds[i], useSlot);
        if (useSlot) {
          // 槽位身份：固定呼号、岗位与个性；槽位 0（若非玩家）是 AI 总指挥
          a.slot = useSlot.slot; a.name = useSlot.name; a.callsign = useSlot.callsign; a.roleLabel = useSlot.label;
          a.slotId = useSlot.id; a.persona = BP.getPersona ? BP.getPersona(useSlot.id) : null;
          a.isCommander = useSlot.slot === 0;
          if (a.isCommander) { a.maxHp = Math.round(a.maxHp * 1.18); a.hp = a.maxHp; a.armor += 12; G.aiLeader = a; }
        } else {
          a.slot = Math.max(0, i);
          if (a.roleId === 'leader' && !G.aiLeader) { a.isCommander = true; G.aiLeader = a; }
        }
        G.allies.push(a);
      }
      // 扩编指挥点：14 人 +1，18 人 +2（队长享有更大指挥带宽）
      const cpBonus = ss >= 18 ? 2 : ss >= 14 ? 1 : 0;
      if (G.player && G.playerIsLeader && cpBonus) { G.player.maxCp += cpBonus; G.player.cp = Math.min(G.player.maxCp, G.player.cp + cpBonus); }
      // If the commander falls, the deputy / next leader takes over as the voice of command
      if (!G.playerIsLeader && !G.aiLeader) { const dep = G.allies.find(a => a.roleId === 'leader'); if (dep) { dep.isCommander = true; G.aiLeader = dep; } }
      G.loadout.playerSquadDef = slotDef;
      // v6: prepare jungle IEDs / hazards for this mission
      if (BP.Jungle) BP.Jungle.prepare(missionDef);
      if (BP.Warfare) BP.Warfare.prepare(missionDef);
      // stage begin
      this.beginStage(0);
    },
    hq(text, ms = 4200) {
      const c = BP.COMMANDER; const speaker = c ? `${c.callsign} · ${c.name} 上级指挥官` : '上级指挥';
      BP.radio && BP.radio(speaker, text, ms);
      if (G.commanderLog) { G.commanderLog.push({ t: Math.round(G.runTime || 0), text }); if (G.commanderLog.length > 30) G.commanderLog.shift(); }
      if (/^FRAGO/i.test(text)) G.frago = text.replace(/^FRAGO\s*[：:]?\s*/i, '');
    },
    beginStage(i) {
      const def = G.missionDef; this.stageIndex = i; this.stage = def.stages[i]; this.progress = 0; this.stageDelay = 0; this.stageActive = true; this.defendElapsed = 0; this.wavesDone = [];
      const st = this.stage; this.prompt = ''; this.detail = ''; this.airTargets = [];
      if (st.point && !(def && def.openWorld)) G.objectivePos = new THREE.Vector3(st.point[0], BP.spawnFloorAt ? BP.spawnFloorAt(st.point[0], st.point[1]) : BP.floorAt(st.point[0], st.point[1], 0.3), st.point[1]); else G.objectivePos = null;
      // spawn group
      const preIdx = G.enemies.length;
      this.spawnWave(st.spawn || [], st.alerted);
      if (st.type === 'airclear') {
        // v6/v8: friendly heli waits on the stage pad (jungle pad by default, harbor SE pad for OP-05)
        this.airTargets = G.enemies.slice(preIdx).filter(e => e.alive && (e.isHeli || e.isJet));
        const pad = st.pad || (st.point && st.point[0] > 64 ? [128, 76] : [40, 34]);
        if (st.fighter) {
          // v0.9 finale: the J-20 sits hot on AEGIS airbase pad; do not add a helicopter.
          const hasJet = (G.vehicles || []).some(v => v.alive && v.type === 'jet');
          if (!hasJet && BP.VehicleSys) BP.VehicleSys.addVehicle('jet', { x: pad[0], y: 0, z: pad[1], yaw: st.padYaw != null ? st.padYaw : 0.65, name: st.heliName || '歼-20「威龙」隐身战斗机' });
        } else if (BP.VehicleSys) {
          BP.VehicleSys.addVehicle('heli', { x: pad[0], y: 0.12, z: pad[1], yaw: pad[0] > 64 ? Math.PI * 0.5 : -Math.PI * 0.5, name: st.heliName || (pad[0] > 64 ? '直-9「雨林」武装直升机' : '直-9「风暴」武装直升机') });
        }
        G.allies.forEach((a, k) => {
          if (!a.alive || a.downed) return;
          const ang = k * 0.72 + 0.4, rr = 8.0;
          const nf = BP.navNearestFree(pad[0] + Math.cos(ang) * rr, pad[1] + Math.sin(ang) * rr, 5);
          a.pos.set(nf.x, (BP.spawnFloorAt ? BP.spawnFloorAt(nf.x, nf.z) : BP.floorAt(nf.x, nf.z, 0.3)) + 0.02, nf.z); a.anchor.copy(a.pos); a.holdPos.copy(a.pos);
          a.path = []; a.pathIdx = 0; a.pathTimer = 0; a.coverTimer = 0; a.releaseCover(); a.excludeCover.clear();
        });
      }
      // Defend stage: the squad takes a ring of positions around the uplink (the leader may just have arrived).
      if (st.type === 'defend' && st.point && G.allies.length) {
        const cx = st.point[0], cz = st.point[1], n = G.allies.length;
        G.allies.forEach((a, k) => {
          if (!a.alive || a.downed) return;
          const ang = (k / n) * Math.PI * 2 + 0.55, rr = 2.5 + (k % 2) * 0.65;
          const nf = BP.navNearestFree(cx + Math.cos(ang) * rr, cz + Math.sin(ang) * rr, 3);
          a.pos.set(nf.x, (BP.spawnFloorAt ? BP.spawnFloorAt(nf.x, nf.z) : BP.floorAt(nf.x, nf.z, 0.3)) + 0.02, nf.z); a.holdPos.copy(a.pos); a.anchor.copy(a.pos);
          a.path = []; a.pathIdx = 0; a.pathTimer = 0; a.coverTimer = 0; a.releaseCover(); a.excludeCover.clear();
        });
      }
      G.stats.stageReached = Math.max(G.stats.stageReached || 0, i + 1);
      this.stageFlash = 1;
      const openLine = def.opening ? (def.opening + ' ' + (st.radio || st.title)) : (st.radio || st.title);
      this.hq(i === 0 ? openLine : ('FRAGO：' + (st.radio || st.title)), i === 0 ? 6200 : 4600);
      BP.toast && BP.toast(`目标更新：${st.title}`, 'objective', 2600);
      AudioSys.objective();
      this.assignHqDirective(i);
    },
    spawnWave(list, allAlerted = false) {
      const extra = Math.min(3, Math.max(0, Math.round((G.threat || 0) * 0.55)));
      const spawned = [];
      const th = G.missionDef ? G.missionDef.threatBase || 0 : 0;
      list.forEach((sp, idx) => {
        if (sp.type === 'swarm') {
          // v8: real swarm tactics — 1 lead (paint) + 1 decoy (feint) + staggered strike / two-flank elements
          const n = Math.max(3, Math.min(10, sp.count || 5));
          const rolePlan = n === 3 ? ['lead', 'strike', 'flankL']
            : n === 4 ? ['lead', 'decoy', 'strike', 'flankR']
            : n === 5 ? ['lead', 'decoy', 'strike', 'strike', 'flankL']
            : n === 6 ? ['lead', 'decoy', 'strike', 'strike', 'flankL', 'flankR']
            : n === 7 ? ['lead', 'decoy', 'strike', 'strike', 'strike', 'flankL', 'flankR']
            : n === 8 ? ['lead', 'decoy', 'strike', 'strike', 'strike', 'strike', 'flankL', 'flankR']
            : n === 9 ? ['lead', 'decoy', 'strike', 'strike', 'strike', 'strike', 'strike', 'flankL', 'flankR']
            : ['lead', 'decoy', 'strike', 'strike', 'strike', 'strike', 'strike', 'strike', 'flankL', 'flankR'];
          const c0 = BP.clampLand ? BP.clampLand(sp.x, sp.z, G.player.pos.x, G.player.pos.z) : { x: clamp(sp.x, -44, 44), z: clamp(sp.z, -37, 37) };
          const cx = c0.x, cz = c0.z;
          const toP = Math.atan2(G.player.pos.x - cx, G.player.pos.z - cz);
          const grp = { id: 'sw' + (++this.swarmSeq || (this.swarmSeq = 1)), x: cx, z: cz, count: n, members: [], paintedT: 0, axis: toP };
          if (!G.swarmGroups) G.swarmGroups = [];
          G.swarmGroups.push(grp);
          for (let k = 0; k < n; k++) {
            const role = rolePlan[k];
            const lat = (k - (n - 1) / 2) * 2.5; // line-abreast launch, then roles split
            const sx = cx + Math.cos(toP) * lat + Math.sin(toP) * ((k % 2) * 1.6), sz = cz - Math.sin(toP) * lat + Math.cos(toP) * ((k % 2) * 1.6);
            const cl = BP.clampLand ? BP.clampLand(sx, sz, G.player.pos.x, G.player.pos.z) : { x: sx, z: sz };
            const nf = BP.navNearestFree(cl.x, cl.z, 8);
            const delay = role === 'lead' ? 0 : role === 'decoy' ? 0.25 : 0.5 + (k - (rolePlan.indexOf('strike') >= 0 ? 2 : 1)) * 0.85 + rand(0, 0.45);
            const e = this.spawnEnemy('loiter', nf.x, nf.z, { alerted: true, yaw: toP, swarmGroup: grp, swarmRole: role, swarmSlot: k, swarmAxis: k % 2 === 0 ? 1 : -1, swarmDelay: Math.max(0, delay) });
            if (e) {
              e.pos.y = role === 'lead' ? 7.4 : role === 'decoy' ? 4.6 : 4.0;
              grp.members.push(e); spawned.push(e);
            }
          }
          if (G.stats) { G.stats.swarmWaves = (G.stats.swarmWaves || 0) + 1; G.stats.swarmCoordinated = (G.stats.swarmCoordinated || 0) + 1; }
          return;
        }
        const e = this.spawnEnemy(sp.type, sp.x, sp.z, { alerted: sp.alerted !== undefined ? sp.alerted : allAlerted, tag: sp.tag, name: sp.name, hpMul: sp.hpMul || 1, yaw: sp.yaw });
        if (e) spawned.push(e);
      });
      // Threat pressure: extra attackers arrive with the largest spawn group, placed near existing spawn positions
      const airOnly = list.length > 0 && list.every(s => s.type === 'heli' || s.type === 'jet' || s.type === 'boat');
      const irregular = list.some(s => s.type === 'insurgent' || s.type === 'warlord');
      if (extra > 0 && list.length && !airOnly && !irregular) {
        const base = list.find(s => s.type !== 'boss' && s.type !== 'swarm') || list[0];
        for (let k = 0; k < extra; k++) {
          const ang = rand(0, 6.28), rr = rand(2.6, 5.2);
          const tx = base.x + Math.cos(ang) * rr, tz = base.z + Math.sin(ang) * rr; const nf = BP.navNearestFree(tx, tz, 4);
          const t = k % 2 === 0 ? 'assault' : 'rifleman';
          const e = this.spawnEnemy(t, nf.x, nf.z, { alerted: allAlerted || !!base.alerted });
          if (e) spawned.push(e);
        }
      }
      return spawned;
    },
    spawnEnemy(type, x, z, opts = {}) {
      const e = new Enemy(type, x, z, opts);
      if (opts.yaw !== undefined) { e.yaw = opts.yaw; e.turretYaw = opts.yaw; }
      if (type === 'tank' && G.stats) G.stats.tanksSpawned = (G.stats.tanksSpawned || 0) + 1;
      if (type === 'ucav' && G.stats) G.stats.ucavsSpawned = (G.stats.ucavsSpawned || 0) + 1;
      if (type === 'loiter' && G.stats) G.stats.loitersSpawned = (G.stats.loitersSpawned || 0) + 1;
      G.enemies.push(e);
      // register cover candidate not needed
      return e;
    },
    update(dt) {
      const p = G.player; if (!p) return;
      if (this.droneStrikeCd > 0) this.droneStrikeCd = Math.max(0, this.droneStrikeCd - dt);
      if (G.planCd > 0) G.planCd = Math.max(0, G.planCd - dt);
      if (G.fortifyT > 0) G.fortifyT = Math.max(0, G.fortifyT - dt);
      if (G.decapT > 0) { G.decapT = Math.max(0, G.decapT - dt); if (G.decapT <= 0) G.decapTarget = null; }
      if (G.commandCd) for (const k in G.commandCd) { if (G.commandCd[k] > 0) G.commandCd[k] = Math.max(0, G.commandCd[k] - dt); }
      this.updateAmbush(dt);
      this.updateProjectiles(dt); this.updatePickups(dt); this.updateSmokes(dt); this.updateRecon(dt); this.updateTurrets(dt);
      this.updateRockets(dt); this.updateFriendlyDrones(dt);
      if (BP.VehicleSys) BP.VehicleSys.update(dt);
      SquadTactics.update(dt);
      this.updateSquadOrder(dt);
      if (BP.SquadVoice) BP.SquadVoice.update(dt);
      this.updateHqDirective(dt);
      if (BP.Decisions) BP.Decisions.update(dt);
      if (G.world && G.world.updateEnvironment) G.world.updateEnvironment(dt);
      if (BP.Jungle) BP.Jungle.update(dt);
      if (BP.Warfare) BP.Warfare.update(dt);
      if (BP.Bases) BP.Bases.update(dt);
      if (BP.Battlefield) BP.Battlefield.update(dt);
      // update enemies & keep per-frame movement for animation
      for (const e of G.enemies) {
        if (e.alive) { const before = e.lastPos; const bx = e.pos.x, bz = e.pos.z; before.copy(e.pos); e.update(dt); e._vx = e.moving ? Math.sin(e.yaw) * e.def.speed : 0; e._vz = e.moving ? Math.cos(e.yaw) * e.def.speed : 0; updateEnemyMovementVisuals(e, dt); e.lastPos.set(bx, e.pos.y, bz); }
        else e.update(dt);
      }
      for (const a of G.allies) a.update(dt);
      // spotted stats / alarm hint
      let anyCombat = false;
      for (const e of G.enemies) if (e.alive && e.state === 'combat') { e.markSpotted(); anyCombat = true; }
      if (anyCombat && !this.combatAnnounced) { this.combatAnnounced = true; BP.toast('交火开始 · 敌方小队正在协同（火力组 + 机动组）', 'warn', 2000); }
      this.updateComms(dt, anyCombat);
      // cull old dead far entities after 9s to limit draw calls
      if (!this.cullT || G.runTime - this.cullT > 3) {
        this.cullT = G.runTime;
        for (let i = G.enemies.length - 1; i >= 0; i--) { const e = G.enemies[i]; if (!e.alive && e.deathT > 8) { e.dispose(); G.enemies.splice(i, 1); } }
      }
      if (p.dead) { this.deadT += dt; if (this.deadT > 1.25 && !this.endHandled) { this.endHandled = true; BP.finishMission && BP.finishMission(false); } return; }
      if (this.stageDelay > 0) { this.stageDelay -= dt; if (this.stageDelay <= 0) this.advanceStage(); return; }
      if (!this.stageActive || !this.stage) return;
      this.updateStage(dt);
      if (BP.Jungle && BP.Jungle.prompt) { this.prompt = this.prompt ? (BP.Jungle.prompt + ' · ' + this.prompt) : BP.Jungle.prompt; }
      if (BP.Warfare && BP.Warfare.prompt) { this.prompt = this.prompt ? (BP.Warfare.prompt + ' · ' + this.prompt) : BP.Warfare.prompt; }
      if (this.stageFlash > 0) this.stageFlash = Math.max(0, this.stageFlash - dt * 1.2);
    },
    updateStage(dt) {
      const st = this.stage, p = G.player; this.prompt = ''; this.detail = '';
      let complete = false;
      if (st.type === 'hack') {
        const pt = st.point, r = st.radius || 3.2, d = Math.hypot(p.pos.x - pt[0], p.pos.z - pt[1]);
        if (d <= r) {
          this.prompt = '按住 F 接入情报终端'; this.detail = `终端接入 ${Math.round(this.progress * 100)}%`;
          if (BP.Input.down('KeyF') && !(BP.Jungle && BP.Jungle.defusing)) { this.progress = clamp(this.progress + dt / (st.hold || 3), 0, 1); if (Math.random() < dt * 7) FX.sparkBurst({ x: pt[0], y: 1.55, z: pt[1] - 0.45 }, { x: 0, y: 1, z: 1 }, 1, 0x63e5ea, 1.8, 0.03, 2, 0.25); }
          if (this.progress >= 1) complete = true;
        } else {
          this.detail = st.approach || '前往西侧仓库的终端';
          if (this.progress > 0 && this.progress < 1) this.progress = Math.max(0, this.progress - dt * 0.08);
        }
      } else if (st.type === 'airclear') {
        const total = Math.max(1, this.airTargets ? this.airTargets.length : 4);
        let alive = 0; if (this.airTargets) for (const e of this.airTargets) if (e.alive) alive++;
        this.progress = 1 - alive / total;
        if (alive <= 0) { complete = true; }
        else {
          const fighter = !!st.fighter;
          const inAir = p.vehicleRef && (p.vehicleRef.type === 'heli' || p.vehicleRef.type === 'jet');
          this.detail = fighter ? `空域：剩余隐身敌机 ${alive} / ${total} · 登乘歼-20升空迎战（右键 PL-15 · Q PL-10 · 左键机炮 · C 干扰弹）`
            : `${this.missionDef && this.missionDef.id === 'tempest' ? '港区上空' : '雨林上空'}：剩余敌机 ${alive} / ${total} · 登乘停机坪直-9迎战`;
          this.prompt = inAir ? (fighter ? '空战进行中 · 锁定敌机发射 PL-15 / PL-10' : '空战进行中 · 击落全部来袭敌机')
            : (fighter ? '前往 AEGIS 空军基地 · 靠近歼-20 按 F 登机升空' : '');
        }
      } else if (st.type === 'capture') {
        const pt = st.point, r = st.radius || 5; const d = Math.hypot(p.pos.x - pt[0], p.pos.z - pt[1]);
        let insideEnemies = 0; for (const e of G.enemies) if (e.alive && Math.hypot(e.pos.x - pt[0], e.pos.z - pt[1]) < r + 1.2) insideEnemies++;
        this.contested = insideEnemies;
        if (d <= r) {
          if (insideEnemies === 0) { this.progress = clamp(this.progress + dt / (st.hold || 6), 0, 1); this.prompt = '区域控制中 · 保持站位'; }
          else { this.progress = Math.max(0, this.progress - dt * 0.035); this.prompt = `区域内有 ${insideEnemies} 名敌军 · 先清除`; }
          if (this.progress >= 1) complete = true;
        } else { this.progress = Math.max(0, this.progress - dt * 0.025); this.detail = `进入 ${st.zone || '目标区域'} 并肃清敌军`; }
        if (!this.detail) this.detail = insideEnemies === 0 ? `区域控制 ${Math.round(this.progress * 100)}%` : `残余敌军 ${insideEnemies}`;
      } else if (st.type === 'defend') {
        const pt = st.point, r = st.radius || 5; const d = Math.hypot(p.pos.x - pt[0], p.pos.z - pt[1]);
        const dur = st.duration || 45; const holdName = st.holdText || '上行链路';
        if (d <= r) { this.progress = clamp(this.progress + dt / dur, 0, 1); this.prompt = ''; }
        else { this.prompt = `返回${holdName}防御圈内（${Math.round(r)} 米）`; }
        this.defendElapsed = this.progress * dur;
        // spawn scheduled waves
        (st.waves || []).forEach((w, wi) => {
          if (!this.wavesDone[wi] && this.defendElapsed >= w.at) { this.wavesDone[wi] = true; this.spawnWave(w.spawn || [], true); this.hq('FRAGO：' + (w.radio || `敌方增援接近，守住${holdName}！`), 3400); }
        });
        const remain = Math.max(0, dur - this.defendElapsed);
        this.detail = `${holdName}保持 ${Math.round(this.progress * 100)}% · 剩余 ${Math.ceil(remain)}s`;
        if (this.progress >= 1) complete = true;
      } else if (st.type === 'kill' || st.type === 'boss') {
        const target = G.enemies.find(e => e.alive && (e.tag === st.targetId || (st.type === 'boss' && e.isBoss)));
        if (target) {
          this.progress = 1 - target.hp / target.maxHp; this.detail = `${target.displayName} · ${Math.ceil(target.hp)} / ${target.maxHp}`; this.prompt = st.type === 'boss' ? `击败 ${target.displayName}` : `清除目标：${target.displayName}`;
          // remaining enemy count hint
          let rem = 0; for (const e of G.enemies) if (e.alive && !e.isBoss) rem++;
          if (rem > 0) this.prompt += `（场上另有 ${rem} 名敌军）`;
        } else { this.progress = 1; complete = true; }
      } else if (st.type === 'reach') {
        const pt = st.point, r = st.radius || 4; const d = Math.hypot(p.pos.x - pt[0], p.pos.z - pt[1]);
        if (d <= r) {
          if (st.requireFoot && p.vehicleRef) { this.detail = '必须在 LZ 下机（降低高度后按 F 离开直升机）再步行进入丛林'; }
          else complete = true;
        } else this.detail = st.detail || '前往标记点';
      } else if (st.type === 'extract' || st.type === 'extract_hold') {
        const pt = st.point, r = st.radius || 4.4; const d = Math.hypot(p.pos.x - pt[0], p.pos.z - pt[1]);
        if (d <= r) {
          this.progress = clamp(this.progress + dt / (st.hold || 1.3), 0, 1); this.prompt = st.title && st.title.indexOf('LZ') >= 0 ? '撤离区已锁定 · 保持在 LZ 撤离圈内' : '撤离区已锁定 · 保持在停机坪内';
          if (this.progress >= 0.35 && !this._extractWarned) { this._extractWarned = true; BP.radio && BP.radio('指挥中心', '撤离通道开放，保持站位，不要停下。', 2600); }
          if (this.progress >= 1) complete = true;
        } else { this.progress = Math.max(0, this.progress - dt * 0.3); this._extractWarned = false; this.detail = st.detail || '前往撤离点'; }
        if (!this.detail) this.detail = `撤离准备 ${Math.round(this.progress * 100)}%`;
      } else if (st.type === 'stay') {
        const ow = !!(this.missionDef && this.missionDef.openWorld);
        if (ow) {
          this.progress = 0; this.detail = '开放战区 · 自由巡逻 · 进入我方基地补给修复 · 清空敌据点圈内敌军并驻守 4 秒占领';
          const cp = (G.save && G.save.progress && G.save.progress.capturedBases) || {};
          const captured = Object.keys(cp).filter(k => cp[k]).length;
          this.prompt = `开放世界 · 已占领敌据点 ${captured}/3 · 当前难度阶级 ${(G.threat || 2) + 1}/5 · Esc 暂停可返回行动中心`;
        } else {
          this.progress = clamp(this.progress + dt / (st.duration || 3), 0, 1); this.detail = '等待信道确认…'; if (this.progress >= 1) complete = true;
        }
      }
      // Mid-stage FRAGO from the commander once progress crosses 50%.
      if (st.fragoMid && !this.fragoFlags.has(this.stageIndex) && this.progress >= 0.5) { this.fragoFlags.add(this.stageIndex); this.hq(st.fragoMid, 4400); AudioSys.radio(); }
      if (complete) {
        this.stageActive = false; this.stageDelay = 1.25; this.progress = 1; G.stats.objectives = (G.stats.objectives || 0) + 1;
        BP.toast && BP.toast(`目标完成：${st.title}`, 'good', 2200); AudioSys.objective();
      }
    },
    updateComms(dt, anyCombat) {
      const p = G.player; if (!p) return;
      const COMMS = BP.COMMS || {};
      // 1) Dynamic commander lines on first / subsequent contacts
      let living = 0; for (const e of G.enemies) if (e.alive) living++;
      if (anyCombat && G.runTime - this._contactLineT > 38 && this._contactCount < 4) {
        this._contactLineT = G.runTime; this._contactCount++;
        const lines = COMMS.contact || [];
        if (lines.length) this.hq(lines[(this._contactCount - 1) % lines.length], 3600);
      }
      // 2) Ally casualties
      const down = (G.stats && G.stats.allyDowns) || 0;
      if (down > this._downSeen) {
        this._downSeen = down;
        const lines = COMMS.allyDown || [];
        if (lines.length && (this._downLineT === undefined || G.runTime - this._downLineT > 9)) { this._downLineT = G.runTime; this.hq(lines[down % lines.length], 3400); }
      }
      // 3) Low health warning (max twice, 40s apart)
      if (p.hp < 34 && !p.dead && G.runTime - this.lowHpT > 40 && this.lowHpLines < 2) {
        this.lowHpT = G.runTime; this.lowHpLines++;
        const lines = COMMS.lowHp || [];
        if (lines.length) this.hq(lines[(this.lowHpLines - 1) % lines.length], 3400);
      }
      // 4) Boss phase 2 FRAGO
      if (G.boss && G.boss.alive && G.boss.phase === 2 && !this._bossP2) {
        this._bossP2 = true;
        const lines = COMMS.bossPhase2 || [];
        if (lines.length) this.hq(lines[0], 4800);
      }
      // 4b) v4 combined-arms callouts: armour, UCAV, loitering-munition swarm
      const tankA = G.enemies.find(e => e.alive && e.isVehicle);
      if (tankA && !this._tankLine && (tankA.state === 'combat' || Math.hypot(tankA.pos.x - p.pos.x, tankA.pos.z - p.pos.z) < 40)) {
        this._tankLine = true; const lines = COMMS.tank || [];
        if (lines.length) this.hq(lines[0], 5000); BP.toast && BP.toast('装甲威胁：「铁砧」主战坦克 · 轻武器无效，用 AT-9 或绕后攻击', 'danger', 3000); AudioSys.radio();
      }
      const ucavA = G.enemies.find(e => e.alive && e.isUCAV);
      if (ucavA && !this._ucavLine && (ucavA.state === 'combat' || Math.hypot(ucavA.pos.x - p.pos.x, ucavA.pos.z - p.pos.z) < 46)) {
        this._ucavLine = true; const lines = COMMS.ucav || [];
        if (lines.length) this.hq(lines[0], 5000); BP.toast && BP.toast('空情威胁：「鹞鹰」察打无人机盘旋 · 烟幕可切断导弹锁定', 'danger', 3000); AudioSys.radio();
      }
      const loiters = G.enemies.filter(e => e.alive && e.isKamikaze);
      if (loiters.length >= 2 && !this._swarmLine) {
        this._swarmLine = true; const lines = COMMS.swarm || [];
        if (lines.length) this.hq(lines[0], 4800); BP.toast && BP.toast('巡飞弹蜂群接近 · 分散射击 / 用掩体与烟幕干扰', 'danger', 2800); AudioSys.radio();
      }
      // 4c) v5 air / naval calls
      const heliA = G.enemies.find(e => e.alive && e.isHeli);
      if (heliA && !this._heliLine) {
        this._heliLine = true; const lines = COMMS.heli || [];
        if (lines.length) this.hq(lines[0], 5000); BP.toast && BP.toast('空情威胁：「秃鹫」武装直升机！可用直升机机炮/火箭或坦克主炮反击', 'danger', 3000); AudioSys.radio();
      }
      const jetA = G.enemies.find(e => e.alive && e.isJet);
      if (jetA && !this._jetLine) {
        this._jetLine = true; const lines = COMMS.jet || [];
        if (lines.length) this.hq(lines[0], 4800); BP.toast && BP.toast('高速空情：「海东青」攻击机进入！烟幕可切断导弹锁定', 'danger', 3000); AudioSys.radio();
      }
      const boatA = G.enemies.find(e => e.alive && e.isBoat);
      if (boatA && !this._boatLine) {
        this._boatLine = true; const lines = COMMS.boat || [];
        if (lines.length) this.hq(lines[0], 4600); BP.toast && BP.toast('海情威胁：敌突击快艇编队！东栈桥泊位可登乘巡逻艇迎击', 'danger', 2800); AudioSys.radio();
      }
      // 5) Enemy local reserve: once or twice per mission when a stage stalls with <=1 hostile
      this.reinforceT = (this.reinforceT === undefined ? 0 : this.reinforceT);
      if (this.stageActive && this.stage && !this.reinforcePending && this.reinforceCount < 2 && this.stage.type !== 'boss' && this.stage.type !== 'reach' && this.stage.type !== 'stay'
        && G.runTime > 14 && G.runTime - this.lastReinforceT > 26 && living <= 1 && (this.progress > 0.1 || this.stage.type === 'extract' || this.stage.type === 'kill')) {
        // Don't reinforce a completely empty objective stage before the player arrives.
        const far = [[-41, -32], [41, -33], [-41, 33], [41, 35]].sort((a, b) => Math.hypot(b[0] - p.pos.x, b[1] - p.pos.z) - Math.hypot(a[0] - p.pos.x, a[1] - p.pos.z));
        const base = far[0];
        this.reinforceCount++; this.lastReinforceT = G.runTime;
        for (let k = 0; k < 2; k++) {
          const nf = BP.navNearestFree(base[0] + rand(-2.5, 2.5), base[1] + rand(-2.5, 2.5), 5);
          const e = this.spawnEnemy(k === 0 ? 'assault' : 'rifleman', nf.x, nf.z, { alerted: true });
          if (e) { e.revealT = G.runTime + 12; }
        }
        const lines = COMMS.wave || [];
        if (lines.length) this.hq(lines[(this.reinforceCount - 1) % lines.length], 3600);
        AudioSys.radio();
      }
    },
    landOnBeach() {
      const p = G.player, IS = BP.ISLAND; if (!p || !IS) return;
      // auto disembark: boats/helis are left on the beach; player and squad land on foot
      if (p.vehicleRef && BP.VehicleSys) BP.VehicleSys.forceExit(p, true);
      const nf = BP.navNearestFree(IS.landing.x, IS.landing.z, 6);
      p.pos.set(nf.x, (BP.spawnFloorAt ? BP.spawnFloorAt(nf.x, nf.z) : BP.floorAt(nf.x, nf.z, 0.3)) + 0.02, nf.z); p.vel.set(0, 0, 0); p.onGround = true; p.pitch = 0; p.shake = Math.min(1, (p.shake || 0) + 0.3);
      // drop leftover harbor infantry to protect the frame budget; island forces remain
      for (let i = G.enemies.length - 1; i >= 0; i--) {
        const e = G.enemies[i];
        if (!e.alive) continue;
        if (e.def.fly || e.isBoat || e.isVehicle || e.isUCAV) continue;
        if (e.pos.x < 80) { e.alive = false; if (e.dispose) e.dispose(); G.enemies.splice(i, 1); }
      }
      // land squad in a wedge around the beach
      const offs = [[-3.2, 2.6], [3.2, 2.6], [-5.6, 4.8], [5.6, 4.8], [-1.6, 5.6], [1.6, 5.6], [-7.8, 7.2], [7.8, 7.2], [0, 8.6]];
      G.allies.forEach((a, k) => {
        if (!a.alive) return;
        const o = offs[k % offs.length];
        const tf = BP.navNearestFree(nf.x + o[0], nf.z + o[1], 5);
        a.pos.set(tf.x, (BP.spawnFloorAt ? BP.spawnFloorAt(tf.x, tf.z) : BP.floorAt(tf.x, tf.z, 0.3)) + 0.02, tf.z);
        if (a.downed) { a.downed = false; a.downT = 0; }
        a.hp = Math.max(a.hp, a.maxHp * 0.6);
        a.anchor.copy(a.pos); a.holdPos.copy(a.pos); a.path = []; a.pathIdx = 0; a.pathTimer = 0; a.coverTimer = 0; a.releaseCover(); a.excludeCover.clear();
        if (a.group) a.group.position.copy(a.pos);
      });
      G.command = 'advance'; G.formation = 'wedge';
      BP.toast && BP.toast('抢滩成功 · 十人小队已全部登陆东岸滩头', 'good', 2800);
      this.hq('FRAGO：全队已踏上东岸滩头！沿着泥泞小径向东北渗透，前哨终端就在前方——注意小径诡雷。', 4600);
    },
    advanceStage() {
      const def = G.missionDef; const next = this.stageIndex + 1; const prev = this.stage;
      if (next >= def.stages.length) {
        if (prev && prev.autoBeach && G.player && G.player.vehicleRef && BP.VehicleSys) BP.VehicleSys.forceExit(G.player, true);
        BP.finishMission && BP.finishMission(true); return;
      }
      if (prev && prev.autoBeach) this.landOnBeach();
      // v0.11.1 平衡：防守/BOSS 阶段结束后，残敌脱离接触后撤，避免残血坦克+护卫无人机叠进下一阶段造成不可控堆叠。
      if (prev && (prev.type === 'defend' || prev.type === 'boss') && G.enemies) {
        let withdrawn = 0;
        for (let i = G.enemies.length - 1; i >= 0; i--) {
          const e = G.enemies[i];
          if (e.alive) { e.alive = false; if (e.releaseCover) e.releaseCover(); if (e.dispose) e.dispose(); G.enemies.splice(i, 1); withdrawn++; }
        }
        G.focusTarget = null; this.contested = 0;
        if (withdrawn > 0) {
          const _isBossEnd = prev.type === 'boss';
          BP.radio && BP.radio('指挥中心', _isBossEnd ? '典狱长链路中断，护卫无人机失控撤离——立即前往撤离点！' : '守线时间到，残敌脱离接触后撤——抓紧时间检查弹药、重整队形。', 2800);
          if (BP.SquadVoice) BP.SquadVoice.feed('OVERSEER', _isBossEnd ? '首领信号消失，残敌脱离；别停，撤离线已标定。' : '守线结束，残敌正在后撤；下一波马上到。');
          if (BP.toast) BP.toast(_isBossEnd ? '护卫单位脱离 · 前往撤离' : '残敌后撤 · 防守完成', 'good', 2000);
        }
      }
      this.beginStage(next);
    },
    noise(pos, radius) {
      if (!G.enemies) return;
      for (const e of G.enemies) { if (e.alive && !e.isBoss) e.hear(pos, radius); else if (e.alive && e.isBoss && e.state === 'idle' && Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z) < radius) e.enterCombat(pos, 0.3, true); }
    },
    onEnemyKilled(enemy, info) {
      info = info || {};
      G.stats.totalKills = (G.stats.totalKills || 0) + 1;
      if (!enemy.def.fly && !enemy.isVehicle) { this.recentDeaths = this.recentDeaths || []; this.recentDeaths.push(G.runTime); this.recentDeaths = this.recentDeaths.filter(t => G.runTime - t < 5.5); }
      if (info.source === 'ally') G.stats.allyKills = (G.stats.allyKills || 0) + 1;
      const kfSource = info.source === 'ally' ? 'ally' : (info.source === 'grenade' || info.sourceType === 'grenade') ? 'grenade' : (info.source === 'melee' || info.melee) ? 'melee' : 'weapon';
      const kfWeapon = info.weaponName || (info.weapon && info.weapon.name) || '';
      if (BP.uiKillFeed) BP.uiKillFeed(enemy.displayName, kfWeapon, !!info.head, kfSource);
      // drops
      if (enemy.isVehicle) {
        // MBT brew-up: secondary detonations, large ammo drop, commander confirmation
        FX.explosion({ x: enemy.pos.x, y: enemy.pos.y + 1.4, z: enemy.pos.z }, 9.5); FX.explosion({ x: enemy.pos.x + rand(-1.2, 1.2), y: enemy.pos.y + 1.8, z: enemy.pos.z + rand(-1.2, 1.2) }, 6.0);
        FX.flash({ x: enemy.pos.x, y: enemy.pos.y + 1.8, z: enemy.pos.z }, 220, 0.5, 0xff8a3c);
        AudioSys.explosion(0, 0.2); if (G.player) G.player.shake = Math.min(1, G.player.shake + 0.6 * ((G.settings && G.settings.screenShake) ?? 1));
        this.spawnPickup(enemy.pos, 'ammo_big'); this.spawnPickup({ x: enemy.pos.x + 1.4, z: enemy.pos.z + 0.6 }, 'armor');
        G.stats.tankKills = (G.stats.tankKills || 0) + 1; if (G.squadStats) G.squadStats.tankKills = (G.squadStats.tankKills || 0) + 1;
        this.hq('FRAGO：敌方主战坦克已被摧毁！装甲威胁解除，继续任务。', 4200); BP.toast && BP.toast('主战坦克击毁 · 装甲威胁解除', 'good', 2800); AudioSys.victory();
        return;
      }
      if (enemy.isHeli || enemy.isJet) {
        FX.explosion({ x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z }, enemy.def.stealth ? 8.2 : 6.8); FX.sparkBurst({ x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z }, { x: 0, y: 0.6, z: 0 }, 26, 0xffa25c, 10, 0.08, 5, 0.7);
        const sndAir = AudioSys.spatial(enemy.pos); AudioSys.explosion(sndAir.pan, sndAir.dist);
        if (G.player) { const dd = Math.hypot(G.player.pos.x - enemy.pos.x, G.player.pos.z - enemy.pos.z); if (dd < 30) G.player.shake = Math.min(1, G.player.shake + 0.35 * ((G.settings && G.settings.screenShake) ?? 1)); }
        G.stats.airKills = (G.stats.airKills || 0) + 1; if (G.squadStats) G.squadStats.airKills = (G.squadStats.airKills || 0) + 1;
        if (enemy.isJet && G.player && G.player.vehicleRef && G.player.vehicleRef.type === 'jet') G.stats.playerJetKills = (G.stats.playerJetKills || 0) + 1;
        if (enemy.def.stealth) {
          this.hq(`FRAGO：${enemy.displayName}被击落！隐身空情正在瓦解，继续锁定剩余敌机。`, 3600);
          BP.toast && BP.toast(`${enemy.displayName} 击落 · 隐身编队减员`, 'good', 2600);
        } else {
          this.hq(enemy.isJet ? `FRAGO：${enemy.displayName}被击落！空域威胁下降，保持警戒。` : `FRAGO：${enemy.displayName}被击落！干得漂亮，继续推进。`, 3600);
          BP.toast && BP.toast(`${enemy.displayName} 击落`, 'good', 2400);
        }
        return;
      }
      if (enemy.isBoat) {
        FX.explosion({ x: enemy.pos.x, y: enemy.pos.y + 1.2, z: enemy.pos.z }, 7.4); FX.explosion({ x: enemy.pos.x + rand(-1, 1), y: enemy.pos.y + 1.5, z: enemy.pos.z + rand(-1, 1) }, 4.6);
        FX.sparkBurst({ x: enemy.pos.x, y: enemy.pos.y + 2, z: enemy.pos.z }, { x: 0, y: 1, z: 0 }, 24, 0xffb05a, 9, 0.07, 6, 0.6);
        const sndB = AudioSys.spatial(enemy.pos); AudioSys.explosion(sndB.pan, sndB.dist);
        G.stats.boatKills = (G.stats.boatKills || 0) + 1; if (G.squadStats) G.squadStats.boatKills = (G.squadStats.boatKills || 0) + 1;
        if (enemy.tag === 'flagship') {
          G.stats.flagshipKilled = 1; AudioSys.victory();
          this.hq('FRAGO：敌指挥快艇「黑鲨」已击沉！敌方海上指挥链瘫痪，海上编队正在溃散。立刻转向东北，驶向东岸丛林岛滩头抢滩！', 5200);
          BP.toast && BP.toast('「黑鲨」指挥快艇已击沉', 'good', 3200);
        } else {
          this.hq('FRAGO：敌方突击快艇被击沉！保持海上机动，注意其余快艇与空中威胁。', 3200);
          BP.toast && BP.toast('「水蛭」突击快艇击沉', 'good', 2200);
        }
        return;
      }
      if (enemy.isUCAV) {
        FX.explosion({ x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z }, 7.5); AudioSys.explosion(0, 0.3);
        this.spawnPickup(enemy.pos, 'ammo_big'); G.stats.droneKills = (G.stats.droneKills || 0) + 1; if (G.squadStats) G.squadStats.droneKills = (G.squadStats.droneKills || 0) + 1;
        this.hq('FRAGO：敌方察打一体无人机被击落！空情暂时清空。', 3800); BP.toast && BP.toast('「鹞鹰」UCAV 击落', 'good', 2400);
        return;
      }
      if (enemy.isKamikaze) {
        FX.explosion({ x: enemy.pos.x, y: Math.max(0.4, enemy.pos.y), z: enemy.pos.z }, 3.4); AudioSys.explosion(0, 0.2);
        G.stats.droneKills = (G.stats.droneKills || 0) + 1; if (G.squadStats) G.squadStats.droneKills = (G.squadStats.droneKills || 0) + 1;
        if (Math.random() < 0.35) this.spawnPickup({ x: enemy.pos.x, z: enemy.pos.z }, 'ammo');
        return;
      }
      if (enemy.tag === 'jungleBoss') {
        G.stats.jungleBossKills = 1; G.stats.bossKills = (G.stats.bossKills || 0) + 1;
        this.spawnPickup(enemy.pos, 'ammo_big'); this.spawnPickup({ x: enemy.pos.x + 1.3, z: enemy.pos.z + 0.5 }, 'stim');
        BP.radio && BP.radio('指挥中心', '目标「蝮蛇」已确认击毙！重复，丛林头目已失去生命信号。前往林间 LZ 撤离。', 4400);
        BP.toast && BP.toast('头目「蝮蛇」已击毙 · 前往林间 LZ 撤离', 'good', 3200); AudioSys.victory(); this.hq('FRAGO：丛林头目「蝮蛇」已被击毙！武装分子正在溃散，救援直升机已转向 LZ，进入撤离圈坚守 1.8 秒。', 4600);
      } else if (enemy.tag === 'hvt') { this.spawnPickup(enemy.pos, 'ammo'); BP.radio && BP.radio('指挥中心', '目标「灰鹭」已清除。情报终端数据已回传。', 3200); }
      else if (enemy.isBoss) {
        G.stats.bossKills = 1; BP.radio && BP.radio('指挥中心', '典狱长已倒下！重复，WARDEN-09 已失去信号。前往撤离点。', 4200); BP.toast && BP.toast('BOSS 已击败 · 前往撤离点', 'good', 3200); this.spawnPickup(enemy.pos, 'ammo_big'); AudioSys.victory();
      } else {
        const roll = Math.random();
        if (roll < 0.24) this.spawnPickup(enemy.pos, 'ammo'); else if (roll < 0.34) this.spawnPickup(enemy.pos, 'armor'); else if (roll < 0.39) this.spawnPickup(enemy.pos, 'stim');
      }
      if (G.stats && !G.stats._firstBlood) { G.stats._firstBlood = true; }
    },
    // ========================================================================
    // v4: Rockets / tank shells / UCAV missiles, friendly drone swarm
    // ========================================================================
    makeRocketMesh(kind) {
      const g = new THREE.Group();
      const glow = new THREE.MeshBasicMaterial({ color: (kind === 'tank' || kind === 'boatHeavy') ? 0xffb35a : kind === 'ucav' ? 0xff8448 : (kind === 'gl' || sp_lightKind(kind)) ? 0xffc46b : 0xffe0a0, toneMapped: false });
      if (sp_lightKind(kind)) {
        part(g, GEO_SPH, glow, 0.13, 0.05, 0.13, 0, 0, 0.06); part(g, GEO_SPH, glow, 0.05, 0.05, 0.2, 0, 0, -0.16);
      } else if (kind === 'gl') {
        part(g, GEO_SPH, cMat(0x3b3f35, 0.5, 0.45), 0.15, 0.15, 0.15, 0, 0, 0); part(g, GEO_SPH, glow, 0.09, 0.09, 0.09, 0, 0, -0.13);
      } else if (kind === 'at') {
        part(g, GEO_CYL, cMat(0x55613f, 0.5, 0.4), 0.085, 0.85, 0.085, 0, 0, 0, Math.PI / 2, 0, 0);
        part(g, GEO_SPH, cMat(0xd08d3a, 0.45, 0.4, 0xd08d3a, 0.25), 0.13, 0.13, 0.24, 0, 0, 0.49);
        part(g, GEO_SPH, glow, 0.08, 0.08, 0.1, 0, 0, -0.46);
      } else if (kind === 'tank' || kind === 'boatHeavy') {
        part(g, GEO_CYL, cMat(0x77705a, 0.6, 0.35), kind === 'boatHeavy' ? 0.16 : 0.125, kind === 'boatHeavy' ? 1.5 : 1.15, 0.125, 0, 0, 0, Math.PI / 2, 0, 0);
        part(g, GEO_SPH, glow, 0.17, 0.17, 0.22, 0, 0, 0.6); part(g, GEO_SPH, glow, 0.09, 0.09, 0.12, 0, 0, -0.6);
      } else if (kind === 'pl15' || kind === 'pl10') {
        part(g, GEO_CYL, cMat(0x4f5b63, 0.55, 0.4), 0.085, kind === 'pl15' ? 1.35 : 1.0, 0.085, 0, 0, 0, Math.PI / 2, 0, 0);
        part(g, GEO_CONE, cMat(0x8f9ba2, 0.5, 0.35), 0.1, 0.34, 0.1, 0, 0, kind === 'pl15' ? 0.84 : 0.67, Math.PI / 2, 0, 0);
        part(g, GEO_BOX, cMat(0x263035, 0.4, 0.5), 0.58, 0.04, 0.22, 0, 0, -0.12); part(g, GEO_BOX, cMat(0x263035, 0.4, 0.5), 0.04, 0.36, 0.22, 0, 0, -0.42);
        part(g, GEO_SPH, glow, 0.08, 0.08, 0.15, 0, 0, -0.62);
      } else if (kind === 'heliRocket') {
        part(g, GEO_CYL, cMat(0x4d5a44, 0.5, 0.4), 0.12, 1.05, 0.12, 0, 0, 0, Math.PI / 2, 0, 0);
        part(g, GEO_SPH, cMat(0xd08d3a, 0.45, 0.4, 0xd08d3a, 0.25), 0.17, 0.17, 0.28, 0, 0, 0.6);
        part(g, GEO_BOX, cMat(0x22282a, 0.4, 0.5), 0.5, 0.045, 0.24, 0, 0, -0.2); part(g, GEO_SPH, glow, 0.11, 0.11, 0.16, 0, 0, -0.62);
      } else {
        part(g, GEO_CYL, cMat(0x6d787e, 0.6, 0.35), 0.1, 1.0, 0.1, 0, 0, 0, Math.PI / 2, 0, 0);
        part(g, GEO_SPH, glow, 0.13, 0.13, 0.2, 0, 0, 0.55);
        part(g, GEO_BOX, cMat(0x262c30, 0.4, 0.5), 0.56, 0.045, 0.2, 0, 0, -0.12);
        part(g, GEO_SPH, glow, 0.075, 0.075, 0.1, 0, 0, -0.55);
      }
      g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      return g;
    },
    fireRocket(pos, vel, spec) {
      if (!G.rockets) G.rockets = [];
      const mesh = this.makeRocketMesh(spec.kind || 'at');
      mesh.position.set(pos.x, pos.y, pos.z);
      G.world.scene.add(mesh);
      const r = { pos: new THREE.Vector3(pos.x, pos.y, pos.z), prev: new THREE.Vector3(pos.x, pos.y, pos.z), vel: new THREE.Vector3(vel.x, vel.y, vel.z), spec, mesh,
        kind: spec.kind || 'at', owner: spec.owner || 'player', life: spec.life || 7, fuse: spec.fuse || 7, grav: spec.gravity || 0, homing: !!spec.homing, trailT: 0, target: spec.target || null, lostLock: false };
      G.rockets.push(r);
      return r;
    },
    updateRockets(dt) {
      if (!G.rockets || !G.rockets.length) return;
      const p = G.player;
      for (let i = G.rockets.length - 1; i >= 0; i--) {
        const r = G.rockets[i]; const sp = r.spec; r.life -= dt; r.fuse -= dt;
        // UCAV missile: steer toward player with limited turn rate; smoke screen or loss of sight breaks lock
        if (r.homing && r.owner === 'player') {
          const t = r.target;
          if (!t || !t.alive || t.dead) { r.homing = false; r.lostLock = true; }
          else if ((t.flareT || 0) > 0) {
            const fr = sp.flareResist || 0;
            if (fr > 0 && !r._eccmUsed && Math.random() < fr) { r._eccmUsed = true; }
            else { r.homing = false; r.lostLock = true; }
          }
          if (r.homing) {
            const dl0p = Math.hypot(t.pos.x - r.pos.x, t.pos.y - r.pos.y, t.pos.z - r.pos.z) || 1;
            if (sp.dualPulse && !r._pulse2 && dl0p < 230) { r._pulse2 = true; r.vel.multiplyScalar(1.22); try { FX.flash({ x: r.pos.x, y: r.pos.y, z: r.pos.z }, 34, 0.09, 0x8fe8ff); } catch (er) { } }
            const cur = r.vel.length() || sp.speed || 70;
            // v0.9: lead pursuit — predict target motion from its heading/speed so PL-15/PL-10 can intercept orbiting fighters
            const dl0 = Math.hypot(t.pos.x - r.pos.x, t.pos.y - r.pos.y, t.pos.z - r.pos.z) || 1;
            let tx = t.pos.x, ty = t.pos.y, tz = t.pos.z;
            if (dl0 > 26 && t.isJet && t.def && t.def.speed) {
              const lead = Math.min(1.05, dl0 / Math.max(cur, 50)) * 0.9; const es = t.def.speed;
              tx += Math.sin(t.yaw || 0) * es * lead; tz += Math.cos(t.yaw || 0) * es * lead;
            }
            let dx = tx - r.pos.x, dy = ty - r.pos.y, dz = tz - r.pos.z; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
            const vx = r.vel.x / cur, vy = r.vel.y / cur, vz = r.vel.z / cur; const k = clamp((sp.turnRate || 2.2) * dt * 2.4, 0, 0.9);
            let nx = vx + (dx - vx) * k, ny = vy + (dy - vy) * k, nz = vz + (dz - vz) * k; const nl = Math.hypot(nx, ny, nz) || 1;
            r.vel.set(nx / nl * cur, ny / nl * cur, nz / nl * cur);
          }
        }
        if (r.homing && r.owner === 'enemy') {
          // v0.19: enemy hunters can lock friendly AWACS (isAwVip); escorts may target player wingmen (isWingman)
          const tw = (r.target && (r.target.isWingman || r.target.isAwVip || r.target.isAirAlly) && r.target.alive && !r.target.dead) ? r.target : null;
          if (tw || (p && !p.dead)) {
            const tx = tw ? tw.pos.x : p.pos.x, ty = tw ? tw.pos.y + (tw.isAwVip ? 0.5 : 0) : p.pos.y + 0.95, tz = tw ? tw.pos.z : p.pos.z;
            let flareBreak = false;
            if (!tw && p.vehicleRef && (p.vehicleRef.type === 'heli' || p.vehicleRef.type === 'jet') && (p.vehicleRef.flareT || 0) > 0) {
              const vr = p.vehicleRef.pos;
              const rad = p.vehicleRef.type === 'jet' ? 105 * ((BP.AirDims && p.vehicleRef.aircraft && BP.AirDims.modsOf(p.vehicleRef.aircraft).flareRadius) || 1) : 75;
              if (Math.hypot(r.pos.x - vr.x, r.pos.y - vr.y, r.pos.z - vr.z) < rad) flareBreak = true;
            }
            if (flareBreak) { r.homing = false; r.lostLock = true; }
            else if (!tw && BP.smokeBlocks(r.pos.x, r.pos.y, r.pos.z, tx, ty, tz)) { r.homing = false; r.lostLock = true; }
            else {
              const cur = r.vel.length() || sp.speed || 26;
              let dx = tx - r.pos.x, dy = ty - r.pos.y, dz = tz - r.pos.z; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
              const vx = r.vel.x / cur, vy = r.vel.y / cur, vz = r.vel.z / cur; const k = clamp((sp.turnRate || 1) * dt * 2.3, 0, 0.9);
              let nx = vx + (dx - vx) * k, ny = vy + (dy - vy) * k, nz = vz + (dz - vz) * k; const nl = Math.hypot(nx, ny, nz) || 1;
              r.vel.set(nx / nl * cur, ny / nl * cur, nz / nl * cur);
            }
          }
        }
        r.vel.y -= (r.grav || 0) * dt;
        const ox = r.pos.x, oy = r.pos.y, oz = r.pos.z;
        const nx = ox + r.vel.x * dt, ny = oy + r.vel.y * dt, nz = oz + r.vel.z * dt;
        const segLen = Math.hypot(nx - ox, ny - oy, nz - oz) || 1; const dx = (nx - ox) / segLen, dy = (ny - oy) / segLen, dz = (nz - oz) / segLen;
        // world AABB ray
        let wT = segLen, hitCol = false; const cols = G.world.colliders;
        for (let ci = 0; ci < cols.length; ci++) {
          const c = cols[ci]; if (!c.blocksBullets || c.destroyed) continue;
          const h = BP.rayAABB(ox, oy, oz, dx, dy, dz, c, wT);
          if (h && h.t < wT) { wT = h.t; hitCol = true; }
        }
        // entity hit (3 swept samples)
        let hitEnt = null;
        const inVeh = p && p.vehicleRef ? p.vehicleRef : null;
        const pRad = inVeh ? (inVeh.type === 'tank' ? 2.6 : inVeh.type === 'boat' ? 2.8 : 2.5) : 1.0;
        const pYc = p ? p.pos.y + (inVeh ? (inVeh.type === 'tank' ? 1.1 : 0.0) : 1.0) : 0;
        const pYh = inVeh ? (inVeh.type === 'tank' ? 2.3 : 2.7) : 1.15;
        if (r.owner === 'player') {
          for (let si = 1; si <= 3 && !hitEnt; si++) {
            const sx = ox + (nx - ox) * si / 3, sy = oy + (ny - oy) * si / 3, sz = oz + (nz - oz) * si / 3;
            for (const e of G.enemies) {
              if (!e.alive) continue;
              if (e.isVehicle) { if (Math.abs(sy - (e.pos.y + 1.5)) < 2.0 && Math.hypot(sx - e.pos.x, sz - e.pos.z) < 2.35) { hitEnt = e; break; } }
              else if (e.isBoat) { if (Math.abs(sy - (e.pos.y + 1.3)) < 2.3 && Math.hypot(sx - e.pos.x, sz - e.pos.z) < 2.9) { hitEnt = e; break; } }
              else if (e.isHeli || e.isJet) { if (Math.hypot(sx - e.pos.x, sy - e.pos.y, sz - e.pos.z) < (e.isJet && r.homing ? 5.2 : 3.4)) { hitEnt = e; break; } }
              else if (Math.hypot(sx - e.pos.x, sy - e.pos.y, sz - e.pos.z) < (e.isUCAV ? 2.0 : 0.85)) { hitEnt = e; break; }
            }
          }
        } else if (r.owner === 'enemy') {
          const enemyTw = (r.homing && r.target && (r.target.isWingman || r.target.isAwVip || r.target.isAirAlly) && r.target.alive) ? r.target : null;
          for (let si = 1; si <= 3 && !hitEnt; si++) {
            const sx = ox + (nx - ox) * si / 3, sy = oy + (ny - oy) * si / 3, sz = oz + (nz - oz) * si / 3;
            // v0.15: tank main gun cannot engage aircraft: no hit if player is airborne in jet/heli
        const airVeh = p && p.vehicleRef && (p.vehicleRef.type === 'jet' || p.vehicleRef.type === 'heli');
        if (p && !p.dead && !airVeh && Math.hypot(sx - p.pos.x, sz - p.pos.z) < pRad && Math.abs(sy - pYc) < pYh) { hitEnt = p; break; }
        if (p && !p.dead && airVeh) {
          // v0.18: air-to-air missiles / gun rockets can actually fuse on the player's aircraft (3D proximity)
          const av = p.vehicleRef; const ar = av.type === 'jet' ? (r.homing ? 6.6 : 4.2) : 5.0;
          if (Math.hypot(sx - av.pos.x, sy - av.pos.y, sz - av.pos.z) < ar) { hitEnt = p; break; }
        }
            if (enemyTw) { const ar2 = enemyTw.isAwVip ? 8.0 : (enemyTw.isAirAlly ? (r.homing ? 6.4 : 3.4) : (r.homing ? 5.6 : 2.4)); if (Math.hypot(sx - enemyTw.pos.x, sy - enemyTw.pos.y, sz - enemyTw.pos.z) < ar2) { hitEnt = enemyTw; break; } }
            for (const a of G.allies) { if (a.alive && !a.downed && Math.hypot(sx - a.pos.x, sz - a.pos.z) < 0.9 && Math.abs(sy - (a.pos.y + 1.1)) < 1.1) { hitEnt = a; break; } }
          }
        }
        const onPlatform = Math.abs(nx) < 48 && Math.abs(nz) < 41;
        const onPier = nx >= 48 && nx <= 62.6 && Math.abs(nz - 17) < 3.5;
        const floor = (onPlatform || onPier) ? BP.floorAt(clamp(nx, -62, 62), clamp(nz, -41, 41), oy + 0.3, 0.25) : -0.58;
        r.prev.copy(r.pos); r.pos.set(nx, ny, nz);
        if (r.mesh) { r.mesh.position.copy(r.pos); r.mesh.lookAt(r.pos.x + r.vel.x, r.pos.y + r.vel.y, r.pos.z + r.vel.z); }
        r.trailT -= dt;
        if (r.trailT <= 0) {
          r.trailT = (r.kind === 'gl' || sp.light) ? 0.05 : 0.03;
          FX.tracer(r.prev, r.pos, r.owner === 'player' ? (sp.light ? 0xffe2a0 : r.kind === 'gl' ? 0xffc46b : 0xffe6a6) : 0xff7a45, sp.light ? 0.045 : r.kind === 'tank' ? 0.09 : 0.06);
        }
        let boom = null;
        if (hitEnt) boom = { x: nx, y: r.homing ? Math.max(floor + 0.5, ny) : ny, z: nz, direct: hitEnt };
        else if (hitCol) boom = { x: ox + dx * wT, y: oy + dy * wT, z: oz + dz * wT, direct: null };
        else if (ny <= floor + 0.14) boom = { x: nx, y: floor + 0.2, z: nz, direct: null };
        else if (r.life <= 0 || r.fuse <= 0 || nx < -((G.airWar && BP.AirWar && BP.AirWar.active) ? 960 : 460) || nx > ((G.airWar && BP.AirWar && BP.AirWar.active) ? 960 : 460) || nz < -((G.airWar && BP.AirWar && BP.AirWar.active) ? 960 : 460) || nz > ((G.airWar && BP.AirWar && BP.AirWar.active) ? 960 : 460) || ny < -12 || ny > ((G.airWar && BP.AirWar && BP.AirWar.active) ? 1200 : 240)) boom = { x: nx, y: Math.max(floor + 0.2, ny), z: nz, direct: null };
        if (boom) {
          if (r.mesh && r.mesh.parent) r.mesh.parent.remove(r.mesh);
          G.rockets.splice(i, 1);
          this.explodeRocket(r, boom);
        }
      }
    },
    applyExplosionDamage(pos, radius, maxDmg, opts = {}) {
      const byPlayer = opts.owner === 'player';
      for (const e of G.enemies) {
        if (!e.alive) continue;
        const cy = e.def.fly ? e.pos.y : e.pos.y + (e.isVehicle ? 1.45 : e.isBoat ? 1.3 : 1.15);
        let d = Math.hypot(e.pos.x - pos.x, cy - pos.y, e.pos.z - pos.z);
        if (e.isVehicle) d = Math.max(0, d - 1.55);
        else if (e.isBoat) d = Math.max(0, d - 1.15);
        if (d > radius + 0.25) continue;
        let dmg = maxDmg * (1 - clamp((d - 0.8) / Math.max(0.5, radius - 0.8), 0, 1) * 0.68);
        const directR = (e.isHeli || e.isJet || e.isBoat) ? 2.7 : 1.6;
        if (opts.extraDmg && d < directR) dmg += opts.extraDmg; // direct hit bonus
        if (dmg <= 0) continue;
        if ((e.isVehicle || e.isBoat) && opts.vehicleMul) dmg *= opts.vehicleMul;
        // v0.9: air-to-air warheads are optimised against aircraft (continuous-rod / proximity fragmentation)
        if ((e.isJet || e.isHeli) && opts.kind === 'pl15') dmg *= 4.2;
        else if ((e.isJet || e.isHeli) && opts.kind === 'pl10') dmg *= 2.5;
        else if ((e.isJet || e.isHeli || e.isUCAV || e.isKamikaze) && opts.kind === 'manpads') dmg *= 3.4;
        // v0.15: non-AA ground ordnance (tank HEAT, boat gun, AT rocket, grenade launcher) is not fused for fast air targets
        else if ((e.isJet || e.isHeli) && (opts.kind === 'tank' || opts.kind === 'boatHeavy' || opts.kind === 'at' || opts.kind === 'gl' || opts.kind === 'heliRocket')) dmg *= 0.04;
        let zone = 'chest';
        if (e.isVehicle) {
          zone = 'hull';
          if (opts.dir) {
            const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw); const dot = (opts.dir.x * fx + opts.dir.z * fz) / ((Math.hypot(opts.dir.x, opts.dir.z)) || 1);
            if (dot > 0.35) zone = 'engine'; // rocket entered from the rear arc
          }
        }
        const res = e.takeDamage(dmg, zone, { weapon: { name: opts.weaponName || '爆炸', pen: opts.pen ?? 0.3 }, sourceType: byPlayer ? 'player' : (opts.sourceType || 'enemy_rocket'), source: byPlayer ? G.player : null, dir: opts.dir });
        if (res && res.dealt > 0) {
          const pt = { x: e.pos.x, y: cy, z: e.pos.z };
          if (byPlayer) {
            FX.damageNumber && FX.damageNumber(pt, res.dealt, false, res.killed);
            const pl = G.player; if (pl && pl.stats) { if (res.killed) pl.stats.kills = (pl.stats.kills || 0) + 1; pl.stats.damage = (pl.stats.damage || 0) + res.dealt; if (opts.kind === 'at' || opts.kind === 'swarm') pl.stats.rocketKills = pl.stats.rocketKills || 0; }
            BP.uiHitmarker && BP.uiHitmarker(false, res.killed);
          }
        }
      }
    },
    explodeRocket(r, at) {
      const sp = r.spec; const pos = { x: at.x, y: Math.max(0.2, at.y), z: at.z };
      const radius = sp.radius || 4.5;
      const p = G.player; const dir = { x: r.vel.x, y: r.vel.y, z: r.vel.z };
      // v5: light autocannon rounds (no big explosion flash / audio spam)
      if (sp.light) {
        FX.sparkBurst({ x: pos.x, y: Math.max(-0.3, at.y), z: pos.z }, { x: -r.vel.x * 0.02, y: 0.5, z: -r.vel.z * 0.02 }, 3, 0xffd18a, 2.6, 0.028, 4, 0.22);
        if (r.owner === 'player') {
          this.applyExplosionDamage(pos, radius, sp.dmg, { owner: 'player', pen: sp.pen ?? 0.55, weaponName: sp.weapon ? sp.weapon.name : '30mm 机炮', kind: sp.kind, vehicleMul: 1.0, dir, weapon: sp.weapon, extraDmg: sp.extraDmg || 0 });
        } else if (p && !p.dead) {
          const veh = p.vehicleRef; const dyv = (veh && (veh.type === 'heli' || veh.type === 'jet')) ? Math.max(0, Math.abs(p.pos.y - pos.y) - 2.0) : 0;
          const d = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z, dyv);
          if (d < radius + (veh ? 1.6 : 0.5)) { if (!BP.lineBlocked(pos.x, pos.y, pos.z, p.pos.x, p.pos.y + 1, p.pos.z, 0)) p.takeDamage(sp.dmg, pos, { zone: 'body' }); }
        }
        return;
      }
      FX.explosion(pos, radius); const snd = AudioSys.spatial(pos); AudioSys.explosion(snd.pan, snd.dist);
      if ((sp.kind === 'tank' || sp.kind === 'boatHeavy' || sp.kind === 'heliRocket') && p) {
        const d = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z);
        if (d < 28) p.shake = Math.min(1, p.shake + clamp(1 - d / 28, 0, 1) * 0.55 * ((G.settings && G.settings.screenShake) ?? 1));
      }
      if (r.owner === 'player') {
        const wnMap = { gl: 'Mk-19 榴弹', tank: '125mm 滑膛炮', heliRocket: 'AKD-9 空对地火箭', boatHeavy: '76mm 舰炮', heliMG: '30mm 机炮', boatMG: '30mm 甲板炮', pl15: 'PL-15 中距空空导弹', pl10: 'PL-10 近距空空导弹' };
        const weaponName = sp.weapon ? sp.weapon.name : (wnMap[sp.kind] || 'AT-9 破甲弹');
        const extraMap = { at: 60, gl: 26, tank: 170, heliRocket: 55, boatHeavy: 70, pl15: 140, pl10: 85 };
        this.applyExplosionDamage(pos, radius, sp.dmg, { owner: 'player', pen: sp.pen ?? 0.6, weaponName, kind: sp.kind, vehicleMul: sp.vehicleMul || 1.4, dir, weapon: sp.weapon, extraDmg: extraMap[sp.kind] || 0 });
        // self / ally splash kept mild to reward smart spacing but punish point-blank rocket fire (ally-fired rockets: no friendly splash)
        if (!sp.allyOwned) {
          const vref = p && p.vehicleRef;
          for (const a of G.allies) if (a.alive && !a.downed && Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) < radius * 0.6) a.takeDamage(sp.dmg * 0.1, pos);
          if (p && !p.dead) {
            const selfSafe = vref && sp.kind === 'tank' ? 0.35 : 0.68; // tanks are immune to their own muzzle blast spill
            const d = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z);
            if (d < radius * selfSafe) p.takeDamage((1 - d / (radius * selfSafe)) * Math.min(28, sp.dmg * 0.2) + 2, pos, { zone: 'body' });
          }
        }
      } else {
        const veh0 = p && p.vehicleRef;
        const directAir = p && !p.dead && at.direct === p && veh0 && (veh0.type === 'jet' || veh0.type === 'heli');
        const directW = at.direct && at.direct.isWingman;
        const directVip = at.direct && at.direct.isAwVip;
        const directAl = at.direct && at.direct.isAirAlly;
        if (directAir) {
          // v0.18: proximity-fused air-to-air missile direct hit on player aircraft
          p.takeDamage(sp.dmg, pos, { zone: 'body' });
        } else if (directW) {
          if (BP.AirWar && BP.AirWar.damageWingman) BP.AirWar.damageWingman(at.direct, sp.dmg);
        } else if (directVip) {
          if (BP.AirWar && BP.AirWar.damageVip) BP.AirWar.damageVip(sp.dmg);
        } else if (directAl) {
          if (BP.AirWar && BP.AirWar.damageAirAlly) BP.AirWar.damageAirAlly(at.direct, sp.dmg * 0.72);
        } else if (p && !p.dead) {
          const veh = p.vehicleRef; const dyv = (veh && (veh.type === 'heli' || veh.type === 'jet')) ? Math.max(0, Math.abs(p.pos.y - pos.y) - 2.2) : 0;
          const d = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z, dyv);
          if (d < radius) {
            let dmg = sp.dmg * (1 - clamp((d - 1.0) / Math.max(0.6, radius - 1.0), 0, 1) * 0.85) + 4;
            if (BP.lineBlocked(pos.x, pos.y + 0.4, pos.z, p.pos.x, p.pos.y + 1.0, p.pos.z, 0)) dmg *= 0.35;
            p.takeDamage(dmg, pos, { zone: 'body' });
          }
        }
        for (const a of G.allies) if (a.alive && !a.downed && Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) < radius * 0.8) {
          let dmg = sp.dmg * 0.55; if (BP.lineBlocked(pos.x, pos.y + 0.4, pos.z, a.pos.x, a.pos.y + 1.0, a.pos.z, 0)) dmg *= 0.4; a.takeDamage(dmg, pos);
        }
        // blast also hurts enemy infantry caught in their own tank's fire (suppression realism)
        for (const e of G.enemies) if (e.alive && e !== at.direct && !e.def.vehicle && !e.isHeli && !e.isJet && !e.isBoat && Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z) < radius * 0.55) e.takeDamage(sp.dmg * 0.22, 'chest', { weapon: { pen: 0.3, name: '友军误伤' }, sourceType: 'enemy_rocket' });
      }
      // destructible light cover
      if (G.world && G.world.destructibles && G.player) {
        for (const c of G.world.destructibles) {
          if (c.destroyed || !c.mesh) continue; const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
          if (Math.hypot(cx - pos.x, cz - pos.z) < radius * 0.75) G.player.damageCollider(c, 100, { x: cx, y: 0.8, z: cz }, { x: 0, y: 1, z: 0 });
        }
      }
    },
    // ---- friendly micro-drone swarm (SY-12 launcher) ----
    createMicroDroneMesh() {
      const g = new THREE.Group(); const body = cMat(0x2c3d36, 0.5, 0.42), glow = new THREE.MeshBasicMaterial({ color: 0x6ff0a8, toneMapped: false });
      part(g, GEO_SPH, body, 0.36, 0.14, 0.48, 0, 0, 0);
      part(g, GEO_BOX, cMat(0x16231e, 0.4, 0.5), 0.98, 0.045, 0.17, 0, 0.06, -0.02);
      part(g, GEO_BOX, cMat(0xd08d3a, 0.4, 0.45, 0xd08d3a, 0.2), 0.3, 0.03, 0.23, 0, 0.11, 0.1);
      part(g, GEO_SPH, glow, 0.11, 0.11, 0.17, 0, -0.12, 0.19);
      g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      return g;
    },
    launchSwarm(origin, dir, count = 6, owner = 'player', spec = {}) {
      if (!G.friendlyDrones) G.friendlyDrones = [];
      let live = G.friendlyDrones.length;
      const right = { x: Math.cos(Math.atan2(dir.x, dir.z)), z: -Math.sin(Math.atan2(dir.x, dir.z)) };
      let launched = 0;
      for (let k = 0; k < count && live < 10; k++) {
        const mesh = this.createMicroDroneMesh(); const yaw = Math.atan2(dir.x, dir.z);
        const lat = ((k % 2) ? 1 : -1) * (0.35 + Math.floor(k / 2) * 0.28), up = 0.15 + (k % 3) * 0.22, fwd = -0.2 - (k % 2) * 0.3;
        const px = origin.x + right.x * lat + dir.x * fwd, py = origin.y + up, pz = origin.z + right.z * lat + dir.z * fwd;
        mesh.position.set(px, py, pz); G.world.scene.add(mesh);
        const spd = spec.speed || 12;
        G.friendlyDrones.push({ mesh, pos: new THREE.Vector3(px, py, pz), vel: new THREE.Vector3(dir.x * (5 + rand(0, 2)) + right.x * lat * 2.6, rand(1.2, 2.6), dir.z * (5 + rand(0, 2)) + right.z * lat * 2.6),
          target: null, retargetT: 0, life: 12, launchT: 0.55, dmg: spec.dmg || 74, radius: spec.radius || 2.7, pen: Math.max(spec.pen || 0.3, 0.62), weapon: spec.weapon, speed: spd, seed: rand(0, 6.28), trailT: 0, alive: true });
        live++; launched++;
      }
      if (G.stats) G.stats.swarmLaunches = (G.stats.swarmLaunches || 0) + 1;
      if (G.squadStats) G.squadStats.swarmLaunches = (G.squadStats.swarmLaunches || 0) + 1;
      return launched;
    },
    updateFriendlyDrones(dt) {
      const ds = G.friendlyDrones; if (!ds || !ds.length) return;
      const p = G.player;
      for (let i = ds.length - 1; i >= 0; i--) {
        const d = ds[i]; d.life -= dt; d.launchT -= dt; d.retargetT -= dt;
        if (d.life <= 0) { this.detonateMicroDrone(d, null, i, true); continue; }
        // Pick a target; spread assignments across different enemies (target deconfliction = swarm behaviour)
        if (!d.target || !d.target.alive || d.retargetT <= 0) {
          d.retargetT = 0.8;
          let best = null, bs = 1e9; const counts = new Map();
          for (const o of ds) if (o.alive && o.target && o.target.alive) counts.set(o.target, (counts.get(o.target) || 0) + 1);
          for (const e of G.enemies) {
            if (!e.alive) continue;
            let dist = Math.hypot(e.pos.x - d.pos.x, e.pos.z - d.pos.z);
            if (e.isUCAV) dist -= 8; if (e.isKamikaze) dist -= 10; // prioritise enemy drones/UCAV as counter-swarm
            let score = dist + (counts.get(e) || 0) * 7.5;
            if (e.isVehicle) score += 6; // only a few drones go for armour unless it's the only target
            if (score < bs) { bs = score; best = e; }
          }
          d.target = best;
        }
        if (d.launchT > 0) {
          // initial pop-out arc from the launcher before seeking
          d.vel.y -= 2.5 * dt; d.pos.addScaledVector(d.vel, dt);
          d.mesh.position.copy(d.pos); d.mesh.rotation.y = Math.atan2(d.vel.x, d.vel.z);
          continue;
        }
        const tx = d.target ? (d.target.isVehicle ? d.target.pos.x : d.target.pos.x) : (p ? p.pos.x + Math.sin(G.runTime + d.seed) * 6 : d.pos.x);
        const ty = d.target ? (d.target.isVehicle ? d.target.pos.y + 1.6 : d.target.pos.y) : 5;
        const tz = d.target ? d.target.pos.z : (p ? p.pos.z + Math.cos(G.runTime + d.seed) * 6 : d.pos.z);
        let dx = tx - d.pos.x, dy = Math.max(0.2, ty) - d.pos.y, dz = tz - d.pos.z; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
        const cur = d.speed * (d.target && !d.target.def.vehicle && !d.target.def.fly ? 1.0 : 1.05);
        const k = clamp(2.8 * dt, 0, 0.4); const v = d.vel, vl = v.length() || cur;
        let nx = v.x / vl + (dx - v.x / vl) * k, ny = v.y / vl + (dy - v.y / vl) * k, nz = v.z / vl + (dz - v.z / vl) * k; const nl = Math.hypot(nx, ny, nz) || 1;
        v.set(nx / nl * cur, ny / nl * cur, nz / nl * cur);
        d.pos.addScaledVector(v, dt);
        if (d.pos.y < 0.4) d.pos.y = 0.4;
        d.mesh.position.copy(d.pos); d.mesh.lookAt(d.pos.x + v.x, d.pos.y + v.y, d.pos.z + v.z); d.mesh.rotation.z += Math.sin(G.runTime * 9 + d.seed) * 0.02;
        d.trailT -= dt; if (d.trailT <= 0) { d.trailT = 0.07; FX.tracer({ x: d.pos.x - v.x * 0.04, y: d.pos.y - v.y * 0.04, z: d.pos.z - v.z * 0.04 }, d.pos, 0x8ff5bb, 0.045); }
        // impact check
        if (d.target && d.target.alive) {
          const e = d.target; const ey = e.def.fly ? e.pos.y : e.pos.y + (e.isVehicle ? 1.4 : 1.1);
          const hd = Math.hypot(e.pos.x - d.pos.x, e.pos.z - d.pos.z);
          const hitR = e.isVehicle ? 2.3 : e.isUCAV ? 1.9 : 1.05;
          if (hd < hitR && Math.abs(d.pos.y - ey) < (e.isVehicle ? 2.0 : 1.5)) { this.detonateMicroDrone(d, e, i, false); continue; }
        } else if (d.launchT <= -6) { this.detonateMicroDrone(d, null, i, true); continue; }
      }
    },
    detonateMicroDrone(d, target, idx, expire) {
      if (!d.alive) return; d.alive = false;
      if (d.mesh && d.mesh.parent) d.mesh.parent.remove(d.mesh);
      const j = G.friendlyDrones.indexOf(d); if (j >= 0) G.friendlyDrones.splice(j, 1);
      const pos = { x: d.pos.x, y: Math.max(0.25, d.pos.y), z: d.pos.z };
      FX.explosion(pos, d.radius); const snd = AudioSys.spatial(pos); AudioSys.explosion(snd.pan, snd.dist);
      if (!expire || target) {
        const dir = { x: d.vel.x, y: d.vel.y, z: d.vel.z };
        this.applyExplosionDamage(pos, d.radius, d.dmg, { owner: 'player', pen: d.pen, weaponName: d.weapon ? d.weapon.name : 'SY-12 巡飞弹', kind: 'swarm', vehicleMul: 0.7, dir, weapon: d.weapon, extraDmg: target ? 20 : 0 });
      }
    },
    spawnPickup(pos, kind) {
      const color = kind === 'armor' ? 0x5adfe6 : kind === 'stim' ? 0x67e28d : 0xf0ad2f;
      const g = new THREE.Group();
      const boxM = new THREE.Mesh(GEO_BOX, cMat(kind === 'armor' ? 0x224852 : kind === 'stim' ? 0x234832 : 0x4a3a1e, 0.5, 0.45));
      boxM.scale.set(kind === 'stim' ? 0.28 : 0.38, kind === 'stim' ? 0.38 : 0.26, kind === 'stim' ? 0.28 : 0.28); g.add(boxM);
      const glow = new THREE.Mesh(GEO_BOX, new THREE.MeshBasicMaterial({ color, toneMapped: false })); glow.scale.set(0.42, 0.035, 0.32); glow.position.y = 0.16; g.add(glow);
      const fl = BP.floorAt(pos.x, pos.z, pos.y + 0.4, 0.8);
      g.position.set(pos.x, fl + 0.35, pos.z); G.world.scene.add(g);
      G.pickups.push({ pos: new THREE.Vector3(pos.x, fl + 0.35, pos.z), kind, mesh: g, t: rand(0, 6), life: 45 });
    },
    updatePickups(dt) {
      const p = G.player; if (!p) return;
      for (let i = G.pickups.length - 1; i >= 0; i--) {
        const pk = G.pickups[i]; pk.t += dt; pk.life -= dt;
        pk.mesh.rotation.y += dt * 1.8; pk.mesh.position.y = pk.pos.y + Math.sin(pk.t * 3) * 0.08;
        if (pk.life <= 0) { G.world.scene.remove(pk.mesh); G.pickups.splice(i, 1); continue; }
        if (!p.dead && Math.hypot(p.pos.x - pk.pos.x, p.pos.z - pk.pos.z) < 1.45 && Math.abs((p.pos.y + 0.8) - pk.pos.y) < 1.8) {
          this.collectPickup(pk); G.world.scene.remove(pk.mesh); G.pickups.splice(i, 1);
        }
      }
    },
    collectPickup(pk) {
      const p = G.player; AudioSys.pickup();
      if (pk.kind === 'ammo' || pk.kind === 'ammo_big') {
        const mul = pk.kind === 'ammo_big' ? 0.7 : 0.32;
        for (const slot of ['primary', 'sidearm']) { const w = p.weapons[slot]; const add = Math.ceil(w.s.reserve * mul); w.reserve += add; }
        BP.toast(pk.kind === 'ammo_big' ? '补给箱：备弹大幅补充' : '拾取弹药 +备弹', 'good', 1400);
      } else if (pk.kind === 'armor') { const before = p.armor; p.armor = Math.min(p.maxArmor, p.armor + 35); BP.toast(`拾取护甲板 +${Math.round(p.armor - before)}`, 'good', 1400); }
      else if (pk.kind === 'stim') { p.stims = Math.min(4, p.stims + 1); BP.toast('拾取战地刺激剂 +1', 'good', 1400); }
    },
    spawnGrenade(origin, vel, fuse, owner) {
      if (!origin || !vel || !Number.isFinite(origin.x) || !Number.isFinite(origin.y) || !Number.isFinite(origin.z) || !Number.isFinite(vel.x) || !Number.isFinite(vel.y) || !Number.isFinite(vel.z)) return null;
      fuse = Number.isFinite(fuse) ? clamp(fuse, 0.05, 6) : 2.0;
      const g = new THREE.Group();
      const body = new THREE.Mesh(GEO_CYL, cMat(0x1a2421, 0.5, 0.45)); body.scale.set(0.07, 0.16, 0.07); body.rotation.x = Math.PI / 2; g.add(body);
      const band = new THREE.Mesh(GEO_CYL, new THREE.MeshBasicMaterial({ color: 0xffa53c, toneMapped: false })); band.scale.set(0.075, 0.035, 0.075); band.rotation.x = Math.PI / 2; g.add(band);
      g.position.copy(origin); G.world.scene.add(g);
      G.projectiles.push({ pos: origin.clone(), vel: vel.clone(), fuse, mesh: g, owner: owner || 'player' });
      if (G.stats) G.stats.grenadesThrown = (G.stats.grenadesThrown || 0) + 1;
    },
    updateProjectiles(dt) {
      for (let i = G.projectiles.length - 1; i >= 0; i--) {
        const g = G.projectiles[i]; g.fuse -= dt;
        if (!g.pos || !Number.isFinite(g.pos.x) || !Number.isFinite(g.pos.y) || !Number.isFinite(g.pos.z) || !Number.isFinite(g.vel.x) || !Number.isFinite(g.vel.y) || !Number.isFinite(g.vel.z) || !Number.isFinite(g.fuse)) {
          if (g.mesh && g.mesh.parent) g.mesh.parent.remove(g.mesh); G.projectiles.splice(i, 1); continue;
        }
        g.vel.y -= 15 * dt;
        const nx = g.pos.x + g.vel.x * dt, nz = g.pos.z + g.vel.z * dt;
        if (BP.collidesAt(nx, nz, g.pos.y - 0.15, 0.3, 0.14, 0.2)) { g.vel.x *= -0.42; g.vel.z *= -0.42; }
        else { g.pos.x = clamp(nx, -47, 47); g.pos.z = clamp(nz, -40, 40); }
        g.pos.y += g.vel.y * dt;
        const fl = BP.floorAt(g.pos.x, g.pos.z, g.pos.y + 0.1, 0.35) + 0.1;
        if (g.pos.y < fl) { g.pos.y = fl; if (g.vel.y < -0.8) { g.vel.y = -g.vel.y * 0.34; AudioSys.impact(0); } else g.vel.y = 0; g.vel.x *= 0.62; g.vel.z *= 0.62; if (Math.abs(g.vel.x) < .25) g.vel.x = 0; if (Math.abs(g.vel.z) < .25) g.vel.z = 0; }
        g.mesh.position.copy(g.pos); g.mesh.rotation.x += dt * 9; g.mesh.rotation.z += dt * 5;
        if (g.fuse <= 0) { this.explodeGrenade(g); G.world.scene.remove(g.mesh); G.projectiles.splice(i, 1); }
      }
    },
    explodeGrenade(g) {
      const pos = g.pos; if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return;
      if (!Number.isFinite(pos.y)) pos.y = 0.25;
      const radius = 6.2, byPlayer = g.owner === 'player';
      FX.explosion({ x: pos.x, y: Math.max(0.25, pos.y), z: pos.z }, radius);
      const sp = AudioSys.spatial(pos); AudioSys.explosion(sp.pan, sp.dist);
      const p = G.player;
      for (const e of [...G.enemies]) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - pos.x, (e.pos.y + (e.def.fly ? 0 : 1.2)) - pos.y, e.pos.z - pos.z);
        if (d > radius) continue;
        let dmg = 150 * (1 - clamp((d - 1.0) / (radius - 1.0), 0, 1)) + 22;
        let los = !BP.lineBlocked(pos.x, pos.y + 0.45, pos.z, e.pos.x, e.pos.y + 1.2, e.pos.z, 0); if (!los) dmg *= 0.35;
        const res = e.takeDamage(dmg, 'chest', { weapon: { name: byPlayer ? '破片手雷' : '敌方爆炸物', pen: byPlayer ? 0.42 : 0.25 }, sourceType: byPlayer ? 'grenade' : 'enemy_grenade', source: p });
        if (res && res.dealt > 0) {
          FX.damageNumber(e.chestPos(), res.dealt, false, res.killed);
          if (res.killed && byPlayer) { p.stats.kills++; p.stats.grenadeKills++; p.stats.damage += res.dealt; }
          else if (res.dealt > 0 && byPlayer) p.stats.damage += res.dealt;
          if (res.killed) BP.uiHitmarker && BP.uiHitmarker(false, true);
        }
      }
      for (const a of G.allies) { if (a.alive && !a.downed && Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) < 5.2) a.takeDamage(28, pos); }
      if (p && !p.dead) { const d = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z); if (d < 4.6) p.takeDamage((1 - d / 4.6) * 36 + 6, pos, { zone: 'body' }); }
      // destroy nearby light cover (chain reaction flavor)
      for (const c of G.world.destructibles) { if (!c.destroyed && Math.hypot((c.minX + c.maxX) / 2 - pos.x, (c.minZ + c.maxZ) / 2 - pos.z) < radius * .55) p.damageCollider(c, 120, { x: (c.minX + c.maxX) / 2, y: c.top * .6, z: (c.minZ + c.maxZ) / 2 }, { x: 0, y: 1, z: 0 }); }
    },
    spawnSmokeAt(pos) {
      const g = new THREE.Group(); const mats = [];
      for (let i = 0; i < 6; i++) {
        const r = rand(1.7, 2.6); const mat = new THREE.MeshBasicMaterial({ color: 0xa9b6b8, transparent: true, opacity: 0.24, depthWrite: false });
        const m = new THREE.Mesh(GEO_SPH, mat); m.scale.set(r, r * 0.82, r * 0.95); m.position.set(rand(-1.5, 1.5), rand(0.6, 2.0), rand(-1.5, 1.5)); g.add(m); mats.push(mat);
      }
      g.position.set(pos.x, 0, pos.z); G.world.scene.add(g);
      const s = { pos: new THREE.Vector3(pos.x, 1.3, pos.z), r: 5.0, life: 13, maxLife: 13, mesh: g, mats, t: 0 };
      G.smokes.push(s); return s;
    },
    updateSmokes(dt) {
      for (let i = G.smokes.length - 1; i >= 0; i--) {
        const s = G.smokes[i]; s.life -= dt; s.t += dt; if (s.mesh) { s.mesh.rotation.y += dt * 0.12; s.mesh.position.y = Math.sin(s.t * .7) * 0.08; }
        const fade = clamp(s.life / 2.2, 0, 1) * clamp((s.maxLife - s.life) / 0.6, 0, 1);
        for (const m of s.mats) m.opacity = 0.24 * fade;
        if (s.life <= 0) { G.world.scene.remove(s.mesh); G.smokes.splice(i, 1); }
      }
    },
    updateRecon(dt) {
      if (G.reconT > 0) {
        G.reconT -= dt; if (this.reconMesh) this.reconMesh.visible = true;
        this.reconScanT -= dt;
        if (this.reconMesh) { const p = G.player; const a = G.runTime * 1.15; this.reconMesh.position.set(p.pos.x + Math.cos(a) * 8, p.pos.y + 5.2 + Math.sin(G.runTime * 2) * .25, p.pos.z + Math.sin(a) * 8); this.reconMesh.rotation.y = -a; for (const r of this.reconMesh.userData.rotors || []) r.rotation.y += dt * 30; }
        if (this.reconScanT <= 0) { this.reconScanT = 0.5; this.revealEnemies(G.player.pos, 28, 1.6, true); }
        if (G.reconT <= 0) { if (this.reconMesh) this.reconMesh.visible = false; BP.toast('侦察无人机返航', 'info', 1400); }
      }
    },
    useSupport(kind) {
      const p = G.player; if (!p || p.dead || !p.supports) return false;
      if ((p.supports[kind] || 0) <= 0) { BP.toast(kind === 'drone' ? '侦察无人机已用尽' : kind === 'smoke' ? '烟雾弹已用尽' : kind === 'turret' ? '哨戒机枪塔已用尽' : '弹药空投已用尽', 'warn'); return false; }
      p.supports[kind]--; p.stats.supportsUsed++; AudioSys.uiBig();
      if (kind === 'drone') {
        G.reconT = 14; this.reconScanT = 0;
        if (!this.reconMesh) {
          const st = STYLES.ally; const m = createDroneMesh({ armor: 0x1d343c, accent: 0x55e1e6, visor: 0x7ef5f8 });
          m.root.scale.setScalar(0.55); m.root.userData.rotors = m.rotors; m.root.visible = false; G.world.scene.add(m.root); this.reconMesh = m.root;
          // make materials transparent-ish for a hologram feel
          m.root.traverse(o => { if (o.isMesh) { o.material = o.material.clone ? o.material.clone() : o.material; o.material.transparent = true; o.material.opacity = 0.78; } });
        }
        this.reconMesh.visible = true; this.revealEnemies(p.pos, 30, 3, true);
        BP.toast('支援：侦察无人机已升空 · 敌军标记 14s', 'good', 2200); BP.radio('指挥中心', '侦察无人机在线，热迹数据回传中。', 2600);
      } else if (kind === 'smoke') {
        const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch); const dx = -Math.sin(p.yaw) * cp, dz = -Math.cos(p.yaw) * cp;
        let px = p.pos.x, pz = p.pos.z; for (let i = 0; i < 14; i++) { px += dx * 1; pz += dz * 1; if (BP.collidesAt(px, pz, 0.2, 1, 0.2, 0.4)) break; }
        this.spawnSmokeAt({ x: px, z: pz });
        BP.toast('支援：战术烟雾已部署', 'good', 2000); BP.radio('指挥中心', '烟雾覆盖，敌方视线受阻。', 2400);
      } else if (kind === 'ammo') {
        for (const slot of ['primary', 'sidearm']) { const w = p.weapons[slot]; w.reserve += Math.ceil(w.s.reserve * 0.6); }
        p.stims = Math.min(4, p.stims + 1);
        BP.toast('支援：弹药空投已签收 · 备弹 +60%', 'good', 2200); BP.radio('指挥中心', '弹药空投完成，补充备弹与一枚刺激剂。', 2600);
      } else if (kind === 'turret') {
        this.deployTurret(p);
      }
      return true;
    },
    deployTurret(p) {
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      let x = p.pos.x + fx * 2.6 + rx * 0.85, z = p.pos.z + fz * 2.6 + rz * 0.85;
      let y = BP.floorAt(x, z, p.pos.y + 0.9, 1.4);
      if (BP.collidesAt(x, z, y + 0.1, 0.42, 0.6, 0.32)) {
        x = p.pos.x + rx * 1.5 + fx * 1.4; z = p.pos.z + rz * 1.5 + fz * 1.4; y = BP.floorAt(x, z, p.pos.y + 0.9, 1.4);
      }
      const g = new THREE.Group();
      const dark = cMat(0x161d21, 0.55, 0.45), armor = cMat(0x33464f, 0.5, 0.42), accent = cMat(0x55dfe6, 0.4, 0.35, 0x2aa5ac, 0.35);
      const glow = new THREE.MeshBasicMaterial({ color: 0x6ef2f5, toneMapped: false });
      part(g, GEO_BOX, dark, 0.16, 0.95, 0.16, 0, 0.48, 0);
      const base = part(g, GEO_CYL, dark, 0.34, 0.09, 0.34, 0, 0.05, 0);
      part(g, GEO_BOX, dark, 0.75, 0.08, 0.09, 0, 0.09, 0.28, 0, 0.5, 0); part(g, GEO_BOX, dark, 0.75, 0.08, 0.09, 0, 0.09, -0.28, 0, -0.5, 0); part(g, GEO_BOX, dark, 0.09, 0.08, 0.72, 0, 0.09, 0);
      const head = new THREE.Group(); head.position.set(0, 1.06, 0); g.add(head);
      part(head, GEO_BOX, armor, 0.36, 0.28, 0.44, 0, 0.1, 0);
      part(head, GEO_BOX, accent, 0.38, 0.05, 0.30, 0, 0.255, -0.02);
      part(head, GEO_BOX, dark, 0.2, 0.2, 0.28, -0.3, 0.06, -0.05);
      part(head, GEO_BOX, dark, 0.2, 0.2, 0.28, 0.3, 0.06, -0.05);
      part(head, GEO_CYL, dark, 0.055, 0.66, 0.055, -0.09, 0.11, 0.5, Math.PI / 2, 0, 0);
      part(head, GEO_CYL, dark, 0.055, 0.66, 0.055, 0.09, 0.11, 0.5, Math.PI / 2, 0, 0);
      part(head, GEO_BOX, accent, 0.22, 0.06, 0.07, 0, 0.11, 0.84);
      part(head, GEO_SPH, glow, 0.06, 0.06, 0.05, 0, 0.27, 0.16);
      g.position.set(x, y, z); G.world.scene.add(g);
      G.turrets = G.turrets || [];
      G.turrets.push({ pos: new THREE.Vector3(x, y, z), group: g, head, yaw: p.yaw, life: 20, maxLife: 20, cd: 0.4, scanT: 0, target: null, shots: 0, spin: 0 });
      FX.sparkBurst({ x, y: y + 0.1, z }, { x: 0, y: 1, z: 0 }, 8, 0x63e5ea, 2.2, 0.03, 6, 0.35);
      BP.toast('支援：哨戒机枪塔已部署 · 自动索敌 20s', 'good', 2200); BP.radio('指挥中心', '哨戒机枪塔上线，区域压制已建立。', 2600);
    },
    updateTurrets(dt) {
      if (!G.turrets || !G.turrets.length) return;
      for (let i = G.turrets.length - 1; i >= 0; i--) {
        const t = G.turrets[i]; t.life -= dt; t.cd -= dt; t.scanT -= dt;
        if (t.life <= 0) {
          FX.sparkBurst({ x: t.pos.x, y: t.pos.y + 0.8, z: t.pos.z }, { x: 0, y: 1, z: 0 }, 10, 0xffb04a, 3, 0.035, 8, 0.3);
          if (t.group.parent) t.group.parent.remove(t.group);
          G.turrets.splice(i, 1); BP.toast('哨戒机枪塔已离线', 'info', 1500); continue;
        }
        if (t.scanT <= 0 || !t.target || !t.target.alive) {
          t.scanT = 0.28; let best = null, bd = 27;
          for (const e of G.enemies) {
            if (!e.alive) continue; const d = Math.hypot(e.pos.x - t.pos.x, e.pos.z - t.pos.z);
            if (d >= bd || Math.abs(e.pos.y - t.pos.y) > 7) continue;
            if (BP.lineBlocked(t.pos.x, t.pos.y + 1.08, t.pos.z, e.pos.x, e.pos.y + (e.def.fly ? 0.05 : 1.25), e.pos.z, 0)) continue;
            bd = d; best = e;
          }
          t.target = best;
        }
        const e = t.target;
        if (e && e.alive) {
          const dx = e.pos.x - t.pos.x, dz = e.pos.z - t.pos.z, desired = Math.atan2(dx, dz);
          t.yaw = angleLerp(t.yaw, desired, 1 - Math.exp(-10 * dt));
          t.head.rotation.y = t.yaw;
          const diff = Math.abs(Math.atan2(Math.sin(desired - t.yaw), Math.cos(desired - t.yaw)));
          if (t.cd <= 0 && diff < 0.22) {
            t.cd = 0.19; t.shots++;
            const mx = t.pos.x + Math.sin(t.yaw) * 0.86, my = t.pos.y + 1.18, mz = t.pos.z + Math.cos(t.yaw) * 0.86;
            const ex = e.pos.x, ey = e.pos.y + (e.def.fly ? 0.05 : 1.25), ez = e.pos.z;
            FX.tracer({ x: mx, y: my, z: mz }, { x: ex, y: ey, z: ez }, 0x72e9ee, 0.055);
            FX.flash({ x: mx, y: my, z: mz }, 14, 0.05, 0x7fe9ef);
            const sp = AudioSys.spatial(t.pos); AudioSys.enemyShot('smg', sp.pan * 0.6, sp.dist);
            const res = e.takeDamage(11, 'chest', { weapon: { name: '哨戒机枪塔', pen: 0.3 }, sourceType: 'ally', source: G.player });
            if (res && res.dealt > 0) FX.sparkBurst({ x: ex, y: ey, z: ez }, { x: 0, y: 1, z: 0 }, 2, 0x8feef2, 2.4, 0.025, 8, 0.2);
          }
        } else { t.spin += dt; t.head.rotation.y = t.yaw + Math.sin(t.spin * 1.4) * 0.5; }
      }
    },
    revealEnemies(pos, radius, sec, silent = false) {
      let n = 0; for (const e of G.enemies) if (e.alive && Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z) <= radius) { e.reveal(sec); n++; }
      return n;
    },
    stunEnemies(pos, radius, sec, bossSec) {
      let n = 0; for (const e of G.enemies) if (e.alive && Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z) <= radius) { e.stun(e.isBoss ? bossSec : sec); if (e.isBoss) e.reveal(5); n++; }
      return n;
    },
    healAllies(amount) { for (const a of G.allies) if (a.alive && !a.downed) { a.hp = Math.min(a.maxHp, a.hp + amount); a.armor = Math.min(50, a.armor + 10); } },
    focusTargetFromAim() {
      const p = G.player; const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch); const dx = -Math.sin(p.yaw) * cp, dy = sp, dz = -Math.cos(p.yaw) * cp;
      let best = null, bestAng = 0.24;
      for (const e of G.enemies) {
        if (!e.alive) continue; const ex = e.pos.x - p.pos.x, ey = e.pos.y + 1.2 - (p.pos.y + p.eyeHeight), ez = e.pos.z - p.pos.z; const d = Math.hypot(ex, ey, ez) || 1;
        const dot = (ex * dx + ey * dy + ez * dz) / d; const ang = Math.acos(clamp(dot, -1, 1)) + 0.01; if (d < 70 && ang < bestAng) { bestAng = ang; best = e; }
      }
      if (best) return best;
      // fallback: nearest visible ish
      let bd = 26; for (const e of G.enemies) { if (!e.alive) continue; const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d < bd) { bd = d; best = e; } }
      return best;
    },
    ensureReconMesh() {
      if (this.reconMesh) { this.reconMesh.visible = true; return; }
      const st = STYLES.ally; const m = createDroneMesh({ armor: 0x1d343c, accent: 0x55e1e6, visor: 0x7ef5f8 });
      m.root.scale.setScalar(0.55); m.root.userData.rotors = m.rotors; m.root.visible = true; G.world.scene.add(m.root); this.reconMesh = m.root;
      m.root.traverse(o => { if (o.isMesh) { o.material = o.material.clone ? o.material.clone() : o.material; o.material.transparent = true; o.material.opacity = 0.78; } });
    },
    startSquadRecon() {
      if (G.jammerActive) { BP.toast('无线电干扰中 · 无人机侦察链路离线（先摧毁干扰站）', 'warn', 2300); AudioSys.dryFire(); return false; }
      this.ensureReconMesh();
      G.reconT = Math.max(G.reconT || 0, 8); this.reconScanT = 0;
      this.revealEnemies(G.player.pos, 36, 3, true);
      if (G.stats) G.stats.reconOrders = (G.stats.reconOrders || 0) + 1;
      return true;
    },
    // v0.16: 班组（火力组）独立指令 — 队长可按 A/B/C/D 组分别下令，与全队指令叠加生效
    issueTeamCommand(team, cmd) {
      const p = G.player; if (!p || p.dead) return false;
      if (!G.playerIsLeader) { BP.toast('只有队长可以下达班组指令 · 你是队员，请执行队长命令', 'warn', 2200); AudioSys.dryFire(); return false; }
      const def = (BP.TEAM_ORDERS || []).find(x => x.id === cmd);
      const t = team | 0;
      if (!def || t < 0 || t > 3) return false;
      const members = G.allies.filter(a => a.team === t && a.alive);
      if (!members.length) { BP.toast(`${(BP.TEAM_NAMES || [])[t] || '该组'} 已无可用队员`, 'warn', 1800); AudioSys.dryFire(); return false; }
      if (p.cp <= 0) { BP.toast('指挥点不足', 'warn'); AudioSys.dryFire(); return false; }
      p.cp--; if (p.stats) p.stats.cpSpent = (p.stats.cpSpent || 0) + 1;
      const focus = (cmd === 'focus' || cmd === 'suppress' || cmd === 'flank') ? this.focusTargetFromAim() : null;
      if (!G.teamOrders) G.teamOrders = {};
      G.teamOrders[t] = cmd;
      const teamName = (BP.TEAM_NAMES && BP.TEAM_NAMES[t]) || ('组' + t);
      for (const a of members) { a.teamOrder = (cmd === 'advance') ? null : cmd; a.setCommand(cmd, focus); }
      if (G.squadTactics) G.squadTactics.formT = 0;
      if (G.stats) G.stats.ordersIssued = (G.stats.ordersIssued || 0) + 1;
      if (this.orderStats) this.orderStats.issued = (this.orderStats.issued || 0) + 1;
      if (G.squadStats) G.squadStats.teamOrders = (G.squadStats.teamOrders || 0) + 1;
      BP.toast(`${teamName}指令：${def.name}${focus ? ' → ' + focus.displayName : ''} · 指挥点 -1`, 'good', 2200);
      BP.radio(`${teamName} 频道`, `${teamName}收到：${def.name}${focus ? '，目标 ' + focus.displayName : ''}！`, 2200);
      AudioSys.uiBig();
      return true;
    },
    // v0.16: 作战计划（连排级指挥方案）
    setPlan(id) {
      const p = G.player; if (!p || p.dead) return false;
      if (!G.playerIsLeader) { BP.toast('作战计划由队长决定 · 你当前是队员模式', 'warn', 2000); AudioSys.dryFire(); return false; }
      const def = (BP.PLANS || []).find(x => x.id === id); if (!def) return false;
      if ((G.squadPlan || 'standard') === id) return true;
      if ((G.planCd || 0) > 0) { BP.toast(`作战计划调整中 · ${Math.ceil(G.planCd)}s`, 'warn', 1700); AudioSys.dryFire(); return false; }
      if (p.cp < def.cost) { BP.toast('指挥点不足', 'warn'); AudioSys.dryFire(); return false; }
      p.cp -= def.cost; if (p.stats) p.stats.cpSpent = (p.stats.cpSpent || 0) + def.cost;
      G.squadPlan = id; G.planCd = 18;
      if (G.stats) G.stats.ordersIssued = (G.stats.ordersIssued || 0) + 1;
      if (G.squadStats) G.squadStats.planChanges = (G.squadStats.planChanges || 0) + 1;
      if (id === 'hammer') {
        G.teamOrders = {};
        for (const a of G.allies) {
          if (!a.alive || a.downed) continue;
          const tcmd = ((a.team | 0) % 2 === 0) ? 'flank' : 'suppress';
          a.teamOrder = tcmd; a.setCommand(tcmd, null); G.teamOrders[a.team] = tcmd;
        }
      } else if (id === 'anvil') {
        G.teamOrders = {};
        for (const a of G.allies) { a.teamOrder = null; if (a.alive && !a.downed) a.setCommand('hold', null); }
        G.command = 'hold';
      } else {
        G.teamOrders = {};
        for (const a of G.allies) a.teamOrder = null;
        if (id === 'ghost') this.startSquadRecon();
      }
      if (G.squadTactics) G.squadTactics.formT = 0;
      BP.toast(`作战计划 → ${def.name} · ${def.desc}${def.cost ? ' · CP -' + def.cost : ''}`, 'good', 3000);
      if (BP.SquadVoice) BP.SquadVoice.feed('指挥席', `作战计划切换为「${def.name}」 — ${def.desc}`);
      BP.radio('小队频道', `作战计划：${def.name}！各组按计划展开。`, 2300);
      AudioSys.uiBig();
      return true;
    },
    // v0.11: command doctrine (ROE / formation / posture)
    setDoctrine(key, val) {
      const d = BP.ensureDoctrine ? BP.ensureDoctrine() : (G.squadDoctrine || (G.squadDoctrine = { roe: 'balanced', formation: 'auto', posture: 'balanced' }));
      const def = BP.doctrineDef ? BP.doctrineDef(key, val) : null;
      if (!def) return false;
      if (d[key] === val) return true;
      d[key] = val;
      if (G.squadTactics) G.squadTactics.formT = 0;
      if (G.squadStats) G.squadStats.doctrineChanges = (G.squadStats.doctrineChanges || 0) + 1;
      const labels = { roe: '交战规则', formation: '队形', posture: '作战姿态' };
      BP.toast(`指挥条令：${labels[key] || key} → ${def.name}`, 'good', 1900);
      if (BP.SquadVoice) BP.SquadVoice.feed('指挥席', `${labels[key] || key}切换为「${def.name}」 — ${def.desc}`);
      AudioSys.ui();
      return true;
    },
    // v0.11: squad combos (cost 2 CP, shared cooldown)
    useCombo(id) {
      const p = G.player; if (!p || p.dead) return false;
      if (!G.playerIsLeader) { BP.toast('协同战术由队长下达 · 你当前是队员模式', 'warn', 2000); AudioSys.dryFire(); return false; }
      const c = (BP.COMBOS || []).find(x => x.id === id); if (!c) return false;
      if (!G.squadComboCd) G.squadComboCd = {};
      if ((G.squadComboCd[id] || 0) > 0) { BP.toast(`${c.name}冷却中 · ${Math.ceil(G.squadComboCd[id])}s`, 'warn', 1700); AudioSys.dryFire(); return false; }
      if (p.cp < c.cost) { BP.toast('指挥点不足', 'warn'); AudioSys.dryFire(); return false; }
      p.cp -= c.cost; p.stats.cpSpent += c.cost; G.squadComboCd[id] = c.cd;
      if (G.stats) G.stats.ordersIssued = (G.stats.ordersIssued || 0) + 1;
      if (this.orderStats) this.orderStats.issued = (this.orderStats.issued || 0) + 1;
      if (G.squadStats) G.squadStats.combos = (G.squadStats.combos || 0) + 1;
      const leadAlly = G.allies.find(a => a.alive && !a.downed && a.persona) || null;
      if (id === 'blitz') {
        const focus = this.focusTargetFromAim();
        if (focus) G.focusTarget = focus;
        G.command = 'focus'; let n = 0;
        for (const a of G.allies) { if (!a.alive || a.downed) continue; a.buffT = Math.max(a.buffT || 0, 7); a.skillCd = Math.min(a.skillCd || 0, 0.5); if (focus) a.target = focus; n++; }
        if (G.squadTactics) G.squadTactics.formT = 0;
        BP.toast(`协同突击：全队 7 秒火力增益${focus ? ' · 集火 ' + focus.displayName : ''} · CP -2`, 'good', 2500);
        const a = G.allies.find(x => x.alive && !x.downed && x.slotId === 'deputy') || leadAlly;
        if (a && BP.SquadVoice) BP.SquadVoice.sayPersona(a, focus ? `协同突击！全部火力压向 ${focus.displayName}！` : '协同突击！压上去，别给他们喘气的机会！', 2300);
        else BP.radio('小队频道', '协同突击！压上去！', 2200);
      } else if (id === 'bulwark') {
        for (const a of G.allies) { if (!a.alive || a.downed) continue; a.armor = Math.min(100, a.armor + 25); a.buffT = Math.max(a.buffT || 0, 6); }
        G.command = 'hold'; for (const a of G.allies) if (a.setCommand) a.setCommand('hold', null);
        BP.toast('铁壁防线：全队护甲 +25 · 转入固守 6 秒 · CP -2', 'good', 2500);
        const a = G.allies.find(x => x.alive && !x.downed && x.slotId === 'heavy') || leadAlly;
        if (a && BP.SquadVoice) BP.SquadVoice.sayPersona(a, '铁壁防线！找掩体，交叉火力，一个都别放过来！', 2300);
        else BP.radio('小队频道 · 重武器手', '铁壁防线！找掩体，交叉火力！', 2300);
      } else if (id === 'triage') {
        let n = 0;
        for (const a of G.allies) { if (!a.alive) continue; if (a.downed) { a.downT = Math.max(0, a.downT - 5); } else { a.hp = Math.min(a.maxHp, a.hp + 22); n++; } }
        p.hp = Math.min(p.maxHp, p.hp + 15);
        G.compliance = Math.min(100, (G.compliance || 100) + 3);
        BP.toast(`战地急救：队友恢复 22 HP（${n} 人）· 倒地队友恢复加速 · CP -2`, 'good', 2500);
        const a = G.allies.find(x => x.alive && !x.downed && x.slotId === 'medic') || leadAlly;
        if (a && BP.SquadVoice) BP.SquadVoice.sayPersona(a, '战地急救，所有人检查伤口，别硬撑！', 2300);
        else BP.radio('小队频道 · 卫生员', '战地急救，所有人检查伤口！', 2300);
      } else if (id === 'swarm') {
        const op = G.allies.find(a => a.alive && !a.downed && a.roleId === 'drone') || (G.playerRoleId === 'drone' && !p.dead ? p : null);
        if (!op) { p.cp += c.cost; G.squadComboCd[id] = 0; BP.toast('无人机操控手倒地 · 无法执行蜂群突击', 'warn', 2000); AudioSys.dryFire(); return false; }
        const focus = this.focusTargetFromAim();
        if (focus) G.focusTarget = focus;
        let tx, ty, tz;
        if (focus) { tx = focus.pos.x; ty = focus.pos.y + (focus.def.fly ? 0.2 : 1.0); tz = focus.pos.z; }
        else { const cp0 = Math.cos(p.pitch), sp0 = Math.sin(p.pitch); tx = p.pos.x - Math.sin(p.yaw) * cp0 * 30; tz = p.pos.z - Math.cos(p.yaw) * cp0 * 30; ty = Math.max(1.2, p.pos.y + sp0 * 30 + 0.8); }
        let dx = tx - op.pos.x, dy = ty - (op.pos.y + 1.8), dz = tz - op.pos.z; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
        const n = this.launchSwarm({ x: op.pos.x, y: op.pos.y + 1.8, z: op.pos.z }, { x: dx, y: 0, z: dz }, 5, 'player', { dmg: 52, radius: 2.8, pen: 0.6, speed: 13.5, weapon: { name: '无人机操控手 · 蜂群巡飞弹' } });
        if (G.squadStats) G.squadStats.droneStrikes = (G.squadStats.droneStrikes || 0) + 1;
        BP.toast(`蜂群突击：巡飞弹 ×${n}${focus ? ' → ' + focus.displayName : ''} · CP -2`, 'good', 2500);
        if (BP.SquadVoice && op && op.persona) BP.SquadVoice.sayPersona(op, '蜂群升空！五架巡飞弹，全部压到目标头上！', 2300);
        else BP.radio('小队频道 · 无人机操控手', '蜂群升空！五架巡飞弹，全部压到目标头上！', 2300);
      } else if (id === 'medevac') {
        const downed = G.allies.filter(a => a.alive && a.downed).sort((a, b) => (b.isCommander ? 1 : 0) - (a.isCommander ? 1 : 0) || (b.persona ? 1 : 0) - (a.persona ? 1 : 0));
        const who = downed[0];
        if (!who) { p.cp += c.cost; G.squadComboCd[id] = 0; BP.toast('没有需要后送的倒地队友', 'info', 1800); return false; }
        who.revive();
        BP.toast(`火线后送：${who.callsign || who.name} 已重新投入战斗（65% 生命）· CP -3`, 'good', 2600);
        BP.radio('小队频道 · 卫生员', `后送通道已打开，${who.callsign || who.name} 归队！`, 2300);
        if (G.squadStats) G.squadStats.medevac = (G.squadStats.medevac || 0) + 1;
      }
      AudioSys.uiBig();
      if (BP.SquadVoice) BP.SquadVoice._lastCmd = G.runTime || 0;
      return true;
    },
    // v0.11: OVERSEER FRAGO directive system
    directiveValue(metric) {
      const a = (G.stats && G.stats[metric]) || 0;
      const b = (G.squadStats && G.squadStats[metric]) || 0;
      return Math.max(a, b);
    },
    assignHqDirective(stageIndex) {
      const defs = BP.DIRECTIVES || []; if (!defs.length) return;
      const idx0 = ((G.missionDef && G.missionDef.id ? G.missionDef.id.length : 3) + (stageIndex || 0) * 2 + (G.hqDirectiveCount || 0)) % defs.length;
      let d = defs[idx0];
      if (G.hqDirective && G.hqDirective.id === d.id && defs.length > 1) d = defs[(idx0 + 1) % defs.length];
      G.hqDirective = { id: d.id, title: d.title, desc: d.desc, metric: d.metric, target: d.target, baseline: this.directiveValue(d.metric), progress: 0, done: false, issuedAt: G.runTime || 0, reward: d.reward };
      BP.toast(`OVERSEER 指令：${d.title} · ${d.desc}`, 'objective', 2700);
      if (BP.SquadVoice) BP.SquadVoice.feed('OVERSEER · 上级指挥', `指令：${d.title} — ${d.desc}（奖励 ${d.reward}）`);
    },
    updateHqDirective(dt) {
      const d = G.hqDirective; if (!d || d.done) return;
      const cur = Math.max(0, this.directiveValue(d.metric) - d.baseline);
      d.progress = clamp(cur / Math.max(1, d.target), 0, 1);
      if (cur >= d.target) {
        d.done = true; d.progress = 1; G.hqDirectiveCount = (G.hqDirectiveCount || 0) + 1;
        if (G.stats) G.stats.hqDirectives = (G.stats.hqDirectives || 0) + 1;
        const p = G.player; if (p && !p.dead) p.cp = Math.min(p.maxCp, p.cp + 1);
        G.compliance = Math.min(100, (G.compliance || 100) + 5);
        BP.toast(`OVERSEER 指令完成：${d.title} · ${d.reward} / 服从度 +5`, 'good', 3000);
        const c = BP.COMMANDER; BP.radio(c ? `${c.callsign} · 上级指挥官` : 'OVERSEER', `干得漂亮，「${d.title}」已确认。保持节奏，继续执行。`, 2700);
        if (BP.SquadVoice) BP.SquadVoice.feed('OVERSEER · 上级指挥', `指令完成：${d.title} · ${d.reward} / 服从度 +5`);
        AudioSys.objective();
      }
    },
    // v0.17: 设伏待击状态机 — hold fire, spring the trap when enemies close inside 19 m
    updateAmbush(dt) {
      const A = G.ambush; if (!A || !A.armed) return;
      A.t -= dt;
      if (!A.triggered) {
        const p = G.player; if (!p) { G.ambush = null; return; }
        let near = null, nd = 19.5;
        for (const e of G.enemies) {
          if (!e.alive || e.def.fly || e.isHeli || e.isJet || e.isUCAV || e.isKamikaze) continue;
          const dp = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (dp > 64) continue;
          let dmin = dp;
          for (const a of G.allies) { if (!a.alive || a.downed) continue; const d = Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z); if (d < dmin) dmin = d; }
          if (dmin < nd) { nd = dmin; near = e; }
        }
        if (near) {
          A.triggered = true; A.target = near; A.t = 4.8;
          G.focusTarget = near; G.command = 'focus'; G.teamOrders = {};
          for (const a of G.allies) {
            a.ambushWait = false; if (!a.alive || a.downed) continue;
            a.teamOrder = null; a.buffT = Math.max(a.buffT || 0, 4.8); a.ambushDamageT = 4.8;
            if (a.setCommand) a.setCommand('focus', near); a.target = near;
          }
          for (const e of G.enemies) if (e.alive && Math.hypot(e.pos.x - near.pos.x, e.pos.z - near.pos.z) < 16) e.suppressed = Math.max(e.suppressed || 0, 0.55);
          if (G.squadStats) G.squadStats.ambushTriggers = (G.squadStats.ambushTriggers || 0) + 1;
          BP.toast(`设伏触发！全队首轮齐射 → ${near.displayName} · 伤害 +50%`, 'good', 2400);
          const a0 = G.allies.find(x => x.alive && !x.downed && x.persona);
          if (a0 && BP.SquadVoice) BP.SquadVoice.sayPersona(a0, '打！全体开火，别让他们散开！', 2200); else BP.radio('小队频道', '伏击得手！集中火力！', 2200);
          AudioSys.uiBig();
        }
      }
      if (A.t <= 0) {
        for (const a of G.allies) a.ambushWait = false;
        if (!A.triggered) BP.radio('小队频道', '伏击圈未遇敌，解除潜伏。', 1900);
        G.ambush = null;
      }
    },
    issueTacticalOrder(cmd) {
      const p = G.player; if (!p || p.dead) return false;
      if (!G.playerIsLeader) { BP.toast('你是小队队员 · 接受队长指挥：按 X 查看并执行队长命令，按 Z 使用岗位技能', 'warn', 2600); AudioSys.dryFire(); return false; }
      const def = (BP.TACTICAL_ORDERS || []).find(x => x.id === cmd); if (!def) return false;
      if (!G.commandCd) G.commandCd = {};
      const cdNow = G.commandCd[cmd] || 0;
      if (cdNow > 0.05) { BP.toast(`${def.name}冷却中 · ${Math.ceil(cdNow)}s`, 'warn', 1700); AudioSys.dryFire(); return false; }
      if (p.cp < def.cost) { BP.toast('指挥点不足', 'warn'); AudioSys.dryFire(); return false; }
      const fwdX = -Math.sin(p.yaw), fwdZ = -Math.cos(p.yaw), rX = Math.cos(p.yaw), rZ = -Math.sin(p.yaw);
      let target = null;
      if (cmd === 'decap') {
        let bs = -1e9;
        for (const e of G.enemies) {
          if (!e.alive || e.isBoat) continue;
          const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d > 85) continue;
          let sc = 85 - d;
          const nm = `${e.def.name || ''} ${e.displayName || ''} ${e.def.key || ''} ${e.role || ''} ${e.tag || ''}`;
          if (e.isBoss) sc += 95; if (e.isVehicle) sc += 32; if (e.elite) sc += 30;
          if (/指挥|官|头目|首领|典狱长|重武器|机枪|狙击|反装甲|精英|commander|officer|leader|boss|heavy|sniper|marksman|jager|warden|hvt/i.test(nm)) sc += 58;
          if (G.focusTarget === e) sc += 28;
          if (e.def.fly) sc -= 26;
          if (sc > bs) { bs = sc; target = e; }
        }
        if (!target) { BP.toast('附近没有可斩首的高价值目标', 'warn', 1900); AudioSys.dryFire(); return false; }
      }
      p.cp -= def.cost; if (p.stats) p.stats.cpSpent = (p.stats.cpSpent || 0) + def.cost;
      G.commandCd[cmd] = def.cd;
      G.stats.ordersIssued = (G.stats.ordersIssued || 0) + 1;
      if (this.orderStats) this.orderStats.issued = (this.orderStats.issued || 0) + 1;
      if (G.squadStats) G.squadStats.tacticalOrders = (G.squadStats.tacticalOrders || 0) + 1;
      const aLead = G.allies.find(a => a.alive && !a.downed && a.persona) || G.allies.find(a => a.alive && !a.downed);
      if (cmd === 'smoke') {
        let cx = p.pos.x + fwdX * 17, cz = p.pos.z + fwdZ * 17;
        if (BP.clampLand) { const cl = BP.clampLand(cx, cz, p.pos.x, p.pos.z); cx = cl.x; cz = cl.z; }
        this.spawnSmokeAt({ x: cx, z: cz });
        this.spawnSmokeAt({ x: cx + rX * 4.2, z: cz + rZ * 4.2 });
        this.spawnSmokeAt({ x: cx - rX * 4.2, z: cz - rZ * 4.2 });
        BP.toast(`小队指令：烟雾掩护 · 前方 17 米烟幕走廊（13 秒）· CP -${def.cost}`, 'good', 2400);
        const a = G.allies.find(x => x.alive && !x.downed && (x.roleId === 'breacher' || x.roleId === 'assault' || x.slotId === 'grenadier')) || aLead;
        if (a && BP.SquadVoice && a.persona) BP.SquadVoice.sayPersona(a, '烟幕出手！借着烟往前压，别停！', 2200);
        else BP.radio('小队频道 · 爆破手', '烟幕出手！借烟推进！', 2200);
      } else if (cmd === 'fortify') {
        G.fortifyT = 12; G.command = 'hold'; G.teamOrders = {};
        p.armor = Math.min(100, p.armor + 12);
        for (const a of G.allies) { a.teamOrder = null; if (!a.alive || a.downed) continue; a.armor = Math.min(100, a.armor + 20); a.setCommand('hold', null); }
        if (G.squadTactics) G.squadTactics.formT = 0;
        BP.toast(`小队指令：掘壕固守 · 全队护甲 +20 · 12 秒减伤 25% · CP -${def.cost}`, 'good', 2500);
        const a = G.allies.find(x => x.alive && !x.downed && (x.roleId === 'heavy' || x.slotId === 'support')) || aLead;
        if (a && BP.SquadVoice && a.persona) BP.SquadVoice.sayPersona(a, '就地掘壕！架好枪，放近了打！', 2200);
        else BP.radio('小队频道 · 重武器手', '就地掘壕！放近了打！', 2200);
      } else if (cmd === 'decap') {
        G.decapTarget = target; G.decapT = 9; G.focusTarget = target; G.command = 'focus'; G.teamOrders = {};
        for (const a of G.allies) { a.teamOrder = null; if (!a.alive || a.downed) continue; a.buffT = Math.max(a.buffT || 0, 9); a.setCommand('focus', target); a.target = target; }
        if (G.squadTactics) G.squadTactics.formT = 0;
        if (G.squadStats) G.squadStats.decapOrders = (G.squadStats.decapOrders || 0) + 1;
        BP.toast(`小队指令：斩首指令 → ${target.displayName} · 全队集火 9 秒 · 伤害 +25% · CP -${def.cost}`, 'good', 2800);
        const a = G.allies.find(x => x.alive && !x.downed && (x.roleId === 'marksman' || x.slotId === 'marksman')) || aLead;
        if (a && BP.SquadVoice && a.persona) BP.SquadVoice.sayPersona(a, `目标锁定：${target.displayName}！一枪解决，别拖泥带水！`, 2400);
        else BP.radio('小队频道 · 精确射手', `斩首目标：${target.displayName}！`, 2400);
      } else if (cmd === 'ambush') {
        G.command = 'hold'; G.teamOrders = {}; G.ambush = { t: 12, armed: true, triggered: false, target: null };
        for (const a of G.allies) { a.ambushWait = true; a.teamOrder = null; if (a.alive && !a.downed) a.setCommand('hold', null); }
        if (G.squadTactics) G.squadTactics.formT = 0;
        if (G.squadStats) G.squadStats.ambushOrders = (G.squadStats.ambushOrders || 0) + 1;
        BP.toast(`小队指令：设伏待击 · 全队隐蔽，敌军进入 19 米后齐射（12 秒）· CP -${def.cost}`, 'good', 2600);
        if (aLead && BP.SquadVoice && aLead.persona) BP.SquadVoice.sayPersona(aLead, '全体隐蔽，停止射击……等他们走进伏击圈再打！', 2500);
        else BP.radio('小队频道', '全体隐蔽，等敌人进伏击圈！', 2400);
      }
      AudioSys.uiBig(); return true;
    },
    issueCommand(cmd) {
      const p = G.player; if (!p || p.dead) return false;
      if (!G.playerIsLeader) {
        BP.toast('你是小队队员 · 接受队长指挥：按 X 查看并执行队长命令，按 Z 使用岗位技能', 'warn', 2600); AudioSys.dryFire(); return false;
      }
      if (typeof cmd === 'string' && BP.TACTICAL_ORDERS && BP.TACTICAL_ORDERS.some(d => d.id === cmd)) return this.issueTacticalOrder(cmd);
      if (cmd === 'drone') {
        if (G.jammerActive) { BP.toast('无线电干扰中 · 无人机打击链路离线（先摧毁村东干扰站）', 'warn', 2400); AudioSys.dryFire(); return false; }
        let op = G.allies.find(a => a.alive && !a.downed && a.roleId === 'drone');
        if (!op && G.playerRoleId === 'drone' && !p.dead) op = p;
        if (!op) { BP.toast('无人机操控手倒地 · 无法执行打击指令', 'warn', 2000); AudioSys.dryFire(); return false; }
        if ((this.droneStrikeCd || 0) > 0) { BP.toast(`无人机操控手装填中 · ${Math.ceil(this.droneStrikeCd)}s`, 'warn', 1800); AudioSys.dryFire(); return false; }
        if (p.cp <= 0) { BP.toast('指挥点不足', 'warn'); AudioSys.dryFire(); return false; }
        p.cp--; p.stats.cpSpent++;
        let target = this.focusTargetFromAim();
        if (!target) { let bd = 54; for (const e of G.enemies) { if (!e.alive) continue; const d = Math.hypot(e.pos.x - op.pos.x, e.pos.z - op.pos.z); if (d < bd && d > 4) { bd = d; target = e; } } }
        let tx, ty, tz;
        if (target) { tx = target.pos.x; ty = target.pos.y + (target.def.fly ? 0.2 : 1.0); tz = target.pos.z; }
        else { const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch); tx = p.pos.x - Math.sin(p.yaw) * cp * 24; tz = p.pos.z - Math.cos(p.yaw) * cp * 24; ty = p.pos.y + sp * 24 + 0.6; }
        let dx = tx - op.pos.x, dy = ty - (op.pos.y + 1.8), dz = tz - op.pos.z; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
        const n = this.launchSwarm({ x: op.pos.x, y: op.pos.y + 1.8, z: op.pos.z }, { x: dx, y: 0, z: dz }, 3, 'player', { dmg: 54, radius: 2.7, pen: 0.55, speed: 13.5, weapon: { name: '无人机操控手 · 巡飞弹' } });
        this.droneStrikeCd = 12; G.stats.droneStrikes = (G.stats.droneStrikes || 0) + 1; G.stats.ordersIssued = (G.stats.ordersIssued || 0) + 1; if (this.orderStats) this.orderStats.issued = (this.orderStats.issued || 0) + 1; if (G.squadStats) G.squadStats.droneStrikes = (G.squadStats.droneStrikes || 0) + 1;
        BP.toast(`无人机打击：巡飞弹 ×${n}${target ? ' → ' + target.displayName : ''} · 指挥点 -1`, 'good', 2400);
        BP.radio('小队频道 · 无人机操控手', '巡飞弹升空，目标锁定，注意爆焰！', 2400);
        if (BP.SquadVoice) { BP.SquadVoice.feed('A组 · 蜂眼', '巡飞弹升空，目标锁定，注意爆焰！'); const oa = G.allies.find(a => a.alive && !a.downed && a.persona && a.slotId !== 'drone'); if (oa) BP.SquadVoice.feed(BP.SquadVoice.speaker(oa), BP.SquadVoice.pickVoiceLine(oa, 'ack')); }
        AudioSys.uiBig(); return true;
      }
      if (!['advance', 'hold', 'focus', 'suppress', 'retreat', 'flank', 'recon'].includes(cmd)) return false;
      if (p.cp <= 0) { BP.toast('指挥点不足', 'warn'); AudioSys.dryFire(); return false; }
      if (cmd === 'recon' && !this.startSquadRecon()) return false;
      p.cp--; p.stats.cpSpent++; G.command = cmd; G.stats.ordersIssued = (G.stats.ordersIssued || 0) + 1; if (this.orderStats) this.orderStats.issued = (this.orderStats.issued || 0) + 1;
      const focus = (cmd === 'focus' || cmd === 'suppress' || cmd === 'flank') ? this.focusTargetFromAim() : null; G.focusTarget = focus;
      G.teamOrders = {};
      for (const a of G.allies) { a.teamOrder = null; a.setCommand(cmd, focus); }
      if (G.squadTactics) G.squadTactics.formT = 0;
      const labels = { advance: '推进', hold: '固守', focus: '集火', suppress: '压制', retreat: '撤退', flank: '包抄', recon: '侦察' };
      BP.toast(`小队指令：${labels[cmd]}${focus ? ' → ' + focus.displayName : ''} · 指挥点 -1`, 'good', 2100);
      if (BP.SquadVoice) BP.SquadVoice.onCommand(cmd, focus);
      else BP.radio('小队频道', `收到，${labels[cmd]}${cmd === 'focus' && focus ? '，目标 ' + focus.displayName : ''}。`, 2200);
      AudioSys.uiBig(); return true;
    },
    supportCostText(kind) { return kind === 'drone' ? '侦察 14s' : kind === 'smoke' ? '烟雾 13s' : kind === 'turret' ? '哨戒 20s' : '备弹 +60%'; }
  };

  BP.ENEMY_TYPES = ENEMY_TYPES; BP.Enemy = Enemy; BP.Ally = Ally; BP.Director = Director; BP.SquadTactics = SquadTactics; BP.SQUAD_ROLES = SQUAD_ROLES; BP.createHumanoid = createHumanoid; BP.createDroneMesh = createDroneMesh; BP.smokeBlocks = smokeBlocks;
  BP.createTankMesh = createTankMesh; BP.createHeliMesh = createHeliMesh; BP.createJetMesh = createJetMesh; BP.createBoatMesh = createBoatMesh; window.Director = Director;
})();