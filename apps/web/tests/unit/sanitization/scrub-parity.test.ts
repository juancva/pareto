// @vitest-environment node

import { describe, it, expect } from "vitest";
import { scrub, DB_POLICY, POSTHOG_POLICY } from "@/lib/sanitization/scrub";

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.PMo86dDbTQ8KQYUgFxqMABCDEF12345";
const INVITATION_CODE = "0123456789abcdef".repeat(4);
const UUID = "00000000-0000-4000-8000-000000000000";

const dirtyPayload = () => ({
  password: "hunter2",
  access_token: "tok_secret",
  cvv: "123",
  email: "juancamilo@example.test",
  idempotency_key: "idem_abc123",
  request_id: "req_42",
  trace_id: "trace_99",
  message: `contact alice@example.test with ${JWT}`,
  path: `/admin/users/${UUID}`,
  user_id: UUID,
  shared_link: "/portal/o/org_7YWHMfk9JZe1LMQ5/organization",
  queryKey: ["organizations", "invitation", INVITATION_CODE],
  queryHash: JSON.stringify(["organizations", "invitation", INVITATION_CODE]),
  returnTo: `/login?return-url=%2Finvitation%3Ftoken%3D${INVITATION_CODE}`,
  action: "user.login",
  duration_ms: 42,
  nested: { note: `see bob@example.test`, entity_id: UUID },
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
    expect(db.email).toBe("jua***@example.test");
    expect(ph.email).toBe("[redacted]");
  });

  it("pattern-redaction: emails and JWTs scrubbed from freeform strings in BOTH sinks", () => {
    expect(db.message).not.toContain("alice@example.test");
    expect(db.message).not.toContain(JWT);
    expect(db.nested.note).not.toContain("bob@example.test");

    expect(ph.message).not.toContain("alice@example.test");
    expect(ph.message).not.toContain(JWT);
    expect(ph.nested.note).not.toContain("bob@example.test");
  });

  it("pattern-redaction: the code of an invitation never leaves in the key of its query", () => {
    for (const out of [db, ph]) {
      expect(JSON.stringify(out)).not.toContain(INVITATION_CODE);
      expect(JSON.stringify(out)).toContain("invitation");
    }
  });

  it("UUID divergence: DB PRESERVES UUIDs (forensic audit ids)", () => {
    expect(db.user_id).toBe(UUID);
    expect(db.path).toBe(`/admin/users/${UUID}`);
    expect(db.nested.entity_id).toBe(UUID);
  });

  it("UUID divergence: PostHog REDACTS UUIDs (anti-enumeration)", () => {
    expect(ph.user_id).toBe("[redacted]");
    expect(ph.path).toBe("/admin/users/[redacted]");
    expect(ph.shared_link).toBe("/portal/o/[redacted]/organization");
    expect(db.shared_link).toBe("/portal/o/org_7YWHMfk9JZe1LMQ5/organization");
    expect(ph.nested.entity_id).toBe("[redacted]");
  });

  it("address divergence: DB keeps an IP in free text, PostHog redacts it", () => {
    const text = "refused 203.0.113.5";
    expect(scrub(text, DB_POLICY)).toBe(text);
    expect(scrub(text, POSTHOG_POLICY)).toBe("refused [redacted]");
  });

  it("clean data survives untouched in BOTH sinks", () => {
    for (const out of [db, ph]) {
      expect(out.action).toBe("user.login");
      expect(out.duration_ms).toBe(42);
    }
  });
});
