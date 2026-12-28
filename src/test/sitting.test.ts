import { describe, expect, it } from "vitest";
import { dayKey, parseDay, shiftDays } from "../lib/days";
import { goesFor, pieceOf } from "../lib/goes";
import {
  addVerses,
  canBeOne,
  goFor,
  isBestAsOne,
  makeOne,
  newProgress,
  removeVerse,
  todaysCards,
  type Progress,
} from "../lib/plan";
import {
  cardsLeft,
  finishCard,
  isOver,
  outcomeOf,
  startMore,
  startOne,
  startSitting as startOn,
  undoCard,
  type Sitting,
} from "../lib/sitting";
import { coveredBy, levelOf } from "../lib/exercises";
import { extraTurns, goalFor } from "../lib/turns";
import type { Verse } from "../lib/verses";
import { wordsOf } from "../lib/words";

const today = parseDay("2026-12-28");
const verse = (id: string, more: Partial<Verse> = {}): Verse => ({
  id,
  reference: id,
  text: "The first few words of it, then some more after them, and then the end.",
  version: "BSB",
  said: 5,
  step: 3,
  lastSaid: dayKey(shiftDays(today, -21)),
  due: dayKey(today),
  ...more,
});
const startSitting = (kind: Sitting["kind"], id: string, from = known) =>
  startOn(kind, id, from, today);
const isNew = { said: 0, step: -1, lastSaid: "" };

/** Says every card until the sitting ends. A miss is "B1": verse B, the first time. */
function sit(from: Progress, start: Sitting | undefined, misses: string[] = []) {
  const cards: string[] = [];
  const times: Record<string, number> = {};
  let progress = from;
  let sitting = start;
  while (sitting && cards.length < 99) {
    const now: Sitting = sitting;
    const card = progress.verses.find(({ id }) => id === now.id)!;
    const { how: exercise } = goFor(progress, card, today);
    const time = (times[now.id] = (times[now.id] ?? 0) + 1);
    const missed = misses.includes(`${now.id}${time}`) || misses.includes(now.id);
    cards.push(`${now.id} ${exercise}`);
    ({ progress, next: sitting } = finishCard(progress, now, missed, levelOf[exercise]));
  }
  return { progress, cards, order: cards.map((card) => card.split(" ")[0]).join("") };
}
const known = newProgress(["A", "B", "C", "D", "E"].map((id) => verse(id)));

