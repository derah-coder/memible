import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { AskTop } from "./ask-top";
import { BundleArt } from "./bundle-art";
import { FoundVerses } from "./found-verses";
import { ActionBar, NoInternet, Tick, TogetherPicker } from "./ui-kit";
import { useFind } from "@/hooks/use-find";
import { loadBook, referenceFor, versesIn, type BibleVerse } from "@/lib/bible";
import { newTestament, oldTestament, type Book } from "@/lib/books";
import { canBeOne, isBestAsOne, isPassage, timeFor, type Progress } from "@/lib/plan";
import { ideas, readyBundles } from "@/lib/picks";
import { useChapter } from "@/hooks/use-bible";

export type Picked = {
  verses: BibleVerse[];
  name: string;
  mixed: boolean;
  /** Learned as one card or not, when they were asked. */
  together?: boolean;
  /** Several cards, when some of them are a few verses in a row. */
  cards?: BibleVerse[][];
};

type Props = {
  progress: Progress;
  /** What the gold button says before "3 verses". */
  verb: "Add" | "Start";
  /** Asking and bundles are left out when picking old verses. */
  onlyVerses?: boolean;
  onPick: (picked: Picked) => void;
  onBundle: (id: string) => void;
  onClose: () => void;
};

/** One place for every way to add: say what you need, choose a book and chapter, or a bundle. */
export function AddScreen(props: Props) {
  const { progress, verb, onlyVerses = false, onPick, onBundle, onClose } = props;
  const [book, setBook] = useState<Book | undefined>();
  const [chapter, setChapter] = useState<number | undefined>();
  const [open, setOpen] = useState<"book" | "chapter" | undefined>();
  const [picks, setPicks] = useState<BibleVerse[]>([]);
  /** Their own choice. Until then, a few short verses go together. */
  const [together, setTogether] = useState<boolean | undefined>();
  const { verses, failed, retry } = useChapter(book?.code, chapter);
  const [typed, setTyped] = useState("");
  const finding = useFind(
    progress.verses.flatMap(({ id }) => versesIn(id)),
    picks,
  );
  const { step } = finding;
  const isOpen = step === "open";
  /** Once they are in a book, the blue top folds up so the list has the screen. */
  const isFolded = onlyVerses || (isOpen && (open !== undefined || chapter !== undefined));
  const isFinding = step === "found" || step === "others";

  const has = (id: string) => picks.some((verse) => verse.id === id);
  const toggle = (verse: BibleVerse) =>
    setPicks((now) => {
      const rest = now.filter(({ id }) => id !== verse.id);
      return rest.length < now.length ? rest : [...now, verse];
    });
  const all = verses.length > 0 && verses.every((verse) => has(verse.id));
  const toggleAll = () => {
    const others = picks.filter((verse) => !verses.some(({ id }) => id === verse.id));
    setPicks(all ? others : [...others, ...verses]);
  };
  const chosen = inOrder(picks);
  /** A few in a row that the AI found together are one card, next to the others. */
  const cards = finding.picked.map(({ verses }) => verses);
  const hasPassage = !onlyVerses && cards.length > 1 && cards.some(({ length }) => length > 1);
  const canChoose = !onlyVerses && !hasPassage && canBeOne(chosen);
  const isOne = canChoose && (together ?? isBestAsOne(progress, chosen));

  // One gold button at a time: while Find verses shows, the picks wait for the answer.
  const canAddAll = step === "found" && picks.length === 0 && finding.shown.length > 1;
  const hasBar =
    picks.length > 0 && !open && (isFinding || (isOpen && (isFolded || typed.trim() === "")));
  /** What an idea is called is a good name for its verses. What someone wrote is never kept. */
  const idea = ideas.find(({ words }) => words === finding.text)?.label;
  const pickedNow = (): Picked => {
    const picked = pickedOf(chosen, verses);
    const isIdea = idea && picked.mixed && chosen.every(({ id }) => finding.found.includes(id));
    return {
      ...picked,
      ...(isIdea ? { name: idea } : {}),
      ...(canChoose ? { together: isOne } : {}),
      ...(hasPassage ? { cards } : {}),
    };
  };
  /** Everything that shows, in one tap. */
  const allShown = (): Picked => {
    const shown = finding.shown.map(({ verses }) => verses);
    return { verses: shown.flat(), name: idea ?? "Your verses", mixed: true, cards: shown };
  };

  return (
    <div className={`add-screen is-${step} ${isFolded ? "is-folded" : ""}`}>
      <AskTop
        title={onlyVerses ? "Find a verse" : "Add verses"}
        closeLabel={onlyVerses ? "Back" : "Back to today’s cards"}
        onClose={onClose}
        finding={onlyVerses ? undefined : finding}
        typed={typed}
        onType={setTyped}
        onAsk={(words) => {
          setTyped(words);
          finding.ask(words);
        }}
        isFolded={isFolded}
        onUnfold={
          !onlyVerses && isFolded && chapter
            ? () => {
                setBook(undefined);
                setChapter(undefined);
                setOpen(undefined);
              }
            : undefined
        }
      />

      {isFinding && (
        <FoundVerses
          finding={finding}
          picks={picks.map(({ id }) => id)}
          onToggle={(verses) => {
            const ids = verses.map(({ id }) => id);
            const rest = picks.filter(({ id }) => !ids.includes(id));
            setPicks(ids.every(has) ? rest : [...rest, ...verses]);
          }}
        />
      )}
      {!isFinding && (
        // While it looks, this slides away under the blue.
        <div className="add-more" inert={!isOpen}>
          {!isFolded && <h2>Or find it yourself</h2>}
          <div className="fields">
            <button
              type="button"
              className="field"
              aria-expanded={open === "book"}
              aria-label={`Book: ${book?.name ?? "not chosen"}`}
              onClick={() => setOpen(open === "book" ? undefined : "book")}
            >
              <span className={book ? "" : "hint"}>{book?.name ?? "Book"}</span>
              <ChevronDown size={20} strokeWidth={2.8} />
            </button>
            <button
              type="button"
              className="field"
              aria-expanded={open === "chapter"}
              aria-label={`Chapter: ${chapter ?? "not chosen"}`}
              onClick={() => setOpen(open === "chapter" ? undefined : book ? "chapter" : "book")}
            >
              <span className={chapter ? "" : "hint"}>{chapter ?? "Chapter"}</span>
              <ChevronDown size={20} strokeWidth={2.8} />
            </button>

            {open === "book" && (
              <div className="menu menu-books" role="group" aria-label="Books of the Bible">
                {[
                  { title: "Old Testament", list: oldTestament },
                  { title: "New Testament", list: newTestament },
                ].map(({ title, list }) => (
                  <div key={title}>
                    <h2>{title}</h2>
                    {list.map((one) => (
                      <button
                        key={one.code}
                        type="button"
                        aria-pressed={one === book}
                        onClick={() => {
                          void loadBook(one.code).catch(() => undefined); // A head start.
                          setBook(one);
                          setChapter(one.chapters === 1 ? 1 : undefined);
                          setOpen(one.chapters === 1 ? undefined : "chapter");
                        }}
                      >
                        {one.name}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
            {open === "chapter" && book && (
              <div className="menu menu-chapters" role="group" aria-label="Chapters">
                {Array.from({ length: book.chapters }, (_, i) => i + 1).map((number) => (
                  <button
                    key={number}
                    type="button"
                    aria-pressed={number === chapter}
                    onClick={() => {
                      setChapter(number);
                      setOpen(undefined);
                    }}
                  >
                    {number}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!isFolded && picks.length === 0 && <Bundles onBundle={onBundle} />}
        </div>
      )}

      {isOpen && chapter && failed && <NoInternet onRetry={retry} />}
      {isOpen && chapter && verses.length > 0 && (
        <section className="verse-list" aria-label="Verses">
          <div className="verse-list-top">
            <span>Tap one or more</span>
            <button type="button" className="text-link" onClick={toggleAll}>
              {all ? "Clear all" : `Pick all ${verses.length}`}
            </button>
          </div>
          {verses.map((verse) => (
            <button
              key={verse.id}
              type="button"
              className="verse-row"
              aria-pressed={has(verse.id)}
              onClick={() => toggle(verse)}
            >
              <span className="verse-number">{verse.id.split(".")[2]}</span>
              <span className="verse-text">{verse.text}</span>
              <Tick on={has(verse.id)} />
            </button>
          ))}
        </section>
      )}

      {(canAddAll || hasBar) && (
        <ActionBar>
          {canAddAll ? (
            <>
              <p className="bar-line">
                <span>Learn one at a time</span>
                <span>{timeFor(finding.shown.length)}</span>
              </p>
              <button type="button" className="gold-button" onClick={() => onPick(allShown())}>
                {verb} all {finding.shown.length}
              </button>
            </>
          ) : (
            <>
              <p className="bar-line" aria-live="polite">
                <span>{summaryOf(chosen)}</span>
                {chosen.length > 1 && !onlyVerses && (
                  <span>{timeFor(isOne ? 1 : hasPassage ? cards.length : chosen.length)}</span>
                )}
              </p>
              {canChoose && <TogetherPicker value={isOne} onChange={setTogether} />}
              <button type="button" className="gold-button" onClick={() => onPick(pickedNow())}>
                {verb} {chosen.length === 1 ? "this verse" : `${chosen.length} verses`}
              </button>
            </>
          )}
        </ActionBar>
      )}
    </div>
  );
}

function Bundles({ onBundle }: { onBundle: (id: string) => void }) {
  return (
    <section className="bundles" aria-label="Bundles">
      <h2>Or start a bundle</h2>
      <ul className="bundle-shelf">
        {readyBundles.map(({ id, name, verseIds }) => (
          <li key={id}>
            <button type="button" onClick={() => onBundle(id)}>
              <BundleArt id={id} />
              <strong>{name}</strong>
              <span>{verseIds.length} verses</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const chapterOf = (id: string) => id.split(".").slice(0, 2).join(".");
const numberOf = (id: string) => Number(id.split(".")[2]);

/** Chapters in the order they were chosen, verses in the order of the Bible. */
function inOrder(picks: BibleVerse[]): BibleVerse[] {
  const chapters = [...new Set(picks.map(({ id }) => chapterOf(id)))];
  return [...picks].sort(
    (a, b) =>
      chapters.indexOf(chapterOf(a.id)) - chapters.indexOf(chapterOf(b.id)) ||
      numberOf(a.id) - numberOf(b.id),
  );
}

function summaryOf(chosen: BibleVerse[]): string {
  return [...new Set(chosen.map(({ id }) => chapterOf(id)))]
    .map((chapter) => {
      const [code = "", number = "1"] = chapter.split(".");
      const mine = chosen.filter(({ id }) => chapterOf(id) === chapter);
      return referenceFor(
        code,
        Number(number),
        mine.map(({ id }) => numberOf(id)),
      );
    })
    .join(", ");
}

function pickedOf(verses: BibleVerse[], chapter: BibleVerse[]): Picked {
  const passage = isPassage(verses.map(({ id }) => id));
  const summary = summaryOf(verses);
  const chapterName = summary.split(":")[0] ?? summary;
  // A whole chapter is called "Psalm 34", not "Psalm 34:1–22".
  const whole =
    passage &&
    verses.length > 1 &&
    verses.length === chapter.length &&
    verses[0]?.id === chapter[0]?.id;
  const tooLong = !passage && summary.length > 21;
  const oneChapter = new Set(verses.map(({ id }) => chapterOf(id))).size === 1;
  return {
    verses,
    mixed: !passage,
    name: !oneChapter ? "Your verses" : whole || tooLong ? chapterName : summary,
  };
}
