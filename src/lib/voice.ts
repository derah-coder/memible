/**
 * Reads a verse aloud: Barry Hays when there is a recording and internet, and the phone's own
 * voice when there isn't. Nothing plays until it is asked to.
 */
import { hasPhoneVoice, speak, unlockPhoneVoice, type Playing } from "./phone-voice";
import type { Verse } from "./verses";
import { letterCount } from "./words";

type Spoken = Pick<Verse, "id" | "version">;

/** Longer than this without a sound and the phone's voice takes over. */
const PATIENCE = 7000;
const TICK = 60;
const SLOW = 0.75;

const SLOW_KEY = "memible-slow-voice";
/** They chose the slower reading on the You screen. */
export function readsSlowly(): boolean {
  try {
    return localStorage.getItem(SLOW_KEY) === "on";
  } catch {
    return false;
  }
}
export function setReadsSlowly(slow: boolean): void {
  try {
    localStorage.setItem(SLOW_KEY, slow ? "on" : "off");
  } catch {
    // Private windows may refuse. It stays at the normal speed.
  }
}

/** Phones keep recordings for good. Raise this when src/data/hays changes. */
const EDITION = 1;
const recordingOf = (id: string) => `/voice/${id}?v=${EDITION}`;

/** The verse on screen, fetched ahead so a tap plays it at once. */
let ahead: { id: string; url?: string; missing?: boolean } | undefined;

/** One player for everything, because phones only let one that was tapped make a sound. */
let player: HTMLAudioElement | undefined;
/** The verse in the player. */
let loaded = "";

/** Fetches a verse's recording before it is asked for. About 100 KB. */
export function getReady({ id, version }: Spoken): void {
  if (version !== "BSB" || ahead?.id === id) return;
  if (ahead?.url) URL.revokeObjectURL(ahead.url);
  if (ahead?.id === loaded) loaded = ""; // The player's sound just went away.
  const mine: typeof ahead = { id };
  ahead = mine;
  fetch(recordingOf(id))
    .then((response) => {
      if (response.status === 404) mine.missing = true;
      if (!response.ok) throw new Error(`No recording of ${id}`);
      return response.blob();
    })
    .then((sound) => {
      if (ahead === mine) mine.url = URL.createObjectURL(sound);
    })
    .catch(() => {
      if (ahead === mine && !mine.missing) ahead = undefined; // Try again when it is asked for.
    });
}

/** Where in the reading each word starts, from 0 to 1. He rests at commas and full stops. */
export function wordStarts(words: string[]): number[] {
  const starts: number[] = [];
  let at = 0;
  words.forEach((word, i) => {
    starts.push(at);
    const rest = i === words.length - 1 ? 0 : /[.?!]["”’)]*$/.test(word) ? 900 : 550;
    at += 240 + 42 * letterCount(word) + (/[.?!,;:—]["”’)]*$/.test(word) ? rest : 0);
  });
  return starts.map((start) => start / at);
}

function playRecording(
  id: string,
  words: string[],
  from: number,
  slow: boolean,
  { onWord, onEnd, onFail }: Playing & { onFail: () => void },
): () => void {
  player ??= new Audio();
  const audio = player;
  const src = (ahead?.id === id && ahead.url) || recordingOf(id);
  // Slower and Hear it again go on with the sound that is already there.
  const isSame = loaded === id && audio.readyState > 0 && !audio.error;
  if (!isSame) {
    audio.src = src;
    loaded = id;
  }
  audio.preservesPitch = true;
  audio.defaultPlaybackRate = slow ? SLOW : 1;
  audio.playbackRate = slow ? SLOW : 1;

  const starts = wordStarts(words);
  const done = new AbortController();
  let live = true;
  let heard = false;
  let count = from;
  let last = -1;
  let movedAt = Date.now();

  const stop = () => {
    live = false;
    done.abort();
    clearInterval(timer);
    audio.pause();
  };
  const end = () => {
    if (!live) return;
    stop();
    onEnd(true);
  };
  const fail = () => {
    if (!live) return;
    stop();
    if (heard) onEnd(true);
    else {
      loaded = "";
      onFail();
    }
  };
  const goToStart = () => {
    const start = from === 0 ? 0 : (starts[from] ?? 0) * audio.duration;
    if (Number.isFinite(start) && Math.abs(audio.currentTime - start) > 0.05) {
      audio.currentTime = start;
    }
  };
  const look = () => {
    const { currentTime, duration, paused } = audio;
    if (currentTime !== last) {
      last = currentTime;
      movedAt = Date.now();
    } else if (Date.now() - movedAt > PATIENCE) {
      fail();
      return;
    }
    if (paused || !(duration > 0)) return;
    if (currentTime > 0) heard = true;
    const reached = starts.filter((start) => start * duration <= currentTime).length;
    if (heard && reached > count) {
      count = reached;
      onWord(count);
    }
  };

  const { signal } = done;
  if (isSame) goToStart();
  else audio.addEventListener("loadedmetadata", goToStart, { once: true, signal });
  audio.addEventListener("ended", end, { signal });
  audio.addEventListener("error", fail, { signal });
  const timer = setInterval(look, TICK);
  audio.play().catch(fail);
  return stop;
}

/** Starts reading at a word. Gives back a way to stop it. */
export function readAloud(
  verse: Spoken,
  words: string[],
  from: number,
  slow: boolean,
  { onWord, onEnd }: Playing,
): () => void {
  let stop: () => void;
  const speakInstead = () => {
    // The ESV may not be read by a computer voice.
    if (hasPhoneVoice() && verse.version !== "ESV")
      stop = speak(words, from, slow, { onWord, onEnd });
    else onEnd(false);
  };
  const mine = ahead?.id === verse.id ? ahead : undefined;
  const isHere = mine?.url !== undefined;
  if (verse.version !== "BSB" || mine?.missing || (!navigator.onLine && !isHere)) {
    stop = () => undefined;
    speakInstead();
  } else {
    unlockPhoneVoice(); // In case the recording fails after the tap is over.
    stop = playRecording(verse.id, words, from, slow, { onWord, onEnd, onFail: speakInstead });
  }
  return () => stop();
}
