import type {BagStock} from './bags';
import {processingConfig as c} from '../data/processing';
import type {DefenseBoard} from './defense';
import type {Construction} from './construction';
import type {BattleResult} from './battleResult';
import {combatTotals} from './nightCombat';
import {gateMax,hasGatePrecision} from '../config/construction';
import type {ProcessingState} from './processing';
import {gameConfig} from '../config/game';
import type {MarketState} from './market';
import {generateSupplier,type PurchasingRun} from './procurement';
import {totals,budgetDiscount,processingFees,ratings,type TradingDay} from './checkout';
export type DailyStatement={
 test?:true;testCashAdjustment?:number;day:number;openingCash:number;procurement:number;sales:number;tips:number;cost:number;penalty:number;discount:number;
 cashChange:number;profit:number;closingCash:number;debtDays:number;equipment?:number;waste?:number;construction?:number;repairs?:number;defensePurchased?:number;defenseSold?:number;bagPurchased?:number;processingFees?:number;storeRestoration?:number;defenseResult?:0|1;
 // Optional historical snapshots: older statements have no such facts.
 customers?:number;expectedCustomers?:number;transactions?:number;verySatisfied?:number;satisfied?:number;neutral?:number;dissatisfied?:number;
 battleAppeared?:number;battleKilled?:number;battleDamageTenths?:number;battleControlled?:number;battlePurchases?:number;battleMerges?:number;battleElapsed?:number;battleGateHp?:number;battleGateMax?:number;battleGateRawCents?:number;battleGateReducedCents?:number;battleGateActualCents?:number;
};
export type FinancialOutcome='bankrupt'|'financialComplete'|'legacyComplete';
export type Economy={firstDay:number;legacyHistory:boolean;history:DailyStatement[];outcome:FinancialOutcome|null};
type FinanceRun=PurchasingRun&{devTest?:true;devCashDelta?:number;devFreeProcessing?:true;seed:number;trading:TradingDay;economy:Economy;market?:MarketState;processing?:ProcessingState;construction?:Construction;defense?:DefenseBoard;bagStock?:BagStock;battleResult?:BattleResult};
export function initialEconomy(day:number,legacyHistory=false,finished=false):Economy{
 return {firstDay:day,legacyHistory,history:[],outcome:finished?'legacyComplete':null};
}
export function debtStreak(history:readonly DailyStatement[]):number{
 let days=0;for(let i=history.length-1;i>=0&&history[i]!.closingCash<0;i--)days++;return days;
}
export function dailyStatement(run:FinanceRun):DailyStatement{
 const starting=run.market?.initialOffers??generateSupplier(run.seed,run.day).offers;
 const procurement=starting.reduce((sum,o)=>sum+(o.remaining-(run.supplier.offers.find(a=>a.productId===o.productId)?.remaining??o.remaining))*o.price,0);
 const t=totals(run.trading),fees=processingFees(run.trading);
 const discount=run.trading.receipts.reduce((sum,r)=>sum+budgetDiscount(r,run.trading),0);
 const equipment=run.processing?.ownedSince===run.day&&!run.devFreeProcessing?c.price:0;
 const waste=run.processing?.preparedCost??0;
 const construction=run.construction?.upgrades??0,repairs=run.construction?.repairs??0;
 const defensePurchased=run.defense?.purchased??0,defenseSold=run.defense?.sold??0;
 const bagPurchased=run.bagStock?.purchased??0;
 const storeRestoration=run.battleResult?.repairCost??0;
 const [verySatisfied,satisfied,neutral,dissatisfied]=ratings.map(r=>run.trading.receipts.filter(x=>x.rating===r).length);
 const operations={customers:run.trading.index,expectedCustomers:run.trading.orderIds.length,transactions:t.transactions,verySatisfied:verySatisfied!,satisfied:satisfied!,neutral:neutral!,dissatisfied:dissatisfied!};
 const result=run.battleResult,combat=result?.stats?combatTotals(result.stats):undefined;
 const battle=combat&&result?.stats&&result.elapsed!==undefined&&result.endGateHp!==undefined?{battleAppeared:combat.appeared,battleKilled:combat.killed,battleDamageTenths:Math.round(combat.damage*10),battleControlled:result.stats.controlled.length,battlePurchases:result.stats.purchases,battleMerges:result.stats.merges,battleElapsed:result.elapsed,battleGateHp:result.endGateHp,battleGateMax:gateMax(run.construction?.gateLevel??1),...(result.stats.gateDamage?{battleGateRawCents:result.stats.gateDamage.rawCents,battleGateReducedCents:result.stats.gateDamage.afterReductionCents,battleGateActualCents:result.stats.gateDamage.actualCents}:{})}:{};
 const cashChange=t.revenue-procurement-t.penalty-equipment-construction-repairs-defensePurchased+defenseSold-bagPurchased-storeRestoration;
 return {...(run.devTest?{test:true as const,...(run.devCashDelta?{testCashAdjustment:run.devCashDelta}:{})}:{}),...operations,...battle,day:run.day,openingCash:run.money-cashChange-(run.devCashDelta??0),procurement,sales:t.revenue-t.tip,tips:t.tip,...(fees?{processingFees:fees}:{}),cost:t.cost,penalty:t.penalty,discount,cashChange,profit:t.revenue-t.cost-t.penalty-waste-repairs-storeRestoration,...(run.battleResult?{defenseResult:run.battleResult.outcome==='defended'?1 as const:0 as const,...(run.battleResult.outcome==='breached'?{storeRestoration}:{})}:{}),...(bagPurchased?{bagPurchased}:{}),...(defensePurchased?{defensePurchased}:{}),...(defenseSold?{defenseSold}:{}),...(construction?{construction}:{}),...(repairs?{repairs}:{}),...(equipment?{equipment}:{}),...(waste?{waste}:{}),closingCash:run.money,debtDays:run.money<0?debtStreak(run.economy.history)+1:0};
}
export function legacyOutcomeFor(s:DailyStatement):FinancialOutcome|null{
 if(s.closingCash<0&&(s.debtDays>=gameConfig.legacyBankruptcyDays||s.day===gameConfig.legacyChapterDays))return 'bankrupt';
 if(s.day===gameConfig.legacyChapterDays)return 'financialComplete';
 return null;
}
export function outcomeFor(s:DailyStatement):FinancialOutcome|null{
 return s.closingCash<0&&s.debtDays>=gameConfig.bankruptcyDays?'bankrupt':null;
}
export function settleDay(run:FinanceRun):Economy|null{
 if(run.finished||run.phase!=='midnight'||run.battleResult?.pending||run.economy.outcome||run.economy.history.some(s=>s.day===run.day))return null;
 const statement=dailyStatement(run);
 if(!Object.entries(statement).every(([key,value])=>key==='test'?value===true:key==='battleGateHp'?hasGatePrecision(value):Number.isSafeInteger(value)))return null;
 return {...run.economy,history:[...run.economy.history,statement],outcome:outcomeFor(statement)};
}
