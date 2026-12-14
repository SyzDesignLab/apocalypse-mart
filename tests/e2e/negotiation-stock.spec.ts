import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {paperBagId} from '../../src/domain/bags';
import {changeCart,packItem,negotiate,negotiationMode,negotiationAccepted,deliverGoods,canFulfillOrder,currentOrder,settle} from '../../src/domain/checkout';
import {processingConfig as c} from '../../src/data/processing';
import {dragTo,deliver} from './counterHelpers';
const key='apocalypse-mart:save';
const item=(productId:string,quantity:number)=>({productId,quantity,totalCost:quantity*10});
function sample(id:string,quantity:number,bags:number,requirement:'with'|'separate'|null='with'):Run{
 const run=advanceRun(newGame(undefined,42).run);
 return {...run,inventory:{level:1,items:quantity?[item('water',quantity)]:[]},bagStock:{quantity:bags,purchased:bags?10:0},trading:{...run.trading,orderIds:[id],bagOrders:[requirement],cart:[]}};
}
const take=(run:Run,...ids:string[])=>ids.reduce((r,id)=>changeCart(r,id,true),run);
function blocked(run:Run){expect(negotiationMode(run)).toBeNull();expect(negotiate(run).run).toBe(run);expect(negotiate(run).receipt).toBeUndefined();}
test('stock-backed negotiation rejects all unfinished or incorrectly packed operations',()=>{
 const full=sample('water-pair',2,1);
 blocked(full);blocked(take(full,'water'));blocked(take(full,'water','water'));blocked(take(full,paperBagId));
 const loose=take(full,'water','water',paperBagId);blocked(loose);blocked(packItem(loose,0));blocked(take(full,'water',paperBagId));
 const packed=packItem(packItem(loose,0),1);blocked(packed);expect(canFulfillOrder(packed)).toBe(true);expect(deliverGoods(packed,'counter',paperBagId).receipt?.mode).toBe('exact');
 const separate=take(sample('water-pair',2,1,'separate'),'water','water',paperBagId);blocked(packItem(separate,0));expect(deliverGoods(separate,'counter',paperBagId).receipt?.mode).toBe('exact');
});
test('stock-backed negotiation only offers actual independent shortages',()=>{
 const short=sample('water-pair',1,1);blocked(short);blocked(take(short,'water'));const loose=take(short,'water',paperBagId);blocked(loose);
 const partial=packItem(loose,0);expect(negotiationMode(partial)).toBe('partial');expect(canFulfillOrder(partial)).toBe(false);
 const noBag=sample('water-pair',2,0);blocked(take(noBag,'water'));const pkg=take(noBag,'water','water');expect(negotiationMode(pkg)).toBe('package');
 const mixed=take(sample('water-pair',1,0),'water');expect(negotiationMode(mixed)).toBe('mixed');
 const empty=sample('water-pair',0,0);blocked(empty);
 const separate=take(sample('water-pair',1,1,'separate'),'water',paperBagId);expect(negotiationMode(separate)).toBe('partial');blocked(packItem(separate,0));
 for(const candidate of [partial,pkg,mixed,separate]){
  let accepted=candidate;for(let seed=0;!negotiationAccepted(accepted);seed++){if(seed>1000)throw Error('no seed');accepted={...candidate,seed};}
  const result=negotiate(accepted);expect(result.run.trading.negotiation?.mode).toBe(negotiationMode(candidate));expect(result.run.money).toBe(candidate.money);expect(result.run.inventory).toEqual(candidate.inventory);expect(result.run.bagStock).toEqual(candidate.bagStock);
  expect(deliverGoods(result.run,'counter',candidate.trading.cart[0]!).receipt?.mode).toBe(negotiationMode(candidate));
 }
});
test('stock-backed negotiation preserves budget, category matching and prepared inventory',()=>{
 const over=sample('water-pair',2,1);over.trading.prices={...over.trading.prices,water:25};blocked(take(over,'water',paperBagId));blocked(packItem(take(over,'water',paperBagId),0));
 const shortage={...over,inventory:{level:1,items:[item('water',1)]}};expect(negotiationMode(packItem(take(shortage,'water',paperBagId),0))).toBe('partial');
 const unaffordable={...shortage,trading:{...shortage.trading,prices:{...shortage.trading.prices,water:40}}};blocked(take(unaffordable,'water'));blocked(packItem(take(unaffordable,'water',paperBagId),0));
 const category={...sample('drink-pair',1,0,null),inventory:{level:1,items:[item('water',1),item('tea',1)]}};blocked(take(category,'water'));expect(canFulfillOrder(category)).toBe(true);
 const purpose={...sample('meal',0,0,null),inventory:{level:1,items:[item('crackers',1),item('ration',1)]}};blocked(take(purpose,'crackers'));
 const raw={...sample(c.orderId+'-pair',0,0,null),processing:{ownedSince:1,preparedCost:10,preparedCosts:[10]},inventory:{level:1,items:[item(c.ingredientId,1)]}};
 const first=take(raw,c.outputId);blocked(first);expect(canFulfillOrder(first)).toBe(true);
 const noRaw={...first,inventory:{level:1,items:[]}};expect(negotiationMode(noRaw)).toBe('partial');
});
async function load(page:Page,g:unknown){await page.goto('/');await page.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify(g)),{key,g});await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();}
function fixture(requirement:'with'|'separate',quantity:number,bags:number){
 for(let seed=0;seed<2000;seed++){
  const g=newGame(undefined,seed);let run=advanceRun(g.run);
  const i=run.trading.orderIds.findIndex((id,j)=>id==='water-pair'&&run.trading.bagOrders?.[j]===requirement);
  if(i<0)continue;for(let j=0;j<i;j++)run=settle(run,'reject').run;
  if(currentOrder(run.trading)!.budget<2*run.trading.prices.water!+1)continue;
  return {...g,run:{...run,inventory:{level:1,items:quantity?[item('water',quantity)]:[]},bagStock:{quantity:bags,purchased:bags?10:0}}};
 }throw Error('no generated pair fixture');
}
async function noProposal(page:Page){await expect(page.getByTestId('partial-reply')).toHaveCount(0);await expect(page.getByTestId('package-reply')).toHaveCount(0);}
async function pack(page:Page,index:number){await dragTo(page,page.getByTestId('counter-item-'+index),page.getByTestId('bag-drop'));}
test('stock-backed negotiation UI hides unfinished operations and wrong separate packing',async({page})=>{
 await load(page,fixture('with',2,1));await noProposal(page);await page.getByTestId('shelf-water').click();await noProposal(page);
 await page.getByTestId('shelf-water').click();await noProposal(page);await page.getByRole('button',{name:'放置紙袋'}).click();await noProposal(page);await pack(page,0);await noProposal(page);await pack(page,1);await noProposal(page);await deliver(page);await expect(page.getByTestId('customer-response')).toBeVisible();
 await load(page,fixture('separate',2,1));await page.getByTestId('shelf-water').click();await page.getByTestId('shelf-water').click();await page.getByRole('button',{name:'放置紙袋'}).click();await noProposal(page);await pack(page,0);await noProposal(page);
});
test('stock-backed negotiation UI exposes only true shortage after required operations',async({page})=>{
 await load(page,fixture('with',1,1));await page.getByTestId('shelf-water').click();await noProposal(page);await page.getByRole('button',{name:'放置紙袋'}).click();await noProposal(page);await pack(page,0);await expect(page.getByTestId('partial-reply')).toBeVisible();await expect(page.getByTestId('package-reply')).toHaveCount(0);
 await load(page,fixture('with',2,0));await page.getByTestId('shelf-water').click();await noProposal(page);await page.getByTestId('shelf-water').click();await expect(page.getByTestId('package-reply')).toHaveText('「不使用紙袋，可以嗎？」');await expect(page.getByTestId('partial-reply')).toHaveCount(0);
 await load(page,fixture('with',1,0));await page.getByTestId('shelf-water').click();await expect(page.getByTestId('partial-reply')).toContainText('包裝也改一下');await expect(page.getByTestId('package-reply')).toHaveCount(0);
});
