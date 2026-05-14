# Security Findings

Last reviewed: 2026-05-13 | Reviewer: security-reviewer (opus, main thread) | Branch: feat/admin-edit-user-dialog

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| realtime:use-realtime-profile.ts:user_scoped_topic_n | P0 | Realtime/AuthZ | packages/hooks/src/use-realtime-profile.ts:47 + supabase/migrations/20260505135208_squashed_baseline.sql:242 | `user:{userId}:profile` broadcast uses `realtime.send(..., private=false)`; no RLS on realtime.messages — any authenticated user can subscribe to any user's channel, observe timing/presence, and receive any field added to the payload in the future | Open | |
| rls:admin_update_user_profile:missing_post_update_no | P1 | RLS-silent-failures | supabase/migrations/20260510221902_admin_edit_user_realtime_and_audit.sql:82-98 | After `RETURNING * INTO v_after`, function never checks `IF v_after.id IS NULL`; regression vs v1 migration (20260510214510). Silent-success risk if UPDATE WHERE clause ever drifts to include `deleted_at IS NULL` | Open | |
| rls:admin_update_user_profile:trigger_bypass_too_bro | P1 | Defense-in-depth | supabase/migrations/20260510221902_admin_edit_user_realtime_and_audit.sql:80-93 | `app.bypass_trigger=true` covers any column the UPDATE writes; future patch adding `app_role`/`email`/`is_active`/`deleted_at` to SET clause would silently bypass `protect_profile_fields` with no guard. Recommend narrow helper or column-list comment | Open | |
| storage:avatars_bucket_public:enumerable_uuid_paths | P2 | Storage/Privacy | supabase/migrations/20260511044515_avatars_bucket_public.sql + 20260510214510:155 | Public bucket + path schema `{user_uuid}/...` lets any party with a user UUID HEAD-probe avatar existence. Cross-correlates with realtime presence leak (P0-1). Acceptable for shareable-profile apps; not for B2B defaults. Document or randomize | Open | |
| authz:server-actions.ts:assertcanmodifyuser_email_un | P2 | AuthZ guard | apps/web/lib/admin/server-actions.ts:115-152 | Email-keyed `maybeSingle()` relies on uniqueness of `profiles.email`; confirm UNIQUE constraint. Self-target path through guard allows admin to mint recovery link for own account (low impact but worth flagging as forensic-clarity gap) | Open | |
| audit:logadminaction:no_rate_limit_or_entity_cross_c | P2 | Audit integrity | apps/web/lib/admin/server-actions.ts:52-81 | Server Action callable by any admin to inject arbitrary audit rows with forged entityId; canonical audit is now server-side inside RPC. Recommend removing endpoint or adding rate limit + entity cross-check | Open | |
| privacy:get_admin_users:updated_at_exposure | P3 | Data exposure | supabase/migrations/20260513050708_admin_rpcs_expose_updated_at_for_avatar_cache_bust.sql:91,305 | `updated_at` projected to admins only behind `is_admin()`; no PII leak; design note for future fork-guide | Open | |
| hygiene:admin_update_user_profile:bypass_reset_value | P3 | Code hygiene | supabase/migrations/20260510214510:78 vs 20260510221902:93 | First migration resets `app.bypass_trigger` to `''`, second to `'false'`. Both work today; future trigger that checks `= 'false'` would behave differently. Pick one | Open | |

## Prior reviews (audit trail)

### 2026-05-07 re-audit (feat/adr-0082-audit-deferral) — all Fixed

Previously-tracked findings (logAdminAction unguarded, logAuthEvent no Zod, email two-adapters drift, anon grant on profile RPCs) were all verified Fixed in the 2026-05-07 sign-off. See git history of this file for the full re-audit narrative.

## Verdict (2026-05-13)

| Issues | Verdict | Action |
|--------|---------|--------|
| 1 P0, 2 P1, 3 P2, 2 P3 | **Request Changes** | P0 (realtime topic ACL) must be fixed before merge. P1s strongly recommended same cycle; P2/P3 can be tracked as follow-up tickets |

## Sign-Off (pending fixes)

```
SECURITY REVIEW SIGN-OFF (PRELIMINARY)
Date: 2026-05-13 | Reviewer: security-reviewer (opus, main thread)
Scope: 12 files (5 migrations, 4 web/lib files, 2 realtime hooks, proxy.ts) | Branch: feat/admin-edit-user-dialog
Findings: 1 P0, 2 P1, 3 P2, 2 P3
Status: Request Changes. Re-audit required after P0 + P1 remediation.
```
