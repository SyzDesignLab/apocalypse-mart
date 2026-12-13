import {activeEvent,demandForecast} from '../../../domain/market';
import {eventById} from '../../../data/marketEvents';
import type {Run} from '../../../domain/session';
import './market.css';
export function MarketPanel({run}:{run:Run}){
 const notices=run.market?.notices??[];
 const active=activeEvent(notices,run.day);
 const today=notices.find(n=>n.announcedDay===run.day);
 const announcement=today?eventById(today.eventId):undefined;
 const forecast=demandForecast(run.trading.orderIds);
 return <section className="panel market-panel" aria-label="市場消息">
  <h2>市場消息</h2>
  <p data-testid="market-active">今日市場：{active?active.title:'無主要事件'}</p>
  {active&&<p className="small">影響類別：{active.category}｜進價 {active.costPercent}%｜售價 {active.salePercent}%｜供應 {active.stockPercent}%（相對平常）</p>}
  {today&&announcement?<div className="market-news" data-testid="market-announcement"><strong>第 {today.effectiveDay} 日生效｜{announcement.title}</strong><p>{announcement.message}</p></div>:<p className="small muted">{run.market?'今日無新公告。':'舊存檔保留當日價格，次日開始接收市場消息。'}</p>}
  <h3>今日營業預測</h3><p data-testid="customer-forecast">預計顧客 {forecast.customers} 位</p><p data-testid="category-forecast">熱門類別：{forecast.popular.join('、')||'暫無'}</p>
  <p className="small muted">僅提供類別趨勢，不公開完整訂單；實際來客依已生成的當日訂單，提前打烊除外。</p>
  {notices.length>0&&<details><summary>市場消息紀錄（{notices.length} 則）</summary>{notices.map(n=><div key={n.announcedDay} className="market-news"><strong>第 {n.announcedDay} 日公告 → 第 {n.effectiveDay} 日生效</strong><p>{eventById(n.eventId)?.title}｜{n.effectiveDay<run.day?'已結束':n.effectiveDay===run.day?'生效中':'待生效'}</p></div>)}</details>}
 </section>;
}
