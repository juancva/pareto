/**
 * Edge Function: POST /send-email
 * Renders a requested email template and sends via Resend.
 * Auth: requires valid JWT. Templates render server-side as HTML strings.
 */
import { corsHeaders } from "../_shared/cors.ts";
import { sendEmail } from "../_shared/email.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";

// Template HTML generators (simple functions, no React in Deno)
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
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(req.headers.get("origin")) });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { data: null, error: { code: "VAL_001", message: "Method not allowed" } },
      405,
      req,
    );
  }

  // Auth: verify JWT
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return jsonResponse(
      { data: null, error: { code: "AUTH_001", message: "Missing authorization header" } },
      401,
      req,
    );
  }

  const supabase = createAuthClient(authHeader);
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonResponse(
      { data: null, error: { code: "AUTH_001", message: "Invalid or expired token" } },
      401,
      req,
    );
  }

  // Parse and validate body
  let body: { template: string; to: string; props?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return jsonResponse(
      { data: null, error: { code: "VAL_001", message: "Invalid JSON body" } },
      400,
      req,
    );
  }

  if (!body.template || !body.to) {
    return jsonResponse(
      { data: null, error: { code: "VAL_002", message: "Missing required fields: template, to" } },
      400,
      req,
    );
  }

  // Validate email format
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.to)) {
    return jsonResponse(
      { data: null, error: { code: "VAL_004", message: "Invalid email address" } },
      400,
      req,
    );
  }

  // Authorization: users can only send to their own email; admin-only templates require admin role
  if (body.to !== user.email) {
    return jsonResponse(
      { data: null, error: { code: "AUTHZ_001", message: "Cannot send emails to other users" } },
      403,
      req,
    );
  }

  const templateFn = TEMPLATES[body.template];
  if (!templateFn) {
    console.error(`[send-email] Unknown template requested: ${body.template}`);
    return jsonResponse(
      {
        data: null,
        error: {
          code: "VAL_003",
          message: "Unknown email template.",
        },
      },
      400,
      req,
    );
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

  const status = result.error ? 500 : 200;
  return jsonResponse(result, status, req);
});

// --- Response helper ---

function jsonResponse(body: unknown, status: number, req: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(req.headers.get("origin")),
    },
  });
}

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
