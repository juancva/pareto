"use server";

import { z } from "zod/v4";
import { updateTag } from "next/cache";
import { PUBLIC_APP_SETTINGS_TAG } from "@/lib/settings/get-public-app-settings";
import { AUTH_MAGIC_LINK_KEY } from "@/lib/settings/flags";
import type { Database } from "@repo/types";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { logAudit } from "@/lib/logging";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

const stringValueShared = {
  description: z.string().max(500).optional(),
  isPublic: z.boolean().optional(),
  expectedUpdatedAt: z.string().optional(),
} as const;

const appNameVariant = z.object({
  key: z.literal("app_name"),
  value: z.string().min(1).max(100),
  valueType: z.literal("string").optional(),
  ...stringValueShared,
});

const emailValueSchema = z.email().min(1).max(254);

const supportEmailVariant = z.object({
  key: z.literal("support_email"),
  value: emailValueSchema,
  valueType: z.literal("string").optional(),
  ...stringValueShared,
});

const magicLinkEnabledVariant = z.object({
  key: z.literal(AUTH_MAGIC_LINK_KEY),
  value: z.boolean(),
  valueType: z.literal("boolean").default("boolean"),
  description: z.string().max(500).optional(),
  isPublic: z.literal(true).default(true),
  expectedUpdatedAt: z.string().optional(),
});

const upsertAppSettingSchema = z.discriminatedUnion("key", [
  appNameVariant,
  supportEmailVariant,
  magicLinkEnabledVariant,
]);

export async function upsertAppSettingAction(raw: unknown) {
  const parsed = upsertAppSettingSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") || "input";
    const message = issue?.message ?? "Invalid input.";
    return actionFail("invalid_input", `${path}: ${message}`);
  }
  const input = parsed.data;

  return withAction("app-settings.upsert", { guard: "admin" }, async ({ supabase, user }) => {
    const { error } = await supabase.rpc("upsert_app_setting", {
      p_key: input.key,
      p_value: input.value as Database["public"]["Tables"]["app_settings"]["Row"]["value"],
      p_description: input.description ?? undefined,
      p_value_type: input.valueType ?? "string",
      p_is_public: input.isPublic ?? false,
      p_expected_updated_at: input.expectedUpdatedAt,
    });
    if (error) throw error;

    void logAudit({
      userId: user.id,
      action: AUDIT_ACTIONS.SETTING_UPDATED,
      entityType: ENTITY_TYPES.SETTING,
      entityId: input.key,
      afterData: {
        value: input.value,
        isPublic: input.isPublic ?? false,
      },
    });

    if (input.isPublic) {
      updateTag(PUBLIC_APP_SETTINGS_TAG);
    }

    return null;
  });
}
