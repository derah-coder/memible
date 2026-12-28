import type { Level } from "./schedule";

export type WordParts = { first: string; rest: string; end: string };

const isWord = (piece: string) => /[\p{L}\p{N}]/u.test(piece);

/** The words of a verse. "morning—the" is two words, and the dash stays with the first. */
export function wordsOf(text: string): string[] {
  const words: string[] = [];
  for (const piece of text.replace(/—(?=\S)/g, "— ").split(/\s+/)) {
    const last = words[words.length - 1] ?? "";
    // A stray mark on its own, like a closing quote after a space, belongs to the word beside it.
    if (last && !(isWord(piece) && isWord(last))) words[words.length - 1] = last + piece;
    else words.push(piece);
  }
  return words.filter(Boolean);
}

/** Splits "God." into its first letter, the rest, and the punctuation after it. */
export function splitWord(raw: string): WordParts {
  const end = raw.match(/[.,;:!?”’"—)…]+$/)?.[0] ?? "";
  const word = raw.slice(0, raw.length - end.length);
  const lead = word.match(/^[^\p{L}\p{N}]+/u)?.[0].length ?? 0;
  return { first: word.slice(0, lead + 1), rest: word.slice(lead + 1), end };
}

/** Just the word, for "You said “stored”". */
export function bareWord(raw: string): string {
  return raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

export function letterCount(raw: string): number {
  return raw.replace(/[^\p{L}]/gu, "").length;
}

/** The letters and numbers of a word, for comparing what was typed. */
export function plainWord(raw: string): string {
  return raw.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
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

/** The opening words of a verse: enough to know which one it is. */
export function openingWords(text: string, count: number): string {
  const words = wordsOf(text);
  if (words.length <= count) return text;
  return `${words
    .slice(0, count)
    .join(" ")
    .replace(/[^\p{L}\p{N}]+$/u, "")}…`;
}

/** The opening words of a verse in at most this many letters, for a narrow row. */
export function openingLetters(text: string, most: number): string {
  let opening = "";
  for (const word of wordsOf(text.replace(/^[^\p{L}\p{N}]+/u, ""))) {
    const longer = opening ? `${opening} ${word}` : word;
    if (opening && longer.length > most) break;
    opening = longer;
  }
  return `${opening.replace(/[^\p{L}\p{N}]+$/u, "")}…`;
}
