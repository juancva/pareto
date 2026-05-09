/**
 * Edge Function: POST /send-email
 * Renders a requested email template and sends via Resend.
 * Auth: requires valid JWT. Templates render server-side as HTML strings.
 *
 * Security hardening (P1-3):
 *   - Body size cap: 64 KB before JSON parse
 *   - Zod schema: validated template enum, email, per-prop length bounds
 *   - Rate limit: 30 req/60 s per caller IP via _shared/rate-limit.ts
 */
import { z } from "npm:zod@3.24.1";
import { corsHeaders } from "../_shared/cors.ts";
import { sendEmail } from "../_shared/email.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import {
  checkRateLimit,
  rateLimitKeyFromRequest,
  rateLimitHeaders,
} from "../_shared/rate-limit.ts";
import { baseLayout, buttonHtml, escapeHtml, safeUrl } from "../_shared/email-html.ts";

// ── Zod validation schemas ────────────────────────────────────────────────────

/** Per-prop string length bound: 500 chars prevents giant template expansions. */
const PropValue = z.union([z.string().max(500), z.number(), z.boolean(), z.null()]);
const Props = z.record(z.string().max(100), PropValue);

const WelcomeProps = z.object({
  appName: z.string().max(200).optional(),
  userName: z.string().max(200).optional(),
  dashboardUrl: z.string().max(500).optional(),
}).optional();

const PasswordResetProps = z.object({
  appName: z.string().max(200).optional(),
  resetUrl: z.string().max(500).optional(),
  expiresInMinutes: z.number().min(1).max(1440).optional(),
}).optional();

const EmailChangeProps = z.object({
  appName: z.string().max(200).optional(),
  confirmUrl: z.string().max(500).optional(),
  newEmail: z.string().email().max(254).optional(),
}).optional();

const SendEmailBody = z.discriminatedUnion("template", [
  z.object({
    template: z.literal("welcome"),
    to: z.string().email().max(254),
    props: WelcomeProps,
  }),
  z.object({
    template: z.literal("password-reset"),
    to: z.string().email().max(254),
    props: PasswordResetProps,
  }),
  z.object({
    template: z.literal("email-change"),
    to: z.string().email().max(254),
    props: EmailChangeProps,
  }),
]);

// Extra props schema for unknown templates added by forks (relaxed but bounded)
const FallbackBody = z.object({
  template: z.string().min(1).max(100),
  to: z.string().email().max(254),
  props: Props.optional(),
});

/** 30 req / 60 s per caller IP. */
const RATE_LIMIT_CONFIG = { maxRequests: 30, windowSeconds: 60 };

/** 64 KB: sufficient for any email props; defends against memory exhaustion.
 *  Measured in real UTF-8 bytes so emoji-heavy payloads cannot bypass via
 *  string.length (which counts UTF-16 code units = half the actual bytes). */
const MAX_BODY_BYTES = 64_000;
const TEXT_ENCODER = new TextEncoder();

// ── Template HTML generators ──────────────────────────────────────────────────
// Each fork can extend this map with custom templates.
const TEMPLATES: Record<
  string,
  (props: Record<string, unknown>) => { subject: string; html: string }
> = {
  welcome: (props) => ({
    subject: `Welcome to ${props.appName ?? "Our App"}`,
    html: welcomeHtml(props),
  }),
  "password-reset": (props) => ({
    subject: `Reset your ${props.appName ?? "Our App"} password`,
    html: passwordResetHtml(props),
  }),
  "email-change": (props) => ({
    subject: `Confirm your new email for ${props.appName ?? "Our App"}`,
    html: emailChangeHtml(props),
  }),
};

/**
 * Maps each email template to its admin-configurable flag in app_settings.
 * Templates not listed here are sent unconditionally (no admin override).
 *
 * Why password-reset and email-change are NOT here: both are mandatory
 * account-recovery / security-alert flows. Allowing an admin to disable them
 * would lock users out (forgotten password) or hide credential changes from
 * the legitimate account owner.
 *
 * Forks adding a new gateable template:
 *   1. INSERT a new row in app_settings via upsert_app_setting()
 *   2. Add the key to update_notification_flag() whitelist (migration)
 *   3. Mirror it in apps/web/lib/notifications/flag-keys.ts NOTIFICATION_FLAG_KEYS
 *   4. Add a {template: flag_key} entry here
 *   The notification-flag-consistency test enforces 1-4 stay in sync.
 */
