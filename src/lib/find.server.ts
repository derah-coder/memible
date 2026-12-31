/** Asks the AI for verses. What someone writes is only passed on: never saved, and never logged. */
import { dayKey } from "./days";
import { MOST_LETTERS, questionFor, readAnswer, ROLE, SHAPE, type FindAnswer } from "./find";
import { soundsInDanger } from "./picks";
import { answer, readOwn } from "./request.server";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
/**
 * One that keeps nothing it is sent, because people write about grief and fear here and the screen
 * says it isn't kept. Before changing it, look at `data_retention` in /v1/models of the gateway.
 */
const MODEL = "openai/gpt-6.2-sol";
const PATIENCE = 20_000;
/** The gateway takes only a few at the same moment, so one it turns away waits this long. */
const WAITS = [1200, 3000];
const MOST_BYTES = 6_000;
const MOST_SEEN = 80;

/** Each search costs a little. Counted in memory, so it is a brake and not a wall. */
const A_DAY = 40;
const A_DAY_FOR_ALL = 1500;
let day = "";
let all = 0;
const searches = new Map<string, number>();

export function isTooMany(who: string, now: Date): boolean {
  if (day !== dayKey(now)) {
    day = dayKey(now);
    all = 0;
    searches.clear();
  }
  const mine = (searches.get(who) ?? 0) + 1;
  if (mine > A_DAY || all >= A_DAY_FOR_ALL) return true;
  searches.set(who, mine);
  all += 1;
  return false;
}

type Wanted = { text: string; seen: string[] };

function readWanted(data: unknown): Wanted | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const { text, skip } = data as { text?: unknown; skip?: unknown };
  if (typeof text !== "string" || !text.trim() || text.length > MOST_LETTERS) return undefined;
  const seen = Array.isArray(skip) ? skip : [];
  return {
    text: text.trim(),
    seen: seen
      .filter(
        (id): id is string => typeof id === "string" && /^[1-3A-Z]{3}(\.\d{1,3}){2}$/.test(id),
      )
      .slice(0, MOST_SEEN),
  };
}

/** Everything it can be held to. If the gateway doesn't take that, the bare question will do. */
const HELD = {
  reasoning_effort: "low",
  max_completion_tokens: 4000,
  response_format: {
    type: "json_schema",
    json_schema: { name: "verses", strict: true, schema: SHAPE },
  },
};

async function ask({ text, seen }: Wanted, key: string): Promise<FindAnswer> {
  const signal = AbortSignal.timeout(PATIENCE);
  const send = (extra: object) =>
    fetch(GATEWAY, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: ROLE },
          { role: "user", content: questionFor(text, seen) },
        ],
        ...extra,
      }),
      signal,
    });
  let extra: object = HELD;
  let response = await send(extra);
  if (response.status === 400) response = await send((extra = {}));
  for (const wait of WAITS) {
    if (response.status !== 429) break;
    // Not all at the same moment again.
    await new Promise((resolve) => setTimeout(resolve, wait * (0.7 + 0.6 * Math.random())));
    response = await send(extra);
  }
  if (!response.ok) {
    console.error(`Finding verses: the gateway answered ${response.status}`);
    if (response.status === 402) return { problem: "credits" };
    return { problem: response.status === 429 ? "busy" : "failed" };
  }
  const data = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
  return readAnswer(data.choices?.[0]?.message?.content) ?? { problem: "failed" };
}

async function find(request: Request): Promise<FindAnswer> {
  const wanted = readWanted(await readOwn(request, MOST_BYTES));
  if (!wanted) return { problem: "failed" };
  // The app looks for this first. Here it is looked for again, so it is never passed on.
  if (soundsInDanger(wanted.text)) return { needsPerson: true };
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) return { problem: "off" };
  const who = request.headers.get("cf-connecting-ip") ?? "someone";
  if (isTooMany(who, new Date())) return { problem: "busy" };
  return ask(wanted, key);
}

/** It never fails out loud. The app has lists of its own for when this doesn't work. */
export async function answerFind(request: Request): Promise<Response> {
  return answer(await find(request).catch((): FindAnswer => ({ problem: "failed" })));
}
