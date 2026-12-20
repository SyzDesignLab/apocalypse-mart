import {expect,test,type Page} from '@playwright/test';
import {gateFloatingAmount,gateMax,gateReduction,gateRestoredHp,upgradePrice} from '../../src/config/construction';
import {build,constructionOf,gateRepairQuote,type BuildAction} from '../../src/domain/construction';
import {emptyDefense} from '../../src/domain/defense';
import {tickDefense} from '../../src/domain/defenseSession';
import {dailyStatement} from '../../src/domain/economy';
import {combatSchedule,createNightCombat,stepNightCombat,validNightCombat,type NightCombat} from '../../src/domain/nightCombat';
import {advanceRun,newGame,type Run} from '../../src/domain/session';
import {readGameSave} from '../../src/services/storage/gameSave';
import {victoryCheckpoint} from './phaseHelpers';

const key='apocalypse-mart:save';
const fresh=()=>newGame(undefined,42);
const dusk=(money=1000):Run=>{const run=fresh().run;return {...run,money,phase:'dusk',trading:{...run.trading,closed:true}};};
const gate=(run:Run,level:number,hp:number)=>({...run,construction:{...constructionOf(run),gateLevel:level,gateHp:hp}});
const paidRepair=(points:Extract<BuildAction,{kind:'repair'}>['points']):BuildAction=>({kind:'repair',target:'gate',points});
const caseSave=(run:Run)=>({...fresh(),run});
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const save=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
async function resume(page:Page,run:Run){
 await page.goto('/');
 await page.evaluate(({k,value})=>localStorage.setItem(k,JSON.stringify(value)),{k:key,value:caseSave(run)});
 await page.reload();await button(page,'繼續遊戲').click();
}

test('DEV-17 gate upgrades through level 20 preserve exact damage and existing independent assets',()=>{
 const prices=[120,200,300,360,430,520,620,750,900,1070,1290,1550,1860,2230,2670,3210,3850,4620,5550];
 const hp=[100,160,240,276,317,365,420,483,555,638,734,844,971,1117,1284,1477,1698,1953,2246,2583];
 const run=gate(dusk(100000),1,93.51);
 let state:Run=run;
 for(let level=1;level<=20;level++){
  expect(gateMax(level)).toBe(hp[level-1]);
  expect(gateReduction(level)).toBe(Math.min(60,Math.max(0,(level-3)*4)));
  expect(constructionOf(state).gateHp).toBe(hp[level-1]!-6.49);
  expect(upgradePrice('gate',level)).toBe(prices[level-1]);
  state=build(state,{kind:'upgrade',target:'gate'}).run;
 }
 expect(state.money).toBe(100000-prices.reduce((a,b)=>a+b,0));
 expect(state.construction?.upgrades).toBe(prices.reduce((a,b)=>a+b,0));
 expect(state.inventory).toBe(run.inventory);
 expect(build(state,{kind:'upgrade',target:'gate'}).run).toBe(state);
 const notEnough=gate(dusk(299),3,225.32);
 expect(build(notEnough,{kind:'upgrade',target:'gate'}).run).toBe(notEnough);
 expect(build({...notEnough,money:300},{kind:'upgrade',target:'gate'}).run).toMatchObject({money:0,construction:{gateLevel:4,gateHp:261.32,upgrades:300}});
});

test('DEV-17 repairs never overdraw, preserve precision and charge integer vouchers per actual transaction',()=>{
 const damaged=gate(dusk(41),4,255.6);
 const query=(r:Run,request:Parameters<typeof gateRepairQuote>[2])=>gateRepairQuote(constructionOf(r),r.money,request);
 expect(query(damaged,1)).toEqual({points:1,price:2});
 expect(query(damaged,10)).toEqual({points:10,price:20});
 expect(query(damaged,'full')).toEqual({points:20.4,price:41});
 expect(query({...damaged,money:39},'affordable')).toEqual({points:19,price:38});
 expect(query({...damaged,money:40},'affordable')).toEqual({points:20,price:40});
 const repaired=build(damaged,paidRepair('full')).run;
 expect(repaired).toMatchObject({money:0,construction:{gateHp:276,repairs:41}});
 expect(build(repaired,paidRepair(1)).run).toBe(repaired);
 const last=gate(dusk(1),4,275.52);
 expect(query(last,1)).toEqual({points:.48,price:1});
 expect(build(last,paidRepair(1)).run).toMatchObject({money:0,construction:{gateHp:276,repairs:1}});
 const fractional=gate(dusk(1),4,275.49);
 expect(build(fractional,paidRepair(1)).run).toBe(fractional);
 const insufficient={...damaged,money:-1};
 expect(build(insufficient,paidRepair('full')).run).toBe(insufficient);
 expect(build(last,{kind:'repair',target:'gate',points:1,quote:{points:.49,price:1}}).run).toBe(last);
 expect(build(last,paidRepair(.4)).run).toBe(last);
 expect(gateFloatingAmount(.01)).toBe(.1);
 expect(gateFloatingAmount(2.46)).toBe(2.5);
});

