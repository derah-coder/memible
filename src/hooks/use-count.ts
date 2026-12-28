import { useEffect, useRef } from "react";
import { countOf, readSent, sentBy, writeSent } from "@/lib/count";
import type { Progress } from "@/lib/plan";

/** Waits for a pause in the practice, so it isn't sent after every card. */
const PAUSE = 20_000;

/** Lovable's own previews are not people using the app, and neither is working on it. */
function isLive(): boolean {
  if (import.meta.env.DEV || /preview|lovableproject/.test(location.hostname)) return false;
  // Someone who told their browser not to be tracked.
  return !(navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl;
}

/** Adds how much they practise to the totals, quietly. Off while testing. */
export function useCount(
  progress: Progress | null,
  today: Date,
  isReal: boolean,
  onPerson: (person: string) => void,
) {
  const latest = useRef({ progress, today, onPerson });
  useEffect(() => {
    latest.current = { progress, today, onPerson };
  });

  const isOn = isReal && progress !== null;
  const needsId = isOn && !progress.person && !progress.settings?.uncounted;
  useEffect(() => {
    // Old browsers don't have it, and go uncounted.
    const id = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : undefined;
    if (needsId && id && isLive()) latest.current.onPerson(id);
  }, [needsId]);

  const isBusy = useRef(false);
  const isFirst = useRef(true);
  useEffect(() => {
    if (!isOn || !isLive()) return;
    const send = async () => {
      const { progress: now, today: day } = latest.current;
      const count = now && countOf(now, day, readSent());
      if (!count || isBusy.current) return;
      isBusy.current = true;
      try {
        const response = await fetch("/count", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(count),
          keepalive: true, // They may be leaving the app.
        });
        const { saved } = (await response.json()) as { saved?: boolean };
        if (saved) writeSent(sentBy(count, day));
      } catch {
        /* No internet. It goes along the next time. */
      }
      isBusy.current = false;
    };
    // Straight away when the app opens, and when they turn it off.
    const isSoon = isFirst.current || progress?.settings?.uncounted === true;
    if (progress?.person) isFirst.current = false;
    const timer = setTimeout(() => void send(), isSoon ? 1500 : PAUSE);
    const onHide = () => {
      if (document.visibilityState === "hidden") void send();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [isOn, progress]);
}
