# BREACH PROTOCOL v5 — 真实战场调研与实现映射

> 范围：10 人特种小队编制、陆空海三栖协同、真实空战 / 海战战术、敌方 AI 强化。所有 AI 计算均在 CPU 主线程（无 GPU compute / 无 GPGPU），渲染仍为 Three.js 前向管线。

## 1. 十人小队的现实原型：SFOD-A（ODA）

- 美陆军特种部队作战分遣队 Alpha（SFOD-A / ODA）按公开条令为 **12 人**：1 名分队长（18A）、1 名副分队长/准尉（180A）、1 名作战军士（18Z）、1 名情报军士（18F），以及武器、工程、医疗、通信各 2 人；所有人交叉训练，必要时可拆成两个 6 人小组独立行动（海湾战争期间副分队长即指挥过半队）。美国陆军官网与陆军特种作战历史办公室资料均记载这一 12 人双组结构，并指出编制会随任务类型调整、并非僵化不变。
- 本作映射：**10 人满编** = 玩家（分队长/突击手）+ 9 名 AI，分为 **A 组 5 人（玩家 + 夜枭/侦察、磐石/支援、幽灵/专家、新兵4）** 与 **B 组 5 人（新兵5–9）**；两组各含侦察/支援/突击/步枪手职责（`Ally.role`），保留 5 人满编与 3 人火力组作为部署页可切换编制，旧存档自动迁移为 10 人。AI 内部用 `team` 字段驱动 A/B 组独立队形、压制与跃进，指挥轮盘可整体下令。

## 2. 单兵与班组作战的真实要素及 CPU 侧实现

- 现实班组战术：交替掩护跃进（bounding overwatch）、交叉火力与射界重叠、压制—机动（suppress & flank）、接敌后寻找掩体、减员后重新编组。
- v3–v5 已落地并由 CPU 计算：`SquadTactics` 节拍 0.55s，计算每名 AI 的职责、槽位与队形（9 人 9 槽，A/B 组分别成队）、压制目标、绕侧路线与投掷烟幕时机；敌方 `Director`/`Enemy` 同样走 CPU 节拍：信息共享延迟、UCAV/观察员校射、坦克 18–34m 保持距离横向机动、快艇环绕炮击、武直交替进入/脱离与导弹冷却、攻击机高速掠袭。以上只更新对象状态与少量矩阵，不触碰 GPU 计算管线。

## 3. 空战：武装直升机与攻击机的现实战术

- **NOE（Nap-of-the-Earth，贴地飞行）与跃升攻击（pop-up attack）**：直升机沿地形/树线超低空接近，隐藏于掩体后，短促跃升发射武器后立即下降脱离，缩短暴露时间；FM 1-100 还记录了“悬停射击”与“不同方向多轮进入”以破坏敌方瞄准。
- **仰射火箭（ballistic rocket toss）**：俄军 Ka-52/Mi-28 在乌克兰战场被记录：低空进入后大仰角拉起，在抛物线顶点齐射无制导火箭，随后投放红外干扰弹并急转俯冲脱离；代价是精度低，主要用于软目标与面压制。该战术最早见于 Mi-24 飞行手册。
- **双机/多机协同**：阿帕奇等武直通常以双机编队行动，采用“一机压制、一机机动”（bounding overwatch）与交替掩护卫队形。
- 本作映射：
  - 玩家直-9「海鹞」：W/S/A/D 机动 + Space/Ctrl 升降，Shift 增速；30mm 机炮（轻武器标记，可打步兵/快艇/空中目标）+ 右键 AKD-9 火箭（2 发齐射、1.15s 冷却）；第三人称追尾相机，贴近地面可降落并通过 F 离机。
  - 敌方「秃鹫」武直：环绕 + 高度变化，机炮点射 4–5 发间隔 2.2–3.2s，导弹 24 伤害/半径 3.4m/速度 31m/s/转向 0.82rad/s，冷却 7.5–10.5s；不秒杀玩家（实测 2 武直+2 攻击机 6s 仅打掉玩家直升机 77 血）。
  - 敌方「海东青」攻击机：高速掠袭航线，进入 42m 内 6 伤害机炮点射（0.14s 间隔），导弹 28 伤害/半径 3.6m/速度 36m/s/转向 0.58rad/s，冷却 4.5–7s；被玩家 30mm 机炮与 AKD-9 击落后计入 `airKills`。

## 4. 海战：快速攻击艇“狼群”与旗舰

