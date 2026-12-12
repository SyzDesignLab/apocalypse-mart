import { gameConfig } from '../../config/game';
import { PHASES, SAVE_VERSION, type GameSave, type PermanentProgress, type Run, type Phase, type LegacyRun, type RunV2, type RunV4, type RunV5, upgradeRun, upgradeV2 } from '../../domain/session';
import { capacity } from '../../domain/inventory';
import { generateSupplier, seedFromLegacy } from '../../domain/procurement';
import { generateTradingDay, evaluateCart, directMode, legacyDirectMode, currentOrder, ratings, subtotal, type TradingDay, type SaleMode } from '../../domain/checkout';
import { products, productById } from '../../data/products';
export const SAVE_KEY = 'apocalypse-mart:save';
export type ReadResult =
  | { kind: 'empty'; raw: null }
  | { kind: 'valid'; raw: string; save: GameSave; migrated?: boolean }
  | { kind: 'invalid'; raw: string; reason: string; permanent?: PermanentProgress }
  | { kind: 'unavailable'; reason: string };
function record(v: unknown): v is Record<string, unknown> { return typeof v === 'object' && v !== null && !Array.isArray(v); }
function strings(v: unknown): v is string[] { return Array.isArray(v) && v.every(x => typeof x === 'string'); }
function permanentValid(v: unknown): v is PermanentProgress { return record(v) && strings(v.encyclopedia) && strings(v.blueprints) && strings(v.story) && strings(v.unlocks); }
function legacyValid(v: unknown): v is LegacyRun {
  return record(v) && typeof v.day === 'number' && Number.isSafeInteger(v.day) && v.day >= 1 && v.day <= gameConfig.chapterDays &&
    typeof v.phase === 'string' && PHASES.includes(v.phase as Phase) && typeof v.money === 'number' && Number.isSafeInteger(v.money) &&
    typeof v.finished === 'boolean' && (!v.finished || (v.day === gameConfig.chapterDays && v.phase === 'midnight'));
}
function runV2Valid(v: unknown): v is RunV2 {
  if (!record(v) || !legacyValid(v)) return false;
  const fields = v as LegacyRun & Record<string, unknown>;
  const seed = fields.seed, inventory = fields.inventory, supplier = fields.supplier;
  if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed > 4294967295) return false;
  if (!record(inventory) || typeof inventory.level !== 'number' || !Number.isSafeInteger(inventory.level) || inventory.level < 1 || !Number.isSafeInteger(capacity(inventory.level)) || !Array.isArray(inventory.items) || inventory.items.length > capacity(inventory.level)) return false;
  const ids = new Set<string>();
  for (const i of inventory.items) {
    if (!record(i) || typeof i.productId !== 'string' || !productById(i.productId) || ids.has(i.productId) || typeof i.quantity !== 'number' || !Number.isSafeInteger(i.quantity) || i.quantity <= 0 || typeof i.totalCost !== 'number' || !Number.isSafeInteger(i.totalCost) || i.totalCost < i.quantity) return false;
    ids.add(i.productId);
  }
  if (!record(supplier) || supplier.day !== v.day || !Array.isArray(supplier.offers)) return false;
  const expected = generateSupplier(seed, v.day).offers;
  const offers = supplier.offers;
  if (offers.length !== expected.length) return false;
  return expected.every((offer, index) => {
    const actual = offers[index];
    return record(actual) && actual.productId === offer.productId && actual.price === offer.price && typeof actual.remaining === 'number' && Number.isInteger(actual.remaining) && actual.remaining >= 0 && actual.remaining <= offer.remaining;
  });
}
function runV4Valid(v:unknown,allowPenalty=false,allowBudgetSale=false):v is RunV4 {
  if(!runV2Valid(v))return false;
  const t=(v as RunV2 & {trading?:unknown}).trading;
  if(!record(t)||t.day!==v.day||!Array.isArray(t.orderIds)||!record(t.prices)||typeof t.index!=='number'||!Number.isInteger(t.index)||!Array.isArray(t.cart)||!Array.isArray(t.receipts)||typeof t.closed!=='boolean')return false;
  const expected=generateTradingDay(v.seed,v.day);
  if(JSON.stringify(t.orderIds)!==JSON.stringify(expected.orderIds)||Object.keys(t.prices).length!==products.length||!products.every(p=>t.prices && (t.prices as Record<string,unknown>)[p.id]===expected.prices[p.id]))return false;
  if(t.index<0||t.index>expected.orderIds.length||t.receipts.length!==t.index||t.cart.length>gameConfig.checkoutCartLimit)return false;
  if(t.closed!==(v.phase!=='morning'&&v.phase!=='day')||(!t.closed&&t.index===expected.orderIds.length))return false;
  if(v.phase==='morning'&&(t.index!==0||t.cart.length!==0)||v.phase!=='day'&&t.cart.length!==0)return false;
  const cart=t.cart;
  if(!cart.every(id=>typeof id==='string'&&!!productById(id)&&cart.filter(x=>x===id).length<=(v.inventory.items.find(i=>i.productId===id)?.quantity??0)))return false;
  return t.receipts.every((r,i)=>{
    if(!record(r)||r.orderIndex!==i||!['exact','substitute','partial','reject','wrong','overBudget',...(allowPenalty?['penalty']:[]),...(allowBudgetSale?['budgetSale']:[])].includes(String(r.mode))||!Array.isArray(r.items)||r.items.length>gameConfig.checkoutCartLimit||!r.items.every(id=>typeof id==='string'&&!!productById(id))||typeof r.subtotal!=='number'||typeof r.tip!=='number'||typeof r.cost!=='number'||!Number.isSafeInteger(r.cost)||r.cost<0)return false;
    const mode=r.mode as SaleMode;
    const trading={...expected,index:i,cart:r.items} as TradingDay;
    const amount=mode==='overBudget'||mode==='penalty'?0:mode==='budgetSale'?currentOrder(trading)?.budget:subtotal(trading);
    const rating=mode==='exact'?ratings[0]:mode==='substitute'?ratings[1]:mode==='partial'?ratings[2]:ratings[3];
    return r.rating===rating&&r.subtotal===amount&&r.tip===(mode==='exact'?Math.floor(amount*gameConfig.checkoutTipPercent/100):0)&&(mode==='reject'?r.items.length===0&&r.cost===0:mode==='overBudget'?r.items.length>0&&legacyDirectMode(trading)===mode&&r.cost===0:mode==='wrong'?r.items.length>0&&legacyDirectMode(trading)===mode&&r.cost>=r.items.length:mode==='penalty'?r.items.length>0&&directMode(trading)===mode&&r.cost>=r.items.length:mode==='budgetSale'?r.items.length>0&&directMode(trading)===mode&&r.cost>=r.items.length:evaluateCart(trading).mode===mode&&r.cost>=r.items.length);
  });
}
function runV5Valid(v:unknown,allowBudgetSale=false):v is RunV5 {
  if(!runV4Valid(v,true,allowBudgetSale))return false;
  const cart=(v as RunV4&{purchaseCart?:unknown}).purchaseCart;
  if(!Array.isArray(cart)||cart.length>products.length||(v.phase!=='morning'&&cart.length>0))return false;
  const ids=new Set<string>();
  return cart.every(line=>{
    if(!record(line)||typeof line.productId!=='string'||ids.has(line.productId)||typeof line.quantity!=='number'||!Number.isSafeInteger(line.quantity)||line.quantity<=0)return false;
    const offer=v.supplier.offers.find(o=>o.productId===line.productId);
    if(!offer||line.quantity>offer.remaining)return false;
    ids.add(line.productId);return true;
  });
}
function runValid(v:unknown):v is Run {
  if(!runV5Valid(v,true))return false;
  const pending=(v as RunV5&{feedbackPending?:unknown}).feedbackPending;
  return typeof pending==='boolean'&&(!pending||(!v.finished&&(v.phase==='day'||v.phase==='dusk')&&v.trading.index>0&&v.trading.cart.length===0&&(v.phase!=='dusk'||v.trading.index===v.trading.orderIds.length)));
}
export function readGameSave(): ReadResult {
  let raw: string | null;
  try { raw = window.localStorage.getItem(SAVE_KEY); } catch { return { kind: 'unavailable', reason: '無法讀取本機存檔，請確認瀏覽器允許儲存資料。' }; }
  if (raw === null) return { kind: 'empty', raw };
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { kind: 'invalid', raw, reason: '存檔格式損壞。' }; }
  if (!record(data)) return { kind: 'invalid', raw, reason: '存檔格式損壞。' };
  if (data.version !== 1 && data.version !== 2 && data.version !== 3 && data.version !== 4 && data.version !== 5 && data.version !== SAVE_VERSION) return { kind: 'invalid', raw, reason: '此存檔版本尚不支援，請勿直接覆蓋。' };
  if (data.version === 1 && permanentValid(data.permanent) && legacyValid(data.run)) {
    return { kind: 'valid', raw, migrated: true, save: { version: SAVE_VERSION, permanent: data.permanent, run: upgradeRun(data.run, seedFromLegacy(raw)) } };
  }
  if (data.version===2 && permanentValid(data.permanent) && runV2Valid(data.run)) {
    return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:upgradeV2(data.run)}};
  }
  if((data.version===3||data.version===4)&&permanentValid(data.permanent)&&runV4Valid(data.run)){
    return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:{...data.run,purchaseCart:[],feedbackPending:false}}};
  }
  if(data.version===5&&permanentValid(data.permanent)&&runV5Valid(data.run)){
    return {kind:'valid',raw,migrated:true,save:{version:SAVE_VERSION,permanent:data.permanent,run:{...data.run,feedbackPending:false}}};
  }
  if (data.version !== SAVE_VERSION || !permanentValid(data.permanent) || !runValid(data.run)) return { kind: 'invalid', raw, reason: '存檔資料不完整或超出範圍。', ...(permanentValid(data.permanent) ? { permanent: data.permanent } : {}) };
  return { kind: 'valid', raw, save: { version: SAVE_VERSION, permanent: data.permanent, run: data.run } };
}
export function writeGameSave(save: GameSave, expectedRaw: string | null): { ok: true; raw: string } | { ok: false; reason: string } {
  try {
    if (window.localStorage.getItem(SAVE_KEY) !== expectedRaw) return { ok: false, reason: '存檔已在其他分頁變更，請重新整理後再操作。' };
    const raw = JSON.stringify(save);
    window.localStorage.setItem(SAVE_KEY, raw);
    return { ok: true, raw };
  } catch { return { ok: false, reason: '存檔失敗，進度未推進。請確認瀏覽器儲存空間與權限後再試。' }; }
}
