import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
L='file:///home/user/Doubao/chats/38460664062780162/BREACH_PROTOCOL.html'
HELP = """window.__airStep = function(sec, hold) { hold = hold || []; for (const k of hold) BP.Input.keys.add(k); let left = sec, n = 0; while (left > 1e-6 && n < 3000) { const dt = Math.min(1/30, left); BP.G.time += dt; BP.G.runTime += dt; try { BP.G.player.update(dt); if (BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); } catch(e) { __BP.errors.push(String(e.stack||e)); break; } BP.Input.endFrame(); left -= dt; n++; if (!BP.G.airWarActive && BP.G.mode !== 'playing') break; } for (const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-2); };"""
with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1400)
    pg.evaluate(HELP)
    print(pg.evaluate("""(() => { BP.G.qaBypassLock=true; const r=BP.AirWar.start('j20'); return {r, mode:BP.G.mode, st:BP.AirWar.qaState()}; })()"""))
    print('stepTakeoff', pg.evaluate("(() => { const e=__airStep(5.9, ['KeyW']); return {e, st:BP.AirWar.qaState(), wave:BP.AirWar.wave, waveState:BP.AirWar.waveState, pv:BP.VehicleSys.debugList?undefined:undefined, errs:__BP.errors.slice(-2)}; })()"))
    pg.wait_for_timeout(200)
    print('stepAir', pg.evaluate("(() => { const e=__airStep(1.5, ['KeyW']); return {e, st:BP.AirWar.qaState(), stage:BP.Director.stage&&BP.Director.stage.title, detail:BP.Director.detail}; })()"))
    print('spawn1', pg.evaluate("(() => { BP.AirWar.qaSpawnWave(1); __airStep(1.0, []); return {st:BP.AirWar.qaState(), enemies:BP.G.enemies.map(e=>({n:e.displayName, alive:e.alive, x:+e.pos.x.toFixed(0), y:+e.pos.y.toFixed(0), z:+e.pos.z.toFixed(0), hp:Math.round(e.hp)}))}; })()"))
    print('bvr', pg.evaluate("(() => { BP.Input.adsPressed=true; BP.Input.adsDown=true; __airStep(0.5, []); BP.Input.adsDown=false; return {rockets:(BP.G.rockets||[]).length, bvr:BP.AirWar.qaState().jet.bvr, st:BP.AirWar.qaState().waveState, errs:__BP.errors.slice(-2)}; })()"))
    print('killwave1', pg.evaluate("(() => { BP.AirWar.qaKillAll(); __airStep(0.6, []); return {st:BP.AirWar.qaState(), mode:BP.G.mode}; })()"))
    print('waitNext', pg.evaluate("(() => { __airStep(4.0, []); return {st:BP.AirWar.qaState(), stage:BP.Director.stage&&BP.Director.stage.title}; })()"))
    # win all waves
    print('winrun', pg.evaluate("""(() => { const log=[]; for (let w=Math.max(2,BP.AirWar.wave); w<=6; w++) { BP.AirWar.qaSpawnWave(w); __airStep(0.3, []); const c=BP.AirWar.qaKillAll(); __airStep(0.4, []); log.push({w, c, state:BP.AirWar.qaState().waveState, wave:BP.AirWar.wave, mode:BP.G.mode}); if (!BP.AirWar.active) break; __airStep(3.6, []); } return {log, mode:BP.G.mode, active:BP.AirWar.active, result:BP.G.airWarResult && {win:BP.G.airWarResult.win, score:BP.G.airWarResult.score, rating:BP.G.airWarResult.rating, kills:BP.G.airWarResult.kills, xp:BP.G.airWarResult.xpGain, parts:BP.G.airWarResult.partsGain, hull:BP.G.airWarResult.hullAfter}, overlay:document.querySelector('#overlay')&&document.querySelector('#overlay').className, airwing:BP.G.save.airwing, errs:__BP.errors.slice(-3)}; })()"""))
    pg.wait_for_timeout(400)
    print('resultUI', pg.evaluate("({mode:BP.G.mode, html:document.querySelector('#overlay')?document.querySelector('#overlay').innerText.slice(0,160):''})"))
