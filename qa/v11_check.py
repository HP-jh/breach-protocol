import sys, json, os
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
SHOTS = ROOT + '/screenshots'
os.makedirs(SHOTS, exist_ok=True)
out = []
def log(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); out.append(s)

with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1800)
    log('[1] booted', pg.evaluate('window.__BP.booted'), 'errors', len(pg.errors), 'version', pg.evaluate('window.BP.VERSION'))
    pg.screenshot(path=SHOTS + '/v11_01_menu_command_center.png')
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(700)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(600)
    log('[2] deploy', pg.evaluate('({slots:document.querySelectorAll(".d-slot").length, persona:!!document.querySelector(".persona-card"), title:document.querySelector(".persona-card .pc-head b")?.textContent, tag:document.querySelector(".pc-tag")?.textContent, trait:document.querySelector(".pc-trait b")?.textContent, slotsTxt:[...document.querySelectorAll(".d-slot .ds-tx em")].map(e=>e.textContent)})'))
    pg.screenshot(path=SHOTS + '/v11_02_deploy_personas.png')
    # test selecting another slot shows its persona
    pg.click('[data-action="select-slot"][data-slot="4"]'); pg.wait_for_timeout(350)
    log('[3] deploy slot4', pg.evaluate('({title:document.querySelector(".persona-card .pc-head b")?.textContent, tag:document.querySelector(".pc-tag")?.textContent, trait:document.querySelector(".pc-trait b")?.textContent})'))
    pg.screenshot(path=SHOTS + '/v11_03_deploy_drone_dossier.png')
    pg.click('[data-action="select-slot"][data-slot="0"]'); pg.wait_for_timeout(350)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1600)
    pg.evaluate('window.BP.G.runTime += 4'); pg.wait_for_timeout(500)
    log('[4] play leader', pg.evaluate('({mode:window.BP.G.mode, cp:window.BP.G.player.cp, maxCp:window.BP.G.player.maxCp, allies:window.BP.G.allies.length, personas:window.BP.G.allies.filter(a=>a.persona).length, doctrine:window.BP.G.squadDoctrine, directive:window.BP.G.hqDirective && window.BP.G.hqDirective.title, hqVisible:!document.getElementById("hqDirective").classList.contains("hidden")})'))
    pg.screenshot(path=SHOTS + '/v11_04_combat_hud_frago.png')
    # open command wheel
    pg.evaluate('window.__BP.qaOpenCommand()'); pg.wait_for_timeout(500)
    cmdinfo = pg.evaluate('''(() => {
      const rects = [...document.querySelectorAll('.wheel-btn')].map(b => { const r=b.getBoundingClientRect(); return {t:b.querySelector('b')?.childNodes[0]?.textContent?.trim()||b.textContent.trim(), x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height)}; });
      let overlap=0; for(let i=0;i<rects.length;i++) for(let j=i+1;j<rects.length;j++){ const a=rects[i],b=rects[j]; if(a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y) overlap++; }
      return { mode: BP.G.mode, wheel: rects.length, overlap, docRows: document.querySelectorAll('.cmd-side .doc-group').length, docBtns: document.querySelectorAll('.cmd-side .doc-btn').length, combos: document.querySelectorAll('.combo-btn').length, chainChips: document.querySelectorAll('.chain-chip').length, feedRows: document.querySelectorAll('.sf-row').length, directive:!!document.querySelector('.cmd-directive'), side:!!document.querySelector('.cmd-side'), wheelRect: (()=>{const r=document.querySelector('.wheel-wrap').getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}})() };
    })()''')
    log('[5] command wheel', cmdinfo)
    pg.screenshot(path=SHOTS + '/v11_05_command_wheel_leader.png')
    # doctrine change
    pg.click('[data-action="set-doctrine"][data-key="roe"][data-val="steady"]'); pg.wait_for_timeout(200)
    pg.click('[data-action="set-doctrine"][data-key="formation"][data-val="line"]'); pg.wait_for_timeout(200)
    pg.click('[data-action="set-doctrine"][data-key="posture"][data-val="assault"]'); pg.wait_for_timeout(250)
    log('[6] doctrine', pg.evaluate('window.BP.G.squadDoctrine'), 'changes', pg.evaluate('window.BP.G.squadStats.doctrineChanges'))
    # combo blitz
    cp0 = pg.evaluate('window.BP.G.player.cp')
    pg.click('[data-action="use-combo"][data-combo="blitz"]'); pg.wait_for_timeout(350)
    log('[7] combo blitz', pg.evaluate('({cpBefore:%d, cpAfter:window.BP.G.player.cp, buff:window.BP.G.allies.filter(a=>a.buffT>0).length, cd:window.BP.G.squadComboCd.blitz, combos:window.BP.G.squadStats.combos})' % cp0))
    pg.screenshot(path=SHOTS + '/v11_06_command_wheel_doctrine.png')
    # flank order
    pg.click('[data-action="command-issue"][data-cmd="flank"]'); pg.wait_for_timeout(350)
    log('[8] flank', pg.evaluate('({mode:window.BP.G.mode, cmd:window.BP.G.command, roles:window.BP.G.squadTactics.roles, feed:window.BP.G.squadFeed.length, lastFeed:window.BP.G.squadFeed.slice(-2)})'))
    # recon via X + 8
    pg.evaluate('window.__BP.qaOpenCommand()'); pg.wait_for_timeout(350)
    pg.keyboard.press('8'); pg.wait_for_timeout(400)
    log('[9] recon', pg.evaluate('({mode:window.BP.G.mode, cmd:window.BP.G.command, reconT:window.BP.G.reconT, reconMesh:!!window.BP.Director.reconMesh, radio:document.getElementById("radio")?.innerText?.slice(0,80)})'))
    # FRAGO completion
    pg.evaluate('window.BP.G.player.cp = Math.min(window.BP.G.player.maxCp, 2); window.BP.G.hqDirective.target = 1; window.BP.G.squadStats.suppressBursts = 50; window.BP.G.stats.allyKills = 50; window.BP.G.stats.ordersCompleted = 50; window.BP.G.squadStats.uavSorties = 50; window.BP.G.squadStats.atRockets = 50;')
    pg.evaluate('window.BP.G.runTime += 2'); pg.wait_for_timeout(300)
    pg.evaluate('window.BP.Director.updateHqDirective(0.5)')
    log('[10] frago', pg.evaluate('({done:window.BP.G.hqDirective.done, count:window.BP.G.hqDirectiveCount, cp:window.BP.G.player.cp, compliance:window.BP.G.compliance})'))
    # tactical console
    pg.evaluate('window.__BP.qaOpenTactical()'); pg.wait_for_timeout(600)
    log('[11] tactical', pg.evaluate('({mode:window.BP.G.mode, orders:document.querySelectorAll(".tac-order-btn").length, docBtns:document.querySelectorAll(".tac-doc-btn").length, combos:document.querySelectorAll("#tacOrders .combo-btn").length, roster:document.querySelectorAll(".tac-ally").length, traits:document.querySelectorAll(".ta-trait").length, directive:!!document.querySelector("#tacOrders .cmd-directive"), feed:!!document.querySelector("#tacOrders .tac-feed")})'))
    pg.screenshot(path=SHOTS + '/v11_07_tactical_console_chain.png')
    pg.click('[data-action="tac-order"][data-cmd="recon"]'); pg.wait_for_timeout(350)
    log('[12] tac recon', pg.evaluate('({cmd:window.BP.G.command, reconT:window.BP.G.reconT})'))
    pg.click('[data-action="set-doctrine"][data-key="posture"][data-val="defensive"]'); pg.wait_for_timeout(250)
    log('[13] tac doctrine', pg.evaluate('window.BP.G.squadDoctrine.posture'))
    pg.click('[data-action="close-tactical"]'); pg.wait_for_timeout(300)
    log('[14] errors final', len(pg.errors), 'dbg', pg.evaluate('window.__BP.errors.length'), 'fps', pg.evaluate('Math.round(window.BP.G.fpsAvg||0)'))