describe("One sitting", () => {
  it("takes a new verse apart, puts it back together and ends from memory", () => {
    const { cards, progress } = sit(newProgress([verse("N", isNew)]), startSitting("today", "N"));
    expect(cards.map((card) => card.split(" ")[1]).join(" ")).toBe(
      "Read Pick Gaps Grow Next Other Ending Every Beginning Letters Memory First Memory",
    );
    expect(progress.verses[0]).toMatchObject({ said: 1, due: "2026-12-29" });
  });

  it("stays with a verse for a few goes, then brings each back once at the end", () => {
    const { order, cards, progress } = sit(known, startSitting("today", "A"));
    expect(order).toBe(`${["A", "B", "C", "D", "E"].map((id) => id.repeat(7)).join("")}ABCDE`);
    expect(cards.slice(-5)).toEqual(["A", "B", "C", "D", "E"].map((id) => `${id} Memory`));
    expect(todaysCards(progress, today)).toEqual([]);
    expect(todaysCards(progress, shiftDays(today, 1))).toEqual([]);
  });

  it("does not practise every verse the same way", () => {
    const { cards } = sit(known, startSitting("today", "A"));
    expect(new Set(cards.map((card) => card.split(" ")[1])).size).toBeGreaterThan(5);
  });

  it("moves on to something else after more help was chosen", () => {
    const start = newProgress([verse("A", { ...isNew, old: true })]);
    const one = finishCard(start, startSitting("today", "A", start), true, "Read").progress;
    const two = finishCard(one, startSitting("today", "A", one), false, "Gaps").progress;
    const [first, second] = [one, two].map((now) => goFor(now, now.verses[0]!, today).how);
    expect(first).not.toBe(second);
  });

  it("stays with a missed one a little longer, with more help", () => {
    const { order, cards } = sit(known, startSitting("today", "A"), ["B1"]);
    expect(order).toBe(
      `${["A", "BB", "C", "D", "E"].map((id) => id[0]!.repeat(6 + id.length)).join("")}ABCDE`,
    );
    expect(cards.slice(7, 9)).toEqual(["B Memory", "B Letters"]);
  });

  it("follows what they chose on the You screen", () => {
    const goes = (size: "quick" | "full" | "deep") => {
      const from = { ...newProgress([verse("N", isNew)]), settings: { size } };
      return sit(from, startSitting("today", "N", from)).cards.length;
    };
    expect([goes("quick"), goes("full"), goes("deep")]).toEqual([6, 13, 19]);
  });

  it("carries on with what was started before this version", () => {
    const turns = { of: 3, done: 1, right: 1, level: "Read" as const, slipped: false, last: 1 };
    const from = newProgress([verse("N", { said: 1, turns: { day: dayKey(today), ...turns } })]);
    const { order, cards } = sit(from, startSitting("today", "N", from));
    expect(order).toBe("NN");
    expect(cards[0]).not.toBe("N Read");
  });

  it("lets the first time decide the date, whatever happens after", () => {
    const well = sit(known, startSitting("today", "A")).progress.verses[0]!.due;
    const later = sit(known, startSitting("today", "A"), ["A2"]).progress.verses[0]!.due;
    const missed = sit(known, startSitting("today", "A"), ["A1"]).progress.verses[0]!.due;
    expect(later).toBe(well);
    expect(missed < well).toBe(true);
  });

  it("leaves a verse for another day instead of asking forever", () => {
    const { order } = sit(newProgress([verse("A")]), startSitting("today", "A"), ["A"]);
    expect(order).toBe("A".repeat(10));
  });

  it("picks up where it was left, and starts afresh the next day", () => {
    const start = startSitting("today", "A");
    const once = finishCard(known, start, false, "Memory").progress;
    expect(todaysCards(once, today).map(({ id }) => id)).toEqual(["A", "B", "C", "D", "E"]);
    const tomorrow = shiftDays(today, 1);
    expect(todaysCards(once, tomorrow).map(({ id }) => id)).toEqual(["B", "C", "D", "E"]);
  });

  it("counts down to the end, and only right answers move it on", () => {
    let progress = known;
    let sitting: Sitting | undefined = startSitting("today", "A");
    expect([sitting.right, cardsLeft(progress, sitting)]).toEqual([0, 40]);
    ({ progress, next: sitting } = finishCard(progress, sitting, true, "Memory"));
    expect([sitting!.right, cardsLeft(progress, sitting!)]).toEqual([0, 40]);
    ({ progress, next: sitting } = finishCard(progress, sitting!, false, "Memory"));
    expect([sitting!.right, cardsLeft(progress, sitting!)]).toEqual([1, 39]);
  });

  it("says what happens next without saving it", () => {
    const one = newProgress([verse("N", isNew)]);
    const start = startSitting("today", "N");
    expect(outcomeOf(one, start, false, "Read")).toMatchObject({
      again: true,
      now: { how: "Pick" },
      left: 12,
    });
    // The last one in a row is followed by the next verse.
    let progress = known;
    let sitting = startSitting("today", "A");
    for (let go = 1; go <= 6; go++) {
      const after = finishCard(progress, sitting, false, "Gaps");
      [progress, sitting] = [after.progress, after.next!];
    }
    expect(outcomeOf(progress, sitting, false, "Gaps")).toMatchObject({
      again: true,
      now: undefined,
      left: 33,
    });
    expect(one.verses[0]!.said).toBe(0);
  });
});

