import type { EmailTemplate, EmailVariable } from "../catalog.ts";
import { brand } from "../../brand.ts";

export function valuesOf(
  { minutes_until_expiry }: EmailTemplate,
  appUrl: string,
): Record<EmailVariable, string> {
  return {
    app_name: brand.appName,
    app_url: appUrl.replace(/\/+$/, ""),
    expires_in: `${minutes_until_expiry} minutes`,
  };
}
