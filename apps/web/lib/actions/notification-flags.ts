"use server";

import { z } from "zod/v4";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { NOTIFICATION_FLAG_KEYS } from "@repo/types";

const updateNotificationFlagSchema = z.object({
  key: z.enum(NOTIFICATION_FLAG_KEYS),
  value: z.boolean(),
});

export async function updateNotificationFlagAction(raw: unknown) {
  return withAction("notification-flags.update", { guard: "admin" }, async ({ supabase }) => {
    const parsed = updateNotificationFlagSchema.safeParse(raw);
    if (!parsed.success) return actionFail("invalid_input");
    const { key, value } = parsed.data;

    const { error } = await supabase.rpc("update_notification_flag", {
      p_key: key,
      p_value: value,
    });
    if (error) throw error;

    return null;
  });
}
