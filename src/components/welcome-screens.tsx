import type { Picked } from "./add-screen";
import { Sunrise } from "./memible-art";
import { ActionBar, NoInternet, ScreenTop, Tick } from "./ui-kit";
import { useVerses } from "@/hooks/use-bible";
import type { BibleVerse } from "@/lib/bible";
import { firstVerses, wellKnown } from "@/lib/picks";
import { openingWords } from "@/lib/words";

/** The splash stays put and its words change. */
export function WelcomeScreen(props: {
  onFirst: () => void;
  onOld: () => void;
  /** Left out until backup is set up. */
  onRestore?: (() => void) | undefined;
}) {
  return (
    <div className="welcome">
      <Sunrise still />
      {props.onRestore && (
        <button type="button" className="top-pill used-before" onClick={props.onRestore}>
          <span>I’ve used Memible</span>
        </button>
      )}
      <section>
        <h1>
          Keep the verses
          <br />
          you learn
        </h1>
        <button type="button" className="gold-button" onClick={props.onFirst}>
          Pick my first verse
        </button>
        <button type="button" className="panel-link" onClick={props.onOld}>
          Bring back old verses
        </button>
      </section>
    </div>
  );
}

export function FirstVerseScreen(props: {
  onPick: (verse: BibleVerse) => void;
  onFind: () => void;
  onClose: () => void;
}) {
  const { verses, failed, retry } = useVerses(firstVerses);
  return (
    <div className="first-screen">
      <ScreenTop title="Pick your first verse" closeLabel="Back" isStep onClose={props.onClose} />
      <ul className="first-cards">
        {verses.map((verse) => (
          <li key={verse.id}>
            <button type="button" onClick={() => props.onPick(verse)}>
              <span>{verse.reference}</span>
              <strong>{verse.text}</strong>
            </button>
          </li>
        ))}
      </ul>
      {failed && <NoInternet onRetry={retry} isNew />}
      <button type="button" className="quiet-link" onClick={props.onFind}>
        Find another verse
      </button>
    </div>
  );
}

/** Verses from before Memible. One comes back each day, tried from memory. */
export function OldVersesScreen(props: {
  /** Added with "Find another verse". */
  found: BibleVerse[];
  picks: string[];
  onPicks: (picks: string[]) => void;
  onFind: () => void;
  onPick: (picked: Picked) => void;
  onClose: () => void;
}) {
  const { found, picks, onPicks } = props;
  const { verses, failed, retry } = useVerses(wellKnown);
  const list = [...found, ...verses.filter(({ id }) => !found.some((one) => one.id === id))];
  const isOn = (id: string) => picks.includes(id);
  const toggle = (id: string) =>
    onPicks(isOn(id) ? picks.filter((one) => one !== id) : [...picks, id]);
  const chosen = list.filter(({ id }) => isOn(id));
  return (
    <div className="old-screen">
      <ScreenTop
        title="Bring back old verses"
        sub="Tap any you’ve learned before"
        closeLabel="Back"
        isStep
        onClose={props.onClose}
      />
      {failed && <NoInternet onRetry={retry} isNew />}
      <section className="verse-list" aria-label="Verses you may know">
        {list.map((verse) => (
          <button
            key={verse.id}
            type="button"
            className="old-row"
            aria-pressed={isOn(verse.id)}
            onClick={() => toggle(verse.id)}
          >
            <span className="old-words">
              <strong>{verse.reference}</strong>
              {/* Enough to jog a memory without giving the verse away. */}
              <span>{openingWords(verse.text, 5)}</span>
            </span>
            <Tick on={isOn(verse.id)} />
          </button>
        ))}
        <button type="button" className="quiet-link" onClick={props.onFind}>
          Find another verse
        </button>
      </section>
      {chosen.length > 0 && (
        <ActionBar>
          <p className="bar-note" aria-live="polite">
            {chosen.length === 1 ? "See how much you remember" : "One comes back each day"}
          </p>
          <button
            type="button"
            className="gold-button"
            onClick={() => props.onPick({ verses: chosen, name: "", mixed: true })}
          >
            Bring back {chosen.length === 1 ? "this verse" : `${chosen.length} verses`}
          </button>
        </ActionBar>
      )}
    </div>
  );
}
