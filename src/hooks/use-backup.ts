import { useCallback, useEffect, useRef, useState } from "react";
import {
  countVerses,
  isBackupKey,
  joinProgress,
  mergeProgress,
  MOST_ASKS,
  readBackup,
  waitingFor,
  writeBackup,
  type Backup,
} from "@/lib/backup";
import {
  BackupError,
  cameFromEmail,
  deleteCopy,
  emailFromLink,
  enterCode,
  isCloudReady,
  leaveCloud,
  linkWorked,
  readCopy,
  sendCode,
  syncCopy,
} from "@/lib/cloud";
import { readLinkCode } from "@/lib/link-code";
import type { Progress } from "@/lib/plan";

/** Waits for a pause in the saving, so a sitting isn't sent word by word. */
const PAUSE = 1500;
/** After a failure. A sign-in that couldn't be renewed keeps failing for a minute. */
const RETRY = 65_000;
const STOPPED: Partial<Backup> = { email: undefined, copy: 0, unsaved: false, sent: undefined };

/**
 * Keeps the online copy up to date. It never gets in the way: when it can't save, it tries again
 * after a minute, when the phone comes back online, or when something changes. Off while testing.
 */
export function useBackup(
  progress: Progress | null,
  adopt: (next: Progress) => Progress,
  isReal: boolean,
  /**
   * Back from the link in the email. The screen it was sent from finishes. When that isn't here,
   * there are numbers to take there, or nothing if the link didn't work.
   */
  onLink: (to: "backup" | "restore" | "numbers" | undefined) => void,
) {
  const [backup, setBackup] = useState(readBackup);
  const [linked, setLinked] = useState(false);
  const [numbers, setNumbers] = useState<string | undefined>();
  const latest = useRef({ progress, adopt, onLink });
  useEffect(() => {
    latest.current = { progress, adopt, onLink };
  });
  const change = useCallback((patch: Partial<Backup>) => {
    const next = { ...readBackup(), ...patch }; // Another tab may have changed it.
    writeBackup(next);
    setBackup(next);
  }, []);

  const running = useRef(false);
  /** Asked for while it was running. */
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Throws when it didn't work. */
  const sync = useCallback(async () => {
    clearTimeout(timer.current);
    if (running.current || !latest.current.progress || !readBackup().email) return;
    running.current = true;
    try {
      for (let moved = true; moved;) {
        const sent = latest.current.progress;
        if (!sent) return;
        const before = readBackup();
        const got = await syncCopy(sent, before);
        // They may have said another card in the meantime.
        const since: Progress = latest.current.progress ?? sent;
        moved = since !== sent;
        if (got.progress !== sent) {
          const merge = before.copy === 0 ? joinProgress : mergeProgress;
          const next = moved ? merge(since, got.progress) : got.progress;
          latest.current.progress = latest.current.adopt(next);
        }
        // Another tab's change may not have reached this one yet.
        const elsewhere = readBackup().edits !== before.edits;
        change({ copy: got.copy, unsaved: moved || elsewhere });
        if (!moved && elsewhere) again.current = true;
      }
    } catch (error) {
      const trouble = error instanceof BackupError ? error.trouble : "other";
      if (trouble === "deleted") {
        change(STOPPED);
        await leaveCloud().catch(() => undefined);
      }
      // This phone was signed out by itself, so ask again rather than stop in silence.
      if (trouble === "signedOut") change({ ...STOPPED, asks: 0, askedOn: undefined });
      throw error;
    } finally {
      running.current = false;
    }
  }, [change]);
  const syncQuietly = useCallback(() => {
    if (running.current) {
      again.current = true;
      return;
    }
    again.current = false;
    void sync()
      .then(
        () => PAUSE,
        () => (again.current ? PAUSE : RETRY),
      )
      .then((wait) => {
        const { email, unsaved } = readBackup();
        if (!email || !unsaved || running.current) return;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => retry.current?.(), wait);
      });
  }, [sync]);
  const retry = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    retry.current = syncQuietly;
    return () => {
      retry.current = undefined;
    };
  }, [syncQuietly]);

  const opened = useRef(false);
  const openLink = useCallback(async () => {
    if (!cameFromEmail || opened.current) return;
    opened.current = true;
    const from = await emailFromLink().catch(() => undefined);
    const mine = readBackup();
    const isOn = from !== undefined && from === mine.email;
    if (isOn && !linkWorked) return; // Tapped once more. It was already on.
    if (from && !mine.email && from === waitingFor(mine)) {
      setLinked(true);
      latest.current.onLink(mine.sent?.from ?? "backup");
      return;
    }
    // Not asked for here, but in another browser or in the app on the home screen.
    const code = from && linkWorked ? await readLinkCode().catch(() => undefined) : undefined;
    // This phone's verses mustn't end up in somebody else's copy.
    if (from && !isOn) {
      if (mine.email) change(STOPPED);
      await leaveCloud().catch(() => undefined);
    }
    setNumbers(code);
    if (code || !isOn) latest.current.onLink(code ? "numbers" : undefined);
  }, [change]);

  const isOpen = isReal && progress !== null;
  useEffect(() => {
    if (!isOpen) return;
    if (!readBackup().email && !readBackup().ready) {
      void isCloudReady().then((ready) => ready && change({ ready }));
    }
    void openLink().then(syncQuietly);
    const onStorage = (event: StorageEvent) => {
      if (isBackupKey(event.key)) setBackup(readBackup());
    };
    document.addEventListener("visibilitychange", syncQuietly);
    window.addEventListener("online", syncQuietly);
    window.addEventListener("storage", onStorage);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", syncQuietly);
      window.removeEventListener("online", syncQuietly);
      window.removeEventListener("storage", onStorage);
    };
  }, [isOpen, syncQuietly, change, openLink]);

  return {
    ...backup,
    isReady: isReal && (backup.ready === true || backup.email !== undefined),
    change,
    /** Signed in by the link in the email, so there is no code to type. */
    linked,
    /** To type in the app that asked for the link that opened here. */
    numbers,
    /** Call after every save. */
    changed: (next: Progress) => {
      if (!isReal) return;
      latest.current.progress = next;
      const { email, edits = 0 } = readBackup();
      if (!email) return;
      change({ unsaved: true, edits: edits + 1 });
      clearTimeout(timer.current);
      timer.current = setTimeout(syncQuietly, PAUSE);
    },
    send: async (email: string, from: "backup" | "restore") => {
      await sendCode(email);
      setLinked(false);
      change({ sent: { to: email, at: Date.now(), from } });
    },
    /** Turns backup on. If this email already has verses, both sets are kept. */
    keep: async (email: string, code: string) => {
      await enterCode(email, code);
      change({ email, copy: 0, unsaved: true, asks: MOST_ASKS });
      try {
        await sync();
        // Nothing was sent if this phone couldn't even remember the email.
        if (readBackup().copy === 0) throw new BackupError("other");
        change({ sent: undefined }); // Only now, or the screen would jump back meanwhile.
      } catch (error) {
        change(STOPPED);
        await leaveCloud().catch(() => undefined);
        throw error instanceof BackupError && error.trouble === "offline"
          ? error
          : new BackupError("other");
      }
    },
    /** Brings the verses back to this phone. Gives back how many, or 0 if there are none. */
    restore: async (email: string, code: string): Promise<number> => {
      await enterCode(email, code);
      let copy;
      try {
        copy = await readCopy();
      } catch (error) {
        change({ sent: undefined }); // The code is used up, so it takes a new one.
        await leaveCloud().catch(() => undefined);
        throw error;
      }
      if (!copy || copy.progress.verses.length === 0) {
        change({ sent: undefined });
        await leaveCloud();
        return 0;
      }
      const mine = latest.current.progress;
      const isEmpty = !mine || mine.verses.length === 0;
      const found = copy.progress;
      const next = !isEmpty
        ? joinProgress(mine, found)
        : mine?.settings?.uncounted
          ? { ...found, settings: { ...found.settings, uncounted: true } }
          : found;
      latest.current.progress = latest.current.adopt(next);
      change({
        email,
        copy: copy.version,
        unsaved: !isEmpty,
        asks: MOST_ASKS,
        sent: undefined,
      });
      if (!isEmpty) syncQuietly();
      return countVerses(next);
    },
    /** Deletes the online copy. The verses stay on this phone. */
    stop: async () => {
      await deleteCopy();
      change(STOPPED);
    },
  };
}

export type BackupControls = ReturnType<typeof useBackup>;
