// Route Handler: POST /api/auth/post-signup-email
//
// Why Route Handler (not Edge Function, not RPC):
//   - Renders a React Email JSX component (requires Node runtime).
//   - Serves both web (cookie session) and mobile (Bearer token) via the same
//     HTTP endpoint. Mobile calls supabase.functions.invoke() only for Deno EFs;
//     for JSX email rendering the Node Route Handler is the right layer.
//   Standard: .claude/skills/project-standards/reference/backend-layers.md (JSX rendering → Route Handler).
//
// Idempotency: email_logs is APPEND-ONLY (trigger blocks UPDATE/DELETE).
//   On send failure: do NOT insert a 'failed' row — it would block retries.

export const runtime = "nodejs";

import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { logError } from "@/lib/logging";
import { sendEmail } from "@/lib/email";
import { getBrand } from "@/lib/email/get-brand";
import { WelcomeEmail, welcomeSubject } from "@/lib/email/templates/welcome";
import { reportError } from "@/lib/observability";
import { render } from "@react-email/render";
import React from "react";

const SOURCE = "api/auth/post-signup-email";

/** 5 requests / 60 s per user. Welcome email is a single lifecycle event. */
const WELCOME_RATE_LIMIT = { maxRequests: 5, windowSeconds: 60 };

// ── CORS helpers ──────────────────────────────────────────────────────────────

function getAllowedOrigins(): Set<string> {
  const raw = process.env.ALLOWED_ORIGINS ?? "";
  const origins = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(origins);
}

/**
 * Resolves the CORS Allow-Origin value for a given request origin.
 * Returns the echoed origin when allowlisted, or null when denied.
 *
 * Security: for pre-fork / local dev (ALLOWED_ORIGINS empty), echoes the origin
 * so the dev server works without configuration. In production ALLOWED_ORIGINS
 * MUST be set; an empty set in prod is a CORS misconfiguration.
 */
function corsAllowOrigin(requestOrigin: string | null): string | null {
  if (!requestOrigin) return null;
  const allowed = getAllowedOrigins();
  if (allowed.size === 0) {
    // Dev fallback: permissive (echoes any origin). Warn in prod.
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "[post-signup-email] ALLOWED_ORIGINS is empty in production. " +
          "Set it to the allowed client origins (comma-separated).",
      );
    }
    return requestOrigin;
  }
  return allowed.has(requestOrigin) ? requestOrigin : null;
}

function corsHeaders(requestOrigin: string | null): Record<string, string> {
  const allowOrigin = corsAllowOrigin(requestOrigin);
  if (!allowOrigin) return {};
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, content-type",
  };
}

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Flat snake_case envelope per supabase/response-envelope standard. */
function json<T extends Record<string, unknown>>(
  body: T,
  status: number,
  extraHeaders?: Record<string, string>,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });
}

// ── OPTIONS (CORS preflight) ───────────────────────────────────────────────────

export async function OPTIONS(req: NextRequest): Promise<NextResponse> {
  const origin = req.headers.get("origin");
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(origin),
  });
}

