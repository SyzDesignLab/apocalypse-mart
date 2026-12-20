import {products,productById} from '../../../src/data/products';
import {processingConfig} from '../../../src/data/processing';
import {defenseCatalog,deploymentCatalog} from '../../../src/data/defense';
import type {Need} from '../../../src/data/orders';
import {yardSlots,gateMax} from '../../../src/config/construction';
import {advanceRun,marketDay,newGame,type Run} from '../../../src/domain/session';
import {bagsOf,bagValue,paperBagId} from '../../../src/domain/bags';
import {bagRequirement,changeCart,checkoutPrice,currentOrder,deliverGoods,negotiate,negotiationMode,packItem,settle} from '../../../src/domain/checkout';
import {inventoryCapacity} from '../../../src/domain/inventory';
import {editPurchaseCart,previewPurchase} from '../../../src/domain/purchaseCart';
import {brewAndSend} from '../../../src/domain/processing';
import {actDefense,tickDefense} from '../../../src/domain/defenseSession';
import {canChooseEnhancement,eligibleDefenseEnhancements,previewDefenseMerge,replacementOptions,validDefenseBoard,type DefenseAction,type DefenseUnit} from '../../../src/domain/defense';
import {build,constructionOf} from '../../../src/domain/construction';
import {dailyStatement} from '../../../src/domain/economy';
import {combatTotals,zombieCatalog,waveSchedule} from '../../../src/domain/nightCombat';

export const sampleDays=[1,3,5,7,10,15,20,30,50,100] as const;
const types=deploymentCatalog.map(s=>s.type);
const enemies=zombieCatalog.map(x=>x.id);
const missingOrder='stock' as const;
const qty=(r:Run,id:string)=>r.inventory.items.find(i=>i.productId===id)?.quantity??0;
const board=(r:Run)=>r.defense?.units??[];
const stockValue=(r:Run)=>r.inventory.items.reduce((sum,item)=>sum+item.totalCost,0)+bagValue(bagsOf(r).quantity);
const fail=(msg:string):never=>{throw new Error(msg);};
type PolicyName='minimal'|'mixed'|'growth'|'resilient';
type DraftMode='first'|'combo';
const policies={
 resilient:{maxSlots:16,maxLevel:20,spend:.65,marketStock:2,repairReserve:78,heater:true,priorities:[0,0,1,0,1,2,1,0,2,1,0,2,1],draft:'combo'},
 minimal:{maxSlots:3,maxLevel:2,spend:.20,marketStock:1,repairReserve:55,heater:false,priorities:[0,1,2],draft:'first'},
 mixed:{maxSlots:10,maxLevel:12,spend:.70,marketStock:2,repairReserve:75,heater:true,priorities:[0,1,2,0,1,2,0,1,2],draft:'combo'},
 growth:{maxSlots:16,maxLevel:20,spend:.85,marketStock:2,repairReserve:65,heater:true,priorities:[0,1,0,1,2,0,1,0,1,2,1,0,2],draft:'combo'},
} as const;
const combo=['mortar-range','range','machine-pierce','mortar-burn','shock-chain','machine-burn','shock-vulnerable','mortar-echo','critical','power-percent','quick-cycle'];

function acquire(r:Run,id:string,count=1){
 const cart=editPurchaseCart(r,id,count);
 if(cart===r)return r;
 const result=previewPurchase(cart);
 return result.bought?result.run:r;
}

