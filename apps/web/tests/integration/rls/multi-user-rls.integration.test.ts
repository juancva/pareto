/**
 * Real multi-user RLS smoke test (integration).
 *
 * @priority P0 - security-critical: validates RLS at end-to-end layer
 * @type Integration (real local Supabase)
 * @critical-path Yes - any RLS regression must trip this test
 * @runtime ~5s
 * @gate process.env.SUPABASE_INTEGRATION === "1"
 * @dependencies running local Supabase (pnpm supabase:start)
 *
 * What this validates (end-to-end against a real PostgREST + Postgres):
 *   1. profiles      - User B cannot SELECT User A's profile row (own-row isolation)
 *   2. notifications - User B cannot SELECT User A's notifications (per-user RLS)
 *   3. audit_logs    - Non-admin users cannot SELECT audit_logs at all (admin-only)
 *   4. legal_pages   - Public read filtered by is_published (published visible, unpublished hidden)
 *   5. profiles UPD  - User B UPDATE on User A's row silently returns 0 rows (RLS UPDATE pattern, ADR-0072)
 *
 * Why this exists (BUG-004):
 *   The unit-tested RLS layer uses SQL fixtures and mocks. A policy regression can ship green
 *   because tests never round-trip through PostgREST + the user's JWT. This suite creates two
 *   real users via auth.signUp and exercises cross-user reads/writes through the same code path
 *   the app uses in production.
 *
 * Gate via env var so default `pnpm test` stays clean (no Supabase prerequisite):
 *   SUPABASE_INTEGRATION=1 pnpm --filter @pareto/web test -- tests/integration/rls
 *
 * Env vars (all optional, with local defaults):
 *   SUPABASE_URL                http://127.0.0.1:54321
 *   SUPABASE_PUBLISHABLE_KEY    local PostgREST anon JWT (default below matches `supabase start`)
 *   SUPABASE_SERVICE_ROLE_KEY   local service-role JWT (default below matches `supabase start`)
 *
 * For staging/preview: override all 3 env vars before running.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
// Local Supabase publishable (anon) key. Stable across `supabase start` runs unless
// the local project changes its anon JWT. If overridden via env var, pass yours.
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
// Local Supabase service-role key. Required to seed cross-user fixtures (notifications,
// audit_logs, legal_pages) that authenticated callers cannot insert under RLS.
// Default is the well-known local key emitted by `supabase start`; override for any
// non-local target.
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

// Unique per-run suffix so re-running the suite against the same DB doesn't collide
// on the unique email constraint in auth.users.
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

interface TestUser {
  client: SupabaseClient;
  userId: string;
  email: string;
}

/**
 * Creates an authenticated user via auth.signUp + signInWithPassword.
 * Email confirmation is disabled in local supabase/config.toml so signUp returns
 * an active session immediately.
 */
async function createTestUser(label: string): Promise<TestUser> {
  const email = `rls-${label}-${RUN_ID}@example.com`;
  const password = "Password123!";
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signUp({ email, password });
  if (error || !data.user) {
    throw new Error(`signUp failed for ${email}: ${error?.message ?? "no user returned"}`);
  }
  // signUp returns a session when email confirmation is off. If the project flips
  // confirmation on (don't), this assertion documents the assumption.
  if (!data.session) {
    throw new Error(
      `signUp succeeded for ${email} but no session returned; ` +
        "is email confirmation enabled in supabase/config.toml?",
    );
  }
  return { client, userId: data.user.id, email };
}

