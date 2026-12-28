/**
 * Lines up what the phone heard with the words of a verse, so a skipped or changed word is
 * noticed without the rest falling out of place.
 */
export type HeardState = "said" | "close" | "changed" | "missed" | "waiting";
export type HeardWord = { word: string; state: HeardState; heard: string };
export type Match = {
  words: HeardWord[];
  /** How many words have been passed, right or wrong. */
  reached: number;
  /** The last word was said. */
  finished: boolean;
  /** They seem to have ended the verse with other words than its own. */
  endedElse: boolean;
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
  "there their theyre",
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
  cannot: "can not",
  whoever: "who ever",
};

/** Lowercase words with no punctuation, contractions spelled out. */
export function spokenWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[-—–/]/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z0-9']/g, "").replace(/^'+|'+$/g, ""))
    .filter(Boolean)
    .flatMap((word) => (SPELLED_OUT[word] ?? inWords(word)).split(" "))
    .map((word) => word.replace(/'/g, ""))
    .filter(Boolean);
}

/** How many letters differ. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        (row[j] ?? 0) + 1,
        (next[j - 1] ?? 0) + 1,
        (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

const stem = (word: string) =>
  word.replace(/ie[ds]$/, "y").replace(/(ings?|ed|es|s|eth|est|d)$/, "");

/** 0 is the same word, 1 is a different one. */
function difference(heard: string, wanted: string): number {
  const group = soundGroup.get(heard);
  if (heard === wanted || (group !== undefined && group === soundGroup.get(wanted))) return 0;
  const shortest = Math.min(heard.length, wanted.length);
  if (shortest >= 3 && stem(heard) === stem(wanted)) return 0.2;
  if (shortest >= 4 && distance(heard, wanted) <= (shortest >= 7 ? 2 : 1)) return 0.3;
  return 1;
}

const EXTRA = 0.8;
const SKIP = 1;
const SKIP_DONE = 0.01;
/** How close to the end other words can be taken for the ending. */
const ENDING = 0.25;
type Step = "both" | "extra" | "skip";
const WORST: HeardState[] = ["said", "close", "changed", "missed", "waiting"];

export function matchSpeech(
  heardText: string,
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
  const heard = spokenWords(heardText);
  const isDone = (j: number) => done.includes(owner[j] ?? -1);
  const skipCost = (j: number) => (isDone(j) ? SKIP_DONE : SKIP);
  const cost: number[][] = [];
  const from: Step[][] = [];
  for (let i = 0; i <= heard.length; i++) {
    const costs = [i * EXTRA];
    const steps: Step[] = ["extra"];
    for (let j = 1; j <= wanted.length; j++) {
      if (i === 0) {
        costs[j] = (costs[j - 1] ?? 0) + skipCost(j - 1);
        steps[j] = "skip";
        continue;
      }
      const above = cost[i - 1] ?? [];
      const both = (above[j - 1] ?? 0) + difference(heard[i - 1] ?? "", wanted[j - 1] ?? "");
      const skip = (costs[j - 1] ?? 0) + skipCost(j - 1);
      const extra = (above[j] ?? 0) + EXTRA;
      costs[j] = Math.min(both, skip, extra);
      steps[j] = both <= skip && both <= extra ? "both" : extra <= skip ? "extra" : "skip";
    }
    cost.push(costs);
    from.push(steps);
  }

  // The verse may not be finished, so find the place that fits what was heard best.
  const last = cost[heard.length] ?? [];
  let end = over ? wanted.length : 0;
  for (let j = 1; j <= wanted.length && !over; j++) {
    if ((last[j] ?? 0) < (last[end] ?? 0) - 1e-9) end = j;
  }
  const parts = wanted.map((_, j) => ({
    state: (j >= end ? "waiting" : isDone(j) ? "said" : "missed") as HeardState,
    heard: "",
  }));
  let after = 0; // Words heard since the last one that fits.
  for (let i = heard.length, j = end; i > 0 || j > 0;) {
    const step = from[i]?.[j];
    if (step === "both") {
      const how = difference(heard[i - 1] ?? "", wanted[j - 1] ?? "");
      parts[j - 1] = {
        state: how === 0 ? "said" : how < 1 ? "close" : "changed",
        heard: heard[i - 1] ?? "",
      };
      i--;
      j--;
    } else if (step === "extra") {
      if (j === end) after++;
      i--;
    } else j--;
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
  return {
    words,
    reached: words.filter((word) => word.state !== "waiting").length,
    finished: final !== undefined && final !== "waiting" && final !== "missed",
    endedElse:
      left > 0 && left <= Math.max(2, verse.length * ENDING) && after > 0 && after >= left - 1,
  };
}
