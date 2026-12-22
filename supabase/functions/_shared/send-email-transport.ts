import { sendEmail as sendViaResend } from "./email.ts";
import { logger } from "./logger.ts";
import { recordSentEmail } from "./record-sent-email.ts";

export type TransportPayload = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from: string;
  template: string;
  userId?: string;
  idempotencyKey?: string;
};

export type TransportResult = {
  data: { id: string } | null;
  error: { code: string; message: string } | null;
};

function resolveMailpitHost(): string {
  return Deno.env.get("MAILPIT_HOST") ?? "host.docker.internal";
}

const MAILPIT_PORT = Number(Deno.env.get("MAILPIT_PORT")) || 54325;

async function rawSmtpSend(host: string, port: number, payload: TransportPayload): Promise<void> {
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

    const body = payload.html.replace(/\r?\n/g, "\r\n").replace(/\r\n\./g, "\r\n..");
    const message =
      `From: ${safeFrom}\r\n` +
      `To: ${safeTo}\r\n` +
      `Subject: ${safeSubject}\r\n` +
      `MIME-Version: 1.0\r\n` +
      `Content-Type: text/html; charset=utf-8\r\n` +
      `Content-Transfer-Encoding: 8bit\r\n` +
      `\r\n` +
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

async function sendViaMailpit(payload: TransportPayload): Promise<TransportResult> {
  const host = resolveMailpitHost();
  const startTime = Date.now();

  try {
    await rawSmtpSend(host, MAILPIT_PORT, payload);

    const durationMs = Date.now() - startTime;
    const devId = `mailpit_${Date.now()}`;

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
      port: MAILPIT_PORT,
      subject: payload.subject,
      durationMs,
      error: message,
    });

    const userMessage =
      message.includes("Connection refused") || message.includes("ECONNREFUSED")
        ? `Mailpit SMTP unreachable at ${host}:${MAILPIT_PORT}. Did you uncomment smtp_port = 54325 in config.toml and restart Supabase local?`
        : "Local email capture failed. Check Mailpit SMTP config.";

    return {
      data: null,
      error: { code: "EMAIL_TRANSPORT_LOCAL", message: userMessage },
    };
  }
}

type Delivery = { to: string; result: TransportResult };

function allowedRecipient(intended: string): string | null {
  if (Deno.env.get("ENV") === "production") return intended;
  return Deno.env.get("EMAIL_REDIRECT_TO")?.trim() || null;
}

async function deliver(payload: TransportPayload): Promise<Delivery> {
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

export async function sendViaTransport(payload: TransportPayload): Promise<TransportResult> {
  const { to, result } = await deliver(payload);
  if (result.data) {
    const { subject, template, userId } = payload;
    await recordSentEmail({ to, subject, template, userId, providerId: result.data.id });
  }
  return result;
}
