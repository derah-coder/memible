import { describe, expect, it } from "vitest";
import {
  covered,
  isMissed,
  lineFor,
  practise,
  slipLine,
  startPractice,
  type Action,
  type Practice,
} from "../lib/practice";
import type { Level } from "../lib/schedule";

const TEXT = "I have hidden Your word in my heart that I might not sin against You.";
const start = (level: Level = "Memory", suggested: Level = level) =>
  startPractice(TEXT, level, suggested, "say");
const run = (state: Practice, ...actions: Action[]) => actions.reduce(practise, state);
const listen: Action = { type: "listen" };
const said = (text: string): Action => ({ type: "finished", text });

describe("Saying a verse", () => {
  it("is done when every word was right", () => {
    const state = run(start(), listen, said(TEXT));
    expect(state.phase).toBe("done");
    expect(isMissed(state)).toBe(false);
    expect(lineFor(state)).toBe("All 15 words");
  });
  it("shows the word that was different, then asks for just that part again", () => {
    const slip = run(start(), listen, said(TEXT.replace("hidden", "stored")));
    expect(slip.phase).toBe("slip");
    expect(slipLine(slip)).toBe("You said “stored”");
    expect(lineFor(slip)).toBe("14 of 15 words");
    const fixing = run(slip, { type: "fix" });
    expect([...covered(fixing)]).toEqual([1, 2, 3, 4]);
    const fixed = run(fixing, listen, said("have hidden your word"));
    expect(fixed.phase).toBe("done");
    expect(lineFor(fixed)).toBe("You fixed it");
    expect(isMissed(fixed)).toBe(true);
  });
  it("counts nothing against someone it misheard", () => {
    const state = run(start(), listen, said(TEXT.replace("sin", "sit")), { type: "wasRight" });
    expect(state.phase).toBe("done");
    expect(isMissed(state)).toBe(false);
  });
  it("asks again instead of failing someone when most of it was not heard", () => {
    const state = run(start(), listen, said("I have the weather is nice today"));
    expect(state.phase).toBe("ready");
    expect(state.trouble).toBe("loud");
    expect(isMissed(state)).toBe(false);
  });
  it("counts being shown a word, or using more help than suggested", () => {
    const hinted = run(start(), listen, { type: "heard", text: "I have" }, { type: "hint" });
    expect(hinted.said).toBe(3);
    expect(isMissed(run(hinted, said(TEXT)))).toBe(true);
    const eased = run(start("Letters", "Memory"), listen, { type: "heard", text: "I" }, said(TEXT));
    expect(isMissed(eased)).toBe(true);
    const harder = run(start("Memory", "Gaps"), listen, { type: "heard", text: "I" }, said(TEXT));
    expect(isMissed(harder)).toBe(false);
  });
  it("lets someone change the answer", () => {
    const state = run(start(), { type: "check" }, { type: "show" });
    expect(isMissed(state)).toBe(false);
    expect(isMissed(run(state, { type: "flip" }))).toBe(true);
    expect(isMissed(run(state, { type: "flip" }, { type: "flip" }))).toBe(false);
  });
});

describe("Typing a verse", () => {
  const typed = (text: string): Action => ({ type: "typed", text });

  it("moves on by itself after each right word", () => {
    const state = run(start(), { type: "type" }, typed("i"), typed("have"), typed("hid"));
    expect([state.said, state.typed, state.wrong]).toEqual([2, "hid", false]);
    expect(run(state, { type: "submit" }).wrong).toBe(true);
  });
  it("takes the whole verse at once, with or without marks", () => {
    const state = run(start(), { type: "type" }, typed(TEXT.toLowerCase().replace(".", "")));
    expect(state.phase).toBe("done");
    expect(isMissed(state)).toBe(false);
  });
  it("asks only for the hidden words in Gaps", () => {
    const state = run(start("Gaps"), { type: "type" });
    const hidden = [...covered(state)].map((at) => state.words[at]);
    expect(state.words[state.said]).toBe(hidden[0]);
    const done = hidden.reduce((next, word) => run(next, typed(word ?? "")), state);
    expect(done.phase).toBe("done");
  });
});
