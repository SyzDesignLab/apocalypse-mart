import {expect,test,type Page} from '@playwright/test';
import {advanceRun,marketDay,newGame,type Run} from '../../src/domain/session';
import {debtAndRecovery,arena,plans,playCampaign,sampleDays} from './helpers/dev20Balance';
import {initialEconomy} from '../../src/domain/economy';
import {tickDefense,toggleDefensePause} from '../../src/domain/defenseSession';
import {validNightCombat,zombieSpec,waveSchedule} from '../../src/domain/nightCombat';
import {readGameSave,SAVE_KEY} from '../../src/services/storage/gameSave';

for(const seed of [7,42,1337,29,2026,2027])test('DEV-20 deterministic DAY100 campaign seed '+seed,()=>{
  const c=playCampaign(seed,'resilient');
  expect(c.samples.map(x=>x.day)).toEqual([...sampleDays]);
  expect(c.outcome).toBeNull();
  expect(c.breaches).toBeLessThanOrEqual(3);
  expect(c.endingCash).toBeGreaterThanOrEqual(75);
  const final=c.samples.at(-1)!;
  expect(final).toMatchObject({day:100,outcome:'defended',scheduled:300,appeared:300,killed:300});
  expect(final.gateEnd).toBeGreaterThan(0);
  expect(c.totalOperatingProfit).toBe(c.totalSales+c.totalTips-c.totalCOGS-c.totalWaste);
  expect(c.totalCOGS).toBeGreaterThan(0);
  expect(c.totalProcessingFees).toBeGreaterThan(0);
  expect(final.cashChange).toBe(final.closingCash-final.openingCash);
  expect(final.inventoryValue).toBeGreaterThan(0);
});
test('DEV-20 measuring full scheduled pressure distinguishes low investment and expensive tests',()=>{
 const low=arena(100,plans.find(p=>p.id==='low')!),high=arena(100,plans.find(p=>p.id==='high')!);
 expect(low.outcome).toBe('breached');expect(low.appeared).toBeLessThan(low.scheduled);
 expect(low.scheduledKillRate).toBeLessThan(low.killRate);
 expect(high).toMatchObject({outcome:'defended',killed:300,appeared:300,scheduled:300});
 expect(high.boardCost).toBeLessThanOrEqual(high.budget);
 expect(high.towers.reduce((sum,t)=>sum+t.kills,0)).toBe(300);
 expect(high.peakEnemies).toBeLessThanOrEqual(300);
 expect(high.gateAfter).toBeGreaterThan(0);
 const recover=debtAndRecovery();
 expect(recover).toMatchObject({before:{debt:-24,restoration:0,gate:80},debtDays:7,debtOutcome:'bankrupt',
  low:{before:18,closing:6,restore:12,gate:80,nextDay:2,nextDayTransactions:0}});
 expect(recover.stocked.before-recover.stocked.closing).toBe(recover.stocked.restore);
 expect(recover.stocked.nextDayTransactions).toBeGreaterThan(0);
});

const seed=42;
function checkpoint(archived:boolean):Run {
 const day=30;
 const base=newGame(undefined,seed).run;
 const variant={...base,...marketDay(seed,day,day),economy:initialEconomy(day,true),day};
 let run=advanceRun({...variant,phase:'dusk',trading:{...variant.trading,closed:true}});
 if(archived){
  const {balance:_archive,...enhancements}=run.nightCombat!.enhancements!;
  run={...run,nightCombat:{...run.nightCombat!,enhancements}};
 }
 for(let i=0;i<17;i++)run=tickDefense(run);
 return toggleDefensePause(run);
}
const wire=(run:Run)=>({...newGame(undefined,seed),run});
function readFixture(run:Run){
 const raw=JSON.stringify(wire(run));
 const g=globalThis as typeof globalThis&{window?:Window},prior=Object.getOwnPropertyDescriptor(g,'window');
 try{Object.defineProperty(g,'window',{value:{localStorage:{getItem:()=>raw}},configurable:true});return readGameSave();}
 finally{if(prior)Object.defineProperty(g,'window',prior);else Reflect.deleteProperty(g,'window');}
}
test('DEV-20 fresh and archived enhanced nights save and use their own curves at the same day',()=>{
 const archived=checkpoint(true),fresh=checkpoint(false);
 const old=archived.nightCombat!,next=fresh.nightCombat!,first=waveSchedule(30)[0]!.kind;
 expect(old.enemies[0]?.hp).toBe(zombieSpec(first,30).hp);
 expect(next.enemies[0]?.hp).toBe(zombieSpec(first,30,2,undefined,16,20).hp);
 expect(next.enemies[0]!.hp).toBeLessThan(old.enemies[0]!.hp);
 expect(next.enemies[0]?.x).toBe(old.enemies[0]?.x);
 expect(zombieSpec(first,30,2,undefined,16,20).gateDamage).toBeLessThan(zombieSpec(first,30).gateDamage);
 expect(old.enhancements?.balance).toBeUndefined();expect(next.enhancements?.balance).toBe(20);
 expect(validNightCombat({...next,enhancements:{...next.enhancements,balance:21}},30,1)).toBe(false);
 for(const input of [archived,fresh]){
  const saved=readFixture(input);expect(saved.kind).toBe('valid');
  if(saved.kind!=='valid')throw Error('checkpoint rejected');
  expect(saved.save.run.nightCombat).toEqual(input.nightCombat);
  expect(tickDefense(toggleDefensePause(saved.save.run),2)).toEqual(tickDefense(tickDefense(toggleDefensePause(input))));
 }
});
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true});
test('DEV-20 UI keeps an archived night and a fresh night distinct across reload on narrow screens',async({page})=>{
 const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),SAVE_KEY);
 for(const archived of [true,false]){
  const run=checkpoint(archived);
  await page.goto('/');
  await page.evaluate(({k,data})=>localStorage.setItem(k,JSON.stringify(data)),{k:SAVE_KEY,data:wire(run)});
  await page.reload();
  await button(page,'繼續遊戲').click();
  await expect(button(page,'繼續夜晚')).toBeVisible();
  expect((await saved()).run.nightCombat).toEqual(run.nightCombat);
  await page.reload();await button(page,'繼續遊戲').click();
  expect((await saved()).run.nightCombat.enhancements.balance).toBe(archived?undefined:20);
  await button(page,'繼續夜晚').click();
  await expect.poll(async()=>(await saved()).run.nightCombat?.elapsed??0).toBeGreaterThan(run.nightCombat!.elapsed);
  expect((await saved()).run.nightCombat.enhancements.balance).toBe(archived?undefined:20);
 }
});
