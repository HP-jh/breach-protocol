/* ==========================================================================
   09_main.js  Boot, pointer lock, input loop, QA / debug hooks
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { G, Input, clamp, THREE } = BP;
  const $ = BP.$;
  let AS = null;

  const DBG = { errors: [], booted: false };
  window.__BP = DBG;

  const view = { lockGrace: 0, ratio: 0, appliedRatio: 0, ratioT: 0, last: 0, failing: false, fatalShown: false };

  function recordError(err) {
    const msg = String(err && err.stack ? err.stack : err);
    DBG.errors.push(msg); G.lastError = msg;
    try { console.error('[BP]', err); } catch (e) { }
  }
  window.addEventListener('error', e => { recordError(e.error || e.message || 'window error'); });
  window.addEventListener('unhandledrejection', e => { recordError(e.reason || 'unhandled rejection'); });

  function settings() { return G.settings || BP.DEFAULT_SETTINGS; }
  function isOverlayOpen() { const m = BP.curOverlayMode ? BP.curOverlayMode() : 'none'; return !!m && m !== 'none' && m !== 'boot'; }

  function showLockPrompt(on) {
    const el = document.getElementById('lockPrompt'); if (!el) return;
    el.classList.toggle('hidden', !on);
  }
  function showFatal(err) {
    if (view.fatalShown) return; view.fatalShown = true;
    const fe = document.getElementById('fatalError'); if (!fe) return;
    fe.classList.remove('hidden');
    fe.textContent = 'BREACH PROTOCOL // BOOT / RUNTIME ERROR\n\n' + String(err && err.stack ? err.stack : err) + '\n\n控制台与 window.__BP.errors 包含更多信息。';
  }
  function fail(err) {
    view.failing = true; recordError(err); showFatal(err);
    try { BP.toast && BP.toast('运行错误：' + String(err && err.message ? err.message : err), 'danger', 5000); } catch (e) { }
  }

  // ==========================================================================
  // Pointer lock lifecycle
  // ==========================================================================
  function requestLock() {
    if (G.qaBypassLock) { return; }
    if (!G.canvas) return;
    G.lockWanted = true; view.lockGrace = performance.now() + 1400;
    try {
      const p = G.canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => { onLockError(); });
    } catch (e) { onLockError(); }
  }
  function exitLock() {
    G.lockWanted = false; Input.locked = false;
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { } }
  }
  function enterReacquire() {
    if (G.mode !== 'playing' || G.qaBypassLock) return;
    G.mode = 'reacquire'; G.timeScale = 1; Input.clear(); BP.uiScope && BP.uiScope(false);
    showLockPrompt(true);
  }
  function onLockChange() {
    const locked = document.pointerLockElement === G.canvas;
    Input.locked = locked;
    if (locked) {
      showLockPrompt(false);
      if (G.mode === 'reacquire') { G.mode = 'playing'; G.timeScale = 1; Input.clear(); showLockPrompt(false); }
    } else {
      if (G.qaBypassLock) return;
      if (G.mode === 'playing') {
        if (performance.now() > view.lockGrace) openPause('lock'); else enterReacquire();
      } else if (G.mode === 'reacquire') {
        showLockPrompt(true);
      }
    }
  }
  function onLockError() {
    if (G.qaBypassLock) return;
    if (G.mode === 'playing' || G.mode === 'reacquire') { Input.locked = false; enterReacquire(); }
  }

  function openPause(reason) {
    if (G.mode !== 'playing' && G.mode !== 'reacquire') return false;
    G.pausedFrom = G.mode; G.mode = 'paused'; G.timeScale = 1; Input.clear();
    showLockPrompt(false); BP.uiScope && BP.uiScope(false);
    exitLock();
    BP.setHudVisible(true);
    BP.renderPause(reason || 'lock');
    return true;
  }
  function startPlaying() {
    G.mode = 'playing'; G.timeScale = 1; G.pausedFrom = null;
    if (BP.JointOps && BP.JointOps.resetForMission) BP.JointOps.resetForMission();
    view.lockGrace = performance.now() + 1500; view.ratioT = 0; view.warmT = 1.2;
    Input.clear();
    showLockPrompt(false); BP.uiScope && BP.uiScope(false);
    const kf = document.getElementById('killfeed'); if (kf) kf.innerHTML = '';
    const dl = document.getElementById('dmgLayer'); if (dl) dl.innerHTML = '';
    const t = document.getElementById('toast'); if (t) t.className = 'toast';
    const rd = document.getElementById('radio'); if (rd) rd.classList.remove('show');
    BP.hideOverlay(); BP.setHudVisible(true);
    if ((settings().quality || 'auto') === 'auto') { view.ratio = Math.min(window.devicePixelRatio || 1, 0.66); view.warmT = 1.2; }
    try {
      setTimeout(() => {
        if (G.mode === 'playing' && G.player && !G.player.dead && !(G.stats && G.stats._cicIntro)) {
          if (G.stats) G.stats._cicIntro = true;
          BP.radio('AEGIS-7 CIC', '联合指挥链路已接通。按 Tab 打开联合作战指挥台：选点后呼叫卫星侦察、155mm 炮兵营、歼-20 空袭或舰炮支援。', 4200);
        }
      }, 1600);
    } catch (e) { }
  }
  function launchFromDeploy() {
    const missionId = G.deployMission || G.mission || (G.save && G.save.progress.lastMission) || 'silent';
    const ins = G.deployInsertion || 0;
    try { if (AS) { AS.init(); AS.resume(); } } catch (e) { }
    let res;
    try { res = BP.prepareMission(missionId, ins); } catch (e) { recordError(e); BP.toast('部署失败：' + (e.message || e), 'danger', 3200); return false; }
    if (!res || !res.ok) { BP.toast((res && res.reason) || '无法部署', 'danger', 2400); return false; }
    startPlaying(); requestLock();
    return true;
  }
  function startExisting(missionId, ins) {
    try { if (AS) { AS.init(); AS.resume(); } } catch (e) { }
    let res;
    try { res = BP.prepareMission(missionId, ins || 0); } catch (e) { recordError(e); BP.toast('部署失败：' + (e.message || e), 'danger', 3200); return false; }
    if (!res || !res.ok) { BP.toast((res && res.reason) || '无法部署', 'danger', 2400); return false; }
    startPlaying(); requestLock(); return true;
  }
  function launchPatrol(insIdx) {
    try { if (AS) { AS.init(); AS.resume(); } } catch (e) { }
    const idx = insIdx != null ? (insIdx | 0) : 0;
    let res;
    try { res = BP.prepareMission('patrol', idx, { auto: true }); } catch (e) { recordError(e); BP.toast('开放战区部署失败：' + (e.message || e), 'danger', 3200); return false; }
    if (!res || !res.ok) { BP.toast((res && res.reason) || '无法进入开放战区', 'danger', 2400); return false; }
    G.deployMission = 'patrol'; G.deployInsertion = idx;
    startPlaying(); requestLock(); return true;
  }
  function restartMission() { return startExisting(G.mission, G.insertion || 0); }
  function retryMission() { if (G.mission) { G.deployMission = G.mission; return startExisting(G.mission, G.insertion || 0); } return false; }
  function resumeFromPause() {
    if (G.mode !== 'paused') return false;
    if (!G.player || !G.missionDef) { BP.renderHub('map'); return false; }
    G.mode = 'playing'; G.timeScale = 1; G.pausedFrom = null; Input.clear(); showLockPrompt(false);
    BP.hideOverlay(); BP.setHudVisible(true); view.lockGrace = performance.now() + 1500;
    requestLock(); return true;
  }
  function leaveMission() {
    exitLock(); showLockPrompt(false); Input.clear(); G.timeScale = 1;
    if (BP.AirWar && BP.AirWar.active) { try { BP.AirWar.abort(); } catch (e) { recordError(e); } }
    G.airWarActive = false; G.airWar = false;
    BP.uiScope && BP.uiScope(false); BP.setHudVisible(false);
    try { BP.Director.reset(); } catch (e) { recordError(e); }
    if (BP.JointOps && BP.JointOps.resetForMission) BP.JointOps.resetForMission();
    G.result = null; G.boss = null; G.objectivePos = null; G.runTime = 0;
  }
  function quitToHub() { leaveMission(); G.mode = 'hub'; BP.renderHub('map'); }
  function quitToMenu() { leaveMission(); G.mode = 'menu'; BP.renderMenu(); }

  // ==========================================================================
  // Input listeners
  // ==========================================================================
  function bindInput() {
    const lp = document.getElementById('lockPrompt');
    if (lp) lp.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      try { if (AS) { AS.init(); AS.resume(); } } catch (er) { }
      requestLock();
    });

    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('pointerlockerror', onLockError);

    window.addEventListener('keydown', e => {
      const code = e.code;
      if (G.mode === 'requisition') {
        if (code === 'Escape') { e.preventDefault(); BP.Warfare && BP.Warfare.closeRequisition(); return; }
        if (!e.repeat && /^(Digit|Numpad)[1-3]$/.test(code)) { e.preventDefault(); BP.Warfare && BP.Warfare.choose(parseInt(code.slice(-1), 10) - 1); return; }
        if (code === 'Tab' || code === 'KeyX' || code === 'Space') e.preventDefault();
        return;
      }
      if (code === 'Tab') {
        if (G.mode === 'playing') { e.preventDefault(); BP.openTactical && BP.openTactical(); return; }
        if (G.mode === 'tactical') { e.preventDefault(); BP.closeTransient && BP.closeTransient('tactical'); return; }
        if (isOverlayOpen()) e.preventDefault();
        return;
      }
      if (code === 'Escape') {
        if (G.mode === 'reacquire') { openPause('esc'); e.preventDefault(); return; }
        if (G.mode === 'playing') { openPause('esc'); e.preventDefault(); return; }
        if (BP.handleEscapeKey && BP.handleEscapeKey()) { e.preventDefault(); }
        return;
      }
      if (code === 'KeyX' && !e.repeat) {
        // v0.23: in pure air-combat a jet uses X for the wingman swarm salvo; ground command wheel stays on X for infantry/vehicles.
        const pvX = G.player && G.player.vehicleRef;
        const airJetX = !!(G.airWarActive && pvX && pvX.type === 'jet');
        if (!airJetX) {
          if (G.mode === 'playing') { e.preventDefault(); BP.openCommandWheel && BP.openCommandWheel(); return; }
          if (G.mode === 'command') { e.preventDefault(); BP.closeTransient && BP.closeTransient('command'); return; }
        }
      }
      if (G.mode === 'playing' && (Input.locked || G.qaBypassLock)) {
        if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault();
        if (!e.repeat) Input.justKeys.add(code);
        Input.keys.add(code);
      }
    });
    window.addEventListener('keyup', e => { Input.keys.delete(e.code); });

    window.addEventListener('mousedown', e => {
      if (isOverlayOpen()) return; // settings/pause/tactical/command overlays own their clicks
      if (G.mode !== 'playing') return;
      if (!(Input.locked || G.qaBypassLock)) return;
      if (e.button === 0) { Input.mouseDown = true; Input.firePressed = true; }
      else if (e.button === 2) {
        const s = settings();
        if (s.adsToggle) { Input.adsDown = !Input.adsDown; Input.adsPressed = Input.adsDown; }
        else { Input.adsDown = true; Input.adsPressed = true; }
      }
      e.preventDefault();
    });
    window.addEventListener('mouseup', e => {
      if (e.button === 0) Input.mouseDown = false;
      if (e.button === 2) { if (!settings().adsToggle) Input.adsDown = false; }
    });
    window.addEventListener('mousemove', e => {
      if (G.mode === 'playing' && Input.locked) { Input.mouseDX += e.movementX || 0; Input.mouseDY += e.movementY || 0; }
    });
    window.addEventListener('wheel', e => {
      if (isOverlayOpen()) return;
      if (G.mode === 'playing' && (Input.locked || G.qaBypassLock)) { Input.wheel += e.deltaY > 0 ? 1 : -1; e.preventDefault(); }
    }, { passive: false });
    window.addEventListener('blur', () => {
      if (G.qaBypassLock) return;
      if (G.mode === 'playing') openPause('blur');
    });
  }

  // ==========================================================================
  // Rendering + loop
  // ==========================================================================
  function applyLook() {
    const p = G.player; if (!p || p.dead) return;
    const s = settings(); const sens = (s.sensitivity || 1) * 0.0022;
    const v = p.vehicleRef;
    if (v && v.type === 'jet') {
      const A = v.aircraft || (BP.AIRCRAFT ? BP.AIRCRAFT.j20 : null); if (!A) return;
      if (v.airState === 'ground' || v.airState === 'rollout' || v.airState === 'landing') {
        // on the ground / under ILS the nose-wheel steering and autopilot own yaw; mouse only trims pitch
        p.yaw -= Input.mouseDX * sens * 0.12;
        p.pitch = clamp(p.pitch - Input.mouseDY * sens * (s.invertY ? -1 : 1) * 0.35, -0.08, 0.55);
        return;
      }
      // gun bursts temporarily degrade aiming precision; fixed stability table limits pitch authority
      const k = 1 + clamp(v.stabPenalty || 0, 0, 1) * 0.75;
      p.yaw -= Input.mouseDX * sens * k;
      p.pitch -= Input.mouseDY * sens * k * (s.invertY ? -1 : 1);
      p.pitch = clamp(p.pitch, -A.pitchLimit, A.pitchLimit);
      return;
    }
    p.yaw -= Input.mouseDX * sens;
    p.pitch -= Input.mouseDY * sens * (s.invertY ? -1 : 1);
    p.pitch = clamp(p.pitch, -1.45, 1.45);
  }
  function ensureAspect(cam) {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (cam && Math.abs(cam.aspect - aspect) > 0.0005) { cam.aspect = aspect; cam.updateProjectionMatrix(); }
  }
  function renderWorld() {
    if (!G.renderer || !G.world || !G.camera) return;
    ensureAspect(G.camera);
    if (BP.Theater && BP.Theater.hideAmbient) BP.Theater.hideAmbient();
    G.sceneKind = 'world';
    if (G.world.sky) { G.world.sky.position.copy(G.camera.position); if (G.world.stars) G.world.stars.position.copy(G.camera.position); }
    G.renderer.render(G.world.scene, G.camera);
  }
  function renderCinematic() {
    if (!G.renderer || !G.world || !BP.Theater || !BP.Theater._amb) return;
    G.sceneKind = 'cinematic';
    BP.Theater.renderAmbient();
  }
  function renderShow() {
    if (!G.renderer || !G.showScene || !G.showCamera) return;
    ensureAspect(G.showCamera);
    G.sceneKind = 'show';
    G.renderer.render(G.showScene, G.showCamera);
  }
  function updatePixelRatio(dt) {
    if (!G.renderer) return;
    const q = settings().quality || 'auto'; const dpr = window.devicePixelRatio || 1;
    if (q === 'auto') {
      const inGame = G.mode === 'playing' || G.mode === 'tactical' || G.mode === 'command';
      if (inGame) {
        // v6 perf: start at 0.66x so 1080p / 1200p integrated GPUs hold a steady frame-rate from the first firefight.
        if (!view.ratio) view.ratio = Math.min(dpr, 0.66);
        if (view.warmT > 0) { view.warmT -= dt; view.ratioT = 0; }
        view.ratioT += dt;
        if (view.warmT <= 0 && view.ratioT > 0.65) {
          view.ratioT = 0; const fps = G.fpsAvg || 60;
          if (fps < 50) { view.goodT = 0; view.ratio = Math.max(0.40, view.ratio - (fps < 36 ? 0.2 : 0.12)); }
          else if (fps > 57) { view.goodT = (view.goodT || 0) + 1; if (view.goodT >= 4) { view.goodT = 0; view.ratio = Math.min(Math.min(dpr, 1.0), view.ratio + 0.04); } }
          else view.goodT = 0;
        }
      } else { view.ratio = Math.min(dpr, 1.25); view.goodT = 0; }
    } else {
      const cap = { high: 1.5, balanced: 1.0, low: 0.85 }[q] || 1.25;
      view.ratio = Math.min(dpr, cap);
    }
    const r = clamp(view.ratio || 1, 0.40, 2);
    G.pixelRatio = r;
    if (Math.abs(r - view.appliedRatio) > 0.005) {
      view.appliedRatio = r;
      G.renderer.setPixelRatio(r);
      G.renderer.setSize(window.innerWidth, window.innerHeight, false);
    }
    // Adaptive light budget: at low render scale on weak GPUs drop the two
    // decorative far point lights (keeps key/rim + weapon light). Zero gameplay effect.
    // v6 perf: decorative lights only on explicit high quality; the extra viewmodel fill light follows suit
    if (G.world && G.world.extraLights) {
      const extras = q === 'high' && r >= 0.85;
      for (const l of G.world.extraLights) if (l && l.visible !== extras) l.visible = extras;
    }
    if (G.player && G.player.viewLight) { const vl = q === 'high' && r >= 0.85; if (G.player.viewLight.visible !== vl) G.player.viewLight.visible = vl; }
  }

  function tick(now) {
    if (!G.ready) return;
    const rawDt = (now - view.last) / 1000; view.last = now;
    let dtReal = isFinite(rawDt) && rawDt > 0 ? Math.min(0.05, rawDt) : 0.016;
    G.time += dtReal;
    // FPS measured from the raw frame time (not clamped) so the HUD and the
    // adaptive scaler see real numbers. Ignore tab-switch stalls (>0.5s).
    if (isFinite(rawDt) && rawDt > 0 && rawDt < 0.5) {
      const instFps = 1 / rawDt;
      if (!G.fpsAvg) G.fpsAvg = instFps; else G.fpsAvg = G.fpsAvg * 0.82 + instFps * 0.18;
    } else if (!G.fpsAvg) G.fpsAvg = 60;
    updatePixelRatio(dtReal);

    if (G.mode === 'playing' && !Input.locked && !G.qaBypassLock && now > view.lockGrace) enterReacquire();

    if (G.mode === 'reacquire') {
      BP.updateHUD(0); renderWorld(); return;
    }
    if (G.mode === 'playing') {
      if (!Input.locked && !G.qaBypassLock) { BP.updateHUD(dtReal); renderWorld(); return; } // locked pointer is mandatory for combat
      applyLook();
      G.runTime += dtReal;
      if (BP.WorldChunks && G.player) BP.WorldChunks.update(G.player.pos, dtReal, false);
      if (G.player) G.player.update(dtReal);
      if (G.airWarActive && BP.AirWar) { BP.AirWar.update(dtReal); if (G.mode !== 'playing') { renderWorld(); Input.endFrame(); return; } }
      BP.Director.update(dtReal);
      if (BP.JointOps && BP.JointOps.update) BP.JointOps.update(dtReal);
      FX.update(dtReal);
      if (G.mode !== 'playing') { renderWorld(); Input.endFrame(); return; }
      BP.updateHUD(dtReal);
      renderWorld();
      Input.endFrame();
      return;
    }
    if (G.mode === 'requisition') {
      BP.updateHUD(0); renderWorld(); Input.endFrame(); return;
    }
    if (G.mode === 'tactical' || G.mode === 'command') {
      const dt = dtReal * 0.15; G.runTime += dt;
      if (BP.WorldChunks && G.player) BP.WorldChunks.update(G.player.pos, dtReal, false);
      if (G.player) G.player.update(dt);
      if (G.airWarActive && BP.AirWar) { BP.AirWar.update(dt); if (G.mode !== 'tactical' && G.mode !== 'command' && G.mode !== 'playing') { renderWorld(); Input.endFrame(); return; } }
      BP.Director.update(dt);
      if (BP.JointOps && BP.JointOps.update) BP.JointOps.update(dt);
      FX.update(dt);
      if (G.mode !== 'tactical' && G.mode !== 'command') { renderWorld(); Input.endFrame(); return; }
      if (G.mode === 'tactical') BP.drawTactical();
      BP.updateHUD(dt);
      renderWorld();
      Input.endFrame();
      return;
    }
    if (G.mode === 'paused') {
      BP.updateHUD(0); renderWorld(); return;
    }
    if (G.mode === 'results') { renderWorld(); return; }
    if (G.mode === 'menu' || G.mode === 'hub' || G.mode === 'deploy') {
      if (G.sceneKind === 'cinematic' && BP.Theater && BP.Theater._amb) {
        BP.Theater.updateAmbient(dtReal, G.time);
        if (G.mode === 'menu' && BP.Theater.updateMenu) BP.Theater.updateMenu(dtReal);
        renderCinematic(); return;
      }
      if (BP.updateShowcase) BP.updateShowcase(dtReal, G.time);
      renderShow(); return;
    }
    renderWorld();
  }

  function frame(now) {
    if (view.failing) return;
    try { tick(now); } catch (err) { view.failing = true; recordError(err); showFatal(err); return; }
    requestAnimationFrame(frame);
  }

  // ==========================================================================
  // Debug / QA hooks (window.__BP)
  // ==========================================================================
  Object.assign(DBG, {
    get G() { return G; },
    get Input() { return Input; },
    snapshot() {
      const D = BP.Director, p = G.player;
      const living = G.enemies.filter(e => e.alive);
      const tactics = {}; for (const e of living) tactics[e.tactic] = (tactics[e.tactic] || 0) + 1;
      const byType = {}; for (const e of living) byType[e.type] = (byType[e.type] || 0) + 1;
      return {
        mode: G.mode, sceneKind: G.sceneKind, overlay: BP.curOverlayMode ? BP.curOverlayMode() : null,
        pointerLocked: document.pointerLockElement === G.canvas, inputLocked: Input.locked, qaBypassLock: !!G.qaBypassLock,
        ready: !!G.ready, booted: !!DBG.booted, failing: !!view.failing,
        mission: G.mission, missionName: G.missionDef ? G.missionDef.name : null,
        insertion: G.selectedInsertion ? G.selectedInsertion.name : null,
        stageIndex: D.stageIndex, stageType: D.stage ? D.stage.type : null, stageTitle: D.stage ? D.stage.title : null,
        stageActive: !!D.stageActive, stageDelay: D.stageDelay, progress: +(D.progress || 0).toFixed(3), prompt: D.prompt || '', detail: D.detail || '',
        objectivePos: G.objectivePos ? { x: +G.objectivePos.x.toFixed(1), z: +G.objectivePos.z.toFixed(1) } : null,
        time: +G.runTime.toFixed(2), timeScale: G.timeScale, enemiesAlive: living.length, enemiesTotal: G.enemies.length, enemiesByType: byType, tactics,
        allies: G.allies.map(a => ({ name: a.name, op: a.opId, team: a.team, role: a.squadRole || null, hp: Math.round(a.hp), maxHp: a.maxHp, downed: !!a.downed, reloading: a.reloadT > 0, mag: a.mag, x: +a.pos.x.toFixed(1), z: +a.pos.z.toFixed(1), tactic: a.tactic || null, cover: a.coverPoint ? a.coverPoint.id : null })),
        boss: G.boss ? { name: G.boss.displayName, alive: !!G.boss.alive, hp: Math.round(G.boss.hp), maxHp: G.boss.maxHp, phase: G.boss.phase, x: +G.boss.pos.x.toFixed(1), z: +G.boss.pos.z.toFixed(1) } : null,
        player: p ? {
          operator: p.operatorId, hp: Math.round(p.hp), armor: Math.round(p.armor), stims: p.stims, grenades: p.grenades, cp: p.cp, maxCp: p.maxCp,
          dead: !!p.dead, pos: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2) }, yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3),
          weapon: p.weapon ? { id: p.weapon.s.id, name: p.weapon.s.name, ammo: p.weapon.ammo, reserve: p.weapon.reserve, state: p.weapon.state, slot: p.current, mag: p.weapon.s.mag } : null,
          weapons: { primary: p.weapons.primary ? p.weapons.primary.s.id : null, sidearm: p.weapons.sidearm ? p.weapons.sidearm.s.id : null },
          adsT: +(p.adsT || 0).toFixed(2), sprinting: !!p.sprinting, crouched: !!p.crouched, sliding: !!p.sliding, onGround: !!p.onGround,
          prone: !!p.prone, stance: p.prone ? 'prone' : p.crouched ? 'crouch' : 'stand', injury: p.injury || 0, bleed: +(p.bleed || 0).toFixed(2), stagger: +(p.staggerT || 0).toFixed(2),
          authority: G.authority, decisionsUsed: G.decisionsUsed || 0, decisionActive: !!(BP.Decisions && BP.Decisions.current), dragT: +(G.dragT || 0).toFixed(1),
          supports: { ...(p.supports || {}) }, skillCd: +(p.skillCd || 0).toFixed(1), skillBuffT: +(p.skillBuffT || 0).toFixed(1), scanT: +(p.scanT || 0).toFixed(1),
          stats: { ...p.stats }, damageDirs: p.damageDirs.length, suppressed: +(p.suppressed || 0).toFixed(2)
        } : null,
        command: G.command, focusTarget: G.focusTarget ? G.focusTarget.displayName : null,
        veteran: !!G.veteran, turrets: (G.turrets || []).map(t => ({ life: +t.life.toFixed(1), shots: t.shots, target: t.target ? t.target.displayName : null })), mergeStats: G.world && G.world.mergeStats ? { ...G.world.mergeStats } : null,
        rockets: (G.rockets || []).length, friendlyDrones: (G.friendlyDrones || []).length,
        armor: living.filter(e => e.isVehicle).map(e => ({ name: e.displayName, hp: Math.round(e.hp), maxHp: e.maxHp, x: +e.pos.x.toFixed(1), z: +e.pos.z.toFixed(1), tactic: e.tactic || null, state: e.state })),
        ucavs: living.filter(e => e.isUCAV).map(e => ({ name: e.displayName, hp: Math.round(e.hp), x: +e.pos.x.toFixed(1), y: +e.pos.y.toFixed(1), z: +e.pos.z.toFixed(1) })),
        swarmAlive: living.filter(e => e.isKamikaze).length,
        // v5: air / naval threats + player vehicles
        air: living.filter(e => e.isHeli || e.isJet).map(e => ({ name: e.displayName, kind: e.isJet ? 'jet' : 'heli', hp: Math.round(e.hp), maxHp: e.maxHp, x: +e.pos.x.toFixed(1), y: +e.pos.y.toFixed(1), z: +e.pos.z.toFixed(1) })),
        boats: living.filter(e => e.isBoat).map(e => ({ name: e.displayName, tag: e.tag || null, hp: Math.round(e.hp), maxHp: e.maxHp, x: +e.pos.x.toFixed(1), z: +e.pos.z.toFixed(1), yaw: +e.yaw.toFixed(2) })),
        vehicles: (G.vehicles || []).map(v => ({ type: v.type, name: v.name, hp: Math.round(v.hp), maxHp: v.maxHp, alive: !!v.alive, occupied: !!v.occupied, x: +v.pos.x.toFixed(1), y: +v.pos.y.toFixed(1), z: +v.pos.z.toFixed(1), yaw: +v.yaw.toFixed(2), speed: +Math.hypot(v.velX || 0, v.velZ || 0).toFixed(1), ammo: v.ammo || 0 })),
        playerVehicle: p && p.vehicleRef ? { type: p.vehicleRef.type, name: p.vehicleRef.name, hp: Math.round(p.vehicleRef.hp), maxHp: p.vehicleRef.maxHp, occupied: !!p.vehicleRef.occupied, yaw: +p.vehicleRef.yaw.toFixed(2), speed: +Math.max(Math.abs(p.vehicleRef.speedCur || 0), Math.hypot(p.vehicleRef.velX || 0, p.vehicleRef.velZ || 0)).toFixed(1), x: +p.vehicleRef.pos.x.toFixed(1), y: +p.vehicleRef.pos.y.toFixed(1), z: +p.vehicleRef.pos.z.toFixed(1) } : null,
        v5stats: (() => { const st = G.stats || {}; return { airKills: st.airKills || 0, boatKills: st.boatKills || 0, flagshipKilled: st.flagshipKilled || 0, vehicleBoards: st.vehicleBoards || 0, vehicleLost: st.vehicleLost || 0, playerTankShots: st.playerTankShots || 0, playerHeliShots: st.playerHeliShots || 0, playerBoatShots: st.playerBoatShots || 0, heliMissiles: st.heliMissiles || 0, jetMissiles: st.jetMissiles || 0, boatShots: st.boatShots || 0 }; })(),
        v4stats: (() => { const st = G.stats || {}; return { tankShots: st.tankShots || 0, ucavMissiles: st.ucavMissiles || 0, enemyDroneHits: st.enemyDroneHits || 0, tankKills: st.tankKills || 0, droneKills: st.droneKills || 0, swarmLaunches: st.swarmLaunches || 0, tankEngineHits: st.tankEngineHits || 0, ucavShared: st.ucavShared || 0 }; })(),
        squadSize: (G.save && G.save.progress && G.save.progress.squadSize) || 10,
        squadTactics: G.squadTactics ? { combat: !!G.squadTactics.combat, boundTeam: G.squadTactics.boundTeam, boundT: +(G.squadTactics.boundT || 0).toFixed(1), formation: G.squadTactics.formation, roles: [...(G.squadTactics.roles || [])], threat: G.squadTactics.threat ? G.squadTactics.threat.displayName : null } : null,
        squadStats: G.squadStats ? { ...G.squadStats } : null,
        squadRoles: G.allies.map(a => ({ name: a.name, role: a.roleId, label: a.roleLabel, weapon: a.weaponId, hp: Math.round(a.hp), maxHp: a.maxHp, downed: !!a.downed, state: a.displayState })),
        droneStrikeCd: +((BP.Director && BP.Director.droneStrikeCd) || 0).toFixed(1),
        uavActive: +((G.squadTactics && G.squadTactics.uavActive) || 0).toFixed(1),
        v6stats: (() => { const st = G.stats || {}; return { droneStrikes: st.droneStrikes || 0, atRockets: st.atRockets || 0, medicHeals: st.medicHeals || 0, uavSorties: st.uavSorties || 0 }; })(),
        frago: G.frago || '', commanderLog: (G.commanderLog || []).slice(-4),
        stats: G.stats ? { ...G.stats } : null,
        mods: G.mods ? { ...G.mods } : null,
        authority: G.authority, decisionsUsed: G.decisionsUsed || 0, decisionLog: (G.decisionLog || []).slice(-8),
        fps: Math.round(G.fpsAvg || 0), pixelRatio: +view.appliedRatio.toFixed(2),
        render: G.renderer ? { calls: G.renderer.info.render.calls, triangles: G.renderer.info.render.triangles, geometries: G.renderer.info.memory.geometries, textures: G.renderer.info.memory.textures } : null,
        canvas: G.canvas ? { w: G.canvas.width, h: G.canvas.height } : null,
        viewport: { w: window.innerWidth, h: window.innerHeight },
        audio: AS ? { ready: !!AS.ctx, state: AS.ctx ? AS.ctx.state : 'none', volume: AS.volume ? AS.volume() : 0 } : null,
        save: G.save ? {
          squadSize: G.save.progress.squadSize || 10, level: G.save.progress.level, xp: G.save.progress.xp, threat: G.save.progress.threat, resources: { ...G.save.progress.resources }, reputation: G.save.progress.reputation,
          completed: { ...G.save.progress.completed }, best: { ...G.save.progress.best }, unlockedAtts: [...G.save.progress.unlockedAtts], unlockedOps: [...G.save.progress.unlockedOps],
          op: G.save.selectedOperator, loadouts: JSON.parse(JSON.stringify(G.save.loadouts)), lastResult: G.save.lastResult || null, settings: { ...G.save.settings }
        } : null,
        result: G.result ? { success: G.result.success, veteran: !!G.result.veteran, rating: G.result.rating, score: G.result.score, xpGain: G.result.xpGain, resGain: G.result.resGain, unlocks: G.result.unlocks, nextMission: G.result.nextMission, nextThreat: G.result.nextThreat } : null,
        errors: [...DBG.errors]
      };
    },
    qaStart(missionId, opts) {
      opts = opts || {};
      try {
        if (opts.unlockAll) BP.unlockAll();
        if (opts.operator) { G.save.selectedOperator = opts.operator; }
        if (opts.weapon) BP.setPrimary(opts.weapon);
        // allow selecting a specific operator even if it is locked in a fresh save
        G.deployInsertion = opts.ins || 0; G.deployMission = missionId || 'harbor';
        const res = BP.prepareMission(missionId || 'harbor', opts.ins || 0, { force: true });
        if (!res || !res.ok) return { ok: false, reason: res && res.reason };
        G.qaBypassLock = opts.lockBypass !== false;
        startPlaying();
        if (!G.qaBypassLock) requestLock();
        return { ok: true, mission: G.mission, operator: G.player.operatorId };
      } catch (e) { recordError(e); return { ok: false, reason: String(e && e.stack ? e.stack : e) }; }
    },
    qaBypass(v) { G.qaBypassLock = v !== false; return G.qaBypassLock; },
    qaTeleport(x, z, y) {
      const p = G.player; if (!p) return null;
      if (x > 46.5 && x < 63 && z > 12.5 && z < 21.5) {
        // v5: allow QA teleport onto the east pier deck (outside the nav grid)
        const px = clamp(x, 48.8, 61.1), pz = clamp(z, 14.1, 19.9); const fy = y != null ? y : BP.floorAt(px, pz, 0.3, 1.2);
        p.pos.set(px, fy + 0.03, pz); p.vel.set(0, 0, 0); p.updateCamera(0.016, true);
        return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2) };
      }
      let nf;
      const WB = BP.WORLD_BOUNDS || { minX: -240, maxX: 360, minZ: -240, maxZ: 300 };
      nf = BP.navNearestFree(clamp(x, WB.minX + 2, WB.maxX - 2), clamp(z, WB.minZ + 2, WB.maxZ - 2), 12);
      const fy = y != null ? y : Math.max(BP.floorAt(nf.x, nf.z, 0.3, 1.2), BP.spawnFloorAt(nf.x, nf.z)); p.pos.set(nf.x, fy + 0.03, nf.z); p.vel.set(0, 0, 0); p.updateCamera(0.016, true);
      if (BP.WorldChunks) BP.WorldChunks.update(p.pos, 0.016, true);
      return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2) };
    },
    qaLook(yaw, pitch) { const p = G.player; if (!p) return; p.yaw = yaw; p.pitch = pitch || 0; p.updateCamera(0.016, true); return { yaw: p.yaw, pitch: p.pitch }; },
    qaMouse(dx, dy) { Input.mouseDX += dx || 0; Input.mouseDY += dy || 0; },
    qaKey(code, down) { if (down !== false) { Input.keys.add(code); Input.justKeys.add(code); } else Input.keys.delete(code); },
    qaFire(down) { Input.mouseDown = down !== false; if (down !== false) Input.firePressed = true; },
    qaAds(down) { Input.adsDown = down !== false; Input.adsPressed = Input.adsDown; },
    qaStep(sec) {
      try {
        let left = Math.max(0, +sec || 0), steps = 0; const dt = 1 / 30;
        while (left > 1e-6 && steps < 2400 && G.mode === 'playing') {
          const d = Math.min(dt, left);
          applyLook(); G.time += d; G.runTime += d;
          if (G.player) G.player.update(d);
          BP.Director.update(d);
          FX.update(d);
          Input.endFrame(); left -= d; steps++;
        }
        if (G.mode === 'playing') BP.updateHUD(0);
        const D = BP.Director;
        return { sim:+((+sec||0) - left).toFixed(2), mode:G.mode, stageIndex:D.stageIndex, stageType:D.stage?D.stage.type:null, progress:D.progress, enemies:G.enemies.filter(e=>e.alive).length };
      } catch (e) { recordError(e); return { error: String(e && e.stack ? e.stack : e) }; }
    },
    qaReload() { return G.player ? G.player.startReload() : false; },
    qaSwitch(slot) { return G.player ? G.player.switchTo(slot) : false; },
    qaBoardVehicle(i) { try { return BP.VehicleSys ? BP.VehicleSys.forceBoard(G.player, i) : false; } catch (e) { recordError(e); return false; } },
    qaBoardType(type) { try { const i = (G.vehicles || []).findIndex(v => v.alive && v.type === type); return i >= 0 ? BP.VehicleSys.forceBoard(G.player, i) : false; } catch (e) { recordError(e); return false; } },
    qaBases() { try { return BP.Bases ? { status: BP.Bases.statusText(), defs: BP.BASE_DEFS.map(b => ({ id: b.id, code: b.code, name: b.name, owner: BP.Bases.ownerOf(b.id), x: b.x, z: b.z })), states: BP.Bases.states } : null; } catch (e) { return { error: String(e && e.stack ? e.stack : e) }; } },
    qaCaptureBase(id) { try { const b = (BP.BASE_DEFS || []).find(x => x.id === id); if (!b) return false; BP.Bases.capture(b); return BP.Bases.ownerOf(id); } catch (e) { return String(e); } },
    qaResetBases() { try { if (G.save && G.save.progress) { G.save.progress.capturedBases = {}; BP.saveNow(); } BP.Bases.init(); return true; } catch (e) { return String(e); } },
    qaVehicles() { return (G.vehicles || []).map(v => ({ type: v.type, name: v.name, alive: v.alive, x: +v.pos.x.toFixed(1), y: +v.pos.y.toFixed(1), z: +v.pos.z.toFixed(1), hp: Math.round(v.hp) })); },
    qaSetAmmo(n) { try { const p = G.player; if (!p) return false; for (const k of ['primary', 'sidearm']) { const w = p.weapons[k]; if (w && w.s && n != null) { w.ammo = Math.min(w.s.mag, n); w.reserve = w.s.reserve; } } return true; } catch (e) { return false; } },
    qaExitVehicle() { try { if (G.player && G.player.vehicleRef) { BP.VehicleSys.exit(G.player); return !G.player.vehicleRef; } return true; } catch (e) { recordError(e); return false; } },
    qaSetupVehicle(i, x, z, yaw, y) { try { const v = (G.vehicles || [])[i | 0]; if (!v) return false; v.pos.set(x, y != null ? y : v.pos.y, z); if (yaw != null) v.yaw = yaw; if (G.player && G.player.vehicleRef === v) { G.player.yaw = v.yaw - Math.PI; } v.root.position.copy(v.pos); return true; } catch (e) { recordError(e); return false; } },
    qaSpawn(type, x, z, opts) { try { const e = BP.Director.spawnEnemy(type, x, z, opts || {}); return e ? e.id : null; } catch (e) { return String(e); } },
    qaKillAll() { let n = 0; for (const e of [...G.enemies]) { if (e.alive) { e.takeDamage(99999, 'chest', { sourceType: 'player', weapon: { name: 'QA', pen: 1 }, source: G.player }); n++; } } return n; },
    qaHurt(n) { if (!G.player) return 0; return G.player.takeDamage(n == null ? 30 : n, G.player.pos.clone().add(new THREE.Vector3(1.5, 0, 1.5)), { zone: 'body' }); },
    qaAdvanceStage() {
      try {
        const D = BP.Director; if (!D.stage) return false;
        G.stats.objectives = (G.stats.objectives || 0) + 1;
        if (G.mode === 'playing') { D.advanceStage(); return true; }
        return false;
      } catch (e) { return String(e); }
    },
    qaBossPhase2() { const b = G.boss; if (!b || !b.alive) return false; b.takeDamage(b.maxHp * 0.56, 'chest', { sourceType: 'player', weapon: { name: 'QA', pen: 1 }, source: G.player }); return b.phase; },
    qaFinish(success) { try { return BP.finishMission(success !== false); } catch (e) { return String(e); } },
    // v0.12: 临场决策 / 威信 QA
    qaDecisionState() {
      const D = BP.Decisions; if (!D) return null;
      return {
        authority: G.authority, decisions: G.decisionsUsed || 0, log: (G.decisionLog || []).slice(-6),
        active: D.current ? { title: D.current.title, kind: D.current.kind, t: +D.current.t.toFixed(1), dur: D.current.dur, options: D.current.options.map(o => ({ label: o.label, effect: o.effect })) } : null,
        allyStates: G.allies.map(a => ({ name: a.name, hp: Math.round(a.hp), wounded: !!a.wounded, immobile: !!a.immobile, abandoned: !!a.abandoned, grudge: Math.round(a.grudge || 0) }))
      };
    },
    qaDecide(i) { const D = BP.Decisions; if (!D || !D.current) return false; return D.resolve(i == null ? 0 : i); },
    qaTriggerDecision(kind) {
      try {
        if (kind === 'wounded') { const a = G.allies.find(x => x.alive && !x.downed); if (!a) return false; a.immobile = true; a.hp = Math.max(1, a.maxHp * 0.1); return BP.Decisions.triggerWounded(a); }
        if (kind === 'surrender') { BP.Decisions.used.surrender = false; BP.Decisions.checkSurrender(); return !!(BP.Decisions.current); }
        if (kind === 'artillery') { BP.Decisions.used.artillery = false; BP.Decisions.checkArtillery(); return !!(BP.Decisions.current); }
        return false;
      } catch (e) { return String(e); }
    },
    qaSetAuthority(v) { G.authority = clamp(v == null ? 70 : v, 0, 100); return G.authority; },
    qaUnlockAll() { BP.unlockAll(); return true; },
    qaGrant(res) { Object.assign(G.save.progress.resources, res || {}); BP.saveNow(); return { ...G.save.progress.resources }; },
    qaOpenTactical() { return BP.openTactical(); },
    qaJointCall(kind, x, z) { if (kind && BP.JointOps.def(kind)) BP.JointOps.lastKind = kind; const t = (x != null && z != null) ? { x, z } : BP.JointOps.ensureTarget(); if (x == null && z == null) BP.JointOps.setTarget(t.x, t.z); return BP.JointOps.call(kind, t.x, t.z); },
    qaJointState() { return { cds: { ...BP.JointOps.cds }, pending: BP.JointOps.pending.length, target: BP.JointOps.tacTarget ? { ...BP.JointOps.tacTarget } : null, info: BP.JointOps.targetInfo(BP.JointOps.lastKind) }; },
    qaTheater() { return { metrics: BP.Theater.metrics(), sectors: BP.Theater.sectors(), feed: BP.Theater.feedLines() }; },
    qaOpenCommand() { return BP.openCommandWheel(); },
    qaCloseTransient() { BP.closeTransient(); return G.mode; },
    qaPause() { return openPause('qa'); },
    qaResume() { return resumeFromPause(); },
    qaSetSetting(k, v) { G.settings[k] = v; BP.saveNow(); BP.applySettings(); return G.settings[k]; },
    qaResetSave() { try { localStorage.removeItem(BP.SAVE_KEY); } catch (e) { } return true; },
    qaClearErrors() { DBG.errors.length = 0; return true; },
    qaShowResults(success) { return BP.finishMission(success !== false); },
    qaSelectHub(tab) { BP.renderHub(tab); return G.hubTab; },
    qaDeployView(mission, ins) { G.deployMission = mission; G.deployInsertion = ins || 0; BP.renderDeploy(mission); return G.mode; },
    qaSettings(tab, ret) { BP.renderSettings(ret || 'menu', tab || 'controls'); return BP.curOverlayMode(); },
    qaMenu() { quitToMenu(); return G.mode; },
    qaWarfare() {
      try {
        const W = BP.Warfare, w = G.world, gs = G.stats || {};
        return { active: W.active, crates: W.crates.map(c => ({ id: c.id, opened: c.opened })), intels: W.intels.map(i => ({ id: i.id, taken: i.taken })), upgrades: W.upgrades.slice(),
          mortars: W.mortars.length, mortarBarrages: gs.mortarBarrages || 0, mortarShells: gs.mortarShells || 0, mortarHits: gs.mortarHits || 0,
          jamActive: !!W.jamActive, jammerFlag: !!G.jammerActive, jamHp: w && w.jammer ? Math.round(w.jammer.hp) : 0, jamDestroyed: !!(w && w.jammer && w.jammer.destroyed),
          jammerDestroyed: gs.jammerDestroyed || 0, bossP2: !!W.bossP2, bossPhase2: gs.bossPhase2 || 0, intelFound: gs.intelFound || 0, fieldUpgrades: gs.fieldUpgrades || 0, heliFlares: gs.heliFlares || 0, pending: !!W.pending };
      } catch (e) { return { error: String(e && e.stack ? e.stack : e) }; }
    },
    qaOpenCrate(i) { try { const W = BP.Warfare; const c = W.crates[i | 0]; if (!c) return false; if (G.mode !== 'playing') return { mode: G.mode }; W.openCrate(c); return { mode: G.mode, options: W.pending ? W.pending.options.map(o => o.id) : [] }; } catch (e) { recordError(e); return String(e); } },
    qaChoosePerk(i) { try { return BP.Warfare.choose(i | 0); } catch (e) { recordError(e); return false; } },
    qaMortarAt(x, z, t) { try { const m = BP.Warfare.forceMortarAt(x, z); if (!m) return null; if (t != null) m.t = t; return { x: m.x, z: m.z, t: m.t }; } catch (e) { recordError(e); return null; } },
    qaDestroyJammer() { try { const jam = G.world && G.world.jammer; if (!jam) return false; jam.hp = 0; jam.destroyed = true; jam.solid = false; jam.blocksBullets = false; jam.mesh.visible = false; return true; } catch (e) { return false; } },
    qaSetBossHp(pct) { try { let b = G.boss && G.boss.alive ? G.boss : null; if (!b) b = (G.enemies || []).find(e => e.alive && e.tag === 'jungleBoss'); if (!b) return false; b.hp = Math.max(1, b.maxHp * (pct == null ? 0.5 : pct)); return true; } catch (e) { return false; } },
    qaHomingRocket() { try { const p = G.player, v = p && p.vehicleRef; if (!v) return false; const pos = { x: v.pos.x + 24, y: v.pos.y + 5, z: v.pos.z }; const dx = v.pos.x - pos.x, dy = (v.pos.y + 1) - pos.y, dz = v.pos.z - pos.z; const l = Math.hypot(dx, dy, dz) || 1; const sp = 26; const r = BP.Director.fireRocket(pos, { x: dx / l * sp, y: dy / l * sp, z: dz / l * sp }, { kind: 'ucav', owner: 'enemy', homing: true, speed: sp, turnRate: 1.5, dmg: 35, radius: 3.5, life: 8, fuse: 8, weapon: { name: 'QA 跟踪导弹', pen: 0.5 } }); return !!r; } catch (e) { recordError(e); return false; } },
    qaRockets() { return (G.rockets || []).map(r => ({ owner: r.owner, homing: !!r.homing, lostLock: !!r.lostLock, kind: r.kind })); }
  });

  // ==========================================================================
  // Boot
  // ==========================================================================
  function boot() {
    try {
      AS = window.AudioSys || null;
      BP.initSave();
      BP.initRender();
      BP.buildWorld();
      if (window.FX && window.FX.init) window.FX.init(G.world.scene);
      BP.buildShowScene();
      if (BP.Theater && BP.Theater.init) BP.Theater.init();
      BP.initUI();
      BP.Director.init();
      if (BP.Decisions) BP.Decisions.init();
      BP.onResizeUI = function () { };
      bindInput();
      BP.applySettings();
      try { window.dispatchEvent(new Event('resize')); } catch (e) { }
      BP.renderMenu();
      if (G.sceneKind !== 'cinematic') G.sceneKind = 'show';
      G.ready = true; view.last = performance.now();
      requestAnimationFrame(frame);
      DBG.booted = true;
    } catch (err) { view.failing = true; recordError(err); showFatal(err); }
  }

  BP.exitLock = exitLock; BP.requestLock = requestLock; BP.launchFromDeploy = launchFromDeploy; BP.resumeFromPause = resumeFromPause; BP.startPlaying = startPlaying; BP.showLockPrompt = showLockPrompt;
  BP.restartMission = restartMission; BP.retryMission = retryMission; BP.quitToHub = quitToHub; BP.quitToMenu = quitToMenu; BP.openPause = openPause;
  BP.launchPatrol = launchPatrol;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();