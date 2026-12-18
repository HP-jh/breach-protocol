import sys, os, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page

ROOT = '/home/user/Doubao/chats/38460664062780162'
S = ROOT + '/screenshots'
L = 'file://' + ROOT + '/BREACH_PROTOCOL.html'

# 只在简体中文里常见、日文里不使用的字，用来判断 ja 模式下是否还残留中文源串
CN_ONLY = '的了们这说时么为对会来样从击战敌响应进还让给并没动队医卫标导弹枪车舰飞陆毁灭层据点军弹药舰护侦察组织务师级储备输连线态势汇报联络袭击确认'

CHECK_JS = """(cn) => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
  let nd;
  while ((nd = w.nextNode())) {
    const p = nd.parentNode;
    if (p && /^(SCRIPT|STYLE|NOSCRIPT|CODE)$/.test(p.tagName)) continue;
    const v = (nd.nodeValue || '').trim();
    if (!v) continue;
    const el = p && p.nodeType === 1 ? p : null;
    if (el && el.closest && el.closest('#bpLangChip')) continue;
    for (const ch of v) { if (cn.indexOf(ch) >= 0) { out.push(v.slice(0, 70)); break; } }
    if (out.length >= 25) break;
  }
  return out;
}"""

report = {}
with open_page(L + '?lang=zh', width=1600, height=900) as pg:
    pg.wait_for_timeout(2600)
    pg.screenshot(path=f'{S}/v14_zh_01_menu.png')
    chip = pg.evaluate("Array.from(document.querySelectorAll('#bpLangChip button')).map(b=>b.textContent)")
    print('zh chip', chip, 'lang', pg.evaluate('document.documentElement.lang'), flush=True)
    # 点击 日本語 按钮 -> 页面应跳到 ?lang=ja 并渲染
    try:
        pg.click('#bpLangChip button[data-lang="ja"]')
        pg.wait_for_timeout(3000)
    except Exception as e:
        print('click ja err', e, flush=True)
    print('after click', pg.evaluate("({lang:BP_I18N&&BP_I18N.lang, url:location.search, htmlLang:document.documentElement.lang})"), flush=True)
    pg.screenshot(path=f'{S}/v14_ja_01_menu_click.png')
    report['chip_click_ja'] = pg.evaluate("BP_I18N.lang")
    print('zh->ja errors', pg.errors[:3], flush=True)

for lang in ['en', 'fr', 'de', 'ja']:
    with open_page(L + f'?lang={lang}', width=1600, height=900) as pg:
        pg.wait_for_timeout(2800)
        info = pg.evaluate("({lang:BP_I18N&&BP_I18N.lang, htmlLang:document.documentElement.lang, dict:BP_I18N&&BP_I18N.dictSize(), title:document.title, chip:Array.from(document.querySelectorAll('#bpLangChip button')).map(b=>b.textContent+':'+b.className)})")
        print(lang, 'menu info', info, flush=True)
        pg.screenshot(path=f'{S}/v14_{lang}_01_menu.png')
        miss = pg.evaluate(CHECK_JS, CN_ONLY)
        print(lang, 'menu leftover', len(miss), miss[:8], flush=True)
        r = {'info': info, 'menu_leftover': miss}
        if lang == 'ja':
            r['ja_missing_helper'] = pg.evaluate("BP_I18N.missing(12)")
        # 设置页
        pg.evaluate("document.querySelector('[data-action=\"open-settings\"]') && document.querySelector('[data-action=\"open-settings\"]').click()")
        pg.wait_for_timeout(450)
        pg.screenshot(path=f'{S}/v14_{lang}_02_settings.png')
        r['settings_leftover'] = pg.evaluate(CHECK_JS, CN_ONLY)
        pg.evaluate("document.querySelector('[data-action=\"close-settings\"]') && document.querySelector('[data-action=\"close-settings\"]').click()")
        pg.wait_for_timeout(300)
        # 进入任务
        st = pg.evaluate("__BP.qaStart('silent',0,{lockBypass:true})")
        pg.wait_for_timeout(1200)
        pg.evaluate("(__BP.qaStep(0.6), __BP.qaStep(0.6), __BP.qaStep(0.6))")
        pg.wait_for_timeout(500)
        pg.screenshot(path=f'{S}/v14_{lang}_03_hud.png')
        r['hud_leftover'] = pg.evaluate(CHECK_JS, CN_ONLY)
        print(lang, 'start', st, 'hud leftover', len(r['hud_leftover']), r['hud_leftover'][:8], flush=True)
        # 决策卡
        pg.evaluate("(__BP.G.player.hp=96, __BP.G.player.updateInjury&&__BP.G.player.updateInjury(), __BP.qaTriggerDecision('wounded'))")
        pg.wait_for_timeout(700)
        pg.screenshot(path=f'{S}/v14_{lang}_04_decision.png')
        r['decision_leftover'] = pg.evaluate(CHECK_JS, CN_ONLY)
        r['decision_title'] = pg.evaluate("(document.querySelector('#decisionCard .dc-title')||{}).textContent||''")
        r['decision_opts'] = pg.evaluate("Array.from(document.querySelectorAll('#decisionCard .dc-opt')).map(e=>e.textContent.trim().slice(0,90))")
        print(lang, 'decision title:', r['decision_title'], '| opts', len(r['decision_opts']), '| leftover', len(r['decision_leftover']), r['decision_leftover'][:8], flush=True)
        for o in r['decision_opts'][:4]:
            print('   opt:', o, flush=True)
        # 指挥轮盘 / 指令面板
        try:
            pg.evaluate("__BP.qaDecide(1)")
            pg.wait_for_timeout(300)
        except Exception as e:
            print('decide err', e, flush=True)
        pg.evaluate("(__BP.qaKey('KeyX',true), __BP.qaKey('KeyX',false), __BP.qaStep(0.2))")
        pg.wait_for_timeout(500)
        pg.screenshot(path=f'{S}/v14_{lang}_05_command.png')
        r['command_leftover'] = pg.evaluate(CHECK_JS, CN_ONLY)
        print(lang, 'command leftover', len(r['command_leftover']), r['command_leftover'][:8], flush=True)
        r['errors'] = pg.errors[:5]
        print(lang, 'errors', r['errors'], flush=True)
        report[lang] = r

with open(ROOT + '/qa/i18n_v14_report.json', 'w', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=1)
print('DONE')