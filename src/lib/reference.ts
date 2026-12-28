/**
 * Saying where a verse is from, after the verse itself: "Matthew five three". Phones write that
 * down in a hundred ways ("Matthew 5:3", "Matthew 53", "Matthew for verse 13") and mangle many
 * names ("Jonah" becomes "June the"), so the numbers have to be right and the name only has to
 * not be another book.
 */
import { books } from "./books";
import { matchSpeech, spokenWords, type Heard, type HeardWord, type Match } from "./match";
import { soundOf, soundsApart } from "./sound";

/** "Matthew 7:7–10" in the parts to be said: the book, the chapter, the verses. */
export function partsOf(reference: string): string[] {
  const [, book, chapter, verses] = reference.match(/^(.+) (\d+)(?::([\d–, ]+))?$/) ?? [];
  if (!book || !chapter) return [];
  return verses ? [book, chapter, verses] : [book, chapter];
}

/* Numbers */

const ONES =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
/** What phones write for a number. Some of these can also be the word they look like. */
const SOUNDS_LIKE: Record<string, string> = {
  oh: "0",
  o: "0",
  won: "1",
  to: "2",
  too: "2",
  do: "2",
  free: "3",
  tree: "3",
  for: "4",
  fore: "4",
  ford: "4",
  fife: "5",
  sicks: "6",
  ate: "8",
  age: "8",
  tin: "10",
};
/** Words between the numbers that say nothing about where it is. */
const BETWEEN = new Set(
  "chapter chapters verse verses versus vs vers worse and through thru threw till until dash colon comma at is the of in a then to too for".split(
    " ",
  ),
);

/** One number from here on, written with digits, and how many words it took. */
function numberAt(words: string[], from: number): { digits: string; length: number } | undefined {
  let at = from;
  const small = (): number | undefined => {
    const word = words[at] ?? "";
    const ten = TENS.indexOf(word);
    if (ten >= 0) {
      at++;
      const one = ONES.indexOf(words[at] ?? "");
      if (one < 1 || one > 9) return 20 + 10 * ten;
      at++;
      return 20 + 10 * ten + one;
    }
    const one = ONES.indexOf(word);
    if (one >= 0) at++;
    return one >= 0 ? one : undefined;
  };
  const upToThousand = (): number | undefined => {
    const first = words[at] === "hundred" ? 1 : small();
    if (first === undefined || words[at] !== "hundred") return first;
    at++;
    const before = at;
    if (words[at] === "and") at++;
    const more = small();
    if (more === undefined) at = before;
    return first * 100 + (more ?? 0);
  };
  let number = upToThousand();
  if (number === undefined) return undefined;
  if (words[at] === "thousand") {
    at++;
    number = number * 1000 + (upToThousand() ?? 0);
  }
  return { digits: String(number), length: at - from };
}

/** Thirteen and thirty, and so on: phones can't tell them apart. */
function alike(n: number): number[] {
  const last = n % 100;
  if (last >= 13 && last <= 19) return [n, n - last + (last - 10) * 10];
  if (last >= 30 && last % 10 === 0) return [n, n - last + 10 + last / 10];
  return [n];
}

/** "7–10" is from 7 to 10, and also 7, 8, 9 and 10. */
function numbersIn(verses: string): { runs: number[][]; ends: number[]; each: number[] } {
  const runs = verses.split(", ").map((run) => run.split("–").map(Number));
  const each = runs.flatMap(([from = 1, to = from]) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i),
  );
  return { runs, ends: runs.flat(), each };
}

type Place = {
  name: string;
  chapters: number[];
  /** All the digits in a row, in every way that is right. */
  right: string[];
  hasVerse: boolean;
};

