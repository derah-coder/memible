import { Check, Eye, Mic, MicOff, X } from "lucide-react";
import { useEffect, type CSSProperties } from "react";
import { LevelPicker } from "./level-picker";
import { HalfSun, type RayTone } from "./memible-art";
import { panelHeight, PracticePanel, type Result } from "./practice-panel";
import { Speaker } from "./icons";
import { VerseWords, type WordLook } from "./verse-words";
import { usePractice } from "@/hooks/use-practice";
import { useVisibleHeight } from "@/hooks/use-visible-height";
import { backLabel } from "@/lib/days";
import { covered, isMissed, lineFor, type Practice, type Way } from "@/lib/practice";
import type { Level } from "@/lib/schedule";
import type { Outcome } from "@/lib/sitting";
import { leftLabel } from "@/lib/turns";
import type { Verse } from "@/lib/verses";

const MOST_EDGES = 4;

/** When the next card is the same verse again. */
const AGAIN: Record<Level, string> = {
  Read: "Read it once more",
  Gaps: "Again, with gaps",
  Letters: "Again, with first letters",
  Memory: "Again, from memory",
};

type Props = {
  verse: Verse;
  today: Date;
  level: Level;
  suggested: Level;
  way: Way;
  listens: boolean;
  starts: boolean;
  /** Cards said right in this sitting, and those still to say with this one. */
  right: number;
  left: number;
  /** What happens next, by whether a word was missed and the help used. */
  outcome: (missed: boolean, level: Level) => Outcome;
  onListens: () => void;
  onWay: (way: Way) => void;
  onNotice: (text: string) => void;
  /** The verse was said, or they changed their answer about how it went. Saved right away. */
  onDone: (missed: boolean, level: Level) => void;
  onNext: () => void;
  onClose: () => void;
};

