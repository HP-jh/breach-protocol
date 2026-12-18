import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'; S = ROOT + '/screenshots'
L = 'file://' + ROOT + '/BREACH_PROTOCOL.html'
def log(*a): print(*a, flush=True)

LOOK = """((tx,ty,tz,ox,oy,oz,fov)=>{const p=__BP.G.player; p.vehicleRef=null; p.swimming=false; p.submerged=false; p.onGround=true; p.prone=false; p.crouched=false; p.crouchAmt=0; p.pos.set(tx, 0.25, tz); p.vel.set(0,0,0); const cx=tx+ox, cy=oy, cz=tz+oz; p._photo={cam:[cx,cy,cz], look:[tx,ty,tz], fov:fov||42}; if(!p._origUpdateCam) p._origUpdateCam=p.updateCamera; if(!window._qaLight){window._qaLight=new window.THREE.PointLight(0xfff2e0, 3.2, 80); __BP.G.world.scene.add(window._qaLight);} window._qaLight.position.set(cx+2.5, cy+3.5, cz+2.5); p.updateCamera=function(){ const P=this._photo; if(!P) return; const c=__BP.G.camera; c.position.set(P.cam[0],P.cam[1],P.cam[2]); c.up.set(0,1,0); c.lookAt(P.look[0],P.look[1],P.look[2]); if(Math.abs(c.fov-P.fov)>0.01){c.fov=P.fov; c.updateProjectionMatrix();} }; return {cam:[+cx.toFixed(1),+cy.toFixed(1),+cz.toFixed(1)]};})"""
HIDE = "(()=>{if(!window._qaHideCss){window._qaHideCss=1;const st=document.createElement('style');st.id='qaHideCss';st.textContent='#vehPrompt,#vehHud,#hud,#toast,#radio,#bp-base-banner,#reloadHint{display:none !important}';document.head.appendChild(st);} const h=document.getElementById('hud'); if(h) h.style.display='none'; const p=__BP.G.player; if(p) p.viewRoot.visible=false; for(const id of ['toast','radio','bp-base-banner','vehPrompt','vehHud','reloadHint','reload-hint']){const el=document.getElementById(id); if(el) el.style.display='none';} document.querySelectorAll('.toast,.radio,.bp-toast').forEach(e=>e.style.display='none'); return true;})()"
SHOW = "(()=>{const css=document.getElementById('qaHideCss'); if(css) css.remove(); const h=document.getElementById('hud'); if(h) h.style.display=''; const p=__BP.G.player; p.viewRoot.visible=true; if(p._origUpdateCam){p.updateCamera=p._origUpdateCam; p._origUpdateCam=null; p._photo=null;} if(window._qaLight){window._qaLight.intensity=0.0;} return true;})()"
LIGHT = "(()=>{const w=__BP.G.world; w.applyTheme('dusk'); w.env.hemi.intensity=4.2; w.env.sun.intensity=5.2; w.env.rim.intensity=2.2; w.env.sun.color.setHex(0xffe2c4); w.env.hemi.color.setHex(0xd8e4ee); w.scene.fog.density=0.0022; return true;})()"

