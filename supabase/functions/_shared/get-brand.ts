import { logger } from "./logger.ts";
import { createServiceClient } from "./supabase-client.ts";

const EMAIL_LOGO_PATH = "app-assets/branding/email-logo.png";

export function buildEmailLogoUrl(supabaseUrl: string | null | undefined): string | undefined {
  if (!supabaseUrl || typeof supabaseUrl !== "string" || supabaseUrl.trim() === "") {
    return undefined;
  }
  const isDockerGateway = supabaseUrl.includes("//kong:8000");
  const base = (isDockerGateway ? Deno.env.get("LOCAL_API_URL") : supabaseUrl)
    ?.trim()
    .replace(/\/$/, "");
  if (!base) return undefined;
  return `${base}/storage/v1/object/public/${EMAIL_LOGO_PATH}`;
}

export type EmailBrand = {
  appName: string;
  supportEmail?: string;
  logoUrl?: string;
  postalAddress?: string;
};

export type Brand = EmailBrand & { dashboardUrl: string };

const DEFAULT_APP_NAME = "App";

type PublicSetting = { key: string; value: unknown };

async function loadPublicSettings(): Promise<PublicSetting[]> {
  const { data, error } = await createServiceClient().rpc("get_public_app_settings");
  if (error) {
    logger.error("brand", "settings could not be read, using the defaults", {
      error: error.message,
    });
  }
  return data ?? [];
}

function textSetting(settings: PublicSetting[], key: string): string {
  const value = settings.find((setting) => setting.key === key)?.value;
  return typeof value === "string" ? value.trim() : "";
}

function warnWhenLogoIsLocalOnly(supabaseUrl: string): void {
  const capturingLocally = Deno.env.get("LOCAL_EMAIL_CAPTURE") === "true";
  if (capturingLocally || !/localhost|127\.0\.0\.1/.test(supabaseUrl)) return;
  logger.warn(
    "brand",
    `Sending a real email with a logo on local Storage (${supabaseUrl}). ` +
      "External recipients will see a broken logo. Use a remote SUPABASE_URL for " +
      "real sends, or set LOCAL_EMAIL_CAPTURE=true to route to Mailpit.",
  );
}

export async function getBrand(): Promise<Brand> {
  const settings = await loadPublicSettings();
  const appName = textSetting(settings, "app_name");
  if (!appName) {
    logger.error("brand", "app_name is missing or empty in Settings, using the default name", {
      defaultName: DEFAULT_APP_NAME,
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  warnWhenLogoIsLocalOnly(supabaseUrl);

  return {
    appName: appName || DEFAULT_APP_NAME,
    supportEmail: textSetting(settings, "support_email") || undefined,
    dashboardUrl: Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "",
    logoUrl: buildEmailLogoUrl(supabaseUrl),
    postalAddress: textSetting(settings, "postal_address") || undefined,
  };
}