function placeFrom([name = "", chapter = "", verses]: string[]): Place {
  const number = Number(chapter);
  const chapters = alike(number);
  const place = { name, chapters, hasVerse: verses !== undefined };
  if (verses === undefined) return { ...place, right: chapters.map(String) };
  const { runs, ends, each } = numbersIn(verses);
  const said = [
    ends.join(""),
    each.join(""),
    runs.map((run) => run.join("2")).join(""), // "three to eight" written as 328
    ...ends.flatMap((end, i) =>
      alike(end).map((other) => ends.map((one, j) => (i === j ? other : one)).join("")),
    ),
  ];
  const right = chapters.flatMap((one) => said.map((digits) => `${one}${digits}`));
  // "Jude 24" is how people say Jude 1:24.
  if (books.find((book) => book.name === name)?.chapters === 1) right.push(...said);
  // "Psalm twenty, four" and "Psalm one hundred, five" come out as 24 and 105.
  const [first = 0, ...others] = ends;
  const isRound = (number >= 20 && number % 10 === 0 && first < 10) || number % 100 === 0;
  if (isRound && first < 100) right.push(`${number + first}${others.join("")}`);
  return { ...place, right: [...new Set(right)] };
}

/* Books */

const FIRST = [
  ["one", "first", "won", "once"],
  ["two", "second", "to", "too"],
  ["three", "third", "free"],
];
/** The books by the name they share: "john" for John and the three letters. */
type Book = { name: string; plain: string[]; number: number };
const shelf: Book[] = books.map(({ name }) => {
  const [, number, rest = name] = name.match(/^([123]) (.+)$/) ?? [];
  return {
    name: name === "Psalms" ? "Psalm" : name,
    plain: rest.toLowerCase().split(" "),
    number: Number(number ?? 0),
  };
});
/** Words that can only be a book, so they are never the end of another one. */
const NAMES = new Set(shelf.flatMap(({ plain }) => (plain.length === 1 ? plain : [])));
/** Names that more than one book has: "john". */
const NUMBERED = new Set(shelf.flatMap(({ plain, number }) => (number ? [plain.join(" ")] : [])));
/** Other names they go by. */
const ALSO: Record<string, string[]> = {
  Psalm: ["psalm"],
  "Song of Solomon": ["song of songs", "songs of solomon"],
  Revelation: ["revelations"],
  Acts: ["ax", "axe", "act", "x"],
  Exodus: ["x", "exit"],
  Hosea: ["jose", "jose a"],
};
/** This much of the sound of a name may differ. */
const ALIKE = 0.4;
/** Another book has to be clearer than that, or it is only a mumbled name. */
const ALIKE_OTHER = 0.25;

const isAt = (words: string[], at: number, name: string[]) =>
  name.every((word, i) => words[at + i] === word);

type Mention = { name: string; from: number; to: number };

const isNumber = (word: string) =>
  ONES.includes(word) || TENS.includes(word) || word === "hundred" || word === "verse";

/** How unlike the sound of a name these words are, at best. The words may run into each other. */
function unlike(words: string[], at: number, plain: string[]): { apart: number; length: number } {
  const sound = plain.map(soundOf).join("");
  let best = { apart: Infinity, length: 0 };
  for (let length = 1; length <= 4 && at + length <= words.length; length++) {
    const last = words[at + length - 1] ?? "";
    if (isNumber(last) || (length > 1 && NAMES.has(last))) break;
    const heard = words
      .slice(at, at + length)
      .map(soundOf)
      .join("");
    const apart = soundsApart(heard, sound) / Math.max(heard.length, sound.length);
    if (apart < best.apart) best = { apart, length };
  }
  return best;
}

/**
 * The book named from this word on: the one that is wanted if it could be, or any other. `isAfter`
 * is once the verse is over: before that, "mercy" sounds too much like Matthew.
 */
