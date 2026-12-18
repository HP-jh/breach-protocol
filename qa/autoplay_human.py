"""人类水平自动试玩：0.25s 反应 + ≈100° 视野 + 转向限速 + 瞄准误差 + 点射 + 会读决策卡
用法: python3 qa/autoplay_human.py <missionId> <maxSec> <tag>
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
    held: new Set(), taps: [], firing: false, ads: false, path: [], pathT: 0, pathStage: -1,
    lastX: 0, lastZ: 0, lastFocusT: -99, lastDroneT: -99, lastComboT: -99, lastStimT: -99,
    stageSeen: -1, moving: false, logs: [],
    // ==== 人类模型 ====
    REACT: 0.25,        // 看到目标到能开枪的反应时间
    FOV: 50 * Math.PI / 180,  // 半视野 50° → 约 100° 视野
    YAW_RATE: 260 * Math.PI / 180,   // 转视角速度上限
    PITCH_RATE: 150 * Math.PI / 180,
    mem: new Map(),     // 敌人记忆: id -> {seen, first, last:{x,y,z}}
    tgt: null, tgtAcq: 0, aimErr: 0, aimRoll: 0, burstT: 0, burstOff: 0,
    noise: { yaw: 0, pitch: 0 }, noiseRoll: 0,
    decWaited: 0, decTarget: -1, decDelay: 0,
  };
  const q = () => window.__BP;
  function G() { return window.BP.G; }
  function log(s) { B.logs.push(s); if (B.logs.length > 80) B.logs.shift(); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function key(code, on) {
    if (on) { if (!B.held.has(code)) { B.held.add(code); q().qaKey(code, true); } }
    else { if (B.held.has(code)) { B.held.delete(code); q().qaKey(code, false); } }
  }
  function setFire(on) { if (on !== B.firing) { B.firing = on; q().qaFire(on); } }
  function setAds(on) { if (on !== B.ads) { B.ads = on; q().qaAds(on); } }
  B.release = () => { for (const c of [...B.held]) key(c, false); setFire(false); setAds(false); };
  function tap(code) { q().qaKey(code, true); B.taps.push(code); }
  function eyeY(p) { return p.pos.y + (p.eyeHeight || 1.68); }
  function norm(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
  function angTo(x, z) { const p = G().player; return Math.atan2(-(x - p.pos.x), -(z - p.pos.z)); }
  function inFov(x, z) { const p = G().player; return Math.abs(norm(angTo(x, z) - p.yaw)) <= B.FOV; }
  // 人类转向：限速 + 抖动，不做瞬移瞄准
  function turnTo(wantYaw, wantPitch, dt) {
    const p = G().player;
    const dy = norm(wantYaw - p.yaw), dp = wantPitch - p.pitch;
    const maxY = B.YAW_RATE * dt, maxP = B.PITCH_RATE * dt;
    let y = p.yaw + (Math.abs(dy) <= maxY ? dy : Math.sign(dy) * maxY);
    let pi = p.pitch + (Math.abs(dp) <= maxP ? dp : Math.sign(dp) * maxP);
    B.noiseRoll -= dt;
    if (B.noiseRoll <= 0) { B.noiseRoll = 0.22; B.noise.yaw = rand(-1, 1) * 0.006; B.noise.pitch = rand(-1, 1) * 0.004; }
    y += B.noise.yaw; pi += B.noise.pitch;
    q().qaLook(norm(y), Math.max(-1.35, Math.min(1.35, pi)));
  }
  function lookYaw(wantYaw, dt) { turnTo(wantYaw, G().player.pitch, dt); }
  function aimErrorDeg(t, dist, moving) {
    return 0.35 + dist * 0.018 + (t.e.isVehicle || t.e.isHeli || t.e.isJet ? 0.9 : 0) + (moving ? 0.5 : 0) + (G().player.injury >= 2 ? 0.8 : 0);
  }
  function clearTo(x, y, z) { const p = G().player; return !BP.lineBlocked(p.pos.x, eyeY(p), p.pos.z, x, y, z, 0); }
  function aimPoint(e, head) {
    if (e.isVehicle) return { x: e.pos.x, y: e.pos.y + 1.6, z: e.pos.z };
    if (e.isBoat) return { x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z };
    if (e.isUCAV || e.def.fly) return { x: e.pos.x, y: e.pos.y, z: e.pos.z };
    const sc = (e.def && e.def.scale) || 1;
    return { x: e.pos.x, y: e.pos.y + (head ? 1.77 : 1.18) * sc, z: e.pos.z };
  }
  // 只认“看得到”的敌人：距离 + 视野锥 + 视线 + 反应延迟
  function findTarget(st, maxD, now) {
    const p = G().player; let best = null, bestScore = 1e9, bestPt = null, bestDist = 0;
    const seenIds = new Set();
    for (const e of G().enemies) {
      if (!e.alive) continue;
      seenIds.add(e.id || e.displayName);
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z; const d = Math.hypot(dx, dz);
      const lim = maxD + (e.def.fly ? 14 : 0); if (d > lim) continue;
      let pt = aimPoint(e, false);
      if (!clearTo(pt.x, pt.y, pt.z)) {
        if (!e.def.fly && !e.isVehicle && !e.isBoat) { const hp = aimPoint(e, true); if (clearTo(hp.x, hp.y, hp.z)) pt = hp; else continue; } else continue;
      }
      // 视野判定（用目标点水平方向）
      if (!inFov(e.pos.x, e.pos.z)) continue;
      let m = B.mem.get(e.id || e.displayName);
      if (!m) { m = { first: now, last: now, pos: { x: e.pos.x, y: e.pos.y, z: e.pos.z } }; B.mem.set(e.id || e.displayName, m); }
      m.last = now; m.pos = { x: e.pos.x, y: e.pos.y, z: e.pos.z };
      if (now - m.first < B.REACT) continue;   // 反应时间内不开枪
      let score = d;
      if (st.type === 'kill' && e.tag === st.targetId) score -= 100;
      if (st.type === 'capture' && st.point) { const de = Math.hypot(e.pos.x - st.point[0], e.pos.z - st.point[1]); if (de < (st.radius || 5) + 1.2) score -= 25; }
      if (e.isKamikaze) score -= 18;
      if (e.tag === 'hvt' || e.isBoss) score -= 6;
      if (e.type === 'sniper') score -= 12;
      if (e.isHeli || e.isJet || e.isUCAV) score += 5;
      if (score < bestScore) { bestScore = score; best = e; bestPt = pt; bestDist = d; }
    }
    for (const k of [...B.mem.keys()]) if (!seenIds.has(k)) B.mem.delete(k);   // 丢失即遗忘
    return best ? { e: best, pt: bestPt, d: bestDist, score: bestScore } : null;
  }
  function computePath(tx, tz) {
    const p = G().player;
    const pts = BP.navFindPath({ x: p.pos.x, z: p.pos.z }, { x: tx, z: tz });
    B.path = pts && pts.length ? pts : [{ x: tx, z: tz }];
    B.pathT = 2.2;
  }
  // 决策卡：读卡需要时间（1~2.2s），按玩家式偏好选
  function answerDecision(dt, st, obj, objD) {
    const D = G().decisions ? G().decisions : null;
    const cur = window.BP.Decisions && window.BP.Decisions.current;
    if (!cur) { B.decWaited = 0; B.decTarget = -1; return; }
    if (B.decTarget !== cur.id) { B.decTarget = cur.id; B.decWaited = 0; B.decDelay = rand(1.0, 2.2); log('决策卡: ' + cur.title + ' / ' + cur.kind); }
    B.decWaited += dt;
    if (B.decWaited < B.decDelay) return;
    let pick = 0;
    const k = cur.kind;
    if (k === 'wounded') pick = (objD > 26 && Math.random() < 0.35) ? 1 : 0;   // 赶时间才就地止血，绝不上来就放弃
    else if (k === 'surrender') pick = Math.random() < 0.25 ? 2 : 0;
    else if (k === 'artillery') pick = (G().enemies.filter(e => e.alive).length >= 6 && objD < 40) ? 0 : 1;
    else if (k === 'defiance') pick = Math.random() < 0.3 ? 0 : 1;
    else if (k === 'triage') pick = Math.random() < 0.5 ? 1 : 0;
    const opt = cur.options[pick] || cur.options[0];
    const ok = window.BP.Decisions.resolve(pick);
    log('决策选择: ' + (opt && opt.label) + ' -> ' + ok);
  }

  B.step = function (dt) {
    const BP = window.BP, G = BP.G, D = BP.Director, p = G.player;
    if (G.mode !== 'playing' || !p) { B.release(); return { mode: G.mode, done: true }; }
    const st = D.stage; if (!st) { B.release(); return { mode: G.mode, done: true }; }
    const w = p.weapon; const obj = G.objectivePos;
    const now = G.runTime; B.taps = [];
    if (B.stageSeen !== D.stageIndex) { B.stageSeen = D.stageIndex; B.path = []; B.pathT = 0; B.pathStage = -1; B.stageStart = now; B.mem.clear(); log('stage ' + D.stageIndex + ' ' + st.type + ' ' + st.title); }
    const objD0 = obj ? Math.hypot(p.pos.x - obj.x, p.pos.z - obj.z) : 1e9;
    answerDecision(dt, st, obj, objD0);
    // ---- self-care ----
    if (p.hp <= 48 && p.stims > 0 && p.healing <= 0 && now - B.lastStimT > 1.5) { tap('KeyH'); B.lastStimT = now; }
    if (w.state === 'ready' && w.ammo < w.s.mag && w.reserve > 0 && (w.ammo === 0 || w.ammo <= 3)) { tap('KeyR'); }
    // ---- target ----
    const maxD = (st.type === 'kill' || st.type === 'boss') ? 62 : 44;
    const tgt = findTarget(st, maxD, now);
    const objD = objD0;
    const inHack = st.type === 'hack' && objD <= (st.radius || 3.2) - 0.25;
    const capContested = st.type === 'capture' && (D.contested || 0) > 0;
    const inHold = (st.type === 'extract' || st.type === 'extract_hold' || st.type === 'defend' || (st.type === 'capture' && !capContested)) && objD <= (st.radius || 4.4) - 0.45;
    let moving = false;
    if (tgt) {
      const wantYaw = angTo(tgt.pt.x, tgt.pt.z);
      const p2 = p.pos, eye = eyeY(p);
      const len = Math.hypot(tgt.pt.x - p2.x, tgt.pt.y - eye, tgt.pt.z - p2.z) || 1;
      const wantPitch = Math.asin(Math.max(-1, Math.min(1, (tgt.pt.y - eye) / len)));
      turnTo(wantYaw, wantPitch, dt);
      const errDeg = Math.abs(norm(wantYaw - p.yaw)) * 180 / Math.PI + Math.abs(wantPitch - p.pitch) * 180 / Math.PI;
      const allow = aimErrorDeg(tgt, tgt.d, B.moving);
      setAds(tgt.d <= 46);
      // 点射：近距 0.45s 连发 / 0.3s 间隔，远距单发
      B.burstT -= dt; B.burstOff -= dt;
      if (B.burstOff > 0) setFire(false);
      else if (B.burstT <= 0) { B.burstT = tgt.d < 30 ? rand(0.35, 0.55) : rand(0.1, 0.16); B.burstOff = tgt.d < 30 ? rand(0.22, 0.38) : rand(0.4, 0.6); setFire(false); }
      else setFire(errDeg < allow && w.ammo > 0 && w.state === 'ready');
      // 人类走位：贴脸的重装/BOSS 会边打边退，并左右横移，不站桩送死
      const bossy = tgt.e.isBoss || tgt.e.isVehicle || tgt.e.maxHp >= 150;
      B.strafeT = (B.strafeT || 0) - dt;
      if (B.strafeT <= 0) { B.strafeT = rand(0.9, 1.6); B.strafeDir = Math.random() < 0.5 ? 'KeyA' : 'KeyD'; }
      if (bossy && tgt.d < 14) { key('KeyS', true); key('KeyA', false); key('KeyD', false); }
      else if (tgt.d > 10 && !bossy) { key('KeyS', false); key(B.strafeDir, true); key(B.strafeDir === 'KeyA' ? 'KeyD' : 'KeyA', false); }
      else { key('KeyS', false); key('KeyA', false); key('KeyD', false); }
      key('KeyW', false); key('ShiftLeft', false);
      if (p.skillCd <= 0 && !p.dead) { tap('KeyE'); }
      if (G.playerIsLeader) {
        const strong = tgt.e.isBoss || tgt.e.isVehicle || tgt.e.tag === 'hvt' || tgt.e.maxHp >= 150;
        if (strong && now - B.lastFocusT > 20 && p.cp >= 2) { D.issueCommand('focus'); B.lastFocusT = now; }
        if (p.cp >= 2 && now - B.lastDroneT > 13 && (strong || st.type !== 'hack')) { if ((D.droneStrikeCd || 0) <= 0) { D.issueCommand('drone'); B.lastDroneT = now; } }
        if (strong && p.cp >= 5 && now - B.lastComboT > 30 && G.squadComboCd && (G.squadComboCd.blitz || 0) <= 0) { D.useCombo('blitz'); B.lastComboT = now; }
      }
    } else {
      setFire(false); setAds(false); B.burstT = 0; B.burstOff = 0;
      if (w.state === 'ready' && w.ammo < w.s.mag && w.reserve > 0 && w.ammo <= Math.max(4, w.s.mag * 0.3)) tap('KeyR');
      if (inHack) {
        key('KeyW', false); key('ShiftLeft', false); key('KeyF', true); key('KeyC', false);
      } else if (inHold) {
        key('KeyW', false); key('ShiftLeft', false); key('KeyF', false); key('KeyC', true);
        // 守点时朝最可能来敌的方向：朝目标/最后已知威胁
        const th = G.enemies.find(e => e.alive && B.mem.has(e.id || e.displayName));
        if (th) lookYaw(angTo(th.pos.x, th.pos.z), dt);
      } else {
        key('KeyF', false); key('KeyS', false); key('KeyA', false); key('KeyD', false);
        let tx, tz;
        if (st.type === 'kill' || st.type === 'boss') {
          const t2 = G.enemies.find(e => e.alive && (e.tag === st.targetId || (st.type === 'boss' && e.isBoss)));
          if (t2) { tx = t2.pos.x; tz = t2.pos.z; } else if (obj) { tx = obj.x; tz = obj.z; }
        } else if (st.type === 'capture' && obj && (D.contested || 0) > 0) {
          let near = null, nd = 1e9;
          for (const e of G.enemies) { if (!e.alive) continue; const de = Math.hypot(e.pos.x - st.point[0], e.pos.z - st.point[1]); if (de < (st.radius || 5) + 2.5) { const dp = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (dp < nd) { nd = dp; near = e; } } }
          if (near) { tx = near.pos.x; tz = near.pos.z; } else { tx = obj.x; tz = obj.z; }
        } else if (obj) { tx = obj.x; tz = obj.z; }
        if (tx != null) {
          if (!obj || B.pathT <= 0 || !B.path.length || B.pathStage !== D.stageIndex || Math.hypot(B.path[B.path.length - 1].x - tx, B.path[B.path.length - 1].z - tz) > 2.5) {
            computePath(tx, tz); B.pathStage = D.stageIndex;
          }
          while (B.path.length > 1 && Math.hypot(B.path[0].x - p.pos.x, B.path[0].z - p.pos.z) < 1.7) B.path.shift();
          const wp = B.path[0] || { x: tx, z: tz };
          key('KeyC', false);
          lookYaw(angTo(wp.x, wp.z), dt);
          key('KeyW', true); key('ShiftLeft', true); moving = true;
        }
      }
    }
    if (st.type !== 'hack') key('KeyF', false);
    if (moving) {
      const moved = Math.hypot(p.pos.x - B.lastX, p.pos.z - B.lastZ);
      if (moved < 0.12) B.stuckT = (B.stuckT || 0) + dt; else B.stuckT = Math.max(0, (B.stuckT || 0) - dt * 0.5);
      if (B.stuckT > 1.0) { B.stuckT = 0; B.pathT = 0; if (B.path.length > 1) B.path.shift(); tap('Space'); tap('KeyD'); log('stuck at ' + p.pos.x.toFixed(1) + ',' + p.pos.z.toFixed(1)); }
    } else B.stuckT = 0;
    B.lastX = p.pos.x; B.lastZ = p.pos.z; B.pathT -= dt; B.moving = moving;
    q().qaStep(dt);
    for (const c of B.taps) q().qaKey(c, false);
    B.taps = [];
    return {
      sim: +G.runTime.toFixed(1), mode: G.mode, stage: D.stageIndex, stageType: D.stage ? D.stage.type : null,
      progress: +(D.progress || 0).toFixed(3), hp: Math.round(p.hp), armor: Math.round(p.armor), stims: p.stims,
      ammo: p.weapon ? p.weapon.ammo : 0, reserve: p.weapon ? p.weapon.reserve : 0, wstate: p.weapon ? p.weapon.state : '',
      pos: [+p.pos.x.toFixed(1), +p.pos.z.toFixed(1)], objD: obj ? +Math.hypot(p.pos.x - obj.x, p.pos.z - obj.z).toFixed(1) : null,
      enemies: G.enemies.filter(e => e.alive).length, target: tgt ? tgt.e.displayName : null, tgtD: tgt ? +tgt.d.toFixed(1) : null,
      kills: p.stats.kills, shots: p.stats.shots, hits: p.stats.hits, cp: p.cp, moving,
      authority: Math.round(G.authority || 0), injury: p.injury, stance: p.prone ? 'prone' : (p.crouched ? 'crouch' : 'stand'),
      alliesDown: G.allies.filter(a => a.downed || !a.alive).length, dead: !!p.dead,
      logs: B.logs.splice(0)
    };
  };
})();
'''

MISSION = sys.argv[1] if len(sys.argv) > 1 else 'silent'
MAX_SEC = float(sys.argv[2]) if len(sys.argv) > 2 else 420.0
TAG = sys.argv[3] if len(sys.argv) > 3 else 'human_op01'
DT = 0.1

with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1440, height=900) as pg:
    pg.wait_for_timeout(1500)
    print('boot', pg.evaluate('({booted:window.__BP.booted,v:BP.VERSION,errs:__BP.errors.length})'), flush=True)
    if TAG.startswith('op02') or TAG.startswith('op03') or TAG.startswith('op04') or TAG.startswith('op05'):
        pass  # 进度由 seed 参数决定，见下方 --seed
    seed_arg = None
    for a in sys.argv:
        if a.startswith('--seed='): seed_arg = a.split('=', 1)[1]
    if seed_arg:
        print('seed', pg.evaluate(f'({{p:BP.G.save.progress, fn:(()=>{{const p=BP.G.save.progress; {seed_arg}; BP.saveNow(); return {{completed:{{...p.completed}},xp:p.xp,level:p.level}};}})()}}).fn') if False else pg.evaluate('(() => { const p=BP.G.save.progress; ' + seed_arg + ' BP.saveNow(); return {completed:{...p.completed},xp:p.xp,level:p.level}; })()'), flush=True)
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(450)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(450)
    print('deploy', pg.evaluate('({mission:BP.G.deployMission,ins:BP.G.deployInsertion,op:BP.G.save.selectedOperator})'), flush=True)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1100)
    print('launched', pg.evaluate('({mode:BP.G.mode,mission:BP.G.mission,stage:BP.Director.stageIndex,allies:BP.G.allies.length,diff:BP.G.difficulty})'), flush=True)
    pg.evaluate(BOT_JS)
    pg.screenshot(path=f'{SHOTS}/{TAG}_start.png')
    t0 = time.time(); last_print = -99; events = []; final = None; last_stage = -1
    for i in range(int(MAX_SEC / DT) + 40):
        try:
            r = pg.evaluate(f'window.__bot.step({DT})')
        except Exception as ex:
            print('EVAL ERROR', ex, flush=True); break
        if r.get('done'):
            final = r; print('DONE mode=', r.get('mode'), flush=True); break
        if r.get('stage') != last_stage:
            last_stage = r.get('stage'); pg.screenshot(path=f'{SHOTS}/{TAG}_stage{last_stage}.png')
        for l in r.get('logs', []):
            events.append({'t': r['sim'], 'log': l}); print(f"[{r['sim']:6.1f}s] {l}", flush=True)
        if r['sim'] - last_print >= 5.0 or r['dead']:
            last_print = r['sim']
            print(f"[{r['sim']:6.1f}s] st{r['stage']}/{r['stageType']} p={r['progress']} hp={r['hp']}+{r['armor']} ammo={r['ammo']}/{r['reserve']} objD={r['objD']} en={r['enemies']} tgt={r['target']}@{r['tgtD']} K={r['kills']} hit={r['hits']}/{r['shots']} cp={r['cp']} auth={r['authority']} inj={r['injury']} down={r['alliesDown']}", flush=True)
        if r['dead']:
            for _ in range(120):
                rr = pg.evaluate('({mode:BP.G.mode})')
                if rr['mode'] == 'results': break
                pg.wait_for_timeout(100)
            final = {'mode': rr['mode'], 'dead': True}; break
        if r['mode'] == 'results':
            final = r; break
    pg.wait_for_timeout(500)
    snap = pg.evaluate('window.__BP.snapshot()')
    res = pg.evaluate('({mode:BP.G.mode,result:BP.G.result?{success:BP.G.result.success,rating:BP.G.result.rating,score:BP.G.result.score,time:BP.G.result.time,kills:BP.G.result.kills,headshots:BP.G.result.headshots,accuracy:BP.G.result.accuracy,damage:BP.G.result.damage,damageTaken:BP.G.result.damageTaken,objectives:BP.G.result.objectives,assists:BP.G.result.assists,allyDowns:BP.G.result.allyDowns,authority:BP.G.result.authority,decisions:BP.G.result.decisions,abandoned:BP.G.result.abandoned,grudgeMax:BP.G.result.grudgeMax,decisionLog:BP.G.result.decisionLog,nextMission:BP.G.result.nextMission,nextMissionName:BP.G.result.nextMissionName}:null,errs:window.__BP.errors.slice(0,3)})')
    pg.screenshot(path=f'{SHOTS}/{TAG}_end.png')
    summary = {
        'mission': MISSION, 'tag': TAG, 'real_elapsed': round(time.time() - t0, 1), 'final': final, 'result': res,
        'player': snap.get('player'), 'stageIndex': snap.get('stageIndex'), 'stageType': snap.get('stageType'), 'stageTitle': snap.get('stageTitle'),
        'stats': snap.get('stats'), 'squadStats': snap.get('squadStats'), 'squadRoles': snap.get('squadRoles'), 'squadSize': snap.get('squadSize'),
        'allies': snap.get('allies'), 'enemiesAlive': snap.get('enemiesAlive'), 'events': events
    }
    open(f'{ROOT}/qa/{TAG}_result.json', 'w').write(json.dumps(summary, ensure_ascii=False, indent=2))
    print('FINAL', json.dumps({'result': res.get('result'), 'errs': res.get('errs'), 'real_elapsed': summary['real_elapsed']}, ensure_ascii=False), flush=True)