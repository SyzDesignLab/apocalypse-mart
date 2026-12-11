import {useState,type DragEvent} from 'react';
import {gameConfig} from '../../../config/game';
import {categories,products,productById,type Category} from '../../../data/products';
import {available,currentOrder,evaluateCart,hint,subtotal,directMode,reaction,cashPenalty,type SaleMode} from '../../../domain/checkout';
import {capacity} from '../../../domain/inventory';
import type {Run} from '../../../domain/session';
import {ProductIcon} from './ProductIcon';
import './checkout.css';
type Props={run:Run;notice:string;onScan:(id:string,add:boolean)=>void;onCheckout:(mode:SaleMode,index:number)=>void};
export function CheckoutPanel({run,notice,onScan,onCheckout}:Props){
 const [showHint,setShowHint]=useState(false);
 const [category,setCategory]=useState<Category|'全部'>('全部');
 const trading=run.trading;const order=currentOrder(trading);if(!order)return null;
 const evaluation=evaluateCart(trading);const latest=trading.receipts.at(-1);
 const angry=latest?reaction(latest):'';
 const visible=products.filter(p=>category==='全部'||p.category===category);
 const tabs=['全部',...categories] as const;
 const drop=(e:DragEvent)=>{e.preventDefault();onScan(e.dataTransfer.getData('application/x-apocalypse-product'),true);};
 const dragOver=(e:DragEvent)=>{e.preventDefault();e.dataTransfer.dropEffect='copy';};
 return <section className="checkout-panel" aria-label="白天櫃台">
  <div className="customer-scene" data-testid="customer-scene">
   <div className="speech"><div className="customer-caption"><span>倖存者 · 顧客 {trading.index+1} / {trading.orderIds.length}</span><button className="hint-button" onClick={()=>setShowHint(v=>!v)} aria-expanded={showHint}>免費提示</button></div>
    <p data-testid="order-dialogue">「{order.dialogue}」</p><small>預算 ${order.budget}</small>{showHint&&<p className="hint">{hint(trading)}</p>}
   </div>
   <svg className="customer-portrait" viewBox="0 0 160 150" aria-hidden="true"><path d="M15 150Q18 85 80 85T145 150" fill="#77876d"/><ellipse cx="80" cy="54" rx="37" ry="43" fill="#deba97"/><path d="M44 54Q33 10 73 8Q126 4 117 52L102 27H62Z" fill="#50574c"/><circle cx="68" cy="54" r="2.5" fill="#4b4d43"/><circle cx="91" cy="54" r="2.5" fill="#4b4d43"/><path d="M74 72q6 3 12 0" stroke="#986f5a" fill="none" strokeWidth="2"/></svg>
  </div>
  <div className="register" data-testid="register">
   <div className="scan-zone" data-testid="scan-drop" onDragOver={dragOver} onDrop={drop} aria-label="收銀台掃描區">
    {trading.cart.length===0?<span className="scan-placeholder">點擊貨架或拖曳商品至此</span>:trading.cart.map((id,i)=><button className="cart-item" key={id+'-'+i} aria-label={'退回 '+productById(id)?.name} onClick={()=>onScan(id,false)}><ProductIcon id={id}/><small>{productById(id)?.name}</small><span aria-hidden="true">×</span></button>)}
   </div>
   <div className="register-display"><strong data-testid="cart-total">合計 ${subtotal(trading)}</strong><button className="checkout-button" disabled={!trading.cart.length} onClick={()=>onCheckout(directMode(trading),trading.index)}>確認結帳</button></div>
  </div>
  <div className="customer-feedback" role="status">{angry?<span className="angry" data-testid="angry-dialogue">上一位顧客（生氣）：{angry}{latest&&cashPenalty(latest)>0&&<span>｜罰款 −${cashPenalty(latest)}，商品已帶走</span>}</span>:notice||(latest?latest.rating+'｜上筆收入 $'+(latest.subtotal+latest.tip):'點擊商品取貨，點擊收銀台商品退回。')}</div>
  <div className="category-tabs" data-testid="category-tabs" aria-label="商品分類">{tabs.map(c=><button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c==='生活用品'?'用品':c}</button>)}</div>
  <div className="shelf-wall" data-testid="shelf-wall" aria-label="分類貨架">{visible.map(p=>{
    const left=available(run,p.id);const disabled=left<=0||trading.cart.length>=gameConfig.checkoutCartLimit;
    return <button className={'shelf-item'+(left<=0?' empty':'')} key={p.id} type="button" data-testid={'shelf-'+p.id} aria-label={'取貨 '+p.name} disabled={disabled} draggable={!disabled} onDragStart={e=>{e.dataTransfer.setData('application/x-apocalypse-product',p.id);e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('text/plain',p.id);}} onClick={()=>onScan(p.id,true)}>
      <span className="shelf-icons" aria-hidden="true">{left>0?Array.from({length:Math.min(3,left)},(_,i)=><ProductIcon id={p.id} key={i}/>):<span className="empty-slot">空貨架</span>}</span><span className="shelf-label">{p.name} ${trading.prices[p.id]}｜{left} 件</span>
    </button>;
  })}</div>
  <div className="stock-footer"><span>{category==='全部'?'全部貨架':category+'貨架'}｜剩餘庫存 {run.inventory.items.reduce((n,i)=>n+i.quantity,0)-trading.cart.length} 件</span><span data-testid="warehouse-capacity">{run.inventory.items.length} / {capacity(run.inventory.level)} 種</span></div>
  <div className="checkout-options"><button className="action" disabled={evaluation.mode!=='substitute'} onClick={()=>onCheckout('substitute',trading.index)}>推薦替代商品</button><button className="action" disabled={evaluation.mode!=='partial'} onClick={()=>onCheckout('partial',trading.index)}>部分成交</button><button className="action" onClick={()=>onCheckout('reject',trading.index)}>拒絕訂單</button></div>
 </section>;
}
