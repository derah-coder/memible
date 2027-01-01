/**
 * Lines up what the phone heard with the words of a verse, so a skipped or changed word is
 * noticed without the rest falling out of place.
 */
import { soundOf, soundsApart } from "./sound";

/** What the phone heard, in pieces, each with its best guess first and then its other guesses. */
export type Heard = string[][];
export type HeardState = "said" | "close" | "changed" | "missed" | "waiting";
export type HeardWord = { word: string; state: HeardState; heard: string };
/** A word that was heard, and where: which piece, which guess at it, and its place in that. */
export type Extra = { word: string; piece: number; guess: number; at: number };
export type Match = {
  words: HeardWord[];
  /** How many words have been passed, right or wrong. */
  reached: number;
  /** The last word was said. */
  finished: boolean;
  /** They seem to have ended the verse with other words than its own. */
  endedElse: boolean;
  /**
   * The last few words aren't the ones that come next, or most of it isn't this verse. Then this
   * is how many words were right before that.
   */
  lostAt: number | undefined;
  /** What was said after the last word that fits. */
  rest: Extra[];
};

type Options = {
  /** Words already done another way, so they needn't be heard. */
  done?: number[] | undefined;
  /** They are finished, so whatever was not heard was left out. */
  over?: boolean;
};

/** Words that sound the same, so the phone can't tell them apart. */
const SAME_SOUND = [
  "to too two",
  "for four fore",
  "there their theyre theirs",
  "no know now",
  "knew new",
  "a one won",
  "son sun",
  "our hour are",
  "by buy bye",
  "be bee",
  "in inn",
  "i eye aye",
  "o oh",
  "us as",
  "unto into onto",
  "see sea",
  "so sow sew",
  "him hymn",
  "hear here",
  "pray prey",
  "peace piece",
  "through threw true",
  "holy wholly",
  "whole hole",
  "soul sole",
  "altar alter",
  "prophet profit",
  "reign rain rein",
  "right write rite",
  "way weigh",
  "wait weight",
  "weak week",
  "where wear ware",
  "which witch",
  "made maid",
  "meet meat",
  "great grate",
  "heal heel",
  "not knot",
  "all awl",
  "your youre yore",
  "whose whos",
  "rose rows",
  "seek sikh",
  "bread bred",
  "blessed blest",
  "passed past",
  "led lead",
  "and an",
  "lord lords law lore laud",
  "thee the",
];
const soundGroup = new Map<string, number>();
SAME_SOUND.forEach((line, group) => line.split(" ").forEach((word) => soundGroup.set(word, group)));

const ONES =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const PLACES: Record<string, string> = { "1st": "first", "2nd": "second", "3rd": "third" };

