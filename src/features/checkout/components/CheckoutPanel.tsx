import {gameScale,gameRoot,localPoint} from '../../../components/layout/gameViewport';
import {Voucher} from '../../../components/layout/Voucher';
import {useEffect,useLayoutEffect,useRef,useState,type PointerEvent,type MouseEvent} from 'react';
import {createPortal} from 'react-dom';
import {gameConfig} from '../../../config/game';
import {categories,products,type Category} from '../../../data/products';
import {available,checkoutName,currentOrder,hint,subtotal,canFulfillOrder,customerResponse,negotiationMode,negotiationReply,type SaleMode} from '../../../domain/checkout';
import {bagsOf,paperBagId} from '../../../domain/bags';
import {inventoryCapacity} from '../../../domain/inventory';
import type {Run} from '../../../domain/session';
import {ProductIcon} from './ProductIcon';
import {CounterFixtures} from './CounterFixtures';
import './checkout.css';
type Props={run:Run;notice:string;onScan:(id:string,add:boolean,position?:number)=>void;onPack:(index:number)=>void;onDeliver:(source:'shelf'|'counter',id:string,index:number)=>void;onNegotiate:(index:number)=>void;onCheckout:(mode:SaleMode,index:number)=>void;onAcknowledge:()=>void;terminalOpen:boolean;onOpenTerminal:()=>void;dusk?:boolean;initialCategory?:Category|'全部';initialShelfScroll?:number};
type GhostItem={id:string;index:number;left:number;top:number;width:number;height:number};
type Drag={pointerId:number;id:string;source:'shelf'|'counter';index?:number;x:number;y:number;moved:boolean;items:GhostItem[]};
type Ghost={items:GhostItem[];x:number;y:number;mode:'pack'|'group';index?:number};
export function CheckoutPanel({run,notice,onScan,onPack,onDeliver,onNegotiate,onCheckout,onAcknowledge,terminalOpen,onOpenTerminal,dusk=false,initialCategory='全部',initialShelfScroll=0}:Props){
 const [showHint,setShowHint]=useState(false);
 const [category,setCategory]=useState<Category|'全部'>(initialCategory);
 const bagScroll=useRef<{id:number;x:number;left:number;moved:boolean}|null>(null);
 const [bagOpen,setBagOpen]=useState(false);const [packing,setPacking]=useState<string|null>(null);
 useEffect(()=>{if(!packing)return;const timer=window.setTimeout(()=>setPacking(null),450);return()=>clearTimeout(timer);},[packing]);
 const [ghost,setGhost]=useState<Ghost|null>(null);
 const drag=useRef<Drag|null>(null),suppress=useRef(false),bagPopup=useRef<HTMLDivElement>(null);
 const trading=run.trading,pending=!!run.feedbackPending,receipt=pending?trading.receipts.at(-1):undefined;
 const [leaving,setLeaving]=useState(false);
 const [incomePulse,setIncomePulse]=useState<{label:string;amount:number}|null>(null);const shownTip=useRef(receipt?.orderIndex);
 useEffect(()=>{if(!receipt){setIncomePulse(null);return;}if(shownTip.current===receipt.orderIndex)return;shownTip.current=receipt.orderIndex;
  const queue=[{label:'小費',amount:receipt.tip},{label:'加工費',amount:receipt.processingFee??0}].filter(x=>x.amount>0);
  if(!queue.length)return;setIncomePulse(queue[0]!);const timers:number[]=[];
  if(queue.length===2){timers.push(window.setTimeout(()=>setIncomePulse(null),1150),window.setTimeout(()=>setIncomePulse(queue[1]!),1220));}
  timers.push(window.setTimeout(()=>setIncomePulse(null),queue.length===2?2370:1150));
  return()=>timers.forEach(t=>clearTimeout(t));},[receipt]);
 useEffect(()=>{if(!bagOpen)return;function outside(e:globalThis.PointerEvent){if(e.target instanceof Element&&!e.target.closest('.bag-anchor'))setBagOpen(false);}function place(){const popup=bagPopup.current;if(!popup)return;popup.style.transform='';const r=popup.getBoundingClientRect();const right=gameRoot().getBoundingClientRect().right;if(r.right>right-5*gameScale())popup.style.transform='translateX(-'+((r.right-right)/gameScale()+5)+'px)';}place();window.addEventListener('resize',place);document.addEventListener('pointerdown',outside);return()=>{window.removeEventListener('resize',place);document.removeEventListener('pointerdown',outside);};},[bagOpen]);
 const acknowledge=useRef(onAcknowledge);acknowledge.current=onAcknowledge;
 useEffect(()=>{if(!pending){setLeaving(false);return;}const start=window.setTimeout(()=>setLeaving(true),receipt?.tip&&receipt.processingFee?2420:1200);return()=>clearTimeout(start);},[pending,trading.index,receipt]);
 // Give the outgoing animation its own interval after React has rendered it, even on a busy device.
 useEffect(()=>{if(!pending||!leaving)return;const end=window.setTimeout(()=>acknowledge.current(),600);return()=>clearTimeout(end);},[pending,leaving]);
 const order=currentOrder(trading);
 // The domain advances the index at settlement; the visible customer remains the receipt's owner until acknowledgement.
 const displayedIndex=receipt?.orderIndex??trading.index;
 const displayedBudget=currentOrder({...trading,index:displayedIndex})?.budget??0;
 const displayedTotal=receipt?.subtotal??subtotal(trading);

 const accepted=!!trading.negotiation,proposal=dusk||pending||accepted?null:negotiationMode(run),missing=!dusk&&!pending&&!accepted&&!canFulfillOrder(run);
 const bag=trading.cart.includes(paperBagId),packed=trading.packed??[];
 const visible=products.filter(p=>run.inventory.items.some(item=>item.productId===p.id)&&(category==='全部'||p.category===category));
 const shelfSlots=category==='全部'?inventoryCapacity(run.inventory):Math.max(3,Math.ceil(visible.length/3)*3);
 const emptySlots=Math.max(0,shelfSlots-visible.length);
 const dialogueContent=useRef<HTMLDivElement>(null);
 const previousDialogue=useRef<{customer:number;text:string}|null>(null);
 const dialogueText=JSON.stringify(receipt?['rating:'+receipt.rating,'response:'+customerResponse(receipt),...(receipt.proposal?['proposal:'+receipt.proposal,'answer:'+receipt.failure]:[])]:['order:'+order?.dialogue,'budget:'+order?.budget,...(showHint?['hint:'+hint(trading)]:[]),...(accepted?['proposal:'+negotiationReply(trading),'answer:accepted']:[])]);
 useLayoutEffect(()=>{
  const content=dialogueContent.current;if(!content||dusk)return;
  const before=previousDialogue.current;previousDialogue.current={customer:displayedIndex,text:dialogueText};
  if(!before||before.customer!==displayedIndex){content.scrollTop=accepted||pending?content.scrollHeight:0;return;}
  const old=JSON.parse(before.text) as string[],messages=JSON.parse(dialogueText) as string[];
  if(!messages.some(message=>!old.includes(message)))return;
  // Scroll only this element. Do not use scrollIntoView(), which can move ancestors.
  const target=content.scrollHeight-content.clientHeight;
  if(target<=0){content.scrollTop=0;return;}
  if((document.documentElement.hasAttribute('data-dev-skip-motion')||window.matchMedia('(prefers-reduced-motion: reduce)').matches)){content.scrollTop=target;return;}
  const from=content.scrollTop,start=performance.now();let raf=0,lastWritten=from,cancelled=false;
  const cancel=()=>{cancelled=true;cancelAnimationFrame(raf);};
  const step=(now:number)=>{
   // Native/manual scrolling (including assistive technology) wins over an in-flight tween.
   if(cancelled||content.scrollTop!==lastWritten){cancel();return;}
   const t=Math.min(1,Math.max(0,(now-start)/200));
   content.scrollTop=from+(target-from)*(1-Math.pow(1-t,3));
   lastWritten=content.scrollTop;
   if(t<1)raf=requestAnimationFrame(step);
  };
  raf=requestAnimationFrame(step);content.addEventListener('wheel',cancel,{passive:true});content.addEventListener('pointerdown',cancel,{passive:true});content.addEventListener('keydown',cancel);
  return()=>{cancel();content.removeEventListener('wheel',cancel);content.removeEventListener('pointerdown',cancel);content.removeEventListener('keydown',cancel);};
 },[displayedIndex,dialogueText,dusk,accepted,pending]);
 const shelfWall=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(shelfWall.current)shelfWall.current.scrollTop=dusk?initialShelfScroll:0;},[category,dusk,initialShelfScroll]);
 if(!order&&!receipt&&!dusk)return null;
 const tabs=['全部',...categories] as const;
 function scan(id:string,add:boolean,index?:number){if(pending||accepted)return;onScan(id,add,index);}
 function down(e:PointerEvent<HTMLButtonElement>,id:string,source:Drag['source'],index?:number){
  suppress.current=false;if(pending||!e.isPrimary||e.button!==0)return;
  const items=source==='counter'?Array.from(document.querySelectorAll<HTMLElement>('.scan-zone [data-counter-index]')).flatMap(el=>{const i=Number(el.dataset.counterIndex),r=el.getBoundingClientRect(),id=trading.cart[i];return id?[{id,index:i,left:(r.left-e.clientX)/gameScale(),top:(r.top-e.clientY)/gameScale(),width:r.width/gameScale(),height:r.height/gameScale()}]:[];}):[];
  drag.current={pointerId:e.pointerId,id,source,index,x:e.clientX,y:e.clientY,moved:false,items};
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 function move(e:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
  if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8*gameScale())d.moved=true;
  if(!d.moved||d.source==='shelf')return;
  const target=document.elementFromPoint(e.clientX,e.clientY);
  const packing=bag&&d.id!==paperBagId&&!!target?.closest('[data-testid="scan-drop"]');
  setGhost({items:packing?d.items.filter(i=>i.index===d.index):d.items,x:e.clientX,y:e.clientY,mode:packing?'pack':'group',index:d.index});
 }
 function cancel(e:PointerEvent<HTMLButtonElement>){if(drag.current?.pointerId!==e.pointerId)return;suppress.current=drag.current.moved;drag.current=null;setGhost(null);}
 function click(e:MouseEvent<HTMLButtonElement>,action:()=>void){if(suppress.current&&e.detail!==0){suppress.current=false;return;}action();}
 function up(e:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
  const moved=d.moved||Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8*gameScale();drag.current=null;setGhost(null);suppress.current=moved;
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  if(!moved)return;
  const target=document.elementFromPoint(e.clientX,e.clientY);
  if(d.source==='shelf')return;
  if(target?.closest('[data-testid="bag-drop"]')&&d.id!==paperBagId){
   if(!accepted&&d.index!==undefined&&!packed.includes(d.index)){onPack(d.index);setPacking(d.id);}return;
  }
  if(target?.closest('[data-terminal-dock]')||!target?.closest('[data-testid="customer-scene"]'))return;
  setBagOpen(false);onDeliver('counter',d.id,trading.index);

 }
 const pointer=(id:string,source:Drag['source'],i?:number)=>({onPointerDown:(e:PointerEvent<HTMLButtonElement>)=>down(e,id,source,i),onPointerMove:move,onPointerUp:up,onPointerCancel:cancel,onLostPointerCapture:cancel});
 return <section className="checkout-panel" aria-label="白天櫃台">
  <div className="customer-scene" data-testid={dusk?"dusk-customer-scene":"customer-scene"}>
   {dusk?<svg className="dusk-landscape" data-testid="dusk-landscape" viewBox="0 0 320 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="dusk-sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#817e89"/><stop offset="1" stopColor="#dba17a"/></linearGradient></defs><rect width="320" height="260" fill="url(#dusk-sky)"/><circle cx="237" cy="159" r="33" fill="#f2c38b"/><path d="M0 166L49 136L96 166L156 132L220 157L270 126L320 164V260H0Z" fill="#6f7668"/><path d="M0 198L62 171L118 192L204 169L320 190V260H0Z" fill="#838573"/><path d="M160 0V260M0 130H320" stroke="#d6c5a8" strokeWidth="5"/></svg>:<><div className="dialogue-stack"><div className="speech" data-testid="dialogue-frame"><div className="customer-caption"><span>倖存者 · 顧客 {(receipt?.orderIndex??trading.index)+1} / {trading.orderIds.length}</span>{!pending&&<button className="hint-button" onClick={()=>setShowHint(v=>!v)} aria-expanded={showHint}>免費提示</button>}</div><div ref={dialogueContent} className="dialogue-content" data-testid="dialogue-content" tabIndex={0} aria-label="顧客對話內容" onKeyDown={e=>{
     if(e.target!==e.currentTarget||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||(e.key!=='Home'&&e.key!=='End'))return;
     // Apply exact endpoints without browser-specific keyboard scroll rounding.
     e.preventDefault();const el=e.currentTarget;el.scrollTop=e.key==='Home'?0:el.scrollHeight;
    }}>
    {receipt?<>{receipt.proposal&&<><p>「{currentOrder({...trading,index:receipt.orderIndex})?.dialogue}」</p><p data-testid="negotiation-question">玩家：{receipt.proposal}</p><p>顧客：{receipt.failure==='negotiation'?'「不行，我不買了。」':'「好呀，這樣也可以。」'}</p></>}<strong>{receipt.rating}</strong><p data-testid={receipt.rating==='不滿意'?'angry-dialogue':'customer-response'} className={receipt.rating==='不滿意'?'angry':undefined}>{customerResponse(receipt)}</p></>:<><p data-testid="order-dialogue">「{order?.dialogue}」</p><small data-testid="dialogue-budget">預算 <Voucher amount={order?.budget??0}/></small>{showHint&&<p className="hint">{hint(trading)}</p>}{accepted&&<><p data-testid="negotiation-question">玩家：{negotiationReply(trading)}</p><p data-testid="negotiation-accepted">顧客：「好呀，這樣也可以。」</p></>}</>}
   </div></div>
   <div className="dialogue-replies" data-testid="dialogue-replies">{proposal&&<button type="button" className="action" data-testid={proposal==='package'?'package-reply':'partial-reply'} onClick={()=>onNegotiate(trading.index)}>{negotiationReply(trading)}</button>}{missing&&<button type="button" className="action" data-testid="reject-reply" onClick={()=>onCheckout('reject',trading.index)}>「啊，剛好沒了耶！」</button>}</div>
   </div>
   <div key={leaving?'departure':'arrival'} className={'customer-portrait'+(leaving?' customer-leaving':'')} aria-hidden="true"><svg className="customer-art" viewBox="0 0 160 185"><path data-testid="customer-body" d="M15 209V150Q18 85 80 85T145 150V209Z" fill="#77876d"/><ellipse cx="80" cy="54" rx="37" ry="43" fill="#deba97"/><path d="M44 54Q33 10 73 8Q126 4 117 52L102 27H62Z" fill="#50574c"/>{receipt?.rating==='非常滿意'?<path d="M62 54q6-7 12 0m11 0q6-7 12 0" fill="none" stroke="#4b4d43" strokeWidth="2"/>:<><circle cx="68" cy="54" r="2.5" fill="#4b4d43"/><circle cx="91" cy="54" r="2.5" fill="#4b4d43"/></>}{receipt?.rating==='不滿意'&&<path d="M61 46l13 5m11 0 13-5" stroke="#4b4d43" strokeWidth="3"/>}<path d={receipt?.rating==='不滿意'?'M71 76q9-10 18 0':receipt?.rating==='普通'?'M74 73h12':receipt?.rating==='非常滿意'?'M70 69q10 19 20 0Z':'M74 72q6 3 12 0'} stroke="#986f5a" fill={receipt?.rating==='非常滿意'?'#986f5a':'none'} strokeWidth="2"/></svg></div></>}
   <CounterFixtures incomePulse={dusk?null:incomePulse} open={terminalOpen} disabled={dusk||pending} onOpen={onOpenTerminal}/>
  </div>
  <div className="register" data-testid="register">
   <div className="scan-zone" data-drag-mode={ghost?.mode} data-testid="scan-drop" aria-label="收銀台掃描區">
    {trading.cart.length===0?<span className="scan-placeholder" aria-hidden={dusk} style={dusk?{visibility:"hidden"}:undefined}>點擊貨架取貨，拖曳商品交付</span>:trading.cart.map((id,i)=>packed.includes(i)?null:id===paperBagId?<div className="bag-anchor" key={id}><button type="button" data-testid="bag-drop" data-counter-index={i} key={id} className="cart-item bag-on-counter" aria-label="紙袋內容物" {...pointer(id,'counter',i)} onClick={e=>click(e,()=>setBagOpen(v=>!v))}><ProductIcon id={id}/><small>紙袋 · {packed.length} 件</small>{packing&&<span className="packing-animation" data-testid="packing-animation"><ProductIcon id={packing}/></span>}</button>{bag&&bagOpen&&<div ref={bagPopup} className="bag-contents" data-testid="bag-contents"><strong>紙袋內容物</strong><div className="bag-items" data-testid="bag-items" aria-label="袋內商品" tabIndex={0} onPointerDown={e=>{if(e.pointerType!=='mouse'||e.button!==0)return;bagScroll.current={id:e.pointerId,x:e.clientX,left:e.currentTarget.scrollLeft,moved:false};}} onPointerMove={e=>{const g=bagScroll.current;if(!g||g.id!==e.pointerId||!e.buttons)return;if(Math.abs(e.clientX-g.x)>5){g.moved=true;e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.scrollLeft=g.left+g.x-e.clientX;}}} onPointerUp={()=>{if(!bagScroll.current?.moved)bagScroll.current=null;}} onPointerCancel={()=>{bagScroll.current=null;}} onClickCapture={e=>{if(bagScroll.current?.moved){e.preventDefault();e.stopPropagation();}bagScroll.current=null;}}>{packed.map(i=><span key={i}><ProductIcon id={trading.cart[i]!}/><button className="bag-remove" aria-label={'取出 '+checkoutName(trading.cart[i]!)} onClick={()=>scan(trading.cart[i]!,false,i)}>×</button></span>)}</div><button className="action" onClick={()=>{scan(paperBagId,false);setBagOpen(false);}}>退回紙袋</button></div>}</div>:<button type="button" data-testid={'counter-item-'+i} data-counter-index={i} data-dragging={ghost?.mode==='pack'&&ghost.index===i} key={id+'-'+i} className={'cart-item'+(packed.includes(i)?' packed-item':'')} aria-label={packed.includes(i)?'取出 '+checkoutName(id):'退回 '+checkoutName(id)} {...pointer(id,'counter',i)} onClick={e=>click(e,()=>packed.includes(i)?onPack(i):scan(id,false,i))}><ProductIcon id={id}/><small>{checkoutName(id)}{packed.includes(i)?'・袋內':''}</small><span aria-hidden="true">×</span></button>)}

   </div>
   <div className="register-display"><strong data-testid={dusk?undefined:"cart-total"} data-over-budget={!dusk&&displayedTotal>displayedBudget} className={dusk?"dusk-register-total":undefined}><span aria-hidden={dusk} style={dusk?{visibility:"hidden"}:undefined} className={'register-total-text'+(leaving?' register-total-leaving':'')} data-testid={dusk?undefined:"cart-total-text"} data-customer-index={dusk?undefined:displayedIndex}>預算 {displayedBudget}｜合計 {displayedTotal}</span></strong><button type="button" className="checkout-button paper-bag-button" aria-label="放置紙袋" disabled={dusk||pending||accepted||bag||bagsOf(run).quantity<1||trading.cart.length>=gameConfig.checkoutCartLimit} {...pointer(paperBagId,'shelf')} onClick={e=>click(e,()=>{scan(paperBagId,true);setBagOpen(false);})}><ProductIcon id={paperBagId}/><small className="bag-stock-label"><Voucher amount={1}/>｜{bagsOf(run).quantity-(bag?1:0)} 個</small></button></div>
  </div>
  <div className="customer-feedback" role={dusk?undefined:"status"} aria-hidden={dusk}>{dusk?"點擊貨架及紙袋取貨；拖任一櫃檯物品整批交付，拖單件至紙袋裝袋。":receipt?<>實收 <Voucher amount={receipt.subtotal+receipt.tip}/></>:accepted?'顧客已同意，請整批交付。':notice||'點擊貨架及紙袋取貨；拖任一櫃檯物品整批交付，拖單件至紙袋裝袋。'}</div>
  <div className="category-tabs" data-testid="category-tabs" aria-label="商品分類">{tabs.map(c=><button key={c} data-category={c} disabled={dusk} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c==='生活用品'?'用品':c}</button>)}</div>
  <div ref={shelfWall} className="shelf-wall" data-testid="shelf-wall" aria-label="分類貨架">{visible.map(p=>{
    const left=available(run,p.id);const disabled=dusk||pending||accepted||left<=0||trading.cart.length>=gameConfig.checkoutCartLimit;
    return <button className={'shelf-item'+(left<=0?' empty':'')} key={p.id} type="button" data-testid={'shelf-'+p.id} aria-label={'取貨 '+p.name} disabled={disabled} {...pointer(p.id,'shelf')} onClick={e=>click(e,()=>scan(p.id,true))}>
      <span className="shelf-icons" aria-hidden="true">{left>0?Array.from({length:Math.min(3,left)},(_,i)=><ProductIcon id={p.id} key={i}/>):<span className="empty-slot">空貨架</span>}</span><span className="shelf-label"><b>{p.name}</b><span><Voucher amount={trading.prices[p.id]??0}/>｜{left} 件</span></span>
    </button>;
  })}{Array.from({length:emptySlots},(_,i)=><div className="shelf-item shelf-vacant empty" data-testid="vacant-shelf" aria-label="空貨架" key={'vacant-'+i}><span className="shelf-icons"><span className="empty-slot">空貨架</span></span></div>)}</div>
  <div className="stock-footer"><span>{category==='全部'?'全部貨架':category+'貨架'}｜剩餘庫存 {run.inventory.items.reduce((n,i)=>n+i.quantity,0)-trading.cart.filter(id=>id!=='hot-noodles'&&id!==paperBagId).length} 件</span><span data-testid="warehouse-capacity">{run.inventory.items.length} / {inventoryCapacity(run.inventory)} 種</span></div>
  {ghost&&createPortal(<div className="checkout-ghost" data-testid="checkout-ghost" aria-hidden="true" style={{left:localPoint(ghost.x,ghost.y).x,top:localPoint(ghost.x,ghost.y).y}}>{ghost.items.map(item=><span key={item.index} style={{position:'absolute',left:item.left,top:item.top,width:item.width,height:item.height}}><ProductIcon id={item.id}/><small>{checkoutName(item.id)}</small></span>)}</div>,gameRoot())}
 </section>;
}
