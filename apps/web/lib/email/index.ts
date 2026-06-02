/**
 * Centralized email sending utility for Next.js server-side code.
 * Wraps Resend SDK with logging, error handling, and dev fallback.
 * Edge Functions use their own wrapper in supabase/functions/_shared/email.ts.
 *
 * ADR-0080: Two-adapters policy. This Node adapter and the Deno adapter
 * (supabase/functions/_shared/email.ts) MUST keep the same caller-facing
 * semantics. Any change to recipient handling, error codes, or guards must
 * land in both files in the same review cycle.
 *
 * Transport priority (controlled by env vars, not build flags):
 *   1. LOCAL_EMAIL_CAPTURE=true  → Mailpit SMTP (127.0.0.1:54325, dev only)
 *   2. RESEND_API_KEY set         → Resend (production path)
 *   3. neither                   → console fallback (CI / bare local)
 */
import "server-only";

import type { ReactElement } from "react";

import { env } from "@/lib/env";
import { logError, logIntegration } from "@/lib/logging";
import { reportError } from "@/lib/observability";

export type SendEmailOptions = {
  to: string | string[];
  subject: string;
  react: ReactElement;
  /**
   * Plain-text fallback. HTML-only emails receive spam-filter penalties.
   * Generate via: await render(reactElement, { plainText: true }).
   * ADR-0080: Deno adapter text? parity in supabase/functions/_shared/email.ts.
   */
  text?: string;
  /** Override the sender address. Format: "Name <addr@domain>" or bare "addr@domain".
   *  When omitted, falls back to RESEND_FROM_EMAIL env var.
   *  ADR-0080: same optional param exists in the Deno adapter. */
  from?: string;
  tags?: Array<{ name: string; value: string }>;
};

export type SendEmailResult = {
  data: { id: string } | null;
  error: { code: string; message: string } | null;
};

/**
 * Sends an email. Transport selected by env vars (priority order in file header).
 * Logs every attempt to integration_logs.
 */
