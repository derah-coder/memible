import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePractice } from "@/hooks/use-practice";

/** A microphone that hears whatever it is told, and may hear one more thing while it stops. */
class Microphone {
  static all: Microphone[] = [];
  static last = "";
  onresult: ((event: { results: { transcript: string }[][] }) => void) | undefined;
  onend: (() => void) | undefined;
  isOn = false;
  constructor() {
    Microphone.all.push(this);
  }
  start() {
    this.isOn = true;
  }
  hear(transcript: string) {
    this.onresult?.({ results: [[{ transcript }]] });
  }
  stop() {
    setTimeout(() => {
      if (Microphone.last) this.hear(Microphone.last);
    }, 50);
    setTimeout(() => {
      this.isOn = false;
      this.onend?.();
    }, 1000);
  }
  abort() {
    this.isOn = false;
  }
}

const text = "I have hidden Your word in my heart that I might not sin against You.";
const options = {
  verse: { id: "PSA.119.11", reference: "", version: "BSB" as const, text, hasVoice: true },
  known: undefined,
  how: "Memory" as const,
  suggested: "Memory" as const,
  way: "say" as const,
  listens: true,
  starts: true,
  onListens: () => undefined,
  onWay: () => undefined,
  onNotice: () => undefined,
};
const wrong = "I have hidden your word jumping purple elephants dancing";
const isOn = () => Microphone.all.some((one) => one.isOn);
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  Microphone.all = [];
  Microphone.last = "I have hidden your word in my"; // They put it right at the last moment.
  vi.stubGlobal("SpeechRecognition", Microphone);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open(heard = wrong, reference = "") {
  const card = { ...options, verse: { ...options.verse, reference } };
  const { result, unmount } = renderHook(() => usePractice(card));
  await wait(10);
  act(() => Microphone.all.at(-1)!.hear(heard));
  return {
    now: () => result.current.state,
    sun: () => act(() => result.current.tapSun()),
    unmount,
  };
}

it("says so when the words were others, with the microphone off", async () => {
  Microphone.last = "";
  const { now } = await open();
  await wait(4000);
  expect(now()).toMatchObject({ phase: "ready", trouble: "other", said: 5 });
  expect(isOn()).toBe(false);
});

it("listens on when they put it right just in time", async () => {
  const { now } = await open();
  await wait(4000);
  expect(now()).toMatchObject({ phase: "listening", said: 7 });
  expect(isOn()).toBe(true);
});

it("stays off when they tapped Pause, or closed the card, meanwhile", async () => {
  const paused = await open();
  paused.sun();
  await wait(4000);
  expect(paused.now().phase).toBe("ready");
  expect(isOn()).toBe(false);
  paused.unmount();

  const closed = await open();
  await wait(2600);
  closed.unmount();
  await wait(60_000);
  expect(isOn()).toBe(false);
});

it("keeps listening for where it is from, and stops after that", async () => {
  Microphone.last = "";
  const { now } = await open(text, "Psalm 119:11");
  await wait(5000);
  expect(now()).toMatchObject({ phase: "listening", said: 15 });
  expect(isOn()).toBe(true);
  act(() => Microphone.all.at(-1)!.hear(`${text} Psalm 119:11`));
  await wait(3000);
  expect(now().phase).toBe("done");
  expect(isOn()).toBe(false);
});

it("asks where it is from once the verse ended in other words, with the microphone on", async () => {
  Microphone.last = "";
  const { now } = await open(text.replace("You.", "him"), "Psalm 119:11");
  expect(now().said).toBe(14);
  await wait(3000);
  expect(now()).toMatchObject({ phase: "listening", said: 15 });
  expect(isOn()).toBe(true);
});
