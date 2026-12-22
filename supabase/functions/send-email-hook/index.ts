import { render } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";
import "npm:react-dom@19.3.1";

import { logger } from "../_shared/logger.ts";
import { type Brand, getBrand } from "../_shared/get-brand.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";

import { verifyStandardWebhook } from "../_shared/verify-webhook.ts";
import { buildActionUrl, type EmailActionType } from "./build-action-url.ts";
import { buildFrom } from "../_shared/build-from.ts";
import { pruneExpired, recordSent, shouldSuppress } from "./dedup.ts";

import ConfirmationEmail from "./templates/confirmation.tsx";
import MagicLinkEmail from "./templates/magic-link.tsx";
import PasswordResetEmail from "./templates/password-reset.tsx";
import EmailChangeEmail from "./templates/email-change.tsx";
import EmailChangedEmail from "./templates/email-changed.tsx";
import InviteEmail from "./templates/invite.tsx";

const MAX_BODY_BYTES = 32_768;

const DEDUP_TTL_MS = 5 * 60 * 1000;

const dedupStore = new Map<string, number>();

type SendEmailHookPayload = {
  user: { email: string; new_email?: string };
  email_data: {
    token_hash: string;
    redirect_to?: string;
    email_action_type: string;
    site_url?: string;
    token_hash_new?: string;
    old_email?: string;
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
  compose: (brand: Brand) => TemplateChoice;
};

const EMAIL_CHANGED_NOTICE = "email_changed_notification";

function isFilled(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function validatePayload(body: unknown):
  | { ok: true; payload: SendEmailHookPayload }
  | {
      ok: false;
      reason: string;
    } {
  if (!body || typeof body !== "object") return { ok: false, reason: "body_not_object" };
  const b = body as Record<string, unknown>;
  const user = b.user as Record<string, unknown> | undefined;
  const emailData = b.email_data as Record<string, unknown> | undefined;
  if (!user || !isFilled(user.email)) {
    return { ok: false, reason: "missing_user_email" };
  }
  if (!emailData || typeof emailData.email_action_type !== "string") {
    return { ok: false, reason: "missing_action_type" };
  }
  const isEmailChangedNotice = emailData.email_action_type === EMAIL_CHANGED_NOTICE;
  if (isEmailChangedNotice && !isFilled(emailData.old_email)) {
    return { ok: false, reason: "missing_old_email" };
  }
  if (!isEmailChangedNotice && !isFilled(emailData.token_hash)) {
    return { ok: false, reason: "missing_token_hash" };
  }
  if (emailData.email_action_type === "email_change" && !isFilled(user.new_email)) {
    return { ok: false, reason: "missing_new_email" };
  }
  return { ok: true, payload: body as SendEmailHookPayload };
}

function selectTemplate(
  actionType: EmailActionType,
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
    case "reauthentication":
      return {
        subject: "Your sign-in link",
        element: React.createElement(MagicLinkEmail, props),
      };
    case "signup":
      return {
        subject: "Confirm your email",
        element: React.createElement(ConfirmationEmail, props),
      };
    case "email_change":
      return {
        subject: "Confirm your new email",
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

function planLinkEmail({ user, email_data }: SendEmailHookPayload): EmailPlan {
  const actionType = email_data.email_action_type as EmailActionType;
  const isEmailChange = actionType === "email_change";
  const linkToken =
    isEmailChange && email_data.token_hash_new?.trim()
      ? email_data.token_hash_new
      : email_data.token_hash;
  return {
    recipient: isEmailChange ? (user.new_email ?? user.email) : user.email,
    dedupKey: `${linkToken}:${actionType}`,
    compose: ({ appName, logoUrl, supportEmail }) => {
      // GoTrue's site_url points at its own API, not at the web app that serves /confirm.
      const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? email_data.site_url ?? "";
      const actionUrl = buildActionUrl(actionType, linkToken, siteUrl, email_data.redirect_to);
      return selectTemplate(
        actionType,
        { appName, actionUrl, logoUrl, supportEmail: supportEmail || undefined },
        user.new_email ?? user.email,
      );
    },
  };
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  const capped = await readWithBodyCap(req, MAX_BODY_BYTES);
  if (!capped.ok) {
    logger.warn("send-email-hook", "payload too large", {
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
    logger.error("send-email-hook", "signature verification failed", {
      reason: verification.reason,
    });
    return jsonResponse(401, { error: "Invalid signature" });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    logger.error("send-email-hook", "payload is not valid JSON");
    return jsonResponse(400, { error: "Invalid JSON" });
  }
  const validated = validatePayload(parsed);
  if (!validated.ok) {
    logger.error("send-email-hook", "payload shape invalid", { reason: validated.reason });
    return jsonResponse(400, { error: "Invalid payload" });
  }
  const action = validated.payload.email_data.email_action_type;
  const { recipient, dedupKey, compose } =
    action === EMAIL_CHANGED_NOTICE
      ? planEmailChangedNotice(validated.payload)
      : planLinkEmail(validated.payload);

  const now = Date.now();
  if (dedupStore.size > 256) pruneExpired(dedupStore, now, DEDUP_TTL_MS);
  if (shouldSuppress(dedupStore, dedupKey, now, DEDUP_TTL_MS)) {
    logger.info("send-email-hook", "duplicate suppressed", {
      action,
    });
    return jsonResponse(200, {});
  }

  try {
    const brand = await getBrand();
    const from = buildFrom(brand.appName, Deno.env.get("RESEND_FROM_EMAIL") ?? "");
    const { subject, element } = compose(brand);

    const html = await render(element);
    const text = await render(element, { plainText: true });

    const result = await sendViaTransport({
      to: recipient,
      subject,
      html,
      text,
      from,
      template: action,
    });
    if (result.error) {
      logger.error("send-email-hook", "transport reported failure", {
        action,
        code: result.error.code,
      });
      return jsonResponse(502, { error: "Email could not be sent" });
    }

    // Record only after a confirmed send, or a failed send blocks GoTrue's retry.
    recordSent(dedupStore, dedupKey, now);
    logger.info("send-email-hook", "email sent", { action });
    return jsonResponse(200, {});
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error("send-email-hook", "unhandled failure while sending", {
      action,
      error: message,
    });
    return jsonResponse(500, { error: "Internal error" });
  }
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
