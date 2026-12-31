import { logger } from "../_shared/logger.ts";
import {
  composeDashboardInvitation,
  composeEmail,
  prepareEmail,
} from "../_shared/emails/compose.ts";
import type { EmailKey } from "../_shared/emails/catalog.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";
import { isRecord } from "../_shared/is-record.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";
import { createServiceClient } from "../_shared/supabase-client.ts";
import { makeTrackError, trackUnverifiedWebhook } from "../_shared/track-error.ts";

import { verifyWebhook } from "../_shared/verify-webhook.ts";
import {
  buildConfirmLink,
  type ConfirmLinkType,
  isConfirmLinkType,
} from "../_shared/confirm-link.ts";
import { buildFrom } from "../_shared/build-from.ts";
import { createSignUpCode, TooManyCodesError } from "./create-sign-up-code.ts";
import { pruneExpired, recordSent, shouldSuppress } from "./dedup.ts";

const SOURCE = "send-email-hook";
const admin = createServiceClient();
const trackError = makeTrackError(SOURCE, admin);
const service = { admin, trackError };

const MAX_BODY_BYTES = 32_768;

const DEDUP_TTL_MS = 5 * 60 * 1000;

const MAX_FIRST_PASSWORD_CHECK_MS = 1000;

const dedupStore = new Map<string, number>();

type SendEmailHookPayload = {
  user: {
    id: string | undefined;
    email: string;
    new_email: string | undefined;
  };
  email_data: {
    token: string | undefined;
    token_hash: string;
    redirect_to: string | undefined;
    email_action_type: EmailAction;
    token_hash_new: string | undefined;
    old_email: string | undefined;
  };
};

type EmailPlan = {
  recipient: string;
  dedupKey: string;
  compose: () => ReturnType<typeof composeEmail>;
};

const EMAIL_CHANGED_NOTICE = "email_changed_notification";
const PASSWORD_CHANGED_NOTICE = "password_changed_notification";
const CODE_ACTIONS = ["signup", "reauthentication"] as const;

type CodeAction = (typeof CODE_ACTIONS)[number];
type Notice = typeof EMAIL_CHANGED_NOTICE | typeof PASSWORD_CHANGED_NOTICE;
type EmailAction = ConfirmLinkType | CodeAction | Notice;

function isNotice(action: string): action is Notice {
  return action === EMAIL_CHANGED_NOTICE || action === PASSWORD_CHANGED_NOTICE;
}

function isCodeAction(action: string): action is CodeAction {
  return CODE_ACTIONS.some((known) => known === action);
}

const textOrNothing = (value: unknown) => (typeof value === "string" ? value : undefined);

