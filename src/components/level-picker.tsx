import { useLayoutEffect, useRef } from "react";
import { isCalm, SMOOTH } from "@/lib/leaving";
import { levels, type Level } from "@/lib/schedule";

type Props = { value: Level; suggested: Level; onChange: (level: Level) => void };

/** Read, Gaps, Letters, Memory. The gold dot marks today's suggestion. */
export function LevelPicker({ value, suggested, onChange }: Props) {
  const group = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const before = useRef<{ left: number; right: number } | undefined>(undefined);
  // The pill slides from the last one to the new one.
  useLayoutEffect(() => {
    if (!group.current || !mark.current) return;
    const pill = mark.current.getBoundingClientRect();
    const { left: edge } = group.current.getBoundingClientRect();
    const now = { left: pill.left - edge, right: pill.right - edge };
    const was = before.current;
    before.current = now;
    if (!was || isCalm()) return;
    mark.current.animate(
      [{ left: `${was.left - now.left}px`, right: `${now.right - was.right}px` }, {}],
      { duration: 350, easing: SMOOTH },
    );
  }, [value]);
  return (
    <div ref={group} className="levels" role="group" aria-label="How much help">
      {levels.map((level) => (
        <button
          key={level}
          type="button"
          className="level"
          onClick={() => onChange(level)}
          aria-pressed={value === level}
          aria-label={suggested === level ? `${level}, recommended today` : level}
        >
          <span className="level-pill">
            {value === level && <span ref={mark} className="level-mark" aria-hidden="true" />}
            {suggested === level && <span className="suggestion" aria-hidden="true" />}
            {level}
          </span>
        </button>
      ))}
    </div>
  );
}