function procure(r:Run,policy:PolicyName):Run {
 const p=policies[policy];
 // No access to tomorrow or hidden orders at procurement: rotate by the existing seed/day
 // and prioritize regular inexpensive products. Refill only, never buy from assumed revenues.
 if(p.heater&&!r.processing&&r.money>=235&&r.day>=3)r=acquire(r,'shop-heater');
 if(bagsOf(r).quantity<4&&r.money>=18)r=acquire(r,'shop-bags');
 if(p.marketStock>1&&r.money>=420&&inventoryCapacity(r.inventory)<products.length)r=acquire(r,'shop-shelf');
 const offset=r.day%products.length;
 const hardReserve=policy==='minimal'?75:r.day<7?155:105;
 const reserve=r.day===1?hardReserve:Math.min(hardReserve,Math.floor(r.money*(r.money<45?.10:.48)));
 const scarce=r.money<45;
 const sorted=[...r.supplier.offers].sort((a,b)=>{
  const rot=(id:string)=>(products.findIndex(p=>p.id===id)+products.length-offset)%products.length;
  return (scarce?a.price-b.price:0)||Number(qty(r,b.productId)>0)-Number(qty(r,a.productId)>0)||rot(a.productId)-rot(b.productId);
 });
 for(const offer of sorted){
  const want=p.marketStock+(r.processing&&offer.productId===processingConfig.ingredientId?1:0);
  const amount=Math.min(Math.max(0,want-qty(r,offer.productId)),Math.floor(Math.max(0,r.money-reserve)/offer.price));
  if(amount>0)r=acquire(r,offer.productId,amount);
 }
 return r;
}
function matches(id:string,need:Need):boolean{
 if(need.kind==='product')return id===need.value;
 const p=productById(id);
 return !!p&&(need.kind==='category'?p.category===need.value:p.purpose===need.value);
}
function chooseCart(r:Run,partial=false):string[]|undefined{
 const order=currentOrder(r.trading);
 if(!order)return;
 const available=new Map(r.inventory.items.map(i=>[i.productId,i.quantity]));
 available.set(paperBagId,bagsOf(r).quantity);
 if(r.processing)available.set(processingConfig.outputId,qty(r,processingConfig.ingredientId));
 const ids=[...available.keys()].sort((a,b)=>checkoutPrice(r.trading,b)-checkoutPrice(r.trading,a)||a.localeCompare(b,'en'));
 function search(depth:number,budget:number,remaining:Map<string,number>):string[]|undefined{
  if(depth===order!.needs.length)return [];
  const need=order!.needs[depth]!;
  let best:string[]|undefined;
  for(const id of ids){
   const price=checkoutPrice(r.trading,id),source=id===processingConfig.outputId?processingConfig.ingredientId:id;
   if(price>budget||!matches(id,need)||(remaining.get(source)??0)<1)continue;
   const next=new Map(remaining);next.set(source,next.get(source)!-1);
   const tail=search(depth+1,budget-price,next);
   if(tail){const set=[id,...tail];if(!partial)return set;if(!best||set.length>best.length)best=set;}
  }
  if(!partial)return undefined;
  const skipped=search(depth+1,budget,remaining);
  return skipped&&(!best||skipped.length>best.length)?skipped:best;
 }
 return search(0,order.budget,available);
}
function trade(r:Run,allowNegotiation=false):Run{
 r=advanceRun(r);
 for(let attempt=0;r.phase==='day'&&attempt<20;attempt++){
  const exact=chooseCart(r),items=exact??(allowNegotiation?chooseCart(r,true):undefined);
  if(!items?.length){
   const rejected=settle(r,'reject',missingOrder);
   if(!rejected.receipt)throw new Error('cannot record an unfilled order');
   r=rejected.run;continue;
  }
  const before=r;
  for(const id of items){
   const next=id===processingConfig.outputId?brewAndSend(r).run:changeCart(r,id,true);
   if(next===r)throw new Error('simulation selected an unavailable item: '+id);
   r=next;
  }
  if(bagRequirement(r.trading)==='with'){
   for(const [i,id] of r.trading.cart.entries())if(id!==paperBagId)r=packItem(r,i);
  }
  if(!exact){
   if(!negotiationMode(r)){r=settle(before,'reject',missingOrder).run;continue;}
   const offer=negotiate(r);r=offer.run;
   if(offer.receipt)continue;
  }
  const result=deliverGoods(r,'counter',items[0]!);
  if(!result.receipt||exact&&result.receipt.mode!=='exact'||!exact&&result.receipt.mode==='reject')throw new Error('simulation customer match failed: '+JSON.stringify(result.receipt)+' '+result.reason);
  r=result.run;
 }
 if(r.phase!=='dusk')throw new Error('simulation must reach dusk through actual customers');
 return r;
}
function action(r:Run,a:DefenseAction){
 const result=actDefense(r,a);
 if(result.run===r)throw new Error('invalid audit action: '+JSON.stringify(a)+' '+result.reason);
 return result.run;
}
function slots(r:Run):number[]{
 // Alternate centre, left and right; nearest enemy lane first for short-range towers.
 const max=yardSlots(constructionOf(r).yardLevel);
 return Array.from({length:max},(_,i)=>(Math.floor(max/6)-1-Math.floor(i/6))*6+[3,4,2,5,1,6][i%6]!);
}
function openSlot(r:Run){return slots(r).find(slot=>!board(r).some(x=>x.slot===slot));}
function purchaseTower(r:Run,type:string,slot:number){return action(r,{kind:'purchase',orders:[{type,slot}]});}
function chooseDraft(r:Run,slot:number,mode:DraftMode):Run{
 const tower=board(r).find(x=>x.slot===slot)??fail('missing draft tower');
 if(!canChooseEnhancement(tower))return r;
 const options=[...eligibleDefenseEnhancements(tower,defenseCatalog)];
 if(mode==='combo'){
  const weight=(id:string)=>{const i=combo.indexOf(id);return i<0?99:i;};
  options.sort((a,b)=>weight(a.id)-weight(b.id));
 }
 const pick=options[0];
 if(!pick)return r;
 const replace=tower.level===15||tower.level===20?replacementOptions(tower,pick.id,defenseCatalog)[0]:undefined;
 return action(r,{kind:'enhance',slot,enhancement:pick.id,...(replace?{replace}:{})});
}
function specOf(type:string){return deploymentCatalog.find(s=>s.type===type)??fail('unknown tower');}
function levelUp(r:Run,tower:DefenseUnit,draft:DraftMode):Run{
 const spare=openSlot(r);
 if(spare===undefined)return r;
 const p=specOf(tower.type).price;
 // A failed material purchase or quote doesn't mutate the tracked run.
 if(r.money<p)return r;
 let next=purchaseTower(r,tower.type,spare);
 const context={seed:r.seed,money:next.money,yardLevel:constructionOf(next).yardLevel,phase:next.phase,paused:false,finished:false,board:next.defense!};
 if(!previewDefenseMerge(context,spare,tower.slot,defenseCatalog).ok)return r;
 next=action(next,{kind:'merge',from:spare,to:tower.slot});
 return chooseDraft(next,tower.slot,draft);
}
function prepareResilient(r:Run){
 let yardSpend=0,gateSpend=0;
 const prior=r.economy.history.at(-1);
 let g=constructionOf(r);
 const keep=Math.min(130,Math.max(47,Math.floor((prior?.procurement??61)*.60)));
 const can=(n:Run)=>n!==r&&n.money>=keep;
 const upgrade=(target:'gate'|'yard')=>{
  const n=build(r,{kind:'upgrade',target}).run;
  if(!can(n))return false;
  const price=r.money-n.money;
  if(target==='gate')gateSpend+=price;else yardSpend+=price;
  r=n;g=constructionOf(r);return true;
 };
 const buy=(type:string)=>{
  const slot=openSlot(r);
  if(slot===undefined||r.money-specOf(type).price<keep)return false;
  r=purchaseTower(r,type,slot);return true;
 };
 // Visible board play: two early global towers, cheap control between them,
 // density until space is scarce; only then pay for consolidation.
 const onset=[types[0],types[0],types[2],types[2],types[0],types[0],types[0],types[0],types[0],types[2],types[0],types[0]] as const;
 const cap=Math.min(12,r.day===1?2:r.day===2?2:r.day+1);
 const injured=g.gateHp<gateMax(g.gateLevel)*.42;
 if((injured||r.day>=10&&g.gateLevel===1)&&board(r).length>=5)upgrade('gate');
 let added=0;
 while(board(r).length<cap&&added<2){if(!buy(onset[board(r).length]!))break;added++;}
 if(r.day>=12&&board(r).length>=11&&g.yardLevel<Math.min(7,1+Math.floor(r.day/15))&&r.money>=keep+200){
  upgrade('yard');
 }
 if(board(r).length>=12&&board(r).length<yardSlots(g.yardLevel)&&
   board(r).length<Math.min(42,Math.floor((r.day-10)*.6)+12)){
  const remainder=board(r).length%5;
  buy(remainder<2?types[1]!:remainder<4?types[2]!:types[0]!);
 }
 if(r.day>=15&&g.gateLevel<Math.floor(r.day/7)+2&&
   (g.gateHp<gateMax(g.gateLevel)*.68||r.money>=650))upgrade('gate');
 if(r.day>=12&&!added&&(g.gateHp<gateMax(g.gateLevel)*.26||prior?.defenseResult===0)){
  const points=Math.min(27,Math.floor((r.money-keep)/2));
  if(points>0)r=build(r,{kind:'repair',target:'gate',points}).run;
 }
 if(r.day>=27&&openSlot(r)===undefined&&board(r).length>=yardSlots(g.yardLevel)&&can(build(r,{kind:'upgrade',target:'yard'}).run))upgrade('yard');
 if(r.day>=30&&r.day%3===0){
  const mortar=[...board(r)].filter(u=>u.type===types[1]).sort((a,b)=>a.level-b.level||a.slot-b.slot)[0];
  if(mortar){
   const n=levelUp(r,mortar,'combo');if(can(n))r=n;
  }
 }
 return {r,yardSpend,gateSpend};
}
function prepare(r:Run,kind:PolicyName){
 if(kind==='resilient')return prepareResilient(r);
 const p=policies[kind];let yardSpend=0,gateSpend=0;
 const incoming=r.money;
 // Pay real maintenance, retaining cash for the next morning before paying for new towers.
 if(board(r).length>=2&&r.money>=p.repairReserve+25&&constructionOf(r).gateHp<gateMax(constructionOf(r).gateLevel)*.74){
  const cap=Math.min(30,Math.floor((r.money-p.repairReserve)/2));
  if(cap>0)r=build(r,{kind:'repair',target:'gate',points:cap}).run;
 }
 const floor=Math.max(p.repairReserve,incoming-Math.floor(Math.max(0,incoming-p.repairReserve)*(r.day===1&&kind!=='minimal'?.90:p.spend)));
 const loadTarget=Math.min(p.maxSlots,r.day===1?4:r.day<5?4:r.day<12?5:p.maxSlots);
 if(board(r).length>=Math.min(11,loadTarget-1)&&loadTarget>=12&&r.money>=floor+150){
  const before=r.money;r=build(r,{kind:'upgrade',target:'yard'}).run;yardSpend+=before-r.money;
 }
 if(kind!=='minimal'&&board(r).length>=4&&constructionOf(r).gateLevel<(r.day>=30?9:r.day>=12?4:r.day>=5?3:1)&&r.money>=floor+120){
  const next=build(r,{kind:'upgrade',target:'gate'}).run;
  if(next.money>=floor){gateSpend+=r.money-next.money;r=next;}
 }
 for(let loop=0;loop<24;loop++){
  if(r.money<=floor)break;
  const units=board(r),slot=openSlot(r);
  if(slot===undefined)break;
  if(units.length<loadTarget){
   const type=types[p.priorities[units.length%p.priorities.length]!]!;
   const price=specOf(type).price;
   if(r.money-price<floor){
    if(!units.some(u=>u.type===types[0])&&r.money-specOf(types[0]!).price>=floor){r=purchaseTower(r,types[0]!,slot);continue;}
   }else{r=purchaseTower(r,type,slot);continue;}
  }
  const key=(u:DefenseUnit)=>u.type===types[1]?0:u.type===types[0]?1:2;
  const ordered=[...units].sort((a,b)=>kind==='growth'?key(a)-key(b)||a.level-b.level||a.slot-b.slot:Math.floor(a.level/2)-Math.floor(b.level/2)||key(a)-key(b)||a.level-b.level||a.slot-b.slot);
  const targetLevel=Math.min(p.maxLevel,Math.max(2,Math.floor(r.day/(kind==='growth'?2:4))+2));
  let upgraded=false;
  for(const u of ordered){
   if(u.level>=targetLevel||canChooseEnhancement(u))continue;
   const n=levelUp(r,u,p.draft);
   if(n===r||n.money<floor)continue;
   r=n;upgraded=true;break;
  }
  if(!upgraded)break;
 }
 return {r,yardSpend,gateSpend};
}

