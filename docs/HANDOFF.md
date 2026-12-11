# 永久交接｜GDD V1.0 / DEV-00
日期：2026-12-11。Repository SyzDesignLab/apocalypse-mart（公開）。
工作分支 dev/DEV-00-initialization，PR #1 https://github.com/SyzDesignLab/apocalypse-mart/pull/1，main 尚未合併本批。讀取最新 HEAD 與 PR 判定實際狀態，不以此處靜態 SHA 為準。
企劃 6/15，下一企劃 07；工作模式程式開發。最新使用者工程決策見 DECISIONS.md、AGENTS.md；手動 Merge 閘門、React、分層、每次實作更新本檔、人工測試與待辦回報、不再重複長篇交接指令。
## 本次計畫與實作
範圍：DEV-00 React 遷移，不新增玩法。採 React/React DOM、TSX、Vite React plugin；拆分 app、layout、store feature、styles、config；新增架構文件及 Playwright 驗收。保留既有五階段靜態呈現、$300 暫定、7 日、灰盒；不做 DEV-01 狀態及存檔。
驗收：依賴安裝、typecheck、build、dev/preview 瀏覽器與手機/桌機版面、無錯誤，人工清單見 TEST_CHECKLIST.md。風險：套件依賴、鎖定檔及 CI；小螢幕允許垂直捲動。
## 實際狀態
React 遷移提交待 GitHub Actions 驗證；上一版非 React CI run 48811880058 通過，不能視為此次 React 驗收。原先本機套件網路受限；改由 CI 執行。
尚未提交 package-lock.json；CI 會提供鎖定檔及 dist 成果供下載，後續需實際回存鎖定檔或明示阻礙。尚未部署。
## 使用者待辦
待 CI 通過且 PR 可合併後，依 TEST_CHECKLIST.md 驗收，親自 Merge PR #1；不需自行寫程式。若發現錯誤，在同一 PR 修正，禁止先開 DEV-01。
## 下一步
只在 GitHub 確認 PR #1 merged 且 main 含此批成果之後，從 main 建 DEV-01 分支；先讀 AGENTS.md、GDD.md、DECISIONS.md、ARCHITECTURE.md、DEVELOPMENT_ROADMAP.md、TEST_CHECKLIST.md、BALANCE.md、CHANGELOG.md。狀態管理、本機存檔與直式可操作框架屬 DEV-01。DEV-07 起待對應企劃確認。

## React CI 初次結果與修正
run 48812698500：npm install、typecheck、Vite build、dist/index.html 通過；Playwright 安裝因 ubuntu-latest 已變為 26.04、1.56.1 不支援而失敗，E2E 未執行。固定 runner ubuntu-24.04，新增初次鎖定檔回存用輸出；待重跑，仍禁止 Merge 或進 DEV-01。

## 最新驗收（覆蓋上方歷史狀態）
CI run 48812916888（900a63e64d877de591efbefc12c1aa5a3ea6983b）成功：依賴安裝、型別檢查、Vite build、dev/preview Chromium 三尺寸共六項 E2E 皆通過。https://github.com/SyzDesignLab/apocalypse-mart/actions/runs/48812916888 。從成功 CI 取回實際生成的 package-lock.json，核對直接依賴版本與 registry，提交並將 CI 改為 npm ci。鎖定檔提交後的最終 CI 待確認，未部署；不進 DEV-01。若最終 CI 綠燈，使用者可依人工清單自行驗收並手動 Merge PR #1；未合併前禁止進下一批。
