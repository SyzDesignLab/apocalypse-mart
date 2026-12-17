import {enterNight,finishNight} from './phaseHelpers';
import {dismissReceipt,removeLine} from './terminalHelpers';
import {settings} from './counterHelpers';
import {finishRadio} from './radioHelpers';
import { test, expect, type Page } from '@playwright/test';
import { activeEvent } from '../../src/domain/market';
import { newGame, advanceRun } from '../../src/domain/session';
import { purchase, generateSupplier } from '../../src/domain/procurement';
import { selectionPlan, editPurchaseCart, previewPurchase } from '../../src/domain/purchaseCart';
import { capacity, emptyInventory, addStock, removeStock } from '../../src/domain/inventory';
import { products } from '../../src/data/products';
const key = 'apocalypse-mart:save';
const start = async (page: Page) => { await page.goto('/'); await page.getByRole('button', {name:'開始新遊戲'}).click(); };
const save = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key);
const buy = (page: Page, name: string, n = 1) => page.getByRole('button', {name: name + (n===1?' 加入1件':' MAX'), exact:true});
const openCart=async(page:Page)=>{await page.locator('.terminal-cart').scrollIntoViewIfNeeded();};
const confirm=async(page:Page)=>{await openCart(page);await page.getByRole('button',{name:'確認訂購'}).click();await dismissReceipt(page);};
const purchaseUI=async(page:Page,name:string,n=1)=>{await buy(page,name,n).click();await confirm(page);};
const resume = async (page: Page) => { await page.reload(); await page.getByRole('button',{name:'繼續遊戲'}).click(); };
test('purchase, stacking, cost and persistence', async ({page}) => {
  await start(page); const before = await save(page); const offer = before.run.supplier.offers[0];
  await purchaseUI(page,'瓶裝水'); await purchaseUI(page,'瓶裝水');
  await expect(page.getByTestId('reserved-capacity')).toHaveText('貨架預留種類 1 / 10');
  await expect(page.getByTestId('offer-water').getByTestId('owned-quantity')).toHaveText('目前持有 2 件');
  const after = await save(page);
  expect(after.run.money).toBe(300-2*offer.price);
  expect(after.run.inventory.items[0]).toEqual({productId:'water',quantity:2,totalCost:2*offer.price});
  expect(after.run.supplier.offers[0].remaining).toBe(offer.remaining-2);
  await resume(page); expect(await save(page)).toEqual(after);
  await expect(page.getByTestId('offer-water').getByTestId('remaining')).toHaveText(String(offer.remaining-2));
});
test('capacity ten types, existing product still allowed', async ({page}) => {
  await start(page);
  for (const p of products.slice(0,10)) await purchaseUI(page,p.name);
  await expect(page.getByTestId('reserved-capacity')).toHaveText('貨架預留種類 10 / 10');
  await buy(page,'肥皂').click(); await expect(page.getByTestId('floating-warning').filter({hasText:'貨架格不足'})).toBeVisible();
  await purchaseUI(page,'瓶裝水');
  await expect(page.getByTestId('offer-water').getByTestId('owned-quantity')).toHaveText('目前持有 2 件');
  await expect(page.getByTestId('reserved-capacity')).toHaveText('貨架預留種類 10 / 10');
});
test('daily supply is finite; refresh does not refill; next morning resets', async ({page}) => {
  await start(page); const first = await save(page);
  while ((await save(page)).run.supplier.offers[0].remaining > 0) await purchaseUI(page,'瓶裝水',5);
  await expect(buy(page,'瓶裝水')).toBeDisabled();
  const exhausted = await save(page); await resume(page); expect(await save(page)).toEqual(exhausted);
  for (const name of ['開始營業','提前打烊','開始戰鬥部署','部署完成','實際戰鬥結算']) {
    if(name==='提前打烊'){await settings(page);await page.getByRole('button',{name,exact:true}).click();await page.getByRole('button',{name:'確認打烊',exact:true}).click();}
    else if(name==='部署完成'){await enterNight(page);}else if(name==='實際戰鬥結算'){await finishNight(page);}else await page.getByRole('button',{name,exact:true}).click();
    await expect(page.getByRole('region',{name:'清晨採購'})).toHaveCount(0);
  }
  await page.getByRole('button',{name:'開啟新的一天'}).click();await finishRadio(page);
  const second = await save(page);
  expect(second.run.day).toBe(2); expect(second.run.supplier).toEqual(generateSupplier(first.run.seed,2,activeEvent(second.run.market.notices,2)));
  expect(second.run.inventory).toEqual(exhausted.run.inventory); expect(second.run.money).toBe(exhausted.run.money);
  await expect(buy(page,'瓶裝水')).toBeEnabled(); await resume(page); expect(await save(page)).toEqual(second);
});
test('zero cash permits selection but blocks confirmation without changing stock or money',async({page})=>{
 await start(page);await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.money=0;localStorage.setItem(key,JSON.stringify(s));},key);await resume(page);
 const before=await save(page);await buy(page,'瓶裝水',5).click();await buy(page,'罐裝茶').click();
 const selected=await save(page);expect(selected.run.purchaseCart.length).toBe(2);expect(selected.run.money).toBe(0);expect(selected.run.inventory).toEqual(before.run.inventory);expect(selected.run.supplier).toEqual(before.run.supplier);
 await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last()).toBeVisible();await openCart(page);const button=page.getByRole('button',{name:'確認訂購'});await expect(button).toBeEnabled();await button.click();await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last()).toBeVisible();expect(await save(page)).toEqual(selected);
});
test('purchase write failure leaves all fields unchanged', async ({page}) => {
  await start(page); await buy(page,'瓶裝水').click(); await openCart(page); const before=await save(page);
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('quota');};});
  await page.getByRole('button',{name:'確認訂購'}).click(); await expect(page.getByRole('alert')).toContainText('存檔失敗');
  await expect(page.getByTestId('offer-water').getByTestId('owned-quantity')).toHaveText('目前持有 0 件');await expect(page.getByTestId('reserved-capacity')).toHaveText('貨架預留種類 1 / 10');
  expect(await save(page)).toEqual(before);
});
test('v1 migration preserves old run and permanent; writes v7 before entering', async ({page}) => {
  await page.goto('/'); const legacy={version:1,permanent:{encyclopedia:[],blueprints:['old'],story:[],unlocks:[]},run:{day:3,phase:'day',money:155,finished:false}};
  await page.evaluate(({key,legacy})=>localStorage.setItem(key,JSON.stringify(legacy)),{key,legacy});
  await page.reload(); expect(await save(page)).toEqual(legacy); await page.getByRole('button',{name:'繼續遊戲'}).click();
  const upgraded=await save(page); expect(upgraded.version).toBe(12); expect(upgraded.permanent).toEqual(legacy.permanent);
  expect(upgraded.run).toMatchObject({...legacy.run,inventory:{level:1,items:[]}}); expect(upgraded.run.supplier.day).toBe(3);
  await resume(page); expect(await save(page)).toEqual(upgraded);
});
test('invalid v2 supplier or inventory is not silently rewritten', async ({page}) => {
  await start(page); await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.supplier.offers[0].remaining=999;localStorage.setItem(key,JSON.stringify(s));},key);
  const invalid=await save(page); await page.reload(); await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button',{name:'繼續遊戲'})).toBeDisabled(); expect(await save(page)).toEqual(invalid);
});
test('category filtering and mobile buttons', async ({page}) => {
  await page.setViewportSize({width:320,height:568}); await start(page);
  await page.getByRole('group',{name:'商品分類',exact:true}).getByRole('button',{name:'醫療',exact:true}).click(); await expect(buy(page,'繃帶')).toBeVisible(); await expect(buy(page,'瓶裝水')).toHaveCount(0);
  await purchaseUI(page,'繃帶'); await expect(page.getByTestId('offer-bandage').getByTestId('owned-quantity')).toHaveText('目前持有 1 件');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
});
test('domain: capacity formula, zero releases slot, no arbitrary stack limit', () => {
  expect(capacity(1)).toBe(10); expect(capacity(2)).toBe(15);
  let inv=emptyInventory();
  for(const p of products.slice(0,10)) inv=addStock(inv,p.id,p.baseCost)!;
  expect(addStock(inv,'soap',12)).toBeNull(); inv=addStock(inv,'water',11)!;
  expect(inv.items.length).toBe(10); expect(inv.items[0]).toEqual({productId:'water',quantity:2,totalCost:21});
  inv=removeStock(inv,'water',2)!; expect(inv.items.length).toBe(9);
  expect(addStock(inv,'soap',12)?.items.length).toBe(10);
  const large={level:1,items:[{productId:'water',quantity:100000,totalCost:1000000}]};
  expect(addStock(large,'water',10)?.items[0]?.quantity).toBe(100001);
});
test('domain: phase gate, batch debt boundary, day seed and fixed base prices', () => {
  const run=newGame(undefined,42).run;
  const p=run.supplier.offers[0]!;
  const result=purchase({...run,money:p.price},p.productId,5);
  expect(result.bought).toBe(1); expect(result.run.money).toBe(0); expect(result.reason).toBe('物資券不足');
  expect(purchase({...run,phase:'day'},p.productId,1).bought).toBe(0);
  expect(generateSupplier(42,1)).toEqual(run.supplier);
  expect(advanceRun({...run,phase:'midnight'}).supplier).toEqual(generateSupplier(42,2,activeEvent(run.market!.notices,2)));
  for(let d=1;d<=7;d++) for(const offer of generateSupplier(42,d).offers) {
    const product=products.find(p=>p.id===offer.productId)!;
    expect(offer.price).toBeGreaterThanOrEqual(Math.ceil(product.baseCost*.9));
    expect(offer.price).toBeLessThanOrEqual(Math.floor(product.baseCost*1.1));
    expect(offer.remaining).toBeGreaterThanOrEqual(3);expect(offer.remaining).toBeLessThanOrEqual(8);
  }
});

