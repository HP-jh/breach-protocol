"""人类水平自动试玩 v0.16（含 OP-04 两栖/载具/空战/丛林关卡）
用法: python3 qa/autoplay_v17.py <missionId> <maxSec> <tag> [squad]
特征：0.25s 反应、约 100° 视野、限速转向、瞄准误差、点射；会读决策卡、使用班组计划/指令；
     能步行寻路、驾驶快艇/直升机、空战瞄准、拆诡雷、躲迫击炮、开补给箱。
"""
import sys, json, os, time
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page

ROOT = '/home/user/Doubao/chats/38460664062780162'
SHOTS = ROOT + '/screenshots'
os.makedirs(SHOTS, exist_ok=True)

BOT_JS = r'''
(() => {
  const B = window.__bot = {
    held: new Set(), taps: [], firing: false, ads: false, adsPulse: false, path: [], pathT: 0, pathStage: -1,
    lastX: 0, lastZ: 0, lastFocusT: -99, lastDroneT: -99, lastComboT: -99, lastStimT: -99, stageSeen: -1,
    moving: false, logs: [], planSet: false, evadeT: 0, evadeYaw: 0, fuseLog: -1,
    prevPos: new Map(), velMap: new Map(),
    // ==== 人类模型 ====
    REACT: 0.25, FOV: 50 * Math.PI / 180, YAW_RATE: 260 * Math.PI / 180, PITCH_RATE: 150 * Math.PI / 180,
    mem: new Map(), decWaited: 0, decTarget: -1, decDelay: 0
  };
  const q = () => window.__BP;
  function G() { return window.BP.G; }
  function log(s) { B.logs.push(s); if (B.logs.length > 100) B.logs.shift(); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function norm(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function key(code, on) {
    if (on) { if (!B.held.has(code)) { B.held.add(code); q().qaKey(code, true); } }
    else { if (B.held.has(code)) { B.held.delete(code); q().qaKey(code, false); } }
  }
  function releaseKeys() { for (const c of [...B.held]) key(c, false); }
  function setFire(on) { if (on !== B.firing) { B.firing = on; q().qaFire(on); } }
  function setAds(on) { if (on !== B.ads) { B.ads = on; q().qaAds(on); } }
  function tap(code) { q().qaKey(code, true); B.taps.push(code); }
  function eyeY(p) { return p.pos.y + (p.eyeHeight || 1.68); }
  function angTo(x, z) { const p = G().player; return Math.atan2(-(x - p.pos.x), -(z - p.pos.z)); }
  function angleToFrom(x, z, px, pz) { return Math.atan2(-(x - px), -(z - pz)); }
  function inFov(x, z) { const p = G().player; return Math.abs(norm(angTo(x, z) - p.yaw)) <= B.FOV; }
  function turnTo(wantYaw, wantPitch, dt, rateMul) {
    const p = G().player; const k = rateMul || 1;
    const dy = norm(wantYaw - p.yaw), dp = wantPitch - p.pitch;
    const maxY = B.YAW_RATE * k * dt, maxP = B.PITCH_RATE * k * dt;
    const y = p.yaw + (Math.abs(dy) <= maxY ? dy : Math.sign(dy) * maxY);
    const pi = p.pitch + (Math.abs(dp) <= maxP ? dp : Math.sign(dp) * maxP);
    q().qaLook(norm(y), clamp(pi, -1.35, 1.35));
  }
  function aimErr(yaw, pitch) { const p = G().player; return Math.hypot(norm(yaw - p.yaw), pitch - p.pitch) * 180 / Math.PI; }
  function clearTo(x, y, z) { const p = G().player; return !BP.lineBlocked(p.pos.x, eyeY(p), p.pos.z, x, y, z, 0); }
  function aimPoint(e, head) {
    if (e.isVehicle) return { x: e.pos.x, y: e.pos.y + 1.6, z: e.pos.z };
    if (e.isBoat) return { x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z };
    if (e.isUCAV || e.def.fly) return { x: e.pos.x, y: e.pos.y, z: e.pos.z };
    const sc = (e.def && e.def.scale) || 1;
    return { x: e.pos.x, y: e.pos.y + (head ? 1.77 : 1.18) * sc, z: e.pos.z };
  }
  function trackVel(dt) {
    const now = G().runTime;
    for (const e of G().enemies) {
      if (!e.alive) { B.prevPos.delete(e.id); B.velMap.delete(e.id); continue; }
      const id = e.id || e.displayName; const prev = B.prevPos.get(id);
      if (prev && now - prev.t > 0.015 && now - prev.t < 0.4) {
        B.velMap.set(id, { x: (e.pos.x - prev.x) / (now - prev.t), y: (e.pos.y - prev.y) / (now - prev.t), z: (e.pos.z - prev.z) / (now - prev.t), t: now });
      }
      B.prevPos.set(id, { x: e.pos.x, y: e.pos.y, z: e.pos.z, t: now });
    }
  }
  function leadPoint(e, speed, gravity) {
    const id = e.id || e.displayName; const vel = B.velMap.get(id) || { x: 0, y: 0, z: 0 };
    const p = G().player; const v = p.vehicleRef; const ox = v ? v.pos.x : p.pos.x, oy = v ? v.pos.y + 0.2 : eyeY(p), oz = v ? v.pos.z : p.pos.z;
    const pt = aimPoint(e, false);
    let dx = pt.x - ox, dy = pt.y - oy, dz = pt.z - oz; let d = Math.hypot(dx, dy, dz); let t = d / (speed || 100);
    for (let k = 0; k < 2; k++) {
      const nx = pt.x + vel.x * t, ny = pt.y + vel.y * t, nz = pt.z + vel.z * t;
      dx = nx - ox; dy = ny - oy; dz = nz - oz; d = Math.hypot(dx, dy, dz); t = d / (speed || 100);
    }
    const drop = gravity ? 0.5 * gravity * t * t : 0;
    return { x: pt.x + vel.x * t, y: pt.y + vel.y * t + drop, z: pt.z + vel.z * t, t, d };
  }
  function findTarget(st, maxD, now, ignoreFov) {
    const p = G().player; let best = null, bestScore = 1e9, bestPt = null, bestDist = 0; const seen = new Set();
    for (const e of G().enemies) {
      if (!e.alive) continue; const id = e.id || e.displayName; seen.add(id);
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z; const d = Math.hypot(dx, dz);
      if (e.def.fly || e.isBoat || e.isVehicle) continue; // 步行时不拿步枪硬打空中/装甲目标
      const lim = maxD; if (d > lim) continue;
      let pt = aimPoint(e, false);
      if (!clearTo(pt.x, pt.y, pt.z)) {
        if (!e.def.fly && !e.isVehicle && !e.isBoat) { const hp = aimPoint(e, true); if (clearTo(hp.x, hp.y, hp.z)) pt = hp; else continue; } else continue;
      }
      if (!ignoreFov && !inFov(e.pos.x, e.pos.z)) continue;
      let m = B.mem.get(id); if (!m) { m = { first: now, last: now }; B.mem.set(id, m); } m.last = now;
      if (now - m.first < B.REACT) continue;
      let score = d;
      if (st.type === 'kill' && e.tag === st.targetId) score -= 100;
      if (e.isKamikaze) score -= 22;
      if (e.tag === 'hvt' || e.isBoss) score -= 8;
      if (e.type === 'sniper') score -= 12;
      if (e.type === 'heavy') score -= 4;
      if (e.isHeli || e.isJet || e.isUCAV) score += 5;
      if (e.tag === 'jungleBoss') score -= 60;
      if (e.def && e.def.stealth) score += 10;
      if (score < bestScore) { bestScore = score; best = e; bestPt = pt; bestDist = d; }
    }
    for (const k of [...B.mem.keys()]) if (!seen.has(k)) B.mem.delete(k);
    return best ? { e: best, pt: bestPt, d: bestDist, score: bestScore } : null;
  }
  function computePath(tx, tz) {
    const p = G().player;
    let pts = [];
    try { pts = BP.navFindPath({ x: p.pos.x, z: p.pos.z }, { x: tx, z: tz }); } catch (e) { pts = []; }
    B.path = pts && pts.length ? pts : [{ x: tx, z: tz }];
    B.pathT = 2.2;
  }
  function answerDecision(dt) {
    const cur = window.BP.Decisions && window.BP.Decisions.current;
    if (!cur) { B.decWaited = 0; B.decTarget = -1; return; }
    if (B.decTarget !== cur.id) { B.decTarget = cur.id; B.decWaited = 0; B.decDelay = rand(1.0, 2.0); log('决策卡: ' + cur.title + ' / ' + cur.kind); }
    B.decWaited += dt; if (B.decWaited < B.decDelay) return;
    let pick = 0; const k = cur.kind;
    if (k === 'wounded') pick = Math.random() < 0.7 ? 0 : 1;
    else if (k === 'surrender') pick = Math.random() < 0.25 ? 2 : 0;
    else if (k === 'artillery') pick = (G().enemies.filter(e => e.alive).length >= 6) ? 0 : 1;
    else if (k === 'triage') pick = Math.random() < 0.5 ? 1 : 0;
    else if (k === 'defiance') pick = Math.random() < 0.3 ? 0 : 1;
    const opt = cur.options[pick] || cur.options[0];
    const ok = window.BP.Decisions.resolve(pick);
    log('决策选择: ' + (opt && opt.label) + ' -> ' + ok);
  }
  function nearestIed() {
    if (!BP.Jungle || !BP.Jungle.ieds) return null; const p = G().player; let best = null, bd = 3.35;
    for (const ied of BP.Jungle.ieds) { if (ied.removed) continue; const d = Math.hypot(p.pos.x - ied.x, p.pos.z - ied.z); if (d < bd) { bd = d; best = ied; } }
    return best ? { ied: best, d: bd } : null;
  }
  function mortarThreat() {
    if (!BP.Warfare || !BP.Warfare.mortars) return null; const p = G().player; let best = null, bt = 1e9;
    for (const m of BP.Warfare.mortars) { const d = Math.hypot(p.pos.x - m.x, p.pos.z - m.z); if (d < 5.4 && m.t < 2.3 && d < bt) { bt = d; best = m; } }
    return best;
  }
  function nearestBoat() {
    const p = G().player; let best = null, bd = 1e9;
    for (const v of (G().vehicles || [])) { if (!v.alive || v.type !== 'boat' || v.occupied) continue; const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z); if (d < bd) { bd = d; best = v; } }
    return best ? { v: best, d: bd } : null;
  }
  function nearestHeliPad() {
    const p = G().player; let best = null, bd = 1e9;
    for (const v of (G().vehicles || [])) { if (!v.alive || v.type !== 'heli' || v.occupied) continue; const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z); if (d < bd) { bd = d; best = v; } }
    return best ? { v: best, d: bd } : null;
  }
  function evacFrom(m) {
    const p = G().player; B.evadeYaw = angleToFrom(p.pos.x * 2 - m.x, p.pos.z * 2 - m.z, p.pos.x, p.pos.z); B.evadeT = 0.38;
    log('迫击炮规避 -> yaw ' + B.evadeYaw.toFixed(2));
  }

  // ===== 载具操作 =====
  function vehicleStep(st, dt, now) {
    const p = G().player, v = p.vehicleRef; if (!v) return false;
    releaseKeys(); setFire(false); setAds(false); B.adsPulse = false;
    // 热诱弹
    if (v.lockWarn && v.flareCd <= 0 && v.flares > 0) { tap('KeyC'); log('热诱弹'); }
    if (v.type === 'boat') {
      if (st.type === 'kill') {
        let tgt = G().enemies.find(e => e.alive && e.tag === st.targetId);
        if (!tgt) tgt = G().enemies.filter(e => e.alive && (e.isBoat || e.isHeli || e.isJet)).sort((a, b) => Math.hypot(a.pos.x - v.pos.x, a.pos.z - v.pos.z) - Math.hypot(b.pos.x - v.pos.x, b.pos.z - v.pos.z))[0];
        if (!tgt) return true;
        const pt = leadPoint(tgt, 88, 3.4);
        const wantYaw = Math.atan2(-(pt.x - v.pos.x), -(pt.z - v.pos.z));
        const eye = v.pos.y + 1.3; const wantPitch = Math.atan2(pt.y - eye, Math.hypot(pt.x - v.pos.x, pt.z - v.pos.z));
        turnTo(wantYaw, clamp(wantPitch, -0.39, 0.39), dt, 0.9);
        const err = aimErr(wantYaw, clamp(wantPitch, -0.39, 0.39));
        const d = Math.hypot(tgt.pos.x - v.pos.x, tgt.pos.z - v.pos.z);
        if (err < 13) { B.adsPulse = true; }
        if (err < 16 && d < 170) { setFire(true); } else setFire(false);
        if (d > 46) { key('KeyW', true); }
        else if (d < 21) { key('KeyS', true); }
        else { key('KeyW', false); if (d < 38) { key((Math.floor(now / 3) % 2) ? 'KeyD' : 'KeyA', true); } }
        return true;
      }
      if (st.type === 'reach' && (st.point || st.autoBeach)) {
        const tx = st.point[0], tz = st.point[1]; const d = Math.hypot(tx - v.pos.x, tz - v.pos.z);
        const wantYaw = Math.atan2(-(tx - v.pos.x), -(tz - v.pos.z));
        turnTo(wantYaw, 0, dt, 1.0);
        key('KeyW', d > 1.5); key('ShiftLeft', true);
        // 前向 60° 内的海上/空中威胁用 76mm/甲板炮顺手打
        const tgt = G().enemies.filter(e => e.alive && (e.isBoat || e.isHeli || e.isJet)).sort((a, b) => Math.hypot(a.pos.x - v.pos.x, a.pos.z - v.pos.z) - Math.hypot(b.pos.x - v.pos.x, b.pos.z - v.pos.z))[0];
        if (tgt && Math.hypot(tgt.pos.x - v.pos.x, tgt.pos.z - v.pos.z) < 95 && Math.abs(norm(Math.atan2(-(tgt.pos.x - v.pos.x), -(tgt.pos.z - v.pos.z)) - p.yaw)) < 0.65) {
          const pt = leadPoint(tgt, 88, 3.4); const eye = v.pos.y + 1.3; const wantPitch = Math.atan2(pt.y - eye, Math.hypot(pt.x - v.pos.x, pt.z - v.pos.z));
          q().qaLook(p.yaw, clamp(wantPitch, -0.38, 0.38)); B.adsPulse = true; setFire(true);
        }
        return true;
      }
      return true;
    }
    if (v.type === 'heli') {
      if (st.type === 'airclear' || st.fighter) {
        let list = (BP.Director && BP.Director.airTargets) ? BP.Director.airTargets.filter(e => e.alive) : [];
        if (!list.length) list = G().enemies.filter(e => e.alive && (e.isHeli || e.isJet));
        if (!list.length) list = G().enemies.filter(e => e.alive && (e.isHeli || e.isJet || e.isUCAV || e.isKamikaze));
        if (list.length) {
          // 优先最近的、其次在准星附近的
          list.sort((a, b) => Math.hypot(a.pos.x - v.pos.x, a.pos.z - v.pos.z) - Math.hypot(b.pos.x - v.pos.x, b.pos.z - v.pos.z));
          const d0 = Math.hypot(list[0].pos.x - v.pos.x, list[0].pos.z - v.pos.z);
          // 粘性锁定：不因两架敌机距离轻微变化来回切换目标浪费弹道
          let tgt = list[0];
          if (B.airTgt && B.airTgt.alive && (B.airTgt.isHeli || B.airTgt.isJet) && G().enemies.includes(B.airTgt)) {
            const dcur = Math.hypot(B.airTgt.pos.x - v.pos.x, B.airTgt.pos.z - v.pos.z);
            if (dcur < d0 * 1.45 + 6) tgt = B.airTgt;
          }
          B.airTgt = tgt;
          const d = Math.hypot(tgt.pos.x - v.pos.x, tgt.pos.z - v.pos.z);
          // 空战用 30mm 机炮专用前置量（火箭对空仅 4% 伤害，是反地面武器）
          const pt = leadPoint(tgt, 175, 0.8);
          const wantYaw = Math.atan2(-(pt.x - v.pos.x), -(pt.z - v.pos.z));
          const len = Math.hypot(pt.x - v.pos.x, pt.y - (v.pos.y + 0.2), pt.z - v.pos.z) || 1;
          const wantPitch = Math.asin(clamp((pt.y - (v.pos.y + 0.2)) / len, -1, 1));
          turnTo(wantYaw, clamp(wantPitch, -1.25, 1.25), dt, 1.0);
          const err = aimErr(wantYaw, clamp(wantPitch, -1.25, 1.25));
          if (!B.airLogT || now - B.airLogT > 2.5) { B.airLogT = now; log('空战 ' + tgt.displayName + ' d=' + d.toFixed(0) + ' err=' + err.toFixed(1) + ' thp=' + Math.round(tgt.hp) + '/' + Math.round(tgt.maxHp) + ' ammo=' + v.ammo + ' vhp=' + Math.round(v.hp) + ' flares=' + v.flares); }
          if (err < 2.8 && d < 180) setFire(true); else setFire(false);
          // 追近目标缩短弹道飞行时间，远距加力
          key('KeyW', d > 19); key('KeyS', d < 10); key('ShiftLeft', d > 26);
          const wantY = clamp(tgt.pos.y * 0.45 + 10, 10, 34);
          key('Space', v.pos.y < wantY - 1.6); key('ControlLeft', v.pos.y > wantY + 2.6);
          // 导弹告警时侧向机动
          if (v.lockWarn) key((Math.floor(now / 1.2) % 2) ? 'KeyA' : 'KeyD', true);
        } else { key('Space', v.pos.y < 12); key('ControlLeft', v.pos.y > 16); }
        return true;
      }
      if (st.type === 'reach' && st.requireFoot) {
        const tx = st.point[0], tz = st.point[1]; const d = Math.hypot(tx - v.pos.x, tz - v.pos.z);
        if (d > 2.6 && !(d < 6.5 && v.pos.y <= 5.2)) {
          const wantYaw = Math.atan2(-(tx - v.pos.x), -(tz - v.pos.z));
          turnTo(wantYaw, 0, dt, 1.0);
          const wantAlt = d > 9 ? 15 : 7;
          key('Space', v.pos.y < wantAlt - 1); key('ControlLeft', v.pos.y > wantAlt + 2.5);
          key('KeyW', true); key('ShiftLeft', false);
        } else {
          key('KeyW', false); key('KeyS', d < 1.2); key('Space', false); key('ControlLeft', v.pos.y > 1.2);
          if (v.pos.y <= 4.35) tap('KeyF');
        }
        return true;
      }
      // 其他阶段悬停/降落
      key('KeyW', false); key('KeyS', false); key('Space', false); key('ControlLeft', v.pos.y > 2.0);
      return true;
    }
    if (v.type === 'jet') {
      // 简化喷气机：沿目标方向、保持高度，自动 PL-15/机炮
      let list = (G().Director && G().Director.airTargets) ? G().Director.airTargets.filter(e => e.alive) : G().enemies.filter(e => e.alive && (e.isJet || e.isHeli));
      if (list.length) {
        list.sort((a, b) => Math.hypot(a.pos.x - v.pos.x, a.pos.z - v.pos.z) - Math.hypot(b.pos.x - v.pos.x, b.pos.z - v.pos.z));
        const tgt = list[0]; const pt = leadPoint(tgt, 140, 0);
        const wantYaw = Math.atan2(-(pt.x - v.pos.x), -(pt.z - v.pos.z));
        const len = Math.hypot(pt.x - v.pos.x, pt.y - (v.pos.y + 1), pt.z - v.pos.z) || 1;
        const wantPitch = Math.asin(clamp((pt.y - (v.pos.y + 1)) / len, -1, 1));
        turnTo(wantYaw, clamp(wantPitch, -0.9, 0.9), dt, 0.9);
        const err = aimErr(wantYaw, clamp(wantPitch, -0.9, 0.9));
        if (err < 9) { B.adsPulse = true; setFire(true); }
        key('KeyW', true); key('ShiftLeft', true); key('KeyS', false);
        if (v.lockWarn && v.flareCd <= 0 && v.flares > 0) tap('KeyC');
      }
      return true;
    }
    return false;
  }

  B.step = function (dt) {
    const BP = window.BP, G = BP.G, D = BP.Director, p = G.player;
    // 补给三选一弹窗：优先防弹插板/战地急救包，其次指挥链路/穿甲
    if (G.mode === 'requisition' && BP.Warfare) {
      const opts = (BP.Warfare.pending && BP.Warfare.pending.options) || [];
      const pl = G.player || {};
      const order = ((pl.armor == null || pl.maxArmor == null || pl.armor < pl.maxArmor * 0.55) ? ['plates', 'trauma', 'uplink', 'ap', 'adrenaline', 'grenadier'] : ['trauma', 'plates', 'uplink', 'ap', 'adrenaline', 'grenadier']);
      let idx = 0, picked = opts[0];
      for (const want of order) { const i = opts.findIndex(o => o.id === want); if (i >= 0) { idx = i; picked = opts[i]; break; } }
      const ok = BP.Warfare.choose(idx); log('补给三选一: ' + (picked ? picked.name : '?') + ' -> ' + ok);
    }
    if (G.mode !== 'playing' || !p) { releaseKeys(); setFire(false); setAds(false); return { mode: G.mode, done: true, sim: +(G.runTime || 0).toFixed(1), logs: B.logs.splice(0) }; }
    const st = D.stage; if (!st) { releaseKeys(); setFire(false); return { mode: G.mode, done: true, sim: +(G.runTime || 0).toFixed(1), logs: B.logs.splice(0) }; }
    const w = p.weapon; const obj = G.objectivePos; const now = G.runTime; B.taps = []; B.adsPulse = false;
    trackVel(dt);
    if (B.stageSeen !== D.stageIndex) {
      B.stageSeen = D.stageIndex; B.path = []; B.pathT = 0; B.pathStage = -1; B.stageStart = now; B.mem.clear(); B.evadeT = 0; B.rallyStep = 0; B.guardPath = null; B.guardPathT = 0; B.guardStrafeT = 0; B.guardStuck = 0;
      log('stage ' + D.stageIndex + ' ' + st.type + ' ' + st.title);
      if (G.playerIsLeader && !B.planSet && p.cp >= 1 && BP.Director.setPlan) {
        const plan = G.mission === 'blackout' ? 'anvil' : (st.type === 'hack' ? 'ghost' : 'hammer');
        const ok = BP.Director.setPlan(plan); B.planSet = true; log('作战计划: ' + plan + ' -> ' + ok + ' cp=' + p.cp);
      }
      if (st.type === 'airclear' && G.playerIsLeader && p.cp >= 2 && D.useCombo) {
        const ok = D.useCombo('triage'); log('战地急救协同 -> ' + ok + ' hp=' + Math.round(p.hp) + ' cp=' + p.cp);
      }
      B.hStuck = 0; B.hStrafeT = 0; B.hlx = null; B.hlz = null;
    }
    if (p.dead) { releaseKeys(); setFire(false); setAds(false); return Object.assign(summarize(st, null, false, now, dt), { dead: true, done: true }); }
    answerDecision(dt);
    // 载具阶段优先
    if (p.vehicleRef) {
      vehicleStep(st, dt, now);
      if (B.adsPulse) q().qaAds(true);
      q().qaStep(dt);
      if (B.adsPulse) q().qaAds(false);
      for (const c of B.taps) q().qaKey(c, false); B.taps = [];
      return summarize(st, null, false, now, dt);
    }
    // 步行自保
    if (p.hp <= Math.max(55, p.maxHp * 0.64) && p.stims > 0 && p.healing <= 0 && now - B.lastStimT > 1.2) { tap('KeyH'); B.lastStimT = now; log('使用刺激剂 hp=' + Math.round(p.hp) + ' stims=' + p.stims); }
    if (w && w.state === 'ready' && w.ammo < w.s.mag && w.reserve > 0 && (w.ammo === 0 || w.ammo <= 3)) tap('KeyR');

    // 载具阶段专用：走到快艇/直升机旁按 F
    if (st.type === 'kill' && st.targetId === 'flagship' && !p.vehicleRef) {
      const nb = nearestBoat();
      if (nb) {
        if (nb.d < 12.2) { releaseKeys(); setFire(false); setAds(false); tap('KeyF'); log('登乘快艇 F d=' + nb.d.toFixed(1)); }
        else {
          const tx = nb.v.pos.x - 10, tz = nb.v.pos.z;
          if (B.pathT <= 0 || !B.path.length) computePath(tx, tz);
          while (B.path.length > 1 && Math.hypot(B.path[0].x - p.pos.x, B.path[0].z - p.pos.z) < 1.5) B.path.shift();
          const wp = B.path[0] || { x: tx, z: tz }; turnTo(angTo(wp.x, wp.z), 0, dt); key('KeyW', true); key('ShiftLeft', true);
        }
        q().qaStep(dt); for (const c of B.taps) q().qaKey(c, false); B.taps = []; return summarize(st, null, true, now, dt);
      }
    }
    if (st.type === 'airclear' && !p.vehicleRef) {
      const nh = nearestHeliPad();
      if (nh) {
        if (!B.airStrikeDone) {
          B.airStrikeDone = true;
          // v0.16.1: 新支援 —— Tab 指挥台制空清扫（3 CP，固定 3 秒后清扫全部空中威胁）
          if (BP.JointOps && p.cp >= 3) {
            const okCall = BP.JointOps.call('airclear', p.pos.x, p.pos.z);
            log('呼叫制空清扫 -> ' + okCall + ' cp=' + p.cp + ' air=' + BP.JointOps.airThreatCount());
            B.airSweepCalled = okCall;
          }
          if (p.skillCd <= 0) tap('KeyE');
          const airs = G.enemies.filter(e => e.alive && (e.isHeli || e.isJet)).sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z));
          const at = airs[0];
          if (at) {
            q().qaLook(Math.atan2(-(at.pos.x - p.pos.x), -(at.pos.z - p.pos.z)), 0.25);
            if (G.playerIsLeader && D.useCombo) { const ok = D.useCombo('blitz'); log('协同突击(对空) -> ' + ok + ' 目标=' + at.displayName); }
            if (G.playerIsLeader && p.cp >= 1) { const ok = D.issueCommand('focus'); log('全队集火空中目标 -> ' + ok + ' ' + at.displayName); }
          }
        }
        if (nh.d < 6.6 && !B.airSweepCalled) { releaseKeys(); setFire(false); setAds(false); tap('KeyF'); log('登乘直升机 F d=' + nh.d.toFixed(1)); }
        else {
          // 骇入终端时下蹲过，离开前先起身，否则蹲姿慢跑会被空袭拖死
          if (p.crouched && now > (B.standT || 0)) { B.standT = now + 0.5; tap('KeyC'); log('起身前往直升机'); }
          const tx = nh.v.pos.x, tz = nh.v.pos.z;
          if (B.pathT <= 0 || !B.path.length) { computePath(tx, tz); B.pathT = 1.5; log('奔向直升机 d=' + nh.d.toFixed(1) + ' pathN=' + B.path.length + ' wp0=' + B.path[0].x.toFixed(1) + ',' + B.path[0].z.toFixed(1)); }
          while (B.path.length > 1 && Math.hypot(B.path[0].x - p.pos.x, B.path[0].z - p.pos.z) < 1.5) B.path.shift();
          const wp = B.path[0] || { x: tx, z: tz };
          B.pathT -= dt; turnTo(angTo(wp.x, wp.z), 0, dt); key('KeyW', true); key('ShiftLeft', true);
          if (B.hStrafeT > 0) { B.hStrafeT -= dt; key(B.hStrafeDir, true); }
          else {
            const mv = Math.hypot(p.pos.x - (B.hlx == null ? p.pos.x : B.hlx), p.pos.z - (B.hlz == null ? p.pos.z : B.hlz));
            if (mv < 0.06) B.hStuck += dt; else B.hStuck = Math.max(0, B.hStuck - dt * 0.6);
            if (B.hStuck > 0.45) { B.hStuck = 0; B.hStrafeT = 0.5; B.hStrafeDir = (Math.floor(now * 3) % 2) ? 'KeyA' : 'KeyD'; B.pathT = 0; if (B.path.length > 1) B.path.shift(); log('奔直升机绕障 wp=' + wp.x.toFixed(1) + ',' + wp.z.toFixed(1) + ' d=' + nh.d.toFixed(1)); }
          }
          B.hlx = p.pos.x; B.hlz = p.pos.z;
        }
        q().qaStep(dt); for (const c of B.taps) q().qaKey(c, false); B.taps = []; return summarize(st, null, true, now, dt);
      }
    }
    // IED 拆除：靠近 3.35m 停下按 F（0.42s 拆除）；先离开抢滩遗留快艇的登乘半径，避免 F 误登艇
    const nbFoot = nearestBoat();
    const boatGuard = !!(nbFoot && nbFoot.d < 12.9 && D.stageIndex >= 3);
    if (boatGuard) {
      // 抢滩后先沿北侧安全路线离开快艇登乘半径，避免按 F 误登艇；同时绕开滩头诡雷
      releaseKeys(); setFire(false); setAds(false);
      const rally = [[100.0, 67.6], [104.5, 64.8], [110.6, 61.8]];
      if (B.rallyStep == null) B.rallyStep = 0;
      while (B.rallyStep < rally.length - 1 && Math.hypot(p.pos.x - rally[B.rallyStep][0], p.pos.z - rally[B.rallyStep][1]) < 2.8) B.rallyStep++;
      const rp = rally[Math.min(B.rallyStep, rally.length - 1)];
      const rpD = Math.hypot(p.pos.x - rp[0], p.pos.z - rp[1]);
      if (!B.guardPath || B.guardPathFor !== B.rallyStep || now > (B.guardPathT || 0) || !B.guardPath.length) {
        computePath(rp[0], rp[1]); B.guardPath = B.path.slice(); B.guardPathFor = B.rallyStep; B.guardPathT = now + 1.0;
      }
      while (B.guardPath.length > 1 && Math.hypot(B.guardPath[0].x - p.pos.x, B.guardPath[0].z - p.pos.z) < 1.6) B.guardPath.shift();
      const wp = B.guardPath[0] || { x: rp[0], z: rp[1] };
      turnTo(angTo(wp.x, wp.z), 0, dt); key('KeyW', true); key('ShiftLeft', true);
      if (B.guardStrafeT > 0) { B.guardStrafeT -= dt; key(B.guardStrafeDir, true); }
      else {
        const moved = Math.hypot(p.pos.x - (B.guardLX || p.pos.x), p.pos.z - (B.guardLZ || p.pos.z));
        if (moved < 0.07) B.guardStuck = (B.guardStuck || 0) + dt; else B.guardStuck = Math.max(0, (B.guardStuck || 0) - dt * 0.6);
        if (B.guardStuck > 0.45) { B.guardStuck = 0; B.guardStrafeT = 0.55; B.guardStrafeDir = (Math.floor(now * 3) % 2) ? 'KeyA' : 'KeyD'; B.guardPathT = 0; log('登乘区绕障 d=' + nbFoot.d.toFixed(1) + ' wp=' + wp.x.toFixed(1) + ',' + wp.z.toFixed(1)); }
      }
      B.guardLX = p.pos.x; B.guardLZ = p.pos.z;
      if (!B._lastGuardLog || now - B._lastGuardLog > 1.8) { B._lastGuardLog = now; log('离开登乘区 d=' + nbFoot.d.toFixed(1) + ' 前往 ' + rp + ' wp=' + wp.x.toFixed(1) + ',' + wp.z.toFixed(1) + ' rpD=' + rpD.toFixed(1)); }
      q().qaStep(dt); for (const c of B.taps) q().qaKey(c, false); B.taps = [];
      return summarize(st, null, true, now, dt);
    }
    // 战地补给箱：靠近 2.45m 停下按 F 0.5 秒开箱（优先前哨/村落箱）
    if (BP.Warfare && BP.Warfare.crates && D.stageIndex >= 2) {
      let nc = null, ncd = 2.45;
      for (const c of BP.Warfare.crates) { if (c.opened) continue; const dc = Math.hypot(p.pos.x - c.x, p.pos.z - c.z); if (dc < ncd) { ncd = dc; nc = c; } }
      if (nc) {
        releaseKeys(); setFire(false); setAds(false); key('KeyF', true);
        if (!B._lastCrateLog || now - B._lastCrateLog > 1.5) { B._lastCrateLog = now; log('开启补给箱 ' + nc.title + ' d=' + ncd.toFixed(1)); }
        q().qaStep(dt); for (const c of B.taps) q().qaKey(c, false); B.taps = [];
        return summarize(st, null, false, now, dt);
      }
    }
    const ied = nearestIed();
    if (ied) {
      releaseKeys(); setFire(false); setAds(false); key('KeyF', true); key('KeyC', false);
      if (now - B.fuseLog > 1.2) { B.fuseLog = now; log('拆诡雷 d=' + ied.d.toFixed(2)); }
      q().qaStep(dt); for (const c of B.taps) q().qaKey(c, false); B.taps = [];
      return summarize(st, null, false, now, dt);
    }
    // 迫击炮规避
    const mth = mortarThreat();
    if (B.evadeT > 0) {
      B.evadeT -= dt; turnTo(B.evadeYaw, 0, dt, 1.15); key('KeyW', true); key('ShiftLeft', true); setFire(false); setAds(false); key('KeyF', false);
      q().qaStep(dt); for (const c of B.taps) q().qaKey(c, false); B.taps = [];
      return summarize(st, null, true, now, dt);
    } else if (mth) { evacFrom(mth); key('KeyW', true); key('ShiftLeft', true); q().qaStep(dt); return summarize(st, null, true, now, dt); }

    const objD = obj ? Math.hypot(p.pos.x - obj.x, p.pos.z - obj.z) : 1e9;
    const inHack = st.type === 'hack' && objD <= 1.25;
    const maxD = (st.type === 'kill' || st.type === 'boss') ? 64 : (st.type === 'hack' ? 18 : 46);
    const rushToBoat = (D.stageIndex === 0 && st.type === 'reach') || (st.type === 'kill' && st.targetId === 'flagship');
    let tgt = rushToBoat ? (st.type === 'kill' ? null : findTarget(st, 11, now)) : findTarget(st, maxD, now, st.type === 'hack' && objD < 8.0 && objD > 1.25);
    if (G.mission === 'tidal' || G.mission === 'tempest' || G.mission === 'fortress' || G.mission === 'skies') {
      if (st.type === 'hack' && (objD > 8.0 || inHack)) tgt = null; // 渗透阶段：先冲终端，入前哨后清近身守军再骇入
      if (st.type === 'reach' && (st.requireFoot || D.stageIndex === 0) && objD > 1.4) tgt = null;
    }
    const capContested = st.type === 'capture' && (D.contested || 0) > 0;
    const inHold = (st.type === 'extract' || st.type === 'extract_hold' || st.type === 'defend' || (st.type === 'capture' && !capContested)) && objD <= (st.radius || 4.4) - 0.4;
    let moving = false;
    if (tgt) {
      const wantYaw = angTo(tgt.pt.x, tgt.pt.z); const eye = eyeY(p);
      const len = Math.hypot(tgt.pt.x - p.pos.x, tgt.pt.y - eye, tgt.pt.z - p.pos.z) || 1;
      const wantPitch = Math.asin(clamp((tgt.pt.y - eye) / len, -1, 1));
      turnTo(wantYaw, wantPitch, dt);
      const errDeg = aimErr(wantYaw, wantPitch);
      const allow = 0.45 + tgt.d * 0.02 + ((tgt.e.isHeli || tgt.e.isJet) ? 1.2 : 0) + (B.moving ? 0.5 : 0) + (p.injury >= 2 ? 0.9 : 0);
      setAds(tgt.d <= 48);
      B.burstT = (B.burstT || 0) - dt; B.burstOff = (B.burstOff || 0) - dt;
      if (B.burstOff > 0) setFire(false);
      else if (B.burstT <= 0) { B.burstT = tgt.d < 30 ? rand(0.35, 0.55) : rand(0.1, 0.16); B.burstOff = tgt.d < 30 ? rand(0.22, 0.38) : rand(0.4, 0.6); setFire(false); }
      else setFire(errDeg < allow * 2.2 && w.ammo > 0 && w.state === 'ready');
      const bossy = tgt.e.isBoss || tgt.e.isVehicle || tgt.e.maxHp >= 150;
      B.strafeT = (B.strafeT || 0) - dt;
      if (B.strafeT <= 0) { B.strafeT = rand(0.9, 1.6); B.strafeDir = Math.random() < 0.5 ? 'KeyA' : 'KeyD'; }
      if (bossy && tgt.d < 14) { key('KeyS', true); key('KeyA', false); key('KeyD', false); }
      else if (tgt.d > 9 && !bossy) { key('KeyS', false); key(B.strafeDir, true); key(B.strafeDir === 'KeyA' ? 'KeyD' : 'KeyA', false); }
      else { key('KeyS', false); key('KeyA', false); key('KeyD', false); }
      key('KeyW', false); key('ShiftLeft', false);
      if (p.skillCd <= 0 && !p.dead) tap('KeyE');
      if (G.playerIsLeader && !rushToBoat) {
        const strong = tgt.e.isBoss || tgt.e.isVehicle || tgt.e.tag === 'hvt' || tgt.e.tag === 'jungleBoss' || tgt.e.maxHp >= 150;
        if (strong && now - B.lastFocusT > 20 && p.cp >= 2) { const ok = D.issueCommand('focus'); B.lastFocusT = now; log('指令 集火 ' + tgt.e.displayName + ':' + ok); }
        if (p.cp >= 2 && now - B.lastDroneT > 14 && (strong || st.type !== 'hack')) { if ((D.droneStrikeCd || 0) <= 0 && !G.jammerActive) { const ok = D.issueCommand('drone'); B.lastDroneT = now; log('指令 无人机打击:' + ok); } }
        if (strong && p.cp >= 6 && now - B.lastComboT > 35 && D.useCombo) { const cd = G.squadComboCd || {}; if ((cd.swarm || 0) <= 0) { const ok = D.useCombo('swarm'); B.lastComboT = now; log('协同 蜂群突击:' + ok); } }
      }
    } else {
      setFire(false); setAds(false); B.burstT = 0; B.burstOff = 0;
      if (w && w.state === 'ready' && w.ammo < w.s.mag && w.reserve > 0 && w.ammo <= Math.max(4, w.s.mag * 0.3)) tap('KeyR');
      if (inHack && !boatGuard) {
        key('KeyW', false); key('ShiftLeft', false); key('KeyF', true); key('KeyC', true);
      } else if (inHold) {
        key('KeyW', false); key('ShiftLeft', false); key('KeyF', false); key('KeyC', true);
        const th = G.enemies.find(e => e.alive && B.mem.has(e.id || e.displayName));
        if (th) turnTo(angTo(th.pos.x, th.pos.z), 0, dt);
      } else {
        key('KeyF', false); key('KeyS', false); key('KeyA', false); key('KeyD', false); key('KeyC', false);
        let tx, tz;
        if (st.type === 'kill' || st.type === 'boss') {
          const t2 = G.enemies.find(e => e.alive && (e.tag === st.targetId || (st.type === 'boss' && e.isBoss)));
          if (t2) { tx = t2.pos.x; tz = t2.pos.z; } else if (obj) { tx = obj.x; tz = obj.z; }
        } else if (st.type === 'capture' && obj && (D.contested || 0) > 0) {
          let near = null, nd = 1e9;
          for (const e of G.enemies) { if (!e.alive) continue; const de = Math.hypot(e.pos.x - st.point[0], e.pos.z - st.point[1]); if (de < (st.radius || 5) + 2.5) { const dp = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (dp < nd) { nd = dp; near = e; } } }
          if (near) { tx = near.pos.x; tz = near.pos.z; } else if (obj) { tx = obj.x; tz = obj.z; }
        } else if (obj) { tx = obj.x; tz = obj.z; }
        if (tx != null) {
          if (!obj || B.pathT <= 0 || !B.path.length || B.pathStage !== D.stageIndex || Math.hypot(B.path[B.path.length - 1].x - tx, B.path[B.path.length - 1].z - tz) > 2.5) {
            computePath(tx, tz); B.pathStage = D.stageIndex;
          }
          while (B.path.length > 1 && Math.hypot(B.path[0].x - p.pos.x, B.path[0].z - p.pos.z) < 1.7) B.path.shift();
          const wp = B.path[0] || { x: tx, z: tz };
          turnTo(angTo(wp.x, wp.z), 0, dt); key('KeyW', true); key('ShiftLeft', true); moving = true;
        }
      }
    }
    if (st.type !== 'hack' || boatGuard) key('KeyF', false);
    if (moving) {
      const moved = Math.hypot(p.pos.x - B.lastX, p.pos.z - B.lastZ);
      if (moved < 0.12) B.stuckT = (B.stuckT || 0) + dt; else B.stuckT = Math.max(0, (B.stuckT || 0) - dt * 0.5);
      if (B.stuckT > 1.0) { B.stuckT = 0; B.pathT = 0; if (B.path.length > 1) B.path.shift(); tap('Space'); tap('KeyD'); log('stuck at ' + p.pos.x.toFixed(1) + ',' + p.pos.z.toFixed(1)); }
    } else B.stuckT = 0;
    B.lastX = p.pos.x; B.lastZ = p.pos.z; B.pathT -= dt; B.moving = moving;
    q().qaStep(dt);
    for (const c of B.taps) q().qaKey(c, false);
    B.taps = [];
    return summarize(st, tgt, moving, now, dt);
  };

  B.run = function (totalDt, n) {
    let last = null, logs = [];
    const sub = totalDt / (n || 1);
    for (let i = 0; i < (n || 1); i++) {
      const r = B.step(sub);
      if (r && r.logs) { for (const l of r.logs) logs.push(l); }
      last = r;
      if (r && (r.done || r.dead)) break;
    }
    if (last) last.logs = logs;
    return last;
  };
  function summarize(st, tgt, moving, now, dt) {
    const G = BP.G, D = BP.Director, p = G.player, obj = G.objectivePos;
    const v = p.vehicleRef;
    return {
      sim: +G.runTime.toFixed(1), mode: G.mode, stage: D.stageIndex, stageType: D.stage ? D.stage.type : null,
      progress: +(D.progress || 0).toFixed(3), hp: Math.round(p.hp), armor: Math.round(p.armor), stims: p.stims,
      veh: v ? v.type : null, vhp: v ? Math.round(v.hp) : null, vammo: v ? v.ammo : null, flares: v ? v.flares : null,
      ammo: p.weapon ? p.weapon.ammo : 0, reserve: p.weapon ? p.weapon.reserve : 0,
      pos: [+p.pos.x.toFixed(1), +p.pos.z.toFixed(1)], vy: v ? +v.pos.y.toFixed(1) : null,
      objD: obj ? +Math.hypot(p.pos.x - obj.x, p.pos.z - obj.z).toFixed(1) : null,
      enemies: G.enemies.filter(e => e.alive).length, target: tgt ? tgt.e.displayName : null, tgtD: tgt ? +tgt.d.toFixed(1) : null,
      airLeft: (D.airTargets || []).filter(e => e.alive).length,
      kills: p.stats.kills, shots: p.stats.shots, hits: p.stats.hits, cp: p.cp,
      alliesDown: G.allies.filter(a => a.downed || !a.alive).length, dead: !!p.dead, moving: moving || !!v,
      logs: B.logs.splice(0)
    };
  }
})();
'''

