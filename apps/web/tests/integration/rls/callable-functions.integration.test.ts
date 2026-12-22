import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const PASSWORD = "Ab12345678.";
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

const PERSONAS = ["signedOut", "member", "orgOwner", "admin", "deactivated"] as const;
type Persona = (typeof PERSONAS)[number];
type Signed = Exclude<Persona, "signedOut">;

const EVERYONE: Persona[] = [...PERSONAS];
const ACTIVE: Persona[] = ["member", "orgOwner", "admin"];
const SIGNED_IN: Persona[] = [...ACTIVE, "deactivated"];
const ORG_OWNER: Persona[] = ["orgOwner"];
const ADMIN: Persona[] = ["admin"];

interface Fixture {
  orgId: string;
  ids: Record<Signed, string>;
}

interface Row {
  allowed: Persona[];
  args?: (fixture: Fixture, callerId: string) => Record<string, unknown>;
}

const FUNCTIONS: Record<string, Row> = {
  admin_update_user_profile: { allowed: ADMIN, args: () => ({ p_user_id: UNKNOWN_ID }) },
  check_user_consent: {
    allowed: SIGNED_IN,
    args: () => ({ p_document_type: "privacy_policy", p_document_version: "1" }),
  },
  confirm_user_file: {
    allowed: ACTIVE,
    args: () => ({ p_file_id: UNKNOWN_ID, p_entity_type: "avatar", p_entity_id: UNKNOWN_ID }),
  },
  create_user_file: {
    allowed: ACTIVE,
    args: (_fixture, callerId) => ({
      p_bucket: "avatars",
      p_storage_path: `${callerId}/${RUN_ID}.webp`,
      p_file_name: "matrix.webp",
      p_file_size: 1,
      p_mime_type: "image/webp",
    }),
  },
  deactivate_user: { allowed: ADMIN, args: ({ ids }) => ({ p_user_id: ids.deactivated }) },
  get_admin_audit_logs: { allowed: ADMIN },
  get_admin_users: { allowed: ADMIN },
  get_all_legal_pages: { allowed: ADMIN },
  get_app_settings: { allowed: SIGNED_IN },
  get_legal_page: { allowed: EVERYONE, args: () => ({ p_slug: "terms" }) },
  get_my_organization_id: { allowed: SIGNED_IN },
  get_my_profile: { allowed: SIGNED_IN },
  get_notification_flags: { allowed: ADMIN },
  get_organization_members: { allowed: ORG_OWNER, args: ({ orgId }) => ({ p_org_id: orgId }) },
  get_public_app_settings: { allowed: EVERYONE },
  immutable_unaccent: { allowed: EVERYONE },
  is_admin: { allowed: SIGNED_IN },
  is_org_admin: { allowed: SIGNED_IN, args: ({ orgId }) => ({ p_org_id: orgId }) },
  log_storage_integration: {
    allowed: ACTIVE,
    args: () => ({ p_operation: "unknown", p_success: true }),
  },
  reactivate_user: { allowed: ADMIN, args: ({ ids }) => ({ p_user_id: ids.member }) },
  record_consent: {
    allowed: ACTIVE,
    args: () => ({ p_document_type: "unknown", p_document_version: "1" }),
  },
  soft_delete_user_file: { allowed: ACTIVE, args: () => ({ p_file_id: UNKNOWN_ID }) },
  touch_user_activity: { allowed: ACTIVE },
  update_member_role: {
    allowed: ORG_OWNER,
    args: ({ orgId, ids }) => ({
      p_user_id: ids.member,
      p_new_role: "member",
      p_org_id: orgId,
    }),
  },
  update_my_organization_name: { allowed: ORG_OWNER, args: () => ({ p_name: "x" }) },
  update_my_profile: { allowed: ACTIVE, args: () => ({ p_first_name: "Matrix" }) },
  update_notification_flag: {
    allowed: ADMIN,
    args: () => ({ p_key: "unknown", p_value: true }),
  },
  update_user_app_role: {
    allowed: ADMIN,
    args: ({ ids }) => ({ p_user_id: ids.member, p_new_role: "unknown" }),
  },
  upsert_app_setting: { allowed: ADMIN, args: () => ({ p_key: "INVALID", p_value: "x" }) },
};

const WRITES_STILL_OPEN_TO_DEACTIVATED = [
  "confirm_user_file",
  "create_user_file",
  "log_storage_integration",
  "record_consent",
  "soft_delete_user_file",
  "touch_user_activity",
  "update_my_profile",
];

