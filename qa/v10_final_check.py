import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
out = []
def log(*a):
    s = ' '.join(str(x) for x in a); print(s); out.append(s)
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(2000)
    log('[1] booted', pg.evaluate('window.__BP.booted'), 'errors', len(pg.errors), 'version', pg.evaluate('window.BP.VERSION'))
    log('[2] menu surfaces', pg.evaluate('({theater:!!document.getElementById("menuTheaterCanvas"),cic:!!document.getElementById("menuCicMain"),ticker:document.querySelectorAll(".jt-ticker .tk-inner").length,force:document.querySelectorAll(".jt-force-grid > div").length})'))
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(900)
    log('[3] hub', pg.evaluate('({mode:BP.G.mode, sectors:document.querySelectorAll(".sector-card").length, dual:document.querySelectorAll(".intel-hero.dual canvas").length, ribbon:!!document.querySelector(".hub-ribbon")})'.replace('BP.','window.BP.')))
    for tab in ['armory','barracks','intel','map']:
        pg.click(f'[data-action="hub-tab"][data-tab="{tab}"]'); pg.wait_for_timeout(350)
    log('[4] hub tabs errors', len(pg.errors))
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(600)
    log('[5] deploy', pg.evaluate('({mode:window.BP.G.mode, steps:document.querySelectorAll(".deploy-stepbar .dsb").length, cine:!!document.querySelector(".deploy-shell.cinematic")})'))
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1600)
    pg.evaluate('window.BP.G.runTime += 5'); pg.wait_for_timeout(500)
    log('[6] play', pg.evaluate('({mode:window.BP.G.mode, c2:!!document.querySelector(".hud-c2"), cic:!!document.getElementById("hudCic")})'))
    pg.evaluate('window.__BP.qaOpenTactical()'); pg.wait_for_timeout(700)
    box = pg.locator('#tacCanvas').bounding_box()
    pg.mouse.click(box['x'] + box['width']*0.5, box['y'] + box['height']*0.5); pg.wait_for_timeout(400)
    t1 = pg.evaluate('window.__BP.qaJointState().target')
    pg.click('[data-action="tac-order"][data-cmd="suppress"]'); pg.wait_for_timeout(400)
    log('[7] tactical', {'mode':pg.evaluate('window.BP.G.mode'), 'target':t1, 'cmd':pg.evaluate('window.BP.G.command'), 'roster':pg.evaluate('document.querySelectorAll(".tac-ally").length'), 'radioHidden':pg.evaluate('getComputedStyle(document.getElementById("radio")).visibility')})
    pg.click('[data-action="close-tactical"]'); pg.wait_for_timeout(400)
    pg.evaluate('window.BP.G.player.cp = 20')
    log('[8] canCall', pg.evaluate('({sat:BP.JointOps.canCall("sat").ok,arty:BP.JointOps.canCall("arty").ok,air:BP.JointOps.canCall("air").ok,naval:BP.JointOps.canCall("naval").ok})'.replace('BP.','window.BP.')))
    for k in ['sat','arty','air','naval']:
        ok = pg.evaluate(f'window.__BP.qaJointCall("{k}", 18, 20)'); pg.wait_for_timeout(200); log('   call', k, ok)
    for i in range(14):
        pg.evaluate('window.BP.G.runTime += 0.4'); pg.wait_for_timeout(160)
    log('[9] resolved', pg.evaluate('({pending:window.BP.JointOps.pending.length, shells:window.BP.G.stats.jointShells||0, fires:window.BP.G.stats.jointFires||0, cpSpent:window.BP.G.stats.cpSpent||0})'))
    pg.evaluate('window.__BP.qaPause()'); pg.wait_for_timeout(300)
    pg.click('[data-action="quit-menu"]'); pg.wait_for_timeout(1200)
    log('[10] return menu', pg.evaluate('({mode:window.BP.G.mode, scene:window.BP.G.sceneKind, amb:!!(window.BP.Theater._amb && window.BP.Theater._amb.group.visible)})'))
    log('[11] console errors', len(pg.errors), 'dbg errors', pg.evaluate('window.__BP.errors.length'))
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1500)
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(500)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(500)
    pg.click('[data-action="select-slot"][data-slot="2"]'); pg.wait_for_timeout(400)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1500)
    pg.evaluate('window.__BP.qaOpenTactical()'); pg.wait_for_timeout(600)
    ro = pg.evaluate('document.querySelector(".tac-order-ro") ? document.querySelector(".tac-order-ro").innerText.replace(/\\s+/g," ").slice(0,80) : "none"')
    pg.click('[data-action="close-tactical"]'); pg.wait_for_timeout(300)
    pg.evaluate('window.__BP.qaOpenCommand()'); pg.wait_for_timeout(500)
    log('[12] member mode', {'orderRO': ro, 'orderPanel': pg.evaluate('!!document.querySelector(".order-shell")'), 'errors':len(pg.errors)})
open(ROOT + '/qa/v10_final_qa.txt','w').write('\n'.join(out)+'\n')
