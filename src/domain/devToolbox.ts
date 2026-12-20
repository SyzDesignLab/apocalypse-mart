import {devSwitches,type DevSwitch,type TestSpeed} from './devSettings';
import {advanceRun,marketDay,newGame,type GameSave,type Phase,type Run} from './session';
import {constructionOf} from './construction';
import {constructionConfig,gateMax,yardSlots} from '../config/construction';
import {emptyDefense,enhancementIds,type DefenseUnit} from './defense';
import {defenseSpec,deploymentCatalog,prototypeMaxLevel} from '../data/defense';
import {defaultTuning,createNightCombat,tuningLimits,clearCombatEnemies,zombieCatalog,type ZombieKind,type CombatTuning} from './nightCombat';
import {recordEnhancementAction} from './enhancedCombat';
import {finishDefense} from './battleResult';
import {debtStreak,type DailyStatement} from './economy';
import {inventoryCapacity,maxShelfSlots,capacity,removeStock} from './inventory';
import {bagsOf,paperBagId} from './bags';
import {generateTradingDay,withBagOrders,resizeTestOrders,currentOrder,ratings,type Rating,type TradingDay} from './checkout';
import {activeEvent} from './market';
import {productById} from '../data/products';
export const presets=[
 ['emptyCash','資金耗盡'],['debt','負債危機'],['bankruptEdge','破產邊緣'],['collapse','防禦崩潰'],['weakWeapons','武器退化'],['shortage','物資短缺'],['extreme','極限生存'],['lowDamage','低火力挑戰'],['regress','經營倒退'],
] as const;
type Preset=typeof presets[number][0];
export type DevAction=
 |{kind:'cash'|'day'|'debtDays'|'yard'|'gateLevel'|'gateHp'|'shelf'|'customers'|'seed';value:number}
 |{kind:'phase';value:Phase}
 |{kind:'unitLevel'|'unitHp';slot:number;value:number}
 |{kind:'enhancement';slot:number;value:string}
 |{kind:'removeUnit';slot:number}
 |{kind:'createUnit';type:string}
 |{kind:'allLv1'|'clearDefense'|'clearStock'|'resetRules'|'restartBattle'|'breach'|'victory'}
 |{kind:'switch';key:DevSwitch;enabled:boolean}
 |{kind:'speed';value:TestSpeed}
 |{kind:'spawn';type:ZombieKind;count:number}
 |{kind:'clearEnemies'}
 |{kind:'factor';key:keyof CombatTuning;value:number}
 |{kind:'stock';id:string;value:number}
 |{kind:'processing';enabled:boolean}
 |{kind:'budget';index:number;value:number}
 |{kind:'rating';index:number;value:Rating|'auto'}
 |{kind:'reaction';index:number;value:'accept'|'reject'|'auto'}
 |{kind:'preset';id:Preset};