describe("Stopping, changing an answer and midnight", () => {
  const start = startSitting("today", "A");
  const { progress: after } = finishCard(known, start, false, "Memory");

  it("can change the answer, and keeps what another phone saved meanwhile", () => {
    expect(undoCard(after, known, after, "A")).toBe(known);
    const merged = { ...after, verses: [...after.verses, verse("Z")] };
    const undone = undoCard(merged, known, after, "A")!;
    expect(undone.verses.map(({ id }) => id).join("")).toBe("ABCDEZ");
    expect(undone.verses[0]!.said).toBe(5);
    const { progress } = finishCard(undone, start, true, "Memory");
    expect(progress.verses[0]!.due).toBe(
      finishCard(known, start, true, "Memory").progress.verses[0]!.due,
    );
    expect(undoCard({ ...after, verses: [] }, known, after, "A")).toBeUndefined();
  });

  it("stays the same day past midnight, until the morning", () => {
    const next = shiftDays(today, 1);
    expect(isOver(start, today, 23)).toBe(false);
    expect(isOver(start, next, 0)).toBe(false);
    expect(isOver(start, next, 8)).toBe(true);
    expect(isOver(start, shiftDays(today, 2), 1)).toBe(true);
    const { progress } = sit(known, start);
    expect(progress.verses.every(({ said }) => said === 6)).toBe(true);
  });

  it("goes all the way through a verse opened from My verses, but not one that isn't due", () => {
    expect(sit(known, startSitting("one", "A")).order).toBe("A".repeat(8));
    expect(cardsLeft(known, startSitting("one", "A"))).toBe(8);
    const later = newProgress([verse("L", { due: dayKey(shiftDays(today, 9)) })]);
    expect(sit(later, startSitting("one", "L", later)).order).toBe("L");
    // From My verses it can be practised as much as they like, and its day doesn't move.
    const { order, progress } = sit(later, startOne(later, "L", today));
    expect(order).toBe("L".repeat(8));
    expect(progress.verses[0]!.due).toBe(later.verses[0]!.due);
  });

  it("never moves the bar back when verses join into one card", () => {
    const ids = ["PSA.117.1", "PSA.117.2"];
    const joining = {
      ...newProgress([
        ...ids.map((id) => verse(id, { said: 2, step: 0, lastSaid: dayKey(shiftDays(today, -1)) })),
        verse("A"),
      ]),
      bundles: [{ id: "b", name: "Psalm 117", mixed: false, verseIds: ids }],
    };
    let progress: Progress = joining;
    let sitting: Sitting | undefined = startSitting("today", ids[0]!, joining);
    let last = 0;
    let joins = 0;
    let goes = 0;
    while (sitting) {
      const share: number = sitting.right / (sitting.right + cardsLeft(progress, sitting));
      expect(share).toBeGreaterThanOrEqual(last);
      last = share;
      const done = finishCard(progress, sitting, false, "Gaps");
      if (!joins) goes++;
      if (done.joined) joins++;
      ({ progress, next: sitting } = done);
    }
    expect(joins).toBe(1);
    expect(goes).toBeGreaterThan(5); // Not at the first go of the third day.
    expect(last).toBeGreaterThan(0.4);
  });
});

describe("A passage with two verses due on the day it is finished", () => {
  const ago = (days: number) => ({ lastSaid: dayKey(shiftDays(today, -days)) });
  const finished = (one: number, three: number): Progress => ({
    ...newProgress([
      verse("PSA.100.1", { said: 4, step: 2, ...ago(one) }),
      verse("PSA.100.2", { said: 4, step: 2, ...ago(3), due: dayKey(shiftDays(today, 9)) }),
      verse("PSA.100.3", { said: 2, step: 1, ...ago(three) }),
    ]),
    bundles: [
      {
        id: "b",
        name: "Psalm 100",
        mixed: false,
        verseIds: ["PSA.100.1", "PSA.100.2", "PSA.100.3"],
      },
    ],
  });

  it("joins only after both had all their goes", () => {
    for (const from of [finished(9, 3), finished(3, 9)]) {
      const { progress, cards } = sit(from, startSitting("today", todaysCards(from, today)[0]!.id));
      expect(cards.filter((card) => card.startsWith("PSA.100.1"))).toHaveLength(8);
      expect(cards.filter((card) => card.startsWith("PSA.100.3"))).toHaveLength(11);
      expect(progress.verses.map(({ id }) => id)).toEqual(["PSA.100.1-3"]);
    }
  });

  it("joins the next time when the day was left half way", () => {
    const from = finished(3, 9);
    const { progress } = finishCard(
      from,
      startOn("today", "PSA.100.3", from, today),
      false,
      "Gaps",
    );
    expect(progress.verses).toHaveLength(3);
    const later = shiftDays(today, 9);
    const after = finishCard(progress, startOn("one", "PSA.100.2", progress, later), false, "Gaps");
    expect(after.joined).toBeUndefined(); // The other two still have goes left that day.
    const alone = {
      ...progress,
      verses: progress.verses.map((one) =>
        one.id === "PSA.100.2" ? one : { ...one, due: dayKey(shiftDays(later, 5)) },
      ),
    };
    const joined = finishCard(alone, startOn("one", "PSA.100.2", alone, later), false, "Gaps");
    expect(joined.joined?.id).toBe("PSA.100.1-3");
  });
});

