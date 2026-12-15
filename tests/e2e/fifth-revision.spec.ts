import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {activeEvent,scheduledNoticesFor,tomorrowNotice} from '../../src/domain/market';
import {generateSupplier} from '../../src/domain/procurement';
import {deliverGoods,cashPenalty,currentOrder,changeCart} from '../../src/domain/checkout';
import {paperBagId,buyPaperBags} from '../../src/domain/bags';
import {products,productById} from '../../src/data/products';
import {dailyStatement} from '../../src/domain/economy';
import {settings,dragTo} from './counterHelpers';
import {finishRadio} from './radioHelpers';
const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const saved=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
function close(run:Run){return advanceRun({...run,phase:'midnight',trading:{...run.trading,closed:true,cart:[]}});}
async function load(page:Page,value:unknown){await page.goto('/');await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value});await page.reload();await button(page,'繼續遊戲').click();}
test('preview schedule announces exactly one day early and supports two adjacent days and story priority',()=>{
 let both=false,empty=false;
 for(let seed=0;seed<100;seed++){
  const day1=newGame(undefined,seed).run,day2=close(day1),day3=close(day2);
  expect(day1.supplier).toEqual(generateSupplier(seed,1));expect(day1.market!.notices.every(n=>n.announcedDay+1===n.effectiveDay)).toBe(true);
  expect(day2.market!.notices.filter(n=>n.announcedDay<=1)).toEqual(day1.market!.notices);
  expect(activeEvent(day2.market!.notices,2)?.id).toBe(tomorrowNotice(day1.market!.notices,1)?.eventId);
  expect(day3.market!.notices.filter(n=>n.announcedDay<=2)).toEqual(day2.market!.notices);
  expect(day2.supplier).toEqual(generateSupplier(seed,2,activeEvent(day2.market!.notices,2)));
  if(activeEvent(day2.market!.notices,2)&&tomorrowNotice(day2.market!.notices,2))both=true;
  if(!activeEvent(day2.market!.notices,2)&&!tomorrowNotice(day2.market!.notices,2))empty=true;
 }
 expect(both&&empty).toBe(true);
 const story=scheduledNoticesFor(42,1,2,1,false,[{day:2,eventId:'canned-delivery'},{day:3,eventId:'medical-demand'}],1);
 expect(story).toEqual([{eventId:'canned-delivery',announcedDay:1,effectiveDay:2,source:'story'},{eventId:'medical-demand',announcedDay:2,effectiveDay:3,source:'story'}]);
});
test('market dialog is content-sized, with both, active only, tomorrow only and neither',async({page})=>{
 const heights:Record<string,number>={};
 for(const pair of ['11','10','01','00']){
  let seed=0;for(;seed<1000;seed++){const day=close(newGame(undefined,seed).run);if(String(Number(!!activeEvent(day.market!.notices,2)))+String(Number(!!tomorrowNotice(day.market!.notices,2)))===pair)break;}
  expect(seed).toBeLessThan(1000);const g=newGame(undefined,seed);await load(page,{...g,run:close(g.run)});
  await button(page,'市場消息').click();const d=page.getByRole('dialog',{name:'市場消息'});await expect(d).toBeVisible();
  expect(await d.getByTestId('market-announcement').count()).toBe(Number(pair[0]));expect(await d.getByTestId('market-preview').count()).toBe(Number(pair[1]));
  expect(await d.getByText('無新消息',{exact:true}).count()).toBe(1-Number(pair[1]));
  heights[pair]=(await d.boundingBox())!.height;await button(page,'關閉').click();
 }
 expect(heights['11']).toBeGreaterThan(heights['10']!);expect(heights['11']).toBeGreaterThan(heights['01']!);expect(heights['10']).toBeGreaterThan(heights['00']!);expect(heights['01']).toBeGreaterThan(heights['00']!);
});
test('morning procurement stays 9:16 over the store and debt appears in persistent summaries',async({page})=>{
 const g=newGame(undefined,42);await load(page,g);
 for(const width of [480,390,320]){await page.setViewportSize({width,height:900});const r=(await page.getByRole('region',{name:'清晨採購'}).boundingBox())!;expect(Math.abs(r.width/r.height-9/16)).toBeLessThan(.015);await expect(page.getByTestId('debt-status')).toHaveCount(0);await expect(page.getByRole('region',{name:'防禦設備'})).toHaveCount(0);await expect(page.getByText('商店與土地建設',{exact:true})).toHaveCount(0);}
 await button(page,'設定').click();await expect(page.getByRole('region',{name:'防禦設備'})).toHaveCount(0);await expect(page.getByText('商店與土地建設',{exact:true})).toHaveCount(0);await expect(page.getByRole('region',{name:'貨架',exact:true})).toHaveCount(0);await expect(page.getByText('歷日結算',{exact:false})).toHaveCount(0);await button(page,'返回採購').click();
 await button(page,'開始營業').click();await expect(page.getByTestId('debt-status')).toHaveCount(0);await settings(page);page.once('dialog',d=>d.accept());await button(page,'提前打烊').click();
 await expect(page.getByRole('heading',{name:'今日營業總結'})).toBeVisible();await expect(page.getByTestId('debt-status')).toBeVisible();const pending=await saved(page);expect(pending.run.deploymentPending).toBe(true);
 await page.reload();await button(page,'繼續遊戲').click();await expect(page.getByRole('heading',{name:'今日營業總結'})).toBeVisible();await button(page,'開始戰鬥部署').click();await page.getByTestId('dusk-sequence').waitFor({state:'detached',timeout:12000});await expect(page.getByRole('region',{name:'防禦設備'})).toBeVisible();await expect(page.getByTestId('debt-status')).toHaveCount(0);await button(page,'測試：進入夜晚').click();await button(page,'測試：結束夜晚').click();
 await expect(page.getByRole('heading',{name:'夜間戰鬥總結'})).toBeVisible();await expect(page.getByTestId('debt-status')).toBeVisible();await button(page,'開啟新的一天').click();await finishRadio(page);const next=await saved(page);expect(next.run.day).toBe(2);expect(next.run.economy.history.length).toBe(1);
});
test('empty bag without agreed changes does not remove any weighted stock or charge a fine',()=>{
 const g=newGame(undefined,42);const run=advanceRun(buyPaperBags(g.run).run);
 const t={...run.trading,orderIds:['travel'],bagOrders:['with' as const],cart:[]};
 const water=productById('water')!,cracker=productById('crackers')!;
 const stock={...run,trading:t,inventory:{level:1,items:[{productId:water.id,quantity:2,totalCost:34},{productId:cracker.id,quantity:1,totalCost:21}]}};
 expect(currentOrder(t)?.needs.length).toBe(3);
 const bad=deliverGoods(changeCart(stock,paperBagId,true),'counter',paperBagId);expect(bad.receipt?.mode).toBe('reject');expect(cashPenalty(bad.receipt!)).toBe(0);expect(bad.run.money).toBe(stock.money);expect(bad.run.inventory).toEqual(stock.inventory);expect(bad.run.bagStock).toEqual(stock.bagStock);expect(dailyStatement(bad.run).penalty).toBe(0);expect(bad.receipt?.compensated).toBeUndefined();
 const empty={...stock,inventory:{level:1,items:[]}};const emptyCart=changeCart(empty,paperBagId,true);const missing=deliverGoods(emptyCart,'counter',paperBagId);expect(missing.receipt?.mode).toBe('reject');expect(cashPenalty(missing.receipt!)).toBe(0);expect(missing.run.inventory).toEqual(empty.inventory);expect(missing.run.bagStock).toEqual(empty.bagStock);expect(missing.run.money).toBe(empty.money);
});
test('actual empty-bag refusal and restored stock persist after feedback and reload',async({page})=>{
 let chosen:{game:ReturnType<typeof newGame>;id:string;cost:number}|undefined;
 for(let seed=0;seed<500;seed++){
  const game=newGame(undefined,seed);const run=close(buyPaperBags(game.run).run);
  const o=currentOrder(run.trading);const p=products.find(p=>o?.needs[0]?.kind==='product'&&p.id===o.needs[0].value);
  if(run.trading.bagOrders?.[0]==='with'&&p&&o?.needs.length===2){chosen={game:{...game,run:{...advanceRun(run),inventory:{level:1,items:[{productId:p.id,quantity:1,totalCost:p.baseCost+5}]}}},id:p.id,cost:p.baseCost+5};break;}
 }
 expect(chosen).toBeDefined();const {game}=chosen!;
 await load(page,game);await button(page,'放置紙袋').click();await dragTo(page,page.getByTestId('bag-drop'),page.getByTestId('customer-scene').locator('.customer-portrait'));
 const after=await saved(page);expect(after.run.money).toBe(game.run.money);expect(after.run.trading.receipts[0].compensated).toBeUndefined();expect(after.run.inventory).toEqual(game.run.inventory);expect(after.run.bagStock).toEqual(game.run.bagStock);
 await page.reload();await button(page,'繼續遊戲').click();expect((await saved(page)).run.money).toBe(after.run.money);expect((await saved(page)).run.trading.receipts).toEqual(after.run.trading.receipts);
});