function night(r:Run,repair:boolean){
 if(r.phase!=='night')r=advanceRun(r);
 if(r.phase!=='night'||!r.nightCombat)throw new Error('audit expected actual night');
 let ticks=0,peakEnemies=0,peakEffects=0;
 while(r.phase==='night'&&ticks<2500){
  if(repair&&ticks%20===0&&r.money>=90){
   const g=constructionOf(r);
   // A fixed policy is not a new rule: only one quoted repair per two seconds,
   // and only with a reserve after a visibly damaged gate.
   const cap=Math.min(15,Math.floor((r.money-70)/2));
   if(g.gateHp<=gateMax(g.gateLevel)*.45&&cap>0)r=build(r,{kind:'repair',target:'gate',points:cap}).run;
  }
  r=tickDefense(r);ticks++;
  peakEnemies=Math.max(peakEnemies,r.nightCombat?.enemies.length??0);
  peakEffects=Math.max(peakEffects,r.nightCombat?.effects.length??0);
 }
 if(r.phase!=='midnight'||!r.battleResult?.stats)throw new Error('actual battle did not finish before audit limit');
 return {r,ticks,peakEnemies,peakEffects};
}
// A separate upper-bound probe can replay deterministic nights before choosing.
 // Never interpreted as ordinary play or used by the game. Each possibility uses
 // the exact same visible cash, slots and legal action functions as a player.
