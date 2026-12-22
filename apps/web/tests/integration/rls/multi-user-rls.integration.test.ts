import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

interface TestUser {
  client: SupabaseClient;
  userId: string;
  email: string;
}

async function createTestUser(label: string): Promise<TestUser> {
  const email = `rls-${label}-${RUN_ID}@example.com`;
  const password = "Ab12345678.";
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signUp({ email, password });
  if (error || !data.user) {
    throw new Error(`signUp failed for ${email}: ${error?.message ?? "no user returned"}`);
  }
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
  let adminUser: TestUser;
  let admin: SupabaseClient;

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
    const { error: promoteErr } = await admin
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", adminUser.userId);
    if (promoteErr) {
      throw new Error(`failed to promote admin test user: ${promoteErr.message}`);
    }
  });

  afterAll(async () => {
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
    for (const u of [userA, userB, adminUser]) {
      await deleteTestUser(admin, u?.userId);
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
      const { data, error } = await userB.client
        .from("profiles")
        .select("id, email")
        .eq("id", userA.userId);

      expect(error).toBeNull();
      expect(data).toEqual([]);
    });
  });

  describe("audit_logs SELECT (admin-only)", () => {
    it("Non-admin users (both A and B) cannot read any audit_logs row", async () => {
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

      const { data: adminRows, error: adminErr } = await adminUser.client
        .from("audit_logs")
        .select("id")
        .limit(5);

      expect(adminErr).toBeNull();
      expect(adminRows?.length ?? 0).toBeGreaterThanOrEqual(1);
    });
  });

  describe("legal_pages SELECT (public when published)", () => {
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
      const { error: draftErr } = await admin
        .from("legal_pages")
        .update({ is_published: false })
        .eq("slug", "privacy");
      expect(draftErr).toBeNull();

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
    it("User B UPDATE on User A's row is refused and leaves data untouched", async () => {
      const { data: before } = await admin
        .from("profiles")
        .select("first_name, last_name")
        .eq("id", userA.userId)
        .single();

      const tampered = `tampered-${RUN_ID}`;

      const { data: updated, error: updErr } = await userB.client
        .from("profiles")
        .update({ first_name: tampered })
        .eq("id", userA.userId)
        .select("first_name");

      expect(updErr?.code).toBe("42501");
      expect(updated).toBeNull();

      const { data: after } = await admin
        .from("profiles")
        .select("first_name, last_name")
        .eq("id", userA.userId)
        .single();

      expect(after?.first_name).toBe(before?.first_name);
      expect(after?.first_name).not.toBe(tampered);
    });
  });
});
