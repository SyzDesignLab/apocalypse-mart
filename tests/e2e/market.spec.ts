import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {activeEvent,noticesFor,adjusted,demandForecast,needCategories} from '../../src/domain/market';
import {generateSupplier,purchase} from '../../src/domain/procurement';
import {generateTradingDay} from '../../src/domain/checkout';
import {dailyStatement} from '../../src/domain/economy';
import {products} from '../../src/data/products';
import {templateById} from '../../src/data/orders';
const key='apocalypse-mart:save';
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function start(page:Page){await page.goto('/');await button(page,'開始新遊戲').click();}
async function resume(page:Page){await page.reload();await button(page,'繼續遊戲').click();}
async function nextDay(page:Page){
 await button(page,'開始營業').click();page.once('dialog',d=>d.accept());await button(page,'提前打烊').click();
 for(const n of ['測試：進入夜晚','測試：結束夜晚','確認，進入下一天'])await button(page,n).click();
}
function close(run:Run){return advanceRun({...run,phase:'midnight',trading:{...run.trading,closed:true,cart:[]}});}
test('notice is deterministic, one day early, with no overlapping active events',()=>{
 for(let seed=0;seed<30;seed++){
  const notices=noticesFor(seed,1,7);expect(notices).toEqual(noticesFor(seed,1,7));
  expect(notices.map(n=>n.announcedDay)).toEqual([1,3,5,7]);expect(notices.map(n=>n.effectiveDay)).toEqual([2,4,6,8]);
  for(let day=1;day<=7;day++)expect(!!activeEvent(notices,day)).toBe(day%2===0);
 }
});
test('market modifiers change only targeted products and bias relevant demand',()=>{
 const seen=new Set<string>();
 for(let seed=0;seed<60;seed++){
  const run=newGame(undefined,seed).run;const notice=run.market!.notices[0]!;
  const event=activeEvent(run.market!.notices,2)!;seen.add(notice.eventId);
  const day=close(run);const base=generateSupplier(seed,2);const trading=generateTradingDay(seed,2,undefined,2);
  for(const p of products){
   const b=base.offers.find(o=>o.productId===p.id)!,actual=day.supplier.offers.find(o=>o.productId===p.id)!;
   const target=p.category===event.category;
   expect(actual.price).toBe(target?adjusted(b.price,event.costPercent):b.price);
   expect(actual.remaining).toBe(target?adjusted(b.remaining,event.stockPercent):b.remaining);
   expect(day.trading.prices[p.id]).toBe(target?adjusted(p.baseSale,event.salePercent):p.baseSale);
  }
  const relevant=(ids:string[])=>ids.filter(id=>templateById(id)?.needs.some(n=>needCategories(n).includes(event.category))).length;
  expect(day.trading.orderIds.length).toBe(trading.orderIds.length);
  if(event.demandPercent>0&&relevant(trading.orderIds)<trading.orderIds.length)expect(relevant(day.trading.orderIds)).toBeGreaterThan(relevant(trading.orderIds));
  expect(demandForecast(day.trading.orderIds).customers).toBe(5);
 }
 expect(seen.size).toBe(3);
});
test('actual market cost reaches ledger once, snapshot and prior history remain unchanged',()=>{
 const day=close(newGame(undefined,42).run);const baseline=day.market!.initialOffers;
 const e=activeEvent(day.market!.notices,day.day)!;const p=products.find(p=>p.category===e.category)!;
 const price=day.supplier.offers.find(o=>o.productId===p.id)!.price;
 const bought=purchase(day,p.id,1).run;expect(bought.money).toBe(day.money-price);expect(bought.market!.initialOffers).toEqual(baseline);
 const s=dailyStatement(bought);expect(s.procurement).toBe(price);expect(s.openingCash).toBe(day.money);expect(s.cashChange).toBe(-price);
 const next=close(bought);expect(next.economy.history[0]).toEqual(day.economy.history[0]);expect(next.economy.history[1]).toEqual(s);expect(next.money).toBe(bought.money);
});
test('morning news survives reload and applies exactly on next day, then expires',async({page})=>{
 await start(page);const before=await save(page);const e=activeEvent(before.run.market.notices,2)!;
 await expect(page.getByTestId('market-announcement')).toContainText('第 2 日生效');await expect(page.getByTestId('market-announcement')).toContainText(e.title);
 await expect(page.getByTestId('customer-forecast')).toHaveText('預計顧客 4 位');
 await resume(page);expect(await save(page)).toEqual(before);await nextDay(page);
 const second=await save(page);await expect(page.getByTestId('market-active')).toContainText(e.title);
 await expect(page.getByTestId('customer-forecast')).toHaveText('預計顧客 5 位');
 await expect(page.getByTestId('category-forecast')).toHaveText('熱門類別：'+demandForecast(second.run.trading.orderIds).popular.join('、'));
 await resume(page);expect(await save(page)).toEqual(second);
 await nextDay(page);await expect(page.getByTestId('market-active')).toHaveText('今日市場：無主要事件');await expect(page.getByTestId('market-announcement')).toContainText('第 4 日生效');
});
test('V7 migration preserves current day and starts next day without retroactive news',async({page})=>{
 await start(page);const old=await save(page);old.version=7;delete old.run.market;old.run.trading=generateTradingDay(old.run.seed,1);
 await page.evaluate(({key,old})=>localStorage.setItem(key,JSON.stringify(old)),{key,old});await resume(page);
 expect(await save(page)).toEqual({...old,version:11});await expect(page.getByTestId('market-active')).toHaveText('今日市場：無主要事件');
 await nextDay(page);const second=await save(page);expect(second.run.market.firstDay).toBe(2);expect(second.run.market.notices[0].effectiveDay).toBe(3);
 expect(second.run.supplier).toEqual(generateSupplier(old.run.seed,2));await expect(page.getByTestId('market-announcement')).toContainText('第 3 日生效');
});
test('invalid saved baseline is rejected without overwriting it',async({page})=>{
 await start(page);const raw=await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.market.initialOffers[0].price+=1;const raw=JSON.stringify(s);localStorage.setItem(key,raw);return raw;},key);
 await page.reload();await expect(button(page,'繼續遊戲')).toBeDisabled();expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBe(raw);
});

