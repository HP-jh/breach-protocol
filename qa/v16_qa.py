import sys, os, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page

ROOT = '/home/user/Doubao/chats/38460664062780162'
S = ROOT + '/screenshots'
L = 'file://' + ROOT + '/BREACH_PROTOCOL.html?lang=zh'
report = {}

def log(*a): print(*a, flush=True)

with open_page(L, width=1600, height=900) as pg:
    pg.wait_for_timeout(2600)
    log('boot', pg.evaluate("({v:BP.VERSION,errs:__BP.errors.length,sizes:BP.SQUAD_SIZES,positions:BP.SQUAD_POSITIONS.length,plans:(BP.PLANS||[]).length,teamOrders:(BP.TEAM_ORDERS||[]).length,combos:(BP.COMBOS||[]).length})"))

    # 1) 部署页：编制循环 10 → 14 → 18 → 10，18 人档案 18 张卡
    pg.evaluate("document.querySelector('[data-action=\"goto-deploy\"]')?.click()")
    pg.wait_for_timeout(1200)
    log('deploy10', pg.evaluate("({cards:document.querySelectorAll('.d-slot').length, toggle:document.querySelector('[data-action=\"toggle-squad\"] b')?.textContent.trim(), head:document.querySelector('.deploy-card .dc-head b')?.textContent})"))
    pg.evaluate("document.querySelector('[data-action=\"toggle-squad\"]')?.click()")
    pg.wait_for_timeout(350)
    log('deploy14', pg.evaluate("({cards:document.querySelectorAll('.d-slot').length, size:BP.G.save.progress.squadSize, toggle:document.querySelector('[data-action=\"toggle-squad\"] b')?.textContent.trim()})"))
    pg.evaluate("document.querySelector('[data-action=\"toggle-squad\"]')?.click()")
    pg.wait_for_timeout(450)
    log('deploy18', pg.evaluate("({cards:document.querySelectorAll('.d-slot').length, size:BP.G.save.progress.squadSize, head:document.querySelector('.deploy-card .dc-head b')?.textContent, reserve:document.querySelectorAll('.d-slot .grade-pill').length})"))
    pg.screenshot(path=f'{S}/v16_01_deploy_18_squad_zh.png')

    # 2) 18 人战斗群进入任务（玩家为队长）
    log('setSlot', pg.evaluate("(BP.setPlayerSlot(0), BP.setSquadSize(18), 'ok')"))
    log('start18', pg.evaluate("__BP.qaStart('silent',0,{lockBypass:true})"))
    pg.wait_for_timeout(900)
    log('squad18', pg.evaluate("""(()=>{const G=__BP.G; const cnt=[0,1,2,3].map(t=>G.allies.filter(a=>a.team===t).length); const names=G.allies.map(a=>a.callsign||a.name); return {allies:G.allies.length,teams:cnt,hasReserve:names.includes('铸铁')&&names.includes('黑曜'),leader:!!G.playerIsLeader,cp:G.player.cp,maxCp:G.player.maxCp,size:G.allies.length+1,plan:G.squadPlan,aiLeader:!!G.aiLeader};})()"""))
    pg.evaluate("__BP.qaStep(1.0)")
    log('formation', pg.evaluate("""(()=>{const sq=__BP.G.squadTactics; const n=__BP.G.allies.length; return {targets:(sq.formationTargets||[]).length, n, allHave:__BP.G.allies.every(a=>sq.formationTargets&&sq.formationTargets[a.index]), sample:sq.formationTargets?[+sq.formationTargets[10].x.toFixed(1),+sq.formationTargets[16].z.toFixed(1)]:null};})()"""))

    # 3) 班组指令：C 组包抄 / B 组固守
    log('teamOrderC', pg.evaluate("(()=>{const G=__BP.G,p=G.player; p.cp=7; const ok=BP.Director.issueTeamCommand(2,'flank'); return {ok,cp:p.cp,t2:G.teamOrders[2],orders:G.allies.filter(a=>a.team===2).map(a=>a.teamOrder),counter:G.squadStats.teamOrders};})()"))
    log('teamOrderB', pg.evaluate("(()=>{const G=__BP.G,p=G.player; const ok=BP.Director.issueTeamCommand(1,'hold'); return {ok,cp:p.cp,t1:G.teamOrders[1],bHold:G.allies.filter(a=>a.team===1).every(a=>a.teamOrder==='hold')};})()"))
    pg.evaluate("__BP.qaStep(1.6)")
    log('teamStatePeacetime', pg.evaluate("(()=>{const G=__BP.G; return {cRoles:G.allies.filter(a=>a.team===2).map(a=>a.squadRole), states:G.allies.filter(a=>a.team===2).map(a=>a.displayState), b0:G.allies.find(a=>a.team===1)?.displayState};})()"))
    log('forceCombat', pg.evaluate("""(()=>{const G=__BP.G,p=G.player; const e=G.enemies.find(x=>x.alive); if(!e) return null; e.state='combat'; e.pos.set(p.pos.x+9,p.pos.y+0.05,p.pos.z+1); BP.SquadTactics.update(0.02); BP.SquadTactics.update(0.02); return {threat:!!G.squadTactics.threat, combat:G.squadTactics.combat, roles:G.squadTactics.roles, cRoles:G.allies.filter(a=>a.team===2).map(a=>G.squadTactics.roles[a.index]), bRoles:G.allies.filter(a=>a.team===1).map(a=>G.squadTactics.roles[a.index]), dRoles:G.allies.filter(a=>a.team===3).map(a=>G.squadTactics.roles[a.index]), aRoles:G.allies.filter(a=>a.team===0).map(a=>G.squadTactics.roles[a.index])};})()"""))

    # 4) 作战计划：分进合击 → 弹性防御 → 渗透斩首；校验修正与冷却
    log('planHammer', pg.evaluate("(()=>{const G=__BP.G,p=G.player; p.cp=7; G.planCd=0; const ok=BP.Director.setPlan('hammer'); return {ok,plan:G.squadPlan,cd:G.planCd,cp:p.cp,orders:G.allies.filter(a=>a.team!==99).map(a=>a.teamOrder).filter((v,i,arr)=>arr.indexOf(v)===i),counter:G.squadStats.planChanges};})()"))
    log('planCdBlock', pg.evaluate("(()=>{const ok=BP.Director.setPlan('anvil'); return {blocked:!ok,plan:__BP.G.squadPlan,cd:+__BP.G.planCd.toFixed(1)};})()"))
    log('planAnvil', pg.evaluate("(()=>{const G=__BP.G,p=G.player; G.planCd=0; p.cp=7; const ok=BP.Director.setPlan('anvil'); return {ok,plan:G.squadPlan,cmd:G.command,allHold:G.allies.every(a=>a.teamOrder===null),mods:BP.personaMods(G.allies[0]).dmgTakenMul};})()"))
    log('planGhost', pg.evaluate("(()=>{const G=__BP.G,p=G.player; G.planCd=0; p.cp=7; const ok=BP.Director.setPlan('ghost'); return {ok,plan:G.squadPlan,reconT:+G.reconT.toFixed(1),marksmanDmg:BP.personaMods(G.allies.find(a=>a.roleId==='marksman')||G.allies[0]).dmgMul};})()"))
    log('planBlitz', pg.evaluate("(()=>{const G=__BP.G,p=G.player; G.planCd=0; p.cp=7; const ok=BP.Director.setPlan('blitz'); const m=BP.personaMods(G.allies[0]); return {ok,plan:G.squadPlan,move:+m.moveMul.toFixed(3),dmg:+m.dmgMul.toFixed(3)};})()"))

    # 5) 新协同战术：蜂群突击 + 火线后送
    log('comboSwarm', pg.evaluate("""(()=>{const G=__BP.G,p=G.player; p.cp=7; G.squadComboCd={}; const before=(G.friendlyDrones||[]).length; const ok=BP.Director.useCombo('swarm'); __BP.qaStep(0.2); return {ok,cp:p.cp,drones:G.friendlyDrones.length,added:G.friendlyDrones.length-before,cd:+G.squadComboCd.swarm};})()"""))
    log('comboMedevac', pg.evaluate("""(()=>{const G=__BP.G,p=G.player; p.cp=7; G.squadComboCd={}; const a=G.allies.find(x=>x.team===2&&x.alive); a.downed=true; a.downT=10; const ok=BP.Director.useCombo('medevac'); __BP.qaStep(0.1); return {ok,downed:a.downed,hp:Math.round(a.hp),cp:p.cp};})()"""))

    # 6) 指挥面板 UI（18 人 4 班组 + 5 计划），DOM 点击班组指令
    log('openWheel', pg.evaluate("(BP.setPlayerSlot(0), BP.openCommandWheel && BP.openCommandWheel())"))
    pg.wait_for_timeout(500)
    log('wheelUI', pg.evaluate("""(()=>{const cards=document.querySelectorAll('.cmd-side-box'); const heads=[...cards].map(c=>c.querySelector('.csb-head b')?.textContent); return {mode:__BP.G.mode,heads,teamBtns:document.querySelectorAll('[data-action="team-order"]').length,planBtns:document.querySelectorAll('[data-action="set-plan"]').length,comboBtns:document.querySelectorAll('[data-action="use-combo"]').length,rosterChips:document.querySelectorAll('.cmd-roster .role-chip').length,chainChips:document.querySelectorAll('.chain-chip').length};})()"""))
    pg.screenshot(path=f'{S}/v16_02_command_panel_18_zh.png')
    log('domClickTeamD', pg.evaluate("""(()=>{const G=__BP.G,p=G.player; p.cp=7; p.cp=7; const b=document.querySelector('[data-action="team-order"][data-team="3"][data-cmd="suppress"]'); if(!b) return {found:false}; b.click(); return {found:true,t3:G.teamOrders[3],dAll:G.allies.filter(a=>a.team===3).every(a=>a.teamOrder==='suppress'),cp:p.cp};})()"""))
    pg.wait_for_timeout(350)
    log('domClickPlan', pg.evaluate("""(()=>{const G=__BP.G,p=G.player; p.cp=7; G.planCd=0; const b=document.querySelector('[data-action="set-plan"][data-plan="hammer"]'); if(!b) return {found:false}; b.click(); return {found:true,plan:G.squadPlan};})()"""))
    pg.wait_for_timeout(300)
    pg.screenshot(path=f'{S}/v16_03_command_panel_plan_applied_zh.png')
    log('closeWheel', pg.evaluate("(()=>{const b=document.querySelector('[data-action=\"close-command\"]'); if(b) b.click(); return {mode:__BP.G.mode};})()"))
    pg.wait_for_timeout(500)
    pg.evaluate("__BP.qaStep(1.2)")
    pg.screenshot(path=f'{S}/v16_04_battlefield_18_zh.png')

    # 7) 战术地图 18 人名册与计划行
    log('openTac', pg.evaluate("(()=>{const ok=BP.openTactical(); return ok;})()"))
    pg.wait_for_timeout(500)
    log('tacUI', pg.evaluate("({mode:__BP.G.mode, rosterHead:document.getElementById('tacRosterHead')?.textContent, allies:document.querySelectorAll('.tac-ally').length, planRow:document.querySelectorAll('.tac-doc-row [data-action=\"set-plan\"]').length})"))
    pg.screenshot(path=f'{S}/v16_05_tactical_map_18_zh.png')
    pg.evaluate("BP.closeTransient && BP.closeTransient('tactical')")
    pg.wait_for_timeout(250)

    # 8) 14 人加强分队（C 组 4 人，3 班组）
    log('start14', pg.evaluate("(BP.setSquadSize(14), BP.setPlayerSlot(0), __BP.qaStart('silent',0,{lockBypass:true}))"))
    pg.wait_for_timeout(500)
    log('squad14', pg.evaluate("(()=>{const G=__BP.G; return {allies:G.allies.length,teams:[0,1,2,3].map(t=>G.allies.filter(a=>a.team===t).length),maxCp:G.player.maxCp,active:BP.activeTeams(14)};})()"))
    log('teamC14', pg.evaluate("(()=>{const G=__BP.G,p=G.player; p.cp=7; const ok=BP.Director.issueTeamCommand(2,'focus'); const noD=!BP.Director.issueTeamCommand(3,'hold'); return {ok,noD,cp:p.cp,t2:G.teamOrders[2]};})()"))

    # 9) 10 人标准编制回归
    log('start10', pg.evaluate("(BP.setSquadSize(10), BP.setPlayerSlot(0), __BP.qaStart('silent',0,{lockBypass:true}))"))
    pg.wait_for_timeout(500)
    log('squad10', pg.evaluate("(()=>{const G=__BP.G; return {allies:G.allies.length,teams:[0,1,2,3].map(t=>G.allies.filter(a=>a.team===t).length),maxCp:G.player.maxCp};})()"))

    # 10) 18 人编制下选择增援槽位（C 组组长）作为玩家 → 接收 AI 总指挥命令
    log('startSlot10', pg.evaluate("(BP.setSquadSize(18), BP.setPlayerSlot(10), __BP.qaStart('silent',0,{lockBypass:true}))"))
    pg.wait_for_timeout(500)
    log('playerReserve', pg.evaluate("(()=>{const G=__BP.G; return {playerLeader:G.playerIsLeader,role:G.playerRoleLabel,callsign:G.playerSquadDef.callsign,slot:G.playerSlot,allies:G.allies.length,aiLeader:G.aiLeader?G.aiLeader.callsign:null,hasLeaderAlly:G.allies.some(a=>a.isCommander)};})()"))
    pg.evaluate("__BP.qaStep(1.0)")
    log('errs final', pg.errors[:8])
    report['errors'] = pg.errors[:8]
    report['version'] = pg.evaluate('BP.VERSION')

print(json.dumps(report, ensure_ascii=False)[:1500])