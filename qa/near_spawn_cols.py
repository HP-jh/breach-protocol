import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
TEST_JS = '''(pt) => {
  const p=BP.G.player, x=pt[0], z=pt[1];
  const cols=BP.G.world.colliders.filter(c=>c.solid&&c.kind!=='roof'&&c.kind!=='elevated'&&c.kind!=='step'&&c.maxY>0.5&&c.minY<1.7);
  let hit=cols.some(c=>x>c.minX-0.5&&x<c.maxX+0.5&&z>c.minZ-0.5&&z<c.maxZ+0.5);
  const moves=[];
  for(const yaw of [Math.PI,0,1.57,-1.57]){
    p.pos.x=x;p.pos.z=z;p.vel&&p.vel.set(0,0,0);
    window.__BP.qaLook(yaw,0); window.__BP.qaKey('KeyW',true); window.__BP.qaStep(0.4); window.__BP.qaKey('KeyW',false);
    moves.push(+Math.hypot(p.pos.x-x,p.pos.z-z).toFixed(2));
  }
  p.pos.x=x;p.pos.z=z;
  const path=BP.navFindPath({x,z},{x:24,z:27});
  return {cand:[x,z], hit, moves, pathLen:path?path.length:null, pathFirst:path?path[0]:null};
}'''
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1100, height=700) as pg:
    pg.wait_for_timeout(900)
    pg.evaluate("__BP.qaStart('blackout',{ins:0,unlockAll:true,lockBypass:true})")
    o = pg.evaluate('''(() => { const cs=BP.G.world.colliders.filter(c=>c.solid && c.kind!=='roof').filter(c=>{const x=(c.minX+c.maxX)/2,z=(c.minZ+c.maxZ)/2; return (Math.abs(x-23)<7&&Math.abs(z-19)<8)||(Math.abs(x+13)<7&&Math.abs(z-25)<8)||(Math.abs(x-44)<7&&Math.abs(z-21)<8);}).map(c=>({k:c.kind,x:+((c.minX+c.maxX)/2).toFixed(1),z:+((c.minZ+c.maxZ)/2).toFixed(1),w:+(c.maxX-c.minX).toFixed(1),d:+(c.maxZ-c.minZ).toFixed(1),top:+c.top.toFixed(1)})); return cs; })()''')
    print(json.dumps(o, ensure_ascii=False))
    cands = {'cmd_north':[(22,18.5),(23,19.0),(21.5,18.5)], 'yard_west':[(-13,24.5),(-11,25),(-13,23.8)], 'cmd_east':[(44,22),(46.5,21.5),(41.5,22)]}
    for k,arr in cands.items():
        for pt in arr:
            print(k, pg.evaluate(TEST_JS, pt))
