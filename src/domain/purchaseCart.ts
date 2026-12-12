import {purchase,type PurchasingRun} from './procurement';
import {capacity} from './inventory';
export type CartLine={productId:string;quantity:number};
export type CartRun=PurchasingRun&{purchaseCart:CartLine[]};
export function orderAmount(run:CartRun){return run.purchaseCart.reduce((n,l)=>n+l.quantity*(run.supplier.offers.find(o=>o.productId===l.productId)?.price??0),0);}
export function reservedKinds(run:CartRun){return new Set([...run.inventory.items.map(i=>i.productId),...run.purchaseCart.map(l=>l.productId)]);}
export function selectionBlock(run:CartRun,id:string):string|null {
  if(run.money<0)return '金額不足';
  const kinds=reservedKinds(run);
  if(!kinds.has(id)&&kinds.size>=capacity(run.inventory.level))return '倉庫格不足';
  return null;
}
export function editPurchaseCart<T extends CartRun>(run:T,id:string,delta:number):T {
  if(run.finished||run.phase!=='morning'||!Number.isSafeInteger(delta))return run;
  const offer=run.supplier.offers.find(o=>o.productId===id);
  if(!offer||(delta>0&&selectionBlock(run,id)))return run;
  const old=run.purchaseCart.find(i=>i.productId===id)?.quantity??0;
  const quantity=Math.max(0,Math.min(offer.remaining,old+delta));
  if(quantity===old)return run;
  const purchaseCart=old===0?[...run.purchaseCart,{productId:id,quantity}]:run.purchaseCart.flatMap(i=>i.productId!==id?[i]:quantity?[{...i,quantity}]:[]);
  return {...run,purchaseCart};
}
export function previewPurchase<T extends CartRun>(run:T){
  let next=run;let spent=0;let bought=0;
  const lines=run.purchaseCart.map(line=>{
    const result=purchase(next,line.productId,line.quantity);
    next=result.run;spent+=result.spent;bought+=result.bought;
    return {...line,bought:result.bought,spent:result.spent,reason:result.reason};
  });
  const unfilled=lines.filter(l=>l.quantity>l.bought).map(l=>({productId:l.productId,quantity:l.quantity-l.bought}));
  // One plan is shared by preview and commit; no payment for unfilled items.
  return {run:{...next,purchaseCart:unfilled},lines,spent,bought,requested:run.purchaseCart.reduce((n,l)=>n+l.quantity,0)};
}
export function purchaseWarnings(plan:ReturnType<typeof previewPurchase>):string[]{
  const warnings=new Set<string>();
  for(const line of plan.lines){
    if(line.bought===line.quantity)continue;
    if(line.reason?.includes('負債'))warnings.add('金額不足');
    if(line.reason?.includes('倉庫'))warnings.add('倉庫格不足');
  }
  return [...warnings];
}
