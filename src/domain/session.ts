import type {DevSettings} from './devSettings';
import { gameConfig } from '../config/game';
import { emptyInventory, type Inventory } from './inventory';
import { generateSupplier, type Supplier } from './procurement';
import { generateTradingDay, withBagOrders, closeTrading, type TradingDay } from './checkout';
import type {CartLine} from './purchaseCart';
import {initialEconomy,settleDay,type Economy} from './economy';
import {scheduledNoticesFor,activeEvent,type MarketState} from './market';
import type {Construction} from './construction';
import type {ProcessingState} from './processing';
import type {BagStock} from './bags';
import type {DefenseBoard} from './defense';
import type {BattleResult} from './battleResult';
import {createNightCombat,type NightCombat,type CombatTuning} from './nightCombat';
export const SAVE_VERSION = 12;
export const PHASES = ['morning','day','dusk','night','midnight'] as const;
export type Phase = typeof PHASES[number];
export type LegacyRun = { day:number;phase:Phase;money:number;finished:boolean };
export type RunV2 = LegacyRun & { seed:number;inventory:Inventory;supplier:Supplier };
export type RunV4 = RunV2 & { trading:TradingDay };
export type RunV5 = RunV4 & {purchaseCart:CartLine[]};
export type RunV6 = RunV5 & {feedbackPending:boolean};
export type RunV7 = RunV6 & {economy:Economy};
export type RunV8 = RunV7 & {market?:MarketState};
export type Run = RunV8 & {devTest?:true;devSettings?:DevSettings;devCashDelta?:number;devFreeProcessing?:true;devCombat?:CombatTuning;processing?:ProcessingState;legacyTerminal?:true;construction?:Construction;defense?:DefenseBoard;defensePaused?:true;radioPending?:true;bagStock?:BagStock;deploymentPending?:true;battleResult?:BattleResult;nightCombat?:NightCombat};
// Legacy runs keep their current day exactly; markets start at the next fresh day.
export function upgradeV7(run:RunV7):Run {const {market:_ignored,...legacy}=run as Run;return legacy;}
export function marketDay(seed:number,day:number,firstDay:number,hasDevice=false,skipDaySeven=false,randomFrom=firstDay,previewFrom=firstDay){
 const notices=scheduledNoticesFor(seed,firstDay,day,randomFrom,skipDaySeven,undefined,previewFrom);const event=activeEvent(notices,day);
 const supplier=generateSupplier(seed,day,event);
 return {supplier,trading:withBagOrders(generateTradingDay(seed,day,event,hasDevice?4:2),seed,3),market:{firstDay,notices,initialOffers:supplier.offers.map(o=>({...o})),...(skipDaySeven?{skipDaySeven:true as const}:{}),randomFrom,previewFrom}};
}
export function upgradeV6(run:RunV6):Run{return upgradeV7({...run,economy:initialEconomy(run.day,true,run.finished)});}
export type PermanentProgress = { encyclopedia:string[];blueprints:string[];story:string[];unlocks:string[] };
export type GameSave = { version:typeof SAVE_VERSION;permanent:PermanentProgress;run:Run };
export function upgradeV2(run:RunV2):Run {
  const trading=generateTradingDay(run.seed,run.day);
  if(run.phase!=='morning'&&run.phase!=='day')trading.closed=true;
  return upgradeV6({...run,trading,purchaseCart:[],feedbackPending:false});
}
export function upgradeRun(run:LegacyRun,seed:number):Run {
  return upgradeV2({...run,seed,inventory:emptyInventory(),supplier:generateSupplier(seed,run.day)});
}
export function newGame(permanent:PermanentProgress={encyclopedia:[],blueprints:[],story:[],unlocks:[]},seed=Math.floor(Math.random()*4294967296)):GameSave {
  return {version:SAVE_VERSION,permanent,run:{...upgradeRun({day:1,phase:'morning',money:gameConfig.initialMoney,finished:false},seed),economy:initialEconomy(1),...marketDay(seed,1,1)}};
}
export function advanceRun(run:Run):Run {
  if(run.finished||run.feedbackPending||run.defensePaused||run.radioPending)return run;
  if(run.deploymentPending){const {deploymentPending:_pending,...rest}=run;return rest;}
  if(run.phase==='day')return closeTrading(run);
  if(run.devTest&&run.phase==='morning'&&!run.trading.orderIds.length)return {...run,phase:'dusk',trading:{...run.trading,closed:true},purchaseCart:[],deploymentPending:true};
  if(run.phase==='night'&&run.nightCombat)return run;
  if(run.phase==='midnight'){
    if(run.battleResult?.pending){const {pending:_pending,...battleResult}=run.battleResult;return {...run,battleResult};}
    const economy=settleDay(run);
    if(!economy)return run;
    const cleared=run.processing?{processing:{...run.processing,preparedCost:0,...(run.processing.preparedCosts?{preparedCosts:[]}:{})}}:{};
    const construction=run.construction?{construction:{...run.construction,upgrades:0,repairs:0}}:{};
    const defense=run.defense?{defense:{...run.defense,purchased:0,sold:0}}:{};
    const bags=run.bagStock?{bagStock:{...run.bagStock,purchased:0}}:{};
    if(economy.outcome)return {...run,...cleared,economy,finished:true};
    const day=run.day+1;
    if(!Number.isSafeInteger(day))return run;
    const {battleResult:_battleResult,devCashDelta:_cashDelta,devFreeProcessing:_free,...rest}=run;
    return {...rest,...cleared,...construction,...defense,...bags,economy,day,phase:'morning',purchaseCart:[],...marketDay(run.seed,day,run.market?.firstDay??day,!!run.processing,!!run.market?.skipDaySeven,run.market?.randomFrom??day,run.market?.previewFrom??day)};
  }
  const next=PHASES[PHASES.indexOf(run.phase)+1];
  if(!next)throw new Error('Invalid phase');
  return {...run,phase:next,purchaseCart:[],...(next==='night'?{nightCombat:createNightCombat(run.devCombat)}:{} )};
}
