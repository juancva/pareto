import "server-only";

import { cache } from "react";

import { env } from "@/lib/env";
import { logError } from "@/lib/logging";
import { createServiceClient } from "@/lib/supabase/service";

const EMAIL_LOGO_PATH = "app-assets/branding/email-logo.png";

export function buildEmailLogoUrl(supabaseUrl: string | null | undefined): string | undefined {
  if (!supabaseUrl || typeof supabaseUrl !== "string" || supabaseUrl.trim() === "") {
    return undefined;
  }
  const base = supabaseUrl.trim().replace(/\/$/, "").replace("//kong:8000", "//127.0.0.1:54321");
  return `${base}/storage/v1/object/public/${EMAIL_LOGO_PATH}`;
}

export type Brand = {
  appName: string;
  supportEmail: string;
  dashboardUrl: string;
  logoUrl?: string;
  postalAddress?: string;
};

export const getBrand = cache(async (): Promise<Brand> => {
  const supabase = createServiceClient();

  const { data, error } = await supabase.rpc("get_public_app_settings");

  if (error) {
    throw new Error(`getBrand: failed to load app_settings: ${error.message}`);
  }

  const rows = data ?? [];

  const appNameRow = rows.find((r) => r.key === "app_name");
  const supportEmailRow = rows.find((r) => r.key === "support_email");
  const postalAddressRow = rows.find((r) => r.key === "postal_address");

  if (!appNameRow) {
    throw new Error(
      "getBrand: app_name row missing from app_settings. " +
        "Ensure the row exists with is_public=true before starting the application.",
    );
  }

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

  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const logoUrl = buildEmailLogoUrl(supabaseUrl);

  const capturingLocally = env.LOCAL_EMAIL_CAPTURE === "true";
  if (!capturingLocally && /localhost|127\.0\.0\.1/.test(supabaseUrl)) {
    console.warn(
      `[brand] Sending a real email with a logo on local Storage (${supabaseUrl}). ` +
        "External recipients will see a broken logo. Use a remote NEXT_PUBLIC_SUPABASE_URL " +
        "for real sends, or set LOCAL_EMAIL_CAPTURE=true to route to Mailpit.",
    );
  }

  const rawPostalAddress = postalAddressRow?.value as string | null | undefined;
  const postalAddress =
    rawPostalAddress && typeof rawPostalAddress === "string" && rawPostalAddress.trim() !== ""
      ? rawPostalAddress.trim()
      : undefined;

  const dashboardUrl = env.NEXT_PUBLIC_SITE_URL;

  return { appName, supportEmail, dashboardUrl, logoUrl, postalAddress };
});
