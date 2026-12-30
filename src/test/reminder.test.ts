import { afterEach, describe, expect, it, vi } from "vitest";
import type { BibleVerse } from "@/lib/bible";
import { dayKey, shiftDays } from "@/lib/days";
import { addVerses, finishVerse, newProgress, todaysCards, type Progress } from "@/lib/plan";
import { makeKey, publicKey, wake } from "@/lib/push.server";
import {
  clockLabel,
  helloNote,
  joinNotes,
  moveTime,
  plannedNotes,
  readReminder,
  readWake,
  writeReminder,
  type Note,
} from "@/lib/reminder";

/** Six in the morning, local time. */
const now = new Date(2027, 0, 6, 6, 0);
const psalm = (...numbers: number[]): BibleVerse[] =>
  numbers.map((n) => ({
    id: `PSA.100.${n}`,
    reference: `Psalm 100:${n}`,
    text: `These are the words of verse ${n}.`,
    version: "BSB",
  }));
const start = (...numbers: number[]): Progress =>
  numbers.reduce(
    (progress, n) =>
      addVerses(progress, psalm(n), now, { name: `Psalm 100:${n}`, mixed: false }).progress,
    newProgress(),
  );
const say = (progress: Progress, day: Date): Progress =>
  todaysCards(progress, day).reduce(
    (next, { id }) => finishVerse(next, id, false, day).progress,
    progress,
  );
const daysAfter = (notes: Note[], from = now) =>
  notes.map(({ at }) => Math.round((at - from.getTime()) / 86_400_000));

describe("when there is a reminder", () => {
  it("comes every day for a week, then once a week, and stops after two months", () => {
    const notes = plannedNotes(start(1), now, 480);
    expect(daysAfter(notes)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 14, 21, 28, 35, 42, 49, 56]);
    for (const { at } of notes) {
      const time = new Date(at);
      expect([time.getHours(), time.getMinutes()]).toEqual([8, 0]);
    }
  });

  it("is quiet on a day they practised, and until the next card is due", () => {
    const said = say(start(1), now);
    const [first] = plannedNotes(said, now, 480);
    const due = said.verses[0]?.due;
    expect(due).not.toBe(dayKey(now));
    expect(dayKey(new Date(first?.at ?? 0))).toBe(due);
  });

  it("waits a long time for a verse that is known well", () => {
    const verses = start(1).verses.map((verse) => ({
      ...verse,
      step: 6,
      said: 9,
      lastSaid: dayKey(now),
      due: dayKey(shiftDays(now, 365)),
    }));
    expect(daysAfter(plannedNotes({ ...start(1), verses }, now, 480))[0]).toBe(365);
  });

  it("leaves out today once its time has passed", () => {
    const late = new Date(2027, 0, 6, 9, 0);
    expect(dayKey(new Date(plannedNotes(start(1), late, 480)[0]?.at ?? 0))).toBe("2027-01-07");
  });

  it("has nothing to say without verses", () => {
    expect(plannedNotes(newProgress(), now, 480)).toEqual([]);
  });
});

describe("what it says", () => {
  const known = (lastSaid: string): Progress => {
    const progress = start(1);
    const verses = progress.verses.map((verse) => ({
      ...verse,
      said: 5,
      step: 4,
      lastSaid,
      due: dayKey(now),
    }));
    return { ...progress, verses };
  };

  it("asks for the verse and says how long it has been", () => {
    const [note] = plannedNotes(known("2026-11-06"), now, 480);
    expect(note).toMatchObject({
      title: "Can you still say Psalm 100:1?",
      body: "You last said it 2 months ago.",
      tonight: "Psalm 100:1, before you sleep?",
    });
  });

  it("is softer in the evening, and doesn't offer to come back tonight", () => {
    const [note] = plannedNotes(known("2027-01-05"), now, 1290);
    expect(note?.title).toBe("Psalm 100:1, before you sleep?");
    expect(note?.body).toBe("You last said it yesterday.");
    expect(note?.tonight).toBeUndefined();
  });

  it("knows a verse they never said", () => {
    const [note] = plannedNotes(start(1), now, 480);
    expect(note).toMatchObject({
      title: "Ready for Psalm 100:1?",
      body: "Your next verse is open.",
    });
  });

  it("asks for little after a week away", () => {
    expect(plannedNotes(start(1), now, 480)[7]).toMatchObject({
      title: "Psalm 100:1, whenever you like",
      body: "Just one card to start again.",
    });
    expect(plannedNotes(start(1, 2, 3), now, 480)[7]?.body).toBe("Just 3 cards to start again.");
  });

  it("never has the words of a verse in it", () => {
    for (const note of plannedNotes(start(1, 2, 3), now, 480))
      expect(JSON.stringify(note)).not.toContain("These are the words");
  });

  it("says hello with the day of the next one", () => {
    const notes = plannedNotes(say(start(1), now), now, 480);
    expect(helloNote(notes, now, 480).body).toBe("See you tomorrow at 8:00 am.");
  });
});

