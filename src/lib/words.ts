import type { Level } from "./schedule";

export type WordParts = { first: string; rest: string; end: string };

/** Splits "God." into its first letter, the rest, and the punctuation after it. */
export function splitWord(raw: string): WordParts {
  const end = raw.match(/[.,;:!?”’"]+$/)?.[0] ?? "";
  const word = raw.slice(0, raw.length - end.length);
  const lead = word.match(/^[^\p{L}\p{N}]+/u)?.[0].length ?? 0;
  return { first: word.slice(0, lead + 1), rest: word.slice(lead + 1), end };
}

export function letterCount(raw: string): number {
  return raw.replace(/[^\p{L}]/gu, "").length;
}

/** Which words a level hides. Gaps hides the longest word in every four. */
export function hiddenWords(words: string[], level: Level): Set<number> {
  if (level === "Read") return new Set();
  if (level !== "Gaps") return new Set(words.keys());
  const hidden = new Set<number>();
  for (let start = 0; start < words.length; start += 4) {
    let longest = start;
    for (let i = start; i < Math.min(start + 4, words.length); i++) {
      if (letterCount(words[i] ?? "") > letterCount(words[longest] ?? "")) longest = i;
    }
    hidden.add(longest);
  }
  return hidden;
}
