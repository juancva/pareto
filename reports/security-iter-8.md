# Security Review (iter-8, depth-first re-audit)

Date: 2026-05-18
Reviewer: security-reviewer (opus)
Baseline: `dev` at `ca8ff54` vs `main`
Scope: depth-first re-audit of highest-blast-radius surfaces per iter-8 brief (SECURITY DEFINER search_path drift, RLS silent failures, realtime ACL completeness, mobile auth races, rate-limit hygiene, boundary conditions, public routes, fintech precedents).

## Verdict

**Approve with Suggestions.**

The 8 closed iter-7 findings remain resolved. The high-blast-radius surfaces I dug into (per-column `protect_profile_fields` allowlist, 5 broadcast topics + `realtime.messages` policies, all 19 `SECURITY DEFINER` functions, all 5 Edge Functions, all 3 realtime hooks, mobile `AuthProvider`, `proxy.ts` public routes, rate-limit module, storage RLS, audit_logs append-only invariant) are well-defended. No P0/P1 found. A handful of P3/Nit items: defense-in-depth inconsistencies and a minor PII-to-browser-console leak. None block release.

## Findings by severity

P0 (critical): 0
P1 (high): 0
P2 (medium): 0
P3 (low / defense-in-depth): 4
Nit: 1

## P3: Low / hardening

### rls:storage_objects:avatars_policies_missing_to_authenticated

File: `supabase/migrations/20260510214510_admin_update_user_profile_and_avatar_storage_rls.sql:153-195`

The three rewritten avatar policies on `storage.objects` ("User or admin can upload/update/delete avatar") omit the `TO authenticated` role gate. Sibling bucket policies (`files_insert`, `files_update`, `files_delete`, `temp_*`) consistently declare `TO authenticated`. The avatars policies default to `PUBLIC`, so anon roles can attempt the operations; both internal predicates (`storage.foldername(name)[1] = auth.uid()::text` and `public.is_admin()`) return false/NULL for anon, so writes fail closed. Not exploitable today; flagged as a defense-in-depth inconsistency.

Why it matters: a future contributor copying the avatars pattern for a new bucket (without the `TO authenticated` gate) loses the role-level filter that the `files_*` siblings document. The shape divergence is the kind of drift that produces tomorrow's CVE.

Proposed fix: re-issue the three policies adding `TO authenticated` after the `FOR INSERT|UPDATE|DELETE` clause. Standard: `agent-os/standards/supabase/rls-pragmatic.md` (Role scoping on all policies).

### rpc:log_audit_event:no_internal_role_gate

File: `supabase/migrations/20260505135208_squashed_baseline.sql:1721-1734` (and siblings `log_email` line 1739, `log_integration_event` line 1757)

`log_audit_event`, `log_email`, and `log_integration_event` are SECURITY DEFINER with `REVOKE FROM PUBLIC` + `GRANT TO service_role` only. The grant-only protection is correct and currently sufficient. However, three sibling log RPCs (`log_event`, `bulk_insert_notifications`, `check_and_record_webhook_event`, `get_push_tokens_for_users`) carry an internal `current_setting('role', true) NOT IN (...service_role allowlist...)` defense-in-depth check. Adding the same check to `log_audit_event`, `log_email`, and `log_integration_event` aligns the audit-write surface with the standard the rest of the project follows.

Why it matters: if a future `GRANT EXECUTE TO authenticated` slips into a migration (the `protect_profile_fields` story is exactly this class of regression), the audit-log surface today silently accepts authenticated writes, allowing log poisoning. The internal gate is the second layer push_tokens needed when its grants drifted.

Proposed fix: prepend the same role-check block used by `log_event` (8 lines) to each of the three audit-write functions in a new migration. Standard: `agent-os/standards/supabase/function-security.md` (Defense-in-depth role gates on log functions).

### rls:user_files:select_admin_visibility_gap

File: `supabase/migrations/20260505135208_squashed_baseline.sql:user_files policies`

Only finding when grepping policies on `user_files`: `user_files_select` (own user), `user_files_insert`, `user_files_update`. No admin SELECT policy exists. If a future admin tool needs to list a user's uploaded files (e.g., for support, KYC review, or content moderation), the admin gets zero rows from a direct query and the symptom looks like "data missing" rather than "policy missing." Same silent-failure class as the iter-6 `admin_update_user_profile` post-UPDATE null check, but on the read side.

