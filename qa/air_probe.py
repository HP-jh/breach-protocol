import sys, json, math
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1280, height=800) as pg:
    pg.wait_for_timeout(1400)
    print(pg.evaluate("(() => { const p=BP.G.save.progress; p.completed={silent:true,harbor:true,blackout:true}; p.squadSize=18; p.playerSlot=0; p.threat=3; BP.setSquadSize(18); return __BP.qaStart('tidal',0,{lockBypass:true}); })()"), flush=True)
    pg.wait_for_timeout(500)
    for k in range(4):
        print('adv', k, pg.evaluate("__BP.qaAdvanceStage()"), flush=True)
        pg.evaluate("__BP.qaStep(0.2)")
    print('stage', pg.evaluate("({si:BP.Director.stageIndex,type:BP.Director.stage.type,airs:(BP.Director.airTargets||[]).map(e=>[e.displayName,Math.round(e.hp),e.pos.x.toFixed(1),e.pos.z.toFixed(1)]),veh:__BP.qaVehicles(),pos:[BP.G.player.pos.x,BP.G.player.pos.z]})"), flush=True)
    # board island heli (nearest to 128,76)
    print('board', pg.evaluate("(() => { const p=BP.G.player; const vs=BP.G.vehicles; let bi=-1,bd=1e9; vs.forEach((v,i)=>{ if(v.alive&&v.type==='heli'){const d=Math.hypot(v.pos.x-128,v.pos.z-76); if(d<bd){bd=d;bi=i;}}}); return {bi,ok:bi>=0?__BP.qaBoardVehicle(bi):false}; })()"), flush=True)
    pg.evaluate("__BP.qaStep(0.2)")
    print('in', pg.evaluate("({veh:BP.G.player.vehicleRef&&BP.G.player.vehicleRef.type,ammo:BP.G.player.vehicleRef&&BP.G.player.vehicleRef.ammo,air:(BP.Director.airTargets||[]).map(e=>e.displayName)})"), flush=True)
    JS = r'''
    (() => {
      const B = window.__air = { prev: new Map(), vel: new Map(), t: 0, shots: 0, rg: 0 };
      function norm(a){while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;}
      function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
      B.step = function(dt){
        const BP=window.BP, G=BP.G, p=G.player, v=p.vehicleRef, now=G.runTime;
        for (const e of G.enemies) { if(!e.alive){continue;} const pr=B.prev.get(e.id); if(pr && now-pr.t>0.015 && now-pr.t<0.4) B.vel.set(e.id,{x:(e.pos.x-pr.x)/(now-pr.t),y:(e.pos.y-pr.y)/(now-pr.t),z:(e.pos.z-pr.z)/(now-pr.t)}); B.prev.set(e.id,{x:e.pos.x,y:e.pos.y,z:e.pos.z,t:now}); }
        let list=(BP.Director.airTargets||[]).filter(e=>e.alive);
        if(!list.length){ __BP.qaFire(false); return {air:0, done:true}; }
        list.sort((a,b)=>Math.hypot(a.pos.x-v.pos.x,a.pos.z-v.pos.z)-Math.hypot(b.pos.x-v.pos.x,b.pos.z-v.pos.z));
        const tgt=list[0]; const vel=B.vel.get(tgt.id)||{x:0,y:0,z:0};
        let ox=v.pos.x, oy=v.pos.y+0.2, oz=v.pos.z;
        let px=tgt.pos.x, py=tgt.pos.y, pz=tgt.pos.z;
        let t=Math.hypot(px-ox,py-oy,pz-oz)/175;
        for(let k=0;k<3;k++){ const nx=px+vel.x*t, ny=py+vel.y*t, nz=pz+vel.z*t; t=Math.hypot(nx-ox,ny-oy,nz-oz)/175; }
        const lx=px+vel.x*t, ly=py+vel.y*t+0.5*0.8*t*t, lz=pz+vel.z*t;
        const wantYaw=Math.atan2(-(lx-v.pos.x), -(lz-v.pos.z));
        const len=Math.hypot(lx-v.pos.x,ly-(v.pos.y+0.2),lz-v.pos.z)||1;
        const wantPitch=Math.asin(clamp((ly-(v.pos.y+0.2))/len,-1,1));
        const dy=norm(wantYaw-p.yaw), dp=wantPitch-p.pitch;
        const maxY=260*Math.PI/180*dt, maxP=150*Math.PI/180*dt;
        const ynew=p.yaw+(Math.abs(dy)<=maxY?dy:Math.sign(dy)*maxY);
        const pnew=p.pitch+(Math.abs(dp)<=maxP?dp:Math.sign(dp)*maxP);
        __BP.qaLook(norm(ynew), clamp(pnew,-0.72,0.72));
        const err=Math.hypot(norm(wantYaw-p.yaw), wantPitch-p.pitch)*180/Math.PI;
        const d=Math.hypot(px-v.pos.x,py-v.pos.y,pz-v.pos.z);
        if(err<7 && d<220) __BP.qaFire(true); else __BP.qaFire(false);
        if(v.lockWarn && v.flareCd<=0 && v.flares>0){ __BP.qaKey('KeyC',true); }
        const ad = false;
        if(ad) __BP.qaAds(true);
        // altitude hover around target
        __BP.qaKey('Space', v.pos.y < clamp(ly-2, 12, 30));
        __BP.qaKey('ControlLeft', v.pos.y > clamp(ly+4, 20, 40));
        __BP.qaStep(dt);
        __BP.qaKey('KeyC',false); __BP.qaAds(false);
        B.t += dt;
        return {air:list.length, tgt:tgt.displayName, d:+d.toFixed(1), err:+err.toFixed(1), tv:[+vel.x.toFixed(1),+vel.y.toFixed(1),+vel.z.toFixed(1)], tpos:[+px.toFixed(1),+py.toFixed(1),+pz.toFixed(1)], lead:[+lx.toFixed(1),+ly.toFixed(1),+lz.toFixed(1)], vpos:[+v.pos.x.toFixed(1),+v.pos.y.toFixed(1),+v.pos.z.toFixed(1)], yaw:+p.yaw.toFixed(2), pitch:+p.pitch.toFixed(2), want:[+wantYaw.toFixed(2),+wantPitch.toFixed(2)], thp:Math.round(tgt.hp), vhp:Math.round(v.hp), vammo:v.ammo, scd:+v.secondaryCd.toFixed(2), flares:v.flares, fired:B.fired, hp:Math.round(p.hp), shots:G.stats.playerHeliShots, rockets:(G.rockets||[]).length};
      };
    })();
    '''
    pg.evaluate(JS)
    for i in range(500):
        r = pg.evaluate("window.__air.step(0.1)")
        if i % 20 == 0 or r.get('done'):
            print(i, r, flush=True)
        if r.get('done'): break
    print('end', pg.evaluate("({errs:__BP.errors.slice(0,2), stage:BP.Director.stageIndex, air:(BP.Director.airTargets||[]).map(e=>[e.displayName,e.alive,Math.round(e.hp)]), pdead:BP.G.player.dead, vhp:BP.G.player.vehicleRef&&Math.round(BP.G.player.vehicleRef.hp)})"), flush=True)
    print('pg errors', pg.errors[:2])