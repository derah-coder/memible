import { capitalize, dateLabel } from "@/lib/days";
import { comingVerses } from "@/lib/schedule";
import type { Verse } from "@/lib/verses";

type Props = { verses: Verse[]; today: Date; show: number };

/** The next verses to return, as stacked cards that run off the bottom of the screen. */
export function ComingBack({ verses, today, show }: Props) {
  const next = comingVerses(verses, today).slice(0, show);
  if (next.length === 0) return null;
  return (
    <section className="coming">
      <h2>Coming back</h2>
      <ul className={next.length < show ? "is-short" : ""}>
        {next.map((verse) => (
          <li key={verse.id}>
            <span>{verse.reference}</span>
            <span className="coming-date">{capitalize(dateLabel(verse.due, today))}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
