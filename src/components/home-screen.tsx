import type { ReactNode } from "react";
import { ComingBack } from "./coming-back";
import { LevelPicker } from "./level-picker";
import { Tally } from "./memible-art";
import { VersePreview } from "./verse-words";
import { agoLabel, suggestedLevel, type Level } from "@/lib/schedule";
import type { Verse } from "@/lib/verses";

const sayIt: Record<Level, string> = {
  Read: "Read it out loud",
  Gaps: "Say it with gaps",
  Letters: "Say it with first letters",
  Memory: "Say it from memory",
};

function saidLabel(times: number): string {
  if (times === 0) return "New";
  return times === 1 ? "Said once" : `Said ${times} times`;
}

type Props = {
  nav: ReactNode;
  front: Verse;
  behind: Verse[];
  verses: Verse[];
  today: Date;
  level: Level;
  onLevel: (level: Level) => void;
  onPick: (verse: Verse) => void;
  onStart: () => void;
};

export function HomeScreen(props: Props) {
  const { nav, front, behind, verses, today, level, onLevel, onPick, onStart } = props;
  // Shrinks a long reference so it stays on one line at any phone width.
  const length = front.reference.length;
  const referenceSize = `min(47px, ${(590 / length).toFixed(1)}px, ${(151 / length).toFixed(1)}vw)`;
  return (
    <div className="home">
      <header className="topbar">
        <h1>Today’s cards</h1>
        {nav}
      </header>
      <section className="card-stack" aria-label="Today’s cards">
        {behind.map((verse) => (
          <button key={verse.id} type="button" className="back-card" onClick={() => onPick(verse)}>
            <span className="due-dot" aria-hidden="true" />
            <span className="back-reference">{verse.reference}</span>
            <span className="back-ago">{agoLabel(verse.lastSaid, today)}</span>
          </button>
        ))}
        <article className="front-card">
          <div className="card-history">
            <span className="said-count">
              {front.said > 0 && <Tally count={front.said} />}
              {saidLabel(front.said)}
            </span>
            {front.said > 0 && <span>{agoLabel(front.lastSaid, today)}</span>}
          </div>
          <div className="card-verse">
            <h2 style={{ fontSize: referenceSize }}>{front.reference}</h2>
            <VersePreview text={front.text} level={level} />
          </div>
          <LevelPicker value={level} suggested={suggestedLevel(front.said)} onChange={onLevel} />
          <button type="button" className="gold-button" onClick={onStart}>
            {sayIt[level]}
          </button>
        </article>
      </section>
      <ComingBack verses={verses} today={today} show={3} />
    </div>
  );
}
