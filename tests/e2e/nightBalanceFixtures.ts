import {defenseCatalog,deploymentCatalog} from '../../src/data/defense';
import {defenseTransaction,emptyDefense,mergeFee,type DefenseAction,type DefenseContext,type DefenseUnit} from '../../src/domain/defense';
import {gateCents,gateMax,yardSlots,yardRows} from '../../src/config/construction';
import {createNightCombat,stepNightCombat,combatTotals,fullyEntered,waveSchedule,type NightCombat} from '../../src/domain/nightCombat';
import {gateRepairQuote} from '../../src/domain/construction';
export const balanceDays=[1,3,5,7,10,15,20,30,47,60] as const;
export const balanceProfiles=['low','normal','high','machine','mixed'] as const;
export type BalanceProfile=typeof balanceProfiles[number];
// Reproducible illustrative cumulative spending envelope; not a claim about actual player income.
export function balanceBoard(day:number,profile:BalanceProfile){
 const high=profile==='high',low=profile==='low',yardLevel=high&&day>=10?3:1,gateLevel=!low&&day>=20?3:high&&day>=10?3:!low&&day>=15?2:1;
 const budget=low?35+10*(day-1):high?300+250*(day-1):180+60*(day-1);
 const weights=low||profile==='machine'?[1,0,0]:profile==='mixed'?[.4,.45,.15]:[.6,.3,.1];
 const cap=yardSlots(yardLevel),slots=Array.from({length:cap},(_,i)=>cap-i);
 const units:DefenseUnit[]=[];
 // Historical DEV-13 equal-level cost envelope retained as an unchanged control.
 // DEV-16/20 will compare new affordable configurations with actual shop cash flow.
 for(const i of [2,1,0]){
  const spec=deploymentCatalog[i]!,share=Math.floor(budget*weights[i]!),limit=Math.round(cap*weights[i]!);
  let left=share;const count=Math.min(limit,Math.floor(left/spec.price));
  for(let n=0;n<count;n++){
   const allocation=Math.floor(left/(count-n)),level=Math.min(20,Math.floor(Math.log2(allocation/spec.price))+1),paidCost=spec.price*2**(level-1);
   if(!slots.length)break;
   units.push({slot:slots.shift()!,type:spec.type,level,hp:spec.maxHp[level-1]!,paidCost,...(level>=5?{enhancement:i===2?'control':'firepower',enhancementLevel:Math.floor(level/5)*5}:{})});
   left-=paidCost;
  }
 }
 const purchased=units.reduce((a,u)=>a+u.paidCost,0);
 return {board:{units,purchased,sold:0},budget,yardLevel,gateLevel,constructionCost:(yardLevel===3?400:0)+(gateLevel===3?320:gateLevel===2?120:0)};
}
export function simulateBalance(day:number,profile:BalanceProfile,activeRepair=false,rules:0|16=16){
 const {board,budget,yardLevel,gateLevel,constructionCost}=balanceBoard(day,profile);
 const fresh=createNightCombat();
 let combat:NightCombat=rules===16?fresh:{...fresh,rules:undefined,gateRules:undefined,enhancements:undefined,stats:{...fresh.stats,gateDamage:undefined}},gateHp=gateMax(gateLevel),violations=0,peakEnemies=0,peakEffects=0,repairSpend=0,totalGateDamage=0,spawnedFully=new Set<number>();
 for(let i=0;i<1800&&!combat.outcome;i++){
  if(activeRepair&&gateHp<=gateMax(gateLevel)/2){const quote=gateRepairQuote({gateLevel,gateHp,yardLevel,repairs:0,upgrades:0},budget-board.purchased-repairSpend,'affordable');gateHp=(gateCents(gateHp)+gateCents(quote.points))/100;repairSpend+=quote.price;}
  const before=combat,previousHp=gateHp;
  const next=stepNightCombat(combat,board,day,yardLevel,gateHp,undefined,gateLevel);combat=next.combat;gateHp=next.gateHp;totalGateDamage+=gateCents(previousHp)-gateCents(gateHp);
  const byId=new Map(combat.enemies.map(e=>[e.id,e]));
  for(const e of before.enemies){
   if(fullyEntered(e,yardRows(yardLevel))){spawnedFully.add(e.id);continue;}
   const after=byId.get(e.id);
   if(!after||after.hp!==e.hp||after.controlUntil!==e.controlUntil)violations++;
  }
  for(const e of combat.enemies)if(fullyEntered(e,yardRows(yardLevel)))spawnedFully.add(e.id);
  peakEnemies=Math.max(peakEnemies,combat.enemies.length);peakEffects=Math.max(peakEffects,combat.effects.length);
 }
 const config=Object.entries(board.units.reduce<Record<string,number>>((a,u)=>{const key=(u.type==='prototype-turret'?'M':u.type==='mortar-tower'?'P':'E')+u.level;a[key]=(a[key]??0)+1;return a;},{})).map(([k,n])=>k+'×'+n).join(' ');
 const total=combatTotals(combat.stats),planned:Record<string,number>={};
 for(const spawn of waveSchedule(day))planned[spawn.kind]=(planned[spawn.kind]??0)+1;
 return {day,profile,budget,paid:board.purchased,constructionCost,config,planned,appeared:total.appeared,killed:total.killed,rate:total.killRate,seconds:combat.elapsed/1000,gateDamage:totalGateDamage/100,repairSpend,gateHp,outcome:combat.outcome,fullyEntered:spawnedFully.size,violations,peakEnemies,peakEffects,damage:total.damage};
}
export function mergePair(type:string,level=1){
 const spec=defenseCatalog.find(s=>s.type===type)!;
 const units=[{slot:1,type,level:1,hp:spec.maxHp[0]!,paidCost:spec.price},{slot:2,type,level,hp:spec.maxHp[level-1]!,paidCost:spec.price*2**(level-1)}];
 const state:DefenseContext={money:mergeFee(spec.price,level),yardLevel:1,phase:'dusk',paused:false,finished:false,board:{...emptyDefense(),units}};
 const action:DefenseAction={kind:'merge',from:1,to:2};
 return {before:state.board,after:defenseTransaction(state,action,defenseCatalog).state.board};
}
// Isolate actual engine output against one durable target for a fixed 12s
// window. Same target and gate geometry for each side; no overkill cap.
export function actualMergeOutput(type:string,level:number){
 const {before,after}=mergePair(type,level);
 const run=(board:DefenseContext['board'])=>{
  let combat:NightCombat={...createNightCombat(),cursor:waveSchedule(30).length,enemies:[{id:0,kind:'walker',x:1,y:2.15,hp:1000000,slow:0,attackSlow:0,controlUntil:0,nextAttack:0,breachSince:null}]},hp=10000;
  for(let i=0;i<120;i++){const step=stepNightCombat(combat,board,30,1,hp);combat=step.combat;hp=step.gateHp;}
  return combatTotals(combat.stats).damage;
 };
 return {type,level,before:run(before),after:run(after)};
}
