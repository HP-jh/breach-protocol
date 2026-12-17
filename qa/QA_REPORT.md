# BREACH PROTOCOL / 破阵协议 — v0.10.0 QA 实测记录

产物：`BREACH_PROTOCOL.html`，**1,746,326 bytes**，sha256 `d9067595ff7137a027ab28d19b0cc96975f3080f59062a45ee474bde3a018867`（单文件内联 14 个 JS 模块 + Three.js r158 + CSS + DOM）。
测试环境（云端，用户要求在云端测试）：Linux 容器，Chromium headless（SwiftShader 软件 WebGL，`--disable-gpu`），Playwright 1600×1000 主测，另做 1366×768 / 1920×1080 布局检查。目标机 i7-13620H 核显的真实帧率未在云端实测。

## 一、构建与离线

| 项目 | 结果 |
| --- | --- |
| 单文件构建 | `node tools/build.mjs` 成功，14 模块（新增 `13_command.js`），1,746,326 bytes，sha256 `d9067595…18867` |
| 启动加载 | 无头 Chromium 直接加载 `file://` 构建：启动 0 console error / 0 page error，`BP.VERSION = '0.10.0'`，`__BP.errors = []` |
| 零外部依赖 | 内置 Three.js r158，无外网资源请求；主菜单/行动中心 3D 全景与全部图片均为运行时生成或内联 |

## 二、v0.10.0 功能实测（脚本 `qa/v10_final_check.py`，输出 `qa/v10_final_qa.txt`）

| 项目 | 实测结果 |
| --- | --- |
| 主菜单指挥中心 | `.jt-menu` 正常渲染：3D 战区全景（Port Azure 港区/栈桥/灯塔/雨林岛，黄昏低雾航拍）、`#menuTheaterCanvas` 实时沙盘、6 张联合兵力卡、指挥链路、CIC 信息流、底部 `THEATER FEED` 滚动条；`viewport 1600×1000` 无溢出滚动 |
| 3D 背景修复 | 初版相机 `(74,29,104)` 贴近港区高层建筑导致画面被挡；改为 `(36,65,150)` 看向 `(78,1,34)`，降低菜单雾密度至 0.0026 并加 2 盏仅挂在 ambient 组的补光灯，实拍确认港区、快艇、栈桥、灯塔光束与雨林岛清晰可见 |
| 行动中心 HUB | 顶栏遥测条（制空 34% / 制海 29% / 陆控 21% / 战备 46% / ISR 36%）、3 张扇区卡（港区 28% / 外海航道 24% / 雨林岛 12%）、CIC 信息流卡、双联地图（任务路线 canvas + 战区沙盘 canvas 共 2 个）、战役进度链与自动指派卡均存在且可读 |
| HUB 页签兼容 | 依次切换 `armory`（3D 军械库）/ `barracks`（兵营）/ `intel`（情报室）/ `map`（战区指挥），4 个页签 0 报错；军械库 11 类主武器与 3D 预览正常 |
| 部署页 | `.deploy-shell.cinematic` 半透明实景背景；`.deploy-stepbar` 4 步流程条（情报接收→联合兵力编组→自动路线确认→进入战区）；自动路线、11 类主武器、岗位选择均正常 |
| 战场 HUD | 开局 `mode=playing`；HUD 显示 `.hud-c2` 罗盘遥测条（`C2 AEGIS-7 · 空优 34% · 制海 29% · 陆控 21% · 黄昏 · 能见度 400m`）与 `#hudCic` 两行 CIC 信息流；原有小队指挥卡、目标卡、血条、弹药、10 人名单正常 |
| 联合作战指挥台 | `qaOpenTactical()` → `mode=tactical`；`#tacCanvas` 1184×? 全屏地图 + 右侧 4 张火力卡 + 6 个命令按钮 + 9 名 AI 队友列表（加玩家共 10 人）；在 `tacCanvas` 中心 `(50%,50%)` 点击后 `target={x:50,z:23.9}`，证明屏幕→世界坐标换算正确；点击「压制」后 `G.command='suppress'` 且当前命令高亮 |
| 指挥台关闭与遮罩 | 点击「返回战斗」/ `Tab` 后 `mode=playing`；指挥台打开期间 `#radio` 设为 hidden，关闭后恢复；初版 1366×768 截图发现开局无线电浮层遮住指挥台标题，已修复并复测 |
| 联合作战火力 4 类 | 玩家 CP=20 时 `canCall('sat'/'arty'/'air'/'naval')` 全部 `{ok:true}`；`qaJointCall` 依次调用 4 类全部返回 `true`，CD 分别记为 `sat≈20s / arty≈30s / air≈42s / naval≈34s`，`cpSpent=8`、`jointFires=4` |
| 弹着与伤害结算 | 分步推进 `G.runTime` 后 `pending` 12 发→0，`stats.jointShells=12`（炮兵 5 + 舰炮 4 + 歼-20 3），`JointOps.zones` 冲击圈随时间清理；攻击目标为港区敌军集群时 `aliveEnemies` 由 9 降至 4，实拍可见 155mm 爆炸网格球与冲击环 |
| 电子干扰条件修复 | 初版用 `G.world.jammer.solid === false` 判断干扰，而干扰车默认 `solid=false`、`active=undefined`，导致未进入干扰阶段也拒绝卫星/歼-20；改为仅依据 `G.jammerActive || BP.Warfare.jamActive`，复测正常阶段 4 类均可呼叫 |
| 队员模式受令 | 部署页选择 02 重武器手（`[data-slot="2"]`）进入战场：`G.playerIsLeader=false`；指挥台右侧显示 `.tac-order-ro`「队长命令：集火【突击兵】 22s · 0%」；顶部说明自动改为「右侧实时显示 AI 队长下达给你的战术命令」；`X` 打开 `.order-shell` 受令面板（服从度 100、岗位技能、支援资产、9 名队友）正常 |
| 暂停与返回菜单 | `qaPause()` → 点击返回主菜单：`mode=menu`、`sceneKind=cinematic`、ambient 组重新可见，3D 背景与 CIC 信息流恢复，0 报错 |

