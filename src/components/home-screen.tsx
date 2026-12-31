import { ComingBack } from "./coming-back";
import { LevelPicker } from "./level-picker";
import { SideSun, Tally } from "./memible-art";
import { TabTop } from "./ui-kit";
import { VersePreview } from "./verse-words";
import { agoLabel } from "@/lib/days";
import { bundleLine, isShortDayToday, levelFor, type Progress } from "@/lib/plan";
import type { Level } from "@/lib/schedule";
import { leftLabel, turnsLeft, turnsOn } from "@/lib/turns";
import type { Verse } from "@/lib/verses";

const sayIt: Record<Level, string> = {
  Read: "Read it out loud",
  Gaps: "Say it with gaps",
  Letters: "Say it with first letters",
  Memory: "Say it from memory",
};

/** More cards than this and the rest are counted instead of shown. */
const MOST_BEHIND = 4;
/** A short phone hides this many of those, so the gold button stays on screen. */
const HIDDEN_WHEN_SHORT = 2;

function saidLabel(times: number): string {
  return times === 1 ? "Said once" : `Said ${times} times`;
}

/** When it was last said, or how often it is still to come today. */
function whenSaid(verse: Verse, today: Date): string {
  if (!turnsOn(verse, today)) return agoLabel(verse.lastSaid, today);
  return leftLabel(turnsLeft(verse, today));
}

/** Shrinks a long reference so it stays on one line beside the date on a small phone. */
function backSize({ reference: { length } }: Verse): string {
  return `clamp(12px, ${(85 / length).toFixed(1)}vw, 18px)`;
}

type Props = {
  progress: Progress;
  front: Verse;
  /** The rest of today's cards, the next one first. */
  others: Verse[];
  today: Date;
  level: Level;
  /** Part way through this verse, and the next go is tapped, so there is no help to name. */
  isTapped: boolean;
  onLevel: (level: Level) => void;
  onPick: (verse: Verse) => void;
  onStart: () => void;
  onBundle: (verse: Verse) => void;
  /** To all of their verses. */
  onMine: () => void;
};

export function HomeScreen(props: Props) {
  const { progress, front, others, today, level } = props;
  // Shrinks a long reference so it stays on one line at any phone width.
  const length = front.reference.length;
  const referenceSize = `min(47px, ${(590 / length).toFixed(1)}px, ${(146 / length).toFixed(1)}vw)`;
  const welcome = isShortDayToday(progress, today);
  const count = others.length + 1;
  // The next card sits right behind the front one, so the last one is at the top.
  const behind = others.slice(0, MOST_BEHIND).reverse();
  const more = others.length - behind.length;
  const isFull = behind.length === MOST_BEHIND;
  const line = bundleLine(progress, front, today);
  const isNew = front.said === 0 && !front.old;
  return (
    <div className={`home ${welcome ? "is-welcome" : ""} ${isFull ? "is-full" : ""}`}>
      <TabTop
        title={welcome ? "Welcome back" : "Today’s cards"}
        action={
          <button type="button" className="text-link" onClick={props.onMine}>
            My verses
          </button>
        }
      />
      {welcome && (
        <div className="welcome-line">
          <p>
            Just {count} {count === 1 ? "card" : "cards"} today.
            <br />
            The rest can wait.
          </p>
          <SideSun />
        </div>
      )}
      <section className="card-stack" aria-label="Today’s cards">
        {isFull && (
          <p className={`more-cards ${more > 0 ? "" : "only-short"}`}>
            <span className="when-tall">{more}</span>
            <span className="only-short">{more + HIDDEN_WHEN_SHORT}</span> more after these
          </p>
        )}
        {behind.map((verse) => (
          <button
            key={verse.id}
            type="button"
            className="back-card"
            onClick={() => props.onPick(verse)}
          >
            <span className="due-dot" aria-hidden="true" />
            <span className="back-reference" style={{ fontSize: backSize(verse) }}>
              {verse.reference}
            </span>
            <WhenSaid verse={verse} today={today} />
          </button>
        ))}
        <article className="front-card">
          <div className="card-history">
            {front.said > 0 ? (
              <>
                <span className="said-count">
                  <Tally count={front.said} />
                  {saidLabel(front.said)}
                </span>
                <span>{whenSaid(front, today)}</span>
              </>
            ) : (
              <span className="new-pill">{isNew ? "New" : "From before"}</span>
            )}
          </div>
          <div className="card-verse">
            <h2 style={{ fontSize: referenceSize }}>{front.reference}</h2>
            {line && (
              <button type="button" className="bundle-line" onClick={() => props.onBundle(front)}>
                {line}
              </button>
            )}
            <VersePreview key={level} text={front.text} level={level} />
          </div>
          <LevelPicker
            value={level}
            suggested={levelFor(progress, front, today)}
            onChange={props.onLevel}
          />
          <button type="button" className="gold-button" onClick={props.onStart}>
            {props.isTapped ? "Keep going" : sayIt[level]}
          </button>
        </article>
      </section>
      <ComingBack
        verses={progress.verses.filter((verse) => turnsLeft(verse, today) === 0)}
        today={today}
        show={3}
      />
    </div>
  );
}

function WhenSaid({ verse, today }: { verse: Verse; today: Date }) {
  // "Once more" is enough here: the screen already says these are today's.
  const when = whenSaid(verse, today).replace(" today", "");
  if (verse.lastSaid) return <span className="back-ago">{when}</span>;
  return <span className="new-pill">{verse.old ? "From before" : "New"}</span>;
}
