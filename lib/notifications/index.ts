import "server-only";

import { createServiceClient } from "@/lib/supabase/service";
import { logError } from "@/lib/logging";

interface CreateNotificationParams {
  userId: string;
  title: string;
  body?: string;
  type?: "info" | "success" | "warning" | "error" | "system";
  metadata?: Record<string, unknown>;
  createdBy?: string;
}

/**
 * Creates a notification for a user via service_role (bypasses RLS).
 * Fire-and-forget: never throws. Logs errors silently.
 */
async function createNotification({
  userId,
  title,
  body,
  type = "info",
  metadata = {},
  createdBy,
}: CreateNotificationParams): Promise<void> {
  try {
    const supabase = createServiceClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any).from("notifications").insert({
      user_id: userId,
      title,
      body: body ?? null,
      type,
      metadata,
      created_by: createdBy ?? null,
    });

    if (error) {
      await logError("notifications.create", error.message, {
        userId,
        title,
        type,
        code: error.code,
      });
    }
  } catch (err) {
    await logError(
      "notifications.create",
      err instanceof Error ? err.message : "Unknown error creating notification",
      { userId, title, type },
    );
  }
}

export { createNotification };
export type { CreateNotificationParams };
