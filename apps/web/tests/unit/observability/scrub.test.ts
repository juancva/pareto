/**
 * Unit tests for PII scrubber.
 * P1 — observability scrubber sits on the boundary between application code
 * and PostHog; a regression silently leaks user data to the analytics provider.
 */

import { describe, it, expect } from "vitest";
import { scrubPII, scrubContext } from "@/lib/observability/scrub";

describe("scrubPII", () => {
  it("redacts emails inside strings", () => {
    expect(scrubPII("contact alice@example.com please")).toBe("contact [redacted] please");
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

  it("walks nested objects", () => {
    const out = scrubPII({
      user: { email: "bob@example.com", id: "11111111-2222-4333-8444-555555555555" },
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

  it("caps recursion depth", () => {
    const deep = { a: { b: { c: { d: { e: { email: "deep@example.com" } } } } } };
    const out = scrubPII(deep) as typeof deep;
    // depth 4 means the deepest string at level 5 is NOT visited
    expect(out.a.b.c.d.e.email).toBe("deep@example.com");
    // shallower levels are
    const shallow = { a: { b: { email: "shallow@example.com" } } };
    expect((scrubPII(shallow) as typeof shallow).a.b.email).toBe("[redacted]");
  });
});

describe("scrubContext", () => {
  it("returns undefined when context is undefined (no-op)", () => {
    expect(scrubContext(undefined)).toBeUndefined();
  });

  it("redacts known PII keys", () => {
    expect(
      scrubContext({
        userEmail: "alice@example.com",
        path: "/u/00000000-0000-4000-8000-000000000000",
      }),
    ).toEqual({ userEmail: "[redacted]", path: "/u/[redacted]" });
  });
});
