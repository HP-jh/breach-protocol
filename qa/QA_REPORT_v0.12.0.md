# BREACH PROTOCOL v0.12.0 — 战场抉择 / 伤情 / 人类级自动对局 QA 报告

- **Build**: `node tools/build.mjs` → `BREACH_PROTOCOL.html`（16 modules）
- **Version**: `0.12.0`
- **Artifact**: 1,851,413 bytes；sha256 `2fc30e820c78f3e2fb4652fc96bac3621592f09998c40da942fb87f4b72f4236`
- **Environment**: 云端 Linux + Playwright headless Chromium（`html/scripts/shot.py`），1440×900 / 1600×900
- **Result**: **PASS — 0 console errors，0 `window.__BP.errors`**

## 功能验证（逐项实际调用，不靠读代码推断）

| # | 检查项 | 结果 |
| --- | --- | --- |
| 1 | 启动与版本 | `BP.VERSION = 0.12.0`，`__BP.errors = 0`，16 模块全部执行 |
| 2 | 难度档默认值 | `G.difficulty = 'recruit'`；`G.mods` 实际叠乘 `enemyDmgMul .72 / enemySpreadMul 1.4204 / enemyViewMul .792 / enemyHpMul .94 / playerArmorBonus 25 / playerStimBonus 1 / enemyReactAdd .32` |
| 3 | 卧倒 | `KeyB` 后 `player.prone = true`、`eyeHeight = 0.40`；再按 `KeyB` 起身恢复 `prone=false / crouched=false`；起身有 0.35s 过渡与空间检查 |
| 4 | 伤情分级 | HP 65 → `injury 1 / 移速 .92`；HP 38 → `1`；HP 12 → `injury 2 / bleed .55 / 移速 .78`；HUD 显示「轻伤 · 减速」「重伤 · 流血中」 |
| 5 | 止血 | `useStim()` 后 `bleed = 0`，伤情刷新，HUD 提示「按 H 止血」消失 |
| 6 | 僵直 | 单次 30 伤害触发 `staggerT = 0.28s`，移速 ×0.85、散布 ×1.35 |
| 7 | 决策卡弹出 | `wounded` 事件 → 卡片 DOM 可见，3 个选项（7/8/9），标题「重伤员处置 · 副队长 · 楚澜」 |
| 8 | 拖拽选项 | 选 0 → `authority 70 → 76`、`dragT = 11.9s`、该队员 `immobile` 保持并跟随 |
| 9 | 放弃选项 | 选 2 → `authority 70 → 58`、该队员 `grudge 45`、其余 8 人各 `grudge 7` |
| 10 | 结算统计 | 结算 `result` 含 `authority / decisions / abandoned / grudgeMax / decisionLog`；OP-02 实测 `authority 78 / decisions 2 / abandoned 0` |
| 11 | 卡片让位 | 卡片激活时 `body.decision-on`，右侧 10 人名单降透明度，避免与卡片压字 |

## 人类级自动对局（0.25s 反应 / 100° 视野 / 点射 / 会读卡）

脚本 `qa/autoplay_human.py`，每 0.1s 通过 `__BP.qaStep(0.1)` 推进真实循环；瞄准经 `qaLook`（限速 260°/s + 抖动），开火经 `qaFire`（点射节奏），移动经 `qaKey`，路径用游戏内 `navFindPath`，视野用 `lineBlocked` + ±50° 视野锥 + 0.25s 反应门限；决策卡通过 `BP.Decisions.resolve()` 在 1.0–2.2s 阅读后应答。未修改敌人血量、阶段进度、结算或胜负。

| 任务 | 结果 | 时间 | 击杀 | 命中率 | 承伤 | 决策 |
| --- | --- | --- | --- | --- | --- | --- |
| OP-01 静默插入 | 胜利 S 265 | 53.9s | 9 | 71.4% | 64 | 1（接受投降） |
| OP-02 港口风暴 | 胜利 S 403 | 99.9s | 16 | 68.9% | 424 | 2（接受投降、让白鸽冒险） |
| OP-03 断线（首版脚本） | **阵亡** | 51.7s | 6 | — | 322 | 2（带路、155mm） |
| OP-03 断线（加走位后） | 胜利 S 353 | 65.0s | 10 | 80.8% | 322 | 2（带路、155mm） |

- OP-03 首版失败原因已定位：脚本在 BOSS 前 5.5m 站桩对枪，`hp 30 + armor 22` 在一秒多内被打空；加入「重装/BOSS 贴脸时边打边退 + 左右横移」后同一任务通关。这条失败记录保留在 `qa/human_op03.log`，未删除、未改数据。
- 结论：新兵档 + 伤情 + 决策系统下，**一个反应 0.25s、视野 100°、会点射的“普通好手”能通关前三关**；BOSS 与撤离段仍然需要走位，不是纯数值碾压。

## 本轮改动文件

- `src/js/15_decisions.js`（新增，第 16 模块）：五类决策事件、威信/服从度/复仇率、倒计时与超时保守项、决策记录。
- `src/js/05_player.js`：卧倒常量与按键、起身空间检查、伤情分级与流血、僵直、拖拽/自行包扎减速。
- `src/js/06_ai.js`：队友 wounded/immobile 分级与拖拽、复仇率参与伤害、敌方反应延迟接入 difficulty、卧倒命中高度、Director 调 Decisions。
- `src/js/07_strategy.js`：`difficulty / tacticalHints` 设置、`prepareMission` 难度叠乘、结算新增指挥统计。
- `src/js/08_ui.js` / `src/body.html` / `src/styles.css`：HUD 姿态/伤情/威信三枚状态芯片、决策卡与计时条、结算决策列表、设置页难度下拉与键位说明。
- `src/js/09_main.js`：`BP.Decisions.init()`、QA 钩子（`qaDecisionState / qaDecide / qaTriggerDecision / qaSetAuthority`）、snapshot 扩展。
- `tools/build.mjs`：加入 `15_decisions.js`。
- `qa/autoplay_human.py`（新增）、`qa/shots_v12.py`（新增）。

## 截图

`screenshots/v12_01_menu.png`、`v12_02_settings_controls.png`、`v12_03_decision_card.png`、`v12_04_prone_injury.png`、`v12_05_abandon_effect.png`，以及 `qa/human_op01_end.png` / `human_op02_end.png` / `human_op03b_end.png` 结算图与各阶段图。