function tacticalLine(r:Run){
 const reserve=32;
 const visible=[r];
 const g=constructionOf(r);
 const repair=build(r,{kind:'repair',target:'gate',points:Math.max(1,Math.floor((r.money-reserve)/2))}).run;
 const upgrade=build(r,{kind:'upgrade',target:'gate'}).run;
 if(repair!==r&&repair.money>=reserve)visible.push(repair);
 if(upgrade!==r&&upgrade.money>=reserve)visible.push(upgrade);
 const expanded=build(r,{kind:'upgrade',target:'yard'}).run;
 if(expanded!==r&&expanded.money>=reserve&&board(r).length>=10)visible.push(expanded);
 const edit=[...visible];
 for(const start of visible){
  for(const type of types){
   let next=start;
   for(let n=1;n<=3;n++){
    const slot=openSlot(next);
    if(slot===undefined||next.money-specOf(type).price<reserve)break;
    next=purchaseTower(next,type,slot);
    if(n!==2||board(start).length<5)edit.push(next);
   }
  }
  const units=[...board(start)].sort((a,b)=>Number(b.type===types[1])-Number(a.type===types[1])||b.level-a.level||a.slot-b.slot).slice(0,4);
  for(const u of units){
   const n=levelUp(start,u,'combo');
   if(n!==start&&n.money>=reserve)edit.push(n);
  }
 }
 // Prioritize continuing liquidity while weak; choose safer gates when cash
 // is available. A realized breach is weighted below any possible defense.
 let answer:{r:Run;build:Run;result:ReturnType<typeof night>;score:number}|undefined;
 for(const candidate of edit){
  const result=night(candidate,false),after=constructionOf(result.r);
  const survived=result.r.battleResult!.outcome==='defended';
  const utility=(survived?100000:0)+result.r.money+Math.min(after.gateHp,100)*.75+
   board(candidate).reduce((sum,u)=>sum+u.level*(u.type===types[1]?5:3),0)-Math.max(0,35-result.r.money)*2;
  if(!answer||utility>answer.score)answer={r:result.r,build:candidate,result,score:utility};
 }
 if(!answer||g.gateLevel>constructionOf(answer.build).gateLevel)throw new Error('no tactic selected');
 return answer;
}