// ── POST ───────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest): Promise<NextResponse> {
  const origin = req.headers.get("origin");
  const cors = corsHeaders(origin);

  // 1. Authenticate: accept Bearer token (mobile) or session cookie (web).
  //    Always calls getUser() — validates against Supabase Auth; does not trust
  //    JWT claims locally. Pattern mirrors apps/web/app/api/ai/chat/route.ts.
  const supabase = await createClient();
  const authHeader = req.headers.get("Authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length)
    : undefined;

  const {
    data: { user },
  } = await supabase.auth.getUser(bearerToken);

  if (!user) {
    return json({ ok: false, error: "Unauthorized" }, 401, cors);
  }

  // 2. Per-user rate limit.
  const rl = checkRateLimit(`welcome-email:${user.id}`, WELCOME_RATE_LIMIT);
  if (!rl.allowed) {
    return json({ ok: false, error: "Too many requests. Please try again later." }, 429, {
      ...cors,
      "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
      "X-RateLimit-Remaining": "0",
      "X-RateLimit-Reset": String(Math.ceil(rl.resetAt / 1000)),
    });
  }

  const serviceClient = createServiceClient();

  // 3. Pre-check idempotency: skip if welcome email already logged.
  //    Uses service_role because has_welcome_email is SECURITY DEFINER with a
  //    role gate (assert_internal_role). This is the common-path guard; the
  //    partial unique index handles the rare concurrent race post-send.
  try {
    const { data: alreadySent, error: preCheckError } = await serviceClient.rpc(
      "has_welcome_email",
      { p_user_id: user.id },
    );
    if (preCheckError) {
      // Non-fatal: log and proceed (worst case = idempotent double send caught by 23505).
      void logError(SOURCE, "has_welcome_email RPC error", {
        user_id: user.id,
        error: preCheckError.message,
      });
    } else if (alreadySent) {
      return json({ ok: true, skipped: true }, 200, cors);
    }
  } catch (err) {
    void logError(SOURCE, "has_welcome_email threw", {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // 3b. Notification flag gate. Admins can disable welcome emails from Settings
  //     via app_settings (email_welcome_enabled). The send-email Edge Function
  //     previously enforced this; the welcome flow moved here, so the gate moves
  //     with it (otherwise the admin toggle is a silent no-op). get_notification_flag
  //     is fail-open (returns true on missing/non-boolean), so only an explicit
  //     `false` skips. Skip returns 200 so callers cannot infer the setting.
  try {
    const { data: welcomeEnabled, error: flagError } = await serviceClient.rpc(
      "get_notification_flag",
      { p_key: "email_welcome_enabled" },
    );
    if (flagError) {
      // Fail-open: log and proceed. Never silently drop on an infra error.
      void logError(SOURCE, "get_notification_flag RPC error", {
        user_id: user.id,
        error: flagError.message,
      });
    } else if (welcomeEnabled === false) {
      return json({ ok: true, skipped: true }, 200, cors);
    }
  } catch (err) {
    void logError(SOURCE, "get_notification_flag threw", {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // 4. Build email.
  let brand: Awaited<ReturnType<typeof getBrand>>;
  try {
    brand = await getBrand();
  } catch (err) {
    void logError(SOURCE, "getBrand failed", {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return json({ ok: false, error: "Email service configuration error." }, 500, cors);
  }

  const subject = welcomeSubject(brand.appName);
  const userName: string | undefined =
    typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : undefined;

  // Pass as a function call (not JSX) to produce a ReactElement.
  // sendEmail() types react: ReactElement — WelcomeEmail({...}) satisfies this.
  const reactElement = React.createElement(WelcomeEmail, {
    appName: brand.appName,
    supportEmail: brand.supportEmail || undefined,
    dashboardUrl: brand.dashboardUrl,
    logoUrl: brand.logoUrl,
    postalAddress: brand.postalAddress,
    userName,
  });

  // Generate plain-text fallback. HTML-only emails incur spam-filter penalties.
  // Standard: .claude/skills/project-standards/reference/integrations.md (L3).
  const text = await render(reactElement, { plainText: true });

  // 5. Send.
  const result = await sendEmail({ to: user.email!, subject, react: reactElement, text });

  if (result.error) {
    // Do NOT insert a failed welcome row — the unique slot would block retries.
    void logError(SOURCE, `sendEmail failed: ${result.error.code}`, {
      user_id: user.id,
      // log-sanitization: ok — no email address logged, only error code and non-PII
      error_code: result.error.code,
    });
    reportError(new Error(result.error.message), {
      context: SOURCE,
      user_id: user.id,
      error_code: result.error.code,
    });
    const status = result.error.code === "EMAIL_002" ? 502 : 500;
    return json({ ok: false, error: result.error.message }, status, cors);
  }

  const providerId = result.data?.id ?? "unknown";

  // 6. Post-send insert (best-effort; email already sent).
  try {
    const { error: logError_ } = await serviceClient.rpc("log_email", {
      p_to_email: user.email!,
      p_subject: subject,
      p_template: "welcome",
      p_provider_id: providerId,
      p_status: "sent",
      p_metadata: {},
      p_user_id: user.id,
    });

    if (logError_) {
      // 23505 = unique_violation: welcome email already logged (concurrent race).
      // Treat as already-sent — the email was sent successfully; we just can't log it twice.
      if ((logError_ as { code?: string }).code === "23505") {
        return json({ ok: true, skipped: true, provider_id: providerId }, 200, cors);
      }
      // Other DB errors: log and return ok (email was sent; logging is best-effort).
      void logError(SOURCE, "log_email RPC error (non-23505)", {
        user_id: user.id,
        error: logError_.message,
      });
    }
  } catch (err) {
    // Best-effort: email was sent. Log the failure and return ok.
    void logError(SOURCE, "log_email threw", {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  return json({ ok: true, provider_id: providerId }, 200, cors);
}
