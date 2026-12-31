import { Fragment, useState, type ReactNode } from "react";
import type { Picked } from "./add-screen";
import { NoInternet, ScreenTop, TogetherPicker } from "./ui-kit";
import { useVerses } from "@/hooks/use-bible";
import { placeOf, versesIn, type BibleVerse } from "@/lib/bible";
import { backLabel, capitalize, dateLabel, dayKey } from "@/lib/days";
import { readyBundles } from "@/lib/picks";
import {
  bundleOf,
  canBeOne,
  isBestAsOne,
  learningDay,
  levelFor,
  nameIn,
  offeredVerse,
  opensAfter,
  timeFor,
  type Progress,
} from "@/lib/plan";
import { isLearning, isWaiting, LEARNED } from "@/lib/schedule";
import { leftLabel, turnsLeft, turnsOn } from "@/lib/turns";
import type { Bundle, Verse } from "@/lib/verses";
import { hiddenWords, openingLetters, splitWord, wordsOf } from "@/lib/words";

type Named = Pick<Bundle, "name" | "mixed">;

/** What's inside a bundle, before it is added. */
export function BundlePreview(props: {
  progress: Progress;
  bundleId: string;
  verb: "Add" | "Start";
  onAdd: (picked: Picked) => void;
  onClose: () => void;
}) {
  const { verb, onAdd, onClose } = props;
  const bundle = readyBundles.find(({ id }) => id === props.bundleId) ?? readyBundles[0];
  const { verses, failed, retry } = useVerses(bundle?.verseIds ?? []);
  const [together, setTogether] = useState<boolean | undefined>();
  if (!bundle) return null;
  if (verses.length === 0) {
    return (
      <div className="bundle-screen">
        <ScreenTop title={bundle.name} closeLabel="Back" onClose={onClose} />
        {failed && <NoInternet onRetry={retry} />}
      </div>
    );
  }
  const cards = props.progress.verses.map(({ id }) => versesIn(id));
  const had = verses.filter(({ id }) => cards.some((card) => card.includes(id)));
  const hasWhole = cards.some((card) => verses.every(({ id }) => card.includes(id)));
  const canChoose = canBeOne(verses) && !hasWhole;
  const isOne = canChoose && (together ?? isBestAsOne(props.progress, verses));
  /** One at a time, the ones they are learning already are not learned again. */
  const fresh = isOne ? verses : verses.filter((verse) => !had.includes(verse));
  const listed = fresh.length > 0 ? fresh : verses;
  const [first, second] = listed;
  return (
    <div className="bundle-screen">
      <ScreenTop
        title={bundle.name}
        sub={
          fresh.length === 0
            ? `You have all ${verses.length} verses.`
            : `${countOf(fresh.length)}, ${timeFor(isOne ? 1 : fresh.length)}${isOne ? "" : hadLine(bundle, had)}`
        }
        closeLabel="Back"
        onClose={onClose}
      />
      {canChoose && <TogetherPicker value={isOne} onChange={setTogether} />}
      <ol className="bundle-cards">
        {first && (
          <NowCard
            title={isOne ? `All ${verses.length} verses` : capitalize(nameIn(bundle, first.id))}
            days={0}
            text={first.text}
            rule={
              fresh.length === 0
                ? ""
                : isOne
                  ? "You learn a verse, add the next, and end up saying it all."
                  : second
                    ? `Say it on ${LEARNED} days and ${nameIn(bundle, second.id)} opens.`
                    : ""
            }
            button={
              fresh.length > 0 && (
                <button
                  type="button"
                  className="gold-button"
                  onClick={() =>
                    onAdd({
                      verses,
                      name: bundle.name,
                      mixed: bundle.mixed,
                      ...(canChoose ? { together: isOne } : {}),
                    })
                  }
                >
                  {verb === "Start" && !isOne
                    ? `Start with ${nameIn(bundle, first.id)}`
                    : `${verb} ${fresh.length === 1 ? "this verse" : `these ${fresh.length} verses`}`}
                </button>
              )
            }
          />
        )}
        {listed.slice(1).map((verse, i) => (
          <Row
            key={verse.id}
            bundle={bundle}
            verse={verse}
            side={i === 0 && !isOne && fresh.length > 0 ? "Next" : ""}
          />
        ))}
      </ol>
    </div>
  );
}

/** How many verses, when a card can be a few in a row. */
const countIn = (cards: Pick<Verse, "id">[]) => cards.flatMap(({ id }) => versesIn(id)).length;

const countOf = (count: number) => (count === 1 ? "1 verse" : `${count} verses`);

/** Which ones are left out, because they are learning them already. */
function hadLine(bundle: Named, had: BibleVerse[]): string {
  const [first] = had;
  if (!first) return "";
  return `. You have ${had.length === 1 ? nameIn(bundle, first.id) : `${had.length} already`}.`;
}

