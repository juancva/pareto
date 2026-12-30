"use server";

import { z } from "zod/v4";
import { updateTag } from "next/cache";
import { toAppSetting } from "@repo/hooks";
import { PUBLIC_APP_SETTINGS_TAG } from "@/lib/settings/get-public-app-settings";
import { EMAIL_SEND_SETTINGS } from "@/lib/emails/email-templates";
import { AUTH_MAGIC_LINK_KEY } from "@/lib/settings/flags";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";

const updateAppSettingSchema = z.object({
  key: z.enum([AUTH_MAGIC_LINK_KEY, ...EMAIL_SEND_SETTINGS]),
  value: z.boolean(),
  expectedUpdatedAt: z.string(),
});

export type AppSettingUpdate = z.input<typeof updateAppSettingSchema>;

export async function updateAppSettingAction(raw: unknown) {
  return withAction("app-settings.update", requireAdminAction, async ({ supabase }) => {
    const parsed = updateAppSettingSchema.safeParse(raw);
    if (!parsed.success) return actionFail("invalid_input");
    const { key, value, expectedUpdatedAt } = parsed.data;

    const { data, error } = await supabase
      .rpc("update_app_setting", {
        p_key: key,
        p_value: value,
        p_expected_updated_at: expectedUpdatedAt,
      })
      .single();
    if (error) throw error;

    updateTag(PUBLIC_APP_SETTINGS_TAG);
    return toAppSetting(data);
  });
}
