import { describe, expect, it } from "vitest";

import * as pkg from "./constants";
import * as deno from "../../../../supabase/functions/_shared/storage-constants";

function sorted(values: Iterable<string>): string[] {
  return [...values].sort();
}

describe("storage constants parity (Node and Deno copies stay equal)", () => {
  it("ALLOWED_ENTITY_TYPES matches", () => {
    expect(sorted(deno.ALLOWED_ENTITY_TYPES)).toEqual(sorted(pkg.ALLOWED_ENTITY_TYPES));
  });

  it("ALLOWED_UPLOAD_BUCKETS matches", () => {
    expect(sorted(deno.ALLOWED_UPLOAD_BUCKETS)).toEqual(sorted(pkg.ALLOWED_UPLOAD_BUCKETS));
  });

  it("avatars bucket stays OUT of ALLOWED_UPLOAD_BUCKETS (documented bypass)", () => {
    expect(pkg.ALLOWED_UPLOAD_BUCKETS.has(pkg.AVATARS_BUCKET)).toBe(false);
    expect(deno.ALLOWED_UPLOAD_BUCKETS.has("avatars")).toBe(false);
  });

  it("MIME allowlist content matches (FILE_UPLOAD_MIME_TYPES vs Deno ALLOWED_MIME_TYPES)", () => {
    expect(sorted(deno.ALLOWED_MIME_TYPES)).toEqual(sorted(pkg.FILE_UPLOAD_MIME_TYPES));
  });

  it("MIME_EXTENSIONS matches", () => {
    expect(deno.MIME_EXTENSIONS).toEqual(pkg.MIME_EXTENSIONS);
  });

  it("MIME_EXTENSIONS covers exactly the MIME allowlist (no orphan or missing keys)", () => {
    const allowlist = sorted(pkg.FILE_UPLOAD_MIME_TYPES);
    expect(sorted(Object.keys(pkg.MIME_EXTENSIONS))).toEqual(allowlist);
  });

  it("FILE_UPLOAD_MAX_SIZE_BYTES matches", () => {
    expect(deno.FILE_UPLOAD_MAX_SIZE_BYTES).toBe(pkg.FILE_UPLOAD_MAX_SIZE_BYTES);
  });

  it("upload timeout bounds match", () => {
    expect(deno.UPLOAD_TIMEOUT_MIN_MS).toBe(pkg.UPLOAD_TIMEOUT_MIN_MS);
    expect(deno.UPLOAD_TIMEOUT_MAX_MS).toBe(pkg.UPLOAD_TIMEOUT_MAX_MS);
  });
});
