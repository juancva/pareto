/**
 * Tests for the 40001 (serialization_failure / concurrent update) mapping
 * (audit-cert EC1). The optimistic-concurrency code must map to a clear,
 * user-facing "reload and retry" message and survive the handleError allowlist
 * (not be replaced with the generic FALLBACK), so a future RPC raising 40001
 * does not surface a raw error or a silent lost update.
 *
 * @priority P1
 * @type Unit
 * @critical-path No
 * @runtime ~5ms
 * @dependencies packages/db/src/errors.ts
 */

import { describe, it, expect, beforeEach } from "vitest";
import { toAppError, handleError, setErrorReporter } from "../src/errors";
import type { PostgrestError } from "@supabase/supabase-js";

const CONCURRENCY_MESSAGE = "This record was changed by someone else. Reload and try again.";

function makePgError(code: string): PostgrestError {
  return { code, message: "could not serialize access", details: "", hint: "", name: "PostgrestError" } as PostgrestError;
}

describe("40001 concurrent-modification mapping (EC1)", () => {
  let reported: unknown[];

  beforeEach(() => {
    reported = [];
    setErrorReporter((error) => reported.push(error));
  });

  it("toAppError maps 40001 to the reload-and-retry message", () => {
    const err = toAppError(makePgError("40001"));
    expect(err.message).toBe(CONCURRENCY_MESSAGE);
  });

  it("treats 40001 as an expected code (no observability noise)", () => {
    toAppError(makePgError("40001"));
    expect(reported).toHaveLength(0);
  });

  it("handleError preserves the 40001 message through the allowlist", () => {
    const mapped = toAppError(makePgError("40001"));
    expect(handleError(mapped)).toBe(CONCURRENCY_MESSAGE);
  });
});
