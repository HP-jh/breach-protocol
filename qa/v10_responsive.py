import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
def audit(pg, tag):
    return pg.evaluate('''() => { const out=[]; for (const sel of ['.jt-menu','.jt-right','.jt-opcard','.jt-ticker','.hub-situation','.hub-main','.intel-hero.dual','.deploy-shell','.tac-shell','.tac-side','.tac-map-wrap']) { const el=document.querySelector(sel); if(!el) continue; const r=el.getBoundingClientRect(); out.push([sel, Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom), el.scrollHeight>el.clientHeight+2 ? 'VSCROLL' : '']); } return out; }''')
for (w,h) in [(1920,1080),(1366,768)]:
    with open_page(ROOT + '/BREACH_PROTOCOL.html', width=w, height=h) as pg:
        pg.wait_for_timeout(1500)
        print('==', w, h, 'menu'); print(audit(pg, 'menu')); pthread=None
        pg.screenshot(path=f'{ROOT}/qa/v10_menu_{w}.png')
        pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(900)
        print('hub'); print(audit(pg, 'hub'))
        pg.screenshot(path=f'{ROOT}/qa/v10_hub_{w}.png')
        pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(700)
        print('deploy'); print(audit(pg, 'deploy'))
        pg.screenshot(path=f'{ROOT}/qa/v10_deploy_{w}.png')
        pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1400)
        pg.evaluate('window.__BP.qaOpenTactical()'); pg.wait_for_timeout(600)
        print('tac'); print(audit(pg, 'tac'))
        pg.screenshot(path=f'{ROOT}/qa/v10_tac_{w}.png')
        print('errors', pg.errors[:5])
