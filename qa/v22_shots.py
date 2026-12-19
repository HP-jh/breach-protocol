import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
HELP=r"""
window.__airStep = function(sec, hold, just) { hold=hold||[]; for (const k of hold) BP.Input.keys.add(k); for (const k of (just||[])) BP.Input.justKeys.add(k); let left=sec,n=0; while(left>1e-6&&n<8000){ const dt=Math.min(1/30,left); BP.G.time+=dt; BP.G.runTime+=dt; BP.G.player.update(dt); if(BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); BP.Input.endFrame(); left-=dt;n++; if(!BP.G.airWarActive && BP.G.mode!=='playing') break;} for(const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-2); };
window.__clean = function(){ try{ document.getElementById('toast').className='toast'; const r=document.getElementById('radio'); if(r) r.classList.remove('show'); }catch(e){} };
window.__aim = function(t, back, up){ const p=BP.G.player, v=p.vehicleRef; v.pos.set(t.pos.x+Math.sin(p.yaw)*back, t.pos.y+up, t.pos.z+Math.cos(p.yaw)*back); const dx=t.pos.x-v.pos.x, dy=t.pos.y-v.pos.y, dz=t.pos.z-v.pos.z; p.yaw=Math.atan2(-dx,-dz); p.pitch=Math.atan2(dy, Math.hypot(dx,dz)); v.yaw=p.yaw+Math.PI; v.airState='air'; v.speedCur=48; v.throttle=0.7; };
window.__freezeJet = function(){ const V=BP.VehicleSys; if(!V._origUJw){ V._origUJw=V.updateJet; } V.updateJet=function(p,v,dt){ const x=v.pos.x,y=v.pos.y,z=v.pos.z,yw=p.yaw,pt=p.pitch,vy=v.yaw; V._origUJw.call(V,p,v,dt); v.pos.set(x,y,z); p.yaw=yw; p.pitch=pt; v.yaw=vy; }; };
window.__unfreezeJet = function(){ const V=BP.VehicleSys; if(V._origUJw){ V.updateJet=V._origUJw; V._origUJw=null; } };
window.__freezeSim = function(){ const aw=BP.AirWar; if(!aw._qaU){ aw._qaU=aw.update; aw.update=function(){}; } if(BP.G.player&&!BP.G.player._qaPU){ BP.G.player._qaPU=BP.G.player.update; BP.G.player.update=function(){}; } };
window.__unfreezeSim = function(){ const aw=BP.AirWar; if(aw._qaU){ aw.update=aw._qaU; aw._qaU=null; } if(BP.G.player&&BP.G.player._qaPU){ BP.G.player.update=BP.G.player._qaPU; BP.G.player._qaPU=null; } };
window.__allRes = function(){ const o={}; for(const r of BP.AirWarUI.RESEARCH) o[r.id]=true; return o; };
window.__prep = function(sel){ const aw=BP.AirWar.ensureSave(); aw.researched=__allRes(); aw.hull={}; for(const id of Object.keys(BP.AIRCRAFT)) aw.hull[id]=95; aw.hull.j36=96; aw.hull.j50=92; aw.hull.td7e=97; aw.hull.f47=88; aw.hull.td7w=90; aw.xp=620; aw.parts=380; aw.kills=74; aw.sorties=21; aw.wins=14; aw.bestWave=6; aw.score=152400; aw.selected=sel||'td7e'; return aw; };
window.__hub = function(sel){ __unfreezeSim(); __unfreezeJet(); if(BP.AirWar.active) BP.AirWar.abort(); const aw=__prep(sel||'td7e'); aw.campaign={sortie:21,day:4,cycle:2,control:86,enemyMorale:34,streak:3,bestStreak:5,threat:8,wingXp:320,wingLevel:4,log:[{sortie:21,day:4,win:true,rating:'S',score:19800,title:'空优扫荡 · 第 3/5 阶段高威胁六代机猎杀',delta:11,threat:8},{sortie:20,day:4,win:true,rating:'A',score:14200,title:'王牌对决 · 第 5/5 阶段 TD-7W 天罚',delta:9,threat:8},{sortie:19,day:3,win:false,rating:'B',score:6100,title:'隐身蜂群 · 第 2/4 阶段反跑道拦截',delta:-5,threat:7}]}; BP.AirWar.selectAircraft(aw.selected); BP.renderHub('airwing'); __clean(); };
window.__startCamp = function(cp, ac){ __unfreezeSim(); __unfreezeJet(); BP.Input.adsDown=false; BP.Input.adsPressed=false; BP.Input.mouseDown=false; if(BP.AirWar.active) BP.AirWar.abort(); try{ BP.Director.reset(); }catch(e){} const aw=__prep(ac||'td7e'); aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:50,enemyMorale:60,streak:0,bestStreak:0,threat:1,wingXp:0,wingLevel:1,log:[]}, cp||{}); const r=BP.AirWar.startCampaign(ac||'td7e'); BP.G.qaBypassLock=true; BP.AirWar.qaSkipTakeoff(); __airStep(0.45, []); return r; };
window.__startStory = function(wave, ac){ __unfreezeSim(); __unfreezeJet(); BP.Input.adsDown=false; BP.Input.adsPressed=false; BP.Input.mouseDown=false; if(BP.AirWar.active) BP.AirWar.abort(); try{ BP.Director.reset(); }catch(e){} __prep(ac||'td7e'); const r=BP.AirWar.start(ac||'td7e'); BP.G.qaBypassLock=true; BP.AirWar.qaSkipTakeoff(); __airStep(0.45, []); BP.AirWar.qaSpawnWave(wave||2); __airStep(0.05, []); return r; };
true;
"""
HIGH={'sortie':21,'day':4,'cycle':2,'control':86,'enemyMorale':34,'streak':3,'bestStreak':5,'threat':8,'wingXp':320,'wingLevel':4}

