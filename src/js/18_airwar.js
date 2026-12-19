/* ==========================================================================
   18_airwar.js  v0.18 — AIR SUPREMACY (pure air-combat mode) + AIRWING
   Persistent R&D / repair / fixed airbase, progressive 6-wave sorties,
   wingmen (loyal wingman UCAV), satellite EW jamming, and save/config sync UI.
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP, THREE = window.THREE, G = BP.G;
  const clamp = BP.clamp, damp = BP.damp, rand = BP.rand;
  const normAngle = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
  const angleLerp = (a, b, t) => a + normAngle(b - a) * t;
  const angleDiff = (a, b) => normAngle(b - a);
  const esc = BP.esc || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const ARENA = { bound: 720, altMax: 760, maxWaves: 6 };

  // --------------------------------------------------------------------------
  // R&D tree + fixed squad per-wave composition
  // --------------------------------------------------------------------------
  const RESEARCH = [
    { id: 'j10c', name: '歼-10C「猛龙」设计资料', en: 'J-10C FIGHTER RELEASE', kind: 'aircraft', aircraft: 'j10c', xp: 30, parts: 20, desc: '解锁轻型单发多用途战机：鸭式布局 + DSI 进气道，瞬时盘旋与滚转最灵活，出击成本低。' },
    { id: 'j16', name: '歼-16「潜龙」设计资料', en: 'J-16 STRIKE FIGHTER RELEASE', kind: 'aircraft', aircraft: 'j16', xp: 50, parts: 30, desc: '解锁双座双发重型多用途战机：机体更耐打，备弹与中距弹挂载更多。' },
    { id: 'j35', name: '歼-35「蓝鲨」设计资料', en: 'J-35 NAVAL STEALTH RELEASE', kind: 'aircraft', aircraft: 'j35', xp: 80, parts: 40, desc: '解锁中型隐身舰载战机：RCS 0.04，稳定性与加速优于歼-20，带尾钩与折叠机翼。' },
    { id: 'j20_fcs', name: '飞控增稳软件包', en: 'FLIGHT CONTROL STABILITY SUITE', kind: 'upgrade', xp: 60, parts: 30, desc: '升级电传飞控滤波：所有战机机炮后坐力降低 28%，连射散布更小，弹着更集中。' },
    { id: 'stealth_maint', name: '隐身涂层维护线', en: 'STEALTH COATING MAINTENANCE', kind: 'upgrade', xp: 70, parts: 35, desc: '解锁机库隐身维护：机库整备消耗 -25%，出击时受损后机体耐久损耗降低 30%。' },
    { id: 'wingman', name: '忠诚僚机协同链路', en: 'LOYAL WINGMAN DATALINK', kind: 'upgrade', xp: 90, parts: 45, desc: '为任意战机编配 2 架攻击-11 隐身无人僚机：自动伴飞、护航并协同集火玩家准星附近目标。' },
    { id: 'sat_ew', name: '卫星电子战支援', en: 'SATELLITE ELECTRONIC WARFARE', kind: 'upgrade', xp: 100, parts: 50, desc: '接入低轨电子战卫星：空战中按 R 释放 12 秒宽频压制，瘫痪敌方导弹制导并大幅降低其开火频率（冷却 38 秒）。' },
    { id: 'f47preview', name: 'F-47 六代机技术预览', en: 'F-47 6TH-GEN PREVIEW SHARE', kind: 'aircraft', aircraft: 'f47', xp: 200, parts: 100, desc: '第六代技术预览共享：解锁无尾宽体 + 鸭翼布局的 F-47「幽灵」试验平台（内置 2 架忠诚僚机）。' }
  ];
// v0.19 — AIR SUPREMACY 2.0: six distinct missions with real objectives,
  // roles (strike / escort / hunter / ace / awacs / boss), an escort VIP,
  // evasive & breaking enemy AI, progressive BVR lock-on, afterburner fuel,
  // and a dedicated 3D marker + radar + RWR tactical HUD.
  const MISSION_DEFS = {
    1: { mode: 'intercept', title: '拦截 · 要地防空', enTitle: 'INTERCEPT · POINT DEFENSE',
      brief: '2 架 F/A-18E 突防机正扑向 AEGIS-7 跑道。在它们抵达投弹点（距跑道 62m）前全部击落！',
      enBrief: 'Two F/A-18E strikers are boring in on AEGIS-7 runway. Splash both before they reach the release point (62m).',
      tip: '按住鼠标右键锁定——锁定条满后自动发射 PL-15；敌机越靠近跑道越危险，别让它们投弹。',
      enTip: 'Hold RMB to build a lock — PL-15 launches automatically at 100%. Stop them before they bomb the runway.' },
    2: { mode: 'swarm', title: '护航反制 · 无人机蜂群', enTitle: 'SWARM · LOYAL WINGMAN PACKAGE',
      brief: '2 架 F-35A 率领 3 架 MQ-28 无人僚机压上。无人机机动刁钻、会替长机挡弹，优先击落或分割歼灭！',
      enBrief: 'Two F-35A lead three MQ-28 loyal wingmen. The drones are nimble and screen their leaders — split them up.',
      tip: '善用 Q 近距弹与机炮前置准星；锁定 F-35 时它可能会放干扰弹，贴近到不可逃逸区再打。',
      enTip: 'Use Q WVR missiles and the gun lead pipper. Stealth fighters flare — hit them inside the no-escape zone.' },
    3: { mode: 'escort', title: '护航 · 保卫空警-500', enTitle: 'ESCORT · PROTECT THE KJ-500',
      brief: '友军空警-500 预警机正在空域盘旋，2 架 F-35A 与 2 架 MQ-28 专程来猎杀它（HUNTER）。击落全部敌机并保住预警机！',
      enBrief: 'A friendly KJ-500 AEW&C is orbiting the sector. Two F-35A and two MQ-28 hunters are sent to kill it. Keep it alive!',
      tip: 'HUNTER 会绕过你去打预警机——雷达上的青色三角就是它，优先截杀猎手，导弹来袭时可以 C 放干扰弹。',
      enTip: 'Hunters bypass you to shoot the AWACS (cyan triangle on radar). Intercept them first and use C flares on inbound missiles.' },
    4: { mode: 'ace', title: '双机王牌 · 能量对决', enTitle: 'ACE FLIGHT · ENERGY DUEL',
      brief: '2 架 ACE F-22A「赤隼 / 夜枭」进入空域。它们不会站桩绕圈：被咬尾会急转脱离，导弹来袭会放干扰弹。',
      enBrief: 'Two ACE F-22A fighters enter the sector. They break off when trailed and flare inbound missiles — real dogfight.',
      tip: '用 Q 近距弹或机炮解决：盯紧机炮前置圈（黄圈）开火，按住 A/D 可以做滚转修正。',
      enTip: 'Finish with Q WVR hits or guns: shoot through the yellow lead pipper; hold A/D to roll-correct.' },
    5: { mode: 'awacs', title: '体系破击 · 猎杀预警机', enTitle: 'SYSTEM BREAK · KILL THE AWACS',
      brief: 'E-7A 预警机为 4 架隐身战机提供数据链（导弹更准更快）。击落 E-7A 可瘫痪敌数据链 10 秒，再逐个击破护航机！',
      enBrief: 'An E-7A AWACS feeds targeting data to four stealth fighters. Kill it to collapse their datalink for 10s, then sweep the escorts.',
      tip: 'E-7A 机动性差不放干扰弹，但护航机很多。盯着雷达上的大菱形目标，速战速决。',
      enTip: 'The E-7A is slow and does not flare, but it is heavily escorted. Strike fast while they still have datalink.' },
    6: { mode: 'boss', title: 'ACE · 六代机猎杀', enTitle: 'ACE · 6TH-GEN HUNT',
      brief: 'ACE F-47「幽灵」六代机在 2 架 F-22A 与 2 架 MQ-28 护卫下进入空域。击落 F-47 即可瓦解整支编队！',
      enBrief: 'The ACE F-47 with two F-22A and two MQ-28 escorts is overhead. Splash the F-47 to break the whole formation.',
      tip: 'F-47 在 66% / 32% 血量会进入新阶段：释放电子干扰并召唤增援。保留近距弹，别在远距离浪费导弹。',
      enTip: 'The F-47 shifts phases at 66% / 32% HP: jamming + reinforcements. Save WVR missiles for the knife fight.' }
  };
  const WAVE_DEFS = {
    1: [['fa18e', 'F/A-18E「大黄蜂」突防机', 0.9, false, 'strike'], ['fa18e', 'F/A-18E「大黄蜂」突防机', 0.9, false, 'strike']],
    2: [['f35', 'F-35A「闪电 II」长机', 1, false, 'escort'], ['f35', 'F-35A「闪电 II」僚机', 1, false, 'escort'], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1, true, 'drone'], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1, true, 'drone'], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1, true, 'drone']],
    3: [['f35', 'F-35A「闪电 II」猎手 1', 1.02, false, 'hunter'], ['f35', 'F-35A「闪电 II」猎手 2', 1.02, false, 'hunter'], ['mq28', 'MQ-28「幽灵蝙蝠」猎手僚机', 1, true, 'drone'], ['mq28', 'MQ-28「幽灵蝙蝠」猎手僚机', 1, true, 'drone']],
    4: [['f22', 'ACE · F-22A「赤隼」', 1.28, false, 'ace'], ['f22', 'ACE · F-22A「夜枭」', 1.28, false, 'ace']],
    5: [['e7', 'E-7A「楔尾」预警机', 0.9, true, 'awacs'], ['f22', 'F-22A「猛禽」护航机', 1.05, false, 'escort'], ['f22', 'F-22A「猛禽」护航机', 1.05, false, 'escort'], ['f35', 'F-35A「闪电 II」护航机', 1.05, false, 'escort'], ['f35', 'F-35A「闪电 II」护航机', 1.05, false, 'escort']],
    6: [['f47', 'ACE · F-47「幽灵」六代机', 1.35, false, 'boss'], ['f22', 'F-22A「猛禽」护航机', 1.05, false, 'escort'], ['f22', 'F-22A「猛禽」护航机', 1.05, false, 'escort'], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1.1, true, 'drone'], ['mq28', 'MQ-28「幽灵蝙蝠」僚机', 1.1, true, 'drone']]
  };

  function langCode() { try { const q = new URLSearchParams(location.search).get('lang'); if (q) return q; } catch (e) { } return (G.lang || (G.settings && G.settings.lang) || 'zh'); }
  function isEn() { return langCode() === 'en'; }
  function tt(zh, en) { return isEn() ? en : zh; }
  function mTitle(m) { return isEn() ? m.enTitle : m.title; }
  function mBrief(m) { return isEn() ? m.enBrief : m.brief; }
  function mTip(m) { return isEn() ? m.enTip : m.tip; }

  // --------------------------------------------------------------------------
  // AirHud — 3D target markers, off-screen arrows, lock ring, gun lead pipper,
  // damage numbers, directional radar scope and RWR warning strip.
  // --------------------------------------------------------------------------
  const AirHud = {
    el: null, mk: null, warn: null, card: null, cv: null, ctx: null, cardT: 0, _lastWarn: '', _popups: [], _v3: null, _v3b: null,
    ensure() {
      if (this.el) return;
      const d = document.createElement('div'); d.id = 'awHud';
      d.innerHTML = `<div id="awWarn"></div><div id="awMarkers"></div><canvas id="awRadar" width="380" height="380"></canvas>
        <div id="awCard"><div class="k"></div><div class="t"></div><div class="d"></div><div class="tip"></div></div>`;
      document.body.appendChild(d);
      this.el = d; this.mk = d.querySelector('#awMarkers'); this.warn = d.querySelector('#awWarn'); this.card = d.querySelector('#awCard');
      this.cv = d.querySelector('#awRadar'); this.ctx = this.cv.getContext('2d');
      this._v3 = new THREE.Vector3(); this._v3b = new THREE.Vector3();
    },
    show() { this.ensure(); this.el.style.display = 'block'; },
    hide() { if (!this.el) return; this.el.style.display = 'none'; this.mk.innerHTML = ''; this.warn.innerHTML = ''; this._popups.length = 0; this._lastWarn = ''; this.card.classList.remove('show'); },
    cardFor(n) {
      const m = MISSION_DEFS[n]; if (!m || !this.el) return;
      this.card.querySelector('.k').textContent = (isEn() ? `WAVE ${n} / ${ARENA.maxWaves} // ` : `第 ${n}/${ARENA.maxWaves} 波 // `) + mTitle(m);
      this.card.querySelector('.t').textContent = isEn() ? m.enTitle : m.title;
      this.card.querySelector('.d').textContent = mBrief(m);
      this.card.querySelector('.tip').textContent = '▶ ' + mTip(m);
      this.card.classList.remove('show'); void this.card.offsetWidth; this.card.classList.add('show'); this.cardT = 5.4;
    },
    render(dt, aw) {
      this.ensure();
      const p = G.player, v = p && p.vehicleRef;
      if (!v || v.type !== 'jet' || !G.airWarActive) { if (this.el.style.display !== 'none') this.hide(); return; }
      if (this.el.style.display !== 'block') this.show();
      if (this.cardT > 0) { this.cardT -= dt; if (this.cardT <= 0) this.card.classList.remove('show'); }
      const cam = G.camera, W = window.innerWidth, H = window.innerHeight;
      const v3 = this._v3, v3b = this._v3b;
      cam.getWorldDirection(v3b);
      const fx = v3b.x, fy = v3b.y, fz = v3b.z;
      const hf = Math.hypot(fx, fz) || 1, hfx = fx / hf, hfz = fz / hf;
      const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
      const project = (x, y, z) => {
        const dx = x - cx, dy = y - cy, dz = z - cz;
        const front = dx * fx + dy * fy + dz * fz;
        v3.set(x, y, z).project(cam);
        const on = front > 0.6 && v3.z < 1 && Math.abs(v3.x) < 1.02 && Math.abs(v3.y) < 1.02;
        return { on, sx: (v3.x * 0.5 + 0.5) * W, sy: (-v3.y * 0.5 + 0.5) * H };
      };
      const offPos = (x, z) => {
        const dx = x - v.pos.x, dz = z - v.pos.z;
        const f = dx * hfx + dz * hfz; const rt = dx * hfz - dz * hfx; // screen-right on heading-up radar
        const ang = Math.atan2(rt, f); // 0 = ahead (top), + = right
        return { x: W * 0.5 + Math.sin(ang) * W * 0.42, y: H * 0.47 - Math.cos(ang) * H * 0.36, ang };
      };
      let html = '';
      const mk = (cls, x, y, inner, style) => `<div class="aw-mk ${cls}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;${style || ''}">${inner}</div>`;
      // ---- enemy markers ----
      let nearestMissile = null, missileCount = 0;
      for (const e of (aw.contacts || [])) {
        if (!e.alive || !e._aw) continue;
        const ex = e.pos.x, ey = e.pos.y, ez = e.pos.z;
        const dist = Math.hypot(ex - v.pos.x, ey - v.pos.y, ez - v.pos.z);
        // degraded radar after losing own AWACS: far contacts disappear from markers
        const hidden = aw.vipLost && dist > 260 && !e._aw.boss;
        const pr = project(ex, ey, ez);
        const isLock = v.awLockTarget === e && v.awLockHold;
        const pct = isLock ? clamp((v.awLockT || 0) / (v.awLockDur || 0.6), 0, 1) : 0;
        const locked = isLock && pct >= 1;
        const cls = `enemy ${hidden ? 'ghost' : ''} ${locked ? 'locked' : isLock ? 'locking' : ''} ${e._aw.stealth && dist > 260 ? 'stealth' : ''}`;
        if (!pr.on) {
          const op = offPos(ex, ez);
          const dTxt = `${e._aw.short || '?'} ${Math.round(dist)}m`;
          html += `<div class="aw-mk off ${cls}" style="left:${op.x.toFixed(1)}px;top:${op.y.toFixed(1)}px"><div class="arrow" style="transform:translate(-50%,-50%) rotate(${op.ang}rad)"></div><div class="offtag">${esc(dTxt)}</div></div>`;
          continue;
        }
        const hpPct = clamp(e.hp / Math.max(1, e.maxHp), 0, 1) * 100;
        const roleTag = e._aw.isAwacs ? 'AWACS' : e._aw.boss ? 'ACE' : e._aw.isStrike && !e._aw.strikeDone ? 'STRIKE' : e._aw.isHunter ? 'HUNTER' : e._aw.role === 'ace' ? 'ACE' : '';
        const lockTxt = isLock ? `<div class="aw-mk-lock">${locked ? (isEn() ? 'LOCKED · FIRE' : '锁定完成 · 发射') : (isEn() ? 'LOCKING ' : '锁定 ') + Math.round(pct * 100) + '%'}</div>` : '';
        const wvrTxt = v.awWvrTarget === e ? `<div class="aw-mk-wvr">Q ${esc(v.aircraft.wvr.name.split(' ')[0])}</div>` : '';
        const ring = isLock ? `<div class="ring" style="--deg:${(pct * 360).toFixed(0)}deg"></div>` : '';
        html += mk(cls, pr.sx, pr.sy, `${ring}<div class="box"></div><div class="tag">${roleTag ? `<em>${roleTag}</em> ` : ''}${esc(e._aw.short || '')} · ${Math.round(dist)}m</div><div class="hp"><i style="width:${hpPct.toFixed(0)}%"></i></div>${lockTxt}${wvrTxt}`);
        // damage numbers (throttled per enemy)
        if (e._awHpLast != null && e.hp < e._awHpLast - 0.5) { e._awPopAcc = (e._awPopAcc || 0) + (e._awHpLast - e.hp); e._awPopAt = G.runTime; }
        e._awHpLast = e.hp;
        if (e._awPopAcc && G.runTime - (e._awPopAt || 0) < dt + 0.002 && G.runTime - (e._awPopShownT || -99) > 0.13) {
          e._awPopShownT = G.runTime; this._popups.push({ x: pr.sx + rand(-12, 12), y: pr.sy - 18, txt: '-' + Math.round(e._awPopAcc), t: 0.75 }); e._awPopAcc = 0;
          if (this._popups.length > 18) this._popups.shift();
        }
      }
      // ---- friendly VIP ----
      if (aw.vip) {
        const vp = aw.vip; const pr = project(vp.pos.x, vp.pos.y, vp.pos.z);
        if (vp.alive) {
          if (pr.on) {
            const hpPct = clamp(vp.hp / vp.maxHp, 0, 1) * 100; const hot = G.runTime - (vp.hitT || -99) < 1.3;
            html += mk('vip ' + (hot ? 'hot' : ''), pr.sx, pr.sy, `<div class="box"></div><div class="tag"><em>VIP</em> 空警-500 · ${Math.round(hpPct)}%</div><div class="hp vip"><i style="width:${hpPct.toFixed(0)}%"></i></div>`);
          } else {
            const op = offPos(vp.pos.x, vp.pos.z);
            html += `<div class="aw-mk off vip" style="left:${op.x.toFixed(1)}px;top:${op.y.toFixed(1)}px"><div class="arrow" style="transform:translate(-50%,-50%) rotate(${op.ang}rad)"></div><div class="offtag">空警-500 · ${Math.round(Math.hypot(vp.pos.x - v.pos.x, vp.pos.z - v.pos.z))}m</div></div>`;
          }
        }
      }
      // ---- wingmen ----
      for (const w of (aw.wingmen || [])) {
        if (!w.alive || !w.root || !w.root.visible) continue;
        const pr = project(w.pos.x, w.pos.y, w.pos.z);
        if (pr.on) html += mk('wing', pr.sx, pr.sy, `<div class="dot"></div><div class="tag">僚机 ${w.slot + 1}</div>`);
      }
      // ---- incoming missiles ----
      for (const r of (G.rockets || [])) {
        if (r.owner !== 'enemy' || !r.homing || r.life <= 0) continue;
        const dd = Math.hypot(r.pos.x - v.pos.x, r.pos.y - v.pos.y, r.pos.z - v.pos.z);
        if (dd > 520) continue;
        missileCount++;
        if (!nearestMissile || dd < nearestMissile.d) {
          const dx = r.pos.x - v.pos.x, dz = r.pos.z - v.pos.z; const f = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw); const rt = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw);
          let clock = Math.round(((Math.atan2(rt, f) / Math.PI * 6 + 12) % 12) || 12); if (clock <= 0) clock += 12;
          nearestMissile = { d: dd, clock, bearing: Math.atan2(rt, f) };
        }
        const pr = project(r.pos.x, r.pos.y, r.pos.z);
        if (pr.on) html += mk('missile', pr.sx, pr.sy, `<div class="box"></div><div class="tag">⚠ 来袭导弹 ${Math.round(dd)}m</div>`);
        else {
          const dx = r.pos.x - v.pos.x, dz = r.pos.z - v.pos.z; const f = dx * hfx + dz * hfz, rt = dx * hfz - dz * hfx; const ang = Math.atan2(rt, f);
          html += `<div class="aw-mk off missile" style="left:${(W * 0.5 + Math.sin(ang) * W * 0.42).toFixed(1)}px;top:${(H * 0.47 - Math.cos(ang) * H * 0.36).toFixed(1)}px"><div class="arrow" style="transform:translate(-50%,-50%) rotate(${ang}rad)"></div><div class="offtag">导弹 ${Math.round(dd)}m</div></div>`;
        }
      }
      // ---- gun lead pipper ----
      if (v.awLead && v.awLead.tgt && v.awLead.tgt.alive) {
        const lp = v.awLead.p; const pr = project(lp.x, lp.y, lp.z);
        if (pr.on) html += `<div class="aw-lead" style="left:${pr.sx.toFixed(1)}px;top:${pr.sy.toFixed(1)}px"><i></i><span>机炮前置</span></div>`;
      }
      // ---- damage popups ----
      for (let i = this._popups.length - 1; i >= 0; i--) {
        const q = this._popups[i]; q.t -= dt; q.y -= 30 * dt;
        if (q.t <= 0) { this._popups.splice(i, 1); continue; }
        html += `<div class="aw-dmg" style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px;opacity:${clamp(q.t / 0.75, 0, 1).toFixed(2)}">${q.txt}</div>`;
      }
      this.mk.innerHTML = html;

      // ---- radar scope ----
      const c = this.ctx; if (c) {
        const S = 380, R = 150, cxr = 190, cyr = 190;
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S); c.save(); c.translate(cxr, cyr);
        const range = aw.vipLost ? 300 : 500;
        c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fillStyle = 'rgba(4,14,18,.78)'; c.fill(); c.strokeStyle = 'rgba(99,229,234,.65)'; c.lineWidth = 2.5; c.stroke();
        c.strokeStyle = 'rgba(99,229,234,.16)'; c.lineWidth = 1.5;
        for (const rr of [R / 3, R * 2 / 3]) { c.beginPath(); c.arc(0, 0, rr, 0, Math.PI * 2); c.stroke(); }
        c.beginPath(); c.moveTo(-R, 0); c.lineTo(R, 0); c.moveTo(0, -R); c.lineTo(0, R); c.stroke();
        // sweep
        const sw = (G.runTime * 1.9) % (Math.PI * 2); c.save(); c.rotate(sw); c.strokeStyle = 'rgba(99,229,234,.28)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -R); c.stroke(); c.restore();
        const yawP = v.yaw || 0, pfx = Math.sin(yawP), pfz = Math.cos(yawP);
        const sc = R / range;
        const blip = (wx, wz, color, r, clampEdge) => {
          const dx = wx - v.pos.x, dz = wz - v.pos.z; const f = dx * pfx + dz * pfz, rt = dx * pfz - dz * pfx;
          let px = rt * sc, py = -f * sc; const rr = Math.hypot(px, py);
          if (rr > R - 5) { if (!clampEdge) return; px *= (R - 5) / rr; py *= (R - 5) / rr; c.globalAlpha = 0.45; } else c.globalAlpha = 1;
          c.fillStyle = color; c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
          return { px, py, rr };
        };
        // enemy contacts
        for (const e of (aw.contacts || [])) {
          if (!e.alive || !e._aw) continue;
          const awE = e._aw; const dx = e.pos.x - v.pos.x, dz = e.pos.z - v.pos.z; const d = Math.hypot(dx, dz);
          if (aw.vipLost && d > 300 && !awE.boss) continue;
          const stealthy = awE.stealth && d > 260;
          const col = awE.boss ? '#ff9b5e' : awE.isAwacs ? '#ffd45e' : stealthy ? 'rgba(255,106,82,.42)' : '#ff6a52';
          const b = blip(e.pos.x, e.pos.z, col, awE.isAwacs || awE.boss ? 6 : 4.5, true); if (!b) continue;
          // altitude tick
          const altDiff = (e.pos.y - v.pos.y); c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.moveTo(b.px, b.py); c.lineTo(b.px + clamp(-altDiff * 0.12, -10, 10), b.py - clamp(altDiff * 0.12, -10, 10)); c.stroke();
          if (awE.isAwacs) { c.strokeStyle = col; c.lineWidth = 2; c.strokeRect(b.px - 7, b.py - 7, 14, 14); }
          if (awE.boss) { c.beginPath(); c.moveTo(b.px, b.py - 8); c.lineTo(b.px + 8, b.py); c.lineTo(b.px, b.py + 8); c.lineTo(b.px - 8, b.py); c.closePath(); c.fillStyle = 'rgba(255,155,94,.3)'; c.fill(); c.strokeStyle = col; c.stroke(); }
          if (awE.isStrike && !awE.strikeDone) { c.fillStyle = '#ffd45e'; c.fillRect(b.px - 2, b.py - 9, 4, 4); }
        }
        // vip
        if (aw.vip && aw.vip.alive) {
          const dx = aw.vip.pos.x - v.pos.x, dz = aw.vip.pos.z - v.pos.z; const f = dx * pfx + dz * pfz, rt = dx * pfz - dz * pfx;
          let px = rt * sc, py = -f * sc; const rr = Math.hypot(px, py); if (rr > R - 6) { px *= (R - 6) / rr; py *= (R - 6) / rr; }
          c.fillStyle = '#63e5ea'; c.beginPath(); c.moveTo(px, py - 8); c.lineTo(px + 7, py + 6); c.lineTo(px - 7, py + 6); c.closePath(); c.fill();
        }
        // wingmen
        for (const w of (aw.wingmen || [])) if (w.alive) blip(w.pos.x, w.pos.z, '#63ff9a', 3.2, false);
        // incoming missiles
        for (const r of (G.rockets || [])) if (r.owner === 'enemy' && r.homing && r.life > 0) {
          if (Math.hypot(r.pos.x - v.pos.x, r.pos.z - v.pos.z) > range * 1.3) continue;
          blip(r.pos.x, r.pos.z, '#ff3b30', 2.6, true);
        }
        // player
        c.fillStyle = '#eaf6f8'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6.5, 7); c.lineTo(0, 3.5); c.lineTo(-6.5, 7); c.closePath(); c.fill();
        c.fillStyle = 'rgba(159,178,184,.85)'; c.font = '700 19px "DejaVu Sans Mono",monospace'; c.textAlign = 'center';
        c.fillText(`R ${range}m`, 0, R - 12);
        c.restore();
      }

      // ---- warning strip ----
      const wr = [];
      if (nearestMissile) wr.push(`<span class="bad">⚠ 导弹来袭 ×${missileCount} · ${Math.round(nearestMissile.d)}m · ${nearestMissile.clock}点钟</span>`);
      if (aw.wave === 1 || aw.baseHp < 100) wr.push(`<span class="${aw.baseHp < 100 ? 'bad' : 'ok'}">AEGIS 基地 ${Math.round(aw.baseHp)}%</span>`);
      if (aw.wave === 1) { let near = 1e9; for (const e of aw.contacts) if (e.alive && e._aw && e._aw.isStrike && !e._aw.strikeDone) { near = Math.min(near, Math.hypot(e.pos.x + 26, e.pos.z + 46)); } if (near < 230) wr.push(`<span class="bad">突防机距跑道 ${Math.round(near)}m</span>`); }
      if (aw.vip) wr.push(`<span class="${aw.vip.alive ? 'ok' : 'bad'}">友军空警-500 ${aw.vip.alive ? Math.round(aw.vip.hp / aw.vip.maxHp * 100) + '%' : '已损失'}</span>`);
      if (aw.wave === 5 && aw.datalinkUp) wr.push(`<span class="bad">敌 E-7A 数据链 ONLINE</span>`);
      if (aw.datalinkDownT > 0) wr.push(`<span class="ok">敌数据链瘫痪 ${aw.datalinkDownT.toFixed(1)}s</span>`);
      if (aw.lockDebuffT > 0) wr.push(`<span class="bad">雷达受扰 · 锁定 -50% ${aw.lockDebuffT.toFixed(1)}s</span>`);
      if (aw.ewT > 0) wr.push(`<span class="ok">卫星电子战 ${aw.ewT.toFixed(1)}s</span>`);
      const ws = wr.join('');
      if (ws !== this._lastWarn) { this._lastWarn = ws; this.warn.innerHTML = ws; }
    }
  };
  BP.AirHud = AirHud;

  // --------------------------------------------------------------------------
  // AirWar 2.0 state
  // --------------------------------------------------------------------------
  const AirWar = {
    active: false, ending: false, time: 0, wave: 0, waveState: 'idle', waveT: 0, waveTotal: 0, waveKilled: 0,
    kills: 0, score: 0, contacts: [], wingmen: [], ewT: 0, ewCd: 0, landedOnce: false, aircraftId: 'j20',
    damageTaken: 0, _lastToastT: -99, _warnT: -99, _waveStartHp: 0,
    baseHp: 100, vip: null, vipLost: false, datalinkUp: false, datalinkDownT: 0, lockDebuffT: 0, _bossDown: false,
    mission: null, skyGroup: null, _baseDestroyedPending: false, _toneT: -99, _warnToneT: -99, _vipWarnT: -99, _datalinkMsgT: -99,
    resetRuntime() {
      this.active = false; this.ending = false; this.time = 0; this.wave = 0; this.waveState = 'idle'; this.waveT = 0; this.waveTotal = 0; this.waveKilled = 0;
      this.kills = 0; this.score = 0; this.contacts = []; this.wingmen = []; this.ewT = 0; this.ewCd = 0; this.landedOnce = false; this.damageTaken = 0;
      this.baseHp = 100; this.vip = null; this.vipLost = false; this.datalinkUp = false; this.datalinkDownT = 0; this.lockDebuffT = 0; this._bossDown = false;
      this.mission = null; this._baseDestroyedPending = false; this._toneT = -99; this._warnToneT = -99; this._vipWarnT = -99; this._datalinkMsgT = -99;
      if (this.skyGroup) this.skyGroup.visible = false;
    },
    ensureSave() {
      if (!G.save) return null;
      if (!G.save.airwing) G.save.airwing = BP.defaultAirwing ? BP.defaultAirwing() : { xp: 0, parts: 35, kills: 0, sorties: 0, wins: 0, bestWave: 0, score: 0, selected: 'j20', researched: {}, hull: {}, wingmen: 0, ewUses: 0, f47PreviewSeen: false };
      const aw = G.save.airwing;
      aw.researched = aw.researched || {}; aw.hull = aw.hull || {}; aw.xp = aw.xp || 0; aw.parts = aw.parts == null ? 35 : aw.parts;
      for (const id of Object.keys(BP.AIRCRAFT)) if (aw.hull[id] == null) aw.hull[id] = 100;
      if (!aw.selected || !BP.AIRCRAFT[aw.selected]) aw.selected = 'j20';
      return aw;
    },
    isResearched(itemId) { const aw = this.ensureSave(); return !!(aw && aw.researched && aw.researched[itemId]); },
    isAircraftUnlocked(id) {
      if (id === 'j20') return true;
      const aw = this.ensureSave(); if (!aw) return false;
      const item = RESEARCH.find(r => r.kind === 'aircraft' && r.aircraft === id);
      if (!item) return false;
      return !!(aw.researched[item.id] || aw.researched[id]);
    },
    hasFlightStabilityUpgrade() { return this.isResearched('j20_fcs'); },
    hasSatEW() { return this.isResearched('sat_ew'); },
    hasWingmanLink() { return this.isResearched('wingman'); },
    hullOf(id) { const aw = this.ensureSave(); return aw ? clamp(aw.hull[id] == null ? 100 : aw.hull[id], 0, 100) : 100; },
    wingmanCount(id) {
      const A = BP.AIRCRAFT[id] || BP.AIRCRAFT.j20;
      return (A.builtinWingmen || 0) + (this.hasWingmanLink() ? 2 : 0);
    },
    // ---- R&D & hangar maintenance ----
    research(itemId) {
      const aw = this.ensureSave(); const item = RESEARCH.find(r => r.id === itemId);
      if (!aw || !item) return { ok: false, reason: '未知研发项目' };
      if (aw.researched[itemId]) return { ok: false, reason: '已完成研发' };
      if (aw.xp < item.xp) return { ok: false, reason: `空战经验不足：需要 ${item.xp}，当前 ${aw.xp}` };
      if (aw.parts < item.parts) return { ok: false, reason: `航空零件不足：需要 ${item.parts}，当前 ${aw.parts}` };
      aw.xp -= item.xp; aw.parts -= item.parts; aw.researched[itemId] = true;
      if (item.kind === 'aircraft' && item.aircraft) { aw.hull[item.aircraft] = 100; aw.selected = item.aircraft; if (item.aircraft === 'f47') aw.f47PreviewSeen = true; }
      if (itemId === 'wingman') aw.wingmen = 2;
      BP.saveNow && BP.saveNow();
      return { ok: true, item };
    },
    selectAircraft(id) {
      const aw = this.ensureSave(); if (!aw || !this.isAircraftUnlocked(id)) return false;
      aw.selected = id; BP.saveNow && BP.saveNow(); return true;
    },
    repairCost(id) { return Math.max(4, Math.ceil((100 - this.hullOf(id)) * (this.isResearched('stealth_maint') ? 0.375 : 0.5))); },
    repair(id) {
      const aw = this.ensureSave(); if (!aw) return { ok: false, reason: '无存档' };
      const hull = this.hullOf(id); if (hull >= 100) return { ok: false, reason: '机库整备度已满，无需维修' };
      const cost = this.repairCost(id);
      if (aw.parts < cost) return { ok: false, reason: `航空零件不足：维修需要 ${cost}，当前 ${aw.parts}` };
      aw.parts -= cost; aw.hull[id] = 100; BP.saveNow && BP.saveNow();
      return { ok: true, cost };
    },
    ensureSky() {
      try {
        if (!this.skyGroup) {
          const scene = G.world && G.world.scene; if (!scene) return;
          const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
          for (let i = 0; i < 5; i++) { const gx = 20 + i * 21 + rand(-6, 6), gy = 30 + rand(-9, 9), gr = 22 + rand(-4, 4); const gd = x.createRadialGradient(gx, gy, 2, gx, gy, gr); gd.addColorStop(0, 'rgba(255,255,255,.9)'); gd.addColorStop(.5, 'rgba(255,255,255,.4)'); gd.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gd; x.beginPath(); x.arc(gx, gy, gr, 0, 6.3); x.fill(); }
          const tex = new THREE.CanvasTexture(c); const grp = new THREE.Group(); grp.name = 'awClouds';
          for (let i = 0; i < 28; i++) {
            const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.14 + rand(0, 0.14), depthWrite: false, color: 0xdbe8ee });
            const sp = new THREE.Sprite(mat); const s = 70 + rand(0, 95); sp.scale.set(s, s * 0.42, 1);
            sp.position.set(rand(-720, 720), 105 + rand(0, 340), rand(-720, 720)); sp.userData.vx = rand(1.8, 4.4); grp.add(sp);
          }
          grp.visible = false; scene.add(grp); this.skyGroup = grp;
        }
        this.skyGroup.visible = true;
      } catch (e) { }
    },
    // ---- sortie lifecycle ----
    start(aircraftId, opts) {
      opts = opts || {};
      if (!G.ready) return { ok: false, reason: '游戏尚未初始化' };
      if (this.active) { return { ok: false, reason: '空战出击已在进行中' }; }
      const aw = this.ensureSave(); if (!aw) return { ok: false, reason: '存档尚未初始化' };
      if (!this.isAircraftUnlocked(aircraftId)) return { ok: false, reason: '该机型尚未研发解锁' };
      const A = BP.AIRCRAFT[aircraftId];
      if (this.hullOf(aircraftId) < 15) return { ok: false, reason: '机体已濒临报废，请先在机库维修（需要航空零件）' };
      try { if (BP.VehicleSys && BP.VehicleSys.current) BP.VehicleSys.forceExit(G.player, true); } catch (e) { }
      try { BP.Director.reset(); } catch (e) { }
      try { BP.hideOverlay && BP.hideOverlay(); } catch (e) { }
      this.resetRuntime();
      this.active = true; this.ending = false; this.aircraftId = aircraftId; this.waveState = 'ready'; this.waveT = 0; this.wave = 0; this.mission = MISSION_DEFS[1];
      G.airWarActive = true; G.airWar = true; G.timeScale = 1; G.pausedFrom = null; G.runTime = 0;
      G.playerIsLeader = false;
      G.result = null; G.mission = null; G.missionDef = { id: 'airwar', num: 'AW', name: '制空权 2.0 · AIR SUPREMACY', en: 'AIR SUPREMACY 2.0', openWorld: false };
      G.deployMission = 'airwar'; G.deployInsertion = 0;
      const V = BP.VehicleSys;
      const jet = V.addVehicle('jet', { x: BP.RUNWAY.x, z: BP.RUNWAY.zStart - 0.6, yaw: BP.RUNWAY.yaw, aircraft: aircraftId });
      const hull = this.hullOf(aircraftId);
      jet._awHpMul = 14;
      jet.maxHp = Math.round(A.hp * jet._awHpMul * (0.72 + 0.28 * hull / 100)); jet.hp = jet.maxHp; jet._awInitHp = jet.maxHp;
      jet.wingmanCd = 0; jet.abFuel = 1;
      let p = G.player;
      if (!p) { try { p = G.player = new BP.Player(); } catch (e) { console.warn('make player failed', e); } }
      if (!p) return { ok: false, reason: '玩家初始化失败' };
      if (!p.weapon) {
        try {
          p.spawn({ primary: 'ar', primary2: 'smg', sidearmAtts: {}, atts: {}, operator: 'assault', playerSlot: 0, isLeader: false, playerRoleId: 'pilot', playerRoleLabel: '飞行员', extraStims: 0, supports: [] },
            { x: BP.RUNWAY.x, z: BP.RUNWAY.zStart - 0.6, yaw: BP.RUNWAY.yaw }, 'assault');
        } catch (e) { console.warn('pilot spawn failed', e); }
      }
      p.dead = false; p.hp = Math.max(p.hp || 100, 85); p.onGround = true; p.inVehicle = false;
      p.pos.set(jet.pos.x, jet.pos.y, jet.pos.z);
      try { V.enter(p, jet); } catch (e) { console.warn('enter jet failed', e); }
      const wc = this.wingmanCount(aircraftId);
      for (let i = 0; i < wc; i++) this.spawnWingman(i, wc, jet);
      try { if (BP.Director) { BP.Director.stage = { title: '制空权 2.0 · 跑道滑跑起飞', type: 'airwar', detail: '' }; BP.Director.stageActive = false; BP.Director.prompt = ''; BP.Director.detail = ''; BP.Director.progress = 0; } } catch (e) { }
      G.stats = G.stats || {};
      G.stats.airKills = G.stats.airKills || 0; G.stats._cicIntro = true;
      try { if (BP.startPlaying) BP.startPlaying(); } catch (e) { console.warn('startPlaying', e); }
      try { G.mode = 'playing'; G.timeScale = 1; BP.hideOverlay && BP.hideOverlay(); BP.setHudVisible && BP.setHudVisible(true); if (BP.showLockPrompt) BP.showLockPrompt(false); } catch (e) { }
      try { if (BP.requestLock) BP.requestLock(); } catch (e) { }
      this.ensureSky(); AirHud.show();
      BP.toast && BP.toast(`${A.name} 跑道就绪 · 按 W 加油门滑跑，达到 ${Math.round(A.takeoff * 3.6)}km/h 后抬起机头起飞 · 空中按住右键锁定目标`, 'good', 5600);
      BP.radio && BP.radio('AEGIS-7 TOWER', `塔台：${A.short} 获准使用 AEGIS 跑道。本次任务为 6 阶段递进空战——起飞后查看任务简报，祝好运。`, 4800);
      return { ok: true, aircraftId };
    },
    spawnWingman(i, total, jet) {
      let m; try { m = BP.AircraftModels.make('gj11'); } catch (e) { return; }
      const scene = G.world && G.world.scene; if (!scene) return;
      m.root.position.set(jet.pos.x + (i === 0 ? -12 : 12), jet.pos.y + 5, jet.pos.z - 8);
      scene.add(m.root);
      const w = { id: 'wm' + i, root: m.root, pos: m.root.position, yaw: jet.yaw, alive: true, hp: 260, maxHp: 260, cd: 1.4 + i * 0.9, side: i === 0 ? -1 : 1, slot: i, tgt: null, resupplyT: 0, isWingman: true, _vx: 0, _vy: 0, _vz: 0 };
      this.wingmen.push(w);
    },
    clearWingmen() {
      for (const w of this.wingmen) { if (w.root && w.root.parent) w.root.parent.remove(w.root); }
      this.wingmen = [];
    },
    clearVip() { if (this.vip) { if (this.vip.root && this.vip.root.parent) this.vip.root.parent.remove(this.vip.root); this.vip = null; } },
    clearEnemies() {
      for (const e of (G.enemies || [])) { try { e.dispose && e.dispose(); } catch (er) { } if (e.group && e.group.parent) e.group.parent.remove(e.group); if (e.shadow && e.shadow.parent) e.shadow.parent.remove(e.shadow); }
      if (G.enemies) G.enemies.length = 0;
      for (const r of (G.rockets || [])) if (r.mesh && r.mesh.parent) r.mesh.parent.remove(r.mesh);
      if (G.rockets) G.rockets.length = 0;
      for (const g of (G.projectiles || [])) if (g.mesh && g.mesh.parent) g.mesh.parent.remove(g.mesh);
      if (G.projectiles) G.projectiles.length = 0;
      this.contacts = [];
    },
    spawnVip() {
      try {
        const m = BP.AircraftModels.make('kj500'); if (!m) return;
        m.root.position.set(140, 195, -320); m.root.rotation.order = 'YXZ';
        if (G.world && G.world.scene) G.world.scene.add(m.root);
        this.vip = { isAwVip: true, alive: true, hp: 5200, maxHp: 5200, pos: m.root.position, root: m.root, yaw: 0, ang: 0.4, hitT: -99, name: '空警-500 预警机' };
      } catch (e) { }
    },
    updateVip(dt) {
      const vp = this.vip; if (!vp || !vp.alive) return;
      vp.ang += dt * 0.095; const cx = 140, cz = -320, rx = 160, rz = 120;
      const nx = cx + Math.cos(vp.ang) * rx, nz = cz + Math.sin(vp.ang) * rz;
      const dx = -Math.sin(vp.ang) * rx, dz = Math.cos(vp.ang) * rz;
      vp.yaw = angleLerp(vp.yaw || 0, Math.atan2(dx, dz), 1 - Math.exp(-2.2 * dt));
      vp.pos.set(nx, 195 + Math.sin(G.runTime * 0.3) * 4, nz);
      if (vp.root) { vp.root.position.copy(vp.pos); vp.root.rotation.set(0, vp.yaw, -0.2); }
    },
    damageWingman(w, dmg) {
      if (!w || !w.alive) return;
      w.hp -= dmg; w.hitT = G.runTime;
      if (w.hp <= 0) {
        w.alive = false; w.hp = 0; if (w.root) w.root.visible = false;
        try { FX.explosion({ x: w.pos.x, y: w.pos.y, z: w.pos.z }, 11); } catch (e) { }
        BP.toast && BP.toast(`忠诚僚机 ${w.slot + 1} 被击落！`, 'danger', 2600);
      }
    },
    damageVip(dmg) {
      const vp = this.vip; if (!vp || !vp.alive) return;
      vp.hp -= dmg; vp.hitT = G.runTime;
      if (vp.hp <= 0) {
        vp.hp = 0; vp.alive = false; if (vp.root) vp.root.visible = false;
        try { FX.explosion({ x: vp.pos.x, y: vp.pos.y, z: vp.pos.z }, 26); } catch (e) { }
        this.vipLost = true; this.score = Math.max(0, this.score - 1000);
        BP.toast && BP.toast('空警-500 被击落！护航失败 · 空情雷达范围下降 · 得分 -1000', 'danger', 3800);
        BP.radio && BP.radio('AEGIS-7 CIC', '空警-500 信号消失……我方空情支援中断，雷达探测范围缩减至 300m。继续完成任务！', 3800);
      } else if (G.runTime - (vp.lastWarnT || -99) > 3.2) {
        vp.lastWarnT = G.runTime;
        BP.toast && BP.toast(`⚠ 空警-500 遭导弹攻击！机体 ${Math.round(vp.hp / vp.maxHp * 100)}%`, 'danger', 2200);
      }
    },
    spawnWave(n) {
      this.wave = n; this.waveState = 'active'; this.waveT = 0; this.waveKilled = 0; this.waveTotal = 0; this.wave = n;
      const m = MISSION_DEFS[n] || MISSION_DEFS[ARENA.maxWaves]; this.mission = m;
      this.clearVip();
      const comp = WAVE_DEFS[n] || WAVE_DEFS[ARENA.maxWaves];
      const p = G.player; const pj = p && p.vehicleRef && p.vehicleRef.type === 'jet' ? p.vehicleRef : null;
      const hpMul = 1.0 + 0.08 * (n - 1);
      const baseAng = -Math.PI / 2 + (n % 2 ? 0.25 : -0.25);
      for (let i = 0; i < comp.length; i++) {
        const [acId, name, hpM, isDrone, role] = comp[i];
        let x, y, z;
        if (role === 'strike') { x = -26 + (i === 0 ? -36 : 36) + rand(-6, 6); z = -520 - i * 18; y = 96; }
        else if (role === 'hunter') { x = 360 + i * 46; z = -470 - i * 16; y = 116; }
        else {
          const ang = baseAng + (i - (comp.length - 1) / 2) * 0.37 + rand(-0.07, 0.07);
          const R = 440 + (i % 3) * 44 + rand(-18, 18);
          x = clamp((pj ? pj.pos.x * 0.35 : 0) + Math.cos(ang) * R * 0.62, -560, 560);
          z = clamp(-170 + Math.sin(ang) * R * 0.62, -630, 250);
          y = acId === 'e7' ? 170 : 95 + (i % 4) * 18 + rand(-8, 8);
        }
        const e = this.spawnAirUnit(acId, x, y, z, { name, hpMul: hpMul * hpM, wave: n, isDrone, role });
        if (e) this.waveTotal++;
      }
      if (n === 3) this.spawnVip();
      try { const D = BP.Director; if (D) { D.stage = { title: `制空权 2.0 · 第 ${n}/${ARENA.maxWaves} 波 · ${mTitle(m)}`, type: 'airwar' }; D.stageActive = false; D.progress = 0; D.prompt = ''; D.detail = ''; } } catch (er) { }
      AirHud.cardFor(n);
      BP.toast && BP.toast(`第 ${n}/6 波 · ${mTitle(m)} · ${isEn() ? m.enTitle : m.title}`, 'danger', 3200);
      BP.radio && BP.radio('AEGIS-7 CIC', mBrief(m), 5200);
      try { AudioSys.radio && AudioSys.radio(); } catch (er) { }
    },
    spawnAirUnit(acId, x, y, z, opts) {
      const AC = BP.AIRCRAFT[acId]; if (!AC || !BP.Director || !BP.Enemy) return null;
      opts = opts || {};
      const hpMul = opts.hpMul || 1;
      const role = opts.role || 'escort';
      const e = BP.Director.spawnEnemy('jet', x, z, { y, name: opts.name || AC.name, yaw: 0, alerted: true });
      if (!e) return null;
      let m = null; try { m = BP.AircraftModels.make(acId); } catch (er) { }
      if (m) {
        if (e.group && e.group.parent) e.group.parent.remove(e.group);
        e.group = m.root; e.body = m.body; e.rotors = []; e.hitMeshes = [];
        for (const mesh of m.meshes) { mesh.userData.entity = e; mesh.userData.zone = 'chest'; e.hitMeshes.push(mesh); }
        if (G.world && G.world.scene) G.world.scene.add(e.group);
        e.group.position.copy(e.pos);
      }
      const hp = Math.round(AC.hp * (1.0 + 0.08 * ((opts.wave || 1) - 1)) * hpMul * 2.0);
      e.maxHp = hp; e.hp = hp;
      e.def = Object.assign({}, e.def, { name: opts.name || AC.name, hp, armor: AC.armor, armorClass: 'air', jet: true, fly: true, speed: AC.cruise, score: AC.hp, stealth: AC.faction === 'west' && (AC.rcs || 1) < 0.15 });
      e.displayName = opts.name || AC.name; e.ac = AC; e.isJet = true; e.isUCAV = false; e.isHeli = false;
      e.reaction = 0.8; e.missileCd = rand(4.8, 7.4); e.cannonT = 0.5; e._awCounted = false;
      const isAwacs = acId === 'e7', boss = role === 'boss', isStrike = role === 'strike', isHunter = role === 'hunter', ace = role === 'ace';
      e._aw = {
        acId, short: AC.short, name: opts.name || AC.name, role, isDrone: !!opts.isDrone, isAwacs, boss, isStrike, isHunter, ace,
        speed: AC.cruise * (isAwacs ? 0.75 : 1.12) * (acId === 'mq28' ? 1.18 : 1) * (ace || boss ? 1.06 : 1),
        dir: Math.random() < 0.5 ? -1 : 1, seed: rand(0, 6.28), orbitAng: Math.atan2(e.pos.z - (G.player ? G.player.pos.z : 0), e.pos.x - (G.player ? G.player.pos.x : 0)), orbitInit: true,
        altOff: (isAwacs ? 20 : rand(-16, 22)), roll: 0, prevYaw: 0, flareCd: rand(2, 5), gunCd: 0, missileCd: rand(4.2, 7.0),
        homeX: -60 - (Math.random() < 0.5 ? 200 : -150), homeZ: -260 + rand(-60, 60), t: rand(0, 6.28), isAwacs, missileAmmo: 14, score: Math.round(AC.hp * (AC.gen >= 6 ? 2.0 : 1.0)), boss,
        strikeDone: false, evadeT: 0, evadeDir: 1, breakT: 0, breakDir: 1, breakCd: rand(2.5, 5), phase: 0, incoming: false, threatScanT: 0,
        vx: 0, vy: 0, vz: 0, stealth: AC.faction === 'west' && (AC.rcs || 1) < 0.15
      };
      e.update = function (dt) { AirWar.enemyAI(this, dt); };
      e.orbitDir = e._aw.dir; e._vx = 0; e._vz = 0; e.moving = true;
      this.contacts.push(e);
      return e;
    },
    spawnReinforcements(n) {
      const boss = this.contacts.find(e => e.alive && e._aw && e._aw.boss); if (!boss) return;
      let spawned = 0;
      for (let i = 0; i < n; i++) {
        const x = clamp(boss.pos.x + (i ? 42 : -42), -650, 650), z = clamp(boss.pos.z - 60, -650, 650), y = clamp(boss.pos.y - 12 + rand(-5, 5), 80, 280);
        const e = this.spawnAirUnit('mq28', x, y, z, { name: 'MQ-28 增援僚机', hpMul: 1.15, wave: 6, isDrone: true, role: 'drone' });
        if (e) { this.waveTotal++; spawned++; }
      }
      if (spawned) BP.toast && BP.toast(`F-47 释放 ${spawned} 架 MQ-28 增援无人僚机！`, 'warn', 2600);
    },
    onBaseHit(e) {
      if (!this.active || !e || (e._aw && e._aw.strikeDone)) return;
      e._aw.strikeDone = true; e._aw.role = 'escort'; e._aw.missileCd = Math.max(e._aw.missileCd, 3);
      this.baseHp = Math.max(0, this.baseHp - 50);
      try { FX.explosion({ x: -26, y: 6, z: -58 }, 24); FX.flash({ x: -26, y: 10, z: -58 }, 180, 0.5, 0xff8a3c); const sp = AudioSys.spatial ? AudioSys.spatial({ x: -26, y: 4, z: -58 }) : { pan: 0, dist: 40 }; AudioSys.explosion && AudioSys.explosion(sp.pan, sp.dist); } catch (er) { }
      BP.toast && BP.toast(`⚠ ${e.displayName} 向 AEGIS-7 跑道投弹！基地完整度 ${this.baseHp}%`, 'danger', 3800);
      BP.radio && BP.radio('AEGIS-7 TOWER', '跑道遭袭！损伤管制小组就位——击落剩余突防机！', 3400);
      if (G.player) G.player.shake = Math.min(1, (G.player.shake || 0) + 0.45);
      if (this.baseHp <= 0) this._baseDestroyedPending = true;
    },
    enemyAI(e, dt) {
      const aw = e._aw; if (!aw) return;
      const AC = e.ac || BP.AIRCRAFT.j20; const p = G.player;
      if (!e.alive) {
        e.deathT = (e.deathT || 0) + dt;
        e.pos.y = Math.max(0.8, e.pos.y - (7 + Math.min(e.deathT, 6) * 9) * dt);
        e.pos.x += (aw.vx || 0) * dt * 0.45; e.pos.z += (aw.vz || 0) * dt * 0.45;
        if (e.group) { e.group.position.copy(e.pos); e.group.rotation.z += dt * 3.6; e.group.rotation.x += dt * 1.1; }
        if (e.deathT < 3.4 && Math.random() < dt * 24) { try { FX.flash({ x: e.pos.x, y: e.pos.y, z: e.pos.z }, 95, 0.24, 0xff8a3c); FX.sparkBurst({ x: e.pos.x, y: e.pos.y, z: e.pos.z }, { x: 0, y: 1, z: 0 }, 5, 0xffb05a, 8, 0.08, 4, 0.5); } catch (er) { } }
        return;
      }
      aw.t = (aw.t || 0) + dt;
      const x0 = e.pos.x, y0 = e.pos.y, z0 = e.pos.z;
      e.reaction = Math.max(0, (e.reaction || 0) - dt);
      const v = p ? p.vehicleRef : null; const hasJet = !!(v && v.type === 'jet' && v.alive && p && !p.dead);
      const jammed = this.ewT > 0;
      const dl = !!(this.datalinkUp && this.datalinkDownT <= 0 && !jammed);
      const bossRage = !!(aw.boss && aw.phase >= 2);
      const px = hasJet ? v.pos.x : (p ? p.pos.x : 0), py = hasJet ? v.pos.y : 60, pz = hasJet ? v.pos.z : 0;
      const dx = px - e.pos.x, dy = py - e.pos.y, dz = pz - e.pos.z; const dist = Math.hypot(dx, dy, dz) || 1;
      // --- threat scan & defensive reactions ---
      if (G.runTime > (aw.threatScanT || 0)) {
        aw.threatScanT = G.runTime + 0.12; aw.incoming = false;
        for (const r of (G.rockets || [])) { if (r.owner === 'player' && r.homing && r.target === e) { const dd = Math.hypot(r.pos.x - e.pos.x, r.pos.y - e.pos.y, r.pos.z - e.pos.z); if (dd < 255) { aw.incoming = true; break; } } }
      }
      if (aw.incoming && aw.evadeT <= 0 && aw.breakT <= 0) { aw.evadeT = 0.95 + Math.random() * 0.45; aw.evadeDir = Math.random() < 0.5 ? -1 : 1; }
      if (aw.evadeT > 0) aw.evadeT = Math.max(0, aw.evadeT - dt);
      if (aw.breakT > 0) aw.breakT = Math.max(0, aw.breakT - dt);
      aw.breakCd -= dt;
      if (!aw.isAwacs && !aw.isStrike && !aw.isHunter && aw.evadeT <= 0 && aw.breakT <= 0 && aw.breakCd <= 0) {
        const hd = Math.hypot(dx, dz) || 1; const fdot = (dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw)) / hd;
        if (fdot < -0.55 && dist < 220) { aw.breakT = rand(0.9, 1.4); aw.breakDir = Math.random() < 0.5 ? -1 : 1; aw.breakCd = rand(4.2, 7.0); }
      }
      const evading = aw.evadeT > 0, breaking = aw.breakT > 0;
      // --- choose steering target by role ---
      let tx, ty, tz, turnMul = 1, spdMul = 1;
      if (aw.isAwacs) {
        const a = aw.seed + aw.t * 0.08; tx = aw.homeX + Math.cos(a) * 190; tz = aw.homeZ + Math.sin(a) * 95; ty = 165 + Math.sin(aw.t * 0.25) * 8;
      } else if (aw.isStrike && !aw.strikeDone && hasJet) {
        tx = -26; tz = -46; ty = 88; spdMul = 1.14;
        if (Math.hypot(e.pos.x - tx, e.pos.z - tz) < 62) this.onBaseHit(e);
      } else if (aw.isHunter && this.vip && this.vip.alive && hasJet) {
        const vx = this.vip.pos.x, vz = this.vip.pos.z, vd = Math.hypot(vx - e.pos.x, vz - e.pos.z);
        aw.orbitAng += aw.dir * dt * (vd < 310 ? 0.52 : 0.24);
        tx = vx + Math.cos(aw.orbitAng) * 225; tz = vz + Math.sin(aw.orbitAng) * 225; ty = clamp(this.vip.pos.y + 22 + Math.sin(aw.t * 0.5) * 9, 120, 320); spdMul = 1.05;
      } else if (evading) {
        const dir = aw.evadeDir; turnMul = 1.32; spdMul = 1.08;
        tx = e.pos.x + Math.sin(e.yaw + dir * 1.5) * 115; tz = e.pos.z + Math.cos(e.yaw + dir * 1.5) * 115; ty = clamp(e.pos.y + (dir > 0 ? 10 : -24), 62, 345);
      } else if (breaking) {
        const dir = aw.breakDir; turnMul = 1.28; spdMul = 1.07;
        tx = e.pos.x + Math.sin(e.yaw + dir * 1.55) * 105; tz = e.pos.z + Math.cos(e.yaw + dir * 1.55) * 105; ty = clamp(e.pos.y + (dir > 0 ? 20 : -16), 62, 345);
      } else if (!hasJet) {
        aw.orbitAng += aw.dir * dt * 0.18; tx = -26 + Math.cos(aw.orbitAng) * 260; tz = -140 + Math.sin(aw.orbitAng) * 170; ty = 120 + Math.sin(aw.t) * 8;
      } else {
        const wantR = AC.id === 'mq28' ? 108 : (aw.boss ? 128 : (aw.ace ? 116 : 124));
        aw.orbitAng += aw.dir * dt * (dist < 70 ? 1.02 : (jammed ? 0.32 : 0.55));
        if (Math.random() < dt * 0.055) aw.dir *= -1;
        tx = px + Math.cos(aw.orbitAng) * wantR; tz = pz + Math.sin(aw.orbitAng) * wantR;
        ty = clamp(py + aw.altOff + Math.sin(aw.t * 0.42 + aw.seed) * 14, 54, 350);
        if (dist < 50) { tx = e.pos.x + Math.sin(e.yaw) * 112; tz = e.pos.z + Math.cos(e.yaw) * 112; ty = clamp(e.pos.y + 6, 64, 350); spdMul = 1.12; }
      }
      if (bossRage) { turnMul *= 1.18; spdMul *= 1.16; } else if (aw.boss && aw.phase >= 1) { turnMul *= 1.07; spdMul *= 1.06; }
      if (aw.ace) turnMul *= 1.12;
      if (jammed) spdMul *= 0.9;
      // keep steering point inside arena
      const lim = ARENA.bound - 60; tx = clamp(tx, -lim, lim); tz = clamp(tz, -lim, lim);
      const wantYaw = Math.atan2(tx - e.pos.x, tz - e.pos.z);
      let turn = clamp((AC.turn || 2.4) * 0.78, 1.12, 2.35) * turnMul;
      if (aw.boss) turn *= 1.08;
      turn = clamp(turn, 1.05, 3.1);
      e.yaw = angleLerp(e.yaw, wantYaw, 1 - Math.exp(-turn * dt));
      let spd = aw.speed * spdMul;
      if (!aw.isStrike || aw.strikeDone) spd *= (dist > 300 ? 1.12 : dist < 120 ? 0.93 : 1.02) * (jammed ? 0.86 : 1);
      let nx = clamp(e.pos.x + Math.sin(e.yaw) * spd * dt, -ARENA.bound, ARENA.bound);
      let nz = clamp(e.pos.z + Math.cos(e.yaw) * spd * dt, -ARENA.bound, ARENA.bound);
      e.pos.x = nx; e.pos.z = nz; e.pos.y = clamp(damp(e.pos.y, ty, 0.9, dt), 46, 390);
      aw.vx = (e.pos.x - x0) / Math.max(dt, 0.008); aw.vy = (e.pos.y - y0) / Math.max(dt, 0.008); aw.vz = (e.pos.z - z0) / Math.max(dt, 0.008);
      e._vx = aw.vx; e._vy = aw.vy; e._vz = aw.vz;
      const dyaw = normAngle(e.yaw - aw.prevYaw) / Math.max(dt, 0.008); aw.prevYaw = e.yaw;
      aw.roll = damp(aw.roll, clamp(dyaw * 0.55, -0.95, 0.95) + (evading || breaking ? (evading ? aw.evadeDir : aw.breakDir) * 0.35 : 0), 3.2, dt);
      if (e.group) { e.group.position.copy(e.pos); e.group.rotation.order = 'YXZ'; e.group.rotation.set(clamp((ty - e.pos.y) * 0.012, -0.22, 0.22), e.yaw, aw.roll); e.group.visible = true; }
      e.moving = true; e.state = 'combat';
      if (!hasJet || aw.isAwacs) return;
      aw.flareCd -= dt; aw.gunCd -= dt; aw.missileCd -= dt;
      // --- hunter fires specially at the friendly AWACS ---
      if (aw.isHunter && this.vip && this.vip.alive) {
        const vp = this.vip; const vd = Math.hypot(vp.pos.x - e.pos.x, vp.pos.y - e.pos.y, vp.pos.z - e.pos.z);
        if (vd < 340 && aw.missileCd <= 0 && aw.missileAmmo > 0 && e.reaction <= 0) {
          aw.missileCd = rand(5.4, 7.8) * (jammed ? 2.4 : 1) * (dl ? 0.85 : 1); aw.missileAmmo--;
          const m = { x: e.pos.x + Math.sin(e.yaw) * 6, y: e.pos.y - 0.2, z: e.pos.z + Math.cos(e.yaw) * 6 };
          let mx = vp.pos.x - m.x, my = vp.pos.y - m.y, mz = vp.pos.z - m.z; const ml = Math.hypot(mx, my, mz) || 1; const mspd = 66;
          BP.Director.fireRocket(m, { x: mx / ml * mspd, y: my / ml * mspd, z: mz / ml * mspd }, { kind: 'jet', owner: 'enemy', dmg: 560 * (0.82 + 0.05 * this.wave), radius: 4.4, pen: 0.5, gravity: 0.15, speed: mspd, homing: true, target: vp, turnRate: 0.86 * (jammed ? 0.3 : 1), life: 13, fuse: 13, vehicleMul: 1, weapon: { name: AC.short + ' 反预警机导弹', pen: 0.5, antiAir: true } });
          try { FX.flash(m, 50, 0.08, 0xffa25c); } catch (er) { }
          if (G.runTime - this._vipWarnT > 4.2) { this._vipWarnT = G.runTime; BP.toast && BP.toast(`⚠ ${e.displayName} 向空警-500 发射导弹！优先击落猎手！`, 'danger', 2400); }
        }
        return;
      }
      // --- enemy defensive flares vs player/wingman homing missiles ---
      if ((AC.faction === 'west' && (AC.rcs || 1) < 0.2) || aw.ace || aw.boss) {
        if (aw.flareCd <= 0) {
          let threat = null;
          for (const r of (G.rockets || [])) {
            if (r.owner !== 'player' || !r.homing || r.life <= 0 || r.target !== e) continue;
            const dd = Math.hypot(r.pos.x - e.pos.x, r.pos.y - e.pos.y, r.pos.z - e.pos.z);
            const ne = AC.gen >= 6 || aw.ace || aw.boss ? 50 : 60;
            if (dd > ne && dd < (AC.gen >= 6 || aw.ace ? 155 : 138)) { threat = r; break; }
          }
          if (threat) {
            aw.flareCd = (AC.gen >= 6 || aw.boss) ? (aw.phase >= 1 ? 6.2 : 8.2) : (aw.ace ? 7.6 : 9.8);
            const chance = (AC.gen >= 6 || aw.boss) ? 0.36 : (aw.ace ? 0.34 : (AC.id === 'mq28' ? 0.48 : 0.54));
            if (AC.id === 'mq28' && !aw.ace && !aw.boss) { /* MQ-28 has no flares */ }
            else if (Math.random() < chance) {
              let broken = 0;
              for (const r of (G.rockets || [])) {
                if (r.owner !== 'player' || !r.homing || r.target !== e) continue;
                if (Math.hypot(r.pos.x - e.pos.x, r.pos.y - e.pos.y, r.pos.z - e.pos.z) < 175) { r.homing = false; r.lostLock = true; broken++; }
              }
              try { FX.flash(e.pos, 140, 0.22, 0xfff0b8); FX.sparkBurst(e.pos, { x: 0, y: 1, z: 0 }, 26, 0xffe2a0, 14, 0.12, 9, 0.85); } catch (er) { }
              if (broken && G.runTime - this._lastToastT > 4.5) { this._lastToastT = G.runTime; BP.toast && BP.toast(`${e.displayName} 释放干扰弹！导弹丢失锁定 — 贴近到不可逃逸区或切 Q 近距弹`, 'warn', 2400); }
            }
          }
        }
      }
      // --- enemy missile vs player ---
      aw.missileAmmo = aw.missileAmmo == null ? 14 : aw.missileAmmo;
      const mRange = dl ? 385 : 345;
      if (dist < mRange && aw.missileCd <= 0 && e.reaction <= 0 && aw.missileAmmo > 0) {
        aw.missileCd = rand(5.4, 8.2) * (AC.id === 'mq28' ? 1.55 : 1) * (jammed ? 2.6 : 1) * (dl ? 0.8 : 1) * (bossRage ? 0.85 : 1) * (aw.ace ? 1.12 : 1);
        aw.missileAmmo--;
        const m = { x: e.pos.x + Math.sin(e.yaw) * 6 + Math.cos(e.yaw) * 2.1, y: e.pos.y - 0.2, z: e.pos.z + Math.cos(e.yaw) * 6 - Math.sin(e.yaw) * 2.1 };
        const lead = dist / 68 * 0.42;
        let pxp = px + (v.velX || v._vx || 0) * lead, pyp = py + (v.velY || v._vy || 0) * lead, pzp = pz + (v.velZ || v._vz || 0) * lead;
        if (jammed) { pxp += rand(-18, 18); pyp += rand(-8, 8); pzp += rand(-18, 18); } else if (!dl) { pxp += rand(-4, 4); pzp += rand(-4, 4); }
        let mx = pxp - m.x, my = pyp - m.y, mz = pzp - m.z; const ml = Math.hypot(mx, my, mz) || 1; mx /= ml; my /= ml; mz /= ml;
        const mspd = AC.id === 'f47' ? 78 : 66;
        BP.Director.fireRocket(m, { x: mx * mspd, y: my * mspd, z: mz * mspd }, { kind: 'jet', owner: 'enemy', dmg: (AC.id === 'f47' ? 1100 : AC.id === 'mq28' ? 450 : 820) * (0.78 + 0.05 * this.wave), radius: 4.0, pen: 0.5, gravity: 0.2, speed: mspd, homing: true, target: hasJet ? v : null, turnRate: (AC.id === 'f47' ? 0.98 : AC.id === 'f22' ? 0.86 : 0.72) * (dl ? 1.14 : 1) * (bossRage ? 1.07 : 1) * (jammed ? 0.28 : 1), life: 14, fuse: 14, vehicleMul: 1, weapon: { name: AC.short + ' 空空导弹', pen: 0.5, antiAir: true } });
        try { FX.flash(m, 55, 0.08, 0xffa25c); const sp = AudioSys.spatial(e.pos); AudioSys.enemyShot && AudioSys.enemyShot('jet', sp.pan, sp.dist); } catch (er) { }
        if (G.runTime - this._warnT > 3.4) { this._warnT = G.runTime; BP.toast && BP.toast(`${e.displayName} 发射空空导弹！按 C 放干扰弹并大过载规避${jammed ? '（卫星电子战已削弱其制导）' : dl ? '（敌数据链引导 · 更精准）' : ''}`, 'danger', 2300); }
      }
      // --- enemy cannon ---
      if (dist < 86 && aw.gunCd <= 0 && e.reaction <= 0 && !jammed) {
        const fw = { x: Math.sin(e.yaw), y: 0, z: Math.cos(e.yaw) };
        const dot = (dx * fw.x + dz * fw.z) / (Math.hypot(dx, dz) || 1);
        if (dot > (dl ? 0.78 : 0.80)) {
          aw.gunCd = 0.16;
          const m = { x: e.pos.x + fw.x * 5.4, y: e.pos.y - 0.05, z: e.pos.z + fw.z * 5.4 };
          const dmg = (AC.id === 'f47' ? 26 : AC.id === 'f22' ? 22 : 18) * (0.85 + 0.06 * this.wave) * (aw.ace ? 1.1 : 1);
          try { e.damagePlayerBullet(dmg, 0.042, m, 'jet'); } catch (er) { }
          try { const sp = AudioSys.spatial(e.pos); if (Math.random() < 0.4) AudioSys.enemyShot && AudioSys.enemyShot('jet', sp.pan, sp.dist); } catch (er) { }
        }
      }
    },
    onJetTick() { },
    onLanded(v, p) {
      if (!this.active || !v || !v.aircraft) return;
      const A = v.aircraft;
      v.hp = Math.min(v.maxHp, v.hp + v.maxHp * 0.42);
      v.ammo = A.gun ? A.gun.ammo : v.ammo; v.reloadT = 0;
      v.secAmmo = A.bvr ? A.bvr.count : v.secAmmo; v.secondaryCd = 0;
      v.wvrAmmo = A.wvr ? A.wvr.count : v.wvrAmmo; v.wvrCd = 0;
      v.flares = A.flares; v.flareCd = 0; v.recoilP = 0; v.recoilY = 0; v.stabPenalty = 0; v.abFuel = 1;
      this.landedOnce = true;
      BP.toast && BP.toast(`AEGIS 机库快速整备完成 · 机体 +42% · 弹药/干扰弹/加力燃料已补满 · 按 W 可再次起飞`, 'good', 3600);
      if (this.wingmen.length) for (const w of this.wingmen) { w.alive = true; w.hp = w.maxHp; w.pos.set(v.pos.x + w.side * 14, v.pos.y + 4, v.pos.z - 8); if (w.root) w.root.visible = true; }
      this.ewCd = Math.max(0, this.ewCd - 8);
    },
    updateWingmen(dt, jet) {
      if (!this.wingmen.length) return;
      for (const w of this.wingmen) {
        if (!w.alive) { if (w.root && w.root.visible) w.root.visible = false; continue; }
        w.root.visible = true;
        const onGround = !!(jet && (jet.airState === 'ground' || jet.airState === 'rollout'));
        const fx = Math.sin(jet ? jet.yaw : 0), fz = Math.cos(jet ? jet.yaw : 0);
        const rx = Math.cos(jet ? jet.yaw : 0), rz = -Math.sin(jet ? jet.yaw : 0);
        const tx = onGround ? (jet ? jet.pos.x : -26) + w.side * 14 : ((jet ? jet.pos.x : -26) - fx * 24 + rx * w.side * 15);
        const tz = onGround ? (jet ? jet.pos.z : -40) + 14 : ((jet ? jet.pos.z : -30) - fz * 24 + rz * w.side * 15);
        const ty = onGround ? 12 : (jet ? jet.pos.y : 70) + 5.5;
        const ox = w.pos.x, oz = w.pos.z;
        w.pos.x = damp(w.pos.x, tx, 1.4, dt); w.pos.z = damp(w.pos.z, tz, 1.4, dt); w.pos.y = damp(w.pos.y, ty, 1.5, dt);
        w._vx = (w.pos.x - ox) / Math.max(dt, 0.008); w._vz = (w.pos.z - oz) / Math.max(dt, 0.008);
        const vx = tx - w.pos.x, vz = tz - w.pos.z;
        const targetYaw = (Math.abs(vx) + Math.abs(vz) > 1.5) ? Math.atan2(vx, vz) : (jet ? jet.yaw : 0);
        w.yaw = angleLerp(w.yaw, targetYaw, 1 - Math.exp(-3.5 * dt));
        w.root.position.copy(w.pos); w.root.rotation.order = 'YXZ'; w.root.rotation.set(0, w.yaw, clamp(normAngle(targetYaw - w.yaw) * 1.4, -0.5, 0.5));
        w.cd -= dt;
        if (w.cd <= 0 && this.active && this.contacts.length) {
          const pv = G.player && G.player.vehicleRef;
          let best = null, bs = 1e9;
          const pri = pv && pv.awLockTarget && pv.awLockTarget.alive ? pv.awLockTarget : null;
          for (const e of this.contacts) {
            if (!e.alive) continue;
            const d = Math.hypot(e.pos.x - w.pos.x, e.pos.y - w.pos.y, e.pos.z - w.pos.z);
            if (d > 430 || d < 16) continue;
            let sc = d; if (e === pri) sc *= 0.35; if (e._aw && e._aw.boss) sc *= 0.75; if (e._aw && e._aw.isAwacs) sc *= 0.55;
            if (sc < bs) { bs = sc; best = e; }
          }
          if (best) {
            w.cd = rand(2.7, 3.6);
            const m = { x: w.pos.x, y: w.pos.y - 0.1, z: w.pos.z };
            const d = Math.hypot(best.pos.x - w.pos.x, best.pos.y - w.pos.y, best.pos.z - w.pos.z) || 1;
            const spd = 96, lead = d / spd * 0.5;
            let mx = best.pos.x + (best._vx || 0) * lead - m.x, my = best.pos.y + 0.2 - m.y, mz = best.pos.z + (best._vz || 0) * lead - m.z; const ml = Math.hypot(mx, my, mz) || 1;
            BP.Director.fireRocket(m, { x: mx / ml * spd, y: my / ml * spd, z: mz / ml * spd }, { kind: 'wingman', owner: 'player', dmg: 215, radius: 4.8, pen: 0.6, gravity: 0.1, speed: spd, homing: true, target: best, turnRate: 3.1, life: 7.5, vehicleMul: 1, extraDmg: 70, weapon: { name: '攻击-11 僚机 · 空空导弹', pen: 0.6, antiAir: true } });
            try { FX.flash(m, 42, 0.07, 0x9fdcff); } catch (er) { }
          } else w.cd = 0.8;
        }
      }
    },
    hudExtra(v, p) {
      const alive = this.contacts.filter(e => e.alive).length;
      const m = this.mission || MISSION_DEFS[1];
      const wTxt = this.waveState === 'ready' ? '跑道待命 · 起飞后进入第 1 波' : this.waveState === 'active' ? `第 ${this.wave}/6 波「${esc(mTitle(m))}」 · 敌机 <b style="color:#ff8a76">${alive}/${this.waveTotal}</b> · 得分 <b>${this.score}</b>` : this.waveState === 'clear' ? `第 ${this.wave} 波清空 · 下一波 ${Math.max(0, 3.4 - this.waveT).toFixed(1)}s` : '';
      let extra = `<span style="color:#f0ad2f">制空权 2.0</span> · ${wTxt} · 加力燃料 <b style="color:${(v.abFuel ?? 1) < 0.25 ? '#ff8a76' : '#63e5ea'}">${Math.round((v.abFuel ?? 1) * 100)}%</b>`;
      if (this.wave === 1 || this.baseHp < 100) extra += ` · 基地完整度 <b style="color:${this.baseHp < 100 ? '#ff8a76' : '#63ff9a'}">${Math.round(this.baseHp)}%</b>`;
      if (this.vip) extra += ` · 空警-500 <b style="color:${this.vip.alive ? '#63e5ea' : '#ff8a76'}">${this.vip.alive ? Math.round(this.vip.hp / this.vip.maxHp * 100) + '%' : '已损失'}</b>`;
      if (this.datalinkUp) extra += ' · <b style="color:#ff8a76">敌数据链 ONLINE</b>';
      if (this.datalinkDownT > 0) extra += ` · <b style="color:#63ff9a">敌数据链瘫痪 ${this.datalinkDownT.toFixed(1)}s</b>`;
      if (this.hasSatEW()) extra += ` · 卫星电子战 [R] <b style="color:${this.ewT > 0 ? '#63ff9a' : this.ewCd > 0 ? '#9fb2b8' : '#f0ad2f'}">${this.ewT > 0 ? '压制中 ' + this.ewT.toFixed(1) + 's' : this.ewCd > 0 ? '冷却 ' + this.ewCd.toFixed(1) + 's' : '就绪'}</b>`;
      return `<span style="font-size:11px">${extra}</span>`;
    },
    update(dt) {
      if (!this.active || this.ending) return;
      const p = G.player, v = p && p.vehicleRef;
      if (!p) return;
      this.time += dt;
      this.ewCd = Math.max(0, this.ewCd - dt); this.ewT = Math.max(0, this.ewT - dt);
      this.lockDebuffT = Math.max(0, this.lockDebuffT - dt); this.datalinkDownT = Math.max(0, this.datalinkDownT - dt);
      // satellite EW (R)
      if (this.hasSatEW() && BP.Input && BP.Input.justKeys && BP.Input.justKeys.has('KeyR') && v && v.type === 'jet') {
        BP.Input.justKeys.delete('KeyR');
        if (this.ewCd <= 0) {
          this.ewCd = 38; this.ewT = 12;
          let broken = 0;
          for (const r of (G.rockets || [])) if (r.owner === 'enemy' && r.homing && !r.target?.isAwVip) { r.homing = false; r.lostLock = true; r._ew = true; broken++; }
          for (const e of this.contacts) if (e.alive && e._aw) { e._aw.missileCd = Math.max(e._aw.missileCd, 8.5); e._ewJammed = true; e.aimCharge = 0; }
          const awS = this.ensureSave(); if (awS) awS.ewUses = (awS.ewUses || 0) + 1;
          BP.toast && BP.toast(`卫星电子战启动 · 宽频压制 12s · 敌方雷达/导弹制导瘫痪${broken ? ' · 已摆脱 ' + broken + ' 枚来袭导弹' : ''}`, 'good', 3200);
          BP.radio && BP.radio('ORBITAL EW', '天基电子战平台：宽频噪声注入已覆盖空域，敌机数据链与导弹导引头失效。', 3200);
          try { AudioSys.radio && AudioSys.radio(); FX.flash({ x: v.pos.x, y: v.pos.y, z: v.pos.z }, 180, 0.3, 0x63e5ea); } catch (er) { }
        } else BP.toast && BP.toast(`卫星电子战冷却中 ${this.ewCd.toFixed(1)}s`, 'warn', 1200);
      }
      if (this.ewT <= 0) { if (this._wasJammed) { this._wasJammed = false; for (const e of this.contacts) e._ewJammed = false; } } else this._wasJammed = true;
      // sky clouds drift
      if (this.skyGroup && this.skyGroup.visible) for (const sp of this.skyGroup.children) { sp.position.x += sp.userData.vx * dt; if (sp.position.x > 760) sp.position.x = -760; }
      const jet = v && v.type === 'jet' && v.alive ? v : null;
      this.updateVip(dt);
      this.updateWingmen(dt, jet);
      // contacts: phase triggers, kills, AWACS
      let aliveCount = 0, aliveAwacs = false, bossAlive = false;
      for (const e of this.contacts) {
        if (e.alive) {
          aliveCount++; const aw = e._aw; if (aw.isAwacs) aliveAwacs = true;
          if (aw.boss) {
            bossAlive = true; const frac = e.hp / Math.max(1, e.maxHp);
            if (aw.phase < 1 && frac <= 0.66) {
              aw.phase = 1; this.lockDebuffT = 8; aw.missileCd = Math.max(aw.missileCd, 1.4);
              BP.toast && BP.toast('F-47 释放机载宽频干扰 · 我方雷达锁定速度下降 50%（8s）并释放增援！', 'danger', 3400);
              BP.radio && BP.radio('AEGIS-7 CIC', '告警：六代机电子战吊舱全功率开机——缩短交战距离，用 Q 近距弹和机炮解决它！', 3400);
              try { AudioSys.tone && AudioSys.tone(180, 90, 0.5, 0.08, 'sawtooth'); } catch (er) { }
              if (!aw.reinforced) { aw.reinforced = true; this.spawnReinforcements(2); }
            }
            if (aw.phase < 2 && frac <= 0.32) {
              aw.phase = 2; aw.missileCd = Math.min(aw.missileCd, 1.0); aw.breakCd = 1.2;
              BP.toast && BP.toast('F-47 进入狂暴机动！推力和盘旋率大幅提升——小心它的反咬！', 'danger', 3200);
              BP.radio && BP.radio('AEGIS-7 CIC', '六代机在垂死挣扎！保持能量，抓它转弯后的破绽！', 2800);
            }
          }
        } else if (!e._awCounted) {
          e._awCounted = true; this.kills++; this.waveKilled++;
          const gain = e._aw ? e._aw.score : 500; this.score += gain;
          const playerKill = e.lastHitInfo && (e.lastHitInfo.byPlayer || e.lastHitInfo.source === 'player');
          try { BP.uiKillFeed && BP.uiKillFeed(e.displayName, e.lastHitInfo && e.lastHitInfo.weaponName || '空对空导弹', false, playerKill ? 'weapon' : 'ally'); } catch (er) { }
          if (e._aw && e._aw.isAwacs) { BP.toast && BP.toast('E-7A 预警机击落！敌方数据链中断 10 秒，后续导弹更慢更散', 'good', 3600); BP.radio && BP.radio('AEGIS-7 CIC', '干得漂亮！E-7A 预警机已击落，敌机数据链失去空中节点。', 3000); this.score += 800; }
          else if (e._aw && e._aw.boss) { BP.toast && BP.toast('ACE F-47 六代机击落！西方联合航空队失去领队', 'good', 3600); this.score += 1500; }
          else if (e._aw && e._aw.ace) { BP.toast && BP.toast(`${e.displayName} 王牌击落 · +${gain} 分`, 'good', 2400); }
          else { BP.toast && BP.toast(`${e.displayName} 击落 · +${gain} 分`, 'good', 1800); }
          try { AudioSys.objective && AudioSys.objective(); } catch (er) { }
          // wave 1 clean intercept bonus (killed before release)
          if (this.wave === 1 && e._aw && e._aw.isStrike && !e._aw.strikeDone) { this.score += 150; }
        }
      }
      if (this.datalinkUp && !aliveAwacs && this.wave === 5) {
        this.datalinkDownT = 10;
        BP.toast && BP.toast('敌数据链瘫痪 10 秒！剩余敌机导弹装填变慢、制导精度下降', 'good', 3000);
      }
      this.datalinkUp = aliveAwacs;
      // boss down → remaining escorts scatter
      if (this.wave === 6 && this.waveTotal > 0 && !bossAlive && !this._bossDown) {
        this._bossDown = true; let fled = 0;
        for (const e of this.contacts) { if (e.alive && !(e._aw && e._aw.boss)) { e.alive = false; e._awCounted = true; if (e._aw) e._aw._fled = true; if (e.group) e.group.visible = false; fled++; } }
        if (fled) { BP.toast && BP.toast(`F-47 长机被击落 · 残余 ${fled} 架敌机脱离空域`, 'good', 3000); this.score += 600; }
        aliveCount = 0;
      }
      // wave state machine
      if (this.waveState === 'ready') {
        this.waveT += dt;
        if ((jet && jet.airState === 'air') || this.waveT > 10) this.spawnWave(1);
      } else if (this.waveState === 'active') {
        if (this._baseDestroyedPending) { this._baseDestroyedPending = false; this.finish(false, 'base_destroyed'); return; }
        if (aliveCount === 0 && this.waveTotal > 0) {
          this.waveState = 'clear'; this.waveT = 0;
          let bonus = 300 * this.wave + (jet ? Math.round(jet.hp / Math.max(1, jet.maxHp) * 200) : 0); let bTxt = '';
          if (this.wave === 1 && this.baseHp >= 100) { bonus += 700; bTxt += ' · 无伤拦截 +700'; }
          if (this.wave === 3 && this.vip && this.vip.alive) { bonus += 1200 + Math.round(this.vip.hp / this.vip.maxHp * 600); bTxt += ' · 护航成功'; }
          else if (this.wave === 3 && this.vipLost) bTxt += ' · 空警-500 已损失';
          if (this.wave === 5) bonus += 400;
          if (this.wave === 6) bonus += 1200;
          this.score += bonus;
          BP.toast && BP.toast(`第 ${this.wave} 波「${mTitle(this.mission || MISSION_DEFS[this.wave])}」完成 · 波次奖励 +${bonus} 分${bTxt}`, 'good', 3000);
          if (this.wave >= ARENA.maxWaves) { this.waveState = 'winwait'; this.waveT = 0; }
        }
      } else if (this.waveState === 'clear') {
        this.waveT += dt;
        if (this.waveT > 3.4) this.spawnWave(this.wave + 1);
      } else if (this.waveState === 'winwait') {
        this.waveT += dt;
        if (this.waveT > 2.0) { this.finish(true, 'win'); return; }
      }
      // HUD audio cues (lock tone, missile warning)
      if (this.waveState !== 'ready') {
        let incomingN = 0;
        for (const r of (G.rockets || [])) if (r.owner === 'enemy' && r.homing && r.life > 0 && Math.hypot(r.pos.x - (v ? v.pos.x : 0), r.pos.y - (v ? v.pos.y : 0), r.pos.z - (v ? v.pos.z : 0)) < 160) incomingN++;
        if (incomingN && G.runTime - this._warnToneT > (v && v.lockWarn ? 0.42 : 0.75)) {
          this._warnToneT = G.runTime; try { AudioSys.tone && AudioSys.tone(1240, 1240, 0.065, 0.055, 'square'); AudioSys.tone && AudioSys.tone(930, 930, 0.065, 0.045, 'square', 0, 0.11); } catch (er) { }
        }
      }
      // objectives feed
      try {
        const D = BP.Director; const m = this.mission || MISSION_DEFS[this.wave] || MISSION_DEFS[1];
        if (D) {
          if (this.waveState === 'ready') { D.stage.title = '制空权 2.0 · 跑道滑跑起飞'; D.detail = `W 加满油门，达到 ${Math.round((jet ? jet.aircraft.takeoff : 30) * 3.6)} km/h 后抬头离地；起飞后进入第 1 波「${mTitle(m)}」`; D.prompt = 'AEGIS-7 跑道 · 滑跑中'; D.progress = clamp((jet ? (jet.speedCur || 0) / (jet.aircraft.takeoff || 30) : 0), 0, 1); }
          else if (this.waveState === 'active') {
            D.stage.title = `制空权 2.0 · 第 ${this.wave}/6 波 · ${mTitle(m)}`; D.detail = `${mBrief(m)}`; D.prompt = jet && jet.airState === 'ground' ? '整备完成 · 按 W 再次起飞' : (jet && jet.lockWarn ? '⚠ 导弹告警 · C 放干扰弹 + 大过载规避' : (this.wave === 3 && this.vip && this.vip.alive ? '保护空警-500 · 优先击落 HUNTER' : '按住右键锁定 · 满条自动发射 · Q 近距弹 · 左键机炮')); D.progress = this.waveTotal ? clamp(this.waveKilled / this.waveTotal, 0, 1) : 0;
          } else if (this.waveState === 'clear') { D.stage.title = `第 ${this.wave} 波「${mTitle(m)}」完成`; D.detail = '空域暂时净空，下一波正在接近…按 F 可进入自动降落整备'; D.prompt = '保持警戒'; D.progress = 1; }
          else if (this.waveState === 'winwait') { D.stage.title = '制空权 2.0 · 全部 6 阶段完成'; D.detail = '六波不同任务全部达成，正在汇总战报…'; D.prompt = ''; D.progress = 1; }
        }
      } catch (er) { }
      AirHud.render(dt, this);
      const down = !jet || !v || (v.hp <= 0) || p.dead;
      if (down) { this.finish(false, p.dead ? 'killed' : 'jet_lost'); return; }
    },
    finish(win, reason) {
      if (this.ending) return;
      if (!this.active) { this.ending = false; return; }
      this.ending = true;
      const p = G.player, v = p && p.vehicleRef; const A = BP.AIRCRAFT[this.aircraftId] || BP.AIRCRAFT.j20;
      const aw = this.ensureSave() || BP.defaultAirwing();
      let hpFrac = 0; try { hpFrac = v ? clamp(v.hp / Math.max(1, v.maxHp), 0, 1) : 0; } catch (e) { }
      const wavesCleared = win ? ARENA.maxWaves : Math.max(0, this.wave - 1) + (this.waveState === 'clear' || this.waveState === 'winwait' ? 1 : 0);
      const score = Math.max(0, Math.round(this.score));
      const xpGain = Math.round(score / 34 + (win ? 160 : 0) + wavesCleared * 12);
      const partsGain = Math.round(score / 120 + (win ? 30 : 6) + wavesCleared * 3);
      aw.xp = (aw.xp || 0) + xpGain; aw.parts = (aw.parts || 0) + partsGain;
      aw.kills = (aw.kills || 0) + this.kills; aw.sorties = (aw.sorties || 0) + 1; if (win) aw.wins = (aw.wins || 0) + 1;
      aw.bestWave = Math.max(aw.bestWave || 0, wavesCleared); aw.score = Math.max(aw.score || 0, score);
      const prevHull = aw.hull[this.aircraftId] == null ? 100 : aw.hull[this.aircraftId];
      let wear = win ? Math.round(6 + (1 - hpFrac) * 40) : (reason === 'abort' ? 12 : Math.round(26 + (1 - hpFrac) * 22));
      if (this.isResearched('stealth_maint')) wear = Math.round(wear * 0.7);
      aw.hull[this.aircraftId] = clamp(Math.round(prevHull - wear), 12, 100);
      try { BP.saveNow && BP.saveNow(); } catch (e) { }
      this.active = false; this.ending = false;
      G.airWarActive = false; G.airWar = false;
      this.clearWingmen(); this.clearEnemies(); this.clearVip();
      try { AirHud.hide(); } catch (e) { }
      try { if (p && p.vehicleRef && BP.VehicleSys) BP.VehicleSys.forceExit(p, true); } catch (e) { }
      try { BP.VehicleSys && BP.VehicleSys.clear && BP.VehicleSys.clear(); } catch (e) { }
      try { BP.Director.reset(); } catch (e) { }
      try { BP.Bases && BP.Bases.hideBanner && BP.Bases.hideBanner(); } catch (e) { }
      try { if (G.rockets) G.rockets.length = 0; if (G.smokes) G.smokes.length = 0; } catch (e) { }
      try { if (p) { p.dead = false; p.vehicleRef = null; p.onGround = true; p.hp = Math.max(60, p.hp); p.pos.set(-31, (BP.spawnFloorAt ? BP.spawnFloorAt(-31, -27) : 0.05) + 0.02, -27); p.vel.set(0, 0, 0); p.yaw = Math.PI; p.pitch = 0.02; if (p.viewRoot) p.viewRoot.visible = true; if (p.updateCamera) p.updateCamera(0.016, true); } } catch (e) { }
      try { BP.setHudVisible && BP.setHudVisible(false); } catch (e) { }
      try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { }
      try { BP.Input && BP.Input.clear && BP.Input.clear(); } catch (e) { }
      try { const t = document.getElementById('toast'); if (t) t.className = 'toast'; const rd = document.getElementById('radio'); if (rd) rd.classList.remove('show'); const kf = document.getElementById('killfeed'); if (kf) kf.innerHTML = ''; const dl = document.getElementById('dmgLayer'); if (dl) dl.innerHTML = ''; } catch (e) { }
      G.missionDef = null; G.mode = 'results'; G._suppressBaseToastUntil = performance.now() + 5000;
      const objOk = this.baseHp >= 100 && !this.vipLost;
      let rating = win ? ((hpFrac >= 0.5 && score >= 14500 && objOk) ? 'S' : (hpFrac >= 0.25 ? 'A' : 'B')) : (wavesCleared >= 4 ? 'B' : wavesCleared >= 2 ? 'C' : 'D');
      if (win && rating === 'S' && !objOk) rating = 'A';
      const result = {
        win, reason, aircraftId: this.aircraftId, aircraftName: A.name, aircraftEn: A.en, kills: this.kills, wavesCleared, wavesTotal: ARENA.maxWaves, score, time: this.time,
        xpGain, partsGain, hullBefore: prevHull, hullAfter: aw.hull[this.aircraftId], hullWear: wear, rating, hpFrac, wingmenUsed: this.wingmanCount(this.aircraftId),
        baseHp: this.baseHp, vipLost: this.vipLost, objectivesOk: objOk,
        xpTotal: aw.xp, partsTotal: aw.parts, nextAircraft: A.id, repairedCost: this.repairCost(this.aircraftId), satEW: this.hasSatEW(), stabilityKit: this.hasFlightStabilityUpgrade()
      };
      this.lastResult = result; G.airWarResult = result;
      if (BP.showAirWarResult) BP.showAirWarResult(result); else this.renderResult(result);
      return result;
    },
    abort() { if (this.active) { this.active = false; this.ending = false; G.airWarActive = false; G.airWar = false; this.clearWingmen(); this.clearEnemies(); this.clearVip(); try { AirHud.hide(); } catch (e) { } if (this.skyGroup) this.skyGroup.visible = false; } },
    // QA helpers
    qaStart(id) { return this.start(id || 'j20'); },
    qaSkipTakeoff() {
      const p = G.player, v = p && p.vehicleRef; if (!v || v.type !== 'jet') return false;
      v.airState = 'air'; v.pos.set(-26, 140, -180); v.yaw = Math.PI; p.yaw = 0; v.speedCur = v.aircraft.cruise; v.velX = 0; v.velZ = -v.speedCur; v.velY = 0; v.throttle = 0.5; p.pitch = 0; this.waveT = 99; return true;
    },
    qaSpawnWave(n) { if (this.active) { this.clearEnemies(); this.spawnWave(n); return true; } return false; },
    qaKillAll() { for (const e of this.contacts) if (e.alive) { try { e.takeDamage(999999, 'chest', { sourceType: 'player', weapon: { name: 'QA', pen: 0.9, antiAir: true } }); } catch (er) { } } return this.contacts.length; },
    qaState() {
      return { active: this.active, wave: this.wave, waveState: this.waveState, waveKilled: this.waveKilled, waveTotal: this.waveTotal, kills: this.kills, score: this.score, baseHp: this.baseHp,
        vip: this.vip ? { alive: this.vip.alive, hp: Math.round(this.vip.hp), max: this.vip.maxHp } : null, vipLost: this.vipLost, datalinkUp: this.datalinkUp, datalinkDownT: this.datalinkDownT, lockDebuffT: this.lockDebuffT,
        contactsAlive: this.contacts.filter(e => e.alive).length, wingmen: this.wingmen.length, wingmenAlive: this.wingmen.filter(w => w.alive).length, ewT: this.ewT, ewCd: this.ewCd, time: this.time,
        jet: G.player && G.player.vehicleRef && G.player.vehicleRef.type === 'jet' ? { airState: G.player.vehicleRef.airState, spd: G.player.vehicleRef.speedCur, pos: G.player.vehicleRef.pos.toArray(), hp: G.player.vehicleRef.hp, ammo: G.player.vehicleRef.ammo, bvr: G.player.vehicleRef.secAmmo, wvr: G.player.vehicleRef.wvrAmmo, abFuel: G.player.vehicleRef.abFuel } : null };
    },
    renderResult(res) {
      const r = res; const ok = r.win; const col = ok ? '#63ff9a' : '#ff7a62';
      const rows = [
        [tt('出击机型', 'AIRCRAFT'), `${r.aircraftName} <small>${r.aircraftEn}</small>`],
        [tt('击落敌机', 'KILLS'), `${r.kills} ${tt('架', 'aircraft')}`],
        [tt('完成阶段', 'WAVES CLEARED'), `${r.wavesCleared} / ${r.wavesTotal}`],
        [tt('空战得分', 'SCORE'), `${r.score}`],
        [tt('滞空时间', 'SORTIE TIME'), BP.fmtTime ? BP.fmtTime(r.time) : r.time.toFixed(0) + 's'],
        [tt('基地完整度 / 护航', 'BASE / ESCORT'), `${r.baseHp != null ? r.baseHp + '%' : '—'} · ${r.vipLost ? tt('空警-500 损失', 'KJ-500 LOST') : tt('护航目标完好', 'ESCORT OK')}`],
        [tt('机体耐久', 'AIRFRAME HULL'), `${r.hullBefore}% → <b style="color:${r.hullAfter < 55 ? '#ffb35c' : '#63e5ea'}">${r.hullAfter}%</b> <small>(-${r.hullWear}%)</small>`],
        [tt('研发资源', 'R&D RESOURCES'), `<b style="color:#63e5ea">+${r.xpGain} XP</b> · <b style="color:#f0ad2f">+${r.partsGain} ${tt('航空零件', 'AIRFRAME PARTS')}</b>`]
      ];
      const html = `<div class="aw-result" style="max-width:760px;margin:0 auto;font-family:inherit;color:#eaf6f8">
        <style>${AW_CSS}</style>
        <div class="aw-res-head"><div><div class="aw-kicker">${tt('空战 2.0 结算 // AIR SUPREMACY 2.0 AFTER-ACTION', 'AIR SUPREMACY 2.0 // AFTER-ACTION REPORT')}</div>
          <h2 style="color:${col}">${ok ? tt('制空权达成 · 六阶段全部完成', 'AIR SUPERIORITY ACHIEVED') : (r.reason === 'abort' ? tt('任务中止 · 已返航', 'SORTIE ABORTED') : r.reason === 'base_destroyed' ? tt('任务失败 · AEGIS-7 跑道被毁', 'SORTIE FAILED · RUNWAY LOST') : tt('出击失利 · 战机未能返航', 'SORTIE LOST'))}</h2>
          <p>${ok ? tt('六波不同任务全部达成——要地防空、蜂群反制、护航预警机、王牌对决、体系破击与六代机猎杀。', 'All six objective-driven waves cleared: point defense, swarm, AWACS escort, ace duel, system break and 6th-gen hunt.') : (r.reason === 'abort' ? tt('已安全返航，部分战果计入档案。', 'Returned safely. Partial results saved.') : r.reason === 'base_destroyed' ? tt('突防机成功投弹摧毁了 AEGIS-7 跑道。下次优先拦截 STRIKE 目标。', 'Strikers destroyed the AEGIS-7 runway. Intercept STRIKE contacts first next time.') : tt('战机损毁。机库可维修并重新整备后再战。', 'Airframe lost. Repair and rearm in the hangar, then fly again.'))}</p></div>
          <div class="aw-grade g-${r.rating}">${r.rating}</div></div>
        <div class="aw-res-grid">${rows.map(x => `<div class="aw-res-row"><span>${x[0]}</span><b>${x[1]}</b></div>`).join('')}</div>
        <div class="aw-res-res"><span>${tt('空战经验池', 'AIRWING XP POOL')} <b>${r.xpTotal}</b></span><span>${tt('航空零件库', 'AIRFRAME PARTS')} <b>${r.partsTotal}</b></span><span>${tt('研发/维修入口', 'R&D / HANGAR')}：${tt('行动中心 › 制空权', 'HUB › AIRWING')}</span></div>
        <div class="aw-res-actions">
          <button class="aw-btn primary" data-action="airwar-again" data-aircraft="${esc(r.aircraftId)}">${tt('再次出击', 'FLY AGAIN')} →</button>
          <button class="aw-btn" data-action="hub-tab" data-tab="airwing">${tt('制空权机库 / 研发 / 维修', 'HANGAR · R&D · REPAIR')}</button>
          <button class="aw-btn" data-action="airwar-menu">${tt('返回主菜单', 'MAIN MENU')}</button>
        </div></div>`;
      const wrap = `<div class="overlay-scroll" style="padding:28px 18px;overflow:auto;max-height:100%">${html}</div>`;
      if (BP.showOverlay) BP.showOverlay('airresult', wrap);
      else { const ov = document.getElementById('overlay'); if (ov) { ov.dataset.mode = 'airresult'; ov.innerHTML = wrap; } }
    }
  };
  BP.AirWar = AirWar;

  // --------------------------------------------------------------------------
  // Styling for the Airwing hub & result card (injected inline; no external CSS)
  // --------------------------------------------------------------------------
  const AW_CSS = `
  .aw-wrap{color:#eaf6f8;font-family:inherit}
  .aw-kicker{font-size:10px;letter-spacing:.16em;color:#63e5ea;font-family:"DejaVu Sans Mono",monospace;margin-bottom:4px}
  .aw-head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:14px;flex-wrap:wrap}
  .aw-head h2{margin:0;font-size:26px;letter-spacing:.02em}
  .aw-head h2 span{font-size:12px;color:#9fb2b8;margin-left:10px;letter-spacing:.12em;font-family:"DejaVu Sans Mono",monospace}
  .aw-head p{margin:6px 0 0;color:#9fb2b8;font-size:12.5px;max-width:700px;line-height:1.6}
  .aw-res-chips{display:flex;gap:8px;flex-wrap:wrap}
  .aw-chip{border:1px solid rgba(99,229,234,.28);background:rgba(10,24,30,.72);padding:7px 12px;border-radius:4px;font-size:11.5px;color:#9fb2b8}
  .aw-chip b{color:#f0ad2f;font-family:"DejaVu Sans Mono",monospace;font-size:14px;margin-left:5px}
  .aw-chip.xp b{color:#63e5ea}
  .aw-layout{display:grid;grid-template-columns:1.08fr .92fr;gap:14px;align-items:start}
  @media(max-width:980px){.aw-layout{grid-template-columns:1fr}}
  .aw-panel{border:1px solid rgba(140,180,190,.18);background:linear-gradient(160deg,rgba(12,24,30,.86),rgba(8,16,21,.78));border-radius:6px;padding:14px 14px 12px;margin-bottom:12px}
  .aw-panel h3{margin:0 0 10px;font-size:13.5px;letter-spacing:.05em;display:flex;align-items:center;justify-content:space-between}
  .aw-panel h3 em{font-style:normal;font-size:10px;color:#9fb2b8;font-family:"DejaVu Sans Mono",monospace;letter-spacing:.12em}
  .aw-factions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  @media(max-width:700px){.aw-factions{grid-template-columns:1fr}}
  .aw-fac{border:1px solid rgba(140,180,190,.14);border-radius:5px;padding:9px;background:rgba(8,15,20,.55)}
  .aw-fac.east{border-top:2px solid #63e5ea}
  .aw-fac.west{border-top:2px solid #ff9b5e}
  .aw-fac-t{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;margin-bottom:7px}
  .aw-fac-t span{font-size:9.5px;color:#9fb2b8;font-family:"DejaVu Sans Mono",monospace;letter-spacing:.08em}
  .aw-jet{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:6px 7px;border-radius:4px;border:1px solid transparent;margin-bottom:5px;background:rgba(255,255,255,.022)}
  .aw-jet.own{cursor:pointer}
  .aw-jet.own:hover{background:rgba(99,229,234,.08)}
  .aw-jet.sel{border-color:rgba(99,229,234,.55);background:rgba(99,229,234,.10)}
  .aw-jet.locked{opacity:.55}
  .aw-jet-b b{display:block;font-size:12.5px;line-height:1.2}
  .aw-jet-b em{font-style:normal;font-size:9.5px;color:#9fb2b8;font-family:"DejaVu Sans Mono",monospace;letter-spacing:.06em}
  .aw-jet-b small{display:block;font-size:10px;color:#7f949b;margin-top:1px}
  .aw-stat{display:flex;gap:3px;margin-top:3px}
  .aw-stat i{display:block;height:3px;width:15px;background:rgba(140,180,190,.18);border-radius:1px}
  .aw-stat i.on{background:#63e5ea}
  .aw-fac.west .aw-stat i.on{background:#ff9b5e}
  .aw-tag{font-size:9.5px;padding:2px 6px;border-radius:3px;border:1px solid rgba(99,229,234,.35);color:#63e5ea;white-space:nowrap;font-family:"DejaVu Sans Mono",monospace}
  .aw-tag.lock{border-color:rgba(159,178,184,.3);color:#9fb2b8}
  .aw-tag.sel{background:rgba(99,229,234,.16)}
  .aw-tag.ace{border-color:rgba(255,155,94,.55);color:#ff9b5e}
  .aw-selected{display:grid;grid-template-columns:1.1fr .9fr;gap:12px}
  @media(max-width:700px){.aw-selected{grid-template-columns:1fr}}
  .aw-sel-title{display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:6px}
  .aw-sel-title b{font-size:16px;display:block}
  .aw-sel-title em{font-style:normal;font-size:10px;color:#9fb2b8;font-family:"DejaVu Sans Mono",monospace}
  .aw-desc{font-size:11.5px;color:#a9bcc2;line-height:1.6;margin:4px 0 8px}
  .aw-tbl{width:100%;border-collapse:collapse;font-size:11px}
  .aw-tbl td{padding:4px 2px;border-bottom:1px dashed rgba(140,180,190,.14);vertical-align:top}
  .aw-tbl td:first-child{color:#8ea3aa;width:40%;font-family:"DejaVu Sans Mono",monospace;font-size:10px;letter-spacing:.03em}
  .aw-tbl td b{color:#eaf6f8;font-family:"DejaVu Sans Mono",monospace;font-weight:600}
  .aw-hull{height:8px;border-radius:2px;background:rgba(140,180,190,.14);overflow:hidden;margin:5px 0 4px}
  .aw-hull i{display:block;height:100%;background:linear-gradient(90deg,#63e5ea,#63ff9a)}
  .aw-hull.low i{background:linear-gradient(90deg,#ff8a5c,#ff5a4a)}
  .aw-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:9px}
  .aw-btn{border:1px solid rgba(140,180,190,.3);background:rgba(15,30,37,.8);color:#eaf6f8;padding:8px 12px;border-radius:4px;font-family:inherit;font-size:12px;cursor:pointer;transition:.15s;letter-spacing:.02em}
  .aw-btn:hover{border-color:#63e5ea;background:rgba(99,229,234,.12)}
  .aw-btn.primary{background:linear-gradient(90deg,#1f7f8a,#2aa7b3);border-color:#63e5ea;color:#031114;font-weight:700}
  .aw-btn.primary:hover{filter:brightness(1.12)}
  .aw-btn.amber{border-color:rgba(240,173,47,.5);color:#f0ad2f}
  .aw-btn:disabled{opacity:.42;cursor:not-allowed}
  .aw-btn.sm{padding:5px 9px;font-size:11px}
  .aw-base{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
  @media(max-width:700px){.aw-base{grid-template-columns:1fr 1fr}}
  .aw-facility{border:1px solid rgba(140,180,190,.14);border-radius:4px;padding:8px;background:rgba(8,15,20,.5)}
  .aw-facility b{display:block;font-size:11.5px;margin-bottom:3px}
  .aw-facility span{font-size:10px;color:#8ea3aa;line-height:1.45;display:block}
  .aw-facility i{font-style:normal;font-size:9.5px;color:#63ff9a;font-family:"DejaVu Sans Mono",monospace}
  .aw-research{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  @media(max-width:700px){.aw-research{grid-template-columns:1fr}}
  .aw-rd{border:1px solid rgba(140,180,190,.16);border-radius:4px;padding:9px;background:rgba(8,15,20,.5);display:flex;flex-direction:column;gap:5px}
  .aw-rd.done{border-color:rgba(99,255,154,.32)}
  .aw-rd.ready{border-color:rgba(240,173,47,.42)}
  .aw-rd b{font-size:12px}
  .aw-rd em{font-style:normal;font-size:9.5px;color:#7f949b;font-family:"DejaVu Sans Mono",monospace}
  .aw-rd p{margin:0;font-size:10.5px;color:#9fb2b8;line-height:1.55;flex:1}
  .aw-rd-f{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:2px}
  .aw-cost{font-size:10px;font-family:"DejaVu Sans Mono",monospace;color:#9fb2b8}
  .aw-cost b{color:#63e5ea;margin-right:5px}.aw-cost i{font-style:normal;color:#f0ad2f}
  .aw-res-head{display:flex;justify-content:space-between;gap:14px;align-items:center;border:1px solid rgba(140,180,190,.2);background:linear-gradient(140deg,rgba(12,26,32,.9),rgba(8,15,20,.85));border-radius:6px;padding:16px 18px;margin-bottom:12px}
  .aw-res-head h2{margin:3px 0 4px;font-size:23px}
  .aw-res-head p{margin:0;color:#9fb2b8;font-size:12px}
  .aw-grade{font-size:48px;font-weight:800;font-family:"DejaVu Sans Mono",monospace;line-height:1;padding:6px 16px;border-radius:6px;border:2px solid currentColor;text-shadow:0 0 22px currentColor}
  .aw-grade.g-S{color:#ffd45e}.aw-grade.g-A{color:#63ff9a}.aw-grade.g-B{color:#63e5ea}.aw-grade.g-C{color:#f0ad2f}.aw-grade.g-D{color:#ff7a62}
  .aw-res-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:10px}
  .aw-res-row{display:flex;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid rgba(140,180,190,.14);background:rgba(10,20,26,.72);border-radius:4px;font-size:11.5px}
  .aw-res-row span{color:#8ea3aa}.aw-res-row b{font-family:"DejaVu Sans Mono",monospace;text-align:right}.aw-res-row small{color:#9fb2b8;font-size:10px;font-weight:400}
  .aw-res-res{display:flex;gap:14px;flex-wrap:wrap;font-size:11px;color:#9fb2b8;border-top:1px dashed rgba(140,180,190,.2);padding-top:9px;margin-bottom:12px}
  .aw-res-res b{color:#63e5ea;font-family:"DejaVu Sans Mono",monospace}
  .aw-res-actions{display:flex;gap:8px;flex-wrap:wrap}
  .aw-note{font-size:10.5px;color:#7f949b;line-height:1.55;margin-top:6px}
  .aw-save-box{border:1px solid rgba(140,180,190,.18);background:rgba(10,22,28,.78);border-radius:5px;padding:11px;margin-bottom:10px}
  .aw-save-box b{font-size:12.5px}.aw-save-box p{margin:4px 0 8px;font-size:11px;color:#9fb2b8;line-height:1.55}
  .aw-save-ta{width:100%;min-height:92px;background:#071116;color:#d8eaee;border:1px solid rgba(140,180,190,.25);border-radius:4px;padding:8px;font-family:"DejaVu Sans Mono",monospace;font-size:10.5px;resize:vertical}
  .aw-save-sum{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:8px 0}
  @media(max-width:700px){.aw-save-sum{grid-template-columns:1fr 1fr}}
  .aw-save-kv{border:1px solid rgba(140,180,190,.14);border-radius:4px;padding:7px 8px;background:rgba(8,15,20,.55)}
  .aw-save-kv span{display:block;font-size:9.5px;color:#8ea3aa;font-family:"DejaVu Sans Mono",monospace;letter-spacing:.05em}
  .aw-save-kv b{font-size:14px;color:#63e5ea;font-family:"DejaVu Sans Mono",monospace}
  .aw-missions{display:grid;grid-template-columns:1fr 1fr;gap:7px}
  @media(max-width:700px){.aw-missions{grid-template-columns:1fr}}
  .aw-ms{border:1px solid rgba(140,180,190,.16);border-left:2px solid #f0ad2f;border-radius:4px;padding:7px 9px;background:rgba(8,15,20,.55)}
  .aw-ms b{display:block;font-size:12px;color:#eaf6f8;margin-bottom:2px}
  .aw-ms b i{font-style:normal;font-family:"DejaVu Sans Mono",monospace;color:#f0ad2f;margin-right:6px;font-size:10.5px}
  .aw-ms span{display:block;font-size:10.5px;line-height:1.5;color:#9fb2b8}
  `;

  // --------------------------------------------------------------------------
  // Hub tab HTML (armory/research/hangar/airbase/records)
  // --------------------------------------------------------------------------
  function statPips(n) { let s = ''; for (let i = 0; i < 5; i++) s += `<i class="${i < n ? 'on' : ''}"></i>`; return `<div class="aw-stat">${s}</div>`; }
  function speedPips(ac) { return clamp(Math.round((ac.mil - 38) / 4.6), 2, 5); }
  function agilPips(ac) { return clamp(Math.round((ac.turn - 2.2) / 0.23), 2, 5); }
  function stealthPips(ac) { const r = ac.rcs || 1; return r <= 0.06 ? 5 : r <= 0.2 ? 4 : r <= 0.6 ? 3 : r <= 1.2 ? 2 : 1; }
  function firePips(ac) { return clamp(Math.round(((ac.bvr ? ac.bvr.count : 0) + (ac.wvr ? ac.wvr.count : 0) + (ac.gun ? ac.gun.ammo / 160 : 0)) / 3.2), 1, 5); }

  function rosterHTML(aw) {
    const sel = aw.selected || 'j20';
    const groups = [['east', tt('东方空天力量', 'EASTERN AIR ARM'), 'EASTERN AIR ARM'], ['west', tt('西方联合航空队', 'WESTERN AIR WING'), 'WESTERN AIR WING']];
    return `<div class="aw-factions">${groups.map(([fac, name, en]) => {
      const list = BP.AIRCRAFT_LIST.filter(a => a.faction === fac);
      return `<div class="aw-fac ${fac}"><div class="aw-fac-t"><b>${name}</b><span>${en}${fac === 'west' ? ' · ' + tt('敌役/预览', 'HOSTILE / PREVIEW') : ' · ' + tt('我方', 'FRIENDLY')}</span></div>
        ${list.map(a => {
          const own = BP.AIRWING_PLAYER_IDS.includes(a.id);
          const un = own && AirWar.isAircraftUnlocked(a.id);
          const isSel = a.id === sel && own && un;
          const tag = !own ? `<span class="aw-tag lock">${a.aiOnly ? 'AI' : tt('敌方', 'HOSTILE')}</span>` : (!un ? `<span class="aw-tag lock">${tt('未研发', 'LOCKED')}</span>` : (isSel ? `<span class="aw-tag sel">${tt('已选中', 'SELECTED')}</span>` : `<span class="aw-tag">${tt('可用', 'READY')}</span>`));
          return `<div class="aw-jet own ${isSel ? 'sel' : ''} ${un ? '' : 'locked'}" ${own && un ? `data-action="airwar-select" data-aircraft="${a.id}"` : ''}>
            <div class="aw-jet-b"><b>${esc(a.name)}${a.gen >= 6 ? ' <span class="aw-tag ace">6TH GEN</span>' : ''}</b><em>${esc(a.en)} · ${esc(a.short)}</em><small>${esc(a.role)}</small>
              <div style="display:flex;gap:10px;margin-top:4px;align-items:center"><span style="font-size:9px;color:#7f949b">速</span>${statPips(speedPips(a))}<span style="font-size:9px;color:#7f949b">隐</span>${statPips(stealthPips(a))}<span style="font-size:9px;color:#7f949b">火</span>${statPips(firePips(a))}</div></div>
            ${tag}</div>`;
        }).join('')}</div>`;
    }).join('')}</div>`;
  }
  function selectedHTML(aw) {
    const id = aw.selected || 'j20'; const A = BP.AIRCRAFT[id] || BP.AIRCRAFT.j20; const hull = AirWar.hullOf(id);
    const cost = AirWar.repairCost(id); const lockedHull = hull < 15;
    const gun = A.gun || {}, bvr = A.bvr || {}, wvr = A.wvr || {};
    return `<div class="aw-selected">
      <div>
        <div class="aw-sel-title"><div><b>${esc(A.name)}</b><em>${esc(A.en)} · ${esc(A.tag)}</em></div><span class="aw-tag ${lockedHull ? 'lock' : 'sel'}">${lockedHull ? tt('机体濒临报废', 'UNFLYABLE') : tt('跑道就绪', 'READY ON RUNWAY')}</span></div>
        <p class="aw-desc">${esc(A.desc)}</p>
        <div style="font-size:10px;color:#8ea3aa;font-family:'DejaVu Sans Mono',monospace;display:flex;justify-content:space-between"><span>${tt('机库整备度 / HULL', 'AIRFRAME HULL')}</span><b style="color:${hull < 55 ? '#ffb35c' : '#63e5ea'}">${hull}%</b></div>
        <div class="aw-hull ${hull < 55 ? 'low' : ''}"><i style="width:${hull}%"></i></div>
        <div class="aw-row">
          <button class="aw-btn ${lockedHull ? '' : 'primary'}" data-action="airwar-start" data-aircraft="${id}" ${lockedHull ? 'disabled' : ''}>${tt('滑跑起飞 · 出击', 'TAKE OFF · SORTIE')} →</button>
          <button class="aw-btn amber sm" data-action="airwar-repair" data-aircraft="${id}" ${hull >= 100 ? 'disabled' : ''}>${tt('机库维修', 'REPAIR')} · ${cost} ${tt('零件', 'parts')} → ${tt('整备度 100%', 'HULL 100%')}</button>
        </div>
        <div class="aw-note">${tt('固定流程：跑道滑跑起飞 → 查看阶段任务简报 → 按住右键把目标锁满（锁定环满自动发射 BVR）→ Q 近距弹 / 左键机炮（打黄圈前置准星）→ C 干扰弹 → F 自动进近降落整备。加力燃料有限，松开 Shift 回充。', 'Flow: runway take-off → read the wave briefing → hold RMB to fill the lock ring (BVR auto-fires at 100%) → Q WVR / LMB gun through the yellow lead pipper → C flares → F ILS landing & rearm. AB fuel is limited; release Shift to recharge.')}</div>
      </div>
      <div>
        <table class="aw-tbl">
          <tr><td>${tt('极速 / MIL / 加力', 'CRUISE / MIL / AB')}</td><td><b>${A.cruise} / ${A.mil} / ${A.ab} m/s</b> · ${tt('离地速度', 'Vr')} <b>${Math.round(A.takeoff * 3.6)} km/h</b></td></tr>
          <tr><td>${tt('机动 / 滚转 / 稳定', 'TURN / ROLL / STAB')}</td><td><b>${A.turn} rad/s · ${A.roll} rad/s · ${Math.round(A.stability * 100)}%</b></td></tr>
          <tr><td>${tt('机炮 / 后坐力 / 恢复', 'GUN / RECOIL / RECOVER')}</td><td><b>${esc(gun.name || '—')}</b> · ${gun.ammo || 0}${tt('发', 'rds')} · ${tt('后坐', 'kick')} <b>${((gun.recoil || 0) * 57.3).toFixed(2)}°</b>/发 · ${tt('恢复', 'recover')} <b>${gun.recover || 0}</b>${AirWar.hasFlightStabilityUpgrade() ? ' · <span style="color:#63ff9a">-28%</span>' : ''}</td></tr>
          <tr><td>${tt('中距弹 BVR', 'BVR MISSILE')}</td><td><b>${esc(bvr.name || '—')}</b>${bvr.name ? ` · ×${bvr.count} · ${bvr.dmg} ${tt('伤害', 'dmg')} · ${bvr.range}m · ${bvr.speed}m/s` : ''}</td></tr>
          <tr><td>${tt('近距弹 WVR', 'WVR MISSILE')}</td><td><b>${esc(wvr.name || '—')}</b>${wvr.name ? ` · ×${wvr.count} · ${wvr.dmg} ${tt('伤害', 'dmg')} · ${wvr.range}m · ${wvr.speed}m/s` : ''}</td></tr>
          <tr><td>${tt('隐身 RCS / 干扰弹', 'RCS / FLARES')}</td><td><b>${A.rcs} m²</b> · ${A.flares}${tt('枚', '')}</td></tr>
          <tr><td>${tt('忠诚僚机 / 卫星电子战', 'WINGMEN / SAT-EW')}</td><td><b>${AirWar.wingmanCount(id)} ${tt('架', 'UCAV')}</b> · ${AirWar.hasSatEW() ? tt('已接入 (R)', 'LINKED (R)') : tt('未研发', 'LOCKED')}</td></tr>
        </table>
      </div>
    </div>`;
  }
  function researchHTML(aw) {
    return `<div class="aw-research">${RESEARCH.map(item => {
      const done = !!aw.researched[item.id]; const can = !done && aw.xp >= item.xp && aw.parts >= item.parts;
      return `<div class="aw-rd ${done ? 'done' : can ? 'ready' : ''}"><b>${esc(item.name)}</b><em>${esc(item.en)}</em><p>${esc(item.desc)}</p>
        <div class="aw-rd-f"><span class="aw-cost">${done ? '<b style="color:#63ff9a">' + tt('已完成', 'RESEARCHED') + '</b>' : `<b>${item.xp} XP</b><i>${item.parts} ${tt('零件', 'parts')}</i>`}</span>
        ${done ? '' : `<button class="aw-btn sm ${can ? 'primary' : ''}" data-action="airwar-research" data-item="${item.id}" ${can ? '' : 'disabled'}>${can ? tt('研发', 'RESEARCH') : tt('资源不足', 'INSUFFICIENT')}</button>`}</div></div>`;
    }).join('')}</div>`;
  }
  function missionsHTML() {
    return `<div class="aw-missions">${[1,2,3,4,5,6].map(n => { const m = MISSION_DEFS[n]; return `<div class="aw-ms"><b><i>0${n}</i>${esc(mTitle(m))}</b><span>${esc(mBrief(m))}</span></div>`; }).join('')}</div>`;
  }
  function airbaseHTML() {
    const facs = [
      ['AEGIS-7 主跑道', 'RUNWAY 01 · 132m × 8.2m · 标线/跑道灯', tt('可用', 'OP READY')],
      ['1 号加固机库', 'HANGAR · J-20/J-35/J-16/J-10C/F-47 停放与维修', tt('整备中', 'READY')],
      ['塔台 / ILS 进近台', 'TOWER · 自动进近引导与跑道调度', tt('在线', 'ONLINE')],
      ['维修与研发中心', 'MRO & R&D LAB · 研发项目 8 项 · 零件/经验结算', tt('运行中', 'ACTIVE')]
    ];
    return `<div class="aw-base">${facs.map(f => `<div class="aw-facility"><i>${f[2]}</i><b>${f[0]}</b><span>${f[1]}</span></div>`).join('')}</div>
      <div class="aw-note">${tt('另设 2 座忠诚僚机地面站（GJ-11 折叠翼机位）、1 座天基电子战卫星地面接收站与 1 座备用机堡。歼-20/歼-35 等全部机型均从主跑道滑跑起飞，不接受原地垂直升空。', 'Plus 2 loyal-wingman ground stations, an orbital EW downlink and a hardened shelter. Every aircraft — including the J-20 — must ground-roll from the main runway; no vertical take-off.')}</div>`;
  }
  function hubHTML() {
    const aw = AirWar.ensureSave() || { xp: 0, parts: 0, kills: 0, sorties: 0, wins: 0, bestWave: 0, score: 0, selected: 'j20', researched: {}, hull: {} };
    const sec = (title, en, body) => `<div class="aw-panel"><h3>${title}<em>${en}</em></h3>${body}</div>`;
    return `<style>${AW_CSS}</style><div class="aw-wrap">
      <div class="aw-head"><div><div class="aw-kicker">AIR SUPREMACY // ${tt('纯空战独立板块', 'DEDICATED AIR-COMBAT MODE')}</div><h2>${tt('制空权 · 空战作战中心', 'AIR SUPREMACY COMMAND')}<span>AIRWING · AEGIS-7 AIRBASE</span></h2>
        <p>${tt('空战 2.0：六个目标各不相同的阶段——要地防空拦截、无人机蜂群、护航空警-500、王牌双机、预警机体系破击与 F-47 六代机 BOSS 战。按住右键渐进锁定、Q 近距弹、机炮前置准星、加力燃料、3D 目标框 / 雷达 / 导弹告警；固定跑道滑跑起降、机库维修与研发体系、忠诚僚机与天基电子战全部保留。', 'AIR SUPREMACY 2.0: six objective-driven missions — point-defense intercept, drone swarm, KJ-500 escort, ace duel, AWACS system break and a 6th-gen F-47 boss fight. Hold RMB to lock, Q for WVR, gun lead pipper, afterburner fuel, 3D target brackets / radar / missile RWR, plus runway ops, hangar R&D, loyal wingmen and orbital EW.')}</p></div>
        <div class="aw-res-chips"><div class="aw-chip xp">${tt('空战经验 XP', 'AIRWING XP')}<b>${aw.xp || 0}</b></div><div class="aw-chip">${tt('航空零件', 'AIRFRAME PARTS')}<b>${aw.parts || 0}</b></div><div class="aw-chip">${tt('出击/胜利', 'SORTIES / WINS')}<b>${aw.sorties || 0} / ${aw.wins || 0}</b></div><div class="aw-chip">${tt('击落', 'KILLS')}<b>${aw.kills || 0}</b></div></div>
      </div>
      <div class="aw-layout">
        <div>
          ${sec(tt('机队编制 · 东方 vs 西方', 'AIR ORDER OF BATTLE'), 'ROSTER · EAST / WEST', rosterHTML(aw))}
          ${sec(tt('当前座机 · 固定性能表', 'SELECTED AIRFRAME · FIXED PERFORMANCE TABLE'), 'FLIGHT & WEAPON PARAMS', selectedHTML(aw))}
        </div>
        <div>
          ${sec(tt('六阶段任务链 · 空战 2.0', 'SIX-STAGE AIR TASKING'), 'MISSION SET', missionsHTML())}
          ${sec(tt('研发与维修体系', 'RESEARCH, REPAIR & DEVELOPMENT'), 'R&D / MRO', researchHTML(aw))}
          ${sec(tt('固定机场 · 机库 · 塔台', 'FIXED AIRBASE INFRASTRUCTURE'), 'AEGIS-7 AIRBASE', airbaseHTML())}
          ${sec(tt('作战档案', 'AIRWING RECORDS'), 'SQUADRON LOG', `<table class="aw-tbl"><tr><td>${tt('最高波次', 'BEST WAVE')}</td><td><b>${aw.bestWave || 0} / ${ARENA.maxWaves}</b></td></tr><tr><td>${tt('最高得分', 'BEST SCORE')}</td><td><b>${aw.score || 0}</b></td></tr><tr><td>${tt('卫星电子战使用', 'SAT-EW EMPLOYMENTS')}</td><td><b>${aw.ewUses || 0}</b></td></tr><tr><td>${tt('键位', 'CONTROLS')}</td><td><b>W/S</b> ${tt('油门', 'thr')} · <b>Shift</b> ${tt('加力(燃料)', 'AB')} · <b>A/D</b> ${tt('急转修正', 'break-turn')} · <b>LMB</b> ${tt('机炮', 'gun')} · <b>RMB</b> ${tt('按住锁定 BVR', 'hold to lock BVR')} · <b>Q</b> WVR · <b>C</b> ${tt('干扰弹', 'flares')} · <b>R</b> EW · <b>F</b> ${tt('ILS 降落', 'ILS')}</td></tr></table>`)}
        </div>
      </div></div>`;
  }
  BP.AIRWING_PLAYER_IDS = ['j20', 'j35', 'j16', 'j10c', 'f47'];
  BP.AirWarUI = { hubHTML, researchHTML, rosterHTML, AW_CSS, RESEARCH, WAVE_DEFS, MISSION_DEFS, ARENA };

  // Action helpers wired from 08_ui onAction
  BP.airwarAction = function (action, ds) {
    ds = ds || {};
    if (action === 'airwar-select') { if (AirWar.selectAircraft(ds.aircraft)) { BP.toast && BP.toast(`已选择座机：${BP.AIRCRAFT[ds.aircraft].name}`, 'info', 1400); if (BP.renderHub) BP.renderHub('airwing'); } return true; }
    if (action === 'airwar-research') { const r = AirWar.research(ds.item); if (r.ok) { BP.toast && BP.toast(`研发完成：${r.item.name}`, 'good', 2600); try { AudioSys.objective && AudioSys.objective(); } catch (e) { } } else BP.toast && BP.toast(r.reason || '无法研发', 'warn', 2200); if (BP.renderHub) BP.renderHub('airwing'); return true; }
    if (action === 'airwar-repair') { const r = AirWar.repair(ds.aircraft); if (r.ok) BP.toast && BP.toast(`机库整备完成 · ${BP.AIRCRAFT[ds.aircraft].short} 机体恢复 100% · 消耗 ${r.cost} 零件`, 'good', 2400); else BP.toast && BP.toast(r.reason || '无需维修', 'warn', 2000); if (BP.renderHub) BP.renderHub('airwing'); return true; }
    if (action === 'airwar-start') { const r = AirWar.start(ds.aircraft || (G.save && G.save.airwing && G.save.airwing.selected) || 'j20'); if (!r.ok) BP.toast && BP.toast(r.reason || '无法出击', 'warn', 2200); return true; }
    if (action === 'airwar-again') { const r = AirWar.start(ds.aircraft || AirWar.aircraftId || 'j20'); if (!r.ok) { BP.toast && BP.toast(r.reason || '无法出击', 'warn', 2200); if (BP.renderHub) BP.renderHub('airwing'); } return true; }
    if (action === 'airwar-hub') { if (BP.quitToHub) BP.quitToHub(); return true; }
    if (action === 'airwar-menu') { if (BP.quitToMenu) BP.quitToMenu(); return true; }
    if (action === 'airwar-finish') { if (AirWar.active) AirWar.finish(false, 'abort'); else if (BP.quitToHub) BP.quitToHub(); return true; }
    return false;
  };

  // --------------------------------------------------------------------------
  // Save / configuration sync UI (Settings → 存档同步 tab)
  // --------------------------------------------------------------------------
  function fmtTimeIso(s) { if (!s) return '—'; try { const d = new Date(s); return isNaN(d.getTime()) ? String(s) : d.toLocaleString(); } catch (e) { return String(s); } }
  function svHTML(sum, tag) {
    const s = sum || {};
    const res = s.resources || {};
    return `<div class="aw-save-sum">
      <div class="aw-save-kv"><span>${tt('等级 / LEVEL', 'LEVEL')}</span><b>LV ${s.level || 1}</b></div>
      <div class="aw-save-kv"><span>${tt('已完成任务', 'MISSIONS CLEARED')}</span><b>${s.completed || 0}</b></div>
      <div class="aw-save-kv"><span>${tt('部署 / 失败', 'DEPLOYS / FAILS')}</span><b>${s.deployCount || 0} / ${s.fails || 0}</b></div>
      <div class="aw-save-kv"><span>${tt('小队编制', 'SQUAD SIZE')}</span><b>${s.squadSize || 10}</b></div>
      <div class="aw-save-kv"><span>${tt('空战出击 / 击落', 'SORTIES / KILLS')}</span><b>${s.airwingSorties || 0} / ${s.airwingKills || 0}</b></div>
      <div class="aw-save-kv"><span>${tt('空战经验', 'AIRWING XP')}</span><b>${s.airwingXp || 0}</b></div>
      <div class="aw-save-kv"><span>${tt('军需 / 情报 / 零件', 'SUPPLY / INTEL / PARTS')}</span><b>${res.supply || 0} / ${res.intel || 0} / ${res.parts || 0}</b></div>
      <div class="aw-save-kv"><span>${tt('最近任务 / 更新时间', 'LAST / UPDATED')}</span><b style="font-size:11px">${esc(s.lastMission || 'silent')} · ${esc(fmtTimeIso(s.updatedAt))}</b></div>
    </div><div style="font-size:10px;color:#7f949b">${esc(tag || '')}</div>`;
  }
  function settingsSaveHTML() {
    const bk = BP.loadSaveBackup ? BP.loadSaveBackup() : null;
    const cur = BP.saveSummary ? BP.saveSummary() : {};
    let bsum = null; if (bk) { const n = BP.normalizeImportedSave ? BP.normalizeImportedSave(bk) : null; if (n && n.ok) bsum = BP.saveSummary(n.save); }
    return `<style>${AW_CSS}</style><div class="aw-wrap">
      <div class="aw-save-box"><b>${tt('当前存档（localStorage）', 'CURRENT SAVE (localStorage)')}</b>
        ${svHTML(cur, `KEY: ${BP.SAVE_KEY || 'breach_protocol_save_v1'} · FORMAT: ${BP.SAVE_FORMAT || 'breach-protocol-save'} · BUILD ${BP.VERSION || ''}`)}
        <div class="aw-row">
          <button class="aw-btn primary sm" data-action="save-export">${tt('导出存档文件 (.json)', 'EXPORT SAVE FILE (.json)')} ↓</button>
          <button class="aw-btn sm" data-action="save-copy">${tt('复制到剪贴板', 'COPY TO CLIPBOARD')}</button>
        </div>
      </div>
      <div class="aw-save-box"><b>${tt('导入 / 跨浏览器同步', 'IMPORT / CROSS-BROWSER SYNC')}</b>
        <p>${tt('之前 Firefox 里的进度不会丢：把旧存档 JSON 文件（或导出的存档包）导入即可；导入前会自动把当前存档写入自动备份键。也可直接粘贴 JSON 文本。', 'Your previous Firefox progress is recoverable: import the old save JSON file (or an exported bundle). The current save is auto-backed up before import. You can also paste JSON text.')}</p>
        <div class="aw-row" style="margin-top:0;margin-bottom:8px">
          <input type="file" id="saveImportFile" accept=".json,application/json,text/plain" style="font-size:11px;color:#cfdee2;max-width:280px">
          <button class="aw-btn sm" data-action="save-import-file">${tt('导入所选文件', 'IMPORT SELECTED FILE')}</button>
          <button class="aw-btn sm amber" data-action="save-restore-backup" ${bsum ? '' : 'disabled'}>${tt('恢复上一份自动备份', 'RESTORE AUTO BACKUP')}${bsum ? ` (LV ${bsum.level} · ${bsum.completed} ${tt('任务', 'missions')})` : ` (${tt('无备份', 'none')})`}</button>
        </div>
        <textarea id="saveImportText" class="aw-save-ta" placeholder="${tt('在此粘贴存档 JSON（导出包或裸存档均可）…', 'Paste save JSON here (bundle or raw save)…')}"></textarea>
        <div class="aw-row"><button class="aw-btn sm" data-action="save-import-text">${tt('从文本导入', 'IMPORT FROM TEXT')}</button>
          <button class="aw-btn sm" data-action="save-export-download-legacy">${tt('下载兼容副本 (Firefox / Edge / Chrome 通用)', 'DOWNLOAD PORTABLE COPY')}</button></div>
      </div>
      <div class="aw-save-box"><b>${tt('自动备份说明', 'AUTO-BACKUP POLICY')}</b><p>${tt('每次写入存档前，游戏会把上一份有效存档写入自动备份键（breach_protocol_save_v1_backup）。旧版本（v0.17 及以前）的进度会在首次运行 v0.18 时自动合并，空战研发 data 单独保存在 airwing 段，不会覆盖你的战役进度。', 'Before every save write, the previous valid save is copied to the backup key. Progress from v0.17 and earlier is merged automatically on first v0.18 launch; airwing data lives in its own section and never overwrites campaign progress.')}</p></div>
    </div>`;
  }
  BP.SaveUI = {
    settingsHTML: settingsSaveHTML,
    summaryHTML: () => svHTML(BP.saveSummary ? BP.saveSummary() : {}),
    bind() {
      const inp = document.getElementById('saveImportFile'); if (!inp || inp._awBound) return; inp._awBound = true;
      inp.addEventListener('change', () => {
        const f = inp.files && inp.files[0]; if (!f) return;
        const fr = new FileReader(); fr.onload = () => { const ta = document.getElementById('saveImportText'); if (ta) ta.value = String(fr.result || ''); BP.toast && BP.toast(`已读取 ${f.name} · 点击「从文本导入」或「导入所选文件」生效`, 'info', 2200); }; fr.onerror = () => BP.toast && BP.toast('读取文件失败', 'danger', 2000); fr.readAsText(f);
      });
    }
  };
  function applyImported(res, label) {
    if (!res || !res.ok) { BP.toast && BP.toast('导入失败：' + ((res && res.reason) || '格式错误'), 'danger', 2800); return false; }
    const s = res.summary || (BP.saveSummary ? BP.saveSummary() : {});
    AirWar.ensureSave();
    BP.toast && BP.toast(`${label || '存档导入'}成功 · LV ${s.level || 1} · 已完成 ${s.completed || 0} 个任务 · 空战出击 ${s.airwingSorties || 0} 次（旧存档已自动备份）`, 'good', 3600);
    try { AudioSys.objective && AudioSys.objective(); } catch (e) { }
    // refresh the visible UI if we're in a menu/hub/settings screen
    try {
      if (G.mode === 'hub' && BP.renderHub) BP.renderHub(G.hubTab || 'map');
      else if (G.mode === 'menu' && BP.renderMenu) BP.renderMenu();
      else if (G.settingsReturn === 'hub' && BP.renderSettings) BP.renderSettings('hub', 'save');
      else if (G.settingsReturn === 'menu' && BP.renderSettings) BP.renderSettings('menu', 'save');
    } catch (e) { }
    return true;
  }
  function downloadSaveFile() {
    const txt = BP.serializeSave ? BP.serializeSave() : JSON.stringify(BP.exportSaveBundle ? BP.exportSaveBundle() : G.save, null, 2);
    try {
      const blob = new Blob([txt], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a');
      const d = new Date(); const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
      a.href = url; a.download = `BREACH_PROTOCOL_save_v${(BP.VERSION || '0.18.0').replace(/\./g, '')}_${stamp}.json`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { } }, 3000);
      return true;
    } catch (e) { return false; }
  }
  BP.saveAction = function (action, ds) {
    if (action === 'save-export' || action === 'save-export-download-legacy') {
      BP.saveNow && BP.saveNow();
      const ok = downloadSaveFile();
      // also best-effort clipboard copy
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(BP.serializeSave()).catch(() => { }); } catch (e) { }
      const s = BP.saveSummary ? BP.saveSummary() : {};
      BP.toast && BP.toast(ok ? `存档已导出：LV ${s.level || 1} · ${s.completed || 0} 个任务 · 空战出击 ${s.airwingSorties || 0} 次（并尝试复制到剪贴板）` : '浏览器阻止了下载，请改用「复制到剪贴板」或控制台 JSON 导出', ok ? 'good' : 'warn', 3000);
      try { AudioSys.ui && AudioSys.ui(); } catch (e) { }
      return true;
    }
    if (action === 'save-copy') {
      const txt = BP.serializeSave ? BP.serializeSave() : '';
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => BP.toast && BP.toast('存档 JSON 已复制到剪贴板 · 可粘贴到另一浏览器或备份文件', 'good', 2600)).catch(() => { const ta = document.getElementById('saveImportText'); if (ta) { ta.value = txt; ta.select(); BP.toast && BP.toast('剪贴板不可用，已填入下方文本框，请按 Ctrl+C 复制', 'info', 2400); } });
        else { const ta = document.getElementById('saveImportText'); if (ta) { ta.value = txt; ta.select(); } BP.toast && BP.toast('剪贴板不可用，已填入下方文本框，请按 Ctrl+C 复制', 'info', 2400); }
      } catch (e) { }
      return true;
    }
    if (action === 'save-import-text' || action === 'save-import-file') {
      const ta = document.getElementById('saveImportText'); const txt = ta ? ta.value.trim() : '';
      if (!txt) { BP.toast && BP.toast('请先选择存档文件或在文本框粘贴 JSON 存档', 'warn', 2200); return true; }
      const res = BP.importSaveObject ? BP.importSaveObject(txt) : { ok: false, reason: '导入接口缺失' };
      applyImported(res, '存档导入');
      return true;
    }
    if (action === 'save-restore-backup') {
      const res = BP.restoreSaveBackup ? BP.restoreSaveBackup() : { ok: false, reason: '无备份' };
      applyImported(res, '自动备份恢复');
      return true;
    }
    return false;
  };

  // expose CSS injection helper so settings result cards can reuse
  BP.AirWarCSS = AW_CSS;
})();
