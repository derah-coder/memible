import { describe, expect, it } from "vitest";
import { matchCard, partsOf, typeParts } from "../lib/reference";
import { wordsOf } from "../lib/words";

const MERCY = "Blessed are the merciful, for they will be shown mercy.";
const verse = wordsOf(MERCY);
/** How the reference came out, when this is said after the verse. */
const after = (reference: string, said: string, over = true) => {
  const match = matchCard(`${MERCY} ${said}`, verse, partsOf(reference), { over });
  const where = match.words.slice(verse.length);
  return { ...match, where: where.map(({ state }) => state), heard: where.map((w) => w.heard) };
};
const isRight = (reference: string, said: string) =>
  after(reference, said).where.every((state) => state === "said");

describe("Where a verse is from", () => {
  it("comes in the parts to be said", () => {
    expect(partsOf("Matthew 5:7")).toEqual(["Matthew", "5", "7"]);
    expect(partsOf("1 John 4:7–8")).toEqual(["1 John", "4", "7–8"]);
    expect(partsOf("Song of Solomon 8:6")).toEqual(["Song of Solomon", "8", "6"]);
    expect(partsOf("Psalm 100")).toEqual(["Psalm", "100"]);
    expect(partsOf("")).toEqual([]);
  });
  // What phones really write down.
  it.each([
    ["Matthew 5:7", "Matthew 5:7"],
    ["Matthew 5:7", "Matthew 57"],
    ["Matthew 5:7", "Matthew chapter 5 verse 7"],
    ["Matthew 5:7", "Matthew five versus seven"],
    ["Matthew 4:4", "Matthew for for"],
    ["Revelation 3:20", "Revelations 320"],
    ["Revelation 3:20", "the book of Revelation chapter 3 and verse 20"],
    ["Psalm 119:11", "Psalm one nineteen eleven"],
    ["Psalm 119:11", "psalms 119 verse 11"],
    ["Psalm 20:4", "Psalm 24"],
    ["Psalm 100", "Psalm 100"],
    ["Matthew 7:7–10", "Matthew 7 verses 7 through 10"],
    ["Matthew 7:7–10", "Matthew 7:7-10"],
    ["Matthew 7:7–10", "Matthew 7 7 8 9 10"],
    ["1 John 4:7–8", "first John 4 7 to 8"],
    ["2 Corinthians 5:7", "to Corinthians 57"],
    ["Jude 1:24", "Jude 24"],
    ["Acts 1:8", "ax one ate"],
    ["Daniel 1:17", "Daniel 1 17"],
    ["Titus 2:19", "Titus two verse nineteen"],
    ["Hosea 6:2", "Jose 62"],
    ["Jonah 2:9", "June the 2 9"],
  ])("%s is heard in “%s”", (reference, said) => {
    expect(isRight(reference, said)).toBe(true);
  });
  it.each([
    ["Matthew 5:7", "Matthew 5:8", ["said", "said", "changed"]],
    ["Matthew 5:7", "Matthew 6:7", ["said", "changed", "changed"]],
    ["Matthew 5:7", "Mark 5:7", ["changed", "said", "said"]],
    ["Mark 7:32", "Hebrews 7 verse 32", ["changed", "said", "said"]],
    ["Revelation 3:9–12", "Colossians 3 verse 9 to 12", ["changed", "said", "said"]],
    ["1 John 4:7", "John 4:7", ["changed", "said", "said"]],
    ["1 John 4:7", "second John 4:7", ["changed", "said", "said"]],
    ["Matthew 5:7", "5:7", ["missed", "said", "said"]],
    ["Matthew 5:7", "Matthew", ["said", "missed", "missed"]],
    ["Matthew 5:7", "Matthew 5", ["said", "said", "missed"]],
    ["Matthew 7:7–10", "Matthew 7:7", ["said", "said", "missed"]],
    ["Matthew 5:7", "", ["missed", "missed", "missed"]],
  ])("%s is not “%s”", (reference, said, states) => {
    expect(after(reference, said).where).toEqual(states);
  });
  it("says what was heard instead", () => {
    expect(after("Matthew 5:7", "Mark 5:7").heard).toEqual(["Mark", "", ""]);
    expect(after("Matthew 5:7", "Matthew 6:3").heard).toEqual(["", "6:3", "6:3"]);
    expect(after("Matthew 5:7", "Matthew 63").heard).toEqual(["", "6:3", "6:3"]);
  });
  it("waits for all of it", () => {
    const so = (said: string) => after("Matthew 5:7", said, false);
    expect(so("").finished).toBe(false);
    expect(so("").reached).toBe(verse.length);
    expect(so("Matthew").reached).toBe(verse.length + 1);
    expect(so("Matthew 5").reached).toBe(verse.length + 2);
    expect(so("Matthew 5").endedElse).toBe(false);
    expect(so("Matthew 5:7").finished).toBe(true);
    expect(so("Matthew 5:8").endedElse).toBe(true);
  });
  it("tries every guess the phone has", () => {
    const heard = [[MERCY], ["math you", "Matthew"], ["58", "5 7"]];
    expect(matchCard(heard, verse, partsOf("Matthew 5:7")).finished).toBe(true);
  });
  it("comes after a verse of only a few words too", () => {
    for (const [text, reference] of [
      ["Jesus wept.", "John 11:35"],
      ["Pray without ceasing.", "1 Thessalonians 5:17"],
      ["Rejoice at all times.", "1 Thessalonians 5:16"],
    ] as const) {
      const match = matchCard(`${text} ${reference}`, wordsOf(text), partsOf(reference));
      expect(match.finished, reference).toBe(true);
      const first = matchCard(`${reference} ${text}`, wordsOf(text), partsOf(reference));
      expect([first.finished, first.reached], reference).toEqual([false, wordsOf(text).length]);
    }
  });
  it("is asked for after the verse, even when they named it first", () => {
    const first = matchCard(`Matthew 5:7 ${MERCY}`, verse, partsOf("Matthew 5:7"));
    expect(first.finished).toBe(false);
    expect(first.reached).toBe(verse.length);
    const both = matchCard(`Matthew 5:7 ${MERCY} Matthew 5:7`, verse, partsOf("Matthew 5:7"));
    expect(both.finished).toBe(true);
  });
  it("lets the last word of the verse run into a name the phone lost", () => {
    const filled = wordsOf("Blessed are those who hunger, for they will be filled.");
    const heard = "Blessed are those who hunger for they will be filled at 12 verse 13";
    expect(matchCard(heard, filled, partsOf("Ecclesiastes 12:13")).finished).toBe(true);
  });
  it("still sees a word that was left out before it", () => {
    const heard = "Blessed are the merciful for they will be shown Matthew 5:7";
    const { words } = matchCard(heard, verse, partsOf("Matthew 5:7"), { over: true });
    expect(words.map(({ state }) => state).slice(-4)).toEqual(["missed", "said", "said", "said"]);
  });
  it("asks for it once the verse ended in other words", () => {
    const heard = "Blessed are the merciful for they will be shown kindness";
    expect(matchCard(heard, verse, partsOf("Matthew 5:7")).isTurn).toBe(true);
    expect(matchCard(MERCY, verse, partsOf("Matthew 5:7")).isTurn).toBe(false);
  });
  it("isn't found in a verse with books and numbers in it", () => {
    const text = "Mark this: where two or three gather in My name, there am I with them.";
    const match = matchCard(text, wordsOf(text), partsOf("Mark 2:3"));
    expect(match.finished).toBe(false);
    expect(match.reached).toBe(wordsOf(text).length);
  });
});

