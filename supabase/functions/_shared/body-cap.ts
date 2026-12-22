const ENCODER = new TextEncoder();

export type BodyCapResult =
  { ok: true; raw: string } | { ok: false; reason: "too_large"; byteLength: number; cap: number };

export async function readWithBodyCap(req: Request, maxBytes: number): Promise<BodyCapResult> {
  const raw = await req.text();
  const byteLength = ENCODER.encode(raw).byteLength;
  if (byteLength > maxBytes) {
    return { ok: false, reason: "too_large", byteLength, cap: maxBytes };
  }
  return { ok: true, raw };
}
