import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { ownOrganizationId, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { createSignedInPerson, setProfile } from "@/tests/utils/test-person";
import { serviceClient, visitorClient } from "../../utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";
const SAVED_EMAIL = `suite_${randomUUID()}`;
const NO_PERMISSION = "42501";
const REFUSALS = [NO_PERMISSION, "28000"];

const PERSONAS = [
  "signedOut",
  "member",
  "orgOwner",
  "otherOrgOwner",
  "admin",
  "deactivated",
] as const;
type Persona = (typeof PERSONAS)[number];
type Signed = Exclude<Persona, "signedOut">;

const EVERYONE: Persona[] = [...PERSONAS];
const ACTIVE: Persona[] = ["member", "orgOwner", "otherOrgOwner", "admin"];
const SIGNED_IN: Persona[] = [...ACTIVE, "deactivated"];
const ORG_OWNER: Persona[] = ["orgOwner"];
const ADMIN: Persona[] = ["admin"];

const LONG_AGO = "2001-01-01T00:00:00Z";

interface Fixture {
  orgId: string;
  ids: Record<Signed, string>;
}

interface Row {
  allowed: Persona[];
  refusedWith?: string[];
  stopsAt?: string;
  args?: (fixture: Fixture, callerId: string) => Record<string, unknown>;
}

const FUNCTIONS: Record<string, Row> = {
  admin_update_user_profile: {
    allowed: ADMIN,
    stopsAt: "P0002",
    args: () => ({ p_user_id: UNKNOWN_ID, p_expected_updated_at: LONG_AGO }),
  },
  check_user_consent: {
    allowed: ACTIVE,
    args: () => ({ p_slug: "privacy", p_version: 1 }),
  },
  confirm_user_file: {
    allowed: ACTIVE,
    stopsAt: "P0002",
    args: () => ({ p_file_id: UNKNOWN_ID }),
  },
  deactivate_user: { allowed: ADMIN, args: ({ ids }) => ({ p_user_id: ids.deactivated }) },
  export_admin_users: { allowed: ADMIN },
  find_my_organization: { allowed: SIGNED_IN, args: () => ({ p_public_id: "unknown" }) },
  get_admin_audit_logs: { allowed: ADMIN },
  get_admin_users: { allowed: ADMIN },
  get_all_legal_pages: { allowed: ADMIN },
  get_email_template_history: {
    allowed: ADMIN,
    refusedWith: [NO_PERMISSION],
    args: () => ({ p_template_key: SAVED_EMAIL }),
  },
  get_email_template_version: {
    allowed: ADMIN,
    refusedWith: [NO_PERMISSION],
    args: () => ({ p_template_key: SAVED_EMAIL, p_version: 1 }),
  },
  get_email_templates: { allowed: ADMIN, refusedWith: [NO_PERMISSION] },
  get_app_invitations: { allowed: ADMIN },
  get_app_settings: { allowed: SIGNED_IN },
  get_legal_page: { allowed: EVERYONE, args: () => ({ p_slug: "terms" }) },
  get_my_actor_id: { allowed: SIGNED_IN },
  get_my_organizations: { allowed: SIGNED_IN },
  get_my_profile: { allowed: SIGNED_IN },
  get_organization_members: {
    allowed: ["member", "orgOwner"],
    args: ({ orgId }) => ({ p_org_id: orgId }),
  },
  get_public_app_settings: { allowed: EVERYONE },
  invite_to_app: {
    allowed: ADMIN,
    stopsAt: "22023",
    args: () => ({ p_email: "x", p_app_role: "standard" }),
  },
  invite_to_organization: {
    allowed: ORG_OWNER,
    stopsAt: "22023",
    args: ({ orgId }) => ({ p_org_id: orgId, p_email: "x", p_org_role: "member" }),
  },
  get_organization_invitations: { allowed: ORG_OWNER, args: ({ orgId }) => ({ p_org_id: orgId }) },
  revoke_organization_invitation: {
    allowed: ORG_OWNER,
    stopsAt: "P0002",
    args: ({ orgId }) => ({ p_org_id: orgId, p_invitation_id: UNKNOWN_ID }),
  },
  get_my_invitation: { allowed: ACTIVE, stopsAt: "INV01", args: () => ({ p_code: "unknown" }) },
  answer_my_invitation: {
    allowed: ACTIVE,
    stopsAt: "INV01",
    args: () => ({ p_code: "unknown", p_accept: true }),
  },
  is_admin: { allowed: SIGNED_IN },
  is_org_admin: { allowed: SIGNED_IN, args: ({ orgId }) => ({ p_org_id: orgId }) },
  my_memberships: { allowed: SIGNED_IN },
  open_my_organization: { allowed: ACTIVE },
  reactivate_user: { allowed: ADMIN, args: ({ ids }) => ({ p_user_id: ids.member }) },
  remove_organization_member: {
    allowed: ORG_OWNER,
    stopsAt: "P0002",
    args: ({ orgId }) => ({ p_org_id: orgId, p_user_id: UNKNOWN_ID }),
  },
  soft_delete_user_file: {
    allowed: ACTIVE,
    stopsAt: "P0002",
    args: () => ({ p_file_id: UNKNOWN_ID }),
  },
  touch_user_activity: { allowed: SIGNED_IN },
  update_member_role: {
    allowed: ORG_OWNER,
    args: ({ orgId, ids }) => ({
      p_user_id: ids.member,
      p_new_role: "member",
      p_org_id: orgId,
      p_expected_role: "member",
    }),
  },
  update_my_profile: {
    allowed: ACTIVE,
    stopsAt: "40001",
    args: () => ({ p_expected_updated_at: LONG_AGO }),
  },
  update_organization_name: {
    allowed: ORG_OWNER,
    stopsAt: "22023",
    args: ({ orgId }) => ({ p_org_id: orgId, p_name: "x", p_expected_updated_at: LONG_AGO }),
  },
  update_user_app_role: {
    allowed: ADMIN,
    stopsAt: "22023",
    args: ({ ids }) => ({
      p_user_id: ids.member,
      p_new_role: "unknown",
      p_expected_updated_at: LONG_AGO,
    }),
  },
  update_app_setting: {
    allowed: ADMIN,
    stopsAt: "P0002",
    args: () => ({ p_key: "unknown", p_value: "x", p_expected_updated_at: LONG_AGO }),
  },
  withdraw_app_invitation: {
    allowed: ADMIN,
    stopsAt: "INV10",
    args: () => ({ p_invitation_id: UNKNOWN_ID }),
  },
};

describe.skipIf(!RUN)("functions callable by anon or authenticated (integration)", () => {
  const service = serviceClient();
  const clients = {} as Record<Persona, SupabaseClient>;
  const fixture: Fixture = { orgId: "", ids: {} as Fixture["ids"] };

  async function createPersona(persona: Signed) {
    const person = await createSignedInPerson(service, `matrix-${persona.toLowerCase()}`);
    fixture.ids[persona] = person.id;
    clients[persona] = person.client;
  }

  beforeAll(async () => {
    clients.signedOut = visitorClient();
    for (const persona of PERSONAS.filter((name) => name !== "signedOut")) {
      await createPersona(persona);
    }
    fixture.orgId = await ownOrganizationId(clients.orgOwner);
    await ownOrganizationId(clients.otherOrgOwner);
    await ownOrganizationId(clients.admin);

    await setMembership(service, fixture.orgId, fixture.ids.member, "member");
    await setMembership(service, fixture.orgId, fixture.ids.deactivated, "owner");
    await setProfile(service, fixture.ids.admin, { app_role: "admin" });
    await setProfile(service, fixture.ids.deactivated, {
      app_role: "admin",
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });
    const { error } = await service.rpc("save_email_template_version", {
      p_template_key: SAVED_EMAIL,
      p_expected_version: 0,
      p_name: "Reset password",
      p_content: null,
      p_actor_id: fixture.ids.admin,
    });
    if (error) throw new Error(`email setup failed: ${error.message}`);
  });

  afterAll(() => deleteTestColleagues(service, Object.values(fixture.ids)));

  async function answerTo(name: string, persona: Persona) {
    const callerId = persona === "signedOut" ? UNKNOWN_ID : fixture.ids[persona];
    const args = FUNCTIONS[name]?.args?.(fixture, callerId);
    const { data, error } = await clients[persona].rpc(name, args);
    if (error?.code.startsWith("PGRST")) {
      throw new Error(`${name} was not called: ${error.code} ${error.message}`);
    }
    return { data, code: error?.code };
  }

  it("has a row for every callable function, granted to the roles its row needs", () => {
    const callableBy = (role: string) =>
      runSqlLocally(`
        select proname from pg_proc
        where pronamespace = 'public'::regnamespace and has_function_privilege('${role}', oid, 'EXECUTE')
      `)
        .split("\n")
        .sort();

    const names = Object.keys(FUNCTIONS).sort();
    expect(callableBy("authenticated")).toEqual(names);
    expect(callableBy("anon")).toEqual(
      names.filter((name) => FUNCTIONS[name]?.allowed.includes("signedOut")),
    );
    const alsoForTheServer = callableBy("service_role").filter((name) => names.includes(name));
    expect(alsoForTheServer).toEqual(["get_my_actor_id", "get_public_app_settings"]);
  });

  it("lets no session and no server call the function that changes an App Role", async () => {
    const callers = runSqlLocally(`
      select role from unnest(array['anon', 'authenticated', 'service_role']) role
      where has_function_privilege(role, 'identity_private.change_app_role(uuid, uuid, text, uuid)', 'execute')
    `);
    expect(callers).toBe("");

    for (const client of [...Object.values(clients), service]) {
      const { error } = await client.schema("identity_private").rpc("change_app_role", {
        p_actor_id: fixture.ids.admin,
        p_user_id: fixture.ids.member,
        p_new_role: "admin",
      });
      expect(error?.code).toBe("PGRST106");
    }
  });

  for (const [name, { allowed, refusedWith = REFUSALS, stopsAt }] of Object.entries(FUNCTIONS)) {
    for (const persona of PERSONAS) {
      const mayUse = allowed.includes(persona);

      it(`${name}: ${persona} is ${mayUse ? "allowed" : "refused"}`, async () => {
        const { data, code } = await answerTo(name, persona);
        if (mayUse) return expect(code).toBe(stopsAt);
        expect(data).toBeNull();
        expect(refusedWith).toContain(code);
      });
    }
  }

  it("answers false or empty to a deactivated admin and owner", async () => {
    const { deactivated } = clients;
    expect((await deactivated.rpc("get_my_actor_id")).data).toBeNull();
    expect((await deactivated.rpc("is_admin")).data).toBe(false);
    expect((await deactivated.rpc("is_org_admin", { p_org_id: fixture.orgId })).data).toBe(false);
    expect((await deactivated.rpc("my_memberships")).data).toEqual([]);
  });

  it.each(["otherOrgOwner", "admin"] as const)(
    "answers false to %s about an organization without a membership",
    async (persona) => {
      const { data } = await clients[persona].rpc("my_memberships");
      expect(data).toHaveLength(1);
      expect(data[0].organization_id).not.toBe(fixture.orgId);
      const asked = await clients[persona].rpc("is_org_admin", { p_org_id: fixture.orgId });
      expect(asked.data).toBe(false);
    },
  );
});
