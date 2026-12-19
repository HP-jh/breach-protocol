import sys
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
L='file:///home/user/Doubao/chats/38460664062780162/BREACH_PROTOCOL.html'
HELP = """window.__airStep = function(sec, hold, just) { hold = hold || []; for (const k of hold) BP.Input.keys.add(k); for (const k of (just||[])) BP.Input.justKeys.add(k); let left = sec, n = 0; while (left > 1e-6 && n < 4000) { const dt = Math.min(1/30, left); BP.G.time += dt; BP.G.runTime += dt; try { BP.G.player.update(dt); if (BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); } catch(e) { __BP.errors.push(String(e.stack||e)); break; } BP.Input.endFrame(); left -= dt; n++; if (!BP.G.airWarActive && BP.G.mode !== 'playing') break; } for (const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-2); };"""
with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1400)
    pg.evaluate(HELP)
    pg.evaluate("BP.G.qaBypassLock=true; BP.AirWar.start('j20'); BP.AirWar.qaSkipTakeoff();")
    pg.wait_for_timeout(100)
    print('start', pg.evaluate("({st:BP.AirWar.qaState(), wave:BP.AirWar.wave, ws:BP.AirWar.waveState})"))
    print('enemy engage 18s', pg.evaluate("""(() => { BP.AirWar.qaSpawnWave(3); const e0=BP.AirWar.qaState().jet.hp; const r=__airStep(18, ['KeyW']); const s=BP.AirWar.qaState(); return {e:r, hp0:e0, hp1:Math.round(s.jet.hp), state:s.jet.airState, y:+s.jet.pos[1].toFixed(1), z:+s.jet.pos[2].toFixed(0), alive:s.contactsAlive, rockets:(BP.G.rockets||[]).length, proj:(BP.G.projectiles||[]).length, mode:BP.G.mode, errs:__BP.errors.slice(-3)}; })()"""))
    print('EW + F landing', pg.evaluate("""(() => { BP.G.save.airwing.researched.sat_ew=true; const e=__airStep(0.2, [], ['KeyR']); const ew=BP.AirWar.qaState(); __airStep(0.1, [], ['KeyF']); const st=BP.G.player.vehicleRef.airState; __airStep(26, ['KeyS']); const s2=BP.AirWar.qaState(); return {e, ewT:+ew.ewT.toFixed(1), ewCd:+ew.ewCd.toFixed(1), afterF:st, after:s2.jet&&{st:s2.jet.airState, y:+s2.jet.pos[1].toFixed(1), spd:+s2.jet.spd.toFixed(1), z:+s2.jet.pos[2].toFixed(0)}, mode:BP.G.mode, waveState:s2.waveState, errs:__BP.errors.slice(-2)}; })()"""))
