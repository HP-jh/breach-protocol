import sys, os, time
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page

ROOT = '/home/user/Doubao/chats/38460664062780162'
S = ROOT + '/screenshots'

with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=900) as pg:
    pg.wait_for_timeout(2600)
    pg.screenshot(path=f'{S}/v12_01_menu.png')
    print('menu', pg.evaluate('({v:BP.VERSION,errs:__BP.errors.length})'), flush=True)
    # settings → controls tab (难度下拉 + 卧倒键位)
    pg.evaluate("document.querySelector('[data-action=\"open-settings\"]') && document.querySelector('[data-action=\"open-settings\"]').click()")
    pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('[data-tab=\"controls\"]') && document.querySelector('[data-tab=\"controls\"]').click()")
    pg.wait_for_timeout(350)
    pg.screenshot(path=f'{S}/v12_02_settings_controls.png')
    pg.evaluate("document.querySelector('[data-action=\"close-settings\"]') && document.querySelector('[data-action=\"close-settings\"]').click()")
    pg.wait_for_timeout(300)
    # 进任务：卧倒 + 伤情
    print('start', pg.evaluate("__BP.qaStart('silent',0,{lockBypass:true})"), flush=True)
    pg.wait_for_timeout(700)
    pg.evaluate("(__BP.qaKey('KeyB',true), __BP.qaStep(0.5), __BP.qaKey('KeyB',false), __BP.G.player.hp=36, __BP.G.player.updateInjury(), __BP.qaStep(0.4))")
    pg.screenshot(path=f'{S}/v12_04_prone_injury.png')
    print('prone', pg.evaluate("({prone:__BP.G.player.prone, injury:__BP.G.player.injury, hud:document.getElementById('hudInjury').textContent, stance:document.getElementById('hudStance').textContent})"), flush=True)
    # 决策卡
    pg.evaluate("(__BP.G.player.hp=96, __BP.G.player.updateInjury(), __BP.qaTriggerDecision('wounded'))")
    pg.wait_for_timeout(400)
    pg.screenshot(path=f'{S}/v12_03_decision_card.png')
    print('card', pg.evaluate("({t:BP.Decisions.current&&BP.Decisions.current.title, opts:document.querySelectorAll('#decisionCard .dc-opt').length})"), flush=True)
    # 选择放弃，展示威信/复仇率变化
    print('abandon', pg.evaluate("__BP.qaDecide(2)"), flush=True)
    pg.wait_for_timeout(300)
    print('after', pg.evaluate("({auth:__BP.G.authority, grudge:__BP.qaDecisionState().allyStates.map(a=>a.grudge)})"), flush=True)
    pg.screenshot(path=f'{S}/v12_05_abandon_effect.png')
    print('errs', pg.errors[:3], flush=True)