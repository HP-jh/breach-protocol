import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
MISSIONS = ['silent','harbor','blackout','tidal','tempest','fortress','skies']
JS = r'''
(() => {
  const BP=window.BP, G=BP.G;
  const insList = (BP.MISSIONS||[]).find(m=>m.id===G.mission)?.insertions || [];
  const out={mission:G.mission, insCount:insList.length, items:[]};
  const p=G.player;
  for(let i=0;i<insList.length;i++){
    const r=BP.__qaStartForProbe ? null : null;
  }
  const cols=G.world.colliders.filter(c=>c.solid && c.kind!=='roof' && c.kind!=='elevated' && c.kind!=='step' && c.maxY>0.5 && c.minY<1.7);
  const cur={x:p.pos.x,z:p.pos.z};
  for(const c of cols){ if(cur.x>c.minX-0.4 && cur.x<c.maxX+0.4 && cur.z>c.minZ-0.4 && cur.z<c.maxZ+0.4){ out.overlap={kind:c.kind,cx:+((c.minX+c.maxX)/2).toFixed(2),cz:+((c.minZ+c.maxZ)/2).toFixed(2),w:+(c.maxX-c.minX).toFixed(2),d:+(c.maxZ-c.minZ).toFixed(2),top:+c.top.toFixed(2)}; break; } }
  const dirs=[['forward',p.yaw],['back',p.yaw+Math.PI],['right',p.yaw-Math.PI/2],['left',p.yaw+Math.PI/2]];
  const moves={};
  for(const [name,yaw] of dirs){
    // restore to spawn
    p.pos.x=cur.x; p.pos.z=cur.z; p.vel.set(0,0,0);
    window.__BP.qaLook(yaw,0); window.__BP.qaKey('KeyW',true); window.__BP.qaStep(0.45); window.__BP.qaKey('KeyW',false);
    moves[name]=+Math.hypot(p.pos.x-cur.x,p.pos.z-cur.z).toFixed(2);
  }
  p.pos.x=cur.x; p.pos.z=cur.z; p.vel.set(0,0,0);
  out.moves=moves; out.free=Object.values(moves).some(v=>v>0.6);
  return out;
})()
'''
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1100, height=700) as pg:
    pg.wait_for_timeout(1200)
    rows=[]
    for mid in MISSIONS:
        # get insertion count via BP.MISSIONS
        n = pg.evaluate(f"((BP.MISSIONS.find(m=>m.id==='{mid}')||{{insertions:[1]}}).insertions||[1]).length")
        for idx in range(n):
            r = pg.evaluate(f"__BP.qaStart('{mid}', {{ins:{idx}, unlockAll:true, lockBypass:true}})")
            if not r.get('ok'):
                rows.append({'m':mid,'i':idx,'err':r}); continue
            info = pg.evaluate(JS)
            ins = pg.evaluate(f"BP.MISSIONS.find(m=>m.id==='{mid}').insertions[{idx}]")
            info.update({'m':mid,'i':idx,'id':ins.get('id'),'name':ins.get('name'),'spawn':[ins.get('x'),ins.get('z')]})
            rows.append(info)
            print(json.dumps(info, ensure_ascii=False), flush=True)
    open(ROOT + '/qa/insertion_check.json','w').write(json.dumps(rows, ensure_ascii=False, indent=1))
    print('BAD:', json.dumps([r for r in rows if not r.get('free')], ensure_ascii=False))
    print('errors', len(pg.errors), pg.errors[:2])
