import {processingConfig as processing} from '../data/processing';
import type {ProcessingState} from './processing';
import {adjusted,needCategories} from './market';
import type {MarketEvent} from '../data/marketEvents';
import { gameConfig } from '../config/game';
import { products, productById } from '../data/products';
import { legacyTemplates, templates, templateById, type Need, type OrderTemplate, processingOrder, processingPairOrder } from '../data/orders';
import {paperBagId,bagSalePrice,bagsOf,bagValue,type BagStock} from './bags';
import { removeStock, type Inventory } from './inventory';

export const ratings = ['非常滿意','滿意','普通','不滿意'] as const;
export type Rating = typeof ratings[number];
export type SaleMode = 'exact' | 'substitute' | 'partial' | 'reject' | 'wrong' | 'overBudget' | 'penalty' | 'bagPenalty' | 'budgetSale';
export type Receipt = { orderIndex: number; mode: SaleMode; rating: Rating; items: string[]; subtotal: number; tip: number; cost: number; bagFine?:number;compensated?:string[] };
export type TradingDay = { day: number; orderIds: string[]; prices: Record<string,number>; index: number; cart: string[]; receipts: Receipt[]; closed: boolean; orderModel?:2|3|4;bagOrders?:('with'|'separate'|'only'|null)[];packed?:number[];handed?:number[];bagModel?:2|3 };
type TradingRun = { day:number; phase:string; money:number; finished:boolean; inventory:Inventory; trading:TradingDay; processing?:ProcessingState;bagStock?:BagStock };

