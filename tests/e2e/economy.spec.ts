import {startDeployment} from './phaseHelpers';
import {confirmOrder} from './terminalHelpers';
import {waitCustomer,settings} from './counterHelpers';
import {deliver} from './counterHelpers';
import {finishRadio} from './radioHelpers';
import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {dailyStatement,settleDay,debtStreak} from '../../src/domain/economy';
import {generateSupplier,purchase} from '../../src/domain/procurement';
import {generateTradingDay,changeCart,settle} from '../../src/domain/checkout';
const key='apocalypse-mart:save';
const save=async(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const start=async(page:Page)=>{await page.goto('/');await page.getByRole('button',{name:'開始新遊戲'}).click();};
const resume=async(page:Page)=>{await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();};
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function endDay(page:Page){
 page.once('dialog',d=>d.accept());await settings(page);await button(page,'提前打烊').click();
 await startDeployment(page);await button(page,'測試：進入夜晚').click();await button(page,'測試：結束夜晚').click();
}
async function toMidnight(page:Page){await button(page,'開始營業').click();await endDay(page);}
function close(run:Run,money=run.money):Run{return advanceRun({...run,money,phase:'midnight',trading:{...run.trading,closed:true,cart:[]}});}
test('cash flow and profit are separate; procurement cost never charged twice',()=>{
 let run=newGame(undefined,42).run;const price=run.supplier.offers.find(o=>o.productId==='water')!.price;
 run=purchase(run,'water',2).run;run=advanceRun(run);run=changeCart(run,'water',true);run=settle(run,'exact').run;
 const receipt=run.trading.receipts[0]!;expect(receipt.tip).toBe(2);const s=dailyStatement(run);
 expect(s).toMatchObject({openingCash:300,procurement:price*2,sales:receipt.subtotal,tips:receipt.tip,cost:price,penalty:0,cashChange:receipt.subtotal+receipt.tip-price*2,profit:receipt.subtotal+receipt.tip-price,closingCash:run.money});
 const after=close(run);expect(after.money).toBe(run.money);expect(after.inventory).toEqual(run.inventory);expect(after.economy.history).toEqual([s]);
 expect(dailyStatement(after)).toMatchObject({openingCash:run.money,procurement:0,sales:0,tips:0,cost:0,closingCash:run.money});
});
test('failed sale has no stock cost or cash fine',()=>{
 let run=newGame(undefined,42).run;const price=run.supplier.offers.find(o=>o.productId==='bandage')!.price;
 run={...run,money:price};run=purchase(run,'bandage',1).run;expect(run.money).toBe(0);
 run=advanceRun(run);run=changeCart(run,'bandage',true);run=settle(run,'reject').run;
 expect(dailyStatement(run)).toMatchObject({openingCash:price,procurement:price,sales:0,tips:0,cost:0,penalty:0,cashChange:-price,profit:0,closingCash:0,debtDays:0});
 expect(close(run).money).toBe(0);
});
test('zero resets debt streak; seven subsequent negative settlements end run',()=>{
 let run=newGame(undefined,42).run;
 for(const money of [-1,-2,0,-3,-4]){run=close(run,money);expect(run.finished).toBe(false);}
 expect(run.economy.history.map(d=>d.debtDays)).toEqual([1,2,0,1,2]);
 for(const money of [-5,-6,-7,-8]){run=close(run,money);expect(run.finished).toBe(false);}
 const end=close(run,-9);expect(end.day).toBe(10);expect(end.finished).toBe(true);expect(end.economy.outcome).toBe('bankrupt');expect(debtStreak(end.economy.history)).toBe(7);
 expect(advanceRun(end)).toBe(end);expect(settleDay(end)).toBeNull();
});
test('day seven is not a terminal condition for one negative or zero cash',()=>{
 let run=newGame(undefined,42).run;for(let i=1;i<7;i++)run=close(run,0);
 const fail=close(run,-1),pass=close(run,0);
 expect(fail.economy.outcome).toBeNull();expect(fail.economy.history.at(-1)?.debtDays).toBe(1);expect(fail.day).toBe(8);
 expect(pass.economy.outcome).toBeNull();expect(pass.finished).toBe(false);expect(pass.economy.history).toHaveLength(7);expect(pass.day).toBe(8);
});
test('real UI purchase and sale followed by midnight confirmation and saved history',async({page})=>{
 await start(page);const initial=await save(page);const price=initial.run.supplier.offers.find((o:{productId:string})=>o.productId==='water').price;
 await button(page,'瓶裝水 加入1件').click();await confirmOrder(page);
 await button(page,'開始營業').click();await page.getByTestId('shelf-water').click();await deliver(page);await waitCustomer(page);
 await endDay(page);const before=await save(page);const receipt=before.run.trading.receipts[0];const expected=receipt.subtotal+receipt.tip-price;
 await expect(page.getByRole('region',{name:'財務結算'})).toBeVisible();await expect(page.getByTestId('cash-change')).toHaveText('物資券 '+(expected>0?'+'+expected:String(expected)));await expect(page.getByTestId('daily-profit')).toHaveText('物資券 '+expected);
 await resume(page);expect(await save(page)).toEqual(before);await button(page,'開啟新的一天').click();await finishRadio(page);
 const after=await save(page);expect(after.run.money).toBe(before.run.money);expect(after.run.economy.history).toHaveLength(1);
 expect(after.run.economy.history[0]).toMatchObject({procurement:price,sales:receipt.subtotal,tips:receipt.tip,cost:price,closingCash:before.run.money});
 await resume(page);expect(await save(page)).toEqual(after);
});
test('bankruptcy after seventh daily confirmation persists and restart retains permanent data',async({page})=>{
 // Exercise the full seven-day financial lifecycle with the supported reduced-motion
 // preference. The normal-speed dusk animations have their own cross-browser test.
 await page.emulateMedia({reducedMotion:'reduce'});
 await start(page);await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.money=-5;s.permanent.blueprints=['old-blueprint'];localStorage.setItem(key,JSON.stringify(s));},key);await resume(page);
 for(let i=1;i<=7;i++){await toMidnight(page);await expect(page.getByTestId('settlement-debt')).toContainText('連續負債 '+i+' / 7 日');await button(page,'開啟新的一天').click();await finishRadio(page);}
 await expect(page.getByRole('heading',{name:'經營失敗｜破產'})).toBeVisible();const before=await save(page);
 expect(before.run.day).toBe(7);expect(before.run.economy.history).toHaveLength(7);await resume(page);expect(await save(page)).toEqual(before);
 await button(page,'返回主選單').click();page.once('dialog',d=>d.accept());await button(page,'開始新遊戲').click();const after=await save(page);
 expect(after.permanent.blueprints).toEqual(['old-blueprint']);expect(after.run.money).toBe(300);expect(after.run.economy.history).toEqual([]);
});
test('settlement write failure preserves money, phase and history',async({page})=>{
 await start(page);await toMidnight(page);const before=await save(page);
 await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('quota');};});
 await button(page,'開啟新的一天').click();await finishRadio(page);await expect(page.getByRole('alert')).toContainText('存檔失敗');expect(await save(page)).toEqual(before);
 await resume(page);await button(page,'開啟新的一天').click();await finishRadio(page);expect((await save(page)).run.economy.history).toHaveLength(1);
});
test('V6 migration keeps known cash and no invented past debt days',async({page})=>{
 await start(page);await toMidnight(page);await button(page,'開啟新的一天').click();await finishRadio(page);
 const fresh=await save(page);const supplier=generateSupplier(fresh.run.seed,2),trading=generateTradingDay(fresh.run.seed,2);
 await page.evaluate(({key,supplier,trading})=>{const s=JSON.parse(localStorage.getItem(key)!);s.version=6;delete s.run.economy;delete s.run.market;s.run.supplier=supplier;s.run.trading=trading;s.run.money=-9;localStorage.setItem(key,JSON.stringify(s));},{key,supplier,trading});await resume(page);
 const migrated=await save(page);expect(migrated.version).toBe(11);expect(migrated.run.money).toBe(-9);expect(migrated.run.economy).toEqual({firstDay:2,legacyHistory:true,history:[],outcome:null});
 await toMidnight(page);await expect(page.getByTestId('settlement-debt')).toContainText('連續負債 1 / 7 日');await button(page,'開啟新的一天').click();await finishRadio(page);expect((await save(page)).run.economy.history[0].day).toBe(2);
});
test('invalid historical statement does not silently overwrite save',async({page})=>{
 await start(page);await toMidnight(page);await button(page,'開啟新的一天').click();await finishRadio(page);
 const raw=await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.economy.history[0].debtDays=3;const raw=JSON.stringify(s);localStorage.setItem(key,raw);return raw;},key);
 await page.reload();await expect(button(page,'繼續遊戲')).toBeDisabled();expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBe(raw);
});

