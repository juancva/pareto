/**
 * Brand SSoT for Deno Edge Functions — mirror of apps/web/lib/email/get-brand.ts.
 *
 * ADR-0080: Two-adapters policy. This Deno adapter and the Node adapter
 * (apps/web/lib/email/get-brand.ts) MUST keep the same return shape and
 * fallback semantics. Any change here must land in both files.
 */
import { createServiceClient } from "./supabase-client.ts";

/**
 * Object path of the brand logo inside the public `app-assets` Storage bucket.
 * The PNG is seeded reproducibly via `objects_path` in supabase/config.toml
 * (supabase/storage/app-assets/branding/email-logo.png). ADR-0130.
 */
const EMAIL_LOGO_PATH = "app-assets/branding/email-logo.png";

/**
 * Builds the absolute, public URL of the email logo from the Supabase base URL.
 *
 * Email clients fetch the <img src> directly, so the logo must live on a public,
 * frontend-independent URL — Storage always exposes one, even with no frontend
 * deployed. Deriving it from SUPABASE_URL makes it auto-correct per environment
 * (local 127.0.0.1, remote <ref>.supabase.co) with zero manual config.
 *
 * ADR-0080: identical logic in apps/web/lib/email/get-brand.ts.
 *   empty/whitespace/absent base URL → undefined (template wordmark fallback; never <Img src="">)
 *   present base URL → `${base}/storage/v1/object/public/app-assets/branding/email-logo.png`
 *
 * Local-dev caveat: inside Supabase local the Edge Function sees SUPABASE_URL as the
 * internal Docker gateway (http://kong:8000), which no email client on the host can
 * resolve, so the logo would break in the Mailpit preview. Rewrite that one internal
 * host to the host-mapped address (127.0.0.1:54321, the default local API port) so
 * local previews load the logo. Remote URLs (https://<ref>.supabase.co) are untouched.
 * 54321 is the slot-0 [api].port from supabase/config.toml; a fork that changes that
 * port must update this rewrite (impact: the local Mailpit preview logo only).
 */
export function buildEmailLogoUrl(supabaseUrl: string | null | undefined): string | undefined {
  if (!supabaseUrl || typeof supabaseUrl !== "string" || supabaseUrl.trim() === "") {
    return undefined;
  }
  const base = supabaseUrl.trim().replace(/\/$/, "").replace("//kong:8000", "//127.0.0.1:54321");
  return `${base}/storage/v1/object/public/${EMAIL_LOGO_PATH}`;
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
   * Hosted brand logo URL for emails. Returns `undefined` (not "") when the Supabase
   * base URL is absent/empty so that EmailLayout does not render a broken <Img src="">.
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
 * logoUrl is a CONSTANT derived from SUPABASE_URL (the email logo is a fixed brand
 * asset in Storage, NOT a runtime setting — ADR-0130); it returns undefined when
 * SUPABASE_URL is absent so EmailLayout falls back to the wordmark. postalAddress
 * returns undefined (not "") when its row is absent/empty/whitespace.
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

  // logoUrl: a CONSTANT derived from SUPABASE_URL (the Storage base of THIS instance),
  // so it auto-resolves to a public URL the recipient can reach in every environment.
  // ADR-0080: identical derivation lives in apps/web/lib/email/get-brand.ts.
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const logoUrl = buildEmailLogoUrl(supabaseUrl);

  // Guard against the one combination that silently breaks: sending a REAL email
  // (not captured locally by Mailpit) while the logo points at a local Storage
  // instance no external recipient can reach. Warn, never block.
  const capturingLocally = Deno.env.get("LOCAL_EMAIL_CAPTURE") === "true";
  if (!capturingLocally && /localhost|127\.0\.0\.1/.test(supabaseUrl)) {
    console.warn(
      `[brand] Sending a real email with a logo on local Storage (${supabaseUrl}). ` +
        "External recipients will see a broken logo. Use a remote SUPABASE_URL for " +
        "real sends, or set LOCAL_EMAIL_CAPTURE=true to route to Mailpit.",
    );
  }

  const rawPostalAddress = postalAddressRow?.value as string | null | undefined;
  const postalAddress =
    rawPostalAddress && typeof rawPostalAddress === "string" && rawPostalAddress.trim() !== ""
      ? rawPostalAddress.trim()
      : undefined;

  // Email links (button, dashboard) point at the frontend, not Storage.
  const dashboardUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "";

  return { appName, supportEmail, dashboardUrl, logoUrl, postalAddress };
}