describe("Opening a verse before its turn", () => {
  it("counts all of its goes from the first card", () => {
    const start = (more: Partial<Verse>) => {
      const from = { ...newProgress([verse("W", { ...isNew, due: "", ...more })]), queue: ["W"] };
      const sitting = startSitting("one", "W", from);
      return [cardsLeft(from, sitting), sit(from, sitting).order.length];
    };
    expect(start({})).toEqual([13, 13]);
    expect(start({ old: true })).toEqual([8, 8]);
    expect(start({ due: dayKey(shiftDays(today, 1)) })).toEqual([13, 13]);
    expect(start({ due: dayKey(shiftDays(today, 1)), old: true })).toEqual([1, 1]);
  });
});

describe("Keep going", () => {
  const done = sit(known, startSitting("today", "A")).progress;

  it("always has another round, and moves no dates", () => {
    let progress = done;
    for (let round = 1; round <= 3; round++) {
      const result = sit(progress, startMore(progress, today));
      expect(result.cards).toHaveLength(10);
      progress = result.progress;
      expect(extraTurns(progress.verses, today)).toBe(round * 10);
    }
    expect(progress.verses.map(({ due }) => due)).toEqual(done.verses.map(({ due }) => due));
    expect(todaysCards(progress, today)).toEqual([]);
  });

  it("brings a missed one back once in the round", () => {
    const { order } = sit(done, startMore(done, today), ["B1", "B2", "B3"]);
    expect(order).toBe("ABCDEABCDEB");
  });

  it("reaches for verses not said today first", () => {
    const later = verse("Z", { due: dayKey(shiftDays(today, 40)) });
    const more = startMore({ ...done, verses: [...done.verses, later] }, today);
    expect(more?.id).toBe("Z");
  });

  it("leaves a verse that hasn't been started for its own day", () => {
    const left = verse("N", { ...isNew, due: dayKey(shiftDays(today, 1)) });
    expect(startMore(newProgress([left]), today)).toBeUndefined();
    const more = startMore({ ...done, verses: [...done.verses, left] }, today)!;
    expect([more.id, ...more.rest]).not.toContain("N");
  });

  it("can open old verses early, and doesn't leave them owed", () => {
    const old = ["O1", "O2", "O3"].map((id, i) =>
      verse(id, { ...isNew, old: true, due: dayKey(shiftDays(today, i + 1)) }),
    );
    const { progress, cards } = sit(newProgress(old), startMore(newProgress(old), today));
    expect(cards).toHaveLength(10);
    expect(todaysCards(progress, today)).toEqual([]);
  });
});

