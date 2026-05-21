# Security Findings

Last reviewed: 2026-05-18 | Reviewers: security-reviewer + edge-cases-reviewer + db-reviewer (all opus, parallel) | Branch: dev (ca8ff54) | Baseline: main
Last updated: 2026-05-18 (iter-8 depth re-audit: 0 P0/P1; 1 should-fix new (EC-1 broadcast listener missing private:true); 5 P3/Nit hardening items; followup batch 8b closed 3 P3 items in 5f3fc42)

## Iter-8 results (depth re-audit, ADR-0092 in scope)

Iter-7 baseline (8 closed findings) all remain resolved. No re-flags of decided items. New findings below are NOT regressions; they surfaced from depth-first sweeps of high-blast-radius surfaces that iter-7 covered breadth-first.

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| realtime:app-settings-listener:missing_private_true | Should-fix | Realtime | apps/web/components/realtime/app-settings-listener.tsx:29 | Listener subscribes to `app-settings-updates` without `{ config: { private: true } }`. Server broadcasts (after May 15 hardening, migration `20260515225949_realtime_admin_topics_acl.sql`) use `private=true` gated by RLS on `realtime.messages` (admin-scoped). Result: `router.refresh()` never fires for admins across tabs; sidebar/navbar/title silently stop reflecting app_name edits. Non-admins still see updates via `revalidateTag` on next navigation (no change in their experience). | Fixed | 26bee2e |
| privacy:use-profile:pii_to_browser_console | Nit | Privacy | packages/hooks/src/use-profile.ts:94 | `console.error("...", { data })` dumps full profile (email, names, org) when RPC shape is malformed. Will leak to session-replay tools (LogRocket/FullStory/Sentry Replay) when wired. Logs only `Object.keys(data ?? {})` now. | Fixed | cfe8a83 |
| rls:storage_objects:avatars_policies_missing_to_authenticated | P3 hardening | RLS | supabase/migrations/20260510214510_admin_update_user_profile_and_avatar_storage_rls.sql:153-195 | 3 avatar policies default to PUBLIC instead of `TO authenticated` like all sibling `files_*` policies. Not exploitable today (predicates fail closed for anon); copy-paste drift risk for forks adding new buckets. Re-issued with `TO authenticated` in migration `20260518154122_security_iter8_p3_hardening.sql`. | Fixed | 5f3fc42 |
| rpc:log_audit_event:no_internal_role_gate | P3 hardening | Function security | supabase/migrations/20260505135208_squashed_baseline.sql:1721-1734 (+ log_email, log_integration_event) | 3 of 5 log RPCs lacked the internal `current_setting('role') NOT IN (...)` defense-in-depth gate that `log_event` carries. If a future GRANT-EXECUTE-to-authenticated slips in (the `protect_profile_fields` regression class), audit-log poisoning becomes possible. Role gate ported to `log_audit_event`, `log_email`, `log_integration_event` in migration `20260518154122_security_iter8_p3_hardening.sql`. Negative test: each RPC raises 42501 under `SET ROLE authenticated`. `log_analytics_event` intentionally deferred (same class, lower stakes). | Fixed | 5f3fc42 |
| rls:user_files:select_admin_visibility_gap | P3 hardening | RLS | supabase/migrations/20260505135208_squashed_baseline.sql:user_files policies | No admin SELECT policy. Not vulnerable today (no admin UI). Flagged proactively so the next phase (admin file management) ships RLS + UI in the SAME migration, avoiding the silent-zero-rows trap. | Deferred (no UI yet) |
| config:storage:avatars_omission_undocumented | Nit | Documentation | supabase/functions/_shared/storage-constants.ts:15 | `ALLOWED_UPLOAD_BUCKETS` deliberately omits `avatars` (handled by `packages/storage/src/avatar.ts` direct path). Without a header comment, a fork copying the EF pattern will create an inconsistent ACL surface. Header comment added documenting the contract. | Fixed | 5f3fc42 |
| reportError:throwing_reporter_bubbles | Nit | Observability | packages/db/src/errors.ts:23-25 | Default `_reporter` is console (cannot throw). Once a fork wires PostHog/Sentry, init-failures throw into the call site and convert the auth-error message into a meta-error. Wrapped `_reporter` call in try/catch (observability best-effort). | Fixed | 755d34c |
| mobile:errorReporter:swap_point_unwired | Nit | Mobile observability | apps/mobile/src/app/_layout.tsx | iter-7 shipped `setErrorReporter(fn)` swap point with CHANGELOG promise "once mobile wires its reporter". Wiring never happened. Wired `setErrorReporter(reportError)` at module level so `@pareto/db` errors reach the mobile observability shim. | Fixed | 369337e |

