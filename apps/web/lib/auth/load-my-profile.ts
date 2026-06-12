/**
 * Single owner of the get_my_profile RPC call: one cast, one failure taxonomy.
 * Adapters (guards.ts, action-guards.ts, redirect-by-role.ts) layer their own
 * policy on top: logging, redirects, ActionError mapping, timeouts, is_active.
 *
 * CLIENT-SAFE: runs in the browser (login-form via redirect-by-role), so this
 * module must never import lib/logging or any server-only module. It never
 * throws — failures come back as { ok: false } so callers can redirect() or
 * race timeouts without a try block.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserProfile } from "@repo/types/auth";

export type LoadMyProfileResult =
  | { ok: true; profile: UserProfile }
  | { ok: false; reason: "rpc_failed" | "no_profile"; detail?: { message: string; code?: string } };

/**
 * Loads the caller's profile via the get_my_profile RPC.
 * - "rpc_failed": the RPC errored or threw (network, ERRCODE 28000, etc.)
 * - "no_profile": the RPC succeeded but returned no row
 */
export async function loadMyProfile(supabase: SupabaseClient): Promise<LoadMyProfileResult> {
  try {
    const { data, error } = await supabase.rpc("get_my_profile");

    if (error) {
      return {
        ok: false,
        reason: "rpc_failed",
        detail: { message: error.message, code: error.code },
      };
    }
    if (!data) {
      return {
        ok: false,
        reason: "no_profile",
        detail: { message: "get_my_profile returned no data" },
      };
    }
    return { ok: true, profile: data as UserProfile };
  } catch (err) {
    return {
      ok: false,
      reason: "rpc_failed",
      detail: { message: err instanceof Error ? err.message : String(err) },
    };
  }
}
