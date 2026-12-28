/** What every kind of practice has around it: the bar at the top, the cards still to come. */
import { X } from "lucide-react";
import type { CSSProperties } from "react";
import { backLabel } from "@/lib/days";
import type { Exercise } from "@/lib/exercises";
import type { Outcome } from "@/lib/sitting";
import { leftLabel } from "@/lib/turns";

/** When the next card is the same verse again. */
const AGAIN: Record<Exercise, string> = {
  Read: "Read it once more",
  Gaps: "Again, with gaps",
  Other: "Again, with other gaps",
  Ending: "Now without the end",
  Beginning: "Now without the start",
  Letters: "Again, with first letters",
  Memory: "Again, from memory",
  Pick: "Now find the words",
  Next: "Now build it",
  Where: "Now, where is it from?",
};

export type Result = {
  /** When it comes back: right now, later today, or the day. */
  back: string;
  byHeart: boolean;
  /** What the button says. */
  button: string;
};

export function resultOf(outcome: Outcome, today: Date): Result {
  const { now, again, left, due } = outcome;
  let back = backLabel(due, today);
  if (now) back = AGAIN[now];
  else if (again) back = "Again in a bit";
  else if (left === 0 && outcome.today > 0) back = leftLabel(outcome.today);
  return {
    back,
    // Said only once it is really over for the day.
    byHeart: outcome.byHeart && !again && outcome.today === 0,
    button: now ? "Keep going" : left > 0 ? "Next card" : "Finish",
  };
}

/** The way back, and how far along the sitting is. */
export function PracticeTop(props: { done: number; total: number; onClose: () => void }) {
  const { done, total } = props;
  return (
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
  );
}

const MOST_EDGES = 4;

/** How many cards show behind this one. */
export function edgesFor(left: number): number {
  return Math.min(MOST_EDGES, left - 1);
}

export function CardEdges({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => (
    <span
      key={i}
      className={`edge edge-${MOST_EDGES - count + i + 1}`}
      style={{ "--at": i } as CSSProperties}
      aria-hidden="true"
    />
  ));
}
