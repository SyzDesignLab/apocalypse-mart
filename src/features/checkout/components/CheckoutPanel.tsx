import {useEffect,useRef,useState,type PointerEvent,type MouseEvent} from 'react';
import {createPortal} from 'react-dom';
import {gameConfig} from '../../../config/game';
import {categories,products,type Category} from '../../../data/products';
import {available,checkoutName,currentOrder,hint,subtotal,directMode,canOfferPartial,canOfferSubstitute,canFulfillOrder,budgetDiscount,cashPenalty,customerResponse,readyToDeliver,type SaleMode} from '../../../domain/checkout';
import {bagsOf,paperBagId} from '../../../domain/bags';
import {inventoryCapacity} from '../../../domain/inventory';
import type {Run} from '../../../domain/session';
import {ProductIcon} from './ProductIcon';
import './checkout.css';
type Props={run:Run;notice:string;onScan:(id:string,add:boolean,position?:number)=>void;onPack:(index:number)=>void;onCheckout:(mode:SaleMode,index:number)=>void;onAcknowledge:()=>void};
type Drag={pointerId:number;id:string;source:'shelf'|'counter';index?:number;x:number;y:number;moved:boolean};
type Ghost={id:string;x:number;y:number};
export function CheckoutPanel({run,notice,onScan,onPack,onCheckout,onAcknowledge}:Props){
 const [showHint,setShowHint]=useState(false);
 const [category,setCategory]=useState<Category|'全部'>('全部');
 const [accepted,setAccepted]=useState<{signature:string;mode:'partial'|'substitute'}|null>(null);
 const [message,setMessage]=useState('');
 const [ghost,setGhost]=useState<Ghost|null>(null);
 const drag=useRef<Drag|null>(null),suppress=useRef(false);
 const trading=run.trading,pending=!!run.feedbackPending,receipt=pending?trading.receipts.at(-1):undefined;
 const [leaving,setLeaving]=useState(false);
 const acknowledge=useRef(onAcknowledge);acknowledge.current=onAcknowledge;
 useEffect(()=>{if(!pending){setLeaving(false);return;}const start=window.setTimeout(()=>setLeaving(true),2200);return()=>clearTimeout(start);},[pending,trading.index]);
 // Give the outgoing animation its own interval after React has rendered it, even on a busy device.
 useEffect(()=>{if(!pending||!leaving)return;const end=window.setTimeout(()=>acknowledge.current(),600);return()=>clearTimeout(end);},[pending,leaving]);
 const order=currentOrder(trading);
 if(!order&&!receipt)return null;
 const signature=JSON.stringify(trading.cart),missing=!pending&&!canFulfillOrder(run),partial=missing&&canOfferPartial(trading),substitute=missing&&canOfferSubstitute(run),agreed=accepted?.signature===signature&&(accepted.mode==='partial'?partial:substitute)?accepted.mode:null;
 const bag=trading.cart.includes(paperBagId),packed=trading.packed??[];
 const visible=products.filter(p=>category==='全部'||p.category===category);
 const tabs=['全部',...categories] as const;
 function scan(id:string,add:boolean,index?:number){if(pending)return;setAccepted(null);setMessage('');onScan(id,add,index);}
 function down(e:PointerEvent<HTMLButtonElement>,id:string,source:Drag['source'],index?:number){
  suppress.current=false;if(pending||!e.isPrimary||e.button!==0)return;
  drag.current={pointerId:e.pointerId,id,source,index,x:e.clientX,y:e.clientY,moved:false};
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 function move(e:PointerEvent<HTMLButtonElement>){const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8)d.moved=true;if(d.moved)setGhost({id:d.id,x:e.clientX,y:e.clientY});}
 function cancel(e:PointerEvent<HTMLButtonElement>){if(drag.current?.pointerId!==e.pointerId)return;suppress.current=drag.current.moved;drag.current=null;setGhost(null);}
 function click(e:MouseEvent<HTMLButtonElement>,action:()=>void){if(suppress.current&&e.detail!==0){suppress.current=false;return;}action();}
 function up(e:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
  const moved=d.moved||Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8;drag.current=null;setGhost(null);suppress.current=moved;
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  if(!moved)return;
  const target=document.elementFromPoint(e.clientX,e.clientY);
  if(d.source==='shelf'&&target?.closest('[data-testid="scan-drop"]')){scan(d.id,true);return;}
  if(d.source!=='counter')return;
  if(d.id!==paperBagId&&d.index!==undefined&&target?.closest('[data-testid="bag-drop"]')){
   if(!packed.includes(d.index)){onPack(d.index);setMessage('已將商品裝進紙袋');}return;
  }
  if(!target?.closest('[data-testid="customer-scene"]'))return;
  if(bag&&d.id!==paperBagId){setMessage('請將商品裝入紙袋，再把紙袋交給顧客');return;}
  if(!readyToDeliver(trading)){setMessage('請先將所有商品裝進紙袋');return;}
  onCheckout(agreed??directMode(trading),trading.index);
 }
 const pointer=(id:string,source:Drag['source'],i?:number)=>({onPointerDown:(e:PointerEvent<HTMLButtonElement>)=>down(e,id,source,i),onPointerMove:move,onPointerUp:up,onPointerCancel:cancel,onLostPointerCapture:cancel});
 return <section className="checkout-panel" aria-label="白天櫃台">
  <div className="customer-scene" data-testid="customer-scene">
   <div className="dialogue-stack"><div className="speech"><div className="customer-caption"><span>倖存者 · 顧客 {(receipt?.orderIndex??trading.index)+1} / {trading.orderIds.length}</span>{!pending&&<button className="hint-button" onClick={()=>setShowHint(v=>!v)} aria-expanded={showHint}>免費提示</button>}</div>
    {receipt?<><strong>{receipt.rating}</strong><p data-testid={receipt.rating==='不滿意'?'angry-dialogue':'customer-response'} className={receipt.rating==='不滿意'?'angry':undefined}>{customerResponse(receipt)}{cashPenalty(receipt)>0&&<span>｜罰款 −物資券 {cashPenalty(receipt)}，商品已帶走</span>}</p></>:<><p data-testid="order-dialogue">「{order?.dialogue}」</p><small>預算 物資券 {order?.budget}</small>{showHint&&<p className="hint">{hint(trading)}</p>}</>}
   </div>
   {missing&&<div className="dialogue-replies">{substitute&&<button type="button" className="action" data-testid="substitute-reply" disabled={agreed==='substitute'} onClick={()=>{setAccepted({signature,mode:'substitute'});setMessage('顧客：「好呀，這個也可以，謝謝。」');}}>「這個也可以嗎？」</button>}{partial&&<button type="button" className="action" data-testid="partial-reply" disabled={agreed==='partial'} onClick={()=>{setAccepted({signature,mode:'partial'});setMessage('顧客：「好，那就先給我這些吧。」');}}>「先給您這些，好嗎？」</button>}<button type="button" className="action" data-testid="reject-reply" onClick={()=>onCheckout('reject',trading.index)}>「真抱歉，今天缺貨了。」</button></div>}
   </div>
   <svg className={'customer-portrait'+(leaving?' customer-leaving':'')} viewBox="0 0 160 150" aria-hidden="true"><path d="M15 150Q18 85 80 85T145 150" fill="#77876d"/><ellipse cx="80" cy="54" rx="37" ry="43" fill="#deba97"/><path d="M44 54Q33 10 73 8Q126 4 117 52L102 27H62Z" fill="#50574c"/><circle cx="68" cy="54" r="2.5" fill="#4b4d43"/><circle cx="91" cy="54" r="2.5" fill="#4b4d43"/><path d="M74 72q6 3 12 0" stroke="#986f5a" fill="none" strokeWidth="2"/></svg>
  </div>
  <div className="register" data-testid="register">
   <div className="scan-zone" data-testid="scan-drop" aria-label="收銀台掃描區">
    {trading.cart.length===0?<span className="scan-placeholder">點擊貨架取貨，拖曳商品交付</span>:trading.cart.map((id,i)=>id===paperBagId?<button type="button" data-testid="bag-drop" key={id} className="cart-item bag-on-counter" aria-label="退回 紙袋" {...pointer(id,'counter',i)} onClick={e=>click(e,()=>scan(id,false,i))}><ProductIcon id={id}/><small>紙袋 · {packed.length} 件</small><span aria-hidden="true">×</span></button>:<button type="button" data-testid={'counter-item-'+i} key={id+'-'+i} className={'cart-item'+(packed.includes(i)?' packed-item':'')} aria-label={packed.includes(i)?'取出 '+checkoutName(id):'退回 '+checkoutName(id)} {...pointer(id,'counter',i)} onClick={e=>click(e,()=>packed.includes(i)?onPack(i):scan(id,false,i))}><ProductIcon id={id}/><small>{checkoutName(id)}{packed.includes(i)?'・袋內':''}</small><span aria-hidden="true">×</span></button>)}
   </div>
   <div className="register-display"><strong data-testid="cart-total">合計 物資券 {subtotal(trading)}</strong><button type="button" className="checkout-button paper-bag-button" aria-label="放置紙袋" disabled={pending||bag||bagsOf(run).quantity<1||trading.cart.length>=gameConfig.checkoutCartLimit} onClick={()=>scan(paperBagId,true)}><ProductIcon id={paperBagId}/><small>紙袋 {bagsOf(run).quantity-(bag?1:0)} 個</small></button></div>
  </div>
  <div className="customer-feedback" role="status">{receipt?<>實收 物資券 {receipt.subtotal+receipt.tip}{budgetDiscount(receipt,trading)>0&&<span className="angry" data-testid="budget-discount">｜超出預算少收 物資券 {budgetDiscount(receipt,trading)}</span>}</>:message||notice||'點擊貨架取貨，拖商品給顧客；需要紙袋時先裝袋，再拖紙袋交付。'}</div>
  <div className="category-tabs" data-testid="category-tabs" aria-label="商品分類">{tabs.map(c=><button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c==='生活用品'?'用品':c}</button>)}</div>
  <div className="shelf-wall" data-testid="shelf-wall" aria-label="分類貨架">{visible.map(p=>{
    const left=available(run,p.id);const disabled=pending||left<=0||trading.cart.length>=gameConfig.checkoutCartLimit;
    return <button className={'shelf-item'+(left<=0?' empty':'')} key={p.id} type="button" data-testid={'shelf-'+p.id} aria-label={'取貨 '+p.name} disabled={disabled} {...pointer(p.id,'shelf')} onClick={e=>click(e,()=>scan(p.id,true))}>
      <span className="shelf-icons" aria-hidden="true">{left>0?Array.from({length:Math.min(3,left)},(_,i)=><ProductIcon id={p.id} key={i}/>):<span className="empty-slot">空貨架</span>}</span><span className="shelf-label">{p.name} 物資券 {trading.prices[p.id]}｜{left} 件</span>
    </button>;
  })}</div>
  <div className="stock-footer"><span>{category==='全部'?'全部貨架':category+'貨架'}｜剩餘庫存 {run.inventory.items.reduce((n,i)=>n+i.quantity,0)-trading.cart.filter(id=>id!=='hot-noodles'&&id!==paperBagId).length} 件</span><span data-testid="warehouse-capacity">{run.inventory.items.length} / {inventoryCapacity(run.inventory)} 種</span></div>
  {ghost&&createPortal(<div className="checkout-ghost" data-testid="checkout-ghost" aria-hidden="true" style={{left:ghost.x,top:ghost.y}}><ProductIcon id={ghost.id}/><small>{checkoutName(ghost.id)}</small></div>,document.body)}
 </section>;
}