export type DevPlan={ok:true;save:GameSave;changes:string[]}|{ok:false;reason:string};
const integer=(value:number,min:number,max:number)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const reject=(reason:string):never=>{throw new Error(reason);};
export function makeTestSave(formal?:GameSave):GameSave{
 const save=structuredClone(formal??newGame());
 return {...save,run:{...save.run,devTest:true}};
}
function clearCounter(t:TradingDay):TradingDay{
 const {negotiation:_n,packed:_p,handed:_h,...rest}=t;return {...rest,cart:[]};
}
function freshTrading(run:Run,hasDevice:boolean){
 const event=activeEvent(run.market?.notices??[],run.day);
 const base=withBagOrders(generateTradingDay(run.seed,run.day,event,hasDevice?4:2),run.seed,3);
 return base;
}
function resetDay(run:Run,day:number,debt:number,phase:Phase='morning',seed=run.seed):Run{
 if(!integer(day,1,365)||!integer(debt,0,6)||day<=debt)reject('測試日期須為 DAY 1–365 且大於連續負債天數');
 const history:DailyStatement[]=Array.from({length:debt},(_,i)=>({test:true,day:day-debt+i,openingCash:-1000,procurement:0,sales:0,tips:0,cost:0,penalty:0,discount:0,cashChange:0,profit:0,closingCash:-1000,debtDays:i+1}));
 const b=constructionOf(run),board=run.defense??emptyDefense();
 const {processing,nightCombat:_night,battleResult:_battle,defensePaused:_paused,radioPending:_radio,deploymentPending:_deploy,legacyTerminal:_legacy,devCashDelta:_cash,devFreeProcessing:_free,...rest}=run;
 let next:Run={...rest,devTest:true,seed,day,phase:'morning',finished:false,feedbackPending:false,purchaseCart:[],economy:{firstDay:day-debt,history,legacyHistory:day-debt!==1,outcome:null},construction:{...b,upgrades:0,repairs:0},defense:{...board,purchased:0,sold:0},bagStock:{...bagsOf(run),purchased:0},...marketDay(seed,day,day,!!processing&&day>1,false,day,day),...(processing?{processing:{ownedSince:Math.max(1,day-1),preparedCost:0},...(day===1?{devFreeProcessing:true as const}:{})}:{})};
 while(next.phase!==phase){
  if(next.phase==='night'){next=finishDefense(next,'defended');break;}
  next=advanceRun(next);
 }
 return next;
}
function leveled(unit:DefenseUnit,level:number):DefenseUnit{
 const spec=defenseSpec(unit.type)!;
 if(!integer(level,1,spec.maxHp.length))reject('設備等級超出合法範圍');
 const {enhancement,enhancementLevel,specials,pendingSpecial,...base}=unit;
 const keep=enhancement&&level>=5&&(enhancementLevel??5)<=level;
 return {...base,level,hp:unit.hp===0?0:Math.min(spec.maxHp[level-1]!,unit.hp+Math.max(0,spec.maxHp[level-1]!-spec.maxHp[unit.level-1]!)),...(keep?{enhancement,enhancementLevel:enhancementLevel??5}:{}),...(specials!==undefined?{specials:specials.filter(e=>e.level<=level)}:{}),...(pendingSpecial?.level===level?{pendingSpecial}:{})};
}
export function planDevAction(save:GameSave,action:DevAction):DevPlan{
 if(!save.run.devTest)return {ok:false,reason:'僅可操作獨立測試存檔'};
 let run=structuredClone(save.run);const changes:string[]=[];
 const change=(label:string,before:unknown,after:unknown)=>changes.push(label+'：'+String(before)+' → '+String(after));
 const num=(n:number,min:number,max:number)=>{if(!integer(n,min,max))reject('請輸入 '+min+' 至 '+max+' 的整數');return n;};
 const cash=(n:number)=>{num(n,-1000000000,1000000000);change('物資券（不計營收或支出）',run.money,n);run.devCashDelta=(run.devCashDelta??0)+n-run.money;run.money=n;};
 const restart=()=>{if(run.phase==='night'){run.nightCombat=createNightCombat(run.devCombat);changes.push('本晚重新開始；保留當前大門及設備耐久，清除本晚擊殺與生成進度');}};
 const counter=()=>{if(run.trading.cart.length||run.trading.negotiation){run.trading=clearCounter(run.trading);changes.push('清除櫃檯預留與協商（未售商品仍在貨架）');}};
 const board=()=>run.defense??emptyDefense();
 const editUnit=(slot:number,fn:(u:DefenseUnit)=>DefenseUnit|null)=>{
  const b=board(),u=b.units.find(u=>u.slot===slot);if(!u)reject('請選擇有效設備');
  const next=fn(u!);run.defense={...b,units:b.units.flatMap(u=>u.slot!==slot?[u]:next?[next]:[])};
  if(!next&&run.nightCombat){delete run.nightCombat.cooldown[slot];if(run.nightCombat.enhancements)run.nightCombat.enhancements=recordEnhancementAction(run.nightCombat.enhancements,{kind:'sell',slot});}
 };
 const allLv1=()=>{const b=board();run.defense={...b,units:b.units.map(u=>leveled(u,1))};changes.push('全部 '+b.units.length+' 座設備降為 Lv.1、移除特殊強化，不退款');};
 const clearDefense=()=>{const b=board();change('防禦設備數量（測試移除，不出售）',b.units.length,0);run.defense={...b,units:[]};if(run.nightCombat){run.nightCombat.cooldown={};if(run.nightCombat.enhancements)run.nightCombat.enhancements={...run.nightCombat.enhancements,slots:{},focus:{}};}};
 const yard=(level:number)=>{
  num(level,1,constructionConfig.yardMaxLevel);const b=constructionOf(run),old=board();
  const limit=yardSlots(level),kept=old.units.filter(u=>u.slot<=limit),overflow=old.units.filter(u=>u.slot>limit);
  const moved=[...kept];for(const unit of overflow){const slot=Array.from({length:limit},(_,i)=>i+1).find(i=>!moved.some(u=>u.slot===i));if(slot===undefined)changes.push('移除無法安置設備 '+defenseSpec(unit.type)?.name+' 格 '+unit.slot+' Lv.'+unit.level+'（不退款）');else{moved.push({...unit,slot});change('遷移設備格位',unit.slot,slot);}}
  change('前院等級／格位','Lv.'+b.yardLevel+' / '+yardSlots(b.yardLevel),'Lv.'+level+' / '+limit);run.construction={...b,yardLevel:level};run.defense={...old,units:moved};if(level!==b.yardLevel)restart();
 };
 const gateLevel=(level:number)=>{num(level,1,constructionConfig.maxLevel);const b=constructionOf(run);const hp=Math.min(gateMax(level),b.gateHp+Math.max(0,gateMax(level)-gateMax(b.gateLevel)));change('大門等級',b.gateLevel,level);change('大門耐久',b.gateHp,hp);run.construction={...b,gateLevel:level,gateHp:hp};};
 const gateHp=(hp:number)=>{const b=constructionOf(run);num(hp,0,gateMax(b.gateLevel));change('大門耐久（不直接觸發攻陷）',b.gateHp,hp);run.construction={...b,gateHp:hp};};
 const clearStock=()=>{change('商品總件數',run.inventory.items.reduce((n,i)=>n+i.quantity,0),0);change('紙袋',bagsOf(run).quantity,0);run.inventory={...run.inventory,items:[]};run.bagStock={...bagsOf(run),quantity:0};if(run.processing?.preparedCost){changes.push('清空尚未交付的加工成品');run.processing={...run.processing,preparedCost:0,preparedCosts:[]};}counter();};
 const factor=(key:keyof CombatTuning,value:number)=>{const bounds=tuningLimits[key];if(!bounds||!Number.isFinite(value)||value<bounds[0]||value>bounds[1])reject('倍率超出合法範圍');const t=run.devCombat??defaultTuning;change(key,t[key],value);run.devCombat={...t,[key]:value};restart();};
 const reset=(day:number,debt:number,phase:Phase='morning',seed=run.seed)=>{change('DAY',run.day,day);change('階段',run.phase,phase);change('連續負債歷史',debtStreak(run.economy.history),debt);changes.push('以合法市場、訂單、帳務重建當日；保留現金、庫存及建設，重建測試歷史並清除當日交易／戰績');run=resetDay(run,day,debt,phase,seed);};
 try{
  if(run.finished&&!['day','debtDays','phase','seed','preset'].includes(action.kind))reject('已結束當局；先指定測試日期或復原快照');
  switch(action.kind){
   case 'cash':cash(action.value);break;
   case 'day':reset(action.value,0);break;
   case 'debtDays':reset(Math.max(run.day,action.value+1),num(action.value,0,6));break;
   case 'seed':reset(run.day,Math.min(debtStreak(run.economy.history),6),'morning',num(action.value,0,4294967295));break;
   case 'phase':reset(run.day,Math.min(debtStreak(run.economy.history),6),action.value);break;
   case 'unitLevel':editUnit(action.slot,u=>{const n=leveled(u,action.value);change('設備 '+u.slot+' 等級',u.level,n.level);change('耐久',u.hp,n.hp);change('強化',enhancementIds(u).join('、')||'無',enhancementIds(n).join('、')||'無');return n;});break;
   case 'unitHp':editUnit(action.slot,u=>{num(action.value,0,defenseSpec(u.type)!.maxHp[u.level-1]!);change('設備 '+u.slot+' 耐久',u.hp,action.value);return {...u,hp:action.value};});break;
   case 'enhancement':editUnit(action.slot,u=>{const {enhancement:_e,enhancementLevel:_l,specials,pendingSpecial:_p,...base}=u;const rest={...base,...(specials!==undefined?{specials:[]}:{})};change('特殊強化',enhancementIds(u).join('、')||'無',action.value||'無');if(!action.value)return rest;if(u.level<5||!defenseSpec(u.type)?.enhancements.some(e=>e.id===action.value))reject('設備須達 Lv.5 且強化選項合法');return {...rest,enhancement:action.value,enhancementLevel:Math.floor(u.level/5)*5};});break;
   case 'removeUnit':editUnit(action.slot,u=>{changes.push('測試移除格 '+u.slot+' '+defenseSpec(u.type)?.name+' Lv.'+u.level+'，不產生出售收入');return null;});break;
   case 'createUnit':{const spec=deploymentCatalog.find(s=>s.type===action.type),b=board(),slot=Array.from({length:yardSlots(constructionOf(run).yardLevel)},(_,i)=>i+1).find(i=>!b.units.some(u=>u.slot===i));if(!spec||slot===undefined)reject('設備類型不合法或沒有空格');run.defense={...b,units:[...b.units,{slot:slot!,type:spec!.type,level:1,hp:spec!.maxHp[0]!,paidCost:0}]};changes.push('免費新增 '+spec!.name+' 到格 '+slot+'（測試設備出售價 0）');break;}
   case 'allLv1':allLv1();break;
   case 'clearDefense':clearDefense();break;
   case 'yard':yard(action.value);break;
   case 'gateLevel':gateLevel(action.value);break;
   case 'gateHp':gateHp(action.value);break;
   case 'shelf':{num(action.value,capacity(1),maxShelfSlots);if(run.inventory.items.length>action.value)reject('現有 '+run.inventory.items.length+' 種商品超過目標容量，請先清理指定商品；未刪除任何庫存');change('貨架容量',inventoryCapacity(run.inventory),action.value);run.inventory={...run.inventory,level:Math.min(run.inventory.level,Math.floor((action.value-capacity(1))/(capacity(2)-capacity(1)))+1),shelfSlots:action.value};break;}
   case 'stock':{const n=num(action.value,0,100000);if(action.id===paperBagId){change('紙袋',bagsOf(run).quantity,n);run.bagStock={...bagsOf(run),quantity:n};counter();break;}const p=productById(action.id);if(!p)reject('商品不存在');const item=run.inventory.items.find(i=>i.productId===action.id),before=item?.quantity??0;change(p!.name,before,n);if(n>before){if(!item&&run.inventory.items.length>=inventoryCapacity(run.inventory))reject('貨架容量不足');const cost=(item?.totalCost??0)+(n-before)*(run.supplier.offers.find(o=>o.productId===action.id)?.price??p!.baseCost);run.inventory={...run.inventory,items:[...run.inventory.items.filter(i=>i.productId!==action.id),{productId:action.id,quantity:n,totalCost:cost}]};}else if(n<before)run.inventory=removeStock(run.inventory,action.id,before-n)!;counter();break;}
   case 'clearStock':clearStock();break;
   case 'processing':{if(run.trading.receipts.length||run.phase!=='morning'&&run.phase!=='day')reject('請在當日首筆交易之前修改加工設備；避免破壞已完成收據');change('熱水機',!!run.processing,action.enabled);if(action.enabled){run.processing={ownedSince:run.day,preparedCost:0};run.devFreeProcessing=true;}else{delete run.processing;delete run.devFreeProcessing;}run.trading=freshTrading(run,false);changes.push('重建今日訂單；熱水機依原規則次日開始加工訂單，不計購置支出');break;}
   case 'customers':{if(run.trading.closed||run.feedbackPending)reject('僅清晨或營業中、沒有待處理回饋時可調整人數');const count=num(action.value,run.trading.index,100);const t=run.trading,base=freshTrading(run,run.processing!==undefined&&run.processing.ownedSince<run.day);if(base.orderModel!==t.orderModel||base.bagModel!==t.bagModel)reject('舊版本訂單請先用日期重建');const resized=resizeTestOrders(base,count),test={...t.test,count};for(const key of ['budgets','ratings','reactions'] as const)if(test[key])test[key]=Object.fromEntries(Object.entries(test[key]!).filter(([i])=>Number(i)<count)) as never;change('今日顧客數',t.orderIds.length,count);run.trading={...clearCounter(t),orderIds:resized.orderIds,bagOrders:resized.bagOrders,test};if(run.phase==='day'&&count===t.index){run.phase='dusk';run.trading.closed=true;run.deploymentPending=true;changes.push('沒有剩餘顧客，直接進入黃昏結算');}break;}
   case 'budget':case 'rating':case 'reaction':{const t=run.trading;if(t.closed||run.feedbackPending||!integer(action.index,t.index,t.orderIds.length-1))reject('僅可修改尚未結算的顧客');const test={...t.test};if(action.kind==='budget'){const budget=num(action.value,0,100000);change('顧客 '+(action.index+1)+' 預算',currentOrder({...t,index:action.index})?.budget,budget);test.budgets={...test.budgets,[action.index]:budget};}else if(action.kind==='rating'){const map={...test.ratings};change('顧客 '+(action.index+1)+' 滿意度',map[action.index]??'正常',action.value);if(action.value==='auto')delete map[action.index];else if(ratings.includes(action.value))map[action.index]=action.value;else reject('滿意度不合法');test.ratings=map;}else{const map={...test.reactions};change('顧客 '+(action.index+1)+' 交易反應',map[action.index]??'正常',action.value);if(action.value==='auto')delete map[action.index];else map[action.index]=action.value;test.reactions=map;}counter();run.trading={...run.trading,test};break;}
   case 'factor':factor(action.key,action.value);break;
   case 'switch':{if(!devSwitches.includes(action.key))reject('測試開關不存在');const settings={...run.devSettings};change(action.key,!!settings[action.key],action.enabled);if(action.enabled)settings[action.key]=true;else delete settings[action.key];run.devSettings=settings;break;}
   case 'speed':{if(![1,2,5,10].includes(action.value))reject('不支援的倍率');change('測試戰鬥速度',run.devSettings?.speed??1,action.value);run.devSettings={...run.devSettings,speed:action.value};break;}
   case 'spawn':{if(run.phase!=='night'||run.nightCombat?.model!==2)reject('請先進入新版夜戰');const c=run.nightCombat!,count=num(action.count,1,20),extras=c.extraSpawns??[];if(extras.length+count>100||!zombieCatalog.some(z=>z.id===action.type))reject('額外生成數量或種類不合法');const at=(c.spawnClock??c.elapsed)+100;run.nightCombat={...c,extraSpawns:[...extras,...Array.from({length:count},(_,i)=>({at,wave:Math.max(1,c.wave),kind:action.type,lane:i%6}))]};changes.push('下一個生成刻度新增 '+count+' 隻 '+zombieCatalog.find(z=>z.id===action.type)!.name+'；仍須完整進場才能攻擊');break;}
   case 'clearEnemies':{if(run.phase!=='night'||!run.nightCombat)reject('請先進入夜戰');change('場上敵人（測試清除計為擊殺）',run.nightCombat!.enemies.length,0);run.nightCombat=clearCombatEnemies(run.nightCombat!);break;}
   case 'resetRules':{delete run.devCombat;delete run.devSettings;const t=run.trading;if(t.test){const test={...t.test};for(const key of ['budgets','ratings','reactions'] as const)if(test[key])test[key]=Object.fromEntries(Object.entries(test[key]!).filter(([i])=>Number(i)<t.index)) as never;counter();run.trading={...run.trading,test};}changes.push('重設全部戰鬥倍率為 1，移除未結算顧客的覆寫；已結算收據及顧客總數保持不變');restart();break;}
   case 'restartBattle':if(run.phase!=='night')reject('請先進入夜間');restart();break;
   case 'victory':case 'breach':{if(run.phase!=='night')reject('請先進入夜間');delete run.defensePaused;if(action.kind==='breach')gateHp(0);const old=run.money;run=finishDefense(run,action.kind==='breach'?'breached':'defended');change('戰鬥結果','未完成',run.battleResult?.outcome);change('物資券（實際攻陷規則）',old,run.money);changes.push('產生標記為測試的戰報，依正常流程進入深夜結算');break;}
   case 'preset':{
    if(run.finished)reset(run.day,0);
    switch(action.id){
     case 'emptyCash':cash(0);break;
     case 'debt':cash(-1000);break;
     case 'bankruptEdge':reset(Math.max(7,run.day),6);cash(-1000);break;
     case 'collapse':clearDefense();gateHp(Math.floor(gateMax(constructionOf(run).gateLevel)*.1));break;
     case 'weakWeapons':allLv1();break;
     case 'shortage':clearStock();break;
     case 'extreme':cash(0);clearStock();gateHp(Math.floor(gateMax(constructionOf(run).gateLevel)*.1));break;
     case 'lowDamage':factor('towerDamage',.5);break;
     case 'regress':allLv1();yard(1);gateLevel(1);break;
    }break;
   }
  }
  if(!changes.length)reject('沒有可執行的測試操作');
  return {ok:true,save:{...save,run},changes};
 }catch(e){return {ok:false,reason:e instanceof Error?e.message:'測試操作不合法'};}
}
export const devMaxLevel=prototypeMaxLevel;
