import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1800)
    def shot(name, wait=1200):
        pg.wait_for_timeout(wait); pg.screenshot(path=f'{ROOT}/qa/{name}.png'); print('shot', name)
    print('errors0', pg.errors[:5])
    pg.click('[data-action="enter-hub"]'); shot('v10_hub', 1600)
    print('mode', pg.evaluate('window.BP.G.mode'), 'errors1', pg.errors[:5])
    pg.click('[data-action="goto-deploy"]'); shot('v10_deploy', 1400)
    print('mode', pg.evaluate('window.BP.G.mode'), 'errors2', pg.errors[:5])
    pg.click('[data-action="launch-mission"]'); shot('v10_play', 2200)
    print('mode', pg.evaluate('window.BP.G.mode'), 'errs3', pg.errors[:5])
    print('loaded', pg.evaluate('window.BP.G.ready'))
    # tactical
    pg.evaluate('window.__BP.qaOpenTactical()'); shot('v10_tac', 900)
    print('mode2', pg.evaluate('window.BP.G.mode'), 'errs4', pg.errors[:5])
    print('tacDOM', pg.evaluate('document.querySelectorAll(".tac-ally").length'))
    pg.click('[data-action="tac-fire-select"][data-kind="arty"]')
    pg.wait_for_timeout(300)
    pg.click('#tacGo'); pg.wait_for_timeout(700)
    print('joint0', json.dumps(pg.evaluate('window.__BP.qaJointState()'), ensure_ascii=False))
    shot('v10_tac_strike', 1200)
    pg.click('[data-action="close-tactical"]'); pg.wait_for_timeout(700)
    print('mode3', pg.evaluate('window.BP.G.mode'), 'joint1', json.dumps(pg.evaluate('window.__BP.qaJointState()'), ensure_ascii=False))
    print('errors final', pg.errors[:10])
