import { describe, expect, it } from "vitest";
import { dayKey, parseDay, shiftDays } from "../lib/days";
import { levelFor, newProgress, todaysCards, type Progress } from "../lib/plan";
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
    const level = levelFor(progress, card, today);
    const time = (times[now.id] = (times[now.id] ?? 0) + 1);
    const missed = misses.includes(`${now.id}${time}`) || misses.includes(now.id);
    cards.push(`${now.id} ${level}`);
    ({ progress, next: sitting } = finishCard(progress, now, missed, level));
  }
  return { progress, cards, order: cards.map((card) => card.split(" ")[0]).join("") };
}
const known = newProgress(["A", "B", "C", "D", "E"].map((id) => verse(id)));

describe("One sitting", () => {
  it("says a new verse three times, with less help each time", () => {
    const { cards, progress } = sit(newProgress([verse("N", isNew)]), startSitting("today", "N"));
    expect(cards).toEqual(["N Read", "N Gaps", "N Letters"]);
    expect(progress.verses[0]).toMatchObject({ said: 1, due: "2026-12-29" });
  });

  it("brings every verse back once the others have been said", () => {
    const { order, progress } = sit(known, startSitting("today", "A"));
    expect(order).toBe("ABCDEABCDE");
    expect(todaysCards(progress, today)).toEqual([]);
    expect(todaysCards(progress, shiftDays(today, 1))).toEqual([]);
  });

  it("brings a missed one back after two others, with more help", () => {
    const { order, cards } = sit(known, startSitting("today", "A"), ["B1"]);
    expect(order).toBe("ABCDBEACDBE");
    expect(cards.filter((card) => card.startsWith("B"))).toEqual([
      "B Memory",
      "B Letters",
      "B Memory",
    ]);
  });

  it("never says the same verse twice in a row while there are others", () => {
    const mixed = newProgress([verse("A"), verse("B"), verse("N", isNew)]);
    const { order } = sit(mixed, startSitting("today", "A"), ["A1", "N2", "B2"]);
    expect(order.slice(0, -2)).not.toMatch(/(.)\1/);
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
    expect(order).toBe("AAAA");
  });

  it("picks up where it was left, and starts afresh the next day", () => {
    const start = startSitting("today", "A");
    const once = finishCard(known, start, false, "Memory").progress;
    expect(todaysCards(once, today).map(({ id }) => id)).toEqual(["B", "C", "D", "E", "A"]);
    const tomorrow = shiftDays(today, 1);
    expect(todaysCards(once, tomorrow).map(({ id }) => id)).toEqual(["B", "C", "D", "E"]);
  });

  it("counts down to the end, and only right answers move it on", () => {
    let progress = known;
    let sitting: Sitting | undefined = startSitting("today", "A");
    expect([sitting.right, cardsLeft(progress, sitting)]).toEqual([0, 10]);
    ({ progress, next: sitting } = finishCard(progress, sitting, true, "Memory"));
    expect([sitting!.right, cardsLeft(progress, sitting!)]).toEqual([0, 10]);
    ({ progress, next: sitting } = finishCard(progress, sitting!, false, "Memory"));
    expect([sitting!.right, cardsLeft(progress, sitting!)]).toEqual([1, 9]);
  });

  it("says what happens next without saving it", () => {
    const one = newProgress([verse("N", isNew)]);
    const start = startSitting("today", "N");
    expect(outcomeOf(one, start, false, "Read")).toMatchObject({
      again: true,
      now: "Gaps",
      left: 2,
    });
    expect(outcomeOf(known, startSitting("today", "A"), false, "Memory")).toMatchObject({
      again: true,
      now: undefined,
      left: 9,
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

  it("says how many times are left after only this one", () => {
    const one = outcomeOf(known, startSitting("one", "A"), false, "Memory");
    expect(one).toMatchObject({ again: false, today: 1, left: 0 });
    const later = newProgress([verse("L", { due: dayKey(shiftDays(today, 9)) })]);
    expect(outcomeOf(later, startSitting("one", "L", later), false, "Memory").today).toBe(0);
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
    while (sitting) {
      const share: number = sitting.right / (sitting.right + cardsLeft(progress, sitting));
      expect(share).toBeGreaterThanOrEqual(last);
      last = share;
      const done = finishCard(progress, sitting, false, "Gaps");
      if (done.joined) joins++;
      ({ progress, next: sitting } = done);
    }
    expect(joins).toBe(1);
    expect(last).toBeGreaterThan(0.6);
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
    expect(cards).toHaveLength(3);
    expect(todaysCards(progress, today)).toEqual([]);
  });
});
