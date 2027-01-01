import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { ownWorkspaceId, setMembership } from "@/tests/utils/memberships";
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
  "workspaceOwner",
  "otherWorkspaceOwner",
  "admin",
  "deactivated",
] as const;
type Persona = (typeof PERSONAS)[number];
type Signed = Exclude<Persona, "signedOut">;

const EVERYONE: Persona[] = [...PERSONAS];
const ACTIVE: Persona[] = ["member", "workspaceOwner", "otherWorkspaceOwner", "admin"];
const SIGNED_IN: Persona[] = [...ACTIVE, "deactivated"];
const WORKSPACE_OWNER: Persona[] = ["workspaceOwner"];
const ADMIN: Persona[] = ["admin"];

const LONG_AGO = "2001-01-01T00:00:00Z";

interface Fixture {
  workspaceId: string;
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
  find_my_workspace: { allowed: SIGNED_IN, args: () => ({ p_public_id: "unknown" }) },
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
  get_app_settings: { allowed: ADMIN },
  get_legal_page: { allowed: EVERYONE, args: () => ({ p_slug: "terms" }) },
  get_my_actor_id: { allowed: SIGNED_IN },
  get_my_workspaces: { allowed: SIGNED_IN },
  get_my_profile: { allowed: SIGNED_IN },
  get_workspace_members: {
    allowed: ["member", "workspaceOwner"],
    args: ({ workspaceId }) => ({ p_workspace_id: workspaceId }),
  },
  get_public_app_settings: { allowed: EVERYONE },
  invite_to_app: {
    allowed: ADMIN,
    stopsAt: "22023",
    args: () => ({ p_email: "x", p_app_role: "standard" }),
  },
  invite_to_workspace: {
    allowed: WORKSPACE_OWNER,
    stopsAt: "22023",
    args: ({ workspaceId }) => ({
      p_workspace_id: workspaceId,
      p_email: "x",
      p_workspace_role: "member",
    }),
  },
  get_workspace_invitations: {
    allowed: WORKSPACE_OWNER,
    args: ({ workspaceId }) => ({ p_workspace_id: workspaceId }),
  },
  revoke_workspace_invitation: {
    allowed: WORKSPACE_OWNER,
    stopsAt: "P0002",
    args: ({ workspaceId }) => ({ p_workspace_id: workspaceId, p_invitation_id: UNKNOWN_ID }),
  },
  get_my_invitation: { allowed: ACTIVE, stopsAt: "INV01", args: () => ({ p_code: "unknown" }) },
  answer_my_invitation: {
    allowed: ACTIVE,
    stopsAt: "INV01",
    args: () => ({ p_code: "unknown", p_accept: true }),
  },
  is_admin: { allowed: SIGNED_IN },
  my_memberships: { allowed: SIGNED_IN },
  open_my_workspace: { allowed: ACTIVE },
  reactivate_user: { allowed: ADMIN, args: ({ ids }) => ({ p_user_id: ids.member }) },
  remove_workspace_member: {
    allowed: WORKSPACE_OWNER,
    stopsAt: "P0002",
    args: ({ workspaceId }) => ({ p_workspace_id: workspaceId, p_user_id: UNKNOWN_ID }),
  },
  soft_delete_user_file: {
    allowed: ACTIVE,
    stopsAt: "P0002",
    args: () => ({ p_file_id: UNKNOWN_ID }),
  },
  touch_user_activity: { allowed: SIGNED_IN },
  update_member_role: {
    allowed: WORKSPACE_OWNER,
    args: ({ workspaceId, ids }) => ({
      p_user_id: ids.member,
      p_new_role: "member",
      p_workspace_id: workspaceId,
      p_expected_role: "member",
    }),
  },
  update_my_profile: {
    allowed: ACTIVE,
    stopsAt: "40001",
    args: () => ({ p_expected_updated_at: LONG_AGO }),
  },
  update_workspace_name: {
    allowed: WORKSPACE_OWNER,
    stopsAt: "40001",
    args: ({ workspaceId }) => ({
      p_workspace_id: workspaceId,
      p_name: "x",
      p_expected_updated_at: LONG_AGO,
    }),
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

interface ForeignRecords {
  ownWorkspaceId: string;
  invitationId: string;
  memberId: string;
  fileId: string;
}

const RECORD_OF_ANOTHER: Record<string, (records: ForeignRecords) => Record<string, unknown>> = {
  confirm_user_file: ({ fileId }) => ({ p_file_id: fileId }),
  remove_workspace_member: ({ ownWorkspaceId, memberId }) => ({
    p_workspace_id: ownWorkspaceId,
    p_user_id: memberId,
  }),
  revoke_workspace_invitation: ({ ownWorkspaceId, invitationId }) => ({
    p_workspace_id: ownWorkspaceId,
    p_invitation_id: invitationId,
  }),
  soft_delete_user_file: ({ fileId }) => ({ p_file_id: fileId }),
  update_member_role: ({ ownWorkspaceId, memberId }) => ({
    p_workspace_id: ownWorkspaceId,
    p_user_id: memberId,
    p_new_role: "admin",
    p_expected_role: "member",
  }),
};

const WITHOUT_A_RECORD_OF_ANOTHER = {
  namesNoRecord: [
    "check_user_consent(p_slug, p_version)",
    "get_legal_page(p_slug)",
    "get_workspace_members(p_page, p_page_size, p_search)",
    "invite_to_workspace(p_email, p_workspace_role)",
    "update_workspace_name(p_name, p_expected_updated_at)",
  ],
  provenByTheTestOfItsFeature: [
    "answer_my_invitation(p_code, p_accept)",
    "find_my_workspace(p_public_id)",
    "get_my_invitation(p_code)",
    "open_my_workspace(p_last_visited)",
    "update_my_profile(p_expected_updated_at, p_first_name, p_last_name, p_avatar_url, p_theme_preference, p_clear_avatar_url)",
  ],
};

describe.skipIf(!RUN)("functions callable by anon or authenticated (integration)", () => {
  const service = serviceClient();
  const clients = {} as Record<Persona, SupabaseClient>;
  const fixture: Fixture = { workspaceId: "", ids: {} as Fixture["ids"] };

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
    fixture.workspaceId = await ownWorkspaceId(clients.workspaceOwner);
    await ownWorkspaceId(clients.otherWorkspaceOwner);
    await ownWorkspaceId(clients.admin);

    await setMembership(service, fixture.workspaceId, fixture.ids.member, "member");
    await setMembership(service, fixture.workspaceId, fixture.ids.deactivated, "owner");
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
      where has_function_privilege(role, 'private.change_app_role(uuid, uuid, text, uuid)', 'execute')
    `);
    expect(callers).toBe("");

    for (const client of [...Object.values(clients), service]) {
      const { error } = await client.schema("private").rpc("change_app_role", {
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
    expect((await deactivated.rpc("my_memberships")).data).toEqual([]);
  });

  it.each(["otherWorkspaceOwner", "admin"] as const)(
    "names to %s only the workspace they belong to",
    async (persona) => {
      const { data } = await clients[persona].rpc("my_memberships");
      expect(data).toHaveLength(1);
      expect(data[0].workspace_id).not.toBe(fixture.workspaceId);
    },
  );

  describe("a record of another workspace or person", () => {
    const records = {} as ForeignRecords;

    const storedRecords = () =>
      runSqlLocally(`
        select to_jsonb(i) from public.workspace_invitations i where id = '${records.invitationId}'
        union all
        select to_jsonb(m) from public.workspace_members m
        where workspace_id = '${fixture.workspaceId}' and user_id = '${records.memberId}'
        union all
        select to_jsonb(f) from public.user_files f where id = '${records.fileId}'
      `).split("\n");

    beforeAll(async () => {
      records.ownWorkspaceId = await ownWorkspaceId(clients.otherWorkspaceOwner);
      records.memberId = fixture.ids.member;
      const invited = await clients.workspaceOwner.rpc("invite_to_workspace", {
        p_workspace_id: fixture.workspaceId,
        p_email: `foreign_${randomUUID()}@example.test`,
        p_workspace_role: "member",
      });
      if (invited.error) throw new Error(`invitation setup failed: ${invited.error.message}`);
      records.invitationId = invited.data.id;
      const file = await service.rpc("create_user_file", {
        p_user_id: records.memberId,
        p_storage_path: `${records.memberId}/${randomUUID()}.pdf`,
        p_file_name: "report.pdf",
        p_file_size: 10,
        p_mime_type: "application/pdf",
      });
      if (file.error) throw new Error(`file setup failed: ${file.error.message}`);
      records.fileId = file.data.file_id;
      expect(storedRecords()).toHaveLength(3);
    });

    it("has a case for every function that could name one, whatever the type of its id", () => {
      const signatures = runSqlLocally(`
        select p.proname || '(' || string_agg(arg.name, ', ' order by arg.position) || ')'
        from pg_proc p
        cross join lateral unnest(p.proargnames[1:p.pronargs]) with ordinality arg(name, position)
        where p.pronamespace = 'public'::regnamespace
          and has_function_privilege('authenticated', p.oid, 'EXECUTE')
          and arg.name <> 'p_workspace_id'
        group by p.oid
      `).split("\n");
      const reviewed = Object.values(WITHOUT_A_RECORD_OF_ANOTHER).flat();
      const nameOf = (signature: string) => signature.slice(0, signature.indexOf("("));
      expect(signatures).toEqual(expect.arrayContaining(reviewed));
      expect(
        signatures
          .filter((signature) => !reviewed.includes(signature))
          .map(nameOf)
          .filter((name) => FUNCTIONS[name]?.allowed !== ADMIN)
          .sort(),
        "Add the function to RECORD_OF_ANOTHER, with a real record that the caller does not own. Only a function whose arguments name no stored record goes in namesNoRecord. One goes in provenByTheTestOfItsFeature when that test calls it with a real record of another person or workspace.",
      ).toEqual(Object.keys(RECORD_OF_ANOTHER).sort());
    });

    it.each(Object.entries(RECORD_OF_ANOTHER))(
      "%s answers as if it did not exist, and changes nothing",
      async (name, argsFor) => {
        const before = storedRecords();
        const { data, error } = await clients.otherWorkspaceOwner.rpc(name, argsFor(records));
        expect(data).toBeNull();
        expect(error?.code).toBe("P0002");
        expect(storedRecords()).toEqual(before);
      },
    );
  });
});
