/**
 * Centralized email sending utility for Next.js server-side code.
 * Wraps Resend SDK with logging, error handling, and dev fallback.
 * Edge Functions use their own wrapper in supabase/functions/_shared/email.ts.
 *
 * ADR-0080: Two-adapters policy. This Node adapter and the Deno adapter
 * (supabase/functions/_shared/email.ts) MUST keep the same caller-facing
 * semantics. Any change to recipient handling, error codes, or guards must
 * land in both files in the same review cycle.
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
  tags?: Array<{ name: string; value: string }>;
};

export type SendEmailResult = {
  data: { id: string } | null;
  error: { code: string; message: string } | null;
};

/**
 * Sends an email via Resend. Logs every attempt to integration_logs.
 * When RESEND_API_KEY is not set, logs email content to console and returns success (dev fallback).
 */
export async function sendEmail({
  to,
  subject,
  react,
  text,
  tags,
}: SendEmailOptions): Promise<SendEmailResult> {
  const apiKey = env.RESEND_API_KEY;

  // RESEND_FROM_EMAIL must be set in production. Without it, every email would
  // originate from a placeholder address that Resend will reject.
  // In development (no API key path), we warn and use a localhost placeholder
  // so the dev console log is still useful without requiring configuration.
  const fromEnv = env.RESEND_FROM_EMAIL;
  let from: string;
  if (!fromEnv) {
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

  // Dev fallback: log to console when no API key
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
