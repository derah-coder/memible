import { starterVerses, type Verse } from "./verses";

export type Progress = { version: 1; verses: Verse[]; wordsByDay: Record<string, number> };

const REAL_KEY = "memible.progress.v1";
/** ?days= testing works on this copy, so it can never change the real progress. */
const TEST_KEY = "memible.test-progress.v1";

function read(key: string): Progress | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as Progress;
    return data.version === 1 && Array.isArray(data.verses) && data.wordsByDay ? data : null;
  } catch {
    return null; // Storage unavailable: practice still works, it just isn't kept.
  }
}

/** A test starts from a copy of the real progress. Opening the app normally throws the copy away. */
export function loadProgress(today: Date, testing = false): Progress {
  const real = read(REAL_KEY);
  if (testing) {
    const copy = read(TEST_KEY);
    if (copy) return copy;
  } else {
    try {
      localStorage.removeItem(TEST_KEY);
    } catch {
      /* Nothing to clear. */
    }
  }
  return real ?? { version: 1, verses: starterVerses(today), wordsByDay: {} };
}

export function saveProgress(progress: Progress, testing = false): boolean {
  try {
    localStorage.setItem(testing ? TEST_KEY : REAL_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
