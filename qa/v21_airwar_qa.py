import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'; L='file://'+ROOT+'/BREACH_PROTOCOL.html'
out={}; fails=[]
def chk(n,c,v=None):
    out[n]={'ok':bool(c)}
    if v is not None: out[n]['v']=v
    if not c: fails.append(n)

HELP=r"""
window.__airStep = function(sec, hold, just) { hold=hold||[]; for (const k of hold) BP.Input.keys.add(k); for (const k of (just||[])) BP.Input.justKeys.add(k); let left=sec,n=0; while(left>1e-6&&n<9000){ const dt=Math.min(1/30,left); BP.G.time+=dt; BP.G.runTime+=dt; BP.G.player.update(dt); if(BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); BP.Input.endFrame(); left-=dt;n++; if(!BP.G.airWarActive && BP.G.mode!=='playing') break;} for(const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-1); };
window.__freeze = function(on){ const V=BP.VehicleSys; if(on){ if(!V._qOrig) V._qOrig=V.updateJet; V.updateJet=function(p,v,dt){ const x=v.pos.x,y=v.pos.y,z=v.pos.z,yw=p.yaw,pt=p.pitch,vy=v.yaw; V._qOrig.call(V,p,v,dt); v.pos.set(x,y,z); if(v.root) v.root.position.set(x,y,z); p.yaw=yw; p.pitch=pt; v.yaw=vy; }; } else if(V._qOrig){ V.updateJet=V._qOrig; V._qOrig=null; } };
window.__prep = function(ac){ const aw=BP.AirWar.ensureSave(); aw.researched=Object.assign({}, aw.researched, {j36:true,j10c:true,j16:true,f47preview:true,j20_fcs:true,wingman:true}); aw.hull=aw.hull||{}; for(const id of ['j36','j10c','j16','f47','j20','j35']) aw.hull[id]=100; aw.selected=ac||aw.selected||'j36'; return aw; };
window.__begin = function(wave, ac){ __freeze(false); BP.G.qaBypassLock=true; BP.Input.adsDown=false; BP.Input.adsPressed=false; BP.Input.mouseDown=false; if(BP.AirWar.active) BP.AirWar.abort(); try{ BP.Director.reset(); }catch(e){} __prep(ac); const r=BP.AirWar.start(ac||'j36'); BP.AirWar.qaSkipTakeoff(); __airStep(0.45, []); if(wave){ BP.AirWar.qaSpawnWave(wave); __airStep(0.05, []); } return r; };
window.__stopEnemies = function(){ for(const o of BP.G.enemies){ o.update=function(){}; } };
window.__place = function(e, dist){ const v=BP.G.player.vehicleRef, p=BP.G.player; __freeze(true); v.pos.set(0,140,-100); p.yaw=0; p.pitch=0; v.yaw=Math.PI; e.pos.set(0,140,-100-dist); e.pos.y=140; };
window.__campWin = function(id, setup){
  __freeze(false); BP.Input.adsDown=false; BP.Input.adsPressed=false; BP.Input.mouseDown=false; if(BP.AirWar.active) BP.AirWar.abort(); try{ BP.Director.reset(); }catch(e){}
  const aw=__prep(id||'j36');
  aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:50,enemyMorale:60,streak:0,bestStreak:0,threat:1,wingXp:0,wingLevel:1,log:[]}, setup||{});
  const r=BP.AirWar.startCampaign(id||'j36'); if(!r.ok) return {start:r};
  BP.AirWar.qaSkipTakeoff(); __airStep(0.45, []);
  const total=BP.AirWar.maxWaves;
  for(let w=1; w<=total; w++){
    if(w>1) BP.AirWar.qaSpawnWave(w);
    __airStep(0.25, []);
    BP.AirWar.qaKillAll(); __airStep(0.35, []);
    if(!BP.AirWar.active) break; __airStep(3.5, []);
  }
  __airStep(2.4, []);
  return {result: BP.G.airWarResult || null, mode: BP.G.mode, active: BP.AirWar.active, cp: JSON.parse(JSON.stringify(BP.AirWar.ensureSave().campaign)), errs: __BP.errors.slice(-2), overlay: (document.querySelector('#overlay')||{}).innerText||''};
};
true;"""