function bookAt(words: string[], at: number, wanted: Book, isAfter: boolean): Mention | undefined {
  const names = [wanted.plain, ...(ALSO[wanted.name] ?? []).map((name) => name.split(" "))];
  const before = words[at - 1] ?? "";
  const number = 1 + FIRST.findIndex((ways) => ways.includes(before));
  /** "To John" may be 2 John, or John with a word before it. There is only one Psalm. */
  const fits = (book: Book) =>
    book.number === number ||
    (book.number === 0 && (/^(to|too|once)$/.test(before) || !NUMBERED.has(book.plain.join(" "))));
  const found = (book: Book, length: number): Mention => {
    const isBare = !fits(book); // "Samuel" with no number, or with another one.
    return {
      name: isBare ? book.plain.map(capital).join(" ") : book.name,
      from: !isBare && book.number > 0 ? at - 1 : at,
      to: at + length,
    };
  };
  const exact = names.find((name) => isAt(words, at, name));
  if (exact && fits(wanted)) return found(wanted, exact.length);
  const others = shelf.filter(({ plain }) => isAt(words, at, plain));
  const other = others.find(fits) ?? others[0];
  // Hardly anyone mixes these two up, but phones do.
  const isJonah = wanted.name === "Jonah" && other?.name === "John";
  if (other && !isJonah) return found(other, other.plain.length);
  if (!isAfter) return undefined;
  const mine = unlike(words, at, wanted.plain);
  if (mine.apart > ALIKE || !fits(wanted)) return undefined;
  return found(wanted, mine.length);
}
/** A name that was written oddly, but is clearly another book: "Habakuk". */
function otherBookAt(words: string[], at: number, wanted: Book): Mention | undefined {
  const mine = unlike(words, at, wanted.plain).apart;
  let best: { book: Book; apart: number; length: number } | undefined;
  for (const book of shelf) {
    const { apart, length } = unlike(words, at, book.plain);
    if (apart <= ALIKE_OTHER && apart < mine && apart < (best?.apart ?? Infinity))
      best = { book, apart, length };
  }
  return best && { name: best.book.name, from: at, to: at + best.length };
}
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/* What was said */

type Told = {
  /** The book named last. Not there when they named none. */
  book: string | undefined;
  /** Something was said where the name should be, but it isn't any book. */
  mumbled: boolean;
  numbers: "none" | "chapter" | "right" | "wrong";
  /** The numbers as they were heard, like 6:3. */
  heard: string;
  /** Where in the words it starts, and stops. */
  from: number | undefined;
  to: number;
};

/** Numbers said one after another, with nothing but words like "verse" between them. */
type Run = { from: number; to: number; options: string[][]; isSure: boolean };

const MOST_WAYS = 64;
/** Every way to read a run, as digits in a row. */
function waysToRead(options: string[][]): string[][] {
  let ways: string[][] = [[]];
  for (const choices of options) {
    if (ways.length * choices.length > MOST_WAYS) return ways;
    ways = ways.flatMap((way) => choices.map((digits) => (digits ? [...way, digits] : way)));
  }
  return ways;
}

/** Phones write "Matthew 63" for 6:3, so for showing it, it is split like the right one. */
function splitUp(way: string[], { chapters }: Place): string[] {
  const [first = "", ...others] = way;
  const size = String(chapters[0]).length;
  if (others.length > 0 || first.length <= size) return way;
  return [first.slice(0, size), first.slice(size)];
}

