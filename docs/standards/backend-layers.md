# Backend layer selection

Stack expression of the universal principle "writes go through a validated server boundary." The layer you pick determines RLS enforcement, rollback safety, and which clients can call it. Choose the **simplest layer that covers the need**; escalate only with a concrete reason.

Why this order: ADR-0062.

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

## Mutation routing and audit

The matrix above picks the layer. This table says who writes the audit row.

| What changes                                                                      | Who writes the row                                                                                                                                                   | If the server fails in between                                   |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| A role or an account status                                                       | The RPC itself, in the same transaction (ADR-0139): `update_user_app_role`, `update_member_role`, `remove_organization_member`, `deactivate_user`, `reactivate_user` | Nothing is lost: the change and its row succeed or fail together |
| Another user's name or photo, changed by an admin                                 | Also the RPC (`admin_update_user_profile`), because the browser calls it directly and no server code runs after it                                                   | Same                                                             |
| An app setting or a notification flag                                             | Also the RPC (`upsert_app_setting`, `update_notification_flag`), for the same reason                                                                                 | Same                                                             |
| Anything else that goes through a Server Action or a Route Handler                | The server code, with `logAudit()` after the change succeeds. It can add what only the server knows, such as the IP address                                          | The change stays and the row is lost. Accepted                   |
| The user's own profile or organization name, through an RPC called by the browser | Nobody. `update_my_profile` and `update_organization_name` are not audited                                                                                           | A fork that needs full coverage (SOC 2, HIPAA) must add it       |

**Rules:**

1. Only the web app will ever make the change? A Server Action is possible, if it passes the 2-year test. Otherwise call an RPC, or an Edge Function when SQL cannot express it.
2. A new RPC that changes a role, an account status or an app setting inserts its own audit row. Do the same for money.
3. Inside an RPC, insert into `public.audit_logs` directly. `log_audit_event` accepts only internal roles, so it rejects a call that started with a signed-in user.
4. Write the row in one place: an RPC that inserts it has no `logAudit()` after it.

---

## Mutation anti-patterns

```ts
// BAD: mutation another client will call, written as Server Action "because the previous one was"
// The previous one was web-only. This one will be called from outside the web app in 6 weeks.

// BAD: RPC that changes a role, an account status or money and does not insert its audit row
// The browser can call it directly, so a logAudit() elsewhere can be skipped. Insert the row in the RPC.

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
    await logError("webhook", "Async processing deferred", { purchaseId });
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

A Server Action is a public endpoint: anyone can call it. Its first line is a guard from `apps/web/lib/auth/action-guards.ts`, before reading the input. RLS and the RPC still decide on the data. Wrap it with `withAction` (`apps/web/lib/actions/with-action.ts`) as the existing ones do. An error that a signed-out visitor can cause at will goes through `logVisitorError` (`apps/web/lib/logging/log-visitor-error.ts`), which limits it per address. No action writes an audit row from what a browser reports. Triggers on `auth.sessions` and `auth.users` record sign-ups, sign-ins, password changes and email changes, requested and done, so a browser can neither skip nor invent one. Asking again for the address that is already pending writes no second row. A `signup` row is written once, when the email becomes confirmed, so an accepted invitation and an account that an admin creates confirmed have one too. A `login` row means a new session, not always a visit: entering the current password again to change an email or a password also creates one. An action for signed-out visitors has no session to guard: its proof is the one-time token, as in `apps/web/lib/auth/confirm-action.ts`.

`checkShownTerms` (`apps/web/lib/auth/check-shown-terms.ts`) has no guard and no token: it only says if the versions it receives are the published ones, which anyone can read, and writes nothing.

---

## Edge Function CORS (shared module, origin allowlist)

One CORS module for every Edge Function. Never wildcard `*`; allowlist origins only.

- Import `corsHeaders(origin)` from `supabase/functions/_shared/cors.ts`; never re-declare headers per function.
- It echoes the request origin only on an exact match with `ALLOWED_ORIGINS`; otherwise it sends no `Access-Control-Allow-Origin`. No suffix or wildcard matches.
- It throws at startup when `ALLOWED_ORIGINS` is empty and `ENV` is not `development`, so a misconfigured deploy fails closed.

---

## Code that exists twice, for Node and Deno

Edge Functions run on Deno and cannot import from `apps/web`, so some utilities have two versions. Both keep the same signature, return shape and security properties; the inside may differ. A change to one lands in the other in the same branch: the Node rate limiter was once hardened and the Deno one was forgotten.

- `apps/web/lib/security/rate-limit.ts` and `supabase/functions/_shared/rate-limit.ts`. The count lives in one instance and resets when it restarts: for a paid call or a guessable code, count in Postgres.
- the storage constants, which a test in `packages/storage` compares

Do not create a second version of something only one runtime uses.

The address of the caller is the opposite case, because each host writes its own header: `getClientIp()` trusts only `x-forwarded-for`, which Vercel overwrites, and `rateLimitKeyFromRequest()` trusts only `cf-connecting-ip`, which Cloudflare writes in front of Supabase. A caller can invent any other one. On another host, change the header first. The local stack has no Cloudflare in front, so a local call to `resend-webhook` answers 400 unless you send a `cf-connecting-ip` header yourself.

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
