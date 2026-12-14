import {processingConfig as c} from '../data/processing';
import {activeTrading,currentOrder,available,changeCart,preparedCosts,quantityInCart} from './checkout';
import {removeStock} from './inventory';
import type {Run} from './session';
export type ProcessingState={ownedSince:number;preparedCost:number;preparedCosts?:number[]};
type Result={run:Run;reason:string};
export function buyHotWater(run:Run):Result{
 if(run.finished||run.phase!=='morning'||run.processing)return {run,reason:'目前不可購買設備'};
 if(run.money<c.price)return {run,reason:'物資券不足'};
 return {run:{...run,money:run.money-c.price,processing:{ownedSince:run.day,preparedCost:0}},reason:'已購買熱水機，次日起接收沖泡訂單'};
}
export function brew(run:Run):Result{
 const p=run.processing;
 if(!p||run.feedbackPending||run.trading.negotiation||!activeTrading(run)||!currentOrder(run.trading)?.needs.some(n=>n.kind==='product'&&n.value===c.outputId))return {run,reason:'僅接到沖泡訂單後才能加工'};
 const requested=currentOrder(run.trading)!.needs.filter(n=>n.kind==='product'&&n.value===c.outputId).length;
 if(preparedCosts(p).length>=requested)return {run,reason:'已完成所需沖泡數量'};
 if(available(run,c.ingredientId)<1)return {run,reason:'泡麵原料不足'};
 const before=run.inventory.items.find(i=>i.productId===c.ingredientId)!;
 const inventory=removeStock(run.inventory,c.ingredientId,1);
 if(!inventory)return {run,reason:'泡麵原料不足'};
 const cost=before.totalCost-(inventory.items.find(i=>i.productId===c.ingredientId)?.totalCost??0);
 return {run:{...run,inventory,processing:{...p,preparedCost:p.preparedCost+cost,preparedCosts:[...preparedCosts(p),cost]}},reason:'沖泡完成，請送至收銀台'};
}
export function sendPrepared(run:Run):Result{
 if(run.feedbackPending)return {run,reason:'請先完成顧客回饋'};
 const next=changeCart(run,c.outputId,true);
 return {run:next,reason:next===run?'無可送出的成品或收銀台已滿':'已送至收銀台'};
}

// Commit raw consumption and counter reservation together, before playing the visual effect.
export function brewAndSend(run:Run):Result{
 const result=brew(run);
 if(result.run===run)return result;
 const sent=sendPrepared(result.run);
 return sent.run===result.run?{run,reason:'櫃檯已滿，請先整理商品'}:{run:sent.run,reason:'沖泡完成，已送至櫃檯'};
}
export const requestedPrepared=(run:Run)=>currentOrder(run.trading)?.needs.filter(n=>n.kind==='product'&&n.value===c.outputId).length??0;
export const counterPrepared=(run:Run)=>quantityInCart(run.trading,c.outputId);