/** `isAfter` is once the verse is over, when any word that sounds like a book is one. */
function listenFor(words: string[], place: Place, isAfter = false): Told {
  const wanted = shelf.find(({ name }) => name === place.name);
  const mentions: Mention[] = [];
  const runs: Run[] = [];
  let run: Run | undefined;
  /** The last word that is neither a book, a number, nor between them. */
  let other = -1;
  const mumbles = new Map<Run, boolean>();
  let at = 0;
  while (at < words.length) {
    const word = words[at] ?? "";
    // The number in front of "John" belongs to the book.
    const next =
      wanted && FIRST.some((ways) => ways.includes(word)) && bookAt(words, at + 1, wanted, isAfter);
    const mention = next && next.from === at ? next : wanted && bookAt(words, at, wanted, isAfter);
    if (mention) {
      mentions.push(mention);
      run = undefined;
      at = mention.to;
      continue;
    }
    const number = numberAt(words, at);
    const guess = SOUNDS_LIKE[word];
    if (number || guess !== undefined || BETWEEN.has(word)) {
      if (!run && (number || guess !== undefined)) {
        run = { from: at, to: at, options: [], isSure: false };
        runs.push(run);
        mumbles.set(run, other >= (mentions[mentions.length - 1]?.to ?? 0));
      }
      const length = number?.length ?? 1;
      if (run) {
        if (number) {
          run.options.push([number.digits]);
          run.isSure = true;
        } else if (guess !== undefined) run.options.push(["", guess]);
        run.to = at + length;
      }
      at += length;
      continue;
    }
    run = undefined;
    const odd = isAfter && wanted ? otherBookAt(words, at, wanted) : undefined;
    if (odd) mentions.push(odd);
    else other = at;
    at = odd?.to ?? at + 1;
  }

  const isRight = (digits: string) =>
    place.hasVerse
      ? place.right.includes(digits)
      : place.right.some((chapter) => digits.startsWith(chapter));
  const couldBe = (digits: string) => place.right.some((right) => right.startsWith(digits));
  /** "Five… five three" */
  const isAfterStart = (way: string[]) =>
    way.some(
      (_, i) => i > 0 && couldBe(way.slice(0, i).join("")) && isRight(way.slice(i).join("")),
    );
  const read = ({ options, isSure }: Run): { numbers: Told["numbers"]; way: string[] } => {
    const ways = waysToRead(options).filter((way) => way.length > 0);
    const right = ways.find((way) => isRight(way.join("")) || isAfterStart(way));
    if (right) return { numbers: "right", way: right };
    if (!isSure) return { numbers: "none", way: [] };
    const begun = ways.find((way) => couldBe(way.join("")));
    const isChapter = place.chapters.some((chapter) => begun?.join("").startsWith(`${chapter}`));
    if (begun) return { numbers: isChapter ? "chapter" : "none", way: begun };
    return { numbers: "wrong", way: ways[0] ?? [] };
  };
  const reads = runs.map((one) => ({ run: one, ...read(one) }));
  const best =
    reads.filter(({ numbers }) => numbers === "right").pop() ??
    reads.filter(({ numbers }) => numbers !== "none").pop();
  // Right numbers belong to the book named before them. Without any, the last one named counts.
  const book =
    (best && mentions.filter(({ to }) => to <= best.run.from).pop()) ??
    mentions[mentions.length - 1];
  const [first = "", ...others] = splitUp(best?.way ?? [], place);
  const starts = [book?.from, best?.run.from].filter((from) => from !== undefined);
  return {
    book: book?.name,
    mumbled: best !== undefined && mumbles.get(best.run) === true,
    numbers: best?.numbers ?? "none",
    heard: others.length > 0 ? `${first}:${others.join("–")}` : first,
    from: starts.length > 0 ? Math.min(...starts) : undefined,
    to: Math.max(book?.to ?? 0, best?.run.to ?? 0),
  };
}

/* The verse and where it is from, together */

type Words = string[][];
const wordsIn = (heard: Heard): Words[] => heard.map((guesses) => guesses.map(spokenWords));
const textOf = (pieces: Words[]): Heard =>
  pieces
    .map((guesses) => guesses.filter((words) => words.length > 0).map((words) => words.join(" ")))
    .filter((guesses) => guesses.length > 0);

/** The book by its own name, and then its numbers. Anything less could be part of the verse. */
function isWhole(told: Told, place: Place): boolean {
  return told.numbers === "right" && told.book === place.name && !told.mumbled;
}

/** The first guess at each piece in a row, or another guess at one of them. */
function* readings(pieces: Words[]): Generator<{ words: string[]; guesses: number[] }> {
  const first = pieces.map(() => 0);
  const read = (guesses: number[]) => ({
    words: pieces.flatMap((piece, i) => piece[guesses[i] ?? 0] ?? []),
    guesses,
  });
  yield read(first);
  for (let i = pieces.length - 1; i >= Math.max(0, pieces.length - LAST_PIECES); i--) {
    for (let guess = 1; guess < (pieces[i]?.length ?? 0); guess++) {
      yield read(first.map((one, j) => (i === j ? guess : one)));
    }
  }
}
const LAST_PIECES = 5;

