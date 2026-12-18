import {nightBalance} from '../config/nightBalance';
import {yardSlots,yardMaxLevel} from '../config/construction';
import type {Phase} from './session';
// Catalog is injected; no final equipment types or balance chosen here.
export type DefenseStats={damage:number;range:number;intervalMs:number;resistancePercent:number;slowPercent:number;globalRange?:boolean;targetMode?:'single'|'area'|'small-area';blastRadius?:number;attackSlowPercent?:number;controlDurationMs?:number};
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
 return {...base,damage:base.damage+(b?.damage??0),range:base.globalRange?base.range:base.range+(b?.range??0),intervalMs:Math.max(1,base.intervalMs+(b?.intervalMs??0)),resistancePercent:Math.min(100,base.resistancePercent+(b?.resistancePercent??0)),slowPercent:Math.min(nightBalance.maxSlow,base.slowPercent+(b?.slowPercent??0))};
}
export const defenseRefund=(unit:DefenseUnit,phase:Phase)=>phase==='dusk'?unit.paidCost:Math.floor(unit.paidCost/2);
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
  const spec=specFor(catalog,u.type);
  if(!spec?.enhancements?.some(e=>e.id===action.enhancement))return reject('強化選項不合法');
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
 const to=find(action.to);
 if(!to||from.type!==to.type||from.level!==to.level)return reject('須為同種同級設備');
 const spec=specFor(catalog,from.type)!;
 const max=spec.maxHp[from.level-1],nextMax=spec.maxHp[from.level];
 if(max===undefined||nextMax===undefined)return reject('已達最高等級');
 // Provisional: accumulate missing HP, reject merges that would destroy the result.
 const hp=nextMax-(max-from.hp)-(max-to.hp);
 if(from.hp===0||to.hp===0||hp<=0)return reject('損傷過重，無法合成');
 // Inherit one existing direction, preferring the destination. A new milestone
 // permits replacing it; earlier choices never stack. Legacy choices remain valid.
 const inherited=to.enhancement?to:from.enhancement?from:undefined;
 return apply([...board.units.filter(u=>u.slot!==from.slot&&u.slot!==to.slot),{slot:to.slot,type:to.type,level:to.level+1,hp,paidCost:from.paidCost+to.paidCost,...(inherited?.enhancement?{enhancement:inherited.enhancement,...(inherited.enhancementLevel===undefined?{}:{enhancementLevel:inherited.enhancementLevel})}:{})}]);
}
