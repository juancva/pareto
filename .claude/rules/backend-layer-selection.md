---
description: "Backend layer hierarchy (RPC > Edge Function > Route Handler > Server Action). NEVER put webhooks in apps/web/app/api/ if mobile exists."
paths: ["apps/**", "supabase/**"]
standards:
  - global/backend-layer-selection
  - supabase/rpc-first
---

# Backend Layer Selection

Hierarchy: **RPC > Edge Function > Route Handler > Server Action**. Use the simplest layer that meets the requirements. Full matrix, code patterns, anti-patterns, cost table: `agent-os/standards/global/backend-layer-selection.md`. ADR: `docs/decisions/0062-backend-layer-selection.md`.

## Quick reference

| Case | Layer |
|---|---|
| SQL-expressible CRUD/logic | RPC |
| Cross-platform business logic (web + mobile) | Edge Function |
| Webhooks (Stripe, Resend, RevenueCat, Twilio) | Edge Function (rollback-safe) |
| AI streaming, tool calls, agents | Route Handler + Vercel AI SDK |
| Heavy Node SDK (Puppeteer, Sharp) | Route Handler (Fluid Compute) |
| Web-only form, zero mobile plan | Server Action (passes 2-year test) |

## NEVER (inviolable)

- **NEVER** put webhooks in `apps/web/app/api/` if mobile exists. Vercel rollback kills billing callbacks.
- **NEVER** put SQL-pure logic in Route Handlers or Server Actions. Bypasses RLS enforcement.
- **NEVER** use Server Actions unless >=95% certainty of web-only for 2 years.

## Flag pattern

When writing a new endpoint, state which layer you chose and why before writing code. If the layer choice is non-obvious (e.g., Route Handler over Edge Function), cite the case from the table above.