/** Leaves off everything from one word on. The other guesses stop where they name the book. */
function upTo(pieces: Words[], piece: number, guess: number, at: number, place: Place): Words[] {
  const cut = (pieces[piece] ?? []).map((words, i) => {
    if (i === guess) return words.slice(0, at);
    const { book, from } = listenFor(words, place);
    return book === place.name && from !== undefined ? words.slice(0, from) : words;
  });
  return [...pieces.slice(0, piece), cut];
}

/** Which piece a word of a reading is in, and where. */
function whereIs(pieces: Words[], guesses: number[], at: number): [piece: number, at: number] {
  let left = at;
  for (const [i, piece] of pieces.entries()) {
    const { length = 0 } = piece[guesses[i] ?? 0] ?? [];
    if (left < length) return [i, left];
    left -= length;
  }
  return [Math.max(0, pieces.length - 1), left];
}

const isFine = ({ state }: HeardWord) => state === "said" || state === "close";
const isMostOf = ({ words }: Match, verse: string[]) =>
  words.filter(isFine).length >= verse.length / 2;

/** Many people name a verse before they say it. That is fine, and says nothing yet. */
const NAMED_WITHIN = 14;
function withoutNamed(pieces: Words[], place: Place, verse: string[]): Words[] {
  const words = pieces.flatMap(([first = []]) => first);
  for (let count = Math.min(NAMED_WITHIN, words.length); count > 1; count--) {
    const told = listenFor(words.slice(0, count), place);
    if (told.to !== count || told.numbers !== "right" || (told.from ?? 0) > 3) continue;
    if (told.book !== place.name && !(told.book === undefined && told.mumbled)) continue;
    // "Jesus wept. John 11:35" is short, but that is the verse first.
    if (isMostOf(matchSpeech(words.slice(0, told.from).join(" "), verse), verse)) continue;
    let left = count;
    return pieces.flatMap((piece) => {
      const [first = []] = piece;
      const gone = Math.min(left, first.length);
      left -= gone;
      if (gone === 0) return [piece];
      return gone < first.length ? [[first.slice(gone)]] : [];
    });
  }
  return pieces;
}

export type CardMatch = Match & {
  /** The verse is over, in other words than its own, and nothing was said about where it is from. */
  isTurn: boolean;
};

/**
 * Like matchSpeech, for a verse and then where it is from. The words that come back are those of
 * the verse and then the parts of the reference.
 */
