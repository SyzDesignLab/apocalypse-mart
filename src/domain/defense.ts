import {enhancedBattle} from '../config/combatEnhancements';
import {nightBalance} from '../config/nightBalance';
import {yardSlots,yardMaxLevel} from '../config/construction';
import type {Phase} from './session';
// Catalog is injected; no final equipment types or balance chosen here.
export type SpecialEffects={damage:number;critical:number;giant:number;execute:number;penetration:number;pierce:number;split:number;burn:number;focus:number;radius:number;echo:number;chain:number;shock:number;duration:number};
export type DefenseStats={damage:number;range:number;intervalMs:number;resistancePercent:number;slowPercent:number;globalRange?:boolean;targetMode?:'single'|'area'|'small-area';blastRadius?:number;attackSlowPercent?:number;controlDurationMs?:number;minIntervalMs?:number;frequencyPercent?:number;armorPierce?:number;levelDps?:number;special?:Partial<SpecialEffects>};
export type EnhancementCategory='performance'|'element'|'mechanism';
export type DefenseEnhancement={id:string;name:string;description:string;category?:EnhancementCategory;bonus:Partial<DefenseStats>;effect?:Partial<SpecialEffects>;offer?:boolean;archived?:boolean};
export type EarnedEnhancement={id:string;level:number};
export type PendingEnhancement={level:number;options:readonly string[]};
export type DefenseSpec={type:string;price:number;retired?:boolean;maxHp:readonly number[];stats?:readonly DefenseStats[];enhancements?:readonly DefenseEnhancement[];effects19?:true};
export type DefenseUnit={slot:number;type:string;level:number;hp:number;paidCost:number;enhancement?:string;enhancementLevel?:number;specials?:readonly EarnedEnhancement[];pendingSpecial?:PendingEnhancement};
export type DefenseBoard={units:readonly DefenseUnit[];purchased:number;sold:number};
export type DefenseContext={money:number;yardLevel:number;phase:Phase;paused:boolean;finished:boolean;board:DefenseBoard;seed?:number};
export type DefenseAction=
 |{kind:'purchase';orders:readonly {type:string;slot:number}[]}
 |{kind:'sell';slot:number}
 |{kind:'enhance';slot:number;enhancement:string;replace?:string}
 |{kind:'merge'|'move';from:number;to:number};
