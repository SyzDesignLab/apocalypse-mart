import {expect,test} from '@playwright/test';
import {balanceDays,balanceProfiles,simulateBalance,mergePair,actualMergeOutput} from './nightBalanceFixtures';
import {createNightCombat,entryPosition,fullyEntered,roadEdge,stepNightCombat,waveSchedule,waveCount,zombieSpec,zombieCatalog,validNightCombat,type NightCombat,type Enemy} from '../../src/domain/nightCombat';
import {defenseCatalog} from '../../src/data/defense';
import {defenseStats,type DefenseBoard} from '../../src/domain/defense';
import {constructionOf,build} from '../../src/domain/construction';
import {advanceRun,newGame} from '../../src/domain/session';
import {tickDefense} from '../../src/domain/defenseSession';
import {nightBalance,combat16} from '../../src/config/nightBalance';

test('night combat balance schedules, unlocks, wave spacing and linear growth',()=>{
 for(const day of balanceDays){
  const schedule=waveSchedule(day);
  expect(schedule.length).toBe(15+5*(Math.min(day,30)-1)+10*Math.floor(Math.max(0,day-30)/5));
  expect(new Set(schedule.map(s=>s.wave)).size).toBe(waveCount(day));
  for(const s of schedule)expect(zombieCatalog.find(z=>z.id===s.kind)!.unlock).toBeLessThanOrEqual(day);
  for(let w=1;w<waveCount(day);w++){
   const gap=schedule.find(s=>s.wave===w+1)!.at-schedule.filter(s=>s.wave===w).at(-1)!.at;
   expect(gap).toBeGreaterThanOrEqual(2400);expect(gap).toBeLessThanOrEqual(2600);
  }
  expect(schedule.filter(s=>s.kind==='walker').length).toBeGreaterThan(schedule.length*.4);
  const groups=new Map<string,number>();
  for(const s of schedule.filter(s=>s.kind==='swarm')){const key=s.wave+':'+s.at;groups.set(key,(groups.get(key)??0)+1);}
  // At dense late waves several separate groups can share a single tick.
  for(const count of groups.values())expect(count).toBeGreaterThanOrEqual(3);
 }
 expect([1,2,3].map(w=>waveSchedule(10).filter(s=>s.wave===w).length)).toEqual([15,20,25]);
 expect(zombieSpec('walker',30).hp).toBe(Math.round(100*(1+combat16.hpGrowth)**29)/10);
 expect(zombieSpec('walker',60).hp).toBe(Math.round(100*(1+combat16.hpGrowth)**29*(1+30*combat16.hpGrowth))/10);
 for(const z of zombieCatalog)expect(zombieSpec(z.id,7).speed).toBe(nightBalance.baseSpeed*z.speedFactor);
});
const unit=(type:string,slot:number,level=1)=>({slot,type,level,hp:defenseCatalog.find(s=>s.type===type)!.maxHp[level-1]!,paidCost:0});
const enemy=(id:number,kind:Enemy['kind'],x:number,y:number,hp=1000):Enemy=>({id,kind,x,y,hp,slow:0,attackSlow:0,controlUntil:0,nextAttack:0,breachSince:null});
const board=(units:DefenseBoard['units']):DefenseBoard=>({units,purchased:0,sold:0});
const scene=(enemies:Enemy[]):NightCombat=>({...createNightCombat(),elapsed:0,enemies,cursor:waveSchedule(7).length});
test('night combat full body protection covers machine, mortar splash and shock control; corpse is separate',()=>{
 const edge=roadEdge(2),partial=enemy(1,'walker',.5,edge-.05),inside=enemy(2,'walker',.5,edge-.4);
 expect(fullyEntered(partial,2)).toBe(false);expect(fullyEntered(inside,2)).toBe(true);
 // Use range enhancement position near road and a close test boundary fixture.
 const tower=unit('mortar-tower',7,10),shock={...unit('shock-tower',7,10),enhancement:'range'};
 for(const u of [unit('prototype-turret',1,10),tower,shock]){
  const next=stepNightCombat(scene([inside,partial]),board([u]),7,1,100).combat;
  const protectedEnemy=next.enemies.find(e=>e.id===1)!;
  expect(protectedEnemy.hp).toBe(partial.hp);expect(protectedEnemy.controlUntil).toBe(0);
  expect(next.stats.damage[u.type]??0).toBeGreaterThan(0);
 }
 const dead=stepNightCombat(scene([{...inside,hp:1}]),board([unit('prototype-turret',1)]),7,1,100).combat;
 expect(dead.enemies).toHaveLength(0);expect(dead.effects.find(e=>e.kind==='kill')).toMatchObject({enemyKind:'walker',enemyId:2});expect(dead.outcome).toBeNull();let aftermath=dead;for(let i=0;i<6;i++)aftermath=stepNightCombat(aftermath,board([]),7,1,100).combat;expect(aftermath.outcome).toBe('defended');
 let entering=scene([partial]);
 for(let i=0;i<20&&entering.enemies[0]&&!fullyEntered(entering.enemies[0],2);i++)entering=stepNightCombat(entering,board([]),7,1,100).combat;
 expect(fullyEntered(entering.enemies[0]!,2)).toBe(true);
 expect(stepNightCombat(entering,board([unit('prototype-turret',1)]),7,1,100).combat.stats.damage['prototype-turret']).toBe(2);
});
test('night combat machine armor resistance and shock effects do not stack',()=>{
 const e=enemy(0,'brute',.5,2);
 for(const type of ['prototype-turret','mortar-tower','shock-tower']){
  const next=stepNightCombat(scene([e]),board([unit(type,7)]),7,1,100).combat;
  const base=defenseStats(unit(type,7),defenseCatalog)!.damage;
  expect(next.stats.damage[type]).toBeCloseTo(Math.round(base*(type==='prototype-turret'?.7:type==='mortar-tower'?.85:1)*10)/10);
 }
 const controlled=stepNightCombat(scene([e]),board([{...unit('shock-tower',7),enhancement:'control'},unit('shock-tower',8)]),7,1,100).combat;
 expect(controlled.enemies[0]!.slow).toBe(45);expect(controlled.stats.controlled).toEqual([0]);
 expect(controlled.enemies[0]!.slow).toBeLessThanOrEqual(70);
});
test('night combat legacy active save retains old schedule and rules',()=>{
 const {model:_model,rules:_rules,gateRules:_gateRules,enhancements:_enhancements,stats,...base}=createNightCombat();
 const {gateDamage:_gateDamage,...legacyStats}=stats;
 const legacy={...base,stats:legacyStats};
 expect(validNightCombat(legacy,1,1)).toBe(true);expect(waveSchedule(1,1)).toHaveLength(33);
 let combat:NightCombat=legacy,gateHp=100;
 for(let i=0;i<600&&!combat.outcome;i++){
  const next=stepNightCombat(combat,board([unit('prototype-turret',1,5)]),1,1,gateHp);combat=next.combat;gateHp=next.gateHp;
  if(!combat.outcome)expect(validNightCombat(combat,1,1)).toBe(true);
 }
 expect(combat.model).toBeUndefined();expect(combat.stats.appeared.swarm).toBeUndefined();
});
test('night combat repair after gate zero does not erase an existing intruder',()=>{
 const base=newGame(undefined,42).run;
 let run=advanceRun({...base,phase:'dusk',trading:{...base.trading,closed:true}});
 const {gateRules:_gateRules,enhancements:_enhancements,stats,...night}=run.nightCombat!;
 const {gateDamage:_gateDamage,...legacyStats}=stats;
 run={...run,construction:{...constructionOf(run),gateHp:0},nightCombat:{...night,stats:legacyStats,enemies:[{...enemy(0,'walker',3,0,12),breachSince:0}],elapsed:2900}};
 const repaired=build(run,{kind:'repair',target:'gate',points:10}).run;
 expect(repaired.money).toBe(run.money-20);expect(constructionOf(repaired).gateHp).toBe(10);
 const next=tickDefense(repaired);expect(next.battleResult).toMatchObject({outcome:'breached',endGateHp:10});expect(constructionOf(next).gateHp).toBe(80);
});
test('night combat 50 saved-rule baseline cases and revised merge output tradeoff',()=>{
 for(const day of balanceDays)for(const profile of balanceProfiles){
  const r=simulateBalance(day,profile,false,0);
  expect(r.violations).toBe(0);expect(r.outcome).not.toBeNull();expect(r.paid).toBeLessThanOrEqual(r.budget);expect(r.fullyEntered).toBeGreaterThanOrEqual(r.killed);
  if(profile==='high'||day<=3&&profile!=='low')expect(r.outcome).toBe('defended');
  if(day===30&&profile==='mixed')expect(r.outcome).toBe('defended');
 }
 for(const type of ['prototype-turret','mortar-tower','shock-tower']){
  const pair=mergePair(type,2);expect(pair.after.units).toHaveLength(1);
  const total=(b:DefenseBoard)=>b.units.reduce((sum,u)=>sum+defenseStats(u,defenseCatalog)!.damage,0);
  expect(total(pair.after)).toBeGreaterThan(total(pair.before)/2);
  // Preserve low-level per-voucher value without requiring the retired 1.8× curve.
  expect(total(pair.after)).toBeLessThan(total(pair.before));
  const actual=actualMergeOutput(type,2);expect(actual.before).toBeGreaterThan(0);expect(actual.after).toBeGreaterThan(actual.before/2);
 }
});

