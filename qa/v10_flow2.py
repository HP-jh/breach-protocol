import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1600)
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(800)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(700)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1800)
    print('play', pg.evaluate('window.BP.G.mode'))
    # open tactical
    pg.evaluate('window.__BP.qaOpenTactical()'); pg.wait_for_timeout(600)
    box = pg.locator('#tacCanvas').bounding_box(); print('canvas box', box)
    # click map near center-right of map art
    pg.mouse.click(box['x'] + box['width']*0.55, box['y'] + box['height']*0.45); pg.wait_for_timeout(500)
    st = pg.evaluate('window.__BP.qaJointState()'); print('after map click target', st['target'])
    # issue hold via DOM
    pg.click('[data-action="tac-order"][data-cmd="hold"]'); pg.wait_for_timeout(500)
    print('command', pg.evaluate('window.BP.G.command'), 'active btn', pg.evaluate('document.querySelector(".tac-order-btn.active") && document.querySelector(".tac-order-btn.active").dataset.cmd'))
    # close via button
    pg.click('[data-action="close-tactical"]'); pg.wait_for_timeout(500)
    print('after close mode', pg.evaluate('window.BP.G.mode'))
    # grant cp and call all joint fires via QA, waiting between
    print('cp before', pg.evaluate('window.BP.G.player.cp'))
    pg.evaluate('window.BP.G.player.cp = 20')
    for kind in ['sat','arty','air','naval']:
        r = pg.evaluate(f'window.__BP.qaJointCall("{kind}", 22, 26)')
        pg.wait_for_timeout(400)
        print(kind, r, json.dumps(pg.evaluate('window.__BP.qaJointState()'), ensure_ascii=False))
    pg.wait_for_timeout(2600)
    pg.screenshot(path=ROOT + '/qa/v10_after_strikes.png')
    print('state after', json.dumps(pg.evaluate('window.__BP.qaJointState()'), ensure_ascii=False))
    # open tactical and press escape? test Tab key toggles close
    pg.evaluate('window.__BP.qaOpenTactical()'); pg.wait_for_timeout(500)
    pg.keyboard.press('Tab'); pg.wait_for_timeout(500)
    print('after Tab mode', pg.evaluate('window.BP.G.mode'))
    # pause layout and shot
    pg.evaluate('window.__BP.qaPause()'); pg.wait_for_timeout(500)
    pg.screenshot(path=ROOT + '/qa/v10_pause.png')
    # quit to menu, check ambient
    pg.click('[data-action="quit-menu"]'); pg.wait_for_timeout(1500)
    print('after quit mode', pg.evaluate('window.BP.G.mode'), 'sceneKind', pg.evaluate('window.BP.G.sceneKind'), 'amb', pg.evaluate('!!(window.BP.Theater._amb && window.BP.Theater._amb.group.visible)'))
    pg.screenshot(path=ROOT + '/qa/v10_menu_after.png')
    print('errors', pg.errors[:10], 'dbgerr', pg.evaluate('window.__BP.errors ? window.__BP.errors.length : -1'))
