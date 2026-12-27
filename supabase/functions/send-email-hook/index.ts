import { render } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";
import "npm:react-dom@19.3.1";

import { logger } from "../_shared/logger.ts";
import { type Brand, getBrand } from "../_shared/get-brand.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";
import { isRecord } from "../_shared/is-record.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";
import { createServiceClient } from "../_shared/supabase-client.ts";
import { makeTrackError, trackUnverifiedWebhook } from "../_shared/track-error.ts";

import { verifyStandardWebhook } from "./verify-webhook.ts";
import { buildActionUrl, isLinkAction, type LinkAction } from "./build-action-url.ts";
import { buildFrom } from "../_shared/build-from.ts";
import { createSignUpCode, TooManyCodesError } from "./create-sign-up-code.ts";
import { pruneExpired, recordSent, shouldSuppress } from "./dedup.ts";

import ConfirmationEmail from "./templates/confirmation.tsx";
import MagicLinkEmail from "./templates/magic-link.tsx";
import PasswordResetEmail from "./templates/password-reset.tsx";
import EmailChangeEmail from "./templates/email-change.tsx";
import EmailChangedEmail from "./templates/email-changed.tsx";
import PasswordChangedEmail from "./templates/password-changed.tsx";
import InviteEmail from "./templates/invite.tsx";
import ReauthenticationEmail from "./templates/reauthentication.tsx";

const SOURCE = "send-email-hook";
const admin = createServiceClient();
const trackError = makeTrackError(SOURCE, admin);

const MAX_BODY_BYTES = 32_768;

const DEDUP_TTL_MS = 5 * 60 * 1000;

const dedupStore = new Map<string, number>();

type SendEmailHookPayload = {
  user: {
    email: string;
    new_email: string | undefined;
    email_confirmed_at: string | undefined;
  };
  email_data: {
    token: string | undefined;
    token_hash: string;
    redirect_to: string | undefined;
    email_action_type: EmailAction;
    site_url: string | undefined;
    token_hash_new: string | undefined;
    old_email: string | undefined;
  };
};

type TemplateChoice = {
  subject: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each template has its own props; Deno rejects ReactElement<unknown>
  element: React.ReactElement<any>;
};

type EmailPlan = {
  recipient: string;
  dedupKey: string;
  compose: (brand: Brand) => TemplateChoice | Promise<TemplateChoice>;
};

const EMAIL_CHANGED_NOTICE = "email_changed_notification";
const PASSWORD_CHANGED_NOTICE = "password_changed_notification";
const SIGN_UP_WINDOW_MS = 60 * 60 * 1000;
const CODE_ACTIONS = ["signup", "reauthentication"] as const;

type CodeAction = (typeof CODE_ACTIONS)[number];
type Notice = typeof EMAIL_CHANGED_NOTICE | typeof PASSWORD_CHANGED_NOTICE;
type EmailAction = LinkAction | CodeAction | Notice;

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
  if (!isLinkAction(action) && !isCodeAction(action) && !isNotice(action)) {
    return { ok: false, status: 422, reason: "no_template_for_action", action };
  }
  const missing = missingField(user, emailData);
  if (missing) return { ok: false, status: 400, reason: missing, action };
  return {
    ok: true,
    payload: {
      user: {
        email: user.email,
        new_email: textOrNothing(user.new_email),
        email_confirmed_at: textOrNothing(user.email_confirmed_at),
      },
      email_data: {
        token: textOrNothing(emailData.token),
        token_hash: textOrNothing(emailData.token_hash) ?? "",
        redirect_to: textOrNothing(emailData.redirect_to),
        email_action_type: action,
        site_url: textOrNothing(emailData.site_url),
        token_hash_new: textOrNothing(emailData.token_hash_new),
        old_email: textOrNothing(emailData.old_email),
      },
    },
  };
}

function selectTemplate(
  actionType: LinkAction,
  props: { appName: string; actionUrl: string; logoUrl?: string; supportEmail?: string },
  newEmail: string,
): TemplateChoice {
  switch (actionType) {
    case "recovery":
      return {
        subject: "Reset your password",
        element: React.createElement(PasswordResetEmail, props),
      };
    case "magiclink":
      return {
        subject: "Your sign-in link",
        element: React.createElement(MagicLinkEmail, props),
      };
    case "email_change":
      return {
        subject: "Approve your email change",
        element: React.createElement(EmailChangeEmail, { ...props, newEmail }),
      };
    case "invite":
      return {
        subject: "You have been invited",
        element: React.createElement(InviteEmail, props),
      };
  }
}

function planEmailChangedNotice({ user, email_data }: SendEmailHookPayload): EmailPlan {
  const oldEmail = email_data.old_email ?? "";
  return {
    recipient: oldEmail,
    dedupKey: `${oldEmail}:${user.email}:${EMAIL_CHANGED_NOTICE}`,
    compose: ({ appName, logoUrl, supportEmail }) => ({
      subject: "Your email address was changed",
      element: React.createElement(EmailChangedEmail, {
        appName,
        logoUrl,
        supportEmail: supportEmail || undefined,
        newEmail: user.email,
      }),
    }),
  };
}

