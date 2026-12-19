import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
L='file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh'
HELP = """window.__airStep = function(sec, hold, just) { hold=hold||[]; for (const k of hold) BP.Input.keys.add(k); for (const k of (just||[])) BP.Input.justKeys.add(k); let left=sec,n=0; while(left>1e-6&&n<8000){ const dt=Math.min(1/30,left); BP.G.time+=dt; BP.G.runTime+=dt; BP.G.player.update(dt); if(BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); BP.Input.endFrame(); left-=dt;n++; if(!BP.G.airWarActive && BP.G.mode!=='playing') break;} for(const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-2); };
window.__clean = function(){ try{ document.getElementById('toast').className='toast'; const r=document.getElementById('radio'); if(r) r.classList.remove('show'); }catch(e){} };
window.__aim = function(t, back, up){ const p=BP.G.player, v=p.vehicleRef; const bx=-Math.sin(p.yaw)*back, bz=-Math.cos(p.yaw)*back; v.pos.set(t.pos.x+ (Math.sin(p.yaw)*back), t.pos.y+up, t.pos.z + (Math.cos(p.yaw)*back)); const dx=t.pos.x-v.pos.x, dy=t.pos.y-v.pos.y, dz=t.pos.z-v.pos.z; p.yaw=Math.atan2(-dx,-dz); p.pitch=Math.atan2(dy, Math.hypot(dx,dz)); v.yaw=p.yaw+Math.PI; v.airState='air'; v.speedCur=52; v.throttle=0.7; };
window.__freezeJet = function(){ const V=BP.VehicleSys; if(!V._origUJ) V._origUJ=V.updateJet; V.updateJet=function(p,v,dt){ const x=v.pos.x,y=v.pos.y,z=v.pos.z,yw=p.yaw,pt=p.pitch,vy=v.yaw; V._origUJ.call(V,p,v,dt); v.pos.set(x,y,z); p.yaw=yw; p.pitch=pt; v.yaw=vy; }; }; window.__unfreezeJet = function(){ const V=BP.VehicleSys; if(V._origUJ){ V.updateJet=V._origUJ; V._origUJ=null; } };
window.__freezeSim = function(){ const aw=BP.AirWar; if(!aw._qaU){ aw._qaU=aw.update; aw.update=function(){}; } if(BP.G.player&&!BP.G.player._qaPU){ BP.G.player._qaPU=BP.G.player.update; BP.G.player.update=function(){}; } };
window.__unfreezeSim = function(){ const aw=BP.AirWar; if(aw._qaU){ aw.update=aw._qaU; aw._qaU=null; } if(BP.G.player&&BP.G.player._qaPU){ BP.G.player.update=BP.G.player._qaPU; BP.G.player._qaPU=null; } };
window.__begin = function(wave){ __unfreezeSim(); __unfreezeJet(); BP.G.qaBypassLock=true; BP.Input.adsDown=false; BP.Input.adsPressed=false; try{ BP.Director.reset(); }catch(e){} if(BP.AirWar.active) BP.AirWar.abort(); const aw=BP.AirWar.ensureSave(); aw.researched=Object.assign({}, aw.researched, {j10c:true,j16:true,j35:true,wingman:true,sat_ew:true,j36:true}); aw.hull.j36=100; aw.selected='j36'; const r=BP.AirWar.start('j36'); BP.AirWar.qaSkipTakeoff(); __airStep(0.45, []); if(wave){ BP.AirWar.qaSpawnWave(wave); __airStep(0.05, []); } return r; };
window.__beginWithWing = function(wave){ const aw0=BP.AirWar.ensureSave(); aw0.researched.wingman=true; aw0.wingmen=2; aw0.researched.j36=true; aw0.hull.j36=100; return __begin(wave); };"""
with open_page(L, width=1366, height=820) as pg:
    pg.wait_for_timeout(1500); pg.evaluate(HELP)
    # 1 hub: J-36 doctrine + 9 research items + asymmetric missions
    pg.evaluate("""(() => { BP.G.save.airwing={xp:260,parts:180,kills:41,sorties:12,wins:8,bestWave:6,score:88400,selected:'j36',researched:{j10c:true,j16:true,j35:true,j20_fcs:true,wingman:true,sat_ew:true,j36:true},hull:{j20:88,j36:94},wingmen:2,ewUses:9,f47PreviewSeen:true}; BP.renderHub('airwing'); const r=document.getElementById('radio'); if(r) r.classList.remove('show'); try{ BP.AirHud.hide(); BP.VehicleSys.hideUi&&BP.VehicleSys.hideUi(); }catch(e){} __clean(); })()""")
    pg.wait_for_timeout(450)
    pg.screenshot(path=f'{ROOT}/screenshots/v20_zh_air_hub.png')
    # 2 midday: auto weapon ON + progressive lock + modes strip + wingmen (wave 2)
    pg.evaluate("""(() => { __begin(2); const aw=BP.AirWar, v=BP.G.player.vehicleRef, p=BP.G.player; const es=BP.G.enemies; for(const o of es) o.update=function(){}; const e=es[0]; __aim(e, 160, 2); __freezeJet(); for(let i=1;i<es.length;i++){ es[i].pos.x += (i%2?150:-170); es[i].pos.z += 30 + i*8; }
      __airStep(0.05, [], ['KeyG']); BP.AirHud.cardFor(2); BP.AirHud.cardT = 0.01; BP.Input.adsDown=true; __airStep(0.22, []); __clean(); __freezeSim(); })()""")
    pg.wait_for_timeout(280)
    pg.screenshot(path=f'{ROOT}/screenshots/v20_zh_day_auto.png')
    # 3 storm environment + tactical map
    pg.evaluate("""(() => { if(BP.AirWar.active) BP.AirWar.abort(); __begin(4); const aw=BP.AirWar, v=BP.G.player.vehicleRef, p=BP.G.player; const es=BP.G.enemies; for(const o of es) o.update=function(){}; const e=es[0]; __aim(e, 175, 2); __freezeJet(); for(let i=1;i<es.length;i++){ es[i].pos.x += (i%2?120:-140); es[i].pos.z += 25 + i*6; } __airStep(0.06, [], ['KeyM','KeyG']); BP.AirHud.cardT = 0.01; __airStep(0.15, []); __clean(); __freezeSim(); })()""")
    pg.wait_for_timeout(300)
    pg.screenshot(path=f'{ROOT}/screenshots/v20_zh_storm_map.png')
    # 4 J-36 on AEGIS runway (three engines / no-tail planform)
    pg.evaluate("""(() => { if(BP.AirWar.active) BP.AirWar.abort(); __unfreezeJet(); BP.G.qaBypassLock=true; try{ BP.Director.reset(); }catch(e){} BP.G.save.airwing.researched.j36=true; BP.G.save.airwing.hull.j36=100; BP.AirWar.start('j36'); BP.AirWar.applyEnvironment(3); __airStep(0.5, []); const p=BP.G.player, v=p.vehicleRef; p.yaw=Math.PI+0.5; p.pitch=-0.04; v.yaw=p.yaw+Math.PI; __airStep(0.12, []); __clean(); })()""")
    pg.wait_for_timeout(300)
    pg.screenshot(path=f'{ROOT}/screenshots/v20_zh_j36_runway.png')
    # 5 daybreak boss fight: F-47 + MQ-28 drones + J-36 wingmen
    pg.evaluate("""(() => { if(BP.AirWar.active) BP.AirWar.abort(); __begin(6); const aw=BP.AirWar; const es=BP.G.enemies; for(const o of es) o.update=function(){}; const boss=es.find(e=>e._aw&&e._aw.boss); boss.takeDamage(boss.maxHp*0.38,'body',{weapon:{pen:1,name:'t'}}); __airStep(0.08, []); const p=BP.G.player, v=p.vehicleRef; __aim(boss, 120, 3); __freezeJet(); for(const o of es) if(o!==boss){ o.pos.x += (o.pos.x>boss.pos.x?1:-1)*(70+Math.random()*40); o.pos.z += 30; } BP.AirHud.cardFor(6); BP.AirHud.cardT = 0.01; __airStep(0.05, [], ['KeyG']); BP.Input.adsDown=true; __airStep(0.3, []); __clean(); __freezeSim(); })()""")
    pg.wait_for_timeout(280)
    pg.screenshot(path=f'{ROOT}/screenshots/v20_zh_boss_combat.png')
    # 6 S result
    pg.evaluate("""(() => { __begin(1); for (let w=1; w<=6; w++) { if(w>1) BP.AirWar.qaSpawnWave(w); __airStep(0.25, []); BP.AirWar.qaKillAll(); __airStep(0.35, []); if(!BP.AirWar.active) break; __airStep(3.4, []); } __airStep(2.2, []); })()""")
    pg.wait_for_timeout(600)
    print('final', json.dumps(pg.evaluate("({mode:BP.G.mode, active:BP.AirWar.active, res:BP.G.airWarResult&&{win:BP.G.airWarResult.win,rating:BP.G.airWarResult.rating,score:BP.G.airWarResult.score,ac:BP.G.airWarResult.aircraftId,baseHp:BP.G.airWarResult.baseHp,vipLost:BP.G.airWarResult.vipLost}, errs:__BP.errors.slice(-2)})"), ensure_ascii=False))
    pg.screenshot(path=f'{ROOT}/screenshots/v20_zh_air_result.png')
