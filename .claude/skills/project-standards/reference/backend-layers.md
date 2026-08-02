# Backend layer selection

Stack expression of the universal principle "writes go through a validated server boundary." The layer you pick determines RLS enforcement, rollback safety, and mobile reach. Choose the **simplest layer that covers the need**; escalate only with a concrete reason.

ADR: `docs/decisions/0062-backend-layer-selection.md`

---

## Hierarchy

```
RPC  >  Edge Function  >  Route Handler  >  Server Action
```

Each level is a superset of cost and complexity. Never skip left without a reason.

---

## Decision matrix

| Case | Layer | Why |
|---|---|---|
| CRUD / logic expressible in SQL | **RPC** | RLS enforced; zero backend code; no cold start; universal web+mobile |
| Business logic for web AND mobile, not SQL-pure | **Edge Function** | Single source; decoupled from Vercel deploy; survives rollbacks |
| Webhooks (Stripe, Resend, RevenueCat, Twilio) | **Edge Function** ✅ | Stable URL; raw body; rollback-safe (billing critical) |
| Cron / scheduled jobs | **pg_cron or Edge Function** | Single location; logs in Supabase |
| AI streaming, tool calls, agents | **Route Handler** + Vercel AI SDK + AI Gateway | Node ecosystem; streaming; multi-provider fallback; best observability |
| Heavy Node-only SDK (Puppeteer, Sharp) | **Route Handler** (Fluid Compute) | Node 24 LTS; 300s timeout; full npm |
| Public endpoints (health, OG, sitemap) | **Route Handler** | Edge cache, ISR |
| Web-only form, zero mobile plan | **Server Action** | Only if it passes the 2-year test |
| Mobile-only external API proxy | **Expo Router API Route** | Rare; use only when Edge Function does not apply |

**Mental model:** SQL-expressible → RPC. Code shared by web AND mobile → Edge Function. AI streaming or heavy SDK → Route Handler. 100% web-only for 2 years → Server Action.

---

## ❌ Inviolable NEVER rules

```ts
// NEVER: webhook inside apps/web/app/api/ when mobile exists
// A Vercel rollback kills billing callbacks for mobile users on the old deploy.
// Recovery: 30 seconds (Edge Function) vs. lost payments (Route Handler).
// ✅ Correct: supabase/functions/stripe-webhook/index.ts

// NEVER: SQL-pure logic in a Route Handler or Server Action
export async function GET() {
  const { data } = await supabase.from('orders').select('*').eq('user_id', userId)
  // ❌ RLS is bypassed as the enforcement layer; re-duplicates validation logic.
}
// ✅ Correct: supabase.rpc('get_user_orders', { p_user_id: userId })

// NEVER: Server Action without the 2-year test
// Server Actions are RSC-bound and cookie-based; Expo cannot call them.
// If this flow ever needs mobile, you will rewrite it as an Edge Function.
```

---

## The 2-year test for Server Actions

Only use a Server Action if you can assert with >=95% certainty the feature will still be **web-only** in 2 years. If uncertain: Edge Function or RPC.

---

## Mutation routing (web-only vs. cross-platform)

The matrix above answers "which layer." This table answers "which layer + which audit posture" for mutations.

| Mutation reach | Audit need | Layer | Location | Audit mechanism |
|---|---|---|---|---|
| Web-only (passes 2-year test) | Strict (compliance, fintech, role changes) | **Server Action** | `apps/web/lib/actions/**` | `logAudit()` post-`rpc()`, atomic, ADR-0077 |
| Cross-platform, SQL-pure | Strict | **Edge Function** | `supabase/functions/{name}/index.ts` | `logAudit` RPC inside function, atomic |
| Cross-platform, SQL-pure | Best-effort | **RPC from hook** | `packages/hooks/src/`, ADR-0081 | Fire-and-forget thin SA in `onSuccess`; document tradeoff in hook comment |
| Cross-platform, not SQL-pure | Best-effort | **Edge Function** | same | same |
| Cross-platform | None (intentional) | **RPC from hook** | `packages/hooks/src/` | Document gap as a deferred ADR (ADR-0082 pattern) |

**Decision rule (apply in order):**
1. Will it ever run from mobile? No: Server Action is on the table (subject to 2-year test).
2. SQL-pure? Yes: call an RPC; audit posture is the only variable.
3. Compliance/fintech/admin-role requires audit? Yes: audit must be **atomic** (Server Action or Edge Function); fire-and-forget is not strict.
4. Best-effort audit acceptable? Yes: RPC from hook + fire-and-forget SA in `onSuccess`. Comment the tradeoff.
5. Intentional audit gap? Record as a `deferred` ADR with revisit triggers. Silent gaps are the failure mode this section prevents.

