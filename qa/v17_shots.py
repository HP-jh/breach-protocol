import sys, os
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'; L='file://'+ROOT+'/BREACH_PROTOCOL.html'; S=ROOT+'/screenshots'
with open_page(L+'?lang=zh', width=1366, height=820) as pg:
    pg.wait_for_timeout(1600)
    pg.evaluate("(() => { const pr=BP.G.save.progress; pr.completed={silent:true,harbor:true,blackout:true}; pr.squadSize=14; pr.playerSlot=0; BP.setSquadSize(14); BP.setPlayerSlot(0); return __BP.qaStart('silent',0,{lockBypass:true}); })()")
    pg.wait_for_timeout(600)
    pg.evaluate("BP.G.player.cp=7; BP.G.player.hp=9999; BP.G.player.maxHp=9999; BP.G.player.armor=200;")
    # 1 command wheel 14-man 3 teams (A/B/C)
    pg.evaluate("BP.openCommandWheel()"); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{S}/v17_zh_command_wheel.png')
    # 2 tactical overlay with big map
    pg.evaluate("BP.handleEscapeKey(); __BP.qaOpenTactical()"); pg.wait_for_timeout(700)
    print('tac', pg.evaluate("(() => { const btns=[...document.querySelectorAll('.tac-order-btn')]; const map=document.querySelector('#tacCanvas')||document.querySelector('.tac-map-wrap canvas'); const head=document.querySelector('.tac-head'); return {btns:btns.length, labels:btns.map(b=>b.innerText.replace(/\\n/g,'|')), map:map?map.getBoundingClientRect().toJSON():null, head:head?head.getBoundingClientRect().toJSON():null, errs:__BP.errors.slice(-2)}; })()"), flush=True)
    pg.screenshot(path=f'{S}/v17_zh_tactical_map.png')
    # 3 back to play, teleport northwatch, wait discovery toast
    pg.evaluate("BP.handleEscapeKey(); __BP.qaTeleport(228,128)"); pg.wait_for_timeout(450)
    pg.evaluate("BP.G.player.yaw=0.9; BP.G.player.pitch=-0.08; if(BP.G.player.vehicleRef) BP.VehicleSys.exitVehicle&&BP.VehicleSys.exitVehicle();"); pg.wait_for_timeout(300)
    print('outer', pg.evaluate("({onLand:BP.onLand(228,128), chunk:BP.WorldChunks.stats(), disc:BP.G.world.discovered, cp:BP.G.player.cp, hs:document.querySelector('#hsChunks')?.innerText, hudc2:document.querySelector('.hud-c2')?.getBoundingClientRect().toJSON(), errs:__BP.errors.slice(-2)})"), flush=True)
    pg.screenshot(path=f'{S}/v17_zh_outer_island.png')
    # 4 harbor tactical map full (new mission map)
    pg.evaluate("__BP.qaStart('harbor',0,{lockBypass:true})"); pg.wait_for_timeout(500)
    pg.evaluate("BP.G.player.hp=9999; BP.G.player.maxHp=9999; __BP.qaOpenTactical()"); pg.wait_for_timeout(600)
    pg.screenshot(path=f'{S}/v17_zh_tactical_harbor.png')
# en command wheel + tactical
with open_page(L+'?lang=en', width=1366, height=820) as pg:
    pg.wait_for_timeout(1600)
    pg.evaluate("(() => { const pr=BP.G.save.progress; pr.completed={silent:true,harbor:true,blackout:true}; pr.squadSize=10; pr.playerSlot=0; BP.setSquadSize(10); BP.setPlayerSlot(0); return __BP.qaStart('silent',0,{lockBypass:true}); })()")
    pg.wait_for_timeout(500)
    pg.evaluate("BP.openCommandWheel()"); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{S}/v17_en_command_wheel.png')
    pg.evaluate("BP.handleEscapeKey(); __BP.qaOpenTactical()"); pg.wait_for_timeout(600)
    pg.screenshot(path=f'{S}/v17_en_tactical_map.png')
    print('en errs', pg.evaluate("__BP.errors.slice(-3)"), flush=True)
