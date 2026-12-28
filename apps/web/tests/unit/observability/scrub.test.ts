// @vitest-environment node

import { describe, it, expect } from "vitest";
import { scrubPII, scrubContext, scrubError } from "@/lib/observability/scrub";

describe("scrubPII", () => {
  it("redacts emails inside strings", () => {
    expect(scrubPII("contact alice@example.test please")).toBe("contact [redacted] please");
  });

  it("redacts JWTs inside strings", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.PMo86dDbTQ8KQYUgFxqMABCDEF12345";
    expect(scrubPII(`token=${jwt}`)).toBe("token=[redacted]");
  });

  it("redacts UUIDs inside strings", () => {
    expect(scrubPII("/admin/users/00000000-0000-4000-8000-000000000000")).toBe(
      "/admin/users/[redacted]",
    );
  });

  it("redacts the IP address of a visitor", () => {
    expect(scrubPII({ ip: "203.0.113.5", zip_file: "a.zip" })).toEqual({
      ip: "[redacted]",
      zip_file: "a.zip",
    });
  });

  it("walks nested objects", () => {
    const out = scrubPII({
      user: { email: "bob@example.test", id: "11111111-2222-4333-8444-555555555555" },
      ok: true,
    });
    expect(out).toEqual({
      user: { email: "[redacted]", id: "[redacted]" },
      ok: true,
    });
  });

  it("walks arrays", () => {
    expect(scrubPII(["a", "x@y.com", { msg: "see y@z.com" }])).toEqual([
      "a",
      "[redacted]",
      { msg: "see [redacted]" },
    ]);
  });

  it("preserves primitives that are not strings", () => {
    expect(scrubPII(42)).toBe(42);
    expect(scrubPII(true)).toBe(true);
    expect(scrubPII(null)).toBeNull();
    expect(scrubPII(undefined)).toBeUndefined();
  });

  it("redacts past the depth ceiling instead of passing values through", () => {
    let deep: Record<string, unknown> = { email: "deep@example.test" };
    for (let i = 0; i < 20; i++) {
      deep = { next: deep };
    }
    expect(JSON.stringify(scrubPII(deep))).toContain("[redacted]");
    expect(JSON.stringify(scrubPII(deep))).not.toContain("deep@example.test");

    const shallow = { a: { b: { email: "shallow@example.test" } } };
    expect((scrubPII(shallow) as typeof shallow).a.b.email).toBe("[redacted]");
  });

  it("breaks reference cycles without throwing (PostHog rejects cyclic objects)", () => {
    const cycle: Record<string, unknown> = { id: "abc" };
    cycle.self = cycle;
    const out = scrubPII(cycle) as Record<string, unknown>;
    expect(out.id).toBe("abc");
    expect(out.self).toBe("[redacted]");
  });
});

describe("key-name redaction (S3)", () => {
  it("redacts sensitive key names regardless of value shape", () => {
    expect(scrubPII({ password: "hunter2" })).toEqual({ password: "[redacted]" });
    expect(scrubPII({ authorization: "Bearer xyz" })).toEqual({ authorization: "[redacted]" });
    expect(scrubPII({ secret_token: "abc" })).toEqual({ secret_token: "[redacted]" });
    expect(scrubPII({ cvv: "123" })).toEqual({ cvv: "[redacted]" });
  });

  it("redacts email-keyed fields regardless of value", () => {
    expect(scrubPII({ email: "alice@example.test" })).toEqual({ email: "[redacted]" });
    expect(scrubPII({ user_email: "any-string-here" })).toEqual({ user_email: "[redacted]" });
  });

  it("preserves SAFE_KEYS even when they substring-match SENSITIVE_KEYS", () => {
    expect(scrubPII({ idempotency_key: "pay-123" })).toEqual({ idempotency_key: "pay-123" });
    expect(scrubPII({ request_id: "req-abc" })).toEqual({ request_id: "req-abc" });
    expect(scrubPII({ trace_id: "t-xyz" })).toEqual({ trace_id: "t-xyz" });
  });

  it("still scrubs PII values in non-sensitive keys via regex", () => {
    expect(scrubPII({ message: "contact me@example.test" })).toEqual({
      message: "contact [redacted]",
    });
  });
});

describe("scrubContext", () => {
  it("returns undefined when context is undefined (no-op)", () => {
    expect(scrubContext(undefined)).toBeUndefined();
  });

  it("redacts known PII keys", () => {
    expect(
      scrubContext({
        userEmail: "alice@example.test",
        path: "/u/00000000-0000-4000-8000-000000000000",
      }),
    ).toEqual({ userEmail: "[redacted]", path: "/u/[redacted]" });
  });
});

describe("addresses in free text", () => {
  it.each(["203.0.113.5", "2001:db8::1", "2001:db8:0:0:0:0:0:1", "::1"])(
    "redacts %s in a message, a cause and a stack",
    (address) => {
      const error = new Error(`refused ${address}`, { cause: new Error(`from [${address}]:443`) });
      error.stack = `Error: refused ${address}\n    at connect (net.js:12:34)`;
      const safe = scrubError(error) as Error;
      expect(safe.message).toBe("refused [redacted]");
      expect(safe.stack).toBe("Error: refused [redacted]\n    at connect (net.js:12:34)");
      expect((safe.cause as Error).message).toBe("from [[redacted]]:443");
    },
  );

  it.each([
    "Chrome/120.0.0.0 Safari/537.36",
    "next 16.5.3",
    "at 10:00:00",
    "'x'::date and std::vector",
    "css ::after",
  ])("leaves %j alone", (text) => {
    expect(scrubPII(text)).toBe(text);
  });
});

describe("scrubError", () => {
  it("strips URL queries from message, stack and cause, and keeps the line numbers", () => {
    const error = new Error("Failed to parse URL from /api/x?token_hash=abc", {
      cause: new Error("GET https://app.test/y#access_token=abc"),
    });
    error.stack = `${error.message}\n    at load (https://app.test/chunk.js?dpl=abc:12:34)\n    at https://app.test/z.js?dpl=abc:5:6`;

    const safe = scrubError(error) as Error;

    expect(safe.message).toBe("Failed to parse URL from /api/x?[redacted]");
    expect(safe.stack).toBe(
      "Failed to parse URL from /api/x?[redacted]\n    at load (https://app.test/chunk.js?[redacted]:12:34)\n    at https://app.test/z.js?[redacted]:5:6",
    );
    expect((safe.cause as Error).message).toBe("GET https://app.test/y#[redacted]");
    expect((safe.cause as Error).stack).not.toContain("access_token");
  });
});