## Pre-existing discovered (NOT introduced by iter-8)

| ID | File:Line | Description | Status |
|----|-----------|-------------|--------|
| mobile:auth-gate:segments_tuple_oauth_callback_skip_broken | apps/mobile/src/app/_layout.tsx:57 (was line 48 pre-iter-8) | `isCallback = segments[1] === "callback"` against `segments: [string]` (length 1 tuple). `segments[1]` always `undefined`, so `isCallback` always `false`: the "skip redirect during OAuth callback" guard was a no-op. Re-analysis during fix: even if the type were widened, `segments[1]` would have been `"auth"` because the callback file lives at `app/(auth)/auth/callback.tsx` (segments = `["(auth)", "auth", "callback"]`). Fix widened segments to `readonly string[]` and checks the last segment so the guard works for both `(auth)/callback` and `(auth)/auth/callback` layouts. | Fixed (Batch B, commit 7173d52) |

## Iter-8 reports (in trees/security-iter-8/reports/)

- `reports/security-iter-8.md` security-reviewer: P0=0, P1=0, P2=0, P3=4, Nit=1
- `reports/edge-cases-iter-8.md` edge-cases-reviewer: critical=0, should-fix=1, nit=3, pre-existing=1
- `reports/db-iter-8.md` db-reviewer: 0 critical, 0 should-fix, 3 nit (no new migrations beyond iter-7)

## Iter-7 follow-up (preserved for history)

Scope: 108 security-sensitive files changed dev vs main (auth, storage refactor, edge functions, RLS migrations, mobile auth). Pre-merge release audit for forkable template; defaults here propagate to every fork.

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| rls:legal_pages:missing_force_rls | P2 | RLS | supabase/migrations:legal_pages | `legal_pages` is the only mutable user-data table without `FORCE ROW LEVEL SECURITY`. Re-analysis: applying FORCE naively would break the admin Legal editor because `upsert_legal_page` is SECURITY DEFINER with no INSERT/UPDATE policies. Per `rls-pragmatic.md`, FORCE is not needed when only `authenticated`/`anon` query and the SECURITY DEFINER writer carries its own authorization. | Deferred (ADR-0092) | c1291a5 |
| rls:user_activity:missing_force_rls | P2 | RLS | supabase/migrations:user_activity | Same class as the row above. Only writer is `touch_user_activity()` SECURITY DEFINER (rate-limited HOT update). Only reader is `is_admin()`-gated SELECT. No SECURITY DEFINER reader to compromise. ADR-0092 documents the intentional asymmetry with `push_tokens` and lists fork-time triggers to revisit. | Deferred (ADR-0092) | c1291a5 |
| rls:user_activity:no_insert_update_policies | P3 | RLS | supabase/migrations:user_activity | Zero INSERT/UPDATE/DELETE policies (correct-by-omission today). ADR-0092 documents that forks adding non-admin writers MUST add explicit policies (the trigger criterion is enumerated in the ADR). | Deferred (ADR-0092) | c1291a5 |
| config:supabase:auth_session_24h | P3 | Auth Config | supabase/config.toml:299 | `[auth.sessions] timebox = "24h", inactivity_timeout = "8h"`. Added commented `[remotes.production.auth.sessions]` block in the production-override section with three profile recommendations (fintech 8h/30m, internal 12h/1h, consumer baseline). One-line tightening path for forks. | Fixed | dd5bf0d |
| config:supabase:no_captcha | P3 | Auth Config | supabase/config.toml:225 | Added inline trigger criteria above the commented `[auth.captcha]` block: enable when >10k MAU, processing payments/PII, or observing credential stuffing in logs. Forks now know WHEN to enable instead of guessing. | Fixed | dd5bf0d |
| storage:avatars:public_bucket_intentional | P3 | Storage | supabase/migrations/20260511044515_avatars_bucket_public.sql | Public bucket flip documented as intentional. Cannot edit the applied migration; fork warning + revert steps consolidated into ADR-0092 (the iter-7 follow-up ADR that already covers fork-readiness for this release). | Documented (ADR-0092) | c1291a5 |
| mobile:avatar:bypasses_edge_function | P3 | Mobile Storage | apps/mobile/src/lib/storage/avatar.native.ts:110 | Refactor to route through `storage-create-upload-url` Edge Function. FormData/Blob serialization on RN is the historical blocker; revisit when mobile uploads other entity types where the per-user EF rate limit and DB row creation become load-bearing. Tracked as DEBT-014 in `docs/product/app-snapshot.md`. Storage RLS still bounds attack surface to own-folder. | Deferred (DEBT-014) | — |
| mobile:client.native:console_error_logs | P3 | Mobile | packages/db/src/client.native.ts:20,27,34 | Replaced 3 `console.error` calls with `reportError` from `@pareto/db/errors`. Added `setErrorReporter(fn)` so apps can swap the default console impl at startup (e.g. mobile wires `apps/mobile/src/lib/observability/reportError`). Default unchanged when no override is set. | Fixed | e608e44 |

