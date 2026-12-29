import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("multi-user RLS isolation (integration)", () => {
  let userA: TestPerson;
  let userB: TestPerson;
  let adminUser: TestPerson;
  const admin = serviceClient();

  beforeAll(async () => {
    [userA, userB, adminUser] = await Promise.all([
      createSignedInPerson(admin, "rls-a"),
      createSignedInPerson(admin, "rls-b"),
      createSignedInPerson(admin, "rls-admin"),
    ]);
    const { error: promoteErr } = await admin
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", adminUser.id);
    if (promoteErr) {
      throw new Error(`failed to promote admin test user: ${promoteErr.message}`);
    }
  });

  afterAll(async () => {
    for (const u of [userA, userB, adminUser]) {
      await deleteTestUser(admin, u?.id);
    }
  });

  describe("profiles SELECT", () => {
    it("User A can see their own profile row", async () => {
      const { data, error } = await userA.client
        .from("profiles")
        .select("id, email")
        .eq("id", userA.id);

      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(data?.[0]?.id).toBe(userA.id);
    });

    it("User B cannot see User A's profile row (RLS filters silently)", async () => {
      const { data, error } = await userB.client
        .from("profiles")
        .select("id, email")
        .eq("id", userA.id);

      expect(error).toBeNull();
      expect(data).toEqual([]);
    });
  });

  it("hides the same privacy page after it becomes a draft", async () => {
    const visitor = visitorClient();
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
          .eq("id", userA.id)
          .single();
        expect(error).toBeNull();
        expect(data).not.toBeNull();
        return data;
      };
      const before = await readProfile();
      const tampered = `tampered-${userB.id}`;

      const { data: updated, error: updErr } = await userB.client
        .from("profiles")
        .update({ first_name: tampered })
        .eq("id", userA.id)
        .select("first_name");

      expect(updErr?.code).toBe("42501");
      expect(updated).toBeNull();

      const after = await readProfile();
      expect(after).toEqual(before);
      expect(after?.first_name).not.toBe(tampered);
    });
  });
});
