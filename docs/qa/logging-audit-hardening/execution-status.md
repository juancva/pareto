# Logging/Audit Hardening — Execution Status

**Branch:** `feat/logging-audit-hardening` (worktree `trees/logging-audit-hardening`, from `dev` @ 8b2b7ca9)
**Plan (SSoT):** `~/.claude/plans/fixing-logging-audit-subsystem-findings-happy-brook.md` (refined via /plan-review-loop, 8 improvements applied)
**Started:** 2026-05-31 · **Paused:** 2026-05-31 (handoff to fresh thread)
**Source audit:** /full-review-loop on the logging subsystem (5 reviewers: code, security, db, frontend, performance). 2 critical + 8 should-fix + 12 nice-to-have.

## Decisions locked (by the user)

1. **Log retention:** purge ships ACTIVE with defaults. system_logs 90d, integration_logs 90d, analytics_events 180d, email_logs/email_events 180d, audit_logs + user_consents KEEP. (ADR-0119)
2. **Email-change audit (S4):** store FULL old+new emails, ONLY for `changeUserEmailAction` (forensic; audit_logs is admin-only + append-only). Phase 3.3.
3. **Dead indexes (1.4):** LEAVE them for now (no runtime signal on a fresh template; burden-of-proof). Documented as drop-candidates for a fork with real data: `idx_audit_logs_entity`, `idx_email_logs_user_template`, `idx_user_consents_user_id`.
4. **BEFORE TRUNCATE trigger (1.2b):** NOT added (REVOKE already closes the vector; trigger would block owner maintenance). Tier-2, declined by default.

## DONE (committed + verified)

- **Phase 0** — `af39e4c6` ADR-0119 (retention windows + txn-local GUC append-only bypass mechanism).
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

## REMAINING (not started)

- **Phase 3** (logging code; independent of DB):
  3.0 grep apps/mobile/src for C2/S3 equivalent; 3.1 C2 (critical) move sanitization inside callRpc try; 3.2 S3 key-name redaction in scrub.ts; 3.3 S4 changeUserEmailAction full-fidelity email; 3.4 S7 consistent void log*(); 3.5 S8/Tier2 logWarn/logDebug + double import.
  [Phase 2 done — see DONE section above]
- **Phase 3** (logging code; independent of DB):
  - 3.0 FIRST: grep `apps/mobile/src` for an equivalent server-side logging/sanitizer sharing the C2/S3 bug (audit only covered web). `packages/types/src/logging.ts` shares payload TYPES; `packages/utils/src/sanitize.ts` is UNRELATED (search/filename, not PII).
  - 3.1 C2 (critical): move sanitization INSIDE `callRpc`'s try in `apps/web/lib/logging/index.ts`. ONE approach: callRpc takes raw payload + sanitizer fn. MUST also cover `logSystem` (logError/Warn/Info/Debug path) — scrubMessage/sanitizeContext run outside the try there too. Add unit test: throwing-getter payload does NOT reject.
  - 3.2 S3: add key-name redaction to `apps/web/lib/observability/scrub.ts`. CONSTRAINT: scrub.ts is isomorphic, sanitizer.ts is server-only → extract SENSITIVE_KEYS to a NON-server-only shared module under `apps/web/lib/sanitization/` (alongside regex.ts), import from both.
  - 3.3 S4: full-fidelity email in `changeUserEmailAction` audit (per decision #2).
  - 3.4 S7: consistent `void` fire-and-forget in `apps/web/lib/email/index.ts` (lines ~117/126/140/153/165).
  - 3.5 S8 (Tier 2): logWarn/logInfo/logDebug 0 prod calls — keep logError+logInfo, drop logWarn+logDebug OR comment as intentional template API.
- **Phase 4** (a11y, audit-logs UI, low risk): 4.1 toolbar always-mounted (skeleton only around table), 4.2 aria-label on date-range PopoverTrigger, 4.3 onCloseAutoFocus returns focus to row, 4.4 aria-labelledby + tabIndex on before/after `<pre>`, 4.5 verify warning-badge contrast (WebAIM/Lighthouse first).
- **Phase 5** (nice-to-have Tier 1): page-size default drift (hook 10 vs RPC 20), stale comment on get_email_delivery_status, bulk_insert_notifications → assert_internal_role, search-input-hint → useId(), double @pareto/types import. Tier 2 surfaces: email_logs dead columns (breaking change for types), get_admin_audit_logs JSON triple round-trip, user_consents admin read RPC (GDPR).
- **Phase 6** (close): typegen if schema changed, `/full-review-loop` re-verify the diff, `/update-docs` (supabase-foundation.md, technical-inventory, app-snapshot, CHANGELOG), index ADR-0119 in docs/index.yml, PR to dev.

## Gotchas hit this session

- **Subagent isolation:** the `migrator` was auto-isolated into `.claude/worktrees/agent-*` from an OLD HEAD (968f7d66), NOT the feature worktree. Its files had to be cp'd into `trees/logging-audit-hardening` and reconciled. For Phase 2/3, either dispatch in-thread or expect the same cp-reconcile step. The stale base also made the migrator wrongly claim `email_events` doesn't exist (it's added by migration 20260525194545; the to_regclass-guarded loop handles it correctly).
- Local Supabase is a SHARED single instance; `db reset` from the worktree resets it with the worktree's migrations.
- CREATE INDEX CONCURRENTLY cannot run in a Supabase migration (transaction) — use plain CREATE on the data-less baseline; forks with prod data rebuild concurrently out-of-band.
