/**
 * Unit tests for the logging PII/secret sanitizer.
 *
 * Priority: P1 (logging is the deploy-gated audit/security trail; PII leaks here are
 * silent compliance incidents that cannot be remediated after the fact).
 *
 * Covers: substring key matching, partial email mask, strict-mode override + format variants,
 * nested objects, arrays, cycles, depth bound, primitives, freeform-string regex scrub,
 * stringified-JSON bypass closure, SAFE_KEYS allowlist for correlation tokens.
 */

import { describe, it, expect, afterEach } from "vitest";
import { sanitize, scrubMessage, REDACTED } from "@/lib/logging/sanitizer";

describe("sanitize: sensitive key matching (full mask)", () => {
  it("redacts exact key 'password'", () => {
    expect(sanitize({ password: "hunter2" })).toEqual({ password: REDACTED });
  });

  it("redacts substring matches: password_confirmation, passwd, passcode, pin_code, mfa_code", () => {
    expect(
      sanitize({
        password_confirmation: "x",
        passwd: "y",
        passcode: "z",
        pin_code: "1234",
        mfa_code: "999000",
      }),
    ).toEqual({
      password_confirmation: REDACTED,
      passwd: REDACTED,
      passcode: REDACTED,
      pin_code: REDACTED,
      mfa_code: REDACTED,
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

  it("redacts fintech / identity PII keys (phone, address, dob, national_id, iban)", () => {
    expect(
      sanitize({
        phone: "+57 300 1234567",
        phone_number: "300",
        home_address: "Calle 1",
        street: "Calle 1",
        postal_code: "11001",
        zipcode: "11001",
        dob: "1990-01-01",
        birth_date: "1990-01-01",
        birthdate: "1990-01-01",
        national_id: "1020304050",
        tax_id: "900111",
        iban: "DE89...",
        swift: "DEUTDEFF",
        account_number: "1234",
        routing_number: "021000021",
        security_answer: "Fido",
      }),
    ).toEqual({
      phone: REDACTED,
      phone_number: REDACTED,
      home_address: REDACTED,
      street: REDACTED,
      postal_code: REDACTED,
      zipcode: REDACTED,
      dob: REDACTED,
      birth_date: REDACTED,
      birthdate: REDACTED,
      national_id: REDACTED,
      tax_id: REDACTED,
      iban: REDACTED,
      swift: REDACTED,
      account_number: REDACTED,
      routing_number: REDACTED,
      security_answer: REDACTED,
    });
  });
});

describe("sanitize: SAFE_KEYS allowlist (correlation tokens)", () => {
  it("keeps idempotency_key, request_id, trace_id despite _key / id pattern", () => {
    expect(
      sanitize({
        idempotency_key: "idem_abc123",
        "idempotency-key": "idem_xyz",
        request_id: "req_42",
        trace_id: "trace_99",
      }),
    ).toEqual({
      idempotency_key: "idem_abc123",
      "idempotency-key": "idem_xyz",
      request_id: "req_42",
      trace_id: "trace_99",
    });
  });

  it("allowlist is exact-match: api_key (not in allowlist) still redacts", () => {
    expect(sanitize({ api_key: "sk_test" })).toEqual({ api_key: REDACTED });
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
    expect(sanitize({ email: 12345 })).toEqual({ email: REDACTED });
    expect(sanitize({ email: null })).toEqual({ email: REDACTED });
  });
});

describe("sanitize: LOG_STRICT_PII strict mode + format variants", () => {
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
    expect(sanitize({ email: "user@example.com" })).toEqual({ email: REDACTED });
  });

  it("accepts strict-mode value '1'", () => {
    process.env.LOG_STRICT_PII = "1";
    expect(sanitize({ email: "user@example.com" })).toEqual({ email: REDACTED });
  });

  it("accepts strict-mode value 'TRUE' (case-insensitive)", () => {
    process.env.LOG_STRICT_PII = "TRUE";
    expect(sanitize({ email: "user@example.com" })).toEqual({ email: REDACTED });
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
    };
    expect(sanitize(input)).toEqual(input);
  });

  it("preserves primitive values at root (numbers, booleans, null, undefined)", () => {
    expect(sanitize(42)).toBe(42);
    expect(sanitize(true)).toBe(true);
    expect(sanitize(null)).toBe(null);
    expect(sanitize(undefined)).toBe(undefined);
  });

  it("returns clean strings unchanged", () => {
    expect(sanitize("hello world")).toBe("hello world");
    expect(sanitize("Mozilla/5.0 Safari")).toBe("Mozilla/5.0 Safari");
  });
});

describe("sanitize: freeform-string regex scrub (defense in depth)", () => {
  it("scrubs email inside a freeform string at the root", () => {
    expect(sanitize("User juan@example.com signed in")).toBe(`User ${REDACTED} signed in`);
  });

  it("scrubs JWT inside a freeform string", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.SflKxwRJSMeKKF2QT4fwpMeJf36";
    expect(sanitize(`Auth failed for ${jwt} now`)).toBe(`Auth failed for ${REDACTED} now`);
  });

  it("scrubs email inside a non-sensitive object value (e.g. message in nested log)", () => {
    expect(
      sanitize({
        action: "audit",
        note: "Reset for juan@example.com requested",
      }),
    ).toEqual({
      action: "audit",
      note: `Reset for ${REDACTED} requested`,
    });
  });

  it("scrubMessage strips emails and JWTs from freeform text (exported helper)", () => {
    expect(scrubMessage("Resend error for user@x.com")).toBe(`Resend error for ${REDACTED}`);
  });
});

describe("sanitize: stringified-JSON bypass closure", () => {
  it("parses JSON-shaped strings, sanitizes, re-stringifies", () => {
    const payload = JSON.stringify({ user_id: "abc", password: "secret" });
    const out = sanitize(payload);
    expect(out).toBe(JSON.stringify({ user_id: "abc", password: REDACTED }));
  });

  it("returns regex-scrubbed string when value is not parseable JSON despite looking like JSON", () => {
    const broken = "{not valid json juan@x.com}";
    expect(sanitize(broken)).toBe(`{not valid json ${REDACTED}}`);
  });

  it("handles a JSON-typed array string", () => {
    const payload = JSON.stringify([{ token: "abc" }, { id: 1 }]);
    expect(sanitize(payload)).toBe(JSON.stringify([{ token: REDACTED }, { id: 1 }]));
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

  it("preserves shared (non-cyclic) sub-objects across siblings", () => {
    // Ancestor-based cycle guard means legit shared refs are kept (no silent data loss).
    const shared = { foo: "bar" };
    expect(sanitize({ a: shared, b: shared })).toEqual({
      a: { foo: "bar" },
      b: { foo: "bar" },
    });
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
