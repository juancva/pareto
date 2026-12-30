import { type Brand, brand } from "./brand.ts";
import { withoutLinks } from "./without-links.ts";

export type EmailBrand = Omit<Brand, "emailLogoPath"> & { logoUrl?: string };

export function emailBrand(): EmailBrand {
  const { appName, supportEmail, postalAddress, emailLogoPath } = brand;
  const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL");
  return {
    appName: withoutLinks(appName),
    supportEmail,
    postalAddress,
    logoUrl: URL.parse(emailLogoPath, siteUrl)?.href,
  };
}