test('DEV-17 gate reduction uses centi-HP and counts raw and capped losses without magic healing',()=>{
 const base=createNightCombat();
 const attacking:NightCombat={...base,cursor:combatSchedule(1).length,enemies:[{id:0,kind:'walker',x:2,y:2.15,hp:10,slow:0,attackSlow:0,controlUntil:0,nextAttack:0,breachSince:null}]};
 const step=(level:number,hp:number)=>stepNightCombat(attacking,emptyDefense(),1,1,hp,undefined,level);
 expect(step(1,100).gateHp).toBe(97);
 const fourth=step(4,276);
 expect(fourth.gateHp).toBe(273.12);
 expect(fourth.combat.stats.gateDamage).toEqual({rawCents:300,afterReductionCents:288,actualCents:288});
 const last=step(20,.59);
 expect(last.gateHp).toBe(0);
 expect(last.combat.outcome).toBe('breached');
 expect(last.combat.enemies[0]?.breachSince).toBeNull();
 expect(stepNightCombat(attacking,emptyDefense(),1,1,0,undefined,20).combat.outcome).toBeNull();
 expect(last.combat.stats.gateDamage).toEqual({rawCents:300,afterReductionCents:120,actualCents:59});
 expect(last.combat.effects.find(e=>e.kind==='gateDamage')?.amount).toBe(.59);
 expect(step(20,100).gateHp).toBe(98.8);
 expect(attacking.stats.gateDamage).toEqual({rawCents:0,afterReductionCents:0,actualCents:0});
});

test('DEV-17 actual high-level breach keeps the V12 checkpoint and recovers 80% after one debit',()=>{
 const start=advanceRun(gate(dusk(302),4,2.37));
 let run=start;
 for(let ticks=0;ticks<900&&run.phase==='night';ticks++){
  run=tickDefense(run);
  if(run.phase==='night')expect(validNightCombat(run.nightCombat,run.day,1)).toBe(true);
 }
 expect(run.battleResult).toMatchObject({outcome:'breached',beforeCash:302,repairCost:201,endGateHp:0,stats:{gateDamage:{rawCents:300,afterReductionCents:288,actualCents:237}}});
 expect(run.money).toBe(101);
 expect(run.construction?.gateHp).toBe(gateRestoredHp(4));
 expect(run.construction?.gateHp).toBe(220);
 expect(tickDefense(run)).toBe(run);
 expect(dailyStatement(run)).toMatchObject({storeRestoration:201,battleGateHp:0,battleGateMax:276,battleGateActualCents:237,closingCash:101});
});

test('DEV-17 fractional battle result and daily history round trip without altering old saves',()=>{
 const init=gate(dusk(513),4,133.74);
 const night={...advanceRun(init),nightCombat:victoryCheckpoint(1)};
 const result=tickDefense(night);
 expect(result.battleResult).toMatchObject({outcome:'defended',endGateHp:133.74});
 const next=advanceRun(advanceRun(result));
 expect(next.day).toBe(2);
 expect(next.economy.history[0]).toMatchObject({battleGateHp:133.74,battleGateMax:276,battleGateRawCents:0,battleGateReducedCents:0,battleGateActualCents:0,closingCash:513});
 const archivedRun=gate(dusk(100),3,172);
 const old={...advanceRun(archivedRun),nightCombat:{...createNightCombat(),gateRules:undefined,enhancements:undefined,gateDamageCarry:.57,stats:{...createNightCombat().stats,gateDamage:undefined}}};
 const w=globalThis as typeof globalThis&{window?:Window};
 const prior=Object.getOwnPropertyDescriptor(w,'window');
 try{
  const read=(run:Run)=>{
   const raw=JSON.stringify(caseSave(run));
   Object.defineProperty(w,'window',{value:{localStorage:{getItem:()=>raw}},configurable:true});
   return {raw,result:readGameSave()};
  };
  expect(read(result).result).toMatchObject({kind:'valid',save:{run:{battleResult:{endGateHp:133.74}}}});
  expect(read(next).result).toMatchObject({kind:'valid',save:{run:{economy:{history:next.economy.history}}}});
  const archived=read(old);
  expect(archived.result).toMatchObject({kind:'valid',raw:archived.raw,save:{run:{nightCombat:{gateDamageCarry:.57},construction:{gateHp:172}}}});
  expect(read(gate(init,21,100)).result.kind).toBe('invalid');
  expect(read(gate(init,4,133.741)).result.kind).toBe('invalid');
  expect(read({...next,economy:{...next.economy,history:[{...next.economy.history[0]!,battleGateActualCents:1}]}}).result.kind).toBe('invalid');
 }finally{if(prior)Object.defineProperty(w,'window',prior);else Reflect.deleteProperty(w,'window');}
});

