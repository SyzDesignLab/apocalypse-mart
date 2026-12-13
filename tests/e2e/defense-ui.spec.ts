import {test,expect,type Page} from '@playwright/test';
import {newGame} from '../../src/domain/session';
const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const slot=(page:Page,n:number)=>page.getByTestId('defense-slot-'+n);
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
async function resume(page:Page){await page.reload();await button(page,'繼續遊戲').click();}
async function start(page:Page){await page.goto('/');await button(page,'開始新遊戲').click();}
async function add(page:Page,n:number){await slot(page,n).click();await button(page,'加入防禦購物車').click();}
async function buy(page:Page){await button(page,'確認購買防禦設備').click();}
async function dusk(page:Page){await button(page,'開始營業').click();page.once('dialog',d=>d.accept());await button(page,'提前打烊').click();}
async function fixture(page:Page,s:unknown){await page.goto('/');await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key,s});}
test('defense UI atomic cart, insufficient funds, exact payment and refresh',async({page})=>{
 const s=newGame(undefined,42);s.run.money=35;await fixture(page,s);await resume(page);
 await expect(slot(page,10)).toBeDisabled();const before=await save(page);
 await add(page,1);await add(page,2);expect(await save(page)).toEqual(before);
 await expect(page.getByTestId('defense-cart-total')).toHaveText('下訂金額 $70 / 持有 $35');
 await buy(page);expect(await save(page)).toEqual(before);
 await expect(page.getByTestId('floating-warning').filter({hasText:'金額不足'})).toBeVisible();
 await button(page,'移除格 2 的設備').click();await buy(page);
 const after=await save(page);expect(after.version).toBe(11);expect(after.run.money).toBe(0);
 expect(after.run.defense).toEqual({units:[{slot:1,type:'prototype-turret',level:1,hp:100,paidCost:35}],purchased:35,sold:0});
 await resume(page);await expect(slot(page,1)).toContainText('原型砲塔');expect(await save(page)).toEqual(after);
});
test('defense merge, move and sale persist with cash ledger and cross-day reset',async({page})=>{
 await start(page);await add(page,1);await add(page,2);await buy(page);
 await slot(page,1).click();await page.getByLabel('目標格位',{exact:true}).selectOption('2');await button(page,'合成設備').click();
 await expect(slot(page,2)).toContainText('Lv.2');await expect(slot(page,1)).toContainText('空格');
 await page.getByLabel('目標格位',{exact:true}).selectOption('3');await button(page,'移動設備').click();
 await expect(slot(page,3)).toContainText('Lv.2');
 page.once('dialog',d=>d.accept());await button(page,'出售設備 $35').click();
 await add(page,4);await page.getByLabel('設備種類',{exact:true}).selectOption('prototype-guard');
 // The already queued item retains its original type; remove it before changing type.
 await button(page,'移除格 4 的設備').click();await button(page,'加入防禦購物車').click();await buy(page);
 const before=await save(page);expect(before.run.money).toBe(245);expect(before.run.defense.purchased).toBe(90);expect(before.run.defense.sold).toBe(35);
 await dusk(page);await button(page,'測試：進入夜晚').click();await button(page,'測試：結束夜晚').click();
 await expect(page.getByTestId('cash-change')).toHaveText('-55');await expect(page.getByTestId('daily-profit')).toHaveText('$0');
 await button(page,'確認，進入下一天').click();const next=await save(page);
 expect(next.run.money).toBe(245);expect(next.run.defense).toMatchObject({purchased:0,sold:0,units:before.run.defense.units});
 expect(next.run.economy.history[0]).toMatchObject({defensePurchased:90,defenseSold:35,cashChange:-55,openingCash:300,closingCash:245,profit:0});
 await resume(page);await expect(slot(page,4)).toContainText('原型防護裝置');expect(await save(page)).toEqual(next);
});
test('night pause persists and blocks all mutations; night movement forbidden',async({page})=>{
 await start(page);await add(page,1);await add(page,2);await buy(page);await dusk(page);await button(page,'測試：進入夜晚').click();
 await slot(page,1).click();await page.getByLabel('目標格位',{exact:true}).selectOption('3');await expect(button(page,'移動設備')).toBeDisabled();
 await button(page,'暫停夜晚').click();const paused=await save(page);expect(paused.run.defensePaused).toBe(true);
 await expect(button(page,'出售設備 $17')).toBeDisabled();await expect(button(page,'測試：結束夜晚')).toBeDisabled();
 await page.getByLabel('目標格位',{exact:true}).selectOption('2');await expect(button(page,'合成設備')).toBeDisabled();
 await slot(page,3).click();await expect(button(page,'加入防禦購物車')).toBeDisabled();
 expect(await save(page)).toEqual(paused);await resume(page);await expect(button(page,'繼續夜晚')).toBeVisible();
 await button(page,'繼續夜晚').click();await slot(page,1).click();await page.getByLabel('目標格位',{exact:true}).selectOption('2');await button(page,'合成設備').click();
 await expect(slot(page,2)).toContainText('Lv.2');await button(page,'測試：結束夜晚').click();
});
test('V10 migration preserves old cash, construction and trading',async({page})=>{
 const s=newGame(undefined,42);const old={...s,version:10,run:{...s.run,money:123}};
 await fixture(page,old);await resume(page);expect(await save(page)).toEqual({...old,version:11});
 await expect(slot(page,1)).toContainText('空格');
});
test('malformed defense save is rejected without overwrite',async({page})=>{
 const s=newGame(undefined,42);const bad={...s,run:{...s.run,defense:{units:[null],purchased:0,sold:0}}};
 await fixture(page,bad);await page.reload();await expect(button(page,'繼續遊戲')).toBeDisabled();expect(await save(page)).toEqual(bad);
});
test('unpaid defense cart is transient and save failure cannot buy',async({page})=>{
 await start(page);const before=await save(page);await add(page,1);await resume(page);
 await expect(page.getByTestId('defense-cart-total')).toHaveText('下訂金額 $0 / 持有 $300');
 await add(page,1);
 await page.evaluate(()=>{Storage.prototype.setItem=function(){throw new Error('blocked');};});
 await buy(page);await expect(page.getByTestId('defense-notice')).toHaveText('存檔失敗，未執行');
 expect(await save(page)).toEqual(before);await expect(slot(page,1)).toContainText('待購買');
});
