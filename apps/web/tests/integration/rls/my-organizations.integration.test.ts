// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const RUN_ID = randomUUID();

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("the organizations of a person (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const people: Record<string, { id: string; client: SupabaseClient }> = {};
  const organizationIds: string[] = [];
  let shared: string;

  const idOf = (name: string) => people[name]?.id ?? "";

  beforeAll(async () => {
    for (const name of ["ana", "ben", "outsider"]) {
      const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
      const { data, error } = await client.auth.signUp({
        email: `${name}-${RUN_ID}@example.com`,
        password: "Ab12345678.",
      });
      if (error || !data.user) throw new Error(`signUp failed: ${error?.message}`);
      people[name] = { id: data.user.id, client };
    }
  });

  beforeEach(async () => {
    shared = await createOrganization("Shared");
    await setMembership(service, shared, idOf("ana"), "owner");
    await setMembership(service, shared, idOf("ben"), "member");
  });

  afterAll(async () => {
    await deleteTestColleagues(
      service,
      Object.values(people).map(({ id }) => id),
    );
    await service.from("organizations").delete().in("id", organizationIds);
  });

  async function createOrganization(name: string) {
    const id = randomUUID();
    const { error } = await service
      .from("organizations")
      .insert({ id, name: `${name} ${id}`, slug: `list-${id}` });
    if (error) throw new Error(`organization fixture failed: ${error.message}`);
    organizationIds.push(id);
    return id;
  }

  async function listOf(name: string) {
    const { data, error } = await people[name]!.client.rpc("get_my_organizations");
    expect(error).toBeNull();
    return data as { id: string; name: string; org_role: string }[];
  }

  async function toldBy(change: () => PromiseLike<{ error: unknown }>) {
    const count = () =>
      new Map(
        runSqlLocally(
          "select topic, count(*) from realtime.messages where event = 'organizations_changed' group by topic",
        )
          .split("\n")
          .map((line) => line.split("|") as [string, string]),
      );
    const before = count();
    expect((await change()).error).toBeNull();
    const after = count();
    return Object.keys(people).filter((name) => {
      const topic = `user:${idOf(name)}:profile`;
      return after.get(topic) !== before.get(topic);
    });
  }

  const leave = (name: string) =>
    service
      .from("organization_members")
      .update({ deleted_at: new Date().toISOString() })
      .match({ organization_id: shared, user_id: idOf(name) });

  it("lists the current ones by name, each with the role in it", async () => {
    const first = await createOrganization("A first one");
    await setMembership(service, first, idOf("ben"), "admin");
    const list = await listOf("ben");
    expect(list[0]).toEqual({ id: first, name: `A first one ${first}`, org_role: "admin" });
    expect(list).toContainEqual({ id: shared, name: `Shared ${shared}`, org_role: "member" });
    expect(await listOf("outsider")).toEqual([]);
  });

  it("drops the ones left and the ones deleted", async () => {
    const other = await createOrganization("Other");
    await setMembership(service, other, idOf("ben"), "member");
    await leave("ben");
    await service
      .from("organizations")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", other);
    const ids = (await listOf("ben")).map(({ id }) => id);
    expect(ids).not.toContain(shared);
    expect(ids).not.toContain(other);
  });

  it.each([
    [
      "a new name",
      () => service.from("organizations").update({ name: "Renamed" }).eq("id", shared),
    ],
    [
      "a new role",
      () =>
        service
          .from("organization_members")
          .update({ org_role: "admin" })
          .match({ organization_id: shared, user_id: idOf("ben") }),
    ],
    ["a departure, with the person who left", () => leave("ben")],
  ])("tells the members, and nobody else, about %s", async (_change, change) => {
    expect(await toldBy(change)).toEqual(["ana", "ben"]);
  });

  it("tells the invited person too when an invitation changes", async () => {
    const { data } = await service.auth.admin.getUserById(idOf("outsider"));
    const invitation = {
      organization_id: shared,
      email: data.user!.email!,
      org_role: "member",
      code_hash: `\\x${randomUUID().replaceAll("-", "")}`,
      expires_at: new Date().toISOString(),
    };
    const invite = () => service.from("organization_invitations").insert(invitation);
    const revoke = () =>
      service
        .from("organization_invitations")
        .update({ revoked_at: new Date().toISOString() })
        .eq("organization_id", shared);
    expect(await toldBy(invite)).toEqual(["ana", "ben", "outsider"]);
    expect(await toldBy(revoke)).toEqual(["ana", "ben", "outsider"]);
  });

  it("tells the people invited when the members change, because the inviter may be one", async () => {
    const { data } = await service.auth.admin.getUserById(idOf("outsider"));
    await service.from("organization_invitations").insert({
      organization_id: shared,
      email: data.user!.email!,
      org_role: "member",
      code_hash: `\\x${randomUUID().replaceAll("-", "")}`,
      expires_at: new Date().toISOString(),
    });
    expect(await toldBy(() => leave("ben"))).toEqual(["ana", "ben", "outsider"]);
    await service.from("organization_invitations").delete().eq("organization_id", shared);
  });

  it("stays quiet when a name is saved without a change", async () => {
    const save = () => service.from("organizations").update({ name: "Same" }).eq("id", shared);
    await save();
    expect(await toldBy(save)).toEqual([]);
  });

  it("does not write to a deactivated member", async () => {
    const setActive = (active: boolean) =>
      runSqlLocally(`
        begin;
        set local app.bypass_columns = 'is_active,deactivated_at';
        update public.profiles
        set is_active = ${active}, deactivated_at = ${active ? "null" : "now()"}
        where id = '${idOf("ben")}';
        commit;
      `);
    await service
      .from("organization_members")
      .delete()
      .eq("user_id", idOf("ben"))
      .neq("organization_id", shared);
    setActive(false);
    const renamed = await toldBy(() =>
      service.from("organizations").update({ name: "While away" }).eq("id", shared),
    );
    const roleChanged = await toldBy(() =>
      service
        .from("organization_members")
        .update({ org_role: "admin" })
        .match({ organization_id: shared, user_id: idOf("ben") }),
    );
    setActive(true);
    expect([renamed, roleChanged]).toEqual([["ana"], ["ana"]]);
  });

  it.each([
    ["a new name", { first_name: "Benedict" }],
    ["a new photo", { avatar_url: "ben/photo.webp" }],
  ])("tells the colleagues of a person, and nobody else, about %s", async (_change, values) => {
    const save = () => service.from("profiles").update(values).eq("id", idOf("ben"));
    expect(await toldBy(save)).toEqual(["ana", "ben"]);
    expect(await toldBy(save)).toEqual([]);
  });

  it("tells each colleague once when many people change together", async () => {
    const noticesTo = (name: string) =>
      Number(
        runSqlLocally(
          `select count(*) from realtime.messages where event = 'organizations_changed' and topic = 'user:${idOf(name)}:profile'`,
        ),
      );
    const before = noticesTo("ana");
    const { error } = await service
      .from("profiles")
      .update({ last_name: "Together" })
      .in("id", [idOf("ana"), idOf("ben")]);
    expect(error).toBeNull();
    expect(noticesTo("ana") - before).toBe(1);
  });

  it("tells the colleagues when a person is deactivated", async () => {
    const setActive = (active: boolean) =>
      runSqlLocally(`
        begin;
        set local app.bypass_columns = 'is_active,deactivated_at';
        update public.profiles
        set is_active = ${active}, deactivated_at = ${active ? "null" : "now()"}
        where id = '${idOf("ben")}';
        commit;
      `);
    const told = await toldBy(async () => {
      setActive(false);
      return { error: null };
    });
    setActive(true);
    expect(told).toEqual(["ana"]);
  });

  it("carries no data in the notice", async () => {
    expect(
      runSqlLocally(
        "select distinct payload - 'id' from realtime.messages where event = 'organizations_changed'",
      ),
    ).toBe('{"event": "organizations_changed"}');
  });
});
