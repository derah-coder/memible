import { createFileRoute } from "@tanstack/react-router";

/** The database calls this every quarter of an hour when something is due: see docs/reminders.md. */
export const Route = createFileRoute("/remind")({
  server: {
    handlers: {
      POST: async () => {
        const { answerSend } = await import("@/lib/reminder.server");
        return answerSend();
      },
    },
  },
});
