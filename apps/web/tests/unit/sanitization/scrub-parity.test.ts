/**
 * Cross-sink parity test for the unified scrub core (ADR-0135 acceptance).
 *
 * Feeds the SAME dirty payload through DB_POLICY and POSTHOG_POLICY and
 * verifies:
 *   1. Key-redaction parity: SENSITIVE_KEYS redact in BOTH sinks (each with
 *      its own token casing), SAFE_KEYS survive in BOTH.
 *   2. Pattern-redaction parity: emails and JWTs in freeform strings are
 *      scrubbed in BOTH sinks.
 *   3. The deliberate UUID divergence: DB preserves UUIDs (forensic audit
 *      correlation ids), PostHog redacts them (anti-enumeration).
 */

import { describe, it, expect } from "vitest";
import { scrub, DB_POLICY, POSTHOG_POLICY } from "@/lib/sanitization/scrub";

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.PMo86dDbTQ8KQYUgFxqMABCDEF12345";
const UUID = "00000000-0000-4000-8000-000000000000";

const dirtyPayload = () => ({
  // key-redaction surface
  password: "hunter2",
  access_token: "tok_secret",
  cvv: "123",
  email: "juancamilo@example.com",
  // SAFE_KEYS allowlist (substring-match _key / id but must survive)
  idempotency_key: "idem_abc123",
  request_id: "req_42",
  trace_id: "trace_99",
  // pattern-redaction surface (freeform strings under non-sensitive keys)
  message: `contact alice@example.com with ${JWT}`,
  path: `/admin/users/${UUID}`,
  // forensic correlation id as a plain value
  user_id: UUID,
  // clean data that must survive untouched in both sinks
  action: "user.login",
  duration_ms: 42,
  nested: { note: `see bob@example.com`, entity_id: UUID },
});

type ScrubbedPayload = Record<string, unknown> & { nested: Record<string, unknown> };

describe("scrub parity: DB_POLICY vs POSTHOG_POLICY (same dirty payload)", () => {
  const db = scrub(dirtyPayload(), DB_POLICY) as ScrubbedPayload;
  const ph = scrub(dirtyPayload(), POSTHOG_POLICY) as ScrubbedPayload;

  it("key-redaction: SENSITIVE_KEYS redact in BOTH sinks", () => {
    expect(db.password).toBe("[REDACTED]");
    expect(db.access_token).toBe("[REDACTED]");
    expect(db.cvv).toBe("[REDACTED]");

    expect(ph.password).toBe("[redacted]");
    expect(ph.access_token).toBe("[redacted]");
    expect(ph.cvv).toBe("[redacted]");
  });

  it("key-redaction: SAFE_KEYS correlation tokens survive in BOTH sinks", () => {
    for (const out of [db, ph]) {
      expect(out.idempotency_key).toBe("idem_abc123");
      expect(out.request_id).toBe("req_42");
      expect(out.trace_id).toBe("trace_99");
    }
  });

  it("email keys: DB partial-masks, PostHog fully redacts (policy-owned divergence)", () => {
    expect(db.email).toBe("jua***@example.com");
    expect(ph.email).toBe("[redacted]");
  });

  it("pattern-redaction: emails and JWTs scrubbed from freeform strings in BOTH sinks", () => {
    expect(db.message).not.toContain("alice@example.com");
    expect(db.message).not.toContain(JWT);
    expect(db.nested.note).not.toContain("bob@example.com");

    expect(ph.message).not.toContain("alice@example.com");
    expect(ph.message).not.toContain(JWT);
    expect(ph.nested.note).not.toContain("bob@example.com");
  });

  it("UUID divergence: DB PRESERVES UUIDs (forensic audit ids)", () => {
    expect(db.user_id).toBe(UUID);
    expect(db.path).toBe(`/admin/users/${UUID}`);
    expect(db.nested.entity_id).toBe(UUID);
  });

  it("UUID divergence: PostHog REDACTS UUIDs (anti-enumeration)", () => {
    expect(ph.user_id).toBe("[redacted]");
    expect(ph.path).toBe("/admin/users/[redacted]");
    expect(ph.nested.entity_id).toBe("[redacted]");
  });

  it("clean data survives untouched in BOTH sinks", () => {
    for (const out of [db, ph]) {
      expect(out.action).toBe("user.login");
      expect(out.duration_ms).toBe(42);
    }
  });
});