/** A bundle part way: learned verses, the one being learned, then the ones waiting. */
export function BundleProgress(props: {
  progress: Progress;
  verse: Verse;
  today: Date;
  onSay: (verse: Verse) => void;
  /** Makes one card of all of them. */
  onTogether: (bundle: Bundle) => void;
  onClose: () => void;
}) {
  const { progress, today } = props;
  const bundle = bundleOf(progress, props.verse.id);
  if (!bundle) return null;
  const verses = bundle.verseIds.flatMap(
    (id) => progress.verses.find((verse) => verse.id === id) ?? [],
  );
  const now = verses.find(isLearning) ?? verses.find(isWaiting);
  const learned = verses.filter((verse) => !isWaiting(verse) && !isLearning(verse));
  const later = verses.filter((verse) => verse !== now && !learned.includes(verse));
  const next = now && opensAfter(progress, now.id);
  // One that opened today can be started today, or left for tomorrow.
  const left = now ? turnsLeft(now, today) : 0;
  const started = now && turnsOn(now, today) !== undefined;
  const ready =
    now &&
    !isWaiting(now) &&
    (left > 0 || now.due <= dayKey(today) || now.id === offeredVerse(progress, today)?.id);
  const then = started ? ` ${leftLabel(left)}.` : next ? ` Then ${next} opens.` : "";
  return (
    <div className="bundle-screen">
      <ScreenTop
        title={bundle.name}
        sub={
          learned.length > 0
            ? `${countIn(learned)} of ${countIn(verses)} verses learned`
            : `${countIn(verses)} verses, ${timeFor(verses.length)}`
        }
        closeLabel="Back"
        onClose={props.onClose}
      />
      <ol className="bundle-cards">
        {learned.map((verse) => (
          <Row
            key={verse.id}
            bundle={bundle}
            verse={verse}
            side={`Back ${dateLabel(verse.due, today)}`}
            learned
          />
        ))}
        {now && (
          <NowCard
            title={capitalize(nameIn(bundle, now.id))}
            days={now.said}
            text={now.text}
            covered={hiddenWords(wordsOf(now.text), levelFor(progress, now, today))}
            rule={
              isWaiting(now)
                ? "Opens once your other new verse is learned."
                : ready
                  ? `Day ${learningDay(now, today)} of ${LEARNED}.${then}`
                  : now.said === 0
                    ? `Starts ${dateLabel(now.due, today)}.`
                    : `Day ${now.said} of ${LEARNED} is done. ${backLabel(now.due, today)}.`
            }
            button={
              ready && (
                <button type="button" className="gold-button" onClick={() => props.onSay(now)}>
                  Say{" "}
                  {!bundle.mixed
                    ? nameIn(bundle, now.id)
                    : versesIn(now.id).length > 1
                      ? "these verses"
                      : "this verse"}
                </button>
              )
            }
          />
        )}
        {later.map((verse, i) => (
          <Row key={verse.id} bundle={bundle} verse={verse} side={i === 0 ? "Next" : ""} />
        ))}
      </ol>
      {!bundle.mixed && canBeOne(verses) && (
        <button type="button" className="quiet-link" onClick={() => props.onTogether(bundle)}>
          Learn them all together
        </button>
      )}
    </div>
  );
}

function Row(props: { bundle: Named; verse: BibleVerse | Verse; side: string; learned?: boolean }) {
  const { bundle, verse, side, learned = false } = props;
  return (
    <li className={`bundle-row ${learned ? "is-learned" : ""}`}>
      {bundle.mixed ? (
        <span>{verse.reference}</span>
      ) : (
        <>
          <span>{placeOf(verse.id).verse}</span>
          <span>{openingLetters(verse.text, 17)}</span>
        </>
      )}
      <span className="bundle-side">{side}</span>
    </li>
  );
}

function NowCard(props: {
  title: string;
  days: number;
  text: string;
  covered?: Set<number>;
  rule: string;
  button: ReactNode;
}) {
  const { title, days, text, covered, rule, button } = props;
  const words = wordsOf(text);
  const size = text.length < 60 ? "is-short" : text.length < 90 ? "" : "is-long";
  return (
    <li className="now-card" aria-current="step">
      <div className="now-top">
        <span>{title}</span>
        <span className="days" role="img" aria-label={`${days} of ${LEARNED} days done`}>
          {Array.from({ length: LEARNED }, (_, i) => (
            <i key={i} className={i < days ? "is-done" : i === days ? "is-next" : ""} />
          ))}
        </span>
      </div>
      <p className={`now-text ${size}`}>
        {words.map((word, i) => {
          const { first, rest, end } = splitWord(word);
          if (!covered?.has(i)) return <Fragment key={i}>{word} </Fragment>;
          return (
            <Fragment key={i}>
              <span className="now-bar" style={{ width: `${(first + rest).length * 0.44}em` }}>
                <span className="sr-only">blank</span>
              </span>
              {end}{" "}
            </Fragment>
          );
        })}
      </p>
      <p className="now-rule">{rule}</p>
      {button}
    </li>
  );
}
