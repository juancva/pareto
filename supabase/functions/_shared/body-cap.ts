// _shared body-cap: byte-accurate request body size guard for Deno Edge Functions.
//
// Why this exists: `req.json()` parses the entire payload into memory before
// any limit check. An authenticated caller with 20 req/min/op budget can OOM
// the Deno isolate with a 100 MB JSON payload. Reading body as text first,
// measuring real UTF-8 bytes (NOT string.length, which counts UTF-16 code units
// and undercounts emoji 2-to-1), and rejecting before parse closes the gap.
//
// Standard: `.claude/skills/project-standards/reference/backend-layers.md` (Body cap
// before parse). Sister adapter: `apps/web/lib/security/rate-limit.ts` reads
// body via `req.text()` for the same reason on the Node side.

const ENCODER = new TextEncoder();

export type BodyCapResult =
  | { ok: true; raw: string }
  | { ok: false; reason: "too_large"; byteLength: number; cap: number };

/**
 * Read the request body as text and verify its UTF-8 byte length does not
 * exceed `maxBytes`. Caller is responsible for the JSON.parse step (so the
 * raw string can be reused for parse + audit log).
 *
 * Returns `{ ok: true, raw }` on success, `{ ok: false, reason: 'too_large' }`
 * with the actual byteLength + cap when the cap is exceeded.
 *
 * @example
 *   const cap = await readWithBodyCap(req, 32_000);
 *   if (!cap.ok) return envelopeError("VAL_005", "Payload too large", 413, { origin });
 *   const body = JSON.parse(cap.raw);
 */
export async function readWithBodyCap(
  req: Request,
  maxBytes: number,
): Promise<BodyCapResult> {
  const raw = await req.text();
  const byteLength = ENCODER.encode(raw).byteLength;
  if (byteLength > maxBytes) {
    return { ok: false, reason: "too_large", byteLength, cap: maxBytes };
  }
  return { ok: true, raw };
}
