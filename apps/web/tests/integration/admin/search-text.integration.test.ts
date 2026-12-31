import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestColleagues, deleteTestUser } from "@/tests/utils/delete-test-user";
import { ownOrganizationId } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const FULL_WIDTH_WILDCARDS = ["search\uff05example", "search\uff3ftext"];

describe.skipIf(!RUN)("the text of a search (integration)", () => {
  const service = serviceClient();
  let admin: TestPerson;
  let orgId: string;

  beforeAll(async () => {
    admin = await createSignedInPerson(service, "search-text");
    orgId = await ownOrganizationId(admin.client);
    await setProfile(service, admin.id, {
      app_role: "admin",
      first_name: "Zoë",
      last_name: `Peterson ${admin.id}`,
    });
  });

  afterAll(async () => {
    await deleteTestUser(service, admin.id);
  });

  it("puts the User with the exact address first, whatever the order of the list", async () => {
    const longer = await Promise.all(
      ["a", "b", "z"].map((start) =>
        createSignedInPerson(service, "longer-address", `${start}.${admin.email}`),
      ),
    );
    try {
      for (const p_sort_dir of ["asc", "desc"]) {
        const { data, error } = await admin.client.rpc("get_admin_users", {
          p_page_size: 1,
          p_search: ` ${admin.email.toUpperCase()} `,
          p_sort_by: "email",
          p_sort_dir,
        });
        expect(error).toBeNull();
        expect(data).toMatchObject({ total: 4, data: [{ email: admin.email }] });
      }
    } finally {
      await deleteTestColleagues(
        service,
        longer.map(({ id }) => id),
      );
    }
  });

  const search = {
    get_admin_users: (text: string | null) =>
      admin.client.rpc("get_admin_users", { p_search: text }),
    get_organization_members: (text: string | null) =>
      admin.client.rpc("get_organization_members", { p_org_id: orgId, p_search: text }),
    get_admin_audit_logs: (text: string | null) =>
      admin.client.rpc("get_admin_audit_logs", { p_search: text }),
  };

  describe.each(Object.entries(search))("%s", (_name, find) => {
    it.each(FULL_WIDTH_WILDCARDS)("takes no wildcard from %s", async (text) => {
      const { data, error } = await find(text);
      expect(error).toBeNull();
      expect(data.data).toEqual([]);
    });

    it("finds a person by first and last name together", async () => {
      const { data, error } = await find(`zoe peterson ${admin.id}`);
      expect(error).toBeNull();
      expect(data.data).not.toEqual([]);
    });

    it.each([null, "", "  "])("returns every row for %j", async (text) => {
      const { data, error } = await find(text);
      expect(error).toBeNull();
      expect(data.data).not.toEqual([]);
    });
  });
});
