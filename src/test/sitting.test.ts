import { describe, expect, it } from "vitest";
import { dayKey, parseDay, shiftDays } from "../lib/days";
import { exerciseFor, newProgress, todaysCards, type Progress } from "../lib/plan";
import {
  cardsLeft,
  finishCard,
  isOver,
  outcomeOf,
  startMore,
  startSitting as startOn,
  undoCard,
  type Sitting,
} from "../lib/sitting";
import { levelOf } from "../lib/exercises";
import { extraTurns } from "../lib/turns";
import type { Verse } from "../lib/verses";

const today = parseDay("2026-12-28");
const verse = (id: string, more: Partial<Verse> = {}): Verse => ({
  id,
  reference: id,
  text: "A verse on its own.",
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
  while (sitting && cards.length < 60) {
    const now: Sitting = sitting;
    const card = progress.verses.find(({ id }) => id === now.id)!;
    const exercise = exerciseFor(progress, card, today);
    const time = (times[now.id] = (times[now.id] ?? 0) + 1);
    const missed = misses.includes(`${now.id}${time}`) || misses.includes(now.id);
    cards.push(`${now.id} ${exercise}`);
    ({ progress, next: sitting } = finishCard(progress, now, missed, levelOf[exercise]));
  }
  return { progress, cards, order: cards.map((card) => card.split(" ")[0]).join("") };
}
const known = newProgress(["A", "B", "C", "D", "E"].map((id) => verse(id)));

describe("One sitting", () => {
  it("goes through a new verse six times, never the same way twice", () => {
    const { cards, progress } = sit(newProgress([verse("N", isNew)]), startSitting("today", "N"));
    expect(cards).toHaveLength(6);
    expect(new Set(cards).size).toBe(6);
    expect([cards[0], cards[1], cards[5]]).toEqual(["N Read", "N Pick", "N Letters"]);
    expect(progress.verses[0]).toMatchObject({ said: 1, due: "2026-12-29" });
  });

  it("stays with a verse for a few goes, then brings each back once at the end", () => {
    const { order, cards, progress } = sit(known, startSitting("today", "A"));
    expect(order).toBe("AAABBBCCCDDDEEEABCDE");
    expect(cards.slice(-5)).toEqual(["A", "B", "C", "D", "E"].map((id) => `${id} Memory`));
    expect(todaysCards(progress, today)).toEqual([]);
    expect(todaysCards(progress, shiftDays(today, 1))).toEqual([]);
  });

  it("does not practise every verse the same way", () => {
    const { cards } = sit(known, startSitting("today", "A"));
    expect(new Set(cards.map((card) => card.split(" ")[1])).size).toBeGreaterThan(3);
  });

  it("stays with a missed one a little longer, with more help", () => {
    const { order, cards } = sit(known, startSitting("today", "A"), ["B1"]);
    expect(order).toBe("AAABBBBCCCDDDEEEABCDE");
    expect(cards.slice(3, 5)).toEqual(["B Memory", "B Letters"]);
  });

  it("asks for a long passage only twice", () => {
    const long = newProgress([verse("L", { text: "word ".repeat(60).trim() }), verse("A")]);
    expect(sit(long, startSitting("today", "L", long)).order).toBe("LLAAAA");
  });

  it("carries on with what was started before this version", () => {
    const turns = { of: 3, done: 1, right: 1, level: "Read" as const, slipped: false, last: 1 };
    const from = newProgress([verse("N", { said: 1, turns: { day: dayKey(today), ...turns } })]);
    expect(sit(from, startSitting("today", "N", from)).order).toBe("NN");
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
    expect(order).toBe("AAAAAA");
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
    expect([sitting.right, cardsLeft(progress, sitting)]).toEqual([0, 20]);
    ({ progress, next: sitting } = finishCard(progress, sitting, true, "Memory"));
    expect([sitting!.right, cardsLeft(progress, sitting!)]).toEqual([0, 20]);
    ({ progress, next: sitting } = finishCard(progress, sitting!, false, "Memory"));
    expect([sitting!.right, cardsLeft(progress, sitting!)]).toEqual([1, 19]);
  });

  it("says what happens next without saving it", () => {
    const one = newProgress([verse("N", isNew)]);
    const start = startSitting("today", "N");
    expect(outcomeOf(one, start, false, "Read")).toMatchObject({
      again: true,
      now: "Pick",
      left: 5,
    });
    // The third time in a row is followed by the next verse.
    let progress = known;
    let sitting = startSitting("today", "A");
    for (let go = 1; go <= 2; go++) {
      const after = finishCard(progress, sitting, false, "Gaps");
      [progress, sitting] = [after.progress, after.next!];
    }
    expect(outcomeOf(progress, sitting, false, "Gaps")).toMatchObject({
      again: true,
      now: undefined,
      left: 17,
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
    expect(sit(known, startSitting("one", "A")).order).toBe("AAAA");
    expect(cardsLeft(known, startSitting("one", "A"))).toBe(4);
    const later = newProgress([verse("L", { due: dayKey(shiftDays(today, 9)) })]);
    expect(sit(later, startSitting("one", "L", later)).order).toBe("L");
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
      expect(cards.filter((card) => card.startsWith("PSA.100.1"))).toHaveLength(4);
      expect(cards.filter((card) => card.startsWith("PSA.100.3"))).toHaveLength(5);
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
    expect(start({})).toEqual([6, 6]);
    expect(start({ old: true })).toEqual([4, 4]);
    expect(start({ due: dayKey(shiftDays(today, 1)) })).toEqual([6, 6]);
    expect(start({ due: dayKey(shiftDays(today, 1)), old: true })).toEqual([1, 1]);
  });
});

describe("Keep going", () => {
  const done = sit(known, startSitting("today", "A")).progress;

  it("always has another round, and moves no dates", () => {
    let progress = done;
    for (let round = 1; round <= 3; round++) {
      const result = sit(progress, startMore(progress, today));
      expect(result.cards).toHaveLength(5);
      progress = result.progress;
      expect(extraTurns(progress.verses, today)).toBe(round * 5);
    }
    expect(progress.verses.map(({ due }) => due)).toEqual(done.verses.map(({ due }) => due));
    expect(todaysCards(progress, today)).toEqual([]);
  });

  it("brings a missed one back once in the round", () => {
    const { order } = sit(done, startMore(done, today), ["B1", "B2"]);
    expect(order).toBe("ABCDEB");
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
    expect(cards).toHaveLength(5);
    expect(todaysCards(progress, today)).toEqual([]);
  });
});