test('varied orders have distinct budgets and both specified and category requests across seeds',()=>{
 for(let seed=0;seed<100;seed++){
  const notices=noticesFor(seed,1,7);
  for(let day=1;day<=7;day++){
   const event=activeEvent(notices,day);
   const t=generateTradingDay(seed,day,event,2);
   const orders=t.orderIds.map(id=>templateById(id)!);
   expect(new Set(t.orderIds).size).toBe(t.orderIds.length);
   expect(new Set(orders.map(o=>o.budget)).size).toBe(orders.length);
   expect(orders.some(o=>o.needs.some(n=>n.kind==='product'))).toBe(true);
   expect(orders.some(o=>o.needs.some(n=>n.kind==='category'))).toBe(true);
   expect(t).toEqual(generateTradingDay(seed,day,event,2));
  }
 }
});
test('medical demand UI shows varied budgets and exact product dialogue, stable on reload',async({page})=>{
 const seed=Array.from({length:100},(_,i)=>i).find(s=>activeEvent(noticesFor(s,1,1),2)?.id==='medical-demand')!;
 const initial=newGame(undefined,seed);
 await page.goto('/');await page.evaluate(({key,initial})=>localStorage.setItem(key,JSON.stringify(initial)),{key,initial});await resume(page);
 await nextDay(page);await expect(page.getByTestId('market-active')).toContainText('醫療物資需求增加');
 const second=await save(page);const ids=second.run.trading.orderIds as string[];
 const relevant=ids.map(id=>templateById(id)!).filter(o=>o.needs.some(n=>needCategories(n).includes('醫療')));
 expect(relevant.length).toBeGreaterThan(0);expect(new Set(relevant.map(o=>o.budget)).size).toBe(relevant.length);
 await button(page,'開始營業').click();
 for(let i=0;i<ids.length;i++){
  const order=templateById(ids[i]!)!;
  await expect(page.getByTestId('order-dialogue')).toContainText(order.dialogue);
  await expect(page.getByText('預算 物資券 '+order.budget,{exact:true})).toBeVisible();
  if(i===0){const before=await save(page);await resume(page);expect(await save(page)).toEqual(before);}
  await button(page,'拒絕訂單').click();await button(page,i===ids.length-1?'結束營業':'下一位顧客').click();
 }
});
test('old V8 market day retains original orders and receipt validation after revision',async({page})=>{
 const seed=Array.from({length:100},(_,i)=>i).find(s=>activeEvent(noticesFor(s,1,1),2)?.id==='medical-demand')!;
 const first=newGame(undefined,seed);const day=close(first.run);
 const event=activeEvent(day.market!.notices,2);
 const old={...first,version:8,run:{...day,trading:generateTradingDay(seed,2,event)}};
 await page.goto('/');await page.evaluate(({key,old})=>localStorage.setItem(key,JSON.stringify(old)),{key,old});await resume(page);
 expect(await save(page)).toEqual({...old,version:11});
 await button(page,'開始營業').click();await button(page,'拒絕訂單').click();await button(page,'下一位顧客').click();
 const before=await save(page);await resume(page);expect(await save(page)).toEqual(before);
 page.once('dialog',d=>d.accept());await button(page,'提前打烊').click();
 for(const n of ['測試：進入夜晚','測試：結束夜晚','確認，進入下一天'])await button(page,n).click();
 expect((await save(page)).run.trading.orderModel).toBe(2);
});
