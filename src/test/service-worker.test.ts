import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TONIGHT, type Note } from "@/lib/reminder";

/** The real public/sw.js, with only the parts of a browser it needs for a reminder. */
const source = readFileSync("public/sw.js", "utf8");
type Handler = (event: Record<string, unknown>) => void;
type Shown = { title: string; options: NotificationOptions & { actions: { action: string }[] } };

function start(notes: Note[] | undefined) {
  const kept = new Map<string, string>();
  if (notes) kept.set("/reminder-notes", JSON.stringify(notes));
  const answer = (name: string) => {
    const text = kept.get(name);
    return text === undefined ? undefined : { json: async () => JSON.parse(text) as unknown };
  };
  const handlers = new Map<string, Handler>();
  const shown: Shown[] = [];
  const opened: string[] = [];
  const windows: { url: string; focus: () => unknown; navigate: (to: string) => void }[] = [];
  const told: { address: string; times: number[] }[] = [];
  const worker = {
    addEventListener: (name: string, handler: Handler) => handlers.set(name, handler),
    location: { origin: "https://memible.lovable.app" },
    registration: {
      showNotification: (title: string, options: Shown["options"]) =>
        shown.push({ title, options }),
      pushManager: { getSubscription: async () => ({ endpoint: "https://phone" }) },
    },
    clients: {
      matchAll: async () => windows,
      openWindow: (url: string) => opened.push(url),
    },
  };
  const caches = {
    match: async (name: string) => answer(name),
    open: async () => ({
      put: async (name: string, response: Response) => kept.set(name, await response.text()),
    }),
  };
  const fetch = async (_: string, init: { body: string }) => told.push(JSON.parse(init.body));
  new Function("self", "caches", "fetch", source)(worker, caches, fetch);
  const send = async (name: string, event: Record<string, unknown> = {}) => {
    let done: unknown;
    handlers.get(name)?.({ ...event, waitUntil: (work: unknown) => (done = work) });
    await done;
  };
  const read = () => JSON.parse(kept.get("/reminder-notes") ?? "[]") as Note[];
  return { send, read, shown, opened, windows, told };
}

const eight = new Date(2027, 0, 6, 8, 0, 0, 0).getTime();
const day = 86_400_000;
const note = (at: number, title: string): Note => ({
  at,
  title,
  body: "You last said it 2 months ago.",
  tonight: "Psalm 23:1, before you sleep?",
});
const notes = [note(eight - day, "Yesterday"), note(eight, "Today"), note(eight + day, "Tomorrow")];

describe("a phone that is woken", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(eight + 2000);
    return () => vi.useRealTimers();
  });

  it("shows the note of today, with two buttons", async () => {
    const phone = start(notes);
    await phone.send("push");
    expect(phone.shown.map(({ title }) => title)).toEqual(["Today"]);
    expect(phone.shown[0]?.options.body).toBe("You last said it 2 months ago.");
    expect(phone.shown[0]?.options.actions.map(({ action }) => action)).toEqual(["say", "tonight"]);
  });

  it("still shows it when the message comes a little late, or a moment early", async () => {
    for (const time of [eight + 3 * 3_600_000, eight - 20_000]) {
      vi.setSystemTime(time);
      const phone = start(notes);
      await phone.send("push");
      expect(phone.shown[0]?.title).toBe("Today");
    }
  });

  it("always says something, and never something wrong", async () => {
    const said = start([note(eight + day, "Tomorrow")]);
    await said.send("push");
    expect(said.shown[0]?.title).toBe("All done for today");
    const lost = start(undefined);
    await lost.send("push");
    expect(lost.shown[0]?.title).toBe("Your verses are ready");
  });

  it("comes back tonight when asked, and tells the server", async () => {
    const phone = start(notes);
    const { tonight, body } = notes[1]!;
    const close = vi.fn();
    const notification = { close, data: { tonight, body } };
    await phone.send("notificationclick", { action: "tonight", notification });
    const later = new Date(2027, 0, 6, TONIGHT / 60).getTime();
    expect(close).toHaveBeenCalled();
    expect(phone.told).toEqual([{ address: "https://phone", times: [later, eight + day] }]);
    vi.setSystemTime(later + 1000);
    await phone.send("push");
    expect(phone.shown[0]?.title).toBe("Psalm 23:1, before you sleep?");
    expect(phone.shown[0]?.options.actions).toEqual([]);
    expect(phone.read()).toHaveLength(2);
  });

  it("opens today, but never takes them away from a verse", async () => {
    const tap = { action: "", notification: { close: () => undefined } };
    const closed = start(notes);
    await closed.send("notificationclick", tap);
    expect(closed.opened).toEqual(["/"]);
    for (const [url, moves] of [
      ["https://memible.lovable.app/?view=you", 1],
      ["https://memible.lovable.app/?view=practice&card=PSA.23.1", 0],
      ["https://memible.lovable.app/", 0],
    ] as const) {
      const open = start(notes);
      const navigate = vi.fn();
      open.windows.push({ url, focus: async () => ({ navigate }), navigate });
      await open.send("notificationclick", tap);
      expect(navigate).toHaveBeenCalledTimes(moves);
      expect(open.opened).toEqual([]);
    }
  });
});
