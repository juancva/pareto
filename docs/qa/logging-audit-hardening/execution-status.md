# Logging/Audit Hardening — Execution Status

**Branch:** `feat/logging-audit-hardening` (worktree `trees/logging-audit-hardening`, from `dev` @ 8b2b7ca9)
**Plan (SSoT):** `~/.claude/plans/fixing-logging-audit-subsystem-findings-happy-brook.md` (refined via /plan-review-loop, 8 improvements applied)
**Started:** 2026-05-31 · **Paused:** 2026-05-31 (handoff to fresh thread)
**Source audit:** /full-review-loop on the logging subsystem (5 reviewers: code, security, db, frontend, performance). 2 critical + 8 should-fix + 12 nice-to-have.

## Decisions locked (by the user)

1. **Log retention:** purge ships ACTIVE with defaults. system_logs 90d, integration_logs 90d, analytics_events 180d, email_logs/email_events 180d, audit_logs + user_consents KEEP. (ADR-0122)
2. **Email-change audit (S4):** store FULL old+new emails, ONLY for `changeUserEmailAction` (forensic; audit_logs is admin-only + append-only). Phase 3.3.
3. **Dead indexes (1.4):** LEAVE them for now (no runtime signal on a fresh template; burden-of-proof). Documented as drop-candidates for a fork with real data: `idx_audit_logs_entity`, `idx_email_logs_user_template`, `idx_user_consents_user_id`.
4. **BEFORE TRUNCATE trigger (1.2b):** NOT added (REVOKE already closes the vector; trigger would block owner maintenance). Tier-2, declined by default.

## DONE (committed + verified)

- **Phase 0** — `af39e4c6` ADR-0122 (retention windows + txn-local GUC append-only bypass mechanism).
- **Phase 1** — `a083686d` migration `supabase/migrations/20260531213337_logging_audit_hardening.sql` + `scripts/verify-post-squash-hardening.sql` (Class F):
  - C1: 3 audit_logs trigram GIN indexes rebuilt to wrap `immutable_unaccent` (matches predicate). **Verified live: Bitmap Index Scan now used.**
  - S2: REVOKE INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER from anon+authenticated on 7 log tables. **Verified live: TRUNCATE denied for authenticated; 0 write grants remain.**
  - S5: bounded reltuples COUNT fallback (LIMIT 10000) + ANALYZE in get_admin_audit_logs. **Verified: capped count present, RPC reaches is_admin gate.**
  - verify-post-squash-hardening Class A-F all PASS (Class F = 7 log tables write-locked).
- HTML explainer of the whole logging system: `docs/features/logging-system-explainer.html` (committed in this branch).

## DONE (committed + verified)

- **Phase 2** — `ac9e2ba1` migration `supabase/migrations/20260531232036_log_retention_purge.sql` + verify-script:
  - 2.1: `enforce_append_only` extended with txn-local GUC bypass (`app.purge_context='true'`) + `SET search_path = pg_catalog`.
  - 2.2: 5 `purge_*` SECURITY DEFINER service_role-only fns + `pg_cron` daily jobs (90d: system/integration; 180d: analytics/email/email_events). `assert_internal_role(p_allow_direct=>true)` gate in each.
  - 2.3: All 7 append-only tables STILL raise 42501 on normal DELETE (fresh txn, GUC not set). Purge smoke PASS.
  - Grant regression guard added to `verify-post-squash-hardening.sql` (D1 list now 26 fns).
  - Security review: APPROVE (0 P0/P1; 2 P3 non-blocking — P3-1: consider REVOKE FROM PUBLIC on 7 tables for fork-safety; P3-2: add test for audit_logs/user_consents still blocked even when GUC='true').

## DONE (committed + verified)

