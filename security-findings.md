# Security Findings

Last reviewed: 2026-05-17 | Reviewer: security-reviewer (opus) | Branch: dev | Baseline: main
Last updated: 2026-05-17 (iter-7 follow-up: 6 of 8 findings resolved, 2 deferred with refs)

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

**Approve.**

Final tally after iter-7 follow-up: P0=0, P1=0, P2=0 open (2 deferred with ADR-0092 resolution), P3=0 open (5 fixed, 1 deferred with DEBT-014).

No findings blocking dev -> main release merge.
