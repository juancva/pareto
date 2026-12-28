"use server";

import { z } from "zod/v4";
import { updateTag } from "next/cache";
import { PUBLIC_APP_SETTINGS_TAG } from "@/lib/settings/get-public-app-settings";
import { AUTH_MAGIC_LINK_KEY, WELCOME_EMAIL_KEY } from "@/lib/settings/flags";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";

const editedVersion = { expectedUpdatedAt: z.string().optional() };

const upsertAppSettingSchema = z.discriminatedUnion("key", [
  z.object({ key: z.literal("app_name"), value: z.string().min(1).max(100), ...editedVersion }),
  z.object({
    key: z.enum([AUTH_MAGIC_LINK_KEY, WELCOME_EMAIL_KEY]),
    value: z.boolean(),
    ...editedVersion,
  }),
]);

export async function upsertAppSettingAction(raw: unknown) {
  return withAction("app-settings.upsert", { guard: "admin" }, async ({ supabase }) => {
    const parsed = upsertAppSettingSchema.safeParse(raw);
    if (!parsed.success) return actionFail("invalid_input");
    const { key, value, expectedUpdatedAt } = parsed.data;

    const { error } = await supabase.rpc("upsert_app_setting", {
      p_key: key,
      p_value: value,
      p_value_type: typeof value,
      p_is_public: key !== WELCOME_EMAIL_KEY,
      p_expected_updated_at: expectedUpdatedAt,
    });
    if (error) throw error;

    updateTag(PUBLIC_APP_SETTINGS_TAG);
    return null;
  });
}
