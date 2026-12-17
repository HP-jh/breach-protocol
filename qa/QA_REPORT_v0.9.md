# BREACH PROTOCOL / 破阵协议 — v0.9.0 QA 实测记录

产物：`BREACH_PROTOCOL.html`，**1,668,841 bytes**，sha256 `00215faef258be5fda60d4cf86c0553716390e8977c4aebe0ff0a68cd188be92`（单文件内联 13 个 JS 模块 + Three.js r158 + CSS + DOM）。
测试环境（云端，用户要求本轮在云端测试）：Linux 容器，Chromium headless（SwiftShader 软件 WebGL，`--disable-gpu`），Playwright 1600×1000。目标机 i7-13620H 核显的真实帧率未在云端实测。

## 一、离线与构建

| 项目 | 结果 |
| --- | --- |
| 单文件构建 | `node tools/build.mjs` 成功，13 模块，1,668,841 bytes，sha256 `00215fae…188be92` |
| 启动加载 | 无头 Chromium 直接加载 `file://` 构建：启动零 console error / page error，`BP.VERSION = '0.9.0'`，`__BP.errors = []` |
| 模块语法 | 修改模块逐个 `node --check` 通过 |
| 零外部依赖 | 内置 Three.js r158，无外网资源请求 |

## 二、v0.9.0 功能实测

| 项目 | 实测结果 |
| --- | --- |
| 武器系统 | `BP.PRIMARY_IDS` 共 11 项（ar / smg / shotgun / dmr / sniper / lmg / gl / at / swarm / bullpup / amr）；军械库展示 QBZ-191「龙骧」与 QBU-10「穿云」3D 模型；`setPrimary('bullpup'/'amr')` 可用 |
| 战役导演 | 新档 `getCampaignState()`：`nextMissionId='silent'`、stage 0「新兵」、`autoDirector` 自动插入路线 0；`hubMission` 强制由导演决定，`.mission-card` 为不可点自动卡 |
| 线性推进与难度 | 依次通关 `silent→harbor→blackout→tidal→tempest→fortress→skies`：难度标签 新兵→标准→老兵→精英→极限；每步 `autoDirector` 给出自动插入；低评分（D）触发低风险路线 idx2，`skies` 终局首次自动选择 AEGIS 空军基地 idx0 |
| 自动指派理由 | 结算页显示下一行动「苍穹断链 // BROKEN SKY」、下一档难度、自动路线与理由「终局首战 · 自动选择 AEGIS 空军基地，直接登歼-20」；继续按钮进入部署页时显示单个不可选 `.ins-card.active`（AUTO · J-20 AIRBASE） |
| 全部通关后 | `getNextMissionId()='patrol'`、`allMainCleared=true`，可进入开放战区 |
| OP-07 六阶段 | reach → airclear（4 架 F-35A）→ kill `skyRadar` → capture E2（须离机站圈）→ kill `skyWarlord` → extract，全流程走到 results 页；玩家若仍在歼-20 机内 capture 不推进（符合设计） |
| 歼-20 起飞与机动 | `qaBoardType('jet')` 进入歼-20：加力速度 ~95–98 m/s、高度 18–21m；航向/俯仰/滚转/追赶相机正常 |
| 歼-20 武器 | 30mm 机炮连射 0.25s：ammo 480→476，生成 light 弹道；PL-15 6 发、PL-10 4 发、flares 8；PL-15 在 58m 对 F-35A 13 步（0.52s）一击击落（`stats.playerJetKills=1`） |
| 歼-20 干扰弹 | C 键：flares 8→7、`flareT≈2.48`，释放视觉闪光并打断导弹锁定 |
| 歼-20 降落离机 | 在 AEGIS 基地上空按 F 成功降落离机，歼-20 归位 (-26, 0, -33.5) |
| 敌方 F-35A 干扰弹 | open world 86m 发射 PL-15：`enemyFlares=1`、目标 `flareT=2.2`、玩家导弹 `homing=false,lostLock=true`，toast「F-35A「魅影」长机释放干扰弹！导弹已丢失锁定 — 切 Q PL-10 或机炮追尾」 |
| 7 个固定基地 | `G.world.bases` 含 F1–F4、E1–E3；F1–F4 为友军、E1–E3 为敌军；战术地图与小地图绘制基地菱形与编号 |
| 友方基地补给 | 站入 F1 圈触发 `baseResupplies=1`，banner「F1 · 苍鹭前进基地 友军基地 · 自动补给 / 装甲与载具维修中」 |
| 敌方据点占领 | 传送至 E1 清敌后站圈：2.6s 时 banner「据点占领中 2.6 / 4.0s (66%)」；满 5.2s 后 `ownerOf('enemy_cmd')='friendly'`、`capturedBases={enemy_cmd:true}`、`stats.captures=1`、CP+1；暂停退出回 hub 后仍保留 `capturedCount=1` |
| 开放战区巡逻 | `BP.launchPatrol(0)` 进入 playing：stage `stay`、`openWorld true`、初始 9 敌；17s 后刷出巡逻队（修复 `rand` 未定义后实测 UCAV 生成），场上有 6 敌以下会补刷；权重覆盖步兵班 / 坦克 / UCAV / 快艇 |
| 10 人小队与指挥 | 延续 v8：10 岗位均可生成，真实后坐力、队长指挥 / 队员受令与 AI 分工全部保留，无回归 |
| 性能（无头软件渲染） | `qaStep(2.0)` 约 121ms（≈60ms/模拟秒），无长卡顿与报错；基地静态模型走合并批次 |
| 截图 | `screenshots/v9_01 … v9_13`（同时复制到 `qa/`）共 13 张，1600×1000 |

