import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
res={}
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1500)
    pg.evaluate("(() => { const pr=BP.G.save.progress; pr.completed={silent:true,harbor:true,blackout:true}; pr.squadSize=10; pr.playerSlot=0; BP.setSquadSize(10); BP.setPlayerSlot(0); return __BP.qaStart('silent',0,{lockBypass:true}); })()")
    pg.wait_for_timeout(350)
    pg.evaluate("BP.G.player.cp=7; BP.G.player.maxHp=9999; BP.G.player.hp=9999; BP.G.player.armor=200; BP.G.player.xp=99999")
    # freeze existing enemies far away? remove hostile interference on harbor test
    pg.evaluate("for (const e of BP.G.enemies) { e.alive=false; e.deathT=99; }")
    # smoke
    pg.evaluate("BP.G.command='advance'; BP.G.teamOrders={}; for (const a of BP.G.allies) a.teamOrder=null;")
    r={}
    r['cp0']=pg.evaluate("BP.G.player.cp")
    r['smoke_before']=pg.evaluate("BP.G.smokes.length")
    r['smoke_ok']=pg.evaluate("BP.Director.issueCommand('smoke')")
    r['smoke_after']=pg.evaluate("({n:BP.G.smokes.length, cp:BP.G.player.cp, cd:+BP.Director?0:0, cd2:+(BP.G.commandCd.smoke||0).toFixed(1)})") if False else pg.evaluate("({n:BP.G.smokes.length, cp:BP.G.player.cp, cd:+(BP.G.commandCd.smoke||0).toFixed(1)})")
    r['smoke_again']=pg.evaluate("({ok:BP.Director.issueCommand('smoke'), cp:BP.G.player.cp})")
    # fortify
    pg.evaluate("BP.G.commandCd.smoke=0; BP.G.player.cp=7;")
    r['fortify']=pg.evaluate("""(() => { const a=BP.G.allies.find(x=>x.alive&&!x.downed); const before={arm:a.armor, hp:a.hp}; const ok=BP.Director.issueCommand('fortify'); const after={arm:a.armor, hp:a.hp}; a.takeDamage(20, BP.G.player.pos); const hpLoss=after.hp-a.hp; return {ok, fortifyT:+(BP.G.fortifyT||0).toFixed(2), cmd:BP.G.command, cmdNow:a.teamOrder||BP.G.command, before, after, hpLoss:+hpLoss.toFixed(1)}; })()""")
    # decap
    pg.evaluate("BP.G.player.cp=7; BP.G.decapT=0;")
    r['decap']=pg.evaluate("""(() => { const p=BP.G.player; const e=BP.Director.spawnEnemy('warlord', p.pos.x - Math.sin(p.yaw)*24, p.pos.z - Math.cos(p.yaw)*24, {alerted:true}); const ok=BP.Director.issueCommand('decap'); return {ok, target:G_target(), cp:p.cp, decapT:+(BP.G.decapT||0).toFixed(2), focus:BP.G.focusTarget&&BP.G.focusTarget.displayName, cmd:BP.G.command, enemyHp:e?e.hp:null}; function G_target(){return BP.G.decapTarget ? BP.G.decapTarget.displayName : null;} })()""")
    # ambush
    pg.evaluate("BP.G.player.cp=7; BP.G.decapT=0; BP.G.decapTarget=null;")
    r['ambush']=pg.evaluate("""(() => { const p=BP.G.player; const e=BP.Director.spawnEnemy('rifleman', p.pos.x - Math.sin(p.yaw)*13, p.pos.z - Math.cos(p.yaw)*13, {alerted:true}); const ok=BP.Director.issueCommand('ambush'); const st0={armed:!!(BP.G.ambush&&BP.G.ambush.armed), triggered:BP.G.ambush&&BP.G.ambush.triggered, wait:BP.G.allies.filter(a=>a.ambushWait).length, cmd:BP.G.command, cp:p.cp}; __BP.qaStep(0.25); const st1={triggered:BP.G.ambush&&BP.G.ambush.triggered, t:BP.G.ambush?+(BP.G.ambush.t).toFixed(2):0, cmd:BP.G.command, wait:BP.G.allies.filter(a=>a.ambushWait).length, ambT:BP.G.allies.map(a=>+(a.ambushDamageT||0).toFixed(1)).filter(x=>x>0).length, focus:BP.G.focusTarget?BP.G.focusTarget.displayName:null}; return {ok, st0, st1, enemy:e?e.displayName:null}; })()""")
    # team orders
    pg.evaluate("BP.G.player.cp=7; for (const k in BP.G.commandCd) BP.G.commandCd[k]=0;")
    r['teams']=pg.evaluate("""(() => { const D=BP.Director; const before=(BP.G.allies.filter(a=>a.team===0).map(a=>a.teamOrder)); const okR=D.issueTeamCommand(0,'regroup'); const afterR=BP.G.allies.filter(a=>a.team===0).map(a=>a.teamOrder); const okS=D.issueTeamCommand(0,'scout'); const afterS=BP.G.allies.filter(a=>a.team===0).map(a=>a.teamOrder); BP.SquadTactics.update(0.12); return {okR, afterR, okS, afterS, teamOrders:BP.G.teamOrders, defs:BP.TEAM_ORDERS.map(x=>x.id), roles:BP.SquadTactics.roles}; })()""")
    # command overlay UI
    pg.evaluate("BP.Director.issueCommand('advance'); __BP.qaStep(0.05);")
    pg.evaluate("BP.openCommandWheel()")
    pg.wait_for_timeout(300)
    r['ui']=pg.evaluate("""(() => { const btns=[...document.querySelectorAll('.wheel-btn')]; const rects=btns.map(b=>{const r=b.getBoundingClientRect(); return {id:b.dataset.cmd, x:Math.round(r.left), y:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height)};}); let overlaps=[]; for(let i=0;i<rects.length;i++) for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j]; if(a.x < b.x+b.w-1 && a.x+a.w-1 > b.x && a.y < b.y+b.h-1 && a.y+a.h-1 > b.y) overlaps.push(a.id+'/'+b.id);} const side=document.querySelector('.cmd-side'); return {count:btns.length, labels:btns.map(b=>b.dataset.cmd+':'+b.querySelector('b').innerText.replace(/\\n/g,' ')), overlaps, rects, teamBtns:document.querySelectorAll('[data-action=\"team-order\"]').length, note:document.querySelector('.doc-groups .combo-note')?.innerText, shell:document.querySelector('.cmd-shell')?.getBoundingClientRect().toJSON(), wheel:document.querySelector('.wheel-wrap')?.getBoundingClientRect().toJSON()}; })()""")
    try: pg.screenshot(path=ROOT+'/screenshots/v17_probe_cmd.png')
    except Exception as e: r['shot_err']=str(e)
    r['errs']=pg.evaluate("__BP.errors.slice(-4)")
    res['cmd']=r
    # outer land predicate recheck after fix
    pg.evaluate("__BP.qaStart('harbor',0,{lockBypass:true})"); pg.wait_for_timeout(300)
    pg.evaluate("BP.G.player.hp=9999; BP.G.player.maxHp=9999;")
    res['outer']={}
    for oid in ['northwatch','eastgate','tempest','southsand','westreef']:
        res['outer'][oid]=pg.evaluate("""(oid)=>{ const oi=BP.OUTER_ISLANDS.find(o=>o.id===oid); const tp=__BP.qaTeleport(oi.x,oi.z); return {tp, onLand:BP.onLand(oi.x,oi.z), landOn:BP.onLand(oi.landing.x,oi.landing.z), h:+BP.outerGroundH(oi.x,oi.z).toFixed(2), insideHarborLand:BP.onLand(0,0), waterLand:BP.onLand(150,150), chunks:BP.WorldChunks.stats()}; }""", oid)
    pg.wait_for_timeout(200)
print(json.dumps(res, ensure_ascii=False, indent=1))
