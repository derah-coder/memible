import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readAloud } from "../lib/voice";

type Speech = { text: string; onstart?: () => void; onend?: () => void; onerror?: () => void };

describe("Reading a verse aloud", () => {
  const spoken: Speech[] = [];
  const synth = {
    speaking: false,
    pending: false,
    speak: vi.fn((speech: Speech) => spoken.push(speech)),
    cancel: vi.fn(),
  };
  beforeEach(() => {
    vi.useFakeTimers();
    spoken.length = 0;
    synth.cancel.mockClear();
    vi.stubGlobal("speechSynthesis", synth);
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        constructor(public text: string) {}
      },
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const start = () => {
    const onEnd = vi.fn();
    const stop = readAloud(["Jesus", "wept."], 0, false, { onWord: vi.fn(), onEnd });
    return { onEnd, stop };
  };

  it("asks again when the voice drops it, then plays", () => {
    const { onEnd } = start();
    spoken[0]?.onerror?.();
    vi.advanceTimersByTime(300);
    expect(spoken).toHaveLength(2);
    expect(onEnd).not.toHaveBeenCalled();
    spoken[1]?.onstart?.();
    vi.advanceTimersByTime(3000);
    spoken[1]?.onend?.();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(true);
  });
  it("says so when it can't play at all", () => {
    const { onEnd } = start();
    spoken[0]?.onerror?.();
    vi.advanceTimersByTime(300);
    spoken[1]?.onerror?.();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(false);
    vi.advanceTimersByTime(20_000);
    expect(spoken).toHaveLength(2);
  });
  it("stays stopped once stopped", () => {
    const { onEnd, stop } = start();
    spoken[0]?.onerror?.();
    stop();
    vi.advanceTimersByTime(20_000);
    expect(spoken).toHaveLength(1);
    expect(onEnd).not.toHaveBeenCalled();
  });
});