describe("Typing where a verse is from", () => {
  const matthew = partsOf("Matthew 7:7–10");
  const type = (text: string, from = 0, parts = matthew, isWord = false) =>
    typeParts(text, parts, from, isWord);
  it("goes part by part", () => {
    expect(type("Matt")).toEqual({ count: 0, left: "Matt", wrong: false });
    expect(type("matthew ", 0, matthew, true)).toMatchObject({ count: 1, wrong: false });
    expect(type("7", 1)).toMatchObject({ count: 2, left: "" });
    expect(type("7-1", 2)).toEqual({ count: 2, left: "7-1", wrong: false });
    expect(type("7-10", 2)).toMatchObject({ count: 3 });
    expect(type("7 8 9 10", 2)).toMatchObject({ count: 3 });
  });
  it("takes all of it at once", () => {
    expect(type("Matthew 7:7-10").count).toBe(3);
    expect(type("matt 7:7–10").count).toBe(3);
    expect(type("1 john 4:7", 0, partsOf("1 John 4:7")).count).toBe(3);
    expect(type("1john4:7", 0, partsOf("1 John 4:7")).count).toBe(3);
    expect(type("first john 4 7", 0, partsOf("1 John 4:7")).count).toBe(3);
    expect(type("psalms 100", 0, partsOf("Psalm 100")).count).toBe(2);
  });
  it("says when it is another one", () => {
    expect(type("Mark ", 0, matthew, true)).toMatchObject({ count: 0, wrong: true });
    expect(type("8 ", 1, matthew, true)).toMatchObject({ count: 1, wrong: true });
    expect(type("8 ", 2, matthew, true)).toMatchObject({ count: 2, wrong: true });
    expect(type("1 ", 0, partsOf("1 John 4:7"), true)).toMatchObject({ count: 0, wrong: false });
  });
});
