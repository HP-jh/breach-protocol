import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
HELP=r"""window.__airStep = function(sec, hold, just) { hold=hold||[]; for (const k of hold) BP.Input.keys.add(k); for (const k of (just||[])) BP.Input.justKeys.add(k); let left=sec,n=0; while(left>1e-6&&n<8000){ const dt=Math.min(1/30,left); BP.G.time+=dt; BP.G.runTime+=dt; BP.G.player.update(dt); if(BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); BP.Input.endFrame(); left-=dt;n++; if(!BP.G.airWarActive && BP.G.mode!=='playing') break;} for(const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-2); };
window.__clean = function(){ try{ document.getElementById('toast').className='toast'; const r=document.getElementById('radio'); if(r) r.classList.remove('show'); }catch(e){} };
window.__aim = function(t, back, up){ const p=BP.G.player, v=p.vehicleRef; v.pos.set(t.pos.x+Math.sin(p.yaw)*back, t.pos.y+up, t.pos.z+Math.cos(p.yaw)*back); const dx=t.pos.x-v.pos.x, dy=t.pos.y-v.pos.y, dz=t.pos.z-v.pos.z; p.yaw=Math.atan2(-dx,-dz); p.pitch=Math.atan2(dy, Math.hypot(dx,dz)); v.yaw=p.yaw+Math.PI; v.airState='air'; v.speedCur=48; v.throttle=0.7; };
window.__freezeJet = function(){ const V=BP.VehicleSys; if(!V._origUJ) V._origUJ=V.updateJet; if(!V._origUJw){ V._origUJw=V.updateJet; } V.updateJet=function(p,v,dt){ const x=v.pos.x,y=v.pos.y,z=v.pos.z,yw=p.yaw,pt=p.pitch,vy=v.yaw; V._origUJw.call(V,p,v,dt); v.pos.set(x,y,z); p.yaw=yw; p.pitch=pt; v.yaw=vy; }; };
window.__unfreezeJet = function(){ const V=BP.VehicleSys; if(V._origUJw){ V.updateJet=V._origUJw; V._origUJw=null; } };
window.__freezeSim = function(){ const aw=BP.AirWar; if(!aw._qaU){ aw._qaU=aw.update; aw.update=function(){}; } if(BP.G.player&&!BP.G.player._qaPU){ BP.G.player._qaPU=BP.G.player.update; BP.G.player.update=function(){}; } };
window.__unfreezeSim = function(){ const aw=BP.AirWar; if(aw._qaU){ aw.update=aw._qaU; aw._qaU=null; } if(BP.G.player&&BP.G.player._qaPU){ BP.G.player.update=BP.G.player._qaPU; BP.G.player._qaPU=null; } };
window.__prep = function(){ const aw=BP.AirWar.ensureSave(); aw.researched=Object.assign({},aw.researched,{j10c:true,j16:true,j35:true,j47preview:true,j20_fcs:true,stealth_maint:true,wingman:true,sat_ew:true,j36:true}); aw.hull=Object.assign({},{j20:92,j36:96,j16:88,j35:85,j10c:90,f47:74}, aw.hull||{}); aw.selected='j36'; aw.wingmen=2; return aw; };
window.__hub = function(){ __unfreezeSim(); __unfreezeJet(); if(BP.AirWar.active) BP.AirWar.abort(); const aw=__prep(); aw.xp=420; aw.parts=310; aw.kills=58; aw.sorties=17; aw.wins=12; aw.bestWave=6; aw.score=126400; aw.campaign={sortie:4,day:3,cycle:1,control:64,enemyMorale:44,streak:2,bestStreak:3,threat:2,wingXp:130,wingLevel:2,log:[{sortie:4,day:2,win:true,rating:'A',score:12400,title:'空优扫荡 · 第 3/4 阶段破晓决战',delta:10,threat:2},{sortie:3,day:2,win:true,rating:'S',score:15100,title:'拦截 · 第 1/4 阶段反跑道拦截',delta:13,threat:2},{sortie:2,day:1,win:false,rating:'C',score:4200,title:'体系破击 · 第 3/3 阶段空警-500护航',delta:-4,threat:1}]}; BP.AirWar.selectAircraft('j36'); BP.renderHub('airwing'); __clean(); };
window.__startCamp = function(cp){ __unfreezeSim(); __unfreezeJet(); BP.Input.adsDown=false; BP.Input.adsPressed=false; BP.Input.mouseDown=false; if(BP.AirWar.active) BP.AirWar.abort(); try{ BP.Director.reset(); }catch(e){} const aw=__prep(); aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:50,enemyMorale:60,streak:0,bestStreak:0,threat:1,wingXp:0,wingLevel:1,log:[]}, cp||{}); const r=BP.AirWar.startCampaign('j36'); BP.G.qaBypassLock=true; BP.AirWar.qaSkipTakeoff(); __airStep(0.45, []); return r; };
true;
"""
def state_save(pg):
    pg.evaluate("""(() => { if(BP.AirWar.active) BP.AirWar.abort(); __prep(); const aw=BP.AirWar.ensureSave(); aw.xp=420; aw.parts=310; aw.kills=58; aw.sorties=17; aw.wins=12; aw.bestWave=6; aw.score=126400; aw.campaign={sortie:4,day:3,cycle:1,control:64,enemyMorale:44,streak:2,bestStreak:3,threat:2,wingXp:130,wingLevel:2,log:[{sortie:4,day:2,win:true,rating:'A',score:12400,title:'空优扫荡 · 第 3/4 阶段破晓决战',delta:10,threat:2},{sortie:3,day:2,win:true,rating:'S',score:15100,title:'拦截 · 第 1/4 阶段反跑道拦截',delta:13,threat:2},{sortie:2,day:1,win:false,rating:'C',score:4200,title:'体系破击 · 第 3/3 阶段空警-500护航',delta:-4,threat:1}]}; BP.AirWar.selectAircraft('j36'); BP.renderHub('airwing'); __clean(); })()""")
    pg.wait_for_timeout(500)

