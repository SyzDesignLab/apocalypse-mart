# 驗收清單
## DEV-00（2026-12-11）
- [x] 五個測試來源檔案 Git blob SHA 與遠端一致：src/main.ts、src/config/game.ts、src/style.css、tsconfig.json、package.json。
- [x] Node 22.16.0、系統 TypeScript 5.8.3：npm run typecheck 通過；非指定 5.9.3。
- [x] 編譯後 JS 以 Node DOM stub 測試：標題、$300（暫定）、第 1/7 日、五階段、僅第一階段高亮、無假按鈕。
- [x] Chromium 內嵌編譯後 JS/CSS 測試 320×568、390×844、1440×900，無水平溢出、水平置中、無 console/page error；320×568 需垂直捲動（738 px 高）。
- [ ] npm install 成功並提交 lockfile。實測 npm install --offline --ignore-scripts --no-audit --no-fund：ENOTCACHED。
- [ ] 使用 package.json 指定版本執行 npm run typecheck。
- [ ] npm run build 成功且 dist/index.html 存在。實測失敗：vite: not found（依賴未安裝）。
- [ ] npm run dev 與 preview 可開啟。localhost HTTP 測試遭環境 ERR_BLOCKED_BY_ADMINISTRATOR，未能驗證 Vite 伺服器。
- [ ] 正式 Vite 產物實際瀏覽器測試。
## DEV-01（未開始）
- [ ] 存檔與恢復各階段，版本驗證，損壞檔案處理；隨機結果不可因重讀改變。
## 後續回歸測試（未開始）
- [ ] 不重複扣進貨成本；逐件透支、負數禁付費；非緊急升級不得透支；三日及末日負債破產。
- [ ] 倉庫同種一格、零釋放、10+5；不設一般商品效期。
- [ ] 白天無倒數；夜戰暫停與操作限制；合成不可免費維修、免費初始設備不可變現。
- [ ] 每階段存檔、章節／無盡進度隔離、永久解鎖保留。
測試必須記錄執行命令、結果、環境及阻礙；不得將未執行項目標示通過。

## GitHub Actions 補充（2026-12-11）
- [x] run 48811880058：npm install 成功（lockfile 尚未提交）。
- [x] 指定版本 npm run typecheck 成功。
- [x] npm run build 成功，test -f dist/index.html 成功。
- [ ] 正式 Vite dev/preview 與正式產物瀏覽器測試。
- [ ] 提交 package-lock.json。
CI：d98ca4441964dd68bd7ecf115e80a237ffafc1f2；https://github.com/SyzDesignLab/apocalypse-mart/actions/runs/48811880058。上方本機阻礙為歷史紀錄，正式建置已由 CI 通過。

## DEV-00 React 遷移（本次驗收）
舊版通過紀錄只代表舊版，不得沿用為 React 結果。
- [ ] CI 安裝、指定版本 typecheck、build、dist/index.html。
- [ ] Playwright Chromium：dev 與 preview 伺服器、320×568、390×844、1440×900；標題、$300、第 1/7 日、五階段、清晨高亮、無水平溢出、水平置中、無 page error/console error。
- [ ] package-lock.json 提交，後續 npm ci 可重現。
### 使用者人工驗收（線上）
不下載、不安裝、不執行終端指令。待 GitHub Pages 部署成功、核對版本後，直接用手機與電腦瀏覽器開啟助手提供的線上測試網址。確認標題、$300（暫定）、第 1/7 日、五階段與清晨高亮；桌機置中、手機無水平溢出或文字截斷；重新整理正常。短視窗可垂直捲動。發現錯誤回報截圖及裝置。CI 與人工驗收完成後親自 Merge PR #1。

React 初次 CI 48812698500：依賴、typecheck、build、dist 通過；Playwright 瀏覽器安裝失敗（Ubuntu 26.04 不相容），E2E 未執行。修正 CI runner 為 Ubuntu 24.04 後重新驗證。

## 最新 React 驗收
- [x] CI 48812916888 依賴安裝、指定版本 typecheck、build、dist。
- [x] Playwright dev/preview 三尺寸共六項通過；無頁面錯誤、水平溢出，置中、標題、資金、天數、階段及刷新正常。
- [x] 從該次 CI 取回實際生成的 package-lock.json 並提交。
- [x] 最終提交 npm ci 與完整 CI 再驗證：48814122554 success。
- [ ] 使用者人工驗收（灰盒，沒有可玩功能）；親自 Merge PR #1。

## 線上部署驗收
- [ ] GitHub Pages 已啟用且允許開發分支部署。
- [ ] 當前開發分支 CI 成功、Pages 部署成功。
- [ ] 線上網頁與 build-info.json 可讀取，commit/ref 與本批版本相符。
- [ ] 使用者只用瀏覽器人工驗收，親自 Merge。

