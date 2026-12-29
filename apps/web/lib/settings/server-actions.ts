"use server";

import { z } from "zod/v4";
import { updateTag } from "next/cache";
import { toAppSetting } from "@repo/hooks";
import { appNameSchema } from "@repo/validators";
import { PUBLIC_APP_SETTINGS_TAG } from "@/lib/settings/get-public-app-settings";
import { APP_NAME_KEY, AUTH_MAGIC_LINK_KEY, WELCOME_EMAIL_KEY } from "@/lib/settings/flags";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";

const editedVersion = { expectedUpdatedAt: z.string() };

const updateAppSettingSchema = z.discriminatedUnion("key", [
  z.object({
    key: z.literal(APP_NAME_KEY),
    value: appNameSchema,
    ...editedVersion,
  }),
  z.object({
    key: z.enum([AUTH_MAGIC_LINK_KEY, WELCOME_EMAIL_KEY]),
    value: z.boolean(),
    ...editedVersion,
  }),
]);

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
