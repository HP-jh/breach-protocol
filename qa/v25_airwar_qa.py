import sys, json, math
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
window.__allRes = function(){ const o={}; for(const r of BP.AirWarUI.RESEARCH) o[r.id]=true; return o; };
window.__prep = function(ac, list, all){ const aw=BP.AirWar.ensureSave(); aw.researched={}; if(all){ aw.researched=__allRes(); } else if(list){ for(const id of list) aw.researched[id]=true; } else { aw.researched=__allRes(); } aw.hull=aw.hull||{}; for(const id of Object.keys(BP.AIRCRAFT)) aw.hull[id]=100; aw.xp=9999; aw.parts=9999; aw.selected=ac||'td7e'; return aw; };
window.__begin = function(wave, ac, list, all){ __freeze(false); BP.G.qaBypassLock=true; BP.Input.adsDown=false; BP.Input.adsPressed=false; BP.Input.mouseDown=false; BP.Input.keys.clear(); BP.Input.justKeys.clear(); if(BP.AirWar.active) BP.AirWar.abort(); try{ BP.Director.reset(); }catch(e){} __prep(ac, list, all===undefined?true:all); const r=BP.AirWar.start(ac||'td7e'); BP.AirWar.qaSkipTakeoff(); __airStep(0.42, []); if(wave){ BP.AirWar.qaSpawnWave(wave); __airStep(0.04, []); } return r; };
window.__stopEnemies = function(){ for(const o of BP.G.enemies){ o.update=function(){}; try{ if(o._aw){ o._aw.missileAmmo=0; o._aw.gunCd=1e9; o._aw.missileCd=1e9; } o.reaction=1e9; }catch(e){} } if(BP.AirWar) for(const e of BP.AirWar.contacts){ if(e._aw){ e._aw.missileAmmo=0; e._aw.gunCd=1e9; e._aw.missileCd=1e9; } e.reaction=1e9; } };
window.__place = function(e, dist, dy, holdX){ const v=BP.G.player.vehicleRef, p=BP.G.player; __freeze(true); v.pos.set(0,140,-100); p.yaw=0; p.pitch=0; v.yaw=Math.PI; v.velX=0; v.velZ=-v.speedCur; v.velY=0; e.pos.set((holdX||0),140+(dy||0),-100-dist); if(e.group) e.group.position.copy(e.pos); e._vx=0; e._vy=0; e._vz=0; };
window.__campWin = function(id, setup){
  __freeze(false); BP.Input.adsDown=false; BP.Input.adsPressed=false; BP.Input.mouseDown=false; BP.Input.keys.clear(); BP.Input.justKeys.clear(); if(BP.AirWar.active) BP.AirWar.abort(); try{ BP.Director.reset(); }catch(e){}
  const aw=__prep(id||'td7e',null,true);
  aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:50,enemyMorale:60,streak:0,bestStreak:0,threat:1,wingXp:0,wingLevel:1,log:[]}, setup||{});
  const r=BP.AirWar.startCampaign(id||'td7e'); if(!r.ok) return {start:r};
  BP.AirWar.qaSkipTakeoff(); __airStep(0.42, []);
  const total=BP.AirWar.maxWaves;
  for(let w=1; w<=total; w++){
    if(w>1) BP.AirWar.qaSpawnWave(w);
    __airStep(0.22, []);
    BP.AirWar.qaKillAll(); if(BP.AirWar.qaDestroySams) BP.AirWar.qaDestroySams(); __airStep(0.35, []);
    if(!BP.AirWar.active) break; __airStep(3.3, []);
  }
  __airStep(2.2, []);
  return {result: BP.G.airWarResult || null, mode: BP.G.mode, active: BP.AirWar.active, cp: JSON.parse(JSON.stringify(BP.AirWar.ensureSave().campaign)), errs: __BP.errors.slice(-2), overlay: (document.querySelector('#overlay')||{}).innerText||''};
};
true;"""

with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1500); pg.evaluate(HELP)
    b=pg.evaluate("({v:BP.VERSION, errs:(__BP.errors||[]).length, ac:Object.keys(BP.AIRCRAFT||{}).length, ids:BP.AIRWING_PLAYER_IDS, res:BP.AirWarUI.RESEARCH.length, br:BP.AirWarUI.RESEARCH_BRANCHES.map(x=>({k:x.key,n:BP.AirWarUI.RESEARCH.filter(r=>r.branch===x.key).length})), env:Object.keys(BP.AirWarUI.ENV_DEFS).length, roe:BP.AirWarUI.ROE_DEFS.map(r=>r.key), meta:BP.AirDims.META.map(m=>m.key), newIds:['fh97q','mq28q','kj3000','e7x'].filter(id=>BP.AIRCRAFT[id])})")
    chk('v25_version_0_25_0_boot_clean_23_aircraft', b['v']=='0.25.0' and b['errs']==0 and b['ac']==23 and b['ids']==['j20','j35','j16','j10c','j36','j50','j36b','td7e','f47','faxx','td7w'] and b['res']==24 and len(b['br'])==4 and sum(x['n'] for x in b['br'])==24 and b['env']==6 and b['roe']==['auto','escort','focus','hunt'] and b['meta']==['stealth','sensor','energy','maneuver','ew','payload','endurance','coop'] and b['newIds']==['fh97q','mq28q','kj3000','e7x'], b)

    models=pg.evaluate("""(() => { const A=BP.AIRCRAFT, M=BP.AircraftModels, D=BP.AirDims, out={}, bad={}, meshes={}; for(const id of Object.keys(A)){ const a=A[id], d=a.dims||{}; let m=null; try{ m=M.make(id); }catch(e){ bad['model:'+id]=String(e&&e.message||e).slice(0,120); } const okModel=!!(m && m.root); if(!okModel) bad['model:'+id]=bad['model:'+id]||'no root'; meshes[id]=m&&m.meshes?m.meshes.length:0; if(m&&m.root&&m.root.parent) m.root.parent.remove(m.root); const trMissing=(a.traits||[]).filter(t=>!D.TRAIT_LABELS||!D.TRAIT_LABELS[t]); if(trMissing.length) bad['trait:'+id]=trMissing.join(','); const dv=D.derivedOf(a); out[id]={keys:Object.keys(d).length, okv:Object.keys(d).length===8&&Object.values(d).every(v=>typeof v==='number'&&v>=0&&v<=100), dvOk:['air','strike','aware','survive','sustain'].every(k=>typeof dv[k]==='number'&&dv[k]>=0&&dv[k]<=100), traits:(a.traits||[]).length}; } return {out, bad, errs:__BP.errors.slice(-3), meshes, n:Object.keys(out).length}; })()""")
    chk('v25_all23_models_build_8dims_traits_derived_complete_no_errors', models['n']==23 and not models['bad'] and all(v['keys']==8 and v['okv'] and v['dvOk'] and v['traits']>=1 for v in models['out'].values()) and all(n>0 for n in models['meshes'].values()) and not models['errs'], {'bad':models['bad'],'errs':models['errs'],'n':models['n']})

    data=pg.evaluate("""(() => { const A=BP.AIRCRAFT, D=BP.AirDims; const pick=(id)=>{ const a=A[id], dm=D.modsOf(a); return {hp:a.hp, flares:a.flares, bw:a.builtinWingmen||0, gen:a.gen, dew:a.dew?{range:a.dew.range,dps:a.dew.dps,heat:a.dew.heatRate,cool:a.dew.coolRate,lock:a.dew.lockout,cone:a.dew.cone,mm:a.dew.missileMul}:null, bvr:a.bvr?{name:a.bvr.name,dmg:a.bvr.dmg,speed:a.bvr.speed,turn:a.bvr.turn,count:a.bvr.count,range:a.bvr.range,dual:!!a.bvr.dualPulse,fr:a.bvr.flareResist||0}:null, heavy:a.heavy?{name:a.heavy.name,dmg:a.heavy.dmg,speed:a.heavy.speed,turn:a.heavy.turn,count:a.heavy.count,range:a.heavy.range,dual:!!a.heavy.dualPulse,fr:a.heavy.flareResist||0}:null, wvr:a.wvr?{name:a.wvr.name,fr:a.wvr.flareResist||0,dmg:a.wvr.dmg}:null, deR:dm.deRadius||0, deCd:dm.deCd||0, wingDmg:+dm.wingDmg.toFixed(3), wingCd:+dm.wingCd.toFixed(3), q:!!(D.hasTrait&&(D.hasTrait(a,'quantumDatalink')||D.hasTrait(a,'highEnergyLaser')||D.hasTrait(a,'aiCopilot')))}; }; const o={}; for(const id of ['td7e','td7w','fh97q','mq28q','kj3000','e7x','gj11','fh97a','mq28','j36','j20']) o[id]=pick(id); o.labelLaser=D.TRAIT_LABELS.highEnergyLaser; return o; })()""")
    t7e=data['td7e']; t7w=data['td7w']
    chk('v25_gen7_aircraft_data_dew_quantum_missiles_buffs',
        t7e['dew']=={'range':520,'dps':145,'heat':18,'cool':16,'lock':2.2,'cone':0.9,'mm':2.6} and t7w['dew']=={'range':500,'dps':158,'heat':20,'cool':15,'lock':2.3,'cone':0.9,'mm':2.8}
        and t7e['hp']==720 and t7w['hp']==710 and t7e['flares']==14 and t7w['flares']==14 and t7e['bw']==3 and t7w['bw']==3
        and t7e['bvr']['dual'] and t7e['bvr']['fr']==0.55 and t7e['bvr']['dmg']==355 and t7e['bvr']['count']==8 and t7e['bvr']['range']==500 and t7e['bvr']['speed']==166
        and t7e['heavy']['dual'] and t7e['heavy']['fr']==0.65 and t7e['heavy']['dmg']==460 and t7e['heavy']['speed']==188 and t7e['heavy']['range']==620 and t7e['heavy']['count']==4
        and t7e['wvr']['fr']==0.45 and t7e['wvr']['dmg']==245
        and t7w['bvr']['dual'] and t7w['bvr']['fr']==0.55 and t7w['heavy']['dual'] and t7w['heavy']['fr']==0.65 and t7w['heavy']['dmg']==455
        and data['fh97q']['hp']==560 and data['fh97q']['bvr']['dmg']==225 and data['fh97q']['bvr']['count']==5 and data['fh97q']['bvr']['dual'] and data['fh97q']['bvr']['fr']==0.5 and data['fh97q']['q']
        and data['mq28q']['hp']==500 and data['mq28q']['bvr']['dmg']==220 and data['mq28q']['bvr']['count']==5 and data['mq28q']['bvr']['dual'] and data['mq28q']['q']
        and data['kj3000']['hp']==7800 and data['e7x']['hp']==7800 and data['kj3000']['q'] and data['e7x']['q']
        and data['gj11']['hp']==380 and data['fh97a']['hp']==450 and data['fh97a']['bvr']['dmg']==180 and data['mq28']['hp']==290 and data['mq28']['bvr']['dmg']==120
        and bool(data['labelLaser']),
        data)

    mods=pg.evaluate("""(() => { const A=BP.AIRCRAFT, D=BP.AirDims; const o={}; for(const id of ['td7e','td7w']){ const m=D.modsOf(A[id]); o[id]={deR:m.deRadius, deCd:m.deCd, wingDmg:+m.wingDmg.toFixed(3), wingCd:+m.wingCd.toFixed(3), turn:+m.turn.toFixed(3)}; } return o; })()""")
    chk('v25_directed_energy_240m_2_8s_and_quantum_datalink_mods_td7e_td7w',
        mods['td7e']['deR']==240 and mods['td7e']['deCd']==2.8 and mods['td7w']['deR']==240 and mods['td7w']['deCd']==2.8
        and abs(mods['td7e']['wingDmg']-1.096*1.10*1.22)<1e-3 and abs(mods['td7e']['wingCd']-0.90*0.78)<1e-3
        and abs(mods['td7w']['wingDmg']-1.10*1.10*1.22)<1e-3 and abs(mods['td7w']['wingCd']-(1.12-100/450)*0.78)<1e-3, mods)

    wm0=pg.evaluate("""(() => { const run=(id,all)=>{ __begin(0,id, all?null:[id], !!all); const aw=BP.AirWar, v=BP.G.player.vehicleRef; const o={n:aw.wingmen.length, models:aw.wingmen.map(w=>w.modelId), q:aw.wingmen.map(w=>!!w.quantum), ammo:aw.wingmen.map(w=>w.ammo), ammoMax:aw.wingmen.map(w=>w.ammoMax), hp:aw.wingmen.map(w=>w.maxHp), dmgMul:aw.wingmen.map(w=>+w._dmgMul.toFixed(3)), awacs:aw.awacs?{short:aw.awacs.short, model:aw.awacs.modelId, gen7:!!aw.awacs.gen7, hp:aw.awacs.hp, max:aw.awacs.maxHp}:null, st:aw.qaState(), errs:__BP.errors.slice(-2)}; aw.abort(); return o; }; return {e:run('td7e'), w:run('td7w'), base:run('j20', true)}; })()""")
    e0,w0,b0=wm0['e'],wm0['w'],wm0['base']
    chk('v25_td7e_auto_fields_3_fh97q_quantum_9_missiles_and_KJ3000_AWACS',
        e0['n']==3 and e0['models']==['fh97q','fh97q','fh97q'] and all(e0['q']) and e0['ammo']==[9,9,9] and e0['ammoMax']==[9,9,9]
        and all(hp>=650 for hp in e0['hp']) and all(d>=2.8 for d in e0['dmgMul'])
        and e0['awacs'] and e0['awacs']['short']=='KJ-3000' and e0['awacs']['model']=='kj3000' and e0['awacs']['gen7'] is True and e0['awacs']['hp']==7800 and e0['awacs']['max']==7800
        and e0['st']['awacsGen7'] is True and e0['st']['awacsBvrRangeMul']==1.15 and e0['st']['awacsLockWarnRadius']==190 and abs(e0['st']['awacsSensorMul']-1.45)<1e-6 and abs(e0['st']['awacsLockMul']-0.82)<1e-6 and not e0['errs'], e0)
    chk('v25_td7w_auto_fields_3_mq28q_quantum_and_E7X_AWACS',
        w0['n']==3 and w0['models']==['mq28q','mq28q','mq28q'] and all(w0['q']) and w0['ammo']==[9,9,9] and all(hp>=585 for hp in w0['hp'])
        and w0['awacs'] and w0['awacs']['short']=='E-7X' and w0['awacs']['model']=='e7x' and w0['awacs']['gen7'] is True and w0['awacs']['hp']==7800
        and w0['st']['awacsGen7'] is True and w0['st']['awacsBvrRangeMul']==1.15 and w0['st']['awacsLockWarnRadius']==190, w0)
    chk('v25_baseline_j20_keeps_3_fh97a_without_quantum_and_KJ500',
        b0['n']==3 and all(m=='fh97a' for m in b0['models']) and not any(b0['q']) and all(a==6 for a in b0['ammoMax'])
        and b0['awacs'] and b0['awacs']['short']=='空警-500' and b0['awacs']['model']=='kj500' and b0['awacs']['gen7'] is False and b0['awacs']['hp']==5200
        and b0['st']['awacsGen7'] is False and b0['st']['awacsBvrRangeMul']==1 and b0['st']['awacsLockWarnRadius']==132 and abs(b0['st']['awacsLockMul']-0.90)<1e-6, b0)

    awm=pg.evaluate("""(() => { __begin(1,'td7e',null,true); __airStep(0.12,[]); const aw=BP.AirWar; const m0=aw.awacsMark; const other=aw.contacts.find(e=>e.alive&&e!==m0); const o={gen7:aw.isAwacs7(), mark:!!m0, mulMark:aw.awacsLockMul(m0), mulOther:aw.awacsLockMul(other), wl:+aw.wingLinkLockMul().toFixed(3), sensor:+aw.awacsSensorMul().toFixed(3), marker:+aw.awacsMarkerMul().toFixed(3), rng:aw.awacsBvrRangeMul(), warn:aw.awacsLockWarnRadius(), markT:+aw.awacsMarkT.toFixed(1), errs:__BP.errors.slice(-2)}; aw.abort(); return o; })()""")
    chk('v25_awacs7_helpers_mark_lock_0_66_other_0_82_15s_full_wing_link', awm['gen7'] and awm['mark'] and abs(awm['mulMark']-0.66)<1e-6 and abs(awm['mulOther']-0.82)<1e-6 and abs(awm['wl']-0.88)<1e-3 and awm['sensor']==1.45 and awm['marker']==1.45 and awm['rng']==1.15 and awm['warn']==190 and awm['markT']>14.5 and not awm['errs'], awm)

    # BVR range +15% gate: target held at 555m — cannot be acquired with legacy AWACS but can with 7th-gen AWACS
    rg=pg.evaluate("""(() => { __begin(1,'td7e',null,true); __stopEnemies(); const aw=BP.AirWar, v=BP.G.player.vehicleRef, p=BP.G.player; __freeze(true); const e=aw.contacts.find(x=>x.alive); const others=aw.contacts.filter(x=>x!==e); e.pos.set(0,140,-655); if(e.group) e.group.position.copy(e.pos); v.pos.set(0,140,-100); p.yaw=0; p.pitch=0; v.yaw=Math.PI; v.speedCur=40; v.velX=0; v.velY=0; v.velZ=-40; others.forEach(o=>{ o.pos.set(800,200,800); if(o.group) o.group.position.copy(o.pos); });
        const holdAt=()=>{ e.pos.set(0,140,-655); if(e.group) e.group.position.copy(e.pos); };
        const trial=(on,sec)=>{ aw.awacs.alive=on; v.awLockT=0; v.awLockDur=0.8; v.awLockHold=false; v.awLockTarget=null; v._awLockFired=false; v.awManualTarget=e; BP.Input.adsDown=true; const n=Math.round(sec/0.05); for(let i=0;i<n;i++){ holdAt(); __airStep(0.05,[]); } BP.Input.adsDown=false; return {hold:!!v.awLockHold, t:+(v.awLockT||0).toFixed(3), pct:+Math.max(0,Math.min(1,(v.awLockT||0)/Math.max(0.01,v.awLockDur||0.8))).toFixed(2), tgt:v.awLockTarget?v.awLockTarget.displayName:null, name:v.lockTargetName||null}; };
        const off=trial(false,0.8); const on=trial(true,0.8); aw.abort(); __freeze(false); return {off,on,dist:Math.round(Math.hypot(e.pos.x-v.pos.x,e.pos.y-v.pos.y,e.pos.z-v.pos.z))}; })()""")
    chk('v25_awacs7_bvr_range_gate_target_at_555m_locks_only_with_7th_awacs', rg['on']['hold'] and rg['on']['t']>0.1 and not rg['off']['hold'] and rg['off']['t']<0.02 and rg['dist']>=550, rg)

    # Quantum missile spec: BVR + heavy fired in td7e with 7th AWACS alive
    spec=pg.evaluate("""(() => { __begin(1,'td7e',null,true); __stopEnemies(); const aw=BP.AirWar, v=BP.G.player.vehicleRef, p=BP.G.player; __freeze(true); const e=aw.contacts.find(x=>x.alive); const others=aw.contacts.filter(x=>x!==e); __place(e, 240, 0); others.forEach(o=>{ o.pos.set(800,200,800); if(o.group) o.group.position.copy(o.pos); }); e.maxHp=e.hp=99999; v.awManualTarget=e; v.secAmmo=8; v.heavyAmmo=4; v.heavyCd=0; v.secondaryCd=0;
        const r0=BP.G.rockets.length; BP.Input.adsDown=true; BP.Input.adsPressed=true; let firedB=null; for(let i=0;i<70 && !firedB;i++){ __airStep(0.05,[]); firedB=BP.G.rockets.slice(r0).find(r=>r.kind==='pl15'&&r.owner==='player'&&r.alive!==false); }
        BP.Input.adsDown=false; BP.Input.adsPressed=false;
        const b= firedB ? {dual:!!firedB.spec.dualPulse, fr:firedB.spec.flareResist, turn:firedB.spec.turnRate, life:firedB.spec.life, guided:!!firedB.spec.awGuided, name:firedB.spec.weapon&&firedB.spec.weapon.name, dmg:firedB.spec.dmg} : null;
        const r1=BP.G.rockets.length; v.awManualTarget=e; BP.Input.justKeys.add('KeyE'); __airStep(0.05,[]); const firedH=BP.G.rockets.slice(r1).find(r=>r.kind==='pl15'&&r.owner==='player'&&r.alive!==false);
        const h= firedH ? {dual:!!firedH.spec.dualPulse, fr:firedH.spec.flareResist, turn:firedH.spec.turnRate, life:firedH.spec.life, guided:!!firedH.spec.awGuided, name:firedH.spec.weapon&&firedH.spec.weapon.name, dmg:firedH.spec.dmg} : null;
        aw.abort(); __freeze(false); return {b,h,errs:__BP.errors.slice(-2)}; })()""")
    kb=spec.get('b') or {}; kh=spec.get('h') or {}
    chk('v25_td7e_BVR_and_heavy_missile_specs_dual_pulse_flare_resist_A_shoot_B_guide',
        kb.get('dual') is True and abs(kb.get('fr',0)-0.73)<1e-6 and abs(kb.get('turn',0)-2.95*1.15)<1e-3 and abs(kb.get('life',0)-12.2)<1e-3 and kb.get('guided') is True and 'PL-16A' in kb.get('name','') and kb.get('dmg')==355
        and kh.get('dual') is True and abs(kh.get('fr',0)-0.83)<1e-6 and abs(kh.get('turn',0)-2.45*1.15)<1e-3 and abs(kh.get('life',0)-15.2)<1e-3 and kh.get('guided') is True and 'PL-21' in kh.get('name','') and kh.get('dmg')==460 and not spec['errs'], spec)

    # Active laser burns aircraft forward
    las=pg.evaluate("""(() => { __begin(1,'td7e',null,true); __stopEnemies(); const aw=BP.AirWar, v=BP.G.player.vehicleRef; __freeze(true); const e=aw.contacts.find(x=>x.alive); const others=aw.contacts.filter(x=>x!==e); __place(e, 180, 0); others.forEach(o=>{ o.pos.set(800,200,800); if(o.group) o.group.position.copy(o.pos); }); e.maxHp=e.hp=6000; v.awManualTarget=e; v.laserHeat=0; v.laserLockout=0; const hp0=e.hp, st0=BP.G.stats.playerLaserT||0, dmg0=(BP.G.player.stats.damage||0); v._deCd=999; __airStep(0.8,['KeyL']); const o={hp0:Math.round(hp0), hp1:Math.round(e.hp), dealt:Math.round(hp0-e.hp), laserHeat:+v.laserHeat.toFixed(1), laserOn:!!v.laserOn, statsD:+((BP.G.stats.playerLaserT||0)-st0).toFixed(2), dmgD:Math.round((BP.G.player.stats.damage||0)-dmg0), errs:__BP.errors.slice(-2)}; aw.abort(); __freeze(false); return o; })()""")
    chk('v25_laser_hold_L_burns_forward_aircraft_145dps_heat_and_stats', las['dealt']>=95 and las['dealt']<=140 and las['laserHeat']>11 and las['laserHeat']<18 and las['laserOn'] is True and las['statsD']>0.6 and las['dmgD']>=80 and not las['errs'], las)

    # Overheat lockout & cooling cycle
    oh=pg.evaluate("""(() => { __begin(1,'td7e',null,true); __stopEnemies(); const aw=BP.AirWar, v=BP.G.player.vehicleRef; __freeze(true); const e=aw.contacts.find(x=>x.alive); const others=aw.contacts.filter(x=>x!==e); __place(e, 180, 0); others.forEach(o=>{ o.pos.set(800,200,800); if(o.group) o.group.position.copy(o.pos); }); e.maxHp=e.hp=99999; v.awManualTarget=e; v.laserHeat=0; v.laserLockout=0; v._deCd=999; let peak=0, lockSeen=0, steps=0; for(;steps<150;steps++){ __airStep(0.05,['KeyL']); peak=Math.max(peak, v.laserHeat||0); if((v.laserLockout||0)>lockSeen) lockSeen=v.laserLockout||0; if((v.laserLockout||0)>0 && (v.laserHeat||0)<90) break; } const hot={heat:+v.laserHeat.toFixed(1), lock:+v.laserLockout.toFixed(2), on:!!v.laserOn, steps, peak:+peak.toFixed(1), lockSeen:+lockSeen.toFixed(2)}; __airStep(5.2,[]); const cooled={heat:+v.laserHeat.toFixed(1), lock:+v.laserLockout.toFixed(2)}; __place(e,180,0); __airStep(0.4,['KeyL']); const again={heat:+v.laserHeat.toFixed(1), on:!!v.laserOn}; aw.abort(); __freeze(false); return {hot,cooled,again}; })()""")
    chk('v25_laser_overheat_locks_out_cools_and_can_fire_again', oh['hot']['peak']>=99 and oh['hot']['lockSeen']>=1.5 and oh['hot']['lock']>0 and oh['hot']['on'] is False and oh['cooled']['heat']<15 and oh['cooled']['lock']==0 and oh['again']['heat']>3 and oh['again']['on'] is True, oh)

    # Laser burns incoming missile (with passive DE disabled)
    lm=pg.evaluate("""(() => { __begin(0,'td7e',null,true); __stopEnemies(); const aw=BP.AirWar, v=BP.G.player.vehicleRef, p=BP.G.player; __freeze(true); v.pos.set(0,140,-100); p.yaw=0; p.pitch=0; v.yaw=Math.PI; v.laserHeat=0; v.laserLockout=0; v._deCd=999; const r=BP.Director.fireRocket({x:v.pos.x,y:v.pos.y,z:v.pos.z-150},{x:0,y:0,z:45},{kind:'jet',owner:'enemy',dmg:50,radius:1,pen:.1,gravity:0,speed:45,homing:true,target:v,turnRate:.1,life:6,weapon:{name:'QA',pen:.1}}); __airStep(0.35,['KeyL']); const o={hom:!!r.homing, lost:!!r.lostLock, de:!!r._de, laserT:+(r._laserT||0).toFixed(2), heat:+v.laserHeat.toFixed(1), on:!!v.laserOn, missD:Math.round(Math.hypot(r.pos.x-v.pos.x,r.pos.y-v.pos.y,r.pos.z-v.pos.z)), errs:__BP.errors.slice(-2)}; aw.abort(); __freeze(false); return o; })()""")
    chk('v25_laser_active_burn_breaks_incoming_missile', lm['hom'] is False and lm['lost'] is True and lm['de'] is True and lm['laserT']>=0.42 and lm['heat']>4 and not lm['errs'], lm)

    # AI copilot auto-flare vs legacy 6th-gen without aiCopilot
    ai=pg.evaluate("""(() => { const run=(ac,dist)=>{ __begin(0,ac,null,true); __stopEnemies(); const aw=BP.AirWar, v=BP.G.player.vehicleRef, p=BP.G.player; __freeze(true); v.pos.set(0,140,-100); p.yaw=0; p.pitch=0; v.yaw=Math.PI; v.autoDef=false; v.flares=10; v.flareCd=0; v._aiFlareCd=0; v._deCd=999; v.hp=v.maxHp; const r=BP.Director.fireRocket({x:v.pos.x,y:v.pos.y,z:v.pos.z-dist},{x:0,y:0,z:40},{kind:'jet',owner:'enemy',dmg:30,radius:1,pen:.1,gravity:0,speed:40,homing:true,target:v,turnRate:.1,life:6,weapon:{name:'QA',pen:.1}}); __airStep(0.06,[]); const o={flares:v.flares, aiCd:+v._aiFlareCd.toFixed(2), autoDef:!!v.autoDef, hom:!!r.homing, lost:!!r.lostLock, errs:__BP.errors.slice(-2)}; aw.abort(); __freeze(false); return o; }; return {e:run('td7e',90), w:run('td7w',90), legacy:run('j36',90)}; })()""")
    chk('v25_ai_copilot_auto_flare_on_missile_warning_only_on_7th_gen', ai['e']['flares']==9 and ai['e']['aiCd']>7.0 and ai['e']['autoDef'] is False and ai['e']['hom'] is False and ai['e']['lost'] is True and ai['w']['flares']==9 and ai['w']['aiCd']>7.0 and ai['w']['hom'] is False and ai['legacy']['flares']==10 and ai['legacy']['aiCd']==0 and ai['legacy']['hom'] is True and not ai['e']['errs'], ai)

    # Passive DE 240m / 2.8s
    de=pg.evaluate("""(() => { const run=(ac,dist)=>{ __begin(0,ac,null,true); __stopEnemies(); const aw=BP.AirWar, v=BP.G.player.vehicleRef, p=BP.G.player; __freeze(true); v.pos.set(0,140,-100); p.yaw=0; p.pitch=0; v.yaw=Math.PI; v._deCd=0; v.hp=v.maxHp; const m0=BP.G.stats.deIntercepts||0; const mk=()=>BP.Director.fireRocket({x:v.pos.x,y:v.pos.y,z:v.pos.z-dist},{x:0,y:0,z:20},{kind:'jet',owner:'enemy',dmg:10,radius:1,pen:.1,gravity:0,speed:20,homing:true,target:v,turnRate:.1,life:5,weapon:{name:'QA',pen:.1}}); const r=mk(); __airStep(0.05,[]); const first={hom:!!r.homing, de:!!r._de, cd:+(v._deCd||0).toFixed(2), inc:(BP.G.stats.deIntercepts||0)-m0}; const r2=mk(); __airStep(0.03,[]); const second={hom:!!r2.homing, de:!!r2._de}; const o={first, second, errs:__BP.errors.slice(-2)}; aw.abort(); __freeze(false); return o; }; return {e230:run('td7e',230), e300:run('td7e',300), j36:run('j36',70)}; })()""")
    chk('v25_passive_de_intercepts_230m_with_2_8s_cooldown_and_blocks_second_shot', de['e230']['first']['de'] is True and de['e230']['first']['hom'] is False and de['e230']['first']['inc']==1 and 2.5<=de['e230']['first']['cd']<=2.85 and de['e230']['second']['de'] is False and de['e230']['second']['hom'] is True and de['e300']['first']['de'] is False and de['e300']['first']['hom'] is True and de['j36']['first']['de'] is False and not de['e230']['errs'], de)

    # Missile runtime: flareResist + dualPulse
    rt=pg.evaluate("""(() => { __begin(0,'td7e',null,true); __stopEnemies(); const aw=BP.AirWar, v=BP.G.player.vehicleRef; __freeze(true); const e=aw.contacts.find(x=>x.alive); const others=aw.contacts.filter(x=>x!==e); __place(e, 400, 0); others.forEach(o=>{ o.pos.set(800,200,800); if(o.group) o.group.position.copy(o.pos); }); e.maxHp=e.hp=99999; e.flareT=2.0; e._aw.evadeT=0; e.flareCd=99;
      const mk=(fr,dist)=>{ const r=BP.Director.fireRocket({x:e.pos.x, y:e.pos.y, z:e.pos.z+dist},{x:0,y:0,z:-60},{kind:'pl15',owner:'player',dmg:10,radius:1,pen:.5,gravity:0,speed:100,homing:true,target:e,turnRate:.1,life:5,dualPulse:true,flareResist:fr,weapon:{name:'QA',pen:.5}}); return r; };
      const r1=mk(1.0,200); BP.Director.updateRockets(0.016); const a={hom:!!r1.homing, used:!!r1._eccmUsed, pulse:!!r1._pulse2, spd:+r1.vel.length().toFixed(1)};
      BP.Director.updateRockets(0.016); const b={hom:!!r1.homing, lost:!!r1.lostLock, used:!!r1._eccmUsed};
      const r0=mk(0.0,300); BP.Director.updateRockets(0.016); const c={hom:!!r0.homing, lost:!!r0.lostLock, pulse:!!r0._pulse2, spd:+r0.vel.length().toFixed(1)};
      r0.alive=false; r1.alive=false; aw.abort(); __freeze(false); return {a,b,c,errs:__BP.errors.slice(-2)}; })()""")
    chk('v25_runtime_dual_pulse_22pct_boost_under_230m_and_flare_resist_blocks_first_flare_then_breaks_second',
        rt['a']['hom'] is True and rt['a']['used'] is True and rt['a']['pulse'] is True
        and rt['b']['hom'] is False and rt['b']['lost'] is True
        and rt['c']['hom'] is False and rt['c']['lost'] is True and rt['c']['pulse'] is False
        and abs(rt['a']['spd']/rt['c']['spd']-1.22)<1e-3 and not rt['errs'], rt)

    # Swarm salvo quantum
    sw=pg.evaluate("""(() => { __begin(1,'td7e',null,true); __stopEnemies(); const aw=BP.AirWar, v=BP.G.player.vehicleRef; __freeze(true); const e=aw.contacts.find(x=>x.alive); const others=aw.contacts.filter(x=>x!==e); __place(e, 260, 0); others.forEach(o=>{ o.pos.set(800,200,800); if(o.group) o.group.position.copy(o.pos); }); e.maxHp=e.hp=99999; v.awManualTarget=e; aw.wingmen.forEach(w=>{w.alive=true; w.ammo=9; w.cd=0;}); aw.wingStrikeCd=0; const n0=BP.G.rockets.filter(r=>r.kind==='wingman').length; const ok=aw.wingSwarmStrike(v); const fresh=BP.G.rockets.filter(r=>r.kind==='wingman').slice(n0); const o={ok, fired:fresh.length, models:aw.wingmen.map(w=>w.modelId), ammo:aw.wingmen.map(w=>w.ammo), cd:+aw.wingStrikeCd.toFixed(1), dual:fresh.every(r=>!!r.spec.dualPulse), fr:fresh.map(r=>r.spec.flareResist), dmg:fresh.map(r=>Math.round(r.spec.dmg)), turns:fresh.map(r=>r.spec.turnRate), spd:fresh.map(r=>Math.round(r.spec.speed)), errs:__BP.errors.slice(-2)}; aw.abort(); __freeze(false); return o; })()""")
    chk('v25_quantum_swarm_salvo_5_wingmen_quantum_missiles_14s_cd', sw['ok'] is True and sw['fired']==5 and all(m=='fh97q' for m in sw['models']) and sw['ammo']==[8,8,8,8,8] and sw['cd']==14 and sw['dual'] is True and all(fr==0.5 for fr in sw['fr']) and all(d>700 for d in sw['dmg']) and all(abs(t-3.9)<1e-3 for t in sw['turns']) and not sw['errs'], sw)

    # Landing reset v0.25 fields
    land=pg.evaluate("""(() => { __begin(0,'td7e',null,true); __stopEnemies(); const aw=BP.AirWar, v=BP.G.player.vehicleRef, p=BP.G.player; __freeze(true); v.laserHeat=80; v.laserLockout=1.5; v._aiFlareCd=5; v.secAmmo=1; v.wvrAmmo=1; v.flares=1; aw.wingmen.forEach(w=>{w.ammo=2; w.flares=1;}); BP.AirWar.onLanded(v,p); const o={heat:v.laserHeat, lock:v.laserLockout, on:!!v.laserOn, ai:+(v._aiFlareCd||0).toFixed(1), sec:v.secAmmo, wvr:v.wvrAmmo, flares:v.flares, wAmmo:aw.wingmen.map(w=>w.ammo), wFlares:aw.wingmen.map(w=>w.flares), errs:__BP.errors.slice(-2)}; aw.abort(); __freeze(false); return o; })()""")
    chk('v25_landing_rearm_resets_laser_heat_ai_copilot_and_quantum_wingmen_9_ammo_6_flares', land['heat']==0 and land['lock']==0 and land['on'] is False and land['ai']==0 and land['sec']==8 and land['wvr']==6 and land['flares']==14 and land['wAmmo']==[9,9,9,9,9] and land['wFlares']==[6,6,6,6,6] and not land['errs'], land)

    # Threat 8 TD-7W boss spawn works and phase transition
    hb=pg.evaluate("""(() => { const aw=__prep('td7e',null,true); aw.campaign=Object.assign({sortie:21,day:3,cycle:2,control:90,enemyMorale:70,streak:0,bestStreak:0,threat:8,wingXp:0,wingLevel:1,log:[]}); if(BP.AirWar.active) BP.AirWar.abort(); __freeze(false); BP.Input.keys.clear(); BP.G.qaBypassLock=true; const r=BP.AirWar.startCampaign('td7e'); BP.AirWar.qaSkipTakeoff(); __airStep(0.42,[]); const modes=BP.AirWar.campaignPlan.map(p=>p.m.mode); const bi=modes.indexOf('boss')+1; __stopEnemies(); BP.AirWar.qaSpawnWave(bi); __airStep(0.08,[]); const b=BP.G.enemies.find(e=>e._aw&&e._aw.boss); const o={ok:r.ok, bi, boss:b?{id:b.ac.id,gen:b.ac.gen,name:b.name,hp:Math.round(b.hp),maxHp:Math.round(b.maxHp)}:null, awacs:BP.AirWar.awacs?{short:BP.AirWar.awacs.short,gen7:!!BP.AirWar.awacs.gen7}:null, n:BP.G.enemies.length, errs:__BP.errors.slice(-2)}; if(b){ const hp0=b.hp; b.hp=hp0*0.6; __airStep(0.05,[]); o.ph=b._aw.phase; o.n1=BP.G.enemies.length; o.deb=+(BP.AirWar.lockDebuffT||0).toFixed(1); } BP.AirWar.abort(); return o; })()""")
    chk('v25_threat8_td7w_7th_gen_boss_spawns_with_2_phase_reinforcements', hb['ok'] and hb['bi']>=4 and hb['boss'] and hb['boss']['id']=='td7w' and hb['boss']['gen']==7 and hb['boss']['hp']>1000 and hb['awacs'] and hb['awacs']['gen7'] is True and hb['ph']==1 and hb['n1']>hb['n'] and hb['deb']>4 and not hb['errs'], hb)

    # Campaign win regression with td7e
    r1=pg.evaluate("__campWin('td7e',{sortie:0})")
    rr=r1.get('result') or {}; cc=rr.get('campaign') or {}
    chk('v25_campaign_win_td7e_updates_theater_and_overlay', r1['mode']=='results' and not r1['active'] and rr.get('win') is True and rr.get('wavesCleared')==rr.get('wavesTotal') and rr.get('campaignMode') is True and cc.get('sortie')==1 and cc.get('control',0)>50 and cc.get('streak')==1 and '制空权 6.0' in r1['overlay'] and '继续战役' in r1['overlay'] and not r1['errs'], {'res':{k:rr.get(k) for k in ['win','wavesCleared','wavesTotal','rating','score']},'c':cc})

    # Hub UI v25
    hub=pg.evaluate("""(() => { const aw=__prep('td7e',null,true); BP.AirWar.selectAircraft('td7e'); BP.renderHub('airwing'); const el=document.querySelector('#overlay'), txt=el.innerText; const jets=[...el.querySelectorAll('.aw-jet')].length; const gen7=el.querySelectorAll('.aw-jet .aw-tag.ace').length; const sel=el.querySelector('.aw-selected')?.innerText||''; return {v:BP.VERSION, jets, gen7, has6:txt.includes('空战 6.0')&&txt.includes('AIR SUPREMACY 6.0')&&txt.includes('THEATER 6.0'), old5:txt.includes('制空权 5.0')||txt.includes('空战 5.0')||txt.includes('AIR SUPREMACY 5.0')||txt.includes('THEATER 5.0'), hasLaser:txt.includes('高能激光')||txt.includes('激光炮'), has240:txt.includes('240m'), hasQ:txt.includes('FH-97Q')||txt.includes('量子'), hasKJ:txt.includes('KJ-3000')||txt.includes('七代预警机'), hasAI:txt.includes('AI 副驾驶'), hasL:txt.includes('按住 L')||txt.includes('[L]'), selHasLaser:sel.includes('高能激光')||sel.includes('激光炮'), selHas240:sel.includes('240m'), selHasGun:(sel.match(/145 DPS|145DPS/)||[]).length>0, errs:__BP.errors.slice(-2)}; })()""")
    chk('v25_hub_ui_6_0_23_aircraft_7th_gen_badges_laser_dew_ai_copilot_selected_panel', hub['v']=='0.25.0' and hub['jets']==23 and hub['gen7']>=6 and hub['has6'] and not hub['old5'] and hub['hasLaser'] and hub['has240'] and hub['hasQ'] and hub['hasKJ'] and hub['hasAI'] and hub['hasL'] and hub['selHasLaser'] and hub['selHas240'] and hub['selHasGun'] and not hub['errs'], hub)


    chk('v25_errors_zero', pg.evaluate("__BP.errors.length")==0, pg.evaluate("__BP.errors.slice(-3)"))

langs={}
for lang in ['en','fr','de','ja']:
    with open_page(L+'?lang='+lang, width=1100, height=760) as pg2:
        pg2.wait_for_timeout(900)
        langs[lang]=pg2.evaluate("({v:BP.VERSION, errs:(__BP.errors||[]).length, lang:document.documentElement.lang||'', title:document.title||''})")
chk('v25_i18n_en_fr_de_ja_boot_clean', all(x['v']=='0.25.0' and x['errs']==0 for x in langs.values()), langs)

out['fails']=fails; out['pass']=len(fails)==0
open(ROOT+'/qa/v25_airwar_qa_result.json','w').write(json.dumps(out, ensure_ascii=False, indent=1))
print(json.dumps({'pass':out['pass'],'fails':fails,'n':len([k for k in out if k not in ('fails','pass')])}, ensure_ascii=False))