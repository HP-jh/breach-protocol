import sys
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
S=ROOT+'/screenshots'
L='file://'+ROOT+'/BREACH_PROTOCOL.html'
for lang in ['fr','de','ja','en']:
    with open_page(L+f'?lang={lang}', width=1600, height=900) as pg:
        pg.wait_for_timeout(2600)
        lines=pg.evaluate("document.body.innerText.split('\\n')")
        print(lang, '| menu lines sample:', [l[:100] for l in lines if ('commandez' in l or 'führen' in l or '指揮' in l)][:2], flush=True)
        pg.screenshot(path=f'{S}/v14_{lang}_01_menu.png')
        print(lang, 'errors', pg.errors[:2], flush=True)
with open_page(L+'?lang=de', width=1600, height=900) as pg:
    pg.wait_for_timeout(2500)
    pg.evaluate("document.querySelector('[data-action=\"open-settings\"]') && document.querySelector('[data-action=\"open-settings\"]').click()")
    pg.wait_for_timeout(500)
    pg.screenshot(path=f'{S}/v14_de_02_settings.png')
    print('de settings ok', pg.errors[:2], flush=True)
