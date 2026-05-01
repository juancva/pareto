"use server";

import { z } from "zod/v4";
import type { Database } from "@blueprint/types";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";

const brandSettingsSchema = z.object({
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  fontFamily: z.string().min(1).max(100),
  borderRadius: z.number().int().min(0).max(16),
  appName: z.string().min(1).max(100),
  logoPath: z.string().max(500).nullable(),
});

type BrandSettings = z.infer<typeof brandSettingsSchema>;
type BrandSettingsArg =
  Database["public"]["Functions"]["update_brand_settings"]["Args"]["p_brand_settings"];

/**
 * Server action to persist brand settings via update_brand_settings RPC.
 * Caller must be admin (RPC + withAction guard enforce this).
 */
export async function updateBrandSettingsAction(raw: unknown) {
  const parsed = brandSettingsSchema.safeParse(raw);
  if (!parsed.success) return actionFail("invalid_input", "Invalid brand settings.");
  const settings: BrandSettings = parsed.data;

  return withAction("brand-settings.update", { guard: "admin" }, async ({ supabase }) => {
    const { error } = await supabase.rpc("update_brand_settings", {
      p_brand_settings: settings as unknown as BrandSettingsArg,
    });
    if (error) throw error;
    return null;
  });
}
