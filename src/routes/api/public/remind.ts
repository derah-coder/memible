import { createFileRoute } from "@tanstack/react-router";

/**
 * A timer calls this every quarter of an hour: see docs/reminders.md. Lovable's timers can only call
 * addresses that start with /api/public/.
 */
export const Route = createFileRoute("/api/public/remind")({
  server: {
    handlers: {
      POST: async () => {
        const { answerSend } = await import("@/lib/reminder.server");
        return answerSend();
      },
    },
  },
});
