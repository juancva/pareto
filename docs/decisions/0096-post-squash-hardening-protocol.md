# ADR-0096: Post-Squash Hardening Migration Protocol

**Status:** Accepted
**Date:** 2026-05-22
**Deciders:** juancva
**Tech:** supabase, database, security

## Context

The 2026-05-19 migration squash (commit `d4900a4`, producing `supabase/migrations/20260519195650_squashed_baseline.sql`) used `supabase db dump` (which delegates to `pg_dump`) and silently regressed two classes of security primitive that prior iter-7 and iter-8 migrations had explicitly hardened:

1. **Function grant defaults.** `pg_dump` re-emits its default `REVOKE ALL FROM PUBLIC; GRANT ALL TO anon, authenticated, service_role` on every `public` function, ignoring any prior intentional `REVOKE EXECUTE ... FROM anon, authenticated`. Eight internal-only `SECURITY DEFINER` functions (`log_audit_event`, `log_email`, `log_event`, `log_integration_event`, `log_analytics_event`, `bulk_insert_notifications`, `create_notification`, `get_push_tokens_for_users`) became callable by `anon` and `authenticated` after the squash. The inline `assert_internal_role()` / `current_setting('role')` body gates still raised 42501 at runtime, so this was NOT exploitable today, but the documented two-layer defense (REVOKE outer + inline gate) was silently reduced to one layer.

2. **Cross-schema policies skipped.** `pg_dump --schema=public` (the default for `supabase db dump`) does NOT export policies on tables outside `public`. The two SELECT policies on `realtime.messages` (`Admin realtime topics`, `Profile topic owner only`) — originally added in `20260515225949_realtime_admin_topics_acl.sql` and re-included in the prior in-place squash per ADR-0095 — disappeared from the new baseline. All 5 admin realtime features (admin user list, audit log live append, app settings sync, legal pages live update, profile across-tab sync) silently received zero events on a fresh `db reset`. The risk profile here is darker: a fork developer encountering "realtime not working" is likely to "fix" the UX by either flipping `private=false` (broadcasts publicly) or creating an over-permissive SELECT policy. Both fail open. This is a textbook security gap manifesting as a UI bug.

3. **Storage policy role regression (minor, same mechanism).** Three of four `avatars` bucket policies (INSERT/UPDATE/DELETE) regressed to `{public}` role (vs `{authenticated}` as intentionally re-issued in iter-8 commit `5f3fc42`). The USING/WITH CHECK predicates still failed closed for anon (auth.uid() evaluates NULL), so this was not exploitable, but the role-scoping convention was lost.

The iter-9 multi-agent security audit (2026-05-22) caught all three regressions across two domain agents (DB/RLS and Realtime/Storage). The patterns are not bugs in `pg_dump`; they are documented behaviors that interact poorly with the template's defense-in-depth security model.

Memory `supabase-db-dump-gotchas.md` already documented the `pg_dump` limitations (auth schema denied, storage CREATE TYPE collision, missing extension prelude). ADR-0095 had chosen in-place edit OVER `db dump` for the prior squash, but the 2026-05-19 squash (later that day) used `db dump` regardless. The decision was inconsistent with the existing knowledge.

## Decision

Adopt the **Post-Squash Hardening Protocol** as the standing rule for every squash that uses `supabase db dump`:

1. **Pre-squash inventory** (mandatory). Capture function grants + cross-schema policies + storage role clauses to `pre-squash-*.txt` files via `pg_proc` + `pg_policies` probes. These become the source of truth for the hardening migration.

2. **Post-squash hardening migration** (mandatory). Author `<timestamp>_post_squash_security_hardening.sql` in the SAME commit as the squashed baseline. The hardening migration re-asserts every regression class in idempotent SQL: `REVOKE EXECUTE` on internal-only `SECURITY DEFINER` functions; `DROP POLICY IF EXISTS` + `CREATE POLICY` on cross-schema policies; re-issue role-scoped storage policies. All statements idempotent (REVOKE is no-op when already revoked; CREATE POLICY guarded by DROP IF EXISTS).

