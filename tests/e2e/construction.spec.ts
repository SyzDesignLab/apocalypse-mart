import {enterDeployment,startDeployment,enterNight,finishNight} from './phaseHelpers';
import {confirmOrder} from './terminalHelpers';
import {waitCustomer,settings} from './counterHelpers';
import {deliver} from './counterHelpers';
import {finishRadio,legacyMarketRun} from './radioHelpers';
import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {build,constructionOf,type BuildAction} from '../../src/domain/construction';
import {inventoryCapacity,shelfPrice} from '../../src/domain/inventory';
import {dailyStatement,legacyOutcomeFor} from '../../src/domain/economy';
import {scheduledNoticesFor} from '../../src/domain/market';
const key='apocalypse-mart:save';
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function start(page:Page){await page.goto('/');await button(page,'開始新遊戲').click();}
async function resume(page:Page){await page.reload();await button(page,'繼續遊戲').click();}
function close(run:Run){return advanceRun({...run,phase:'midnight',trading:{...run.trading,closed:true,cart:[]}});}
async function openBuild(page:Page,target:'yard'|'gate'){const opened=page.locator('dialog.deployment-dialog[open]');if(await opened.count())await opened.getByRole('button',{name:'關閉',exact:true}).click();await page.getByTestId('deployment-'+target).click();}
async function nextDay(page:Page){
 await enterDeployment(page);await enterNight(page);
 await finishNight(page);await button(page,'開啟新的一天').click();await finishRadio(page);
}
test('independent upgrades preserve damage, capacity and stable grid levels',()=>{
 let run={...newGame(undefined,42).run,money:2000};
 run={...run,construction:{...constructionOf(run),gateHp:20}};
 expect(build(run,{kind:'upgrade',target:'yard'}).run).toBe(run);
 run=build({...run,phase:'dusk'},{kind:'upgrade',target:'yard'}).run;expect(run.inventory.level).toBe(1);expect(run.construction?.yardLevel).toBe(2);expect(run.construction?.gateHp).toBe(20);
 run=build({...run,phase:'morning'},{kind:'buyShelf'}).run;expect(inventoryCapacity(run.inventory)).toBe(11);expect(run.construction?.gateHp).toBe(20);
 run=build(run,{kind:'upgrade',target:'gate'}).run;expect(run.construction?.gateHp).toBe(80);
 run=build(run,{kind:'buyShelf'}).run;expect(inventoryCapacity(run.inventory)).toBe(12);expect(run.construction?.gateHp).toBe(80);
 run=build({...run,phase:'dusk'},{kind:'upgrade',target:'yard'}).run;run=build(run,{kind:'upgrade',target:'gate'}).run;
 expect(run.construction).toMatchObject({yardLevel:3,gateLevel:3,gateHp:160,upgrades:720+2*shelfPrice,repairs:0});expect(run.money).toBe(1280-2*shelfPrice);
 expect(build(run,{kind:'upgrade',target:'gate'}).run).toMatchObject({money:980-2*shelfPrice,construction:{gateLevel:4,gateHp:196,upgrades:1020+2*shelfPrice}});
});
test('paid partial repair clamps affordability, full repair is atomic, phase gates hold',()=>{
 const initial=newGame(undefined,42).run;const run={...initial,money:5,construction:{...constructionOf(initial),gateHp:0}};
 expect(build(run,{kind:'repair',target:'gate',points:'full'}).run).toBe(run);
 const next=build(run,{kind:'repair',target:'gate',points:10}).run;
 expect(next.money).toBe(1);expect(next.construction?.gateHp).toBe(2);expect(next.construction).not.toHaveProperty('storeHp');
 const oldRepair={...next,money:100};expect(build(oldRepair,{kind:'repair',target:'store',points:1} as unknown as BuildAction).run).toBe(oldRepair);
 expect(build(run,{kind:'buyShelf'}).run).toBe(run);
 const night={...run,phase:'night' as const};expect(build(night,{kind:'repair',target:'gate',points:1}).run).toMatchObject({money:3,construction:{gateHp:1,repairs:2}}); const paused={...night,defensePaused:true as const};expect(build(paused,{kind:'repair',target:'gate',points:1}).run).toBe(paused);expect(build(night,{kind:'upgrade',target:'gate'}).run).toBe(night);
 const dusk={...run,phase:'dusk' as const,money:200};expect(build(dusk,{kind:'repair',target:'gate',points:'full'}).run.construction?.gateHp).toBe(100);
 expect(build(run,{kind:'repair',target:'gate',points:-1}).run).toBe(run);
});
test('upgrade and repair ledger once, only repairs reduce operating profit',()=>{
 const initial=newGame(undefined,42).run;let run:Run={...initial,construction:{...constructionOf(initial),gateHp:80}};
 expect(build(run,{kind:'upgrade',target:'yard'}).run).toBe(run);
 run=build({...run,phase:'dusk'},{kind:'upgrade',target:'yard'}).run;run=build(run,{kind:'repair',target:'gate',points:10}).run;
 const statement=dailyStatement(run);expect(statement).toMatchObject({openingCash:300,construction:150,repairs:20,cashChange:-170,profit:-20,closingCash:130});
 const next=close(run);expect(next.money).toBe(130);expect(next.construction).toMatchObject({yardLevel:2,gateHp:90,upgrades:0,repairs:0});expect(next.economy.history[0]).toEqual(statement);expect(dailyStatement(next).cashChange).toBe(0);
});
test('UI construction, refresh, insufficient funds and saved daily cost',async({page})=>{
 await start(page);await enterDeployment(page);await openBuild(page,'yard');await expect(page.getByTestId('yard-cell-13')).toHaveText('未解鎖');await page.getByRole('dialog',{name:'擴建前院'}).getByRole('button',{name:'升級前院 物資券 150',exact:true}).click();
 await expect(page.getByTestId('yard-cell-18')).toHaveText('18');await expect(page.getByTestId('yard-cell-19')).toHaveText('未解鎖');
 const before=await save(page);await button(page,'升級前院 物資券 250').click();expect(await save(page)).toEqual(before);
 await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'})).toBeVisible();
 await resume(page);expect(await save(page)).toEqual(before);await nextDay(page);
 const next=await save(page);expect(next.run.economy.history[0].construction).toBe(150);expect(next.run.money).toBe(150);expect(next.run.construction.yardLevel).toBe(2);
 await resume(page);expect(await save(page)).toEqual(next);
});
test('UI repair fixture preserves damage across days and persists partial repair',async({page})=>{
 await start(page);const initial=await save(page);initial.run.construction={...constructionOf(initial.run),gateHp:10};initial.run.money=5;
 await page.evaluate(({key,initial})=>localStorage.setItem(key,JSON.stringify(initial)),{key,initial});await resume(page);
 await enterDeployment(page);await page.getByTestId('deployment-gate-repair').click();await expect(page.getByRole('dialog',{name:'大門維修'})).toBeVisible();await expect(page.getByRole('dialog',{name:'大門維修'}).getByRole('button',{name:'升級大門 物資券 120'})).toHaveCount(0);await button(page,'維修大門 最多 10 點').click();await expect(page.getByTestId('gate-hp')).toHaveText('耐久 12 / 100');
 await nextDay(page);const next=await save(page);expect(next.run.money).toBe(1);expect(next.run.construction.gateHp).toBe(12);expect(next.run.construction).not.toHaveProperty('storeHp');expect(next.run.economy.history[0].repairs).toBe(4);
 await resume(page);expect(await save(page)).toEqual(next);
});
test('day 100 runs without a cap and market announcements remain deterministic',async({page})=>{
 const initial=newGame(undefined,42);let run=initial.run;for(let d=1;d<100;d++)run=close(run);
 expect(run.day).toBe(100);expect(run.economy.history).toHaveLength(99);expect(run.finished).toBe(false);
 expect(run.market?.notices).toEqual(scheduledNoticesFor(run.seed,1,100,1,false,undefined,1));expect(run.market!.notices.length).toBeGreaterThan(0);
 const long={...initial,run};await page.goto('/');await page.evaluate(({key,long})=>localStorage.setItem(key,JSON.stringify(long)),{key,long});await resume(page);
 expect(await save(page)).toEqual(long);await nextDay(page);expect((await save(page)).run.day).toBe(101);
});
test('V9 day seven missing notice stays missing, crosses day eight and resumes schedule',async({page})=>{
 const initial=newGame(undefined,42);let run=initial.run;for(let d=1;d<7;d++)run=close(run);
 run=legacyMarketRun(run);
 const old={...initial,version:9,run};await page.goto('/');await page.evaluate(({key,old})=>localStorage.setItem(key,JSON.stringify(old)),{key,old});await resume(page);
 const migrated=await save(page);expect(migrated).toEqual({...old,version:12,run:{...run,market:{...run.market,skipDaySeven:true}}});
 await nextDay(page);const eighth=await save(page);expect(eighth.run.day).toBe(8);expect(eighth.run.market.randomFrom).toBe(8);expect(eighth.run.market.notices).toEqual(scheduledNoticesFor(run.seed,1,8,8,true,undefined,8));
 await resume(page);await nextDay(page);const ninth=await save(page);expect(ninth.run.market.notices).toEqual(scheduledNoticesFor(run.seed,1,9,8,true,undefined,8));
});
test('old V9 terminal remains historical without revival or recomputation',async({page})=>{
 const initial=newGame(undefined,42);let run=initial.run;for(let d=1;d<7;d++)run=close(run);
 run=legacyMarketRun({...run,phase:'midnight'});
 const statement=dailyStatement(run);const terminal={...initial,version:9,run:{...run,finished:true,economy:{...run.economy,history:[...run.economy.history,statement],outcome:legacyOutcomeFor(statement)}}};
 await page.goto('/');await page.evaluate(({key,terminal})=>localStorage.setItem(key,JSON.stringify(terminal)),{key,terminal});await resume(page);
 const migrated=await save(page);expect(migrated).toEqual({...terminal,version:12,run:{...terminal.run,legacyTerminal:true}});await expect(button(page,'開啟新的一天')).toHaveCount(0);await resume(page);expect(await save(page)).toEqual(migrated);
});
test('construction save failure and malformed durability cannot change the save',async({page})=>{
 await start(page);await enterDeployment(page);await openBuild(page,'yard');const before=await save(page);await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('quota');};});
 await page.getByRole('dialog',{name:'擴建前院'}).getByRole('button',{name:'升級前院 物資券 150',exact:true}).click();await expect(page.getByRole('alert')).toContainText('存檔失敗');expect(await save(page)).toEqual(before);
 await resume(page);const raw=await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)!);s.run.construction={yardLevel:1,gateLevel:1,gateHp:101,upgrades:0,repairs:0};const raw=JSON.stringify(s);localStorage.setItem(key,raw);return raw;},key);
 await page.reload();await expect(button(page,'繼續遊戲')).toBeDisabled();expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBe(raw);
});

