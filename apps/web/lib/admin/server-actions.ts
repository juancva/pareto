"use server";

import { z } from "zod/v4";

import { env } from "@/lib/env";
import { logAudit, logError } from "@/lib/logging";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { createServiceClient } from "@/lib/supabase/service";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

/**
 * Whitelist of admin-only audit actions. Keep in sync with AUDIT_ACTIONS.
 * Auth-only actions (login, signup, password_changed, etc.) belong to logAuthEvent.
 */
const ADMIN_AUDIT_ACTIONS = [
  AUDIT_ACTIONS.PROFILE_UPDATED,
  AUDIT_ACTIONS.ROLE_CHANGED,
  AUDIT_ACTIONS.USER_DEACTIVATED,
  AUDIT_ACTIONS.USER_REACTIVATED,
  AUDIT_ACTIONS.USER_DELETED,
  AUDIT_ACTIONS.SETTING_UPDATED,
  AUDIT_ACTIONS.USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN,
  AUDIT_ACTIONS.USER_PASSWORD_RESET_LINK_GENERATED_BY_ADMIN,
  AUDIT_ACTIONS.USER_EMAIL_CHANGED_BY_ADMIN,
] as const;

const ADMIN_ENTITY_TYPES = [
  ENTITY_TYPES.USER,
  ENTITY_TYPES.SETTING,
  ENTITY_TYPES.ORGANIZATION,
] as const;

const adminLogSchema = z.object({
  action: z.enum(ADMIN_AUDIT_ACTIONS),
  entityType: z.enum(ADMIN_ENTITY_TYPES),
  entityId: z.string().min(1).max(128),
  beforeData: z.record(z.string(), z.unknown()).optional(),
  afterData: z.record(z.string(), z.unknown()).optional(),
});

/**
 * Records an admin action in audit_logs.
 *
 * Security: gated by requireAdminAction (active user + app_role=admin) and
 * Zod-validated input. The function is exported from a "use server" module,
 * so anyone authenticated can POST to its endpoint; the guard prevents
 * non-admin callers from injecting fake admin-action audit rows.
 *
 * Fire-and-forget contract: returns Promise<void>, never throws. Invalid input
 * or non-admin caller results in a silent no-op (with logError trace).
 */
