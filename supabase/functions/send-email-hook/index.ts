/**
 * GoTrue "Send Email" hook — sends EVERY auth email (signup, recovery, magic
 * link, email change, reauthentication, invite) through our branded templates.
 *
 * INERT until B4 wires it into supabase/config.toml. Building it now is safe:
 * GoTrue never calls it until the hook is registered.
 *
 * ── Why this is the highest-risk function in the plan ─────────────────────────
 * If this function fails silently, NO auth email goes out: users cannot confirm
 * signups or reset passwords, and the failure is invisible (the auth UI shows
 * "check your email" regardless). Therefore the contract is:
 *   - Auth is signature-only (verify_jwt=false). Fail CLOSED on any bad signature.
 *   - NEVER return 200 on a send failure. 5xx so GoTrue retries AND the dev sees it.
 *   - NEVER send a broken link silently (a missing token_hash is a 5xx, not a
 *     best-effort send).
 *   - NEVER log token / token_hash / full recipient email.
 *
 * ── Pipeline ──────────────────────────────────────────────────────────────────
 *   1. POST only.
 *   2. Read body with a 32 KB cap (before parse) — 413 if exceeded.
 *   3. Verify Standard Webhooks signature over the RAW body — 401 if invalid.
 *   4. JSON.parse + shape-validate the payload — 400 if malformed.
 *   5. Idempotency: dedup on token_hash + action — 200 (no resend) on replay.
 *   6. Build the /confirm action URL (pure) — throws -> 500 (never a dead link).
 *   7. Select template + subject by action type.
 *   8. Render React Email -> HTML + text, build From, send via transport.
 *   9. 200 on success; 5xx on any send/render failure.
 *
 * Standards: supabase/auth-hooks, supabase/webhook-handling,
 *   supabase/edge-function-body-cap, supabase/serverless-webhook-reliability,
 *   database/idempotency-and-dedup, global/logging-parameter-sanitizer,
 *   global/error-sanitization, global/security-first.
 */
// render is re-exported from @react-email/components; pin the SAME version the
// templates AND the Node adapter (apps/web ^1.0.10) use, for ADR-0080 render parity.
import { render } from "npm:@react-email/components@1.0.10";
// Pin the EXACT version in the repo lockfile (not the floating `@19`). Under
// `pnpm test:functions` (--node-modules-dir=auto), a floating `@19` resolves to the
// latest 19.x and rewrites node_modules/react, breaking apps/web's react/react-dom
// parity until `pnpm install --frozen-lockfile`. The exact pin avoids that clobber.
import React from "npm:react@19.2.0";

import { logger } from "../_shared/logger.ts";
import { getBrand } from "../_shared/get-brand.ts";
import { readWithBodyCap } from "../_shared/body-cap.ts";
import { sendViaTransport } from "../_shared/send-email-transport.ts";

import { verifyStandardWebhook } from "./verify-webhook.ts";
import { buildActionUrl, type EmailActionType } from "./build-action-url.ts";
import { buildFrom } from "./build-from.ts";
import { pruneExpired, recordSent, shouldSuppress } from "./dedup.ts";

import ConfirmationEmail from "./templates/confirmation.tsx";
import MagicLinkEmail from "./templates/magic-link.tsx";
import PasswordResetEmail from "./templates/password-reset.tsx";
import EmailChangeEmail from "./templates/email-change.tsx";

// ── Constants ───────────────────────────────────────────────────────────────

/** Body cap: 32 KB. GoTrue payloads are tiny (a few hundred bytes); this is headroom. */
const MAX_BODY_BYTES = 32_768;

/** Idempotency TTL: a replayed token within this window is acknowledged, not resent. */
const DEDUP_TTL_MS = 5 * 60 * 1000;

/**
 * In-memory idempotency store: key -> first-seen timestamp (ms).
 *
 * GoTrue retries on 5xx. Without dedup, a transient downstream blip that we
 * recover from could send the same email twice. Module-scope Map is correct for
 * the single-instance local edge runtime. PRODUCTION-GRADE UPGRADE (seam): a
 * durable store (a `sent_email_dedup` table, or reuse `integration_logs`) keyed
 * on token_hash+action, so dedup survives cold starts and multiple instances.
 * Keep it simple here (KISS); the seam is this Map being the only dedup surface.
 */
const dedupStore = new Map<string, number>();

// ── Payload types ─────────────────────────────────────────────────────────────

type SendEmailHookPayload = {
  user: { email: string; new_email?: string };
  email_data: {
    token_hash: string;
    redirect_to?: string;
    email_action_type: string;
    site_url?: string;
    token_hash_new?: string;
  };
};

