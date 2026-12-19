import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
# strike fx
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1500)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(500)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1300)
    pg.evaluate('window.BP.G.player.cp=8')
    c = pg.evaluate('''() => { const G=window.BP.G; const es=G.enemies.filter(e=>e.alive && !e.def.fly && Math.abs(e.pos.x)<50 && Math.abs(e.pos.z)<45); if(!es.length) return {x:22,z:26}; const s=es.reduce((a,e)=>({x:a.x+e.pos.x,z:a.z+e.pos.z,n:a.n+1}),{x:0,z:0,n:0}); return {x:s.x/s.n,z:s.z/s.n}; }''')
    print('cluster', c)
    pg.evaluate(f'window.__BP.qaJointCall("arty", {c["x"]}, {c["z"]})')
    for i in range(11):
        pg.evaluate('window.BP.G.runTime += 0.35'); pg.wait_for_timeout(230)
        if i == 4:
            pg.screenshot(path=ROOT + '/screenshots/v10_06_joint_strike_fx.png'); print('shot fx', pg.errors[:3])
# member mode + order panel
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1500)
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(600)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(600)
    pg.click('[data-action="select-slot"][data-slot="2"]'); pg.wait_for_timeout(500)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1700)
    pg.evaluate('window.__BP.qaOpenTactical()'); pg.wait_for_timeout(900)
    pg.screenshot(path=ROOT + '/screenshots/v10_07_tactical_member_mode.png')
    pg.click('[data-action="close-tactical"]'); pg.wait_for_timeout(400)
    pg.evaluate('window.__BP.qaOpenCommand()'); pg.wait_for_timeout(700)
    pg.screenshot(path=ROOT + '/screenshots/v10_08_order_chain.png')
    print('member shots errors', pg.errors[:5], 'dbg', pg.evaluate('window.__BP.errors.length'))
