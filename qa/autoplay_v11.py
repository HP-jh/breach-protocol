import sys, json, os, time
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page

ROOT = '/home/user/Doubao/chats/38460664062780162'
SHOTS = ROOT + '/screenshots'
os.makedirs(SHOTS, exist_ok=True)

BOT_JS = r'''
(() => {
  const B = window.__bot = { held: new Set(), taps: [], firing: false, ads: false, path: [], pathT: 0, pathStage: -1, lastObjKey: '', stuckT: 0, unstuckT: 0, lastX: 0, lastZ: 0, lastFocusT: -99, lastDroneT: -99, lastComboT: -99, lastStimT: -99, stageSeen: -1, moving: false, logs: [] };
  const q = () => window.__BP;
  function G() { return window.BP.G; }
  function log(s) { B.logs.push(s); if (B.logs.length > 80) B.logs.shift(); }
  function key(code, on) {
    if (on) { if (!B.held.has(code)) { B.held.add(code); q().qaKey(code, true); } }
    else { if (B.held.has(code)) { B.held.delete(code); q().qaKey(code, false); } }
  }
  function setFire(on) { if (on !== B.firing) { B.firing = on; q().qaFire(on); } }
  function setAds(on) { if (on !== B.ads) { B.ads = on; q().qaAds(on); } }
  B.release = () => { for (const c of [...B.held]) key(c, false); setFire(false); setAds(false); };
  function tap(code) { q().qaKey(code, true); B.taps.push(code); }
  function eyeY(p) { return p.pos.y + (p.eyeHeight || 1.68); }
  function aimAt(x, y, z) {
    const p = G().player; const dx = x - p.pos.x, dy = y - eyeY(p), dz = z - p.pos.z; const len = Math.hypot(dx, dy, dz) || 1;
    q().qaLook(Math.atan2(-dx, -dz), Math.asin(Math.max(-1, Math.min(1, dy / len))));
  }
  function lookAlong(dx, dz) { const p = G().player; q().qaLook(Math.atan2(-dx, -dz), 0); }
  function clearTo(x, y, z) { const p = G().player; return !BP.lineBlocked(p.pos.x, eyeY(p), p.pos.z, x, y, z, 0); }
  function aimPoint(e, head) {
    if (e.isVehicle) return { x: e.pos.x, y: e.pos.y + 1.6, z: e.pos.z };
    if (e.isBoat) return { x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z };
    if (e.isUCAV || e.def.fly) return { x: e.pos.x, y: e.pos.y, z: e.pos.z };
    const sc = (e.def && e.def.scale) || 1;
    return { x: e.pos.x, y: e.pos.y + (head ? 1.77 : 1.18) * sc, z: e.pos.z };
  }
  function findTarget(st, maxD) {
    const p = G().player; let best = null, bestScore = 1e9, bestPt = null, bestDist = 0;
    for (const e of G().enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z; const d = Math.hypot(dx, dz);
      const lim = maxD + (e.def.fly ? 14 : 0); if (d > lim) continue;
      let pt = aimPoint(e, false);
      if (!clearTo(pt.x, pt.y, pt.z)) {
        if (!e.def.fly && !e.isVehicle && !e.isBoat) { const hp = aimPoint(e, true); if (clearTo(hp.x, hp.y, hp.z)) pt = hp; else continue; } else continue;
      }
      let score = d;
      if (st.type === 'kill' && e.tag === st.targetId) score -= 100;
      if (st.type === 'capture' && st.point) { const de = Math.hypot(e.pos.x - st.point[0], e.pos.z - st.point[1]); if (de < (st.radius || 5) + 1.2) score -= 25; }
      if (e.isKamikaze) score -= 18;
      if (e.tag === 'hvt' || e.isBoss) score -= 6;
      if (e.type === 'sniper') score -= 12;
      if (e.type === 'heavy') score -= 4;
      if (e.isHeli || e.isJet || e.isUCAV) score += 5;
      if (score < bestScore) { bestScore = score; best = e; bestPt = pt; bestDist = d; }
    }
    return best ? { e: best, pt: bestPt, d: bestDist, score: bestScore } : null;
  }
  function computePath(tx, tz) {
    const p = G().player;
    const pts = BP.navFindPath({ x: p.pos.x, z: p.pos.z }, { x: tx, z: tz });
    B.path = pts && pts.length ? pts : [{ x: tx, z: tz }];
    B.pathT = 2.2;
  }
  B.step = function (dt) {
    const BP = window.BP, G = BP.G, D = BP.Director, p = G.player;
    if (G.mode !== 'playing' || !p) { B.release(); return { mode: G.mode, done: true }; }
    const st = D.stage; if (!st) { B.release(); return { mode: G.mode, done: true }; }
    const w = p.weapon; const obj = G.objectivePos;
    const now = G.runTime; B.taps = [];
    if (B.stageSeen !== D.stageIndex) { B.stageSeen = D.stageIndex; B.path = []; B.pathT = 0; B.pathStage = -1; B.stageStart = now; B.stuckT = 0; log('stage ' + D.stageIndex + ' ' + st.type + ' ' + st.title); }
    // ---- self-care ----
    let didAction = false;
    if (p.hp <= 48 && p.stims > 0 && p.healing <= 0 && now - B.lastStimT > 1.5) { tap('KeyH'); B.lastStimT = now; didAction = true; }
    if (w.state === 'ready' && w.ammo < w.s.mag && w.reserve > 0 && (w.ammo === 0 || w.ammo <= 3)) { tap('KeyR'); didAction = true; }
    // ---- target ----
    const maxD = (st.type === 'kill' || st.type === 'boss') ? 62 : 44;
    const tgt = findTarget(st, maxD);
    const objD = obj ? Math.hypot(p.pos.x - obj.x, p.pos.z - obj.z) : 1e9;
    const inHack = st.type === 'hack' && objD <= (st.radius || 3.2) - 0.25;
    const capContested = st.type === 'capture' && (D.contested || 0) > 0;
    const inHold = (st.type === 'extract' || st.type === 'extract_hold' || st.type === 'defend' || (st.type === 'capture' && !capContested)) && objD <= (st.radius || 4.4) - 0.45;
    let moving = false, targetPt = null;
    if (tgt) {
      // combat stance: stop, aim, ADS, shoot; keep hack key held if already in terminal zone
      aimAt(tgt.pt.x, tgt.pt.y, tgt.pt.z);
      setAds(true); setFire(true);
      key('KeyW', false); key('ShiftLeft', false);
      if (p.skillCd <= 0 && !p.dead) { tap('KeyE'); }
      if (p.roleSkillCd <= 0 && p.roleId === 'assault') { /* leader has no role skill binding here */ }
      // leader orders
      if (G.playerIsLeader) {
        const strong = tgt.e.isBoss || tgt.e.isVehicle || tgt.e.tag === 'hvt' || tgt.e.maxHp >= 150;
        if (strong && now - B.lastFocusT > 20 && p.cp >= 2) { const ok = D.issueCommand('focus'); B.lastFocusT = now; log('order focus ' + tgt.e.displayName + ':' + ok); }
        if (p.cp >= 2 && now - B.lastDroneT > 13 && (strong || st.type !== 'hack')) { if ((D.droneStrikeCd || 0) <= 0) { const ok = D.issueCommand('drone'); B.lastDroneT = now; log('order drone -> ' + tgt.e.displayName + ':' + ok); } }
        if (strong && p.cp >= 5 && now - B.lastComboT > 30 && G.squadComboCd && (G.squadComboCd.blitz || 0) <= 0) { const ok = D.useCombo('blitz'); B.lastComboT = now; log('combo blitz:' + ok); }
      }
    } else {
      setFire(false); setAds(false);
      const needReload = w.state === 'ready' && w.ammo < w.s.mag && w.reserve > 0 && w.ammo <= Math.max(4, w.s.mag * 0.3);
      if (needReload) tap('KeyR');
      if (inHack) {
        key('KeyW', false); key('ShiftLeft', false); key('KeyF', true); key('KeyC', false);
        if (p.pitch > -0.35) { /* look slightly down at terminal */ }
      } else if (inHold) {
        key('KeyW', false); key('ShiftLeft', false); key('KeyF', false);
        // keep facing the objective / nearest threat direction, crouch for smaller profile
        key('KeyC', true);
      } else {
        key('KeyF', false);
        let tx, tz;
        if (st.type === 'kill' || st.type === 'boss') {
          const t2 = G.enemies.find(e => e.alive && (e.tag === st.targetId || (st.type === 'boss' && e.isBoss)));
          if (t2) { tx = t2.pos.x; tz = t2.pos.z; } else if (obj) { tx = obj.x; tz = obj.z; }
        } else if (st.type === 'capture' && obj && (D.contested || 0) > 0) {
          // hidden hostile inside the capture ring: go hunt the nearest one in the zone
          let near = null, nd = 1e9;
          for (const e of G.enemies) { if (!e.alive) continue; const de = Math.hypot(e.pos.x - st.point[0], e.pos.z - st.point[1]); if (de < (st.radius || 5) + 2.5) { const dp = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (dp < nd) { nd = dp; near = e; } } }
          if (near) { tx = near.pos.x; tz = near.pos.z; } else { tx = obj.x; tz = obj.z; }
        } else if (obj) { tx = obj.x; tz = obj.z; }
        if (tx != null) {
          const dGoal = Math.hypot(tx - p.pos.x, tz - p.pos.z);
          if (!obj || B.pathT <= 0 || !B.path.length || B.pathStage !== D.stageIndex || Math.hypot(B.path[B.path.length - 1].x - tx, B.path[B.path.length - 1].z - tz) > 2.5) {
            computePath(tx, tz); B.pathStage = D.stageIndex;
          }
          while (B.path.length > 1 && Math.hypot(B.path[0].x - p.pos.x, B.path[0].z - p.pos.z) < 1.7) B.path.shift();
          // if close to objective and inside required radius, step in
          const wp = B.path[0] || { x: tx, z: tz };
          key('KeyC', false);
          lookAlong(wp.x - p.pos.x, wp.z - p.pos.z);
          key('KeyW', true); key('ShiftLeft', true); moving = true; targetPt = wp;
        }
      }
    }
    if (st.type === 'hack') { if (!inHack) key('KeyF', false); }
    else key('KeyF', false);
    // stuck handling while moving
    if (moving) {
      const moved = Math.hypot(p.pos.x - B.lastX, p.pos.z - B.lastZ);
      if (moved < 0.12) B.stuckT += dt; else B.stuckT = Math.max(0, B.stuckT - dt * 0.5);
      if (B.stuckT > 1.0) {
        B.stuckT = 0; B.pathT = 0; if (B.path.length > 1) B.path.shift();
        tap('Space'); tap('KeyD'); B.unstuckT = 0.3; log('stuck at ' + p.pos.x.toFixed(1) + ',' + p.pos.z.toFixed(1));
      }
    } else B.stuckT = 0;
    B.lastX = p.pos.x; B.lastZ = p.pos.z; B.pathT -= dt; B.moving = moving;
    // simulate
    const stepRes = q().qaStep(dt);
    for (const c of B.taps) q().qaKey(c, false);
    B.taps = [];
    // summarize
    return {
      sim: +G.runTime.toFixed(1), mode: G.mode, stage: D.stageIndex, stageType: D.stage ? D.stage.type : null,
      progress: +(D.progress || 0).toFixed(3), hp: Math.round(p.hp), armor: Math.round(p.armor), stims: p.stims,
      ammo: p.weapon ? p.weapon.ammo : 0, reserve: p.weapon ? p.weapon.reserve : 0, wstate: p.weapon ? p.weapon.state : '',
      pos: [+p.pos.x.toFixed(1), +p.pos.z.toFixed(1)], objD: obj ? +Math.hypot(p.pos.x - obj.x, p.pos.z - obj.z).toFixed(1) : null,
      enemies: G.enemies.filter(e => e.alive).length, target: tgt ? tgt.e.displayName : null, tgtD: tgt ? +tgt.d.toFixed(1) : null,
      kills: p.stats.kills, shots: p.stats.shots, hits: p.stats.hits, cp: p.cp, cmd: G.command, moving,
      alliesDown: G.allies.filter(a => a.downed || !a.alive).length, dead: !!p.dead,
      logs: B.logs.splice(0)
    };
  };
})();
'''

