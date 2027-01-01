import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { WORKSPACE_ROLES, type WorkspaceRole } from "@repo/types/auth";
import { rolesManagedBy } from "@/lib/workspaces/workspace-roles";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createWorkspace, workspaceRoleOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { createSignedInPerson } from "@/tests/utils/test-person";
import { changeMemberRole, renameWorkspace } from "@/tests/utils/versioned-edits";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const CALLERS = ["owner", "admin", "member"] as const;
type Caller = (typeof CALLERS)[number];
type Person = Caller | "target";

const WITHIN_REACH: Record<Caller, readonly WorkspaceRole[]> = {
  owner: ["owner", "admin", "member"],
  admin: ["admin", "member"],
  member: [],
};

function outcome({ error }: { error: { code: string; message: string } | null }) {
  if (!error) return "done";
  return ["42501", "28000"].includes(error.code) ? "refused" : `${error.code} ${error.message}`;
}

const managesAny = (caller: Caller) => (WITHIN_REACH[caller].length > 0 ? "done" : "refused");
const reaches = (caller: Caller, ...workspaceRoles: WorkspaceRole[]) =>
  workspaceRoles.every((workspaceRole) => WITHIN_REACH[caller].includes(workspaceRole))
    ? "done"
    : "refused";

describe.skipIf(!RUN)("who may manage which Workspace Role (integration)", () => {
  const service = serviceClient();
  const clients = new Map<Person, SupabaseClient>();
  const ids = new Map<Person, string>();
  const guestEmail = `guest-${randomUUID()}@example.test`;
  let workspaceId: string;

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

  const invite = (caller: Caller, workspaceRole: WorkspaceRole) =>
    clientOf(caller).rpc("invite_to_workspace", {
      p_workspace_id: workspaceId,
      p_email: guestEmail,
      p_workspace_role: workspaceRole,
    });

  async function forgetInvitations() {
    const { error } = await service
      .from("workspace_invitations")
      .delete()
      .eq("workspace_id", workspaceId);
    if (error) throw new Error(`could not clear invitations: ${error.message}`);
  }

  async function pendingInvitation(workspaceRole: WorkspaceRole): Promise<string> {
    const { data, error } = await invite("owner", workspaceRole);
    if (error) throw new Error(`invitation fixture failed: ${error.message}`);
    return data.id;
  }

  beforeAll(async () => {
    workspaceId = await createWorkspace(service, "Who manages whom");
    for (const name of [...CALLERS, "target"] as const) {
      const person = await createSignedInPerson(service, `manages-${name}`);
      ids.set(name, person.id);
      clients.set(name, person.client);
    }
    for (const caller of CALLERS) {
      await setMembership(service, workspaceId, idOf(caller), caller);
    }
  });

  beforeEach(forgetInvitations);

  afterAll(async () => {
    await deleteTestColleagues(service, [...ids.values()]);
    await service.from("workspaces").delete().eq("id", workspaceId);
  });

  it.each(WORKSPACE_ROLES)("the app offers what the database lets %s give", (workspaceRole) => {
    const managed = runSqlLocally(
      `select to_json(private.workspace_roles_managed_by('${workspaceRole}'))`,
    );
    expect(JSON.parse(managed)).toEqual(rolesManagedBy(workspaceRole));
  });

  describe.each(CALLERS)("%s", (caller) => {
    it.each(WORKSPACE_ROLES)("changes the role of a person who is %s", async (current) => {
      for (const next of WORKSPACE_ROLES) {
        await setMembership(service, workspaceId, idOf("target"), current);
        const change = await changeMemberRole(service, clientOf(caller), {
          workspaceId,
          userId: idOf("target"),
          newRole: next,
        });
        const expected = reaches(caller, current, next);
        expect({ next, outcome: outcome(change) }).toEqual({ next, outcome: expected });
        expect(await workspaceRoleOf(service, workspaceId, idOf("target"))).toBe(
          expected === "done" ? next : current,
        );
      }
    });

    it.each(WORKSPACE_ROLES)("removes a person who is %s", async (current) => {
      await setMembership(service, workspaceId, idOf("target"), current);
      const removal = await clientOf(caller).rpc("remove_workspace_member", {
        p_workspace_id: workspaceId,
        p_user_id: idOf("target"),
      });
      expect(outcome(removal)).toBe(reaches(caller, current));
    });

    it.each(WORKSPACE_ROLES)("invites a person as %s", async (workspaceRole) => {
      expect(outcome(await invite(caller, workspaceRole))).toBe(reaches(caller, workspaceRole));
    });

    it.each(WORKSPACE_ROLES)("replaces an invitation that gives %s", async (workspaceRole) => {
      await pendingInvitation(workspaceRole);
      expect(outcome(await invite(caller, "member"))).toBe(
        reaches(caller, workspaceRole, "member"),
      );
    });

    it.each(WORKSPACE_ROLES)("revokes an invitation that gives %s", async (workspaceRole) => {
      const revocation = await clientOf(caller).rpc("revoke_workspace_invitation", {
        p_workspace_id: workspaceId,
        p_invitation_id: await pendingInvitation(workspaceRole),
      });
      expect(outcome(revocation)).toBe(reaches(caller, workspaceRole));
    });

    it("renames the Workspace and sees its invitations", async () => {
      const client = clientOf(caller);
      const rename = await renameWorkspace(service, client, workspaceId, `By ${caller}`);
      expect(outcome(rename)).toBe(managesAny(caller));
      const invitations = await client.rpc("get_workspace_invitations", {
        p_workspace_id: workspaceId,
      });
      expect(outcome(invitations)).toBe(managesAny(caller));
    });
  });
});
