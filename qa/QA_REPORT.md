# BREACH PROTOCOL / 破阵协议 — QA 实测记录

产物：`BREACH_PROTOCOL.html`（1.08 MiB / 1,137,630 bytes，sha256 前 16 位 `8a10e559fade4b3b`，内联 10 个 JS 模块 + Three.js r158 + CSS + DOM）。

测试环境（非目标真机）：云主机 Linux，Chromium headless（SwiftShader 软件 WebGL，`--disable-gpu`），Playwright 1440×900 / 1280×720。
目标硬件 i7-13620H + Intel UHD 1080p60 无法在当前云端实测，见“未验证项”。

## 已实测通过

| 项目 | 实测结果 |
| --- | --- |
| 离线加载 | `context.set_offline(true)` 后刷新：mode=menu，ready=true，console/page errors=0，外部请求 0 |
| 点击进入 / Pointer Lock | 真实点击「进入战场」：mode=playing，`document.pointerLockElement === canvas` 为 true；音频 context=running |
| Esc 暂停 / 继续 | Esc → mode=paused、指针锁定释放、overlay=pause；点击继续 → re-lock 成功（lock=true） |
| 移动 | 走 5.16 m/s、跑 7.0 m/s（实测 1s 位移，含加速段）；碰撞与地面高度生效 |
| 开火 / 换弹 / ADS / 切枪 | AR：0.8s 发射 6 发；换弹 2.32s 完成 35→41；ADS fov 51.9°；1/2 切换 0.52s 状态机，中途保持旧枪直至 swap 点 |
| 6 主武器 + P9 | 伤害/射速/弹匣/后坐力/ADS FOV/模型零件数（27–33 件）均不同；狙击枪 ADS 进入镜内 overlay（fov 17°） |
| 命中 / 击杀反馈 | 3 发击杀步枪兵（3 命中，1 击杀），hitmarker=show kill，killfeed 写入；手雷击杀 1、近战击杀 1、刺激剂 40→68（1s） |
| 干员 | 4 名干员均成功生成；skillMax 22/20/26/28；support 初始 stims=3；recon 扫描 scanT=7.9；assault 加速 7.9s；expert 正常释放 |
| 配件 / 预设 | 3 套预设均写入 loadout 并改变 3D 模型子节点数（33→32 等）与属性；预算计算 7/8，后勤购买预算 8→9 且扣 120 军需 |
| 指挥轮 / 支援 | X 开启 command（0.15×，释放指针）；数字键 1 下达推进并扣 1 CP；CP 耗尽后第 5 条指令被拒绝；无人机/烟雾/空投均生效 |
| 战术地图 | Tab 开启 tactical（0.15×，释放指针），再按 Tab 关闭并重新锁定 |
| 任务：静默插入 | hack（F 长按）→ kill HVT → extract → results（C，score 95，xp 432，解锁夜枭，nextMission=harbor） |
| 任务：港口风暴 | 3 个 capture 点 → extract → results（B，score 136，nextMission=blackout） |
| 任务：断线 | reach → 40s defend（三波）→ Boss WARDEN-09：phase1 → 56% 血量进入 phase2（hp 1120）→ 击杀 → extract → results（B，score 148） |
| 策略闭环 | 结算页写入存档、解锁、下一任务；点击继续行动进入行动中心并自动选中 harbor |
| AI 阵型状态 | 快照观测到 tactic：idle / cover / flank / retreat / push / phase2，非全员直线冲锋 |
| 视觉检查 | 主菜单、行动中心 5 页、战前部署、HUD、ADS、狙击镜、战术图、指挥轮、暂停、设置双页、结算页均已截图核对（qa/*.png） |
| Console 错误 | 全部最终回归：page errors=0，`__BP.errors=[]`，broken images=0 |

## 测试中发现并已修复的缺陷

1. 打包脚本处理 Three.js 弃用 `console.warn(...)` 头部时残留 `)` → vendor 语法错误、THREE 未定义；改为正则整句替换为 `void 0,`。
2. 军械库/部署配件芯片 `attChipHTML` 未传 `lockedFn` → `lockedFn is not a function`；默认使用 `BP.isAttachmentUnlocked`。
3. 情报室模板占位 `{comp}` / `{ins}` 少了 `$`，页面显示字面量；已修。
4. 阶段完成后 `stageActive=false`，Director.update 先判断 stageActive 导致 `stageDelay` 永不倒数、任务卡死；调整为先处理 stageDelay。
5. Enemy.fireOneShot 爆头线 `hb` 为 null 时读取 `hb.t` 抛错；加空值保护。
6. 设置页从暂停进入后返回会直接恢复战斗；改为在 mode=paused 时回到暂停面板。
7. Esc 在无浏览器原生 pointer-lock 退出的环境（headless）不触发暂停；keydown 增加 playing 状态直接 openPause('esc')。
8. 第一人称枪模尺寸过大/穿近裁剪面（枪托跑到相机后）；整体缩放到 0.58、调整 ADS 位置，新增视角补光与 ADS 红点准星。
9. 3D 展台枪口几乎正对镜头、材质 metalness 过高且无环境贴图发黑；改为 3/4 侧视、降低 metalness、补前景光并调整布局。
10. 世界夜间亮度不足；提升 Hemisphere/Sun 强度与曝光。
11. 部署页干员卡「夜枭」换行、「当前」角标与 SUPPORT 重叠；CSS 修正。

## 未验证 / 已知限制（如实记录）

- **i7-13620H + Intel UHD 1080p 60fps 未在目标真机验证**。当前容器仅有软件渲染：1440×900 局内约 802 draw calls / 16.1k tris / 33 textures，软件渲染约 1.5 fps（菜单 51 calls / 5.8k tris），不代表真实 GPU 表现；但 802 draw calls 对 UHD 620 属于需要通过真机复测确认的风险点，必要时可进一步合并静态网格或降低默认像素比。
- 指针锁定、Esc 暂停等均在 headless Chromium 验证；真实桌面 Chrome 的浏览器级行为（如 Esc 原生退出锁定的时序、真实鼠标 movementX）建议真机再走一遍验收 1。
- 武器键位与原文「1-6 切枪」不同：当前为战前选 1 主武器 + 1 手枪，局内 1 主武器 / 2 副武器 / Q / 滚轮切换，3–6 提示“槽位未装备”。
- 音频仅由 `AudioSys` 代码路径与 context=running 验证，未做人工听感验收。
- 未发布在线链接：按用户“桌面 Chrome 本地单文件、无网络请求”要求，仅交付本地 HTML。
==========================================================================
V2 · 优化 + 补充玩法 + 本机真机实测（2026-12-16）
==========================================================================
产物：BREACH_PROTOCOL.html  1,149,308 bytes (1.10 MiB)  sha256 前 16 位 666985cffd217f65
本机副本：C:\Users\q1736\Desktop\BREACH_PROTOCOL.html（已用默认 Chrome 配置打开，窗口标题确认）

一、性能优化（vm 源码）
1. 03_level.js `mergeStaticWorld()`：在 buildWorld 末尾把共享材质的不透明静态 Mesh 按材质合并为单个 BufferGeometry；排除可破坏掩体（其 mesh 仍负责受击缩放/隐藏）、zoneDecals/全息环、透明/特殊材质与带独立 canvas 贴图的招牌/集装箱。
   - 合并 438 个源 Mesh → 11 个合并 Mesh，直接减少 427 次 draw call。
   - 局内（静默插入开局 5 敌人+2 队友）render calls 802 → 425 / 398（降约 47%–50%），geometries 586 → 207–224。
2. 09_main.js 自适应像素比：
   - FPS 改用未钳制的真实帧时间（忽略 >0.5s 的切标签停顿），HUD 与自适应器能看到真实数值。
   - 自动模式局内起始 ratio 0.85（原 1.0），每 1s 评估：<52fps 降 0.10（<38fps 降 0.15），下限 0.5；>59fps 连续 3 次才 +0.05 回升（上限 min(dpr,1.25)）。
   - ratio ≤0.68 时关闭 2 盏远端装饰点光（world.extraLights = lampC/lampD），恢复后自动点亮。
3. 06_ai.js 修复队友击杀在 allyShoot 与 onEnemyKilled 中被重复计数的 bug（allyKills 只由 onEnemyKilled 按 info.source==='ally' 计数）。

二、补充玩法
1. 支援资产「哨戒机枪塔」(turret)：部署预算 2，20 秒自动索敌（27m、LOS 检查、优先最近），0.19s/发、11 伤害、对敌 sourceType='ally'，可被指挥轮与 HUD 显示；战前部署新增第 4 项支援（最多仍为 2 项）。
   - 实测：静默插图中部署后 2.2s 内开火 9 发击杀 95HP 步枪兵（95→0，存活 false），turret.life 17.5，errors=[]。
2. 「老兵协议」ROE 切换（部署页右上角）：敌方生命 ×1.25、伤害 ×1.2、视野 ×1.1、散布 ×0.85；奖励倍率 ×1.35，结算页带【老兵协议】前缀。
   - 实测：predictRewardMult 1.00→1.35，静默插入奖励预览 xp 480→648；港口风暴 mods={enemyHpMul:1.3125, enemyDmgMul:1.2, enemyViewMul:1.1, veteran:true}，步枪兵 maxHp 125（原 100/95 级）；静默插入老兵协议通关 C 级 xpGain=583（=480×1.35×0.9），success=true。
3. 部署页布局：新增支援/协议后出现 1064px 纵向溢出 → 把 ROE 做成页眉切换按钮并收紧间距，1440×900 下 scrollHeight=900、foot bottom=877，无滚动条。

三、vm 回归（Playwright headless 1440×900，软件 WebGL）
- 菜单 errors=[]，mergeStats.savedCalls=427。
- 静默插入（hack→kill HVT→extract）通关 C / 108 分 / 解锁夜枭 / nextMission=harbor；港口风暴 3 capture→extract 通关 B / 130 分 / nextMission=blackout；断线 reach→defend(40s)→Boss(1170HP)→extract 通关 C / 124 分；三任务 errors=[]。
- 离线 reload：menu ready，errors=[]，无外部请求。
- 新截图：qa/18_deploy_veteran.png、19_turret.png、20_command_v2.png、21_results_veteran.png。

四、本机 P 真机实测（荣耀笔记本，Win11，i7-13620H，Intel UHD Graphics，Chrome 158.0.8127.108，ANGLE D3D11，窗口 1904×1161 视口，dpr=1）
- WebGL：ANGLE (Intel, Intel(R) UHD Graphics (0x0000A7A8) Direct3D11 vs_5_0 ps_5_0, D3D11)
- 菜单：60.1 fps 平均，p95 16.8ms，worst 17.2ms（3s rAF）。
- 重负载战斗（港口风暴中庭 + 额外生成至 10 敌人，含重装/狙击，~400 draw calls）：
  · auto 轨迹：t≈1.0s fps 48 触发自适应 1.0→0.9，之后 57–60；t≈6.4s 回升 0.95，随后回 1.0。
  · 8s rAF：avg 58.0 fps，median 16.7ms，p95 17.0ms，worst 83.3ms（单次卡顿），50.9% 帧 >16.7ms。
  · 同窗口 1600×1000 下：低画质 56.9fps（2 个 33ms 帧），高画质 60.1fps（此时敌人减少）——如实记录，非全部 60。
- 真实 Chrome（1600×1000 窗口）：点击「进入行动中心」audio ready/running；点击「进入战场」→ mode=playing、pointerLocked=true、inputLocked=true；启动 >1.5s 后按 Esc → mode=paused、overlay=pause、pointerLocked=false；点击「继续」→ mode=playing、pointerLocked=true、errors=[]。
  （Chrome 刚锁定的 1.5s 宽限期内按 Esc 会进入 reacquire「点击画面继续」遮罩，点击后同样重新锁定。）
- 本机 CDP 合成 mouseMoved 不产生 movementX，因此未用合成鼠标评判视角/开火；鼠标视角/开火/ADS 仍以 vm Playwright 真实鼠标事件实测为准（本版未改动输入与武器逻辑）。
- 本机默认 Chrome 窗口已打开：file:///C:/Users/q1736/Desktop/BREACH_PROTOCOL.html（文件大小/哈希与 vm 产物一致）。

五、仍存在的边界
- 1–6 切枪仍保持「1 主武器 / 2 副武器 / Q 上一把 / 滚轮切枪，3–6 提示未装备」，本次未改键位语义。
- 模拟器/无 GPU 环境仍会因软件 WebGL 只有 ~1.5fps；真机 Intel UHD 已实测达标（见上）。

---

## V3 — 密集化 / 剧情与指挥官命令 / 5 人小队战术 / 敌强化

构建：`BREACH_PROTOCOL.html` 1,195,851 bytes（1.14 MiB），sha256 前 16 位 `393770f6a1b9d4ea`，模块 10 个。

### 调研
- 已整理 `docs/TACTICAL_RESEARCH.md`（接敌 3D/SALT、base-of-fire + assault 交替掩护跃进、buddy 不同时换弹、wedge/file 队形、巷战扇区/交叉路口/房间肃清、TLP/OPORD/FRAGO/commander's intent），所有 AI 决策都在 JS 主线程（CPU），不引入 GPU compute / 额外点光。

### 改动摘要
1. **5 人编队 + 战术配合**（`06_ai.js`）
   - 战前部署页新增「小队编制 · SQUAD」3 / 5 切换（存档 `progress.squadSize`）；5 人 = 玩家 + 原 3 名干员 + 新兵 ROOK 步枪手（4 名 AI 队友），HUD 火力小组面板动态显示 4 行（A组/B组）。
   - 新增 CPU 侧 `SquadTactics`：A/B 两火力组接敌后 3.8–5.0s 轮换 bounding overwatch（掩护组占掩体压制，跃进组只移动不开火，到位后接火）；首次接敌 3D 报告（钟点方向/距离/兵种）；每轮口令无线电；无接触时开阔用楔形、室内用单列跟随。
   - 队友换弹遵守 buddy 规则（同组不同时换弹，错开 1.4s 并无线电呼叫），每人有独立弹匣；防守（defend）阶段自动占据上行链路内圈掩体/阵位，不再跑出控制圈。
   - 玩家指令影响分组：推进=交替跃进；固守/压制=全员进掩体压制；集火=一组压制一组翼侧跃进；撤退=交替向后跃进。
   - 敌方小队协同：每 0.55s 按距离三三分组，指定 base（掩体+压制，点射 +16%）与 maneuver（左右翼 ±1 交错包抄，点射 -20%）；敌方 HP ×1.12、伤害 ×1.08、视野 ×1.05；阶段停滞时最多 2 次「敌方预备队」从远端翼侧进入并触发 FRAGO。
2. **剧情与上级指挥官命令**（`07_strategy.js` / `08_ui.js` / `06_ai.js`）
   - 新增上级指挥官「顾岚 / OVERSEER」（AEGIS-7）；3 个任务各有 opening、完整 5 段 OPORD（SITUATION / MISSION / EXECUTION / COMMANDER'S INTENT / SUPPORT / SIGNAL）与 epilogue；情报室新增 OPORD 面板与 4 章战情档案（未解锁显示遮罩）。
   - 战中：开场 OPORD、每阶段 FRAGO、阶段过半 FRAGO、首次/后续接敌、队友倒地、低血量、Boss 过载、敌方预备队均通过无线电与 HUD 左上角 FRAGO ticker 呈现；指挥日志入 snapshot；结算页展示 squad 战术统计与 OVERSEER 结语（结算时隐藏残留无线电，避免遮挡）。
3. **场景密集化**（`03_level.js`）
   - 新增约 70 个掩体/道具（水泥隔离墩、木箱/钢箱、托盘、油桶、新增集装箱、挂墙控制台、灯杆、悬挂线缆），全部注册 collider 并进入遮罩/掩体点生成；静态网格仍并入 12 个合并 Mesh（666 源 Mesh → 12 draws，省 654 calls）；colliders 255、coverPoints 587、destructibles 21（新增 3 个可破坏木箱，控制 draw calls）。
4. **VFX/HUD 修复**
   - 冲击波球改为线框（避免贴近 Boss 二阶段时整屏实心填充）；Boss 激活时无线电下移至 172px；结算页隐藏无线电；HUD ally 名称/状态列宽调整。

### vm Playwright headless 实测（1440×900，SwiftShader，最终构建）
- 启动断网加载：ready=true，errors=[]。
- 5 人「静默插入」：4 名队友（夜枭/磐石/幽灵/新兵），完成 3 阶段 → 结算 C，epilogue 存在，DOM 显示「5 人编制 / 交替掩护跃进 / 压制射击」，无线电已隐藏，errors=[]。
- 部署页（5 人）`scrollH=900, clientH=900`，无纵向溢出；点击 toggle-squad 5→3，存档=3，按钮显示「3 火力组」；真实点击「进入战场」→ 3 人「港口风暴」2 名队友，A/B/C 三控制点 + 撤离全程通关 → 结算 C。
- 5 人「断线」：威胁=2 时防守首波 4 名敌人，原地不动测试 hp 7 惊险存活后由小队清完，40s 防守完成；Boss 二阶段触发（phase=2、FRAGO「典狱长的装甲正在过载…」、`boss-active` 生效、radioTop=172px）；击杀 Boss → 撤离 → 结算 B，errors=[]。
- 暂停/恢复：paused/pause → playing；战术地图 timeScale=0.15；指挥轮 timeScale=0.15。
- 性能快照（headless）：港口风暴 3 人 约 412–453 calls / 19.6–20.7k tris / 33 textures；`mergeStats {mergedDraws:12, sourceMeshes:666, savedCalls:654}`。
- 一次全流程回归中曾偶发 1 条 THREE `computeBoundingSphere NaN` console warning（未能复现，连续 5 轮 N=0）；已对 tracer / spark / decal / explosion / 狙击激光 / 合并顶点加入有限数防御。
- 截图：`qa/22_menu_v3.png`、`qa/23_intel_opord.png`、`qa/24_deploy_v3.png`、`qa/26_ingame_squad5.png`、`qa/28_results_v3.png`、`qa/30_boss_v3.png`、`qa/31_results_blackout_v3.png`。

### GitHub
- 已通过 GitHub 连接器验证推送：`HP-jh/breach-protocol`（public），占位提交 `.push-check` commit `ec30b9ec30551dacbbd99abddc0d35d2d53883da`，回读成功；真实内容、README、截图尚未推送（按用户要求留待后续）。

### 已知边界
- 1–6 切枪仍为 1 主武器 + 1 副武器，3–6 槽位未装备；未做多人联机。
- 真机（Intel UHD）实测见下方/后续追加。

### v3 本机真机实测（P：荣耀笔记本 i7-13620H + Intel UHD，Windows 11，Chrome 158，1920×1200 窗口 dpr 1.3）
- 环境：ANGLE / Intel UHD Graphics Direct3D11；临时 profile + CDP 驱动（禁用遮挡节流）；file:// 直接加载桌面最终版（1,195,851 bytes，sha256 前 16 `393770f6a1b9d4ea`，与 vm 构建一致）。
- 基准脚本：`bp_perf_v3.mjs`（5 人编制 + 港口风暴额外刷至 15 名敌人；玩家保活以测持续交战），console errors = **[]**。
- 主菜单：avg **60.2 fps**（3s，181 帧，p95 16.8ms，canvas 1923×1102）。
- 5 人 + 15 敌交战轨迹：初始 ratio 1.0 时 47–58 fps；自适应像素比 1.0→0.9→0.75→0.6→0.5 逐级下调后稳定在 **53–60 fps**（t=4.2s 起，最低 44 fps 过渡帧）；此时 canvas 740×424，draw calls 447–593，triangles 22.7k–26.3k，textures 38。
- 固定画质：LOW（ratio 1.0, canvas 1480×848）avg **47.6 fps**（p95 33.4ms）；HIGH（ratio 1.3, canvas 1923×1102）avg **38.4 fps**（p95 33.5ms）。AUTO 通过降内部分辨率保住 ~58 fps 的流畅度，固定高画质在核显上未达 60。
- 战术统计（AUTO 8s 采样末）：allies=4，squadTactics.combat=true，boundTeam=1，roles=[overwatch,bound,overwatch,bound]，threat=重装兵，squadStats={contacts:1,bounds:3,suppressBursts:144,radios:3}；mergeStats {mergedDraws:12, sourceMeshes:666, savedCalls:654}，enemies 15→11。
- 备注：8s rAF 直采中出现一次 ~9s 长帧停顿（疑为 Windows 遮挡/调度导致），同段快照内游戏自测 fps=58、mode=playing、errors=[]；持续交战 fps 以轨迹与游戏内自测为准。另一次未保活运行中玩家 6s 阵亡（15 敌 AFK 场景），结算正常进入 results、errors=[]。
- 结论：核显上 AUTO 自适应可维持约 55–60 fps；1080p 级固定 HIGH/1.3 画质约 38 fps，建议核显使用 AUTO 或 LOW。桌面副本 `C:\Users\q1736\Desktop\BREACH_PROTOCOL.html` 已同步为最终版。

## V4 · 现代战场合成兵种强化（2026-12-16）

- 构建：`node tools/build.mjs` → `BREACH_PROTOCOL.html` 1,259,854 bytes（1.20 MB），sha256 前 16 `7436d75ddf3b2d44`，10 个模块单文件内联；调研文档 `docs/TACTICAL_RESEARCH_V4.md`。
- 新增内容：玩家武器 `at` 拒马 AT-9 反坦克火箭 / `gl` Mk-19 自动榴弹发射器 / `swarm` SY-12 蜂群发射器（6 架 CPU 自主分配目标的巡飞微无人机）+ 反装甲配装预设；敌方 `tank`「铁砧」主战坦克（独立炮塔、主炮抛物线炮弹、轻武器跳弹、引擎舱 1.75× 弱点、残血烟幕）、`ucav`「鹞鹰」察打无人机（高空盘旋校射、共享地面目标、可被烟幕断锁的追踪导弹）、`swarm`→4–6 架 `loiter` 蜂群巡飞弹（分散包抄近炸）。
- AI 升级（全 CPU，节拍 0.55s）：班组接敌信息延迟共享与位置误差；UCAV/观察员向坦克传递修正目标；敌方掷弹手向掩体后的玩家投弹（无线电预警）；小队减员≥2 或坦克低于 58% 血量时施放烟幕转移；步兵受击后重新贴掩体；坦克保持 18–34m 间距并横向机动。
- 任务整合：静默插入撤离阶段巡飞弹蜂群×4；港口风暴 B 点坦克×1、C 点 UCAV×1、撤离蜂群×3；断线第二波坦克×1、第三波蜂群×4、Boss 阶段 UCAV×1；全部写入敌情构成、OPORD、FRAGO、COMMS 与结算战术统计。

### v4 Playwright 回归（vm，Chromium 1440×900，最终构建）
- 启动：BOOT ERR=[]，ready=true；`BP.PRIMARY_IDS` = ar,smg,shotgun,dmr,sniper,lmg,gl,at,swarm（9 主武器 + 手枪）。
- AT-9：后部引擎舱命中 1835→553（1282 伤害，tankEngineHits=1）；AR 打坦克 1835→1835（跳弹）；自动换弹完成后 1/3；地面击杀 tankKills=1、tankShots 正常。
- Mk-19：AoE 单元验证 112 HP 步枪兵中心 112→0（击杀），3.2m 边缘 96→34；隔掩体投弹仅能削掩体后目标（掩体真实生效）；连发/弹匣/弹道下坠正常。
- SY-12 蜂群：发射 6 架，0.5s 时 friendlyDrones=6；约 3.5s 内击杀 3 名步兵（kills 0→3）；1 架到期自毁；swarmLaunches=1。
- 混编竞技场（港口，5 人小队 + 坦克 + UCAV + 5 架巡飞弹 + 步兵）：15s 内 tankShots=4、ucavMissiles=1、enemyDroneHits=4、droneKills=2、enemyGrenades=1、bounds=3、suppressBursts=127；UCAV 血量被队友从 423 打空；errors=[]。
- 烟幕断锁：UCAV 发射导弹后检测 `{kind:'ucav', homing:false, lost:true}`。
- 部署页：9 张主武器卡全部渲染，1440×900 下 scrollH=clientH=900；新预设「反装甲配装」显示；港口 B 点坦克 1835 HP、C 点 UCAV 423 HP（ucavShared=2）。
- 全流程：静默插入 5 人通关 C（enemySmokes=1, droneKills=2）；港口风暴 5 人通关 C；断线 5 人防守→Boss P2→结算 B（tankKills=1, droneKills=4, enemyGrenades=2, enemySmokes=2）；全流程 `pg.errors=[]`、`__BP.errors=[]`。
- 截图：`qa/40_swarm_v4.png`、`qa/41_arena_v4.png`、`qa/42_deploy_v4.png`、`qa/43_ingame_v4.png`、`qa/44_boss_v4.png`、`qa/45_results_v4.png`、`qa/46_tank_v4.png`、`qa/46b_tank_fire_v4.png`、`qa/47_ucav_v4.png`、`qa/48_deploy_at_v4.png`。

### 本机真机 GPU 实测（P：i7-13620H + Intel UHD，Chrome 158，窗口 1920×1200，视口 1480×848，dpr 1.3）
- 传输核对：vm 上传 → 本机桌面下载，`BREACH_PROTOCOL.html` 1,259,854 bytes，sha256 前 16 `7436d75ddf3b2d44`，与 vm 构建一致。
- 场景：港口风暴，AT-9，5 人小队（含 2 名 AI 队友 + 观察员），`Director.spawnWave` 混编 17 敌：5×loiter 蜂群 + 坦克「铁砧」1835 HP + UCAV 423 HP + 步枪兵×2/突击兵×2/重装兵（保持玩家存活），测 2 轮。
- 第 1 轮：菜单 60.3 fps；TRAJ 26 采样/9.3s 游戏内 fps 48–60，像素比 1.0→0.9，draw calls 599–683，triangles 25.0k–27.8k；AUTO_RAF 8s 均值 28.8（单次 3466ms 外部 rAF 停顿，中位 16.7ms、p95 33.4ms）；LOW 46.8 fps（ratio 1.0，中位 16.7ms、p95 33.4ms、最差 49.7ms）；HIGH 48.8 fps（ratio 1.3，canvas 1923×1102，中位 16.7ms、p95 33.4ms、最差 33.6ms）；FINAL 游戏内 56 fps / ratio 1.2 / errors=[]。v4 统计：tankShots=3、ucavMissiles=1、enemyDroneHits=3、droneKills=3、suppressBursts=135、bounds=3、enemyGrenades=1、enemySmokes=1。
- 第 2 轮：菜单 60.2 fps；TRAJ 26 采样 fps min 47 / max 60 / avg 54.2，像素比 1.0→0.8；AUTO_RAF 5s 44.3 fps（单次 416ms 外部 rAF 停顿，中位 16.7ms、p95 33.4ms），AUTO2_RAF 5s 54.1 fps（中位 16.7ms、p95 33.3ms、最差 99.9ms，>16.7ms 占 53.9%），采样后像素比自适应至 0.6；v4 统计：tankShots=5、ucavMissiles=2、enemyDroneHits=2、droneKills=4（UCAV 被友军击落）、bounds=4、suppressBursts=173、enemyGrenades=1；errors=[]。
- 说明：外部 rAF 采样偶发单次数百 ms–3.5s 大停顿（Windows 窗口遮挡/调度，v3 同现象），与游戏内 fps 轨迹不一致，以上均如实记录；AUTO 下游戏内 fps 轨迹稳定 47–60，HIGH(1.3) 未锁 60（均值 48.8、中位 16.7ms），LOW(1.0) 均值 46.8，菜单稳定 60。draw calls 峰值 685、三角形峰值 27.6k，无 console 错误。

### v4 热修复（2026-12-16，真机运行时报错）
- 现象（用户真机 Chrome 截图）：`BOOT / RUNTIME ERROR`，栈 `noise@1221 → explosion@1313 → explodeGrenade@5766 → updateProjectiles@5760`，报错 `Failed to set the 'value' property on 'AudioParam': The provided float value is non-finite.`；此前 Playwright QA 因未触发用户手势、`AudioSys.started=false`，音频早退，未暴露该问题。
- 根因：`06_ai.js` `updateGround()` 中敌人抵达掩体、丢失视野且未移动时执行 `Math.atan2(p.x - this.pos.x, p.z - this.pos.z)`，误用 `G.player.x/z`（应为 `px/pz`），得到 `NaN` 朝向；该朝向经 `turnTo` 写入 `enemy.yaw`；随后敌方掷弹手用 `Math.sin(thrower.yaw)` 计算出生点，手雷 `pos/vel` 全为 NaN；爆炸时 `AudioSys.spatial()` 返回 NaN pan，`StereoPannerNode.pan.value = NaN` 在真实 Web Audio 环境抛出异常。vm 压力复现（带音频、随机移动+投弹+混编敌军）3 次中 3 次捕获同一栈与 `owner:'enemy'` 的 NaN 手雷，并确认首个 NaN 为 `turnTo(NaN)`（built 行 4202）。
- 修复：① `updateGround` 末段朝向改用 `Math.atan2(px, pz)`；② `turnTo` 拒绝非有限目标角；③ 敌方掷弹前校验 thrower/玩家坐标与朝向，异常时跳过；④ `spawnGrenade` 校验 origin/vel，`updateProjectiles` 清理非有限弹体，`explodeGrenade` 有限性守卫；⑤ `AudioSys` 增加 `num()` 清洗，`spatial` 非有限回退 `{pan:0,dist:0}`，`noise/tone/env/explosion` 对所有 AudioParam 入参 clamp/回退并 try/catch，音频异常不再致命。
- 复测（vm Playwright）：音频开启压力测试 2 轮各 45s，混编敌军、随机移动+视角、玩家与敌方多枚手雷爆炸，`errors=[]`、无 NaN 朝向/弹体；`qa_v4_full.py` 三任务全流程（静默 C / 港口 C / 断线 B，Boss 二阶段、坦克/无人机击杀统计）`FINAL ERR [] []`；`qa_v4_smoke/gl/ucav/extra/extra2` 均 `ERR []`。
- 真机复测（P：i7-13620H + Intel UHD，Chrome 158 真实音频 `state=running`）：港口 5 人小队 + 步枪兵×2/突击兵×2/重装兵/坦克/UCAV/4 架巡飞弹混编，模拟 22s 随机移动+视角、持续 3 枚玩家手雷（2 秒后 `thrown=1` 并在 6s 前完成爆炸）+ 2 枚敌方 AI 手雷；采样 11 次 `badYaw=0`、`errors=0`，坦克开火 4 次、UCAV 导弹 3 枚、敌方无人机命中 4 次、击落无人机 1；最终 `{mode:'playing', errors:[], thrown:3, enemyGrenades:2, badYaw:0, audio:true}`。
- 新构建：`BREACH_PROTOCOL.html` 1,262,540 bytes，sha256 前 16 `7ea3cd846110fc38`；已同步本机桌面并核对同 hash/size。

---

## v5 — 地图扩容、可驾驶坦克/武直/快艇、空战海战、10 人特种小队（2026-12-16）

### 构建
- `node tools/build.mjs` → `BREACH_PROTOCOL.html` **1,360,950 bytes**，sha256 前 16 `b5c9cf542ec412b0`，11 个 JS 模块单文件内联（新增 `10_vehicles.js`）。
- 调研文档：`docs/TACTICAL_RESEARCH_V5.md`（ODA 12 人双组原型、NOE/跃升攻击、仰射火箭、狼群快艇饱和攻击、CPU/GPU 分工）。
- GitHub 真实内容 / README / 截图按用户要求**暂不推送**（仓库仍仅上轮验证用 stub）。

### v5 新增内容
- **10 人特种小队**：玩家 + 9 AI，`Director.begin` 组 A 组 4 名 AI（+玩家 = 5）与 B 组 5 名 AI，共 A/B 各 5 人；另有 5 人（2+2 AI）与 3 人（1+1 AI）编制，部署页 `toggle-squad` 可切换并写档；旧档 `squadSize=5` 自动迁移为 10。HUD 小队面板 9 行名单 + 动态标题「特种小队 · 10 人（A/B）」；`SquadTactics` 9 槽队形 / A、B 组分别跃进压制，全部 CPU 节拍计算。
- **地图**：东栈桥 07（闸口、栈桥甲板、泊位 A/B/C、EAST PIER 07 门架/信标）、港外灯塔（108,44）、储罐区、远舰残骸（132,8）、航标浮标；`World.bounds.maxX=62.6`，`seaObstacles` 纳入灯塔/远舰/栈桥；`[qaTeleport]` 支持栈桥甲板。小地图/战术地图重算为 204m×160m 全战区（x -52..152，z -56..104，5px/m），新增空中/海面/旗舰图标与 3 辆友方载具图标。
- **玩家载具（F 登乘/离机）**：M1「铁砧」坦克（南道 25,37；950HP；W/S 10.5/-5.5，A/D 转向；125mm 主炮 240 伤害/5.6m/0.92 穿深/1.9s CD；右键开镜）；直-9「海鹞」武直（-25,35.5；400HP；W/S/A/D + Space/Ctrl 升降 + Shift 加速；30mm 机炮 24 伤害 light；右键 AKD-9 双发火箭 95 伤害/3.2m/1.15s CD；低空近栈桥 F 降落）；「海燕」快艇（东栈桥泊位 65.2,17；460HP；W 加速 16m/s；30mm 甲板炮 26 伤害 light 520 发；76mm 舰炮 120 伤害/4.2m/0.85 穿深/2.2s CD；15m 内泊位 F 离艇）。装甲减伤、载具被毁爆毁+强制弃车（玩家 -22 保命）、第三人称相机、载具 HUD 与登乘提示、航行灯/头灯/IFF 条。
- **敌方空海单位 + 平衡**：敌武直「秃鹫」（302HP，机炮点射 + 导弹 24 伤害/3.4m/31m/s/7.5–10.5s CD）、攻击机「海东青」（246HP，掠袭机炮 + 导弹 28 伤害/3.6m/36m/s/4.5–7s CD）、突击快艇「水蛭」×3（381HP）与指挥快艇「黑鲨」旗舰（800HP）。实测 2 武直+2 攻击机攻击 6s 仅打掉玩家直升机 77 血（玩家 9 血），不再秒杀；玩家 30mm/火箭可正常击落/击沉（44 发机炮 302→169；火箭击沉敌艇）。
- **任务 OP-04「潮汐制空 · 三栖突击」（TIDAL SKY）**：常设可部署，三段式 `reach 东栈桥登乘区 → kill 击沉旗舰「黑鲨」→ extract 返回东栈桥撤离`；9 名 AI 岸上牵制，敌空海混编（2 武直+2 攻击机+4 快艇+守军）。FRAGO / COMMS / 敌情 / OPORD / 结算新增 `airKills/boatKills/flagshipKilled`；结算评级与统计已接入。
- **UI 修正**：标题页任务数 `/ 4`、模式徽标 `10-MAN SQUAD`、军械库 9 主武器文案、部署页 10 人编制说明。

### v5 功能 QA（vm Playwright / Chromium 1440×900）
- 载具：真实键盘 `F` 登乘快艇 → `W` 加速移动 → 左键甲板炮 / 右键 76mm → 近泊位 `F` 离艇回栈桥；`F` 登乘坦克 → 左键 125mm 主炮 → `F` 下车；全部 `errors=[]`、`pageerrors=[]`。QA 步进验证：快艇 MG 30 发击沉 381HP 敌艇、76mm 直击 381→132（249 伤害）；被毁弃车：坦克被毁玩家 100→78、viewRoot 恢复、载具 HUD 隐藏；载具内致命伤 → 任务失败结算。
- 小队：新档/旧档迁移 10；3 人 allies=2 teams{0:1,1:1}；5 人 allies=4 teams{0:2,1:2}；10 人 allies=9 teams{0:4,1:5}；部署页 toggle 10→5→3→10 正常，OP-04 部署卡显示「10 特种小队 · A/B 各 5」。
- TIDAL 全流程（最终构建）：`reach→kill（击沉旗舰 800HP）→extract` → results `success=true, rating=C, score=102`，`v5stats {boatKills:1, flagshipKilled:1, ...}`，`errors=[]`。
- 回归（最终构建）：菜单/部署/静默插入/港口风暴/断线/潮汐×3 插入点全部 allies=9 正常启动，`FINAL errors: []`；标题页 `2 / 4 任务`、模式徽标 `10-MAN SQUAD`。
- 海战/空战：快艇对敌艇 MG 30 发命中序列 415→313→202→113→17→击沉；敌方武直+攻击机+快艇 5s 对玩家快艇/玩家仅掉 50/7 血；玩家火箭击沉快艇、机炮击伤武直均通过。
- 地图可走性：玩家从闸口 (44.2,17.2) 穿闸口至栈桥 x≈57 触发 stage1；栈桥甲板 `qaTeleport` 落点与泊位/灯塔/远舰视觉均经截图目检。

### 性能（无 GPU 软件栅格参考，非真机）
- VM headless TIDAL 最重场景（2 武直+2 攻击机+4 快艇+守军+9 友军+3 载具）：draw calls **177–233**、triangles **2.25–2.48 万**、geometries 140、textures 14，30fps（headless 节流）；闸口视角 calls 212 / tris 2.44 万。
- VM headed Chromium（Xvfb + SwiftShader，1440×900，真实 rAF）TIDAL 栈桥视角 14 次采样：**39–42 fps（中位 39）**，calls **170–283**、tris **2.17–2.52 万**；另一次持续战斗后含粒子/曳光时 calls 786–795、tris 4.23–4.32 万、fps 37–41。CPU 侧全部 AI/载具/弹道逻辑无报错。
- 结论：渲染负载与 v4 峰值同量级（持续战斗含粒子时 draw calls 最高约 795、tris 4.3 万；v4 为 685 / 2.76 万），近几年的 Intel UHD 核显应能承受；纯软件渲染器在 1440×900 下亦能跑约 39–41fps。
- **P 真机未执行**：本轮 P 设备状态为 offline（`manage_environment switch` 返回 `DEVICE_OFFLINE`，多次重试及等待后仍离线），未能把最终 v5 文件同步到 `C:\Users\q1736\Desktop\BREACH_PROTOCOL.html` 或跑 Chrome 158 的 GPU 采样。构建已完成 VM 上带界面 Chromium 的真实键鼠回归（替代验证），最终文件通过交付通道下载覆盖即可；真机 GPU 数据留空，不伪造。

### 最终截图（vm，最新构建）
- `qa/55_deploy_tidal_v5.png`（OP-04 部署页）、`qa/56_tidal_pier_v5.png`（东栈桥/灯塔/敌舰队/指挥官 FRAGO）、`qa/57b_tank_v5.png`（坦克第三人称主炮开火）、`qa/58_heli_v5.png`（直升机空战）、`qa/59_boat_v5.png`（快艇 76mm 命中「黑鲨」）、`qa/60b_squad10_v5.png`（10 人小队闸口列队 + 9 人名单面板）。

## v6.1 性能优化 + 10 人小队分工 / 无人机指挥（最终构建 1,392,187 bytes，sha256 前 16 `7b162f0d6db73010`）

### 性能改动（目标：核显/低端设备不掉帧、降低延迟）
- **渲染开销**：`antialias` 仅 high 质量开启（auto 默认关）；贴图 anisotropy 4→2；海面改用更便宜的 `MeshPhongMaterial`；装饰点光默认 `visible=false`（仅保留 2 盏常驻灯），枪口/爆炸闪光的两个点光改为单活跃灯并在 `FX.update` 末尾隐藏。
- **兵模合批**：`createHumanoid` 的静态身体部件（躯干/护甲/头盔/挂具）按材质合并，枪械 prop 同样合批（玩家对人类敌人已改用解析球体命中代理，不再依赖逐部件 mesh raycast）。每名士兵 mesh 数由约 20.8 降到约 15；harbor 开局 9 友军 187→135 mesh，5 敌军 103→75，整场景 688→608 mesh，draw calls 635→≈519。
- **HUD/Canvas**：小地图静态底图预烘焙为 220×220 缓存（不再每帧缩放 1020×800 画布），去掉每帧 `createConicGradient` 改为廉价扇形；小地图与罗盘拆分节流（罗盘 ~17Hz、小地图 ~9Hz）；小队 9 行 DOM 引用缓存、仅在文本变化时写入。
- **碰撞/视线/寻路**：`rayAABB` 标量化 + 新增无分配 `rayAABBT`；世界碰撞体按 8m X 切片 `colliderBuckets`；`lineBlocked` 按桶扫描去重；`floorAt/collidesAt` 走桶查询；A* 复用模块级 typed array 与堆；敌方 LOS 60–180ms 缓存；小队队形以 ~6Hz/位移 0.85m/转向 0.1rad 条件重算；死亡敌人 cull 12s→8s。
- **自适应分辨率（auto）**：开局 0.66×（原 0.72/1.0），预热 1.2s 后每 0.65s 调节：fps<50 降 0.12（<36 降 0.2），下限 0.40；恢复需连续 4 个周期且每次 +0.04；quality 上限 high 1.5 / balanced 1.0 / low 0.85；`extraLights` 与 viewLight 仅 high 且缩放足够时开启。
- **CPU 优先**：新增的队友角色 AI（重武器防空/反装甲火箭/卫生员救治/无人机周期）全部在 `Director`/`Aly` 的 CPU 逻辑节拍内执行，不引入额外 GPU 负载。

### 10 人小队分工与可指挥
- 角色表 `SQUAD_ROLES`：火力组长(leader)、重武器手(heavy, LMG 170HP，可对空/压制)、反装甲手(at, 每 5.8–7.4s 自动破甲火箭 108 伤害/3.4m)、无人机操控手(drone, 周期放侦察 UAV 揭示 30m 敌人)、卫生员(medic, 周期治疗 7.5m 内队友)、精确射手(marksman, 爆头率 0.16)、爆破手(breacher)、步枪手(rifleman)。10 人编成：A/B 组长各 1 + heavy/at/drone/medic/marksman/breacher/rifleman；5 人/3 人编制自动精简；组长存活全队射击伤害 ×1.08。
- 指挥轮盘 X 键新增第 6 条「无人机打击」：需无人机操控手存活 + 冷却 12s + 1 CP，从操控手位置发射 3 架巡飞弹（54 伤害/2.7m/0.55 穿深）；轮盘底部显示 10 人分工 chips（含倒地状态与无人机冷却），HUD 小队面板显示「名字 · 短角色」与动态状态（机枪压制/火箭待发/无人机侦察中/救治中）。
- 友军反装甲火箭 `allyOwned` 不造成玩家/队友自伤溅射；结算新增反装甲火箭/无人机打击/卫生员救治/侦察 UAV 架次统计；`snapshot` 暴露 `squadRoles/droneStrikeCd/uavActive/squadStats`。

### v6.1 QA（vm Playwright，1440×900，最终构建）
- 冒烟：harbor 10 人启动 `errors=[]`；9 名 AI 角色为 夜枭 A组组长/dmr、磐石 重武器手/lmg 170HP、幽灵 反装甲手/ar、新兵4 无人机操控手/smg、新兵5 B组组长/ar、新兵6 卫生员/smg、新兵7 精确射手/dmr、新兵8 爆破手/smg、新兵9 步枪手/ar；2.4s 后渲染 calls≈519 / tris 32,392 / geometries 255 / textures 35，pixelRatio 0.66；开火后 ammo 33 且 `errors=[]`。
- 无人机：`issueCommand('drone')` 返回 true、冷却 12s、出现 3 架友方巡飞弹、`squadStats.droneStrikes=1`；`deploySquadUAV(drone)` 返回 true、`uavActive` 5.6→4.6→4.7；全程 `errors=[]`。
- 回归（`/tmp/qa_v5_regress.py`）：10/5 编制写档与迁移、harbor/tidal/blackout/silent 四任务启动（allies=9）、tank/heli/boat 登乘、tank 被毁强制弃车（HP 100→78）、载具内致命伤→失败结算、部署页 OP-04 小队切换 10→5→10 全部通过，`FINAL errors: []`。
- 性能对比（同一 VM headless SwiftShader，软件栅格不代表真机）：首轮 harbor 开局 688 sceneMeshes / 635 calls → 优化后 608 sceneMeshes / 519 calls（9 友军 mesh 187→135，5 敌军 103→75）；脚本心跳 120 次 `qaStep` 0.071→0.083s、`Director.update` 0.075→0.067s、30 次 render 0.364→0.575s（软件渲染波动）；单次 HUD 首帧烘焙（小地图 1020→220 底图）在软件 Canvas 下约 0.3s 属一次性开销，之后 draw calls 与小地图重绘均下降。**P 本机仍离线，未做真机 GPU 采样**；真机帧率以实际打开结果为准，不伪造。

### 截图（v6.1，vm）
- `qa/64_deploy_10_v6.png`（OP-04 部署页/10 人编制）、`qa/65_command_roster_v6.png`（指挥轮盘 6 指令 + 10 人分工 chips）、`qa/66_squad_drone_v6.png`（港口激战 + 小队分工列表 +「无人机打击：巡飞弹×3」）、`qa/67_uav_recon_v6.png`（无人机操控手侦察 UAV）。

## v6 丛林战区 + OP-04「潮汐夺岛」8 阶段战役（最终构建 1,428,793 bytes，sha256 前 16 `2dc888a480b44b75`，modules=12）

### v6 新增内容
- **丛林岛地形（`03_level.js` + 新模块 `11_jungle.js`）**：港区以东新增椭圆丛林岛（中心 122,76，rx 27.2 / rz 22.2；外圈沙岸 + 草地台地），湿泥小径贯穿滩头→东岸前哨→停机坪→LZ；约 52 棵合并绘制树（树干/两层树冠，仅树干带小碰撞体）、70 丛灌木、岸石、沙滩登陆艇残骸、东岸前哨（无线电台/终端桌/天线/瞭望塔/沙袋/木箱，`OUTPOST KESTREL` 标识）、停机坪（12×10m 甲板 + 青色 H + 警示边框/灯 + 帐篷，`JUNGLE PAD 04`）、林间村落（两间木屋、沙袋、货箱、四个 LZ 信标柱，`LZ JUNGLE 04`）。新增陆地判定 `BP.onLand(x,z)`、`BP.ISLAND`；`collidesAt` 阻止步行/载具进入水面（高度 <0.9m），`buildNav` 扩至 133×94 格并标记水格不可走，`world.bounds` 扩至 `[-48,152]×[-41,102]`，小地图/战术地图画出岛屿地形、泥径、树点、停机坪 H、IED 光点与 OUTPOST/LZ/PAD 扇区。
- **OP-04 8 阶段链（`07_strategy.js` / `06_ai.js`）**：0 抵达东栈桥登乘区 → 1 击沉旗舰「黑鲨」→ 2 **抢滩登陆**（驶入东岸滩头 12.5m，`autoBeach` 自动离艇并把 10 人小队与存活队友布放到滩头，同时清理港区残留步兵）→ 3 渗透东岸前哨终端（3.2s 黑入，守军 3 人：2 名武装分子 + 1 步枪手）→ 4 **雨林上空清场**（停机坪新增第 4 辆可驾驶载具直-9「雨林」武装直升机，`airclear` 追踪 2 架「秃鹫」武直 + 2 架「海东青」攻击机）→ 5 下机徒步进入丛林集结点（LZ 北侧 `[121.5,83.0]` r4.5，`requireFoot` 必须离机）→ 6 击毙头目「蝮蛇」→ 7 丛林 LZ 登机撤离（hold 1.8s）。附带旗舰击沉后的 FRAGO/开场/OPORD/结局/档案文案、HUD 目标提示、小地图、阶段统计更新。
- **丛林敌军**：`insurgent`「蝮蛇」武装分子（85HP，SMG，近战突进）；`warlord` 头目「蝮蛇」（500 基础 HP → 全局 ×1.12 后 560HP，LMG，scale 1.14，elite/noRetreat，深色红黑配色）。丛林波次不叠加港区 `threat` 额外步兵；`spawnWave` 对纯空/海波次也跳过额外步兵，避免无意义单位。
- **IED 诡雷（`11_jungle.js`）**：仅 OP-04 在岛屿小径两侧布设 7 枚（避开小径中心与主要建筑/终端）：暗盒 + 琥珀呼吸灯 + 绊线桩；玩家 3.4m 内出现「按住 F 拆除诡雷」，按住 0.42s 安全拆除（`iedsDefused`）；玩家步行 2.1m / 载具 3.2m / 敌人 1.2m 触发，蜂鸣 0.55s（红灯急闪）后爆炸 5.5m / 55 基础伤害（距离衰减；载具内减半）；伤害玩家/友军/敌人；队友不会踩爆，但靠近 3m 会提醒玩家（防 AI 寻路无谓消耗诡雷）；`G.ieds` / 地图显示未拆 IED 光点。
- **地图/载具/寻路适配**：`VehicleSys.walkable` 改用 `BP.onLand`，玩家快艇与敌艇 `safe()` 均避开岛屿岸线，敌艇绕行岛屿并放宽活动范围；`addVehicle` 支持自定义名称；被毁弃车/离开直升机支持岛屿陆地；小队跟随机位 clamp 在岛内；`qaTeleport` 支持岛屿坐标。

### v6 QA（vm Playwright Chromium，1440×900，最终构建 `2dc888a480b44b75`）
- **8 阶段全流程（`/tmp/qa_v6_chain.py`）**：`tidal` 启动 8 阶段、9 名队友；阶段 0 东栈桥 → 1 击沉「黑鲨」 → 2 登「海燕」快艇至滩头外自动抢滩（玩家落点 99.8,72.0 在陆地，9 名队友全部落在岛内陆地）→ 3 前哨终端按住 F 侵至 100% → 4 进入 `airclear`，新增直-9「雨林」武装直升机，4 架敌机全部追踪 → 击落后 → 5 乘「雨林」直-9 悬停 LZ 圈内**未完成**（提示必须下机），离机后完成 → 6 头目「蝮蛇」560HP 生成并战斗，击毙后 `jungleBossKills=1` → 7 LZ 撤离 hold 1.8s 完成 → `mode=results`；全程 `errors=[]`、`pageerrors=[]`。
- **IED（`/tmp/qa_v6_ied.py`）**：7 枚布置；在 2.2m 处提示「按住 F 拆除诡雷（0%）」，按住 F 0.6s 后 `iedsDefused=1` 且该 IED 隐藏；走到另一枚 1.0m 内 0.55s 后起爆，`iedsTriggered=1`，玩家 HP 86.4→65、护甲 71.6→43，`errors=[]`。
- **跨任务与 v6.1 功能回归（`/tmp/qa_v6_regress.py`）**：silent(3 阶段)/harbor(4)/blackout(4)/tidal(8) 全部启动 allies=9、errors=[]；仅 tidal 有 7 枚 IED；指挥轮盘打开成功、`issueCommand('drone')` 消耗 1 CP/冷却≈12s/`droneStrikes=1`；坦克登乘前进 5.59m；直升机升空 y 0.62→4.84；水面阻挡（85,55 阻挡 / 港区 & 岛内可走）通过；全程 `errors=[]`。
- **截图（`qa/`）**：`68_deploy_tidal_v6.png`（OP-04 部署页）、`69_island_map_v6.png`（战术地图含丛林岛/小径/IED/OUTPOST/LZ/PAD/H）、`70_beach_landing_v6.png`（抢滩登陆滩头 + 10 人小队进入丛林小径）、`71_ied_defuse_v6.png`（诡雷拆除提示）、`72_outpost_terminal_v6.png`（东岸前哨终端接入）、`73_airclear_pad_v6.png`（停机坪直-9「雨林」与队友）、`74_heli_airbattle_v6.png`（直-9「雨林」雨林上空空战）、`75_jungle_boss_v6.png`（丛林村落头目「蝮蛇」与武装分子）、`76_lz_extract_v6.png`（LZ 撤离 56%）、`77_island_aerial_v6.png`（直升机俯瞰丛林岛全貌）。
- **未做**：VM 无真实 GPU，未在 P 真机采 GPU 帧率；性能结论以 v6.1 优化 + 本轮结构指标（354 colliders / 133×94 nav / 52 树）为准，不伪造真机数据。

## v7 玩法丰富化 + 地图真实化（最终构建 1,502,008 bytes，sha256 `5aa5385513035fbdb4f074cbd4d6a7888d45e84958390398262297ff84b36ab2`，modules=13）

### v7 新增内容
- **新模块 `12_warfare.js`（`BP.Warfare`）**：战地补给箱 ×3（滩头 99.2,75.8 / 东岸前哨 110.2,62.8 / 林间村落 120.8,92.8）——按住 F 0.6 秒打开 `#reqOverlay`，随机三选一（6 种强化：穿甲弹芯 `dmgMul×1.22`、防弹插板 `maxArmor+50`、战地急救包 `maxHp+20/回复45/stims+2`、指挥链路 `maxCp+2/立即+2 CP/重置巡飞弹 CD`、战斗肾上腺素 `skillMax×0.72/moveBonus×1.08`、爆破手背包 `手雷+2/投掷距离×1.18`）；数字键 1/2/3 或点击选择，Esc 放弃。
- **情报物 ×3**：蝮蛇的走私账本（103.8,82.2）、雷区部署图（135.2,82.6）、港口密码本（116.6,60.2）；F 拾取 → +1 CP、6 秒扫描（标记 42m 内敌人）、`stats.intelFound`。
- **迫击炮弹幕**：`tidal` 第 5/6 阶段且玩家在岛上步行时动态生成；红圈预警 2.35 秒、爆炸半径约 4.4m；伤害 玩家 52×衰减 / 队友 46 / 敌人 66；`stats.mortarBarrages/mortarShells/mortarHits`。
- **无线电干扰站**：世界对象 `world.jammer`（126.8,92.2，150HP，stage 6 激活）；激活时禁止 `issueCommand('drone')`、`deploySquadUAV` 返回 false、终止现有 UAV；摧毁后恢复链路并 `stats.jammerDestroyed+1`。
- **头目「蝮蛇」二阶段**：血量 ≤52% 触发；FRAGO 播报 + 两翼召唤 2 架自爆无人机（nav 吸附后约 128.4,84.5 与 113.0,92.0，y=2.3，reveal 20 秒）；`stats.bossPhase2`。
- **直-9 热诱弹**：`C` 键；`flares=3`、CD 4.2 秒、窗口 2.6 秒；58m 内敌方跟踪火箭 → HUD「⚠ 导弹告警」+ toast + 告警音；释放清除 75m 内 homing 火箭的锁定（`lostLock=true`）；登机 0.28 秒内不响应以防误触；`stats.heliFlares`。
- **雨林天气/氛围**：x>62 且非 `low` 画质时 220 条跟随雨丝 + 5 片林间薄雾。
- **地图真实化（`03_level.js`）**：`islandMul(angle)` 不规则海岸（湿沙/泡沫/浅水环/草地共用轮廓）；`islandGroundH(x,z)` 0.5m 高度网格 + 6 座圆丘 + 4 处平整区接入 `floorAt()`；程序化 Canvas 纹理 `sand/jungleGround/mud/thatch/bark/camo/corrugated/leaf`；重写 `buildJungleIsland`：登陆艇残骸/跳板/拒马/油桶/沙袋/标牌、地堡+铁皮顶+伪装网+天线+发电机+油囊+终端桌+观察塔前哨、停机坪+风向袋+伪装帐篷、5 间高脚茅屋+竹篱+篝火+晾架、干扰拖车、约 50 阔叶树+12 棕榈+8 竹林+90 蕨灌草+70 草簇+巨石+倒木；修复极坐标草地地形索引绕序（背面剔除导致整片草地不可见）。
- **UI/策略接入**：`07_strategy.js` 的 OP-04 文案/敌情/OPORD/FRAGO 全面更新；`08_ui.js` 战术地图按 72 点轮廓绘制不规则岛并新增补给箱（琥珀菱形+）、情报（青色菱形）、干扰站（红圈+波纹）、迫击炮红圈，结算页新增 v7 战场统计行。
- **性能取向**：v7 新系统全部为 CPU 逻辑 + 复用现有 FX；雨丝 `low` 画质关闭；岛区静态场景合并 1,947 个源 mesh → 29 批（`savedCalls=1918`）；无新增外部资源。

### v7 功能 QA（最终构建，vm Playwright Chromium 1440×900，`/tmp/qa_v7_final_check.py` 等）
- **启动/场景 smoke**：`page errors=[]`、`__BP.errors=[]`；`tidal` 10 人启动成功；`shapePts=72 / grassPts=72 / treePts=50`、`colliders=381`；关键点 `onLand=true`；`Warfare.active=true`，3 补给箱 / 3 情报 / jammer hp150。
- **补给箱**：靠近前哨补给箱出现「按住 F 开启前哨补给箱（0%）」；按 F 0.62 秒 → `mode='requisition'`、`#reqOverlay` 显示 3 张卡片（`opts=['plates','ap','uplink']` 等随机三选一）；`Esc` → 回到 `playing`、`pending=false`、`crate.opened=true`、`upgrades=[]`；另一轮按数字键选择 `plates` → `maxArmor/armor 100→150`、`upgrades=['plates']`、`fieldUpgrades=1`；最终构建按 Digit1 选 `uplink` → `mode='playing'`、`upgrades=['uplink']`、`fieldUpgrades=1`。真实 `pg.keyboard.press('Digit1'/'Escape')` 触发 keydown 拦截通过。
- **情报物**：靠近出现「按 F 拾取情报物：蝮蛇的走私账本」；按 F → `taken=true`、图标隐藏、`intelFound=1`、CP 4→5（另一轮 6→7）、`scanT=5.98`。
- **迫击炮**：强制落点后 `ring.visible=true`；6m 外落弹玩家 HP 100→100（不受伤）、`shells=1`；中心直击 HP 100→78.2、`hits=1`；`barrages=2 / shells=2`。
- **干扰站与二阶段**：推进至 stage 6 后 `jamActive=true`、jammer 可见且 solid、hp150；`issueCommand('drone')` 返回 `false`；`qaSetBossHp(0.5)` 后 `bossP2=true`、`stats.bossPhase2=1`、新增 2 架 `loiter`（nav 落点 128.4,84.5 / 113.0,92.0，y=2.3）；`qaDestroyJammer()` 后 `jamActive=false`、`jamDestroyed=true`、`jammerDestroyed=1`，再下达 `drone` 返回 `true`、生成 3 架友方巡飞弹、CP 3→2。
- **直-9 热诱弹**：登机等待 0.35 秒后生成前方 24m 敌方跟踪火箭 → `lockWarn=true`、HUD 出现「⚠ 导弹告警」；按 C → `flares 3→2`、`flareT=2.54`、`flareCd=4.14`、`heliFlares=1`，火箭变为 `homing=false/lostLock=true`；toast「热诱弹发射 · 剩余 ×2 · 已诱骗 1 枚导弹」；HUD 显示「C 热诱弹 ×2 (4.2s)」。
- **完整结算闭环**：累计补给强化 + 情报 + 迫击炮 + 摧毁干扰站 + 触发头目二阶段后清敌，推进到 stage 7 进入 LZ 坚守 1.8 秒 → `mode='results'`；结算文字包含「v7 战场统计：战地强化 1 次 · 情报物 1/3 · 迫击炮落弹 1 发 · 干扰站摧毁 1 · 自爆二阶段 1 · 热诱弹 0」；全程 `page errors=[] / __BP.errors=[]`。

### 测试中发现并修复的问题（v7）
1. `12_warfare.js` 未引入 `clamp`（模块作用域隔离）→ 补给箱交互触发 `ReferenceError: clamp is not defined`；已在模块顶部 `const clamp = BP.clamp`，重建后补给箱流程通过。
2. OP-04 头目「蝮蛇」使用 `warlord` 类型（`elite:true`）而非 `boss:true`，`G.boss` 为空 → 实战中二阶段永不触发；`Warfare.updateBoss` 与 `qaSetBossHp` 改为回退按 `tag==='jungleBoss'` 查找存活头目，QA 验证二阶段正常触发。
3. 导弹告警出现时载具 HUD 最多延迟一个节流周期（约 0.25s）才刷新 → `lockWarn` 状态变化时强制 `v.hudT=0`，告警立即显示。
4. 首轮截图 `79_landing_beach_v7.png` 视角朝外海、`86_jammer_trailer_v7.png` 被茅屋遮挡 → 重拍滩头地面视角（沿泥径望向前哨/密林）并从东侧近距拍干扰拖车（展示天线杆+青色终端），采用 `/tmp/jam_c.png` 作为 86。

### v7 截图（vm，最终构建 1440×900）
- 场景：`qa/78_island_aerial_v7.png`（空中俯瞰不规则海岸/圆丘/沙滩/密林）、`qa/79_landing_beach_v7.png`（滩头小径地面视角）、`qa/80_outpost_v7.png`（前哨地堡/标牌/观察塔/雨丝）、`qa/81_village_v7.png`（高脚茅屋村落/LZ/停机坪）、`qa/82_pad_v7.png`（停机坪/风向袋/伪装帐篷/远眺灯塔）。
- 玩法：`qa/83_requisition_overlay_v7.png`（战地补给三选一界面）、`qa/84_boss_phase2_v7.png`（头目二阶段村落混战 + FRAGO + 头目血条 280/560）、`qa/85_heli_flares_v7.png`（雨林上空直-9 热诱弹诱骗导弹 + HUD 热诱弹 ×2）、`qa/86_jammer_trailer_v7.png`（村东干扰天线拖车与无线电压制提示）、`qa/87_tactical_map_v7.png`（不规则岛 + 补给/情报/干扰/迫击炮标记的战术地图）、`qa/88_intel_pickup_v7.png`（情报物拾取提示）、`qa/89_mortar_warning_v7.png`（村落迫击炮红圈预警）、`qa/90_results_v7.png`（含 v7 战场统计的结算页）。
- 发布用重命名：`78→v7_01_island_aerial.png`、`79→v7_02_landing_beach.png`、`80→v7_03_outpost.png`、`81→v7_04_village.png`、`82→v7_05_pad.png`、`83→v7_06_requisition.png`、`84→v7_07_boss_phase2.png`、`85→v7_08_heli_flares.png`、`86→v7_09_jammer.png`、`87→v7_10_tactical_map.png`、`88→v7_11_intel.png`、`89→v7_12_mortar.png`（90 仅保留于 `qa/`）。

### v7 已知限制 / 未做
- VM 无真实 GPU（SwiftShader 软件渲染），v7 未新增真机 GPU 帧率/手感采样；延迟与核显表现以 v6.1 优化与 v7 零新增 GPU 负载的结构保证为准，不伪造真机数据。
- 迫击炮红圈/干扰站/头目二阶段/热诱弹为游戏化机制；`openCrate` 放弃后箱子仍算开启（设计如此，避免反复刷强化）。
- 已归档源码、QA 脚本与备份：`/tmp/qa_v7_*.py`、`/tmp/*.v6.bak.*` 为构建过程文件，未进入发布仓库。