test('both upgrade controls stay clickable when poor, share red floating feedback and never write save',async({page})=>{
 await start(page);const initial=await save(page);initial.run.money=-1;
 await page.evaluate(({key,initial})=>localStorage.setItem(key,JSON.stringify(initial)),{key,initial});await resume(page);
 await enterDeployment(page);const before=await save(page);
 for(const name of ['升級前院 物資券 150','升級大門 物資券 120']){
  await openBuild(page,name.includes('前院')?'yard':'gate');const control=page.getByRole('dialog',{name:name.includes('前院')?'擴建前院':'升級大門'}).getByRole('button',{name,exact:true});await expect(control).toBeEnabled();await expect(control).toHaveClass(/purchase-blocked/);await expect(control).toHaveCSS('opacity','0.55');
  await control.click();const warning=page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last();await expect(warning).toBeVisible();await expect(warning).toHaveCSS('color','rgb(255, 87, 87)');expect(await save(page)).toEqual(before);
 }
 const gate=page.getByRole('dialog',{name:'升級大門'}).getByRole('button',{name:'升級大門 物資券 120',exact:true});await gate.focus();await page.keyboard.press('Enter');await expect(page.getByTestId('floating-warning').filter({hasText:'物資券不足'}).last()).toBeVisible();expect(await save(page)).toEqual(before);
 await expect(page.getByTestId('floating-warning')).toHaveCount(0,{timeout:3000});
 await nextDay(page);const next=await save(page);expect(next.run.money).toBe(-1);expect(next.run.economy.history[0].construction).toBeUndefined();
});
test('upgrade automatically becomes available at exact affordability after trading',async({page})=>{
 await start(page);await button(page,'瓶裝水 加入1件').click();await confirmOrder(page);
 const initial=await save(page);initial.run.money=102;await page.evaluate(({key,initial})=>localStorage.setItem(key,JSON.stringify(initial)),{key,initial});await resume(page);
 expect(build(initial.run,{kind:'upgrade',target:'gate'}).run).toEqual(initial.run);await expect(button(page,'升級大門 物資券 120')).toHaveCount(0);
 await button(page,'開始營業').click();await page.getByTestId('shelf-water').click();await deliver(page);await waitCustomer(page);
 await settings(page);await button(page,'提前打烊').click();await button(page,'確認打烊').click();
 await startDeployment(page);await openBuild(page,'gate');const control=page.getByRole('dialog',{name:'升級大門'}).getByRole('button',{name:'升級大門 物資券 120',exact:true});await expect(control).toBeEnabled();await expect(control).not.toHaveClass(/purchase-blocked/);
 await control.click();const after=await save(page);expect(after.run.money).toBe(0);expect(after.run.construction.gateLevel).toBe(2);expect(after.run.construction.upgrades).toBe(120);
 await expect(page.getByTestId('floating-warning')).toHaveCount(0);await resume(page);expect(await save(page)).toEqual(after);
});
