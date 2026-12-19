import sys, json, os
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(2200)
    pg.screenshot(path=ROOT + '/screenshots/v10_01_menu_command_center.png')
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(1800)
    pg.screenshot(path=ROOT + '/screenshots/v10_02_hub_theater.png')
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(1300)
    pg.screenshot(path=ROOT + '/screenshots/v10_03_deploy_stepbar.png')
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1800)
    pg.evaluate('window.BP.G.runTime += 5.5'); pg.wait_for_timeout(900)
    pg.screenshot(path=ROOT + '/screenshots/v10_04_combat_hud_c2.png')
    pg.evaluate('window.__BP.qaOpenTactical()'); pg.wait_for_timeout(1000)
    pg.screenshot(path=ROOT + '/screenshots/v10_05_tactical_console.png')
    # set target to enemy cluster near harbor, call artillery + air, close map via fire button
    c = pg.evaluate('''() => { const G=window.BP.G; const es=G.enemies.filter(e=>e.alive && !e.def.fly); if(!es.length) return {x:20,z:20}; const s=es.reduce((a,e)=>({x:a.x+e.pos.x,z:a.z+e.pos.z,n:a.n+1}),{x:0,z:0,n:0}); return {x:s.x/s.n,z:s.z/s.n,n:s.n}; }''')
    pg.evaluate(f'window.BP.G.player.cp = 8; window.BP.JointOps.setTarget({c["x"]}, {c["z"]}); window.BP.JointOps.lastKind = "arty"; window.__BP.qaJointCall("arty", {c["x"]}, {c["z"]})')
    pg.wait_for_timeout(500)
    for i in range(9):
        pg.evaluate('window.BP.G.runTime += 0.35'); pg.wait_for_timeout(260)
        if i == 4: pg.screenshot(path=ROOT + '/screenshots/v10_06_joint_strike_fx.png')
    # back to menu, go deploy as member slot 2
    pg.click('[data-action="close-tactical"]') if pg.locator('[data-action="close-tactical"]').count() else None
    pg.wait_for_timeout(300)
    pg.evaluate('window.__BP.qaClearErrors && window.__BP.qaClearErrors()')
    print('captured main set; errors', pg.errors[:5])