test('DEV-17 live night quote and fractional repair survive reload with no double charge',async({page},testInfo)=>{
 const run=advanceRun(gate(dusk(1),4,275.52));
 await resume(page,run);
 await page.getByTestId('night-gate-repair').click();
 const dialog=page.getByRole('dialog',{name:'大門維修'});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByTestId('gate-repair-quote-1')).toHaveText(/修復 0.48 點.*物資券 1/);
 const repair=dialog.getByRole('button',{name:'維修大門 1 點',exact:true});
 const bounds=await repair.boundingBox();
 expect(bounds!.x).toBeGreaterThanOrEqual(0);
 expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width+1);
 if(testInfo.project.name==='preview')await testInfo.attach('DEV-17 夜間零點四八耐久維修報價',{body:await page.screenshot(),contentType:'image/png'});
 await page.evaluate(k=>{
  const original=Storage.prototype.setItem;
  Storage.prototype.setItem=function(name,value){
   if(name===k){
    const proposed=JSON.parse(value).run;
    if(proposed.construction?.repairs===1){
     document.documentElement.dataset.failedRepairWrite=JSON.stringify({elapsed:proposed.nightCombat.elapsed,money:proposed.money,hp:proposed.construction.gateHp});
     throw new DOMException('test quota','QuotaExceededError');
    }
   }
   return original.call(this,name,value);
  };
 },key);
 await repair.click();
 const failedWrite=()=>page.evaluate(()=>JSON.parse(document.documentElement.dataset.failedRepairWrite??'null'));
 await expect.poll(failedWrite).toMatchObject({money:0,hp:276});
 const attemptedAt=(await failedWrite()).elapsed;
 // The next ordinary combat checkpoint must not dismiss the repair notice
 // or accidentally commit the transaction that the storage layer rejected.
 await expect.poll(async()=>(await save(page)).run.nightCombat.elapsed).toBeGreaterThan(attemptedAt);
 await expect(dialog.getByText('存檔失敗，維修未執行，未扣物資券',{exact:true})).toBeVisible();
 expect((await save(page)).run).toMatchObject({money:1,construction:{gateHp:275.52,repairs:0}});
 // Reload also restores the normal Storage implementation.
 await page.reload();await button(page,'繼續遊戲').click();
 await page.getByTestId('night-gate-repair').click();
 await repair.click();
 const repaired=await save(page);
 expect(repaired.run.money).toBe(0);
 expect(repaired.run.construction).toMatchObject({gateHp:276,repairs:1});
 await expect(dialog.getByText('耐久已滿')).toBeVisible();
 await dialog.getByRole('button',{name:'關閉',exact:true}).click();
 await button(page,'暫停夜晚').click();
 await page.reload();await button(page,'繼續遊戲').click();
 const reread=await save(page);
 expect(reread.run.money).toBe(0);
 expect(reread.run.construction).toMatchObject({gateLevel:4,gateHp:276,repairs:1});
 await expect(page.getByTestId('deployment-gate-hp')).toHaveAttribute('aria-valuenow','276');
});

test('DEV-17 deployment shows the level-4 quote and preserves damage after confirmation',async({page},testInfo)=>{
 await resume(page,gate(dusk(300),3,223.53));
 await page.getByTestId('deployment-gate').click();
 const dialog=page.getByRole('dialog',{name:'升級大門'});
 await expect(dialog.getByText(/耐久上限 240 → 276・減傷 0% → 4%/)).toBeVisible();
 if(testInfo.project.name==='preview')await testInfo.attach('DEV-17 黃昏大門四級報價',{body:await page.screenshot(),contentType:'image/png'});
 await dialog.getByRole('button',{name:'升級大門 物資券 300',exact:true}).click();
 await expect(dialog.getByTestId('gate-hp')).toHaveText('耐久 260 / 276');
 expect((await save(page)).run).toMatchObject({money:0,construction:{gateLevel:4,gateHp:259.53,upgrades:300}});
});
