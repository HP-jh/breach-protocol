import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1280, height=800) as pg:
    pg.wait_for_timeout(1000)
    pg.evaluate('''(() => { const p=BP.G.save.progress; p.completed.silent=true; p.completed.harbor=true; p.level=3; p.weaponLevels.ar=4; p.operatorLevels.assault=3; p.xp=39; p.threat=2; BP.saveNow(); BP.G.save.selectedOperator='assault'; })()''')
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(350)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(350)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(900)
    print('start', pg.evaluate('({pos:[BP.G.player.pos.x,BP.G.player.pos.z], mode:BP.G.mode, yaw:BP.G.player.yaw})'))
    for label, yaw, key in [('S_yaw0', 0.0, 'KeyS'), ('W_yaw0', 0.0, 'KeyW'), ('D_yaw0', 0.0, 'KeyD'), ('A_yaw0', 0.0, 'KeyA')]:
        pg.evaluate(f'''(() => {{ __BP.qaLook({yaw}, 0); __BP.qaKey('{key}', true); __BP.qaStep(1.0); __BP.qaKey('{key}', false); }})()''')
        print(label, pg.evaluate('[+BP.G.player.pos.x.toFixed(2), +BP.G.player.pos.z.toFixed(2)]'))
