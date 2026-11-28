import type { EraResult, Gospel } from './types';

export interface Save { ages: EraResult[]; mood: number; gospels: Gospel[] }
const KEY = 'antheon-save';

/** Never throws: private mode, blocked storage or corrupt data all mean "no save". */
export function loadSave(): Save | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null;
    if (!s || !Array.isArray(s.ages) || typeof s.mood !== 'number') return null;
    return { ...s, gospels: Array.isArray(s.gospels) ? s.gospels : [] }; // saves from before gospels have none
  } catch { return null; }
}

export function writeSave(s: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* the game works without saves */ }
}

export function clearSave(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