function settleNight(r:Run){
 const ready=advanceRun(r),next=advanceRun(ready);
 if(!next.economy.history.some(s=>s.day===r.day))throw new Error('actual ledger did not save once');
 return next;
}
type DailyMetrics=ReturnType<typeof snapshot>;
function snapshot(r:Run,perf:Pick<ReturnType<typeof night>,'ticks'|'peakEnemies'|'peakEffects'>,yardSpend:number,gateSpend:number){
 const report=r.battleResult??fail('missing result'),stats=report.stats??fail('missing stats');
 const s=dailyStatement(r),b=constructionOf(r),t=combatTotals(stats);
 const scheduled=waveSchedule(r.day).length;
 return {day:r.day,outcome:report.outcome,scheduled,appeared:t.appeared,killed:t.killed,killRate:t.appeared?t.killed/t.appeared:0,scheduledKillRate:t.killed/scheduled,
  kinds:enemies.map(k=>({kind:k,appeared:stats.appeared[k]??0,killed:stats.killed[k]??0})),
  towers:types.map(type=>({type,damage:stats.damage[type]??0,kills:stats.killsByTower?.[type]??0})),
  gateLevel:b.gateLevel,yardLevel:b.yardLevel,slotsUsed:board(r).length,maxTowerLevel:Math.max(0,...board(r).map(x=>x.level)),
  gateEnd:report.endGateHp??0,gateAfter:b.gateHp,gateMax:gateMax(b.gateLevel),...stats.gateDamage,
  durationMs:report.elapsed??0,ticks:perf.ticks,peakEnemies:perf.peakEnemies,peakEffects:perf.peakEffects,hpMissingAfter:Math.round((gateMax(b.gateLevel)-b.gateHp)*100)/100,
  sales:s.sales,soldCost:s.cost,tips:s.tips,processingFees:s.processingFees??0,waste:s.waste??0,
  operatingProfit:s.sales+s.tips-s.cost-s.penalty-(s.waste??0),profitAfterRepairs:s.profit,transactions:s.transactions??0,customers:s.customers??0,
  procurement:s.procurement,inventoryValue:stockValue(r),repair:s.repairs??0,restoration:s.storeRestoration??0,construction:s.construction??0,
  defenseSpend:s.defensePurchased??0,defenseSale:s.defenseSold??0,yardSpend,gateSpend,openingCash:s.openingCash,closingCash:s.closingCash,cashChange:s.cashChange,debtDays:s.debtDays,
  loadout:board(r).map(u=>({type:u.type,level:u.level,slot:u.slot,specials:u.specials?.map(x=>x.id)??[]})),
  boardCost:board(r).reduce((n,u)=>n+u.paidCost,0), controlled:stats.controlled.length};
}
export function playCampaign(seed:number,policy:PolicyName,maxDay=100,tactical=false){
 let r=newGame(undefined,seed).run;
 const all:DailyMetrics[]=[];
 for(let d=1;d<=maxDay&&!r.finished;d++){
  const before=r.money;
  if(policy!=='minimal'&&r.money<35&&board(r).length>2){
   const surplus=[...board(r)].filter(u=>board(r).filter(x=>x.type===u.type).length>1)
    .sort((a,b)=>Number(b.type===types[2])-Number(a.type===types[2])||a.level-b.level||a.slot-b.slot)[0];
   if(surplus)r=action(r,{kind:'sell',slot:surplus.slot});
  }
  r=trade(procure(r,policy),policy!=='minimal');
  const probe=tactical?tacticalLine(r):undefined;
  const p=probe?{r:probe.build,yardSpend:constructionOf(probe.build).yardLevel>constructionOf(r).yardLevel?constructionOf(probe.build).upgrades-constructionOf(r).upgrades:0,gateSpend:constructionOf(probe.build).gateLevel>constructionOf(r).gateLevel?constructionOf(probe.build).upgrades-constructionOf(r).upgrades:0}:prepare(r,policy);
  const b=probe?.result??night(p.r,policy!=='minimal'&&policy!=='resilient');
  r=b.r;const metrics=snapshot(r,b,p.yardSpend,p.gateSpend);
  if(metrics.openingCash!==before||metrics.closingCash-metrics.openingCash!==metrics.cashChange)throw new Error('cash drift');
  all.push(metrics);r=settleNight(r);
 }
 const total=(f:(m:DailyMetrics)=>number)=>all.reduce((n,m)=>n+f(m),0);
 return {seed,policy,tactical,days:all.length,breaches:all.filter(r=>r.outcome==='breached').length,outcome:r.economy.outcome,
  totalOperatingProfit:total(r=>r.operatingProfit),totalRepair:total(r=>r.repair),totalRestoration:total(r=>r.restoration),
  totalDefenseSpend:total(r=>r.defenseSpend),totalGateSpend:total(r=>r.gateSpend),totalYardSpend:total(r=>r.yardSpend),
  totalWaste:total(r=>r.waste),totalCOGS:total(r=>r.soldCost),totalSales:total(r=>r.sales),totalTips:total(r=>r.tips),totalProcessingFees:total(r=>r.processingFees),
  totalTransactions:total(r=>r.transactions),totalCustomers:total(r=>r.customers),endingCash:r.money,endingInventory:stockValue(r),
  samples:all.filter(m=>(sampleDays as readonly number[]).includes(m.day)),finalBoard:r.defense?.units??[]};
}

