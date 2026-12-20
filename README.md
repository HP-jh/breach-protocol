# BREACH PROTOCOL / 破阵协议 — v0.25.1

单文件 Three.js 联合战斗模拟 & 战术指挥游戏 —— 在 **一个离线 HTML** 里完成战区指挥、联合作战火力呼叫、10 人特种小队指挥、海陆空载具作战、空战、雨林渗透与开放战区争夺。无需安装、无需服务器，双击 `BREACH_PROTOCOL.html` 即可在 Chrome 中运行。**v0.14.0 起支持中 / 英 / 法 / 德 / 日五语实时切换（默认跟随浏览器语言，左下角 `中文 | EN | FR | DE | 日本語` 一键切换，或 URL 加 `?lang=ja`）。** **v0.15.0「写实战场大改」：动态战场扇区 + AI 装甲/直升机/快艇出击、写实三代坦克与歼-20 建模、双主武器 + 便携防空导弹 + 水下步枪、士兵游泳/潜泳/氧气、860×860m 空域与更多海域岛礁。** **v0.16.0「可扩充编制与连排指挥」：小队编制 10 / 14 / 18 人（A/B/C/D 四个火力组）、班组独立指令、5 种作战计划、5 种协同战术、完整指挥链与扩编指挥点。** **v0.17.0「开放战区流式加载与指挥 3.1」：战区扩至 600 × 540 m（5 座可登陆外岛：北望岛 / 东门礁 / 风暴礁 / 南沙洲 / 西礁岛），96 m 区块按需流式构建与卸载；全队指令扩充到 12 条（新增烟雾掩护 / 掘壕固守 / 斩首指令 / 设伏待击），班组指令扩充到 8 种（新增收拢 / 前哨侦察）。** **v0.24.0「制空权 5.0 · 真实比例 AEGIS-7 机场与空战深度」：机场从 132 m 玩具跑道扩建为 212×676 m 人工岛与 624×48 m 主跑道（塔台 / 机库 / 机堡 / 停机坪 / 油库 / 进近灯），战区扩至 2300×2300 m；新增 T 座舱等 4 视角、Space 战术急转、能量/过载、目标攻角提示、SAM 阵地与 N 反辐射弹 SEAD 任务，敌机改为 650–850 m 外高速接敌。** **v0.25.0「制空权 6.0 · 七代作战体系」：TD-7E / TD-7W 新增可主动使用的高能激光炮（L）、AI 副驾驶自动干扰、240 m / 2.8 s 定向能反导；量子数据链 A 射 B 导、双脉冲与抗干扰导弹；七代量子无人僚机 FH-97Q / MQ-28X 与七代预警机 KJ-3000 / E-7X 全面实装，普通无人机同步补强。**

> 当前版本：**v0.25.1「制空权 6.0 · 起飞滑跑热修复」—— 修复高刷新率屏幕 / 低加速度机型在跑道上按住 W 却纹丝不动的真实 bug。**
> **v0.25.1 修复：** `updateJetGround`（`src/js/10_vehicles.js`）旧代码用绝对阈值 `if (v.speedCur < 0.05) v.speedCur = 0;` 清除“微小速度”。v0.24 为真实 624 m 滑跑把加速度降到 `A.accel × 3.15 × dt` 后，60 Hz 下歼-20（accel 0.95）每帧只增加 0.0499 m/s、歼-16（0.86）每帧 0.0452 m/s，低于 0.05 被每帧清零；120 Hz / 144 Hz 高刷屏（如荣耀笔记本）下连七代 TD-7W「天罚」（1.16）每帧也只有 0.030 / 0.025 m/s，**所有机型都会卡死 0 m/s**。现改为仅钳制浮点负值（`if (!(v.speedCur > 0)) v.speedCur = 0;`），保持帧率无关。验证：VM 确定性逐帧模拟 **11 款玩家战机 × 60 / 120 / 144 / 240 Hz = 44/44 全部正常滑跑起飞**（同机型不同刷新率抬轮时间误差 ≤ 0.01 s：歼-20 10.58 s、歼-35 9.25 s、歼-16 12.03 s、歼-10C 8.62 s、歼-36 8.50 s、歼-50 8.03 s、歼-36B 9.17 s、TD-7E 8.03 s、F-47 8.73 s、FA-XX 8.75 s、TD-7W 8.43 s）；`qa/v25_airwar_qa.py` 23/23、`qa/v25_ground_campaign_qa.py` 23/23 回归通过，`__BP.errors=[]`。
> **v0.25.0 新增：** ① **主动高能激光炮 [L]**：TD-7E「苍穹」520 m / 145 DPS（热量 +18/s、冷却 16/s、过热锁死 2.2 s、准星锥 0.90、对来袭导弹效率 ×2.6）；TD-7W「天罚」500 m / 158 DPS（+20/s、15/s、2.3 s、×2.8）。按住 `L` 持续灼烧准星前方锁定 / 手选 / 准星内敌机（每 0.07 s 火花闪光、每 0.3 s 伤害数字），并优先扫描前方 260 m 内 dot≥0.80 的来袭导弹，累积 0.42 s 即烧毁（`homing=false; lostLock=true; _de=true`）；热量满 100 进入过热锁死，松开后按冷却速率回落；HUD 武器行新增 `[L] 名称 热量/过热剩余/灼烧中`，落地整备重置热量与锁死。② **AI 副驾驶自动干扰**：七代机在导弹告警时自动接管干扰弹（`popFlares(true, true)`，7.5 s 内部冷却），即使关闭 `H` 自动防御也会救一次；仅七代机拥有，六代机仍只能手动 / 自动防御。③ **量子数据链与七代导弹**：`modsOf` 量子修正 wingDmg ×1.22 / wingCd ×0.78（TD-7E 实装 1.471 / 0.702，TD-7W 1.476 / 0.700）；七代机 BVR / Heavy / WVR 发射参数叠加 双脉冲（距目标 <230 m 时速度 ×1.22 并闪光）、抗干扰（BVR 0.55→0.73、Heavy 0.65→0.83、WVR 0.45，受敌干扰时按概率一次性 `_eccmUsed` 抵抗，失败才丢锁）、转向 ×1.15（WVR ×1.12）、寿命 +1.2 s（WVR +0.8 s）与 A 射 B 导 `awGuided`；导弹运行时 `updateRockets` 与敌方 flare 段同时按 `flareResist` 判定。④ **七代无人僚机与七代预警机**：新增 FH-97Q「玄蜂」量子僚机（HP 560、PL-21 量子弹 225×5、双脉冲、抗干扰 0.5）与 MQ-28X 量子僚机（HP 500、220×5）；七代机自动列装 3 架对应量子僚机（9 发弹 / 6 干扰弹、落地整备补满），蜂群齐射升级为 325×`_dmgMul`、速度 +22、半径 5.8、转向 3.9、寿命 10 s、双脉冲 + 0.5 抗干扰，冷却 18→14 s。新增 KJ-3000 / E-7X「天穹」七代预警机（7,800 HP，量子数据链）：火控标记 15 s、锁定 ×0.66 / 其他 ×0.82、BVR 射程 +15%、导弹告警 190 m、雷达 / 标记距离 1.45×。定向能自动反导升级为 240 m / 2.8 s。普通无人机同步补强：GJ-11 380 HP / 150 伤害、FH-97A 450 HP / 180×5、MQ-28 290 HP / 120×4。⑤ **文案 / UI**：统一升级为 制空权 6.0 / AIR SUPREMACY 6.0 / THEATER 6.0，机库说明、当前座机档案（主动高能激光 [L] 表格行、AI 副驾驶自动干扰、量子僚机自动列装）、键位表（`[L]`）与任务卡全部更新。⑥ **QA**：`qa/v25_airwar_qa.py` **23/23 通过**（七代数据 / 全 23 机型建模与八维 / 量子僚机与七代预警机自动列装 / 中距 555 m 仅七代预警机可锁定 / BVR 与 Heavy 双脉冲抗干扰 A 射 B 导 / 激光 145 DPS 灼烧敌机 / 激光 0.42 s 烧毁来袭导弹 / 热量过热锁死冷却再开火 / AI 副驾驶自动干扰仅七代 / 被动 DE 230 m·2.8 s 拦截与冷却阻断 / 运行时双脉冲与抗干扰首轮免疫二轮失效 / 量子蜂群齐射 / 落地重置 / TD-7W BOSS 两阶段 / 战役结算 6.0 / 五语启动零报错）；`qa/v25_ground_campaign_qa.py` 地面回归 **23/23 通过**；全程 `__BP.errors=[]`。
> **v0.24.0（历史）**：**制空权 5.0「制空权 5.0 · 真实基地与深度空战：624m 机场 / 2300m 战区 / 座舱视角 / 战术急转 / SEAD 反辐射 / AIR SUPREMACY 5.0」—— 机场不再是玩具，空战不再只有绕圈。**
> **v0.24.0 新增：** ① **真实比例 AEGIS-7 机场**：212×676 m 人工岛，624 m × 48 m 主跑道 01/19（中线/接地区/瞄准点/钢琴键阈值/两端编号/边灯/PAPI/12 组北进近顺序灯）、24 m 平行滑行道 + 3 条联络道、100×348 m 停机坪、3 座 30×13.5×44 m 机库、4 座阶梯加固机堡、约 48 m 塔台、航站/作战楼、雷达站、3 座储油罐、6 辆地勤车、4 座泛光灯塔、风向袋、ILS 航向台，停机坪静态停放 J-20/J-35/J-16/空警-500。全部起飞/滑行限制在铺装面（跑道 / 滑行道 / 联络道 / 停机坪），越界会打滑掉速。② **扩展战区与远景**：空战空域扩大到约 2300×2300 m（`bound=1150 / altMax=1180`），相机远裁 920→2800、天空球 2200、海面 5200、云层 46 片铺满战区；敌机不再在眼前刷出——常规编队从 650–850 m 外北/东/西方向高速接敌，BOSS 最少 560 m。③ **空战操控/表现升级**：`T` 四视角（追尾标准 77° / 座舱 82° / 追尾望远 55° / 追尾广角 93°，座舱隐藏机身、相机置入座舱并叠加座舱盖遮罩）、`Space` 战术急转（1.65 s 满舵破 S、1.26 rad/s 额外偏航、掉速 + 冷却 8 s，按下时若被锁定自动放一次干扰弹）、能量管理（爬升掉速最多 18%、俯冲回速 10%、急转掉速 5.8/s）、过载 G 值与能量百分比 HUD；目标标记增加攻角提示（迎头 / 尾追 / 侧向）。④ **SEAD 防空压制与 N 反辐射弹**：新增 `sead` 阶段（战役首/中段随机插入，不破坏原有阶段编排与多样性）；敌方 SAM 阵地（4 处预设：北岭 / 东湾 / 西礁 / 东北滩）有八边形平台、旋转相控阵、4 联装发射筒与红灯塔，460 m 内雷达锁定并发射 760 伤害级地空导弹（6.6–9.2 s 冷却，卫星电子战 `R` 可压制），每架次带 3 枚 `N` 反辐射弹（2 s 装填，自动追踪 700 m 内最近 SAM 雷达，命中 +900 分）；波次必须清空敌机 **且** 全部 SAM 才判定完成；战术地图新增按真实比例绘制的 624 m 跑道/停机坪、SAM 红色菱形/射程圈/击杀叉与 N ARM 图例，3D 屏内显示 SAM 菱形标记 + 血条 + 屏外箭头，HUD 告警条显示 SAM 数量/最近距离/ARM 余量。⑤ **降落与再起飞修正**：ILS 进近点改为北端 `z=-893`（215 m 外）、下滑 200 m，触地后 8.0 m/s² 减速并在跑道内 180° 掉头，**面向南侧剩余约 500 m 跑道** 整备（修复 v0.24 初稿掉头朝短端导致无法起飞的问题），按 `W` 直接再次滑跑起飞；`B` 键任意地面位置牵引回南端起飞位；落地整备重置 ARM 弹药、急转冷却与过载。⑥ **文案/UI**：统一升级为「制空权 5.0 / AIR SUPREMACY 5.0 / THEATER PERSISTENCE 5.0」，机库顶部说明、六阶段任务链标题、机场设施面板（624 m 跑道 / 塔台 / 机库机堡 / 油库 / 雷达 / 24 项研发等 6 项设施）、操作提示、任务卡与结算全部更新。⑦ **QA**：`qa/v24_airwar_qa.py` **58/58 通过**（v0.23 全量 48 项回归 + 10 项 v0.24 新增：624×48 跑道/铺装判定、座舱四视角、Space 急转与冷却、能量爬升/俯冲、SEAD 波次与 SAM 生成、N ARM 制导摧毁与弹药/冷却、SAM 雷达锁定/发射/电子战压制/命中掉血、SAM 未清完不结算、机库 5.0 UI、战役计划含 SEAD），`qa/v24_ground_campaign_qa.py` 地面回归 **23/23 通过**；全程 `__BP.errors=[]`。
> **v0.23.0（历史）：** ① **修复 ILS 降落后无法再次起飞的真实 bug**：旧版降落减速 11.5 m/s² 会停在中段 `z≈-93.2`，距南端仅约 35 m，而歼-20 加速到抬轮速度 Vr 31 m/s 约需 81 m，按住 W 只会冲到跑道尽头被刹停、`airState` 永远停在 `ground`。现改为 8.0 m/s² 滑跑至南端后自动 180° 调头回起飞位（`x=-26, z≈-58.6, yaw=π`），补满整备并提示按 W 重启发动机；按住 W 达到 Vr 并保持 0.22 s 即自动抬轮离地，无需手动拉杆；地面任意位置按 **B** 可由地勤牵引回起飞位；降落时在机库停放的僚机/护航机不再挤在镜头前。② **预警机不只是摆设**：出击即编入常驻支援预警机（东方座机为空警-500，西方座机为 E-7A，5200 HP），提供数据链——雷达探测距离 +22%、全目标锁定 ×0.90、每 11 秒按威胁评分标记高价值目标（预警机 / 反跑道突防机 / 猎手 / BOSS 加权，对其锁定 ×0.78 并被僚机与友机优先集火）、来袭导弹告警距离 95→132 m；3D 标记、雷达、战术地图同步显示预警机与青色引导环。③ **友军双机护航编队**：按座机阵营加入 2 架真实参战的友军战机（东：歼-20 + 歼-35；西：F-22A + F-35A；各 2600 HP、10 发中距弹、6 枚干扰弹），自主选敌发射中距拦截弹、来袭时释放干扰弹与规避；敌机每第 2 发（护航/王牌/BOSS）或第 3 发导弹会瞄准友机，命中真实掉血并可被击落；落回 AEGIS 整备时恢复满状态与满弹药。④ **无人机蜂群被动协同 + 主动指令**：每架存活僚机提供分布式传感器融合（锁定 −3%，最多 4 架 −12%；雷达标记距离 +3%/架最多 +12%）；空战喷气机按 **X** 不再打开地面指挥轮盘，而是发动「蜂群协同齐射」——所有有弹僚机立即向锁定 / 手动 / 预警机引导目标齐射强化弹（240×僚机伤害系数 + 90 额外伤害），并对目标实施 3 秒火控压制（机炮 3 s + 导弹冷却 ≥2.8 s），冷却 18 秒；HUD 模式条、顶部告警条、左侧指令栏、目标标记与结算状态全量接入。⑤ 版本文案统一为 **制空权 4.2 / AIR SUPREMACY 4.2**，新增文案走 `tt(zh,en)`，原五语 2,510 条词典未改动；`VERSION=0.23.0`。⑥ **QA**：`qa/v23_airwar_qa.py` **48/48 通过**（含降落→滑跑→调头整备→W 自动抬轮再起飞全流程、B 键牵引、预警机锁定倍率 0.90/0.78、友机被锁与命中掉血、X 齐射 5 发/冷却 18 s/键位路由、换波标记刷新、导弹告警 95→132 m 扩展等），`qa/v23_ground_campaign_qa.py` 地面回归 **23/23 通过**；全程 `__BP.errors=[]`。
> **v0.22.0（历史）：** **制空权 4.1 · 六代双雄、七代验证机与 24 项研发树 / AIR SUPREMACY 4.1」—— 东方三款六代对西方两款六代，双方各有一款七代技术验证机。**
> **v0.22.0 新增：** ① **机队扩至 19 机型**：东方新增 **歼-50「玄隼」**（无尾兰姆达翼 + 双发二维矢量 + 全动翼尖，制空 94）与 **歼-36B「玄鸮」双座指挥型**（机背保形电子战/数据链脊，态势感知 98 / 体系协同 99），连同歼-36 形成三款东方六代机；西方新增 **F/A-XX「海影」** 舰载六代（感知融合/航电均衡），与 F-47 形成两款西方六代；中美六代不再单边压制——歼-50 制空 94 高于 F-47 的 91 / F/A-XX 的 93，歼-36B 感知 98 高于 F-47 的 97，而 F-47 生存 94 / 隐身 95 仍高于三款东方六代。② **七代机（概念/技术验证机，双方可对抗）**：东方 **TD-7E「苍穹」**（制空 97 / 突防 96 / 感知 98 / 生存 95 / 持续 97）、西方 **TD-7W「天罚」**（制空 95 / 突防 96 / 感知 99 / 生存 96 / 持续 95）；均具自适应变循环、AI 副驾驶、量子数据链与 **机载定向能自动反导**（自动烧毁 95 m 内来袭导弹，冷却 5.5 s）；游戏中明确标注「现实尚无服役七代机，参数为游戏平衡概念设定」。③ **中国无人僚机补强**：攻击-11 全面上调（机体 250、装甲 0.18、RCS 0.026、改进中距弹 112 伤害 ×3 / 175 m、干扰弹 3），新增 **飞鸿-97A「玄蜂」** 高端无人僚机（制空 82 / 感知 88，全面强于 GJ-11 与 MQ-28）；研发后东方僚机由 GJ-11 换装 FH-97A，蜂群研发可带满 **5 架**。④ **研发树 9 → 24 项 / 4 分支**（制空机型 / 武器与动力 / 航电与电子战 / 僚机与后勤），带前置依赖并逐项真实生效：重弹 +2、装填/锁定/散布/后坐/转向/敌方开火距离/卫星电子战 16s·28s/机体 +12%/磨损与维修折扣/僚机 +1 与耐久 +15% 等；机库 UI 按分支渲染并显示前置未完成状态。⑤ **反撞机安全间距 AI**：敌机想定盘旋距离提升至 190 m（MQ-28 152 / ACE 184 / BOSS 176），玩家距敌 <132 m 立即脱离；硬分离气泡玩家 118 m（突防机 88）、友军预警机 74 m、僚机 66 m、其他敌机 55 m；敌机机炮射程扩至 210 m，敌机出生距离 ≥390 m（BOSS 430 m），不再贴身/穿模/撞机。⑥ **高威胁战役投入新机**：威胁 ≥5 的扫荡编入 F/A-XX；威胁 ≥7 的扫荡编入 TD-7W，且 BOSS 位替换为 **ACE · TD-7W「天罚」七代技术验证机**（沿用 66% / 32% 两阶段增援与干扰）；普通六阶段教学与低威胁战役仍为 F-47 BOSS。⑦ 修复机库 `selectedHTML` 中 `tech` 作用域错误导致的渲染崩溃；修复后机库 19 机型 / 24 研发项 / 4 分支头全部正常显示。
> **v0.21.0（历史）：** **制空权 4.0 · 八维性能与持久制空战役 / AIR SUPREMACY 4.0」—— 不再几轮打完，也不再只是「武器数量不同」。**
> **v0.21.0 新增：** ① **八维机体性能体系**：13 机型逐一建模「隐身 / 雷达感知 / 能量超巡 / 机动 / 电子战 / 挂载火力 / 续航 / 体系协同」八维，并真实接入飞行与战斗——机动/转向、极速/加力、加速、加力油耗/回充、BVR/WVR/重型弹装填、锁定速度、雷达/标记探测距离、敌方发现与开火距离、敌方导弹转向与干扰持续、干扰弹半径/冷却、僚机伤害/射速与老练度；② **五项派生评级**「制空 / 突防打击 / 态势感知 / 生存 / 持续」+ 特性标签 + 机库「实装修正」数值条：歼-36 制空 93 / 感知 95、F-35 突防 96、F-47 感知 97，F-22 盘旋修正最高、歼-16 持续/挂载最稳、歼-10C 轻量灵活，彻底告别只差导弹数量；③ **持久制空战役（无尽战役循环）**：战区维护「作战日 / 累计架次 / 周期 / 制空权 / 敌士气 / 连胜 / 威胁等级 / 僚机老练度 / 历史日志」，每架次按战区态势自动生成 **3–5 个动态阶段**（反跑道拦截 / 隐身蜂群 / 空优扫荡 / 护航空警-500 / 体系破击 / 王牌对决 / 六代机猎杀），环境按阶段连续轮转；胜利推高制空权、压低敌士气并锻炼僚机，失败触发反扑与跑道抢修扣费；**制空权到 100% 不会结束**，而是进入更高威胁周期；④ 修复 F-47 66% 血量阶段相位未置位（干扰永久化 / 一阶段强化失效）与干扰弹半径被旧逻辑绕过的问题；⑤ 六阶段教学任务链仍可单独游玩，旧存档 `airwing.campaign` 自动补默认值。
> **v0.20.0（历史）：** ① **非对称机型**：13 机型各有 `doctrine`（长处 / 短板）与真实生效的 `mods`：歼-20 空优格斗（盘旋 +10%、锁定 +15%、散布 -14%、反跑道 -25%）、F-35A 隐身反跑道专精（单机 63% 跑道毁伤、盘旋 -10%）、歼-16 重型打击（反跑道 +30%）、歼-36 六代三发制空（PL-17 ×4、锁定 +20%）、F-47 六代电子战/无人协同（AIM-174B ×2、敌方锁定更慢）；双方都有六代机、超远程弹与中近距导弹。② **僚机自主算法**：我方 GJ-11 / 敌方 MQ-28 不再木讷跟随——按 ROE「自主交战 / 护航贴身 / 集火长机目标 / 自由猎杀」用威胁评分选敌、有限弹 6 发 / 干扰弹 4 枚、自主发现来袭导弹后规避并释放干扰弹；敌方 MQ-28 会主动卡在玩家与 F-35/F-47 长机之间。③ **环境变化**：六波横跨黎明 / 正午 / 黄昏（BVR -5%）/ 雷暴（BVR -12% 且视野抖动）/ 深夜 / 破晓，不再只有黑夜。④ **功能与视野**：`V/B` 切换目标、`G` 自动武器（自动锁定/发射中距弹、近距弹与超远程弹）、`H` 自动防御（被锁自动放干扰弹）、`M` 全屏战术地图、`T` 三档 FOV、`E` 超远程弹；HUD 模式条与目标切换让单机也能打出体系感。⑤ 研发新增歼-36（180 XP / 90 零件，共 9 项），机库显示每架机的非对称特性 / 短板。
> **v0.19.0 新增：**「制空权」从 6 波绕圈清怪升级为 6 个目标各不相同的阶段任务：① 拦截 · 要地防空（2 架 F/A-18E 突防机直扑 AEGIS-7 跑道，距 62 m 投弹，基地完整度 100→50→0，归零判负）；② 护航反制 · 无人机蜂群（2×F-35A + 3×MQ-28）；③ 护航 · 保卫空警-500（友军 VIP 5200 HP，2 架 HUNTER 与 2 架 MQ-28 绕过玩家专程猎杀，损失扣 1000 分并令敌方隐身机在 260 m 外从雷达消失）；④ 双机王牌 · 能量对决（ACE F-22A「赤隼 / 夜枭」，被咬尾急转、来袭导弹放干扰）；⑤ 体系破击 · 猎杀 E-7A 预警机（活着时敌方导弹射程 385 m、装填 ×0.8、转向 ×1.14、精度更高；击落触发 10 秒数据链瘫痪并 +800）；⑥ ACE · 六代机猎杀（F-47，66% 血量释放电子干扰 + 2 架 MQ-28 增援，32% 进入狂暴，击落后其余敌机溃散）。
> **空战操作与反馈升级：** 右键 BVR 改为**按住渐进锁定**（锁定环随目标 RCS/距离/干扰/王牌身份/数据链 0.46–1.0 s 累积，满环自动发射，松开回退），`Q` 近距弹在射程内给出 Q 提示，机炮新增黄色前置准星（带目标速度提前量），`Shift` 加力消耗**加力燃料**（约 8.7 s 耗尽，松开缓慢回充，耗尽时明显降速），`A/D` 可做空中急转修正；新增 `#awHud` 战术层：3D 目标框 / 距离 / 血条 / 锁定环 / 屏外箭头、VIP 青框、僚机标记、来袭导弹 ⚠ 标记、右下航向朝上 500 m 雷达（高度刻线、预警机方框、BOSS 菱形、VIP 三角、导弹红点）、顶部告警条（导弹来袭方向与距离、基地完整度、突防机距跑道、空警-500 状态、敌方数据链 ONLINE/瘫痪、雷达受扰、卫星电子战）、阶段任务卡（5.4 s 自动收起）与逐帧伤害数字；敌方 HUNTER 导弹可打空警-500、玩家僚机可被击落，结算新增基地完整度 / 护航目标 / 目标达成判定（S 级要求基地无损、VIP 存活、分数 ≥14500 且机体耐久 ≥50%）。新空战文本为中英双语（fr/de/ja 下回落中文/英文，原 2,510 条五语词典不变）。
>
> **v0.18.0（历史）：** **v0.18.0 新增：** AEGIS-7 固定空军基地 132 m 主跑道 01（铺装跑道、滑行道、边灯、PAPI、加固机堡、机库、塔台、风向袋）；歼-20 不再原地升空，必须 `W` 油门滑跑至 112 km/h 抬机头离地，`F` 触发自动 ILS 进近降落并在跑道整备；东西两大阵营 12 机型（东：歼-20「威龙」、歼-35「蓝鲨」、歼-16「潜龙」、歼-10C「猛龙」、攻击-11「利剑」、空警-500；西：F-47「幽灵」六代机、F-35A、F-22A、F/A-18E、MQ-28、E-7A），不出现国家名称；独立「制空权」舱段 6 波递增空战、8 项机库研发（含 2 架攻击-11 忠诚僚机、卫星电子战、飞控增稳、隐身涂层维护）与机体耐久磨损/维修；固定飞行性能与武器参数表（巡航/军推/加力速度、盘旋/滚转/稳定性、机炮后坐与恢复、PL-15/PL-10 等）；新增「设置 › 存档同步」支持导出 JSON、剪贴板复制、文件/文本导入、自动备份恢复与 v0.17 及更早旧档迁移；修复敌方空空导弹原先无法命中玩家飞行器的问题。


