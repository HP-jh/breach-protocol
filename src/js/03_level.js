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
    const camera = new THREE.PerspectiveCamera(88, window.innerWidth / window.innerHeight, 0.07, 2800);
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

    // v7 realistic terrain / foliage / structures textures
    TEX.sand = ctex(256, 256, (x, w, h) => {
      x.fillStyle = '#8f8360'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 3200; i++) { const v = randInt(-18, 22); x.fillStyle = `rgba(${143 + v},${131 + v},${96 + v},${rand(.08, .32)})`; const s = rand(1, 3.2); x.fillRect(rand(w), rand(h), s, s); }
      for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(72,66,48,${rand(.04, .12)})`; x.lineWidth = rand(2, 8); x.beginPath(); const yy = rand(h); x.moveTo(0, yy); x.bezierCurveTo(w * .35, yy + rand(-12, 12), w * .7, yy + rand(-12, 12), w, yy + rand(-8, 8)); x.stroke(); }
      for (let i = 0; i < 90; i++) { x.fillStyle = 'rgba(224,213,180,.35)'; x.beginPath(); x.arc(rand(w), rand(h), rand(.5, 1.5), 0, 6.283); x.fill(); }
    }, 1, 1);
    TEX.jungleGround = ctex(256, 256, (x, w, h) => {
      x.fillStyle = '#263a25'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { const g = randInt(24, 64); x.fillStyle = `rgba(${g},${g + 22},${g + 8},${rand(.18, .42)})`; x.beginPath(); x.ellipse(rand(w), rand(h), rand(8, 34), rand(5, 18), rand(6.28), 0, 6.283); x.fill(); }
      for (let i = 0; i < 1800; i++) { x.fillStyle = `rgba(${randInt(18, 76)},${randInt(34, 96)},${randInt(16, 50)},${rand(.2, .5)})`; x.fillRect(rand(w), rand(h), rand(1, 3), rand(1, 3)); }
      for (let i = 0; i < 90; i++) { const bx = rand(w), by = rand(h), a = rand(6.28), l = rand(4, 12); x.strokeStyle = `rgba(${randInt(88, 132)},${randInt(70, 96)},${randInt(38, 56)},${rand(.35, .7)})`; x.lineWidth = rand(.8, 2); x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l); x.stroke(); }
      for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(12,22,14,${rand(.1, .24)})`; x.beginPath(); x.ellipse(rand(w), rand(h), rand(14, 40), rand(6, 16), rand(6.28), 0, 6.283); x.fill(); }
    }, 1, 1);
    TEX.mud = ctex(256, 256, (x, w, h) => {
      x.fillStyle = '#3a3120'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(${randInt(38, 74)},${randInt(31, 58)},${randInt(18, 34)},${rand(.2, .5)})`; x.beginPath(); x.ellipse(rand(w), rand(h), rand(8, 30), rand(3, 12), rand(3.14), 0, 6.283); x.fill(); }
      for (let i = 0; i < 16; i++) { x.strokeStyle = `rgba(18,16,10,${rand(.25, .55)})`; x.lineWidth = rand(2, 5); x.beginPath(); const yy = rand(h); x.moveTo(0, yy); x.bezierCurveTo(w * .3, yy + rand(-8, 8), w * .7, yy + rand(-8, 8), w, yy + rand(-5, 5)); x.stroke(); }
      for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(112,98,62,${rand(.12, .35)})`; x.fillRect(rand(w), rand(h), rand(1, 3), rand(1, 2)); }
    }, 1, 1);
    TEX.thatch = ctex(128, 128, (x, w, h) => {
      x.fillStyle = '#6e5a32'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 240; i++) { x.strokeStyle = `rgba(${randInt(92, 150)},${randInt(74, 118)},${randInt(38, 66)},${rand(.4, .8)})`; x.lineWidth = rand(1, 2.2); const sx = rand(w), sy = rand(h); x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + rand(-4, 4), sy + rand(8, 22)); x.stroke(); }
      for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(34,26,14,.55)'; x.fillRect(0, 18 + i * 28, w, 3); }
    }, 1, 1);
    TEX.bark = ctex(128, 128, (x, w, h) => {
      x.fillStyle = '#4a3a29'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 120; i++) { x.strokeStyle = `rgba(${randInt(20, 48)},${randInt(18, 38)},${randInt(12, 26)},${rand(.3, .7)})`; x.lineWidth = rand(1, 3); const sx = rand(w); x.beginPath(); x.moveTo(sx, 0); x.bezierCurveTo(sx + rand(-5, 5), h * .3, sx + rand(-5, 5), h * .7, sx + rand(-4, 4), h); x.stroke(); }
      for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(96,118,66,${rand(.12, .3)})`; x.fillRect(rand(w), rand(h), rand(2, 8), rand(2, 5)); }
    }, 1, 1);
    TEX.camo = ctex(128, 128, (x, w, h) => {
      x.fillStyle = '#34442e'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { x.fillStyle = ['#1d281c', '#4d5d3a', '#665b3e', '#293525'][i % 4]; x.beginPath(); x.ellipse(rand(w), rand(h), rand(10, 28), rand(6, 15), rand(6.28), 0, 6.283); x.fill(); }
    }, 1, 1);
    TEX.corrugated = ctex(128, 128, (x, w, h) => {
      x.fillStyle = '#4b5550'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 8) { x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(i, 0, 2, h); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(i + 4, 0, 3, h); }
      for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(112,62,34,${rand(.1, .35)})`; x.fillRect(rand(w), rand(h), rand(2, 5), rand(8, 40)); }
    }, 1, 1);
    TEX.leaf = ctex(128, 128, (x, w, h) => {
      x.fillStyle = '#1e3c26'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${randInt(22, 62)},${randInt(58, 108)},${randInt(30, 58)},${rand(.3, .7)})`; x.beginPath(); x.ellipse(rand(w), rand(h), rand(6, 18), rand(3, 8), rand(6.28), 0, 6.283); x.fill(); }
      for (let i = 0; i < 24; i++) { x.strokeStyle = 'rgba(150,190,112,.18)'; x.lineWidth = 1; x.beginPath(); x.moveTo(rand(w), rand(h)); x.lineTo(rand(w), rand(h)); x.stroke(); }
    }, 1, 1);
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
    jammer: { x: 126.8, z: 92.2 },
    crates: [[99.2, 75.8], [110.2, 62.8], [120.8, 92.8]],
    intel: [[103.8, 82.2], [135.2, 82.6], [116.6, 60.2]],
    ieds: [[103.6, 73.0], [108.6, 66.9], [110.4, 70.8], [118.6, 70.6], [125.8, 71.2], [129.0, 80.8], [124.6, 86.8]]
  };
  const ISLAND_TRAIL = [[99.2,72.2],[101.8,71.0],[104.5,70.2],[107.2,69.2],[110.2,68.4],[112.6,66.6],[114.6,64.8],[117.4,65.8],[120.0,67.4],[122.6,70.4],[125.2,73.2],[127.2,76.2],[126.2,79.6],[124.2,82.8],[121.8,85.8],[121.5,89.5]];
  const ISLAND_KNOLLS = [[108.4,84.0,4.3,1.55],[113.6,73.6,3.1,0.95],[133.2,68.6,4.4,1.65],[118.4,58.4,3.2,1.0],[126.6,65.6,3.0,0.85],[115.6,81.4,5.2,1.15]];
  const ISLAND_FLATS = [[99.2,72.2,7.6],[114.6,64.5,7.8],[128.0,76.0,10.2],[121.5,89.5,8.0]];
  function islandMul(a) {
    return 1 + 0.060 * Math.sin(a * 3 + 0.7) + 0.032 * Math.sin(a * 5 - 1.2) + 0.022 * Math.cos(a * 7 + 0.3) + 0.015 * Math.sin(a * 11 + 1.9);
  }
  function trailDist(x, z) {
    let best = 1e9; const T = ISLAND_TRAIL;
    for (let i = 0; i < T.length - 1; i++) {
      const a = T[i], b = T[i + 1]; const vx = b[0] - a[0], vz = b[1] - a[1]; const L2 = vx * vx + vz * vz || 1;
      let t = ((x - a[0]) * vx + (z - a[1]) * vz) / L2; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (a[0] + vx * t), z - (a[1] + vz * t)); if (d < best) best = d;
    }
    return best;
  }
  // ==========================================================================
  // v0.17: EXPANDED OPEN THEATER (600 × 540 m) + 5 landable outer islands.
  // The base harbor / jungle island remain the mission heart; outer islands are
  // streamed in as lazy chunks with analytic terrain + procedural props.
  // ==========================================================================
  const WORLD_BOUNDS = { minX: -240, maxX: 360, minZ: -240, maxZ: 300 };
  const CHUNK_SIZE = 96;
  const OUTER_ISLANDS = [
    { id: 'northwatch', name: '北望岛', en: 'NORTHWATCH', zone: 'NW', x: 228, z: 128, rx: 44, rz: 32, h: 6.4, flatH: 3.4, seed: 1.3 },
    { id: 'eastgate', name: '东门礁', en: 'EASTGATE', zone: 'EG', x: 302, z: 18, rx: 30, rz: 22, h: 4.6, flatH: 2.4, seed: 2.4 },
    { id: 'tempest', name: '风暴礁', en: 'TEMPEST', zone: 'TC', x: 112, z: 232, rx: 40, rz: 28, h: 5.8, flatH: 3.0, seed: 3.7 },
    { id: 'southsand', name: '南沙洲', en: 'SOUTH SANDBAR', zone: 'SS', x: -146, z: -150, rx: 36, rz: 26, h: 4.8, flatH: 2.5, seed: 4.2 },
    { id: 'westreef', name: '西礁岛', en: 'WEST REEF', zone: 'WR', x: -152, z: 162, rx: 44, rz: 32, h: 6.0, flatH: 3.2, seed: 5.5 }
  ];
  function outerMul(a, oi) {
    return 1 + 0.070 * Math.sin(a * 3 + oi.seed) + 0.040 * Math.sin(a * 5 + oi.seed * 2.1)
      + 0.025 * Math.cos(a * 7 - oi.seed) + 0.014 * Math.sin(a * 11 + oi.seed * 3.1);
  }
  for (const oi of OUTER_ISLANDS) {
    const len = Math.hypot(oi.x, oi.z) || 1;
    const lx = oi.x - (oi.x / len) * oi.rx * 0.78, lz = oi.z - (oi.z / len) * oi.rz * 0.78;
    oi.landing = { x: lx, z: lz };
    oi.flats = [
      { x: oi.x, z: oi.z, r: 15.5, h: oi.flatH },
      { x: lx, z: lz, r: 10.0, h: 0.62 }
    ];
    oi.shapePts = [];
    for (let i = 0; i < 52; i++) {
      const a = (i / 52) * Math.PI * 2, m = outerMul(a, oi);
      oi.shapePts.push({ x: oi.x + Math.cos(a) * oi.rx * m, z: oi.z + Math.sin(a) * oi.rz * m });
    }
    oi.landmarks = [];
  }
  function outerRaw(x, z, oi) {
    const dx = (x - oi.x) / oi.rx, dz = (z - oi.z) / oi.rz;
    if (Math.abs(dx) > 1.25 || Math.abs(dz) > 1.25) return -1.2;
    const r = Math.hypot(dx, dz); if (r > 1.25) return -1.2;
    const a = Math.atan2(dz, dx); const rN = r / (0.985 * outerMul(a, oi));
    if (rN >= 1) return -1.2;
    let h = oi.h * Math.pow(1 - rN, 1.35);
    h += (Math.sin(x * 0.47 + oi.seed) * 0.16 + Math.cos(z * 0.39 - oi.seed * 1.7) * 0.14
      + Math.sin((x + z) * 0.23 + oi.seed) * 0.10) * clamp(rN * 4, 0, 1);
    h = Math.max(0.02, h);
    for (let i = 0; i < oi.flats.length; i++) {
      const f = oi.flats[i], t = clamp((f.r + 1.8 - Math.hypot(x - f.x, z - f.z)) / 3.4, 0, 1);
      if (t > 0) h = h * (1 - t) + f.h * t;
    }
    h *= clamp((0.995 - rN) / 0.09, 0, 1);
    return Math.max(0, h);
  }
  function outerIslandAt(x, z) {
    for (let i = 0; i < OUTER_ISLANDS.length; i++) {
      const oi = OUTER_ISLANDS[i];
      const dx = (x - oi.x) / oi.rx, dz = (z - oi.z) / oi.rz;
      if (Math.abs(dx) > 1.22 || Math.abs(dz) > 1.22) continue;
      const r = Math.hypot(dx, dz); if (r > 1.22) continue;
      const a = Math.atan2(dz, dx);
      if (r <= 0.985 * outerMul(a, oi)) return oi;
    }
    return null;
  }
  function outerGroundH(x, z) {
    for (let i = 0; i < OUTER_ISLANDS.length; i++) {
      const h = outerRaw(x, z, OUTER_ISLANDS[i]);
      if (h > 0) return h;
    }
    return 0;
  }
  function terrainHeightAt(x, z) {
    let h = 0;
    if (x > 93 && x < 152 && z > 51 && z < 101) h = islandGroundH(x, z);
    const oh = outerGroundH(x, z);
    if (oh > h) h = oh;
    return h;
  }
  // Keep AI formation / flank waypoints on whatever land mass the commander stands on.
  function clampLand(x, z, refX, refZ) {
    const oi = outerIslandAt(refX, refZ);
    if (oi) {
      const cx = oi.x, cz = oi.z, rx = oi.rx * 0.82, rz = oi.rz * 0.82;
      let ux = (x - cx) / rx, uz = (z - cz) / rz; const l = Math.hypot(ux, uz);
      if (l > 0.96) { ux *= 0.96 / l; uz *= 0.96 / l; }
      return { x: cx + ux * rx, z: cz + uz * rz };
    }
    const jdx = (refX - ISLAND.x) / ISLAND.rx, jdz = (refZ - ISLAND.z) / ISLAND.rz;
    if (refX > 64 && Math.hypot(jdx, jdz) < 1.08) {
      return { x: clamp(x, ISLAND.x - 25, ISLAND.x + 25), z: clamp(z, ISLAND.z - 20, ISLAND.z + 20) };
    }
    if (refX >= -47.4 && refX <= 49.0 && refZ >= -40.2 && refZ <= 40.2) {
      return { x: clamp(x, -45.5, 45.5), z: clamp(z, -39.5, 39.5) };
    }
    const B = G.world ? G.world.bounds : WORLD_BOUNDS;
    return { x: clamp(x, B.minX + 3, B.maxX - 3), z: clamp(z, B.minZ + 3, B.maxZ - 3) };
  }

  function onLandXZ(x, z) {
    // harbor apron (ground slab reaches x=49.0) + east pier deck + irregular jungle island coast
    if (x >= -47.4 && x <= 49.0 && z >= -40.2 && z <= 40.2) {
      if (x > 47.2 && (z < 13.7 || z > 20.3)) return false;
      return true;
    }
    if (x >= 48.5 && x <= 62.5 && z >= 13.9 && z <= 20.1) return true;
    const dx = (x - ISLAND.x) / ISLAND.rx, dz = (z - ISLAND.z) / ISLAND.rz;
    const r = Math.hypot(dx, dz);
    if (r <= 1.28) { const a = Math.atan2(dz, dx); if (r <= 0.985 * islandMul(a)) return true; }
    return !!outerIslandAt(x, z);
  }
  function rawIslandHeight(x, z) {
    if (!onLandXZ(x, z) || x < 62) return 0;
    const dx = (x - ISLAND.x) / ISLAND.rx, dz = (z - ISLAND.z) / ISLAND.rz;
    const r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    const rN = r / (0.985 * islandMul(a));
    if (rN > 0.985) return 0;
    let h = 0;
    for (let i = 0; i < ISLAND_KNOLLS.length; i++) {
      const k = ISLAND_KNOLLS[i]; const kx = x - k[0], kz = z - k[1];
      h += k[3] * Math.exp(-(kx * kx + kz * kz) / (k[2] * k[2]) * 1.35);
    }
    h += 0.075 * Math.sin(x * 0.42 + z * 0.17) + 0.055 * Math.cos(z * 0.5 - x * 0.13) + 0.045 * Math.sin((x + z) * 0.7);
    if (h < 0) h = 0;
    h *= clamp((0.995 - rN) / 0.2, 0, 1); // taper gently to the beach
    // flatten clearings, trail corridor and built areas so structures / combat stay level
    let flat = 1;
    for (let i = 0; i < ISLAND_FLATS.length; i++) { const c = ISLAND_FLATS[i]; const d = Math.hypot(x - c[0], z - c[1]); flat = Math.min(flat, clamp((d - c[2] + 1.0) / 3.2, 0, 1)); }
    flat = Math.min(flat, clamp((trailDist(x, z) - 1.25) / 2.4, 0, 1));
    // keep the landing beach / village approaches natural but walkable (cap slope)
    return Math.min(2.15, h * flat);
  }
  function buildIslandHeightGrid() {
    const g = { x0: 93.5, z0: 51.5, cell: 0.5, cols: 118, rows: 98, data: null };
    g.data = new Float32Array(g.cols * g.rows);
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      g.data[r * g.cols + c] = rawIslandHeight(g.x0 + c * g.cell, g.z0 + r * g.cell);
    }
    ISLAND.hgrid = g; ISLAND.rawHeight = rawIslandHeight;
  }
  function islandGroundH(x, z) {
    const g = ISLAND.hgrid; if (!g) return 0;
    const fx = (x - g.x0) / g.cell, fz = (z - g.z0) / g.cell;
    if (fx < 0 || fz < 0 || fx >= g.cols - 1 || fz >= g.rows - 1) return 0;
    const c0 = Math.floor(fx), r0 = Math.floor(fz), tx = fx - c0, tz = fz - r0;
    const d = g.data, i = r0 * g.cols + c0;
    const a = d[i] * (1 - tx) + d[i + 1] * tx, b = d[i + g.cols] * (1 - tx) + d[i + g.cols + 1] * tx;
    return a * (1 - tz) + b * tz;
  }

  function buildJungleIsland(world) {
    const scene = world.scene, M = world.M, IS = ISLAND;
    const decor = (...a) => world.decor(...a);
    const jm = (color, rough = 0.96, metal = 0.02) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    const tile = (t, rx, ry) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(rx, ry); return c; };
    buildIslandHeightGrid();
    const sandMat = new THREE.MeshStandardMaterial({ map: tile(TEX.sand, 0.16, 0.16), color: 0xbfb693, roughness: 0.98, metalness: 0.0 });
    const wetSandMat = new THREE.MeshStandardMaterial({ map: tile(TEX.sand, 0.14, 0.14), color: 0x7f7a63, roughness: 0.9, metalness: 0.0 });
    const grassMat = new THREE.MeshStandardMaterial({ map: tile(TEX.jungleGround, 0.115, 0.115), color: 0xc4d0b2, roughness: 0.97, metalness: 0.0 });
    const mudTrailMat = new THREE.MeshStandardMaterial({ map: tile(TEX.mud, 1, 1), color: 0x9b8b66, roughness: 0.86, metalness: 0.04 });
    const mudTerrainMat = new THREE.MeshStandardMaterial({ map: tile(TEX.mud, 0.18, 0.18), color: 0x8d7f60, roughness: 0.88, metalness: 0.03 });
    const puddleMat = new THREE.MeshPhongMaterial({ color: 0x16292b, specular: 0xa7c6cb, shininess: 96, transparent: true, opacity: 0.78 });
    const trunkMat = new THREE.MeshStandardMaterial({ map: tile(TEX.bark, 1.4, 2.2), color: 0xb8a58c, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ map: TEX.leaf, color: 0x9fc49d, roughness: 0.93 });
    const leafMat2 = new THREE.MeshStandardMaterial({ map: TEX.leaf, color: 0xc5d6a8, roughness: 0.93 });
    const leafDS = new THREE.MeshStandardMaterial({ map: TEX.leaf, color: 0x93b283, roughness: 0.92, side: THREE.DoubleSide });
    const palmGreen = jm(0x5e8447, 0.94), bambooMat = jm(0x638048, 0.93), tuftMat = jm(0x4d6b39, 0.96);
    const rockMat = new THREE.MeshStandardMaterial({ map: tile(TEX.concrete, 0.9, 0.9), color: 0x6b766e, roughness: 0.95 });
    const mossRockMat = jm(0x3d4d3b, 0.97);
    const thatchMat = new THREE.MeshStandardMaterial({ map: tile(TEX.thatch, 2.2, 1.5), color: 0xc7b382, roughness: 0.96 });
    const thatchDark = new THREE.MeshStandardMaterial({ map: tile(TEX.thatch, 2.2, 1.5), color: 0x8e7d58, roughness: 0.96 });
    const camoMat = new THREE.MeshStandardMaterial({ map: TEX.camo, color: 0xb9c3ad, roughness: 0.94 });
    const corrMat = new THREE.MeshStandardMaterial({ map: TEX.corrugated, color: 0xa8b3ad, roughness: 0.78, metalness: 0.32 });
    const roofMat = thatchMat, tarpMat = camoMat, woodMat = new THREE.MeshStandardMaterial({ map: TEX.wood, color: 0xbca98a, roughness: 0.9 });
    const mistMat = new THREE.MeshBasicMaterial({ color: 0xa9c7c4, transparent: true, opacity: 0.05, depthWrite: false, fog: true });

    const disc = (mat, x, y, z, rx, rz, h, seg = 24) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, h, seg), mat);
      m.scale.set(rx, 1, rz); m.position.set(x, y, z); scene.add(m); return m;
    };
    const worldAngle = (a, f = 1) => { const m = islandMul(a); return { x: IS.x + Math.cos(a) * IS.rx * f * m, z: IS.z + Math.sin(a) * IS.rz * f * m }; };
    function shapeFromPolar(fn, mult, n = 104) {
      const sh = new THREE.Shape();
      for (let i = 0; i <= n; i++) {
        const a = (i % n) / n * Math.PI * 2, m = islandMul(a) * mult;
        const x = IS.x + Math.cos(a) * IS.rx * m, z = IS.z + Math.sin(a) * IS.rz * m;
        if (i === 0) sh.moveTo(x, -z); else sh.lineTo(x, -z);
      }
      return sh;
    }
    function flatPoly(mat, mult, y, withFoam = false) {
      const sh = shapeFromPolar(null, mult);
      if (withFoam) { const hole = new THREE.Path(); const n = 104; for (let i = 0; i <= n; i++) { const a = (i % n) / n * Math.PI * 2, m = islandMul(a) * (mult - 0.025); const x = IS.x + Math.cos(a) * IS.rx * m, z = IS.z + Math.sin(a) * IS.rz * m; if (i === 0) hole.moveTo(x, -z); else hole.lineTo(x, -z); } sh.holes.push(hole); }
      const geo = new THREE.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat); mesh.position.y = y; mesh.receiveShadow = false; scene.add(mesh); return mesh;
    }

    // ---- Irregular coastline: wet sand shelf, sand beach, foam line ----------
    flatPoly(wetSandMat, 1.075, -0.085);
    flatPoly(new THREE.MeshBasicMaterial({ color: 0xb9c9c2, transparent: true, opacity: 0.32, depthWrite: false }), 1.035, -0.05, true);
    flatPoly(sandMat, 1.0, -0.022);
    // shallow turquoise water ring just off the visible sand
    flatPoly(new THREE.MeshBasicMaterial({ color: 0x2a5656, transparent: true, opacity: 0.22, depthWrite: false }), 1.115, -0.14, false);

    // ---- Rolling grass plateau with knolls & shoreline taper ---------------
    {
      const NA = 64, NR = 12, pos = [], uv = [], idx = [];
      for (let ri = 0; ri <= NR; ri++) {
        const f = (ri / NR) * 0.965;
        for (let ai = 0; ai < NA; ai++) {
          const a = ai / NA * Math.PI * 2, m = islandMul(a);
          const x = IS.x + Math.cos(a) * IS.rx * f * m, z = IS.z + Math.sin(a) * IS.rz * f * m;
          const y = 0.014 + (ri === 0 ? 0 : islandGroundH(x, z));
          pos.push(x, y, z); uv.push(x * 0.12, z * 0.12);
        }
      }
      for (let ri = 0; ri < NR; ri++) for (let ai = 0; ai < NA; ai++) {
        const a = ri * NA + ai, b = ri * NA + ((ai + 1) % NA), c = (ri + 1) * NA + ai, d = (ri + 1) * NA + ((ai + 1) % NA);
        idx.push(a, b, c, b, d, c); // CCW from above so the terrain faces the sky (not backface-culled)
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, grassMat); mesh.receiveShadow = false; scene.add(mesh);
    }

    // ---- Winding mud trail (textured, varied width, planks, puddles) ---------
    const trail = ISLAND_TRAIL;
    for (let i = 0; i < trail.length - 1; i++) {
      const a = trail[i], b = trail[i + 1];
      for (let t = 0; t < 1; t += 0.3) {
        const px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t;
        const mm = disc(mudTrailMat, px, 0.028 + (i % 3) * 0.004, pz, 1.22 + ((i * 7 + Math.round(t * 10)) % 3) * 0.22, 0.82 + (i % 2) * 0.14, 0.022, 14);
        mm.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]) + ((i % 3) - 1) * 0.05;
      }
    }
    [[111.5, 70.8, 2.1, 1.4], [118.6, 70.4, 1.8, 1.2], [127.8, 80.8, 1.7, 1.3], [115.8, 88.6, 2.2, 1.5]].forEach(([x, z, rx, rz]) => disc(mudTerrainMat, x, 0.034, z, rx, rz, 0.024, 16));
    // rain puddles & planks along the trail
    [[104.2, 70.6, 1.1, 0.55, 0.45], [108.0, 69.0, 1.3, 0.6, -0.3], [120.4, 68.2, 1.0, 0.5, 0.7], [125.0, 74.6, 1.3, 0.55, -0.5], [123.2, 84.0, 1.1, 0.5, 0.2]].forEach(([x, z, rx, rz, ry]) => { const p = disc(puddleMat, x, 0.048, z, rx, rz, 0.012, 18); p.rotation.y = ry; });
    [[105.4, 70.0, 2.2, 0.26, 0.55], [112.0, 67.6, 2.0, 0.24, 0.25], [124.6, 83.6, 2.4, 0.26, 0.5]].forEach(([x, z, w, d, ry]) => {
      const plank = decor(w, 0.07, d, x, 0.075, z, woodMat); plank.rotation.y = ry;
      for (let k = -1; k <= 1; k++) { const q = decor(0.16, 0.05, d + 0.16, x + Math.cos(ry) * k * w * 0.32, 0.045, z + Math.sin(ry) * k * w * 0.32, woodMat); q.rotation.y = ry; }
    });

    // ---- Landing beach (west shore) ----------------------------------------
    // beached assault craft, ramp, hedgehogs, wreckage, tide line crates
    const craft = decor(5.2, 0.85, 2.1, 92.6, -0.18, 66.2, M.darkMetal); craft.rotation.y = 0.55; craft.rotation.z = 0.06;
    const ramp = decor(2.8, 0.12, 1.7, 95.1, 0.15, 67.6, M.steel); ramp.rotation.y = 0.55; ramp.rotation.x = 0.32;
    decor(1.6, 0.55, 1.2, 93.0, 0.35, 66.0, M.rust).rotation.y = 0.55;
    function hedgehog(x, z, ry = 0) {
      for (let k = 0; k < 3; k++) { const b = decor(0.14, 2.2, 0.14, x, 0.72, z, M.rust); b.rotation.set(0.85, ry + k * 2.09, 0.5); }
      world.regCollider(null, x, z, 1.2, 1.2, 0, 1.1, { kind: 'lowcover', cover: true, solid: true, blocksBullets: true, navBlock: false, name: 'hedgehog' });
    }
    hedgehog(96.2, 68.8, 0.2); hedgehog(95.2, 70.8, 1.1); hedgehog(101.4, 69.0, 0.7);
    // beached debris & landing supplies
    decor(2.8, 0.22, 0.34, 97.9, 0.11, 67.2, M.raft ?? M.wood).rotation.y = 0.9;
    const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 6, 12), M.rust); ropeCoil.position.set(98.6, 0.1, 68.1); ropeCoil.rotation.x = Math.PI / 2; scene.add(ropeCoil);
    [97.4, 68.9].forEach((z, i) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.0, 12), i ? M.rust : M.darkMetal); d.position.set(98.2 + i * 0.8, 0.5, z); scene.add(d); world.regCollider(d, 98.2 + i * 0.8, z, 0.75, 0.75, 0, 1.0, { kind: 'lowcover', cover: true }); });
    world.addBox({ x: 100.6, z: 74.6, w: 1.3, d: 1.2, h: 1.1, mat: woodMat, cover: true, kind: 'lowcover', name: 'crate' });
    world.addBox({ x: 97.4, z: 70.2, w: 2.6, d: 0.55, h: 0.95, mat: woodMat, cover: true, kind: 'lowcover', name: 'sandbags' });
    world.addBox({ x: 101.6, z: 71.3, w: 2.2, d: 0.55, h: 0.9, mat: woodMat, cover: true, kind: 'lowcover', rotY: 0.3, name: 'sandbags' });
    addSign(scene, 'BEACH 01', '抢滩点 · LANDING ZONE', '#63e5ea', '#0a1215', 95.0, 2.1, 71.2, 3.2, 0.88, -0.7);
    // beach crater + fallen palm trunk
    disc(mudTerrainMat, 100.4, 0.012, 68.2, 1.6, 1.2, 0.018, 18);
    const ftrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 5.4, 7), trunkMat); ftrunk.rotation.z = 1.42; ftrunk.rotation.y = 0.4; ftrunk.position.set(102.2, 0.32, 67.3); scene.add(ftrunk);
    const ftrunk2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 3.2, 6), trashMatSafe()); ftrunk2.rotation.z = 1.3; ftrunk2.rotation.y = -0.5; ftrunk2.position.set(103.0, 0.28, 67.6); scene.add(ftrunk2);
    function trashMatSafe() { return trunkMat; }

    // ---- East-bank Outpost (terminal to hack) -------------------------------
    const ox = IS.outpost.x, oz = IS.outpost.z, outpostY = 0.02;
    // radio bunker with corrugated roof, camo net & generator/fuel
    world.addBox({ x: 117.4, z: 62.4, w: 3.8, d: 3.0, h: 2.6, mat: M.concreteDark, cover: true, kind: 'wall', name: 'bunker' });
    decor(4.1, 0.16, 3.3, 117.4, 2.72, 62.4, corrMat).rotation.z = 0.03;
    decor(4.3, 0.08, 0.18, 117.4, 2.86, 60.8, M.rust);
    for (let i = 0; i < 4; i++) decor(0.1, 2.5, 0.1, 115.45, 1.25, 60.85 + i * 0.95, M.steel);
    // camo net over the east side of bunker / command table
    const net = decor(4.6, 0.06, 3.2, 116.0, 2.35, 63.4, camoMat); net.rotation.y = -0.18; net.rotation.z = 0.05;
    for (const [nx, nz] of [[113.9, 61.9], [118.1, 61.9], [113.9, 64.9], [118.1, 64.9]]) decor(0.09, 2.35, 0.09, nx, 1.17, nz, M.steel);
    // antenna mast + guy wires + generator + fuel bladders
    decor(0.22, 8.4, 0.22, 112.4, 4.2, 62.2, M.steel); decor(1.8, 0.08, 0.08, 112.4, 6.6, 62.2, M.darkMetal); decor(1.2, 0.07, 0.07, 112.4, 7.6, 62.2, M.darkMetal);
    decor(0.18, 0.18, 0.18, 112.4, 8.5, 62.2, M.glowAmber);
    [[113.9, 60.6, 112.4, 6.4], [113.2, 63.8, 112.4, 5.2]].forEach(([x0, z0, x1, y1]) => { const len = Math.hypot(x1 - x0, y1 - 0); const w = decor(len, 0.025, 0.025, (x0 + x1) / 2, y1 / 2, (z0 + 61.6) / 2, M.darkMetal); w.rotation.z = Math.atan2(y1, x1 - x0) * 0.18; });
    decor(0.9, 0.8, 1.1, 113.2, 0.42, 62.4, M.rust); decor(0.7, 0.16, 0.9, 113.2, 0.88, 62.4, M.darkMetal);
    [[111.6, 61.8], [111.7, 62.9]].forEach(([fx, fz]) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 1.25, 12), M.darkMetal); b.position.set(fx, 0.65, fz); scene.add(b); world.regCollider(b, fx, fz, 0.8, 0.8, 0, 1.25, { kind: 'lowcover', cover: true }); });
    // command terminal & desk (interaction point stays at ox, oz)
    world.addBox({ x: ox, z: oz, w: 1.7, d: 0.85, h: 0.95, mat: M.darkMetal, cover: true, kind: 'lowcover', name: 'terminal' });
    decor(1.34, 0.8, 0.07, ox, 1.38, oz - 0.02, M.darkMetal); decor(1.16, 0.6, 0.04, ox, 1.38, oz + 0.02, M.glassCyan);
    decor(0.06, 0.45, 0.06, ox, 1.13, oz - 0.05, M.steel);
    decor(1.5, 0.05, 0.58, ox - 0.2, 1.03, oz + 0.18, woodMat);
    decor(0.42, 0.36, 0.05, ox + 0.48, 1.22, oz + 0.26, M.glowCyan);
    for (let k = 0; k < 3; k++) decor(0.06, 0.03, 0.5, ox - 0.9 + k * 0.4, 0.09, oz + 0.9, M.darkMetal);
    addSign(scene, 'OUTPOST KESTREL', '东岸前哨 · 指挥终端', '#f0ad2f', '#0b1215', ox - 0.2, 3.2, oz - 2.2, 3.8, 0.95, 0);
    // sandbag ring + crates + ammo boxes
    [[111.2, 66.1, 2.4, 0.2], [116.4, 66.6, 2.6, -0.35], [117.5, 64.0, 1.8, 1.15], [115.8, 67.5, 2.0, 0.5]].forEach(([x, z, w, ry]) => world.addBox({ x, z, w, d: 0.55, h: 0.92, mat: M.wood, cover: true, kind: 'lowcover', rotY: ry, name: 'sandbags' }));
    for (const [x, z, w, ry] of [[111.2, 66.5, 2.4, 0.2], [116.4, 67.0, 2.6, -0.35]]) { const top = decor(w * 0.9, 0.16, 0.6, x, 0.98, z, woodMat); top.rotation.y = ry; }
    world.addBox({ x: 112.0, z: 64.4, w: 1.15, d: 1.1, h: 1.05, mat: woodMat, cover: true, kind: 'lowcover', name: 'crate' });
    decor(0.9, 0.18, 0.42, 112.0, 1.15, 64.4, M.rust);
    world.addBox({ x: 110.6, z: 65.2, w: 0.95, d: 0.7, h: 0.55, mat: M.darkMetal, cover: false, kind: 'lowcover', name: 'ammo' });
    // watchtower (near outpost) — timber frame, ladder, pitched corrugated roof
    (function watchtower(tx, tz) {
      for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) decor(0.16, 3.6, 0.16, tx + lx, 1.8, tz + lz, trunkMat);
      for (const yy of [1.3, 2.4]) { decor(1.7, 0.09, 0.09, tx, yy, tz - 0.8, M.wood); decor(1.7, 0.09, 0.09, tx, yy, tz + 0.8, M.wood); decor(0.09, 0.09, 1.7, tx - 0.8, yy, tz, M.wood); decor(0.09, 0.09, 1.7, tx + 0.8, yy, tz, M.wood); }
      decor(2.35, 0.16, 2.35, tx, 3.35, tz, woodMat); decor(2.65, 0.12, 1.55, tx, 5.0, tz - 0.65, corrMat).rotation.x = 0.42; const rf2 = decor(2.65, 0.12, 1.55, tx, 5.0, tz + 0.65, corrMat); rf2.rotation.x = -0.42;
      for (const [lx, lz] of [[-1.0, -1.0], [1.0, -1.0], [-1.0, 1.0], [1.0, 1.0]]) decor(0.09, 1.35, 0.09, tx + lx, 4.12, tz + lz, M.wood);
      decor(2.05, 0.08, 0.08, tx, 4.82, tz - 1.0, M.wood); decor(2.05, 0.08, 0.08, tx, 4.82, tz + 1.0, M.wood);
      decor(0.05, 1.5, 0.09, tx - 1.1, 0.8, tz + 1.05, M.darkMetal).rotation.x = 0.22;
      for (let r = 0; r < 5; r++) decor(0.07, 0.07, 0.58, tx + 0.92, 0.45 + r * 0.55, tz + 0.95, M.wood);
      world.regCollider(null, tx, tz, 1.3, 1.3, 0, 1.4, { kind: 'solid', solid: true, cover: false });
    })(119.6, 60.4);

    // ---- Island helipad (stage 4: airclear + friendly heli #4) --------------
    const px = IS.pad.x, pz = IS.pad.z;
    decor(12.0, 0.08, 10.0, px, 0.045, pz, M.concreteDark);
    for (const [wx, wz, w, d] of [[px - 5.7, pz, 0.25, 10.0], [px + 5.7, pz, 0.25, 10.0], [px, pz - 4.7, 12.0, 0.25], [px, pz + 4.7, 12.0, 0.25]]) decor(w, 0.03, d, wx, 0.095, wz, M.hazard);
    decor(0.42, 0.03, 4.0, px - 1.25, 0.105, pz, M.glowCyan); decor(0.42, 0.03, 4.0, px + 1.25, 0.105, pz, M.glowCyan); decor(2.9, 0.03, 0.42, px, 0.105, pz, M.glowCyan);
    for (const [lx, lz] of [[-5.6, -4.6], [5.6, -4.6], [-5.6, 4.6], [5.6, 4.6]]) { decor(0.22, 0.7, 0.22, px + lx, 0.35, pz + lz, M.darkMetal); decor(0.22, 0.2, 0.22, px + lx, 0.78, pz + lz, M.glowAmber); }
    addSign(scene, 'JUNGLE PAD 04', '雨林停机坪 · 直-9 备勤', '#63e5ea', '#0a1215', px, 2.6, pz - 5.3, 3.8, 0.9, 0);
    // lean-to with corrugated roof + camo side tarp
    world.addBox({ x: px + 7.2, z: pz - 4.2, w: 3.2, d: 2.6, h: 2.1, mat: tarpMat, cover: true, kind: 'wall', name: 'tent' });
    decor(3.7, 0.1, 3.0, px + 7.2, 2.3, pz - 4.2, corrMat).rotation.z = -0.08;
    for (const [lx, lz] of [[5.7, -5.5], [8.7, -5.5], [5.7, -2.9], [8.7, -2.9]]) decor(0.1, 2.35, 0.1, px + lx, 1.17, pz + lz, M.steel);
    // fuel drums, windsock, revetment
    [[px - 6.8, pz + 4.0, 'crate'], [px - 7.2, pz + 5.4, 'sandbag']].forEach(([cx, cz, kind]) => {
      if (kind === 'crate') { world.addBox({ x: cx, z: cz, w: 1.3, d: 1.1, h: 1.05, mat: woodMat, cover: true, kind: 'lowcover', name: 'crate' }); }
      else world.addBox({ x: cx, z: cz, w: 2.2, d: 0.55, h: 0.9, mat: woodMat, cover: true, kind: 'lowcover', name: 'sandbags' });
    });
    for (const [dx, dz] of [[-6.5, -3.6], [-7.4, -4.5], [-6.8, 3.2]]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.08, 12), M.rust); d.position.set(px + dx, 0.56, pz + dz); scene.add(d); world.regCollider(d, px + dx, pz + dz, 0.8, 0.8, 0, 1.08, { kind: 'lowcover', cover: true }); }
    decor(0.1, 5.2, 0.1, px + 7.9, 2.6, pz + 2.6, M.steel);
    const sock = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.9, 8, 1, true), M.rust); sock.rotation.z = 1.25; sock.rotation.y = 0.6; sock.position.set(px + 7.3, 5.05, pz + 2.4); scene.add(sock);
    for (const [sx, sz, w, ry] of [[px - 3.4, pz + 5.8, 3.2, 0.2], [px + 3.6, pz + 5.8, 3.4, -0.15]]) world.addBox({ x: sx, z: sz, w, d: 0.55, h: 0.9, mat: M.wood, cover: true, kind: 'lowcover', rotY: ry, name: 'sandbags' });

    // ---- Jungle LZ + stilt village (boss + extraction) ----------------------
    const lx = IS.lz.x, lz = IS.lz.z;
    for (const [sx, sz] of [[-4.0, -3.2], [4.0, -3.2], [-4.0, 3.2], [4.0, 3.2]]) { decor(0.18, 1.7, 0.18, lx + sx, 0.85, lz + sz, M.darkMetal); decor(0.3, 0.3, 0.3, lx + sx, 1.85, lz + sz, M.glowCyan); }
    decor(6.4, 0.028, 0.26, lx, 0.045, lz - 3.9, M.hazard); decor(6.4, 0.028, 0.26, lx, 0.045, lz + 3.9, M.hazard);
    decor(6.4, 0.028, 0.26, lx - 3.9, 0.045, lz, M.hazard).rotation.y = Math.PI / 2; decor(6.4, 0.028, 0.26, lx + 3.9, 0.045, lz, M.hazard).rotation.y = Math.PI / 2;
    addSign(scene, 'LZ JUNGLE 04', '丛林撤离点 · EXTRACTION', '#8ddf9a', '#0a1215', lx - 3.6, 2.2, lz - 4.6, 3.4, 0.9, 0.25);
    function stiltHut(hx, hz, hw, hd, hh, ry, thatch) {
      const cs = Math.cos(ry), sn = Math.sin(ry);
      const tr = (ox2, oz2) => ({ x: hx + ox2 * cs + oz2 * sn, z: hz - ox2 * sn + oz2 * cs });
      // stilts & platform
      for (const [ox2, oz2] of [[-hw / 2 + 0.14, -hd / 2 + 0.14], [hw / 2 - 0.14, -hd / 2 + 0.14], [-hw / 2 + 0.14, hd / 2 - 0.14], [hw / 2 - 0.14, hd / 2 - 0.14]]) { const q = tr(ox2, oz2); decor(0.14, 0.55, 0.14, q.x, 0.28 + outpostY, q.z, trunkMat); }
      const plat = decor(hw + 0.55, 0.13, hd + 0.55, hx, 0.58 + outpostY, hz, woodMat); plat.rotation.y = ry;
      // wall body (collider aligned to world box for gameplay)
      world.addBox({ x: hx, z: hz, w: hw, d: hd, h: hh, baseY: 0.55, mat: woodMat, cover: true, kind: 'wall', rotY: ry, navBlock: true, name: 'hut' });
      // dark doorway & window
      const door = decor(0.82, 1.5, 0.07, 0, 0, hd / 2 + 0.03, M.darkMetal); door.position.set(hx - sn * (hd / 2 + 0.04) + cs * 0.1, 1.45, hz - cs * (hd / 2 + 0.04) - sn * 0.1); door.rotation.y = ry;
      const win = decor(0.62, 0.55, 0.06, 0, 0, -hd / 2 - 0.03, M.glowAmber); win.position.set(hx + sn * (hd / 2 + 0.03), 1.85, hz + cs * (hd / 2 + 0.03)); win.rotation.y = ry;
      // hip thatch roof (4-sided cone) + ridge overhang
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(hw, hd) * 0.78, 1.5, 4), thatch); roof.rotation.y = ry + Math.PI / 4; roof.position.set(hx, 0.55 + hh + 0.72, hz); scene.add(roof);
      const eave = decor(hw + 1.0, 0.1, hd + 1.0, hx, 0.55 + hh + 0.12, hz, thatchDark); eave.rotation.y = ry;
      // porch steps
      for (let k = 0; k < 2; k++) { const st = tr(0, hd / 2 + 0.5 + k * 0.32); decor(1.0, 0.14, 0.34, st.x, 0.46 - k * 0.2, st.z, woodMat).rotation.y = ry; }
      // porch lamp
      const lp = tr(hw * 0.32, hd / 2 + 0.15); decor(0.16, 0.22, 0.16, lp.x, 2.35, lp.z, M.glowAmber);
    }
    stiltHut(115.4, 92.0, 3.2, 2.5, 2.35, 0.12, thatchMat);
    stiltHut(125.3, 84.3, 3.0, 2.4, 2.25, -0.28, thatchDark);
    stiltHut(124.6, 94.0, 2.6, 2.1, 2.15, -0.12, thatchMat);
    stiltHut(117.2, 94.6, 2.5, 2.1, 2.1, 0.24, thatchDark);
    // village cover, bamboo fence, campfire, drying rack
    world.addBox({ x: 123.4, z: 87.6, w: 1.25, d: 1.15, h: 1.1, mat: woodMat, cover: true, kind: 'lowcover', name: 'crate' });
    world.addBox({ x: 117.2, z: 86.4, w: 2.8, d: 0.55, h: 0.92, mat: M.wood, cover: true, kind: 'lowcover', rotY: -0.4, name: 'sandbags' });
    world.addBox({ x: 125.8, z: 90.8, w: 2.4, d: 0.55, h: 0.92, mat: M.wood, cover: true, kind: 'lowcover', rotY: 0.35, name: 'sandbags' });
    world.addBox({ x: 111.8, z: 87.2, w: 1.3, d: 1.2, h: 1.1, mat: woodMat, cover: true, kind: 'lowcover', name: 'crate' });
    world.addBox({ x: 127.8, z: 88.0, w: 1.25, d: 1.1, h: 1.05, mat: woodMat, cover: true, kind: 'lowcover', name: 'crate' });
    // bamboo fence segments around village (visual + low cover)
    [[113.2, 90.4, 3.2, 0.9], [113.4, 93.6, 3.0, 0.15], [128.8, 86.0, 2.8, -0.25], [120.0, 97.6, 4.0, 0.05]].forEach(([fx, fz, fw, ry]) => {
      const c = Math.cos(ry), s = Math.sin(ry); const f = decor(fw, 0.78, 0.07, fx, 0.42, fz, bambooMat); f.rotation.y = ry;
      for (let k = -1; k <= 1; k++) decor(0.1, 1.05, 0.1, fx + c * k * fw * 0.46, 0.55, fz - s * k * fw * 0.46, woodMat);
      world.regCollider(null, fx, fz, fw, 0.28, 0, 0.95, { kind: 'lowcover', cover: true, solid: true, blocksBullets: true, navBlock: false, name: 'fence' });
    });
    // campfire with embers & cooking tripod
    disc(mudTerrainMat, 120.6, 0.026, 91.4, 1.1, 0.85, 0.022, 16);
    for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28; const st = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 4), mossRockMat); st.position.set(120.6 + Math.cos(a) * 0.55, 0.12, 91.4 + Math.sin(a) * 0.55); scene.add(st); }
    for (let k = 0; k < 3; k++) { const lg = decor(0.14, 0.14, 0.95, 120.6, 0.15, 91.4, trunkMat); lg.rotation.set(0.2, k * 1.05, 0.15); }
    decor(0.26, 0.16, 0.26, 120.6, 0.12, 91.4, M.glowAmber);
    for (const [px2, pz2] of [[-0.7, -0.5], [0.7, -0.5], [0, 0.8]]) { const pole = decor(0.06, 1.5, 0.06, 120.6 + px2, 0.75, 91.4 + pz2, M.darkMetal); pole.rotation.z = px2 * 0.3; }
    // drying rack / tarp
    decor(2.4, 0.07, 0.07, 123.0, 1.85, 91.2, trunkMat); decor(0.07, 1.9, 0.07, 121.8, 0.95, 91.2, trunkMat); decor(0.07, 1.9, 0.07, 124.2, 0.95, 91.2, trunkMat);
    decor(1.0, 0.85, 0.05, 122.4, 1.38, 91.2, camoMat); decor(0.9, 0.8, 0.05, 123.6, 1.4, 91.2, tarpMat);

    // ---- Enemy radio jammer trailer (hidden except boss stage; shoot to destroy) ----
    {
      const jx = IS.jammer.x, jz = IS.jammer.z;
      const jam = world.addBox({ x: jx, z: jz, w: 1.6, d: 1.1, h: 1.55, mat: M.rust, cover: false, kind: 'solid', destructible: true, hp: 150, name: 'radio jammer', navBlock: false });
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 6), M.darkMetal); mast.position.set(0.4, 1.4, 0); jam.mesh.add(mast);
      const dish = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.35, 8, 1, true), M.steel); dish.rotation.x = 1.1; dish.rotation.z = -0.5; dish.position.set(0.4, 2.75, 0.12); jam.mesh.add(dish);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), M.glowAmber); lamp.position.set(0.4, 3.12, 0); jam.mesh.add(lamp);
      const wheelG = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10);
      for (const sx of [-0.55, 0.55]) { const wh = new THREE.Mesh(wheelG, M.rubber); wh.rotation.z = Math.PI / 2; wh.position.set(sx, -0.62, 0.42); jam.mesh.add(wh); }
      jam.mesh.visible = false; jam.solid = false; jam.blocksBullets = false; jam.destroyed = false; jam.hp = jam.maxHp;
      IS.jammerCollider = jam; world.jammer = jam;
    }

    // ---- Dense tropical canopy: layered broadleaf trees, palms, bamboo, ferns ----
    let seed = 0x5eed1337;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const clearings = [[IS.landing.x, IS.landing.z, 7.6], [ox, oz, 7.8], [px, pz, 10.2], [lx, lz, 8.0]];
    const nearTrail = (x, z, r) => trailDist(x, z) < r;
    const nearIed = (x, z, r) => IS.ieds.some(p => Math.hypot(x - p[0], z - p[1]) < r);
    const nearKnoll = (x, z, pad) => ISLAND_KNOLLS.some(k => Math.hypot(x - k[0], z - k[1]) < k[2] + pad);
    const treeClear = (x, z, allowKnoll = false) => {
      if (!onLandXZ(x, z)) return false;
      const dx = (x - IS.x) / IS.rx, dz = (z - IS.z) / IS.rz; if (Math.hypot(dx, dz) > 0.93) return false;
      for (const c of clearings) if (Math.hypot(x - c[0], z - c[1]) < c[2]) return false;
      if (nearTrail(x, z, 2.0) || nearIed(x, z, 3.0)) return false;
      if (!allowKnoll && nearKnoll(x, z, -0.5)) return false;
      return true;
    };
    const treePts = [];
    function addBroadleaf(x, z, big = 1) {
      const by = islandGroundH(x, z);
      const th = (4.6 + rnd() * 3.4) * big, tr = 0.2 + rnd() * 0.15;
      const lean = (rnd() - 0.5) * 0.1;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(tr * 0.78, tr * 1.28, th, 8), trunkMat); trunk.position.set(x, by + th / 2, z); trunk.rotation.z = lean; trunk.rotation.x = (rnd() - 0.5) * 0.08; scene.add(trunk);
      // buttress roots
      for (let k = 0; k < 4; k++) { const a = k * 1.57 + rnd() * 0.6; const rt = new THREE.Mesh(new THREE.ConeGeometry(tr * 0.52, 1.05, 5), trunkMat); rt.position.set(x + Math.cos(a) * tr * 1.25, by + 0.36, z + Math.sin(a) * tr * 1.25); rt.rotation.z = Math.cos(a) * 0.5; rt.rotation.x = -Math.sin(a) * 0.5; scene.add(rt); }
      const crownY = by + th;
      const s1 = (2.15 + rnd() * 1.45) * big;
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), rnd() < 0.5 ? leafMat : leafMat2); leaf.scale.set(s1, 1.45 + rnd() * 0.8, s1); leaf.position.set(x + lean * th, crownY + 0.32, z); leaf.rotation.y = rnd() * 3; scene.add(leaf);
      for (let k = 0; k < 2; k++) {
        const a = rnd() * 6.28, rr = s1 * (0.55 + rnd() * 0.28); const l2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), k ? leafMat2 : leafMat);
        const s2 = s1 * (0.52 + rnd() * 0.22); l2.scale.set(s2, s2 * 0.72, s2); l2.position.set(x + Math.cos(a) * rr, crownY + (0.7 + rnd() * 0.7) * big, z + Math.sin(a) * rr); scene.add(l2);
      }
      // hanging vines
      if (rnd() < 0.55) for (let k = 0; k < 2; k++) { const a = rnd() * 6.28, rr = s1 * 0.52; const vl = 1.6 + rnd() * 1.8; const v = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, vl, 4), palmGreen); v.position.set(x + Math.cos(a) * rr, crownY - vl / 2 + 0.15, z + Math.sin(a) * rr); scene.add(v); }
      world.regCollider(null, x, z, 0.66, 0.66, by, 1.35, { kind: 'tree', cover: false, navBlock: true });
      treePts.push({ x, z });
    }
    // palm frond geometry (drooping, tapered)
    const frondGeo = (() => {
      const pos = [], uv = [], idx = []; const rows = 5, len = 3.25;
      for (let r = 0; r <= rows; r++) {
        const t = r / rows, z = t * len, yy = -0.62 * t * t * t - 0.05 * t; const w = Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.07)) * 0.42 + 0.05;
        pos.push(-w, yy, z, w, yy, z); uv.push(0, t, 1, t);
      }
      for (let r = 0; r < rows; r++) { const a = r * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    })();
    function addPalm(x, z, big = 1) {
      const by = islandGroundH(x, z);
      const H = (4.2 + rnd() * 1.8) * big, segs = 5; let cx = x, cz = z; const bendA = rnd() * 6.28, bend = 0.35 + rnd() * 0.45;
      for (let i = 0; i < segs; i++) {
        const sh = H / segs, r0 = 0.2 - i * 0.022, r1 = 0.2 - (i + 1) * 0.022;
        const sx = x + Math.cos(bendA) * bend * (i / segs) * (i / segs), sz = z + Math.sin(bendA) * bend * (i / segs) * (i / segs);
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1 * big, r0 * big, sh * 1.04, 7), trunkMat); seg.position.set(sx, by + sh * (i + 0.5), sz); seg.rotation.z = Math.cos(bendA) * 0.08; seg.rotation.x = -Math.sin(bendA) * 0.08; scene.add(seg);
      }
      const tx = x + Math.cos(bendA) * bend, tz = z + Math.sin(bendA) * bend, ty = by + H;
      for (let k = 0; k < 8; k++) {
        const fr = new THREE.Mesh(frondGeo, leafDS); fr.position.set(tx, ty, tz); fr.rotation.order = 'YXZ'; fr.rotation.y = (k / 8) * Math.PI * 2 + rnd() * 0.35; fr.rotation.x = -0.28 + rnd() * 0.28; fr.scale.setScalar(0.95 + rnd() * 0.35); scene.add(fr);
      }
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 4), palmGreen); core.position.set(tx, ty, tz); scene.add(core);
      world.regCollider(null, x, z, 0.55, 0.55, by, 1.25, { kind: 'tree', cover: false, navBlock: true });
      treePts.push({ x, z });
    }
    function addBamboo(x, z) {
      const by = islandGroundH(x, z); const n = 5 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const a = rnd() * 6.28, rr = rnd() * 0.65, bx = x + Math.cos(a) * rr, bz = z + Math.sin(a) * rr, bh = 4.4 + rnd() * 2.8;
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, bh, 5), bambooMat); st.position.set(bx, by + bh / 2, bz); st.rotation.z = (rnd() - 0.5) * 0.08; scene.add(st);
        const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), leafMat2); lf.scale.set(0.75 + rnd() * 0.4, 0.6, 0.75 + rnd() * 0.4); lf.position.set(bx + (rnd() - .5) * 0.5, by + bh - 0.25, bz + (rnd() - .5) * 0.5); scene.add(lf);
      }
    }
    function addFerns(x, z, sc = 1) {
      const by = islandGroundH(x, z);
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * 6.28 + rnd(); const fr = new THREE.Mesh(frondGeo, leafDS); fr.position.set(x, by + 0.08, z); fr.rotation.order = 'YXZ'; fr.rotation.y = a; fr.rotation.x = -0.05 + rnd() * 0.2; fr.scale.set(0.38 * sc, 0.34 * sc, 0.42 * sc); scene.add(fr);
      }
    }
    // perimeter ring of broadleaf trees
    for (let k = 0; k < 46; k++) {
      const a = (k / 46) * Math.PI * 2 + 0.08, rr = 0.82 + (k % 3) * 0.035;
      const p = worldAngle(a, rr);
      if (treeClear(p.x, p.z) && !treePts.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 2.6)) addBroadleaf(p.x, p.z, 1.02);
    }
    // interior clusters
    let tries = 0;
    while (treePts.length < 66 && tries++ < 320) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.84; const p = worldAngle(a, rr);
      if (!treeClear(p.x, p.z) || treePts.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 3.0)) continue;
      addBroadleaf(p.x, p.z, 0.88 + rnd() * 0.24);
    }
    // palms: shoreline & clearing edges
    const palmSpots = [[97.8, 78.6], [101.8, 79.6], [105.2, 61.6], [121.0, 57.0], [137.4, 70.2], [138.6, 82.6], [131.6, 94.2], [108.6, 91.8], [118.6, 96.2], [129.6, 62.4], [101.0, 64.2], [139.4, 77.0]];
    for (const [x, z] of palmSpots) { if (!treeClear(x, z, true)) continue; if (treePts.some(q => Math.hypot(q.x - x, q.z - z) < 2.2)) continue; addPalm(x, z, 0.9 + rnd() * 0.25); }
    // bamboo & knoll vegetation
    const bambooSpots = [[109.8, 86.2], [106.4, 80.8], [114.2, 76.0], [119.6, 57.4], [128.6, 63.8], [135.2, 71.6], [134.0, 86.0], [119.2, 97.4]];
    for (const [x, z] of bambooSpots) { if (onLandXZ(x, z)) addBamboo(x, z); }
    // undergrowth ferns, bushes, grass tufts (merged)
    for (let k = 0; k < 90; k++) {
      const a = rnd() * 6.28, rr = 0.16 + rnd() * 0.78; const p = worldAngle(a, rr);
      if (!onLandXZ(p.x, p.z) || nearTrail(p.x, p.z, 1.05)) continue;
      if (clearings.some(c => Math.hypot(p.x - c[0], p.z - c[1]) < c[2] - 1.2)) continue;
      const roll = rnd();
      if (roll < 0.42) addFerns(p.x, p.z, 0.8 + rnd() * 0.5);
      else if (roll < 0.82) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), rnd() < 0.5 ? leafMat : leafMat2); const sc = 0.55 + rnd() * 0.75; b.scale.set(sc * 1.25, sc * 0.62, sc); b.position.set(p.x, islandGroundH(p.x, p.z) + sc * 0.44, p.z); b.rotation.y = rnd() * 3; scene.add(b); }
      else { const t = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 4), tuftMat); t.position.set(p.x, islandGroundH(p.x, p.z) + 0.4, p.z); scene.add(t); }
    }
    // extra grass tufts near trails & clearings edges
    for (let k = 0; k < 70; k++) {
      const a = rnd() * 6.28, rr = 0.2 + rnd() * 0.74; const p = worldAngle(a, rr);
      if (!onLandXZ(p.x, p.z) || nearTrail(p.x, p.z, 1.15) || nearTrail(p.x, p.z, 4.5) === false) continue;
      if (clearings.some(c => Math.hypot(p.x - c[0], p.z - c[1]) < c[2] - 0.6)) continue;
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 4), tuftMat); t.position.set(p.x, islandGroundH(p.x, p.z) + 0.32, p.z); scene.add(t);
    }
    // rock outcrops on knolls & shoreline
    function boulder(x, z, sc, mossy = false, collide = false) {
      const by = islandGroundH(x, z);
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(sc, 0), mossy ? mossRockMat : rockMat); rk.scale.set(1, sc > 1.2 ? 0.8 : 0.95, 0.8 + rnd() * 0.3); rk.position.set(x, by + sc * 0.42, z); rk.rotation.set(rnd() * 0.4, rnd() * 6.28, rnd() * 0.3); scene.add(rk);
      if (collide) world.regCollider(null, x, z, sc * 1.25, sc * 1.05, by, sc * 1.0, { kind: 'rock', cover: true, navBlock: true, name: 'boulder' });
    }
    ISLAND_KNOLLS.forEach((k, i) => {
      boulder(k[0], k[1], 0.95 + (i % 2) * 0.25, true, true);
      boulder(k[0] + k[2] * 0.46, k[1] + k[2] * 0.12, 0.6, true, false);
      boulder(k[0] - k[2] * 0.35, k[1] - k[2] * 0.3, 0.55, false, false);
    });
    [[95.4, 79.2, 1.35], [99.6, 84.8, 1.05], [143.6, 86.4, 1.7], [145.2, 72.2, 1.35], [138.2, 96.0, 1.5], [106.2, 56.2, 1.15], [121.6, 54.2, 1.55], [102.8, 62.4, 1.15], [143.0, 79.6, 1.2], [100.6, 88.6, 1.0]].forEach(([x, z, sc]) => boulder(x, z, sc, rnd() < 0.4, sc >= 1.4));
    // fallen logs (waist-high cover)
    [[107.4, 76.8, 2.8, 0.55], [120.4, 75.4, 3.0, -0.35], [130.8, 84.2, 2.6, 0.8]].forEach(([x, z, len, ry]) => {
      const c = Math.cos(ry), s = Math.sin(ry); const by = islandGroundH(x, z);
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, len, 8), trunkMat); log.rotation.z = Math.PI / 2; log.rotation.y = ry; log.position.set(x, by + 0.42, z); scene.add(log);
      const moss = new THREE.Mesh(new THREE.BoxGeometry(len * 0.8, 0.12, 0.42), mossRockMat); moss.rotation.y = ry; moss.position.set(x, by + 0.7, z); scene.add(moss);
      world.regCollider(null, x, z, len, 0.85, by, 0.86, { kind: 'lowcover', cover: true, solid: true, blocksBullets: true, navBlock: true, name: 'log' });
    });
    // ground mist layers (subtle, transparent, not merged)
    [[107, 71, 9, 5], [118, 78, 11, 6], [130, 71, 9, 5], [112, 89, 8, 5], [128, 87, 8, 5]].forEach(([mx, mz, rx, rz]) => {
      const mst = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mistMat); mst.rotation.x = -Math.PI / 2; mst.scale.set(rx, rz, 1); mst.position.set(mx, 0.75, mz); mst.renderOrder = 2; scene.add(mst);
    });

    // map metadata
    IS.shapePts = []; IS.grassPts = [];
    for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, m = islandMul(a); IS.shapePts.push({ x: IS.x + Math.cos(a) * IS.vx * m, z: IS.z + Math.sin(a) * IS.vz * m }); IS.grassPts.push({ x: IS.x + Math.cos(a) * IS.rx * 0.965 * m, z: IS.z + Math.sin(a) * IS.rz * 0.965 * m }); }
    world.island = IS; world.treePts = treePts;
    world.routes.push({ name: '丛林渗透路线', color: '#8fdc6a', pts: trail });
    world.zones.LZ = { id: 'LZ', name: '丛林撤离点', x: lx, z: lz, r: 5.0 };
    world.zones.PAD = { id: 'PAD', name: '雨林停机坪', x: px, z: pz, r: 6.0 };
  }

  function buildWorld() {
    buildTextures();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050b0e);
    scene.fog = new THREE.FogExp2(0x081317, 0.0042);

    // ---- Sky, moon, stars, water ------------------------------------------
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x030911) }, mid: { value: new THREE.Color(0x0b1f2b) }, horizon: { value: new THREE.Color(0x3a3a35) }, glow: { value: new THREE.Color(0xd2853f) } },
      vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 glow; varying vec3 vP; void main(){ vec3 d=normalize(vP - cameraPosition); float h=clamp(d.y*1.15+0.06,0.0,1.0); vec3 c=mix(horizon,mid,smoothstep(0.0,0.22,h)); c=mix(c,top,smoothstep(0.16,0.72,h)); float g=pow(max(0.0,dot(normalize(vec3(d.x,0.0,d.z)),normalize(vec3(0.85,0.0,-0.4)))),5.0)*(1.0-h); c+=glow*g*0.32; gl_FragColor=vec4(c,1.0); }'
    }));
    scene.add(sky);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(11, 20, 14), new THREE.MeshBasicMaterial({ color: 0xc8dce8, fog: false }));
    moon.position.set(-680, 1350, -1050); scene.add(moon);
    const starGeo = new THREE.BufferGeometry(); const sp = [];
    for (let i = 0; i < 420; i++) { const a = rand(Math.PI * 2), y = rand(.12, .95), r = 1900; sp.push(Math.cos(a) * Math.sqrt(1 - y * y) * r, y * r, Math.sin(a) * Math.sqrt(1 - y * y) * r); }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xb8d2e0, size: 1.1, sizeAttenuation: true, transparent: true, opacity: 0.72, fog: false })); scene.add(stars);
    // v6 perf: Phong instead of PBR Standard on the full-screen ocean (cheaper on integrated GPUs)
    const seaMat = new THREE.MeshPhongMaterial({ map: TEX.water, color: 0x8ab1bd, specular: 0x3a626e, shininess: 46 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200), seaMat); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.58, 0); scene.add(sea);
    // v0.17: far-horizon theater silhouettes live in an always-on group (never merged / never chunked).
    // The five old decorative islets are now real, landable, chunk-streamed outer islands.
    (function outerTheater() {
      const tg = new THREE.Group(); tg.name = 'outerHorizon'; scene.add(tg);
      const rockMat = new THREE.MeshPhongMaterial({ color: 0x2a3830, shininess: 6 });
      const rockDark = new THREE.MeshPhongMaterial({ color: 0x1b2621, shininess: 4 });
      const steelMat = new THREE.MeshPhongMaterial({ color: 0x3d4a4d, shininess: 30 });
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xffb45a, toneMapped: false });
      const islands = [[470, 330, 74, 19], [520, -230, 66, 17], [-410, 310, 70, 18], [-440, -270, 62, 16], [30, 470, 56, 15], [-140, -430, 54, 14], [630, 40, 46, 12], [-580, 30, 46, 12]];
      for (const [ix, iz, ir, ih] of islands) {
        const base = new THREE.Mesh(new THREE.ConeGeometry(ir, ih, 9, 2), rockMat); base.position.set(ix, ih * 0.5 - 0.6, iz); base.rotation.y = ix * 0.13; tg.add(base);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(ir * 0.46, ih * 0.55, 7, 1), rockDark); cap.position.set(ix + ir * 0.1, ih * 0.98, iz - ir * 0.08); tg.add(cap);
      }
      // 两座外海钻井平台（超出可玩边界，作为天际线地标）
      for (const [px, pz, rot] of [[470, -200, 0.4], [-400, 340, -0.7]]) {
        const g = new THREE.Group(); g.position.set(px, -0.2, pz); g.rotation.y = rot; tg.add(g);
        for (const [lx, lz] of [[-12, -9], [12, -9], [-12, 9], [12, 9]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 24, 8), steelMat); leg.position.set(lx, 10, lz); g.add(leg); }
        const deck = new THREE.Mesh(new THREE.BoxGeometry(34, 2.2, 26), steelMat); deck.position.set(0, 23, 0); g.add(deck);
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 0.5, 24), new THREE.MeshPhongMaterial({ color: 0x263235 })); pad.position.set(2, 24.3, 0); g.add(pad);
        const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 16, 8), steelMat); tower.position.set(-11, 32, -7); g.add(tower);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), lampMat); lamp.position.set(-11, 41, -7); g.add(lamp);
      }
      // 航道浮标链（从港口向东外海延伸）
      for (let i = 0; i < 16; i++) {
        const bx = 78 + i * 16, bz = 22 + Math.sin(i * 0.5) * 9 + i * 1.6;
        const buoy = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.8, 8), i % 3 === 0 ? rockDark : steelMat); buoy.position.set(bx, -0.1, bz); tg.add(buoy);
        if (i % 3 === 0) { const bl = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 5), lampMat); bl.position.set(bx, 1.0, bz); tg.add(bl); }
      }
    })();

    // ---- Lights (hard capped: hemi + sun + 4 point lights) -----------------
    const hemi = new THREE.HemisphereLight(0x93bdd4, 0x2a3338, 2.2); scene.add(hemi);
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
      bounds: { ...WORLD_BOUNDS }, seaTex: TEX.water, mapRects: [], sky, stars,
      chunks: new Map(), chunkSize: CHUNK_SIZE, chunkStats: null, outerIslands: OUTER_ISLANDS, discovered: {},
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
    // v8: mission visual themes (night / storm / dusk) + lightning flashes (cheap CPU, zero extra lights)
    const THEMES = {
      night: { bg: 0x050b0e, fog: 0x081317, fogD: 0.0042, top: 0x030911, mid: 0x0b1f2b, horizon: 0x3a3a35, glow: 0xd2853f, hemiSky: 0x93bdd4, hemiGround: 0x2a3338, hemiI: 2.2, sunC: 0xb6d2e8, sunI: 2.8, rimC: 0xffa54a, rimI: 0.9, sea: 0x8ab1bd, lampI: 1.0, moonC: 0xc8dce8, starOp: 0.72, lightning: false },
      storm: { bg: 0x04070b, fog: 0x0a1118, fogD: 0.0078, top: 0x02050a, mid: 0x0a1722, horizon: 0x18242c, glow: 0x7d98a8, hemiSky: 0x7696aa, hemiGround: 0x1c252b, hemiI: 1.65, sunC: 0x9eb7c8, sunI: 1.8, rimC: 0x8fb7c8, rimI: 0.55, sea: 0x6f96a4, lampI: 1.35, moonC: 0xaabfce, starOp: 0.06, lightning: true },
      dusk: { bg: 0x110b09, fog: 0x2a1712, fogD: 0.0040, top: 0x190d1f, mid: 0x4a2229, horizon: 0xc9633f, glow: 0xff9a4d, hemiSky: 0xc89378, hemiGround: 0x2b2022, hemiI: 2.0, sunC: 0xffad6e, sunI: 2.9, rimC: 0xff7c3e, rimI: 1.4, sea: 0xa1857a, lampI: 1.0, moonC: 0xffd6ad, starOp: 0.22, lightning: false },
      // v0.20 — air-combat daylight / dawn / daybreak presets (same light rig, zero extra GPU cost)
      dawn: { bg: 0x263748, fog: 0x4d5663, fogD: 0.0012, top: 0x1e3654, mid: 0x5d6f86, horizon: 0xf0b48a, glow: 0xffc27a, hemiSky: 0xc7c4c8, hemiGround: 0x3a3c40, hemiI: 2.3, sunC: 0xffd3a3, sunI: 2.9, rimC: 0xff9d6b, rimI: 1.1, sea: 0x8296a6, lampI: 0.6, moonC: 0xffe0bd, starOp: 0.18, lightning: false },
      day: { bg: 0x79b7dd, fog: 0xa7cfe3, fogD: 0.00085, top: 0x2b6cb0, mid: 0x74b1d6, horizon: 0xdcebf0, glow: 0xffffff, hemiSky: 0xd6ecfa, hemiGround: 0x5f6d70, hemiI: 2.7, sunC: 0xfff4dd, sunI: 3.5, rimC: 0xb5d9ee, rimI: 0.75, sea: 0x6ea5c4, lampI: 0.18, moonC: 0xfffbef, starOp: 0.0, lightning: false },
      daybreak: { bg: 0x2a2a40, fog: 0x6a5c6e, fogD: 0.0011, top: 0x2a2f5e, mid: 0x9c6f86, horizon: 0xffc27a, glow: 0xffd98a, hemiSky: 0xd9c5c8, hemiGround: 0x423d40, hemiI: 2.4, sunC: 0xffd7a1, sunI: 3.2, rimC: 0xff9e77, rimI: 1.3, sea: 0x8a8ea6, lampI: 0.45, moonC: 0xfff0cf, starOp: 0.08, lightning: false }
    };
    world.env = { skyMat: sky.material, hemi, sun, rim, moon, stars, seaMat, lampA, lampB, baseLampA: 95, baseLampB: 105 };
    world.theme = 'night'; world._flashT = 0; world._nextFlash = 6;
    world.applyTheme = function (name) {
      const t = THEMES[name] || THEMES.night; const E = world.env; world.theme = THEMES[name] ? name : 'night'; world._themeBase = t; world._flashT = 0; world._nextFlash = 5 + Math.random() * 6;
      scene.background.setHex(t.bg); scene.fog.color.setHex(t.fog); scene.fog.density = t.fogD;
      E.skyMat.uniforms.top.value.setHex(t.top); E.skyMat.uniforms.mid.value.setHex(t.mid); E.skyMat.uniforms.horizon.value.setHex(t.horizon); E.skyMat.uniforms.glow.value.setHex(t.glow);
      E.hemi.color.setHex(t.hemiSky); E.hemi.groundColor.setHex(t.hemiGround); E.hemi.intensity = t.hemiI;
      E.sun.color.setHex(t.sunC); E.sun.intensity = t.sunI; E.rim.color.setHex(t.rimC); E.rim.intensity = t.rimI;
      E.seaMat.color.setHex(t.sea); E.moon.material.color.setHex(t.moonC); E.stars.material.opacity = t.starOp;
      E.lampA.intensity = E.baseLampA * t.lampI; E.lampB.intensity = E.baseLampB * t.lampI;
    };
    world.updateEnvironment = function (dt) {
      const t = world._themeBase; if (!t || !t.lightning) return; const E = world.env;
      if (world._flashT > 0) {
        world._flashT -= dt; const k = Math.max(0, world._flashT / 0.14);
        E.sun.intensity = t.sunI + 4.5 * k; E.hemi.intensity = t.hemiI + 1.8 * k;
        if (world._flashT <= 0) { E.sun.intensity = t.sunI; E.hemi.intensity = t.hemiI; }
      } else {
        world._nextFlash -= dt;
        if (world._nextFlash <= 0) { world._flashT = 0.14; world._nextFlash = 5.5 + Math.random() * 7; }
      }
    };
    world.applyTheme('night');
    world.applyTheme = world.applyTheme.bind(world);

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

    // ========================================================================
    // v8: dense scene dressing — extra cover, emplacements, wrecks, logistics
    // Added before static merge so draw calls stay low on integrated GPUs.
    // ========================================================================
    (function v8DenseProps() {
      const sbMat = new THREE.MeshStandardMaterial({ color: 0x8d8062, roughness: 0.95, metalness: 0.02 });
      const tarpMat = new THREE.MeshStandardMaterial({ color: 0x3d4a3c, roughness: 0.92, metalness: 0.02 });
      const tarpAlt = new THREE.MeshStandardMaterial({ color: 0x4c4336, roughness: 0.92, metalness: 0.02 });
      const gunMat = new THREE.MeshStandardMaterial({ color: 0x232d2c, roughness: 0.55, metalness: 0.6 });
      const whiteMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8, toneMapped: false });
      // sandbag wall: solid low cover + visible individual bag rows
      function sandbag(x, z, len, alongX = true, h = 1.02) {
        const w = alongX ? len : 0.85, d = alongX ? 0.85 : len;
        addBox({ x, z, w, d, h, mat: sbMat, cover: true, kind: 'lowcover', name: 'sandbag' });
        const rows = Math.max(1, Math.round(h / 0.3));
        for (let r = 0; r < rows; r++) {
          const n = Math.max(1, Math.round(len / 0.55));
          for (let i = 0; i < n; i++) {
            const t = (i + 0.5) / n * len - len / 2; const xx = alongX ? x + t : x + (r % 2 ? 0.05 : -0.05), zz = alongX ? z + (r % 2 ? 0.05 : -0.05) : z + t;
            const bag = new THREE.Mesh(new THREE.SphereGeometry(0.27, 7, 5), sbMat); bag.scale.set(alongX ? 1.15 : 1.5, 0.55, alongX ? 1.5 : 1.15); bag.position.set(xx, 0.16 + r * 0.3, zz); scene.add(bag);
          }
        }
      }
      function tent(x, z, w = 3.2, d = 2.6, mat = tarpMat, h = 1.9) {
        addBox({ x, z, w: w * 0.72, d: d * 0.72, h: 1.45, mat, cover: true, kind: 'lowcover', name: 'tent' });
        decor(w, 0.14, d, x, 1.75, z, mat); decor(w + 0.25, 0.1, 0.12, x, 2.05, z, M.darkMetal);
        decor(0.08, 2.3, 0.08, x - w * 0.44, 1.15, z - d * 0.4, M.steel); decor(0.08, 2.3, 0.08, x + w * 0.44, 1.15, z - d * 0.4, M.steel);
        decor(0.08, 2.3, 0.08, x - w * 0.44, 1.15, z + d * 0.4, M.steel); decor(0.08, 2.3, 0.08, x + w * 0.44, 1.15, z + d * 0.4, M.steel);
      }
      function watchtower(x, z, h = 7.6) {
        for (const [ox, oz] of [[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]]) {
          addBox({ x: x + ox * 0.5, z: z + oz * 0.5, w: 0.3, d: 0.3, h, mat: M.darkMetal, cover: false, kind: 'solid', name: 'tower' }); // half-size footprint collision only near center
        }
        decor(3.1, 0.22, 3.1, x, h, z, M.steel); decor(3.5, 0.12, 3.5, x, h + 1.7, z, M.darkMetal);
        for (const [ox, oz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) decor(0.14, 1.7, 0.14, x + ox, h + 0.95, z + oz, M.darkMetal);
        for (let i = 0; i < 5; i++) decor(0.18, 0.12, 0.75, x + 1.38 + (i % 2) * 0.18, 1.0 + i * 1.25, z - 0.9, M.rust);
        decor(0.75, 0.42, 0.4, x, h + 0.55, z, gunMat); decor(0.18, 0.18, 0.7, x, h + 0.58, z - 0.35, gunMat); decor(0.38, 0.25, 0.08, x, h + 0.42, z + 0.3, M.glowAmber);
      }
      function radarMast(x, z, h = 9.5) {
        addBox({ x, z, w: 1.8, d: 1.8, h: 0.7, mat: M.concreteDark, cover: true, kind: 'lowcover', name: 'radar base' });
        decor(0.36, h, 0.36, x, h / 2 + 0.4, z, M.darkMetal);
        for (let yy = 1.8; yy < h; yy += 1.9) { decor(1.05, 0.1, 0.1, x, yy, z, M.steel); decor(0.1, 0.1, 1.05, x, yy, z, M.steel); }
        const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 0.5, 0.35, 14), M.steel); dish.rotation.x = Math.PI / 2.4; dish.position.set(x + 0.55, h + 0.85, z - 0.2); scene.add(dish);
        decor(0.16, 1.1, 0.16, x, h + 0.15, z, M.darkMetal); decor(0.24, 0.2, 0.24, x, h + 0.8, z, M.glowAmber);
        const cab = decor(1.3, 1.15, 0.85, x, 1.1, z - 1.25, M.concreteDark); decor(0.85, 0.32, 0.05, x, 1.32, z - 1.7, M.glassCyan);
        decor(0.18, 0.7, 0.18, x + 0.4, 2.0, z - 1.3, M.darkMetal); decor(1.1, 0.06, 0.06, x + 0.7, 2.3, z - 1.3, M.steel);
      }
      function truckWreck(x, z, alongX = true, mat = M.rust) {
        const w = alongX ? 4.8 : 2.15, d = alongX ? 2.15 : 4.8;
        addBox({ x, z, w, d, h: 1.45, baseY: 0.38, mat, cover: true, kind: 'lowcover', name: 'truck wreck' });
        decor(alongX ? 1.55 : 1.95, 1.35, alongX ? 1.95 : 1.55, x + (alongX ? 1.65 : 0), 1.35, z + (alongX ? 0 : 1.65), M.darkMetal);
        decor(alongX ? 0.5 : 1.75, 0.4, alongX ? 1.75 : 0.5, x + (alongX ? 2.1 : 0), 1.8, z + (alongX ? 0 : 2.1), M.glassCyan);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const wx = x + (alongX ? sx * 1.45 : 0), wz = z + (alongX ? 0 : sx * 1.45), ox = alongX ? 0 : sz * 0.88, oz = alongX ? sz * 0.88 : 0;
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 10), M.rubber); wheel.rotation.z = Math.PI / 2; wheel.rotation.y = alongX ? 0 : Math.PI / 2; wheel.position.set(wx + ox, 0.42, wz + oz); scene.add(wheel);
        }
        decor(alongX ? 2.9 : 1.8, 0.08, alongX ? 1.8 : 2.9, x, 1.86, z, M.rust);
      }
      function generator(x, z) {
        addBox({ x, z, w: 1.6, d: 1.0, h: 1.15, mat: M.darkMetal, cover: true, kind: 'lowcover', name: 'generator' });
        decor(0.9, 0.42, 0.06, x - 0.15, 0.68, z + 0.53, M.glassCyan); decor(0.5, 0.3, 0.5, x + 0.45, 0.25, z, M.hazard);
        decor(0.12, 0.9, 0.12, x + 0.65, 1.5, z - 0.2, M.steel); decor(0.2, 0.2, 0.2, x + 0.65, 1.9, z - 0.2, M.glowAmber);
      }
      function barrelStack(x, z, n = 3) {
        for (let i = 0; i < n; i++) {
          const bx = x + (i % 2 ? 0.85 : 0), bz = z + (i > 1 ? 0.8 : 0);
          const b = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 1.05, 10), i % 3 === 0 ? M.rust : (i % 3 === 1 ? M.hazard : M.steel)); b.position.set(bx, 0.53, bz); scene.add(b);
          decor(0.82, 0.08, 0.82, bx, 0.78, bz, M.darkMetal);
          if (i === 0) regCollider(b, bx, bz, 0.78, 0.78, 0, 1.05, { cover: true, kind: 'lowcover', name: 'fuel drums' });
        }
      }
      function aaGun(x, z) {
        addBox({ x, z, w: 2.4, d: 2.4, h: 0.55, mat: M.concreteDark, cover: true, kind: 'lowcover', name: 'AA pit' });
        decor(0.85, 0.55, 0.85, x, 0.82, z, gunMat); decor(0.36, 0.3, 1.9, x - 0.2, 1.15, z - 0.25, gunMat); decor(0.36, 0.3, 1.9, x + 0.2, 1.15, z - 0.25, gunMat);
        decor(0.16, 0.55, 0.16, x, 1.45, z + 0.35, gunMat); decor(1.7, 0.12, 0.3, x, 0.72, z + 0.95, sbMat);
        sandbag(x - 1.4, z, 2.2, false); sandbag(x + 1.4, z, 2.2, false);
      }
      function rockCluster(x, z, n = 3, r = 1.0) {
        for (let i = 0; i < n; i++) {
          const a = i * 2.1 + x * 0.13, rr = i === 0 ? 0 : r * 0.85; const sx = x + Math.cos(a) * rr, sz = z + Math.sin(a) * rr, sc = r * (i === 0 ? 1 : 0.55);
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(sc, 0), M.concreteDark); rock.scale.set(1.1, 0.78 + (i % 2) * 0.15, 0.95); rock.rotation.set(i * 0.4, a, i * 0.3); rock.position.set(sx, sc * 0.55, sz); scene.add(rock);
          if (i === 0) regCollider(rock, sx, sz, sc * 1.65, sc * 1.4, 0, sc * 1.2, { cover: true, kind: 'lowcover', name: 'rock' });
        }
      }
      function pillbox(x, z, ry = 0) {
        // rectangular concrete bunker with firing slit + roof slab
        addBox({ x, z, w: 3.0, d: 2.2, h: 1.65, mat: M.concreteDark, cover: true, kind: 'wall', name: 'bunker' });
        decor(3.5, 0.28, 2.7, x, 1.8, z, M.concrete); decor(2.25, 0.24, 0.12, x + Math.sin(ry) * 1.12, 1.25, z + Math.cos(ry) * 1.12, M.rubber);
        decor(1.8, 0.75, 0.3, x - 1.7, 0.38, z + 0.4, sbMat); sandbag(x + 0.1, z - 1.75, 2.6, true);
        barrelStack(x + 2.0, z + 0.7, 2);
      }
      // ---------------- Harbor: checkpoint, logistics, AA & radar sites ----------------
      // East pier gate sandbag checkpoints (leave 4 m centre lane open)
      sandbag(44.3, 14.8, 2.2, true); sandbag(44.3, 19.2, 2.2, true);
      addCrate(44.1, 13.6, 0.95, 0.85, false, M.wood); barrelStack(43.6, 20.4, 2);
      // Extra container stacks along south perimeter (outside objective radii)
      addBox({ x: -14, z: 36.3, w: 5.6, d: 2.5, h: 2.6, mat: containerMat(0x4b5b5f, 'V81'), cover: true, kind: 'container' });
      decor(5.2, 2.3, 2.3, -14.2, 3.75, 36.2, containerMat(0x6e4f36, 'V82'));
      addBox({ x: 7.5, z: 36.3, w: 5.4, d: 2.5, h: 2.6, mat: containerMat(0x3d4b55, 'V83'), cover: true, kind: 'container' });
      decor(4.9, 2.25, 2.3, 7.3, 3.72, 36.3, containerMat(0x5b4634, 'V84'));
      addBox({ x: 39.2, z: 9.4, w: 2.5, d: 5.2, h: 2.6, mat: containerMat(0x4e4e3c, 'V85'), cover: true, kind: 'container' });
      // Radar station & comms mast on CMD station east side (9 m from CMD center)
      radarMast(32.8, 22.8, 9.8); generator(31.0, 24.2); barrelStack(34.2, 24.6, 3);
      // Watchtowers & searchlights
      watchtower(45.2, 35.7, 7.2); watchtower(-44.6, -25.2, 7.4);
      for (const [lx, lz] of [[44.3, -4.5], [-39.0, 35.8]]) { decor(0.26, 5.6, 0.26, lx, 2.8, lz, M.darkMetal); decor(0.8, 0.45, 0.55, lx, 5.75, lz, M.darkMetal); decor(0.58, 0.34, 0.08, lx, 5.75, lz + 0.3, whiteMat); }
      // Wrecked trucks & extra cover in yard edges
      truckWreck(-8.5, 27.6, true, M.concreteDark); truckWreck(36.2, -20.5, false, M.rust);
      // Tents & supply dump near south wall
      tent(2.2, 33.0, 3.2, 2.6, tarpMat); tent(5.8, 33.4, 2.8, 2.4, tarpAlt); generator(-1.0, 34.0);
      addCrate(2.6, 30.9, 1.15, 1.05, true, M.wood, false); addCrate(4.3, 31.1, 1.05, 0.95, false, M.wood);
      barrelStack(0.8, 35.4, 3);
      // Static AA emplacements covering harbor sea lanes
      aaGun(42.4, -11.2); aaGun(-22.2, 35.2); aaGun(16.2, -34.4);
      // Fuel pipes & extra clutter under north tank farm
      for (let i = 0; i < 4; i++) { decor(0.16, 0.16, 12, 19.3 + i * 7.2, 0.75, -43.4, i % 2 ? M.rust : M.steel); decor(0.34, 0.6, 0.34, 19.3 + i * 7.2, 0.35, -38.6, M.hazard); }
      // ---------------- Jungle island: bunkers, MG nests, towers, wrecks ----------------
      pillbox(108.0, 67.6, 0.6); pillbox(117.2, 74.8, -1.1);
      // MG sandbag nests watching beach and outpost approaches
      sandbag(111.6, 68.2, 2.4, true); sandbag(111.2, 67.0, 2.1, false);
      sandbag(119.4, 62.8, 2.4, true); sandbag(120.6, 62.5, 2.0, false);
      sandbag(126.6, 80.2, 2.2, false); sandbag(125.0, 81.0, 2.4, true);
      sandbag(115.4, 85.2, 2.3, true); sandbag(114.4, 86.2, 2.0, false);
      addCrate(112.2, 66.8, 1.05, 1.0, true, M.wood, false); addCrate(119.2, 61.8, 1.0, 0.95, false, M.wood, false);
      barrelStack(124.2, 80.7, 2); barrelStack(116.5, 86.0, 2);
      // Watchtowers overlooking outpost and village
      watchtower(111.5, 64.9, 7.0); watchtower(127.0, 86.4, 7.2);
      // Comms mast / relay near the jammer trailer but clear of objectives
      radarMast(124.5, 94.0, 9.2);
      // Wrecked helicopter near the landing route
      addBox({ x: 108.6, z: 78.8, w: 3.4, d: 1.8, h: 1.35, baseY: 0.32, mat: M.darkMetal, cover: true, kind: 'lowcover', name: 'heli wreck' });
      decor(1.9, 0.75, 1.9, 108.4, 1.8, 78.8, M.rust); decor(0.34, 0.34, 5.8, 108.0, 1.25, 81.8, M.darkMetal);
      for (let i = 0; i < 4; i++) { const ang = i * 1.57 + 0.5; decor(0.16, 0.10, 3.7, 108.4 + Math.cos(ang) * 1.5, 2.2, 78.8 + Math.sin(ang) * 1.5, M.steel); }
      decor(0.9, 0.7, 0.06, 108.4, 1.88, 78.1, M.glassCyan); decor(0.24, 0.24, 0.24, 108.4, 2.15, 79.8, M.glowAmber);
      // Village supply pallets / crates / tarps
      addCrate(115.8, 84.0, 1.15, 1.05, true, M.wood, false); addCrate(123.8, 85.4, 1.1, 1.0, false, M.wood); addCrate(123.0, 93.0, 1.15, 1.05, true, M.wood, false);
      addCrate(114.4, 90.2, 1.15, 1.0, true, M.wood, false); addCrate(121.5, 95.0, 1.05, 0.95, false, M.wood);
      tent(110.2, 82.0, 3.0, 2.4, tarpMat); tent(126.2, 91.4, 2.8, 2.3, tarpAlt);
      // Rock outcrops & fallen logs (cover pockets along jungle routes)
      rockCluster(105.5, 76.5, 3, 1.25); rockCluster(111.0, 79.2, 2, 1.0); rockCluster(122.8, 70.5, 3, 1.2);
      rockCluster(132.0, 73.0, 3, 1.3); rockCluster(130.2, 86.0, 2, 1.0); rockCluster(118.5, 96.0, 3, 1.25); rockCluster(109.5, 90.0, 2, 1.1);
      // Directional signs for landmark readability
      addSign(scene, 'OUTPOST 07', '东岸前哨 · 指挥终端', '#63e5ea', '#0a1215', 112.0, 2.6, 64.0, 3.2, 0.9, 0.5);
      addSign(scene, 'VILLAGE', '村落 · 检查站', '#f0ad2f', '#0b1215', 122.6, 2.4, 85.6, 2.8, 0.8, -0.4);
    })();

    initOuterIslandData(world);
    if (BP.buildBasesStatic) BP.buildBasesStatic(world);
    buildJungleIsland(world);
    buildColliderIndex(world);
    mergeStaticWorld(world);
    registerOuterChunks(world);
    buildNav(world);
    buildCoverPoints(world);
    world.buildOuterChunk = (ch) => buildOuterChunk(world, ch);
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
  // v0.17: CHUNK STREAMING — static meshes are merged per material *per 96m chunk*.
  // Only chunks near the player are attached to the scene; outer-island terrain
  // and props are generated lazily on first load and disposed on unload so the
  // 600×540m theater keeps the memory/GPU footprint of a small harbor level.
  // --------------------------------------------------------------------------
  function ensureChunk(world, cx, cz) {
    const key = cx + ',' + cz; let ch = world.chunks.get(key);
    if (!ch) {
      ch = { key, cx, cz, outer: null, group: null, built: false, loaded: false, base: false, terrainGeo: null, disposables: [] };
      world.chunks.set(key, ch);
    }
    return ch;
  }
  function mergeStaticWorld(world) {
    const scene = world.scene;
    const excluded = new Set();
    const addTree = (o) => { if (o && o.traverse) o.traverse(n => excluded.add(n)); };
    for (const c of world.destructibles) addTree(c.mesh);
    for (const d of world.zoneDecals) excluded.add(d);
    scene.updateMatrixWorld(true);
    const buckets = new Map(); // material -> Map(chunkKey -> {cx,cz,list})
    const box = new THREE.Box3();
    for (const o of scene.children.slice()) {
      if (!o.isMesh || o.isInstancedMesh || excluded.has(o)) continue;
      if (o.children && o.children.length) continue;
      const g = o.geometry, m = o.material;
      if (!g || !g.isBufferGeometry || !m || Array.isArray(m)) continue;
      if (m.isShaderMaterial || m.transparent || m.depthWrite === false) continue;
      if (m.isMeshBasicMaterial && m.map) continue;           // signs / decals: unique canvases
      if (o.userData.holo || o.userData.noMerge || o.userData.noChunk) continue;
      if (!g.attributes.position || !g.attributes.normal) continue;
      if (g.morphAttributes && Object.keys(g.morphAttributes).length) continue;
      box.setFromObject(o);
      if (!isFinite(box.min.x + box.max.x + box.min.z + box.max.z)) continue;
      const ccx = Math.floor(((box.min.x + box.max.x) * 0.5) / CHUNK_SIZE);
      const ccz = Math.floor(((box.min.z + box.max.z) * 0.5) / CHUNK_SIZE);
      let b = buckets.get(m); if (!b) buckets.set(m, b = new Map());
      const key = ccx + ',' + ccz; let bk = b.get(key);
      if (!bk) b.set(key, bk = { cx: ccx, cz: ccz, list: [] });
      bk.list.push(o);
    }
    let mergedDraws = 0, sourceMeshes = 0;
    for (const [mat, b] of buckets) {
      for (const bk of b.values()) {
        const list = bk.list;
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
        const ch = ensureChunk(world, bk.cx, bk.cz);
        if (!ch.group) { ch.group = new THREE.Group(); ch.group.name = 'chunk_' + ch.key; }
        ch.group.add(merged);
        if (!ch.loaded) { scene.add(ch.group); ch.loaded = true; ch.built = true; ch.base = true; }
        mergedDraws++;
        for (const o of list) scene.remove(o);
      }
    }
    world.mergeStats = { mergedDraws, sourceMeshes, savedCalls: sourceMeshes - mergedDraws, chunks: world.chunks.size };
  }

  // Register outer island chunk descriptors (bounds of every island, expanded a little for wobble).
  function registerOuterChunks(world) {
    for (const oi of OUTER_ISLANDS) {
      const rx = oi.rx * 1.16, rz = oi.rz * 1.16;
      const c0 = Math.floor((oi.x - rx) / CHUNK_SIZE), c1 = Math.floor((oi.x + rx) / CHUNK_SIZE);
      const r0 = Math.floor((oi.z - rz) / CHUNK_SIZE), r1 = Math.floor((oi.z + rz) / CHUNK_SIZE);
      for (let cx = c0; cx <= c1; cx++) for (let cz = r0; cz <= r1; cz++) {
        const ch = ensureChunk(world, cx, cz);
        if (!ch.outer) { ch.outer = oi.id; ch.built = false; }
      }
    }
  }

  // Static collision footprints + zones + shipping lane for the outer islands.
  // Visual meshes are NOT built here — they are attached lazily by buildOuterChunk.
  function initOuterIslandData(world) {
    for (const oi of OUTER_ISLANDS) {
      world.zones[oi.zone] = { id: oi.zone, name: oi.name, x: oi.x, z: oi.z, r: 14.5, outer: true };
      const baseY = oi.flatH;
      const defs = [
        { type: 'bunker', dx: 3.2, dz: 1.4, w: 4.4, d: 3.2, h: 2.7, kind: 'wall', cover: true },
        { type: 'sand', dx: -4.8, dz: -4.2, w: 3.8, d: 0.65, h: 0.95, kind: 'lowcover', cover: true },
        { type: 'sand', dx: 4.8, dz: -4.3, w: 3.4, d: 0.65, h: 0.95, kind: 'lowcover', cover: true },
        { type: 'sand', dx: -1.2, dz: 5.2, w: 3.6, d: 0.65, h: 0.95, kind: 'lowcover', cover: true },
        { type: 'sand', dx: 2.4, dz: 5.4, w: 2.8, d: 0.65, h: 0.95, kind: 'lowcover', cover: true },
        { type: 'crate', dx: -6.0, dz: 0.6, w: 1.2, d: 1.2, h: 1.1, kind: 'lowcover', cover: true },
        { type: 'crate', dx: 5.8, dz: 3.4, w: 1.2, d: 1.1, h: 1.05, kind: 'lowcover', cover: true },
        { type: 'tower', dx: -5.6, dz: 4.4, w: 2.3, d: 2.3, h: 6.2, kind: 'solid', cover: false },
        { type: 'mast', dx: 7.0, dz: 5.4, w: 0.6, d: 0.6, h: 7.0, kind: 'solid', cover: false },
        { type: 'beacon', dx: -1.4, dz: -7.6, w: 0.35, d: 0.35, h: 2.6, kind: 'solid', cover: false }
      ];
      for (const d of defs) {
        const lm = { type: d.type, x: oi.x + d.dx, z: oi.z + d.dz, baseY, w: d.w, d: d.d, h: d.h, cover: d.cover, kind: d.kind, name: oi.id + ' ' + d.type };
        oi.landmarks.push(lm);
        const c = world.regCollider(null, lm.x, lm.z, lm.w, lm.d, baseY, lm.h, { cover: lm.cover, kind: lm.kind, name: lm.name, navBlock: true });
        c.terrainCollider = true; c.navBlock = lm.kind !== 'roof';
        if (lm.cover || lm.kind === 'wall' || lm.kind === 'lowcover') world.mapRects.push({ x: lm.x, z: lm.z, w: lm.w, d: lm.d, baseY, h: lm.h, kind: lm.cover ? 'cover' : 'wall' });
      }
    }
    world.routes.push({
      name: '外岛巡航线', color: '#4c9bb0',
      pts: [[52, 17], [112, 232], [228, 128], [302, 18], [120, -64], [-146, -150], [-152, 162], [52, 17]]
    });
  }

  function ensureOuterRes(world) {
    if (world._outerRes) return world._outerRes;
    const M = world.M || {};
    const L = (c) => new THREE.MeshLambertMaterial({ color: c });
    const r = {
      terrainMat: new THREE.MeshLambertMaterial({ vertexColors: true }),
      canopyMat: L(0x2c6640), canopyMat2: L(0x3f7a4a), trunkMat: L(0x4b3b2b), rockMat: L(0x5e6a62),
      concrete: M.concreteDark || L(0x4c5a60), steel: M.steel || L(0x83959c), wood: M.wood || L(0xb99c78),
      hazard: M.hazard || L(0xd08d3a), glow: M.glowAmber || new THREE.MeshBasicMaterial({ color: 0xffbd54, toneMapped: false }),
      glass: M.glassCyan || new THREE.MeshLambertMaterial({ color: 0x1cb6be })
    };
    r.canopyGeo = new THREE.ConeGeometry(1.25, 3.4, 6); r.canopyGeo.translate(0, 1.7, 0);
    r.trunkGeo = new THREE.CylinderGeometry(0.14, 0.2, 1.5, 5); r.trunkGeo.translate(0, 0.75, 0);
    r.rockGeo = new THREE.DodecahedronGeometry(1, 0);
    r.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    r.cylGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
    world._outerRes = r; return r;
  }

  function buildOuterChunk(world, chunk) {
    if (chunk.loaded && chunk.group) return chunk.group;
    const oi = OUTER_ISLANDS.find(x => x.id === chunk.outer); if (!oi) return null;
    const R = ensureOuterRes(world); const group = new THREE.Group(); group.name = 'outer_' + oi.id + '_' + chunk.key;
    const x0 = chunk.cx * CHUNK_SIZE, z0 = chunk.cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
    // --- terrain patch (17×17 vertices, vertex-coloured, one draw call) ---
    const N = 16, V = N + 1; const pos = new Float32Array(V * V * 3), col = new Float32Array(V * V * 3), idx = [];
    const cSand = [0.38, 0.34, 0.26], cWet = [0.25, 0.24, 0.19], cGrass = [0.12, 0.24, 0.16], cGrass2 = [0.18, 0.31, 0.19], cGravel = [0.22, 0.21, 0.18], cUnder = [0.05, 0.12, 0.14];
    let anyLand = false;
    for (let r = 0; r < V; r++) for (let c = 0; c < V; c++) {
      const x = x0 + c * CHUNK_SIZE / N, z = z0 + r * CHUNK_SIZE / N; const raw = outerRaw(x, z, oi);
      const y = raw > 0 ? raw : -1.5; if (raw > 0.02) anyLand = true;
      const k = (r * V + c) * 3; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      let rgb;
      if (raw <= 0.02) rgb = cUnder;
      else {
        const dc = Math.hypot(x - oi.x, z - oi.z), dl = Math.hypot(x - oi.landing.x, z - oi.landing.z);
        if (dc < 14.5) rgb = cGravel;
        else if (dl < 10.5 || raw < 0.65) rgb = cWet;
        else if (raw < 1.35) rgb = cSand;
        else { const n = 0.5 + 0.5 * Math.sin(x * 0.71 + oi.seed) * Math.cos(z * 0.63 - oi.seed); rgb = [cGrass[0] + (cGrass2[0] - cGrass[0]) * n, cGrass[1] + (cGrass2[1] - cGrass[1]) * n, cGrass[2] + (cGrass2[2] - cGrass[2]) * n]; }
        const shade = 0.86 + 0.14 * Math.min(1, raw / 3.2) + 0.05 * Math.sin(x * 1.7 + z * 1.3);
        rgb = [rgb[0] * shade, rgb[1] * shade, rgb[2] * shade];
      }
      col[k] = rgb[0]; col[k + 1] = rgb[1]; col[k + 2] = rgb[2];
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const a = r * V + c, b = a + 1, d = a + V, e = d + 1; idx.push(a, d, b, b, d, e);
    }
    if (anyLand) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
      const terrain = new THREE.Mesh(geo, R.terrainMat); terrain.matrixAutoUpdate = false; terrain.frustumCulled = true;
      group.add(terrain); chunk.terrainGeo = geo;
    }
    // --- deterministic scattered trees / rocks (instanced: 3 extra draw calls max) ---
    let seed = (chunk.cx * 374761393 + chunk.cz * 668265263 + (oi.seed * 10000 | 0)) >>> 0;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const trees = [], rocks = [];
    for (let i = 0; i < 64; i++) {
      const x = x0 + rnd() * CHUNK_SIZE, z = z0 + rnd() * CHUNK_SIZE;
      const raw = outerRaw(x, z, oi); if (raw < 1.05) continue;
      const rN = Math.hypot((x - oi.x) / oi.rx, (z - oi.z) / oi.rz); if (rN > 0.88) continue;
      if (Math.hypot(x - oi.x, z - oi.z) < 18.5 || Math.hypot(x - oi.landing.x, z - oi.landing.z) < 13.5) continue;
      if (rnd() < 0.74) trees.push({ x, y: raw, z, s: 0.8 + rnd() * 0.75, wide: rnd(), rot: rnd() * 6.28 });
      else rocks.push({ x, y: raw, z, s: 0.45 + rnd() * 1.05, rot: rnd() * 6.28 });
    }
    chunk.disposables = [];
    if (trees.length) {
      const canopies = new THREE.InstancedMesh(R.canopyGeo, R.canopyMat, trees.length);
      const trunks = new THREE.InstancedMesh(R.trunkGeo, R.trunkMat, trees.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(0, t.rot, 0); dummy.scale.set(t.s, t.s, t.s); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(t.x, t.y + 1.15 * t.s, t.z); dummy.scale.set(t.s * (0.85 + t.wide * 0.4), t.s * (0.95 + t.wide * 0.9), t.s * (0.85 + t.wide * 0.4)); dummy.updateMatrix(); canopies.setMatrixAt(i, dummy.matrix);
      }
      canopies.instanceMatrix.needsUpdate = true; trunks.instanceMatrix.needsUpdate = true; canopies.frustumCulled = false; trunks.frustumCulled = false;
      group.add(canopies, trunks); chunk.disposables.push(canopies, trunks);
    }
    if (rocks.length) {
      const rm = new THREE.InstancedMesh(R.rockGeo, R.rockMat, rocks.length); const dummy = new THREE.Object3D();
      for (let i = 0; i < rocks.length; i++) {
        const t = rocks[i]; dummy.position.set(t.x, t.y + 0.18 * t.s, t.z); dummy.rotation.set(0, t.rot, 0); dummy.scale.set(t.s, t.s * 0.62, t.s * 0.85); dummy.updateMatrix(); rm.setMatrixAt(i, dummy.matrix);
      }
      rm.instanceMatrix.needsUpdate = true; rm.frustumCulled = false; group.add(rm); chunk.disposables.push(rm);
    }
    // --- landmark visuals (only those falling into this chunk; colliders were registered once) ---
    const bx0 = x0 - 2, bx1 = x1 + 2, bz0 = z0 - 2, bz1 = z1 + 2;
    const boxViz = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(R.boxGeo, mat); m.scale.set(w, h, d); m.position.set(x, y, z); group.add(m); return m; };
    const cylViz = (rr, h, mat, x, y, z) => { const m = new THREE.Mesh(R.cylGeo, mat); m.scale.set(rr, h, rr); m.position.set(x, y, z); group.add(m); return m; };
    for (const lm of oi.landmarks) {
      if (lm.x < bx0 || lm.x > bx1 || lm.z < bz0 || lm.z > bz1) continue;
      const by = lm.baseY;
      if (lm.type === 'bunker') {
        boxViz(lm.w, lm.h, lm.d, R.concrete, lm.x, by + lm.h / 2, lm.z);
        boxViz(lm.w + 0.5, 0.22, lm.d + 0.5, R.steel, lm.x, by + lm.h + 0.11, lm.z);
        boxViz(0.9, 1.85, 0.12, R.glass, lm.x, by + 0.95, lm.z - lm.d / 2 - 0.06);
      } else if (lm.type === 'sand') {
        boxViz(lm.w, lm.h, lm.d, R.wood, lm.x, by + lm.h / 2, lm.z);
        boxViz(lm.w * 0.92, 0.15, lm.d + 0.16, R.concrete, lm.x, by + lm.h + 0.07, lm.z);
      } else if (lm.type === 'crate') {
        boxViz(lm.w, lm.h, lm.d, R.wood, lm.x, by + lm.h / 2, lm.z);
        boxViz(lm.w + 0.08, 0.12, lm.d + 0.08, R.hazard, lm.x, by + lm.h - 0.16, lm.z);
      } else if (lm.type === 'tower') {
        for (const sx of [-0.85, 0.85]) for (const sz of [-0.85, 0.85]) boxViz(0.22, lm.h, 0.22, R.steel, lm.x + sx, by + lm.h / 2, lm.z + sz);
        boxViz(2.6, 0.22, 2.6, R.wood, lm.x, by + lm.h - 0.55, lm.z);
        boxViz(3.0, 0.2, 3.0, R.steel, lm.x, by + lm.h + 1.25, lm.z);
        boxViz(0.36, 0.36, 0.36, R.glow, lm.x + 1.1, by + lm.h + 0.05, lm.z - 1.1);
      } else if (lm.type === 'mast') {
        cylViz(0.16, lm.h, R.steel, lm.x, by + lm.h / 2, lm.z);
        boxViz(1.5, 0.8, 0.24, R.steel, lm.x, by + lm.h - 0.7, lm.z);
        boxViz(0.34, 0.34, 0.34, R.glow, lm.x, by + lm.h + 0.2, lm.z);
      } else if (lm.type === 'beacon') {
        cylViz(0.11, lm.h, R.steel, lm.x, by + lm.h / 2, lm.z);
        boxViz(0.4, 0.4, 0.4, R.glow, lm.x, by + lm.h + 0.1, lm.z);
      }
    }
    world.scene.add(group); chunk.group = group; chunk.loaded = true; chunk.built = true;
    return group;
  }

  // Runtime chunk streamer: called once per frame with player position.
  const WorldChunks = {
    radius: 150, unloadRadius: 208, t: 0, lastPos: null, _first: true, lastBuildMs: 0,
    init() { this.t = 0; this.lastPos = null; this._first = true; this.lastBuildMs = 0; },
    _load(w, ch) {
      if (ch.loaded) return;
      if (ch.outer) { w.buildOuterChunk(ch); if (!ch.group) { ch.loaded = false; return; } }
      else if (ch.group) { w.scene.add(ch.group); ch.loaded = true; }
    },
    _unload(w, ch) {
      if (!ch.loaded) return;
      if (ch.group) w.scene.remove(ch.group);
      ch.loaded = false;
      if (ch.outer) {
        if (ch.terrainGeo) { ch.terrainGeo.dispose(); ch.terrainGeo = null; }
        if (ch.disposables && ch.disposables.length) { for (const d of ch.disposables) { if (d && d.dispose) d.dispose(); } ch.disposables.length = 0; }
        ch.group = null; ch.built = false;
      }
    },
    _discover(w, oi) {
      if (!w.discovered) w.discovered = {};
      if (w.discovered[oi.id]) return; w.discovered[oi.id] = true;
      const p = G.player; if (p && p.cp < p.maxCp) p.cp++;
      if (G.stats) G.stats.outerIslands = (G.stats.outerIslands || 0) + 1;
      const n = Object.keys(w.discovered).length;
      if (BP.toast) BP.toast(`已抵达「${oi.name}」 · 外岛区块已载入（${n} / ${OUTER_ISLANDS.length}）· 指挥点 +1`, 'good', 3200);
      if (BP.radio) BP.radio('指挥中心', `${oi.name}信标已接入战区链路，区块地形数据同步完成。`, 2800);
      if (BP.SquadVoice) BP.SquadVoice.feed('OVERSEER · 上级指挥', `小队已登上${oi.name}，外岛区块载入完成（${n}/${OUTER_ISLANDS.length}）。`);
      try { if (window.AudioSys && AudioSys.objective) AudioSys.objective(); } catch (e) { /* optional */ }
    },
    update(pos, dt, force) {
      const w = G.world; if (!w || !w.chunks || !pos) return;
      if (!isFinite(pos.x + pos.z)) return;
      if (this._first) { force = true; this._first = false; }
      const moved = !this.lastPos || Math.hypot(pos.x - this.lastPos.x, pos.z - this.lastPos.z);
      this.t -= (dt || 0);
      if (!force && moved < 26 && this.t > 0) return;
      this.t = 0.22; this.lastPos = { x: pos.x, z: pos.z };
      const R = this.radius, RU = this.unloadRadius, CS = w.chunkSize || CHUNK_SIZE;
      const toLoad = [];
      for (const ch of w.chunks.values()) {
        const cxw = (ch.cx + 0.5) * CS, czw = (ch.cz + 0.5) * CS;
        const d = Math.hypot(cxw - pos.x, czw - pos.z);
        if (!ch.loaded && d < R + 16) toLoad.push({ ch, d });
      }
      toLoad.sort((a, b) => a.d - b.d);
      let outerBudget = force ? 99 : 2, built = 0, tBuild = 0;
      for (const it of toLoad) {
        if (it.ch.outer) { if (outerBudget <= 0) continue; outerBudget--; const t0 = performance.now(); this._load(w, it.ch); const ms = performance.now() - t0; tBuild += ms; this.lastBuildMs = +ms.toFixed(2); if (it.ch.loaded) built++; }
        else this._load(w, it.ch);
      }
      for (const ch of w.chunks.values()) {
        if (!ch.loaded) continue;
        const cxw = (ch.cx + 0.5) * CS, czw = (ch.cz + 0.5) * CS;
        if (Math.hypot(cxw - pos.x, czw - pos.z) > RU) this._unload(w, ch);
      }
      if (BP.outerIslandAt) { const oi = BP.outerIslandAt(pos.x, pos.z); if (oi && !(w.discovered && w.discovered[oi.id])) this._discover(w, oi); }
      let loaded = 0, outerLoaded = 0, outerTotal = 0;
      for (const ch of w.chunks.values()) { if (ch.loaded) { loaded++; if (ch.outer) outerLoaded++; } if (ch.outer) outerTotal++; }
      w.chunkStats = { loaded, total: w.chunks.size, outerLoaded, outerTotal, built, lastBuildMs: this.lastBuildMs };
    },
    stats() {
      const w = G.world; if (!w) return { loaded: 0, total: 0, outerLoaded: 0, outerTotal: 0, built: 0, lastBuildMs: 0 };
      if (w.chunkStats) return w.chunkStats;
      let loaded = 0, outerLoaded = 0, outerTotal = 0;
      if (w.chunks) for (const ch of w.chunks.values()) { if (ch.loaded) { loaded++; if (ch.outer) outerLoaded++; } if (ch.outer) outerTotal++; }
      return { loaded, total: w.chunks ? w.chunks.size : 0, outerLoaded, outerTotal, built: 0, lastBuildMs: 0 };
    }
  };

  // --------------------------------------------------------------------------
  // Navigation grid + A* pathfinding
  // --------------------------------------------------------------------------
  function buildNav(world) {
    // v0.17: nav grid spans the full 600×540 m theater (includes all outer islands).
    // Collider lookups use the 8m X-slice index so 144k cell tests stay fast.
    const cell = 1.5, minX = WORLD_BOUNDS.minX + 0.75, maxX = WORLD_BOUNDS.maxX - 0.75;
    const minZ = WORLD_BOUNDS.minZ + 0.75, maxZ = WORLD_BOUNDS.maxZ - 0.75;
    const cols = Math.round((maxX - minX) / cell) + 1, rows = Math.round((maxZ - minZ) / cell) + 1;
    const blocked = new Uint8Array(cols * rows);
    const navCols = world.colliders.filter(co => co.solid && co.navBlock !== false && co.kind !== 'step' && co.kind !== 'roof' && co.kind !== 'elevated' && co.top > 0.55 && (co.bottom < 1.6 || co.terrainCollider));
    const navSet = new Set(navCols); const grid = world.colGrid;
    for (let r = 0; r < rows; r++) {
      const z = minZ + r * cell;
      for (let c = 0; c < cols; c++) {
        const x = minX + c * cell;
        let b = onLandXZ(x, z) ? 0 : 1;
        if (!b && grid) {
          const ci = Math.floor((x - grid.x0) * grid.inv);
          const bucket = grid.buckets[ci] || null;
          if (bucket) {
            for (let k = 0; k < bucket.length; k++) {
              const co = bucket[k]; if (!navSet.has(co)) continue;
              if (x > co.minX - .42 && x < co.maxX + .42 && z > co.minZ - .42 && z < co.maxZ + .42) { b = 1; break; }
            }
          }
        } else if (!b) {
          for (let k = 0; k < navCols.length; k++) {
            const co = navCols[k];
            if (x > co.minX - .42 && x < co.maxX + .42 && z > co.minZ - .42 && z < co.maxZ + .42) { b = 1; break; }
          }
        }
        blocked[r * cols + c] = b;
      }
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
          // avoid points on top of elevated colliders, but allow hills on the jungle / outer islands
          const th = terrainHeightAt(x, z);
          const fl = BP.floorAt ? BP.floorAt(x, z, th + 0.2, 0.5) : th; if (fl > th + 0.55) continue;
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
    const gh = islandGroundH(x, z);
    if (gh > f && gh <= currentY + stepUp + 0.030) f = gh;
    const oh = outerGroundH(x, z);
    if (oh > f && oh <= currentY + stepUp + 0.030) f = oh;
    return f;
  }
  // v8: spawn floor — island terrain is a height grid (not collider), so read its true height directly.
  // Avoids placing new island insertions / enemies below hills when the step-up limit cannot reach terrain.
  function spawnFloorAt(x, z) {
    let f = floorAt(x, z, 0.3, 0.42);
    const gh = terrainHeightAt(x, z); if (gh > f) f = gh;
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
  BP.applyMissionTheme = function (name) { if (G.world && G.world.applyTheme) G.world.applyTheme(name || 'night'); };
  BP.setShowLayout = setShowLayout; BP.updateShowcase = updateShowcase; BP.setShowWeapon = setShowWeapon;
  BP.navCell = navCell; BP.navBlockedAt = navBlockedAt; BP.navNearestFree = navNearestFree; BP.navLineClear = navLineClear; BP.navFindPath = navFindPath;
  BP.findCoverPoint = findCoverPoint; BP.floorAt = floorAt; BP.spawnFloorAt = spawnFloorAt; BP.collidesAt = collidesAt; BP.onLand = onLandXZ; BP.ISLAND = ISLAND; BP.islandGroundH = islandGroundH; BP.islandMul = islandMul; BP.signTexture = signTexture; BP.containerMat = containerMat; BP.TEX = TEX;
  BP.OUTER_ISLANDS = OUTER_ISLANDS; BP.WORLD_BOUNDS = WORLD_BOUNDS; BP.WorldChunks = WorldChunks; BP.outerIslandAt = outerIslandAt; BP.outerGroundH = outerGroundH; BP.terrainHeightAt = terrainHeightAt; BP.clampLand = clampLand; BP.outerRaw = outerRaw; BP.CHUNK_SIZE = CHUNK_SIZE;
})();