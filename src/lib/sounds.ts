/**
 * The short sounds for getting something right. They are made here from plain notes, so there
 * is nothing to download, and they never play while the microphone is listening.
 */
type Note = { pitch: number; at: number; long: number; loud?: number };
export type Sound = "tap" | "wrong" | "right" | "slip" | "verse" | "day";

const C = 523.25;
/** A note so many half steps above middle C's octave. */
const up = (steps: number) => C * 2 ** (steps / 12);

const SOUNDS: Record<Sound, Note[]> = {
  tap: [{ pitch: up(7), at: 0, long: 0.16 }],
  wrong: [
    { pitch: up(-9), at: 0, long: 0.14 },
    { pitch: up(-12), at: 0.1, long: 0.22 },
  ],
  right: [
    { pitch: up(7), at: 0, long: 0.16 },
    { pitch: up(12), at: 0.1, long: 0.42 },
  ],
  slip: [
    { pitch: up(-1), at: 0, long: 0.18, loud: 0.7 },
    { pitch: up(-5), at: 0.13, long: 0.34, loud: 0.7 },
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

const KEY = "memible-sounds";

export function soundsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSounds(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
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
  if (!soundsOn() || typeof AudioContext === "undefined") return;
  try {
    speaker ??= new AudioContext();
    if (speaker.state !== "running") void speaker.resume().catch(() => undefined);
  } catch {
    // No sound on this device. Everything it says is on the screen too.
  }
}

/** `step` lifts it a little, so a few right taps in a row climb. */
export function playSound(sound: Sound, step = 0): void {
  if (!soundsOn()) return;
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
    for (const { pitch, at, long, loud = 1 } of SOUNDS[sound]) {
      const volume = to.createGain();
      volume.connect(mine);
      volume.gain.setValueAtTime(0.0001, start + at);
      volume.gain.exponentialRampToValueAtTime(LOUD * loud, start + at + 0.012);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + at + long);
      // A soft note with a little shine on top, like a small bell.
      for (const [times, share] of [
        [1, 1],
        [2, 0.25],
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
  // Asleep after the microphone or a phone call. A sound that comes late is worse than none.
  if (to.state === "running") play();
  else {
    const asked = Date.now();
    void to
      .resume()
      .then(() => Date.now() - asked < 400 && play())
      .catch(() => undefined);
  }
}
