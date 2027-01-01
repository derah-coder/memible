/** Saying one verse, step by step. No browser here, so every path can be tested. */
import { coveredBy, levelOf, type SayIt } from "./exercises";
import type { Heard } from "./match";
import { matchCard, partsOf, typeParts, type CardMatch } from "./reference";
import { levels, type Level } from "./schedule";
import { bareWord, hiddenWords, plainWord, wordsOf } from "./words";

export type Phase =
  | "ready" // Waiting for a tap on the sun
  | "asking" // "Can Memible listen?"
  | "listening"
  | "hearing" // The verse is being read to them
  | "typing"
  | "checking" // They say it, then look at the words themselves
  | "blocked" // The microphone is off
  | "slip" // A word came out differently
  | "done";

/** How they last chose to say it. The next card starts the same way. */
export type Way = "say" | "type" | "check";
export type Slip = { at: number; heard: string };
/** Sound but no words, no words for a while, or words that weren't this verse at all. */
export type Trouble = "loud" | "quiet" | "other";

export type Practice = {
  /** The words of the verse, and then where it is from: the book, the chapter, the verses. */
  words: string[];
  /** How many words the verse itself has. */
  length: number;
  level: Level;
  suggested: Level;
  /** The words to leave out, when that isn't simply what the level leaves out. */
  hidden: number[] | undefined;
  /** What to do, until something has been said. */
  task: string;
  phase: Phase;
  /** The microphone is really on. Until then it only says "Get ready". */
  hears: boolean;
  /** Words done so far. */
  said: number;
  /** Something has been said or typed, so the level stays put. */
  begun: boolean;
  /** Words done without the microphone, so it needn't hear them. */
  given: number[];
  /** Words they were shown or had to fix. */
  helped: number[];
  /** Said some of it with more help than suggested. */
  eased: boolean;
  /** Their own answer, when it differs from what Memible worked out. */
  missed: boolean | undefined;
  slips: Slip[];
  /** The words being said again after a slip. */
  fixing: number[] | undefined;
  fixed: boolean;
  trouble: Trouble | undefined;
  typed: string;
  wrong: boolean;
  /** Words read aloud so far, and whether it was heard to the end. */
  played: number;
  heard: boolean;
  slow: boolean;
  /** They judged it themselves. */
  judged: boolean;
};

export type Action =
  | { type: "level"; level: Level }
  | { type: "ask" }
  | { type: "listen" }
  | { type: "hears" }
  | { type: "pause" }
  | { type: "heard"; text: string | Heard }
  | { type: "finished"; text: string | Heard }
  | { type: "lost"; text: string | Heard }
  | { type: "turn" }
  | { type: "trouble"; trouble: Practice["trouble"] }
  | { type: "blocked" }
  | { type: "type" }
  | { type: "typed"; text: string }
  | { type: "submit" }
  | { type: "say" }
  | { type: "check" }
  | { type: "show" }
  | { type: "hint" }
  | { type: "play"; from: number; slow: boolean }
  | { type: "played"; count: number }
  | { type: "stopPlaying"; toEnd: boolean }
  | { type: "fix" }
  | { type: "wasRight" }
  | { type: "flip" };

export function startPractice(
  text: string,
  how: SayIt,
  suggested: Level,
  way: Way,
  /** For "Grow": where the new part starts. */
  known?: number,
  /** To be said after the verse. A part of a verse has none. */
  reference = "",
): Practice {
  const verse = wordsOf(text);
  const blank: Practice = {
    words: [...verse, ...partsOf(reference)],
    length: verse.length,
    level: levelOf[how],
    suggested,
    hidden: coveredBy(verse, how, known),
    task: TASK[how],
    phase: way === "check" ? "checking" : "ready",
    hears: false,
    said: 0,
    begun: false,
    given: [],
    helped: [],
    eased: false,
    missed: undefined,
    slips: [],
    fixing: undefined,
    fixed: false,
    trouble: undefined,
    typed: "",
    wrong: false,
    played: 0,
    heard: false,
    slow: false,
    judged: false,
  };
  return way === "type" ? practise(blank, { type: "type" }) : blank;
}

/** The parts of where it is from. */
const places = ({ words, length }: Practice) => words.map((_, i) => i).slice(length);

/** The verse is said, and now they say where it is from. */
export function isNaming(state: Practice): boolean {
  const { phase, said, length, words } = state;
  const isOver = phase === "done" || phase === "slip" || phase === "hearing";
  return !isOver && said >= length && length < words.length;
}

