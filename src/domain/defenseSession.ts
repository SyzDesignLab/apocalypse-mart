import {constructionOf} from './construction';
import {defenseTransaction,emptyDefense,refreshEmptyEnhancements,type DefenseAction,type DefenseContext} from './defense';
import {battleDefenseCatalog,createNightCombat,recordCombatAction,stepNightCombat} from './nightCombat';
import {finishDefense} from './battleResult';
import type {Run} from './session';
export function defenseContextOf(run:Run):DefenseContext{
 return {seed:run.seed,money:run.money,yardLevel:constructionOf(run).yardLevel,phase:run.phase,paused:!!run.defensePaused,finished:run.finished||run.feedbackPending,board:run.defense??emptyDefense()};
}
export function restoreNewEnhancementOptions(run:Run):Run{
 if(!run.defense||run.finished||run.phase==='night'&&run.nightCombat&&!run.nightCombat.enhancements)return run;
 const catalog=battleDefenseCatalog(run.phase==='night'?run.nightCombat:undefined);
 const defense=refreshEmptyEnhancements(run.defense,catalog,run.seed);
 return defense===run.defense?run:{...run,defense};
}
export function actDefense(run:Run,action:DefenseAction):{run:Run;reason:string}{
 const before=defenseContextOf(run),result=defenseTransaction(before,action,battleDefenseCatalog(run.phase==='night'?run.nightCombat:undefined));
 return {run:result.state===before?run:{...run,money:result.state.money,defense:result.state.board,...(run.phase==='night'?{nightCombat:recordCombatAction(run.nightCombat??createNightCombat(run.devCombat),action)}:{})},reason:result.reason};
}
export function toggleDefensePause(run:Run):Run{
 if(run.finished||run.feedbackPending||run.phase!=='night')return run;
 if(run.defensePaused){const {defensePaused:_removed,...rest}=run;return rest;}
 return {...run,defensePaused:true};
}

export function tickDefense(run:Run,steps=1):Run{
 if(run.phase!=='night'||run.finished||run.feedbackPending||run.defensePaused)return run;
 let next=run;
 for(let i=0;i<Math.min(steps,run.devTest?10:2)&&next.phase==='night';i++){
  const b=constructionOf(next);
  const {combat,gateHp}=stepNightCombat(next.nightCombat??createNightCombat(next.devCombat),next.defense??emptyDefense(),next.day,b.yardLevel,b.gateHp,next.devTest?next.devSettings:undefined,b.gateLevel);
  next={...next,construction:{...b,gateHp},nightCombat:combat};
  if(combat.outcome)next=finishDefense(next,combat.outcome);
 }
 return next;
}
