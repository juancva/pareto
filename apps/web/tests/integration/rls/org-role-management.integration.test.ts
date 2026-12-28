// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ORG_ROLES, type OrgRole } from "@repo/types/auth";
import { rolesManagedBy } from "@/lib/organizations/org-roles";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, orgRoleOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson } from "@/tests/utils/test-person";
import { changeMemberRole, renameOrganization } from "@/tests/utils/versioned-edits";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const CALLERS = [
  "owner",
  "admin",
  "member",
  "nonMember",
  "appAdmin",
  "deactivatedOwner",
  "signedOut",
] as const;
type Caller = (typeof CALLERS)[number];
type Person = Caller | "target";

const WITHIN_REACH: Record<Caller, readonly OrgRole[]> = {
  owner: ["owner", "admin", "member"],
  admin: ["admin", "member"],
  member: [],
  nonMember: [],
  appAdmin: [],
  deactivatedOwner: [],
  signedOut: [],
};

const MEMBERSHIPS: [Caller, OrgRole][] = [
  ["owner", "owner"],
  ["admin", "admin"],
  ["member", "member"],
  ["deactivatedOwner", "owner"],
];

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

function outcome({ error }: { error: { code: string; message: string } | null }) {
  if (!error) return "done";
  return ["42501", "28000"].includes(error.code) ? "refused" : `${error.code} ${error.message}`;
}

const managesAny = (caller: Caller) => (WITHIN_REACH[caller].length > 0 ? "done" : "refused");
const reaches = (caller: Caller, ...orgRoles: OrgRole[]) =>
  orgRoles.every((orgRole) => WITHIN_REACH[caller].includes(orgRole)) ? "done" : "refused";

describe.skipIf(!RUN)("who may manage which Org Role (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const clients = new Map<Person, SupabaseClient>();
  const ids = new Map<Person, string>();
  const guestEmail = `guest-${randomUUID()}@example.test`;
  let organizationId: string;

  function clientOf(caller: Caller) {
    const client = clients.get(caller);
    if (!client) throw new Error(`no client for ${caller}`);
    return client;
  }

  function idOf(person: Person) {
    const id = ids.get(person);
    if (!id) throw new Error(`no id for ${person}`);
    return id;
  }

  const invite = (caller: Caller, orgRole: OrgRole) =>
    clientOf(caller).rpc("invite_to_organization", {
      p_org_id: organizationId,
      p_email: guestEmail,
      p_org_role: orgRole,
    });

  async function forgetInvitations() {
    const { error } = await service
      .from("organization_invitations")
      .delete()
      .eq("organization_id", organizationId);
    if (error) throw new Error(`could not clear invitations: ${error.message}`);
  }

  async function pendingInvitation(orgRole: OrgRole): Promise<string> {
    const { data, error } = await invite("owner", orgRole);
    if (error) throw new Error(`invitation fixture failed: ${error.message}`);
    return data.id;
  }

  beforeAll(async () => {
    organizationId = await createOrganization(service, "Who manages whom");
    clients.set("signedOut", newClient(process.env.SUPABASE_PUBLISHABLE_KEY));
    const signedIn: Person[] = [...CALLERS.filter((name) => name !== "signedOut"), "target"];
    for (const name of signedIn) {
      const person = await createSignedInPerson(service, `manages-${name.toLowerCase()}`);
      ids.set(name, person.id);
      clients.set(name, person.client);
    }
    for (const [caller, orgRole] of MEMBERSHIPS) {
      await setMembership(service, organizationId, idOf(caller), orgRole);
    }
    const promoted = await service
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", idOf("appAdmin"));
    const paused = await service
      .from("profiles")
      .update({ is_active: false, deactivated_at: new Date().toISOString() })
      .eq("id", idOf("deactivatedOwner"));
    expect([promoted.error, paused.error]).toEqual([null, null]);
  });

  beforeEach(forgetInvitations);

  afterAll(async () => {
    await deleteTestColleagues(service, [...ids.values()]);
    await service.from("organizations").delete().eq("id", organizationId);
  });

  it.each(ORG_ROLES)("the app offers what the database lets %s give", async (orgRole) => {
    const { data, error } = await service.rpc("org_roles_managed_by", { p_org_role: orgRole });
    expect(error).toBeNull();
    expect(data).toEqual([...rolesManagedBy(orgRole)]);
  });

  describe.each(CALLERS)("%s", (caller) => {
    it.each(ORG_ROLES)("changes the role of a person who is %s", async (current) => {
      for (const next of ORG_ROLES) {
        await setMembership(service, organizationId, idOf("target"), current);
        const change = await changeMemberRole(service, clientOf(caller), {
          organizationId,
          userId: idOf("target"),
          newRole: next,
        });
        const expected = reaches(caller, current, next);
        expect({ next, outcome: outcome(change) }).toEqual({ next, outcome: expected });
        expect(await orgRoleOf(service, organizationId, idOf("target"))).toBe(
          expected === "done" ? next : current,
        );
      }
    });

    it.each(ORG_ROLES)("removes a person who is %s", async (current) => {
      await setMembership(service, organizationId, idOf("target"), current);
      const removal = await clientOf(caller).rpc("remove_organization_member", {
        p_org_id: organizationId,
        p_user_id: idOf("target"),
      });
      expect(outcome(removal)).toBe(reaches(caller, current));
    });

    it.each(ORG_ROLES)("invites a person as %s", async (orgRole) => {
      expect(outcome(await invite(caller, orgRole))).toBe(reaches(caller, orgRole));
    });

    it.each(ORG_ROLES)("replaces an invitation that gives %s", async (orgRole) => {
      await pendingInvitation(orgRole);
      expect(outcome(await invite(caller, "member"))).toBe(reaches(caller, orgRole, "member"));
    });

    it.each(ORG_ROLES)("revokes an invitation that gives %s", async (orgRole) => {
      const revocation = await clientOf(caller).rpc("revoke_organization_invitation", {
        p_org_id: organizationId,
        p_invitation_id: await pendingInvitation(orgRole),
      });
      expect(outcome(revocation)).toBe(reaches(caller, orgRole));
    });

    it("renames the Organization and sees its invitations", async () => {
      const client = clientOf(caller);
      const rename = await renameOrganization(service, client, organizationId, `By ${caller}`);
      expect(outcome(rename)).toBe(managesAny(caller));
      const invitations = await client.rpc("get_organization_invitations", {
        p_org_id: organizationId,
      });
      expect(outcome(invitations)).toBe(managesAny(caller));
      const { data } = await client.rpc("is_org_admin", { p_org_id: organizationId });
      expect(data ?? false).toBe(managesAny(caller) === "done");
    });
  });
});
