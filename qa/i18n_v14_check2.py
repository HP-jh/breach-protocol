import sys
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
S=ROOT+'/screenshots'
L='file://'+ROOT+'/BREACH_PROTOCOL.html'
for lang in ['fr','de']:
    with open_page(L+f'?lang={lang}', width=1600, height=900) as pg:
        pg.wait_for_timeout(2600)
        txt=pg.evaluate("document.body.innerText")
        bad=[l for l in txt.split('\n') if ' -hommes' in l or ' -Mann' in l or '  ' in l.strip()[:0]]
        print(lang,'bad-spacing lines:',len(bad), [l[:80] for l in bad[:3]], flush=True)
        print(lang,'sample:', [l for l in txt.split('\n') if 'hommes' in l or 'Mann' in l][:3], flush=True)
        pg.screenshot(path=f'{S}/v14_{lang}_01_menu.png')
        print(lang,'errors',pg.errors[:2], flush=True)
# 默认 zh 无参数打开：应是中文，点击 EN -> 跳转后变英文，再刷新无参数仍保留 EN
with open_page(L, width=1400, height=800) as pg:
    pg.wait_for_timeout(2500)
    print('default:', pg.evaluate("({lang:BP_I18N.lang,title:document.title})"), flush=True)
    pg.click('#bpLangChip button[data-lang="en"]'); pg.wait_for_timeout(2500)
    print('after EN click:', pg.evaluate("({lang:BP_I18N.lang,url:location.search})"), flush=True)
    pg.goto(L); pg.wait_for_timeout(2500)
    print('reload no query:', pg.evaluate("({lang:BP_I18N.lang})"), flush=True)
    pg.click('#bpLangChip button[data-lang="zh"]'); pg.wait_for_timeout(2500)
    print('back zh:', pg.evaluate("({lang:BP_I18N.lang,url:location.search})"), flush=True)
    print('zh errors', pg.errors[:3], flush=True)
with open_page(L+'?lang=en', width=1600, height=900) as pg:
    pg.wait_for_timeout(2600)
    pg.screenshot(path=f'{S}/v14_en_01_menu.png')
    print('en screenshot refreshed', flush=True)
