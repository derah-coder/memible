/**
 * The different ways a verse is practised. It stays on screen for a few goes in a row, never the
 * same way twice, and returns once more at the end when there is less help to lean on.
 */
import { placeOf, versesIn, versesOnHand } from "./bible";
import { wellKnown } from "./picks";
import { easier, type Level } from "./schedule";
import type { Turns, Verse } from "./verses";
import { bareWord, hiddenWords, letterCount, plainWord, wordsOf } from "./words";

export type SayIt =
  | Level
  | "Other" // Other words are missing than with Gaps
  | "Ending" // The second half is missing
  | "Beginning"; // The first half is missing
export type TapIt =
  | "Pick" // Tap the missing words
  | "Next" // Tap what comes next, piece by piece
  | "Where"; // Which verse is this?
export type Exercise = SayIt | TapIt;

/** How much help each one gives, next to the four on the picker. */
export const levelOf: Record<Exercise, Level> = {
  Read: "Read",
  Gaps: "Gaps",
  Letters: "Letters",
  Memory: "Memory",
  Other: "Gaps",
  Ending: "Gaps",
  Beginning: "Gaps",
  Pick: "Gaps",
  Next: "Gaps",
  Where: "Gaps",
};

export function isTapped(exercise: Exercise): exercise is TapIt {
  return exercise === "Pick" || exercise === "Next" || exercise === "Where";
}

/* Which one comes next */

/** Times a verse is gone through in a day, by how well it is known. */
export const GOES = { new: 6, learning: 5, known: 4, long: 2 };

/** After the first go, by how many went right. Each go picks one of its row. */
const AFTER: Record<number, Exercise[][]> = {
  [GOES.new]: [["Pick"], ["Gaps", "Other"], ["Next"], ["Ending", "Beginning"], ["Letters"]],
  [GOES.learning]: [["Next", "Pick"], ["Ending", "Beginning"], ["Other"], ["Letters"]],
  [GOES.known]: [["Next", "Pick"], ["Beginning", "Ending", "Other"], ["Memory"]],
  [GOES.long]: [["Next", "Pick"]],
};

/** Once a verse is done for the day, anything goes. */
const EXTRA: Exercise[] = [
  "Next",
  "Memory",
  "Where",
  "Beginning",
  "Pick",
  "Letters",
  "Ending",
  "Other",
];

/** A number that is always the same for the same text, so nothing changes after a reload. */
export function seedOf(text: string): number {
  let seed = 7;
  for (const letter of text) seed = (seed * 31 + letter.charCodeAt(0)) >>> 0;
  return seed;
}

/** The next exercise for a verse that was already practised today. */
export function nextExercise(verse: Pick<Verse, "id" | "said">, turns: Turns): Exercise {
  if (turns.slipped) return easier(turns.level);
  const seed = seedOf(verse.id + turns.day);
  if (turns.right >= turns.of) return EXTRA[(seed + turns.done) % EXTRA.length] ?? "Memory";
  const rows = AFTER[turns.of] ?? AFTER[GOES.known] ?? [];
  const row = rows[Math.max(0, turns.right - 1)] ?? [];
  const isLast = turns.right === turns.of - 1;
  // From its third day a new verse ends without any help.
  if (isLast && turns.of === GOES.learning && verse.said >= 3) return "Memory";
  return row[(seed + turns.right) % row.length] ?? "Memory";
}

/* What is covered */

