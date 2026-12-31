import { createFileRoute } from "@tanstack/react-router";

/** A timer calls this every quarter of an hour: see docs/reminders.md. */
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
