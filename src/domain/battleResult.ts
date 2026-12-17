import {gateRestoredHp} from '../config/construction';
import {constructionOf} from './construction';
import type {Run} from './session';

// Integer arithmetic avoids overflow from multiplying a safe cash integer by two.
export const restorationCost=(cash:number)=>Math.max(0,cash)-Math.ceil(Math.max(0,cash)/3);
import type {CombatStats,CombatTuning,Spawn} from './nightCombat';
export type BattleOutcome='defended'|'breached';
export type BattleResult={tuning?:CombatTuning;extraSpawns?:Spawn[];test?:true;day:number;outcome:BattleOutcome;beforeCash:number;repairCost:number;pending?:true;model?:2;stats?:CombatStats;elapsed?:number;endGateHp?:number};

// A real combat engine must call this only upon its terminal outcome. The
// existing phase-only advance remains neutral. One atomic save includes the
// outcome, money and gate; the phase guard prevents repeated charges.
export function finishDefense(run:Run,outcome:BattleOutcome):Run{
 if(run.finished||run.phase!=='night'||run.defensePaused||run.feedbackPending||run.battleResult||!Number.isSafeInteger(run.money)||run.economy.history.some(s=>s.day===run.day)||(outcome!=='defended'&&outcome!=='breached'))return run;
 const repairCost=outcome==='breached'?restorationCost(run.money):0;
 const construction=constructionOf(run);
 const {nightCombat,...rest}=run;
 return {...rest,phase:'midnight',money:run.money-repairCost,purchaseCart:[],...(outcome==='breached'?{construction:{...construction,gateHp:gateRestoredHp(construction.gateLevel)}}:{}),battleResult:{day:run.day,outcome,beforeCash:run.money,repairCost,pending:true,...(run.devTest?{test:true as const}:{}),...(nightCombat?{...(nightCombat.model===2?{model:2 as const}:{}),...(nightCombat.tuning?{tuning:nightCombat.tuning}:{}),...(nightCombat.extraSpawns?{extraSpawns:nightCombat.extraSpawns}:{}),stats:nightCombat.stats,elapsed:nightCombat.elapsed,endGateHp:construction.gateHp}:{})}};
}
