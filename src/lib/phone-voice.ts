/** Reads a verse aloud with the phone's own voice, for when there is no recording to play. */
import { letterCount } from "./words";

export function hasPhoneVoice(): boolean {
  return "speechSynthesis" in window;
}

let unlocked = false;

/** Phones only let this voice speak later if it first spoke inside a tap. This says nothing. */
export function unlockPhoneVoice(): void {
  if (unlocked || !hasPhoneVoice()) return;
  unlocked = true;
  const nothing = new SpeechSynthesisUtterance(" ");
  nothing.volume = 0;
  window.speechSynthesis.speak(nothing);
}

/** About how long a word takes, for phones that don't say which word they are on. */
function pace(word: string, slow: boolean): number {
  return (170 + 42 * letterCount(word)) * (slow ? 1.4 : 1);
}

export type Playing = {
  onWord: (count: number) => void;
  /** Says whether any of it was heard. */
  onEnd: (heard: boolean) => void;
};

/** Starts reading at a word. Gives back a way to stop it. */
export function speak(
  words: string[],
  from: number,
  slow: boolean,
  { onWord, onEnd }: Playing,
): () => void {
  const synth = window.speechSynthesis;
  const rest = words.slice(from);
  // "LORD" in capitals can be spelled out letter by letter.
  const text = rest.map((word) => word.replace(/LORD/g, "Lord")).join(" ");
  let live = true;
  let marked = false;
  let count = from;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const move = (next: number) => {
    if (!live || next <= count) return;
    count = next;
    onWord(count);
  };
  const stop = () => {
    live = false;
    clearTimeout(timer);
    clearTimeout(guard);
    synth.cancel();
  };
  const end = () => {
    if (!live) return;
    stop();
    onEnd(marked || count > from);
  };
  // Some phones never say they finished.
  const long = rest.reduce((sum, word) => sum + pace(word, slow), 0);
  const guard = setTimeout(end, long * 3 + 4000);
  const step = () => {
    const word = words[count];
    if (!live || marked || word === undefined) return;
    timer = setTimeout(
      () => {
        move(count + 1);
        step();
      },
      pace(word, slow),
    );
  };

  const say = (again: boolean) => {
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = "en-US";
    speech.rate = slow ? 0.65 : 0.9;
    speech.onstart = () => step();
    speech.onboundary = (event) => {
      if (event.name && event.name !== "word") return;
      marked = true; // The phone tells us, so stop guessing.
      clearTimeout(timer);
      move(from + text.slice(0, event.charIndex).split(" ").length);
    };
    const over = () => {
      if (!live) return;
      if (marked || count > from || !again) return end();
      // Voices sometimes drop the first thing they are given, so ask once more.
      clearTimeout(timer);
      timer = setTimeout(() => live && say(false), 250);
    };
    speech.onend = over;
    speech.onerror = over;
    synth.speak(speech);
  };
  // Stopping when nothing is playing can swallow what comes next.
  if (synth.speaking || synth.pending) synth.cancel();
  say(true);
  return stop;
}
