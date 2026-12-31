import { letterCount } from "@/lib/words";

export type RayTone = "empty" | "said" | "helped" | "played";

const MOST_HALF_RAYS = 36;

/** The half sun on the practice screen: one ray per word, longer words get longer rays. */
export function HalfSun({ words, tones }: { words: string[]; tones: RayTone[] }) {
  const cy = 172;
  // A long passage shares its rays out: each one stands for a few words in a row.
  const count = Math.min(words.length, MOST_HALF_RAYS);
  const rays = Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * words.length) / count);
    const to = Math.floor(((i + 1) * words.length) / count);
    const mine = tones.slice(from, to);
    const tone = mine.includes("empty") ? "empty" : mine.includes("helped") ? "helped" : mine[0];
    return { word: words[from] ?? "", tone: tone ?? "empty" };
  });
  return (
    <svg className="half-sun" viewBox="0 0 350 160" aria-hidden="true">
      {rays.map(({ word, tone }, i) => {
        const turn = count > 1 ? -168 + (156 * i) / (count - 1) : -90;
        const length = Math.min(46, 12 + 2.8 * letterCount(word));
        return (
          <rect
            key={i}
            className={`ray-${tone}`}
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
const MAX_DOTS = 40;

/**
 * The full sun on the all-done screen: one ray per word of today's verses, thinned out past 64,
 * and a dot around it for every extra card said after them.
 */
export function FullSun(props: { words: string[]; extra?: number; isTicked?: boolean }) {
  const { words, extra = 0, isTicked = true } = props;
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
          className="ray-said"
          x={140 + 99}
          y={140 - thick / 2}
          width={9 + 2.6 * Math.min(letterCount(word), 10)}
          height={thick}
          rx={thick / 2}
          transform={`rotate(${-90 + (360 * i) / shown.length} 140 140)`}
        />
      ))}
      {Array.from({ length: Math.min(MAX_DOTS, extra) }, (_, i) => (
        <circle
          key={i}
          className="sun-dot"
          cx={140}
          cy={140 - 147}
          r={5}
          transform={`rotate(${(360 * i) / MAX_DOTS} 140 140)`}
        />
      ))}
      <circle className="sun-fill" cx="140" cy="140" r="84" />
      {isTicked && <path className="sun-tick" d="M123 142l12 12 23-24" />}
    </svg>
  );
}

/** The big sun over a finished passage: one ray for each of its verses. */
export function PassageSun({ verses }: { verses: number }) {
  const turn = verses > 1 ? 120 / (verses - 1) : 0;
  const thick = Math.max(5, Math.min(16, 200 / verses));
  return (
    <svg className="passage-sun" viewBox="0 0 390 330" aria-hidden="true">
      {Array.from({ length: verses }, (_, i) => (
        <rect
          key={i}
          className="ray-said"
          x={195 + 150}
          y={262 - thick / 2}
          width={i % 2 ? 42 : 56}
          height={thick}
          rx={thick / 2}
          transform={`rotate(${verses > 1 ? -150 + turn * i : -90} 195 262)`}
        />
      ))}
      <circle className="sun-fill" cx="195" cy="262" r="128" />
      <path className="sun-tick" d="M171 214l17 17 33-35" />
    </svg>
  );
}

/** The sun coming up from behind the first card, for a first day back. */
export function SideSun() {
  const rays = [12, 18, 13, 20, 14, 20, 13, 16];
  return (
    <svg className="side-sun" viewBox="0 0 180 90" aria-hidden="true">
      {rays.map((width, i) => (
        <rect
          key={i}
          className="ray-said"
          x={90 + 58}
          y={82 - 4}
          width={width}
          height="8"
          rx="4"
          transform={`rotate(${-172 + 24 * i} 90 82)`}
        />
      ))}
      <circle className="sun-fill" cx="90" cy="82" r="47" />
    </svg>
  );
}

/** The one sun of Add verses. It moves from place to place, and turns while it looks. */
export function TurningSun() {
  return (
    <svg className="turning-sun" viewBox="-72 -72 144 144" aria-hidden="true">
      <g>
        {Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x="42"
            y="-3.5"
            width={i % 2 ? 12 : 17}
            height="7"
            rx="3.5"
            transform={`rotate(${30 * i})`}
          />
        ))}
      </g>
      <circle r="34" />
    </svg>
  );
}

