# 末日便利商店｜Apocalypse Mart
世界已經崩壞，但生活仍要繼續。

直式 2D 模擬經營 × 合成塔防 × Roguelite 網頁遊戲。
目前：GDD V1.0（6/15），DEV-03 採購及白天販售原型，尚非可玩七日原型。

## 使用者線上驗收
使用瀏覽器直接開啟已確認的 GitHub Pages 測試網址（https://syzdesignlab.github.io/apocalypse-mart/；部署狀態以 HANDOFF.md 為準）。無需下載、安裝或終端指令。

## 開發者本機指令（非使用者驗收要求）
需要 Node.js 22 LTS（至少 22.12）與 npm。
```sh
npm install
npm run dev
npm run typecheck
npm run build
npm run preview
```
開發伺服器網址以終端輸出為準；build 產出 dist/。
開發與自動測試由 GitHub Actions 處理；已提交 package-lock.json。線上部署狀態見 HANDOFF.md。

## 文件
- [程式架構](docs/ARCHITECTURE.md)
- [正式企劃](docs/GDD.md)
- [決策紀錄](docs/DECISIONS.md)
- [工作交接](docs/HANDOFF.md)
- [開發路線](docs/DEVELOPMENT_ROADMAP.md)
- [測試清單](docs/TEST_CHECKLIST.md)
- [數值設定](docs/BALANCE.md)

目前使用灰盒素材；不要把畫面占位、文件或預留介面視為完成的玩法。

開發採每批一 PR，由使用者手動 Merge 後才進下一批。人工驗收見 TEST_CHECKLIST.md；交接以 HANDOFF.md 為準。
DEV-01：手動測試五階段與七日上限，成功轉移立即存檔，不是正式勝負。請勿同時操作多分頁。
DEV-02：清晨採購、倉庫及每日供應；舊 v1 存檔繼續時遷移 v2，尚無實際販售或戰鬥。
DEV-03：白天取貨、收銀與顧客訂單；結帳收入與庫存即時保存。V1/V2 繼續時遷移 V3；夜戰仍為占位。
DEV-03.1：採購購物車與錯誤結帳懲罰，GDD V1.1（7/15），存檔 V5；CI 待驗證。

DEV-03.1 已通過 88 項測試與 Pages 版本核對（CI 48838130615）；待使用者驗收及 Merge #6。
