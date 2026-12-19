import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'; L='file://'+ROOT+'/BREACH_PROTOCOL.html'
with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1500)
    print('BASIC', pg.evaluate("({v:BP.VERSION, errs:(window.__BP.errors||[]).slice(-3), dims:!!BP.AirDims, ac:Object.keys(BP.AIRCRAFT).length})"))
    print('DERIVED', pg.evaluate("""(() => { const A=BP.AIRCRAFT, D=BP.AirDims; const out={}; for(const id of ['j36','f47','f35','f22','j20','j16','j6' ]) if(A[id]) out[id]={dims:A[id].dims, derived:D.derivedOf(A[id]), mods:D.modsOf(A[id])}; return out; })()"""))
    print('PLANS', pg.evaluate("""(() => { const aw=BP.AirWar.ensureSave(); const out=[]; for (const st of [{sortie:0,cycle:1,control:50},{sortie:1,cycle:1,control:55},{sortie:2,cycle:1,control:60},{sortie:3,cycle:1,control:70},{sortie:7,cycle:1,control:90},{sortie:2,cycle:2,control:45}]) { aw.campaign=Object.assign({sortie:0,day:1,cycle:1,control:50,enemyMorale:60,streak:0,bestStreak:0,threat:1,wingXp:0,wingLevel:1,log:[]}, st); const pv=BP.AirWar.campaignPreview(); out.push({st, threat:pv.threat, len:pv.len, modes:pv.plan.map(p=>p.m.mode), envs:pv.plan.map(p=>p.env), comps:pv.plan.map(p=>p.comp.length)}); } return out; })()"""))
    print('HUB', pg.evaluate("""(() => { BP.G.save.airwing=BP.defaultAirwing(); Object.assign(BP.G.save.airwing,{xp:600,parts:400,researched:{},hull:{}}); BP.renderHub('airwing'); const el=document.querySelector('#overlay'); return {txt:el.innerText.slice(0,1500), dims:el.querySelectorAll('.aw-dim').length, deriv:el.querySelectorAll('.aw-deriv .d').length, traits:el.querySelectorAll('.aw-traits span').length, camp:el.querySelectorAll('.aw-campaign').length, cpRows:el.querySelectorAll('.aw-camp-plan .cp-row').length}; })()"""))
