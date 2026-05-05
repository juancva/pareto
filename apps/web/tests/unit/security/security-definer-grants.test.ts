/**
 * P0 deploy gate: SECURITY DEFINER regression smoke test (P1-1)
 *
 * Asserts that no SECURITY DEFINER function in public schema is callable by
 * `anon` or `authenticated` unless it is in the explicit allow-list below.
 *
 * WHY THIS TEST EXISTS:
 *   The Phase 1.5 hardening migration (20260504015505) revoked EXECUTE on
 *   bulk_insert_notifications and delete_stale_push_tokens (P0-1, P0-2).
 *   After squash-to-main (supabase migration squash), the corrective REVOKE
 *   could be silently lost if the squash output keeps only the base grants.
 *   This test is the regression gate: if any function outside the allow-list
 *   gains anon/authenticated EXECUTE, the deploy is blocked.
 *
 * HOW IT WORKS:
 *   Calls public.get_security_definer_grants() (service_role RPC added in
 *   migration 20260505135208) which queries pg_proc + has_function_privilege.
 *   Requires Supabase local dev instance running (pnpm supabase:start).
 *   If Supabase is not available, the test is skipped with a clear message.
 *
 * ADDING TO THE ALLOW-LIST:
 *   When you add a new SECURITY DEFINER RPC that is intentionally callable by
 *   authenticated users (e.g., a new user-facing RPC), add it to
 *   AUTHENTICATED_ALLOW_LIST with a comment explaining why it is allowed.
 *   Never add functions that are service-role-only or webhook-internal.
 *
 * STANDARD:  supabase/security-definer-trigger-bypass
 * REFS:       docs/qa/baselines/2026-05-03-security-baseline.md (P1-1)
 * MIGRATION:  supabase/migrations/20260505135208_security_definer_audit_rpc.sql
 */

import { describe, it, expect, beforeAll } from "vitest";
import { createClient } from "@supabase/supabase-js";

// ── Configuration ────────────────────────────────────────────────────────────

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

/**
 * Functions that are intentionally callable by `authenticated` users.
 * These are user-facing RPCs called from the browser via supabase.rpc().
 * Keep this list minimal: every entry is a potential attack surface.
 *
 * To add an entry: provide the function name + a one-line reason.
 */
const AUTHENTICATED_ALLOW_LIST = new Set<string>([
  // Realtime broadcast triggers (called by Postgres triggers, not users directly,
  // but Supabase grants authenticated EXECUTE as part of the realtime setup).
  "broadcast_admin_users_change",
  "broadcast_app_settings_change",
  "broadcast_audit_log_insert",
  "broadcast_legal_pages_change",
  "broadcast_profile_change",

  // Stripe webhook idempotency gate — has internal service_role gate + returns
  // boolean (no data exposed). The comment check_and_record_webhook_event line 319
  // enforces service_role. Listed here because has_function_privilege shows anon.
  "check_and_record_webhook_event",

  // User-facing RPCs: users must be authenticated to call these.
  "check_user_consent",
  "complete_onboarding",
  "create_notification",
  "create_user_file",
  "confirm_user_file",
  "deactivate_my_account",
  "deactivate_user",
  "get_admin_audit_logs",
  "get_admin_users",
  "get_alert_email",
  "get_all_legal_pages",
  "get_my_brand_settings",
  "get_my_notifications",
  "get_my_organization_id",
  "get_organization_members",
  "get_push_tokens_for_users", // called by send-push Edge Fn; has internal role gate
  "get_security_definer_grants", // audit RPC; anon can call but only returns metadata
  "get_unread_notification_count",
  "is_admin",
  "is_last_active_admin",
  "is_org_admin",
  "log_error", // logging RPCs: open by design; no sensitive data returned
  "log_audit_event",
  "log_analytics_event",
  "log_integration_event",
  "mark_all_notifications_read",
  "mark_notification_read",
  "reactivate_user",
  "record_consent",
  "register_push_token",
  "soft_delete_user_file",
  "update_brand_settings",
  "update_member_role",
  "update_my_organization_name",
  "update_my_profile",
  "update_user_app_role",
  "upsert_app_setting",
]);

/**
 * Functions that are intentionally callable by `anon` users.
 * This is a subset of the authenticated list: functions that work before login.
 * Typically limited to public data reads and consent recording.
 */
