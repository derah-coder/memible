import { createFileRoute } from "@tanstack/react-router";

/** Where the app says when to wake a phone. See lib/reminder.ts for what is in it. */
export const Route = createFileRoute("/reminders")({
  server: {
    handlers: {
      GET: async () => {
        const { answerKey } = await import("@/lib/reminder.server");
        return answerKey();
      },
      POST: async ({ request }) => {
        const { answerSave } = await import("@/lib/reminder.server");
        return answerSave(request);
      },
    },
  },
});
