import {adjusted} from './market';
import type {MarketEvent} from '../data/marketEvents';
import { gameConfig } from '../config/game';
import { products, productById } from '../data/products';
import { addStock, inventoryCapacity, type Inventory } from './inventory';
export type Offer = { productId: string; price: number; remaining: number };
export type Supplier = { day: number; offers: Offer[] };
export type PurchasingRun = { day: number; phase: string; money: number; finished: boolean; inventory: Inventory; supplier: Supplier };
export function seedFromLegacy(raw: string): number {
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) hash = Math.imul(hash ^ raw.charCodeAt(i), 16777619);
  return hash >>> 0;
}
export function generateSupplier(seed: number, day: number, event?:MarketEvent): Supplier {
  let state = (seed ^ Math.imul(day, 0x9e3779b1)) >>> 0;
  function next() { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; }
  function int(lo: number, hi: number) { return lo + Math.floor(next() * (hi - lo + 1)); }
  return { day, offers: products.map(p => {
    const price=int(Math.ceil(p.baseCost * (100 - gameConfig.procurementPricePercent) / 100), Math.floor(p.baseCost * (100 + gameConfig.procurementPricePercent) / 100));
    const remaining=int(gameConfig.supplierMinStock, gameConfig.supplierMaxStock);
    return {productId:p.id,price:event?.category===p.category?adjusted(price,event.costPercent):price,remaining:event?.category===p.category?adjusted(remaining,event.stockPercent):remaining};
  }) };
}
export function purchaseBlockReason(run: PurchasingRun, productId: string): string | null {
  if (run.finished || run.phase !== 'morning') return '僅清晨可採購';
  
  const offer = run.supplier.offers.find(o => o.productId === productId);
  if (!productById(productId) || !offer || run.supplier.day !== run.day) return '商品無法採購';
  if (offer.remaining <= 0) return '今日已售完';
  if (run.money < offer.price) return '物資券不足';
  const item = run.inventory.items.find(i => i.productId === productId);
  if (!item && run.inventory.items.length >= inventoryCapacity(run.inventory)) return '貨架種類已滿';
  if (!Number.isSafeInteger(run.money - offer.price) || (item && (!Number.isSafeInteger(item.quantity + 1) || !Number.isSafeInteger(item.totalCost + offer.price)))) return '數值超出可儲存範圍';
  return null;
}
export function purchase<T extends PurchasingRun>(run: T, productId: string, requested: number): { run: T; bought: number; spent: number; reason: string | null } {
  if (!Number.isSafeInteger(requested) || requested <= 0) return { run, bought: 0, spent: 0, reason: '數量無效' };
  let current = run; let bought = 0; let spent = 0;
  while (bought < requested) {
    const reason = purchaseBlockReason(current, productId);
    if (reason) return { run: current, bought, spent, reason };
    const offer = current.supplier.offers.find(o => o.productId === productId)!;
    const inventory = addStock(current.inventory, productId, offer.price);
    if (!inventory) return { run: current, bought, spent, reason: '庫存無法增加' };
    current = { ...current, money: current.money - offer.price, inventory, supplier: { ...current.supplier, offers: current.supplier.offers.map(o => o.productId === productId ? { ...o, remaining: o.remaining - 1 } : o) } };
    bought++; spent += offer.price;
  }
  return { run: current, bought, spent, reason: null };
}
