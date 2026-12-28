import { describe, expect, it } from "vitest";
import { mergeProgress } from "@/lib/backup";
import { countOf, readCount, sentBy, type Count } from "@/lib/count";
import { parseDay } from "@/lib/days";
import { isOwner } from "@/lib/impact";
import { newProgress, type Progress } from "@/lib/plan";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const today = parseDay("2027-01-06");
const progress = (more: Partial<Progress> = {}): Progress => ({
  ...newProgress([]),
  wordsByDay: { "2026-12-28": 40, "2027-01-06": 10 },
  person: A,
  ...more,
});

describe("what is sent for the totals", () => {
  it("sends every day once, and after that only what may have changed", () => {
    const first = countOf(progress(), today, {});
    expect(first).toEqual({
      person: A,
      verses: 0,
      heart: 0,
      days: { "2026-12-28": 40, "2027-01-06": 10 },
    });
    const sent = sentBy(first as Count, today);
    expect(countOf(progress(), today, sent)).toBeUndefined();
    const more = progress({ wordsByDay: { "2026-12-28": 40, "2027-01-06": 25 } });
    expect(countOf(more, today, sent)?.days).toEqual({ "2027-01-06": 25 });
    // What was said late last night, after it was sent.
    expect(countOf(more, parseDay("2027-01-07"), sent)?.days).toEqual({
      "2027-01-06": 25,
      "2027-01-07": 0,
    });
  });

  it("never holds a verse", () => {
    expect(Object.keys(countOf(progress(), today, {}) ?? {}).sort()).toEqual([
      "days",
      "heart",
      "person",
      "verses",
    ]);
  });

  it("asks to be forgotten once when it is turned off, and then stays quiet", () => {
    const off = progress({ settings: { uncounted: true } });
    const goodbye = countOf(off, today, { person: A });
    expect(goodbye).toEqual({ was: A, verses: 0, heart: 0, days: {} });
    expect(countOf(off, today, sentBy(goodbye as Count, today))).toBeUndefined();
    expect(countOf(off, today, {})).toBeUndefined();
  });

  it("counts two phones of one person as one", () => {
    for (const [one, other] of [
      [A, B],
      [B, A],
    ] as const) {
      expect(mergeProgress(progress({ person: one }), progress({ person: other })).person).toBe(A);
    }
    const count = countOf(progress(), today, { person: B, day: "2027-01-06" });
    expect(count).toMatchObject({ person: A, was: B });
    expect(Object.keys(count?.days ?? {})).toHaveLength(2);
  });

  it("stays off on another phone that never chose", () => {
    const off = progress({ settings: { uncounted: true } });
    const other = progress({ settings: { size: "deep" } });
    expect(mergeProgress(other, off).settings).toEqual({ size: "deep", uncounted: true });
  });
});

describe("what the server takes", () => {
  const good = { person: A, verses: 3, heart: 1, days: { "2027-01-06": 10 } };
  it("takes a count that could be true", () => {
    expect(readCount(good, today)).toEqual(good);
    expect(readCount({ was: A, verses: 0, heart: 0, days: {} }, today)).toEqual({
      was: A,
      verses: 0,
      heart: 0,
      days: {},
    });
    // From before Memible began: the clock was wrong. The rest still counts.
    expect(readCount({ ...good, days: { "2020-01-01": 5, "2027-01-06": 1 } }, today)?.days).toEqual(
      { "2027-01-06": 1 },
    );
  });

  it.each([
    ["nothing", null],
    ["no id", { ...good, person: undefined }],
    ["a made-up id", { ...good, person: "me" }],
    ["a broken old id", { ...good, was: 5 }],
    ["more by heart than there are", { ...good, heart: 4 }],
    ["more verses than the Bible", { ...good, verses: 40_000 }],
    ["half a word", { ...good, days: { "2027-01-06": 1.5 } }],
    ["fewer than none", { ...good, days: { "2027-01-06": -1 } }],
    ["far too many words", { ...good, days: { "2027-01-06": 1e9 } }],
    ["a day to come", { ...good, days: { "2027-02-01": 5 } }],
    ["a day that isn't one", { ...good, days: { "2027-01-99": 5 } }],
    ["a day that is something else", { ...good, days: { "x'); drop": 5 } }],
    ["no days", { ...good, days: undefined }],
    ["a list", { ...good, days: [1, 2] }],
  ])("refuses %s", (_, data) => {
    expect(readCount(data, today)).toBeUndefined();
  });
});

describe("who may see the impact page", () => {
  const byCode = { email: "Owner@Example.com", amr: [{ method: "otp" }] };
  it("is only the owner, signed in by email", () => {
    expect(isOwner(byCode, " owner@example.com ")).toBe(true);
    expect(isOwner({ ...byCode, email: "other@example.com" }, "owner@example.com")).toBe(false);
    expect(isOwner({ amr: byCode.amr }, "owner@example.com")).toBe(false);
  });

  it("is nobody before the owner is known", () => {
    expect(isOwner(byCode, undefined)).toBe(false);
    expect(isOwner({ ...byCode, email: "" }, " ")).toBe(false);
  });

  it("is nobody who came in with a password", () => {
    const amr = [{ method: "totp" }, { method: "password" }];
    expect(isOwner({ ...byCode, amr }, "owner@example.com")).toBe(false);
  });
});
