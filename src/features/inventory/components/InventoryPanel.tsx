import { productById } from '../../../data/products';
import { capacity, type Inventory } from '../../../domain/inventory';
export function InventoryPanel({ inventory }: { inventory: Inventory }) {
  return <section className="panel inventory-panel" aria-label="貨架">
    <div className="product-line"><h2>貨架</h2><strong data-testid="warehouse-capacity">{inventory.items.length} / {capacity(inventory.level)} 種</strong></div>
    <p className="small muted">同種商品共用一格，沒有一般商品效期或堆疊數量上限。商店升級可擴充貨架種類。</p>
    {inventory.items.length === 0 ? <p>目前沒有商品</p> : <ul className="inventory-list">{inventory.items.map(i => <li key={i.productId} data-testid={'stock-' + i.productId}><div><strong>{productById(i.productId)?.name ?? i.productId}</strong><p className="small muted">累計成本 ${i.totalCost} · 平均 ${(i.totalCost / i.quantity).toFixed(2)}</p></div><strong data-testid="quantity">× {i.quantity}</strong></li>)}</ul>}
  </section>;
}
