import {startDeployment,enterNight,finishNight} from './phaseHelpers';
import {confirmOrder} from './terminalHelpers';
import {waitCustomer,settings} from './counterHelpers';
import {deliver,dragTo} from './counterHelpers';
import {finishRadio,phaseName} from './radioHelpers';
import { test, expect, type Page } from '@playwright/test';
import { activeEvent } from '../../src/domain/market';
import { newGame, advanceRun } from '../../src/domain/session';
import { changeCart, settle, evaluateCart, generateTradingDay, withBagOrders, closeTrading, totals, directMode, negotiate, negotiationAccepted } from '../../src/domain/checkout';
import { products } from '../../src/data/products';
const key='apocalypse-mart:save';
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const start=async(page:Page)=>{await page.goto('/');await page.getByRole('button',{name:'開始新遊戲'}).click();};
const resume=async(page:Page)=>{await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();};
const buy=async(page:Page,name:string,n=1)=>{await page.getByRole('button',{name:name+' 加入'+n+'件',exact:true}).click();await confirmOrder(page);};
const open=(page:Page)=>page.getByRole('button',{name:'開始營業'}).click();
const scan=(page:Page,id:string)=>page.getByTestId('shelf-'+id).click();
test('scan, undo, hint, persisted cart, checkout and cost',async({page})=>{
 await start(page);await buy(page,'瓶裝水');await open(page);
 const before=await save(page);
 await expect(page.getByTestId('shelf-tea')).toHaveCount(0);await expect(page.getByTestId('vacant-shelf')).toHaveCount(9);
 await page.getByRole('button',{name:'免費提示'}).click();await expect(page.getByText('瓶裝水；預算 物資券 25')).toBeVisible();
 await scan(page,'water');await expect(page.getByTestId('shelf-water')).toBeDisabled();
 await expect(page.getByTestId('cart-total')).toHaveText('預算 25｜合計 16');
 await page.getByRole('button',{name:'退回 瓶裝水'}).click();await expect(page.getByTestId('shelf-water')).toBeEnabled();
 await scan(page,'water');await resume(page);await expect(page.getByTestId('cart-total')).toHaveText('預算 25｜合計 16');
 expect((await save(page)).run.inventory).toEqual(before.run.inventory);
 await deliver(page);
 const after=await save(page);expect(after.run.money).toBe(before.run.money+18);expect(after.run.inventory.items).toEqual([]);
 expect(after.run.trading.receipts[0]).toMatchObject({mode:'exact',rating:'非常滿意',subtotal:16,tip:2,cost:before.run.inventory.items[0].totalCost});
 await expect(page.getByTestId('warehouse-capacity')).toHaveText('0 / 10 種');
 await resume(page);expect(await save(page)).toEqual(after);
});
test('desktop rejects shelf drags and never offers a substitute for a specified product',async({page})=>{
 await page.goto('/');await page.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify(g)),{key,g:newGame(undefined,42)});await resume(page);await buy(page,'罐裝茶');await open(page);
 await page.setViewportSize({width:1440,height:900});
 const before=await save(page);await dragTo(page,page.getByTestId('shelf-tea'),page.getByTestId('scan-drop'));expect(await save(page)).toEqual(before);await dragTo(page,page.getByTestId('shelf-tea'),page.getByTestId('customer-scene').locator('.customer-portrait'));expect(await save(page)).toEqual(before);await scan(page,'tea');
 await expect(page.getByTestId('cart-total')).toHaveText('預算 25｜合計 19');
 await expect(page.getByRole('button',{name:'確認結帳'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'推薦替代商品'})).toHaveCount(0);
 await expect(page.getByTestId('substitute-reply')).toHaveCount(0);await expect(page.getByTestId('partial-reply')).toHaveCount(0);await deliver(page);const after=await save(page);expect(after.run.trading.receipts[0]).toMatchObject({mode:'reject',rating:'不滿意',subtotal:0,tip:0,cost:0});expect(after.run.money).toBe(before.run.money);expect(after.run.inventory).toEqual(before.run.inventory);
});
test('reject retains stock and money even with wrong item',async({page})=>{
 await start(page);await buy(page,'餅乾');await open(page);const before=await save(page);
 await scan(page,'crackers');await expect(page.getByTestId('counter-item-0')).toBeVisible();
 await expect(page.getByRole('button',{name:'推薦替代商品'})).toHaveCount(0);
 await expect(page.getByTestId('partial-reply')).toHaveCount(0);
 await page.getByTestId('reject-reply').click();
 const after=await save(page);expect(after.run.money).toBe(before.run.money);expect(after.run.inventory).toEqual(before.run.inventory);
 expect(after.run.trading.receipts[0]).toMatchObject({mode:'reject',rating:'不滿意',subtotal:0,tip:0,cost:0});
});
test('early close confirmation preserves unsold stock; tomorrow refreshes',async({page})=>{
 await start(page);await buy(page,'瓶裝水');await open(page);await scan(page,'water');
 const before=await save(page);await settings(page);await page.getByRole('button',{name:'提前打烊',exact:true}).click();await page.getByRole('dialog',{name:'提前打烊確認'}).getByRole('button',{name:'取消',exact:true}).click();
 await expect.poll(()=>phaseName(page)).toBe('白天');expect(await save(page)).toEqual(before);
 await expect(page.getByRole('dialog',{name:'營業設定'})).toBeVisible();await page.getByRole('button',{name:'提前打烊',exact:true}).click();await page.getByRole('button',{name:'確認打烊',exact:true}).click();
 await expect.poll(()=>phaseName(page)).toBe('黃昏');const after=await save(page);
 expect(after.run.trading.cart).toEqual([]);expect(after.run.inventory).toEqual(before.run.inventory);
 await expect(page.getByText('提前打烊，放棄 4 位顧客。')).toBeVisible();
 await startDeployment(page);await enterNight(page);await finishNight(page);await page.getByRole('button',{name:'開啟新的一天',exact:true}).click();await finishRadio(page);
 const tomorrow=await save(page);expect(tomorrow.run.trading).toEqual(withBagOrders(generateTradingDay(tomorrow.run.seed,2,activeEvent(tomorrow.run.market.notices,2),2),tomorrow.run.seed,3));
 expect(tomorrow.run.inventory).toEqual(before.run.inventory);
});
test('last customer auto closes day and summary persists',async({page})=>{
 await start(page);await open(page);
 for(let i=0;i<4;i++){await page.getByTestId('reject-reply').click();await waitCustomer(page);}
 await expect.poll(()=>phaseName(page)).toBe('黃昏');await expect(page.getByTestId('daily-revenue')).toHaveText('今日營業總收入物資券 0');
 await resume(page);await expect.poll(()=>phaseName(page)).toBe('黃昏');expect((await save(page)).run.trading.receipts.length).toBe(4);
});
test('write failure prevents checkout duplication',async({page})=>{
 await start(page);await buy(page,'瓶裝水');await open(page);await scan(page,'water');const before=await save(page);
 await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('quota');};});
 await deliver(page);await expect(page.getByRole('alert')).toContainText('存檔失敗');
 expect(await save(page)).toEqual(before);await resume(page);await deliver(page);
 expect((await save(page)).run.money).toBe(before.run.money+18);
});
test('v2 migration preserves inventory, supplier and money',async({page})=>{
 await start(page);await buy(page,'瓶裝水');await open(page);
 const v3=await save(page);const legacy={...v3,version:2,run:{...v3.run}};delete legacy.run.trading;
 await page.evaluate(({key,legacy})=>localStorage.setItem(key,JSON.stringify(legacy)),{key,legacy});await resume(page);
 const after=await save(page);expect(after.version).toBe(12);expect(after.run.inventory).toEqual(v3.run.inventory);
 expect(after.run.supplier).toEqual(v3.run.supplier);expect(after.run.money).toBe(v3.run.money);expect(after.run.trading).toEqual(generateTradingDay(v3.run.seed,1));
});
test('corrupt cart cannot be resumed or overwritten silently',async({page})=>{
 await start(page);await open(page);await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.trading.cart=['water'];localStorage.setItem(key,JSON.stringify(s));},key);
 const invalid=await save(page);await page.reload();await expect(page.getByRole('button',{name:'繼續遊戲'})).toBeDisabled();expect(await save(page)).toEqual(invalid);
});
test('320px mobile layout and drag checkout',async({page})=>{
 await page.setViewportSize({width:320,height:568});await start(page);await buy(page,'瓶裝水');await open(page);
 await scan(page,'water');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
 await deliver(page);expect((await save(page)).run.trading.index).toBe(1);
});
function fixture(id:string,cart:string[],money=-10){
 const run=advanceRun(newGame(undefined,42).run);
 return {...run,money,inventory:{level:1,items:products.map(p=>({productId:p.id,quantity:3,totalCost:p.baseCost*3}))},trading:{...run.trading,bagOrders:undefined,bagModel:undefined,orderIds:[id],cart}};
}
test('domain multiple correct combinations, budget and partial',()=>{
 for(const ids of [['water','crackers'],['tea','crackers']])expect(evaluateCart(fixture('travel',ids).trading).mode).toBe('exact');
 expect(evaluateCart(fixture('travel',['juice','ration']).trading).reason).toContain('預算');
 const stocked=fixture('travel',['water']);const original={...stocked,inventory:{level:1,items:stocked.inventory.items.filter(i=>i.productId==='water')}};let run=original;for(let seed=0;!negotiationAccepted(run);seed++)run={...original,seed};const agreed=negotiate(run);expect(agreed.run.trading.negotiation?.mode).toBe('partial');const result=settle(agreed.run,'partial');
 expect(result.receipt).toMatchObject({rating:'普通',subtotal:16,tip:0,cost:10});expect(result.run.money).toBe(6);
 expect(result.run.phase).toBe('dusk');expect(totals(result.run.trading)).toEqual({revenue:16,tip:0,cost:10,penalty:0,transactions:1});
 expect(settle(result.run,'partial').receipt).toBeUndefined();
});
test('domain phase gates, stock limits and no double charging',()=>{
 const run=fixture('water',[]);const morning={...run,phase:'morning'};
 expect(changeCart(morning,'water',true)).toBe(morning);
 const scanned=changeCart(run,'water',true);expect(scanned.inventory).toEqual(run.inventory);
 const result=settle(scanned,'exact');expect(result.receipt).toMatchObject({subtotal:16,tip:2,cost:10});expect(result.run.money).toBe(run.money+18);expect(result.run.money).toBe(8);expect(result.run.inventory.items[0]?.quantity).toBe(2);
 expect(result.receipt?.cost).toBe(10);expect(closeTrading(scanned).inventory).toEqual(run.inventory);
});
test('domain deterministic daily orders and prices',()=>{
 for(let day=1;day<=7;day++){
  const t=generateTradingDay(42,day);expect(t).toEqual(generateTradingDay(42,day));expect(t.orderIds.length).toBe(day+3);
  for(const p of products)expect(t.prices[p.id]).toBe(p.baseSale);
 }
});

