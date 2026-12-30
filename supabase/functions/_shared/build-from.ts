function extractAddress(fromEnv: string): string {
  const bracketed = fromEnv.match(/<([^>]+)>/)?.[1];
  return (bracketed ?? fromEnv).trim();
}

function displayName(appName: string): string {
  if (!/[()<>[\]:;@\\,."]/.test(appName)) return appName;
  return `"${appName.replace(/["\\]/g, "\\$&")}"`;
}

export function buildFrom(appName: string, fromEnv: string): string {
  const address = extractAddress(fromEnv ?? "");
  if (!address || !address.includes("@")) {
    throw new Error("buildFrom: RESEND_FROM_EMAIL has no usable email address");
  }
  return `${displayName(appName)} <${address}>`;
}
