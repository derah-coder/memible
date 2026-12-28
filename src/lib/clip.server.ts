/**
 * Barry Hays reading one verse of the Berean Standard Bible. His recordings are one file per
 * chapter and free for anyone to use. src/data/hays says where in the file each verse is.
 */
import { books } from "./books";
import { capitalize } from "./days";
import { asWholeMp3 } from "./mp3";

/** For every chapter, two numbers a verse: where it starts, and how many bytes. 0 is unknown. */
type Places = number[][];
const places = import.meta.glob<{ default: Places }>("../data/hays/*.json");

/** About 40 verses. More than that is nobody practising. */
const MOST_BYTES = 3_000_000;

const CLIP = /^([1-3]?[A-Z]{2,3})\.(\d{1,3})\.(\d{1,3})(?:-(\d{1,3}))?$/;

/** The same file from two places, in case one isn't answering. */
function recordingsOf(code: string, chapter: number): string[] {
  const at = books.findIndex((book) => book.code === code) + 1;
  // "1CO" is "1Co" there, and Titus has a name of its own.
  const short =
    code === "TIT" ? "Tts" : code.replace(/[A-Z]+/, (name) => capitalize(name.toLowerCase()));
  const place = `${String(at).padStart(2, "0")}_${short}_${String(chapter).padStart(3, "0")}`;
  return [
    `https://audio.bible.helloao.org/api/BSB/${code}/${chapter}/audio/hays.mp3`,
    `https://openbible.com/audio/hays/BSB_${place}_H.mp3`,
  ];
}

/** The first and last byte of a verse or passage, or nothing if there is no such verse. */
export async function findClip(id: string) {
  const [, code = "", chapter = "", from = "", to = from] = CLIP.exec(id) ?? [];
  const load = places[`../data/hays/${code}.json`];
  if (!load || !books.some((book) => book.code === code)) return undefined;
  const verses = (await load()).default[Number(chapter) - 1] ?? [];
  const spot = (verse: number) => ({
    start: verses[2 * verse - 2] ?? 0,
    size: verses[2 * verse - 1] ?? 0,
  });
  const first = spot(Number(from));
  const last = spot(Number(to));
  if (!first.size || !last.size || last.start < first.start) return undefined;
  if (last.start + last.size - first.start > MOST_BYTES) return undefined;
  return {
    urls: recordingsOf(code, Number(chapter)),
    start: first.start,
    end: last.start + last.size - 1,
  };
}

/** Phones ask for a sound in parts, and won't play it from a server that can't do that. */
function inParts(file: Uint8Array<ArrayBuffer>, range: string | null): Response {
  const headers = new Headers({
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=31536000, immutable",
    "content-type": "audio/mpeg",
  });
  const [, from = "", to = ""] = /^bytes=(\d*)-(\d*)$/.exec(range ?? "") ?? [];
  if (!from && !to) {
    headers.set("content-length", String(file.length));
    return new Response(file, { headers });
  }
  const start = from ? Number(from) : Math.max(0, file.length - Number(to));
  const end = from && to ? Math.min(Number(to), file.length - 1) : file.length - 1;
  if (start > end) {
    headers.set("content-range", `bytes */${file.length}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set("content-range", `bytes ${start}-${end}/${file.length}`);
  headers.set("content-length", String(end - start + 1));
  return new Response(file.slice(start, end + 1), { status: 206, headers });
}

async function fetchPart(url: string, start: number, end: number) {
  const answer = await fetch(url, {
    // Cloudflare sends no name of its own, and the recordings refuse anyone without one.
    headers: { range: `bytes=${start}-${end}`, "user-agent": "audio-fetch/1.0" },
    // Both together stay under the 7 seconds the app waits (PATIENCE in voice.ts).
    signal: AbortSignal.timeout(3000),
  });
  if (answer.status !== 206) throw new Error(`${new URL(url).host} answered ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
}

export async function serveClip(id: string, range: string | null): Promise<Response> {
  const clip = await findClip(id);
  if (!clip) return new Response("No such verse", { status: 404 });
  for (const url of clip.urls) {
    try {
      return inParts(asWholeMp3(await fetchPart(url, clip.start, clip.end)), range);
    } catch (error) {
      console.error(error);
    }
  }
  return new Response("The recording isn't answering", { status: 502 });
}
