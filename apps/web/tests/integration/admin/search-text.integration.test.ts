import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { ownWorkspaceId, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const PAGE_SIZE = 20;
const idsOf = (rows: { id: string }[]) => rows.map(({ id }) => id);
const FULL_WIDTH_WILDCARDS = ["search\uff05example", "search\uff3ftext"];

describe.skipIf(!RUN)("the text of a search (integration)", () => {
  const service = serviceClient();
  let admin: TestPerson;
  let colleague: TestPerson;
  let workspaceId: string;

  beforeAll(async () => {
    admin = await createSignedInPerson(service, "search-text");
    colleague = await createSignedInPerson(service, "colleague");
    workspaceId = await ownWorkspaceId(admin.client);
    await setMembership(service, workspaceId, colleague.id, "member");
    await setProfile(service, admin.id, {
      app_role: "admin",
      first_name: "Zoë",
      last_name: `Peterson ${admin.id}`,
    });
  });

  afterAll(async () => {
    await deleteTestColleagues(service, [admin.id, colleague.id]);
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
    get_workspace_members: (text: string | null) =>
      admin.client.rpc("get_workspace_members", { p_workspace_id: workspaceId, p_search: text }),
    get_admin_audit_logs: (text: string | null) =>
      admin.client.rpc("get_admin_audit_logs", { p_search: text }),
  };

  const readIds = async (rows: PromiseLike<{ data: { id: string }[] | null; error: unknown }>) => {
    const { data, error } = await rows;
    if (error || !data) throw new Error("expected rows not read", { cause: error });
    return idsOf(data);
  };
  const newestFirst = { ascending: false };
  const logs = () => service.from("audit_logs").select("id");
  const firstPageOf = (rows: ReturnType<typeof logs>) =>
    readIds(rows.order("created_at", newestFirst).order("id", newestFirst).limit(PAGE_SIZE));
  const everyRow = {
    get_admin_users: () =>
      readIds(
        service
          .from("profiles")
          .select("id")
          .is("deleted_at", null)
          .order("created_at", newestFirst)
          .order("id")
          .limit(PAGE_SIZE),
      ),
    get_workspace_members: async () => [colleague.id, admin.id],
    get_admin_audit_logs: () => firstPageOf(logs()),
  };
  const rowsOfTheAdmin = {
    get_admin_users: async () => [admin.id],
    get_workspace_members: async () => [admin.id],
    get_admin_audit_logs: () => firstPageOf(logs().eq("actor_id", admin.id)),
  };
  const names = ["get_admin_users", "get_workspace_members", "get_admin_audit_logs"] as const;

  describe.each(names)("%s", (name) => {
    const find = search[name];

    it.each(FULL_WIDTH_WILDCARDS)("takes no wildcard from %s", async (text) => {
      const { data, error } = await find(text);
      expect(error).toBeNull();
      expect(data.data).toEqual([]);
    });

    it("finds a person by first and last name together", async () => {
      const { data, error } = await find(`zoe peterson ${admin.id}`);
      expect(error).toBeNull();
      const expected = await rowsOfTheAdmin[name]();
      expect(expected).not.toEqual([]);
      expect(idsOf(data.data)).toEqual(expected);
    });

    it.each([null, "", "  "])("returns the first page of every row for %j", async (text) => {
      const { data, error } = await find(text);
      expect(error).toBeNull();
      expect(idsOf(data.data)).toEqual(await everyRow[name]());
    });
  });
});
