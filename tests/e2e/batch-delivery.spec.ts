import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun} from '../../src/domain/session';
import {changeCart,currentOrder,settle,deliverGoods,negotiationAccepted,canOfferPartial,negotiate} from '../../src/domain/checkout';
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
 await dragTo(page,b,customer);const paid=await saved(page);expect(paid.run.trading.receipts.at(-1)).toMatchObject({mode:'exact',items:['water','water'],cost:20});expect(paid.run.money).toBe(before.run.money+34);expect(paid.run.inventory.items).toEqual([]);expect(paid.run.trading.handed).toBeUndefined();
 await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();expect(await saved(page)).toEqual(paid);
});
test('negotiation refusal ends transaction without taking reserved items',async({page})=>{
 for(let seed=0;seed<300;seed++){
  const g=newGame(undefined,seed);let run=advanceRun(g.run);
  const i=run.trading.orderIds.findIndex((_,j)=>!run.trading.bagOrders?.[j]&&currentOrder({...run.trading,index:j})?.needs.length===2);if(i<0)continue;
  for(let j=0;j<i;j++)run=settle(run,'reject').run;
  const need=currentOrder(run.trading)!.needs[0]!;
  const p=products.find(p=>need.kind==='product'?p.id===need.value:need.kind==='category'?p.category===need.value:p.purpose===need.value);if(!p)continue;
  run={...run,inventory:{level:1,items:[{productId:p.id,quantity:1,totalCost:p.baseCost}]}};
  const reserved=changeCart(run,p.id,true);if(!canOfferPartial(reserved)||negotiationAccepted(reserved))continue;
  await load(page,{...g,run:reserved});await page.getByTestId('partial-reply').click();const after=await saved(page);expect(after.run.trading.receipts.at(-1).mode).toBe('reject');expect(after.run.trading.cart).toEqual([]);expect(after.run.inventory).toEqual(run.inventory);expect(after.run.money).toBe(run.money);await expect(page.getByTestId('angry-dialogue')).toBeVisible();return;
 }throw Error('refusal fixture missing');
});
test('missing paper bag and partial quantity require one mixed negotiation, no substitutions',()=>{
 const g=newGame(undefined,42),base=advanceRun(g.run);
 const run={...base,trading:{...base.trading,orderIds:['water-pair'],bagOrders:['with' as const],cart:[]},inventory:{level:1,items:[{productId:'water',quantity:1,totalCost:10},{productId:'tea',quantity:1,totalCost:10}]}};
 const wrong=changeCart(run,'tea',true);expect(negotiate(wrong).run).toBe(wrong);expect(deliverGoods(wrong,'counter','tea').receipt?.mode).toBe('reject');
 let selected=changeCart(run,'water',true);expect(canOfferPartial(selected)).toBe(false);for(let seed=0;!negotiationAccepted(selected);seed++)selected={...selected,seed};
 const agreed=negotiate(selected).run;expect(agreed.trading.negotiation?.mode).toBe('mixed');expect(agreed.money).toBe(selected.money);
 const paid=deliverGoods(agreed,'counter','water');expect(paid.receipt?.mode).toBe('mixed');expect(paid.receipt?.items).toEqual(['water']);expect(paid.run.inventory.items).toEqual([run.inventory.items[1]]);expect(paid.run.money).toBe(run.money+selected.trading.prices.water!);
});

test('batch delivery from a phone touch gesture keeps separate goods together',async({browser,baseURL,browserName})=>{
 test.skip(browserName!=='chromium','CDP physical touch dispatch is Chromium only; WebKit uses separate pointer regression');
 const g=pairFixture(),context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},baseURL});
 try{
  const page=await context.newPage();await load(page,g);const shelf=page.getByTestId('shelf-water');await shelf.tap();await shelf.tap();
  const before=await saved(page),from=page.getByTestId('counter-item-1'),to=page.getByTestId('customer-scene').locator('.customer-portrait');
  await from.scrollIntoViewIfNeeded();await to.scrollIntoViewIfNeeded();await page.waitForFunction(()=>{const p=document.querySelector('.customer-portrait');return !!p&&['none','matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(p).transform);});
  const a=(await from.boundingBox())!,b=(await to.boundingBox())!,x=a.x+a.width/2,y=a.y+a.height/2,tx=b.x+b.width/2,ty=b.y+b.height/2;
  const cdp=await context.newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(tx-x)*i/8,y:y+(ty-y)*i/8}]});
  await expect(page.getByTestId('checkout-ghost').locator(':scope > span')).toHaveCount(2);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const paid=await saved(page);expect(paid.run.trading.receipts.at(-1).items).toEqual(['water','water']);expect(paid.run.money).toBe(before.run.money+34);expect(paid.run.inventory.items).toEqual([]);
 }finally{await context.close();}
});
