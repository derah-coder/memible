import { ArrowRight } from "lucide-react";
import type { MouseEvent } from "react";
import { Speaker } from "./icons";
import type { PracticeControls } from "@/hooks/use-practice";
import { canListen } from "@/lib/listener";
import { isMissed, slipLine, type Practice } from "@/lib/practice";
import { canRead } from "@/lib/voice";

export type Result = { back: string; byHeart: boolean; canFlip: boolean };

/** How tall the dark panel is at each step. The verse is sized to fit above the tallest one. */
export function panelHeight(state: Practice, result: Result): number {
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

/** A tap normally takes the cursor out of the box, and the keyboard closes. */
const keepKeyboard = (event: MouseEvent) => event.preventDefault();

type Props = {
  practice: PracticeControls;
  result: Result;
  last: boolean;
  onNext: () => void;
};

/** The dark card under the sun: whatever can be done next, and little else. */
export function PracticePanel({ practice, result, last, onNext }: Props) {
  const { state } = practice;
  return (
    <section
      className="panel"
      style={{ height: panelHeight(state, result) }}
      aria-label="Practice controls"
    >
      <Controls practice={practice} result={result} last={last} onNext={onNext} />
    </section>
  );
}

function Controls({ practice, result, last, onNext }: Props) {
  const { state } = practice;
  const reading = state.level === "Read" && !state.fixing;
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
      Show next word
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
          {reading && canRead() && (
            <button type="button" className="panel-white" onClick={practice.hear}>
              <Speaker />
              {state.heard ? "Hear it again" : "Hear it"}
            </button>
          )}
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
              {reading && canRead() && (
                <button type="button" className="panel-white" onClick={practice.hear}>
                  <Speaker />
                  {state.heard ? "Hear it again" : "Hear it"}
                </button>
              )}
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
              Type the next word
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
              placeholder="Type the next word"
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
            {state.slips.length > 1 ? "Fix those parts" : "Fix that part"}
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
            {last ? "Finish" : "Next card"}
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
