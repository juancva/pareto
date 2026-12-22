function extractAddress(fromEnv: string): string {
  const match = fromEnv.match(/<([^>]+)>/);
  if (match) {
    return match[1].trim();
  }
  return fromEnv.trim();
}

export function buildFrom(appName: string, fromEnv: string): string {
  const address = extractAddress(fromEnv ?? "");
  if (!address || !address.includes("@")) {
    throw new Error("buildFrom: RESEND_FROM_EMAIL has no usable email address");
  }
  const name = appName && appName.trim() !== "" ? appName.trim() : "App";
  return `${name} <${address}>`;
}
