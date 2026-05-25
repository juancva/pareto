/**
 * Brand SSoT for server-side email rendering.
 * Reads app_name and support_email from app_settings via get_public_app_settings() RPC.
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
  supportEmail: string;
  dashboardUrl: string;
  fromEmail: string;
};

/**
 * Returns brand strings derived from app_settings and environment variables.
 *
 * Throws if app_name row is missing entirely (loud cold-start misconfiguration).
 * Falls back to "App" if app_name row is present but empty, logging once.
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

  const dashboardUrl = env.NEXT_PUBLIC_SITE_URL;

  const fromEmail = env.RESEND_FROM_EMAIL ?? "";

  return { appName, supportEmail, dashboardUrl, fromEmail };
});