export async function logAdminAction(input: unknown): Promise<void> {
  const parsed = adminLogSchema.safeParse(input);
  if (!parsed.success) {
    void logError("logAdminAction", "invalid_input", {
      issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.code}`).join("; "),
    });
    return;
  }

  try {
    const ctx = await requireAdminAction();
    if ("error" in ctx) {
      void logError("logAdminAction", "forbidden", { reason: ctx.error });
      return;
    }

    await logAudit({
      userId: ctx.user.id,
      action: parsed.data.action,
      entityType: parsed.data.entityType,
      entityId: parsed.data.entityId,
      beforeData: parsed.data.beforeData,
      afterData: parsed.data.afterData,
    });
  } catch (err) {
    void logError("logAdminAction", err instanceof Error ? err.message : String(err), {
      action: parsed.data.action,
    });
  }
}

/* ------------------------------------------------------------------ */
/*  Admin password reset / email change                                */
/* ------------------------------------------------------------------ */

/**
 * Stable error codes returned by the actions below. The client translates
 * these to user-facing copy.
 */
export type AdminUserActionError =
  | "forbidden"
  | "invalid_input"
  | "cannot_modify_admin"
  | "email_exists"
  | "invalid_email"
  | "internal_error";

type AdminUserActionResult<T> =
  | { data: T; error: null }
  | { data: null; error: AdminUserActionError };

/**
 * Privilege-escalation guard: blocks an admin from modifying another admin's
 * email or password. Mirrors update_user_app_role's "blocks self-change and
 * last-admin demotion" pattern.
 *
 * The target is keyed by the same identifier the downstream SDK will use:
 * - generateLink({ type: "recovery" }) keys by email -> pass { email }
 * - updateUserById(id) keys by id -> pass { id }
 *
 * This prevents the bypass where client passes a non-admin id but an admin email
 * (or vice versa): the lookup matches what the SDK actually acts on.
 *
 * Fail-closed: on DB error or missing profile, return cannot_modify_admin.
 */
async function assertCanModifyUser(
  actorUserId: string,
  target: { id: string } | { email: string },
): Promise<
  | { ok: true; targetUserId: string }
  | { ok: false; error: "cannot_modify_admin" | "internal_error" }
> {
  const supabase = createServiceClient();
  // entity-hook-ssot: bypass — service-role server action, no React Query context. Reads only 2 columns (id, app_role) for an admin guard check; extracting an RPC adds overhead without value for this narrow auth use case — authorized by juancva on 2026-05-13
  const query = supabase.from("profiles").select("id, app_role");
  const lookup = "id" in target ? query.eq("id", target.id) : query.eq("email", target.email);
  const { data, error } = await lookup.maybeSingle();

  if (error) {
    void logError("assertCanModifyUser", error.message, {
      key: "id" in target ? "id" : "email",
    });
    return { ok: false, error: "internal_error" };
  }
  if (!data) {
    // Target profile missing: fail-closed. The auth user may still exist (e.g.
    // generateLink resolves by email regardless of profile), so allowing the op
    // would leave the admin guard inspecting nothing while the SDK acts.
    void logError("assertCanModifyUser", "target_profile_missing", {
      key: "id" in target ? "id" : "email",
    });
    return { ok: false, error: "cannot_modify_admin" };
  }

  // Self-modification is always allowed, but only AFTER we have a verified id
  // from the DB. Self-check is done on the server-resolved id, not on a
  // client-supplied value.
  if (data.id === actorUserId) return { ok: true, targetUserId: data.id };

  if (data.app_role === "admin") return { ok: false, error: "cannot_modify_admin" };
  return { ok: true, targetUserId: data.id };
}

/**
 * Maps a Supabase Auth error into a stable client-facing error code. Returns
 * `internal_error` for anything we do not explicitly recognize.
 */
function mapAuthError(err: { code?: string; message?: string } | null): AdminUserActionError {
  const code = err?.code;
  if (code === "email_exists") return "email_exists";
  if (code === "email_address_invalid" || code === "validation_failed") return "invalid_email";
  return "internal_error";
}

const recoveryLinkInputSchema = z.object({
  // email is the SDK key for generateLink; userId is intentionally not
  // accepted because it would be ignored anyway (target is resolved server-side
  // from the email to avoid a userId-vs-email mismatch bypass).
  email: z.email(),
});

/**
 * Generates a password recovery link for a target user. Admin-initiated.
 * The link is returned to the admin (not emailed) so they can share it
 * out-of-band when the user is not receiving emails.
 *
 * Security: the target is resolved from `email` (the SDK key for generateLink).
 * The admin-on-admin guard runs against that resolved target, preventing the
 * "non-admin userId + admin email" bypass that would otherwise let an attacker
 * mint a recovery link for an admin account.
 */
export async function generateRecoveryLinkAction(
  input: unknown,
): Promise<AdminUserActionResult<{ actionLink: string }>> {
  const parsed = recoveryLinkInputSchema.safeParse(input);
  if (!parsed.success) {
    return { data: null, error: "invalid_input" };
  }

  const ctx = await requireAdminAction();
  if ("error" in ctx) return { data: null, error: "forbidden" };

  const guard = await assertCanModifyUser(ctx.user.id, { email: parsed.data.email });
  if (!guard.ok) return { data: null, error: guard.error };

  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase.auth.admin.generateLink({
      type: "recovery",
      email: parsed.data.email,
      // Admin-initiated generateLink emits an OTP-style token whose return URL
      // carries #access_token in the hash. /update-password is a client page
      // and supabase-js picks up the hash via detectSessionInUrl. Routing
      // through /callback would lose the hash (servers do not see fragments).
      options: { redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/update-password` },
    });
    if (error || !data?.properties?.action_link) {
      void logError("generateRecoveryLinkAction", error?.message ?? "no_action_link", {
        code: error?.code,
      });
      return { data: null, error: mapAuthError(error) };
    }

    await logAudit({
      userId: ctx.user.id,
      action: AUDIT_ACTIONS.USER_PASSWORD_RESET_LINK_GENERATED_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: guard.targetUserId,
    });

    return { data: { actionLink: data.properties.action_link }, error: null };
  } catch (err) {
    void logError("generateRecoveryLinkAction", err instanceof Error ? err.message : String(err));
    return { data: null, error: "internal_error" };
  }
}

const sendResetEmailInputSchema = z.object({
  email: z.email(),
});

/**
 * Admin-initiated "send password reset email". The email is dispatched by
 * Supabase via its template (same as the public /forgot-password flow), but
 * the trigger is gated by the admin guard and the audit row is written
 * server-side. Mirrors generateRecoveryLinkAction so both reset paths share
 * the same guard and audit trail.
 *
 * Why a Server Action: doing this client-side leaves three gaps - (1) the
 * admin-on-admin guard is unenforced, (2) the audit row is written from the
 * browser (DevTools can forge entity_id), (3) the redirectTo lives in client
 * code where it can drift from the canonical /callback?next=... route.
 */
