import {nightBalance} from '../config/nightBalance';
import {yardSlots,yardMaxLevel} from '../config/construction';
import type {Phase} from './session';
// Catalog is injected; no final equipment types or balance chosen here.
export type DefenseStats={damage:number;range:number;intervalMs:number;resistancePercent:number;slowPercent:number;globalRange?:boolean;targetMode?:'single'|'area'|'small-area';blastRadius?:number;attackSlowPercent?:number;controlDurationMs?:number;minIntervalMs?:number;frequencyPercent?:number;armorPierce?:number};
export type DefenseEnhancement={id:string;name:string;description:string;bonus:Partial<DefenseStats>};
export type DefenseSpec={type:string;price:number;retired?:boolean;maxHp:readonly number[];stats?:readonly DefenseStats[];enhancements?:readonly DefenseEnhancement[]};
export type DefenseUnit={slot:number;type:string;level:number;hp:number;paidCost:number;enhancement?:string;enhancementLevel?:number};
export type DefenseBoard={units:readonly DefenseUnit[];purchased:number;sold:number};
export type DefenseContext={money:number;yardLevel:number;phase:Phase;paused:boolean;finished:boolean;board:DefenseBoard};
export type DefenseAction=
 |{kind:'purchase';orders:readonly {type:string;slot:number}[]}
 |{kind:'sell';slot:number}
 |{kind:'enhance';slot:number;enhancement:string}
 |{kind:'merge'|'move';from:number;to:number};
