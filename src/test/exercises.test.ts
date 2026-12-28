import { describe, expect, it } from "vitest";
import { versesOnHand } from "../lib/bible";
import {
  coveredBy,
  isTapDone,
  isTapMissed,
  startTapping,
  tapOption,
  type TapIt,
  type Tapping,
} from "../lib/exercises";
import suggested from "../lib/suggested.json";
import { demoVerses } from "../lib/verses";
import { hiddenWords, plainWord, wordsOf } from "../lib/words";

const plain = (text: string) => text.split(" ").map(plainWord).join(" ");
const kinds: TapIt[] = ["Pick", "Next", "Where"];
const all = [...demoVerses(new Date()), ...versesOnHand(Object.keys(suggested))!];

/** Taps the right answer every time. */
function finish(state: Tapping): Tapping {
  let now = state;
  for (let i = 0; i < 40 && !isTapDone(now); i++) now = tapOption(now, now.steps[now.step]!.answer);
  return now;
}

describe("Tapping words into place", () => {
  it("always offers one right answer among different ones, for every verse", () => {
    for (const verse of all) {
      for (const kind of kinds) {
        for (let seed = 1; seed <= 3; seed++) {
          const state = startTapping(verse, kind, all, seed);
          expect(state.steps.length, `${verse.id} ${kind}`).toBeGreaterThan(0);
          for (const { answer, options } of state.steps) {
            expect(options.length, `${verse.id} ${kind} ${answer}`).toBe(4);
            expect(options.filter((one) => plain(one) === plain(answer))).toEqual([answer]);
            expect(new Set(options.map(plain)).size).toBe(4);
          }
          expect(isTapDone(finish(state))).toBe(true);
        }
      }
    }
  });

  it("never offers another piece that would also be right", () => {
    for (const verse of all) {
      for (let seed = 1; seed <= 5; seed++) {
        const { steps, words } = startTapping(verse, "Next", all, seed);
        for (const { at, answer, options } of steps) {
          const ahead = `${plain(words.slice(at[0]).join(" "))} `;
          const right = options.filter((one) => ahead.startsWith(`${plain(one)} `));
          expect(right, `${verse.id} ${answer}`).toEqual([answer]);
        }
      }
    }
  });

  it("never asks which of two verses with the same words it is", () => {
    const twin = (n: number) => ({
      id: `PSA.46.${n}`,
      reference: `Psalm 46:${n}`,
      text: "The LORD of Hosts is with us; the God of Jacob is our fortress.",
    });
    for (let seed = 1; seed <= 40; seed++) {
      const { steps } = startTapping(twin(7), "Where", [twin(7), twin(11), ...all], seed);
      expect(steps[0]!.options).not.toContain("Psalm 46:11");
    }
  });

  it("still works with one short verse and nothing else", () => {
    const only = { id: "JHN.11.35", reference: "John 11:35", text: "Jesus wept." };
    for (const kind of kinds) {
      const state = startTapping(only, kind, [only], 3);
      expect(state.steps[0]!.options).toContain(state.steps[0]!.answer);
      expect(state.steps[0]!.options).toHaveLength(4);
      expect(isTapDone(finish(state))).toBe(true);
    }
  });

  it("puts the pieces back in the order of the verse", () => {
    for (const verse of all) {
      const { steps, words } = startTapping(verse, "Next", all, 5);
      const at = steps.flatMap((step) => step.at);
      const from = at[0]!;
      expect(at).toEqual(at.map((_, i) => from + i));
      // Only a long one is done in part, and then from the start of a sentence.
      if (words.length <= 20) expect(at).toHaveLength(words.length);
      if (from > 0) expect(words[from - 1]).toMatch(/[.!?]["”’)]*$/);
    }
  });

  it("never gives a word away with a capital letter", () => {
    const { steps, words } = startTapping(all[0]!, "Pick", all, 2);
    for (const { at } of steps) expect(at[0]).toBeGreaterThan(0);
    expect(words.length).toBeGreaterThan(steps.length);
  });

  it("asks different words on another go, and the same ones after a reload", () => {
    const asked = (seed: number) =>
      startTapping(all[0]!, "Next", all, seed)
        .steps.map(({ options }) => options.join())
        .join("|");
    expect(asked(4)).toBe(asked(4));
    expect(asked(4)).not.toBe(asked(5));
  });

  it("counts guessing as missed, and one slip as fine", () => {
    let state = startTapping(all[0]!, "Pick", all, 1);
    const { answer, options } = state.steps[0]!;
    const wrong = options.filter((one) => one !== answer);
    state = tapOption(state, wrong[0]!);
    expect(tapOption(state, wrong[0]!)).toBe(state);
    expect(isTapMissed(state)).toBe(false);
    state = tapOption(tapOption(state, wrong[1]!), wrong[2]!);
    expect(state.step).toBe(0);
    expect(isTapMissed(finish(state))).toBe(true);
  });
});

it("keeps dots at the start with the first word", () => {
  expect(wordsOf("... for this reason I bow")[0]).toBe("...for");
  expect(wordsOf("He said, “Come. ”")).toEqual(["He", "said,", "“Come.”"]);
});

describe("What is covered", () => {
  const words = wordsOf(
    "Trust in the LORD with all your heart, and lean not on your own understanding;",
  );
  const show = (at: number[] | undefined) => at?.map((i) => words[i]).join(" ");

  it("covers one half, breaking where there is a pause", () => {
    expect(show(coveredBy(words, "Beginning"))).toBe("Trust in the LORD with all your heart,");
    expect(show(coveredBy(words, "Ending"))).toBe("and lean not on your own understanding;");
  });
  it("hides other words than the usual gaps", () => {
    const usual = hiddenWords(words, "Gaps");
    const other = coveredBy(words, "Other")!;
    expect(other.length).toBe(usual.size);
    expect(other.some((i) => usual.has(i))).toBe(false);
  });
  it("leaves something covered and something showing, however short the verse", () => {
    for (const { text } of [...all, { text: "Jesus wept." }]) {
      const mine = wordsOf(text);
      for (const how of ["Beginning", "Ending", "Other"] as const) {
        const covered = coveredBy(mine, how)!;
        expect(covered.length).toBeGreaterThan(0);
        expect(covered.length).toBeLessThan(mine.length);
      }
    }
  });
});
