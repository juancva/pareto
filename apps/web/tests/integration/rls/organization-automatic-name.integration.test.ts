import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Ab12345678.";
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const AUTOMATIC_NAME = "Ada's organization";

interface TestUser {
  client: SupabaseClient;
  userId: string;
}

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("automatic organization name (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  let owner: TestUser;
  let colleague: TestUser;
  let orgId: string;

  async function createTestUser(label: string): Promise<TestUser> {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { data, error } = await client.auth.signUp({
      email: `org-name-${label}-${RUN_ID}@example.com`,
      password: PASSWORD,
    });
    if (error || !data.user) throw new Error(`signUp failed for ${label}: ${error?.message}`);
    return { client, userId: data.user.id };
  }

  async function setOrganization(values: Record<string, unknown>) {
    const { error } = await service.from("organizations").update(values).eq("id", orgId);
    if (error) throw new Error(`organization fixture failed: ${error.message}`);
  }

  async function joinAs(orgRole: "admin" | "member") {
    const { error } = await service
      .from("profiles")
      .update({ organization_id: orgId, org_role: orgRole })
      .eq("id", colleague.userId);
    if (error) throw new Error(`profile fixture failed: ${error.message}`);
  }

  async function organizationName() {
    const { data, error } = await service
      .from("organizations")
      .select("name")
      .eq("id", orgId)
      .single();
    if (error) throw new Error(`organization lookup failed: ${error.message}`);
    return data.name;
  }

  async function changeFirstName(user: TestUser, firstName: string) {
    const { data, error } = await user.client.rpc("update_my_profile", { p_first_name: firstName });
    expect(error).toBeNull();
    expect(data).toMatchObject({ id: user.userId, first_name: firstName });
  }

  beforeAll(async () => {
    owner = await createTestUser("owner");
    colleague = await createTestUser("colleague");
    const { data, error } = await service
      .from("profiles")
      .select("organization_id")
      .eq("id", owner.userId)
      .single();
    if (error) throw new Error(`owner lookup failed: ${error.message}`);
    orgId = data.organization_id;
  });

  beforeEach(() => setOrganization({ name: AUTOMATIC_NAME, is_name_custom: false }));

  afterAll(async () => {
    await deleteTestUser(service, colleague?.userId);
    await deleteTestUser(service, owner?.userId);
  });

  it.each(["member", "admin"] as const)(
    "stays the same when an organization %s changes their own name",
    async (orgRole) => {
      await joinAs(orgRole);
      await changeFirstName(colleague, "Grace");
      expect(await organizationName()).toBe(AUTOMATIC_NAME);
    },
  );

  it("follows the owner's first name", async () => {
    await changeFirstName(owner, "Lovelace");
    expect(await organizationName()).toBe("Lovelace's organization");
  });

  it("never replaces a name that somebody chose", async () => {
    await setOrganization({ name: "Analytical Engines", is_name_custom: true });
    await changeFirstName(owner, "Augusta");
    expect(await organizationName()).toBe("Analytical Engines");
  });
});