- **Phase 3** — 5 commits, 642 web + 81 mobile tests green, tsc 0 errors, lint 0 new errors:
  - `61a8074b` C2 critical: callRpc thunk — sanitization inside try boundary + double-import fix + swallow-boundary tests.
  - `f799b2b2` S3: keys.ts (non-server-only SSoT) + sanitizer.ts imports from it + SanitizeOpts/exemptEmail + scrub.ts key-name redaction + scrub.test.ts cases.
  - `c00d58a1` S4: AuditEventPayload.unsafeAuditFullEmail + logAudit exemptEmail + changeUserEmailAction flag + email-fidelity tests.
  - `4059b1b2` S7: void consistency in email/index.ts (5 calls).
  - `67ec520c` S8/Tier2: comment on logWarn/logDebug as intentional template API.
  - 3.0 investigation: mobile has no server-side logging; C2/S3 are web-only confirmed.

## DONE (committed + verified)

- **Phase 4** (a11y, audit-logs UI) — commits `7692e791` + `61d0ebcd` (review fixes):
  - 4.1 filters always-mounted (skeleton/error only around table+pagination); 4.2 aria-label on date-range PopoverTrigger; 4.3 focus returns to triggering row on sheet close (`triggerRowRef` + `onCloseAutoFocus`, guarded with `isConnected`); 4.4 before/after JSON `<pre>` keyboard-scrollable + `aria-labelledby` (no `role="region"` per frontend review); 4.5 MEASURED `--warning` text contrast (2.10:1 on `bg-warning/10` = AA FAIL) → light-mode token darkened to `oklch(0.52 0.13 76)` (4.88:1, passes AA; dark mode unchanged).
  - Reviewed: frontend-reviewer (P0 isConnected + P1 landmarks/ids fixed) + code-reviewer (APPROVE).

- **Phase 5 Tier 1** (cleanup) — commit `5082e052` (frontend) + folded into `402dbbdc` (DB):
  - page-size SSoT: `ADMIN_AUDIT_LOGS_DEFAULT_PAGE_SIZE` (10) shared by factory + nuqs default (RPC's DEFAULT 20 unreachable from app); `search-input` `useId()`; `bulk_insert_notifications` → `assert_internal_role` (in Phase 6 migration); stale `get_email_delivery_status` COMMENT corrected (Phase 6 migration). Double `@pareto/types` import was already fixed in Phase 3 (skipped).
  - Tier 2 (surfaced to user, NOT auto-done): `email_logs` dead columns, `get_admin_audit_logs` JSON triple round-trip, `user_consents` admin/DPO read RPC.

- **Phase 6** (close) — commit `402dbbdc`:
  - Migration `20260601010317_logging_audit_hardening_followups`: P3-1 REVOKE write privs FROM PUBLIC on 7 tables; **P3-2 (security fix found via the test):** `enforce_append_only` purge bypass whitelisted to the 5 purgeable tables so `audit_logs`+`user_consents` are never deletable under the GUC; `bulk_insert_notifications` fail-closed gate; `get_email_delivery_status` comment.
  - `scripts/verify-append-only-keep-tables.sql` (new) + Class F/PUBLIC addition to `verify-post-squash-hardening.sql`: both green. `pnpm test:pr` 642 green, tsc + lint clean. typegen backfilled the 5 Phase-2 `purge_*` RPCs into `database.types.ts`.
  - security-reviewer: APPROVE-WITH-NITS (Nit 3 applied). Docs: ADR-0122 + ADR-0123 indexed, DEBT-017 (GDPR erasure) added, CHANGELOG + supabase-foundation + event-logging updated.

## STATUS: DONE — ready for PR to `dev`.

## Gotchas hit this session

- **Subagent isolation:** the `migrator` was auto-isolated into `.claude/worktrees/agent-*` from an OLD HEAD (968f7d66), NOT the feature worktree. Its files had to be cp'd into `trees/logging-audit-hardening` and reconciled. For Phase 2/3, either dispatch in-thread or expect the same cp-reconcile step. The stale base also made the migrator wrongly claim `email_events` doesn't exist (it's added by migration 20260525194545; the to_regclass-guarded loop handles it correctly).
- Local Supabase is a SHARED single instance; `db reset` from the worktree resets it with the worktree's migrations.
- CREATE INDEX CONCURRENTLY cannot run in a Supabase migration (transaction) — use plain CREATE on the data-less baseline; forks with prod data rebuild concurrently out-of-band.
