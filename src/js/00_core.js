/* ==========================================================================
   BREACH PROTOCOL / 破阵协议 — vertical slice
   00_core.js  Core utilities, global state, input, event helpers
   ========================================================================== */
(function () {
  'use strict';
  const THREE = window.THREE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
  const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const choose = arr => arr[Math.floor(Math.random() * arr.length)];
  const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 0.5;
  const nowSec = () => performance.now() / 1000;
  const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const angleLerp = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
  const uid = (() => { let n = 0; return (p = 'id') => `${p}_${++n}`; })();
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const BP = window.BP = window.BP || {};
  const SAVE_KEY = 'breach_protocol_save_v1';
  const SAVE_BACKUP_KEY = 'breach_protocol_save_v1_backup';
  const SAVE_FORMAT = 'breach-protocol-save';
  const VERSION = '0.21.0';

  // High-level app state. Scene objects are attached after construction.
  const G = {
    mode: 'boot',           // boot | menu | hub | deploy | reacquire | playing | paused | tactical | command | results
    prevMode: null,
    sceneKind: 'show',      // show | world
    time: 0,                // real seconds
    runTime: 0,             // simulation seconds this mission
    timeScale: 1,
    mission: null,
    missionDef: null,
    missionRuntime: null,
    insertion: 0,
    hubTab: 'map',
    deployTab: null,
    save: null,
    settings: null,
    world: null,
    player: null,
    allies: [],
    enemies: [],
    pickups: [],
    projectiles: [],
    rockets: [],
    friendlyDrones: [],
    smokes: [],
    effects: [],
    floaters: [],
    showPreview: null,
    pausedFrom: null,
    lockWanted: false,
    canvas: null,
    renderer: null,
    camera: null,
    showScene: null,
    showCamera: null,
    stats: null,
    lastError: null,
    ready: false,
    qaBypassLock: false,
    squadTactics: null,
    commanderLog: [],
    frago: '',
    squadDoctrine: null,
    squadFeed: [],
    squadComboCd: { blitz: 0, bulwark: 0, triage: 0 },
    hqDirective: null,
    hqDirectiveCount: 0,
    // v0.12 指挥威信 / 临场决策
    authority: 70,
    decisionLog: [],
    decisionsUsed: 0,
    dragT: 0,
    dragMate: null,
    difficulty: 'recruit'
  };

  // Input is deliberately simple: real key state + one-frame edges.
  const Input = {
    keys: new Set(),
    justKeys: new Set(),
    mouseDown: false,
    firePressed: false,
    adsDown: false,
    adsPressed: false,
    wheel: 0,
    mouseDX: 0,
    mouseDY: 0,
    locked: false,
    clear() {
      this.keys.clear(); this.justKeys.clear();
      this.mouseDown = false; this.firePressed = false;
      this.adsDown = false; this.adsPressed = false;
      this.wheel = 0; this.mouseDX = 0; this.mouseDY = 0;
    },
    endFrame() {
      this.justKeys.clear(); this.firePressed = false; this.adsPressed = false; this.wheel = 0;
      this.mouseDX = 0; this.mouseDY = 0;
    },
    down(code) { return this.keys.has(code); }
  };

  // Tiny DOM toast/radio helper.
  let toastTimer = 0;
  function toast(text, kind = 'info', ms = 2400) {
    const el = $('#toast');
    if (!el) return;
    el.className = `toast show ${kind}`;
    el.innerHTML = `<span class="toast-mark"></span><span>${esc(text)}</span>`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast'; }, ms);
  }
  function radio(speaker, text, ms = 4500) {
    const el = $('#radio');
    if (!el) return;
    el.innerHTML = `<div class="radio-head"><span class="radio-dot"></span>${esc(speaker)} // 战术频道</div><div class="radio-body">${esc(text)}</div>`;
    el.classList.add('show');
    clearTimeout(radio._t);
    radio._t = setTimeout(() => el.classList.remove('show'), ms);
    if (window.AudioSys) AudioSys.radio();
  }

  // Safe localStorage wrapper (file:// in some browsers can throw).
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* private mode or disabled storage */ }
    return null;
  }
  function writeSave(save) {
    try {
      const next = JSON.stringify(save);
      const prev = localStorage.getItem(SAVE_KEY);
      // v0.18: keep a one-step rollback snapshot before every write. Never overwrite a valid
      // backup with an empty/corrupt payload.
      if (prev && prev !== next) { try { JSON.parse(prev); localStorage.setItem(SAVE_BACKUP_KEY, prev); } catch (e2) { } }
      localStorage.setItem(SAVE_KEY, next);
      return true;
    }
    catch (e) { return false; }
  }
  function loadSaveBackup() {
    try { const raw = localStorage.getItem(SAVE_BACKUP_KEY); if (raw) return JSON.parse(raw); } catch (e) { }
    return null;
  }

  // Linear AABB / ray helpers shared by bullets, AI line-of-sight and shell casing logic.
  // v6 perf: scalar slab math (zero allocations in the hot path).
  function rayAABB(ox, oy, oz, dx, dy, dz, b, maxT) {
    let tmin = 0, tmax = maxT, axis = -1, sign = 0;
    if (Math.abs(dx) < 1e-8) { if (ox < b.minX || ox > b.maxX) return Infinity; }
    else { let t1 = (b.minX - ox) / dx, t2 = (b.maxX - ox) / dx; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) { tmin = t1; axis = 0; sign = dx > 0 ? -1 : 1; } if (t2 < tmax) tmax = t2; if (tmin > tmax) return Infinity; }
    if (Math.abs(dy) < 1e-8) { if (oy < b.minY || oy > b.maxY) return Infinity; }
    else { let t1 = (b.minY - oy) / dy, t2 = (b.maxY - oy) / dy; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) { tmin = t1; axis = 1; sign = dy > 0 ? -1 : 1; } if (t2 < tmax) tmax = t2; if (tmin > tmax) return Infinity; }
    if (Math.abs(dz) < 1e-8) { if (oz < b.minZ || oz > b.maxZ) return Infinity; }
    else { let t1 = (b.minZ - oz) / dz, t2 = (b.maxZ - oz) / dz; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) { tmin = t1; axis = 2; sign = dz > 0 ? -1 : 1; } if (t2 < tmax) tmax = t2; if (tmin > tmax) return Infinity; }
    if (tmin < 0 || tmin > maxT) return Infinity;
    return { t: tmin, axis, sign };
  }
  // Allocation-free slab test: returns hit distance or Infinity.
  function rayAABBT(ox, oy, oz, dx, dy, dz, b, maxT, pad) {
    let tmin = 0, tmax = maxT;
    if (Math.abs(dx) < 1e-8) { if (ox < b.minX - pad || ox > b.maxX + pad) return Infinity; }
    else { let t1 = (b.minX - pad - ox) / dx, t2 = (b.maxX + pad - ox) / dx; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return Infinity; }
    if (Math.abs(dy) < 1e-8) { if (oy < b.minY || oy > b.maxY) return Infinity; }
    else { let t1 = (b.minY - oy) / dy, t2 = (b.maxY - oy) / dy; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return Infinity; }
    if (Math.abs(dz) < 1e-8) { if (oz < b.minZ - pad || oz > b.maxZ + pad) return Infinity; }
    else { let t1 = (b.minZ - pad - oz) / dz, t2 = (b.maxZ + pad - oz) / dz; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return Infinity; }
    if (tmin < 0 || tmin > maxT) return Infinity;
    return tmin;
  }
  // 3D segment vs infinite vertical cylinder around (cx,cz), radius r.
  function rayCylinder(ox, oz, dx, dz, cx, cz, r, maxT) {
    const fx = ox - cx, fz = oz - cz;
    const a = dx * dx + dz * dz;
    const b = 2 * (fx * dx + fz * dz);
    const c = fx * fx + fz * fz - r * r;
    if (a < 1e-8) return c <= 0 ? 0 : Infinity;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return Infinity;
    const sq = Math.sqrt(disc);
    const t1 = (-b - sq) / (2 * a), t2 = (-b + sq) / (2 * a);
    if (t1 >= 0 && t1 <= maxT) return t1;
    if (t1 < 0 && t2 >= 0) return 0;
    return Infinity;
  }
  // v6 perf: colliders are bucketed along X (8m slices) in 03_level; queries only scan relevant columns.
  function colliderBuckets(x0, x1, cb) {
    const W = G.world; if (!W) return;
    const grid = W.colGrid;
    if (!grid) { const cols = W.colliders; for (let i = 0; i < cols.length; i++) cb(cols[i]); return; }
    let i0 = Math.floor((x0 - grid.x0) * grid.inv), i1 = Math.floor((x1 - grid.x0) * grid.inv);
    if (i0 > i1) { const t = i0; i0 = i1; i1 = t; }
    if (i0 < 0) i0 = 0; if (i1 >= grid.cols) i1 = grid.cols - 1;
    for (let c = i0; c <= i1; c++) { const b = grid.buckets[c]; for (let j = 0; j < b.length; j++) cb(b[j]); }
  }
  let _lbStamp = 0;
  function lineBlocked(ax, ay, az, bx, by, bz, pad = 0) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const maxT = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (maxT < 1e-5) return false;
    if (!G.world) return false;
    const ndx = dx / maxT, ndy = dy / maxT, ndz = dz / maxT;
    const lim = maxT - 0.15, grid = G.world.colGrid, stamp = ++_lbStamp;
    if (grid) {
      let i0 = Math.floor(((ax < bx ? ax : bx) - pad - grid.x0) * grid.inv), i1 = Math.floor(((ax > bx ? ax : bx) + pad - grid.x0) * grid.inv);
      if (i0 < 0) i0 = 0; if (i1 >= grid.cols) i1 = grid.cols - 1;
      for (let ci = i0; ci <= i1; ci++) {
        const bucket = grid.buckets[ci];
        for (let j = 0; j < bucket.length; j++) {
          const c = bucket[j]; if (c._lb === stamp || !c.blocksBullets || c.destroyed) continue; c._lb = stamp;
          if (rayAABBT(ax, ay, az, ndx, ndy, ndz, c, lim, pad) < lim) return true;
        }
      }
      return false;
    }
    const cols = G.world.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.blocksBullets || c.destroyed) continue;
      if (rayAABBT(ax, ay, az, ndx, ndy, ndz, c, lim, pad) < lim) return true;
    }
    return false;
  }

  // Expose shared helpers on BP; downstream modules are concatenated in the same closure.
  Object.assign(BP, { THREE, $, $$, clamp, lerp, damp, rand, randInt, choose, gauss, nowSec, fmtTime, esc, dist2D, angleLerp, uid, sleep, SAVE_KEY, VERSION, G, Input, toast, radio, loadSave, writeSave, loadSaveBackup, SAVE_BACKUP_KEY, SAVE_FORMAT, rayAABB, rayAABBT, rayCylinder, colliderBuckets, lineBlocked });
})();