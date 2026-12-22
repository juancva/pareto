---
description: "RLS write-time hardening on migrations: INSERT/UPDATE policy parity (missing = privilege escalation) + FORCE ROW LEVEL SECURITY on sensitive tables (the table owner must also pass policies)."
paths:
  - "supabase/migrations/**"
---

# RLS Policy Hardening

Fires when a migration writes RLS (`CREATE POLICY`, `ALTER TABLE ... ENABLE/FORCE ROW LEVEL SECURITY`).
Full HOW: `PROJECT_STANDARDS.md` (`supabase-rpc-rls`). Grants + `ENABLE` RLS are a separate
concern, enforced by `.claude/rules/data-api-grant-alignment.md`.

## INSERT/UPDATE parity (inviolable)

Client roles have no write grants or policies here (ADR-0140): prefer a function. When a table does
need a client write policy:

Business logic on `UPDATE` MUST be mirrored on `INSERT`. Missing parity is privilege escalation:
a user who lost access can `INSERT` rows with escalated values that `UPDATE` later refuses to change.

- **MUST:** when a policy adds a `WITH CHECK` condition on `UPDATE`, the same condition MUST exist on
  the table's `INSERT` policy (and vice versa) unless a comment states why they legitimately differ.
- **NEVER** ship an `UPDATE` policy with a business constraint while the `INSERT` policy is open.

## FORCE ROW LEVEL SECURITY on sensitive tables

`ENABLE RLS` does not apply to the table owner or `BYPASSRLS` roles. Sensitive tables (audit, logs,
financial, settings, PII) MUST also `FORCE` RLS so the owner's writes still pass policies. Superusers and `BYPASSRLS` roles always skip them.

```sql
ALTER TABLE public.sensitive_table ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sensitive_table FORCE ROW LEVEL SECURITY;  -- mandatory for audit/financial/PII/settings
```

This template already FORCE-enables RLS on the baseline sensitive tables (`audit_logs`, `email_logs`,
`integration_logs`, `analytics_events`, `app_settings`, `legal_pages`, `organizations`, `profiles`, ...).
New sensitive tables MUST match that pattern.

## Flag (critical)

```
[rls-hardening: critical] {file}
- UPDATE policy has a business WITH CHECK but INSERT policy is open (or missing): privilege-escalation gap.
- Sensitive table has ENABLE RLS but no FORCE ROW LEVEL SECURITY: the owner's writes bypass policies.
Fix per `PROJECT_STANDARDS.md` (`supabase-rpc-rls`).
```

## Skip when

- The migration only reads, alters columns, or drops objects (no RLS statement).
- A non-sensitive table (no audit/financial/PII/settings data) legitimately omits `FORCE` — state it in a comment.
- INSERT and UPDATE legitimately differ (e.g. immutable-after-create field) — state it in a comment above the policy.
