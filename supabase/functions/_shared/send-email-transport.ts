import { Resend } from "npm:resend@6.51.2";

import { buildFrom } from "./build-from.ts";
import { logger } from "./logger.ts";
import { recordSentEmail } from "./record-sent-email.ts";

type SendEmailParams = {
  to: string;
  subject: string;
  html: string;
  text: string;
  from: string;
  idempotencyKey?: string;
};

type SendEmailResult = {
  data: { id: string | null } | null;
  isInFlight?: boolean;
  error: { code: string; message: string; providerError?: string } | null;
};

type AddressedEmail = SendEmailParams & { template: string; userId?: string };

export type TransportPayload = Omit<AddressedEmail, "from">;

function resolveMailpitHost(): string {
  return Deno.env.get("MAILPIT_HOST") ?? "host.docker.internal";
}

const SET_MAILPIT_PORT =
  "Check `smtp_port` under `[local_smtp]` in supabase/config.toml, then run " +
  "`pnpm supabase:stop && pnpm dev:start`: it copies that port to MAILPIT_PORT.";

function captureFailed(message: string): SendEmailResult {
  return { data: null, error: { code: "EMAIL_TRANSPORT_LOCAL", message } };
}

function alternativeParts({ html, text }: AddressedEmail): string {
  const boundary = `part_${crypto.randomUUID()}`;
  const part = (type: string, content: string) =>
    `--${boundary}\n` +
    `Content-Type: ${type}; charset=utf-8\n` +
    `Content-Transfer-Encoding: 8bit\n\n` +
    `${content}\n`;
  return (
    `Content-Type: multipart/alternative; boundary="${boundary}"\n\n` +
    part("text/plain", text) +
    part("text/html", html) +
    `--${boundary}--`
  );
}

async function rawSmtpSend(host: string, port: number, payload: AddressedEmail): Promise<void> {
  const stripCRLF = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
  const safeFrom = stripCRLF(payload.from);
  const safeTo = stripCRLF(payload.to);
  const safeSubject = stripCRLF(payload.subject);

  const bareAddr = (s: string) => s.match(/<([^>]+)>/)?.[1] ?? s.trim();
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const conn = await Deno.connect({ hostname: host, port });
  const buf = new Uint8Array(4096);

  const readReply = async (): Promise<string> => {
    const n = await conn.read(buf);
    const reply = n ? dec.decode(buf.subarray(0, n)) : "";
    if (!/^\s*[23]\d\d/.test(reply)) {
      throw new Error(`SMTP error: ${reply.trim().slice(0, 120)}`);
    }
    return reply;
  };
  const cmd = async (line: string): Promise<void> => {
    await conn.write(enc.encode(line + "\r\n"));
    await readReply();
  };

  try {
    await readReply();
    await cmd(`EHLO localhost`);
    await cmd(`MAIL FROM:<${bareAddr(safeFrom)}>`);
    await cmd(`RCPT TO:<${bareAddr(safeTo)}>`);
    await conn.write(enc.encode("DATA\r\n"));
    await readReply();

    const body = alternativeParts(payload)
      .replace(/\r?\n/g, "\r\n")
      .replace(/\r\n\./g, "\r\n..");
    const message =
      `From: ${safeFrom}\r\n` +
      `To: ${safeTo}\r\n` +
      `Subject: ${safeSubject}\r\n` +
      `MIME-Version: 1.0\r\n` +
      body +
      `\r\n.\r\n`;
    await conn.write(enc.encode(message));
    await readReply();
    await conn.write(enc.encode("QUIT\r\n"));
  } finally {
    try {
      conn.close();
    } catch {}
  }
}