type TemplateChoice = {
  subject: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each template has its own props; Deno rejects ReactElement<unknown>
  element: React.ReactElement<any>;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Mask a recipient for logs: "jane@acme.com" -> "***@acme.com". Never log the local part. */
function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at === -1) return "***";
  return `***${email.slice(at)}`;
}

/** Validate the parsed payload has the fields we depend on. Returns null if valid. */
function validatePayload(body: unknown):
  | { ok: true; payload: SendEmailHookPayload }
  | {
      ok: false;
      reason: string;
    } {
  if (!body || typeof body !== "object") return { ok: false, reason: "body_not_object" };
  const b = body as Record<string, unknown>;
  const user = b.user as Record<string, unknown> | undefined;
  const emailData = b.email_data as Record<string, unknown> | undefined;
  if (!user || typeof user.email !== "string" || user.email.trim() === "") {
    return { ok: false, reason: "missing_user_email" };
  }
  if (!emailData || typeof emailData.email_action_type !== "string") {
    return { ok: false, reason: "missing_action_type" };
  }
  if (typeof emailData.token_hash !== "string" || emailData.token_hash.trim() === "") {
    return { ok: false, reason: "missing_token_hash" };
  }
  return { ok: true, payload: body as SendEmailHookPayload };
}

/**
 * Select the React Email template + subject for an action type.
 * Throws for an unknown/unsupported action (caller turns it into a 500 — better
 * than sending a blank email).
 */
function selectTemplate(
  actionType: EmailActionType,
  props: { appName: string; actionUrl: string; logoUrl?: string; supportEmail?: string },
  newEmail: string,
): TemplateChoice {
  switch (actionType) {
    case "recovery":
      return {
        subject: "Reset your password",
        element: React.createElement(PasswordResetEmail, props),
      };
    case "magiclink":
      return {
        subject: "Your sign-in link",
        element: React.createElement(MagicLinkEmail, props),
      };
    case "reauthentication":
      // Reuse the magic-link template: same "here is your sign-in link" UX.
      return {
        subject: "Your sign-in link",
        element: React.createElement(MagicLinkEmail, props),
      };
    case "signup":
      return {
        subject: "Confirm your email",
        element: React.createElement(ConfirmationEmail, props),
      };
    case "email_change":
      return {
        subject: "Confirm your new email",
        element: React.createElement(EmailChangeEmail, { ...props, newEmail }),
      };
    default:
      // invite (no dedicated template yet) and any unknown type land here.
      throw new Error(`No template for email_action_type "${actionType}"`);
  }
}

// Dedup helpers (shouldSuppress, recordSent, pruneExpired) live in ./dedup.ts.

// ── Core handler (exported for tests; no top-level Deno.serve when under test) ──