describe.skipIf(!RUN)("multi-user RLS isolation (integration)", () => {
  let userA: TestUser;
  let userB: TestUser;
  // adminUser is a third real user promoted to app_role='admin' via service-role.
  // is_admin() (squashed_baseline.sql:1716) reads app_role from the profiles table at
  // query time, so the promotion takes effect for adminUser's existing session without
  // re-minting the JWT. This gives us the admin-POSITIVE half of audit_logs RLS.
  let adminUser: TestUser;
  let admin: SupabaseClient;

  // Fixture row IDs we insert via service-role; cleaned up in afterAll.
  const notificationIds: string[] = [];
  const auditLogIds: string[] = [];

  beforeAll(async () => {
    admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    [userA, userB, adminUser] = await Promise.all([
      createTestUser("a"),
      createTestUser("b"),
      createTestUser("admin"),
    ]);
    // Promote the third user to admin via service-role (bypasses RLS on profiles).
    const { error: promoteErr } = await admin
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", adminUser.userId);
    if (promoteErr) {
      throw new Error(`failed to promote admin test user: ${promoteErr.message}`);
    }
  });

  afterAll(async () => {
    // Best-effort cleanup. We use service-role to bypass RLS on the tables we seeded.
    if (notificationIds.length > 0) {
      await admin
        .from("notifications")
        .delete()
        .in("id", notificationIds)
        .then(
          () => undefined,
          () => undefined,
        );
    }
    if (auditLogIds.length > 0) {
      await admin
        .from("audit_logs")
        .delete()
        .in("id", auditLogIds)
        .then(
          () => undefined,
          () => undefined,
        );
    }
    // Delete the auth.users we created. Cascades to profiles.
    for (const u of [userA, userB, adminUser]) {
      if (u?.userId) {
        await admin.auth.admin.deleteUser(u.userId).catch(() => undefined);
      }
    }
  });

  describe("profiles SELECT", () => {
    it("User A can see their own profile row", async () => {
      const { data, error } = await userA.client
        .from("profiles")
        .select("id, email")
        .eq("id", userA.userId);

      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(data?.[0]?.id).toBe(userA.userId);
    });

    it("User B cannot see User A's profile row (RLS filters silently)", async () => {
      // RLS returns 0 rows, NOT an error. This is the canonical "silent filter" pattern.
      const { data, error } = await userB.client
        .from("profiles")
        .select("id, email")
        .eq("id", userA.userId);

      expect(error).toBeNull();
      expect(data).toEqual([]);
    });
  });

  describe("notifications SELECT", () => {
    it("User B cannot see notifications owned by User A", async () => {
      // Seed via service-role (notifications has no client INSERT policy; only
      // `bulk_insert_notifications` RPC writes, gated to service_role).
      const { data: seeded, error: seedErr } = await admin
        .from("notifications")
        .insert({
          user_id: userA.userId,
          title: "User A only",
          body: "RLS isolation fixture",
          type: "system",
        })
        .select("id")
        .single();

      expect(seedErr).toBeNull();
      if (seeded?.id) notificationIds.push(seeded.id);

      // User A sees the row.
      const { data: aRows, error: aErr } = await userA.client
        .from("notifications")
        .select("id, user_id")
        .eq("user_id", userA.userId);
      expect(aErr).toBeNull();
      expect(aRows?.length ?? 0).toBeGreaterThanOrEqual(1);

      // User B does not.
      const { data: bRows, error: bErr } = await userB.client
        .from("notifications")
        .select("id, user_id")
        .eq("user_id", userA.userId);
      expect(bErr).toBeNull();
      expect(bRows).toEqual([]);
    });
  });

  describe("audit_logs SELECT (admin-only)", () => {
    it("Non-admin users (both A and B) cannot read any audit_logs row", async () => {
      // Seed a sentinel via service-role.
      const { data: seeded, error: seedErr } = await admin
        .from("audit_logs")
        .insert({
          user_id: userA.userId,
          action: "rls.test",
          entity_type: "profile",
          entity_id: userA.userId,
        })
        .select("id")
        .single();
      expect(seedErr).toBeNull();
      if (seeded?.id) auditLogIds.push(seeded.id);

      // Both fresh users default to app_role = 'standard' (non-admin). Each gets 0 rows.
      const [{ data: aRows, error: aErr }, { data: bRows, error: bErr }] = await Promise.all([
        userA.client.from("audit_logs").select("id").limit(5),
        userB.client.from("audit_logs").select("id").limit(5),
      ]);

      expect(aErr).toBeNull();
      expect(bErr).toBeNull();
      expect(aRows).toEqual([]);
      expect(bRows).toEqual([]);
    });

    it("An admin user CAN read audit_logs rows (admin-positive case)", async () => {
      // Seed a sentinel via service-role so there is at least one row to read.
      const { data: seeded, error: seedErr } = await admin
        .from("audit_logs")
        .insert({
          user_id: adminUser.userId,
          action: "rls.admin-positive",
          entity_type: "profile",
          entity_id: adminUser.userId,
        })
        .select("id")
        .single();
      expect(seedErr).toBeNull();
      if (seeded?.id) auditLogIds.push(seeded.id);

      // The promoted admin passes the audit_logs_select_admin policy (is_admin() = true)
      // and reads rows. This is the positive complement to the standard-user 0-rows case
      // above: without it, a policy that silently denied admins too would pass undetected.
      const { data: adminRows, error: adminErr } = await adminUser.client
        .from("audit_logs")
        .select("id")
        .limit(5);

      expect(adminErr).toBeNull();
      expect(adminRows?.length ?? 0).toBeGreaterThanOrEqual(1);
    });
  });

  describe("legal_pages SELECT (public when published)", () => {
    // Schema reality (ADR-0068): legal_pages.slug has CHECK (slug IN ('terms','privacy'))
    // + UNIQUE, and seed.sql ships BOTH rows is_published=true. We cannot INSERT arbitrary
    // fixture slugs, so we toggle the seeded 'privacy' row to unpublished to get one row of
    // each state, assert the RLS filter, then restore. 'terms' is the published control.
    // Restore runs in afterEach (not afterAll) so the seeded invariant is repaired even if
    // the assertion throws mid-test. Tension with test-data-management (shared-row mutation)
    // is accepted here: INSERT is blocked by the CHECK; the canonical per-policy proof would
    // be a separate pgTAP layer (global/testing-strategy two-layer RLS).
    afterEach(async () => {
      await admin
        .from("legal_pages")
        .update({ is_published: true, published_at: new Date().toISOString() })
        .eq("slug", "privacy")
        .then(
          () => undefined,
          () => undefined,
        );
    });

    it("Authenticated users see published rows and not unpublished ones", async () => {
      // Toggle the seeded 'privacy' row to unpublished via service-role (bypasses RLS).
      const { error: draftErr } = await admin
        .from("legal_pages")
        .update({ is_published: false })
        .eq("slug", "privacy");
      expect(draftErr).toBeNull();

      // User B (any authed user) sees only the published row ('terms'), not the unpublished
      // one ('privacy'). RLS policy: is_published = true AND deleted_at IS NULL.
      const { data, error } = await userB.client
        .from("legal_pages")
        .select("slug, is_published")
        .in("slug", ["terms", "privacy"]);

      expect(error).toBeNull();
      const slugs = (data ?? []).map((r) => r.slug).sort();
      expect(slugs).toEqual(["terms"]);
    });
  });

  describe("profiles UPDATE (cross-user attempt)", () => {
    it("User B UPDATE on User A's row returns 0 rows and leaves data untouched", async () => {
      // Snapshot User A's row via service-role so we can compare before/after.
      const { data: before } = await admin
        .from("profiles")
        .select("first_name, last_name")
        .eq("id", userA.userId)
        .single();

      const tampered = `tampered-${RUN_ID}`;

      // User B attempts the privilege escalation. Per ADR-0072 (RLS silent failures),
      // PostgREST returns 200 with `data: []` rather than an error. The assertion that
      // matters is the row content after the call, NOT the error field.
      const { data: updated, error: updErr } = await userB.client
        .from("profiles")
        .update({ first_name: tampered })
        .eq("id", userA.userId)
        .select("first_name");

      expect(updErr).toBeNull();
      expect(updated ?? []).toEqual([]);

      const { data: after } = await admin
        .from("profiles")
        .select("first_name, last_name")
        .eq("id", userA.userId)
        .single();

      // Row is untouched: first_name did NOT become `tampered`.
      expect(after?.first_name).toBe(before?.first_name);
      expect(after?.first_name).not.toBe(tampered);
    });
  });
});