> **v0.17.0 新增：世界 600 × 540 m、5 座可登陆外岛（北望岛 / 东门礁 / 风暴礁 / 南沙洲 / 西礁岛，首次登岛 +1 CP 并载入外岛区块）、96 m 区块懒构建/按距离流式加载与 GPU 释放、HUD 区块计数、全屏战术地图与局部缩放小地图；全队指令 8 → 12 条（烟雾掩护 / 掘壕固守 / 斩首指令 / 设伏待击，带独立冷却与 HUD 状态），班组指令 6 → 8 种（收拢 / 前哨侦察）；修复东岸前哨沙袋顶板 NaN 几何体告警。**
> 每名队员都有独立等级（S/A/B/C）与五栏人物档案（性格底色 / 出身 / 执行风格 / 压力反应 / 成长弧线）；队长拥有 12 种全队指令、8 种班组指令、5 种作战计划、3 项指挥条令、5 种协同战术与 OVERSEER 实时 FRAGO；三档难度、卧倒伤情、临场决策；五语界面（各 2,510 条）。

![v0.11 主菜单：AEGIS-7 联合作战指挥中心](screenshots/v11_01_menu_command_center.png)

---

## English overview · 中文说明见下方

**BREACH PROTOCOL** is a single-file, offline tactical FPS + joint-operations command game built with Three.js. Everything — theatre command, joint fire support, a scalable 10 / 14 / 18-man squad with fireteam-level command, armour / air / naval combat, air-to-air dogfights, jungle infiltration and open-theatre warfare — lives in **one HTML file**. No install, no server, no network: double-click `BREACH_PROTOCOL.html` and it runs in Chrome.

**Languages (new in v0.14.0).** The game ships in **five languages** — 中文 (zh), English (en), Français (fr), Deutsch (de) and 日本語 (ja). Pick one at any time:

- click the `中文 | EN | FR | DE | 日本語` chip in the bottom-left corner, or
- append `?lang=zh|en|fr|de|ja` to the URL.

The first launch follows your browser language (`navigator.languages`), falls back to Chinese, and remembers your choice in `localStorage` (`bp.lang`). All 2,510 dictionary entries — menu, settings, deployment, HUD, command wheel, field-decision cards, radio chatter and end-of-mission reports — are translated for en / fr / de / ja.

![v0.14 French main menu](screenshots/v14_fr_01_menu.png)
![v0.14 German field decision card](screenshots/v14_de_04_decision.png)
![v0.14 Japanese command wheel](screenshots/v14_ja_05_command.png)

**Quick start**

1. Download `BREACH_PROTOCOL.html` from the repository root.
2. Open it in **Chrome** (`file://` works, no network needed).
3. Main menu → *Enter joint ops center* or *Quick deploy*.
4. The ops centre auto-assigns the next operation and route → pick any squad slot on the deploy screen → *Enter the AO*.
5. In battle: `Tab` opens the joint-ops console; `X` opens the command wheel (as captain) or the orders panel (as a squad member); `Esc` pauses.

**Controls**

| Key | Action |
| --- | --- |
| `W A S D` / `Shift` / `Ctrl` / `Space` | Move / sprint / slide / jump |
| Left / right mouse | Fire / aim |
| `R` `1` `2` `3` `G` `Q` `E` `V` | Reload / primary / sidearm / special / grenade / previous weapon / skill / melee |
| `F` (hold) | Hack terminals, defuse IEDs, open supply crates, grab intel, board or leave a vehicle |
| `C` / `B` | Crouch (hold) / prone ↔ stand |
| `H` | Field stim (also stops bleeding) |
| `X` | Captain: Field Command 3.1 (12 squad orders · 8 fireteam orders · 5 operation plans · doctrine · combos) · Squad member: orders panel |
| `Tab` | Joint-ops console (click the map to call satellite, 155 mm battery, J-20 strike, AEGIS-7 naval gunfire, or press `Q` for Air Sweep) |
| `1`–`8` `9` `0` `-` `=` (command wheel) | 12 squad orders: Advance / Hold / Focus / Suppress / Retreat / Drone strike / Flank / Recon / Smoke Screen / Dig In / Decapitation Order / Ambush |
| `7` `8` `9` (in battle) | Field decision card options (11–15 s countdown) |
| `Esc` | Pause |

**What's in the box (v0.12 – v0.17)**

- **Five-language UI (v0.14)** — Chinese, English, French, German and Japanese, switchable live; fully offline, no machine translation at runtime.
- **Three difficulty tiers** — Recruit (default, slower enemy reaction, extra armour and a stim, tactical hints), Veteran, Hardcore.
- **Field decisions** — wounded-man calls, enemy surrender, fire-support requests, mutiny and self-rescue cards. Every choice moves authority, compliance and each member's grudge, and changes the fight.
- **Injury and posture** — prone, four injury tiers, bleeding, hit stagger, dragging and field dressing.
- **Living squad** — 10 members with their own personality, backstory, combat voice lines and role passives; a three-level command chain with live FRAGO directives from OVERSEER. In v0.15 every operator has a grade (S/A/B/C) and a five-field dossier.
- **v0.15 realistic battlefield** — persistent capture sectors; enemy armoured columns, attack helicopters and assault boats launch from their real bases; a friendly AI APC crew patrols the port; reworked realistic tank and J-20 / stealth-jet models; small arms ricochet off aircraft while tanks never shoot at the sky; QW-2 MANPADS and QBS-06 underwater rifle; triple weapon slots; soldiers swim, dive and manage oxygen; a wider 860×860 m airspace with offshore platforms and outer islands.
- **v0.16 scalable squad & company-level command** — switch squad size in deployment between 10 (A/B fireteams), 14 (A/B/C, +1 CP cap) and 18 (A/B/C/D battlegroup, +2 CP cap); every fireteam can receive its own order (advance / hold / flank / suppress / focus / retreat) for 1 CP; five operation plans (Standard, Lightning Assault, Converging Attack, Elastic Defense, Infiltrate & Decapitate); two new combos (Swarm Strike with 5 loitering munitions, Frontline Medevac); dynamic chain-of-command panel; 18-man roster on the tactical map; reserve slots 10–17 with their own callsigns, roles and team leaders.

- **v0.24 real-scale AEGIS-7 airbase, deeper air combat & SEAD** — the airbase is now a 212x676 m reclaimed island with a 624x48 m runway (01/19 markings, aiming points, piano keys, edge lights, PAPI, 12-bar approach lighting), parallel taxiway, 100x348 m apron, three hangars, four hardened shelters, a 48 m tower, terminal, radar station, fuel farm and parked J-20/J-35/J-16/KJ-500s; all ground movement is confined to paved surfaces. The air theater expands to ~2300x2300 m with camera far plane 2800, sky 2200, sea 5200 and 46 clouds; raids now approach at high speed from 650-850 m out. New T four-view camera (chase / cockpit with canopy frame overlay / zoom / wide), Space defensive break turn (1.65 s, extra yaw, speed bleed, 8 s cooldown, auto-flare if locked), energy/G management and aspect cues (HOT/TAIL/BEAM). New SEAD phases add four SAM sites (octagonal armoured pad, rotating phased array, quad launcher, radar mast): inside 460 m they lock and launch ~760-damage SAMs (6.6-9.2 s cooldown, suppressed by orbital EW on R). Each sortie carries 3 N anti-radiation missiles (2 s reload, home on the nearest SAM radar within 700 m, +900 score); waves require both aircraft and all SAMs cleared. The tactical map draws the 624 m runway to scale plus red SAM diamonds, 460 m range rings, kill crosses and ARM legend; HUD warns with nearest SAM distance and ARM count. ILS now joins a 215 m northern fix, lands, decelerates and turns 180° inside the runway to face 500 m of remaining runway before rearming; W takes off again and B tows to the south threshold. Air QA 58/58 and ground regression 23/23 pass.

- **v0.23 systems-of-systems support, swarm salvo and landing fix** — flying alone is over. Every sortie now includes a persistent friendly AWACS (KJ-500 for Eastern airframes, E-7A for Western ones, 5,200 HP) that grants +22% radar range, ×0.90 lock time on all targets, a fire-control mark refreshed every 11 s on the highest-value threat (×0.78 lock time, prioritised by wingmen and escorts) and extends missile warning from 95 m to 132 m. Two friendly escort fighters (J-20/J-35 or F-22A/F-35A, 2,600 HP, 10 BVR missiles, 6 flares) fly with you, score their own targets, fire intercepts, pop flares, can be locked and shot down by enemies (every 2nd/3rd enemy shot is allocated to them), and are restored when you rearm. Surviving UCAV wingmen add distributed sensor fusion (-3% lock time each, up to -12%; +3% marker range each) and **X** now fires a swarm salvo — every live wingman launches an enhanced missile at your locked/manual/AWACS-designated target and suppresses its fire control for 3 s (18 s cooldown). The ILS landing bug is fixed: after touchdown the jet now decelerates at 8.0 m/s², rolls to the south threshold, turns 180° back to the take-off point, refuels/rearms, and holding **W** reaches Vr and auto-rotates after 0.22 s; pressing **B** on the ground tows the jet back to the threshold from anywhere. Parked wingmen and escorts wait in the hangar instead of crowding the camera. Air QA 48/48 and ground regression 23/23 pass.

- **v0.22 6th/7th-gen fleet, 24-node R&D and safe-separation AI** — 19 airframes. The East fields three 6th-gen types (J-36, tailless lambda-wing J-50, twin-seat command J-36B) against two Western 6th-gen types (F-47, F/A-XX); each bloc also gets a conceptual 7th-gen technology demonstrator (TD-7E / TD-7W, explicitly labelled as game-balance concepts, not real service aircraft) with adaptive engines, AI co-pilots, quantum datalink and automatic directed-energy missile defence (95 m / 5.5 s). GJ-11 is buffed and joined by the FH-97A high-end UCAV (replaces GJ-11 wingmen once researched, up to five wingmen). The R&D tree grows from 9 to 24 nodes in four branches (airframes, weapons & propulsion, avionics & EW, wingmen & logistics) with prerequisites and real effects on HP, ammo, reload, lock time, gun recoil/spread, turn rate, enemy fire range, satellite-EW duration, wear/repair costs and wingman count/durability. Enemy AI now keeps a 190 m desired stand-off with hard separation bubbles (118 m around the player) and breaks away inside 132 m so aircraft no longer ram or merge; enemy guns reach 210 m and spawns start ≥390 m away. High-threat campaigns add F/A-XX at threat ≥5 and TD-7W at threat ≥7 (including a TD-7W boss with the 66%/32% phase logic). Hub crash on `tech` scope fixed.

- **v0.21 eight-dimension airframes & Enduring Air Campaign** — every airframe is profiled across eight dimensions (stealth / sensor / energy / maneuver / EW / payload / endurance / cooperation) that actually drive flight, turn and acceleration, afterburner burn, lock time, radar/marker range, enemy detection and missile-launch range, missile guidance, flare radius, reload, and wingman damage/rate. Five derived ratings (air / strike / awareness / survive / sustain), trait tags and live modifier readouts make the J-36, F-47, F-35 and F-22 play differently — not just carry different missiles. The Enduring Air Campaign keeps a live theater (war day, sorties, cycle, air control, enemy morale, streak, threat and wing veterancy); each sortie auto-generates 3–5 dynamic phases (anti-runway intercept, stealth swarm, sweep, AWACS escort, system break, ace duel, 6th-gen hunt) with rotating day/weather environments. Winning pushes air control up and veterans your wingmen; losing triggers counter-pushes and runway repair bills. Reaching 100% air control does **not** end the game — the enemy reconstitutes into a higher-threat cycle. The six-stage story chain remains selectable.

- **v0.17 streamed open theater & Field Command 3.1** — the theater grows to **600 × 540 m** with **5 landable outer islands** (Northwatch, Eastgate Reef, Tempest Reef, South Sandbar, West Reef); the world is split into **96 m chunks** built lazily around the player (17×17 vertex-coloured terrain patches, instanced trees/rocks, landmark props) and GPU resources are disposed when chunks unload; first landing on each island awards +1 CP and syncs its terrain chunk; the HUD shows live `Chunks loaded/total`, the tactical map plots every island and loaded sector, and the minimap is a zoomed local view. **Field Command 3.1** adds 4 squad orders — Smoke Screen (3 grenades, 13 s corridor, 2 CP), Dig In (+20 armour, −25% damage for 12 s, 1 CP), Decapitation Order (auto-locks the highest-value target within 85 m, +25% damage for 9 s, 2 CP) and Ambush (hold fire 12 s, 19 m trigger ring, opening volley +50%, 2 CP), all with independent cooldowns, HUD timers and four-language voices — plus 2 new fireteam orders: Regroup and Vanguard Recon (marks enemies within 20 m).

**Notes**

- Desktop keyboard + mouse only (Chrome / Edge / Firefox). No touch support.
- Audio is synthesised with WebAudio and starts after the first click on the page.
- Weapon, vehicle and joint-fire numbers are game design, not a military simulation.

The Chinese sections below describe every system in detail (field decisions, injury, difficulty tiers, living squad, command chain 2.0, joint-ops console, project structure, version history).

---

## v0.17.0 新增：开放战区流式加载（Chunk Streaming）与指挥系统 3.1

> 单文件 `BREACH_PROTOCOL.html`（2,998,736 bytes，sha256 `dfdb111956b4e4b92328166a230f4111bc6e6421e2ca734327de4a224f3d178a`，17 个模块，五语词典各 2,510 条）。

1. **战区扩大到 600 × 540 m** — 世界边界 `[-240, 360] × [-240, 300]`，主港区外新增 **5 座可登陆外岛**：北望岛 NORTHWATCH（228,128）、东门礁 EASTGATE（302,18）、风暴礁 TEMPEST（112,232）、南沙洲 SOUTH SANDBAR（-146,-150）、西礁岛 WEST REEF（-152,162）。每座岛由解析地形生成（沙滩 / 湿沙 / 草地 / 碎石 / 水下五层顶点色），带滩头登陆点、前哨掩体、木箱、瞭望塔、天线杆、信标与补给点；外海巡航航线与远景岛链／钻井平台同步外移，场景雾与天空球体扩展到 920 远裁 / 1500 天空。
2. **96 m 分块流式加载，避免大地图吃光内存** — 世界按 96 m 区块切分（共 19 个区块：5 个主港基础区块 + 14 个外岛区块）。基础区静态网格按材质 + 区块合批（约 2,500 个源网格合并到 89 个批次，减少约 2,400 次 draw call）；外岛区块在玩家靠近 150 m 时才懒构建（`buildOuterChunk`：17×17 顶点地形 patch + 确定性 InstancedMesh 树木/岩石 + 里程碑建筑），离开 208 m 卸载并从场景移除、释放地形几何与实例缓冲；每 0.3 s 最多构建 2 个外岛区块，避免卡顿。
3. **登岛发现与 HUD / 地图反馈** — 首次登上每座外岛：发现记录 +1、**指挥点 +1**、Toast 提示「已抵达「北望岛」· 外岛区块已载入（1 / 5）· 指挥点 +1」、指挥中心无线电同步信标、小队频道记录；HUD 顶部 C2 态势条新增「区块 loaded/total」实时计数；Tab 战术地图重绘为 1488×1344 全战区图（5 座外岛轮廓/等高环/前哨标记/航线/已加载区块叠加框），任务缩略图自动裁切核心区保持清晰；右上小地图重写为玩家居中局部缩放视图（步行 2.35×，载具 1.3×，歼-20 0.9×），目标出界时贴边指示。
4. **指挥系统 3.1：全队指令 8 → 12 条** — X 指挥轮盘改为 12 格环形布局（无重叠，142px 紧凑卡片），新增：
   - **烟雾掩护**（`9`，2 CP，18 s CD）：队伍前方 17 m 投 3 枚烟幕弹，形成 13 秒烟幕走廊。
   - **掘壕固守**（`0`，1 CP，24 s CD）：全队转固守，护甲 +20，12 秒内受伤 −25%。
   - **斩首指令**（`-`，2 CP，22 s CD）：自动评分锁定 85 m 内最高价值目标（头目/指挥官/重武器/精英/载具），全队集火 9 秒且伤害 +25%。
   - **设伏待击**（`=`，2 CP，26 s CD）：全队隐蔽停火 12 秒，敌军进入 19 m 触发伏击——首轮齐射伤害 +50%、周围 16 m 敌人被压制，HUD 显示「设伏 Xs / 伏击交火」。
   新指令均有独立冷却显示、CP 扣除校验、队长权限校验、职位角色语音（爆破手/重武器手/精确射手/队长）与小队频道播报；`G.commandCd` 在任务开始时清空。
5. **班组指令 6 → 8 种** — A/B/C/D 火力组新增「收拢」（脱离接敌向队长 6 m 内环形警戒）与「前哨侦察」（前出 8–14 m 搜索并标记 20 m 内敌情），与战术台 12 指令卡片、HUD 提示、X 轮盘侧栏、键位提示同步。
6. **修复与国际化** — 修复东岸前哨两条沙袋顶板缺少尺寸导致的 `NaN` BoxGeometry 告警（自动试玩 4 条 THREE 几何体警告 → 0）；en / fr / de / ja 词典各补齐 100 条 v0.17 新词条（2,410 → 2,510），修复以数字/Latin 开头长句不被片段匹配器命中的问题，英/法/德界面扫描残留中文为 0。
7. **QA 与回归** — `qa/v17_qa.py` 云端无头 Chromium 综合验证 **20/20 通过**：新指令行为（烟幕 3 枚/扣 2 CP/18 s 冷却、掘壕护甲 +20 且 20 点伤害实扣 7.5、斩首锁定头目 9 s、设伏潜伏 9 人→13 m 触发 4.8 s 窗口且 9 人获得首轮增伤、班组收拢/前哨切换）、轮盘 12 按钮零重叠且全部在 1366×820 视口内、战术台 12 指令与大图 998×647、5 座外岛全部可登陆（onLand=true / 水面=false / 分块 built≥1）、首次发现 5/5 且 CP +5、回港后外岛区块卸载至 built=0、`__BP.errors=[]`。OP-04 自动试玩回归：**评级 S / 390 分 / 47.9 秒（模拟）/ 8 个目标 / 0 报错**，结算解锁 `tempest`。

**v0.17.0 截图（云端无头 Chromium 实拍，1366×820）**

![v0.17 中文 X 指挥轮盘：12 项全队指令与 8 种班组指令](screenshots/v17_zh_command_wheel.png)
![v0.17 中文 Tab 战术台：600×540 m 全战区、5 座外岛与分块叠加](screenshots/v17_zh_tactical_harbor.png)
![v0.17 北望岛外岛实景：局部缩放小地图、区块计数 8/19 与信标无线电](screenshots/v17_zh_outer_island.png)
![v0.17 英文 X 指挥轮盘：12 squad tactics / 8 fireteam orders 全英文](screenshots/v17_en_command_wheel.png)
![v0.17 英文 Tab 战术台：Open Theater 大地图与全英文 12 指令](screenshots/v17_en_tactical_map.png)

---

## v0.16.1 新增：Tab 联合作战指挥台「制空清扫 / AIR SWEEP」

> 单文件 `BREACH_PROTOCOL.html`（2,906,279 bytes，sha256 `97f424a180098742dc7873c46935e1ae877e4fc7686ab7f6ffe585f8cdb305b5`，17 个模块，五语词典各 2,410 条）。

