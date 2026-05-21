/**
 * Zod parse-error sanitization tests for handleError.
 *
 * @priority P0 - security-critical: prevents user input reflection in UI toasts
 * @type Unit
 * @critical-path Yes - ADR-0093 amendment: Zod parse errors must never echo raw input
 * @runtime ~5ms
 * @dependencies packages/db/src/errors.ts
 */

import { describe, it, expect, beforeEach } from "vitest";
import { handleError, FALLBACK_MESSAGE, setErrorReporter } from "../src/errors";

// ---------------------------------------------------------------------------
// Helpers: build a minimal ZodError-shaped object without importing zod
// ---------------------------------------------------------------------------

function makeZodError(message: string): Error & { name: "ZodError"; issues: unknown[] } {
  const err = new Error(message) as Error & { name: "ZodError"; issues: unknown[] };
  err.name = "ZodError";
  err.issues = [{ code: "invalid_type", message }];
  return err;
}

// ---------------------------------------------------------------------------
// Test Suite
// ---------------------------------------------------------------------------

describe("handleError — Zod sanitization (ADR-0093 amendment)", () => {
  let reportedErrors: Array<{ error: unknown; context?: Record<string, unknown> }>;

  beforeEach(() => {
    reportedErrors = [];
    setErrorReporter((error, context) => {
      reportedErrors.push({ error, context });
    });
  });

  // 1. XSS payload in Zod message must not reach the UI
  it("does not echo <script> tags embedded in Zod error messages", () => {
    const zodErr = makeZodError('Expected string, received "<script>alert(1)</script>"');
    const result = handleError(zodErr);

    expect(result).not.toContain("<script>");
    expect(result).toBe("Invalid input. Please check your entries.");
  });

  // 2. JSON-shaped raw input must not reach the UI
  it("does not echo JSON-shaped raw input in Zod error messages", () => {
    const payload = JSON.stringify({ token: "sk_live_AAABBBCCC", email: "victim@example.com" });
    const zodErr = makeZodError(`Expected string, received ${payload}`);
    const result = handleError(zodErr);

    expect(result).not.toContain("sk_live_");
    expect(result).not.toContain("victim@example.com");
    expect(result).toBe("Invalid input. Please check your entries.");
  });

  // 3. The full ZodError is sent to the reporter (observability preserved)
  it("passes the full ZodError to the error reporter for observability", () => {
    const zodErr = makeZodError("Expected string, received 123");
    handleError(zodErr);

    expect(reportedErrors).toHaveLength(1);
    expect(reportedErrors[0].context).toMatchObject({ type: "ZodError" });
    // The raw error (not the sanitized message) reaches the reporter
    expect(reportedErrors[0].error).toBe(zodErr);
  });

  // 4. Regression: Supabase PGRST116 still routes through the allowlist
  it("regression: PGRST116 allowlist message is unchanged after Zod guard", () => {
    const supabaseErr = new Error("The requested record was not found.");
    const result = handleError(supabaseErr);

    expect(result).toBe("The requested record was not found.");
    // No reporter call for expected, allowlist-mapped errors
    expect(reportedErrors).toHaveLength(0);
  });

  // 5. Regression: arbitrary unknown errors still fall back to FALLBACK_MESSAGE
  it("regression: non-Zod, non-allowlisted errors return FALLBACK_MESSAGE", () => {
    const unknownErr = new Error("column 'users.password_hash' does not exist");
    const result = handleError(unknownErr);

    expect(result).toBe(FALLBACK_MESSAGE);
    expect(reportedErrors).toHaveLength(1);
  });

  // 6. Edge: plain object with ZodError shape (not Error instance) is sanitized
  it("sanitizes a ZodError-shaped plain object (name + issues, no Error prototype)", () => {
    const zodLike = { name: "ZodError", issues: [{ code: "invalid_type" }], message: "raw input here" };
    const result = handleError(zodLike);

    expect(result).toBe("Invalid input. Please check your entries.");
    expect(reportedErrors).toHaveLength(1);
    expect(reportedErrors[0].context).toMatchObject({ type: "ZodError" });
  });

  // 7. Edge: object with issues but wrong name is NOT treated as ZodError
  it("does not treat an object with wrong name as ZodError", () => {
    const notZod = new Error("Something went wrong. Please try again.") as Error & {
      name: string;
      issues: unknown[];
    };
    notZod.name = "ValidationError";
    notZod.issues = [{ code: "invalid_type" }];

    // "Something went wrong. Please try again." IS in the allowlist (FALLBACK_MESSAGE)
    const result = handleError(notZod);
    expect(result).toBe(FALLBACK_MESSAGE);
    // No reporter call because the message is in the allowlist
    expect(reportedErrors).toHaveLength(0);
  });
});
