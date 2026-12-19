import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
L='file:///home/user/Doubao/chats/38460664062780162/BREACH_PROTOCOL.html'
with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.wait_for_timeout(1500)
    print('boot', pg.evaluate("({v:BP.VERSION, errs:(__BP.errors||[]).slice(-4), air:!!BP.AirWar, ac:Object.keys(BP.AIRCRAFT||{}).length, saveUI:!!BP.SaveUI})"))
    print('tabs', pg.evaluate("[...document.querySelectorAll('[data-action=hub-tab]')].map(b=>b.dataset.tab)"))
    # open airwing hub
    r=pg.evaluate("""(() => { BP.G.save.progress.completed={silent:true,harbor:true,blackout:true}; BP.G.save.progress.squadSize=10; BP.renderHub && BP.renderHub('airwing'); const el=document.querySelector('#overlay'); return {mode:BP.G.mode, hasHub:!!document.querySelector('.aw-hub')||!!document.querySelector('.aw-grid'), len:el?el.innerHTML.length:0, tabs:document.querySelectorAll('.hub-tab').length}; })()""")
    print('hub', r)
    pg.wait_for_timeout(400)
    print('start', pg.evaluate("""(() => { BP.G.qaBypassLock=true; const res=BP.airwarAction('airwar-start',{aircraft:'j20'}); return {res, mode:BP.G.mode, active:BP.AirWar.active, airborne:BP.AirWar.aircraftId, jet:(BP.G.vehicles||[]).map(v=>({t:v.type,x:+v.pos.x.toFixed(1),z:+v.pos.z.toFixed(1),st:v.airState})), errs:(__BP.errors||[]).slice(-3)}; })()"""))
    pg.wait_for_timeout(500)
    print('state1', pg.evaluate("""(() => { const w=BP.AirWar; return {mode:BP.G.mode, stage:w.stage, wave:w.wave, pv:BP.G.player&&BP.G.player.vehicleRef&&BP.G.player.vehicleRef.type, st:BP.G.player&&BP.G.player.vehicleRef&&BP.G.player.vehicleRef.airState, pos:BP.G.player&&BP.G.player.vehicleRef&&[+BP.G.player.vehicleRef.pos.x.toFixed(1),+BP.G.player.vehicleRef.pos.y.toFixed(1),+BP.G.player.vehicleRef.pos.z.toFixed(1)], errs:(__BP.errors||[]).slice(-4)}; })()"""))
