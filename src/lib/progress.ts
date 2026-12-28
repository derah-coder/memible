import { starterVerses, type Verse } from './verses';
export type Progress = { version: 1; verses: Verse[]; wordsByDay: Record<string, number> };
const key = 'memible.progress.v1';
export function loadProgress(today: Date): Progress {
  try {
    const raw = localStorage.getItem(key);
    if (raw) { const data = JSON.parse(raw) as Progress; if (data.version === 1 && Array.isArray(data.verses) && data.wordsByDay) return data; }
  } catch { /* Storage unavailable: practice remains usable. */ }
  return { version: 1, verses: starterVerses(today), wordsByDay: {} };
}
export function saveProgress(progress: Progress): boolean { try { localStorage.setItem(key, JSON.stringify(progress)); return true; } catch { return false; } }