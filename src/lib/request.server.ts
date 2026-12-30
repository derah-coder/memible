/** Reads what the app sent. Nothing when it came from somewhere else, or is too long. */
export async function readOwn(request: Request, most: number): Promise<unknown> {
  // Another site can't send this type without asking first.
  if (!/^application\/json/.test(request.headers.get("content-type") ?? "")) return undefined;
  if ((request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin") return undefined;
  const text = await request.text();
  return text.length > most ? undefined : (JSON.parse(text) as unknown);
}

export const answer = (data: unknown): Response =>
  Response.json(data, { headers: { "cache-control": "no-store" } });
