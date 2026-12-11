# 永久交接｜GDD V1.0 / DEV-02
Repository SyzDesignLab/apocalypse-mart；企劃 6/15，下一企劃 07。程式開發。DEV-01 十項人工驗收勾選完成，PR #2 已 merged；main 299ec2c4120a12b65c17d0a126cafea2266ebd62。工作分支 dev/DEV-02-procurement。不得代 Merge。
## 開工計畫
範圍：清晨單一供應商、五類商品資料（12 種暫定灰盒）、每日有限供應與 ±10% 進價波動（整數取整）、基礎售價不變；立即進貨、同一資金池、逐件透支判定、庫存種類上限 10、每級 +5 的容量純函式、同種堆疊、零數量釋放、成本帳面紀錄。批量購買只成交合法件數且顯示結果。倉庫唯讀跨階段，升級操作留 DEV-07、販售留 DEV-03、完整財務留 DEV-04、市場消息/預測留 DEV-05。無一般效期。
存檔 schema v2：當局 seed、供應清單、庫存；新局及次日清晨先生成再同步保存；v1 相容遷移使用舊資料固定 hash seed，在繼續時先寫入 v2 才進入畫面，保留當局與永久資料；v2 嚴格驗證。隨機只在新局/跨日生成，不因刷新或返回選單變更。無新增依賴。集中商品參數於 src/data/products.ts，純 domain procurement/inventory，feature components，storage migration，測試與文件。
驗收：DEV-01 回歸、採購限制/供應耗盡/跨日/存檔/10種上限/批量透支/v1 遷移/損壞 v2/成本、手機桌機；CI 及 Pages 版本核對。商品種類、成本、價格、供應量、初始空庫存均為暫定工程測試值，非正式平衡。沒有新增正式企劃決策。使用者只需線上測試後手動 Merge，未合併不得進 DEV-03。
## 已實作（待 CI）
新增 12 商品、供應商、商品分類、單/批購買、有限供應、價格波動、倉庫與成本、v2 遷移、存檔保護、純函式及 E2E；未開放販售/棄置/倉庫升級。新舊資料遷移與每日供應先保存，測試結果及 Pages 待確認。無新增依賴或正式企劃決策。使用者手動驗收與 Merge 前不得進 DEV-03。

初次 CI 48822184191：npm ci 通過，TypeScript 存檔驗證型別收窄失敗（TS2339/TS18046），後續步驟未執行。已修正欄位型別及 offers 區域變數，待完整重測。

## 最新實測與交付
PR #3 https://github.com/SyzDesignLab/apocalypse-mart/pull/3 。CI 48822411893（1b987a8c683106a0981d0c937b7395f26df58398）completed/success：npm ci、typecheck、Vite build、44 項 Playwright（dev/preview 各22；24項回歸+20項新增）、Pages 部署、公開 HTML 與 build-info commit 核對均通過。https://github.com/SyzDesignLab/apocalypse-mart/actions/runs/48822411893 。線上 https://syzdesignlab.github.io/apocalypse-mart/ 。初次 TypeScript 錯誤已修正。此後僅補記文件，程式不變；合併前核對最新 HEAD CI 綠燈。使用者待辦：直接網頁依 TEST_CHECKLIST.md 人工驗收，確認後親自 Merge PR #3；不下載、不安裝。若錯誤留本 PR 修正。DEV-03 僅在 PR #3 merged 且 main 含成果後開始，櫃台、分類、訂單與結帳。GDD V1.0（6/15）不變。
限制：所有 12 種商品、初始空庫存及價格/供應數值為暫定工程選擇，無實戰平衡結論；零數量釋放/每級+5 為已測純函式，玩家販售/升級未開放。當日供應驗證依 seed、當前商品資料及供應參數，之後改動商品 ID、順序、價格或生成參數前需設計相容遷移，不能讓有效舊檔變壞檔。v1 遷移保留原日期/金錢/階段及永久資料，新增空庫存與當日供應。無跨裝置同步或多分頁原子鎖。
