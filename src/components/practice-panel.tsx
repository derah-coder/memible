import { ArrowRight } from "lucide-react";
import type { MouseEvent } from "react";
import { Speaker } from "./icons";
import type { Result } from "./practice-frame";
import type { PracticeControls } from "@/hooks/use-practice";
import { canListen } from "@/lib/listener";
import { isMissed, isNaming, slipLine, slipParts, type Practice } from "@/lib/practice";

export type SayResult = Result & { canFlip: boolean };

/** How tall the dark panel is at each step. The verse is sized to fit above the tallest one. */
export function panelHeight(state: Practice, result: SayResult): number {
  switch (state.phase) {
    case "asking":
      return 258;
    case "blocked":
      return 244;
    case "typing":
      return 150;
    case "slip":
      return 190;
    case "done":
      return (result.canFlip ? 190 : 154) + (result.byHeart ? 38 : 0);
    default:
      return 108;
  }
}

function toType(state: Practice): string {
  if (!isNaming(state)) return "Type the next word";
  return `Type the ${["book", "chapter", "verse"][state.said - state.length] ?? "verse"}`;
}

/** A tap normally takes the cursor out of the box, and the keyboard closes. */
const keepKeyboard = (event: MouseEvent) => event.preventDefault();

type Props = {
  practice: PracticeControls;
  /** These words can be heard. A part of a single verse has no recording of its own. */
  hasVoice: boolean;
  result: SayResult;
  onNext: () => void;
};

/** The dark card under the sun: whatever can be done next, and little else. */
export function PracticePanel(props: Props) {
  const { practice, result } = props;
  const { state } = practice;
  return (
    <section
      className="panel"
      style={{ height: panelHeight(state, result) }}
      aria-label="Practice controls"
    >
      <Controls {...props} />
    </section>
  );
}

function Controls({ practice, hasVoice, result, onNext }: Props) {
  const { state } = practice;
  const reading = state.level === "Read" && !state.fixing;
  const hearIt = hasVoice && (
    <button type="button" className="panel-white" onClick={practice.hear}>
      <Speaker />
      {state.heard ? "Hear it again" : "Hear it"}
    </button>
  );
  const typeInstead = (
    <button type="button" className="panel-line" onClick={practice.type}>
      Type it instead
    </button>
  );
  const checkMyself = (
    <button type="button" className="panel-white" onClick={practice.check}>
      Check it myself
    </button>
  );
  const showNext = (
    <button
      type="button"
      className="panel-white"
      onMouseDown={keepKeyboard}
      onClick={practice.hint}
    >
      {isNaming(state) ? "Show next part" : "Show next word"}
    </button>
  );

  switch (state.phase) {
    case "asking":
      return (
        <>
          <h2>Can Memible listen?</h2>
          <p>It checks each word, and only while you’re saying a verse.</p>
          <button type="button" className="panel-gold" onClick={practice.allowListening}>
            Yes, listen
          </button>
          <button type="button" className="panel-link" onClick={practice.type}>
            Type it instead
          </button>
        </>
      );

    case "ready":
      if (state.trouble) {
        return (
          <div className="panel-pair">
            {checkMyself}
            {typeInstead}
          </div>
        );
      }
      return (
        <div className="panel-pair">
          {reading && hearIt}
          {typeInstead}
        </div>
      );

    case "hearing":
      return (
        <div className="panel-pair">
          <button type="button" className="panel-line" onClick={practice.changeSpeed}>
            {state.slow ? "Normal speed" : "Slower"}
          </button>
        </div>
      );

    case "listening":
      if (state.trouble === "loud" || (state.trouble && reading)) {
        return (
          <div className="panel-pair">
            {checkMyself}
            {typeInstead}
          </div>
        );
      }
      if (!state.trouble && (state.fixing ? state.said === state.fixing[0] : !state.begun)) {
        return (
          <div className="panel-pair">
            {reading ? hearIt : showNext}
            {typeInstead}
          </div>
        );
      }
      return (
        <div className="panel-pair">
          {!reading && showNext}
          {state.trouble && checkMyself}
        </div>
      );

    case "checking":
      return (
        <div className="panel-pair">
          {canListen() ? (
            <button type="button" className="panel-line" onClick={practice.say}>
              Try listening again
            </button>
          ) : (
            <>
              {reading && hearIt}
              {typeInstead}
            </>
          )}
        </div>
      );

    case "blocked":
      return (
        <>
          <h2>The microphone is off</h2>
          <p>Allow it in your browser’s settings.</p>
          <button type="button" className="panel-gold" onClick={practice.listen}>
            Try again
          </button>
          <div className="panel-pair">
            {checkMyself}
            {typeInstead}
          </div>
        </>
      );

    case "typing":
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            practice.submit();
          }}
        >
          <div className="type-box">
            <label htmlFor="next-word" className="sr-only">
              {toType(state)}
            </label>
            <input
              id="next-word"
              type="text"
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              placeholder={toType(state)}
              value={state.typed}
              onChange={(event) => practice.typed(event.target.value)}
            />
            <button type="submit" aria-label="Check this word" onMouseDown={keepKeyboard}>
              <ArrowRight size={22} strokeWidth={2.8} />
            </button>
          </div>
          <div className="panel-pair short">
            {!reading && showNext}
            <button type="button" className="panel-line" onClick={practice.say}>
              {canListen() ? "Say it instead" : "Check it myself"}
            </button>
          </div>
        </form>
      );

    case "slip":
      return (
        <>
          <h2 aria-live="polite">{slipLine(state)}</h2>
          <button type="button" className="panel-next" onClick={practice.fix}>
            {slipParts(state) > 1 ? "Fix those parts" : "Fix that part"}
          </button>
          <button type="button" className="panel-link" onClick={practice.wasRight}>
            I said it right
          </button>
        </>
      );

    case "done":
      return (
        <>
          <h2 aria-live="polite">{result.byHeart ? "Known by heart" : result.back}</h2>
          {result.byHeart && <p>It comes back once a year</p>}
          <button type="button" className="panel-next" onClick={onNext}>
            {result.button}
          </button>
          {result.canFlip && (
            <button type="button" className="panel-link" onClick={practice.flip}>
              {isMissed(state) ? "I knew it" : "I missed a word"}
            </button>
          )}
        </>
      );
  }
}
