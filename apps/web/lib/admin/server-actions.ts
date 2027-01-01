"use server";

import { z } from "zod/v4";
import { type AppErrorCode, toAppError } from "@repo/db/errors";
import { emailSchema, isSameEmail } from "@repo/validators";

import { env } from "@/lib/env";
import { type ActionError, actionFail, actionOk, type ActionResult } from "@/lib/actions/types";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { withAction } from "@/lib/actions/with-action";
import { failAction, type CodeOverrides } from "@/lib/errors/fail-action";
import { logAudit, logError, requireAudit } from "@/lib/logging";
import { createServiceClient } from "@/lib/supabase/service";
import { recordRefusal, type RefusalReason } from "@/lib/audit/record-refusal";
import { buildConfirmLink } from "../../../../supabase/functions/_shared/confirm-link.ts";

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
const loginSchema = z.object({ subject: supabaseSubject, email: z.string().min(1) });
type AppUserId = z.output<typeof appUserId>;
type SupabaseSubject = z.output<typeof supabaseSubject>;

interface ModifiableUser extends z.output<typeof loginSchema> {
  id: AppUserId;
}

const REASON_OF_REFUSAL: ReadonlyMap<AppErrorCode, RefusalReason> = new Map([
  ["cannot_modify_self", "cannot_modify_self"],
  ["cannot_modify_admin", "cannot_modify_admin"],
  ["not_found", "target_not_found"],
]);

interface Target {
  actorId: string;
  attemptedAction: AttemptedAction;
  targetUserId: AppUserId;
  expectedUpdatedAt?: string;
}

async function findModifiableUser({
  expectedUpdatedAt,
  ...attempt
}: Target): Promise<ActionResult<ModifiableUser>> {
  const { actorId, targetUserId: id } = attempt;
  const { data: logins, error } = await createServiceClient().rpc("get_supabase_login_subject", {
    p_actor_id: actorId,
    p_user_id: id,
    p_expected_updated_at: expectedUpdatedAt,
  });
  if (error) {
    const reason = REASON_OF_REFUSAL.get(toAppError(error).code);
    if (reason) await recordRefusal({ ...attempt, reason });
    return failAction("findModifiableUser", error);
  }
  if (logins.length === 0) return actionFail("not_found");
  const login = loginSchema.safeParse(logins[0]).data;
  return login ? actionOk({ id, ...login }) : failAction("findModifiableUser", "invalid_login");
}

interface UserChange<Input> {
  attemptedAction: AttemptedAction;
  schema: z.ZodType<Input>;
  rawInput: unknown;
}

function changeUserAsAdmin<Input extends { userId: AppUserId; expectedUpdatedAt?: string }, Reply>(
  { attemptedAction, schema, rawInput }: UserChange<Input>,
  change: (user: ModifiableUser, input: Input, adminId: string) => Promise<Reply | ActionError>,
): Promise<ActionResult<Reply>> {
  return withAction(attemptedAction, requireAdminAction, async ({ profile: admin }) => {
    const parsed = schema.safeParse(rawInput);
    if (!parsed.success) return actionFail("invalid_input");
    const { userId, expectedUpdatedAt } = parsed.data;

    const user = await findModifiableUser({
      actorId: admin.id,
      attemptedAction,
      targetUserId: userId,
      expectedUpdatedAt,
    });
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

    const stillModifiable = await findModifiableUser({
      actorId: adminId,
      attemptedAction: ATTEMPTED.recoveryLink,
      targetUserId: user.id,
    });
    if (stillModifiable.error) return stillModifiable;

    await requireAudit({
      actorId: adminId,
      action: "user.password_reset_link_generated_by_admin",
      entityType: "user",
      entityId: user.id,
    });

    const actionLink = buildConfirmLink(
      "recovery",
      data.properties.hashed_token,
      env.NEXT_PUBLIC_SITE_URL,
    );
    return { actionLink, email: user.email };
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
      actorId: adminId,
      action: "user.password_reset_email_sent_by_admin",
      entityType: "user",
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

export async function changeUserEmailAction(
  rawInput: unknown,
): Promise<ActionResult<{ oldAccessRemoved: boolean }>> {
  const attempt = {
    attemptedAction: ATTEMPTED.changeEmail,
    schema: changeEmailInputSchema,
    rawInput,
  };
  return changeUserAsAdmin(attempt, async (user, input, adminId) => {
    const { id, subject, email } = user;
    if (isSameEmail(input.newEmail, email)) return actionFail("email_exists");

    await requireAudit({
      actorId: adminId,
      action: "user.email_change_requested_by_admin",
      entityType: "user",
      entityId: id,
    });
    const { error } = await createServiceClient().auth.admin.updateUserById(subject, {
      email: input.newEmail,
    });
    if (error) return failAction("changeUserEmailAction", error, ADMIN_AUTH_CODES);

    const oldAccessRemoved = await removeOldAccess(id, subject);

    await logAudit({
      actorId: adminId,
      action: "user.email_changed_by_admin",
      entityType: "user",
      entityId: id,
      afterData: { changed_fields: ["email"], old_access_removed: oldAccessRemoved },
    });
    return { oldAccessRemoved };
  });
}