with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1500); pg.evaluate(HELP)
    b=pg.evaluate("({v:BP.VERSION, errs:(__BP.errors||[]).length, ac:Object.keys(BP.AIRCRAFT||{}).length, ids:BP.AIRWING_PLAYER_IDS, res:BP.AirWarUI.RESEARCH.length, env:Object.keys(BP.AirWarUI.ENV_DEFS).length, roe:BP.AirWarUI.ROE_DEFS.map(r=>r.key), meta:BP.AirDims.META.map(m=>m.key)})")
    chk('version_0_21_0_boot_clean', b['v']=='0.21.0' and b['errs']==0, {'v':b['v'],'errs':b['errs']})
    chk('aircraft13_player6_research9_env6_roe4_dimmeta8', b['ac']==13 and b['ids']==['j20','j35','j16','j10c','j36','f47'] and b['res']==9 and b['env']==6 and b['roe']==['auto','escort','focus','hunt'] and b['meta']==['stealth','sensor','energy','maneuver','ew','payload','endurance','coop'])

    dims=pg.evaluate("""(() => { const A=BP.AIRCRAFT, D=BP.AirDims; const all={}; for(const id of Object.keys(A)){ const a=A[id], d=a.dims||{}, dv=D.derivedOf(a), dm=D.modsOf(a); all[id]={keys:Object.keys(d).length, vals:Object.values(d), okv:Object.values(d).every(v=>typeof v==='number'&&v>=0&&v<=100), traits:(a.traits||[]).length, dv, dm:{turn:+dm.turn.toFixed(3), sensorLock:+dm.sensorLock.toFixed(3), abBurn:+dm.abBurn.toFixed(3), reload:+dm.reload.toFixed(3), flareRadius:+dm.flareRadius.toFixed(3), enemyMissileRange:+dm.enemyMissileRange.toFixed(3), wingDmg:+dm.wingDmg.toFixed(3), wingCd:+dm.wingCd.toFixed(3), milMul:+dm.milMul.toFixed(3), abSpeed:+dm.abSpeed.toFixed(3), markerRange:+dm.markerRange.toFixed(1), radarMul:+dm.radarMul.toFixed(3)}}; } return all; })()""")
    chk('all13_have_8_dims_and_traits', all(v['keys']==8 and v['okv'] and v['traits']>=1 for v in dims.values()) and len(dims)==13, {k:[v['keys'],v['traits']] for k,v in dims.items()})
    d=dims
    chk('dimension_profiles_distinct_across_roles',
        d['j36']['dv']=={'air':93,'strike':90,'aware':95,'survive':86,'sustain':94} and d['f35']['dv']['strike']==96 and d['f35']['dv']['air']==78 and d['f22']['dv']['air']==86 and d['f47']['dv']['aware']==97 and d['j16']['dv']['sustain']==90 and d['j16']['dv']['survive']==64 and d['j36']['dv']['air']==max(x['dv']['air'] for x in d.values()) and d['f35']['dv']['strike']==max(x['dv']['strike'] for x in d.values()) and d['f47']['dv']['aware']==max(x['dv']['aware'] for x in d.values()),
        {k:v['dv'] for k,v in d.items() if k in ['j36','f47','f35','f22','j20','j16','j10c']})
    chk('same_category_specialties_are_not_just_weapon_diff',
        (d['f22']['dm']['turn']>d['j36']['dm']['turn'] and d['j36']['dm']['sensorLock']<d['j20']['dm']['sensorLock'] and d['f47']['dm']['flareRadius']>d['j20']['dm']['flareRadius'] and d['f47']['dm']['enemyMissileRange']<d['j20']['dm']['enemyMissileRange'] and d['j36']['dm']['wingDmg']>d['j10c']['dm']['wingDmg'] and d['j36']['dm']['abBurn']<d['j16']['dm']['abBurn'] and d['j16']['dm']['reload']<d['j36']['dm']['reload']),
        {'j36':d['j36']['dm'], 'f22':d['f22']['dm'], 'f35':d['f35']['dm'], 'f47':d['f47']['dm'], 'j16':d['j16']['dm'], 'j10c':d['j10c']['dm']})

    # runtime: sensor dim changes lock duration for same target
    lk=pg.evaluate("""(() => { const run=(ac)=>{ __begin(2,ac); const v=BP.G.player.vehicleRef, e=BP.G.enemies[0]; __stopEnemies(); __place(e,200); BP.Input.adsDown=true; __airStep(0.18, []); const o={dur:+(v.awLockDur||0).toFixed(3), pct:+((v.awLockT||0)/(v.awLockDur||1)).toFixed(2), hold:!!v.awLockHold}; BP.Input.adsDown=false; __airStep(0.1, []); return o; }; return {j36:run('j36'), j10c:run('j10c')}; })()""")
    chk('runtime_sensor_dim_changes_lock_speed', lk['j36']['hold'] and lk['j10c']['hold'] and 0.15<lk['j36']['pct']<0.99 and lk['j36']['dur'] < lk['j10c']['dur']*0.9, lk)

    # runtime: stealth+EW dims change enemy missile launch range
    ef=pg.evaluate("""(() => { const run=(ac)=>{ __begin(2,ac); const aw=BP.AirWar, es=BP.G.enemies; __stopEnemies(); const v=BP.G.player.vehicleRef, e=es[0]; __place(e,300); for(let i=1;i<es.length;i++) es[i].pos.set(700,300,700); e.alive=true; e._aw.missileCd=0; e._aw.missileAmmo=20; e._aw.isStrike=false; e._aw.isHunter=false; e._aw.isAwacs=false; e._aw.role='escort'; e.reaction=0; aw.datalinkUp=false; aw.ewT=0; const r0=(BP.G.rockets||[]).length; BP.AirWar.enemyAI(e,0.05); const r1=(BP.G.rockets||[]).length; return {fired:r1>r0, n:r1-r0, rangeMul:+BP.AirDims.modsOf(v.aircraft).enemyMissileRange.toFixed(3)}; }; return {j16:run('j16'), f47:run('f47')}; })()""")
    chk('runtime_stealth_EW_dim_changes_enemy_fire_range', ef['j16']['fired'] and not ef['f47']['fired'] and ef['j16']['rangeMul']>0.9 and ef['f47']['rangeMul']<0.5, ef)

    # runtime: energy/endurance dims drive acceleration + afterburner fuel
    ab=pg.evaluate("""(() => { const run=(ac)=>{ __begin(2,ac); const v=BP.G.player.vehicleRef; __stopEnemies(); __freeze(false); v.pos.set(-26,140,-180); v.yaw=Math.PI; v.speedCur=v.aircraft.cruise; v.velX=0;v.velY=0;v.velZ=-v.aircraft.cruise; v.abFuel=1; v.throttle=0; BP.G.player.yaw=0; BP.G.player.pitch=0; const f0=v.abFuel; __airStep(1.2, ['KeyW','ShiftLeft']); const o={fuel:+v.abFuel.toFixed(3), burn:+(f0-v.abFuel).toFixed(3), spd:+v.speedCur.toFixed(1)}; return o; }; return {j36:run('j36'), j16:run('j16')}; })()""")
    chk('runtime_energy_endurance_dims_drive_AB_burn_and_speed', ab['j36']['fuel']>ab['j16']['fuel'] and ab['j36']['burn']<ab['j16']['burn']*0.85 and ab['j36']['spd']>ab['j16']['spd'], ab)

    # runtime: EW dim + ewSuite changes effective flare radius
    fl=pg.evaluate("""(() => { const run=(ac)=>{ __begin(2,ac); const aw=BP.AirWar, v=BP.G.player.vehicleRef; __stopEnemies(); __place(BP.G.enemies[0],500); v.flareCd=0; const r=BP.Director.fireRocket({x:v.pos.x+40,y:v.pos.y,z:v.pos.z-118},{x:0,y:0,z:20},{kind:'jet',owner:'enemy',dmg:10,radius:1,pen:.1,gravity:0,speed:20,homing:true,target:v,turnRate:.2,life:4,weapon:{name:'QA',pen:.1}}); __airStep(0.04, [], ['KeyC']); return {hom:!!(r&&r.homing), radius:+BP.AirDims.modsOf(v.aircraft).flareRadius.toFixed(3)}; }; return {f47:run('f47'), j20:run('j20')}; })()""")
    chk('runtime_EW_dims_change_flare_defeat_radius', fl['f47']['hom'] is False and fl['j20']['hom'] is True and fl['f47']['radius']>fl['j20']['radius'], fl)

    # old-save migration & campaign defaults
    mig=pg.evaluate("""(() => { const aw=BP.AirWar.ensureSave(); delete aw.campaign; const c1=BP.AirWar.ensureSave().campaign; BP.G.save.airwing=BP.defaultAirwing(); const c0=BP.G.save.airwing.campaign; return {c1,c0}; })()""")
    chk('campaign_defaults_and_old_save_migration', mig['c1']['control']==50 and mig['c1']['sortie']==0 and mig['c0']['cycle']==1 and isinstance(mig['c0']['log'],list), mig)

    # hub UI: 8 dimension bars, 5 derived ratings, traits, live mods, campaign panel
    hub=pg.evaluate("""(() => { const aw=__prep('j36'); aw.xp=600; aw.parts=400; aw.campaign=Object.assign({},BP.AirWar.campaignState(),{sortie:2,cycle:1,control:60,day:2,log:[{sortie:2,day:2,win:true,rating:'A',score:9000,title:'测试架次',delta:8,threat:1}]}); BP.AirWar.selectAircraft('j36'); BP.renderHub('airwing'); const el=document.querySelector('#overlay'), txt=el.innerText; return {dims:el.querySelectorAll('.aw-dims .aw-dim').length, deriv:el.querySelectorAll('.aw-deriv .d').length, traits:el.querySelectorAll('.aw-traits span').length, camp:el.querySelectorAll('.aw-campaign').length, cpRows:el.querySelectorAll('.aw-camp-plan .cp-row').length, planLen:BP.AirWar.campaignPreview().len, txt, starts:el.querySelectorAll('[data-action=airwar-campaign-start]').length, sel:el.querySelectorAll('[data-action=airwar-start]').length}; })()""")
    chk('hub_8_dim_bars_5_derived_traits_and_campaign_panel', hub['dims']==8 and hub['deriv']==5 and hub['traits']>=4 and hub['camp']==1 and hub['cpRows']==hub['planLen'] and hub['starts']>=1 and hub['sel']>=1 and all(x in hub['txt'] for x in ['AIR SUPREMACY 4.0','八维性能','持久制空战役','战区制空权','下一架次自动任务包','实装修正','歼-36','六阶段教学任务链']), {k:hub[k] for k in ['dims','deriv','traits','camp','cpRows','planLen']})

    # campaign plan variety across sorties and threat escalation
    plans=pg.evaluate("""(() => { const aw=BP.AirWar.ensureSave(); const out=[]; for(let s=0;s<10;s++){ aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:50,enemyMorale:60,streak:0,bestStreak:0,threat:1,wingXp:0,wingLevel:1,log:[]},{sortie:s,cycle:1,control:50}); const pv=BP.AirWar.campaignPreview(); out.push({s,threat:pv.threat,len:pv.len,modes:pv.plan.map(p=>p.m.mode),envs:pv.plan.map(p=>p.env), unique:new Set(pv.plan.map(p=>p.m.mode)).size===pv.len, boss:pv.plan.some(p=>p.m.mode==='boss'), compSizes:pv.plan.map(p=>p.comp.length)}); } aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:50,enemyMorale:60,streak:0,bestStreak:0,threat:1,wingXp:0,wingLevel:1,log:[]},{sortie:12,cycle:1,control:86}); const high=BP.AirWar.campaignPreview(); return {out, high:{threat:high.threat,len:high.len,modes:high.plan.map(p=>p.m.mode),comps:high.plan.map(p=>p.comp.length)}}; })()""")
    chk('campaign_plan_3to5estages_variety_env_rotation_boss_cycle', all(3<=p['len']<=5 and p['unique'] and len(set(p['envs']))==p['len'] for p in plans['out']) and all((p['boss'] == (p['s']%4==3)) for p in plans['out'][:1]+plans['out'][4:5]) and any(p['boss'] for p in plans['out']) and any('escort' in p['modes'] for p in plans['out']) and any('awacs' in p['modes'] for p in plans['out']) and any('intercept' in p['modes'] for p in plans['out']) and any('swarm' in p['modes'] for p in plans['out']), plans)
    chk('campaign_threat_scales_length_and_enemy_package', plans['high']['threat']>=5 and plans['high']['len']==5 and plans['high']['len']>plans['out'][0]['len'] and sum(plans['high']['comps'])>sum(plans['out'][0]['compSizes']), plans['high'])

    # dynamic wave spawn: intercept -> escort(VIP) -> ace in first campaign sortie
    dyn=pg.evaluate("""(() => { const aw=__prep('j36'); aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:50,enemyMorale:60,streak:0,bestStreak:0,threat:1,wingXp:0,wingLevel:1,log:[]}); if(BP.AirWar.active) BP.AirWar.abort(); __freeze(false); const r=BP.AirWar.startCampaign('j36'); BP.AirWar.qaSkipTakeoff(); __airStep(0.45,[]); const plan=BP.AirWar.campaignPlan.map(p=>p.m.mode); BP.AirWar.qaSpawnWave(1); __airStep(0.1,[]); const w1={modes:BP.AirWar.mission.mode, roles:BP.G.enemies.map(e=>e._aw.role), acs:BP.G.enemies.map(e=>e.ac.id), env:BP.AirWar.envWave, tot:BP.AirWar.waveTotal}; BP.AirWar.qaSpawnWave(2); __airStep(0.1,[]); const w2={modes:BP.AirWar.mission.mode, vip:!!BP.AirWar.vip, hunters:BP.G.enemies.filter(e=>e._aw.isHunter).length, drones:BP.G.enemies.filter(e=>e._aw.role==='drone').length, env:BP.AirWar.envWave}; BP.AirWar.qaSpawnWave(3); __airStep(0.1,[]); const w3={modes:BP.AirWar.mission.mode, vip:BP.AirWar.vip, roles:BP.G.enemies.map(e=>e._aw.role), env:BP.AirWar.envWave}; BP.AirWar.abort(); return {ok:r.ok, plan, maxW:BP.AirWar.maxWaves, w1,w2,w3}; })()""")
    chk('campaign_dynamic_phases_spawn_correct_roles_vip_env', dyn['ok'] and dyn['plan']==['intercept','escort','ace'] and dyn['maxW']==3 and dyn['w1']['roles']==['strike','strike'] and dyn['w1']['acs']==['f35','f35'] and dyn['w1']['env']==1 and dyn['w2']['vip'] and dyn['w2']['hunters']==2 and dyn['w2']['drones']>=1 and dyn['w2']['env']==2 and dyn['w3']['vip'] is None and dyn['w3']['roles']==['ace','ace'] and dyn['w3']['env']==3, dyn)

    # campaign win flow, persistence, result overlay, continue next sortie
    r1=pg.evaluate("__campWin('j36',{sortie:0})")
    rr=r1.get('result') or {}; cc=rr.get('campaign') or {}
    chk('campaign_win_updates_theater_and_result_overlay', r1['mode']=='results' and not r1['active'] and rr.get('win') is True and rr.get('campaignMode') is True and rr.get('wavesTotal')==3 and rr.get('wavesCleared')==3 and cc.get('sortie')==1 and cc.get('prevControl')==50 and cc.get('control',0)>50 and cc.get('enemyMorale',100)<60 and cc.get('streak')==1 and cc.get('wingXp',0)>0 and cc.get('threat')==1 and len(r1['cp']['log'])==1 and '持久战役' in r1['overlay'] and '继续战役' in r1['overlay'] and '战区态势' in r1['overlay'], {'res':{k:rr.get(k) for k in ['win','wavesCleared','wavesTotal','rating','score','campaignMode','baseRepairBill']},'c':cc})
    nx=pg.evaluate("""(() => { const before=JSON.parse(JSON.stringify(BP.AirWar.campaignState())); const act=BP.airwarAction('airwar-campaign-next',{aircraft:'j36'}); const aw=BP.AirWar; const raw=localStorage.getItem(BP.SAVE_KEY||'breach_protocol_save_v1')||''; const o={act, active:aw.active, cm:aw.campaignMode, maxW:aw.maxWaves, plan:(aw.campaignPlan||[]).map(p=>p.m.mode), before, after:JSON.parse(JSON.stringify(BP.AirWar.campaignState())), saved:raw.includes('"sortie":1')||raw.includes('"sortie": 1'), overlayMode:(document.querySelector('#overlay')||{}).dataset.mode}; aw.abort(); return o; })()""")
    chk('campaign_continue_next_sortie_persists_and_starts_new_plan', nx['act'] is True and nx['active'] and nx['cm'] and nx['maxW']==3 and nx['before']['sortie']==1 and nx['after']['sortie']==1 and nx['after']['control']==nx['before']['control'] and nx['saved'] and nx['plan'] and nx['plan'][0]=='swarm', nx)

    # failure path: counter-push, streak reset, repair bill, control floor
    lf=pg.evaluate("""(() => { const aw=__prep('j36'); aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:50,enemyMorale:60,streak:3,bestStreak:3,threat:1,wingXp:0,wingLevel:1,log:[]}); if(BP.AirWar.active) BP.AirWar.abort(); __freeze(false); BP.AirWar.startCampaign('j36'); BP.AirWar.qaSkipTakeoff(); __airStep(0.45,[]); BP.AirWar.qaSpawnWave(1); __airStep(0.1,[]); BP.AirWar.baseHp=40; const parts0=aw.parts; const res=BP.AirWar.finish(false,'killed'); __airStep(0.1,[]); const cp=JSON.parse(JSON.stringify(aw.campaign)); const txt=(document.querySelector('#overlay')||{}).innerText||''; const after={parts0,parts1:aw.parts}; return {res:{win:res.win,reason:res.reason,campaign:res.campaign,baseRepairBill:res.baseRepairBill},cp,txt:txt.slice(0,600),after}; })()""")
    lfc=lf['res']['campaign']
    chk('campaign_loss_counterpush_streak_reset_repair_bill_still_continue', lf['res']['win'] is False and lfc['sortie']==1 and lfc['prevControl']==50 and lfc['control']==50+lfc['controlDelta'] and -9<=lfc['controlDelta']<0 and lfc['enemyMorale']>60 and lfc['streak']==0 and lfc['bestStreak']==3 and lfc['repairBill']==7 and lf['after']['parts1']==lf['after']['parts0']-7+6 and '继续战役' in lf['txt'] and '战区态势' in lf['txt'], lf)

    # cycle escalation at 100% control and floor at 0%
    cyc=pg.evaluate("__campWin('j36',{sortie:0,control:97,enemyMorale:20,cycle:1,streak:1,bestStreak:1})")
    cr=cyc.get('result') or {}; cc2=cr.get('campaign') or {}
    chk('campaign_100pct_control_rolls_to_higher_threat_cycle_not_end', cr.get('win') is True and cc2.get('cycle')==2 and cc2.get('control')==45 and cc2.get('enemyMorale')==65 and cc2.get('threat',0)>=2 and cc2.get('cycleNote') and '周期' in cyc.get('overlay','') and cr.get('campaignMode') is True, cc2)
    floor=pg.evaluate("""(() => { const aw=__prep('j36'); aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:0,enemyMorale:90,streak:0,bestStreak:0,threat:1,wingXp:0,wingLevel:1,log:[]}); if(BP.AirWar.active) BP.AirWar.abort(); __freeze(false); BP.AirWar.startCampaign('j36'); BP.AirWar.qaSkipTakeoff(); __airStep(0.45,[]); BP.AirWar.qaSpawnWave(1); __airStep(0.1,[]); const res=BP.AirWar.finish(false,'killed'); __airStep(0.1,[]); return {c:res.campaign, overlay:(document.querySelector('#overlay')||{}).innerText}; })()""")
    chk('campaign_control_floor_keeps_running_at_12pct', floor['c']['control']==12 and floor['c']['threat']>=1 and '继续战役' in floor['overlay'], floor)

    # story 6-wave chain still works (regression)
    win=pg.evaluate("""(() => { __begin(1,'j36'); BP.Input.adsDown=false; for (let w=1;w<=6;w++){ if(w>1) BP.AirWar.qaSpawnWave(w); __airStep(0.25,[]); BP.AirWar.qaKillAll(); __airStep(0.3,[]); if(!BP.AirWar.active) break; __airStep(3.5,[]); } __airStep(2.4,[]); const r=BP.G.airWarResult||{}; const ov=(document.querySelector('#overlay')||{}).innerText||''; return {mode:BP.G.mode, active:BP.AirWar.active, win:r.win, rating:r.rating, kills:r.kills, wc:r.wavesCleared, wt:r.wavesTotal, cm:r.campaignMode, overlay:ov.slice(0,500), again:!!document.querySelector('[data-action=airwar-again]'), campBtn:!!document.querySelector('[data-action=airwar-campaign-start]'), theme:BP.G.world.theme, errs:__BP.errors.slice(-2)}; })()""")
    chk('story_six_wave_chain_regression_and_restore_theme', win['mode']=='results' and not win['active'] and win['win'] and win['rating']=='S' and win['kills']==23 and win['wc']==6 and win['wt']==6 and win['cm'] is False and win['again'] and win['campBtn'] and '六阶段全部完成' in win['overlay'] and '空战 4.0 结算' in win['overlay'] and win['theme']=='night' and not win['errs'], win)

    # story wave dynamics: VIP wave3, AWACS wave5, BOSS wave6
    st=pg.evaluate("""(() => { const o={}; __begin(3,'j36'); __stopEnemies(); __airStep(0.1,[]); o.w3={vip:!!BP.AirWar.vip, hunters:BP.G.enemies.filter(e=>e._aw.isHunter).length, env:BP.AirWar.envWave}; __begin(5,'j36'); __stopEnemies(); __airStep(0.1,[]); o.w5={dl:BP.AirWar.datalinkUp, aw:BP.G.enemies.filter(e=>e._aw.isAwacs).length, env:BP.AirWar.envWave}; const e7=BP.G.enemies.find(e=>e._aw&&e._aw.isAwacs); if(e7) e7.takeDamage(99999,'body',{weapon:{pen:1,name:'QA'}}); __airStep(0.25,[]); o.w5b={dl:BP.AirWar.datalinkUp, down:+BP.AirWar.datalinkDownT.toFixed(1)}; __begin(6,'j36'); __stopEnemies(); __airStep(0.1,[]); const b=BP.G.enemies.find(e=>e._aw&&e._aw.boss); o.w6={boss:!!b, gen:b&&b.ac.gen, n:BP.G.enemies.length, env:BP.AirWar.envWave}; if(b){ b.takeDamage(b.maxHp*0.38,'body',{weapon:{pen:1,name:'QA'}}); __airStep(0.15,[]); o.w6.ph1=b._aw.phase; o.w6.n1=BP.G.enemies.length; o.w6.deb=+BP.AirWar.lockDebuffT.toFixed(1); } return o; })()""")
    chk('story_wave3_vip_wave5_awacs_wave6_boss_preserved', st['w3']['vip'] and st['w3']['hunters']==2 and st['w3']['env']==3 and st['w5']['dl'] and st['w5']['aw']==1 and st['w5']['env']==5 and st['w5b']['dl'] is False and st['w5b']['down']>5 and st['w6']['boss'] and st['w6']['gen']==6 and st['w6']['n']==5 and st['w6']['env']==6 and st['w6']['ph1']==1 and st['w6']['n1']==7 and st['w6']['deb']>4, st)

    # spawn wingman gets coop-derived multipliers and campaign veterancy bonus
    wm=pg.evaluate("""(() => { const aw=__prep('j36'); aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:50,enemyMorale:60,streak:0,bestStreak:0,threat:1,wingXp:200,wingLevel:3,log:[]}); if(BP.AirWar.active) BP.AirWar.abort(); __freeze(false); BP.AirWar.startCampaign('j36'); const w=BP.AirWar.wingmen[0]; const o={n:BP.AirWar.wingmen.length, dmg:+w._dmgMul.toFixed(3), cd:+w._cdMul.toFixed(3), ad:BP.AirDims.modsOf(BP.AIRCRAFT.j36), bonus:BP.AirWar.campaignWingLevelBonus()}; BP.AirWar.abort(); return o; })()""")
    chk('wingman_coop_and_veterancy_multipliers', wm['n']==4 and abs(wm['cd']-wm['ad']['wingCd'])<0.01 and abs(wm['dmg']-wm['ad']['wingDmg']*1.12)<0.02 and abs(wm['bonus']-1.12)<0.001, wm)

    chk('errors_zero', pg.evaluate("__BP.errors.length")==0, pg.evaluate("__BP.errors.slice(-3)"))
out['fails']=fails; out['pass']=len(fails)==0
open(ROOT+'/qa/v21_qa_result.json','w').write(json.dumps(out, ensure_ascii=False, indent=1))
print(json.dumps({'pass':out['pass'],'fails':fails,'n':len([k for k in out if k not in ('fails','pass')])}, ensure_ascii=False))
