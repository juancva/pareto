/**
 * Edge Function: POST /admin-update-user-email
 *
 * Allows an authenticated admin to change another user's email address via the
 * Supabase Auth Admin API. The service role is required because changing
 * another user's email without triggering the verification flow is privileged.
 *
 * Security:
 *   - JWT verified via createAuthClient + getUser()
 *   - Admin gate via public.is_admin() RPC on the caller-scoped client
 *   - Body size cap 64 KB + Zod validation (uuid + email max 254)
 *   - Rate limit 10 req / 60 s per caller IP (admin action, stricter than send-email)
 *   - Audit log via log_audit_event (best-effort; never blocks the response)
 */
import { z } from "npm:zod@3.24.1";
import { corsHeaders } from "../_shared/cors.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import {
  checkRateLimit,
  rateLimitHeaders,
  rateLimitKeyFromRequest,
} from "../_shared/rate-limit.ts";

// ── Validation ────────────────────────────────────────────────────────────────

const BodySchema = z.object({
  user_id: z.string().uuid(),
  new_email: z.string().email().max(254),
});

/** 10 req / 60 s per caller IP. Lower than send-email: admin action. */
const RATE_LIMIT_CONFIG = { maxRequests: 10, windowSeconds: 60 };

/** 64 KB measured in real UTF-8 bytes (matches send-email pattern). */
const MAX_BODY_BYTES = 64_000;
const TEXT_ENCODER = new TextEncoder();

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  // ── CORS preflight ──────────────────────────────────────────────────────
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (req.method !== "POST") {
    return envelopeError("VAL_001", "Method not allowed", 405, { origin });
  }

  // ── Rate limit (IP-based, before auth) ──────────────────────────────────
  const rlKey = rateLimitKeyFromRequest(req, "admin-update-user-email");
  if (!rlKey) {
    return envelopeError("VAL_006", "Missing client IP header", 400, { origin });
  }
  const rlResult = checkRateLimit(rlKey, RATE_LIMIT_CONFIG);
  if (!rlResult.allowed) {
    return new Response(
      JSON.stringify({
        data: null,
        error: { code: "RATE_001", message: "Too many requests" },
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          ...corsHeaders(origin),
          ...rateLimitHeaders(rlResult),
        },
      },
    );
  }

  // ── Auth: verify JWT ────────────────────────────────────────────────────
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return envelopeError("AUTH_001", "Missing authorization header", 401, { origin });
  }

  const authClient = createAuthClient(authHeader);
  const {
    data: { user: caller },
    error: authError,
  } = await authClient.auth.getUser();

  if (authError || !caller) {
    return envelopeError("AUTH_001", "Invalid or expired token", 401, { origin });
  }

  // ── Authorization: caller must be admin ─────────────────────────────────
  const { data: isAdminData, error: isAdminError } = await authClient.rpc("is_admin");
  if (isAdminError) {
    console.error("[admin-update-user-email] is_admin() failed:", isAdminError);
    return envelopeError("AUTHZ_001", "Could not verify admin status", 500, { origin });
  }
  if (isAdminData !== true) {
    return envelopeError(
      "AUTHZ_001",
      "Admin role required to change another user's email",
      403,
      { origin },
    );
  }

  // ── Body size cap (before JSON parse) ───────────────────────────────────
  const raw = await req.text();
  if (TEXT_ENCODER.encode(raw).byteLength > MAX_BODY_BYTES) {
    return envelopeError("VAL_005", "Payload too large", 413, { origin });
  }

  // ── JSON parse ──────────────────────────────────────────────────────────
  let rawBody: unknown;
  try {
    rawBody = JSON.parse(raw);
  } catch {
    return envelopeError("VAL_001", "Invalid JSON body", 400, { origin });
  }

  // ── Zod validation ──────────────────────────────────────────────────────
  const parsed = BodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return envelopeError(
      "VAL_002",
      "Invalid request: " + (parsed.error.issues[0]?.message ?? "validation failed"),
      400,
      { origin },
    );
  }
  const { user_id, new_email } = parsed.data;

  // ── Fetch target user ───────────────────────────────────────────────────
  const serviceClient = createServiceClient();
  const {
    data: { user: targetUser },
    error: fetchError,
  } = await serviceClient.auth.admin.getUserById(user_id);

  if (fetchError || !targetUser) {
    return envelopeError("NOT_FOUND", "User not found", 404, { origin });
  }

  const oldEmail = targetUser.email ?? null;

  // ── Idempotency: no change if email is identical (case-insensitive) ─────
  const normalize = (e: string | null | undefined) =>
    e?.normalize("NFC").toLowerCase() ?? null;
  if (normalize(oldEmail) === normalize(new_email)) {
    return envelopeOk({ user_id, email: new_email, message: "no_change" }, { origin });
  }

  // ── Update email via Auth Admin API ─────────────────────────────────────
  const { error: updateError } = await serviceClient.auth.admin.updateUserById(user_id, {
    email: new_email,
    email_confirm: true,
  });

  if (updateError) {
    const msg = updateError.message ?? "";
    if (/already (been )?registered/i.test(msg)) {
      return envelopeError("email_exists", "Email is already registered", 409, { origin });
    }
    console.error("[admin-update-user-email] updateUserById failed:", updateError);
    return envelopeError("INTERNAL", "Failed to update user email", 500, { origin });
  }

  // ── Audit log (best-effort: never fail the request on logging error) ────
  try {
    const { error: auditError } = await serviceClient.rpc("log_audit_event", {
      p_user_id: caller.id,
      p_action: "user.email_change_requested",
      p_entity_type: "user",
      p_entity_id: user_id,
      p_before_data: { email: oldEmail },
      p_after_data: { email: new_email, changed_by: "admin" },
      p_ip_address: req.headers.get("x-forwarded-for") ?? null,
    });
    if (auditError) {
      console.error("[admin-update-user-email] audit log failed:", auditError);
    }
  } catch (auditException) {
    console.error("[admin-update-user-email] audit log threw:", auditException);
  }

  return envelopeOk({ user_id, email: new_email }, { origin });
});
