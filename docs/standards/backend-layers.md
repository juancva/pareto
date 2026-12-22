# Backend layer selection

Stack expression of the universal principle "writes go through a validated server boundary." The layer you pick determines RLS enforcement, rollback safety, and which clients can call it. Choose the **simplest layer that covers the need**; escalate only with a concrete reason.

ADR: `docs/adr/0062-backend-layer-selection.md`

---

## Hierarchy

```
RPC  >  Edge Function  >  Route Handler  >  Server Action
```

Each level is a superset of cost and complexity. Never skip left without a reason.

---

## Decision matrix

| Case                                          | Layer                                          | Why                                                                      |
| --------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------ |
| CRUD / logic expressible in SQL               | **RPC**                                        | RLS enforced; zero backend code; no cold start; callable from any client |
| Business logic, not SQL-pure                  | **Edge Function**                              | Single source; decoupled from Vercel deploy; survives rollbacks          |
| Webhooks (Stripe, Resend, RevenueCat, Twilio) | **Edge Function** ✅                           | Stable URL; raw body; rollback-safe (billing critical)                   |
| Cron / scheduled jobs                         | **pg_cron or Edge Function**                   | Single location; logs in Supabase                                        |
| AI streaming, tool calls, agents              | **Route Handler** + Vercel AI SDK + AI Gateway | Node ecosystem; streaming; multi-provider fallback; best observability   |
| Heavy Node-only SDK (Puppeteer, Sharp)        | **Route Handler** (Fluid Compute)              | Node 24 LTS; 300s timeout; full npm                                      |
| Public endpoints (health, OG, sitemap)        | **Route Handler**                              | Edge cache, ISR                                                          |
| Form only the web app will ever call          | **Server Action**                              | Only if it passes the 2-year test                                        |

**Mental model:** SQL-expressible → RPC. Business logic outside SQL → Edge Function. AI streaming or heavy SDK → Route Handler. Only the web app calls it for 2 years → Server Action.

---

## ❌ Inviolable NEVER rules

```ts
// NEVER: webhook inside apps/web/app/api/
// A Vercel rollback kills billing callbacks.
// Recovery: 30 seconds (Edge Function) vs. lost payments (Route Handler).
// ✅ Correct: supabase/functions/<provider>-webhook/index.ts (exemplar: resend-webhook)

// NEVER: SQL-pure logic in a Route Handler or Server Action
export async function GET() {
  const { data } = await supabase.from("orders").select("*").eq("user_id", userId);
  // ❌ RLS is bypassed as the enforcement layer; re-duplicates validation logic.
}
// ✅ Correct: supabase.rpc('get_user_orders', { p_user_id: userId })

// NEVER: Server Action without the 2-year test
// Server Actions are RSC-bound and cookie-based; no client outside the web app can call them.
// If another client ever needs this flow, you will rewrite it as an Edge Function.
```

---

## The 2-year test for Server Actions

Only use a Server Action if you can assert with >=95% certainty the **web app will still be the only caller** in 2 years. If uncertain: Edge Function or RPC.

---

## Mutation routing (web-only vs. any client)

The matrix above answers "which layer." This table answers "which layer + which audit posture" for mutations.

| Mutation reach                | Audit need                                 | Layer             | Location                             | Audit mechanism                                                           |
| ----------------------------- | ------------------------------------------ | ----------------- | ------------------------------------ | ------------------------------------------------------------------------- |
| Web-only (passes 2-year test) | Strict (compliance, fintech, role changes) | **Server Action** | `apps/web/lib/actions/**`            | `logAudit()` after `rpc()`, not atomic (ADR-0077)                         |
| Any client, SQL-pure          | Strict                                     | **Edge Function** | `supabase/functions/{name}/index.ts` | `logAudit` RPC inside function, atomic                                    |
| Any client, SQL-pure          | Best-effort                                | **RPC from hook** | `packages/hooks/src/`, ADR-0088      | Fire-and-forget thin SA in `onSuccess`; document tradeoff in hook comment |
| Any client, not SQL-pure      | Best-effort                                | **Edge Function** | same                                 | same                                                                      |
| Any client                    | None (intentional)                         | **RPC from hook** | `packages/hooks/src/`                | Accepted gap, stated in ADR-0077                                          |

**Decision rule (apply in order):**

1. Will a client other than the web app ever call it? No: Server Action is on the table (subject to 2-year test).
2. SQL-pure? Yes: call an RPC; audit posture is the only variable.
3. Compliance/fintech/admin-role requires audit? Yes: audit must be **atomic** (Server Action or Edge Function); fire-and-forget is not strict.
4. Best-effort audit acceptable? Yes: RPC from hook + fire-and-forget SA in `onSuccess`. Comment the tradeoff.
5. Intentional audit gap? Record as a `deferred` ADR with revisit triggers. Silent gaps are the failure mode this section prevents.

