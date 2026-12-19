import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
L='file:///home/user/Doubao/chats/38460664062780162/BREACH_PROTOCOL.html'
with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1400)
    # --- save sync tests ---
    r = pg.evaluate("""(() => {
      const s0 = BP.G.save; s0.progress.completed={silent:true,harbor:true}; s0.progress.level=6; s0.progress.squadSize=18; s0.progress.deployCount=36; s0.progress.fails=26; s0.airwing={xp:120,parts:90,kills:5,sorties:3,wins:1,bestWave:2,score:5000,selected:'j20',researched:{j10c:true,wingman:true},hull:{j20:70},wingmen:2,ewUses:1};
      BP.saveNow(); const txt = BP.serializeSave();
      // corrupt current to ensure import restores
      BP.G.save.progress.level=1; BP.G.save.progress.completed={}; BP.G.save.airwing.xp=0; BP.saveNow();
      const res = BP.importSaveObject(txt);
      const after = {lv:BP.G.save.progress.level, comp:Object.keys(BP.G.save.progress.completed).length, squad:BP.G.save.progress.squadSize, deploys:BP.G.save.progress.deployCount, xp:BP.G.save.airwing.xp, res:BP.G.save.airwing.researched, hull:BP.G.save.airwing.hull.j20};
      // backup should hold pre-import state (level1 empty) or earlier valid save
      const bk = BP.loadSaveBackup(); const nk = bk && BP.normalizeImportedSave(bk);
      // legacy bare old save without airwing
      const legacy = JSON.stringify({version:1, progress:{level:6, completed:{silent:true,harbor:true,blackout:true}, squadSize:18, deployCount:36, fails:26, lastMission:'tidal', playerSlot:0}, selectedOperator:'assault'});
      const lres = BP.importSaveObject(legacy);
      const leg = {ok:lres.ok, lv:BP.G.save.progress.level, comp:Object.keys(BP.G.save.progress.completed).length, squad:BP.G.save.progress.squadSize, air:!!BP.G.save.airwing, sel:BP.G.save.airwing&&BP.G.save.airwing.selected, sum:BP.saveSummary()};
      return {ok:res.ok, after, bk:!!bk, bkOk:!!(nk&&nk.ok), lres:lres.ok, leg, format:BP.SAVE_FORMAT, key:BP.SAVE_KEY};
    })()""")
    print('SAVE', json.dumps(r, ensure_ascii=False))
    # --- settings save tab UI ---
    r2 = pg.evaluate("""(() => { BP.renderSettings('menu','save'); const el=document.querySelector('#overlay'); return {has:!!document.getElementById('saveImportText'), file:!!document.getElementById('saveImportFile'), btns:[...el.querySelectorAll('[data-action^=save-]')].map(b=>b.dataset.action)}; })()""")
    print('SAVEUI', r2)
    pg.wait_for_timeout(300)
    pg.screenshot(path='/home/user/Doubao/chats/38460664062780162/screenshots/v18_zh_save_sync.png')
    # --- hub airwing + research + wingmen + select ---
    r3 = pg.evaluate("""(() => { BP.G.save.airwing.parts=300; BP.G.save.airwing.xp=400; BP.renderHub('airwing'); const h=document.querySelector('#overlay'); return {tabs:[...h.querySelectorAll('.hub-tab')].map(x=>x.innerText.trim()), start:h.querySelectorAll('[data-action=airwar-start]').length, res:h.querySelectorAll('[data-action=airwar-research]').length, sel:h.querySelectorAll('[data-action=airwar-select]').length, models:h.querySelectorAll('canvas').length}; })()""")
    print('HUB', r3)
    pg.wait_for_timeout(400)
    pg.screenshot(path='/home/user/Doubao/chats/38460664062780162/screenshots/v18_zh_airwing_hub.png')
    r4 = pg.evaluate("""(() => { BP.airwarAction('airwar-research',{item:'wingman'}); BP.airwarAction('airwar-research',{item:'sat_ew'}); BP.renderHub('airwing'); const aw=BP.G.save.airwing; return {wing:!!aw.researched.wingman, ew:!!aw.researched.sat_ew, hullJ20:BP.AirWar.hullOf('j20'), repairCost:BP.AirWar.repairCost('j20')}; })()""")
    print('RESEARCH', r4)