/** The words that are covered, whether or not they have been said yet. */
export function covered(state: Practice): Set<number> {
  if (state.fixing) return new Set(state.fixing);
  const verse = state.hidden ?? hiddenWords(state.words.slice(0, state.length), state.level);
  // With gaps the book still shows, and the numbers don't.
  const named = state.level === "Read" ? [] : places(state).slice(state.level === "Gaps" ? 1 : 0);
  return new Set([...verse, ...named]);
}

/** The words to be said this time: all of them, or only the part being fixed. */
function part(state: Practice): number[] {
  return state.fixing ?? state.words.map((_, i) => i);
}

const upTo = (count: number) => Array.from({ length: count }, (_, i) => i);

/** What was heard so far, next to the words to be said. */
export function follow(state: Practice, text: string | Heard, over = false): CardMatch {
  const mine = part(state);
  const wordsAt = (some: number[]) => some.map((i) => state.words[i] ?? "");
  return matchCard(
    text,
    wordsAt(mine.filter((at) => at < state.length)),
    wordsAt(mine.filter((at) => at >= state.length)),
    { done: mine.flatMap((at, i) => (state.given.includes(at) ? [i] : [])), over },
  );
}

/** Typing with gaps jumps over the words that already show. */
function skipShown(state: Practice, from: number): number {
  if (!state.fixing && state.level !== "Gaps") return from;
  const hidden = covered(state);
  let at = from;
  while (at < state.words.length && !hidden.has(at)) at++;
  return at;
}

const usesMoreHelp = (state: Practice) =>
  levels.indexOf(state.level) < levels.indexOf(state.suggested);

function moveTo(state: Practice, said: number): Practice {
  const next = {
    ...state,
    said,
    given: [...new Set([...state.given, ...upTo(said).slice(state.said)])],
    begun: true,
    typed: "",
    wrong: false,
    eased: state.eased || (said > 0 && usesMoreHelp(state)),
  };
  return said >= state.words.length ? finish(next) : next;
}

function finish(state: Practice): Practice {
  return {
    ...state,
    phase: "done",
    said: state.words.length,
    fixed: state.fixing !== undefined,
    fixing: undefined,
    trouble: undefined,
  };
}

/** More words wrong than this share is not worth going through one by one. */
const TOO_MANY = 0.4;

function judge(state: Practice, text: string | Heard): Practice {
  const mine = part(state);
  const match = follow(state, text, true);
  const slips = match.words.flatMap((word, i) => {
    const at = mine[i] ?? 0;
    const wrong = word.state === "changed" || word.state === "missed" || word.state === "waiting";
    // Being shown a word already counts as help. When fixing, it has to come out right.
    return wrong && (state.fixing || !state.helped.includes(at)) ? [{ at, heard: word.heard }] : [];
  });
  if (slips.length === 0) return finish({ ...state, slips: [] });
  const inVerse = slips.filter(({ at }) => at < state.length);
  if (!state.fixing && inVerse.length > Math.max(2, state.length * TOO_MANY)) {
    return { ...state, phase: "ready", said: 0, given: [], begun: false, trouble: "other" };
  }
  return { ...state, phase: "slip", said: state.words.length, slips, trouble: undefined };
}

/** Other words came where the next ones should be. What was right stays done. */
function lose(state: Practice, text: string | Heard): Practice {
  const mine = part(state);
  const { words, lostAt = 0 } = follow(state, text);
  // Done another way before that, so it stays done.
  let said = mine[lostAt] ?? state.words.length;
  while (state.given.includes(said)) said++;
  const wrong = mine.filter((at, i) => {
    const missed = /changed|missed/.test(words[i]?.state ?? "");
    return missed && i < lostAt && !state.given.includes(at);
  });
  return {
    ...state,
    phase: "ready",
    said,
    given: upTo(said),
    helped: [...new Set([...state.helped, ...wrong])],
    begun: state.begun && said > 0,
    trouble: "other",
  };
}

function typeWords(state: Practice, text: string, last: boolean): Practice {
  let next = state;
  const parts = text.split(/\s+/);
  const complete = last || /\s$/.test(text) ? parts.length : parts.length - 1;
  for (let i = 0; i < parts.length; i++) {
    const typed = parts[i] ?? "";
    if (!plainWord(typed)) continue;
    if (next.phase === "done") return next;
    if (isNaming(next)) return typePlace(next, parts.slice(i).join(" "), last);
    if (plainWord(typed) === plainWord(next.words[next.said] ?? "")) {
      next = moveTo(next, skipShown(next, next.said + 1));
    } else {
      return { ...next, typed: parts.slice(i).join(" ").trim(), wrong: i < complete };
    }
  }
  return next.phase === "done" ? next : { ...next, typed: "", wrong: false };
}

