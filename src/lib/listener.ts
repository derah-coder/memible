/**
 * Listens through the browser's own speech recognition. Browsers differ a lot here: some stop
 * after every pause, some send the whole sentence again each time, some don't have it at all.
 */
import { spokenWords, type Heard } from "./match";

type Results = ArrayLike<ArrayLike<{ transcript: string }>>;
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: Results }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onsoundstart: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechWindow = {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

function recognizer(): (new () => Recognition) | undefined {
  if (typeof window === "undefined") return undefined;
  const speech = window as unknown as SpeechWindow;
  return speech.SpeechRecognition ?? speech.webkitSpeechRecognition;
}

export function canListen(): boolean {
  return recognizer() !== undefined;
}

type Events = {
  /** The microphone is really on. Anything said before this is lost. */
  on: () => void;
  /** Everything heard so far. */
  heard: (heard: Heard) => void;
  /** Sound but no words, or nothing for a while. */
  trouble: (kind: "loud" | "quiet") => void;
  /** The microphone is off, or this browser can't listen after all. */
  blocked: (kind: "microphone" | "listening") => void;
};

/** Some phones send each result as the whole sentence so far, others send it in pieces. */
export function joinResults(results: Results): Heard {
  const pieces: Heard = [];
  for (const result of Array.from(results)) {
    const guesses = Array.from(result, ({ transcript }) => transcript.trim()).filter(Boolean);
    const [text] = guesses;
    if (!text) continue;
    const before = pieces[pieces.length - 1]?.[0];
    const longer =
      before !== undefined && spokenWords(text).join(" ").startsWith(spokenWords(before).join(" "));
    if (longer) pieces[pieces.length - 1] = guesses;
    else pieces.push(guesses);
  }
  return pieces;
}

const best = (heard: Heard) => heard.map(([first]) => first).join(" ");

/**
 * Some iPhones start over with empty hands after a pause, and what was said before it is gone.
 * Then there are suddenly far fewer words, and other ones than it began with.
 */
export function startsOver(before: Heard, now: Heard): boolean {
  const [old, fresh] = [spokenWords(best(before)), spokenWords(best(now))];
  if (old.length < 3 || fresh.length === 0 || fresh.length > old.length / 2) return false;
  return fresh.some((word, i) => word !== old[i]);
}

/** How many guesses to ask for at each piece. */
const GUESSES = 5;
const LOUD_AFTER = 6000;
const QUIET_AFTER = 12000;
/** It starts by itself, so there is twice as long to think before the first word. */
const PATIENCE = 2;
/** Restarts with no words in between before giving up. */
const MOST_RESTARTS = 20;
const FINAL_WORDS = 1300;
/** Browsers that never say when the sound comes in get this long after they started. */
const WARM_UP = 800;
/** Every browser that can listen knows this one. */
const PLAIN_ENGLISH = "en-US";

export class Listener {
  private recognition: Recognition | undefined;
  private past: Heard = [];
  private now: Heard = [];
  private wanted = false;
  private restarts = 0;
  private isOn = false;
  /** This phone can't listen to its own kind of English, such as en-NG. */
  private isPlain = false;
  private lastWord = 0;
  private lastSound = 0;
  private watch: ReturnType<typeof setInterval> | undefined;
  private stopped: (() => void) | undefined;
  private stopping: Promise<Heard> | undefined;

  constructor(private readonly events: Events) {}

  get heard(): Heard {
    return [...this.past, ...this.now];
  }

  /** Has to be called from a tap the first time, or phones refuse. */
  start(): void {
    this.keepPast();
    this.close(); // Never two at once.
    this.wanted = true;
    this.restarts = 0;
    this.isOn = false;
    this.lastWord = Date.now();
    this.lastSound = 0;
    clearInterval(this.watch);
    this.watch = setInterval(() => this.checkTrouble(), 1000);
    this.open();
  }

  /** Stops, and waits a moment for the last words to come in. */
  stop(): Promise<Heard> {
    this.stopping ??= this.wind();
    return this.stopping;
  }

  private async wind(): Promise<Heard> {
    this.wanted = false;
    clearInterval(this.watch);
    const mine = this.recognition;
    if (mine) {
      const ended = new Promise<void>((resolve) => {
        this.stopped = resolve;
        setTimeout(resolve, FINAL_WORDS);
      });
      try {
        mine.stop();
      } catch {
        this.stopped?.();
      }
      await ended;
    }
    // A new one may have been opened in the meantime, and that one isn't finished.
    if (this.recognition === mine) {
      this.keepPast();
      this.close();
    }
    return this.heard;
  }

  /** Stops at once. */
  cancel(): void {
    this.wanted = false;
    clearInterval(this.watch);
    this.keepPast();
    this.close();
  }

  /** Forgets what was heard, for a new part or a new verse. */
  clear(): void {
    this.past = [];
    this.now = [];
  }

  private keepPast(): void {
    this.past = this.heard;
    this.now = [];
  }

  private close(): void {
    const old = this.recognition;
    this.recognition = undefined;
    this.stopping = undefined;
    if (!old) return;
    old.onresult = old.onerror = old.onend = null;
    old.onstart = old.onaudiostart = old.onsoundstart = null;
    try {
      old.abort();
    } catch {
      /* It had already stopped. */
    }
  }

  private turnedOn(): void {
    if (this.isOn || !this.wanted) return;
    this.isOn = true;
    this.lastWord = Date.now(); // The question about the microphone may have been up for a while.
    this.events.on();
  }

  private open(): void {
    const Recognizer = recognizer();
    if (!Recognizer) {
      this.fail("listening");
      return;
    }
    const mine = new Recognizer();
    this.recognition = mine;
    const isEnglish = /^en/.test(navigator.language) && !this.isPlain;
    mine.lang = isEnglish ? navigator.language : PLAIN_ENGLISH;
    mine.continuous = true;
    mine.interimResults = true;
    mine.maxAlternatives = GUESSES;
    mine.onstart = () => {
      setTimeout(() => {
        if (this.recognition === mine) this.turnedOn();
      }, WARM_UP);
    };
    mine.onaudiostart = () => this.turnedOn();
    mine.onresult = (event) => {
      this.turnedOn();
      const now = joinResults(event.results);
      if (JSON.stringify(now) === JSON.stringify(this.now)) return;
      if (startsOver(this.now, now)) this.keepPast();
      this.now = now;
      this.lastWord = Date.now();
      this.restarts = 0;
      this.events.heard(this.heard);
    };
    mine.onsoundstart = () => {
      this.lastSound = Date.now();
    };
    mine.onerror = ({ error }) => {
      if (error === "not-allowed" || error === "audio-capture") this.fail("microphone");
      else if (error === "network") this.fail("listening");
      else if (error === "service-not-allowed" || error === "language-not-supported") {
        // Safari says the first of these for a kind of English it doesn't have.
        if (mine.lang === PLAIN_ENGLISH || !this.wanted) this.fail("listening");
        else {
          this.isPlain = true;
          this.close();
          this.open();
        }
      }
    };
    // Phones often stop by themselves after a pause, so carry on until the verse is finished.
    mine.onend = () => {
      this.keepPast();
      this.stopped?.();
      if (!this.wanted) return;
      this.restarts += 1;
      if (this.restarts > MOST_RESTARTS) this.fail("listening");
      else this.open();
    };
    try {
      mine.start();
    } catch {
      this.fail("listening");
    }
  }

  private fail(kind: "microphone" | "listening"): void {
    this.cancel();
    this.events.blocked(kind);
  }

  private checkTrouble(): void {
    if (!this.isOn) return;
    const now = Date.now();
    const waited = (now - this.lastWord) / (this.heard.length > 0 ? 1 : PATIENCE);
    if (this.lastSound > this.lastWord && waited > LOUD_AFTER) this.events.trouble("loud");
    else if (waited > QUIET_AFTER) this.events.trouble("quiet");
  }
}
