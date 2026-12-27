import { logger } from "./logger.ts";
import type { UserCall } from "./user-endpoint.ts";
import { writeInBackground } from "./write-in-background.ts";

export function logFileEvent(
  { admin, userId }: UserCall,
  source: string,
  event: "file_confirmed" | "file_deleted",
  context: Record<string, string>,
): void {
  writeInBackground(
    (signal) =>
      admin
        .rpc("log_event", {
          p_level: "info",
          p_source: source,
          p_message: event,
          p_context: { user_id: userId, ...context },
        })
        .abortSignal(signal),
    (error) => logger.warn(source, "audit log_event failed", { err: error.message }),
  );
}
