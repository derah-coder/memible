import { describe, expect, it } from "vitest";
import { matchSpeech, type Heard } from "../lib/match";
import { wordsOf } from "../lib/words";

const psalm = wordsOf("I have hidden Your word in my heart that I might not sin against You.");
const states = (heard: string, verse = psalm) =>
  matchSpeech(heard, verse).words.map((word) => word.state);
/** The words that would be marked wrong. */
const wrong = (heard: string | Heard, verse: string) =>
  matchSpeech(heard, wordsOf(verse), { over: true })
    .words.filter(({ state }) => state !== "said" && state !== "close")
    .map(({ word }) => word);

describe("Lining up what was heard", () => {
  it("follows along as the words come in", () => {
    expect(matchSpeech("", psalm).reached).toBe(0);
    expect(matchSpeech("I have hidden", psalm).reached).toBe(3);
    expect(matchSpeech("I have hidden your word in my heart", psalm).reached).toBe(8);
  });
  it("accepts the whole verse, with filler words and repeats", () => {
    const heard = "um I have I have hidden your word in my heart that I might not sin against you";
    expect(wrong(heard, psalm.join(" "))).toEqual([]);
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
  it("compares how words sound, not how the phone wrote them", () => {
    const poor = "“Blessed are the poor in spirit, for theirs is the kingdom of heaven.";
    // All of these came out of a phone's own speech recognition, from readings without a mistake.
    for (const theirs of ["theirs is", "there's", "there's is", "there is", "this is"]) {
      expect(
        wrong(`Blessed are the poor in spirit for ${theirs} the kingdom of heaven`, poor),
      ).toEqual([]);
    }
    expect(wrong("bless it are the poor inspirit for theirs is a kingdom of heaven", poor)).toEqual(
      [],
    );
  });
  it("takes any of the phone's guesses", () => {
    const poor = "“Blessed are the poor in spirit, for theirs is the kingdom of heaven.";
    const daniel = [
      ["Blessed"],
      ["all", "are"],
      ["the poor in spirit for"],
      ["that is", "this is", "there is"],
      ["the kingdom of heaven"],
    ];
    expect(wrong(daniel, poor)).toEqual([]);
    const verse = "He will not let you be tempted beyond what you can bear.";
    const heard = [["he will not let you be tempted beyond what you"], ["can wear", "can bear"]];
    expect(wrong(heard, verse)).toEqual([]);
    expect(wrong([["he will not let you be tempted beyond what you can wear"]], verse)).toEqual([
      "bear.",
    ]);
  });
  it("still notices what people really get wrong", () => {
    const son =
      "For God so loved the world that He gave His one and only Son, that everyone who believes in Him shall not perish";
    const slips: [verse: string, was: string, said: string][] = [
      [psalm.join(" "), "hidden", "kept"],
      [psalm.join(" "), "might", "may"],
      [psalm.join(" "), "not ", ""],
      [psalm.join(" "), "my", "the"],
      ["The LORD is my shepherd; I shall not want.", "shall", "will"],
      ["The LORD is my shepherd; I shall not want.", "my", "our"],
      ["The LORD is my shepherd; I shall not want.", "LORD", "word"],
      ["Cast all your anxiety on Him, because He cares for you.", "on", "upon"],
      ["Trust in the LORD with all your heart,", "all ", ""],
      [son, "For ", ""],
      [son, "gave", "sent"],
      [son, "one and only", "only begotten"],
    ];
    for (const [verse, was, said] of slips) {
      expect(wrong(verse.replace(was, said), verse), `${was} as ${said}`).not.toEqual([]);
    }
  });
  it("ignores talk that isn't the verse", () => {
    expect(matchSpeech("what's for dinner tonight", psalm).reached).toBeLessThan(2);
  });
});
