import { describe, it, expect, vi, beforeEach } from "vitest";
import { handleError, FALLBACK_MESSAGE } from "../src/errors";

function makeZodError(message: string): Error & { name: "ZodError"; issues: unknown[] } {
  const err = new Error(message) as Error & { name: "ZodError"; issues: unknown[] };
  err.name = "ZodError";
  err.issues = [{ code: "invalid_type", message }];
  return err;
}

describe("handleError — Zod sanitization (validation details never reach the user)", () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

  beforeEach(() => consoleError.mockClear());

  it("does not echo <script> tags embedded in Zod error messages", () => {
    const zodErr = makeZodError('Expected string, received "<script>alert(1)</script>"');
    const result = handleError(zodErr);

    expect(result).not.toContain("<script>");
    expect(result).toBe("Invalid input. Please check your entries.");
  });

  it("does not echo JSON-shaped raw input in Zod error messages", () => {
    const payload = JSON.stringify({ token: "sk_live_AAABBBCCC", email: "victim@example.com" });
    const zodErr = makeZodError(`Expected string, received ${payload}`);
    const result = handleError(zodErr);

    expect(result).not.toContain("sk_live_");
    expect(result).not.toContain("victim@example.com");
    expect(result).toBe("Invalid input. Please check your entries.");
  });

  it("passes the full ZodError to the error reporter for observability", () => {
    const zodErr = makeZodError("Expected string, received 123");
    handleError(zodErr);

    expect(consoleError).toHaveBeenCalledOnce();
    expect(consoleError.mock.calls[0][2]).toMatchObject({ type: "ZodError" });
    expect(consoleError.mock.calls[0][1]).toBe(zodErr);
  });

  it("regression: PGRST116 allowlist message is unchanged after Zod guard", () => {
    const supabaseErr = new Error("The requested record was not found.");
    const result = handleError(supabaseErr);

    expect(result).toBe("The requested record was not found.");
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("regression: non-Zod, non-allowlisted errors return FALLBACK_MESSAGE", () => {
    const unknownErr = new Error("column 'users.password_hash' does not exist");
    const result = handleError(unknownErr);

    expect(result).toBe(FALLBACK_MESSAGE);
    expect(consoleError).toHaveBeenCalledOnce();
  });

  it("sanitizes a ZodError-shaped plain object (name + issues, no Error prototype)", () => {
    const zodLike = {
      name: "ZodError",
      issues: [{ code: "invalid_type" }],
      message: "raw input here",
    };
    const result = handleError(zodLike);

    expect(result).toBe("Invalid input. Please check your entries.");
    expect(consoleError).toHaveBeenCalledOnce();
    expect(consoleError.mock.calls[0][2]).toMatchObject({ type: "ZodError" });
  });

  it("does not treat an object with wrong name as ZodError", () => {
    const notZod = new Error("Something went wrong. Please try again.") as Error & {
      name: string;
      issues: unknown[];
    };
    notZod.name = "ValidationError";
    notZod.issues = [{ code: "invalid_type" }];

    const result = handleError(notZod);
    expect(result).toBe(FALLBACK_MESSAGE);
    expect(consoleError).not.toHaveBeenCalled();
  });
});
