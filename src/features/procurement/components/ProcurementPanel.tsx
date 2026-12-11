import { useState } from 'react';
import { categories, products, type Category } from '../../../data/products';
import { purchaseBlockReason } from '../../../domain/procurement';
import type { Run } from '../../../domain/session';
type Props = { run: Run; notice: string; onBuy: (id: string, quantity: number) => void };
export function ProcurementPanel({ run, notice, onBuy }: Props) {
  const [category, setCategory] = useState<Category | '全部'>('全部');
  const visible = products.filter(p => category === '全部' || p.category === category);
  return <section className="panel procurement-panel" aria-label="清晨採購">
    <p className="eyebrow">DEV-02 · 綜合供應商</p><h2>清晨採購</h2>
    <p className="small">第 {run.day} 日供應｜金錢：${run.money}。今日進價固定，每日清晨刷新。買入立即入庫。</p>
    <p className="small muted">批量依單件判定，金錢非負可最後透支一次；負數禁止付費。</p>
    <label>商品分類 <select className="category-select" value={category} onChange={e => setCategory(e.target.value as Category | '全部')}><option>全部</option>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
    <p className="purchase-notice" role="status">{notice || '選擇商品進貨。價格與供應量為暫定測試值。'}</p>
    <div className="product-list">{visible.map(p => {
      const offer = run.supplier.offers.find(o => o.productId === p.id);
      if (!offer) return null;
      const reason = purchaseBlockReason(run, p.id);
      return <article className="product-card" key={p.id} data-testid={'offer-' + p.id}>
        <div className="product-line"><strong>{p.name}</strong><span className="small muted">{p.category}</span></div>
        <p className="small">{p.purpose} · {p.traits.join('、')}</p>
        <div className="product-line"><span>進價 <b data-testid="price">${offer.price}</b></span><span>剩餘 <b data-testid="remaining">{offer.remaining}</b> 件</span></div>
        <p className="small muted">基礎售價 ${p.baseSale}（暫定，尚未開放販售）</p>
        <div className="buy-actions"><button className="action" disabled={!!reason} aria-label={p.name + ' 買1件'} onClick={() => onBuy(p.id, 1)}>買 1 件</button><button className="action primary" disabled={!!reason} aria-label={p.name + ' 買5件'} onClick={() => onBuy(p.id, 5)}>買 5 件</button></div>
        {reason && <p className="small muted">{reason}</p>}
      </article>;
    })}</div>
  </section>;
}
