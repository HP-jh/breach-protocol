import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1500)
    # test hub tabs
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(700)
    for tab in ['armory','barracks','intel','map']:
        pg.click(f'[data-action="hub-tab"][data-tab="{tab}"]'); pg.wait_for_timeout(500)
        if tab in ('armory','intel'): pg.screenshot(path=f'{ROOT}/qa/v10_hub_{tab}.png')
        print('tab', tab, pg.evaluate('window.BP.G.hubTab'), 'errs', len(pg.errors))
    # deploy as slot 2
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(700)
    pg.click('[data-action="select-slot"][data-slot="2"]'); pg.wait_for_timeout(500)
    print('slot', pg.evaluate('window.BP.G.playerSlot'), 'leader?', pg.evaluate('window.BP.G.playerIsLeader'))
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1500)
    pg.evaluate('window.__BP.qaOpenTactical()'); pg.wait_for_timeout(700)
    pg.screenshot(path=ROOT + '/qa/v10_tac_member.png')
    print('memberOrders', pg.evaluate('document.querySelector(".tac-order-ro") ? document.querySelector(".tac-order-ro").innerText.slice(0,60) : "none"'))
    pg.click('[data-action="close-tactical"]'); pg.wait_for_timeout(400)
    pg.evaluate('window.__BP.qaOpenCommand()'); pg.wait_for_timeout(600)
    pg.screenshot(path=ROOT + '/qa/v10_order_panel.png')
    print('mode', pg.evaluate('window.BP.G.mode'), 'orderPanel', pg.evaluate('!!document.querySelector(".order-shell")'))
    pg.click('[data-action="close-command"]'); pg.wait_for_timeout(300)
    print('errors', pg.errors[:8], 'dbgerr', pg.evaluate('window.__BP.errors.length'))
