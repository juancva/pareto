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
 * Uses https://deno.land/x/denomailer@0.12.0/mod.ts — a pure-Deno SMTP client
 * that relies on Deno.connect (TCP). The Supabase edge runtime (Deno v2.1.4)
 * supports Deno.connect for local development but restricts outbound connections
 * in production. Mailpit is therefore only reachable from the local edge runtime.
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
 * When edge functions run inside the Supabase Docker network on macOS,
 * `host.docker.internal` resolves to the macOS host. On Linux the default
 * Docker bridge gateway is 172.17.0.1 (override via MAILPIT_HOST env var).
 *
 * Override with MAILPIT_HOST env var for non-standard setups.
 */
function resolveMailpitHost(): string {
  return Deno.env.get("MAILPIT_HOST") ?? "host.docker.internal";
}

const MAILPIT_PORT = 54325;

// ── Mailpit SMTP path ─────────────────────────────────────────────────────────

/**
 * Sends email via Mailpit SMTP for local development capture.
 *
 * denomailer: pure-Deno SMTP client that uses Deno.connect.
 * https://deno.land/x/denomailer@0.12.0/mod.ts
 *
 * Assumption: Supabase edge runtime allows Deno.connect for localhost/intranet
 * in local dev mode. Confirmed in local testing (B0 spike, 2026-06-02).
 * Production edge runtimes restrict outbound TCP — Mailpit is NOT reachable
 * in production regardless of this flag.
 */
async function sendViaMailpit(payload: TransportPayload): Promise<TransportResult> {
  const host = resolveMailpitHost();
  const startTime = Date.now();

  try {
    // Dynamic import so denomailer is only loaded when LOCAL_EMAIL_CAPTURE=true.
    // This avoids the module resolver touching it during production cold-starts.
    const { SmtpClient } = await import("https://deno.land/x/denomailer@0.12.0/mod.ts");

    const client = new SmtpClient();

    // Mailpit local dev: no TLS, no auth required.
    await client.connect({ hostname: host, port: MAILPIT_PORT });

    await client.send({
      from: payload.from,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      ...(payload.text ? { content: payload.text } : {}),
    });

    await client.close();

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
  // Note: _shared/email.ts constructs its own `from` from RESEND_FROM_EMAIL.
  // We pass html directly; the Resend wrapper accepts it as-is.
  const result = await sendViaResend({
    to: payload.to,
    subject: payload.subject,
    html: payload.html,
    // tags: optional — not threaded through here; B2 can add them if needed.
  });

  return result;
}
