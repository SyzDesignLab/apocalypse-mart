import {fundedRun,reimburseTestPurchase} from './devSettings';
import {purchase} from './procurement';
import {inventoryCapacity,maxShelfSlots,shelfPrice} from './inventory';
import {build} from './construction';
import {buyPaperBags,bagPackPrice} from './bags';
import {buyHotWater} from './processing';
import {processingConfig} from '../data/processing';
import {productById} from '../data/products';
import type {Run} from './session';
export type CartLine={productId:string;quantity:number};
export type CartRun=Run;
export const supplyIds=['shop-shelf','shop-bags','shop-heater'] as const;
export const isSupply=(id:string)=>supplyIds.some(s=>s===id);
export const purchaseName=(id:string)=>id==='shop-shelf'?'貨架':id==='shop-bags'?'紙袋補充包':id==='shop-heater'?'熱水機':productById(id)?.name??id;
export function offerOf(run:CartRun,id:string){
 if(id==='shop-shelf')return {productId:id,price:shelfPrice,remaining:maxShelfSlots-inventoryCapacity(run.inventory)};
 if(id==='shop-bags')return {productId:id,price:bagPackPrice,remaining:10}; // prototype per-order cap
 if(id==='shop-heater')return {productId:id,price:processingConfig.price,remaining:run.processing?0:1};
 return run.supplier.offers.find(o=>o.productId===id);
}
export function orderAmount(run:CartRun){return run.purchaseCart.reduce((n,l)=>n+l.quantity*(offerOf(run,l.productId)?.price??0),0);}
export function reservedKinds(run:CartRun){return new Set([...run.inventory.items.map(i=>i.productId),...run.purchaseCart.filter(l=>!isSupply(l.productId)).map(l=>l.productId)]);}
export const reservedCapacity=(run:CartRun)=>inventoryCapacity(run.inventory)+(run.purchaseCart.find(l=>l.productId==='shop-shelf')?.quantity??0);
export function selectionPlan(run:CartRun,id:string,delta=1):{added:number;warning:string|null} {
 if(run.finished||run.phase!=='morning'||run.radioPending||!Number.isSafeInteger(delta)||delta<=0)return {added:0,warning:null};
 const offer=offerOf(run,id);if(!offer)return {added:0,warning:'商品無法採購'};
 const kinds=reservedKinds(run);if(!isSupply(id)){kinds.add(id);if(kinds.size>reservedCapacity(run))return {added:0,warning:'貨架格不足'};}
 const selected=run.purchaseCart.find(l=>l.productId===id)?.quantity??0;
 return {added:Math.max(0,Math.min(delta,offer.remaining-selected)),warning:null};
}
export function selectionBlock(run:CartRun,id:string,delta=1):string|null {
 const plan=selectionPlan(run,id,delta);return plan.added===0?plan.warning:null;
}
export function editPurchaseCart<T extends CartRun>(run:T,id:string,delta:number):T {
 if(run.finished||run.phase!=='morning'||run.radioPending||!Number.isSafeInteger(delta)||!offerOf(run,id))return run;
 const old=run.purchaseCart.find(i=>i.productId===id)?.quantity??0;
 const quantity=delta>0?old+selectionPlan(run,id,delta).added:Math.max(0,old+delta);
 if(quantity===old)return run;
 const purchaseCart=old===0?[...run.purchaseCart,{productId:id,quantity}]:run.purchaseCart.flatMap(i=>i.productId!==id?[i]:quantity?[{...i,quantity}]:[]);
 return {...run,purchaseCart};
}
export function previewPurchase(run:CartRun){
 const funded=fundedRun(run),result=normalPreviewPurchase(funded);
 if(funded===run)return result;
 if(result.run===funded)return {...result,run};
 return {...result,run:reimburseTestPurchase(run,funded,result.run),spent:0,lines:result.lines.map(l=>({...l,spent:0}))};
}
function normalPreviewPurchase(run:CartRun){
 const requested=run.purchaseCart.reduce((n,l)=>n+l.quantity,0);
 const warnings:string[]=[];
 if(requested&&orderAmount(run)>run.money)warnings.push('物資券不足');
 if(reservedKinds(run).size>reservedCapacity(run))warnings.push('貨架格不足');
 if(run.finished||run.phase!=='morning'||run.radioPending)warnings.push('目前不可採購');
 for(const l of run.purchaseCart)if(l.quantity>(offerOf(run,l.productId)?.remaining??0))warnings.push('供應量不足');
 const failed=()=>({run,lines:run.purchaseCart.map(l=>({...l,bought:0,spent:0,reason:warnings.join('、')})),spent:0,bought:0,requested,warnings});
 if(warnings.length)return failed();
 let next:Run=run;let spent=0;let bought=0;
 const sorted=[...run.purchaseCart].sort((a,b)=>Number(b.productId==='shop-shelf')-Number(a.productId==='shop-shelf'));
 const lines=sorted.map(line=>{
  if(!isSupply(line.productId)){const result=purchase(next,line.productId,line.quantity);next=result.run;spent+=result.spent;bought+=result.bought;return {...line,bought:result.bought,spent:result.spent,reason:result.reason};}
  let count=0,cost=0,reason:string|null=null;
  for(let i=0;i<line.quantity;i++){
   const result=line.productId==='shop-shelf'?build(next,{kind:'buyShelf'}):line.productId==='shop-bags'?buyPaperBags(next):buyHotWater(next);
   if(result.run===next){reason=result.reason;break;}cost+=next.money-result.run.money;next=result.run;count++;
  }
  spent+=cost;bought+=count;return {...line,bought:count,spent:cost,reason};
 });
 if(bought!==requested){for(const l of lines)if(l.reason&&!warnings.includes(l.reason))warnings.push(l.reason);return failed();}
 return {run:{...next,purchaseCart:[]},lines,spent,bought,requested,warnings};
}
export function purchaseWarnings(plan:ReturnType<typeof previewPurchase>):string[]{return plan.warnings;}
