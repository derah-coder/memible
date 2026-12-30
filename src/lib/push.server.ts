/**
 * Wakes phones, the way browsers agreed on (RFC 8030, signed as in RFC 8292). The message is empty:
 * what a reminder says is already on the phone.
 */
const SITE = "https://memible.lovable.app";
/** A phone that was off for longer gets the next one instead. */
const LASTS = 3 * 60 * 60;
const SIGNED_FOR = 12 * 60 * 60;
const CURVE = { name: "ECDSA", namedCurve: "P-256" };

const toText = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const toBytes = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (one) => one.charCodeAt(0));
const part = (data: object) => toText(new TextEncoder().encode(JSON.stringify(data)));

/** The pair that every reminder is signed with. It is made once and must stay the same. */
export async function makeKey(): Promise<JsonWebKey> {
  const pair = (await crypto.subtle.generateKey(CURVE, true, ["sign", "verify"])) as CryptoKeyPair;
  const { kty, crv, x, y, d } = (await crypto.subtle.exportKey(
    "jwk",
    pair.privateKey,
  )) as JsonWebKey;
  return { kty, crv, x, y, d } as JsonWebKey;
}

/** The half that browsers get to see. */
export function publicKey({ x = "", y = "" }: JsonWebKey): string {
  return toText(new Uint8Array([4, ...toBytes(x), ...toBytes(y)]));
}

async function signFor(place: string, key: JsonWebKey, now: Date): Promise<string> {
  const exp = Math.floor(now.getTime() / 1000) + SIGNED_FOR;
  const text = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: place, exp, sub: SITE })}`;
  const secret = await crypto.subtle.importKey("jwk", key, CURVE, false, ["sign"]);
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    secret,
    new TextEncoder().encode(text),
  );
  return `vapid t=${text}.${toText(new Uint8Array(signature))}, k=${publicKey(key)}`;
}

/** "gone" when the phone turned it off, "failed" when it may work another time. */
export type Woken = "sent" | "gone" | "failed";

async function wakeOne(address: string, authorization: string): Promise<Woken> {
  const response = await fetch(address, {
    method: "POST",
    redirect: "manual",
    headers: {
      authorization,
      ttl: String(LASTS),
      urgency: "high", // Comes at its time, also when the phone is asleep.
      topic: "reminder", // Only the newest one waits for a phone that is off.
      "user-agent": "web-push/1.0",
    },
  });
  await response.body?.cancel();
  if (response.ok) return "sent";
  return response.status === 404 || response.status === 410 ? "gone" : "failed";
}

/** Tries each one a second time when the first didn't work. */
export async function wake(
  addresses: string[],
  key: JsonWebKey,
  now: Date,
): Promise<Map<string, Woken>> {
  const places = [...new Set(addresses.map((address) => new URL(address).origin))];
  const signed = new Map(
    await Promise.all(places.map(async (at) => [at, await signFor(at, key, now)] as const)),
  );
  const once = (address: string) =>
    wakeOne(address, signed.get(new URL(address).origin) ?? "").catch((): Woken => "failed");
  return new Map(
    await Promise.all(
      addresses.map(async (address) => {
        const first = await once(address);
        return [address, first === "failed" ? await once(address) : first] as const;
      }),
    ),
  );
}
