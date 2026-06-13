---
paths:
  - "supabase/functions/**"
---

# Edge Function Standards

Enforced patterns: dual error coverage (external service + DB fallback), shared utilities from `supabase/functions/_shared/`, response-first webhook pattern. Full HOW: the `project-standards` skill (`backend-layers`, `integrations`).

**Response-First (inviolable):** return 200 to the webhook provider BEFORE non-critical work (emails, analytics, cleanup).
