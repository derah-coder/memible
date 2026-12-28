import { useEffect, useLayoutEffect, useRef } from "react";
import type { Level } from "@/lib/schedule";
import { hiddenWords, openingWords, splitWord, wordsOf } from "@/lib/words";

const LARGEST = 37;
const SMALLEST = 20;
const SUN = 160;
/** The empty part under the last line of words. */
const SLACK = 6;

export type WordLook =
  | "open"
  | "helped" // Open, with a blue line: they were shown it
  | "slip" // Came out differently
  | "unsaid" // Showing, not said yet
  | "unsaid-next"
  | "boxed"
  | "boxed-next"
  | "gap" // Boxed, but its full stop or comma still shows
  | "letter" // Only the first letter shows
  | "letter-next";

const COVERED: WordLook[] = ["boxed", "boxed-next", "gap", "letter", "letter-next"];

type Props = {
  words: string[];
  look: WordLook[];
  /** The verse numbers of a passage, by the word they stand before. */
  numbers?: Record<number, number>;
  /** The tallest the panel and the cards behind it will get. The words are sized to fit above. */
  below: number;
  /** The next word, kept in view when a long passage has to scroll. */
  at: number;
};

/**
 * The verse on the practice screen. Hidden words keep their real letters, only invisible,
 * so every box is exactly as wide as its word and nothing moves when the verse appears.
 */
export function VerseWords({ words, look, numbers = {}, below, at }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const verse = useRef<HTMLParagraphElement>(null);
  const tallest = useRef(below);
  const text = words.join(" ");

  useLayoutEffect(() => {
    tallest.current = Math.max(tallest.current, below);
  }, [below]);

  useLayoutEffect(() => {
    const fit = () => {
      const box = area.current;
      const line = verse.current;
      const screen = box?.closest<HTMLElement>(".practice");
      if (!box || !line || !screen) return;
      const style = getComputedStyle(screen);
      const scale = Number(style.getPropertyValue("--scale")) || 1;
      const space = getComputedStyle(box);
      const bottom =
        parseFloat(style.paddingBottom) +
        parseFloat(space.marginBottom) +
        parseFloat(space.paddingTop) +
        parseFloat(space.paddingBottom);
      const room = screen.clientHeight - box.offsetTop - tallest.current - SUN * scale - bottom;
      let size = LARGEST;
      line.style.fontSize = `${size}px`;
      while (size > SMALLEST && (line.offsetHeight > room || line.scrollWidth > box.clientWidth)) {
        size -= 1;
        line.style.fontSize = `${size}px`;
      }
    };
    fit();
    let live = true;
    void document.fonts?.ready.then(() => live && fit());
    window.addEventListener("resize", fit);
    return () => {
      live = false;
      window.removeEventListener("resize", fit);
    };
  }, [text]);

  useEffect(() => {
    const box = area.current;
    if (!box) return;
    // The room changes with the panel and with the phone's keyboard.
    const follow = () => {
      const long = box.scrollHeight > box.clientHeight + SLACK;
      box.toggleAttribute("data-long", long);
      const word = verse.current?.children[at];
      if (long && word instanceof HTMLElement) {
        box.scrollTop = word.offsetTop - box.clientHeight / 2;
      }
    };
    follow();
    const watcher = new ResizeObserver(follow);
    watcher.observe(box);
    return () => watcher.disconnect();
  }, [at, text]);

  const label = words
    .map((word, i) => (COVERED.includes(look[i] ?? "open") ? "blank" : word))
    .join(" ");

  return (
    <div className="word-area" ref={area}>
      <p ref={verse} className="verse" aria-label={label}>
        {words.map((word, i) => {
          const { first, rest, end } = splitWord(word);
          return (
            <span
              key={i}
              className={`word is-${look[i] ?? "open"} ${word.endsWith("—") ? "dash" : ""}`}
              data-number={numbers[i]}
            >
              <span className="word-box">
                <span className="word-first">{first}</span>
                <span className="word-rest">{rest}</span>
              </span>
              <span className="word-end">{end}</span>
            </span>
          );
        })}
      </p>
    </div>
  );
}

/** "1 J" for 1 John: the number alone could be any of a few books. */
const firstOf = (part: string) => (/^\d /.test(part) ? 3 : 1);

/** The title, "Matthew 7:7–10", covered part by part once they have to say where it is from. */
export function ReferenceWords({ parts, look }: { parts: string[]; look: WordLook[] }) {
  const isCovered = look.some((one) => COVERED.includes(one));
  const label = parts.map((part, i) => (COVERED.includes(look[i] ?? "open") ? "blank" : part));
  const [book, chapter, verses] = parts.map((part, i) => (
    <span key={i} className={`part is-${look[i] ?? "open"}`}>
      <span className="word-box">
        <span className="word-first">{part.slice(0, firstOf(part))}</span>
        <span className="word-rest">{part.slice(firstOf(part))}</span>
      </span>
    </span>
  ));
  return (
    <h1 className="reference" {...(isCovered ? { "aria-label": label.join(" ") } : {})}>
      {book}{" "}
      <span className="numbers">
        {chapter}
        {verses && <span className="colon">:</span>}
        {verses}
      </span>
    </h1>
  );
}

/** A long verse shows only its opening words on a card. */
const LONG_PREVIEW = 26;

/** The small preview on the front card, which changes with the level. */
export function VersePreview({ text, level }: { text: string; level: Level }) {
  const long = wordsOf(text).length > LONG_PREVIEW + 4;
  const words = wordsOf(long ? openingWords(text, LONG_PREVIEW) : text);
  const hidden = hiddenWords(words, level);
  return (
    <div className={`preview preview-${level.toLowerCase()}`} aria-hidden="true">
      {words.map((word, i) => {
        const { first, rest, end } = splitWord(word);
        if (!hidden.has(i)) return <span key={i}>{word}</span>;
        if (level === "Letters") return <span key={i}>{first + end}</span>;
        const width = Math.max(12, (first + rest).length * (level === "Memory" ? 7.5 : 9));
        return (
          <span key={i}>
            <span className="preview-bar" style={{ width }} />
            {level === "Gaps" && end}
          </span>
        );
      })}
    </div>
  );
}
