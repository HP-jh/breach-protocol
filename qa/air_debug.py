import sys, json, time, math
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
BOT=open(ROOT+'/qa/bot_js_extracted.js').read()
with open_page('file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh', width=1280, height=800) as pg:
    pg.wait_for_timeout(1400)
    pg.evaluate("(() => { const p=BP.G.save.progress; p.completed={silent:true,harbor:true,blackout:true}; p.squadSize=18; p.playerSlot=0; p.threat=3; BP.setSquadSize(18); return __BP.qaStart('tidal',0,{lockBypass:true}); })()")
    pg.wait_for_timeout(500)
    for k in range(4):
        pg.evaluate("__BP.qaAdvanceStage()"); pg.evaluate("__BP.qaStep(0.2)")
    pg.evaluate("(() => { const vs=BP.G.vehicles; let bi=-1,bd=1e9; vs.forEach((v,i)=>{ if(v.alive&&v.type==='heli'){const d=Math.hypot(v.pos.x-128,v.pos.z-76); if(d<bd){bd=d;bi=i;}}}); return bi>=0?__BP.qaBoardVehicle(bi):false; })()")
    pg.evaluate("__BP.qaStep(0.2)")
    pg.evaluate(BOT)
    miss=[]; details=[]
    for i in range(260):
        r=pg.evaluate("window.__bot.run(0.1, 3)")
        for l in r.get('logs',[]):
            if '空战' in l: print(f"[{r['sim']}] {l}", flush=True)
        dbg=pg.evaluate("""(() => {
          const G=BP.G, p=G.player, out=[];
          const air=G.enemies.filter(e=>e.alive&&(e.isHeli||e.isJet));
          for (const r of (G.rockets||[])) {
            if (r.kind!=='heliMG') continue;
            const sp=Math.hypot(r.vel.x,r.vel.y,r.vel.z);
            for (const e of air) {
              const rx=e.pos.x-r.pos.x, ry=e.pos.y-r.pos.y, rz=e.pos.z-r.pos.z;
              const t=(rx*r.vel.x+ry*r.vel.y+rz*r.vel.z)/(sp*sp);
              if (t<0||t>0.45) continue;
              const cx=rx-r.vel.x*t, cy=ry-r.vel.y*t, cz=rz-r.vel.z*t;
              const d=Math.hypot(cx,cy,cz);
              out.push({d:+d.toFixed(2), t:+t.toFixed(3), dist:+Math.hypot(rx,ry,rz).toFixed(1), tgt:e.displayName.slice(0,12), kind:e.isJet?'jet':'heli', hp:Math.round(e.hp)});
            }
          }
          return out;
        })()""")
        for d in dbg: miss.append(d)
        if i%10==5: print('  state', {k:r.get(k) for k in ['sim','vhp','airLeft','hp','veh']}, 'samples', len(dbg), flush=True)
        if r.get('dead') or r.get('done'): break
    miss.sort(key=lambda x:x['d'])
    print('N',len(miss),'min10',miss[:10])
    print('under3.4', sum(1 for x in miss if x['d']<3.4), 'under8', sum(1 for x in miss if x['d']<8), 'median', miss[len(miss)//2] if miss else None)
    print('end', pg.evaluate("({air:(BP.Director.airTargets||[]).map(e=>[e.displayName,e.alive,Math.round(e.hp)]), vhp: BP.G.player.vehicleRef&&BP.G.player.vehicleRef.hp})"), flush=True)
