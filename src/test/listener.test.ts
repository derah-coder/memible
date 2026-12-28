import { describe, expect, it } from "vitest";
import { joinResults, startsOver } from "@/lib/listener";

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