export type DefenseResult={state:DefenseContext;reason:string};
const legacyLevel=(level:number)=>level>=5&&level%5===0;
const awardLevels=[2,4,7,10] as const;
const replaceLevels=[15,20] as const;
const milestones=[...awardLevels,...replaceLevels];
const isAward=(level:number)=>awardLevels.some(n=>n===level);
const isReplace=(level:number)=>replaceLevels.some(n=>n===level);
export const enhancementIds=(u:DefenseUnit):string[]=>[...(u.enhancement?[u.enhancement]:[]),...(u.specials??[]).map(e=>e.id)];
export const canChooseEnhancement=(u:DefenseUnit)=>u.hp>0&&(u.specials!==undefined?u.pendingSpecial!==undefined:legacyLevel(u.level)&&u.enhancementLevel!==u.level);
export const nextEnhancementLevel=(u:DefenseUnit)=>canChooseEnhancement(u)?u.level:milestones.find(n=>n>u.level);
export const enhancementCategory=(e:DefenseEnhancement):EnhancementCategory=>e.category??'performance';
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
  if(u.enhancementLevel!==undefined&&(!u.enhancement||!int(u.enhancementLevel,1)||!legacyLevel(u.enhancementLevel)||u.enhancementLevel>u.level))return false;
  if(!validSpecials(u,s?.enhancements??[]))return false;
  slots.add(u.slot);
 }
 return true;
}
function validSpecials(u:DefenseUnit,choices:readonly DefenseEnhancement[]):boolean{
 if(u.specials===undefined)return u.pendingSpecial===undefined;
 const known=(id:unknown)=>typeof id==='string'&&choices.some(e=>e.id===id);
 if(!Array.isArray(u.specials)||u.specials.length>4||!u.specials.every(e=>e&&typeof e==='object'&&known(e.id)&&(isAward(e.level)||isReplace(e.level))&&e.level<=u.level))return false;
 const ids=enhancementIds(u);
 if(ids.length>4||new Set(ids).size!==ids.length||new Set(u.specials.map(e=>e.level)).size!==u.specials.length)return false;
 const p=u.pendingSpecial;
 return p===undefined||!!p&&typeof p==='object'&&p.level===u.level&&(isAward(p.level)||isReplace(p.level))&&!u.specials.some(e=>e.level===p.level)&&Array.isArray(p.options)&&p.options.length<=3&&
   p.options.every(id=>known(id)&&!ids.includes(id))&&new Set(p.options).size===p.options.length;
}
// Derived stats; enhancements never alter HP.
export function defenseStats(unit:DefenseUnit,catalog:readonly DefenseSpec[]):DefenseStats|undefined{
 const s=specFor(catalog,unit.type),base=s?.stats?.[unit.level-1];
 if(!base)return undefined;
 const selected=enhancementIds(unit),mods=s?.enhancements?.filter(e=>selected.includes(e.id))??[];
 const b=(key:'damage'|'range'|'intervalMs'|'frequencyPercent'|'resistancePercent'|'slowPercent'|'attackSlowPercent')=>mods.reduce((sum,e)=>sum+(e.bonus[key]??0),0);
 const calc={...base,damage:base.damage+b('damage'),range:base.globalRange?base.range:base.range+b('range'),intervalMs:Math.max(base.minIntervalMs??1,(base.intervalMs+b('intervalMs'))/Math.max(.01,1+((base.frequencyPercent??0)+b('frequencyPercent'))/100)),resistancePercent:Math.min(100,base.resistancePercent+b('resistancePercent')),slowPercent:Math.min(nightBalance.maxSlow,base.slowPercent+b('slowPercent'))};
 if(!s?.effects19)return calc;
 const special:Partial<SpecialEffects>={};
 for(const e of mods)for(const key of Object.keys(e.effect??{}) as (keyof SpecialEffects)[])special[key]=(special[key]??0)+(e.effect?.[key]??0);
 const capped=Math.min(enhancedBattle.damageBonusCap,special.damage??0);
 if(capped)special.damage=capped;
 if(special.critical)special.critical=Math.min(enhancedBattle.critChanceCap,special.critical);
 if(special.penetration){
  const pierce=base.armorPierce??0;
  special.penetration=Math.min(special.penetration,Math.max(0,(enhancedBattle.penetrationCap-pierce)/(1-pierce)));
 }
 const radius=base.blastRadius;
 return {...calc,levelDps:base.damage*1000/base.intervalMs,special,
  ...(radius!==undefined?{blastRadius:radius*(1+(special.radius??0))}:{}),
  ...(base.attackSlowPercent!==undefined?{attackSlowPercent:Math.min(enhancedBattle.attackSlowCap,base.attackSlowPercent+b('attackSlowPercent'))}:{}),
  ...(base.controlDurationMs!==undefined?{controlDurationMs:Math.round(base.controlDurationMs*(1+(special.duration??0)))}:{})};
}
const tracked=['damage','intervalMs','range','resistancePercent','slowPercent','attackSlowPercent','blastRadius','controlDurationMs'] as const;
function withIds(unit:DefenseUnit,ids:readonly string[]):DefenseUnit{
 return {...unit,enhancement:undefined,specials:ids.map(id=>({id,level:2}))};
}
function useful(unit:DefenseUnit,ids:readonly string[],id:string,catalog:readonly DefenseSpec[]):boolean{
 const base=defenseStats(withIds(unit,ids),catalog),next=defenseStats(withIds(unit,[...ids,id]),catalog);
 return !!base&&!!next&&(tracked.some(k=>base[k]!==next[k])||Object.keys(next.special??{}).some(k=>(base.special?.[k as keyof SpecialEffects]??0)!==(next.special?.[k as keyof SpecialEffects]??0)));
}
export function replacementOptions(unit:DefenseUnit,id:string,catalog:readonly DefenseSpec[]):string[]{
 const ids=enhancementIds(unit);
 return ids.filter(old=>useful(unit,ids.filter(x=>x!==old),id,catalog));
}
export function eligibleDefenseEnhancements(unit:DefenseUnit,catalog:readonly DefenseSpec[]):readonly DefenseEnhancement[]{
 const choices=specFor(catalog,unit.type)?.enhancements??[],ids=enhancementIds(unit);
 // Existing single-choice saves keep their outstanding legacy offer.
 if(unit.specials===undefined)return choices.filter(e=>(e.archived===true||!specFor(catalog,unit.type)?.effects19)&&useful(unit,[],e.id,catalog));
 const p=unit.pendingSpecial;
 if(!p)return [];
 return p.options.flatMap(id=>{
  const choice=choices.find(e=>e.id===id);
  return choice&&!ids.includes(id)&&(isReplace(p.level)?replacementOptions(unit,id,catalog).length>0:ids.length<4&&useful(unit,ids,id,catalog))?[choice]:[];
 });
}
function hash(s:string):number{
 let value=2166136261;
 for(const ch of s)value=Math.imul(value^ch.charCodeAt(0),16777619);
 return value>>>0;
}
function newOffer(unit:DefenseUnit,catalog:readonly DefenseSpec[],seed:number):PendingEnhancement|undefined{
 if(!milestones.some(n=>n===unit.level))return undefined;
 const ids=enhancementIds(unit),key=seed+':'+unit.slot+':'+unit.type+':'+unit.level+':';
 const legal=(specFor(catalog,unit.type)?.enhancements??[]).filter((e,i,all)=>e.offer!==false&&all.findIndex(x=>x.id===e.id)===i&&!ids.includes(e.id)&&
  (isReplace(unit.level)?replacementOptions(unit,e.id,catalog).length>0:ids.length<4&&useful(unit,ids,e.id,catalog)));
 legal.sort((a,b)=>hash(key+a.id)-hash(key+b.id)||(a.id<b.id?-1:1));
 const first=(['performance','element','mechanism'] as const).flatMap(category=>legal.find(e=>enhancementCategory(e)===category)??[]);
 return {level:unit.level,options:[...first,...legal.filter(e=>!first.includes(e))].slice(0,3).map(e=>e.id)};
}
/** Only old empty drafts gain newly legal offers. Existing nonempty draws never change. */
export function refreshEmptyEnhancements(board:DefenseBoard,catalog:readonly DefenseSpec[],seed:number):DefenseBoard{
 let changed=false;
 const units=board.units.map(u=>{
  if(!u.pendingSpecial||u.pendingSpecial.options.length)return u;
  const pending=newOffer(u,catalog,seed);
  if(!pending?.options.length)return u;
  changed=true;
  return {...u,pendingSpecial:pending};
 });
 return changed?{...board,units}:board;
}
export const defenseRefund=(unit:DefenseUnit,phase:Phase)=>phase==='dusk'?unit.paidCost:Math.floor(unit.paidCost/2);
// Additional fee only: the material's already-paid purchase cost is not charged again.
// DEV-20 measured cost candidate; older paidCost values remain as paid.
const mergeFeeGrowth=.12,mergeFeeRounding=5;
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
 const upgraded:DefenseUnit={...main,level:main.level+1,hp,paidCost:main.paidCost+material.paidCost+fee,specials:main.specials??[]};
 const pending=newOffer(upgraded,catalog,state.seed??0);
 if(pending)upgraded.pendingSpecial=pending;
 if(!int(fee)||!int(upgraded.paidCost)||!int(board.purchased+fee)||!Number.isSafeInteger(money-fee))return reject('交易超出範圍');
 const quote={material,main,upgraded,fee};
 // A genuinely free merge remains possible even when already in debt.
 return fee>0&&money<fee?{...quote,ok:false,reason:'物資券不足'}:{...quote,ok:true,reason:''};
}
export function defenseTransaction(state:DefenseContext,action:DefenseAction,catalog:readonly DefenseSpec[]):DefenseResult{
 const reject=(reason:string):DefenseResult=>({state,reason});
 const {board,money,yardLevel,phase}=state;
 if(!Number.isSafeInteger(money)||!validDefenseBoard(board,yardLevel,catalog))return reject('防禦資料不合法');
 if(state.finished||(state.paused&&action.kind!=='enhance')||(phase!=='morning'&&phase!=='dusk'&&phase!=='night'))return reject('目前不可操作防禦設備');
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
  if(state.paused&&u.specials===undefined)return reject('暫停中不可變更舊版強化');
  if(!canChooseEnhancement(u))return reject('目前沒有待選強化');
  if(!eligibleDefenseEnhancements(u,catalog).some(e=>e.id===action.enhancement))return reject('強化選項不合法');
  if(u.specials===undefined){
   if(action.replace!==undefined)return reject('舊版強化不接受指定替換');
   return apply(board.units.map(x=>x.slot===u.slot?{...u,enhancement:action.enhancement,enhancementLevel:u.level}:x));
  }
  const replacing=isReplace(u.level);
  if(replacing?(action.replace===undefined||!replacementOptions(u,action.enhancement,catalog).includes(action.replace)):action.replace!==undefined)return reject('請選擇有效的替換項目');
  const {pendingSpecial:_done,...rest}=u;
  const next={...rest,specials:[...u.specials.filter(e=>e.id!==action.replace),{id:action.enhancement,level:u.level}]};
  if(u.enhancement===action.replace&&action.replace!==undefined){delete next.enhancement;delete next.enhancementLevel;}
  return apply(board.units.map(x=>x.slot===u.slot?next:x));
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
