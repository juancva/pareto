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
import type { Json } from "../_shared/database.types.ts";
import {
  checkRateLimit,
  rateLimitKeyFromRequest,
  rateLimitHeaders,
} from "../_shared/rate-limit.ts";
// email-html.ts import removed: built-in HTML generators (welcome, password-reset,
// email-change) have been replaced by dedicated handlers. Forks using custom
// templates must import email-html.ts directly.

// ── Zod validation schemas ────────────────────────────────────────────────────

/** Per-prop string length bound: 500 chars prevents giant template expansions. */
const PropValue = z.union([z.string().max(500), z.number(), z.boolean(), z.null()]);
const Props = z.record(z.string().max(100), PropValue);

// welcome, password-reset, and email-change schemas removed:
// - welcome is now handled by the Route Handler POST /api/auth/post-signup-email (React Email, Node runtime)
// - password-reset and email-change will be handled by Supabase Auth native templates (B3)
// Fork-added templates use the FallbackBody schema below.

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
// welcome, password-reset, and email-change have been removed from this Edge Function:
//   - welcome     → Route Handler POST /api/auth/post-signup-email (React Email, Node runtime, B2)
//   - password-reset, email-change → Supabase Auth native templates (B3)
//
// Base install: TEMPLATES is intentionally empty. POST /send-email returns 400
// ("Unknown email template") for all requests until fork templates are registered.
// To add a fork template:
//   1. Add the renderer: TEMPLATES["my-template"] = (props) => ({ subject: "...", html: "..." });
//   2. Optionally add a flag key to TEMPLATE_FLAG_MAP for admin gating.
const TEMPLATES: Record<
  string,
  (props: Record<string, unknown>) => { subject: string; html: string }
> = {};

/**
 * Maps each email template to its admin-configurable flag in app_settings.
 * Templates not listed here are sent unconditionally (no admin override).
 *
 * The welcome flag (email_welcome_enabled) was moved to the Route Handler
 * POST /api/auth/post-signup-email where it is enforced via the notification
 * flag gate there (B2). Password-reset and email-change are handled natively
 * by Supabase Auth (B3) and are intentionally excluded: disabling them would
 * lock users out or hide credential changes from legitimate account owners.
 *
 * Forks adding a new gateable template:
 *   1. INSERT a new row in app_settings via upsert_app_setting()
 *   2. Add the key to update_notification_flag() whitelist (migration)
 *   3. Mirror it in apps/web/lib/notifications/flag-keys.ts NOTIFICATION_FLAG_KEYS
 *   4. Add a {template: flag_key} entry here
 *   The notification-flag-consistency test enforces 1-4 stay in sync.
 */
const TEMPLATE_FLAG_MAP: Record<string, string> = {};

// Core handler (exported for tests; no top-level Deno.serve when under test).
export async function handler(req: Request): Promise<Response> {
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
  // Built-in templates (welcome, password-reset, email-change) have been removed;
  // they are now handled by dedicated handlers (Route Handler / Supabase Auth).
  // All requests are validated against the generic bounded FallbackBody schema,
  // which forks use to add custom templates.
  let body: { template: string; to: string; props?: Record<string, unknown> };
  const parsed = FallbackBody.safeParse(rawBody);
  if (!parsed.success) {
    return envelopeError(
      "VAL_002",
      "Invalid request: " + (parsed.error.issues[0]?.message ?? "validation failed"),
      400,
      { origin },
    );
  }
  body = {
    template: parsed.data.template,
    to: parsed.data.to,
    props: (parsed.data.props ?? {}) as Record<string, unknown>,
  };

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
          p_provider_id: undefined,
          p_status: "skipped",
          p_error_message: undefined,
          p_metadata: { user_id: user.id, gated_by: flagKey } as Json,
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
      p_provider_id: result.data?.id ?? undefined,
      p_status: result.data ? "sent" : "failed",
      p_error_message: result.error?.message ?? undefined,
      p_metadata: { user_id: user.id, ...(result.data ? { props: body.props ?? {} } : {}) } as Json,
    });
  } catch (logErr) {
    console.error("[send-email] Failed to log email:", logErr);
  }

  if (result.error) {
    return envelopeError(result.error.code, result.error.message, 500, { origin });
  }
  return envelopeOk(result.data, { origin });
}

if (!Deno.env.get("SEND_EMAIL_TEST")) {
  Deno.serve(handler);
}
