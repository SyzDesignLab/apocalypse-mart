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

## Pages 設定後驗證（2026-12-11）
使用者截圖確認 Pages Source 已保存為 GitHub Actions。CI 48815315235 初次 build/E2E/Pages artifact 通過，deploy 404（當時 Pages 未啟用）；設定後已重新執行失敗工作，最新 deploy job 150092811711 仍 failure、無 steps/logs（讀取日誌 404）。尚無法證實失敗原因；優先核對 Settings → Environments → github-pages 的 deployment branch policy 是否允許 dev/DEV-00-initialization（未來 dev/**）及 main。線上網址未驗證，不可要求 Merge；使用者不需下載或安裝。下一步：確認環境分支設定，重試部署並核對 build-info.json，成功後提供線上人工測試及 PR #1 手動 Merge。

## 最新部署與交付（覆蓋先前阻礙）
使用者截圖確認 github-pages environment No restriction 已保存；CI run 48816391366 對提交 4268470b285cc57f18a83e300d1bbcc190e277c6 完成 build、六項 E2E、Pages artifact、deploy，均 success；部署日誌 job 150094016511 回報 Reported success 與 https://syzdesignlab.github.io/apocalypse-mart/ 。CI：https://github.com/SyzDesignLab/apocalypse-mart/actions/runs/48816391366 。助手的網頁讀取工具無法讀取公開頁面及 build-info.json，故外部 HTTP 與版本戳仍待人工確認；不聲稱已完成公開網頁目視驗收。此後僅更新交接文件，遊戲程式不變。使用者直接開網址，確認標題、$300、第1/7日、五階段、桌機置中、手機無溢出及刷新；無錯誤且最新 CI 通過後親自 Merge PR #1。若白屏/404 回報截圖，同批修正。不得提前進 DEV-01。無需下載或安裝。
