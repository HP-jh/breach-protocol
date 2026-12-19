import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'; L='file://'+ROOT+'/BREACH_PROTOCOL.html'
HELP=r"""
window.__airStep = function(sec, hold, just) { hold=hold||[]; for (const k of hold) BP.Input.keys.add(k); for (const k of (just||[])) BP.Input.justKeys.add(k); let left=sec,n=0; while(left>1e-6&&n<9000){ const dt=Math.min(1/30,left); BP.G.time+=dt; BP.G.runTime+=dt; BP.G.player.update(dt); if(BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); BP.Input.endFrame(); left-=dt;n++; if(!BP.G.airWarActive && BP.G.mode!=='playing') break;} for(const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-1); };
window.__campWin = function(id){
  const r=BP.AirWar.startCampaign(id||'j36'); if(!r.ok) return {start:r};
  BP.AirWar.qaSkipTakeoff(); __airStep(0.45, []);
  const total=BP.AirWar.maxWaves;
  for(let w=1; w<=total; w++){
    if(w>1) BP.AirWar.qaSpawnWave(w);
    __airStep(0.25, []); const st=BP.AirWar.qaState();
    BP.AirWar.qaKillAll(); __airStep(0.35, []);
    if(!BP.AirWar.active) break; __airStep(3.5, []);
  }
  __airStep(2.4, []);
  return {result: BP.G.airWarResult || null, mode: BP.G.mode, active: BP.AirWar.active, cp: JSON.parse(JSON.stringify(BP.AirWar.ensureSave().campaign)), errs: __BP.errors.slice(-2)};
};
true;"""
with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1500); pg.evaluate(HELP)
    # set up save with j36 unlocked
    print('SETUP', pg.evaluate("(() => { const aw=BP.AirWar.ensureSave(); aw.xp=1000; aw.parts=500; aw.researched.j36=true; aw.hull.j36=100; aw.selected='j36'; aw.campaign=null; return BP.AirWar.campaignState(); })()"))
    print('PLANS', pg.evaluate("""(() => { const aw=BP.AirWar.ensureSave(); const out=[]; for(let s=0;s<8;s++){ aw.campaign=Object.assign(BP.AirWar.campaignState(),{sortie:s,cycle:1,control:50}); const pv=BP.AirWar.campaignPreview(); out.push([s,pv.threat,pv.len,pv.plan.map(p=>p.m.mode).join(','),pv.plan.map(p=>p.env).join(',')]); } return out; })()"""))
    r1=pg.evaluate("__campWin('j36')")
    print('RUN1', json.dumps({k:v for k,v in (r1.get('result') or {}).items() if k in ['win','reason','rating','score','wavesCleared','wavesTotal','campaignMode','campaign','baseHp','vipLost']}, ensure_ascii=False)[:1800])
    print('RUN1_ERR', r1.get('errs'), 'mode', r1.get('mode'), 'cp', r1.get('cp'))
    # next sortie after finish via action (not in campaign active? startCampaign after overlay)
    r2=pg.evaluate("(() => { const r=BP.airwarAction('airwar-campaign-next',{aircraft:'j36'}); return {r, active:BP.AirWar.active, cm:BP.AirWar.campaignMode, maxW:BP.AirWar.maxWaves, plan:(BP.AirWar.campaignPlan||[]).map(p=>p.m.mode), cp:BP.AirWar.campaignState()}; })()")
    print('NEXT', json.dumps(r2, ensure_ascii=False)[:1200])
    print('ERR2', pg.evaluate("__BP.errors.slice(-4)"))
