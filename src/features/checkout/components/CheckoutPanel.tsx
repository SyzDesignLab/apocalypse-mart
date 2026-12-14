import {Voucher} from '../../../components/layout/Voucher';
import {useEffect,useRef,useState,type PointerEvent,type MouseEvent} from 'react';
import {createPortal} from 'react-dom';
import {gameConfig} from '../../../config/game';
import {categories,products,type Category} from '../../../data/products';
import {available,checkoutName,currentOrder,hint,subtotal,canOfferPartial,canOfferSubstitute,canFulfillOrder,budgetDiscount,cashPenalty,customerResponse,negotiationAccepted,partialReply,type SaleMode} from '../../../domain/checkout';
import {bagsOf,paperBagId} from '../../../domain/bags';
import {inventoryCapacity} from '../../../domain/inventory';
import type {Run} from '../../../domain/session';
import {ProductIcon} from './ProductIcon';
import './checkout.css';
type Props={run:Run;notice:string;onScan:(id:string,add:boolean,position?:number)=>void;onPack:(index:number)=>void;onDeliver:(source:'shelf'|'counter',id:string,index:number,agreed?:SaleMode|null)=>void;onCheckout:(mode:SaleMode,index:number)=>void;onAcknowledge:()=>void};
type GhostItem={id:string;index:number;left:number;top:number;width:number;height:number};
type Drag={pointerId:number;id:string;source:'shelf'|'counter';index?:number;x:number;y:number;moved:boolean;items:GhostItem[]};
type Ghost={items:GhostItem[];x:number;y:number;mode:'pack'|'group';index?:number};
export function CheckoutPanel({run,notice,onScan,onPack,onDeliver,onCheckout,onAcknowledge}:Props){
 const [showHint,setShowHint]=useState(false);
 const [category,setCategory]=useState<Category|'全部'>('全部');
 const [accepted,setAccepted]=useState<{signature:string;mode:'partial'|'substitute'}|null>(null);
 const [message,setMessage]=useState('');
 const bagScroll=useRef<{id:number;x:number;left:number;moved:boolean}|null>(null);
 const [bagOpen,setBagOpen]=useState(false);const [packing,setPacking]=useState<string|null>(null);
 useEffect(()=>{if(!packing)return;const timer=window.setTimeout(()=>setPacking(null),450);return()=>clearTimeout(timer);},[packing]);
 const [ghost,setGhost]=useState<Ghost|null>(null);
 const drag=useRef<Drag|null>(null),suppress=useRef(false),bagPopup=useRef<HTMLDivElement>(null);
 const trading=run.trading,pending=!!run.feedbackPending,receipt=pending?trading.receipts.at(-1):undefined;
 const [leaving,setLeaving]=useState(false);
 useEffect(()=>{if(!bagOpen)return;function outside(e:globalThis.PointerEvent){if(e.target instanceof Element&&!e.target.closest('.bag-anchor'))setBagOpen(false);}function place(){const popup=bagPopup.current;if(!popup)return;popup.style.transform='';const r=popup.getBoundingClientRect();if(r.right>window.innerWidth-5)popup.style.transform='translateX(-'+(r.right-window.innerWidth+5)+'px)';}place();window.addEventListener('resize',place);document.addEventListener('pointerdown',outside);return()=>{window.removeEventListener('resize',place);document.removeEventListener('pointerdown',outside);};},[bagOpen]);
 const acknowledge=useRef(onAcknowledge);acknowledge.current=onAcknowledge;
 useEffect(()=>{if(!pending){setLeaving(false);return;}const start=window.setTimeout(()=>setLeaving(true),1200);return()=>clearTimeout(start);},[pending,trading.index]);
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
  const items=source==='counter'?Array.from(document.querySelectorAll<HTMLElement>('.scan-zone [data-counter-index]')).flatMap(el=>{const i=Number(el.dataset.counterIndex),r=el.getBoundingClientRect(),id=trading.cart[i];return id?[{id,index:i,left:r.left-e.clientX,top:r.top-e.clientY,width:r.width,height:r.height}]:[];}):[];
  drag.current={pointerId:e.pointerId,id,source,index,x:e.clientX,y:e.clientY,moved:false,items};
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 function move(e:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
  if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8)d.moved=true;
  if(!d.moved||d.source==='shelf')return;
  const target=document.elementFromPoint(e.clientX,e.clientY);
  const packing=bag&&d.id!==paperBagId&&!!target?.closest('[data-testid="scan-drop"]');
  setGhost({items:packing?d.items.filter(i=>i.index===d.index):d.items,x:e.clientX,y:e.clientY,mode:packing?'pack':'group',index:d.index});
 }
 function cancel(e:PointerEvent<HTMLButtonElement>){if(drag.current?.pointerId!==e.pointerId)return;suppress.current=drag.current.moved;drag.current=null;setGhost(null);}
 function click(e:MouseEvent<HTMLButtonElement>,action:()=>void){if(suppress.current&&e.detail!==0){suppress.current=false;return;}action();}
 function up(e:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
  const moved=d.moved||Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8;drag.current=null;setGhost(null);suppress.current=moved;
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  if(!moved)return;
  const target=document.elementFromPoint(e.clientX,e.clientY);
  if(d.source==='shelf')return;
  if(target?.closest('[data-testid="bag-drop"]')&&d.id!==paperBagId){
   if(d.index!==undefined&&!packed.includes(d.index)){onPack(d.index);setPacking(d.id);}return;
  }
  if(!target?.closest('[data-testid="customer-scene"]'))return;
  setBagOpen(false);onDeliver('counter',d.id,trading.index,agreed);

 }
 function negotiate(mode:'partial'|'substitute'){
  if(!negotiationAccepted(run)){onCheckout('reject',trading.index);return;}
  setAccepted({signature,mode});setMessage('顧客：「好呀，這樣也可以，謝謝。」');
 }
 const pointer=(id:string,source:Drag['source'],i?:number)=>({onPointerDown:(e:PointerEvent<HTMLButtonElement>)=>down(e,id,source,i),onPointerMove:move,onPointerUp:up,onPointerCancel:cancel,onLostPointerCapture:cancel});
 return <section className="checkout-panel" aria-label="白天櫃台">
  <div className="customer-scene" data-testid="customer-scene">
   <div className="dialogue-stack"><div className="speech"><div className="customer-caption"><span>倖存者 · 顧客 {(receipt?.orderIndex??trading.index)+1} / {trading.orderIds.length}</span>{!pending&&<button className="hint-button" onClick={()=>setShowHint(v=>!v)} aria-expanded={showHint}>免費提示</button>}</div>
    {receipt?<><strong>{receipt.rating}</strong><p data-testid={receipt.rating==='不滿意'?'angry-dialogue':'customer-response'} className={receipt.rating==='不滿意'?'angry':undefined}>{customerResponse(receipt)}{cashPenalty(receipt)>0&&<span>｜罰款 <Voucher amount={-cashPenalty(receipt)}/>，商品已帶走</span>}</p>{!!receipt.compensated?.length&&<small data-testid="compensation-feedback">賠償：{receipt.compensated.map(id=>checkoutName(id)).join('、')}</small>}</>:<><p data-testid="order-dialogue">「{order?.dialogue}」</p><small>預算 <Voucher amount={order?.budget??0}/></small>{showHint&&<p className="hint">{hint(trading)}</p>}</>}
   </div>
   {missing&&<div className="dialogue-replies">{substitute&&<button type="button" className="action" data-testid="substitute-reply" disabled={agreed==='substitute'} onClick={()=>negotiate('substitute')}>「換這個行嗎？」</button>}{partial&&<button type="button" className="action" data-testid="partial-reply" disabled={agreed==='partial'} onClick={()=>negotiate('partial')}>{partialReply(run)}</button>}{<button type="button" className="action" data-testid="reject-reply" onClick={()=>onCheckout('reject',trading.index)}>「啊，剛好沒了耶！」</button>}</div>}
   </div>
   <svg className={'customer-portrait'+(leaving?' customer-leaving':'')} viewBox="0 0 160 185" aria-hidden="true"><path d="M15 185V150Q18 85 80 85T145 150V185Z" fill="#77876d"/><ellipse cx="80" cy="54" rx="37" ry="43" fill="#deba97"/><path d="M44 54Q33 10 73 8Q126 4 117 52L102 27H62Z" fill="#50574c"/><circle cx="68" cy="54" r="2.5" fill="#4b4d43"/><circle cx="91" cy="54" r="2.5" fill="#4b4d43"/><path d="M74 72q6 3 12 0" stroke="#986f5a" fill="none" strokeWidth="2"/></svg>
  </div>
  <div className="register" data-testid="register">
   <div className="scan-zone" data-drag-mode={ghost?.mode} data-testid="scan-drop" aria-label="收銀台掃描區">
    {trading.cart.length===0?<span className="scan-placeholder">點擊貨架取貨，拖曳商品交付</span>:trading.cart.map((id,i)=>packed.includes(i)?null:id===paperBagId?<div className="bag-anchor" key={id}><button type="button" data-testid="bag-drop" data-counter-index={i} key={id} className="cart-item bag-on-counter" aria-label="紙袋內容物" {...pointer(id,'counter',i)} onClick={e=>click(e,()=>setBagOpen(v=>!v))}><ProductIcon id={id}/><small>紙袋 · {packed.length} 件</small>{packing&&<span className="packing-animation" data-testid="packing-animation"><ProductIcon id={packing}/></span>}</button>{bag&&bagOpen&&<div ref={bagPopup} className="bag-contents" data-testid="bag-contents"><strong>紙袋內容物</strong><div className="bag-items" data-testid="bag-items" aria-label="袋內商品" tabIndex={0} onPointerDown={e=>{if(e.pointerType!=='mouse'||e.button!==0)return;bagScroll.current={id:e.pointerId,x:e.clientX,left:e.currentTarget.scrollLeft,moved:false};}} onPointerMove={e=>{const g=bagScroll.current;if(!g||g.id!==e.pointerId||!e.buttons)return;if(Math.abs(e.clientX-g.x)>5){g.moved=true;e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.scrollLeft=g.left+g.x-e.clientX;}}} onPointerUp={()=>{if(!bagScroll.current?.moved)bagScroll.current=null;}} onPointerCancel={()=>{bagScroll.current=null;}} onClickCapture={e=>{if(bagScroll.current?.moved){e.preventDefault();e.stopPropagation();}bagScroll.current=null;}}>{packed.map(i=><span key={i}><ProductIcon id={trading.cart[i]!}/><button className="bag-remove" aria-label={'取出 '+checkoutName(trading.cart[i]!)} onClick={()=>scan(trading.cart[i]!,false,i)}>×</button></span>)}</div><button className="action" onClick={()=>{scan(paperBagId,false);setBagOpen(false);}}>退回紙袋</button></div>}</div>:<button type="button" data-testid={'counter-item-'+i} data-counter-index={i} data-dragging={ghost?.mode==='pack'&&ghost.index===i} key={id+'-'+i} className={'cart-item'+(packed.includes(i)?' packed-item':'')} aria-label={packed.includes(i)?'取出 '+checkoutName(id):'退回 '+checkoutName(id)} {...pointer(id,'counter',i)} onClick={e=>click(e,()=>packed.includes(i)?onPack(i):scan(id,false,i))}><ProductIcon id={id}/><small>{checkoutName(id)}{packed.includes(i)?'・袋內':''}</small><span aria-hidden="true">×</span></button>)}

   </div>
   <div className="register-display"><strong data-testid="cart-total">合計 <Voucher amount={subtotal(trading)}/></strong><button type="button" className="checkout-button paper-bag-button" aria-label="放置紙袋" disabled={pending||bag||bagsOf(run).quantity<1||trading.cart.length>=gameConfig.checkoutCartLimit} {...pointer(paperBagId,'shelf')} onClick={e=>click(e,()=>{scan(paperBagId,true);setBagOpen(false);})}><ProductIcon id={paperBagId}/><small className="bag-stock-label"><Voucher amount={1}/>｜{bagsOf(run).quantity-(bag?1:0)} 個</small></button></div>
  </div>
  <div className="customer-feedback" role="status">{receipt?<>實收 <Voucher amount={receipt.subtotal+receipt.tip}/>{budgetDiscount(receipt,trading)>0&&<span className="angry" data-testid="budget-discount">｜超出預算少收 <Voucher amount={budgetDiscount(receipt,trading)}/></span>}</>:message||notice||'點擊貨架及紙袋取貨；拖任一櫃檯物品整批交付，拖單件至紙袋裝袋。'}</div>
  <div className="category-tabs" data-testid="category-tabs" aria-label="商品分類">{tabs.map(c=><button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c==='生活用品'?'用品':c}</button>)}</div>
  <div className="shelf-wall" data-testid="shelf-wall" aria-label="分類貨架">{visible.map(p=>{
    const left=available(run,p.id);const disabled=pending||left<=0||trading.cart.length>=gameConfig.checkoutCartLimit;
    return <button className={'shelf-item'+(left<=0?' empty':'')} key={p.id} type="button" data-testid={'shelf-'+p.id} aria-label={'取貨 '+p.name} disabled={disabled} {...pointer(p.id,'shelf')} onClick={e=>click(e,()=>scan(p.id,true))}>
      <span className="shelf-icons" aria-hidden="true">{left>0?Array.from({length:Math.min(3,left)},(_,i)=><ProductIcon id={p.id} key={i}/>):<span className="empty-slot">空貨架</span>}</span><span className="shelf-label"><b>{p.name}</b><span><Voucher amount={trading.prices[p.id]??0}/>｜{left} 件</span></span>
    </button>;
  })}</div>
  <div className="stock-footer"><span>{category==='全部'?'全部貨架':category+'貨架'}｜剩餘庫存 {run.inventory.items.reduce((n,i)=>n+i.quantity,0)-trading.cart.filter(id=>id!=='hot-noodles'&&id!==paperBagId).length} 件</span><span data-testid="warehouse-capacity">{run.inventory.items.length} / {inventoryCapacity(run.inventory)} 種</span></div>
  {ghost&&createPortal(<div className="checkout-ghost" data-testid="checkout-ghost" aria-hidden="true" style={{left:ghost.x,top:ghost.y}}>{ghost.items.map(item=><span key={item.index} style={{position:'absolute',left:item.left,top:item.top,width:item.width,height:item.height}}><ProductIcon id={item.id}/><small>{checkoutName(item.id)}</small></span>)}</div>,document.body)}
 </section>;
}
