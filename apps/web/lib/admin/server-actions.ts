"use server";

import { z } from "zod/v4";

import { env } from "@/lib/env";
import { type ActionError, actionFail, actionOk, type ActionResult } from "@/lib/actions/types";
import { failAction, type CodeOverrides } from "@/lib/errors/fail-action";
import { logAudit, logError } from "@/lib/logging";
import { requireAdminAction } from "@/lib/auth/action-guards";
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

const appUserId = z.guid().brand<"AppUserId">();
const supabaseSubject = z.guid().brand<"SupabaseSubject">();
type AppUserId = z.output<typeof appUserId>;
type SupabaseSubject = z.output<typeof supabaseSubject>;

async function assertCanModifyUser(
  attemptedAction: AttemptedAction,
  actorUserId: string,
  targetUserId: AppUserId,
): Promise<ActionResult<{ targetUserId: AppUserId; subject: SupabaseSubject; email: string }>> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("profiles")
    .select("id, app_role")
    .eq("id", targetUserId)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) {
    return failAction("assertCanModifyUser", error);
  }
  if (!data) {
    void logError("assertCanModifyUser", "target_profile_missing");
    await recordRefusal({
      actorId: actorUserId,
      attemptedAction,
      reason: "target_not_found",
      targetUserId,
    });
    return actionFail("not_found");
  }

  const isSelf = data.id === actorUserId;
  if (isSelf || data.app_role === "admin") {
    const reason = isSelf ? "cannot_modify_self" : "cannot_modify_admin";
    await recordRefusal({
      actorId: actorUserId,
      attemptedAction,
      reason,
      targetUserId: data.id,
    });
    return actionFail(reason);
  }
  const { data: rawSubject, error: loginError } = await service.rpc("get_supabase_login_subject", {
    p_user_id: data.id,
  });
  if (loginError) return failAction("assertCanModifyUser", loginError);
  if (rawSubject === null) return actionFail("not_found");
  const subject = supabaseSubject.safeParse(rawSubject).data;
  if (!subject) return failAction("assertCanModifyUser", "invalid_login_subject");

  const { data: login, error: lookupError } = await service.auth.admin.getUserById(subject);
  if (lookupError || !login?.user?.email) {
    return failAction("assertCanModifyUser", lookupError ?? "user_not_found", ADMIN_AUTH_CODES);
  }
  if (login.user.id !== subject) return failAction("assertCanModifyUser", "login_subject_mismatch");
  return actionOk({ targetUserId: appUserId.parse(data.id), subject, email: login.user.email });
}

const passwordResetInputSchema = z.object({
  userId: appUserId,
});

export async function generateRecoveryLinkAction(
  input: unknown,
): Promise<ActionResult<{ actionLink: string }>> {
  const ctx = await requireAdminAction(ATTEMPTED.recoveryLink);
  if ("error" in ctx) return ctx;

  const parsed = passwordResetInputSchema.safeParse(input);
  if (!parsed.success) return actionFail("invalid_input");

  const guard = await assertCanModifyUser(
    ATTEMPTED.recoveryLink,
    ctx.profile.id,
    parsed.data.userId,
  );
  if (guard.error) return guard;

  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase.auth.admin.generateLink({
      type: "recovery",
      email: guard.data.email,
    });
    if (error || !data?.properties?.hashed_token) {
      return failAction("generateRecoveryLinkAction", error ?? "no_hashed_token", ADMIN_AUTH_CODES);
    }
    if (data.user.id !== guard.data.subject) {
      return failAction("generateRecoveryLinkAction", "link_for_another_user");
    }

    await logAudit({
      userId: ctx.profile.id,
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

export async function sendPasswordResetEmailAction(
  input: unknown,
): Promise<ActionResult<{ email: string }>> {
  const ctx = await requireAdminAction(ATTEMPTED.resetEmail);
  if ("error" in ctx) return ctx;

  const parsed = passwordResetInputSchema.safeParse(input);
  if (!parsed.success) return actionFail("invalid_input");

  const guard = await assertCanModifyUser(ATTEMPTED.resetEmail, ctx.profile.id, parsed.data.userId);
  if (guard.error) return guard;

  try {
    const supabase = createServiceClient();
    const { error } = await supabase.auth.resetPasswordForEmail(guard.data.email, {
      redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/update-password`,
    });
    if (error) {
      return failAction("sendPasswordResetEmailAction", error, ADMIN_AUTH_CODES);
    }

    await logAudit({
      userId: ctx.profile.id,
      action: AUDIT_ACTIONS.USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: guard.data.targetUserId,
    });

    return actionOk({ email: guard.data.email });
  } catch (err) {
    return failAction("sendPasswordResetEmailAction", err);
  }
}

const changeEmailInputSchema = z.object({
  userId: appUserId,
  newEmail: z.email(),
  expectedUpdatedAt: z.iso.datetime({ offset: true }),
});

async function hasProfileVersion(userId: AppUserId, updatedAt: string): Promise<boolean> {
  const { data, error } = await createServiceClient()
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .eq("updated_at", updatedAt)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}

async function removeOldAccess(
  targetUserId: AppUserId,
  expectedSubject: SupabaseSubject,
): Promise<boolean> {
  const service = createServiceClient();
  const args = {
    p_user_id: targetUserId,
    p_expected_subject: expectedSubject,
  };
  const close = () => service.rpc("close_supabase_login_sessions", args);
  let { error } = await close();
  if (error && error.code !== "22023") ({ error } = await close());
  if (!error) return true;
  await logError(
    "changeUserEmailAction",
    `Credential revocation could not be verified after an administrator changed an email: ${error.message}`,
    { code: error.code, userId: targetUserId, expectedSubject },
    { alert: true },
  );
  return false;
}

async function updateEmailOfVersion(
  userId: AppUserId,
  subject: SupabaseSubject,
  { newEmail, expectedUpdatedAt }: z.infer<typeof changeEmailInputSchema>,
): Promise<ActionError | null> {
  if (!(await hasProfileVersion(userId, expectedUpdatedAt))) return actionFail("conflict");

  const { error } = await createServiceClient().auth.admin.updateUserById(subject, {
    email: newEmail,
  });
  if (!error) return null;

  return failAction("changeUserEmailAction", error, ADMIN_AUTH_CODES);
}

export async function changeUserEmailAction(
  input: unknown,
): Promise<ActionResult<{ oldAccessRemoved: boolean }>> {
  const ctx = await requireAdminAction(ATTEMPTED.changeEmail);
  if ("error" in ctx) return ctx;

  const parsed = changeEmailInputSchema.safeParse(input);
  if (!parsed.success) return actionFail("invalid_input");

  const guard = await assertCanModifyUser(
    ATTEMPTED.changeEmail,
    ctx.profile.id,
    parsed.data.userId,
  );
  if (guard.error) return guard;

  try {
    const refusal = await updateEmailOfVersion(
      guard.data.targetUserId,
      guard.data.subject,
      parsed.data,
    );
    if (refusal) return refusal;

    const oldAccessRemoved = await removeOldAccess(guard.data.targetUserId, guard.data.subject);

    await logAudit({
      userId: ctx.profile.id,
      action: AUDIT_ACTIONS.USER_EMAIL_CHANGED_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: guard.data.targetUserId,
      beforeData: { email: guard.data.email },
      afterData: { email: parsed.data.newEmail },
      unsafeAuditFullEmail: true,
    });

    return actionOk({ oldAccessRemoved });
  } catch (err) {
    return failAction("changeUserEmailAction", err);
  }
}
