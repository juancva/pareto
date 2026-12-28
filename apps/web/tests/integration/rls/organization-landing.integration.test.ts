// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import {
  createOrganization,
  orgRoleOf,
  ownOrganizationId,
  publicIdOf,
  setMembership,
} from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { updateMyProfile } from "@/tests/utils/versioned-edits";
import { commitOnceSomeoneWaits, isHoldingItsLocks } from "@/tests/utils/run-sql";
import { createSignedInPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("the organization a person lands on (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const organizationIds: string[] = [];
  const userIds: string[] = [];
  let client: SupabaseClient;
  let userId: string;

  beforeEach(async () => {
    const person = await createSignedInPerson(service, "landing");
    await service.from("profiles").update({ first_name: "Ada" }).eq("id", person.id);
    client = person.client;
    userId = person.id;
    userIds.push(userId);
  });

  afterAll(async () => {
    await deleteTestColleagues(service, userIds);
    await service.from("organizations").delete().in("id", organizationIds);
    await service.from("organizations").delete().in("created_by", userIds);
  });

  async function createShared() {
    const id = await createOrganization(service, "Shared");
    organizationIds.push(id);
    return id;
  }
  const publicId = (id: string) => publicIdOf(service, "organizations", id);

  async function land(lastVisited?: string) {
    const { data, error } = await client.rpc("open_my_organization", {
      p_last_visited: lastVisited,
    });
    expect(error).toBeNull();
    return data as string | null;
  }

  async function membershipCount() {
    const { count } = await service
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    return count;
  }

  it("creates an own organization on the first visit, not at sign-up", async () => {
    expect(await membershipCount()).toBe(0);
    const own = await ownOrganizationId(client);
    expect(await orgRoleOf(service, own, userId)).toBe("owner");
    const { data } = await client.from("organizations").select("name").eq("id", own).single();
    expect(data?.name).toBe("Ada's organization");
    expect(await land()).toBe(await publicId(own));
  });

  it("creates only one when two first visits happen at once", async () => {
    const id = randomUUID();
    organizationIds.push(id);
    const otherVisit = commitOnceSomeoneWaits(`
      select 1 from public.profiles where id = '${userId}' for no key update;
      insert into public.organizations (id, name) values ('${id}', 'First');
      insert into public.organization_members (organization_id, user_id, org_role)
      values ('${id}', '${userId}', 'owner')
    `);
    const [landing] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => land()),
      otherVisit,
    ]);
    expect(landing).toBe(await publicId(id));
    expect(await membershipCount()).toBe(1);
  });

  it("waits for an invitation that is being accepted, and creates nothing", async () => {
    const shared = await createShared();
    const accepting = commitOnceSomeoneWaits(`
      insert into public.organization_members (organization_id, user_id, org_role)
      values ('${shared}', '${userId}', 'member')
    `);
    const [landing] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => land()),
      accepting,
    ]);
    expect(landing).toBe(await publicId(shared));
    expect(await membershipCount()).toBe(1);
  });

  it("creates nothing for a person deactivated while they enter", async () => {
    const deactivation = commitOnceSomeoneWaits(`
      set local app.bypass_columns = 'is_active,deactivated_at';
      update public.profiles set is_active = false, deactivated_at = now() where id = '${userId}'
    `);
    const [landing] = await Promise.all([
      vi
        .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
        .then(() => client.rpc("open_my_organization")),
      deactivation,
    ]);
    expect(landing.error?.code).toBe("28000");
    expect(await membershipCount()).toBe(0);
  });

  it("opens the last one visited while the person still belongs to it", async () => {
    const own = await land();
    const shared = await createShared();
    await setMembership(service, shared, userId, "member");
    const sharedPublicId = await publicId(shared);
    expect(await land(sharedPublicId)).toBe(sharedPublicId);

    await service
      .from("organizations")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", shared);
    expect(await land(sharedPublicId)).toBe(own);
    expect(await land(await publicId(await createShared()))).toBe(own);
    expect(await land(shared)).toBe(own);
  });

  it("creates nothing for a person who joined another organization first", async () => {
    const shared = await createShared();
    await setMembership(service, shared, userId, "member");
    expect(await land()).toBe(await publicId(shared));
    expect(await membershipCount()).toBe(1);
  });

  it("answers nothing, and creates nothing, for a person who left them all", async () => {
    await setMembership(service, await createShared(), userId, "member");
    await service
      .from("organization_members")
      .update({ deleted_at: new Date().toISOString() })
      .eq("user_id", userId);
    expect(await land()).toBeNull();
    expect(await membershipCount()).toBe(1);
  });

  it("keeps the organization name when the person changes their own", async () => {
    const own = await ownOrganizationId(client);
    const { error } = await updateMyProfile(client, { p_first_name: "Grace" });
    expect(error).toBeNull();
    const { data } = await client.from("organizations").select("name").eq("id", own).single();
    expect(data?.name).toBe("Ada's organization");
  });

  it("lets a member see the people, and nobody from outside", async () => {
    const shared = await createShared();
    const people = () => client.rpc("get_organization_members", { p_org_id: shared });
    expect((await people()).error?.code).toBe("42501");
    await setMembership(service, shared, userId, "member");
    expect((await people()).data).toMatchObject({ total: 1 });
    await service
      .from("organizations")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", shared);
    expect((await people()).error?.code).toBe("42501");
  });
});