function isFinishingSignUp({ user, email_data }: SendEmailHookPayload): boolean {
  if (email_data.email_action_type !== PASSWORD_CHANGED_NOTICE) return false;
  return Date.now() - Date.parse(user.email_confirmed_at ?? "") < SIGN_UP_WINDOW_MS;
}

function planPasswordChangedNotice({ user }: SendEmailHookPayload): EmailPlan {
  return {
    recipient: user.email,
    dedupKey: crypto.randomUUID(),
    compose: ({ appName, logoUrl, supportEmail }) => ({
      subject: "Your password was changed",
      element: React.createElement(PasswordChangedEmail, {
        appName,
        logoUrl,
        supportEmail: supportEmail || undefined,
      }),
    }),
  };
}

function planSignUpEmail({ user, email_data }: SendEmailHookPayload): EmailPlan {
  return {
    recipient: user.email,
    dedupKey: `${email_data.token_hash}:signup`,
    compose: async ({ appName, logoUrl, supportEmail }) => ({
      subject: "Confirm your email",
      element: React.createElement(ConfirmationEmail, {
        appName,
        logoUrl,
        supportEmail: supportEmail || undefined,
        code: await createSignUpCode(admin, user.email, email_data.token_hash),
      }),
    }),
  };
}

function planReauthenticationEmail({ user, email_data }: SendEmailHookPayload): EmailPlan {
  const code = email_data.token ?? "";
  return {
    recipient: user.email,
    dedupKey: `${user.email}:${code}:reauthentication`,
    compose: ({ appName, logoUrl, supportEmail }) => ({
      subject: "Your verification code",
      element: React.createElement(ReauthenticationEmail, {
        appName,
        logoUrl,
        supportEmail: supportEmail || undefined,
        code,
      }),
    }),
  };
}

function planLinkEmail(
  { user, email_data }: SendEmailHookPayload,
  actionType: LinkAction,
  recipient: string,
  tokenHash: string,
): EmailPlan {
  return {
    recipient,
    dedupKey: `${tokenHash}:${actionType}`,
    compose: ({ appName, logoUrl, supportEmail }) => {
      // GoTrue's site_url points at its own API, not at the web app that serves /confirm.
      const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? email_data.site_url ?? "";
      const actionUrl = buildActionUrl(actionType, tokenHash, siteUrl, email_data.redirect_to);
      return selectTemplate(
        actionType,
        { appName, actionUrl, logoUrl, supportEmail: supportEmail || undefined },
        user.new_email ?? user.email,
      );
    },
  };
}

function planEmailChange(payload: SendEmailHookPayload): EmailPlan[] {
  const { user, email_data } = payload;
  const hashForNewAddress = email_data.token_hash;
  const hashForCurrentAddress = email_data.token_hash_new;
  const toNewAddress = planLinkEmail(
    payload,
    "email_change",
    user.new_email ?? "",
    hashForNewAddress,
  );
  return isFilled(hashForCurrentAddress)
    ? [planLinkEmail(payload, "email_change", user.email, hashForCurrentAddress), toNewAddress]
    : [toNewAddress];
}

function planEmails(payload: SendEmailHookPayload): EmailPlan[] {
  const { user, email_data } = payload;
  const action = email_data.email_action_type;
  switch (action) {
    case EMAIL_CHANGED_NOTICE:
      return [planEmailChangedNotice(payload)];
    case PASSWORD_CHANGED_NOTICE:
      return [planPasswordChangedNotice(payload)];
    case "signup":
      return [planSignUpEmail(payload)];
    case "reauthentication":
      return [planReauthenticationEmail(payload)];
    case "email_change":
      return planEmailChange(payload);
    default:
      return [planLinkEmail(payload, action, user.email, email_data.token_hash)];
  }
}

async function sendPlanned(plan: EmailPlan, action: string, brand: Brand): Promise<boolean> {
  const { subject, element } = await plan.compose(brand);
  const { error } = await sendViaTransport({
    to: plan.recipient,
    subject,
    html: await render(element),
    text: await render(element, { plainText: true }),
    from: buildFrom(brand.appName, Deno.env.get("RESEND_FROM_EMAIL") ?? ""),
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
  // Record only after a confirmed send, or a failed send blocks GoTrue's retry.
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

  const secret = Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? "";
  const verification = await verifyStandardWebhook(
    rawBody,
    {
      id: req.headers.get("webhook-id"),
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

  if (isFinishingSignUp(validated.payload)) {
    logger.info(SOURCE, "no notice for the password of a new account", { action });
    return jsonResponse(200, {});
  }

  const now = Date.now();
  if (dedupStore.size > 256) pruneExpired(dedupStore, now, DEDUP_TTL_MS);
  const pending = planEmails(validated.payload).filter(
    ({ dedupKey }) => !shouldSuppress(dedupStore, dedupKey, now, DEDUP_TTL_MS),
  );
  if (pending.length === 0) {
    logger.info(SOURCE, "duplicate suppressed", { action });
    return jsonResponse(200, {});
  }

  try {
    const brand = await getBrand();
    const sent = await Promise.all(pending.map((plan) => sendPlanned(plan, action, brand)));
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
