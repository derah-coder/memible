/**
 * Everything a verse goes through in one day, in order. It starts with a real try, then takes the
 * verse apart, puts it back together with less help each time, and ends from memory. A passage is
 * learned as one piece: each verse in turn, joined to the ones before it.
 */
import { placeOf, referenceFor, tidyQuotes, versesIn } from "./bible";
import { pieceStarts, seedOf, type Exercise } from "./exercises";
import { easier, isLearning, isWaiting } from "./schedule";
import type { Size, Stage, Turns, Verse } from "./verses";
import { wordsOf } from "./words";

/** One time through a verse, or through the part of it from word `from` up to word `to`. */
export type Go = {
  how: Exercise;
  from: number;
  to: number;
  /** For "Grow": this many of its words come from memory, the rest is new. */
  known?: number;
};
type Part = { from: number; to: number };

/** Shorter than this, there is too little to hide in different ways. */
const SHORT = 8;
/** About this many words are learned at a time. */
const BITE = 8;
const MOST_BITES = 4;

/* The parts of a verse */

/** Each verse on a card, for a passage whose verses are known. */
export function versesOf(verse: Pick<Verse, "id" | "ends">): (Part & { id: string })[] {
  const ids = versesIn(verse.id);
  if (ids.length < 2 || verse.ends?.length !== ids.length) return [];
  return ids.map((id, i) => ({ id, from: verse.ends?.[i - 1] ?? 0, to: verse.ends?.[i] ?? 0 }));
}

/** A verse in up to four bites, broken where a reader would breathe. */
function bitesOf(words: string[]): Part[] {
  const count = Math.max(1, Math.min(MOST_BITES, Math.round(words.length / BITE)));
  const starts = pieceStarts(words);
  const cuts = new Set<number>();
  for (let i = 1; i < count; i++) {
    const ideal = (i * words.length) / count;
    const [best] = [...starts].sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal));
    if (best) cuts.add(best);
  }
  const at = [0, ...[...cuts].sort((a, b) => a - b), words.length];
  return at.slice(1).map((to, i) => ({ from: at[i] ?? 0, to }));
}

/* The plan for a day */

/** How well a verse is known, which decides how the day goes. */
export function stageOf(verse: Verse): Stage {
  if (isLearning(verse) || (isWaiting(verse) && !verse.old))
    return verse.said === 0 ? "new" : "learning";
  return "known";
}

/**
 * For one verse. The first is only a place holder: every day opens with the try that sets the
 * return date. The last comes back after all the other verses. "Grow" stands for one go for every
 * bite after the first.
 */
const VERSE: Record<Stage, Record<Size, string>> = {
  new: {
    quick: "Read Pick Gaps Next Letters Memory",
    full: "Read Pick Gaps Grow Next Other Ending Every Beginning Letters Memory First Memory",
    deep: "Read Pick Gaps Grow Next Other Ending Every Beginning Letters Memory First Pick Other Next Beginning Letters First Memory",
  },
  learning: {
    quick: "Gaps Next Ending Letters Memory",
    full: "Gaps Next Every Ending Where Beginning Other Letters Memory First Memory",
    deep: "Gaps Next Every Ending Where Beginning Other Pick Grow Letters Memory First Every Letters First Memory",
  },
  known: {
    quick: "Memory First Every Memory",
    full: "Memory Every Where Ending Next Beginning First Memory",
    deep: "Memory Every Where Ending Next Other Beginning Pick Letters Memory First Memory",
  },
};
/** These need more words than a very short verse has. */
const NEEDS_WORDS: Exercise[] = ["Other", "Every", "Ending", "Beginning"];

/** The same steps in another order each day, so day two isn't day one again. */
function turned<T>(list: T[], seed: number): T[] {
  const at = list.length > 0 ? seed % list.length : 0;
  return [...list.slice(at), ...list.slice(0, at)];
}

