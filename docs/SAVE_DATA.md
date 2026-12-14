# SAVE_DATA｜本機存檔 V7
唯一 key apocalypse-mart:save，服務 src/services/storage/gameSave.ts，型別及版本 src/domain/session.ts。保留 V6 的永久資料及 run（day/phase/money/finished、seed、inventory、supplier、trading、purchaseCart、feedbackPending）。新增 economy：firstDay（首個可記錄日）、legacyHistory（缺失舊歷史）、history（已確認 DailyStatement[]）、outcome（null、bankrupt、financialComplete、legacyComplete）。日結算含期初現金推算、進貨、實收、小費、商品成本、罰款、折讓、現金淨變動、損益、期末現金、連續負債日數。深夜確認一次性保存日結算及結果/下一日；失敗不推進、不重複扣款。V1–V6 遷移保留原資金及已存在的資料，舊歷日結算不可重建、不追扣、不補造，從當日累計已知日數；歷史已終態 V1–V6 保留 legacyComplete，不追溯判勝負。舊當日收據若未保存，當日摘要只能推算已知流量。未知/壞檔保留原始資料。V7 驗證歷日連續、算式、負債日數與結果。存檔不具跨分頁鎖或防作弊，請勿同時操作多分頁。正式戰鬥與市場事件後續擴充需遷移與測試。

## DEV-04 驗收修訂｜取消小費與現金淨變動格式
使用者確認目前取消小費機制：所有新交易小費固定為0，滿意度及顧客反應保留；不額外加現金。收銀回饋、營業與每日/歷日財務摘要移除獨立小費顯示。V7 欄位保留供相容：舊版實際已取得的小費及金錢、歷史結算不追扣、不改寫；舊小費併入營業實收，存檔接受合法歷史值或0。現金淨變動僅顯示帶符號數字（+16、-16、0），黃昏、深夜及歷日一致，不改其他數值或幣別。此決策取代舊小費規則，未經使用者確認不恢復。

## DEV-05 / V8
V8 在 V7 基礎新增可選 run.market：firstDay（首公告日）、notices（eventId/announcedDay/effectiveDay，含歷史及次日預告）、initialOffers（本日商品ID、實際初始進價與初始供應數量）。V1–V7 遷移至 V8 保留當日資料與財務歷史，不補造市場消息，下一日首次公告；已終止當局不推進。新局從第一天公告；每次跨日原子保存。V8 讀檔驗證事件排程與供應初始快照及交易價格一致，不改寫損壞存檔。舊 V7 客戶端不能讀 V8，避免回退舊站後覆蓋存檔。未來事件表或生成算法調整須保持舊資料可讀或設遷移；帳目使用當日快照、不重算已結算歷史。

## DEV-05 驗收修訂｜訂單多樣性
使用者回報醫療事件連續顧客同為35元預算，要求增加預算差異及指定商品需求。新生成日擴充各類商品的指定、類別及多件訂單；同日不同範本與不同預算，至少一位指定與一位類別顧客，事件增加相關訂單但不複製單一範本。新增預算/範本與選擇算法為灰盒暫定；同類仍可能多位，市場影響不取消。舊V8及更早已生成訂單按原 model1 讀取，新生成日使用 trading.orderModel=2，舊交易及價格不重算。V8版本號不變。既有超預算成交、錯誤罰款、無小費等保持。
## DEV-06｜熱水機原型（暫定候選，非新企劃定案）
清晨足額購買熱水機$45；隔日起每日一位指定沖泡泡麵顧客（保留既有來客數及類別/指定混合），當日已生成訂單不變。泡麵原料既有貨架採購；接單後工作台兩步沖泡、送收銀台，不等待或推進時間；扣一包原料並保留移動加權成本，成品不占一般貨架，退回工作台不能還原原料。沖泡售價=當日原料售價+$8，訂單預算95為灰盒暫定。未售成品結算報廢，成本列營業損益，不重扣現金；設備支出列現金流、非營業損益。V9保留舊V1–V8資料，optional processing記購買日及成品成本，新有設備日orderModel3；舊訂單不重抽。暫不定案/實作設備升級效益、微波爐、完整料理、其他原料。無新增依賴。
## DEV-07｜持續經營與建設原型
最新使用者明示：連續七日（非第七個遊戲日）深夜結算資金負數才破產，非負重置；取消七日強制結束，維持五時段與每日結算/自動存檔。已實作持續日數及市場公告延伸，無區域解鎖/星級/跨區域/復原。GDD/DECISIONS/AGENTS仍待企劃對話正式同步，本次不覆蓋。V10保留V1–V9已生成資料，legacyTerminal標記舊終態不復活；進行中舊第7日如原本無公告，market.skipDaySeven保存此例外，不補造第8日事件，第9日後恢復原排程。舊版本驗證用舊3日/7日規則，新存檔用七日連續負債；存檔日數正安全整數，無玩法天數上限。市場公告長度先驗證再重建；長局歷史仍持續累積，未裁切或改用新資料庫。
建設獨立三級：商店沿用inventory.level，容量10/15/20；前院yardLevel固定3欄9/12/15格，保留編號；大門gateLevel與商店HP獨立。construction可選欄位，缺失視為初始未損傷（商店依既有level），有動作才保存，跨日保留等級及HP；當日upgrades/repairs支出於結算後清零。暫定數值：店/門最大HP 100/160/240；商店升級180/300、前院150/250、大門120/200；維修每點1，清晨/黃昏建設及維修。升級僅增加耐久上限差值，保留絕對損傷；部分維修最多指定點數且按可負擔量，完整維修需足額，不透支。升級費列現金支出，維修同時列營業損益，深夜不再扣款。灰盒UI非正式美術。未接入戰鬥、自然傷害、商店歸零的實戰失敗及復原、經營設備升級、新商品解鎖、農田及自由裝潢；維修自動化測試用受損fixture，不提供正式作弊按鈕。現有商品數量少於高級貨架容量，並非新增商品。