/** The sun at the top of Progress. */
export function RisingSun() {
  const rays = [18, 30, 22, 36, 26, 34, 24, 36, 20, 30, 18];
  return (
    <svg
      className="rising-sun"
      viewBox="0 0 350 160"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      {rays.map((width, i) => (
        <rect
          key={i}
          className="ray-said"
          x={175 + 116}
          y={160 - 5}
          width={width}
          height="10"
          rx="5"
          transform={`rotate(${-165 + 15 * i} 175 160)`}
        />
      ))}
      <circle className="sun-fill" cx="175" cy="160" r="100" />
    </svg>
  );
}

const SPLASH_RAYS: [width: number, turn: number][] = [
  [27, -158],
  [42, -138.6],
  [52, -119.1],
  [42, -99.7],
  [42, -80.3],
  [32, -60.9],
  [32, -41.4],
  [47, -22],
];

const PAGE_EDGE = "M0 480C48 438 146 438 195 490C244 438 342 438 390 480V844H0Z";
const COVER = "M0 498C48 456 146 456 195 506C244 456 342 456 390 498V844H0Z";

/** The open Bible alone, for screens with something else behind it. */
export function Book() {
  return (
    <svg
      className="book"
      viewBox="0 446 390 398"
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
    >
      <path className="page-edge" d={PAGE_EDGE} />
      <path className="cover" d={COVER} />
    </svg>
  );
}

/** The sun rising over an open Bible. Without internet it is behind a cloud. */
export function Sunrise(props: {
  still?: boolean;
  cloudy?: boolean;
  /** A tick in the sun. */
  ticked?: boolean;
  /** This many cards slide into the Bible. */
  cards?: number;
  /** The sun only peeks out. */
  low?: boolean;
  /** The sun is up, and the Bible is drawn on its own in front of whatever comes between. */
  high?: boolean;
}) {
  const { still, cloudy, ticked, cards = 0, low, high } = props;
  const lift = high ? -172 : low ? 66 : 0;
  return (
    // "slice" crops the picture on other phone shapes instead of stretching the sun.
    <svg
      className={`sunrise ${still ? "is-still" : ""}`}
      viewBox="0 0 390 844"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <g className="splash-sun sun-fill" {...(lift && { transform: `translate(0 ${lift})` })}>
        <g className="splash-rays">
          {SPLASH_RAYS.map(([width, turn]) => (
            <rect
              key={turn}
              x="345"
              y="444"
              width={width}
              height="16"
              rx="8"
              transform={`rotate(${turn} 195 452)`}
            />
          ))}
        </g>
        <circle cx="195" cy="452" r="128" />
      </g>
      {cloudy && (
        <g className="cloud">
          <circle cx="196" cy="378" r="34" />
          <circle cx="240" cy="356" r="46" />
          <circle cx="288" cy="376" r="36" />
          <rect x="162" y="372" width="162" height="40" rx="20" />
        </g>
      )}
      {ticked && <path className="sun-tick is-big" d="M169 402l18 18 36-38" />}
      {cards > 0 && (
        <g className="tucked">
          {Array.from({ length: cards }, (_, i) => (
            <rect
              key={i}
              className={`tucked-${i}`}
              x="40"
              y={206 + 50 * i}
              width="310"
              height="170"
              rx="20"
            />
          ))}
        </g>
      )}
      {!high && (
        <>
          <path className="page-edge" d={PAGE_EDGE} />
          <path className="cover" d={COVER} />
        </>
      )}
    </svg>
  );
}

export function Splash({ onDone }: { onDone: () => void }) {
  return (
    <button className="splash" onClick={onDone} aria-label="Open Memible">
      <Sunrise />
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
