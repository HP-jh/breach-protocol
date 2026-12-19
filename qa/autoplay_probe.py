import sys, json, os
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1280, height=800) as pg:
    pg.wait_for_timeout(1500)
    print('boot', pg.evaluate('({booted:window.__BP.booted,v:BP.VERSION,errs:__BP.errors.length})'))
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(500)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(500)
    print('deploy', pg.evaluate('({mission:BP.G.deployMission,ins:BP.G.deployInsertion,slot:BP.G.save.progress.playerSlot,op:BP.G.save.selectedOperator,lo:BP.G.save.loadouts[BP.G.save.selectedOperator]})'))
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(1200)
    info = pg.evaluate('''(() => { const p=BP.G.player, D=BP.Director; const w=p.weapon; return {mode:BP.G.mode,bypass:BP.G.qaBypassLock,locked:BP.__BP?0:0,pos:{x:p.pos.x,y:p.pos.y,z:p.pos.z},yaw:p.yaw,hp:p.hp,armor:p.armor,eyeH:p.eyeHeight,weapon:{id:w.s.id,name:w.s.name,auto:w.s.auto,mag:w.s.mag,ammo:w.ammo,reserve:w.reserve,dmg:w.s.dmg,range:w.s.range,rpm:w.s.rpm},stage:D.stageIndex,stageType:D.stage.type,stageTitle:D.stage.title,progress:D.progress,obj:BP.G.objectivePos?{x:BP.G.objectivePos.x,z:BP.G.objectivePos.z}:null,enemies:BP.G.enemies.filter(e=>e.alive).length,allies:BP.G.allies.length,threat:BP.G.threat,cp:p.cp,maxCp:p.maxCp}; })()''')
    print(json.dumps(info, ensure_ascii=False))
    path = pg.evaluate('''(() => { const p=BP.G.player,o=BP.G.objectivePos; return BP.navFindPath({x:p.pos.x,z:p.pos.z},{x:o.x,z:o.z}); })()''')
    print('path', json.dumps(path, ensure_ascii=False))
    print('steps', pg.evaluate('window.__BP.qaStep(0.2)'))