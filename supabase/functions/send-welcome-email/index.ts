import type { User } from "npm:@supabase/supabase-js@2";
import { render } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";
import "npm:react-dom@19.3.1";

import { buildFrom } from "../_shared/build-from.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { getBrand } from "../_shared/get-brand.ts";
import { checkRateLimit, rateLimitHeaders } from "../_shared/rate-limit.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";
import { makeTrackError } from "../_shared/track-error.ts";

import WelcomeEmail, { welcomeSubject } from "./welcome.tsx";

const SOURCE = "send-welcome-email";
const RATE_LIMIT_CONFIG = { maxRequests: 5, windowSeconds: 60 };

const admin = createServiceClient();
const trackError = makeTrackError(SOURCE, admin);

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

async function sendWelcome(user: User, to: string) {
  const brand = await getBrand();
  const fullName = user.user_metadata?.full_name;
  const element = React.createElement(WelcomeEmail, {
    ...brand,
    supportEmail: brand.supportEmail || undefined,
    userName: typeof fullName === "string" ? fullName : undefined,
  });
  return await sendViaTransport({
    to,
    subject: welcomeSubject(brand.appName),
    html: await render(element),
    text: await render(element, { plainText: true }),
    from: buildFrom(brand.appName, Deno.env.get("RESEND_FROM_EMAIL") ?? ""),
    template: "welcome",
    userId: user.id,
    idempotencyKey: `welcome-email/${user.id}`,
  });
}

function tooManyRequests(
  limit: ReturnType<typeof checkRateLimit>,
  origin: string | null,
): Response {
  const response = envelopeError(
    "rate_limit_exceeded",
    "Too many requests. Please slow down.",
    429,
    { origin },
  );
  const retryAfter = Math.ceil((limit.resetAt - Date.now()) / 1000);
  for (const [name, value] of Object.entries(rateLimitHeaders(limit))) {
    response.headers.set(name, value);
  }
  response.headers.set("Retry-After", String(retryAfter));
  return response;
}

export async function handler(req: Request): Promise<Response> {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return envelopeError("unauthorized", "Missing or invalid Authorization header", 401, {
      origin,
    });
  }
  const {
    data: { user },
    error: authError,
  } = await createAuthClient(authHeader).auth.getUser();
  if (authError || !user) {
    return envelopeError("unauthorized", "Unauthorized", 401, { origin });
  }

  const limit = checkRateLimit(`welcome-email:${user.id}`, RATE_LIMIT_CONFIG);
  if (!limit.allowed) return tooManyRequests(limit, origin);

  if (!user.email) {
    return envelopeError("no_email", "The user has no email address.", 400, { origin });
  }

  try {
    if (await isUnwanted(user.id)) return envelopeOk({ sent: false }, { origin });

    const { data, error } = await sendWelcome(user, user.email);
    if (error) {
      await trackError("the welcome email was not sent", { user_id: user.id, code: error.code });
      return envelopeError("send_failed", error.message, 502, { origin });
    }
    return envelopeOk({ sent: data !== null }, { origin });
  } catch (err) {
    await trackError("unhandled failure while sending", {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return envelopeError("unexpected", "An unexpected error occurred.", 500, { origin });
  }
}

if (!Deno.env.get("SEND_WELCOME_EMAIL_TEST")) {
  Deno.serve(handler);
}
