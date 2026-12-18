# BREACH PROTOCOL v0.11.0 — QA Report

- **Build**: `node tools/build.mjs` → `BREACH_PROTOCOL.html`
- **Version**: `0.11.0` (modules 15; added `14_personas.js`)
- **Artifact**: 1,809,330 bytes; sha256 `99ad845a09db15f144729d26d44d92c8be7e36f542f3f256b76324881ffc7937`
- **Environment**: cloud vm, headless Chromium via Playwright (`html/scripts/shot.py`, SwiftShader software rendering, 1600×1000 / 1366×768)
- **Result**: **PASS — 0 console errors, 0 `window.__BP.errors`** across all flows.
- **Raw log**: `qa/v11_final_qa.txt`
- **Screenshots**: `screenshots/v11_01_menu_command_center.png` … `v11_10_member_tactical.png` (10 images)

## Verified Flows

| # | Check | Result |
| --- | --- | --- |
| 1 | Boot / version / menu ambient command center | `booted=True`, `VERSION=0.11.0`, 0 errors |
| 2 | Deploy page: 10 slots + persona dossier | 10 slots each show `特質 · 个性`; leader dossier 顾锋 / 定海神针 / 不动如山 / bio / bond / voice |
| 3 | Slot switching (slot 4) | Dossier updates to 无人机操控手 · 蜂眼 / 电子话痨 / 全频段在线 |
| 4 | Leader combat boot | 9 AI allies all have persona; cp=5/7 (leader +1); doctrine defaults; OVERSEER directive active & HUD card visible |
| 5 | Command wheel 2.0 layout (1600×1000) | 8 wheel buttons, 0 overlaps, 3 doctrine groups (10 buttons), 3 combos, 9 chain chips, feed, directive card |
| 6 | Doctrine switching | ROE steady / formation line / posture assault persisted & counted (3 changes) |
| 7 | Combo `blitz` | CP 5→3, 9 allies buffed, cooldown 22s, combo stat +1 |
| 8 | Order `flank` | `G.command=flank`; in combat roles: flank ×5 + overwatch ×4; radio/persona feed updated |
| 9 | Order `recon` via hotkey 8 | `G.command=recon`, `reconT≈8`, recon mesh spawned, radio line by 鹰眼 |
| 10 | OVERSEER FRAGO completion | Done=true, count=1, CP +1, compliance +5, HQ radio/feed toast |
| 11 | Tactical console (Tab) | 8 order buttons, 10 doctrine buttons, 3 combos, 9 roster rows with `.ta-trait`, directive + feed present |
| 12 | Tactical `recon` button + doctrine click | `reconT≈8`; posture switches to defensive in-place |
| 13 | 1366×768 layout | Wheel buttons 0 overlaps; side panel 256×404 visible; close row bottom 685 < 768; no horizontal/vertical clipping |
| 14 | Member mode (slot 4 蜂眼) | Order panel shows 3-level chain OVERSEER → 顾锋 → 你, persona line + current doctrine + squad feed |
| 15 | Member tactical console | Read-only order (放飞单兵侦察无人机), 0 leader-only doctrine buttons, directive + traits present |
| 16 | Flank/recon forced-combat role check | `flank` roles contain 5×flank + 4×overwatch; `recon` roles contain 6×recon + 2×overwatch (medic/drone); 0 errors |

## Notes / Limits

- Headless SwiftShader reports low FPS (~3) and is not representative of real Intel UHD Graphics performance; only functional/layout validation is claimed here.
- Local Windows Chrome 158 acceptance is performed separately on device P (see delivery notes).
- All new systems are event-driven; per-frame overhead is limited to scalar modifier lookups and the existing throttled HUD refresh.
