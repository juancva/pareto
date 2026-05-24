# Edge Function Body Size Cap (Pre-Parse)

MANDATORY policy: every Supabase Edge Function (Deno) MUST enforce a UTF-8 byte size cap on `req.body` BEFORE `req.json()` is called. The cap MUST measure real UTF-8 bytes (`TextEncoder.encode(raw).byteLength`), not `string.length` (which counts UTF-16 code units and undercounts emoji 2-to-1).

This is the codification of slice 3 S3-EC01 fix. SSoT helper: `supabase/functions/_shared/body-cap.ts` `readWithBodyCap()`.

## Rules

1. **Cap before parse**: read body via `req.text()` then check byte length. Calling `req.json()` directly parses the entire payload into memory; an authenticated caller with 20 req/min budget can OOM the Deno isolate with a 100 MB JSON payload.
2. **UTF-8 byte measurement**: `TextEncoder.encode(raw).byteLength`. NEVER `raw.length` (UTF-16 trap).
3. **Cap size**: 32 KB default for short-payload endpoints (UUIDs, file metadata, single-record mutations). 64 KB for conversation history / multi-record payloads. NEVER above 256 KB without ADR documenting the size.
4. **Use the shared helper**: import `readWithBodyCap` from `_shared/body-cap.ts` rather than inline. Returns `{ ok: true, raw } | { ok: false, reason: "too_large", byteLength, cap }`.
5. **HTTP 413 response** on cap exceeded: `{ data: null, error: "payload_too_large" }`.

## Why this exists

Slice 3 edge-cases review (S3-EC01) found 3 storage EFs (`storage-create-upload-url`, `storage-confirm-file`, `storage-delete-file`) called `req.json()` directly with no cap. `send-email` already had the pattern inline. DRY-at-3 triggered extraction to `_shared/body-cap.ts`.

Without this cap, an authenticated caller with the 20 req/min storage budget could submit 20 × 100 MB = 2 GB/min payloads. Deno isolate OOMs silently in production.

## Code pattern (reference)

```ts
import { readWithBodyCap } from "../_shared/body-cap.ts";
import { envelopeError } from "../_shared/envelope.ts";

const cap = await readWithBodyCap(req, 32_000);
if (!cap.ok) {
  return envelopeError("payload_too_large", "Request payload too large", 413, { origin });
}

let body: { /* expected shape */ };
try {
  body = JSON.parse(cap.raw);
} catch {
  return envelopeError("invalid_body", "Invalid JSON body", 400, { origin });
}
```

## Cap size guidance

| Endpoint pattern | Recommended cap |
|---|---|
| UUIDs + booleans + short strings | 8 KB |
| File metadata (`bucket`, `fileName`, `mimeType`, `fileSize`) | 32 KB |
| Email content with subject + body | 64 KB |
| AI chat conversation history | 64 KB |
| Push notification batch (`user_ids[]`, `data`) | 128 KB |
| Bulk operations (CSV imports, log batches) | ADR required |

## Skip when

- NEVER. Every Edge Function with `req.json()` MUST have a cap.
- Exception: function rejects with 400 before reading body (e.g., signature verification of webhooks where raw body is needed before parse — webhook flow has its own size limits at the platform layer).

## Verification

Unit test: send 100 KB payload → expect 413. Send 1 KB payload → expect 200.

```ts
Deno.test("storage-create-upload-url rejects oversized body", async () => {
  const huge = JSON.stringify({ bucket: "files", fileName: "x".repeat(100_000) });
  const res = await fetch("http://localhost:54321/functions/v1/storage-create-upload-url", {
    method: "POST", body: huge, headers: { Authorization: `Bearer ${jwt}` },
  });
  assertEquals(res.status, 413);
});
```

## Related

- `agent-os/standards/supabase/edge-function-design.md` (general EF patterns)
- `agent-os/standards/supabase/response-envelope.md` (error envelope shape)
- `supabase/functions/_shared/body-cap.ts` (SSoT helper)
- ADR-0080 (two-adapters drift — Node sibling in `apps/web/lib/security/rate-limit.ts`)
