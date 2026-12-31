import type { CSSProperties } from "react";
import { RisingSun } from "./memible-art";
import { TabTop } from "./ui-kit";
import { dayKey, parseDay } from "@/lib/days";
import type { Progress } from "@/lib/plan";
import { allWords, lastDays, onStairs, STAIRS } from "@/lib/reached";

const spell = (count: number) => count.toLocaleString("en-US");
const plural = (count: number, one: string) => `${spell(count)} ${one}${count === 1 ? "" : "s"}`;

/** How far they have come. Nothing here ever scolds: a day without words is just a small dot. */
export function ProgressScreen({ progress, today }: { progress: Progress; today: Date }) {
  const stairs = onStairs(progress.verses);
  const verses = stairs.reduce((sum, count) => sum + count, 0);
  const heart = stairs.at(-1) ?? 0;
  const words = allWords(progress.wordsByDay);
  return (
    <div className="progress-screen">
      <TabTop title="Progress" />
      <RisingSun />
      <div className="reached">
        <Total count={verses} label={verses === 1 ? "verse" : "verses"} />
        <Total count={heart} label="by heart" />
        <Total count={words} label={words === 1 ? "word said" : "words said"} />
      </div>
      <section className="stairs">
        <h2>How long they stay</h2>
        <ol>
          {STAIRS.map((name, i) => (
            <li key={name} aria-label={`${name}: ${plural(stairs[i] ?? 0, "verse")}`}>
              {(stairs[i] ?? 0) > 0 && <strong>{stairs[i]}</strong>}
              <span className="stair" />
              <span>{name}</span>
            </li>
          ))}
        </ol>
      </section>
      <Week progress={progress} today={today} />
    </div>
  );
}

function Total({ count, label }: { count: number; label: string }) {
  const number = spell(count);
  return (
    <p>
      <strong style={{ fontSize: `min(34px, ${(48 / number.length).toFixed(1)}vw)` }}>
        {number}
      </strong>
      <span>{label}</span>
    </p>
  );
}

/** Left out after a week away, instead of showing an empty one. */
function Week({ progress, today }: { progress: Progress; today: Date }) {
  const days = lastDays(progress.wordsByDay, today);
  const most = Math.max(...days.map(({ words }) => words));
  if (most === 0) return null;
  const todayKey = dayKey(today);
  const best = days.map(({ words }) => words).lastIndexOf(most);
  return (
    <section className="week">
      <h2>Words this week</h2>
      <ol>
        {days.map(({ day, words }, i) => {
          const isToday = day === todayKey;
          const name = parseDay(day).toLocaleDateString("en-US", { weekday: "short" });
          return (
            <li
              key={day}
              className={isToday ? "is-today" : ""}
              aria-label={`${isToday ? "Today" : name}: ${plural(words, "word")}`}
            >
              {words > 0 && (isToday || i === best) && <strong>{spell(words)}</strong>}
              <span
                className={`day-bar ${words === 0 ? "is-empty" : ""}`}
                style={{ "--share": words / most } as CSSProperties}
              />
              <span>{isToday ? "Today" : name}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
