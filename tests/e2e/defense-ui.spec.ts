import {enterDeployment,enterNight,finishNight} from './phaseHelpers';
import {finishRadio,legacyMarketRun} from './radioHelpers';
import {test,expect,type Page} from '@playwright/test';
import {newGame} from '../../src/domain/session';
const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const slot=(page:Page,n:number)=>page.getByTestId('defense-slot-'+n);
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const select=(page:Page,type='prototype-turret')=>page.getByTestId('defense-select-'+type).click();
async function resume(page:Page){await page.reload();await button(page,'繼續遊戲').click();}
async function start(page:Page){await page.goto('/');await button(page,'開始新遊戲').click();await enterDeployment(page);}
async function buy(page:Page){await button(page,'確認購買防禦設備').click();}
async function deferLv2Enhancement(page:Page,target:number,touch=false){
 const modal=page.getByRole('dialog',{name:'選擇特殊強化',exact:true});
 await expect(modal).toBeVisible();
 await expect(modal).toContainText('機槍塔 Lv.2');
 await expect(modal.getByRole('button',{name:'確認特殊強化',exact:true})).toBeDisabled();
 await expect(page.getByTestId('equipment-info')).toHaveCount(0);
 const before=await save(page);
 const upgraded=before.run.defense.units.find((u:{slot:number})=>u.slot===target);
 expect(upgraded).toMatchObject({specials:[],pendingSpecial:{level:2}});
 expect(upgraded.pendingSpecial.options).toHaveLength(3);expect(upgraded.pendingSpecial.options).toContain('machine-burn');expect(upgraded.pendingSpecial.options).not.toContain('range');
 const defer=modal.getByRole('button',{name:'稍後選擇',exact:true});
 if(touch)await defer.tap();else await defer.click();
 await expect(modal).toHaveCount(0);
 await expect(page.getByRole('dialog')).toHaveCount(0);
 const after=await save(page);
 // Combat ticks may resume after dismissal; the unit, its offer and ledger must not change.
 expect(after.run.defense).toEqual(before.run.defense);
 expect(after.run.money).toBe(before.run.money);
}
async function dusk(page:Page){await enterDeployment(page);}
async function fixture(page:Page,s:unknown){await page.goto('/');await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key,s});}
async function drag(page:Page,from:number,to:number){
 await slot(page,from).scrollIntoViewIfNeeded();await slot(page,to).scrollIntoViewIfNeeded();
 const a=(await slot(page,from).boundingBox())!,b=(await slot(page,to).boundingBox())!;
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await page.mouse.up();
}
test('direct placement toggles previews; insufficient funds atomic and exact payment',async({page})=>{
 const s=newGame(undefined,42);s.run.money=35;await fixture(page,s);await resume(page);await enterDeployment(page);
 await expect(slot(page,12)).toBeEnabled();await expect(slot(page,13)).toHaveCount(0);const before=await save(page);
 await select(page);await slot(page,1).click();await slot(page,2).click();expect(await save(page)).toEqual(before);
 await expect(slot(page,1)).toContainText('待購買');await expect(slot(page,2)).toContainText('機槍塔');
 await expect(page.getByTestId('defense-cart-total')).toHaveText('下訂 物資券 70 / 持有 物資券 35');
 await buy(page);expect(await save(page)).toEqual(before);
 await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'})).toBeVisible();
 await slot(page,2).click();await expect(slot(page,2)).toContainText('空格');await buy(page);
 const after=await save(page);expect(after.version).toBe(12);expect(after.run.money).toBe(0);
 expect(after.run.defense).toEqual({units:[{slot:1,type:'prototype-turret',level:1,hp:100,paidCost:35}],purchased:35,sold:0});
 await expect(page.getByTestId('defense-mode')).toHaveText('一般操作模式');
 await resume(page);await expect(slot(page,1)).toContainText('機槍塔');expect(await save(page)).toEqual(after);
});
test('drag merge, move and removal persist with cash ledger and cross-day reset',async({page})=>{
 await start(page);await select(page);await slot(page,1).click();await slot(page,2).click();await buy(page);
 await drag(page,1,2);await button(page,'確認合成').click();await expect(slot(page,2)).toContainText('Lv.2');await expect(slot(page,1)).toContainText('空格');
 await deferLv2Enhancement(page,2);
 await drag(page,2,3);await expect(slot(page,3)).toContainText('Lv.2');
 await slot(page,3).click();await expect(page.getByRole('dialog',{name:'設備詳情'})).toBeVisible();
 await button(page,'關閉設備詳情').click();await expect(slot(page,3)).toContainText('Lv.2');
 await slot(page,3).click();await button(page,'出售設備・70 物資券').click();await button(page,'確認移除').click();await expect(slot(page,3)).toContainText('空格');
 await select(page,'shock-tower');await slot(page,4).click();await buy(page);
 const before=await save(page);expect(before.run.money).toBe(280);expect(before.run.defense.purchased).toBe(90);expect(before.run.defense.sold).toBe(70);
 await dusk(page);await enterNight(page);await finishNight(page);
 await expect(page.getByTestId('cash-change')).toHaveText('物資券 -20');await expect(page.getByTestId('daily-profit')).toHaveText('物資券 0');
 await button(page,'開啟新的一天').click();await finishRadio(page);const next=await save(page);
 expect(next.run.money).toBe(280);expect(next.run.defense).toMatchObject({purchased:0,sold:0,units:before.run.defense.units});
 expect(next.run.economy.history[0]).toMatchObject({defensePurchased:90,defenseSold:70,cashChange:-20,openingCash:300,closingCash:280,profit:0});
 await resume(page);expect(await save(page)).toEqual(next);await enterDeployment(page);await expect(slot(page,4)).toContainText('電擊塔');
});
test('placement over occupied cell warns without opening removal or changing cart',async({page})=>{
 await start(page);await select(page,'shock-tower');await slot(page,3).click();await buy(page);
 const before=await save(page);await select(page);await slot(page,1).click();await slot(page,3).click();
 await expect(page.getByTestId('floating-warning').filter({hasText:'當前位子不可重疊設備'})).toBeVisible();
 await expect(page.getByRole('dialog')).toHaveCount(0);await expect(slot(page,3)).toContainText('電擊塔');
 await expect(page.getByTestId('defense-cart-total')).toHaveText('下訂 物資券 35 / 持有 物資券 280');expect(await save(page)).toEqual(before);
 await slot(page,2).click();await slot(page,1).click();await expect(slot(page,1)).toContainText('空格');await buy(page);
 await expect(slot(page,2)).toContainText('機槍塔');await slot(page,3).click();await expect(page.getByRole('dialog',{name:'設備詳情'})).toBeVisible();
});
test('night pause persists and blocks all mutations; night movement allowed',async({page})=>{
 await start(page);await select(page);await slot(page,1).click();await slot(page,2).click();await buy(page);await dusk(page);await enterNight(page);
 const before=await save(page);await drag(page,1,3);const moved=await save(page);expect(moved.run.defense).toEqual({...before.run.defense,units:before.run.defense.units.map((u:{slot:number})=>u.slot===1?{...u,slot:3}:u)});expect(moved.run.money).toBe(before.run.money);
 await expect(slot(page,3)).toContainText('機槍塔');await expect(slot(page,1)).toContainText('空格');
 await button(page,'暫停夜晚').click();const paused=await save(page);expect(paused.run.defensePaused).toBe(true);
 await expect(slot(page,1)).toBeDisabled();await expect(button(page,'測試：結束夜晚')).toHaveCount(0);await expect(slot(page,3)).toBeEnabled();await slot(page,3).click();await expect(page.getByRole('dialog',{name:'設備詳情'})).toBeVisible();await expect(page.getByRole('button',{name:/出售設備/})).toHaveCount(0);await button(page,'關閉設備詳情').click();
 await expect(page.getByTestId('defense-select-prototype-turret')).toBeDisabled();
 expect(await save(page)).toEqual(paused);await resume(page);await expect(button(page,'繼續夜晚')).toBeVisible();
 await button(page,'繼續夜晚').click();await drag(page,3,2);await button(page,'確認合成').click();await expect(slot(page,2)).toContainText('Lv.2');
 await deferLv2Enhancement(page,2);
 await finishNight(page);
});
test('V10 migration preserves old cash, construction and trading',async({page})=>{
 const s=newGame(undefined,42);const old={...s,version:10,run:{...legacyMarketRun(s.run,false),money:123}};
 await fixture(page,old);await resume(page);expect(await save(page)).toEqual({...old,version:12});await enterDeployment(page);await expect(slot(page,1)).toContainText('空格');
});
test('malformed defense save is rejected without overwrite',async({page})=>{
 const s=newGame(undefined,42);const bad={...s,run:{...s.run,defense:{units:[null],purchased:0,sold:0}}};
 await fixture(page,bad);await page.reload();await expect(button(page,'繼續遊戲')).toBeDisabled();expect(await save(page)).toEqual(bad);
});
test('unpaid defense cart is transient and save failure cannot buy',async({page})=>{
 await start(page);const before=await save(page);await select(page);await slot(page,1).click();await resume(page);
 await expect(page.getByTestId('defense-cart-total')).toHaveText('下訂 物資券 0 / 持有 物資券 300');
 await select(page);await slot(page,1).click();await page.evaluate(()=>{Storage.prototype.setItem=function(){throw new Error('blocked');};});
 await buy(page);await expect(page.getByTestId('defense-notice')).toHaveText('存檔失敗，未執行');
 expect(await save(page)).toEqual(before);await expect(slot(page,1)).toContainText('待購買');
});
test('touch pointer drag merges without opening removal dialog',async({browser,baseURL})=>{
 const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},baseURL});
 try{
 const page=await context.newPage();await start(page);await select(page);await slot(page,1).tap();await slot(page,2).tap();await buy(page);
 await slot(page,1).scrollIntoViewIfNeeded();await slot(page,2).scrollIntoViewIfNeeded();
 const a=(await slot(page,2).boundingBox())!,b=(await slot(page,1).boundingBox())!;
 const x=a.x+a.width/2,y=a.y+a.height/2,tx=b.x+b.width/2,ty=b.y+b.height/2;
 const cdp=await context.newCDPSession(page),before=await save(page);
 const openMerge=async()=>{
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(tx-x)*i/8,y:y+(ty-y)*i/8}]});
  await expect(page.getByTestId('defense-drag-ghost')).toBeVisible();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(page.getByTestId('defense-drag-ghost')).toHaveCount(0);
  await expect(page.getByRole('dialog',{name:'確認設備合成'})).toBeVisible();
  expect(await save(page)).toEqual(before);
 };
 await openMerge();await button(page,'取消合成').tap();await expect(page.getByRole('dialog')).toHaveCount(0);expect(await save(page)).toEqual(before);
 await openMerge();await button(page,'確認合成').tap();
 await expect(slot(page,1)).toContainText('Lv.2');await expect(slot(page,2)).toContainText('空格');
 await deferLv2Enhancement(page,1,true);
 }finally{await context.close();}
});

