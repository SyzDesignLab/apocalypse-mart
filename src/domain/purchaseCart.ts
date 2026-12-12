import {purchase,type PurchasingRun} from './procurement';
import {capacity} from './inventory';
export type CartLine={productId:string;quantity:number};
export type CartRun=PurchasingRun&{purchaseCart:CartLine[]};
export function orderAmount(run:CartRun){return run.purchaseCart.reduce((n,l)=>n+l.quantity*(run.supplier.offers.find(o=>o.productId===l.productId)?.price??0),0);}
export function reservedKinds(run:CartRun){return new Set([...run.inventory.items.map(i=>i.productId),...run.purchaseCart.map(l=>l.productId)]);}
export function selectionBlock(run:CartRun,id:string,delta=1):string|null {
 const offer=run.supplier.offers.find(o=>o.productId===id);
 if(!offer)return '商品無法採購';
 const kinds=reservedKinds(run);kinds.add(id);
 if(kinds.size>capacity(run.inventory.level))return '貨架格不足';
 const selected=run.purchaseCart.find(l=>l.productId===id)?.quantity??0;
 const added=Math.max(0,Math.min(delta,offer.remaining-selected));
 if(orderAmount(run)+added*offer.price>run.money)return '金額不足';
 return null;
}
export function editPurchaseCart<T extends CartRun>(run:T,id:string,delta:number):T {
 if(run.finished||run.phase!=='morning'||!Number.isSafeInteger(delta))return run;
 const offer=run.supplier.offers.find(o=>o.productId===id);
 if(!offer||(delta>0&&selectionBlock(run,id,delta)))return run;
 const old=run.purchaseCart.find(i=>i.productId===id)?.quantity??0;
 const quantity=Math.max(0,Math.min(offer.remaining,old+delta));
 if(quantity===old)return run;
 const purchaseCart=old===0?[...run.purchaseCart,{productId:id,quantity}]:run.purchaseCart.flatMap(i=>i.productId!==id?[i]:quantity?[{...i,quantity}]:[]);
 return {...run,purchaseCart};
}
export function previewPurchase<T extends CartRun>(run:T){
 const requested=run.purchaseCart.reduce((n,l)=>n+l.quantity,0);
 const warnings:string[]=[];
 if(requested&&orderAmount(run)>run.money)warnings.push('金額不足');
 if(reservedKinds(run).size>capacity(run.inventory.level))warnings.push('貨架格不足');
 if(warnings.length)return {run,lines:run.purchaseCart.map(l=>({...l,bought:0,spent:0,reason:warnings.join('、')})),spent:0,bought:0,requested,warnings};
 let next=run;let spent=0;let bought=0;
 const lines=run.purchaseCart.map(line=>{
  const result=purchase(next,line.productId,line.quantity);
  next=result.run;spent+=result.spent;bought+=result.bought;
  return {...line,bought:result.bought,spent:result.spent,reason:result.reason};
 });
 if(bought!==requested){
  for(const line of lines)if(line.reason&&!warnings.includes(line.reason))warnings.push(line.reason);
  return {run,lines:lines.map(l=>({...l,bought:0,spent:0})),spent:0,bought:0,requested,warnings};
 }
 return {run:{...next,purchaseCart:[]},lines,spent,bought,requested,warnings};
}
export function purchaseWarnings(plan:ReturnType<typeof previewPurchase>):string[]{return plan.warnings;}
