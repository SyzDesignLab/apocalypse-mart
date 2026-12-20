import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {actDefense,tickDefense,toggleDefensePause} from '../../src/domain/defenseSession';
import {combatTotals,createNightCombat,validNightCombat,waveSchedule,zombieCatalog,zombieSpec,type NightCombat} from '../../src/domain/nightCombat';
import {constructionOf} from '../../src/domain/construction';
import {dailyStatement} from '../../src/domain/economy';
import {enterDeployment,enterNight} from './phaseHelpers';
import {finishRadio} from './radioHelpers';
import {readGameSave} from '../../src/services/storage/gameSave';
const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const dusk=(money=1000):Run=>{const run=newGame(undefined,42).run;return {...run,money,phase:'dusk',trading:{...run.trading,closed:true}};};
function complete(run:Run,steps:1|2){
 let n=run;
 for(let i=0;i<1200&&n.phase==='night';i++){
  n=tickDefense(n,steps);
  if(n.phase==='night')expect(validNightCombat(n.nightCombat,n.day,constructionOf(n).yardLevel)).toBe(true);
 }
 expect(n.phase).toBe('midnight');return n;
}
test('night combat real day-one victory has identical one- and two-step results',()=>{
 const bought=actDefense(dusk(),{kind:'purchase',orders:Array.from({length:8},(_,i)=>({slot:i+1,type:'prototype-turret'}))}).run;
 const start=advanceRun(bought);expect(start.nightCombat).toEqual(createNightCombat());expect(advanceRun(start)).toBe(start);
 const a=complete(start,1),b=complete(start,2);expect(a).toEqual(b);
 const report=a.battleResult!;expect(report.outcome).toBe('defended');expect(report.stats).toBeDefined();expect(report.repairCost).toBe(0);expect(a.money).toBe(bought.money);expect(a.nightCombat).toBeUndefined();
 const stats=report.stats!,totals=combatTotals(stats),expected=waveSchedule(1);
 expect(totals.appeared).toBe(expected.length);expect(totals.killed).toBe(expected.length);expect(totals.killRate).toBe(1);
 expect(totals.damage).toBe(expected.reduce((n,e)=>n+zombieSpec(e.kind,1).hp,0));
 expect(stats.killsByTower).toEqual({'prototype-turret':expected.length});
 const attributed=Object.values(stats.sourceLedger??{});
 expect(attributed.length).toBeGreaterThan(0);expect(attributed.every(s=>s.type==='prototype-turret')).toBe(true);
 expect(attributed.reduce((sum,s)=>sum+s.kills,0)).toBe(expected.length);
 expect(attributed.reduce((sum,s)=>sum+s.damage,0)).toBe(totals.damage);
 for(const z of zombieCatalog)expect(stats.killed[z.id]??0).toBe(expected.filter(e=>e.kind===z.id).length);
 expect(report.endGateHp).toBe(constructionOf(a).gateHp);expect(dailyStatement(a).defenseResult).toBe(1);
});
test('archived night combat breach progresses from actual gate damage to entrance, charges once and retains assets',()=>{
 const fresh=advanceRun(dusk(300));
 const {gateRules:_gateRules,enhancements:_enhancements,stats,...night}=fresh.nightCombat!;
 const {gateDamage:_gateDamage,...legacyStats}=stats;
 const initial={...fresh,nightCombat:{...night,stats:legacyStats}};
 let run:Run=initial,gateBroken=false,entry=false;
 for(let i=0;i<1200&&run.phase==='night';i++){
  const next=tickDefense(run);
  if(next.phase==='night'){expect(validNightCombat(next.nightCombat,next.day,constructionOf(next).yardLevel)).toBe(true);if(constructionOf(next).gateHp===0)gateBroken=true;if(next.nightCombat!.enemies.some(e=>e.breachSince!==null)){expect(gateBroken).toBe(true);entry=true;expect(next.nightCombat!.enemies.filter(e=>e.breachSince!==null).every(e=>e.x===3&&e.y===0)).toBe(true);}}
  run=next;
 }
 expect(gateBroken&&entry).toBe(true);expect(run.phase).toBe('midnight');expect(run.battleResult).toMatchObject({outcome:'breached',repairCost:200,beforeCash:300,endGateHp:0});expect(run.money).toBe(100);expect(constructionOf(run).gateHp).toBe(80);expect(run.inventory).toEqual(initial.inventory);expect(run.finished).toBe(false);expect(tickDefense(run)).toBe(run);
 const confirmed=advanceRun(run),settled=advanceRun(confirmed);expect(settled.money).toBe(100);expect(settled.economy.history[0]).toMatchObject({defenseResult:0,storeRestoration:200,cashChange:-200,profit:-200});expect(settled.day).toBe(2);expect(settled.battleResult).toBeUndefined();
});
test('night combat purchases movement merging cooldowns and pause preserve effective statistics',()=>{
 let run=advanceRun(actDefense(dusk(),{kind:'purchase',orders:[{slot:1,type:'prototype-turret'},{slot:2,type:'prototype-turret'},{slot:6,type:'mortar-tower'},{slot:12,type:'shock-tower'}]}).run);
 for(let i=0;i<100;i++){run=tickDefense(run);if((run.nightCombat?.cooldown[1]??0)>(run.nightCombat?.elapsed??0))break;}
 expect(run.phase).toBe('night');const before=run.nightCombat!,cash=run.money;expect(before.cooldown[1]).toBeGreaterThan(before.elapsed);
 run=actDefense(run,{kind:'move',from:1,to:3}).run;expect(run.money).toBe(cash);expect(run.nightCombat!.cooldown[3]).toBe(before.cooldown[1]);expect(run.nightCombat!.cooldown[1]).toBeUndefined();expect(run.nightCombat!.stats).toEqual(before.stats);
 const mergeCooldown=Math.max(run.nightCombat!.cooldown[3]??run.nightCombat!.elapsed,run.nightCombat!.cooldown[2]??run.nightCombat!.elapsed);
 run=actDefense(run,{kind:'merge',from:3,to:2}).run;expect(run.nightCombat!.cooldown[2]).toBe(mergeCooldown);expect(run.nightCombat!.stats.merges).toBe(1);expect(run.money).toBe(cash);
 run=actDefense(run,{kind:'purchase',orders:[{slot:3,type:'shock-tower'}]}).run;expect(run.nightCombat!.stats.purchases).toBe(1);expect(run.money).toBe(cash-20);
 const paused=toggleDefensePause(run);expect(tickDefense(paused,2)).toBe(paused);expect(actDefense(paused,{kind:'sell',slot:2}).run).toBe(paused);expect(actDefense(paused,{kind:'move',from:2,to:1}).run).toBe(paused);
 const resumed=toggleDefensePause(paused);expect(resumed.nightCombat).toEqual(run.nightCombat);
 expect(validNightCombat({...resumed.nightCombat,cursor:999},1,1)).toBe(false);
 expect(validNightCombat({...resumed.nightCombat,stats:{...resumed.nightCombat!.stats,killed:{walker:999}}},1,1)).toBe(false);
});
test('night combat UI real timer, pause and camera, saved result and daily settlement',async({page})=>{
 test.setTimeout(90000);
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');await button(page,'開始新遊戲').click();await enterDeployment(page);
 await page.getByTestId('defense-select-prototype-turret').click();for(let i=1;i<=8;i++)await page.getByTestId('defense-slot-'+i).click();
 await button(page,'確認購買防禦設備').click();await enterNight(page);await expect(page.getByTestId('night-hud')).toBeVisible();await expect(page.getByRole('button',{name:'部署完成'})).toHaveCount(0);await expect(page.getByTestId('deployment-yard')).toHaveCount(0);await expect(page.getByTestId('deployment-gate-repair')).toHaveCount(0);
 const art=page.getByTestId('night-battle-art');
 const artAligned=()=>art.evaluate(el=>{
  const svg=el as unknown as SVGSVGElement,rect=svg.getBoundingClientRect(),world=svg.parentElement!;
  const a=world.querySelector<HTMLElement>('[data-defense-slot="1"]')!.getBoundingClientRect(),b=world.querySelector<HTMLElement>('[data-defense-slot="2"]')!.getBoundingClientRect(),pitch=b.left-a.left,view=svg.viewBox.baseVal;
  return pitch>0&&view.width>0&&view.height>0
   &&Math.abs(view.x-(rect.left-a.left)/pitch)<.05&&Math.abs(view.y-(rect.top-a.top)/pitch)<.05
   &&Math.abs(view.width-rect.width/pitch)<.05&&Math.abs(view.height-rect.height/pitch)<.05;
 });
 // The layer must exist on first entry, before any interaction can trigger remeasurement.
 await expect(art).toBeVisible();await expect.poll(artAligned).toBe(true);
 await button(page,'暫停夜晚').click();const paused=await save(page);await page.waitForTimeout(300);expect(await save(page)).toEqual(paused);
 await page.getByTestId('defense-slot-1').click();await expect(page.getByRole('dialog',{name:'設備詳情'})).toBeVisible();await expect(page.getByRole('button',{name:/出售設備/})).toHaveCount(0);await button(page,'關閉設備詳情').click();
 const hud=page.getByTestId('night-hud'),stage=page.locator('.night-stage'),before=await hud.boundingBox();
 const zoomBounds=(await stage.boundingBox())!;await stage.dispatchEvent('wheel',{deltaY:-100,clientX:zoomBounds.x+zoomBounds.width/2,clientY:zoomBounds.y+zoomBounds.height/2,bubbles:true,cancelable:true});await expect(page.getByRole('button',{name:'全景 1.25×'})).toBeVisible();expect(await hud.boundingBox()).toEqual(before);
 expect(await stage.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);await expect.poll(artAligned).toBe(true);
 await button(page,'全景 1.25×').click();await expect(page.getByRole('button',{name:'全景 1.00×'})).toBeVisible();
 const bounds=(await stage.boundingBox())!,x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
 await stage.dispatchEvent('pointerdown',{pointerId:31,pointerType:'touch',button:0,clientX:x-30,clientY:y,isPrimary:true,bubbles:true});
 await stage.dispatchEvent('pointerdown',{pointerId:32,pointerType:'touch',button:0,clientX:x+30,clientY:y,isPrimary:false,bubbles:true});
 await stage.dispatchEvent('pointermove',{pointerId:32,pointerType:'touch',clientX:x+90,clientY:y,bubbles:true});
 await expect(page.getByRole('button',{name:'全景 2.00×'})).toBeVisible();
 await stage.dispatchEvent('pointerup',{pointerId:31,pointerType:'touch',clientX:x-30,clientY:y,bubbles:true});await stage.dispatchEvent('pointerup',{pointerId:32,pointerType:'touch',clientX:x+90,clientY:y,bubbles:true});
 await button(page,'全景 2.00×').click();expect(await save(page)).toEqual(paused);
 await page.reload();await button(page,'繼續遊戲').click();expect(await save(page)).toEqual(paused);await expect(art).toBeVisible();await expect.poll(artAligned).toBe(true);
 await page.clock.install();await button(page,'戰鬥速度').click();await expect(button(page,'戰鬥速度')).toHaveText('2×');await button(page,'繼續夜晚').click();
 await page.clock.runFor(2400);await expect.poll(async()=>{const s=await save(page);return s.run.nightCombat?.stats.appeared.walker??0;}).toBeGreaterThan(0);await expect(art).toBeVisible();await expect.poll(artAligned).toBe(true);
 await page.clock.runFor(24000);await expect(page.getByTestId('battle-result')).toBeVisible();await expect(page.getByRole('heading',{name:'防禦成功'})).toBeVisible();await expect(page.getByTestId('combat-kills')).toHaveText(String(waveSchedule(1).length));
 const schedule=waveSchedule(1),totalDamage=schedule.reduce((n,e)=>n+zombieSpec(e.kind,1).hp,0);
 const checkAttribution=async()=>{
  await expect(page.getByTestId('combat-damage-mortar-tower')).toHaveText('0 ・0% ・擊殺 0');
  await expect(page.getByTestId('combat-damage-shock-tower')).toHaveText('0 ・0% ・擊殺 0');
  await expect(page.getByTestId('combat-damage-prototype-turret')).toHaveText(totalDamage+' ・100% ・擊殺 '+schedule.length);
 };
 await checkAttribution();
 const result=await save(page);expect(result.run.money).toBe(20);expect(result.run.battleResult.stats.killed).toEqual(result.run.battleResult.stats.appeared);expect(result.run.nightCombat).toBeUndefined();
 expect(result.run.battleResult.stats.killsByTower).toEqual({'prototype-turret':schedule.length});
 await page.reload();await button(page,'繼續遊戲').click();expect(await save(page)).toEqual(result);await checkAttribution();await button(page,'進入每日結算').click();
 const summary=page.getByTestId('daily-summary');await expect(summary).toBeVisible();await expect(summary).toContainText('DAY 1');await expect(summary).toContainText('12:00 AM');await expect(page.getByRole('region',{name:'財務結算'})).toHaveCount(0);await button(page,'查看完整財務').click();await expect(page.getByTestId('cash-change')).toHaveText('物資券 -280');await expect(page.getByTestId('daily-profit')).toHaveText('物資券 0');await button(page,'收合完整財務').click();await expect(page.getByRole('region',{name:'財務結算'})).toHaveCount(0);
 await button(page,'開啟新的一天').click();await page.clock.runFor(100);await finishRadio(page);const tomorrow=await save(page);expect(tomorrow.run.day).toBe(2);expect(tomorrow.run.money).toBe(20);expect(tomorrow.run.economy.history[0]).toMatchObject({defenseResult:1,defensePurchased:280,cashChange:-280,profit:0});
});
test('night combat save failure stops ticks and malformed checkpoint cannot be resumed',async({page})=>{
 const g=newGame(undefined,42),run=advanceRun({...g.run,phase:'dusk',trading:{...g.run.trading,closed:true}});
 await page.goto('/');await page.evaluate(({key,g,run})=>localStorage.setItem(key,JSON.stringify({...g,run})),{key,g,run});
 await page.reload();await button(page,'繼續遊戲').click();
 const before=await page.evaluate(key=>{const raw=localStorage.getItem(key);const original=Storage.prototype.setItem;Object.assign(window,{restoreCombatSave:()=>{Storage.prototype.setItem=original;}});Storage.prototype.setItem=()=>{throw Error('quota')};return raw;},key);
 await expect(page.getByRole('alert')).toContainText('存檔失敗');await expect(button(page,'存檔失敗，重新嘗試戰鬥')).toBeVisible();await page.waitForTimeout(300);expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBe(before);
 await page.evaluate(()=>{(window as unknown as {restoreCombatSave:()=>void}).restoreCombatSave();});
 await button(page,'存檔失敗，重新嘗試戰鬥').click();await expect.poll(async()=>(await save(page)).run.nightCombat.elapsed).toBeGreaterThan(JSON.parse(before!).run.nightCombat.elapsed);
 await button(page,'暫停夜晚').click();const bad=await save(page);bad.run.nightCombat.cursor=999;await page.evaluate(({key,bad})=>localStorage.setItem(key,JSON.stringify(bad)),{key,bad});await page.reload();await expect(button(page,'繼續遊戲')).toBeDisabled();expect(await save(page)).toEqual(bad);
});
test('night combat dawn uses exactly two audible clock cue events and retains settled day',async({page})=>{
 test.setTimeout(30000);
 const g=newGame(undefined,42),run={...g.run,phase:'midnight',trading:{...g.run.trading,closed:true}};
 await page.goto('/');await page.evaluate(({key,g,run})=>localStorage.setItem(key,JSON.stringify({...g,run})),{key,g,run});await page.reload();await button(page,'繼續遊戲').click();
 await page.evaluate(()=>{const cues:unknown[]=[];Object.assign(window,{dawnCues:cues});window.addEventListener('apocalypse:clock-chime',event=>cues.push((event as CustomEvent).detail));});
 await button(page,'開啟新的一天').click();await expect(page.getByTestId('dawn-clock')).toHaveAttribute('aria-label','DAY 2 04:00 AM');await expect(page.getByTestId('market-radio')).toBeVisible({timeout:10000});
 expect(await page.evaluate(()=>(window as unknown as {dawnCues:unknown[]}).dawnCues)).toEqual([{day:2,index:1,time:'04:00 AM'},{day:2,index:2,time:'04:00 AM'}]);const pending=await save(page);expect(pending.run.day).toBe(2);expect(pending.run.economy.history).toHaveLength(1);await finishRadio(page);expect((await save(page)).run.economy.history).toEqual(pending.run.economy.history);
});
test('night combat camera pans diagonally, repair works live, and controls stay fixed',async({page})=>{
 const g=newGame(undefined,42);
 const run=advanceRun({...dusk(300),construction:{...constructionOf(g.run),gateHp:50}});
 await page.goto('/');await page.evaluate(({key,g,run})=>localStorage.setItem(key,JSON.stringify({...g,run})),{key,g,run});await page.reload();await button(page,'繼續遊戲').click();
 const repair=page.getByTestId('night-gate-repair');await expect(repair).toBeEnabled();await repair.click();
 const dialog=page.getByRole('dialog',{name:'大門維修'});await expect(dialog).toBeVisible();
 await dialog.getByRole('button',{name:'維修大門 最多 10 點',exact:true}).click();
 await expect.poll(async()=>(await save(page)).run.construction.gateHp).toBe(60);
 const repaired=await save(page);expect(repaired.run.money).toBe(280);expect(repaired.run.construction.repairs).toBe(20);
 await dialog.getByRole('button',{name:'關閉',exact:true}).click();await button(page,'暫停夜晚').click();await expect(repair).toBeDisabled();
 const stage=page.locator('.night-stage'),hud=page.getByTestId('night-hud'),palette=page.locator('.defense-palette'),rect=(await stage.boundingBox())!,x=rect.x+rect.width/2,y=rect.y+rect.height/2;
 const fixed=[await hud.boundingBox(),await palette.boundingBox()],saved=await save(page);
 await expect(button(page,'放大戰場')).toHaveCount(0);await expect(button(page,'縮小戰場')).toHaveCount(0);
 for(let i=0;i<4;i++)await stage.dispatchEvent('wheel',{deltaY:-100,clientX:x,clientY:y,bubbles:true,cancelable:true});
 await expect(button(page,'全景 2.44×')).toBeVisible();
 await stage.evaluate(e=>{e.scrollLeft=0;e.scrollTop=0;});
 const scroll=()=>stage.evaluate(e=>[e.scrollLeft,e.scrollTop]);
 await stage.dispatchEvent('pointerdown',{pointerId:51,pointerType:'touch',button:0,clientX:x,clientY:y,isPrimary:true,bubbles:true});
 await stage.dispatchEvent('pointermove',{pointerId:51,pointerType:'touch',clientX:x-60,clientY:y-60,bubbles:true});
 await stage.dispatchEvent('pointerup',{pointerId:51,pointerType:'touch',clientX:x-60,clientY:y-60,bubbles:true});
 const forward=await scroll();expect(forward[0]).toBeGreaterThan(0);expect(forward[1]).toBeGreaterThan(0);
 await stage.dispatchEvent('pointerdown',{pointerId:52,pointerType:'touch',button:0,clientX:x-60,clientY:y-60,isPrimary:true,bubbles:true});
 await stage.dispatchEvent('pointermove',{pointerId:52,pointerType:'touch',clientX:x,clientY:y,bubbles:true});
 await stage.dispatchEvent('pointerup',{pointerId:52,pointerType:'touch',clientX:x,clientY:y,bubbles:true});
 const backward=await scroll();expect(backward[0]).toBeLessThan(forward[0]!);expect(backward[1]).toBeLessThan(forward[1]!);
 // Two-finger translation when already at the zoom limit.
 await stage.dispatchEvent('wheel',{deltaY:-100,clientX:x,clientY:y,bubbles:true,cancelable:true});
 await expect(button(page,'全景 2.50×')).toBeVisible();
 await stage.evaluate(e=>{e.scrollLeft=0;e.scrollTop=0;});
 await stage.dispatchEvent('pointerdown',{pointerId:53,pointerType:'touch',button:0,clientX:x-20,clientY:y,isPrimary:true,bubbles:true});
 await stage.dispatchEvent('pointerdown',{pointerId:54,pointerType:'touch',button:0,clientX:x+20,clientY:y,isPrimary:false,bubbles:true});
 await stage.dispatchEvent('pointermove',{pointerId:53,pointerType:'touch',clientX:x-60,clientY:y-40,bubbles:true});
 await stage.dispatchEvent('pointermove',{pointerId:54,pointerType:'touch',clientX:x-20,clientY:y-40,bubbles:true});
 await stage.dispatchEvent('pointerup',{pointerId:53,pointerType:'touch',clientX:x-60,clientY:y-40,bubbles:true});
 await stage.dispatchEvent('pointerup',{pointerId:54,pointerType:'touch',clientX:x-20,clientY:y-40,bubbles:true});
 const diagonal=await scroll();expect(diagonal[0]).toBeGreaterThan(0);expect(diagonal[1]).toBeGreaterThan(0);
 expect([await hud.boundingBox(),await palette.boundingBox()]).toEqual(fixed);expect(await save(page)).toEqual(saved);
});
// The model-1 checkpoint uses its original wire shape, not a copy of today's
// constructor: its lack of model, rules and derived gate stats is significant.
function modelOneEquipmentCheckpoint():Run{
 const run=advanceRun({...dusk(),defense:{purchased:0,sold:0,units:[{slot:1,type:'mortar-tower',level:2,hp:160,paidCost:120}]}});
 const legacy:NightCombat={elapsed:0,cursor:0,wave:0,enemies:[],cooldown:{},stats:{appeared:{},killed:{},damage:{},controlled:[],purchases:0,merges:0},effects:[],outcome:null};
 return {...run,nightCombat:legacy,defensePaused:true};
}
test('night combat serialized original model-1 mortar checkpoint loads; mixed generations are rejected',()=>{
 const checkpoint=modelOneEquipmentCheckpoint();
 const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
 try{
  const read=(nightCombat:NightCombat)=>{
   const raw=JSON.stringify({...newGame(undefined,42),run:{...checkpoint,nightCombat}});
   Object.defineProperty(globalThis,'window',{value:{localStorage:{getItem:()=>raw}},configurable:true});
   return {raw,result:readGameSave()};
  };
  const original=read(checkpoint.nightCombat!);
  expect(original.result).toMatchObject({kind:'valid',raw:original.raw,save:{run:checkpoint}});
  const hybrid:NightCombat={...checkpoint.nightCombat!,gateRules:17,stats:{...checkpoint.nightCombat!.stats,gateDamage:{rawCents:0,afterReductionCents:0,actualCents:0}}};
  expect(read(hybrid).result.kind).toBe('invalid');
 }finally{
  if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);
  else Reflect.deleteProperty(globalThis,'window');
 }
});
test('night combat loaded legacy model equipment details show actual saved battle damage',async({page})=>{
 const g=newGame(undefined,42),checkpoint=modelOneEquipmentCheckpoint();
 await page.goto('/');await page.evaluate(({key,g,checkpoint})=>localStorage.setItem(key,JSON.stringify({...g,run:checkpoint})),{key,g,checkpoint});await page.reload();await button(page,'繼續遊戲').click();
 await page.getByTestId('defense-slot-1').click();
 await expect(page.getByTestId('equipment-info')).toContainText('傷害 48');
 expect((await save(page)).run.nightCombat).toEqual(checkpoint.nightCombat);
});

