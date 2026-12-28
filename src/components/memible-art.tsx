import { letterCount } from "@/lib/words";

/** The half sun on the practice screen: one ray per word, longer words get longer rays. */
export function HalfSun({ words, checked }: { words: string[]; checked: boolean }) {
  const cy = checked ? 176 : 172;
  return (
    <svg className="half-sun" viewBox="0 0 350 160" aria-hidden="true">
      {words.map((word, i) => {
        const turn = words.length > 1 ? -168 + (156 * i) / (words.length - 1) : -90;
        const length = Math.min(46, 12 + 2.8 * letterCount(word));
        return (
          <rect
            key={i}
            className={checked ? "ray-after" : "ray-before"}
            x={175 + 127}
            y={cy - 5}
            width={length}
            height="10"
            rx="5"
            transform={`rotate(${turn} 175 ${cy})`}
          />
        );
      })}
      <circle className="sun-fill" cx="175" cy={cy} r="110" />
    </svg>
  );
}

const MAX_RAYS = 64;

/** The full sun on the all-done screen: one ray per word said today, thinned out past 64. */
export function FullSun({ words }: { words: string[] }) {
  const shown =
    words.length > MAX_RAYS
      ? Array.from(
          { length: MAX_RAYS },
          (_, i) => words[Math.floor((i * words.length) / MAX_RAYS)] ?? "",
        )
      : words;
  const thick = Math.max(5, Math.min(9, 380 / Math.max(1, shown.length)));
  return (
    <svg className="full-sun" viewBox="0 0 280 280" aria-hidden="true">
      {shown.map((word, i) => (
        <rect
          key={i}
          className="ray-after"
          x={140 + 99}
          y={140 - thick / 2}
          width={9 + 2.6 * Math.min(letterCount(word), 10)}
          height={thick}
          rx={thick / 2}
          transform={`rotate(${-90 + (360 * i) / shown.length} 140 140)`}
        />
      ))}
      <circle className="sun-fill" cx="140" cy="140" r="84" />
      <path className="sun-tick" d="M123 142l12 12 23-24" />
    </svg>
  );
}

export function Splash({ onDone }: { onDone: () => void }) {
  return (
    <button className="splash" onClick={onDone} aria-label="Open Memible">
      {/* "slice" crops the picture on other phone shapes instead of stretching the sun. */}
      <svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g fill="#f4bd45" className="splash-sun">
          <g className="splash-rays">
            <rect x="345" y="444" width="27" height="16" rx="8" transform="rotate(-158 195 452)" />
            <rect
              x="345"
              y="444"
              width="42"
              height="16"
              rx="8"
              transform="rotate(-138.6 195 452)"
            />
            <rect
              x="345"
              y="444"
              width="52"
              height="16"
              rx="8"
              transform="rotate(-119.1 195 452)"
            />
            <rect x="345" y="444" width="42" height="16" rx="8" transform="rotate(-99.7 195 452)" />
            <rect x="345" y="444" width="42" height="16" rx="8" transform="rotate(-80.3 195 452)" />
            <rect x="345" y="444" width="32" height="16" rx="8" transform="rotate(-60.9 195 452)" />
            <rect x="345" y="444" width="32" height="16" rx="8" transform="rotate(-41.4 195 452)" />
            <rect x="345" y="444" width="47" height="16" rx="8" transform="rotate(-22 195 452)" />
          </g>
          <circle cx="195" cy="452" r="128" />
        </g>
        <path d="M0 480C48 438 146 438 195 490C244 438 342 438 390 480V844H0Z" fill="#fbf8f1" />
        <path d="M0 498C48 456 146 456 195 506C244 456 342 456 390 498V844H0Z" fill="#1d3461" />
      </svg>
      <span className="splash-name">
        <span className="wordmark">
          Mem
          <span className="logo-i">
            ı<span className="logo-dot" />
          </span>
          ble
        </span>
        <span className="tagline">Verses that come back to you</span>
      </span>
    </button>
  );
}

/** Gold tally marks: four strokes, then one across for the fifth. */
export function Tally({ count }: { count: number }) {
  const marks = ["M3 3V23", "M12 3V23", "M21 3V23", "M30 3V23", "M1 19L34 7"].slice(0, count);
  const width = count >= 5 ? 34 : Math.max(0, count * 9 - 2);
  return (
    <svg className="tally" viewBox={`0 0 ${width + 2} 26`} width={width} aria-hidden="true">
      <path d={marks.join(" ")} />
    </svg>
  );
}
