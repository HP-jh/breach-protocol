import sys, json, time
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
res={}
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1600)
    res['boot']=pg.evaluate("({errs:__BP.errors.slice(0,4), bounds:BP.WORLD_BOUNDS, chunks:BP.WorldChunks.stats(), merge:BP.G.world && BP.G.world.mergeStats, nav:BP.G.world && {cols:BP.G.world.nav.cols, rows:BP.G.world.nav.rows}, islands:BP.OUTER_ISLANDS.map(o=>[o.id,o.x,o.z,o.landing.x.toFixed(1),o.landing.z.toFixed(1)])})")
    pg.evaluate("(() => { const pr=BP.G.save.progress; pr.completed={silent:true,harbor:true,blackout:true}; pr.squadSize=10; BP.setSquadSize(10); return __BP.qaStart('harbor',0,{lockBypass:true}); })()")
    pg.wait_for_timeout(400)
    res['start']=pg.evaluate("({mode:BP.G.mode, pos:[BP.G.player.pos.x.toFixed(1),BP.G.player.pos.y.toFixed(2),BP.G.player.pos.z.toFixed(1)], chunks:BP.WorldChunks.stats(), sceneKids:BP.G.world.scene.children.length, mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : null})")
    for oid in ['northwatch','eastgate','tempest','southsand','westreef']:
        r=pg.evaluate("""((oid) => { const oi=BP.OUTER_ISLANDS.find(o=>o.id===oid); const tp=__BP.qaTeleport(oi.x, oi.z); BP.G.player.hp=9999; BP.G.player.maxHp=9999; const cs=BP.WorldChunks.stats(); return {tp, onLand:BP.onLand(oi.x,oi.z), h:+BP.outerGroundH(oi.x,oi.z).toFixed(2), landH:+BP.outerGroundH(oi.landing.x,oi.landing.z).toFixed(2), chunks:cs, discovered:Object.keys(BP.G.world.discovered||{}), sceneKids:BP.G.world.scene.children.length, mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : null}; })""", oid)
        pg.wait_for_timeout(120)
        r['after']=pg.evaluate("({pos:[BP.G.player.pos.x.toFixed(1),BP.G.player.pos.y.toFixed(2),BP.G.player.pos.z.toFixed(1)], onLand:BP.onLand(BP.G.player.pos.x,BP.G.player.pos.z), chunks:BP.WorldChunks.stats(), errs:__BP.errors.slice(-2)})")
        res[oid]=r
        if oid=='northwatch':
            try: pg.screenshot(path=ROOT+'/screenshots/v17_probe_northwatch.png')
            except Exception as e: res['shot_err']=str(e)
    # back to harbor -> outer chunks unloaded?
    pg.evaluate("__BP.qaTeleport(-20,-20)"); pg.wait_for_timeout(500)
    res['back']=pg.evaluate("({chunks:BP.WorldChunks.stats(), pos:[BP.G.player.pos.x.toFixed(1),BP.G.player.pos.y.toFixed(2),BP.G.player.pos.z.toFixed(1)], errs:__BP.errors.slice(-2)})")
print(json.dumps(res, ensure_ascii=False, indent=1))