## DEV-01 驗收（待 CI）
DEV-00 七項人工驗收勾選完成、PR #1 merged。DEV-01 dev/preview 各12項：三尺寸、逐階段刷新、跨日、七日上限、新局確認及永久保留、三種無效存檔、寫入失敗、舊分頁衝突、讀取失敗。
人工：開既有網址；無存檔時繼續不可按，開始後 $300、第1/7日、清晨；依序手動推進，刷新按繼續驗證恢復，深夜確認才跨日；返回選單繼續；新局取消再確認；手機無水平溢出；可測第7日止於流程測試結束。無需下載安裝。未實作隨機結果、採購、顧客、戰鬥、勝負。

### DEV-01 實測結果
- [x] CI 48819579646 npm ci、typecheck、build、dist。
- [x] Playwright 24 passed：dev/preview 各12項。
- [x] Pages 部署及公開 HTML、build-info commit 核對成功（fe3191bdca1b4b5d07c133f4de02d751223e8af5）。
- [ ] 使用者線上人工驗收及親自 Merge PR #2；最新文件提交後的 CI 須綠燈。

## DEV-02（待 CI）
DEV-01 十項人工驗收已勾選，PR #2 merged。回歸 24 項 + 新增 20 項（dev/preview 各10）預計 44 項。驗收：清晨採購、即時扣款、入庫、同種堆疊、10種類上限、有限供應、批量透支一次、跨日刷新/庫存保留、重載不刷新、v1 遷移、壞檔及寫入錯誤、分類、手機、純函式零數量釋放/容量。
人工：開始新局（確認會清除當局）；清晨選分類、買瓶裝水兩次，核對單價/資金/供應/庫存；買至售完、刷新並繼續確認不補貨；新局買不同10種，確認第11種禁買，同種仍可買；新局反覆買5件至負債確認停止後續付費；進白天確認採購消失，推至次日確認供應刷新、庫存與資金不變；手機操作，回主選單繼續。若有舊版存檔可先測繼續保留階段/資金；無需編輯存檔或下載。零數量釋放與升級容量純函式測試，未開放玩家販售/升級，不列人工操作。

初次 CI 48822184191：npm ci 通過，TypeScript 存檔驗證型別收窄失敗（TS2339/TS18046），後續步驟未執行。已修正欄位型別及 offers 區域變數，待完整重測。

### DEV-02 實際結果
- [x] CI 48822411893：npm ci、typecheck、build、dist。
- [x] Playwright 44 passed：dev/preview 各22（24 回歸、20 新增）；零數量釋放與容量公式為純規則測試，未開放操作。
- [x] Pages 部署、公開 HTML 及 build-info commit 1b987a8c683106a0981d0c937b7395f26df58398 核對通過。
- [ ] 使用者線上人工驗收、最新 CI 綠燈及親自 Merge PR #3。
## DEV-03（待 CI）
PR #3 已 merged。人工：新局買瓶裝水、茶、乾糧等；開始營業，首客瓶裝水；點擊/桌機拖曳、退回、空貨架、免費提示、正確/錯誤/預算、收銀台與存檔；正確結帳核對資金、庫存、成本、小費；另局測替代、部分、拒絕、負債販售；處理最後一位自動黃昏，提前打烊取消/確認、未成交商品保留；次日訂單刷新，手機點擊與布局。舊存檔繼續保留進度；無需下載。未開放正式特殊交易、好感/回訪、手機拖曳、財務破產。
首次 CI 48826953073：型別檢查因收銀提示字串被替換操作破壞而失敗；已修正 useGameSession，待重測。未執行 E2E 或部署。
CI 48827097246：型別與 build 通過；68 項中 66 通過、2 項桌機拖曳掃描失敗。增加靠近貨架的黏性掃描區、限制貨架捲動高度、禁止拖曳文字選取；保留真實滑鼠拖曳測試，待重跑。未部署。

### DEV-03 實測結果
- [x] CI 48827388295 npm ci、typecheck、build、dist。
- [x] Playwright 68 passed（44 回歸、24 新增），含實際滑鼠拖曳、手機點擊、存檔恢復、四級滿意度與成交、成本、拒絕及打烊、跨日、V1/V2 遷移。
- [x] Pages 部署與公開版本核對成功：f0802c01a2af110fe1205470376ec6bba8a16514。
- [ ] 使用者線上人工驗收及最新 CI 確認，親自 Merge PR #4。
### DEV-03 驗收修正（待 CI）
人工：首客要求水，買餅乾後直接結帳，應可按、顯示生氣台詞、無小費、預算內收入增加；另局魚罐頭超預算，仍可按但拒付、庫存不變；正常/替代/部分/拒絕保持；比對參考圖上下順序、分類頁籤、三欄商品、點選收銀台商品退回、桌機拖至掃描區、手機無水平溢出。既有V3繼續不重置。預計76項；部署未確認。

### 驗收修正結果
- [x] CI 48831226711 型別與正式建置、76 項測試全部通過（含錯誤商品/超預算結帳、生氣台詞、V3遷移、參考布局與分類，原拖曳回歸）。
- [x] Pages 部署及公開版本核對成功。
- [ ] 使用者線上重新驗收兩項修改及暫定金錢處理；最新 CI 通過後自行 Merge PR #4。
