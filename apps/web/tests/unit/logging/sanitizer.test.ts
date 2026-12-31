// @vitest-environment node

import { describe, it, expect } from "vitest";
import { sanitize, scrubMessage, REDACTED } from "@/lib/logging/sanitizer";

describe("sanitize: sensitive key matching (full mask)", () => {
  it("redacts what is under every sensitive name", () => {
    const names = `password_confirmation passwd passcode pin_code mfa_code token access_token
      refresh_token id_token secret client_secret api_key stripe_key salt cvv cvc ssn otp
      authorization bearer cookie credit_card card_number phone phone_number home_address street
      postal_code zipcode dob birth_date birthdate national_id tax_id iban swift account_number
      routing_number security_answer certificate encrypted_value`.split(/\s+/);
    const holding = (value: string) => Object.fromEntries(names.map((name) => [name, value]));
    expect(sanitize(holding("x"))).toEqual(holding(REDACTED));
  });

  it("is case-insensitive", () => {
    expect(sanitize({ Password: "x", TOKEN: "y", AuthOrization: "z" })).toEqual({
      Password: REDACTED,
      TOKEN: REDACTED,
      AuthOrization: REDACTED,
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
});

describe("sanitize: email", () => {
  it.each(["juancamilo@example.test", 12345, null])("removes %j under an email key", (value) => {
    expect(sanitize({ email: value, email_address: value })).toEqual({
      email: REDACTED,
      email_address: REDACTED,
    });
  });

  it("keeps it only when the caller asks for the whole email", () => {
    const input = { email: "maria@example.test" };
    expect(sanitize(input, { exemptEmail: true })).toEqual(input);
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
});

describe("sanitize: freeform-string regex scrub (defense in depth)", () => {
  it("scrubs email inside a freeform string at the root", () => {
    expect(sanitize("User juan@example.test signed in")).toBe(`User ${REDACTED} signed in`);
  });

  it("scrubs JWT inside a freeform string", () => {
    const jwt = [
      "eyJhbGciOiJIUzI1NiJ9",
      "eyJzdWIiOiIxMjM0NSJ9",
      "SflKxwRJSMeKKF2QT4fwpMeJf36",
    ].join(".");
    expect(sanitize(`Auth failed for ${jwt} now`)).toBe(`Auth failed for ${REDACTED} now`);
  });

  it("scrubs email inside a non-sensitive object value (e.g. message in nested log)", () => {
    expect(
      sanitize({
        action: "audit",
        note: "Reset for juan@example.test requested",
      }),
    ).toEqual({
      action: "audit",
      note: `Reset for ${REDACTED} requested`,
    });
  });

  it("scrubMessage strips emails and JWTs from freeform text (exported helper)", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.SflKxwRJSMeKKF2QT4fwpMeJf36";
    expect(scrubMessage(`Resend error for user@x.com with ${jwt}`)).toBe(
      `Resend error for ${REDACTED} with ${REDACTED}`,
    );
  });

  it.each([
    [
      "Failed to parse URL from /api/x?token_hash=abc&type=recovery",
      `Failed to parse URL from /api/x?${REDACTED}`,
    ],
    [
      "GET https://app.test/confirm?code=a)b'c#access_token=d failed",
      `GET https://app.test/confirm?${REDACTED} failed`,
    ],
    ["Invalid URL: https://app.test#access_token=abc", `Invalid URL: https://app.test#${REDACTED}`],
    ['Bad link "/x?code=abc" (and /y?code=def)', `Bad link "/x?${REDACTED}" (and /y?${REDACTED})`],
    ['Bad link /cb?next="/a"&code=SECRET', `Bad link /cb?${REDACTED}"/a"&code=${REDACTED}`],
    ["Bad search ?token=abc&page=2", `Bad search ?token=${REDACTED}&page=2`],
    [
      'Bad hash #access_token=a&refresh_token="b"&token_hash=c',
      `Bad hash #access_token=${REDACTED}&refresh_token=${REDACTED}"&token_hash=${REDACTED}`,
    ],
  ])("scrubMessage strips the query and the fragment of a URL: %s", (message, scrubbed) => {
    expect(scrubMessage(message)).toBe(scrubbed);
  });

  it.each([
    ["the service key", "Invalid key sb_secret_Ab1-x_9 sent", `Invalid key ${REDACTED} sent`],
    [
      "a link token",
      "Unknown field token_hash=pkce_ab12 here",
      `Unknown field token_hash=${REDACTED} here`,
    ],
  ])("strips %s from a message and from the context", (_what, text, scrubbed) => {
    expect(scrubMessage(text)).toBe(scrubbed);
    expect(sanitize({ detail: text })).toEqual({ detail: scrubbed });
  });

  it.each(["4111111111111111", "4111 1111 1111 1111", "3782-822463-10005"])(
    "strips the card number %s from a message only",
    (card) => {
      expect(scrubMessage(`Declined ${card} today`)).toBe(`Declined ${REDACTED} today`);
      expect(sanitize({ detail: card })).toEqual({ detail: card });
    },
  );

  it.each(["12/28", "123"])("strips a card number that %s follows", (next) => {
    expect(scrubMessage(`Declined 4111 1111 1111 1111 ${next}`)).toBe(
      `Declined ${REDACTED} ${next}`,
    );
  });

  it.each([
    ["a phone number", "+573001234567"],
    ["a time in milliseconds", "1766400000000"],
    ["the id of a provider", "4111111111111112"],
    ["the id of a user", "00000000-0000-4000-8000-000000000001"],
  ])("keeps %s, which is no card", (_what, number) => {
    expect(scrubMessage(`Failed for ${number} today`)).toBe(`Failed for ${number} today`);
  });

  it("finishes with a very long message, which a visitor can send", () => {
    const message = "1".repeat(200_000);
    expect(scrubMessage(message)).toBe(message);
  });

  it("scrubMessage leaves questions and paths without a query alone", () => {
    const message = "Why did /api/x fail? See docs/errors, issue #12, or ask: read/write?";
    expect(scrubMessage(message)).toBe(message);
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

describe("text that Postgres refuses to store", () => {
  it("replaces it instead of losing the whole row", () => {
    expect(sanitize({ a: "x\u0000y" })).toEqual({ a: `x${REDACTED}y` });
    expect(scrubMessage("x\u0000y")).toBe(`x${REDACTED}y`);
    expect(sanitize({ a: "x\ud83d" })).toEqual({ a: `x${REDACTED}` });
    expect(sanitize({ a: "x😀" })).toEqual({ a: "x😀" });
  });
});

describe("sanitize: nesting and arrays", () => {
  it("redacts nested sensitive fields", () => {
    expect(
      sanitize({
        user: { id: "abc", email: "user@example.test", password: "x" },
        meta: { duration_ms: 10 },
      }),
    ).toEqual({
      user: { id: "abc", email: REDACTED, password: REDACTED },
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
    const shared = { foo: "bar" };
    expect(sanitize({ a: shared, b: shared })).toEqual({
      a: { foo: "bar" },
      b: { foo: "bar" },
    });
  });

  it("hides everything below the depth limit", () => {
    let deep: Record<string, unknown> = { id: "leaf" };
    for (let i = 0; i < 20; i++) {
      deep = { next: deep };
    }
    const result = JSON.stringify(sanitize(deep));
    expect(result).toContain(REDACTED);
    expect(result).not.toContain("leaf");
  });
});