const TEMPLATE_FLAG_MAP: Record<string, string> = {
  "welcome": "email_welcome_enabled",
};

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }

  if (req.method !== "POST") {
    return envelopeError("VAL_001", "Method not allowed", 405, { origin });
  }

  // ── Rate limit (IP-based, before auth to block brute-force) ─────────────
  // Fail closed when no trusted IP header is present: pooling anonymous
  // callers into a shared "unknown" bucket lets attackers strip headers to
  // ride it and DoS legit users behind the same fallback. A 400 surfaces a
  // misconfigured upstream loud and early instead of degrading silently.
  const rlKey = rateLimitKeyFromRequest(req, "send-email");
  if (!rlKey) {
    return envelopeError("VAL_006", "Missing client IP header", 400, { origin });
  }
  const rlResult = checkRateLimit(rlKey, RATE_LIMIT_CONFIG);
  if (!rlResult.allowed) {
    return new Response(
      JSON.stringify({ data: null, error: { code: "RATE_001", message: "Too many requests" } }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          ...corsHeaders(origin),
          ...rateLimitHeaders(rlResult),
        },
      },
    );
  }

  // ── Auth: verify JWT ─────────────────────────────────────────────────────
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return envelopeError("AUTH_001", "Missing authorization header", 401, { origin });
  }

  const supabase = createAuthClient(authHeader);
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return envelopeError("AUTH_001", "Invalid or expired token", 401, { origin });
  }

  // ── Body size cap (before JSON parse) ────────────────────────────────────
  const raw = await req.text();
  if (TEXT_ENCODER.encode(raw).byteLength > MAX_BODY_BYTES) {
    return envelopeError("VAL_005", "Payload too large", 413, { origin });
  }

  // ── JSON parse ────────────────────────────────────────────────────────────
  let rawBody: unknown;
  try {
    rawBody = JSON.parse(raw);
  } catch {
    return envelopeError("VAL_001", "Invalid JSON body", 400, { origin });
  }

  // ── Zod validation ────────────────────────────────────────────────────────
  // Try strict per-template schema first; fall back to generic bounded schema.
  let body: { template: string; to: string; props?: Record<string, unknown> };
  const strictResult = SendEmailBody.safeParse(rawBody);
  if (strictResult.success) {
    body = {
      ...strictResult.data,
      props: (strictResult.data.props ?? {}) as Record<string, unknown>,
    };
  } else {
    // Attempt fallback for fork-added templates
    const fallback = FallbackBody.safeParse(rawBody);
    if (!fallback.success) {
      return envelopeError(
        "VAL_002",
        "Invalid request: " + (fallback.error.issues[0]?.message ?? "validation failed"),
        400,
        { origin },
      );
    }
    body = {
      template: fallback.data.template,
      to: fallback.data.to,
      props: (fallback.data.props ?? {}) as Record<string, unknown>,
    };
  }

  // ── Authorization: own email only. Case-insensitive (Supabase normalizes
  //    auth.users.email to lowercase, but forks with custom signup may not) and
  //    NFC-normalized (defends against NFC vs NFD comparison bypass for accented
  //    local-parts like jose vs josé). ─────────────────────────────────────
  const normalizeEmail = (e: string | undefined) => e?.normalize("NFC").toLowerCase();
  if (normalizeEmail(body.to) !== normalizeEmail(user.email)) {
    return envelopeError("AUTHZ_001", "Cannot send emails to other users", 403, { origin });
  }

  const templateFn = TEMPLATES[body.template];
  if (!templateFn) {
    console.error(`[send-email] Unknown template requested: ${body.template}`);
    return envelopeError("VAL_003", "Unknown email template.", 400, { origin });
  }

  // ── Notification flag gating (admin can disable categories) ──────────────
  const serviceClient = createServiceClient();
  const flagKey = TEMPLATE_FLAG_MAP[body.template];

  if (flagKey) {
    const { data: enabled, error: flagErr } = await serviceClient.rpc(
      "get_notification_flag",
      { p_key: flagKey },
    );
    if (flagErr) {
      console.error("[send-email] Failed to read notification flag:", flagErr);
      // Fail-open: treat unreadable flag as enabled so we never silently drop
      // security-critical emails. The RPC itself fails-open if the row is
      // missing; this branch handles infra errors (DB unreachable, etc.).
    } else if (enabled === false) {
      // Admin has disabled this category. Log as skipped and return 200 so
      // callers cannot infer the gating from a different status code.
      try {
        await serviceClient.rpc("log_email", {
          p_to_email: body.to,
          p_subject: `[skipped] ${body.template}`,
          p_template: body.template,
          p_provider_id: null,
          p_status: "skipped",
          p_error_message: null,
          p_metadata: { user_id: user.id, gated_by: flagKey },
        });
      } catch (logErr) {
        console.error("[send-email] Failed to log skipped email:", logErr);
      }
      return envelopeOk({ id: null, skipped: true, gated_by: flagKey }, { origin });
    }
  }

  // Render template
  const { subject, html } = templateFn(body.props ?? {});

  // Send email
  const result = await sendEmail({ to: body.to, subject, html });

  // Log to email_logs (sent or failed). Single client + one helper call avoids
  // double construction and keeps the success/failure shapes in lock-step.
  try {
    await serviceClient.rpc("log_email", {
      p_to_email: body.to,
      p_subject: subject,
      p_template: body.template,
      p_provider_id: result.data?.id ?? null,
      p_status: result.data ? "sent" : "failed",
      p_error_message: result.error?.message ?? null,
      p_metadata: { user_id: user.id, ...(result.data ? { props: body.props ?? {} } : {}) },
    });
  } catch (logErr) {
    console.error("[send-email] Failed to log email:", logErr);
  }

  if (result.error) {
    return envelopeError(result.error.code, result.error.message, 500, { origin });
  }
  return envelopeOk(result.data, { origin });
});


