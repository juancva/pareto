const REPLAY_WINDOW_SECONDS = 300;

const TEXT_ENCODER = new TextEncoder();

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifySvixSignature(params: {
  secret: string;
  svixId: string;
  svixTimestamp: string;
  svixSignatureHeader: string;
  rawBody: string;
}): Promise<boolean> {
  const { secret, svixId, svixTimestamp, svixSignatureHeader, rawBody } = params;

  const base64Secret = secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret;
  let keyBytes: Uint8Array<ArrayBuffer>;
  try {
    keyBytes = base64ToBytes(base64Secret);
  } catch {
    return false;
  }

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const contentBytes = TEXT_ENCODER.encode(signedContent);
  const expectedMac = new Uint8Array(
    await crypto.subtle.sign("HMAC", cryptoKey, contentBytes.buffer as ArrayBuffer),
  );

  const entries = svixSignatureHeader
    .split(" ")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const entry of entries) {
    const commaIdx = entry.indexOf(",");
    if (commaIdx === -1) continue;
    const version = entry.slice(0, commaIdx);
    if (version !== "v1") continue;
    const providedB64 = entry.slice(commaIdx + 1);
    let providedBytes: Uint8Array;
    try {
      providedBytes = base64ToBytes(providedB64);
    } catch {
      continue;
    }
    if (timingSafeEqual(expectedMac, providedBytes)) return true;
  }
  return false;
}

export type SvixCheck =
  { ok: true; svixId: string; sentAtSeconds: number } | { ok: false; message: string };

export async function verifySvixRequest(
  headers: Headers,
  rawBody: string,
  secret: string,
): Promise<SvixCheck> {
  const svixId = headers.get("svix-id");
  const svixTimestamp = headers.get("svix-timestamp");
  const svixSignature = headers.get("svix-signature");
  if (!svixId || !svixTimestamp || !svixSignature) {
    return { ok: false, message: "Missing Svix signature headers" };
  }

  const sentAtSeconds = Number(svixTimestamp);
  if (!Number.isFinite(sentAtSeconds)) {
    return { ok: false, message: "Invalid Svix timestamp" };
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - sentAtSeconds) > REPLAY_WINDOW_SECONDS) {
    return { ok: false, message: "Webhook timestamp outside tolerance" };
  }

  const verified = await verifySvixSignature({
    secret,
    svixId,
    svixTimestamp,
    svixSignatureHeader: svixSignature,
    rawBody,
  });
  if (!verified) {
    return { ok: false, message: "Signature verification failed" };
  }

  return { ok: true, svixId, sentAtSeconds };
}