MISSION = sys.argv[1] if len(sys.argv) > 1 else 'silent'
MAX_SEC = float(sys.argv[2]) if len(sys.argv) > 2 else 420.0
TAG = sys.argv[3] if len(sys.argv) > 3 else 'op01'

with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1440, height=900) as pg:
    pg.wait_for_timeout(1500)
    print('boot', pg.evaluate('({booted:window.__BP.booted,v:BP.VERSION,errs:__BP.errors.length})'), flush=True)
    if TAG.startswith('op02') or TAG.startswith('op03'):
        # continue from the real OP-01 result just earned (A / 235 / 36s): completed silent, unlocked recon, weapon & operator Lv2
        extra = " p.completed.harbor=true; p.best.harbor={rating:'S',score:429,time:85,accuracy:36.3}; p.xp=39; p.level=3; p.weaponLevels.ar=4; p.weaponXp.ar=400; p.operatorLevels.assault=3; p.operatorXp.assault=250; p.resources.supply+=282; p.resources.intel+=89; p.resources.parts+=39; p.reputation+=119; for(const id of ['suppressor','muzzlebrake','acog','heavy']){ if(!p.unlockedAtts.includes(id)) p.unlockedAtts.push(id); } if(!p.unlockedOps.includes('expert')) p.unlockedOps.push('expert');" if TAG.startswith('op03') else ''
        seed = pg.evaluate('''(() => { const p=BP.G.save.progress; p.completed.silent=true; p.best.silent={rating:'A',score:235,time:36,accuracy:43.6}; p.xp=538; p.level=1; p.weaponLevels.ar=2; p.weaponXp.ar=243; p.operatorLevels.assault=2; p.operatorXp.assault=124; if(!p.unlockedOps.includes('recon')) p.unlockedOps.push('recon'); p.lastRating='A'; p.lastCompleted='silent'; p.lastScore=235; p.totalMissions=1; p.threat=1;''' + extra + ''' BP.saveNow(); BP.G.save.selectedOperator='assault'; return {completed:{...p.completed},xp:p.xp,level:p.level,opLv:p.operatorLevels.assault,wpLv:p.weaponLevels.ar,ops:[...p.unlockedOps]}; })()''')
        print('seed', seed, flush=True)
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(450)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(450)
    print('deploy', pg.evaluate('({mission:BP.G.deployMission,ins:BP.G.deployInsertion,op:BP.G.save.selectedOperator,lo:BP.G.save.loadouts[BP.G.save.selectedOperator]})'), flush=True)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1100)
    print('launched', pg.evaluate('({mode:BP.G.mode,mission:BP.G.mission,stage:BP.Director.stageIndex,allies:BP.G.allies.length,threat:BP.G.threat})'), flush=True)
    pg.evaluate(BOT_JS)
    pg.screenshot(path=f'{SHOTS}/{TAG}_start.png')
    t0 = time.time(); last_print = -99; events = []; shots = 0; final = None; last_stage = -1
    for i in range(int(MAX_SEC / 0.1) + 20):
        try:
            r = pg.evaluate('window.__bot.step(0.1)')
        except Exception as ex:
            print('EVAL ERROR', ex, flush=True); break
        if r.get('done'):
            final = r; print('DONE mode=', r.get('mode'), flush=True); break
        if r.get('stage') != last_stage:
            last_stage = r.get('stage'); pg.screenshot(path=f'{SHOTS}/{TAG}_stage{last_stage}.png'); shots += 1
        for l in r.get('logs', []):
            events.append({'t': r['sim'], 'log': l}); print(f"[{r['sim']:6.1f}s] {l}", flush=True)
        if r['sim'] - last_print >= 5.0 or r['dead']:
            last_print = r['sim']
            print(f"[{r['sim']:6.1f}s] st{r['stage']}/{r['stageType']} p={r['progress']} hp={r['hp']}+{r['armor']} ammo={r['ammo']}/{r['reserve']} pos={r['pos']} objD={r['objD']} en={r['enemies']} tgt={r['target']}@{r['tgtD']} K={r['kills']} hit={r['hits']}/{r['shots']} cp={r['cp']} down={r['alliesDown']}", flush=True)
        if r['dead']:
            # wait a bit for results screen
            for _ in range(20):
                rr = pg.evaluate('({mode:BP.G.mode,result:BP.G.result?{success:BP.G.result.success,rating:BP.G.result.rating,score:BP.G.result.score}:null})')
                if rr['mode'] == 'results': break
                pg.wait_for_timeout(100)
            final = {'mode': rr['mode'], 'dead': True}; break
        if r['mode'] == 'results':
            final = r; break
    # settle results
    pg.wait_for_timeout(500)
    snap = pg.evaluate('window.__BP.snapshot()')
    res = pg.evaluate('({mode:BP.G.mode,result:BP.G.result?{success:BP.G.result.success,rating:BP.G.result.rating,score:BP.G.result.score,time:BP.G.result.time,kills:BP.G.result.kills,headshots:BP.G.result.headshots,accuracy:BP.G.result.accuracy,damage:BP.G.result.damage,damageTaken:BP.G.result.damageTaken,objectives:BP.G.result.objectives,assists:BP.G.result.assists,allyDowns:BP.G.result.allyDowns,bossKills:BP.G.result.bossKills,nextMission:BP.G.result.nextMission,nextMissionName:BP.G.result.nextMissionName}:null,errs:window.__BP.errors.slice(0,3)})')
    pg.screenshot(path=f'{SHOTS}/{TAG}_end.png')
    summary = {
        'mission': MISSION, 'tag': TAG, 'real_elapsed': round(time.time() - t0, 1), 'final': final, 'result': res,
        'player': snap.get('player'), 'stageIndex': snap.get('stageIndex'), 'stageType': snap.get('stageType'), 'stageTitle': snap.get('stageTitle'),
        'stats': snap.get('stats'), 'squadStats': snap.get('squadStats'), 'squadRoles': snap.get('squadRoles'), 'squadSize': snap.get('squadSize'),
        'allies': snap.get('allies'), 'enemiesAlive': snap.get('enemiesAlive'), 'events': events
    }
    open(f'{ROOT}/qa/{TAG}_result.json', 'w').write(json.dumps(summary, ensure_ascii=False, indent=2))
    print('FINAL', json.dumps({'result': res, 'player': {k: snap.get('player', {}).get(k) for k in ['hp','armor','dead','stats','cp']}, 'stats': snap.get('stats'), 'squadStats': snap.get('squadStats'), 'real_elapsed': summary['real_elapsed']}, ensure_ascii=False), flush=True)
    print('errors', len(pg.errors), pg.errors[:3], flush=True)