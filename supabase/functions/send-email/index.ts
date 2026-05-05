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

/** 64 KB: sufficient for any email props; defends against memory exhaustion. */
const MAX_BODY_BYTES = 64_000;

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
  const rlKey = rateLimitKeyFromRequest(req, "send-email");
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
  if (raw.length > MAX_BODY_BYTES) {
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
        "Invalid request: " + fallback.error.issues[0]?.message,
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

  // ── Authorization: own email only ─────────────────────────────────────────
  if (body.to !== user.email) {
    return envelopeError("AUTHZ_001", "Cannot send emails to other users", 403, { origin });
  }

  const templateFn = TEMPLATES[body.template];
  if (!templateFn) {
    console.error(`[send-email] Unknown template requested: ${body.template}`);
    return envelopeError("VAL_003", "Unknown email template.", 400, { origin });
  }

  // Render template
  const { subject, html } = templateFn(body.props ?? {});

  // Send email
  const result = await sendEmail({ to: body.to, subject, html });

  // Log to email_logs via service client
  if (result.data) {
    try {
      const serviceClient = createServiceClient();
      await serviceClient.rpc("log_email", {
        p_to_email: body.to,
        p_subject: subject,
        p_template: body.template,
        p_provider_id: result.data.id,
        p_status: "sent",
        p_metadata: { user_id: user.id, props: body.props ?? {} },
      });
    } catch (logErr) {
      console.error("[send-email] Failed to log email:", logErr);
    }
  }

  // Log failed sends to email_logs for visibility
  if (result.error) {
    try {
      const serviceClient = createServiceClient();
      await serviceClient.rpc("log_email", {
        p_to_email: body.to,
        p_subject: subject,
        p_template: body.template,
        p_provider_id: null,
        p_status: "failed",
        p_error_message: result.error.message,
        p_metadata: { user_id: user.id },
      });
    } catch (logErr) {
      console.error("[send-email] Failed to log email error:", logErr);
    }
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

// Sanitization helpers to prevent XSS in email HTML templates
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return url;
  } catch {
    // invalid URL
  }
  return "#";
}

function baseLayout(content: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="background-color:#f6f9fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Ubuntu,sans-serif;margin:0;padding:40px 0;">
<div style="background-color:#ffffff;margin:0 auto;padding:40px 24px;border-radius:8px;max-width:600px;">
${content}
</div>
</body>
</html>`;
}

function buttonHtml(href: string, label: string): string {
  return `<a href="${safeUrl(href)}" style="background-color:#171717;border-radius:6px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none;text-align:center;display:block;padding:12px 24px;box-sizing:border-box;">${escapeHtml(label)}</a>`;
}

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
  const rawMinutes = Number(props.expiresInMinutes ?? 60);
  const minutes = Number.isFinite(rawMinutes) ? rawMinutes : 60;
  return baseLayout(`
<h1 style="font-size:24px;font-weight:bold;color:#1a1a1a;margin:0 0 16px;">Reset Your Password</h1>
<p style="font-size:16px;line-height:26px;color:#4a4a4a;margin:0 0 16px;">We received a request to reset your ${appName} password. Click the button below to choose a new one.</p>
${buttonHtml(resetUrl, "Reset password")}
<p style="font-size:16px;line-height:26px;color:#4a4a4a;margin:0 0 16px;">This link expires in ${minutes} minutes. If you did not request a password reset, you can safely ignore this email.</p>
<hr style="border-color:#e6e6e6;margin:24px 0;">
<p style="font-size:12px;line-height:20px;color:#8c8c8c;margin:0;">If the button does not work, copy and paste this URL into your browser: ${resetUrl}</p>
`);
}

function emailChangeHtml(props: Record<string, unknown>): string {
  const appName = escapeHtml(String(props.appName ?? "Our App"));
  const confirmUrl = safeUrl(String(props.confirmUrl ?? "#"));
  const newEmail = escapeHtml(String(props.newEmail ?? ""));
  return baseLayout(`
<h1 style="font-size:24px;font-weight:bold;color:#1a1a1a;margin:0 0 16px;">Confirm Email Change</h1>
<p style="font-size:16px;line-height:26px;color:#4a4a4a;margin:0 0 16px;">You requested to change your ${appName} email address to <code style="background-color:#f4f4f4;border-radius:4px;padding:2px 6px;font-family:monospace;font-size:14px;">${newEmail}</code>. Click the button below to confirm.</p>
${buttonHtml(confirmUrl, "Confirm New Email")}
<p style="font-size:16px;line-height:26px;color:#4a4a4a;margin:0 0 16px;">If you did not request this change, you can safely ignore this email and your email address will remain unchanged.</p>
<hr style="border-color:#e6e6e6;margin:24px 0;">
<p style="font-size:12px;line-height:20px;color:#8c8c8c;margin:0;">If the button does not work, copy and paste this URL into your browser: ${confirmUrl}</p>
`);
}