test('wrong item checkout returns stock with angry dialogue and no fine',async({page})=>{
 await start(page);await buy(page,'餅乾');await open(page);const before=await save(page);
 await scan(page,'crackers');await deliver(page);
 const after=await save(page);expect(after.run.money).toBe(before.run.money);expect(after.run.inventory).toEqual(before.run.inventory);
 expect(after.run.trading.receipts[0]).toMatchObject({mode:'reject',rating:'不滿意',subtotal:0,tip:0,cost:0});
 await expect(page.getByTestId('angry-dialogue')).toContainText('不是要這些東西');
 await resume(page);expect(await save(page)).toEqual(after);await expect(page.getByTestId('angry-dialogue')).toBeVisible();
});
test('wrong product over budget fails with no fine or stock loss',async({page})=>{
 await start(page);await buy(page,'魚肉罐頭');await open(page);const before=await save(page);
 await scan(page,'fish');await deliver(page);
 const after=await save(page);expect(after.run.money).toBe(before.run.money);expect(after.run.inventory).toEqual(before.run.inventory);
 expect(after.run.trading.receipts[0]).toMatchObject({mode:'reject',rating:'不滿意',subtotal:0,tip:0,cost:0});
 await expect(page.getByTestId('angry-dialogue')).not.toContainText('罰款');await resume(page);expect(await save(page)).toEqual(after);
});
test('reference layout order, category tabs and cart icons',async({page})=>{
 await page.setViewportSize({width:390,height:844});await start(page);await buy(page,'瓶裝水');await open(page);
 // The new morning terminal must finish returning to its dock before the day layout exists.
 await expect(page.getByTestId('terminal-overlay')).toHaveCount(0);
 for(const id of ['customer-scene','register','category-tabs','shelf-wall'])await expect(page.getByTestId(id)).toBeVisible();
 const positions=await page.evaluate(()=>['customer-scene','register','category-tabs','shelf-wall'].map(id=>document.querySelector('[data-testid="'+id+'"]')!.getBoundingClientRect().top));
 expect(positions).toEqual([...positions].sort((a,b)=>a-b));await page.getByRole('button',{name:'飲品',exact:true}).click();
 await expect(page.getByTestId('shelf-water')).toBeVisible();await expect(page.getByTestId('shelf-fish')).toHaveCount(0);
 await scan(page,'water');await expect(page.getByTestId('scan-drop').locator('svg')).toHaveCount(1);await expect(page.getByTestId('cart-total')).toHaveText('預算 25｜合計 16');
 await page.getByRole('button',{name:'退回 瓶裝水'}).click();await expect(page.getByTestId('cart-total')).toHaveText('預算 25｜合計 0');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
});
test('existing v3 save migrates without resetting orders, cart or balance',async({page})=>{
 await start(page);await buy(page,'瓶裝水');await open(page);await scan(page,'water');const v4=await save(page);delete v4.run.market;delete v4.run.trading.orderModel;delete v4.run.trading.bagModel;delete v4.run.trading.bagOrders;v4.run.trading.orderIds=generateTradingDay(v4.run.seed,1).orderIds;
 await page.evaluate(({key,v4})=>localStorage.setItem(key,JSON.stringify({...v4,version:3})),{key,v4});
 await resume(page);expect(await save(page)).toEqual({...v4,run:{...v4.run,economy:{firstDay:1,legacyHistory:true,history:[],outcome:null}}});await expect(page.getByTestId('cart-total')).toHaveText('預算 25｜合計 16');
});

