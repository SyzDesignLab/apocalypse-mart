import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun} from '../../src/domain/session';
import {editPurchaseCart,previewPurchase} from '../../src/domain/purchaseCart';
import {currentOrder,deliverGoods,canFulfillOrder,changeCart,withBagOrders,negotiate,negotiationAccepted} from '../../src/domain/checkout';
import {products} from '../../src/data/products';
import {dailyStatement} from '../../src/domain/economy';
import {selectSupply} from './terminalHelpers';
import {dragTo} from './counterHelpers';
const key='apocalypse-mart:save';
const save=(p:Page)=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
test('mixed purchase is all or nothing, expands first and records each cash expense',()=>{
 let run=newGame(undefined,42).run;
 for(const p of products.slice(0,10))run={...run,inventory:{...run.inventory,items:[...run.inventory.items,{productId:p.id,quantity:1,totalCost:p.baseCost}]}};
 run=editPurchaseCart(run,'shop-shelf',1);run=editPurchaseCart(run,products[10]!.id,1);run=editPurchaseCart(run,'shop-bags',1);run=editPurchaseCart(run,'shop-heater',1);
 expect(run.purchaseCart.length).toBe(4);const poor={...run,money:1};expect(previewPurchase(poor).run).toBe(poor);
 const result=previewPurchase(run);expect(result.bought).toBe(4);expect(result.run.inventory.items.length).toBe(11);expect(result.run.bagStock?.quantity).toBe(200);expect(result.run.processing?.ownedSince).toBe(1);expect(result.run.money).toBe(run.money-result.spent);expect(dailyStatement(result.run)).toMatchObject({construction:36,bagPurchased:10,equipment:45,cashChange:-result.spent});
 expect(editPurchaseCart(result.run,'shop-heater',1)).toBe(result.run);
});
test('counter reserves entire basket, delivers once and shortage permits negotiated partial',()=>{
 const base=advanceRun(newGame(undefined,42).run);const trading={...base.trading,orderIds:['travel'],bagOrders:undefined,bagModel:undefined};
 const inv={level:1,items:[{productId:'water',quantity:1,totalCost:10},{productId:'crackers',quantity:1,totalCost:10}]};
 const run={...base,trading,inventory:inv};
 expect(deliverGoods(run,'shelf','water').run).toBe(run);const first=changeCart(run,'water',true);expect(first.money).toBe(run.money);expect(first.trading.handed).toBeUndefined();expect(canFulfillOrder(first)).toBe(true);
 const both=changeCart(first,'crackers',true);const paid=deliverGoods(both,'counter','water');expect(paid.receipt?.mode).toBe('exact');expect(paid.receipt?.items).toEqual(['water','crackers']);expect(paid.run.trading.receipts.length).toBe(1);expect(paid.run.inventory.items).toHaveLength(0);
 const missing={...run,inventory:{...inv,items:inv.items.slice(0,1)}};let reserved=changeCart(missing,'water',true);expect(canFulfillOrder(reserved)).toBe(false);const unagreed=deliverGoods(reserved,'counter','water');expect(unagreed.receipt?.mode).toBe('reject');expect(unagreed.run.inventory).toEqual(missing.inventory);for(let seed=0;!negotiationAccepted(reserved);seed++)reserved={...reserved,seed};const partial=deliverGoods(negotiate(reserved).run,'counter','water');expect(partial.receipt?.mode).toBe('partial');expect(partial.run.money).toBe(missing.money+16);
});
test('new bag model raises demand while legacy generation stays intact',()=>{
 let old=0,modern=0;for(let seed=0;seed<100;seed++){const t=advanceRun(newGame(undefined,seed).run).trading;const base={...t,day:3,bagOrders:undefined,bagModel:undefined};old+=withBagOrders(base,seed).bagOrders?.filter(Boolean).length??0;modern+=withBagOrders(base,seed,2).bagOrders?.filter(Boolean).length??0;}expect(modern).toBeGreaterThan(old);
});
test('terminal mixed receipt shows red expense and sold equipment persists',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'開始新遊戲'}).click();await selectSupply(page,'商店','紙袋補充包');await selectSupply(page,'加工台','熱水機');const before=await save(page);expect(before.run.money).toBe(300);
 await page.getByRole('button',{name:'確認訂購'}).click();const receipt=page.getByRole('dialog',{name:'進貨清單'});await expect(receipt).toBeVisible();await expect(receipt).toContainText('紙袋補充包');await expect(receipt.locator('.receipt-expense')).toHaveCSS('color','rgb(181, 45, 39)');const paid=await save(page);expect(paid.run.money).toBe(245);
 await receipt.getByRole('button',{name:'繼續購物'}).click();await expect(page.getByText('售罄',{exact:true})).toBeVisible();await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();expect(await save(page)).toEqual(paid);
});
test('direct shelf drag to customer cannot complete without a click and counter drag',async({page})=>{
 const g=newGame(undefined,42);const run={...advanceRun(g.run),inventory:{level:1,items:[{productId:'water',quantity:1,totalCost:10}]}};
 await page.goto('/');await page.evaluate(({key,g,run})=>localStorage.setItem(key,JSON.stringify({...g,run})),{key,g,run});await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();
 await dragTo(page,page.getByTestId('shelf-water'),page.getByTestId('customer-scene').locator('.customer-portrait'));expect((await save(page)).run).toEqual(run);await page.getByTestId('shelf-water').click();await dragTo(page,page.getByTestId('counter-item-0'),page.getByTestId('customer-scene').locator('.customer-portrait'));const paid=await save(page);expect(paid.run.trading.receipts[0]?.mode).toBe('exact');expect(paid.run.money).toBe(run.money+18);
});