test('cart persists, edits and previews without charging until confirmation',async({page})=>{
 await start(page);const before=await save(page);await buy(page,'瓶裝水').click();await buy(page,'罐裝茶').click();
 const selected=await save(page);expect(selected.run.money).toBe(before.run.money);expect(selected.run.inventory).toEqual(before.run.inventory);expect(selected.run.supplier).toEqual(before.run.supplier);
 await resume(page);await openCart(page);await expect(page.getByTestId('purchase-line-water')).toBeVisible();
 await page.getByRole('button',{name:'water 增加'}).click();await expect(page.getByTestId('purchase-line-water').getByTestId('selected-quantity')).toHaveText('2');
 await page.getByRole('button',{name:'water 減少'}).click();await removeLine(page,'tea');
 const price=before.run.supplier.offers[0].price;await expect(page.getByTestId('purchase-preview')).toContainText('扣款 物資券 '+price);
 await page.getByRole('button',{name:'確認訂購'}).click();const after=await save(page);
 expect(after.run.money).toBe(before.run.money-price);expect(after.run.purchaseCart).toEqual([]);expect(after.run.inventory.items[0].quantity).toBe(1);
 await dismissReceipt(page);await expect(page.getByRole('button',{name:'確認訂購'})).toBeDisabled();
});
test('batch selection ignores budget, cart rejects all until reduced to exact cash',async({page})=>{
 await start(page);const original=await save(page);const price=original.run.supplier.offers[0].price;
 await page.evaluate(({key,price})=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.money=price*2;localStorage.setItem(key,JSON.stringify(s));},{key,price});await resume(page);
 const before=await save(page);await buy(page,'瓶裝水',5).click();const quantity=before.run.supplier.offers[0].remaining;
 const selected=await save(page);expect(selected.run.purchaseCart).toEqual([{productId:'water',quantity}]);expect(selected.run.money).toBe(before.run.money);expect(selected.run.inventory).toEqual(before.run.inventory);expect(selected.run.supplier).toEqual(before.run.supplier);
 await expect(page.getByTestId('order-budget')).toHaveClass(/over/);await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last()).toBeVisible();
 await openCart(page);await page.getByRole('button',{name:'確認訂購'}).click();await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last()).toBeVisible();expect(await save(page)).toEqual(selected);
 for(let i=quantity;i>2;i--)await page.getByRole('button',{name:'water 減少'}).click();
 await page.getByRole('button',{name:'確認訂購'}).click();const after=await save(page);expect(after.run.money).toBe(0);expect(after.run.inventory.items[0].quantity).toBe(2);expect(after.run.purchaseCart).toEqual([]);
});
test('unconfirmed cart must be explicitly discarded before opening shop',async({page})=>{
 await start(page);await buy(page,'瓶裝水').click();const before=await save(page);
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'開始營業'}).click();expect(await save(page)).toEqual(before);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'開始營業'}).click();const after=await save(page);
 expect(after.run.phase).toBe('day');expect(after.run.purchaseCart).toEqual([]);expect(after.run.money).toBe(before.run.money);expect(after.run.inventory).toEqual(before.run.inventory);
});
test('cart cannot exceed supply and invalid saved cart is preserved',async({page})=>{
 await start(page);await buy(page,'瓶裝水',5).click();const first=await save(page);
 const remaining=first.run.supplier.offers[0].remaining;
 expect(first.run.purchaseCart[0].quantity).toBe(remaining);
 await expect(buy(page,'瓶裝水')).toBeDisabled();
 await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.purchaseCart[0].quantity=999;localStorage.setItem(key,JSON.stringify(s));},key);
 const invalid=await save(page);await page.reload();await expect(page.getByRole('button',{name:'繼續遊戲'})).toBeDisabled();expect(await save(page)).toEqual(invalid);
});