with open_page(L + '?lang=zh', width=1600, height=900) as pg:
    pg.wait_for_timeout(2600)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(1400)
    pg.screenshot(path=f'{S}/v15_01_deploy_persona_dualgun_zh.png')
    log('deploy', pg.evaluate("({dossier:document.querySelectorAll('.pc-dossier').length, grade:document.querySelectorAll('.pc-grade').length, p2:document.querySelectorAll('[data-action=\"deploy-weapon2\"]').length})"))
    pg.evaluate("document.querySelector('[data-action=\"deploy-back\"]').click()"); pg.wait_for_timeout(300)
    log('start', pg.evaluate("__BP.qaStart('silent',0,{lockBypass:true})")); pg.wait_for_timeout(700)
    pg.evaluate("(()=>{for(const e of __BP.G.enemies){e.alive=false; if(e.group)e.group.visible=false;} __BP.G.enemies.length=0; return true;})()")
    pg.evaluate(LIGHT)
    pg.evaluate("__BP.qaStep(0.3)")

    # 1) 敌方主战坦克（装甲纵队）摆到开阔地
    tinfo = pg.evaluate("""(()=>{const t=BP.Battlefield.spawnConvoy(true); if(!t) return null; t.state='idle'; t.turretCd=99; t.pos.set(8, BP.floorAt(8,6,0.3,0.6), 6); t.group.position.copy(t.pos); t.group.rotation.y=0.8; t.home.copy(t.pos); return [t.pos.x, 1.5, t.pos.z];})()""")
    log('tank', tinfo)
    pg.evaluate(HIDE)
    pg.evaluate(LOOK + f"({tinfo[0]}, 1.55, {tinfo[2]}, 4.2, 3.0, 5.4, 40)")
    pg.evaluate("__BP.qaStep(0.5)"); pg.wait_for_timeout(600)
    pg.screenshot(path=f'{S}/v15_02_tank_realistic_model.png')

    # 2) 友军 AI 装甲车组（放开阔地摆拍）
    ainfo = pg.evaluate("""(()=>{const a=BP.Battlefield.apc; a.alive=false; a.pos.set(-4, BP.floorAt(-4,10,0.3,0.6), 10); a.yaw=0.8; a.root.position.copy(a.pos); a.root.rotation.y=a.yaw; a.mesh.turret.rotation.y=0; return [a.pos.x, 1.4, a.pos.z];})()""")
    log('apc', ainfo)
    pg.evaluate(LOOK + f"({ainfo[0]}, 1.3, {ainfo[2]}, 5.0, 2.3, 3.6, 42)")
    pg.evaluate("__BP.qaStep(0.4)"); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{S}/v15_03_friendly_apc_crew.png')
    pg.evaluate("BP.Battlefield.apc.alive=true;")

    # 3) 敌方武直（静态展示模型）
    pg.evaluate("""(()=>{for(const e of __BP.G.enemies){if(e._dyn&&e._dyn.kind==='heli'){e.alive=false; if(e.group)e.group.visible=false;}} const m=BP.createHeliMesh({cloth:0x333b3a,armor:0x151b1c,accent:0xd87035,visor:0xff8f4d,gunAccent:0xd87035}); m.root.position.set(6,10,6); m.root.rotation.y=0.9; m.root.traverse(o=>{if(o.isMesh)o.castShadow=false;}); __BP.G.world.scene.add(m.root); window._qaHeli=m.root; return true;})()""")
    pg.evaluate(LOOK + "(6, 10, 6, -5.6, 1.6, 7.2, 36)")
    pg.evaluate("__BP.qaStep(0.3)"); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{S}/v15_04_enemy_heli_sortie.png')

    # 4) 歼-20 地面展示
    pg.evaluate("(()=>{const j=BP.VehicleSys.addVehicle('jet',{x:-24,y:0,z:-29,yaw:2.25,name:'歼-20「威龙」'}); return !!j;})()")
    pg.evaluate(LOOK + "(-24, 1.2, -29, 7.5, 4.2, 8.0, 40)")
    pg.evaluate("__BP.qaStep(0.4)"); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{S}/v15_05_j20_beauty.png')

    # 5) 敌方隐身战机 新模型（静态展示模型）
    pg.evaluate("""(()=>{if(window._qaHeli&&window._qaHeli.parent) window._qaHeli.parent.remove(window._qaHeli); for(const e of __BP.G.enemies){e.alive=false; if(e.group)e.group.visible=false;} __BP.G.enemies.length=0; if(window._qaLight) window._qaLight.intensity=3.4; const m=BP.createJetMesh({cloth:0x242c31,armor:0x0b1013,accent:0xff7d45,visor:0xff9257,gunAccent:0xff7d45,stealth:true}); m.root.position.set(0,7,-4); m.root.rotation.y=1.15; m.root.traverse(o=>{if(o.isMesh)o.castShadow=false;}); __BP.G.world.scene.add(m.root); window._qaJet=m.root; return true;})()""")
    pg.evaluate(LOOK + "(0, 7, -4, -8.0, 2.8, 9.0, 36)")
    pg.evaluate("__BP.qaStep(0.3)"); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{S}/v15_06_enemy_stealth_jet_new_model.png')

    # 6) 潜泳 · QBS-06（带 HUD 氧气/深度）
    pg.evaluate("(()=>{for(const e of __BP.G.enemies){e.alive=false; if(e.group)e.group.visible=false;} __BP.G.enemies.length=0; return true;})()")
    pg.evaluate(SHOW)
    log('swim', pg.evaluate("""(()=>{const p=__BP.G.player; if(window._qaJet&&window._qaJet.parent) window._qaJet.parent.remove(window._qaJet); p.pos.set(74,-1.85,30); p.swimming=true; p.submerged=false; p.onGround=false; p.switchState=null; p.current='primary'; p.weapon.ammo=27; p.yaw=-1.2; p.pitch=0.05; __BP.qaStep(0.5); __BP.qaKey('ControlLeft', true); __BP.qaStep(1.75); __BP.qaKey('ControlLeft', false); __BP.qaStep(0.15); return {sub:p.submerged, y:+p.pos.y.toFixed(2), depth:+p.depth.toFixed(2), o2:+p.oxygen.toFixed(0)};})()"""))
    pg.wait_for_timeout(600)
    pg.screenshot(path=f'{S}/v15_07_underwater_qbs06_hud.png')

    # 7) 海面游泳
    pg.evaluate("""(()=>{const p=__BP.G.player; p.pos.set(74,-1.85,30); p.swimming=true; p.submerged=false; p.oxygen=96; p.yaw=0.95; p.pitch=0.03; __BP.qaKey('KeyW',true); __BP.qaStep(1.2); __BP.qaKey('KeyW',false); return {swim:p.swimming,y:+p.pos.y.toFixed(2)};})()""")
    pg.wait_for_timeout(600)
    pg.screenshot(path=f'{S}/v15_08_frogman_surface_swim.png')

    # 8) 动态战场 HUD（真实海港，重新生成各兵种）
    pg.evaluate("""(()=>{const p=__BP.G.player; p.swimming=false; p.submerged=false; p.pos.set(-16,0.25,2); p.onGround=true; p.yaw=0.6; p.pitch=0.02; for(const e of __BP.G.enemies){e.alive=false; if(e.group)e.group.visible=false;} __BP.G.enemies.length=0; BP.Battlefield.spawnAPC && 0; BP.Battlefield.requestPatrol(true); BP.Battlefield.spawnConvoy(true); BP.Battlefield.spawnHeliSortie(true); BP.Battlefield.spawnBoatRaid(true); __BP.qaStep(1.8); return {n:__BP.G.enemies.length,dyn:BP.Battlefield.status().dyn.length};})()""")
    pg.wait_for_timeout(500)
    pg.screenshot(path=f'{S}/v15_09_dynamic_battlefield_hud_zh.png')
    log('final errs', pg.errors[:5])
