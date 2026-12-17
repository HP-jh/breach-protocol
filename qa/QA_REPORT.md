# BREACH PROTOCOL / 破阵协议 — v8 QA 实测记录

产物：`BREACH_PROTOCOL.html`，**1,588,416 bytes**，sha256 `1e0e938ae280146408cc5179fe3af3fefeaa40b1557559cb0fecb5b7b6abf9e6`（单文件内联 13 个 JS 模块 + Three.js r158 + CSS + DOM）。
测试环境（云端，非目标真机）：Linux 容器，Chromium headless（SwiftShader 软件 WebGL，`--disable-gpu`），Playwright 1440×900 / 1600×1000。目标机 i7-13620H 核显的真实帧率未在云端实测。

## 一、离线与构建

| 项目 | 结果 |
| --- | --- |
| 单文件构建 | `node tools/build.mjs` 成功，13 模块，1,588,416 bytes，sha256 `1e0e938a…6abf9e6` |
| 离线加载 | `context.set_offline(true)` 后刷新：`mode=menu`、`ready=true`、missions=6、`__BP.errors=[]`、外部请求 0、page errors=0 |
| 模块语法 | 修改模块逐个 `node --check` 通过 |

## 二、v8 功能实测

| 项目 | 实测结果 |
| --- | --- |
| 6 张任务 | `BP.MISSIONS` 返回 silent / harbor / blackout / tidal / tempest / fortress；OP-05、OP-06 `req=null` 常设可部署 |
| 行动中心 6 张卡可见性 | 1600×1000：6 张卡全部渲染，最后一张 bottom=893，`hub-main` 滚动差 0；1440×900：通过紧凑媒体查询，最后一张 bottom=772，滚动差 0 |
| 情报室 | 左侧 6 个任务按钮，正文包含「铁幕风暴」「赤潮要塞」 |
| 6 任务 × 3 插入点 | 18 组 `qaStart` 全部 `ok=true`，玩家 HP=100，无错误；tempest/fortress 主题分别为 `storm`/`dusk`，其余 `night` |
| OP-06 插入点落点与移动 | 西岸滩头 (98.6,74.2)、雨林停机坪 (126.5,78.5)、林间 LZ (118.8,80.4) 均不压碰撞体；按住 W 1 秒分别位移 4.9 / 5.1 / 5.1 m；LZ 地形高度 0.25 m 起跳后随坡降至 0 |
| 10 个岗位 | slot 0~9 全部可生成：allies=9，slot0 `isLeader=true` 且无 `aiLeader`，slot1~9 `aiLeader` 为「队长 · 顾锋」；重武器手 maxArmor=120、卫生员 stims=3、反装甲手/爆破手 grenades 3/4 |
| 岗位技能 Z | 10 个岗位按 Z 均进入冷却（19.9~23.9s）；重武器手 `braceT≈5.9` 且 `recoilHeat=0` |
| 队长指挥 | 玩家 slot0 `issueCommand('advance')` 返回 true，`G.command='advance'`，`stats.ordersIssued=1` |
| 非队长下令被拒 | 玩家 slot8 `issueCommand('advance')` 返回 false，toast「你是小队队员 · 接受队长指挥…」，`ordersIssued` 不增加 |
| AI 队长下令 | 玩家 slot5（卫生员）进入 tempest：自动生成 `move` 命令「随队推进至【风暴夜集结：抵达东栈】」，22s 倒计时，HUD 左上角显示命令/进度/服从度 100/岗位提示 |
| 命令完成结算 | 将玩家移动到目标点后 0.5s 内 `active=false`，`ordersCompleted 0→1`，CP 4→5，`orderNextT=8.3s` |
| 受令面板 / 指挥轮 | 非队长 `BP.openCommandWheel()` 打开 `.ord-wrap` 受令面板（指挥链 OVERSEER→队长→你、服从度条、Z 提示）；队长打开 6 个 `.wheel-btn`（推进/固守/集火/压制/撤退/无人机打击，CP 4/6） |
| 后坐力（AR 连射） | 射击 1.2s：recoilHeat 0→5.1、pitch 0→0.233 rad、spread 0.94°→2.4°、共 10 发；停火 1s 后 heat 0.9、pitch 0.091、spread 1.65°、recoilDebt 归零；首发 DP 乘 1.16 |
| 蜂群角色分工 | tempest spawnWave swarm count=8：role 依次为 lead / decoy / strike×4 / flankL / flankR；初始阶段 paint / feint / muster；1.2s 后 lead 升到 y=8.5，decoy 进入 feint，strike 错时转 attack；3.2s 后 flank 仍在外围待机抛射；群体产生组记录 `swarmGroups.length=1`，`swarmWaves=1`、`swarmCoordinated=1` |
| 蜂群受击规避 | 测试中 strike 在 0.62s 内出现 `phase=evade`（被友军命中触发侧向抖振） |
| 蜂群受击与波次 | spawnWave 单群 n clamp 3..10；island/harbor 边界各自 clamp；OP-05/06 波次含 5/6 与两波 4+5、单群 10 架 |
| 阶段推进 | tempest：reach→defend→kill(flagship)→airclear→kill(boss)→extract→results 无异常；fortress：reach→hack→defend→airclear→kill(boss)→extract→results 无异常 |
| 主题 | `BP.applyMissionTheme` 存在；storm 下 `world.theme='storm'` 且闪电参数生效；dusk 下 `world.theme='dusk'`；切回 harbor 恢复 `night` |
| 场景加密 | 港区/丛林新增道具加入碰撞体并在 `mergeStaticWorld` 前静态合并；渲染无 page error |
| 小队规模兼容 | squadSize=5（4 队友）与 3（2 队友）在非队长 slot5 下都能生成 AI 队长并发出 `move` 命令，HUD 正常 |
| 截图 | `qa/v8_01…v8_11_*.png` 共 11 张，全部由最终构建生成，并复制到 `screenshots/` |
| Console 错误 | 全流程 page errors=0，`__BP.errors=[]` |

