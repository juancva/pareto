import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { ownWorkspaceId, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const RUN_ID = randomUUID().slice(0, 8);
const LARGEST_INTEGER = 2_147_483_647;

interface Page {
  data: { email: string }[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

describe.skipIf(!RUN)("offset pages past the end (integration)", () => {
  const service = serviceClient();
  const people: TestPerson[] = [];
  let emails: string[];
  let caller: SupabaseClient;
  let workspaceId: string;

  beforeAll(async () => {
    for (const letter of ["a", "b", "c"]) {
      const person = await createSignedInPerson(service, `${letter}-past-end-${RUN_ID}`);
      await setProfile(service, person.id, { first_name: `${letter}a` });
      people.push(person);
    }
    emails = people.map(({ email }) => email);
    const admin = people[0]!;
    caller = admin.client;
    await setProfile(service, admin.id, { app_role: "admin" });
    workspaceId = await ownWorkspaceId(caller);
    for (const { id } of people) await setMembership(service, workspaceId, id, "owner");
  });

  afterAll(async () => {
    for (const { id } of people) await deleteTestUser(service, id);
  });

  const lists = {
    get_admin_users: (page: number, search = RUN_ID) =>
      caller.rpc("get_admin_users", {
        p_page: page,
        p_page_size: 2,
        p_search: search,
        p_sort_by: "email",
        p_sort_dir: "asc",
      }),
    get_workspace_members: (page: number, search = RUN_ID) =>
      caller.rpc("get_workspace_members", {
        p_workspace_id: workspaceId,
        p_page: page,
        p_page_size: 2,
        p_search: search,
      }),
  };

  describe.each(Object.entries(lists))("%s", (_name, list) => {
    async function load(page: number, search?: string) {
      const { data, error } = await list(page, search);
      expect(error).toBeNull();
      const { data: rows, ...envelope } = data as Page;
      return { emails: rows.map((row) => row.email), ...envelope };
    }

    it("returns the pages that exist", async () => {
      expect(await load(1)).toEqual({
        emails: emails.slice(0, 2),
        total: 3,
        page: 1,
        page_size: 2,
        total_pages: 2,
      });
    });

    it.each([3, LARGEST_INTEGER])("returns the last page for page %i", async (page) => {
      expect(await load(page)).toEqual({
        emails: emails.slice(2),
        total: 3,
        page: 2,
        page_size: 2,
        total_pages: 2,
      });
    });

    it("finds a name with accents when the search has none, and the opposite", async () => {
      const names = { first_name: `Bé${RUN_ID}`, last_name: `Pena${RUN_ID}` };
      await setProfile(service, people[1]!.id, names);
      for (const search of [`be${RUN_ID}`, `PEÑA${RUN_ID}`]) {
        expect((await load(1, search)).emails).toEqual([emails[1]]);
      }
    });

    it("returns one empty page when nothing matches", async () => {
      expect(await load(4, `${RUN_ID}-nobody`)).toEqual({
        emails: [],
        total: 0,
        page: 1,
        page_size: 2,
        total_pages: 1,
      });
    });
  });
});
