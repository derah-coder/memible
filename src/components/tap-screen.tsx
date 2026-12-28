import { Check } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { HalfSun, type RayTone } from "./memible-art";
import { CardEdges, edgesFor, PracticeTop, resultOf } from "./practice-frame";
import { VerseWords, type WordLook } from "./verse-words";
import {
  isTapDone,
  isTapMissed,
  startTapping,
  tapOption,
  type TapIt,
  type Tapping,
} from "@/lib/exercises";
import type { Piece } from "@/lib/goes";
import type { Bar, Outcome } from "@/lib/sitting";
import { playSound } from "@/lib/sounds";
import type { Verse } from "@/lib/verses";

/** How long the right one stays gold before the next choice. */
const LOOK = 420;
/** Shorter for single letters, of which there are many. */
const LOOK_LETTER = 130;
const PANEL = { choosing: 162, done: 154, byHeart: 192 };

const TASK: Record<TapIt, string> = {
  Pick: "Tap the missing word",
  Next: "Tap what comes next",
  First: "Tap each word’s first letter",
  Where: "", // The question is the title.
};

type Props = {
  /** The verse, or the part of it to go through now. */
  verse: Piece;
  /** All their verses, for wrong answers that look right. */
  verses: Verse[];
  exercise: TapIt;
  /** Which go it is, so the same exercise isn't the same twice. */
  seed: number;
  today: Date;
  bars: Bar[];
  left: number;
  outcome: (missed: boolean) => Outcome;
  onDone: (missed: boolean) => void;
  onNext: () => void;
  onClose: () => void;
};

/** Practice without saying it: the words are tapped into place. */
export function TapScreen(props: Props) {
  const { verse, exercise, bars, left } = props;
  const [state, setState] = useState(() => startTapping(verse, exercise, props.verses, props.seed));
  /** The right answer just tapped, held for a moment. */
  const [gold, setGold] = useState<string | undefined>();
  /** For a screen reader: what the tap did. */
  const [told, setTold] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const { words, steps, step, wrong } = state;
  const isDone = isTapDone(state);
  const missed = isTapMissed(state);
  const tap = (option: string) => {
    if (gold !== undefined || wrong.includes(option)) return;
    const next = tapOption(state, option);
    if (next.step === state.step) {
      playSound("wrong");
      setTold(`Not “${option}”`);
      setState(next);
      return;
    }
    setTold(`Right, “${option}”`);
    // Saved now, not after the pause, in case they leave. That also plays the sound for finishing.
    if (isTapDone(next)) props.onDone(isTapMissed(next));
    // Letters go up and start again, or a long verse would end on one high note.
    else playSound("tap", exercise === "First" ? state.step % 8 : state.step);
    setGold(option);
    timer.current = setTimeout(
      () => {
        setGold(undefined);
        setState(next);
      },
      exercise === "First" ? LOOK_LETTER : LOOK,
    );
  };

  const outcome = props.outcome(missed);
  const result = resultOf(outcome, props.today);
  const edges = edgesFor(left);
  const now = steps[step];
  /** The word in gold already shows. */
  const passed = gold === undefined ? step : step + 1;
  const open = openWords(state, passed);
  const height = !isDone ? PANEL.choosing : result.byHeart ? PANEL.byHeart : PANEL.done;
  const reference = exercise === "Where" && !isDone ? "Which verse is this?" : verse.reference;

  return (
    <div className={`practice tapping phase-${isDone ? "done" : "tapping"}`}>
      <PracticeTop bars={bars} isRight={isDone && !missed} onClose={props.onClose} />
      <h1>{reference}</h1>
      <p className="sr-only" role="status">
        {told}
      </p>
      <div className="practice-sub">
        <p className="practice-line" aria-live="polite">
          {isDone ? (missed ? "You got there" : "You got it") : TASK[exercise]}
        </p>
      </div>
      <VerseWords
        words={words}
        look={words.map((_, i) => lookOf(state, i, open, gold !== undefined))}
        numbers={exercise === "Where" && !isDone ? {} : verse.numbers}
        below={Math.max(PANEL.choosing, PANEL.done) + edges * 10}
        at={now?.at[0] ?? 0}
      />
      <div className="deck" style={{ "--edges": edges } as CSSProperties}>
        <div
          className="sun-button"
          style={{ "--share": passed / steps.length } as CSSProperties}
          aria-hidden="true"
        >
          <HalfSun words={words} tones={words.map((_, i) => toneOf(state, i, open, passed))} />
          <span className="sun-mark">{isDone && <Check strokeWidth={3} />}</span>
        </div>
        <CardEdges count={edges} />
        <section className="panel" style={{ height }} aria-label="Practice controls">
          {now && !isDone ? (
            <div className={`options ${exercise === "First" ? "is-letters" : ""}`}>
              {now.options.map((option, i) => (
                <button
                  key={i}
                  type="button"
                  className={
                    option === gold ? "is-right" : wrong.includes(option) ? "is-wrong" : ""
                  }
                  aria-disabled={wrong.includes(option)}
                  onClick={() => tap(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          ) : (
            <>
              <h2 aria-live="polite">{result.byHeart ? "Known by heart" : result.back}</h2>
              {result.byHeart && <p>It comes back once a year</p>}
              <button type="button" className="panel-next" onClick={props.onNext}>
                {result.button}
              </button>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

/** The words that show: all but the ones still to be tapped into place. */
function openWords({ exercise, words, steps }: Tapping, passed: number): Set<number> {
  const open = new Set(words.keys());
  if (exercise !== "Where") {
    steps.slice(passed).forEach(({ at }) => at.forEach((i) => open.delete(i)));
  }
  return open;
}

function lookOf(state: Tapping, i: number, open: Set<number>, isGold: boolean): WordLook {
  if (open.has(i)) return "open";
  const isNext = !isGold && state.steps[state.step]?.at.includes(i);
  if (state.exercise === "Pick") return isNext ? "boxed-next" : "gap";
  return isNext ? "boxed-next" : "boxed";
}

/** The rays fill as it goes, in step with the words where there are any. */
function toneOf(state: Tapping, i: number, open: Set<number>, passed: number): RayTone {
  if (passed >= state.steps.length) return "said";
  if (state.exercise === "Where") return "empty";
  return open.has(i) ? "said" : "empty";
}
