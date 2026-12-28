import { afterEach, describe, expect, it, vi } from "vitest";
import { findClip, serveClip } from "../lib/clip.server";
import { asWholeMp3, frameSizes } from "../lib/mp3";
import { wordStarts } from "../lib/voice";

/** A silent frame: 128 kbps at 44.1 kHz is 417 bytes, or 418 with padding. */
const frame = (padded: boolean) => {
  const bytes = new Uint8Array(padded ? 418 : 417);
  bytes.set([0xff, 0xfb, padded ? 0x92 : 0x90, 0xc4]);
  return bytes;
};
const join = (parts: Uint8Array[]) => new Uint8Array(parts.flatMap((part) => [...part]));

describe("Cutting a verse out of a chapter", () => {
  const piece = join([frame(false), frame(true), frame(false), frame(true)]);

  it("finds every frame and leaves off a half one at the end", () => {
    expect(frameSizes(piece)).toEqual([417, 418, 417, 418]);
    expect(frameSizes(piece.subarray(0, 1000))).toEqual([417, 418]);
    expect(frameSizes(new Uint8Array(500))).toEqual([]);
  });
  it("puts a header in front that says how long it is", () => {
    const file = asWholeMp3(piece);
    const view = new DataView(file.buffer);
    expect(frameSizes(file)).toEqual([208, 417, 418, 417, 418]);
    expect(new TextDecoder().decode(file.subarray(21, 25))).toBe("Xing");
    expect(view.getUint32(29)).toBe(4);
    expect(view.getUint32(33)).toBe(file.length);
    const table = [...file.subarray(37, 137)];
    expect(table).toEqual([...table].sort((a, b) => a - b));
    expect(table[50]).toBe(Math.floor((256 * (208 + 417 + 418)) / file.length));
  });
  it("won't make a file out of something else", () => {
    expect(() => asWholeMp3(new Uint8Array(500))).toThrow();
  });
});

describe("Where the recordings are", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("knows the verses people start with", async () => {
    for (const id of ["PSA.23.1", "JHN.3.16", "PHP.4.6", "PSA.100.1-5", "1JN.1.9"]) {
      const clip = await findClip(id);
      expect(clip, id).toBeDefined();
      expect((clip?.end ?? 0) - (clip?.start ?? 0), id).toBeGreaterThan(10_000);
    }
  });
  it("runs a passage from its first verse to its last", async () => {
    const [first, last, all] = await Promise.all(
      ["1", "5", "1-5"].map((v) => findClip(`PSA.100.${v}`)),
    );
    expect(all).toMatchObject({ start: first?.start, end: last?.end });
  });
  it("turns down anything that isn't a verse", async () => {
    for (const id of ["", "PSA", "PSA.23.7", "PSA.151.1", "ABC.1.1", "PSA.100.5-1", "../PSA.1.1"]) {
      expect(await findClip(id), id).toBeUndefined();
      expect((await serveClip(id, null)).status, id).toBe(404);
    }
  });
  it("gives a phone the part it asks for, and says so when the recording is down", async () => {
    const body = join([frame(false), frame(false)]);
    const ask = vi.fn(async () => new Response(body, { status: 206 }));
    vi.stubGlobal("fetch", ask);
    const part = await serveClip("PSA.23.1", "bytes=0-1");
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 0-1/${208 + body.length}`);
    expect((await part.arrayBuffer()).byteLength).toBe(2);
    expect((await serveClip("PSA.23.1", null)).status).toBe(200);
    expect((await serveClip("PSA.23.1", "bytes=99999-")).status).toBe(416);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    ask.mockResolvedValue(new Response("", { status: 503 }));
    expect((await serveClip("PSA.23.1", null)).status).toBe(502);
  });
  it("says who is asking, and tries the second place when the first says no", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      async (url: string, { headers }: { headers: Record<string, string> }) => {
        asked.push(url);
        if (!headers["user-agent"]) return new Response("", { status: 403 });
        const isFirst = url.includes("helloao");
        return new Response(isFirst ? "" : frame(false), { status: isFirst ? 403 : 206 });
      },
    );
    expect((await serveClip("1CO.13.4", null)).status).toBe(200);
    expect(asked[1]).toBe("https://openbible.com/audio/hays/BSB_46_1Co_013_H.mp3");
    expect((await serveClip("TIT.3.5", null)).status).toBe(200);
    expect(asked[3]).toBe("https://openbible.com/audio/hays/BSB_56_Tts_003_H.mp3");
  });
});

describe("Following the reader", () => {
  it("starts at the beginning, moves forward, and rests at commas", () => {
    const starts = wordStarts([
      "The",
      "LORD",
      "is",
      "my",
      "shepherd;",
      "I",
      "shall",
      "not",
      "want.",
    ]);
    expect(starts[0]).toBe(0);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(starts.at(-1)).toBeLessThan(1);
    const [comma, none] = [wordStarts(["one,", "two"]), wordStarts(["one", "two"])];
    expect(comma[1]).toBeGreaterThan(none[1] ?? 1);
  });
});
