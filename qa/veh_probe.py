import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=800, height=600) as pg:
    pg.wait_for_timeout(1400)
    pg.evaluate("(() => { const p=BP.G.save.progress; p.completed={silent:true,harbor:true,blackout:true}; p.squadSize=18; p.threat=3; BP.setSquadSize(18); return __BP.qaStart('tidal',0,{lockBypass:true}); })()")
    pg.wait_for_timeout(400)
    print('vehicles', pg.evaluate("BP.G.vehicles.filter(v=>v.alive).map((v,i)=>[i,v.type,v.name,Math.round(v.pos.x),Math.round(v.pos.z),v.occupants?1:0])"))
    print('teams', pg.evaluate("BP.G.vehicles.filter(v=>v.alive).map((v,i)=>[i,v.team,v.side,v.type])"))
    print('weapons player', pg.evaluate("Object.keys(BP.G.player.weapons||{}).map(k=>[k,BP.G.player.weapons[k]])"))
    print('arsenal', pg.evaluate("BP.G.player.loadout||BP.G.player.arsenal||null"))