# Chinese hub
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1440, height=960) as pg:
    pg.wait_for_timeout(1600); pg.evaluate(HELP); state_save(pg)
    pg.screenshot(path=ROOT+'/screenshots/v21_zh_air_hub.png')
    # campaign escort stage (sortie 0 wave 2: noon, VIP AWACS + F-35 hunters + MQ-28)
    pg.evaluate("""(() => { __startCamp({sortie:0,day:1,control:50,enemyMorale:60}); BP.AirWar.qaSpawnWave(2); __airStep(0.12, []); const aw=BP.AirWar, es=BP.G.enemies; for(const o of es) o.update=function(){}; const foe=es.find(e=>e._aw&&e._aw.role==='hunter')||es[0]; const vip=aw.vip; __aim(foe, 155, 2); __freezeJet();
      let i=0; for(const o of es){ if(o===foe) continue; o.pos.x += (i%2? 95 : -95) + (i*14); o.pos.y += 6 + (i%3)*8; o.pos.z += 40 + i*10; i++; }
      if(vip){ vip.pos.x=foe.pos.x+64; vip.pos.y=foe.pos.y+18; vip.pos.z=foe.pos.z-120; }
      BP.AirHud.cardFor(2); BP.AirHud.cardT=0.01; __airStep(0.05, ['KeyG']); BP.Input.adsDown=true; __airStep(0.24, []); __clean(); __freezeSim(); })()""")
    pg.wait_for_timeout(320); pg.screenshot(path=ROOT+'/screenshots/v21_zh_campaign_escort.png')
    # dusk boss stage in campaign sortie 3 (plan intercept -> swarm -> boss)
    info=pg.evaluate("""(() => { __startCamp({sortie:3,day:2,cycle:1,control:58,enemyMorale:55,streak:2,bestStreak:3,threat:2,wingXp:120,wingLevel:2}); const modes=BP.AirWar.campaignPlan.map(p=>p.m.mode); BP.AirWar.qaSpawnWave(3); __airStep(0.1, []); const aw=BP.AirWar, es=BP.G.enemies; for(const o of es) o.update=function(){}; const boss=es.find(e=>e._aw&&e._aw.boss)||es[0]; boss.takeDamage(boss.maxHp*0.37,'body',{weapon:{pen:1,name:'t'}}); __airStep(0.08, []); __aim(boss, 132, 2); __freezeJet(); let i=0; for(const o of es){ if(o===boss) continue; o.pos.x += (i%2? 88 : -92) + i*10; o.pos.y += 4 + (i%3)*9; o.pos.z += 36 + i*8; i++; } BP.AirHud.cardFor(3); BP.AirHud.cardT=0.01; __airStep(0.05, ['KeyG']); BP.Input.adsDown=true; __airStep(0.26, []); __clean(); __freezeSim(); return {modes, env:aw.envWave, theme:aw.currentEnv().theme, boss:boss.ac.id, n:es.length, errs:__BP.errors.slice(-2)}; })()""")
    print('boss', json.dumps(info, ensure_ascii=False))
    pg.wait_for_timeout(320); pg.screenshot(path=ROOT+'/screenshots/v21_zh_campaign_boss.png')
    # campaign result: win 3 phases from cp sortie 2 (will progress theater)
    res=pg.evaluate("""(() => { __unfreezeSim(); __unfreezeJet(); __startCamp({sortie:2,day:2,cycle:1,control:60,enemyMorale:50,streak:1,bestStreak:2,threat:1,wingXp:80,wingLevel:1}); const total=BP.AirWar.maxWaves; for(let w=1; w<=total; w++){ if(w>1) BP.AirWar.qaSpawnWave(w); __airStep(0.25, []); BP.AirWar.qaKillAll(); __airStep(0.35, []); if(!BP.AirWar.active) break; __airStep(3.4, []); } __airStep(2.2, []); return {mode:BP.G.mode, res:BP.G.airWarResult&&{win:BP.G.airWarResult.win,rating:BP.G.airWarResult.rating,score:BP.G.airWarResult.score,campaign:BP.G.airWarResult.campaign}, errs:__BP.errors.slice(-2)}; })()""")
    print('result', json.dumps(res, ensure_ascii=False))
    pg.wait_for_timeout(650); pg.screenshot(path=ROOT+'/screenshots/v21_zh_campaign_result.png')

# English hub
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=en', width=1440, height=960) as pg:
    pg.wait_for_timeout(1600); pg.evaluate(HELP); state_save(pg)
    en=pg.evaluate("({lang:BP.I18N&&BP.I18N.lang, txt:(document.querySelector('#overlay')||{}).innerText||''})")
    print('en', json.dumps({'lang':en.get('lang'),'has':{k:(k in en['txt']) for k in ['AIR SUPREMACY 4.0','ENDURING AIR CAMPAIGN','8-DIMENSION','THEATER','8 dimensions']},'errs':pg.evaluate('__BP.errors.length')}, ensure_ascii=False))
    pg.screenshot(path=ROOT+'/screenshots/v21_en_air_hub.png')
print('SHOTS_DONE')
