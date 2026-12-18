import sys, os, json, math
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page

ROOT = '/home/user/Doubao/chats/38460664062780162'
S = ROOT + '/screenshots'
L = 'file://' + ROOT + '/BREACH_PROTOCOL.html'
report = {}

def log(*a): print(*a, flush=True)

with open_page(L, width=1600, height=900) as pg:
    pg.wait_for_timeout(2600)
    log('boot', pg.evaluate("({v:BP.VERSION,errs:__BP.errors.length,battlefield:!!BP.Battlefield,weapons:BP.PRIMARY_IDS.slice(-2),persona:!!(BP.PERSONA_DEPTH&&BP.PERSONA_DEPTH.leader)})"))
    # 部署界面：人物档案 + 副主武器
    pg.evaluate("document.querySelector('[data-action=\"goto-deploy\"]').click()")
    pg.wait_for_timeout(1400)
    pg.screenshot(path=f'{S}/v15_01_deploy_persona_dualgun.png')
    log('deploy', pg.evaluate("({cards:document.querySelectorAll('.d-weapon').length, p2:document.querySelectorAll('[data-action=\"deploy-weapon2\"]').length, dossier:document.querySelectorAll('.pc-dossier').length, grade:document.querySelectorAll('.pc-grade').length})"))
    log('errs after deploy', pg.errors[:5])

    # 开始任务（先切 QBS-06 主武器 + 检查副主武器）
    pg.evaluate("document.querySelector('[data-action=\"deploy-back\"]')?.click()")
    pg.wait_for_timeout(300)
    log('setPrimary', pg.evaluate("(BP.setPrimary('qbs06'), BP.setPrimary2('ar'), 'ok')"))
    log('start', pg.evaluate("__BP.qaStart('silent',0,{lockBypass:true})"))
    pg.wait_for_timeout(800)
    log('in game', pg.evaluate("({mode:__BP.G.mode,weapons:Object.keys(__BP.G.player.weapons).filter(k=>__BP.G.player.weapons[k]),cur:__BP.G.player.current,swim:__BP.G.player.swimming,bf:BP.Battlefield.status()})"))
    pg.evaluate("__BP.qaStep(1.5)")
    pg.screenshot(path=f'{S}/v15_02_ingame_hud_three_slots.png')

    # 1) 游泳 / 潜泳 / 氧气 / QBS-06 水下开火
    log('swim setup', pg.evaluate("""(()=>{const p=__BP.G.player; p.pos.set(70,-1.85,30); p.swimming=true; p.submerged=false; p.onGround=false; p.yaw=0.6; p.pitch=0.05; p.switchTo('primary'); __BP.qaStep(0.5); return {swim:p.swimming,y:p.pos.y,o2:p.oxygen};})()"""))
    pg.evaluate("(__BP.qaKey('ControlLeft',true), __BP.qaStep(1.6))")
    log('dive', pg.evaluate("({swim:__BP.G.player.swimming,sub:__BP.G.player.submerged,y:+__BP.G.player.pos.y.toFixed(2),depth:+__BP.G.player.depth.toFixed(2),o2:+__BP.G.player.oxygen.toFixed(1)})"))
    pg.evaluate("__BP.qaKey('ControlLeft',false)")
    pg.screenshot(path=f'{S}/v15_03_underwater_qbs06.png')
    log('underwater fire QBS06', pg.evaluate("(()=>{const p=__BP.G.player,w=p.weapon; w.ammo=10; const r=p.tryFire(); __BP.qaStep(0.15); return {fired:!!r,ammo:w.ammo,state:w.state,cls:w.s.cls};})()"))
    # 换 AR 潜泳开火应被禁止
    log('underwater AR block', pg.evaluate("(()=>{const p=__BP.G.player; p.weapon.ammo=30; p.switchState=null; p.current='sidearm'; p.weapons.sidearm.ammo=10; const r=p.tryFire(); return {fired:!!r,ammo:p.weapons.sidearm.ammo,sub:p.submerged};})()"))
    # 上浮
    pg.evaluate("(__BP.qaKey('Space',true), __BP.qaStep(2.2), __BP.qaKey('Space',false))")
    log('surface', pg.evaluate("({y:+__BP.G.player.pos.y.toFixed(2),sub:__BP.G.player.submerged,o2:+__BP.G.player.oxygen.toFixed(1)})"))
    # 回岸/传回港口
    pg.evaluate("(()=>{const p=__BP.G.player; p.swimming=false; p.submerged=false; p.pos.set(0,0.25,0); p.onGround=true; p.vel.set(0,0,0);})()")

    # 2) 动态战场：强制巡逻 / 装甲纵队 / 武直 / 快艇
    log('patrol', pg.evaluate("(()=>{const r=BP.Battlefield.requestPatrol(true); return r?r.map(e=>({t:e.type,x:+e.pos.x.toFixed(1),z:+e.pos.z.toFixed(1)})):null;})()"))
    log('convoy', pg.evaluate("(()=>{const t=BP.Battlefield.spawnConvoy(true); return t?{type:t.type,x:+t.pos.x.toFixed(1),z:+t.pos.z.toFixed(1),hp:t.maxHp,route:t._dyn.route.length}:null;})()"))
    log('heli', pg.evaluate("(()=>{const h=BP.Battlefield.spawnHeliSortie(true); return h?{type:h.type,x:+h.pos.x.toFixed(1),z:+h.pos.z.toFixed(1),y:+h.pos.y.toFixed(1)}:null;})()"))
    log('boat', pg.evaluate("(()=>{const b=BP.Battlefield.spawnBoatRaid(true); return b?{type:b.type,x:+b.pos.x.toFixed(1),z:+b.pos.z.toFixed(1)}:null;})()"))
    pg.evaluate("__BP.qaStep(2.5)")
    log('dyn status', json.dumps(pg.evaluate("BP.Battlefield.status()"), ensure_ascii=False)[:600])
    pg.screenshot(path=f'{S}/v15_04_dynamic_battlefield_hud.png')

    # 3) 靠近装甲纵队截图（写实坦克建模）
    log('look tank', pg.evaluate("""(()=>{const p=__BP.G.player; const t=__BP.G.enemies.find(e=>e.alive&&e._dyn&&e._dyn.kind==='convoy'); if(!t) return null; p.swimming=false; p.submerged=false; p.pos.set(t.pos.x+9.5, 0.25, t.pos.z+8.5); p.onGround=true; p.vel.set(0,0,0); p.yaw=Math.atan2(-(t.pos.x-p.pos.x), -(t.pos.z-p.pos.z)); p.pitch=0.02; __BP.qaStep(0.25); return {tx:+t.pos.x.toFixed(1),tz:+t.pos.z.toFixed(1),px:+p.pos.x.toFixed(1),pz:+p.pos.z.toFixed(1)};})()"""))
    pg.wait_for_timeout(400)
    pg.screenshot(path=f'{S}/v15_05_enemy_tank_convoy_realistic.png')

    # 4) 友军 AI 装甲车组截图
    log('apc status', pg.evaluate("(()=>{const a=BP.Battlefield.apc; return a?{x:+a.pos.x.toFixed(1),z:+a.pos.z.toFixed(1),alive:a.alive}:null;})()"))
    log('look apc', pg.evaluate("""(()=>{const p=__BP.G.player; const a=BP.Battlefield.apc; if(!a) return null; p.pos.set(a.pos.x+7.5, 0.25, a.pos.z+6.5); p.onGround=true; p.vel.set(0,0,0); p.yaw=Math.atan2(-(a.pos.x-p.pos.x), -(a.pos.z-p.pos.z)); p.pitch=0.03; __BP.qaStep(0.3); return {px:+p.pos.x.toFixed(1),pz:+p.pos.z.toFixed(1)};})()"""))
    pg.wait_for_timeout(400)
    pg.screenshot(path=f'{S}/v15_06_friendly_ai_apc_crew.png')

    # 5) 敌方武直 & 新歼-20 模型截图
    log('look heli', pg.evaluate("""(()=>{const p=__BP.G.player; const h=__BP.G.enemies.find(e=>e.alive&&e._dyn&&e._dyn.kind==='heli'); if(!h) return null; const d=Math.hypot(h.pos.x-p.pos.x,h.pos.z-p.pos.z); p.pos.set(h.pos.x-22, 0.25, h.pos.z-18); p.swim=false; p.swimming=false; p.onGround=true; p.vel.set(0,0,0); p.yaw=Math.atan2(-(h.pos.x-p.pos.x), -(h.pos.z-p.pos.z)); p.pitch=0.32; __BP.qaStep(0.2); return {hy:+h.pos.y.toFixed(1)};})()"""))
    pg.wait_for_timeout(300)
    pg.screenshot(path=f'{S}/v15_07_enemy_heli_sortie.png')

    # 6) 歼-20 空战边界/速度参数 + 新敌机模型
    log('jet probe', pg.evaluate("""(()=>{const out={}; const vs=BP.VehicleSys; const before=(__BP.G.vehicles||[]).length; const j=vs.addVehicle('jet',{x:-26,y:0,z:-33.5,yaw:0.65,name:'歼-20「威龙」'}); out.jetAdded=!!j; out.jetCount=(__BP.G.vehicles||[]).length-before; const e=BP.Director.spawnEnemy('jet',-60,-80,{alerted:true,y:40,name:'F-35A「魅影」隐身战机'}); out.enemyJet=!!e; out.airArmor=e&&e.def.armorClass; __BP.qaStep(0.6); if(e){ out.ricochet=e.takeDamage(40,'chest',{weapon:{name:'手枪',pen:0.2}}); out.hpAfter=e.hp; } return out;})()"""))
    # 歼-20 登机试飞
    log('board jet', pg.evaluate("""(()=>{const p=__BP.G.player; const j=(__BP.G.vehicles||[]).find(v=>v.type==='jet'&&v.alive); if(!j) return null; p.swimming=false; p.submerged=false; p.pos.set(j.pos.x+2, 0.25, j.pos.z+2); p.onGround=true; const ok=BP.VehicleSys.enter(p,j); return {ok:!!ok,occ:j.occupied,vy:j.pos.y};})()"""))
    pg.wait_for_timeout(300)
    pg.evaluate("(__BP.qaKey('KeyW',true), __BP.qaStep(2.2), __BP.qaKey('KeyW',false))")
    log('jet state', pg.evaluate("(()=>{const p=__BP.G.player; const v=p.vehicleRef; return v?{type:v.type,spd:+v.speedCur.toFixed(1),x:+v.pos.x.toFixed(1),y:+v.pos.y.toFixed(1),z:+v.pos.z.toFixed(1),ammo:v.ammo,sec:v.secAmmo,wvr:v.wvrAmmo}:null;})()"))
    pg.screenshot(path=f'{S}/v15_08_j20_expanded_airspace.png')
    log('errs final', pg.errors[:8])
    report['errors'] = pg.errors[:8]
    report['version'] = pg.evaluate('BP.VERSION')

print(json.dumps(report, ensure_ascii=False)[:1500])