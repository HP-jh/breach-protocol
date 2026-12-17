# BREACH PROTOCOL v3 — 真实步兵班组战术调研与转译

调研时间：2026-12-16。所有实现均为单机 PvE 游戏内的抽象转译，不涉及任何现实作战指导。

## 1. 接敌反应：先还击、找掩体、报 3D/SALT
- Battle Drill 1「React to Direct Fire Contact」：接敌第一动作是还击并抢占能防弹的掩体；无掩体则卧倒。班长先报 **3D**：Direction 方向、Distance 距离、Description 描述（如“12 点方向！200 米！开阔地敌军！”），随后按 SALT（Size/Activity/Location/Time）向上级报告。
- 来源：Task & Purpose《How well do you know the Army's 14 battle drills?》 https://taskandpurpose.com/tech-tactics/us-army-battle-drills/ ；Warfighter Forged《Battle Drill 1A》 https://warfighterforged.com/battle-drills

## 2. 火力压制 + 机动：Base of Fire / Assault，交替掩护跃进
- 班组攻击分为 **base-of-fire（火力基准组）** 与 **assault（突击组）**：支援组持续瞄准射击压制，突击组在掩护下以 3–5 秒短跃进或低/高姿匍匐前进；突击组接近时，支援组将火力转移到敌方阵地相反一翼（handover of fires），防止误伤与遮断射界（masking fires）。
- 突击受阻时立即转入压制并向上级报告；夺占目标后重整、分配射界、设观察哨、补充弹药并重建指挥链。
- **Bounding overwatch（交替掩护跃进）**：一队 overwatch，另一队 bound 到下一个能掩护对方的掩体（bound to a position，而非固定距离）；之后交换角色。接触可能性高时用 bounding overwatch，可能有接触用 traveling overwatch，不大可能接触用 traveling。
- **Buddy team 不同时换弹**：两人错开换弹以维持持续火力。
- 来源：InfantryDrills ATP/FM 3-21.8 Appendix J https://infantrydrills.com/fm-3-21-8/appendix-j-selected-battle-drills/selected-battle-drills/ ；Bounding overwatch https://en.wikipedia.org/wiki/Bounding_overwatch ；Warfighter Forged《Army Movement Formations & Techniques》 https://warfighterforged.com/army-movement-patrol ；U.S. Army《Close Fighting Fundamentals》 http://www.shturl.cc/018011fdf4b18898024528ed54512081

## 3. 队形与间隔
- 火力组基本队形：**wedge（楔形）**最常用，全方位观察/射界，间隔约 10m（随地形、能见度、控制难度收缩/扩大）；**file（单列）**用于密林/夜/雾/城市窄道，控制易但火力和灵活性差。班队形有 column / line / vee / wedge / file。
- 解放军“三三制”：班分 3 个 3 人战斗小组，每组三角队形，进攻—掩护—支援分工；组内、组间保持距离、交替掩护；靠口令/手语/无线电/军号协同。
- 来源：Boise State ROTC《Platoon Formations and Movement Techniques》 https://www.boisestate.edu/sps-militaryscience/wp-content/uploads/sites/123/2014/04/MovementFormations.pgs3_.12to3.27.pdf ；Mississippi College ROTC《Squad Movement》 https://www.mc.edu/rotc/application/files/3915/0937/4389/MSL_201_L05a_Squad_Movement.pdf ；国防部/解放军报第72集团军合成旅步兵班训练 http://www.mod.gov.cn/gfbw/wzll/lj/4911571.html

## 4. 城市巷战：街道纵队、扇区、路口与房间
- 沿街优先两路纵队（沿两侧建筑、360° 警戒、重叠火力）；尖兵盯正面门窗，后续士兵分别负责上层/下层窗户与后方，每人有固定扇区（sector of fire）。
- 后卫用交替/连续跃进（跪姿警戒 10–15m 一停）；过十字路口分 3 个火力组轮换警戒；房间肃清用 2 人组（1 号开门、2 号掩护，投弹后进入各自清除一侧）。
- 来源：《美军步兵排（班）城市巷战的战术与技术》 http://www.shturl.cc/1f8fb19594e62a26efca4173157f1dc00

## 5. 指挥、命令与意图
- 班长/指挥员通过 **TLP**（兵力引领程序）受领任务、下 WARNO、拟计划、机动、侦察、完成计划、下 OPORD、督导。**OPORD** 五段：SITUATION / MISSION / EXECUTION（含 commander's intent 与 concept of operations）/ SERVICE SUPPORT / COMMAND AND SIGNAL。**FRAGO** 修改已有命令，未变段落写 NO CHANGE。
- Commander's intent 要求理解两级上级意图。游戏内转译为“上级指挥官 顾岚 / OVERSEER”下达的 OPORD 简报、阶段 FRAGO 与动态战报（接敌、阶段过半、队友倒地、Boss 二阶段等）。
- 来源：U.S. Army Combat Leaders' Guide http://www.shturl.cc/8bf7312d3d01d01fe61a5d5e07b49340 ；UN Military Staff Officers Lesson 3.5g https://dppa.un.org/sites/default/files/2026-07/UN%20Military%20Staff%20Officers%20-%20Module%203%20-%20Lesson%203.5g%20Decision%20and%20Order%20Development.pdf ；Troop Leading Procedures https://en.wikipedia.org/wiki/Troop_leading_procedures

## 6. 游戏内转译清单（v3）
1. 小队分 A/B 两个火力组（4 名队友时每组 2 人），接敌后自动进入 **bounding overwatch**：一组掩护压制，另一组 3–5 秒跃进至下一处掩体，再交换角色。
2. 掩护组找掩体并对威胁持续压制（提高压制值）；跃进组移动中不射击（近距离除外），到达掩体后才开火。
3. 每人有主射界（威胁方向 ± 扇区偏角），无接触时按楔形（开阔）或单列（室内）跟随玩家；5 人编队展开为前方双翼 + 后方双翼。
4. 队友匣内弹药打空后进入换弹，并遵守 buddy 规则：同组伙伴正在换弹则错开 1.4 秒，期间无线电呼叫“换弹中，掩护我”，掩护组会加大压制。
5. 玩家指令（推进/固守/集火/压制/撤退）改变两组的角色分配：固守=交替掩护占据近处掩体；集火=一组压制目标、一组向目标翼侧跃进；撤退=交替向后跃进。
6. 首次接敌时按 3D 格式通过无线电报告（方向钟点、距离、兵种）；敌方 AI 也分 base/maneuver 角色并分配左右翼侧，避免全部同侧包抄或同时冲脸。
7. 所有上述 AI 计算都在 JS 主线程（CPU）：以 0.25–0.5s 节拍决策、寻路使用缓存网格、按距离降频；不引入任何 GPU compute / 额外光源。
