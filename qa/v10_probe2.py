import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1500)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(600)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1500)
    print(pg.evaluate('''() => { const G=window.BP.G, J=window.BP.JointOps, w=G.world.jammer; return { jam: w ? {destroyed:w.destroyed, active:w.active, solid:w.solid, hp:w.hp} : null, jamActive: G.jammerActive, canSat: J.canCall('sat'), canAir: J.canCall('air'), runTime:G.runTime, mode:G.mode, ts:G.timeScale, cp:G.player.cp }; }'''))
    pg.evaluate('window.BP.G.player.cp=20; window.__BP.qaJointCall("arty", 22, 26)')
    for i in range(4):
        pg.wait_for_timeout(1000)
        print(i, pg.evaluate('''() => { const G=window.BP.G, J=window.BP.JointOps; return { runTime: +G.runTime.toFixed(2), pending: J.pending.map(e=>+(e.at-G.runTime).toFixed(2)), shells: G.stats.jointShells||0, mode:G.mode, ts:G.timeScale, fps: window.__BP.state ? 0 : 0 }; }'''))
