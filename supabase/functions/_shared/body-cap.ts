export type BodyCapResult =
  { ok: true; raw: string } | { ok: false; reason: "too_large"; byteLength: number; cap: number };

export async function readWithBodyCap(req: Request, maxBytes: number): Promise<BodyCapResult> {
  const tooLarge = (byteLength: number): BodyCapResult => ({
    ok: false,
    reason: "too_large",
    byteLength,
    cap: maxBytes,
  });

  const declaredBytes = Number(req.headers.get("content-length"));
  if (declaredBytes > maxBytes) {
    await req.body?.cancel();
    return tooLarge(declaredBytes);
  }

  const decoder = new TextDecoder();
  let raw = "";
  let byteLength = 0;
  for await (const chunk of req.body ?? []) {
    byteLength += chunk.byteLength;
    if (byteLength > maxBytes) return tooLarge(byteLength);
    raw += decoder.decode(chunk, { stream: true });
  }
  return { ok: true, raw: raw + decoder.decode() };
}
