import { GameHeader } from '../../../components/layout/GameHeader';
import { PhaseTimeline } from '../../../components/layout/PhaseTimeline';
import { StoreGreybox } from '../../store/components/StoreGreybox';
import { ProcurementPanel } from '../../procurement/components/ProcurementPanel';
import { InventoryPanel } from '../../inventory/components/InventoryPanel';
import {CustomerFeedback} from '../../checkout/components/CustomerFeedback';
import { CheckoutPanel } from '../../checkout/components/CheckoutPanel';
import { TradingSummary } from '../../checkout/components/TradingSummary';
import type { SaleMode } from '../../../domain/checkout';
import { gameConfig } from '../../../config/game';
import { PHASES, type Run, type Phase } from '../../../domain/session';
const phaseCopy: Record<Phase, { title: string; description: string; action: string }> = {
  morning: { title: '清晨｜準備營業', description: '完成採購後可開始營業；市場消息與顧客預測留後續批次。', action: '開始營業' },
  day: { title: '白天｜便利商店營業', description: '處理顧客訂單推進時間，不設現實倒數。', action: '提前打烊' },
  dusk: { title: '黃昏｜防禦準備', description: '今日營業紀錄已保存；建設及正式財務判定留後續批次。', action: '測試：進入夜晚' },
  night: { title: '夜晚｜守護商店', description: '尚未實作塔防；本按鈕只模擬階段結束，不代表戰鬥勝利。', action: '測試：結束夜晚' },
  midnight: { title: '深夜｜每日結算', description: '目前尚無正式負債或勝負判定，確認後才推進日期。', action: '確認，進入下一天' },
};
type Props = { run: Run; onAdvance: () => void; onMenu: () => void; notice: string; onBuy: (id: string, quantity: number) => string[]; onConfirmPurchase:()=>string[]; onScan:(id:string,add:boolean)=>void; onCheckout:(mode:SaleMode,index:number)=>void; onAcknowledge:()=>void };
export function SessionScreen({ run, onAdvance, onMenu, notice, onBuy, onConfirmPurchase, onScan, onCheckout, onAcknowledge }: Props) {
  const copy = phaseCopy[run.phase];
  if(run.feedbackPending)return <>
    <div className="day-hud"><GameHeader day={run.day} chapterDays={gameConfig.chapterDays} money={run.money} currency={gameConfig.currency}/><PhaseTimeline phases={gameConfig.phases} activeIndex={PHASES.indexOf('day')}/></div>
    <CustomerFeedback run={run} onNext={onAcknowledge}/>
    <button className="action" onClick={onMenu}>返回主選單</button>
  </>;
  if(run.phase==='day'&&!run.finished)return <>
    <div className="day-hud"><GameHeader day={run.day} chapterDays={gameConfig.chapterDays} money={run.money} currency={gameConfig.currency}/><PhaseTimeline phases={gameConfig.phases} activeIndex={PHASES.indexOf(run.phase)}/></div>
    <CheckoutPanel key={run.trading.index} run={run} notice={notice} onScan={onScan} onCheckout={onCheckout}/>
    <div className="day-controls"><button className="action" onClick={onAdvance}>提前打烊</button><button className="action" onClick={onMenu}>返回主選單</button></div>
  </>;
  return <>
    <GameHeader day={run.day} chapterDays={gameConfig.chapterDays} money={run.money} currency={gameConfig.currency} />
    <PhaseTimeline phases={gameConfig.phases} activeIndex={PHASES.indexOf(run.phase)} />
    {run.phase !== 'morning' && <StoreGreybox /> }
    {run.phase!=='morning'&&run.phase!=='day'&&!run.finished&&<TradingSummary trading={run.trading} />}
    {run.phase === 'morning' && !run.finished && <ProcurementPanel run={run} notice={notice} onBuy={onBuy} onConfirmPurchase={onConfirmPurchase} />}
    <InventoryPanel inventory={run.inventory} />
    <section className="panel session-panel"><p className="eyebrow">DEV-03.2 · 灰盒原型</p>
      <h2>{run.finished ? '七日流程測試結束' : copy.title}</h2>
      <p>{run.finished ? '已到達第七日結算上限，尚未判定遊戲通關或失敗。' : copy.description}</p>
      {!run.finished && <button className="action primary" onClick={onAdvance}>{run.phase === 'midnight' && run.day === gameConfig.chapterDays ? '確認，結束流程測試' : copy.action}</button>}
      <button className="action" onClick={onMenu}>返回主選單</button>
      <p className="muted small">每次成功切換立即存檔。重新整理後選擇繼續遊戲即可。</p>
    </section>
  </>;
}
