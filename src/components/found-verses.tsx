import type { CSSProperties } from "react";
import { Tick } from "./ui-kit";
import type { Finding } from "@/hooks/use-find";
import type { BibleVerse } from "@/lib/bible";

/** How long the words are of four verses that aren't there yet. */
const WAITING = [
  [104, 30, 38, 34, 30, 44, 30, 22, 52, 22, 40, 36, 60, 30, 44],
  [96, 62, 46, 48, 22, 30, 44, 30, 46, 54, 34],
  [88, 36, 22, 30, 24, 46, 62, 24, 58, 34, 38, 46, 30, 52, 26, 60, 34],
  [98, 26, 30, 38, 34, 22, 24, 46, 34, 44, 30, 58, 34, 60, 44, 26, 52],
];
const later = (i: number) => ({ "--later": `${i * 90}ms` }) as CSSProperties;

/** The verses that fit what they wrote, four at a time. */
export function FoundVerses(props: {
  finding: Finding;
  picks: string[];
  onToggle: (verse: BibleVerse) => void;
}) {
  const { finding, picks, onToggle } = props;
  const isWaiting = finding.step === "others";
  const shown = isWaiting
    ? finding.shown.filter(({ verse }) => picks.includes(verse.id))
    : finding.shown;
  return (
    <>
      <div className="verse-list-top found-top">
        <span role="status">
          {isWaiting
            ? "Finding others…"
            : finding.byAI
              ? "AI found these. Pick any."
              : "These may fit. Pick any."}
        </span>
        {finding.hasOthers && !isWaiting && (
          <button type="button" className="text-link" onClick={finding.others}>
            Show others
          </button>
        )}
      </div>
      <section className="verse-list found-list" aria-label="Verses that fit">
        {shown.map(({ verse, why }, i) => {
          const isOn = picks.includes(verse.id);
          return (
            <button
              key={verse.id}
              type="button"
              className="found-row"
              style={later(i)}
              aria-pressed={isOn}
              onClick={() => onToggle(verse)}
            >
              <span className="found-place">
                {verse.reference}
                <Tick on={isOn} />
              </span>
              {why && <span className="found-why">{why}</span>}
              <span className="found-text">{verse.text}</span>
            </button>
          );
        })}
        {isWaiting &&
          WAITING.map((bars, i) => (
            <div key={i} className="found-row is-waiting" style={later(i)} aria-hidden="true">
              {bars.map((width, j) => (
                <i key={j} style={{ width }} />
              ))}
            </div>
          ))}
      </section>
    </>
  );
}
