/**
 * Exact list of SECURITY DEFINER functions that browser roles can call.
 *
 * @priority P0 - a migration squash can silently restore grants to anon/authenticated
 * @type Integration (real local Supabase)
 * @gate process.env.SUPABASE_INTEGRATION === "1"
 *
 * Exact equality catches both a new exposure and a revoke that breaks a caller.
 * Adding a function here exposes it to every signed-in user (or to the public):
 * it must check its own caller.
 */

import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const ANON = ["get_all_legal_pages"];

const AUTHENTICATED = [
  "admin_update_user_profile",
  "check_user_consent",
  "confirm_user_file",
  "create_user_file",
  "deactivate_user",
  "get_admin_audit_logs",
  "get_admin_users",
  "get_all_legal_pages",
  "get_my_organization_id",
  "get_notification_flags",
  "get_organization_members",
  "is_admin",
  "is_org_admin",
  "log_storage_integration",
  "reactivate_user",
  "record_consent",
  "soft_delete_user_file",
  "touch_user_activity",
  "update_member_role",
  "update_my_organization_name",
  "update_my_profile",
  "update_notification_flag",
  "update_user_app_role",
  "upsert_app_setting",
];

type GrantRow = { function_name: string; grantee: "anon" | "authenticated" };

describe.skipIf(!RUN)("SECURITY DEFINER grants (integration)", () => {
  it("exposes exactly the listed functions to anon and authenticated", async () => {
    const admin = createClient(
      process.env.SUPABASE_URL ?? "http://127.0.0.1:54321",
      process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await admin.rpc("get_security_definer_grants");
    expect(error).toBeNull();

    const callableBy = (grantee: GrantRow["grantee"]) =>
      (data as GrantRow[])
        .filter((row) => row.grantee === grantee)
        .map((row) => row.function_name)
        .sort();

    expect(callableBy("anon")).toEqual(ANON);
    expect(callableBy("authenticated")).toEqual(AUTHENTICATED);
  });
});