type ArenaPlan={id:string;types:readonly number[];cap:number;levels:number;budget:(day:number)=>number;gate:number;yard:number;draft:DraftMode};
const scaled=(d:number)=>180+d*20;
export const plans:readonly ArenaPlan[]=[
 {id:'low',types:[0,1,2],cap:3,levels:1,budget:()=>115,gate:1,yard:1,draft:'first'},
 {id:'mixed',types:[0,1,2],cap:9,levels:10,budget:scaled,gate:3,yard:1,draft:'combo'},
 {id:'high',types:[0,1,2,1,0,2],cap:16,levels:20,budget:d=>600+d*80,gate:7,yard:3,draft:'combo'},
 {id:'machine',types:[0],cap:9,levels:10,budget:scaled,gate:3,yard:1,draft:'combo'},
 {id:'mortar',types:[1],cap:9,levels:10,budget:scaled,gate:3,yard:1,draft:'combo'},
 {id:'shock',types:[2],cap:9,levels:10,budget:scaled,gate:3,yard:1,draft:'combo'},
 {id:'many-lv1',types:[0,1,2],cap:24,levels:1,budget:scaled,gate:3,yard:3,draft:'first'},
 {id:'few-upgraded',types:[0,1,2],cap:3,levels:20,budget:scaled,gate:3,yard:3,draft:'combo'},
 {id:'few-first-offer',types:[0,1,2],cap:3,levels:20,budget:scaled,gate:3,yard:3,draft:'first'},
 {id:'mixed-gate1',types:[0,1,2],cap:9,levels:10,budget:scaled,gate:1,yard:1,draft:'combo'},
 {id:'mixed-gate10',types:[0,1,2],cap:9,levels:10,budget:scaled,gate:10,yard:1,draft:'combo'},
];
export function arena(day:number,p:ArenaPlan,seed=0x4d415254){
 const budget=p.budget(day);
 // Separate initial capital funds gate/yard so comparison isolates equal tower budget.
 let r:Run={...newGame(undefined,seed).run,...marketDay(seed,day,day),day,phase:'dusk',money:1000000};
 r={...r,trading:{...r.trading,closed:true}};
 let gateSpend=0,yardSpend=0;
 for(const [target,count] of [['gate',p.gate],['yard',p.yard]] as const){
  for(let i=1;i<count;i++){
   const next=build(r,{kind:'upgrade',target}).run;
   if(next===r)throw new Error('arena construction rejected');
   if(target==='gate')gateSpend+=r.money-next.money;else yardSpend+=r.money-next.money;r=next;
  }
 }
 r={...r,money:budget};
 for(let i=0;i<p.cap;i++){
  const type=types[p.types[i%p.types.length]!]!,slot=openSlot(r);
  if(slot===undefined||r.money<specOf(type).price)break;
  r=purchaseTower(r,type,slot);
 }
 for(let cycle=0;cycle<20;cycle++){
  let changed=false;
  for(const u of [...board(r)].sort((a,b)=>a.level-b.level||a.slot-b.slot)){
   if(u.level>=p.levels||canChooseEnhancement(u))continue;
   const next=levelUp(r,u,p.draft);
   changed||=next!==r;r=next;
  }
  if(!changed)break;
 }
 if(!r.defense||!validDefenseBoard(r.defense,p.yard,defenseCatalog))throw new Error('arena board illegal');
 const b=night(r,false);
 return {id:p.id,budget,initialGateSpend:gateSpend,initialYardSpend:yardSpend,unspentBeforeBattle:r.money,
  board:board(r).map(({slot,type,level,paidCost,enhancement,specials})=>({slot,type,level,paidCost,enhancement,specials})),
  ...snapshot(b.r,b,yardSpend,gateSpend)};
}