# 1366x768 command layout check
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1366, height=768) as pg:
    pg.wait_for_timeout(1500)
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(450)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(450)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1400)
    pg.evaluate('window.BP.G.player.cp = 5; window.__BP.qaOpenCommand()'); pg.wait_for_timeout(450)
    log('[15] 1366x768 layout', pg.evaluate('''(() => { const r=[...document.querySelectorAll('.wheel-btn')].map(b=>b.getBoundingClientRect()); let ov=0; for(let i=0;i<r.length;i++) for(let j=i+1;j<r.length;j++){const a=r[i],b=r[j]; if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top) ov++;} const s=document.querySelector('.cmd-side').getBoundingClientRect(); const c=document.querySelector('.cmd-close').getBoundingClientRect(); return {ov, sideW:Math.round(s.width), sideH:Math.round(s.height), sideVisible:s.height>120, closeBottom:Math.round(c.bottom), vh:innerHeight, overlayScroll:document.querySelector('.cmd-shell').scrollHeight, shellH:Math.round(document.querySelector('.cmd-shell').getBoundingClientRect().height)}; })()'''))
    pg.screenshot(path=SHOTS + '/v11_08_command_wheel_1366x768.png')
    log('[16] 1366 errors', len(pg.errors))

# member mode (slot 4 drone operator)
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1400)
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(450)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(450)
    pg.click('[data-action="select-slot"][data-slot="4"]'); pg.wait_for_timeout(350)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1500)
    pg.evaluate('window.BP.G.runTime += 4'); pg.wait_for_timeout(400)
    pg.evaluate('window.__BP.qaOpenCommand()'); pg.wait_for_timeout(450)
    log('[17] member order panel', pg.evaluate('({mode:window.BP.G.mode, panel:!!document.querySelector(".order-shell"), personaLine:document.querySelector(".oc-persona")?.innerText?.slice(0,110), chain:document.querySelector(".ord-chain")?.innerText?.replace(/\\s+/g," ").slice(0,120), feed:!!document.querySelector(".squad-feed")})'))
    pg.screenshot(path=SHOTS + '/v11_09_member_orders_persona.png')
    pg.evaluate('window.__BP.qaCloseTransient && window.__BP.qaCloseTransient("command"); if(window.BP.G.mode==="command"){document.querySelector("[data-action=close-command]").click();}')
    pg.wait_for_timeout(350)
    pg.evaluate('window.__BP.qaOpenTactical()'); pg.wait_for_timeout(500)
    log('[18] member tactical', pg.evaluate('({ro:document.querySelector(".tac-order-ro")?.innerText?.replace(/\\s+/g," ").slice(0,90), docButtons:document.querySelectorAll("#tacOrders .tac-doc-btn").length, directive:!!document.querySelector("#tacOrders .cmd-directive"), traitCount:document.querySelectorAll(".ta-trait").length, orderPanel:!document.querySelector(".tac-order-grid")})'))
    pg.screenshot(path=SHOTS + '/v11_10_member_tactical.png')
    log('[19] member errors', len(pg.errors))

outpath = SHOTS + '/../qa/v11_final_qa.txt'
open(outpath, 'w').write('\n'.join(out) + '\n')
print('QA saved', outpath)
