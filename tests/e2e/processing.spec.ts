import {confirmOrder,selectSupply} from './terminalHelpers';
import {settings} from './counterHelpers';
import {deliver} from './counterHelpers';
import {finishRadio,legacyMarketRun} from './radioHelpers';
import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {buyHotWater,brew,sendPrepared} from '../../src/domain/processing';
import {purchase} from '../../src/domain/procurement';
import {settle,changeCart,directMode,checkoutPrice} from '../../src/domain/checkout';
import {dailyStatement} from '../../src/domain/economy';
import {processingConfig as c} from '../../src/data/processing';
const key='apocalypse-mart:save';
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function start(page:Page){await page.goto('/');await button(page,'開始新遊戲').click();}
async function resume(page:Page){await page.reload();await button(page,'繼續遊戲').click();}
function close(run:Run){return advanceRun({...run,phase:'midnight',trading:{...run.trading,closed:true,cart:[]}});}
function ready(){
 let run=buyHotWater(newGame(undefined,42).run).run;
 run=purchase(run,'noodles',1).run;run=close(run);run=advanceRun(run);
 while(run.trading.orderIds[run.trading.index]!==c.orderId)run=settle(run,'reject').run;
 return run;
}
test('equipment purchase is atomic, morning only and no same-day order replacement',()=>{
 const run=newGame(undefined,42).run;
 const poor={...run,money:44};expect(buyHotWater(poor).run).toBe(poor);
 const bought=buyHotWater({...run,money:45}).run;expect(bought.money).toBe(0);expect(bought.trading).toEqual(run.trading);
 expect(buyHotWater(bought).run).toBe(bought);
 expect(dailyStatement(bought)).toMatchObject({equipment:45,cashChange:-45,openingCash:45});
 const next=close(bought);expect(next.economy.history[0]?.equipment).toBe(45);expect(next.trading.orderIds.filter(id=>id===c.orderId)).toHaveLength(1);
 expect(next.money).toBe(0);expect(dailyStatement(next).equipment).toBeUndefined();
 const daytime=advanceRun(run);expect(buyHotWater(daytime).run).toBe(daytime);expect(brew(daytime).run).toBe(daytime);
});
test('brewing consumes one raw ingredient, sending and checkout do not charge it twice',()=>{
 const run=ready();const cost=run.inventory.items.find(i=>i.productId==='noodles')!.totalCost;
 const raw=changeCart(run,'noodles',true);expect(directMode(raw.trading)).toBe('penalty');
 const brewed=brew(run).run;expect(brewed.processing?.preparedCost).toBe(cost);expect(brewed.inventory.items.find(i=>i.productId==='noodles')).toBeUndefined();
 expect(brewed.money).toBe(run.money);expect(brewed.trading.index).toBe(run.trading.index);expect(brew(brewed).run).toBe(brewed);
 const scanned=sendPrepared(brewed).run;expect(sendPrepared(scanned).run).toBe(scanned);expect(directMode(scanned.trading)).toBe('exact');
 const sold=settle(scanned,'exact');expect(sold.receipt).toMatchObject({items:[c.outputId],subtotal:checkoutPrice(run.trading,c.outputId),cost,tip:0});expect(sold.run.processing?.preparedCost).toBe(0);expect(sold.run.inventory).toEqual(brewed.inventory);
 expect(dailyStatement(sold.run).profit).toBe(checkoutPrice(run.trading,c.outputId)-cost);
});
test('unsold prepared output is discarded at settlement without a second cash charge',()=>{
 const brewed=brew(ready()).run;const cost=brewed.processing!.preparedCost;
 const rejected=settle(sendPrepared(brewed).run,'reject').run;expect(rejected.processing?.preparedCost).toBe(cost);
 const summary=dailyStatement(rejected);expect(summary.waste).toBe(cost);expect(summary.profit).toBe(-cost);
 const next=close(rejected);expect(next.money).toBe(rejected.money);expect(next.processing?.preparedCost).toBe(0);expect(next.economy.history.at(-1)?.waste).toBe(cost);
 expect(dailyStatement(next).waste).toBeUndefined();
});
async function prepDay(page:Page){
 await start(page);await selectSupply(page,'加工台','熱水機');await confirmOrder(page);
 await page.getByRole('group',{name:'商品分類'}).getByRole('button',{name:'全部',exact:true}).click();await button(page,'泡麵 加入1件').click();await confirmOrder(page);
 await button(page,'開始營業').click();page.once('dialog',d=>d.accept());await settings(page);await button(page,'提前打烊').click();
 for(const n of ['開始戰鬥部署','測試：進入夜晚','測試：結束夜晚','開啟新的一天'])await button(page,n).click();await finishRadio(page);
 await button(page,'開始營業').click();
 const saved=await save(page);let run=saved.run;while(run.trading.orderIds[run.trading.index]!==c.orderId)run=settle(run,'reject').run;
 await page.evaluate(({key,saved,run})=>localStorage.setItem(key,JSON.stringify({...saved,run})),{key,saved,run});await resume(page);
}
test('workbench browser flow persists prepared and scanned output across refresh',async({page})=>{
 await prepDay(page);await expect(page.getByTestId('order-dialogue')).toContainText('沖泡');const before=await save(page);
 await button(page,'加工台 1').click();await page.getByRole('button',{name:/泡麵 ×/}).click();await button(page,'撕開紙蓋').click();for(const n of ['醬包','粉包']){await button(page,n).click();const seam=page.getByTestId('tear-seam');const b=(await seam.boundingBox())!;await page.mouse.click(b.x+3,b.y+b.height/2);await expect(seam).toBeVisible();await page.mouse.move(b.x+3,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width*.4,b.y+b.height/2,{steps:4});await page.mouse.up();await expect(seam).toBeVisible();const left=b.x+3,right=b.x+b.width-3,y=b.y+b.height/2;await page.mouse.move(n==='醬包'?left:right,y);await page.mouse.down();await page.mouse.move((left+right)/2,y,{steps:6});await expect(seam.locator('..')).toHaveAttribute('data-direction',n==='醬包'?'right':'left');const progress=seam.getByTestId('tear-progress');const r=(await seam.boundingBox())!,pr=(await progress.boundingBox())!;expect(Math.abs(n==='醬包'?pr.x-r.x:pr.x+pr.width-r.x-r.width)).toBeLessThan(2);await expect(seam.locator('..').locator('.tear-flap')).toBeVisible();await page.mouse.move(n==='醬包'?right:left,y,{steps:6});await page.mouse.up();await expect(seam).toHaveCount(0);await expect(page.getByTestId('auto-pour')).toBeVisible();await expect(page.getByTestId('auto-pour')).toHaveCount(0);}await button(page,'熱水機出水').click();await button(page,'蓋回紙蓋').click();const brewed=await save(page);expect(brewed.run.money).toBe(before.run.money);expect(brewed.run.processing.preparedCost).toBeGreaterThan(0);
 await resume(page);expect(await save(page)).toEqual(brewed);
 await button(page,'加工台 1').click();await button(page,'關閉加工台').click();const scanned=await save(page);expect(scanned.run.trading.cart).toEqual([c.outputId]);
 await resume(page);expect(await save(page)).toEqual(scanned);await deliver(page);
 const after=await save(page);expect(after.run.processing.preparedCost).toBe(0);expect(after.run.trading.receipts.at(-1).mode).toBe('exact');await resume(page);expect(await save(page)).toEqual(after);
});
test('V8 save preserves current day and permits device purchase after migration',async({page})=>{
 await start(page);const old=await save(page);old.version=8;old.run=legacyMarketRun(old.run);
 await page.evaluate(({key,old})=>localStorage.setItem(key,JSON.stringify(old)),{key,old});await resume(page);expect(await save(page)).toEqual({...old,version:11});
 await selectSupply(page,'加工台','熱水機');await confirmOrder(page);const bought=await save(page);expect(bought.run.money).toBe(old.run.money-45);expect(bought.run.trading).toEqual(old.run.trading);
});
