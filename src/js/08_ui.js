/* ==========================================================================
   08_ui.js  Menus, operations hub, deployment, HUD, tactical map, settings
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { G, clamp, esc, fmtTime, Input } = BP;
  const $ = BP.$;
  const $$ = BP.$$;
  const AS = window.AudioSys;

  // v0.17: open theater art — 620×560 m canvas at 2.4 px/m (harbor + jungle + 5 outer islands)
  const MAP_X0 = -250, MAP_Z0 = -250, MAP_X1 = 370, MAP_Z1 = 310, MAP_SCALE = 2.4;
  const MAP_W = (MAP_X1 - MAP_X0) * MAP_SCALE, MAP_H = (MAP_Z1 - MAP_Z0) * MAP_SCALE, MAP_PAD = 4;
  const W2M = (x, z) => [(x - MAP_X0) * MAP_SCALE, (z - MAP_Z0) * MAP_SCALE];
  const state = {
    overlay: null, hud: null, cache: {}, mapArt: null, hmTimer: 0, flash: 0, wheelReturn: null, apAnnounced: {}
  };
  const hudEls = {};

  function el(id) { return hudEls[id] || (hudEls[id] = document.getElementById(id)); }
  function setText(id, val) {
    val = val == null ? '' : String(val);
    if (state.cache[id] === val) return;
    state.cache[id] = val; const e = el(id); if (e) e.textContent = val;
  }
  function setHTML(id, val) {
    if (state.cache[id] === val) return;
    state.cache[id] = val; const e = el(id); if (e) e.innerHTML = val;
  }
  function setBar(id, pct) {
    const v = clamp(pct, 0, 100).toFixed(1) + '%';
    if (state.cache[id] === v) return; state.cache[id] = v; const e = el(id); if (e) e.style.width = v;
  }
  function toggleClass(e, cls, on) { if (!e) return; if (e.classList.contains(cls) !== !!on) e.classList.toggle(cls, !!on); }
  function uiSound(big) { try { if (!AS) return; AS.init(); if (big) AS.uiBig(); else AS.ui(); } catch (e) { /* audio optional */ } }
  function settings() { return G.settings || BP.DEFAULT_SETTINGS; }
  function save() { return G.save; }
  function prog() { return G.save.progress; }

  // ==========================================================================
  // Static map artwork (cached offscreen canvas, used by minimap / thumbs / tac)
  // ==========================================================================
  function buildMapArt() {
    if (state.mapArt) return state.mapArt;
    const c = document.createElement('canvas'); c.width = MAP_W; c.height = MAP_H; const x = c.getContext('2d');
    // base
    const g = x.createLinearGradient(0, 0, MAP_W, MAP_H); g.addColorStop(0, '#081419'); g.addColorStop(.5, '#0a171c'); g.addColorStop(1, '#071115');
    x.fillStyle = g; x.fillRect(0, 0, MAP_W, MAP_H);
    // water hatch beyond bounds
    x.save(); x.fillStyle = '#06131a'; x.fillRect(0, 0, MAP_W, MAP_H);
    x.strokeStyle = 'rgba(75, 135, 150, .09)'; x.lineWidth = 1;
    for (let i = -MAP_H; i < MAP_W + MAP_H; i += 22) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + MAP_H, MAP_H); x.stroke(); }
    x.restore();
    // playable apron
    const a0 = W2M(G.world.bounds.minX, G.world.bounds.minZ);
    const ax = a0[0], az = a0[1], aw = (G.world.bounds.maxX - G.world.bounds.minX) * MAP_SCALE, ah = (G.world.bounds.maxZ - G.world.bounds.minZ) * MAP_SCALE;
    x.fillStyle = '#0d1b20'; x.fillRect(ax, az, aw, ah);
    x.strokeStyle = 'rgba(150, 200, 210, .22)'; x.lineWidth = 2; x.strokeRect(ax, az, aw, ah);
    // ground grid (across the whole theater, subtle in the sea area)
    x.strokeStyle = 'rgba(130, 170, 180, .07)'; x.lineWidth = 1;
    { const BB = G.world.bounds; for (let gx = Math.ceil(BB.minX / 7) * 7; gx <= BB.maxX; gx += 7) { const mx = W2M(gx, 0)[0]; x.beginPath(); x.moveTo(mx, 0); x.lineTo(mx, MAP_H); x.stroke(); } }
    for (let gz = -245; gz <= 300; gz += 7) { const my = W2M(0, gz)[1]; x.beginPath(); x.moveTo(0, my); x.lineTo(MAP_W, my); x.stroke(); }
    // v6: jungle island terrain (sand rim, grass plateau, trail, canopy dots, IED markers)
    const ISL = (G.world && G.world.island) || (typeof BP.ISLAND !== 'undefined' ? BP.ISLAND : null);
    if (ISL) {
      const [ix, iy] = W2M(ISL.x, ISL.z);
      x.save();
      const polyPts = (pts, sx = 1) => { x.beginPath(); pts.forEach((p, i) => { const px2 = ISL.x + (p.x - ISL.x) * sx, pz2 = ISL.z + (p.z - ISL.z) * sx; const [mx, my] = W2M(px2, pz2); if (i === 0) x.moveTo(mx, my); else x.lineTo(mx, my); }); x.closePath(); };
      if (ISL.shapePts && ISL.shapePts.length) {
        // v7: irregular coastline — shallow shelf halo, wet sand, textured-looking plateau, interior knolls & rocky rim
        polyPts(ISL.shapePts, 1.13); x.fillStyle = 'rgba(42, 104, 110, .30)'; x.fill();
        polyPts(ISL.shapePts, 1.045); x.fillStyle = 'rgba(122, 116, 88, .55)'; x.fill();
        polyPts(ISL.shapePts, 1); x.fillStyle = 'rgba(152, 137, 95, .92)'; x.fill(); x.strokeStyle = 'rgba(206, 185, 122, .68)'; x.lineWidth = 2; x.stroke();
        polyPts(ISL.grassPts || ISL.shapePts, 0.9); x.fillStyle = '#1c3826'; x.fill(); x.strokeStyle = 'rgba(130, 190, 140, .30)'; x.lineWidth = 1.2; x.setLineDash([5, 4]); x.stroke(); x.setLineDash([]);
        if (ISL.grassPts) { polyPts(ISL.grassPts, 0.78); x.fillStyle = 'rgba(38, 74, 46, .55)'; x.fill(); }
        // interior hill / knoll shading blobs
        [[108.4, 84.0, 4.3], [113.6, 73.6, 3.1], [133.2, 68.6, 4.4], [118.4, 58.4, 3.2], [126.6, 65.6, 3.0], [115.6, 81.4, 5.2]].forEach(([hx2, hz2, hr], i) => {
          const [mx, my] = W2M(hx2, hz2); x.fillStyle = `rgba(74, 112, 64, ${0.20 + (i % 2) * 0.06})`; x.beginPath(); x.ellipse(mx, my, hr * MAP_SCALE * 0.9, hr * MAP_SCALE * 0.66, 0.4 * i, 0, Math.PI * 2); x.fill();
          x.strokeStyle = 'rgba(126, 166, 104, .22)'; x.lineWidth = 1; x.stroke();
        });
        // scattered rocks on the rim
        [[143.6, 86.4], [145.2, 72.2], [138.2, 96.0], [121.6, 54.2], [95.4, 79.2]].forEach(([rx, rz]) => { const [mx, my] = W2M(rx, rz); x.fillStyle = 'rgba(84, 96, 86, .8)'; x.beginPath(); x.arc(mx, my, 2.6, 0, Math.PI * 2); x.fill(); });
      } else {
        x.fillStyle = 'rgba(112, 102, 70, .85)'; x.strokeStyle = 'rgba(190, 172, 110, .55)'; x.lineWidth = 2;
        x.beginPath(); x.ellipse(ix, iy, ISL.vx * MAP_SCALE, ISL.vz * MAP_SCALE, 0, 0, Math.PI * 2); x.fill(); x.stroke();
        x.fillStyle = '#1c3826'; x.beginPath(); x.ellipse(ix, iy, 26.4 * MAP_SCALE, 21.4 * MAP_SCALE, 0, 0, Math.PI * 2); x.fill();
        x.strokeStyle = 'rgba(130, 190, 140, .28)'; x.lineWidth = 1.2; x.setLineDash([5, 4]); x.stroke(); x.setLineDash([]);
      }
      const jr = (G.world.routes || []).find(r => r.name === '丛林渗透路线');
      if (jr) { x.strokeStyle = 'rgba(160, 130, 82, .65)'; x.lineWidth = 3; x.lineJoin = 'round'; x.beginPath(); jr.pts.forEach((p, i) => { const [mx, my] = W2M(p[0], p[1]); if (i === 0) x.moveTo(mx, my); else x.lineTo(mx, my); }); x.stroke(); }
      for (const t of (G.world.treePts || [])) { const [tx, ty] = W2M(t.x, t.z); x.fillStyle = 'rgba(46, 96, 62, .82)'; x.beginPath(); x.arc(tx, ty, 1.7, 0, Math.PI * 2); x.fill(); }
      // helipad square + H mark
      { const [hx, hy] = W2M(ISL.pad.x, ISL.pad.z); x.fillStyle = 'rgba(20, 34, 40, .9)'; x.strokeStyle = 'rgba(99, 229, 234, .65)'; x.lineWidth = 1.5; x.fillRect(hx - 30, hy - 25, 60, 50); x.strokeRect(hx - 30, hy - 25, 60, 50); x.strokeStyle = '#63e5ea'; x.lineWidth = 3; x.beginPath(); x.moveTo(hx - 10, hy - 12); x.lineTo(hx - 10, hy + 12); x.moveTo(hx + 10, hy - 12); x.lineTo(hx + 10, hy + 12); x.moveTo(hx - 10, hy); x.lineTo(hx + 10, hy); x.stroke(); }
      // IED markers (only when prepped)
      if (typeof BP.Jungle !== 'undefined' && BP.Jungle.ieds) for (const ied of BP.Jungle.ieds) { if (ied.removed) continue; const [mx, my] = W2M(ied.x, ied.z); x.fillStyle = '#f0ad2f'; x.beginPath(); x.arc(mx, my, 2.6, 0, Math.PI * 2); x.fill(); }
      x.restore();
    }
    // v0.17: five landable outer islands (coast shelf → wet sand → grass dome → outpost marks)
    for (const oi of (G.world.outerIslands || [])) {
      const drawOi = (mult, fill, stroke, lw) => {
        x.beginPath();
        oi.shapePts.forEach((pt, i) => { const px2 = oi.x + (pt.x - oi.x) * mult, pz2 = oi.z + (pt.z - oi.z) * mult; const [mx, my] = W2M(px2, pz2); if (i === 0) x.moveTo(mx, my); else x.lineTo(mx, my); });
        x.closePath(); x.fillStyle = fill; x.fill(); if (stroke) { x.strokeStyle = stroke; x.lineWidth = lw || 1.5; x.stroke(); }
      };
      drawOi(1.16, 'rgba(42, 104, 110, .34)', null);
      drawOi(1.055, 'rgba(122, 116, 88, .58)', null);
      drawOi(1.0, 'rgba(152, 137, 95, .92)', 'rgba(206, 185, 122, .70)', 2);
      drawOi(0.82, '#1c3826', 'rgba(130, 190, 140, .32)', 1.2);
      drawOi(0.50, 'rgba(48, 86, 55, .55)', null);
      // hill contour + outpost marker + shoreline landing
      const [cx2, cy2] = W2M(oi.x, oi.z);
      x.save(); x.strokeStyle = 'rgba(160, 200, 150, .25)'; x.lineWidth = 1; x.setLineDash([4, 4]);
      x.beginPath(); x.ellipse(cx2, cy2, 15.5 * MAP_SCALE * 0.62, 15.5 * MAP_SCALE * 0.42, 0, 0, Math.PI * 2); x.stroke(); x.setLineDash([]);
      x.fillStyle = 'rgba(240, 173, 47, .28)'; x.strokeStyle = 'rgba(240, 173, 47, .8)'; x.lineWidth = 1.4;
      x.fillRect(cx2 - 5, cy2 - 4, 10, 8); x.strokeRect(cx2 - 5, cy2 - 4, 10, 8);
      const [lx, ly] = W2M(oi.landing.x, oi.landing.z);
      x.fillStyle = 'rgba(99, 229, 234, .85)'; x.beginPath(); x.arc(lx, ly, 3.2, 0, Math.PI * 2); x.fill();
      x.font = '700 13px "Bahnschrift","DejaVu Sans",sans-serif'; x.textAlign = 'center'; x.fillStyle = 'rgba(168, 215, 225, .78)';
      x.fillText(oi.en, cx2, cy2 - oi.rz * MAP_SCALE * 0.95 - 8);
      x.font = '700 12px "Bahnschrift","DejaVu Sans",sans-serif'; x.fillStyle = 'rgba(240, 190, 90, .82)';
      x.fillText(oi.name, cx2, cy2 - oi.rz * MAP_SCALE * 0.95 + 8);
      x.restore();
      // a few tree dots on the green dome
      for (let k = 0; k < 22; k++) {
        const a = k * 2.399 + oi.seed, rr = 0.18 + ((k * 37) % 100) / 100 * 0.56;
        const wx2 = oi.x + Math.cos(a) * oi.rx * rr, wz2 = oi.z + Math.sin(a) * oi.rz * rr; const [tx, ty] = W2M(wx2, wz2);
        x.fillStyle = 'rgba(46, 96, 62, .75)'; x.beginPath(); x.arc(tx, ty, 1.6, 0, Math.PI * 2); x.fill();
      }
    }
    // sector compass rose & chunk grid orientation marks
    x.save(); x.font = '700 11px "DejaVu Sans Mono",monospace'; x.fillStyle = 'rgba(120, 175, 188, .45)'; x.textAlign = 'center';
    for (let k = 0; k < 8; k++) { const a = k * 45; x.fillText('SECTOR ' + String.fromCharCode(65 + (k % 4)) + (1 + Math.floor(k / 4)), 120 + k * 176, 26); }
    x.restore();
    // large painted sector labels
    x.font = '700 22px "Bahnschrift","Arial Narrow","DejaVu Sans",sans-serif'; x.fillStyle = 'rgba(150, 195, 205, .13)'; x.textAlign = 'left';
    { const [lx, ly] = W2M(-45, -29); x.fillText('WEST WAREHOUSE', lx, ly); }
    { const [lx, ly] = W2M(-22, -4); x.fillText('CENTRAL YARD', lx, ly); }
    { const [lx, ly] = W2M(10, -20); x.fillText('CONTAINER STACK', lx, ly); }
    { const [lx, ly] = W2M(-4, 28); x.fillText('COMMAND STATION', lx, ly); }
    { const [lx, ly] = W2M(27, 36); x.fillText('HELIPAD', lx, ly); }
    { const [lx, ly] = W2M(45, 24); x.fillStyle = 'rgba(240, 173, 47, .16)'; x.fillText('EAST PIER 07', lx, ly); }
    { const [lx, ly] = W2M(82, 58); x.fillStyle = 'rgba(120, 190, 210, .15)'; x.fillText('OUTER ROADSTEAD', lx, ly); }
    { const [lx, ly] = W2M(99, 20); x.fillStyle = 'rgba(240, 173, 47, .15)'; x.fillText('LIGHTHOUSE', lx, ly); }
    { const [lx, ly] = W2M(103, 63); x.fillStyle = 'rgba(140, 215, 150, .18)'; x.fillText('JUNGLE ISLAND', lx, ly); }
    { const [lx, ly] = W2M(109.2, 61.2); x.fillStyle = 'rgba(240, 173, 47, .22)'; x.font = '700 16px "Bahnschrift","DejaVu Sans",sans-serif'; x.fillText('OUTPOST', lx, ly); }
    { const [lx, ly] = W2M(119.5, 96.2); x.fillStyle = 'rgba(141, 223, 154, .24)'; x.fillText('LZ', lx, ly); }
    { const [lx, ly] = W2M(132.6, 72.2); x.fillStyle = 'rgba(99, 229, 234, .24)'; x.fillText('PAD 04', lx, ly); }
    // rects: sort by height ascending
    const rects = (G.world.mapRects || []).slice().sort((a, b) => (a.h || 0) - (b.h || 0));
    for (const r of rects) {
      const [mx, my] = W2M(r.x - r.w / 2, r.z - r.d / 2); const mw = r.w * MAP_SCALE, md = r.d * MAP_SCALE;
      let fill = '#24343a', stroke = '#4b636c';
      if (r.kind === 'container') { fill = '#1f3e49'; stroke = '#4f8a99'; }
      else if (r.kind === 'cover' || r.kind === 'lowcover') { fill = '#3d4f54'; stroke = '#6f878e'; }
      else if (r.kind === 'destructible') { fill = '#5e472c'; stroke = '#a47a44'; }
      else if (r.kind === 'wall' || r.kind === 'building') { fill = '#263840'; stroke = '#57717b'; }
      else if (r.kind === 'roof') { fill = 'rgba(50,72,80,.55)'; stroke = 'rgba(110,145,155,.35)'; }
      x.fillStyle = fill; x.strokeStyle = stroke; x.lineWidth = 1;
      if (r.kind === 'roof') { x.save(); x.setLineDash([3, 3]); x.fillRect(mx, my, mw, md); x.strokeRect(mx, my, mw, md); x.restore(); }
      else { x.fillRect(mx, my, mw, md); x.strokeRect(mx + .5, my + .5, mw - 1, md - 1); }
    }
    // routes
    for (const rt of G.world.routes || []) {
      x.save(); x.strokeStyle = rt.color; x.globalAlpha = .5; x.lineWidth = 3; x.lineJoin = 'round'; x.lineCap = 'round'; x.setLineDash([12, 7]);
      x.beginPath(); rt.pts.forEach((p, i) => { const [mx, my] = W2M(p[0], p[1]); if (i === 0) x.moveTo(mx, my); else x.lineTo(mx, my); }); x.stroke(); x.restore();
    }
    // zones
    for (const k of Object.keys(G.world.zones || {})) {
      const zn = G.world.zones[k]; const [mx, my] = W2M(zn.x, zn.z); const rr = zn.r * MAP_SCALE;
      x.save(); const zc = k === 'EX' ? '#62dde3' : k === 'LZ' ? '#8ddf9a' : k === 'PAD' ? '#63e5ea' : '#f0ad2f'; x.strokeStyle = zc; x.globalAlpha = .72; x.lineWidth = 2; x.setLineDash([6, 4]); x.beginPath(); x.arc(mx, my, rr, 0, Math.PI * 2); x.stroke();
      x.setLineDash([]); x.globalAlpha = .9; x.fillStyle = zc; x.font = '700 13px "Bahnschrift","DejaVu Sans",sans-serif'; x.textAlign = 'center'; if (!zn.outer) x.fillText(k === 'UPLINK' ? 'UPL' : k, mx, my - rr - 5);
      x.restore();
    }
    // compass + scale
    x.save(); x.translate(40, 44); x.strokeStyle = 'rgba(180,215,222,.6)'; x.fillStyle = 'rgba(180,215,222,.8)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, 14); x.lineTo(0, -18); x.stroke(); x.beginPath(); x.moveTo(0, -22); x.lineTo(-6, -10); x.lineTo(6, -10); x.closePath(); x.fill();
    x.font = '700 13px "DejaVu Sans",sans-serif'; x.textAlign = 'center'; x.fillText('N', 0, -26); x.restore();
    x.save(); x.fillStyle = 'rgba(170,200,208,.6)'; const sbw = 30 * MAP_SCALE; x.fillRect(24, MAP_H - 30, sbw, 4); x.fillRect(24, MAP_H - 36, 2, 16); x.fillRect(24 + sbw, MAP_H - 36, 2, 16); x.fillRect(24 + sbw / 2, MAP_H - 33, 2, 10); x.font = '13px "DejaVu Sans Mono",monospace'; x.fillText('30m', 24, MAP_H - 40); x.font = '12px "DejaVu Sans Mono",monospace'; x.fillStyle = 'rgba(160,200,208,.45)'; x.fillText('600 × 540 m OPEN THEATER · 5 OUTER ISLANDS · 96 m CHUNKS', 24 + sbw + 18, MAP_H - 24); x.restore();
    state.mapArt = c; return c;
  }

  function missionStagePoints(m) {
    const pts = [];
    for (const st of m.stages) if (st.point) pts.push({ x: st.point[0], z: st.point[1], kind: st.type });
    if (m.id === 'silent') { pts.push({ x: -41.2, z: -14.8, kind: 'kill' }); }
    return pts;
  }

  function drawMissionMap(canvas, missionId, mode) {
    const m = BP.MISSIONS_BY_ID[missionId]; if (!m || !canvas) return;
    const art = buildMapArt();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || (mode === 'thumb' ? 284 : 560), ch = canvas.clientHeight || (mode === 'thumb' ? 176 : 260);
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    const x = canvas.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, cw, ch);
    x.fillStyle = '#071013'; x.fillRect(0, 0, cw, ch);
    let s, ox, oy, asx = 0, asy = 0, asw = MAP_W, ash = MAP_H;
    if (mode === 'thumb') {
      // v0.17: thumbnails crop the harbor + jungle mission heart so markers stay legible on the larger theater art
      const vx0 = -54, vz0 = -56, vx1 = 154, vz1 = 104;
      asx = (vx0 - MAP_X0) * MAP_SCALE; asy = (vz0 - MAP_Z0) * MAP_SCALE; asw = (vx1 - vx0) * MAP_SCALE; ash = (vz1 - vz0) * MAP_SCALE;
      s = Math.max(cw / asw, ch / ash); ox = (cw - asw * s) / 2; oy = (ch - ash * s) / 2 - 6;
    } else { s = Math.min((cw - 16) / MAP_W, (ch - 16) / MAP_H); ox = (cw - MAP_W * s) / 2; oy = (ch - MAP_H * s) / 2; }
    x.drawImage(art, asx, asy, asw, ash, ox, oy, asw * s, ash * s);
    const M2C = (wx, wz) => { const [mx, my] = W2M(wx, wz); return [ox + (mx - asx) * s, oy + (my - asy) * s]; };
    const accent = m.id === 'silent' ? '#57dce2' : m.id === 'harbor' ? '#f0ad2f' : '#ff7a63';
    // dark vignette at edge
    if (mode === 'thumb') { const g = x.createLinearGradient(0, 0, cw, 0); g.addColorStop(0, 'rgba(4,9,11,.45)'); g.addColorStop(.55, 'rgba(4,9,11,0)'); g.addColorStop(1, 'rgba(4,9,11,.2)'); x.fillStyle = g; x.fillRect(0, 0, cw, ch); }
    // stage path
    const pts = missionStagePoints(m);
    if (pts.length > 1) {
      x.save(); x.strokeStyle = accent; x.globalAlpha = .8; x.lineWidth = mode === 'thumb' ? 2 : 2.4; x.setLineDash([7, 5]); x.lineJoin = 'round';
      x.beginPath(); pts.forEach((p, i) => { const [px, py] = M2C(p.x, p.z); if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); }); x.stroke(); x.restore();
    }
    pts.forEach((p, i) => {
      const [px, py] = M2C(p.x, p.z); const rr = mode === 'thumb' ? 5.5 : 9;
      x.save(); x.fillStyle = 'rgba(5,10,12,.86)'; x.strokeStyle = accent; x.lineWidth = 2; x.beginPath(); x.arc(px, py, rr, 0, Math.PI * 2); x.fill(); x.stroke();
      x.fillStyle = accent; x.font = `700 ${mode === 'thumb' ? 8 : 10}px "DejaVu Sans Mono",monospace`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), px, py + .5); x.restore();
    });
    // insertion markers
    m.insertions.forEach((ins, i) => { const [px, py] = M2C(ins.x, ins.z); x.save(); x.fillStyle = '#eaf6f8'; x.beginPath(); x.moveTo(px, py - 5); x.lineTo(px + 5, py + 4); x.lineTo(px - 5, py + 4); x.closePath(); x.fill(); x.restore(); });
  }

  // ==========================================================================
  // Scene / overlay plumbing
  // ==========================================================================
  function showOverlay(mode, html) {
    state.overlay.dataset.mode = mode; state.overlay.innerHTML = html; state.overlay.scrollTop = 0;
  }
  function hideOverlay() {
    state.overlay.dataset.mode = 'none'; state.overlay.innerHTML = '';
  }
  function curOverlayMode() { return state.overlay ? state.overlay.dataset.mode : 'none'; }
  function setHudVisible(v) {
    if (!state.hud) return;
    state.hud.classList.toggle('hidden', !v);
    if (!v) { setScope(false); const rh = el('reloadHint'); if (rh) rh.classList.add('hidden'); const cm = el('centerMsg'); if (cm) cm.classList.add('hidden'); }
  }
  function setScope(on) { const s = document.getElementById('scopeOverlay'); if (s) s.classList.toggle('show', !!on); }
  function syncShowGun() {
    const lo = BP.getLoadout(); if (!lo) return;
    if (BP.setShowWeapon) BP.setShowWeapon(lo.primary, lo.atts || {});
  }
  function showSceneFor(layout) {
    G.sceneKind = 'show'; if (BP.setShowLayout) BP.setShowLayout(layout || 'menu'); syncShowGun();
  }
  function missionById(id) { return BP.MISSIONS_BY_ID[id] || BP.MISSIONS[0]; }
  function relTime(sec) { sec = Math.max(0, Math.floor(sec || 0)); return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; }

  // ==========================================================================
  // MAIN MENU
  // ==========================================================================
  function renderMenu() {
    G.mode = 'menu'; G.timeScale = 1; G.missionDef = null; setHudVisible(false);
    if (BP.Theater && BP.Theater.activateAmbient) BP.Theater.activateAmbient(); else showSceneFor('menu');
    const p = prog(); const c = BP.getCampaignState(); const d = BP.autoDirector();
    const m = missionById(d.missionId); const th = BP.Theater ? BP.Theater.metrics() : { air: 34, sea: 29, land: 21, readiness: 46, captured: 0 };
    const secs = BP.Theater ? BP.Theater.sectors() : [];
    const feed = BP.Theater ? BP.Theater.feedLines() : [];
    const size = p.squadSize || 10;
    const playLabel = (p.totalMissions || 0) > 0 ? '继续战役 · 联合作战中心' : '进入联合作战中心';
    const met = (label, val) => `<div class="jt-met"><span>${label}</span><div class="jt-bar"><i style="width:${clamp(val, 0, 100)}%"></i></div><b>${val}%</b></div>`;
    const html = `<div class="jt-menu">
      <div class="jt-top">
        <div class="jt-brand"><div class="jt-mark"><span>BP</span></div><div><b>AEGIS-7 // JOINT THEATER COMMAND</b><span>联合战区指挥系统 · PORT AZURE · 2147</span></div></div>
        <div class="jt-top-status"><span class="jt-live"><i></i>C2 LINK ONLINE</span><span>DEFCON 3</span><span>战役阶段 ${c.unlockedCount} / ${c.total}</span><span>LV ${p.level} · 本地存档</span></div>
      </div>
      <div class="jt-main">
        <section class="jt-left">
          <div class="jt-eyebrow"><i></i>JOINT BATTLE SIMULATION &amp; TACTICAL COMMAND</div>
          <h1 class="jt-title"><span>BREACH</span><span class="outline">PROTOCOL</span></h1>
          <div class="jt-cn"><b>破阵协议</b><span>联合战斗模拟 · 战术指挥</span></div>
          <p class="jt-desc">你指挥一支 ${size} 人${size >= 18 ? '战斗群（A/B/C/D 四组）' : size >= 14 ? '加强分队（A/B/C 三组）' : '特种小队（A/B 两组）'}，并调度主战坦克、直-9 武装直升机、巡逻快艇与歼-20 隐身战机，在 Port Azure 港区、外海与雨林岛完成海陆空一体作战。先读态势、下达指令、呼叫联合火力，再决定从哪里接敌。</p>
          <div class="jt-actions">
            <button class="btn btn-primary jt-primary" data-action="enter-hub" data-tab="map"><span class="left"><span class="idx">01</span>${playLabel}</span><span class="btn-sub">THEATER COMMAND →</span></button>
            <button class="btn btn-ghost" data-action="goto-deploy" data-mission="${esc(d.missionId)}"><span class="left"><span class="idx">02</span>快速部署 · OP-${esc(String(d.num || '00'))} ${esc(d.missionName)}</span><span class="arrow">→</span></button>
            <button class="btn btn-ghost" data-action="hub-tab" data-tab="airwing"><span class="left"><span class="idx">03</span>制空权 · 空战战役与持久制空 / AIR SUPREMACY</span><span class="arrow">→</span></button>
            <div class="jt-mini-row">
              <button class="btn btn-ghost" data-action="enter-hub" data-tab="armory">3D 军械库</button>
              <button class="btn btn-ghost" data-action="enter-hub" data-tab="barracks">兵员编制</button>
              <button class="btn btn-ghost" data-action="enter-hub" data-tab="intel">作战档案</button>
              <button class="btn btn-ghost" data-action="open-settings" data-return="menu">设置</button>
            </div>
          </div>
          <div class="jt-opcard">
            <div class="jt-op-head"><span>AUTO ASSIGNMENT // 战役导演自动指派</span><em>${esc(d.difficultyLabel)}</em></div>
            <div class="jt-op-row"><b>OP-${esc(String(d.num || '00'))} · ${esc(m.name)}</b><span>${esc(m.en)} · ${esc(m.tag)}</span></div>
            <div class="jt-op-meta"><span>插入：${esc(d.insertion.name)}</span><span>评分：${esc(d.lastRating || '首战')}</span><span>流程：${m.stages.length} 阶段</span><span>奖励 ×${(+d.rewardMult).toFixed(2)}</span></div>
            <p>${esc(d.insertionReason)}</p>
          </div>
          <div class="jt-save"><i></i><span>存档就绪 · 威胁等级 ${p.threat || 0} / 5 · 已通过 ${c.unlockedCount} 项行动 · 已夺控 ${th.captured} 个敌据点 · 点击任意按钮启用音频</span></div>
        </section>
        <section class="jt-right">
          <div class="jt-panel jt-map-panel">
            <header><div><b>实时战区沙盘</b><span>LIVE THEATER · 港区 / 外海 / 雨林岛</span></div><em class="jt-live"><i></i>LIVE</em></header>
            <div class="jt-map-wrap"><canvas id="menuTheaterCanvas"></canvas></div>
            <div class="jt-mets">${met('制空权 AIR', th.air)}${met('制海权 SEA', th.sea)}${met('地面控制 LAND', th.land)}</div>
            <div class="jt-secs">${secs.map(sec => `<span><b>${esc(sec.name)}</b>${sec.control}% <em>${esc(sec.state)}</em></span>`).join('')}</div>
          </div>
          <div class="jt-panel jt-force-panel">
            <header><div><b>联合兵力</b><span>JOINT FORCE POSTURE</span></div><em>${size} 人小队 + 5 类重装资产</em></header>
            <div class="jt-force-grid">
              <div><i>SF</i><b>破阵小队</b><span>${size} 人 · ${size >= 18 ? 'A/B/C/D 四组' : size >= 14 ? 'A/B/C 三组' : 'A/B 火力组'}</span><em>待命</em></div>
              <div><i>MBT</i><b>主战坦克</b><span>125mm · 可驾驶</span><em>READY</em></div>
              <div><i>H-9</i><b>直-9 武直</b><span>30mm · 火箭巢</span><em>READY</em></div>
              <div><i>J-20</i><b>歼-20「威龙」</b><span>PL-15 · PL-10</span><em>READY</em></div>
              <div><i>FFG</i><b>AEGIS-7 驱逐舰</b><span>127mm 舰炮支援</span><em class="amber">外海战位</em></div>
              <div><i>UAV</i><b>无人机蜂群</b><span>侦察 · 巡飞弹</span><em>READY</em></div>
            </div>
          </div>
          <div class="jt-panel jt-net-panel">
            <header><div><b>联合指挥链路</b><span>COMMAND NET</span></div><em>CH-07 ENCRYPTED</em></header>
            <div class="jt-chain"><span>OVERLORD 顾岚</span><i>→</i><span class="hl">AEGIS-7 CIC</span><i>→</i><span>破阵小队 ${size} 人</span></div>
            <div class="jt-cic"><b>CIC //</b><span id="menuCicMain">${esc(feed[0] || '联合战区链路已建立')}</span></div>
          </div>
        </section>
      </div>
      <div class="jt-ticker"><span class="tk-label">THEATER FEED</span><div class="tk-track"><div class="tk-inner">${feed.map(x => esc(x)).join('　◆　')}</div></div><span class="tk-version">BUILD ${esc(BP.VERSION || '0.10.0')} · THREE.JS r158 · 单文件离线</span></div>
    </div>`;
    showOverlay('menu', html);
    if (BP.Theater) { BP.Theater._menuAcc = 1; BP.Theater._lastFeed = ''; }
  }

  // ==========================================================================
  // OPERATIONS HUB
  // ==========================================================================
  const HUB_TABS = [
    { id: 'map', name: '战区指挥', code: 'C2-01', ic: '▦' },
    { id: 'armory', name: '军械库', code: 'ARM-02', ic: '◫' },
    { id: 'intel', name: '情报室', code: 'INT-03', ic: '◎' },
    { id: 'barracks', name: '兵营', code: 'BRK-04', ic: '◉' },
    { id: 'airwing', name: '制空权', code: 'AIR-05', ic: '✈' },
    { id: 'logistics', name: '后勤', code: 'LOG-06', ic: '▣' }
  ];

  function hubTopHTML() {
    const p = prog();
    const need = BP.xpNeedLevel(p.level);
    return `
    <div class="hub-top">
      <div class="hub-brand"><div class="brand-mark"><span>BP</span></div><div><b>联合作战中心 // JOINT THEATER COMMAND</b><span>AEGIS-7 C2 NODE · PORT AZURE · 联合特遣队</span></div></div>
      <div class="hub-res">
        <div class="res-chip supply"><i></i><span>军需</span><b>${p.resources.supply}</b></div>
        <div class="res-chip intel"><i></i><span>情报</span><b>${p.resources.intel}</b></div>
        <div class="res-chip parts"><i></i><span>零件</span><b>${p.resources.parts}</b></div>
      </div>
      <div class="hub-lv">
        <div class="lv-badge">${p.level}</div>
        <div class="lv-info"><b>LV ${p.level} / 30</b><span>${p.xp} / ${need} XP</span><div class="hub-levelbar"><i style="width:${clamp(p.xp / need * 100, 0, 100)}%"></i></div></div>
      </div>
      <button class="hub-close" data-action="back-menu" title="返回主菜单">✕</button>
    </div>`;
  }
  function hubRailHTML(active) {
    const p = prog();
    return `<div class="hub-rail">
      ${HUB_TABS.map(t => `<button class="rail-btn ${t.id === active ? 'active' : ''}" data-action="hub-tab" data-tab="${t.id}"><span class="rail-ic">${t.ic}</span><span class="rail-name">${t.name}</span><span class="rail-code">${t.code}</span></button>`).join('')}
      <div class="rail-spacer"></div>
      <div class="rail-threat"><span>THREAT</span><b>${p.threat || 0}</b><em>威胁等级 / 5</em></div>
    </div>`;
  }

  function renderHub(tab) {
    if (!HUB_TABS.some(t => t.id === tab)) tab = G.hubTab || 'map';
    if (tab === 'map') G.hubMission = BP.getCampaignState ? BP.getCampaignState().nextMissionId : ((prog().lastMission && BP.MISSIONS_BY_ID[prog().lastMission]) ? prog().lastMission : 'silent');
    if (!G.hubMission) G.hubMission = (prog().lastMission && BP.MISSIONS_BY_ID[prog().lastMission]) ? prog().lastMission : 'silent';
    G.mode = 'hub'; G.hubTab = tab; G.timeScale = 1;
    setHudVisible(false);
    const isArmory = tab === 'armory';
    if (isArmory) { showSceneFor('hub'); }
    else { G.sceneKind = 'cinematic'; if (BP.Theater && BP.Theater.activateAmbient) BP.Theater.activateAmbient(); }
    if (tab === 'intel' && !G.intelMission) G.intelMission = G.hubMission || prog().lastMission || 'silent';
    let content = '';
    if (tab === 'map') content = hubMapHTML();
    else if (tab === 'armory') content = hubArmoryHTML();
    else if (tab === 'intel') content = hubIntelHTML();
    else if (tab === 'barracks') content = hubBarracksHTML();
    else if (tab === 'airwing') content = (BP.AirWarUI ? BP.AirWarUI.hubHTML() : '<div style="padding:24px">Airwing module missing</div>');
    else content = hubLogisticsHTML();
    const th = BP.Theater ? BP.Theater.metrics() : { air: 34, sea: 29, land: 21, readiness: 46, isr: 36 };
    const ribbon = isArmory ? '' : `<div class="hub-ribbon">
      <span class="hr-node"><i></i>AEGIS-7 C2</span>
      <span>制空 <b>${th.air}%</b></span><span>制海 <b>${th.sea}%</b></span><span>陆控 <b>${th.land}%</b></span><span>战备 <b>${th.readiness}%</b></span><span>ISR <b>${th.isr}%</b></span>
      <span class="hr-weather">黄昏 · 海况 3 级 · 能见度 400m</span>
      <em>${esc(BP.Theater ? BP.Theater.currentFeed(0) : '')}</em>
    </div>`;
    const extra = isArmory ? `<div class="armory-corner"><b>3D ARMORY VIEW</b><span>所有枪械与配件均为程序化 3D 网格。<br>安装配件会实时改变模型。</span></div><div class="armory-caption"><b>PORT AZURE // ARMORY</b><span>LIVE PROCEDURAL WEAPON PREVIEW</span></div>` : '';
    const html = `${hubTopHTML()}${ribbon}<div class="hub-body">${hubRailHTML(tab)}${extra}<div class="hub-main"><div class="hub-main-inner">${content}</div></div></div>`;
    showOverlay('hub', `<div class="hub-shell ${isArmory ? 'armory-mode' : 'cinematic'}">${html}</div>`);
    // draw embedded canvases after layout
    requestAnimationFrame(() => {
      $$('[data-thumb]', state.overlay).forEach(cv => drawMissionMap(cv, cv.dataset.thumb, 'thumb'));
      $$('[data-intelmap]', state.overlay).forEach(cv => drawMissionMap(cv, cv.dataset.intelmap, 'intel'));
      $$('[data-theater]', state.overlay).forEach(cv => { if (BP.Theater) BP.Theater.drawTheater(cv, { live: false, title: 'THEATER COMMAND MAP // LIVE' }); });
    });
  }

  function missionCardHTML(m, selected) {
    const unlocked = BP.isMissionUnlocked(m.id);
    const best = prog().best[m.id];
    const press = BP.threatPressureText(m.id);
    const rw = BP.missionRewardPreview(m.id);
    return `<button class="mission-card ${selected ? 'active' : ''} ${unlocked ? '' : 'locked'}" data-action="hub-mission" data-mission="${m.id}">
      <div class="m-thumb-wrap"><canvas data-thumb="${m.id}"></canvas><span class="m-num">OP-${m.num}</span><span class="m-state">${best ? '最佳评级 ' + best.rating : (unlocked ? '可部署' : '未解锁')}</span></div>
      <div class="m-info">
        <div class="m-en">${esc(m.en)} // ${esc(m.tag)}</div>
        <h3>${esc(m.name)}</h3>
        <p>${esc(m.desc)}</p>
        <div class="m-tags"><span class="tag ${unlocked ? 'amber' : ''}">${esc(m.difficulty)}</span><span class="tag">${m.stages.length} 阶段</span><span class="tag cyan">奖励 ×${BP.predictedRewardMult(m.id).toFixed(2)}</span>${p_threat(unlocked, press)}</div>
      </div>
      <div class="m-side">
        ${best ? `<div class="m-rating">${best.rating}<small>${best.score} 分</small></div>` : `<div class="m-rating" style="color:var(--dim);font-size:20px;font-weight:700">×${(rw.supply)}<small>军需奖励</small></div>`}
        <div class="m-threat">预计威胁<br><span class="hl">${press.before} → ${press.after}</span></div>
      </div>
    </button>`;
    function p_threat() { return ''; }
  }

  function hubMapHTML() {
    // v0.10: joint theater command board — campaign director still assigns the next operation and route.
    const d = BP.autoDirector();
    const m = missionById(d.missionId);
    const unlocked = d.unlocked;
    const best = prog().best[m.id];
    const press = BP.threatPressureText(m.id);
    const th = BP.Theater ? BP.Theater.metrics() : { air: 34, sea: 29, land: 21, readiness: 46, captured: 0 };
    const secs = BP.Theater ? BP.Theater.sectors() : [];
    const feed = BP.Theater ? BP.Theater.feedLines() : [];
    const size = prog().squadSize || 10;
    const comp = (m.enemyComp || []).map(c => `<div class="enemy-row"><b>${esc(c[0])}</b><span class="cnt">×${c[1]}</span><span>${esc(c[2])}</span></div>`).join('');
    const track = BP.MISSIONS.map((x, i) => {
      const done = !!prog().completed[x.id]; const next = x.id === d.missionId;
      const stateTxt = done ? `✓ ${(prog().best[x.id] || {}).rating || '完成'}` : (next ? '▶ 自动指派' : (BP.isMissionUnlocked(x.id) ? '待执行' : '🔒 后续'));
      const color = next ? 'var(--amber)' : (done ? 'var(--cyan)' : (BP.isMissionUnlocked(x.id) ? 'var(--muted)' : 'var(--dim)'));
      return `<div class="enemy-row" style="grid-template-columns:48px 104px minmax(0,1fr);opacity:${next ? 1 : (done || BP.isMissionUnlocked(x.id) ? .82 : .5)}"><b style="color:${color}">OP-${x.num}</b><span class="cnt" style="color:${color};text-align:left">${stateTxt}</span><span>${esc(x.name)} <em style="font-style:normal;color:var(--dim)">· ${esc(x.tag)}</em></span></div>`;
    }).join('');
    const ins = d.insertion;
    const sectorCards = secs.map(sec => `<div class="sector-card">
      <div class="sc-head"><span>${esc(sec.en)}</span><em>${esc(sec.state)}</em></div>
      <div class="sc-main"><b>${esc(sec.name)}</b><strong>${sec.control}<small>%</small></strong></div>
      <div class="sc-bar"><i style="width:${sec.control}%"></i></div>
      <div class="sc-desc">${esc(sec.desc)}</div>
    </div>`).join('');
    const card = `<div class="mission-card active auto" style="cursor:default;">
      <div class="m-thumb-wrap"><canvas data-thumb="${m.id}"></canvas><span class="m-num">OP-${m.num}</span><span class="m-state">${best ? '最佳评级 ' + best.rating : (unlocked ? '自动指派 · 待执行' : '未解锁')}</span></div>
      <div class="m-info">
        <div class="m-en">${esc(m.en)} // ${esc(m.tag)}</div>
        <h3>${esc(m.name)}</h3>
        <p>${esc(d.desc)}</p>
        <div class="m-tags"><span class="tag amber">${esc(d.difficultyLabel)}</span><span class="tag">${m.stages.length} 阶段</span><span class="tag cyan">奖励 ×${d.rewardMult.toFixed(2)}</span></div>
      </div>
      <div class="m-side">
        ${best ? `<div class="m-rating">${best.rating}<small>${best.score} 分</small></div>` : `<div class="m-rating" style="color:var(--dim);font-size:20px;font-weight:700">${m.id === 'patrol' ? '∞' : m.stages.length}<small>${m.id === 'patrol' ? '开放世界' : '阶段目标'}</small></div>`}
        <div class="m-threat">战役难度<br><span class="hl">${d.stage + 1} / 5 阶级</span></div>
      </div>
    </div>`;
    return `
    <div class="section-head">
      <div><div class="kicker">联合战区指挥 // JOINT THEATER COMMAND</div><h2>战区态势 · 自动任务导演</h2><p>指挥链：OVERLORD → AEGIS-7 CIC → 破阵小队。导演按战役进度与上轮评分自动指派任务、难度与插入路线；进入战场后可随时按 Tab 打开联合作战指挥台，用卫星、炮兵营、歼-20 与舰炮支援地面小队。</p></div>
      <div class="head-right"><div class="kicker cyan">当前自动难度</div><div style="font-family:var(--head);font-size:27px;line-height:1.15;color:var(--amber);font-weight:800">${esc(d.difficultyLabel)}</div><div style="font-family:var(--mono);font-size:10.5px;color:var(--muted);margin-top:3px">阶级 ${d.stage + 1}/5 · 已通过 ${d.unlockedCount}/${d.total} · 联合战备 ${th.readiness}%</div></div>
    </div>
    <div class="hub-situation">
      ${sectorCards}
      <div class="cic-card">
        <div class="sc-head"><span>AEGIS-7 CIC // 联合信息流</span><em>LIVE</em></div>
        <div class="cic-line"><i></i><span>${esc(feed[0])}</span></div>
        <div class="cic-sub">${esc(feed[3] || '')}</div>
        <div class="cic-assets"><span>破阵 ${size} 人</span><span>主战坦克</span><span>直-9</span><span>歼-20</span><span>AEGIS-7</span><span>蜂群 UAV</span></div>
      </div>
    </div>
    <div class="hub-grid-map">
      <div class="mission-list">
        <div class="panel" style="border-left:3px solid var(--amber);padding:11px 14px;display:flex;gap:12px;align-items:center;justify-content:space-between">
          <div><div class="kicker cyan">下一项自动指派 // AUTO-ASSIGNED</div><div style="font-size:13px;font-weight:700;color:#eef7f8;margin-top:3px">OP-${m.num} · ${esc(m.name)}</div></div>
          <div style="font-family:var(--mono);font-size:10.5px;color:var(--muted);text-align:right;line-height:1.55">上轮评分 <b style="color:var(--amber)">${esc(d.lastRating || '—')}</b> · 上轮任务 ${esc(d.lastCompletedName)}<br>${esc(d.insertionReason)}</div>
        </div>
        ${card}
        <div class="panel panel-pad" style="padding:12px 14px">
          <div class="kicker cyan">战役进度链 // CAMPAIGN TRACK</div>
          <div class="enemy-table" style="margin-top:7px">${track}
            <div class="enemy-row" style="grid-template-columns:48px 104px minmax(0,1fr);opacity:.85"><b style="color:var(--cyan)">OPEN</b><span class="cnt" style="color:var(--cyan);text-align:left">自由进入</span><span>战区巡航 <em style="font-style:normal;color:var(--dim)">· 开放世界自由巡逻、据点争夺与全部载具</em></span></div>
          </div>
          <div style="font-size:11px;color:var(--muted);line-height:1.65;margin-top:8px">难度递增规则：每完成一个主线任务，阶级 +1（新兵 → 标准 → 老兵 → 精英 → 极限），敌人的生命/伤害/视野每阶约 +4.5%～+5.5%，增援逐级增加。评分决定下一战插入路线：S/A 走高速主攻，B/C 改走侧翼，D/F 自动换低风险路线。</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" style="flex:1.3" data-action="goto-deploy" data-mission="${m.id}" ${unlocked ? '' : 'disabled'}><span>${unlocked ? '自动部署下一战 →' : '前置任务尚未完成'}</span><span class="btn-sub">${esc(ins.name)} · AUTO ROUTE</span></button>
          <button class="btn btn-ghost" style="flex:1" data-action="launch-patrol"><span>进入开放战区巡航</span><span class="btn-sub">OPEN THEATER · 自由巡逻</span></button>
        </div>
      </div>
      <div class="intel-panel">
        <div class="intel-hero dual">
          <div class="ih-map"><canvas data-intelmap="${m.id}"></canvas><span class="ih-map-tag">任务路线 // OP-${m.num}</span></div>
          <div class="ih-map"><canvas data-theater></canvas><span class="ih-map-tag">战区沙盘 // 7 固定基地</span></div>
          <div class="ih-overlay"><span class="ih-code">OP-${m.num} // ${esc(m.en)} · AUTO</span><div><h3>${esc(m.name)}</h3><span>${esc(m.tag)} · ${esc(d.difficultyLabel)} · 预计威胁 ${press.before} → ${press.after}</span></div></div>
        </div>
        <div class="panel intel-body">
          <p>${esc(m.desc)}</p>
          <div class="intel-stats">
            <div class="intel-stat"><span>自动插入路线</span><b>${esc(ins.name)} · ${esc(ins.route)}</b></div>
            <div class="intel-stat"><span>战役难度</span><b>${esc(d.difficultyLabel)}</b></div>
            <div class="intel-stat"><span>上轮评分 / 完成</span><b>${esc(d.lastRating || '—')} · ${esc(d.lastCompletedName)}</b></div>
            <div class="intel-stat"><span>已占领敌据点</span><b>${d.capturedCount} 个</b></div>
          </div>
          <div class="mod-box" style="border-left-color:var(--cyan)"><b style="color:var(--cyan)">导演指令 · ROUTE</b><span>${esc(d.insertionReason)}<br>${esc(ins.desc)}</span></div>
          <div class="mod-box" style="border-left-color:#b7a7ff"><b style="color:#c9bcff">联合作战火力 · JOINT FIRES</b><span>战场上按 <kbd>Tab</kbd> 打开指挥台，可对地图任意点呼叫：侦察卫星 (1 CP)、155mm 炮兵营 (2 CP)、歼-20 对地打击 (3 CP)、AEGIS-7 舰炮 (2 CP)，以及全域制空清扫（Q，3 CP，3 秒后清扫一次空中威胁）；也可在指挥台直接向可扩充小队（10 / 14 / 18 人）下达全队指令、班组指令与作战计划。</span></div>
          <div class="mod-box"><b>修正 · ${esc(m.modifier.name)}</b><span>${esc(m.modifier.desc)}</span></div>
          <div class="enemy-table">${comp}</div>
          <div class="intel-actions">
            <button class="btn btn-ghost btn-sm" data-action="hub-intel" data-mission="${m.id}">完整情报</button>
            <button class="btn btn-primary btn-sm" data-action="goto-deploy" data-mission="${m.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? '自动部署 →' : '尚未解锁'}</button>
          </div>
        </div>
      </div>
    </div>`;
  }

  function weaponControlValue(s) {
    // v8 recoil values are in radians/shot (roughly 4-8x v7 units): normalise so the bar stays meaningful
    return Math.round(clamp(1 - (s.recoilPitch * 6.2 + s.recoilYaw * 3.8) - (s.adsTime - .15) * .55, 0.08, 1) * 100);
  }
  function weaponDamageValue(s) { return Math.round(s.dmg * (s.pellets > 1 ? s.pellets : 1)); }
  function statBar(label, val, pct, display) {
    return `<div class="armory-stat"><span>${label}<b>${display != null ? display : val}</b></span><div class="bar"><i style="width:${clamp(pct, 0, 100)}%"></i></div></div>`;
  }
  function attChipHTML(a, slot, lo, lockedFn, actionName) {
    const active = lo.atts[slot] === a.id;
    const unlocked = lockedFn ? !!lockedFn(a.id) : BP.isAttachmentUnlocked(a.id);
    if (unlocked) return `<button class="att-chip ${active ? 'active' : ''}" data-action="${actionName || 'toggle-att'}" data-slot="${slot}" data-att="${a.id}" title="${esc(a.desc)}">${esc(a.name)}<span class="cost">${a.cost}</span></button>`;
    return `<button class="att-chip locked" data-action="att-locked" data-att="${a.id}">${esc(a.name)}</button>`;
  }

  function hubArmoryHTML() {
    const opId = save().selectedOperator; const op = BP.OPERATORS.find(o => o.id === opId) || BP.OPERATORS[0];
    const lo = BP.getLoadout(); const st = BP.computeWeaponStats(lo.primary, lo.atts || {});
    const cost = BP.computeLoadoutCost(lo); const budget = BP.budgetTotal();
    const pills = BP.PRIMARY_IDS.map(id => { const w = BP.WEAPONS[id]; return `<button class="wpill ${lo.primary === id ? 'active' : ''}" data-action="hub-weapon" data-weapon="${id}"><div class="wp-top"><b>${esc(w.short)}</b><em>${esc(w.code)}</em></div><span>${esc(w.cls)}</span></button>`; }).join('');
    const dmg = weaponDamageValue(st);
    const attRows = BP.ATT_SLOTS.map(slot => {
      const list = BP.ATTACHMENTS.filter(a => a.slot === slot.id);
      return `<div class="att-slot-row"><div class="att-slot-label"><b>${slot.label}</b><span>${slot.code}</span></div><div class="att-chips">
        <button class="att-chip none ${!lo.atts[slot.id] ? 'active' : ''}" data-action="toggle-att" data-slot="${slot.id}" data-att="">无</button>
        ${list.map(a => attChipHTML(a, slot.id, lo)).join('')}
      </div></div>`;
    }).join('');
    const presets = BP.PRESETS.map(p => {
      const lockedN = Object.values(p.atts).filter(id => !BP.isAttachmentUnlocked(id)).length;
      return `<button class="preset-btn" data-action="apply-preset" data-preset="${p.id}"><b>${esc(p.name)}${lockedN ? ` · 缺${lockedN}` : ''}</b><span>${esc(p.desc)}</span></button>`;
    }).join('');
    return `
    <div class="section-head">
      <div><div class="kicker">3D 军械库 // ARMORY</div><h2>${esc(op.name.split(' / ')[0])} · 配装台</h2>
      <p>11 把主武器（含 QBZ-191、QBU-10）、1 把手枪和 12 个配件。还可在战区内驾驶主战坦克、直-9 武装直升机、巡逻快艇和歼-20「威龙」隐身战斗机。</p></div>
    </div>
    <div class="weapon-pills">${pills}</div>
    <div class="panel panel-pad" style="padding:14px 15px">
      <div class="panel-title"><b>${esc(st.name)} <span style="font-family:var(--mono);font-size:9px;color:var(--amber);letter-spacing:.08em">${esc(st.code)} · ${esc(st.cls)}</span></b><span>${esc(st.tagline)}</span></div>
      <div class="armory-summary">
        ${statBar('伤害', dmg, dmg / 160 * 100, dmg + (st.pellets > 1 ? ' × ' + st.pellets + ' 弹丸' : ''))}
        ${statBar('射速', st.rpm, st.rpm / 900 * 100, st.rpm + ' RPM')}
        ${statBar('控制', weaponControlValue(st), weaponControlValue(st), weaponControlValue(st) + ' / 100')}
        ${statBar('有效射程', st.rangeEnd, st.rangeEnd / 140 * 100, st.rangeStart + '–' + st.rangeEnd + 'm')}
      </div>
      <div class="armory-summary" style="margin-bottom:2px">
        <div class="armory-stat"><span>弹匣容量<b>${st.mag} + ${st.reserve}</b></span><span style="margin-top:5px">换弹<b>${st.reload.toFixed(2)}s / 空仓 ${st.emptyReload.toFixed(2)}s</b></span></div>
        <div class="armory-stat"><span>开镜视野<b>${st.adsFov}°</b></span><span style="margin-top:5px">开镜时间<b>${Math.round(st.adsTime * 1000)}ms</b></span></div>
      </div>
      <div class="att-block">${attRows}</div>
      <div class="att-desc-box"><b>当前装配：</b>${st.mods.length ? esc(st.mods.join(' · ')) : '未安装配件（基础构型）'}<br>点击配件槽切换；再次点击已装配配件可卸下。</div>
      <div class="att-block"><div class="panel-title" style="margin-bottom:6px"><b style="font-size:13px">推荐配装</b><span style="flex:1;height:1px;background:var(--line);display:block"></span><span>3 PRESETS</span></div><div class="preset-row">${presets}</div></div>
      <div class="budget-line ${cost >= budget ? 'full' : ''}"><span>部署预算 · 配件 ${BP.attachmentCost(lo.atts || {})} / 支援 ${(lo.supports || []).length * 2}</span><b>${cost} / ${budget}</b></div>
      <div style="display:flex;gap:8px;margin-top:11px">
        <button class="btn btn-ghost btn-sm" style="flex:1" data-action="hub-tab" data-tab="barracks">切换干员 / 兵营</button>
        <button class="btn btn-primary btn-sm" style="flex:1.3" data-action="goto-deploy" data-mission="${esc(prog().lastMission || 'silent')}">前往战前部署 →</button>
      </div>
    </div>`;
  }

  function hubIntelHTML() {
    const sel = G.intelMission || G.hubMission || 'silent'; G.intelMission = sel;
    const m = missionById(sel); const unlocked = BP.isMissionUnlocked(sel);
    const press = BP.threatPressureText(sel); const rw = BP.missionRewardPreview(sel);
    const side = BP.MISSIONS.map(x => { const u = BP.isMissionUnlocked(x.id); const b = prog().best[x.id]; return `<button class="mission-side-btn ${x.id === sel ? 'active' : ''} ${u ? '' : 'locked'}" data-action="intel-select" data-mission="${x.id}"><span class="ms-num">${x.num}</span><div><b>${esc(x.name)}</b><span>${esc(x.en)} // ${b ? '最佳 ' + b.rating : (u ? '待执行' : '未解锁')}</span></div></button>`; }).join('');
    const comp = (m.enemyComp || []).map(c => `<div class="enemy-row"><b>${esc(c[0])}</b><span class="cnt">×${c[1]}</span><span>${esc(c[2])}</span></div>`).join('');
    const ins = m.insertions.map((i, k) => `<div class="enemy-row" style="grid-template-columns:24px 1fr 2fr"><b style="color:var(--amber)">${k + 1}</b><b>${esc(i.name)}</b><span>${esc(i.desc)}</span></div>`).join('');
    const routeLeg = (G.world.routes || []).map(r => `<div class="route-legend-row"><i style="background:${r.color}"></i><b style="color:#dbe8ea;font-weight:600">${esc(r.name)}</b><span style="color:var(--muted)">— 三条主攻路线之一，每个战斗空间至少 3 个进入方向</span></div>`).join('');
    return `
    <div class="section-head"><div><div class="kicker cyan">情报室 // INTELLIGENCE</div><h2>任务情报档案</h2><p>敌人构成、修正条件、插入点与路线。情报会直接影响部署选择。</p></div>
      <div class="head-right"><div class="kicker">情报储备</div><div style="font-family:var(--head);font-size:28px;color:var(--cyan);font-weight:800">${prog().resources.intel}</div></div></div>
    <div class="hub-intel-grid">
      <div><div class="mission-side-list">${side}</div>
        <div class="panel panel-pad" style="margin-top:10px"><div class="panel-title"><b>三条主攻路线</b><span>PORT AZURE</span></div><div class="route-legend">${routeLeg}</div>
        <div class="logi-note">战术提示：室内战斗空间拥有多个门洞；高架龙门走道可步行登顶，获得俯射角度。可破坏木箱能挡住轻武器，但会被穿射或爆炸摧毁。</div></div>
      </div>
      <div class="panel panel-pad">
        <div class="panel-title"><b>OP-${m.num} · ${esc(m.name)}</b><span>${esc(m.en)}</span></div>
        <div class="intel-mapbox"><canvas data-intelmap="${m.id}"></canvas><div class="im-label">ROUTE OVERVIEW // STAGE ORDER 1 → ${m.stages.length}</div></div>
        <div class="opord-box"><div class="opord-head"><b>上级指挥官命令 // OPORD</b><span>${esc(BP.COMMANDER ? BP.COMMANDER.callsign + ' · ' + BP.COMMANDER.name : 'OVERSEER')} · ${esc(BP.COMMANDER ? BP.COMMANDER.title : '')}</span></div>
          <div class="opord-quote">“${esc(m.opening || '')}”</div>
          <div class="opord-grid">
            <div><span>SITUATION · 态势</span><p>${esc(m.opord.situation)}</p></div>
            <div><span>MISSION · 任务</span><p>${esc(m.opord.mission)}</p></div>
            <div><span>EXECUTION · 执行</span><p>${esc(m.opord.execution)}</p></div>
            <div class="intent"><span>COMMANDER'S INTENT · 指挥官意图</span><p>${esc(m.opord.intent)}</p></div>
            <div><span>SERVICE SUPPORT · 保障</span><p>${esc(m.opord.support)}</p></div>
            <div><span>COMMAND &amp; SIGNAL · 指挥与通信</span><p>${esc(m.opord.signal)}</p></div>
          </div>
        </div>
        <div class="story-box"><div class="opord-head"><b>战情档案 // STORY ARCHIVE</b><span>PORT AZURE 2147</span></div>
          <div class="story-list">${(BP.STORY_ARCHIVE || []).map(ch => { const locked = ch.req && !prog().completed[ch.req]; return `<div class="story-item ${locked ? 'locked' : ''}"><div class="si-top"><b>${esc(ch.tag)} · ${esc(ch.title)}</b><span>${locked ? '完成对应行动后解密' : '已归档'}</span></div><p>${locked ? '████████ ████ ██████ ████████' : esc(ch.text)}</p></div>`; }).join('')}</div>
        </div>
        <div class="intel-detail-grid" style="margin-top:14px">
          <div>
            <div class="kicker">任务简报</div>
            <p style="font-size:12.5px;line-height:1.8;color:#b1c0c4;margin-top:7px">${esc(m.longDesc || m.desc)}</p>
            <div class="mod-box"><b>修正 · ${esc(m.modifier.name)}</b><span>${esc(m.modifier.desc)}</span></div>
            <div class="intel-stats"><div class="intel-stat"><span>威胁变化</span><b>${press.before} → ${press.after}</b></div><div class="intel-stat"><span>奖励倍率</span><b>×${BP.predictedRewardMult(m.id).toFixed(2)}</b></div><div class="intel-stat"><span>最佳成绩</span><b>${prog().best[m.id] ? prog().best[m.id].rating + ' · ' + prog().best[m.id].score : '—'}</b></div></div>
            <div class="d-reward" style="grid-template-columns:repeat(4,1fr)"><div><span>经验</span><b>${rw.xp}</b></div><div><span>军需</span><b>${rw.supply}</b></div><div><span>情报</span><b>${rw.intel}</b></div><div><span>零件</span><b>${rw.parts}</b></div></div>
          </div>
          <div>
            <div class="kicker">敌情构成</div>
            <div class="enemy-table">${comp}</div>
            <div class="kicker" style="margin-top:14px">插入点 / 进入方向</div>
            <div class="enemy-table">${ins}</div>
            <div class="att-desc-box" style="margin-top:12px"><b>推荐装备：</b>${esc(m.recommended)}</div>
          </div>
        </div>
        <div class="intel-actions"><button class="btn btn-ghost" data-action="hub-tab" data-tab="map">返回行动地图</button><button class="btn btn-primary" data-action="goto-deploy" data-mission="${m.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? '部署任务 →' : '完成前置任务后解锁'}</button></div>
      </div>
    </div>`;
  }

  function hubBarracksHTML() {
    const sel = save().selectedOperator;
    const cards = BP.OPERATORS.map(op => {
      const unlocked = BP.isOperatorUnlocked(op.id); const lv = prog().operatorLevels[op.id] || 1; const xp = prog().operatorXp[op.id] || 0; const need = BP.opXpNeed(lv);
      return `<div class="op-card ${op.id === sel ? 'active' : ''} ${unlocked ? '' : 'locked'}" style="--op-color:${op.color}">
        <div class="op-top"><div><div class="op-role">${esc(op.roleEn)} // ${esc(op.role)}</div><div class="op-name">${esc(op.name.split(' / ')[0])}</div><div class="op-en">${esc(op.callsign)} · ${esc(op.role)}</div></div><div class="op-lv">LV<b>${lv}</b>${xp} / ${need}</div></div>
        <div class="op-passive"><b>被动</b><span>${esc(op.passive)}</span></div>
        <div class="op-skill"><div class="op-skill-head"><b>E · ${esc(op.skillName)}</b><span>冷却 ${op.cooldown}s</span></div><p>${esc(op.skill)}</p></div>
        ${unlocked ? `<div class="op-foot"><div class="op-xp"><div>干员经验 ${xp} / ${need}</div><div class="bar cyan"><i style="width:${clamp(xp / need * 100, 0, 100)}%"></i></div></div>${op.id === sel ? '<span class="tag amber">当前干员</span>' : `<button class="btn btn-ghost btn-sm" data-action="select-op" data-op="${op.id}" data-from="barracks">设为当前</button>`}</div>`
        : `<div class="op-lock-note">未解锁 · ${esc(op.reqText)}</div>`}
      </div>`;
    }).join('');
    return `
    <div class="section-head"><div><div class="kicker">兵营 // BARRACKS</div><h2>干员小队</h2><p>4 名干员各有 1 个被动与 1 个战术技能（E 键）。局内另有 AI 队友与你组成可扩充特种小队（部署页可切换 10 标准 / 14 加强分队 / 18 战斗群，按 A/B/C/D 四个火力组分别指挥）。</p></div>
      <div class="head-right"><div class="kicker cyan">已解锁</div><div style="font-family:var(--head);font-size:30px;color:var(--cyan);font-weight:800">${BP.OPERATORS.filter(o => BP.isOperatorUnlocked(o.id)).length} / 4</div></div></div>
    <div class="op-grid">${cards}</div>
    <div class="panel panel-pad" style="margin-top:13px;padding:12px 15px;font-size:11.5px;color:var(--muted);line-height:1.7">干员等级上限 30。任务结算会同时结算玩家、当前干员与主武器经验；解锁新的干员不需要付费或抽箱，只需完成对应任务。</div>`;
  }

  function hubLogisticsHTML() {
    const p = prog(); const lv = p.level; const need = BP.xpNeedLevel(lv);
    const ch = p.challenges || { headshots: 0, kills: 0, boss: 0 };
    const attName = id => BP.getAttachment(id) ? BP.getAttachment(id).name : id;
    const chal = [
      { id: 'acog', name: '神射手', desc: `累计 5 次爆头（当前 ${Math.min(5, ch.headshots || 0)} / 5）`, cur: ch.headshots || 0, max: 5 },
      { id: 'suppressor', name: '静默猎手', desc: `累计击杀 15 名敌人（当前 ${Math.min(15, ch.kills || 0)} / 15）`, cur: ch.kills || 0, max: 15 },
      { id: 'muzzlebrake', name: '港口清道夫', desc: '完成「港口风暴」', cur: p.completed.harbor ? 1 : 0, max: 1 },
      { id: 'heavy', name: '典狱长终结者', desc: `击败 Boss「典狱长」（当前 ${Math.min(1, ch.boss || 0)} / 1）`, cur: ch.boss || 0, max: 1 }
    ].map(c => {
      const unlocked = (p.unlockedAtts || []).includes(c.id); const done = unlocked || c.cur >= c.max;
      return `<div class="challenge-row ${done ? 'done' : ''}"><div><b>${c.name} · 解锁「${esc(attName(c.id))}」</b><span>${esc(c.desc)}</span><div class="bar ${done ? 'green' : ''}"><i style="width:${clamp(c.cur / c.max * 100, 0, 100)}%"></i></div></div><div class="challenge-reward"><b>${done ? '已解锁' : '进行中'}</b></div></div>`;
    }).join('');
    const extra = p.extraBudget || 0; const canBuy = extra < 2; const canPay = p.resources.supply >= 120;
    return `
    <div class="section-head"><div><div class="kicker">后勤 // LOGISTICS</div><h2>资源与挑战</h2><p>3 类资源：军需、情报、零件。没有 loot box，也没有付费加速；解锁来自任务与挑战。</p></div></div>
    <div class="logi-grid">
      <div>
        <div class="panel panel-pad">
          <div class="panel-title"><b>资源储备</b><span>RESOURCES</span></div>
          <div class="resource-cards">
            <div class="res-card supply"><span>军需 SUPPLY</span><b>${p.resources.supply}</b><em>解锁预算、后勤升级</em></div>
            <div class="res-card intel"><span>情报 INTEL</span><b>${p.resources.intel}</b><em>任务奖励与档案</em></div>
            <div class="res-card parts"><span>零件 PARTS</span><b>${p.resources.parts}</b><em>武器维护与挑战</em></div>
          </div>
          <div class="divider"></div>
          <div class="panel-title"><b>小队部署预算</b><span>${BP.budgetTotal()} / 10 点</span></div>
          <p style="font-size:11.8px;color:var(--muted);line-height:1.65">基础 8 点。每个配件 1 点，每项支援资产 2 点（最多携带 2 项）。预算越高，可同时安装的配件与支援越多。</p>
          <div class="budget-line"><span>已购买预算扩展 ${extra} / 2</span><b>${BP.budgetTotal()} 点</b></div>
          <button class="btn ${canBuy && canPay ? 'btn-primary' : 'btn-ghost'} btn-sm" style="margin-top:10px;width:100%" data-action="upgrade-budget" ${canBuy ? '' : 'disabled'}><span>${canBuy ? `购买预算 +1 · 消耗 120 军需` : '预算扩展已满级'}</span><span class="btn-sub">${canBuy ? (canPay ? '' : '军需不足') : 'MAX'}</span></button>
          <div class="logi-note">玩家等级 ${lv} / 30 · ${p.xp} / ${need} XP · 声望 ${p.reputation || 0} · 已完成任务 ${p.totalMissions || 0} 次 · 失败 ${p.fails || 0} 次</div>
        </div>
      </div>
      <div>
        <div class="panel panel-pad">
          <div class="panel-title"><b>配件挑战</b><span>CHALLENGES · 4</span></div>
          ${chal}
          <div class="logi-note">挑战进度在每次任务结算时更新。已解锁配件在军械库与战前部署中可自由装配。</div>
        </div>
      </div>
    </div>`;
  }

  // ==========================================================================
  // PRE-BATTLE DEPLOYMENT
  // ==========================================================================
  const SUPPORT_DEFS = [
    { id: 'drone', name: '侦察无人机', desc: '升空 14 秒，标记 30 米内敌军热迹', cost: 2 },
    { id: 'smoke', name: '战术烟雾', desc: '在准星方向部署 13 秒烟幕，阻断敌方视线', cost: 2 },
    { id: 'ammo', name: '弹药空投', desc: '主副武器备弹 +60%，刺激剂 +1', cost: 2 },
    { id: 'turret', name: '哨戒机枪塔', desc: '部署自动索敌机枪塔 20 秒，压制 27 米内敌军', cost: 2 }
  ];

  function renderDeploy(missionId) {
    if (!missionId) missionId = G.deployMission || prog().lastMission || 'silent';
    const m = missionById(missionId);
    if (!BP.isMissionUnlocked(missionId)) { BP.toast('任务尚未解锁', 'warn'); renderHub('map'); return; }
    G.mode = 'deploy'; G.deployMission = missionId; G.timeScale = 1;
    // v0.9: the campaign director automatically selects the insertion route from progress + last rating.
    const autoDir = BP.autoDirector ? BP.autoDirector(missionId) : null;
    G.deployInsertion = autoDir ? autoDir.insertionIndex : 0;
    G.deployInsertion = clamp(G.deployInsertion | 0, 0, m.insertions.length - 1);
    const insIdx = G.deployInsertion; const opId = save().selectedOperator; const lo = BP.getLoadout(); const op = BP.OPERATORS.find(o => o.id === opId) || BP.OPERATORS[0];
    const cost = BP.computeLoadoutCost(lo); const budget = BP.budgetTotal();
    const press = BP.threatPressureText(missionId); const rw = BP.missionRewardPreview(missionId);
    const squadSize = BP.SQUAD_SIZES && BP.SQUAD_SIZES.includes(prog().squadSize | 0) ? (prog().squadSize | 0) : 10;
    const playerSlot = clamp((prog().playerSlot != null ? prog().playerSlot | 0 : 0), 0, squadSize - 1);
    const squadSlots = BP.squadPositions ? BP.squadPositions(squadSize) : (BP.SQUAD_POSITIONS || []).slice(0, squadSize);
    const slotNow = squadSlots[playerSlot] || squadSlots[0] || { slot: 0, short: '队长', callsign: '顾锋', name: '队长 · 顾锋', label: '队长', desc: '', passive: '' };
    const slotPersona = BP.getPersona ? BP.getPersona(slotNow.id) : null;
    const slotCards = squadSlots.map(sp => { const pe = BP.getPersona ? BP.getPersona(sp.id) : null; return `<button class="d-slot ${sp.slot === playerSlot ? 'active' : ''} ${sp.slot === 0 ? 'cmd' : ''}" data-action="select-slot" data-slot="${sp.slot}"><span class="ds-no">${sp.slot === 0 ? 'CMD' : String(sp.slot).padStart(2, '0')}</span><span class="ds-tx"><b>${esc(sp.short)} · ${esc(sp.callsign)}${pe && pe.grade ? ` <i class="grade-pill g-${esc(pe.grade)}">${esc(pe.grade)}</i>` : (sp.reserve ? ' <i class="grade-pill g-B">增援</i>' : '')}</b><em>${esc(pe ? pe.traitTag + ' · ' + pe.personality : sp.label)}</em></span></button>`; }).join('');
    const personaHTML = slotPersona ? `<div class="persona-card">
      <div class="pc-head"><b>${esc(slotNow.name)}</b><span class="pc-tag">${esc(slotPersona.traitTag)} · ${esc(slotPersona.personality)}</span></div>
      ${slotPersona.grade ? `<div class="pc-grade"><span class="grade-badge g-${esc(slotPersona.grade)}">评级 ${esc(slotPersona.grade)}</span><b>${esc(slotPersona.rankLabel || '')}</b><em>${esc(slotPersona.roleFit || '')}</em></div>` : ''}
      <div class="pc-quote">“${esc(slotPersona.motto)}”</div>
      <div class="pc-trait"><b>${esc(slotPersona.traitName)}</b><span>${esc(slotPersona.traitDesc)}</span></div>
      <p class="pc-bio">${esc(slotPersona.bio)}</p>
      ${slotPersona.nature ? `<div class="pc-dossier"><div><em>性格底色</em><span>${esc(slotPersona.nature)}</span></div><div><em>成长成因</em><span>${esc(slotPersona.origin)}</span></div><div><em>执行风格</em><span>${esc(slotPersona.commandStyle)}</span></div><div><em>压力反应</em><span>${esc(slotPersona.stressResponse)}</span></div><div><em>成长弧线</em><span>${esc(slotPersona.growthArc)}</span></div></div>` : ''}
      <div class="pc-meta"><span><em>岗位</em>${esc(slotNow.label)} — ${esc(slotNow.desc)}</span><span><em>被动</em>${esc(slotNow.passive)}</span><span><em>喜欢</em>${esc(slotPersona.likes)}　<em>不喜</em>${esc(slotPersona.dislikes)}</span></div>
      <div class="pc-bond"><b>默契搭档</b> ${esc(slotPersona.bondNote)}</div>
      <div class="pc-voice">“${esc(slotPersona.voice.ack[0])}”</div>
    </div>
    <div class="mod-box" style="margin-top:7px;border-left-color:${slotNow.slot === 0 ? 'var(--amber)' : 'var(--cyan)'}"><b style="color:${slotNow.slot === 0 ? 'var(--amber)' : 'var(--cyan)'}">${slotNow.slot === 0 ? '队长模式 · 指挥链顶端' : '队员模式 · 接受 AI 队长指挥'}</b><span>${slotNow.slot === 0 ? 'X 下达 12 种全队指令 / 8 种班组指令、3 项条令、5 种作战计划与协同战术；所有队员都有独特个性、语音与岗位专长。' : '你在指挥链中段：接受 AI 队长实时下达的命令并执行，超时会降低服从度；每名队员都有独特个性与战斗语音。'}</span></div>`
      : `<div class="mod-box" style="margin-top:8px;border-left-color:${slotNow.slot === 0 ? 'var(--amber)' : 'var(--cyan)'}"><b style="color:${slotNow.slot === 0 ? 'var(--amber)' : 'var(--cyan)'}">${esc(slotNow.name)} · ${esc(slotNow.label)}</b><span>${esc(slotNow.desc)}<br>${esc(slotNow.passive)}</span></div>`;
    setHudVisible(false); hideOverlay();
    if (BP.Theater && BP.Theater.activateAmbient) { G.sceneKind = 'cinematic'; BP.Theater.activateAmbient(); } else showSceneFor('hub');
    const autoIns = m.insertions[insIdx];
    const insCards = `<div class="ins-card active" style="cursor:default"><div class="ins-top"><b>${esc(autoIns.name)}</b><em>AUTO · ${esc(autoIns.sub)}</em></div><p>${esc(autoIns.desc)}</p><span class="ins-route">${esc(autoIns.route)}路线 · 自动指派</span></div>
      <div class="mod-box" style="margin-top:7px;border-left-color:var(--cyan)"><b style="color:var(--cyan)">战役导演自动选线</b><span>${esc(autoDir ? autoDir.insertionReason : '按战役进度自动指派路线')}<br>难度阶级：${esc(autoDir ? autoDir.difficultyLabel : BP.stageTier(BP.missionStage(missionId)).label)}（每完成一个主线任务递增一阶，不在中途跳级）。</span></div>`;
    const opCards = BP.OPERATORS.map(o => { const un = BP.isOperatorUnlocked(o.id); const ov = o.id === opId ? '当前' : (un ? '可用' : '未解锁'); return `<button class="d-op ${o.id === opId ? 'active' : ''} ${un ? '' : 'locked'}" style="--op-color:${o.color}" data-action="select-op" data-op="${o.id}" data-from="deploy" ${un ? '' : 'disabled'}><em>${esc(o.roleEn)}</em><b>${esc(o.name.split(' / ')[0])}</b><span>${ov}</span></button>`; }).join('');
    const weaponCards = BP.PRIMARY_IDS.map(id => { const w = BP.WEAPONS[id]; return `<button class="d-weapon ${lo.primary === id ? 'active' : ''}" data-action="deploy-weapon" data-weapon="${id}"><div class="dw-top"><b>${esc(w.short)}</b><em>${esc(w.code)}</em></div><span>${esc(w.cls)}</span></button>`; }).join('');
    const weaponCards2 = BP.PRIMARY_IDS.map(id => { const w = BP.WEAPONS[id]; return `<button class="d-weapon ${lo.primary2 === id ? 'active' : ''}" data-action="deploy-weapon2" data-weapon="${id}"><div class="dw-top"><b>${esc(w.short)}</b><em>${esc(w.code)}</em></div><span>${esc(w.cls)}</span></button>`; }).join('');
    const attEditor = BP.ATT_SLOTS.map(slot => {
      const list = BP.ATTACHMENTS.filter(a => a.slot === slot.id);
      return `<div class="d-att-row"><span>${slot.label}</span><button class="att-chip none ${!lo.atts[slot.id] ? 'active' : ''}" data-action="toggle-att" data-slot="${slot.id}" data-att="">无</button>${list.map(a => attChipHTML(a, slot.id, lo)).join('')}</div>`;
    }).join('');
    const presetBtns = BP.PRESETS.map(p => `<button class="preset-btn" data-action="apply-preset" data-preset="${p.id}" style="padding:6px 8px"><b style="font-size:12px">${esc(p.name)}</b><span style="margin-top:1px">${Object.values(p.atts).filter(id => !BP.isAttachmentUnlocked(id)).length ? '含未解锁' : '一键装配'}</span></button>`).join('');
    const supportRows = SUPPORT_DEFS.map(s => { const on = (lo.supports || []).includes(s.id); const cnt = (lo.supports || []).filter(x => x === s.id).length; return `<button class="d-support ${on ? 'active' : ''}" data-action="toggle-support" data-kind="${s.id}"><span class="ds-l"><b>${esc(s.name)}${on ? ` ×${cnt}` : ''}</b><span>${esc(s.desc)}</span></span><span class="ds-cost">${on ? '已装备' : '预算 ' + s.cost}</span></button>`; }).join('');
    const html = `<div class="deploy-shell cinematic"><div class="deploy-inner">
      <div class="deploy-stepbar"><span class="dsb active"><i>01</i>情报接收</span><b>→</b><span class="dsb active"><i>02</i>联合兵力编组</span><b>→</b><span class="dsb active"><i>03</i>自动路线确认</span><b>→</b><span class="dsb"><i>04</i>进入战区</span><em>AUTO DIRECTED · 难度与路线由战区导演锁定</em></div>
      <div class="deploy-head">
        <div class="deploy-title-wrap"><button class="deploy-back" data-action="deploy-back">←</button><div class="deploy-title"><div class="kicker">联合战斗部署 // JOINT TASK FORCE DEPLOYMENT · 自动指派</div><h2>${esc(m.name)}<span>${m.id === 'patrol' ? 'OPEN WORLD' : 'OP-' + m.num} · ${esc(m.en)}</span></h2><div style="font-size:10.5px;color:var(--cyan);font-family:var(--mono);margin-top:3px;letter-spacing:.04em">${esc(autoDir ? autoDir.difficultyLabel + ' · ' + autoDir.insertionReason : '')}</div></div></div>
        <div class="deploy-budget-top">
          <div class="db-item"><span>威胁等级</span><b>${press.before} <small>→ ${press.after}</small></b></div>
          <div class="db-item"><span>奖励倍率</span><b>×${BP.predictedRewardMult(missionId).toFixed(2)}</b></div>
          <div class="db-item"><span>部署预算</span><b>${cost} <small>/ ${budget}</small></b></div>
          <button class="db-item db-toggle ${squadSize > 10 ? 'on' : ''}" data-action="toggle-squad" title="小队编制：10 人特种小队（A/B 两组）/ 14 人加强分队（+C 组，13 AI）/ 18 人战斗群（+C/D 组，17 AI，指挥点上限 +2）循环切换"><span>小队编制 · SQUAD</span><b>${squadSize} <small>${squadSize >= 18 ? '战斗群 · A/B/C/D 四组' : squadSize >= 14 ? '加强分队 · A/B/C 三组' : '特种小队 · A/B 各 5'}</small></b></button>
          <button class="db-item db-toggle ${G.veteran ? 'on' : ''}" data-action="toggle-veteran" title="老兵协议：敌方生命 +25%、伤害 +20%、视野 +10%，任务奖励 ×1.35"><span>老兵协议 · ROE</span><b>${G.veteran ? 'ON <small>×1.35</small>' : 'OFF'}</b></button>
        </div>
      </div>
      <div class="deploy-grid">
        <div class="deploy-col">
          <div class="deploy-card"><div class="dc-head"><b>${squadSize} 人小队 · 队员档案</b><span>SQUAD SLOT · ${squadSize} 席任选 · ${squadSize >= 18 ? 'A/B/C/D 四组' : squadSize >= 14 ? 'A/B/C 三组' : 'A/B 两组'} · 个性与岗位</span></div>
            <div class="d-slot-grid">${slotCards}</div>
            <div class="mod-box" style="margin-top:7px;border-left-color:var(--cyan)"><b style="color:var(--cyan)">班组指挥 · FIRETEAM COMMAND（X 键）</b><span>${squadSize >= 18 ? 'A/C 组（主攻/增援）与 B/D 组（掩护/机动）双向轮换跃进；可按 A/B/C/D 任意一组单独下达推进 / 固守 / 包抄 / 压制 / 集火 / 撤退，1 CP/次。' : squadSize >= 14 ? 'A 组主攻、B 组掩护、C 组增援突击，交替跃进；可按 A/B/C 任意一组单独下达班组指令，1 CP/次。' : 'A 组主攻、B 组掩护，交替跃进；可按 A/B 任意一组单独下达班组指令，1 CP/次。'} 另有 5 种作战计划（常规/闪电突击/分进合击/弹性防御/渗透斩首）与 5 种协同战术。</span></div>
            ${personaHTML}
          </div>
          <div class="deploy-card"><div class="dc-head"><b>自动插入路线</b><span>AUTO INSERTION · 由进度与评分指派</span></div>${insCards}
            <div class="mod-box" style="margin-top:8px;border-left-color:var(--amber)"><b style="color:var(--amber)">三栖 + 隐身空战载具 · 靠近按 F 登乘 / 离开</b><span>坦克：W/S 行驶 · A/D 转向 · 鼠标操炮 · 左键 125mm 主炮<br>直-9：鼠标航向 · W/S/A/D 机动 · 空格升 / Ctrl 降 · 左键 30mm 机炮 · 右键火箭 · C 热诱弹<br>快艇：鼠标航向 · W 加速 · 左键甲板炮 · 右键 76mm 舰炮<br><b style="color:var(--cyan)">歼-20「威龙」</b>：W/S 油门 · Shift 加力 · 鼠标航向俯仰 · 左键 30mm 机炮 · 右键 PL-15 中距弹 · Q PL-10 近距弹 · C 干扰弹 · F 返航降落<br>${squadSize - 1} 名 AI 队友继续地面协同；载具被毁会殉爆弃车。</span></div></div>
          <div class="deploy-card"><div class="dc-head"><b>干员</b><span>OPERATOR</span></div><div class="d-op-grid">${opCards}</div>
            <div class="mod-box" style="margin-top:8px;border-left-color:${op.color}"><b style="color:${op.color}">${esc(op.skillName)}</b><span>${esc(op.passive)}<br>E · ${esc(op.skill)}（冷却 ${op.cooldown}s）</span></div></div>
        </div>
        <div class="deploy-col">
          <div class="deploy-card"><div class="dc-head"><b>主武器</b><span>PRIMARY · ${BP.PRIMARY_IDS.length} 类主武器（1 键）</span></div><div class="d-weapon-grid">${weaponCards}</div></div>
          <div class="deploy-card"><div class="dc-head"><b>副主武器 · 多武器携带</b><span>2 号槽 · 双主武器（2 键）+ P9 手枪（3 键）</span></div><div class="d-weapon-grid">${weaponCards2}</div>
            <div class="mod-box" style="margin-top:6px;border-left-color:var(--cyan)"><b style="color:var(--cyan)">三栖多武器配置</b><span>1 / 2 / 3 键切换「主武器 · 副主武器 · 手枪」，滚轮循环。新增：<b>QW-2 便携防空导弹</b>（锁定 260m 内敌机，轻武器对空跳弹）、<b>QBS-06 水下步枪</b>（潜泳时唯一可击发武器，水下伤害 ×2.4）。士兵现在默认双持两把主武器。</span></div></div>
          <div class="deploy-card"><div class="dc-head"><b>配件与预设</b><span>ATTACHMENTS · ${BP.attachmentCost(lo.atts || {})} 点</span></div>
            <div class="preset-row" style="margin-top:0;margin-bottom:8px">${presetBtns}</div>
            ${attEditor}
            <div class="d-reward" style="grid-template-columns:1fr;margin-top:8px"><div style="text-align:left;padding:7px 9px"><span style="letter-spacing:.08em">当前构型</span><b style="font-family:var(--body);font-weight:500;font-size:11px;color:#c7d3d6;margin-top:3px">${lo.atts && Object.keys(lo.atts).length ? esc(Object.keys(lo.atts).map(k => BP.getAttachment(lo.atts[k]) ? BP.getAttachment(lo.atts[k]).name : lo.atts[k]).join(' · ')) : '基础构型（无配件）'}</b></div></div>
          </div>
        </div>
        <div class="deploy-col">
          <div class="deploy-card"><div class="dc-head"><b>任务情报</b><span>OP-${m.num} · ${esc(m.difficulty)}</span></div>
            <div class="d-right-intel"><b style="color:var(--cyan)">OVERSEER 命令 · ${esc(BP.COMMANDER ? BP.COMMANDER.name : '顾岚')}</b><br>${esc(m.opening || m.desc)}</div>
            <div class="d-mod"><b style="color:var(--amber)">${esc(m.modifier.name)}</b> — ${esc(m.modifier.desc)}</div>
            <div class="d-mod" style="border-left-color:var(--cyan);background:rgba(86,220,226,.05)"><b style="color:var(--cyan)">推荐</b> — ${esc(m.recommended)}</div>
          </div>
          <div class="deploy-card"><div class="dc-head"><b>支援资产</b><span>SUPPORT · 最多 2 项</span></div><div class="d-support-row">${supportRows}</div></div>
          <div class="deploy-card"><div class="dc-head"><b>预计奖励</b><span>×${BP.predictedRewardMult(missionId).toFixed(2)}${G.veteran ? ' · 含老兵 ×1.35' : ''}</span></div>
            <div class="d-reward"><div><span>经验</span><b>${rw.xp}</b></div><div><span>军需</span><b>${rw.supply}</b></div><div><span>情报</span><b>${rw.intel}</b></div><div><span>零件</span><b>${rw.parts}</b></div></div>
            <div class="budget-line ${cost >= budget ? 'full' : ''}"><span>预算占用 · 配件 ${BP.attachmentCost(lo.atts || {})} + 支援 ${(lo.supports || []).length * 2}</span><b>${cost} / ${budget}</b></div>
          </div>
        </div>
      </div>
      <div class="deploy-foot">
        <div class="df-note"><i></i><span>进入战场后将立即锁定鼠标指针。按 <kbd>Tab</kbd> 联合作战指挥台（选点呼叫卫星 / 炮兵 / 歼-20 / 舰炮 / 制空清扫，并下达小队指令）· <kbd>X</kbd> ${slotNow.slot === 0 ? '指挥轮下令' : '受令面板'} · <kbd>Z</kbd> 岗位技能 · <kbd>Esc</kbd> 暂停。<br>歼-20：左键机炮 · 右键 PL-15 · Q PL-10 · C 干扰弹 · F 返航降落。<br>当前身份：<b style="color:${slotNow.slot === 0 ? 'var(--amber)' : 'var(--cyan)'}">${esc(slotNow.name)}</b>（${slotNow.slot === 0 ? '队长模式 · 指挥链顶端' : '队员模式 · 接受 AI 队长命令'}）</span></div>
        <div class="df-actions"><span class="launch-hint">${esc(slotNow.short)} · ${esc(op.name.split(' / ')[0])} · ${esc(BP.WEAPONS[lo.primary].short)} · ${esc(m.insertions[insIdx].name)}</span><button class="btn btn-primary" data-action="launch-mission" data-mission="${missionId}"><span>进入战场</span><span class="btn-sub">DEPLOY // LOCK POINTER</span></button></div>
      </div>
    </div></div>`;
    showOverlay('deploy', html);
  }

  // ==========================================================================
  // PAUSE
  // ==========================================================================
  function renderPause(reason) {
    const p = G.player; const m = G.missionDef; const D = BP.Director;
    setHudVisible(true);
    const obj = D && D.stage ? D.stage.title : '行动暂停';
    const reasonTxt = reason === 'lock' ? '指针锁定已释放（Esc 或窗口失焦），行动已自动暂停。' : (reason === 'blur' ? '窗口失去焦点，行动已自动暂停。' : '行动已暂停。');
    const html = `<div class="pause-shell"><div class="pause-panel">
      <div class="pause-head"><div><div class="kicker">${G.airWarActive ? '制空权 // AIR SUPREMACY PAUSED' : '行动暂停 // OPERATION PAUSED'}</div><h2>暂停</h2><p>${esc(G.airWarActive ? `制空权 · 第 ${BP.AirWar ? BP.AirWar.wave : 0}/6 波 · 得分 ${BP.AirWar ? BP.AirWar.score : 0} — ` : (m ? `OP-${m.num} · ${m.name} · ${G.selectedInsertion ? G.selectedInsertion.name : ''} — ` : ''))}${esc(obj)}</p></div>
        <div style="text-align:right"><div class="kicker cyan">MISSION TIME</div><div style="font-family:var(--mono);font-size:22px;color:var(--amber);margin-top:4px">${fmtTime(G.runTime)}</div></div></div>
      <div class="pause-body">
        <div class="pause-actions">
          <div style="font-size:11.5px;color:var(--muted);line-height:1.6;margin-bottom:3px">${esc(reasonTxt)}</div>
          <button class="btn btn-primary primary" data-action="resume"><span>继续行动</span><span class="btn-sub">RESUME · LOCK POINTER</span></button>
          <button class="btn btn-ghost" data-action="open-settings" data-return="pause"><span>设置与无障碍</span><span class="arrow">→</span></button>
          ${G.airWarActive ? `<button class="btn btn-ghost" data-action="airwar-finish" style="border-color:rgba(240,173,47,.55)"><span>返航并结算空战</span><span class="arrow">✈</span></button>` : `<button class="btn btn-ghost" data-action="pause-restart"><span>重新部署本任务</span><span class="arrow">↻</span></button>`}
          <button class="btn btn-ghost" data-action="quit-hub"><span>返回行动中心</span><span class="arrow">→</span></button>
          <button class="btn btn-ghost" data-action="quit-menu"><span>返回主菜单</span><span class="arrow">→</span></button>
        </div>
        <div class="pause-keys"><h4>键位速查 // CONTROLS</h4>
          <div class="key-grid">
            <div class="key-row"><span>移动</span><kbd>W A S D</kbd></div><div class="key-row"><span>视角</span><kbd>鼠标</kbd></div>
            <div class="key-row"><span>开火 / 开镜</span><kbd>左键 / 右键</kbd></div><div class="key-row"><span>换弹</span><kbd>R</kbd></div>
            <div class="key-row"><span>切枪 / 上一把</span><kbd>1 2 / Q / 滚轮</kbd></div><div class="key-row"><span>手雷 / 近战</span><kbd>G / V</kbd></div>
            <div class="key-row"><span>交互（按住）</span><kbd>F</kbd></div><div class="key-row"><span>冲刺 / 滑铲</span><kbd>Shift / Ctrl</kbd></div>
            <div class="key-row"><span>蹲伏 / 跳跃</span><kbd>C / Space</kbd></div><div class="key-row"><span>刺激剂 / 技能 / 检视</span><kbd>H / E / I</kbd></div>
            <div class="key-row"><span>联合作战指挥台</span><kbd>Tab · 火力 / 指令</kbd></div><div class="key-row"><span>指挥轮</span><kbd>X</kbd></div>
            <div class="key-row"><span>载具 / 空战</span><kbd>F 登乘 · 左键机炮 · 右键 PL-15 · Q PL-10 · C 干扰弹</kbd></div><div class="key-row"><span>开放战区</span><kbd>Esc → 返回行动中心</kbd></div>
          </div>
        </div>
      </div>
      <div class="pause-foot"><span>点击「继续行动」将重新锁定鼠标指针</span><span>PROGRESS SAVED LOCALLY · ${esc(BP.VERSION || '')}</span></div>
    </div></div>`;
    showOverlay('pause', html);
  }

  // ==========================================================================
  // SETTINGS / ACCESSIBILITY
  // ==========================================================================
  const SETTING_DEFS = {
    sensitivity: { min: .2, max: 3, step: .05, fmt: v => (+v).toFixed(2) },
    fov: { min: 70, max: 110, step: 1, fmt: v => Math.round(v) + '°' },
    screenShake: { min: 0, max: 1.5, step: .05, fmt: v => Math.round(v * 100) + '%' },
    masterVolume: { min: 0, max: 1, step: .02, fmt: v => Math.round(v * 100) + '%' },
    hudScale: { min: .8, max: 1.25, step: .01, fmt: v => Math.round(v * 100) + '%' },
    hudOpacity: { min: .55, max: 1, step: .01, fmt: v => Math.round(v * 100) + '%' }
  };
  function rangeRow(key, title, desc) {
    const d = SETTING_DEFS[key]; const v = settings()[key];
    return `<div class="setting-row"><div class="setting-info"><b>${title}</b><span>${desc}</span></div><div class="setting-ctrl"><input type="range" data-setting="${key}" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}"><span class="val" data-val="${key}">${d.fmt(v)}</span></div></div>`;
  }
  function switchRow(key, title, desc) {
    const v = !!settings()[key];
    return `<div class="setting-row"><div class="setting-info"><b>${title}</b><span>${desc}</span></div><div class="setting-ctrl"><label class="switch"><input type="checkbox" data-setting="${key}" ${v ? 'checked' : ''}><span class="sw-track"></span><span class="sw-txt" data-swtext="${key}">${v ? '开启' : '关闭'}</span></label></div></div>`;
  }
  function selectRow(key, title, desc, opts) {
    const v = settings()[key];
    return `<div class="setting-row"><div class="setting-info"><b>${title}</b><span>${desc}</span></div><div class="setting-ctrl"><select data-setting="${key}">${opts.map(o => `<option value="${o[0]}" ${v === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div></div>`;
  }
  function renderSettings(returnTo, tab) {
    G.settingsReturn = returnTo || G.settingsReturn || 'menu'; G.settingsTab = tab || G.settingsTab || 'controls';
    const rt = G.settingsReturn, tb = G.settingsTab;
    const controlsRows = [
      ['移动', 'W A S D'], ['视角', '鼠标'], ['开火', '鼠标左键'], ['开镜（按住，可改为切换）', '鼠标右键'], ['换弹', 'R'], ['检视武器', 'I'],
      ['切换主 / 副武器', '1 / 2'], ['上一把武器', 'Q'], ['滚轮切枪', '滚轮'], ['手雷', 'G'], ['近战', 'V'], ['交互 / 接入终端', '按住 F'],
      ['冲刺', 'Shift'], ['滑铲（冲刺中）', 'Ctrl'], ['蹲伏（按住）', 'C'], ['卧倒 / 起身', 'B'], ['跳跃', 'Space'], ['战地刺激剂（止血）', 'H'], ['干员技能', 'E'],
      ['临场决策（选项 1 / 2 / 3）', '7 / 8 / 9'],
      ['联合作战指挥台（选点呼叫联合火力 / 小队指令）', 'Tab'], ['指挥轮', 'X'], ['暂停并释放指针', 'Esc']
    ];
    const controlTable = `<div class="controls-table">${controlsRows.map(r => `<tr><td>${r[0]}</td><td><kbd>${r[1]}</kbd></td></tr>`).join('')}</div>`;
    const controlsTab = `
      ${selectRow('difficulty', '战斗难度', '新兵：敌人反应慢 0.32 秒、散布与伤害明显降低，额外护甲与刺激剂（推荐首次游玩）；老兵：标准；硬核：敌人更快更准更痛。', [['recruit', '新兵（推荐）'], ['veteran', '老兵'], ['hardcore', '硬核']])}
      ${switchRow('tacticalHints', '战术提示', '在 HUD 上提示"该用集火 / 该卧倒 / 该止血"等新手引导文案。')}
      ${rangeRow('sensitivity', '鼠标灵敏度', '视角转动速度。默认 1.00；修改后立即生效并保存。')}
      ${switchRow('invertY', 'Y 轴反转', '开启后鼠标向上移动会让视角向下。')}
      ${switchRow('adsToggle', '开镜切换模式', '关闭为按住右键开镜；开启后按一下右键切换开 / 关镜。')}
      ${rangeRow('masterVolume', '主音量', 'Web Audio 程序化混音总输出（枪声、环境、无线电）。')}
      ${selectRow('quality', '渲染质量', '控制自适应像素比区间；目标硬件 i7-13620H + Intel UHD 1080p 60fps。', [['auto', '自动（推荐）'], ['high', '高画质'], ['balanced', '均衡'], ['low', '性能优先']])}
      ${switchRow('showFps', '显示帧率', '在 HUD 右下角显示实时平均 FPS。')}
      <div class="setting-row"><div class="setting-info"><b>键位绑定</b><span>鼠标指针必须在锁定状态才能战斗；视角由鼠标直接驱动，禁止右键拖动视角。</span></div><div class="setting-ctrl"><span class="tag cyan">LOCKED POINTER ONLY</span></div></div>
      <div style="max-height:290px;overflow:auto;border:1px solid var(--line);padding:0 12px;background:rgba(4,9,11,.35)">${controlTable}</div>`;
    const accessTab = `
      ${rangeRow('fov', '视野范围（FOV）', '垂直视野角度；冲刺与开镜时会在此基础上动态变化。')}
      ${switchRow('damageNumbers', '伤害数字', '命中敌人时在屏幕上显示浮动伤害数值；关闭后保留命中与击杀标记。')}
      ${rangeRow('screenShake', '屏幕震动', '受击、开火与爆炸时的镜头抖动强度；0% 为完全关闭。')}
      ${switchRow('colorblind', '高对比准星与 UI 配色', '提高准星、血量、友军与敌军标记的对比度。')}
      ${switchRow('reducedMotion', '减少动态效果', '降低镜头晃动、后坐视觉幅度，并关闭胶片颗粒。')}
      ${rangeRow('hudScale', 'HUD 缩放', '整体缩放战斗界面；默认 100%。')}
      ${rangeRow('hudOpacity', 'HUD 不透明度', '调节战斗界面透明度以便看清场景。')}
      <div class="settings-note">无障碍说明：设置实时写入本地存档（localStorage）。若存档被浏览器禁用，游戏仍可运行，但本次进度不会保留。伤害数字默认开启；低血量与压制效果只提供视觉与音频提示，不设置时间限制。</div>`;
    const html = `<div class="settings-shell"><div class="settings-panel">
      <div class="settings-head"><div><div class="kicker">系统 // SETTINGS</div><h2>设置与无障碍</h2></div><button class="btn btn-ghost btn-sm" data-action="settings-back">← 返回</button></div>
      <div class="settings-tabs"><button class="stab ${tb === 'controls' ? 'active' : ''}" data-action="settings-tab" data-tab="controls">操控与画面</button><button class="stab ${tb === 'access' ? 'active' : ''}" data-action="settings-tab" data-tab="access">无障碍与界面</button><button class="stab ${tb === 'save' ? 'active' : ''}" data-action="settings-tab" data-tab="save">存档同步 / SAVE SYNC</button></div>
      <div class="settings-body">${tb === 'controls' ? controlsTab : tb === 'save' ? (BP.SaveUI ? BP.SaveUI.settingsHTML() : '<div style="padding:18px">Save sync module missing</div>') : accessTab}</div>
      <div class="settings-foot"><span class="muted" style="font-size:11px">修改会立即保存到本地存档</span><span style="display:flex;gap:8px"><button class="btn btn-ghost btn-sm" data-action="reset-settings">恢复默认设置</button><button class="btn btn-primary btn-sm" data-action="settings-back">完成</button></span></div>
    </div></div>`;
    showOverlay('settings', html);
    if (tb === 'save' && BP.SaveUI && BP.SaveUI.bind) { try { BP.SaveUI.bind(); } catch (e) { } }
  }
  function applySettings() {
    const s = settings(); const app = $('#app'); if (!app) return;
    app.style.setProperty('--hud-scale', s.hudScale || 1); app.style.setProperty('--hud-opacity', s.hudOpacity == null ? 1 : s.hudOpacity);
    app.classList.toggle('colorblind', !!s.colorblind); app.classList.toggle('reduced', !!s.reducedMotion);
    if (state.hud) state.hud.classList.toggle('colorblind', !!s.colorblind);
    const ch = $('#crosshair'); if (ch) ch.classList.toggle('colorblind', !!s.colorblind);
    if (G.player) { G.player.baseFov = s.fov; }
    if (AS && AS.setVolume) { try { AS.setVolume(s.masterVolume); } catch (e) { } }
    if (G.renderer && G.settings) { /* pixel ratio applied in main loop */ }
  }
  function onSettingInput(target) {
    const key = target.dataset.setting; if (!key) return;
    const s = settings();
    if (target.type === 'checkbox') s[key] = target.checked;
    else if (target.tagName === 'SELECT') s[key] = target.value;
    else s[key] = parseFloat(target.value);
    const def = SETTING_DEFS[key];
    const val = state.overlay.querySelector(`[data-val="${key}"]`); if (def && val) val.textContent = def.fmt(s[key]);
    const sw = state.overlay.querySelector(`[data-swtext="${key}"]`); if (sw) sw.textContent = s[key] ? '开启' : '关闭';
    BP.saveNow(); applySettings();
  }

  // ==========================================================================
  // RESULTS
  // ==========================================================================
  function showResults(res) {
    if (!res) return;
    G.mode = 'results'; G.timeScale = 1; setHudVisible(false);
    const rEl = document.getElementById('radio'); if (rEl) rEl.classList.remove('show');
    if (BP.exitLock) BP.exitLock();
    const ok = !!res.success;
    const p = prog();
    const nextM = missionById(res.nextMission);
    const unlockHtml = (res.unlocks && res.unlocks.length)
      ? res.unlocks.map(u => `<div class="unlock-item"><div class="ui-ic">${u.kind === 'operator' ? 'OP' : 'AT'}</div><div><b>${esc(u.name)}</b><span>${esc(u.kind === 'operator' ? '新干员解锁 · ' : '新配件解锁 · ')}${esc(u.reason || '')}</span></div></div>`).join('')
      : `<div class="unlock-item" style="border-color:var(--line);background:rgba(5,10,12,.4)"><div class="ui-ic" style="border-color:var(--line2);color:var(--muted)">—</div><div><b>本次无新解锁</b><span>继续完成任务与挑战，解锁 4 名干员与全部 12 个配件。</span></div></div>`;
    const lvNeed = BP.xpNeedLevel(p.level);
    const html = `<div class="results-shell"><div class="results-inner">
      <div class="results-top ${ok ? '' : 'fail'}">
        <div><div class="kicker">${ok ? '行动成功 // AFTER ACTION REPORT' : '行动失败 // SIGNAL LOST'}</div><h2>${ok ? `<em>行动成功</em>` : `<em>行动失败</em>`} <span style="color:#e9f1f2;font-size:.56em;font-family:var(--mono);letter-spacing:.06em">OP-${esc(BP.MISSIONS_BY_ID[res.missionId] ? BP.MISSIONS_BY_ID[res.missionId].num : '--')} · ${esc(res.missionName)}</span></h2>
          <p class="results-sub">${ok ? `${res.veteran ? '【老兵协议】' : ''}${esc(res.operatorName || '')} 小队（${res.squadSize || 10} 人编制）完成 ${res.objectives} 个阶段目标，击倒 ${res.kills} 名敌军。${res.squadRoleStats ? `接敌 ${res.squadRoleStats.contacts || 0} 次 · 交替掩护跃进 ${res.squadRoleStats.bounds || 0} 次 · 压制 ${res.squadRoleStats.suppressBursts || 0} 发${res.squadRoleStats.tankKills ? ` · 击毁坦克 ${res.squadRoleStats.tankKills}` : ''}${res.squadRoleStats.droneKills ? ` · 击落无人机 ${res.squadRoleStats.droneKills}` : ''}${res.squadRoleStats.airKills ? ` · 击落战机/武直 ${res.squadRoleStats.airKills}` : ''}${res.squadRoleStats.boatKills ? ` · 击沉快艇 ${res.squadRoleStats.boatKills}` : ''}${res.squadRoleStats.atRockets ? ` · 反装甲火箭 ${res.squadRoleStats.atRockets}` : ''}${res.squadRoleStats.droneStrikes ? ` · 无人机打击 ${res.squadRoleStats.droneStrikes}` : ''}${res.squadRoleStats.medicHeals ? ` · 卫生员救治 ${res.squadRoleStats.medicHeals}` : ''}${res.squadRoleStats.uavSorties ? ` · 侦察无人机 ${res.squadRoleStats.uavSorties} 架次` : ''}。` : ''}${res.warStats && (res.warStats.intelFound || res.warStats.fieldUpgrades || res.warStats.mortarBarrages || res.warStats.jammerDestroyed || res.warStats.heliFlares) ? `<br><span style="color:var(--amber)">v7 战场统计：</span> 战地强化 ${res.warStats.fieldUpgrades || 0} 次 · 情报物 ${res.warStats.intelFound || 0}/3 · 迫击炮落弹 ${res.warStats.mortarShells || 0} 发 · 干扰站摧毁 ${res.warStats.jammerDestroyed || 0} · 自爆二阶段 ${res.warStats.bossPhase2 || 0} · 热诱弹 ${res.warStats.heliFlares || 0}` : ''}<br><b style="color:var(--cyan)">${esc(res.epilogue || '')}</b>` : `${esc(res.epilogue || '小队失去联系。威胁等级下降 1，可调整干员、配件与插入点后重新部署。')}`}</p></div>
        <div class="results-rating"><div class="rating-letter ${ok ? '' : 'fail'}">${esc(res.rating)}<small>RATING</small></div><div class="rating-meta"><b>综合评分 ${res.score}</b><span>用时 ${fmtTime(res.time)} · 命中率 ${(res.accuracy * 100).toFixed(1)}%</span><span>${res.best ? `该任务最佳 ${res.best.rating} · ${res.best.score}` : '首次完成记录'}</span></div></div>
      </div>
      <div class="results-grid">
        <div class="res-card"><h4>战斗统计 <span>COMBAT</span></h4>
          <div class="stat-grid">
            <div class="stat-tile"><span>击杀</span><b class="amber">${res.kills}</b></div><div class="stat-tile"><span>爆头击杀</span><b>${res.headshots}</b></div>
            <div class="stat-tile"><span>命中率</span><b>${(res.accuracy * 100).toFixed(1)}%</b></div><div class="stat-tile"><span>造成伤害</span><b>${res.damage}</b></div>
            <div class="stat-tile"><span>承受伤害</span><b>${res.damageTaken}</b></div><div class="stat-tile"><span>阶段目标</span><b>${res.objectives}</b></div>
            <div class="stat-tile"><span>队友助攻击杀</span><b>${res.assists}</b></div><div class="stat-tile"><span>队友倒地</span><b>${res.allyDowns}</b></div>
            <div class="stat-tile"><span>摧毁轻掩体</span><b>${res.coversDestroyed}</b></div><div class="stat-tile"><span>Boss 击倒</span><b>${res.bossKills}</b></div>
            <div class="stat-tile"><span>发射子弹</span><b>${res.shots}</b></div><div class="stat-tile"><span>指挥 / 支援</span><b>${res.cpSpent} / ${res.supportsUsed}</b></div>
            <div class="stat-tile"><span>指挥威信</span><b class="${res.authority < 40 ? 'amber' : ''}">${res.authority != null ? res.authority : 70}</b></div>
            <div class="stat-tile"><span>临场决策</span><b>${res.decisions || 0}</b></div>
            <div class="stat-tile"><span>被放弃的队员</span><b class="${res.abandoned ? 'amber' : ''}">${res.abandoned || 0}</b></div>
            <div class="stat-tile"><span>最高复仇率</span><b>${res.grudgeMax || 0}</b></div>
          </div>
          ${res.decisionLog && res.decisionLog.length ? `<div class="res-decisions"><b>决策记录</b>${res.decisionLog.map(d => `<span><em>${String(Math.floor(d.t / 60)).padStart(2, '0')}:${String(d.t % 60).padStart(2, '0')}</em>${esc(d.text)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="res-card"><h4>任务奖励 <span>REWARDS</span></h4>
          <div class="reward-line"><div class="rl-l"><i style="background:var(--cyan)"></i>玩家经验</div><div class="rl-r">+${res.xpGain} XP</div></div>
          <div class="reward-line"><div class="rl-l"><i style="background:var(--cyan)"></i>干员经验 · ${esc(res.operatorName || '')}</div><div class="rl-r">+${res.opXpGain} XP</div></div>
          <div class="reward-line"><div class="rl-l"><i style="background:var(--amber)"></i>军需资源</div><div class="rl-r">+${res.resGain.supply}</div></div>
          <div class="reward-line"><div class="rl-l"><i style="background:var(--cyan)"></i>情报资源</div><div class="rl-r">+${res.resGain.intel}</div></div>
          <div class="reward-line"><div class="rl-l"><i style="background:#b6a4ff"></i>零件资源</div><div class="rl-r">+${res.resGain.parts}</div></div>
          <div class="reward-line"><div class="rl-l"><i style="background:var(--green)"></i>声望</div><div class="rl-r">+${res.repGain}</div></div>
          <div class="progress-line"><div class="pl-top"><span>玩家等级 ${res.before.level} → <b>${res.after.level}</b>${res.leveled ? ' · 已升级' : ''}</span><b>${p.xp} / ${lvNeed} XP</b></div><div class="bar cyan"><i style="width:${clamp(p.xp / lvNeed * 100, 0, 100)}%"></i></div></div>
          <div class="progress-line"><div class="pl-top"><span>主武器 · ${esc(BP.WEAPONS[res.weaponId] ? BP.WEAPONS[res.weaponId].short : res.weaponId)} 等级</span><b>LV ${res.weaponLevel}</b></div><div class="bar"><i style="width:${clamp((p.weaponXp[res.weaponId] || 0) / BP.wpXpNeed(res.weaponLevel) * 100, 0, 100)}%"></i></div></div>
          <div class="progress-line"><div class="pl-top"><span>干员等级</span><b>LV ${res.before.operatorLevel} → ${res.after.operatorLevel}${res.opLevelUp ? ' · 已升级' : ''}</b></div><div class="bar cyan"><i style="width:${clamp((p.operatorXp[res.opId] || 0) / BP.opXpNeed(res.after.operatorLevel) * 100, 0, 100)}%"></i></div></div>
        </div>
        <div class="res-card"><h4>解锁与下一步 <span>PROGRESSION</span></h4>
          <div class="kicker" style="margin-bottom:7px">新解锁 · ${res.unlocks ? res.unlocks.length : 0}</div>
          <div class="unlock-list">${unlockHtml}</div>
          <div class="threat-line"><span>下一战难度按战役进度自动递增，不手动选关。<br>下一战难度阶级</span><b>${res.after.threat} · ×${res.nextRewardMult.toFixed(2)}</b></div>
          <div class="next-op"><span>战役导演自动指派 · NEXT OPERATION</span><b>${esc(nextM.name)} // ${esc(nextM.en)}</b><em>${esc(nextM.tag)} · 难度阶级 ${res.nextThreat + 1}/5 · 奖励倍率 ×${res.nextRewardMult.toFixed(2)}</em><em style="color:var(--cyan);margin-top:3px">${esc(res.nextInsertionReason || '按进度与上轮评分自动选线')}${res.nextInsertionIndex != null && nextM.insertions && nextM.insertions[res.nextInsertionIndex] ? ` · 路线：${esc(nextM.insertions[res.nextInsertionIndex].name)}` : ''}</em></div>
        </div>
      </div>
      <div class="results-actions">
        <div class="ra-left"><i></i><span>${ok ? '结算完成，所有资源、经验与解锁已写入本地存档。' : '失败记录已写入存档：威胁等级下降 1，军需与情报保留少量补偿。'}</span></div>
        <div class="ra-right">
          <button class="btn btn-ghost btn-sm" data-action="results-hub">返回行动中心</button>
          <button class="btn btn-ghost btn-sm" data-action="results-retry">重新部署本任务</button>
          <button class="btn btn-primary" data-action="results-continue" data-mission="${esc(res.nextMission)}"><span>${ok ? '继续行动' : '整备再战'}</span><span class="btn-sub">${esc(nextM.name)} →</span></button>
        </div>
      </div>
    </div></div>`;
    showOverlay('results', html);
  }

  // ==========================================================================
  // TACTICAL MAP
  // ==========================================================================
  function tacFireCardsHTML() {
    const J = BP.JointOps; if (!J) return '';
    const p = G.player; const cp = p ? p.cp : 0;
    return J.defs.map(d => {
      const cd = J.cd(d.id); const can = J.canCall(d.id); const sel = J.lastKind === d.id;
      const airIn = d.id === 'airclear' ? J.airSweepIn() : 0;
      const stateTxt = airIn > 0.05 ? `制空进入 ${Math.ceil(airIn)}s` : (cd > 0.05 ? `冷却 ${Math.ceil(cd)}s` : (cp < d.cost ? `CP 不足` : (can.ok ? '就绪' : (d.id === 'airclear' && !J.airThreatCount() ? '空域无敌机' : '链路受限'))));
      return `<button class="tac-fire-card ${sel ? 'sel' : ''} ${!can.ok && cd <= 0.05 ? 'off' : ''}" data-action="tac-fire-select" data-kind="${d.id}" style="--fc:${d.color}">
        <span class="fc-key">${d.key}</span><div><b>${esc(d.short)}</b><span>${esc(d.en)}</span></div><em>${d.cost} CP</em>
        <small>${stateTxt}</small>
      </button>`;
    }).join('');
  }
  function tacTargetInfoHTML() {
    const J = BP.JointOps; if (!J) return '';
    const d = J.def(J.lastKind) || J.defs[0]; const info = J.targetInfo(d.id); const p = G.player;
    if (d.id === 'airclear') {
      const left = J.airSweepIn();
      return `<div class="tt-title"><span>空域清扫 // AIRSPACE SWEEP</span><b>${info.air} 个空中目标</b></div>
        <div class="tt-grid"><span>清扫倒计时 <b style="color:${left > 0 ? '#ffc24a' : '#9fb3b9'}">${left > 0 ? Math.ceil(left) + 's' : '未呼叫'}</b></span><span>覆盖范围 <b>全域空域</b></span><span>固定延时 <b>3s</b></span></div>
        <div class="tt-desc">${esc(d.desc)}</div>`;
    }
    return `<div class="tt-title"><span>打击点 // DESIGNATED TARGET</span><b>X ${Math.round(info.x)} · Z ${Math.round(info.z)}</b></div>
      <div class="tt-grid"><span>距你 <b>${Math.round(info.dist)}m</b></span><span>覆盖半径 <b>${d.radius}m</b></span><span>范围内地面敌军 <b style="color:${info.count ? '#ff8d66' : '#9fb3b9'}">${info.count}</b></span></div>
      <div class="tt-desc">${esc(d.desc)}</div>`;
  }
  function tacOrdersHTML() {
    const D = BP.Director;
    const docBtns = (key) => (BP.DOCTRINE_DEFS && BP.DOCTRINE_DEFS[key] || []).map(o => `<button class="tac-doc-btn ${((G.squadDoctrine || {})[key] || '') === o.id ? 'active' : ''}" data-action="set-doctrine" data-key="${key}" data-val="${o.id}" title="${esc(o.desc)}">${esc(o.short || o.name)}</button>`).join('');
    if (G.playerIsLeader) {
      const cdsT = G.commandCd || {};
      const grid = COMMANDS.map(c => { const cd = c.id === 'drone' ? ((BP.Director && BP.Director.droneStrikeCd) || 0) : (cdsT[c.id] || 0); const st = cd > 0.05 ? `冷却 ${Math.ceil(cd)}s` : `${c.cost || 1} CP · ${c.desc}`; return `<button class="tac-order-btn ${c.id === (G.command || 'advance') ? 'active' : ''}" data-action="tac-order" data-cmd="${c.id}"><kbd>${esc(c.key)}</kbd><b>${esc(c.name)}</b><span>${esc(st)}</span></button>`; }).join('');
      return `<div class="tac-order-grid">${grid}</div>
        <div class="tac-order-note">当前全队命令：<b>${esc((COMMANDS.find(c => c.id === (G.command || 'advance')) || { name: G.command }).name)}</b> · 作战计划：<b style="color:var(--amber)">${esc(((BP.PLANS || []).find(x => x.id === (G.squadPlan || 'standard')) || { name: '常规部署' }).name)}</b> · 战术台内 1–6 键快捷下令；12 项全队指令、8 种班组指令与更多计划按 X 打开指挥面板。</div>
        ${hqDirectiveSideHTML()}
        <div class="tac-doc-row" style="margin-top:5px"><label>计划</label>${(BP.PLANS || []).map(pl => `<button class="tac-doc-btn ${(G.squadPlan || 'standard') === pl.id ? 'active' : ''}" data-action="set-plan" data-plan="${pl.id}" title="${esc(pl.desc)}">${esc(pl.short || pl.name)}</button>`).join('')}</div>
        <div class="tac-doc-grid">
          <div class="tac-doc-row"><label>ROE</label>${docBtns('roe')}</div>
          <div class="tac-doc-row"><label>队形</label>${docBtns('formation')}</div>
          <div class="tac-doc-row"><label>姿态</label>${docBtns('posture')}</div>
        </div>
        ${combosHTML(true)}
        <div class="tac-feed"><div class="csb-head"><b>小队频道</b><span>SQUAD FEED</span></div><div class="squad-feed">${BP.SquadVoice ? BP.SquadVoice.feedHTML(2) : ''}</div></div>`;
    }
    const o = G.squadOrder; const cmdr = D && D.getCommander ? D.getCommander() : null; const pct = o && o.active ? Math.round((o.progress || 0) * 100) : 0;
    return `<div class="tac-order-ro">${o && o.active ? `<div class="tor-top"><b>${esc(o.label)}</b><span>${Math.ceil(o.timeLeft)}s · ${pct}%</span></div><p>${esc(o.detail || '')}</p><div class="ord-bar"><i style="width:${pct}%"></i></div>` : `<div class="tor-top"><b>等待队长命令</b><span>STANDBY</span></div><p>${cmdr ? `上级：${esc(cmdr.roleLabel)} · ${esc(cmdr.callsign || cmdr.name)} 正在观察战场。` : '保持阵位，等待指令。'}</p>`}</div>
      <div class="tac-order-note">你当前处于 <b>队员模式</b>，接受 AI 队长命令；当前条令：${doctrineBriefHTML()}</div>
      ${hqDirectiveSideHTML()}
      <div class="tac-feed"><div class="csb-head"><b>小队频道</b><span>SQUAD FEED</span></div><div class="squad-feed">${BP.SquadVoice ? BP.SquadVoice.feedHTML(2) : ''}</div></div>`;
  }
  function tacRosterHTML() {
    const names = BP.TEAM_NAMES || ['A组', 'B组', 'C组', 'D组'];
    return (G.allies || []).map(a => {
      const pct = clamp(Math.round(a.hp / Math.max(1, a.maxHp) * 100), 0, 100);
      const pe = a.persona || (BP.getPersona && BP.getPersona(a.slotId));
      return `<div class="tac-ally ${a.downed ? 'down' : ''}" title="${esc(pe ? pe.personality + ' · ' + pe.traitName + '：' + pe.traitDesc : '')}"><i class="ta-team">${(names[a.team] || 'A组').replace('组', '')}</i><div class="ta-main"><b>${esc(a.name)}</b><span>${esc(a.roleLabel || '步枪手')} · ${esc(a.displayState || '待命')}${pe ? ` · <i class="ta-trait">${esc(pe.traitTag)}</i>` : ''}</span><div class="ta-bar"><i style="width:${pct}%"></i></div></div><em>${a.downed ? '倒地' : Math.round(a.hp)}</em></div>`;
    }).join('');
  }
  function refreshTacticalDOM() {
    if (G.mode !== 'tactical' || !BP.JointOps) return;
    const q = id => document.getElementById(id);
    const p = G.player; const J = BP.JointOps; const d = J.def(J.lastKind) || J.defs[0];
    const cp = q('tacCp'); if (cp) cp.textContent = p ? p.cp : 0;
    const ti = q('tacTargetInfo'); if (ti) ti.innerHTML = tacTargetInfoHTML();
    const fg = q('tacFireGrid'); if (fg) fg.innerHTML = tacFireCardsHTML();
    const go = q('tacGo'); if (go) {
      const can = J.canCall(d.id); const cd = J.cd(d.id);
      go.disabled = !can.ok; go.dataset.kind = d.id;
      go.style.setProperty('--fc', d.color);
      go.innerHTML = `<span>${can.ok ? `执行 ${esc(d.short)}` : (cd > 0.05 ? `${esc(d.short)} 冷却 ${Math.ceil(cd)}s` : esc(can.reason))}</span><em>${d.cost} CP · ${d.key}</em>`;
    }
    const od = q('tacOrders'); if (od) od.innerHTML = tacOrdersHTML();
    const rs = q('tacRoster'); if (rs) rs.innerHTML = tacRosterHTML();
    const rh = q('tacRosterHead'); if (rh) { const nn = G.allies.length + 1; rh.textContent = `${nn} 人 · ${nn >= 18 ? 'A/B/C/D 四组' : nn >= 14 ? 'A/B/C 三组' : 'A/B 两组'}`; }
    const mc = q('tacMapCorner'); if (mc) mc.innerHTML = d.id === 'airclear' ? `<span>目标 ${d.short}</span><b>全域空域 · ${d.cost} CP</b>` : `<span>目标 ${d.short}</span><b>半径 ${d.radius}m · ${d.cost} CP</b>`;
  }
  function renderTacticalOverlay() {
    const m = G.missionDef; const p = G.player; const D = BP.Director;
    const html = `<div class="tac-shell v10">
      <div class="tac-head"><div><div class="kicker cyan">联合作战指挥台 // JOINT FIRES &amp; TACTICAL COMMAND</div><h2>${esc(m ? m.name : 'PORT AZURE')} · 实时战区态势</h2><p>点击地图设定联合火力打击点，选择卫星 / 炮兵营 / 歼-20 / 舰炮 / 制空清扫后执行；${G.playerIsLeader ? '右侧可下达 12 种全队指令、8 种班组指令、切换条令与协同战术' : '右侧实时显示 AI 队长下达给你的命令与当前条令'}。时间流速 0.15×，行动不会停止。</p></div>
        <div class="tac-time">
          <div><small>OP TIME</small><div class="tt-big" id="tacTime">${fmtTime(G.runTime)}</div></div>
          <div><small>SQUAD CP</small><div class="tt-big cyan" id="tacCp">${p ? p.cp : 0}</div></div>
          <div class="tac-obj-cell"><small>OBJECTIVE</small><div class="tac-obj-txt" id="tacObj">${esc(D.stage ? D.stage.title : '')}</div></div>
        </div></div>
      <div class="tac-main">
        <div class="tac-map-wrap">
          <canvas id="tacCanvas"></canvas>
          <div class="tac-map-hint"><kbd>点击地图</kbd> 设定打击点 / 目标坐标</div>
          <div class="tac-map-corner" id="tacMapCorner"></div>
        </div>
        <aside class="tac-side">
          <section class="tac-box">
            <div class="tac-box-head"><b>联合作战火力</b><span>JOINT FIRES</span></div>
            <div class="tac-target" id="tacTargetInfo"></div>
            <div class="tac-fire-grid" id="tacFireGrid"></div>
            <button class="tac-go" id="tacGo" data-action="tac-fire-go" disabled></button>
            <div class="tac-fire-note">卫星 / 歼-20 / 制空清扫链路在敌方电子干扰下受限；炮兵与舰炮不受影响。快捷键 <kbd>7</kbd> <kbd>8</kbd> <kbd>9</kbd> <kbd>0</kbd> 直接呼叫，<kbd>Q</kbd> 呼叫制空清扫（3 秒后抵达并清扫一次空域）。</div>
          </section>
          <section class="tac-box">
            <div class="tac-box-head"><b>小队指挥与条令</b><span>SQUAD CMD · DOCTRINE</span></div>
            <div id="tacOrders"></div>
          </section>
          <section class="tac-box tac-roster-box">
            <div class="tac-box-head"><b>小队编成</b><span id="tacRosterHead"></span></div>
            <div class="tac-roster" id="tacRoster"></div>
          </section>
        </aside>
      </div>
      <div class="tac-foot"><div class="tac-legend"><span><i style="background:var(--amber)"></i>你 / 扇区</span><span><i style="background:var(--cyan)"></i>AI 队友 / 友军基地</span><span><i style="background:#ff6757"></i>已标记敌军 / 敌据点</span><span><i style="background:#ffc24a;border-radius:0"></i>当前目标</span><span><i style="background:#b9a4ff"></i>Boss</span><span style="color:var(--dim)">再按 Tab 关闭并重新锁定指针</span></div><button class="btn btn-primary btn-sm" data-action="close-tactical">返回战斗 <span class="btn-sub">TAB</span></button></div>
    </div>`;
    showOverlay('tactical', html);
    state.tacNextRefresh = 0;
    requestAnimationFrame(() => { refreshTacticalDOM(); drawTactical(); });
  }
  function openTactical() {
    if (G.mode !== 'playing' || !G.player || G.player.dead) return false;
    if (BP.JointOps) BP.JointOps.ensureTarget();
    G.mode = 'tactical'; G.timeScale = 0.15; Input.clear(); setScope(false);
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { } }
    const rt = document.getElementById('radio'); if (rt) rt.style.visibility = 'hidden';
    const tt = document.getElementById('toast'); if (tt) tt.className = 'toast';
    renderTacticalOverlay();
    return true;
  }
  function tryTacFire(kind) {
    if (G.mode !== 'tactical' || !BP.JointOps) return false;
    if (kind) BP.JointOps.lastKind = kind;
    const ok = BP.JointOps.callFromUI(kind || BP.JointOps.lastKind);
    if (!ok) { refreshTacticalDOM(); drawTactical(); }
    return ok;
  }
  function drawTactical() {
    const canvas = document.getElementById('tacCanvas'); if (!canvas) return;
    const dpr = Math.min(1.75, window.devicePixelRatio || 1); const cw = canvas.clientWidth, ch = canvas.clientHeight; if (cw < 10 || ch < 10) return;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    const x = canvas.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, cw, ch);
    const bg = x.createLinearGradient(0, 0, 0, ch); bg.addColorStop(0, '#071116'); bg.addColorStop(1, '#04090c'); x.fillStyle = bg; x.fillRect(0, 0, cw, ch);
    x.strokeStyle = 'rgba(86,220,226,.05)'; x.lineWidth = 1;
    for (let gx = 24; gx < cw; gx += 32) { x.beginPath(); x.moveTo(gx + .5, 0); x.lineTo(gx + .5, ch); x.stroke(); }
    for (let gy = 24; gy < ch; gy += 32) { x.beginPath(); x.moveTo(0, gy + .5); x.lineTo(cw, gy + .5); x.stroke(); }
    const art = buildMapArt(); const pad = 10; const s = Math.min((cw - pad * 2) / MAP_W, (ch - pad * 2) / MAP_H); const ox = (cw - MAP_W * s) / 2, oy = (ch - MAP_H * s) / 2;
    canvas._theaterView = { ox, oy, s, cw, ch }; canvas._tacOx = ox; canvas._tacOy = oy;
    x.drawImage(art, ox, oy, MAP_W * s, MAP_H * s);
    x.strokeStyle = 'rgba(150,200,210,.28)'; x.lineWidth = 1; x.strokeRect(ox + .5, oy + .5, MAP_W * s - 1, MAP_H * s - 1);
    const S = (wx, wz) => { const [mx, my] = W2M(wx, wz); return [ox + mx * s, oy + my * s]; };
    // v0.17: loaded streaming chunks — shows the 96 m chunk grid actually resident in memory
    if (G.world && G.world.chunks) {
      const CS = G.world.chunkSize || 96;
      for (const ch of G.world.chunks.values()) {
        if (!ch.loaded) continue; const [c0x, c0y] = S(ch.cx * CS, ch.cz * CS), [c1x, c1y] = S((ch.cx + 1) * CS, (ch.cz + 1) * CS);
        x.fillStyle = ch.outer ? 'rgba(99,229,234,.075)' : 'rgba(99,229,234,.035)'; x.fillRect(c0x, c0y, c1x - c0x, c1y - c0y);
        x.strokeStyle = ch.outer ? 'rgba(99,229,234,.34)' : 'rgba(99,229,234,.12)'; x.lineWidth = 1; x.strokeRect(c0x + .5, c0y + .5, c1x - c0x - 1, c1y - c0y - 1);
      }
    }
    const p = G.player; if (!p) return;
    // subtle radar sweep
    const sweep = (G.time * .45) % (Math.PI * 2), sc = S(50, 12), R = Math.max(cw, ch) * .62;
    x.fillStyle = 'rgba(86,220,226,.035)'; x.beginPath(); x.moveTo(sc[0], sc[1]); x.arc(sc[0], sc[1], R, sweep - .28, sweep); x.closePath(); x.fill();
    // friendly supply lanes
    x.save(); x.strokeStyle = 'rgba(86,220,226,.35)'; x.setLineDash([5, 5]); x.lineWidth = 1.4;
    const lane = (a, b) => { const [ax, ay] = S(a[0], a[1]), [bx, by] = S(b[0], b[1]); x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); };
    lane([-26.5, 33.5], [52.5, 17]); lane([52.5, 17], [99.5, 72]); x.restore();
    // enemies (same visibility rules as v9)
    for (const e of G.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      const recon = p.operatorId === 'recon' && d <= 22;
      const drone = G.reconT > 0 && d <= 34;
      if (!(e.revealT > G.runTime || recon || drone || e.isBoss || e.elite)) continue;
      const [ex, ey] = S(e.pos.x, e.pos.z); const r = e.isBoss ? 8 : e.isVehicle ? 10 : e.isUCAV ? 7 : e.isKamikaze ? 4 : e.elite ? 6 : 4.2;
      if (e.isVehicle) { x.fillStyle = '#ff9a3c'; x.fillRect(ex - r, ey - r, r * 2, r * 2); x.strokeStyle = 'rgba(255,190,90,.9)'; x.lineWidth = 2; x.strokeRect(ex - r - 5, ey - r - 5, r * 2 + 10, r * 2 + 10); x.fillStyle = '#1a1208'; x.font = 'bold 12px sans-serif'; x.fillText('MBT', ex - 12, ey + 4); continue; }
      if (e.isUCAV || e.isKamikaze) { x.fillStyle = e.isUCAV ? '#ffb86b' : '#ff7a5c'; x.beginPath(); x.moveTo(ex, ey - r); x.lineTo(ex + r, ey + r * 0.8); x.lineTo(ex - r, ey + r * 0.8); x.closePath(); x.fill(); if (e.isUCAV) { x.fillStyle = '#2a1608'; x.font = 'bold 11px sans-serif'; x.fillText('UCAV', ex - 15, ey + 24); } continue; }
      x.save(); x.translate(ex, ey);
      x.fillStyle = e.isBoss ? '#b9a4ff' : e.elite ? '#ffc24a' : '#ff6757'; x.strokeStyle = 'rgba(0,0,0,.75)'; x.lineWidth = 1.4;
      x.beginPath(); x.moveTo(0, -r); x.lineTo(r, 0); x.lineTo(0, r); x.lineTo(-r, 0); x.closePath(); x.fill(); x.stroke();
      if (e.isBoss) { x.strokeStyle = 'rgba(185,164,255,.65)'; x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, r + 6, 0, Math.PI * 2); x.stroke(); }
      x.fillStyle = 'rgba(235,242,244,.8)'; x.font = '9px "DejaVu Sans Mono",monospace'; x.textAlign = 'center'; x.fillText(e.displayName.replace('典狱长 ', ''), 0, -r - 5);
      x.restore();
    }
    // allies
    for (const a of G.allies) {
      if (!a.alive) continue; const [ax, ay] = S(a.pos.x, a.pos.z);
      x.save(); x.translate(ax, ay); x.fillStyle = a.downed ? '#ff8a7a' : '#56dce2'; x.strokeStyle = 'rgba(0,0,0,.75)'; x.lineWidth = 1.4;
      x.beginPath(); x.arc(0, 0, 5, 0, Math.PI * 2); x.fill(); x.stroke(); x.fillStyle = '#e3f6f7'; x.font = '9px "DejaVu Sans Mono",monospace'; x.textAlign = 'center'; x.fillText(a.name, 0, 16); x.restore();
    }
    // player
    const [px, py] = S(p.pos.x, p.pos.z);
    x.save(); x.translate(px, py); x.rotate(-p.yaw);
    x.fillStyle = 'rgba(240,173,47,.14)'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 58, -Math.PI / 2 - .52, -Math.PI / 2 + .52); x.closePath(); x.fill();
    x.fillStyle = '#ffc24a'; x.strokeStyle = '#111'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, -9); x.lineTo(6, 7); x.lineTo(0, 4); x.lineTo(-6, 7); x.closePath(); x.fill(); x.stroke(); x.restore();
    x.fillStyle = '#ffe0a3'; x.font = '700 10px "DejaVu Sans Mono",monospace'; x.textAlign = 'center'; x.fillText('你', px, py + 20);
    // objective marker
    if (G.objectivePos) {
      const [tx, ty] = S(G.objectivePos.x, G.objectivePos.z); const pulse = 1 + Math.sin(G.time * 4) * .18;
      x.save(); x.translate(tx, ty); x.strokeStyle = '#ffc24a'; x.lineWidth = 2.2; x.beginPath(); x.arc(0, 0, 12 * pulse, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#ffc24a'; x.beginPath(); x.moveTo(0, -7); x.lineTo(7, 0); x.lineTo(0, 7); x.lineTo(-7, 0); x.closePath(); x.fill(); x.restore();
      x.strokeStyle = 'rgba(240,173,47,.45)'; x.lineWidth = 1.5; x.setLineDash([8, 6]); x.beginPath(); x.moveTo(px, py); x.lineTo(tx, ty); x.stroke(); x.setLineDash([]);
      x.fillStyle = 'rgba(240,173,47,.9)'; x.font = '700 10px "DejaVu Sans Mono",monospace'; x.textAlign = 'center'; x.fillText('目标', tx, ty - 17);
    }
    drawBaseMarks(x, S, 0.92);
    drawWarfareMapMarks(x, S, 0.92);
    // joint fire designated target + radius
    if (BP.JointOps) {
      const d = BP.JointOps.def(BP.JointOps.lastKind) || BP.JointOps.def('arty'); const tg = BP.JointOps.ensureTarget(); const [gx, gy] = S(tg.x, tg.z);
      const col = d.color || '#f0ad2f'; const rr = d.radius * MAP_SCALE * s; const pulse = 1 + Math.sin(G.time * 5) * .05;
      if (d.id === 'airclear') {
        const left = BP.JointOps.airSweepIn();
        const lbl = left > 0.05 ? `制空清扫 · ${Math.ceil(left)}s 后抵达` : '制空清扫 · 全域空域';
        x.save(); x.font = '700 11px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'; x.textAlign = 'right';
        const mrx = ox + MAP_W * s, tw = x.measureText(lbl).width + 18; const bx = mrx - tw - 10, by = oy + 14;
        x.fillStyle = 'rgba(4,9,11,.92)'; x.fillRect(bx, by, tw, 24); x.strokeStyle = col; x.lineWidth = 1.2; x.strokeRect(bx + .5, by + .5, tw - 1, 23);
        x.fillStyle = col; x.fillText(lbl, mrx - 19, by + 16); x.restore();
      } else {
      x.save(); x.strokeStyle = col; x.fillStyle = col; x.globalAlpha = .18; x.beginPath(); x.arc(gx, gy, rr, 0, Math.PI * 2); x.fill(); x.globalAlpha = .9; x.lineWidth = 1.8; x.setLineDash([7, 5]); x.beginPath(); x.arc(gx, gy, rr * pulse, 0, Math.PI * 2); x.stroke(); x.setLineDash([]);
      x.lineWidth = 2; x.beginPath(); x.moveTo(gx - 12, gy); x.lineTo(gx - 4, gy); x.moveTo(gx + 4, gy); x.lineTo(gx + 12, gy); x.moveTo(gx, gy - 12); x.lineTo(gx, gy - 4); x.moveTo(gx, gy + 4); x.lineTo(gx, gy + 12); x.stroke();
      x.beginPath(); x.arc(gx, gy, 3.4, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.25)'; x.globalAlpha = .6; x.lineWidth = 1.2; x.setLineDash([4, 6]); x.beginPath(); x.moveTo(px, py); x.lineTo(gx, gy); x.stroke(); x.setLineDash([]);
      const lbl = `打击点 · ${d.short}`; x.font = '700 11px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'; x.textAlign = 'center'; const tw = x.measureText(lbl).width + 16;
      x.globalAlpha = .88; x.fillStyle = 'rgba(4,9,11,.92)'; x.fillRect(gx - tw / 2, gy - rr - 22, tw, 19); x.strokeStyle = col; x.lineWidth = 1; x.strokeRect(gx - tw / 2 + .5, gy - rr - 21.5, tw - 1, 18);
      x.fillStyle = col; x.fillText(lbl, gx, gy - rr - 9); x.restore();
      }
    }
    // corner data
    const D = BP.Director; const objTxt = D.stage ? D.stage.title : ''; const pr = D.detail || D.prompt || '';
    x.save(); x.fillStyle = 'rgba(5,10,12,.82)'; x.fillRect(ox + 10, oy + 10, 310, 50); x.strokeStyle = 'rgba(150,190,200,.25)'; x.strokeRect(ox + 10.5, oy + 10.5, 309, 49);
    x.fillStyle = '#f0ad2f'; x.font = '700 9px "DejaVu Sans Mono",monospace'; x.textAlign = 'left'; x.fillText('CURRENT OBJECTIVE', ox + 20, oy + 25);
    x.fillStyle = '#e8f2f3'; x.font = '600 12px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'; x.fillText(objTxt, ox + 20, oy + 41);
    x.fillStyle = '#9fb3b9'; x.font = '10px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'; x.fillText(`${pr}   ${D.progress > 0 ? Math.round(D.progress * 100) + '%' : ''}`, ox + 20, oy + 54);
    x.restore();
    const tt = document.getElementById('tacTime'); if (tt) tt.textContent = fmtTime(G.runTime);
    const to = document.getElementById('tacObj'); if (to) to.textContent = objTxt;
    if (!state.tacNextRefresh || G.time > state.tacNextRefresh) { state.tacNextRefresh = G.time + 0.45; refreshTacticalDOM(); }
  }

  // ==========================================================================
  // COMMAND WHEEL
  // ==========================================================================
  const COMMANDS = [
    { id: 'advance', key: '1', name: '推进', cost: 1, desc: '跟随你向当前目标推进，保持交火距离。', dx: 0, dy: -172 },
    { id: 'hold', key: '2', name: '固守', cost: 1, desc: '留在当前位置，守住当前阵位与掩体。', dx: -232, dy: -108 },
    { id: 'focus', key: '3', name: '集火', cost: 1, desc: '集中攻击你准星所指的目标并优先处理。', dx: 232, dy: -108 },
    { id: 'suppress', key: '4', name: '压制', cost: 1, desc: '对目标区域持续盲射，降低敌方命中与士气。', dx: 232, dy: 108 },
    { id: 'retreat', key: '5', name: '撤退', cost: 1, desc: '脱离接触，回到你身边重新整队。', dx: -232, dy: 108 },
    { id: 'drone', key: '6', name: '无人机打击', cost: 1, desc: '无人机操控手向准星/前方目标发射 3 架巡飞弹（冷却 12 秒）。', dx: 0, dy: 172 },
    { id: 'flank', key: '7', name: '包抄', cost: 1, desc: '各火力组左右拉开（A/C 左翼、B/D 右翼），绕向威胁侧翼并收拢夹击。', dx: -282, dy: 0 },
    { id: 'recon', key: '8', name: '侦察', cost: 1, desc: '放出小队侦察机 8 秒，标记 36 米内敌情并散开队形。', dx: 282, dy: 0 },
    { id: 'smoke', key: '9', name: '烟雾掩护', cost: 2, desc: '向队伍前方 17 米投掷 3 枚烟幕弹，形成 13 秒烟幕走廊。', dx: 0, dy: 0 },
    { id: 'fortify', key: '0', name: '掘壕固守', cost: 1, desc: '全队固守：护甲 +20，12 秒内受到伤害 -25%。', dx: 0, dy: 0 },
    { id: 'decap', key: '-', name: '斩首指令', cost: 2, desc: '锁定 85 米内最高价值目标，全队集火 9 秒且伤害 +25%。', dx: 0, dy: 0 },
    { id: 'ambush', key: '=', name: '设伏待击', cost: 2, desc: '全队隐蔽停火 12 秒；敌军入 19 米圈即触发齐射，伤害 +50% 并压制敌军。', dx: 0, dy: 0 }
  ];
  // v0.17: 12-slot radial ring (clockwise from top) — slim 142px cards fit 12 without overlap
  { const RING = ['advance', 'smoke', 'focus', 'decap', 'recon', 'ambush', 'suppress', 'flank', 'drone', 'fortify', 'retreat', 'hold'];
    COMMANDS.forEach(c => { const k = RING.indexOf(c.id); const a = (k < 0 ? 0 : k) * Math.PI / 6; c.dx = Math.round(288 * Math.sin(a)); c.dy = Math.round(-200 * Math.cos(a)); c.slim = true; }); }
  const CMD_KEYMAP = { Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5', Digit6: '6', Digit7: '7', Digit8: '8', Digit9: '9', Digit0: '0', Minus: '-', Equal: '=' };
  function planControlsHTML() {
    const cur = G.squadPlan || 'standard';
    const cd = G.planCd || 0;
    return `<div class="doc-row" style="flex-direction:column;gap:4px">${(BP.PLANS || []).map(pl => `<button class="doc-btn ${cur === pl.id ? 'active' : ''}" style="flex:0 0 auto;text-align:left;white-space:normal;padding:5px 7px;line-height:1.35" data-action="set-plan" data-plan="${pl.id}" title="${esc(pl.desc)}"><b style="color:${cur === pl.id ? 'var(--amber)' : '#cfe0e3'}">${esc(pl.name)}${pl.cost ? ' · ' + pl.cost + ' CP' : ''}</b><br><span style="font-weight:400;color:var(--muted);font-size:8.5px">${esc(pl.desc)}</span></button>`).join('')}</div><div class="combo-note">${cd > 0.05 ? `计划调整冷却 ${Math.ceil(cd)}s · ` : ''}当前计划：<b style="color:var(--amber)">${esc(((BP.PLANS || []).find(x => x.id === cur) || { name: cur }).name)}</b> · 切换消耗 1 CP，与条令、班组指令叠加。</div>`;
  }
  function teamOrdersHTML() {
    const names = BP.TEAM_NAMES || ['A组', 'B组', 'C组', 'D组'];
    const defs = BP.TEAM_ORDERS || [];
    const size = (G.allies ? G.allies.length + 1 : 10);
    const nTeams = BP.activeTeams ? BP.activeTeams(size) : 2;
    const rows = [];
    for (let t = 0; t < nTeams; t++) {
      const members = (G.allies || []).filter(a => a.team === t);
      const lead = members.find(a => a.slotId && ({ 0: 'leader', 1: 'rifleman2', 2: 'c_leader', 3: 'd_leader' }[t] === a.slotId)) || members[0];
      const cur = (G.teamOrders && G.teamOrders[t]) || 'advance';
      const aliveN = members.filter(a => a.alive && !a.downed).length;
      const btns = defs.map(o => `<button class="doc-btn ${cur === o.id ? 'active' : ''}" data-action="team-order" data-team="${t}" data-cmd="${o.id}" title="${esc(o.desc)}">${esc(o.short)}</button>`).join('');
      rows.push(`<div class="doc-group"><label>${esc(names[t] || ('组' + t))} · ${aliveN}/${members.length} 人${lead ? ' · 组长 ' + esc(lead.callsign || lead.name) : ''} · 当前 <b style="color:${cur === 'advance' ? 'var(--muted)' : 'var(--amber)'}">${esc((defs.find(x => x.id === cur) || { name: cur }).name)}</b></label><div class="doc-row">${btns}</div></div>`);
    }
    return `<div class="doc-groups">${rows.join('')}</div><div class="combo-note">8 种班组指令：推进 / 固守 / 包抄 / 压制 / 集火 / 撤退 / 收拢 / 前哨，1 CP/次，优先于全队指令；选「推进」恢复跟随全队。</div>`;
  }
  function doctrineControlsHTML() {
    const D = BP.ensureDoctrine ? BP.ensureDoctrine() : (G.squadDoctrine || {});
    const rows = [['roe', '交战规则 ROE'], ['formation', '队形 FORMATION'], ['posture', '作战姿态 POSTURE']];
    return `<div class="doc-groups">${rows.map(([key, label]) => `<div class="doc-group"><label>${label}</label><div class="doc-row">${(BP.DOCTRINE_DEFS && BP.DOCTRINE_DEFS[key] || []).map(o => `<button class="doc-btn ${D[key] === o.id ? 'active' : ''}" data-action="set-doctrine" data-key="${key}" data-val="${o.id}" title="${esc(o.desc)}">${esc(o.short || o.name)}</button>`).join('')}</div></div>`).join('')}</div>`;
  }
  function doctrineBriefHTML() {
    const D = G.squadDoctrine || {};
    const nm = (k, v) => { const d = BP.doctrineDef ? BP.doctrineDef(k, v) : null; return d ? d.name : (v || '—'); };
    return `<span>交战规则 <b>${esc(nm('roe', D.roe || 'balanced'))}</b></span> · <span>队形 <b>${esc(nm('formation', D.formation || 'auto'))}</b></span> · <span>姿态 <b>${esc(nm('posture', D.posture || 'balanced'))}</b></span>`;
  }
  function hqDirectiveSideHTML() {
    const d = G.hqDirective;
    if (!d) return `<div class="sf-empty">暂无上级指令 · 等待 OVERSEER</div>`;
    const D = BP.Director;
    const cur = D && D.directiveValue ? Math.min(d.target, Math.max(0, D.directiveValue(d.metric) - d.baseline)) : 0;
    const pct = Math.round((d.done ? 1 : (d.progress || 0)) * 100);
    return `<div class="cmd-directive"><div class="cd-title"><b>${esc(d.title)}</b><em>${d.done ? '已完成' : cur + ' / ' + d.target}</em></div><p>${esc(d.desc)} · 奖励 ${esc(d.reward)}</p><div class="hqd-bar"><i style="width:${pct}%"></i></div></div>`;
  }
  function chainOfCommandHTML() {
    const D = BP.Director;
    const cmdr = G.playerIsLeader ? null : (D && D.getCommander ? D.getCommander() : G.aiLeader);
    const leaderNode = G.playerIsLeader ? '你 · 队长（指挥链顶端）' : (cmdr ? `${cmdr.roleLabel} · ${cmdr.callsign || cmdr.name}` : '队长暂时失联');
    const names = BP.TEAM_NAMES || ['A组', 'B组', 'C组', 'D组'];
    const size = (G.allies ? G.allies.length + 1 : 10);
    const nTeams = BP.activeTeams ? BP.activeTeams(size) : 2;
    const leadBySlot = { 0: 'leader', 1: 'rifleman2', 2: 'c_leader', 3: 'd_leader' };
    const teamLeads = [];
    for (let t = 0; t < nTeams; t++) {
      const ld = (G.allies || []).find(a => a.slotId === leadBySlot[t] && a.alive) || (G.allies || []).find(a => a.team === t && a.roleId === 'leader') || (G.allies || []).find(a => a.team === t);
      teamLeads.push(`<b>${esc(names[t])} ${ld ? esc(ld.callsign || ld.name) : '—'}</b>`);
    }
    const teamLetter = (t) => (names[t] || 'A组').replace('组', '');
    const chips = (G.allies || []).map(a => `<span class="chain-chip ${a.downed ? 'down' : ''}">${teamLetter(a.team)}·${esc(a.callsign || a.name)}<b>${esc(a.persona ? a.persona.traitTag : (a.teamOrder || '待命'))}</b></span>`).join('');
    return `<div class="cmd-chain">
      <div class="chain-row"><em>L0</em><b>OVERSEER 顾岚</b><span>特遣指挥舰 AEGIS-7</span></div>
      <div class="chain-arrow">↓</div>
      <div class="chain-row"><em>L1</em><b>${esc(leaderNode)}</b><span>全队指挥 · 作战计划 / 条令 / 联合火力</span></div>
      <div class="chain-arrow">↓</div>
      <div class="chain-row"><em>L2</em><span>${teamLeads.join('<span> / </span>')}</span><span>班组指令</span></div>
      <div class="chain-sub">${chips}</div>
    </div>`;
  }
  function combosHTML(compact) {
    const p = G.player; const cp = p ? p.cp : 0; const cds = G.squadComboCd || {};
    const btns = (BP.COMBOS || []).map(c => {
      const cd = cds[c.id] || 0; const dis = !G.playerIsLeader || cd > 0 || cp < c.cost;
      return `<button class="combo-btn ${cd > 0 ? 'cooling' : ''} ${cp < c.cost ? 'empty' : ''}" data-action="use-combo" data-combo="${c.id}" ${dis ? 'disabled' : ''} title="${esc(c.desc)}"><b>${esc(c.name)}</b><span>${cd > 0 ? Math.ceil(cd) + 's' : c.cost + ' CP'}</span></button>`;
    }).join('');
    return `<div class="cmd-combo-grid">${btns}</div><div class="combo-note">${G.playerIsLeader ? '队长专属协同战术 · 消耗 2 CP，各自独立冷却。' : '协同战术由队长下令；你可在受令面板查看当前命令。'}</div>`;
  }
  function renderCommandOverlay() {
    const p = G.player; const sup = (p && p.supports) || { drone: 0, smoke: 0, ammo: 0, turret: 0 };
    const droneOp = G.allies.find(a => a.roleId === 'drone');
    const dcd = (BP.Director && BP.Director.droneStrikeCd) || 0;
    const droneNote = !droneOp ? '' : droneOp.downed ? ' [操控手倒地]' : dcd > 0.05 ? ` [冷却 ${Math.ceil(dcd)}s]` : ' [就绪]';
    const cdsNow = G.commandCd || {};
    const cmdBtns = COMMANDS.map(c => {
      const cdNow = c.id === 'drone' ? dcd : (cdsNow[c.id] || 0);
      const extra = c.id === 'drone' ? droneNote : (cdNow > 0.05 ? ` [冷却 ${Math.ceil(cdNow)}s]` : '');
      return `<button class="wheel-btn slim ${c.id === 'advance' ? 'primary' : ''}" style="--x:${c.dx}px;--y:${c.dy}px" data-action="command-issue" data-cmd="${c.id}"><b>${c.name}<em>CP ${c.cost || 1}</em></b><span>${c.desc}${extra}</span><kbd>${c.key}</kbd></button>`;
    }).join('');
    const rosterHtml = G.allies.map(a => `<span class="role-chip ${a.downed ? 'down' : ''}">${esc(a.callsign || a.name)}<b>${esc(a.roleLabel || (a.opDef ? a.opDef.role : '步枪手'))}</b>${a.persona ? `<em style="font-style:normal;color:var(--amber2);margin-left:3px">${esc(a.persona.traitTag)}</em>` : ''}</span>`).join('');
    const supName = { drone: '侦察无人机', smoke: '战术烟雾', ammo: '弹药空投', turret: '哨戒机枪塔' };
    const supBtns = ['drone', 'smoke', 'ammo', 'turret'].map(k => `<button class="cmd-support-btn ${sup[k] > 0 ? '' : 'empty'}" data-action="support-use" data-kind="${k}" ${sup[k] > 0 ? '' : 'disabled'}><b>${supName[k]}</b><em>×${sup[k] || 0}</em></button>`).join('');
    const focus = BP.Director.focusTargetFromAim();
    const html = `<div class="cmd-shell">
      <div class="cmd-head"><div class="kicker">连排指挥 // FIELD COMMAND 3.1</div><h2>下达战术指令 · 12 项全队战术与 8 种班组命令</h2><p><span>12 种全队指令按</span> <b>1–8 / 9 / 0 / - / =</b> <span>或点击下达（1–2 CP/次，新指令带独立冷却）</span><span>；右侧可切换</span> <b>作战计划</b><span>、调整条令、释放协同战术并查看 OVERSEER 指令与完整指挥链；还可按 A/B/C/D 火力组单独下令（含收拢 / 前哨）。</span></p></div>
      <div class="cmd-layout">
        <div class="wheel-wrap">
          <div class="wheel-center"><span>SQUAD CP</span><b>${p ? p.cp : 0}<small> / ${p ? p.maxCp : 7}</small></b><em>12 项指令</em></div>
          ${cmdBtns}
        </div>
        <aside class="cmd-side">
          <div class="cmd-side-box"><div class="csb-head"><b>作战计划</b><span>OPERATION PLAN</span></div>${planControlsHTML()}</div>
          <div class="cmd-side-box"><div class="csb-head"><b>班组指挥</b><span>FIRETEAM ORDERS · 1 CP</span></div>${teamOrdersHTML()}</div>
          <div class="cmd-side-box"><div class="csb-head"><b>指挥条令</b><span>DOCTRINE</span></div>${doctrineControlsHTML()}</div>
          <div class="cmd-side-box"><div class="csb-head"><b>协同战术</b><span>COMBOS · 2 CP</span></div>${combosHTML()}</div>
          <div class="cmd-side-box"><div class="csb-head"><b>上级指令</b><span>OVERSEER FRAGO</span></div>${hqDirectiveSideHTML()}</div>
          <div class="cmd-side-box"><div class="csb-head"><b>指挥链</b><span>CHAIN OF COMMAND</span></div>${chainOfCommandHTML()}</div>
          <div class="cmd-side-box"><div class="csb-head"><b>小队频道</b><span>SQUAD FEED</span></div><div class="squad-feed">${BP.SquadVoice ? BP.SquadVoice.feedHTML(3) : ''}</div></div>
        </aside>
      </div>
      <div class="cmd-roster"><span>小队分工 // ROLES</span>${rosterHtml}</div>
      <div class="cmd-supports"><span>支援资产 // SUPPORT</span>${supBtns}</div>
      <div class="cmd-close">${focus ? `当前准星目标：<b style="color:var(--amber)">${esc(focus.displayName)}</b> · 集火 / 压制 / 包抄将参考该目标 · ` : ''}按 <kbd>X</kbd> 或 <button data-action="close-command">点击关闭</button> 返回战斗（时间流速 0.15×）</div>
    </div>`;
    showOverlay('command', html);
  }
  // v8: squad order panel shown to team members (slots 1-9) instead of the commander wheel
  function renderOrderOverlay() {
    const p = G.player; const D = BP.Director;
    const sp = G.playerSquadDef || (BP.SQUAD_POSITIONS && BP.SQUAD_POSITIONS[G.playerSlot || 0]) || { label: '队员', short: '队员' };
    const spPersona = BP.getPersona ? BP.getPersona(sp.id || sp.slotId) : null;
    const cmdr = D && D.getCommander ? D.getCommander() : G.aiLeader;
    const cmdrPersona = cmdr && cmdr.persona ? cmdr.persona : (cmdr && BP.getPersona ? BP.getPersona(cmdr.slotId) : null);
    const o = G.squadOrder;
    const sup = (p && p.supports) || { drone: 0, smoke: 0, ammo: 0, turret: 0 };
    const supName = { drone: '侦察无人机', smoke: '战术烟雾', ammo: '弹药空投', turret: '哨戒机枪塔' };
    const supBtns = ['drone', 'smoke', 'ammo', 'turret'].map(k => `<button class="cmd-support-btn ${sup[k] > 0 ? '' : 'empty'}" data-action="support-use" data-kind="${k}" ${sup[k] > 0 ? '' : 'disabled'}><b>${supName[k]}</b><em>×${sup[k] || 0}</em></button>`).join('');
    const pct = o && o.active ? Math.round((o.progress || 0) * 100) : 0;
    const orderHtml = (o && o.active)
      ? `<div class="ord-active"><div class="ord-top"><span class="ord-kicker">当前命令 // ACTIVE ORDER</span><b class="ord-time">${Math.ceil(o.timeLeft)}s</b></div><h3>${esc(o.label)}</h3><p>${esc(o.detail || '')}</p><div class="ord-bar"><i style="width:${pct}%"></i></div><div class="ord-foot"><span>执行进度 ${pct}%</span><span>${o.type === 'medic' ? '靠近后按住 F' : o.type === 'drone' ? '按 Z 放飞' : o.type === 'cover' ? '在队长 8 米内停留 4.5 秒' : o.type === 'suppress' ? `已射击 ${Math.min(o.shots || 0, o.needShots || 12)} / ${o.needShots || 12}` : `超时 ${Math.ceil(o.timeLeft)} 秒将计为抗命`}</span></div></div>`
      : `<div class="ord-active idle"><div class="ord-top"><span class="ord-kicker">等待命令 // STANDBY</span><b class="ord-time">—</b></div><h3>${cmdr ? `${esc(cmdr.roleLabel)} · ${esc(cmdr.callsign || cmdr.name)} 正在观察战场…` : '队长暂时失联，保持位置'}</h3><p>下一道命令会自动出现在左上角与无线电中。可先用支援资产或按 Z 使用岗位技能。</p></div>`;
    const roster = G.allies.map(a => `<span class="role-chip ${a.downed ? 'down' : ''}">${esc(a.callsign || a.name)}${a.isCommander ? '<b style="color:var(--amber)">队长</b>' : ''}<b>${esc(a.roleLabel || '队员')}</b>${a.persona ? `<em style="font-style:normal;color:var(--amber2);margin-left:3px">${esc(a.persona.traitTag)}</em>` : ''}</span>`).join('');
    const dep = (G.allies || []).find(a => a.slotId === 'deputy'); const owl = (G.allies || []).find(a => a.slotId === 'rifleman2' || a.team === 1);
    const cName = cmdr ? `${cmdr.roleLabel} · ${cmdr.callsign || cmdr.name}` : '队长';
    const sizeNow = (G.allies ? G.allies.length + 1 : 10); const nTeamNow = BP.activeTeams ? BP.activeTeams(sizeNow) : 2;
    const leadChain = []; const leadIds = ['deputy', 'rifleman2', 'c_leader', 'd_leader'];
    for (let t = 0; t < nTeamNow; t++) { const ld = (G.allies || []).find(a => a.slotId === leadIds[t]) || (G.allies || []).find(a => a.team === t); leadChain.push(`${(BP.TEAM_NAMES || ['A组', 'B组', 'C组', 'D组'])[t]} ${ld ? esc(ld.callsign || ld.name) : '—'}`); }
    const personaLine = `<div class="oc-persona">你的个性：<b>${esc(spPersona ? spPersona.personality + '（' + spPersona.traitTag + '）' : sp.label)}</b>${spPersona ? ' — ' + esc(spPersona.traitDesc) : ''}${cmdrPersona ? ` · 队长 ${esc(cmdrPersona.callsign || '')}：<b>${esc(cmdrPersona.personality)}</b>` : ''} · 当前条令：${doctrineBriefHTML()}</div>`;
    const html = `<div class="cmd-shell order-shell">
      <div class="cmd-head"><div class="kicker">受令面板 // SQUAD ORDER CHAIN</div><h2>接受队长指挥 · ${esc(sp.label)}</h2><p>你不是指挥官：<b style="color:var(--cyan)">${esc(cName)}</b> 会按战场态势用 CPU 实时下令，执行命令可恢复服从度并获得 1 指挥点；超时会扣 12 服从度。每名队员都有个性，会在无线电和频道中回应。</p></div>
      <div class="ord-wrap">${orderHtml}
        <div class="ord-chain"><span>指挥链</span><b>上级 OVERSEER</b><i>→</i><b style="color:var(--amber)">${esc(cName)}</b><i>→</i><b style="color:var(--cyan)">你 · ${esc(sp.name || sp.label)}</b>${dep || owl ? `<i>←</i><span style="font-size:10px;color:var(--dim)">${leadChain.join(' / ')}</span>` : ''}<span class="ord-comp">服从度 <b>${G.compliance != null ? G.compliance : 100}</b> / 100</span>${personaLine}</div>
        <div class="ord-tips"><div><kbd>Z</kbd><b>岗位技能：${esc(sp.short)}</b><span>${esc(sp.desc || '')}</span></div><div><kbd>F</kbd><b>靠近倒地队友按住扶起</b><span>卫生员速度更快；任何岗位都可以救起队友。</span></div><div><kbd>X</kbd><b>打开 / 关闭受令面板</b><span>时间流速 0.15×，不会暂停战斗；每道新命令也会在 HUD 左上角与无线电播报。</span></div></div>
        <div class="tac-feed"><div class="csb-head"><b>小队频道</b><span>SQUAD FEED</span></div><div class="squad-feed">${BP.SquadVoice ? BP.SquadVoice.feedHTML(3) : ''}</div></div>
      </div>
      <div class="cmd-roster"><span>小队分工 // ROLES（含你共 ${G.allies.length + 1} 人）</span>${roster}</div>
      <div class="cmd-supports"><span>支援资产 // SUPPORT</span>${supBtns}</div>
      <div class="cmd-close">按 <kbd>X</kbd> 或 <button data-action="close-command">点击关闭</button> 返回战斗（时间流速 0.15×）</div>
    </div>`;
    showOverlay('command', html);
  }
  function openCommandWheel() {
    if (G.mode !== 'playing' || !G.player || G.player.dead) return false;
    G.mode = 'command'; G.timeScale = 0.15; Input.clear(); setScope(false);
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { } }
    const rt = document.getElementById('radio'); if (rt) rt.style.visibility = 'hidden';
    const tt = document.getElementById('toast'); if (tt) tt.className = 'toast';
    if (G.playerIsLeader) renderCommandOverlay(); else renderOrderOverlay();
    return true;
  }
  function issueCommandFromWheel(cmd) {
    const ok = BP.Director.issueCommand(cmd);
    if (ok) closeTransient('command'); else if (G.playerIsLeader) renderCommandOverlay(); else renderOrderOverlay();
    return ok;
  }
  function useSupportFromWheel(kind) {
    const ok = BP.Director.useSupport(kind);
    if (ok) closeTransient('command'); else renderCommandOverlay();
    return ok;
  }
  function closeTransient(from) {
    if (from && G.mode !== from) return;
    if (G.mode !== 'tactical' && G.mode !== 'command') return;
    G.timeScale = 1; G.mode = 'playing'; hideOverlay(); setScope(false);
    const rt = document.getElementById('radio'); if (rt) rt.style.visibility = '';
    if (BP.requestLock) BP.requestLock();
  }
  function handleEscapeKey() {
    const mode = curOverlayMode();
    if (mode === 'settings') { settingsBack(); return true; }
    if (G.mode === 'tactical') { closeTransient('tactical'); return true; }
    if (G.mode === 'command') { closeTransient('command'); return true; }
    if (G.mode === 'paused') { BP.resumeFromPause && BP.resumeFromPause(); return true; }
    return false;
  }

  // ==========================================================================
  // HUD dynamic parts
  // ==========================================================================
  function uiHitmarker(head, kill) {
    const hm = document.getElementById('hitmarker'); if (!hm) return;
    hm.className = 'show' + (kill ? ' kill' : head ? ' head' : '');
    clearTimeout(state.hmTimer); state.hmTimer = setTimeout(() => { hm.className = ''; }, kill ? 280 : 130);
  }
  function uiDamageFlash(amount) { state.flash = Math.min(1, Math.max(state.flash || 0, 0.22 + amount / 75)); }
  function uiScope(on) { setScope(!!on); }
  function uiKillFeed(name, weapon, head, source) {
    const kf = document.getElementById('killfeed'); if (!kf) return;
    const row = document.createElement('div'); row.className = 'kf-row' + (head ? ' head' : '') + (source === 'ally' ? ' ally' : '');
    if (source === 'ally') row.innerHTML = `<span style="color:var(--cyan)">队友</span><em>${esc(weapon || '')}</em><b>${esc(name)}</b>`;
    else row.innerHTML = `<span style="color:var(--amber)">${source === 'grenade' ? '手雷' : source === 'melee' ? '近战' : '你'}</span><b>${esc(name)}</b><em>${esc(weapon || '')}</em>${head ? '<span class="kf-badge">HEADSHOT</span>' : ''}`;
    kf.prepend(row); while (kf.children.length > 5) kf.removeChild(kf.lastChild);
    setTimeout(() => { if (row.parentNode) row.parentNode.removeChild(row); }, 5200);
  }

  function setupHudStatic() {
    const dd = document.getElementById('damageDirs'); if (dd && !dd.children.length) { for (let i = 0; i < 6; i++) { const t = document.createElement('i'); t.className = 'dmg-tick'; dd.appendChild(t); } }
    const skillRow = document.getElementById('hudSkill'); if (skillRow) { const p = G.player; }
  }

  function drawCompass() {
    const canvas = document.getElementById('compassCanvas'); const p = G.player; if (!canvas || !p) return;
    const x = canvas.getContext('2d'); const W = canvas.width, H = canvas.height; x.clearRect(0, 0, W, H);
    const heading = ((-p.yaw * 180 / Math.PI) % 360 + 360) % 360;
    const spanDeg = 110, pxPerDeg = W / spanDeg, cx = W / 2, baseY = 31;
    // soft backing
    const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(5,10,12,0)'); g.addColorStop(.2, 'rgba(5,10,12,.5)'); g.addColorStop(.8, 'rgba(5,10,12,.5)'); g.addColorStop(1, 'rgba(5,10,12,0)'); x.fillStyle = g; x.fillRect(0, 6, W, 40);
    const card = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    const start = heading - spanDeg / 2, end = heading + spanDeg / 2;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const first = Math.ceil(start / 5) * 5;
    for (let d = first; d <= end; d += 5) {
      const nn = ((d % 360) + 360) % 360; const px = cx + (d - heading) * pxPerDeg; const edge = 1 - Math.pow(Math.abs((d - heading) / (spanDeg / 2)), 6); if (edge < .08) continue;
      const isCard = nn % 45 === 0; const isMajor = nn % 15 === 0;
      if (isCard) {
        x.fillStyle = (nn === 0 || nn === 90 || nn === 180 || nn === 270) ? 'rgba(232,242,244,' + edge + ')' : 'rgba(152,176,184,' + edge + ')';
        x.font = `700 ${(nn % 90 === 0) ? 15 : 11}px "Bahnschrift","DejaVu Sans",sans-serif`; x.fillText(card[nn], px, 26);
        x.strokeStyle = 'rgba(240,173,47,' + (0.75 * edge) + ')'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px, 40); x.lineTo(px, 47); x.stroke();
      } else if (isMajor) {
        x.fillStyle = 'rgba(175,195,202,' + (0.65 * edge) + ')'; x.font = '9px "DejaVu Sans Mono",monospace'; x.fillText(String(nn).padStart(3, '0'), px, 24);
        x.strokeStyle = 'rgba(170,195,200,' + (0.5 * edge) + ')'; x.lineWidth = 1; x.beginPath(); x.moveTo(px, 40); x.lineTo(px, 45); x.stroke();
      } else {
        x.strokeStyle = 'rgba(150,175,182,' + (0.3 * edge) + ')'; x.lineWidth = 1; x.beginPath(); x.moveTo(px, 41); x.lineTo(px, 44); x.stroke();
      }
    }
    // center notch
    x.fillStyle = '#f0ad2f'; x.beginPath(); x.moveTo(cx, 39); x.lineTo(cx - 5, 49); x.lineTo(cx + 5, 49); x.closePath(); x.fill();
    // objective bearing marker
    if (G.objectivePos) {
      const dx = G.objectivePos.x - p.pos.x, dz = G.objectivePos.z - p.pos.z; const bear = ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;
      let delta = ((bear - heading + 540) % 360) - 180; const lim = spanDeg / 2 - 5; let clamped = false; if (delta > lim) { delta = lim; clamped = true; } if (delta < -lim) { delta = -lim; clamped = true; }
      const ox = cx + delta * pxPerDeg;
      x.save(); x.fillStyle = clamped ? 'rgba(240,173,47,.7)' : '#ffc24a'; x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(ox, 3); x.lineTo(ox + 5.5, 11); x.lineTo(ox, 19); x.lineTo(ox - 5.5, 11); x.closePath(); x.fill(); x.stroke();
      const dist = Math.round(Math.hypot(dx, dz)); x.fillStyle = '#ffe2a9'; x.font = '700 8px "DejaVu Sans Mono",monospace'; x.fillText(dist + 'm', ox, clamped ? 27 : 15); x.restore();
    }
    setText('hudHeading', String(Math.round(heading)).padStart(3, '0') + '°');
  }

  function enemyMiniVisible(e, p) {
    if (!e.alive) return false;
    if (e.revealT > G.runTime || e.isBoss) return true;
    const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
    if (p.operatorId === 'recon' && d <= 22) return true;
    if (G.reconT > 0 && d <= 32) return true;
    return false;
  }

  // v7: dynamic battlefield markers (supply crates, intel documents, jammer trailer, mortar warning circles)
  function drawBaseMarks(x, M, unit) {
    if (!BP.BASE_DEFS || !BP.Bases) return;
    for (const b of BP.BASE_DEFS) {
      const own = BP.Bases.ownerOf ? BP.Bases.ownerOf(b.id) : (b.owner || 'enemy'); const fr = own === 'friendly';
      const pos = M(b.x, b.z), bx = pos[0], by = pos[1]; const col = fr ? '#56dce2' : '#ff6656'; const r = Math.max(4.4, (b.r || 5) * unit * 1.25);
      x.save();
      x.strokeStyle = col; x.globalAlpha = .85; x.lineWidth = 1.3; x.beginPath(); x.arc(bx, by, r, 0, Math.PI * 2); x.stroke();
      x.fillStyle = fr ? 'rgba(86,220,226,.16)' : 'rgba(255,102,86,.14)'; x.fill();
      x.globalAlpha = 1; x.fillStyle = col; x.beginPath();
      x.moveTo(bx, by - r * .62); x.lineTo(bx + r * .58, by - r * .08); x.lineTo(bx, by + r * .46); x.lineTo(bx - r * .58, by - r * .08); x.closePath(); x.fill();
      x.font = '700 8px "DejaVu Sans Mono",monospace'; x.textAlign = 'center'; x.fillText(b.code, bx, by - r - 2.6);
      x.restore();
    }
    x.textAlign = 'left';
  }
  function drawWarfareMapMarks(x, S, unit) {
    const W = BP.Warfare; if (!W || !W.active) return;
    for (const c of W.crates) {
      if (c.opened) continue; const [mx, my] = S(c.x, c.z); const r = 5.2 * unit;
      x.save(); x.translate(mx, my); x.rotate(Math.PI / 4); x.fillStyle = '#f0ad2f'; x.strokeStyle = '#1a1208'; x.lineWidth = 1.4 * unit; x.fillRect(-r, -r, r * 2, r * 2); x.strokeRect(-r, -r, r * 2, r * 2); x.restore();
      x.fillStyle = '#1a1208'; x.font = `900 ${Math.round(8 * unit + 1)}px "DejaVu Sans Mono",monospace`; x.textAlign = 'center'; x.fillText('+', mx, my + 2.5 * unit);
    }
    for (const it of W.intels) {
      if (it.taken) continue; const [mx, my] = S(it.x, it.z); const r = 4.6 * unit;
      x.save(); x.translate(mx, my); x.rotate(Math.PI / 4); x.strokeStyle = '#63e5ea'; x.lineWidth = 1.6 * unit; x.strokeRect(-r, -r, r * 2, r * 2); x.restore();
      x.fillStyle = '#63e5ea'; x.fillRect(mx - 1.6 * unit, my - 1.6 * unit, 3.2 * unit, 3.2 * unit);
    }
    const jam = G.world && G.world.jammer;
    if (jam && W.jamActive) {
      const [mx, my] = S(jam.mesh.position.x, jam.mesh.position.z); const r = 6.4 * unit; const pulse = 1 + Math.sin(G.time * 7) * 0.25;
      x.save(); x.strokeStyle = '#ff5a4a'; x.fillStyle = '#ff5a4a'; x.lineWidth = 1.8 * unit;
      x.beginPath(); x.arc(mx, my, r * pulse, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.moveTo(mx, my - r * 0.65); x.lineTo(mx + r * 0.6, my + r * 0.5); x.lineTo(mx - r * 0.6, my + r * 0.5); x.closePath(); x.fill();
      x.strokeStyle = 'rgba(255,90,74,.7)'; x.lineWidth = 1.2 * unit; x.beginPath(); x.arc(mx, my, r * 1.75 * pulse, -0.9, 0.9); x.stroke();
      x.beginPath(); x.arc(mx, my, r * 2.5 * pulse, -0.8, 0.8); x.stroke();
      x.restore();
      x.fillStyle = '#ff8b7c'; x.font = `700 ${Math.round(9 * unit + 1)}px "DejaVu Sans Mono",monospace`; x.textAlign = 'center'; x.fillText('干扰站', mx, my - r * 2.7);
    }
    for (const m of W.mortars) {
      const [mx, my] = S(m.x, m.z); const rr = 4.0 * MAP_SCALE * (unit > 0.8 ? 1 : 0.72);
      x.save(); x.strokeStyle = 'rgba(255,74,58,.85)'; x.fillStyle = 'rgba(255,74,58,.14)'; x.lineWidth = 1.8 * unit; x.beginPath(); x.arc(mx, my, rr, 0, Math.PI * 2); x.fill(); x.stroke(); x.restore();
    }
  }
  function drawMinimap() {
    // v0.17: local-view tactical radar (2.35 px/m, ~94 m across) centered on the player.
    // The 600×540 m world art is cropped via drawImage source-rect — cheap and crisp at any map size.
    const canvas = document.getElementById('minimap'); const p = G.player; if (!canvas || !p) return;
    const S = 220, x = canvas.getContext('2d'); x.clearRect(0, 0, S, S);
    x.fillStyle = '#061115'; x.fillRect(0, 0, S, S);
    const art = buildMapArt(); const ZOOM = (p.vehicleRef && p.vehicleRef.type === 'jet') ? 0.9 : (p.vehicleRef ? 1.3 : 2.35);
    const halfM = (S / 2 - 2) / ZOOM;
    const artSX = (p.pos.x - halfM - MAP_X0) * MAP_SCALE, artSY = (p.pos.z - halfM - MAP_Z0) * MAP_SCALE;
    const srcPx = halfM * 2 * MAP_SCALE;
    x.save(); x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); x.clip();
    x.drawImage(art, artSX, artSY, srcPx, srcPx, 0, 0, S, S);
    // subtle sweep — cheap wedge/line instead of per-frame conic gradient
    const sweep = (G.time * .55) % (Math.PI * 2), cx = S / 2, cy = S / 2, R = S * .52;
    x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, sweep - 0.3, sweep); x.closePath(); x.fillStyle = 'rgba(86,220,226,.055)'; x.fill();
    x.strokeStyle = 'rgba(86,220,226,.3)'; x.lineWidth = 1; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R); x.stroke();
    const M = (wx, wz) => [cx + (wx - p.pos.x) * ZOOM, cy + (wz - p.pos.z) * ZOOM];
    // objective (clamped to rim as a direction diamond when outside local view)
    if (G.objectivePos) {
      let [tx, ty] = M(G.objectivePos.x, G.objectivePos.z); const dx = tx - cx, dy = ty - cy, dl = Math.hypot(dx, dy), rim = S / 2 - 13;
      if (dl > rim) { tx = cx + dx / dl * rim; ty = cy + dy / dl * rim; }
      const pulse = 1 + Math.sin(G.time * 4.5) * .18;
      x.save(); x.translate(tx, ty); x.strokeStyle = '#ffc24a'; x.lineWidth = 1.8; x.beginPath(); x.arc(0, 0, 7 * pulse, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#ffc24a'; x.beginPath(); x.moveTo(0, -4.5); x.lineTo(4.5, 0); x.lineTo(0, 4.5); x.lineTo(-4.5, 0); x.closePath(); x.fill(); x.restore();
    }
    drawBaseMarks(x, M, 0.92);
    drawWarfareMapMarks(x, M, 0.92);
    // enemies
    for (const e of G.enemies) {
      if (!enemyMiniVisible(e, p)) continue; const [ex, ey] = M(e.pos.x, e.pos.z); const r = e.isBoss ? 5 : e.isVehicle ? 5.8 : e.isUCAV ? 4 : e.isKamikaze ? 2.6 : e.elite ? 4 : 3;
      if (e.isVehicle) { x.fillStyle = '#ff9a3c'; x.fillRect(ex - r, ey - r, r * 2, r * 2); x.strokeStyle = 'rgba(255,190,90,.85)'; x.lineWidth = 1.2; x.strokeRect(ex - r - 3, ey - r - 3, r * 2 + 6, r * 2 + 6); }
      else if (e.isHeli || e.isJet) { x.fillStyle = '#ff8a4a'; x.beginPath(); x.moveTo(ex, ey - r - 0.6); x.lineTo(ex + r + 0.8, ey + r); x.lineTo(ex - r - 0.8, ey + r); x.closePath(); x.fill(); }
      else if (e.isBoat) { x.fillStyle = '#ff9a52'; x.beginPath(); x.moveTo(ex - r - 1.4, ey); x.lineTo(ex + r + 1.4, ey); x.lineTo(ex + r * 0.5, ey + r + 0.6); x.lineTo(ex - r * 0.5, ey + r + 0.6); x.closePath(); x.fill(); }
      else if (e.isUCAV || e.isKamikaze) { x.fillStyle = e.isUCAV ? '#ffb86b' : '#ff7a5c'; x.beginPath(); x.moveTo(ex, ey - r); x.lineTo(ex + r, ey + r); x.lineTo(ex - r, ey + r); x.closePath(); x.fill(); }
      else { x.fillStyle = e.isBoss ? '#b9a4ff' : e.elite ? '#ffc24a' : '#ff6656'; x.beginPath(); x.arc(ex, ey, r, 0, Math.PI * 2); x.fill(); }
      if (e.isBoss) { x.strokeStyle = 'rgba(185,164,255,.7)'; x.lineWidth = 1.2; x.beginPath(); x.arc(ex, ey, r + 4, 0, Math.PI * 2); x.stroke(); }
    }
    // allies
    for (const a of G.allies) { if (!a.alive) continue; const [ax, ay] = M(a.pos.x, a.pos.z); x.fillStyle = a.downed ? '#ff8a7a' : '#56dce2'; x.strokeStyle = 'rgba(0,0,0,.75)'; x.lineWidth = 1; x.beginPath(); x.arc(ax, ay, 3.4, 0, Math.PI * 2); x.fill(); x.stroke(); }
    // friendly vehicles (tank / heli / boat / jet) markers
    for (const v of (G.vehicles || [])) {
      if (!v.alive) continue; const [vx, vy] = M(v.pos.x, v.pos.z);
      x.save(); x.strokeStyle = '#7de8ff'; x.fillStyle = 'rgba(125,232,255,.28)'; x.lineWidth = 1.4;
      if (v.type === 'heli' || v.type === 'jet') { x.beginPath(); x.moveTo(vx, vy - 4.8); x.lineTo(vx + 4.8, vy); x.lineTo(vx, vy + 4.8); x.lineTo(vx - 4.8, vy); x.closePath(); x.fill(); x.stroke(); }
      else if (v.type === 'boat') { x.beginPath(); x.moveTo(vx - 4.6, vy); x.lineTo(vx + 4.6, vy); x.lineTo(vx + 2, vy + 3.6); x.lineTo(vx - 2, vy + 3.6); x.closePath(); x.fill(); x.stroke(); }
      else { x.fillRect(vx - 3.6, vy - 3.6, 7.2, 7.2); x.strokeRect(vx - 3.6, vy - 3.6, 7.2, 7.2); }
      x.restore();
    }
    // outer island discovery pips (visible locally)
    for (const oi of (BP.OUTER_ISLANDS || [])) {
      const [ix, iy] = M(oi.x, oi.z); if (Math.hypot(ix - cx, iy - cy) > S / 2 - 12) continue;
      const known = G.world && G.world.discovered && G.world.discovered[oi.id];
      x.save(); x.strokeStyle = known ? '#8ddf9a' : 'rgba(240,173,47,.65)'; x.fillStyle = known ? 'rgba(141,223,154,.22)' : 'rgba(240,173,47,.12)';
      x.lineWidth = 1.4; x.beginPath(); x.arc(ix, iy, 8, 0, Math.PI * 2); x.fill(); x.stroke();
      x.fillStyle = known ? '#8ddf9a' : '#f0ad2f'; x.font = '700 9px "DejaVu Sans Mono",monospace'; x.textAlign = 'center'; x.fillText(oi.zone, ix, iy + 3); x.restore();
    }
    // player arrow + view cone (always centered in local-view radar)
    x.save(); x.translate(cx, cy); x.rotate(-p.yaw);
    const cg = x.createRadialGradient(0, 0, 2, 0, 0, 40); cg.addColorStop(0, 'rgba(240,173,47,.35)'); cg.addColorStop(1, 'rgba(240,173,47,0)');
    x.fillStyle = cg; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 40, -Math.PI / 2 - .55, -Math.PI / 2 + .55); x.closePath(); x.fill();
    x.fillStyle = '#ffc24a'; x.strokeStyle = '#0a1012'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, -6.6); x.lineTo(4.6, 5.4); x.lineTo(0, 2.7); x.lineTo(-4.6, 5.4); x.closePath(); x.fill(); x.stroke(); x.restore();
    x.restore();
    // ring border + local scale ticks
    x.strokeStyle = 'rgba(150,192,202,.25)'; x.lineWidth = 1; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); x.stroke();
    x.fillStyle = 'rgba(180,215,222,.55)'; x.font = '700 9px "DejaVu Sans Mono",monospace'; x.textAlign = 'left';
    const barM = 20, barPx = barM * ZOOM; x.fillRect(14, S - 40, barPx, 2.5); x.fillRect(14, S - 43, 1.5, 8); x.fillRect(14 + barPx, S - 43, 1.5, 8); x.fillText(barM + 'm', 14 + barPx + 5, S - 36);
  }

  function updateHUD(dt) {
    try { const h0 = document.getElementById('hud'); if (h0) { const pj0 = BP.G && BP.G.player && BP.G.player.vehicleRef; h0.classList.toggle('jet-hud', !!(pj0 && pj0.type === 'jet')); } } catch (e) { }
    const p = G.player; if (!p) return;
    const D = BP.Director; const s = settings(); const m = G.missionDef;
    // mission + objective
    if (m) { setText('hudMissionCode', 'OP-' + m.num); setText('hudMissionName', m.name); }
    const st = D.stage;
    setText('hudObjTitle', st ? st.title : '等待任务数据');
    setText('hudObjDetail', D.detail || '');
    setText('hudPrompt', D.prompt || '');
    setText('hudFrago', G.frago || '');
    toggleClass(el('fragoTicker'), 'show', !!(G.frago && D.stageActive && G.mode === 'playing'));
    setBar('hudObjBar', (D.stageDelay > 0 ? 100 : (D.progress || 0) * 100));
    // vitals
    const hp = Math.max(0, Math.round(p.hp)); setText('hudHpText', hp); setBar('hudHpBar', p.hp / p.maxHp * 100);
    toggleClass(document.querySelector('.vitals'), 'low', p.hp < 38);
    setText('hudOperatorName', p.opDef ? p.opDef.name.split(' / ')[0] : '干员'); setText('hudOperatorRole', p.opDef ? p.opDef.role : '');
    setText('hudArmorVal', Math.round(Math.max(0, p.armor))); setText('hudStims', p.stims);
    const segs = el('hudArmorSegs'); if (segs) { const v = Math.max(0, p.armor) / 25; for (let i = 0; i < 4; i++) { const c = segs.children[i]; if (!c) continue; c.className = v >= i + 1 ? 'on' : (v > i + 0.02 ? 'part' : ''); } }
    // v0.12 姿态 / 伤情 / 威信
    const stEl = el('hudStance');
    if (stEl) {
      const mode = p.swimming ? 'swim' : p.prone ? 'prone' : p.crouched ? 'crouch' : 'stand';
      const label = p.swimming ? (p.submerged ? `潜泳 ${Math.round(p.oxygen)}% · 深 ${p.depth.toFixed(1)}m` : `游泳 ${Math.round(p.oxygen)}%`) : p.prone ? '卧倒' : p.crouched ? '蹲伏' : p.sprinting ? '冲刺' : '站立';
      if (state.stanceLabel !== label) { state.stanceLabel = label; stEl.innerHTML = `<b>B</b> ${label}`; }
      if (state.stanceMode !== mode) { state.stanceMode = mode; stEl.className = `status-chip stance ${mode}`; }
    }
    const injEl = el('hudInjury');
    if (injEl) {
      const label = ['状态 完好', '轻伤 · 减速', '重伤 · 流血中', '濒危 · 立即止血'][p.injury || 0];
      const cls = p.injury >= 3 ? 'bad' : p.injury >= 1 ? 'warn' : '';
      if (state.injLabel !== label) { state.injLabel = label; injEl.textContent = label; }
      if (state.injCls !== cls) { state.injCls = cls; injEl.className = `status-chip injury ${cls}`; }
    }
    // v0.15 潜泳蓝色水下图调（纯 CSS 叠层，零 GPU 后处理开销）
    let uwTint = document.getElementById('uwTint');
    if (p.submerged && !p.dead) {
      if (!uwTint) { uwTint = document.createElement('div'); uwTint.id = 'uwTint'; document.body.appendChild(uwTint); }
      if (uwTint.style.display !== 'block') uwTint.style.display = 'block';
      uwTint.style.opacity = '1';
    } else if (uwTint && uwTint.style.display !== 'none') { uwTint.style.display = 'none'; }
    const auEl = el('hudAuthority');
    if (auEl) { const a = Math.round(G.authority != null ? G.authority : 70); if (state.authV !== a) { state.authV = a; auEl.textContent = a; auEl.style.color = a < 35 ? '#ff8a76' : ''; } }
    // weapon
    const w = p.weapon; const sw = p.slotWeapon || w; const ws = sw.s || w.s;
    const reloading = w.state === 'reloading' || (p.isSwitching && p.weapons[p.switchState.to] && p.weapons[p.switchState.to].state === 'reloading');
    setText('hudWeaponClass', ws.cls); setText('hudWeaponName', ws.name); setText('hudWeaponCode', ws.code);
    setText('hudFireMode', ws.auto ? '全自动' : ws.pump ? '泵动' : ws.bolt ? '栓动' : '半自动');
    setText('hudAmmo', reloading && p.isSwitching ? '—' : (w.ammo === 0 && w.state === 'reloading' ? '0' : w.ammo));
    setText('hudReserve', w.reserve);
    const ammoEl = el('hudAmmo'); if (ammoEl) { toggleClass(ammoEl, 'low', w.ammo > 0 && w.ammo <= Math.max(2, Math.ceil(ws.mag * .25))); toggleClass(ammoEl, 'empty', w.ammo <= 0); }
    let wstate = '';
    if (p.swimming && p.submerged && !(ws.underwater)) wstate = '潜泳中 · 仅水下武器（QBS-06）可击发 · Space 上浮';
    else if (p.swimming && wstate !== '' && false) wstate = '';
    else if (p.isSwitching) wstate = '切换武器…';
    else if (w.state === 'reloading') wstate = w.reloadEmpty ? '空仓换弹…' : '换弹中…';
    else if (w.state === 'inspecting') wstate = '检视武器';
    else if (w.ammo <= 0 && w.reserve <= 0) wstate = '弹药耗尽 · 呼叫弹药空投';
    else if (w.ammo <= 0 && w.reserve > 0) wstate = '按 R 换弹';
    else if (w.ammo <= Math.max(2, Math.ceil(ws.mag * .25)) && w.reserve > 0) wstate = '弹药偏低 · R 换弹';
    else if (p.healing > 0) wstate = '使用刺激剂…';
    else if (p.sprinting) wstate = '冲刺';
    setText('hudWeaponState', wstate);
    setText('slotPrimaryName', p.weapons.primary.s.short || p.weapons.primary.s.name);
    if (p.weapons.primary2) setText('slotPrimary2Name', p.weapons.primary2.s.short || p.weapons.primary2.s.name);
    toggleClass(el('slotPrimary'), 'active', p.current === 'primary' && !p.isSwitching);
    toggleClass(el('slotPrimary2'), 'active', p.current === 'primary2' && !p.isSwitching);
    toggleClass(el('slotSidearm'), 'active', p.current === 'sidearm' && !p.isSwitching);
    // reload hint
    const rh = el('reloadHint');
    if (rh) {
      const showRh = w.state === 'reloading' && !p.isSwitching && !p.dead;
      toggleClass(rh, 'hidden', !showRh);
      if (showRh) { setText('reloadHintText', (w.reloadEmpty ? '空仓换弹' : '换弹中') + ' · ' + Math.round(clamp(w.t / Math.max(.01, w.dur), 0, 1) * 100) + '%'); const bar = el('reloadHintBar'); if (bar) bar.style.transform = `scaleX(${clamp(w.t / Math.max(.01, w.dur), 0, 1)})`; }
    }
    // crosshair
    const ch = el('crosshair');
    if (ch) {
      const gap = clamp(5 + p.currentSpreadDeg() * 5.2, 4, 48); if (ch.style.getPropertyValue('--gap') !== gap.toFixed(1) + 'px') ch.style.setProperty('--gap', gap.toFixed(1) + 'px');
      toggleClass(ch, 'ads', p.adsT > 0.62 || p.dead); toggleClass(ch, 'reloading', w.state === 'reloading' && !p.isSwitching);
    }
    if (p.adsT > 0.62 && !(w.s.scope && p.adsT > 0.75)) { /* red dot / holo ADS keeps crosshair hidden; weapon model carries optic */ }
    // utility
    setHTML('hudGrenade', `<kbd>G</kbd><span>破片手雷</span><b>×${p.grenades}</b>`);
    const skillName = p.opDef ? p.opDef.skillName : '技能';
    setText('hudSkillName', skillName);
    const cd = Math.max(0, p.skillCd);
    setText('hudSkillState', p.skillBuffT > 0 ? '增益中' : cd <= 0.05 ? '就绪' : cd.toFixed(0) + 's');
    const sk = el('hudSkill'); if (sk) { toggleClass(sk, 'cooling', cd > 0.05 && p.skillBuffT <= 0); toggleClass(sk, 'ready', cd <= 0.05 || p.skillBuffT > 0); }
    const skb = el('hudSkillBar'); if (skb) skb.style.transform = `scaleX(${clamp(1 - cd / Math.max(1, p.skillMax), 0, 1)})`;
    // cp + supports
    let pips = ''; for (let i = 0; i < p.maxCp; i++) pips += `<i class="cp-pip ${i < p.cp ? 'on' : ''}"></i>`;
    setHTML('hudCpPips', pips);
    const sup = p.supports || {}; const supNames = { drone: '无人机', smoke: '烟雾', ammo: '空投', turret: '机枪塔' };
    setHTML('hudSupports', ['drone', 'smoke', 'ammo', 'turret'].map(k => `<span class="sup-chip ${sup[k] > 0 ? '' : 'empty'}">${supNames[k]} <b>×${sup[k] || 0}</b></span>`).join(''));
    // v8 order chain HUD card (left)
    const soc = el('squadOrder'); const spDef = G.playerSquadDef || (BP.SQUAD_POSITIONS && BP.SQUAD_POSITIONS[G.playerSlot || 0]);
    if (soc) {
      toggleClass(soc, 'hidden', false); toggleClass(soc, 'leader', !!G.playerIsLeader); toggleClass(soc, 'urgent', !!(G.squadOrder && G.squadOrder.active && G.squadOrder.timeLeft < 6));
      if (G.playerIsLeader) {
        setText('soKicker', '指挥链 // SQUAD COMMANDER');
        setText('soTitle', `你是指挥官${spDef ? ' · ' + spDef.name : ''}`);
        setText('soDetail', '按 X 下达 12 种全队指令 / 8 种班组指令、5 种计划与 3 项条令 · Z「稳住射击」');
        const t = el('soTimer'); if (t) t.textContent = '';
        setBar('soBar', 100); setText('soMeta', `队员 ${G.allies.length} 人听令 · 服从度 ${G.compliance != null ? G.compliance : 100} · 按 X 指挥`);
      } else {
        const so = G.squadOrder; const cmdr = BP.Director && BP.Director.getCommander ? BP.Director.getCommander() : G.aiLeader;
        setText('soKicker', `队长命令 // ${cmdr ? cmdr.roleLabel : 'SQUAD ORDER'}`);
        if (so && so.active) {
          setText('soTitle', so.label);
          const extra = so.type === 'suppress' ? `（${Math.min(so.shots || 0, so.needShots || 12)}/${so.needShots || 12} 发）` : so.type === 'focus' && so.target && so.target.alive ? `（目标血量 ${Math.max(0, Math.round(so.target.hp / so.target.maxHp * 100))}%）` : '';
          setText('soDetail', `${so.detail || ''}${extra}`);
          const t = el('soTimer'); if (t) t.textContent = Math.ceil(so.timeLeft) + 's';
          setBar('soBar', (so.progress || 0) * 100);
        } else {
          setText('soTitle', '等待队长下一道命令…'); setText('soDetail', '保持队形，留意无线电与 HUD 提示');
          const t = el('soTimer'); if (t) t.textContent = '—'; setBar('soBar', 0);
        }
        setText('soMeta', `服从度 ${G.compliance != null ? G.compliance : 100} · 你的岗位：${spDef ? spDef.label : '队员'} · X 受令面板 / Z 技能`);
      }
    }
    const cmdHintEl = el('hudCmdHint');
    if (cmdHintEl) {
      let want = G.playerIsLeader ? '<kbd>X</kbd> 指挥轮 · 12 指令' : '<kbd>X</kbd> 受令面板';
      if (G.fortifyT > 0) want += ` · <b style="color:var(--cyan)">掘壕 ${Math.ceil(G.fortifyT)}s</b>`;
      if (G.decapT > 0 && G.decapTarget) want += ` · <b style="color:var(--amber)">斩首 ${Math.ceil(G.decapT)}s</b>`;
      if (G.ambush && G.ambush.armed) want += G.ambush.triggered ? ' · <b style="color:#ffb05a">伏击交火</b>' : ` · <b style="color:var(--amber)">设伏 ${Math.ceil(G.ambush.t)}s</b>`;
      if (state.cmdHint !== want) { state.cmdHint = want; cmdHintEl.innerHTML = want; }
    }
    if (!state.hudTelT || G.time >= state.hudTelT) {
      state.hudTelT = G.time + 0.9;
      if (BP.Theater) { const th = BP.Theater.metrics(); setText('hsAir', '空优 ' + th.air + '%'); setText('hsSea', '制海 ' + th.sea + '%'); setText('hsLand', '陆控 ' + th.land + '%'); }
      if (BP.WorldChunks) { const cs = BP.WorldChunks.stats(); setText('hsChunks', `区块 ${cs.loaded}/${cs.total}`); }
      setText('hudCicText', (BP.Theater ? BP.Theater.currentFeed(1) : '联合战区链路已建立') + (BP.Battlefield && BP.Battlefield.hudLine ? ' · ' + BP.Battlefield.hudLine() : ''));
      const hd = el('hqDirective'), hdD = G.hqDirective;
      if (hd) {
        const showHd = !!(hdD && D.stageActive && G.mode === 'playing');
        toggleClass(hd, 'hidden', !showHd);
        if (showHd) {
          const cur = D.directiveValue ? Math.min(hdD.target, Math.max(0, D.directiveValue(hdD.metric) - hdD.baseline)) : 0;
          setText('hqdTitle', hdD.title); setText('hqdDesc', hdD.desc + ' · 奖励 ' + hdD.reward);
          setText('hqdPct', hdD.done ? '完成' : cur + '/' + hdD.target);
          setBar('hqdBar', (hdD.done ? 1 : (hdD.progress || 0)) * 100);
          toggleClass(hd, 'done', !!hdD.done);
        }
      }
    }
    // squad
    const sqn = G.allies.length + 1; setText('hudSquadTitle', sqn >= 18 ? `战斗群 · 18 人 · ${G.playerSquadDef ? G.playerSquadDef.short : '队长'} · A/B/C/D` : sqn >= 14 ? `加强分队 · 14 人 · ${G.playerSquadDef ? G.playerSquadDef.short : '队长'} · A/B/C` : `特种小队 · 10 人 · ${G.playerSquadDef ? G.playerSquadDef.short : '队长'}`);
    // v6 perf: cache row DOM refs & skip unchanged writes (was 27 querySelectors + 18 writes per frame)
    if (!state.allyRows) state.allyRows = Array.from(document.querySelectorAll('#allyList .ally-row')).map(row => ({
      row, nameEl: row.querySelector('.ally-name'), cmdEl: row.querySelector('.ally-cmd'), barEl: row.querySelector('.ally-bar b'), last: { n: '', c: '', b: '', show: null, pt: '' }
    }));
    const allyRows = state.allyRows;
    for (let i = 0; i < allyRows.length; i++) {
      const R = allyRows[i], a = G.allies[i], L = R.last;
      if (!a) { if (L.show !== false) { R.row.style.display = 'none'; L.show = false; } continue; }
      if (L.show !== true) { R.row.style.display = ''; L.show = true; }
      toggleClass(R.row, 'down', a.downed);
      const SHORT_ROLE = { leader: '组长', heavy: '重武器', at: '反装甲', drone: '无人机', medic: '卫生员', marksman: '精确', breacher: '爆破', rifleman: '步枪' };
      const nm = a.name + ' · ' + (SHORT_ROLE[a.roleId] || a.roleLabel || (a.opDef ? a.opDef.role : ''));
      if (L.n !== nm) { L.n = nm; if (R.nameEl) R.nameEl.textContent = nm; }
      const pt = a.persona ? `${a.persona.personality}（${a.persona.traitTag}）· ${a.persona.traitName}：${a.persona.traitDesc}` : '';
      if (L.pt !== pt) { L.pt = pt; R.row.title = pt; }
      const cm = a.downed ? '倒地 ' + Math.ceil(a.downT) + 's' : a.displayState;
      if (L.c !== cm) { L.c = cm; if (R.cmdEl) R.cmdEl.textContent = cm; }
      const bw = clamp(a.hp / a.maxHp * 100, 0, 100).toFixed(0) + '%';
      if (L.b !== bw) { L.b = bw; if (R.barEl) R.barEl.style.width = bw; }
    }
    // boss
    const boss = G.boss; const bb = el('bossBar');
    if (bb) {
      const showBoss = !!(boss && boss.alive);
      toggleClass(bb, 'hidden', !showBoss);
      if (state.bossShown !== showBoss) { state.bossShown = showBoss; const app = document.getElementById('app'); if (app) app.classList.toggle('boss-active', showBoss); }
      if (showBoss) {
        setBar('bossHpBar', boss.hp / boss.maxHp * 100); setText('bossHpText', `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`);
        setText('bossName', boss.displayName || '典狱长 WARDEN-09'); setText('bossPhase', boss.phase === 2 ? '阶段 II · 过载协议' : '阶段 I · 重装压制');
        setText('bossHint', boss.phase === 2 ? '过载：注意 7.6m 冲击波 · 保持距离并瞄准核心' : '重机枪压制 · 寻找掩体，瞄准核心');
      }
    }
    // damage / suppress / low health overlays
    state.flash = Math.max(0, (state.flash || 0) - dt * 2.4);
    const low = p.hp < 40 ? (1 - p.hp / 40) * 0.55 : 0; const dv = el('damageVignette');
    if (dv) { const v = clamp(Math.max(low, state.flash) + (p.dead ? .4 : 0), 0, 1).toFixed(3); if (state.lastVig !== v) { state.lastVig = v; dv.style.opacity = v; } }
    const sv = el('suppressVignette');
    if (sv) { const v = clamp(p.suppressed / 2.2, 0, .9).toFixed(3); if (state.lastSup !== v) { state.lastSup = v; sv.style.opacity = v; } }
    if (!state.dmgTicks) state.dmgTicks = Array.from(document.querySelectorAll('#damageDirs .dmg-tick'));
    const ticks = state.dmgTicks;
    for (let i = 0; i < ticks.length; i++) {
      const d = p.damageDirs[i], tk = ticks[i];
      const op = d ? clamp(d.t / 1.7, 0, 1).toFixed(2) : '0', tr = d ? `rotate(${d.ang}rad)` : '';
      if (tk._op !== op) { tk._op = op; tk.style.opacity = op; }
      if (d && tk._tr !== tr) { tk._tr = tr; tk.style.transform = tr; }
    }
    const cm = el('centerMsg'); if (cm) { const showCm = p.dead && G.mode !== 'results'; toggleClass(cm, 'hidden', !showCm); if (showCm) { setText('centerMsg', '行动小队失去联系… 正在整理战报'); } }
    // minimap info
    setText('miniRoute', (G.selectedInsertion ? G.selectedInsertion.route + ' · ' + G.selectedInsertion.name : 'PORT AZURE'));
    let enemyAlive = 0; for (const e of G.enemies) if (e.alive) enemyAlive++;
    setText('miniThreat', '威胁 ' + (prog().threat || 0) + ' · 敌 ' + enemyAlive);
    setText('hudFps', s.showFps && G.fpsAvg ? Math.round(G.fpsAvg) + ' FPS' : '');
    if (m) { const zone = nearestSector(p.pos); setText('miniSector', zone); }
    // canvases: split throttles — compass ~17 Hz, minimap ~9 Hz (force redraw on first frame / screen change)
    state.mapAcc = (state.mapAcc || 0) + Math.max(0, dt || 0);
    state.compAcc = (state.compAcc || 0) + Math.max(0, dt || 0);
    const forceMap = state.lastMapMode !== G.mode || !state.mapInit;
    if (forceMap) { state.mapAcc = 0; state.compAcc = 0; state.mapInit = true; state.lastMapMode = G.mode; drawMinimap(); drawCompass(); }
    else {
      if (state.compAcc >= 0.06) { state.compAcc = 0; drawCompass(); }
      if (state.mapAcc >= 0.11) { state.mapAcc = 0; drawMinimap(); }
    }
  }
  function nearestSector(pos) {
    if (pos.x > 66) {
      const I = BP.ISLAND;
      if (I) {
        if (Math.hypot(pos.x - I.pad.x, pos.z - I.pad.z) < 10) return '雨林停机坪 · PAD';
        if (Math.hypot(pos.x - I.lz.x, pos.z - I.lz.z) < 11) return '丛林 LZ · JUNGLE';
        if (Math.hypot(pos.x - I.outpost.x, pos.z - I.outpost.z) < 11) return '东岸前哨 · OUTPOST';
        if (Math.hypot(pos.x - I.landing.x, pos.z - I.landing.z) < 10) return '抢滩滩头 · BEACH';
        if (BP.onLand && BP.onLand(pos.x, pos.z)) return '丛林岛 · JUNGLE';
      }
      return '港外水道 · ROADSTEAD';
    }
    if (pos.x > 48) return '东栈桥 · PIER';
    if (pos.x < -20 && pos.z < 10) return '西仓库 · WEST';
    if (pos.x > 12 && pos.z > 16) return pos.z > 28 ? '停机坪 · PAD' : '指挥站 · CMD';
    if (pos.x > 12 && pos.z < 12) return '集装箱区 · STACK';
    return '中央堆场 · YARD';
  }

  // ==========================================================================
  // Actions
  // ==========================================================================
  function settingsBack() {
    const rt = G.settingsReturn || 'menu';
    if (rt === 'pause') { if (G.mode === 'paused') { BP.setHudVisible(true); renderPause('pause'); } else if (BP.resumeFromPause) BP.resumeFromPause(); else renderPause('pause'); }
    else if (rt === 'hub') renderHub(G.hubTab || 'map');
    else renderMenu();
  }
  function currentViewRerender() {
    if (G.mode === 'deploy') renderDeploy(G.deployMission);
    else if (G.mode === 'hub') renderHub(G.hubTab);
  }

  function onAction(action, ds) {
    switch (action) {
      case 'enter-hub': renderHub(ds.tab || 'map'); break;
      case 'goto-deploy': renderDeploy(ds.mission || (BP.getCampaignState ? BP.getCampaignState().nextMissionId : G.hubMission) || prog().lastMission); break;
      case 'back-menu': G.deployMission = null; renderMenu(); break;
      case 'hub-tab': renderHub(ds.tab); break;
      case 'hub-mission': BP.toast('任务与地图由战役导演自动指派，无需手动选择', 'info', 1600); break;
      case 'hub-intel': G.intelMission = ds.mission; renderHub('intel'); break;
      case 'intel-select': G.intelMission = ds.mission; G.hubMission = ds.mission; renderHub('intel'); break;
      case 'hub-weapon': BP.setPrimary(ds.weapon); syncShowGun(); renderHub('armory'); break;
      case 'toggle-att': {
        const lo = BP.getLoadout(); const slot = ds.slot, att = ds.att || null;
        if (att && lo.atts[slot] === att) BP.setAttachment(slot, null); else BP.setAttachment(slot, att);
        syncShowGun(); if (G.mode === 'deploy' || G.mode === 'hub') currentViewRerender();
        break;
      }
      case 'att-locked': { BP.toast('该配件尚未解锁 · 查看后勤挑战', 'warn', 1800); break; }
      case 'apply-preset': BP.applyPreset(ds.preset); syncShowGun(); if (G.mode === 'deploy' || G.mode === 'hub') currentViewRerender(); break;
      case 'select-op': {
        const ok = BP.selectOperator(ds.op); if (ok) { syncShowGun(); if (ds.from === 'deploy') renderDeploy(G.deployMission); else renderHub(G.hubTab); }
        break;
      }
      case 'select-slot': BP.setPlayerSlot(parseInt(ds.slot, 10) || 0); AudioSys.ui(); renderDeploy(G.deployMission); break;
      case 'deploy-insertion': BP.toast('插入路线由战役导演按进度与评分自动指派', 'info', 1600); break;
      case 'launch-patrol': if (BP.launchPatrol) BP.launchPatrol(); break;
      case 'deploy-back': renderHub('map'); break;
      case 'deploy-weapon': BP.setPrimary(ds.weapon); syncShowGun(); renderDeploy(G.deployMission); break;
      case 'deploy-weapon2': if (BP.setPrimary2) BP.setPrimary2(ds.weapon); AudioSys.ui(); renderDeploy(G.deployMission); break;
      case 'toggle-support': BP.toggleSupport(ds.kind); renderDeploy(G.deployMission); break;
      case 'toggle-veteran': BP.toggleVeteran(); AudioSys.ui(); renderDeploy(G.deployMission); break;
      case 'toggle-squad': { const cur = (prog().squadSize || 10); const nxt = BP.nextSquadSize ? BP.nextSquadSize(cur) : 10; BP.setSquadSize(nxt); AudioSys.ui(); BP.toast(`小队编制 → ${nxt} 人${nxt >= 18 ? '战斗群（17 名 AI 队友）' : nxt >= 14 ? '加强分队（13 名 AI 队友）' : '特种小队（9 名 AI 队友）'}`, 'good', 2000); renderDeploy(G.deployMission); break; }
      case 'launch-mission': if (BP.launchFromDeploy) BP.launchFromDeploy(); break;
      case 'upgrade-budget': if (BP.upgradeBudget()) { /* re-render hub logistics */ } renderHub('logistics'); break;
      case 'resume': if (BP.resumeFromPause) BP.resumeFromPause(); break;
      case 'pause-restart': if (BP.restartMission) BP.restartMission(); break;
      case 'quit-hub': if (BP.quitToHub) BP.quitToHub(); break;
      case 'quit-menu': if (BP.quitToMenu) BP.quitToMenu(); break;
      case 'open-settings': renderSettings(ds.return || 'menu', 'controls'); break;
      case 'settings-tab': renderSettings(G.settingsReturn, ds.tab); break;
      case 'settings-back': settingsBack(); break;
      case 'reset-settings': {
        const s = G.save.settings; Object.assign(s, BP.DEFAULT_SETTINGS); BP.saveNow(); applySettings(); renderSettings(G.settingsReturn, G.settingsTab); BP.toast('设置已恢复默认', 'info', 1500); break;
      }
      case 'close-tactical': closeTransient('tactical'); break;
      case 'tac-fire-select': if (BP.JointOps) { BP.JointOps.lastKind = ds.kind; BP.JointOps.ensureTarget(); refreshTacticalDOM(); drawTactical(); } break;
      case 'tac-fire-go': tryTacFire(ds.kind || (BP.JointOps && BP.JointOps.lastKind)); break;
      case 'tac-order': { const ok = BP.Director.issueCommand(ds.cmd); if (ok) { refreshTacticalDOM(); drawTactical(); } break; }
      case 'set-doctrine': {
        const ok = BP.Director.setDoctrine(ds.key, ds.val);
        if (ok) { if (G.mode === 'tactical') { refreshTacticalDOM(); drawTactical(); } else if (G.mode === 'command') { if (G.playerIsLeader) renderCommandOverlay(); else renderOrderOverlay(); } }
        break;
      }
      case 'use-combo': {
        const ok = BP.Director.useCombo(ds.combo);
        if (ok) { if (G.mode === 'tactical') { refreshTacticalDOM(); drawTactical(); } else if (G.mode === 'command') renderCommandOverlay(); }
        break;
      }
      case 'close-command': closeTransient('command'); break;
      case 'command-issue': issueCommandFromWheel(ds.cmd); break;
      case 'team-order': {
        const ok = BP.Director.issueTeamCommand(parseInt(ds.team, 10) || 0, ds.cmd);
        if (ok) { if (G.mode === 'tactical') { refreshTacticalDOM(); drawTactical(); } else if (G.mode === 'command' && G.playerIsLeader) renderCommandOverlay(); }
        break;
      }
      case 'set-plan': {
        const ok = BP.Director.setPlan(ds.plan);
        if (ok) { if (G.mode === 'tactical') { refreshTacticalDOM(); drawTactical(); } else if (G.mode === 'command' && G.playerIsLeader) renderCommandOverlay(); }
        break;
      }
      case 'support-use': useSupportFromWheel(ds.kind); break;
      case 'results-continue': G.hubMission = ds.mission; if (BP.continueFromResults) BP.continueFromResults(); else renderHub('map'); break;
      case 'results-patrol': if (BP.launchPatrol) BP.launchPatrol(); break;
      case 'results-hub': renderHub('map'); break;
      case 'results-retry': if (BP.retryMission) BP.retryMission(); break;
      case 'airwar-select': case 'airwar-research': case 'airwar-repair': case 'airwar-start': case 'airwar-again': case 'airwar-campaign-start': case 'airwar-campaign-next': case 'airwar-hub': case 'airwar-menu': case 'airwar-finish':
        if (BP.airwarAction && BP.airwarAction(action, ds)) break; return false;
      case 'save-export': case 'save-copy': case 'save-import-text': case 'save-import-file': case 'save-restore-backup': case 'save-export-download-legacy':
        if (BP.saveAction && BP.saveAction(action, ds)) break; return false;
      default: return false;
    }
    return true;
  }

  function bindEvents() {
    state.overlay.addEventListener('click', e => {
      const t = e.target.closest('[data-action]'); if (!t) return;
      if (t.disabled) return;
      const action = t.dataset.action;
      uiSound(action === 'launch-mission' || action === 'enter-hub' || action === 'resume' || action === 'results-continue' || action === 'results-retry' || action === 'close-tactical');
      onAction(action, t.dataset);
    });
    state.overlay.addEventListener('click', e => {
      if (G.mode !== 'tactical' || !BP.JointOps) return;
      const cv = e.target.closest && e.target.closest('#tacCanvas'); if (!cv) return;
      const w = BP.JointOps.mapClickToWorld(cv, e.clientX, e.clientY); if (!w) return;
      BP.JointOps.setTarget(w.x, w.z); uiSound(false); refreshTacticalDOM(); drawTactical();
    });
    state.overlay.addEventListener('input', e => { if (e.target.matches('[data-setting]') && e.target.type === 'range') onSettingInput(e.target); });
    state.overlay.addEventListener('change', e => { if (e.target.matches('[data-setting]')) onSettingInput(e.target); });
    // Prevent right-click context menu anywhere in game overlays
    window.addEventListener('contextmenu', e => e.preventDefault());
    // command wheel hotkeys: 1-8, 9, 0, -, = (tactical keeps 1-6 for orders, 7-0 for joint fires)
    window.addEventListener('keydown', e => {
      if (G.mode === 'command' && CMD_KEYMAP[e.code]) {
        e.preventDefault(); const key = CMD_KEYMAP[e.code]; const c = COMMANDS.find(x => x.key === key);
        if (c) issueCommandFromWheel(c.id);
      }
      if (G.mode === 'tactical' && /^Digit[0-9]$/.test(e.code)) {
        e.preventDefault(); const n = e.code.slice(-1);
        if (n >= '1' && n <= '6') { if (G.playerIsLeader) { const c = COMMANDS.find(x => x.key === n); if (c && BP.Director.issueCommand(c.id)) { refreshTacticalDOM(); drawTactical(); } } }
        else { const kind = n === '7' ? 'sat' : n === '8' ? 'arty' : n === '9' ? 'air' : 'naval'; tryTacFire(kind); }
      }
      if (G.mode === 'tactical' && e.code === 'KeyQ') { e.preventDefault(); tryTacFire('airclear'); }
    });
  }

  // ==========================================================================
  // Init & exports
  // ==========================================================================
  function initUI() {
    state.overlay = document.getElementById('overlay'); state.hud = document.getElementById('hud');
    setupHudStatic(); applySettings(); bindEvents();
    // populate damage ticks
  }
  BP.initUI = initUI; BP.renderMenu = renderMenu; BP.renderHub = renderHub; BP.renderDeploy = renderDeploy; BP.renderPause = renderPause; BP.showOverlay = showOverlay;
  BP.renderSettings = renderSettings; BP.applySettings = applySettings; BP.showResults = showResults;
  BP.openTactical = openTactical; BP.openCommandWheel = openCommandWheel; BP.closeTransient = closeTransient; BP.handleEscapeKey = handleEscapeKey;
  BP.drawTactical = drawTactical; BP.updateHUD = updateHUD; BP.hideOverlay = hideOverlay; BP.curOverlayMode = curOverlayMode;
  BP.uiHitmarker = uiHitmarker; BP.uiDamageFlash = uiDamageFlash; BP.uiScope = uiScope; BP.uiKillFeed = uiKillFeed;
  BP.setHudVisible = setHudVisible; BP.buildMapArt = buildMapArt; BP.drawMinimap = drawMinimap; BP.drawCompass = drawCompass;
  BP.renderTacticalOverlay = renderTacticalOverlay; BP.renderCommandOverlay = renderCommandOverlay; BP._drawMinimap = drawMinimap; BP._drawCompass = drawCompass;
  BP.syncShowGun = syncShowGun;
})();