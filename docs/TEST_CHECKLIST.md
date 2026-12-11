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
