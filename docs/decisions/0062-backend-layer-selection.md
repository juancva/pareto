ID: ADR-0062
TITLE: Backend Layer Selection Hierarchy (RPC > Edge Function > Route Handler > Server Action)
AI_CONTEXT: Load when choosing where to implement backend logic in Blueprint or any fork (SQL RPC, Supabase Edge Function, Next.js Route Handler, or Server Action). Also load when reviewing webhook placement, AI streaming endpoints, or cross-platform (web+mobile) feature design.
DEPENDENCIES:
  - ../../agent-os/standards/global/backend-layer-selection.md
  - ../../agent-os/standards/supabase/rpc-first.md
  - ../../agent-os/standards/frontend/mobile-auth-flow.md
---

# 0062. Backend Layer Selection Hierarchy

**Date:** 2026-04-09
**Status:** accepted

## Context and Problem Statement

Blueprint is a forkable boilerplate with four viable backend layers: Supabase RPC, Supabase Edge Functions, Next.js Route Handlers, and Next.js Server Actions. The existing CLAUDE.md said "RPC-first" without a decision matrix for when to escalate. Because Blueprint is cross-platform (Next.js web + Expo mobile) and every fork inherits ambiguity, a bad default propagates. Ambiguity caused real risks:

- Server Actions chosen for forms that later need mobile (throwaway work).
- Stripe webhooks placed in `apps/web/app/api/` so a Vercel rollback can break billing.
- Pure SQL lifted into Route Handlers, losing RLS as the enforcement layer.
- AI streaming placed in Edge Functions, losing the Vercel AI SDK + Gateway ecosystem.

A template needs one canonical decision matrix, not four independent opinions.

## Considered Options

- **Keep "RPC-first" as-is** (rejected): not a matrix, does not cover webhooks, AI streaming, or cross-platform reuse.
- **Single layer rule ("everything in Edge Functions" or "everything in Next.js")** (rejected): each monoculture loses the strengths of the other layers. All-Edge loses AI SDK + Gateway + Node ecosystem. All-Next.js couples mobile to the web deploy and breaks webhooks on rollback.
- **Hybrid proxy ("Next.js routes that call Edge Functions")** (rejected as default): doubles network hops, doubles cold starts, doubles billing, doubles failure surface. Only valid when the Next.js layer does real transformation (aggregation, cache, rate-limit), not as a blind proxy.
- **Explicit hierarchy with a decision matrix** (chosen): RPC > Edge Function > Route Handler > Server Action, with a per-case matrix and a "2-year test" gate for Server Action usage.

## Decision Outcome

**Chosen:** Adopt the hierarchy **RPC > Edge Function > Route Handler > Server Action** as the Blueprint template default. Phrase the mental model as "**use the simplest layer that meets the requirements**" (not "RPC first for tradition"). Apply the following matrix:

| Case | Default layer | Why |
|---|---|---|
| CRUD or logic that fits in SQL | **RPC** | RLS enforcement, zero backend code, universal web+mobile, no cold start, cheapest at scale |
| Business logic needed by web AND mobile, doesn't fit in SQL | **Edge Function** | Single source, shared JWT, decoupled from Vercel deploy, survives rollbacks |
| Webhooks from third parties (Stripe, Resend, RevenueCat, Twilio) | **Edge Function** | Stable URL, raw body, rollback-safe (critical for billing) |
| Cron / scheduled jobs | **pg_cron or Edge Function** | One location, logs in Supabase |
| AI streaming, tool calls, agents | **Route Handler** + Vercel AI SDK + AI Gateway | Node ecosystem, native streaming, multi-provider fallback, superior observability |
| Heavy Node-only SDK (Puppeteer, Sharp, etc.) | **Route Handler** (Fluid Compute) | Node 24 LTS, 300s timeout, full npm ecosystem |
| Public endpoints (health, OG image, sitemaps) | **Route Handler** | Edge cache, ISR |
| Web-only form with no plan for mobile | **Server Action** | Max DX, but only if it passes the 2-year test (95% certainty it stays web-only) |
| Mobile-only proxy to external API | **Expo Router API Route** | Rare edge case, only when Edge Function does not apply |

