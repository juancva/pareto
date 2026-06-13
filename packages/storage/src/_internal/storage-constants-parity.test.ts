/**
 * Storage constants cross-runtime parity (ADR-0080 two-adapters rule).
 *
 * @priority P1 - security-relevant: drift between the client allowlists and the
 *   Edge Function allowlists produces a confused trust boundary (client validates
 *   one set, EF accepts another).
 * @type Unit (pure import + compare; no Supabase, no network)
 * @gate none - runs in the default `pnpm test` / PR gate
 *
 * The mirrored copies (each declares MUST-match in its header, but nothing
 * enforced it until this test):
 *   1. packages/storage/src/_internal/constants.ts        (TS, client + native)
 *   2. supabase/functions/_shared/storage-constants.ts    (Deno, EFs - pure TS,
 *      no Deno-specific imports, so Vitest can import it directly)
 *   3. apps/web/lib/storage/constants.ts                  (TS, web UI copy)
 *   4. SQL is_valid_entity_type (NOT importable here; covered by the
 *      integration half: apps/web/tests/integration/storage/)
 *
 * Naming asymmetry is intentional and preserved: the Deno file calls its MIME
 * allowlist ALLOWED_MIME_TYPES (a Set); both TS files call it
 * FILE_UPLOAD_MIME_TYPES (a readonly array). This test compares CONTENT, not
 * names or container types.
 */

import { describe, expect, it } from "vitest";

import * as pkg from "./constants";
import * as deno from "../../../../supabase/functions/_shared/storage-constants";
import * as web from "../../../../apps/web/lib/storage/constants";

function sorted(values: Iterable<string>): string[] {
  return [...values].sort();
}

describe("storage constants parity (ADR-0080)", () => {
  it("ALLOWED_ENTITY_TYPES matches across pkg / deno / web", () => {
    expect(sorted(deno.ALLOWED_ENTITY_TYPES)).toEqual(sorted(pkg.ALLOWED_ENTITY_TYPES));
    expect(sorted(web.ALLOWED_ENTITY_TYPES)).toEqual(sorted(pkg.ALLOWED_ENTITY_TYPES));
  });

  it("ALLOWED_UPLOAD_BUCKETS matches across pkg / deno / web", () => {
    expect(sorted(deno.ALLOWED_UPLOAD_BUCKETS)).toEqual(sorted(pkg.ALLOWED_UPLOAD_BUCKETS));
    expect(sorted(web.ALLOWED_UPLOAD_BUCKETS)).toEqual(sorted(pkg.ALLOWED_UPLOAD_BUCKETS));
  });

  it("avatars bucket stays OUT of ALLOWED_UPLOAD_BUCKETS (documented bypass)", () => {
    // Profile photos bypass the storage-create-upload-url EF and go through the
    // direct upload path in packages/storage/src/avatar.ts. A future "fix" that
    // adds avatars to the upload-URL allowlist would silently skip that path's
    // per-user folder + 5 MB image contract. Do NOT "correct" this.
    expect(pkg.ALLOWED_UPLOAD_BUCKETS.has(pkg.AVATARS_BUCKET)).toBe(false);
    expect(deno.ALLOWED_UPLOAD_BUCKETS.has("avatars")).toBe(false);
    expect(web.ALLOWED_UPLOAD_BUCKETS.has(web.AVATARS_BUCKET)).toBe(false);
  });

  it("MIME allowlist content matches (FILE_UPLOAD_MIME_TYPES vs Deno ALLOWED_MIME_TYPES)", () => {
    expect(sorted(deno.ALLOWED_MIME_TYPES)).toEqual(sorted(pkg.FILE_UPLOAD_MIME_TYPES));
    expect(sorted(web.FILE_UPLOAD_MIME_TYPES)).toEqual(sorted(pkg.FILE_UPLOAD_MIME_TYPES));
  });

  it("MIME_EXTENSIONS matches across pkg / deno / web", () => {
    expect(deno.MIME_EXTENSIONS).toEqual(pkg.MIME_EXTENSIONS);
    expect(web.MIME_EXTENSIONS).toEqual(pkg.MIME_EXTENSIONS);
  });

  it("MIME maps cover exactly the MIME allowlist (no orphan or missing keys)", () => {
    const allowlist = sorted(pkg.FILE_UPLOAD_MIME_TYPES);
    expect(sorted(Object.keys(pkg.MIME_EXTENSIONS))).toEqual(allowlist);
    expect(sorted(Object.keys(pkg.MIME_LABELS))).toEqual(allowlist);
  });

  it("FILE_UPLOAD_MAX_SIZE_BYTES matches across pkg / deno / web", () => {
    expect(deno.FILE_UPLOAD_MAX_SIZE_BYTES).toBe(pkg.FILE_UPLOAD_MAX_SIZE_BYTES);
    expect(web.FILE_UPLOAD_MAX_SIZE_BYTES).toBe(pkg.FILE_UPLOAD_MAX_SIZE_BYTES);
  });

  it("upload timeout bounds match (pkg vs deno; web copy has none)", () => {
    expect(deno.UPLOAD_TIMEOUT_MIN_MS).toBe(pkg.UPLOAD_TIMEOUT_MIN_MS);
    expect(deno.UPLOAD_TIMEOUT_MAX_MS).toBe(pkg.UPLOAD_TIMEOUT_MAX_MS);
  });

  it("bucket names and signed-url expiry match (pkg vs web; deno inlines bucket strings)", () => {
    expect(web.AVATARS_BUCKET).toBe(pkg.AVATARS_BUCKET);
    expect(web.FILES_BUCKET).toBe(pkg.FILES_BUCKET);
    expect(web.TEMP_BUCKET).toBe(pkg.TEMP_BUCKET);
    expect(web.SIGNED_URL_EXPIRY_SECONDS).toBe(pkg.SIGNED_URL_EXPIRY_SECONDS);
    expect(web.MIME_LABELS).toEqual(pkg.MIME_LABELS);
  });
});
