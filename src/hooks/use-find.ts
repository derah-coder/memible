import { useEffect, useRef, useState } from "react";
import type { BibleVerse } from "@/lib/bible";
import { lookFor, readyFor, type Suggestion } from "@/lib/find";
import { soundsInDanger } from "@/lib/picks";

/** How many show at once. */
const AT_ONCE = 4;
/** Long enough to read the first line, however quick the answer is. */
const SHORTEST = 1500;
/** A little longer than the server waits for the AI. */
const PATIENCE = 24_000;

export type FindStep =
  /** Writing. */
  | "open"
  | "looking"
  | "found"
  /** Looking for four different ones. */
  | "others"
  /** They may be in danger: a person to call comes before any verse. */
  | "help";

type State = {
  step: FindStep;
  /** What was asked. */
  text: string;
  /** Everything found for it so far, best first. */
  list: Suggestion[];
  /** Where the four that show begin. */
  at: number;
  /** Picked before these came, so they stay on top. */
  kept: Suggestion[];
  byAI: boolean;
  /** Nothing fitted the last thing that was asked. */
  isNothing: boolean;
};
const START: State = {
  step: "open",
  text: "",
  list: [],
  at: 0,
  kept: [],
  byAI: false,
  isNothing: false,
};

const idsOf = (list: Suggestion[]) => list.map(({ verse }) => verse.id);

/** Finding verses for what someone writes. `have`: the ones they are learning. */
export function useFind(have: string[], picks: BibleVerse[]) {
  const [state, setState] = useState<State>(START);
  const running = useRef<AbortController | undefined>(undefined);
  const stop = () => running.current?.abort("stopped");
  useEffect(() => stop, []);

  /** Runs one search. An older one that is still going no longer counts. */
  const run = async <T>(search: (signal: AbortSignal) => Promise<T>, then: (found: T) => void) => {
    stop();
    const mine = new AbortController();
    running.current = mine;
    const timer = setTimeout(() => mine.abort("late"), PATIENCE);
    const [found] = await Promise.all([
      search(mine.signal),
      new Promise((resolve) => setTimeout(resolve, SHORTEST)),
    ]);
    clearTimeout(timer);
    if (running.current === mine && mine.signal.reason !== "stopped") then(found);
  };

  const { list, at, step, text } = state;
  const window = list.slice(at, at + AT_ONCE);
  const kept = state.kept.filter(({ verse }) => !idsOf(window).includes(verse.id));
  /** What they picked, with the reasons that came with it. */
  const picked = (): Suggestion[] =>
    picks.map((verse) => {
      const known = [...list, ...state.kept].find((one) => one.verse.id === verse.id);
      return known ?? { verse, why: "" };
    });

  const ask = (words: string) => {
    const wanted = words.trim();
    if (!wanted) return;
    stop();
    // Looked at here first, so it never leaves the phone.
    if (soundsInDanger(wanted)) {
      setState({ ...START, step: "help", text: wanted });
      return;
    }
    const next = { ...START, text: wanted, kept: picked() };
    setState({ ...next, step: "looking" });
    void run(
      (signal) => lookFor(wanted, have, [], signal),
      (found) => {
        if (found === "needsPerson") setState({ ...START, step: "help", text: wanted });
        else if (found.list.length === 0) setState({ ...next, isNothing: true });
        else setState({ ...next, ...found, step: "found" });
      },
    );
  };

  const others = () => {
    const now = { ...state, kept: picked() };
    const next = at + AT_ONCE;
    const left = list.length - next;
    // The AI is asked again before the last few run out, so there are always four.
    if (left >= AT_ONCE || (left > 0 && !state.byAI)) {
      setState({ ...now, at: next });
      return;
    }
    if (!state.byAI) {
      setState({ ...now, at: 0 });
      return;
    }
    setState({ ...now, step: "others" });
    void run(
      (signal) => lookFor(text, have, idsOf(list), signal),
      (found) => {
        const isNew = found !== "needsPerson" && found.byAI;
        const all = isNew ? [...list, ...found.list] : list;
        // Nothing new: round to the first ones again.
        setState({ ...now, step: "found", list: all, at: next < all.length ? next : 0 });
      },
    );
  };

  /** From the page with someone to call. These are the app's own, so nothing is sent. */
  const showAnyway = () => {
    const next = { ...START, text, step: "looking" as const };
    setState(next);
    void run(
      () => readyFor("I feel alone", have),
      (ready) =>
        setState(ready.length > 0 ? { ...next, list: ready, step: "found" } : { ...START, text }),
    );
  };

  return {
    step,
    text,
    byAI: state.byAI,
    isNothing: state.isNothing,
    shown: [...kept, ...window],
    /** Every verse that was found for it. */
    found: idsOf(list),
    hasOthers: state.byAI || list.length > AT_ONCE,
    ask,
    others: step === "found" ? others : () => undefined,
    showAnyway,
    /** Back to writing. What was picked stays picked. */
    change: () => {
      stop();
      setState({ ...state, step: "open", isNothing: false });
    },
    forget: () => setState((now) => (now.isNothing ? { ...now, isNothing: false } : now)),
  };
}
export type Finding = ReturnType<typeof useFind>;
