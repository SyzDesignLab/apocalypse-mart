import {constructionOf} from './construction';
import {defenseTransaction,emptyDefense,type DefenseAction,type DefenseContext} from './defense';
import {defenseCatalog} from '../data/defense';
import type {Run} from './session';
export function defenseContextOf(run:Run):DefenseContext{
 return {money:run.money,yardLevel:constructionOf(run).yardLevel,phase:run.phase,paused:!!run.defensePaused,finished:run.finished||run.feedbackPending||constructionOf(run).storeHp===0,board:run.defense??emptyDefense()};
}
export function actDefense(run:Run,action:DefenseAction):{run:Run;reason:string}{
 const before=defenseContextOf(run),result=defenseTransaction(before,action,defenseCatalog);
 return {run:result.state===before?run:{...run,money:result.state.money,defense:result.state.board},reason:result.reason};
}
export function toggleDefensePause(run:Run):Run{
 if(run.finished||run.feedbackPending||run.phase!=='night')return run;
 if(run.defensePaused){const {defensePaused:_removed,...rest}=run;return rest;}
 return {...run,defensePaused:true};
}
