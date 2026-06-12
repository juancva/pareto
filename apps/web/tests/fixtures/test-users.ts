/**
 * Typed seed user registry — machine-readable fixture for AI agents, Playwright, and integration tests.
 *
 * IMPORTANT: These values MUST match supabase/seed.sql exactly.
 * Source of truth: supabase/seed.sql §3 (TEST USERS).
 * Convention: .claude/skills/project-standards/reference/testing-tooling.md
 *
 * DO NOT change credentials here without updating seed.sql first.
 */

export interface TestUser {
  email: string;
  password: string;
  uuid: string;
  appRole: "admin" | "standard";
  orgRole: "owner" | "member";
  org: "Northwind" | "Acme";
  /** Tables to inspect when asserting state for this user. Ordered by query priority. */
  relatedTables: string[];
  /** Human label used in test descriptions */
  label: string;
}

export const TEST_USERS = {
  admin: {
    email: "admin@example.com",
    password: "Ab12345678.",
    uuid: "00000000-0000-0000-0000-000000000010",
    appRole: "admin",
    orgRole: "owner",
    org: "Northwind",
    relatedTables: ["auth.users", "profiles", "organization_members", "audit_logs"],
    label: "Admin (Northwind owner)",
  } satisfies TestUser,

  owner: {
    email: "owner@example.com",
    password: "Ab12345678.",
    uuid: "00000000-0000-0000-0000-000000000011",
    appRole: "standard",
    orgRole: "owner",
    org: "Acme",
    relatedTables: ["auth.users", "profiles", "organization_members"],
    label: "Standard user / Acme owner",
  } satisfies TestUser,

  member: {
    email: "member@example.com",
    password: "Ab12345678.",
    uuid: "00000000-0000-0000-0000-000000000012",
    appRole: "standard",
    orgRole: "member",
    org: "Northwind",
    relatedTables: ["auth.users", "profiles", "organization_members"],
    label: "Standard user / Northwind member",
  } satisfies TestUser,
} as const;

export type TestUserKey = keyof typeof TEST_USERS;

/** Default test user (most privileged — use for admin-gated tests). */
export const DEFAULT_TEST_USER = TEST_USERS.admin;
