import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun} from '../../src/domain/session';
import {buyPaperBags,paperBagId} from '../../src/domain/bags';
import {changeCart,packItem} from '../../src/domain/checkout';
import {products} from '../../src/data/products';
const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const saved=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
async function load(page:Page,value:unknown){await page.goto('/');await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value});await page.reload();await button(page,'繼續遊戲').click();}
test('radio group centered and scrollbar hidden without disabling quantity slider',async({page})=>{
 await page.setViewportSize({width:390,height:844});await load(page,newGame(undefined,42));
 const b=button(page,'市場消息'),group=b.locator('.market-button-content');const r=(await b.boundingBox())!,g=(await group.boundingBox())!;
 expect(Math.abs(r.x+r.width/2-g.x-g.width/2)).toBeLessThan(3);expect(Math.abs(r.y+r.height/2-g.y-g.height/2)).toBeLessThan(3);
 await expect(page.locator('.terminal-products')).toHaveCSS('scrollbar-width','none');await expect(page.locator('.terminal-categories')).toHaveCSS('scrollbar-width','none');await expect(page.locator('.terminal-lines')).toHaveCSS('scrollbar-width','none');
 await button(page,'市場消息').click();await expect(page.getByRole('dialog',{name:'市場消息'})).toBeVisible();await button(page,'關閉').click();
 await button(page,'瓶裝水 加入1件').click();await button(page,'瓶裝水 調整數量').click();await expect(page.getByRole('slider',{name:'商品數量'})).toBeVisible();await button(page,'取消數量調整').click();
});
test('bag popup keeps two slots in one row and scrolling does not remove goods',async({page})=>{
 await page.setViewportSize({width:390,height:844});const game=newGame(undefined,42);
 let run=advanceRun(buyPaperBags(game.run).run);const items=products.slice(0,3);
 run={...run,inventory:{level:1,items:items.map(p=>({productId:p.id,quantity:1,totalCost:p.baseCost}))}};
 run=changeCart(run,paperBagId,true);for(const p of items)run=packItem(changeCart(run,p.id,true),run.trading.cart.length);
 await load(page,{...game,run});await page.getByTestId('bag-drop').click();const popup=page.getByTestId('bag-contents'),list=popup.getByTestId('bag-items');await expect(list.locator(':scope > span')).toHaveCount(3);
 await expect(list).toHaveCSS('scrollbar-width','none');await expect(list).toHaveCSS('flex-wrap','nowrap');
 const before=await saved(page),box=(await list.boundingBox())!,first=(await list.locator(':scope > span').first().boundingBox())!,third=(await list.locator(':scope > span').last().boundingBox())!;
 expect(Math.abs(first.y-third.y)).toBeLessThan(2);expect(third.x+third.width).toBeGreaterThan(box.x+box.width);
 expect(await list.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
 await page.mouse.move(box.x+box.width-10,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+5,box.y+box.height/2,{steps:10});await page.mouse.up();
 expect(await list.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);expect(await saved(page)).toEqual(before);
 await expect(popup.getByText('紙袋內容物',{exact:true})).toBeVisible();await expect(button(page,'退回紙袋')).toBeVisible();
 await list.getByRole('button',{name:'取出 '+items[2]!.name}).click();expect((await saved(page)).run.trading.packed).toHaveLength(2);expect((await saved(page)).run.money).toBe(before.run.money);expect((await saved(page)).run.inventory).toEqual(before.run.inventory);
 await button(page,'退回紙袋').click();await expect(popup).toHaveCount(0);expect((await saved(page)).run.bagStock).toEqual(before.run.bagStock);
});
test('receipt voucher safety margin and native scroll on short mobile viewport',async({page})=>{
 await page.setViewportSize({width:390,height:520});const g=newGame(undefined,42);const purchaseCart=g.run.supplier.offers.slice(0,10).map(o=>({productId:o.productId,quantity:1}));
 await load(page,{...g,run:{...g.run,money:1000,purchaseCart}});await button(page,'確認訂購').click();const receipt=page.getByRole('dialog',{name:'進貨清單'});await expect(receipt).not.toHaveClass(/unboxing/);
 const list=receipt.getByTestId('receipt-lines');await expect(list).toBeVisible();await expect(list).toHaveCSS('scrollbar-width','none');
 // Measure the final receipt rather than intermediate scale/translate frames.
 await receipt.locator('.receipt-paper').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished));});
 expect(await list.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
 const footer=(await button(page,'繼續購物').boundingBox())!;
 expect(await list.evaluate(el=>{const r=el.getBoundingClientRect();return [...el.querySelectorAll('.voucher-amount')].every(v=>(r.right-v.getBoundingClientRect().right)/(Number(document.documentElement.style.getPropertyValue('--game-scale'))||1)>=10);})).toBe(true);
 const before=await saved(page);await list.evaluate(el=>{el.scrollTop=el.scrollHeight;});expect(await list.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
 const end=(await button(page,'繼續購物').boundingBox())!;expect(Math.abs(end.y-footer.y)).toBeLessThan(2);expect(await saved(page)).toEqual(before);
 await button(page,'繼續購物').click();
});
