import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1500)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(500)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1200)
    print('can', pg.evaluate('({sat:BP.JointOps.canCall("sat"),air:BP.JointOps.canCall("air"),arty:BP.JointOps.canCall("arty")})'.replace('BP.','window.BP.')))
    pg.evaluate('window.BP.G.player.cp=20')
    # find enemy cluster center
    c = pg.evaluate('''() => { const G=window.BP.G; const es=G.enemies.filter(e=>e.alive && !e.def.fly && Math.abs(e.pos.x)<50 && Math.abs(e.pos.z)<45); if(!es.length) return null; const s=es.reduce((a,e)=>({x:a.x+e.pos.x,z:a.z+e.pos.z,n:a.n+1}),{x:0,z:0,n:0}); return {x:s.x/s.n,z:s.z/s.n,n:s.n, first:es.slice(0,3).map(e=>e.pos.x.toFixed(1)+','+e.pos.z.toFixed(1))}; }''')
    print('cluster', c)
    tx, tz = (c['x'], c['z']) if c else (22, 26)
    for kind in ['sat','arty','air','naval']:
        r = pg.evaluate(f'window.__BP.qaJointCall("{kind}", {tx}, {tz})')
        pg.wait_for_timeout(250)
        print(kind, r, json.dumps(pg.evaluate('window.__BP.qaJointState()'), ensure_ascii=False))
    # advance game time to resolve pending
    for i in range(12):
        pg.evaluate('window.BP.G.runTime += 0.4'); pg.wait_for_timeout(280)
        if i == 4: pg.screenshot(path=ROOT + '/qa/v10_strike_fx.png')
    print('after', pg.evaluate('''() => { const G=window.BP.G, J=window.BP.JointOps; return {pending:J.pending.length, shells:G.stats.jointShells||0, fires:G.stats.jointFires||0, cpSpent:G.stats.cpSpent||0, zones:J.zones.length, aliveEnemies:G.enemies.filter(e=>e.alive).length}; }'''))
    print('errors', pg.errors[:8], 'dbg', pg.evaluate('window.__BP.errors.length'))
