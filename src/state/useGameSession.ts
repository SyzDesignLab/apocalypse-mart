import { useRef, useState } from 'react';
import { advanceRun, newGame, type GameSave } from '../domain/session';
import { readGameSave, writeGameSave, type ReadResult } from '../services/storage/gameSave';
export function useGameSession() {
  const [loaded, setLoaded] = useState<ReadResult>(readGameSave);
  const current = useRef(loaded);
  const [screen, setScreen] = useState<'menu' | 'game'>('menu');
  const [error, setError] = useState('');
  function commit(save: GameSave): boolean {
    const previous = current.current;
    if (previous.kind === 'unavailable') { setError(previous.reason); return false; }
    const result = writeGameSave(save, previous.raw);
    if (!result.ok) { setError(result.reason); return false; }
    const next: ReadResult = { kind: 'valid', raw: result.raw, save };
    current.current = next; setLoaded(next); setError(''); return true;
  }
  function startNew() {
    const previous = current.current;
    if (previous.kind === 'unavailable') { setError(previous.reason); return; }
    if (previous.kind === 'valid' && !window.confirm('確定開始新遊戲？目前當局進度將被取代，永久資料保留。')) return;
    if (previous.kind === 'invalid' && !window.confirm('確定覆蓋無法讀取的存檔？無法驗證的資料可能永久遺失。')) return;
    const permanent = previous.kind === 'valid' ? previous.save.permanent : previous.kind === 'invalid' ? previous.permanent : undefined;
    if (commit(newGame(permanent))) setScreen('game');
  }
  function resume() { if (current.current.kind === 'valid') { setError(''); setScreen('game'); } }
  function advance() {
    const previous = current.current;
    if (previous.kind !== 'valid' || previous.save.run.finished) return;
    commit({ ...previous.save, run: advanceRun(previous.save.run) });
  }
  function returnToMenu() { setScreen('menu'); setError(''); }
  return { loaded, screen, error, startNew, resume, advance, returnToMenu };
}
