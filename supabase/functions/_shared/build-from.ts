export function buildFrom(appName: string): string {
  const sender = Deno.env.get("RESEND_FROM_EMAIL") ?? "";
  const address = (sender.match(/<([^>]+)>/)?.[1] ?? sender).trim();
  if (!address.includes("@")) {
    throw new Error("buildFrom: RESEND_FROM_EMAIL has no usable email address");
  }
  return `${appName} <${address}>`;
}
