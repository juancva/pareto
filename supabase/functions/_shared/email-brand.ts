import { type Brand, brand } from "./brand.ts";
import { EMAIL_FONT } from "./email-styles.ts";
import { withoutLinks } from "./without-links.ts";

export type EmailBrand = Omit<Brand, "emailLogoPath"> & { logoUrl?: string; fontUrl?: string };

function assetUrl(path: string): string | undefined {
  const folder = Deno.env.get("EMAIL_ASSETS_URL") || Deno.env.get("NEXT_PUBLIC_SITE_URL");
  return URL.parse(`${folder?.replace(/\/+$/, "")}${path}`)?.href;
}

export function emailBrand(): EmailBrand {
  const { appName, supportEmail, postalAddress, emailLogoPath } = brand;
  return {
    appName: withoutLinks(appName),
    supportEmail,
    postalAddress,
    logoUrl: assetUrl(emailLogoPath),
    fontUrl: assetUrl(EMAIL_FONT.path),
  };
}
