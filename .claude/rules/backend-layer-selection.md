---
description: "Backend layer hierarchy (RPC > Edge Function > Route Handler > Server Action). NEVER put webhooks in apps/web/app/api/."
paths: ["apps/**", "supabase/**"]
---

# Backend Layer Selection

Enforced hierarchy: **RPC > Edge Function > Route Handler > Server Action**. Full matrix, decision tree, code patterns: the `PROJECT_STANDARDS.md` (`backend-layers`). ADR: `docs/decisions/0062-backend-layer-selection.md`.

## NEVER (inviolable)

- **NEVER** put webhooks in `apps/web/app/api/`. A Vercel rollback kills billing callbacks.
- **NEVER** put SQL-pure logic in Route Handlers or Server Actions. Bypasses RLS enforcement.
- **NEVER** use Server Actions unless >=95% certain that only the web app will call the logic for 2 years.
