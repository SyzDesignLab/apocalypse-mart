import {expect,test} from '@playwright/test';
import {combat16} from '../../src/config/nightBalance';
import {defenseCatalog,model2DefenseCatalog} from '../../src/data/defense';
import {defenseStats,eligibleDefenseEnhancements,type DefenseUnit} from '../../src/domain/defense';
import {combatSchedule,createNightCombat,stepNightCombat,validNightCombat,zombieSpec,type Enemy,type NightCombat} from '../../src/domain/nightCombat';
import {advanceRun,newGame} from '../../src/domain/session';
import {simulateBalance} from './nightBalanceFixtures';

const unit=(type:string,level=1):DefenseUnit=>({slot:7,type,level,hp:100,paidCost:0});
const enemy=(kind:Enemy['kind'],y=2.15):Enemy=>({kind,id:0,x:.5,y,hp:1000,slow:0,attackSlow:0,controlUntil:0,nextAttack:0,breachSince:null});
const isolated=(e:Enemy):NightCombat=>({...createNightCombat(),cursor:combatSchedule(7).length,enemies:[e]});
const step=(current:NightCombat,units:DefenseUnit[],hp=100)=>stepNightCombat(current,{units,purchased:0,sold:0},7,1,hp);
const close=(n:number)=>Math.round(n*10)/10;

test('DEV-16 weapon curves and frequency floor derive from the approved settings',()=>{
 const machine=defenseStats(unit('prototype-turret',20),defenseCatalog)!;
 const mortar=defenseStats(unit('mortar-tower',20),defenseCatalog)!;
 const shock=defenseStats(unit('shock-tower',20),defenseCatalog)!;
 expect(machine.damage).toBeCloseTo(2*1.2**19);expect(machine.intervalMs).toBe(100);expect(machine.armorPierce).toBeCloseTo(.285);expect(machine.globalRange).toBe(true);
 expect(mortar.damage).toBeCloseTo(25*1.2**19);expect(mortar.intervalMs).toBeCloseTo(3000/1.04**19);expect(mortar.blastRadius).toBe(2);
 expect(shock.damage).toBeCloseTo(3*1.12**19);expect(shock.intervalMs).toBe(500);expect(shock.slowPercent).toBe(44);expect(shock.controlDurationMs).toBe(2950);
 const base=defenseCatalog[0],catalog=[{...base,enhancements:[{id:'fast',name:'',description:'',bonus:{frequencyPercent:25}}]}];
 expect(defenseStats({...unit(base.type,4),enhancement:'fast'},catalog)?.intervalMs).toBeCloseTo(400/1.08**3/1.25);
 expect(eligibleDefenseEnhancements(unit(base.type,20),catalog)).toHaveLength(0);
 expect(eligibleDefenseEnhancements(unit(base.type,5),defenseCatalog).map(e=>e.id)).toEqual(['firepower']);
});

test('DEV-16 resistance is applied once and limits control strength without shortening its duration',()=>{
 const machine=unit('prototype-turret',7);
 const heavy=step(isolated(enemy('brute')), [machine]).combat;
 expect(heavy.stats.damage[machine.type]).toBe(close(2*1.2**6*(1-.30*(1-.09))));
 const bomb=step(isolated(enemy('giant')), [unit('mortar-tower')]).combat;
 expect(bomb.stats.damage['mortar-tower']).toBe(20);
 const shock=step(isolated(enemy('giant')), [unit('shock-tower',4)]).combat;
 expect(shock.stats.damage['shock-tower']).toBe(close(3*1.12**3*.9));expect(shock.enemies[0]!.slow).toBeCloseTo(28*.7);
 expect(shock.enemies[0]!.attackSlow).toBeCloseTo(20*.7);expect(shock.enemies[0]!.controlUntil-shock.elapsed).toBe(2150);
 const runner=step(isolated(enemy('runner')), [unit('shock-tower')]).combat;
 expect(runner.enemies[0]!.slow).toBe(18.75);expect(runner.enemies[0]!.controlUntil-runner.elapsed).toBe(2000);
 expect(Object.values(combat16.enemy).map(z=>z.hp)).toEqual([10,6,4,30,80]);
});

