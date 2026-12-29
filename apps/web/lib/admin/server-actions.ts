"use server";

import { z } from "zod/v4";
import { emailSchema, isSameEmail } from "@repo/validators";

import { env } from "@/lib/env";
import { type ActionError, actionFail, actionOk, type ActionResult } from "@/lib/actions/types";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { withAction } from "@/lib/actions/with-action";
import { failAction, type CodeOverrides } from "@/lib/errors/fail-action";
import { logAudit, logError } from "@/lib/logging";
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

interface ModifiableUser {
  id: AppUserId;
  subject: SupabaseSubject;
  email: string;
}

async function refuseForbiddenTarget(
  attemptedAction: AttemptedAction,
  actorId: string,
  targetUserId: AppUserId,
): Promise<ActionError | null> {
  const { data, error } = await createServiceClient()
    .from("profiles")
    .select("id, app_role")
    .eq("id", targetUserId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) return failAction("refuseForbiddenTarget", error);

  const refusal = { actorId, attemptedAction, targetUserId };
  if (!data) {
    void logError("refuseForbiddenTarget", "target_profile_missing");
    await recordRefusal({ ...refusal, reason: "target_not_found" });
    return actionFail("not_found");
  }
  const isSelf = data.id === actorId;
  if (!isSelf && data.app_role !== "admin") return null;

  const reason = isSelf ? "cannot_modify_self" : "cannot_modify_admin";
  await recordRefusal({ ...refusal, reason });
  return actionFail(reason);
}

async function findLogin(id: AppUserId): Promise<ActionResult<ModifiableUser>> {
  const service = createServiceClient();
  const { data: rawSubject, error } = await service.rpc("get_supabase_login_subject", {
    p_user_id: id,
  });
  if (error) return failAction("findLogin", error);
  if (rawSubject === null) return actionFail("not_found");
  const subject = supabaseSubject.safeParse(rawSubject).data;
  if (!subject) return failAction("findLogin", "invalid_login_subject");

  const { data: login, error: lookupError } = await service.auth.admin.getUserById(subject);
  if (lookupError || !login?.user?.email) {
    return failAction("findLogin", lookupError ?? "user_not_found", ADMIN_AUTH_CODES);
  }
  if (login.user.id !== subject) return failAction("findLogin", "login_subject_mismatch");
  return actionOk({ id, subject, email: login.user.email });
}

interface UserChange<Input> {
  attemptedAction: AttemptedAction;
  schema: z.ZodType<Input>;
  rawInput: unknown;
}

function changeUserAsAdmin<Input extends { userId: AppUserId }, Reply>(
  { attemptedAction, schema, rawInput }: UserChange<Input>,
  change: (user: ModifiableUser, input: Input, adminId: string) => Promise<Reply | ActionError>,
): Promise<ActionResult<Reply>> {
  return withAction(attemptedAction, requireAdminAction, async ({ profile: admin }) => {
    const parsed = schema.safeParse(rawInput);
    if (!parsed.success) return actionFail("invalid_input");
    const { userId } = parsed.data;

    const refusal = await refuseForbiddenTarget(attemptedAction, admin.id, userId);
    if (refusal) return refusal;
    const user = await findLogin(userId);
    return user.error ? user : change(user.data, parsed.data, admin.id);
  });
}

const passwordResetInputSchema = z.object({
  userId: appUserId,
});

export async function generateRecoveryLinkAction(
  rawInput: unknown,
): Promise<ActionResult<{ actionLink: string; email: string }>> {
  const attempt = {
    attemptedAction: ATTEMPTED.recoveryLink,
    schema: passwordResetInputSchema,
    rawInput,
  };
  return changeUserAsAdmin(attempt, async (user, _input, adminId) => {
    const { data, error } = await createServiceClient().auth.admin.generateLink({
      type: "recovery",
      email: user.email,
    });
    if (error || !data?.properties?.hashed_token) {
      return failAction("generateRecoveryLinkAction", error ?? "no_hashed_token", ADMIN_AUTH_CODES);
    }
    if (data.user.id !== user.subject) {
      return failAction("generateRecoveryLinkAction", "link_for_another_user");
    }

    await logAudit({
      userId: adminId,
      action: AUDIT_ACTIONS.USER_PASSWORD_RESET_LINK_GENERATED_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: user.id,
    });

    const confirmUrl = new URL("/confirm", env.NEXT_PUBLIC_SITE_URL);
    confirmUrl.searchParams.set("token_hash", data.properties.hashed_token);
    confirmUrl.searchParams.set("type", "recovery");
    return { actionLink: confirmUrl.toString(), email: user.email };
  });
}

export async function sendPasswordResetEmailAction(
  rawInput: unknown,
): Promise<ActionResult<{ email: string }>> {
  const attempt = {
    attemptedAction: ATTEMPTED.resetEmail,
    schema: passwordResetInputSchema,
    rawInput,
  };
  return changeUserAsAdmin(attempt, async ({ id, email }, _input, adminId) => {
    const { error } = await createServiceClient().auth.resetPasswordForEmail(email);
    if (error) return failAction("sendPasswordResetEmailAction", error, ADMIN_AUTH_CODES);

    await logAudit({
      userId: adminId,
      action: AUDIT_ACTIONS.USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: id,
    });
    return { email };
  });
}

const changeEmailInputSchema = z.object({
  userId: appUserId,
  newEmail: emailSchema,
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
  { id, subject, email }: ModifiableUser,
  { newEmail, expectedUpdatedAt }: z.infer<typeof changeEmailInputSchema>,
): Promise<ActionError | null> {
  if (!(await hasProfileVersion(id, expectedUpdatedAt))) return actionFail("conflict");
  if (isSameEmail(newEmail, email)) return actionFail("email_exists");

  const { error } = await createServiceClient().auth.admin.updateUserById(subject, {
    email: newEmail,
  });
  if (!error) return null;

  return failAction("changeUserEmailAction", error, ADMIN_AUTH_CODES);
}

export async function changeUserEmailAction(
  rawInput: unknown,
): Promise<ActionResult<{ oldAccessRemoved: boolean }>> {
  const attempt = {
    attemptedAction: ATTEMPTED.changeEmail,
    schema: changeEmailInputSchema,
    rawInput,
  };
  return changeUserAsAdmin(attempt, async (user, input, adminId) => {
    const refusal = await updateEmailOfVersion(user, input);
    if (refusal) return refusal;

    const { id, subject, email } = user;
    const oldAccessRemoved = await removeOldAccess(id, subject);

    await logAudit({
      userId: adminId,
      action: AUDIT_ACTIONS.USER_EMAIL_CHANGED_BY_ADMIN,
      entityType: ENTITY_TYPES.USER,
      entityId: id,
      beforeData: { email },
      afterData: { email: input.newEmail },
      unsafeAuditFullEmail: true,
    });
    return { oldAccessRemoved };
  });
}
