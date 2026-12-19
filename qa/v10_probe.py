import sys
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(2500)
    print(pg.evaluate('''() => { const BP=window.BP; const G=BP.G; const A=BP.Theater._amb; const c=A.cam; return {cam:[c.position.x,c.position.y,c.position.z], aspect:c.aspect, fov:c.fov, far:c.far, sceneChildren:G.world.scene.children.length, bg:G.world.scene.background&&G.world.scene.background.getHexString(), fog:G.world.scene.fog.density, theme:G.world.theme, grp:A.group.visible, ambChildren:A.group.children.length, renderer:(()=>{const r=G.renderer; return {w:r.domElement.width,h:r.domElement.height,pr:r.getPixelRatio(),tm:r.toneMapping, exp:r.toneMappingExposure, out:r.outputColorSpace};})() }; }'''))
    pg.evaluate("document.getElementById('overlay').style.display='none'")
    pg.wait_for_timeout(400)
    pg.screenshot(path=ROOT + '/qa/v10_probe_raw.png')
