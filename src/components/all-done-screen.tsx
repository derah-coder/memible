import { ComingBack } from "./coming-back";
import { FullSun, PassageSun } from "./memible-art";
import { RemindPill } from "./remind-screen";
import { backLabel, dateLabel, dayKey } from "@/lib/days";
import { bundleOf, nameIn, offeredVerse, wordsSaid, type Progress } from "@/lib/plan";
import { comingVerses } from "@/lib/schedule";
import { extraTurns } from "@/lib/turns";
import type { Verse } from "@/lib/verses";
import { wordsOf } from "@/lib/words";

/** Rays for a day when nothing was due, so the sun is never bare. */
const QUIET_DAY = Array.from({ length: 28 }, (_, i) => (i % 2 ? "sun" : "shine"));

/** Something to beat, and never something lost. */
function wordsLine({ words, best }: ReturnType<typeof wordsSaid>): string {
  const count = `${words} ${words === 1 ? "word" : "words"}`;
  if (best === 0) return `${count} today`;
  return words > best ? `${count}, your best day yet` : `${count} today. Your best is ${best}.`;
}

type Props = {
  progress: Progress;
  today: Date;
  /** Nothing when there is no verse to say yet. */
  onMore: (() => void) | undefined;
  onStart: (verse: Verse) => void;
  onLeave: (verse: Verse) => void;
  /** The time of the daily reminder, when it is on. */
  reminder: string | undefined;
  /** Nothing once they have chosen, or when this phone can't. */
  onRemind: (() => void) | undefined;
  /** To all of their verses. */
  onMine: () => void;
};

export function AllDoneScreen(props: Props) {
  const { progress, today, onMore, onStart, onLeave, reminder, onRemind } = props;
  const todayKey = dayKey(today);
  const said = progress.verses.filter((verse) => verse.lastSaid === todayKey);
  const words = said.flatMap((verse) => wordsOf(verse.text));
  const next = comingVerses(progress.verses, today)[0];
  const offered = offeredVerse(progress, today);
  const bundle = offered && bundleOf(progress, offered.id);
  const count = wordsSaid(progress, today);
  return (
    <div className={`all-done ${offered ? "has-next" : ""}`}>
      <button type="button" className="text-link to-mine" onClick={props.onMine}>
        My verses
      </button>
      <FullSun
        words={words.length > 0 ? words : QUIET_DAY}
        extra={extraTurns(progress.verses, today)}
      />
      <h1>All done for today</h1>
      {offered ? (
        <div className="next-verse">
          <span className="edge-card" aria-hidden="true" />
          <span className="edge-card" aria-hidden="true" />
          <span className="edge-card" aria-hidden="true" />
          <section>
            <h2>{offered.reference}</h2>
            <p>Your next verse is open</p>
            <button type="button" className="gold-button" onClick={() => onStart(offered)}>
              Start {bundle && !bundle.mixed ? nameIn(bundle, offered.id) : "this verse"}
            </button>
            <button type="button" className="panel-link" onClick={() => onLeave(offered)}>
              Leave it for tomorrow
            </button>
          </section>
        </div>
      ) : (
        <>
          {next && (
            <p className="see-you">
              See you {dateLabel(next.due, today)}
              {reminder && ` at ${reminder}`}
            </p>
          )}
          {next && onRemind && <RemindPill onOpen={onRemind} />}
          {onMore && (
            <button type="button" className="gold-button" onClick={onMore}>
              Keep going
            </button>
          )}
          {count.words > 0 && <p className="words-line">{wordsLine(count)}</p>}
          <ComingBack verses={progress.verses} today={today} show={4} />
        </>
      )}
    </div>
  );
}

/** A whole passage is learned, and its verses are now one card. */
export function BundleDoneScreen(props: {
  verse: Verse;
  today: Date;
  last: boolean;
  onNext: () => void;
}) {
  const { verse, today, last, onNext } = props;
  const [from = 1, to = from] = (verse.id.split(".")[2] ?? "").split("-").map(Number);
  const length = verse.reference.length;
  return (
    <div className="bundle-done">
      <PassageSun verses={to - from + 1} />
      <div className="joined-cards">
        <span className="edge-card" aria-hidden="true" />
        <span className="edge-card" aria-hidden="true" />
        <span className="edge-card" aria-hidden="true" />
        <span className="edge-card" aria-hidden="true" />
        <section>
          <h1 style={{ fontSize: `min(58px, ${(151 / length).toFixed(1)}vw, ${590 / length}px)` }}>
            {verse.reference}
          </h1>
          <p className="joined-line">All {to - from + 1} verses, now one card</p>
          <p className="joined-date">{backLabel(verse.due, today)}</p>
          <button type="button" className="panel-next" onClick={onNext}>
            {last ? "Finish" : "Next card"}
          </button>
        </section>
      </div>
    </div>
  );
}