test('night combat floating damage follows target, is independent per hit and freezes with pause',async({page})=>{
 const g=newGame(undefined,42);
 let run=advanceRun(actDefense(dusk(),{kind:'purchase',orders:[{slot:1,type:'prototype-turret'}]}).run);
 for(let i=0;i<250&&run.phase==='night'&&!run.nightCombat?.effects.some(e=>e.kind==='damage');i++)run=tickDefense(run);
 expect(run.nightCombat?.effects.some(e=>e.kind==='damage')).toBe(true);
 run={...run,defensePaused:true};
 await page.goto('/');await page.evaluate(({key,g,run})=>localStorage.setItem(key,JSON.stringify({...g,run})),{key,g,run});await page.reload();await button(page,'繼續遊戲').click();
 const number=page.getByTestId('damage-number').first();
 await expect(number).toBeVisible();await expect(number).toHaveText(String(run.nightCombat!.effects.find(e=>e.kind==='damage')!.amount));
 const y=await number.getAttribute('y');await page.waitForTimeout(300);expect(await number.getAttribute('y')).toBe(y);
 expect((await save(page)).run.nightCombat.elapsed).toBe(run.nightCombat!.elapsed);
});

test('night combat DEV-16 equipment details show actual level growth and armor pierce on desktop and mobile',async({page})=>{
 const g=newGame(undefined,42);
 const run={...advanceRun({...dusk(),defense:{purchased:0,sold:0,units:[{slot:1,type:'prototype-turret',level:4,hp:100,paidCost:0}]}}),defensePaused:true as const};
 await page.goto('/');await page.evaluate(({key,g,run})=>localStorage.setItem(key,JSON.stringify({...g,run})),{key,g,run});
 await page.reload();await button(page,'繼續遊戲').click();await page.getByTestId('defense-slot-1').click();
 const details=page.getByTestId('equipment-info');
 await expect(details).toContainText('傷害 3.46');await expect(details).toContainText('攻擊間隔 0.318 秒');await expect(details).toContainText('基礎穿甲 4.5%');
 expect((await save(page)).run.nightCombat.rules).toBe(16);
});