test('cancel selection clears every unpaid preview by either control, preserves purchases and cash',async({page})=>{
 await start(page);await select(page,'shock-tower');await slot(page,3).click();await buy(page);
 const before=await save(page);
 await select(page);await slot(page,1).click();await select(page,'shock-tower');await slot(page,2).click();
 await expect(page.getByTestId('defense-cart-total')).toHaveText('下訂 物資券 55 / 持有 物資券 280');
 await button(page,'取消選取設備').click();
 for(const n of [1,2])await expect(slot(page,n)).toContainText('空格');
 await expect(slot(page,3)).toContainText('電擊塔');
 await expect(page.getByTestId('defense-mode')).toHaveText('一般操作模式');
 await expect(page.getByTestId('defense-cart-total')).toHaveText('下訂 物資券 0 / 持有 物資券 280');
 await expect(button(page,'確認購買防禦設備')).toBeDisabled();expect(await save(page)).toEqual(before);
 await select(page);await slot(page,4).click();await slot(page,5).click();await select(page);
 for(const n of [4,5])await expect(slot(page,n)).toContainText('空格');
 await expect(page.getByTestId('defense-cart-total')).toHaveText('下訂 物資券 0 / 持有 物資券 280');expect(await save(page)).toEqual(before);
});
test('drag ghost follows pointer, ignores hit testing and clears after valid and cancelled drops',async({page})=>{
 await start(page);await select(page);await slot(page,1).click();await slot(page,2).click();await buy(page);
 await slot(page,1).scrollIntoViewIfNeeded();await slot(page,2).scrollIntoViewIfNeeded();
 const a=(await slot(page,1).boundingBox())!,b=(await slot(page,2).boundingBox())!;
 const x=a.x+a.width/2,y=a.y+a.height/2,tx=b.x+b.width/2,ty=b.y+b.height/2;
 const ghost=page.getByTestId('defense-drag-ghost');
 await page.mouse.move(x,y);await page.mouse.down();await expect(ghost).toHaveCount(0);await expect(page.getByTestId('deployment-range')).toHaveAttribute('data-mode','global');
 await page.mouse.move(tx,ty,{steps:8});await expect(ghost).toBeVisible();await expect(page.getByTestId('deployment-range')).toHaveAttribute('data-mode','global');await expect(ghost).toContainText('機槍塔');await expect(ghost).toContainText('Lv.1');
 await expect(ghost).toHaveCSS('opacity','0.62');await expect(ghost).toHaveCSS('pointer-events','none');
 const bounds=(await ghost.boundingBox())!;expect(Math.abs(bounds.x+bounds.width/2-tx)).toBeLessThan(2);expect(Math.abs(bounds.y+bounds.height/2-ty)).toBeLessThan(2);
 await page.mouse.up();await expect(ghost).toHaveCount(0);await expect(page.getByTestId('deployment-range')).toHaveCount(0);await button(page,'確認合成').click();await expect(slot(page,2)).toContainText('Lv.2');
 await deferLv2Enhancement(page,2);
 const before=await save(page);await page.mouse.move(tx,ty);await page.mouse.down();await page.mouse.move(3,3,{steps:8});await expect(ghost).toBeVisible();await page.mouse.up();await expect(ghost).toHaveCount(0);expect(await save(page)).toEqual(before);
});