## 三、本轮发现并修复的问题

1. **玩家之前只看到 4 张海岛地图**：桌面旧文件是 v6（只有 OP-01~04）。v8 新增 OP-05「铁幕风暴」、OP-06「赤潮要塞」共 6 张，`req=null` 直接可玩；同步到本机桌面后用最终 hash 核验。
2. **行动中心第 6 张任务卡在 1000px 高度被裁掉**：增加 `max-height:1060px` 与 `max-height:940px` 的紧凑布局（缩略图/字号/行数/间距），900px 视口下 6 张卡也全部在屏内。
3. **OP-06 西岸滩头插入点压在旧沙袋碰撞体上**：原坐标 (101.0,71.5) 被 v6 沙袋 collider（top=0.9，x 100.5~102.7）占住，玩家 1 秒无法移动；改为 (98.6,74.2)，重测位移 4.9m。林间 LZ 从 (120.8,82.6) 调整到 (118.8,80.4) 并重测位移 5.1m。
4. **岛屿出生高度**：新增 `BP.spawnFloorAt(x,z)`，岛屿坐标优先取 `islandGroundH` 地形高度，避免玩家/队友/敌人在丘陵地形上出生在地表以下；玩家、Ally、Enemy、landOnBeach、defend 环形站位、revive 均已接入。LZ 测试 `p0.y=0.25` 与 `gh=0.25` 一致。
5. **队长下令不计数**：`Director.issueCommand` 的常规 5 条指令与无人机打击分支都补记 `stats.ordersIssued`/`orderStats.issued`。
6. **武器控制条未适配新后坐力单位**：v8 后坐力改 rad/shot 后原 `pitch*155` 会让 AR 控制条掉到 8%；改为 `pitch*6.2+yaw*3.8+...`，AR 控制约 81%。

## 四、未验证 / 已知限制（如实记录）

- **i7-13620H Intel 核显 1080p 实际帧率未在目标真机验证**。云端只有 SwiftShader 软件渲染；v8 无头环境观察到的 `renderer.info.render.calls` 约 281~350（港区）/ 495（丛林岛，含 10 人+载具+残骸），三角形约 70k；新静态道具全部在 `mergeStaticWorld` 前加入，不新增动态灯，主题/闪电只改既有 uniform/光强。真实帧率与延迟需在 Windows 本机 Chrome 中确认。
- 指针锁定、真实鼠标 input、键盘长按在 headless 中用 `__BP.qa*` 驱动验证；真实桌面 Chrome 的 pointer lock 时序建议本机再走一遍。
- 音频仅验证 `AudioSys` 代码路径未人工听感验收。
- 新蜂群的 `evade`/多轴路径在 3~6 秒观测窗内验证了角色阶段切换与规避触发，未做长时间（60s+）统计平衡测试。
- 截图分辨率 1600×1000（软件渲染），与目标 1920×1080 真机画面在抗锯齿/帧率上可能不同。