/** Phones write "144,000" for what was said as words. */
function numberWords(n: number): string {
  if (n < 20) return ONES[n] ?? "";
  if (n < 100) return `${TENS[Math.floor(n / 10) - 2]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
  const [size, name] = n < 1000 ? [100, "hundred"] : [1000, "thousand"];
  const rest = n % size;
  return `${numberWords(Math.floor(n / size))} ${name}${rest ? ` ${numberWords(rest)}` : ""}`;
}
const inWords = (word: string) =>
  /^\d{1,6}$/.test(word) ? numberWords(Number(word)) : (PLACES[word] ?? word);

const SPELLED_OUT: Record<string, string> = {
  "i'll": "i will",
  "i'm": "i am",
  "i've": "i have",
  "you'll": "you will",
  "you've": "you have",
  "he'll": "he will",
  "he's": "he is",
  "we'll": "we will",
  "we've": "we have",
  "they'll": "they will",
  "don't": "do not",
  "won't": "will not",
  "can't": "can not",
  "shan't": "shall not",
  "isn't": "is not",
  "it's": "it is",
  "that's": "that is",
  "there's": "there is",
  "here's": "here is",
  "who's": "who is",
  "what's": "what is",
  "she's": "she is",
  "let's": "let us",
  cannot: "can not",
  whoever: "who ever",
};

/** Lowercase words with no punctuation, contractions spelled out. */
export function spokenWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[-—–/]/g, " ")
    .replace(/(\d)[:.](?=\d)/g, "$1 ") // "5:3" is two numbers.
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z0-9']/g, "").replace(/^'+|'+$/g, ""))
    .filter(Boolean)
    .flatMap((word) => (SPELLED_OUT[word] ?? inWords(word)).split(" "))
    .map((word) => word.replace(/'/g, ""))
    .filter(Boolean);
}

const stem = (word: string) =>
  word.replace(/ie[ds]$/, "y").replace(/(ings?|ed|es|s|eth|est|d)$/, "");

/** 0 is the same word, 1 is a different one. */
function difference(heard: string, wanted: string): number {
  const group = soundGroup.get(heard);
  if (heard === wanted || (group !== undefined && group === soundGroup.get(wanted))) return 0;
  if (isMixedUp(heard, wanted)) return 1;
  const shortest = Math.min(heard.length, wanted.length);
  if (shortest >= 3 && stem(heard) === stem(wanted)) return 0.2;
  const isSmall = SMALL.has(wanted);
  // Another small word in its place: something was said there, and the phone guessed.
  if (isSmall && SMALL.has(heard)) return 0.6;
  const apart = unlike([heard], [wanted], isSmall ? ALIKE_SMALL : ALIKE);
  return apart === undefined ? 1 : 0.3 + apart * 0.3;
}

/** This much of the sounds may differ, and it is still taken for the same words. */
const ALIKE = 0.34;
/** Small words are said so quickly that phones mostly guess them. */
const ALIKE_SMALL = 0.5;
/** Joined words have more sounds, so there this is also the most that may differ. */
const ALIKE_JOINED = 0.9;
/** How many words can run together: "theirs is" and "there's". */
const JOINED: [heard: number, wanted: number][] = [
  [1, 2],
  [2, 1],
  [2, 2],
  [1, 3],
  [3, 1],
  [2, 3],
  [3, 2],
];

const SMALL = new Set(
  "a an the and or of in on at to for so as is are was be that this with by from but it if".split(
    " ",
  ),
);

/**
 * They sound a little alike, but people swap them when they half remember, and phones hardly ever
 * do. So these are always noticed, however alike they sound.
 */
const MIXED_UP = [
  "may might",
  "on upon",
  "in on",
  "shall will should would",
  "can could",
  "not never",
  "no not",
  "lord god",
  "world earth",
  "eternal everlasting",
  "my your his her our their",
  "mine yours his hers ours theirs",
  "me you him her us them",
  "i he she we they",
  "this these that those",
  "thing things this",
  "with without",
  "before after",
  "where when there while",
  "come go",
  "comes goes",
  "good great",
  "better greater",
  "first last",
  "many much",
  "more most",
  "everyone anyone everybody",
  "everything anything",
  "want need",
  "lean rely",
  "believe rely",
  "understanding wisdom knowledge",
  "anger rage wrath",
  "heart spirit",
  "refuge rest",
  "afraid scared frightened",
  "sins iniquities transgressions trespasses wrongs",
  "created made formed",
  "kind patient",
  "surpasses passes",
  "saved rescued delivered healed",
  "discouraged dismayed",
  "ceasing stopping ending",
  "weary tired",
  "covered stored kept",
  "living alive",
  "sharper stronger",
  "harsh hard",
  "assurance certainty",
  "comforted consoled",
  "persecuted insulted",
  "priest prophet",
  "endure bear",
  "submit surrender",
  "pray praise",
  "prayer praise",
  "shield sword",
  "delight desire",
  "renews restores",
  "renew restore",
  "given granted",
  "forever always",
  "treasures riches",
  "store save",
  "transformed conformed changed",
  "separate keep",
  "straight right",
  "mercy grace",
].map((line) => line.split(" "));
const isMixedUp = (heard: string, wanted: string | undefined) =>
  heard !== wanted && MIXED_UP.some((some) => some.includes(heard) && some.includes(wanted ?? ""));

/** How unlike two groups of words sound, or nothing when it is too much. */
function unlike(heard: string[], wanted: string[], most = ALIKE): number | undefined {
  if (heard.length === wanted.length && heard.some((word, i) => isMixedUp(word, wanted[i]))) {
    return undefined;
  }
  const [a, b] = [heard.map(soundOf).join(""), wanted.map(soundOf).join("")];
  const apart = soundsApart(a, b);
  const isJoined = heard.length + wanted.length > 2;
  if (apart > most * Math.max(a.length, b.length)) return undefined;
  if (isJoined && apart > ALIKE_JOINED) return undefined;
  return apart / Math.max(a.length, b.length);
}

/**
 * How unlike words are, worked out once for each place in the verse. Phones send everything again
 * after every word, and in a long passage that is far too much to compare each time.
 */
let known = { verse: "", rows: new Map<string, number[]>() };
function knownRow(verse: string, key: string): number[] {
  if (known.verse !== verse) known = { verse, rows: new Map() };
  const row = known.rows.get(key) ?? [];
  known.rows.set(key, row);
  return row;
}

/** Words aren't alike because of an ending they share: "shines" and "burns". */
const ENDINGS = ["ings", "ing", "ness", "tion", "es", "ed", "ly", "s"];
function withoutEnding(heard: string, wanted: string): string[] {
  const shared = ENDINGS.find((end) => heard.endsWith(end) && wanted.endsWith(end));
  const size = shared?.length ?? 0;
  const isTooShort = Math.min(heard.length, wanted.length) - size < 2;
  return isTooShort ? [heard, wanted] : [heard, wanted].map((w) => w.slice(0, w.length - size));
}

/**
 * For one word between right ones, where phones turn "slow" into "low" and "great" into "bread".
 * They mostly get the first sound wrong and the vowel right, so only the vowel counts for more.
 */
const HALF_ALIKE = 0.5;
const HALF_COSTS = { start: 0.2, vowel: 0.5 };
function halfAlike(heard: string, wanted: string): boolean {
  if (isMixedUp(heard, wanted)) return false;
  const [a = "", b = ""] = withoutEnding(heard, wanted).map(soundOf);
  return soundsApart(a, b, HALF_COSTS) <= HALF_ALIKE * Math.max(a.length, b.length);
}

const EXTRA = 0.8;
const SKIP = 1;
const SKIP_DONE = 0.01;
/** Other guesses count for a little less, so the best one wins when both fit. */
const OTHER_GUESS = 0.05;
const isShort = (word: string) => SMALL.has(word) || soundOf(word).length <= 3;
/** How close to the end other words can be taken for the ending. */
const ENDING = 0.25;
/**
 * Phones swallow a "the" or an "and" that was clearly said. One in this many words is let go, as
 * long as the words next to it are right.
 */
const SWALLOWED = 20;
/** This many words that don't fit, one after another, is not the phone mishearing one. */
const LOST = 3;
/** And this many that do fit, one after another, means they are back in the verse. */
const BACK = 2;
const WORST: HeardState[] = ["said", "close", "changed", "missed", "waiting"];

/** They started again, from the first words, and since then it goes well. */
function isFineSince(heard: string | Heard, verse: string[], done: number[]): boolean {
  const pieces = typeof heard === "string" ? [heard] : heard.map(([first = ""]) => first);
  const said = pieces.flatMap(spokenWords);
  const start = verse.flatMap(spokenWords).slice(0, BACK);
  if (start.length < BACK) return false;
  let at = said.length - BACK;
  while (at > 0 && !start.every((word, i) => difference(said[at + i] ?? "", word) === 0)) at--;
  if (at <= 0) return false;
  return matchSpeech(said.slice(at).join(" "), verse, { done }).lostAt === undefined;
}

/** The best way so far to get to a word of the verse, and the last step on it. */
type Way = {
  cost: number;
  back?: Way;
  /** The words heard in this step, and how many words of the verse they were. */
  heard: string[];
  wanted: number;
  state?: HeardState;
  /** For a word that isn't in the verse. */
  extra?: Extra;
};

export function matchSpeech(
  heard: string | Heard,
  verse: string[],
  { done = [], over = false }: Options = {},
): Match {
  const wanted: string[] = [];
  const owner: number[] = [];
  verse.forEach((word, i) =>
    spokenWords(word).forEach((part) => {
      wanted.push(part);
      owner.push(i);
    }),
  );
  const isDone = (j: number) => done.includes(owner[j] ?? -1);
  const text = wanted.join(" ");

  /** Skipping words of the verse, from the best way to the word before. */
  const withSkips = (ways: Way[]): Way[] => {
    for (let j = 1; j <= wanted.length; j++) {
      const before = ways[j - 1];
      if (!before) continue;
      const cost = before.cost + (isDone(j - 1) ? SKIP_DONE : SKIP);
      if (cost < (ways[j]?.cost ?? Infinity))
        ways[j] = { cost, back: before, heard: [], wanted: 1 };
    }
    return ways;
  };

  /** Carries every way on through one guess at the next piece. */
  const through = (start: Way[], words: string[], piece: number, guess: number): Way[] => {
    const rows = [start];
    for (let i = 1; i <= words.length; i++) {
      const above = rows[i - 1] ?? [];
      const word = words[i - 1] ?? "";
      const ways = above.map((back): Way => ({
        cost: back.cost + EXTRA,
        back,
        heard: [word],
        wanted: 0,
        extra: { word, piece, guess, at: i - 1 },
      }));
      const offer = (j: number, way: Way) => {
        if (way.cost <= (ways[j]?.cost ?? Infinity)) ways[j] = way;
      };
      const alone = knownRow(text, word);
      const joined = JOINED.map(([many, of]) => {
        const group = words.slice(Math.max(0, i - many), i);
        return { many, of, group, row: knownRow(text, `${group.join(" ")} ${of}`) };
      });
      for (let j = 1; j <= wanted.length; j++) {
        const back = above[j - 1];
        const how = (alone[j] ??= difference(word, wanted[j - 1] ?? ""));
        const state = how === 0 ? "said" : how < 1 ? "close" : "changed";
        if (back) offer(j, { cost: back.cost + how, back, heard: [word], wanted: 1, state });
        for (const { many, of, group, row } of joined) {
          const from = rows[i - many]?.[j - of];
          if (!from || from.cost >= (ways[j]?.cost ?? Infinity)) continue;
          const apart = (row[j] ??= unlike(group, wanted.slice(j - of, j)) ?? Infinity);
          if (apart === Infinity) continue;
          const cost = from.cost + 0.1 * (many + of - 1) + apart;
          offer(j, { cost, back: from, heard: group, wanted: of, state: "close" });
        }
      }
      rows.push(withSkips(ways));
    }
    return rows[words.length] ?? start;
  };

  let ways = withSkips([{ cost: 0, heard: [], wanted: 0 }]);
  const pieces = typeof heard === "string" ? [[heard]] : heard;
  for (const [piece, guesses] of pieces.entries()) {
    const start = ways;
    // Many guesses only differ in their commas.
    const texts = guesses.map((guess) => spokenWords(guess).join(" "));
    const [first = [], ...others] = texts.map((guess, i) =>
      texts.indexOf(guess) < i ? [] : through(start, guess ? guess.split(" ") : [], piece, i),
    );
    ways = [...first];
    for (const other of others) {
      other.forEach((way, j) => {
        if (way.cost + OTHER_GUESS < (ways[j]?.cost ?? Infinity)) ways[j] = way;
      });
    }
  }

  // The verse may not be finished, so find the place that fits what was heard best.
  let end = over ? wanted.length : 0;
  for (let j = 1; j <= wanted.length && !over; j++) {
    if ((ways[j]?.cost ?? 0) < (ways[end]?.cost ?? 0) - 1e-9) end = j;
  }
  const parts = wanted.map((_, j) => ({
    state: (j >= end ? "waiting" : isDone(j) ? "said" : "missed") as HeardState,
    heard: "",
  }));
  const rest: Extra[] = []; // Words heard since the last one that fits.
  let [right, wrong] = [0, 0]; // Words heard that fit, and that don't.
  let [run, runStart] = [0, end]; // The words at the end that don't fit, and where they start.
  let isRun = true;
  let [tail, isTail] = [0, true]; // Words at the end that do fit.
  let [lead, leadEnd] = [0, end]; // Words at the start that do fit, and where they stop.
  let j = end;
  for (let way = ways[end]; way?.back; way = way.back) {
    const fits = way.state === "said" || way.state === "close";
    if (fits) right += way.heard.length;
    else wrong += way.heard.length;
    // Short words sound like nearly anything, so those that are only close don't end the run.
    const pair = [way.heard, wanted.slice(j - way.wanted, j)];
    const isWeak = way.state === "close" && pair.some((words) => words.every(isShort));
    isRun &&= !fits || isWeak;
    if (isRun) run += fits ? 0.5 : way.heard.length;
    if (isRun && !fits) runStart = j - way.wanted;
    const isSure = fits && !isWeak;
    isTail &&= isSure;
    if (isTail) tail += way.heard.length;
    const isSkipped = way.heard.length === 0 && isDone(j - 1);
    if (isSure) lead += way.heard.length;
    if (!isSure && !isSkipped) [lead, leadEnd] = [0, j - way.wanted];
    if (way.state) {
      for (let k = j - way.wanted; k < j; k++) {
        parts[k] = { state: way.state, heard: k === j - way.wanted ? way.heard.join(" ") : "" };
      }
    } else if (way.extra && j === end) rest.unshift(way.extra);
    j -= way.wanted;
  }

  // Single words that went wrong while those around them are right: that is mostly the phone.
  // Only once it is over, because until then the word may still come.
  const isRight = (j: number) => j < 0 || j >= end || /said|close/.test(parts[j]?.state ?? "");
  let swallowed = Math.ceil(wanted.length / SWALLOWED);
  for (let k = 0; k < end && over; k++) {
    const part = parts[k];
    const word = wanted[k] ?? "";
    if (!part || isRight(k) || !isRight(k - 1) || !isRight(k + 1)) continue;
    const isSwallowed = part.state === "missed" && SMALL.has(word) && swallowed-- > 0;
    if (isSwallowed || (part.state === "changed" && halfAlike(part.heard, word))) {
      parts[k] = { ...part, state: "close" };
    }
  }

  const words = verse.map((word, i): HeardWord => {
    const mine = parts.filter((_, j) => owner[j] === i);
    const state = mine.reduce<HeardState>(
      (worst, part) => (WORST.indexOf(part.state) > WORST.indexOf(worst) ? part.state : worst),
      "said",
    );
    return {
      word,
      state,
      heard: mine
        .map((part) => part.heard)
        .filter(Boolean)
        .join(" "),
    };
  });
  const final = words[words.length - 1]?.state;
  const left = words.filter(({ state }) => state === "waiting").length;
  const finished = final !== undefined && final !== "waiting" && final !== "missed";
  const endedElse =
    left > 0 &&
    left <= Math.max(2, verse.length * ENDING) &&
    rest.length > 0 &&
    rest.length >= left - 1;
  // Someone who named the verse first, say, is saying the right words by now.
  const isOther = wrong >= LOST && wrong > right && tail < BACK;
  const begun = lead >= BACK ? leadEnd : 0;
  const lostFrom = isOther ? begun : run >= LOST ? runStart : undefined;
  const isLost =
    lostFrom !== undefined && !finished && !endedElse && !isFineSince(heard, verse, done);
  return {
    words,
    reached: words.filter((word) => word.state !== "waiting").length,
    finished,
    endedElse,
    lostAt: isLost ? (owner[lostFrom] ?? verse.length) : undefined,
    rest,
  };
}