## 三、布局回归（1366×768 / 1600×1000 / 1920×1080）

| 触达页面 | 1366×768 | 1600×1000 | 1920×1080 |
| --- | --- | --- | --- |
| 主菜单 | 隐藏指挥链路卡避免纵向溢出；标题 58px，右侧面板 520px，底部 ticker 不溢出 | 完整显示；左 600px + 右 585px，中缝露出港区与灯塔 | 内容居中留白，右侧 585px 面板不变形 |
| 行动中心 | `hub-main` 正常纵向滚动，双联地图高 126px | 双联地图高 152px，所有扇区卡/进度链可见 | 双联地图与战况卡完整，内容区可滚动至底部 |
| 部署页 | `.deploy-shell` 正常纵向滚动，4 步流程条不换行 | 完整一屏显示 | 内容居中，左右留白对称 |
| 联合作战指挥台 | 右侧栏 310px，地图 1000px；火力卡改用短名「炮兵营 / 舰炮支援 / 歼-20 空袭」后不再截断；编成列表可滚动 | 侧栏 338px，9 名队友列表一屏可见 | 侧栏 338px，地图 1526px，布局平衡 |
| 控制台错误 | 0 | 0 | 0 |

## 四、本轮发现并修复的问题

1. **菜单 3D 背景几乎全黑**：原相机位于港区建筑之间且雾密度 0.0095；调整相机为高空航拍、`activateAmbient` 时降低雾密度并挂载补光 Hemisphere/Directional 灯后，战区全景正常显示。
2. **电子干扰判定误伤**：`jammer.solid === false` 恒真；改按 `G.jammerActive / Warfare.jamActive` 判断，卫星与歼-20 在正常阶段可呼叫、干扰阶段才受限。
3. **音效调用对象错误**：`13_command.js` 中 `BP.AudioSys` 改为 `window.AudioSys`，联合火力呼叫/开火音效走真实音效系统（静默失败已消除）。
4. **指挥台与无线电浮层重叠**：`openTactical()` 增加隐藏 `#radio` 与清空 `#toast`，`closeTransient()` 原有逻辑恢复 `#radio`。
5. **火力卡名称截断**：联合作战指挥台卡片标题由全名改为短名（侦察卫星 / 炮兵营 / 歼-20 空袭 / 舰炮支援），全名仍保留在描述与提示中。
6. **队员模式文案错误**：指挥台顶部说明原先固定写「右侧可直接向小队下达战术命令」，现按 `G.playerIsLeader` 动态切换。
7. **qaJointCall 未同步 lastKind**：调试接口调用后卡片与目标圈仍显示上一次火力类型；现调用前同步 `BP.JointOps.lastKind`，使 QA 截图与状态一致。

