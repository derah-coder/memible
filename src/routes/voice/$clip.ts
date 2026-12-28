import { createFileRoute } from "@tanstack/react-router";

/** /voice/PSA.23.1 or /voice/PSA.100.1-5, as an MP3. */
export const Route = createFileRoute("/voice/$clip")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const { serveClip } = await import("@/lib/clip.server");
        return serveClip(params.clip, request.headers.get("range"));
      },
    },
  },
});