---

## Mutation anti-patterns

```ts
// BAD: cross-platform mutation written as Server Action "because the previous one was"
// The previous one was web-only. This one will be called from mobile in 6 weeks.

// BAD: RPC hook in packages/hooks/ that mutates auth/role/money with no audit and no ADR
// This is the silent-gap pattern. Add fire-and-forget audit, promote to strict, or record the gap.

// BAD: Server Action that internally calls supabase.functions.invoke('mutation')
// Double hop, double cold start. If the logic belongs in Edge Function, call it directly.
```

---

## Response-first webhook pattern

Return 200 **before** non-critical work. Critical path must complete before the response; non-critical work delegates to a separate async function.

```ts
// BAD: process everything inline (6-10 seconds; provider retries)
Deno.serve(async (req) => {
  const event = await verifySignature(req);
  await updatePurchase(event);     // critical
  await sendBuyerEmail(event);    // 2-3s, provider already retrying
  await sendSellerEmails(event);  // 2-3s per seller
  return new Response('ok', { status: 200 });
});

// GOOD: respond after critical path, delegate non-critical
Deno.serve(async (req) => {
  const event = await verifySignature(req);
  await updatePurchase(event);        // critical, ~200ms

  const response = new Response(JSON.stringify({ received: true }), { status: 200 });

  // Non-critical: separate async invocation
  try {
    await supabase.functions.invoke('process-async', {
      body: { purchaseId: event.metadata.purchase_id }
    });
  } catch {
    await logWarn('webhook', 'Async processing deferred', { purchaseId });
  }

  return response;
});
```

| Phase 1 (before 200) | Phase 2 (async, separate function) |
|---|---|
| Signature verification | Fee / commission capture |
| Event deduplication | Cart / session cleanup |
| Amount / currency verification | Email notifications |
| Status update (DB write) | Analytics, audit enrichment |
| Access grant / revoke |, |

Cold-start mitigation: declare Stripe and Supabase clients at **module scope** (singleton), not inside `Deno.serve`. Lazy-init optional SDKs (Sentry, analytics) on first use.

---

## Modularity in the stack (RPC-first)

This is the stack expression of the "deep modules" and "RPC-first" pillars in `~/.agents/skills/standards/reference/architecture-fundamentals.md`:
- Dependencies point inward: UI depends on hooks; hooks depend on RPC/Edge; never the reverse.
- SQL-pure logic belongs in Postgres (RPC), not scattered across Route Handlers or Server Actions.
- This keeps each layer's interface narrow while the implementation stays rich.

---

## Code patterns

```ts
// RPC: default for SQL-pure reads and writes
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

---

## Edge Function CORS (shared module, origin allowlist)

One centralized CORS module imported by every Edge Function. Never wildcard `*`; allowlist origins only.

```ts
// supabase/functions/_shared/cors.ts
const ALLOWED_ORIGINS = Deno.env.get("ALLOWED_ORIGINS")?.split(",") || [];
if (!ALLOWED_ORIGINS.length && Deno.env.get("ENV") === "production") {
  throw new Error("ALLOWED_ORIGINS must be set in production"); // fail at startup, not per-request
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const isAllowed = origin && ALLOWED_ORIGINS.some((a) => origin === a || origin.endsWith(`.${a}`));
  return {
    "Access-Control-Allow-Origin": isAllowed ? origin : "", // echo the requesting origin when allowed
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  };
}
```

- Single shared module from `supabase/functions/_shared/`; never re-declare headers per function.
- Never `'*'` for `Access-Control-Allow-Origin`. Origin-echo pattern only.
- Fail at startup if `ALLOWED_ORIGINS` missing in production. Localhost origins only in development.
- Case-sensitive exact/suffix match, no regex wildcards.

---

## Non-Supabase stacks

Replace "Edge Function" with: **Cloudflare Worker (Hono)** (closest analog), **Railway / Fly.io** (long-running / heavy SDK), or **split Vercel deployment** (isolated webhook surface). The webhook isolation rule is unchanged: never in the same deploy as your frontend.

---

## Cross-links

- RPC body / RLS policy patterns / response-envelope: `reference/supabase-rpc-rls.md`
- DB function-security (SECURITY DEFINER, search_path): `reference/database.md`
- Stripe signature / replay / amount validation: `reference/integrations.md`
- Webhook dedup table and 4-step process: see the Webhooks section above
- Mobile cannot call Server Actions: `reference/mobile.md`
- Session proxy pattern: `reference/supabase-rpc-rls.md`
