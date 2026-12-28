import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { joinResults, Listener, startsOver } from "@/lib/listener";

const results = (...pieces: string[][]) =>
  pieces.map((guesses) => guesses.map((transcript) => ({ transcript })));

describe("What the phone sends", () => {
  it("keeps every guess, and pieces that repeat the sentence so far only once", () => {
    expect(joinResults(results(["be still "], [" and know", "and no"]))).toEqual([
      ["be still"],
      ["and know", "and no"],
    ]);
    expect(joinResults(results(["be still"], ["be still and know"]))).toEqual([
      ["be still and know"],
    ]);
  });

  it("notices when a phone starts over after a pause", () => {
    const before = [["blessed are the poor in spirit"]];
    expect(startsOver(before, [["for"]])).toBe(true);
    expect(startsOver(before, [["for theirs is"]])).toBe(true);
    // Still the same sentence, only heard differently or not all of it yet.
    expect(startsOver(before, [["blessed are"]])).toBe(false);
    expect(startsOver(before, [["bless it are the poor inspired"]])).toBe(false);
    expect(startsOver([["be still"]], [["and"]])).toBe(false);
  });
});

describe("Turning the microphone off", () => {
  class Microphone {
    static all: Microphone[] = [];
    onend: (() => void) | undefined;
    isOn = false;
    constructor() {
      Microphone.all.push(this);
    }
    start() {
      this.isOn = true;
    }
    stop() {
      setTimeout(() => {
        this.isOn = false;
        this.onend?.();
      }, 800);
    }
    abort() {
      this.isOn = false;
    }
  }
  beforeEach(() => {
    vi.useFakeTimers();
    Microphone.all = [];
    vi.stubGlobal("SpeechRecognition", Microphone);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const on = () => Microphone.all.map(({ isOn }) => isOn);

  it("leaves a new one alone when it was stopped twice before", async () => {
    const listener = new Listener({ heard() {}, trouble() {}, blocked() {} });
    listener.start();
    void listener.stop();
    await vi.advanceTimersByTimeAsync(300);
    void listener.stop();
    await vi.advanceTimersByTimeAsync(600);
    expect(on()).toEqual([false]);
    listener.start();
    await vi.advanceTimersByTimeAsync(3000);
    expect(on()).toEqual([false, true]);
    listener.start(); // And there is only ever one.
    expect(on()).toEqual([false, false, true]);
    listener.cancel();
    expect(on()).toEqual([false, false, false]);
  });
});
