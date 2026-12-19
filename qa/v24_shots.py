import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
HELP=r"""
window.__airStep = function(sec, hold, just) { hold=hold||[]; for (const k of hold) BP.Input.keys.add(k); for (const k of (just||[])) BP.Input.justKeys.add(k); let left=sec,n=0; while(left>1e-6&&n<8000){ const dt=Math.min(1/30,left); BP.G.time+=dt; BP.G.runTime+=dt; BP.G.player.update(dt); if(BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); BP.Input.endFrame(); left-=dt;n++; if(!BP.G.airWarActive && BP.G.mode!=='playing') break;} for(const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-2); };
window.__clean = function(){ try{ document.getElementById('toast').className='toast'; const r=document.getElementById('radio'); if(r) r.classList.remove('show'); }catch(e){} };
window.__aim = function(t, back, up){ const p=BP.G.player, v=p.vehicleRef; v.pos.set(t.pos.x+Math.sin(p.yaw)*back, t.pos.y+up, t.pos.z+Math.cos(p.yaw)*back); const dx=t.pos.x-v.pos.x, dy=t.pos.y-v.pos.y, dz=t.pos.z-v.pos.z; p.yaw=Math.atan2(-dx,-dz); p.pitch=Math.atan2(dy, Math.hypot(dx,dz)); v.yaw=p.yaw+Math.PI; v.airState='air'; v.speedCur=48; v.throttle=0.7; };
window.__freezeJet = function(){ const V=BP.VehicleSys; if(!V._origUJw){ V._origUJw=V.updateJet; } V.updateJet=function(p,v,dt){ const x=v.pos.x,y=v.pos.y,z=v.pos.z,yw=p.yaw,pt=p.pitch,vy=v.yaw; V._origUJw.call(V,p,v,dt); v.pos.set(x,y,z); if(v.root) v.root.position.set(x,y,z); p.yaw=yw; p.pitch=pt; v.yaw=vy; }; };
window.__unfreezeJet = function(){ const V=BP.VehicleSys; if(V._origUJw){ V.updateJet=V._origUJw; V._origUJw=null; } };
window.__freezeSim = function(){ const aw=BP.AirWar; if(!aw._qaU){ aw._qaU=aw.update; aw.update=function(){}; } if(BP.G.player&&!BP.G.player._qaPU){ BP.G.player._qaPU=BP.G.player.update; BP.G.player.update=function(){}; } };
window.__unfreezeSim = function(){ const aw=BP.AirWar; if(aw._qaU){ aw.update=aw._qaU; aw._qaU=null; } if(BP.G.player&&BP.G.player._qaPU){ BP.G.player.update=BP.G.player._qaPU; BP.G.player._qaPU=null; } };
window.__allRes = function(){ const o={}; for(const r of BP.AirWarUI.RESEARCH) o[r.id]=true; return o; };
window.__prep = function(sel){ const aw=BP.AirWar.ensureSave(); aw.researched=__allRes(); aw.hull={}; for(const id of Object.keys(BP.AIRCRAFT)) aw.hull[id]=95; aw.hull.j36=97; aw.hull.j20=94; aw.hull.f47=90; aw.xp=720; aw.parts=420; aw.kills=82; aw.sorties=24; aw.wins=17; aw.bestWave=6; aw.score=176400; aw.selected=sel||'j36'; return aw; };
window.__hub = function(sel){ __unfreezeSim(); __unfreezeJet(); if(BP.AirWar.active) BP.AirWar.abort(); const aw=__prep(sel||'j36'); aw.campaign={sortie:23,day:4,cycle:2,control:88,enemyMorale:31,streak:4,bestStreak:5,threat:8,wingXp:360,wingLevel:4,log:[{sortie:23,day:4,win:true,rating:'S',score:20600,title:'防空压制 · 第 4/5 阶段摧毁 SAM 阵地',delta:11,threat:8},{sortie:22,day:4,win:true,rating:'A',score:15100,title:'空优扫荡 · 第 3/5 阶段高威胁六代机猎杀',delta:9,threat:8},{sortie:21,day:3,win:false,rating:'B',score:6800,title:'隐身蜂群 · 第 2/4 阶段反跑道拦截',delta:-5,threat:7}]}; BP.AirWar.selectAircraft(aw.selected); BP.renderHub('airwing'); __clean(); };
window.__startStory = function(wave, ac){ __unfreezeSim(); __unfreezeJet(); BP.Input.adsDown=false; BP.Input.adsPressed=false; BP.Input.mouseDown=false; if(BP.AirWar.active) BP.AirWar.abort(); try{ BP.Director.reset(); }catch(e){} __prep(ac||'j36'); const r=BP.AirWar.start(ac||'j36'); BP.G.qaBypassLock=true; BP.AirWar.qaSkipTakeoff(); __airStep(0.45, []); if(wave) { BP.AirWar.qaSpawnWave(wave); __airStep(0.05, []); } return r; };
true;
"""
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1440, height=1180) as pg:
    pg.wait_for_timeout(1600); pg.evaluate(HELP); pg.evaluate("__hub('j36')"); pg.wait_for_timeout(500)
    pg.screenshot(path=ROOT+'/screenshots/v24_zh_air_hub.png')

    # 1) real-scale AEGIS-7 aerial overview (clean scenic shot of island, runway, tower, hangars)
    info=pg.evaluate("""(() => { __startStory(1,'j36'); const aw=BP.AirWar, v=BP.G.player.vehicleRef, p=BP.G.player, es=BP.G.enemies; for(const o of BP.G.enemies) o.update=function(){}; for(const e of es) if(e.alive){ e.pos.set(700,240,700); if(e.group) e.group.position.copy(e.pos); } try{ aw.applyEnvironment(2); }catch(e){} __freezeSim(); const cam=BP.G.camera; cam.fov=60; cam.updateProjectionMatrix(); cam.position.set(86, 66, 64); cam.up.set(0,1,0); cam.lookAt(-16, 8, -330); const ah=document.getElementById('awHud'); if(ah) ah.style.display='none'; const hd=document.getElementById('hud'); if(hd) hd.style.setProperty('display','none','important'); const vh=document.getElementById('vehHud'); if(vh) vh.style.setProperty('display','none','important'); __clean(); return {cam:[cam.position.x,cam.position.y,cam.position.z], errs:__BP.errors.slice(-2)}; })()""")
    print('airbase', json.dumps(info, ensure_ascii=False)); pg.wait_for_timeout(450)
    pg.screenshot(path=ROOT+'/screenshots/v24_zh_airbase_overview.png')
    pg.evaluate("""(() => { const ah=document.getElementById('awHud'); if(ah) ah.style.display=''; const hd=document.getElementById('hud'); if(hd) hd.style.removeProperty('display'); const vh=document.getElementById('vehHud'); if(vh) vh.style.removeProperty('display'); })()""")

    # 2) takeoff roll on the 624m runway (south threshold, clearing the threshold lights)
    info=pg.evaluate("""(() => { __startStory(0,'j36'); const aw=BP.AirWar, p=BP.G.player, v=p.vehicleRef, es=BP.G.enemies; for(const o of BP.G.enemies) o.update=function(){}; for(const e of es) if(e.alive){ e.pos.set(760,240,760); if(e.group) e.group.position.copy(e.pos); } aw.waveState='ready'; v.airState='ground'; v.pos.set(-26, 0.10 + (v.aircraft.clearance||0), -70); v.yaw=Math.PI; p.yaw=0; p.pitch=0; v.speedCur=0; v.throttle=0; v.airState='ground'; v.landing=null; v._vrHold=0; let n=0; while(n<320 && v.airState==='ground' && v.speedCur < (v.aircraft.takeoff||32)*0.88){ __airStep(0.05, ['KeyW']); n++; } __airStep(0.05, []); __clean(); return {n, st:v.airState, x:+v.pos.x.toFixed(1), z:+v.pos.z.toFixed(1), spd:+v.speedCur.toFixed(1), vr:+(v.aircraft.takeoff||0).toFixed(1), errs:__BP.errors.slice(-2)}; })()""")
    print('takeoff', json.dumps(info, ensure_ascii=False)); pg.wait_for_timeout(250)
    pg.screenshot(path=ROOT+'/screenshots/v24_zh_runway_takeoff.png')

    # 3) cockpit view in a turning dogfight over the expanded theater
    info=pg.evaluate("""(() => { __startStory(2,'j36'); const aw=BP.AirWar, p=BP.G.player, v=p.vehicleRef, es=BP.G.enemies.filter(e=>e.alive); for(const o of BP.G.enemies) o.update=function(){}; const foe=es.find(e=>e._aw&&e._aw.role!=='drone')||es[0]; __aim(foe, 210, 2.0); __freezeJet(); let i=0; for(const o of es){ if(o===foe) continue; const ang=1.2+i*1.9, R=88+i*46; o.pos.set(foe.pos.x+Math.cos(ang)*R, foe.pos.y+6+(i%3)*10, foe.pos.z-50-i*50); if(o.group) o.group.position.copy(o.pos); i++; } v.camZoom=1; v.camView=1; aw.awacsMark=foe; aw.awacsMarkT=99; BP.AirHud.cardFor(2); BP.AirHud.cardT=0.01; BP.Input.adsDown=true; __airStep(1.15, []); v.awLockTarget=null; v.awLockT=0; v.awLockHold=false; v._awLockFired=false; aw.awacsMark=foe; aw.awacsMarkT=99; __airStep(0.14, []); __clean(); aw.awacsMark=foe; aw.awacsMarkT=99; __freezeSim(); const q=aw.qaState(); return {foe:foe.displayName, camZoom:q.jet.camZoom, rootVis:q.jet.rootVisible, cockpit:document.querySelector('#awHud').classList.contains('cockpit'), errs:__BP.errors.slice(-2)}; })()""")
    print('cockpit', json.dumps(info, ensure_ascii=False)); pg.wait_for_timeout(280)
    pg.screenshot(path=ROOT+'/screenshots/v24_zh_cockpit_combat.png')

    # 4) SEAD: SAM site 3D view + HUD warning + ARM shot inbound
    info=pg.evaluate("""(() => { __unfreezeJet(); __startStory(0,'j36'); const aw=BP.AirWar, p=BP.G.player, v=p.vehicleRef; aw.qaSpawnSead(4); __airStep(0.08, []); for(const o of BP.G.enemies){ o.update=function(){}; const e=o; e.pos.set(v.pos.x+360, 150, v.pos.z-260); if(e.group) e.group.position.copy(e.pos); } const sm=aw.sams[0]; __freezeJet(); v.pos.set(sm.x+150, 62, sm.z+190); p.yaw=Math.atan2(-(sm.x-v.pos.x), -(sm.z-v.pos.z)); p.pitch=-0.06; v.yaw=p.yaw+Math.PI; v.airsState='air'; v.airState='air'; v.speedCur=88; v.armAmmo=3; v.armCd=0; aw.sams.forEach((s,i)=>{ s.fireCd = i===0?0.7:6.0; }); aw._samWarnT=-99; __airStep(0.35, []); const ok=aw.fireArm(v); __airStep(0.55, []); __clean(); aw.sams[0].fireCd=1.2; __freezeSim(); const q=aw.qaState(); return {ok, sams:q.sams.map(s=>({id:s.id,alive:s.alive,d:Math.round(Math.hypot(s.x-v.pos.x,s.z-v.pos.z))})), arms:q.arms, armAmmo:q.jet.armAmmo, warn:(document.querySelector('#awWarn')||{}).innerText||'', modes:(document.querySelector('#awModes')||{}).innerText||'', errs:__BP.errors.slice(-2)}; })()""")
    print('sead3d', json.dumps(info, ensure_ascii=False)); pg.wait_for_timeout(320)
    pg.screenshot(path=ROOT+'/screenshots/v24_zh_sead_sam_arm.png')

    # 5) SEAD tactical map: expanded theater grid, runway to scale, red SAM diamonds with 460m range rings
    info=pg.evaluate("""(() => { __startStory(0,'j36'); const aw=BP.AirWar, p=BP.G.player, v=p.vehicleRef; aw.qaSpawnSead(4); __airStep(0.1, []); for(const o of BP.G.enemies){ o.update=function(){}; } __freezeJet(); v.pos.set(-26, 140, -360); p.yaw=0; p.pitch=0; v.yaw=Math.PI; aw.sams.forEach(s=>{ s.fireCd=999; }); aw.mapOpen=true; BP.AirHud.cardT=0; try{BP.AirHud.card.classList.remove('show');}catch(e){} __airStep(0.06, []); __clean(); aw.mapOpen=true; BP.AirHud.cardT=0; try{BP.AirHud.card.classList.remove('show');}catch(e){} __freezeSim(); return {open:aw.mapOpen, sams:aw.sams.length, info:(document.querySelector('#awMapInfo')||{}).innerText||'', errs:__BP.errors.slice(-2)}; })()""")
    print('seadmap', json.dumps(info, ensure_ascii=False)); pg.wait_for_timeout(350)
    pg.screenshot(path=ROOT+'/screenshots/v24_zh_sead_tactical_map.png')
    print('zh errs', pg.evaluate('__BP.errors.length'))

with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=en', width=1440, height=1180) as pg:
    pg.wait_for_timeout(1600); pg.evaluate(HELP); pg.evaluate("__hub('j36')"); pg.wait_for_timeout(500)
    en=pg.evaluate("({lang:BP.I18N&&BP.I18N.lang, txt:(document.querySelector('#overlay')||{}).innerText||'', errs:__BP.errors.length})")
    print('en', json.dumps({'lang':en.get('lang'),'has':{k:(k in en['txt']) for k in ['AIR SUPREMACY 5.0','624m','COCKPIT VIEW','SEAD ARM','212x676m','AEGIS-7 AIRBASE']},'errs':en.get('errs')}, ensure_ascii=False))
    pg.screenshot(path=ROOT+'/screenshots/v24_en_air_hub.png')
print('SHOTS_DONE')