Why it matters: not a vulnerability today (no admin UI for user files exists). Flagging proactively because the avatar-handling expansion in iter-6 + iter-7 implies the next phase is likely "admin can manage user uploads", and the silent-zero-rows trap is hard to debug.

Proposed fix: when the admin file-management UI lands, ship the SELECT policy in the SAME migration as the UI, not after. Add `user_files_select_admin` with `is_admin()` predicate or build the admin RPC as SECURITY DEFINER (preferred per project pattern). Standard: `agent-os/standards/supabase/rls-silent-failures.md`.

### config:supabase:storage_create_upload_url_no_avatars_in_allowlist

File: `supabase/functions/_shared/storage-constants.ts:15`

`ALLOWED_UPLOAD_BUCKETS = new Set(["files", "temp"])`. The `avatars` bucket is intentionally excluded because the avatar upload path goes through `packages/storage/src/avatar.ts` directly (Supabase Storage RLS handles it, no Edge Function). This is correct for the current shape, but the divergence from the documented `entity_types` allowlist (which DOES include "avatars") creates a confusing pattern: a fork adding a new entity-type-based upload through the Edge Function will look at this set and wonder why "avatars" is missing. Worth a header comment explaining the intentional split.

Why it matters: documentation hygiene, not security. Mislead future contributors and a copy-paste error could open avatar uploads through the EF without the storage RLS path (creating an inconsistent ACL surface).

Proposed fix: add a comment to `storage-constants.ts` above `ALLOWED_UPLOAD_BUCKETS` explaining "avatars deliberately omitted: avatars go through packages/storage/src/avatar.ts via storage.objects RLS, not Edge Function".

## Nit

### privacy:use_profile:pii_to_browser_console_in_prod

File: `packages/hooks/src/use-profile.ts:94`

`console.error("[pareto/hooks] Unexpected profile shape from get_my_profile RPC", { data });` runs in the browser when the RPC returns malformed data. The `data` object includes the user's email, names, and organization. The user already owns this data (it is their own profile), so it is not a privilege boundary leak. But console-logged PII (a) shows up in any user-side error replay tooling (LogRocket, FullStory, Sentry session replay) and (b) violates the "PII in logs" rule from the security checklist when those tools are enabled.

Why it matters: low risk today (no third-party replay tool wired). Will silently leak PII to whichever vendor a fork integrates next.

Proposed fix: replace `{ data }` with `{ shape: Object.keys(data ?? {}) }`. Same diagnostic value, no PII payload. Pattern is already in the codebase: `packages/db/src/errors.ts` `setErrorReporter` exists exactly for this kind of swap.

## Iter-7 regression check

| iter-7 finding | Status |
|---|---|
| rls:legal_pages:missing_force_rls | Still resolved (deferred per ADR-0092; no new SECURITY DEFINER reader added to `legal_pages` since `ca8ff54`) |
| rls:user_activity:missing_force_rls | Still resolved (deferred per ADR-0092; only writer is `touch_user_activity`, only reader is `is_admin()`-gated SELECT, unchanged) |
| rls:user_activity:no_insert_update_policies | Still resolved (deferred per ADR-0092; no non-admin writer added) |
| config:supabase:auth_session_24h | Still resolved (override block + comments in `supabase/config.toml`) |
| config:supabase:no_captcha | Still resolved (commented `[auth.captcha]` block with trigger criteria) |
| storage:avatars:public_bucket_intentional | Still resolved (documented in ADR-0092; no PII vector added) |
| mobile:avatar:bypasses_edge_function | Still deferred (DEBT-014; no other mobile upload entity type added; `apps/mobile/src/lib/storage/` contains only `avatar.native.ts`) |
| mobile:client.native:console_error_logs | Still resolved (3 console.error -> reportError; `setErrorReporter` pattern shipped) |

No regressions. No iter-7 finding re-opens with new evidence.

## Standards-radar

`agent-os/standards/supabase/function-security.md` could be sharpened to make the defense-in-depth role gate (the `current_setting('role', true) NOT IN (...)` pattern) MANDATORY for any SECURITY DEFINER function that mutates a logging table (`audit_logs`, `email_logs`, `system_logs`, `integration_logs`, `analytics_events`). Today the standard recommends the gate but does not explicitly call out logging functions. The codebase reflects this ambiguity: 4 of 7 log RPCs have it, 3 do not. Tightening the standard would close the gap during the next routine audit cycle.

