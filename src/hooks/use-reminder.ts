import { useCallback, useEffect, useRef, useState } from "react";
import { dayKey } from "@/lib/days";
import type { Progress } from "@/lib/plan";
import {
  askPhone,
  clearShown,
  dropReminders,
  isAllowed,
  keepReminders,
  readKey,
  remindWay,
  sayHello,
  type Way,
} from "@/lib/push";
import {
  helloNote,
  isReminderKey,
  plannedNotes,
  readReminder,
  saidOn,
  timeOf,
  writeReminder,
  type Saved,
} from "@/lib/reminder";

/** Waits for a pause in the practice, so the server doesn't hear about every card. */
const PAUSE = 4000;

/** Keeps the reminders in step with the cards. Off while testing. */
export function useReminder(
  progress: Progress | null,
  today: Date,
  isReal: boolean,
  /** It was turned on, but the first one never came. */
  onLost: () => void,
) {
  const [saved, setSaved] = useState(readReminder);
  const [way, setWay] = useState<Way>("none");
  const latest = useRef({ progress, onLost });
  useEffect(() => {
    latest.current = { progress, onLost };
  });
  const change = useCallback((patch: Partial<Saved>) => {
    const next = { ...readReminder(), ...patch }; // Another tab may have changed it.
    writeReminder(next);
    setSaved(next);
  }, []);

  const isOpen = isReal && progress !== null;
  const isOn =
    isOpen && saved.on === true && way === "can" && isAllowed() && saved.key !== undefined;

  useEffect(() => {
    if (!isOpen) return;
    // They may have been to the phone's settings and back.
    const look = () => {
      if (document.visibilityState === "hidden") return;
      setWay(remindWay());
      void clearShown().catch(() => undefined);
    };
    look();
    if (remindWay() !== "none") {
      void readKey()
        .then((key) => change({ key }))
        .catch(() => undefined); // No internet: what it knew before stays.
    }
    const onStorage = (event: StorageEvent) => {
      if (isReminderKey(event.key)) setSaved(readReminder());
    };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("storage", onStorage);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("storage", onStorage);
    };
  }, [isOpen, change]);

  /** One at a time, or an older plan could arrive after a newer one. */
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const update = useCallback(
    (isHello = false): Promise<void> => {
      const run = async () => {
        const { progress: verses } = latest.current;
        const { key, sent, ...mine } = readReminder();
        if (!verses || !key || !isAllowed() || (!mine.on && !isHello)) return;
        const now = new Date();
        const notes = plannedNotes(verses, now, timeOf(mine));
        const all = isHello ? [helloNote(notes, now, timeOf(mine)), ...notes] : notes;
        change({ sent: await keepReminders(key, all, saidOn(verses, now), sent) });
      };
      const mine = line.current.then(run);
      line.current = mine.catch(() => undefined);
      return mine;
    },
    [change],
  );

  const time = timeOf(saved);
  const day = dayKey(today);
  useEffect(() => {
    if (!isOn) return;
    const quietly = () => void update().catch(() => undefined); // It tries again the next time.
    const timer = setTimeout(quietly, PAUSE);
    const onHide = () => {
      if (document.visibilityState === "hidden") quietly();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", quietly);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", quietly);
    };
  }, [isOn, progress, time, day, update]);

  return {
    /** Nothing about reminders shows until the online side is there. */
    isReady: isOpen && way !== "none" && saved.key !== undefined,
    way,
    isOn,
    pick: saved.pick,
    times: saved.times,
    time,
    /** Whether to ask about it at the end of a day. It does that once. */
    shouldAsk:
      isOpen && way === "can" && saved.key !== undefined && saved.on !== true && !saved.asked,
    asked: () => change({ asked: true }),
    isRefused: saved.no === true,
    refuse: () => change({ asked: true, no: true }),
    /** Call it inside a tap: only then may the app ask the phone. Throws when it didn't work. */
    turnOn: async (pick: number, times: number[]): Promise<boolean> => {
      if (isOn) {
        change({ pick, times });
        return true;
      }
      const answer = await askPhone();
      setWay(remindWay());
      if (answer !== "granted") return false;
      change({ pick, times, asked: true, no: false });
      await update(true);
      change({ on: true });
      void sayHello(() => readReminder().on === true).then((isThere) => {
        if (isThere) return;
        change({ on: false, sent: undefined });
        void dropReminders().catch(() => undefined);
        latest.current.onLost();
      });
      return true;
    },
    turnOff: () => {
      change({ on: false, sent: undefined, asked: true, no: true });
      line.current = line.current.then(dropReminders).catch(() => undefined);
    },
  };
}

export type ReminderControls = ReturnType<typeof useReminder>;