test('domain wrong mixed basket and over budget order fail without loss or discount',()=>{
 const run=fixture('water',['water','bandage'],-2);const result=settle(run,directMode(run.trading));
 expect(result.receipt).toMatchObject({mode:'reject',subtotal:0,tip:0,cost:0});expect(result.run.money).toBe(run.money);expect(result.run.inventory).toEqual(run.inventory);
 expect(totals(result.run.trading)).toEqual({revenue:0,tip:0,cost:0,penalty:0,transactions:0});
 const over=fixture('travel',['juice','ration']);expect(directMode(over.trading)).toBe('reject');
 const sold=settle(over,'reject');expect(sold.run.money).toBe(over.money);expect(sold.receipt).toMatchObject({mode:'reject',subtotal:0,tip:0,rating:'不滿意',failure:'budget'});expect(sold.run.inventory).toEqual(over.inventory);
});
test('v4 legacy wrong receipt retains earned historical balance on migration',async({page})=>{
 await start(page);await buy(page,'餅乾');await open(page);await scan(page,'crackers');const before=await save(page);
 await deliver(page);const current=await save(page);
 delete current.run.trading.orderModel;delete current.run.trading.bagModel;delete current.run.trading.bagOrders;current.run.trading.orderIds=generateTradingDay(current.run.seed,1).orderIds;const legacy={...current,version:4,run:{...current.run,money:before.run.money+16,inventory:{...before.run.inventory,items:[]},trading:{...current.run.trading,receipts:[{orderIndex:0,mode:'wrong',rating:'不滿意',items:['crackers'],subtotal:16,tip:0,cost:before.run.inventory.items[0].totalCost}]}}};delete legacy.run.purchaseCart;
 await page.evaluate(({key,legacy})=>localStorage.setItem(key,JSON.stringify(legacy)),{key,legacy});
 await resume(page);const migrated=await save(page);expect(migrated.version).toBe(12);expect(migrated.run.money).toBe(legacy.run.money);expect(migrated.run.trading.receipts).toEqual(legacy.run.trading.receipts);
});