1. **只扩充 Tab 联合火力栏，不改其他玩法** — 联合作战指挥台火力栏在卫星侦察 / 炮兵营 / 歼-20 空袭 / 舰炮支援之外新增第 5 张卡 **「制空清扫 / AIR SWEEP」（热键 Q）**：消耗 3 CP，冷却 45 秒，点击地图任意处或直接按 `Q` 即可呼叫，不需要选择打击点半径（覆盖「全域空域」）。
2. **固定 3 秒后清扫一次空域** — 下达指令后 3 秒，航空兵制空编队进入空域，**一次性击落当时全部敌方空中目标**（武直 / 攻击机 / 无人机，含动态战场刷出的空中单位），并播放歼-20 通场、曳光与爆炸效果；只清扫「呼叫时」在空域内的目标，之后新起飞的敌机不受影响，不能连续清屏。
3. **合理的呼叫限制** — 电子干扰（jamming）期间链路受限，无法呼叫；当前空域没有敌方空中目标时拒绝呼叫并提示「当前空域无敌方空中目标」；与卫星 / 歼-20 共用电子干扰规则，炮兵与舰炮不受影响。
4. **战术台 UI 与反馈** — 火力卡显示「就绪 / 空域无敌机 / 制空进入 Xs / 冷却 Xs」状态，目标面板显示当前空中目标数、固定延时 3s、全域空域与说明；战术地图右上绘制「制空清扫 · 全域空域 / Xs 后抵达」状态条；无线电在剩 1.5 秒与 1 秒时提醒，清扫完成播报击落数量并正常计入空战击杀。
5. **五语词条** — en / fr / de / ja 词典各 2,410 条（补入制空清扫卡片、目标面板、无线电、Toast 与说明文案共 28 条，并把 6 秒旧词条统一为 3 秒版本）。
6. **云端 QA 与自动试玩** — 云端无头 Chromium 验证：OP-04「潮汐夺岛」阶段 4 空域共 9 个敌方空中目标（4 架任务敌机 + 5 架动态战场空中单位）→ 呼叫后 CP 8→5、冷却 45s、倒计时 3s；到点后空域目标清零、阶段自动推进至 `5:reach`，`__BP.errors=[]`；英文界面面板无中文残留；无空中目标任务正确拒绝呼叫。人类模型自动试玩脚本 `qa/autoplay_v161.py` 接入制空清扫后完整通关 OP-04：**评级 S / 461 分 / 44.4 秒（模拟）/ 8 个目标 / 空战击杀 9 / 0 报错**，结算解锁下一关 `tempest`。

**v0.16.1 截图（云端无头 Chromium 实拍，1366×820）**

![v0.16.1 中文 Tab 指挥台：新增「制空清扫」卡片与空域面板](screenshots/v161_tac_airclear.png)
![v0.16.1 英文界面：Air Sweep 卡片与全英文目标说明](screenshots/v161_tac_airclear_en.png)
![v0.16.1 制空清扫生效后阶段推进至丛林集结点](screenshots/v161_after_airclear.png)

---

## v0.16.0 新增：可扩充编制与连排指挥

> 单文件 `BREACH_PROTOCOL.html`（2,888,434 bytes，sha256 `bfc55959e0b53f2a96c70d2d64554c631d6d25b6db323e24aff018e879a81c06`，17 个模块，五语词典各 2,382 条）。

1. **可扩充小队编制（10 / 14 / 18 人）** — 部署页「小队编制 · SQUAD」一键循环：**10 人特种小队**（玩家 + 9 AI，A/B 两组各 5）→ **14 人加强分队**（玩家 + 13 AI，A/B/C 三组，C 组 4 人）→ **18 人战斗群**（玩家 + 17 AI，A/B/C/D 四组，每组 4–5 人）。旧存档自动迁移到新档位，`setPlayerSlot` 按当前编制限制，切回小编制时自动把玩家槽位归 0。
2. **增援槽位 10–17** — C 组：C组组长·青锋（leader）/ 重武器手·铸铁（heavy）/ 卫生员·青囊（medic）/ 步枪手·灰鹭；D 组：D组组长·黑曜（leader）/ 反装甲手·雷矛（at）/ 爆破手·震雷（breacher）/ 步枪手·苍狼。每个槽位都有固定呼号、岗位与组长标识，**任意一个槽位都可以由玩家扮演**；玩家不选槽位 0 时，AI 总指挥顾锋接管全队。
3. **扩编指挥带宽** — 14 人编制队长指挥点上限 +1，18 人 +2（7 → 9）；任意人数（2–17 名队友）都生成合法队形目标，17 名队友全部有站位、HUD 名单可滚动查看状态；A/C 组（偶数）与 B/D 组（奇数）交替跃进。
4. **班组独立指令（FIRETEAM ORDERS）** — 队长在 X 指挥面板对 A/B/C/D 任意一组单独下令：推进 / 固守 / 包抄 / 压制 / 集火 / 撤退，每条 1 CP。班组指令优先于全队指令：战斗中 C 组包抄时步枪手/组长进入 `flank`，重武器/无人机/卫生员自动转入 `overwatch`，其他班组维持各自命令；「推进」清除该组覆盖、恢复跟随全队。
5. **5 种作战计划（OPERATION PLAN）** — 常规部署 / 闪电突击（移速 +10%、伤害 +8%、受伤 +8%）/ 分进合击（A/C 包抄 + B/D 压制，全队伤害 +6%，包抄组 +8%）/ 弹性防御（受伤 -14%、压制 +12%，全队转固守）/ 渗透斩首（移速 +6%，精确射手与爆破手伤害 +15%，无人机冷却 -20%，立即侦察）。切换消耗 1 CP，18 秒冷却；与条令、班组指令乘算叠加。
6. **5 种协同战术** — 在原有协同突击 / 铁壁防线 / 战地急救之外，新增**蜂群突击**（无人机操控手齐射 5 架巡飞弹，2 CP，26 秒 CD）与**火线后送**（立即召回一名倒地队友，优先组长，65% 生命复活，3 CP，38 秒 CD）。
7. **指挥体系 UI** — X 指挥面板新增「作战计划」「班组指挥」两个侧栏模块（支持直接点击下令）；指挥链 L2 自动列出 A/B/C/D 组长，L1 显示计划/条令/联合火力职责；战术地图（Tab）新增作战计划快捷行、按 2/3/4 班组动态显示的名册与标题；OVERSEER 指令池新增「班组协同：下达 2 次班组指令」。
8. **五语补充** — en / fr / de / ja 词典各增加 26 条 v0.16 术语（班组、增援、作战计划、闪电突击、分进合击、弹性防御、渗透斩首、战斗群、加强分队、火线后送、班组协同、队员档案等），总数 2,382 条。

**v0.16 截图（云端无头 Chromium 实拍，1600×900，中文界面）**

![v0.16 部署页：18 人战斗群与增援槽位](screenshots/v16_01_deploy_18_squad_zh.png)
![v0.16 X 指挥面板：作战计划、A/B/C/D 班组指挥与 17 名队友分工](screenshots/v16_02_command_panel_18_zh.png)
![v0.16 点击「分进合击」后全队按班组展开包抄/压制](screenshots/v16_03_command_panel_plan_applied_zh.png)
![v0.16 18 人战斗群战场 HUD：17 名队友状态与班组指令显示](screenshots/v16_04_battlefield_18_zh.png)
![v0.16 战术地图：18 人名册、班组标识与作战计划行](screenshots/v16_05_tactical_map_18_zh.png)

---

## v0.15.0 新增：写实战场大改

> 单文件 `BREACH_PROTOCOL.html`（2,861,225 bytes，sha256 `5a86ad26f78e41dbc85354aa199c9e6d32a7642b94b31e2e31e6a3837a02089f`，17 个模块，五语词典各 2,356 条）。

1. **人物档案与分级加深** — `BP.PERSONA_DEPTH`：10 名干员各有 S/A/B/C 等级、军衔称谓、岗位契合度，以及五栏档案：性格底色（nature）、出身（origin）、执行风格（commandStyle）、压力反应（stressResponse）、成长弧线（growthArc）。部署界面槽位卡显示等级徽章，点选后显示完整档案。
2. **双主武器 + 三槽位** — 每名干员可携带主武器 + 副主武器 + 手枪（游戏中 `1 / 2 / 3` 或滚轮切换）。新增 **QW-2 便携防空导弹**（自动锁定 260m 内空中目标，防空伤害 ×3.4）与 **QBS-06 水下步枪**（水下伤害 ×2.4，仅水下可击发）。
3. **士兵游泳 / 潜泳 / 氧气** — 跳入水中即进入游泳状态（`Space` 上浮、`Ctrl/C` 下潜、`Shift` 游动加速），头部没入水面后开始潜泳并消耗氧气 6.8/s；氧气耗尽每秒扣血 8.5，上浮后 30/s 恢复；非水下武器在水中无法击发；靠近浅滩自动上岸。
4. **动态战场（`BP.Battlefield`）** — 9 个持久扇区（西门、仓库、油库、北门、指挥所、滩头、前哨、中继站、山脊），进入未被己方控制的扇区并清空敌人后驻守 8 秒即可夺控（CP+1）。敌人不再凭空刷波：巡逻队（2–3 人）、装甲纵队（1 辆坦克 + 2 名护送步兵）、武装直升机与突击快艇均从最近的敌方基地**真实出发**，沿路径/路点推进；动态单位总量上限 6，敌数上限约 44。玩家靠近或触发条件后按 28s / 46s / 58s / 86s 的节奏出动。
5. **友军 AI 载具车组** — 港区部署友军「铁砧-2」装甲车（青蓝识别条与信标），沿 8 字路线巡逻并自动用 30mm 炮压制 30m 内地面敌人，可被敌方火力击伤。
6. **写实建模** — 坦克重做为三代主战坦克：大倾角首上、侧裙板、7 对负重轮、楔形炮塔颊、爆反块、烟幕弹发射器、周视镜、双天线、尾舱栅栏篮、热护套 125mm 炮管与炮口制退器。歼-20 重做菱形前机身、尖锥机头、鸭翼、三角翼、外倾双垂尾、DSI 进气道、双发喷口辉光与翼下挂架；敌方隐身机同步新模。
7. **防空规则修正** — 轻武器（`pen < 0.42` 且无 `antiAir`）击中空中目标一律跳弹（dealt 0）；地面坦克/敌方载具不再朝天开炮（玩家在喷气机/直升机上或高度 > 4.2 时 `sees=false`）；爆炸对空伤害：防空导弹 ×3.4、非防空弹种 ×0.04；PL-15 锁定 360m、PL-10 锁定 130m。
8. **更大战场与空域** — 天空球半径 300→760、海面 520→1400、雾密度整体调低；新增 `outerTheater()`：8 座远景岛礁、2 座海上钻井平台（停机坪 + 塔架灯，位于 (170,-150) 与 (-160,240)）与 16 个航道浮标灯标。歼-20 速度 112→64（加力 84→50），高度上限 86→165，活动范围扩大到 ±430（860×860m）；快艇可航行至 ±418。
9. **HUD 与五语** — 底部新增三槽武器栏（1/2/3）、姿态栏显示「游泳 / 潜泳 + 深度 + 氧气%」、CIC 行追加扇区夺控状态、潜泳时叠加蓝色水下图调；v0.15 关键新词（副主武器、潜泳、氧气、便携防空导弹、水下步枪、扇区、装甲纵队等）已补入 en / fr / de / ja 四语词典。

**v0.15 截图（云端无头 Chromium 实拍，1600×900）**

![v0.15 中文部署页：S 级人物档案、五栏档案与 13 把副主武器](screenshots/v15_01_deploy_persona_dualgun_zh.png)
![v0.15 写实三代主战坦克近景](screenshots/v15_02_tank_realistic_model.png)
![v0.15 友军 AI 装甲车组「铁砧-2」](screenshots/v15_03_friendly_apc_crew.png)
![v0.15 敌方武装直升机出击](screenshots/v15_04_enemy_heli_sortie.png)
![v0.15 AEGIS 基地歼-20 近景](screenshots/v15_05_j20_beauty.png)
![v0.15 新隐身敌机建模](screenshots/v15_06_enemy_stealth_jet_new_model.png)
![v0.15 潜泳 + QBS-06 水下 HUD（氧气 86% / 深 3.0m / 三槽武器）](screenshots/v15_07_underwater_qbs06_hud.png)
![v0.15 海面游泳](screenshots/v15_08_frogman_surface_swim.png)
![v0.15 动态战场 + 港区 HUD 扇区夺控行](screenshots/v15_09_dynamic_battlefield_hud_zh.png)

**云端 QA（`qa/v15_qa.py`）**：`version=0.15.0`，`BP.Battlefield=true`，`PRIMARY_IDS` 末尾 `['manpads','qbs06']`，部署页档案/等级/副主武器卡正常，开局三槽武器，下潜 1.6s 后 `y=-5.8, depth=3.77m, o2=89.5`，QBS-06 水下可击发、手枪水下不可击发，`requestPatrol / spawnConvoy / spawnHeliSortie / spawnBoatRaid` 全部成功，手枪对空 `ricochet:true, dealt:0`，`VehicleSys.enter` 登上歼-20 1 秒后速度 49.8，`errors=[]`。截图脚本 `qa/shots_v15.py` 最终 `errs=[]`。

---

## v0.14.0 新增：五语国际化（中 / 英 / 法 / 德 / 日）

- **五种语言**：中文 `zh`、English `en`、Français `fr`、Deutsch `de`、日本語 `ja`。左下角 chip 现在为 `中文 | EN | FR | DE | 日本語`，点击即切换并写入 `localStorage['bp.lang']`；也支持 `?lang=fr` 等 URL 参数，可分享指定语言的直达链接。
- **默认语言更友好**：首次打开按浏览器语言（`navigator.languages` / `language`）自动匹配五语之一，匹配不到才回落到中文；用户手动切换后以用户选择为准。
- **词典规模**：`src/i18n/en.json`、`fr.json`、`de.json`、`ja.json` 各 **2,332 条**，与英文词典键序一一对应，构建时 `tools/build.mjs` 检查四本齐全且缺键即报错；`fr/de/ja` 全部人工翻译，没有运行时机器翻译。
- **运行时 i18n 2.0**：`src/i18n/runtime.js` 扩展为多语言；
  - `ALL = {en, fr, de, ja}`、`DICT = ALL[lang]`，`tr()` 带 `produced` 集合做幂等，避免日文汉字被二次替换；
  - 同步 `document.documentElement.lang`（`zh-CN` / `en` / `fr` / `de` / `ja`）；
  - `window.BP_I18N` 暴露 `lang / langs / tr / translateHTML / translateEl / dictSize / missing()`，方便 QA 与排错；
  - canvases 文本、`title/aria-label/placeholder/alt`、`document.title`、`alert/confirm/prompt` 均在翻译边界内；
  - `tidy()` 新增「数字 + 连字符」类空格规整（如 `10 -hommes` → `10-hommes`，`10 -Mann` → `10-Mann`）；
  - 中文模式如既往零开销（hook 短路）。
- **术语一致性**：`破阵协议` / 游戏名统一保留 `BREACH PROTOCOL`；破阵小队 = Escouade Brèche / Breach-Trupp / ブリーチ小隊；队员、队伍代号（夜枭、鹰眼、幽灵、游隼、蜂眼、磐石、魅影、破门、海燕）与敌方代号（黑鲨、赤潮、风暴先锋、秃鹫、海东青、典狱长、铁幕、雷锤…）五语固定译名；载具武器（歼-20、直-9、Bastion「Rempart」、长弓 Arc long / Langbogen / ロングボウ、穿云 Perce-nuage / Wolkenstecher / クラウドピアサー 等）同样统一。
- **云端 QA（`qa/i18n_v14.py`、`qa/i18n_v14_report.json`）**：
  - 五语 `?lang=xx` 均能加载菜单，chip 显示五种语言；
  - 中文界面点击「日本語」→ URL 变 `?lang=ja`、`BP_I18N.lang=ja`、`html lang=ja`、零控制台报错；
  - en / fr / de 在菜单、设置页、任务 HUD、临场决策卡、指挥轮盘中的「简体中文残留」为 **0 条**；
  - ja 检查中仅出现的日文汉字（如「準備完了」「前線火力点を掃討」）为误报，`BP_I18N.missing()` 无真正漏译；
  - 决策卡示例：fr「Le blessé grave · Adjoint · Chu Lan」/ de「Feind ergibt sich · Schütze」/ ja「敵軍が降伏 · ライフル兵」，三选项与倒计时正常；
  - `fr/de` 的 `10 -hommes / 10 -Mann` 空格瑕疵修正后复测为 0 行；法文「Vous commandez une escouade de 10 hommes d'élite…」、德文「…und dirigieren Kampfpanzer…」句法已润色。
- **截图**（v0.14 五语）：`screenshots/v14_{zh,en,fr,de,ja}_01_menu.png`、`v14_{en,fr,de,ja}_02_settings.png`、`_03_hud.png`、`v14_{en,fr,de,ja}_04_decision.png`、`_05_command.png`。

![v0.14 法语设置页](screenshots/v14_fr_02_settings.png)
![v0.14 日语任务 HUD](screenshots/v14_ja_03_hud.png)
![v0.14 中文主菜单（语言 chip 已含五语）](screenshots/v14_zh_01_menu.png)

---

## v0.13.0：中英双语切换（i18n）

- **运行时 i18n 层**：`src/i18n/runtime.js` 在页面最前面接管 `createTextNode` / `textContent` / `innerHTML` / `outerHTML` / `insertAdjacentHTML` / `setAttribute(title|aria-label|placeholder|alt)` / Canvas `fillText`·`strokeText`·`measureText` / `document.title` / `alert·confirm·prompt`，外加 `MutationObserver` 兜底；`lang === 'zh'` 时所有 hook 直接短路，零开销、零行为变化。
- **词典**：`src/i18n/en.json` 覆盖源码中全部 2,329 条中文片段（2,332 条映射，missing 0 / dupes 0），构建时由 `tools/build.mjs` 注入到 `/*__I18N__*/` 占位。
- **切换方式**：左下角 `中文 | EN` chip（写 `localStorage['bp.lang']` 后带 `lang` 参数重载），或直接 `BREACH_PROTOCOL.html?lang=en` / `?lang=zh`；默认中文。
- **工程取舍**：没有做源码级逐条替换（上千处替换点、模板字面量难拆、回归风险高），而是"运行时按最长中文片段匹配 + Map 缓存"；`<script> / <style> / <textarea> / <code>` 节点永远不翻译，避免改坏游戏源码。
- **已实测**：`?lang=en` 下主菜单、联合作战中心、设置页（三档难度与战术提示）、部署页（10 人个性档案）与局内 HUD 全英文、零残留中文文本节点；`?lang=zh` 与 v0.12.0 行为一致；控制台零 error。
- 法语 / 德语 / 日语版已在 **v0.14.0** 补齐（各 2,332 条），见上一节。

---

## v0.12.0 新增：战场抉择、伤情与动作系统

### 1. 三档难度（默认「新兵」，可在设置 → 操作与战斗里改）

不只是改血量，而是整套敌方行为参数一起缩放：

| 档位 | 敌方伤害 | 敌方散布 | 敌方视野 | 敌方生命 | 玩家护甲/刺激剂 | 敌方反应延迟 |
| --- | --- | --- | --- | --- | --- | --- |
| 新兵 recruit（默认） | ×0.72 | ×1.34 | ×0.90 | ×0.94 | +25 / +1 | +0.32s |
| 老兵 veteran | ×1.00 | ×1.00 | ×1.00 | ×1.00 | — | — |
| 硬核 hardcore | ×1.22 | ×0.86 | ×1.08 | ×1.08 | — | −0.08s |

部署页还会给新兵档显示战术提示（推荐插入点、必须先用集火/无人机打击的目标）。第一次玩不再被 OP-02 的 B 点和 OP-03 的防空波次直接劝退。

### 2. 动作系统：卧倒与姿态

- `B` 键卧倒 / 起身，`C` 蹲伏；起身前会检查头顶空间（`collidesAt(H_CROUCH)`）并有 0.35s 起身过渡，不会穿墙弹起。
- 卧倒时视高 0.40m、碰撞高 0.62m、移动 1.35 倍慢速，散布 ×0.62、后坐 ×0.55（精确射手武器 ×0.62），冲刺与滑铲自动禁用。
- 敌方命中判定的头/身高度也会按卧倒下调，趴下真的更难被打中，而不是只改一个数字。
- HUD 常驻显示当前姿态（站立 / 蹲伏 / 卧倒 / 冲刺）。

### 3. 伤情状态：中弹之后会虚弱、会流血、会僵直

玩家伤情分四级，直接影响移动、散布与后坐：

| 伤情 | 触发 | 移速 | 散布 | 附加 |
| --- | --- | --- | --- | --- |
| 完好 | HP > 70% | 1.00 | 1.00 | — |
| 轻伤 | HP > 40% | 0.92 | ×1.06 | — |
| 重伤 | HP > 14% | 0.78 | ×1.24 | 持续流血 0.55 HP/s |
| 濒危 | HP ≤ 14% | 0.60 | ×1.45 | 持续流血 1.35 HP/s |

- **僵直**：单次受到 ≥26 伤害触发 0.18–0.75s 僵直（移速 ×0.85、散布 ×1.35、后坐 ×1.3），被打中时枪口会真的抬起来。
- **止血**：刺激剂（`H`）会同时止血并刷新伤情，不再是单纯回血。
- **拖拽与自行包扎**：拖拽重伤队友 12 秒内移速 ×0.85；自行包扎 10 秒内 ×0.82。
- 队友也有 `wounded / immobile` 分级：重伤仍能跟着走，失去行动能力后原地趴下等待处置；HUD 与指挥链显示「负伤 / 重伤·无法行动 / 失联」。

### 4. 临场决策系统：每个选择都会改写战场

战斗中出现决策卡（`7 / 8 / 9` 选择，带 11–15 秒倒计时，超时按保守项并扣威信）。所有选项都会真实修改**威信 authority（初始 70）**、**服从度 compliance**、**该队员复仇率 grudge**，并立刻改变战场：

| 事件 | 触发条件 | 选项与后果（示例） |
| --- | --- | --- |
| 重伤员处置 | 队友被打到无法行动 | 拖拽撤离（威信 +6 / 服从 +8 / 自己减速 12s）· 就地止血（+2）· **留下他（威信 −12 / 服从 −10 / 该队员复仇率 +45 / 其余队员 +7 / 超时默认此项再 −3）** |
| 敌军投降 | 敌方小队被打崩 | 接受投降（+5 / 情报 +1 / 白鸽复仇率 −6）· 处决（−8 / 白鸽 +22 / 其余 +5）· 让他带路（−2 / 标记 26m 内敌军 12s） |
| 火力覆盖 | 己方被压制且 CP 足够 | 155mm 全威力（CP −2 / 3 发近失弹 / 自己在 13m 内吃 22 伤害）· 无人机精确引导（CP −1 / 2 发）· 拒绝 |
| 队员抗命 | 威信 < 35 且有队员复仇率 > 35 | 当场压制（+4 / −6 / +20）· 倾听（−2 / +10 / −14）· 让他打头阵（+2 / +8 / 10s 增益） |
| 自救抉择 | HP < 30% 且无刺激剂 | 让白鸽冒险（+3，卫生员暴露）· 自己爬（+4 / +4，继续流血）· 把药让给伤员（+6 / +8） |

- 威信与复仇率会影响后续：队友伤害倍率按 `(0.9+authority/500)×(1+grudge/600)` 结算，威信低、复仇率高的小队会打得更敷衍；威信 < 35 会开始出现抗命事件。
- 结算页新增「指挥威信 / 临场决策 / 被放弃的队员 / 最高复仇率」四个统计与完整决策记录（哪一秒、选了什么、改了什么）。

### 5. 自动试玩升级为「人类水平」

`qa/autoplay_human.py` 不再是全知视角的神枪手：

