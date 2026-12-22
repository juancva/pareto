"use server";

import { z } from "zod/v4";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { logAudit } from "@/lib/logging";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";
import { NOTIFICATION_FLAG_KEYS } from "@repo/types";

const updateNotificationFlagSchema = z.object({
  key: z.enum(NOTIFICATION_FLAG_KEYS),
  value: z.boolean(),
});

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
