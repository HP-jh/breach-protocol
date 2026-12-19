import sys, json
sys.path.insert(0, '/home/user/.doubao/agent_mode/workspace/.skills/html/scripts')
from shot import open_page
ROOT='/home/user/Doubao/chats/38460664062780162'
L='file://'+ROOT+'/BREACH_PROTOCOL.html?lang=zh'
HELP = """window.__airStep = function(sec, hold, just) { hold=hold||[]; for (const k of hold) BP.Input.keys.add(k); for (const k of (just||[])) BP.Input.justKeys.add(k); let left=sec,n=0; while(left>1e-6&&n<8000){ const dt=Math.min(1/30,left); BP.G.time+=dt; BP.G.runTime+=dt; BP.G.player.update(dt); if(BP.G.airWarActive) BP.AirWar.update(dt); BP.Director.update(dt); BP.FX.update(dt); BP.Input.endFrame(); left-=dt;n++; if(!BP.G.airWarActive && BP.G.mode!=='playing') break;} for(const k of hold) BP.Input.keys.delete(k); return __BP.errors.slice(-2); };
window.__start = function(wave){ try{ BP.Director.reset(); }catch(e){} BP.G.qaBypassLock=true; if(BP.AirWar.active) BP.AirWar.abort(); BP.AirWar.start('j20'); BP.AirWar.qaSkipTakeoff(); __airStep(0.1, []); if(wave) { BP.AirWar.qaSpawnWave(wave); __airStep(0.05, []); } };"""
with open_page(L, width=1366, height=820) as pg:
    pg.wait_for_timeout(1400)
    pg.evaluate(HELP)
    print('boot', pg.evaluate("({v:BP.VERSION, errs:__BP.errors, ah:!!BP.AirHud, m:!!BP.AirWarUI, missions: Object.keys(BP.AirWarUI.MISSION_DEFS||{}).length})"))
    def reset():
        pg.goto(L); pg.wait_for_timeout(1300); pg.evaluate(HELP)
    # A: BVR progressive lock
    r = pg.evaluate("""(() => { __start(4); const v=BP.G.player.vehicleRef, p=BP.G.player; let e=BP.G.enemies.find(x=>x.alive); e.update=function(){}; e.pos.set(0, 140, -300); p.pos.set(0, 130, -180); p.yaw=0; p.pitch=0; v.yaw=Math.PI; v.airState='air'; v.speedCur=45; v.pos.set(0,130,-180);
      const out={}; out.before={n:v.secAmmo}; BP.Input.adsDown=true; __airStep(0.25, []); out.t025={n:v.secAmmo, pct:+(v.awLockT/v.awLockDur).toFixed(2), hold:v.awLockHold, lk:!!v.awLockTarget, dur:+v.awLockDur.toFixed(2), hud:!!document.querySelector('#awHud')&&getComputedStyle(document.querySelector('#awHud')).display};
      __airStep(0.5, []); out.t075={n:v.secAmmo, pct:+(v.awLockT/v.awLockDur).toFixed(2)};
      __airStep(0.7, []); out.launched={n:v.secAmmo, cd:+v.secondaryCd.toFixed(2), msg:document.getElementById('toast')&&document.getElementById('toast').textContent};
      BP.Input.adsDown=false; __airStep(0.1, []);
      out.hudKids={mk:document.querySelectorAll('#awMarkers .aw-mk').length, radar:!!document.getElementById('awRadar'), card:document.getElementById('awCard')&&document.getElementById('awCard').className};
      return out; })()""")
    print('A_lock', json.dumps(r, ensure_ascii=False))
    reset()
    # B: AB fuel drain/recharge
    r = pg.evaluate("""(() => { __start(4); const v=BP.G.player.vehicleRef; v.speedCur=40; v.throttle=0.7; const a0=v.abFuel; __airStep(1.2, ['KeyW','ShiftLeft']); const a1=v.abFuel, sp1=v.speedCur; __airStep(1.5, []); const a2=v.abFuel, sp2=v.speedCur; __airStep(3.0, []); const a3=v.abFuel; return {a0:+a0.toFixed(2), a1:+a1.toFixed(2), sp1:+sp1.toFixed(1), a2:+a2.toFixed(2), sp2:+sp2.toFixed(1), a3:+a3.toFixed(2)}; })()""")
    print('B_ab', json.dumps(r, ensure_ascii=False))
    reset()
    # C: wave1 strike AI flies to AEGIS and bombs base
    r = pg.evaluate("""(() => { __start(1); const aw=BP.AirWar; const out={hp0:aw.baseHp, roles:BP.G.enemies.map(e=>e._aw&&e._aw.role), dist0:BP.G.enemies.map(e=>+Math.hypot(e.pos.x+26, e.pos.z+46).toFixed(0))}; const v=BP.G.player.vehicleRef; v.pos.set(0,200,300); // park far away
      for(let i=0;i<26 && aw.baseHp>=100 && aw.active;i++){ __airStep(0.5, []); if(i===10) out.dist10=BP.G.enemies.map(e=>+Math.hypot(e.pos.x+26, e.pos.z+46).toFixed(0)); }
      out.hp1=aw.baseHp; out.baseHits=aw.stats&&aw.stats.baseHits; out.t=+BP.G.runTime.toFixed(1); out.warn=document.getElementById('awWarn')&&document.getElementById('awWarn').textContent;
      for(let i=0;i<40 && aw.active && aw.baseHp>0;i++) __airStep(0.5, []);
      out.hp2=aw.baseHp; out.active=aw.active; out.mode=BP.G.mode; out.reason=aw._failReason||(BP.G.airWarResult&&BP.G.airWarResult.reason); out.res=BP.G.airWarResult&&{win:BP.G.airWarResult.win, reason:BP.G.airWarResult.reason, baseHp:BP.G.airWarResult.baseHp}; return out; })()""")
    print('C_strike', json.dumps(r, ensure_ascii=False))
    reset()
    # D: wave3 VIP + hunter targeting + damageVip
    r = pg.evaluate("""(() => { __start(3); const aw=BP.AirWar; const out={vip:aw.vip&&{hp:aw.vip.hp, alive:aw.vip.alive, pos:[+aw.vip.pos.x.toFixed(0),+aw.vip.pos.y.toFixed(0),+aw.vip.pos.z.toFixed(0)]}, enemies:BP.G.enemies.map(e=>({n:e.displayName, r:e._aw&&e._aw.role, tg:e._aw&&e._aw.targetKind}))}; const v=BP.G.player.vehicleRef; v.pos.set(0,200,300);
      let sawVipRocket=false, t=0; for(let i=0;i<50 && aw.vip.alive;i++){ __airStep(0.5, []); const rk=(BP.Director.rockets||[]).find(x=>x.target&&x.target.isAwVip); if(rk) sawVipRocket=true; t++; }
      out.sawVipRocket=sawVipRocket; out.vipAfter={hp:Math.round(aw.vip.hp), alive:aw.vip.alive}; out.secs=+(t*0.5).toFixed(1); out.vipWarn=document.getElementById('awWarn')&&document.getElementById('awWarn').textContent;
      aw.damageVip(99999); out.vipLost=aw.vipLost; out.vipAlive=aw.vip.alive; out.score=aw.score; return out; })()""")
    print('D_vip', json.dumps(r, ensure_ascii=False))
    reset()
    # E: wave5 datalink & wave6 boss phases
    r = pg.evaluate("""(() => { __start(5); const aw=BP.AirWar; const out={en:BP.G.enemies.map(e=>({n:e.displayName, r:e._aw&&e._aw.role})), dl:aw.datalinkUp, e7:!!BP.G.enemies.find(e=>e._aw&&e._aw.isAwacs)}; const e7=BP.G.enemies.find(e=>e._aw&&e._aw.isAwacs); if(e7){ e7.takeDamage(99999,'body',{weapon:{pen:1,name:'test'}}); } __airStep(0.2, []); out.dl2=aw.datalinkUp; out.dlDownT=+aw.datalinkDownT.toFixed(1); out.waveClearedMaybe=aw.wave; return out; })()""")
    print('E_datalink', json.dumps(r, ensure_ascii=False))
    r = pg.evaluate("""(() => { __start(6); const aw=BP.AirWar; const boss=BP.G.enemies.find(e=>e._aw&&e._aw.isBoss); const out={boss:!!boss, n0:BP.G.enemies.length, hp0:boss&&Math.round(boss.hp), max:boss&&Math.round(boss.maxHp), phase:boss&&boss._aw.phase}; if(boss){ boss.takeDamage(boss.maxHp*0.36,'body',{weapon:{pen:1,name:'test'}}); __airStep(0.1, []); out.n1=BP.G.enemies.length; out.phase1=boss._aw.phase; out.debuff=+aw.lockDebuffT.toFixed(1); boss.takeDamage(boss.maxHp*0.34,'body',{weapon:{pen:1,name:'test'}}); __airStep(0.1, []); out.phase2=boss._aw.phase; out.rage=!!boss._aw.rage; boss.takeDamage(99999,'body',{weapon:{pen:1,name:'test'}}); __airStep(0.15, []); out.bossDown=aw._bossDown; out.alive=BP.G.enemies.filter(e=>e.alive).length; } return out; })()""")
    print('F_boss', json.dumps(r, ensure_ascii=False))
    print('errs', pg.evaluate("__BP.errors.slice(-5)"))
