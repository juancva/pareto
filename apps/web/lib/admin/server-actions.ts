"use server";

import { z } from "zod/v4";

import { AppError } from "@repo/db/errors";
import { env } from "@/lib/env";
import { type ActionError, actionFail, actionOk, type ActionResult } from "@/lib/actions/types";
import { failAction, type CodeOverrides } from "@/lib/errors/fail-action";
import { logAudit, logError } from "@/lib/logging";
import { requireAdminAction, type ActiveUserContext } from "@/lib/auth/action-guards";
import { createServiceClient } from "@/lib/supabase/service";
import { recordRefusal } from "@/lib/audit/record-refusal";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

const ADMIN_AUTH_CODES: CodeOverrides = {
  user_not_found: "not_found",
  validation_failed: "invalid_email",
};

const ATTEMPTED = {
  recoveryLink: "admin-users.generate-recovery-link",
  resetEmail: "admin-users.send-password-reset",
  changeEmail: "admin-users.change-email",
} as const;

type AttemptedAction = (typeof ATTEMPTED)[keyof typeof ATTEMPTED];

async function assertCanModifyUser(
  attemptedAction: AttemptedAction,
  actorUserId: string,
  target: { id: string } | { email: string },
): Promise<ActionResult<{ targetUserId: string }>> {
  const supabase = createServiceClient();
  const query = supabase.from("profiles").select("id, app_role");
  const lookup = "id" in target ? query.eq("id", target.id) : query.eq("email", target.email);
  const { data, error } = await lookup.maybeSingle();

  if (error) {
    return failAction("assertCanModifyUser", error);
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
    return actionFail("not_found");
  }

  if (data.id === actorUserId) return actionOk({ targetUserId: data.id });

  if (data.app_role === "admin") {
    await recordRefusal({
      actorId: actorUserId,
      attemptedAction,
      reason: "cannot_modify_admin",
      targetUserId: data.id,
    });
    return actionFail("cannot_modify_admin");
  }
  return actionOk({ targetUserId: data.id });
}

const recoveryLinkInputSchema = z.object({
  email: z.email(),
});

export async function generateRecoveryLinkAction(
  input: unknown,
): Promise<ActionResult<{ actionLink: string }>> {
  const ctx = await requireAdminAction(ATTEMPTED.recoveryLink);
  if ("error" in ctx) return ctx;

  const parsed = recoveryLinkInputSchema.safeParse(input);
  if (!parsed.success) return actionFail("invalid_input");

  const guard = await assertCanModifyUser(ATTEMPTED.recoveryLink, ctx.user.id, {
    email: parsed.data.email,
  });
  if (guard.error) return guard;

  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase.auth.admin.generateLink({
      type: "recovery",
      email: parsed.data.email,
    });
    if (error || !data?.properties?.hashed_token) {
      return failAction("generateRecoveryLinkAction", error ?? "no_hashed_token", ADMIN_AUTH_CODES);
    }

    await logAudit({
      userId: ctx.user.id,
      action: AUDIT_ACTIONS.USER_PASSWORD_RESET_LINK_GENERATED_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: guard.data.targetUserId,
    });

    const confirmUrl = new URL("/confirm", env.NEXT_PUBLIC_SITE_URL);
    confirmUrl.searchParams.set("token_hash", data.properties.hashed_token);
    confirmUrl.searchParams.set("type", "recovery");
    return actionOk({ actionLink: confirmUrl.toString() });
  } catch (err) {
    return failAction("generateRecoveryLinkAction", err);
  }
}

const sendResetEmailInputSchema = z.object({
  email: z.email(),
});

export async function sendPasswordResetEmailAction(
  input: unknown,
): Promise<ActionResult<{ ok: true }>> {
  const ctx = await requireAdminAction(ATTEMPTED.resetEmail);
  if ("error" in ctx) return ctx;

  const parsed = sendResetEmailInputSchema.safeParse(input);
  if (!parsed.success) return actionFail("invalid_input");

  const guard = await assertCanModifyUser(ATTEMPTED.resetEmail, ctx.user.id, {
    email: parsed.data.email,
  });
  if (guard.error) return guard;

  try {
    const supabase = createServiceClient();
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/update-password`,
    });
    if (error) {
      return failAction("sendPasswordResetEmailAction", error, ADMIN_AUTH_CODES);
    }

    await logAudit({
      userId: ctx.user.id,
      action: AUDIT_ACTIONS.USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: guard.data.targetUserId,
    });

    return actionOk({ ok: true });
  } catch (err) {
    return failAction("sendPasswordResetEmailAction", err);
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
  if (error) throw error;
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

async function belongsToAnotherUser(email: string, userId: string): Promise<boolean> {
  const { data, error } = await createServiceClient()
    .from("profiles")
    .select("id")
    .eq("email", email.toLowerCase())
    .neq("id", userId)
    .maybeSingle();
  if (error) void logError("changeUserEmailAction", error.message, { code: error.code });
  return data !== null;
}

async function updateEmailOfVersion(
  userId: string,
  { newEmail, expectedUpdatedAt }: z.infer<typeof changeEmailInputSchema>,
): Promise<ActionError | null> {
  if (!(await hasProfileVersion(userId, expectedUpdatedAt))) return actionFail("conflict");

  const { error } = await createServiceClient().auth.admin.updateUserById(userId, {
    email: newEmail,
  });
  if (!error) return null;

  const isDuplicate = error.status === 500 && (await belongsToAnotherUser(newEmail, userId));
  return failAction(
    "changeUserEmailAction",
    isDuplicate ? new AppError("email_exists", { cause: error }) : error,
    ADMIN_AUTH_CODES,
  );
}

export async function changeUserEmailAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const ctx = await requireAdminAction(ATTEMPTED.changeEmail);
  if ("error" in ctx) return ctx;

  const parsed = changeEmailInputSchema.safeParse(input);
  if (!parsed.success) return actionFail("invalid_input");

  const guard = await assertCanModifyUser(ATTEMPTED.changeEmail, ctx.user.id, {
    id: parsed.data.userId,
  });
  if (guard.error) return guard;

  try {
    const supabase = createServiceClient();

    const { data: existing, error: lookupError } = await supabase.auth.admin.getUserById(
      guard.data.targetUserId,
    );
    if (lookupError || !existing?.user) {
      return failAction("changeUserEmailAction", lookupError ?? "user_not_found", ADMIN_AUTH_CODES);
    }
    const oldEmail = existing.user.email ?? null;
    const isSelf = guard.data.targetUserId === ctx.user.id;
    const keptSessionId = isSelf ? await readSessionId(ctx) : undefined;

    const refusal = await updateEmailOfVersion(guard.data.targetUserId, parsed.data);
    if (refusal) return refusal;

    await closeSessions(guard.data.targetUserId, keptSessionId);

    await logAudit({
      userId: ctx.user.id,
      action: AUDIT_ACTIONS.USER_EMAIL_CHANGED_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: guard.data.targetUserId,
      beforeData: { email: oldEmail },
      afterData: { email: parsed.data.newEmail },
      unsafeAuditFullEmail: true,
    });

    return actionOk({ ok: true });
  } catch (err) {
    return failAction("changeUserEmailAction", err);
  }
}