describe("notes that are already waiting", () => {
  const time = now.getTime();
  const note = (at: number, extra?: "hello" | "tonight"): Note => ({
    at,
    title: "",
    body: "",
    ...(extra ? { extra } : {}),
  });
  const planned = [note(time + 9_000_000)];

  it("keeps tonight's until they practise", () => {
    const before = [note(time + 1000, "tonight"), note(time + 5000)];
    expect(joinNotes(before, planned, now, false)).toEqual([before[0], ...planned]);
    expect(joinNotes(before, planned, now, true)).toEqual(planned);
  });

  it("keeps a hello that is still on its way", () => {
    const hello = note(time - 5000, "hello");
    expect(joinNotes([hello], planned, now, true)).toEqual([hello, ...planned]);
    expect(joinNotes([note(time - 3_600_000, "hello")], planned, now, true)).toEqual(planned);
  });
});

describe("the time", () => {
  it("reads like a clock", () => {
    expect([0, 480, 750, 1290].map(clockLabel)).toEqual([
      "12:00 am",
      "8:00 am",
      "12:30 pm",
      "9:30 pm",
    ]);
  });

  it("stays between early morning and midnight", () => {
    expect(moveTime(240, -15)).toBe(240);
    expect(moveTime(1425, 15)).toBe(1425);
    expect(moveTime(480, 15)).toBe(495);
  });

  it("starts again when what was kept makes no sense", () => {
    writeReminder({ pick: 7, times: [1] });
    expect(readReminder()).toEqual({ pick: 0, times: [480, 750, 1290] });
  });
});

describe("what the server takes", () => {
  const address = "https://web.push.apple.com/QOabc";
  const good = { address, times: [now.getTime() + 1000] };

  it("takes what the app sends, and an empty list to be forgotten", () => {
    expect(readWake(good, now)).toEqual({ ...good, hello: false });
    expect(readWake({ address, times: [] }, now)?.times).toEqual([]);
  });

  it("never sends to a place that isn't a browser's own", () => {
    for (const bad of [
      "https://example.com/x",
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com.example.com/x",
      "https://evilpush.apple.com/x",
      "https://user@fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://localhost/x",
      `https://fcm.googleapis.com/${"x".repeat(1000)}`,
      "",
      7,
      null,
    ])
      expect(readWake({ ...good, address: bad }, now), String(bad)).toBeUndefined();
    for (const fine of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
    ])
      expect(readWake({ ...good, address: fine }, now), fine).toBeDefined();
  });

  it("turns down times that make no sense", () => {
    const far = now.getTime() + 500 * 86_400_000;
    for (const times of [undefined, "1", [1], [far], ["x"], [1.5], Array(21).fill(good.times[0])])
      expect(readWake({ address, times }, now)).toBeUndefined();
  });
});

describe("waking a phone", () => {
  afterEach(() => vi.unstubAllGlobals());
  const phone = "https://fcm.googleapis.com/fcm/send/a";

  it("signs for the place it goes to, with an empty message", async () => {
    const calls: [string, RequestInit][] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return new Response(null, { status: 201 });
    });
    const key = await makeKey();
    expect((await wake([phone], key, now)).get(phone)).toBe("sent");
    const [url, init] = calls[0] ?? [];
    const headers = init?.headers as Record<string, string>;
    expect([url, init?.body]).toEqual([phone, undefined]);
    const [, token = "", shown] = /^vapid t=(\S+), k=(\S+)$/.exec(headers["authorization"]!) ?? [];
    expect(shown).toBe(publicKey(key));
    const [head = "", claims = "", signature = ""] = token.split(".");
    const bytes = (text: string) => Uint8Array.from(Buffer.from(text, "base64url"));
    expect(JSON.parse(Buffer.from(claims, "base64url").toString())).toEqual({
      aud: "https://fcm.googleapis.com",
      exp: now.getTime() / 1000 + 43_200,
      sub: "https://memible.lovable.app",
    });
    const open = await crypto.subtle.importKey(
      "raw",
      bytes(shown ?? ""),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const isRight = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      open,
      bytes(signature),
      new TextEncoder().encode(`${head}.${claims}`),
    );
    expect(isRight).toBe(true);
  });

  it("tries once more, and says which phones are gone", async () => {
    const answers: Record<string, number[]> = { a: [503, 201], b: [410], c: [429, 429] };
    vi.stubGlobal(
      "fetch",
      async (url: string) => new Response(null, { status: answers[url.slice(-1)]!.shift()! }),
    );
    const all = ["a", "b", "c"].map((one) => phone.replace(/a$/, one));
    expect([...(await wake(all, await makeKey(), now)).values()]).toEqual([
      "sent",
      "gone",
      "failed",
    ]);
  });
});
