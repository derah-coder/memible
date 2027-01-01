import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from "react";
import { flushSync } from "react-dom";
import { canListen, Listener } from "@/lib/listener";
import { follow, practise, startPractice, type Way } from "@/lib/practice";
import type { SayIt } from "@/lib/exercises";
import type { Level } from "@/lib/schedule";
import { hushSounds } from "@/lib/sounds";
import type { Piece } from "@/lib/goes";
import { getReady, readAloud, readsSlowly } from "@/lib/voice";

/** Quiet time after the last word before the verse counts as finished. */
const SETTLE = 900;
/** Longer when it came out in other words, in case they are about to put it right. */
const SETTLE_ELSE = 2500;
/** The microphone never stays on this long without the verse moving on. */
const LONGEST = 60_000;

type Options = {
  verse: Pick<Piece, "id" | "reference" | "version" | "text" | "hasVoice">;
  known: number | undefined;
  how: SayIt;
  suggested: Level;
  way: Way;
  /** They already said yes to listening. */
  listens: boolean;
  /** Opened by a tap on "Say it" or "Next card", so it starts without another. */
  starts: boolean;
  onListens: () => void;
  onWay: (way: Way) => void;
  onNotice: (text: string) => void;
};

/** Connects the steps in lib/practice.ts to the microphone and the reading voice. */
export function usePractice(options: Options) {
  const [state, dispatch] = useReducer(practise, options, ({ verse, how, suggested, way, known }) =>
    // Half a verse isn't from anywhere yet, so only whole ones end with the reference.
    startPractice(
      verse.text,
      how,
      suggested,
      way,
      known,
      verse.hasVoice ? verse.reference : undefined,
    ),
  );
  const latest = useRef({ state, options });
  useEffect(() => {
    latest.current = { state, options };
  });

  const listener = useRef<Listener | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Goes up whenever the microphone is stopped, so a check that was waiting for it gives up. */
  const checks = useRef(0);
  const stopReading = useRef<(() => void) | undefined>(undefined);
  const tapped = useRef(true);

  const quiet = useCallback(() => {
    checks.current++;
    clearTimeout(settle.current);
    listener.current?.cancel();
    stopReading.current?.();
    stopReading.current = undefined;
  }, []);
  const opened = useRef(false);
  useEffect(
    () => () => {
      quiet();
      opened.current = false; // While developing, React closes and opens every screen once.
    },
    [quiet],
  );

  const { verse } = options;
  const isReading = state.level === "Read";
  useEffect(() => {
    if (isReading && verse.hasVoice) getReady(verse);
  }, [isReading, verse]);

  // Listens only while the verse is on screen and being said.
  const { phase, said } = state;
  useEffect(() => {
    if (phase !== "listening" && phase !== "hearing") return;
    const rest = () => {
      quiet();
      dispatch(phase === "listening" ? { type: "pause" } : { type: "stopPlaying", toEnd: false });
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") rest();
    };
    document.addEventListener("visibilitychange", onHide);
    const timer = phase === "listening" ? setTimeout(rest, LONGEST) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      clearTimeout(timer);
    };
  }, [phase, said, quiet]);

  /**
   * The words seem to have ended. The very last ones only come in once the microphone stops, and
   * they may still change that. Anything else tapped meanwhile goes first.
   */
  const settleUp = async (byTap = false) => {
    clearTimeout(settle.current);
    const mine = ++checks.current;
    const text = (await listener.current?.stop()) ?? [];
    clearTimeout(settle.current);
    const { state: now } = latest.current;
    if (mine !== checks.current || now.phase !== "listening") return;
    const { lostAt, finished, endedElse } = follow(now, text);
    const isDone = finished || endedElse || now.said >= now.words.length;
    if (lostAt === undefined && !isDone) {
      // They put it right just in time.
      if (byTap) dispatch({ type: "pause" });
      else listener.current?.start();
      return;
    }
    dispatch({ type: lostAt === undefined ? "finished" : "lost", text });
    listener.current?.clear();
  };

  /** `byItself` is after a reading, when there was no tap and a phone may say no. */
  const listen = (byItself = false) => {
    quiet();
    hushSounds();
    listener.current ??= new Listener({
      on: () => dispatch({ type: "hears" }),
      heard: (text) => {
        dispatch({ type: "heard", text });
        clearTimeout(settle.current);
        const { finished, endedElse, lostAt, isTurn } = follow(latest.current.state, text);
        if (finished || endedElse || lostAt !== undefined) {
          settle.current = setTimeout(() => void settleUp(), finished ? SETTLE : SETTLE_ELSE);
        } else if (isTurn) {
          settle.current = setTimeout(() => dispatch({ type: "turn" }), SETTLE_ELSE);
        }
      },
      trouble: (trouble) => dispatch({ type: "trouble", trouble }),
      blocked: (kind) => {
        if (kind === "microphone") {
          dispatch({ type: tapped.current ? "blocked" : "pause" });
          return;
        }
        dispatch({ type: "check" });
        latest.current.options.onWay("check");
        latest.current.options.onNotice("Listening isn’t working right now");
      },
    });
    tapped.current = !byItself;
    dispatch({ type: "listen" });
    listener.current.start();
  };

  const begin = () => {
    if (!canListen()) check();
    else if (!options.listens) dispatch({ type: "ask" });
    else listen();
  };
  // Runs inside the tap that opened the card: some phones only allow the microphone then.
  useLayoutEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (options.starts && state.phase === "ready") begin();
  });

  const read = (from: number, slow: boolean) => {
    quiet();
    dispatch({ type: "play", from, slow });
    stopReading.current = readAloud(verse, state.words.slice(0, state.length), from, slow, {
      onWord: (count) => dispatch({ type: "played", count }),
      onEnd: (heard) => {
        afterReading(heard);
        if (!heard) options.onNotice("That didn’t play. Try again.");
      },
    });
  };
  const afterReading = (toEnd: boolean) => {
    dispatch({ type: "stopPlaying", toEnd });
    if (!canListen()) dispatch({ type: "check" });
    else if (toEnd && options.listens) listen(true);
  };

  const check = () => {
    quiet();
    dispatch({ type: "check" });
    options.onWay("check");
  };

  return {
    state,
    setLevel: (level: Level) => dispatch({ type: "level", level }),
    tapSun: () => {
      if (state.phase === "hearing") {
        quiet();
        afterReading(false);
      } else if (state.phase === "checking") dispatch({ type: "show" });
      else if (state.phase === "listening") {
        const { endedElse, lostAt } = follow(state, listener.current?.heard ?? []);
        if (endedElse || lostAt !== undefined || state.said >= state.words.length) {
          void settleUp(true);
        } else {
          quiet();
          dispatch({ type: "pause" });
        }
      } else if (state.phase === "ready") begin();
    },
    allowListening: () => {
      options.onListens();
      listen();
    },
    listen: () => listen(),
    check,
    type: () => {
      quiet();
      // Drawn at once, so the keyboard opens from this same tap.
      flushSync(() => dispatch({ type: "type" }));
      document.getElementById("next-word")?.focus();
      options.onWay("type");
    },
    say: () => {
      quiet();
      listener.current?.clear();
      if (canListen()) {
        dispatch({ type: "say" });
        options.onWay("say");
      }
      begin();
    },
    typed: (text: string) => dispatch({ type: "typed", text }),
    // Both keep the box ready for the next word, so the keyboard stays open.
    submit: () => {
      dispatch({ type: "submit" });
      document.getElementById("next-word")?.focus();
    },
    hint: () => {
      dispatch({ type: "hint" });
      document.getElementById("next-word")?.focus();
    },
    hear: () => read(0, readsSlowly()),
    changeSpeed: () => read(Math.min(state.played, state.length - 1), !state.slow),
    fix: () => {
      listener.current?.clear();
      dispatch({ type: "fix" });
      begin();
    },
    wasRight: () => dispatch({ type: "wasRight" }),
    flip: () => dispatch({ type: "flip" }),
    quiet,
  };
}

export type PracticeControls = ReturnType<typeof usePractice>;
