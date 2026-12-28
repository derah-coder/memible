import { useCallback, useEffect, useReducer, useState } from "react";
import { dayKey, shiftDays } from "@/lib/days";
import { startDay, type Progress } from "@/lib/plan";
import { isProgressKey, loadProgress, saveProgress, type Testing } from "@/lib/progress";

const LONGEST_JUMP = 36500;

/**
 * The saved progress and today's date. `jump` moves today forward or back by that many days,
 * for testing.
 */
export function useProgress(testing: Testing, jump: number) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [, lookAgain] = useReducer((n: number) => n + 1, 0);
  const days = Math.max(-LONGEST_JUMP, Math.min(LONGEST_JUMP, jump));
  const today = shiftDays(new Date(), days);
  const todayKey = dayKey(today);

  const save = useCallback(
    (next: Progress): boolean => {
      setProgress(next);
      return saveProgress(next, shiftDays(new Date(), days), testing);
    },
    [testing, days],
  );

  useEffect(() => {
    const load = () => {
      const now = new Date();
      const shown = shiftDays(now, days);
      const saved = loadProgress(shown, testing, now);
      const opened = startDay(saved, shown);
      setProgress(opened);
      if (opened !== saved) saveProgress(opened, shown, testing);
    };
    load();
    // Another tab may have saved something newer.
    const onStorage = (event: StorageEvent) => {
      if (isProgressKey(event.key, testing)) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // A new day starts everything again, so todayKey belongs here too.
  }, [testing, days, todayKey]);

  useEffect(() => {
    // Phones keep the app open overnight, so look at the date again when it comes back.
    document.addEventListener("visibilitychange", lookAgain);
    return () => document.removeEventListener("visibilitychange", lookAgain);
  }, []);

  return { progress, today, save };
}