## V11（DEV-08原型）
V1–V10合法舊檔升級至V11，保留既有資料。run.defense可選：units（固定slot、type、level、hp、paidCost）、purchased/sold（當日非負整數現金流）。固定前院格位不重複、設備資料依原型表驗證；run.defensePaused可選true且僅夜晚有效。日結算可選defensePurchased/defenseSold，跨日清當日流水，設備保留。未付款防禦購物車只存在UI，不存檔；不扣錢。終態及舊史不追溯，未發放免費設備。實戰與強化尚未加入，未來變更目錄需相容遷移。

V11第三階段：防禦單元可選 enhancement（字串）；僅Lv2以上且需符合該設備原型目錄。無欄位的既有V11設備維持原樣，可選強化；不追溯修改HP或成本。下一次合成產生新設備並移除原強化。衍生屬性由配置與選擇計算，不重複寫入存檔。未來正式設備目錄變更需遷移策略。

V11驗收修訂：可選 enhancementLevel 為已選強化的里程碑（5的正整數倍且不大於當前等級），須有合法 enhancement。舊Lv2/3強化無 enhancementLevel 繼續有效，不回溯刪除；後續合成保留單項方向，里程碑可取代。暫定設備表延伸至20級，前三級既有HP不變；未付款格位仍僅UI暫存，不影響已存進度。

V11 DEV-08.1：inventory.shelfSlots optional，整數且不小於舊level對應容量、不超過暫定20；缺欄位沿用舊容量。level只保留舊商店耐久基準，不再升級。貨架費記construction.upgrades，既有歷史與money數值不變。

V11 DEV-08.2：market.randomFrom標記新隨機排程起始日，舊公告前綴保留；新notice.source為random/story，當日生效。舊無randomFrom仍用歷史規則驗證，下一天才切換。run.radioPending=true只允許已結算且次日清晨、無交易未付款配置；原子存檔後呈現廣播，確認清旗標，不重算價格或結算。劇情表及隨機算法須保留版本相容，未來變更需遷移。

V11 DEV-08.3：run.bagStock optional {quantity,purchased}，初始0，清晨買200/10券，跨日purchased清零；trading.bagOrders optional deterministic 'with'/'only'/null陣列，舊無欄位保留；trading.packed optional唯一有效cart索引，需袋存在、白天，取消/結帳/打烊清除。receipt.items允許單一paper-bag，依需求決定收1或0，成本整數累計每20袋1券，歷日bagPurchased列現金流，原始存檔不重算。

V11第三次修訂：purchaseCart允許shop-shelf、shop-bags、shop-heater供應項目，不占一般貨架種類；整筆先購貨架再入庫，紙袋每筆上限10包（暫定），設備限1。trading.bagModel=2標記新版袋需求，舊欄位保留；handed為當前cart中唯一索引，逐件交付預留但未扣庫存，確認整筆或部分成交才扣款、清空。已購買後開箱演出僅UI，刷新不重複扣款。

V11第四次修訂：bagModel=3產生with/separate/only/null，原model1/2日不重抽；新收據mode=bagPenalty，實際交付商品成本按舊規則、無收入、固定罰1券；handed及packed仍沿用索引，分開交付逐件預留後原子完成。

第五次修訂V11：market.previewFrom標記首個提前公告日，新生成排程預告effectiveDay=announcedDay+1，舊前綴及已承諾事件不重抽，轉換日未承諾事件不補造；bagPenalty收據可選bagFine、compensated（實際庫存賠償附於items尾端），舊無bagFine固定1券，缺貨暫以基礎進價且庫存不負；deploymentPending僅dusk，營業總結確認後清除，不額外結算。

DEV-08.5 第二次修訂：V11 新增 optional processing.preparedCosts（每份正整數成本，總和等於既有 preparedCost）；缺欄位舊單份按舊成本讀取。跨日清空；新 orderModel4 按既有 seed 生成但區分一/兩份成品，不重抽舊 model3。舊 handed 經合法性驗證後移除保留標記，原 cart、packed、庫存、現金、歷史不變。