/** The book, the chapter and the verses, typed one by one or all together. */
function typePlace(state: Practice, text: string, last: boolean): Practice {
  const names = state.words.slice(state.length);
  const from = state.said - state.length;
  const { count, left, wrong } = typeParts(text, names, from, last || /\s$/.test(text));
  const next = count > from ? moveTo(state, state.length + count) : state;
  return next.phase === "done" ? next : { ...next, typed: left, wrong };
}

export function practise(state: Practice, action: Action): Practice {
  switch (action.type) {
    case "level": {
      if (state.phase === "done" || state.phase === "slip") return state;
      const { level } = action;
      const next = {
        ...state,
        level,
        hidden: undefined,
        task: TASK[level],
        typed: "",
        wrong: false,
      };
      if (state.phase !== "typing") return next;
      return { ...next, said: skipShown(next, state.begun ? state.said : 0) };
    }
    case "ask":
      return { ...state, phase: "asking" };
    case "listen":
      return { ...state, phase: "listening", hears: false, trouble: undefined };
    case "hears":
      return state.phase === "listening" ? { ...state, hears: true } : state;
    case "pause":
      return { ...state, phase: "ready", trouble: undefined };
    case "heard": {
      if (state.phase !== "listening") return state;
      const { reached } = follow(state, action.text);
      const said = Math.max(state.said, part(state)[reached] ?? state.words.length);
      if (said === state.said) return state.trouble ? { ...state, trouble: undefined } : state;
      return {
        ...state,
        said,
        begun: true,
        trouble: undefined,
        eased: state.eased || usesMoreHelp(state),
      };
    }
    case "finished":
      return state.phase === "listening" ? judge(state, action.text) : state;
    case "lost":
      return state.phase === "listening" ? lose(state, action.text) : state;
    case "turn":
      return state.phase === "listening" && state.said < state.length
        ? { ...state, said: state.length, begun: true, trouble: undefined }
        : state;
    case "trouble":
      return state.phase === "listening" ? { ...state, trouble: action.trouble } : state;
    case "blocked":
      return { ...state, phase: "blocked", trouble: undefined };
    case "type": {
      const next = {
        ...state,
        phase: "typing" as const,
        trouble: undefined,
        typed: "",
        wrong: false,
      };
      return { ...next, said: skipShown(next, next.said) };
    }
    case "typed":
      return state.phase === "typing" ? typeWords(state, action.text, false) : state;
    case "submit":
      return state.phase === "typing" ? typeWords(state, state.typed, true) : state;
    case "say": {
      // The microphone starts from nothing, so what is done already stays done.
      const said = state.begun || state.fixing ? state.said : 0;
      return {
        ...state,
        phase: "ready",
        said,
        given: upTo(said),
        typed: "",
        wrong: false,
        trouble: undefined,
      };
    }
    case "check":
      return { ...state, phase: "checking", typed: "", wrong: false, trouble: undefined };
    case "show":
      // First the verse, then where it is from.
      if (
        state.level !== "Read" &&
        state.said < state.length &&
        part(state).some((at) => at >= state.length)
      ) {
        return { ...state, said: state.length, begun: true };
      }
      return finish({ ...state, judged: true, eased: state.eased || usesMoreHelp(state) });
    case "hint": {
      const at = skipShown(state, state.said);
      if (at >= state.words.length) return state;
      const helped = state.helped.includes(at) ? state.helped : [...state.helped, at];
      const after = state.phase === "typing" ? skipShown(state, at + 1) : at + 1;
      // While listening the last word still has to be said, so only typing can finish here.
      if (state.phase === "listening" && after >= state.words.length) {
        const given = [...state.given, at];
        return { ...state, helped, given, said: state.words.length, trouble: undefined };
      }
      return moveTo({ ...state, helped, trouble: undefined }, after);
    }
    case "play":
      return {
        ...state,
        phase: "hearing",
        played: action.from,
        slow: action.slow,
        // Hearing a verse they should be recalling gives the answer away.
        eased: state.eased || usesMoreHelp(state),
      };
    case "played":
      return state.phase === "hearing" ? { ...state, played: action.count } : state;
    case "stopPlaying":
      if (state.phase !== "hearing") return state;
      return { ...state, phase: "ready", played: 0, heard: state.heard || action.toEnd };
    case "fix": {
      // A few words around each slip, enough to say it as a phrase.
      const inVerse = state.slips.filter(({ at }) => at < state.length);
      const near = (i: number) => inVerse.some(({ at }) => i >= at - 1 && i <= at + 2);
      const fixing = [
        ...upTo(state.length).filter(near),
        // Where it is from is always said as a whole.
        ...(inVerse.length < state.slips.length ? places(state) : []),
      ];
      const slipped = state.slips.map(({ at }) => at);
      return {
        ...state,
        phase: "ready",
        fixing,
        given: [],
        said: fixing[0] ?? 0,
        helped: [...new Set([...state.helped, ...slipped])],
      };
    }
    case "wasRight": {
      // It misheard: nothing counts against them.
      const slipped = state.slips.map(({ at }) => at);
      return {
        ...finish({ ...state, slips: [], fixing: undefined }),
        helped: state.fixing ? state.helped.filter((at) => !slipped.includes(at)) : state.helped,
      };
    }
    case "flip":
      return { ...state, missed: !isMissed(state) };
  }
}

