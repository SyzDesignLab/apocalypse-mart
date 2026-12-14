import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {buyPaperBags,paperBagId} from '../../src/domain/bags';
import {withBagOrders,currentOrder,changeCart,packItem,deliverGoods,cashPenalty} from '../../src/domain/checkout';
import {products} from '../../src/data/products';
import {dailyStatement} from '../../src/domain/economy';
import {dragTo} from './counterHelpers';
const key='apocalypse-mart:save';
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
function fixture(kind:'with'|'separate'|'only'){
 for(let seed=0;seed<500;seed++){
  const g=newGame(undefined,seed);let run=buyPaperBags(g.run).run;
  run=advanceRun({...run,phase:'midnight',trading:{...run.trading,closed:true,cart:[]}} as Run);
  if(run.trading.bagOrders?.[0]!==kind)continue;
  const o=currentOrder(run.trading)!;const p=products.find(p=>o.needs[0]?.kind==='product'&&p.id===o.needs[0].value);
  if(kind!=='only'&&(!p||o.needs.length!==2||run.trading.prices[p.id]!+1>o.budget))continue;
  return {game:{...g,run:{...advanceRun(run),inventory:{level:1,items:p?[{productId:p.id,quantity:1,totalCost:p.baseCost}]:[]}}},p};
 }throw Error('fixture not found');
}
async function load(page:Page,value:unknown){await page.goto('/');await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value});await page.reload();await button(page,'繼續遊戲').click();}
test('packed bag order rejects bare goods or empty bag with missing-item compensation, without charging twice',()=>{
 const {game,p}=fixture('with');const run=game.run;
 for(const id of [p!.id,paperBagId]){const blocked=deliverGoods(run,'shelf',id);expect(blocked.run).toBe(run);const bad=deliverGoods(changeCart(run,id,true),'counter',id);expect(bad.receipt?.mode).toBe('bagPenalty');expect(bad.receipt?.rating).toBe('不滿意');const fine=id===paperBagId?p!.baseCost:1;expect(cashPenalty(bad.receipt!)).toBe(fine);expect(bad.run.money).toBe(run.money-fine);expect(dailyStatement(bad.run).penalty).toBe(fine);expect(bad.run.inventory.items).toHaveLength(0);expect(bad.run.bagStock?.quantity).toBe(199);expect(bad.receipt?.compensated).toEqual([id===paperBagId?p!.id:paperBagId]);}
 let packed=changeCart(changeCart(run,paperBagId,true),p!.id,true);packed=packItem(packed,1);const good=deliverGoods(packed,'counter',paperBagId);expect(good.receipt?.mode).toBe('exact');expect(good.run.money).toBe(run.money+run.trading.prices[p!.id]!+1);expect(good.run.bagStock?.quantity).toBe(199);
});
test('separate bag order delivers both on either counter item and rejects packed bag',()=>{
 const {game,p}=fixture('separate');const run=game.run;
 for(const [a,b] of [[p!.id,paperBagId],[paperBagId,p!.id]] as const){const first=changeCart(run,a,true);expect(first.money).toBe(run.money);const both=changeCart(first,b,true);const paid=deliverGoods(both,'counter',a);expect(paid.receipt?.mode).toBe('exact');expect(paid.receipt?.items).toEqual([a,b]);expect(paid.run.money).toBe(run.money+run.trading.prices[p!.id]!+1);expect(paid.run.trading.handed).toBeUndefined();}
 let packed=changeCart(changeCart(run,paperBagId,true),p!.id,true);packed=packItem(packed,1);const bad=deliverGoods(packed,'counter',paperBagId);expect(bad.receipt?.mode).toBe('bagPenalty');expect(bad.run.money).toBe(run.money-1);
});
test('model 3 scheduling is stable, with three packed and separate dialogue variants',()=>{
 const {game}=fixture('with');const t=game.run.trading;expect(withBagOrders(t,game.run.seed,3)).toEqual(t);
 for(const kind of ['with','separate'] as const){const variants=new Set<string>();for(let day=2;day<=4;day++){const order=currentOrder({...t,day,index:0,bagOrders:[kind]})!;variants.add(order.dialogue);}expect(variants.size).toBe(3);}
});
test('quantity slider changes cart, warns on overspend and leaves vouchers unchanged',async({page})=>{
 const g=newGame(undefined,42);await load(page,{...g,run:{...g.run,money:1}});await button(page,'瓶裝水 加入1件').click();await expect(page.getByTestId('floating-warning').last()).toHaveText('物資券不足');
 await button(page,'瓶裝水 調整數量').click();const slider=page.getByRole('slider',{name:'商品數量'});await slider.focus();await page.keyboard.press('End');await button(page,'確認數量').click();let s=await save(page);expect(s.run.purchaseCart[0].quantity).toBe(s.run.supplier.offers[0].remaining);expect(s.run.money).toBe(1);
 await button(page,'瓶裝水 調整數量').click();await slider.focus();await page.keyboard.press('Home');await button(page,'確認數量').click();s=await save(page);expect(s.run.purchaseCart).toEqual([]);expect(s.run.money).toBe(1);
});
test('long three-column terminal and receipt stay bounded at mobile sizes',async({page})=>{
 const g=newGame(undefined,42);const cart=g.run.supplier.offers.slice(0,10).map(o=>({productId:o.productId,quantity:1}));
 await page.setViewportSize({width:390,height:844});await load(page,{...g,run:{...g.run,money:1000,purchaseCart:cart}});
 const grid=page.locator('.terminal-grid'),lines=page.locator('.terminal-lines');
 for(const width of [480,390,320]){await page.setViewportSize({width,height:844});expect(await grid.evaluate(el=>{const r=el.getBoundingClientRect();return [...el.children].every(c=>c.getBoundingClientRect().bottom<=r.bottom+1);})).toBe(true);if(width<=390)expect(await lines.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);if(width<=390)expect(await page.locator('.terminal-products').evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)).toBe(1);}
 await button(page,'確認訂購').click();const receipt=page.getByRole('dialog',{name:'進貨清單'});await expect(receipt).toHaveClass(/unboxing/);await expect(receipt.locator('.unbox-stage')).toBeVisible();await expect(receipt.locator('.receipt-paper')).toBeHidden();
 await expect(receipt).not.toHaveClass(/unboxing/);await expect(receipt.locator('.unbox-stage')).toBeHidden();await expect(receipt.getByTestId('receipt-lines')).toBeVisible();await expect(button(page,'繼續購物')).toBeVisible();expect(await receipt.evaluate(el=>el.getBoundingClientRect().height<=innerHeight*.85+2)).toBe(true);await button(page,'繼續購物').click();
});
test('paper bag and shelf drags do not collect; legacy handed reserve restores and separate order settles once',async({page})=>{
 const {game,p}=fixture('separate');await load(page,game);const customer=page.getByTestId('customer-scene').locator('.customer-portrait');
 await dragTo(page,button(page,'放置紙袋'),customer);expect(await save(page)).toEqual(game);await button(page,'放置紙袋').click();const first=await save(page);expect(first.run.trading.cart).toEqual([paperBagId]);expect(first.run.money).toBe(game.run.money);
 const legacy={...first,run:{...first.run,trading:{...first.run.trading,handed:[0]}}};await load(page,legacy);const restored=await save(page);expect(restored).toEqual(first);await expect(page.getByTestId('bag-drop')).toBeVisible();
 await dragTo(page,page.getByTestId('shelf-'+p!.id),customer);expect(await save(page)).toEqual(first);await page.getByTestId('shelf-'+p!.id).click();await dragTo(page,page.getByTestId('bag-drop'),customer);const after=await save(page);expect(after.run.trading.receipts[0].mode).toBe('exact');expect(after.run.money).toBe(game.run.money+game.run.trading.prices[p!.id]!+1);await page.reload();await button(page,'繼續遊戲').click();expect(await save(page)).toEqual(after);
});
test('bare wrong delivery persists as an angry bag penalty',async({page})=>{
 const {game,p}=fixture('with');await load(page,game);await page.getByTestId('shelf-'+p!.id).click();await dragTo(page,page.getByTestId('counter-item-0'),page.getByTestId('customer-scene').locator('.customer-portrait'));await expect(page.getByTestId('angry-dialogue')).toContainText('紙袋');const after=await save(page);expect(after.run.money).toBe(game.run.money-1);await page.reload();await button(page,'繼續遊戲').click();expect(await save(page)).toEqual(after);
});