## Database Security Advisors (local)

Ran via Docker `psql` (Supabase MCP advisors not available in this thread). Filter: security-only.

| Check | Result |
|---|---|
| Tables without RLS in `public` | 0 (clean) |
| `SECURITY DEFINER` functions without `SET search_path` | 0 (clean, including 5 broadcast triggers using `search_path=''`) |
| Tables with RLS enabled but missing FORCE | 2 (`legal_pages`, `user_activity`) - intentional per ADR-0092 |
| `EXECUTE` on profile RPCs to `anon` | Revoked in `20260508003322_revoke_anon_from_profile_rpcs.sql` |
| `get_push_tokens_for_users` accessible to authenticated/anon | Hardened in `20260518004403_harden_get_push_tokens_for_users.sql` |
| `protect_profile_fields` binary GUC bypass | Narrowed to per-column allowlist in `20260516195038_narrow_protect_profile_fields_bypass.sql` |
| Realtime broadcast topics without `private=true` | 0 (all 5 admin/profile topics use `private=true` + matching SELECT policy on `realtime.messages`) |
| Realtime `realtime.messages` SELECT policies | 2 ("Admin realtime topics", "Profile topic owner only") - both correctly scope by `realtime.topic()` AND identity predicate |

## Checklist Results

See prior version of this file (last reviewed 2026-05-17 pre-followup) for the full 30-row checklist. All entries remain PASS or N/A after the iter-7 follow-up commits (no new code paths introduced; only docs, an ADR, a config comment, and a DRY refactor of the existing `reportError` helper).

## Positive Observations

Unchanged from prior version. Summary: iter-5 + iter-6 hardening shipped clean, Realtime broadcast hardening is exemplary, Edge Functions follow a consistent security envelope, storage refactor preserves all security guarantees, mobile auth context handles the getSession race correctly, CSRF at the right layer, defense-in-depth on `upsert_legal_page`, error mapper allowlist (`USER_FACING_MESSAGES`), `auth-listener-sync-only` is followed everywhere, production override block in config.toml has good fork ergonomics (now extended with `[remotes.production.auth.sessions]` example).

## Verdict

**Iter-7:** Approve (closed 8 findings).

**Iter-8:** Approve with Suggestions. ADR-0092 holds (FORCE asymmetry, public avatars bucket, DEBT-014 mobile avatar EF bypass all confirmed). One functional bug (EC-1 broadcast listener) worth a 1-line fix before next squash to main; 5 P3/Nit hardening items are template-quality polish, not release blockers.

Final tally (after this PR):
- P0=0, P1=0 (no release blockers)
- Should-fix=0 open (EC-1 Fixed in 26bee2e)
- P3 hardening=0 open (avatar `TO authenticated`, log RPC role gates, ALLOWED_UPLOAD_BUCKETS comment: all closed in followup batch 8b, commit `5f3fc42`)
- P3=1 deferred (user_files admin SELECT, ships when admin UI lands)
- Nit=0 open (3 of 3 Fixed: privacy + reportError isolation + mobile reporter wiring)

Pre-existing: 1 discovered bug in mobile OAuth callback skip-guard (segments tuple). Documented in table above; needs separate session.

No findings re-flag closed iter-7 items. ADR-0092 stands.