test('order amount turns red while selection and cart increment stay available',async({page})=>{
 await start(page);const original=await save(page);const price=original.run.supplier.offers[0].price;
 await page.evaluate(({key,price})=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.money=price;localStorage.setItem(key,JSON.stringify(s));},{key,price});await resume(page);
 const before=await save(page);const offer=before.run.supplier.offers[0];await buy(page,'瓶裝水').click();await buy(page,'瓶裝水').click();
 await expect(page.getByTestId('order-budget')).toContainText('物資券 '+price*2);await expect(page.getByTestId('order-budget')).toHaveClass(/over/);
 await expect(page.getByTestId('offer-water').getByTestId('remaining')).toHaveText(String(offer.remaining-2));
 await openCart(page);await page.getByRole('button',{name:'water 增加'}).click();await expect(page.getByTestId('ordered-stock')).toHaveText('3 / '+offer.remaining);
 await removeLine(page,'water');await dismissReceipt(page);await expect(page.getByTestId('offer-water').getByTestId('remaining')).toHaveText(String(offer.remaining));expect(await save(page)).toEqual(before);
});
test('reserved warehouse kinds prevent excess selection but allow stacking and release on removal',async({page})=>{
 await start(page);
 for(const product of products.slice(0,10))await buy(page,product.name).click();
 const selected=await save(page);expect(selected.run.purchaseCart.length).toBe(10);
 await expect(page.getByTestId('reserved-capacity')).toHaveText('貨架預留種類 10 / 10');
 await buy(page,'肥皂').click();await expect(page.getByTestId('floating-warning').filter({hasText:'貨架格不足'})).toBeVisible();expect(await save(page)).toEqual(selected);
 await buy(page,'瓶裝水').click();expect((await save(page)).run.purchaseCart[0].quantity).toBe(2);
 await openCart(page);await removeLine(page,'water');await dismissReceipt(page);
 await buy(page,'肥皂').click();expect((await save(page)).run.purchaseCart.some((l:{productId:string})=>l.productId==='soap')).toBe(true);
});
test('legacy overflow order rejects entire transaction until shelf capacity is valid',async({page})=>{
 await start(page);
 await page.evaluate(key=>{
 const s=JSON.parse(localStorage.getItem(key)!);s.run.money=1000;
 s.run.inventory.items=s.run.supplier.offers.slice(0,9).map((o:{productId:string;price:number})=>({productId:o.productId,quantity:1,totalCost:o.price}));
 s.run.purchaseCart=[{productId:s.run.supplier.offers[9].productId,quantity:2},{productId:s.run.supplier.offers[10].productId,quantity:2},{productId:s.run.supplier.offers[0].productId,quantity:1}];localStorage.setItem(key,JSON.stringify(s));},key);
 await resume(page);const before=await save(page);await openCart(page);
 const allowed=before.run.supplier.offers[9],blocked=before.run.supplier.offers[10],stack=before.run.supplier.offers[0];const cost=2*allowed.price+stack.price;
 await expect(page.getByTestId('purchase-preview')).toContainText('0 / 5 件｜扣款 物資券 0');
 await expect(page.getByRole('button',{name:'確認訂購',exact:true})).toBeEnabled();await expect(page.getByRole('button',{name:'確認訂購',exact:true})).toHaveClass(/purchase-blocked/);await page.getByRole('button',{name:'確認訂購',exact:true}).click();await expect(page.getByTestId('floating-warning').filter({hasText:'貨架格不足'})).toBeVisible();expect(await save(page)).toEqual(before);
 await removeLine(page,blocked.productId);await page.getByRole('button',{name:'確認訂購'}).click();
 const after=await save(page);expect(after.run.money).toBe(before.run.money-cost);expect(after.run.inventory.items.length).toBe(10);
 expect(after.run.inventory.items.find((i:{productId:string})=>i.productId===allowed.productId)).toEqual({productId:allowed.productId,quantity:2,totalCost:2*allowed.price});
 expect(after.run.supplier.offers[10]).toEqual(blocked);expect(after.run.purchaseCart).toEqual([]);await resume(page);expect(await save(page)).toEqual(after);
});
test('sold out style for reserved and purchased supply, removal restores style',async({page})=>{
 await start(page);const before=await save(page);const offer=before.run.supplier.offers[0];
 await buy(page,'瓶裝水',5).click();
 const card=page.getByTestId('offer-water');await expect(card).toHaveClass(/sold-out/);await expect(card.locator('.sold-out-text').first()).toHaveCSS('color','rgb(255, 119, 119)');
 await expect(buy(page,'瓶裝水')).toBeDisabled();
 await page.getByRole('button',{name:'瓶裝水 減少1件'}).click();
 await expect(card).not.toHaveClass(/sold-out/);await expect(card.getByTestId('remaining')).toHaveText('1');await buy(page,'瓶裝水').click();await confirm(page);
 await expect(card).toHaveClass(/sold-out/);await expect(card.getByTestId('remaining')).toHaveText('0');
});
test('red floating warning anchors at mouse click, fades and disappears without modal',async({page})=>{
 await page.setViewportSize({width:390,height:844});await start(page);await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.money=1;localStorage.setItem(key,JSON.stringify(s));},key);await resume(page);
 await buy(page,'瓶裝水').click();await openCart(page);const button=page.getByRole('button',{name:'確認訂購',exact:true});await button.scrollIntoViewIfNeeded();const rect=await button.boundingBox();expect(rect).not.toBeNull();
 const x=rect!.x+rect!.width/2,y=rect!.y+rect!.height/2;await page.mouse.click(x,y);
 const warning=page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last();await expect(warning).toBeVisible();await expect(warning).toHaveCSS('color','rgb(255, 87, 87)');
 const anchor=await warning.evaluate(el=>{const r=el.parentElement!.getBoundingClientRect(),s=Number(document.documentElement.style.getPropertyValue('--game-scale'))||1;return {x:parseFloat((el as HTMLElement).style.left),y:parseFloat((el as HTMLElement).style.top),left:r.left,top:r.top,width:r.width/s,scale:s};});
 expect(Math.abs(anchor.x-Math.max(64,Math.min(anchor.width-64,(x-anchor.left)/anchor.scale)))).toBeLessThan(2);expect(Math.abs(anchor.y-Math.max(24,(y-anchor.top)/anchor.scale))).toBeLessThan(2);
 await expect(warning).toHaveCount(0,{timeout:3000});
});