/** Whether the verse should come back sooner. */
export function isMissed(state: Practice): boolean {
  return state.missed ?? (state.helped.length > 0 || state.eased);
}

/** Words went wrong and weren't put right. Doing it with more help isn't that. */
export function isSlipped(state: Practice): boolean {
  return state.missed ?? (state.helped.length > 0 && !state.fixed);
}

const TASK: Record<SayIt, string> = {
  Read: "Read it out loud",
  Gaps: "Say it with the missing words",
  Other: "Say it with the missing words",
  Ending: "Say it. The end is missing.",
  Beginning: "Say it. The start is missing.",
  Every: "Say it with parts missing",
  Grow: "Say it. The start is missing.",
  Letters: "Say it from the first letters",
  Memory: "Say it from memory",
};

/** The one quiet line under the reference: how they are saying it, then how it went. */
export function lineFor(state: Practice): string {
  const count = state.length;
  const right = count - state.helped.filter((at) => at < count).length;
  const how = state.task;
  if (state.phase === "hearing") return "Listen, then say it";
  if (state.trouble === "loud") return "It’s too loud to hear you";
  if (state.trouble === "other") return "That didn’t match. Try again.";
  if (state.phase === "listening" && state.heard && !state.begun) return "Your turn";
  if (isNaming(state)) return state.wrong ? "Not that one. Try again." : placeLine(state);
  if (state.phase === "checking") {
    return state.level === "Read" ? how : "Say it, then check the words";
  }
  if (state.wrong) return "Not that word. Try again.";
  if (state.phase === "slip") return countLine(count - slipsInVerse(state).length, count);
  if (state.phase !== "done") return state.fixing ? "Just this part" : how;
  if (state.fixed) return "You fixed it";
  if (state.judged) return state.level === "Read" ? how : "Did you get every word?";
  return state.eased && state.helped.length === 0 ? how : countLine(right, count);
}

const countLine = (right: number, count: number) =>
  right === count ? `All ${count} words` : `${right} of ${count} words`;

const slipsInVerse = ({ slips, length }: Practice) => slips.filter(({ at }) => at < length);

/** What to say after the verse, in the words it is made of. */
function placeLine({ words, length }: Practice): string {
  const [, , verses] = words.slice(length);
  if (verses === undefined) return "Now the book and chapter";
  return `Now the book, chapter and verse${/\D/.test(verses) ? "s" : ""}`;
}

/** "You said “stored”", once a word came out differently. */
export function slipLine(state: Practice): string {
  const [first] = state.slips;
  if (!first) return "";
  const count = slipParts(state);
  if (count > 1) {
    const isMixed = slipsInVerse(state).length < state.slips.length;
    return `${count} ${isMixed ? "parts" : "words"} were different`;
  }
  if (first.heard) return `You said “${first.heard}”`;
  if (first.at >= state.length) return `You left out “${placeOf(state)}”`;
  return `You left out “${bareWord(state.words[first.at] ?? "")}”`;
}

/** The parts of where it is from that went wrong, written together: "119:11". */
function placeOf({ words, length, slips }: Practice): string {
  const [book, chapter, verses] = words
    .slice(length)
    .map((part, i) => (slips.some(({ at }) => at === length + i) ? part : ""));
  const numbers = [chapter, verses].filter(Boolean).join(":");
  return [book, numbers].filter(Boolean).join(" ");
}

/** How many things there are to fix. Where it is from counts as one. */
export function slipParts(state: Practice): number {
  const inVerse = slipsInVerse(state).length;
  return inVerse + (inVerse < state.slips.length ? 1 : 0);
}
