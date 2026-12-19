import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
URL = 'file://' + ROOT + '/BREACH_PROTOCOL.html?lang=zh'
with open_page(URL, width=1280, height=800) as pg:
    pg.wait_for_timeout(1500)
    print('boot', pg.evaluate("({v:BP.VERSION,booted:window.__BP&&__BP.booted})"), flush=True)
    print('seed', pg.evaluate("""(() => { const p=BP.G.save.progress; p.completed={silent:true,harbor:true,blackout:true}; p.squadSize=18; p.playerSlot=0; p.threat=3; p.level=6; p.xp=775; BP.setSquadSize(18); BP.saveNow(); return {ss:p.squadSize,slot:p.playerSlot,sizes:BP.SQUAD_SIZES}; })()"""), flush=True)
    print('start', pg.evaluate("__BP.qaStart('tidal',0,{lockBypass:true})"), flush=True)
    pg.wait_for_timeout(800)
    print('state', pg.evaluate("""(() => { const G=__BP.G,p=G.player,D=BP.Director; return {mode:G.mode,mission:G.mission,stage:D.stageIndex,type:D.stage.type,title:D.stage.title,pos:[+p.pos.x.toFixed(1),+p.pos.y.toFixed(1),+p.pos.z.toFixed(1)],yaw:+p.yaw.toFixed(2),obj:G.objectivePos?[G.objectivePos.x,G.objectivePos.z]:null,objD:G.objectivePos?+Math.hypot(p.pos.x-G.objectivePos.x,p.pos.z-G.objectivePos.z).toFixed(1):null,allies:G.allies.length,vehicles:(G.vehicles||[]).map(v=>({type:v.type,alive:v.alive,x:+v.pos.x.toFixed(1),y:+v.pos.y.toFixed(1),z:+v.pos.z.toFixed(1),name:v.name})),enemies:G.enemies.filter(e=>e.alive).map(e=>({type:e.type,name:e.displayName,tag:e.tag,x:+e.pos.x.toFixed(1),z:+e.pos.z.toFixed(1),hp:Math.round(e.hp)})),cp:p.cp,maxCp:p.maxCp,weapon:p.weapon&&p.weapon.s&&p.weapon.s.id}; })()"""), flush=True)
    # step 2s no movement to see stage
    print('step2', pg.evaluate("__BP.qaStep(2.0)"), flush=True)
    # walk east 3s
    print('walk', pg.evaluate("""(() => { const p=__BP.G.player,D=BP.Director; __BP.qaLook(-Math.PI/2,0); __BP.qaKey('KeyW',true); for(let i=0;i<30;i++){ __BP.qaStep(0.1); if(D.stageIndex>0) break; } __BP.qaKey('KeyW',false); return {stage:D.stageIndex,type:D.stage&&D.stage.type,pos:[+p.pos.x.toFixed(1),+p.pos.y.toFixed(1),+p.pos.z.toFixed(1)],objD:G.___}; })()""".replace("G.___","BP.G.objectivePos?+Math.hypot(p.pos.x-BP.G.objectivePos.x,p.pos.z-BP.G.objectivePos.z).toFixed(1):null")), flush=True)
    print('after', pg.evaluate("""(() => { const G=__BP.G,p=G.player,D=BP.Director; return {stage:D.stageIndex,type:D.stage.type,title:D.stage.title,pos:[+p.pos.x.toFixed(1),+p.pos.y.toFixed(1),+p.pos.z.toFixed(1)],nearBoat:(G.vehicles||[]).filter(v=>v.type==='boat').map(v=>+Math.hypot(v.pos.x-p.pos.x,v.pos.z-p.pos.z).toFixed(1)),objD:G.objectivePos?+Math.hypot(p.pos.x-G.objectivePos.x,p.pos.z-G.objectivePos.z).toFixed(1):null}; })()"""), flush=True)
    # board boat via KeyF
    print('boardF', pg.evaluate("""(() => { const p=__BP.G.player; __BP.qaKey('KeyF',true); __BP.qaStep(0.15); __BP.qaKey('KeyF',false); __BP.qaStep(0.2); return {veh:p.vehicleRef?p.vehicleRef.type:null,pos:p.vehicleRef?[+p.vehicleRef.pos.x.toFixed(1),+p.vehicleRef.pos.z.toFixed(1)]:null,hp:p.vehicleRef?Math.round(p.vehicleRef.hp):null}; })()"""), flush=True)
    print('errs', pg.errors[:3], pg.evaluate("__BP.errors"))