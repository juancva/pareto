"use server";

import { z } from "zod/v4";

import { env } from "@/lib/env";
import { actionFail, actionOk, type ActionResult } from "@/lib/actions/types";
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

async function assertCanModifyUser(
  attemptedAction: string,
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
    return actionFail("cannot_modify_admin");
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
  const parsed = recoveryLinkInputSchema.safeParse(input);
  if (!parsed.success) return actionFail("invalid_input");

  const ctx = await requireAdminAction("generateRecoveryLinkAction");
  if ("error" in ctx) return ctx;

  const guard = await assertCanModifyUser("generateRecoveryLinkAction", ctx.user.id, {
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
  const parsed = sendResetEmailInputSchema.safeParse(input);
  if (!parsed.success) return actionFail("invalid_input");

  const ctx = await requireAdminAction("sendPasswordResetEmailAction");
  if ("error" in ctx) return ctx;

  const guard = await assertCanModifyUser("sendPasswordResetEmailAction", ctx.user.id, {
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
});

async function closeSessionsOfOther(targetUserId: string, actorId: string): Promise<void> {
  if (targetUserId === actorId) return;
  const { error } = await createServiceClient().rpc("close_user_sessions", {
    p_user_id: targetUserId,
  });
  if (!error) return;
  void logError(
    "changeUserEmailAction",
    `Sessions stayed open after an email change: ${error.message}`,
    { code: error.code },
    { alert: true },
  );
}

export async function changeUserEmailAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = changeEmailInputSchema.safeParse(input);
  if (!parsed.success) return actionFail("invalid_input");

  const ctx = await requireAdminAction("changeUserEmailAction");
  if ("error" in ctx) return ctx;

  const guard = await assertCanModifyUser("changeUserEmailAction", ctx.user.id, {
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

    const { error } = await supabase.auth.admin.updateUserById(guard.data.targetUserId, {
      email: parsed.data.newEmail,
    });
    if (error) {
      return failAction("changeUserEmailAction", error, ADMIN_AUTH_CODES);
    }

    await closeSessionsOfOther(guard.data.targetUserId, ctx.user.id);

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