function verseGoes(words: string[], stage: Stage, size: Size, seed: number): Go[] {
  const whole = { from: 0, to: words.length };
  const names = VERSE[stage][size].split(" ") as Exercise[];
  const fits = names.filter((how) => words.length >= SHORT || !NEEDS_WORDS.includes(how));
  // A new verse is built up in the same order every time. Later days begin and end the same.
  const end = stage === "learning" ? -4 : -2;
  const goes =
    stage === "new" || size !== "full"
      ? fits
      : [...fits.slice(0, 1), ...turned(fits.slice(1, end), seed), ...fits.slice(end)];
  return goes.flatMap((how): Go[] =>
    how === "Grow"
      ? bitesOf(words)
          .slice(1)
          .map(({ from, to }) => ({ how, from: 0, to, known: from }))
      : [{ how, ...whole }],
  );
}

/** What each verse of a new passage goes through, by how many verses there are. */
function drillsFor(count: number, size: Size): Exercise[][] {
  if (size === "quick") return [["Letters"]];
  if (count <= 4) {
    return size === "deep"
      ? [["Pick", "Gaps", "First", "Letters", "Memory"]]
      : [
          ["Pick", "Gaps", "Letters"],
          ["Next", "Gaps", "Letters"],
        ];
  }
  if (size === "deep") {
    return count <= 7
      ? [
          ["Pick", "Gaps", "Letters"],
          ["Next", "First", "Letters"],
        ]
      : [
          ["Gaps", "Letters"],
          ["Next", "Letters"],
        ];
  }
  if (count <= 7)
    return [
      ["Pick", "Letters"],
      ["Next", "Letters"],
      ["Gaps", "Letters"],
    ];
  return [["Letters"], ["Gaps"]];
}

function passageGoes(parts: Part[], stage: Stage, size: Size, seed: number): Go[] {
  const whole = { from: 0, to: parts[parts.length - 1]?.to ?? 0 };
  const all = (names: string) => (names.split(" ") as Exercise[]).map((how) => ({ how, ...whole }));
  if (stage === "known") {
    if (size === "quick") return all("Memory Next Memory");
    return all(
      size === "full"
        ? "Memory Next Every First Memory"
        : "Memory Next Every Where Letters Pick Memory First Memory",
    );
  }
  if (stage === "learning") {
    if (size === "quick") return all("Gaps Next Letters Memory");
    const mix: Exercise[] = turned(["Next", "First", "Letters", "Ending"], seed);
    const each = parts.map((part, i) => ({ how: mix[i % mix.length] ?? "Letters", ...part }));
    // Two verses at a time from memory, so the joins between them are learned too.
    const pairs = parts
      .slice(1)
      .flatMap((part, i): Go[] =>
        i % 2 === 0 || size === "deep"
          ? [{ how: "Memory", from: parts[i]?.from ?? 0, to: part.to }]
          : [],
      );
    return [
      ...all("Gaps"),
      ...each,
      ...(parts.length > 2 ? pairs : []),
      ...all("Every Memory First Memory"),
    ];
  }
  const drills = drillsFor(parts.length, size);
  const learned = parts.flatMap((part, i): Go[] => {
    // Joins it to what came before. A long passage only goes back one verse.
    const back = parts.length <= 4 ? 0 : (parts[i - 1]?.from ?? 0);
    const join: Go[] =
      i > 0 && size !== "quick"
        ? [{ how: "Grow", from: back, to: part.to, known: part.from - back }]
        : [];
    return [...join, ...(drills[i % drills.length] ?? []).map((how) => ({ how, ...part }))];
  });
  return [
    ...all("Read"),
    ...learned,
    ...all(size === "quick" ? "Letters Memory" : "Every Letters Memory First Memory"),
  ];
}

/** The whole day for a verse. How long it is depends only on the verse, the stage and the size. */
export function goesFor(
  verse: Pick<Verse, "id" | "text" | "ends">,
  stage: Stage,
  size: Size,
  day = "",
): Go[] {
  const words = wordsOf(verse.text);
  const parts = versesOf(verse);
  const seed = seedOf(verse.id + day);
  // One that was joined by an older version of the app doesn't know where its verses end.
  const isPassage = versesIn(verse.id).length > 1;
  return isPassage
    ? passageGoes(parts.length > 0 ? parts : [{ from: 0, to: words.length }], stage, size, seed)
    : verseGoes(words, stage, size, seed);
}

/** Once a verse is done for the day, anything goes. */
const EXTRA = "First Memory Where Beginning Pick Every Letters Next Ending Memory Other".split(
  " ",
) as Exercise[];