---

## Mutation anti-patterns

```ts
// BAD: mutation another client will call, written as Server Action "because the previous one was"
// The previous one was web-only. This one will be called from outside the web app in 6 weeks.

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
  await updatePurchase(event); // critical
  await sendBuyerEmail(event); // 2-3s, provider already retrying
  await sendSellerEmails(event); // 2-3s per seller
  return new Response("ok", { status: 200 });
});

// GOOD: respond after critical path, delegate non-critical
Deno.serve(async (req) => {
  const event = await verifySignature(req);
  await updatePurchase(event); // critical, ~200ms

  const response = new Response(JSON.stringify({ received: true }), { status: 200 });

  // Non-critical: separate async invocation
  try {
    await supabase.functions.invoke("process-async", {
      body: { purchaseId: event.metadata.purchase_id },
    });
  } catch {
    await logWarn("webhook", "Async processing deferred", { purchaseId });
  }

  return response;
});
```

| Phase 1 (before 200)           | Phase 2 (async, separate function) |
| ------------------------------ | ---------------------------------- |
| Signature verification         | Fee / commission capture           |
| Event deduplication            | Cart / session cleanup             |
| Amount / currency verification | Email notifications                |
| Status update (DB write)       | Analytics, audit enrichment        |
| Access grant / revoke          | ,                                  |

Cold-start mitigation: declare Stripe and Supabase clients at **module scope** (singleton), not inside `Deno.serve`. Lazy-init optional SDKs (Sentry, analytics) on first use.

---

## Modularity in the stack (RPC-first)

This is the stack expression of the "deep modules" and "RPC-first" pillars in `~/.agents/skills/standards/reference/architecture-fundamentals.md`:

- Dependencies point inward: UI depends on hooks; hooks depend on RPC/Edge; never the reverse.
- SQL-pure logic belongs in Postgres (RPC), not scattered across Route Handlers or Server Actions.
- This keeps each layer's interface narrow while the implementation stays rich.

---

## Code patterns

A Server Action checks the session with `getUser()` before it calls the RPC, and returns a typed error without one. RLS still decides; the check only gives a clear message.

```ts
// RPC: default for SQL-pure reads and writes
const { data } = await supabase.rpc("get_user_orders", { p_user_id: userId });

// Edge Function: business logic that does not fit in SQL
const { data } = await supabase.functions.invoke("process-order", { body: { orderId } });

// Route Handler: AI streaming with Vercel AI SDK + Gateway
export async function POST(req: Request) {
  const { messages } = await req.json();
  const result = streamText({ model: gateway("anthropic/claude-sonnet-4"), messages });
  return result.toDataStreamResponse();
}

// Server Action: web-only form (passed 2-year test)
("use server");
export async function updateAdminSetting(formData: FormData) {
  const supabase = await createClient();
  await supabase.rpc("update_admin_setting", { p_key: formData.get("key") });
}
```

A Server Action is a public endpoint: anyone can call it. Its first line is a guard from `apps/web/lib/auth/action-guards.ts`, before reading the input. RLS and the RPC still decide on the data. Wrap it with `withAction` (`apps/web/lib/actions/with-action.ts`) as the existing ones do.

---

## Edge Function CORS (shared module, origin allowlist)

One CORS module for every Edge Function. Never wildcard `*`; allowlist origins only.

- Import `corsHeaders(origin)` from `supabase/functions/_shared/cors.ts`; never re-declare headers per function.
- It echoes the request origin only on an exact match with `ALLOWED_ORIGINS`; otherwise it sends no `Access-Control-Allow-Origin`. No suffix or wildcard matches.
- It throws at startup when `ALLOWED_ORIGINS` is empty and `ENV` is not `development`, so a misconfigured deploy fails closed.

---

## Non-Supabase stacks

Replace "Edge Function" with: **Cloudflare Worker (Hono)** (closest analog), **Railway / Fly.io** (long-running / heavy SDK), or **split Vercel deployment** (isolated webhook surface). The webhook isolation rule is unchanged: never in the same deploy as your frontend.

---

## Cross-links

- RPC body / RLS policy patterns / response-envelope: `supabase-rpc-rls.md`
- DB function-security (SECURITY DEFINER, search_path): `database.md`
- Stripe signature / replay / amount validation: `integrations.md`
- Webhook dedup table and 4-step process: see the Webhooks section above
- Session proxy pattern: `supabase-rpc-rls.md`