**Mental model:** "If it fits in SQL, it's an RPC. If it needs Node or TypeScript code and both web and mobile consume it, it's an Edge Function. If it's AI streaming or a heavy Node SDK, it's a Route Handler. Server Actions only for flows you can swear will never be mobile."

**2-year test for Server Actions:** You may only choose Server Action if you can swear with ≥95% certainty the feature will still be web-only in 2 years. If uncertain, use Edge Function or RPC.

**Anti-patterns (explicit rejections):**

1. Server Action that later needs mobile → start as Edge Function or RPC.
2. Stripe or other payment webhook in `apps/web/app/api/` when the project has `apps/mobile/` → a Vercel rollback breaks billing.
3. Business logic in Route Handler or Server Action when it could be an RPC → loses RLS as the enforcement layer.
4. Edge Function for something that is 100% SQL → unnecessary overhead.
5. Hybrid proxy (Next.js Route Handler that blindly calls an Edge Function) → double hop, double billing, double failure.

**For non-Supabase forks** (Postgres pelado, Neon, Railway, RDS): the two-layer equivalent is **SQL function → backend service**. Replace "Edge Function" with Cloudflare Worker (Hono), Railway/Fly.io service, or a split Vercel deployment. Webhook rule still holds: never in Next.js if you can isolate it.

### Consequences

**Positive:**

- Template ships with one canonical matrix. Forks inherit the decision, not ambiguity.
- Webhooks, AI streaming, and cross-platform logic each have a clear home with documented trade-offs.
- Server Actions stay available for the cases they're best at (web-only admin tools) without becoming a trap.
- RPC-first convention is reframed as "simplest-layer-first", removing the tradition bias while preserving the technical default.
- Cost at scale is documented: RPC is cheapest, Route Handler streaming is the most expensive tier.

**Negative / trade-offs:**

- Mobile chatbot with AI streaming still couples to the Vercel deploy (Route Handler). This is accepted because the AI SDK + Gateway ecosystem justifies the coupling.
- Deno Edge Functions lose some npm packages (acceptable because Edge Functions handle simpler use cases).
- Developers must learn the matrix instead of a single rule.

**Neutral:**

- The standard documents a "Without Supabase" section so forks switching DB (Neon, Railway) still have a mental map.
- Rule `backend-layer-selection.md` (user-level) auto-enforces the three most common anti-patterns (Server Action in monorepo with mobile, webhook in Next.js, SQL logic in Route Handler).

## Scalability and Cost Notes

At medium/large scale (approximate, 1M req/day):

- **RPC**: essentially free extra (included in Supabase plan).
- **Edge Function**: ~$15-30/month.
- **Route Handler (Vercel Fluid Compute)**: ~$20-50/month; AI streaming can exceed $500/month due to long-lived streams.
- **Server Action**: same pricing as Route Handler.

Implication: moving CRUD to RPC saves real money at scale. Keeping Route Handlers exclusively for AI + heavy Node SDKs is correct both technically and financially.

## Rollback Survival (plain language)

Web lives in the Vercel building. Mobile (installed app) lives on the user's phone. Supabase (DB + Edge Functions) lives in a separate building. When you roll back a Vercel deploy and your webhook or business logic lived inside Vercel, mobile breaks too. When that logic lives in Supabase Edge Functions, Vercel's rollback does not touch it and mobile keeps working. For billing webhooks this difference is the line between "30-second recovery" and "lost payments".

## Related

- Standard: `agent-os/standards/global/backend-layer-selection.md` (matrix, anti-patterns, code snippets, non-Supabase variant, scalability/cost section)
- Rule: `~/.claude/rules/backend-layer-selection.md` (auto-enforcement triggers)
- Related standards: `supabase/rpc-first`, `supabase/session-proxy-pattern`, `frontend/mobile-auth-flow`, `integrations/observability-environment`
- Related ADRs: 0051 (monorepo), 0052 (universal code sharing), 0061 (env split web/mobile)