with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1440, height=1180) as pg:
    pg.wait_for_timeout(1600); pg.evaluate(HELP); pg.evaluate("__hub('td7e')"); pg.wait_for_timeout(600)
    pg.screenshot(path=ROOT+'/screenshots/v22_zh_air_hub.png')
    # selected profile
    pg.evaluate("document.querySelector('.aw-selected').scrollIntoView({block:'start'})"); pg.wait_for_timeout(350)
    pg.screenshot(path=ROOT+'/screenshots/v22_zh_selected_td7e.png')
    # research tree
    pg.evaluate("document.querySelector('.aw-research').scrollIntoView({block:'start'})"); pg.wait_for_timeout(350)
    pg.screenshot(path=ROOT+'/screenshots/v22_zh_research_tree.png')

    # high-threat sweep with F/A-XX and TD-7W
    info=pg.evaluate("""(() => { __startCamp(%s,'td7e'); const modes=BP.AirWar.campaignPlan.map(p=>p.m.mode); const si=modes.indexOf('sweep')+1; BP.AirWar.qaSpawnWave(si); __airStep(0.12, []); const aw=BP.AirWar, es=BP.G.enemies; for(const o of es) o.update=function(){}; const foe=es.find(e=>e.ac.id==='td7w')||es.find(e=>e.ac.id==='faxx')||es[0]; __aim(foe, 205, 1.5); __freezeJet(); let i=0; for(const o of es){ if(o===foe) continue; o.pos.x += (i%%2? 105 : -105) + i*10; o.pos.y += 6 + (i%%3)*9; o.pos.z += 55 + i*9; i++; } BP.AirHud.cardFor(si); BP.AirHud.cardT=0.01; __airStep(0.05, ['KeyG']); BP.Input.adsDown=true; __airStep(0.34, []); __clean(); __freezeSim(); return {modes, threat:aw.campaignPreview().threat, env:aw.envWave, theme:aw.currentEnv().theme, foe:foe.ac.id, comp:es.map(e=>e.ac.id), errs:__BP.errors.slice(-2)}; })()""" % json.dumps(HIGH))
    print('sweep', json.dumps(info, ensure_ascii=False))
    pg.wait_for_timeout(320); pg.screenshot(path=ROOT+'/screenshots/v22_zh_high_threat_sweep.png')

    # TD-7W boss phase 2
    info=pg.evaluate("""(() => { __startCamp(%s,'td7e'); const modes=BP.AirWar.campaignPlan.map(p=>p.m.mode); const bi=modes.indexOf('boss')+1; BP.AirWar.qaSpawnWave(bi); __airStep(0.1, []); const aw=BP.AirWar, es=BP.G.enemies; for(const o of es) o.update=function(){}; const boss=es.find(e=>e._aw&&e._aw.boss); boss.pos.set(60, 220, 60); if(boss.group) boss.group.position.copy(boss.pos); boss.takeDamage(boss.maxHp*0.38,'body',{weapon:{pen:1,name:'t'}}); __airStep(0.09, []); __aim(boss, 165, 1.5); __freezeJet(); const v=BP.G.player.vehicleRef; { const dx=boss.pos.x-v.pos.x, dz=boss.pos.z-v.pos.z, L=Math.hypot(dx,dz)||1, fx=dx/L, fz=dz/L, sx=-fz, sz=fx; let i=0; for(const o of es){ if(o===boss) continue; const side=(i%%2?1:-1)*(100+Math.floor(i/2)*55), fwd=35+Math.floor(i/2)*45; o.pos.set(boss.pos.x + sx*side + fx*fwd, boss.pos.y + 5 + (i%%3)*9, boss.pos.z + sz*side + fz*fwd); if(o.group) o.group.position.copy(o.pos); i++; } } BP.AirHud.cardFor(bi); BP.AirHud.cardT=0.01; __airStep(0.05, ['KeyG']); BP.Input.adsDown=true; __airStep(0.32, []); __clean(); __freezeSim(); return {modes, bi, boss:boss.ac.id, gen:boss.ac.gen, phase:boss._aw.phase, n:es.length, env:aw.envWave, theme:aw.currentEnv().theme, errs:__BP.errors.slice(-2)}; })()""" % json.dumps(HIGH))
    print('boss', json.dumps(info, ensure_ascii=False))
    pg.wait_for_timeout(320); pg.screenshot(path=ROOT+'/screenshots/v22_zh_td7w_boss.png')

    # TD-7E directed energy interception
    info=pg.evaluate("""(() => { __startStory(2,'td7e'); BP.AirHud.cardT=0; BP.AirHud.card.classList.remove('show'); const aw=BP.AirWar, v=BP.G.player.vehicleRef, es=BP.G.enemies; for(const o of es) o.update=function(){}; for(let i=1;i<es.length;i++) es[i].pos.set(560,220,560); const e=es[0]; e.pos.set(v.pos.x+150, v.pos.y+18, v.pos.z+40); v._deCd=0; BP.Input.mouseDown=false; BP.Input.adsDown=false;
      const r=BP.Director.fireRocket({x:v.pos.x+26,y:v.pos.y+2,z:v.pos.z+82},{x:0,y:0,z:30},{kind:'jet',owner:'enemy',dmg:10,radius:1,pen:.1,gravity:0,speed:30,homing:true,target:v,turnRate:.2,life:3,weapon:{name:'QA',pen:.1}});
      __airStep(0.02, []);
      const toast=(document.getElementById('toast')||{}).innerText||''; return {de:!!r._de, hom:!!r.homing, inc:BP.G.stats.deIntercepts||0, toast:toast.slice(0,120), cd:+(v._deCd||0).toFixed(2), errs:__BP.errors.slice(-2)}; })()""")
    print('de', json.dumps(info, ensure_ascii=False))
    pg.wait_for_timeout(15); pg.screenshot(path=ROOT+'/screenshots/v22_zh_td7e_de.png')
    print('zh errs', pg.evaluate('__BP.errors.length'))

with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=en', width=1440, height=1000) as pg:
    pg.wait_for_timeout(1600); pg.evaluate(HELP); pg.evaluate("__hub('td7w')"); pg.wait_for_timeout(600)
    en=pg.evaluate("({lang:BP.I18N&&BP.I18N.lang, txt:(document.querySelector('#overlay')||{}).innerText||'', errs:__BP.errors.length})")
    print('en', json.dumps({'lang':en.get('lang'),'has':{k:(k in en['txt']) for k in ['AIR SUPREMACY 4.1','24-NODE R&D','F/A-XX','J-50','FH-97A','7TH GEN','J-36B','TD-7E','THEATER PERSISTENCE','research']},'errs':en.get('errs')}, ensure_ascii=False))
    pg.screenshot(path=ROOT+'/screenshots/v22_en_air_hub.png')
print('SHOTS_DONE')