const upTo = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
const endsPhrase = (word: string) => /[.,;:!?—]["”’)]*$/.test(word);
const endsSentence = (word: string) => /[.!?]["”’)]*$/.test(word);

/** The pause closest to the middle, or the middle itself. */
function middle(words: string[]): number {
  const half = Math.ceil(words.length / 2);
  const pauses = words.flatMap((word, i) => (endsPhrase(word) ? [i + 1] : []));
  const [best = half] = pauses.sort((a, b) => Math.abs(a - half) - Math.abs(b - half));
  return Math.abs(best - half) <= words.length / 4 && best < words.length ? best : half;
}

/** In every four words, the longest one that Gaps leaves showing. */
function otherWords(words: string[]): number[] {
  const usual = hiddenWords(words, "Gaps");
  const other: number[] = [];
  for (let from = 0; from < words.length; from += 4) {
    const rest = upTo(from, Math.min(from + 4, words.length)).filter((i) => !usual.has(i));
    rest.sort((a, b) => letterCount(words[b] ?? "") - letterCount(words[a] ?? ""));
    if (rest[0] !== undefined) other.push(rest[0]);
  }
  return other.length > 0 ? other : [...usual];
}

/** The words an exercise covers, when that isn't simply what its level covers. */
export function coveredBy(words: string[], exercise: Exercise): number[] | undefined {
  if (exercise === "Other") return otherWords(words);
  if (exercise === "Ending") return upTo(middle(words), words.length);
  if (exercise === "Beginning") return upTo(0, middle(words));
  return undefined;
}

/* Tapping */

export type Step = {
  /** The words it uncovers. */
  at: number[];
  answer: string;
  options: string[];
};

export type Tapping = {
  exercise: TapIt;
  words: string[];
  steps: Step[];
  step: number;
  /** Tapped by mistake in this step. */
  wrong: string[];
  slips: number;
};

const OPTIONS = 4;
const MOST_GAPS = 4;
const MOST_PIECES = 10;
const PIECE_WORDS = 4;
const PIECE_LETTERS = 17;

/** Every number in turn, in an order that only depends on the seed. */
function dice(seed: number) {
  let at = seed || 1;
  return () => {
    at = (at * 48271) % 2147483647;
    return at / 2147483647;
  };
}

function shuffle<T>(list: T[], roll: () => number): T[] {
  return list
    .map((one) => ({ one, place: roll() }))
    .sort((a, b) => a.place - b.place)
    .map(({ one }) => one);
}

const plain = (text: string) => text.split(" ").map(plainWord).filter(Boolean).join(" ");
const startsWith = (text: string, words: string) => `${text} `.startsWith(`${words} `);

/** The answer among others that can't be mistaken for it. The first ones are the likeliest. */
function choices(answer: string, others: string[], roll: () => number): string[] {
  const picked = [answer];
  for (const other of others) {
    if (picked.length === OPTIONS) break;
    if (plain(other) && !picked.some((one) => plain(one) === plain(other))) picked.push(other);
  }
  return shuffle(picked, roll);
}

/** Short pieces of a verse, breaking where a reader would. */
function piecesOf(words: string[]): number[][] {
  const pieces: number[][] = [];
  let piece: number[] = [];
  words.forEach((word, i) => {
    const letters = [...piece, i].reduce((sum, at) => sum + (words[at] ?? "").length + 1, -1);
    if (piece.length > 0 && (piece.length === PIECE_WORDS || letters > PIECE_LETTERS)) {
      pieces.push(piece);
      piece = [];
    }
    piece.push(i);
    if (endsPhrase(word) && piece.length > 1) {
      pieces.push(piece);
      piece = [];
    }
  });
  if (piece.length > 0) pieces.push(piece);
  return pieces;
}

const say = (words: string[], at: number[]) =>
  at
    .map((i) => words[i] ?? "")
    .join(" ")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

type Known = Pick<Verse, "id" | "reference" | "text">;

function pickSteps(words: string[], others: Known[], roll: () => number): Step[] {
  const isPlain = (i: number) => i > 0 && !endsSentence(words[i - 1] ?? "");
  const long = [...hiddenWords(words, "Gaps")].filter((i) => letterCount(words[i] ?? "") > 2);
  // A capital at the start of a sentence would give the word away.
  const fair = long.filter(isPlain);
  const from = fair.length > 0 ? fair : long.length > 0 ? long : [words.length - 1];
  const gaps = shuffle(from, roll)
    .slice(0, MOST_GAPS)
    .sort((a, b) => a - b);
  const near = words.filter((word, i) => letterCount(word) > 2 && isPlain(i)).map(bareWord);
  const far = others
    .flatMap(({ text }) => wordsOf(text).slice(1))
    .filter((word) => letterCount(word) > 2)
    .map(bareWord);
  return gaps.map((at) => {
    const answer = bareWord(words[at] ?? "");
    const alike = (word: string) => Math.abs(letterCount(word) - letterCount(answer));
    const mixed = [...shuffle(near, roll).slice(0, 6), ...shuffle(far, roll).slice(0, 12)];
    mixed.sort((a, b) => alike(a) - alike(b));
    return { at: [at], answer, options: choices(answer, mixed, roll) };
  });
}

function nextSteps(words: string[], others: Known[], roll: () => number): Step[] {
  const all = piecesOf(words);
  // A long passage: a stretch of it, from the start of a sentence.
  const starts = all.flatMap((piece, i) => {
    const isStart = i === 0 || endsSentence(words[(piece[0] ?? 0) - 1] ?? "");
    return isStart && i + Math.min(MOST_PIECES, all.length) <= all.length ? [i] : [];
  });
  const start = starts[Math.floor(roll() * starts.length)] ?? 0;
  const pieces = all.slice(start, start + MOST_PIECES);
  const elsewhere = shuffle(others, roll).flatMap(({ text }) => {
    const theirs = wordsOf(text);
    return piecesOf(theirs)
      .slice(0, 2)
      .map((piece) => say(theirs, piece));
  });
  return pieces.map((at, i) => {
    const answer = say(words, at);
    const ahead = plain(words.slice(at[0]).join(" "));
    // "It does not" would be right too when the verse goes on with "It does not envy".
    const isWrong = (piece: string) =>
      !startsWith(ahead, plain(piece)) && !startsWith(plain(piece), plain(answer));
    const later = shuffle(pieces.slice(i + 1), roll).map((piece) => say(words, piece));
    const earlier = shuffle(pieces.slice(0, i), roll).map((piece) => say(words, piece));
    return {
      at,
      answer,
      options: choices(answer, [...later, ...elsewhere, ...earlier].filter(isWrong), roll),
    };
  });
}

function whereSteps(verse: Known, all: Known[], roll: () => number): Step[] {
  // Some verses are word for word the same, like Psalm 46:7 and 46:11.
  const others = all.filter(({ text }) => plain(text) !== plain(verse.text));
  // Ones from the same book are the hardest to tell apart, so up to two of those come first.
  const { book } = placeOf(verse.id);
  const near = shuffle(
    others.filter(({ id }) => placeOf(id).book === book),
    roll,
  ).slice(0, 2);
  const names = [...near, ...shuffle(others, roll)].map(({ reference }) => reference);
  return [{ at: [], answer: verse.reference, options: choices(verse.reference, names, roll) }];
}

/** Verses to take wrong answers from: their own, then well-known ones for who has only a few. */
function othersThan(verse: Known, all: Known[]): Known[] {
  const mine = new Set(versesIn(verse.id));
  const known = (versesOnHand(wellKnown) ?? []).filter(
    ({ id }) => !all.some((one) => one.id === id),
  );
  return [...all, ...known].filter(({ id }) => !versesIn(id).some((one) => mine.has(one)));
}

export function startTapping(
  verse: Known,
  exercise: TapIt,
  all: Known[],
  seed = seedOf(verse.id + exercise),
): Tapping {
  const words = wordsOf(verse.text);
  const others = othersThan(verse, all);
  const roll = dice(seed);
  const steps =
    exercise === "Pick"
      ? pickSteps(words, others, roll)
      : exercise === "Next"
        ? nextSteps(words, others, roll)
        : whereSteps(verse, others, roll);
  return { exercise, words, steps, step: 0, wrong: [], slips: 0 };
}

export function tapOption(state: Tapping, option: string): Tapping {
  const now = state.steps[state.step];
  if (!now || state.wrong.includes(option)) return state;
  if (option === now.answer) return { ...state, step: state.step + 1, wrong: [] };
  return { ...state, wrong: [...state.wrong, option], slips: state.slips + 1 };
}

export function isTapDone(state: Tapping): boolean {
  return state.step >= state.steps.length;
}

/** More wrong taps than right ones is guessing, so it is read once more. */
export function isTapMissed({ slips, steps }: Tapping): boolean {
  return 2 * slips > steps.length;
}
