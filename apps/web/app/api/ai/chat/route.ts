// Use this when:
//   - AI streaming (streamText, streamObject) with Vercel AI SDK
//   - Multi-provider fallback via Vercel AI Gateway or OpenRouter
//   - Tool calls, structured output, or agent workflows
//   - Heavy Node.js SDK usage alongside AI (Sharp, Puppeteer, etc.)
//   - Mobile calls this endpoint too (JWT in Authorization header; mobile uses supabase.functions.invoke for non-AI)
//
// Don't use this when:
//   - Simple DB reads/writes with no AI: use an RPC (supabase.rpc) instead
//   - Webhooks (Stripe, Resend, RevenueCat): use supabase/functions/ instead
//   - Business logic shared with mobile (no streaming): use an Edge Function instead
//   - You need raw body access: Route Handlers buffer the body by default
//
// Template note: this route assumes NO tool use. Forks enabling tool calls MUST add an
// explicit per-tool allowlist (name + description validation) before passing tools to
// streamText. Without an allowlist, a compromised or malicious client could name a tool
// to shadow a system-level capability. See agent-os/standards/global/ai-loop-safety-patterns.md.

import { createClient } from "@/lib/supabase/server";
import { logError, logIntegration } from "@/lib/logging";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { streamText } from "ai";

const SOURCE = "api/ai/chat";

// OpenRouter as AI gateway (project default: provider-agnostic, multi-model fallback).
// Alternative: Vercel AI Gateway via gateway() from @vercel/ai-sdk-gateway. Set OPENROUTER_API_KEY in .env.
// Lazy-construct so a missing key surfaces as a clean 503 instead of crashing the module.
const MODEL_ID = "anthropic/claude-sonnet-4";
let cachedClient: ReturnType<typeof createOpenRouter> | null = null;
function getModel() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;
  if (!cachedClient) cachedClient = createOpenRouter({ apiKey });
  return cachedClient(MODEL_ID);
}

/** 20 completions / 60 s per user. AI is the highest-cost endpoint; protect the bill. */
const CHAT_RATE_LIMIT = { maxRequests: 20, windowSeconds: 60 };

/** 60 calls / 60 s per IP, applied BEFORE auth. Stops auth-flood attacks
 *  (random JWTs hammering supabase.auth.getUser) from inflating the auth bill
 *  even when no user_id is consumable for the per-user limit. */
const PRE_AUTH_RATE_LIMIT = { maxRequests: 60, windowSeconds: 60 };

