/**
 * The short sounds for getting something right, or not quite. They are made here from plain
 * notes, so there is nothing to download, and they never play while the microphone is listening.
 */
type Note = {
  pitch: number;
  at: number;
  long: number;
  loud?: number;
  /** How much of the note an octave higher is mixed in. A phone's speaker barely plays low ones. */
  shine?: number;
};
export type Sound = "tap" | "wrong" | "right" | "slip" | "verse" | "day";

const C = 523.25;
/** A note so many half steps above middle C's octave. */
const up = (steps: number) => C * 2 ** (steps / 12);

const SOUNDS: Record<Sound, Note[]> = {
  tap: [{ pitch: up(7), at: 0, long: 0.16 }],
  wrong: [
    { pitch: up(-3), at: 0, long: 0.13, shine: 0.5 },
    { pitch: up(-6), at: 0.09, long: 0.2, shine: 0.5 },
  ],
  right: [
    { pitch: up(7), at: 0, long: 0.16 },
    { pitch: up(12), at: 0.1, long: 0.42 },
  ],
  slip: [
    { pitch: up(0), at: 0, long: 0.2, loud: 0.9, shine: 0.5 },
    { pitch: up(-5), at: 0.15, long: 0.42, loud: 0.9, shine: 0.5 },
  ],
  verse: [
    { pitch: up(0), at: 0, long: 0.16 },
    { pitch: up(4), at: 0.09, long: 0.16 },
    { pitch: up(7), at: 0.18, long: 0.16 },
    { pitch: up(12), at: 0.27, long: 0.6 },
  ],
  day: [
    { pitch: up(0), at: 0, long: 0.2 },
    { pitch: up(4), at: 0.12, long: 0.2 },
    { pitch: up(7), at: 0.24, long: 0.2 },
    { pitch: up(12), at: 0.38, long: 1.2 },
    { pitch: up(7), at: 0.38, long: 1.2, loud: 0.6 },
    { pitch: up(4), at: 0.38, long: 1.2, loud: 0.6 },
    { pitch: up(16), at: 0.52, long: 1.1, loud: 0.5 },
  ],
};
const LOUD = 0.16;
/** A phone takes a moment to switch from the microphone back to its speaker. */
const PATIENCE = 1200;

const KEY = "memible-sounds";
const MISS_KEY = "memible-miss-sounds";
/** The soft ones for a word that wasn't right. */
const MISSES: Sound[] = ["wrong", "slip"];

/** The sounds for getting it right, or the soft ones for missing a word. */
export function soundsOn(kind: "right" | "miss" = "right"): boolean {
  try {
    const right = localStorage.getItem(KEY);
    // Someone who turned them all off when there was one switch still hears none.
    return ((kind === "miss" && localStorage.getItem(MISS_KEY)) || right) !== "off";
  } catch {
    return true;
  }
}

export function setSounds(on: boolean, kind: "right" | "miss" = "right"): void {
  try {
    // The other one stays as it is.
    if (kind === "right") localStorage.setItem(MISS_KEY, soundsOn("miss") ? "on" : "off");
    localStorage.setItem(kind === "miss" ? MISS_KEY : KEY, on ? "on" : "off");
  } catch {
    // Private windows may refuse. The sounds stay as they were.
  }
}

let speaker: AudioContext | undefined;
/** Everything playing goes through this, so it can be cut off. */
let mixer: GainNode | undefined;

/** Call this before the microphone turns on, so it doesn't hear the end of a sound. */
export function hushSounds(): void {
  mixer?.disconnect();
  mixer = undefined;
}

/** Call this inside a tap: phones keep a page silent until it was tapped. */
export function wakeSounds(): void {
  if (!(soundsOn() || soundsOn("miss")) || typeof AudioContext === "undefined") return;
  try {
    speaker ??= new AudioContext();
    if (speaker.state !== "running") void speaker.resume().catch(() => undefined);
  } catch {
    // No sound on this device. Everything it says is on the screen too.
  }
}

/** `step` lifts it a little, so a few right taps in a row climb. */
export function playSound(sound: Sound, step = 0): void {
  if (!soundsOn(MISSES.includes(sound) ? "miss" : "right")) return;
  wakeSounds();
  const to = speaker;
  if (!to) return;
  hushSounds();
  const mine = to.createGain();
  mine.connect(to.destination);
  mixer = mine;
  const play = () => {
    if (mixer !== mine) return; // Hushed, or another sound came after it.
    const start = to.currentTime + 0.01;
    const lift = 2 ** (Math.min(step, 7) / 12);
    for (const { pitch, at, long, loud = 1, shine = 0.25 } of SOUNDS[sound]) {
      const volume = to.createGain();
      volume.connect(mine);
      volume.gain.setValueAtTime(0.0001, start + at);
      volume.gain.exponentialRampToValueAtTime(LOUD * loud, start + at + 0.012);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + at + long);
      // A soft note with a little shine on top, like a small bell.
      for (const [times, share] of [
        [1, 1],
        [2, shine],
      ] as const) {
        const tone = to.createOscillator();
        const part = to.createGain();
        part.gain.value = share;
        tone.type = times === 1 ? "triangle" : "sine";
        tone.frequency.value = pitch * lift * times;
        tone.connect(part).connect(volume);
        tone.start(start + at);
        tone.stop(start + at + long + 0.02);
      }
    }
  };
  // Asleep after the microphone or a phone call. A sound that comes very late is worse than none.
  if (to.state === "running") play();
  else {
    const asked = Date.now();
    void to
      .resume()
      .then(() => Date.now() - asked < PATIENCE && play())
      .catch(() => undefined);
  }
}
