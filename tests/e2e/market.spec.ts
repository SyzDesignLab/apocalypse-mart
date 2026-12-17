import {startDeployment,enterNight,finishNight} from './phaseHelpers';
import {confirmOrder} from './terminalHelpers';
import {waitCustomer,settings} from './counterHelpers';
import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {activeEvent,noticesFor,scheduledNoticesFor,adjusted,demandForecast,needCategories} from '../../src/domain/market';
import {generateSupplier,purchase} from '../../src/domain/procurement';
import {generateTradingDay,currentOrder} from '../../src/domain/checkout';
import {dailyStatement} from '../../src/domain/economy';
import {products} from '../../src/data/products';
import {templateById} from '../../src/data/orders';
import {finishRadio,legacyMarketRun} from './radioHelpers';
const key='apocalypse-mart:save';
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function start(page:Page){await page.goto('/');await button(page,'開始新遊戲').click();}
async function resume(page:Page){await page.reload();await button(page,'繼續遊戲').click();}
async function fixture(page:Page,value:unknown){await page.goto('/');await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value});await resume(page);}
async function midnight(page:Page){
 await button(page,'開始營業').click();await settings(page);await button(page,'提前打烊').click();await button(page,'確認打烊').click();
 await startDeployment(page);await enterNight(page);await finishNight(page);
}
async function nextDay(page:Page){await midnight(page);await button(page,'開啟新的一天').click();await finishRadio(page);}
async function openNews(page:Page){await button(page,'市場消息').click();await expect(page.getByRole('dialog',{name:'市場消息'})).toBeVisible();}
async function closeNews(page:Page){await button(page,'關閉').click();}
function close(run:Run){return advanceRun({...run,phase:'midnight',trading:{...run.trading,closed:true,cart:[]}});}
const seeds=Array.from({length:300},(_,i)=>i);
const seedFor=(id:string|null)=>seeds.find(seed=>(activeEvent(scheduledNoticesFor(seed,1,2,1),2)?.id??null)===id)!;
test('old notice schedule stays deterministic for legacy saves; new days may have no event',()=>{
 for(let seed=0;seed<30;seed++){
  const old=noticesFor(seed,1,7);expect(old.map(n=>n.announcedDay)).toEqual([1,3,5,7]);expect(old.map(n=>n.effectiveDay)).toEqual([2,4,6,8]);
  const notices=scheduledNoticesFor(seed,1,20,1);expect(notices).toEqual(scheduledNoticesFor(seed,1,20,1));
  expect(new Set(notices.map(n=>n.effectiveDay)).size).toBe(notices.length);expect(notices.every(n=>n.source==='random'&&n.announcedDay===n.effectiveDay)).toBe(true);
  expect(activeEvent(notices,1)).toBeUndefined();
 }
 expect(seedFor(null)).toBeDefined();expect(seedFor('medical-demand')).toBeDefined();
});
test('scripted market message wins on an otherwise random day; no duplicate event',()=>{
 const seed=seedFor('water-shortage');
 const notices=scheduledNoticesFor(seed,1,2,1,false,[{day:2,eventId:'canned-delivery'}]);
 expect(notices.filter(n=>n.effectiveDay===2)).toEqual([{eventId:'canned-delivery',announcedDay:2,effectiveDay:2,source:'story'}]);
 expect(activeEvent(notices,2)?.id).toBe('canned-delivery');
 const legacy=scheduledNoticesFor(seed,1,2,2);expect(legacy).toEqual(noticesFor(seed,1,1)); // already-announced event retained
});
test('market modifiers change only targeted products and bias relevant demand',()=>{
 const seen=new Set<string>();
 for(const seed of seeds){
  const day=close(newGame(undefined,seed).run);const event=activeEvent(day.market!.notices,2);
  if(!event)continue;seen.add(event.id);
  const base=generateSupplier(seed,2);const trading=generateTradingDay(seed,2,undefined,2);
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
 const day=close(newGame(undefined,seedFor('medical-demand')).run);const baseline=day.market!.initialOffers;
 const e=activeEvent(day.market!.notices,day.day)!;const p=products.find(p=>p.category===e.category)!;
 const price=day.supplier.offers.find(o=>o.productId===p.id)!.price;
 const bought=purchase(day,p.id,1).run;expect(bought.money).toBe(day.money-price);expect(bought.market!.initialOffers).toEqual(baseline);
 const s=dailyStatement(bought);expect(s.procurement).toBe(price);expect(s.openingCash).toBe(day.money);expect(s.cashChange).toBe(-price);
 const next=close(bought);expect(next.economy.history[0]).toEqual(day.economy.history[0]);expect(next.economy.history[1]).toEqual(s);expect(next.money).toBe(bought.money);
});
test('radio with event persists after reload; morning badge and concise dialog show same news',async({page})=>{
 await fixture(page,newGame(undefined,seedFor('canned-delivery')));
 await expect(page.getByTestId('market-alert')).toBeVisible();await expect(page.getByTestId('market-active')).toHaveCount(0);
 await openNews(page);await expect(page.getByTestId('market-active')).toHaveText('今日市場：無主要事件');await expect(page.getByTestId('category-forecast')).toBeVisible();await expect(page.getByTestId('market-preview')).toContainText('罐頭補給抵達');await closeNews(page);
 await midnight(page);await button(page,'開啟新的一天').click();
 if(await page.getByTestId('dawn-clock').count())await page.getByRole('button',{name:'略過轉場',exact:true}).click();await expect(page.getByTestId('market-radio')).toBeVisible();await expect(page.getByTestId('market-announcement')).toHaveCount(0);await expect(page.getByRole('region',{name:'清晨採購'})).toHaveCount(0);
 const pending=await save(page);expect(pending.run.radioPending).toBe(true);expect(pending.run.economy.history).toHaveLength(1);
 await resume(page);expect(await save(page)).toEqual(pending);if(await page.getByTestId('dawn-clock').count())await page.getByRole('button',{name:'略過轉場',exact:true}).click();await expect(page.getByTestId('market-radio')).toBeVisible();await finishRadio(page);
 const second=await save(page);expect(second.run.radioPending).toBeUndefined();expect(second.run.economy.history).toEqual(pending.run.economy.history);expect(second.run.market).toEqual(pending.run.market);expect(second.run.supplier).toEqual(pending.run.supplier);
 await expect(page.getByTestId('market-alert')).toBeVisible();await openNews(page);
 await expect(page.getByTestId('market-active')).toContainText('罐頭補給抵達');await expect(page.getByTestId('market-announcement')).toContainText('供應量增加');await expect(page.getByTestId('market-announcement')).toContainText('進價及售價下降');
 await expect(page.getByText('市場消息紀錄',{exact:false})).toHaveCount(0);await expect(page.getByTestId('customer-forecast')).toHaveCount(0);await closeNews(page);
 await expect(page.getByTestId('market-alert')).toBeVisible();await resume(page);expect(await save(page)).toEqual(second);if(await page.getByTestId('dawn-clock').count())await page.getByRole('button',{name:'略過轉場',exact:true}).click();await expect(page.getByTestId('market-radio')).toHaveCount(0);
});
test('no-event day still plays radio without badge; failed acknowledgement keeps pending save',async({page})=>{
 await fixture(page,newGame(undefined,seeds.find(seed=>!activeEvent(scheduledNoticesFor(seed,1,3,1),2)&&!activeEvent(scheduledNoticesFor(seed,1,3,1),3))!));await midnight(page);await button(page,'開啟新的一天').click();
 if(await page.getByTestId('dawn-clock').count())await page.getByRole('button',{name:'略過轉場',exact:true}).click();await expect(page.getByTestId('market-radio')).toContainText('今日無新市場消息');const pending=await save(page);
 await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('quota');};});
 await button(page,'開始新的一天').click();await expect(page.getByRole('alert')).toContainText('存檔失敗');expect(await save(page)).toEqual(pending);
 await resume(page);await finishRadio(page);await expect(page.getByTestId('market-alert')).toHaveCount(0);
 await openNews(page);await expect(page.getByTestId('market-active')).toHaveText('今日市場：無主要事件');await expect(page.getByTestId('market-announcement')).toHaveCount(0);
});
test('V7 migration preserves current day and starts random schedule next day',async({page})=>{
 await start(page);const old=await save(page);old.version=7;delete old.run.market;old.run.trading=generateTradingDay(old.run.seed,1);
 await fixture(page,old);expect(await save(page)).toEqual({...old,version:12});await openNews(page);await expect(page.getByTestId('market-active')).toHaveText('今日市場：無主要事件');await closeNews(page);
 await nextDay(page);const second=await save(page);expect(second.run.market.firstDay).toBe(2);expect(second.run.market.randomFrom).toBe(2);expect(second.run.market.notices).toEqual(scheduledNoticesFor(old.run.seed,2,2,2,false,undefined,2));
 expect(second.run.supplier).toEqual(generateSupplier(old.run.seed,2,activeEvent(second.run.market.notices,2)));
});
test('invalid saved baseline is rejected without overwriting it',async({page})=>{
 await start(page);const raw=await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.market.initialOffers[0].price+=1;const raw=JSON.stringify(s);localStorage.setItem(key,raw);return raw;},key);
 await page.reload();await expect(button(page,'繼續遊戲')).toBeDisabled();expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBe(raw);
});
test('varied orders have distinct budgets and both specified and category requests across seeds',()=>{
 for(let seed=0;seed<100;seed++){
  const notices=scheduledNoticesFor(seed,1,7,1);
  for(let day=1;day<=7;day++){
   const event=activeEvent(notices,day);const t=generateTradingDay(seed,day,event,2);const orders=t.orderIds.map(id=>templateById(id)!);
   expect(new Set(t.orderIds).size).toBe(t.orderIds.length);expect(new Set(orders.map(o=>o.budget)).size).toBe(orders.length);
   expect(orders.some(o=>o.needs.some(n=>n.kind==='product'))).toBe(true);expect(orders.some(o=>o.needs.some(n=>n.kind==='category'))).toBe(true);expect(t).toEqual(generateTradingDay(seed,day,event,2));
  }
 }
});
test('medical demand UI shows varied budgets and exact product dialogue, stable on reload',async({page})=>{
 await fixture(page,newGame(undefined,seedFor('medical-demand')));await nextDay(page);await openNews(page);await expect(page.getByTestId('market-active')).toContainText('醫療物資需求增加');await closeNews(page);
 const second=await save(page);const ids=second.run.trading.orderIds as string[];
 const relevant=ids.map(id=>templateById(id)!).filter(o=>o.needs.some(n=>needCategories(n).includes('醫療')));
 expect(relevant.length).toBeGreaterThan(0);expect(new Set(relevant.map(o=>o.budget)).size).toBe(relevant.length);
 await button(page,'開始營業').click();
 for(let i=0;i<ids.length;i++){
  const order=currentOrder({...second.run.trading,index:i})!;await expect(page.getByTestId('order-dialogue')).toContainText(order.dialogue);await expect(page.getByText('預算 物資券 '+order.budget,{exact:true})).toBeVisible();
  if(i===0){const before=await save(page);await resume(page);expect(await save(page)).toEqual(before);}
  await page.getByTestId('reject-reply').click();await waitCustomer(page);
 }
});
test('old V8 market day retains original orders and receipt validation after revision',async({page})=>{
 const seed=seeds.find(s=>activeEvent(noticesFor(s,1,1),2)?.id==='medical-demand')!;
 const first=newGame(undefined,seed);const day=legacyMarketRun(close(first.run));const event=activeEvent(day.market!.notices,2);
 const old={...first,version:8,run:{...day,trading:generateTradingDay(seed,2,event)}};
 await fixture(page,old);expect(await save(page)).toEqual({...old,version:12});await button(page,'開始營業').click();await page.getByTestId('reject-reply').click();await waitCustomer(page);
 const before=await save(page);await resume(page);expect(await save(page)).toEqual(before);
 await settings(page);await button(page,'提前打烊').click();await button(page,'確認打烊').click();await startDeployment(page);await enterNight(page);await finishNight(page);await button(page,'開啟新的一天').click();await finishRadio(page);
 expect((await save(page)).run.trading.orderModel).toBe(2);
});
test('legacy V11 announced event is honored exactly once on next day',async({page})=>{
 const first=newGame(undefined,42);const old={...first,run:legacyMarketRun(first.run,false)};
 const promised=old.run.market!.notices[0]!;await fixture(page,old);await nextDay(page);
 const next=await save(page);expect(next.run.market.randomFrom).toBe(2);expect(next.run.market.notices.filter((n:{effectiveDay:number})=>n.effectiveDay<=2)).toEqual([promised]);
 await openNews(page);await expect(page.getByTestId('market-announcement')).toContainText('第 2 日生效');
});
test('owned quantity excludes cart until payment, updates after purchase; narrow market button fits',async({page})=>{
 await page.setViewportSize({width:320,height:568});await start(page);const water=page.getByTestId('offer-water');
 await expect(water.getByTestId('owned-quantity')).toHaveText('目前持有 0 件');
 await button(page,'瓶裝水 加入1件').click();await expect(water.getByTestId('owned-quantity')).toHaveText('目前持有 0 件');
 await confirmOrder(page);
 await expect(water.getByTestId('owned-quantity')).toHaveText('目前持有 1 件');await resume(page);await expect(water.getByTestId('owned-quantity')).toHaveText('目前持有 1 件');
 await openNews(page);const bounds=(await page.getByRole('dialog',{name:'市場消息'}).boundingBox())!;expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(320);
 await closeNews(page);await expect(page.getByRole('list',{name:'每日階段'})).toHaveCount(0);
});
