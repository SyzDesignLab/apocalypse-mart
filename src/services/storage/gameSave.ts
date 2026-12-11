import { gameConfig } from '../../config/game';
import { PHASES, SAVE_VERSION, type GameSave, type PermanentProgress, type Run, type Phase } from '../../domain/session';
export const SAVE_KEY = 'apocalypse-mart:save';
export type ReadResult =
  | { kind: 'empty'; raw: null }
  | { kind: 'valid'; raw: string; save: GameSave }
  | { kind: 'invalid'; raw: string; reason: string; permanent?: PermanentProgress }
  | { kind: 'unavailable'; reason: string };
function record(v: unknown): v is Record<string, unknown> { return typeof v === 'object' && v !== null && !Array.isArray(v); }
function strings(v: unknown): v is string[] { return Array.isArray(v) && v.every(x => typeof x === 'string'); }
function permanentValid(v: unknown): v is PermanentProgress { return record(v) && strings(v.encyclopedia) && strings(v.blueprints) && strings(v.story) && strings(v.unlocks); }
function runValid(v: unknown): v is Run {
  return record(v) && typeof v.day === 'number' && Number.isSafeInteger(v.day) && v.day >= 1 && v.day <= gameConfig.chapterDays &&
    typeof v.phase === 'string' && PHASES.includes(v.phase as Phase) && typeof v.money === 'number' && Number.isSafeInteger(v.money) &&
    typeof v.finished === 'boolean' && (!v.finished || (v.day === gameConfig.chapterDays && v.phase === 'midnight'));
}
export function readGameSave(): ReadResult {
  let raw: string | null;
  try { raw = window.localStorage.getItem(SAVE_KEY); } catch { return { kind: 'unavailable', reason: '無法讀取本機存檔，請確認瀏覽器允許儲存資料。' }; }
  if (raw === null) return { kind: 'empty', raw };
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { kind: 'invalid', raw, reason: '存檔格式損壞。' }; }
  if (!record(data)) return { kind: 'invalid', raw, reason: '存檔格式損壞。' };
  if (data.version !== SAVE_VERSION) return { kind: 'invalid', raw, reason: '此存檔版本尚不支援，請勿直接覆蓋。' };
  if (!permanentValid(data.permanent) || !runValid(data.run)) return { kind: 'invalid', raw, reason: '存檔資料不完整或超出範圍。', ...(permanentValid(data.permanent) ? { permanent: data.permanent } : {}) };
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
