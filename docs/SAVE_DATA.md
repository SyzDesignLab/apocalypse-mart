# SAVE_DATA｜本機存檔
目前 schema V6；唯一 key apocalypse-mart:save，服務 src/services/storage/gameSave.ts，型別及版本 src/domain/session.ts。保存永久解鎖及當局資料（day/phase/money/finished、seed、inventory、supplier、trading、purchaseCart、feedbackPending）。V1–V5 在繼續時遷移，未知/壞檔不無聲覆蓋；舊交易不追改，舊負債保留。確認進貨與交易先驗證後一次寫入，成功才更新 state；寫入失敗保持原畫面與數據。舊值比對不等同跨分頁鎖，請勿多分頁同時遊玩。V6 本批不變；DEV-04 帳本尚未實作，改 schema 須寫遷移及相容測試。
