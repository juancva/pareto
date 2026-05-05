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

import { createClient } from "@/lib/supabase/server";
import { logError, logAIUsage } from "@/lib/logging";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { streamText } from "ai";

const SOURCE = "api/ai/chat";

// OpenRouter as AI gateway (project default: provider-agnostic, multi-model fallback)
// Alternative: Vercel AI Gateway via gateway() from @vercel/ai-sdk-gateway
// Set OPENROUTER_API_KEY in .env
const openrouter = createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY! });
const model = openrouter("anthropic/claude-sonnet-4");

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

/** 64 KB body cap: covers any realistic conversation history. */
const MAX_BODY_BYTES = 64_000;

/** Cap conversation length: blocks JWT-holders from sustained max-rate calls
 *  with progressively longer contexts (token-cost amplification). */
const MAX_MESSAGES = 50;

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

  // 2. Authenticate: accept session cookie (web) or Authorization header (mobile/API)
  const supabase = await createClient();
  const authHeader = req.headers.get("Authorization");

  let userId: string | null = null;

  if (authHeader?.startsWith("Bearer ")) {
    // Mobile / external API call with JWT
    const {
      data: { user },
    } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    userId = user?.id ?? null;
  } else {
    // Web: session from cookie (set by proxy.ts)
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  }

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
  if (rawBody.length > MAX_BODY_BYTES) {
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

  // 6. Optional: load context from DB via RPC
  // const { data: chatHistory } = await supabase.rpc('get_chat_history', {
  //   p_user_id: userId,
  //   p_limit: 20,
  // })

  // 7. Stream with Vercel AI SDK
  const result = streamText({
    model,
    system: "You are a helpful assistant.",
    messages,
    onFinish: async ({ usage, finishReason }) => {
      // 8. Log AI usage (non-blocking, never breaks the stream)
      void logAIUsage({
        featureName: "chat",
        userId,
        model: "anthropic/claude-sonnet-4",
        promptTokens: usage.inputTokens,
        completionTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
        finishReason,
      });

      // Optional: persist messages to DB
      // await supabase.rpc('save_message', {
      //   p_user_id: userId,
      //   p_role: 'assistant',
      //   p_content: text,
      // })
    },
  });

  // 9. Return the stream (AI SDK v6)
  // Chat UIs (useChat hook): toUIMessageStreamResponse()
  // Text-only clients or custom parsers: toTextStreamResponse()
  return result.toUIMessageStreamResponse();
}
