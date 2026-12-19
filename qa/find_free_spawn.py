import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
JS = r'''
(() => {
  const BP=window.BP, G=BP.G, p=G.player;
  const cols=G.world.colliders.filter(c=>c.solid && c.kind!=='roof' && c.kind!=='elevated' && c.kind!=='step' && c.maxY>0.5 && c.minY<1.7);
  const targets=[{id:'cmd_north',x:23,z:17.4,yaw:Math.PI},{id:'yard_west',x:-13,z:25,yaw:-1.66},{id:'cmd_east',x:44,z:20,yaw:2.03}];
  const res=[];
  for(const t of targets){
    let best=null;
    for(let r=0.5;r<=5;r+=0.5){
      for(let a=0;a<16;a++){
        const x=t.x+Math.cos(a/16*Math.PI*2)*r, z=t.z+Math.sin(a/16*Math.PI*2)*r;
        if(!BP.navNearestFree) continue;
        const nf=BP.navNearestFree(x,z); if(!nf || Math.hypot(nf.x-x,nf.z-z)>0.6) continue;
        let hit=false;
        for(const c of cols){ if(x>c.minX-0.55 && x<c.maxX+0.55 && z>c.minZ-0.55 && z<c.maxZ+0.55){ hit=true; break; } }
        if(hit) continue;
        // also check floor land via nav cell? movement test
        p.pos.x=x; p.pos.z=z; p.vel&&p.vel.set(0,0,0);
        let ok=0; const moves=[];
        for(const yaw of [t.yaw,t.yaw+Math.PI,t.yaw-Math.PI/2,t.yaw+Math.PI/2]){
          p.pos.x=x; p.pos.z=z; if(p.vel)p.vel.set(0,0,0);
          window.__BP.qaLook(yaw,0); window.__BP.qaKey('KeyW',true); window.__BP.qaStep(0.35); window.__BP.qaKey('KeyW',false);
          const d=Math.hypot(p.pos.x-x,p.pos.z-z); moves.push(+d.toFixed(2)); if(d>0.6) ok++;
        }
        if(ok>=2){ const score=r + (ok===4?0:0.3); if(!best||score<best.score) best={x:+x.toFixed(2),z:+z.toFixed(2),r:+r.toFixed(1),ok,moves,distToOrig:+Math.hypot(x-t.x,z-t.z).toFixed(2)}; }
      }
      if(best) break;
    }
    res.push({id:t.id, orig:[t.x,t.z], best});
  }
  return res;
})()
'''
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1100, height=700) as pg:
    pg.wait_for_timeout(1000)
    print(pg.evaluate("__BP.qaStart('blackout',{ins:0,unlockAll:true,lockBypass:true})"))
    print(json.dumps(pg.evaluate(JS), ensure_ascii=False, indent=1))
    print('has navNearestFree', pg.evaluate('typeof BP.navNearestFree'))