MISSION = sys.argv[1] if len(sys.argv) > 1 else 'tidal'
MAX_SEC = float(sys.argv[2]) if len(sys.argv) > 2 else 480.0
TAG = sys.argv[3] if len(sys.argv) > 3 else 'v17_' + MISSION
SQUAD = int(sys.argv[4]) if len(sys.argv) > 4 else 18
DT = 0.1
SEED = {'silent': [], 'harbor': ['silent'], 'blackout': ['silent', 'harbor'], 'tidal': ['silent', 'harbor', 'blackout'],
        'tempest': ['silent', 'harbor', 'blackout', 'tidal'], 'fortress': ['silent', 'harbor', 'blackout', 'tidal', 'tempest'],
        'skies': ['silent', 'harbor', 'blackout', 'tidal', 'tempest', 'fortress']}.get(MISSION, ['silent', 'harbor', 'blackout'])

with open_page('file://' + ROOT + '/BREACH_PROTOCOL.html?lang=zh', width=1280, height=800) as pg:
    pg.wait_for_timeout(1500)
    print('boot', pg.evaluate('({booted:window.__BP.booted,v:BP.VERSION,errs:__BP.errors.length})'), flush=True)
    seed_js = "(() => { const p=BP.G.save.progress; p.completed={}; " + ''.join([f"p.completed.{m}=true;" for m in SEED]) + \
              f" p.squadSize={SQUAD}; p.playerSlot=0; p.level=6; p.xp=775; p.threat=3; p.deployCount=36; p.fails=26; p.totalMissions={len(SEED)}; BP.setSquadSize({SQUAD}); BP.saveNow(); return {{completed:{{...p.completed}},squad:p.squadSize,slot:p.playerSlot,diff:BP.G.save.settings.difficulty,op:BP.G.save.selectedOperator}}; }})()"
    print('seed', pg.evaluate(seed_js), flush=True)
    print('start', pg.evaluate(f"__BP.qaStart('{MISSION}',0,{{lockBypass:true}})"), flush=True)
    pg.wait_for_timeout(900)
    print('launched', pg.evaluate("({mode:BP.G.mode,mission:BP.G.mission,stage:BP.Director.stageIndex,allies:BP.G.allies.length,cp:BP.G.player.cp,maxCp:BP.G.player.maxCp})"), flush=True)
    pg.evaluate(BOT_JS)
    t0 = time.time(); last_print = -99; events = []; final = None; last_stage = -1; shots = 0
    for i in range(int(MAX_SEC / DT) + 40):
        try:
            r = pg.evaluate(f'window.__bot.run({DT}, 3)')
        except Exception as ex:
            print('EVAL ERROR', ex, flush=True); break
        if r.get('done') and not r.get('dead'):
            final = r; print('DONE mode=', r.get('mode'), flush=True); break
        if r.get('stage') != last_stage:
            last_stage = r.get('stage'); shots += 1
            try: pg.screenshot(path=f'{SHOTS}/{TAG}_stage{last_stage}.png')
            except Exception: pass
        for l in r.get('logs', []):
            events.append({'t': r['sim'], 'log': l}); print(f"[{r['sim']:6.1f}s] {l}", flush=True)
        if r['sim'] - last_print >= 5.0 or r['dead']:
            last_print = r['sim']
            print(f"[{r['sim']:6.1f}s] st{r['stage']}/{r['stageType']} p={r['progress']} hp={r['hp']}+{r['armor']} veh={r['veh']}/{r['vhp']} ammo={r['ammo']}/{r['reserve']} pos={r['pos']} vy={r['vy']} objD={r['objD']} en={r['enemies']} air={r['airLeft']} tgt={r['target']}@{r['tgtD']} K={r['kills']} hit={r['hits']}/{r['shots']} cp={r['cp']} down={r['alliesDown']}", flush=True)
        if r.get('dead'):
            for _ in range(25):
                rr = pg.evaluate('({mode:BP.G.mode,result:BP.G.result?{success:BP.G.result.success,rating:BP.G.result.rating,score:BP.G.result.score}:null})')
                if rr['mode'] == 'results': break
                pg.wait_for_timeout(100)
            final = {'mode': rr['mode'], 'dead': True}; break
        if r['mode'] == 'results':
            final = r; break
    pg.wait_for_timeout(400)
    snap = pg.evaluate('window.__BP.snapshot()')
    res = pg.evaluate('({mode:BP.G.mode,result:BP.G.result?{success:BP.G.result.success,rating:BP.G.result.rating,score:BP.G.result.score,time:BP.G.result.time,kills:BP.G.result.kills,headshots:BP.G.result.headshots,accuracy:BP.G.result.accuracy,damage:BP.G.result.damage,damageTaken:BP.G.result.damageTaken,objectives:BP.G.result.objectives,assists:BP.G.result.assists,allyDowns:BP.G.result.allyDowns,bossKills:BP.G.result.bossKills,nextMission:BP.G.result.nextMission,nextMissionName:BP.G.result.nextMissionName,cpSpent:BP.G.result.cpSpent}:null,errs:window.__BP.errors.slice(0,3)})')
    try: pg.screenshot(path=f'{SHOTS}/{TAG}_end.png')
    except Exception: pass
    summary = {'mission': MISSION, 'tag': TAG, 'squad': SQUAD, 'real_elapsed': round(time.time() - t0, 1), 'final': final, 'result': res,
               'player': snap.get('player'), 'stageIndex': snap.get('stageIndex'), 'stageType': snap.get('stageType'), 'stageTitle': snap.get('stageTitle'),
               'stats': snap.get('stats'), 'squadStats': snap.get('squadStats'), 'enemiesAlive': snap.get('enemiesAlive'), 'events': events[-120:]}
    open(f'{ROOT}/qa/{TAG}_result.json', 'w').write(json.dumps(summary, ensure_ascii=False, indent=2))
    print('FINAL', json.dumps({'result': res.get('result'), 'errs': res.get('errs'), 'real_elapsed': summary['real_elapsed'], 'stage': snap.get('stageIndex'), 'stageTitle': snap.get('stageTitle')}, ensure_ascii=False), flush=True)
    print('errors', len(pg.errors), pg.errors[:3], flush=True)