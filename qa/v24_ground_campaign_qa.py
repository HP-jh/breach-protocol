import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
L='file://'+ROOT+'/BREACH_PROTOCOL.html'
out={}; fails=[]
def chk(name, cond, val=None):
    out[name]={'ok':bool(cond)}
    if val is not None: out[name]['v']=val
    if not cond: fails.append(name)
with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1600)
    boot=pg.evaluate("({v:BP.VERSION, errs:(__BP.errors||[]).slice(-3), hasChunks:!!BP.WorldChunks, hasTactical:Array.isArray(BP.TACTICAL_ORDERS)&&BP.TACTICAL_ORDERS.length, teamOrders:BP.TEAM_ORDERS.length, bounds:BP.WORLD_BOUNDS, chunkSize:BP.CHUNK_SIZE})")
    out['boot']=boot; chk('version_0_24_0', boot['v']=='0.24.0', boot['v']); chk('no_boot_errors', len(boot['errs'])==0)
    chk('tactical_orders_4', boot['hasTactical']==4); chk('team_orders_8', boot['teamOrders']==8); chk('bounds_600x540', boot['bounds']['maxX']-boot['bounds']['minX']==600 and boot['bounds']['maxZ']-boot['bounds']['minZ']==540, boot['bounds'])
    pg.evaluate("(() => { const pr=BP.G.save.progress; pr.completed={silent:true,harbor:true,blackout:true}; pr.squadSize=10; pr.playerSlot=0; BP.setSquadSize(10); BP.setPlayerSlot(0); return __BP.qaStart('silent',0,{lockBypass:true}); })()")
    pg.wait_for_timeout(500)
    pg.evaluate("BP.G.player.cp=7; BP.G.player.maxHp=9999; BP.G.player.hp=9999; BP.G.player.armor=200; for (const e of BP.G.enemies) { e.alive=false; e.deathT=99; }")
    # --- new tactical orders ---
    r={}
    r['smoke_ok']=pg.evaluate("BP.Director.issueCommand('smoke')")
    r['smoke']=pg.evaluate("({n:BP.G.smokes.length, cp:BP.G.player.cp, cd:BP.G.commandCd.smoke})")
    r['smoke_cd_block']=pg.evaluate("BP.Director.issueCommand('smoke')")
    pg.evaluate("BP.G.commandCd.smoke=0; BP.G.player.cp=7;")
    r['fortify']=pg.evaluate("""(() => { const a=BP.G.allies.find(x=>x.alive&&!x.downed); const before=a.armor; const ok=BP.Director.issueCommand('fortify'); const arm=a.armor; const hp=a.hp; a.takeDamage(20, BP.G.player.pos); return {ok, fortifyT:BP.G.fortifyT, armDelta:arm-before, hpLoss:+(hp-a.hp).toFixed(1), cmd:BP.G.command}; })()""")
    pg.evaluate("BP.G.player.cp=7;")
    r['decap']=pg.evaluate("""(() => { const p=BP.G.player; const e=BP.Director.spawnEnemy('warlord', p.pos.x-Math.sin(p.yaw)*24, p.pos.z-Math.cos(p.yaw)*24, {alerted:true}); e.state='combat'; const ok=BP.Director.issueCommand('decap'); const t=BP.G.decapTarget; return {ok, decapT:BP.G.decapT, target:t&&t.displayName, isSpawned:t===e, focus:BP.G.focusTarget===e, cmd:BP.G.command, cp:p.cp}; })()""")
    pg.evaluate("BP.G.player.cp=7; BP.G.decapT=0; BP.G.decapTarget=null; BP.G.focusTarget=null;")
    r['ambush']=pg.evaluate("""(() => { const p=BP.G.player; const e=BP.Director.spawnEnemy('rifleman', p.pos.x-Math.sin(p.yaw)*13, p.pos.z-Math.cos(p.yaw)*13, {alerted:true}); const ok=BP.Director.issueCommand('ambush'); const st0={armed:!!(BP.G.ambush&&BP.G.ambush.armed), wait:BP.G.allies.filter(a=>a.ambushWait).length}; __BP.qaStep(0.25); const st1={trig:BP.G.ambush&&BP.G.ambush.triggered, target:BP.G.ambush&&BP.G.ambush.target==e, t:BP.G.ambush?+BP.G.ambush.t.toFixed(2):0, ambN:BP.G.allies.filter(a=>(a.ambushDamageT||0)>0).length, focus:BP.G.focusTarget===e}; return {ok, st0, st1}; })()""")
    pg.evaluate("for (const k in BP.G.commandCd) BP.G.commandCd[k]=0; BP.G.player.cp=7;")
    r['teams']=pg.evaluate("""(() => { const D=BP.Director; const okR=D.issueTeamCommand(0,'regroup'); const rOrder=BP.G.allies.filter(a=>a.team===0).map(a=>a.teamOrder); const okS=D.issueTeamCommand(0,'scout'); const sOrder=BP.G.allies.filter(a=>a.team===0).map(a=>a.teamOrder); return {okR, rOrder, okS, sOrder, t0:BP.G.teamOrders[0]}; })()""")
    chk('smoke_spawns3_cp5_cd18', r['smoke_ok'] and r['smoke']['n']==3 and r['smoke']['cp']==5 and abs(r['smoke']['cd']-18)<=0.15, r['smoke'])
    chk('smoke_cooldown_blocks_and_no_cp_loss', r['smoke_cd_block']==False and r['smoke']['cp']==5)
    chk('fortify_armor_plus20_damage_minus25pct', r['fortify']['ok'] and r['fortify']['armDelta']==20 and r['fortify']['hpLoss']==7.5 and r['fortify']['cmd']=='hold', r['fortify'])
    chk('decap_locks_warlord_9s_focus', r['decap']['ok'] and r['decap']['isSpawned'] and r['decap']['decapT']==9 and r['decap']['focus'] and r['decap']['cmd']=='focus', r['decap'])
    chk('ambush_holds_then_triggers_4_8s_buff', r['ambush']['ok'] and r['ambush']['st0']['armed'] and r['ambush']['st0']['wait']==9 and r['ambush']['st1']['trig'] and r['ambush']['st1']['target'] and r['ambush']['st1']['t']<=4.8 and r['ambush']['st1']['ambN']>=8 and r['ambush']['st1']['focus'], r['ambush'])
    chk('team_regroup_and_scout_orders', r['teams']['okR'] and all(x=='regroup' for x in r['teams']['rOrder']) and r['teams']['okS'] and all(x=='scout' for x in r['teams']['sOrder']) and r['teams']['t0']=='scout', r['teams'])
    # --- UI wheel ---
    pg.evaluate("BP.openCommandWheel()"); pg.wait_for_timeout(350)
    ui=pg.evaluate("""(() => { const bs=[...document.querySelectorAll('.wheel-btn')]; const rs=bs.map(b=>({id:b.dataset.cmd, r:b.getBoundingClientRect()})); let ov=[]; for(let i=0;i<rs.length;i++) for(let j=i+1;j<rs.length;j++){const a=rs[i].r,b=rs[j].r; if(a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1) ov.push(rs[i].id+'/'+rs[j].id);} const vp=innerWidth; const inside=rs.every(x=>x.r.left>=0&&x.r.right<=vp&&x.r.top>=0&&x.r.bottom<=innerHeight); return {n:bs.length, ov, inside, labels:bs.map(b=>b.dataset.cmd), teamBtns:document.querySelectorAll('[data-action=\"team-order\"]').length, sideTeams:[...document.querySelectorAll('.doc-groups .doc-group')].length}; })()""")
    chk('wheel_12_no_overlap_inside_viewport', ui['n']==12 and len(ui['ov'])==0 and ui['inside'], ui)
    chk('wheel_8_team_buttons_per_group', ui['teamBtns']==16, {'teamBtns':ui['teamBtns']})
    pg.evaluate("BP.handleEscapeKey(); BP.openTactical()"); pg.wait_for_timeout(450)
    tac=pg.evaluate("""(() => { const btns=[...document.querySelectorAll('.tac-order-btn')]; const map=document.querySelector('.tac-map-wrap canvas'); const r=map?map.getBoundingClientRect():null; return {n:btns.length, keys:btns.map(b=>b.querySelector('kbd').innerText), mapW:r?Math.round(r.width):0, mapH:r?Math.round(r.height):0, mode:BP.G.mode}; })()""")
    chk('tactical_overlay_12_orders_big_map', tac['n']==12 and tac['keys']==['1','2','3','4','5','6','7','8','9','0','-','='] and tac['mapW']>950 and tac['mapH']>600, tac)
    pg.evaluate("BP.handleEscapeKey()"); pg.wait_for_timeout(200)
    # --- outer islands & chunk streaming ---
    pg.evaluate("for (const e of BP.G.enemies) { e.alive=false; e.deathT=99; } BP.G.player.cp=2;")
    cp0=pg.evaluate("BP.G.player.cp")
    isl={}
    for oid in ['northwatch','eastgate','tempest','southsand','westreef']:
        isl[oid]=pg.evaluate("""(oid)=>{ const oi=BP.OUTER_ISLANDS.find(o=>o.id===oid); __BP.qaTeleport(oi.x,oi.z); return {onLand:BP.onLand(oi.x,oi.z), landing:BP.onLand(oi.landing.x,oi.landing.z), water:BP.onLand(oi.x+400,oi.z), h:+BP.outerGroundH(oi.x,oi.z).toFixed(2), chunks:BP.WorldChunks.stats(), errs:__BP.errors.length}; }""", oid)
        pg.wait_for_timeout(140)
    pg.wait_for_timeout(500)
    disc=pg.evaluate("({disc:Object.keys(BP.G.world.discovered), cp:BP.G.player.cp, outerIslands:BP.G.stats.outerIslands, chunks:BP.WorldChunks.stats()})")
    allok=all(v['onLand'] and v['landing'] and not v['water'] and v['chunks']['built']>=1 for v in isl.values())
    chk('outer_islands_landable_and_stream_chunks', allok, {k:{'land':v['onLand'],'built':v['chunks']['built'],'outerLoaded':v['chunks']['outerLoaded']} for k,v in isl.items()})
    chk('discover_all_5_cp_plus', len(disc['disc'])==5 and disc['cp']==cp0+5 and disc['chunks']['outerLoaded']>=1, disc)
    hs=pg.evaluate("document.querySelector('#hsChunks').innerText")
    chk('hud_chunks_indicator', '/' in hs and hs!='区块 0/0', hs)
    pg.evaluate("(() => { const h=__BP.qaStart('harbor',0,{lockBypass:true}); BP.G.player.hp=9999; BP.G.player.maxHp=9999; })()"); pg.wait_for_timeout(700)
    back=pg.evaluate("BP.WorldChunks.stats()")
    chk('unload_outer_chunks_back_harbor', back['outerLoaded']<=2 and back['built']==0, back)
    # --- perf sample ---
    perf=pg.evaluate("""(() => { const t0=performance.now(); for(let i=0;i<20;i++) __BP.qaStep(0.05); const dt=performance.now()-t0; let meshes=0, tris=0; BP.G.world.scene.traverse(o=>{ if(o.isMesh){meshes++; const p=o.geometry&&o.geometry.attributes&&o.geometry.attributes.position; if(p) tris+=p.count/3;} }); return {step20_ms:+dt.toFixed(1), meshes, tris:Math.round(tris), sceneKids:BP.G.world.scene.children.length, mem:BP.G.world.renderer&&BP.G.world.renderer.info?BP.G.world.renderer.info.memory:null, chunks:BP.WorldChunks.stats(), errs:__BP.errors.length}; })()""")
    out['perf']=perf
    chk('perf_budget_scene_slim', perf['sceneKids']<400 and perf['chunks']['lastBuildMs']<8, {'sceneKids':perf['sceneKids'],'lastBuildMs':perf['chunks']['lastBuildMs']})
    chk('errors_zero', pg.evaluate("__BP.errors.length")==0, pg.evaluate("__BP.errors.slice(-3)"))
    out['detail']={'commands':r,'wheel':ui,'tactical':tac,'islands':isl,'disc':disc}
out['fails']=fails; out['pass']=len(fails)==0
print(json.dumps(out, ensure_ascii=False, indent=1))
