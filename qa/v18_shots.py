import sys
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
L='file://'+ROOT+'/BREACH_PROTOCOL.html'
HELP = """window.__airStep = function(sec, hold, just) { hold=hold||[]; for (const k of hold) BP.Input.keys.add(k); for (const k of (just||[])) BP.Input.justKeys.add(k); let left=sec,n=0; while(left>1e-6&&n<4000){ const dt=Math.min(1/30,left); BP.G.time+=dt; BP.G.runTime+=dt; BP.G.player.update(dt); if(BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); BP.Input.endFrame(); left-=dt;n++; if(!BP.G.airWarActive && BP.G.mode!=='playing') break;} for(const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-2); };"""
def closeup(pg, ac):
    pg.evaluate("""(ac) => { BP.G.save.airwing.researched={j10c:true,j16:true,j35:true,f47preview:true,wingman:true,sat_ew:true}; BP.G.save.airwing.hull[ac]=100; if (BP.AirWar.active) BP.AirWar.abort(); try{ BP.Director.reset(); }catch(e){} BP.AirWar.start(ac); const p=BP.G.player, v=p.vehicleRef; BP.G.mode='paused'; BP.setHudVisible(false); try{ BP.VehicleSys.hideUi && BP.VehicleSys.hideUi(); }catch(e){} BP.hideOverlay && BP.hideOverlay(); try{ document.getElementById('toast').className='toast'; document.getElementById('radio').classList.remove('show'); }catch(e){} const cam=BP.G.camera; cam.position.set(v.pos.x - 7.4, v.pos.y + 2.5, v.pos.z - 7.6); cam.up.set(0,1,0); cam.lookAt(v.pos.x + 0.2, v.pos.y + 0.1, v.pos.z - 0.8); cam.fov=36; cam.updateProjectionMatrix(); }""", ac)
    pg.wait_for_timeout(450)
    pg.screenshot(path=f'{ROOT}/screenshots/v18_zh_{ac}_closeup.png')
with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1400)
    pg.evaluate(HELP)
    pg.evaluate("BP.G.qaBypassLock=true; BP.AirWar.start('j20');")
    pg.wait_for_timeout(450)
    pg.screenshot(path=f'{ROOT}/screenshots/v18_zh_runway.png')
    closeup(pg, 'j20')
    closeup(pg, 'j35')
    closeup(pg, 'f47')
    # combat shot
    pg.evaluate("""(() => { if (BP.AirWar.active) BP.AirWar.abort(); BP.Director.reset(); BP.AirWar.start('j20'); BP.AirWar.qaSkipTakeoff(); __airStep(0.1, []); BP.AirWar.qaSpawnWave(3);
      const v=BP.G.player.vehicleRef; let e=BP.G.enemies.find(x=>x.alive); if(!e) return;
      const back=46; const ex=e.pos.x, ey=e.pos.y, ez=e.pos.z; v.pos.set(ex-6, ey+3, ez+back); const p=BP.G.player;
      const dx=e.pos.x-v.pos.x, dy=e.pos.y-v.pos.y, dz=e.pos.z-v.pos.z; p.yaw=Math.atan2(-dx,-dz); p.pitch=Math.atan2(dy, Math.hypot(dx,dz)); v.yaw=p.yaw+Math.PI; v.speedCur=42; v.throttle=0.7;
      __airStep(0.12, ['KeyW'], ['KeyQ']); e=BP.G.enemies.find(x=>x.alive); if(e){ const dx2=e.pos.x-v.pos.x, dy2=e.pos.y-v.pos.y, dz2=e.pos.z-v.pos.z; p.yaw=Math.atan2(-dx2,-dz2); p.pitch=Math.atan2(dy2, Math.hypot(dx2,dz2)); v.yaw=p.yaw+Math.PI; }
      BP.Input.mouseDown=true; __airStep(0.18, ['KeyW'], []); BP.Input.mouseDown=false;
    })()""")
    pg.evaluate("try{ document.getElementById('toast').className='toast'; document.getElementById('radio').classList.remove('show'); }catch(e){}")
    pg.wait_for_timeout(120)
    pg.screenshot(path=f'{ROOT}/screenshots/v18_zh_air_combat.png')
    # result shot
    pg.evaluate("""(() => { for (let w=Math.max(2,BP.AirWar.wave); w<=6; w++) { BP.AirWar.qaSpawnWave(w); __airStep(0.25, []); BP.AirWar.qaKillAll(); __airStep(0.3, []); if(!BP.AirWar.active) break; __airStep(3.5, []); } __airStep(2.4, []); })()""")
    pg.wait_for_timeout(500)
    print('final', pg.evaluate("({mode:BP.G.mode, active:BP.AirWar.active, res:BP.G.airWarResult&&{win:BP.G.airWarResult.win,rating:BP.G.airWarResult.rating,score:BP.G.airWarResult.score}, errs:__BP.errors.slice(-2)})"))
    pg.screenshot(path=f'{ROOT}/screenshots/v18_zh_air_result.png')
