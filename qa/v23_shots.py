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
window.__prep = function(sel){ const aw=BP.AirWar.ensureSave(); aw.researched=__allRes(); aw.hull={}; for(const id of Object.keys(BP.AIRCRAFT)) aw.hull[id]=95; aw.hull.j36=96; aw.hull.j50=92; aw.hull.td7e=97; aw.hull.f47=88; aw.hull.td7w=90; aw.xp=620; aw.parts=380; aw.kills=74; aw.sorties=21; aw.wins=14; aw.bestWave=6; aw.score=152400; aw.selected=sel||'j36'; return aw; };
window.__hub = function(sel){ __unfreezeSim(); __unfreezeJet(); if(BP.AirWar.active) BP.AirWar.abort(); const aw=__prep(sel||'j36'); aw.campaign={sortie:21,day:4,cycle:2,control:86,enemyMorale:34,streak:3,bestStreak:5,threat:8,wingXp:320,wingLevel:4,log:[{sortie:21,day:4,win:true,rating:'S',score:19800,title:'空优扫荡 · 第 3/5 阶段高威胁六代机猎杀',delta:11,threat:8},{sortie:20,day:4,win:true,rating:'A',score:14200,title:'王牌对决 · 第 5/5 阶段 TD-7W 天罚',delta:9,threat:8},{sortie:19,day:3,win:false,rating:'B',score:6100,title:'隐身蜂群 · 第 2/4 阶段反跑道拦截',delta:-5,threat:7}]}; BP.AirWar.selectAircraft(aw.selected); BP.renderHub('airwing'); __clean(); };
window.__startStory = function(wave, ac){ __unfreezeSim(); __unfreezeJet(); BP.Input.adsDown=false; BP.Input.adsPressed=false; BP.Input.mouseDown=false; if(BP.AirWar.active) BP.AirWar.abort(); try{ BP.Director.reset(); }catch(e){} __prep(ac||'j36'); const r=BP.AirWar.start(ac||'j36'); BP.G.qaBypassLock=true; BP.AirWar.qaSkipTakeoff(); __airStep(0.45, []); BP.AirWar.qaSpawnWave(wave||2); __airStep(0.05, []); return r; };
true;
"""
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1440, height=1180) as pg:
    pg.wait_for_timeout(1600); pg.evaluate(HELP); pg.evaluate("__hub('j36')"); pg.wait_for_timeout(500)
    pg.screenshot(path=ROOT+'/screenshots/v23_zh_air_hub.png')

    # 1) combined arms combat: AWACS fire-control track + 2 friendly escorts + 5-drone swarm + X salvo ready
    info=pg.evaluate("""(() => { __startStory(2,'j36'); const aw=BP.AirWar, p=BP.G.player, v=p.vehicleRef, es=BP.G.enemies.filter(e=>e.alive); for(const o of BP.G.enemies) o.update=function(){}; const foe=es.find(e=>e._aw&&e._aw.role!=='drone')||es[0]; __aim(foe, 190, 1.8); __freezeJet(); let i=0; for(const o of es){ if(o===foe) continue; const ang=1.2+i*1.9, R=78+i*42; o.pos.set(foe.pos.x+Math.cos(ang)*R, foe.pos.y+6+(i%3)*9, foe.pos.z-44-i*46); if(o.group) o.group.position.copy(o.pos); i++; } aw.awacsMark=foe; aw.awacsMarkT=99; BP.AirHud.cardFor(2); BP.AirHud.cardT=0.01; BP.Input.adsDown=true; __airStep(1.25, []); v.awLockTarget=null; v.awLockT=0; v.awLockHold=false; v._awLockFired=false; aw.awacsMark=foe; aw.awacsMarkT=99; __airStep(0.16, []); __clean(); aw.awacsMark=foe; aw.awacsMarkT=99; __freezeSim(); return {foe:foe.displayName, allies:aw.airAllies.map(a=>({s:a.short,x:+a.pos.x.toFixed(0),y:+a.pos.y.toFixed(0),z:+a.pos.z.toFixed(0)})), wings:aw.aliveWingmen(), mark:aw.awacsMark&&aw.awacsMark.displayName, errs:__BP.errors.slice(-2)}; })()""")
    print('support', json.dumps(info, ensure_ascii=False))
    pg.wait_for_timeout(280); pg.screenshot(path=ROOT+'/screenshots/v23_zh_air_support_combat.png')

    # 2) X swarm salvo
    info=pg.evaluate("""(() => { const aw=BP.AirWar, v=BP.G.player.vehicleRef, es=BP.G.enemies.filter(e=>e.alive); const foe=es.find(e=>e._aw&&e._aw.role!=='drone')||es[0]; foe.maxHp=foe.hp=Math.max(foe.hp, 6000); v.autoWeapon=false; v.awManualTarget=foe; v.awLockTarget=null; v.awLockT=0; aw.awacsMark=foe; aw.awacsMarkT=20; aw.wingmen.forEach(w=>{w.alive=true; w.ammo=6; w.cd=999; w.pos.set(v.pos.x + (w.side||1)*28, v.pos.y+4, v.pos.z-18);}); BP.Input.adsDown=false; aw.wingSwarmStrike(v); __airStep(0.10, []); __freezeSim(); return {strikeCd:+aw.wingStrikeCd.toFixed(1), rockets:BP.G.rockets.filter(r=>r.kind==='wingman').length, toast:(document.getElementById('toast')||{}).innerText||'', errs:__BP.errors.slice(-2)}; })()""")
    print('salvo', json.dumps(info, ensure_ascii=False))
    pg.wait_for_timeout(220); pg.screenshot(path=ROOT+'/screenshots/v23_zh_swarm_salvo.png')

    # 3) tactical map with AWACS + A1/A2 escorts + wingmen + AWACS-guided ring
    info=pg.evaluate("""(() => { __startStory(6,'j36'); const aw=BP.AirWar, p=BP.G.player, v=p.vehicleRef, es=BP.G.enemies.filter(e=>e.alive); for(const o of BP.G.enemies) o.update=function(){}; __aim(es[0], 220, 2); __freezeJet(); const offs=[[-230,-300],[215,-275],[-85,-165],[120,-195]]; let oi=0; es.forEach((o)=>{ const off=offs[oi%offs.length]; oi++; o.pos.set(v.pos.x+off[0], 125+(oi%3)*30, v.pos.z+off[1]); if(o.group) o.group.position.copy(o.pos); }); const boss=es.find(e=>e._aw&&e._aw.boss); if(boss){ boss.pos.set(v.pos.x, 180, v.pos.z-390); if(boss.group) boss.group.position.copy(boss.pos); } aw.wingmen.forEach(w=>{w.alive=true; w.ammo=6; w.cd=999;}); aw.airAllies.forEach(a=>{a.cd=999; a.ammo=10;}); BP.Input.adsDown=false; v.autoWeapon=false; v._awLockFired=true; aw.awacsMark=boss||es[0]; aw.awacsMarkT=99; __airStep(1.5, []); aw.awacsMark=boss||es[0]; aw.awacsMarkT=99; for(const o of BP.G.enemies){ if(o._aw){o._aw.missileCd=999; o._aw.gunCd=999;} } aw.mapOpen=true; BP.AirHud.cardT=0; try{BP.AirHud.card.classList.remove('show');}catch(e){} __airStep(0.05, []); __clean(); aw.mapOpen=true; BP.AirHud.cardT=0; try{BP.AirHud.card.classList.remove('show');}catch(e){} __freezeSim(); return {open:BP.AirWar.mapOpen, n:es.length, boss:boss&&boss.ac.id, awacs:aw.awacs.short, allies:aw.airAllies.length, wings:aw.aliveWingmen(), errs:__BP.errors.slice(-2)}; })()""")
    print('map', json.dumps(info, ensure_ascii=False))
    pg.wait_for_timeout(350); pg.screenshot(path=ROOT+'/screenshots/v23_zh_awacs_tactical_map.png')
    pg.evaluate("BP.AirWar.mapOpen=false;")

    # 4) ILS landing -> rollout -> turn at south threshold -> rearmed at take-off point
    info=pg.evaluate("""(() => { __startStory(1,'j36'); const aw=BP.AirWar, p=BP.G.player, v=p.vehicleRef, es=BP.G.enemies; for(const o of es) o.update=function(){}; for(const e of es) if(e.alive){ e.pos.set(560,220,560); if(e.group) e.group.position.copy(e.pos); } __unfreezeJet(); v.pos.set(-26,64,-318); v.yaw=0; p.yaw=Math.PI; p.pitch=0; v.airState='landing'; v.landing={phase:'approach',t:0,wp:1}; v.hp=v.maxHp*0.55; v.secAmmo=0; v.flares=1; v.abFuel=0.3; for(let i=0;i<20 && v.airState!=='ground';i++) __airStep(1,[]); __airStep(0.03,[]); try{document.getElementById('radio').classList.remove('show');}catch(e){} __freezeSim(); const toast=(document.getElementById('toast')||{}).innerText||''; return {st:v.airState,x:+v.pos.x.toFixed(1),z:+v.pos.z.toFixed(1),yaw:+v.yaw.toFixed(2),hp:Math.round(v.hp),max:v.maxHp,toast:toast.slice(0,160),errs:__BP.errors.slice(-2)}; })()""")
    print('landing', json.dumps(info, ensure_ascii=False))
    pg.wait_for_timeout(250); pg.screenshot(path=ROOT+'/screenshots/v23_zh_landing_turnaround.png')
    print('zh errs', pg.evaluate('__BP.errors.length'))

with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=en', width=1440, height=1180) as pg:
    pg.wait_for_timeout(1600); pg.evaluate(HELP); pg.evaluate("__hub('j36')"); pg.wait_for_timeout(500)
    en=pg.evaluate("({lang:BP.I18N&&BP.I18N.lang, txt:(document.querySelector('#overlay')||{}).innerText||'', errs:__BP.errors.length})")
    print('en', json.dumps({'lang':en.get('lang'),'has':{k:(k in en['txt']) for k in ['AIR SUPREMACY 4.2','AWACS','2-SHIP ESCORT','SWARM SALVO','KJ-500','E-7A']},'errs':en.get('errs')}, ensure_ascii=False))
    pg.screenshot(path=ROOT+'/screenshots/v23_en_air_hub.png')
print('SHOTS_DONE')
