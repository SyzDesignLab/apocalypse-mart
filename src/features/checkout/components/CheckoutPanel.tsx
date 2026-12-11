import { gameConfig } from '../../../config/game';
import { useState } from 'react';
import { categories, products, productById } from '../../../data/products';
import { available,currentOrder,evaluateCart,hint,quantityInCart,subtotal,type SaleMode } from '../../../domain/checkout';
import type { Run } from '../../../domain/session';
import './checkout.css';
type Props={run:Run;notice:string;onScan:(id:string,add:boolean)=>void;onCheckout:(mode:SaleMode,index:number)=>void};
export function CheckoutPanel({run,notice,onScan,onCheckout}:Props){
  const [showHint,setShowHint]=useState(false);
  const order=currentOrder(run.trading);
  if(!order)return null;
  const trading=run.trading;
  const evaluation=evaluateCart(trading);
  const latest=trading.receipts.at(-1);
  return <section className="panel checkout-panel" aria-label="白天櫃台">
    <div className="customer-scene"><div className="customer-avatar" aria-hidden="true">●</div><div><p className="eyebrow">顧客 {trading.index+1} / {trading.orderIds.length}</p><h2>倖存者的訂單</h2><p data-testid="order-dialogue">{order.dialogue}</p><p>預算 ${order.budget}</p></div></div>
    <button className="action" onClick={()=>setShowHint(v=>!v)} aria-expanded={showHint}>免費提示</button>
    {showHint&&<p className="hint">{hint(trading)}</p>}
    <div className="scan-zone" data-testid="scan-drop" onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';}} onDrop={e=>{e.preventDefault();onScan(e.dataTransfer.getData('application/x-apocalypse-product'),true);}}>收銀台掃描區｜拖曳商品至此</div>
    <div className="shelf-wall" aria-label="分類貨架">
      {categories.map(category=><section className="shelf-category" key={category}><h3>{category}</h3><div className="shelf-row">{products.filter(p=>p.category===category).map(p=>{
        const left=available(run,p.id);
        return <button className={'shelf-item'+(left<=0?' empty':'')} key={p.id} type="button" data-testid={'shelf-'+p.id} aria-label={'取貨 '+p.name} disabled={left<=0||trading.cart.length>=gameConfig.checkoutCartLimit} draggable={left>0&&trading.cart.length<gameConfig.checkoutCartLimit} onDragStart={e=>{e.dataTransfer.setData('application/x-apocalypse-product',p.id);e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('text/plain',p.id);}} onClick={()=>onScan(p.id,true)}>
          <span className="stock-icon" aria-hidden="true">{left>0?'▣':'□'}</span><strong>{p.name}</strong><small>${trading.prices[p.id]} · {left>0?'剩 '+left:'空貨架'}</small>
        </button>;
      })}</div></section>)}
    </div>
    <div className="register" data-testid="register" onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';}} onDrop={e=>{e.preventDefault();onScan(e.dataTransfer.getData('application/x-apocalypse-product'),true);}}>
      <h2>收銀台</h2><p className="small muted">點擊貨架或拖曳到此處，自動掃描；成交前不扣庫存。</p>
      {trading.cart.length===0?<p>收銀台目前沒有商品</p>:<ul className="scanned-list">{[...new Set(trading.cart)].map(id=><li key={id}><span>{productById(id)?.name} × {quantityInCart(trading,id)} · ${(trading.prices[id]??0)*quantityInCart(trading,id)}</span><button className="action" aria-label={'退回 '+productById(id)?.name} onClick={()=>onScan(id,false)}>退回 1 件</button></li>)}</ul>}
      <strong data-testid="cart-total">合計 ${subtotal(trading)}</strong><p data-testid="order-evaluation">{evaluation.reason}</p>
      <button className="action primary" disabled={evaluation.mode!=='exact'} onClick={()=>onCheckout('exact',trading.index)}>確認結帳</button>
      <button className="action" disabled={evaluation.mode!=='substitute'} onClick={()=>onCheckout('substitute',trading.index)}>推薦替代商品</button>
      <button className="action" disabled={evaluation.mode!=='partial'} onClick={()=>onCheckout('partial',trading.index)}>部分成交</button>
      <button className="action" onClick={()=>onCheckout('reject',trading.index)}>拒絕訂單</button>
      <p role="status">{notice||(latest?latest.rating+'｜上筆收入 $'+(latest.subtotal+latest.tip):'等待處理訂單')}</p>
    </div>
  </section>;
}