async function sendViaMailpit(payload: AddressedEmail): Promise<SendEmailResult> {
  const host = resolveMailpitHost();
  const port = Number(Deno.env.get("MAILPIT_PORT"));
  if (!port) {
    const message = `MAILPIT_PORT is not set, so no email was captured. ${SET_MAILPIT_PORT}`;
    logger.error("email-transport:mailpit", message, { subject: payload.subject });
    return captureFailed(message);
  }
  const startTime = Date.now();

  try {
    await rawSmtpSend(host, port, payload);

    const durationMs = Date.now() - startTime;
    const devId = `mailpit_${crypto.randomUUID()}`;

    logger.info("email-transport:mailpit", "email captured by Mailpit", {
      action: "mailpit_send",
      subject: payload.subject,
      durationMs,
    });

    return { data: { id: devId }, error: null };
  } catch (err) {
    const durationMs = Date.now() - startTime;
    const message = err instanceof Error ? err.message : String(err);

    logger.error("email-transport:mailpit", "Mailpit SMTP send failed", {
      host,
      port,
      subject: payload.subject,
      durationMs,
      error: message,
    });

    const userMessage =
      message.includes("Connection refused") || message.includes("ECONNREFUSED")
        ? `Mailpit SMTP unreachable at ${host}:${port}. ${SET_MAILPIT_PORT}`
        : "Local email capture failed. Check Mailpit SMTP config.";

    return captureFailed(userMessage);
  }
}

const IN_FLIGHT = "concurrent_idempotent_requests";
const ALREADY_REQUESTED = [IN_FLIGHT, "invalid_idempotent_request"];
const NOT_SENT = "Email could not be sent. Please try again.";

const failure = (code: string, message: string, providerError?: string): SendEmailResult => ({
  data: null,
  error: { code, message, providerError },
});

async function sendViaResend(email: SendEmailParams): Promise<SendEmailResult> {
  const { subject } = email;

  if (!email.to.trim()) {
    logger.error("email", "an email was asked for with empty recipients", { subject });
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
  const logOutcome = (level: "info" | "error", message: string, outcome: Record<string, unknown>) =>
    logger[level]("integration:resend", message, {
      direction: "outbound",
      requestSummary: `Send: ${subject}`,
      durationMs: Date.now() - startTime,
      ...outcome,
    });

  try {
    const { data, error } = await resend.emails.send(
      { from, to: [to], subject, html, text },
      { idempotencyKey },
    );

    if (error && ALREADY_REQUESTED.includes(error.name)) {
      logOutcome("info", "outbound email already requested, not sent again", {
        responseSummary: error.name,
      });
      return { data: null, isInFlight: error.name === IN_FLIGHT, error: null };
    }

    if (error) {
      logOutcome("error", "outbound email failed", {
        statusCode: error.statusCode ?? 0,
        responseSummary: error.message,
      });
      return failure("EMAIL_001", NOT_SENT, error.name);
    }

    const id = data?.id ?? null;
    logOutcome("info", "outbound email sent", { statusCode: 200, responseSummary: `id=${id}` });
    return { data: { id }, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logOutcome("error", "outbound email exception", { statusCode: 500, responseSummary: message });
    return failure("EMAIL_002", "Email service temporarily unavailable.");
  }
}

type Delivery = { to: string; result: SendEmailResult };

function allowedRecipient(intended: string): string | null {
  if (Deno.env.get("ENV") === "production") return intended;
  return Deno.env.get("EMAIL_REDIRECT_TO")?.trim() || null;
}

async function deliver(payload: AddressedEmail): Promise<Delivery> {
  if (Deno.env.get("LOCAL_EMAIL_CAPTURE") === "true") {
    return { to: payload.to, result: await sendViaMailpit(payload) };
  }

  const to = allowedRecipient(payload.to);
  if (!to) {
    logger.error(
      "email-transport",
      "Nothing was sent: outside production (ENV=production) email goes only to EMAIL_REDIRECT_TO, and it is not set.",
      { subject: payload.subject },
    );
    const error = { code: "EMAIL_005", message: "Email could not be sent. Please try again." };
    return { to: payload.to, result: { data: null, error } };
  }

  if (to !== payload.to) {
    logger.warn(
      "email-transport",
      "email redirected to EMAIL_REDIRECT_TO instead of its recipient",
      { template: payload.template },
    );
  }

  const { subject, html, text, from, idempotencyKey } = payload;
  return { to, result: await sendViaResend({ to, subject, html, text, from, idempotencyKey }) };
}

export async function sendViaTransport(payload: TransportPayload): Promise<SendEmailResult> {
  const { to, result } = await deliver({ ...payload, from: buildFrom() });
  if (result.data) {
    const { subject, template, userId } = payload;
    recordSentEmail({ to, subject, template, userId, providerId: result.data.id });
  }
  return result;
}
