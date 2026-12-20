import type {TestSpeed} from '../../../domain/devSettings';
import {useRef,useState} from 'react';
import {DailySummary} from '../../economy/components/DailySummary';
import {DawnClock} from './DawnClock';
import type {StoreLayoutSnapshot} from './storeLayout';
import {DuskSession} from './DuskSession';
import {DefensePanel} from '../../defense/components/DefensePanel';
import {BattleResultPanel} from '../../defense/components/BattleResultPanel';
import type {DefenseAction} from '../../../domain/defense';
import {ConstructionPanel} from '../../store/components/ConstructionPanel';
import type {BuildAction} from '../../../domain/construction';
import type {ProcessingAction} from '../../processing/components/ProcessingPanel';
import {StoreSession} from './StoreSession';
import {MarketRadio} from '../../market/components/MarketPanel';
import {EconomyPanel,DebtStatus} from '../../economy/components/EconomyPanel';
import { GameHeader } from '../../../components/layout/GameHeader';
import { StoreGreybox } from '../../store/components/StoreGreybox';
import { InventoryPanel } from '../../inventory/components/InventoryPanel';
import { TradingSummary } from '../../checkout/components/TradingSummary';
import type { SaleMode } from '../../../domain/checkout';
import { gameConfig } from '../../../config/game';
import { type Run, type Phase } from '../../../domain/session';
const phaseCopy: Record<Phase, { title: string; description: string; action: string }> = {
  morning: { title: '清晨｜準備營業', description: '查看市場消息與顧客預測，完成採購後可開始營業。', action: '開始營業' },
  day: { title: '白天｜便利商店營業', description: '處理顧客訂單推進時間，不設現實倒數。', action: '提前打烊' },
  dusk: { title: '黃昏｜防禦準備', description: '今日營業紀錄已保存；可建設及維修。', action: '開始夜間防禦' },
  night: { title: '夜晚｜守護商店', description: '守護便利商店，擊退殭屍。', action: '夜間防禦' },
  midnight: { title: '深夜｜每日結算', description: '確認每日結算後保存財務紀錄並判定負債或進入下一天。', action: '開啟新的一天' },
};
export type SessionProps = { run: Run; onAdvance: () => void; onMenu: () => void; notice: string; buildNotice:string; onBuy: (id: string, quantity: number) => string[]; onConfirmPurchase:()=>string[]; onScan:(id:string,add:boolean,position?:number)=>void;onPack:(index:number)=>void;onDeliver:(source:'shelf'|'counter',id:string,index:number)=>void;onNegotiate:(index:number)=>void;onBuyBags:()=>void; onCheckout:(mode:SaleMode,index:number)=>void; onAcknowledge:()=>void; onProcess:(a:ProcessingAction)=>boolean;onConstruct:(a:BuildAction)=>void;onDefense:(a:DefenseAction)=>{ok:boolean;reason:string};onPauseDefense:(paused?:boolean)=>boolean; onEnhancementOpen:(open:boolean)=>void;breachScene:Run|null;onBreachComplete:()=>void;combatSpeed:TestSpeed;onCombatSpeed:(speed:TestSpeed)=>void;combatStalled:boolean;onRetryCombat:()=>void };
export function SessionScreen(props:SessionProps) {
  const {run,onAdvance,onMenu,buildNotice,onConstruct,onDefense,onPauseDefense}=props;
  const [duskHandoff,setDuskHandoff]=useState(false);
  const lastStoreLayout=useRef<{day:number;layout:StoreLayoutSnapshot}|null>(null);
  const copy = phaseCopy[run.phase];
  const [dawnDay,setDawnDay]=useState<number|null>(null);
  if(run.radioPending)return dawnDay!==run.day?<DawnClock key={run.day} day={run.day} onComplete={()=>setDawnDay(run.day)}/>:<MarketRadio run={run} onContinue={onAdvance} onMenu={onMenu}/>;
  if((run.phase==='morning'||run.phase==='day'||run.feedbackPending)&&!run.finished)return <StoreSession key={run.day} {...props} onCaptureLayout={layout=>{lastStoreLayout.current={day:run.day,layout};}}/>;
  const breachScene=run.phase==='midnight'&&run.battleResult?.pending&&run.battleResult.outcome==='breached'&&props.breachScene?.day===run.day?props.breachScene:null;
  if(!run.finished&&(run.phase==='night'||breachScene))return <DefensePanel key={run.day+'-night'} run={breachScene??run} onBreachComplete={breachScene?props.onBreachComplete:undefined} onDefense={onDefense} onPause={onPauseDefense} onEnhancementOpen={props.onEnhancementOpen} onMenu={onMenu} onConstruct={onConstruct} buildNotice={buildNotice} combatSpeed={props.combatSpeed} onCombatSpeed={props.onCombatSpeed} combatStalled={props.combatStalled} onRetryCombat={props.onRetryCombat}/>;
  if(run.phase==='midnight'&&!run.finished&&run.battleResult?.pending)return <BattleResultPanel run={run} onContinue={onAdvance}/>;
  if(run.phase==='midnight'&&!run.finished)return <DailySummary run={run} onAdvance={onAdvance}/>;
  const legacyDeployment = <div className="legacy-session-scroll">
    {run.phase!=='morning'&&<GameHeader day={run.day} money={run.money} currency={gameConfig.currency} /> }
    
    {run.finished&&<DebtStatus run={run}/>}
    {run.phase !== 'morning' && <StoreGreybox level={run.inventory.level}/> }
    {run.phase!=='morning'&&run.phase!=='day'&&!run.finished&&<TradingSummary trading={run.trading} />}
    <ConstructionPanel run={run} notice={buildNotice} onConstruct={onConstruct}/>
    {!run.finished&&(run.phase==='morning'||run.phase==='dusk'||run.phase==='night')&&<DefensePanel key={run.day+'-'+run.phase} run={run} onDefense={onDefense} onPause={onPauseDefense} onEnhancementOpen={props.onEnhancementOpen}/>}
    <InventoryPanel inventory={run.inventory} />
    {(run.phase==='dusk'||run.phase==='midnight')&&<EconomyPanel run={run}/>}
    <section className="panel session-panel"><p className="eyebrow">DEV-08 · 灰盒原型</p>
      <h2>{run.finished ? run.economy.outcome==='bankrupt'?'經營失敗｜破產':run.economy.outcome==='legacyComplete'?'七日流程測試結束':'七日財務條件達標' : copy.title}</h2>
      <p>{run.finished ? run.economy.outcome==='bankrupt'?'當局已結束。'+(run.legacyTerminal?'此為舊版破產紀錄，不重新判定。':'連續七日結算負債。')+'可返回主選單重新開始，永久資料保留。':run.economy.outcome==='legacyComplete'?'舊版流程已結束，未追溯判定勝負。':'已完成財務條件測試；戰鬥尚未實作，並非正式章節通關。' : copy.description}</p>
      {!run.finished && run.phase!=='morning' && <button className="action primary" disabled={!!run.defensePaused} onClick={onAdvance}>{copy.action}</button>}
      {run.phase!=='morning'&&<button className="action" onClick={onMenu}>返回主選單</button>}
      <p className="muted small">每次成功切換立即存檔。重新整理後選擇繼續遊戲即可。</p>
    </section>
  </div>;
  const deployment=run.phase==='dusk'&&!run.finished?<DefensePanel key={run.day+'-dusk-deployment'} run={run} onDefense={onDefense} onPause={onPauseDefense} onEnhancementOpen={props.onEnhancementOpen} onConstruct={onConstruct} buildNotice={buildNotice} onAdvance={onAdvance} onMenu={onMenu}/>:legacyDeployment;
  if(run.phase==='dusk'&&!run.finished&&(run.deploymentPending||duskHandoff))return <DuskSession key={run.day} {...props} layout={lastStoreLayout.current?.day===run.day?lastStoreLayout.current.layout:undefined} deployment={deployment} onConfirm={()=>{setDuskHandoff(true);onAdvance();}} onComplete={()=>setDuskHandoff(false)}/>;
  return deployment;
}