test('DEV-16 100 ms cadence retains remainders after shots but never banked idle attacks',()=>{
 const gun=unit('prototype-turret',3),interval=defenseStats(gun,defenseCatalog)!.intervalMs;
 let c=isolated({...enemy('walker'),hp:100000});const fireTimes:number[]=[];
 for(let i=0;i<100;i++){c=step(c,[gun],100000).combat;if(c.effects.some(e=>e.kind==='shot'&&e.at===c.elapsed))fireTimes.push(c.elapsed);}
 expect(fireTimes).toHaveLength(Math.floor((10000-100)/interval)+1);
 fireTimes.forEach((at,i)=>{expect(at-(100+i*interval)).toBeGreaterThanOrEqual(-.00001);expect(at-(100+i*interval)).toBeLessThan(100);});
 let idle=isolated(enemy('walker',0));idle={...idle,enemies:[],elapsed:5000,cooldown:{7:interval}};
 const acquired=step({...idle,enemies:[enemy('walker')]},[gun]).combat;
 expect(acquired.effects.filter(e=>e.kind==='shot')).toHaveLength(1);expect(acquired.cooldown[7]).toBeCloseTo(5100+interval);
});

test('DEV-16 old model 2 high-HP live checkpoints keep their own rules, current checkpoints validate',()=>{
 expect(zombieSpec('walker',1,2,undefined,0).hp).toBe(12);expect(zombieSpec('walker',1).hp).toBe(10);
 let old:NightCombat={...createNightCombat(),rules:undefined,gateRules:undefined,enhancements:undefined,stats:{...createNightCombat().stats,gateDamage:undefined}};let fresh=createNightCombat();
 for(let i=0;i<42;i++){
  old=stepNightCombat(old,{units:[],purchased:0,sold:0},1,1,100).combat;
  fresh=stepNightCombat(fresh,{units:[unit('prototype-turret',3)],purchased:0,sold:0},1,1,100).combat;
  expect(validNightCombat(JSON.parse(JSON.stringify(old)),1,1)).toBe(true);
  expect(validNightCombat(JSON.parse(JSON.stringify(fresh)),1,1)).toBe(true);
 }
 expect(model2DefenseCatalog[0].stats[0]?.intervalMs).toBe(200);expect(old.enemies[0]?.hp).toBe(12);
 expect(validNightCombat({...fresh,model:undefined},1,1)).toBe(false);
 expect(validNightCombat({...fresh,gateDamageCarry:1},1,1)).toBe(false);
 const initial=newGame(undefined,42).run;
 const start=advanceRun({...initial,phase:'dusk',trading:{...initial.trading,closed:true}});
 expect(start.nightCombat?.rules).toBe(16);
});

test('DEV-16 archived integer gate health retains its fractional attack residue',()=>{
 const archived=isolated(enemy('swarm'));
 let c:NightCombat={...archived,gateRules:undefined,enhancements:undefined,stats:{...archived.stats,gateDamage:undefined}};let hp=100;const hit=zombieSpec('swarm',7).gateDamage;
 for(let i=0;i<11;i++){const result=step(c,[],hp);c=result.combat;hp=result.gateHp;}
 expect(100-hp).toBe(Math.floor(Math.round(hit*200)/100));
 expect(c.gateDamageCarry).toBeCloseTo(2*hit-Math.floor(Math.round(hit*200)/100));
});

test('DEV-16 candidate scenarios terminate and never hit off-screen enemies',()=>{
 for(const day of [1,7,30,100])for(const profile of ['low','mixed','high'] as const){
  const sample=simulateBalance(day,profile);
  expect(sample.outcome,JSON.stringify(sample)).not.toBeNull();expect(sample.violations).toBe(0);
  expect(sample.killed).toBeLessThanOrEqual(sample.fullyEntered);expect(sample.paid).toBeLessThanOrEqual(sample.budget);
 }
});
