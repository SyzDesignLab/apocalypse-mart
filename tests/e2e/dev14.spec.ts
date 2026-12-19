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
function startNight(){
 let run=advanceRun(game.run);run=settle(run,'reject').run;run={...run,feedbackPending:false};run=advanceRun(run);if(run.deploymentPending)run=advanceRun(run);
 run=advanceRun(run);expect(run.phase).toBe('night');return run;
}
function completed(){
 let run=startNight();
 for(let i=0;i<1200&&run.phase==='night';i++)run=tickDefense(run);
 expect(run.battleResult?.outcome).toBe('breached');return run;
}
function beforeBreach(){
 const finalTime=completed().battleResult!.elapsed!;
 let run=startNight();
 while(run.nightCombat!.elapsed<finalTime-1000)run=tickDefense(run);
 expect(run.phase).toBe('night');expect(run.battleResult).toBeUndefined();return {...run,defensePaused:true};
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
test('dev14 actual breach keeps the original night stage, then animates one saved charge only in settlement',async({page},testInfo)=>{
 await page.emulateMedia({reducedMotion:'no-preference'});await open(page,beforeBreach());
 const scene=page.getByTestId('night-scene'),stage=scene.locator('.night-stage'),shop=scene.getByTestId('night-shop-attack');
 await expect(scene.getByTestId('night-battle-art')).toBeVisible();
 // A marker stays only if it is literally the same stage element, not a replica.
 await stage.evaluate(el=>el.setAttribute('data-dev14-probe','original'));
 // Looking away from the shop must not hide the attack. The actual stage,
 // HUD and yard remain mounted; use the existing full-map framing if needed.
 await stage.evaluate(el=>{const r=el.getBoundingClientRect();el.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,clientX:r.left+r.width/2,clientY:r.bottom-3,bubbles:true,cancelable:true}));});
 await expect(scene.getByRole('button',{name:/全景 1.25/})).toBeVisible();
 await expect.poll(()=>stage.evaluate(el=>el.scrollTop)).toBeGreaterThan(100);
 await button(page,'繼續夜晚').click();
 await expect(shop).toBeVisible();await expect(stage).toHaveAttribute('data-dev14-probe','original');
 await expect.poll(()=>stage.evaluate(el=>el.scrollTop)).toBe(0);
 await expect(shop).toBeInViewport();
 await expect(scene).toHaveJSProperty('inert',true);
 await expect(scene.getByTestId('night-battle-art')).toBeVisible();
 await expect(scene.getByTestId('breach-flash')).toHaveCSS('animation-iteration-count','1');
 await expect(shop).toHaveCSS('animation-duration','2.5s');
 await expect(stage.locator('.deployment-world')).toHaveCSS('animation-name','none');
 await expect(scene.getByTestId('night-hud')).toContainText('物資券 300');
 await expect(page.getByTestId('battle-result')).toHaveCount(0);
 await expect(page.getByTestId('breach-voucher-particle')).toHaveCount(0);
 if(testInfo.project.name==='preview')await testInfo.attach('DEV-14 A1 原夜戰商店受擊',{body:await page.screenshot(),contentType:'image/png'});
 const saved=await save(page);expect(saved.run).toMatchObject({phase:'midnight',money:100,battleResult:{beforeCash:300,repairCost:200,pending:true}});
 await expect.poll(()=>shop.getByTestId('night-shop-damaged').evaluate(el=>getComputedStyle(el).opacity),{intervals:[50,100,100],timeout:3000}).toBe('1');
 if(testInfo.project.name==='preview')await testInfo.attach('DEV-14 A2 原夜戰商店破敗',{body:await page.screenshot(),contentType:'image/png'});
 const settlement=page.getByRole('region',{name:'商店攻陷結算'}),balance=settlement.getByTestId('battle-after');
 await expect(balance).toBeVisible();await expect(scene).toHaveCount(0);await expect(page.getByTestId('breach-flash')).toHaveCount(0);
 await expect(balance).toHaveAttribute('data-before','300');await expect(balance).toHaveAttribute('data-after','100');
 const particles=settlement.getByTestId('breach-voucher-particle');await expect(particles).toHaveCount(20);
 await expect(particles.first().locator('.voucher-wing')).toHaveCount(2);
 const displayed=()=>balance.locator('.voucher-amount>span:last-child').evaluate(el=>Number(el.textContent));
 await expect.poll(async()=>{const amount=await displayed();return amount<=190&&amount>100;},{intervals:[50,100,100],timeout:1500}).toBe(true);
 if(testInfo.project.name==='preview')await testInfo.attach('DEV-14 B 結算扣款與飛券',{body:await page.screenshot(),contentType:'image/png'});
 await expect(balance).toHaveText('物資券 100');await expect(particles).toHaveCount(0);
 await expect(settlement.getByText('物資券直接噴掉三分之二拿去修店，好在工班給力，大門已經修到80%，明天還能撐。')).toBeVisible();
 expect(await save(page)).toEqual(saved);
 await page.reload();await button(page,'繼續遊戲').click();
 await expect(settlement).toBeVisible();await expect(scene).toHaveCount(0);expect(await save(page)).toEqual(saved);
 await page.emulateMedia({reducedMotion:'reduce'});await page.reload();await button(page,'繼續遊戲').click();
 await expect(balance).toHaveText('物資券 100');await expect(particles).toHaveCount(0);await expect(page.getByTestId('breach-flash')).toHaveCount(0);expect(await save(page)).toEqual(saved);
});
test('dev14 successive live hits produce short local gate shakes and signed red damage',async({page},testInfo)=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 let run=startNight();
 for(let i=0;i<800;i++){
  const next=tickDefense(run);
  if(next.nightCombat?.effects.some(e=>e.kind==='gateDamage'))break;
  run=next;
 }
 expect(tickDefense(run).nightCombat?.effects.some(e=>e.kind==='gateDamage')).toBe(true);
 await open(page,{...run,defensePaused:true});
 const gate=page.getByTestId('gate-art'),field=page.locator('.deployment-world'),damage=page.getByTestId('damage-number').and(page.locator('[data-kind="gateDamage"]'));
 await expect(gate).not.toHaveClass(/gate-art-hit/);
 await button(page,'繼續夜晚').click();await expect(gate).toHaveClass(/gate-art-hit/);
 await expect(gate).toHaveCSS('animation-name','gate-hit-shake');await expect(field).toHaveCSS('animation-name','none');
 const firstAt=Number(await gate.getAttribute('data-hit'));expect(firstAt).toBeGreaterThan(0);
 // Verify the geometry rather than engine-dependent equivalent CSS serialization.
 const range=await gate.evaluate(el=>{const a=el.getAnimations()[0];return (a.effect as KeyframeEffect).getKeyframes().map(f=>{const m=new DOMMatrixReadOnly(String(f.transform??'none'));return {x:m.e,y:m.f,a:m.a,b:m.b,c:m.c,d:m.d};});});
 expect(Math.min(...range.map(f=>f.x))).toBe(-2);expect(Math.max(...range.map(f=>f.x))).toBe(2);
 expect(range[0].x).toBe(0);expect(range.at(-1)?.x).toBe(0);
 for(const f of range)expect({y:f.y,a:f.a,b:f.b,c:f.c,d:f.d}).toEqual({y:0,a:1,b:0,c:0,d:1});
 const hit=damage.first();await expect(hit).toHaveText(/^-[1-9]\d*$/);await expect(hit).toHaveCSS('fill','rgb(255, 157, 145)');
 if(testInfo.project.name==='preview')await testInfo.attach('DEV-14 C 大門紅色負數',{body:await page.screenshot(),contentType:'image/png'});
 await expect.poll(async()=>Number(await gate.getAttribute('data-hit')),{intervals:[50,100,100]}).toBeGreaterThan(firstAt);
 await expect(gate).toHaveCSS('animation-name','gate-hit-shake');
 await page.emulateMedia({reducedMotion:'reduce'});await expect(gate).toHaveCSS('animation-name','none');
});
test('dev14 opening night settings pauses a live battle and never resumes a manual pause',async({page},testInfo)=>{
 await open(page,{...startNight(),defensePaused:true});
 await button(page,'繼續夜晚').click();
 await expect.poll(async()=> (await save(page)).run.nightCombat.elapsed).toBeGreaterThan(0);
 const settings=page.getByRole('dialog',{name:'夜間設定'});
 await button(page,'設定').click();await expect(settings).toBeVisible();
 const paused=await save(page);expect(paused.run.defensePaused).toBe(true);
 if(testInfo.project.name==='preview')await testInfo.attach('DEV-14 D 夜間設定暫停',{body:await page.screenshot(),contentType:'image/png'});
 // The interval is 100ms; check that time, HP and other fields are unchanged across ticks.
 for(let i=0;i<3;i++)await page.evaluate(()=>new Promise<void>(r=>setTimeout(r,110)));
 expect(await save(page)).toEqual(paused);
 await settings.getByRole('button',{name:'關閉設定'}).click();
 await expect(button(page,'繼續夜晚')).toBeVisible();expect(await save(page)).toEqual(paused);
 await button(page,'設定').click();await expect(settings).toBeVisible();expect(await save(page)).toEqual(paused);
 await page.keyboard.press('Escape');await expect(settings).toHaveCount(0);expect(await save(page)).toEqual(paused);
 await button(page,'繼續夜晚').click();
 await expect.poll(async()=> (await save(page)).run.nightCombat.elapsed).toBeGreaterThan(paused.run.nightCombat.elapsed);
 await button(page,'暫停夜晚').click();const manual=await save(page);expect(manual.run.defensePaused).toBe(true);
 await button(page,'設定').click();await settings.getByRole('button',{name:'關閉設定'}).click();
 await expect(button(page,'繼續夜晚')).toBeVisible();expect(await save(page)).toEqual(manual);
});
test('dev14 reduced-motion live breach skips the night animation and shows its saved amount',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await open(page,beforeBreach());
 // Observe the entire boundary: an intervening shop attack is a failure even
 // if it disappears before the settlement assertion.
 await page.evaluate(()=>{const root=document.querySelector('.game-shell')!;const observer=new MutationObserver(()=>{if(root.querySelector('[data-testid="night-shop-attack"]'))root.setAttribute('data-unexpected-attack','true');});observer.observe(root,{childList:true,subtree:true});});
 await button(page,'繼續夜晚').click();await expect(page.getByTestId('battle-after')).toHaveText('物資券 100');
 await expect(page.locator('.game-shell')).not.toHaveAttribute('data-unexpected-attack','true');
 await expect(page.getByTestId('breach-voucher-particle')).toHaveCount(0);expect((await save(page)).run.battleResult.repairCost).toBe(200);
});
