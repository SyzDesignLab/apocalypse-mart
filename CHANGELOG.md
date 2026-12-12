# Changelog
## DEV-00 / 0.0.1 — 2026-12-11
- 初始化 GDD V1.0、永久工作規範、決策、交接、測試、路線與數值文件。
- 建立 Vite + TypeScript 靜態灰盒框架、五階段顯示、直式 CSS 及集中設定。
- 驗證五個來源檔案 blob SHA；系統 TS 5.8.3 型別檢查、Node DOM stub、Chromium 三尺寸內嵌測試通過。
- 環境無依賴快取且無外網，正式 Vite build/dev/preview 及 lockfile 未完成；詳見 TEST_CHECKLIST。
- 不包含存檔、採購、販售、加工、塔防或完整七日循環；尚未完整驗收。

- GitHub Actions run 48811880058（d98ca4441964dd68bd7ecf115e80a237ffafc1f2）依賴安裝、指定版本型別檢查、Vite build 與 dist/index.html 均通過；正式產物瀏覽器測試及 lockfile 未完成。PR #1 為草稿。

## DEV-00 React 修訂 — 2026-12-11
- 使用者指定 React、分層分類、每批手動 Merge、永久交接與人工測試回報。
- 改為 TSX React 元件、Vite React plugin、分類目錄；保留原灰盒規格，未新增玩法。
- 新增 Playwright dev/preview 瀏覽器檢查及 CI 產物；此次結果待驗證。
- React CI 48812698500 正式建置通過；Playwright 不支援 Ubuntu 26.04，固定 Ubuntu 24.04 後重測；新增鎖定檔回存用輸出。
- CI 48812916888 成功（Ubuntu 24.04）：React build、dev/preview Chromium 六項 E2E 全通過。取回真實 package-lock.json、改用 npm ci；待最終 CI 驗證與使用者 Merge。
- 最終鎖定檔 CI 48814122554 成功。
- 使用者指定人工驗收不下載、不安裝，改 GitHub Pages 線上驗收；新增 CI Pages 部署及 build-info.json，待部署確認。

## DEV-01
- DEV-00 PR #1 merged；新增主選單、五階段灰盒切換、七日上限、LocalStorage v1 存檔、重開確認及錯誤保護。無新增依賴；CI 待確認。
- DEV-01 CI 48819579646 success：24 E2E、正式 build、Pages 及公開版本戳驗證成功。待使用者人工驗收及 Merge PR #2。

## DEV-02
- DEV-01 PR #2 merged；清晨供應商、12 暫定商品、有限供應與進價波動、立即採購與逐件透支限制、倉庫容量及堆疊。
- 存檔 v2 與 v1 遷移，保存每日隨機供應、累計成本；新增測試，CI 待確認。

初次 CI 48822184191：npm ci 通過，TypeScript 存檔驗證型別收窄失敗（TS2339/TS18046），後續步驟未執行。已修正欄位型別及 offers 區域變數，待完整重測。
- DEV-02 修正 TypeScript 存檔驗證後 CI 48822411893 success：44 E2E/規則測試通過，Pages 及公開版本戳核對成功。待人工驗收及 Merge PR #3。
## DEV-03
- PR #3 merged。新增白天灰盒貨架/收銀、需求與預算、替代/部分/拒絕、四級滿意度與小費、真實收入及成本、訂單推進及提前打烊。
- V3 存檔及 V1/V2 遷移；暫定平衡；CI 待確認。Playwright 依賴安裝有限重試。

- DEV-03 修正收銀提示字串及桌機拖曳，CI 48827388295 success：68 項自動測試、Pages 與公開版本核對成功；待人工驗收及 Merge。
- DEV-03 使用者驗收修訂：錯誤商品仍可確認結帳並顯示顧客生氣台詞；重排參考圖1櫃台，新增 V4 存檔遷移、灰盒 SVG 圖示與分類頁籤；CI 待確認。

- DEV-03 驗收修正 CI 48831226711：76 項測試通過、Pages 部署及公開版本核對通過，等待使用者重新驗收。
## DEV-03.1
- 使用者新規格：錯誤交易罰款及商品帶走；清晨網購購物車與確認預覽。V5 存檔；舊收據保留。CI 待驗證。

- DEV-03.1 CI 48838130615 success：修正提示字串後 88 項測試、建置、Pages 與版本核對通過；待人工驗收及 Merge PR #6。
- DEV-03.1 第二次驗收：採購金額/庫存提示、超預算按預算成交及顧客離場確認，V6；CI 待確認。

- DEV-03.1 第二次修正 CI 48955710152：96 項測試及 Pages 精確版本核對成功，待人工驗收。
## DEV-03.2 採購驗收修訂
- 剩餘可買 0 件時紅字、整張商品卡暗化、供應用盡禁按。
- 金額不足、倉庫格不足以紅色漂浮文字從點擊處向上淡出，取代原金額不足 alert。保留既有逐件透支規則。
- 未成交商品不得扣款或減少實際供應；預覽與成交按同一計畫，超額新種類不加入購物車。工程處理：既有超額或部分成交的未成交行留在購物車供調整，不再默默清除；無歷史退款機制。
- DEV-03.2：PR CI 48977475778 104 passed，型別及正式建置通過；Pages push 尚待完成，PR #7 保持 Draft。
