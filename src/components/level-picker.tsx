import { levels, type Level } from "@/lib/schedule";

type Props = { value: Level; suggested: Level; onChange: (level: Level) => void };

/** Read, Gaps, Letters, Memory. The gold dot marks today's suggestion. */
export function LevelPicker({ value, suggested, onChange }: Props) {
  return (
    <div className="levels" role="group" aria-label="How much help">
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
            {suggested === level && <span className="suggestion" aria-hidden="true" />}
            {level}
          </span>
        </button>
      ))}
    </div>
  );
}