- **反应延迟 0.25 秒**（目标第一次进入视野到可以开枪），比原来的 0 延迟慢一个数量级；
- **约 100° 视野锥**（±50°），看不到侧后方的敌人，丢失即遗忘；
- **转向限速** 260°/s 水平、150°/s 垂直，加 ±0.35° 抖动，不再瞬移锁头；
- **瞄准误差**随距离、载具、自身移动与伤情放大（0.35° + 0.018°/m 起）；
- **点射纪律**：30m 内 0.35–0.55s 连发 + 0.22–0.38s 间隔，远距单发；
- **会读决策卡**：1.0–2.2 秒阅读时间后按玩家式偏好选择（重伤员优先拖拽，赶时间才就地止血，绝不上来就抛弃）。

云端实测（本机 0 报错，未改胜负逻辑）：OP-01 S 265（9 杀 / 命中 71% / 承伤 64）、OP-02 S 403（16 杀 / 命中 69% / 承伤 424，只剩 76 点容错）、OP-03 S 353（10 杀 / 命中 81% / 承伤 322，BOSS 段先被打到 57 HP，靠边打边退才翻盘）。记录见 `qa/human_op01_result.json`、`qa/human_op02_result.json`、`qa/human_op03b_result.json`，日志 `qa/human_op0*.log`。

第一版脚本不会走位，在 OP-03 的 BOSS 面前 5 米站桩对枪，从 30 HP + 22 甲在一秒多里被打空——这条失败记录也留在 `qa/human_op03.log` 里，没有删。

## v0.11.1 热修复（实战试玩发现）

- **修复 OP-03「断线」三个插入点全部卡死**：`cmd_north`、`yard_west`、`cmd_east` 坐标与后加的低掩体完全重叠，玩家出生后任何方向都无法移动。已重设安全坐标（22,18.5 / -13,23.8 / 44,22），并在 `Player.spawn` 增加“出生点压进实心掩体就自动挪到最近可通行格”的兜底；全部 7 个战役任务 × 3 个插入点共 21 个出生点复验可移动。
- **平衡防守/BOSS 阶段残敌堆叠**：防守或 BOSS 阶段结束、进入下一阶段时，上一阶段残敌脱离接触后撤，不再出现“残血坦克 + 护卫无人机 + 新阶段波次”一起叠进 BOSS/撤离点；语音与提示同步播报。
- **实战验证（云端自动对局，`qa/autoplay_v11.py`）**：按真实玩家输入通道移动/瞄准/开火/换弹/刺激剂/队长指令（集火、无人机打击、协同突击）完成整局，未改胜负或任务数据。修复后 OP-01 A 235（36s）、OP-02 S 429（85s）、OP-03 S 466/470（60s，连续两局；修复前 3 次尝试仅 1 胜，分别死于 BOSS 与撤离段）。结果见 `screenshots/op01_end.png`、`op02_end.png`、`op03_v111e_end.png`。
- 说明：自动试玩使用程序化瞄准与路径，代表“会听指令、会用技能、枪法很准”的玩家；普通玩家在 OP-02 的 B 点与 OP-03 的防空/坦克波次仍需要及时使用集火、无人机打击、刺激剂与掩体。

## v0.11.0 新增内容

### 1. 10 人小队个性系统：每名队员都是“活人”

`src/js/14_personas.js` 新增 10 份队员档案：个性标签、座右铭、背景故事、喜好 / 厌恶、默契搭档、战斗语音（接敌 / 击毙 / 倒地 / 复起 / 闲聊）与可实际生效的岗位被动。战前部署页选中任意岗位即可查看完整档案卡；战斗中队友会在无线电、小队频道和提示条中用自己的口吻说话。

| 岗位 / 呼号 | 个性 | 岗位被动（实际生效） |
| --- | --- | --- |
| 队长 · 顾锋 | 定海神针 | 队长在场时全队换弹 +8%；玩家任队长时指挥点上限 +1（7 CP）；AI 队长生命/护甲加成 |
| 副队长 · 楚澜 | 第二大脑 | 在场时小队服从度恢复 +20%；队长倒下后无缝接替指挥；伤害 +4% |
| 重武器手 · 磐石 | 人形掩体 | 压制 +12%，受伤 -4%，生命 +10 |
| 反装甲手 · 拒马 | 一点就炸 | 反装甲火箭冷却 -12%，对载具伤害 +10% |
| 无人机操控手 · 蜂眼 | 电子话痨 | 单兵侦察无人机冷却 -15%，更频繁播报敌情 |
| 卫生员 · 白鸽 | 护犊子 | 治疗量 +15%，扶起队友更快 |
| 精确射手 · 鹰眼 | 冷面观察手 | 对集火目标伤害 +8%，爆头率更高 |
| 爆破手 · 破门 | 火爆脾气 | 爆炸物伤害 +10% |
| 步枪手 · 游隼 | 阳光新兵 | 移动速度 +5% |
| 步枪手 · 夜枭（B 组组长） | 夜猫子 | 换弹速度 +8% |

- **小队频道与闲聊**：新增 `G.squadFeed` 无线电/频道记录；非战斗间隙会触发 5 组搭档对话（顾锋↔楚澜、磐石↔白鸽、拒马↔破门、蜂眼↔鹰眼、游隼↔夜枭），不打断战斗与当前命令。
- **接敌报告人格化**：接敌时由队内成员随机用自己的口头禅播报方向、距离与目标类型，再接原有 3D 接敌/交替掩护提示。

![v0.11 部署页：10 人岗位与队员个性档案](screenshots/v11_02_deploy_personas.png)

### 2. 指挥链 2.0：8 指令 / 3 条令 / 3 协同战术 / OVERSEER FRAGO

- **8 种小队指令**：
  1. `1` 推进 —— 跟随推进，保持交火距离
  2. `2` 固守 —— 守住当前位置与掩体
  3. `3` 集火 —— 集中攻击准星目标
  4. `4` 压制 —— 持续盲射压制
  5. `5` 撤退 —— 脱离接触回防整队
  6. `6` 无人机打击 —— 操控手发射 3 架巡飞弹
  7. `7` 包抄 —— A/B 两组左右拉开，绕向威胁侧翼并收拢夹击（独立 flank 寻路与开火纪律）
  8. `8` 侦察 —— 放出小队侦察机 8 秒，标记 36 米内敌情并散开队形
- **3 项指挥条令（免费切换，实时生效）**：
  - 交战规则 ROE：均衡交火 / 精准点射（伤害 +6%、压制 +10%、射速略降）/ 火力全开（射速 +12%、压制 +15%）
  - 队形：自动 / 楔形 / 散兵线 / 纵队
  - 作战姿态：均衡 / 突击（移速 +10%、伤害 +5%、受伤 +5%）/ 稳守（受伤 -10%、压制 +10%、移速 -5%）
- **3 种协同战术（队长专属，各消耗 2 CP、独立冷却）**：协同突击（全队 7 秒增益 + 集火）、铁壁防线（全队 +25 护甲并固守）、战地急救（队友 +22 HP、倒地恢复加速）。
- **OVERSEER 实时 FRAGO**：每个任务阶段由上级指挥官顾岚下发一条战场指令（压制射击 / 队友击杀 / 无人机侦察 / 完成命令 / 反装甲火箭），HUD 卡片、指挥轮盘与指挥台同步显示进度；完成后奖励 1 指挥点与 +5 服从度。
- **三级指挥链可视化**：`L0 OVERSEER 顾岚 → L1 队长（玩家或 AI 顾锋）→ L2 A 组组长楚澜 / B 组组长夜枭 → 9 名队员`，每位队员显示当前个性标签与倒地状态。

![v0.11 指挥轮盘 2.0：8 指令 + 条令 + 协同战术 + 上级指令 + 指挥链](screenshots/v11_05_command_wheel_leader.png)

### 3. 联合作战指挥台 2.0 与队员模式

- 战斗 HUD 新增 **OVERSEER 指令卡**（标题 / 描述 / 进度条 / 奖励 / 完成态），左上角保留 FRAGO 滚动条。
- 按 `Tab` 打开联合作战指挥台：右侧「小队指挥与条令」在队长模式下可直接点击 8 种指令、切换 ROE / 队形 / 姿态、释放协同战术，并显示当前 FRAGO 与小队频道；小队列显示每名队员的个性标签。
- **队员模式**：选择任意非队长岗位后，指挥台只读显示 AI 队长当前命令与当前条令；按 `X` 打开受令面板，展示完整指挥链（含 A/B 组长）、你自己的个性说明、队长个性、小队频道与服从度。每名队员都会用个性语音确认或回应指令。

![v0.11 联合作战指挥台：8 指令、条令、协同战术与个性标签](screenshots/v11_07_tactical_console_chain.png)

![v0.11 队员受令面板：三级指挥链、个性与小队频道](screenshots/v11_09_member_orders_persona.png)

### 4. 浏览器选择（本机实测结论）

本机同时安装 **Chrome 158.0.8127.108**、**Edge 151.0.4129.107**、**Firefox 162.0.1**（默认浏览器为 Firefox，显卡 Intel UHD Graphics 驱动 32.0.101.6127）：

- **推荐用 Chrome 158 运行本游戏**：Chromium 内核版本最新，Windows 下 ANGLE / D3D11 WebGL2 路径最成熟，适合 Three.js 单文件与高帧率；已在本机 Chrome 实测主菜单、部署页、指挥轮盘 2.0 渲染正常。
- Edge 同为 Chromium，但版本落后 7 个大版本，且后台/节能策略对帧率更保守；Firefox 可继续作为日常默认浏览器，但本机核显下 WebGL 性能与稳定性不如 Chrome。
- 游戏仍兼容 Edge / Firefox 打开，但建议本机固定用 Chrome。

### 5. v0.10.0 既有内容延续

- **联合作战指挥中心**：AEGIS-7 3D 战区全景主菜单、实时战区沙盘、联合兵力态势、CIC 信息流与滚动条；行动中心双联地图与 7 个主线行动进度链。
- **联合作战火力**：`Tab` 指挥台点地图呼叫侦察卫星（7）/ 155mm 炮兵营（8）/ 歼-20 对地打击（9）/ AEGIS-7 舰炮（0）。
- **战役导演自动指派**：`OP-01 静默插入 → OP-02 港口风暴 → OP-03 断线 → OP-04 潮汐夺岛 → OP-05 铁幕风暴 → OP-06 赤潮要塞 → OP-07 苍穹断链` + 开放战区 `OP-00`，不手选地图，按进度、评分与失败次数自动指派任务、5 阶递增难度与插入路线。
- **海陆空一体**：10 人任意岗位与 10/5/3 编制、A/B 两组交替跃进；M1「铁砧」坦克、直-9 武装直升机、海燕快艇、歼-20「威龙」；敌方 F-35A、武直、快艇、坦克、UCAV 与巡飞弹蜂群；4 个我方固定基地 + 3 个敌方据点 + 开放战区争夺；11 类主武器、真实后坐力、战地补给、丛林渗透与固定基地补给。

## 立即开玩

1. 下载仓库根目录的 `BREACH_PROTOCOL.html`；
2. 用 **Chrome** 直接打开（`file://` 本地运行即可，无需联网）；
3. 主菜单查看实时战区沙盘 → 「进入联合作战中心」或「快速部署」；
4. 行动中心自动指派下一任务与路线 → 部署页选择任意岗位并查看个性档案 → 「进入战场」；
5. 战斗中 `Tab` 打开联合作战指挥台；队长按 `X` 打开指挥轮盘 2.0，队员按 `X` 打开受令面板；`Esc` 暂停。
6. 自动化验证可使用 `window.__BP.qa*` 调试接口（如 `qaOpenTactical()`、`qaOpenCommand()`、`qaJointCall(kind,x,z)`、`qaJointState()`、`qaTheater()`）。

## 操作速查

| 按键 | 功能 |
| --- | --- |
| W A S D / Shift / Ctrl / Space | 移动 / 冲刺 / 下蹲 / 跳跃（载具内对应机动） |
| 鼠标左键 / 右键 | 开火 / 瞄准（载具为副武器/开镜；歼-20 为 30mm 机炮 / PL-15） |
| R / 1 / 2 / 3 / G / Q / E | 换弹 / 主武器 / 副武器 / 特殊武器 / 手雷 / 技能（歼-20 为 PL-10）/ 交互 |
| F（长按） | 终端黑入 / 拆诡雷 / 开补给箱 / 拾取情报 / 登乘或离机（歼-20 降落） |
| C | 载具热诱弹 / 歼-20 干扰弹 |
| X | 队长：指挥轮盘 2.0；队员：受令面板 |
| Tab | 联合作战指挥台（点地图选打击点，右侧联合火力、8 指令与条令） |
| 7 / 8 / 9 / 0（指挥台内） | 直接呼叫卫星 / 155mm 炮兵营 / 歼-20 对地打击 / AEGIS-7 舰炮 |
| 1–6（指挥台内） | 推进 / 固守 / 集火 / 压制 / 撤退 / 无人机打击（包抄/侦察点击或按 X 用 7/8） |
| 1–8（指挥轮盘内） | 推进 / 固守 / 集火 / 压制 / 撤退 / 无人机打击 / 包抄 / 侦察 |
| V / H / Esc | 近战 / 刺激剂（同时止血） / 暂停 |
| B / C | 卧倒 ↔ 起身 / 蹲伏 |
| 7 / 8 / 9（战斗中） | 临场决策卡选项（倒计时 11–15 秒，超时按保守项并扣威信） |

## 性能说明

- **计算合并**：AI 队友、敌方小队、蜂群协调、基地巡逻、据点占领与联合火力调度全部在 CPU 侧按帧分桶/节流运行；个性语音、小队频道与 FRAGO 均为事件驱动，无逐帧 DOM 重建；视觉、粒子与合批在 GPU 侧最小化，不引入额外动态灯光与后处理。
- **菜单动态背景低成本**：环境全景复用世界静态几何 + 轻量动态对象；战区沙盘每 0.11s 重绘一次 2D Canvas，仅在主菜单激活。
- **自适应分辨率**：`auto` 画质从 0.66× 起步，按帧率每 0.65s 调整（下限 0.40×）；低画质关闭雨丝与部分装饰。
- **静态合批**：关卡道具与基地建筑在 `mergeStaticWorld` 前加入静态合并，碰撞查询使用 8m X 切片桶、A* scratch 复用、LOS 缓存。
- **云端 QA**：无头 Chromium（SwiftShader 软件渲染）完成 menu → hub → deploy（10 个性档案）→ 战斗 → 指挥轮盘（8 指令/条令/协同/FRAGO）→ 包抄/侦察角色校验 → 联合作战指挥台 → 队员受令面板 → 1366×768 布局全流程回归，**0 报错**；完整记录见 `qa/v11_final_qa.txt`。真机帧率需在本机 Chrome 复核，仓库不伪造跑分。

## 项目结构

```
BREACH_PROTOCOL.html     最终单文件离线游戏（直接打开）
src/js/00_core.js        核心工具/输入/数学/碰撞桶/版本号
src/js/01_audio.js       WebAudio 合成音效
src/js/02_weapons.js     11 类主武器/QBZ-191/QBU-10/后坐力/配件
src/js/03_level.js       港区 + 东栈桥 + 不规则雨林岛 + 基地静态接入
src/js/04_fx.js          粒子/爆炸/烟雾/闪光
src/js/05_player.js      玩家控制/射击/交互/队长 CP 被动/卧倒/伤情与僵直
src/js/06_ai.js          敌人/队友/蜂群/12 指令/8 班组指令/设伏状态机/条令/协同/FRAGO/Director
src/js/07_strategy.js    任务链/战役导演/难度阶梯/自动路线/剧情/结算/开放战区
src/js/08_ui.js          HUD/指挥中心/双联地图/指挥轮盘 2.0/受令面板
src/js/09_main.js        主循环/画质/存档/QA 接口/launchPatrol
src/js/10_vehicles.js    坦克/直升机/快艇/歼-20（飞行、导弹、干扰弹、战机 HUD）
src/js/11_jungle.js      IED 诡雷模块
src/js/12_warfare.js     战场事件 + 固定基地/占领/补给/巡逻队
src/js/13_command.js     v0.10 Theater 态势 / Ambient 全景 / JointOps 联合火力
src/js/14_personas.js    v0.11 10 人个性档案/语音/条令/协同战术/FRAGO
src/js/15_decisions.js   v0.12 临场决策系统（威信/服从度/复仇率/五类事件卡）
src/js/16_battlefield.js v0.15 动态战场扇区 / 基地出击（巡逻·装甲纵队·武直·快艇）/ 友军 AI 装甲车组
src/js/17_aircraft.js    v0.18–v0.22 19 机型参数/建模/八维性能与派生评级（BP.AirDims，含歼-50、歼-36B、F/A-XX、TD-7E、TD-7W、FH-97A）
src/js/18_airwar.js      v0.18–v0.24 制空权 5.0：八维 HUD/24 项研发/6 阶段剧情/持久战役/定向能反导/安全间距 AI/预警机数据链/友军双机护航/蜂群齐射/SEAD SAM+ARM/座舱 HUD/2300m 战区
qa/v24_airwar_qa.py      v0.24 空战专项 QA（58 项：真实机场/座舱四视角/急转/能量/SEAD SAM+ARM 与 v23 全量回归）
qa/v24_ground_campaign_qa.py  v0.24 地面战役 / 指挥 / 分块回归（23 项）
qa/v24_shots.py          v0.24 云端无头 Chromium 截图（7 张）
src/styles.css / src/body.html / src/index.template.html
src/i18n/runtime.js      v0.14 运行时 i18n 2.0（五语 / hook / observer / chip / 方向与 lang 同步）
src/i18n/en.json         v0.17.0 英文词典（2,510 条）
src/i18n/fr.json         v0.17.0 法文词典（2,510 条）
src/i18n/de.json         v0.17.0 德文词典（2,510 条）
src/i18n/ja.json         v0.17.0 日文词典（2,510 条）
vendor/three.min.js      内置 Three.js r158
tools/build.mjs          构建脚本（node tools/build.mjs → BREACH_PROTOCOL.html，19 个模块 + i18n 注入）
docs/                    战术调研文档
qa/                      QA 报告、自动化检查脚本与结果（v17_qa.py、v17_qa_result.json、v17_cmd_probe.py、v17_i18n_probe.py、v17_shots.py、v161_qa.py、autoplay_v161.py、autoplay_v161_tidal_v17.log 等）
screenshots/             README 与发布截图（v17_* 流式地图/指挥 3.1、v16_* 编制与指挥、v15_* 写实战场、v14_* 五语界面、v12_* 决策与伤情）
```

重新构建：

```bash
node tools/build.mjs
```

## 版本历史

