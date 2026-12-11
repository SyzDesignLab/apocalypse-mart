# 永久交接｜GDD V1.0 / DEV-01
日期：2026-12-11。Repository SyzDesignLab/apocalypse-mart；企劃 6/15，下一企劃 07。程式開發。
DEV-00：使用者七項人工驗收勾選完成，PR #1 已 merged，main 70c2bd83ca3795d3753744338807a8725da02dd7；Pages 成功紀錄 48816391366。
本批分支 dev/DEV-01-game-state，從已合併 main 建立；不代 Merge。
## 開工計畫
範圍：React 主選單、開始/繼續、返回選單、直式 HUD、清晨→白天→黃昏→夜晚→深夜的手動測試流程、深夜確認進次日、七日停止（非通關）；LocalStorage 每次有效轉移同步保存；永久與當局資料分區；版本/欄位驗證、損壞/未支援版本及寫入失敗處理；新局覆蓋需確認。保留 $300 暫定，不增加交易或戰鬥。
純 domain 型別/轉移、services/storage、state hook、features/menu、features/session 與現有 layout 分離。使用現有 React/TS/Vite/Playwright，無新依賴。
驗收：首次開始、每階段重載繼續、回主選單、深夜跨日、七日上限、重開保留永久資料、錯誤存檔不靜默覆蓋、寫入失敗不推進、三尺寸 layout、dev/preview 自動化、Pages 部署。正式顧客與夜戰推進、財務勝負、隨機事件留後批；本批手動跳階段明示僅測試。未實作隨機結果故不聲稱已測試防重抽。
風險：同來源 LocalStorage 跨版本/分頁，不支援多分頁同步；異常資料保留原始值直到明確確認重開；瀏覽器清除資料會失去存檔。
下一步：實作並測試，更新本檔及 TEST_CHECKLIST、ARCHITECTURE、CHANGELOG、README。使用者只用網頁驗收，Merge 後才進 DEV-02。
## 已實作（待 CI）
新增 domain/session、services/storage、state hook、menu/session 元件；更新 App、HUD、CSS、E2E、文件。手動五階段、七日上限不判勝負、LocalStorage v1、永久及當局資料分區、重開確認、錯誤/舊分頁保護；沒有新增正式玩法決策。自動測試及部署待驗證，禁止提前 Merge。

## 實際驗收結果與交付
PR #2：https://github.com/SyzDesignLab/apocalypse-mart/pull/2 。CI 48819579646（fe3191bdca1b4b5d07c133f4de02d751223e8af5）completed/success：npm ci、typecheck、Vite build、24 項 Playwright（dev/preview 各12項，24 passed）、GitHub Pages deploy 與公開 HTML / build-info commit 核對全部通過。https://github.com/SyzDesignLab/apocalypse-mart/actions/runs/48819579646 。線上測試 https://syzdesignlab.github.io/apocalypse-mart/ 。本次補記僅文件，程式不變；合併前核對最新 HEAD CI 綠燈。使用者待辦：直接開網頁依 TEST_CHECKLIST.md 驗收，成功後親自 Merge PR #2；不下載、不安裝。若錯誤回報截圖及階段，在本 PR 修正。人工驗收仍待完成。技術限制：LocalStorage 同瀏覽器，無雲端同步；比對舊值不是多分頁原子鎖；未定案的正式勝負及隨機結果尚未實作。DEV-02 只在 PR #2 merged 且 main 含成果後開始，採購、商品與倉庫。GDD V1.0（6/15）不變。
