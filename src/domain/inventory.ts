import { gameConfig } from '../config/game';
export type Stock = { productId: string; quantity: number; totalCost: number };
export type Inventory = { level: number; items: Stock[] };
export const capacity = (level: number) => gameConfig.initialWarehouseCapacity + (level - 1) * gameConfig.warehouseCapacityPerLevel;
export function emptyInventory(): Inventory { return { level: 1, items: [] }; }
export function addStock(inventory: Inventory, productId: string, cost: number): Inventory | null {
  const item = inventory.items.find(i => i.productId === productId);
  if (!Number.isSafeInteger(cost) || cost <= 0) return null;
  if (!item) {
    if (inventory.items.length >= capacity(inventory.level)) return null;
    return { ...inventory, items: [...inventory.items, { productId, quantity: 1, totalCost: cost }] };
  }
  if (!Number.isSafeInteger(item.quantity + 1) || !Number.isSafeInteger(item.totalCost + cost)) return null;
  return { ...inventory, items: inventory.items.map(i => i.productId === productId ? { ...i, quantity: i.quantity + 1, totalCost: i.totalCost + cost } : i) };
}
// Future checkout may call this; no selling or discard UI in DEV-02.
export function removeStock(inventory: Inventory, productId: string, quantity: number): Inventory | null {
  const item = inventory.items.find(i => i.productId === productId);
  if (!item || !Number.isSafeInteger(quantity) || quantity <= 0 || quantity > item.quantity) return null;
  if (quantity === item.quantity) return { ...inventory, items: inventory.items.filter(i => i.productId !== productId) };
  const costRemoved = Math.round(item.totalCost * (quantity / item.quantity));
  return { ...inventory, items: inventory.items.map(i => i.productId === productId ? { ...i, quantity: i.quantity - quantity, totalCost: i.totalCost - costRemoved } : i) };
}