test('legacy unaffordable cart stays untouched until reduced; shelf terminology',async({page})=>{
 await start(page);await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.money=s.run.supplier.offers[0].price;s.run.purchaseCart=[{productId:'water',quantity:2}];localStorage.setItem(key,JSON.stringify(s));},key);await resume(page);
 const before=await save(page);await expect(page.getByRole('region',{name:'貨架',exact:true})).toHaveCount(0);await expect(page.getByTestId('reserved-capacity')).toBeVisible();expect(await save(page)).toEqual(before);await openCart(page);
 await expect(page.getByTestId('order-budget')).toHaveClass(/over/);await expect(page.getByTestId('purchase-preview')).toContainText('0 / 2 件｜扣款 物資券 0');
 await expect(page.getByRole('button',{name:'確認訂購',exact:true})).toBeEnabled();await expect(page.getByRole('button',{name:'確認訂購',exact:true})).toHaveClass(/purchase-blocked/);await page.getByRole('button',{name:'確認訂購',exact:true}).click();await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last()).toBeVisible();expect(await save(page)).toEqual(before);
 await page.getByRole('button',{name:'確認訂購',exact:true}).evaluate((b:HTMLButtonElement)=>b.click());expect(await save(page)).toEqual(before);
 await page.getByRole('button',{name:'確認訂購',exact:true}).focus();await page.keyboard.press('Enter');await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last()).toBeVisible();expect(await save(page)).toEqual(before);
 await page.getByRole('button',{name:'water 減少'}).click();await expect(page.getByRole('button',{name:'確認訂購',exact:true})).toBeEnabled();await expect(page.getByRole('button',{name:'確認訂購',exact:true})).not.toHaveClass(/purchase-blocked/);await page.getByRole('button',{name:'確認訂購'}).click();const after=await save(page);expect(after.run.money).toBe(0);expect(after.run.inventory.items[0].quantity).toBe(1);expect(after.run.purchaseCart).toEqual([]);
});

