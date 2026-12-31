/** A small picture for each bundle, in the app's own colours and shapes. */
import type { ReactElement } from "react";

const INK = "var(--ink)";
const BLUE = "var(--blue)";
const MID = "var(--blue-mid)";
const SOFT = "var(--blue-soft)";
const SKY = "var(--sky)";
const SUN = "var(--sun)";
const WHITE = "var(--white)";
/** The dark just around a flame. */
const GLOW = "color-mix(in srgb, var(--blue) 28%, var(--ink))";

const FRUITS = [
  [63, 25],
  [80, 21],
  [97, 25],
  [50, 42],
  [70, 40],
  [90, 40],
  [110, 42],
  [60, 58],
  [100, 58],
];

const PICTURES: Record<string, { back: string; shapes: ReactElement }> = {
  // A sheep on a quiet hill.
  "psalm-23": {
    back: SOFT,
    shapes: (
      <>
        <circle cx="124" cy="26" r="12" fill={SUN} />
        <ellipse cx="136" cy="112" rx="84" ry="44" fill={MID} />
        <ellipse cx="54" cy="116" rx="104" ry="42" fill={BLUE} />
        <path
          d="M58 68v15M69 70v14M86 70v14M96 68v15"
          stroke={INK}
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M56 70a12 12 0 0 1-3-23 13 13 0 0 1 16-13 15 15 0 0 1 25 2 12 12 0 0 1 11 16 11 11 0 0 1-9 18Z"
          fill={WHITE}
        />
        <ellipse cx="52" cy="50" rx="10" ry="12" fill={INK} />
        <circle cx="49" cy="48" r="1.8" fill={WHITE} />
      </>
    ),
  },
  // The sun is still there, behind the cloud.
  worried: {
    back: BLUE,
    shapes: (
      <>
        <circle cx="103" cy="38" r="20" fill={SUN} />
        <path d="M52 72a17 17 0 0 1 1-34 25 25 0 0 1 47-3 19 19 0 0 1 9 37Z" fill={WHITE} />
        <path
          d="M60 82l-4 9M80 82l-4 9M100 82l-4 9"
          stroke={SOFT}
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
      </>
    ),
  },
  // A candle in the quiet.
  prayer: {
    back: INK,
    shapes: (
      <>
        <circle cx="80" cy="36" r="46" fill={GLOW} />
        <circle cx="80" cy="36" r="29" fill={BLUE} />
        <path d="M80 14c9 11 13 17 13 25a13 13 0 0 1-26 0c0-8 4-14 13-25Z" fill={SUN} />
        <path d="M80 50v10" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
        <path d="M66 63q0-5 5-5h18q5 0 5 5v40H66Z" fill={WHITE} />
        <path d="M66 63q0-5 5-5h5v14a5 5 0 0 1-10 0Z" fill={SKY} />
      </>
    ),
  },
  // Said on a mountain.
  beatitudes: {
    back: SOFT,
    shapes: (
      <>
        <circle cx="118" cy="28" r="12" fill={SUN} />
        <path d="M62 100 106 54q7-7 14 0l50 46Z" fill={MID} />
        <path d="M-14 100 50 28q8-9 16 0l64 72Z" fill={BLUE} />
        <path d="M34.9 45 50 28q8-9 16 0l15.1 17-11 6-12.1-8-12.1 8Z" fill={WHITE} />
      </>
    ),
  },
  // A heart inside a heart.
  love: {
    back: SKY,
    shapes: (
      <>
        <path
          d="M80 88C52 70 42 56 42 41a19 19 0 0 1 38-6 19 19 0 0 1 38 6c0 15-10 29-38 47Z"
          fill={BLUE}
        />
        <path
          d="M80 69C66 60 61 53 61 45a9.5 9.5 0 0 1 19-3 9.5 9.5 0 0 1 19 3c0 8-5 15-19 24Z"
          fill={SUN}
        />
      </>
    ),
  },
  // Nine fruits, one for each in the verse.
  fruit: {
    back: MID,
    shapes: (
      <>
        <ellipse cx="80" cy="106" rx="96" ry="18" fill={BLUE} />
        <path d="M75 60h10l3 34H72Z" fill={INK} />
        <path
          d="M54 70a20 20 0 0 1-6-39 24 24 0 0 1 32-20 24 24 0 0 1 32 20 20 20 0 0 1-6 39Z"
          fill={INK}
        />
        {FRUITS.map(([x, y]) => (
          <circle key={`${x} ${y}`} cx={x} cy={y} r="5" fill={SUN} />
        ))}
      </>
    ),
  },
  // A joyful noise, ringing out.
  "psalm-100": {
    back: SKY,
    shapes: (
      <>
        <circle cx="80" cy="100" r="84" fill={SOFT} />
        <circle cx="80" cy="100" r="63" fill={MID} />
        <circle cx="80" cy="100" r="42" fill={BLUE} />
        <circle cx="80" cy="100" r="22" fill={SUN} />
      </>
    ),
  },
  // A shield.
  armor: {
    back: MID,
    shapes: (
      <>
        <path d="M80 10 114 21v27c0 22-15 36-34 44C61 84 46 70 46 48V21Z" fill={INK} />
        <path d="M80 10 114 21v27c0 22-15 36-34 44Z" fill={BLUE} />
        <path
          d="M80 28v42M65 42h30"
          stroke={SUN}
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
        />
      </>
    ),
  },
  // The cross at sunrise.
  "good-news": {
    back: SOFT,
    shapes: (
      <>
        <circle cx="80" cy="74" r="38" fill={SUN} />
        <path d="M80 18v60M62 36h36" stroke={INK} strokeWidth="8" strokeLinecap="round" />
        <path
          d="M36 42v40M26 53h20M124 42v40M114 53h20"
          stroke={BLUE}
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path d="M-6 100V88Q80 58 166 88v12Z" fill={INK} />
      </>
    ),
  },
};

export function BundleArt({ id }: { id: string }) {
  const picture = PICTURES[id];
  if (!picture) return null;
  return (
    <svg
      className="bundle-art"
      viewBox="0 0 160 100"
      preserveAspectRatio="xMidYMid slice"
      style={{ background: picture.back }}
      aria-hidden="true"
    >
      {picture.shapes}
    </svg>
  );
}