export type DefenseResult={state:DefenseContext;reason:string};
export const enhancementInterval=5;
export const isEnhancementLevel=(level:number)=>level>=enhancementInterval&&level%enhancementInterval===0;
export const canChooseEnhancement=(unit:DefenseUnit)=>unit.hp>0&&isEnhancementLevel(unit.level)&&unit.enhancementLevel!==unit.level;
export const emptyDefense=():DefenseBoard=>({units:[],purchased:0,sold:0});
const int=(n:number,min=0)=>Number.isSafeInteger(n)&&n>=min;
const slotValid=(n:number,l:number)=>int(n,1)&&int(l,1)&&l<=yardMaxLevel&&n<=yardSlots(l);
function specFor(catalog:readonly DefenseSpec[],type:string):DefenseSpec|undefined{
 const matches=catalog.filter(s=>s.type===type);
 const s=matches[0];
 return matches.length===1&&s&&s.type.length>0&&int(s.price,1)&&s.maxHp.length>0&&s.maxHp.every(n=>int(n,1))?s:undefined;
}
export function validDefenseBoard(board:DefenseBoard,l:number,catalog:readonly DefenseSpec[]):boolean{
 if(!int(l,1)||l>yardMaxLevel||!int(board.purchased)||!int(board.sold))return false;
 const slots=new Set<number>();
 for(const u of board.units){
  const s=specFor(catalog,u.type),max=s?.maxHp[u.level-1];
  if(!slotValid(u.slot,l)||slots.has(u.slot)||!int(u.level,1)||max===undefined||!int(u.hp)||u.hp>max||!int(u.paidCost))return false;
  if(u.enhancement!==undefined&&(u.level<2||typeof u.enhancement!=='string'||!s?.enhancements?.some(e=>e.id===u.enhancement)))return false;
  if(u.enhancementLevel!==undefined&&(!u.enhancement||!int(u.enhancementLevel,1)||!isEnhancementLevel(u.enhancementLevel)||u.enhancementLevel>u.level))return false;
  slots.add(u.slot);
 }
 return true;
}
// Derived prototype stats only; no damage simulation. Enhancements never alter HP.
export function defenseStats(unit:DefenseUnit,catalog:readonly DefenseSpec[]):DefenseStats|undefined{
 const s=specFor(catalog,unit.type),base=s?.stats?.[unit.level-1];
 if(!base)return undefined;
 const b=s?.enhancements?.find(e=>e.id===unit.enhancement)?.bonus;
 return {...base,damage:base.damage+(b?.damage??0),range:base.globalRange?base.range:base.range+(b?.range??0),intervalMs:Math.max(base.minIntervalMs??1,(base.intervalMs+(b?.intervalMs??0))/Math.max(.01,1+((base.frequencyPercent??0)+(b?.frequencyPercent??0))/100)),resistancePercent:Math.min(100,base.resistancePercent+(b?.resistancePercent??0)),slowPercent:Math.min(nightBalance.maxSlow,base.slowPercent+(b?.slowPercent??0))};
}
/** Compare proposed effects to unenhanced stats. Keep saved legacy choices readable. */
export function eligibleDefenseEnhancements(unit:DefenseUnit,catalog:readonly DefenseSpec[]):readonly DefenseEnhancement[]{
 const choices=specFor(catalog,unit.type)?.enhancements??[];
 const base=defenseStats({...unit,enhancement:undefined},catalog);
 if(!base?.minIntervalMs)return choices;
 return choices.filter(choice=>{
  const next=defenseStats({...unit,enhancement:choice.id},catalog);
  return !!next&&(next.damage!==base.damage||next.intervalMs!==base.intervalMs||next.range!==base.range||
   next.resistancePercent!==base.resistancePercent||next.slowPercent!==base.slowPercent);
 });
}
export const defenseRefund=(unit:DefenseUnit,phase:Phase)=>phase==='dusk'?unit.paidCost:Math.floor(unit.paidCost/2);
// Additional fee only: the material's already-paid purchase cost is not charged again.
const mergeFeeGrowth=.20,mergeFeeRounding=5;
export const mergeFee=(price:number,level:number)=>Math.round(price*mergeFeeGrowth*(level-1)**2/mergeFeeRounding)*mergeFeeRounding;
type MergeQuote={material:DefenseUnit;main:DefenseUnit;upgraded:DefenseUnit;fee:number};
export type MergePreview=({ok:true;reason:''}&MergeQuote)|({ok:false;reason:string}&Partial<MergeQuote>);
/** Single source of truth for preview and committed transaction. */
export function previewDefenseMerge(state:DefenseContext,fromSlot:number,toSlot:number,catalog:readonly DefenseSpec[]):MergePreview{
 const reject=(reason:string):MergePreview=>({ok:false,reason});
 const {money,board,yardLevel,phase}=state;
 if(!Number.isSafeInteger(money)||!validDefenseBoard(board,yardLevel,catalog))return reject('防禦資料不合法');
 if(state.finished||state.paused||!['morning','dusk','night'].includes(phase))return reject('目前不可操作防禦設備');
 const material=board.units.find(u=>u.slot===fromSlot),main=board.units.find(u=>u.slot===toSlot);
 if(!material||!main||fromSlot===toSlot)return reject('格位不合法');
 if(material.type!==main.type)return reject('須為同種類設備');
 if(material.level!==1)return reject('消耗設備必須為 Lv.1');
 const spec=specFor(catalog,main.type)!;
 if(spec.retired)return reject('舊式設備不可合成');
 const max=spec.maxHp[main.level-1]!,nextMax=spec.maxHp[main.level];
 if(nextMax===undefined)return reject('已達最高等級');
 if(canChooseEnhancement(main))return reject('請先完成主設備的特殊強化選擇');
 const hp=nextMax-(max-main.hp)-(spec.maxHp[0]!-material.hp);
 if(material.hp===0||main.hp===0||hp<=0)return reject('損傷過重，無法合成');
 const fee=mergeFee(spec.price,main.level);
 const upgraded={...main,level:main.level+1,hp,paidCost:main.paidCost+material.paidCost+fee};
 if(!int(fee)||!int(upgraded.paidCost)||!int(board.purchased+fee)||!Number.isSafeInteger(money-fee))return reject('交易超出範圍');
 const quote={material,main,upgraded,fee};
 // A genuinely free merge remains possible even when already in debt.
 return fee>0&&money<fee?{...quote,ok:false,reason:'物資券不足'}:{...quote,ok:true,reason:''};
}
export function defenseTransaction(state:DefenseContext,action:DefenseAction,catalog:readonly DefenseSpec[]):DefenseResult{
 const reject=(reason:string):DefenseResult=>({state,reason});
 const {board,money,yardLevel,phase}=state;
 if(!Number.isSafeInteger(money)||!validDefenseBoard(board,yardLevel,catalog))return reject('防禦資料不合法');
 if(state.finished||state.paused||(phase!=='morning'&&phase!=='dusk'&&phase!=='night'))return reject('目前不可操作防禦設備');
 const apply=(units:readonly DefenseUnit[],cash=money,purchased=board.purchased,sold=board.sold):DefenseResult=>{
  const next={units,purchased,sold};
  if(!Number.isSafeInteger(cash)||!validDefenseBoard(next,yardLevel,catalog))return reject('交易超出範圍');
  return {state:{...state,money:cash,board:next},reason:action.kind==='merge'?'合成完成':action.kind==='enhance'?'特殊強化已選定':action.kind==='purchase'?'購買完成':action.kind==='sell'?'出售完成':'移動完成'};
 };
 const find=(slot:number)=>board.units.find(u=>u.slot===slot);
 if(action.kind==='purchase'){
  if(!action.orders.length||action.orders.length>yardSlots(yardLevel))return reject('購物車不合法');
  const occupied=new Set(board.units.map(u=>u.slot));const added:DefenseUnit[]=[];let cost=0;
  for(const o of action.orders){
   const s=specFor(catalog,o.type);
   if(!s||s.retired)return reject('設備不存在');
   if(!slotValid(o.slot,yardLevel)||occupied.has(o.slot))return reject('前院格位不足或已占用');
   occupied.add(o.slot);cost+=s.price;
   if(!int(cost))return reject('物資券超出範圍');
   added.push({slot:o.slot,type:s.type,level:1,hp:s.maxHp[0]!,paidCost:s.price});
  }
  if(money<cost)return reject('物資券不足');
  return apply([...board.units,...added],money-cost,board.purchased+cost);
 }
 if(action.kind==='enhance'){
  const u=find(action.slot);if(!u)return reject('設備不存在');
  if(!isEnhancementLevel(u.level)||u.hp===0)return reject('每五級可選擇一次特殊強化');
  if(u.enhancementLevel===u.level)return reject('本級強化已選定');
  if(!eligibleDefenseEnhancements(u,catalog).some(e=>e.id===action.enhancement))return reject('強化選項不合法');
  return apply(board.units.map(x=>x.slot===u.slot?{...x,enhancement:action.enhancement,enhancementLevel:u.level}:x));
 }
 if(action.kind==='sell'){
  const u=find(action.slot);if(!u)return reject('設備不存在');
  // Deployment allows full recovery of the actual accumulated purchase cost.
  const refund=defenseRefund(u,phase);
  return apply(board.units.filter(x=>x.slot!==u.slot),money+refund,board.purchased,board.sold+refund);
 }
 const from=find(action.from);
 if(!from||action.from===action.to||!slotValid(action.to,yardLevel))return reject('格位不合法');
 if(action.kind==='move'){
  if(find(action.to))return reject('目前不可移動設備');
  return apply(board.units.map(u=>u.slot===from.slot?{...u,slot:action.to}:u));
 }
 const plan=previewDefenseMerge(state,action.from,action.to,catalog);
 if(!plan.ok)return reject(plan.reason);
 return apply([...board.units.filter(u=>u.slot!==action.from&&u.slot!==action.to),plan.upgraded],money-plan.fee,board.purchased+plan.fee);
}