test('domain: five requested, three affordable, select all five and refuse transaction',()=>{
 const run=newGame(undefined,42).run;const offer=run.supplier.offers[0]!;
 const fixture={...run,money:offer.price*3,supplier:{...run.supplier,offers:run.supplier.offers.map(o=>o.productId===offer.productId?{...o,remaining:6}:o)}};
 expect(selectionPlan(fixture,offer.productId,5)).toEqual({added:5,warning:null});
 const chosen=editPurchaseCart(fixture,offer.productId,5);expect(chosen.money).toBe(fixture.money);expect(chosen.purchaseCart).toEqual([{productId:offer.productId,quantity:5}]);
 expect(selectionPlan(chosen,offer.productId,1)).toEqual({added:1,warning:null});
 const result=previewPurchase(chosen);expect(result.run).toBe(chosen);expect(result.spent).toBe(0);expect(result.bought).toBe(0);expect(result.warnings).toContain('物資券不足');
});
test('negative cash permits planning but cannot confirm an order',async({page})=>{
 await start(page);await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.money=-5;s.run.purchaseCart=[{productId:'water',quantity:1}];localStorage.setItem(key,JSON.stringify(s));},key);await resume(page);
 await buy(page,'罐裝茶').click();const before=await save(page);expect(before.run.purchaseCart.length).toBe(2);await expect(page.getByTestId('order-budget')).toHaveClass(/over/);
 await openCart(page);await page.getByRole('button',{name:'確認訂購'}).click();await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last()).toBeVisible();expect(await save(page)).toEqual(before);
});
test('multi-product over-budget checkout rejects every line and can settle after removing a line',async({page})=>{
 await start(page);
 await page.evaluate(key=>{
  const s=JSON.parse(localStorage.getItem(key)!);
  const water=s.run.supplier.offers.find((o:{productId:string})=>o.productId==='water');
  const tea=s.run.supplier.offers.find((o:{productId:string})=>o.productId==='tea');
  s.run.money=water.price;
  s.run.purchaseCart=[{productId:water.productId,quantity:1},{productId:tea.productId,quantity:1}];
  localStorage.setItem(key,JSON.stringify(s));
 },key);
 await resume(page);const before=await save(page);await openCart(page);
 await expect(page.getByTestId('purchase-preview')).toContainText('0 / 2 件｜扣款 物資券 0');
 for(const id of ['water','tea'])await expect(page.getByTestId('line-settlement-'+id)).toContainText('實際進貨 0 件｜扣款 物資券 0');
 const confirmButton=page.getByRole('button',{name:'確認訂購',exact:true});
 await expect(confirmButton).toBeEnabled();
 for(let i=0;i<2;i++){await confirmButton.click();await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last()).toBeVisible();expect(await save(page)).toEqual(before);}
 await removeLine(page,'tea');
 await expect(confirmButton).not.toHaveClass(/purchase-blocked/);await confirmButton.click();
 const after=await save(page);expect(after.run.money).toBe(0);expect(after.run.inventory.items).toEqual([{productId:'water',quantity:1,totalCost:before.run.money}]);expect(after.run.purchaseCart).toEqual([]);
 expect(after.run.supplier.offers.find((o:{productId:string})=>o.productId==='tea')).toEqual(before.run.supplier.offers.find((o:{productId:string})=>o.productId==='tea'));
 await resume(page);expect(await save(page)).toEqual(after);
});

test('narrow procurement cart controls remain inside their cards and usable',async({page})=>{
 await start(page);await buy(page,'瓶裝水').click();await buy(page,'罐裝茶').click();await openCart(page);
 for(const width of [390,320,240,220]){
  await page.setViewportSize({width,height:850});
  const card=page.getByTestId('purchase-line-water');
  await expect(card).toBeVisible();
  expect(await card.evaluate(el=>{const r=el.getBoundingClientRect();return Array.from(el.querySelectorAll('button')).every(b=>{const q=b.getBoundingClientRect();return q.left>=r.left-1&&q.right<=r.right+1;});})).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
 }
 await page.getByRole('button',{name:'water 增加'}).click();await expect(page.getByTestId('purchase-line-water').getByTestId('selected-quantity')).toHaveText('2');
 await page.getByRole('button',{name:'water 減少'}).click();await removeLine(page,'tea');await expect(page.getByTestId('purchase-line-tea')).toHaveCount(0);
});
