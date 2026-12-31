/** The blue top of Add verses: what they are going through, and one sun that moves along. */
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Sparkle } from "./icons";
import { TurningSun } from "./memible-art";
import type { Finding } from "@/hooks/use-find";
import { MOST_LETTERS } from "@/lib/find";
import { ideas } from "@/lib/picks";

/** What really happens while it looks, and after how long it is usually there. */
const DOING: { after: number; title: string; more: string }[] = [
  { after: 0, title: "Reading what you wrote", more: "Then it looks for verses that fit." },
  { after: 1300, title: "Looking through the Bible", more: "For verses that fit what you wrote." },
  { after: 5000, title: "Picking the best ones", more: "You choose which ones to add." },
];

type Props = {
  title: string;
  closeLabel: string;
  onClose: () => void;
  /** Left out when only a book and chapter can be chosen. */
  finding?: Finding | undefined;
  typed: string;
  onType: (typed: string) => void;
  /** Tapped an idea, or pressed the button. */
  onAsk: (words: string) => void;
  /** Only the title shows, so the list below has the screen. */
  isFolded: boolean;
  /** From a book back to asking. */
  onUnfold?: (() => void) | undefined;
};

export function AskTop(props: Props) {
  const { title, closeLabel, onClose, finding, isFolded, onUnfold } = props;
  const step = finding?.step ?? "open";
  return (
    <section className="ask-top" aria-label={finding ? "Ask for verses" : undefined}>
      <div className="ask-sky" aria-hidden="true">
        <div className="ask-sun">
          <TurningSun />
        </div>
      </div>
      <header className="ask-head">
        <button type="button" className="close" aria-label={closeLabel} onClick={onClose}>
          <X size={26} strokeWidth={2.8} />
        </button>
        <h1>{title}</h1>
        {onUnfold && (
          <button type="button" className="ask-chip" onClick={onUnfold}>
            <Sparkle />
            Ask AI
          </button>
        )}
      </header>
      {finding && <AskForm {...props} finding={finding} isAway={isFolded || step !== "open"} />}
      {finding && step === "looking" && <Looking text={finding.text} />}
      {finding && (step === "found" || step === "others" || step === "help") && (
        <div className="ask-said">
          <p>{finding.text}</p>
          <button type="button" className="text-link" onClick={finding.change}>
            Change
          </button>
        </div>
      )}
      {finding && step === "help" && <Help onVerses={finding.showAnyway} />}
    </section>
  );
}

function AskForm(props: Props & { finding: Finding; isAway: boolean }) {
  const { finding, typed, onType, onAsk, isAway } = props;
  const box = useRef<HTMLTextAreaElement>(null);
  const hasText = typed.trim() !== "";
  // Opened again to change it, the words are ready to be written over.
  const wasAway = useRef(isAway);
  useEffect(() => {
    if (wasAway.current && !isAway && hasText) box.current?.focus({ preventScroll: true });
    wasAway.current = isAway;
  }, [isAway, hasText]);
  return (
    <form
      className="ask-form"
      data-away={isAway ? "" : undefined}
      inert={isAway}
      onSubmit={(event) => {
        event.preventDefault();
        box.current?.blur(); // Puts the keyboard away.
        onAsk(typed);
      }}
    >
      <h2>
        <label htmlFor="ask">What are you going through?</label>
      </h2>
      <p className="ask-how" aria-live="polite">
        {finding.isNothing
          ? "Nothing came up for that.\nTry it in other words."
          : hasText
            ? "Memible doesn’t keep what you write."
            : "Describe what’s happening.\nAI finds verses that fit."}
      </p>
      <textarea
        ref={box}
        id="ask"
        className={typed.length > 60 ? "is-long" : typed.length > 44 ? "is-longish" : ""}
        value={typed}
        maxLength={MOST_LETTERS}
        autoComplete="off"
        enterKeyHint="search"
        placeholder="Like “I start a new job on Monday and I’m nervous”"
        onChange={(event) => {
          onType(event.target.value);
          finding.forget();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.currentTarget.form?.requestSubmit();
        }}
      />
      {hasText ? (
        <button type="submit" className="gold-button">
          Find verses
        </button>
      ) : (
        <div className="ask-ideas" role="group" aria-label="Or tap one">
          {ideas.map(({ label, words }) => (
            <button key={label} type="button" className="ask-chip" onClick={() => onAsk(words)}>
              <Sparkle />
              {label}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

function Looking({ text }: { text: string }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const timers = DOING.map(({ after }, i) => setTimeout(() => setNow(i), after));
    return () => timers.forEach(clearTimeout);
  }, []);
  const doing = DOING[now];
  return (
    <div className="ask-looking" role="status">
      <p className="ask-words">“{text}”</p>
      <div key={now} className="ask-doing">
        <strong>{doing?.title}</strong>
        <span>{doing?.more}</span>
      </div>
    </div>
  );
}

function Help({ onVerses }: { onVerses: () => void }) {
  return (
    <div className="ask-help" role="alert">
      <h2>Please talk to someone now</h2>
      <p>You matter, and you don’t have to carry this alone.</p>
      <a className="gold-button" href="tel:988">
        Call 988
      </a>
      <a className="panel-link" href="sms:988">
        Text 988
      </a>
      <button type="button" className="panel-link" onClick={onVerses}>
        Show me verses
      </button>
    </div>
  );
}
