# 程式架構｜React + TypeScript + Vite
## 現有目錄（DEV-00）
- src/main.tsx：唯一 React 啟動入口，不含遊戲規則。
- src/app/App.tsx：組合畫面及未來應用層流程。
- src/components/layout/：共用版面、狀態與階段顯示。
- src/features/store/components/：商店場景相關元件。
- src/config/game.ts：集中設定，暫定數值標記。
- src/styles/：全域 CSS；特定功能樣式隨功能放置。
- tests/e2e/：瀏覽器驗收測試。
- public/assets/：按素材類別管理靜態檔，未開始正式美術。
- docs/：企劃、決策、交接、測試、平衡、架構。
## 未來按批次建立（不是已實作）
- src/domain/：純 TypeScript 遊戲規則、型別與狀態轉移；不依賴 React、DOM、LocalStorage。
- src/state/：狀態管理與 React 接合。
- src/services/storage/：存檔及版本驗證。
- src/features/{procurement,inventory,checkout,economy,market,processing,construction,defense,combat,roguelite}/：各功能的元件、hooks、功能資料，依批次建立。
- src/data/：商品、顧客、事件、設備等可調設定；按領域分類。
- tests/unit/：純規則測試。
## 原則
畫面不自行修改金錢、庫存或判定勝負；規則集中於 domain/state。共用元件才抽到 components；功能專屬元件留在 features；元件 PascalCase，純邏輯與設定 camelCase。先以 React 內建能力滿足需求，不先加 Redux、路由、後端或大型引擎。Canvas 戰鬥待相應階段。不為未定案功能製造空殼或假操作。
## 線上預覽
GitHub Actions 建置與 E2E 成功後，受信任 dev/** 與 main push 以 GitHub Pages artifact 部署靜態 dist；PR 事件只測試，使用者手動 Merge 閘門不變。build-info.json 用來比對線上 commit/ref。公開測試站不等於正式發布，不放敏感資料；同站預覽更新需注意未來存檔版本相容。
## DEV-01 分層
- domain/session.ts：純型別及階段轉移、七日測試上限、永久/當局資料。
- services/storage/gameSave.ts：LocalStorage schema v1、欄位驗證、同步寫入及舊值比對（非原子跨分頁鎖）。
- state/useGameSession.ts：先寫入成功才更新 React 畫面，讀取不覆蓋。
- features/menu、features/session：主選單、流程操作；手動推進僅灰盒。
## DEV-02
- data/products.ts：暫定商品、分類、用途、特性、基礎成本與售價。config/game.ts：容量及供應參數。
- domain/inventory.ts：容量、堆疊、成本與扣庫存（販售尚未接入）；domain/procurement.ts：每日 seed 供應、逐件購買、負債限制。
- features/procurement 與 inventory：清晨採購與倉庫唯讀；狀態 hook 原子式先保存再呈現，非跨分頁鎖。
- schema v2：同一 envelope 保存 seed、當日供應、庫存；v1 遷移保留當局及永久資料，固定 hash seed，繼續前先寫入；新局/跨日生成且同步寫入。未知/壞檔不自動覆蓋。
## DEV-03
- data/orders.ts 暫定顧客範本；domain/checkout.ts 日訂單、固定售價快照、需求匹配、掃描、成交、每日營業統計。
- features/checkout/components：灰盒貨架/收銀台與營業紀錄、局部 CSS；state hook 同步提交整筆交易。
- schema v3：V1/V2 遷移、當日 trading 保存訂單、價格、購物籃、收據、處理索引；舊日非營業階段視為已關店。未來變更範本、價格及生成規則前須提供遷移策略；目前驗證依當前配置。
DEV-03 驗收修正：ProductIcon 為灰盒 SVG；白天獨立 compact HUD / scene / register / category tabs / shelves；domain directMode 與 reaction 區分錯誤成交和超預算拒付，收據保存反應依據。V4 可遷移既有 V3，新增收據 mode；overBudget items 記錄嘗試商品而非售出品，subtotal/cost=0，統計不算成交。
DEV-03.1：domain/purchaseCart 純預覽與編輯，沿用 purchase 逐件計算；state 確認原子存檔，V5 purchaseCart 清晨限定，V1–V4 遷移保留歷史收據。penalty 模式以 cost 記錄移出存貨與額外現金罰款，統計分離，舊 wrong 保持歷史語意。procurement feature 分離 CSS 與購物車頁。
V6：feedbackPending 及 budgetSale，交易先原子存檔，再由玩家確認反應；末位內部已結算但介面仍為白天，確認後才顯示黃昏。V5 舊拒付收據保留。
## DEV-03.2 採購驗收修訂
- 剩餘可買 0 件時紅字、整張商品卡暗化、供應用盡禁按。
- 金額不足、倉庫格不足以紅色漂浮文字從點擊處向上淡出，取代原金額不足 alert。保留既有逐件透支規則。
- 未成交商品不得扣款或減少實際供應；預覽與成交按同一計畫，超額新種類不加入購物車。工程處理：既有超額或部分成交的未成交行留在購物車供調整，不再默默清除；無歷史退款機制。