export function debtAndRecovery(){
 const seed=9;
 const run=trade(newGame(undefined,seed).run);
 // A deliberately injected historical debt fixture, not a claim that current checkout creates debt.
 let debt={...run,money:-24},last=debt;
 const breach=night(debt,false).r;
 const before={debt:breach.money,restoration:breach.battleResult!.repairCost,gate:constructionOf(breach).gateHp};
 for(let i=1;i<=7;i++){
  if(last.phase==='morning')last=trade(last);
  const out=night(last,false).r;
  last=settleNight(out);
 }
 const low=night({...run,money:18},false).r;
 const next=settleNight(low);
 const restart=trade(procure(next,'minimal'));
 const ordinary=night(trade(procure(newGame(undefined,seed).run,'mixed'),true),false).r;
 const ordinaryNext=trade(procure(settleNight(ordinary),'mixed'),true);
 return {before,debtDays:last.economy.history.at(-1)!.debtDays,debtOutcome:last.economy.outcome,
  low:{before:18,closing:low.money,restore:low.battleResult!.repairCost,gate:constructionOf(low).gateHp,
   nextDay:restart.day,nextDayAfterTrade:restart.money,nextDayTransactions:restart.trading.receipts.filter(x=>x.mode==='exact').length},
  stocked:{before:ordinary.battleResult!.beforeCash,closing:ordinary.money,restore:ordinary.battleResult!.repairCost,gate:constructionOf(ordinary).gateHp,nextDayAfterTrade:ordinaryNext.money,nextDayTransactions:ordinaryNext.trading.receipts.filter(x=>x.mode==='exact').length}};
}
export function auditBalance(tactical=false){
 return {schema:1,campaigns:[7,42,1337].flatMap(seed=>(['minimal','mixed','growth','resilient'] as const).map(p=>playCampaign(seed,p))),
  arenas:sampleDays.flatMap(day=>plans.map(plan=>arena(day,plan))),recovery:debtAndRecovery(),
  holdout:[29,2026,2027].map(seed=>playCampaign(seed,'resilient')),
  tactical:tactical?[1337].map(seed=>playCampaign(seed,'mixed',100,true)):[]};
}

