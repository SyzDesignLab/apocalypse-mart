import {confirmOrder,removeLine} from './terminalHelpers';
import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {buyPaperBags,paperBagId,bagValue} from '../../src/domain/bags';
import {changeCart,packItem,settle,subtotal,currentOrder,directMode,withBagOrders,canOfferPartial,readyToDeliver,negotiationAccepted} from '../../src/domain/checkout';
import {dailyStatement} from '../../src/domain/economy';
import {products} from '../../src/data/products';
import {dragTo,deliver} from './counterHelpers';
const key='apocalypse-mart:save';
const button=(page:Page,n:string)=>page.getByRole('button',{name:n,exact:true});
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
async function resume(page:Page){await page.reload();await button(page,'繼續遊戲').click();}
async function fixture(page:Page,value:unknown){await page.goto('/');await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value});await resume(page);}
function next(run:Run){return advanceRun({...run,phase:'midnight',trading:{...run.trading,closed:true,cart:[]}});}
function third(seed:number){const game=newGame(undefined,seed);return {...game,run:next(next(game.run))};}
function bagFixture(kind:'with'|'only'){
 for(let seed=0;seed<300;seed++){
  const game=third(seed);if(game.run.trading.bagOrders?.[0]!==kind)continue;
  const order=currentOrder(game.run.trading)!;
  if(kind==='with'&&(order.needs.length!==2||order.needs[0]?.kind!=='product'||!products.some(p=>p.id===order.needs[0]?.value)))continue;
  const product=kind==='with'?products.find(p=>p.id===order.needs[0]?.value):undefined;
  const run=buyPaperBags(game.run).run;
  if(product&&run.trading.prices[product.id]!+1>order.budget)continue;
  return {game:{...game,run:{...advanceRun(run),inventory:{level:1,items:product?[{productId:product.id,quantity:1,totalCost:product.baseCost}]:[]}}},product,order};
 }
 throw Error('no fixture seed');
}
test('paper bag supply uses exact vouchers and no shelf, amortized integer cost reconciles',()=>{
 const start=newGame(undefined,42).run;const poor={...start,money:9};expect(buyPaperBags(poor).run).toBe(poor);
 const exact={...start,money:10};const bought=buyPaperBags(exact).run;
 expect(bought.money).toBe(0);expect(bought.bagStock).toEqual({quantity:200,purchased:10});expect(bought.inventory).toEqual(start.inventory);
 expect(dailyStatement(bought)).toMatchObject({bagPurchased:10,cashChange:-10,profit:0,openingCash:10});
 expect(buyPaperBags(advanceRun(bought)).run).toEqual(advanceRun(bought));
 expect(Array.from({length:200},(_,i)=>bagValue(200-i)-bagValue(199-i)).reduce((a,b)=>a+b,0)).toBe(10);
 const tomorrow=next(bought);expect(tomorrow.bagStock).toEqual({quantity:200,purchased:0});expect(tomorrow.economy.history[0]?.bagPurchased).toBe(10);
});
test('seeded paper bag requests are stable and legacy days unchanged',()=>{
 const s=third(42);expect(withBagOrders(s.run.trading,42,3)).toEqual(s.run.trading);
 const first=newGame(undefined,42);expect(first.run.trading.bagModel).toBe(3);expect(first.run.trading.bagOrders?.[0]).toBeNull();
 expect(bagFixture('only').order.needs).toEqual([{kind:'product',value:paperBagId}]);expect(bagFixture('with').order.needs.some(n=>n.value===paperBagId)).toBe(true);
});
test('packing is transactional, cancellation returns items, unsolicited bag free',()=>{
 const initial=advanceRun(buyPaperBags(newGame(undefined,42).run).run);
 const base={...initial,inventory:{level:1,items:[{productId:'water',quantity:1,totalCost:10}]}};
 const selected=changeCart(changeCart(base,'water',true),paperBagId,true);
 expect(subtotal(selected.trading)).toBe(16);expect(readyToDeliver(selected.trading)).toBe(false);
 expect(settle(selected,'exact').run).toBe(selected);expect(selected.bagStock?.quantity).toBe(200);
 const packed=packItem(selected,0);expect(readyToDeliver(packed.trading)).toBe(true);
 expect(changeCart(packed,paperBagId,false).trading.packed).toBeUndefined();expect(changeCart(packed,paperBagId,false).bagStock).toEqual(base.bagStock);
 const sold=settle(packed,directMode(packed.trading));expect(sold.receipt).toMatchObject({mode:'exact',items:['water',paperBagId],subtotal:16,cost:10});expect(sold.run.bagStock?.quantity).toBe(199);
});
test('shop MAX and minus remain unpaid, paper bag pack costs ten and persists',async({page})=>{
 await fixture(page,newGame(undefined,42));const water=page.getByTestId('offer-water'),before=await save(page);
 const image=await water.locator('.shop-art').boundingBox();expect(Math.abs(image!.width-image!.height)).toBeLessThan(2);
 await button(page,'瓶裝水 MAX').click();await expect(water.getByTestId('remaining')).toHaveText('0');await button(page,'瓶裝水 減少1件').click();await expect(water.getByTestId('remaining')).toHaveText('1');
 expect((await save(page)).run.money).toBe(before.run.money);expect((await save(page)).run.inventory).toEqual(before.run.inventory);
 await page.getByRole('group',{name:'商品分類',exact:true}).getByRole('button',{name:'商店',exact:true}).click();await removeLine(page,'water');await button(page,'紙袋補充包 加入1件').click();await confirmOrder(page);await expect(page.getByTestId('bag-stock')).toHaveText('目前持有 200 個');
 const after=await save(page);expect(after.run.money).toBe(290);expect(after.run.inventory).toEqual(before.run.inventory);expect(after.run.bagStock).toEqual({quantity:200,purchased:10});await resume(page);expect(await save(page)).toEqual(after);
});
test('paper bag order packs on drag and reload, then delivers and charges once',async({page})=>{
 const f=bagFixture('with');await page.setViewportSize({width:390,height:844});await fixture(page,f.game);
 await expect(page.getByTestId('order-dialogue')).toContainText('紙袋');await page.getByTestId('shelf-'+f.product!.id).click();await button(page,'放置紙袋').click();
 const before=await save(page);expect(before.run.bagStock.quantity).toBe(200);await expect(page.getByTestId('cart-total')).toHaveText('預算 '+currentOrder(f.game.run.trading)!.budget+'｜合計 '+(f.game.run.trading.prices[f.product!.id]!+1));
 await expect(page.getByTestId('bag-contents')).toHaveCount(0);
 await dragTo(page,page.getByTestId('counter-item-0'),page.getByTestId('bag-drop'));await expect(page.getByTestId('bag-drop')).toContainText('1 件');await expect(page.getByTestId('bag-contents')).toHaveCount(0);await page.getByTestId('bag-drop').click();await expect(page.getByTestId('bag-contents')).toBeVisible();await page.getByTestId('bag-drop').click();const packed=await save(page);expect(packed.run.trading.packed).toEqual([0]);await resume(page);expect(await save(page)).toEqual(packed);
 await dragTo(page,page.getByTestId('bag-drop'),page.getByTestId('customer-scene').locator('.customer-portrait'));const paid=await save(page);
 expect(paid.run.bagStock.quantity).toBe(199);expect(paid.run.money).toBe(before.run.money+f.game.run.trading.prices[f.product!.id]!+3);expect(paid.run.trading.receipts[0].mode).toBe('exact');expect(paid.run.trading.packed).toBeUndefined();await resume(page);expect(await save(page)).toEqual(paid);
});
test('bag-only customer receives empty bag, touch delivery and portrait ratio',async({browser,baseURL})=>{
 const f=bagFixture('only');const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},baseURL});
 try{
 const page=await context.newPage();await fixture(page,f.game);await expect(page.getByTestId('order-dialogue')).toContainText('我只想買一個紙袋');
 // The fixed 9:16 viewport includes shell padding/footer; the store occupies its remaining space.
 const frame=(await page.getByTestId('game-viewport').boundingBox())!,screen=(await page.getByTestId('day-screen').boundingBox())!;
 expect(Math.abs(frame.height-frame.width*16/9)).toBeLessThan(2);
 expect(screen.width).toBeGreaterThan(0);expect(screen.height).toBeGreaterThan(0);
 expect(screen.x).toBeGreaterThanOrEqual(frame.x);expect(screen.y).toBeGreaterThanOrEqual(frame.y);
 expect(screen.x+screen.width).toBeLessThanOrEqual(frame.x+frame.width+1);expect(screen.y+screen.height).toBeLessThanOrEqual(frame.y+frame.height+1);
 expect(await page.locator('.game-shell').evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
 await button(page,'放置紙袋').tap();await expect(page.getByTestId('cart-total')).toHaveText('預算 1｜合計 1');
 await page.getByTestId('bag-drop').scrollIntoViewIfNeeded();await page.getByTestId('customer-scene').locator('.customer-portrait').scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('.customer-portrait')!).transform==='none'||getComputedStyle(document.querySelector('.customer-portrait')!).transform==='matrix(1, 0, 0, 1, 0, 0)');
 const a=(await page.getByTestId('bag-drop').boundingBox())!,b=(await page.getByTestId('customer-scene').locator('.customer-portrait').boundingBox())!;
 const x=a.x+a.width/2,y=a.y+a.height/2,tx=b.x+b.width/2,ty=b.y+b.height/2;
 const cdp=await context.newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(tx-x)*i/8,y:y+(ty-y)*i/8}]});
 await expect(page.getByTestId('checkout-ghost')).toBeVisible();await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await expect(page.getByTestId('customer-response')).toBeVisible();const after=await save(page);expect(after.run.money).toBe(f.game.run.money+3);expect(after.run.bagStock.quantity).toBe(199);expect(after.run.trading.receipts[0].items).toEqual([paperBagId]);await resume(page);expect(await save(page)).toEqual(after);
 }finally{await context.close();}
});
test('partial dialogue appears before delivery; acceptance is not checkout',async({page})=>{
 let found:ReturnType<typeof newGame>|undefined;let id='';
 for(let seed=0;seed<300&&!found;seed++){
 const g=newGame(undefined,seed);const index=g.run.trading.orderIds.findIndex((_,i)=>!g.run.trading.bagOrders?.[i]&&currentOrder({...g.run.trading,index:i})?.needs.length===2);
 if(index<0)continue;const order=currentOrder({...g.run.trading,index})!;
 const p=products.find(p=>order.needs.some(n=>n.kind==='product'?n.value===p.id:n.kind==='category'?n.value===p.category:n.value===p.purpose)&&p.baseSale<=order.budget);
 if(!p)continue;
 let run=advanceRun(g.run);for(let i=0;i<index;i++)run=settle(run,'reject').run;
 const inv={level:1,items:[{productId:p.id,quantity:1,totalCost:p.baseCost}]};const candidate=changeCart({...run,inventory:inv},p.id,true);
 if(!canOfferPartial(candidate)||!negotiationAccepted(candidate))continue;found={...g,run:{...run,inventory:inv}};id=p.id;
 }
 if(!found)throw Error('no partial fixture');
 await fixture(page,found);await page.getByTestId('shelf-'+id).click();const before=await save(page);await expect(page.getByTestId('partial-reply')).toBeEnabled();
 await page.getByTestId('partial-reply').click();const agreed=await save(page);expect(agreed.run.money).toBe(before.run.money);expect(agreed.run.inventory).toEqual(before.run.inventory);expect(agreed.run.trading.negotiation.mode).toBe('partial');await resume(page);expect(await save(page)).toEqual(agreed);await expect(page.getByTestId('partial-reply')).toHaveCount(0);await deliver(page);expect((await save(page)).run.trading.receipts.at(-1).mode).toBe('partial');
});
test('invalid packed indices and paper bag count are rejected without overwrite',async({page})=>{
 const f=bagFixture('with');const run=changeCart(changeCart(f.game.run,f.product!.id,true),paperBagId,true);
 for(const bad of [{...run,trading:{...run.trading,packed:[99]}},{...run,bagStock:{quantity:-1,purchased:10}}]){
 await page.goto('/');await page.evaluate(({key,bad,permanent})=>localStorage.setItem(key,JSON.stringify({version:12,permanent,run:bad})),{key,bad,permanent:f.game.permanent});await page.reload();await expect(button(page,'繼續遊戲')).toBeDisabled();expect((await save(page)).run).toEqual(bad);
 }
});
