"use server";

import { z } from "zod/v4";
import { revalidateTag } from "next/cache";
import { PUBLIC_APP_SETTINGS_TAG } from "@/lib/settings/get-public-app-settings";
import type { Database } from "@blueprint/types";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";

const upsertAppSettingSchema = z.object({
  key: z.string().min(1).max(255),
  value: z.unknown(),
  description: z.string().max(500).optional(),
  valueType: z.enum(["string", "integer", "boolean", "json"]).optional(),
  isPublic: z.boolean().optional(),
});

type UpsertAppSettingInput = z.infer<typeof upsertAppSettingSchema>;

/**
 * Server action to upsert a global app setting via upsert_app_setting RPC.
 * Caller must be platform admin (RPC enforces this via SECURITY DEFINER + role check).
 * Defense-in-depth: withAction guard="admin" verifies role before RPC (ADR-0071).
 * On success, invalidates the public-app-settings cache tag.
 */
export async function upsertAppSettingAction(raw: UpsertAppSettingInput) {
  const parsed = upsertAppSettingSchema.safeParse(raw);
  if (!parsed.success) return actionFail("invalid_input", "Invalid input.");
  const input = parsed.data;

  return withAction("app-settings.upsert", { guard: "admin" }, async ({ supabase }) => {
    const { error } = await supabase.rpc("upsert_app_setting", {
      p_key: input.key,
      p_value: input.value as Database["public"]["Tables"]["app_settings"]["Row"]["value"],
      p_description: input.description ?? undefined,
      p_value_type: input.valueType ?? "string",
      p_is_public: input.isPublic ?? false,
    });
    if (error) throw error;

    // Invalidate server-side cache so /login and other auth pages see the new value.
    if (input.isPublic) {
      revalidateTag(PUBLIC_APP_SETTINGS_TAG, "default");
    }

    return null;
  });
}
