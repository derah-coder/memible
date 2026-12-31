import { createFileRoute } from "@tanstack/react-router";

/** Where the app asks for verses that fit what someone wrote. See lib/find.ts. */
export const Route = createFileRoute("/find")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { answerFind } = await import("@/lib/find.server");
        return answerFind(request);
      },
    },
  },
});
