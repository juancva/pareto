export const nowTs = (): string => String(Math.floor(Date.now() / 1000));

export async function signWebhook(
  secret: string,
  id: string,
  timestamp: string,
  body: string,
): Promise<string> {
  const base64 = secret.slice(secret.indexOf("whsec_") + "whsec_".length);
  const key = await crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signedContent = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, signedContent));
  return "v1," + btoa(String.fromCharCode(...mac));
}
