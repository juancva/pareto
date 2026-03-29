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
 * Creates a notification for a user via create_notification RPC (service_role only).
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
    const { error } = await supabase.rpc(
      "create_notification" as never,
      {
        p_user_id: userId,
        p_title: title,
        p_body: body ?? null,
        p_type: type,
        p_metadata: metadata,
        p_created_by: createdBy ?? null,
      } as never,
    );

    if (error) {
      const err = error as { message: string; code?: string };
      await logError("notifications.create", err.message, {
        userId,
        title,
        type,
        code: err.code,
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