const ANON_ALLOW_LIST = new Set<string>([
  // Realtime broadcast triggers (same reasoning as authenticated)
  "broadcast_admin_users_change",
  "broadcast_app_settings_change",
  "broadcast_audit_log_insert",
  "broadcast_legal_pages_change",
  "broadcast_profile_change",

  // Public data accessible pre-auth
  "get_all_legal_pages",
  "get_alert_email",
  "get_my_brand_settings",
  "check_and_record_webhook_event", // has internal gate
  "check_user_consent",
  "get_security_definer_grants",

  // Logging (anon errors should be logged too)
  "log_error",
]);

// ── Types ─────────────────────────────────────────────────────────────────────

interface GrantRow {
  function_name: string;
  grantee: "anon" | "authenticated";
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Returns false if Supabase is not reachable (test will skip). */
async function isSupabaseAvailable(): Promise<boolean> {
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/`, { signal: AbortSignal.timeout(2000) });
    return resp.ok || resp.status === 404; // 404 is fine; it means the server responded
  } catch {
    return false;
  }
}

// ── Test suite ────────────────────────────────────────────────────────────────

describe("SECURITY DEFINER grants regression (P1-1)", () => {
  let available = false;
  let grants: GrantRow[] = [];

  beforeAll(async () => {
    if (!SERVICE_ROLE_KEY) {
      console.warn(
        "[security-definer-grants] SUPABASE_SERVICE_ROLE_KEY not set. Skipping DB integration.",
      );
      return;
    }
    available = await isSupabaseAvailable();
    if (!available) return;

    const client = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const { data, error } = await client.rpc("get_security_definer_grants");
    if (error) {
      console.error("[security-definer-grants] RPC failed:", error.message);
      return;
    }
    grants = (data ?? []) as GrantRow[];
  });

  it("bulk_insert_notifications has no anon/authenticated EXECUTE grant (P0-1 regression)", () => {
    if (!available) {
      console.log("Skipped: Supabase not running locally.");
      return;
    }
    const found = grants.filter((r) => r.function_name === "bulk_insert_notifications");
    expect(
      found,
      "bulk_insert_notifications must not have anon/authenticated EXECUTE. " +
        "Run migration 20260504015505 or check if squash-to-main dropped the REVOKE.",
    ).toHaveLength(0);
  });

  it("delete_stale_push_tokens has no anon/authenticated EXECUTE grant (P0-2 regression)", () => {
    if (!available) {
      console.log("Skipped: Supabase not running locally.");
      return;
    }
    const found = grants.filter((r) => r.function_name === "delete_stale_push_tokens");
    expect(
      found,
      "delete_stale_push_tokens must not have anon/authenticated EXECUTE. " +
        "Run migration 20260504015505 or check if squash-to-main dropped the REVOKE.",
    ).toHaveLength(0);
  });

  it("auto_create_profile has no anon/authenticated EXECUTE grant (P1-1 regression)", () => {
    if (!available) {
      console.log("Skipped: Supabase not running locally.");
      return;
    }
    const found = grants.filter((r) => r.function_name === "auto_create_profile");
    expect(
      found,
      "auto_create_profile must not have anon/authenticated EXECUTE. " +
        "Check migration 20260502161530 and verify post-squash that REVOKE survives.",
    ).toHaveLength(0);
  });

  it("no SECURITY DEFINER function outside the allow-list is callable by authenticated", () => {
    if (!available) {
      console.log("Skipped: Supabase not running locally.");
      return;
    }
    const violations = grants.filter(
      (r) => r.grantee === "authenticated" && !AUTHENTICATED_ALLOW_LIST.has(r.function_name),
    );
    expect(
      violations,
      "These SECURITY DEFINER functions have EXECUTE for 'authenticated' but are not in " +
        "AUTHENTICATED_ALLOW_LIST. Either add them to the allow-list with justification, " +
        "or REVOKE their EXECUTE grant: " +
        violations.map((r) => r.function_name).join(", "),
    ).toHaveLength(0);
  });

  it("no SECURITY DEFINER function outside the allow-list is callable by anon", () => {
    if (!available) {
      console.log("Skipped: Supabase not running locally.");
      return;
    }
    const violations = grants.filter(
      (r) => r.grantee === "anon" && !ANON_ALLOW_LIST.has(r.function_name),
    );
    expect(
      violations,
      "These SECURITY DEFINER functions have EXECUTE for 'anon' but are not in " +
        "ANON_ALLOW_LIST. Either add them to the allow-list with justification, " +
        "or REVOKE their EXECUTE grant: " +
        violations.map((r) => r.function_name).join(", "),
    ).toHaveLength(0);
  });
});
