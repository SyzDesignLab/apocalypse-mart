# 末日便利商店｜Apocalypse Mart
React + Vite + TypeScript 直式 2D 模擬經營、合成塔防、Roguelite。GDD V1.1（7/15），DEV-03.3 PR #8 已合併；DEV-04 每日財務結算；非完整七日可玩原型。最新事實以 HANDOFF 為準。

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
CI 在 GitHub Actions 執行，Linux 可需 chromium 系統依賴。npm test 先 build 再測 dev/preview。lint 為現有 TS parser 的自訂架構檢查，非完整 ESLint。未增依賴。人工驗收免下載、免安裝。CI 通過後自動更新[開發測試站](https://syzdesignlab.github.io/apocalypse-mart/)，核對 build-info.json 的 commit 再交付；正式發布需另行授權。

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

自2026-12-17起，使用者確認方案並授權開始修改後，助手於完整CI與預覽核對通過時自行Merge開發PR；先核對最新版、測試及交接，再繼續。
## 2026-12-13｜全面取消購買透支（最新使用者正式決策）
- 取消最後一次單件透支，適用全部付費購買、建造、升級與維修，不論日夜；必須足額，成交後現金不得因上述行為變成負數或增加負債。清晨商品與未來防禦設備購物機制均遵循此原則。其他設備的購買時機、格數及操作規則仍按既有企劃，具體介面待08，不提前實作。
- 批量選購不受金額限制，只受供應量及貨架種類限制；確認購物車時採整筆原子驗證，任何不足均拒絕整筆，不部分成交。非空購物車的確認按鈕維持可點擊，點擊失敗從點擊處紅色漂浮「金額不足」或「貨架格不足」，不扣款、不改庫存/供應/購物車。
- 現行唯一新增負債來源為錯誤販售商品的現金罰款（允許金錢變負或加深負債）；正確超預算商品按顧客預算成交、只少收收入不另扣差額。歷史存檔既有負債保留，不追溯退款或歸零。負債時可正常販售、出售設備及免費合成，恢復資金後依足額條件購買。三日及章節末破產規則不變。取代所有舊透支例外，包括必要維修與夜間設備。

## 2026-12-13｜恢復先測試後 Merge（最新授權）
使用者已於 2026-12-13 授權恢復既有 GitHub Pages 公開開發測試站的自動更新。受信任的 dev/**、main push（或同分支手動 workflow_dispatch）在 CI 全通過後部署同一份已測 dist，核對公開 HTML 與 build-info.json 的 commit；PR 事件只測試不部署。測試站 https://syzdesignlab.github.io/apocalypse-mart/ 是公開開發預覽，非正式發布。未核對版本不得交付人工驗收；有問題在原 PR 修正；依2026-12-17最新授權，確認無阻擋問題後由助手Merge已授權的開發PR。正式遊戲發布、其他公開網站或渠道仍需另行明確授權。不得提交秘密或私人資料。
## DEV-03.3｜選購與付款分離、窄版修正（最新使用者決策）
選購頁及購物車增加商品均不限制金額（含零元及負債時的未付款選購）；+5 只受剩餘供應量限制，貨架種類預留限制及售完禁按維持。超額時下訂總額紅字，但不因金額阻止選購或跳漂浮警告。只有購物車按確認進貨才檢查資金，超額整筆拒絕、紅色金額不足漂浮、不扣款不入貨架不減供應不清空。此決策取代所有舊版按可負擔數量限制選購的規則，不恢復任何透支。窄版按鈕須留在卡片內，必要時移除按鈕換行，商品列表可改一欄。其他遊戲規則與 V6 不變。
DEV-04：每日財務結算與 V7 存檔已提交；最新狀態以 HANDOFF 與 PR 為準。啟動命令與部署流程不變。

DEV-05：市場消息、供需事件、預測、V8 存檔；DEV-04 PR #9 已合併。最新進度以 HANDOFF/PR/CI 為準。啟動方式不變。
## DEV-06｜熱水機原型（暫定候選，非新企劃定案）
清晨足額購買熱水機$45；隔日起每日一位指定沖泡泡麵顧客（保留既有來客數及類別/指定混合），當日已生成訂單不變。泡麵原料既有貨架採購；接單後工作台兩步沖泡、送收銀台，不等待或推進時間；扣一包原料並保留移動加權成本，成品不占一般貨架，退回工作台不能還原原料。沖泡售價=當日原料售價+$8，訂單預算95為灰盒暫定。未售成品結算報廢，成本列營業損益，不重扣現金；設備支出列現金流、非營業損益。V9保留舊V1–V8資料，optional processing記購買日及成品成本，新有設備日orderModel3；舊訂單不重抽。暫不定案/實作設備升級效益、微波爐、完整料理、其他原料。無新增依賴。
## DEV-07｜持續經營與建設原型
最新使用者明示：連續七日（非第七個遊戲日）深夜結算資金負數才破產，非負重置；取消七日強制結束，維持五時段與每日結算/自動存檔。已實作持續日數及市場公告延伸，無區域解鎖/星級/跨區域/復原。GDD/DECISIONS/AGENTS仍待企劃對話正式同步，本次不覆蓋。V10保留V1–V9已生成資料，legacyTerminal標記舊終態不復活；進行中舊第7日如原本無公告，market.skipDaySeven保存此例外，不補造第8日事件，第9日後恢復原排程。舊版本驗證用舊3日/7日規則，新存檔用七日連續負債；存檔日數正安全整數，無玩法天數上限。市場公告長度先驗證再重建；長局歷史仍持續累積，未裁切或改用新資料庫。
建設獨立三級：商店沿用inventory.level，容量10/15/20；前院yardLevel固定3欄9/12/15格，保留編號；大門gateLevel與商店HP獨立。construction可選欄位，缺失視為初始未損傷（商店依既有level），有動作才保存，跨日保留等級及HP；當日upgrades/repairs支出於結算後清零。暫定數值：店/門最大HP 100/160/240；商店升級180/300、前院150/250、大門120/200；維修每點1，清晨/黃昏建設及維修。升級僅增加耐久上限差值，保留絕對損傷；部分維修最多指定點數且按可負擔量，完整維修需足額，不透支。升級費列現金支出，維修同時列營業損益，深夜不再扣款。灰盒UI非正式美術。未接入戰鬥、自然傷害、商店歸零的實戰失敗及復原、經營設備升級、新商品解鎖、農田及自由裝潢；維修自動化測試用受損fixture，不提供正式作弊按鈕。現有商品數量少於高級貨架容量，並非新增商品。
