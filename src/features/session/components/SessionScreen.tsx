import {DefensePanel} from '../../defense/components/DefensePanel';
import type {DefenseAction} from '../../../domain/defense';
import {ConstructionPanel} from '../../store/components/ConstructionPanel';
import type {BuildAction} from '../../../domain/construction';
import {ProcessingPanel,type ProcessingAction} from '../../processing/components/ProcessingPanel';
import {MarketRadio} from '../../market/components/MarketPanel';
import {EconomyPanel,DebtStatus,EconomyHistory} from '../../economy/components/EconomyPanel';
import { GameHeader } from '../../../components/layout/GameHeader';
import { StoreGreybox } from '../../store/components/StoreGreybox';
import { ProcurementPanel } from '../../procurement/components/ProcurementPanel';
import { InventoryPanel } from '../../inventory/components/InventoryPanel';
import {DaySettings} from '../../checkout/components/DaySettings';
import { CheckoutPanel } from '../../checkout/components/CheckoutPanel';
import { TradingSummary } from '../../checkout/components/TradingSummary';
import type { SaleMode } from '../../../domain/checkout';
import { gameConfig } from '../../../config/game';
import { type Run, type Phase } from '../../../domain/session';
const phaseCopy: Record<Phase, { title: string; description: string; action: string }> = {
  morning: { title: '清晨｜準備營業', description: '查看市場消息與顧客預測，完成採購後可開始營業。', action: '開始營業' },
  day: { title: '白天｜便利商店營業', description: '處理顧客訂單推進時間，不設現實倒數。', action: '提前打烊' },
  dusk: { title: '黃昏｜防禦準備', description: '今日營業紀錄已保存；可建設及維修，戰鬥仍待後續批次。', action: '測試：進入夜晚' },
  night: { title: '夜晚｜守護商店', description: '尚未實作塔防；本按鈕只模擬階段結束，不代表戰鬥勝利。', action: '測試：結束夜晚' },
  midnight: { title: '深夜｜每日結算', description: '確認每日結算後保存財務紀錄並判定負債或進入下一天。', action: '開啟新的一天' },
};
type Props = { run: Run; onAdvance: () => void; onMenu: () => void; notice: string; buildNotice:string; onBuy: (id: string, quantity: number) => string[]; onConfirmPurchase:()=>string[]; onScan:(id:string,add:boolean,position?:number)=>void;onPack:(index:number)=>void;onPackShelf:(id:string)=>void;onDeliver:(source:'shelf'|'counter',id:string,index:number,agreed?:SaleMode|null)=>void;onBuyBags:()=>void; onCheckout:(mode:SaleMode,index:number)=>void; onAcknowledge:()=>void; onProcess:(a:ProcessingAction)=>void;onConstruct:(a:BuildAction)=>void;onDefense:(a:DefenseAction)=>{ok:boolean;reason:string};onPauseDefense:()=>void };
export function SessionScreen({ run, onAdvance, onMenu, notice, buildNotice, onBuy, onConfirmPurchase, onScan, onPack, onPackShelf, onDeliver, onCheckout, onAcknowledge, onProcess, onConstruct,onDefense,onPauseDefense }: Props) {
  const copy = phaseCopy[run.phase];
  if(run.radioPending)return <MarketRadio run={run} onContinue={onAdvance} onMenu={onMenu}/>;
  if((run.phase==='day'||run.feedbackPending)&&!run.finished)return <div className="day-screen" data-testid="day-screen">
    <div className="day-hud"><GameHeader day={run.day} money={run.money} currency={gameConfig.currency}/></div>
    <DaySettings pending={!!run.feedbackPending} onAdvance={onAdvance} onMenu={onMenu}/>
    <CheckoutPanel key={run.trading.index-(run.feedbackPending?1:0)} run={run} notice={notice} onScan={onScan} onPack={onPack} onPackShelf={onPackShelf} onDeliver={onDeliver} onCheckout={onCheckout} onAcknowledge={onAcknowledge}/>
    <ProcessingPanel run={run} notice={notice} onProcess={onProcess}/>
  </div>;
  if(run.phase==='morning'&&!run.finished)return <div className="morning-screen" data-testid="morning-screen"><ProcurementPanel run={run} notice={notice} onBuy={onBuy} onConfirmPurchase={onConfirmPurchase} onAdvance={onAdvance} onMenu={onMenu} settingsContent={<><ConstructionPanel run={run} notice={buildNotice} onConstruct={onConstruct}/><DefensePanel key={run.day+'-morning'} run={run} onDefense={onDefense} onPause={onPauseDefense}/><InventoryPanel inventory={run.inventory}/>{run.economy.history.length>0&&<section className="panel finance-panel"><EconomyHistory run={run}/></section>}</>}/></div>;
  if(run.deploymentPending&&!run.finished)return <><GameHeader day={run.day} money={run.money} currency={gameConfig.currency}/><h2>今日營業總結</h2><TradingSummary trading={run.trading}/><EconomyPanel run={run}/><DebtStatus run={run}/><button className="action primary" onClick={onAdvance}>開始戰鬥部署</button><button className="action" onClick={onMenu}>返回主選單</button></>;
  if(run.phase==='midnight'&&!run.finished)return <><GameHeader day={run.day} money={run.money} currency={gameConfig.currency}/><section className="panel"><h2>夜間戰鬥總結</h2><p>戰鬥系統尚未接入；本次僅進行每日結算。</p><DebtStatus run={run}/></section><EconomyPanel run={run}/><button className="action primary" onClick={onAdvance}>開啟新的一天</button><button className="action" onClick={onMenu}>返回主選單</button></>;
  return <>
    {run.phase!=='morning'&&<GameHeader day={run.day} money={run.money} currency={gameConfig.currency} /> }
    
    {run.finished&&<DebtStatus run={run}/>}
    {run.phase !== 'morning' && <StoreGreybox level={run.inventory.level}/> }
    {run.phase!=='morning'&&run.phase!=='day'&&!run.finished&&<TradingSummary trading={run.trading} />}
    <ConstructionPanel run={run} notice={buildNotice} onConstruct={onConstruct}/>
    {!run.finished&&(run.phase==='morning'||run.phase==='dusk'||run.phase==='night')&&<DefensePanel key={run.day+'-'+run.phase} run={run} onDefense={onDefense} onPause={onPauseDefense}/>}
    <InventoryPanel inventory={run.inventory} />
    {run.phase==='morning'&&run.economy.history.length>0&&<section className="panel finance-panel"><EconomyHistory run={run}/></section>}
    {(run.phase==='dusk'||run.phase==='midnight')&&<EconomyPanel run={run}/>}
    <section className="panel session-panel"><p className="eyebrow">DEV-08 · 灰盒原型</p>
      <h2>{run.finished ? run.economy.outcome==='bankrupt'?'經營失敗｜破產':run.economy.outcome==='legacyComplete'?'七日流程測試結束':'七日財務條件達標' : copy.title}</h2>
      <p>{run.finished ? run.economy.outcome==='bankrupt'?'當局已結束。'+(run.legacyTerminal?'此為舊版破產紀錄，不重新判定。':'連續七日結算負債。')+'可返回主選單重新開始，永久資料保留。':run.economy.outcome==='legacyComplete'?'舊版流程已結束，未追溯判定勝負。':'已完成財務條件測試；戰鬥尚未實作，並非正式章節通關。' : copy.description}</p>
      {!run.finished && run.phase!=='morning' && <button className="action primary" disabled={!!run.defensePaused} onClick={onAdvance}>{copy.action}</button>}
      {run.phase!=='morning'&&<button className="action" onClick={onMenu}>返回主選單</button>}
      <p className="muted small">每次成功切換立即存檔。重新整理後選擇繼續遊戲即可。</p>
    </section>
  </>;
}