export function balanceCsv(r:ReturnType<typeof auditBalance>):string{
 const row=(mode:string,id:string,seed:number,x:DailyMetrics)=>[mode,id,seed,x.day,x.outcome,x.scheduled,x.appeared,x.killed,x.killRate.toFixed(4),x.scheduledKillRate.toFixed(4),...x.kinds.flatMap(k=>[k.appeared,k.killed]),...x.towers.flatMap(t=>[t.damage,t.kills]),x.gateLevel,x.yardLevel,x.slotsUsed,x.maxTowerLevel,x.gateEnd,x.gateAfter,x.gateMax,x.rawCents??0,x.afterReductionCents??0,x.actualCents??0,x.repair,x.restoration,x.defenseSpend,x.defenseSale,x.gateSpend,x.yardSpend,x.sales,x.soldCost,x.tips,x.processingFees,x.procurement,x.inventoryValue,x.operatingProfit,x.profitAfterRepairs,x.openingCash,x.closingCash,x.cashChange,x.debtDays,x.boardCost,x.durationMs,x.ticks,x.controlled,x.peakEnemies,x.peakEffects];

 const columns='mode,strategy,seed,day,outcome,scheduled,appeared,killed,kill_rate_appeared,kill_rate_scheduled,walker_appeared,walker_killed,runner_appeared,runner_killed,swarm_appeared,swarm_killed,brute_appeared,brute_killed,giant_appeared,giant_killed,machine_damage,machine_kills,mortar_damage,mortar_kills,shock_damage,shock_kills,gate_level,yard_level,slots_used,max_tower_level,gate_end_hp,gate_recovered_hp,gate_max_hp,raw_gate_cents,after_reduction_cents,actual_gate_cents,repair,restoration,defense_spend,defense_sale,gate_spend,yard_spend,sales,cogs,tips,processing_fees,procurement,inventory_value,operating_profit,profit_after_repairs,opening_cash,closing_cash,cash_change,debt_days,board_paid_cost,battle_ms,ticks,controlled,peak_enemies,peak_effects';
 const campaign=[...r.campaigns,...r.holdout,...r.tactical];
 const rows=[...campaign.flatMap(x=>x.samples.map(m=>row(x.tactical?'tactical':'campaign',x.policy,x.seed,m))),...r.arenas.map(x=>row('arena',x.id,0x4d415254,x))];
 return [columns,...rows.map(parts=>parts.join(','))].join('\n')+'\n';
}
