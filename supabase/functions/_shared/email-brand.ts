import { type Brand, brand } from "./brand.ts";
import { EMAIL_FONT } from "./email-styles.ts";
import { withoutLinks } from "./without-links.ts";

export type EmailBrand = Omit<Brand, "emailLogoPath"> & { logoUrl?: string; fontUrl?: string };

export function emailBrand(): EmailBrand {
  const { appName, supportEmail, postalAddress, emailLogoPath } = brand;
  const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL");
  return {
    appName: withoutLinks(appName),
    supportEmail,
    postalAddress,
    logoUrl: URL.parse(emailLogoPath, siteUrl)?.href,
    fontUrl: URL.parse(EMAIL_FONT.path, siteUrl)?.href,
  };
}
