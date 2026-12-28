import { describe, expect, it } from "vitest";
import { matchSpeech } from "../lib/match";
import { wordsOf } from "../lib/words";

const psalm = wordsOf("I have hidden Your word in my heart that I might not sin against You.");
const states = (heard: string, verse = psalm) =>
  matchSpeech(heard, verse).words.map((word) => word.state);

describe("Lining up what was heard", () => {
  it("follows along as the words come in", () => {
    expect(matchSpeech("", psalm).reached).toBe(0);
    expect(matchSpeech("I have hidden", psalm).reached).toBe(3);
    expect(matchSpeech("I have hidden your word in my heart", psalm).reached).toBe(8);
  });
  it("accepts the whole verse, with filler words and repeats", () => {
    const heard = "um I have I have hidden your word in my heart that I might not sin against you";
    expect(states(heard).every((state) => state === "said")).toBe(true);
    expect(matchSpeech(heard, psalm).finished).toBe(true);
  });
  it("notices a changed word and a skipped one without losing its place", () => {
    const changed = matchSpeech(
      "I have stored your word in my heart that I might not sin against you",
      psalm,
    ).words;
    expect(changed.filter((word) => word.state !== "said")).toEqual([
      { word: "hidden", state: "changed", heard: "stored" },
    ]);
    const skipped = states("I have hidden your word in my heart that I might sin against you");
    expect(skipped.flatMap((state, i) => (state === "said" ? [] : [psalm[i]]))).toEqual(["not"]);
  });
  it("forgives words that sound the same, and contractions", () => {
    const verse = wordsOf("I will pray for the Son; do not be afraid.");
    expect(states("I'll prey four the sun don't be afraid", verse)).toEqual(
      verse.map(() => "said"),
    );
  });
  it("reads numbers the way phones write them", () => {
    const verse = wordsOf("144,000 from all the tribes, ninety-nine sheep, a thousand years.");
    const said = verse.map(() => "said");
    expect(states("144,000 from all the tribes 99 sheep 1000 years", verse)).toEqual(said);
    expect(
      states(
        "one hundred forty-four thousand from all the tribes 99 sheep a thousand years",
        verse,
      ),
    ).toEqual(said);
  });
  it("forgives what phones really mishear", () => {
    const verse = wordsOf("He replied, “O man, now faith is for us.”");
    const heard = matchSpeech("he reply oh man no faith is for as", verse);
    expect(heard.words.some(({ state }) => state === "changed" || state === "missed")).toBe(false);
  });
  it("ignores talk that isn't the verse", () => {
    expect(matchSpeech("what's for dinner tonight", psalm).reached).toBeLessThan(2);
  });
});