function extraGo(verse: Pick<Verse, "id" | "text" | "ends">, day: string, done: number): Go {
  const at = seedOf(verse.id + day) + done;
  const how = EXTRA[at % EXTRA.length] ?? "Memory";
  const parts = versesOf(verse);
  // Every other one takes a single verse out of a passage.
  const part = done % 2 === 1 && how !== "Where" ? parts[at % parts.length] : undefined;
  const { from, to } = part ?? { from: 0, to: wordsOf(verse.text).length };
  const isShort = to - from < SHORT && NEEDS_WORDS.includes(how);
  return { how: isShort ? "Memory" : how, from, to };
}

/** The next go for a verse that was already practised today. */
export function nextGo(verse: Verse, turns: Turns): Go {
  const isExtra = turns.right >= turns.of;
  // Practised today with an older version of the app: it has a length but no plan.
  const goes = isExtra
    ? []
    : goesFor(verse, turns.stage ?? stageOf(verse), turns.size ?? "full", turns.day);
  if (turns.slipped) {
    // The same words once more, with more help.
    const how = easier(turns.level);
    return turns.part ? { how, from: turns.part[0], to: turns.part[1] } : wholeGo(verse, how);
  }
  // One done with more help than suggested was still done, so the next is another one.
  const at = Math.max(1, turns.right + (turns.eased ?? 0));
  const last = goes.length - 1;
  const isLast = turns.right >= turns.of - 1;
  return goes[isLast ? last : at < last ? at : -1] ?? extraGo(verse, turns.day, turns.done);
}

/** The whole verse, for the first go of a day. */
export function wholeGo(verse: Pick<Verse, "text">, how: Exercise): Go {
  return { how, from: 0, to: wordsOf(verse.text).length };
}

/* Showing one go */

/** The part of a verse a go is about, named and worded as if it were a card of its own. */
export type Piece = Pick<Verse, "id" | "reference" | "text" | "version"> & {
  /** There is a recording of exactly these words. */
  hasVoice: boolean;
  /** Verse numbers, by the word they stand before. */
  numbers: Record<number, number>;
};

export function pieceOf(verse: Verse, { from, to }: Pick<Go, "from" | "to">): Piece {
  const { id, reference, text, version } = verse;
  const words = wordsOf(text);
  const mine = versesOf(verse).filter((one) => one.from >= from && one.to <= to);
  const isWhole = from === 0 && to >= words.length;
  const numbers: Record<number, number> =
    mine.length > 1
      ? Object.fromEntries(mine.map((one) => [one.from - from, placeOf(one.id).verse]))
      : {};
  if (isWhole) return { id, reference, text, version, hasVoice: true, numbers };
  const said = tidyQuotes(words.slice(from, to).join(" "));
  const [first] = mine;
  const last = mine[mine.length - 1];
  if (!first || !last) return { id, reference, text: said, version, hasVoice: false, numbers };
  const { book, chapter, verse: start } = placeOf(first.id);
  const { verse: end } = placeOf(last.id);
  return {
    id: start === end ? first.id : `${book}.${chapter}.${start}-${end}`,
    reference: referenceFor(
      book,
      chapter,
      mine.map((one) => placeOf(one.id).verse),
    ),
    text: said,
    version,
    hasVoice: true,
    numbers,
  };
}

/** "verse 8", or "all of it", when a passage moves to another part of itself. */
export function partName(verse: Verse, before: Go, now: Go): string | undefined {
  const parts = versesOf(verse);
  if (parts.length === 0 || (before.from === now.from && before.to === now.to)) return undefined;
  if (now.from === 0 && now.to === parts[parts.length - 1]?.to) {
    return now.how === "Grow"
      ? `verse ${placeOf(parts[parts.length - 1]?.id ?? "").verse}`
      : "all of it";
  }
  const mine = parts.filter(({ from, to }) => from >= now.from && to <= now.to);
  const numbers = mine.map(({ id }) => placeOf(id).verse);
  const last = numbers[numbers.length - 1];
  if (last === undefined) return undefined;
  if (numbers.length === 1 || now.how === "Grow") return `verse ${last}`;
  return `verses ${numbers[0]}–${last}`;
}
