import { Resend } from "npm:resend@6.51.2";

import { logger } from "./logger.ts";

export type SendEmailParams = {
  to: string;
  subject: string;
  html: string;
  text: string;
  from: string;
  idempotencyKey?: string;
};

export type SendEmailResult = {
  data: { id: string | null } | null;
  isInFlight?: boolean;
  error: { code: string; message: string; providerError?: string } | null;
};

const IN_FLIGHT = "concurrent_idempotent_requests";
const ALREADY_REQUESTED = [IN_FLIGHT, "invalid_idempotent_request"];
const NOT_SENT = "Email could not be sent. Please try again.";

const failure = (code: string, message: string, providerError?: string): SendEmailResult => ({
  data: null,
  error: { code, message, providerError },
});

export async function sendEmail(email: SendEmailParams): Promise<SendEmailResult> {
  const { subject } = email;

  if (!email.to.trim()) {
    logger.error("email", "sendEmail called with empty recipients", { subject });
    return failure("EMAIL_003", "Invalid recipient.");
  }

  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    logger.error("email", "RESEND_API_KEY is not set and local capture is off. Nothing was sent.", {
      subject,
    });
    return failure("EMAIL_004", NOT_SENT);
  }

  return await sendThroughResend(new Resend(apiKey), email);
}

async function sendThroughResend(
  resend: Resend,
  { to, subject, html, text, from, idempotencyKey }: SendEmailParams,
): Promise<SendEmailResult> {
  const startTime = Date.now();
  const logOutcome = (message: string, outcome: Record<string, unknown>) =>
    logger.info("integration:resend", message, {
      direction: "outbound",
      requestSummary: `Send: ${subject}`,
      durationMs: Date.now() - startTime,
      ...outcome,
    });
  const logFailure = (message: string) =>
    logger.error("email", message, { subject, durationMs: Date.now() - startTime });

  try {
    const { data, error } = await resend.emails.send(
      { from, to: [to], subject, html, text },
      { idempotencyKey },
    );

    if (error && ALREADY_REQUESTED.includes(error.name)) {
      logOutcome("outbound email already requested, not sent again", {
        responseSummary: error.name,
      });
      return { data: null, isInFlight: error.name === IN_FLIGHT, error: null };
    }

    if (error) {
      logFailure(`Resend API error: ${error.message}`);
      logOutcome("outbound email failed", {
        statusCode: error.statusCode ?? 0,
        responseSummary: error.message,
      });
      return failure("EMAIL_001", NOT_SENT, error.name);
    }

    const id = data?.id ?? null;
    logOutcome("outbound email sent", { statusCode: 200, responseSummary: `id=${id}` });
    return { data: { id }, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logFailure(`Resend send exception: ${message}`);
    logOutcome("outbound email exception", { statusCode: 500, responseSummary: message });
    return failure("EMAIL_002", "Email service temporarily unavailable.");
  }
}
