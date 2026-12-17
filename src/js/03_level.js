/* ==========================================================================
   03_level.js  Renderer, procedural Port Azure world, navigation, cover points
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { THREE, clamp, rand, randInt, G } = BP;

  // --------------------------------------------------------------------------
  // Renderer and camera
  // --------------------------------------------------------------------------
  function initRender() {
    const canvas = document.getElementById('gl');
    G.canvas = canvas;
    const antialias = !!(G.settings && G.settings.quality === 'high');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance', alpha: false, stencil: false, depth: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.autoClear = true;
    G.renderer = renderer;
    const camera = new THREE.PerspectiveCamera(88, window.innerWidth / window.innerHeight, 0.06, 420);
    camera.rotation.order = 'YXZ';
    G.camera = camera;
    window.addEventListener('resize', onResize);
    return renderer;
  }
  function onResize() {
    if (!G.renderer) return;
    G.renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (G.camera && G.sceneKind === 'world') { G.camera.aspect = window.innerWidth / window.innerHeight; G.camera.updateProjectionMatrix(); }
    if (G.showCamera) { G.showCamera.aspect = window.innerWidth / window.innerHeight; G.showCamera.updateProjectionMatrix(); }
    if (BP.onResizeUI) BP.onResizeUI();
  }

  // --------------------------------------------------------------------------
  // Procedural canvas textures
  // --------------------------------------------------------------------------
  function ctex(w, h, draw, repX = 1, repY = 1) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); draw(x, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repY); t.anisotropy = 2;
    return t;
  }
  const TEX = {};
  function buildTextures() {
    TEX.asphalt = ctex(256, 256, (x, w, h) => {
      x.fillStyle = '#232b2f'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const g = randInt(28, 62); x.fillStyle = `rgba(${g},${g + 5},${g + 7},${rand(.12, .4)})`;
        const s = rand(1, 3.5); x.fillRect(rand(w), rand(h), s, s);
      }
      for (let i = 0; i < 10; i++) {
        x.strokeStyle = `rgba(8,12,14,${rand(.16, .35)})`; x.lineWidth = rand(1, 4);
        x.beginPath(); let px = rand(w), py = rand(h); x.moveTo(px, py);
        for (let j = 0; j < 4; j++) { px += rand(-40, 40); py += rand(-40, 40); x.lineTo(px, py); } x.stroke();
      }
      // faint lane paint
      x.strokeStyle = 'rgba(210,170,55,.16)'; x.lineWidth = 5; x.setLineDash([26, 22]);
      x.beginPath(); x.moveTo(0, 128); x.lineTo(w, 128); x.stroke(); x.setLineDash([]);
    }, 26, 22);
    TEX.groundSide = ctex(128, 128, (x, w, h) => {
      x.fillStyle = '#13191c'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#1d2529'; x.fillRect(0, 0, w, 28);
      for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${rand(.02, .06)})`; x.fillRect(rand(w), rand(h), rand(2, 8), rand(2, 18)); }
    }, 16, 1);
    TEX.concrete = ctex(256, 256, (x, w, h) => {
      x.fillStyle = '#748087'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) { const v = randInt(70, 150); x.fillStyle = `rgba(${v},${v + 5},${v + 8},${rand(.08, .3)})`; x.fillRect(rand(w), rand(h), rand(1, 5), rand(1, 5)); }
      x.strokeStyle = 'rgba(25,34,38,.42)'; x.lineWidth = 2;
      x.strokeRect(1, 1, w / 2 - 2, h / 2 - 2); x.strokeRect(w / 2, 1, w / 2 - 2, h / 2 - 2); x.strokeRect(1, h / 2, w / 2 - 2, h / 2 - 2); x.strokeRect(w / 2, h / 2, w / 2 - 2, h / 2 - 2);
      for (let i = 0; i < 7; i++) { x.fillStyle = `rgba(22,28,30,${rand(.08, .2)})`; x.fillRect(rand(w), rand(h), rand(4, 12), rand(25, 90)); }
      x.fillStyle = 'rgba(200,215,220,.12)'; x.fillRect(0, 0, w, 2); x.fillRect(0, 0, 2, h);
    }, 2, 2);
    TEX.roof = ctex(128, 128, (x, w, h) => {
      x.fillStyle = '#1e282d'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(90,110,118,${rand(.03, .12)})`; x.fillRect(rand(w), rand(h), rand(1, 5), rand(1, 5)); }
      x.strokeStyle = 'rgba(8,12,14,.7)'; x.lineWidth = 3; for (let i = 0; i <= w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    }, 8, 8);
    TEX.hazard = ctex(128, 64, (x, w, h) => {
      x.fillStyle = '#d39a25'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#15191b';
      for (let i = -h; i < w + h; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 16, 0); x.lineTo(i + 16 + h, h); x.lineTo(i + h, h); x.closePath(); x.fill(); }
      x.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 100; i++) x.fillRect(rand(w), rand(h), rand(1, 7), rand(1, 3));
    }, 2, 1);
    TEX.metal = ctex(128, 128, (x, w, h) => {
      x.fillStyle = '#39464d'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 150; i++) { x.fillStyle = `rgba(210,230,235,${rand(.015, .05)})`; x.fillRect(rand(-20, w), rand(h), rand(10, 45), 1); }
      x.strokeStyle = 'rgba(7,11,13,.55)'; x.lineWidth = 2; x.strokeRect(2, 2, w - 4, h - 4); x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke();
      x.fillStyle = 'rgba(215,230,235,.35)'; [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]].forEach(([a, b]) => x.fillRect(a - 1.5, b - 1.5, 3, 3));
    }, 2, 2);
    TEX.wood = ctex(128, 128, (x, w, h) => {
      x.fillStyle = '#745439'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#6a4b32' : '#806042'; x.fillRect(0, i * 15, w, 13); x.fillStyle = 'rgba(20,14,10,.45)'; x.fillRect(0, i * 15 + 13, w, 2); }
      for (let i = 0; i < 80; i++) { x.fillStyle = `rgba(35,22,12,${rand(.05, .2)})`; x.fillRect(rand(w), rand(h), rand(4, 24), 1); }
      x.strokeStyle = 'rgba(30,22,16,.8)'; x.lineWidth = 9; x.strokeRect(0, 0, w, h); x.beginPath(); x.moveTo(0, 0); x.lineTo(w, h); x.stroke();
    }, 1, 1);
    TEX.water = ctex(256, 256, (x, w, h) => {
      x.fillStyle = '#06151d'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 130; i++) { x.strokeStyle = `rgba(70,130,145,${rand(.04, .16)})`; x.lineWidth = rand(.6, 2); x.beginPath(); const yy = rand(h); x.moveTo(rand(-30, w), yy); x.bezierCurveTo(w * .3, yy + rand(-5, 5), w * .6, yy + rand(-5, 5), w + 30, yy + rand(-3, 3)); x.stroke(); }
    }, 16, 16);
    TEX.stripes = null;
  }
  const containerMats = {};
  function containerMat(hex, code) {
    const key = hex + code;
    if (containerMats[key]) return containerMats[key];
    const tex = ctex(256, 128, (x, w, h) => {
      const col = '#' + hex.toString(16).padStart(6, '0');
      x.fillStyle = col; x.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 9) {
        x.fillStyle = i % 18 === 0 ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.2)'; x.fillRect(i, 0, 4, h);
        x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(i + 6, 0, 2, h);
      }
      for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(35,20,10,${rand(.04, .18)})`; x.fillRect(rand(w), rand(h), rand(2, 8), rand(10, 45)); }
      x.strokeStyle = 'rgba(8,12,14,.75)'; x.lineWidth = 9; x.strokeRect(0, 0, w, h);
      x.fillStyle = 'rgba(225,225,210,.7)'; x.font = 'bold 17px monospace'; x.fillText('AZU ' + code, 16, 29);
      x.font = '10px monospace'; x.fillStyle = 'rgba(225,225,210,.45)'; x.fillText('PORT AZURE // 22G1', 16, 45);
    }, 1, 1);
    const side = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.7, metalness: 0.35 });
    const top = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75, metalness: 0.3 });
    const arr = [side, side, top, top, side, side];
    containerMats[key] = arr; return arr;
  }
  function signTexture(text, sub = '', color = '#f0ad2f', bg = '#0c1215') {
    const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 512, 160);
    x.strokeStyle = color; x.lineWidth = 6; x.strokeRect(8, 8, 496, 144);
    x.fillStyle = color; x.fillRect(24, 24, 10, 112);
    x.font = '900 58px "Arial Narrow", Impact, sans-serif'; x.textBaseline = 'middle'; x.fillText(text, 50, sub ? 68 : 82);
    if (sub) { x.font = '700 21px monospace'; x.fillStyle = 'rgba(220,232,236,.72)'; x.fillText(sub, 52, 116); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
    return t;
  }
  function addSign(scene, text, sub, color, bg, x, y, z, w, h, ry = 0) {
    const mat = new THREE.MeshBasicMaterial({ map: signTexture(text, sub, color, bg), toneMapped: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
  }
  function groundDecalTex(kind) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
    x.clearRect(0, 0, 256, 256);
    if (kind === 'H') {
      x.strokeStyle = 'rgba(240,176,48,.85)'; x.lineWidth = 12; x.beginPath(); x.arc(128, 128, 104, 0, Math.PI * 2); x.stroke();
      x.fillStyle = 'rgba(225,235,238,.8)'; x.font = '900 150px Arial Narrow, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', 128, 138);
      x.fillStyle = 'rgba(240,176,48,.6)'; [[38, 38], [206, 38], [38, 206], [206, 206]].forEach(([a, b]) => x.fillRect(a, b, 14, 14));
    } else if (kind === 'zone') {
      x.strokeStyle = 'rgba(78,221,228,.8)'; x.lineWidth = 8; x.setLineDash([20, 12]); x.beginPath(); x.arc(128, 128, 100, 0, Math.PI * 2); x.stroke(); x.setLineDash([]);
      x.strokeStyle = 'rgba(78,221,228,.4)'; x.lineWidth = 4; x.beginPath(); x.arc(128, 128, 76, 0, Math.PI * 2); x.stroke();
    } else {
      x.fillStyle = 'rgba(5,8,10,.5)'; x.beginPath(); x.ellipse(128, 128, 110, 86, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(240,170,40,.35)'; x.lineWidth = 5; x.setLineDash([16, 14]); x.beginPath(); x.ellipse(128, 128, 100, 76, 0, 0, Math.PI * 2); x.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  // --------------------------------------------------------------------------
  // World builder
  // --------------------------------------------------------------------------
  // ==========================================================================
  // v6: JUNGLE ISLAND (east of Port Azure) — landing beach, outpost, helipad, LZ
  // ==========================================================================
  const ISLAND = {
    x: 122, z: 76, rx: 27.2, rz: 22.2, vx: 29.5, vz: 24.5,
    landing: { x: 99.2, z: 72.2 }, outpost: { x: 114.6, z: 64.5 },
    pad: { x: 128, z: 76 }, lz: { x: 121.5, z: 89.5 },
    ieds: [[103.6, 73.0], [108.6, 66.9], [110.4, 70.8], [118.6, 70.6], [125.8, 71.2], [129.0, 80.8], [124.6, 86.8]]
  };
  function onLandXZ(x, z) {
    // harbor apron (ground slab reaches x=49.0) + east pier deck + jungle island ellipse
    if (x >= -47.4 && x <= 49.0 && z >= -40.2 && z <= 40.2) {
      // east quay wall blocks everything except the pier gate (z 13.7..20.3) past x=47.2
      if (x > 47.2 && (z < 13.7 || z > 20.3)) return false;
      return true;
    }
    if (x >= 48.5 && x <= 62.5 && z >= 13.9 && z <= 20.1) return true;
    const dx = (x - ISLAND.x) / ISLAND.rx, dz = (z - ISLAND.z) / ISLAND.rz;
    return dx * dx + dz * dz <= 1.0;
  }

  function buildJungleIsland(world) {
    const scene = world.scene, M = world.M, IS = ISLAND;
    const decor = (...a) => world.decor(...a);
    const jm = (color, rough = 0.96, metal = 0.02) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    const sandMat = jm(0x6b6448, 0.98), grassMat = jm(0x1e3a27, 0.97), mudMat = jm(0x2d2a1c, 0.9, 0.05);
    const trunkMat = jm(0x3b2b1e, 0.94), leafMat = jm(0x153323, 0.93), leafMat2 = jm(0x244c2f, 0.93);
    const rockMat = jm(0x3c4642, 0.95), roofMat = jm(0x4a3724, 0.92), tarpMat = jm(0x2d4632, 0.9);
    const disc = (mat, x, y, z, rx, rz, h, seg = 40) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, h, seg), mat);
      m.scale.set(rx, 1, rz); m.position.set(x, y, z); m.receiveShadow = false; m.castShadow = false; scene.add(m); return m;
    };
    // base island: sand rim (top y=0.0) + grass plateau (top y=0.02)
    disc(sandMat, IS.x, -0.46, IS.z, IS.vx, IS.vz, 0.92, 48);
    disc(grassMat, IS.x, -0.43, IS.z, 26.5, 21.5, 0.90, 44);
    // winding mud trail from the beach through the outpost, pad and LZ
    const trail = [[99.2,72.2],[101.8,71.0],[104.5,70.2],[107.2,69.2],[110.2,68.4],[112.6,66.6],[114.6,64.8],[117.4,65.8],[120.0,67.4],[122.6,70.4],[125.2,73.2],[127.2,76.2],[126.2,79.6],[124.2,82.8],[121.8,85.8],[121.5,89.5]];
    for (let i = 0; i < trail.length - 1; i++) {
      const a = trail[i], b = trail[i + 1];
      for (let t = 0; t < 1; t += 0.34) {
        const px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t;
        const mm = disc(mudMat, px, 0.032, pz, 1.35 + (i % 2) * 0.25, 0.9, 0.024, 12); mm.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]);
      }
    }
    // small muddy clearing patches
    [[111.5, 70.8, 2.1, 1.4], [118.6, 70.4, 1.8, 1.2], [127.8, 80.8, 1.7, 1.3], [115.8, 88.6, 2.2, 1.5]].forEach(([x, z, rx, rz]) => disc(mudMat, x, 0.034, z, rx, rz, 0.024, 14));

    // ---- Landing beach (west shore) ----------------------------------------
    disc(sandMat, 95.6, -0.02, 68.6, 5.4, 4.0, 0.08, 18).rotation.y = 0.35;
    // beached assault craft decor + crates
    decor(4.6, 0.75, 1.9, 92.9, -0.22, 66.4, M.darkMetal).rotation.y = 0.55;
    decor(1.5, 0.8, 1.3, 93.4, 0.2, 66.1, M.steel).rotation.y = 0.55;
    world.addBox({ x: 100.6, z: 74.6, w: 1.3, d: 1.2, h: 1.1, mat: M.wood, cover: true, kind: 'lowcover', name: 'crate' });
    world.addBox({ x: 97.4, z: 70.2, w: 2.6, d: 0.55, h: 0.95, mat: M.wood, cover: true, kind: 'lowcover', name: 'sandbags' });
    addSign(scene, 'BEACH 01', '抢滩点 · LANDING ZONE', '#63e5ea', '#0a1215', 95.0, 2.3, 71.2, 3.2, 0.88, -0.7);

    // ---- East-bank Outpost (terminal to hack) -------------------------------
    const ox = IS.outpost.x, oz = IS.outpost.z;
    // radio bunker
    world.addBox({ x: 117.4, z: 62.4, w: 3.8, d: 3.0, h: 2.6, mat: M.concreteDark, cover: true, kind: 'wall', name: 'bunker' });
    decor(4.2, 0.26, 3.4, 117.4, 2.72, 62.4, roofMat);
    decor(0.12, 1.8, 0.12, 118.9, 3.7, 62.6, M.steel); decor(0.55, 0.08, 0.08, 118.7, 4.3, 62.6, M.glowAmber);
    decor(1.1, 0.55, 0.06, 115.45, 1.5, 62.4, M.glassCyan);
    world.addBox({ x: ox, z: oz, w: 1.7, d: 0.85, h: 0.95, mat: M.darkMetal, cover: true, kind: 'lowcover', name: 'terminal' });
    decor(1.2, 0.72, 0.07, ox, 1.36, oz - 0.02, M.darkMetal); decor(1.05, 0.55, 0.04, ox, 1.36, oz + 0.02, M.glassCyan);
    decor(0.06, 0.45, 0.06, ox, 1.13, oz - 0.05, M.steel);
    addSign(scene, 'OUTPOST KESTREL', '东岸前哨 · 指挥终端', '#f0ad2f', '#0b1215', ox - 0.2, 3.1, oz - 2.1, 3.8, 0.95, 0);
    // antenna mast + generator + sandbags
    decor(0.22, 8.4, 0.22, 112.4, 4.2, 62.2, M.steel); decor(1.8, 0.08, 0.08, 112.4, 6.6, 62.2, M.darkMetal);
    decor(0.18, 0.18, 0.18, 112.4, 8.5, 62.2, M.glowAmber); decor(0.7, 0.75, 0.9, 113.0, 0.38, 62.4, M.rust);
    [[111.2, 66.1, 2.4, 0.2], [116.4, 66.6, 2.6, -0.35], [117.5, 64.0, 1.8, 1.15]].forEach(([x, z, w, ry]) => world.addBox({ x, z, w, d: 0.55, h: 0.92, mat: M.wood, cover: true, kind: 'lowcover', rotY: ry, name: 'sandbags' }));
    world.addBox({ x: 112.0, z: 64.4, w: 1.15, d: 1.1, h: 1.05, mat: M.wood, cover: true, kind: 'lowcover', name: 'crate' });
    // wooden watchtower (near outpost)
    (function watchtower(tx, tz) {
      for (const [lx, lz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) decor(0.16, 3.4, 0.16, tx + lx, 1.7, tz + lz, trunkMat);
      decor(2.2, 0.18, 2.2, tx, 3.25, tz, M.wood); decor(2.5, 0.14, 2.5, tx, 5.0, tz, roofMat);
      for (const [lx, lz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) decor(0.1, 1.35, 0.1, tx + lx, 3.95, tz + lz, M.wood);
      decor(0.05, 1.45, 0.09, tx - 1.1, 0.8, tz + 1.05, M.darkMetal).rotation.x = 0.22;
      world.regCollider(null, tx, tz, 1.3, 1.3, 0, 1.4, { kind: 'solid', solid: true, cover: false });
    })(119.6, 60.4);

    // ---- Island helipad (stage 4: airclear + friendly heli #4) --------------
    const px = IS.pad.x, pz = IS.pad.z;
    decor(12.0, 0.08, 10.0, px, 0.045, pz, M.concreteDark);
    for (const [wx, wz, w, d] of [[px - 5.7, pz, 0.25, 10.0], [px + 5.7, pz, 0.25, 10.0], [px, pz - 4.7, 12.0, 0.25], [px, pz + 4.7, 12.0, 0.25]]) decor(w, 0.03, d, wx, 0.095, wz, M.hazard);
    decor(0.42, 0.03, 4.0, px - 1.25, 0.105, pz, M.glowCyan); decor(0.42, 0.03, 4.0, px + 1.25, 0.105, pz, M.glowCyan); decor(2.9, 0.03, 0.42, px, 0.105, pz, M.glowCyan);
    for (const [lx, lz] of [[-5.6, -4.6], [5.6, -4.6], [-5.6, 4.6], [5.6, 4.6]]) { decor(0.22, 0.7, 0.22, px + lx, 0.35, pz + lz, M.darkMetal); decor(0.22, 0.2, 0.22, px + lx, 0.78, pz + lz, M.glowAmber); }
    addSign(scene, 'JUNGLE PAD 04', '雨林停机坪 · 直-9 备勤', '#63e5ea', '#0a1215', px, 2.6, pz - 5.3, 3.8, 0.9, 0);
    world.addBox({ x: px + 7.2, z: pz - 4.2, w: 3.2, d: 2.6, h: 2.1, mat: tarpMat, cover: true, kind: 'wall', name: 'tent' });
    world.addBox({ x: px - 6.8, z: pz + 4.0, w: 1.3, d: 1.1, h: 1.05, mat: M.wood, cover: true, kind: 'lowcover', name: 'crate' });
    world.addBox({ x: px - 7.2, z: pz + 5.4, w: 2.2, d: 0.55, h: 0.9, mat: M.wood, cover: true, kind: 'lowcover', name: 'sandbags' });

    // ---- Jungle LZ + village huts (boss + extraction) ------------------------
    const lx = IS.lz.x, lz = IS.lz.z;
    for (const [sx, sz] of [[-4.0, -3.2], [4.0, -3.2], [-4.0, 3.2], [4.0, 3.2]]) { decor(0.18, 1.7, 0.18, lx + sx, 0.85, lz + sz, M.darkMetal); decor(0.3, 0.3, 0.3, lx + sx, 1.85, lz + sz, M.glowCyan); }
    decor(6.4, 0.028, 0.26, lx, 0.045, lz - 3.9, M.hazard); decor(6.4, 0.028, 0.26, lx, 0.045, lz + 3.9, M.hazard);
    addSign(scene, 'LZ JUNGLE 04', '丛林撤离点 · EXTRACTION', '#8ddf9a', '#0a1215', lx - 3.6, 2.2, lz - 4.6, 3.4, 0.9, 0.25);
    // village huts
    [[115.4, 92.0, 3.2, 2.5, 2.5, 0.12], [125.3, 84.3, 3.0, 2.4, 2.4, -0.28]].forEach(([hx, hz, hw, hd, hh, ry]) => {
      world.addBox({ x: hx, z: hz, w: hw, d: hd, h: hh, mat: M.wood, cover: true, kind: 'wall', rotY: ry, navBlock: true, name: 'hut' });
      decor(hw + 0.8, 0.2, hd + 0.8, hx, hh + 0.1, hz, roofMat).rotation.y = ry;
      decor(0.9, 0.9, 0.06, hx, 1.1, hz + hd / 2 + 0.02, M.darkMetal).rotation.y = ry;
    });
    world.addBox({ x: 123.4, z: 87.6, w: 1.25, d: 1.15, h: 1.1, mat: M.wood, cover: true, kind: 'lowcover', name: 'crate' });
    world.addBox({ x: 117.2, z: 86.4, w: 2.8, d: 0.55, h: 0.92, mat: M.wood, cover: true, kind: 'lowcover', rotY: -0.4, name: 'sandbags' });
    world.addBox({ x: 125.8, z: 90.8, w: 2.4, d: 0.55, h: 0.92, mat: M.wood, cover: true, kind: 'lowcover', rotY: 0.35, name: 'sandbags' });
    world.addBox({ x: 111.8, z: 87.2, w: 1.3, d: 1.2, h: 1.1, mat: M.wood, cover: true, kind: 'lowcover', name: 'crate' });
    world.addBox({ x: 127.8, z: 88.0, w: 1.25, d: 1.1, h: 1.05, mat: M.wood, cover: true, kind: 'lowcover', name: 'crate' });

    // ---- Dense jungle canopy (merged by mergeStaticWorld; colliders only on trunks) ----
    let seed = 0x5eed1337;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const clearings = [[IS.landing.x, IS.landing.z, 7.4], [ox, oz, 7.8], [px, pz, 9.6], [lx, lz, 7.8]];
    const nearTrail = (x, z, r) => { for (let i = 0; i < trail.length - 1; i++) { const a = trail[i], b = trail[i + 1]; const vx = b[0] - a[0], vz = b[1] - a[1]; const L2 = vx * vx + vz * vz || 1; let t = ((x - a[0]) * vx + (z - a[1]) * vz) / L2; t = Math.max(0, Math.min(1, t)); if (Math.hypot(x - (a[0] + vx * t), z - (a[1] + vz * t)) < r) return true; } return false; };
    const nearIed = (x, z, r) => IS.ieds.some(p => Math.hypot(x - p[0], z - p[1]) < r);
    const treeClear = (x, z) => {
      if (!onLandXZ(x, z)) return false;
      const dx = (x - IS.x) / IS.rx, dz = (z - IS.z) / IS.rz; if (dx * dx + dz * dz > 0.93) return false;
      for (const c of clearings) if (Math.hypot(x - c[0], z - c[1]) < c[2]) return false;
      if (nearTrail(x, z, 1.9) || nearIed(x, z, 2.8)) return false;
      return true;
    };
    const treePts = [];
    const addTree = (x, z, big = 1) => {
      const th = (4.8 + rnd() * 3.2) * big, tr = 0.17 + rnd() * 0.14;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.25, 1, 6), trunkMat); trunk.scale.set(tr, th, tr); trunk.position.set(x, th / 2, z); scene.add(trunk);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 7, 5), rnd() < 0.5 ? leafMat : leafMat2); const s1 = (2.0 + rnd() * 1.3) * big; leaf.scale.set(s1, 1.55 + rnd() * 0.8, s1); leaf.position.set(x, th + 0.35, z); scene.add(leaf);
      const leaf2 = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), rnd() < 0.5 ? leafMat2 : leafMat); const s2 = s1 * (0.62 + rnd() * 0.2); leaf2.scale.set(s2, s2 * 0.75, s2); leaf2.position.set(x + (rnd() - .5) * 1.5 * big, th + 1.1 * big, z + (rnd() - .5) * 1.5 * big); scene.add(leaf2);
      world.regCollider(null, x, z, 0.62, 0.62, 0, 1.3, { kind: 'tree', cover: false, navBlock: true });
      treePts.push({ x, z });
    };
    // perimeter ring
    for (let k = 0; k < 42; k++) {
      const a = (k / 42) * Math.PI * 2 + 0.08, rr = 0.84 + (k % 3) * 0.03;
      const x = IS.x + Math.cos(a) * IS.rx * rr, z = IS.z + Math.sin(a) * IS.rz * rr;
      if (treeClear(x, z) && !treePts.some(p => Math.hypot(p.x - x, p.z - z) < 2.5)) addTree(x, z, 1.05);
    }
    // interior clusters
    let tries = 0;
    while (treePts.length < 58 && tries++ < 220) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.86;
      const x = IS.x + Math.cos(a) * IS.rx * rr, z = IS.z + Math.sin(a) * IS.rz * rr;
      if (!treeClear(x, z) || treePts.some(p => Math.hypot(p.x - x, p.z - z) < 3.1)) continue;
      addTree(x, z, 0.9 + rnd() * 0.2);
    }
    // undergrowth bushes (no colliders)
    for (let k = 0; k < 70; k++) {
      const a = rnd() * Math.PI * 2, rr = 0.15 + rnd() * 0.74;
      const x = IS.x + Math.cos(a) * IS.rx * rr, z = IS.z + Math.sin(a) * IS.rz * rr;
      if (!onLandXZ(x, z)) continue; if (nearTrail(x, z, 1.1)) continue;
      if (clearings.some(c => Math.hypot(x - c[0], z - c[1]) < c[2] - 1.2)) continue;
      const b = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), rnd() < 0.5 ? leafMat : leafMat2); const sc = 0.55 + rnd() * 0.7; b.scale.set(sc * 1.25, sc * 0.65, sc); b.position.set(x, 0.02 + sc * 0.5, z); scene.add(b);
    }
    // shoreline rocks
    [[95.8, 79.6, 1.6], [99.4, 84.2, 1.2], [143.6, 86.4, 2.0], [146.0, 72.2, 1.5], [138.2, 96.4, 1.8], [106.2, 55.6, 1.4], [121.6, 54.0, 1.9], [102.8, 62.4, 1.3]].forEach(([x, z, sc]) => {
      const rk = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.0, 1, 7), rockMat); rk.scale.set(sc, sc * 1.1, sc); rk.position.set(x, sc * 0.25, z); rk.rotation.y = x; scene.add(rk);
      if (sc >= 1.5) world.regCollider(null, x, z, sc * 1.3, sc * 1.3, 0, sc * 0.9, { kind: 'rock', cover: false, navBlock: true });
    });
    // map metadata
    world.island = IS; world.treePts = treePts;
    world.routes.push({ name: '丛林渗透路线', color: '#8fdc6a', pts: trail });
    world.zones.LZ = { id: 'LZ', name: '丛林撤离点', x: lx, z: lz, r: 5.0 };
    world.zones.PAD = { id: 'PAD', name: '雨林停机坪', x: px, z: pz, r: 6.0 };
  }

  function buildWorld() {
    buildTextures();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050b0e);
    scene.fog = new THREE.FogExp2(0x081317, 0.0105);

    // ---- Sky, moon, stars, water ------------------------------------------
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x030911) }, mid: { value: new THREE.Color(0x0b1f2b) }, horizon: { value: new THREE.Color(0x3a3a35) }, glow: { value: new THREE.Color(0xd2853f) } },
      vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 glow; varying vec3 vP; void main(){ vec3 d=normalize(vP); float h=clamp(d.y*1.15+0.06,0.0,1.0); vec3 c=mix(horizon,mid,smoothstep(0.0,0.22,h)); c=mix(c,top,smoothstep(0.16,0.72,h)); float g=pow(max(0.0,dot(normalize(vec3(d.x,0.0,d.z)),normalize(vec3(0.85,0.0,-0.4)))),5.0)*(1.0-h); c+=glow*g*0.32; gl_FragColor=vec4(c,1.0); }'
    }));
    scene.add(sky);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(8, 20, 14), new THREE.MeshBasicMaterial({ color: 0xc8dce8, fog: false }));
    moon.position.set(-100, 108, -180); scene.add(moon);
    const starGeo = new THREE.BufferGeometry(); const sp = [];
    for (let i = 0; i < 420; i++) { const a = rand(Math.PI * 2), y = rand(.12, .95), r = 270; sp.push(Math.cos(a) * Math.sqrt(1 - y * y) * r, y * r, Math.sin(a) * Math.sqrt(1 - y * y) * r); }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xb8d2e0, size: 1.1, sizeAttenuation: true, transparent: true, opacity: 0.72, fog: false })));
    // v6 perf: Phong instead of PBR Standard on the full-screen ocean (cheaper on integrated GPUs)
    const seaMat = new THREE.MeshPhongMaterial({ map: TEX.water, color: 0x8ab1bd, specular: 0x3a626e, shininess: 46 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), seaMat); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.58, 0); scene.add(sea);

    // ---- Lights (hard capped: hemi + sun + 4 point lights) -----------------
    scene.add(new THREE.HemisphereLight(0x93bdd4, 0x2a3338, 2.2));
    const sun = new THREE.DirectionalLight(0xb6d2e8, 2.8); sun.position.set(-26, 42, -18); scene.add(sun);
    const rim = new THREE.DirectionalLight(0xffa54a, 0.9); rim.position.set(28, 16, 36); scene.add(rim);
    const lampA = new THREE.PointLight(0xffb24d, 95, 25, 1.7); lampA.position.set(-33.5, 3.4, -6); scene.add(lampA);
    const lampB = new THREE.PointLight(0xffb24d, 105, 30, 1.7); lampB.position.set(1, 7.4, 0); scene.add(lampB);
    const lampC = new THREE.PointLight(0x57d9e0, 70, 24, 1.7); lampC.position.set(24, 3.2, 27); scene.add(lampC);
    const lampD = new THREE.PointLight(0xffb24d, 85, 28, 1.7); lampD.position.set(28, 6, 7); scene.add(lampD);
    // v6 perf: only 2 always-on point lights; extra decorative lights are reserved for high quality
    lampC.visible = false; lampD.visible = false;

    const world = {
      scene, colliders: [], covers: [], coverPoints: [], destructibles: [], zoneDecals: [], nav: null,
      bounds: { minX: -48, maxX: 152, minZ: -41, maxZ: 102 }, seaTex: TEX.water, mapRects: [],
      // v5: open-water obstacles shared by player boat / enemy boats (lighthouse islet + anchored freighter)
      seaObstacles: [{ x: 108, z: 44, r: 8 }, { x: 96, z: -24, r: 16.5 }],
      vehicles: [],
      zones: {
        A: { id: 'A', name: '西仓库入口', x: -14.5, z: -9.5, r: 5.2 },
        B: { id: 'B', name: '集装箱堆场', x: 27, z: -12, r: 5.5 },
        C: { id: 'C', name: '南侧指挥站', x: 24, z: 27, r: 5.0 },
        EX: { id: 'EX', name: '东南停机坪', x: 40, z: 34, r: 4.4 },
        UPLINK: { id: 'UPLINK', name: '上行链路终端', x: 40.5, z: 30.5, r: 3.2 },
        PIER: { id: 'PIER', name: '东栈桥', x: 54.5, z: 17, r: 5.0 },
        BAY: { id: 'BAY', name: '港外锚地', x: 82, z: 20, r: 14 }
      },
      routes: [
        { name: '西线 · 仓库', color: '#55d7dd', pts: [[-42, -38], [-42, -23], [-36, -9], [-26, -6], [-15, -9.5], [-8, 4], [8, 15], [20, 22]] },
        { name: '中线 · 中央堆场', color: '#f0ad2f', pts: [[0, -39], [0, -26], [0, -8], [0, 8], [8, 20], [17, 25]] },
        { name: '东线 · 集装箱区', color: '#e27b5f', pts: [[42, -38], [38, -28], [41, -18], [32, -12], [27, -12], [26, 5], [34, 18], [32, 26]] },
        { name: '东栈桥 · 港外航线', color: '#63e5ea', pts: [[43, 17], [53, 17], [59, 17], [66, 17], [74, 24], [86, 26]] }
      ],
      mapDraw: null
    };
    G.world = world;
    world.extraLights = [lampC, lampD];

    // Materials
    const M = {
      groundTop: new THREE.MeshStandardMaterial({ map: TEX.asphalt, color: 0xbfc9cc, roughness: 0.93, metalness: 0.04 }),
      groundSide: new THREE.MeshStandardMaterial({ map: TEX.groundSide, color: 0x879195, roughness: 0.9 }),
      concrete: new THREE.MeshStandardMaterial({ map: TEX.concrete, color: 0x75848b, roughness: 0.9, metalness: 0.04 }),
      concreteDark: new THREE.MeshStandardMaterial({ map: TEX.concrete, color: 0x4c5a60, roughness: 0.92, metalness: 0.02 }),
      warehouse: new THREE.MeshStandardMaterial({ map: TEX.concrete, color: 0x66777e, roughness: 0.88, metalness: 0.08 }),
      roof: new THREE.MeshStandardMaterial({ map: TEX.roof, color: 0x9aa9ad, roughness: 0.82, metalness: 0.28 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: 0x202b31, roughness: 0.48, metalness: 0.68 }),
      steel: new THREE.MeshStandardMaterial({ map: TEX.metal, color: 0x83959c, roughness: 0.46, metalness: 0.72 }),
      hazard: new THREE.MeshStandardMaterial({ map: TEX.hazard, roughness: 0.72, metalness: 0.2 }),
      wood: new THREE.MeshStandardMaterial({ map: TEX.wood, color: 0xd6c0a4, roughness: 0.86, metalness: 0.02 }),
      rust: new THREE.MeshStandardMaterial({ color: 0x5c3e2d, roughness: 0.76, metalness: 0.35 }),
      glowAmber: new THREE.MeshBasicMaterial({ color: 0xffbd54, toneMapped: false }),
      glowCyan: new THREE.MeshBasicMaterial({ color: 0x63e5ea, toneMapped: false }),
      glassCyan: new THREE.MeshStandardMaterial({ color: 0x0b343a, emissive: 0x1cb6be, emissiveIntensity: 1.5, roughness: 0.2, metalness: 0.3 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x0c1012, roughness: 0.95 })
    };
    world.M = M;

    function regCollider(mesh, x, z, w, d, baseY, h, opts = {}) {
      const c = {
        mesh, kind: opts.kind || 'solid', cover: !!opts.cover, solid: opts.solid !== false, blocksBullets: opts.blocksBullets !== false,
        destructible: !!opts.destructible, hp: opts.hp || 100, maxHp: opts.hp || 100, destroyed: false, standable: opts.standable !== false,
        navBlock: opts.navBlock, minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, bottom: baseY, top: baseY + h, minY: baseY, maxY: baseY + h,
        name: opts.name || ''
      };
      if (c.kind === 'step' || c.kind === 'roof' || c.kind === 'elevated') { c.navBlock = false; }
      if (c.bottom > 1.55) c.navBlock = false;
      world.colliders.push(c);
      if (c.cover) world.covers.push(c);
      if (c.destructible) world.destructibles.push(c);
      return c;
    }
    function addBox(opts) {
      const { x, z, w, d, h, baseY = 0, mat = M.concrete, cover = false, kind = 'solid', solid = true, blocksBullets = true, name = '', destructible = false, hp = 100, receive = true, cast = false, rotY = 0 } = opts;
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, baseY + h / 2, z); if (rotY) mesh.rotation.y = rotY;
      mesh.castShadow = false; mesh.receiveShadow = false; scene.add(mesh);
      const c = regCollider(mesh, x, z, w, d, baseY, h, { cover, kind, solid, blocksBullets, name, destructible, hp, navBlock: opts.navBlock, standable: opts.standable });
      if (cover || kind === 'wall' || kind === 'container' || kind === 'lowcover') {
        world.mapRects.push({ x, z, w, d, baseY, h, kind: destructible ? 'destructible' : (cover ? 'cover' : kind) });
      }
      return c;
    }
    world.addBox = addBox; world.regCollider = regCollider;
    function decor(w, h, d, x, y, z, mat) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); scene.add(m); return m;
    }
    world.decor = decor;

    // ---- Ground slab and quay ---------------------------------------------
    const groundGeo = new THREE.BoxGeometry(98, 0.5, 84);
    const ground = new THREE.Mesh(groundGeo, [M.groundSide, M.groundSide, M.groundTop, M.groundSide, M.groundSide, M.groundSide]);
    ground.position.set(0, -0.25, 0); scene.add(ground);

    // Boundary walls / fences (4 colliders, visuals segmented)
    addBox({ x: -48.7, z: 0, w: 2.2, d: 84, h: 5.2, mat: M.concreteDark, kind: 'boundary' });
    // v5: east quay wall now has a 6.6 m pier gate (z 13.7 .. 20.3) opening onto the East Pier
    addBox({ x: 48.7, z: -13.65, w: 2.2, d: 55.3, h: 3.0, mat: M.concreteDark, kind: 'boundary' });
    addBox({ x: 48.7, z: 31.15, w: 2.2, d: 22.3, h: 3.0, mat: M.concreteDark, kind: 'boundary' });
    addBox({ x: 0, z: -41.2, w: 98, d: 2.2, h: 5.2, mat: M.concreteDark, kind: 'boundary' });
    addBox({ x: 0, z: 41.2, w: 98, d: 2.2, h: 2.6, mat: M.concreteDark, kind: 'boundary' });
    // Pier gate hazard frame + jambs (visual)
    [[13.55], [20.45]].forEach(([gz]) => { decor(.55, 4.6, .55, 48.7, 2.3, gz, M.darkMetal); decor(.62, .45, .62, 48.7, 1.0, gz, M.hazard); });
    decor(1.1, .5, 7.5, 48.7, 4.55, 17, M.hazard); decor(1.2, .14, 7.7, 48.7, 4.86, 17, M.darkMetal);
    for (let gz = 14.2; gz <= 19.9; gz += 0.95) decor(.12, .5, .12, 48.16, 3.95, gz, M.steel);
    // quay bollards & hazard edge
    for (let z = -38; z <= 38; z += 8) { if (z > 12 && z < 22) continue; decor(0.5, 0.55, 0.5, 47.2, 0.275, z, M.darkMetal); decor(0.55, 0.1, 0.55, 47.2, 0.58, z, M.hazard); }
    for (let x = -44; x <= 44; x += 9) { decor(0.5, 0.55, 0.5, x, 0.275, 39.6, M.darkMetal); decor(0.55, 0.1, 0.55, x, 0.58, 39.6, M.hazard); }
    // quay approach lane markings toward the east pier gate
    for (let x = 41.5; x <= 47.8; x += 1.2) { decor(.7, .04, .22, x, .03, 17, M.glowAmber); }

    // ---- Distant harbour silhouettes (outside playable area) --------------
    // v5: relocated north-east so the east pier and outer bay stay open for naval/air combat
    decor(13, 7, 56, 96, 2.4, -24, M.darkMetal);              // anchored freighter hull (seaObstacle 96,-24 r16.5)
    decor(9, 6, 16, 95, 8.0, -34, M.concreteDark);            // bridge
    decor(2.6, 3.2, 2.6, 95, 12.2, -37, M.concreteDark);
    for (let i = 0; i < 5; i++) decor(5.3, 2.4, 5.2, 93, 7.6, -18 + i * 5.6, containerMat([0x36515a, 0x6b4a34, 0x4c5656, 0x7a6030, 0x3a4e5a][i], 50 + i));
    for (let i = 0; i < 3; i++) {
      const gx = 67 + i * 13, gz = -36 + i * 4;
      decor(0.9, 22, 0.9, gx, 11, gz, M.darkMetal); decor(1.1, 0.9, 28, gx, 22, gz - 5, M.darkMetal); decor(0.5, 12, 0.5, gx, 16, gz - 18, M.rust);
      decor(0.8, 0.5, 0.8, gx, 22.5, gz - 18, M.glowAmber);
    }
    // South-west skyline blocks
    [[-62, 16, 22, 10, 20], [-66, 42, 18, 14, 26], [-56, 62, 28, 12, 16], [12, 64, 24, 18, 22], [48, 64, 20, 10, 30]].forEach(([x, z, w, d, h]) => decor(w, h, d, x, h / 2 - 1, z, M.concreteDark));
    for (let i = 0; i < 26; i++) decor(rand(.5, 1.2), rand(.3, .6), rand(.5, 1.2), rand(-64, 58), rand(6, 24), rand(58, 72), M.glowAmber);

    // ---- West warehouse ----------------------------------------------------
    const WX0 = -46, WX1 = -22, WZ0 = -19, WZ1 = 7, WH = 4.2, WT = 0.45;
    const wallOpts = { mat: M.warehouse, kind: 'wall', cover: false };
    // east wall x=WX1 with two door gaps (-13..-10, -3..0)
    addBox({ x: WX1, z: (-19 - 13) / 2, w: WT, d: 6, h: WH, ...wallOpts });
    addBox({ x: WX1, z: (-10 - 3) / 2, w: WT, d: 7, h: WH, ...wallOpts });
    addBox({ x: WX1, z: (0 + 7) / 2, w: WT, d: 7, h: WH, ...wallOpts });
    // north wall z=WZ0 gap x -38..-35
    addBox({ x: (-46 - 38) / 2, z: WZ0, w: 8, d: WT, h: WH, ...wallOpts });
    addBox({ x: (-35 - 22) / 2, z: WZ0, w: 13, d: WT, h: WH, ...wallOpts });
    // south wall z=WZ1 gap x -39..-36
    addBox({ x: (-46 - 39) / 2, z: WZ1, w: 7, d: WT, h: WH, ...wallOpts });
    addBox({ x: (-36 - 22) / 2, z: WZ1, w: 14, d: WT, h: WH, ...wallOpts });
    // west wall solid
    addBox({ x: WX0, z: -6, w: WT, d: 26, h: WH, ...wallOpts });
    // roof
    addBox({ x: -34, z: -6, w: 24.8, d: 27, h: 0.28, baseY: WH, mat: M.roof, kind: 'roof', navBlock: false });
    // wall battens/columns visual
    for (let z = -18; z <= 6; z += 4) { decor(0.35, WH, 0.38, WX1 + 0.12, WH / 2, z, M.steel); }
    for (let x = -45; x <= -23; x += 4) { decor(0.35, WH, 0.35, x, WH / 2, WZ0 - 0.16, M.steel); }
    // doorway hazard jambs + header
    [[-22, -13], [-22, -10], [-22, -3], [-22, 0]].forEach(([x, z]) => decor(0.22, 3.2, 0.28, x + 0.25, 1.6, z, M.hazard));
    decor(0.35, 0.55, 3.2, -22.15, 3.55, -11.5, M.hazard); decor(0.35, 0.55, 3.2, -22.15, 3.55, -1.5, M.hazard);
    decor(3.2, 0.55, 0.35, -36.5, 3.55, -19.15, M.hazard); decor(3.2, 0.55, 0.35, -37.5, 3.55, 7.15, M.hazard);
    // interior ceiling beams + lamps
    for (let z = -16; z <= 4; z += 5) { decor(23, 0.22, 0.3, -34, WH - 0.3, z, M.darkMetal); decor(2.4, 0.1, 0.35, -33.5, WH - 0.55, z, z === -6 ? M.glowAmber : M.darkMetal); }
    decor(2.8, 0.08, 0.4, -33.5, WH - 0.5, -6, M.glowAmber);
    // shelving (solid, cover)
    [[-43.2, -11.8, 1.0, 5.8, 2.3, 0x455259], [-43.2, 1.2, 1.0, 5.2, 2.3, 0x455259]].forEach(([x, z, w, d, h, col]) => {
      addBox({ x, z, w, d, h, mat: M.darkMetal, cover: true, kind: 'container' });
      for (let yy = .7; yy < h; yy += .65) decor(w + .1, .1, d * .94, x, yy, z, M.steel);
      for (let i = -1; i <= 1; i++) { const cr = addDecorCrate(x + .15, 0, z + i * d * .3, 0.65, 0.55, M.wood); }
    });
    // interior crates & terminal
    addCrate(-37.6, -13.2, 1.25, 1.15, false, M.wood, true);
    addCrate(-30.8, -11.6, 1.2, 1.1, false, M.concreteDark);
    addCrate(-28.6, -2.4, 1.2, 1.15, true, M.wood, true);
    addCrate(-38.8, 3.6, 1.3, 1.05, true, M.concreteDark);
    addCrate(-25.4, -15.2, 1.2, 1.15, true, M.wood, true);
    addCrate(-34.4, -6.5, 1.0, 0.95, false, M.concreteDark, false, 0.8);
    addCrate(-36.2, 2.0, 1.1, 1.1, true, M.wood, true);
    // terminal desk at (-40.5,-5.5)
    addBox({ x: -40.6, z: -5.5, w: 1.8, d: 0.9, h: 0.95, mat: M.darkMetal, cover: true, kind: 'lowcover' });
    decor(1.25, 0.72, 0.08, -40.6, 1.38, -5.95, M.darkMetal); decor(1.08, 0.55, 0.03, -40.6, 1.38, -5.9, M.glassCyan);
    decor(0.06, 0.45, 0.06, -40.6, 1.15, -5.95, M.steel);
    addSign(scene, 'WAREHOUSE 01', '冷库 · 海关封存区', '#59d6dc', '#0a1215', -21.74, 3.15, -6.5, 3.8, 1.05, Math.PI / 2);
    // corner work lights
    [[-45.2, -18.2], [-22.8, 6.2], [-45.2, 6.2]].forEach(([x, z]) => { decor(.22, 2.2, .22, x, 1.1, z, M.darkMetal); decor(.34, .18, .34, x, 2.25, z, M.glowAmber); });

    // ---- Center yard cover, gantry, crane ---------------------------------
    // low concrete barriers + hazard stripes
    function barrier(x, z, w, d = 0.75, h = 1.05) {
      addBox({ x, z, w, d, h, mat: M.concrete, cover: true, kind: 'lowcover' });
      decor(w * .94, .13, d + .04, x, h - .08, z, M.hazard);
    }
    barrier(-7.5, -27, 4.8, .8, 1.05); barrier(7, -25, 4.4, .8, 1.05); barrier(-5, -18.5, 4.2, .8, 1.05);
    barrier(4.8, -15.2, 4.6, .8, 1.05); barrier(-4.5, 7.5, 4.8, .8, 1.05); barrier(11.5, 9.5, 4.0, .8, 1.05);
    barrier(-12.5, 11, 4.2, .8, 1.05);
    addCrate(-8.8, -8.6, 1.25, 1.15, true, M.wood, true);
    addCrate(-1.2, -11.8, 1.2, 1.1, false, M.concreteDark);
    addCrate(2.8, -5.6, 1.3, 1.15, true, M.wood, true);
    addCrate(9.6, -2.5, 1.25, 1.1, false, M.concrete);
    addCrate(10.2, 4.8, 1.2, 1.15, true, M.wood, true);
    addCrate(-10.8, 2.8, 1.2, 1.1, false, M.concreteDark);
    // fuel drums
    [[-2.4, 1.9], [-1.4, 2.4], [6.2, -10.4], [-9.8, -21.6]].forEach(([x, z]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 1.08, 12), i2(i => i === 0 ? M.rust : M.darkMetal, x)); m.position.set(x, .54, z); scene.add(m); regCollider(m, x, z, .8, .8, 0, 1.08, { cover: true }); world.mapRects.push({ x, z, w: .9, d: .9, baseY: 0, h: 1.08, kind: 'cover' }); });
    function i2(fn) { return fn(0); }

    // Elevated gantry at z=-1, top 2.8. Stairs north-east & south-west.
    const GY = 2.8;
    addBox({ x: 0, z: -1, w: 20.5, d: 3.2, h: 0.24, baseY: GY - 0.24, mat: M.steel, kind: 'elevated', cover: false, navBlock: false });
    decor(20.5, 0.08, 0.1, 0, GY + 0.04, -2.55, M.hazard); decor(20.5, 0.08, 0.1, 0, GY + 0.04, 0.55, M.hazard);
    // railings (visual, low profile)
    for (let x = -9.8; x <= 9.8; x += 2.45) { decor(.07, 1.05, .07, x, GY + .52, -2.5, M.darkMetal); decor(.07, 1.05, .07, x, GY + .52, 0.5, M.steel); }
    decor(20.4, .07, .07, 0, GY + 1.02, -2.5, M.darkMetal); decor(20.4, .07, .07, 0, GY + 1.02, 0.5, M.darkMetal);
    // support pillars
    [[-8.4, -2.2], [8.4, -2.2], [-8.4, .2], [8.4, .2]].forEach(([x, z]) => { addBox({ x, z, w: .42, d: .42, h: GY - .2, mat: M.darkMetal, kind: 'solid' }); decor(.56, .12, .56, x, GY - .32, z, M.hazard); });
    // Stair builder: rises along z direction. Steps 0.35 high, 0.62 deep, 2.2 wide.
    function stairs(x, zStart, zDir, steps = 8, w = 2.2) {
      for (let i = 0; i < steps; i++) {
        const top = (i + 1) * 0.35;
        const z = zStart + zDir * (i * 0.62 + 0.31);
        addBox({ x, z, w, d: 0.66, h: 0.35, baseY: top - 0.35, mat: i === steps - 1 ? M.hazard : M.steel, kind: 'step', cover: false });
      }
      // side stringers visual
      decor(.08, .25, steps * .66, x - w / 2, 1.4, zStart + zDir * steps * .31, M.darkMetal).rotation.x = zDir * -0.5;
      decor(.08, .25, steps * .66, x + w / 2, 1.4, zStart + zDir * steps * .31, M.steel).rotation.x = zDir * -0.5;
    }
    stairs(8.0, -7.45, 1, 8);      // north stair up toward platform (z -7.45 .. -2.49), top 2.8
    // top step ends z≈-2.49, platform starts z=-2.6 → continuous
    stairs(-8.0, 5.45, -1, 8);     // south stair: starts z=5.45 stepping toward z=0.49.. platform starts z=.6
    // gantry supply crate (elevated cover)
    addBox({ x: -3.8, z: -1.35, w: 1.15, d: 1.0, h: 0.95, baseY: GY, mat: M.olive || M.darkMetal, kind: 'lowcover', cover: true });
    world.coverPointsDisabled = true;

    // Overhead crane structure
    [[-17.5, -5], [17.5, -5], [-17.5, 6], [17.5, 6]].forEach(([x, z]) => addBox({ x, z, w: .5, d: .5, h: 9.2, mat: M.darkMetal, kind: 'solid' }));
    decor(35.6, .65, .7, 0, 9.0, 0.5, M.hazard); decor(.6, .5, 13, -17.2, 8.6, 0.5, M.darkMetal); decor(.6, .5, 13, 17.2, 8.6, 0.5, M.darkMetal);
    // crane trolley + hanging container over yard north
    decor(2.2, .8, 2.0, 5.5, 8.32, 0.5, M.steel); decor(.08, 3.6, .08, 4.9, 6.95, 0.2, M.darkMetal); decor(.08, 3.6, .08, 6.1, 6.95, 0.8, M.darkMetal);
    const hang = decor(4.8, 2.2, 2.2, 5.5, 6.55, 0.5, containerMat(0x5b4a30, '07')); decor(2.2, .22, 1.2, 5.5, 7.75, 0.5, M.glowAmber);
    addSign(scene, 'GATE 07', '危险品装卸区', '#f0ad2f', '#0d1214', 0, 8.3, -16.7, 4.2, 1.2, Math.PI / 2); // facing east route

    // Central lamp posts with emissive fixture
    function lampPost(x, z, color = M.glowAmber, tall = 6.2) {
      decor(.18, tall, .18, x, tall / 2, z, M.darkMetal); decor(1.5, .12, .14, x + .55, tall - .08, z, M.darkMetal);
      decor(.55, .12, .34, x + 1.15, tall - .19, z, color);
      regCollider(null, x, z, .28, .28, 0, tall, { cover: false, blocksBullets: false, solid: true, navBlock: true, name: 'lamp' });
    }
    lampPost(-16.5, -22); lampPost(15, -19); lampPost(15.4, 10.5); lampPost(-16.8, 14.5); lampPost(36.4, -24.5); lampPost(9, 21);

    // ---- East container yard ----------------------------------------------
    function container(x, z, alongX, hex, code, stack = 0) {
      const w = alongX ? 6.2 : 2.5, d = alongX ? 2.5 : 6.2, baseY = stack * 2.6;
      const c = addBox({ x, z, w, d, h: 2.6, baseY, mat: containerMat(hex, code), cover: true, kind: 'container' });
      // corner castings
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => decor(.22, .22, .22, x + sx * (w / 2 - .06), baseY + 2.49, z + sz * (d / 2 - .06), M.darkMetal));
      if (alongX) { decor(6.1, .12, d + .04, x, baseY + .16, z, M.hazard); boxDoors(x, z, w, d, baseY, hex, true); }
      else { decor(w + .04, .12, 6.1, x, baseY + .16, z, M.hazard); boxDoors(x, z, w, d, baseY, hex, false); }
      return c;
    }
    function boxDoors(x, z, w, d, baseY, hex, alongX) {
      const doorMat = containerMat(hex, 'D')[0];
      if (alongX) { const m = decor(.05, 2.25, 2.05, x + w / 2 + .03, baseY + 1.35, z, M.darkMetal); decor(.08, 2.2, .07, x + w / 2 + .08, baseY + 1.35, z - .15, M.steel); decor(.08, 2.2, .07, x + w / 2 + .08, baseY + 1.35, z + .15, M.steel); }
      else { decor(2.05, 2.25, .05, x, baseY + 1.35, z + d / 2 + .03, M.darkMetal); decor(.07, 2.2, .08, x - .15, baseY + 1.35, z + d / 2 + .08, M.steel); decor(.07, 2.2, .08, x + .15, baseY + 1.35, z + d / 2 + .08, M.steel); }
    }
    container(22, -22, true, 0x365a61, '114'); container(31, -22, true, 0x65412e, '207');
    container(31, -22, true, 0x4f5a55, '208', 1); container(40.5, -17, false, 0x6a5a34, '313');
    container(19.5, -8, false, 0x3a4c59, '122'); container(27, -3.5, true, 0x5c3b2d, '240');
    container(36, -5, false, 0x3f5950, '318'); container(21, 5.5, true, 0x62552f, '154');
    container(31, 3.8, false, 0x3a515c, '265'); container(40.5, 8.5, true, 0x4e3e30, '341');
    container(25, 13.5, false, 0x3f5a5f, '162'); container(34, 14.2, true, 0x5e4934, '352');
    // low covers & destructibles in lanes
    barrier(28.5, -14.8, 3.4, .8, 1.05); barrier(37.2, -12.2, 3.2, .8, 1.05); barrier(29.2, 8.4, 3.6, .8, 1.05); barrier(35.8, -25.6, 3.2, .8, 1.05);
    addCrate(25.2, -16.2, 1.25, 1.15, true, M.wood, true); addCrate(33.2, -11.4, 1.2, 1.1, false, M.concreteDark);
    addCrate(30.8, 9.8, 1.25, 1.15, true, M.wood, true); addCrate(38.8, 2.2, 1.2, 1.1, false, M.darkMetal);
    addCrate(41.2, -28.2, 1.2, 1.15, false, M.concreteDark); addCrate(23.2, 17.2, 1.3, 1.15, true, M.wood, true);
    addSign(scene, 'DOCK C', '集装箱堆场 · 东栈桥', '#e37b5f', '#0d1214', 17.2, 4.2, -31.5, 4.0, 1.12, Math.PI / 2);
    // crate stack near pier insertion
    addCrate(43.2, -33.0, 1.3, 1.15, false, M.wood, true); addCrate(41.0, -35.2, 1.25, 1.1, true, M.concreteDark);

    // ---- South command station (3 entries) --------------------------------
    const CX0 = 13, CX1 = 35, CZ0 = 20, CZ1 = 34, CH = 4.0, CT = 0.42;
    const cwall = { mat: M.concreteDark, kind: 'wall' };
    // north wall z=20, gaps 14..17, 21..25, 30..33
    addBox({ x: 13.5, z: CZ0, w: 1.0, d: CT, h: CH, ...cwall });
    addBox({ x: 19, z: CZ0, w: 4.0, d: CT, h: CH, ...cwall });
    addBox({ x: 27.5, z: CZ0, w: 5.0, d: CT, h: CH, ...cwall });
    addBox({ x: 34, z: CZ0, w: 2.0, d: CT, h: CH, ...cwall });
    // west wall x=13 gap z 24..27
    addBox({ x: CX0, z: 22, w: CT, d: 4.0, h: CH, ...cwall }); addBox({ x: CX0, z: 30.5, w: CT, d: 7.0, h: CH, ...cwall });
    // east wall x=35 gap z 25..28
    addBox({ x: CX1, z: 22.5, w: CT, d: 5.0, h: CH, ...cwall }); addBox({ x: CX1, z: 31, w: CT, d: 6.0, h: CH, ...cwall });
    // south wall z=34
    addBox({ x: 24, z: CZ1, w: 22.4, d: CT, h: CH, ...cwall });
    addBox({ x: 24, z: 27, w: 22.6, d: 14.6, h: 0.28, baseY: CH, mat: M.roof, kind: 'roof', navBlock: false });
    // hazard door frames
    [[16.5, CZ0], [23, CZ0], [31.5, CZ0]].forEach(([x, z]) => { decor(.22, 3.0, .22, x - 1.25, 1.5, z + .1, M.hazard); decor(.22, 3.0, .22, x + 1.25, 1.5, z + .1, M.hazard); decor(2.8, .45, .24, x, 3.25, z + .1, M.hazard); });
    [[CX0, 25.5], [CX1, 26.5]].forEach(([x, z]) => { decor(.22, 3.0, .22, x, 1.5, z - 1.25, M.hazard); decor(.22, 3.0, .22, x, 1.5, z + 1.25, M.hazard); decor(.24, .45, 2.8, x, 3.25, z, M.hazard); });
    // interior command props
    addCrate(16.8, 31.4, 1.3, 1.15, true, M.wood, true); addCrate(31.5, 31.2, 1.3, 1.1, false, M.darkMetal);
    addCrate(19.2, 23.0, 1.2, 1.15, true, M.wood, true); addCrate(29.4, 23.3, 1.2, 1.05, true, M.concreteDark);
    barrier(21.0, 30.2, 3.2, .75, 1.0); barrier(28.6, 30.2, 3.0, .75, 1.0);
    // uplink console at (24, 28.5) – solid low tower, part of scenery
    addBox({ x: 24, z: 29.0, w: 2.0, d: .95, h: 1.12, mat: M.darkMetal, cover: true, kind: 'lowcover' });
    decor(1.65, .78, .08, 24, 1.55, 28.52, M.darkMetal); decor(1.42, .6, .03, 24, 1.55, 28.47, M.glassCyan);
    decor(.12, 1.5, .12, 23.65, .75, 28.55, M.steel); decor(.12, 1.5, .12, 24.35, .75, 28.55, M.steel);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(.38, .55, .2, 14, 1, true), M.steel); dish.position.set(24, 2.45, 28.45); dish.rotation.x = 1.0; scene.add(dish);
    decor(.1, 1.45, .1, 24, 1.75, 28.55, M.darkMetal);
    addSign(scene, 'UPLINK', '指挥站 · 数据上行链路', '#57dbe1', '#0b1316', 24, 3.2, 28.2, 4.0, .9, 0);
    // holo rings (uplink visual)
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.75 + i * .35, .018, 6, 32), i === 1 ? M.glowAmber : M.glowCyan); r.position.set(24, 2.0 + i * .45, 28.4); r.rotation.x = Math.PI / 2; r.userData.holo = true; r.userData.baseY = r.position.y; scene.add(r); world.zoneDecals.push(r); }

    // ---- South-west service yard ------------------------------------------
    addBox({ x: -32, z: 15.2, w: 7.0, d: 2.5, h: 2.6, mat: containerMat(0x4f4a38, '411'), cover: true, kind: 'container' });
    addBox({ x: -43, z: 27, w: 2.5, d: 6.2, h: 2.6, mat: containerMat(0x334e55, '418'), cover: true, kind: 'container' });
    barrier(-24, 12.6, 4.5); barrier(-14.5, 25.5, 4.2); barrier(-28, 32.5, 4.4); barrier(-38, 19, 3.8);
    addCrate(-22.5, 30.2, 1.25, 1.15, true, M.wood, true); addCrate(-34.2, 24.6, 1.2, 1.1, false, M.concreteDark);
    addCrate(-15.2, 17.2, 1.3, 1.15, false, M.concrete); addCrate(-40.8, 34.4, 1.3, 1.15, true, M.wood, true);
    addCrate(-11.4, 32.6, 1.25, 1.1, true, M.concreteDark);
    addSign(scene, 'SERVICE YARD', '西南转运区 · 撤离通道', '#9bb0b8', '#0c1315', -28.5, 3.0, 13.7, 4.4, .95, 0);
    lampPost(-28, 22, M.glowAmber, 5.6); lampPost(-12.5, 34.5, M.glowAmber, 5.6);

    // ---- North staging -----------------------------------------------------
    barrier(-9, -34.5, 4.4); barrier(9.5, -35, 4.4); barrier(0, -24, 4.0, .8, 1.05);
    addCrate(-4.2, -31.2, 1.3, 1.15, true, M.wood, true); addCrate(4.8, -31.5, 1.25, 1.15, false, M.concreteDark);
    addCrate(13, -33.5, 1.3, 1.15, true, M.wood, true); addCrate(-14.2, -33.6, 1.25, 1.1, false, M.concreteDark);
    addSign(scene, 'PORT AZURE', '阿苏尔港 · 07 号泊位', '#f0ad2f', '#0b1215', 0, 5.0, -39.8, 7.2, 2.1, 0);
    decor(.3, 3.9, .3, -3.8, 1.95, -39.9, M.darkMetal); decor(.3, 3.9, .3, 3.8, 1.95, -39.9, M.darkMetal);

    // ---- Extraction helipad & goal decal -----------------------------------
    const padMat = new THREE.MeshBasicMaterial({ map: groundDecalTex('H'), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 8.8), padMat); pad.rotation.x = -Math.PI / 2; pad.position.set(40, 0.03, 34); scene.add(pad);
    const ep = world.zones.EX;
    const exRing = new THREE.Mesh(new THREE.RingGeometry(4.4, 4.55, 48), new THREE.MeshBasicMaterial({ color: 0xf0ad2f, transparent: true, opacity: .55, side: THREE.DoubleSide })); exRing.rotation.x = -Math.PI / 2; exRing.position.set(ep.x, .04, ep.z); scene.add(exRing);
    decor(.16, 2.1, .16, 44.8, 1.05, 37.8, M.darkMetal); decor(.8, .14, .2, 44.8, 2.1, 37.7, M.glowAmber);
    // small prop around pad
    addCrate(44.2, 31.6, 1.2, 1.1, true, M.wood, true);

    // ---- Blob shadows under objects (visual grounding) ---------------------
    // (characters add their own.)

    // zone decals
    ['A', 'B', 'C'].forEach((id, idx) => {
      const z = world.zones[id]; const mat = new THREE.MeshBasicMaterial({ map: groundDecalTex('zone'), transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const d = new THREE.Mesh(new THREE.PlaneGeometry(z.r * 2, z.r * 2), mat); d.rotation.x = -Math.PI / 2; d.position.set(z.x, .035, z.z); scene.add(d); world.zoneDecals.push(d);
    });

    // ---- V3 density pass: fireteam-scale cover, yard clutter, vertical silhouettes ----
    // Every collider is registered before mergeStaticWorld/nav/cover generation, so AI
    // (CPU) gets new cover automatically; static meshes batch into the existing merged buckets.
    (function denseProps() {
      const drum = (x, z) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 1.08, 12), x > 0 ? M.darkMetal : M.rust);
        m.position.set(x, .54, z); scene.add(m);
        regCollider(m, x, z, .8, .8, 0, 1.08, { cover: true, kind: 'lowcover' }); world.mapRects.push({ x, z, w: .9, d: .9, baseY: 0, h: 1.08, kind: 'cover' });
      };
      const pallet = (x, z, w = 1.7, d = 1.25) => {
        addBox({ x, z, w, d, h: .72, mat: M.steel, cover: true, kind: 'lowcover', name: 'pallet' });
        decor(w * .94, .09, d * .94, x, .77, z, M.wood); decor(w * .5, .26, d * .55, x, .94, z, M.darkMetal);
      };
      const pipeRun = (x0, x1, y, z, mat = M.rust) => { decor(Math.abs(x1 - x0), .16, .16, (x0 + x1) / 2, y, z, mat); decor(.12, y, .12, x0, y / 2, z, M.darkMetal); decor(.12, y, .12, x1, y / 2, z, M.darkMetal); };

      // Central yard — layered low cover between the three avenues
      barrier(-1.6, -22.6, 3.6, .8, 1.05); barrier(11.6, -19.6, 3.2, .8, 1.05);
      barrier(-11.6, -15.6, 3.8, .8, 1.05); barrier(5.4, 4.7, 3.2, .8, 1.05);
      barrier(-2.6, 12.6, 3.6, .8, 1.05); barrier(14.4, 2.1, 3.0, .8, 1.05);
      barrier(14.2, -9.4, 3.0, .8, 1.05); barrier(14.6, -25.8, 3.0, .8, 1.05);
      addCrate(-17.8, -17.2, 1.25, 1.15, true, M.wood, true); addCrate(12.2, -22.4, 1.2, 1.1, false, M.concrete);
      addCrate(-17.6, -24.4, 1.25, 1.1, false, M.concreteDark); addCrate(-6.8, -13.2, 1.2, 1.15, true, M.wood, true);
      addCrate(5.2, 11.4, 1.25, 1.15, true, M.wood, false); addCrate(-13.2, 16.4, 1.25, 1.1, false, M.concrete);
      addCrate(15.8, 15.8, 1.2, 1.1, false, M.concreteDark); addCrate(1.0, 16.9, 1.25, 1.15, true, M.wood, false);
      addCrate(2.2, -20.8, 1.2, 1.05, false, M.concreteDark);
      pallet(1.8, -17.2); pallet(-16.2, 9.2, 1.5, 1.2); pallet(-3.4, -30.4); pallet(10.6, -30.8);
      drum(-19.2, 2.8); drum(11.8, -4.2); drum(4.0, -23.6); drum(-11.8, 4.6); drum(15.2, 7.8); drum(-3.2, 18.2); drum(9.0, 17.4);

      // North staging — denser approach cover, kept clear around all three insertions
      barrier(-6.2, -35.4, 2.8, .75, 1.0); barrier(6.4, -36.0, 2.8, .75, 1.0);
      barrier(-13.8, -27.2, 3.4, .8, 1.05); barrier(10.8, -29.6, 3.2, .8, 1.05);
      barrier(-3.4, -28.6, 2.8, .75, 1.0); barrier(16.2, -30.4, 3.0, .8, 1.05);
      addCrate(-10.8, -28.8, 1.15, 1.05, false, M.concreteDark); addCrate(15.4, -34.8, 1.2, 1.1, true, M.wood, false);
      addCrate(-17.4, -36.4, 1.2, 1.1, false, M.concrete);
      drum(-5.2, -31.6); drum(9.4, -32.6); drum(18.0, -24.8);

      // West warehouse interior — lanes between shelves, terminal and HVT
      barrier(-31.8, -16.0, 2.8, .75, 1.0); barrier(-25.4, -8.4, 2.8, .75, 1.0);
      barrier(-29.4, 4.6, 2.8, .75, 1.0); barrier(-27.2, -11.8, 2.4, .7, .95);
      addCrate(-27.4, -17.2, 1.15, 1.1, false, M.concreteDark); addCrate(-35.2, -17.4, 1.2, 1.15, true, M.wood, true);
      addCrate(-24.6, -12.4, 1.15, 1.05, false, M.concrete); addCrate(-26.2, 2.2, 1.2, 1.1, false, M.concreteDark);
      addCrate(-32.2, 5.2, 1.15, 1.05, true, M.wood, false); addCrate(-38.2, -11.4, 1.1, 1.0, false, M.concreteDark);
      pallet(-30.2, -8.8, 1.4, 1.1);
      drum(-44.8, 3.8); drum(-23.8, 5.4);
      pipeRun(-45.4, -22.8, 3.55, -15.5); pipeRun(-45.4, -22.8, 3.62, -15.5, M.steel);

      // East container yard — rat-run cover between the stacks
      barrier(20.5, -26.8, 3.2, .8, 1.05); barrier(38.5, -28.6, 3.4, .8, 1.05);
      barrier(24.2, -17.2, 2.8, .75, 1.0); barrier(33.2, -17.8, 2.6, .75, 1.0);
      barrier(25.2, 2.8, 3.0, .8, 1.05); barrier(35.2, 10.8, 3.0, .8, 1.05);
      barrier(40.8, 2.8, 3.2, .8, 1.05); barrier(22.0, 12.2, 2.8, .8, 1.05);
      barrier(31.8, -1.2, 3.0, .8, 1.05); barrier(42.8, -6.2, 3.0, .8, 1.05);
      addCrate(19.2, -14.2, 1.2, 1.1, false, M.concrete); addCrate(37.2, -8.8, 1.2, 1.15, true, M.wood, false);
      addCrate(41.4, -12.8, 1.15, 1.05, false, M.darkMetal); addCrate(28.8, 1.0, 1.2, 1.1, false, M.concreteDark);
      addCrate(25.4, -22.4, 1.15, 1.05, false, M.concrete); addCrate(36.4, 1.2, 1.2, 1.1, false, M.concreteDark);
      addCrate(39.0, 16.2, 1.2, 1.15, true, M.wood, false); addCrate(27.2, 9.4, 1.15, 1.05, false, M.concrete);
      addCrate(24.2, -8.4, 1.15, 1.05, true, M.wood, false); addCrate(43.4, 10.6, 1.15, 1.1, false, M.concreteDark);
      addCrate(20.8, 8.6, 1.2, 1.05, false, M.concrete); addCrate(34.8, 9.6, 1.15, 1.0, false, M.concreteDark);
      pallet(21.5, -1.2, 1.5, 1.2); pallet(37.5, -20.5); pallet(41.4, 20.2, 1.4, 1.1);
      drum(17.8, -22.6); drum(26.6, -24.8); drum(43.0, -30.2); drum(40.2, 14.8); drum(30.2, 12.4); drum(22.8, 15.8);
      container(44.2, -26.0, false, 0x5a4a3a, '377');

      // South command station interior
      barrier(18.2, 26.8, 2.4, .7, .95); barrier(30.2, 26.2, 2.6, .7, .95);
      addCrate(26.8, 32.2, 1.1, 1.05, true, M.wood, false); addCrate(21.4, 32.4, 1.1, 1.05, false, M.concreteDark);
      addCrate(31.8, 25.0, 1.1, 1.0, true, M.wood, false);
      drum(15.2, 29.0); drum(32.8, 31.8);
      // wall-mounted consoles (non-colliding decor, merged)
      [[14.2, 31.6, 0], [33.8, 24.2, Math.PI / 2], [26.6, 21.0, Math.PI]].forEach(([cx, cz, ry], i) => {
        const m = decor(1.5, .95, .42, cx, 1.25, cz, M.darkMetal); m.rotation.y = ry;
        const g = decor(1.3, .5, .04, cx + Math.sin(ry) * -.23, 1.38, cz + Math.cos(ry) * -.23, i === 1 ? M.glowAmber : M.glowCyan); g.rotation.y = ry;
      });

      // South-west service yard
      barrier(-19.5, 14.2, 3.4, .8, 1.05); barrier(-33.4, 13.4, 3.2, .8, 1.05);
      barrier(-42.2, 22.6, 2.8, .8, 1.0); barrier(-22.4, 22.4, 2.8, .8, 1.0);
      barrier(-16.5, 30.0, 3.0, .8, 1.05); barrier(-31.2, 30.6, 3.0, .8, 1.05);
      barrier(-39.6, 17.2, 2.6, .8, 1.0);
      addCrate(-26.4, 17.6, 1.2, 1.15, true, M.wood, false); addCrate(-36.6, 29.2, 1.2, 1.1, false, M.concreteDark);
      addCrate(-18.6, 26.4, 1.15, 1.1, false, M.concrete); addCrate(-31.0, 20.2, 1.2, 1.1, false, M.concreteDark);
      addCrate(-44.2, 30.2, 1.2, 1.15, true, M.wood, false); addCrate(-24.8, 26.8, 1.15, 1.05, false, M.concrete);
      pallet(-25.2, 9.8, 1.5, 1.2); pallet(-37.2, 13.2); pallet(-19.2, 33.2);
      drum(-42.0, 24.2); drum(-15.8, 19.6); drum(-27.6, 35.2); drum(-34.0, 34.8);

      // Helipad fringe (keep the 4.4m landing zone clear)
      barrier(35.4, 36.8, 2.8, .75, 1.0); barrier(44.6, 28.4, 2.6, .75, 1.0);
      drum(35.6, 30.0); drum(43.2, 37.4);

      // Extra emissive dressing + lamp posts (merged; no extra real-time lights)
      lampPost(-20.6, -31.0, M.glowAmber, 5.6); lampPost(18.2, 2.0, M.glowAmber, 5.6);
      lampPost(-34.5, 28.5, M.glowAmber, 5.2); lampPost(43.6, -18.2, M.glowCyan, 5.2);
      for (let i = 0; i < 10; i++) { const hx = -40 + i * 8.8, hz = 19.4 + (i % 2) * 0.5; decor(.9, .06, .18, hx, 4.85, hz, M.darkMetal); decor(.36, .06, .14, hx + .2, 4.78, hz, i % 3 === 0 ? M.glowCyan : M.glowAmber); }
      // hanging cables across the yard (thin profiles, batched)
      [[-22, 16, 4.6, -1], [16, 28, 5.2, 12], [-46, 12, 4.2, 18]].forEach(([x0, x1, y, z]) => { const c = decor(x1 - x0, .045, .045, (x0 + x1) / 2, y, z, M.darkMetal); c.rotation.z = .015; });
    // v5 East Pier approach dressing (kept clear of the gate lane z 14..20)
      lampPost(41.6, 12.2, M.glowCyan, 5.4);
      addCrate(45.9, 21.9, 1.1, 1.05, true, M.concreteDark, false);
      drum(46.3, 20.9); drum(45.3, 12.8);
      // Pier control kiosk (south of the gate lane)
      addBox({ x: 45.2, z: 24.6, w: 2.3, d: 2.2, h: 2.45, mat: M.concreteDark, cover: true, kind: 'solid', name: 'kiosk' });
      decor(2.6, .22, 2.5, 45.2, 2.56, 24.6, M.darkMetal);
      decor(1.5, .5, .05, 44.6, 1.72, 23.47, M.glassCyan); decor(1.9, .12, .8, 45.2, 2.78, 24.6, M.glowAmber);
      addSign(scene, 'PIER CONTROL', 'AUTHORIZED VEHICLE PERSONNEL', '#63e5ea', '#0a1215', 45.2, 3.45, 24.6, 2.7, .78, 0);
      decor(.16, 2.9, .16, 43.95, 1.45, 23.62, M.steel); decor(.16, 2.9, .16, 46.45, 1.45, 23.62, M.steel);

      // ---- v5 outer-harbour landmarks: lighthouse islet, fuel farm, destroyer, quay AA nests ----
      (function harbourV5() {
        // Static sandbag + twin-gun AA nests on the east quay (decor; no gameplay damage)
        const aaNest = (x, z, ry) => {
          addBox({ x: x - 1.2, z: z + .45, w: 1.9, d: .55, h: .85, mat: M.wood, cover: true, kind: 'lowcover', name: 'sandbags' });
          addBox({ x: x + 1.2, z: z + .45, w: 1.9, d: .55, h: .85, mat: M.wood, cover: true, kind: 'lowcover', name: 'sandbags' });
          addBox({ x: x, z: z - 1.15, w: 3.5, d: .55, h: .85, mat: M.wood, cover: true, kind: 'lowcover', name: 'sandbags' });
          const base = decor(1.1, .5, 1.1, x, .3, z, M.darkMetal);
          decor(.5, .7, .8, x, .85, z, M.steel);
          for (const sx of [-.26, .26]) { decor(.12, .12, 2.5, x + sx, 1.02, z + .75, M.steel); decor(.16, .16, .3, x + sx, 1.02, z + 2.02, M.darkMetal); }
          decor(.34, .55, .34, x + .7, .95, z - .35, M.rust);
          decor(.25, .25, .03, x, 1.5, z - .42, M.glowAmber);
          return base;
        };
        aaNest(45.6, 5.6, -Math.PI / 2); aaNest(45.7, 31.5, -Math.PI / 2);

        // Fuel tank farm behind the north wall (silhouette layer)
        [[16, -51.5, 3.4, 8.6], [27, -51.5, 3.4, 8.6], [38, -51.5, 3.4, 8.6], [49, -50.5, 2.6, 6.4]].forEach(([tx, tz, rr, hh], i) => {
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, hh, 16), i % 2 ? M.steel : M.concreteDark); tank.position.set(tx, hh / 2, tz); scene.add(tank);
          const dome = new THREE.Mesh(new THREE.SphereGeometry(rr, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.concreteDark); dome.position.set(tx, hh, tz); dome.scale.y = .42; scene.add(dome);
          for (const yy of [1.3, hh * .5, hh - 1.1]) { const band = new THREE.Mesh(new THREE.CylinderGeometry(rr + .08, rr + .08, .28, 16), yy === hh * .5 ? M.hazard : M.darkMetal); band.position.set(tx, yy, tz); scene.add(band); }
          decor(.5, hh, .5, tx + rr + .05, hh / 2, tz, M.darkMetal); decor(.9, .16, .9, tx, hh + rr * .42, tz, M.glowAmber);
          if (i < 3) decor(1.3, .22, .22, tx + 5.5, 2.2, tz + 2.0, M.rust);
        });
        decor(40, .28, .28, 27, 2.2, -49.2, M.rust); decor(40, .24, .24, 27, 1.5, -48.6, M.steel);
        addSign(scene, 'FUEL DEPOT 02', '易燃品储罐区 · 禁止烟火', '#f0ad2f', '#0b1215', 27, 6.2, -40.05, 6.8, 1.2, 0);

        // Lighthouse islet at (108,44) — seaObstacle r8
        const LX = 108, LZ = 44;
        const rock = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 8.6, 1.7, 18), M.concreteDark); rock.position.set(LX, .1, LZ); scene.add(rock);
        for (const [ox, oz, rr, hh] of [[-5.8, 2.2, 2.6, 2.4], [5.1, -2.8, 3.0, 2.0], [1.8, 5.4, 2.4, 1.8], [-2.6, -5.2, 2.0, 1.5]]) {
          const rk = new THREE.Mesh(new THREE.CylinderGeometry(rr * .7, rr, hh, 9), M.concreteDark); rk.position.set(LX + ox, hh / 2 + .2, LZ + oz); scene.add(rk);
        }
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.5, 21, 14), M.concrete); tower.position.set(LX, 11.5, LZ); scene.add(tower);
        [4.2, 9.4, 14.2, 18.6].forEach((yy, i) => {
          const rr = 3.5 - ((yy - 1) / 21) * 1.4;
          const band = new THREE.Mesh(new THREE.CylinderGeometry(rr + .12, rr + .12, 2.4, 14), i % 2 ? M.darkMetal : M.hazard); band.position.set(LX, yy, LZ); scene.add(band);
        });
        const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.2, .55, 16), M.darkMetal); gallery.position.set(LX, 22.1, LZ); scene.add(gallery);
        const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 2.8, 12), new THREE.MeshBasicMaterial({ color: 0xffe2a6, toneMapped: false })); lantern.position.set(LX, 23.8, LZ); scene.add(lantern);
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; decor(.18, 2.8, .18, LX + Math.cos(a) * 2.05, 23.8, LZ + Math.sin(a) * 2.05, M.darkMetal); }
        const roof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 2.4, 14), M.darkMetal); roof.position.set(LX, 26.4, LZ); scene.add(roof);
        decor(.14, 2.2, .14, LX, 28.6, LZ, M.steel); decor(.35, .3, .35, LX, 29.8, LZ, M.glowAmber);
        const beamMat = new THREE.MeshBasicMaterial({ color: 0xffdf9c, transparent: true, opacity: .14, depthWrite: false, toneMapped: false, fog: false });
        for (const ang of [0.45, 0.45 + Math.PI]) {
          const beam = new THREE.Mesh(new THREE.ConeGeometry(2.6, 46, 10, 1, true), beamMat);
          beam.rotation.z = Math.PI / 2; beam.rotation.y = ang; beam.position.set(LX + Math.cos(ang) * 23, 23.8, LZ - Math.sin(ang) * 23); beam.userData.holo = true; scene.add(beam);
        }
        // breakwater + buoys / channel markers
        for (let i = 0; i < 7; i++) { const bx = 66 + i * 5.6, bz = 34 + Math.sin(i * .8) * 1.4; decor(5.4, 1.4 + (i % 2) * .5, 2.0, bx, .25, bz, M.concreteDark); }
        [[70, 26, 0xff5c33], [76, 11, 0x5be7a8], [88, 29, 0xff5c33], [73, 45, 0x5be7a8], [99, 22, 0xff5c33], [64, 39, 0x5be7a8], [84, 50, 0xff5c33]].forEach(([bx, bz, col], i) => {
          const body = new THREE.Mesh(new THREE.CylinderGeometry(.75, 1.05, 1.7, 10), i % 2 ? M.rust : M.steel); body.position.set(bx, -0.1, bz); scene.add(body);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(.34, 10, 8), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })); lamp.position.set(bx, 1.18, bz); scene.add(lamp);
          decor(.12, 1.0, .12, bx, .85, bz, M.darkMetal);
        });
        // Far destroyer silhouette (seaObstacle added below) at (132,8)
        const DX = 132, DZ = 8;
        world.seaObstacles.push({ x: DX, z: DZ, r: 15 });
        decor(11, 4.8, 42, DX, 1.6, DZ, M.darkMetal);
        decor(8, 2.2, 12, DX, 5.1, DZ + 2, M.steel);
        decor(6.2, 4.6, 7, DX, 8.0, DZ + 3, M.concreteDark);
        decor(4.2, 3.4, 4.4, DX, 11.8, DZ + 3.4, M.darkMetal);
        decor(.9, 9.5, .9, DX, 12.0, DZ - 1.8, M.steel); decor(5.8, .6, 1.2, DX, 14.4, DZ - 1.8, M.darkMetal);
        decor(2.4, 2.2, 3.4, DX, 6.0, DZ - 9.5, M.steel); decor(.34, .34, 7.2, DX, 6.4, DZ - 13.4, M.darkMetal);
        decor(2.6, 2.6, .5, DX, 4.4, DZ + 6.2, M.hazard);
        for (let i = 0; i < 6; i++) decor(.18, .18, .18, DX + (i % 2 ? 4.6 : -4.6), 4.3, DZ - 16 + i * 6.5, i % 2 ? M.glowAmber : M.glowCyan);
        // distant cargo barge for horizon depth (no collision; far beyond combat range)
        decor(16, 3.2, 30, -128, 1.0, 66, M.darkMetal); decor(8, 6.5, 8, -124, 5.8, 58, M.concreteDark);
        for (let i = 0; i < 4; i++) decor(5.4, 2.4, 5.2, -128 + (i % 2 ? -3.6 : 3.6), 3.8, 68 + Math.floor(i / 2) * 5.6, containerMat([0x36515a, 0x6b4a34, 0x4c5656, 0x7a6030][i], 60 + i));
      })();
    })();

    // ========================================================================
    // v5: EAST PIER + harbor vehicle bay (deck, rails, berth, dressing)
    // ========================================================================
    (function eastPierV5() {
      const PZ = 17, PZ0 = 13.7, PZ1 = 20.3, PX0 = 48.8, PX1 = 62.6;
      // Deck: collider top = y 0 so player/vehicles step seamlessly off the quay
      addBox({ x: (PX0 + PX1) / 2, z: PZ, w: PX1 - PX0, d: 6.6, h: 0.5, baseY: -0.5, mat: M.steel, kind: 'elevated', cover: false, solid: true, blocksBullets: false });
      decor(PX1 - PX0, .06, .34, (PX0 + PX1) / 2, .03, PZ0 + .24, M.hazard); decor(PX1 - PX0, .06, .34, (PX0 + PX1) / 2, .03, PZ1 - .24, M.hazard);
      for (let x = PX0 + 1.6; x < PX1; x += 3.2) decor(.14, .05, 6.1, x, .035, PZ, M.darkMetal);
      for (let x = PX0 + 1.2; x <= PX1 + .2; x += 3.6) {
        for (const oz of [-3.0, 3.0]) { decor(.55, 2.4, .55, x, -1.25, PZ + oz, M.darkMetal); decor(.72, .16, .72, x, .03, PZ + oz, M.hazard); }
        decor(.28, .3, 6.8, x, -.8, PZ, M.darkMetal);
      }
      // Rails (colliders): keep foot traffic & vehicles from dropping into the sea
      addBox({ x: (PX0 + PX1) / 2, z: PZ0 - .16, w: PX1 - PX0 + .2, d: .32, h: 1.08, baseY: 0, mat: M.darkMetal, kind: 'boundary', cover: false, blocksBullets: false, navBlock: true });
      addBox({ x: (PX0 + PX1) / 2, z: PZ1 + .16, w: PX1 - PX0 + .2, d: .32, h: 1.08, baseY: 0, mat: M.darkMetal, kind: 'boundary', cover: false, blocksBullets: false, navBlock: true });
      addBox({ x: PX1 + .16, z: PZ, w: .32, d: 6.9, h: 1.08, baseY: 0, mat: M.darkMetal, kind: 'boundary', cover: false, blocksBullets: false, navBlock: true });
      for (let x = PX0 + .4; x <= PX1; x += 2.1) { decor(.12, 1.0, .12, x, .55, PZ0 - .16, M.steel); decor(.12, 1.0, .12, x, .55, PZ1 + .16, M.steel); }
      decor(PX1 - PX0, .1, .14, (PX0 + PX1) / 2, 1.02, PZ0 - .16, M.hazard); decor(PX1 - PX0, .1, .14, (PX0 + PX1) / 2, 1.02, PZ1 + .16, M.hazard);
      for (let z = PZ0 + .9; z <= PZ1 - .8; z += 1.35) decor(.14, 1.0, .12, PX1 + .16, .55, z, M.steel);
      decor(.14, .1, 6.4, PX1 + .16, 1.02, PZ, M.hazard);
      // Rubber fenders + mooring bollards on the outer edge
      for (const z of [15.0, 16.2, 17.8, 19.0]) {
        decor(.3, 1.0, 1.5, PX1 + .42, -.1, z, M.rubber);
        const bb = new THREE.Mesh(new THREE.CylinderGeometry(.22, .27, .55, 10), M.darkMetal); bb.position.set(PX1 - .65, .28, z); scene.add(bb);
      }
      // lamps + pier dressing (cover stays off the center lane)
      lampPost(51.4, PZ1 - .8, M.glowCyan, 5.8); lampPost(58.4, PZ1 - .8, M.glowCyan, 5.8); lampPost(58.4, PZ0 + .8, M.glowAmber, 5.4);
      addCrate(51.0, 14.75, 1.15, 1.05, true, M.wood, false); addCrate(52.15, 14.75, 1.1, 1.05, false, M.concreteDark, false);
      const drumA = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 1.08, 12), M.rust); drumA.position.set(60.1, .54, 14.95); scene.add(drumA);
      regCollider(drumA, 60.1, 14.95, .8, .8, 0, 1.08, { cover: true, kind: 'lowcover' });
      const drumB = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 1.08, 12), M.darkMetal); drumB.position.set(60.95, .54, 15.1); scene.add(drumB);
      regCollider(drumB, 60.95, 15.1, .8, .8, 0, 1.08, { cover: true, kind: 'lowcover' });
      addCrate(56.2, 19.2, 1.1, 1.0, true, M.concreteDark, false);
      addSign(scene, 'EAST PIER 07', '东栈桥 · 载具登乘区 · VEHICLE BAY', '#63e5ea', '#0a1215', 47.9, 5.46, 17, 6.4, 1.15, -Math.PI / 2);
      addSign(scene, 'BERTH B', '快艇泊位 · PATROL BOAT', '#f0ad2f', '#0b1215', 60.85, 2.5, 19.2, 2.9, .8, 0);
      // rubber boat & fenders moored off the south side (decor, outside walk area)
      decor(4.6, .65, 2.0, 66.2, -.28, 10.8, M.rubber); decor(1.4, .9, 1.2, 66.8, .1, 10.8, M.darkMetal);
    })();

    buildJungleIsland(world);
    buildColliderIndex(world);
    mergeStaticWorld(world);
    buildNav(world);
    buildCoverPoints(world);
    return world;

    // Local helpers needing closure state
    function addDecorCrate(x, baseY, z, size, h, mat) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(size, h, size), mat); m.position.set(x, baseY + h / 2, z); scene.add(m); return m;
    }
    function addCrate(x, z, size = 1.2, h = 1.15, cover = true, mat = M.wood, destructible = false) {
      const c = addBox({ x, z, w: size, d: size, h, mat, cover, kind: 'lowcover', destructible, hp: 95, name: 'crate' });
      if (destructible) {
        // slat accents as children so hiding the parent hides all
        [[0, h / 2 + .01, size * .46, size + .07, .09], [0, -h / 2 + .01, size * .46, size + .07, .09]].forEach(([cx, cy, cz, cw]) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(cw, .1, .08), M.steel); m.position.set(cx, cy, cz); c.mesh.add(m);
          const m2 = m.clone(); m2.position.z = -cz; c.mesh.add(m2);
        });
      }
      return c;
    }
  }


  // --------------------------------------------------------------------------
  // Static world batching: merge opaque, untextured-by-draw-call meshes that
  // share a material into one BufferGeometry. Cuts draw calls dramatically on
  // integrated GPUs (Intel UHD). Colliders stay logical AABBs; destructibles and
  // animated/transparent decals are excluded so gameplay behaviour is unchanged.
  // v6 perf: bucket colliders by 8m X-slices so floor / collision / LOS queries only scan nearby columns.
  function buildColliderIndex(world) {
    const cell = 8, x0 = world.bounds.minX - 4, x1 = world.bounds.maxX + 4;
    const cols = Math.max(1, Math.ceil((x1 - x0) / cell) + 1);
    const buckets = Array.from({ length: cols }, () => []);
    for (const c of world.colliders) {
      let i0 = Math.floor((c.minX - x0) / cell), i1 = Math.floor((c.maxX - x0) / cell);
      if (i0 < 0) i0 = 0; if (i1 >= cols) i1 = cols - 1; if (i1 < i0) continue;
      for (let i = i0; i <= i1; i++) buckets[i].push(c);
    }
    world.colGrid = { cell, inv: 1 / cell, x0, cols, buckets };
  }

  // --------------------------------------------------------------------------
  function mergeStaticWorld(world) {
    const scene = world.scene;
    const excluded = new Set();
    const addTree = (o) => { if (o && o.traverse) o.traverse(n => excluded.add(n)); };
    for (const c of world.destructibles) addTree(c.mesh);
    for (const d of world.zoneDecals) excluded.add(d);
    scene.updateMatrixWorld(true);
    const buckets = new Map();
    for (const o of scene.children.slice()) {
      if (!o.isMesh || o.isInstancedMesh || excluded.has(o)) continue;
      if (o.children && o.children.length) continue;
      const g = o.geometry, m = o.material;
      if (!g || !g.isBufferGeometry || !m || Array.isArray(m)) continue;
      if (m.isShaderMaterial || m.transparent || m.depthWrite === false) continue;
      if (m.isMeshBasicMaterial && m.map) continue;           // signs / decals: unique canvases
      if (o.userData.holo || o.userData.noMerge) continue;
      if (!g.attributes.position || !g.attributes.normal) continue;
      if (g.morphAttributes && Object.keys(g.morphAttributes).length) continue;
      let b = buckets.get(m); if (!b) buckets.set(m, b = []);
      b.push(o);
    }
    let mergedDraws = 0, sourceMeshes = 0;
    for (const [mat, list] of buckets) {
      if (list.length < 2) continue;
      let total = 0;
      for (const o of list) { const g = o.geometry; total += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
      let vOff = 0; const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), nm = new THREE.Matrix3();
      for (const o of list) {
        const g = o.geometry; const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, idx = g.index;
        o.updateMatrix(); nm.getNormalMatrix(o.matrix);
        const count = idx ? idx.count : p.count;
        for (let i = 0; i < count; i++) {
          const vi = idx ? idx.getX(i) : i; const k = vOff + i;
          v3.fromBufferAttribute(p, vi).applyMatrix4(o.matrix);
          if (!Number.isFinite(v3.x + v3.y + v3.z)) v3.set(0, 0, 0);
          pos[k * 3] = v3.x; pos[k * 3 + 1] = v3.y; pos[k * 3 + 2] = v3.z;
          n3.fromBufferAttribute(n, vi).applyMatrix3(nm).normalize();
          nor[k * 3] = n3.x; nor[k * 3 + 1] = n3.y; nor[k * 3 + 2] = n3.z;
          if (u) { uv[k * 2] = u.getX(vi); uv[k * 2 + 1] = u.getY(vi); }
        }
        vOff += count; sourceMeshes++;
      }
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      mg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      mg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      mg.computeBoundingSphere(); mg.computeBoundingBox();
      const merged = new THREE.Mesh(mg, mat);
      merged.matrixAutoUpdate = false; merged.frustumCulled = true; merged.userData.merged = true;
      merged.castShadow = false; merged.receiveShadow = false;
      scene.add(merged); mergedDraws++;
      for (const o of list) scene.remove(o);
    }
    world.mergeStats = { mergedDraws, sourceMeshes, savedCalls: sourceMeshes - mergedDraws };
  }

  // --------------------------------------------------------------------------
  // Navigation grid + A* pathfinding
  // --------------------------------------------------------------------------
  function buildNav(world) {
    // v6: nav grid spans the harbor, east pier and jungle island; water cells are blocked.
    const cell = 1.5, minX = -47.25, maxX = 150.75, minZ = -40.5, maxZ = 99.0;
    const cols = Math.round((maxX - minX) / cell) + 1, rows = Math.round((maxZ - minZ) / cell) + 1;
    const blocked = new Uint8Array(cols * rows);
    const navCols = world.colliders.filter(co => co.solid && co.navBlock !== false && co.kind !== 'step' && co.kind !== 'roof' && co.kind !== 'elevated' && co.top > 0.55 && co.bottom < 1.6);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = minX + c * cell, z = minZ + r * cell;
      let b = onLandXZ(x, z) ? 0 : 1;
      if (!b) for (let k = 0; k < navCols.length; k++) {
        const co = navCols[k];
        if (x > co.minX - .42 && x < co.maxX + .42 && z > co.minZ - .42 && z < co.maxZ + .42) { b = 1; break; }
      }
      blocked[r * cols + c] = b;
    }
    world.nav = { cell, minX, minZ, maxX, maxZ, cols, rows, blocked };
  }
  function navCell(nav, x, z) {
    const c = clamp(Math.round((x - nav.minX) / nav.cell), 0, nav.cols - 1);
    const r = clamp(Math.round((z - nav.minZ) / nav.cell), 0, nav.rows - 1);
    return { c, r, idx: r * nav.cols + c };
  }
  function navBlockedAt(x, z) {
    const nav = G.world.nav; if (x < nav.minX || x > nav.maxX || z < nav.minZ || z > nav.maxZ) return true;
    const { idx } = navCell(nav, x, z); return !!nav.blocked[idx];
  }
  function navNearestFree(x, z, maxRing = 8) {
    const nav = G.world.nav; const { c, r } = navCell(nav, x, z);
    if (!nav.blocked[r * nav.cols + c]) return { x: nav.minX + c * nav.cell, z: nav.minZ + r * nav.cell, c, r };
    for (let ring = 1; ring <= maxRing; ring++) {
      let best = null, bd = Infinity;
      for (let dr = -ring; dr <= ring; dr++) for (let dc = -ring; dc <= ring; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
        const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= nav.cols || rr >= nav.rows) continue;
        if (nav.blocked[rr * nav.cols + cc]) continue;
        const nx = nav.minX + cc * nav.cell, nz = nav.minZ + rr * nav.cell; const d = Math.hypot(nx - x, nz - z);
        if (d < bd) { bd = d; best = { x: nx, z: nz, c: cc, r: rr }; }
      }
      if (best) return best;
    }
    return { x: nav.minX + c * nav.cell, z: nav.minZ + r * nav.cell, c, r };
  }
  function navLineClear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az); const n = Math.max(1, Math.ceil(d / 0.45));
    for (let i = 1; i < n; i++) { const t = i / n; if (navBlockedAt(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
    return true;
  }
  let _navScratch = null;
  function navFindPath(from, to) {
    const nav = G.world.nav; if (!nav) return null;
    const start = navNearestFree(from.x, from.z, 3), goal = navNearestFree(to.x, to.z, 6);
    const startIdx = start.r * nav.cols + start.c, goalIdx = goal.r * nav.cols + goal.c;
    if (startIdx === goalIdx) return [{ x: to.x, z: to.z }];
    const N = nav.cols * nav.rows;
    let sc = _navScratch;
    if (!sc || sc.N !== N) { sc = _navScratch = { N, g: new Float32Array(N), came: new Int32Array(N), closed: new Uint8Array(N), heap: [] }; }
    const gScore = sc.g.fill(Infinity), came = sc.came.fill(-1), closed = sc.closed.fill(0), heap = (sc.heap.length = 0, sc.heap); // reusable typed arrays (no per-call GC)
    const push = (f, idx) => { heap.push([f, idx]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = i * 2 + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const hr = (c, r) => { const dc = Math.abs(c - goal.c), dr = Math.abs(r - goal.r); return (Math.max(dc, dr) + 0.4142 * Math.min(dc, dr)); };
    gScore[startIdx] = 0; push(hr(start.c, start.r), startIdx);
    let found = false, iters = 0;
    while (heap.length && iters++ < 9000) {
      const [, idx] = pop(); if (closed[idx]) continue; closed[idx] = 1;
      if (idx === goalIdx) { found = true; break; }
      const c = idx % nav.cols, r = (idx / nav.cols) | 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue; const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= nav.cols || rr >= nav.rows) continue;
        const ni = rr * nav.cols + cc; if (closed[ni] || nav.blocked[ni]) continue;
        if (dc && dr) { if (nav.blocked[r * nav.cols + cc] || nav.blocked[rr * nav.cols + c]) continue; }
        const step = dc && dr ? 1.4142 : 1; const ng = gScore[idx] + step;
        if (ng < gScore[ni]) { gScore[ni] = ng; came[ni] = idx; push(ng + hr(cc, rr), ni); }
      }
    }
    if (!found) return null;
    const cells = []; let cur = goalIdx, guard = 0;
    while (cur !== -1 && guard++ < 5000) { cells.push(cur); if (cur === startIdx) break; cur = came[cur]; }
    cells.reverse();
    let pts = cells.map(i => ({ x: nav.minX + (i % nav.cols) * nav.cell, z: nav.minZ + ((i / nav.cols) | 0) * nav.cell }));
    pts[pts.length - 1] = { x: to.x, z: to.z };
    // string pulling
    const out = []; let i = 0; let guard2 = 0;
    while (i < pts.length - 1 && guard2++ < 400) {
      let j = pts.length - 1;
      while (j > i + 1 && !navLineClear(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) j--;
      out.push(pts[j]); i = j;
    }
    if (!out.length) out.push(pts[pts.length - 1]);
    return out;
  }

  // --------------------------------------------------------------------------
  // Cover point generation & queries
  // --------------------------------------------------------------------------
  function buildCoverPoints(world) {
    const pts = [];
    const B = world.bounds;
    for (const c of world.covers) {
      const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2, hw = (c.maxX - c.minX) / 2, hd = (c.maxZ - c.minZ) / 2;
      const sides = [
        { nx: 0, nz: -1, ox: 0, oz: -(hd + 0.95), px: 1, pz: 0, len: hw },
        { nx: 0, nz: 1, ox: 0, oz: hd + 0.95, px: 1, pz: 0, len: hw },
        { nx: -1, nz: 0, ox: -(hw + 0.95), oz: 0, px: 0, pz: 1, len: hd },
        { nx: 1, nz: 0, ox: hw + 0.95, oz: 0, px: 0, pz: 1, len: hd }
      ];
      for (const s of sides) {
        const fracs = s.len > 1.8 ? [-0.55, 0, 0.55] : [0];
        for (const f of fracs) {
          const x = cx + s.ox + s.px * s.len * f * 0.75, z = cz + s.oz + s.pz * s.len * f * 0.75;
          if (x < B.minX + 1.5 || x > B.maxX - 1.5 || z < B.minZ + 1.5 || z > B.maxZ - 1.5) continue;
          if (navBlockedAt(x, z)) continue;
          // avoid points on top of elevated colliders
          const fl = BP.floorAt ? BP.floorAt(x, z, 0.1) : 0; if (fl > 0.45) continue;
          pts.push({ x, z, y: fl, cx, cz, nx: s.nx, nz: s.nz, cover: c, owner: null, id: pts.length });
        }
      }
    }
    world.coverPoints = pts;
  }
  // Choose a spot behind a cover relative to a threat.
  function findCoverPoint(from, threat, opts = {}) {
    const world = G.world, pts = world.coverPoints;
    if (!pts || !pts.length) return null;
    const minPref = opts.minDist || 5, maxPref = opts.maxRange || 38, maxTravel = opts.maxTravel || 28;
    let best = null, bestScore = -Infinity;
    const dxTP = threat.x - from.x, dzTP = threat.z - from.z, distFromThreat = Math.hypot(dxTP, dzTP) || 1;
    for (let k = 0; k < 70; k++) {
      const p = pts[(Math.random() * pts.length) | 0];
      if (p.owner && p.owner !== opts.self && p.owner.alive) continue;
      if (p.cover && p.cover.destroyed) continue;
      if (opts.exclude && opts.exclude.has(p.id)) continue;
      if (opts.within && Math.hypot(p.x - opts.within.x, p.z - opts.within.z) > opts.within.r) continue;
      const dc = Math.hypot(p.x - from.x, p.z - from.z); if (dc > maxTravel) continue;
      const dt = Math.hypot(p.x - threat.x, p.z - threat.z);
      if (dt < minPref || dt > maxPref) continue;
      // cover point must be on the far side of the object from the threat
      const tc = Math.hypot(p.cx - threat.x, p.cz - threat.z) || 1;
      const toCoverX = (p.cx - threat.x) / tc, toCoverZ = (p.cz - threat.z) / tc;
      const dot = p.nx * toCoverX + p.nz * toCoverZ; // normal points away from cover toward the point
      const behind = -dot; // point is beyond cover from threat when dot(normal, dirThreatToCover) > 0
      if (dot < 0.35) continue;
      const dObj = opts.objective ? Math.hypot(p.x - opts.objective.x, p.z - opts.objective.z) : 0;
      let score = -dc * 0.28 - Math.abs(dt - (opts.prefDist || 16)) * 0.2 + dot * 3.5;
      if (opts.objective) score -= dObj * 0.12;
      if (opts.avoid && Math.hypot(p.x - opts.avoid.x, p.z - opts.avoid.z) < 6) score -= 5;
      score += rand(-1.4, 1.4);
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best;
  }

  // Floor height: max top of colliders under point that can be stepped onto from currentY.
  function floorAt(x, z, currentY = 0, stepUp = 0.42) {
    let f = 0;
    if (!G.world) return 0;
    const list = G.world.colGrid ? G.world.colGrid : null;
    const cb = (c) => {
      if (!c.solid || c.destroyed || !c.standable) return;
      if (c.top > currentY + stepUp + 0.02) return;
      if (x < c.minX - 0.16 || x > c.maxX + 0.16 || z < c.minZ - 0.16 || z > c.maxZ + 0.16) return;
      if (c.top > f) f = c.top;
    };
    if (list) {
      let i0 = Math.floor((x - 0.16 - list.x0) * list.inv), i1 = Math.floor((x + 0.16 - list.x0) * list.inv);
      if (i0 < 0) i0 = 0; if (i1 >= list.cols) i1 = list.cols - 1;
      if (i0 === i1) { const b = list.buckets[i0]; for (let j = 0; j < b.length; j++) cb(b[j]); }
      else { const seen = ++_ptStamp; for (let ci = i0; ci <= i1; ci++) { const b = list.buckets[ci]; for (let j = 0; j < b.length; j++) { const c = b[j]; if (c._ps === seen) continue; c._ps = seen; cb(c); } } }
    } else { const cols = G.world.colliders; for (let i = 0; i < cols.length; i++) cb(cols[i]); }
    return f;
  }
  let _ptStamp = 0;
  // Horizontal collision test at a position with given feet height.
  function collidesAt(x, z, feetY, height, radius = 0.34, stepUp = 0.42) {
    if (!G.world) return false;
    const W = G.world.bounds;
    if (x < W.minX + 1.2 || x > W.maxX - 1.2 || z < W.minZ + 1.2 || z > W.maxZ - 1.2) return true;
    // v6: land predicate — players, ground AI and tanks cannot walk on open water (helicopters/aircraft at altitude are unaffected)
    if (feetY < 0.9 && !onLandXZ(x, z)) return true;
    const grid = G.world.colGrid;
    const test = (c) => {
      if (!c.solid || c.destroyed) return false;
      if (c.top <= feetY + stepUp + 0.02) return false;
      if (c.bottom >= feetY + height) return false;
      return (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ);
    };
    if (grid) {
      let i0 = Math.floor((x - radius - grid.x0) * grid.inv), i1 = Math.floor((x + radius - grid.x0) * grid.inv);
      if (i0 < 0) i0 = 0; if (i1 >= grid.cols) i1 = grid.cols - 1;
      if (i0 === i1) { const b = grid.buckets[i0]; for (let j = 0; j < b.length; j++) if (test(b[j])) return true; }
      else { const seen = ++_ptStamp; for (let ci = i0; ci <= i1; ci++) { const b = grid.buckets[ci]; for (let j = 0; j < b.length; j++) { const c = b[j]; if (c._ps === seen) continue; c._ps = seen; if (test(c)) return true; } } }
      return false;
    }
    const cols = G.world.colliders;
    for (let i = 0; i < cols.length; i++) if (test(cols[i])) return true;
    return false;
  }

  // --------------------------------------------------------------------------
  // Showcase scene (menu / armory 3D gun preview)
  // --------------------------------------------------------------------------
  function buildShowScene() {
    const THREE = window.THREE;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05090b);
    scene.fog = new THREE.FogExp2(0x05090b, 0.12);
    const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.05, 40);
    camera.position.set(0, 0.4, 4.55); camera.lookAt(0, 0.08, 0);
    G.showScene = scene; G.showCamera = camera;

    scene.add(new THREE.HemisphereLight(0x8fb5c9, 0x1c2327, 2.0));
    const key = new THREE.DirectionalLight(0xffe0bc, 3.4); key.position.set(-2.0, 3.5, 4.5); scene.add(key);
    const rim = new THREE.DirectionalLight(0x3ed8e2, 2.8); rim.position.set(3.5, 1.5, -3); scene.add(rim);
    const front = new THREE.DirectionalLight(0xbfe0ee, 1.6); front.position.set(2.6, 0.8, 4.2); scene.add(front);
    const fill = new THREE.PointLight(0xff9d3c, 18, 10, 1.8); fill.position.set(-2.2, 0.6, 2.0); scene.add(fill);

    // Backdrop slabs / technical arc
    const M = {
      dark: new THREE.MeshStandardMaterial({ color: 0x10181c, roughness: 0.55, metalness: 0.55 }),
      mid: new THREE.MeshStandardMaterial({ color: 0x1c2a30, roughness: 0.6, metalness: 0.35 }),
      line: new THREE.MeshBasicMaterial({ color: 0x53cdd3, toneMapped: false }),
      amber: new THREE.MeshBasicMaterial({ color: 0xf0a72e, toneMapped: false }),
      floor: new THREE.MeshStandardMaterial({ color: 0x0b1012, roughness: 0.36, metalness: 0.45 })
    };
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), M.floor); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.15; scene.add(floor);
    const grid = new THREE.GridHelper(30, 30, 0x25434a, 0x132126); grid.position.y = -1.14; grid.material.transparent = true; grid.material.opacity = 0.45; scene.add(grid);
    // big architectural ribs behind the gun
    for (let i = 0; i < 4; i++) {
      const a = new THREE.Mesh(new THREE.TorusGeometry(2.7 + i * 0.5, 0.028, 6, 64, Math.PI * 1.15), i === 0 ? M.line : M.mid);
      a.position.set(0, 0.1, -3.2 - i * 0.4); a.rotation.z = -Math.PI * 0.58; scene.add(a);
    }
    const slabA = new THREE.Mesh(new THREE.BoxGeometry(0.75, 3.4, 0.55), M.dark); slabA.position.set(-2.9, -0.2, -2.2); slabA.rotation.z = -0.26; scene.add(slabA);
    const slabB = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.5, 0.55), M.mid); slabB.position.set(2.3, 0.55, -2.6); slabB.rotation.z = 0.34; scene.add(slabB);
    const slabC = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 0.8), M.dark); slabC.position.set(-1.8, 0.7, -2.0); slabC.rotation.z = 0.4; scene.add(slabC);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 4.4, 0.06), M.line); beam.position.set(-2.45, 0.0, -2.1); beam.rotation.z = 0.52; scene.add(beam);
    for (let i = 0; i < 7; i++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22 + (i % 3) * 0.12, 0.03), i % 2 ? M.amber : M.mid);
      tick.position.set(-3.0 + i * 0.11, -0.72 + (i % 3) * 0.02, -1.5); scene.add(tick);
    }

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.55, 0.18, 56), M.dark); pedestal.position.set(1.15, -0.98, 0); scene.add(pedestal);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.018, 6, 72), M.amber); ring.rotation.x = Math.PI / 2; ring.position.set(1.15, -0.87, 0); scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.012, 6, 72, Math.PI * 1.45), M.line); ring2.rotation.x = Math.PI / 2; ring2.position.set(1.15, -0.86, 0); scene.add(ring2);

    // Floating dust / embers
    const ptGeo = new THREE.BufferGeometry(); const pa = [];
    for (let i = 0; i < 140; i++) pa.push(rand(-6, 6), rand(-0.8, 3.2), rand(-4, 2));
    ptGeo.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3));
    const dust = new THREE.Points(ptGeo, new THREE.PointsMaterial({ color: 0x7fb6c1, size: 0.025, transparent: true, opacity: 0.55 }));
    scene.add(dust);

    const gunSlot = new THREE.Group(); scene.add(gunSlot);
    const preview = { scene, camera, gunSlot, pedestal, ring, ring2, dust, side: 'menu', layoutX: 1.15, lastModelKey: '' };
    G.showPreview = preview;
    setShowLayout('menu');
    return preview;
  }
  function setShowLayout(side) {
    const p = G.showPreview; if (!p) return;
    p.side = side; p.layoutX = side === 'menu' ? 0.86 : -1.02;
    p.pedestal.position.x = p.layoutX; p.ring.position.x = p.layoutX; p.ring2.position.x = p.layoutX;
  }
  function updateShowcase(dt, t) {
    const p = G.showPreview; if (!p) return;
    // gentle drift
    p.gunSlot.position.x = BP.damp(p.gunSlot.position.x, p.layoutX, 5, dt);
    p.gunSlot.position.y = 0.02 + Math.sin(t * 0.9) * 0.025;
    p.gunSlot.rotation.y = -1.02 + Math.sin(t * 0.33) * 0.10 + (p.side === 'menu' ? 0.06 : 0.0);
    p.gunSlot.rotation.x = 0.045 + Math.sin(t * 0.6) * 0.012;
    p.gunSlot.rotation.z = Math.sin(t * 0.45) * 0.025;
    p.ring.rotation.z += dt * 0.15; p.ring2.rotation.z -= dt * 0.3;
    p.dust.rotation.y += dt * 0.01; p.dust.position.y = Math.sin(t * 0.2) * 0.08;
  }
  function setShowWeapon(weaponId, atts) {
    const p = G.showPreview; if (!p) return;
    const key = weaponId + ':' + JSON.stringify(atts || {});
    if (p.lastModelKey === key && p.gunSlot.children.length) return;
    p.lastModelKey = key;
    while (p.gunSlot.children.length) { const c = p.gunSlot.children.pop(); c.traverse?.(o => { if (o.geometry && o.geometry !== undefined) { /* shared materials, unique geos */ } }); }
    const built = BP.buildWeaponModel(weaponId, atts || {});
    const g = built.group;
    // Center the gun on its visual bounds (x,z) so it floats nicely.
    g.rotation.set(0, 0, 0);
    const pivot = new THREE.Group(); pivot.add(g);
    // put gun forward of pedestal, slightly rotated
    g.position.set(0, 0.02, 0);
    const box3 = new THREE.Box3().setFromObject(g); const size = box3.getSize(new THREE.Vector3()); const center = box3.getCenter(new THREE.Vector3());
    g.position.x -= center.x; g.position.y -= center.y; g.position.z -= center.z;
    const scale = 2.75 / Math.max(1.0, Math.min(1.9, size.z));
    pivot.scale.setScalar(Math.min(3.1, scale * 0.74));
    p.gunSlot.add(pivot);
    p.gunSlot.position.set(p.layoutX, 0.02, 0);
  }

  BP.initRender = initRender; BP.onResize = onResize; BP.buildWorld = buildWorld; BP.buildShowScene = buildShowScene;
  BP.setShowLayout = setShowLayout; BP.updateShowcase = updateShowcase; BP.setShowWeapon = setShowWeapon;
  BP.navCell = navCell; BP.navBlockedAt = navBlockedAt; BP.navNearestFree = navNearestFree; BP.navLineClear = navLineClear; BP.navFindPath = navFindPath;
  BP.findCoverPoint = findCoverPoint; BP.floorAt = floorAt; BP.collidesAt = collidesAt; BP.onLand = onLandXZ; BP.ISLAND = ISLAND; BP.signTexture = signTexture; BP.containerMat = containerMat; BP.TEX = TEX;
})();