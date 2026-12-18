import {constructionConfig as c,gateMax,yardRows,upgradePrice,type BuildTarget} from '../config/construction';
import {inventoryCapacity,maxShelfSlots,shelfPrice} from './inventory';
import type {Run} from './session';
export type Construction={yardLevel:number;gateLevel:number;gateHp:number;upgrades:number;repairs:number};
export type BuildAction={kind:'buyShelf'}|{kind:'upgrade';target:BuildTarget}|{kind:'repair';target:'gate';points:number|'full'};
export const constructionOf=(run:Pick<Run,'inventory'|'construction'>):Construction=>run.construction??{yardLevel:1,gateLevel:1,gateHp:gateMax(1),upgrades:0,repairs:0};
export function build(run:Run,action:BuildAction):{run:Run;reason:string}{
 if(run.finished||run.feedbackPending||run.defensePaused||(run.phase!=='morning'&&run.phase!=='dusk'&&!(run.phase==='night'&&action.kind==='repair')))return {run,reason:'目前不可建設或維修'};
 const state=constructionOf(run);
 if(action.kind==='buyShelf'){
  if(run.phase!=='morning')return {run,reason:'僅清晨可購買貨架'};
  const slots=inventoryCapacity(run.inventory);
  if(slots>=maxShelfSlots)return {run,reason:'已達貨架容量上限'};
  if(run.money<shelfPrice)return {run,reason:'物資券不足'};
  if(!Number.isSafeInteger(state.upgrades+shelfPrice))return {run,reason:'支出超出範圍'};
  return {run:{...run,inventory:{...run.inventory,shelfSlots:slots+1},money:run.money-shelfPrice,construction:{...state,upgrades:state.upgrades+shelfPrice}},reason:'已購買貨架，容量增加一格，支出 物資券 '+shelfPrice};
 }
 if(action.kind==='upgrade'){
  if(action.target!=='yard'&&action.target!=='gate')return {run,reason:'建設項目不合法'};
  if(action.target==='yard'&&run.phase!=='dusk')return {run,reason:'僅黃昏可擴建前院'};
  const level=action.target==='yard'?state.yardLevel:state.gateLevel;
  const price=upgradePrice(action.target,level);
  if(level>=(action.target==='yard'?c.yardMaxLevel:c.maxLevel)||price===undefined)return {run,reason:'已達最高等級'};
  if(run.money<price)return {run,reason:'物資券不足'};
  if(!Number.isSafeInteger(state.upgrades+price))return {run,reason:'支出超出範圍'};
  const next={...state,upgrades:state.upgrades+price};
  if(action.target==='gate'){next.gateLevel=level+1;next.gateHp+=gateMax(level+1)-gateMax(level);}
  else next.yardLevel=level+1;
  return {run:{...run,money:run.money-price,construction:next},reason:'升級完成，支出 物資券 '+price};
 }
 if(action.target!=='gate')return {run,reason:'僅大門可維修'};
 const max=gateMax(state.gateLevel);
 const hp=state.gateHp;
 const missing=max-hp;
 if(missing<=0)return {run,reason:'耐久已滿'};
 if(action.points!=='full'&&(!Number.isSafeInteger(action.points)||action.points<=0))return {run,reason:'維修數量不合法'};
 const affordable=Math.max(0,Math.floor(run.money/c.repairPerPoint));
 const points=action.points==='full'?(affordable>=missing?missing:0):Math.min(missing,action.points,affordable);
 if(points<=0)return {run,reason:'物資券不足'};
 const price=points*c.repairPerPoint;
 if(!Number.isSafeInteger(state.repairs+price))return {run,reason:'支出超出範圍'};
 return {run:{...run,money:run.money-price,construction:{...state,gateHp:hp+points,repairs:state.repairs+price},...(run.phase==='night'&&run.nightCombat?{nightCombat:{...run.nightCombat,effects:[...run.nightCombat.effects,{kind:'heal',x:3,y:yardRows(state.yardLevel),fromX:3,fromY:yardRows(state.yardLevel),at:run.nightCombat.elapsed,amount:points}]}}:{})},reason:'修復 '+points+' 點，支出 物資券 '+price};
}
