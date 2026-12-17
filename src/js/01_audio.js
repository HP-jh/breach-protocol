/* ==========================================================================
   01_audio.js  Procedural Web Audio: layered guns, foley, radio, ambience
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { clamp, rand, G } = BP;

  const AudioSys = {
    ctx: null, master: null, comp: null, noiseBuf: null, sfxBus: null, ambBus: null,
    started: false, muted: false, ambientOn: false,

    init() {
      if (this.ctx) { this.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume();
        this.comp = this.ctx.createDynamicsCompressor();
        this.comp.threshold.value = -14; this.comp.knee.value = 16; this.comp.ratio.value = 5;
        this.comp.attack.value = 0.004; this.comp.release.value = 0.18;
        this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = 0.9;
        this.ambBus = this.ctx.createGain(); this.ambBus.gain.value = 0.0001;
        this.sfxBus.connect(this.comp); this.ambBus.connect(this.comp);
        this.comp.connect(this.master); this.master.connect(this.ctx.destination);
        // 2-second white-noise buffer, reused for every noise layer.
        const len = Math.floor(this.ctx.sampleRate * 2);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const b = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) b[i] = Math.random() * 2 - 1;
        this.started = true;
        this.startAmbient();
      } catch (e) { this.ctx = null; }
    },
    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },
    volume() {
      const s = G.settings || { masterVolume: 0.7 };
      return clamp(s.masterVolume, 0, 1) * 0.82;
    },
    setVolume(v) {
      if (this.master) this.master.gain.setTargetAtTime(clamp(v, 0, 1) * 0.82, this.ctx.currentTime, 0.03);
    },
    num(v, fallback) { return (typeof v === 'number' && Number.isFinite(v)) ? v : fallback; },
    env(g, t, a, d, peak) {
      if (!g || !g.gain) return;
      t = this.num(t, this.ctx ? this.ctx.currentTime : 0); a = Math.max(0.001, this.num(a, 0.004)); d = Math.max(0.002, this.num(d, 0.1));
      peak = clamp(this.num(peak, 0.0002), 0.0002, 4);
      try {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + Math.max(0.002, a));
        g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, a + d));
      } catch (e) { /* never let a bad envelope kill the frame */ }
    },
    noise(dur, gainVal, freq, type = 'lowpass', q = 0.8, pan = 0, when = 0, attack = 0.004) {
      if (!this.started || !this.ctx || !this.sfxBus) return;
      // Sanitize every AudioParam input: Web Audio throws on NaN/Infinity and would surface as a fatal boot error.
      dur = clamp(this.num(dur, 0.12), 0.005, 6); gainVal = clamp(this.num(gainVal, 0), 0, 2); freq = clamp(this.num(freq, 600), 20, 20000);
      q = clamp(this.num(q, 0.8), 0.01, 30); pan = clamp(this.num(pan, 0), -1, 1); when = clamp(this.num(when, 0), 0, 4); attack = clamp(this.num(attack, 0.004), 0.001, 2);
      if (typeof type !== 'string') type = 'lowpass';
      try {
        const c = this.ctx, t = c.currentTime + when;
        const src = c.createBufferSource(); src.buffer = this.noiseBuf;
        src.loop = true; src.playbackRate.value = rand(0.92, 1.08);
        const f = c.createBiquadFilter(); f.type = type; f.frequency.value = Math.max(40, freq); f.Q.value = q;
        const g = c.createGain(); const p = c.createStereoPanner(); p.pan.value = pan;
        src.connect(f); f.connect(g); g.connect(p); p.connect(this.sfxBus);
        this.env(g, t, attack, dur, gainVal);
        src.start(t, rand(0, 1)); src.stop(t + dur + attack + 0.05);
      } catch (e) { /* drop the layer, keep the game alive */ }
    },
    tone(freq, endFreq, dur, gainVal, type = 'sine', pan = 0, when = 0, attack = 0.003) {
      if (!this.started || !this.ctx || !this.sfxBus) return;
      freq = clamp(this.num(freq, 440), 20, 20000); endFreq = clamp(this.num(endFreq, freq), 20, 20000); dur = clamp(this.num(dur, 0.1), 0.005, 6);
      gainVal = clamp(this.num(gainVal, 0), 0, 2); pan = clamp(this.num(pan, 0), -1, 1); when = clamp(this.num(when, 0), 0, 4); attack = clamp(this.num(attack, 0.003), 0.001, 2);
      if (typeof type !== 'string') type = 'sine';
      try {
        const c = this.ctx, t = c.currentTime + when;
        const o = c.createOscillator(); o.type = type;
        o.frequency.setValueAtTime(Math.max(20, freq), t);
        o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
        const g = c.createGain(); const p = c.createStereoPanner(); p.pan.value = pan;
        o.connect(g); g.connect(p); p.connect(this.sfxBus);
        this.env(g, t, attack, dur, gainVal);
        o.start(t); o.stop(t + dur + attack + 0.06);
      } catch (e) { /* drop the layer, keep the game alive */ }
    },
    startAmbient() {
      if (!this.started || this.ambientOn) return;
      this.ambientOn = true;
      const c = this.ctx;
      // Wind / harbour wash
      const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 240; f.Q.value = 0.6;
      const g = c.createGain(); g.gain.value = 0.11;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.09;
      const lfoG = c.createGain(); lfoG.gain.value = 0.05; lfo.connect(lfoG); lfoG.connect(g.gain);
      src.connect(f); f.connect(g); g.connect(this.ambBus); src.start(); lfo.start();
      // Low industrial hum
      const hum = c.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 43;
      const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 110;
      const hg = c.createGain(); hg.gain.value = 0.035;
      hum.connect(hf); hf.connect(hg); hg.connect(this.ambBus); hum.start();
      this.ambientTarget = target => {
        if (!this.ctx) return;
        this.ambBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.5);
      };
    },
    setAmbient(on) {
      if (!this.started) return;
      if (this.ambientTarget) this.ambientTarget(on ? 0.36 : 0.12);
    },

    // ---- Weapon layers -----------------------------------------------------
    shot(weaponId, pan = 0, quiet = false) {
      if (!this.started) return;
      const p = pan || 0;
      const profile = {
        ar:      { dur: .20, f: 1700, thump: 132, tg: .55, ng: .64, tail: .36, click: 2800 },
        smg:     { dur: .105, f: 2400, thump: 180, tg: .34, ng: .46, tail: .23, click: 3200 },
        shotgun: { dur: .38, f: 980, thump: 92, tg: .95, ng: .92, tail: .62, click: 1400 },
        dmr:     { dur: .27, f: 1450, thump: 105, tg: .78, ng: .78, tail: .52, click: 2200 },
        sniper:  { dur: .46, f: 1120, thump: 74, tg: 1.0, ng: 1.0, tail: .85, click: 1500 },
        lmg:     { dur: .22, f: 1280, thump: 100, tg: .72, ng: .76, tail: .48, click: 1900 },
        gl:      { dur: .32, f: 760, thump: 78, tg: .95, ng: .88, tail: .52, click: 1200 },
        at:      { dur: .5, f: 640, thump: 58, tg: 1.1, ng: 1.0, tail: .95, click: 1400 },
        swarm:   { dur: .16, f: 2100, thump: 260, tg: .22, ng: .3, tail: .2, click: 3600 },
        pistol:  { dur: .14, f: 2050, thump: 150, tg: .42, ng: .52, tail: .28, click: 2700 }
      }[weaponId] || { dur: .2, f: 1700, thump: 132, tg: .55, ng: .6, tail: .36, click: 2500 };
      const q = quiet ? 0.62 : 1;
      // crack / body / mechanical click / distance tail
      this.noise(profile.dur, profile.ng * 0.55 * q, profile.f, 'bandpass', 0.7, p, 0, 0.002);
      this.noise(0.035, 0.3 * q, profile.click, 'highpass', 0.8, p, 0, 0.001);
      this.tone(profile.thump, profile.thump * 0.34, profile.dur * 0.8, profile.tg * 0.5 * q, 'triangle', p, 0, 0.002);
      this.noise(profile.tail, 0.12 * q, 520, 'lowpass', 0.4, p, 0.025, 0.02);
      if (weaponId === 'sniper' || weaponId === 'shotgun') this.noise(profile.tail * 1.5, 0.075 * q, 300, 'lowpass', 0.3, p, 0.08, 0.04);
    },
    dryFire() { this.noise(.035, .28, 2600, 'bandpass', 1.4, 0, 0, .001); this.tone(340, 220, .04, .12, 'square'); },
    hit(head = false, kill = false) {
      this.tone(kill ? 760 : 1180, kill ? 520 : 920, kill ? .09 : .045, kill ? .3 : .18, kill ? 'triangle' : 'sine');
      if (head) this.tone(1680, 1420, .06, .22, 'sine', 0, .02);
      if (kill) this.noise(.12, .14, 1800, 'bandpass', .8, 0, .02, .003);
    },
    hitmarker(head = false) { this.tone(head ? 1500 : 1050, head ? 1250 : 900, .035, .12, 'sine'); },
    reload(stage = 'start', empty = false) {
      if (!this.started) return;
      if (stage === 'start') { this.noise(.06, .3, 1500, 'bandpass', 2, 0, 0, .004); this.tone(180, 120, .08, .16, 'square', 0, .02); }
      else if (stage === 'magout') { this.noise(.07, .32, 900, 'bandpass', 1.2, 0, 0, .004); this.tone(140, 90, .09, .14, 'triangle'); }
      else if (stage === 'magin') { this.noise(.05, .34, 1100, 'bandpass', 1.4, 0, 0, .003); this.tone(220, 150, .05, .16, 'square', 0, .02); }
      else if (stage === 'bolt') { this.noise(.07, .32, 2800, 'highpass', 1.3, 0, 0, .003); this.tone(160, 240, .08, .16, 'square', 0, .02); }
      else if (stage === 'done') { this.noise(.04, .22, 2200, 'bandpass', 1.5, 0, 0, .002); this.tone(620, 760, .04, .1, 'sine'); }
    },
    switchWeapon() { this.noise(.09, .22, 1300, 'bandpass', 1.6, 0.1, 0, .01); this.tone(150, 95, .1, .14, 'triangle', 0.1); },
    inspect() { this.noise(.08, .2, 1900, 'bandpass', 1.4, 0.05, 0, .01); this.tone(260, 320, .07, .1, 'square', 0.05, .04); },
    step(sprinting = false, surface = 'concrete') {
      const g = sprinting ? .26 : .16, f = surface === 'metal' ? 620 : 310;
      this.noise(.07, g, f, 'bandpass', 1.2, rand(-.15, .15), 0, .003);
      this.tone(90 + rand(-14, 14), 55, .06, g * .55, 'triangle');
    },
    jump() { this.noise(.09, .16, 240, 'lowpass', .8, 0, 0, .01); },
    land(hard = false) { this.noise(.11, hard ? .34 : .2, 170, 'lowpass', .7, 0, 0, .005); this.tone(90, 48, .11, hard ? .3 : .16, 'triangle'); },
    explosion(pan = 0, dist = 0) {
      pan = this.num(pan, 0); dist = Math.max(0, this.num(dist, 0));
      const att = clamp(1 - dist / 55, .25, 1);
      this.noise(.85, .9 * att, 380, 'lowpass', .5, pan, 0, .004);
      this.noise(.22, .5 * att, 1500, 'bandpass', .6, pan, 0, .002);
      this.tone(86, 28, .65, .95 * att, 'sine', pan, 0, .003);
      this.noise(1.3, .2 * att, 220, 'lowpass', .4, pan, .08, .05);
    },
    enemyShot(type, pan, dist) {
      const att = clamp(1 - dist / 60, 0.12, 1);
      const cfg = { sniper: [.3, 900, 90, .72], heavy: [.17, 1100, 105, .5], assault: [.09, 2200, 170, .32], drone: [.06, 2800, 280, .25], rifleman: [.15, 1500, 135, .42], boss: [.24, 1000, 75, .7], tank: [.55, 520, 48, 1.0], ucav: [.3, 700, 70, .6], loiter: [.08, 2600, 320, .22], heli: [.18, 1200, 105, .52], jet: [.42, 760, 64, .78], boat: [.32, 620, 56, .86], boatHeavy: [.6, 480, 42, 1.0], heliMG: [.07, 2400, 190, .34] }[type] || [.15, 1500, 135, .42];
      this.noise(cfg[0], cfg[3] * att * .7, cfg[1], 'bandpass', .7, pan, 0, .002);
      this.tone(cfg[2], cfg[2] * .4, cfg[0] * .8, cfg[3] * att * .55, 'triangle', pan, 0, .002);
      if (type === 'sniper' || type === 'boss' || type === 'tank') this.noise(.5, .12 * att, 420, 'lowpass', .4, pan, .03, .03);
    },
    whiz(pan = 0) { this.noise(.11, .2, 3100, 'bandpass', 2.5, pan, 0, .008); this.tone(2100, 1200, .1, .07, 'sine', pan, 0, .01); },
    impact(pan = 0) { this.noise(.045, .2, 1800, 'bandpass', 1.2, pan, 0, .001); this.tone(320, 160, .04, .08, 'square', pan); },
    ricochet(pan = 0) { this.tone(rand(1800, 2600), rand(700, 1100), .13, .07, 'sine', pan, 0, .002); },
    hurt() { this.noise(.16, .3, 420, 'lowpass', .8, 0, 0, .004); this.tone(120, 62, .2, .25, 'triangle'); },
    shieldHit() { this.tone(520, 380, .09, .18, 'sawtooth'); this.noise(.06, .18, 2400, 'highpass', .8); },
    pickup() { this.tone(520, 880, .12, .18, 'sine'); this.tone(880, 1200, .1, .1, 'sine', 0, .07); },
    radio() { this.noise(.09, .1, 1900, 'bandpass', 1.6, 0, 0, .01); this.tone(1040, 1040, .045, .09, 'square', 0, .02); this.tone(1380, 1380, .045, .08, 'square', 0, .09); },
    ui() { this.tone(720, 720, .035, .07, 'sine'); },
    uiBig() { this.tone(280, 520, .12, .15, 'triangle'); this.noise(.05, .1, 2400, 'highpass', .8); },
    skill() { this.tone(180, 720, .3, .22, 'sawtooth'); this.noise(.32, .18, 900, 'bandpass', 2, 0, .02, .04); },
    stun() { this.tone(1200, 180, .35, .22, 'sawtooth'); this.noise(.28, .25, 3400, 'bandpass', 3); },
    heal() { this.tone(440, 760, .22, .15, 'sine'); this.tone(660, 990, .25, .1, 'sine', 0, .12); },
    objective() { this.tone(620, 920, .16, .18, 'triangle'); this.tone(920, 1240, .16, .12, 'triangle', 0, .13); },
    fail() { this.tone(220, 92, .7, .28, 'sawtooth'); this.noise(.5, .14, 300, 'lowpass', .7, 0, .05, .04); },
    victory() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, f, .3, .14, 'triangle', 0, i * .13, .01)); },

    // Helper: convert a world position into stereo pan and distance attenuation.
    spatial(pos) {
      if (!G.player || !G.camera || !G.player.pos || !pos) return { pan: 0, dist: 0 };
      const dx = pos.x - G.player.pos.x, dz = pos.z - G.player.pos.z;
      const d = Math.hypot(dx, dz);
      const yaw = G.player.yaw;
      // camera forward = (-sin yaw, -cos yaw); right = (cos yaw, -sin yaw)
      const rx = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      const pan = rx / Math.max(4, d);
      if (!Number.isFinite(pan) || !Number.isFinite(d)) return { pan: 0, dist: 0 };
      return { pan: clamp(pan, -1, 1), dist: d };
    }
  };
  window.AudioSys = AudioSys;
  BP.AudioSys = AudioSys;
})();