Severity: nice-to-have. Single line addition to the standard.

## Positive observations

- The per-column `app.bypass_columns` allowlist on `protect_profile_fields` is bulletproof against cross-function escape: every protected field has its own `IF NEW.col IS DISTINCT FROM OLD.col AND NOT (col = ANY(v_allowed))` block. A SECURITY DEFINER that sets `app.bypass_columns = 'app_role'` and then UPDATEs `is_active` is blocked because `is_active` is not in the allowlist. The maintainer contract is explicit in the function COMMENT.
- All 5 realtime broadcast topics are private (`private=true` on `realtime.send`) AND have matching SELECT policies on `realtime.messages` (admin-scoped via `is_admin()` for 4 admin topics, user-scoped via `realtime.topic() = 'user:' || auth.uid()::text || ':profile'` for the profile topic). The dev-only 30s-silence warning in `useRealtimeChannel` is a smart silent-failure detector.
- All 3 realtime hooks (`useRealtimeChannel`, `useRealtimeProfile`, `useRealtimeNotifications`) handle BOTH `TOKEN_REFRESHED` (re-subscribe) and `SIGNED_OUT` (teardown). Sibling drift caught in iter-6 Wave 3 stays closed.
- Mobile `AuthProvider` correctly guards the `getSession()` vs `INITIAL_SESSION` race via `initialSessionFiredRef`; `AppState` callback uses `sessionRef` to avoid stale closure. Listener is sync-only.
- Edge Function rate-limit module: IP detection trust order is correct (`cf-connecting-ip` > `x-real-ip` > rightmost `x-forwarded-for`), fail-closed when no trusted IP is present, LRU-on-write eviction, MAX_STORE_SIZE cap. Per-operation rate-limit keys (`storage:create:{uid}` vs `storage:delete:{uid}`) prevent one op from exhausting siblings.
- `audit_logs` has `FORCE RLS` + no INSERT/UPDATE/DELETE policies = append-only by construction; only the SECURITY DEFINER `log_audit_event` (granted to service_role only) can write.
- All 19 `SECURITY DEFINER` functions in the latest definitions have `SET search_path` set (either `pg_temp, pg_catalog, public` or `''` for broadcast triggers that fully qualify table refs). Zero search_path drift.
- `proxy.ts` correctly separates `PUBLIC_FILES` (exact match) from `PUBLIC_ROUTES` (prefix); marketing prefixes derived from a single config source; `isApiRoute()` correctly excludes `/api/*` from cookie redirect.
- `send-email` and `send-push` Edge Functions: Zod-validated bodies with per-prop length bounds, UTF-8-byte size caps (not string.length), constant-time service-role bearer compare on `send-push`, case-insensitive + NFC-normalized email-self-check on `send-email`.
- Storage Edge Functions: every error code (`P0002`, `42501`, `40001`) maps to a distinct HTTP status; invalid UUID format returns 404 (same as P0002) to defeat enumeration probes.

## Cross-reference scope

| Surface | Files audited | Result |
|---|---|---|
| SECURITY DEFINER fns | 19 latest definitions across 13 migrations | All have `SET search_path` |
| `app.bypass_columns` callers | 4 RPCs (deactivate, reactivate, update_user_app_role, update_member_role) | Each declares exactly the columns it mutates |
| Profile UPDATE writers | 6 RPCs across all migrations | Latest versions all safe (narrow bypass or vestigial-bypass-removed) |
| Realtime broadcast send | 5 topics, all `private=true` | Each has matching SELECT policy on `realtime.messages` |
| Realtime hooks SIGNED_OUT | 3 hooks | All handle TOKEN_REFRESHED + SIGNED_OUT |
| Edge Functions | 5 (send-push, send-email, storage-create-upload-url, storage-confirm-file, storage-delete-file) | All have auth, rate-limit, body cap, sanitization |
| Storage bucket RLS policies | 4 buckets (avatars, files, temp, app-assets) | Avatars policies missing `TO authenticated` (P3) |
| Listing RPCs (pagination) | get_admin_users, get_admin_audit_logs, get_my_notifications, get_organization_members | All cap page_size to 100 explicitly; PostgREST max_rows=1000 is global safety net |
| Audit-log table | FORCE RLS + no write policies | Append-only invariant holds |
