import sys, json, os
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(2500)
    print('booted', pg.evaluate('window.__BP && window.__BP.booted'))
    print('errors', pg.errors[:10])
    print('viewport', pg.evaluate('({w:innerWidth,h:innerHeight,sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight})'))
    pg.screenshot(path=ROOT + '/qa/v10_menu.png')
