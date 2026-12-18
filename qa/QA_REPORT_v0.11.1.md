# BREACH PROTOCOL v0.11.1 — 实战热修复 QA 报告

- **Build**: `node tools/build.mjs` → `BREACH_PROTOCOL.html`（15 modules）
- **Version**: `0.11.1`
- **Artifact**: 1,811,466 bytes；sha256 `957b3af30fafe07f3ec361af7f5457afbd087dc5221a94ce1638413613a03faf`
- **Environment**: 云端 Linux + Playwright headless Chromium（`html/scripts/shot.py`），1440×900
- **Result**: **PASS — 0 console errors, 0 `window.__BP.errors`**

## 本轮新增验证

| # | 检查项 | 结果 |
| --- | --- | --- |
| 1 | 全任务插入点可移动性（7 个战役任务 × 3 个插入点 = 21 个） | 21/21 `free:true`，0 个出生点被掩体卡死（修复前 OP-03 三个插入点全部 `moves 0/0/0/0`） |
| 2 | OP-01 静默插入自动实战（真实输入通道） | 胜利，评级 A，235 分，36.1s，9 击杀，命中 43.6%，承伤 22，队友倒地 0，3/3 目标 |
| 3 | OP-02 港口风暴自动实战（接续 OP-01 进度） | 胜利，评级 S，429 分，85.3s，21 击杀，命中 36.3%，承伤 163，队友倒地 0，4/4 目标；主战坦克被反装甲火箭与无人机打击摧毁 |
| 4 | OP-03 断线修复前 | 三个插入点全部完全无法移动（Player 与 lowcover 碰撞体中心重叠）；修复前 3 次尝试仅 1 胜（1 次撤离段阵亡、1 次 BOSS 段阵亡，均为残敌堆叠） |
| 5 | OP-03 断线修复后（最终构建连续 2 局） | 胜利 ×2：S 466 / 60.4s / 23 击杀 / 承伤 321；S 470 / 60.6s / 23 击杀 / 承伤 204；均 4/4 目标、1 BOSS 击杀、队友倒地 0 |
| 6 | 最终构建菜单 | `VERSION=0.11.1`，`__BP.errors=0` |
| 7 | 本机 P 同步 | `C:\Users\q1736\Desktop\BREACH_PROTOCOL.html` = 1,811,466 bytes，sha256 与构建一致；旧 v0.11.0 备份为 `BREACH_PROTOCOL_v11.0_backup.html` |

## 修复内容

1. `src/js/07_strategy.js`：`INS_SOUTH` 三个出生点重设为无碰撞安全坐标——`cmd_north (22,18.5)`、`yard_west (-13,23.8)`、`cmd_east (44,22)`。
2. `src/js/05_player.js`：`Player.spawn()` 增加出生点碰撞兜底；若出生点与实心掩体重叠，自动挪到 `BP.navNearestFree` 最近可通行格，防止同类问题复发。
3. `src/js/06_ai.js`：`Director.advanceStage()` 在 `defend` / `boss` 阶段结束后清退存活残敌（不计击杀），避免残血坦克与护卫无人机叠入下一阶段；并播报“残敌脱离接触/护卫单位脱离”的无线电与提示。
4. 版本号：`src/js/00_core.js` → `0.11.1`，`src/js/13_command.js` 网格标注 → `v0.11.1`。

## 自动实战口径（不伪造）

- 脚本：`qa/autoplay_v11.py`；逐 0.1s 通过 `__BP.qaStep(0.1)` 推进真实游戏循环（30Hz 等价的 Player / Director / AI / 任务逻辑），通过 `qaKey` / `qaLook` / `qaFire` / `qaAds` 执行移动、转向、开火、换弹（R）、刺激剂（H）、干员技能（E）；队长指令通过正常处理函数 `Director.issueCommand('focus' | 'drone')` 与 `Director.useCombo('blitz')` 下达，与指挥轮盘按钮调用同一逻辑。
- 未修改 `G.stats`、敌人生命、阶段进度或胜负结果；路线使用游戏内 `navFindPath`，视野使用游戏内 `lineBlocked`，目标选择为脚本策略。
- 唯一高于真人的部分是程序化即时瞄准与 360° 态势感知，因此结论是“**游戏可以通关，且修复后 OP-03 稳定可通关**”，不代表普通玩家无需使用指令与掩体。
- 原始日志与结果：`qa/op01_run.log` / `op01_result.json`、`qa/op02_run.log` / `op02_result.json`、`qa/op03_v111d_run.log`、`qa/op03_v111e_run.log`、`qa/insertion_check_v111.log`；截图：`screenshots/op01_end.png`、`op02_end.png`、`op03_v111e_end.png`、`op03_v111e_stage3.png`、`op03_v111e_stage0..2.png`。