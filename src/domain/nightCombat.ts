import type {DevSettings} from './devSettings';
import {defenseStats,type DefenseBoard,type DefenseAction} from './defense';
import {defenseCatalog,combat16DefenseCatalog,legacyDefenseCatalog,model2DefenseCatalog} from '../data/defense';
import {gateCents,gateReduction,yardColumns,yardRows} from '../config/construction';
import {nightBalance as b,combat16,combat20,dailyEnemyCount,dailyMultiplier,dailyWaveCount} from '../config/nightBalance';

import {cloneEnhancementCombat,emptyEnhancementCombat,recordEnhancementAction,towerSource,focusBonus,chance,directDamage,derivedHits,applyAttackStatus,advanceBurn,shockAmplify,updateEnemyControl,validEnhancementCombat,type EnhancementCombatState} from './enhancedCombat';

export const COMBAT_STEP_MS=100;
export const zombieCatalog=[
 {id:'walker',name:'普通殭屍',hp:12,speed:.62,gateDamage:3,hpFactor:1,speedFactor:1,gateFactor:1,unlock:1,extent:.28},
 {id:'runner',name:'疾行殭屍',hp:8,speed:1.116,gateDamage:2,hpFactor:.65,speedFactor:1.8,gateFactor:.8,unlock:3,extent:.23},
 {id:'swarm',name:'群聚殭屍',hp:5,speed:.744,gateDamage:2,hpFactor:.45,speedFactor:1.2,gateFactor:.5,unlock:4,extent:.20},
 {id:'brute',name:'重甲殭屍',hp:36,speed:.403,gateDamage:5,hpFactor:3,speedFactor:.65,gateFactor:1.5,unlock:5,extent:.36},
 {id:'giant',name:'巨型殭屍',hp:96,speed:.31,gateDamage:9,hpFactor:8,speedFactor:.5,gateFactor:3,unlock:7,extent:.47},
] as const;
export type ZombieKind=typeof zombieCatalog[number]['id'];
export type CombatModel=1|2;
export type Spawn={at:number;wave:number;kind:ZombieKind;lane:number};
export type Enemy={id:number;kind:ZombieKind;x:number;y:number;hp:number;slow:number;attackSlow:number;controlUntil:number;nextAttack:number;breachSince:number|null};
export type CombatStats={appeared:Record<string,number>;killed:Record<string,number>;damage:Record<string,number>;controlled:number[];purchases:number;merges:number;gateDamage?:GateDamageTotals;killsByTower?:Record<string,number>;sourceLedger?:Record<string,{type:string;damage:number;kills:number}>};
export type GateDamageTotals={rawCents:number;afterReductionCents:number;actualCents:number};
export type CombatEffect={kind:'shot'|'mortar'|'shock'|'gate'|'kill'|'damage'|'gateDamage'|'heal';amount?:number;x:number;y:number;fromX:number;fromY:number;at:number;enemyKind?:ZombieKind;enemyId?:number};
export type CombatTuning={towerDamage:number;enemyHp:number;enemySpeed:number;enemyDamage:number;enemyCount:number};
export const defaultTuning:CombatTuning={towerDamage:1,enemyHp:1,enemySpeed:1,enemyDamage:1,enemyCount:1};
export const tuningLimits={towerDamage:[0,5],enemyHp:[.1,5],enemySpeed:[.1,5],enemyDamage:[0,5],enemyCount:[.1,3]} as const;
export function validTuning(v:unknown):v is CombatTuning{
 return isRecord(v)&&Object.keys(v).length===5&&Object.entries(tuningLimits).every(([key,[min,max]])=>real(v[key],min,max));
}
export type NightCombat={model?:2;rules?:16;gateRules?:17;gateDamageCarry?:number;enhancements?:EnhancementCombatState;tuning?:CombatTuning;spawnClock?:number;extraSpawns?:Spawn[];elapsed:number;cursor:number;wave:number;enemies:Enemy[];cooldown:Record<string,number>;stats:CombatStats;effects:CombatEffect[];outcome:'defended'|'breached'|null};
const emptyStats=():CombatStats=>({appeared:{},killed:{},damage:{},controlled:[],purchases:0,merges:0});
export const createNightCombat=(tuning?:CombatTuning):NightCombat=>({model:2,rules:16,gateRules:17,enhancements:{...emptyEnhancementCombat(),balance:20},...(tuning?{tuning}:{}),elapsed:0,cursor:0,wave:0,enemies:[],cooldown:{},stats:{...emptyStats(),gateDamage:{rawCents:0,afterReductionCents:0,actualCents:0}},effects:[],outcome:null});
export const modelOf=(combat:NightCombat|undefined):CombatModel=>combat&&combat.model!==2?1:2;
export const battleDefenseCatalog=(combat:NightCombat|undefined)=>{
 if(!combat||combat.enhancements)return defenseCatalog;
 if(combat.rules===16)return combat16DefenseCatalog;
 return modelOf(combat)===1?legacyDefenseCatalog:model2DefenseCatalog;
};
export const zombieSpec=(kind:ZombieKind,day:number,model:CombatModel=2,tuning?:CombatTuning,rules:0|16=16,balance?:20)=>{
 const z=zombieCatalog.find(z=>z.id===kind)!;
 if(model===1){
  const legacy=kind==='walker'?[12,.62,3]:kind==='runner'?[9,1.05,2]:[32,.4,6];
  return {...z,hp:legacy[0]!,speed:legacy[1]!,gateDamage:legacy[2]!};
 }
 if(rules===16){
  const growth=balance===20?combat20:combat16;
  const spec=combat16.enemy[kind];
  return {...z,hp:Math.max(.1,roundDamage(spec.hp*dailyMultiplier(day,growth.hpGrowth)*(tuning?.enemyHp??1))),speed:b.baseSpeed*z.speedFactor*(tuning?.enemySpeed??1),gateDamage:roundCents(b.baseGateDamage*z.gateFactor*dailyMultiplier(day,growth.gateGrowth)*(tuning?.enemyDamage??1))};
 }
 return {...z,hp:Math.max(1,Math.round(b.baseHp*dailyMultiplier(day,b.hpGrowth)*z.hpFactor*(tuning?.enemyHp??1))),speed:b.baseSpeed*z.speedFactor*(tuning?.enemySpeed??1),gateDamage:Math.max(tuning?.enemyDamage===0?0:1,Math.round(b.baseGateDamage*dailyMultiplier(day,b.gateGrowth)*z.gateFactor*(tuning?.enemyDamage??1)))};
};
export const roadEdge=(rows:number)=>rows+2;
export const fullyEntered=(enemy:Enemy,rows:number,model:CombatModel=2)=>{
 const extent=zombieCatalog.find(z=>z.id===enemy.kind)!.extent;
 return model===1||enemy.x-extent>=-1e-9&&enemy.x+extent<=yardColumns+1e-9&&enemy.y+extent<=roadEdge(rows)+1e-9;
};
// Identical wave timestamps share an entrance so swarm groups stay together.
// Schedule, IDs, timestamps and difficulty are unchanged for persisted battles.
export function entryPosition(schedule:readonly Spawn[],index:number,rows:number,model:CombatModel){
 const entry=schedule[index]!,extent=zombieCatalog.find(z=>z.id===entry.kind)!.extent;
 if(model===1)return {x:entry.lane+.5,y:roadEdge(rows)};
 let first=index;while(first>0&&schedule[first-1]!.at===entry.at&&schedule[first-1]!.wave===entry.wave)first--;
 const side=first%3;
 if(side===0)return {x:entry.lane+.5,y:roadEdge(rows)+extent};
 return {x:side===1?-extent:yardColumns+extent,y:rows+.85+entry.lane*.12};
}
const legacySchedule=(day:number):Spawn[]=>{
 const extra=Math.min(12,Math.max(0,day-1));
 return [0,1,2].flatMap(w=>Array.from({length:8+w*3+extra},(_,i)=>({at:1500+w*15500+i*650,wave:w+1,kind:(i%7===6?'brute':i%3===2?'runner':'walker') as ZombieKind,lane:(i*5+w*2+day)%yardColumns}))).sort((a,c)=>a.at-c.at);
};
export const waveCount=(day:number,model:CombatModel=2)=>model===1?3:dailyWaveCount(day);
function distribute(total:number,weights:readonly number[]):number[]{
 const sum=weights.reduce((a,n)=>a+n,0),counts=weights.map(w=>Math.floor(total*w/sum));
 // Stable largest remainder, preferring later waves on exact ties.
 const rank=weights.map((w,i)=>({i,rest:total*w/sum-counts[i]!})).sort((a,c)=>c.rest-a.rest||c.i-a.i);
 for(let n=total-counts.reduce((a,c)=>a+c,0),i=0;n>0;n--,i++)counts[rank[i]!.i]!++;
 return counts;
}
function waveKinds(day:number,wave:number,waves:number,total:number):ZombieKind[][]{
 const first=wave===1,last=wave===waves&&waves>1;
 const weights=first?[66,17,17,0,0]:last?[42,16,17,17,8]:[48,24,22,6,0];
 const kinds=zombieCatalog.filter(z=>z.unlock<=day);
 const adjusted=kinds.map(z=>weights[zombieCatalog.indexOf(z)]!);
 const counts=distribute(total,adjusted);
 const swarm=kinds.findIndex(z=>z.id==='swarm');
 // A swarm must be a real group, not one or two isolated enemies.
 if(swarm>=0&&counts[swarm]!>0&&counts[swarm]!<3){
  const extra=3-counts[swarm]!;
  if(counts[0]!>extra){counts[0]!-=extra;counts[swarm]=3;}else{counts[0]!+=counts[swarm]!;counts[swarm]=0;}
 }
 const queues=kinds.map((z,i)=>{
  const groups:ZombieKind[][]=[];let n=counts[i]!;
  while(n>0){const size=z.id==='swarm'?n<=6?n:n===7?3:4:Math.min(n,z.id==='walker'?2:1);groups.push(Array.from({length:size},()=>z.id));n-=size;}
  return groups;
 });
 const result:ZombieKind[][]=[];
 while(queues.some(q=>q.length))for(const q of queues){const group=q.shift();if(group)result.push(group);}
 return result;
}
const scheduleCache=new Map<string,Spawn[]>();
export function waveSchedule(day:number,model:CombatModel=2,tuning?:CombatTuning):Spawn[]{
 const key=model+':'+day+':'+(tuning?.enemyCount??1),cached=scheduleCache.get(key);if(cached)return cached;
 if(model===1)return legacySchedule(day);
 const waves=waveCount(day),total=Math.max(waves,Math.round(dailyEnemyCount(day)*(tuning?.enemyCount??1))),counts=distribute(total,Array.from({length:waves},(_,i)=>3+i));
 const occupiedMs=b.spawnSpanMs-(waves-1)*b.waveGapMs;
 let start=b.spawnStartMs;
 const schedule:Spawn[]=[];
 for(let w=0;w<waves;w++){
  const count=counts[w]!,span=occupiedMs*count/total,groups=waveKinds(day,w+1,waves,count);
  for(let i=0;i<groups.length;i++){
   const group=groups[i]!,at=Math.round((start+span*i/Math.max(1,groups.length-1))/COMBAT_STEP_MS)*COMBAT_STEP_MS;
   for(let j=0;j<group.length;j++)schedule.push({at,wave:w+1,kind:group[j]!,lane:(day+w*2+i*5+j)%yardColumns});
  }
  start+=span+b.waveGapMs;
 }
 if(scheduleCache.size>=8)scheduleCache.delete(scheduleCache.keys().next().value!);
 scheduleCache.set(key,schedule);
 return schedule;
}
export function combatSchedule(day:number,model:CombatModel=2,tuning?:CombatTuning,extras?:readonly Spawn[]):Spawn[]{
 const base=waveSchedule(day,model,tuning);return extras?.length?[...base,...extras].sort((a,b)=>a.at-b.at):base;
}
export function validExtraSpawns(v:unknown,day:number):v is Spawn[]{
 return Array.isArray(v)&&v.length<=100&&v.every(s=>isRecord(s)&&integer(s.at,100)&&s.at%100===0&&integer(s.wave,1,waveCount(day))&&kinds.includes(s.kind as ZombieKind)&&integer(s.lane,0,yardColumns-1));
}
export function clearCombatEnemies(combat:NightCombat):NightCombat{
 const killed={...combat.stats.killed};for(const e of combat.enemies)add(killed,e.kind);
 return {...combat,enemies:[],stats:{...combat.stats,killed},...(combat.enhancements?{enhancements:{...combat.enhancements,statuses:{}}}:{})};
}
const add=(r:Record<string,number>,key:string,n=1)=>{r[key]=(r[key]??0)+n;};
const roundDamage=(n:number)=>Math.round(n*10)/10;
const roundCents=(n:number)=>Math.round(n*100)/100;
const distance=(a:{x:number;y:number},c:{x:number;y:number})=>Math.hypot(a.x-c.x,a.y-c.y);
export function recordCombatAction(state:NightCombat,action:DefenseAction):NightCombat{
 const cooldown={...state.cooldown},stats={...state.stats};
 if(action.kind==='move'){cooldown[action.to]=cooldown[action.from]??state.elapsed;delete cooldown[action.from];}
 if(action.kind==='merge'){cooldown[action.to]=Math.max(cooldown[action.from]??state.elapsed,cooldown[action.to]??state.elapsed);delete cooldown[action.from];stats.merges++;}
 if(action.kind==='sell')delete cooldown[action.slot];
 if(action.kind==='purchase'){stats.purchases+=action.orders.length;for(const order of action.orders)cooldown[order.slot]=state.elapsed;}
 return {...state,cooldown,stats,...(state.enhancements?{enhancements:recordEnhancementAction(state.enhancements,action)}:{})};
}
export const effectLifetime=(effect:Pick<CombatEffect,'kind'>,model:CombatModel)=>effect.kind==='damage'||effect.kind==='gateDamage'||effect.kind==='heal'?600:model===2&&effect.kind==='kill'?b.corpseMs:500;
export function stepNightCombat(previous:NightCombat,board:DefenseBoard,day:number,yardLevel:number,gateHp:number,settings?:DevSettings,gateLevel=1):{combat:NightCombat;gateHp:number}{
 if(previous.outcome)return {combat:previous,gateHp};
 const model=modelOf(previous),elapsed=previous.elapsed+COMBAT_STEP_MS,rows=yardRows(yardLevel),schedule=combatSchedule(day,model,previous.tuning,previous.extraSpawns);
 const spawnClock=(previous.spawnClock??previous.elapsed)+(settings?.freezeSpawn?0:COMBAT_STEP_MS);
 const rules=previous.rules??0,catalog=battleDefenseCatalog(previous);
 const gatePct=previous.gateRules===17?gateReduction(gateLevel):0;
 const combat:NightCombat={...previous,elapsed,...(previous.spawnClock!==undefined||settings?.freezeSpawn?{spawnClock}:{}),enemies:previous.enemies.map(e=>({...e})),cooldown:{...previous.cooldown},stats:{...previous.stats,appeared:{...previous.stats.appeared},killed:{...previous.stats.killed},damage:{...previous.stats.damage},controlled:[...previous.stats.controlled]},effects:previous.effects.filter(e=>elapsed-e.at<effectLifetime(e,model))};
 const special=previous.enhancements?cloneEnhancementCombat(previous.enhancements):undefined;
 if(special){combat.enhancements=special;if(previous.stats.killsByTower)combat.stats.killsByTower={...previous.stats.killsByTower};if(previous.stats.sourceLedger)combat.stats.sourceLedger={...previous.stats.sourceLedger};}
 const effect=(kind:CombatEffect['kind'],x:number,y:number,fromX=x,fromY=y)=>combat.effects.push({kind,x,y,fromX,fromY,at:elapsed});
 while(combat.cursor<schedule.length&&schedule[combat.cursor]!.at<=spawnClock){
  const entry=schedule[combat.cursor]!,z=zombieSpec(entry.kind,day,model,previous.tuning,rules,previous.enhancements?.balance);
  combat.enemies.push({id:combat.cursor,kind:z.id,...entryPosition(schedule,combat.cursor,rows,model),hp:z.hp,slow:0,attackSlow:0,controlUntil:0,nextAttack:elapsed,breachSince:null});
  combat.cursor++;combat.wave=entry.wave;add(combat.stats.appeared,z.id);
 }
 const markHit=(e:Enemy,type:string,raw:number,source:number)=>{
  const damage=Math.min(e.hp,roundDamage(raw));
  if(damage<=0)return;
  e.hp=roundDamage(e.hp-damage);
  combat.stats.damage[type]=roundDamage((combat.stats.damage[type]??0)+damage);
  const ledger=combat.stats.sourceLedger??={},last=ledger[source]??{type,damage:0,kills:0};
  ledger[source]={type,damage:roundDamage(last.damage+damage),kills:last.kills+(e.hp===0?1:0)};
  combat.effects.push({kind:'damage',x:e.x,y:e.y,fromX:e.x,fromY:e.y,at:elapsed,amount:damage});
  if(e.hp===0){
   add(combat.stats.killed,e.kind);
   if(special)add(combat.stats.killsByTower??={},type);
   combat.effects.push({kind:'kill',x:e.x,y:e.y,fromX:e.x,fromY:e.y,at:elapsed,...(model===2?{enemyKind:e.kind,enemyId:e.id}:{})});
  }
 };
 const controlledIds=new Set(combat.stats.controlled);
 const eligible=combat.enemies.filter(e=>fullyEntered(e,rows,model));
 if(special)for(const e of eligible){
  const status=special.statuses[e.id];
  if(!status)continue;
  const burn=advanceBurn(status,elapsed);
  if(burn&&e.hp>0)markHit(e,burn.type,burn.amount,burn.source);
 }
 for(const u of [...board.units].sort((a,c)=>a.slot-c.slot)){
  const stats=defenseStats(u,catalog);if(!stats||!u.hp||!stats.damage||(combat.cooldown[u.slot]??0)>elapsed)continue;
  const position={x:(u.slot-1)%yardColumns+.5,y:Math.floor((u.slot-1)/yardColumns)+.5};
  let target:Enemy|undefined;
  for(const e of eligible)if(e.hp>0&&(stats.globalRange||distance(e,position)<=stats.range)&&(!target||e.y<target.y||e.y===target.y&&e.id<target.id))target=e;
  if(!target)continue;
  const due=combat.cooldown[u.slot]??elapsed;
  // Retain the sub-tick cadence remainder only if due on this tick.
  // Dormant weapons fire once on acquisition, not once per missed attack.
  combat.cooldown[u.slot]=(rules===16&&due>elapsed-COMBAT_STEP_MS?due:elapsed)+stats.intervalMs;
  const radius=u.type==='prototype-turret'?0:stats.targetMode==='area'?(stats.blastRadius??1.2):stats.targetMode==='small-area'?.75:0;
  const victims=radius?eligible.filter(e=>e.hp>0&&distance(e,target)<=radius):[target];
  effect(u.type==='mortar-tower'?'mortar':u.type==='shock-tower'?'shock':'shot',target.x,target.y,position.x,position.y);
  if(special){
   const source=towerSource(special,u.slot),mod=stats.special??{};
   const focus=focusBonus(special,source,target.id,mod.focus??0);
   const crit=chance(source,target.id,elapsed,19)<(mod.critical??0);
   const derived=derivedHits(u.type,stats,position,target,victims,eligible,chance(source,target.id,elapsed,29)<(mod.echo??0));
   for(const {enemy:e,scale,primary} of [...victims.map(enemy=>({enemy,scale:1,primary:true})),...derived.map(p=>({...p,primary:false}))]){
    const enemy=combat16.enemy[e.kind],z=zombieSpec(e.kind,day,model,previous.tuning,rules,previous.enhancements?.balance);
    const rawResistance=u.type==='prototype-turret'?enemy.ballistic:u.type==='mortar-tower'?enemy.blast:u.type==='shock-tower'?enemy.shock:0;
    markHit(e,u.type,directDamage(stats,e,z.hp,rawResistance,crit,scale*(previous.tuning?.towerDamage??1),e.id===target.id?focus:0,shockAmplify(special.statuses[e.id],source,elapsed)),source);
    if(primary&&e.hp>0&&(stats.slowPercent>0||mod.burn||mod.shock)){
     const status=special.statuses[e.id]??={};
     applyAttackStatus(status,stats,u.type,source,1-enemy.control,elapsed);
     if(stats.slowPercent>0)controlledIds.add(e.id);
    }
   }
   continue;
  }
  for(const e of victims){
   const enemy=combat16.enemy[e.kind];
   const rawResistance=u.type==='prototype-turret'?enemy.ballistic:u.type==='mortar-tower'?enemy.blast:u.type==='shock-tower'?enemy.shock:0;
   const resistance=rules===16?rawResistance*(1-(stats.armorPierce??0)):model===2&&e.kind==='brute'&&u.type==='prototype-turret'?b.armorMachineResistance:0;
   const damage=Math.min(e.hp,roundDamage(stats.damage*(previous.tuning?.towerDamage??1)*(1-resistance)));e.hp=roundDamage(e.hp-damage);combat.stats.damage[u.type]=roundDamage((combat.stats.damage[u.type]??0)+damage);
   if(damage>0)combat.effects.push({kind:'damage',x:e.x,y:e.y,fromX:e.x,fromY:e.y,at:elapsed,amount:damage});
   if(e.hp===0){add(combat.stats.killed,e.kind);combat.effects.push({kind:'kill',x:e.x,y:e.y,fromX:e.x,fromY:e.y,at:elapsed,...(model===2?{enemyKind:e.kind,enemyId:e.id}:{})});}
   else if(stats.slowPercent>0){
    const controlScale=rules===16?1-enemy.control:1;
    const slow=Math.min(b.maxSlow,stats.slowPercent)*controlScale;
    if(model===1||e.controlUntil<=elapsed||slow>=e.slow){e.slow=slow;e.attackSlow=(stats.attackSlowPercent??0)*controlScale;e.controlUntil=elapsed+(stats.controlDurationMs??2000);}
    controlledIds.add(e.id);
   }
  }
 }
 combat.stats.controlled=[...controlledIds];
 combat.enemies=combat.enemies.filter(e=>e.hp>0);
 if(special){
  const alive=new Set(combat.enemies.map(e=>e.id));
  for(const e of combat.enemies)updateEnemyControl(e,special.statuses[e.id],elapsed);
  for(const [id,t] of Object.entries(special.statuses))if(!alive.has(Number(id))||!Object.keys(t).length)delete special.statuses[id];
 }
 for(const e of combat.enemies){
  if(settings?.freezeMovement)continue;
  const z=zombieSpec(e.kind,day,model,previous.tuning,rules,previous.enhancements?.balance),controlled=e.controlUntil>elapsed;
  const speed=z.speed*(1-(controlled?e.slow:0)/100)*COMBAT_STEP_MS/1000;
  // Repaired gates stop enemies outside; attackers already inside cannot be
  // teleported back to the road or erased by paying for a repair.
  if(model===2&&e.y>=rows+.8&&(e.x<.5||e.x>yardColumns-.5)){
   const lane=e.x<.5?.5:yardColumns-.5;
   e.x=Math.abs(e.x-lane)<=speed?lane:e.x+Math.sign(lane-e.x)*speed;
   continue;
  }
  const inside=e.y<rows+.15-1e-8;
  if(gateHp>0&&e.y<=rows+.15&&!inside){
   if(e.nextAttack<=elapsed){
    const remaining=gateCents(gateHp);
    let damage=0;
    if(!settings?.gateImmune){
     const raw=gateCents(z.gateDamage);
     let hit=raw;
     if(combat.gateRules===17){
      hit=raw>0?Math.max(1,Math.round(raw*(100-gatePct)/100)):0;
      damage=Math.min(remaining,hit);
      const totals=combat.stats.gateDamage??{rawCents:0,afterReductionCents:0,actualCents:0};
      combat.stats.gateDamage={rawCents:totals.rawCents+raw,afterReductionCents:totals.afterReductionCents+hit,actualCents:totals.actualCents+damage};
     }else{
      // Archived live checkpoints keep the prior gate model and DEV-16 carry.
      if(rules===16){
       const accumulated=raw+gateCents(combat.gateDamageCarry??0);
       hit=accumulated-accumulated%100;
       combat.gateDamageCarry=hit>=remaining?0:(accumulated-hit)/100;
      }
      damage=Math.min(remaining,hit);
     }
    }
    gateHp=(remaining-damage)/100;
    if(damage>0)combat.effects.push({kind:'gateDamage',x:e.x,y:rows,fromX:e.x,fromY:rows,at:elapsed,amount:damage/100});
    e.nextAttack=elapsed+Math.ceil(1000/(1-(controlled?e.attackSlow:0)/100));effect('gate',e.x,rows);
    // New nights lose on the actual zero-HP hit. The session still plays the
    // existing shop-attack/settlement transition and keeps debug zero distinct.
    if(combat.gateRules===17&&damage>0&&gateHp<=0){combat.outcome='breached';break;}
   }
  }else{
   e.y=Math.max(0,gateHp>0&&!inside?Math.max(rows+.15,e.y-speed):e.y-speed);
   if((gateHp===0||inside)&&e.y<=1){const center=yardColumns/2;e.x=Math.abs(e.x-center)<=speed?center:e.x+Math.sign(center-e.x)*speed;}
   if(e.y===0&&e.x===yardColumns/2){e.breachSince??=elapsed;if(elapsed-e.breachSince>=3000)combat.outcome='breached';}
  }
 }
 // Keep the final hit visible for its lifetime before swapping to the report.
 if(!combat.outcome&&combat.cursor===schedule.length&&!combat.enemies.length&&!combat.effects.some(e=>e.kind==='damage'))combat.outcome='defended';
 return {combat,gateHp};
}
export function combatTotals(stats:CombatStats){
 const sum=(r:Record<string,number>)=>Object.values(r).reduce((a,c)=>a+c,0);
 const appeared=sum(stats.appeared),killed=sum(stats.killed);
 return {appeared,killed,damage:roundDamage(sum(stats.damage)),killRate:appeared?killed/appeared:null};
}
const isRecord=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const integer=(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const real=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const recordedSource=(state:unknown,id:string)=>isRecord(state)&&integer(state.serial,0)&&Number(id)<=state.serial;
const kinds=zombieCatalog.map(z=>z.id);
export function validGateDamageTotals(v:unknown):v is GateDamageTotals{
 return isRecord(v)&&integer(v.rawCents)&&integer(v.afterReductionCents,0,v.rawCents)&&integer(v.actualCents,0,v.afterReductionCents);
}
function countsValid(v:unknown,keys:readonly string[],decimal=false):v is Record<string,number>{return isRecord(v)&&Object.entries(v).every(([k,n])=>keys.includes(k)&&(decimal?real(n,0,Number.MAX_SAFE_INTEGER):integer(n)));}
export function validCombatStats(v:unknown,day:number,model:CombatModel=2,tuning?:CombatTuning,extras?:readonly Spawn[]):v is CombatStats{
 const validKinds=model===1?['walker','runner','brute']:kinds;
 if(!isRecord(v)||v.killsByTower!==undefined&&!countsValid(v.killsByTower,defenseCatalog.map(d=>d.type))||!countsValid(v.appeared,validKinds)||!countsValid(v.killed,validKinds)||!countsValid(v.damage,defenseCatalog.map(d=>d.type),model===2)||!integer(v.purchases)||!integer(v.merges)||!Array.isArray(v.controlled)||v.gateDamage!==undefined&&!validGateDamageTotals(v.gateDamage))return false;
 const {appeared,killed,controlled}=v;const schedule=combatSchedule(day,model,tuning,extras);
 if(!validKinds.every(k=>(killed[k]??0)<=(appeared[k]??0)&&(appeared[k]??0)<=schedule.filter(s=>s.kind===k).length))return false;
 if(v.killsByTower!==undefined&&Object.values(v.killsByTower).reduce((a,n)=>a+n,0)>Object.values(killed).reduce((a,n)=>a+n,0))return false;
 if(v.sourceLedger!==undefined){
  const ledger=v.sourceLedger;
  if(!isRecord(ledger)||!Object.entries(ledger).every(([id,s])=>integer(Number(id),1)&&String(Number(id))===id&&isRecord(s)&&defenseCatalog.some(d=>d.type===s.type)&&real(s.damage,Number.MIN_VALUE,Number.MAX_SAFE_INTEGER)&&integer(s.kills)))return false;
  const types=defenseCatalog.map(d=>d.type),group=v.killsByTower??{};
  for(const type of types){
   const entries=Object.values(ledger).filter((s):s is Record<string,unknown>=>isRecord(s)&&s.type===type);
   if(roundDamage(entries.reduce((sum,s)=>sum+Number(s.damage),0))!==(v.damage[type]??0)||entries.reduce((sum,s)=>sum+Number(s.kills),0)!==(group[type]??0))return false;
  }
 }
 const count=Object.values(appeared).reduce((a,c)=>a+c,0);
 return new Set(controlled).size===controlled.length&&controlled.every(id=>integer(id,0,count-1));
}
export function validNightCombat(v:unknown,day:number,yardLevel:number,allowDev=false):v is NightCombat{
 if(!isRecord(v)||v.model!==undefined&&v.model!==2||v.tuning!==undefined&&(!allowDev||v.model!==2||!validTuning(v.tuning)))return false;
 if(v.rules!==undefined&&(v.rules!==16||v.model!==2)||v.gateRules!==undefined&&(v.gateRules!==17||v.rules!==16)||v.gateDamageCarry!==undefined&&(v.rules!==16||v.gateRules===17||!real(v.gateDamageCarry,0,.99)))return false;
 const tuning=v.tuning as CombatTuning|undefined;
 if(v.extraSpawns!==undefined&&(!allowDev||v.model!==2||!validExtraSpawns(v.extraSpawns,day))||v.spawnClock!==undefined&&(!allowDev||!integer(v.spawnClock)||v.spawnClock%100!==0))return false;
 const extras=v.extraSpawns as Spawn[]|undefined;
 const model:CombatModel=v.model===2?2:1,schedule=combatSchedule(day,model,tuning,extras),rows=yardRows(yardLevel);
 if(!integer(v.elapsed)||v.elapsed%COMBAT_STEP_MS!==0||!integer(v.cursor,0,schedule.length)||!integer(v.wave,0,waveCount(day,model))||v.outcome!==null||!validCombatStats(v.stats,day,model,tuning,extras)||!isRecord(v.cooldown)||!Array.isArray(v.enemies)||!Array.isArray(v.effects))return false;
 const {elapsed,cursor,stats,enemies,effects}=v;
 if((v.gateRules===17)!==(stats.gateDamage!==undefined))return false;
 const clock=v.spawnClock as number|undefined??elapsed;
 if(clock>elapsed||cursor!==schedule.filter(s=>s.at<=clock).length||v.wave!==(cursor?schedule[cursor-1]!.wave:0))return false;
 if(!kinds.every(k=>(stats.appeared[k]??0)===schedule.slice(0,cursor).filter(s=>s.kind===k).length))return false;
 if(!Object.entries(v.cooldown).every(([k,n])=>integer(Number(k),1,rows*yardColumns)&&String(Number(k))===k&&(v.rules===16?real(n,0,Number.MAX_SAFE_INTEGER):integer(n))))return false;
 const ids=new Set<number>();
 for(const e of enemies){
  if(!isRecord(e)||!integer(e.id,0,cursor-1)||ids.has(e.id)||e.kind!==schedule[e.id]!.kind)return false;
  const z=zombieSpec(schedule[e.id]!.kind,day,model,tuning,v.rules===16?16:0,isRecord(v.enhancements)&&v.enhancements.balance===20?20:undefined);
  if(!real(e.x,model===2?-z.extent:0,model===2?yardColumns+z.extent:yardColumns)||!real(e.y,0,roadEdge(rows)+(model===2?z.extent:0))||!real(e.hp,Number.MIN_VALUE,z.hp)||!real(e.slow,0,model===2?b.maxSlow:100)||!real(e.attackSlow,0,99)||!integer(e.controlUntil)||!integer(e.nextAttack)||!(e.breachSince===null||integer(e.breachSince,0,elapsed)))return false;
  ids.add(e.id);
 }
 if(v.enhancements!==undefined&&(v.gateRules!==17||!validEnhancementCombat(v.enhancements,rows*yardColumns,elapsed,cursor,ids)))return false;
 if(v.enhancements===undefined&&(stats.killsByTower!==undefined||stats.sourceLedger!==undefined))return false;
 if(v.enhancements!==undefined&&stats.sourceLedger!==undefined&&Object.keys(stats.sourceLedger).some(id=>!recordedSource(v.enhancements,id)))return false;
 if(!kinds.every(k=>enemies.filter(e=>e.kind===k).length===(stats.appeared[k]??0)-(stats.killed[k]??0)))return false;
 return effects.every(e=>isRecord(e)&&['shot','mortar','shock','gate','kill','damage','gateDamage','heal'].includes(String(e.kind))&&real(e.x,0,yardColumns)&&real(e.y,0,roadEdge(rows))&&real(e.fromX,0,yardColumns)&&real(e.fromY,0,roadEdge(rows))&&integer(e.at,Math.max(0,elapsed-effectLifetime(e as Pick<CombatEffect,'kind'>,model)+1),elapsed)&&(['damage','gateDamage','heal'].includes(String(e.kind))?real(e.amount,Number.MIN_VALUE,Number.MAX_SAFE_INTEGER):e.amount===undefined)&&(e.enemyKind===undefined&&e.enemyId===undefined||model===2&&e.kind==='kill'&&integer(e.enemyId,0,cursor-1)&&e.enemyKind===schedule[e.enemyId]!.kind));
}
