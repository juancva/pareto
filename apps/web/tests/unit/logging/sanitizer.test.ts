/**
 * Unit tests for the logging PII/secret sanitizer.
 *
 * Priority: P1 (logging is the deploy-gated audit/security trail; PII leaks here are
 * silent compliance incidents that cannot be remediated after the fact).
 *
 * Covers: substring key matching, partial email mask, strict-mode override,
 * nested objects, arrays, cycles, depth bound, primitives.
 */

import { describe, it, expect, afterEach } from "vitest";
import { sanitize, REDACTED } from "@/lib/logging/sanitizer";

describe("sanitize: sensitive key matching (full mask)", () => {
  it("redacts exact key 'password'", () => {
    expect(sanitize({ password: "hunter2" })).toEqual({ password: REDACTED });
  });

  it("redacts substring matches: password_confirmation, passwd", () => {
    expect(sanitize({ password_confirmation: "x", passwd: "y" })).toEqual({
      password_confirmation: REDACTED,
      passwd: REDACTED,
    });
  });

  it("is case-insensitive", () => {
    expect(sanitize({ Password: "x", TOKEN: "y", AuthOrization: "z" })).toEqual({
      Password: REDACTED,
      TOKEN: REDACTED,
      AuthOrization: REDACTED,
    });
  });

  it("redacts token variants", () => {
    expect(
      sanitize({
        token: "a",
        access_token: "b",
        refresh_token: "c",
        id_token: "d",
      }),
    ).toEqual({
      token: REDACTED,
      access_token: REDACTED,
      refresh_token: REDACTED,
      id_token: REDACTED,
    });
  });

  it("redacts secret/key/salt/cvv/ssn/otp variants", () => {
    expect(
      sanitize({
        secret: "a",
        client_secret: "b",
        api_key: "c",
        stripe_key: "d",
        salt: "e",
        cvv: "f",
        cvc: "g",
        ssn: "h",
        otp: "i",
      }),
    ).toEqual({
      secret: REDACTED,
      client_secret: REDACTED,
      api_key: REDACTED,
      stripe_key: REDACTED,
      salt: REDACTED,
      cvv: REDACTED,
      cvc: REDACTED,
      ssn: REDACTED,
      otp: REDACTED,
    });
  });

  it("redacts authorization/bearer/cookie/card fields", () => {
    expect(
      sanitize({
        authorization: "Bearer xxx",
        bearer: "x",
        cookie: "sb-auth=...",
        credit_card: "4111...",
        card_number: "5555...",
      }),
    ).toEqual({
      authorization: REDACTED,
      bearer: REDACTED,
      cookie: REDACTED,
      credit_card: REDACTED,
      card_number: REDACTED,
    });
  });
});

describe("sanitize: email partial mask", () => {
  it("masks email keeping first 3 chars + domain", () => {
    expect(sanitize({ email: "juancamilo@example.com" })).toEqual({
      email: "jua***@example.com",
    });
  });

  it("handles short local part (less than 3 chars)", () => {
    expect(sanitize({ email: "ab@example.com" })).toEqual({
      email: "ab***@example.com",
    });
  });

  it("handles email_address key (substring match)", () => {
    expect(sanitize({ email_address: "user@test.com" })).toEqual({
      email_address: "use***@test.com",
    });
  });

  it("falls back to [REDACTED] when email value is malformed", () => {
    expect(sanitize({ email: "not-an-email" })).toEqual({ email: REDACTED });
    expect(sanitize({ email: "@only-domain.com" })).toEqual({ email: REDACTED });
    expect(sanitize({ email: 12345 })).toEqual({ email: REDACTED });
    expect(sanitize({ email: null })).toEqual({ email: REDACTED });
  });
});

describe("sanitize: LOG_STRICT_PII strict mode", () => {
  const originalEnv = process.env.LOG_STRICT_PII;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.LOG_STRICT_PII;
    } else {
      process.env.LOG_STRICT_PII = originalEnv;
    }
  });

  it("fully redacts email when LOG_STRICT_PII=true", () => {
    process.env.LOG_STRICT_PII = "true";
    expect(sanitize({ email: "user@example.com" })).toEqual({
      email: REDACTED,
    });
  });

  it("partial-masks email when LOG_STRICT_PII=false or unset", () => {
    process.env.LOG_STRICT_PII = "false";
    expect(sanitize({ email: "user@example.com" })).toEqual({
      email: "use***@example.com",
    });
  });
});

describe("sanitize: non-sensitive fields preserved", () => {
  it("keeps userId, action, duration_ms, status_code untouched", () => {
    const input = {
      userId: "abc-123",
      action: "user.login",
      duration_ms: 42,
      status_code: 200,
      stripe_price_id: "price_xyz",
      user_agent: "Mozilla/5.0",
    };
    expect(sanitize(input)).toEqual(input);
  });

  it("preserves primitive values at root", () => {
    expect(sanitize("hello")).toBe("hello");
    expect(sanitize(42)).toBe(42);
    expect(sanitize(true)).toBe(true);
    expect(sanitize(null)).toBe(null);
    expect(sanitize(undefined)).toBe(undefined);
  });
});

describe("sanitize: nesting and arrays", () => {
  it("redacts nested sensitive fields", () => {
    expect(
      sanitize({
        user: { id: "abc", email: "user@example.com", password: "x" },
        meta: { duration_ms: 10 },
      }),
    ).toEqual({
      user: { id: "abc", email: "use***@example.com", password: REDACTED },
      meta: { duration_ms: 10 },
    });
  });

  it("traverses arrays of objects", () => {
    expect(
      sanitize({
        events: [
          { type: "login", token: "tok_a" },
          { type: "logout", token: "tok_b" },
        ],
      }),
    ).toEqual({
      events: [
        { type: "login", token: REDACTED },
        { type: "logout", token: REDACTED },
      ],
    });
  });

  it("handles deeply nested objects", () => {
    expect(
      sanitize({
        a: { b: { c: { d: { password: "deep", id: 1 } } } },
      }),
    ).toEqual({
      a: { b: { c: { d: { password: REDACTED, id: 1 } } } },
    });
  });
});

describe("sanitize: defensive bounds", () => {
  it("breaks reference cycles without throwing", () => {
    const cycle: Record<string, unknown> = { id: "abc" };
    cycle.self = cycle;
    const result = sanitize(cycle) as Record<string, unknown>;
    expect(result.id).toBe("abc");
    expect(result.self).toBe(REDACTED);
  });

  it("redacts past depth limit (16)", () => {
    let deep: Record<string, unknown> = { id: "leaf", password: "x" };
    for (let i = 0; i < 20; i++) {
      deep = { next: deep };
    }
    const result = JSON.stringify(sanitize(deep));
    expect(result).toContain(REDACTED);
  });
});