export async function handler(req: Request): Promise<Response> {
  // 1. Method guard. This hook is POST-only.
  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  // 2. Body cap BEFORE parse (and the raw string is needed for signature verify).
  const capped = await readWithBodyCap(req, MAX_BODY_BYTES);
  if (!capped.ok) {
    logger.warn("send-email-hook", "payload too large", {
      byteLength: capped.byteLength,
      cap: capped.cap,
    });
    return jsonResponse(413, { error: "Payload too large" });
  }
  const rawBody = capped.raw;

  // 3. Signature verification — the SOLE auth. Fail closed.
  const secret = Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? "";
  const verification = await verifyStandardWebhook(
    rawBody,
    {
      id: req.headers.get("webhook-id"),
      timestamp: req.headers.get("webhook-timestamp"),
      signature: req.headers.get("webhook-signature"),
    },
    secret,
  );
  if (!verification.valid) {
    // reason is safe to log (no secret, no token).
    logger.error("send-email-hook", "signature verification failed", {
      reason: verification.reason,
    });
    return jsonResponse(401, { error: "Invalid signature" });
  }

  // 4. Parse + validate the payload (signature is already verified over rawBody).
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    logger.error("send-email-hook", "payload is not valid JSON");
    return jsonResponse(400, { error: "Invalid JSON" });
  }
  const validated = validatePayload(parsed);
  if (!validated.ok) {
    logger.error("send-email-hook", "payload shape invalid", { reason: validated.reason });
    return jsonResponse(400, { error: "Invalid payload" });
  }
  const { user, email_data } = validated.payload;
  const actionType = email_data.email_action_type as EmailActionType;

  // email_change: the confirm link must reach the NEW mailbox to prove the user
  // controls it (double_confirm_changes=false => only the new address confirms).
  // Fail-closed if GoTrue omitted new_email rather than silently mailing the OLD
  // address (DEBT-018). 400 (not 5xx): a malformed payload won't change on retry.
  if (actionType === "email_change" && (!user.new_email || user.new_email.trim() === "")) {
    logger.error("send-email-hook", "email_change payload missing new_email", {
      action: actionType,
    });
    return jsonResponse(400, { error: "Invalid payload" });
  }

  // Recipient + token are action-aware. email_change targets the NEW address (proves
  // control of the new mailbox). For the token, GoTrue populates token_hash_new ONLY
  // when double_confirm_changes=true (the two-email flow); under single-confirm it
  // sends one operative token in token_hash and leaves token_hash_new EMPTY (""), so
  // prefer token_hash_new only when non-empty (?? would keep "" and break the link).
  // The new_email fallback never fires post-validation (the guard above ensures it).
  const recipient = actionType === "email_change" ? (user.new_email ?? user.email) : user.email;
  const linkToken =
    actionType === "email_change" && email_data.token_hash_new?.trim()
      ? email_data.token_hash_new
      : email_data.token_hash;
  const maskedTo = maskEmail(recipient);

  // 5. Idempotency: link token + action. Replay within TTL -> 200 without resend.
  const now = Date.now();
  // Gate prune on size to avoid O(n) scan on every request when the store is small.
  if (dedupStore.size > 256) pruneExpired(dedupStore, now, DEDUP_TTL_MS);
  const dedupKey = `${linkToken}:${actionType}`;
  if (shouldSuppress(dedupStore, dedupKey, now, DEDUP_TTL_MS)) {
    logger.info("send-email-hook", "duplicate suppressed", {
      action: actionType,
      to: maskedTo,
    });
    return jsonResponse(200, {});
  }

  // From here on, any failure must be a 5xx (never a silent success, never a
  // broken-link send). We mark dedup only AFTER a successful send.
  try {
    // 6. Build the action URL (pure; throws on empty token_hash -> caught below).
    // PREFER NEXT_PUBLIC_SITE_URL: /confirm is a Next.js APP route, so the base must
    // be the app origin (localhost:3000 / qa / prod), NOT email_data.site_url, which
    // GoTrue populates with its own auth API origin (e.g. 127.0.0.1:54321). Using the
    // env var also makes the link environment-correct per deployment (Bug 1).
    const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? email_data.site_url ?? "";
    const actionUrl = buildActionUrl(actionType, linkToken, siteUrl, email_data.redirect_to);

    // 7. + 8. Brand, From, template, render, send.
    const brand = await getBrand();
    const from = buildFrom(brand.appName, Deno.env.get("RESEND_FROM_EMAIL") ?? "");

    const { subject, element } = selectTemplate(
      actionType,
      {
        appName: brand.appName,
        actionUrl,
        logoUrl: brand.logoUrl,
        supportEmail: brand.supportEmail || undefined,
      },
      // email_change shows the new address; GoTrue puts it in user.new_email.
      user.new_email ?? user.email,
    );

    const html = await render(element);
    const text = await render(element, { plainText: true });

    const result = await sendViaTransport({ to: recipient, subject, html, text, from });
    if (result.error) {
      // Transport already logged details; surface a 5xx so GoTrue retries.
      logger.error("send-email-hook", "transport reported failure", {
        action: actionType,
        to: maskedTo,
        code: result.error.code,
      });
      return jsonResponse(502, { error: "Email could not be sent" });
    }

    // 9. Success: record dedup AFTER confirmed success (so a failed send never
    // suppresses GoTrue's retry). Uses the helper from ./dedup.ts.
    recordSent(dedupStore, dedupKey, now);
    logger.info("send-email-hook", "email sent", { action: actionType, to: maskedTo });
    return jsonResponse(200, {});
  } catch (err) {
    // Render error, getBrand throw, buildActionUrl throw, unexpected: log + 500.
    // NEVER swallow into a 200. The message may carry internals, so log it here
    // (server-side, captured by Supabase) but return a generic body to GoTrue.
    const message = err instanceof Error ? err.message : String(err);
    logger.error("send-email-hook", "unhandled failure while sending", {
      action: actionType,
      to: maskedTo,
      error: message,
    });
    return jsonResponse(500, { error: "Internal error" });
  }
}

/** Small JSON response helper with consistent content-type. */
function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Top-level serve, suppressed under test so importing the handler does not start
// a listener that keeps the test process alive (same pattern as resend-webhook).
if (!Deno.env.get("SEND_EMAIL_HOOK_TEST")) {
  Deno.serve(handler);
}
