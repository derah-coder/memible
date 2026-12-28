import { useLayoutEffect, useRef } from "react";
import type { Level } from "@/lib/schedule";
import { hiddenWords, splitWord } from "@/lib/words";

const LARGEST = 37;
const SMALLEST = 20;

/**
 * The verse on the practice screen. Hidden words keep their real letters, only invisible,
 * so every box is exactly as wide as its word and nothing moves when the verse appears.
 *
 * `spare` is the room that goes away once the panel grows. The text is sized without it,
 * so it stays the same size before and after.
 */
export function VerseWords({
  words,
  level,
  shown,
  spare,
}: {
  words: string[];
  level: Level;
  shown: boolean;
  spare: number;
}) {
  const area = useRef<HTMLDivElement>(null);
  const verse = useRef<HTMLParagraphElement>(null);
  const spareNow = useRef(spare);
  const text = words.join(" ");

  useLayoutEffect(() => {
    spareNow.current = spare;
  }, [spare]);

  // Not re-run on `spare`: the panel is still sliding then, so the room would measure wrong.
  useLayoutEffect(() => {
    const fit = () => {
      const box = area.current;
      const line = verse.current;
      if (!box || !line) return;
      box.style.minHeight = "0"; // Measure the room there is, not the room the words push for.
      const room = box.clientHeight - spareNow.current;
      let size = LARGEST;
      line.style.fontSize = `${size}px`;
      while (size > SMALLEST && (line.offsetHeight > room || line.scrollWidth > box.clientWidth)) {
        size -= 1;
        line.style.fontSize = `${size}px`;
      }
      box.style.minHeight = "";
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

  const hidden = shown ? new Set<number>() : hiddenWords(words, level);
  const label =
    shown || level === "Read"
      ? text
      : words.map((word, i) => (hidden.has(i) ? "blank" : word)).join(" ");

  return (
    <div className="word-area" ref={area}>
      <p
        ref={verse}
        className={`verse ${!shown && level === "Read" ? "unsaid" : ""}`}
        aria-label={label}
      >
        {words.map((word, i) => {
          const { first, rest, end } = splitWord(word);
          const state = !hidden.has(i) ? "open" : level === "Letters" ? "letter" : "boxed";
          return (
            <span key={i} className={`word ${state} ${level === "Gaps" ? "keep-end" : ""}`}>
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

/** The small preview on the front card, which changes with the level. */
export function VersePreview({ text, level }: { text: string; level: Level }) {
  const words = text.split(" ");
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