- **v0.25.1**（当前）：起飞滑跑热修复 —— `updateJetGround` 去掉每帧绝对阈值 0.05 m/s 清零（高刷屏 120/144 Hz 全机型卡死、60 Hz 歼-20/歼-16 卡死）；改为仅钳制负值，11 机型 × 60/120/144/240 Hz **44/44** 抬轮成功，空战 QA **23/23** + 地面回归 **23/23** 通过。
- **v0.25.0**：制空权 6.0 · 七代作战体系 —— TD-7E/TD-7W 主动高能激光炮（L，520/145 与 500/158 DPS，热量/过热锁死/烧导弹）、AI 副驾驶 7.5 s 自动干扰、240 m / 2.8 s 定向能反导；量子数据链 wingDmg ×1.22 / wingCd ×0.78、A 射 B 导、双脉冲末端 ×1.22、抗干扰 0.73/0.83；FH-97Q / MQ-28X 量子僚机（HP 560/500、9 发、齐射 325×系数、14 s 冷却）、KJ-3000 / E-7X 七代预警机（7,800 HP、15 s 标记、锁定 ×0.66/0.82、BVR +15%、告警 190 m、雷达 1.45×）；普通无人机补强；空战 QA **23/23** + 地面回归 **23/23** 通过。
- **v0.24.0**：制空权 5.0 · 真实基地与深度空战 —— 212×676 m 人工岛 AEGIS-7 与 624×48 m 主跑道（滑行道/联络道/停机坪/3 机库/4 机堡/48 m 塔台/油库/雷达/进近灯，铺装面 containment）、2300×2300 m 战区与 2800 远裁；T 四视角含座舱遮罩、Space 战术急转 8 s 冷却与自动干扰弹、爬升/俯冲能量管理、G/能量 HUD、目标攻角；SEAD 阶段 + 4 处 SAM 阵地（460 m 锁定/发射地空导弹/R 电子战压制）+ N ARM ×3；敌机 650–850 m 高速接敌；ILS 北端 215 m 进近、8.0 m/s² 滑跑、跑道内 180° 朝南剩余 500 m 整备再起飞；空战 QA **58/58** + 地面回归 **23/23** 通过。
- **v0.23.0**（历史）：制空权 4.2 · 体系化支援与降落修复 —— 修复 ILS 降落后停在中段跑道无法再次起飞的真实 bug（现滑跑至南端调头回起飞位、整备、按 W 重启发动机并自动抬轮，B 键地面牵引）；常驻友军预警机空警-500 / E-7A 数据链（雷达 +22%、锁定 ×0.90、每 11 s 标记高价值目标 ×0.78、告警半径 95→132 m）；2 架友军护航战机（歼-20/歼-35 或 F-22A/F-35A）自主参战、可被敌机锁定击落并在整备恢复；蜂群传感器融合（锁定 −3%/架最多 −12%）与 X 键蜂群齐射（5 机饱和发射 + 3 s 火控压制、18 s 冷却）；降落停放时僚机/友机入库隐藏；空战 QA **48/48** + 地面回归 **23/23** 通过。
- **v0.22.0**：制空权 4.1 · 六代双雄、七代验证机与 24 项研发树 —— 机队 13→19（东：歼-50 / 歼-36B；西：F/A-XX；七代概念：TD-7E / TD-7W；无人僚机：FH-97A，GJ-11 补强）；中西方六代非对称不压制；七代机定向能自动反导 95 m / 5.5 s；FH-97A 换装与 5 机蜂群；24 项 / 4 分支研发前置与真实生效；敌机 190 m 想定间距 + 118 m 分离气泡 + 132 m 破转 + 210 m 机炮 + ≥390 m 出生；威胁 ≥5 编入 F/A-XX、≥7 编入 TD-7W 与 TD-7W BOSS 两阶段；修复机库 `tech` 作用域崩溃；空战专项 QA **37/37** + 地面回归 **20/20** 通过。
- **v0.21.0**：制空权 4.0 · 八维性能与持久制空战役 —— 13 机型八维数据（stealth/sensor/energy/maneuver/ew/payload/endurance/coop）真实接入飞行/锁定/敌方开火/导弹/干扰弹/装填/僚机；五项派生评级（制空/突防/感知/生存/持续）与特性标签、机库实装修正面板；持久制空战役（作战日/架次/周期/制空权/敌士气/威胁/僚机老练度/日志，每架次自动 3–5 阶段、环境轮转、100% 转生更高威胁周期、失败反扑与跑道抢修扣费）；修复 F-47 阶段相位与干扰弹半径判定；空战专项 QA 23/23 + 地面战役回归 23/23 通过。
- **v0.20.0**：制空权 3.0 · 非对称空战 —— 13 机型 doctrine/mods（歼-20 空优、F-35 反跑道 63%、歼-16 重打击、歼-36 六代三发 + PL-17 ×4、F-47 + AIM-174B）、僚机 ROE 4 模式与威胁评分自主选敌/规避/干扰弹、敌方 MQ-28 主动护航长机、六阶段黎明/正午/黄昏/雷暴/深夜/破晓环境（雷暴 BVR -12%）、V/B 切目标、E 超远程弹、G 自动武器、H 自动防御、T 视野、M 战术地图；空战 QA 27/27 + 战役回归 20/20 通过。
- **v0.19.0**：制空权 2.0 —— 六阶段目标任务（要地防空拦截 / 无人机蜂群 / 空警-500 护航 / 双机王牌 / E-7A 数据链破击 / F-47 两阶段 BOSS）、按住右键渐进 BVR 锁定、加力燃料、机炮前置准星、A/D 急转修正、敌机掩体 / 规避 / 咬尾急转 / 放干扰行为、敌方导弹可打 VIP 与僚机；新增 3D 目标框 / 锁定环 / 屏外箭头 / 500 m 航向雷达 / 顶部 RWR 告警条 / 阶段任务卡 / 伤害数字；QA 20/20 空战 + 20/20 战役回归通过。
- **v0.18.0**：制空权纯空战板块、AEGIS-7 跑道滑跑起降与 ILS、东西阵营 12 机型、8 项机库研发、忠诚僚机与卫星电子战、存档导出 / 导入 / 备份。
- **v0.17.0**：开放战区流式加载与指挥系统 3.1 —— 世界 600×540 m、5 座可登陆外岛、96 m 区块懒构建/卸载与 GPU 释放、登岛发现 +1 CP、HUD 区块计数、全战区战术地图与局部缩放小地图；全队指令 8→12（烟雾掩护 / 掘壕固守 / 斩首指令 / 设伏待击），班组指令 6→8（收拢 / 前哨侦察）；修复东岸前哨沙袋 NaN 几何体；五语词典各 2,510 条，英/法/德残留中文 0；QA 20/20 通过，OP-04 自动试玩 S / 390 / 47.9 s / 0 报错。
- **v0.16.1**：Tab 联合作战指挥台新增「制空清扫 / AIR SWEEP」（Q，3 CP，固定 3 秒后清扫一次空域全部敌空中目标），五语词条 2,410 条；OP-04 自动试玩 S / 461 / 44.4 s。
- **v0.16.0**：可扩充编制与连排指挥 —— 小队编制 10 / 14 / 18 人循环切换，新增 8 个增援槽位（C/D 组长、重武器手、卫生员、无人机手、反装甲手、爆破手、步枪手），任意槽位均可由玩家扮演；18 人模式下非队长槽位由 AI 总指挥（槽位 0）接管指挥；扩编指挥点上限 14 人 +1、18 人 +2；新增**班组独立指令**（A/B/C/D 组分别下达推进 / 固守 / 包抄 / 压制 / 集火 / 撤退，1 CP/次，战斗中按班组分配 bound / overwatch / flank 角色，优先于全队命令）、**5 种作战计划**（常规部署 / 闪电突击 / 分进合击 / 弹性防御 / 渗透斩首，切换 1 CP、18 秒冷却，与条令和班组指令叠加）、新增协同战术**蜂群突击**（5 架巡飞弹，2 CP）与**火线后送**（召回倒地队友 65% 生命，3 CP），OVERSEER 新增「班组协同」指令；指挥面板新增作战计划与班组指挥栏，战术地图与指挥链按 2/3/4 班组动态显示，HUD 支持 17 名队友列表滚动；四语词典各追加 26 条 v0.16 术语（2,356 → 2,382）。云端 QA 通过，`errors == []`。
- **v0.14.0**：五语国际化 —— 运行时 i18n 2.0 扩展至中 / 英 / 法 / 德 / 日，`fr/de/ja` 三本词典各 2,332 条人工翻译；左下角 `中文 | EN | FR | DE | 日本語` chip、`?lang=` 参数与浏览器语言自动匹配；`<html lang>` 同步、`tr()` 幂等、`tidy()` 数字连字符规整；云端 QA 五语菜单 / 设置 / HUD / 决策卡 / 指挥轮盘零残留中文（日文汉字误报除外）、零报错。
- **v0.13.0**：中英双语实时切换 —— 运行时 i18n 层 + 2,332 条中英词典，左下角 `中文 | EN` chip 与 `?lang=en|zh` 参数，默认中文；主菜单 / 联合作战中心 / 设置页 / 部署页 / 局内 HUD 全英文零残留，`zh` 无回归；README 补英文概览与操作表。
- **v0.12.0**：三档难度（新兵默认 / 老兵 / 硬核，含敌方反应延迟与散布缩放）、卧倒动作与起身空间检查、玩家伤情四级（轻伤/重伤/濒危 + 流血 + 0.18–0.75s 僵直）、队友 wounded/immobile 分级与拖拽、临场决策系统（重伤员处置 / 敌军投降 / 火力覆盖 / 队员抗命 / 自救抉择，含威信-服从度-复仇率与结算统计）；新增 `15_decisions.js`（共 16 个模块）；自动试玩升级为人类水平（0.25s 反应、100° 视野、转向限速、点射、会读决策卡）。
- **v0.11.1**：OP-03「断线」三个插入点出生坐标修复 + 全任务出生点防压掩体兜底；防守/BOSS 阶段残敌后撤平衡；云端自动实战验证 OP-01 A / OP-02 S / OP-03 S。
- **v0.11.0**：10 人个性系统（档案/背景/语音/被动/搭档闲聊）、指挥链 2.0（8 指令含包抄与侦察、ROE/队形/姿态 3 条令、3 协同战术、OVERSEER 阶段 FRAGO、三级指挥链与小队频道）、HUD 指令卡、联合作战指挥台与受令面板升级、部署页个性档案卡；新增 `14_personas.js`（共 15 个模块）。
- **v0.10.0**：联合作战指挥中心（3D 战区全景 + 实时沙盘 + 联合兵力 + 指挥链路 + 时事滚动条）、联合作战中心（遥测条 + 战况扇区卡 + CIC 信息流 + 双联地图）、四步部署流程条、Tab 联合作战指挥台（点地图呼叫侦察卫星 / 155mm 炮兵营 / 歼-20 对地打击 / AEGIS-7 舰炮 + 直接下达 6 类小队指令）、小队编成面板、HUD C2 遥测条与 CIC 信息流、队员模式受令视图；新增 `13_command.js`（共 14 个模块）。
- **v0.9.0**：战役导演自动指派 + 5 阶递增难度、OP-07「苍穹断链」、开放战区巡航、4 个我方固定基地 + 3 个敌方固定据点、歼-20「威龙」与 F-35A「魅影」隐身空战（PL-15 / PL-10 / 30mm / 干扰弹）、11 类主武器（QBZ-191「龙骧」、QBU-10「穿云」）、基地补给/占领/动态巡逻。
- **v0.8.0**：冻结快照（GitHub tag `v0.8.0`）—— 6 大战役、风暴/黄昏主题、10 人双向指挥链、真实后坐力、多轴无人机蜂群。
- 更早的 v6 / v7 迭代记录保存在 Git 历史与旧版 QA 报告中。

## 已知限制

- 仅面向桌面键鼠（Chrome / Edge / Firefox）；移动端触屏未适配。
- 音效依赖浏览器 WebAudio，首次点击画面后才会发声。
- 云端验证环境为无头 Chromium（SwiftShader 软件渲染），无法测出 i7-13620H 核显真机帧率；本轮新增语音与 FRAGO 均为事件驱动，真机手感与帧率仍以本机 Chrome 验收为准。
- 武器、载具与联合作战数值为游戏化设计，不宣称军事仿真精度；真实战场调研见 `docs/TACTICAL_RESEARCH_V5.md`。
- 联合火力打击点会同时伤害范围内敌军并造成屏幕震动，不结算玩家友伤；敌方电子干扰仅限制卫星、歼-20 与小队侦察链路，炮兵与舰炮保持可用。
- **v0.15.0**：写实战场大改 —— 人物分级与五栏档案、双主武器三槽位、QW-2 / QBS-06、游泳潜泳氧气、动态扇区与基地真实出击、友军 APC 车组、写实坦克与歼-20/隐身机建模、防空跳弹与坦克对地规则、860×860m 空域与外海岛礁平台；新增 `16_battlefield.js`（17 模块），四语词典各 2,356 条。
- **v0.16.0**：可扩充编制与连排指挥 —— 18 人战斗群最多 17 名 AI 队友，低端核显上比 10 人编制更吃 CPU；若帧率下降可在部署页切回 10/14 人。班组指令、作战计划与协同战术的数值为游戏化设计。
- **v0.22.0**：19 机型中的歼-36B、歼-50、F/A-XX 与七代机 TD-7E / TD-7W 的八维参数、派生评级、定向能反导半径/冷却与高威胁编制规则均为游戏平衡设计，不代表现实服役型号或真实性能（七代机为明确标注的概念机）；FH-97A 数值与 GJ-11 补强为平衡设计；新增文案走 `tt(zh,en)`，fr/de/ja 回落英文/中文，原有五语 2,510 条词典未改动；验证环境为无头 Chromium（SwiftShader），不宣称核显真机帧率。
- **v0.21.0**：八维数值、派生评级、实装修正系数与持久战役的制空权/士气/威胁/抢修公式均为玩法平衡设计，不宣称真实武器性能；新增文本为中 / 英双语（fr/de/ja 回落，原有五语 2,510 条词典不变）；验证环境为无头 Chromium（SwiftShader），未宣称核显真机帧率。
- **v0.20.0**：非对称机型 mods、反跑道 63% 毁伤、僚机威胁评分与 ROE、自动武器/自动防御判定以及六种环境修正值均为玩法平衡设计；空战 3.0 新增文本为中英双语（fr/de/ja 回落）。
- **v0.18.0**：制空权 2.0 的锁定时长、BOSS 阶段与基地 / VIP 伤害数值为游戏化设计；空间尺寸沿用 v0.18 的 720 m 半径空域，真机帧率受核显与所选机型影响。
- **v0.17.0**：600×540 m 世界采用 96 m 区块流式加载，外岛区块仅在靠近 150 m 内构建、离开 208 m 卸载并释放；14 个外岛区块同时激活时的内存/帧率仍取决于核显性能，HUD 顶部可查看当前已加载区块数。新指令（斩首评分、设伏触发半径、烟幕时长等）与区块尺寸为游戏化设计。


---

## v0.21.0 — 制空权 4.0 · 八维性能与持久制空战役（AIR SUPREMACY 4.0）

**单文件 `BREACH_PROTOCOL.html`（3,297,386 bytes，sha256 `68c9d7d31c13e9bfe5c0dd2a9eafc394209b030a0efd4e068e2be27ba41ec3dc`，19 个模块，五语词典各 2,510 条）。**

这一轮解决两件事：**① 不再「玩几轮就没了」**——空战改成没有固定终点的持久战区战役；**② 不再「歼-36 和美国四代机只有武器不同」**——13 种机型拆成八维能力并真实影响飞行、锁定、敌方开火、导弹、干扰弹与僚机。

### 1. 八维性能体系（固定参数，均实际生效）

八维顺序：**隐身 stealth / 雷达感知 sensor / 能量超巡 energy / 机动 maneuver / 电子战 ew / 挂载火力 payload / 续航 endurance / 体系协同 coop**（0–100）。

| 机型 | 隐身 | 感知 | 能量 | 机动 | 电子战 | 挂载 | 续航 | 协同 | 特性标签 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 歼-20「威龙」 | 88 | 92 | 90 | 92 | 78 | 82 | 88 | 80 | supercruise / canard / aesa / datalink |
| 歼-35「蓝鲨」 | 86 | 84 | 80 | 84 | 78 | 70 | 82 | 84 | aesa / naval / datalink |
| 歼-16「潜龙」 | 25 | 88 | 78 | 74 | 88 | 96 | 92 | 82 | heavyStrike / ewPod / aesa |
| 歼-10C「猛龙」 | 42 | 78 | 74 | 90 | 66 | 60 | 66 | 60 | canard / dsi / lightDogfighter |
| **歼-36「玄鸮」** | 82 | 98 | 99 | 86 | 88 | 94 | 94 | 95 | triEngine / supercruise / tailless / aesa / droneMother / sensorFusion |
| **F-47「幽灵」** | 95 | 96 | 94 | 88 | 98 | 80 | 90 | 98 | supercruise / tailless / ewSuite / droneMother / sensorFusion |
| F-35A「闪电 II」 | 92 | 97 | 70 | 68 | 88 | 76 | 82 | 92 | sensorFusion / stealthStrike / ewSuite / datalink |
| F-22A「猛禽」 | 90 | 78 | 93 | 97 | 68 | 78 | 76 | 70 | supercruise / tvc / stealthAir |
| F/A-18E「超级大黄蜂」 | 35 | 80 | 70 | 84 | 74 | 84 | 82 | 78 | carrier / multirole |
| 攻击-11「利剑」 | 78 | 68 | 58 | 70 | 46 | 44 | 56 | 90 | tailless / stealthUCAV |
| MQ-28「幽灵蝙蝠」 | 72 | 62 | 56 | 72 | 42 | 38 | 50 | 88 | cheapUCAV |
| E-7A「楔尾」 | 8 | 99 | 36 | 22 | 76 | 10 | 86 | 99 | awacs |
| 空警-500 | 8 | 97 | 36 | 22 | 72 | 10 | 84 | 96 | awacs |

### 2. 五项派生评级（机库与机队列表直接对比）

| 机型 | 制空 air | 突防打击 strike | 态势感知 aware | 生存 survive | 持续 sustain | 读法 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 歼-36 | **93** | 90 | 95 | 86 | 94 | 全能六代制空核心 |
| F-47 | 91 | 92 | **97** | **94** | 90 | 电子战/协同/生存最强 |
| F-35A | 78 | **96** | 93 | 84 | 83 | 空战一般，反跑道突防第一 |
| F-22A | 86 | 81 | 73 | 83 | 75 | 制空强、感知/持续偏弱 |
| 歼-20 | 89 | 84 | 85 | 86 | 85 | 均衡空优 |
| 歼-16 | 83 | 77 | 86 | 64 | **90** | 重挂载/长续航，生存弱 |
| 歼-35 | 80 | 83 | 83 | 83 | 80 | 均衡舰载隐身 |
| 歼-10C | 70 | 62 | 70 | 63 | 63 | 轻量高机动、低成本 |
| F/A-18E | 79 | 81 | 78 | 64 | 81 | 多用途舰载 |
| GJ-11 | 65 | 60 | 59 | 61 | 62 | 隐身僚机 |
| MQ-28 | 57 | 60 | 55 | 54 | 56 | 低成本可消耗僚机 |
| E-7A | 3 | 7 | **98** | 42 | 34 | 空中预警节点 |
| 空警-500 | 3 | 7 | **97** | 41 | 33 | 友军预警节点 |

公式（`BP.AirDims.derivedOf`）：
- `air = round(0.30*maneuver + 0.25*energy + 0.20*sensor + 0.15*payload + 0.10*ew)`
- `strike = round(0.30*stealth + 0.25*payload + 0.15*energy + 0.15*ew + 0.15*coop + stealthStrike 特性 12 + heavyStrike 特性 8)`（截断 0–100）
- `aware = round(0.45*sensor + 0.30*coop + 0.25*ew)`
- `survive = round(0.35*stealth + 0.30*ew + 0.20*maneuver + 0.15*endurance)`
- `sustain = round(0.55*endurance + 0.25*coop + 0.20*payload)`

### 3. 八维 → 飞行与战斗的实装修正（`BP.AirDims.modsOf`）

- **感知** → 锁定时间 `sensorLock`、标记探测距离 `markerRange`（580 × clamp(0.72 + sensor/250, 0.82, 1.22)）、雷达范围 `radarMul`；`sensorFusion` 再 ×0.92。
- **机动** → 盘旋/转向 `turn`；`tvc` ×1.05、`canard` ×1.03。
- **能量 / 续航** → 加速 `accel`、军推极速 `milMul`、加力极速 `abSpeed`、加力油耗 `abBurn`（更低更省）、加力回充 `abRecharge`；`supercruise` 军推 +4%、加力油耗 ×0.90；`triEngine` 加力 +3%、油耗 ×0.92。
- **挂载** → 中距/近距/重型弹装填 `reload`；`payload` 越高装填越快。
- **电子战** → 干扰弹破锁半径 `flareRadius`（0.78 + ew/260，`ewSuite` ×1.12）、冷却 `flareCd`、敌方发现/开火距离 `enemyMissileRange = stealthAcq × ewRange`、敌方导弹转向 `enemyMissileTurn`（`ewSuite` ×0.90）、雷达受扰锁定惩罚 `debuffMul`。
- **协同** → 僚机伤害 `wingDmg`（`droneMother` ×1.10）、僚机射速 `wingCd`（`datalink` ×0.95），并叠加持久战役僚机老练度每级 +6%。
- 代表性实装读数（均可在机库 `实装修正` 行核对）：歼-36 锁定 ×0.85 / 机动 ×1.02 / 加力油耗 ×0.69 / 敌方开火距离 ×0.57 / 干扰弹半径 ×1.12 / 僚机伤害 ×1.19；F-47 机动 ×1.03 / 敌方开火距离 ×0.43 / 干扰弹半径 ×1.30 / 僚机伤害 ×1.20；F-35 机动 ×0.95 / 敌方开火距离 ×0.46；F-22 机动 ×1.12（全场最高）。
- 修复：F-47 66% 血量阶段现在正确置 `phase=1`（8 秒干扰减益 + 一阶段转向/速度/干扰弹冷却强化 + MQ-28 增援，不再永久锁死或每帧重复触发）；玩家干扰弹对来袭导弹的判定统一按 `105 × flareRadius`（以前导弹更新会无视半径直接丢锁）。

### 4. 持久制空战役 · 战区态势（THEATER 4.0）

- **战区状态**（`airwing.campaign`，旧档自动补默认）：`sortie` 累计架次、`day` 作战日（每 2 架次 +1）、`cycle` 周期、`control` 制空权 0–100（默认 50）、`enemyMorale` 敌士气（默认 60）、`streak / bestStreak` 连胜、`threat` 威胁等级 1–8、`wingXp / wingLevel` 僚机老练度（100 XP 升 1 级，最高 10 级，每级僚机伤害 +6%）、`log` 历史架次日志（保留最近 4 条）。
- **每架次自动生成任务包（不是固定波次）**：阶段数 `3 + (threat≥3 ? 1 : 0) + (threat≥5 ? 1 : 0)` → 3–5 阶段；威胁 `clamp(1 + floor((sortie + (cycle-1)*4)/3) + floor(max(0, control-60)/25), 1, 8)`。阶段由 7 种任务（反跑道拦截 `intercept` / 隐身蜂群 `swarm` / 空优扫荡 `sweep` / 护航空警-500 `escort` / 体系破击 `awacs` / 王牌对决 `ace` / 六代机猎杀 `boss`）按战区状态组合去重；每 4 架次或高威胁/新周期以 BOSS 收尾；环境基准按架次/周期轮转六种（黎明 / 正午 / 黄昏 / 雷暴 / 深夜 / 破晓），阶段推进时依次切换，敌机血量/数量随威胁与阶段递增。
- **胜利 / 失败如何改变战区**：
  - 胜：制空权 `+6`（S +5 / A +3）+ 满血 +2 + 护航存活 +1；敌士气下降；连胜 +1；僚机获得经验（胜场 +100 XP × 评级系数）；击落与得分正常结算。失败：制空权 `-(4 + 基地被毁 5)`，敌士气 +7，连胜清零，僚机仍获部分经验；跑道受损按 `round((100 - baseHp) × 0.12)` 扣航空零件抢修费（最低 0）。
  - **制空权到达 100%**：进入新周期 `cycle+1`，制空权重置 45%，敌士气重置 65%，威胁等级立即上升（更高难度、更长任务包），游戏不结束；**制空权跌至 0%**：重置为 12% 继续防守，同样不结束。
  - 结算页新增「战区态势」行与「继续战役 · 下一架次 →」按钮；机库右栏新增「持久制空战役 · 战区态势」面板（制空权 / 敌士气 / 累计架次 / 僚机老练度条、下一架次自动任务包预览、历史日志、起飞按钮）。
- **六阶段教学任务链保留**：原剧情空战（六阶段、S 级 23 击杀）仍可从机库进入，结算页提供「进入持久战役 · 第 1 架次」按钮；教学链结算不推进战区。
- **快捷键与操作不变**：`V/B` 切目标、`E` 超远程弹、`Q` 近距弹、右键渐进锁定、`G` 自动武器、`H` 自动防御、`Z` 僚机 ROE、`C` 干扰弹、`R` 卫星电子战、`T` 视野、`M` 战术地图、`W/A/S/D` 与 `Shift` 加力。

### 5. 验证与截图

- **空战专项 QA 23/23 通过**（`qa/v21_airwar_qa.py` → `qa/v21_qa_result.json`）：0.21.0 启动零报错、13 机型 × 8 维完整与 13 机型特性、五项派生评级分工（歼-36 制空最高 93 / F-35 突防最高 96 / F-47 感知最高 97 / 歼-16 持续 90 且生存 64）、同一类别不再只差武器；**运行时实测**：感知维改变锁定时长（歼-36 0.348 s vs 歼-10C 0.514 s）、隐身+电子战改变敌方开火距离（300 m 歼-16 被 F-35 发射而 F-47 不被发射）、能量/续航改变加力油耗与加速、电子战改变干扰弹破锁半径（124 m 处 F-47 破锁 / 歼-20 不破锁）；持久战役默认与旧档迁移、任务包 3–5 阶段去重/环境轮转/BOSS 周期、首架次动态三阶段（拦截→护航 VIP→ACE）、整场胜利推进战区与结算/继续下一架次/存档落盘、失败反扑/连胜清零/抢修扣费、100% 转生新周期与 0% 保底 12%、六阶段教学链回归、旧剧情第 3/5/6 阶段 VIP/数据链/BOSS 两阶段、僚机协同与老练度加成、机库八维条/五项派生/特性/战役面板 UI；全程 `__BP.errors` 为空。
- **地面战役 / 指挥 / 分块回归 23/23 通过**（`qa/v21_ground_campaign_qa.py`，`pass: true`）：12 条全队指令、8 条班组指令、轮盘 12 键无重叠、战术台大地图、5 座外岛与区块流式加载、性能预算与零报错全部保持。
- 构建：`node tools/build.mjs` → 19 模块、五语各 2,510 键；`BREACH_PROTOCOL.html` = **3,297,386 bytes**，sha256 `68c9d7d31c13e9bfe5c0dd2a9eafc394209b030a0efd4e068e2be27ba41ec3dc`。

**v0.21 截图（云端无头 Chromium 实拍）**

![v0.21 制空权 4.0 机库：八维派生评级、持久制空战役战区态势与下一架次自动任务包](screenshots/v21_zh_air_hub.png)
![v0.21 歼-36 八维性能条、五项派生评级、特性标签与实装修正明细](screenshots/v21_zh_air_dims.png)
![v0.21 持久战役第 1/3 阶段 · 正午护航：空警-500 青标、HUNTER F-35 与 MQ-28、69% 渐进锁定](screenshots/v21_zh_campaign_escort.png)
![v0.21 持久战役第 3/3 阶段 · 黄昏六代机猎杀：F-47 阶段干扰 -50% 锁定 6.0 s、MQ-28 增援与 F-22A 编队](screenshots/v21_zh_campaign_boss.png)
![v0.21 持久战役 A 级结算：制空权 60% → 71%（+11）、敌士气 42%、威胁 2、继续下一架次](screenshots/v21_zh_campaign_result.png)

**已知限制（v0.21）**

