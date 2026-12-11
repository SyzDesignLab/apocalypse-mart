import { gameConfig } from '../config/game';
export const SAVE_VERSION = 1;
export const PHASES = ['morning', 'day', 'dusk', 'night', 'midnight'] as const;
export type Phase = typeof PHASES[number];
export type Run = { day: number; phase: Phase; money: number; finished: boolean };
export type PermanentProgress = { encyclopedia: string[]; blueprints: string[]; story: string[]; unlocks: string[] };
export type GameSave = { version: typeof SAVE_VERSION; permanent: PermanentProgress; run: Run };
export function newGame(permanent: PermanentProgress = { encyclopedia: [], blueprints: [], story: [], unlocks: [] }): GameSave {
  return { version: SAVE_VERSION, permanent, run: { day: 1, phase: 'morning', money: gameConfig.initialMoney, finished: false } };
}
// Prototype only: deterministic test transitions, not victory logic.
export function advanceRun(run: Run): Run {
  if (run.finished) return run;
  if (run.phase === 'midnight') return run.day === gameConfig.chapterDays ? { ...run, finished: true } : { ...run, day: run.day + 1, phase: 'morning' };
  const next = PHASES[PHASES.indexOf(run.phase) + 1];
  if (!next) throw new Error('Invalid phase');
  return { ...run, phase: next };
}