function getClientIp(req: Request): string {
  // Vercel forwards real IP in x-forwarded-for; first hop is the client.
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

/** 64 KB body cap: covers any realistic conversation history. Measured in real UTF-8 bytes
 *  (not string.length, which counts UTF-16 code units; emoji = 2 units = 4 bytes). */
const MAX_BODY_BYTES = 64_000;
const TEXT_ENCODER = new TextEncoder();

/** Cap conversation length: blocks JWT-holders from sustained max-rate calls
 *  with progressively longer contexts (token-cost amplification). */
const MAX_MESSAGES = 50;

/**
 * Per-message character cap: bounds the prompt-injection surface area of a
 * single message. A 64 KB body cap alone still permits one message to carry
 * 63 KB of adversarial content while the remaining messages are 1 byte each.
 * 8 000 chars covers any realistic user turn (typical GPT-4 user turn is
 * ~200-500 chars; 8 000 is 16-40x headroom). Forks with document-ingestion
 * use cases should raise this value and add content-type validation.
 */
const MAX_MESSAGE_CHARS = 8_000;

export async function POST(req: Request) {
  // 1. Pre-auth IP rate limit: bounds the cost of auth-flood attacks (random
  //    JWTs that 401 still cost a Supabase getUser round-trip).
  const ip = getClientIp(req);
  const preAuthRl = checkRateLimit(`chat-ip:${ip}`, PRE_AUTH_RATE_LIMIT);
  if (!preAuthRl.allowed) {
    return new Response(JSON.stringify({ error: "Too many requests" }), {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(Math.ceil((preAuthRl.resetAt - Date.now()) / 1000)),
      },
    });
  }

  // 2. Authenticate: accept session cookie (web) or Authorization header (mobile/API).
  //    Bearer path validates the JWT against Supabase Auth (network round-trip required
  //    because the cookie/refresh contract isn't in scope). Cookie path uses getUser()
  //    so banned/disabled users are rejected (getClaims() trusts the JWT for ~1h).
  const supabase = await createClient();
  const authHeader = req.headers.get("Authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length)
    : undefined;
  const {
    data: { user },
  } = await supabase.auth.getUser(bearerToken);
  const userId = user?.id ?? null;

  if (!userId) {
    await logError(SOURCE, "Unauthorized chat request", {
      has_auth_header: Boolean(authHeader),
    });
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 3. Per-user rate limit (keyed by user_id, not IP: users are stable, IPs share)
  const rlResult = checkRateLimit(`chat:${userId}`, CHAT_RATE_LIMIT);
  if (!rlResult.allowed) {
    return new Response(
      JSON.stringify({ error: "Too many requests. Please wait and try again." }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(Math.ceil((rlResult.resetAt - Date.now()) / 1000)),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(Math.ceil(rlResult.resetAt / 1000)),
        },
      },
    );
  }

  // 4. Body size cap (before JSON parse; defends against memory exhaustion)
  const rawBody = await req.text();
  if (TEXT_ENCODER.encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return new Response(JSON.stringify({ error: "Request payload too large" }), {
      status: 413,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 5. Parse request
  let messages: unknown;
  try {
    const parsed = JSON.parse(rawBody);
    messages = parsed?.messages;
  } catch (err) {
    await logError(SOURCE, "Invalid JSON body", {
      user_id: userId,
      error: err instanceof Error ? err.message : String(err),
    });
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!messages || !Array.isArray(messages)) {
    await logError(SOURCE, "messages array missing or invalid", {
      user_id: userId,
    });
    return new Response(JSON.stringify({ error: "messages array is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (messages.length > MAX_MESSAGES) {
    return new Response(
      JSON.stringify({ error: `messages cannot exceed ${MAX_MESSAGES} entries` }),
      { status: 413, headers: { "Content-Type": "application/json" } },
    );
  }

  // Per-message character cap: prevents a single oversized message from
  // saturating the prompt-injection surface even when total body is within limit.
  const oversizedIndex = messages.findIndex(
    (m) =>
      m !== null &&
      typeof m === "object" &&
      typeof (m as Record<string, unknown>).content === "string" &&
      ((m as Record<string, unknown>).content as string).length > MAX_MESSAGE_CHARS,
  );
  if (oversizedIndex !== -1) {
    await logError(SOURCE, "message exceeds per-message char limit", {
      user_id: userId,
      message_index: oversizedIndex,
      char_count: ((messages[oversizedIndex] as Record<string, unknown>).content as string).length,
    });
    return new Response(
      JSON.stringify({
        error: `Message at index ${oversizedIndex} exceeds the ${MAX_MESSAGE_CHARS}-character limit`,
      }),
      { status: 413, headers: { "Content-Type": "application/json" } },
    );
  }

  // 6. Optional: load context from DB via RPC
  // const { data: chatHistory } = await supabase.rpc('get_chat_history', {
  //   p_user_id: userId,
  //   p_limit: 20,
  // })

  // 7. Stream with Vercel AI SDK
  const model = getModel();
  if (!model) {
    await logError(SOURCE, "OPENROUTER_API_KEY missing", { user_id: userId });
    return new Response(JSON.stringify({ error: "AI service unavailable" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
  // S3-EC03 / S3-C02 / S3-P01: abortSignal stops OpenRouter generation when the
  // client disconnects (closed tab, navigation). Without it, billed tokens
  // continue accruing until the model finishes naturally and the server
  // generator stays open holding CPU budget.
  // S3-C03: onFinish writes usage to integration_logs (the `integration_logs`
  // table is the SSoT for third-party API calls; ADR-0022). Forks inherit
  // per-user AI spend visibility from day one.
  const startedAt = Date.now();
  const result = streamText({
    model,
    system: "You are a helpful assistant.",
    messages,
    abortSignal: req.signal,
    onFinish: ({ usage, finishReason }) => {
      // IntegrationLogPayload requires string fields. JSON-stringify so audit
      // table preserves all keys searchable via jsonb path queries
      // (`responseSummary->>'total_tokens'`). Hotfix for slice-3 regression.
      logIntegration({
        service: "openrouter",
        direction: "outbound",
        statusCode: finishReason === "error" ? 500 : 200,
        requestSummary: JSON.stringify({
          model: MODEL_ID,
          user_id: userId,
          message_count: messages.length,
        }),
        responseSummary: JSON.stringify({
          finish_reason: finishReason,
          input_tokens: usage?.inputTokens ?? null,
          output_tokens: usage?.outputTokens ?? null,
          total_tokens: usage?.totalTokens ?? null,
        }),
        durationMs: Date.now() - startedAt,
      }).catch(() => {});
    },
  });

  // 9. Return the stream (AI SDK v6)
  // Chat UIs (useChat hook): toUIMessageStreamResponse()
  // Text-only clients or custom parsers: toTextStreamResponse()
  return result.toUIMessageStreamResponse();
}
