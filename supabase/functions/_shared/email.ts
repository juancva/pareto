import { Resend } from "npm:resend@6";

import { logger } from "./logger.ts";

export type SendEmailParams = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  tags?: Array<{ name: string; value: string }>;
  idempotencyKey?: string;
};

export type SendEmailResult = {
  data: { id: string } | null;
  error: { code: string; message: string } | null;
};

const ALREADY_REQUESTED = ["concurrent_idempotent_requests", "invalid_idempotent_request"];

function usableRecipients(to: string | string[]): string[] {
  return (Array.isArray(to) ? to : [to]).filter((r) => r && r.trim().length > 0);
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
  from: fromOverride,
  tags,
  idempotencyKey,
}: SendEmailParams): Promise<SendEmailResult> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const fromEnv = Deno.env.get("RESEND_FROM_EMAIL");
  if (!fromOverride && !fromEnv) {
    throw new Error("RESEND_FROM_EMAIL is required. Set it via `supabase secrets set`.");
  }
  const from = fromOverride ?? fromEnv!;
  const recipients = usableRecipients(to);

  if (recipients.length === 0) {
    logger.error("email", "sendEmail called with empty recipients", { subject });
    return {
      data: null,
      error: { code: "EMAIL_003", message: "Invalid recipient." },
    };
  }

  if (!apiKey) {
    logger.error("email", "RESEND_API_KEY is not set and local capture is off. Nothing was sent.", {
      subject,
    });
    return {
      data: null,
      error: { code: "EMAIL_004", message: "Email could not be sent. Please try again." },
    };
  }

  const startTime = Date.now();

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send(
      {
        from,
        to: recipients,
        subject,
        html,
        ...(text !== undefined && { text }),
        tags,
      },
      { idempotencyKey },
    );

    const durationMs = Date.now() - startTime;

    if (error && ALREADY_REQUESTED.includes(error.name)) {
      logger.info("integration:resend", "outbound email already requested, not sent again", {
        requestSummary: `Send: ${subject}`,
        responseSummary: error.name,
        durationMs,
      });
      return { data: null, error: null };
    }

    if (error) {
      logger.error("email", `Resend API error: ${error.message}`, {
        subject,
        durationMs,
      });
      logger.info("integration:resend", "outbound email failed", {
        direction: "outbound",
        statusCode: (error as { statusCode?: number }).statusCode ?? 0,
        requestSummary: `Send: ${subject}`,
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
      requestSummary: `Send: ${subject}`,
      responseSummary: `id=${id}`,
      durationMs,
    });

    return { data: { id }, error: null };
  } catch (err) {
    const durationMs = Date.now() - startTime;
    const message = err instanceof Error ? err.message : String(err);

    logger.error("email", `Resend send exception: ${message}`, {
      subject,
      durationMs,
    });
    logger.info("integration:resend", "outbound email exception", {
      direction: "outbound",
      statusCode: 500,
      requestSummary: `Send: ${subject}`,
      responseSummary: message,
      durationMs,
    });

    return {
      data: null,
      error: { code: "EMAIL_002", message: "Email service temporarily unavailable." },
    };
  }
}
