# Handoff: anon EXECUTE grant audit (post-squash, pg_dump default privileges)

**Status:** open follow-up. NOT a live vulnerability. Least-privilege hygiene.
**Origin:** surfaced 2026-05-31 while fixing the legal-page save bug + restoring the `upsert_legal_page` REVOKE (see CHANGELOG 2026-05-31, migration `20260531011802`).

## Context

The squashed baseline `supabase/migrations/20260524035451_squashed_baseline.sql` is a `pg_dump` snapshot (header `SET row_security = off`). pg_dump emits a blanket `ALTER DEFAULT PRIVILEGES ... GRANT ALL ON FUNCTIONS TO anon, authenticated` plus per-function `GRANT ALL TO anon`. The result: ~40 public functions are EXECUTE-able by the `anon` role, including admin and internal-only functions.

`upsert_legal_page` was the one with a concrete exposure (raw-HTML write bypassing the only XSS sanitizer) and was fixed in `20260531011802`. The rest are lower-risk but violate least-privilege.

## Why this is NOT urgent (do not panic-revoke)

Almost every flagged function re-checks identity internally (`auth.uid()`, `app_role`, `assert_internal_role`, GUC gates). An `anon` caller has no `auth.uid()`, so admin/mutation functions raise "Not authenticated" or "Only admins ..." before doing anything. The grant is surface area, not an open door.

Two real cautions for whoever picks this up:
1. **Some functions are legitimately `anon`** and MUST keep the grant: `get_public_app_settings` (login page reads it pre-auth), `get_legal_page` / `get_all_legal_pages` (public legal pages). Revoking these breaks the public site.
2. **Many are called from the client with the `authenticated` role** and must keep authenticated (drop only anon): see the "keep authenticated" bucket below.

## Required method (per-function caller analysis, inviolable)

Before revoking `anon` (and/or `authenticated`) from any function, confirm callers:

```bash
# client-side callers (authenticated role)
grep -rln "use client" apps --include="*.tsx" --include="*.ts" | grep -v ".next" \
  | xargs grep -l "rpc(\"<fn>\"\|rpc('<fn>'"
# edge function callers (confirm serviceClient vs request client)
grep -rn "rpc(\"<fn>\"" supabase/functions
```

Revoke `anon` only when no anon path is legitimate. Revoke `authenticated` only when zero client/edge authenticated callers exist (all callers are service_role). This mirrors the gate used for `upsert_legal_page`.

## Classification of the ~40 anon-granted functions (verify before acting)

**A. Trigger functions (invoked by triggers, not callable meaningfully; drop anon+authenticated, low risk):**
`broadcast_admin_users_change`, `broadcast_app_settings_change`, `broadcast_audit_log_insert`, `broadcast_legal_pages_change`, `broadcast_profile_change`, `enforce_append_only`, `protect_profile_fields`, `set_audit_user`, `set_updated_at`, `auto_create_profile`.

**B. Internal helpers (drop anon; authenticated only if used inside authenticated-callable RPCs):**
`assert_internal_role`, `is_admin`, `is_last_active_admin`, `is_org_admin`, `is_org_member` (if present), `get_security_definer_grants`, `get_my_organization_id`, `immutable_unaccent`.

**C. Dev-only extension functions (should not ship to prod anon; verify hypopg/index_advisor are dev-only):**
`hypopg*`, `index_advisor`.

**D. Keep authenticated, DROP anon (client-called with authenticated role; verified callers):**
`admin_update_user_profile`, `update_user_app_role`, `deactivate_user`, `reactivate_user`, `update_member_role`, `touch_user_activity`, `upsert_app_setting`, `update_my_organization_name`, `update_my_profile`, `mark_all_notifications_read`, `mark_notification_read`, `record_consent`, `check_user_consent`, plus the `get_*` reads that require auth (`get_admin_users`, `get_admin_audit_logs`, `get_app_settings`, `get_my_notifications`, `get_my_profile`, `get_notification_flag(s)`, `get_organization_members`, `get_unread_notification_count`, `get_alert_email`).

**E. KEEP anon (legitimately public; do NOT revoke):**
`get_public_app_settings`, `get_legal_page`, `get_all_legal_pages`.

> Buckets are a starting hypothesis from a grep of the baseline, NOT verified per-function. Re-run caller analysis on each before writing the REVOKE.

## Recommended approach

1. Extend `20260531011802_post_squash_security_hardening.sql` (or a new `<ts>_anon_grant_least_privilege.sql`) with REVOKE EXECUTE FROM anon on buckets A, B, C, D (full signatures, idempotent).
2. For bucket D, REVOKE anon only (keep authenticated).
3. Add each revoked function's signature to `scripts/verify-post-squash-hardening.sql` probe.
4. `supabase db reset` + run the probe + spot-check buckets D and E callers still work (anon reads on E succeed; authenticated calls on D succeed).
5. Consider promoting the squash root cause to an ADR amendment (ADR-0096 already covers the protocol; this is an instance where the protocol's hardening migration was incomplete on the 2026-05-24 squash).

## Effort estimate

~40 functions, each needing a 2-min caller grep + a REVOKE line. ~1 focused session. No app code changes. Risk is in buckets D/E (mis-revoking breaks a real path), so per-function verification is mandatory, not optional.
