import type { Version } from "./bible";
import { dayKey, shiftDays } from "./days";
import type { Level } from "./schedule";

/** How much a verse is practised in a day. */
export type Size = "quick" | "full" | "deep";
/** Never said before, said on one or two days, or learned. */
export type Stage = "new" | "learning" | "known";

/** How a verse went on one day. Only the latest day is kept. */
export type Turns = {
  day: string;
  /** How many times it should be said right that day. */
  of: number;
  /** What its day looks like: see lib/goes.ts. Set by the first go. */
  stage?: Stage;
  size?: Size;
  /** The words the last go was about, from one up to another. */
  part?: [from: number, to: number];
  /** Times it was done with more help than suggested. */
  eased?: number;
  /** Times it was said, and how many of them were right. */
  done: number;
  right: number;
  /** The help last used, and whether a word went wrong with it. */
  level: Level;
  slipped: boolean;
  /** Its place among all the cards said that day. */
  last: number;
};

export type Verse = {
  id: string;
  reference: string;
  text: string;
  version: Version;
  /** For a passage: how many words there are up to the end of each of its verses. */
  ends?: number[];
  /** How many different days it has been said. */
  said: number;
  /** Where it is on the ladder in schedule.ts. -1 before it has ever been said. */
  step: number;
  /** Empty when it has never been said. */
  lastSaid: string;
  /** Empty while it waits its turn in a bundle. */
  due: string;
  /** Learned before Memible, so it is tried from memory first. */
  old?: boolean;
  /** The day it opened as the next verse of a bundle, so that day can offer it early. */
  offered?: string;
  turns?: Turns;
};

export type Bundle = {
  id: string;
  name: string;
  /** Verses from different places. They stay separate cards, a passage becomes one. */
  mixed: boolean;
  verseIds: string[];
};

type Demo = [id: string, reference: string, text: string, ...numbers: number[]];

/** Practised verses for ?demo=1. The numbers: days said, step, days since, days until due. */
const demo: Demo[] = [
  [
    "PSA.119.11",
    "Psalm 119:11",
    "I have hidden Your word in my heart that I might not sin against You.",
    5,
    4,
    61,
    0,
  ],
  ["PSA.23.1", "Psalm 23:1", "The LORD is my shepherd; I shall not want.", 4, 3, 21, 0],
  [
    "PHP.4.6",
    "Philippians 4:6",
    "Be anxious for nothing, but in everything, by prayer and petition, with thanksgiving, present your requests to God.",
    3,
    2,
    7,
    0,
  ],
  [
    "ROM.12.12",
    "Romans 12:12",
    "Be joyful in hope, patient in affliction, persistent in prayer.",
    1,
    0,
    1,
    0,
  ],
  [
    "JHN.15.5",
    "John 15:5",
    "I am the vine and you are the branches. The one who remains in Me, and I in him, will bear much fruit. For apart from Me you can do nothing.",
    2,
    1,
    1,
    3,
  ],
  [
    "JOS.1.9",
    "Joshua 1:9",
    "Have I not commanded you to be strong and courageous? Do not be afraid; do not be discouraged, for the LORD your God is with you wherever you go.",
    3,
    2,
    1,
    6,
  ],
  [
    "PSA.46.10",
    "Psalm 46:10",
    "“Be still and know that I am God; I will be exalted among the nations, I will be exalted over the earth.”",
    4,
    3,
    7,
    14,
  ],
  [
    "PHP.4.13",
    "Philippians 4:13",
    "I can do all things through Christ who gives me strength.",
    7,
    6,
    240,
    126,
  ],
];

/** Words said, by how many days ago. */
const demoSaid = { 61: 150, 21: 240, 7: 305, 5: 190, 4: 344, 2: 268, 1: 412 };

export function demoWords(today: Date): Record<string, number> {
  return Object.fromEntries(
    Object.entries(demoSaid).map(([ago, words]) => [dayKey(shiftDays(today, -ago)), words]),
  );
}

export function demoVerses(today: Date): Verse[] {
  return demo.map(([id, reference, text, said = 0, step = 0, ago = 0, next = 0]) => ({
    id,
    reference,
    text,
    version: "BSB",
    said,
    step,
    lastSaid: dayKey(shiftDays(today, -ago)),
    due: dayKey(shiftDays(today, next)),
  }));
}
