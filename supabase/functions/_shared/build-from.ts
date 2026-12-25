function extractAddress(fromEnv: string): string {
  const bracketed = fromEnv.match(/<([^>]+)>/)?.[1];
  return (bracketed ?? fromEnv).trim();
}

export function buildFrom(appName: string, fromEnv: string): string {
  const address = extractAddress(fromEnv ?? "");
  if (!address || !address.includes("@")) {
    throw new Error("buildFrom: RESEND_FROM_EMAIL has no usable email address");
  }
  const name = appName && appName.trim() !== "" ? appName.trim() : "App";
  return `${name} <${address}>`;
}
