/** The only place that reads and writes this device's saved progress. */
import { dayKey } from "./days";
import { newProgress, type Progress } from "./plan";
import { demoVerses, demoWords, type Verse } from "./verses";

const REAL_KEY = "memible.progress.v2";
/** Testing works on this copy, so it can never change the real progress. */
const TEST_KEY = "memible.test-progress.v2";
const FIRST_KEY = "memible.progress.v1";

/** ?days= tests a copy of the real progress, ?demo=1 made-up verses, ?fresh=1 a new phone. */
export type Testing = "copy" | "demo" | "fresh" | undefined;

function readRaw(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null; // Storage unavailable: practice still works, it just isn't kept.
  }
}

export function isProgress(data: unknown): data is Progress {
  const progress = data as Partial<Progress> | null;
  return (
    progress?.version === 2 &&
    [progress.verses, progress.queue, progress.bundles, progress.removed].every(Array.isArray) &&
    typeof progress.wordsByDay === "object"
  );
}

/** The first version of the app filled in these seven verses for everyone. */
const FIRST_IDS: Record<string, string> = {
  ps119: "PSA.119.11",
  ps23: "PSA.23.1",
  phil4: "PHP.4.6",
  rom12: "ROM.12.12",
  john15: "JHN.15.5",
  josh1: "JOS.1.9",
  ps46: "PSA.46.10",
};

/** Keeps what was practised in the first version. Verses nobody ever said there are dropped. */
function readFirstVersion(): Progress | null {
  const data = readRaw(FIRST_KEY) as {
    verses?: Verse[];
    wordsByDay?: Record<string, number>;
  } | null;
  const days = Object.keys(data?.wordsByDay ?? {});
  if (!data?.verses || !data.wordsByDay || days.length === 0) return null;
  return {
    ...newProgress(
      data.verses.map((verse) => ({
        ...verse,
        id: FIRST_IDS[verse.id] ?? verse.id,
        version: "BSB",
      })),
    ),
    wordsByDay: data.wordsByDay,
  };
}

function readReal(): Progress | null {
  const data = readRaw(REAL_KEY);
  return isProgress(data) ? data : readFirstVersion();
}

/**
 * Opening the app normally throws the test copy away. `today` is the day being shown, which
 * testing can move, and `now` is the real one.
 */
export function loadProgress(today: Date, testing?: Testing, now = today): Progress {
  if (!testing) {
    try {
      localStorage.removeItem(TEST_KEY);
    } catch {
      /* Nothing to clear. */
    }
    return readReal() ?? newProgress();
  }
  const copy = readRaw(TEST_KEY) as { from?: Testing; day?: string; progress?: unknown } | null;
  // Going back to an earlier day starts over, or the verses would have come from the future.
  const fits = copy?.from === testing && (copy?.day ?? "") <= dayKey(today);
  if (fits && isProgress(copy?.progress)) return copy.progress;
  if (testing === "demo") {
    return { ...newProgress(demoVerses(now)), wordsByDay: demoWords(now) };
  }
  if (testing === "fresh") return newProgress();
  return readReal() ?? newProgress();
}

export function saveProgress(progress: Progress, today: Date, testing?: Testing): boolean {
  try {
    if (testing) {
      const copy = { from: testing, day: dayKey(today), progress };
      localStorage.setItem(TEST_KEY, JSON.stringify(copy));
    } else localStorage.setItem(REAL_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

/** Another tab saved newer progress. */
export function isProgressKey(key: string | null, testing?: Testing): boolean {
  return key === (testing ? TEST_KEY : REAL_KEY);
}
