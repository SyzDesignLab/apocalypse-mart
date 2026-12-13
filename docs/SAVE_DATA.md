# SAVE_DATA｜本機存檔 V7
唯一 key apocalypse-mart:save，服務 src/services/storage/gameSave.ts，型別及版本 src/domain/session.ts。保留 V6 的永久資料及 run（day/phase/money/finished、seed、inventory、supplier、trading、purchaseCart、feedbackPending）。新增 economy：firstDay（首個可記錄日）、legacyHistory（缺失舊歷史）、history（已確認 DailyStatement[]）、outcome（null、bankrupt、financialComplete、legacyComplete）。日結算含期初現金推算、進貨、實收、小費、商品成本、罰款、折讓、現金淨變動、損益、期末現金、連續負債日數。深夜確認一次性保存日結算及結果/下一日；失敗不推進、不重複扣款。V1–V6 遷移保留原資金及已存在的資料，舊歷日結算不可重建、不追扣、不補造，從當日累計已知日數；歷史已終態 V1–V6 保留 legacyComplete，不追溯判勝負。舊當日收據若未保存，當日摘要只能推算已知流量。未知/壞檔保留原始資料。V7 驗證歷日連續、算式、負債日數與結果。存檔不具跨分頁鎖或防作弊，請勿同時操作多分頁。正式戰鬥與市場事件後續擴充需遷移與測試。

## DEV-04 驗收修訂｜取消小費與現金淨變動格式
使用者確認目前取消小費機制：所有新交易小費固定為0，滿意度及顧客反應保留；不額外加現金。收銀回饋、營業與每日/歷日財務摘要移除獨立小費顯示。V7 欄位保留供相容：舊版實際已取得的小費及金錢、歷史結算不追扣、不改寫；舊小費併入營業實收，存檔接受合法歷史值或0。現金淨變動僅顯示帶符號數字（+16、-16、0），黃昏、深夜及歷日一致，不改其他數值或幣別。此決策取代舊小費規則，未經使用者確認不恢復。

## DEV-05 / V8
V8 在 V7 基礎新增可選 run.market：firstDay（首公告日）、notices（eventId/announcedDay/effectiveDay，含歷史及次日預告）、initialOffers（本日商品ID、實際初始進價與初始供應數量）。V1–V7 遷移至 V8 保留當日資料與財務歷史，不補造市場消息，下一日首次公告；已終止當局不推進。新局從第一天公告；每次跨日原子保存。V8 讀檔驗證事件排程與供應初始快照及交易價格一致，不改寫損壞存檔。舊 V7 客戶端不能讀 V8，避免回退舊站後覆蓋存檔。未來事件表或生成算法調整須保持舊資料可讀或設遷移；帳目使用當日快照、不重算已結算歷史。