- 现实原型：伊朗 IRGC 的“蚊子舰队”（Mosquito Fleet）以大量小型高速快艇（部分航速 55–100+ 节）从多方向饱和围攻大型舰艇，靠数量、速度和分散部署压缩对手反应时间；典型战法是多方向同时接近、打了就跑（hit-and-run），旗舰/指挥艇居中指挥，小艇负责骚扰与吸引火力。USNI 2001 年《Swarm the Littorals!》也提出 8 艘高速巡逻艇的蜂群概念。
- 本作映射：
  - 玩家「海燕」巡逻快艇：停靠东栈桥泊位，F 登乘；W/S 加减速、A/D 转向、左键 30mm 甲板炮（light，26 伤害/520 发/0.14s）、右键 76mm 舰炮（120 伤害/半径 4.2m/穿透 0.85/2.2s 冷却），近栈桥 15m 内可 F 离艇回甲板。
  - 敌方 3 艘「水蛭」突击快艇（381 HP）+ 指挥快艇「黑鲨」（800 HP，旗舰）：环绕玩家/栈桥机动，散布 2.2–3.4s 点射（18 伤害），被 76mm 一发可打出约 249 伤害；「黑鲨」在港外锚地作为 TIDAL 最终目标，击沉后计入 `boatKills`/`flagshipKilled` 并推进任务到撤离阶段。快艇在 `seaObstacles`（灯塔基座、远舰、浮标、栈桥）间避障。

## 5. 陆战：主战坦克与步坦协同

- 现实要素：坦克以装甲与 125mm 级主炮提供直射火力，需步兵掩护侧后、避免进入反坦克武器近界；步兵以烟幕与掩体规避。
- 本作映射：友方 M1「铁砧」停在港区南道（原敌坦克改为可驾驶），F 登乘；W/S 10.5/-5.5 m/s、A/D 转向、左键主炮 240 伤害/半径 5.6m/穿透 0.92/1.9s 冷却，右键开镜；装甲吸收公式 `amount*(1-armor*0.55)`，载具被毁会爆毁且玩家受 22 伤害并强制弃车；TIDAL 中所有任务需在「步战牵制守军 + 玩家驾驶载具」之间切换完成。

## 6. 地图与三栖战场扩展（v5）

- 平台东侧新增 **东栈桥 07（EAST PIER 07）**：闸口连栈桥甲板 + 泊位 A/B/C（坦克/武直/快艇各占一泊位），栈桥尽头信标与停泊的玩家载具。
- 港外新增 **灯塔（108, 44）**、**储罐区**、**远舰残骸（132, 8）**、**航标浮标**作为 `seaObstacles` 与视觉地标；`World.bounds.maxX` 62.6、`seaOK` 判定覆盖外海。
- 小地图 / 战术地图重算为 **204m × 160m 全战区**（x -52..152，z -56..104，5px/m）：港区、栈桥、灯塔、外海锚地及所有空中/海面单位与 3 辆友方载具均可显示；HUD 载具条、登乘提示、10 人名单面板同步适配。

## 7. CPU 与 GPU 的分工及性能实测

- AI/小队/弹道/载具物理/敌机航线全部在 CPU（JS 主线程）；GPU 仅做光栅化，无 compute shader。TIDAL 最重场景（2 武直 + 2 攻击机 + 4 快艇 + 守军 + 9 友军 + 3 载具）VM 无头实测：**draw calls 177–233、triangles 2.25–2.48 万、geometries 140、textures 14**，比 v4 峰值（draw calls 685、triangles 27.6k）更轻；核显（Intel UHD 这类近几年产品）应付这一量级没有压力。真机（P）实测数据见 `qa/QA_REPORT.md` v5 章节。

## 参考来源

1. U.S. Army — *What a Legion Detachment is made of*：http://www.shturl.cc/ffb36f2e865ca3ab4317d4ab432ea0cd （搜索返回链接，原文为 army.mil 文章；ODA 12 人、双组 specialties）
2. U.S. Army Special Operations History Office — *The Evolution of the Special Forces ODA*（PDF）：https://mail.arsof-history.org/articles/pdf/v19n1_evolution_of_the_special_forces_oda.pdf
3. Wikipedia — *Nap-of-the-earth*：http://www.shturl.cc/ca4cc3e04645ca226b4587e87ae0361d （原条目 https://en.wikipedia.org/wiki/Nap-of-the-earth）
4. The Aviationist (2022-03-31) — *Russian Gunship Helicopters Continue Using Ballistic Rocket-Launching Tactic*：https://theaviationist.com/2022/03/31/new-video-ballistic-rocket-launching-tactic/
5. U.S. Army FM 1-100 (1966) — *Army Aviation Utilization*：https://www.bits.de/NRANEU/others/amd-us-archive/FM1-100C1(1966-C1-1967).pdf
6. Super Avionics — *Operational Strategies for the AH-64 Apache*（NOE、战斗位置、双机协同）：https://superavionics.com/article/operational-strategies-for-maximizing-the-effectiveness-of-the-ah-64-apache/
7. 央广网军事 (2026-05-05) — *揭秘伊朗的“狼群战术”*：http://military.cnr.cn/jsrp/20260505/t20260505_527610627.shtml
8. U.S. Naval Institute Proceedings (2001-03) — *Swarm the Littorals!*：https://www.usni.org/magazines/proceedings/2001/march/swarm-littorals