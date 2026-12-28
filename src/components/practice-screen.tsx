import { Check, Eye, Mic, MicOff, X } from "lucide-react";
import type { CSSProperties } from "react";
import { LevelPicker } from "./level-picker";
import { HalfSun, type RayTone } from "./memible-art";
import { panelHeight, PracticePanel } from "./practice-panel";
import { Speaker } from "./icons";
import { VerseWords, type WordLook } from "./verse-words";
import { usePractice } from "@/hooks/use-practice";
import { useVisibleHeight } from "@/hooks/use-visible-height";
import { backLabel } from "@/lib/days";
import { covered, isMissed, lineFor, type Practice, type Way } from "@/lib/practice";
import { BY_HEART, type Level, type Review } from "@/lib/schedule";
import type { Verse } from "@/lib/verses";

const MOST_EDGES = 4;

type Props = {
  verse: Verse;
  today: Date;
  level: Level;
  suggested: Level;
  way: Way;
  listens: boolean;
  position: number;
  total: number;
  /** Cards still to say after this one. */
  left: number;
  /** When it comes back, by whether a word was missed. */
  review: (missed: boolean) => Review;
  onListens: () => void;
  onWay: (way: Way) => void;
  onNotice: (text: string) => void;
  onNext: (missed: boolean) => void;
  onClose: () => void;
};

export function PracticeScreen(props: Props) {
  const { verse, today, suggested, position, total, left, review } = props;
  const practice = usePractice({ ...props, text: verse.text });
  const { state } = practice;
  const { phase, words } = state;
  useVisibleHeight(phase === "typing");

  const missed = isMissed(state);
  const good = review(false);
  const sooner = review(true);
  const result = {
    back: backLabel((missed ? sooner : good).due, today),
    byHeart: !missed && good.step >= BY_HEART,
    // Nothing to correct when both answers bring it back on the same day.
    canFlip: good.due !== sooner.due && !state.fixed,
  };
  const tallest = Math.max(
    panelHeight({ ...state, phase: "done" }, { ...result, byHeart: good.step >= BY_HEART }),
    panelHeight({ ...state, phase: "slip" }, result),
    // The first time, it asks before it listens.
    props.listens ? 0 : panelHeight({ ...state, phase: "asking" }, result),
  );
  const edges = Math.min(MOST_EDGES, left);
  const choosing =
    !state.fixing &&
    state.trouble !== "loud" &&
    (phase === "ready" ||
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
          <span>
            {position} of {total}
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
          last={left === 0}
          onNext={() => {
            practice.quiet();
            props.onNext(missed);
          }}
        />
      </div>
    </div>
  );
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