## 三、本轮发现并修复的问题

1. **开放战区巡逻刷怪抛出 `rand is not defined`**：`12_warfare.js` 中直接调用 `rand`，修正为 `BP.rand`，重测 17s 后正常生成巡逻队。
2. **开放战区刷怪过慢且步兵权重不足**：原 22s 间隔只刷 1 个高威胁单位；改为 17s 间隔、场上 <6 敌时双刷，并调整为以 2–3 人步兵班为主、坦克/UCAV/快艇混编的权重表。
3. **OP-07 空战阶段交互与 HUD 识别**：`airclear` 支持 `st.fighter` 在停机坪生成歼-20；HUD 与提示动态识别歼-20 武器状态；玩家导弹命中空中目标判定半径在 homing 时扩大到 5.2m。
4. **PL-15 无法稳定击落 F-35**：导弹制导改为远距预测提前量 + 近距纯追踪，对空倍率 PL-15 ×4.2 / PL-10 ×2.5；调参后 PL-15 对 415 HP 级 F-35A 可一击击落（含破片擦伤场景），PL-10 2 发击落。
5. **敌方干扰弹触发门槛**：F-35 仅在 70m<d<95m 且导弹锁定自己时释放干扰（9.5s CD、2.3s 窗口），70m 内不可逃逸区不反应；增强干扰弹视觉（闪光 + 冲击环 + 火花），避免在 86m 外看不出释放。
6. **行动中心进度链行内元素重叠**：进度链行改为内联三列 `grid-template-columns:48px 104px minmax(0,1fr)`，7 主线 + OPEN 行在 1600×1000 下无重叠。
7. **结算页 Playwright 点击稳定性**：`results-continue` 通过 `elementFromPoint` 命中且 `button.click()` 生效，计算样式可见可点；Playwright locator 的 stable 检查在这枚按钮上超时，记录为自动化工具现象，真机点击在 P 本机验收时复核。
8. **QA 截图中的击杀栏污染**：重拍敌机干扰弹截图时移除测试用 `qaKillAll` 步骤，击杀栏不再出现 QA 击杀记录。

## 四、截图清单（1600×1000，均在最终或同轮构建拍摄）

| 文件 | 内容 |
| --- | --- |
| `v9_01_hub_director.png` | 行动中心战役导演自动指派（5 任务已通关后自动指向 OP-06，进度链与评级） |
| `v9_02_deploy_auto_route.png` | OP-07 部署页：自动路线 AEGIS 空军基地、11 类主武器 |
| `v9_03_armory_11_weapons.png` | 军械库 QBU-10「穿云」3D 模型与 11 主武器卡 |
| `v9_04_fob_heron_dusk.png` | 黄昏 F1 苍鹭前进基地、旗杆/掩体/补给环与基地状态栏 |
| `v9_05_aegis_airbase_j20.png` | F4 AEGIS 空军基地停机坪歼-20、旗杆、10 人小队 |
| `v9_06_j20_lock_formation.png` | OP-07 黄昏歼-20 追赶视角：F-35 编队、HUD 锁定长机、PL-15/PL-10/干扰弹 |
| `v9_07_j20_pl15_launch.png` | 歼-20 发射 PL-15 瞬间 |
| `v9_08_j20_airkill.png` | PL-15 击落 F-35A 爆炸火球、击落提示与击杀栏 |
| `v9_09_j20_enemy_flares.png` | 开放战区 F-35A 释放干扰弹、导弹丢失锁定提示（最终构建重拍） |
| `v9_10_enemy_radar_base_e2.png` | 敌方 E2 北港雷达基地红旗、守军、红圈状态栏 |
| `v9_11_openworld_capture_progress.png` | 开放战区 E1 占领中 66% 状态栏 |
| `v9_12_tactical_map_bases.png` | 战术地图：7 个基地 F1–F4 / E1–E3、目标环与友军标记 |
| `v9_13_results_auto_next_op07.png` | OP-06 结算页：S 661、自动下一战「苍穹断链 // BROKEN SKY」与 AEGIS 理由 |

> 说明：`v9_09` 使用最终构建（含干扰弹视觉增强）重拍；`v9_01–08、v9_10–13` 拍摄于同轮功能已冻结的测试构建，与最终构建仅差敌机干扰弹视觉特效参数（`06_ai.js` 中 `FX.flash/shockwave/sparkBurst` 参数），UI、数值与流程一致。

## 五、未验证 / 已知限制（如实记录）

- **i7-13620H Intel 核显 1080p 实际帧率未在云端验证**。云端只有 SwiftShader 软件渲染；本轮新增的基地、巡逻、F-35、歼-20 逻辑均在 CPU 侧节流/分桶执行，静态模型进入合批，不新增动态灯光；真实帧率与延迟需在 Windows 本机 Chrome 中确认。
- 指针锁定、真实鼠标 input 与键盘长按在 headless 中用 `__BP.qa*` 驱动验证；真实桌面 Chrome 的 pointer lock 时序在本机验收中复核。
- 音频仅验证 `AudioSys` 代码路径未人工听感验收。
- 开放战区巡逻与据点占领做了 20–40 秒级观测与多轮刷怪验证，未做 10 分钟以上长时平衡统计。
- 截图分辨率 1600×1000（软件渲染），与目标 1920×1080 真机画面在抗锯齿/帧率上可能不同。