const EXTENSION_FUNCTIONS_STILL_CALLABLE = [
  "hypopg",
  "hypopg_create_index",
  "hypopg_drop_index",
  "hypopg_get_indexdef",
  "hypopg_hidden_indexes",
  "hypopg_hide_index",
  "hypopg_relation_size",
  "hypopg_reset",
  "hypopg_reset_index",
  "hypopg_unhide_all_indexes",
  "hypopg_unhide_index",
  "index_advisor",
];

const DENIED_CODES = ["42501", "28000"];

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("functions callable by anon or authenticated (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY || "unset");
  const clients = {} as Record<Persona, SupabaseClient>;
  const fixture: Fixture = { orgId: "", ids: {} as Fixture["ids"] };

  async function createPersona(persona: Signed) {
    const email = `matrix-${persona.toLowerCase()}-${RUN_ID}@example.com`;
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    fixture.ids[persona] = data.user.id;

    clients[persona] = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { error: signInError } = await clients[persona].auth.signInWithPassword({
      email,
      password: PASSWORD,
    });
    if (signInError) throw new Error(`sign-in failed: ${signInError.message}`);
  }

  async function setProfile(persona: Signed, values: Record<string, unknown>) {
    const { error } = await service
      .from("profiles")
      .update({ organization_id: fixture.orgId, ...values })
      .eq("id", fixture.ids[persona]);
    if (error) throw new Error(`profile fixture failed: ${error.message}`);
  }

  beforeAll(async () => {
    clients.signedOut = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    for (const persona of ["member", "orgOwner", "admin", "deactivated"] as const) {
      await createPersona(persona);
    }
    const { data, error } = await service
      .from("profiles")
      .select("organization_id")
      .eq("id", fixture.ids.orgOwner)
      .single();
    if (error) throw new Error(`organization lookup failed: ${error.message}`);
    fixture.orgId = data.organization_id;

    await setProfile("member", { org_role: "member" });
    await setProfile("admin", { org_role: "member", app_role: "admin" });
    await setProfile("deactivated", {
      org_role: "owner",
      app_role: "admin",
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });
  });

  afterAll(async () => {
    for (const id of Object.values(fixture.ids)) await service.auth.admin.deleteUser(id);
  });

  async function isDenied(name: string, persona: Persona) {
    const callerId = persona === "signedOut" ? UNKNOWN_ID : fixture.ids[persona];
    const args =
      name === "immutable_unaccent" ? { "": "é" } : FUNCTIONS[name].args?.(fixture, callerId);
    const { error } = await clients[persona].rpc(name, args);
    if (error?.code.startsWith("PGRST")) {
      throw new Error(`${name} was not called: ${error.code} ${error.message}`);
    }
    return DENIED_CODES.includes(error?.code ?? "");
  }

  it("has a row for every callable function, granted to the roles its row needs", async () => {
    const { data, error } = await service.rpc("get_client_callable_functions");
    expect(error).toBeNull();
    const callableBy = (grantee: string) =>
      (data as { function_name: string; grantee: string }[])
        .filter((row) => row.grantee === grantee)
        .map((row) => row.function_name)
        .filter((name) => !EXTENSION_FUNCTIONS_STILL_CALLABLE.includes(name))
        .sort();

    const names = Object.keys(FUNCTIONS).sort();
    expect(callableBy("authenticated")).toEqual(names);
    expect(callableBy("anon")).toEqual(
      names.filter(
        (name) => FUNCTIONS[name].allowed.includes("signedOut") || name === "get_all_legal_pages",
      ),
    );
  });

  for (const [name, { allowed }] of Object.entries(FUNCTIONS)) {
    for (const persona of PERSONAS) {
      const mayUse = allowed.includes(persona);
      const isKnownGap =
        persona === "deactivated" && WRITES_STILL_OPEN_TO_DEACTIVATED.includes(name);
      const check = isKnownGap ? it.fails : it;

      check(`${name}: ${persona} is ${mayUse ? "allowed" : "refused"}`, async () => {
        expect(await isDenied(name, persona)).toBe(!mayUse);
      });
    }
  }

  it("answers false or empty to a deactivated admin and owner", async () => {
    const { deactivated } = clients;
    expect((await deactivated.rpc("is_admin")).data).toBe(false);
    expect((await deactivated.rpc("is_org_admin", { p_org_id: fixture.orgId })).data).toBe(false);
    const organization = await deactivated.rpc("get_my_organization_id");
    expect(organization.error).toBeNull();
    expect(organization.data).toBeNull();
  });
});