- 八维、派生、实装修正与战役公式均为玩法平衡数值，不是真实武器性能仿真；验证环境为无头 Chromium（SwiftShader），不宣称核显真机帧率。
- 本轮新增机库/战役/HUD 文案为中 / 英双语（`tt(zh,en)`）；fr / de / ja 下这些新文案回落中文/英文，原有五语 2,510 条词典未改动。
- 持久战役目前以空战为主体；地面海陆空多兵种战役与空战战区尚未共享同一条「制空权」进度，地面侧仍按原有战役导演／开放战区推进。

---

## v0.20.0 — 制空权 3.0 · 非对称空战（AIR SUPREMACY 3.0）

**从「更多任务」到「更好玩」：每种机型有自己的强项和短板，僚机会自己思考，战场有天气和昼夜，单机也能打体系战**

### 1. 非对称机型表（固定参数，均实际生效）

| 机型 | 定位 / Doctrine | 长处（玩法效果） | 短板 |
| --- | --- | --- | --- |
| 歼-20「威龙」 | 空优制空 · 鸭翼格斗 | 盘旋 +10%、锁定速度 +15%、机炮散布 -14%、PL-17 ×2 | 反跑道毁伤 -25%，无机载僚机 |
| 歼-35「蓝鲨」 | 隐身多用途 · 均衡 | RCS 0.04、稳定 90%、近距弹 ×6、锁定 +5% | 中距弹仅 4 枚，无超远程弹 |
| 歼-16「潜龙」 | 重型打击 · 载弹平台 | 反跑道/对地 +30%、机体 600、中距 ×6 + PL-17 ×2 | 非隐身、盘旋 -8%、更易被锁定 |
| 歼-10C「猛龙」 | 轻型格斗 · 高机动 | 盘旋 3.25 / 滚转 6.2、机炮散布 -6% | 耐久 470、中距 ×4、无超远程弹 |
| **歼-36「玄鸮」** | 六代制空 · 三发超巡 | 机体 660、RCS 0.008、巡航 47/军推 58/加力 74 m/s、盘旋 3.08、锁定速度 +20%、PL-17 ×4、内置 GJ-11 ×2 | 近距弹 4 枚、反跑道 -10% |
| **F-47「幽灵」** | 六代制空 · 电子战/无人协同 | RCS 0.012、JATM 400 m、AIM-174B ×2、内置 MQ-28 ×2、干扰弹 10、敌锁定时间 +10% | 反跑道 -15%，依赖电子战与僚机 |
| F-35A「闪电 II」 | 隐身打击 · 反跑道专精 | 反跑道毁伤 +25%（单机 63%）、低 RCS 隐蔽突防、可指挥 MQ-28 | 盘旋 -10%、近距弹 2 枚、机炮 400 发、干扰弹 6 |

- 新增 **歼-36 六代机**：无尾菱形翼身融合 + 两侧 DSI 进气道 + 背部隆脊 + 三发扁平喷口（左右 + 中央三条尾焰），360° 可从机库检视，`j36` 研发 180 XP / 90 零件解锁；科技树共 9 项。
- 超远程弹 **E**：歼-20 / 歼-16 / 歼-36（PL-17）与 F-47（AIM-174B）可在远距发射，自动模式也会在不可逃逸区外择机打；雷暴 / 黄昏会缩短 BVR 可用距离。
- 第 1 波重做为 F-35A 反跑道突防：单机一次布撒打掉 63% 跑道完整度（100→37→0），两架漏防即告负；F-35 空战弱，必须优先击落 `STRIKE` 标记目标。

### 2. 僚机自主性与 ROE 指令（Z 切换）

- 我方每架带 2 架 GJ-11 / 研发后 4 个槽位；敌方 F-47 与 F-35 编队携带 MQ-28。僚机有有限弹药（6 发，带 CD）、4 枚干扰弹与独立规避逻辑。
- **四种 ROE**（按 Z 循环，HUD 与战术地图同步显示）：
  - **自主交战**：按威胁评分选敌——优先基地突防机、猎杀空警-500 的 HUNTER、逼近长机的敌机；
  - **护航贴身**：回到长机两翼，只在敌机逼近/锁定长机时开火；
  - **集火长机目标**：只打玩家 `V/B` 选中或锁定的目标；
  - **自由猎杀**：前出优先猎杀敌方预警机、猎手与残血目标。
- **敌方无人机也有算法**：MQ-28 主动占位在玩家与长机（F-47 / F-35A）之间，优先拦截瞄准长机的威胁，不再只是跟飞靶子。

### 3. 环境与天气（六波各不相同）

| 波次 | 环境 | 影响 |
| --- | --- | --- |
| 1 | 黎明 · 能见度良好 | 常规 BVR |
| 2 | 正午 · 晴空 | 常规 BVR |
| 3 | 黄昏 · 逆光 | BVR 锁定距离 -5% |
| 4 | 雷暴 · 低能见度 | BVR 锁定距离 -12%，镜头随乱流抖动，云层压低 |
| 5 | 深夜 · 月夜 | 月夜突击 E-7A 体系破击 |
| 6 | 破晓决战 · 晨光 | 与 F-47 + MQ-28 编队最终决战 |

### 4. 单机体系操作与 HUD

- `V / B` 循环切换目标（手动优先于自动），`G` 自动武器开关（自动锁定→发射 BVR，冷却期自动补 Q 近距弹 / E 超远程弹，雷暴中仍按实际 BVR 距离判断），`H` 自动防御（被锁时自动拉干扰弹并告警），`T` 切换标准/望远/广角 FOV，`M` 开合全屏**战术地图**（AEGIS-7 基地、VIP、按角色彩绘制的敌机、僚机、来袭导弹、BVR 环与图例），`E` 手动超远程弹，`Z` 僚机 ROE，`C` 手动干扰弹。
- 顶部状态行与模式条分层显示：机体/弹药/雷达状态行居上，环境、僚机数量、ROE、自动武器 ON/OFF 居下；左侧目标栏下方模式条实时反映当前 G/H/ROE/视野/地图与天气；`hudExtra` 同步显示自动武器、自动防御与天气修正。
- 结算 UI 升级为「空战 3.0 结算 // AIR SUPREMACY 3.0 AFTER-ACTION」，保留 S/A/B/C 评级、基地完整度、VIP 存活与分数门槛。

### 5. 验证与兼容

- 空战专项 QA **27/27 通过**（`qa/v20_airwar_qa.py` → `qa/v20_qa_result.json`）：版本 0.20.0、13 机型、9 项研发、歼-36 规格与三尾焰模型、非对称 mods、研发解锁、4 僚机、敌方 MQ-28、`f47` 僚机、6 种环境与乱流、雷暴 380 m 不能锁而晴天能锁、渐进锁定、G 自动 BVR 发射/重弹、E 手动与自动超远程、H 自动防御放弹、V/B 与 M/T/Z 切换（含地图 canvas）、中断恢复、4 机自主选敌/有限弹/ROE 三态切换/规避放弹、MQ-28 护航、F-35 两次 63% 炸毁跑道失败、VIP 损失扣分、E-7A 数据链瘫痪、F-47 两阶段与 MQ-28 增援、六波歼-36 S 级结算（24,340 分、23 击杀）与主题恢复。
- 战役 / 指挥 / 大地图分块回归 **20/20 通过**（`qa/v20_campaign_qa.py`，`pass: true`）：版本 0.20.0、启动零报错、4 战术指令、8 班组指令、烟幕 / 掘壕 / 斩首 / 设伏 / 班组指令 / 指挥轮盘 12 键无重叠 / 战术台大地图 / 分块加载（4 块、lastBuildMs 0.1）等全部保持。
- 旧存档兼容：`save.airwing` 结构扩展不破坏旧档；研发树新增项按默认未解锁处理。

**v0.20 截图**

![v0.20 空战指挥中心：J-36 选中、9 项研发、非对称任务链](screenshots/v20_zh_air_hub.png)
![v0.20 正午晴空：歼-36、G 自动武器 ON、66% 锁定中、模式条与告警条分层](screenshots/v20_zh_day_auto.png)
![v0.20 雷暴 + M 战术地图：BVR 环缩短、敌我态势与图例](screenshots/v20_zh_storm_map.png)
![v0.20 歼-36 黄昏 AEGIS-7 跑道滑跑起飞：三发尾焰与 HUD](screenshots/v20_zh_j36_runway.png)
![v0.20 破晓决战：F-47 + F-22A + MQ-28 与 4 架 GJ-11 僚机混战](screenshots/v20_zh_boss_combat.png)
![v0.20 空战 3.0 六阶段 S 级结算：歼-36、24,340 分](screenshots/v20_zh_air_result.png)

**已知限制（v0.20）**

- 空战 3.0 新增文本提供中 / 英双语，fr/de/ja 下新文本回落（原 2,510 条五语词典未改动）。
- doctrine 数值、F-35 63% 反跑道毁伤、僚机威胁评分与 ROE 均为玩法平衡设计，不是实装武器性能仿真。
- 验证环境为无头 Chromium（SwiftShader）；v0.20 六张截图均由冻结模拟后的真实游戏画面截取。

---

## v0.19.0 — 制空权 2.0 · AIR SUPREMACY 2.0（六阶段任务空战）

**解决「空战没啥可玩度」：从绕圈清怪 → 有目标、有角色、有战术决策的空战模拟**

| 阶段 | 任务 | 敌方编成 | 目标与机制 |
| --- | --- | --- | --- |
| 01 | 拦截 · 要地防空 | 2× F/A-18E 突防机 | 从北面 473–491 m 直扑 AEGIS-7 跑道，距跑道 62 m 投弹；每次命中基地完整度 -50，归零立即失败（D 级 · 跑道被毁）。无伤拦截 +700。 |
| 02 | 护航反制 · 无人机蜂群 | 2× F-35A + 3× MQ-28 | 隐身长机带无人僚机，MQ-28 无干扰弹但更灵活；隐身机被锁定会放干扰。 |
| 03 | 护航 · 保卫空警-500 | 2× HUNTER F-35A + 2× MQ-28 | 友军 VIP 5200 HP 在 160×120 m 椭圆航线盘旋；HUNTER 绕过玩家专打 VIP（导弹可被 `C` 干扰 / 拦截），空警-500 被击落扣 1000 分并令敌隐身机在 260 m 外从雷达消失，结算失去目标达成。 |
| 04 | 双机王牌 · 能量对决 | 2× ACE F-22A「赤隼 / 夜枭」 | 血量 ×1.28、反应更快、被玩家咬尾 220 m 内急转脱离、来袭导弹有概率放干扰、锁定耗时更长。 |
| 05 | 体系破击 · 猎杀预警机 | E-7A + 2× F-22A + 2× F-35A | E-7A 提供数据链：敌方导弹射程 385 m、装填 ×0.8、转向 ×1.14、散布更小、机炮判定更宽；击落 +800 并触发 10 s「敌数据链瘫痪」——剩余敌机导弹装填变慢、精度下降、玩家锁定速度恢复。 |
| 06 | ACE · 六代机猎杀 | ACE F-47 + 2× F-22A + 2× MQ-28 | 击落 F-47 即瓦解编队（其余溃散不计杀）。66% 血量：`雷达受扰 · 锁定 -50%` 8 s + 召唤 2 架 MQ-28 增援；32% 血量：盘旋 ×1.18、速度 ×1.16、导弹冷却大幅缩短。 |

**本次新增的操作与战术层**

- **按住右键渐进锁定**：准星指向 360 m 内（受研发/机型影响）敌机并按住鼠标右键，锁定环从 0% 涨到 100% 后自动发射 PL-15（装填期间保持锁定，冷却结束即发）；松开右键锁定条快速回退。锁定时长按目标 RCS、ACE/BOSS、AWACS、是否处于规避、数据链状态动态计算。非制空权模式（战役）保留旧版右键即时发射。
- **加力燃料**：`Shift` 加力不再无限；约 8.7 秒耗尽，松开后缓慢回充（空中约 19 s 回满），耗尽时告警并退出加力。能量管理成为狗斗决策：何时开加力逼近、何时收油门省燃料。
- **机炮前置准星**：黄色圆圈 + 10 字为带目标速度提前量的射击点，靠近目标时显示，配合 30 mm 机炮连射后坐与散布使用；`A/D` 在空战模式提供空中急转修正（鼠标精瞄 + 键盘破转）。
- **敌机 AI 升级**：不再是固定绕玩家 120 m 的靶子。突防机沿航线直扑基地；猎手绕 VIP 225 m 并优先发射对 VIP 导弹；AWACS 走 8 字航线；所有非 AWACS 敌机会在被咬尾（<220 m 且机头指向玩家）时急转脱离、检测到来袭导弹时破转规避（含 MQ-28 无干扰弹但可机动）、隐身机/ACE 对来袭导弹放干扰；BOSS 两阶段强化；增援写入同一波次计数，击落 BOSS 立即判胜。
- **战术 HUD**：`#awHud` 与步兵/载具 HUD 分层：3D 目标框（颜色区分敌人 / 锁定中 / 锁定完成 / 隐身 / 屏外）、目标类型标签（STRIKE / HUNTER / ACE / AWACS / 6TH-GEN）、距离、血条、锁定环、Q 近距弹提示；空警-500 青色框与血条（受击变红闪烁）；忠诚僚机绿色菱形；来袭导弹红色 ⚠ 与屏外箭头；机炮前置圈；逐帧伤害数字；右下雷达（航向朝上，R=500 m，VIP 丢失后 300 m）；顶部告警条（导弹来袭数量 / 方向 / 距离、AEGIS 基地完整度、突防机距跑道、空警-500 剩余 HP、敌数据链 ONLINE/瘫痪、雷达受扰、卫星电子战就绪/持续）；阶段简报卡（5.4 s 自动收起）。
- **结算与评级**：新增「基地完整度 / 护航」行、失败原因 `base_destroyed` 与 `vip_lost` 提示；`objectivesOk = baseHp≥100 && !vipLost`；S 级要求胜、机体耐久 ≥50%、分数 ≥14500 且目标达成。
- **兼容性**：旧版 v0.18/v0.17 存档结构不变，`settings › 存档同步` 导出 / 导入 / 备份 / 旧档迁移全部保留；空战 hub 新增「六阶段任务链」卡片并更新操作提示。

**新增截图**

![v0.19 空战指挥中心：六阶段任务链](screenshots/v19_zh_air_hub.png)
![v0.19 渐进锁定 HUD：目标框、锁定环、机炮前置圈、雷达、阶段卡](screenshots/v19_zh_lock_hud.png)
![v0.19 要地防空拦截：双 F/A-18E 突防，顶部告警条与基地告警](screenshots/v19_zh_strike_defense.png)
![v0.19 第 3 关护航：空警-500 青色框、HUNTER 标签与 VIP 血条](screenshots/v19_zh_escort_vip.png)
![v0.19 第 6 关 BOSS 战：F-47 两阶段与电子干扰告警](screenshots/v19_zh_boss_combat.png)
![v0.19 空战 2.0 六任务全清 S 级结算](screenshots/v19_zh_air_result.png)

**已知限制（v0.19）**

- 空战 2.0 新增界面文本提供中 / 英双语；法语 / 德语 / 日语界面下新文本回落中文或英文（原有 5 语 2,510 条词典未改动）。
- 所有任务数值、锁定时长、基地 50% 扣血与 BOSS 阶段阈值为玩法平衡设计，不是实装武器性能仿真。
- 验证环境为无头 Chromium（SwiftShader）自动化 20 项空战 QA + 20 项战役回归；真机手感仍以本机浏览器实测为准。

---

## v0.18.0 — 制空权 · AIR SUPREMACY（纯空战独立板块）

**新增内容**

- **独立空战板块「制空权」**：主菜单 `03 制空权` 或行动中心侧栏 `制空权 AIR-05`。纯空战模式 6 波递增编队（第 1 波 2×F/A-18E → 第 6 波 ACE F-47 + 2×F-22A + 2×MQ-28），击落 AWACS 可加分并延迟增援；空域半径 720 m、高度 760 m。
- **固定机场与跑道起降（v0.18 历史；v0.24 已扩建为 624 × 48 m 真实比例机场）**：AEGIS-7 空军基地主跑道 01（旧版 132 m × 8.2 m）、滑行道、中线/入口标线、边灯、PAPI、加固机堡、机库、塔台与风向袋。歼-20 停在跑道南端，**必须滑跑起飞**：按住 `W` 加满油门，速度达到 112 km/h（`Vr`，各机型固定表不同）后鼠标上抬或接近跑道末端自动拉起离地；空中按 `F` 启动自动 ILS（先飞北侧进近点 -318 m / 高 64 m，再沿中线下滑接地、滑跑减速），停稳前先整备（机体 +42%、机炮/导弹/干扰弹补满、僚机恢复、电子战冷却 -8 s），按 `W` 可再次起飞，滑回停机坪按 `F` 离机。战役模式中停在 AEGIS 的歼-20 同样走跑道滑跑起飞。
- **东西两大阵营 12 机型（不使用国家名称）**：东方空天力量 — 歼-20「威龙」、歼-35「蓝鲨」、歼-16「潜龙」、歼-10C「猛龙」、攻击-11「利剑」无人僚机、空警-500；西方联合航空队 — F-47「幽灵」六代机（NGAD 预览，研发生效前标注 HOSTILE/PREVIEW）、F-35A、F-22A、F/A-18E、MQ-28「幽灵蝠」无人僚机、E-7A「楔尾」预警机。所有外形为程序化生成的近似公开航展气动外形（超椭圆截面翼身融合机身、鸭翼/大后掠梯形翼/三角翼、DSI 鼓包+梯形进气唇口+暗色进气道、外倾双垂尾/平尾、锯齿喷口、座舱盖与飞行员剪影、起落架、挂架导弹、面板线贴图与低可视星徽）；F-47 采用无尾宽体+鸭翼+二元喷口。**说明：这是程序化近似建模，不是工业级 1:1 CAD 复刻；隐身与飞行参数为基于公开资料的固定估算表，用于玩法平衡。**
- **固定飞行性能表**（`BP.AIRCRAFT`，节选）：歼-20 巡航 151 / 军推 187 / 加力 238 km/h（游戏内换算）、`Vr` 112 km/h、盘旋 2.75、滚转 5.2、稳定性 86%、30 mm 机炮 480 发（后坐 0.0014 rad/发，恢复 4.2）、PL-15 ×6 + PL-10 ×4、RCS 0.05、干扰弹 8；歼-35（RCS 0.04、稳定 90%、加力更快）；歼-16（机体 600、重挂载）；歼-10C（盘旋 3.25、最灵活）；F-47（机体 640、加力 72、内置 2 架僚机、RCS 0.012）。机炮连射会累积后坐角并短暂降低瞄准精度（稳定性越高恢复越快），升级「飞控增稳软件包」后坐 -28%。
- **机库—维修—研发体系**：每次出击按胜负与机体完整度磨损耐久（胜 6%+，败 26%+，隐身维护 -30%），机库可消耗航空零件维修；8 项研发：歼-10C（30 XP/20 零件）、歼-16（50/30）、歼-35（80/40）、飞控增稳（60/30）、隐身涂层维护（70/35）、忠诚僚机 2×攻击-11（90/45，每 2.7–3.6 s 自动发射追踪弹）、卫星电子战（100/50，`R` 12 s 压制敌方雷达/导弹制导、大幅延缓敌开火并破除来袭锁）、F-47 预览（200/100）。
- **新增敌机 AI**：会真正进行能量盘旋、咬尾、超调脱离、边界回中、AWACS 8 字航线、隐身机干扰弹破锁、发射追踪空空导弹与航炮；修复了 v0.17 及以前敌方空空导弹无法命中飞行器、导弹引信过短的问题（现导弹近炸直接命中按全额结算）。
- **存档/配置同步**：`设置 › 存档同步 / SAVE SYNC` 第三页。当前存档摘要 8 格、导出 `.json`（并尝试复制剪贴板）、文件选择/文本域导入、自动备份恢复（每次写档前自动保存上一份有效存档到 `breach_protocol_save_v1_backup`）。导入接受 v0.18 导出包或旧版裸存档（含进度、等级、部署/失败次数、小队编制等；旧档无 `airwing` 字段时自动补默认空战档案，**不会**覆盖你的战役进度）。空战经验/零件/机体耐久独立存在 `save.airwing`，与战役共用同一存档键并随导出一起迁移。
- **喷气机 HUD 与操作**：进入座舱后自动隐藏步兵生命/武器/特种小队面板，仅保留目标栏、小地图与机型 HUD（机型、状态、速度 km/h、高度、油门、机炮/中距/近距弹/干扰弹、锁定、后坐角、稳定性%、航向机炮与导弹提示）。键位：`W/S` 油门，`Shift` 加力，`A/D` 前轮转向（地面）/滚转（空中），鼠标看，左键 30 mm 机炮，右键 BVR（PL-15/AIM-120/PL-17 等），`Q` WVR（PL-10/AIM-9X 等），`C` 干扰弹，`R` 卫星电子战（需研发），`F` 自动进近/离机，`Esc` 暂停（空战中可「返航并结算」）。
- **立体空间玩法**：制空权模式把战场从地面扩展到 720 m 半径 / 760 m 高度的三维空域；战役中可在 AEGIS 登机沿跑道起飞执行空袭/制空，配合原有 600×540 m 大地图、5 座外岛分块流式加载、游泳/潜泳与载具作战。
- **回归验证**：v0.17 全部 20 项战役/指挥/大地图/分块回归用例在 v0.18 构建上继续全部通过（`qa/v18_campaign_qa_result.json`，`pass: true`）；新增空战自动试飞验证滑跑起飞、六波通关、研发/维修/僚机/电子战、敌方导弹命中与自动降落整备。
- **语言**：五语框架与原有 2,510 条中/英/法/德/日词典保持不变；v0.18 新增的制空权/存档同步界面为中文 + 英文双语（`fr/de/ja` 下新界面回落中英双语，后续版本可继续补齐词典）。

**v0.18 截图**

![v0.18 制空权 hub：东西阵营 12 机型与研发维修](screenshots/v18_zh_airwing_hub.png)
![v0.18 歼-20 在 AEGIS-7 跑道待命](screenshots/v18_zh_runway.png)
![v0.18 歼-20 特写](screenshots/v18_zh_j20_closeup.png)
![v0.18 歼-35 特写](screenshots/v18_zh_j35_closeup.png)
![v0.18 F-47 六代机特写](screenshots/v18_zh_f47_closeup.png)
![v0.18 空战第 3 波交战：锁定 F-22A](screenshots/v18_zh_air_combat.png)
![v0.18 空战结算：S 级](screenshots/v18_zh_air_result.png)
![v0.18 设置 › 存档同步](screenshots/v18_zh_save_sync.png)

---

## v0.22.0 — 六代双雄 / 七代验证机与 24 项研发树（AIR SUPREMACY 4.1）

> 针对「中国只有一架六代机 / 美国六代机自动压过中国 / 中国无人僚机太弱 / 战机贴脸会撞 / 研发项太少 / 加入七代机」六点诉求的整轮升级。机队 13 → **19 机型**，研发 9 → **24 项 / 4 分支**，全部接入现有八维性能、派生评级、僚机、HUD、机库与持久制空战役。

### 1. 机队扩充：东方三款六代 vs 西方两款六代

