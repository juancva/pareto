/**
 * Brand SSoT for server-side email rendering.
 * Reads app_name, support_email, logo_url, and postal_address from
 * app_settings via get_public_app_settings() RPC.
 * Wrapped in React cache() so it resolves once per request.
 *
 * ADR-0080: Two-adapters policy. This Node adapter and the Deno mirror
 * (supabase/functions/_shared/get-brand.ts) MUST keep the same return shape
 * and fallback semantics. Any change here must land in both files.
 */
import "server-only";

import { cache } from "react";

import { env } from "@/lib/env";
import { logError } from "@/lib/logging";
import { createServiceClient } from "@/lib/supabase/service";

export type Brand = {
  appName: string;
  /**
   * Support contact email. Returns "" (empty string) when absent/empty so callers
   * can do a simple boolean check (`brand.supportEmail || undefined`).
   */
  supportEmail: string;
  dashboardUrl: string;
  /**
   * Hosted brand logo URL for emails. Returns `undefined` (not "") when absent or
   * empty so that EmailLayout does not render a broken <Img src="">.
   *
   * Intentional asymmetry vs supportEmail: supportEmail returning "" is historical
   * and used in many call sites; logoUrl is new and must never be an empty string.
   */
  logoUrl?: string;
  /**
   * Physical mailing address for email footers (CAN-SPAM compliance).
   * Returns `undefined` (not "") when absent or empty.
   *
   * Same "undefined-not-empty" semantics as logoUrl (see comment above).
   */
  postalAddress?: string;
};

/**
 * Returns brand strings derived from app_settings and environment variables.
 *
 * Throws if app_name row is missing entirely (loud cold-start misconfiguration).
 * Falls back to "App" if app_name row is present but empty, logging once.
 *
 * logoUrl and postalAddress return undefined (not "") when the row is absent,
 * empty, or whitespace-only. This prevents EmailLayout from rendering a broken
 * <Img src=""> when no logo has been configured.
 */
export const getBrand = cache(async (): Promise<Brand> => {
  const supabase = createServiceClient();

  const { data, error } = await supabase.rpc("get_public_app_settings");

  if (error) {
    throw new Error(`getBrand: failed to load app_settings: ${error.message}`);
  }

  const rows = data ?? [];

  const appNameRow = rows.find((r) => r.key === "app_name");
  const supportEmailRow = rows.find((r) => r.key === "support_email");
  const logoUrlRow = rows.find((r) => r.key === "logo_url");
  const postalAddressRow = rows.find((r) => r.key === "postal_address");

  if (!appNameRow) {
    throw new Error(
      "getBrand: app_name row missing from app_settings. " +
        "Ensure the row exists with is_public=true before starting the application.",
    );
  }

  // supabase-js returns jsonb columns already parsed as JS values.
  // For value_type='string', the DB stores '"Pareto"'::jsonb (a JSON string),
  // so the client receives the string "Pareto" directly (not '\"Pareto\"').
  const rawAppName = appNameRow.value as string | null | undefined;
  let appName: string;

  if (!rawAppName || typeof rawAppName !== "string" || rawAppName.trim() === "") {
    void logError("brand", "[brand:critical] app_name setting is present but empty", {
      key: "app_name",
    });
    appName = "App";
  } else {
    appName = rawAppName.trim();
  }

  const rawSupportEmail = supportEmailRow?.value as string | null | undefined;
  const supportEmail =
    rawSupportEmail && typeof rawSupportEmail === "string" && rawSupportEmail.trim() !== ""
      ? rawSupportEmail.trim()
      : "";

  // logoUrl and postalAddress: return undefined (never "") so EmailLayout never
  // renders <Img src=""> (broken image) when no value is configured.
  const rawLogoUrl = logoUrlRow?.value as string | null | undefined;
  const logoUrl =
    rawLogoUrl && typeof rawLogoUrl === "string" && rawLogoUrl.trim() !== ""
      ? rawLogoUrl.trim()
      : undefined;

  const rawPostalAddress = postalAddressRow?.value as string | null | undefined;
  const postalAddress =
    rawPostalAddress && typeof rawPostalAddress === "string" && rawPostalAddress.trim() !== ""
      ? rawPostalAddress.trim()
      : undefined;

  const dashboardUrl = env.NEXT_PUBLIC_SITE_URL;

  return { appName, supportEmail, dashboardUrl, logoUrl, postalAddress };
});
