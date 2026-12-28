import { createFileRoute } from "@tanstack/react-router";

/** Where the app sends its numbers for the totals. See lib/count.ts for what is in them. */
export const Route = createFileRoute("/count")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { answerCount } = await import("@/lib/count.server");
        return answerCount(request);
      },
    },
  },
});