| 机型 | 阵营 / 代际 | 定位与专长 | 派生评级（制空 / 突防 / 感知 / 生存 / 持续） |
| --- | --- | --- | --- |
| 歼-36「玄鸮」 | 东 / 六代 | 三发超巡、内置 2 僚机、重弹制空 | 93 / 90 / 95 / 86 / 94 |
| **歼-50「玄隼」**（新） | 东 / 六代 | 无尾兰姆达翼 + 双发二维矢量 + 全动翼尖；高机动制空（八维：隐88 感95 能98 动97 电88 挂86 续90 协92） | **94** / 90 / 92 / 90 / 90 |
| **歼-36B「玄鸮」双座指挥型**（新，游戏内衍生） | 东 / 六代 | 双座任务官 + 机背保形 EW/数据链脊；空中指挥所（隐84 感99 能97 动84 电96 挂96 续95 协99） | 93 / 93 / **98** / 89 / **96** |
| F-47「幽灵」 | 西 / 六代 | 重型制空 / 电子战 / 无人协同，隐身与生存最强 | 91 / 92 / 97 / **94** / 90 |
| **F/A-XX「海影」**（新） | 西 / 六代 | 舰载多用途，感知融合 / 航电均衡（隐91 感96 能94 动93 电90 挂88 续92 协94） | 93 / 91 / 94 / 91 / 92 |

**平衡不是单边压制：** 歼-50 制空 94 高于 F-47 的 91 与 F/A-XX 的 93，歼-36B 感知 98 高于 F-47 的 97；但 F-47 生存 94 / 隐身 95 / 感知 97、F/A-XX 的均衡指数与舰载特性仍压过部分东方项。六代机共 **东 3（全部可驾驶）对西 2（F-47 / F/A-XX 均可驾驶或敌役）**。

### 2. 七代机（概念 / 技术验证机，双方可对抗）

| 机型 | 阵营 | 定位 | 派生（制空 / 突防 / 感知 / 生存 / 持续） | 特性 |
| --- | --- | --- | --- | --- |
| **TD-7E「苍穹」** | 东 / 七代验证机 | 自适应变循环 + AI 副驾驶 + 定向能反导；制空与持续最高 | **97** / 96 / 98 / 95 / **97** | adaptiveEngine, supercruise, tailless, aesa, droneMother, sensorFusion, ewSuite, aiCopilot, directedEnergy, quantumDatalink |
| **TD-7W「天罚」** | 西 / 七代验证机 | 隐身 97 / 电子战 99；感知与生存最高 | 95 / 96 / **99** / **96** / 95 | 同上 10 项 |

- **现实声明：** 游戏内与机库描述均写明「现实尚无服役第七代战斗机；本机为游戏内技术验证机概念，参数为平衡设定，不代表真实型号」。
- **七代机专属：** 自适应变循环（加速 ×1.06、极速 ×1.05、加力油耗 ×0.80、加力回充 ×1.12、磨损 ×0.92）、AI 副驾驶（锁定 ×0.90、装填 ×0.88）、量子数据链（锁定 ×0.96、装填 ×0.95、僚机伤害 ×1.12、僚机冷却 ×0.86、干扰削弱 ×0.90）、**定向能反导**（每 5.5 s 自动烧毁 95 m 内来袭的敌方制导导弹，使其失去制导并触发青色闪光与提示）。
- **对抗：** 东方 TD-7E 制空 97 高于西方 TD-7W 95；西方 TD-7W 感知 99 / 生存 96 / 隐身 97 高于 TD-7E；双方各有专长，且均可由玩家驾驶或作为敌人。

### 3. 中国无人僚机补强：GJ-11 上调 + FH-97A「玄蜂」

| 机型 | 定位 | 派生（制空 / 突防 / 感知 / 生存 / 持续） | 关键参数 |
| --- | --- | --- | --- |
| 攻击-11「利剑」（补强） | 东 / 隐身无人僚机 | 71 / 74 / 80 / 74 / 73 | HP 250、装甲 0.18、RCS 0.026、改进中距弹 112 伤害 ×3 · 175 m · 锁定 0.13s、干扰弹 3 |
| **飞鸿-97A「玄蜂」**（新，AI 僚机） | 东 / 高端无人僚机 | **82 / 81 / 88 / 81 / 80** | 隐身无人 UCAV，传感器融合 + 数据链；HP 300、中距弹 132 伤害 · 175 m |
| MQ-28「幽灵蝠」 | 西 / 无人僚机 | 58 / 59 / 65 / 60 / 57 | 未改动（廉价蜂群定位） |

- 研发 **FH-97A**（需先完成忠诚僚机）后，东方阵营出击时僚机由 GJ-11 自动换装为 **FH-97A**（HP 300×协同/蜂群加成、伤害 ×132/95、装填更短、干扰弹 4）。
- 研发 **蜂群战术**（需 FH-97A）后僚机 +1、上限 5 架，5 号槽位 `[0, −34]`；东方满研发可为 5 架 FH-97A（HP 408）。
- 西方 MQ-28 保持既有定位，不因东方研发换装。

### 4. 研发树 9 → 24 项 / 4 分支（带前置，逐项真实生效）

| 分支 | 项目（前置） | 真实效果 |
| --- | --- | --- |
| 制空机型 (10) | 歼-10C 30/20；歼-16 50/30；歼-35 80/40；歼-36 180/90；**歼-50** 150/70 (歼-36)；**歼-36B** 220/110 (歼-36)；F-47 预览 200/100；**F/A-XX** 170/85 (F-47)；**TD-7E** 320/160 (歼-36 + 歼-50)；**TD-7W** 340/170 (F-47 + F/A-XX) | 解锁对应机型 |
| 武器与动力 (3) | 超远程弹双联挂架 110/55；中距弹智能装填 100/50；高过载抗荷训练 90/45 | 重弹 +2 & 装填 ×0.82；BVR/WVR 装填 ×0.85；转向效率 ×1.04 |
| 航电与电子战 (5) | 飞控增稳 60/30；氮化镓 AESA 130/60；下一代隐身吸波涂层 150/70；卫星电子战 100/50；**双星组网电子战** 160/80 (卫星电子战) | 机炮后坐 ×0.72 / 散布 ×0.80；锁定 ×0.88 / 标记距离 ×1.10；敌方开火距离 ×0.90 / 敌导弹转向 ×0.94；EW 12s/38s → **16s/28s** |
| 僚机与后勤 (6) | 忠诚僚机 90/45；**飞鸿-97A** 120/60 (忠诚僚机)；**蜂群战术** 140/70 (FH-97A)；机体加强件 120/65；隐身涂层维护 70/35；**自动维修机械臂** 100/50 (隐身维护) | 僚机 2 架 / FH-97A 换装 / 僚机 +1 上限 5 & 耐久 ×1.15；出战 HP ×1.12 & 磨损 ×0.80；磨损 ×0.70；维修费 ×0.75（与隐身维护合计 ×0.5625）& 磨损再 ×0.85 |

- 所有研发项带 `req` 前置检查：未满足时按钮置灰显示「需前置研发」，`research()` 返回中文原因。
- `AirWar.techMods()` 聚合全部修正，实际接入：`updateJet`（转向、散布、锁定、后坐、BVR/WVR/重弹冷却）、`AirWar.start`（HP/重弹）、`onLanded`（重弹补满）、`finish`（磨损）、`repairCost`（维修费）、HUD 标记距离、卫星 EW 时长/冷却、敌方开火距离与导弹转向、僚机数量/型号/耐久/伤害/冷却。旧存档自动补 `hull` 新机型 100，保留旧 `researched` 键。

### 5. 反撞机安全间距与敌机 AI

- **更大想定间距：** 普通敌机盘旋半径 190 m（MQ-28 152 / BOSS 176 / ACE 184），玩家距敌 <132 m 立即触发远离方向 break。
- **硬分离气泡：** 玩家 118 m（对突防机 88 m）、友军 AWACS 74 m、玩家僚机 66 m、其他敌机 55 m；侵入即沿反方向推开并转向。
- **机炮/出生距离：** 敌机机炮射程由 86 m 扩至 210 m（安全间距外仍可开火）；常规出生 R=540+ 且距玩家至少 390 m（BOSS 430 m）。七代敌机导弹速度 84 / 伤害 1120 / 转向 1.02 / 机炮 28。
- **实测：** 单机 30 s 盘旋最低间距 **118.2 m**、平均 **165.2 m**（最大 206 m）；55 m 强制贴脸 2 s 内被推回 **118.6 m**；5 机多接触 8 s 两两最小间距 **55.1 m**、对玩家最小 **155.6 m**；战役/剧情波次出生距离全部 ≥300 m（设计 ≥390 m）。
- **HUD / 机库：** 机队卡片显示 `7TH GEN` / `6TH GEN` / `UCAV` 标签；当前座机面板新增「定向能反导 半径 95m / 冷却 5.5s」与研发乘数（锁定 / 装填 / 敌方开火距离），重弹显示 `count + (研发加成)`，僚机行显示实际型号（MQ-28 / FH-97A / GJ-11）、数量与卫星 EW 时长/冷却。

### 6. 高威胁战役编制

- 扫荡阶段（`sweep`）：威胁 ≥5 编入 **F/A-XX**；威胁 ≥7 再编入 **TD-7W**。
- BOSS 阶段：威胁 ≥7 时 BOSS 由 F-47 替换为 **ACE · TD-7W「天罚」七代技术验证机**（HP ×1.16 基数，保留 66% / 32% 两阶段增援与雷达干扰，描述与战术提示同步更新）。
- 威胁 <7 的 BOSS 与六阶段教学关第 6 波仍为 F-47；第 3/5 波 VIP 与 AWACS 逻辑不变。

### 7. 验证与截图

- **空战专项 QA 37/37 通过**（`qa/v22_airwar_qa.py` → `qa/v22_qa_result.json`）：0.22.0 启动零报错；19 机型建模/八维/特性标签全通过；东 3 西 2 六代与东/西七代阵容；派生评级期望值逐项核对；六代非单边压制；GJ-11→FH-97A→MQ-28 阶梯；研发 24 项 / 4 分支 / 前置拦截（7 个前置未满足项全部拒绝）与 14+10 项依序研发通过；`techMods` 17 项数值核对；**运行时实测**：全研发 HP ×1.12（10349）、重弹 +2（6）、5 架 FH-97A（408 HP）、AESA 锁定 −12%（0.407→0.358 s）、Sat-EW2 16s/28s（基础 12s/38s）、维修 25→19→15、FH-97A 伤害 ×1.178；TD-7E/TD-7W 定向能反导拦截（冷却 5.5s 内第二发不拦截，冷却重置后再拦截）、歼-36 不拦截；安全间距盘旋/强制贴脸/多机分离；高威胁 F/A-XX 与 TD-7W 编制、TD-7W BOSS 两阶段；战役胜利/继续/失败/100% 转生/0% 保底、六阶段剧情与第 3/5/6 波回归、僚机协同老练度、机库 19 机型 / 24 研发 / 4 分支头 / 前置置灰 UI；全程 `__BP.errors` 为空。
- **地面战役 / 指挥 / 分块回归 20/20 通过**（`qa/v22_ground_campaign_qa.py` → `qa/v22_ground_qa_result.json`）：12 条全队指令、8 条班组指令、轮盘 12 键无重叠、战术台大地图、5 座外岛与区块流式加载、性能预算与零报错全部保持。
- **构建：** `node tools/build.mjs` → 19 模块、五语各 2,510 键；`BREACH_PROTOCOL.html` = **3,347,202 bytes**，sha256 `2bd3440f5df40815d3548ce90eb7476ebe52bbc08bc553225eaccec9596dd6e4`。
- **QA 发现并修复的真实缺陷：** 机库 `selectedHTML()` 中 `tech` 仅在内部 IIFE 声明，导致重弹行与僚机行在渲染时抛出 `tech is not defined`；已提升到函数顶层，机库在 19 机型 / 全研发状态下正常显示。

**v0.22 截图（云端无头 Chromium 实拍）**

![v0.22 空战作战中心 4.1：19 机型机队、三款东方六代、F/A-XX、TD-7W 与 24 项四分支研发](screenshots/v22_zh_air_hub.png)
![v0.22 当前座机 TD-7E 七代验证机：八维条、五项派生、10 项特性、定向能反导与实装修正](screenshots/v22_zh_selected_td7e.png)
![v0.22 研发树 24 项 / 4 分支：制空机型 10 项、前置状态与已完成状态](screenshots/v22_zh_research_tree.png)
![v0.22 威胁 8 战役第 3/5 阶段空优扫荡：编队含 F/A-XX 与 TD-7W「天罚」，锁定 29%](screenshots/v22_zh_high_threat_sweep.png)
![v0.22 威胁 8 战役第 5/5 阶段：ACE TD-7W「天罚」七代验证机 BOSS 与增援编队](screenshots/v22_zh_td7w_boss.png)
![v0.22 机载定向能反导拦截成功：来袭导弹导引头烧毁（冷却 5.5s）](screenshots/v22_zh_td7e_de.png)

**已知限制（v0.22）**

- 歼-36B、歼-50、F/A-XX、TD-7E、TD-7W 的外观仍为程序化生成的三维近似建模（翼身融合/兰姆达翼/无尾翼/矢量喷口等特征为近似表达），不是工业级 1:1 CAD 复刻；七代机为明确标注的概念设定，现实中无服役七代机。
- 各新增机型八维、派生、mods、FH-97A 与高威胁编制均为玩法平衡数值，不代表真实武器性能。
- 新增文案走 `tt(zh,en)`，fr/de/ja 下回落英文/中文；原有五语 2,510 条词典未改动。部分旧机型 `doctrine` 字段仍为中文（v0.21 遗留），英文界面会显示中英混排。
- 验证环境为无头 Chromium（SwiftShader），不宣称核显真机帧率；BOSS 测试时的近地巨型地形面为相机贴近山体的环境遮挡，非新增模型缺陷（截图已将 BOSS 移至开阔空域）。

---

## v0.23.0 — 制空权 4.2 · 体系化支援：预警机数据链 / 双机护航 / 蜂群齐射 / 降落整备再起飞（AIR SUPREMACY 4.2）

> 单文件 `BREACH_PROTOCOL.html`（3,374,360 bytes，sha256 `e802413c1334b7cb0a0575a5b428cdb3e2eb384961e7d8a38a20185dee68a738`，19 个模块，五语词典各 2,510 条；`VERSION = 0.23.0`）。

### 1. 修复：战斗机 ILS 降落后无法再次起飞

- **根因**：旧版 `updateJetLanding` 在触地后以 11.5 m/s² 减速，停在中段 `z≈-93.2`，距跑道南端仅约 35 m；而歼-20 滑跑从 0 到抬轮速度 Vr 31 m/s 约需 81 m。玩家按住 W 只会滑到跑道尽头被刹停，`airState` 始终为 `ground`，无法再次升空。
- **修复**：滑跑减速度改为 8.0 m/s²，并限制在跑道南端前 `RW.zStart - 0.6 ≈ -58.6` 停稳；停稳后进入 1.85 s 的 `turn` 相位自动 180° 调头，回置 `x=-26, z=-58.6, yaw=π`（面向跑道北端）并调用 `AirWar.onLanded` 完成机库整备；同时恢复机体 +42%、机炮 / 中距 / 近距 / 干扰弹 / 加力燃料，并恢复存活与阵亡的僚机、友军护航机（满血满弹）。
- **再次起飞**：地面按住 W 时发动机自动重启并提示；滑跑速度达到 Vr 并保持 0.22 s 后自动抬轮（`_vrHold`），无需手动拉杆；`nearEnd` 改为按航向双向判断，避免南向北起飞被误判。
- **地面牵引**：在跑道 / 停机坪任意位置按 **B**，由地勤 1 帧内牵引回起飞位（`x=-26, z=-58.6, yaw=π`），速度与油门清零。
- **视觉整理**：`airState === 'ground'` 停放期间，僚机与友军护航机收入机库（`root.visible=false`），不再遮挡跑道镜头；地面起飞后自动出现并恢复编队。HUD 地面状态行更新为「W 油门滑跑(≥xx km/h 自动抬轮) · A/D 转向 · B 牵引回起飞位」。

### 2. 预警机支援（常驻，不再只是任务目标）

- 每次 `AirWar.start` / `startCampaign` 生成常驻友军预警机：东方座机为 **空警-500**（`kj500`），西方座机为 **E-7A**（`e7`），HP 5200，在 `(140,195,-320)` 附近椭圆盘旋；`AirWar.awacs` 独立于旧版 `vip` 目标（护航关 `vip` 复用同一架，不再重复生成）。
- **数据链效果**（全部真实接入运行时）：
  - 雷达探测与标记范围 **+22%**（`awacsOnline()` 乘 1.22），雷达读数取整显示（修复旧版长浮点 `638.46666...`）。
  - 所有目标 BVR 锁定时间 **×0.90**（`awacsLockMul`）。
  - 每 11 秒按威胁评分选择 `awacsMark`：预警机 ×0.45、未投弹反跑道突防机 ×0.40、护航关猎手 ×0.50、BOSS ×0.62、无人机 ×1.15；被标记目标锁定 **×0.78**，并作为僚机与友机评分里的高优先级目标（×0.62 / ×0.72）。
  - 来袭导弹告警距离 **95 → 132 m**（预警机离线恢复 95 m）。
  - 换波时 `clearEnemies()` 立即清空旧 `awacsMark`，新一波 0.1 s 内重新建立火控级航迹，不再残留上一波目标。
- **HUD / 地图**：顶部告警条新增「预警机 空警-500/E-7A 数据链 ONLINE · 锁定 -10%」与高价值目标提示；底部 HUD 第 5 行独立显示支援状态；目标框增加青色双重边框 + 「AWACS 引导」；战术地图 / 雷达 / 3D 标记同步显示友军预警机（青三角）、友军护航机（蓝色菱形 A1/A2）与 AWACS 引导目标（青色环）。
- 导弹告警 toast 区分目标：敌机攻击友机时提示「按 X 蜂群齐射或 C 干扰弹协助拦截」。

### 3. 友军双机护航编队（真实参战）

- 按座机阵营生成 2 架 `isAirAlly` 友机（东：歼-20 + 歼-35；西：F-22A + F-35A），使用既有 3D 模型，HP 2600、10 发中距弹、6 枚干扰弹，`AirWar.airAllies` 管理与 `clearAirAllies()` 清理。
- **自主拦截**：`updateFighterFlight(dt, jet)` 按 ROE（自主 / 护航 / 集火 / 猎杀）与焦点、AWACS 标记、突防机 / 猎手 / BOSS 加权评分选敌；进入 460 m 且有弹药即发射 `allyJet` 导弹（128 + 额外 48 伤害、106 m/s、3.0 转向、8.2 s 寿命），落地 / 离地时在机库补充弹药。
- **可被攻击、可被击落**：敌机导弹分配逻辑——每第 2 发（`escort/ace/boss` 或王牌）或第 3 发（其他）瞄准最近存活友机；`Director.updateRockets` 追踪、命中检测与 `explodeRocket` 均支持 `isAirAlly`，命中走 `AirWar.damageAirAlly(at.direct, dmg × 0.72)`；友机掉血 toast 与无线电告警；归零后隐藏模型、爆炸、提示「被击落，编队减员」；`onLanded` 重新补满并复飞。
- 友机来袭时自主释放干扰弹（130 m 内 100% 摆脱）并规避，冷却 5.2 s。

### 4. 无人机蜂群：被动协同 + X 键主动齐射

- **被动协同**：`wingLinkLockMul()` 按存活僚机数提供锁定 −3%/架（最多 4 架，−12%）；`wingLinkSensorMul()` 提供雷达标记 +3%/架（最多 +12%）；两者与预警机 1.22/0.90/0.78 乘数一并接入 `updateJet` 锁定时长、雷达范围与 HUD。
- **主动指令 [X]**：
  - `09_main.js` 中空战喷气机按下 X 不再劫持打开地面指挥轮盘，事件进入 `Input.justKeys` 并由 `updateJet` 的 `awMode` 分支调用 `AirWar.wingSwarmStrike(v)`；地面模式仍保留 X 轮盘。
  - 目标优先级：当前锁定目标 → 手动目标 `awManualTarget` → 预警机标记目标 → 560 m 内最近敌机。
  - 所有存活且有弹僚机各消耗 1 发，立即发射 `wingman` 强化弹（240 × 僚机伤害系数 + 90 额外、速度 +12、转向 3.4）；齐射后 18 s 冷却；目标被 3 秒火控压制（`gunCd ≥ 3.0`，`missileCd ≥ 2.8`）。
  - 反馈：toast「[X] 蜂群协同齐射 · N 架僚机集火 … · 电子压制 3s · 冷却 18s」、数据链无线电、`G.stats.swarmStrikes++`、左侧指令栏显示剩余冷却、顶部告警条显示「存活僚机锁定 -12%」、底部 HUD 显示「[X]齐射 冷却/就绪」。
  - 无可用僚机、无弹药、无目标或冷却中均给出明确提示并拒绝执行。

### 5. 构建、QA 与截图

- **构建**：`node tools/build.mjs` → `BREACH_PROTOCOL.html`（3,374,360 bytes，sha256 `e802413c1334b7cb0a0575a5b428cdb3e2eb384961e7d8a38a20185dee68a738`，19 模块，`VERSION=0.23.0`，en/fr/de/ja 词典各 2,510 条）。
- **空战专项 QA 48/48 通过**（`qa/v23_airwar_qa.py` → `qa/v23_qa_result.json`）：v0.22 全量 37 项回归 + 11 项 v0.23 新增——按阵营常驻预警机（空警-500 / E-7A，5200 HP）、双机护航编队（j20/j35 与 f22/f35，5 架 FH-97A / MQ-28）、AWACS 锁定 ×0.90 / 引导 ×0.78 / 5 机蜂群 ×0.88、换波标记立即失效并重新选择突防机、132 m 告警扩展（110 m 处开/关预警机对比）、5 机齐射 5 发 / 目标电子压制 / 18 s 冷却 / 二次拒绝 / 冷却结束再齐射、X 键事件路由（不打开轮盘、成功齐射 5 发）、友机自主发射与耗弹、友机掉血 / 击落 / 整备恢复、敌机第 2 发目标分配至友机且命中真实掉血、ILS 降落→南端调头→整备→按 W 无手动拉杆自动抬轮起飞（0.3→0.72 血量、弹药 / 干扰弹 / 加力 / 僚机 / 友机全满）、B 键地面牵引回起飞位；全程 `__BP.errors == []`。
- **地面回归 23/23 通过**（`qa/v23_ground_campaign_qa.py` → `qa/v23_ground_qa_result.json`）：12 条全队指令、8 种班组指令、轮盘布局、战术台大地图、5 座外岛与分块流式加载、性能预算与零报错全部保持。
- **补充检查**：用 `/tmp/probe_landing.py` 独立复现并验证修复后降落停在南端 `x=-26, z=-58.6, yaw=-3.14`、按 W 5.3 s 内自动抬轮离地；用无头探针核对了预警机 / 友机 / 蜂群全部新字段与事件。

**v0.23 截图（云端无头 Chromium 实拍，1440×1180）**