export function matchCard(
  heard: string | Heard,
  verse: string[],
  parts: string[],
  { done = [], over = false }: { done?: number[]; over?: boolean } = {},
): CardMatch {
  if (parts.length === 0) return { ...matchSpeech(heard, verse, { done, over }), isTurn: false };
  const place = placeFrom(parts);
  const isGiven = verse.every((_, i) => done.includes(i));
  const all = wordsIn(typeof heard === "string" ? [[heard]] : heard);
  const pieces = isGiven ? all : withoutNamed(all, place, verse);

  const match = (from: Words[], isOver: boolean) =>
    matchSpeech(textOf(from), verse, { done, over: isOver });
  /** Puts the two together. */
  const join = (said: Match, isVerseOver: boolean, told: Told): CardMatch => {
    // "Filled at twelve twelve": something was said between the verse and the numbers.
    const last = said.words.reduce((at, { heard }, i) => (heard === "" ? at : i), 0);
    const isMore = spokenWords(said.words[last]?.heard ?? "").length > verse.length - last;
    const isNamed =
      told.book === place.name ||
      (told.book === undefined && (told.mumbled || isMore) && told.numbers === "right");
    const missing = over ? "missed" : "waiting";
    const digits = told.heard.replace(/\D/g, "");
    const isChapter =
      told.numbers === "right" ||
      told.numbers === "chapter" ||
      place.chapters.some((chapter) => digits.startsWith(`${chapter}`) && digits !== "");
    const isWrong = over && told.numbers === "wrong";
    const states: Pick<HeardWord, "state" | "heard">[] = [
      isNamed
        ? { state: "said", heard: "" }
        : over && told.book
          ? { state: "changed", heard: told.book }
          : { state: missing, heard: "" },
      isChapter && !(isWrong && !place.hasVerse)
        ? { state: "said", heard: "" }
        : isWrong
          ? { state: "changed", heard: told.heard }
          : { state: missing, heard: "" },
      told.numbers === "right"
        ? { state: "said", heard: "" }
        : isWrong
          ? { state: "changed", heard: told.heard }
          : { state: missing, heard: "" },
    ];
    const where = parts.map((word, i): HeardWord => ({
      word,
      state: "waiting",
      heard: "",
      ...states[i],
      ...(done.includes(verse.length + i) ? { state: "said", heard: "" } : {}),
    }));
    const isBegun = told.book === place.name || told.numbers !== "none";
    const passed = where.findIndex(({ state }) => state === "waiting");
    const isAll = isVerseOver && isBegun && where.every(({ state }) => state === "said");
    return {
      words: [...said.words, ...where],
      reached:
        isVerseOver && (isBegun || said.finished || isGiven)
          ? verse.length + (passed < 0 ? parts.length : passed)
          : said.reached,
      finished: isAll,
      // It was another verse, or only its numbers. They may still put it right.
      endedElse:
        isVerseOver &&
        !isAll &&
        (told.numbers === "wrong" || (told.numbers === "right" && !isNamed) || isOtherBook(told)),
      lostAt: isVerseOver ? undefined : said.lostAt,
      rest: said.rest,
      isTurn: isVerseOver && !isGiven && !said.finished && !isBegun,
    };
  };
  const isOtherBook = ({ book, numbers }: Told) =>
    book !== undefined && book !== place.name && numbers !== "none";

  if (isGiven) {
    const said: Match = {
      ...matchSpeech("", verse, { done, over: true }),
      lostAt: undefined,
    };
    let best: Told | undefined;
    for (const { words } of readings(pieces)) {
      const told = listenFor(words, place, true);
      best = better(best, told, place);
      if (isWhole(told, place)) break;
    }
    return join(said, true, best ?? listenFor([], place));
  }

  // All of it was said, so the verse stops where the book is named, even if its end is missing.
  for (const { words, guesses } of readings(pieces)) {
    const told = listenFor(words, place);
    if (!isWhole(told, place) || told.from === undefined) continue;
    const [piece, at] = whereIs(pieces, guesses, told.from);
    const said = match(upTo(pieces, piece, guesses[piece] ?? 0, at, place), true);
    if (isMostOf(said, verse)) return join(said, true, told);
  }

  const said = match(pieces, false);
  const isVerseOver = said.finished || said.endedElse;
  if (!isVerseOver)
    return over
      ? join(match(pieces, true), true, listenFor([], place))
      : join(said, false, listenFor([], place));

  // What came after it, with every guess that has the same words of the verse before it.
  const [start] = said.rest;
  const mine = textPieces(pieces);
  const firstPiece = start ? (mine[start.piece] ?? []) : [];
  const endOfVerse = (words: string[]) => words.slice(0, start?.at).join(" ");
  const same = firstPiece.flatMap((words, i) =>
    endOfVerse(words) === endOfVerse(firstPiece[start?.guess ?? 0] ?? []) ? [i] : [],
  );
  const after = start
    ? [
        same.map((guess) => (firstPiece[guess] ?? []).slice(start.at)),
        ...mine.slice(start.piece + 1),
      ]
    : [];
  let best: { told: Told; guesses: number[] } | undefined;
  for (const { words, guesses } of readings(after)) {
    const told = listenFor(words, place, true);
    if (better(best?.told, told, place) === told) best = { told, guesses };
    if (isWhole(told, place)) break;
  }
  const told = best?.told ?? listenFor([], place);
  if (!over) return join(said, true, told);
  if (!start || told.from === undefined) return join(match(pieces, true), true, told);
  const [piece, at] = whereIs(after, best?.guesses ?? [], told.from);
  const before =
    piece === 0
      ? upTo(mine, start.piece, same[best?.guesses[0] ?? 0] ?? 0, start.at + at, place)
      : upTo(mine, start.piece + piece, best?.guesses[piece] ?? 0, at, place);
  return join(match(before, true), true, told);
}