test('voucher change displays negative and zero with currency; history retains sign',async({page})=>{
 await start(page);const initial=await save(page);const price=initial.run.supplier.offers.find((o:{productId:string})=>o.productId==='water').price;
 await button(page,'瓶裝水 加入1件').click();await confirmOrder(page);
 await toMidnight(page);await expect(page.getByTestId('cash-change')).toHaveText('物資券 -'+price);
 await expect(page.getByRole('region',{name:'財務結算'}).getByText('小費收入',{exact:true})).toHaveCount(0);
 await button(page,'開啟新的一天').click();await finishRadio(page);
 await toMidnight(page);await page.locator('summary').filter({hasText:'歷日結算'}).click();
 await expect(page.locator('.finance-history .finance-rows > div').filter({has:page.getByText('物資券淨變動',{exact:true})}).locator('dd')).toHaveText('物資券 -'+price);
 await expect(page.getByTestId('cash-change')).toHaveText('物資券 0');
});
for(const version of [6,7]){
 test('legacy tip remains in cash and receipts, V'+version,async({page})=>{
  await start(page);await button(page,'瓶裝水 加入1件').click();await confirmOrder(page);
  await button(page,'開始營業').click();await page.getByTestId('shelf-water').click();await deliver(page);
  const current=await save(page);expect(current.run.trading.receipts[0].tip).toBe(2);
  await expect(page.getByTestId('customer-response')).not.toContainText('小費');
  const legacyIds=generateTradingDay(current.run.seed,1).orderIds;
  await page.evaluate(({key,version,legacyIds})=>{const s=JSON.parse(localStorage.getItem(key)!);s.version=version;delete s.run.market;delete s.run.trading.orderModel;s.run.trading.orderIds=legacyIds;if(version===6)delete s.run.economy;s.run.money-=1;delete s.run.trading.receipts[0].rules;s.run.trading.receipts[0].tip=1;localStorage.setItem(key,JSON.stringify(s));},{key,version,legacyIds});
  await resume(page);const historical=await save(page);expect(historical.version).toBe(11);expect(historical.run.money).toBe(current.run.money-1);expect(historical.run.trading.receipts[0].tip).toBe(1);
  await waitCustomer(page);await endDay(page);await expect(page.getByRole('region',{name:'財務結算'}).getByText('小費收入',{exact:true})).toBeVisible();
  await button(page,'開啟新的一天').click();await finishRadio(page);const after=await save(page);expect(after.run.money).toBe(historical.run.money);expect(after.run.economy.history[0]).toMatchObject({sales:16,tips:1,closingCash:historical.run.money});
  await resume(page);expect(await save(page)).toEqual(after);
 });
}
