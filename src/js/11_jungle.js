// ============================================================================
// 11_jungle.js — v6 OP-04 jungle hazards: command-detonated IEDs along the trail
// ============================================================================
(function () {
  'use strict';
  const BP = window.BP, G = BP.G;
  const Input = BP.Input;
  const IED_POS = [[103.6, 73.0], [108.6, 66.9], [110.4, 70.8], [118.6, 70.6], [125.8, 71.2], [129.0, 80.8], [124.6, 86.8]];
  let sharedMats = null;
  function mats() {
    if (sharedMats) return sharedMats;
    sharedMats = {
      box: new THREE.MeshStandardMaterial({ color: 0x23271f, roughness: 0.82, metalness: 0.25 }),
      wire: new THREE.MeshStandardMaterial({ color: 0x8b3b22, roughness: 0.7, metalness: 0.2 }),
      amber: new THREE.MeshBasicMaterial({ color: 0xffb13c, toneMapped: false }),
      red: new THREE.MeshBasicMaterial({ color: 0xff3c24, toneMapped: false }),
      off: new THREE.MeshBasicMaterial({ color: 0x1a1208, toneMapped: false })
    };
    return sharedMats;
  }
  function makeMesh(x, z) {
    const M = mats();
    const root = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.19, 0.32), M.box); box.position.y = 0.10; root.add(box);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.2), M.wire); plate.position.set(0, 0.205, 0); root.add(plate);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), M.amber); light.position.set(0.1, 0.245, 0.04); root.add(light);
    // a couple of tripwire markers / stakes so it reads from a few meters away
    for (const sx of [-0.55, 0.55]) {
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 5), M.wire); stake.position.set(sx, 0.21, 0.1); root.add(stake);
    }
    root.position.set(x, 0.045, z);
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return { root, light };
  }

  const Jungle = {
    ieds: [], prompt: '', defusing: false, warnT: 0,
    clear() {
      if (G.world && G.world.scene) {
        for (const ied of (G.ieds || [])) if (ied.root && ied.root.parent) ied.root.parent.remove(ied.root);
      }
      G.ieds = []; this.ieds = []; this.prompt = ''; this.defusing = false;
    },
    reset() { this.clear(); },
    prepare(missionDef) {
      this.clear();
      if (!missionDef || missionDef.id !== 'tidal' || !G.world || !G.world.scene) return;
      const scene = G.world.scene;
      for (const [x, z] of IED_POS) {
        const m = makeMesh(x, z);
        scene.add(m.root);
        this.ieds.push({ x, z, root: m.root, light: m.light, armed: true, triggered: false, fuse: 0, defuseT: 0, blink: Math.random() * 6.28, removed: false });
      }
      G.ieds = this.ieds;
    },
    detonate(ied) {
      ied.armed = false; ied.triggered = false; ied.removed = true;
      if (ied.root) ied.root.visible = false;
      const pos = { x: ied.x, y: 0.55, z: ied.z };
      const R = 5.5;
      FX.explosion(pos, 5.5);
      FX.sparkBurst({ x: ied.x, y: 0.4, z: ied.z }, { x: 0, y: 1, z: 0 }, 22, 0xc7a16a, 8, 0.09, 5, 0.9, 0.7);
      try { const sp = AudioSys.spatial(pos); AudioSys.explosion(sp.pan, sp.dist); } catch (e) { }
      if (G.stats) G.stats.iedsTriggered = (G.stats.iedsTriggered || 0) + 1;
      const p = G.player;
      // player (in vehicle → reduced damage through armor)
      if (p && !p.dead) {
        const d = Math.hypot(p.pos.x - ied.x, p.pos.z - ied.z);
        if (d < R + 1.1) {
          const f = Math.max(0.18, 1 - d / (R + 1.1));
          let dmg = 55 * f; if (p.vehicleRef) dmg *= 0.5;
          p.takeDamage(dmg, pos, { zone: 'body' });
          p.shake = Math.min(1, (p.shake || 0) + 0.55 * f);
        }
      }
      // allies
      for (const a of G.allies) {
        if (!a.alive || a.downed) continue;
        const d = Math.hypot(a.pos.x - ied.x, a.pos.z - ied.z);
        if (d < R) a.takeDamage(55 * Math.max(0.15, 1 - d / R) * 0.9, pos);
      }
      // enemies (insurgents caught in their own trap)
      for (const e of G.enemies) {
        if (!e.alive || e.def.fly || e.isBoat || e.isHeli || e.isJet) continue;
        const d = Math.hypot(e.pos.x - ied.x, e.pos.z - ied.z);
        if (d < R) e.takeDamage(70 * Math.max(0.15, 1 - d / R), 'chest', { weapon: { name: '丛林诡雷', pen: 0.55 }, sourceType: 'explosion' });
      }
      BP.toast && BP.toast('诡雷起爆！', 'danger', 2200);
    },
    update(dt) {
      this.prompt = ''; this.defusing = false;
      const p = G.player; if (!p || !this.ieds.length) return;
      const M = mats();
      let nearest = null, nearestD = 1e9;
      for (const ied of this.ieds) {
        if (ied.removed) continue;
        ied.blink += dt * (ied.triggered ? 46 : 3.2);
        if (ied.triggered) {
          ied.fuse -= dt;
          ied.light.material = (Math.sin(ied.blink) > 0) ? M.red : M.off;
          if (ied.fuse <= 0) { this.detonate(ied); continue; }
        } else if (ied.armed) {
          ied.light.material = (Math.sin(ied.blink) > 0.55) ? M.amber : M.off;
          // close-range blink warning when the player approaches
          const dp = Math.hypot(p.pos.x - ied.x, p.pos.z - ied.z);
          if (dp < 7.5 && !ied._warned && !p.dead) { ied._warned = true; BP.toast && BP.toast('前方有可疑装置 · 靠近 3.4m 内按住 F 拆除', 'warn', 2400); }
          if (dp < 3.4 && !p.vehicleRef && !p.dead) {
            if (nearestD > dp) { nearest = ied; nearestD = dp; }
          }
          // proximity triggers (foot only for player; vehicles trigger at 3.2 m)
          let trigger = false;
          if (!p.dead) {
            if (p.vehicleRef) { if (Math.hypot(p.vehicleRef.pos.x - ied.x, p.vehicleRef.pos.z - ied.z) < 3.2) trigger = true; }
            else if (dp < 2.1) trigger = true;
          }
          // squad engineers call out nearby IEDs instead of blindly tripping them (keeps AI pathing from wasting the trap)
          if (!trigger) for (const a of G.allies) { if (a.alive && !a.downed && Math.hypot(a.pos.x - ied.x, a.pos.z - ied.z) < 3.0 && !ied._allyWarn) { ied._allyWarn = true; if (G.player && Math.hypot(G.player.pos.x - ied.x, G.player.pos.z - ied.z) < 18) BP.toast && BP.toast('队友提醒：这附近有诡雷绊线，注意脚下！', 'warn', 2200); break; } }
          if (!trigger) for (const e of G.enemies) { if (e.alive && !e.def.fly && !e.isBoat && !e.isHeli && !e.isJet && e.speed !== undefined && Math.hypot(e.pos.x - ied.x, e.pos.z - ied.z) < 1.2) { trigger = true; break; } }
          if (trigger) {
            ied.triggered = true; ied.fuse = 0.55; ied.defuseT = 0;
            BP.toast && BP.toast('诡雷已触发！快离开爆炸范围！', 'danger', 1500);
            try { AudioSys.radio(); } catch (e) { }
          }
        }
      }
      // player defusal takes priority when standing inside 3.4 m and holding F
      if (nearest) {
        this.prompt = `按住 F 拆除诡雷（${Math.round(Math.min(1, nearest.defuseT / 0.42) * 100)}%）`;
        if (Input.down('KeyF') && !p.vehicleRef) {
          nearest.defuseT += dt; this.defusing = true;
          nearest.light.material = (Math.sin(G.time * 34) > 0) ? M.red : M.off;
          if (nearest.defuseT >= 0.42) {
            nearest.armed = false; nearest.removed = true; nearest.root.visible = false;
            if (G.stats) G.stats.iedsDefused = (G.stats.iedsDefused || 0) + 1;
            BP.toast && BP.toast('诡雷已安全拆除', 'good', 2000);
            try { AudioSys.pickup && AudioSys.pickup(); } catch (e) { }
            this.defusing = false; this.prompt = '诡雷已拆除';
          }
        } else if (nearest.defuseT > 0) nearest.defuseT = Math.max(0, nearest.defuseT - dt * 1.5);
      }
    }
  };
  BP.Jungle = Jungle;
})();
