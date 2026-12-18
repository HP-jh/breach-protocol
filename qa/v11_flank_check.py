import sys
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(1400)
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(400)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(400)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1400)
    pg.evaluate('''(() => { const G=BP.G, p=G.player; const e=G.enemies.find(x=>x.alive&&!x.def.fly&&!x.isVehicle&&!x.isBoat&&!x.isBoss) || G.enemies.find(x=>x.alive); if(e){ e.pos.x=p.pos.x+8; e.pos.z=p.pos.z+6; e.state='combat'; e.lastSeen=G.runTime; e.lastKnown.copy(e.pos); } G.player.cp=6; })()''')
    pg.wait_for_timeout(250)
    pg.evaluate('window.__BP.qaOpenCommand()'); pg.wait_for_timeout(350)
    pg.click('[data-action="command-issue"][data-cmd="flank"]'); pg.wait_for_timeout(350)
    pg.evaluate('BP.Director.updateSquadOrder(0.2); if(BP.G.squadTactics) BP.SquadTactics.update(0.2);')
    r1 = pg.evaluate('({cmd:BP.G.command, combat:BP.G.squadTactics.combat, roles:BP.G.squadTactics.roles.slice(), radio:document.getElementById("radio").innerText.replace(/\\s+/g," ").slice(0,90)})')
    print('flank roles:', r1)
    pg.evaluate('BP.G.player.cp=6; BP.Director.issueCommand("recon"); BP.SquadTactics.update(0.2);')
    r2 = pg.evaluate('({cmd:BP.G.command, reconT:BP.G.reconT, roles:BP.G.squadTactics.roles.slice(), feed:BP.G.squadFeed.length})')
    print('recon roles:', r2)
    assert 'flank' in r1['roles'], 'flank role missing'
    assert 'recon' in r2['roles'], 'recon role missing'
    print('flank/recon role QA OK; errors', len(pg.errors))
