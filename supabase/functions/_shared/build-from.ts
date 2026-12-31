import { brand } from "./brand.ts";

function extractAddress(fromEnv: string): string {
  const bracketed = fromEnv.match(/<([^>]+)>/)?.[1];
  return (bracketed ?? fromEnv).trim();
}

function displayName(appName: string): string {
  if (!/[()<>[\]:;@\\,."]/.test(appName)) return appName;
  return `"${appName.replace(/["\\]/g, "\\$&")}"`;
}

export function buildFrom(): string {
  const address = extractAddress(Deno.env.get("RESEND_FROM_EMAIL") ?? "");
  if (!address || !address.includes("@")) {
    throw new Error("buildFrom: RESEND_FROM_EMAIL has no usable email address");
  }
  return `${displayName(brand.appName)} <${address}>`;
}
