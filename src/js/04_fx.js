/* ==========================================================================
   04_fx.js  Pooled combat effects: tracers, sparks, casings, decals, flashes
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { THREE, rand, clamp, G } = BP;

  const FX = {
    root: null, scene: null, initScene: null,
    tracers: [], tracersIdx: 0,
    sparks: [], sparkMesh: null, sparkDummy: new THREE.Object3D(),
    casings: [], casingMesh: null, casingDummy: new THREE.Object3D(),
    decals: [], decalIdx: 0,
    shockwaves: [], shockIdx: 0,
    flashes: [], flashIdx: 0,
    sparksMax: 120, casingsMax: 28,
    tmpColor: new THREE.Color(),

    init(scene) {
      this.scene = scene;
      // Tracers (line pool)
      const tGeo = new THREE.BufferGeometry();
      tGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      for (let i = 0; i < 36; i++) {
        const mat = new THREE.LineBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        const line = new THREE.Line(tGeo.clone(), mat); line.frustumCulled = false; line.visible = false; line.renderOrder = 6; scene.add(line);
        this.tracers.push({ line, life: 0, max: 0.07 });
      }
      // Sparks instanced mesh
      const sGeo = new THREE.BoxGeometry(1, 1, 1);
      const sMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: false });
      this.sparkMesh = new THREE.InstancedMesh(sGeo, sMat, this.sparksMax);
      this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.sparkMesh.frustumCulled = false; this.sparkMesh.count = this.sparksMax;
      for (let i = 0; i < this.sparksMax; i++) { this.sparkMesh.setColorAt(i, this.tmpColor.set(0xffffff)); this.sparkDummy.position.set(0, -999, 0); this.sparkDummy.scale.setScalar(0); this.sparkDummy.updateMatrix(); this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix); }
      this.sparkMesh.instanceColor.needsUpdate = true; scene.add(this.sparkMesh);
      this.sparks = Array.from({ length: this.sparksMax }, () => ({ active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, max: 0, size: 0.04, gravity: 9, drag: 0.96, stretch: 1 }));
      // Casings instanced mesh
      const cGeo = new THREE.CylinderGeometry(0.015, 0.013, 0.048, 6); cGeo.rotateZ(Math.PI / 2);
      const cMat = new THREE.MeshStandardMaterial({ color: 0xc59a45, metalness: 0.85, roughness: 0.3 });
      this.casingMesh = new THREE.InstancedMesh(cGeo, cMat, this.casingsMax); this.casingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.casingMesh.frustumCulled = false;
      for (let i = 0; i < this.casingsMax; i++) { this.casingDummy.position.set(0, -999, 0); this.casingDummy.scale.setScalar(0); this.casingDummy.updateMatrix(); this.casingMesh.setMatrixAt(i, this.casingDummy.matrix); }
      scene.add(this.casingMesh);
      this.casings = Array.from({ length: this.casingsMax }, () => ({ active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), life: 0 }));
      // Decals
      const dGeo = new THREE.CircleGeometry(1, 7);
      const dMat = new THREE.MeshBasicMaterial({ color: 0x050708, transparent: true, opacity: 0.86, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
      for (let i = 0; i < 46; i++) {
        const m = new THREE.Mesh(dGeo, dMat.clone()); m.visible = false; m.renderOrder = 2; scene.add(m); this.decals.push({ mesh: m, life: 0 });
      }
      // Shockwave spheres
      const shGeo = new THREE.SphereGeometry(1, 16, 10);
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true, toneMapped: false }));
        m.visible = false; scene.add(m); this.shockwaves.push({ mesh: m, life: 0, max: 0.4, startR: 0.4, endR: 5 });
      }
      // Flash point lights (pool of 2)
      // v6 perf: pooled flash lights stay hidden (not counted in shaders) until a real flash is active; at most one is shown at a time
      for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffb45a, 0, 14, 1.8); l.position.set(0, -99, 0); l.visible = false; scene.add(l); this.flashes.push({ light: l, life: 0, max: 0.1, peak: 0 }); }
      // Muzzle glow sprite texture shared with viewmodel (exposed via FX.glowTexture)
      const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,235,1)'); gr.addColorStop(.25, 'rgba(255,196,80,.95)'); gr.addColorStop(.55, 'rgba(255,120,30,.45)'); gr.addColorStop(1, 'rgba(255,90,20,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.glowTexture = t;
    },
    reset() {
      for (const t of this.tracers) { t.life = 0; t.line.visible = false; }
      for (let i = 0; i < this.sparksMax; i++) { this.sparks[i].active = false; this.sparkDummy.position.set(0, -999, 0); this.sparkDummy.scale.setScalar(0); this.sparkDummy.updateMatrix(); this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix); }
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < this.casingsMax; i++) { this.casings[i].active = false; this.casingDummy.position.set(0, -999, 0); this.casingDummy.scale.setScalar(0); this.casingDummy.updateMatrix(); this.casingMesh.setMatrixAt(i, this.casingDummy.matrix); }
      this.casingMesh.instanceMatrix.needsUpdate = true;
      for (const d of this.decals) { d.life = 0; d.mesh.visible = false; }
      for (const s of this.shockwaves) { s.life = 0; s.mesh.visible = false; }
      for (const f of this.flashes) { f.life = 0; f.light.intensity = 0; f.light.visible = false; f.light.position.y = -99; }
    },

    tracer(from, to, color = 0xffc66e, life = 0.065) {
      if (!from || !to || !Number.isFinite(from.x + from.y + from.z + to.x + to.y + to.z)) return;
      const t = this.tracers[this.tracersIdx++ % this.tracers.length];
      const pos = t.line.geometry.attributes.position;
      pos.setXYZ(0, from.x, from.y, from.z); pos.setXYZ(1, to.x, to.y, to.z); pos.needsUpdate = true;
      t.line.material.color.setHex(color); t.line.material.opacity = 0.95; t.line.visible = true; t.life = life; t.max = life;
    },
    sparkBurst(pos, normal = null, count = 5, color = 0xffb050, speed = 4, size = 0.032, gravity = 9, life = 0.32, stretch = 1) {
      if (!pos || !Number.isFinite(pos.x + pos.y + pos.z)) return;
      let spawned = 0, colorDirty = false;
      for (let i = 0; i < this.sparksMax && spawned < count; i++) {
        const s = this.sparks[i]; if (s.active) continue;
        s.active = true; s.pos.copy(pos);
        let vx = rand(-1, 1), vy = rand(-0.2, 1), vz = rand(-1, 1);
        if (normal) { vx = normal.x * rand(.4, 1.4) + rand(-.65, .65); vy = normal.y * rand(.4, 1.4) + rand(-.3, .8); vz = normal.z * rand(.4, 1.4) + rand(-.65, .65); }
        const l = Math.hypot(vx, vy, vz) || 1; const sp = speed * rand(.35, 1);
        s.vel.set(vx / l * sp, vy / l * sp + rand(0, 1.1), vz / l * sp);
        s.life = s.max = life * rand(.55, 1.25); s.size = size * rand(.65, 1.45); s.gravity = gravity; s.drag = 0.95; s.stretch = stretch;
        this.sparkMesh.setColorAt(i, this.tmpColor.setHex(color)); colorDirty = true;
        spawned++;
      }
      if (colorDirty) this.sparkMesh.instanceColor.needsUpdate = true;
    },
    ejectShell(pos, dir, speed = 2.4) {
      let c = null; for (const x of this.casings) if (!x.active) { c = x; break; }
      if (!c) c = this.casings[(Math.random() * this.casings.length) | 0];
      c.active = true; c.pos.copy(pos); c.vel.set(dir.x * speed + rand(-.3, .3), rand(1.3, 2.2), dir.z * speed + rand(-.3, .3));
      c.rot.set(rand(6), rand(6), rand(6)); c.spin.set(rand(-12, 12), rand(-12, 12), rand(-12, 12)); c.life = 1.5;
    },
    decal(pos, normal, size = 0.055) {
      if (!pos || !normal || !Number.isFinite(pos.x + pos.y + pos.z + normal.x + normal.y + normal.z)) return;
      const d = this.decals[this.decalIdx++ % this.decals.length];
      d.mesh.position.copy(pos).addScaledVector(normal, 0.012);
      d.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      d.mesh.scale.setScalar(size * rand(.75, 1.3)); d.mesh.rotation.z = rand(6.28); d.mesh.material.opacity = rand(.65, .9); d.mesh.visible = true; d.life = 9999;
    },
    flash(pos, peak = 55, life = 0.09, color = 0xffb45a) {
      // v6 perf: one shared active light — a second flash reuses it instead of lighting another point light
      let f = this.flashes[0];
      for (const c of this.flashes) if (c.life > 0) { f = c; break; }
      f.light.visible = true; f.light.position.copy(pos); f.light.color.setHex(color); f.peak = peak; f.life = f.max = life; f.light.intensity = peak;
    },
    shockwave(pos, startR, endR, life = 0.35, color = 0xffb04a) {
      const s = this.shockwaves[this.shockIdx++ % this.shockwaves.length];
      s.mesh.position.copy(pos); s.mesh.scale.setScalar(startR); s.mesh.material.color.setHex(color); s.mesh.material.opacity = 0.55; s.mesh.visible = true; s.life = s.max = life; s.startR = startR; s.endR = endR;
    },
    explosion(pos, radius = 6) {
      if (!pos || !Number.isFinite(pos.x + pos.y + pos.z)) return;
      this.flash(pos, 185, 0.28, 0xffa23c); this.shockwave({ x: pos.x, y: pos.y + 0.3, z: pos.z }, 0.6, radius * 0.95, 0.34, 0xffa53e);
      this.sparkBurst({ x: pos.x, y: pos.y + 0.4, z: pos.z }, { x: 0, y: 1, z: 0 }, 34, 0xffa33e, 10, 0.075, 7, 0.7);
      this.sparkBurst({ x: pos.x, y: pos.y + 0.25, z: pos.z }, { x: 0, y: 0.6, z: 0 }, 16, 0x8a9aa0, 5, 0.12, 4, 1.1, 0.6);
    },
    damageNumber(pos, amount, head = false, kill = false) {
      const layer = document.getElementById('dmgLayer'); if (!layer || !G.camera) return;
      if (G.settings && G.settings.damageNumbers === false) return;
      const v = new THREE.Vector3(pos.x, pos.y + 0.25, pos.z).project(G.camera);
      if (v.z > 1 || v.z < -1) return;
      const x = (v.x * 0.5 + 0.5) * window.innerWidth + rand(-18, 18), y = (-v.y * 0.5 + 0.5) * window.innerHeight + rand(-10, 10);
      const el = document.createElement('div'); el.className = 'dmg-num' + (head ? ' head' : '') + (kill ? ' kill' : '');
      el.textContent = (head ? '◆ ' : '') + Math.round(amount) + (kill ? ' ×' : '');
      el.style.left = x + 'px'; el.style.top = y + 'px'; layer.appendChild(el);
      setTimeout(() => el.remove(), 760);
      while (layer.children.length > 28) layer.firstChild.remove();
    },

    update(dt) {
      // tracers
      for (const t of this.tracers) {
        if (t.life > 0) { t.life -= dt; t.line.material.opacity = clamp(t.life / t.max, 0, 1) * 0.9; if (t.life <= 0) t.line.visible = false; }
      }
      // sparks
      let sparkDirty = false;
      for (let i = 0; i < this.sparksMax; i++) {
        const s = this.sparks[i]; if (!s.active) continue;
        s.life -= dt; sparkDirty = true;
        if (s.life <= 0) { s.active = false; this.sparkDummy.position.set(0, -999, 0); this.sparkDummy.scale.setScalar(0); this.sparkDummy.updateMatrix(); this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix); continue; }
        s.vel.y -= s.gravity * dt; s.vel.multiplyScalar(Math.pow(s.drag, dt * 60));
        s.pos.addScaledVector(s.vel, dt);
        if (s.pos.y < 0.03) { s.pos.y = 0.03; s.vel.y = Math.abs(s.vel.y) * 0.28; s.vel.x *= 0.7; s.vel.z *= 0.7; }
        this.sparkDummy.position.copy(s.pos);
        const sc = s.size * clamp(s.life / s.max, 0.15, 1);
        this.sparkDummy.scale.set(sc, sc, sc * (1 + Math.min(4, s.vel.length()) * 0.35 * s.stretch));
        this.sparkDummy.lookAt(s.pos.x + s.vel.x, s.pos.y + s.vel.y, s.pos.z + s.vel.z);
        this.sparkDummy.updateMatrix(); this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix);
      }
      if (sparkDirty) this.sparkMesh.instanceMatrix.needsUpdate = true;
      // casings
      let casingDirty = false;
      for (let i = 0; i < this.casingsMax; i++) {
        const c = this.casings[i]; if (!c.active) continue;
        c.life -= dt; casingDirty = true;
        if (c.life <= 0) { c.active = false; this.casingDummy.position.set(0, -999, 0); this.casingDummy.scale.setScalar(0); this.casingDummy.updateMatrix(); this.casingMesh.setMatrixAt(i, this.casingDummy.matrix); continue; }
        c.vel.y -= 12 * dt; c.pos.addScaledVector(c.vel, dt);
        // bounce off ground or simple floor
        const fl = 0.045;
        if (c.pos.y < fl) { c.pos.y = fl; c.vel.y = Math.abs(c.vel.y) * 0.35; c.vel.x *= 0.55; c.vel.z *= 0.55; c.spin.multiplyScalar(0.5); }
        c.rot.x += c.spin.x * dt; c.rot.y += c.spin.y * dt; c.rot.z += c.spin.z * dt;
        this.casingDummy.position.copy(c.pos); this.casingDummy.rotation.copy(c.rot); this.casingDummy.scale.setScalar(1);
        this.casingDummy.updateMatrix(); this.casingMesh.setMatrixAt(i, this.casingDummy.matrix);
      }
      if (casingDirty) this.casingMesh.instanceMatrix.needsUpdate = true;
      // shockwaves
      for (const s of this.shockwaves) {
        if (s.life <= 0) continue; s.life -= dt;
        const t = 1 - clamp(s.life / s.max, 0, 1);
        s.mesh.scale.setScalar(s.startR + (s.endR - s.startR) * Math.sqrt(t)); s.mesh.material.opacity = (1 - t) * 0.55;
        if (s.life <= 0) s.mesh.visible = false;
      }
      // flashes
      for (const f of this.flashes) {
        if (f.life <= 0) continue; f.life -= dt; f.light.intensity = Math.max(0, f.peak * (f.life / f.max)); if (f.life <= 0) { f.light.intensity = 0; f.light.visible = false; f.light.position.y = -99; }
      }
    }
  };
  BP.FX = FX; window.FX = FX;
})();