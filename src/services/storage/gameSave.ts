import {validDevSettings} from '../../domain/devSettings';
import {offerOf,isSupply} from '../../domain/purchaseCart';
import {validDefenseBoard,type DefenseBoard} from '../../domain/defense';
import {defenseCatalog} from '../../data/defense';
import {constructionConfig,gateMax,gateRestoredHp,hasGatePrecision,yardMaxLevel} from '../../config/construction';
import {restorationCost} from '../../domain/battleResult';
import {validCombatStats,validNightCombat,validTuning,validExtraSpawns} from '../../domain/nightCombat';
import {processingConfig as pc} from '../../data/processing';
import { gameConfig } from '../../config/game';
import { PHASES, SAVE_VERSION, type GameSave, type PermanentProgress, type Run, type Phase, type LegacyRun, type RunV2, type RunV4, type RunV5, type RunV6, type RunV7, upgradeRun, upgradeV2, upgradeV6, upgradeV7 } from '../../domain/session';
import {noticesFor,scheduledNoticesFor,activeEvent,type MarketState} from '../../domain/market';
import type {MarketEvent} from '../../data/marketEvents';
import {outcomeFor,legacyOutcomeFor,type DailyStatement} from '../../domain/economy';
import { capacity, maxShelfSlots } from '../../domain/inventory';
import { generateSupplier, seedFromLegacy } from '../../domain/procurement';
import {paperBagId,bagPackPrice} from '../../domain/bags';
import { generateTradingDay, withBagOrders, resizeTestOrders, evaluateCart, legacyEvaluateCart, historicalDirectMode, legacyDirectMode, cartNegotiationMode, negotiationReply, ratingFor, tipFor, type NewSaleMode, currentOrder, ratings, subtotal, type TradingDay, type SaleMode } from '../../domain/checkout';
import { products, productById } from '../../data/products';
export const SAVE_KEY = 'apocalypse-mart:save';
export type ReadResult =
  | { kind: 'empty'; raw: null }
  | { kind: 'valid'; raw: string; save: GameSave; migrated?: boolean }
  | { kind: 'invalid'; raw: string; reason: string; permanent?: PermanentProgress }
  | { kind: 'unavailable'; reason: string };
