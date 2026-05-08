"use server";

import { z } from "zod/v4";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { logAudit } from "@/lib/logging";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";
import { NOTIFICATION_FLAG_KEYS, type NotificationFlagKey } from "@/lib/notifications/flag-keys";

const updateNotificationFlagSchema = z.object({
  key: z.enum(NOTIFICATION_FLAG_KEYS),
  value: z.boolean(),
});

export type { NotificationFlagKey };

/**
 * Server action to toggle a notification flag via update_notification_flag RPC.
 * Caller must be admin (RPC + withAction guard enforce this).
 *
 * The RPC re-validates the key against an identical whitelist; both layers
 * matter because the schema parse runs before the request leaves the action,
 * while the RPC guards against direct DB clients that bypass this layer.
 */
export async function updateNotificationFlagAction(raw: unknown) {
  const parsed = updateNotificationFlagSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") || "input";
    return actionFail("invalid_input", `${path}: ${issue?.message ?? "invalid"}`);
  }
  const { key, value } = parsed.data;

  return withAction("notification-flags.update", { guard: "admin" }, async ({ supabase, user }) => {
    const { error } = await supabase.rpc("update_notification_flag", {
      p_key: key,
      p_value: value,
    });
    if (error) throw error;

    void logAudit({
      userId: user.id,
      action: AUDIT_ACTIONS.SETTING_UPDATED,
      entityType: ENTITY_TYPES.SETTING,
      entityId: key,
      afterData: { value },
    });

    return null;
  });
}