// --- Template HTML generators ---
// Inline HTML strings for Deno (no React rendering in Edge Functions).
// These mirror the React Email templates in lib/email/templates/ for the Next.js side.
// Each fork can replace these with more sophisticated templates.
// Sanitization primitives (escapeHtml, safeUrl, baseLayout, buttonHtml) live in
// supabase/functions/_shared/email-html.ts so every template stays XSS-safe.

function welcomeHtml(props: Record<string, unknown>): string {
  const appName = escapeHtml(String(props.appName ?? "Our App"));
  const userName = props.userName ? escapeHtml(String(props.userName)) : null;
  const dashboardUrl = safeUrl(String(props.dashboardUrl ?? "#"));
  const greeting = userName ? `Hi ${userName},` : "Hi there,";
  return baseLayout(`
<h1 style="font-size:24px;font-weight:bold;color:#1a1a1a;margin:0 0 16px;">Welcome to ${appName}</h1>
<p style="font-size:16px;line-height:26px;color:#4a4a4a;margin:0 0 16px;">${greeting}</p>
<p style="font-size:16px;line-height:26px;color:#4a4a4a;margin:0 0 16px;">Thanks for signing up! Your account is ready to go.</p>
${buttonHtml(dashboardUrl, "Go to Dashboard")}
<hr style="border-color:#e6e6e6;margin:24px 0;">
<p style="font-size:12px;line-height:20px;color:#8c8c8c;margin:0;">If you did not create this account, you can safely ignore this email.</p>
`);
}

function passwordResetHtml(props: Record<string, unknown>): string {
  const appName = escapeHtml(String(props.appName ?? "Our App"));
  const resetUrl = safeUrl(String(props.resetUrl ?? "#"));
  // resetUrlText: same URL but escaped for HTML body interpolation (visible
  // text), defends against future URL parser leniency that lets through chars
  // that are valid http(s) but break HTML literal context.
  const resetUrlText = escapeHtml(resetUrl);
  const rawMinutes = Number(props.expiresInMinutes ?? 60);
  const minutes = Number.isFinite(rawMinutes) ? rawMinutes : 60;
  return baseLayout(`
<h1 style="font-size:24px;font-weight:bold;color:#1a1a1a;margin:0 0 16px;">Reset Your Password</h1>
<p style="font-size:16px;line-height:26px;color:#4a4a4a;margin:0 0 16px;">We received a request to reset your ${appName} password. Click the button below to choose a new one.</p>
${buttonHtml(resetUrl, "Reset password")}
<p style="font-size:16px;line-height:26px;color:#4a4a4a;margin:0 0 16px;">This link expires in ${minutes} minutes. If you did not request a password reset, you can safely ignore this email.</p>
<hr style="border-color:#e6e6e6;margin:24px 0;">
<p style="font-size:12px;line-height:20px;color:#8c8c8c;margin:0;">If the button does not work, copy and paste this URL into your browser: ${resetUrlText}</p>
`);
}

function emailChangeHtml(props: Record<string, unknown>): string {
  const appName = escapeHtml(String(props.appName ?? "Our App"));
  const confirmUrl = safeUrl(String(props.confirmUrl ?? "#"));
  const confirmUrlText = escapeHtml(confirmUrl);
  const newEmail = escapeHtml(String(props.newEmail ?? ""));
  return baseLayout(`
<h1 style="font-size:24px;font-weight:bold;color:#1a1a1a;margin:0 0 16px;">Confirm Email Change</h1>
<p style="font-size:16px;line-height:26px;color:#4a4a4a;margin:0 0 16px;">You requested to change your ${appName} email address to <code style="background-color:#f4f4f4;border-radius:4px;padding:2px 6px;font-family:monospace;font-size:14px;">${newEmail}</code>. Click the button below to confirm.</p>
${buttonHtml(confirmUrl, "Confirm New Email")}
<p style="font-size:16px;line-height:26px;color:#4a4a4a;margin:0 0 16px;">If you did not request this change, you can safely ignore this email and your email address will remain unchanged.</p>
<hr style="border-color:#e6e6e6;margin:24px 0;">
<p style="font-size:12px;line-height:20px;color:#8c8c8c;margin:0;">If the button does not work, copy and paste this URL into your browser: ${confirmUrlText}</p>
`);
}
