import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run,type GameSave} from '../../src/domain/session';
import {tickDefense} from '../../src/domain/defenseSession';
import {dailyStatement} from '../../src/domain/economy';
import {combatTotals} from '../../src/domain/nightCombat';
import {settle} from '../../src/domain/checkout';
import {validDevSave} from '../../src/services/storage/gameSave';

const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const game=newGame(undefined,42);
function completed(){
 let run=advanceRun(game.run);run=settle(run,'reject').run;run={...run,feedbackPending:false};run=advanceRun(run);if(run.deploymentPending)run=advanceRun(run);
 run=advanceRun(run);
 for(let i=0;i<1200&&run.phase==='night';i++)run=tickDefense(run);
 expect(run.battleResult?.outcome).toBe('breached');return run;
}
async function open(page:Page,run:Run){
 await page.goto('/');await page.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify(g)),{key,g:{...game,run}});await page.reload();await button(page,'繼續遊戲').click();
}
test('dev14 historical snapshots preserve actual counts and validate optional legacy groups',()=>{
 const run=completed(),s=dailyStatement(run),total=combatTotals(run.battleResult!.stats!);
 expect(s).toMatchObject({customers:1,transactions:0,dissatisfied:1,defenseResult:0,battleKilled:total.killed,battleAppeared:total.appeared,battleDamageTenths:Math.round(total.damage*10),battleGateHp:0,storeRestoration:200});
 const next=advanceRun(advanceRun(run));expect(next.economy.history).toEqual([s]);expect(next.battleResult).toBeUndefined();
 const dev:GameSave={...game,run:{...next,devTest:true}};expect(validDevSave(dev)).toBe(true);
 const old={...s};for(const k of Object.keys(old))if(k.startsWith('battle')||['customers','expectedCustomers','transactions','verySatisfied','satisfied','neutral','dissatisfied'].includes(k))delete (old as unknown as Record<string,unknown>)[k];
 expect(validDevSave({...dev,run:{...dev.run,economy:{...dev.run.economy,history:[old]}}})).toBe(true);
 for(const bad of [{...s,transactions:2},{...s,battleKilled:s.battleAppeared!+1},{...s,customers:undefined}]){
  expect(validDevSave({...dev,run:{...dev.run,economy:{...dev.run.economy,history:[bad]}}})).toBe(false);
 }
});
test('dev14 survivor history and settings are available in the left tablet without mutating the save',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 const next=advanceRun(advanceRun(completed())),run=advanceRun(next);expect(run.phase).toBe('day');
 await open(page,run);const before=await save(page);
 await expect(page.locator('.day-toolbar')).toHaveCount(0);await expect(button(page,'設定')).toHaveCount(0);
 await page.getByTestId('terminal-dock').click();await button(page,'SURVIVOR LOG').click();const app=page.getByTestId('survivor-history');
 await expect(app).toBeVisible();await app.getByTestId('history-day-1').click();
 await expect(app).toContainText('1 / '+game.run.trading.orderIds.length+' 位');await expect(app).toContainText('不滿意');
 await button(page,'收入支出').click();await expect(app).toContainText('總現金支出');await expect(app).toContainText('店面修繕費');
 await button(page,'戰報').click();await expect(app).toContainText('防禦失敗');await expect(app).toContainText('擊殺 / 出現');
 await button(page,'返回列表').click();await button(page,'關閉 SURVIVOR LOG').click();
 await button(page,'設定').click();const settings=page.getByRole('dialog',{name:'營業設定'});
 await expect(settings).toBeVisible();await expect(settings.getByRole('button',{name:'關閉設定'})).toBeVisible();
 const heights=await settings.locator(':scope > .action').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().height));expect(heights.length).toBe(3);expect(Math.max(...heights)-Math.min(...heights)).toBeLessThan(1);
 await settings.getByRole('button',{name:'關閉設定'}).click();await button(page,'關閉末日終端').click();await expect(page.getByTestId('terminal-overlay')).toHaveCount(0);expect(await save(page)).toEqual(before);
});
test('dev14 breach sequence flashes once and counts down from saved balance with red flying tickets',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});const run=completed();await open(page,run);
 const saved=await save(page);
 await expect(page.getByTestId('breach-attack-world')).toBeVisible();await expect(page.getByTestId('breach-flash')).toHaveCSS('animation-duration','2.5s');
 const balance=page.getByTestId('battle-after');await expect(balance).toBeVisible();await expect(balance).toHaveAttribute('data-before','300');await expect(balance).toHaveAttribute('data-after','100');
 await expect(page.getByTestId('breach-voucher-particle')).toHaveCount(20);
 await expect.poll(async()=>Number(await balance.locator('.voucher-amount>span:last-child').textContent())).toBeLessThan(300);
 await expect(balance).toHaveText('物資券 100');await expect(page.getByTestId('breach-voucher-particle')).toHaveCount(0);
 await expect(page.getByText('物資券直接噴掉三分之二拿去修店，好在工班給力，大門已經修到80%，明天還能撐。')).toBeVisible();
 expect(await save(page)).toEqual(saved);
 await page.emulateMedia({reducedMotion:'reduce'});await page.reload();await button(page,'繼續遊戲').click();await expect(balance).toHaveText('物資券 100');await expect(page.getByTestId('breach-flash')).toHaveCount(0);expect(await save(page)).toEqual(saved);
});
test('dev14 gate shakes only on actual gate damage and settles without moving battle field',async({page})=>{
 let run=advanceRun({...game.run,phase:'dusk',trading:{...game.run.trading,closed:true}});
 for(let i=0;i<800&&run.phase==='night'&&!run.nightCombat?.effects.some(e=>e.kind==='gateDamage');i++)run=tickDefense(run);
 expect(run.nightCombat?.effects.some(e=>e.kind==='gateDamage')).toBe(true);
 await open(page,{...run,defensePaused:true});
 const gate=page.getByTestId('gate-art');await expect(gate).toHaveClass(/gate-art-hit/);
 await expect(gate).toHaveCSS('animation-name','gate-hit-shake');await expect(page.locator('.deployment-world')).not.toHaveCSS('animation-name','gate-hit-shake');
 // Browsers may serialize translateX as translate or a matrix; verify the
 // actual geometry, not the equivalent transform string spelling.
 const range=await gate.evaluate(el=>{const a=el.getAnimations()[0];return (a.effect as KeyframeEffect).getKeyframes().map(f=>{const m=new DOMMatrixReadOnly(String(f.transform??'none'));return {x:m.e,y:m.f,a:m.a,b:m.b,c:m.c,d:m.d};});});
 expect(Math.min(...range.map(f=>f.x))).toBe(-2);expect(Math.max(...range.map(f=>f.x))).toBe(2);
 expect(range[0].x).toBe(0);expect(range.at(-1)?.x).toBe(0);
 for(const f of range)expect({y:f.y,a:f.a,b:f.b,c:f.c,d:f.d}).toEqual({y:0,a:1,b:0,c:0,d:1});
 await page.emulateMedia({reducedMotion:'reduce'});await expect(gate).toHaveCSS('animation-name','none');
});