// Model 1 is retained verbatim for saved days from V1–V8.
export function generateTradingDay(seed:number, day:number,event?:MarketEvent,model:1|2|3|4=1): TradingDay {
  if(model===2)return variedTradingDay(seed,day,event);
  if(model===3||model===4){
    const base=variedTradingDay(seed,day,event);
    const orders=base.orderIds.map(id=>templateById(id)!);
    const candidates=orders.map((o,i)=>({o,i})).filter(({i})=>orders.some((o,j)=>j!==i&&categoryOrder(o)));
    const target=candidates.find(({o})=>!event||!o.needs.some(n=>needCategories(n).includes(event.category)))??candidates[0]!;
    return {...base,orderModel:model,orderIds:base.orderIds.map((id,i)=>i===target.i?(model===4&&day%2===1?processingPairOrder.id:processingOrder.id):id)};
  }
  let state = (seed ^ Math.imul(day,0x85ebca6b) ^ 0xc2b2ae35) >>> 0;
  const count = Math.min(gameConfig.maxDailyCustomers,gameConfig.firstDailyCustomers+day-1);
  let increased=false;
  const orderIds = Array.from({length:count},(_,i)=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    // First customer is predictable during greybox onboarding.
    if(day===1&&i===0)return 'water';
    const base=legacyTemplates[state % legacyTemplates.length]!;
    if(event&&event.demandPercent>0&&!base.needs.some(n=>needCategories(n).includes(event.category))&&(!increased||((state>>>16)%100)<event.demandPercent)){
      const preferred=legacyTemplates.filter(t=>t.needs.some(n=>needCategories(n).includes(event.category)));
      if(preferred.length){increased=true;return preferred[state%preferred.length]!.id;}
    }
    return base.id;
  });
  return {day,orderIds,prices:Object.fromEntries(products.map(p=>[p.id,event?.category===p.category?adjusted(p.baseSale,event.salePercent):p.baseSale])),index:0,cart:[],receipts:[],closed:false};
}
const specific=(t:OrderTemplate)=>t.needs.some(n=>n.kind==='product');
const categoryOrder=(t:OrderTemplate)=>t.needs.some(n=>n.kind==='category');
function variedTradingDay(seed:number,day:number,event?:MarketEvent):TradingDay{
 let state=(seed^Math.imul(day,0x85ebca6b)^0x734acd21)>>>0;
 const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state;};
 const pick=(pool:readonly OrderTemplate[])=>pool[next()%pool.length]!;
 const count=Math.min(gameConfig.maxDailyCustomers,gameConfig.firstDailyCustomers+day-1);
 const selected:OrderTemplate[]=[];
 const unused=(pool:readonly OrderTemplate[],others:readonly OrderTemplate[])=>pool.filter(t=>!others.some(o=>o.id===t.id||o.budget===t.budget));
 for(let i=0;i<count;i++){
  if(day===1&&i===0){selected.push(legacyTemplates[0]!);continue;}
  const pool=unused(templates,selected);
  const needsType=i===0?specific:i===1?categoryOrder:()=>true;
  const matching=pool.filter(needsType);
  selected.push(pick(matching.length?matching:pool));
 }
 if(event&&event.demandPercent>0){
  const relevant=(t:OrderTemplate)=>t.needs.some(n=>needCategories(n).includes(event.category));
  let increased=false;
  // Replace only unrelated orders. Preserve at least one specified and category order,
  // unique budgets, customer count and all pre-existing relevant orders.
  for(let i=0;i<selected.length;i++){
   const base=selected[i]!;
   if((day===1&&i===0)||relevant(base))continue;
   if(increased&&next()%100>=event.demandPercent)continue;
   const others=selected.filter((_,j)=>j!==i);
   const pool=unused(templates.filter(relevant),others).filter(t=>
    (specific(t)||others.some(specific))&&(categoryOrder(t)||others.some(categoryOrder)));
   if(pool.length){selected[i]=pick(pool);increased=true;}
  }
 }
 return {day,orderModel:2,orderIds:selected.map(t=>t.id),prices:Object.fromEntries(products.map(p=>[p.id,event?.category===p.category?adjusted(p.baseSale,event.salePercent):p.baseSale])),index:0,cart:[],receipts:[],closed:false};
}
// New daily orders only, old generated days retain their original dialogue.
export function withBagOrders(trading:TradingDay,seed:number,model:1|2|3=1):TradingDay{
 if(model===1&&trading.day<3)return trading;
 const bagOrders=trading.orderIds.map((id,i):'with'|'separate'|'only'|null=>{
  if(id===processingOrder.id||id===processingPairOrder.id||model>=2&&trading.day===1&&i===0)return null;
  let n=(seed^Math.imul(trading.day,0x9e3779b1)^Math.imul(i+1,0x85ebca6b))>>>0;
  n=Math.imul(n^(n>>>16),0x85ebca6b)>>>0;n=(n^(n>>>13))>>>0;
  return n%100<5?'only':model===3&&n%100<20?'separate':n%100<(model>=2?50:25)?'with':null;
 });
 return model>=2?{...trading,bagModel:model as 2|3,bagOrders}:bagOrders.some(Boolean)?{...trading,bagOrders}:trading;
}
export function currentOrder(trading:TradingDay):OrderTemplate|undefined{
 const base=templateById(trading.orderIds[trading.index]??'');if(!base)return undefined;
 const bag=trading.bagOrders?.[trading.index];const need:Need={kind:'product',value:paperBagId};
 if(bag==='only')return {...base,dialogue:'我只想買一個紙袋。',needs:[need],budget:1};
 if(bag==='with'||bag==='separate'){
  const suffix=trading.bagModel===3?(bag==='with'?[' 順便幫我裝進紙袋吧！',' 麻煩用紙袋裝起來喔。',' 再幫我裝個紙袋就好。']:[' 再給我一個空紙袋，分開給就好。',' 還要一個紙袋，不用把東西裝進去喔。',' 對了，紙袋另外給我，我有別的用途。'])[(trading.day+trading.index)%3]!: ' 再給我一個紙袋。';
  return {...base,dialogue:base.dialogue+suffix,needs:[...base.needs,need],budget:base.budget+bagSalePrice};
 }
 return base;
}
export const bagRequirement=(t:TradingDay)=>t.bagOrders?.[t.index]??null;
export const wantsBag=(trading:TradingDay)=>!!currentOrder(trading)?.needs.some(n=>n.kind==='product'&&n.value===paperBagId);
export const quantityInCart = (trading:TradingDay,id:string) => trading.cart.filter(x=>x===id).length;
export const checkoutName=(id:string)=>id===paperBagId?'紙袋':id===processing.outputId?processing.outputName:productById(id)?.name;
export const checkoutPrice=(trading:TradingDay,id:string)=>id===paperBagId?(wantsBag(trading)?bagSalePrice:0):id===processing.outputId?(trading.prices[processing.ingredientId]??0)+processing.premium:(trading.prices[id]??0);
export const preparedCosts=(p?:ProcessingState):number[]=>p?.preparedCosts??(p?.preparedCost?[p.preparedCost]:[]);
export const available = (run:TradingRun,id:string) => (id===paperBagId?bagsOf(run).quantity:id===processing.outputId?preparedCosts(run.processing).length:(run.inventory.items.find(i=>i.productId===id)?.quantity ?? 0))-quantityInCart(run.trading,id);
export const subtotal = (trading:TradingDay,cart=trading.cart) => cart.reduce((sum,id)=>sum+checkoutPrice(trading,id),0);
export function activeTrading(run:TradingRun) {return run.phase==='day' && !run.finished && !run.trading.closed && !!currentOrder(run.trading);}
export function changeCart<T extends TradingRun>(run:T,id:string,add:boolean,position?:number):T {
  if(!activeTrading(run) || !checkoutName(id)) return run;
  const cart=[...run.trading.cart];
  if(add) {
    if(id===paperBagId&&cart.includes(id))return run;
    if(available(run,id)<=0 || cart.length>=gameConfig.checkoutCartLimit) return run;
    cart.push(id);
  } else {
    const at=position!==undefined&&cart[position]===id?position:cart.lastIndexOf(id); if(at<0||run.trading.handed?.includes(at))return run; cart.splice(at,1);
    const {packed,handed,...trading}=run.trading;
    const next=id===paperBagId?[]:(packed??[]).filter(i=>i!==at).map(i=>i>at?i-1:i);
    const sent=(handed??[]).map(i=>i>at?i-1:i);
    return {...run,trading:{...trading,cart,...(next.length?{packed:next}:{}),...(sent.length?{handed:sent}:{})}};
  }
  return {...run,trading:{...run.trading,cart}};
}
export function packItem<T extends TradingRun>(run:T,index:number):T{
 if(!activeTrading(run)||run.trading.handed?.includes(index)||!run.trading.cart.includes(paperBagId)||!Number.isSafeInteger(index)||!run.trading.cart[index]||run.trading.cart[index]===paperBagId)return run;
 const {packed,...trading}=run.trading;const old=packed??[];
 const next=old.includes(index)?old.filter(i=>i!==index):[...old,index].sort((a,b)=>a-b);
 return {...run,trading:{...trading,...(next.length?{packed:next}:{})}};
}
export const readyToDeliver=(trading:TradingDay)=>trading.cart.length>0&&(!trading.cart.includes(paperBagId)||(bagRequirement(trading)==='separate'?!trading.packed?.length:trading.cart.every((id,i)=>id===paperBagId||trading.packed?.includes(i))));
function matches(id:string,need:Need,substitute:boolean):boolean {
  if(id===paperBagId||need.kind==='product'&&need.value===paperBagId)return need.kind==='product'&&id===need.value;
  if(id===processing.outputId||need.kind==='product'&&need.value===processing.outputId)return need.kind==='product'&&id===need.value;
  const p=productById(id); if(!p)return false;
  if(need.kind==='category')return p.category===need.value;
  if(need.kind==='purpose')return p.purpose===need.value;
  if(id===need.value)return true;
  const target=productById(need.value);
  return substitute && !!target && p.category===target.category && p.purpose===target.purpose;
}
// Bipartite matching: each scanned item fulfills at most one need.
function canMatch(cart:string[],needs:readonly Need[],substitute:boolean):boolean {
  if(cart.length>needs.length)return false;
  function visit(i:number,used:Set<number>):boolean {
    if(i===cart.length)return true;
    return needs.some((n,j)=>{
      if(used.has(j)||!matches(cart[i]!,n,substitute))return false;
      const next=new Set(used);next.add(j);return visit(i+1,next);
    });
  }
  return visit(0,new Set());
}
// Physical stock (including items on the counter), not the selected category or cart.
export function canFulfillOrder(run:TradingRun):boolean{
 const order=currentOrder(run.trading);if(!order)return false;
 const stock=new Map(run.inventory.items.map(i=>[i.productId,i.quantity]));
 stock.set(paperBagId,bagsOf(run).quantity);
 if(run.processing)stock.set(processing.outputId,preparedCosts(run.processing).length);
 function visit(i:number):boolean{
  if(i===order!.needs.length)return true;
  const need=order!.needs[i]!;
  for(const [id,n] of stock){if(n<=0||!matches(id,need,false))continue;
   stock.set(id,n-1);const ok=visit(i+1);stock.set(id,n);if(ok)return true;}
  if(run.processing&&need.kind==='product'&&need.value===processing.outputId){
   const raw=stock.get(processing.ingredientId)??0;
   if(raw>0){stock.set(processing.ingredientId,raw-1);const ok=visit(i+1);stock.set(processing.ingredientId,raw);if(ok)return true;}
  }
  return false;
 }
 return visit(0);
}
export const canOfferSubstitute=(run:TradingRun)=>!canFulfillOrder(run)&&evaluateCart(run.trading).mode==='substitute';
const matchingCart=(trading:TradingDay)=>wantsBag(trading)?trading.cart:trading.cart.filter(id=>id!==paperBagId);
export const canOfferPartial=(trading:TradingDay)=>evaluateCart(trading).mode==='partial';
// Prototype only: a stable per-customer decision, not a finalized balance value.
export const negotiationAccepted=(run:{seed:number;day:number;trading:TradingDay})=>((run.seed+run.day+run.trading.index)>>>0)%4!==0;
export function evaluateCart(trading:TradingDay):{mode:'exact'|'substitute'|'partial'|null;reason:string} {
  const order=currentOrder(trading);const cart=matchingCart(trading);
  if(!order||!cart.length)return {mode:null,reason:'請先取貨，或拒絕訂單'};
  if(subtotal(trading)>order.budget)return {mode:null,reason:'超出顧客預算'};
  if(cart.length===order.needs.length && canMatch(cart,order.needs,false))return {mode:'exact',reason:'符合全部需求'};
  if(cart.length===order.needs.length && canMatch(cart,order.needs,true))return {mode:'substitute',reason:'可推薦同用途替代商品'};
  if(cart.length<order.needs.length && canMatch(cart,order.needs,true))return {mode:'partial',reason:'可詢問部分成交'};
  return {mode:null,reason:'商品或數量不符合訂單'};
}
export function hint(trading:TradingDay):string {
  const order=currentOrder(trading);
  if(!order)return '';
  return order.needs.map(n=>n.kind==='product'?(checkoutName(n.value)??n.value):n.value).join(' ＋ ')+'；預算 物資券 '+order.budget;
}
export function closeTrading<T extends TradingRun>(run:T):T {
  if(!activeTrading(run))return run;
  const {packed:_packed,handed:_handed,...trading}=run.trading;
  return {...run,phase:'dusk',trading:{...trading,cart:[],closed:true}};
}
export function legacyDirectMode(trading:TradingDay):SaleMode {
  if(evaluateCart(trading).mode==='exact')return 'exact';
  const order=currentOrder(trading);
  return order&&subtotal(trading)>order.budget?'overBudget':'wrong';
}
export function directMode(trading:TradingDay):SaleMode {
  if(evaluateCart(trading).mode==='exact')return 'exact';
  const order=currentOrder(trading);
  if(order&&matchingCart(trading).length===order.needs.length&&canMatch(matchingCart(trading),order.needs,false)&&subtotal(trading)>order.budget)return 'budgetSale';
  return 'penalty';
}
export const cashPenalty=(receipt:Receipt)=>receipt.mode==='bagPenalty'?(receipt.bagFine??bagSalePrice):receipt.mode==='penalty'?receipt.cost:0;
export const budgetDiscount=(receipt:Receipt,trading:TradingDay)=>receipt.mode==='budgetSale'?subtotal({...trading,index:receipt.orderIndex},receipt.items)-receipt.subtotal:0;
export function customerResponse(receipt:Receipt):string {
  switch(receipt.mode){
    case 'exact':return '「太好了，正是我要的！謝謝你。」';
    case 'substitute':return '「這個也可以，謝謝你幫我找替代品。」';
    case 'partial':return '「雖然沒有買齊，但至少有一些，謝謝。」';
    case 'bagPenalty':return '「欸，我不是這樣要的紙袋啦！」';
    case 'reject':return '「什麼？那算了，我不買了！」';
    case 'budgetSale':return '「東西是對的，但太貴了！我只能付預算內的錢。」';
    case 'overBudget':return '「這超過我的預算了！我不買了。」';
    default:return '「我明明不是要這些東西！你有沒有在聽？」';
  }
}
export function reaction(receipt:Receipt):string {
  return receipt.rating==='不滿意'?customerResponse(receipt):'';
}
// Find a maximum exact assignment so one handed item cannot satisfy two needs.
function missingNeeds(items:string[],needs:readonly Need[]):Need[]{
 let best:number[]=[];
 function visit(i:number,used:number[]){
  if(i===items.length){if(used.length>best.length)best=used;return;}
  visit(i+1,used);
  for(let j=0;j<needs.length;j++)if(!used.includes(j)&&matches(items[i]!,needs[j]!,false))visit(i+1,[...used,j]);
 }
 visit(0,[]);return needs.filter((_,i)=>!best.includes(i));
}
export function settle<T extends TradingRun>(run:T,mode:SaleMode):{run:T;receipt?:Receipt;reason?:string} {
  if(!activeTrading(run))return {run,reason:'目前無可處理的顧客'};
  const trading=run.trading;
  if(mode!=='reject'&&mode!=='bagPenalty'&&!readyToDeliver(trading))return {run,reason:'請先將所有商品裝進紙袋'};
  if(mode==='wrong'||mode==='overBudget')return {run,reason:'舊版交易方式不再使用'};
  if(mode==='bagPenalty'){
    if(!trading.cart.length||!['with','separate'].includes(bagRequirement(trading)??''))return {run,reason:'目前不能使用此成交方式'};
  }else if(mode==='penalty'||mode==='budgetSale'){
    if(!trading.cart.length||directMode(trading)!==mode)return {run,reason:'目前不能使用此成交方式'};
  }else if(mode!=='reject'&&evaluateCart(trading).mode!==mode)return {run,reason:'訂單不符合此成交方式'};
  let inventory=run.inventory;
  const items=mode==='reject'?[]:[...trading.cart];
  const sold=items;
  let cost=0,bagFine:number|undefined;const compensated:string[]=[];
  let prepared=run.processing;
  let bagStock=run.bagStock;
  for(const id of new Set(sold)) {
    if(id===paperBagId){const b=bagsOf(run);if(b.quantity<1||sold.filter(x=>x===id).length!==1)return {run,reason:'紙袋不足'};cost+=bagValue(b.quantity)-bagValue(b.quantity-1);bagStock={...b,quantity:b.quantity-1};continue;}
    if(id===processing.outputId){
      const costs=preparedCosts(prepared),count=sold.filter(x=>x===id).length;
      if(!prepared||costs.length<count)return {run,reason:'加工成品不足'};
      cost+=costs.slice(0,count).reduce((sum,n)=>sum+n,0);
      const rest=costs.slice(count);
      prepared={...prepared,preparedCost:rest.reduce((sum,n)=>sum+n,0),preparedCosts:rest};continue;
    }
    const before=inventory.items.find(i=>i.productId===id);
    const next=removeStock(inventory,id,sold.filter(x=>x===id).length);
    if(!before||!next)return {run,reason:'庫存不足'};
    cost+=before.totalCost-(next.items.find(i=>i.productId===id)?.totalCost??0);
    inventory=next;
  }
  if(mode==='bagPenalty'){
    const missing=missingNeeds(items,currentOrder(trading)!.needs);
    bagFine=0;
    for(const need of [...missing].sort((a,b)=>Number(b.kind==='product')-Number(a.kind==='product'))){
      if(need.kind==='product'&&need.value===paperBagId){
        bagFine+=bagSalePrice;
        const b=bagStock??bagsOf(run);
        if(b.quantity>0&&!items.includes(paperBagId)){cost+=bagValue(b.quantity)-bagValue(b.quantity-1);bagStock={...b,quantity:b.quantity-1};items.push(paperBagId);compensated.push(paperBagId);}
        continue;
      }
      const candidates=products.filter(p=>matches(p.id,need,false)).sort((a,b)=>a.baseCost-b.baseCost||a.id.localeCompare(b.id));
      const stocked=candidates.find(p=>inventory.items.some(i=>i.productId===p.id&&i.quantity>0));
      if(stocked){
        const before=inventory.items.find(i=>i.productId===stocked.id)!;
        const next=removeStock(inventory,stocked.id,1)!;
        const removed=before.totalCost-(next.items.find(i=>i.productId===stocked.id)?.totalCost??0);
        bagFine+=removed;cost+=removed;inventory=next;items.push(stocked.id);compensated.push(stocked.id);
      }else bagFine+=candidates[0]?.baseCost??0; // prototype compensation when unavailable
    }
    if(!missing.length)bagFine=bagSalePrice; // wrong packaging with all requested items
  }
  const amount=mode==='penalty'||mode==='bagPenalty'?0:mode==='budgetSale'?currentOrder(trading)!.budget:subtotal(trading,sold);
  const penalty=mode==='bagPenalty'?(bagFine??bagSalePrice):mode==='penalty'?cost:0;
  const tip=0; // Tips are disabled; the receipt field remains for historical saves.
  if(!Number.isSafeInteger(run.money+amount+tip-penalty)||!Number.isSafeInteger(cost))return {run,reason:'數值超出可儲存範圍'};
  const rating:Rating=mode==='exact'?ratings[0]:mode==='substitute'?ratings[1]:mode==='partial'?ratings[2]:ratings[3];
  const receipt:Receipt={orderIndex:trading.index,mode,rating,items,subtotal:amount,tip,cost,...(bagFine!==undefined?{bagFine,compensated}:{})};
  const index=trading.index+1;
  const closed=index===trading.orderIds.length;
  const {packed:_packed,handed:_handed,...clearedTrading}=trading;
  return {run:{...run,phase:closed?'dusk':run.phase,money:run.money+amount+tip-penalty,inventory,...(prepared?{processing:prepared}:{}),...(bagStock?{bagStock}:{}),trading:{...clearedTrading,index,cart:[],receipts:[...trading.receipts,receipt],closed}},receipt};
}
// Handed goods remain reserved in the cart until one atomic sale is committed.
export function handedTrading(trading:TradingDay):TradingDay{
 const indices=trading.handed??[];const cart=indices.map(i=>trading.cart[i]!);
 const {handed:_handed,packed:_packed,...base}=trading;
 const packed=indices.flatMap((i,j)=>trading.packed?.includes(i)?[j]:[]);
 return {...base,cart,...(packed.length?{packed}:{})};
}
export function finishHanded<T extends TradingRun>(run:T,mode:SaleMode){
 const result=settle({...run,trading:handedTrading(run.trading)},mode);
 return result.receipt?result:{...result,run};
}
// A single counter drop commits the entire cart. Legacy handed indices are ignored here
// and normalized when the save is opened; no stock was removed by old reservations.
export function deliverGoods<T extends TradingRun>(run:T,source:'shelf'|'counter',id:string,agreed?:SaleMode|null):{run:T;receipt?:Receipt;reason?:string}{
 if(!activeTrading(run)||source!=='counter'||!run.trading.cart.includes(id))return {run,reason:'請先點擊取貨放至櫃檯'};
 const t=run.trading,requirement=bagRequirement(t),bag=t.cart.includes(paperBagId);
 const possible=canFulfillOrder(run),mode=evaluateCart(t).mode;
 const negotiated=!possible&&(agreed==='partial'&&mode==='partial'||agreed==='substitute'&&mode==='substitute');
 const {handed:_old,...trading}=t;
 const next={...run,trading};
 if(requirement==='with'){
   if(!bag&&!(negotiated&&!bagsOf(run).quantity)||bag&&(!readyToDeliver(t)||!negotiated&&!t.packed?.length)){
     if(!possible&&!negotiated&&(mode==='partial'||mode==='substitute'))return {run,reason:'請先和顧客協商'};
     return settle(next,'bagPenalty');
   }
 }else if(requirement==='separate'){
   if(t.packed?.length||!bag&&!(negotiated&&!bagsOf(run).quantity)){
     if(!possible&&!negotiated&&(mode==='partial'||mode==='substitute'))return {run,reason:'請先和顧客協商'};
     return settle(next,'bagPenalty');
   }
 }else if(bag&&!readyToDeliver(t))return {run,reason:'請先裝好商品再交付'};
 if(negotiated)return settle(next,agreed as 'partial'|'substitute');
 if(!possible&&(mode==='partial'||mode==='substitute'))return {run,reason:'請先和顧客協商'};
 return settle(next,directMode(t));
}
export function totals(day:TradingDay) {
  return day.receipts.reduce((s,r)=>({revenue:s.revenue+r.subtotal+r.tip,tip:s.tip+r.tip,cost:s.cost+r.cost,penalty:s.penalty+cashPenalty(r),transactions:s.transactions+(r.mode==='reject'||r.mode==='overBudget'||r.mode==='penalty'||r.mode==='bagPenalty'?0:1)}),{revenue:0,tip:0,cost:0,penalty:0,transactions:0});
}
