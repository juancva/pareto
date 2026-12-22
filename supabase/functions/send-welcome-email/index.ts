import { render } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";
import "npm:react-dom@19.3.1";

import { readWithBodyCap } from "../_shared/body-cap.ts";
import { buildFrom } from "../_shared/build-from.ts";
import { getBrand } from "../_shared/get-brand.ts";
import { logger } from "../_shared/logger.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";
import { createServiceClient } from "../_shared/supabase-client.ts";
import { makeTrackError } from "../_shared/track-error.ts";
import { verifyStandardWebhook } from "../_shared/verify-webhook.ts";

import WelcomeEmail, { welcomeSubject } from "./welcome.tsx";

const SOURCE = "send-welcome-email";
const MAX_BODY_BYTES = 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const admin = createServiceClient();
const trackError = makeTrackError(SOURCE, admin);

type Recipient = { email: string; name?: string };

function succeed(sent: boolean): Response {
  return Response.json({ data: { sent }, error: null });
}

function fail(status: number, code: string, message: string): Response {
  return Response.json({ data: null, error: { code, message } }, { status });
}

function readUserId(rawBody: string): string | null {
  try {
    const userId = JSON.parse(rawBody)?.user_id;
    return typeof userId === "string" && UUID_RE.test(userId) ? userId : null;
  } catch {
    return null;
  }
}

async function findRecipient(userId: string): Promise<Recipient | null> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error && error.status !== 404) throw error;
  if (!data.user?.email) return null;
  const name = data.user.user_metadata?.full_name;
  return { email: data.user.email, name: typeof name === "string" ? name : undefined };
}

async function isUnwanted(userId: string): Promise<boolean> {
  const [alreadySent, enabled] = await Promise.all([
    admin.rpc("has_welcome_email", { p_user_id: userId }),
    admin.rpc("get_notification_flag", { p_key: "email_welcome_enabled" }),
  ]);
  const error = alreadySent.error ?? enabled.error;
  if (error) {
    await trackError("could not check whether to send, sending anyway", {
      user_id: userId,
      error: error.message,
    });
  }
  return alreadySent.data === true || enabled.data === false;
}

async function sendWelcome(userId: string, recipient: Recipient): Promise<Response> {
  const brand = await getBrand();
  const element = React.createElement(WelcomeEmail, {
    ...brand,
    supportEmail: brand.supportEmail || undefined,
    userName: recipient.name,
  });
  const { data, error } = await sendViaTransport({
    to: recipient.email,
    subject: welcomeSubject(brand.appName),
    html: await render(element),
    text: await render(element, { plainText: true }),
    from: buildFrom(brand.appName, Deno.env.get("RESEND_FROM_EMAIL") ?? ""),
    template: "welcome",
    userId,
    idempotencyKey: `welcome-email/${userId}`,
  });
  if (!error) return succeed(data !== null);
  await trackError("the welcome email was not sent", { user_id: userId, code: error.code });
  return fail(502, error.code, error.message);
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return fail(405, "VAL_001", "Method not allowed");

  const capped = await readWithBodyCap(req, MAX_BODY_BYTES);
  if (!capped.ok) return fail(413, "VAL_005", "Payload too large");

  const verification = await verifyStandardWebhook(
    capped.raw,
    {
      id: req.headers.get("webhook-id"),
      timestamp: req.headers.get("webhook-timestamp"),
      signature: req.headers.get("webhook-signature"),
    },
    Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? "",
  );
  if (!verification.valid) {
    logger.error(SOURCE, "signature verification failed", { reason: verification.reason });
    return fail(401, "AUTH_002", "Invalid signature");
  }

  const userId = readUserId(capped.raw);
  if (!userId) return fail(400, "VAL_001", "Invalid user_id");

  try {
    const recipient = await findRecipient(userId);
    if (!recipient) return fail(404, "VAL_004", "User not found");
    if (await isUnwanted(userId)) return succeed(false);
    return await sendWelcome(userId, recipient);
  } catch (err) {
    await trackError("unhandled failure while sending", {
      user_id: userId,
      error: err instanceof Error ? err.message : String(err),
    });
    return fail(500, "SYS_001", "An unexpected error occurred.");
  }
}

if (!Deno.env.get("SEND_WELCOME_EMAIL_TEST")) {
  Deno.serve(handler);
}
