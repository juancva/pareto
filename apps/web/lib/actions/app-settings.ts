"use server";

import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { PUBLIC_APP_SETTINGS_TAG } from "@/lib/settings/get-public-app-settings";
import type { Database } from "@blueprint/types";
import type { ActionResult } from "./types";

interface UpsertAppSettingInput {
  key: string;
  value: unknown;
  description?: string;
  valueType?: "string" | "integer" | "boolean" | "json";
  isPublic?: boolean;
}

/**
 * Server action to upsert a global app setting via upsert_app_setting RPC.
 * Caller must be platform admin (RPC enforces this via SECURITY DEFINER + role check).
 * On success, invalidates the public-app-settings cache tag.
 */
export async function upsertAppSettingAction(input: UpsertAppSettingInput): Promise<ActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Authentication required." };

  const { error } = await supabase.rpc("upsert_app_setting", {
    p_key: input.key,
    p_value: input.value as Database["public"]["Tables"]["app_settings"]["Row"]["value"],
    p_description: input.description ?? null,
    p_value_type: input.valueType ?? "string",
    p_is_public: input.isPublic ?? false,
  });

  if (error) {
    void logError("app-settings/upsert", error.message, {
      code: error.code,
      key: input.key,
    });

    const userMessage =
      error.code === "42501"
        ? "Only admins can update app settings."
        : "Failed to save setting. Please try again.";

    return { success: false, error: userMessage };
  }

  // Invalidate server-side cache so /login and other auth pages
  // see the new value on next request.
  if (input.isPublic) {
    revalidateTag(PUBLIC_APP_SETTINGS_TAG, "default");
  }

  return { success: true };
}
