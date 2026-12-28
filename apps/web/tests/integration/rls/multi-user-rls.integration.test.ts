import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "@/tests/utils/suite-address";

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
  const email = `rls-${label}-${RUN_ID}@example.test`;
  const password = "Password123!";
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

  it("only an admin can read audit entries for themselves and another user", async () => {
    const entries = [userA, adminUser].map(({ userId }) => ({
      user_id: userId,
      action: "rls.test",
      entity_type: "profile",
      entity_id: userId,
    }));
    const stored = await admin.from("audit_logs").insert(entries).select("id");
    expect(stored.error).toBeNull();
    expect(stored.data).toHaveLength(2);
    const ids = stored.data?.map(({ id }) => id) ?? [];
    const read = ({ client }: TestUser) => client.from("audit_logs").select("id").in("id", ids);
    const [own, other, allowed] = await Promise.all([read(userA), read(userB), read(adminUser)]);
    expect(own.error).toBeNull();
    expect(other.error).toBeNull();
    expect(allowed.error).toBeNull();
    expect(own.data).toEqual([]);
    expect(other.data).toEqual([]);
    expect(allowed.data).toHaveLength(2);
    expect(allowed.data).toEqual(expect.arrayContaining(stored.data ?? []));
  });

  it("hides the same privacy page after it becomes a draft", async () => {
    const visitor = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const checkVisible = async (expected: string[]) => {
      for (const client of [visitor, userB.client]) {
        const { data, error } = await client
          .from("legal_pages")
          .select("slug")
          .in("slug", ["terms", "privacy"])
          .order("slug");
        expect(error).toBeNull();
        expect(data).toEqual(expected.map((slug) => ({ slug })));
      }
    };
    await checkVisible(["privacy", "terms"]);

    const setPublished = (isPublished: boolean) =>
      admin
        .from("legal_pages")
        .update({ is_published: isPublished })
        .eq("slug", "privacy")
        .select("is_published")
        .single();

    try {
      const draft = await setPublished(false);
      expect(draft.error).toBeNull();
      expect(draft.data).toEqual({ is_published: false });
      await checkVisible(["terms"]);
    } finally {
      const restored = await setPublished(true);
      expect(restored.error).toBeNull();
      expect(restored.data).toEqual({ is_published: true });
    }
  });

  describe("profiles UPDATE (cross-user attempt)", () => {
    it("User B UPDATE on User A's row is refused and leaves data untouched", async () => {
      const readProfile = async () => {
        const { data, error } = await admin
          .from("profiles")
          .select("first_name, last_name")
          .eq("id", userA.userId)
          .single();
        expect(error).toBeNull();
        expect(data).not.toBeNull();
        return data;
      };
      const before = await readProfile();
      const tampered = `tampered-${RUN_ID}`;

      const { data: updated, error: updErr } = await userB.client
        .from("profiles")
        .update({ first_name: tampered })
        .eq("id", userA.userId)
        .select("first_name");

      expect(updErr?.code).toBe("42501");
      expect(updated).toBeNull();

      const after = await readProfile();
      expect(after).toEqual(before);
      expect(after?.first_name).not.toBe(tampered);
    });
  });
});
