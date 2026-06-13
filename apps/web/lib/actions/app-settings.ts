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

/**
 * app_settings is a key/value store. The shape of `value` is determined by
 * `key`. A flat `value: unknown` lets a caller send a valid key with a wrong
 * shape (e.g. key="support_email" with value=42) and the RPC accepts it.
 *
 * The discriminated union below pins each known key to its expected value
 * shape so invalid combinations are rejected with a clear error before the
 * RPC is ever called. Forks that introduce new keys must add a variant here.
 *
 * Standard: .claude/skills/project-standards/reference/backend-layers.md
 */
const stringValueShared = {
  description: z.string().max(500).optional(),
  isPublic: z.boolean().optional(),
} as const;

const appNameVariant = z.object({
  key: z.literal("app_name"),
  value: z.string().min(1).max(100),
  valueType: z.literal("string").optional(),
  ...stringValueShared,
});

// Use z.email() (Zod v4) wrapped to keep min/max constraints.
const emailValueSchema = z.email().min(1).max(254);

const supportEmailVariant = z.object({
  key: z.literal("support_email"),
  value: emailValueSchema,
  valueType: z.literal("string").optional(),
  ...stringValueShared,
});

const alertEmailVariant = z.object({
  key: z.literal("alert_email"),
  value: emailValueSchema,
  valueType: z.literal("string").optional(),
  ...stringValueShared,
});

// Login-method availability flag. Pinned public + boolean via defaults so a
// caller cannot accidentally hide the row from get_public_app_settings (the
// login page reads it as anon; isPublic=false would silently re-enable the
// fallback default instead of the stored value).
const magicLinkEnabledVariant = z.object({
  key: z.literal(AUTH_MAGIC_LINK_KEY),
  value: z.boolean(),
  valueType: z.literal("boolean").default("boolean"),
  description: z.string().max(500).optional(),
  isPublic: z.literal(true).default(true),
});

const upsertAppSettingSchema = z.discriminatedUnion("key", [
  appNameVariant,
  supportEmailVariant,
  alertEmailVariant,
  magicLinkEnabledVariant,
]);

/**
 * Server action to upsert a global app setting via upsert_app_setting RPC.
 * Caller must be platform admin (RPC enforces this via SECURITY DEFINER + role check).
 * Defense-in-depth: withAction guard="admin" verifies role before RPC (ADR-0071).
 * On success, invalidates the public-app-settings cache tag.
 */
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
    });
    if (error) throw error;

    // Fire-and-forget audit. App settings are admin-only, tenant-wide, and
    // some land on public surfaces (login page, emails) when isPublic=true,
    // so "who changed our app name" is a real forensic question. The setting
    // key is the entityId so each key has its own audit thread over time.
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

    // Invalidate server-side cache so /login and other auth pages see the new value.
    // updateTag (hard expire, read-your-writes), NOT revalidateTag: SWR semantics
    // would serve the OLD entry to the first post-invalidation request. Here that
    // was masked because the admin tab's own router.refresh() consumed the stale
    // hit before the anon listener's debounced refresh; legal pages hit the bug
    // for real (see upsert-legal-page.ts, verified live 2026-06-10).
    if (input.isPublic) {
      updateTag(PUBLIC_APP_SETTINGS_TAG);
    }

    return null;
  });
}
