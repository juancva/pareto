/**
 * Unit tests for lib/supabase/errors.ts
 * P1 — error mapping sits on every user-facing error path.
 *
 * toAppError maps PostgrestError codes to user-friendly messages.
 * toAuthError maps AuthError codes via AUTH_ERROR_MESSAGES.
 * handleAuthError handles unknown errors from catch blocks.
 * Unexpected errors are forwarded to reportError (observability).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { PostgrestError, AuthError } from "@supabase/supabase-js";

// errors.ts (now in @repo/db) uses console.error as a portable fallback instead of posthog
const mockConsoleError = vi.spyOn(console, "error").mockImplementation(() => {});

const { mockIsAuthError } = vi.hoisted(() => ({
  mockIsAuthError: vi.fn(),
}));

// isAuthError is imported from @supabase/supabase-js inside errors.ts — mock at module level
vi.mock("@supabase/supabase-js", async (importOriginal) => {
  const original = await importOriginal<typeof import("@supabase/supabase-js")>();
  return {
    ...original,
    isAuthError: mockIsAuthError,
  };
});

import { toAppError, toAuthError, handleAuthError, FALLBACK_MESSAGE } from "@repo/db/errors";

function makePostgrestError(code: string): PostgrestError {
  return {
    code,
    message: "db error",
    details: "detail text",
    hint: "",
    name: "PostgrestError",
    toJSON() {
      return {
        name: "PostgrestError",
        code: this.code,
        message: this.message,
        details: this.details,
        hint: this.hint,
      };
    },
  };
}

function makeAuthError(code: string, status = 400): AuthError {
  const err = new Error("auth error") as AuthError;
  err.code = code;
  err.status = status;
  return err;
}

// ─── FALLBACK_MESSAGE ──────────────────────────────────────────────────────

describe("FALLBACK_MESSAGE", () => {
  it("is a non-empty user-friendly string", () => {
    expect(typeof FALLBACK_MESSAGE).toBe("string");
    expect(FALLBACK_MESSAGE.length).toBeGreaterThan(0);
  });
});

// ─── toAppError ─────────────────────────────────────────────────────────────

describe("toAppError", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["23505", "This record already exists."],
    ["23503", "A related record was not found."],
    ["42501", "You don't have permission to perform this action."],
    ["42883", "This operation is not available. Please try again later."],
    ["22023", "Invalid input. Please check your data and try again."],
    ["40001", "This record was changed by someone else. Reload and try again."],
    ["28000", "Your session has expired. Please log in again."],
    ["P0002", "The requested record was not found."],
    ["PGRST116", "The requested record was not found."],
    ["PGRST301", "Connection to the database timed out. Please try again."],
  ])("maps known code %s to expected message", (code, expectedMessage) => {
    const result = toAppError(makePostgrestError(code));
    expect(result).toBeInstanceOf(Error);
    expect(result.message).toBe(expectedMessage);
  });

  it("returns FALLBACK_MESSAGE for an unknown code", () => {
    const result = toAppError(makePostgrestError("99999"));
    expect(result.message).toBe(FALLBACK_MESSAGE);
  });

  it.each(["23505", "99999"])("keeps the original error as cause (code %s)", (code) => {
    const original = makePostgrestError(code);
    const result = toAppError(original);
    expect(result.cause).toBe(original);
    expect(result.message).not.toContain(original.message);
  });

  it("does NOT call console.error for known error codes", () => {
    mockConsoleError.mockClear();
    toAppError(makePostgrestError("23505"));
    expect(mockConsoleError).not.toHaveBeenCalled();
  });

  it("calls console.error with error and context for unknown codes", () => {
    mockConsoleError.mockClear();
    toAppError(makePostgrestError("UNKNOWN_CODE"));
    expect(mockConsoleError).toHaveBeenCalledWith(
      expect.stringContaining("[pareto/db]"),
      expect.objectContaining({ code: "UNKNOWN_CODE" }),
      expect.objectContaining({ code: "UNKNOWN_CODE", details: "detail text" }),
    );
  });
});

// ─── toAuthError ─────────────────────────────────────────────────────────────

describe("toAuthError", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["invalid_credentials", "Invalid email or password."],
    ["email_not_confirmed", "Please confirm your email before logging in."],
    ["user_not_found", "Invalid email or password."],
    ["email_exists", "An account with this email already exists."],
    ["user_already_exists", "An account with this email already exists."],
    // SSoT for password policy lives in @repo/validators (validate-password.ts /
    // PASSWORD_RULES). The mapping in packages/db/src/errors.ts cites the same
    // standard and was hardened from the legacy 6-character policy at iter-7.
    [
      "weak_password",
      "Password must be at least 8 characters and include uppercase, lowercase, and a number.",
    ],
    ["over_request_rate_limit", "Too many attempts. Please wait a moment and try again."],
    [
      "over_email_send_rate_limit",
      "We just sent you an email. Please wait about a minute before requesting another.",
    ],
    ["same_password", "New password must be different from your current password."],
    ["otp_expired", "The link has expired. Please request a new one."],
    ["session_not_found", "Your session has expired. Please request a new reset link."],
    ["flow_state_not_found", "Your reset link has expired. Please request a new one."],
    ["flow_state_expired", "Your reset link has expired. Please request a new one."],
  ])("maps known auth code '%s' to expected message", (code, expectedMessage) => {
    const result = toAuthError(makeAuthError(code));
    expect(result).toBeInstanceOf(Error);
    expect(result.message).toBe(expectedMessage);
  });

  it("returns FALLBACK_MESSAGE for an unknown auth code", () => {
    const result = toAuthError(makeAuthError("some_new_code"));
    expect(result.message).toBe(FALLBACK_MESSAGE);
  });

  it.each(["invalid_credentials", "some_new_code"])(
    "keeps the original error as cause (code %s)",
    (code) => {
      const original = makeAuthError(code);
      const result = toAuthError(original);
      expect(result.cause).toBe(original);
      expect(result.message).not.toContain(original.message);
    },
  );

  it("does NOT call console.error for known auth codes", () => {
    mockConsoleError.mockClear();
    toAuthError(makeAuthError("invalid_credentials"));
    expect(mockConsoleError).not.toHaveBeenCalled();
  });

  it("calls console.error with error and context for unknown auth codes", () => {
    mockConsoleError.mockClear();
    toAuthError(makeAuthError("mystery_code", 422));
    expect(mockConsoleError).toHaveBeenCalledWith(
      expect.stringContaining("[pareto/db]"),
      expect.any(Error),
      expect.objectContaining({ code: "mystery_code", status: 422 }),
    );
  });

  it("handles undefined code by treating it as empty string (falls through to FALLBACK_MESSAGE)", () => {
    const err = makeAuthError("");
    const result = toAuthError(err);
    // Empty code is not in the map — returns fallback
    expect(result.message).toBe(FALLBACK_MESSAGE);
  });
});

// ─── handleAuthError ──────────────────────────────────────────────────────────

describe("handleAuthError", () => {
  beforeEach(() => vi.clearAllMocks());

  it("delegates to toAuthError and returns mapped message when err is an AuthError", () => {
    const authErr = makeAuthError("invalid_credentials");
    mockIsAuthError.mockReturnValue(true);

    const message = handleAuthError(authErr);

    expect(message).toBe("Invalid email or password.");
    // reportError should NOT be called for known auth codes handled by toAuthError
  });

  it("returns FALLBACK_MESSAGE and calls console.error for a plain Error", () => {
    mockConsoleError.mockClear();
    mockIsAuthError.mockReturnValue(false);
    const plainErr = new Error("Network failure");

    const message = handleAuthError(plainErr);

    expect(message).toBe(FALLBACK_MESSAGE);
    expect(mockConsoleError).toHaveBeenCalledWith(
      expect.stringContaining("[pareto/db]"),
      plainErr,
      undefined,
    );
  });

  it("returns FALLBACK_MESSAGE and calls console.error with wrapped Error for non-Error thrown value", () => {
    mockConsoleError.mockClear();
    mockIsAuthError.mockReturnValue(false);

    const message = handleAuthError("string error");

    expect(message).toBe(FALLBACK_MESSAGE);
    expect(mockConsoleError).toHaveBeenCalledWith(
      expect.stringContaining("[pareto/db]"),
      expect.any(Error),
      undefined,
    );
  });

  it("returns FALLBACK_MESSAGE for null", () => {
    mockIsAuthError.mockReturnValue(false);
    const message = handleAuthError(null);
    expect(message).toBe(FALLBACK_MESSAGE);
  });
});
