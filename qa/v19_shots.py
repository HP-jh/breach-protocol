import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
L='file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh'
HELP = """window.__airStep = function(sec, hold, just) { hold=hold||[]; for (const k of hold) BP.Input.keys.add(k); for (const k of (just||[])) BP.Input.justKeys.add(k); let left=sec,n=0; while(left>1e-6&&n<8000){ const dt=Math.min(1/30,left); BP.G.time+=dt; BP.G.runTime+=dt; BP.G.player.update(dt); if(BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); BP.Input.endFrame(); left-=dt;n++; if(!BP.G.airWarActive && BP.G.mode!=='playing') break;} for(const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-2); };
window.__clean = function(){ try{ document.getElementById('toast').className='toast'; const r=document.getElementById('radio'); if(r) r.classList.remove('show'); }catch(e){} };
window.__aim = function(t, back, up){ const p=BP.G.player, v=p.vehicleRef; const bx=-Math.sin(p.yaw)*back, bz=-Math.cos(p.yaw)*back; v.pos.set(t.pos.x+ (Math.sin(p.yaw)*back), t.pos.y+up, t.pos.z + (Math.cos(p.yaw)*back)); const dx=t.pos.x-v.pos.x, dy=t.pos.y-v.pos.y, dz=t.pos.z-v.pos.z; p.yaw=Math.atan2(-dx,-dz); p.pitch=Math.atan2(dy, Math.hypot(dx,dz)); v.yaw=p.yaw+Math.PI; v.airState='air'; v.speedCur=52; v.throttle=0.7; };
window.__freezeJet = function(){ const V=BP.VehicleSys; if(!V._origUJ) V._origUJ=V.updateJet; V.updateJet=function(p,v,dt){ V._origUJ.call(V,p,v,0); }; }; window.__unfreezeJet = function(){ const V=BP.VehicleSys; if(V._origUJ){ V.updateJet=V._origUJ; V._origUJ=null; } };
window.__begin = function(wave, research){ __unfreezeJet(); BP.G.qaBypassLock=true; try{ BP.Director.reset(); }catch(e){} if(BP.AirWar.active) BP.AirWar.abort(); BP.G.save.airwing.researched={j10c:true,j16:true,j35:true,wingman:true,sat_ew:true}; BP.G.save.airwing.hull.j20=100; BP.AirWar.start('j20'); BP.AirWar.qaSkipTakeoff(); __airStep(0.1, []); if(wave){ BP.AirWar.qaSpawnWave(wave); __airStep(0.05, []); } };"""
with open_page(L, width=1366, height=820) as pg:
    pg.wait_for_timeout(1400)
    # 1 hub with missions
    pg.evaluate("""(() => { BP.G.save.airwing={xp:380,parts:260,kills:26,sorties:9,wins:5,bestWave:5,score:52000,selected:'j20',researched:{j10c:true,j16:true,j35:true,wingman:true,sat_ew:true},hull:{j20:88},wingmen:2,ewUses:7}; BP.renderHub('airwing'); const r=document.getElementById('radio'); if(r) r.classList.remove('show'); })()""")
    pg.wait_for_timeout(400)
    pg.screenshot(path=f'{ROOT}/screenshots/v19_zh_air_hub.png')
    # 2 progressive lock HUD (wave 4 ace)
    pg.evaluate(HELP)
    pg.evaluate("""(() => { __begin(4); const aw=BP.AirWar; let e=BP.G.enemies.find(x=>x.alive); e.update=function(){}; e.pos.set(0, 118, -300); const p=BP.G.player, v=p.vehicleRef; v.pos.set(0,120,-238); p.yaw=0; p.pitch=0; v.yaw=Math.PI; v.airState='air'; v.speedCur=52; v.throttle=0.7; __aim(e, 62, 2); BP.AirWar.qaSpawnWave; const others=BP.G.enemies.filter(x=>x!==e); for(const o of others){ o.update=function(){}; o.pos.x += 130 + Math.random()*120; o.pos.z += 40; }
      BP.AirHud.cardFor(4); __airStep(0.02, []); BP.Input.adsDown=true; __airStep(0.34, []); __clean(); })()""")
    pg.wait_for_timeout(250)
    pg.screenshot(path=f'{ROOT}/screenshots/v19_zh_lock_hud.png')
    # 3 lock complete & missile launch + gun pipper (wave 3 escort)
    pg.evaluate("""(() => { if(BP.AirWar.active) BP.AirWar.abort(); __begin(3); const aw=BP.AirWar; const vip=aw.vip; const es=BP.G.enemies.filter(x=>x.alive); es.sort((a,b)=>Math.hypot(a.pos.x-vip.pos.x,a.pos.z-vip.pos.z)-Math.hypot(b.pos.x-vip.pos.x,b.pos.z-vip.pos.z)); const e=es[0]; for(const o of es){ o.update=function(){}; }
      const p=BP.G.player, v=p.vehicleRef; __aim(e, 88, 2); e.pos.x += 26; // offset so VIP visible on left
      BP.Input.adsDown=true; __airStep(0.9, []); __airStep(0.2, []); __clean(); BP.Input.adsDown=false; })()""")
    pg.wait_for_timeout(250)
    pg.screenshot(path=f'{ROOT}/screenshots/v19_zh_escort_vip.png')
    # 4 wave 1 strike defense near AEGIS runway with base warning
    pg.evaluate("""(() => { if(BP.AirWar.active) BP.AirWar.abort(); __begin(1); const aw=BP.AirWar; const p=BP.G.player, v=p.vehicleRef; v.pos.set(-26, 122, 110); p.yaw=0; p.pitch=-0.07; v.yaw=Math.PI; v.airState='air'; v.speedCur=46; v.throttle=0.7; __freezeJet();
      for(let i=0;i<110 && aw.baseHp>=100;i++){ __airStep(0.1, []); const ds=BP.G.enemies.filter(e=>e.alive&&e._aw.role==='strike').map(e=>Math.hypot(e.pos.x+26,e.pos.z+46)); if(ds.length && Math.min(...ds)<108) break; } __clean(); })()""")
    pg.wait_for_timeout(250)
    pg.screenshot(path=f'{ROOT}/screenshots/v19_zh_strike_defense.png')
    # 5 wave 6 boss phase 1 combat
    pg.evaluate("""(() => { if(BP.AirWar.active) BP.AirWar.abort(); __begin(6); const aw=BP.AirWar; const boss=BP.G.enemies.find(e=>e._aw&&e._aw.boss); for(const o of BP.G.enemies) o.update=function(){}; boss.takeDamage(boss.maxHp*0.38,'body',{weapon:{pen:1,name:'t'}}); __airStep(0.08, []); const p=BP.G.player, v=p.vehicleRef; __aim(boss, 74, 2); for(const o of BP.G.enemies) if(o!==boss){ o.pos.x += (o.pos.x>boss.pos.x?1:-1)*(70+Math.random()*60); o.pos.z += 36; } BP.AirHud.cardFor(6); BP.Input.adsDown=true; __airStep(0.3, []); __clean(); BP.Input.adsDown=false; })()""")
    pg.wait_for_timeout(250)
    pg.screenshot(path=f'{ROOT}/screenshots/v19_zh_boss_combat.png')
    # 6 result S screen
    pg.evaluate("""(() => { __begin(1); for (let w=1; w<=6; w++) { if(w>1) BP.AirWar.qaSpawnWave(w); __airStep(0.25, []); BP.AirWar.qaKillAll(); __airStep(0.35, []); if(!BP.AirWar.active) break; __airStep(3.4, []); } __airStep(2.2, []); })()""")
    pg.wait_for_timeout(500)
    print('final', pg.evaluate("({mode:BP.G.mode, active:BP.AirWar.active, res:BP.G.airWarResult&&{win:BP.G.airWarResult.win,rating:BP.G.airWarResult.rating,score:BP.G.airWarResult.score,baseHp:BP.G.airWarResult.baseHp,vipLost:BP.G.airWarResult.vipLost}, errs:__BP.errors.slice(-2)})"))
    pg.screenshot(path=f'{ROOT}/screenshots/v19_zh_air_result.png')