describe("Verses learned as one card", () => {
  const texts = [
    "Ask, and it will be given to you, as often as you ask.",
    "For everyone who asks receives, and everyone who looks will find.",
    "Which of you, if a son asks for bread, will give him a stone?",
  ];
  const found = texts.map((text, i) => {
    const id = `MAT.7.${7 + i}`;
    return { id, reference: `Matthew 7:${7 + i}`, text, version: "BSB" as const };
  });
  const added = addVerses(newProgress(), found, today, { together: true });
  const from = added.progress;
  const id = "MAT.7.7-9";

  it("makes one card that starts today, with nothing left waiting", () => {
    expect(added).toMatchObject({ count: 3, firstId: id });
    expect(from.verses).toHaveLength(1);
    expect(from.verses[0]).toMatchObject({ id, reference: "Matthew 7:7–9", ends: [13, 24, 38] });
    expect([from.queue, from.bundles]).toEqual([[], []]);
    expect(todaysCards(from, today).map((card) => card.id)).toEqual([id]);
  });

  it("learns each verse, adds it to the ones before, and ends with all of it", () => {
    let progress = from;
    let sitting: Sitting | undefined = startSitting("today", id, from);
    const seen: string[] = [];
    while (sitting) {
      const card = progress.verses[0]!;
      const go = goFor(progress, card, today);
      seen.push(`${go.how} ${pieceOf(card, go).reference.split(":")[1]}`);
      ({ progress, next: sitting } = finishCard(progress, sitting, false, levelOf[go.how]));
    }
    expect(seen[0]).toBe("Read 7–9");
    expect(seen.slice(1, 6)).toEqual(["Pick 7", "Gaps 7", "Letters 7", "Grow 7–8", "Next 8"]);
    expect(seen).toContain("Grow 7–9");
    expect(seen.at(-1)).toBe("Memory 7–9");
    expect(seen).toHaveLength(goalFor(from.verses[0]!));
    expect(progress.verses[0]).toMatchObject({ said: 1, due: "2026-12-29" });
  });

  it("shows the new verse, and hides only the ones before it, in a long passage", () => {
    const more = Array.from({ length: 6 }, (_, i) => ({ ...found[i % 3]!, id: `MAT.7.${7 + i}` }));
    const long = addVerses(newProgress(), more, today, { together: true }).progress.verses[0]!;
    const joins = goesFor(long, "new", "full").filter(({ how }) => how === "Grow");
    expect(joins).toHaveLength(5);
    for (const { from: start, to, known: hidden = 0 } of joins) {
      const words = wordsOf(pieceOf(long, { from: start, to }).text);
      expect(long.ends).toContain(start + hidden); // Where the new verse begins.
      expect(coveredBy(words, "Grow", hidden)).toHaveLength(hidden);
      expect(hidden).toBeLessThan(words.length);
    }
    expect(goesFor(long, "new", "deep").length).toBeGreaterThan(
      goesFor(long, "new", "full").length,
    );
  });

  it("goes back over the same words after a miss, with more help", () => {
    let { progress, next } = finishCard(from, startSitting("today", id, from), false, "Read");
    ({ progress, next } = finishCard(progress, next!, false, "Gaps")); // Pick 7
    ({ progress, next } = finishCard(progress, next!, true, "Gaps")); // Gaps 7, missed
    expect(goFor(progress, progress.verses[0]!, today)).toEqual({ how: "Read", from: 0, to: 13 });
    ({ progress } = finishCard(progress, next!, false, "Read"));
    expect(goFor(progress, progress.verses[0]!, today)).toMatchObject({ how: "Letters", to: 13 });
  });

  it("takes the place of single cards, and gives them back if it is undone by removing it", () => {
    const single = verse("MAT.7.8", { text: texts[1]!, said: 4 });
    const start = newProgress([single, verse("A")]);
    const { progress } = addVerses(start, found, today, { together: true });
    expect(progress.verses.map((card) => card.id)).toEqual(["A", id]);
    expect(progress.removed.map((card) => card.id)).toEqual(["MAT.7.8"]);
    const back = addVerses(removeVerse(progress, id), [found[1]!], today).progress;
    expect(back.verses.find((card) => card.id === "MAT.7.8")?.said).toBe(4);
  });

  it("does as they choose for a passage learned before, and warns of nothing lost", () => {
    const learned = { ...from.verses[0]!, said: 4, step: 2, lastSaid: "2026-12-20" };
    const gone = { ...newProgress(), removed: [learned] };
    const pick = (options?: { together: boolean }) =>
      addVerses(gone, found, today, options).progress.verses.map((card) => [card.id, card.said]);
    expect(pick()).toEqual([[id, 4]]);
    expect(pick({ together: true })).toEqual([[id, 4]]);
    expect(pick({ together: false }).map(([one]) => one)).toEqual(found.map((one) => one.id));
    // One that is already learned would start over, so that isn't suggested.
    const single = verse("MAT.7.8", { text: texts[1]!, said: 9 });
    expect(isBestAsOne(newProgress([single]), found)).toBe(false);
  });

  it("isn't added twice, together or one by one", () => {
    expect(addVerses(from, found, today, { together: true }).count).toBe(0);
    expect(addVerses(from, found, today).count).toBe(0);
    expect(addVerses(from, [found[1]!], today).count).toBe(0);
  });

  it("keeps verses apart when there is a gap between them, or far too many", () => {
    expect(canBeOne([found[0]!, found[2]!])).toBe(false);
    expect(canBeOne([found[0]!])).toBe(false);
    const many = Array.from({ length: 13 }, (_, i) => ({ ...found[0]!, id: `MAT.7.${i + 1}` }));
    expect(canBeOne(many)).toBe(false);
    expect(canBeOne(many.slice(1))).toBe(true);
    expect([isBestAsOne(known, many.slice(1)), isBestAsOne(known, found)]).toEqual([false, true]);
  });

  it("turns a bundle that was going one at a time into one card", () => {
    const apart = addVerses(newProgress(), found, today, { name: "Matthew 7:7–9" }).progress;
    expect(apart.queue).toHaveLength(2);
    const one = makeOne(apart, apart.bundles[0]!, today).progress;
    expect(one.verses.map((card) => card.id)).toEqual([id]);
    expect([one.queue, one.bundles]).toEqual([[], []]);
  });
});