/** The pieces the way matchSpeech gets them: those with no words in them are left out. */
const textPieces = (pieces: Words[]): Words[] =>
  pieces
    .map((guesses) => guesses.filter((words) => words.length > 0))
    .filter((guesses) => guesses.length > 0);

/** The guess that says the most of what is wanted. The first one wins when they are the same. */
function better(before: Told | undefined, now: Told, place: Place): Told {
  const score = ({ book, numbers }: Told) =>
    (book === place.name ? 1 : 0) + { none: 0, wrong: 0.2, chapter: 0.5, right: 2 }[numbers];
  return before && score(before) >= score(now) ? before : now;
}

/* Typing it */

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Everything someone may type for a book. */
function spellings(name: string): string[] {
  const [, number, rest = name] = name.match(/^([123]) (.+)$/) ?? [];
  const names = [rest, ...(ALSO[name] ?? []).filter((other) => other.length > 4)];
  if (name === "Psalm") names.push("Psalms", "Ps");
  if (name === "Philippians") names.push("Phil");
  if (!number) return names.map(plain);
  const ways = [
    ["1", "first", "1st"],
    ["2", "second", "2nd"],
    ["3", "third", "3rd"],
  ];
  return (ways[Number(number) - 1] ?? []).flatMap((way) => names.map((one) => plain(way + one)));
}

/** Enough letters to know which book it is, like "Matt". */
function isShortFor(text: string, name: string): boolean {
  if (!/[a-z]{2}/.test(text)) return false;
  const all = shelf.filter((book) => spellings(book.name).some((one) => one.startsWith(text)));
  return all.length === 1 && all[0]?.name === name;
}

/** What is left after the book, or nothing when it isn't all there yet. */
function afterBook(text: string, name: string, isWord: boolean): string | undefined {
  const names = spellings(name);
  for (let end = text.length; end > 0; end--) {
    const [mine, next] = [plain(text.slice(0, end)), text[end] ?? (isWord ? " " : "")];
    if (/[a-z]/i.test(next) || !plain(text[end - 1] ?? "")) continue;
    // "Ps" may still become "Psalm".
    if (names.includes(mine) && (mine.length > 2 || next)) return text.slice(end);
    if (next && isShortFor(mine, name)) return text.slice(end);
  }
  return undefined;
}

export type Typed = {
  /** How many parts are done now. */
  count: number;
  /** What stays in the box. */
  left: string;
  wrong: boolean;
};

/** Checks what was typed against the parts from `from` on. `isWord` is after a space or Enter. */
export function typeParts(text: string, parts: string[], from: number, isWord: boolean): Typed {
  const [name = "", chapter = "", verses] = parts;
  const typed = plain(text);
  const couldBeBook = spellings(name).some((one) => one.startsWith(typed));
  let count = from;
  let left = text;
  // The book may be typed again when it already shows.
  const rest = from < 2 ? afterBook(text, name, isWord) : undefined;
  if (rest !== undefined && !(from === 1 && typed.startsWith(chapter))) {
    left = rest;
    count = 1;
  } else if (from === 0) return { count, left, wrong: isWord && typed !== "" && !couldBeBook };

  let digits = left.replace(/\D/g, "");
  if (count === 1) {
    if (!digits.startsWith(chapter)) {
      const isBegun = chapter.startsWith(digits) || (from === 1 && couldBeBook);
      // Letters that go with the book, or a word like "chapter", don't have to stay.
      return { count, left: digits || !isWord ? left.trimStart() : "", wrong: isWord && !isBegun };
    }
    digits = digits.slice(chapter.length);
    left = digits;
    count = 2;
  }
  if (count === 2 && verses !== undefined) {
    const { ends, each } = numbersIn(verses);
    const ways = [ends.join(""), each.join("")];
    if (ways.includes(digits)) return { count: 3, left: "", wrong: false };
    const isBegun = ways.some((way) => way.startsWith(digits));
    return { count, left: digits || !isWord ? left.trimStart() : "", wrong: isWord && !isBegun };
  }
  return { count, left: "", wrong: false };
}
