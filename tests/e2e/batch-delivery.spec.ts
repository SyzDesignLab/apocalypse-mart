import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun} from '../../src/domain/session';
import {changeCart,currentOrder,settle,deliverGoods,negotiationAccepted,canOfferPartial} from '../../src/domain/checkout';
import {products} from '../../src/data/products';
import {dragTo} from './counterHelpers';
const key='apocalypse-mart:save';
const saved=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
async function load(page:Page,g:unknown){await page.goto('/');await page.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify(g)),{key,g});await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();}
function pairFixture(){
 for(let seed=0;seed<300;seed++){
  const g=newGame(undefined,seed);let run=advanceRun(g.run);
  const i=run.trading.orderIds.findIndex((id,j)=>id==='water-pair'&&!run.trading.bagOrders?.[j]);if(i<0)continue;
  for(let j=0;j<i;j++)run=settle(run,'reject').run;
  return {...g,run:{...run,inventory:{level:1,items:[{productId:'water',quantity:2,totalCost:20}]}}};
 }throw Error('pair fixture missing');
}
test('batch counter drag preserves two positions, invalid drop restores cart, then commits once',async({page})=>{
 await page.setViewportSize({width:390,height:844});const g=pairFixture();await load(page,g);
 const water=page.getByTestId('shelf-water');await water.click();await water.click();const before=await saved(page);
 const a=page.getByTestId('counter-item-0'),b=page.getByTestId('counter-item-1'),customer=page.getByTestId('customer-scene').locator('.customer-portrait');
 const ar=(await a.boundingBox())!,br=(await b.boundingBox())!;
 await page.mouse.move(ar.x+ar.width/2,ar.y+ar.height/2);await page.mouse.down();await page.mouse.move(ar.x+ar.width/2,ar.y-35,{steps:6});
 const ghost=page.getByTestId('checkout-ghost');await expect(ghost.locator(':scope > span')).toHaveCount(2);
 const ga=(await ghost.locator(':scope > span').first().boundingBox())!,gb=(await ghost.locator(':scope > span').last().boundingBox())!;
 expect(Math.abs(gb.x-ga.x-(br.x-ar.x))).toBeLessThan(2);expect(Math.abs(gb.y-ga.y-(br.y-ar.y))).toBeLessThan(2);
 await page.mouse.move(1,1);await page.mouse.up();await expect(ghost).toHaveCount(0);expect(await saved(page)).toEqual(before);await expect(a).toBeVisible();await expect(b).toBeVisible();
 await dragTo(page,b,customer);const paid=await saved(page);expect(paid.run.trading.receipts.at(-1)).toMatchObject({mode:'exact',items:['water','water'],cost:20});expect(paid.run.money).toBe(before.run.money+32);expect(paid.run.inventory.items).toEqual([]);expect(paid.run.trading.handed).toBeUndefined();
 await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();expect(await saved(page)).toEqual(paid);
});
test('negotiation refusal ends transaction without taking reserved items',async({page})=>{
 for(let seed=0;seed<300;seed++){
  const g=newGame(undefined,seed);let run=advanceRun(g.run);
  const i=run.trading.orderIds.findIndex((_,j)=>!run.trading.bagOrders?.[j]&&currentOrder({...run.trading,index:j})?.needs.length===2);if(i<0)continue;
  for(let j=0;j<i;j++)run=settle(run,'reject').run;
  if(negotiationAccepted(run))continue;
  const need=currentOrder(run.trading)!.needs[0]!;
  const p=products.find(p=>need.kind==='product'?p.id===need.value:need.kind==='category'?p.category===need.value:p.purpose===need.value);if(!p)continue;
  run={...run,inventory:{level:1,items:[{productId:p.id,quantity:1,totalCost:p.baseCost}]}};
  const reserved=changeCart(run,p.id,true);if(!canOfferPartial(reserved.trading))continue;
  await load(page,{...g,run:reserved});await page.getByTestId('partial-reply').click();const after=await saved(page);expect(after.run.trading.receipts.at(-1).mode).toBe('reject');expect(after.run.trading.cart).toEqual([]);expect(after.run.inventory).toEqual(run.inventory);expect(after.run.money).toBe(run.money);await expect(page.getByTestId('angry-dialogue')).toBeVisible();return;
 }throw Error('refusal fixture missing');
});
test('missing paper bag and substitution can negotiate one mixed partial transaction',()=>{
 const g=newGame(undefined,42),base=advanceRun(g.run);
 const run={...base,trading:{...base.trading,orderIds:['water'],bagOrders:['with' as const],cart:[]},inventory:{level:1,items:[{productId:'tea',quantity:1,totalCost:10}]}};
 const selected=changeCart(run,'tea',true);expect(canOfferPartial(selected.trading)).toBe(true);expect(deliverGoods(selected,'counter','tea').run).toBe(selected);
 const paid=deliverGoods(selected,'counter','tea','partial');expect(paid.receipt?.mode).toBe('partial');expect(paid.receipt?.items).toEqual(['tea']);expect(paid.run.inventory.items).toEqual([]);expect(paid.run.money).toBe(run.money+selected.trading.prices.tea!);
});
