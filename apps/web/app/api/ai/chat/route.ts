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
import { logError } from "@/lib/logging";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { streamText } from "ai";

const SOURCE = "api/ai/chat";

// OpenRouter as AI gateway (project default: provider-agnostic, multi-model fallback)
// Alternative: Vercel AI Gateway via gateway() from @vercel/ai-sdk-gateway
// Set OPENROUTER_API_KEY in .env
const openrouter = createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY! });
const model = openrouter("anthropic/claude-sonnet-4");

export async function POST(req: Request) {
  // 1. Authenticate: accept session cookie (web) or Authorization header (mobile/API)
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

  // 2. Parse request
  let messages: unknown;
  try {
    const parsed = await req.json();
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

  // 3. Optional: load context from DB via RPC
  // const { data: chatHistory } = await supabase.rpc('get_chat_history', {
  //   p_user_id: userId,
  //   p_limit: 20,
  // })

  // 4. Stream with Vercel AI SDK
  const result = streamText({
    model,
    system: "You are a helpful assistant.",
    messages,
    onFinish: async ({ usage, finishReason }) => {
      // 5. Log AI usage (non-blocking, never breaks the stream)
      try {
        // logAIUsage is the project wrapper around ai_usage_logs RPC
        // Replace with your actual logging utility
        const { logAIUsage } = await import("@/lib/logging/ai-usage");
        await logAIUsage(supabase, {
          featureName: "chat",
          userId,
          model: "anthropic/claude-sonnet-4",
          promptTokens: usage.promptTokens,
          completionTokens: usage.completionTokens,
          totalTokens: usage.totalTokens,
          finishReason,
        });
      } catch {
        // Non-blocking: a logging failure must never break the AI response
      }

      // Optional: persist messages to DB
      // await supabase.rpc('save_message', {
      //   p_user_id: userId,
      //   p_role: 'assistant',
      //   p_content: text,
      // })
    },
  });

  // 6. Return the stream (AI SDK v6)
  // Chat UIs (useChat hook): toUIMessageStreamResponse()
  // Text-only clients or custom parsers: toTextStreamResponse()
  return result.toUIMessageStreamResponse();
}
