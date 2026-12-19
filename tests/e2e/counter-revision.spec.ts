import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun} from '../../src/domain/session';
import {canFulfillOrder,negotiationMode,changeCart} from '../../src/domain/checkout';
import {deliver,waitCustomer,settings} from './counterHelpers';
const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
async function fixture(page:Page,ids:string[]=[]){
 const game=newGame(undefined,42);const run={...advanceRun(game.run),inventory:{level:1,items:ids.map(productId=>({productId,quantity:1,totalCost:10}))}};
 await page.goto('/');await page.evaluate(({key,game,run})=>localStorage.setItem(key,JSON.stringify({...game,run})),{key,game,run});await page.reload();await button(page,'繼續遊戲').click();
}
test('fulfillment checks stock including counter, not filtered shelf or selected cart',()=>{
 const run=advanceRun(newGame(undefined,42).run);
 const exact={...run,inventory:{level:1,items:[{productId:'water',quantity:1,totalCost:10},{productId:'tea',quantity:1,totalCost:10}]}};
 expect(canFulfillOrder(exact)).toBe(true);expect(canFulfillOrder(changeCart(exact,'water',true))).toBe(true);
 expect(negotiationMode(changeCart(exact,'tea',true))).toBeNull();
 const missing={...run,inventory:{level:1,items:[{productId:'tea',quantity:1,totalCost:10}]}};
 expect(canFulfillOrder(missing)).toBe(false);expect(negotiationMode(changeCart(missing,'tea',true))).toBeNull();
});
test('correct stock hides every reply even when the wrong product is selected',async({page})=>{
 await fixture(page,['water','tea']);await expect(page.getByTestId('dialogue-replies')).toBeHidden();expect(await page.getByTestId('dialogue-replies').evaluate(el=>(el as HTMLElement).offsetHeight)).toBe(0);await expect(page.locator('.dialogue-replies button')).toHaveCount(0);
 await page.getByTestId('shelf-tea').click();await expect(page.locator('.dialogue-replies button')).toHaveCount(0);
 await button(page,'退回 罐裝茶').click();await page.getByTestId('shelf-water').click();await expect(page.locator('.dialogue-replies button')).toHaveCount(0);
});
test('narrow viewport retains dialogue and controls, shelf cells stay fixed in sparse categories',async({page})=>{
 await fixture(page,['water','fish']);for(const width of [480,390,320,220,197]){
  await page.setViewportSize({width,height:900});
  await expect(page.getByTestId('order-dialogue')).toBeVisible();await expect(page.getByTestId('customer-scene').locator('.customer-portrait')).toBeVisible();
  await expect(page.getByTestId('register')).toBeVisible();await expect(page.getByTestId('workbench-row')).toBeVisible();
  await button(page,'罐頭').click();const a=await page.getByTestId('shelf-fish').evaluate(el=>(el as HTMLElement).offsetHeight);expect(a).toBeGreaterThan(85);expect(a).toBeLessThan(110);
  await button(page,'全部').click();const b=await page.getByTestId('shelf-fish').evaluate(el=>(el as HTMLElement).offsetHeight);expect(Math.abs(a-b)).toBeLessThan(2);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
 }
 await settings(page);await expect(button(page,'提前打烊')).toBeVisible();await expect(button(page,'返回主選單')).toBeVisible();
 const dialog=page.getByRole('dialog',{name:'營業設定'}),bounds=(await dialog.boundingBox())!,viewport=page.viewportSize()!;
 expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(viewport.width);
 expect(bounds.y).toBeGreaterThanOrEqual(0);expect(bounds.y+bounds.height).toBeLessThanOrEqual(viewport.height);
 expect(bounds.x+bounds.width/2).toBeCloseTo(viewport.width/2,0);
 await button(page,'關閉設定').click();await expect(button(page,'提前打烊')).toHaveCount(0);await button(page,'關閉末日終端').click();await expect(page.getByTestId('terminal-overlay')).toHaveCount(0);
});
test('customer remains grounded and slides out while counter and shelf stay present',async({page})=>{
 await page.setViewportSize({width:480,height:900});await fixture(page,['water']);
 const scene=page.getByTestId('customer-scene'),person=scene.locator('.customer-portrait');
 await expect(person).toBeVisible();await page.waitForFunction(()=>getComputedStyle(document.querySelector('.customer-portrait')!).transform==='none'||getComputedStyle(document.querySelector('.customer-portrait')!).transform==='matrix(1, 0, 0, 1, 0, 0)');
 const a=(await scene.boundingBox())!,b=(await person.boundingBox())!;expect(b.y+b.height).toBeGreaterThanOrEqual(a.y+a.height);
 await page.evaluate(()=>{document.body.dataset.customerExit='';document.addEventListener('animationstart',e=>{if(e.animationName==='customer-bounce-out')document.body.dataset.customerExit='observed';});});
 await page.getByTestId('shelf-water').click();await deliver(page);await expect(page.getByTestId('customer-response')).toBeVisible();
 await expect(page.getByTestId('register')).toBeVisible();await expect(page.getByTestId('shelf-wall')).toBeVisible();
 const paid=await save(page);await waitCustomer(page);await expect(page.locator('body')).toHaveAttribute('data-customer-exit','observed');await expect(page.getByTestId('order-dialogue')).toBeVisible();
 const next=await save(page);expect(next.run.money).toBe(paid.run.money);expect(next.run.trading.receipts).toEqual(paid.run.trading.receipts);
});
test('procurement category buttons scroll without a scrollbar and shop card information is larger',async({page})=>{
 await page.setViewportSize({width:320,height:600});await page.goto('/');await button(page,'開始新遊戲').click();
 const tabs=page.getByRole('group',{name:'商品分類'});expect(await tabs.evaluate(el=>getComputedStyle(el).scrollbarWidth)).toBe('none');
 const water=page.getByTestId('offer-water');const image=(await water.locator('.shop-art').boundingBox())!,card=(await water.boundingBox())!;expect(image.width).toBeLessThan(card.width*.85);
 await expect(water.getByTestId('owned-quantity')).toBeVisible();await tabs.getByRole('button',{name:'商店',exact:true}).click();await expect(page.getByTestId('bag-offer')).toBeVisible();
});
