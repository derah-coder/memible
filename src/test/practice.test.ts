import { describe, expect, it } from "vitest";
import {
  covered,
  follow,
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
const type = (word: string): Action => ({ type: "typed", text: `${word} ` });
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
    expect(state.trouble).toBe("other");
    expect(isMissed(state)).toBe(false);
  });
  it("notices other words, and keeps the ones that were right", () => {
    const lostAt = (text: string) => follow(run(start(), listen), text).lostAt;
    expect(lostAt("banana banana banana")).toBe(0);
    expect(lostAt("the weather is lovely today and tomorrow and so on")).toBe(0);
    expect(lostAt("blessed are the poor in spirit for theirs is the kingdom of heaven")).toBe(0);
    expect(lostAt("for God so loved the world that he gave his only son")).toBe(0);
    expect(lostAt("I have hidden your word in oh gosh I forgot everything")).toBe(6);
    expect(lostAt("I have hidden your word in oh what comes next now")).toBe(6);
    expect(lostAt("I have hidden jumping purple elephants dancing around")).toBe(3);
    for (const text of [
      "um",
      "I have stored",
      "I have hidden your word",
      "in my heart I have hidden",
      "I have hidden your word in my mind so that I will",
      "I have hidden your word in my heart I might not",
      "I have hidden your I have hidden your I have hidden your word in",
      "psalm one hundred nineteen verse eleven I have hidden",
    ])
      expect(lostAt(text)).toBeUndefined();

    const text = "I have hidden your word oh what comes next";
    const heard = run(start(), listen, { type: "heard", text });
    const stuck = run(heard, { type: "lost", text });
    expect([stuck.phase, stuck.trouble, stuck.said]).toEqual(["ready", "other", 5]);
    const rest = "in my heart that I might not sin against you";
    const done = run(stuck, listen, said(rest));
    expect(done.phase).toBe("done");
    expect(isMissed(done)).toBe(false);
  });
  it("gives nothing for words they never said, even after a hint", () => {
    const text = "I have hidden your word in oh gosh I forgot everything";
    const heard = run(start(), listen, { type: "heard", text });
    expect(run(heard, { type: "lost", text }).said).toBe(6);
    expect(run(heard, { type: "hint" }, { type: "lost", text }).said).toBe(6);
    const typed = run(start(), { type: "type" }, type("I have hidden"), { type: "say" }, listen);
    expect(run(typed, { type: "lost", text: "banana banana banana" }).said).toBe(3);
  });
  it("starts again when none of it was this verse", () => {
    const text = "for God so loved the world that he gave his only son";
    const other = run(start(), listen, { type: "heard", text }, { type: "lost", text });
    expect([other.phase, other.trouble, other.said]).toEqual(["ready", "other", 0]);
    expect(isMissed(run(other, listen, said(TEXT)))).toBe(false);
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
  it("tells someone when the last word was different", () => {
    const heard = TEXT.replace("You.", "me");
    expect(follow(run(start(), listen), heard).endedElse).toBe(true);
    expect(slipLine(run(start(), listen, said(heard)))).toBe("You said “me”");
    // Stopping to think is not an ending.
    expect(follow(run(start(), listen), "I have hidden your word").endedElse).toBe(false);
    expect(follow(run(start(), listen), "I have hidden your word um").endedElse).toBe(false);
    expect(follow(run(start(), listen), TEXT.replace(" against You.", "")).endedElse).toBe(false);
  });
  it("finishes after words that were shown or left out near the end", () => {
    const ten: Action = { type: "heard", text: "I have hidden your word in my heart that I" };
    const hinted = run(start(), listen, ten, { type: "hint" }, { type: "hint" });
    const rest = "I have hidden your word in my heart that I sin against you";
    expect(follow(hinted, rest).finished).toBe(true);
    expect(run(hinted, said(rest)).phase).toBe("done");
    const left = run(start(), listen, ten);
    expect(follow(left, rest).finished).toBe(true);
    expect(run(left, said(rest)).slips.map(({ at }) => at)).toEqual([10, 11]);
  });
  it("carries on by voice from where typing stopped", () => {
    for (const count of [5, 6, 10]) {
      const words = TEXT.split(" ");
      const typed = run(start(), { type: "type" }, ...words.slice(0, count).map(type), {
        type: "say",
      });
      expect(typed.said).toBe(count);
      for (const text of [words.slice(count).join(" "), TEXT]) {
        const spoken = run(typed, listen, { type: "heard", text });
        expect(spoken.said, text).toBe(15);
        const done = run(spoken, said(text));
        expect([done.phase, isMissed(done)], text).toEqual(["done", false]);
      }
    }
  });
  it("gives nothing away when the level changes before anything is typed", () => {
    const gaps = run(start("Gaps", "Gaps"), { type: "type" });
    expect(gaps.said).toBeGreaterThan(0);
    expect(run(gaps, { type: "level", level: "Memory" }).said).toBe(0);
    expect(run(gaps, { type: "say" }).said).toBe(0);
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
