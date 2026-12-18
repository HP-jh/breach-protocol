/* ==========================================================================
   15_decisions.js  v0.12 指挥威信 · 临场决策 · 复仇率
   队长/队员在战场上必须做的取舍：重伤员抛不抛、投降的敌人杀不杀、
   要不要呼叫炮火覆盖、队员抗命时怎么处理。每个选择都改变威信、
   服从度、队员复仇率与战场实际态势；不做选择同样有代价。
   ========================================================================== */
(function () {
  'use strict';
  const BP = window.BP;
  const { G, Input, clamp, toast, radio, esc } = BP;
  const $ = BP.$;

  const CARD = () => $('#decisionCard');

  const Decisions = {
    init() {
      this.current = null; this.seq = 0; this.history = [];
      this.cd = { wounded: 0, surrender: 0, artillery: 0, defiance: 0, triage: 0 };
      this.used = { wounded: new Set(), surrender: false, artillery: false, defiance: false, triage: false };
      this.lastRender = '';
      this._warned = false;
      this.hideCard();
    },
    reset() { this.init(); },
    get active() { return !!this.current; },
    authority(delta, why) {
      const before = G.authority != null ? G.authority : 70;
      G.authority = clamp(before + delta, 0, 100);
      if (G.stats) G.stats.authority = G.authority;
      if (why) this.log(`${why}：威信 ${delta >= 0 ? '+' : ''}${Math.round(delta)}（${Math.round(G.authority)}）`);
      if (before >= 35 && G.authority < 35 && !this._warned) {
        this._warned = true;
        toast('威信过低：队员开始质疑你的判断，执行会变慢', 'danger', 3200);
        radio('副队长 · 楚澜', '队长，弟兄们开始犹豫了。你得做个让人服气的决定。', 3200);
      }
      if (G.authority >= 35) this._warned = false;
      return G.authority;
    },
    compliance(delta, why) {
      G.compliance = clamp((G.compliance != null ? G.compliance : 100) + delta, 0, 100);
      if (why) this.log(`${why}：服从度 ${delta >= 0 ? '+' : ''}${Math.round(delta)}（${Math.round(G.compliance)}）`);
    },
    grudge(ally, delta, why) {
      if (!ally) return;
      ally.grudge = clamp((ally.grudge || 0) + delta, 0, 100);
      if (why) this.log(`${why}：${ally.name} 复仇率 ${delta >= 0 ? '+' : ''}${Math.round(delta)}（${Math.round(ally.grudge)}）`);
    },
    log(text) {
      if (!G.decisionLog) G.decisionLog = [];
      G.decisionLog.push({ t: Math.round(G.runTime || 0), text });
      if (G.decisionLog.length > 40) G.decisionLog.shift();
    },
    /* ------------------------------------------------------------------ */
    /* 打开决策卡                                                          */
    /* ------------------------------------------------------------------ */
    open(spec) {
      if (this.current || !G.player || G.player.dead) return false;
      this.current = Object.assign({ id: ++this.seq, t: 0, dur: spec.dur || 14, resolved: false }, spec);
      this.render();
      if (spec.radioLine) radio(spec.speaker || '小队频道', spec.radioLine, 3200);
      BP.AudioSys && BP.AudioSys.uiBig && BP.AudioSys.uiBig();
      return true;
    },
    resolve(idx, silent) {
      const c = this.current; if (!c || c.resolved) return false;
      c.resolved = true;
      const opt = c.options[clamp(idx | 0, 0, c.options.length - 1)];
      G.decisionsUsed = (G.decisionsUsed || 0) + 1;
      if (G.stats) G.stats.decisions = (G.stats.decisions || 0) + 1;
      this.log(`决策「${c.title}」→ ${opt.label}`);
      try { opt.apply && opt.apply(); } catch (e) { /* a choice must never break the run */ }
      if (!silent) {
        toast(`${opt.label} · ${opt.result || '决策已执行'}`, opt.kind === 'bad' ? 'warn' : 'good', 3000);
        if (opt.reply) radio(opt.replyBy || '小队频道', opt.reply, 3000);
      }
      this.current = null; this.hideCard();
      if (c.kind === 'wounded') this.cd.wounded = 26; else if (c.kind === 'surrender') this.cd.surrender = 40;
      else if (c.kind === 'artillery') this.cd.artillery = 45; else if (c.kind === 'defiance') this.cd.defiance = 55;
      else this.cd.triage = 30;
      return true;
    },
    timeout() {
      const c = this.current; if (!c) return;
      const opt = c.options[c.def != null ? c.def : c.options.length - 1];
      this.authority(-3, '犹豫不决');
      this.log(`决策「${c.title}」超时，按「${opt.label}」处理`);
      toast(`犹豫超时：按「${opt.label}」处理 · 威信 -3`, 'warn', 2800);
      this.resolve(c.options.indexOf(opt), true);
    },
    /* ------------------------------------------------------------------ */
    /* 触发条件                                                            */
    /* ------------------------------------------------------------------ */
    update(dt) {
      if (!G.player || G.player.dead || G.mode !== 'playing') { if (this.current) this.current.t += 0; return; }
      for (const k in this.cd) if (this.cd[k] > 0) this.cd[k] = Math.max(0, this.cd[k] - dt);
      if (this.current) {
        this.current.t += dt;
        this.tickCard();
        if (Input.justKeys.has('Digit7')) this.resolve(0);
        else if (Input.justKeys.has('Digit8')) this.resolve(1);
        else if (Input.justKeys.has('Digit9')) this.resolve(2);
        if (this.current && this.current.t >= this.current.dur) this.timeout();
        return;
      }
      // 只有队长做战略级决策；队员模式下由 AI 队长处理（只记录，不打断玩家）
      if (!G.playerIsLeader) return;
      if (this.cd.surrender <= 0 && !this.used.surrender) this.checkSurrender();
      if (this.cd.artillery <= 0 && !this.used.artillery) this.checkArtillery();
      if (this.cd.defiance <= 0 && !this.used.defiance) this.checkDefiance();
      if (this.cd.triage <= 0 && !this.used.triage) this.checkTriage();
    },
    checkSurrender() {
      const p = G.player; if (!p) return;
      for (const e of G.enemies) {
        if (!e.alive || e.isBoss || e.isVehicle || e.isHeli || e.isJet || e.isBoat || e.def.fly) continue;
        if (e.hp / e.maxHp > 0.17) continue;
        const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
        if (d > 30) continue;
        if (!['rifleman', 'marksman', 'insurgent', 'hvt'].includes(e.type)) continue;
        this.used.surrender = true;
        const name = e.displayName || '敌军士兵';
        this.open({
          kind: 'surrender', dur: 12, speaker: '小队频道',
          title: `敌军投降 · ${name}`,
          desc: `一名 ${name} 丢下武器跪在地上，双手抱头。周围仍有敌火，带他回去会拖慢速度；但活口能提供情报。`,
          radioLine: '队长，这家伙投降了——怎么处理？',
          options: [
            {
              label: '接受投降，绑了带走', key: '7',
              effect: '威信 +5 · 服从度 +3 · 情报 +1', replyBy: '卫生员 · 白鸽', reply: '这才像支军队。我来看着他。',
              apply: () => {
                Decisions.authority(5, '接受投降'); Decisions.compliance(3, '接受投降');
                G.stats.intelFound = (G.stats.intelFound || 0) + 1;
                e.alive = false; e.state = 'idle'; try { e.dispose(); } catch (err) { }
                const i = G.enemies.indexOf(e); if (i >= 0) G.enemies.splice(i, 1);
                const medic = G.allies.find(a => a.roleId === 'medic' && a.alive);
                if (medic) Decisions.grudge(medic, -6, '接受投降');
              }, result: '威信 +5 · 服从度 +3 · 情报 +1'
            },
            {
              label: '就地处置，不留后患', key: '8', kind: 'bad',
              effect: '威信 -8 · 服从度 -4 · 白鸽复仇率 +22', replyBy: '卫生员 · 白鸽', reply: '……他都已经放下枪了。',
              apply: () => {
                Decisions.authority(-8, '处决降兵'); Decisions.compliance(-4, '处决降兵');
                e.takeDamage(9999, 'chest', { sourceType: 'player', weapon: { name: '处决', pen: 1 }, source: G.player });
                const medic = G.allies.find(a => a.roleId === 'medic' && a.alive);
                if (medic) Decisions.grudge(medic, 22, '处决降兵');
                for (const a of G.allies) if (a.alive && a !== medic) Decisions.grudge(a, 5, '处决降兵');
              }, result: '威信 -8 · 卫生员复仇率 +22'
            },
            {
              label: '让他带路，指出火力点', key: '9',
              effect: '标出 20m 内敌军 · 威信 -2 · 有被反咬风险',
              apply: () => {
                Decisions.authority(-2, '利用降兵'); Decisions.compliance(1, '利用降兵');
                if (BP.Director && BP.Director.revealEnemies) BP.Director.revealEnemies(e.pos, 26, 12);
                e.takeDamage(9999, 'chest', { sourceType: 'player', weapon: { name: '战场处置', pen: 1 }, source: G.player });
                toast('降兵指出了两处火力点，敌情已标记 12 秒', 'info', 2600);
              }, result: '敌情标记 12s · 威信 -2'
            }
          ]
        });
        return;
      }
    },
    checkArtillery() {
      const D = BP.Director; const st = D && D.stage;
      if (!st || !(st.type === 'defend' || st.type === 'boss' || st.type === 'capture')) return;
      if (!G.objectivePos) return;
      if ((D.progress || 0) < 0.45) return;
      let inside = 0; for (const e of G.enemies) if (e.alive && Math.hypot(e.pos.x - G.objectivePos.x, e.pos.z - G.objectivePos.z) < 16) inside++;
      if (inside < 4) return;
      this.used.artillery = true;
      const hasDrone = G.allies.some(a => a.roleId === 'drone' && a.alive && !a.downed);
      this.open({
        kind: 'artillery', dur: 15, speaker: 'AEGIS-7 火力协调',
        title: '火力覆盖申请 · 目标区已标定',
        desc: `目标区聚集 ${inside} 个敌军。155mm 炮击能一次清场，但落点离你只有几十米；精确引导需要无人机手在线。`,
        radioLine: '破阵，炮兵营在线。要不要把这片地犁一遍？',
        options: [
          {
            label: '呼叫 155mm 全威力覆盖', key: '7',
            effect: 'CP -2 · 3 发近失弹 · 自己也可能被震伤', kind: 'bad',
            apply: () => {
              const p = G.player; if (p.cp < 2) { toast('指挥点不足，炮击申请被驳回', 'warn'); Decisions.authority(-2, '无效申请'); return; }
              p.cp -= 2; p.stats.cpSpent = (p.stats.cpSpent || 0) + 2;
              Decisions.authority(3, '果断呼叫火力'); Decisions.compliance(4, '果断呼叫火力');
              const t = { x: G.objectivePos.x, z: G.objectivePos.z };
              for (let k = 0; k < 3; k++) {
                const ox = t.x + (Math.random() - 0.5) * 14, oz = t.z + (Math.random() - 0.5) * 14;
                setTimeout(() => { try { BP.JointOps && BP.JointOps.explodeAt(ox, oz, 0.4, 9, 150, { id: 'arty', name: '155mm 榴弹' }); } catch (e) { } }, 900 + k * 700);
              }
              setTimeout(() => { const pp = G.player; if (pp && !pp.dead && Math.hypot(pp.pos.x - t.x, pp.pos.z - t.z) < 13) pp.takeDamage(22, { x: t.x, y: 0, z: t.z }, { zone: 'body' }); }, 1600);
              G.stats.mortarBarrages = (G.stats.mortarBarrages || 0) + 1;
              toast('炮兵营：三发急促射，注意冲击波', 'warn', 2600);
            }, result: '3 发覆盖射击 · 指挥点 -2'
          },
          {
            label: '让无人机手做精确引导', key: '8',
            effect: hasDrone ? 'CP -1 · 2 发精确弹 · 不伤自己' : '无人机手不在线 · 只能打折扣',
            apply: () => {
              const p = G.player;
              if (p.cp < 1) { toast('指挥点不足，改用小队火力', 'warn'); return; }
              p.cp -= 1; p.stats.cpSpent = (p.stats.cpSpent || 0) + 1;
              Decisions.authority(2, '精确引导'); Decisions.compliance(2, '精确引导');
              const t = { x: G.objectivePos.x, z: G.objectivePos.z };
              const n = hasDrone ? 2 : 1, r = hasDrone ? 6 : 8;
              for (let k = 0; k < n; k++) setTimeout(() => { try { BP.JointOps && BP.JointOps.explodeAt(t.x + (Math.random() - 0.5) * 4, t.z + (Math.random() - 0.5) * 4, 0.4, r, 110, { id: 'arty', name: '精确制导弹' }); } catch (e) { } }, 1100 + k * 650);
              if (hasDrone) toast('蜂眼：坐标已校准，两发精确弹', 'good', 2400);
            }, result: '精确弹命中目标区'
          },
          {
            label: '不呼叫，靠小队火力顶住', key: '9',
            effect: '服从度 +2 · 保留指挥点',
            apply: () => { Decisions.compliance(2, '相信小队'); Decisions.authority(1, '克制火力'); },
            result: '保留指挥点'
          }
        ]
      });
    },
    checkDefiance() {
      if ((G.authority != null ? G.authority : 70) >= 35) return;
      const a = G.allies.find(x => x.alive && !x.downed && (x.grudge || 0) > 35);
      if (!a) return;
      this.used.defiance = true;
      this.open({
        kind: 'defiance', dur: 13, speaker: `${a.roleLabel} · ${a.name.split('·').pop().trim()}`,
        title: `队员抗命 · ${a.name}`,
        desc: `${a.name} 在频道里直接质疑你的命令：“再这么打下去，我们都得死在这儿。”全队都在听。`,
        radioLine: '队长，我不干了。你根本没把我们当人看。',
        options: [
          {
            label: '当场压制，命令必须执行', key: '7', kind: 'bad',
            effect: '威信 +4 · 服从度 -6 · 该队员复仇率 +20', replyBy: '副队长 · 楚澜', reply: '都闭嘴，执行命令。',
            apply: () => { Decisions.authority(4, '压制抗命'); Decisions.compliance(-6, '压制抗命'); Decisions.grudge(a, 20, '压制抗命'); a.buffT = 0; },
            result: '命令被执行，但队伍更紧绷'
          },
          {
            label: '听他讲完，调整打法', key: '8',
            effect: '威信 -2 · 服从度 +10 · 该队员复仇率 -14', replyBy: '副队长 · 楚澜', reply: '他说得对，我们换个打法。',
            apply: () => { Decisions.authority(-2, '倾听队员'); Decisions.compliance(10, '倾听队员'); Decisions.grudge(a, -14, '倾听队员'); a.buffT = 6; },
            result: '队伍重新凝聚'
          },
          {
            label: '让他带队打头阵，用行动证明', key: '9',
            effect: '威信 +2 · 该队员复仇率 +8 · 他获得 10 秒增益', replyBy: a.name, reply: '行，我打头。你们跟紧。',
            apply: () => { Decisions.authority(2, '以战代罚'); Decisions.grudge(a, 8, '以战代罚'); a.buffT = 10; a.hp = Math.min(a.maxHp, a.hp + 10); },
            result: '他冲在了最前面'
          }
        ]
      });
    },
    checkTriage() {
      const p = G.player; if (!p || p.dead) return;
      if (p.hp > 30 || p.stims > 0) return;
      const medic = G.allies.find(a => a.roleId === 'medic' && a.alive && !a.downed && !a.immobile);
      if (!medic) return;
      this.used.triage = true;
      this.open({
        kind: 'triage', dur: 11, speaker: '卫生员 · 白鸽',
        title: '你自己也快撑不住了',
        desc: '你没有刺激剂了，血在流。让白鸽穿过火线来救你，还是自己爬回掩体等止血？',
        radioLine: '队长你伤得太重了！我过去还是你自己撤？',
        options: [
          {
            label: '让白鸽冒险过来', key: '7',
            effect: '威信 +3 · 白鸽暴露 8 秒 · 立即治疗', kind: 'bad',
            apply: () => {
              Decisions.authority(3, '让卫生员冒险');
              medic.medicT = 3.0; medic.medicCd = 0.5;
              const heal = setInterval(() => {
                const pp = G.player; if (!pp || pp.dead) { clearInterval(heal); return; }
                pp.hp = Math.min(pp.maxHp, pp.hp + 12); pp.bleed = 0; pp.updateInjury(false);
              }, 500);
              setTimeout(() => clearInterval(heal), 3000);
              try { medic.path = BP.navFindPath(medic.pos, { x: G.player.pos.x, z: G.player.pos.z }) || []; medic.pathIdx = 0; } catch (e) { }
            }, result: '白鸽正在向你靠拢'
          },
          {
            label: '自己爬回掩体，别连累队友', key: '8',
            effect: '威信 +4 · 服从度 +4 · 10 秒内移速再降',
            apply: () => { Decisions.authority(4, '自己扛'); Decisions.compliance(4, '自己扛'); G.selfTriageT = 10; },
            result: '你选择自己扛'
          },
          {
            label: '把最后一支刺激剂留给重伤队员', key: '9',
            effect: '威信 +6 · 服从度 +8 · 你自己继续流血', kind: 'bad',
            apply: () => {
              Decisions.authority(6, '把药让给伤员'); Decisions.compliance(8, '把药让给伤员');
              const w = G.allies.filter(a => a.alive && (a.immobile || a.downed)).sort((a, b) => a.hp - b.hp)[0];
              if (w) { w.hp = Math.max(w.hp, w.maxHp * 0.4); w.immobile = false; w.downed = false; w.carried = false; Decisions.grudge(w, -18, '让药'); }
              G.stats.medicHeals = (G.stats.medicHeals || 0) + 1;
            }, result: '队员被你救回来了'
          }
        ]
      });
    },
    triggerWounded(ally) {
      if (!ally || !G.playerIsLeader) return false;
      if (this.used.wounded.has(ally)) return false;
      if (this.current || this.cd.wounded > 0) return false;
      this.used.wounded.add(ally);
      const nm = ally.name;
      this.open({
        kind: 'wounded', dur: 14, speaker: '小队频道',
        title: `重伤员处置 · ${nm}`,
        desc: `${nm} 双腿中弹，已经无法自主行动，血在往外流。敌火还没停，拖着他走你会变成活靶子。`,
        radioLine: `${nm}：队长……我动不了了。`,
        options: [
          {
            label: '拖拽撤离，不丢下任何人', key: '7',
            effect: '威信 +6 · 服从度 +8 · 你移速 -15%（12s）',
            apply: () => {
              Decisions.authority(6, '不丢下伤员'); Decisions.compliance(8, '不丢下伤员');
              ally.carried = true; ally.immobile = true; ally.hp = Math.max(ally.hp, ally.maxHp * 0.18);
              G.dragT = 12; G.dragMate = ally; Decisions.grudge(ally, -20, '拖拽撤离');
              for (const a of G.allies) if (a.alive && a !== ally) Decisions.grudge(a, -4, '拖拽撤离');
            }, result: '全队士气上升，你走得更慢'
          },
          {
            label: '就地建立火力点，给他止血包', key: '8',
            effect: '威信 +2 · 他恢复 25% 生命但留在原地',
            apply: () => {
              Decisions.authority(2, '就地救治'); Decisions.compliance(2, '就地救治');
              ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * 0.25); ally.carried = false;
              if (ally.hp / ally.maxHp > 0.16) { ally.immobile = false; toast(`${ally.name} 止住血，能慢慢跟上了`, 'good', 2400); }
              Decisions.grudge(ally, -6, '就地救治');
            }, result: '他留在原地自行止血'
          },
          {
            label: '留下他，全队继续任务', key: '9', kind: 'bad', def: 2,
            effect: '威信 -12 · 服从度 -10 · 他的复仇率 +45',
            apply: () => {
              Decisions.authority(-12, '放弃伤员'); Decisions.compliance(-10, '放弃伤员');
              ally.abandoned = true; ally.carried = false; Decisions.grudge(ally, 45, '被放弃');
              for (const a of G.allies) if (a.alive && a !== ally) Decisions.grudge(a, 7, '目睹放弃');
              if (G.stats) G.stats.abandoned = (G.stats.abandoned || 0) + 1;
              radio(nm, '……收到。别回头。', 3000);
            }, result: '队伍继续推进，但有人记住了这件事'
          }
        ]
      });
      return true;
    },
    /* ------------------------------------------------------------------ */
    /* DOM                                                                 */
    /* ------------------------------------------------------------------ */
    showCard() { const el = CARD(); if (el) el.classList.remove('hidden'); if (document.body) document.body.classList.add('decision-on'); },
    hideCard() { const el = CARD(); if (el) el.classList.add('hidden'); if (document.body) document.body.classList.remove('decision-on'); },
    render() {
      const c = this.current; const el = CARD(); if (!c || !el) return;
      const opts = c.options.map((o, i) => `<button class="dc-opt ${o.kind === 'bad' ? 'risky' : ''}" data-dc="${i}">
        <kbd>${o.key || (7 + i)}</kbd><span class="dc-ol"><b>${esc(o.label)}</b><em>${esc(o.effect || '')}</em></span></button>`).join('');
      el.innerHTML = `<div class="dc-head"><span class="dc-kicker">FIELD DECISION // 临场决策</span><span class="dc-who">${esc(c.speaker || '小队频道')}</span></div>
        <div class="dc-title">${esc(c.title)}</div>
        <div class="dc-desc">${esc(c.desc)}</div>
        <div class="dc-opts">${opts}</div>
        <div class="dc-foot"><span>按 <kbd>7</kbd><kbd>8</kbd><kbd>9</kbd> 选择 · 超时按最保守方案执行并扣威信</span><i class="dc-timer"><b></b></i></div>`;
      el.onclick = (ev) => {
        const b = ev.target.closest && ev.target.closest('[data-dc]');
        if (b) this.resolve(+b.getAttribute('data-dc'));
      };
      this.showCard();
      this.lastRender = c.id;
      this.tickCard();
    },
    tickCard() {
      const c = this.current; const el = CARD(); if (!c || !el) return;
      const bar = el.querySelector('.dc-timer b');
      if (bar) bar.style.transform = `scaleX(${clamp(1 - c.t / c.dur, 0, 1)})`;
      const t = el.querySelector('.dc-timer'); if (t) t.classList.toggle('urgent', c.t > c.dur * 0.66);
    }
  };

  BP.Decisions = Decisions;
})();