3. **Post-squash verification** (mandatory before commit). Live `psql` probes confirming every function in the pre-squash inventory shows `LOCKED` status and every cross-schema policy in the inventory is present. Block the commit until probes pass.

4. **Alternative path.** Squash MAY use the in-place edit procedure from ADR-0095 (copy prior baseline, hand-apply forward migrations) to avoid both regression classes by construction. Reserved for changesets with < 10 new objects where manual editing cost is lower than authoring the hardening migration.

The hardening migration pattern is codified in `agent-os/standards/supabase/post-squash-hardening.md`.

The first instance of this protocol is `supabase/migrations/20260522181729_post_squash_security_hardening.sql`, landed in the iter-9 security batch (commit `62bbf1f1`), which fixed the 3 regression classes from the 2026-05-19 squash.

## Alternatives considered

- **Revert to in-place edit only (per ADR-0095).** Avoids both regression classes by construction. Rejected as the SOLE policy because in-place edits scale poorly: forward migrations with 20+ object changes become error-prone; the verification cost (full `db reset` + `pnpm test:pr` + `pnpm build`) is identical to the hardening-migration path. In-place remains a valid alternative for small changesets.
- **Patch `supabase db dump` output mechanically.** A `sed`/`awk` post-processor that strips `GRANT ALL TO anon, authenticated` lines for a deny-list of functions and re-injects cross-schema policies. Rejected: brittle (every Supabase CLI version changes pg_dump invocation flags), opaque to forks (a mechanical patcher is harder to reason about than a separate hardening migration), and adds a single point of failure outside the migration history.
- **Move all sensitive policies into `public` schema.** `realtime.messages` policies cannot be moved (the table is owned by `supabase_realtime_admin`). Rejected as infeasible.
- **Document the gap in CHANGELOG only, no migration.** Rejected: the gap is exploitable as soon as any defense-in-depth layer regresses (the iter-8 `assert_internal_role` could be removed by a future refactor); the cost of the hardening migration is bounded (~100 lines, idempotent, runs in milliseconds).

## Consequences

### Positive

- Forks clone a baseline with intentional security posture intact; no insecure-window between squash baseline and next migration.
- Two-layer defense (REVOKE + inline gate; `private=true` + RLS policy) is documented AND enforced AND verified.
- Future squashes have a documented protocol; AI assistants can follow it without re-discovering the regression classes.
- The pre-squash inventory + post-squash probe pair becomes a reusable verification pattern for any cross-schema or grant-sensitive change.

### Negative

- Adds ~100 lines of SQL to every squashed baseline branch. Mitigated by the migration being a single file, well-commented, and removable as soon as the squash protocol shifts to in-place edit for that iteration.
- Requires careful enumeration of internal-only functions (the deny-list). A new internal function added between squashes that misses the next inventory pass would silently regress on the next squash. Mitigated by: (a) the audit-log-rpc standard's REVOKE rule fires at function creation; (b) the post-squash verification probe lists the deny-list explicitly; (c) the iter-9 audit pattern (8 parallel domain agents) catches missed entries.
- Function signature drift: if a function parameter list changes, the REVOKE statement must be updated to match (Postgres function overload resolution). Mitigated by the inventory capturing `pg_get_function_identity_arguments` directly.

## Related

- ADR-0095: Re-squash baseline (in-place edit approach; alternative path)
- ADR-0094: Remove integration/stripe/ai-usage-logs (the squash this hardening migration anchored on)
- Standard: `agent-os/standards/supabase/post-squash-hardening.md` (the protocol itself)
- Standard: `agent-os/standards/supabase/audit-log-rpc.md` (REVOKE rule for function creation)
- Standard: `~/.claude/agent-os/standards/supabase/realtime-broadcast-hardening.md` (two-layer realtime authorization)
- Migration: `supabase/migrations/20260522181729_post_squash_security_hardening.sql` (first instance)
- Memory: `supabase-db-dump-gotchas.md` (operational gotchas)
- Security findings: `docs/security/security-findings.md` (iter-9 audit P0 #1 + P0 #2)
- CHANGELOG: `### Security (iter-9 audit 2026-05-22)` documents the 3 regressions and their fixes
