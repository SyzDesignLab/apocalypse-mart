import {budgetDiscount,cashPenalty,customerResponse} from '../../../domain/checkout';
import {inventoryCapacity} from '../../../domain/inventory';
import type {Run} from '../../../domain/session';
export function CustomerFeedback({run,onNext}:{run:Run;onNext:()=>void}){
 const receipt=run.trading.receipts.at(-1);if(!receipt)return null;
 const angry=receipt.rating==='不滿意';
 const discount=budgetDiscount(receipt,run.trading);
 return <section className="checkout-panel" aria-label="顧客結帳反應">
  <div className="customer-scene"><div className="speech"><p>倖存者 · 顧客 {receipt.orderIndex+1} / {run.trading.orderIds.length}</p><strong>{receipt.rating}</strong><p role="status" data-testid={angry?'angry-dialogue':'customer-response'} className={angry?'angry':undefined}>{customerResponse(receipt)}{cashPenalty(receipt)>0&&<span>｜罰款 −物資券 {cashPenalty(receipt)}，商品已帶走</span>}</p></div>
  <svg className="customer-portrait" viewBox="0 0 160 150" aria-hidden="true"><path d="M15 150Q18 85 80 85T145 150" fill="#77876d"/><ellipse cx="80" cy="54" rx="37" ry="43" fill="#deba97"/><path d="M44 54Q33 10 73 8Q126 4 117 52L102 27H62Z" fill="#50574c"/><circle cx="68" cy="54" r="2.5" fill="#4b4d43"/><circle cx="91" cy="54" r="2.5" fill="#4b4d43"/><path d={angry?'M73 76q7 -8 14 0':'M73 70q7 8 14 0'} stroke="#986f5a" fill="none" strokeWidth="2"/>{angry&&<path d="M59 43l13 6m16 0 13-6" stroke="#50574c" strokeWidth="3"/>}</svg></div>
  <div className="customer-feedback"><p>實收 物資券 {receipt.subtotal+receipt.tip}</p>{discount>0&&<p className="angry" data-testid="budget-discount">超出預算少收 物資券 {discount}</p>}</div>
  <div className="stock-footer"><span>剩餘庫存</span><span data-testid="warehouse-capacity">{run.inventory.items.length} / {inventoryCapacity(run.inventory)} 種</span></div>
  <button className="action primary" onClick={onNext}>{run.trading.closed?'結束營業':'下一位顧客'}</button>
 </section>;
}