test('night combat three distinct outside entrances and per-victim actual damage',()=>{
 const schedule=waveSchedule(1),rows=2,edge=roadEdge(rows),positions=schedule.map((_,i)=>entryPosition(schedule,i,rows,2));
 expect(positions.some(p=>p.x<0)).toBe(true);expect(positions.some(p=>p.x>6)).toBe(true);expect(positions.some(p=>p.y>edge)).toBe(true);
 for(const [i,p] of positions.entries())expect(fullyEntered(enemy(i,schedule[i]!.kind,p.x,p.y),rows)).toBe(false);
 const pair=[enemy(0,'walker',2,2.3,12),enemy(1,'walker',2.3,2.4,12)];
 const mg=stepNightCombat(scene(pair),board([unit('prototype-turret',8)]),7,1,100).combat;
 expect(mg.enemies.map(e=>e.hp)).toEqual([10,12]);expect(mg.effects.filter(e=>e.kind==='damage').map(e=>e.amount)).toEqual([2]);expect(mg.effects.filter(e=>e.kind==='shot')).toHaveLength(1);
 const mortar=stepNightCombat(scene(pair),board([unit('mortar-tower',8)]),7,1,100).combat;
 expect(mortar.effects.filter(e=>e.kind==='damage').map(e=>e.amount)).toEqual([12,12]);expect(mortar.stats.damage['mortar-tower']).toBe(24);
 const shock=stepNightCombat(scene(pair),board([unit('shock-tower',8)]),7,1,100).combat;
 expect(shock.effects.filter(e=>e.kind==='damage').map(e=>e.amount)).toEqual([3,3]);
 const armor=stepNightCombat(scene([enemy(0,'brute',2,2.3,30)]),board([unit('prototype-turret',8)]),7,1,100).combat;
 expect(armor.effects.find(e=>e.kind==='damage')?.amount).toBe(1.4);
 const gate=stepNightCombat(scene([enemy(0,'walker',2,2.15,12)]),board([]),7,1,1);
 expect(gate.gateHp).toBe(0);expect(gate.combat.effects.find(e=>e.kind==='gateDamage')?.amount).toBe(1);
});
test('night combat new side spawns and floating effects stay save-valid',()=>{
 let combat=createNightCombat(),hp=100;const defense=board([unit('prototype-turret',1)]);
 for(let i=0;i<1200&&!combat.outcome;i++){
  const next=stepNightCombat(combat,defense,1,1,hp);combat=next.combat;hp=next.gateHp;
  if(!combat.outcome)expect(validNightCombat(combat,1,1)).toBe(true);
 }
 expect(combat.outcome).not.toBeNull();
});
