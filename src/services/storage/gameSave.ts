import { gameConfig } from '../../config/game';
import { PHASES, SAVE_VERSION, type GameSave, type PermanentProgress, type Run, type Phase, type LegacyRun, upgradeRun } from '../../domain/session';
import { capacity } from '../../domain/inventory';
import { generateSupplier, seedFromLegacy } from '../../domain/procurement';
import { productById } from '../../data/products';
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
function runValid(v: unknown): v is Run {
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
export function readGameSave(): ReadResult {
  let raw: string | null;
  try { raw = window.localStorage.getItem(SAVE_KEY); } catch { return { kind: 'unavailable', reason: '無法讀取本機存檔，請確認瀏覽器允許儲存資料。' }; }
  if (raw === null) return { kind: 'empty', raw };
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { kind: 'invalid', raw, reason: '存檔格式損壞。' }; }
  if (!record(data)) return { kind: 'invalid', raw, reason: '存檔格式損壞。' };
  if (data.version !== 1 && data.version !== SAVE_VERSION) return { kind: 'invalid', raw, reason: '此存檔版本尚不支援，請勿直接覆蓋。' };
  if (data.version === 1 && permanentValid(data.permanent) && legacyValid(data.run)) {
    return { kind: 'valid', raw, migrated: true, save: { version: SAVE_VERSION, permanent: data.permanent, run: upgradeRun(data.run, seedFromLegacy(raw)) } };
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
