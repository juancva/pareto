import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("multi-user RLS isolation (integration)", () => {
  let person: TestPerson;
  const admin = serviceClient();

  beforeAll(async () => {
    person = await createSignedInPerson(admin, "rls-person");
  });

  afterAll(() => deleteTestUser(admin, person.id));

  it("hides the same privacy page after it becomes a draft", async () => {
    const visitor = visitorClient();
    const checkVisible = async (expected: string[]) => {
      for (const client of [visitor, person.client]) {
        const visible = [];
        for (const slug of ["privacy", "terms"]) {
          const { data, error } = await client.rpc("get_legal_page", { p_slug: slug });
          expect(error).toBeNull();
          if (data) visible.push(data.slug);
        }
        expect(visible).toEqual(expected);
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
});
