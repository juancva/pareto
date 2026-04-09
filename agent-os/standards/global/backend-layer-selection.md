---
name: Backend Layer Selection
description: Hierarchy RPC > Edge Function > Route Handler > Server Action for cross-platform apps. Use the simplest layer that meets the requirements.
domain: global
tech: [supabase, nextjs, expo, postgres]
status: accepted
---

# Backend Layer Selection

Use the simplest backend layer that meets the requirements. Hierarchy: **RPC > Edge Function > Route Handler > Server Action**. Escalate only when the current layer cannot express the need.

> **Enforced by:** Product-Minded Staff Engineer

This replaces the older "RPC-first" phrasing. RPC wins for SQL-pure logic because of RLS enforcement, zero backend code, universal web+mobile reach, no cold start, and lowest cost at scale (not because of tradition).

## Decision Matrix

| Case | Layer | Why |
|---|---|---|
| CRUD / logic expressible in SQL | **RPC** | RLS enforcement, zero backend code, universal web+mobile, no cold start, cheapest |
| Business logic needed by web AND mobile, not SQL-expressible | **Edge Function** | Single source, shared JWT, decoupled from Vercel deploy, survives rollbacks |
| Webhooks (Stripe, Resend, RevenueCat, Twilio) | **Edge Function** | Stable URL, raw body, rollback-safe (critical for billing) |
| Cron / scheduled jobs | **pg_cron or Edge Function** | One location, logs in Supabase |
| AI streaming, tool calls, agents | **Route Handler** + Vercel AI SDK + AI Gateway | Node ecosystem, streaming, multi-provider fallback, superior observability |
| Heavy Node-only SDK (Puppeteer, Sharp) | **Route Handler** (Fluid Compute) | Node 24 LTS, 300s timeout, full npm |
| Public endpoints (health, OG image, sitemap) | **Route Handler** | Edge cache, ISR |
| Web-only form with no mobile plan | **Server Action** | Max DX, only if passes the 2-year test |
| Mobile-only proxy to external API | **Expo Router API Route** | Rare edge case; use only when Edge Function does not apply |

**Mental model:** If it fits in SQL, it's an RPC. If it's Node/TS code consumed by both web and mobile, it's an Edge Function. If it's AI streaming or a heavy Node SDK, it's a Route Handler. Server Actions only for flows you can swear will never be mobile.

## The 2-Year Test for Server Actions

Only use a Server Action if you can swear with ≥95% certainty the feature will still be web-only in 2 years. If uncertain: Edge Function or RPC. Server Actions are RSC-bound, cookie-based, and cannot be called from Expo. Choosing one for a flow that later needs mobile means throwaway work.

## Code Patterns

```ts
// RPC: default for SQL-pure reads/writes
const { data } = await supabase.rpc('get_user_orders', { p_user_id: userId })

// Edge Function: business logic shared by web + mobile
const { data } = await supabase.functions.invoke('process-order', { body: { orderId } })

// Route Handler: AI streaming with Vercel AI SDK + Gateway
export async function POST(req: Request) {
  const { messages } = await req.json()
  const result = streamText({ model: gateway('anthropic/claude-sonnet-4'), messages })
  return result.toDataStreamResponse()
}

// Server Action: web-only form (passed 2-year test)
'use server'
export async function updateAdminSetting(formData: FormData) {
  const supabase = await createClient()
  await supabase.rpc('update_admin_setting', { p_key: formData.get('key') })
}
```

## Anti-patterns

```ts
// BAD: Server Action for a flow that later needs mobile
// Mobile cannot call 'use server'. You will rewrite this as an Edge Function.

// BAD: Stripe webhook in apps/web/app/api/stripe/route.ts (monorepo with apps/mobile)
// A Vercel rollback breaks billing for mobile users still on the old deploy.

// BAD: SQL-pure logic in a Route Handler
export async function GET() {
  const { data } = await supabase.from('orders').select('*').eq('user_id', userId)
  // Lost RLS as enforcement, duplicates validation, pays Route Handler cost for nothing.
}

// BAD: Edge Function that is 100% SQL
// Just make it an RPC. The Edge Function adds a network hop and cost for no benefit.

// BAD: Hybrid proxy (Next.js Route Handler that blindly forwards to an Edge Function)
// Double hop, double cold start, double billing, double failure surface.
```

## Mobile Chatbot Pattern (AI + DB mix)

Mobile → Next.js Route Handler (`/api/chat`, JWT in Authorization header) → validates JWT → `supabase.rpc('get_chat_history')` → `streamText` with Vercel AI SDK → `supabase.rpc('save_message')` → `logAIUsage`. Coupling the mobile chatbot to the Vercel deploy is acceptable **only** because the AI SDK + Gateway ecosystem justifies it (streaming, multi-provider fallback, observability). Never apply this pattern to webhooks or non-AI business logic.

## Scalability and Cost (≈1M req/day)

| Layer | Approx cost/month | Notes |
|---|---|---|
| RPC | ~$0 extra | Included in Supabase plan |
| Edge Function | $15-30 | Deno runtime |
| Route Handler (Fluid Compute) | $20-50 | AI streaming can exceed $500 due to long-lived streams |
| Server Action | Same as Route Handler | Runs on Vercel Functions |

Moving CRUD to RPC saves real money at scale. Keep Route Handlers for what genuinely needs Node (AI + heavy SDKs).

## Without Supabase (Neon, Railway, RDS, Postgres pelado)

The two-layer equivalent is **SQL function → backend service**. Replace "Edge Function" with:

- **Cloudflare Worker (Hono)**: closest analog (stable URL, global, fast cold start)
- **Railway / Fly.io service**: when you need long-running processes or heavy Node SDKs
- **Split Vercel deployment**: separate Vercel project for webhooks, isolated from the web deploy

The webhook rule still holds: **never in Next.js if you can isolate it**. A webhook that lives in the same deploy as your frontend dies on rollback.

## Rollback Survival

Web lives in the "Vercel building". Mobile (installed app) lives on the user's phone. Supabase (DB + Edge Functions) lives in a "Supabase building". When you roll back a Vercel deploy and your webhook or business logic lived inside Vercel, mobile breaks too. When that logic lives in Supabase Edge Functions, Vercel's rollback does not touch it and mobile keeps working. For billing webhooks this is the line between "30-second recovery" and "lost payments".

## Rules

- Default to the simplest layer (RPC). Escalate only with a concrete reason.
- Webhooks go to Edge Functions when the project has any mobile surface (or plausibly will).
- SQL-pure logic is never allowed in Route Handlers or Server Actions (bypasses RLS as the enforcement layer).
- Server Actions require the 2-year test (≥95% web-only certainty).
- AI streaming belongs in Route Handlers (Vercel AI SDK + Gateway).
- Never build a blind Next.js → Edge Function proxy. If Next.js adds no transformation, call the Edge Function directly from the client.
- For non-Supabase stacks, substitute Cloudflare Worker / Railway / split Vercel for "Edge Function"; the webhook isolation rule is unchanged.
- See also: `supabase/rpc-first` for RPC access patterns
- See also: `frontend/mobile-auth-flow` for why mobile cannot use Server Actions
- See also: `supabase/session-proxy-pattern` for Next.js 16 proxy.ts session handling
- See also: `integrations/observability-environment` for logging across layers
- ADR: `docs/decisions/0062-backend-layer-selection.md`