function isFilled(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function missingField(user: Record<string, unknown>, emailData: Record<string, unknown>) {
  switch (emailData.email_action_type) {
    case EMAIL_CHANGED_NOTICE:
      return isFilled(emailData.old_email) ? null : "missing_old_email";
    case PASSWORD_CHANGED_NOTICE:
      return null;
    case "reauthentication":
      return isFilled(emailData.token) ? null : "missing_token";
    case "email_change":
      if (!isFilled(user.new_email)) return "missing_new_email";
  }
  return isFilled(emailData.token_hash) ? null : "missing_token_hash";
}

function validatePayload(
  body: unknown,
):
  | { ok: true; payload: SendEmailHookPayload }
  | { ok: false; status: 400 | 422; reason: string; action?: string } {
  if (!isRecord(body)) {
    return { ok: false, status: 400, reason: "body_not_object" };
  }
  const { user, email_data: emailData } = body;
  if (!isRecord(user) || !isFilled(user.email)) {
    return { ok: false, status: 400, reason: "missing_user_email" };
  }
  const action = isRecord(emailData) ? emailData.email_action_type : undefined;
  if (!isRecord(emailData) || typeof action !== "string") {
    return { ok: false, status: 400, reason: "missing_action_type" };
  }
  if (!isConfirmLinkType(action) && !isCodeAction(action) && !isNotice(action)) {
    return { ok: false, status: 422, reason: "no_template_for_action", action };
  }
  const missing = missingField(user, emailData);
  if (missing) return { ok: false, status: 400, reason: missing, action };
  return {
    ok: true,
    payload: {
      user: {
        id: textOrNothing(user.id),
        email: user.email,
        new_email: textOrNothing(user.new_email),
      },
      email_data: {
        token: textOrNothing(emailData.token),
        token_hash: textOrNothing(emailData.token_hash) ?? "",
        redirect_to: textOrNothing(emailData.redirect_to),
        email_action_type: action,
        token_hash_new: textOrNothing(emailData.token_hash_new),
        old_email: textOrNothing(emailData.old_email),
      },
    },
  };
}

const TEMPLATE_OF_LINK = {
  recovery: "reset_password",
  magiclink: "sign_in_link",
} as const satisfies Partial<Record<ConfirmLinkType, EmailKey>>;

function planEmailChangedNotice(
  { user, email_data }: SendEmailHookPayload,
  deliveryId: string,
): EmailPlan {
  const oldEmail = email_data.old_email ?? "";
  return {
    recipient: oldEmail,
    dedupKey: deliveryId,
    compose: () => composeEmail("email_changed", { new_email: user.email }, service),
  };
}

async function isFirstPassword({ user, email_data }: SendEmailHookPayload): Promise<boolean> {
  if (email_data.email_action_type !== PASSWORD_CHANGED_NOTICE) return false;
  const { data: isFirst, error } = await admin
    .rpc("is_awaiting_first_password", { p_subject: user.id ?? "" })
    .abortSignal(AbortSignal.timeout(MAX_FIRST_PASSWORD_CHECK_MS));
  if (error) trackError("could not tell a first password from a change", { error: error.message });
  return isFirst === true;
}

function planPasswordChangedNotice({ user }: SendEmailHookPayload, deliveryId: string): EmailPlan {
  return {
    recipient: user.email,
    dedupKey: deliveryId,
    compose: () => composeEmail("password_changed", {}, service),
  };
}

function planSignUpEmail({ user, email_data }: SendEmailHookPayload): EmailPlan {
  return {
    recipient: user.email,
    dedupKey: `${email_data.token_hash}:signup`,
    compose: async () => {
      const secret = await createSignUpCode(admin, user.email, email_data.token_hash);
      return composeEmail("confirm_email", { secret }, service);
    },
  };
}

function planReauthenticationEmail({ user, email_data }: SendEmailHookPayload): EmailPlan {
  const code = email_data.token ?? "";
  return {
    recipient: user.email,
    dedupKey: `${user.email}:${code}:reauthentication`,
    compose: () => composeEmail("verification_code", { secret: code }, service),
  };
}

function planLinkEmail(
  {
    recipient,
    tokenHash,
    redirectTo,
  }: Record<"recipient" | "tokenHash", string> & {
    redirectTo?: string;
  },
  actionType: ConfirmLinkType,
  compose: (secret: string) => ReturnType<EmailPlan["compose"]>,
): EmailPlan {
  return {
    recipient,
    dedupKey: `${tokenHash}:${actionType}`,
    compose: () => {
      const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "";
      return compose(buildConfirmLink(actionType, tokenHash, siteUrl, redirectTo));
    },
  };
}

function planEmailChange({ user, email_data }: SendEmailHookPayload): EmailPlan[] {
  const newEmail = user.new_email ?? "";
  const hashForNewAddress = email_data.token_hash;
  const hashForCurrentAddress = email_data.token_hash_new;
  let prepared: ReturnType<typeof prepareEmail<"confirm_new_email">> | undefined;
  const planFor = (recipient: string, tokenHash: string) =>
    planLinkEmail({ recipient, tokenHash }, "email_change", async (secret) => {
      prepared ??= prepareEmail("confirm_new_email", service);
      return (await prepared)({ secret, new_email: newEmail });
    });
  const toNewAddress = planFor(newEmail, hashForNewAddress);
  return isFilled(hashForCurrentAddress)
    ? [planFor(user.email, hashForCurrentAddress), toNewAddress]
    : [toNewAddress];
}

function planEmails(payload: SendEmailHookPayload, deliveryId: string): EmailPlan[] {
  const { user, email_data } = payload;
  const action = email_data.email_action_type;
  switch (action) {
    case EMAIL_CHANGED_NOTICE:
      return [planEmailChangedNotice(payload, deliveryId)];
    case PASSWORD_CHANGED_NOTICE:
      return [planPasswordChangedNotice(payload, deliveryId)];
    case "signup":
      return [planSignUpEmail(payload)];
    case "reauthentication":
      return [planReauthenticationEmail(payload)];
    case "email_change":
      return planEmailChange(payload);
    case "invite":
      return [
        planLinkEmail(
          {
            recipient: user.email,
            tokenHash: email_data.token_hash,
            redirectTo: email_data.redirect_to,
          },
          action,
          composeDashboardInvitation,
        ),
      ];
    default: {
      const { token_hash: tokenHash, redirect_to: redirectTo } = email_data;
      return [
        planLinkEmail({ recipient: user.email, tokenHash, redirectTo }, action, (secret) =>
          composeEmail(TEMPLATE_OF_LINK[action], { secret }, service),
        ),
      ];
    }
  }
}

async function sendPlanned(plan: EmailPlan, action: string): Promise<boolean> {
  const { subject, html, text } = await plan.compose();
  const { error } = await sendViaTransport({
    to: plan.recipient,
    subject,
    html,
    text,
    from: buildFrom(),
    template: action,
  });
  if (error) {
    trackError("transport reported failure", {
      action,
      code: error.code,
      provider_error: error.providerError,
    });
    return false;
  }
  recordSent(dedupStore, plan.dedupKey, Date.now());
  logger.info(SOURCE, "email sent", { action });
  return true;
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  const capped = await readWithBodyCap(req, MAX_BODY_BYTES);
  if (!capped.ok) {
    logger.warn(SOURCE, "payload too large", {
      byteLength: capped.byteLength,
      cap: capped.cap,
    });
    return jsonResponse(413, { error: "Payload too large" });
  }
  const rawBody = capped.raw;

  const versionedSecret = Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? "";
  const secret = versionedSecret.replace(/^v1,(?=whsec_)/, "");
  const deliveryId = req.headers.get("webhook-id");
  const verification = await verifyWebhook(
    rawBody,
    {
      id: deliveryId,
      timestamp: req.headers.get("webhook-timestamp"),
      signature: req.headers.get("webhook-signature"),
    },
    secret,
  );
  if (!verification.valid) {
    trackUnverifiedWebhook(SOURCE, trackError, verification.reason);
    return jsonResponse(401, { error: "Invalid signature" });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    trackError("payload is not valid JSON", {});
    return jsonResponse(400, { error: "Invalid JSON" });
  }
  const validated = validatePayload(parsed);
  if (!validated.ok) {
    const { status, reason, action } = validated;
    trackError("payload refused", { reason, action });
    return jsonResponse(status, { error: reason });
  }
  const action = validated.payload.email_data.email_action_type;

  if (await isFirstPassword(validated.payload)) {
    logger.info(SOURCE, "no notice for the password of a new account", { action });
    return jsonResponse(200, {});
  }

  const now = Date.now();
  if (dedupStore.size > 256) pruneExpired(dedupStore, now, DEDUP_TTL_MS);
  const pending = planEmails(validated.payload, deliveryId ?? "").filter(
    ({ dedupKey }) => !shouldSuppress(dedupStore, dedupKey, now, DEDUP_TTL_MS),
  );
  if (pending.length === 0) {
    logger.info(SOURCE, "duplicate suppressed", { action });
    return jsonResponse(200, {});
  }

  try {
    const sent = await Promise.all(pending.map((plan) => sendPlanned(plan, action)));
    return sent.every(Boolean)
      ? jsonResponse(200, {})
      : jsonResponse(502, { error: "Email could not be sent" });
  } catch (err) {
    if (err instanceof TooManyCodesError) {
      logger.warn(SOURCE, "too many sign-up codes for one address", { action });
      return refuseThroughAuth(429, "too_many_codes");
    }
    const message = err instanceof Error ? err.message : String(err);
    trackError("unhandled failure while sending", {
      action,
      error: message,
    });
    return jsonResponse(500, { error: "Internal error" });
  }
}

function refuseThroughAuth(httpCode: number, message: string): Response {
  return jsonResponse(200, { error: { http_code: httpCode, message } });
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

if (!Deno.env.get("SEND_EMAIL_HOOK_TEST")) {
  Deno.serve(handler);
}
