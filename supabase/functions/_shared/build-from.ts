import { brand } from "./brand.ts";

function extractAddress(fromEnv: string): string {
  const bracketed = fromEnv.match(/<([^>]+)>/)?.[1];
  return (bracketed ?? fromEnv).trim();
}

function displayName(appName: string): string {
  if (!/[()<>[\]:;@\\,."]/.test(appName)) return appName;
  return `"${appName.replace(/["\\]/g, "\\$&")}"`;
}

export function requireSenderAddress(): string {
  const address = extractAddress(Deno.env.get("RESEND_FROM_EMAIL") ?? "");
  if (!address.includes("@")) throw new Error("RESEND_FROM_EMAIL has no usable email address");
  return address;
}

export function buildFrom(): string {
  const address = requireSenderAddress();
  return `${displayName(brand.appName)} <${address}>`;
}