![v0.23 制空权 4.2 空战作战中心：说明、19 机型与持久战役 4.2](screenshots/v23_zh_air_hub.png)
![v0.23 体系化空战：常驻空警-500 数据链、2 架友军护航机、5 架僚机与 AWACS 引导目标](screenshots/v23_zh_air_support_combat.png)
![v0.23 X 键蜂群协同齐射：5 架僚机集火、电子压制 3s、冷却 18s 与数据链无线电](screenshots/v23_zh_swarm_salvo.png)
![v0.23 战术地图：空警-500 AWACS、A1/A2 友机、W1–W5 僚机、AWACS 引导环与 F-47 BOSS](screenshots/v23_zh_awacs_tactical_map.png)
![v0.23 ILS 降落后自动滑跑调头回起飞位并完成机库整备，按 W 或 B 牵引提示](screenshots/v23_zh_landing_turnaround.png)
![v0.23 英文机库：AIR SUPREMACY 4.2 说明与体系支援](screenshots/v23_en_air_hub.png)

**已知限制（v0.23）**

- 友军护航机复用现有歼-20 / 歼-35 / F-22A / F-35A 程序化模型，没有独立涂装编号；预警机为既有空警-500 / E-7A 模型。
- 预警机 / 友机 / 蜂群新增 HUD 文案为 `tt(zh,en)`，fr/de/ja 下回落中文或英文；原 2,510 条五语词典保持不变。
- 僚机齐射的「电子压制 3 秒」实现为敌机机炮冷却 ≥3.0 s 与导弹冷却 ≥2.8 s，不改变敌机转向或雷达参数；不宣称真机帧率，验证环境为无头 Chromium（SwiftShader）。
- 降落整备恢复的机体为 +42%（上限 `maxHp`），不提供无限耐久；地面按 B 牵引不消耗资源但会清零速度 / 油门。

---

## v0.25.0 — 制空权 6.0 · 七代作战体系：主动高能激光 / AI 副驾驶 / 量子无人僚机与七代预警机（AIR SUPREMACY 6.0）

> 单文件 `BREACH_PROTOCOL.html`（3,428,317 bytes，sha256 `39488eb7265033fb3900670812de0186149a3f11cb66b7b610506b082fc98404`，`VERSION = 0.25.0`，en/fr/de/ja 词典各 2,510 条）。v0.25 新增空战文案为 `tt(zh, en)` 双语，fr/de/ja 回落中文/英文，既有五语词典未改动。

### 1. 七代战机主动高能激光炮 [L]

| 项目 | TD-7E「苍穹」 | TD-7W「天罚」 |
| --- | --- | --- |
| 射程 / DPS | 520 m / 145 | 500 m / 158 |
| 热量累积 / 冷却 | +18/s / 16/s | +20/s / 15/s |
| 过热锁死 | 2.2 s | 2.3 s |
| 准星锥 | 0.90 | 0.90 |
| 对来袭导弹效率 | ×2.6 | ×2.8 |

- 按住 `L`：先扫描前方 260 m 内 dot≥0.80 的来袭导弹，`_laserT += dt × missileMul` 达到 0.42 s 即烧毁（`homing=false; lostLock=true; _de=true`）；否则按手动目标 / 锁定目标 / 准星锥选择敌机，直接 `takeDamage(dps × dt)` 并累计 `G.stats.playerLaserT`，每 0.07 s 火花闪光、每 0.3 s 跳伤害数字。
- 热量达到 100 触发过热锁死并 toast；松开、锁死或过热时按 `coolRate` 冷却；地面 / 落地 / 结算 / 中止都会隐藏激光束并复位。
- HUD 武器行新增 `[L] 名称 热量/过热剩余/灼烧中`；机库当前座机面板新增「主动高能激光 [L]」参数行，键位表补充 `L`。

### 2. AI 副驾驶、量子数据链与七代导弹

- **AI 副驾驶**：`hasTrait(A,'aiCopilot')` 的七代机在导弹告警时自动释放干扰弹（`popFlares(true,true)`，7.5 s 内部冷却），即使关闭 `H` 自动防御也生效；六代及以下不触发。
- **量子数据链**：`AirDims.modsOf` 对七代机叠加 `wingDmg ×1.22`、`wingCd ×0.78`（叠在协同 / 母机系数上，实际 TD-7E 1.471 / 0.702，TD-7W 1.476 / 0.700）。
- **七代导弹**：BVR / Heavy / WVR 在七代机发射时带 `dualPulse`、`awGuided`、更高 `flareResist`（BVR 0.55→0.73、Heavy 0.65→0.83、WVR 0.45）、转向 ×1.15（WVR ×1.12）、寿命 +1.2 s（WVR +0.8 s）。双脉冲在距目标 <230 m 时把速度乘 1.22 并闪光；敌机释放干扰弹时玩家导弹按 `flareResist` 一次性 `_eccmUsed` 抵抗（首轮免疫、二轮失效），敌方对玩家导弹的 flare 段同样按 `flareResist` 抵抗。
- **被动定向能反导**：拦截半径 95→240 m、冷却 5.5→2.8 s，HUD 提示随实际半径 / 冷却动态显示。

### 3. 七代无人僚机与七代预警机

| 单位 | 关键参数 |
| --- | --- |
| FH-97Q「玄蜂」量子僚机（东） | HP 560；PL-21 量子弹 225×5；双脉冲；抗干扰 0.5；9 发；6 干扰弹 |
| MQ-28X 量子僚机（西） | HP 500；量子弹 220×5；双脉冲；抗干扰 0.5；9 发；6 干扰弹 |
| KJ-3000（东）/ E-7X「天穹」（西） | 7,800 HP；火控标记 15 s；锁定 ×0.66 / 其他 ×0.82；BVR 射程 +15%；导弹告警 190 m；雷达 / 标记距离 1.45× |
| 普通无人机补强 | GJ-11 380 HP / 150 伤害；FH-97A 450 HP / 180×5；MQ-28 290 HP / 120×4 |

- `spawnWingman` 对七代座机自动列装 3 架对应量子僚机（`quantum=true`、`ammoMax=9`），落地整备补满 9 发弹与 6 枚干扰弹；六代及以下仍为普通僚机 6 发。
- 量子僚机蜂群齐射：速度 +22、伤害 325×`_dmgMul`、半径 5.8、转向 3.9、寿命 10 s、额外伤害 125×`_dmgMul`、双脉冲、抗干扰 0.5；有七代预警机时冷却 14 s，否则 18 s。普通僚机也获得量子版齐射（270×`_dmgMul`、转向 ×1.22、寿命 9.2 s、双脉冲、抗干扰 0.5）。
- `spawnSupportAWACS` 为七代座机换装 `kj3000` / `e7x`（`gen7=true`、7,800 HP）；`awacsSensorMul / awacsMarkerMul / awacsBvrRangeMul / awacsLockWarnRadius / awacsLockMul / isAwacs7` 统一驱动 HUD、雷达、锁定与远程弹射程。模型：`buildAWACS` 按阵营选择涂装，无人机不画尾焰，新增 `TRAIT_LABELS.highEnergyLaser`。

### 4. 构建、QA 与截图

- **构建**：`node tools/build.mjs` → `BREACH_PROTOCOL.html`（3,428,317 bytes，sha256 `39488eb7265033fb3900670812de0186149a3f11cb66b7b610506b082fc98404`，`VERSION=0.25.0`，en/fr/de/ja 各 2,510 条）。
- **空战专项 QA 23/23 通过**（`qa/v25_airwar_qa.py` → `qa/v25_airwar_qa_result.json`）：全 23 机型建模 / 八维 / 特性派生、七代数据与量子僚机 / 预警机自动列装、555 m 中距仅七代预警机可锁定、BVR / Heavy 双脉冲抗干扰 A 射 B 导、主动激光灼烧敌机与烧毁来袭导弹、过热锁死→冷却→再开火、AI 副驾驶自动干扰仅七代、被动 DE 230 m / 2.8 s 拦截与冷却阻断、运行时双脉冲与抗干扰首轮免疫二轮失效、量子蜂群齐射、落地重置、TD-7W BOSS 两阶段、战役结算 6.0、en/fr/de/ja 启动零报错；全程 `__BP.errors=[]`。
- **地面回归 23/23 通过**（`qa/v25_ground_campaign_qa.py` → `qa/v25_ground_qa_result.json`）：v0.25.0 启动零报错，12 条全队指令、8 种班组指令、轮盘、战术台、5 座外岛与分块流式加载、性能预算全部保持。
- **截图**（`qa/v25_shots.py` → `screenshots/v25_*`，云端无头 Chromium 1440×1180，zh 与 en）。

**v0.25 截图（云端无头 Chromium 实拍）**

![v0.25 制空权 6.0 空战作战中心：七代高能激光、AI 副驾驶、量子数据链、FH-97Q / MQ-28X 与 KJ-3000 / E-7X](screenshots/v25_zh_air_hub.png)
![v0.25 TD-7E「苍穹」当前座机档案：八维条、主动高能激光 [L] 参数行、AI 副驾驶自动干扰与量子僚机自动列装](screenshots/v25_zh_selected_td7e.png)
![v0.25 TD-7E 主动高能激光炮实战：青色光束灼烧敌机，HUD 显示 [L] 热量 7% · 灼烧中](screenshots/v25_zh_hel_laser_combat.png)
![v0.25 量子僚机与七代预警机：5 架 FH-97Q 编队、KJ-3000 量子数据链 ON、锁定 ×0.66 / 引导 ×0.82 / BVR +15%](screenshots/v25_zh_quantum_wingmen_awacs.png)
![v0.25 英文机库：AIR SUPREMACY 6.0、7TH-GEN HEL LASER、KJ-3000 / E-7X、FH-97Q / MQ-28X](screenshots/v25_en_air_hub.png)

**已知限制（v0.25）**

- 七代机及其配套无人机 / 预警机 / 导弹为游戏平衡概念设定，数值不代表现役装备；激光灼烧、双脉冲与抗干扰概率均为游戏内平衡参数。
- 七代预警机与量子僚机新增细节文案为 `tt(zh,en)` 或中文，fr/de/ja 下回落中文 / 英文；既有五语词典未扩充。
- AI 副驾驶自动干扰仅在玩家座机的 `updateJet` 中实现；敌方 TD-7W 沿用其定向能反导与干扰弹 AI，不宣称拥有同款 7.5 s 内部冷却。
- 不宣称真机帧率；测试与截图均为云端无头 Chromium（SwiftShader），P 本机 Firefox 仅做加载 / 冒烟验证。

---

## v0.24.0 — 制空权 5.0 · 真实基地与深度空战：624m 机场 / 2300m 战区 / 座舱视角 / 战术急转 / SEAD 反辐射（AIR SUPREMACY 5.0）

> 单文件 `BREACH_PROTOCOL.html`（3,410,086 bytes，sha256 `6e959e8ccdba614d08fb6392adb09046cf33a5021c3a8f7b9e33a8bd7b61a968`，19 个模块，五语词典各 2,510 条；`VERSION = 0.24.0`）。v0.24 新增空战文案为 `tt(zh, en)` 双语，fr/de/ja 回落中文/英文，原 2,510 条五语词典保持不变。

### 1. 真实比例 AEGIS-7 机场（212×676 m 人工岛）

- **624 m × 48 m 主跑道 01/19**（`x=-26, z=-58..-678`，中心 `z=-368`）：道面、两侧路肩、中线虚线、瞄准点/接地区标线、两端钢琴键阈值与 01/19 编号、每 30 m 边灯、PAPI、南/北阈值灯组；北端 12 组进近顺序灯延伸到 `z≈-923`，另有 ILS 航向台与风向袋。
- **滑行道与停机坪**：24 m 宽平行滑行道（`x=9`，长 620 m）、3 条联络道（`z=-92 / -356 / -636`）、100×348 m 主机坪（`x22..122, z-402..-50`）及蓝色滑行边灯；`VehicleSys` 的 `onAirbasePaved(x,z)`（导出 `BP.onAirbasePaved`）把地面滑跑限制在跑道 / 滑行道 / 联络道 / 停机坪，越界自动修正并打滑减至 0.72× 速度（有 toast 提示）。
- **基地建筑**：3 座 30×13.5×44 m 机库（东侧机坪边，向西开门并带青色门洞与警示条）、4 座阶梯拱形加固机堡（x=48 一线）、约 48 m 塔台（17 m 基座 + 26 m 塔身 + 12×5×12 玻璃塔台 + 14 m 天线）、48×10×26 m 航站/作战楼、雷达站、3 座 8.2 m 储油罐、6 辆地勤/保障车、4 座 15 m 泛光灯塔；机坪静态停放 J-20、J-35、J-16 与空警-500（`BP.AircraftModels.make` 复用可变几何模型，try/catch 兜底）。
- **跑道起飞与降落**：地面滑跑加速度 ×3.15（加力 ×4.0），全机从主跑道滑跑起飞；ILS 从北端 215 m 进近点 `z=-893 / 高 68 m` 进入，在 `zEnd-200..zEnd` 沿 200 m 下滑道下降，触地 `zEnd+1..+32` 后以 8.0 m/s² 减速；停稳后在跑道内自动 180° 掉头面向南侧剩余约 500 m 跑道（`yaw≈0`，`stopZ≈-563`），补满整备并提示「前方剩余 505m 跑道」，按 `W` 直接再次滑跑起飞；任意地面位置按 `B` 牵引回南端起飞位。落地整备同时重置 ARM 3 枚、急转冷却与过载。
- **扩展战区与天空**：空战空域 `ARENA = {bound:1150, altMax:1180, maxWaves:6}`（约 2300×2300 m）；`03_level.js` 相机远裁 2800、天空球 2200、海面 5200、月亮/星空外移；`09_main.js` 让天空与星空跟随相机；云层 46 片铺满 ±1150 m。常规敌袭出生在玩家 650–850 m 外（BOSS 最近 560 m），先以 1.15× 速度进入接敌阶段（前置追逐），到 330 m 内转入原盘旋/安全间距 AI。

### 2. 空战操控与表现升级

| 操作 | v0.24 新行为 |
| --- | --- |
| `T` | 四档视角循环：追尾标准 77° → **座舱视角 82°**（隐藏自机、相机置入座舱前上方、随滚转倾斜 up、`#awHud.cockpit` 叠加座舱盖拱框/底部仪表台暗角）→ 追尾望远 55° → 追尾广角 93° |
| `Space` | **战术急转**：1.65 s、额外 1.26 rad/s 偏航（A/D 决定方向，否则随机）、速度阻尼 ×1.75 且额外掉速 5.8/s、8 s 冷却；按下时标记 `_breakFlareReq`，若当前有导弹告警则自动释放一次干扰弹 |
| 能量 / 过载 | 爬升（dir.y>0.06）目标速度最多 −18%、俯冲最多 +10%；`gLoad` 由转向速率、抬头与急转 2.4 叠加并平滑（上限 9 G），`energy = speedCur / ab` 归一化；底部 HUD 显示 G 值与能量百分比 |
| 目标攻角 | 3D 标记附加「迎头 / 尾追 / 侧向」相对态势判断（按目标-玩家速度/方位点积） |
| `N` | 发射 **反辐射导弹 ARM**：飞行中、700 m 内有 SAM、装填 2 s 且每架次 3 枚；ARM 以 116 m/s 追踪最近 SAM 并命中 22 m 内目标；`updateJet` 的 justKeys 列表加入 KeyN |
| `G / H / Z / X / M / R / F` | 沿用：自动武器 / 自动防御 / 僚机 ROE / 蜂群齐射 / 战术地图 / 卫星电子战 / 自动 ILS |

### 3. SEAD 防空压制与 SAM 阵地

- **任务模式**：`MISSION_DEFS.sead`（防空压制 · 摧毁 SAM 阵地）；`buildCampaignPlan` 保留原有 `firstPool / midPool` 顺序，按确定性条件（`sortie % 3 === 2` 或 `cycle >= 2` 或 `(sortie+cycle) % 5 === 0`）把某个中段非 sweep/ace 阶段替换为 `sead`，因此既有战役编排（如首架次 拦截/护航/王牌、t6 含空优扫荡）与 3–5 阶段多样性、环境轮转均不破坏。`makeCampaignWave('sead',...)` 生成 2 处 SAM（威胁 ≥5 时 3 处）+ 1 架 F-35A 护航（威胁 ≥3 加 F-22A，威胁 ≥5 加 MQ-28）。
- **4 处预设阵地**（`SAM_SITES`，460 m 射程圈）：S1 北岭 (-380,-560)、S2 东湾 (500,-480)、S3 西礁 (-560,-170)、S4 东北滩 (440,-760)。`spawnSamsForWave` 按波次轮转选取 `samCount` 处，默认 `hp = 2100 + 260×threat` 并计入 `waveTotal`；`spawnWave` 开头 `clearSams()`，`finish/abort` 同样清理。
- **阵地模型**：八边形装甲平台 + 雷达车 + 持续旋转的相控阵天线 + 4 联装发射筒 + 发电车 + 桁架警示灯，全部可破坏网格标记 `userData.destructible`。
- **SAM 作战逻辑**：`updateSams(dt,jet)` 仅在喷气机 `airState==='air'` 且高度 ≥22 m 时工作；470 m 内每 6.6–9.2 s 发射一枚 `kind:'sam'` 的跟踪地空导弹（速度 72、转向 0.66、寿命 12 s、基础伤害 760 × (0.9+0.06×wave)、半径/穿甲/车辆倍率 1、对空 `antiAir`）；`ewT>0` 时雷达受卫星电子战压制，装填速度降为 `+dt*1.7`（倒计时增加，即无法推进）；首次锁定发射弹出 toast 与 RWR 方位无线电。
- **ARM 流程**：`fireArm(v)` 校验空中状态、冷却、弹药与最近 SAM ≤700 m；生成 `{x,y,z,vx,vy,vz,tgt,life}` 条目；`updateArms(dt)` 以速度 116、转向平滑 4.6 追踪目标，距目标水平 <22 m 或触海（`y<1.2`）时调用 `destroySam(sm)`。`AirWar.update` 在 `updateWingmen/updateFighterFlight` 后调用 `updateSams` 与 `updateArms`；波次清空条件改为 `aliveCount===0 && aliveSams()===0 && waveTotal>0`；SEAD 波次完成奖励 `+500 + 250×samsKilled`。
- **摧毁反馈**：`destroySam` 隐藏所有 `destructible` 网格、阵地倾斜 0.14 rad 并下沉 0.8 m、播放爆炸/闪光/音效、`samsKilled++`、`waveKilled++`、`+900` 分、toast / 无线电 / 击杀播报；`qaDestroySams()` 供自动化批量拔点，`qaSpawnSead(threat)` 供定向生成 SEAD 波。
- **HUD / 地图 / 标记**：战术地图按 `BND/6` 动态网格，按 1150 半径真实比例绘制 624 m 跑道、停机坪与 AEGIS-7 标签；SAM 画红色菱形、460 m 虚线圈、击杀叉与 `N ARM` 标注，图例同步；雷达屏加红色空心方块 blip；3D 屏内 SAM 菱形标记带血条 + 屏外箭头；告警条新增「敌 SAM 阵地 ×N · 最近距离 · [N] ARM ×M」与 SAM 导弹来袭提示；模式条显示 `[T] 视角`、`[Space] 急转 就绪/冷却`、`[N] ARM 余量`；`hudExtra` 与 `qaState().jet` 暴露 SAM/ARM/急转/G/能量/座舱字段。

### 4. 构建、QA 与截图

- **构建**：`node tools/build.mjs` → `BREACH_PROTOCOL.html`（3,410,086 bytes，sha256 `6e959e8ccdba614d08fb6392adb09046cf33a5021c3a8f7b9e33a8bd7b61a968`，19 模块，`VERSION=0.24.0`，en/fr/de/ja 词典各 2,510 条）。
- **空战专项 QA 58/58 通过**（`qa/v24_airwar_qa.py` → `qa/v24_qa_result.json`）：v0.23 全量 48 项回归 + 10 项 v0.24 新增——真实机场几何与铺装判定（624×48 跑道 / 滑行道 / 停机坪 / 越界 null / 联络道）、四视角与座舱遮罩（`camZoom=1` 隐藏自机、相机距机体 <6 m、`#awHud.cockpit`、再切回追尾恢复）、Space 急转（1.65 s / 冷却 8 s / 掉速 →0.75 rad+/ 过载 >1.5 / 冷却期间拒绝连发）、能量管理（平飞 vs 爬升 vs 俯冲速度差与能量）、SEAD 波次与 SAM 生成（2 处、2620 HP、计入 waveTotal、告警与地图节点）、N ARM 制导摧毁（近 242 m 目标 11 s 内命中、+900 分、弹药 3→2、2 s 装填阻止连发、残骸隐藏/倾斜）、SAM 雷达锁定/发射/EW 压制/命中掉血（EW 开启 0 发射、关闭 1 发、冷却 6.6–9.2 s、命中掉约 597 血）、SAM 未清完不结算、机库 5.0 文案与 6 项设施、战役计划含 SEAD 且保留拦截/蜂群/扫荡；全程 `__BP.errors == []`。
- **地面回归 23/23 通过**（`qa/v24_ground_campaign_qa.py` → `qa/v24_ground_qa_result.json`）：版本 0.24.0 启动零报错，12 条全队指令、8 种班组指令、轮盘布局、战术台大地图、5 座外岛与分块流式加载、性能预算与零报错全部保持。
- **截图**（`qa/v24_shots.py` → `screenshots/v24_*`，云端无头 Chromium 1440×1180，zh 与 en，7 张）。

**v0.24 截图（云端无头 Chromium 实拍，1440×1180）**

![v0.24 制空权 5.0 空战作战中心：624m 机场、2300m 战区、座舱/SEAD 说明与含防空压制的下一架次任务包](screenshots/v24_zh_air_hub.png)
![v0.24 AEGIS-7 真实比例机场全景：624m 主跑道、平行滑行道、停机坪、机库、机堡、塔台、油库与停放机队](screenshots/v24_zh_airbase_overview.png)
![v0.24 624m 主跑道滑跑起飞：歼-36 滑跑至 26 m/s、跑道中线/边灯与右侧滑行道](screenshots/v24_zh_runway_takeoff.png)
![v0.24 座舱视角狗斗：座舱盖拱框、HUD 攻角/距离/锁定 67% 与蜂群目标](screenshots/v24_zh_cockpit_combat.png)
![v0.24 SEAD 防空压制：SAM 阵地菱形标记、地空导弹告警、N ARM 余量与敌方 SAM 双重告警](screenshots/v24_zh_sead_sam_arm.png)
![v0.24 战术地图：按比例绘制的 AEGIS-7 624m 跑道/停机坪、两处红色 SAM 阵地与 460m 射程圈](screenshots/v24_zh_sead_tactical_map.png)
![v0.24 英文机库：AIR SUPREMACY 5.0、624m 机场、COCKPIT VIEW、SEAD ARM](screenshots/v24_en_air_hub.png)

**已知限制（v0.24）**

- 机场建筑与 SAM 阵地为程序化低多边形模型（Three.js 基础几何拼接），不宣称与真实装备外形逐像素一致；SAM 阵地重点是清晰可读的战术符号与可摧毁逻辑。
- SEAD / 座舱 / ARM / 急转等新增文案为 `tt(zh,en)`，fr/de/ja 下回落中文/英文；原 2,510 条五语词典未扩充。
- 敌方 SAM 导弹与 ARM 的数值（760 伤害、460 m 射程、6.6–9.2 s 冷却、3 枚 ARM 等）为游戏平衡设定；地面机场与旧港区地面导航 `onLandXZ` 不连通，地面步兵不能徒步走上人工岛，空战仅用 `onAirbasePaved` 约束滑行。
- 不宣称真机帧率；所有测试与截图均为云端无头 Chromium（SwiftShader），P 本机 Firefox 仅做加载/冒烟验证。