export async function sendEmail({
  to,
  subject,
  react,
  text,
  from: fromOverride,
  tags,
}: SendEmailOptions): Promise<SendEmailResult> {
  // Sender resolution: explicit override first (dynamic "AppName <addr>" from the
  // welcome route), else RESEND_FROM_EMAIL. Production REQUIRES a real sender; dev
  // falls back to a localhost placeholder so console logs stay useful unconfigured.
  const fromEnv = env.RESEND_FROM_EMAIL;
  let from: string;
  if (fromOverride) {
    from = fromOverride;
  } else if (!fromEnv) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "RESEND_FROM_EMAIL is required in production. " +
          "Set it to your verified Resend sender address (e.g. 'App <noreply@yourdomain.com>').",
      );
    }
    // Dev-only warning (no API key path); harmless if it repeats across calls.
    console.warn(
      "[email] RESEND_FROM_EMAIL not set. Using dev placeholder <noreply@localhost>. " +
        "Set RESEND_FROM_EMAIL in .env.local for accurate dev logs.",
    );
    from = "App <noreply@localhost>";
  } else {
    from = fromEnv;
  }
  const recipients = (Array.isArray(to) ? to : [to]).filter(
    (r) => typeof r === "string" && r.trim().length > 0,
  );

  if (recipients.length === 0) {
    void logError("email", "sendEmail called with empty recipients", { subject });
    return {
      data: null,
      error: { code: "EMAIL_003", message: "Invalid recipient." },
    };
  }

  // ── Transport 1: Mailpit (local dev / AI agents / automated tests) ──────────
  // LOCAL_EMAIL_CAPTURE=true routes ALL emails to Mailpit SMTP on port 54325.
  // Next.js runs on the host (not in Docker) so 127.0.0.1 is correct here;
  // host.docker.internal would only apply to services inside a Docker network.
  if (env.LOCAL_EMAIL_CAPTURE === "true") {
    const devId = `mailpit_${Date.now()}`;
    try {
      const { renderToStaticMarkup } = await import("react-dom/server");
      const htmlBody = renderToStaticMarkup(react);

      const nodemailer = await import("nodemailer");
      const transporter = nodemailer.default.createTransport({
        host: "127.0.0.1",
        port: 54325,
        secure: false,
        auth: undefined,
        // Mailpit dev server has no auth and no TLS
      });

      await transporter.sendMail({
        from,
        to: recipients,
        subject,
        html: htmlBody,
      });

      void logIntegration({
        service: "mailpit",
        direction: "outbound",
        statusCode: 200,
        requestSummary: `Send email to ${recipients.join(", ")}: ${subject}`,
        responseSummary: `id=${devId}`,
        durationMs: 0,
      });

      return { data: { id: devId }, error: null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void logError("email", `Mailpit send failed: ${msg}`, { to: recipients, subject });
      return {
        data: null,
        error: { code: "EMAIL_002", message: "Email service temporarily unavailable." },
      };
    }
  }

  // ── Transport 2: Resend ──────────────────────────────────────────────────────
  const apiKey = env.RESEND_API_KEY;

  // Transport 3: console fallback (no API key configured)
  if (!apiKey) {
    const devId = `dev_${Date.now()}`;
    console.info("[email] Dev fallback (no RESEND_API_KEY):", {
      from,
      to: recipients,
      subject,
      component: typeof react.type === "function" ? react.type.name : "Unknown",
    });
    // Mirror to integration_logs so E2E suites can assert "email triggered"
    // without needing a live Resend account. Same shape as the real path below.
    void logIntegration({
      service: "resend-dev",
      direction: "outbound",
      statusCode: 200,
      requestSummary: `Send email to ${recipients.join(", ")}: ${subject}`,
      responseSummary: `id=${devId}`,
      durationMs: 0,
    });
    return { data: { id: devId }, error: null };
  }

  const startTime = Date.now();

  try {
    // Dynamic import to avoid loading Resend SDK when not configured
    const { Resend } = await import("resend");
    const resend = new Resend(apiKey);

    const { data, error } = await resend.emails.send({
      from,
      to: recipients,
      subject,
      react,
      text,
      tags,
    });

    const durationMs = Date.now() - startTime;

    if (error) {
      void logError("email", `Resend API error: ${error.message}`, {
        to: recipients,
        subject,
      });
      reportError(new Error(error.message), {
        context: "email-send",
        to: recipients,
        subject,
      });
      void logIntegration({
        service: "resend",
        direction: "outbound",
        statusCode: 400,
        requestSummary: `Send email to ${recipients.join(", ")}: ${subject}`,
        responseSummary: error.message,
        durationMs,
      });
      return {
        data: null,
        error: { code: "EMAIL_001", message: "Email could not be sent. Please try again." },
      };
    }

    void logIntegration({
      service: "resend",
      direction: "outbound",
      statusCode: 200,
      requestSummary: `Send email to ${recipients.join(", ")}: ${subject}`,
      responseSummary: `id=${data?.id ?? "unknown"}`,
      durationMs,
    });

    return { data: { id: data?.id ?? "unknown" }, error: null };
  } catch (err) {
    const durationMs = Date.now() - startTime;

    void logError(
      "email",
      `Resend send exception: ${err instanceof Error ? err.message : String(err)}`,
      {
        to: recipients,
        subject,
      },
    );
    reportError(err instanceof Error ? err : new Error(String(err)), {
      context: "email-send-exception",
      to: recipients,
    });
    void logIntegration({
      service: "resend",
      direction: "outbound",
      statusCode: 500,
      requestSummary: `Send email to ${recipients.join(", ")}: ${subject}`,
      responseSummary: err instanceof Error ? err.message : String(err),
      durationMs,
    });

    return {
      data: null,
      error: { code: "EMAIL_002", message: "Email service temporarily unavailable." },
    };
  }
}
