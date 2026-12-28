import { Check, Eye, X } from "lucide-react";
import type { CSSProperties } from "react";
import { LevelPicker } from "./level-picker";
import { HalfSun } from "./memible-art";
import { VerseWords } from "./verse-words";
import { dateLabel, nextReview, suggestedLevel, type Level } from "@/lib/schedule";
import type { Verse } from "@/lib/verses";

/** Panel heights before and after the verse is shown. */
const PANEL = 108;
const PANEL_CHECKED = 190;
const MOST_EDGES = 4;

type Props = {
  verse: Verse;
  today: Date;
  level: Level;
  checked: boolean;
  missed: boolean;
  position: number;
  total: number;
  /** Cards still to say after this one. */
  left: number;
  onLevel: (level: Level) => void;
  onShow: () => void;
  onMissed: () => void;
  onNext: () => void;
  onClose: () => void;
  onType: () => void;
};

export function PracticeScreen(props: Props) {
  const { verse, today, level, checked, missed, position, total, left } = props;
  const words = verse.text.split(" ");
  const back = dateLabel(nextReview(verse, missed, today).due, today);
  const edges = Math.min(MOST_EDGES, left);
  const reading = level === "Read";
  return (
    <div className="practice">
      <header className="practice-top">
        <button
          type="button"
          className="close"
          aria-label="Back to today’s cards"
          onClick={props.onClose}
        >
          <X size={26} strokeWidth={2.6} />
        </button>
        <span>
          {position} of {total}
        </span>
      </header>
      <h1>{verse.reference}</h1>
      <div className="practice-sub">
        {checked ? (
          <p className="question">Did you get every word?</p>
        ) : (
          <LevelPicker
            value={level}
            suggested={suggestedLevel(verse.said)}
            onChange={props.onLevel}
          />
        )}
      </div>
      <VerseWords
        words={words}
        level={level}
        shown={checked}
        spare={checked ? 0 : PANEL_CHECKED - PANEL}
      />
      <div className="deck" style={{ "--edges": edges } as CSSProperties}>
        <button
          type="button"
          className="sun-button"
          disabled={checked}
          aria-label={checked ? "Verse finished" : reading ? "Done" : "Show it"}
          onClick={props.onShow}
        >
          <HalfSun words={words} checked={checked} />
          <span className="sun-mark">
            {checked || reading ? <Check strokeWidth={3} /> : <Eye strokeWidth={2.4} />}
            {!checked && (reading ? "Done" : "Show it")}
          </span>
        </button>
        {Array.from({ length: edges }, (_, i) => (
          <span
            key={i}
            className={`edge edge-${MOST_EDGES - edges + i + 1}`}
            style={{ "--at": i } as CSSProperties}
            aria-hidden="true"
          />
        ))}
        <section
          className="panel"
          style={{ height: checked ? PANEL_CHECKED : PANEL }}
          aria-label="Practice controls"
        >
          {checked ? (
            <>
              <h2 aria-live="polite">
                {back === "tomorrow" ? "Back tomorrow" : `Back on ${back}`}
              </h2>
              <button type="button" className="next-button" onClick={props.onNext}>
                {left === 0 ? "Finish" : "Next card"}
              </button>
              <button type="button" className="missed-button" onClick={props.onMissed}>
                {missed ? "I knew it" : "I missed a word"}
              </button>
            </>
          ) : (
            <button type="button" className="type-button" onClick={props.onType}>
              Type it instead
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
