import { describe, it, expect, vi, beforeEach } from "vitest";
import { toAppError, handleError } from "../src/errors";
import type { PostgrestError } from "@supabase/supabase-js";

const CONCURRENCY_MESSAGE = "This record was changed by someone else. Reload and try again.";

function makePgError(code: string): PostgrestError {
  return {
    code,
    message: "could not serialize access",
    details: "",
    hint: "",
    name: "PostgrestError",
  } as PostgrestError;
}

describe("40001 concurrent-modification mapping (EC1)", () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

  beforeEach(() => consoleError.mockClear());

  it("toAppError maps 40001 to the reload-and-retry message", () => {
    const err = toAppError(makePgError("40001"));
    expect(err.message).toBe(CONCURRENCY_MESSAGE);
  });

  it("treats 40001 as an expected code (no observability noise)", () => {
    toAppError(makePgError("40001"));
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("handleError preserves the 40001 message through the allowlist", () => {
    const mapped = toAppError(makePgError("40001"));
    expect(handleError(mapped)).toBe(CONCURRENCY_MESSAGE);
  });
});
