import { ChartColumn, ChevronRight } from "lucide-react";
import { FullSun } from "./memible-art";
import { RowGroup, RowText } from "./rows";
import { ScreenTop } from "./ui-kit";
import { agoLabel, capitalize, parseDay } from "@/lib/days";
import type { Impact, ImpactAnswer } from "@/lib/impact";

const RAYS = Array.from({ length: 28 }, (_, i) => (i % 2 ? "sun" : "shine"));

const shown = (count: number) => count.toLocaleString("en-US");
const shortDay = (day: string) =>
  parseDay(day).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** On You, for the owner only. */
export function ImpactRow(props: { impact: Impact | "notReady"; onOpen: () => void }) {
  const { impact, onOpen } = props;
  const people = impact === "notReady" ? undefined : impact.practised;
  const hint =
    people === undefined
      ? "Not set up yet"
      : `${shown(people)} ${people === 1 ? "person" : "people"} so far`;
  return (
    <button type="button" className="row" onClick={onOpen}>
      <RowText Icon={ChartColumn} title="Impact" hint={hint} />
      <ChevronRight size={20} strokeWidth={2.6} aria-hidden="true" />
    </button>
  );
}

/** What Memible has done for people. Only the owner gets these numbers from the server. */
export function ImpactScreen(props: {
  impact: ImpactAnswer | undefined;
  today: Date;
  isExample: boolean;
  onClose: () => void;
}) {
  const { impact, today, isExample, onClose } = props;
  return (
    <div className="impact-screen">
      <ScreenTop
        title="Impact"
        {...(isExample ? { sub: "Made-up numbers" } : {})}
        closeLabel="Back to You"
        onClose={onClose}
      />
      {impact === "notReady" && (
        <p className="impact-note">
          The database part isn’t set up yet. The steps are in docs/impact.md.
        </p>
      )}
      {typeof impact === "object" && <Numbers impact={impact} today={today} />}
    </div>
  );
}

function Numbers({ impact, today }: { impact: Impact; today: Date }) {
  const { practised, since } = impact;
  const figures: [count: number, label: string][] = [
    [impact.words, impact.words === 1 ? "word said" : "words said"],
    [impact.verses, impact.verses === 1 ? "verse added" : "verses added"],
    [impact.heart, "known by heart"],
    [impact.returned, "came back"],
    [impact.opened, "opened the app"],
    [impact.signedUp, "signed up"],
  ];
  return (
    <>
      <div className="impact-sun">
        <FullSun words={RAYS} isTicked={false} />
        <p>
          <strong>{shown(practised)}</strong>
          <span>
            {practised === 1 ? "person" : "people"} memorizing
            <br />
            Bible verses with Memible
          </span>
        </p>
      </div>
      <dl className="impact-figures">
        {figures.map(([count, label]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{shown(count)}</dd>
          </div>
        ))}
      </dl>
      <Weeks weeks={impact.weeks} />
      {impact.signed.length > 0 && (
        <RowGroup label="Emails">
          {impact.signed.map(({ email, joined, last, confirmed }) => (
            <div key={email} className="row signed">
              <span className="row-text">
                <strong>{email}</strong>
                <span>
                  {confirmed ? "Joined" : "Typed"} {shortDay(joined)}
                  {!confirmed && " · not confirmed"}
                  {last && ` · active ${agoLabel(last, today).toLowerCase()}`}
                </span>
              </span>
            </div>
          ))}
        </RowGroup>
      )}
      <p className="impact-note">
        {since ? `Counting since ${shortDay(since)}. ` : "Nobody has been counted yet. "}
        You aren’t included.
      </p>
    </>
  );
}

/** One column a week. Every column has its number, so there are no lines to read it off. */
function Weeks({ weeks }: Pick<Impact, "weeks">) {
  const most = Math.max(1, ...weeks.map(({ people }) => people));
  return (
    <section className="impact-weeks" aria-labelledby="impact-weeks">
      <h2 id="impact-weeks">People each week</h2>
      <ol>
        {weeks.map(({ monday, people }, i) => {
          const isNow = i === weeks.length - 1;
          const name = isNow ? "this week" : `week of ${shortDay(monday)}`;
          return (
            <li key={monday} className={isNow ? "is-now" : ""}>
              <span className="sr-only">
                {capitalize(name)}: {people}
              </span>
              <span className="column" aria-hidden="true">
                <b>{people > 0 ? shown(people) : ""}</b>
                <i style={{ height: `calc((100% - var(--number)) * ${people / most})` }} />
              </span>
              <span className="week" aria-hidden="true">
                {isNow ? "Now" : i % 2 === 1 ? shortDay(monday) : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
