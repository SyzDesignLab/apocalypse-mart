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
## DEV-03.2 最新驗收決策（取代先前清晨採購透支及部分成交規則）
- 今後玩家介面及現行規格統一稱「貨架」，種類容量仍為10種、每級+5；同種堆疊規則不變。歷史決策保留供追蹤，內部 inventory/warehouse 欄位及測試識別碼不改，避免存檔破壞。
- 清晨進貨不得透支：購物車累計金額加本次選購不得超過目前金錢；預留貨架種類不得超過容量。金額不足／貨架格不足紅色漂浮提示，拒絕本次加入或增加，減少／移除不受限。＋5 件若剩餘供應少於5仍依既有規則取剩餘量，但若該次總額不足則整次不加入。
- 確認進貨再次驗證整筆購物車；任何超額、滿格（指超過容量）或無法完整成交的舊購物車均不成交、不扣錢、不入貨架、不減供應，保留原購物車供調整。足額且容量合法才能整筆成交。受限按鈕仍接收點擊以顯示漂浮提示，不執行交易。
- 本次只取消清晨商品採購的最後單件透支；其他夜間設備、必要維修等尚未實作的透支規則不擅自變更。錯誤交易罰款仍可造成負債，破產規則不變。

### 目前責任對照（非新架構搬遷）
現行 src/domain（game）、src/state（store）、src/components（ui）、src/app、src/features、src/data、src/config、src/services/storage、src/styles、public/assets、tests/e2e 已存在。尚無必要才新增 src/assets、devtools、tests/unit，不建立空目錄。Hooks 原則見 AGENTS；CI 已恢復通過測試後的 Pages 開發預覽，保留 lint、typecheck、test、build 及 artifact。
## DEV-03.2 最新驗收與工程規範（2026-12-12）
- 批量選購按 min(欲增加數量、剩餘供應量、剩餘預算可買量) 加入；預算限制使數量減少時仍顯示紅色「金額不足」。例如單價10、剩餘預算30、供應至少5，按+5實際加入3。新種類超出貨架格時加入0。只有選購，不扣現金。
- 確認進貨仍整筆原子驗證，若金額不足或貨架格不足，紅色漂浮提示、購物車保留、現金/庫存/供應不變；既有負債仍顯示，不擅自清除，禁止再進貨形成或增加負債。
- 歷史決策：曾暫停自動部署；已由 2026-12-13 恢復測試站授權取代，正式發布仍須另行授權。
## 2026-12-13｜全面取消購買透支（最新使用者正式決策）
- 取消最後一次單件透支，適用全部付費購買、建造、升級與維修，不論日夜；必須足額，成交後現金不得因上述行為變成負數或增加負債。清晨商品與未來防禦設備購物機制均遵循此原則。其他設備的購買時機、格數及操作規則仍按既有企劃，具體介面待08，不提前實作。
- 批量選購仍可加入實際可負擔的數量並顯示金額不足；確認購物車時採整筆原子驗證，任何不足均拒絕整筆，不部分成交。非空購物車的確認按鈕維持可點擊，點擊失敗從點擊處紅色漂浮「金額不足」或「貨架格不足」，不扣款、不改庫存/供應/購物車。
- 現行唯一新增負債來源為錯誤販售商品的現金罰款（允許金錢變負或加深負債）；正確超預算商品按顧客預算成交、只少收收入不另扣差額。歷史存檔既有負債保留，不追溯退款或歸零。負債時可正常販售、出售設備及免費合成，恢復資金後依足額條件購買。三日及章節末破產規則不變。取代所有舊透支例外，包括必要維修與夜間設備。

## 2026-12-13｜恢復先測試後 Merge（最新授權）
使用者已於 2026-12-13 授權恢復既有 GitHub Pages 公開開發測試站的自動更新。受信任的 dev/**、main push（或同分支手動 workflow_dispatch）在 CI 全通過後部署同一份已測 dist，核對公開 HTML 與 build-info.json 的 commit；PR 事件只測試不部署。測試站 https://syzdesignlab.github.io/apocalypse-mart/ 是公開開發預覽，非正式發布。未核對版本不得交付人工驗收；有問題在原 PR 修正；確認無阻擋問題後由使用者手動 Merge。正式遊戲發布、其他公開網站或渠道仍需另行明確授權。不得提交秘密或私人資料。
## DEV-03.3｜選購與付款分離、窄版修正（最新使用者決策）
選購頁及購物車增加商品均不限制金額（含零元及負債時的未付款選購）；+5 只受剩餘供應量限制，貨架種類預留限制及售完禁按維持。超額時下訂總額紅字，但不因金額阻止選購或跳漂浮警告。只有購物車按確認進貨才檢查資金，超額整筆拒絕、紅色金額不足漂浮、不扣款不入貨架不減供應不清空。此決策取代所有舊版按可負擔數量限制選購的規則，不恢復任何透支。窄版按鈕須留在卡片內，必要時移除按鈕換行，商品列表可改一欄。其他遊戲規則與 V6 不變。
## DEV-04 經濟分層
src/domain/economy.ts 純函式由已成交供應差額及交易收據建立日摘要；現金淨變動＝實收＋小費−進貨−罰款，損益＝實收＋小費−移出商品成本−罰款；折讓只資訊顯示。session.advanceRun 深夜確認一次保存歷史及判定 outcome；state 原子存檔後更新 React。features/economy 僅呈現；V7 storage 驗證歷日順序、算式及負債連續性。未來市場/設備支出須擴充現金流來源，不可改動已保存歷史。

## DEV-05 市場架構
資料表 src/data/marketEvents.ts 集中灰盒事件參數；domain/market.ts 純公告排程、有效事件及需求類別預測；session 在新局與跨日原子生成 supplier/trading/market 快照。procurement 與 checkout 接受當日有效事件，不於渲染或讀檔重新抽取。economy 以已保存初始供應量及進價計算採購，舊局當日無快照時沿用舊算法。storage V8 驗證公告、價格、供應、訂單及歷史；features/market 只顯示，不揭露完整訂單。參數與算法日後變更必須保留舊版驗證或遷移策略。

## DEV-05 驗收修訂｜訂單多樣性
使用者回報醫療事件連續顧客同為35元預算，要求增加預算差異及指定商品需求。新生成日擴充各類商品的指定、類別及多件訂單；同日不同範本與不同預算，至少一位指定與一位類別顧客，事件增加相關訂單但不複製單一範本。新增預算/範本與選擇算法為灰盒暫定；同類仍可能多位，市場影響不取消。舊V8及更早已生成訂單按原 model1 讀取，新生成日使用 trading.orderModel=2，舊交易及價格不重算。V8版本號不變。既有超預算成交、錯誤罰款、無小費等保持。
## DEV-06｜熱水機原型（暫定候選，非新企劃定案）
清晨足額購買熱水機$45；隔日起每日一位指定沖泡泡麵顧客（保留既有來客數及類別/指定混合），當日已生成訂單不變。泡麵原料既有貨架採購；接單後工作台兩步沖泡、送收銀台，不等待或推進時間；扣一包原料並保留移動加權成本，成品不占一般貨架，退回工作台不能還原原料。沖泡售價=當日原料售價+$8，訂單預算95為灰盒暫定。未售成品結算報廢，成本列營業損益，不重扣現金；設備支出列現金流、非營業損益。V9保留舊V1–V8資料，optional processing記購買日及成品成本，新有設備日orderModel3；舊訂單不重抽。暫不定案/實作設備升級效益、微波爐、完整料理、其他原料。無新增依賴。
