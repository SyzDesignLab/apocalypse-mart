import type {Run} from './session';
export const paperBagId='paper-bag';
export const bagPackSize=200;
export const bagPackPrice=10;
export const bagSalePrice=1;
export type BagStock={quantity:number;purchased:number};
export const bagsOf=(run:{bagStock?:BagStock}):BagStock=>run.bagStock??{quantity:0,purchased:0};
// Keep integer voucher accounting; every twentieth consumed bag recognizes one voucher.
export const bagValue=(quantity:number)=>Math.ceil(quantity/20);
export function buyPaperBags(run:Run):{run:Run;reason:string}{
 if(run.phase!=='morning'||run.finished||run.radioPending)return {run,reason:'目前不可購買紙袋'};
 if(run.money<bagPackPrice)return {run,reason:'物資券不足'};
 const b=bagsOf(run);
 if(!Number.isSafeInteger(b.quantity+bagPackSize)||!Number.isSafeInteger(b.purchased+bagPackPrice))return {run,reason:'數值超出範圍'};
 return {run:{...run,money:run.money-bagPackPrice,bagStock:{quantity:b.quantity+bagPackSize,purchased:b.purchased+bagPackPrice}},reason:'已購買200個紙袋，支出10物資券'};
}