export function PracticeScreen(props: Props) {
  const { verse, today, suggested, right, left } = props;
  const practice = usePractice(props);
  const { state } = practice;
  const { phase, words } = state;
  useVisibleHeight(phase === "typing");

  const missed = isMissed(state);
  const { onDone } = props;
  const isDone = phase === "done";
  useEffect(() => {
    if (isDone) onDone(missed, state.level);
    // Only when the answer changes, not whenever something else is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDone, missed, state.level]);

  const good = props.outcome(false, state.level);
  const sooner = props.outcome(true, state.level);
  const mine = missed ? sooner : good;
  let back = backLabel(mine.due, today);
  if (mine.now) back = AGAIN[mine.now];
  else if (mine.again) back = "Again in a bit";
  else if (mine.left === 0 && mine.today > 0) back = leftLabel(mine.today);
  const result: Result = {
    back,
    byHeart: isByHeart(mine),
    // Nothing to correct when both answers lead to the same place, or when it was only read.
    canFlip:
      (good.due !== sooner.due || good.today !== sooner.today || good.left !== sooner.left) &&
      !state.fixed &&
      (missed || state.level !== "Read"),
    button: mine.now ? "Keep going" : mine.left > 0 ? "Next card" : "Finish",
  };
  const tallest = Math.max(
    panelHeight({ ...state, phase: "done" }, { ...result, byHeart: isByHeart(good) }),
    panelHeight({ ...state, phase: "slip" }, result),
    // The first time, it asks before it listens.
    props.listens ? 0 : panelHeight({ ...state, phase: "asking" }, result),
  );
  const edges = Math.min(MOST_EDGES, left - 1);
  const total = right + left;
  const done = right + (phase === "done" && !missed ? 1 : 0);
  const choosing =
    !state.fixing &&
    state.trouble !== "loud" &&
    (phase === "ready" ||
      (phase === "listening" && !state.begun && !state.heard && !state.trouble) ||
      phase === "blocked" ||
      phase === "checking" ||
      (phase === "typing" && !state.begun && !state.wrong));

  return (
    <div className={`practice phase-${phase}`}>
      <header className="practice-top">
        <button
          type="button"
          className="close"
          aria-label="Back to today’s cards"
          onClick={props.onClose}
        >
          <X size={26} strokeWidth={2.6} />
        </button>
        {total > 1 && (
          <span
            className="sitting"
            role="progressbar"
            aria-label="Today’s practice"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
          >
            <i style={{ width: `${(100 * done) / total}%` }} />
          </span>
        )}
      </header>
      <h1>{verse.reference}</h1>
      <div className="practice-sub">
        {choosing ? (
          <LevelPicker value={state.level} suggested={suggested} onChange={practice.setLevel} />
        ) : (
          <p className="practice-line" aria-live="polite">
            {lineFor(state)}
          </p>
        )}
      </div>
      <VerseWords
        words={words}
        look={words.map((_, i) => lookOf(state, i))}
        below={tallest + edges * 10}
        at={state.said}
      />
      <div className="deck" style={{ "--edges": edges } as CSSProperties}>
        {phase !== "typing" && <Sun state={state} onTap={practice.tapSun} />}
        {phase !== "typing" &&
          Array.from({ length: edges }, (_, i) => (
            <span
              key={i}
              className={`edge edge-${MOST_EDGES - edges + i + 1}`}
              style={{ "--at": i } as CSSProperties}
              aria-hidden="true"
            />
          ))}
        <PracticePanel
          practice={practice}
          result={result}
          onNext={() => {
            practice.quiet();
            props.onNext();
          }}
        />
      </div>
    </div>
  );
}

/** Said only once it is really over for the day. */
function isByHeart(outcome: Outcome): boolean {
  return outcome.byHeart && !outcome.again && outcome.today === 0;
}

function lookOf(state: Practice, i: number): WordLook {
  const { phase, said, level, helped, slips } = state;
  const over = phase === "done" || phase === "slip";
  const next = i === said && (phase === "listening" || phase === "typing");
  if (phase === "slip" && slips.some(({ at }) => at === i)) return "slip";
  const hidden = !over && i >= said && covered(state).has(i);
  if (hidden) {
    if (level === "Letters" && !state.fixing) return next ? "letter-next" : "letter";
    return next ? "boxed-next" : level === "Gaps" && !state.fixing ? "gap" : "boxed";
  }
  if (level === "Read" && !state.fixing && !over && phase !== "hearing" && i >= said) {
    return next ? "unsaid-next" : "unsaid";
  }
  return helped.includes(i) ? "helped" : "open";
}

function toneOf(state: Practice, i: number): RayTone {
  const { phase, said, helped, slips, played } = state;
  if (phase === "hearing") return i < played ? "played" : "empty";
  if (helped.includes(i) || (phase === "slip" && slips.some(({ at }) => at === i))) return "helped";
  const done =
    phase === "done" || phase === "slip" || i < said || state.fixing?.includes(i) === false;
  return done ? "said" : "empty";
}

const LABELS: Record<Practice["phase"], string> = {
  ready: "Start listening",
  asking: "Start listening",
  listening: "Pause listening",
  hearing: "Stop playing",
  typing: "",
  checking: "Show it",
  blocked: "The microphone is off",
  slip: "Almost",
  done: "Verse finished",
};

function Sun({ state, onTap }: { state: Practice; onTap: () => void }) {
  const { phase, words, level, said, fixing } = state;
  const reading = level === "Read";
  const started = said > (fixing?.[0] ?? 0);
  const yourTurn = state.heard && reading && !started;
  const share =
    phase === "done" || phase === "slip" ? 1 : phase === "hearing" ? 0 : said / words.length;
  const still = phase === "done" || phase === "slip" || phase === "blocked" || phase === "asking";
  let text = "Start";
  if (phase === "done" || phase === "blocked") text = "";
  else if (phase === "checking") text = reading ? "Done" : "Show it";
  else if (phase === "slip") text = "Almost";
  else if (phase === "listening") text = "Pause";
  else if (phase === "hearing") text = "Stop";
  else if (started) text = "Keep going";
  else if (yourTurn) text = "Your turn";
  const label =
    phase === "checking" && reading
      ? "Done"
      : yourTurn
        ? "Your turn. Start listening"
        : LABELS[phase];
  return (
    <button
      type="button"
      className="sun-button"
      disabled={still}
      aria-label={label}
      onClick={onTap}
      style={{ "--share": share } as CSSProperties}
    >
      <HalfSun words={words} tones={words.map((_, i) => toneOf(state, i))} />
      <span className="sun-mark">
        <SunMark state={state} />
        {text}
      </span>
    </button>
  );
}

function SunMark({ state: { phase, level } }: { state: Practice }) {
  switch (phase) {
    case "listening":
      return (
        <span className="bars" aria-hidden="true">
          {[16, 28, 36, 24, 14].map((height, i) => (
            <i key={i} style={{ height, animationDelay: `${-0.17 * i}s` }} />
          ))}
        </span>
      );
    case "hearing":
      return <Speaker size={40} weight={2.2} />;
    case "checking":
      return level === "Read" ? <Check strokeWidth={3} /> : <Eye strokeWidth={2.4} />;
    case "blocked":
      return <MicOff strokeWidth={2.4} />;
    case "done":
      return <Check strokeWidth={3} />;
    case "slip":
      return null;
    default:
      return <Mic strokeWidth={2.4} />;
  }
}
