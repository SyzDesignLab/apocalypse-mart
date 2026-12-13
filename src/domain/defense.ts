import {yardSlots} from '../config/construction';
import type {Phase} from './session';
// Catalog is injected; no final equipment types or balance chosen here.
export type DefenseSpec={type:string;price:number;maxHp:readonly number[]};
export type DefenseUnit={slot:number;type:string;level:number;hp:number;paidCost:number};
export type DefenseBoard={units:readonly DefenseUnit[];purchased:number;sold:number};
export type DefenseContext={money:number;yardLevel:number;phase:Phase;paused:boolean;finished:boolean;board:DefenseBoard};
export type DefenseAction=
 |{kind:'purchase';orders:readonly {type:string;slot:number}[]}
 |{kind:'sell';slot:number}
 |{kind:'merge'|'move';from:number;to:number};
export type DefenseResult={state:DefenseContext;reason:string};
export const emptyDefense=():DefenseBoard=>({units:[],purchased:0,sold:0});
const int=(n:number,min=0)=>Number.isSafeInteger(n)&&n>=min;
const slotValid=(n:number,l:number)=>int(n,1)&&int(l,1)&&l<=3&&n<=yardSlots(l);
function specFor(catalog:readonly DefenseSpec[],type:string):DefenseSpec|undefined{
 const matches=catalog.filter(s=>s.type===type);
 const s=matches[0];
 return matches.length===1&&s&&s.type.length>0&&int(s.price,1)&&s.maxHp.length>0&&s.maxHp.every(n=>int(n,1))?s:undefined;
}
export function validDefenseBoard(board:DefenseBoard,l:number,catalog:readonly DefenseSpec[]):boolean{
 if(!int(l,1)||l>3||!int(board.purchased)||!int(board.sold))return false;
 const slots=new Set<number>();
 for(const u of board.units){
  const s=specFor(catalog,u.type),max=s?.maxHp[u.level-1];
  if(!slotValid(u.slot,l)||slots.has(u.slot)||!int(u.level,1)||max===undefined||!int(u.hp)||u.hp>max||!int(u.paidCost))return false;
  slots.add(u.slot);
 }
 return true;
}
export function defenseTransaction(state:DefenseContext,action:DefenseAction,catalog:readonly DefenseSpec[]):DefenseResult{
 const reject=(reason:string):DefenseResult=>({state,reason});
 const {board,money,yardLevel,phase}=state;
 if(!Number.isSafeInteger(money)||!validDefenseBoard(board,yardLevel,catalog))return reject('防禦資料不合法');
 if(state.finished||state.paused||(phase!=='morning'&&phase!=='dusk'&&phase!=='night'))return reject('目前不可操作防禦設備');
 const apply=(units:readonly DefenseUnit[],cash=money,purchased=board.purchased,sold=board.sold):DefenseResult=>{
  const next={units,purchased,sold};
  if(!Number.isSafeInteger(cash)||!validDefenseBoard(next,yardLevel,catalog))return reject('交易超出範圍');
  return {state:{...state,money:cash,board:next},reason:'完成'};
 };
 const find=(slot:number)=>board.units.find(u=>u.slot===slot);
 if(action.kind==='purchase'){
  if(!action.orders.length||action.orders.length>yardSlots(yardLevel))return reject('購物車不合法');
  const occupied=new Set(board.units.map(u=>u.slot));const added:DefenseUnit[]=[];let cost=0;
  for(const o of action.orders){
   const s=specFor(catalog,o.type);
   if(!s)return reject('設備不存在');
   if(!slotValid(o.slot,yardLevel)||occupied.has(o.slot))return reject('前院格位不足或已占用');
   occupied.add(o.slot);cost+=s.price;
   if(!int(cost))return reject('金額超出範圍');
   added.push({slot:o.slot,type:s.type,level:1,hp:s.maxHp[0]!,paidCost:s.price});
  }
  if(money<cost)return reject('金額不足');
  return apply([...board.units,...added],money-cost,board.purchased+cost);
 }
 if(action.kind==='sell'){
  const u=find(action.slot);if(!u)return reject('設備不存在');
  // Provisional: round actual accumulated cost down once.
  const refund=Math.floor(u.paidCost/2);
  return apply(board.units.filter(x=>x.slot!==u.slot),money+refund,board.purchased,board.sold+refund);
 }
 const from=find(action.from);
 if(!from||action.from===action.to||!slotValid(action.to,yardLevel))return reject('格位不合法');
 if(action.kind==='move'){
  if(phase==='night'||find(action.to))return reject('目前不可移動設備');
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
 return apply([...board.units.filter(u=>u.slot!==from.slot&&u.slot!==to.slot),{slot:to.slot,type:to.type,level:to.level+1,hp,paidCost:from.paidCost+to.paidCost}]);
}