## 五、v0.10.0 截图清单（1600×1000，最终构建或仅差无关文案的同一轮构建）

| 文件 | 内容 |
| --- | --- |
| `screenshots/v10_01_menu_command_center.png` | 主菜单「AEGIS-7 联合作战指挥中心」：3D 战区全景、实时沙盘、6 张联合兵力卡、指挥链路、THEATER FEED |
| `screenshots/v10_02_hub_theater.png` | 联合作战中心：遥测条、3 张战况扇区卡、CIC 信息流、双联地图、7 行动进度链 |
| `screenshots/v10_03_deploy_stepbar.png` | 部署页：四步流程条、战区实景背景、自动路线与 10 人岗位 |
| `screenshots/v10_04_combat_hud_c2.png` | 战斗 HUD：C2 罗盘遥测条、CIC 信息流、小队指挥卡与 10 人状态 |
| `screenshots/v10_05_tactical_console.png` | 联合作战指挥台：全屏战区地图、目标圈、4 张联合火力卡、6 个队命令、9 人编成 |
| `screenshots/v10_06_joint_strike_fx.png` | 155mm 炮兵营弹着：敌军集群爆炸、冲击环与 C2 HUD |
| `screenshots/v10_07_tactical_member_mode.png` | 队员模式指挥台：右侧 AI 队长命令卡与顶部动态说明 |
| `screenshots/v10_08_order_chain.png` | 队员受令面板：当前命令、指挥链、服从度、岗位技能与支援资产 |

> 另保留 `qa/v10_hub_armory.png`、`qa/v10_menu_1366.png`、`qa/v10_hub_1920.png`、`qa/v10_tac_1366.png` 等布局回归截图。

## 六、未验证 / 已知限制（如实记录）

- **i7-13620H 核显真机帧率未在云端验证**：云端仅 SwiftShader 软件渲染（本轮 headless 下游戏时间推进约 0.15× 实时）。v0.10 新增逻辑全部挂在 CPU 侧且菜单沙盘 0.11s 节流、环境全景仅 9 个动态对象，不新增后处理与动态阴影；真实帧率与延迟需在 P 本机 Chrome 验收。
- **指针锁定与真实键鼠连招**未在 headless 中做完整人工操作；本机验收时复核 `Tab`/`X`/`7–0` 快捷键、鼠标锁定与点击地图手感。
- **音频**只验证了调用路径（`window.AudioSys.radio/ui/explosion/spatial`），未做人工听感验收。
- **主菜单 3D 背景在无头 SwiftShader 中较暗**，系确保文字对比度而加的深色渐晕；真机 GPU 亮度/抗锯齿可能更清晰。若需更明亮，可下调 `.jt-menu` 覆盖层透明度或提高补光强度。
- 旧版 v0.9.0 详细 QA 记录归档在 `qa/QA_REPORT_v0.9.md`。