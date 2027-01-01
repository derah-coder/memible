import { Check, Eye, Mic, MicOff } from "lucide-react";
import { useEffect, type CSSProperties } from "react";
import { LevelPicker } from "./level-picker";
import { HalfSun, type RayTone } from "./memible-art";
import { CardEdges, edgesFor, PracticeTop, resultOf } from "./practice-frame";
import { panelHeight, PracticePanel, type SayResult } from "./practice-panel";
import { Speaker } from "./icons";
import { ReferenceWords, VerseWords, type WordLook } from "./verse-words";
import { usePractice } from "@/hooks/use-practice";
import { useVisibleHeight } from "@/hooks/use-visible-height";
import type { SayIt } from "@/lib/exercises";
import {
  covered,
  isMissed,
  isNaming,
  isSlipped,
  lineFor,
  type Practice,
  type Way,
} from "@/lib/practice";
import type { Level } from "@/lib/schedule";
import type { Piece } from "@/lib/goes";
import type { Bar, Outcome } from "@/lib/sitting";
import { playSound } from "@/lib/sounds";

type Props = {
  /** The verse, or the part of it to be said now. */
  verse: Piece;
  /** For "Grow": the word where the new part starts. */
  known: number | undefined;
  today: Date;
  how: SayIt;
  suggested: Level;
  way: Way;
  listens: boolean;
  starts: boolean;
  /** How far along each verse of the sitting is, and the cards still to say with this one. */
  bars: Bar[];
  left: number;
  /** What happens next, by whether a word was missed and the help used. */
  outcome: (missed: boolean, level: Level) => Outcome;
  onListens: () => void;
  onWay: (way: Way) => void;
  onNotice: (text: string) => void;
  /** The verse was said, or they changed their answer about how it went. Saved right away. */
  onDone: (missed: boolean, level: Level, slipped: boolean) => void;
  onNext: () => void;
  onClose: () => void;
};

export function PracticeScreen(props: Props) {
  const { verse, today, suggested, bars, left } = props;
  const practice = usePractice(props);
  const { state } = practice;
  const { phase, words, length } = state;
  const look = words.map((_, i) => lookOf(state, i));
  useVisibleHeight(phase === "typing");

  const missed = isMissed(state);
  const { onDone } = props;
  const isDone = phase === "done";
  useEffect(() => {
    if (isDone) onDone(missed, state.level, isSlipped(state));
    // Only when the answer changes, not whenever something else is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDone, missed, state.level]);
  useEffect(() => {
    if (phase === "slip" || state.trouble === "other") playSound("slip");
  }, [phase, state.trouble]);
  useEffect(() => {
    if (state.wrong) playSound("wrong");
  }, [state.wrong]);

  const good = props.outcome(false, state.level);
  const sooner = props.outcome(true, state.level);
  const mine = missed ? sooner : good;
  const result: SayResult = {
    ...resultOf(mine, today),
    // Nothing to correct when both answers lead to the same place, or when it was only read.
    canFlip:
      (good.due !== sooner.due || good.today !== sooner.today || good.left !== sooner.left) &&
      !state.fixed &&
      (missed || state.level !== "Read"),
  };
  const tallest = Math.max(
    panelHeight({ ...state, phase: "done" }, { ...result, byHeart: resultOf(good, today).byHeart }),
    panelHeight({ ...state, phase: "slip" }, result),
    // The first time, it asks before it listens.
    props.listens ? 0 : panelHeight({ ...state, phase: "asking" }, result),
  );
  const edges = edgesFor(left);
  const choosing =
    !state.fixing &&
    !isNaming(state) &&
    state.trouble !== "loud" &&
    state.trouble !== "other" &&
    (phase === "ready" ||
      (phase === "listening" && !state.begun && !state.heard && !state.trouble) ||
      phase === "blocked" ||
      phase === "checking" ||
      (phase === "typing" && !state.begun && !state.wrong));

  return (
    <div className={`practice phase-${phase}`}>
      <PracticeTop bars={bars} isRight={isDone && !missed} onClose={props.onClose} />
      {words.length > length ? (
        <ReferenceWords parts={words.slice(length)} look={look.slice(length)} />
      ) : (
        <h1>{verse.reference}</h1>
      )}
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
        words={words.slice(0, length)}
        look={look.slice(0, length)}
        numbers={verse.numbers}
        below={tallest + edges * 10}
        at={Math.min(state.said, length - 1)}
      />
      <div className="deck" style={{ "--edges": edges } as CSSProperties}>
        {phase !== "typing" && <Sun state={state} onTap={practice.tapSun} />}
        {phase !== "typing" && <CardEdges count={edges} />}
        <PracticePanel
          practice={practice}
          hasVoice={verse.hasVoice}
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

function lookOf(state: Practice, i: number): WordLook {
  const { phase, said, level, helped, slips, length } = state;
  const over = phase === "done" || phase === "slip";
  // The title says which verse it is until that is what they have to say.
  const isTitle = i >= length && !over && !isNaming(state);
  if (isTitle) return "open";
  const next = i === said && (phase === "listening" || phase === "typing");
  if (phase === "slip" && slips.some(({ at }) => at === i)) return "slip";
  const hidden = !over && i >= said && covered(state).has(i);
  if (hidden) {
    // The first number would give the whole chapter away.
    if (level === "Letters" && !state.fixing && i <= length) return next ? "letter-next" : "letter";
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
  else if (phase === "listening") text = state.hears ? "Pause" : "Get ready";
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

function SunMark({ state: { phase, level, hears } }: { state: Practice }) {
  switch (phase) {
    case "listening":
      if (!hears) return <Mic strokeWidth={2.4} />;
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
