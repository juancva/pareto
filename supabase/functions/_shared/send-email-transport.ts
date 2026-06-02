/**
 * Email transport router for the send-email-hook Edge Function.
 *
 * Routes outbound email to either:
 *   1. Mailpit (local dev SMTP capture) when LOCAL_EMAIL_CAPTURE=true
 *   2. Resend (production) otherwise — reuses supabase/functions/_shared/email.ts
 *
 * ADR-0080: Two-adapters parity. This module is consumed ONLY by the send-email-hook.
 * The existing send-email Edge Function continues to use _shared/email.ts directly.
 * Node twin for the Resend path: apps/web/lib/email/index.ts.
 *
 * ── Mailpit SMTP (local only) ────────────────────────────────────────────────
 * Speaks a minimal plaintext SMTP conversation directly over Deno.connect (see
 * rawSmtpSend below). We do NOT use denomailer/x-smtp: those libraries refuse to
 * operate over an insecure (no-TLS) socket, but Mailpit dev SMTP is plaintext with
 * no AUTH. The edge runtime (Deno v2.1.4) allows Deno.connect to localhost/intranet
 * in local dev but restricts outbound TCP in production — Mailpit is therefore only
 * reachable from the LOCAL edge runtime. In prod, LOCAL_EMAIL_CAPTURE must be unset
 * and the Resend path is used instead.
 *
 * SMTP target (macOS):     host.docker.internal:54325
 *   — edge functions run inside Docker; host.docker.internal resolves to the
 *     macOS host where Mailpit is bound.
 * SMTP target (Linux):     172.17.0.1:54325 (default Docker bridge gateway)
 *   — or use --network=host and 127.0.0.1:54325.
 *
 * Prerequisites for Mailpit path:
 *   1. Uncomment `smtp_port = 54325` in supabase/config.toml [inbucket] section.
 *   2. Set LOCAL_EMAIL_CAPTURE=true in supabase/.env.local (function env).
 *   3. Restart Supabase local: `supabase stop && supabase start`.
 *
 * ── Security note ────────────────────────────────────────────────────────────
 * Never log token_hash, tokens, or recipient email addresses at info/debug level.
 * Log only: action_type, outcome (sent/failed), and non-PII transport metadata.
 */
import { sendEmail as sendViaResend } from "./email.ts";
import { logger } from "./logger.ts";

// ── Types ─────────────────────────────────────────────────────────────────────

export type TransportPayload = {
  /** Recipient email address. */
  to: string;
  /** Email subject line. */
  subject: string;
  /** Rendered HTML body (from React Email render()). */
  html: string;
  /** Optional plain-text alternative (improves deliverability). */
  text?: string;
  /**
   * Pre-formatted "From" header as "Display Name <address@domain.com>".
   * Callers construct this from getBrand().appName + the address stripped
   * from RESEND_FROM_EMAIL; the transport just uses it verbatim.
   */
  from: string;
};

export type TransportResult = {
  data: { id: string } | null;
  error: { code: string; message: string } | null;
};

// ── SMTP host (Mailpit inside Docker) ─────────────────────────────────────────

/**
 * On macOS (Docker Desktop), `host.docker.internal` resolves to the host, so the
 * default host:54325 (the host-mapped SMTP port) works. On Linux (Docker Engine,
 * e.g. GitHub Actions) host.docker.internal does NOT resolve from inside a container,
 * so CI overrides MAILPIT_HOST with the inbucket container name (Supabase Docker DNS
 * resolves it across the shared network on any platform) and MAILPIT_PORT with the
 * container's INTERNAL SMTP port 1025 (54325 only exists as a host mapping).
 */
function resolveMailpitHost(): string {
  return Deno.env.get("MAILPIT_HOST") ?? "host.docker.internal";
}

// Default is the host-mapped port (macOS/Docker Desktop). CI overrides to the
// internal port (1025) when connecting to the inbucket container directly.
const MAILPIT_PORT = Number(Deno.env.get("MAILPIT_PORT")) || 54325;

// ── Mailpit SMTP path ─────────────────────────────────────────────────────────

/**
 * Minimal plaintext SMTP send over Deno.connect for Mailpit (local dev only).
 * No AUTH, no TLS. Mailpit accepts everything; we just need a valid conversation.
 * Throws on any non-2xx/3xx reply so the caller logs + returns a transport error.
 *
 * Security (defense-in-depth): strips CR/LF from envelope fields before use so
 * a malicious app_name (from DB) cannot inject additional SMTP commands into the
 * MAIL FROM / RCPT TO envelope or the DATA headers.
 */
async function rawSmtpSend(host: string, port: number, payload: TransportPayload): Promise<void> {
  // Strip CR/LF from fields interpolated into SMTP envelope/headers (defense-in-depth).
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
    // SMTP reply codes: 2xx/3xx ok, anything else is a failure.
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
    await readReply(); // 220 greeting
    await cmd(`EHLO localhost`);
    await cmd(`MAIL FROM:<${bareAddr(safeFrom)}>`);
    await cmd(`RCPT TO:<${bareAddr(safeTo)}>`);
    await conn.write(enc.encode("DATA\r\n"));
    await readReply(); // 354

    // Dot-stuff the body (lines starting with "." must be escaped per RFC 5321).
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
    await readReply(); // 250 accepted
    await conn.write(enc.encode("QUIT\r\n"));
  } finally {
    try {
      conn.close();
    } catch {
      // already closed
    }
  }
}

async function sendViaMailpit(payload: TransportPayload): Promise<TransportResult> {
  const host = resolveMailpitHost();
  const startTime = Date.now();

  try {
    // Mailpit dev SMTP is plaintext, no AUTH, no TLS. denomailer (and most Deno
    // SMTP libs) refuse to operate over an insecure socket, so we speak a minimal
    // SMTP conversation directly over Deno.connect. Local-dev only path.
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
      // log sanitization: never log recipient email or token data
      subject: payload.subject,
      durationMs,
      error: message,
    });

    // Surface a clear error for the common misconfiguration (port not open)
    const userMessage = message.includes("Connection refused") || message.includes("ECONNREFUSED")
      ? `Mailpit SMTP unreachable at ${host}:${MAILPIT_PORT}. Did you uncomment smtp_port = 54325 in config.toml and restart Supabase local?`
      : "Local email capture failed. Check Mailpit SMTP config.";

    return {
      data: null,
      error: { code: "EMAIL_TRANSPORT_LOCAL", message: userMessage },
    };
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Routes email to Mailpit (local dev) or Resend (production).
 *
 * Routing decision:
 *   LOCAL_EMAIL_CAPTURE=true  → Mailpit SMTP (supabase local only)
 *   otherwise                 → Resend via _shared/email.ts (no logic duplicated)
 *
 * The `from` field is passed through verbatim; the caller (B2 hook) constructs
 * it from getBrand().appName + the address stripped from RESEND_FROM_EMAIL.
 */
export async function sendViaTransport(payload: TransportPayload): Promise<TransportResult> {
  const useMailpit = Deno.env.get("LOCAL_EMAIL_CAPTURE") === "true";

  if (useMailpit) {
    return sendViaMailpit(payload);
  }

  // Resend path: delegate to the existing wrapper (no logic duplicated).
  // Pass `from` so the dynamic "AppName <addr>" sender is preserved in production.
  // Without it Resend falls back to RESEND_FROM_EMAIL with no display name (Bug 1).
  const result = await sendViaResend({
    to: payload.to,
    subject: payload.subject,
    html: payload.html,
    from: payload.from,
    text: payload.text,
  });

  return result;
}
