// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const PASSWORD = "Ab12345678.";
const EXPIRES_IN_MS = 300;

interface Person {
  id: string;
  email: string;
  client: SupabaseClient;
}

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("time and sign-in changes, which send no notice (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const userIds: string[] = [];
  let organizationId: string;
  let appAdmin: Person;
  let inviter: Person;
  let invited: Person;

  async function signIn(email: string) {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
    if (error) throw error;
    return client;
  }

  async function signUp(name: string): Promise<Person> {
    const email = `unannounced-${name}-${randomUUID()}@example.com`;
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
    });
    if (error) throw error;
    userIds.push(data.user.id);
    return { id: data.user.id, email, client: await signIn(email) };
  }

  beforeAll(async () => {
    organizationId = await createOrganization(service, "Unannounced");
    [appAdmin, inviter, invited] = await Promise.all([
      signUp("admin"),
      signUp("inviter"),
      signUp("invited"),
    ]);
    const { error } = await service
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", appAdmin.id);
    if (error) throw error;
    await setMembership(service, organizationId, appAdmin.id, "owner");
    await setMembership(service, organizationId, inviter.id, "admin");
  });

  afterAll(async () => {
    await deleteTestColleagues(service, userIds);
    const { error } = await service.from("organizations").delete().eq("id", organizationId);
    if (error) throw error;
  });

  async function invite(): Promise<string> {
    const { data, error } = await inviter.client.rpc("invite_to_organization", {
      p_org_id: organizationId,
      p_email: invited.email,
      p_org_role: "member",
    });
    if (error) throw error;
    return data.code;
  }

  const refusalOf = async (code: string) =>
    (await invited.client.rpc("get_my_invitation", { p_code: code })).error?.code;

  async function canBeUsed(): Promise<boolean[]> {
    const { data, error } = await appAdmin.client.rpc("get_organization_invitations", {
      p_org_id: organizationId,
    });
    if (error) throw error;
    return data.map(({ is_usable }: { is_usable: boolean }) => is_usable);
  }

  async function lastSignInOf({ email }: Person): Promise<number> {
    const { data, error } = await appAdmin.client.rpc("get_admin_users", { p_search: email });
    if (error) throw error;
    return Date.parse(data.data[0].last_sign_in_at);
  }

  const databaseTime = () => runSqlLocally("select timezone('utc', clock_timestamp())");
  const tablesAnnouncedSince = (start: string): string[] =>
    JSON.parse(
      runSqlLocally(`
        select coalesce(json_agg(distinct payload->>'table'), '[]') from realtime.messages
        where event = 'table_changed' and inserted_at >= '${start}'`),
    );

  it("closes an invitation at the next read after it expires, with nobody writing", async () => {
    const code = await invite();
    const expiresAt = new Date(Date.now() + EXPIRES_IN_MS);
    const { error } = await service
      .from("organization_invitations")
      .update({ expires_at: expiresAt.toISOString() })
      .eq("organization_id", organizationId);
    expect(error).toBeNull();
    const start = databaseTime();
    expect(await refusalOf(code)).toBeUndefined();
    expect(await canBeUsed()).toEqual([true]);

    await expect.poll(() => refusalOf(code), { timeout: 5_000, interval: 50 }).toBe("INV01");
    expect(await canBeUsed()).toEqual([false]);
    expect(tablesAnnouncedSince(start)).toEqual([]);
  });

  it("shows a sign-in in the admin users list at its next read", async () => {
    const before = await lastSignInOf(invited);
    const start = databaseTime();
    await signIn(invited.email);
    expect(await lastSignInOf(invited)).toBeGreaterThan(before);
    expect(tablesAnnouncedSince(start)).not.toContain("profiles");
  });

  it("refuses the next read of a session that was closed on the server", async () => {
    const otherBrowser = await signIn(invited.email);
    expect((await invited.client.rpc("get_my_profile")).error).toBeNull();
    const start = databaseTime();
    expect((await otherBrowser.auth.signOut({ scope: "others" })).error).toBeNull();
    expect((await invited.client.rpc("get_my_profile")).error?.code).toBe("28000");
    expect(tablesAnnouncedSince(start)).toEqual([]);
    invited.client = otherBrowser;
  });

  it("closes an invitation at the next read after its inviter can no longer sign in", async () => {
    const code = await invite();
    expect(await refusalOf(code)).toBeUndefined();
    const start = databaseTime();
    const { error } = await service.auth.admin.updateUserById(inviter.id, { ban_duration: "1h" });
    expect(error).toBeNull();
    expect(await refusalOf(code)).toBe("INV01");
    expect(await canBeUsed()).toEqual([false]);
    expect(tablesAnnouncedSince(start)).toEqual([]);
  });
});
