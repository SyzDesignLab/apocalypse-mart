import {freePurchase} from '../../../domain/devSettings';
import {AudioSettingsButton} from '../../../components/layout/AudioSettings';
import {useState,useRef,useEffect,type PointerEvent} from 'react';
import {categories,products,type Category} from '../../../data/products';
import {inventoryCapacity} from '../../../domain/inventory';
import {useFloatingWarnings} from './FloatingWarnings';
import {previewPurchase,reservedKinds,reservedCapacity,orderAmount,offerOf,purchaseName} from '../../../domain/purchaseCart';
import {bagsOf,paperBagId} from '../../../domain/bags';
import {MarketButton} from '../../market/components/MarketPanel';
import {ProductIcon} from '../../checkout/components/ProductIcon';
import {Voucher} from '../../../components/layout/Voucher';
import type {Run} from '../../../domain/session';
import './procurement.css';
const reminders=[
 'LAST MART 提醒您： 別把物資券全拿去進貨，殭屍可不收賒帳。',
 'LAST MART 關心您： 貨賣不完還有明天，防禦沒買夠，明天就要去投胎。',
 'LAST MART 溫馨提示：商品滯銷頂多虧本，防禦不足，明天就會變成店裡的「無腦」常客。'
] as const;
type Props={run:Run;notice:string;onBuy:(id:string,delta:number)=>string[];onConfirmPurchase:()=>string[];onAdvance:()=>void;onMenu:()=>void};
type Receipt={lines:{productId:string;quantity:number;spent:number}[];before:number;spent:number;after:number};
export function ProcurementPanel({run,notice,onBuy,onConfirmPurchase,onAdvance,onMenu}:Props){
 const [category,setCategory]=useState<Category|'全部'|'商店'|'加工台'>('全部');
 const [receipt,setReceipt]=useState<Receipt|null>(null),[settings,setSettings]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),quantityDialog=useRef<HTMLDialogElement>(null);
 const [quantity,setQuantity]=useState<{id:string;value:number}|null>(null);
 const [unboxing,setUnboxing]=useState(false);
 useEffect(()=>{const d=quantityDialog.current;if(!quantity||!d||d.open)return;d.showModal();},[quantity]);
 useEffect(()=>{if(!unboxing)return;const t=window.setTimeout(()=>setUnboxing(false),run.devSettings?.skipAnimation?0:1800);return()=>clearTimeout(t);},[unboxing]);
 const scroll=useRef<{y:number;top:number;moved:boolean}|null>(null);
 useEffect(()=>{const d=dialog.current;if(!receipt||!d)return;d.showModal();return()=>{if(d.open)d.close();};},[receipt]);

 const preview=previewPurchase(run),floating=useFloatingWarnings(),total=orderAmount(run);
 const ids=category==='商店'?['shop-shelf','shop-bags']:category==='加工台'?['shop-heater']:products.filter(p=>category==='全部'||p.category===category).map(p=>p.id);
 const edit=(id:string,delta:number,e:React.MouseEvent<HTMLButtonElement>)=>floating.show(e,onBuy(id,delta));
 function scrollStart(e:PointerEvent<HTMLDivElement>){if(e.pointerType!=='mouse')return;scroll.current={y:e.clientY,top:e.currentTarget.scrollTop,moved:false};}
 function scrollMove(e:PointerEvent<HTMLDivElement>){const s=scroll.current;if(!s||!e.buttons)return;if(Math.abs(e.clientY-s.y)>5){s.moved=true;e.currentTarget.scrollTop=s.top+s.y-e.clientY;}}
 if(settings)return <section className="panel morning-settings" data-testid="morning-settings" aria-label="採購設定"><header><h2>設定</h2><button className="action" onClick={()=>setSettings(false)}>返回採購</button></header><AudioSettingsButton/></section>;
 return <section className="panel procurement-panel terminal" aria-label="清晨採購">
 <header className="terminal-title"><div><small>擴點訂購系統</small><h2>LAST MART</h2></div><div className="shop-tools"><MarketButton run={run}/><button className="action gear-button" aria-label="設定" onClick={()=>setSettings(true)}>⚙</button></div><p><span>第 {run.day} 日</span>・供應商已連線</p></header>
 <div className="terminal-status"><span>持有 <span data-testid="money"><Voucher amount={run.money}/></span></span><div className="terminal-reminders" data-testid="defense-reminders" aria-label="LAST MART 提醒" tabIndex={0}><div className="reminder-track" data-testid="reminder-track">{reminders.map((message,i)=><span key={i} data-testid="reminder-message">{message}</span>)}</div></div><span data-testid="reserved-capacity">貨架<span className="voucher-sr">預留種類 </span>{reservedKinds(run).size} / {reservedCapacity(run)}</span></div>
 {floating.layer}
 <div className="terminal-grid">
 <div className="terminal-categories" role="group" aria-label="商品分類" onPointerDown={scrollStart} onPointerMove={scrollMove} onPointerCancel={()=>{scroll.current=null;}} onClickCapture={e=>{if(scroll.current?.moved){e.stopPropagation();}scroll.current=null;}}>{(['全部',...categories,'商店','加工台'] as const).map((c,i)=><button type="button" key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}><span aria-hidden="true">{['▦','◉','▤','▧','✚','▣','▥','♨'][i]}</span>{c==='生活用品'?'用品':c}</button>)}</div>
 <div className="terminal-products">{ids.map(id=>{
 const offer=offerOf(run,id);if(!offer)return null;
 const selected=run.purchaseCart.find(l=>l.productId===id)?.quantity??0,remaining=offer.remaining-selected;
 const sold=id==='shop-heater'&&!!run.processing;
 const held=id==='shop-shelf'?inventoryCapacity(run.inventory):id==='shop-bags'?bagsOf(run).quantity:id==='shop-heater'?Number(!!run.processing):run.inventory.items.find(i=>i.productId===id)?.quantity??0;
 return <article key={id} className={'terminal-product'+(sold?' terminal-sold':'')+(!remaining?' sold-out':'')} data-testid={id==='shop-shelf'?'shelf-offer':id==='shop-bags'?'bag-offer':'offer-'+id}>
 <div className="terminal-product-body"><div className="shop-art">{id==='shop-shelf'?<span>▤</span>:id==='shop-heater'?<svg viewBox="0 0 80 100"><rect x="12" y="4" width="56" height="92" rx="5" fill="#748279"/><rect x="20" y="12" width="40" height="20" rx="3" fill="#33483b"/><circle cx="51" cy="22" r="5" fill="#b45f4b"/><rect x="20" y="39" width="40" height="48" fill="#35443b"/><path d="M35 38v12h10" stroke="#d2cdbc" strokeWidth="6"/></svg>:<ProductIcon id={id==='shop-bags'?paperBagId:id}/>}</div>
 <strong>{purchaseName(id)}</strong><div className="terminal-price" data-testid={id==='shop-shelf'?'shelf-price':'price'}><Voucher amount={offer.price}/></div>
 <p data-testid={id==='shop-bags'?'bag-stock':'owned-quantity'}>目前持有 {held}{id==='shop-bags'?' 個':' 件'}</p><p>剩餘 <b data-testid="remaining">{remaining}</b>｜已選 {selected}</p>{id==='shop-bags'&&<p>每包200個</p>}
 <div className="shop-stepper"><button className="action" aria-label={purchaseName(id)+' 減少1件'} disabled={!selected} onClick={e=>edit(id,-1,e)}>−1</button><button className="action" aria-label={purchaseName(id)+' 加入1件'} disabled={!remaining} onClick={e=>edit(id,1,e)}>+1</button><button className="action" aria-label={purchaseName(id)+' MAX'} disabled={!remaining} onClick={e=>edit(id,remaining,e)}>MAX</button></div>{!remaining&&!sold&&<small className="sold-out-text">已選完</small>}</div>{sold&&<strong className="sold-stamp">售罄</strong>}</article>})}</div>
 <aside className="terminal-cart"><h3><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 3h3l3 12h12l2-9H6"/><circle cx="10" cy="20" r="1.5"/><circle cx="19" cy="20" r="1.5"/></svg>購物車</h3><div className="terminal-lines">{preview.lines.map(l=><article key={l.productId} data-testid={'purchase-line-'+l.productId}><strong>{purchaseName(l.productId)}</strong><div className="cart-quantity"><button className="action" aria-label={l.productId+' 減少'} onClick={e=>edit(l.productId,-1,e)}>−</button><button className="quantity-value" data-testid="selected-quantity" aria-label={purchaseName(l.productId)+' 調整數量'} onClick={()=>setQuantity({id:l.productId,value:l.quantity})}>{l.quantity}</button><button className="action" aria-label={l.productId+' 增加'} disabled={l.quantity>=(offerOf(run,l.productId)?.remaining??0)} onClick={e=>edit(l.productId,1,e)}>+</button></div><p className="terminal-a11y" data-testid="ordered-stock">{l.quantity} / {offerOf(run,l.productId)?.remaining}</p><p className="terminal-a11y" data-testid={'line-settlement-'+l.productId}>實際進貨 {l.bought} 件｜扣款 物資券 {l.spent}</p></article>)}</div><div className={!freePurchase(run)&&total>run.money?'order-budget over':'order-budget'} data-testid="order-budget">合計 <Voucher amount={total}/></div><p className="terminal-a11y" data-testid="purchase-preview">確認後可進貨 {preview.bought} / {preview.requested} 件｜扣款 物資券 {preview.spent}｜剩餘 物資券 {preview.run.money}</p><button className={'action primary'+(preview.warnings.length?' purchase-blocked':'')} disabled={!preview.requested} onClick={e=>{if(preview.warnings.length){floating.show(e,preview.warnings);return;}const result=onConfirmPurchase();if(result.length){floating.show(e,result);return;}setUnboxing(true);setReceipt({lines:preview.lines,before:run.money,spent:preview.spent,after:preview.run.money});}}>確認訂購</button></aside></div>
 <p role="status" className="terminal-status-copy">{notice}</p><div className="terminal-actions"><button className="action" onClick={onAdvance}>開始營業</button><button className="action" onClick={onMenu}>返回主選單</button></div>
 {quantity&&<dialog ref={quantityDialog} className="quantity-dialog day-dialog" aria-label="調整商品數量" onCancel={e=>{e.preventDefault();setQuantity(null);}}><header><h2>調整商品數量</h2><button className="action" aria-label="取消數量調整" onClick={()=>setQuantity(null)}>×</button></header><strong>{purchaseName(quantity.id)}</strong><p className="quantity-current">{quantity.value} 件</p><input type="range" aria-label="商品數量" min={0} max={offerOf(run,quantity.id)?.remaining??0} value={quantity.value} onChange={e=>setQuantity({...quantity,value:Number(e.target.value)})}/><div className="quantity-limits"><span>0</span><span>最高數量 {offerOf(run,quantity.id)?.remaining??0}</span></div><p>小計 <Voucher amount={quantity.value*(offerOf(run,quantity.id)?.price??0)}/></p><button className="action" onClick={e=>{const old=run.purchaseCart.find(l=>l.productId===quantity.id)?.quantity??0;edit(quantity.id,quantity.value-old,e);setQuantity(null);}}>確認數量</button></dialog>}
 {receipt&&<dialog ref={dialog} className={"delivery-receipt"+(unboxing?" unboxing":"")} aria-label="進貨清單" onCancel={e=>{e.preventDefault();if(unboxing)setUnboxing(false);else setReceipt(null);}}><div className="unbox-stage"><svg viewBox="0 0 200 120" aria-hidden="true"><rect y="95" width="200" height="25" fill="#977756"/><g className="parcel"><path d="M45 50l55-24 55 24-55 25Z" fill="#79573c"/><path d="M45 50l55 25v39l-55-23Z" fill="#bb925f"/><path d="M100 75l55-25v41l-55 23Z" fill="#c8a370"/><path className="parcel-flap" d="M45 50l55-24-19-22-55 25Z" fill="#d5b080"/><path className="parcel-flap" d="M100 26l55 24 18-21-55-25Z" fill="#d5b080"/><g className="parcel-sealed"><path d="M45 50l55-24 55 24-55 25Z" fill="#d5b080"/><path d="M70 39l55 24" stroke="#efdfb6" strokeWidth="8"/></g></g><g className="parcel-slip"><rect x="79" y="15" width="42" height="65" rx="2" fill="#fff3d7"/><text x="100" y="27" fontSize="8" textAnchor="middle" fill="#594633">進貨清單</text><path d="M85 34h30m-30 9h30m-30 9h30m-30 9h30" stroke="#9c8c71"/></g></svg><button className="skip-unbox" onClick={()=>setUnboxing(false)}>略過動畫</button></div><div className="receipt-paper"><h2>進貨清單</h2><div className="receipt-lines" data-testid="receipt-lines">{receipt.lines.map(l=><p key={l.productId}><span className="receipt-name">{purchaseName(l.productId)} × {l.quantity}</span><Voucher amount={l.spent}/></p>)}</div><hr/><p>原本持有 <Voucher amount={receipt.before}/></p><p className="receipt-expense">本次花費 <Voucher amount={-receipt.spent}/></p><p>剩餘物資券 <Voucher amount={receipt.after}/></p><div className="terminal-actions"><button className="action" onClick={()=>setReceipt(null)}>繼續購物</button><button className="action primary" onClick={onAdvance}>開始營業</button></div></div></dialog>}
 </section>;
}
