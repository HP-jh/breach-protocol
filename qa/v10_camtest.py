import sys
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1600, height=1000) as pg:
    pg.wait_for_timeout(2000)
    pg.evaluate("document.getElementById('overlay').style.display='none'")
    pg.evaluate("window.BP.Theater.updateAmbient = function(){}")
    pg.evaluate("window.BP.G.world.scene.fog.density = 0.0026")
    cands=[((78,78,162),(55,0,30),46),((20,64,150),(58,0,32),48),((128,70,150),(56,0,32),46),((62,52,162),(58,4,36),44)]
    for i,(pos,look,fov) in enumerate(cands):
        pg.evaluate(f"(()=>{{const c=window.BP.Theater._amb.cam; c.fov={fov}; c.position.set({pos[0]},{pos[1]},{pos[2]}); c.lookAt({look[0]},{look[1]},{look[2]}); c.updateProjectionMatrix(); window.BP.Theater.renderAmbient();}})()")
        pg.wait_for_timeout(150)
        pg.screenshot(path=ROOT+f'/qa/v10_cam{i}.png')