export async function sendPasswordResetEmailAction(
  input: unknown,
): Promise<AdminUserActionResult<{ ok: true }>> {
  const parsed = sendResetEmailInputSchema.safeParse(input);
  if (!parsed.success) {
    return { data: null, error: "invalid_input" };
  }

  const ctx = await requireAdminAction();
  if ("error" in ctx) return { data: null, error: "forbidden" };

  const guard = await assertCanModifyUser(ctx.user.id, { email: parsed.data.email });
  if (!guard.ok) return { data: null, error: guard.error };

  try {
    const supabase = createServiceClient();
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      // Service-client (no PKCE) -> Supabase emits an OTP token whose redirect
      // returns with #access_token in the URL hash. The /update-password page
      // is a client component that picks up the hash via supabase-js
      // detectSessionInUrl and fires PASSWORD_RECOVERY. Server callback route
      // cannot help here (browsers do not send hash fragments to servers).
      redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/update-password`,
    });
    if (error) {
      void logError("sendPasswordResetEmailAction", error.message, {
        code: error.code,
      });
      return { data: null, error: mapAuthError(error) };
    }

    await logAudit({
      userId: ctx.user.id,
      action: AUDIT_ACTIONS.USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: guard.targetUserId,
    });

    return { data: { ok: true }, error: null };
  } catch (err) {
    void logError("sendPasswordResetEmailAction", err instanceof Error ? err.message : String(err));
    return { data: null, error: "internal_error" };
  }
}

// Accept any UUID-format string. z.uuid() in zod v4 enforces the v1-v8 version
// nibble, which rejects seeded fixture UUIDs (e.g. 00000000-0000-0000-0000-000000000011).
// Real auth ids are gen_random_uuid() v4 and pass either way.
const changeEmailInputSchema = z.object({
  userId: z.guid(),
  newEmail: z.email(),
});

/**
 * Changes a user's email. Admin-initiated. With `double_confirm_changes = false`
 * (current project state) the change is INSTANT and NO email is sent to either
 * address. The audit row captures both old and new email so the takeover is
 * forensically reconstructible.
 *
 * Toggling `double_confirm_changes = true` in supabase/config.toml switches
 * Supabase to send confirmation requests to both addresses; the dialog copy
 * would need to be updated to match that flow.
 */
export async function changeUserEmailAction(
  input: unknown,
): Promise<AdminUserActionResult<{ ok: true }>> {
  const parsed = changeEmailInputSchema.safeParse(input);
  if (!parsed.success) {
    return { data: null, error: "invalid_input" };
  }

  const ctx = await requireAdminAction();
  if ("error" in ctx) return { data: null, error: "forbidden" };

  const guard = await assertCanModifyUser(ctx.user.id, { id: parsed.data.userId });
  if (!guard.ok) return { data: null, error: guard.error };

  try {
    const supabase = createServiceClient();

    // Capture old email BEFORE the update so the audit row carries both
    // sides of the change (forensic requirement for an account-takeover-class
    // primitive). Fail-closed if the lookup fails or returns no user.
    const { data: existing, error: lookupError } = await supabase.auth.admin.getUserById(
      guard.targetUserId,
    );
    if (lookupError || !existing?.user) {
      void logError("changeUserEmailAction", lookupError?.message ?? "user_not_found", {
        code: lookupError?.code,
      });
      return { data: null, error: "internal_error" };
    }
    const oldEmail = existing.user.email ?? null;

    const { error } = await supabase.auth.admin.updateUserById(guard.targetUserId, {
      email: parsed.data.newEmail,
    });
    if (error) {
      void logError("changeUserEmailAction", error.message, { code: error.code });
      return { data: null, error: mapAuthError(error) };
    }

    // unsafeAuditFullEmail=true: the full old→new email is intentionally preserved
    // for forensic account-takeover reconstruction. audit_logs is admin-only and
    // append-only (enforce_append_only trigger). See ADR-0119 + implementation-notes.
    await logAudit({
      userId: ctx.user.id,
      action: AUDIT_ACTIONS.USER_EMAIL_CHANGED_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: guard.targetUserId,
      beforeData: { email: oldEmail },
      afterData: { email: parsed.data.newEmail },
      unsafeAuditFullEmail: true,
    });

    return { data: { ok: true }, error: null };
  } catch (err) {
    void logError("changeUserEmailAction", err instanceof Error ? err.message : String(err));
    return { data: null, error: "internal_error" };
  }
}
