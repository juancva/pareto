/**
 * Resend wrapper for Deno Edge Functions.
 * Same pattern as lib/email/ but for the Deno runtime (cannot import from lib/).
 * Logging goes to stdout via logger (captured by Supabase platform logs).
 *
 * ADR-0080: Two-adapters policy. This Deno adapter and the Node adapter
 * (apps/web/lib/email/index.ts) MUST keep the same caller-facing semantics.
 * Any change to recipient handling, error codes, or guards must land in both
 * files in the same review cycle.
 */
import { Resend } from "npm:resend@6";

import { logger } from "./logger.ts";

export type SendEmailParams = {
  to: string | string[];
  subject: string;
  html: string;
  /**
   * Plain-text fallback. HTML-only emails receive spam-filter penalties.
   * ADR-0080: text? parity with Node adapter (apps/web/lib/email/index.ts).
   */
  text?: string;
  /** Override the sender address. Format: "Name <addr@domain>" or bare "addr@domain".
   *  When omitted, falls back to RESEND_FROM_EMAIL env var.
   *  ADR-0080: same optional param exists in the Node adapter (apps/web/lib/email/index.ts). */
  from?: string;
  tags?: Array<{ name: string; value: string }>;
};

export type SendEmailResult = {
  data: { id: string } | null;
  error: { code: string; message: string } | null;
};

/**
 * Sends an email via Resend from an Edge Function.
 * Returns { data, error } envelope with sanitized public messages.
 * Internal errors are logged to stdout for Supabase platform log capture.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
  from: fromOverride,
  tags,
}: SendEmailParams): Promise<SendEmailResult> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  // fromOverride (from caller, e.g. the hook passing "AppName <addr>") takes precedence;
  // else require RESEND_FROM_EMAIL. ADR-0080: same precedence rule as the Node adapter.
  const fromEnv = Deno.env.get("RESEND_FROM_EMAIL");
  if (!fromOverride && !fromEnv) {
    throw new Error("RESEND_FROM_EMAIL is required. Set it via `supabase secrets set`.");
  }
  const from = fromOverride ?? fromEnv!;
  const recipients = (Array.isArray(to) ? to : [to]).filter((r) => r && r.trim().length > 0);

  if (recipients.length === 0) {
    logger.error("email", "sendEmail called with empty recipients", { subject });
    return {
      data: null,
      error: { code: "EMAIL_003", message: "Invalid recipient." },
    };
  }

  if (!apiKey) {
    logger.info("email", "Dev fallback (no RESEND_API_KEY)", {
      from,
      to: recipients,
      subject,
    });
    return { data: { id: `dev_${Date.now()}` }, error: null };
  }

  const startTime = Date.now();

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from,
      to: recipients,
      subject,
      html,
      ...(text !== undefined && { text }),
      tags,
    });

    const durationMs = Date.now() - startTime;

    if (error) {
      logger.error("email", `Resend API error: ${error.message}`, {
        to: recipients,
        subject,
        durationMs,
      });
      logger.info("integration:resend", "outbound email failed", {
        direction: "outbound",
        statusCode: (error as { statusCode?: number }).statusCode ?? 0,
        requestSummary: `Send to ${recipients.join(", ")}: ${subject}`,
        responseSummary: error.message,
        durationMs,
      });
      return {
        data: null,
        error: { code: "EMAIL_001", message: "Email could not be sent. Please try again." },
      };
    }

    const id = data?.id ?? "unknown";
    logger.info("integration:resend", "outbound email sent", {
      direction: "outbound",
      statusCode: 200,
      requestSummary: `Send to ${recipients.join(", ")}: ${subject}`,
      responseSummary: `id=${id}`,
      durationMs,
    });

    return { data: { id }, error: null };
  } catch (err) {
    const durationMs = Date.now() - startTime;
    const message = err instanceof Error ? err.message : String(err);

    logger.error("email", `Resend send exception: ${message}`, {
      to: recipients,
      subject,
      durationMs,
    });
    logger.info("integration:resend", "outbound email exception", {
      direction: "outbound",
      statusCode: 500,
      requestSummary: `Send to ${recipients.join(", ")}: ${subject}`,
      responseSummary: message,
      durationMs,
    });

    return {
      data: null,
      error: { code: "EMAIL_002", message: "Email service temporarily unavailable." },
    };
  }
}
