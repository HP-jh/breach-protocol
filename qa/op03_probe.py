import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT = '/home/user/Doubao/chats/38460664062780162'
with open_page(ROOT + '/BREACH_PROTOCOL.html', width=1280, height=800) as pg:
    pg.wait_for_timeout(1200)
    pg.evaluate('''(() => { const p=BP.G.save.progress; p.completed.silent=true; p.completed.harbor=true; p.level=3; p.weaponLevels.ar=4; p.operatorLevels.assault=3; if(!p.unlockedOps.includes('recon'))p.unlockedOps.push('recon'); if(!p.unlockedOps.includes('expert'))p.unlockedOps.push('expert'); p.xp=39; p.threat=2; BP.saveNow(); })()''')
    pg.click('[data-action="enter-hub"]'); pg.wait_for_timeout(400)
    pg.click('[data-action="goto-deploy"]'); pg.wait_for_timeout(400)
    pg.click('[data-action="launch-mission"]'); pg.wait_for_timeout(900)
    out = pg.evaluate('''(() => {
      const p=BP.G.player, o=BP.G.objectivePos, st=BP.Director.stage;
      const path = BP.navFindPath({x:p.pos.x,z:p.pos.z},{x:o.x,z:o.z});
      const near = BP.G.world.colliders.filter(c=>c.solid && Math.abs((c.minX+c.maxX)/2-p.pos.x)<7 && Math.abs((c.minZ+c.maxZ)/2-p.pos.z)<10).map(c=>({k:c.kind,x:+((c.minX+c.maxX)/2).toFixed(1),z:+((c.minZ+c.maxZ)/2).toFixed(1),w:+(c.maxX-c.minX).toFixed(1),d:+(c.maxZ-c.minZ).toFixed(1),top:+c.top.toFixed(1),minY:+c.minY.toFixed(1),maxY:+c.maxY.toFixed(1),navBlock:c.navBlock}));
      return {pos:{x:p.pos.x,y:p.pos.y,z:p.pos.z}, obj:o, stage:{type:st.type,title:st.title,point:st.point,radius:st.radius,insertion:BP.G.deployInsertion}, path, near};
    })()''')
    print(json.dumps(out, ensure_ascii=False, indent=1))
    print('all paths:', pg.evaluate('''(() => { const p=BP.G.player; let res=[]; for(const z of [20,22,24,26,27]) for(const x of [22,23,24,25,26]) res.push([x,z,BP.navFindPath({x:p.pos.x,z:p.pos.z},{x,z})?BP.navFindPath({x:p.pos.x,z:p.pos.z},{x,z}).length:-1]); return res; })()'''))