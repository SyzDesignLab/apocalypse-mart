import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {buyPaperBags,paperBagId} from '../../src/domain/bags';
import {changeCart,packItem,negotiate,negotiationAccepted,negotiationMode,evaluateCart,deliverGoods,cashPenalty,currentOrder,totals,type NegotiationMode} from '../../src/domain/checkout';
import {gameConfig} from '../../src/config/game';
import {dailyStatement} from '../../src/domain/economy';
import {products} from '../../src/data/products';
import {deliver,waitCustomer} from './counterHelpers';
const key='apocalypse-mart:save';
const save=(p:Page)=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
async function resume(p:Page){await p.reload();await p.getByRole('button',{name:'繼續遊戲'}).click();}
async function load(p:Page,g:unknown){await p.goto('/');await p.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify(g)),{key,g});await resume(p);}
function sample(id:string,bag:'with'|'separate'|null,cart:string[]):Run{
 const base=advanceRun(buyPaperBags(newGame(undefined,42).run).run);
 return {...base,trading:{...base.trading,orderIds:[id],bagOrders:[bag],cart},inventory:{level:1,items:[{productId:'water',quantity:2,totalCost:20},{productId:'tea',quantity:1,totalCost:10}]}};
}
function outcome(run:Run,accepted:boolean):Run{if(!negotiationMode(run))throw Error('no eligible negotiation');for(let seed=0;seed<1000;seed++){const next={...run,seed};if(negotiationAccepted(next)===accepted)return next;}throw Error('no negotiation fixture');}
test('exact sale at full 25 budget pays two extra vouchers and no random refusal',()=>{
 const original=sample('water',null,['water']);
 const run={...original,trading:{...original.trading,prices:{...original.trading.prices,water:25}}};
 expect(currentOrder(run.trading)?.budget).toBe(25);expect(evaluateCart(run.trading).mode).toBe('exact');
 for(let seed=0;seed<100;seed++){
  const before={...run,seed};const paid=deliverGoods(before,'counter','water');
  expect(paid.receipt).toMatchObject({rating:'非常滿意',subtotal:25,tip:2,cost:10,rules:2});
  expect(paid.run.money).toBe(before.money+27);expect(paid.run.inventory.items[0]?.quantity).toBe(1);expect(deliverGoods(paid.run,'counter','water').run).toBe(paid.run);
  expect(dailyStatement(paid.run)).toMatchObject({sales:25,tips:2,penalty:0,profit:17});
 }
});
test('all three negotiated combinations use one draw, fixed satisfaction and tip, no retry',()=>{
 const cases:{run:Run;mode:NegotiationMode;rating:string;tip:number}[]=[
  {run:{...sample('water','with',['water']),bagStock:{quantity:0,purchased:10}},mode:'package',rating:'滿意',tip:1},
  {run:{...sample('water-pair',null,['water']),inventory:{level:1,items:[{productId:'water',quantity:1,totalCost:10}]}},mode:'partial',rating:'普通',tip:0},
  {run:{...sample('water-pair','with',['water']),bagStock:{quantity:0,purchased:10},inventory:{level:1,items:[{productId:'water',quantity:1,totalCost:10}]}},mode:'mixed',rating:'普通',tip:0}
 ];
 for(const c of cases){
  expect(negotiationMode(c.run)).toBe(c.mode);
  const yes=outcome(c.run,true),accepted=negotiate(yes);
  expect(accepted.receipt).toBeUndefined();expect(accepted.run.trading.negotiation?.mode).toBe(c.mode);
  expect(accepted.run.money).toBe(yes.money);expect(accepted.run.inventory).toEqual(yes.inventory);
  expect(negotiate(accepted.run).run).toBe(accepted.run);expect(changeCart(accepted.run,'water',false)).toBe(accepted.run);
  const paid=deliverGoods(accepted.run,'counter','water');
  expect(paid.receipt).toMatchObject({rating:c.rating,mode:c.mode,tip:c.tip,subtotal:16,cost:10});
  expect(paid.run.money).toBe(yes.money+16+c.tip);expect(paid.run.trading.negotiation).toBeUndefined();
  const no=outcome(c.run,false),denied=negotiate(no);
  expect(denied.receipt).toMatchObject({rating:'不滿意',mode:'reject',failure:'negotiation',subtotal:0,tip:0,cost:0});
  expect(denied.run.money).toBe(no.money);expect(denied.run.inventory).toEqual(no.inventory);expect(denied.run.bagStock).toEqual(no.bagStock);expect(denied.run.trading.cart).toEqual([]);expect(negotiate(denied.run).run).toBe(denied.run);
 }
 expect(gameConfig.negotiationChance).toEqual({exact:100,package:90,partial:75,mixed:65});
 const n=10000, counts={package:0,partial:0,mixed:0};
 for(let seed=0;seed<n;seed++){const one={...cases[0]!.run,seed};const a=negotiationAccepted(one,'package'),b=negotiationAccepted(one,'partial'),c=negotiationAccepted(one,'mixed');if(a)counts.package++;if(b)counts.partial++;if(c)counts.mixed++;expect(c&&!b||b&&!a).toBe(false);}
 for(const mode of ['package','partial','mixed'] as const)expect(Math.abs(counts[mode]/n-gameConfig.negotiationChance[mode]/100)).toBeLessThan(.025);
});
test('negotiation checks strict products, packaging and budget independently',()=>{
 const wrong=sample('water','with',['tea']);expect(negotiationMode(wrong)).toBeNull();expect(deliverGoods(wrong,'counter','tea').receipt?.failure).toBe('wrong');
 const loose=sample('water','with',['water',paperBagId]);expect(negotiationMode(loose)).toBeNull();
 expect(evaluateCart(packItem(loose,0).trading).mode).toBe('exact');
 const separate=sample('water','separate',['water',paperBagId]);expect(evaluateCart(separate.trading).mode).toBe('exact');expect(negotiationMode(packItem(separate,0))).toBeNull();
 const over=sample('water-pair',null,['water','water']);over.trading.prices={...over.trading.prices,water:25};
 expect(evaluateCart(over.trading).failure).toBe('budget');expect(negotiate(over).run).toBe(over);expect(deliverGoods(over,'counter','water').run.inventory).toEqual(over.inventory);
 const reduced=changeCart(over,'water',false);expect(negotiationMode(reduced)).toBeNull();expect(negotiate(reduced).run).toBe(reduced);
 const shortage={...reduced,inventory:{level:1,items:[{productId:'water',quantity:1,totalCost:10}]}};expect(negotiationMode(shortage)).toBe('partial');const accepted=negotiate(outcome(shortage,true)).run;expect(deliverGoods(accepted,'counter','water').receipt).toMatchObject({subtotal:25,tip:0});
});
function bagFixture(kind:'only'|'with'){
 for(let seed=0;seed<1000;seed++){
  const g=newGame(undefined,seed);const bought=buyPaperBags(g.run).run;
  const morning=advanceRun({...bought,phase:'midnight',trading:{...bought.trading,closed:true,cart:[]}});
  if(morning.trading.bagOrders?.[0]!==kind)continue;
  const o=currentOrder(morning.trading)!;
  if(kind==='only')return {...g,run:advanceRun(morning)};
  const p=products.find(p=>o.needs.length===2&&o.needs[0]?.kind==='product'&&p.id===o.needs[0].value);
  if(!p||morning.trading.prices[p.id]!+1>o.budget)continue;
  const run={...advanceRun(morning),bagStock:{quantity:0,purchased:10},inventory:{level:1,items:[{productId:p.id,quantity:1,totalCost:p.baseCost}]}};
  const selected=changeCart(run,p.id,true);
  if(!negotiationAccepted(selected,'package'))continue;
  return {...g,run};
 }throw Error('no bag fixture');
}
test('tip jar sits at right counter edge and full budget bag purchase floats +2 once',async({page})=>{
 const g=bagFixture('only');await load(page,g);
 const jar=page.getByTestId('tip-jar'),scene=page.getByTestId('customer-scene');await expect(jar).toBeVisible();await expect(page.getByTestId('tip-float')).toHaveCount(0);
 const a=(await jar.boundingBox())!,b=(await scene.boundingBox())!;
 expect(a.x+a.width/2).toBeGreaterThan(b.x+b.width*.75);expect(Math.abs(a.y+a.height-(b.y+b.height))).toBeLessThan(15);
 await page.getByRole('button',{name:'放置紙袋'}).click();await expect(page.getByTestId('cart-total')).toHaveText('預算 1｜合計 1');
 const before=await save(page);await deliver(page);await expect(page.getByTestId('tip-float')).toHaveText('小費+2');
 await expect(page.getByTestId('tip-float')).toHaveCSS('color','rgb(188, 255, 148)');
 const paid=await save(page);expect(paid.run.money).toBe(before.run.money+3);expect(paid.run.trading.receipts[0]).toMatchObject({subtotal:1,tip:2,rating:'非常滿意'});
 await expect(page.getByTestId('customer-response')).not.toContainText('小費');await expect(page.getByTestId('customer-response')).not.toContainText('小費');
 await resume(page);expect(await save(page)).toEqual(paid);await expect(page.getByTestId('tip-float')).toHaveCount(0);await waitCustomer(page);expect((await save(page)).run.money).toBe(paid.run.money);
});
test('package agreement survives reload, locks goods and floats +1 only at delivery',async({page})=>{
 const g=bagFixture('with');await load(page,g);const id=g.run.inventory.items[0]!.productId;const shelf=page.getByTestId('shelf-'+id);
 await shelf.click();const before=await save(page);const question=await page.getByTestId('package-reply').innerText();await page.getByTestId('package-reply').click();const agreed=await save(page);await expect(page.getByTestId('negotiation-question')).toContainText(question);
 expect(agreed.run.trading.negotiation.mode).toBe('package');expect(agreed.run.money).toBe(before.run.money);await expect(page.getByTestId('tip-float')).toHaveCount(0);
 await resume(page);expect(await save(page)).toEqual(agreed);await expect(page.getByTestId('package-reply')).toHaveCount(0);await expect(page.getByTestId('negotiation-accepted')).toBeVisible();await expect(page.getByTestId('negotiation-question')).toContainText(question);await expect(shelf).toBeDisabled();await expect(page.getByRole('button',{name:'放置紙袋'})).toBeDisabled();
 await page.getByTestId('counter-item-0').click();expect(await save(page)).toEqual(agreed);await deliver(page);
 await expect(page.getByTestId('tip-float')).toHaveText('小費+1');const paid=await save(page);expect(paid.run.trading.receipts[0]).toMatchObject({mode:'package',rating:'滿意',tip:1});expect(paid.run.money).toBe(before.run.money+g.run.trading.prices[id]!+1);
 await resume(page);expect(await save(page)).toEqual(paid);
});
test('historic fine receipt is read unchanged and next sale uses new rules',async({page})=>{
 const g=newGame(undefined,42);const run=advanceRun(g.run);
 const old={...run,money:run.money-10,trading:{...run.trading,index:1,receipts:[{orderIndex:0,mode:'penalty',rating:'不滿意',items:['tea'],subtotal:0,tip:0,cost:10}]}};
 await load(page,{...g,run:old});const before=await save(page);expect(before.run.trading.receipts).toEqual(old.trading.receipts);expect(before.run.money).toBe(old.money);
 await page.getByTestId('reject-reply').click();const after=await save(page);expect(after.run.trading.receipts[0]).toEqual(old.trading.receipts[0]);expect(after.run.trading.receipts[1]).toMatchObject({rules:2,mode:'reject',cost:0,tip:0,subtotal:0});
 expect(cashPenalty(after.run.trading.receipts[0])).toBe(10);expect(totals(after.run.trading).penalty).toBe(10);expect(after.run.money).toBe(old.money);
 await resume(page);expect(await save(page)).toEqual(after);
});
