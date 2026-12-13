import {useState} from 'react';
import {categories,products,productById,type Category} from '../../../data/products';
import {inventoryCapacity,maxShelfSlots,shelfPrice} from '../../../domain/inventory';
import {useFloatingWarnings} from './FloatingWarnings';
import {previewPurchase,selectionBlock,reservedKinds,orderAmount} from '../../../domain/purchaseCart';
import {bagsOf,bagPackPrice,bagPackSize,paperBagId} from '../../../domain/bags';
import {MarketButton} from '../../market/components/MarketPanel';
import {ProductIcon} from '../../checkout/components/ProductIcon';
import type {Run} from '../../../domain/session';
import './procurement.css';
type Props={run:Run;notice:string;onBuy:(id:string,delta:number)=>string[];onConfirmPurchase:()=>string[];onBuyShelf:()=>void;onBuyBags:()=>void;buildNotice:string};
export function ProcurementPanel({run,notice,onBuy,onConfirmPurchase,onBuyShelf,onBuyBags,buildNotice}:Props){
 const [category,setCategory]=useState<Category|'全部'|'商店'>('全部');
 const [view,setView]=useState<'shop'|'cart'>('shop');
 const preview=previewPurchase(run);
 const floating=useFloatingWarnings();
 const total=orderAmount(run);
 const over=total>run.money;
 const canConfirm=preview.requested>0&&preview.bought===preview.requested&&preview.run.money>=0;
 const blockedReasons=preview.warnings.length?preview.warnings:over?['金額不足']:['無法進貨'];
 return <section className="panel procurement-panel" aria-label="清晨採購">
  <div className="shop-header"><div><p className="eyebrow">DEV-07 · 綜合供應商</p><h2>清晨採購</h2><p className="small">第 {run.day} 日｜物資券 {run.money}</p></div><div className="shop-tools"><MarketButton run={run}/><button className="action shop-cart" aria-label="開啟購物車" onClick={()=>setView('cart')}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 3h3l3 13h12l2-10H6"/><circle cx="9" cy="21" r="1"/><circle cx="19" cy="21" r="1"/></svg><span>{preview.requested} 件</span></button></div></div>
  <p data-testid="order-budget" className={over?'order-budget over':'order-budget'}>下訂 / 持有：物資券 {total} / 物資券 {run.money}</p>
  {floating.layer}
  <p className="small" data-testid="reserved-capacity">貨架預留種類 {reservedKinds(run).size} / {inventoryCapacity(run.inventory)}</p>
  <p role="status" className="small purchase-notice">{notice||'可超額選購；確認進貨時才檢查金額並扣款。'}</p>
  {view==='shop'?<>
   <div className="shop-category-tabs" role="group" aria-label="商品分類">{(['全部',...categories,'商店'] as const).map(c=><button type="button" key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c==='生活用品'?'用品':c}</button>)}</div>
   {category==='商店'?<div className="shop-grid shop-supplies"><article className="product-card shop-product" data-testid="shelf-offer"><div className="shop-art" aria-hidden="true">▤</div><strong>貨架</strong><p>每個增加一格貨架容量</p><p data-testid="shelf-price">物資券 {shelfPrice}</p><p>目前容量 {inventoryCapacity(run.inventory)} / {maxShelfSlots} 格</p><button className={'action'+(run.money<shelfPrice?' purchase-blocked':'')} disabled={inventoryCapacity(run.inventory)>=maxShelfSlots} onClick={e=>{if(run.money<shelfPrice){floating.show(e,['金額不足']);return;}onBuyShelf();}}>購買貨架</button><p aria-live="polite">{buildNotice}</p></article><article className="product-card shop-product" data-testid="bag-offer"><div className="shop-art"><ProductIcon id={paperBagId}/></div><strong>紙袋補充包</strong><p>商店用品 · {bagPackSize} 個</p><b>物資券 {bagPackPrice}</b><p data-testid="bag-stock">目前持有 {bagsOf(run).quantity} 個</p><button type="button" className={'action'+(run.money<bagPackPrice?' purchase-blocked':'')} onClick={e=>{if(run.money<bagPackPrice){floating.show(e,['金額不足']);return;}onBuyBags();}}>購買紙袋</button></article></div>:null}
   <div className="shop-grid">{products.filter(p=>category==='全部'||p.category===category).map(p=>{
    const offer=run.supplier.offers.find(o=>o.productId===p.id);if(!offer)return null;
    const selected=run.purchaseCart.find(l=>l.productId===p.id)?.quantity??0;
    const reason=selectionBlock(run,p.id);
    const batchReason=selectionBlock(run,p.id,Math.max(1,offer.remaining-selected));
    const soldOut=selected>=offer.remaining;
    return <article className={"product-card shop-product"+(soldOut?" sold-out":"")} key={p.id} data-testid={'offer-'+p.id}>
     <div className="shop-art"><ProductIcon id={p.id}/></div><strong>{p.name}</strong><p className="small muted">{p.category} · {p.purpose}</p>
     <div className="shop-product-info"><div><b data-testid="price">物資券 {offer.price}</b><p className="small">已選 {selected} 件</p></div><div className="shop-quantities"><p data-testid="owned-quantity">目前持有 {run.inventory.items.find(i=>i.productId===p.id)?.quantity??0} 件</p><p className={soldOut?'sold-out-text':undefined}>剩餘可買 <b data-testid="remaining">{offer.remaining-selected}</b> 件</p></div></div>
     <div className="shop-stepper"><button className="action" aria-label={p.name+' 減少1件'} disabled={!selected} onClick={()=>onBuy(p.id,-1)}>−1</button><button className={'action'+(reason?' purchase-blocked':'')} aria-label={p.name+' 加入1件'} disabled={soldOut} onClick={e=>floating.show(e,onBuy(p.id,1))}>+1</button><button className={'action'+(batchReason?' purchase-blocked':'')} aria-label={p.name+' MAX'} disabled={soldOut} onClick={e=>floating.show(e,onBuy(p.id,offer.remaining-selected))}>MAX</button></div>
     {soldOut?<small className="sold-out-text">{offer.remaining===0?'今日已售完':'已選完剩餘供應'}</small>:reason&&<small className="sold-out-text">{reason}</small>}
    </article>;
   })}</div><div className="shop-bottom"><span>已選 {preview.requested} 件｜物資券 {total}</span><button className="action primary" onClick={()=>setView('cart')}>查看購物車</button></div>
  </>:<>
   <h2>確認進貨商品</h2>
   {!run.purchaseCart.length&&<p>購物車目前沒有商品</p>}
   {preview.lines.map(l=><article key={l.productId} className="product-card" data-testid={'purchase-line-'+l.productId}><div className="product-line"><strong>{productById(l.productId)?.name}</strong><span>單價 物資券 {run.supplier.offers.find(o=>o.productId===l.productId)?.price}</span></div><div className="cart-quantity"><button className="action" aria-label={l.productId+' 減少'} onClick={()=>onBuy(l.productId,-1)}>−</button><b data-testid="selected-quantity">{l.quantity}</b><button className={'action'+(selectionBlock(run,l.productId)?' purchase-blocked':'')} aria-label={l.productId+' 增加'} disabled={l.quantity>=(run.supplier.offers.find(o=>o.productId===l.productId)?.remaining??0)} onClick={e=>floating.show(e,onBuy(l.productId,1))}>＋</button><button className="action" aria-label={l.productId+' 移除'} onClick={()=>onBuy(l.productId,-l.quantity)}>移除</button></div><p className="small">下訂數量 / 庫存量 <b data-testid="ordered-stock">{l.quantity} / {run.supplier.offers.find(o=>o.productId===l.productId)?.remaining}</b> 件｜小計 物資券 {l.quantity*(run.supplier.offers.find(o=>o.productId===l.productId)?.price??0)}</p><p className={l.bought<l.quantity?'order-budget over':'small'} data-testid={'line-settlement-'+l.productId}>實際進貨 {l.bought} 件｜扣款 物資券 {l.spent}{l.reason?'｜'+l.reason:''}</p></article>)}
   <p>選購總額 物資券 {total}</p><p data-testid="purchase-preview">確認後可進貨 {preview.bought} / {preview.requested} 件｜扣款 物資券 {preview.spent}｜剩餘 物資券 {preview.run.money}</p>
   {preview.bought<preview.requested&&<p className="small">購物車超出資金或貨架容量，無法進貨。請先減少或移除商品，不會扣款。</p>}
   <button type="button" className={'action primary'+(!canConfirm?' purchase-blocked':'')} disabled={!preview.requested} onClick={e=>floating.show(e,canConfirm?onConfirmPurchase():blockedReasons)}>確認進貨</button><button className="action" onClick={()=>setView('shop')}>繼續選購</button>
  </>}
 </section>;
}
