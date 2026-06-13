---
description: "Backend layer hierarchy (RPC > Edge Function > Route Handler > Server Action). NEVER put webhooks in apps/web/app/api/ if mobile exists."
paths: ["apps/**", "supabase/**"]
---

# Backend Layer Selection

Enforced hierarchy: **RPC > Edge Function > Route Handler > Server Action**. Full matrix, decision tree, code patterns: the `project-standards` skill (`backend-layers`). ADR: `docs/decisions/0062-backend-layer-selection.md`.

## NEVER (inviolable)

- **NEVER** put webhooks in `apps/web/app/api/` if mobile exists. Vercel rollback kills billing callbacks.
- **NEVER** put SQL-pure logic in Route Handlers or Server Actions. Bypasses RLS enforcement.
- **NEVER** use Server Actions unless >=95% certainty of web-only for 2 years.