test('customer stays after sale, reload restores response and acknowledgement never charges twice',async({page})=>{
 await start(page);await buy(page,'瓶裝水');await open(page);await scan(page,'water');await deliver(page);
 const paid=await save(page);expect(paid.run.feedbackPending).toBe(true);
 await expect(page.getByTestId('customer-response')).toContainText('謝謝');await expect(page.getByTestId('order-dialogue')).toHaveCount(0);await expect(page.getByTestId('shelf-wall')).toBeVisible();
 await resume(page);await expect(page.getByTestId('customer-response')).toBeVisible();expect(await save(page)).toEqual(paid);
 await waitCustomer(page);const next=await save(page);expect(next.run.money).toBe(paid.run.money);expect(next.run.trading).toEqual(paid.run.trading);expect(next.run.feedbackPending).toBe(false);await expect(page.getByTestId('order-dialogue')).toBeVisible();
});
test('last customer response remains visible before dusk',async({page})=>{
 await start(page);await open(page);
 for(let i=0;i<3;i++){await page.getByTestId('reject-reply').click();await waitCustomer(page);}
 await page.getByTestId('reject-reply').click();await expect.poll(()=>phaseName(page)).toBe('白天');await expect(page.getByTestId('angry-dialogue')).toBeVisible();
 await resume(page);await expect.poll(()=>phaseName(page)).toBe('白天');await waitCustomer(page);await expect.poll(()=>phaseName(page)).toBe('黃昏');
});
test('v5 cart is preserved in v7 migration',async({page})=>{
 await start(page);await page.getByRole('button',{name:'瓶裝水 加入1件'}).click();const current=await save(page);
 delete current.run.market;current.run.trading=generateTradingDay(current.run.seed,1);const old={...current,version:5,run:{...current.run}};delete old.run.feedbackPending;
 await page.evaluate(({key,old})=>localStorage.setItem(key,JSON.stringify(old)),{key,old});await resume(page);expect(await save(page)).toEqual({...current,run:{...current.run,economy:{firstDay:1,legacyHistory:true,history:[],outcome:null}}});
});

test('budget total changes color only above budget and returns to green on undo',async({page})=>{await start(page);await buy(page,'瓶裝水');await buy(page,'瓶裝水');await open(page);const total=page.getByTestId('cart-total');await expect(total).toHaveText('預算 25｜合計 0');await expect(total).toHaveAttribute('data-over-budget','false');await scan(page,'water');await expect(total).toHaveText('預算 25｜合計 16');await expect(total).toHaveCSS('background-color','rgb(184, 201, 166)');await scan(page,'water');await expect(total).toHaveText('預算 25｜合計 32');await expect(total).toHaveAttribute('data-over-budget','true');await expect(total).toHaveCSS('background-color','rgb(209, 153, 139)');await page.getByRole('button',{name:'退回 瓶裝水'}).first().click();await expect(total).toHaveAttribute('data-over-budget','false');});
