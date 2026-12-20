import {constructionConfig as c,gateCents,gateMax,yardRows,upgradePrice,type BuildTarget} from '../config/construction';
import {inventoryCapacity,maxShelfSlots,shelfPrice} from './inventory';
import type {Run} from './session';
export type Construction={yardLevel:number;gateLevel:number;gateHp:number;upgrades:number;repairs:number};
export type RepairPoints=number|'full'|'affordable';
export type RepairQuote={points:number;price:number};
export type BuildAction={kind:'buyShelf'}|{kind:'upgrade';target:BuildTarget}|{kind:'repair';target:'gate';points:RepairPoints;quote?:RepairQuote};

// Compute in hundredths of an HP so money never gains a fractional value or a
// floating-point cent on exact boundaries. Full is atomic; partial normally
// repairs whole HP but may finish a last fraction if that whole remainder fits.
export function gateRepairQuote(state:Construction,money:number,request:RepairPoints):RepairQuote{
 const missing=gateCents(gateMax(state.gateLevel))-gateCents(state.gateHp);
 const unitPrice=c.repairPerPoint;
 const cost=(points:number)=>Math.ceil(points*unitPrice/100);
 if(missing<=0||money<0||typeof request==='number'&&(!Number.isSafeInteger(request)||request<=0))return {points:0,price:0};
 const limit=typeof request==='number'?Math.min(request,gateMax(state.gateLevel))*100:missing;
 const cents=missing<=limit&&cost(missing)<=money?missing:request==='full'?0:Math.min(Math.floor(Math.min(missing,limit)/100),Math.floor(money/unitPrice))*100;
 return {points:cents/100,price:cost(cents)};
}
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
  if(action.target==='gate'){next.gateLevel=level+1;next.gateHp=(gateCents(next.gateHp)+gateCents(gateMax(level+1)-gateMax(level)))/100;}
  else next.yardLevel=level+1;
  return {run:{...run,money:run.money-price,construction:next},reason:'升級完成，支出 物資券 '+price};
 }
 if(action.target!=='gate')return {run,reason:'僅大門可維修'};
 const max=gateMax(state.gateLevel);
 const hp=state.gateHp;
 const missing=gateCents(max)-gateCents(hp);
 if(missing<=0)return {run,reason:'耐久已滿'};
 if(typeof action.points==='number'&&(!Number.isSafeInteger(action.points)||action.points<=0))return {run,reason:'維修數量不合法'};
 const {points,price}=gateRepairQuote(state,run.money,action.points);
 if(points<=0)return {run,reason:'物資券不足'};
 if(action.quote&&(action.quote.points!==points||action.quote.price!==price))return {run,reason:'耐久或物資券已變更，請重新確認維修數量與費用'};
 if(!Number.isSafeInteger(state.repairs+price))return {run,reason:'支出超出範圍'};
 return {run:{...run,money:run.money-price,construction:{...state,gateHp:(gateCents(hp)+gateCents(points))/100,repairs:state.repairs+price},...(run.phase==='night'&&run.nightCombat?{nightCombat:{...run.nightCombat,effects:[...run.nightCombat.effects,{kind:'heal',x:3,y:yardRows(state.yardLevel),fromX:3,fromY:yardRows(state.yardLevel),at:run.nightCombat.elapsed,amount:points}]}}:{})},reason:'修復 '+points+' 點，支出 物資券 '+price};
}