function record(v: unknown): v is Record<string, unknown> { return typeof v === 'object' && v !== null && !Array.isArray(v); }
function strings(v: unknown): v is string[] { return Array.isArray(v) && v.every(x => typeof x === 'string'); }
function permanentValid(v: unknown): v is PermanentProgress { return record(v) && strings(v.encyclopedia) && strings(v.blueprints) && strings(v.story) && strings(v.unlocks); }
function legacyValid(v: unknown,early=false,continuous=false): v is LegacyRun {
  return record(v) && typeof v.day === 'number' && Number.isSafeInteger(v.day) && v.day >= 1 && (continuous||v.day <= gameConfig.legacyChapterDays) &&
    typeof v.phase === 'string' && PHASES.includes(v.phase as Phase) && typeof v.money === 'number' && Number.isSafeInteger(v.money) &&
    typeof v.finished === 'boolean' && (!v.finished || ((early||v.day === gameConfig.legacyChapterDays) && v.phase === 'midnight'));
}
function runV2Valid(v: unknown,early=false,event?:MarketEvent,continuous=false): v is RunV2 {
  if (!record(v) || !legacyValid(v,early,continuous)) return false;
  const fields = v as LegacyRun & Record<string, unknown>;
  const seed = fields.seed, inventory = fields.inventory, supplier = fields.supplier;
  if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed > 4294967295) return false;
  if (!record(inventory) || typeof inventory.level !== 'number' || !Number.isSafeInteger(inventory.level) || inventory.level < 1 || !Number.isSafeInteger(capacity(inventory.level)) || (inventory.shelfSlots!==undefined&&(typeof inventory.shelfSlots!=='number'||!Number.isSafeInteger(inventory.shelfSlots)||inventory.shelfSlots<capacity(inventory.level)||inventory.shelfSlots>maxShelfSlots)) || !Array.isArray(inventory.items) || inventory.items.length > (inventory.shelfSlots??capacity(inventory.level))) return false;
  const ids = new Set<string>();
  for (const i of inventory.items) {
    if (!record(i) || typeof i.productId !== 'string' || !productById(i.productId) || ids.has(i.productId) || typeof i.quantity !== 'number' || !Number.isSafeInteger(i.quantity) || i.quantity <= 0 || typeof i.totalCost !== 'number' || !Number.isSafeInteger(i.totalCost) || i.totalCost < i.quantity) return false;
    ids.add(i.productId);
  }
  if (!record(supplier) || supplier.day !== v.day || !Array.isArray(supplier.offers)) return false;
  const expected = generateSupplier(seed, v.day,event).offers;
  const offers = supplier.offers;
  if (offers.length !== expected.length) return false;
  return expected.every((offer, index) => {
    const actual = offers[index];
    return record(actual) && actual.productId === offer.productId && actual.price === offer.price && typeof actual.remaining === 'number' && Number.isInteger(actual.remaining) && actual.remaining >= 0 && actual.remaining <= offer.remaining;
  });
}
function runV4Valid(v:unknown,allowPenalty=false,allowBudgetSale=false,early=false,event?:MarketEvent,continuous=false):v is RunV4 {
  if(!runV2Valid(v,early,event,continuous))return false;
  const t=(v as RunV2 & {trading?:unknown}).trading;
  if(!record(t)||t.day!==v.day||!Array.isArray(t.orderIds)||!record(t.prices)||typeof t.index!=='number'||!Number.isInteger(t.index)||!Array.isArray(t.cart)||!Array.isArray(t.receipts)||typeof t.closed!=='boolean')return false;
  if(t.historicalPricing!==undefined)return false;
  if(t.orderModel!==undefined&&t.orderModel!==2&&t.orderModel!==3&&t.orderModel!==4)return false;
  const base=generateTradingDay(v.seed,v.day,event,t.orderModel===4?4:t.orderModel===3?3:t.orderModel===2?2:1);
  if(t.bagModel!==undefined&&t.bagModel!==2&&t.bagModel!==3)return false;
  let expected=t.bagOrders===undefined?base:withBagOrders(base,v.seed,t.bagModel===3?3:t.bagModel===2?2:1);
  if(t.test!==undefined){
   if((v as Run).devTest!==true||!record(t.test))return false;
   const test=t.test;
   if(test.count!==undefined){if(typeof test.count!=='number'||!Number.isSafeInteger(test.count)||test.count<0||test.count>100)return false;expected=resizeTestOrders(expected,test.count);}
   for(const [key,validate] of [['budgets',(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=100000],['ratings',(n:unknown)=>ratings.includes(n as typeof ratings[number])],['reactions',(n:unknown)=>n==='accept'||n==='reject']] as const){
    const field=test[key];if(field!==undefined&&(!record(field)||!Object.entries(field).every(([i,value])=>Number.isSafeInteger(Number(i))&&String(Number(i))===i&&Number(i)>=0&&Number(i)<expected.orderIds.length&&validate(value))))return false;
   }
   expected={...expected,test:test as TradingDay['test']};
  }
  if((t.bagModel===2||t.bagModel===3)&&t.bagOrders===undefined)return false;
  if(t.bagOrders!==undefined&&(!expected.bagOrders||JSON.stringify(t.bagOrders)!==JSON.stringify(expected.bagOrders)))return false;
  if(JSON.stringify(t.orderIds)!==JSON.stringify(expected.orderIds)||Object.keys(t.prices).length!==products.length||!products.every(p=>t.prices && (t.prices as Record<string,unknown>)[p.id]===expected.prices[p.id]))return false;
  if(t.index<0||t.index>expected.orderIds.length||t.receipts.length!==t.index||t.cart.length>gameConfig.checkoutCartLimit)return false;
  if(t.closed!==(v.phase!=='morning'&&v.phase!=='day')||(!t.closed&&t.index===expected.orderIds.length&&!((v as Run).devTest===true&&v.phase==='morning'&&expected.orderIds.length===0)))return false;
  if(v.phase==='morning'&&(t.index!==0||t.cart.length!==0)||v.phase!=='day'&&t.cart.length!==0)return false;
  const cart=t.cart;
  if(t.handed!==undefined&&(!Array.isArray(t.handed)||!t.handed.length||v.phase!=='day'||new Set(t.handed).size!==t.handed.length||!t.handed.every(i=>typeof i==='number'&&Number.isSafeInteger(i)&&i>=0&&i<cart.length)))return false;
  const ps=(v as RunV2&{processing?:unknown}).processing;
  const bags=(v as RunV2&{bagStock?:unknown}).bagStock;
  if(t.packed!==undefined&&(!Array.isArray(t.packed)||!t.packed.length||!cart.includes(paperBagId)||v.phase!=='day'||new Set(t.packed).size!==t.packed.length||!t.packed.every(i=>typeof i==='number'&&Number.isSafeInteger(i)&&i>=0&&i<cart.length&&cart[i]!==paperBagId)))return false;
  if(!cart.every(id=>typeof id==='string'&&(id===paperBagId?record(bags)&&typeof bags.quantity==='number'&&bags.quantity>0&&cart.filter(x=>x===id).length===1:id===pc.outputId?(t.orderModel===3||t.orderModel===4)&&record(ps)&&typeof ps.preparedCost==='number'&&ps.preparedCost>0&&cart.filter(x=>x===id).length<=(Array.isArray(ps.preparedCosts)?ps.preparedCosts.length:1):!!productById(id)&&cart.filter(x=>x===id).length<=(v.inventory.items.find(i=>i.productId===id)?.quantity??0))))return false;
  if(t.negotiation!==undefined){const n=t.negotiation,trade=t as unknown as TradingDay;if(!continuous||v.phase!=='day'||!record(n)||n.index!==t.index||n.mode!==cartNegotiationMode(trade)||!['package','partial','mixed'].includes(String(n.mode))||JSON.stringify(n.cart)!==JSON.stringify(t.cart)||JSON.stringify(n.packed)!==JSON.stringify(t.packed??[]))return false;}
  return t.receipts.every((r,i)=>{
    if(!record(r)||r.orderIndex!==i||!['exact','substitute','partial','reject','wrong','overBudget','package','mixed',...(allowPenalty?['penalty','bagPenalty']:[]),...(allowBudgetSale?['budgetSale']:[])].includes(String(r.mode))||!Array.isArray(r.items)||r.items.length>gameConfig.checkoutCartLimit+(r.bagFine!==undefined?4:0)||!r.items.every(id=>typeof id==='string'&&(!!productById(id)||id===pc.outputId&&(t.orderModel===3||t.orderModel===4)||id===paperBagId&&record(bags)))||typeof r.subtotal!=='number'||typeof r.tip!=='number'||typeof r.cost!=='number'||!Number.isSafeInteger(r.cost)||r.cost<0)return false;
    if(r.items.filter(id=>id===paperBagId).length>1)return false;
    if(r.bagFine!==undefined&&(!continuous||r.mode!=='bagPenalty'||typeof r.bagFine!=='number'||!Number.isSafeInteger(r.bagFine)||r.bagFine<=0))return false;
    if(r.compensated!==undefined){
      const items=r.items,compensated=r.compensated;
      if(!continuous||r.mode!=='bagPenalty'||r.bagFine===undefined||!Array.isArray(compensated)||compensated.length>items.length||!compensated.every((id,j)=>typeof id==='string'&&id===items[items.length-compensated.length+j]))return false;
    }
    const minCost=r.items.filter(id=>id!==paperBagId).length;
    if(r.rules!==undefined){
      if((r.rules!==2&&r.rules!==3)||!['exact','package','partial','mixed','reject'].includes(String(r.mode))||r.bagFine!==undefined||r.compensated!==undefined)return false;
      const mode=r.mode as NewSaleMode;
      if(r.rating!==(expected.test?.ratings?.[i]??ratingFor(mode))||r.tip!==tipFor(mode))return false;
      if(r.proposal!==undefined&&(!['「商品只能給這些，包裝也改一下，可以嗎？」','「改成這樣包裝，可以嗎？」','「不使用紙袋，可以嗎？」','「先給你這些，可以嗎？」'].includes(String(r.proposal))||mode==='exact'||mode==='reject'&&r.failure!=='negotiation'))return false;
      if(r.rules===2&&r.processingFee!==undefined||r.rules===3&&(mode==='reject'||r.processingFee!==r.items.filter(id=>id===pc.outputId).length*pc.premium||typeof r.processingFee!=='number'||r.processingFee<=0))return false;
      if(mode==='reject')return r.items.length===0&&r.cost===0&&r.subtotal===0&&r.packed===undefined&&['wrong','quantity','packaging','budget','negotiation','stock'].includes(String(r.failure));
      if(r.failure!==undefined||r.cost<minCost)return false;
      const items=r.items;
      if(r.packed!==undefined&&(!Array.isArray(r.packed)||!items.includes(paperBagId)||new Set(r.packed).size!==r.packed.length||!r.packed.every(j=>typeof j==='number'&&Number.isSafeInteger(j)&&j>=0&&j<items.length&&items[j]!==paperBagId)))return false;
      const sale={...expected,index:i,cart:items,packed:r.packed,...(r.rules===2?{historicalPricing:true as const}:{})} as TradingDay;
      if(r.proposal!==undefined&&r.proposal!==negotiationReply(sale))return false;
      return r.subtotal===subtotal(sale)&&evaluateCart(sale).mode===mode;
    }
    if(r.mode==='package'||r.mode==='mixed'||r.packed!==undefined||r.failure!==undefined||r.processingFee!==undefined||r.proposal!==undefined)return false;
    const mode=r.mode as SaleMode;
    const trading={...expected,index:i,cart:r.items,historicalPricing:true as const} as TradingDay;
    const amount=mode==='overBudget'||mode==='penalty'||mode==='bagPenalty'?0:mode==='budgetSale'?currentOrder(trading)?.budget:subtotal(trading);
    const rating=mode==='exact'?ratings[0]:mode==='substitute'?ratings[1]:mode==='partial'?ratings[2]:ratings[3];
    return r.rating===rating&&r.subtotal===amount&&(r.tip===0||(mode==='exact'&&r.tip===Math.floor(amount*gameConfig.legacyCheckoutTipPercent/100)))&&(mode==='reject'?r.items.length===0&&r.cost===0:mode==='overBudget'?r.items.length>0&&legacyDirectMode(trading)===mode&&r.cost===0:mode==='wrong'?r.items.length>0&&legacyDirectMode(trading)===mode&&r.cost>=minCost:mode==='bagPenalty'?r.items.length>0&&['with','separate'].includes(trading.bagOrders?.[i]??'')&&r.cost>=minCost:mode==='penalty'?r.items.length>0&&historicalDirectMode(trading)===mode&&r.cost>=minCost:mode==='budgetSale'?r.items.length>0&&historicalDirectMode(trading)===mode&&r.cost>=minCost:legacyEvaluateCart(trading).mode===mode&&r.cost>=minCost);
  });
}
function runV5Valid(v:unknown,allowBudgetSale=false,early=false,event?:MarketEvent,continuous=false):v is RunV5 {
  if(!runV4Valid(v,true,allowBudgetSale,early,event,continuous))return false;
  const cart=(v as RunV4&{purchaseCart?:unknown}).purchaseCart;
  if(!Array.isArray(cart)||cart.length>products.length+(continuous?3:0)||(v.phase!=='morning'&&cart.length>0))return false;
  const ids=new Set<string>();
  return cart.every(line=>{
    if(!record(line)||typeof line.productId!=='string'||ids.has(line.productId)||typeof line.quantity!=='number'||!Number.isSafeInteger(line.quantity)||line.quantity<=0)return false;
    const offer=isSupply(line.productId)&&continuous?offerOf(v as Run,line.productId):v.supplier.offers.find(o=>o.productId===line.productId);
    if(!offer||line.quantity>offer.remaining)return false;
    ids.add(line.productId);return true;
  });
}
function runV6Valid(v:unknown,early=false,event?:MarketEvent,continuous=false):v is RunV6 {
  if(!runV5Valid(v,true,early,event,continuous))return false;
  const pending=(v as RunV5&{feedbackPending?:unknown}).feedbackPending;
  return typeof pending==='boolean'&&(!pending||(!v.finished&&(v.phase==='day'||v.phase==='dusk')&&v.trading.index>0&&v.trading.cart.length===0&&(v.phase!=='dusk'||v.trading.index===v.trading.orderIds.length)));
}
function statementValid(v:unknown,allowDev=false):v is DailyStatement {
 if(!record(v))return false;
 const keys=['day','openingCash','procurement','sales','tips','cost','penalty','discount','cashChange','profit','closingCash','debtDays'] as const;
 if(!keys.every(k=>typeof v[k]==='number'&&Number.isSafeInteger(v[k])))return false;
 const s=v as DailyStatement;
 if(s.test!==undefined&&(!allowDev||s.test!==true)||s.testCashAdjustment!==undefined&&(!allowDev||s.test!==true||!Number.isSafeInteger(s.testCashAdjustment)))return false;
 if(s.processingFees!==undefined&&(!Number.isSafeInteger(s.processingFees)||s.processingFees<0||s.processingFees>s.sales))return false;
 if(!['equipment','waste','construction','repairs','defensePurchased','defenseSold','bagPurchased','storeRestoration'].every(k=>v[k]===undefined||typeof v[k]==='number'&&Number.isSafeInteger(v[k])&&Number(v[k])>=0))return false;
 if(s.defenseResult!==undefined&&s.defenseResult!==0&&s.defenseResult!==1)return false;
 // DEV-14 optional grouped scalar facts. Reject partial or invalid snapshots;
 // absent groups are legitimate legacy data and must not be fabricated.
 const operations=['customers','expectedCustomers','transactions','verySatisfied','satisfied','neutral','dissatisfied'] as const;
 const battle=['battleAppeared','battleKilled','battleDamageTenths','battleControlled','battlePurchases','battleMerges','battleElapsed','battleGateMax'] as const;
 const optionalGroup=(keys:readonly string[])=>keys.every(k=>v[k]===undefined)||keys.every(k=>typeof v[k]==='number'&&Number.isSafeInteger(v[k])&&Number(v[k])>=0);
 if(!optionalGroup(operations)||!optionalGroup(battle))return false;
 if(s.battleAppeared===undefined?s.battleGateHp!==undefined:!hasGatePrecision(s.battleGateHp)||s.battleGateHp<0)return false;
 const gateDamage=['battleGateRawCents','battleGateReducedCents','battleGateActualCents'] as const;
 if(!optionalGroup(gateDamage)||s.battleGateRawCents!==undefined&&(s.battleAppeared===undefined||s.battleGateReducedCents!>s.battleGateRawCents||s.battleGateActualCents!>s.battleGateReducedCents!))return false;
 if(s.customers!==undefined&&(s.customers>s.expectedCustomers!||s.transactions!>s.customers||s.verySatisfied!+s.satisfied!+s.neutral!+(s.dissatisfied!)!==s.customers))return false;
 if(s.battleAppeared!==undefined&&(s.defenseResult===undefined||s.battleKilled!>s.battleAppeared||s.battleControlled!>s.battleAppeared||s.battleGateMax!<=0||!s.test&&s.battleGateHp!>s.battleGateMax!))return false;

 if((s.defenseResult===0)!==(s.storeRestoration!==undefined)||s.storeRestoration!==undefined&&!s.test&&(!Number.isSafeInteger(s.closingCash+s.storeRestoration)||s.storeRestoration!==restorationCost(s.closingCash+s.storeRestoration)))return false;
 return [s.procurement,s.sales,s.tips,s.cost,s.penalty,s.discount,s.debtDays].every(n=>n>=0)&&s.cashChange===s.sales+s.tips-s.procurement-s.penalty-(s.equipment??0)-(s.construction??0)-(s.repairs??0)-(s.defensePurchased??0)+(s.defenseSold??0)-(s.bagPurchased??0)-(s.storeRestoration??0)&&s.profit===s.sales+s.tips-s.cost-s.penalty-(s.waste??0)-(s.repairs??0)-(s.storeRestoration??0)&&s.openingCash+s.cashChange+(s.testCashAdjustment??0)===s.closingCash;
}
function runV7Valid(v:unknown,event?:MarketEvent,continuous=false):v is RunV7 {
 if(!runV6Valid(v,true,event,continuous))return false;
 const e=(v as RunV6&{economy?:unknown}).economy;
 if(!record(e)||typeof e.firstDay!=='number'||!Number.isInteger(e.firstDay)||e.firstDay<1||e.firstDay>v.day||typeof e.legacyHistory!=='boolean'||!Array.isArray(e.history)||(!e.legacyHistory&&e.firstDay!==1))return false;
 if(e.outcome==='legacyComplete')return !continuous&&e.legacyHistory&&v.finished&&v.day===gameConfig.legacyChapterDays&&e.firstDay===v.day&&e.history.length===0;
 const expectedLength=v.day-e.firstDay+(v.finished?1:0);
 if(e.history.length!==expectedLength)return false;
 const outcome=continuous?outcomeFor:legacyOutcomeFor;
 let streak=0;let last:DailyStatement|undefined;
 for(const raw of e.history){
  if(!statementValid(raw,(v as Run).devTest===true)||raw.day!==(last?last.day+1:e.firstDay))return false;
  if(last&&outcome(last))return false;
  streak=raw.closingCash<0?streak+1:0;if(raw.debtDays!==streak)return false;
  last=raw;
 }
 const expected=last?outcome(last):null;
 return e.outcome===expected&&v.finished===(expected!==null)&&(!v.finished||(v.phase==='midnight'&&last?.closingCash===v.money));
}
function marketRunValid(v:unknown,continuous=false):v is Run {
 if(!record(v))return false;
 if(v.market===undefined)return runV7Valid(v,undefined,continuous);
 const m=v.market;
 if(!record(m)||typeof v.seed!=='number'||!Number.isInteger(v.seed)||typeof v.day!=='number'||!Number.isSafeInteger(v.day)||v.day<1||(!continuous&&v.day>gameConfig.legacyChapterDays)||typeof m.firstDay!=='number'||!Number.isInteger(m.firstDay)||m.firstDay<1||m.firstDay>v.day||!Array.isArray(m.notices)||!Array.isArray(m.initialOffers))return false;
 const skip=m.skipDaySeven===true;
 if(m.skipDaySeven!==undefined&&(!continuous||!skip||v.day<7||m.firstDay>7||m.firstDay%2===0))return false;
 const end=continuous?v.day:Math.min(v.day,gameConfig.legacyChapterDays-1);
 const randomFrom=m.randomFrom,previewFrom=m.previewFrom;
 if(previewFrom!==undefined&&(!continuous||typeof randomFrom!=='number'||!Number.isSafeInteger(previewFrom)||typeof previewFrom!=='number'||previewFrom<randomFrom||previewFrom>v.day))return false;
 if(randomFrom!==undefined&&(!continuous||typeof randomFrom!=='number'||!Number.isSafeInteger(randomFrom)||randomFrom<m.firstDay||randomFrom>v.day||!record(v.economy)||!Array.isArray(v.economy.history)||v.day-m.firstDay>v.economy.history.length+1))return false;
 const count=Math.max(0,Math.floor((end-m.firstDay)/2)+1)-(skip?1:0);
 if(randomFrom===undefined&&m.notices.length!==count)return false;
 const notices=typeof randomFrom==='number'?scheduledNoticesFor(v.seed,m.firstDay,v.day,randomFrom,skip,undefined,typeof previewFrom==='number'?previewFrom:undefined):noticesFor(v.seed,m.firstDay,v.day,!continuous,skip);
 const event=activeEvent(notices,v.day);
 const expected:MarketState={firstDay:m.firstDay,notices,initialOffers:generateSupplier(v.seed,v.day,event).offers,...(skip?{skipDaySeven:true as const}:{}),...(typeof randomFrom==='number'?{randomFrom}:{}),...(typeof previewFrom==='number'?{previewFrom}:{})};
 if(JSON.stringify(m)!==JSON.stringify(expected))return false;
 return runV7Valid(v,event,continuous);
}
function runValid(v:unknown,legacy=false,oldYard=false,allowDev=false):v is Run {
 if(!record(v))return false;
 if(allowDev?v.devTest!==true:v.devTest!==undefined)return false;
 if(v.devSettings!==undefined&&(!allowDev||!validDevSettings(v.devSettings)))return false;
 if(v.devCombat!==undefined&&(!allowDev||!validTuning(v.devCombat))||v.devCashDelta!==undefined&&(!allowDev||!Number.isSafeInteger(v.devCashDelta))||v.devFreeProcessing!==undefined&&(!allowDev||v.devFreeProcessing!==true))return false;
 const historical=v.legacyTerminal===true;
 if(v.legacyTerminal!==undefined&&(legacy||!historical||v.finished!==true))return false;
 if(!marketRunValid(v,!legacy&&!historical))return false;
 const bags=v.bagStock;
 if(bags!==undefined&&(legacy||historical||!record(bags)||!Number.isSafeInteger(bags.quantity)||bags.quantity<0||!Number.isSafeInteger(bags.purchased)||bags.purchased<0||bags.purchased%bagPackPrice!==0))return false;
 // The removed storeHp field belongs only to the legacy wire format.
 const b=v.construction as (NonNullable<Run['construction']>&{storeHp?:unknown})|undefined;
 if(b!==undefined){
  if(legacy||historical||!record(b)||!Number.isSafeInteger(b.yardLevel)||b.yardLevel<1||b.yardLevel>(oldYard?3:yardMaxLevel)||!Number.isSafeInteger(b.gateLevel)||b.gateLevel<1||b.gateLevel>(oldYard?3:constructionConfig.maxLevel)||(oldYard?(typeof b.storeHp!=='number'||!Number.isSafeInteger(b.storeHp)||b.storeHp<0||b.storeHp>[100,160,240][Math.min(3,Math.max(1,v.inventory.level))-1]!):b.storeHp!==undefined)||!hasGatePrecision(b.gateHp)||oldYard&&!Number.isSafeInteger(b.gateHp)||b.gateHp<0||b.gateHp>gateMax(b.gateLevel)||!Number.isSafeInteger(b.upgrades)||b.upgrades<0||!Number.isSafeInteger(b.repairs)||b.repairs<0)return false;
 }
 const defense=v.defense;
 if(defense!==undefined){
  if(legacy||historical||!record(defense)||!Array.isArray(defense.units)||!defense.units.every(u=>record(u)&&typeof u.type==='string'&&typeof u.slot==='number'&&typeof u.level==='number'&&typeof u.hp==='number'&&typeof u.paidCost==='number')||!validDefenseBoard(defense as unknown as DefenseBoard,(b?.yardLevel??1)+(oldYard?4:0),defenseCatalog))return false;
 }
 if(v.radioPending!==undefined&&(legacy||historical||v.radioPending!==true||v.phase!=='morning'||v.finished||v.feedbackPending||v.day<2||!v.market?.randomFrom||v.purchaseCart.length!==0||v.economy.history[v.economy.history.length-1]?.day!==v.day-1||v.trading.receipts.length!==0))return false;
 if(v.deploymentPending!==undefined&&(legacy||historical||v.deploymentPending!==true||v.phase!=='dusk'||v.finished))return false;
 if(v.defensePaused!==undefined&&(legacy||historical||v.defensePaused!==true||v.phase!=='night'||v.finished||v.feedbackPending))return false;
 if(v.nightCombat!==undefined&&(legacy||historical||oldYard||v.phase!=='night'||v.finished||!validNightCombat(v.nightCombat,v.day,b?.yardLevel??1,allowDev)))return false;
 const battle=v.battleResult;
 if(battle!==undefined){
  if(oldYard||legacy||historical||!record(battle)||battle.model!==undefined&&(battle.model!==2||battle.stats===undefined)||(battle.test!==undefined&&(!allowDev||battle.test!==true))||(battle.tuning!==undefined&&(!allowDev||!validTuning(battle.tuning)))||(battle.extraSpawns!==undefined&&(!allowDev||!validExtraSpawns(battle.extraSpawns,v.day)))||battle.day!==v.day||v.phase!=='midnight'||(battle.outcome!=='breached'&&battle.outcome!=='defended')||typeof battle.beforeCash!=='number'||!Number.isSafeInteger(battle.beforeCash)||typeof battle.repairCost!=='number'||battle.repairCost!==(battle.outcome==='breached'?restorationCost(battle.beforeCash):0)||!allowDev&&v.money!==battle.beforeCash-battle.repairCost||(battle.pending!==undefined&&(battle.pending!==true||v.finished))||(!allowDev&&battle.outcome==='breached'&&(!b||b.gateHp!==gateRestoredHp(b.gateLevel))))return false;
 }
 if(battle!==undefined&&(battle.stats!==undefined||battle.elapsed!==undefined||battle.endGateHp!==undefined)){
  if(battle.model!==undefined&&battle.model!==2||!validCombatStats(battle.stats,v.day,battle.model===2?2:1,battle.tuning,battle.extraSpawns)||typeof battle.elapsed!=='number'||!Number.isSafeInteger(battle.elapsed)||battle.elapsed<0||battle.elapsed%100!==0||!hasGatePrecision(battle.endGateHp)||battle.endGateHp<0||battle.endGateHp>(allowDev?gateMax(constructionConfig.maxLevel):gateMax(b?.gateLevel??1))||!allowDev&&battle.outcome==='defended'&&battle.endGateHp!==(b?.gateHp??100)||battle.outcome==='breached'&&battle.endGateHp!==0&&!(b&&b.repairs>0))return false;
 }
 const p=v.processing;
 if(p===undefined)return v.trading.orderModel!==3&&v.trading.orderModel!==4;
 if(!record(p)||!Number.isSafeInteger(p.ownedSince)||p.ownedSince<1||p.ownedSince>v.day||!Number.isSafeInteger(p.preparedCost)||p.preparedCost<0)return false;
 if((p.ownedSince<v.day)!==(v.trading.orderModel===3||v.trading.orderModel===4))return false;
 if(p.preparedCosts!==undefined&&(!Array.isArray(p.preparedCosts)||p.preparedCosts.length>gameConfig.checkoutCartLimit||!p.preparedCosts.every(n=>Number.isSafeInteger(n)&&n>0)||p.preparedCosts.reduce((sum,n)=>sum+n,0)!==p.preparedCost))return false;
 if(p.preparedCost>0&&(v.finished||v.phase==='morning'||(v.trading.orderModel!==3&&v.trading.orderModel!==4)||v.trading.orderModel===3&&v.trading.receipts.some(r=>r.items.includes(pc.outputId))))return false;
 return true;
}
function migratedRun(run:Run):Run{
 if(run.finished)return {...run,legacyTerminal:true};
 if(run.day===7&&run.market&&run.market.firstDay%2===1)return {...run,market:{...run.market,skipDaySeven:true}};
 return run;
}
// V11 used a six-column yard with 6/7/8 rows. Preserve the old
// capacity and all slots, even if no construction transaction had occurred.
function migrateYard11(run:Run):Run{
 const {construction,...rest}=run;
 const trading=rest.trading.handed?((({handed:_handed,...t})=>t)(rest.trading)):rest.trading;
 if(run.legacyTerminal)return {...rest,trading};
 const old=construction as (NonNullable<Run['construction']>&{storeHp?:number})|undefined;
 if(old){const {storeHp:_storeHp,...b}=old;return {...rest,trading,construction:{...b,yardLevel:b.yardLevel+4}};}
 return {...rest,trading,construction:{yardLevel:5,gateLevel:1,gateHp:gateMax(1),upgrades:0,repairs:0}};
}
export function validDevSave(v:unknown):v is GameSave{return record(v)&&v.version===SAVE_VERSION&&permanentValid(v.permanent)&&runValid(v.run,false,false,true);}
export function readGameSave(): ReadResult {
  let raw: string | null;
  try { raw = window.localStorage.getItem(SAVE_KEY); } catch { return { kind: 'unavailable', reason: '無法讀取本機存檔，請確認瀏覽器允許儲存資料。' }; }
  if (raw === null) return { kind: 'empty', raw };
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { kind: 'invalid', raw, reason: '存檔格式損壞。' }; }
  if (!record(data)||record(data.run)&&data.run.devTest!==undefined) return { kind: 'invalid', raw, reason: '存檔格式損壞。' };
  if (data.version !== 1 && data.version !== 2 && data.version !== 3 && data.version !== 4 && data.version !== 5 && data.version !== 6 && data.version !== 7 && data.version !== 8 && data.version !== 9 && data.version !== 10 && data.version !== 11 && data.version !== SAVE_VERSION) return { kind: 'invalid', raw, reason: '此存檔版本尚不支援，請勿直接覆蓋。' };
  if (data.version === 1 && permanentValid(data.permanent) && legacyValid(data.run)) {
    return { kind: 'valid', raw, migrated: true, save: { version: SAVE_VERSION, permanent: data.permanent, run: migratedRun(upgradeRun(data.run, seedFromLegacy(raw))) } };
  }
  if (data.version===2 && permanentValid(data.permanent) && runV2Valid(data.run)) {
    return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:migratedRun(upgradeV2(data.run))}};
  }
  if((data.version===3||data.version===4)&&permanentValid(data.permanent)&&runV4Valid(data.run)){
    return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:migratedRun(upgradeV6({...data.run,purchaseCart:[],feedbackPending:false}))}};
  }
  if(data.version===5&&permanentValid(data.permanent)&&runV5Valid(data.run)){
    return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:migratedRun(upgradeV6({...data.run,feedbackPending:false}))}};
  }
  if(data.version===6&&permanentValid(data.permanent)&&runV6Valid(data.run))return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:migratedRun(upgradeV6(data.run))}};
  if(data.version===7&&permanentValid(data.permanent)&&runV7Valid(data.run))return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:migratedRun(upgradeV7(data.run))}};
  if((data.version===8||data.version===9)&&permanentValid(data.permanent)&&runValid(data.run,true))return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:migratedRun(data.run)}};
  if(data.version===10&&permanentValid(data.permanent)&&runValid(data.run,false,true)&&data.run.defense===undefined&&data.run.defensePaused===undefined&&data.run.radioPending===undefined&&data.run.economy.history.every(s=>s.defensePurchased===undefined&&s.defenseSold===undefined))return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:data.run.construction?migrateYard11(data.run):data.run}};
  if(data.version===11&&permanentValid(data.permanent)&&runValid(data.run,false,true))return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:migrateYard11(data.run)}};
  if (data.version !== SAVE_VERSION || !permanentValid(data.permanent) || !runValid(data.run)) return { kind: 'invalid', raw, reason: '存檔資料不完整或超出範圍。', ...(permanentValid(data.permanent) ? { permanent: data.permanent } : {}) };
  if(data.run.trading.handed){const {handed:_handed,...trading}=data.run.trading;return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:{...data.run,trading}}};}
  return { kind: 'valid', raw, save: { version: SAVE_VERSION, permanent: data.permanent, run: data.run } };
}
export function writeGameSave(save: GameSave, expectedRaw: string | null): { ok: true; raw: string } | { ok: false; reason: string } {
  try {
    if(save.run.devTest||save.run.devCombat||save.run.devSettings||save.run.devCashDelta!==undefined||save.run.devFreeProcessing||save.run.trading.test||save.run.battleResult?.test||save.run.economy.history.some(s=>s.test))return {ok:false,reason:'測試資料不可寫入正式存檔'};
    if (window.localStorage.getItem(SAVE_KEY) !== expectedRaw) return { ok: false, reason: '存檔已在其他分頁變更，請重新整理後再操作。' };
    const raw = JSON.stringify(save);
    window.localStorage.setItem(SAVE_KEY, raw);
    return { ok: true, raw };
  } catch { return { ok: false, reason: '存檔失敗，進度未推進。請確認瀏覽器儲存空間與權限後再試。' }; }
}
