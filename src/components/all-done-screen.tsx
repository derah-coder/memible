import type { ReactNode } from "react";
import { ComingBack } from "./coming-back";
import { FullSun } from "./memible-art";
import { dateLabel } from "@/lib/schedule";
import { dayKey, type Verse } from "@/lib/verses";

/** Rays for a day when nothing was due, so the sun is never bare. */
const QUIET_DAY = Array.from({ length: 28 }, (_, i) => (i % 2 ? "sun" : "shine"));

export function AllDoneScreen(props: { nav: ReactNode; verses: Verse[]; today: Date }) {
  const { nav, verses, today } = props;
  const todayKey = dayKey(today);
  const said = verses.filter((verse) => verse.lastSaid === todayKey && verse.due > todayKey);
  const words = said.flatMap((verse) => verse.text.split(" "));
  const next = verses.map((verse) => verse.due).sort()[0];
  return (
    <div className="all-done">
      <header className="topbar">{nav}</header>
      <FullSun words={words.length > 0 ? words : QUIET_DAY} />
      <h1>All done for today</h1>
      {next && <p className="see-you">See you {dateLabel(next, today)}</p>}
      <ComingBack verses={verses} today={today} show={4} />
    </div>
  );
}
