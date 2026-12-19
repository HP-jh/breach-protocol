import sys, json
sys.path.insert(0,'/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1280, height=800) as pg:
    pg.wait_for_timeout(1500)
    pg.evaluate("(() => { const pr=BP.G.save.progress; pr.completed={silent:true,harbor:true,blackout:true}; pr.squadSize=18; pr.threat=3; BP.setSquadSize(18); return __BP.qaStart('tidal',0,{lockBypass:true}); })()")
    pg.wait_for_timeout(300)
    pg.evaluate("BP.G.player.cp=7")
    for k in range(4): pg.evaluate("__BP.qaAdvanceStage()"); pg.evaluate("__BP.qaStep(0.1)")
    pg.wait_for_timeout(100)
    st=pg.evaluate("({hp:Math.round(BP.G.player.hp), armor:Math.round(BP.G.player.armor), air:BP.JointOps.airThreatCount(), stage:BP.Director.stage.type})")
    print('start', st, flush=True)
    print('call', pg.evaluate("__BP.qaJointCall('airclear')"), flush=True)
    for i in range(8):
        r=pg.evaluate("__BP.qaStep(1.0)")
        s=pg.evaluate("({hp:Math.round(BP.G.player.hp), armor:Math.round(BP.G.player.armor), dead:BP.G.player.dead, mode:BP.G.mode, air:BP.JointOps.airThreatCount(), stage:BP.Director.stageIndex+':'+BP.Director.stage.type, sweepIn:+BP.JointOps.airSweepIn().toFixed(1)})")
        print(i+1, s, r.get('error',''), flush=True)
        if s['dead'] or s['mode']!='playing': break
    print('errs', pg.evaluate("__BP.errors"))
