import { test, expect, type Page } from '@playwright/test';
import { newGame, advanceRun } from '../../src/domain/session';
import { purchase, generateSupplier } from '../../src/domain/procurement';
import { capacity, emptyInventory, addStock, removeStock } from '../../src/domain/inventory';
import { products } from '../../src/data/products';
const key = 'apocalypse-mart:save';
const start = async (page: Page) => { await page.goto('/'); await page.getByRole('button', {name:'開始新遊戲'}).click(); };
const save = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key);
const buy = (page: Page, name: string, n = 1) => page.getByRole('button', {name: name + ' 加入' + n + '件', exact:true});
const openCart=async(page:Page)=>page.getByRole('button',{name:'開啟購物車'}).click();
const confirm=async(page:Page)=>{await openCart(page);await page.getByRole('button',{name:'確認進貨'}).click();await page.getByRole('button',{name:'繼續選購'}).click();};
const purchaseUI=async(page:Page,name:string,n=1)=>{await buy(page,name,n).click();await confirm(page);};
const resume = async (page: Page) => { await page.reload(); await page.getByRole('button',{name:'繼續遊戲'}).click(); };
test('purchase, stacking, cost and persistence', async ({page}) => {
  await start(page); const before = await save(page); const offer = before.run.supplier.offers[0];
  await purchaseUI(page,'瓶裝水'); await purchaseUI(page,'瓶裝水');
  await expect(page.getByTestId('warehouse-capacity')).toHaveText('1 / 10 種');
  await expect(page.getByTestId('stock-water').getByTestId('quantity')).toHaveText('× 2');
  const after = await save(page);
  expect(after.run.money).toBe(300-2*offer.price);
  expect(after.run.inventory.items[0]).toEqual({productId:'water',quantity:2,totalCost:2*offer.price});
  expect(after.run.supplier.offers[0].remaining).toBe(offer.remaining-2);
  await resume(page); expect(await save(page)).toEqual(after);
  await expect(page.getByTestId('offer-water').getByTestId('remaining')).toHaveText(String(offer.remaining-2));
});
test('capacity ten types, existing product still allowed', async ({page}) => {
  await start(page);
  for (const p of products.slice(0,10)) await purchaseUI(page,p.name);
  await expect(page.getByTestId('warehouse-capacity')).toHaveText('10 / 10 種');
  await expect(buy(page,'肥皂')).toBeDisabled();
  await purchaseUI(page,'瓶裝水');
  await expect(page.getByTestId('stock-water').getByTestId('quantity')).toHaveText('× 2');
  await expect(page.getByTestId('warehouse-capacity')).toHaveText('10 / 10 種');
});
test('daily supply is finite; refresh does not refill; next morning resets', async ({page}) => {
  await start(page); const first = await save(page);
  while ((await save(page)).run.supplier.offers[0].remaining > 0) await purchaseUI(page,'瓶裝水',5);
  await expect(buy(page,'瓶裝水')).toBeDisabled();
  const exhausted = await save(page); await resume(page); expect(await save(page)).toEqual(exhausted);
  for (const name of ['開始營業','提前打烊','測試：進入夜晚','測試：結束夜晚']) {
    if(name==='提前打烊')page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name}).click();
    await expect(page.getByRole('region',{name:'清晨採購'})).toHaveCount(0);
  }
  await page.getByRole('button',{name:'確認，進入下一天'}).click();
  const second = await save(page);
  expect(second.run.day).toBe(2); expect(second.run.supplier).toEqual(generateSupplier(first.run.seed,2));
  expect(second.run.inventory).toEqual(exhausted.run.inventory); expect(second.run.money).toBe(exhausted.run.money);
  await expect(buy(page,'瓶裝水')).toBeEnabled(); await resume(page); expect(await save(page)).toEqual(second);
});
test('batch purchase from zero allows one item, then all paid purchases blocked', async ({page}) => {
  await start(page);
  await page.evaluate(key => { const s=JSON.parse(localStorage.getItem(key)!); s.run.money=0; localStorage.setItem(key,JSON.stringify(s)); },key);
  await resume(page); const before=await save(page); await purchaseUI(page,'瓶裝水',5);
  const after=await save(page); expect(after.run.money).toBe(-before.run.supplier.offers[0].price);
  expect(after.run.inventory.items[0].quantity).toBe(1); await expect(page.getByRole('status')).toContainText('未成交');
  await expect(buy(page,'罐裝茶')).toBeDisabled(); await resume(page); expect(await save(page)).toEqual(after);
});
test('purchase write failure leaves all fields unchanged', async ({page}) => {
  await start(page); await buy(page,'瓶裝水').click(); await openCart(page); const before=await save(page);
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('quota');};});
  await page.getByRole('button',{name:'確認進貨'}).click(); await expect(page.getByRole('alert')).toContainText('存檔失敗');
  await expect(page.getByTestId('warehouse-capacity')).toHaveText('0 / 10 種');
  expect(await save(page)).toEqual(before);
});
test('v1 migration preserves old run and permanent; writes v6 before entering', async ({page}) => {
  await page.goto('/'); const legacy={version:1,permanent:{encyclopedia:[],blueprints:['old'],story:[],unlocks:[]},run:{day:3,phase:'day',money:155,finished:false}};
  await page.evaluate(({key,legacy})=>localStorage.setItem(key,JSON.stringify(legacy)),{key,legacy});
  await page.reload(); expect(await save(page)).toEqual(legacy); await page.getByRole('button',{name:'繼續遊戲'}).click();
  const upgraded=await save(page); expect(upgraded.version).toBe(6); expect(upgraded.permanent).toEqual(legacy.permanent);
  expect(upgraded.run).toMatchObject({...legacy.run,inventory:{level:1,items:[]}}); expect(upgraded.run.supplier.day).toBe(3);
  await resume(page); expect(await save(page)).toEqual(upgraded);
});
test('invalid v2 supplier or inventory is not silently rewritten', async ({page}) => {
  await start(page); await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.supplier.offers[0].remaining=999;localStorage.setItem(key,JSON.stringify(s));},key);
  const invalid=await save(page); await page.reload(); await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button',{name:'繼續遊戲'})).toBeDisabled(); expect(await save(page)).toEqual(invalid);
});
test('category filtering and mobile buttons', async ({page}) => {
  await page.setViewportSize({width:320,height:568}); await start(page);
  await page.getByLabel('商品分類').selectOption('醫療'); await expect(buy(page,'繃帶')).toBeVisible(); await expect(buy(page,'瓶裝水')).toHaveCount(0);
  await purchaseUI(page,'繃帶'); await expect(page.getByTestId('stock-bandage')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
});
test('domain: capacity formula, zero releases slot, no arbitrary stack limit', () => {
  expect(capacity(1)).toBe(10); expect(capacity(2)).toBe(15);
  let inv=emptyInventory();
  for(const p of products.slice(0,10)) inv=addStock(inv,p.id,p.baseCost)!;
  expect(addStock(inv,'soap',12)).toBeNull(); inv=addStock(inv,'water',11)!;
  expect(inv.items.length).toBe(10); expect(inv.items[0]).toEqual({productId:'water',quantity:2,totalCost:21});
  inv=removeStock(inv,'water',2)!; expect(inv.items.length).toBe(9);
  expect(addStock(inv,'soap',12)?.items.length).toBe(10);
  const large={level:1,items:[{productId:'water',quantity:100000,totalCost:1000000}]};
  expect(addStock(large,'water',10)?.items[0]?.quantity).toBe(100001);
});
test('domain: phase gate, batch debt boundary, day seed and fixed base prices', () => {
  const run=newGame(undefined,42).run;
  const p=run.supplier.offers[0]!;
  const result=purchase({...run,money:p.price},p.productId,5);
  expect(result.bought).toBe(2); expect(result.run.money).toBe(-p.price); expect(result.reason).toContain('負債');
  expect(purchase({...run,phase:'day'},p.productId,1).bought).toBe(0);
  expect(generateSupplier(42,1)).toEqual(run.supplier);
  expect(advanceRun({...run,phase:'midnight'}).supplier).toEqual(generateSupplier(42,2));
  for(let d=1;d<=7;d++) for(const offer of generateSupplier(42,d).offers) {
    const product=products.find(p=>p.id===offer.productId)!;
    expect(offer.price).toBeGreaterThanOrEqual(Math.ceil(product.baseCost*.9));
    expect(offer.price).toBeLessThanOrEqual(Math.floor(product.baseCost*1.1));
    expect(offer.remaining).toBeGreaterThanOrEqual(3);expect(offer.remaining).toBeLessThanOrEqual(8);
  }
});

test('cart persists, edits and previews without charging until confirmation',async({page})=>{
 await start(page);const before=await save(page);await buy(page,'瓶裝水').click();await buy(page,'罐裝茶').click();
 const selected=await save(page);expect(selected.run.money).toBe(before.run.money);expect(selected.run.inventory).toEqual(before.run.inventory);expect(selected.run.supplier).toEqual(before.run.supplier);
 await resume(page);await openCart(page);await expect(page.getByTestId('purchase-line-water')).toBeVisible();
 await page.getByRole('button',{name:'water 增加'}).click();await expect(page.getByTestId('purchase-line-water').getByTestId('selected-quantity')).toHaveText('2');
 await page.getByRole('button',{name:'water 減少'}).click();await page.getByRole('button',{name:'tea 移除'}).click();
 const price=before.run.supplier.offers[0].price;await expect(page.getByTestId('purchase-preview')).toContainText('扣款 $'+price);
 await page.getByRole('button',{name:'確認進貨'}).click();const after=await save(page);
 expect(after.run.money).toBe(before.run.money-price);expect(after.run.purchaseCart).toEqual([]);expect(after.run.inventory.items[0].quantity).toBe(1);
 await expect(page.getByRole('button',{name:'確認進貨'})).toBeDisabled();
});
test('cart across products previews one last overdraft and clears unfilled lines',async({page})=>{
 await start(page);await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.money=0;localStorage.setItem(key,JSON.stringify(s));},key);await resume(page);
 const before=await save(page);await buy(page,'瓶裝水').click();await buy(page,'罐裝茶').click();await openCart(page);
 await expect(page.getByTestId('purchase-preview')).toContainText('1 / 2 件');
 await page.getByRole('button',{name:'確認進貨'}).click();const after=await save(page);
 expect(after.run.money).toBe(-before.run.supplier.offers[0].price);expect(after.run.inventory.items.map((x:{productId:string})=>x.productId)).toEqual(['water']);expect(after.run.purchaseCart).toEqual([]);
});
test('unconfirmed cart must be explicitly discarded before opening shop',async({page})=>{
 await start(page);await buy(page,'瓶裝水').click();const before=await save(page);
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'開始營業'}).click();expect(await save(page)).toEqual(before);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'開始營業'}).click();const after=await save(page);
 expect(after.run.phase).toBe('day');expect(after.run.purchaseCart).toEqual([]);expect(after.run.money).toBe(before.run.money);expect(after.run.inventory).toEqual(before.run.inventory);
});
test('cart cannot exceed supply and invalid saved cart is preserved',async({page})=>{
 await start(page);await buy(page,'瓶裝水',5).click();const first=await save(page);
 const remaining=first.run.supplier.offers[0].remaining;
 if(first.run.purchaseCart[0].quantity<remaining)await buy(page,'瓶裝水',5).click();
 await expect(buy(page,'瓶裝水')).toBeDisabled();
 await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.purchaseCart[0].quantity=999;localStorage.setItem(key,JSON.stringify(s));},key);
 const invalid=await save(page);await page.reload();await expect(page.getByRole('button',{name:'繼續遊戲'})).toBeDisabled();expect(await save(page)).toEqual(invalid);
});

test('order amount, reserved stock, ordered ratio and insufficient funds warning',async({page})=>{
 await start(page);await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.money=1;localStorage.setItem(key,JSON.stringify(s));},key);await resume(page);
 const before=await save(page);const offer=before.run.supplier.offers[0];
 let warning='';page.once('dialog',d=>{warning=d.message();return d.accept();});
 await buy(page,'瓶裝水').click();expect(warning).toContain('金錢不足');
 await expect(page.getByTestId('order-budget')).toContainText('$'+offer.price+' / $1');await expect(page.getByTestId('order-budget')).toHaveClass(/over/);
 await expect(page.getByTestId('offer-water').getByTestId('remaining')).toHaveText(String(offer.remaining-1));
 await openCart(page);await expect(page.getByTestId('ordered-stock')).toHaveText('1 / '+offer.remaining);
 await page.getByRole('button',{name:'water 移除'}).click();await expect(page.getByTestId('order-budget')).not.toHaveClass(/over/);
 await page.getByRole('button',{name:'繼續選購'}).click();await expect(page.getByTestId('offer-water').getByTestId('remaining')).toHaveText(String(offer.remaining));
 expect((await save(page)).run.money).toBe(1);expect((await save(page)).run.supplier).toEqual(before.run.supplier);
});
