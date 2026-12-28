import { dateLabel } from "@/lib/schedule";
import { dayKey, type Verse } from "@/lib/verses";

type Props = { verses: Verse[]; today: Date; show: number };

/** The next verses to return, as stacked cards that run off the bottom of the screen. */
export function ComingBack({ verses, today, show }: Props) {
  const todayKey = dayKey(today);
  const next = verses
    .filter((verse) => verse.due > todayKey)
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, show);
  if (next.length === 0) return null;
  return (
    <section className="coming">
      <h2>Coming back</h2>
      <ul>
        {next.map((verse) => (
          <li key={verse.id}>
            <span>{verse.reference}</span>
            <span className="coming-date">{dateLabel(verse.due, today)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
