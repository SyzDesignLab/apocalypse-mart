# 末日便利商店｜Apocalypse Mart
React + Vite + TypeScript 直式 2D 模擬經營、合成塔防、Roguelite。GDD V1.1（7/15），DEV-03.2 PR #7 待驗收；非完整七日可玩原型。最新事實以 HANDOFF 為準。

## 開發者啟動（非使用者下載要求）
Node >=22.12，npm；提交 lockfile，使用 npm ci。
```sh
npm ci
npm run dev
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm test
npm run preview
```
CI 在 GitHub Actions 執行，Linux 可需 chromium 系統依賴。npm test 先 build 再測 dev/preview。lint 為現有 TS parser 的自訂架構檢查，非完整 ESLint。未增依賴。人工驗收不要求下載或安裝；未經明確授權不公開部署。既有公開站可能是舊版。

## 文件索引
- [GAME_DESIGN](docs/GAME_DESIGN.md)
- [GDD](docs/GDD.md)
- [ARCHITECTURE](docs/ARCHITECTURE.md)
- [BALANCE](docs/BALANCE.md)
- [UI_UX](docs/UI_UX.md)
- [SAVE_DATA](docs/SAVE_DATA.md)
- [TEST_PLAN](docs/TEST_PLAN.md)
- [TEST_CHECKLIST](docs/TEST_CHECKLIST.md)
- [ASSET_LICENSES](docs/ASSET_LICENSES.md)
- [DECISIONS](docs/DECISIONS.md)
- [ROADMAP](docs/ROADMAP.md)
- [DEVELOPMENT_ROADMAP](docs/DEVELOPMENT_ROADMAP.md)
- [HANDOFF](docs/HANDOFF.md)
- [RELEASE](docs/RELEASE.md)
- [SECURITY_PRIVACY](docs/SECURITY_PRIVACY.md)
- [AGENTS](AGENTS.md) — 開發規範
- [CHANGELOG](CHANGELOG.md) — 變更歷史

每批使用者手動 Merge；先核對最新版、測試及交接，再繼續。
