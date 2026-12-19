import sys, json, time
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
BOT=open(ROOT+'/qa/bot_js_extracted.js').read()
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1280, height=800) as pg:
    pg.wait_for_timeout(1400)
    pg.evaluate("(() => { const p=BP.G.save.progress; p.completed={silent:true,harbor:true,blackout:true}; p.squadSize=18; p.playerSlot=0; p.threat=3; BP.setSquadSize(18); return __BP.qaStart('tidal',0,{lockBypass:true}); })()")
    pg.wait_for_timeout(500)
    for k in range(4):
        pg.evaluate("__BP.qaAdvanceStage()"); pg.evaluate("__BP.qaStep(0.2)")
    print('stage', pg.evaluate("({si:BP.Director.stageIndex,type:BP.Director.stage.type,cp:BP.G.player.cp})"), flush=True)
    print('board', pg.evaluate("(() => { const vs=BP.G.vehicles; let bi=-1,bd=1e9; vs.forEach((v,i)=>{ if(v.alive&&v.type==='heli'){const d=Math.hypot(v.pos.x-128,v.pos.z-76); if(d<bd){bd=d;bi=i;}}}); return {bi,ok:bi>=0?__BP.qaBoardVehicle(bi):false}; })()"), flush=True)
    pg.evaluate("__BP.qaStep(0.2)")
    pg.evaluate(BOT)
    t0=time.time()
    for i in range(400):
        r=pg.evaluate("window.__bot.run(0.1, 3)")
        for l in r.get('logs',[]): print(f"[{r['sim']}] {l}", flush=True)
        if i%15==0: print('  state', {k:r.get(k) for k in ['sim','stage','stageType','veh','vhp','airLeft','hp','dead','mode']}, flush=True)
        if r.get('dead') or r.get('done'): break
    print('end', pg.evaluate("({errs:__BP.errors.slice(0,3), air:(BP.Director.airTargets||[]).map(e=>[e.displayName,e.alive,Math.round(e.hp)]), mode:BP.G.mode, res:BP.G.result&&{success:BP.G.result.success,rating:BP.G.result.rating,score:BP.G.result.score}})"), flush=True)
    print('real', round(time.time()-t0,1), flush=True)
