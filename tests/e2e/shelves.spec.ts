import {openMorningSettings,closeMorningSettings} from './phaseHelpers';
import {confirmOrder} from './terminalHelpers';
import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun} from '../../src/domain/session';
import {build,constructionOf} from '../../src/domain/construction';
import {inventoryCapacity,shelfPrice,maxShelfSlots,addStock} from '../../src/domain/inventory';
import {selectionPlan,editPurchaseCart,previewPurchase} from '../../src/domain/purchaseCart';
import {products} from '../../src/data/products';
import {dailyStatement} from '../../src/domain/economy';
const key='apocalypse-mart:save';
const button=(p:Page,n:string)=>p.getByRole('button',{name:n,exact:true});
const save=(p:Page)=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
async function fixture(p:Page,s:unknown){await p.goto('/');await p.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key,s});await p.reload();await button(p,'繼續遊戲').click();}
test('shelf purchase adds one slot, preserves legacy level and durability, and spends once',()=>{
 const initial=newGame(undefined,42).run;
 const old={...initial,money:shelfPrice,inventory:{...initial.inventory,level:2},construction:{...constructionOf(initial),storeHp:70}};
 const next=build(old,{kind:'buyShelf'}).run;
 expect(inventoryCapacity(old.inventory)).toBe(15);expect(inventoryCapacity(next.inventory)).toBe(16);
 expect(next.inventory.level).toBe(2);expect(next.construction?.storeHp).toBe(70);expect(next.money).toBe(0);
 expect(dailyStatement(next)).toMatchObject({construction:shelfPrice,cashChange:-shelfPrice,profit:0});
 expect(build(next,{kind:'buyShelf'}).run).toBe(next);
 const cap={...old,inventory:{...old.inventory,shelfSlots:maxShelfSlots}};
 expect(build(cap,{kind:'buyShelf'}).run).toBe(cap);
 const dusk={...old,phase:'dusk' as const};expect(build(dusk,{kind:'buyShelf'}).run).toBe(dusk);
 const midnight={...next,phase:'midnight' as const,trading:{...next.trading,closed:true,cart:[]}};
 const day2=advanceRun(midnight);expect(day2.day).toBe(2);expect(inventoryCapacity(day2.inventory)).toBe(16);expect(day2.construction?.upgrades).toBe(0);
});
test('extra shelf immediately permits eleventh product, without adding shelf as inventory',()=>{
 let run={...newGame(undefined,42).run,money:1000};
 for(const p of products.slice(0,10))run={...run,inventory:addStock(run.inventory,p.id,1)!};
 const id=products[10]!.id;expect(selectionPlan(run,id).warning).toBe('貨架格不足');
 run=build(run,{kind:'buyShelf'}).run;expect(run.inventory.items).toHaveLength(10);
 const selected=editPurchaseCart(run,id,1);expect(previewPurchase(selected).run.inventory.items).toHaveLength(11);
});
test('store category buys individual shelf, updates capacity, persists and shows vouchers',async({page})=>{
 await page.goto('/');await button(page,'開始新遊戲').click();
 await expect(page.getByTestId('money')).toHaveText('物資券 300');
 await expect(page.getByRole('button',{name:/升級商店/})).toHaveCount(0);
 await page.getByRole('group',{name:'商品分類',exact:true}).getByRole('button',{name:'商店',exact:true}).click();
 await expect(page.getByTestId('shelf-offer')).toBeVisible();await expect(page.getByTestId('offer-water')).toHaveCount(0);
 await expect(page.getByTestId('shelf-price')).toHaveText('物資券 36');
 await button(page,'貨架 加入1件').click();await confirmOrder(page);await openMorningSettings(page);await expect(page.getByTestId('warehouse-capacity')).toHaveText('0 / 11 種');await closeMorningSettings(page);
 await button(page,'貨架 加入1件').click();await confirmOrder(page);await openMorningSettings(page);await expect(page.getByTestId('warehouse-capacity')).toHaveText('0 / 12 種');await closeMorningSettings(page);
 await expect(page.getByTestId('money')).toHaveText('物資券 228');
 const after=await save(page);expect(after.run.inventory).toEqual({level:1,items:[],shelfSlots:12});expect(after.run.construction.storeHp).toBe(100);
 await page.reload();await button(page,'繼續遊戲').click();expect(await save(page)).toEqual(after);
 await openMorningSettings(page);await expect(page.getByTestId('warehouse-capacity')).toHaveText('0 / 12 種');await closeMorningSettings(page);
});
test('poor shelf purchase warns, exact payment accepted, legacy shelf capacity preserved',async({page})=>{
 const initial=newGame(undefined,42);const old={...initial,run:{...initial.run,money:35,inventory:{level:2,items:[]}}};
 await fixture(page,old);await page.getByRole('group',{name:'商品分類',exact:true}).getByRole('button',{name:'商店',exact:true}).click();
 await openMorningSettings(page);await expect(page.getByTestId('warehouse-capacity')).toHaveText('0 / 15 種');await closeMorningSettings(page);
 const before=await save(page);await button(page,'貨架 加入1件').click();const selected=await save(page);expect(selected.run.purchaseCart).toEqual([{productId:'shop-shelf',quantity:1}]);expect(selected.run.money).toBe(before.run.money);expect(selected.run.inventory).toEqual(before.run.inventory);await confirmOrder(page);
 await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last()).toBeVisible();expect(await save(page)).toEqual(selected);
 await fixture(page,{...old,run:{...old.run,money:shelfPrice}});await page.getByRole('group',{name:'商品分類',exact:true}).getByRole('button',{name:'商店',exact:true}).click();await button(page,'貨架 加入1件').click();await confirmOrder(page);
 await openMorningSettings(page);await expect(page.getByTestId('warehouse-capacity')).toHaveText('0 / 16 種');await closeMorningSettings(page);await expect(page.getByTestId('money')).toHaveText('物資券 0');
});
