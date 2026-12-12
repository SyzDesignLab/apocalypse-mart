import { reaction, cashPenalty, budgetDiscount, totals,type TradingDay } from '../../../domain/checkout';
export function TradingSummary({trading}:{trading:TradingDay}){
  const t=totals(trading);
  return <section className="panel" aria-label="今日營業紀錄">
    <h2>今日營業紀錄</h2>
    <p>已處理 {trading.index} / {trading.orderIds.length} 位｜成交 {t.transactions} 筆</p>
    <p data-testid="daily-revenue">營業收入 ${t.revenue}（含小費 ${t.tip}）</p><p>商品成本 ${t.cost}｜毛利 ${t.revenue-t.cost}</p><p data-testid="daily-penalty">錯誤交易罰款 ${t.penalty}｜扣除罰款後損益 ${t.revenue-t.cost-t.penalty}</p>
    {trading.closed&&trading.index<trading.orderIds.length&&<p>提前打烊，放棄 {trading.orderIds.length-trading.index} 位顧客。</p>}
    {trading.receipts.length>0&&<ul>{trading.receipts.map(r=><li key={r.orderIndex}>顧客 {r.orderIndex+1}：{r.rating} · ${r.subtotal+r.tip}{budgetDiscount(r,trading)>0&&<span>｜超預算少收 ${budgetDiscount(r,trading)}</span>}{reaction(r)&&<p className="angry" data-testid="angry-dialogue">顧客（生氣）：{reaction(r)}{cashPenalty(r)>0&&<span>｜罰款 −${cashPenalty(r)}</span>}</p>}</li>)}</ul>}
  </section>;
}
