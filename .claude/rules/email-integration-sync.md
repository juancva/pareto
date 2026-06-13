---
paths:
  - "apps/web/lib/email/**"
  - "apps/web/app/api/auth/post-signup-email/**"
  - "supabase/config.toml"
---

# Email Integration Doc Sync

When code that determines email behavior changes, the source-cited integration doc must stay current. Fork inheritors and AI agents rely on it for fork-time setup and test design.

## Trigger

You are editing one of:

- `apps/web/lib/email/**` (Resend SDK wrapper, dev fallback, sender resolution)
- `apps/web/app/api/auth/post-signup-email/**` (welcome email route, rate limit, idempotency, toggle)
- The `[auth.email]`, `[auth.email.smtp]`, or `[auth.rate_limit]` sections of `supabase/config.toml` (Supabase-side rate limits and SMTP routing)

## Required updates

Surface a `[improvement: should-fix]` reminding to update, IN THIS ORDER:

1. `docs/integrations/email-resend.md` (SSoT for limits, restrictions, fork-time AI playbook). If a limit, restriction, or behavior changed, edit the relevant table or section and CITE THE SOURCE URL (no unsourced claims).
2. `docs/operations-sop/email-resend-setup.md` "Limits, restrictions & troubleshooting" shortlist — keep it consistent with #1.
3. `docs/integrations/README.md` inventory line for Resend (only if the integration's purpose or status changed).

If the change touches the welcome-email flow specifically, also reconsider:

- `apps/web/tests/e2e/auth/signup-direct-entry.spec.ts` (the spec asserts via `has_welcome_email` RPC; if the welcome route's logging behavior changed, the assertion may drift)
- `docs/architecture/technical-inventory/test-coverage-matrix.md` entry for `sign-up`

## What this rule will NOT catch

- Stale Resend pricing in `email-resend.md`. Re-validate quarterly against [resend.com/pricing](https://resend.com/pricing) and [resend.com/docs/api-reference/rate-limit.md](https://resend.com/docs/api-reference/rate-limit.md). The doc has a "Keeping this doc current" section that flags this responsibility.

## Skip when

- The edit is a comment-only change.
- The edit is a typo fix or formatting.
- The edit only touches imports / type-only refactor with no behavior change.
- The user explicitly says "skip email-sync" for this edit.

## Why this rule exists

The integration doc is the load-bearing artifact at fork-time: AI agents read it to plan domain verification, choose test addresses (`*@resend.dev` vs real inboxes), and tell the human what they still need to do at their DNS registrar. If the doc drifts from the actual code or from Resend's published limits, the fork-time playbook produces wrong commands (e.g., assumes 2 req/s when Resend allows 5; assumes "sandbox" mode when Resend uses no such term) and tests fail silently. This rule fires at edit time, which is the cheapest moment to keep the doc current. Same pattern as `.claude/rules/post-migration-doc-sync.md`.

## Reference

- SSoT: `docs/integrations/email-resend.md`
- Setup walkthrough: `docs/operations-sop/email-resend-setup.md`
- Sister rule: `.claude/rules/post-migration-doc-sync.md`
