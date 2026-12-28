import { useCallback, useEffect, useReducer, useRef } from "react";
import { flushSync } from "react-dom";
import { canListen, Listener } from "@/lib/listener";
import { matchSpeech } from "@/lib/match";
import { practise, startPractice, type Way } from "@/lib/practice";
import type { Level } from "@/lib/schedule";
import { readAloud } from "@/lib/voice";

/** Quiet time after the last word before the verse counts as finished. */
const SETTLE = 900;

type Options = {
  text: string;
  level: Level;
  suggested: Level;
  way: Way;
  /** They already said yes to listening. */
  listens: boolean;
  onListens: () => void;
  onWay: (way: Way) => void;
  onNotice: (text: string) => void;
};

/** Connects the steps in lib/practice.ts to the microphone and the phone's voice. */
export function usePractice(options: Options) {
  const [state, dispatch] = useReducer(practise, options, (first) =>
    startPractice(first.text, first.level, first.suggested, first.way),
  );
  const latest = useRef({ state, options });
  useEffect(() => {
    latest.current = { state, options };
  });

  const listener = useRef<Listener | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stopReading = useRef<(() => void) | undefined>(undefined);

  const quiet = useCallback(() => {
    clearTimeout(settle.current);
    listener.current?.cancel();
    stopReading.current?.();
    stopReading.current = undefined;
  }, []);
  useEffect(() => quiet, [quiet]);

  const finishListening = async () => {
    clearTimeout(settle.current);
    const text = (await listener.current?.stop()) ?? "";
    dispatch({ type: "finished", text });
    listener.current?.clear();
  };

  const listen = () => {
    quiet();
    listener.current ??= new Listener({
      heard: (text) => {
        dispatch({ type: "heard", text });
        clearTimeout(settle.current);
        const { words, fixing } = latest.current.state;
        const wanted = fixing ? fixing.map((i) => words[i] ?? "") : words;
        if (matchSpeech(text, wanted).finished) {
          settle.current = setTimeout(() => void finishListening(), SETTLE);
        }
      },
      trouble: (trouble) => dispatch({ type: "trouble", trouble }),
      blocked: (kind) => {
        if (kind === "microphone") {
          dispatch({ type: "blocked" });
          return;
        }
        dispatch({ type: "check" });
        latest.current.options.onWay("check");
        latest.current.options.onNotice("Listening isn’t working right now");
      },
    });
    dispatch({ type: "listen" });
    listener.current.start();
  };

  const read = (from: number, slow: boolean) => {
    quiet();
    dispatch({ type: "play", from, slow });
    stopReading.current = readAloud(state.words, from, slow, {
      onWord: (count) => dispatch({ type: "played", count }),
      onEnd: () => afterReading(true),
    });
  };
  const afterReading = (toEnd: boolean) => {
    dispatch({ type: "stopPlaying", toEnd });
    if (!canListen()) dispatch({ type: "check" });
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
        if (state.said >= state.words.length) void finishListening();
        else {
          quiet();
          dispatch({ type: "pause" });
        }
      } else if (state.phase === "ready") {
        if (!canListen()) check();
        else if (!options.listens) dispatch({ type: "ask" });
        else listen();
      }
    },
    allowListening: () => {
      options.onListens();
      listen();
    },
    listen,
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
      } else check();
    },
    typed: (text: string) => dispatch({ type: "typed", text }),
    submit: () => dispatch({ type: "submit" }),
    hint: () => dispatch({ type: "hint" }),
    hear: () => read(0, false),
    changeSpeed: () => read(Math.min(state.played, state.words.length - 1), !state.slow),
    fix: () => {
      listener.current?.clear();
      dispatch({ type: "fix" });
    },
    wasRight: () => dispatch({ type: "wasRight" }),
    flip: () => dispatch({ type: "flip" }),
    quiet,
  };
}

export type PracticeControls = ReturnType<typeof usePractice>;
