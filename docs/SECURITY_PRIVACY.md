# SECURITY_PRIVACY｜安全與隱私
現行為靜態網頁、本機 LocalStorage 存檔，未實作帳號、後端、付款、分析追蹤；不保證瀏覽器/託管平台完全無紀錄。GitHub repo 既有公開狀態，不提交秘密、token、私鑰、個資或真實玩家存檔；.env 及測試輸出忽略。CI 預設 contents:read，僅通過測試的受信任分支 deploy job 取得 pages:write 與 id-token:write；PR 不部署。測試站為公開網站。存檔不具防作弊或加密保證，清理瀏覽器資料可遺失存檔；不信任外部資料。依賴及授權需在發布前另做安全審查，未完成全面稽核。

## 2026-12-13｜恢復先測試後 Merge（最新授權）
使用者已於 2026-12-13 授權恢復既有 GitHub Pages 公開開發測試站的自動更新。受信任的 dev/**、main push（或同分支手動 workflow_dispatch）在 CI 全通過後部署同一份已測 dist，核對公開 HTML 與 build-info.json 的 commit；PR 事件只測試不部署。測試站 https://syzdesignlab.github.io/apocalypse-mart/ 是公開開發預覽，非正式發布。未核對版本不得交付人工驗收；有問題在原 PR 修正；確認無阻擋問題後由使用者手動 Merge。正式遊戲發布、其他公開網站或渠道仍需另行明確授權。不得提交秘密或私人資料。
