/**
 * Brand SSoT for Deno Edge Functions — mirror of apps/web/lib/email/get-brand.ts.
 *
 * ADR-0080: Two-adapters policy. This Deno adapter and the Node adapter
 * (apps/web/lib/email/get-brand.ts) MUST keep the same return shape and
 * fallback semantics. Any change here must land in both files.
 */
import { createServiceClient } from "./supabase-client.ts";

/**
 * Resolves a raw logo_url setting value to an absolute URL or undefined.
 *
 * Rules (ADR-0080: identical logic in apps/web/lib/email/get-brand.ts):
 *   - empty/whitespace/absent → undefined (template wordmark fallback; never <Img src="">)
 *   - starts with "/" (relative path) → `${siteUrl}${value}` (env-correct per environment)
 *   - absolute ("http://" or "https://") → used as-is (CDN-hosted logos in forks)
 */
export function resolveLogoUrl(raw: string | null | undefined, siteUrl: string): string | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const value = raw.trim();
  if (value === "") return undefined;
  if (value.startsWith("/")) return `${siteUrl.replace(/\/$/, "")}${value}`;
  return value;
}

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
 * No React cache() available in Deno — callers should cache the result
 * per request if needed (e.g., assign to a module-level variable per invocation).
 *
 * logoUrl and postalAddress return undefined (not "") when the row is absent,
 * empty, or whitespace-only. This prevents EmailLayout from rendering a broken
 * <Img src=""> when no logo has been configured.
 */
export async function getBrand(): Promise<Brand> {
  const supabase = createServiceClient();

  const { data, error } = await supabase.rpc("get_public_app_settings");

  if (error) {
    throw new Error(`getBrand: failed to load app_settings: ${error.message}`);
  }

  const rows = data ?? [];

  const appNameRow = rows.find((r: { key: string }) => r.key === "app_name");
  const supportEmailRow = rows.find((r: { key: string }) => r.key === "support_email");
  const logoUrlRow = rows.find((r: { key: string }) => r.key === "logo_url");
  const postalAddressRow = rows.find((r: { key: string }) => r.key === "postal_address");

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
    console.error("[brand:critical] app_name setting is present but empty");
    appName = "App";
  } else {
    appName = rawAppName.trim();
  }

  const rawSupportEmail = supportEmailRow?.value as string | null | undefined;
  const supportEmail =
    rawSupportEmail && typeof rawSupportEmail === "string" && rawSupportEmail.trim() !== ""
      ? rawSupportEmail.trim()
      : "";

  // logoUrl: resolve relative paths to absolute using NEXT_PUBLIC_SITE_URL.
  // ADR-0080: identical resolution logic lives in apps/web/lib/email/get-brand.ts.
  //   empty/whitespace/absent → undefined (template falls back to wordmark; never <Img src="">)
  //   starts with "/" (relative) → ${siteUrl}${value} (env-correct per environment)
  //   absolute ("http://" / "https://") → use as-is (forks may host logo on a CDN)
  const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "";
  const rawLogoUrl = logoUrlRow?.value as string | null | undefined;
  const logoUrl = resolveLogoUrl(rawLogoUrl, siteUrl);

  const rawPostalAddress = postalAddressRow?.value as string | null | undefined;
  const postalAddress =
    rawPostalAddress && typeof rawPostalAddress === "string" && rawPostalAddress.trim() !== ""
      ? rawPostalAddress.trim()
      : undefined;

  const dashboardUrl = siteUrl;

  return { appName, supportEmail, dashboardUrl, logoUrl, postalAddress };
}
