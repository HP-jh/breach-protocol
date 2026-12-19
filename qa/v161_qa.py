import sys, json, time
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
res={'name':'v0.16.1 air sweep QA','checks':{}}
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1500)
    # start tidal in stage 0 then jump to stage 4
    pg.evaluate("""(() => {
      const pr=BP.G.save.progress; pr.completed={silent:true,harbor:true,blackout:true}; pr.squadSize=18; pr.threat=3; BP.setSquadSize(18);
      return __BP.qaStart('tidal',0,{lockBypass:true});
    })()""")
    pg.wait_for_timeout(400)
    pg.evaluate("BP.G.player.cp = 7; BP.G.player.maxHp = 9999; BP.G.player.hp = 9999; BP.G.player.armor = 200")
    for k in range(4):
        pg.evaluate("__BP.qaAdvanceStage()"); pg.evaluate("__BP.qaStep(0.2)")
    pg.wait_for_timeout(300)
    st0=pg.evaluate("({stage:BP.Director.stage.type, air:BP.JointOps.airThreatCount(), defs:BP.JointOps.defs.map(d=>[d.id,d.name,d.cost,d.cd,d.key]), cp:BP.G.player.cp, can:BP.JointOps.canCall('airclear')})")
    res['checks']['stage4_ready']=st0
    res['checks']['air_types']=pg.evaluate("BP.JointOps.airThreatList().map(e=>e.def.key+':'+Math.round(e.pos.y))")
    # open tactical overlay and screenshot
    pg.evaluate("__BP.qaOpenTactical()")
    pg.wait_for_timeout(300)
    pg.evaluate("(() => { const b=document.querySelector('[data-action=\"tac-fire-select\"][data-kind=\"airclear\"]'); if(b) b.click(); })()")
    pg.wait_for_timeout(250)
    ui=pg.evaluate("({cards:[...document.querySelectorAll('.tac-fire-card')].map(b=>b.innerText.replace(/\\s+/g,' ').trim()), target:(document.getElementById('tacTargetInfo')||{}).innerText, go:(document.getElementById('tacGo')||{}).innerText})")
    res['checks']['ui']=ui
    try:
        pg.screenshot(path=ROOT+'/screenshots/v161_tac_airclear.png')
        res['checks']['shot_tac']=True
    except Exception as e:
        res['checks']['shot_tac']=str(e)
    # click execute button (calls airclear)
    pg.evaluate("(() => { const b=document.getElementById('tacGo'); if(b) b.click(); })()")
    pg.wait_for_timeout(200)
    after_call=pg.evaluate("({cp:BP.G.player.cp, cd:BP.JointOps.cd('airclear'), pending:BP.JointOps.pending.map(p=>p.kind+':'+((p.at-BP.G.runTime).toFixed(2))), sweepIn:+BP.JointOps.airSweepIn().toFixed(2), mode:BP.G.mode, air:BP.JointOps.airThreatCount()})")
    res['checks']['after_call']=after_call
    # wait just before 6s -> still 4 alive
    pg.evaluate("__BP.qaStep(2.1)")
    pg.wait_for_timeout(100)
    mid=pg.evaluate("({t:BP.G.runTime, air:BP.JointOps.airThreatCount(), sweepIn:+BP.JointOps.airSweepIn().toFixed(2), stage:BP.Director.stage.type, mode:BP.G.mode, hp:Math.round(BP.G.player.hp)})")
    res['checks']['before_impact']=mid
    # step past 6s
    pg.evaluate("__BP.qaStep(1.0)")
    pg.evaluate("__BP.qaStep(1.8)")
    pg.wait_for_timeout(350)
    done=pg.evaluate("({t:BP.G.runTime, air:BP.JointOps.airThreatCount(), sweepIn:+BP.JointOps.airSweepIn().toFixed(2), stage:BP.Director.stageIndex+':' + BP.Director.stage.type, kills:BP.G.player.stats.kills, cd:+BP.JointOps.cd('airclear').toFixed(1), airTargets:(BP.Director.airTargets||[]).map(e=>[e.displayName,e.alive]), airKills:BP.G.stats.airKills, canAgain:BP.JointOps.canCall('airclear'), mode:BP.G.mode, hp:Math.round(BP.G.player.hp), errs:__BP.errors.slice(-3)})")
    res['checks']['after_impact']=done
    try:
        pg.screenshot(path=ROOT+'/screenshots/v161_after_airclear.png')
    except Exception as e:
        pass
    # check no-air-threat call refused on fresh harbor mission
    pg.evaluate("(() => { const pr=BP.G.save.progress; pr.completed={silent:true,harbor:true,blackout:true}; return __BP.qaStart('harbor',0,{lockBypass:true}); })()")
    pg.wait_for_timeout(300)
    res['checks']['no_air_refuse']=pg.evaluate("({stage:BP.Director.stage.type, air:BP.JointOps.airThreatCount(), can:BP.JointOps.canCall('airclear')})")
    res['errors']=pg.evaluate("__BP.errors")
# English check
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=en', width=1366, height=820) as pg:
    pg.wait_for_timeout(1500)
    pg.evaluate("""(() => { const pr=BP.G.save.progress; pr.completed={silent:true,harbor:true,blackout:true}; pr.squadSize=10; pr.threat=1; BP.setSquadSize(10); return __BP.qaStart('tidal',0,{lockBypass:true}); })()""")
    pg.wait_for_timeout(300)
    pg.evaluate("BP.G.player.cp=7")
    for k in range(4):
        pg.evaluate("__BP.qaAdvanceStage()"); pg.evaluate("__BP.qaStep(0.15)")
    pg.evaluate("__BP.qaOpenTactical()"); pg.wait_for_timeout(300)
    pg.evaluate("(() => { const b=document.querySelector('[data-action=\"tac-fire-select\"][data-kind=\"airclear\"]'); if(b) b.click(); })()"); pg.wait_for_timeout(220)
    ui_en=pg.evaluate("({cards:[...document.querySelectorAll('.tac-fire-card')].map(b=>b.innerText.replace(/\\s+/g,' ').trim()), target:(document.getElementById('tacTargetInfo')||{}).innerText.replace(/\\s+/g,' ').trim(), note:document.querySelector('.tac-fire-note')&&document.querySelector('.tac-fire-note').innerText.replace(/\\s+/g,' ').trim()})")
    res['checks']['ui_en']=ui_en
    try:
        pg.screenshot(path=ROOT+'/screenshots/v161_tac_airclear_en.png')
    except Exception as e:
        pass
json.dump(res, open(ROOT+'/qa/v161_result.json','w'), ensure_ascii=False, indent=2)
print(json.dumps(res, ensure_ascii=False, indent=2))
