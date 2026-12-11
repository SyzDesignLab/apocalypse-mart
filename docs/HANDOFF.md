# 永久交接｜GDD V1.0 / DEV-00
日期：2026-12-11。Repository SyzDesignLab/apocalypse-mart（公開）。
工作分支 dev/DEV-00-initialization；PR #1 https://github.com/SyzDesignLab/apocalypse-mart/pull/1；main 尚未合併。讀取最新 HEAD 與 PR 判定實際狀態。
企劃 6/15，下一企劃 07；工作模式程式開發。依 AGENTS.md、DECISIONS.md：React 分層、每批由使用者手動 Merge、永久交接、人工測試及待辦、不重複長篇交接；最新要求人工驗收免下載免安裝。
## 已完成
- DEV-00 React + TypeScript + Vite 灰盒、架構與規格文件、五階段靜態呈現、$300 暫定、第 1/7 日；沒有狀態管理、存檔或玩法。
- CI run 48812916888：React build、dev/preview Chromium 三尺寸六項 E2E 通過；從 CI 回存真實 package-lock.json，改 npm ci。
- 最終鎖定檔提交 c8f1687adafbd4f03ff98e50b21b4b7c04f85ecf，CI run 48814122554 completed/success：https://github.com/SyzDesignLab/apocalypse-mart/actions/runs/48814122554 。
## 本次線上驗收實作
修改 CI：dev/** 與 main 的 push 在 build/E2E 通過後上傳 Pages artifact 並部署；PR 事件只建置測試，不部署。使用 GitHub Pages github-pages environment，限制為本專案受信任的開發及主分支；部署不修改 main，不自動 Merge。產物附 build-info.json（commit/ref），可核對預覽版本。此站是公開測試站，將被最新通過的開發或 main 版本更新；不等於正式發布。未來存檔需注意同站不同版本相容性。
驗收：CI 通過、Pages 部署成功、HTTP 網頁可讀及 build-info commit 對應受測分支。預計網址 https://syzdesignlab.github.io/apocalypse-mart/，尚待實際部署確認。若 Pages 尚未啟用，使用者一次性到 Settings → Pages → Source 選 GitHub Actions；如 github-pages environment 限制分支，允許受信任 dev/** 與 main；不要求本機下載或安裝。
## 使用者待辦
先等實際 Pages 設定與部署確認，再提供可用網址及 TEST_CHECKLIST 的線上操作。若部署需要一次性設定，明確提供網頁步驟。驗收通過後使用者親自 Merge PR #1；若有錯留同 PR 修正。
## 下一步
只在 GitHub 確認 PR #1 merged 且 main 含此批成果後，從 main 建 DEV-01 分支；先讀 AGENTS.md、GDD.md、DECISIONS.md、ARCHITECTURE.md、DEVELOPMENT_ROADMAP.md、TEST_CHECKLIST.md、BALANCE.md、CHANGELOG.md。DEV-07 起待對應企劃確認。
