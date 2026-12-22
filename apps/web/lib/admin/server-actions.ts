"use server";

import { z } from "zod/v4";

import { env } from "@/lib/env";
import { logAudit, logError } from "@/lib/logging";
import { requireAdminAction, type ActiveUserContext } from "@/lib/auth/action-guards";
import { createServiceClient } from "@/lib/supabase/service";
import { recordRefusal } from "@/lib/audit/record-refusal";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

export type AdminUserActionError =
  | "forbidden"
  | "invalid_input"
  | "cannot_modify_admin"
  | "email_exists"
  | "invalid_email"
  | "conflict"
  | "internal_error";

const ATTEMPTED = {
  recoveryLink: "admin-users.generate-recovery-link",
  resetEmail: "admin-users.send-password-reset",
  changeEmail: "admin-users.change-email",
} as const;

type AttemptedAction = (typeof ATTEMPTED)[keyof typeof ATTEMPTED];

type AdminUserActionResult<T> =
  { data: T; error: null } | { data: null; error: AdminUserActionError };

async function assertCanModifyUser(
  attemptedAction: AttemptedAction,
  actorUserId: string,
  target: { id: string } | { email: string },
): Promise<
  | { ok: true; targetUserId: string }
  | { ok: false; error: "cannot_modify_admin" | "internal_error" }
> {
  const supabase = createServiceClient();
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
    void logError("assertCanModifyUser", "target_profile_missing", {
      key: "id" in target ? "id" : "email",
    });
    await recordRefusal({
      actorId: actorUserId,
      attemptedAction,
      reason: "target_not_found",
      targetUserId: "id" in target ? target.id : undefined,
    });
    return { ok: false, error: "cannot_modify_admin" };
  }

  if (data.id === actorUserId) return { ok: true, targetUserId: data.id };

  if (data.app_role === "admin") {
    await recordRefusal({
      actorId: actorUserId,
      attemptedAction,
      reason: "cannot_modify_admin",
      targetUserId: data.id,
    });
    return { ok: false, error: "cannot_modify_admin" };
  }
  return { ok: true, targetUserId: data.id };
}

function mapAuthError(err: { code?: string; message?: string } | null): AdminUserActionError {
  const code = err?.code;
  if (code === "email_exists") return "email_exists";
  if (code === "email_address_invalid" || code === "validation_failed") return "invalid_email";
  return "internal_error";
}

const recoveryLinkInputSchema = z.object({
  email: z.email(),
});

export async function generateRecoveryLinkAction(
  input: unknown,
): Promise<AdminUserActionResult<{ actionLink: string }>> {
  const parsed = recoveryLinkInputSchema.safeParse(input);
  if (!parsed.success) {
    return { data: null, error: "invalid_input" };
  }

  const ctx = await requireAdminAction(ATTEMPTED.recoveryLink);
  if ("error" in ctx) return { data: null, error: "forbidden" };

  const guard = await assertCanModifyUser(ATTEMPTED.recoveryLink, ctx.user.id, {
    email: parsed.data.email,
  });
  if (!guard.ok) return { data: null, error: guard.error };

  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase.auth.admin.generateLink({
      type: "recovery",
      email: parsed.data.email,
    });
    if (error || !data?.properties?.hashed_token) {
      void logError("generateRecoveryLinkAction", error?.message ?? "no_hashed_token", {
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

    const confirmUrl = new URL("/confirm", env.NEXT_PUBLIC_SITE_URL);
    confirmUrl.searchParams.set("token_hash", data.properties.hashed_token);
    confirmUrl.searchParams.set("type", "recovery");
    return { data: { actionLink: confirmUrl.toString() }, error: null };
  } catch (err) {
    void logError("generateRecoveryLinkAction", err instanceof Error ? err.message : String(err));
    return { data: null, error: "internal_error" };
  }
}

const sendResetEmailInputSchema = z.object({
  email: z.email(),
});

export async function sendPasswordResetEmailAction(
  input: unknown,
): Promise<AdminUserActionResult<{ ok: true }>> {
  const parsed = sendResetEmailInputSchema.safeParse(input);
  if (!parsed.success) {
    return { data: null, error: "invalid_input" };
  }

  const ctx = await requireAdminAction(ATTEMPTED.resetEmail);
  if ("error" in ctx) return { data: null, error: "forbidden" };

  const guard = await assertCanModifyUser(ATTEMPTED.resetEmail, ctx.user.id, {
    email: parsed.data.email,
  });
  if (!guard.ok) return { data: null, error: guard.error };

  try {
    const supabase = createServiceClient();
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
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

const changeEmailInputSchema = z.object({
  userId: z.guid(),
  newEmail: z.email(),
  expectedUpdatedAt: z.iso.datetime({ offset: true }),
});

async function hasProfileVersion(userId: string, updatedAt: string): Promise<boolean> {
  const { data, error } = await createServiceClient()
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .eq("updated_at", updatedAt)
    .maybeSingle();
  if (error) throw new Error("The profile version could not be read", { cause: error });
  return data !== null;
}

async function readSessionId(ctx: ActiveUserContext): Promise<string> {
  const { data, error } = await ctx.supabase.auth.getClaims();
  if (!data?.claims.session_id) {
    throw new Error("The current session has no id", { cause: error });
  }
  return data.claims.session_id;
}

async function closeSessions(targetUserId: string, keptSessionId?: string): Promise<void> {
  const { error } = await createServiceClient().rpc("close_user_sessions", {
    p_user_id: targetUserId,
    ...(keptSessionId && { p_kept_session_id: keptSessionId }),
  });
  if (!error) return;
  void logError(
    "changeUserEmailAction",
    `Sessions stayed open after an email change: ${error.message}`,
    { code: error.code },
    { alert: true },
  );
}

async function updateEmailOfVersion(
  userId: string,
  { newEmail, expectedUpdatedAt }: z.infer<typeof changeEmailInputSchema>,
): Promise<AdminUserActionError | null> {
  if (!(await hasProfileVersion(userId, expectedUpdatedAt))) return "conflict";

  const { error } = await createServiceClient().auth.admin.updateUserById(userId, {
    email: newEmail,
  });
  if (!error) return null;
  void logError("changeUserEmailAction", error.message, { code: error.code });
  return mapAuthError(error);
}

export async function changeUserEmailAction(
  input: unknown,
): Promise<AdminUserActionResult<{ ok: true }>> {
  const parsed = changeEmailInputSchema.safeParse(input);
  if (!parsed.success) {
    return { data: null, error: "invalid_input" };
  }

  const ctx = await requireAdminAction(ATTEMPTED.changeEmail);
  if ("error" in ctx) return { data: null, error: "forbidden" };

  const guard = await assertCanModifyUser(ATTEMPTED.changeEmail, ctx.user.id, {
    id: parsed.data.userId,
  });
  if (!guard.ok) return { data: null, error: guard.error };

  try {
    const supabase = createServiceClient();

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
    const isSelf = guard.targetUserId === ctx.user.id;
    const keptSessionId = isSelf ? await readSessionId(ctx) : undefined;

    const refusal = await updateEmailOfVersion(guard.targetUserId, parsed.data);
    if (refusal) return { data: null, error: refusal };

    await closeSessions(guard.targetUserId, keptSessionId);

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
