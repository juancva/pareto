# Slice 1 — Codification Queue (Auth + Session + OAuth)

> Output of 7 reviewers (code, security, frontend, performance, mobile, db, edge-cases) ran in parallel against worktree `feat/review-slice-1-auth`.
> Consolidated by orchestrator. Each entry will be applied EITHER in this slice (fix + codify inline) OR deferred to Slice 8 (codification consolidation).

## Critical (fix in slice 1)

| ID | Source | Description | Action in slice 1 | Codification deferred to slice 8 |
|---|---|---|---|---|
| S1-C01 | mobile-r C1 | `packages/db/src/client.native.ts` no setea `flowType: 'pkce'`. `oauth.ts` asume PKCE. Mobile OAuth potencialmente roto. | Add `flowType: "pkce"` explicit. | ADR + standard `frontend/mobile-auth-flow` ammend |
| S1-C02 | code-r CR1 | Password copy "at least 6" vs schema requires 8+upper+lower+number en `packages/db/src/errors.ts:53` + `apps/mobile/src/app/(auth)/update-password.tsx:167` placeholder. | Fix copy to match `validatePassword()` message. | Standard nuevo `global/password-policy-copy` |
| S1-C03 | code-r CR3 | `PUBLIC_ROUTES` incluye `/logout`, `/error`, `/callback`, `/confirm` como prefix-match -> footgun: cualquier `/logout/*` descendant pasa auth. | Mover los single-page entries a `PUBLIC_FILES` (exact-match). Agregar comentario de NOT-create-descendants en `PUBLIC_ROUTES`. | Rule `proxy-public-routes-no-descendants` |
| S1-C04 | db-r P0#3 | Profiles tabla: NO INSERT policy. UPDATE policy no enforza app_role/org_role/organization_id invariants. Privilege escalation surface. | Add `profiles_insert FOR INSERT WITH CHECK (false)`. Strengthen `profiles_update WITH CHECK` con immutable column lock. | Standard `supabase/rls-insert-update-parity` (gap conocido) |
| S1-C05 | db-r P0#1 | `auto_create_profile()` trigger sin EXCEPTION block. Sign-up rollback invisible si profile/org insert falla. | Wrap en BEGIN/EXCEPTION block con `PERFORM log_event(...)` + RAISE. | Standard amend `supabase/audit-log-rpc` |
| S1-C06 | db-r P0#2 | `log_audit_event` / `log_email` / `log_integration_event` usan inline check con NULL bypass; deberian usar `assert_internal_role(p_allow_direct => true)`. | Swap inline check por canonical `assert_internal_role` call. | Standard amend `supabase/audit-log-rpc` con "Canonical role gate" |
| S1-C07 | edge-r #5 + memoria realtime auth-event | `onAuthStateChange` listeners en web sign-up + mobile auth-context no manejan TOKEN_REFRESHED, SIGNED_OUT, USER_UPDATED. Realtime channels mueren ~1h post-login. | Add explicit branches en `apps/mobile/src/lib/auth-context.tsx:51-77` + `apps/web/components/auth/sign-up-form.tsx:73-79`. Llamar `realtime.setAuth(s.access_token)` en TOKEN_REFRESHED. | Standard cross-ref `supabase/realtime-cleanup` |

## Should-fix (subset aplica en slice 1, resto defer)

| ID | Source | Description | Action |
|---|---|---|---|
| S1-S01 | frontend-r P0#1 | `forgot-password-form.tsx` + `update-password-form.tsx` sin `<h1>`. CardTitle es `<div>`. Screen reader sin heading. | Apply: agregar `sr-only h1` o `<CardTitle asChild><h1>` |
| S1-S02 | frontend-r P0#2 | `PasswordRequirementsChecklist:15-16` usa `aria-atomic="true"` en live region -> re-announce completo cada keystroke. | Apply: remove `aria-atomic="true"` |
| S1-S03 | frontend-r P0#3 | `oauth-buttons.tsx:110` OAuth error sin live region. | Apply: agregar `role="alert" aria-live="assertive"` + render persistente |
| S1-S04 | frontend-r P1#1 | `login-toggle.tsx:40-46` + `magic-link-form.tsx:146-151,192-196` botones text-only < 44x44px. | Apply: agregar `min-h-11 px-2` |
| S1-S05 | frontend-r P1#2 | `magic-link-form.tsx` sent state sin live region | Apply: sr-only live region |
| S1-S06 | frontend-r P1#3 | `PasswordStrengthMeter:49` aria-live dentro de role=progressbar -> ARIA conflict | Apply: remove inner aria-live |
| S1-S07 | code-r should-fix | `validateRedirectUrl` no rechaza tab/control chars [\x00-\x1F] | Apply: tighten regex |
| S1-S08 | security-r + edge-r #6 | `/api/auth/logout` CSRF fail-open both-null branch | DEFER: needs design discussion. Codify trade-off as ADR. |
| S1-S09 | security-r + edge-r #2 | `/confirm/route.ts:21` default redirect=/ no branch by type (recovery should go /update-password) | Apply: branch on type |
| S1-S10 | security-r | `/callback/route.ts:10` default=/portal/dashboard vs `/confirm`=/ inconsistencia | Apply: unify to `DEFAULT_AUTHENTICATED_ROUTE` |
| S1-S11 | security-r + mobile-r S2 + edge-r #15 | Mobile module-scope `createClient()` en login.tsx, forgot-password.tsx, update-password.tsx, auth-context.tsx, oauth.ts. Inconsistente vs sign-up.tsx lazy. | Apply: alinear todos a lazy construction in handler |
| S1-S12 | edge-r #7 | `validateRedirectUrl` acepta `/login`, `/sign-up`, etc -> redirect loop | Apply: add never-allow list de auth routes |
| S1-S13 | edge-r #18 | Password schema sin max bcrypt 72-byte cap, sin whitespace-only reject | Apply: `.max(72)` + `.refine(p => p.trim().length >= 8)` |
| S1-S14 | mobile-r S1 | `AuthGate` hideAsync race con `router.replace` -> blank frame on cold-start protected route | Apply: early-return antes de hideAsync |
| S1-S15 | mobile-r S3 + ADR-0089 | `apps/mobile/src/app/(auth)/login.tsx:42,74` llama `router.replace("/(app)")` despues de signIn; AuthGate ya lo maneja | Apply: remove duplicate router.replace |
| S1-S16 | edge-r #11 | Mobile AppState listener no distingue inactive vs background | Apply: branch sobre state === "background"/"active" only |
| S1-S17 | perf-r P0#1 | `getPublicAppSettings()` llamado 2 veces por request en `/login` | Apply: wrap con `React.cache()` |
| S1-S18 | perf-r P1#4 | `AuthSplitLayout` async layout bloquea shell streaming | DEFER: arch change. Codify ADR. |
| S1-S19 | edge-r #1 | Hash-flow recovery account-takeover en shared browser | DEFER: security ADR + design |
| S1-S20 | edge-r #3 | Mobile cold-start recovery deep link miss PASSWORD_RECOVERY event | DEFER: arch change + amr claim check ADR |
| S1-S21 | edge-r #4 | Sign-up consent binding to next SIGNED_IN (not new user.id) | Apply: capture user.id en handlePostSignUp + bind |
| S1-S22 | edge-r #12 | Mobile OAuth callback warm-start race | DEFER: needs session-binding ADR |
| S1-S23 | edge-r #13 | Forgot-password timing enumeration via Supabase short-circuit | Apply: standardize success state regardless of error (anti-enum) |
| S1-S24 | edge-r #14 | Sign-up duplicate-email detection brittle to fork email-confirm setting | Apply: add comment + runtime guard via `data.user?.confirmed_at` |
| S1-S25 | edge-r #20 | Mobile login handler no unmount guard | Apply: mountedRef pattern |

## Nice-to-have (defer)

| ID | Source | Description |
|---|---|---|
| S1-N01 | code-r nice-2 | Auth screens `KeyboardAvoidingView + SafeAreaView` shell duplicado 4x -> extract `<AuthScreen>` |
| S1-N02 | code-r nice-1 | `mapZodErrors` helper extraction (4 duplicaciones mobile) |
| S1-N03 | code-r nice-3 | Tracking event naming divergence web vs mobile |
| S1-N04 | code-r SF | `auth-context.tsx:104` Alert.alert inside context (signOut should not own UX) |
| S1-N05 | code-r SF | `guards.ts:79` catch-all swallows non-28000 errors |
| S1-N06 | code-r SF | `handleError` drops Error.cause |
| S1-N07 | code-r SF | `confirm/route.ts` VALID_OTP_TYPES re-created per request |
| S1-N08 | code-r SF | `redirect-by-role.ts:18-21` manual Promise.race -> AbortSignal.timeout |
| S1-N09 | code-r SF | `server-actions.ts:42-46` logAuthEvent silently returns on invalid input |
| S1-N10 | code-r SF | `_layout.tsx:79` Slot renders before useEffect router.replace -> flash |
| S1-N11 | code-r SF | `proxy.ts:108-118` touch_user_activity void+then -> use .catch |
| S1-N12 | code-r SF | `error/page.tsx` ERROR_MESSAGES keyed by literal Supabase string (brittle) |
| S1-N13 | code-r SF | `anon.ts` createAnonServerClient fresh per call (no memoize) |
| S1-N14 | perf-r P1#2 | resolveRedirectByRole RPC blocking on critical path (JWT claim hook ideal) |
| S1-N15 | perf-r P1#3 | requireActiveUser second getClaims() in error path |
| S1-N16 | perf-r P2#5 | loading.tsx skeleton mismatch -> CLS |
| S1-N17 | perf-r P3#7 | useProfile STABLE 5min for is_active (server guard exists) |
| S1-N18 | frontend-r P1#4 | sign-up-success orphaned route copy mismatch |
| S1-N19 | frontend-r P1#5 | loading.tsx aria-busy missing |
| S1-N20 | frontend-r P1#6 | sign-up-success page CardTitle vs sr-only h1 copy mismatch |
| S1-N21 | frontend-r P1#7 | `react-hooks/refs` invalid eslint disable comment |
| S1-N22 | frontend-r P2#4 | "Login" verb -> "Log in" + "Logging in..." -> "Signing in..." |
| S1-N23 | edge-r #17 | Magic link 429 enumeration (documented trade-off) |
| S1-N24 | security-r | `recordConsent` x-forwarded-for trust (non-Vercel forks need SOP) |
| S1-N25 | security-r | `additional_redirect_urls` allowlist SOP for fork-guide |
| S1-N26 | mobile-r N1 | auth-context catch swallows error sin reportError |
| S1-N27 | mobile-r N2 | RECOVERY_EVENT_TIMEOUT_MS magic number |
| S1-N28 | mobile-r N3 | Supabase identities-length heuristic open question |
| S1-N29 | db-r P1 | log_app_event/log_security_event also use weaker inline check (review next slice) |

## Codification artifacts to create in Slice 8

### Standards nuevos
- [ ] `agent-os/standards/supabase/rls-insert-update-parity.md` (gap conocido, citado en CLAUDE.md inviolable; ahora con exemplares en profiles)
- [ ] `agent-os/standards/supabase/global-client-prohibition.md` (gap conocido)
- [ ] `agent-os/standards/supabase/five-client-reference.md` (gap conocido)
- [ ] `agent-os/standards/global/password-policy-copy.md` (SSoT para PASSWORD_RULES-derived strings)
- [ ] `agent-os/standards/global/trust-forwarded-headers.md` (non-Vercel forks)
- [ ] `agent-os/standards/supabase/recovery-session-verification.md`
- [ ] `agent-os/standards/supabase/mobile-recovery-detection.md` (amr claim)
- [ ] `agent-os/standards/supabase/proxy-network-resilience.md`
- [ ] `agent-os/standards/supabase/otp-confirm-redirect-by-type.md`
- [ ] `agent-os/standards/supabase/post-signup-consent-binding.md`
- [ ] `agent-os/standards/supabase/mobile-oauth-callback-race.md`
- [ ] `agent-os/standards/supabase/anti-enumeration-timing.md`
- [ ] `agent-os/standards/supabase/signup-duplicate-detection.md`
- [ ] `agent-os/standards/supabase/logout-failure-handling.md`
- [ ] `agent-os/standards/database/rpc-timeout-strategy.md`
- [ ] `agent-os/standards/frontend/react-handler-unmount-guard.md`
- [ ] `agent-os/standards/frontend/mobile-supabase-client-pattern.md`
- [ ] `agent-os/standards/global/auth-error-message-source.md`

### Standards amendments
- [ ] `supabase/realtime-by-default.md` -> "Exempt patterns" section (auth.onAuthStateChange built-in subscription)
- [ ] `supabase/realtime-cleanup.md` -> cross-ref web sign-up + mobile auth context required handling
- [ ] `supabase/audit-log-rpc.md` -> "Canonical role gate via assert_internal_role" + verification grep
- [ ] `frontend/mobile-auth-flow.md` -> AuthGate early-return; OAuth in-flight flag; Universal Links over custom scheme prod; no router.replace from screens
- [ ] `global/server-actions-security.md` -> sec-fetch-site check + Origin-must-be-present (reject both-null)
- [ ] `global/auth-ux-copy.md` -> rate-limit responses identical for known/unknown emails; create new if missing
- [ ] `global/redirect-security.md` -> never-allow list de auth routes + Unicode normalization
- [ ] `global/error-sanitization.md` -> logs must not embed verbatim third-party error strings
- [ ] `frontend/accessibility-baseline.md` -> CardTitle is `<div>` gotcha; require asChild or sr-only h1
- [ ] `frontend/accessibility-wcag-22.md` -> aria-atomic anti-pattern on live region lists; live regions inside progressbar prohibited

### ADRs nuevos
- [ ] OAuth PKCE explicit en native client (locks decision; ports to all forks)
- [ ] CSRF three-layer defense (Origin + Referer + sec-fetch-site)
- [ ] Auth redirect URL allowlist for prod (no `/**` wildcards)
- [ ] Password policy dual SSoT (validate-password.ts + config.toml)
- [ ] Logout endpoint CORS fail-open rationale
- [ ] Proxy network resilience: fail-closed vs fail-open policy
- [ ] Hash-flow recovery security model (verification before unlock)
- [ ] Anti-enumeration vs rate-limit visibility trade-off
- [ ] Mobile OAuth callback session-binding pattern
- [ ] Central onAuthStateChange listener pattern

### Rules nuevos / amendments
- [ ] `~/.claude/rules/proxy-public-routes-no-descendants.md` (edit-time gate)
- [ ] `~/.claude/rules/mobile-auth-pattern.md` amend con "Lazy supabase client in handlers, not module-scope"

### Inventory updates
- [ ] `docs/architecture/technical-inventory/db-functions.md` -> add missing entries: `admin_update_user_profile`, `broadcast_admin_users_change`, `broadcast_app_settings_change`, `broadcast_audit_log_insert`, `broadcast_legal_pages_change`, `broadcast_profile_change`, `get_alert_email`, `get_notification_flag`, `get_notification_flags`, `get_security_definer_grants`, `update_notification_flag`, `set_audit_user`, `set_updated_at`
- [ ] `docs/architecture/technical-inventory/auth-flows.md` (nuevo) -> document 8 web auth routes + 7 mobile auth screens + AUDIT_ACTIONS coverage + per-route validateRedirectUrl invocation

### CHANGELOG entries
- [ ] Security/Fixed: PKCE flowType explicit en native client (mobile OAuth correctness)
- [ ] Security/Fixed: Password policy copy alignment (6 vs 8 char divergence)
- [ ] Security/Fixed: PUBLIC_ROUTES descendant trap (moved single-page routes to PUBLIC_FILES)
- [ ] Security/Fixed: profiles RLS INSERT policy + UPDATE invariant lock
- [ ] Security/Fixed: auto_create_profile EXCEPTION block + log_event
- [ ] Security/Fixed: log_* RPC role gate via assert_internal_role
- [ ] Security/Fixed: onAuthStateChange listeners handle TOKEN_REFRESHED + SIGNED_OUT + USER_UPDATED
- [ ] A11y/Fixed: missing h1 on forgot-password + update-password
- [ ] A11y/Fixed: aria-atomic anti-pattern on password requirements
- [ ] A11y/Fixed: OAuth error live region
- [ ] A11y/Fixed: touch target 44x44 on toggle buttons

## Security findings (slice 2)

> Output of security-reviewer (slice 2) ran against RLS + RPC + migrations in worktree `review-slice-2-rls-db`.
> Scope: 4 migrations (1 squashed baseline 4897 LOC + 3 hardening migrations), 1 errors.ts allowlist.
> Verdict: 2 critical, 4 should-fix, 2 nice-to-have. All P0 controls VERIFIED. No raw secrets, no destructive ops. Solid foundation, sharpening edges.

### Critical (P0)

| ID | Severity | File:Line | Description | Recommended fix |
|---|---|---|---|---|
| SEC-S2-001 | critical | supabase/migrations/20260519195650_squashed_baseline.sql:3123-3146 (profiles table) | profiles table has NO length CHECK constraint on first_name/last_name/avatar_url/timezone. A client doing direct `.from('profiles').update({first_name: ...})` with a 10MB string passes RLS (own row), passes `protect_profile_fields` (those columns are not protected), and stores unbounded text. update_my_profile RPC validates 2-100 chars but is bypassable via direct `.from()`. DoS + bloat vector. CLAUDE.md says "never trust frontend"; the table itself has no defense. | Add table CHECK: `CHECK (char_length(first_name) <= 100 AND char_length(last_name) <= 100 AND char_length(avatar_url) <= 2048 AND char_length(timezone) <= 100)`. Mirror the validation in update_my_profile so frontend cannot bypass via direct .from(). Should be a forward migration. |
| SEC-S2-002 | critical | supabase/migrations/20260519195650_squashed_baseline.sql:587-655 (create_user_file) | create_user_file does NOT validate that p_storage_path starts with `{auth.uid()}/`. A caller can register a user_files metadata row claiming a storage_path of `someone-else-uid/leaked-file.pdf`. Storage RLS prevents actual binary access, but the metadata pointer can be used to (a) confuse downstream code that assumes ownership-by-row, (b) bypass `confirm_user_file`/`soft_delete_user_file` ownership checks if any downstream RPC trusts user_files.user_id without re-checking storage path. Defense-in-depth gap; CLAUDE.md "RLS INSERT/UPDATE parity" applies to metadata-storage consistency too. | Add: `IF p_storage_path !~ ('^' \|\| v_uid::text \|\| '/') THEN RAISE EXCEPTION 'storage_path must start with caller uid';` (also enforce on confirm_user_file and soft_delete_user_file). Standard: storage-metadata-uid-prefix-binding. |

### Should-fix

| ID | Severity | File:Line | Description | Recommended fix |
|---|---|---|---|---|
| SEC-S2-003 | should-fix | supabase/migrations/20260519195650_squashed_baseline.sql:4848 (Authenticated users can view avatars policy) | "Authenticated users can view avatars" allows ANY authenticated user to SELECT ANY avatar object. Cross-org info leak: a free-tier user can fetch avatars of users in other orgs. Filename is `{uid}/avatar.webp` (opaque), but listing the bucket reveals all UIDs that uploaded. Forks shipping multi-tenant apps inherit this. | Either (a) restrict to same-org via storage policy joining profiles.organization_id, or (b) document as intentional template behavior in supabase-foundation.md + add fork-guide entry "Avatars are visible to all authenticated users by default; restrict for stricter tenancy". Defer to fork; severity should-fix in template, critical for fintech/healthcare forks. |
| SEC-S2-004 | should-fix | supabase/migrations/20260519195650_squashed_baseline.sql:4844 ("Anyone can view app assets" policy) | Policy has NO `TO` role clause, so it applies to PUBLIC (anon + authenticated). The bucket is "app-assets" (logos, marketing images), intentionally public. Consistent with shared assets, but breaks the convention of explicit role scoping set by the post-squash hardening migration for avatars. | Re-issue with `TO authenticated, anon` (explicit). Matches the iter-11 cleanup intent. Standard: `supabase/storage-policy-explicit-role-clause.md`. |
| SEC-S2-005 | should-fix | supabase/migrations/20260519195650_squashed_baseline.sql:2739-2753 (update_user_app_role bypass) | `set_config('app.bypass_columns', 'app_role', true)` uses `is_local=true` (transaction-local) — correct. But the function does NOT wrap the UPDATE in a BEGIN/EXCEPTION block. If a future migration adds a trigger after `protect_profile_fields` that raises (e.g., a new audit trigger), the bypass GUC survives until transaction end and could leak into a subsequent statement in the same transaction (e.g., a downstream `log_audit_event` PERFORM doing a chained UPDATE). | Wrap UPDATE in BEGIN/EXCEPTION block and explicitly reset bypass in the EXCEPTION handler. Or use a SAVEPOINT pattern. Standard: `supabase/security-definer-trigger-bypass.md` (amend with exception handling). |
| SEC-S2-006 | should-fix | supabase/migrations/20260519195650_squashed_baseline.sql:1645-1657 (immutable_unaccent) | `immutable_unaccent` is declared SECURITY DEFINER (line 1646 implied) wrapping `extensions.unaccent`. The body is a single SELECT, but it's marked IMMUTABLE — meaning the planner can call it during index builds and policy evaluation. If a future migration drops/replaces the function, indexes break silently. The SECURITY DEFINER is unnecessary for a SQL pass-through. | Drop SECURITY DEFINER; declare as SECURITY INVOKER (the default). The extensions schema is on the search_path. Audit any functional GIN indexes that depend on it before applying. |

### Nice-to-have

| ID | Severity | File:Line | Description | Recommended fix |
|---|---|---|---|---|
| SEC-S2-007 | nice-to-have | supabase/migrations/20260519195650_squashed_baseline.sql:3235-3245 (user_activity table) | user_activity has RLS ENABLED but NOT FORCE ROW LEVEL SECURITY. All other public tables consistently use FORCE. The asymmetry is unintentional (touch_user_activity is SECURITY DEFINER, so service_role/superuser doesn't need to bypass). | Add `ALTER TABLE ONLY "public"."user_activity" FORCE ROW LEVEL SECURITY;` for convention parity. Zero functional change. |
| SEC-S2-008 | nice-to-have | packages/db/src/errors.ts:35-46 | ERROR_MESSAGES includes "28000" (session expired) and "PGRST301" (db timeout). Both are correctly user-facing. But the allowlist does NOT include the `protect_profile_fields` error message "Cannot change <column>" raised with errcode 42501. A direct `.from('profiles').update({app_role: ...})` from client returns the raw plpgsql message via Postgrest, which `handleError` then sanitizes to FALLBACK_MESSAGE (correct), but loses the actionable signal "you tried to change a protected column". | Either (a) accept the FALLBACK route (current behavior, safe), or (b) add a sanitized "This action is not permitted." mapped to 42501 in ERROR_MESSAGES (which already exists: "You don't have permission to perform this action."). Already covered by existing 42501 entry. No change needed; documented for future awareness. |

### Positive observations (P0 controls VERIFIED, do not regress)

- All 39 SECURITY DEFINER functions have explicit `SET search_path` (`pg_temp, pg_catalog, public` or empty `''`). No CVE-2018-1058 surface.
- All 8 internal-only log RPCs have explicit `REVOKE EXECUTE FROM anon, authenticated` in post-squash hardening migration (lines 35-49). Iter-9 regression is fully patched.
- All 5 `broadcast_*` functions use `realtime.send(..., private => true)`. realtime.messages SELECT policies "Admin realtime topics" + "Profile topic owner only" are re-issued in post-squash hardening (lines 67-85). Two-layer authorization confirmed per `supabase/realtime-broadcast-hardening.md`.
- `assert_internal_role()` fails closed on NULL: explicit allowlist of (service_role, supabase_admin, postgres), with opt-in `'none'` for seeds. NULL-bypass class of bug eliminated.
- `protect_profile_fields` uses per-column GUC-based bypass (`app.bypass_columns`), eliminating "one toggle opens everything". service_role still has unconditional bypass (intentional for direct DB ops).
- Slice-1 hardening migration (20260522182446) explicitly closes the inline NULL-bypass in log_audit_event/log_email/log_integration_event by swapping to canonical `assert_internal_role(p_allow_direct => true)`.
- profiles has explicit `profiles_insert WITH CHECK (false)` (slice-1 hardening), forcing all inserts through auto_create_profile trigger.
- auto_create_profile wrapped in EXCEPTION block with structured log_event call before RE-RAISE (preserves transactional consistency: no ghost users without profiles).
- No destructive operations (DROP TABLE/COLUMN/TRUNCATE) in any migration. All forward-only and idempotent.
- Storage policies for `files` and `temp` buckets correctly use `(storage.foldername(name))[1] = auth.uid()::text` for ownership.
- All RPCs that mutate user-owned data use `IS NULL THEN RAISE EXCEPTION 'Not authenticated'` (28000) as first line: record_consent, register_push_token, update_my_profile, update_my_organization_name. Anti-enumeration consistent.
- RLS policies use the `(SELECT auth.uid())` subselect optimization for performance (cached per query).
- Auth allowlist (`packages/db/src/errors.ts:82-86 USER_FACING_MESSAGES`) is closed-set: only mapped messages reach UI. Defense-in-depth against future hook regressions per ADR-0090.

### Codification artifacts to create in Slice 8

- [ ] Standard `agent-os/standards/supabase/storage-metadata-uid-prefix-binding.md` (SEC-S2-002): every RPC writing to user_files MUST validate `storage_path` starts with `auth.uid()::text || '/'`.
- [ ] Standard `agent-os/standards/supabase/table-level-length-constraints.md` (SEC-S2-001): every user-mutable text column MUST have a table CHECK matching the RPC validator. RPC validation is necessary but not sufficient.
- [ ] Standard `agent-os/standards/supabase/storage-policy-explicit-role-clause.md` (SEC-S2-004): every storage.objects policy MUST declare `TO authenticated` or `TO authenticated, anon` explicitly. PUBLIC (no role clause) is an anti-pattern even when intentional.
- [ ] Standard amend `supabase/security-definer-trigger-bypass.md` (SEC-S2-005): add "Exception-safe bypass" section. Every set_config('app.bypass_columns', ...) MUST be guarded by EXCEPTION block that resets the GUC.
- [ ] Standard `agent-os/standards/supabase/cross-org-storage-visibility.md` (SEC-S2-003): document avatar policy as intentional template-level visibility, with fork-guide for stricter tenancy.
- [ ] ADR: SECURITY DEFINER convention for SQL pass-throughs (SEC-S2-006). Default to INVOKER unless explicit role-escalation justification.
- [ ] CHANGELOG/Security/Fixed: profiles table length constraints (SEC-S2-001).
- [ ] CHANGELOG/Security/Fixed: create_user_file storage_path UID-prefix binding (SEC-S2-002).

## Code findings (slice 2)

> Output of code-reviewer (slice 2). Scope: packages/db/src/*.ts (errors, client web/native, storage), 4 migrations (squashed baseline + 3 hardening), CONTEXT.md domain vocabulary, db-functions inventory.
> Verdict: 0 critical, 4 should-fix, 3 nice-to-have. Solid surface; deltas come from sibling-drift gaps where slice-1 only closed 3 of 4 instances and the squashed dump regressed 2 conventions (FORCE RLS, response-envelope key).

### Should-fix (sibling drift + envelope drift + protocol noise)

| ID | Severity | File:Line | Description | Recommended fix |
|---|---|---|---|---|
| CODE-S2-001 | should-fix | supabase/migrations/20260519195650_squashed_baseline.sql:398-410 (bulk_insert_notifications) | Sibling drift of C06 fix. slice1_auth_hardening migration explicitly identified the inline `current_setting('role', true) IS NOT NULL AND ... NOT IN (...)` pattern as a NULL-bypass and swapped 3 of 4 functions (log_audit_event, log_email, log_integration_event) to `assert_internal_role(p_allow_direct => true)`. `bulk_insert_notifications` (line 406-409) still has the same vulnerable pattern. Defense-in-depth is currently intact via REVOKE EXECUTE FROM anon, authenticated (post_squash_security_hardening.sql:45), so exploitation requires a future grant regression. But the inline NULL-bypass class is the exact regression vector C06 explicitly closed. Half-applied fixes appear done but compound silently. Per `agent-os/standards/global/sibling-drift.md`. | Replace lines 405-410 with `PERFORM public.assert_internal_role(p_allow_direct => true);` matching the C06 pattern. Forward migration. Update comment on the function: drop the inline-check rationale (now obsolete). |
| CODE-S2-002 | should-fix | supabase/migrations/20260519195650_squashed_baseline.sql:756-963 (get_admin_audit_logs) | Response envelope drift. The cursor-paginated RPC returns `{data, has_more, next_cursor, total_count}` but the canonical envelope per `agent-os/standards/supabase/response-envelope.md` is `{data, has_more, next_cursor, total?}` (no `_count` suffix). Sibling offset RPCs in the same baseline (`get_admin_users`, `get_organization_members`, `get_my_notifications`) all correctly use `total`. Cross-feature inconsistency forces consumers to remember which key for which RPC, defeating the SSoT purpose of the envelope standard. The CR-1 rule in code-review SKILL explicitly calls out `total_count → should be total` as a critical-drift signal when 2+ list RPCs in the same project ship different envelopes. | Rename the JSON key at line 961 from `'total_count', v_total_count` to `'total', v_total_count`. Update the consumer hook (`packages/hooks/src/use-admin-audit-logs.ts` per the function comment) in the same commit. Forward migration via CREATE OR REPLACE FUNCTION; type-gen regen post-apply. |
| CODE-S2-003 | should-fix | supabase/migrations/20260519195650_squashed_baseline.sql:3030-3050 (legal_pages table) | FORCE RLS consistency drift (CR-2 of code-review SKILL). 11 of 12 public-schema user-data tables use `ALTER TABLE ONLY ... FORCE ROW LEVEL SECURITY` (app_settings, analytics_events, audit_logs, email_logs, integration_logs, notifications, organizations, profiles, push_tokens, system_logs, user_consents, user_files). Only `legal_pages` and `user_activity` are missing FORCE. legal_pages writes go through `upsert_legal_page` SECURITY DEFINER which is admin-gated, so the postgres-role bypass is benign today; but a future direct psql migration or seed could SELECT/UPDATE legal_pages without the published+deleted_at filter, returning unpublished drafts. Single outlier indicates posture drift, not an intentional exception. | Add `ALTER TABLE ONLY "public"."legal_pages" FORCE ROW LEVEL SECURITY;` (and also for `user_activity` per SEC-S2-007 nice-to-have). Forward migration. Zero functional change for the runtime path. |
| CODE-S2-004 | should-fix | packages/db/src/errors.ts:124-127 (isZodError shape detection) | Shape-only Zod detection accepts ANY object with `name === "ZodError"` and array `issues`, including a non-Error plain object (and the test suite at packages/db/__tests__/errors-zod-sanitization.test.ts:91-97 confirms this is intentional). The handleError fallback at line 152 then `Object.assign(new Error("ZodError"), err)`s a forged object into a fresh Error before reporting. This is a defense-in-depth shape coupling: any caller that builds an error shape with `name: "ZodError"` and `issues: []` triggers the generic "Invalid input" path even if the upstream is not Zod. Low blast radius (the worst case is a slightly worse error message), but the contract is fragile: it pins behavior to Zod's internal naming. If Zod ever renames the error to `ZodErrorV4` or adds new branded discriminators, the detection silently falls through to the FALLBACK path. | Either (a) accept the fragility and add a code comment naming Zod version assumption (`zod >= 3.x`), or (b) hard-bind by importing Zod's `ZodError` constructor (cost: adds zod as a dep on @pareto/db). Option (a) is the Pareto call (current behavior is correct and tested); document the version coupling in a comment above isZodError so a Zod upgrade triggers re-verification. |

### Nice-to-have (consistency + verbosity)

| ID | Severity | File:Line | Description | Recommended fix |
|---|---|---|---|---|
| CODE-S2-005 | nice-to-have | supabase/migrations/20260519195650_squashed_baseline.sql:1640-1657 (immutable_unaccent) | Shallow module / pass-through wrapper concern (F3 software-fundamentals). The function is a single-line `SELECT extensions.unaccent($1)` wrapped to provide an IMMUTABLE marker (required for GIN index expressions). The wrap is justified: `extensions.unaccent` is STABLE not IMMUTABLE, so the wrapper IS depth (provides a real guarantee the underlying function doesn't). Flagged for the reviewer record: this is a CORRECT shallow wrapper. The deletion-test would surface "GIN indexes break" → wrapper stays. Cross-ref SEC-S2-006 (separate issue: drop SECURITY DEFINER). | No change to body. If SEC-S2-006 (drop SECURITY DEFINER) is applied, leave the IMMUTABLE STRICT PARALLEL SAFE markers untouched — they are the leverage. |
| CODE-S2-006 | nice-to-have | packages/db/src/errors.ts:24-31 (reportError try/swallow) | Try/swallow comment is 3 lines of plpgsql-equivalent verbosity (F6 software-fundamentals): "Observability is best-effort: a throwing reporter (Sentry not yet flushed, PostHog buffer full, etc.) must NOT replace the real error message that bubbles to the user via handleError/toAppError downstream." This restates what the code does. The WHY (don't nest a reporter failure into the caller's error path) IS valuable and the inner comment captures it. The outer comment block is restating. | Collapse the outer 3-line comment into 1 line: `// Best-effort: a throwing reporter must not break the caller's error path.` Drop the parenthetical SDK list (already implicit). The inner `// swallow` comment is sufficient. |
| CODE-S2-007 | nice-to-have | docs/architecture/technical-inventory/db-functions.md (multiple rows) | Stale source references. ~30 rows cite `supabase/migrations/20260519015130_squashed_baseline.sql` (an OLD baseline timestamp) but the actual file in the worktree is `20260519195650_squashed_baseline.sql` (different timestamp, post-correction). Inventory references won't grep to the actual file. Not a security/correctness issue, but it breaks the DAC contract: inventory must point to a real file. Pre-existing pre-iter-11; surfaced here because the slice-2 review re-read the inventory. | Bulk-rename `20260519015130_squashed_baseline.sql` → `20260519195650_squashed_baseline.sql` across `docs/architecture/technical-inventory/db-functions.md` (and triggers.md, edge-functions.md if same drift). Verify with grep that no other path references the old timestamp. |

### Positive observations (do not regress)

- **Software fundamentals (F2 terminology):** plpgsql code uses CONTEXT.md vocabulary correctly. `User`, `Profile`, `App Role`, `Org Role`, `Organization`, `Audit Log`, `App Settings`, `Legal Page`, `Notification`, `User Consent` all map to table/column names without overloaded synonyms. No "member" used as a Profile synonym anywhere (slug `'org-' || gen_random_uuid()` in auto_create_profile is intentional, not a member ref).
- **F3 deep modules:** RPCs have small interfaces (one verb, named params with defaults) and complex implementations (auth + validation + audit + business invariants). `update_member_role` is the canonical example: 5 invariants (auth, role enum, self-change, owner-only-promotes-owner, last-owner guard) behind a 3-param interface. Deep.
- **F4 interface = test surface:** `errors-zod-sanitization.test.ts` tests `handleError` only — never touches `_reporter`, `USER_FACING_MESSAGES`, or internal `isZodError`. The shape-only test at line 91-97 verifies the public contract, not the implementation.
- **F5 small steps:** 3 hardening migrations in slice-1 + iter-11 each do one concern (storage hardening, post-squash REVOKE/policy re-issue, C04+C05+C06 auth hardening). Each phase atomic (2-3 DDL changes). No mega-migrations.
- **Dev principles DRY (extract at 3):** `assert_internal_role(p_allow_direct)` is the canonical pattern, used 8 times (log_event, log_audit_event, log_email, log_integration_event, log_analytics_event, create_notification, delete_stale_push_tokens, get_push_tokens_for_users). Extraction was right and justified (the inline pattern + NULL-bypass was the failure mode that triggered C06).
- **KISS:** RPCs use CASE WHEN/COALESCE/NULLIF for conditional updates instead of dynamic SQL. No clever CTEs where plain JOINs work. `get_admin_users` ORDER BY uses CASE expressions for direction+column (4 axes × 2 directions = 8 CASE branches): verbose but readable and avoids dynamic SQL injection surface.
- **YAGNI:** No vestigial functions (every RPC has documented consumer). `get_security_definer_grants()` exists solely for the security test suite (line 1612 comment) — justified by F4 (interface = test surface).
- **Guard clauses:** Every SECURITY DEFINER RPC starts with auth/admin/role check then validates inputs then mutates. `confirm_user_file` is the canonical case: 7 guard clauses (auth, file_id present, entity_type present, entity_id present, entity_type allowlist, ownership, conflict state) before the UPDATE. Fail-fast pattern.
- **Idempotency:** `confirm_user_file` returns `was_idempotent` flag on re-confirm of same entity. `mark_notification_read` is idempotent by design (no error if already read or owned by another). `deactivate_user`/`reactivate_user` return `{status: 'no_change'}` on no-op.
- **TOCTOU race protection:** `is_last_active_admin` uses `FOR UPDATE` to lock admin rows before count (line 1700). `upsert_legal_page` uses `FOR UPDATE` for the expected_updated_at concurrency check (line 2878). Correct.
- **Comments explain WHY:** post_squash_security_hardening.sql opens with a 3-section comment block explaining what `supabase db dump` doesn't preserve and why each re-assertion is needed. storage_hardening.sql explains why composite partial index replaces single-column. slice1_auth_hardening.sql explains the C04/C05/C06 mapping to the security audit. All migration comments justify, not narrate.
- **Errors.ts allowlist closure:** USER_FACING_MESSAGES = `{FALLBACK} ∪ ERROR_MESSAGES.values ∪ AUTH_ERROR_MESSAGES.values`. Anything not in the set is replaced with FALLBACK. Closed set + tested + ADR-0093 documents the invariant.
- **Platform split:** client.web.ts (`createBrowserClient` + ssr cookies) and client.native.ts (`createSupabaseClient` + expo-secure-store + explicit PKCE + autoRefreshToken). Platform-specific concerns isolated. PKCE comment at client.native.ts:58-62 explains the supabase-js v2 default trap (implicit flow on createClient, PKCE only via createBrowserClient) — preserved knowledge.
- **Realtime: 5 broadcast functions + matching topic ACL policies + private=true on every send.** Two-layer authorization confirmed (already noted in slice-2 security findings).
- **Migration safety:** all 3 hardening migrations are forward-only and idempotent (CREATE OR REPLACE FUNCTION, IF NOT EXISTS, DROP POLICY IF EXISTS before CREATE). No DESTRUCTIVE ops, no NOT NULL adds, no DROP COLUMN.

### Codification artifacts (slice 8)

- [ ] Standard `agent-os/standards/global/sibling-drift.md` amend with bullet: "When a slice fixes pattern X in N-1 of N occurrences, the Nth must either be fixed in the same slice OR have an explicit code comment naming the slice that closed it and why this site is exempt (e.g., already REVOKEd, different threat model). Half-applied is a flag." (CODE-S2-001 lesson)
- [ ] Rule `~/.claude/rules/response-envelope-key-drift.md` (path-scoped to supabase/migrations/**/*.sql): when a new RPC returns `total_count`, `next`, `items`, or any envelope key not in {data, total, page, page_size, total_pages, has_more, next_cursor}, surface critical drift flag pointing to `agent-os/standards/supabase/response-envelope.md`. (CODE-S2-002 lesson)
- [ ] Standard amend `agent-os/standards/supabase/rls-pragmatic.md`: add "FORCE RLS consistency" section. When ≥80% of public-schema user-data tables use FORCE and a new table omits it, the new table needs explicit justification in a SQL comment OR add FORCE. (CODE-S2-003 lesson, sibling of CR-2 in code-review SKILL)
- [ ] CHANGELOG/Fixed: bulk_insert_notifications role-gate canonicalization (CODE-S2-001).
- [ ] CHANGELOG/Fixed: get_admin_audit_logs envelope key rename total_count → total (CODE-S2-002; consumer hook update in same commit).
- [ ] CHANGELOG/Fixed: legal_pages + user_activity FORCE ROW LEVEL SECURITY parity (CODE-S2-003 + SEC-S2-007).

## DB findings (slice 2)

> Output of db-reviewer ran against worktree `feat/review-slice-2-rls-db`.
> Scope: 4 migrations (squashed baseline 4897 LOC + 3 forward hardening). Focused on RPC query patterns, index coverage, response envelopes, migration safety, realtime DB plumbing, DRY across RPCs.
> Note: code-reviewer and security-reviewer already covered some overlap (CODE-S2-002 = S2-DB-C02; SEC-S2-007 = peer of S2-DB-S03). Findings below are additive on the data-layer angle (query plans, indexes, function semantics).
> Verdict: APPROVE WITH FIXES. 1 critical (additive) + 6 should-fix + 4 nice-to-have.

### Critical (P0)

| ID | File:Line | Description | Action |
|---|---|---|---|
| S2-DB-C01 | `supabase/migrations/20260519195650_squashed_baseline.sql:891-903` + 832-836 | `get_admin_audit_logs` profile-search predicates use raw `ILIKE` on `profiles.first_name/last_name/email`. The 3 GIN trigram indexes on profiles (baseline lines 3453-3461) are FUNCTIONAL indexes on `immutable_unaccent(col)`. A raw `ILIKE` predicate cannot use a functional GIN index: planner falls back to Seq Scan on profiles for every audit search. Hot path. Both the COUNT branch (832-836) and the data fetch (897-902) have the gap. Compare to `get_admin_users:1050-1052` which uses the correct wrapper. Standard violation: `database/accent-insensitive-search`. | Wrap profiles predicates with `public.immutable_unaccent(col) ILIKE '%' \|\| public.immutable_unaccent(v_safe_search) \|\| '%'` in both branches. Mirrors the pattern already in `get_admin_users`. |

### Should-fix (P1)

| ID | File:Line | Description | Action |
|---|---|---|---|
| S2-DB-S01 | `supabase/migrations/20260519195650_squashed_baseline.sql:3578-3713` (FK constraints) vs index block 3393-3505 | Missing FK indexes on audit-FK columns. Affected: `app_settings` (created_by, updated_by, deleted_by), `legal_pages` (3), `notifications` (created_by, updated_by), `organizations` (3), `profiles` (created_by, updated_by, deleted_by, deactivated_by), `user_consents` (created_by), `user_files` (3). Total: 19 missing FK indexes. PostgreSQL does NOT auto-create FK indexes. Impact: `DELETE FROM auth.users WHERE id = X` triggers Seq Scan on every FK table to enforce `ON DELETE SET NULL`. With ~10K users + 7 tables this can exceed 30s. Also breaks JOIN performance in `upsert_legal_page:2906-2914` (joins profiles on `updated_by`). Standard: `database/fk-strategy`. | Add `CREATE INDEX idx_{table}_{column} ON public.{table}({column}) WHERE {column} IS NOT NULL;` per FK. Partial form keeps size small. |
| S2-DB-S02 | `supabase/migrations/20260519195650_squashed_baseline.sql:756-964` (`get_admin_audit_logs`) | Mixed offset+cursor anti-pattern: function accepts `p_cursor` (cursor) but ALSO computes `total_count` (offset metric). Cursor pagination exists to avoid O(N) count cost; computing it defeats the purpose. The reltuples estimate hedges (line 794-799) but encourages UIs to render "Page X of Y" on a cursor RPC. Pairs with CODE-S2-002 (envelope key drift); db-reviewer angle is the semantic mismatch, not just the key name. Standard: `database/cursor-pagination`. | If `total_count` must stay, rename to `estimated_total` AND document "reltuples estimate, may be off by ±20%" in the function comment + UI contract. Or drop the count entirely (cursor purity). |
| S2-DB-S03 | `supabase/migrations/20260519195650_squashed_baseline.sql:1646-1648` (`immutable_unaccent`) | Function declared `IMMUTABLE STRICT PARALLEL SAFE` but `extensions.unaccent()` depends on dictionary files (not truly immutable). Postgres allows the lie via the wrapper. If the dictionary changes (extension upgrade, `unaccent.rules` edit), the 4 functional GIN indexes (`idx_profiles_email_trgm`, `_first_name_trgm`, `_last_name_trgm`, `idx_audit_logs_action_trgm` etc.) silently return wrong results until REINDEX. Known idiom but lacks safety comment + upgrade SOP. | Add upgrade-time REINDEX warning in function comment; add SOP `database/unaccent-dictionary-upgrade.md` to standards. |
| S2-DB-S04 | `supabase/migrations/20260519195650_squashed_baseline.sql:266-394` (5 broadcast functions) | `SET search_path TO ''` (empty) on 5 broadcast trigger functions, vs canonical `'pg_temp', 'pg_catalog', 'public'` used everywhere else. Empty works because pg_catalog is auto-searched, but breaks convention. Standard `database/function-security` mandates `pg_temp` first to block temp-object hijacking; empty achieves the same implicitly but is inconsistent. Future devs editing one of these may add a reference to a non-pg_catalog identifier that fails at runtime. | Standardize to `SET search_path TO 'pg_temp', 'pg_catalog'` on all 5 broadcasts (no `public` needed since only `realtime.send` and pg_catalog are referenced). |
| S2-DB-S05 | `supabase/migrations/20260519195650_squashed_baseline.sql:1680-1710` (`is_last_active_admin`) | `FOR UPDATE` on every active admin row to prevent TOCTOU is correct but acquires row-level locks on ALL active admins per call. Called inside `deactivate_user:692`. Two admins deactivating concurrently serialize. For low admin count this is fine; forks with 100+ admins get a serialization point. Lock is broader than needed: rows are locked but never updated. | Switch to `FOR NO KEY UPDATE` (weaker lock, sufficient for count). Document semantics in function comment. |
| S2-DB-S06 | `supabase/migrations/20260519195650_squashed_baseline.sql:1062-1090` (`get_admin_users` ORDER BY) | 9 nested CASE expressions for sort_dir × sort_by. Known plpgsql limitation (no dynamic ORDER BY without EXECUTE). Compiles to a tree the planner cannot use for index sort: even sorting by `created_at` falls back to in-memory sort. Forks scaling to 100K profiles will see slow sorts. The columns are validated whitelist (lines 1001-1006) so EXECUTE with quote_ident would be safe. | Document trade-off in standard `database/dynamic-sort-pagination`. Defer migration to EXECUTE until perf complaint (current scale OK). |

### Nice-to-have (P2)

| ID | File:Line | Description | Action |
|---|---|---|---|
| S2-DB-N01 | `supabase/migrations/20260519195650_squashed_baseline.sql:2199-2207` (`register_push_token` prune) | `DELETE ... WHERE id NOT IN (SELECT id ... LIMIT 10)`. `NOT IN` with subquery is a known footgun: if any subquery `id` is NULL, NOT IN returns empty set silently. Here `push_tokens.id` is PK (NOT NULL) so safe; but pattern propagation risks. Standard `database/query-anti-patterns` recommends NOT EXISTS. | Migrate to `NOT EXISTS (SELECT 1 FROM (... LIMIT 10) keep WHERE keep.id = pt.id)` for pattern hygiene. |
| S2-DB-N02 | `supabase/migrations/20260519195650_squashed_baseline.sql:3123-3146` (profiles table def) | `profiles.email` is NOT NULL with unique index, but no CHECK constraint validating format (length, lowercase, `@` presence). App-layer Zod covers it, but a malformed `auth.users.email` propagated by Supabase triggers a successful `auto_create_profile` insert. Defense-in-depth gap. | Add `CHECK (email = lower(email) AND position('@' in email) > 1 AND length(email) <= 320)` (RFC 5321 max). |
| S2-DB-N03 | `supabase/migrations/20260519195650_squashed_baseline.sql:2912-2914` (`upsert_legal_page`) + similar in get_legal_page / get_all_legal_pages | DRY drift: `updated_by_name` derived as `COALESCE(NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.email)` repeats 3+ times. Per dev-principles DRY §3 (extract at 3+), should be a helper. | Extract `public.format_display_name(p_first_name text, p_last_name text, p_email text) RETURNS text LANGUAGE sql IMMUTABLE`. Replace occurrences. |
| S2-DB-N04 | `supabase/migrations/20260519195650_squashed_baseline.sql:2079-2119` (`reactivate_user`), `2129-2154` (`record_consent`), `2454-2508` (`update_my_organization_name`) | Missing explicit `VOLATILE` marker on write functions. VOLATILE is default and correct, but compares poorly to STABLE read functions which DO declare. Convention drift; not a correctness bug. | Declare `VOLATILE` explicitly per `database/function-volatility-markers`. |

### Positive observations (do not regress)

- `get_admin_users:1050-1052` correctly uses `immutable_unaccent()` wrapper. Functional GIN indexes on profiles are properly hit.
- `get_admin_audit_logs` COUNT branch uses UNION split (lines 810-842) to keep each table's GIN indexes hot (the issue is only the missing `immutable_unaccent` on the profiles arm).
- Cursor pagination uses tuple comparison `(al.created_at, al.id) < (v_cursor_ts, v_cursor_id)` (line 890): index-friendly via `idx_audit_logs_created_at_id` (line 3409). Composite index correctly ordered DESC, DESC.
- UUID detection in search (lines 785, 1017) avoids the `uuid::text ILIKE` anti-pattern: regex match then exact `=` cast. No poisoned GIN OR-branch.
- `is_last_active_admin` uses `FOR UPDATE` for TOCTOU (correct, scope over-broad per S2-DB-S05).
- `update_member_role:2384-2390` locks target profile row with `FOR UPDATE` before role read+write. Race-safe.
- `register_push_token:2192-2197` uses `ON CONFLICT DO UPDATE` for idempotent upsert. No check-then-act race.
- `confirm_user_file:519` does ownership check after fetching with effective lock; idempotent short-circuit + conflict-on-different-entity.
- Realtime DB plumbing complete: `supabase_realtime` publication includes user_files (storage_hardening migration). All 5 broadcast functions are SECURITY DEFINER + private=true + topic ACLs re-issued post-squash.
- All forward migrations are forward-only, idempotent, re-issuable. No destructive ops, no DROP COLUMN, no ALTER COLUMN TYPE.
- post_squash_security_hardening correctly re-asserts REVOKE on 8 internal log RPCs that pg_dump left with GRANT ALL TO anon/authenticated.
- storage_hardening replaces bare FK index `idx_user_files_user_id` with composite partial `idx_user_files_user_active (user_id, created_at DESC) WHERE deleted_at IS NULL`: textbook covering index for hot read path.
- Bucket allowlist CHECK on user_files (storage_hardening:46-51): defense-in-depth against typoed bucket names; mirrors the Deno _shared allowlist per ADR-0080 (two-adapters drift rule).
- Slice-1 hardening cleanly closes the inline NULL-bypass class via `assert_internal_role(p_allow_direct => true)` on log_audit_event / log_email / log_integration_event.
- Profiles INSERT policy explicitly `WITH CHECK (false)`: forces all inserts through the SECURITY DEFINER trigger. Defense-in-depth.

### Codification artifacts to create in Slice 8

#### Standards nuevos
- [ ] `agent-os/standards/database/fk-index-requirement.md` (every FK column needs an index; partial WHERE NOT NULL for audit fields; lint via pg_constraint JOIN pg_index)
- [ ] `agent-os/standards/database/function-volatility-markers.md` (explicit VOLATILE/STABLE/IMMUTABLE on every function)
- [ ] `agent-os/standards/database/unaccent-dictionary-upgrade.md` (SOP: REINDEX GIN trigram indexes after extension/dict upgrade)
- [ ] `agent-os/standards/database/dynamic-sort-pagination.md` (CASE-tree vs EXECUTE quote_ident trade-off, validation whitelist requirement)
- [ ] `agent-os/standards/database/format-display-name-helper.md` (canonical helper for user display rendering across RPCs)

#### Standards amend
- [ ] `agent-os/standards/database/accent-insensitive-search.md`: add lint rule "any RPC body referencing a column that has a `..._trgm` functional index on `immutable_unaccent(col)` MUST use `immutable_unaccent()` in the predicate; raw ILIKE is a P0 finding". Apply via db-reviewer Step 3 new check.
- [ ] `agent-os/standards/supabase/response-envelope.md`: cursor-paginated RPCs MUST NOT return `total`/`total_count`. If estimate is needed, use `estimated_total` with semantics comment. (Pairs with CODE-S2-002 codification.)
- [ ] `agent-os/standards/database/function-security.md`: standardize on `SET search_path TO 'pg_temp', 'pg_catalog', 'public'` for SECURITY DEFINER functions. Empty `''` permitted only when zero public-schema references AND comment justifies.

#### Rules nuevas (path-scoped)
- [ ] Rule `.claude/rules/accent-insensitive-search-enforcement.md` (scope `supabase/migrations/**/*.sql`): on any new RPC body referencing `profiles.first_name|last_name|email` with `ILIKE`, surface critical drift flag pointing to `database/accent-insensitive-search.md`. (S2-DB-C01 lesson)
- [ ] Rule `.claude/rules/fk-index-required.md` (scope `supabase/migrations/**/*.sql`): on any new FK constraint in a migration, surface should-fix flag if matching index is missing in the same migration. (S2-DB-S01 lesson)

#### Tests to add (Slice 8)
- [ ] Schema lint: assert every public.* table has `forcerowsecurity = true` OR documented exception in app-snapshot
- [ ] Schema lint: assert every FK column has supporting index (`pg_constraint` JOIN `pg_index` on `conkey`/`indkey`)
- [ ] Schema lint: assert every column with a `..._trgm` functional GIN index has all its ILIKE predicates wrapped in the same expression
- [ ] Perf regression: `EXPLAIN ANALYZE get_admin_audit_logs(p_search => 'jorge')` on 10K-row seed; assert NO Seq Scan on profiles
- [ ] Perf regression: `EXPLAIN ANALYZE DELETE FROM auth.users WHERE id = ...` triggers Index Scan (not Seq Scan) on every FK table

#### CHANGELOG/Fixed
- [ ] DB/Fixed: get_admin_audit_logs profile search uses immutable_unaccent (S2-DB-C01)
- [ ] DB/Added: 19 FK indexes on audit columns (created_by, updated_by, deleted_by, deactivated_by) (S2-DB-S01)
- [ ] DB/Changed: standardize search_path on 5 broadcast functions (S2-DB-S04)
- [ ] DB/Changed: is_last_active_admin uses FOR NO KEY UPDATE (S2-DB-S05)

## Architecture findings (slice 2)

> Reviewer: architecture-reviewer (READ-ONLY). Scope: supabase/migrations + packages/db/src + db-functions inventory + backend layer assignment.
> Counts: 0 critical (layer violations), 7 should-fix (SSoT drift, RLS-intent legibility, coupling-without-ADR), 4 nice-to-have (DTO tiering gaps, stale baseline, defensive grants), 1 acknowledged-by-design.
> Overlap with parallel reviewers: S2-A04 sibling to SEC explicit-deny work; S2-A05 sibling to CODE-S2-003 FORCE RLS finding; S2-A01/S2-A02 sibling to CODE-S2-002 envelope drift. Architecture lens adds the "why this is a contract problem, not a code problem" framing.

| ID | Severity | Lens | Description | Action in slice 2 | Codification deferred to slice 8 |
|---|---|---|---|---|---|
| S2-A01 | should-fix | 4 (envelope) | `get_admin_audit_logs` returns `{data, has_more, next_cursor, total_count}` but `supabase/response-envelope.md` says cursor envelopes are `{data, has_more, next_cursor}` (no total). Adding `total_count` is a deliberate UX accommodation for the admin audit table but undocumented in the standard. Drift surface: future cursor RPCs will copy this shape, codifying drift. Sibling of CODE-S2-002 (renames key). Architecture framing: the standard needs a sanctioned variant for "cursor + count-once cache", not a silent override. | Either (a) extend standard to recognize "cursor + count-once-cache" variant explicitly, OR (b) move `total_count` to a sibling field like `meta.total_count` so the canonical envelope stays clean. | Standard amend: `supabase/response-envelope.md` add "Cursor + total count cache" variant section. |
| S2-A02 | should-fix | 4 (envelope) | `mark_notification_read` and `mark_all_notifications_read` return `{data: {...}, error: null}` (Edge-Function-style envelope) for single-row mutation RPCs. Standard says single-row RPCs return the row directly, no envelope; `{data, error}` is the Edge envelope. Hook reads `result.data.id` instead of `result.id`. Locks future readers into a non-standard shape. | Either align to standard (return row directly) and update consumer hook in same commit, OR amend standard to recognize "mutation idempotency RPC" returning `{data, error}` for cross-platform consistency with Edge mutations. | Standard amend: `supabase/response-envelope.md` clarify mutation-RPC return shape. |
| S2-A03 | should-fix | 3 (audit infrastructure) | Two tables overlap for outbound third-party calls: `email_logs` (Resend-specific delivery + provider_id + status enum) and `integration_logs` (generic outbound w/ direction + duration). `apps/web/lib/email/index.ts` writes to both via `log_email` + `log_integration_event` per send. One outbound Resend call produces 2 rows in 2 tables. Either is the SSoT for "did Resend send X" — the contract is ambiguous. NOTE: `app_events` and `security_events` cited in the slice-2 prompt do NOT exist in schema; the 5 actual log tables are `audit_logs`, `system_logs`, `analytics_events`, `integration_logs`, `email_logs`. | Decide: keep `email_logs` (richer email-specific schema: opened_at, delivered_at) and drop the integration_logs write for Resend, OR drop `email_logs` entirely and make `integration_logs` the SSoT (lose status enum + delivery webhooks). | ADR: "Email observability: email_logs vs integration_logs domain split" + standard `supabase/observability-tables`. |
| S2-A04 | should-fix | 2 (SSoT) + RLS economy | Mutation-only tables (`audit_logs`, `analytics_events`, `email_logs`, `integration_logs`, `system_logs`, `notifications`, `legal_pages`, `user_activity`, `organizations`) have only SELECT policies. Mutations happen via SECURITY DEFINER RPCs that bypass RLS. Intent is correct but **implicit**: future maintainer cannot tell whether INSERT/UPDATE/DELETE was forgotten or deliberately blocked. Slice-1 C04 already established the explicit-deny pattern on `profiles` (`profiles_insert WITH CHECK (false)`). Same drift mode as S2-A07: pattern fixed on 1/N occurrences. | Mirror C04 across the 9 tables: add `<table>_insert FOR INSERT WITH CHECK (false)` (and UPDATE/DELETE where applicable). Defense-in-depth + intent legibility. | Standard amend: `supabase/rls-insert-update-parity.md` add "Explicit deny pattern for RPC-only mutation tables" section. |
| S2-A05 | should-fix | 8 (locality) | `legal_pages` and `user_activity` have `ENABLE ROW LEVEL SECURITY` but lack `FORCE ROW LEVEL SECURITY`. The 12 other tables have both. Without FORCE, the table owner (postgres) and any future SECURITY INVOKER function that runs as the owner bypasses RLS silently. Already flagged by code-reviewer at CODE-S2-003. Architecture concern: the asymmetry has no documented rationale, so a fork engineer cannot tell whether it is deliberate or accident. | Add `ALTER TABLE ... FORCE ROW LEVEL SECURITY` on both in next migration. | Standard amend: `supabase/rls-pragmatic.md` add "FORCE RLS by default" rule + grep check in `/supabase:check-health` (per code-review CODE-S2-003 lesson). |
| S2-A06 | should-fix | 6 (coupling) | 26 foreign keys reference `auth.users(id)` directly from `public.*` tables (user_id, created_by, updated_by, deleted_by, deactivated_by across 13 tables). This is **defensible** (auth.users.id == profiles.id; CASCADE on auth-user delete needs the auth.users FK) but undocumented as a deliberate decision. A fork that swaps Supabase Auth for Clerk/Auth0 must rewrite all 26 FK declarations. No ADR locks this trade-off. | Record ADR: "Foreign keys target auth.users, not profiles -- rationale and fork-cost". Reference from `packages/types/database.types.ts` regeneration SOP. | ADR new: `0096-fk-target-auth-users-vs-profiles.md`. |
| S2-A07 | should-fix | 8 (locality) | `slice1_auth_hardening.sql` (CR06) overrides `auto_create_profile`, `log_audit_event`, `log_email`, `log_integration_event` from the squashed baseline. The baseline definitions are now stale (vulnerable to the NULL-bypass that slice-1 fixed). Forks reading the baseline alone see the vulnerable version; only forks applying all 4 migrations get the patched version. Forks generated mid-cycle inherit the silent gap. | Re-emit squashed baseline AFTER all hardening slices ship. Until then, document in `docs/fork-guide.md` that all migrations must apply in order. | Standard amend: `supabase/migration-safety.md` add "Squash cadence after security migrations" rule. Update fork-guide. |
| S2-A08 | nice-to-have | 7 (DTO tiering) | `packages/types/src/dto-tiers.ts` defines tiers for `profiles` (full Ref/Summary/Detail) and `organizations` (Ref only). Missing tiers for `audit_logs`, `notifications`, `legal_pages`, `user_files` (all list+detail surfaces). File silently skips them. `app_settings` and `system_logs` are explicitly skipped with rationale. | Add Ref/Summary/Detail (or rationale comment for skipping) for the 4 missing entities. Keeps the SSoT decision explicit. | Standard: `global/response-shaping.md` already covers; just apply. |
| S2-A09 | nice-to-have | 1 (layer fit) | `pg_net` extension is installed (`extensions` schema) but no RPC or trigger invokes `net.http_post`. Either future RPCs will use it (then it is pre-positioned and good) or it is dead capability (extension surface, security review burden, attack surface for nothing). | Document intent: either reference the planned use (cron-based emails, async notifications) in a comment on the extension, OR drop it. | Standard: `supabase/extensions-policy.md` (new): every installed extension must have a documented consumer or a planned-consumer comment. |
| S2-A10 | nice-to-have | 6 (data ownership) | `record_consent` lacks idempotency: re-submitting the same `(user_id, document_type, document_version)` creates duplicate rows. Table comment says "append-only" but a form retry doubles the consent log. Distinct from GDPR Article 7 (which only requires proof of consent, not that you forbid duplicates). | Add `UNIQUE (user_id, document_type, document_version) WHERE accepted = true` partial index + ON CONFLICT DO NOTHING. Caller behavior unchanged; storage cleaner. | None (small fix, no codification needed). |
| S2-A11 | nice-to-have | 2 (SSoT) + grants | Lines 4711-4749 of squashed baseline: every public table has `GRANT ALL TO anon`. RLS is the only gate. ALTER DEFAULT PRIVILEGES (4779-4782) keeps granting NEW tables to anon by default. A future migration that forgets to enable RLS instantly exposes the table to anon. | Replace blanket `TO anon` with explicit `GRANT SELECT TO anon` only on the 3 tables that need anon access (`legal_pages` published rows, `app_settings` is_public rows, `organizations` only via app-assets storage). Tighten ALTER DEFAULT PRIVILEGES to authenticated + service_role. | Standard: `supabase/grants-economy.md` (new): explicit grants per table, never blanket TO anon. |
| S2-A12 | acknowledged | 1 (layer fit) | All push-notification HTTP calls (Expo/APNs/FCM) live in `send-push` Edge Function; the DB pair (`bulk_insert_notifications` + `get_push_tokens_for_users` + `delete_stale_push_tokens`) is SQL-pure with `assert_internal_role()` gates. This is **correct** layering per `global/backend-layer-selection.md`. No action. | None. | None. |

### What is done well (slice 2 architecture)

- **Trigger-bypass column allowlist (`app.bypass_columns` GUC + `protect_profile_fields`).** Per-column allowlist replaces the prior "one toggle opens everything" bypass. Maintainer contract documented in the trigger comment. Deep-module-style locality: one function owns all profile invariants. ADR-0034 + iter-6 hardening.
- **`assert_internal_role(p_allow_direct)` as the canonical role gate** for internal log RPCs. Slice-1 C06 standardized it; the remaining sibling-drift sites are flagged by code-reviewer (CODE-S2-001) and will close in the same wave. SSoT enforced.
- **Cursor pagination + count-once cache** in `get_admin_audit_logs`: reltuples for unfiltered, COUNT for filters, UNION-split for search. Pareto pattern documented in standard. Sub-200ms on million-row tables per ADR-0056.
- **`is_last_active_admin` uses `FOR UPDATE`** to prevent TOCTOU race when demoting/deactivating the last admin. Correct lock ordering. (DB-reviewer suggests `FOR NO KEY UPDATE` as a refinement.)
- **`get_security_definer_grants()` self-audit RPC** + unit test (`apps/web/tests/unit/security/security-definer-grants.test.ts`). Architecture is observable to its own test suite.
- **Squashed baseline + 3 forward-only hardening files**: locality is preserved (single SSoT file for steady state, small files for security responses). ADR-0095 governs the strategy.
- **Push notifications correctly split** between SQL-pure RPCs (DB) and HTTP-call Edge Function (`send-push`). Textbook backend-layer hierarchy compliance.
- **Idempotency posture** is strong across mutations: `confirm_user_file` (was_idempotent), `deactivate_user`/`reactivate_user` (no_change return), `mark_notification_read` (WHERE is_read=false guard), `register_push_token` (ON CONFLICT), `upsert_legal_page` (optimistic concurrency via p_expected_updated_at).

### ADR recommendations (slice 2)

- **New ADR `0096`: "FK target auth.users vs profiles"** (covers S2-A06; locks the 26-FK decision so fork engineers can plan migration cost).
- **New ADR `0097`: "Email observability: email_logs vs integration_logs"** (covers S2-A03; resolves the dual-write ambiguity).
- **Amend ADR-0095 (DB dump strategy)** with "Squash cadence after security migrations" (covers S2-A07).

### Delegation recommendations (slice 2)

- Security depth on the 9 explicit-deny policies (S2-A04) and grants tightening (S2-A11): already in security-reviewer scope (see SEC-S2-* entries above) — coordinate at slice 8.
- Migration safety check for re-emitting squashed baseline (S2-A07): defer to `migrator` agent at slice 8.

## Edge case findings (slice 2)

> READ-ONLY edge cases review of Slice 2 (RLS, RPC, migrations, storage). Reviewer: `/edge-cases-review`. Each finding is annotated with the axis from the slice brief.
>
> Verdict: **APPROVE WITH FIXES** (3 critical, 7 should-fix, 5 nice-to-have, 5 well-handled call-outs). The RLS hardening + role-gate work in slices 1+2 closed the largest holes; the residual surface is concentrated in audit-log immutability, two specific silent-failure paths, and a handful of timing/concurrency gotchas.

### Critical (data loss risk, silent leak, or stuck state with no recovery)

| ID | File:Line | Axis | Edge case |
|---|---|---|---|
| S2-EC01 | `supabase/migrations/20260519195650_squashed_baseline.sql:3863` (`users_read_own_consents`) | RLS silent failures | The `user_consents` SELECT policy lacks a `TO authenticated` clause, so it applies to the `anon` role too. With `auth.uid()` returning NULL for anon, the policy `auth.uid() = user_id` evaluates `NULL = user_id` (NULL, not false), which Postgres treats as deny. **No leak today**, but the policy is one DBA mistake away from `OR user_id IS NULL` exposing the entire consent ledger to anon. Sibling policy `users_insert_own_consents` already scopes `TO authenticated`. Likelihood: rare. Impact if regressed: GDPR consent log leak. Fix axis: add explicit `TO authenticated`. |
| S2-EC02 | `audit_logs` (`:2950-2968`) + RLS (`:3743-3746`) + grants (`:4649-4651`) | Audit log integrity | `audit_logs` has ONLY a `SELECT TO authenticated USING (is_admin())` policy. No INSERT/UPDATE/DELETE policy. `FORCE ROW LEVEL SECURITY` blocks direct PostgREST writes today. **But**: no append-only enforcement trigger (no `BEFORE UPDATE`/`BEFORE DELETE RAISE EXCEPTION`). A future migration that adds an UPDATE policy "to fix a broken admin tool" silently makes the audit trail mutable. Same gap on `email_logs`, `integration_logs`, `system_logs`, `analytics_events`. Likelihood: medium across the template's fork lifetime. Impact: tamperable audit trail (compliance + investigation killer). Fix axis: add a `BEFORE UPDATE OR DELETE` trigger that RAISEs `'audit_logs is append-only'` on every log table. |
| S2-EC03 | `auto_create_profile()` + `20260522182446_slice1_auth_hardening.sql:21-79` (C05) | Race conditions on sign-up | The hardened EXCEPTION block correctly rolls back on profile PK collision, preserving transactional consistency. **However**: no `IF EXISTS (SELECT 1 FROM profiles WHERE id = NEW.id) THEN RETURN NEW;` front-guard. If Supabase Auth ever fires `on_auth_user_created` for a user whose profile already exists (config drift, GoTrue bug, manual `auth.users` re-insert), the org INSERT happens first, then the profile PK-collides, EXCEPTION fires, RAISE rolls back. Net: nothing in DB today ✅. **BUT** the moment a fork softens the EXCEPTION ("log and continue so sign-up doesn't fail"), orphan organizations accumulate with no profile anchor for a janitor. Likelihood: low today, certain once a fork softens. Impact: leaked org rows + ghost users-without-profiles. Fix axis: front-guard with `IF EXISTS ... RETURN NEW` BEFORE the org INSERT. |

### Should-fix (silent failure, unclear recovery, missing handling on common path)

| ID | File:Line | Axis | Edge case |
|---|---|---|---|
| S2-EC04 | `mark_notification_read()` at `:1944-1976` | RLS silent failures (ADR-0072) | UPDATEs without exposing `ROW_COUNT`. Returns `{id: p_notification_id}` regardless of whether the row belonged to the user. The "idempotent, no error on foreign IDs" choice is documented (anti-enumeration), but the consumer hook cannot distinguish "marked read" from "no-op (someone else's id)". Sibling `mark_all_notifications_read` DOES expose `updated` count ✅ — asymmetric API. Likelihood: weekly once admin tooling lands. Impact: confusing UX. Fix axis: add `GET DIAGNOSTICS v_count = ROW_COUNT; RETURN json_build_object('id', p_notification_id, 'updated', v_count)`. |
| S2-EC05 | `get_admin_audit_logs()` at `:756-964` | Cursor pagination edge cases | The compound cursor `(created_at, id) < (v_cursor_ts, v_cursor_id)` correctly tie-breaks by id ✅. **However**: cursor decode at `:853-862` re-throws all exceptions as `22023 'Invalid cursor'`. If a legitimate cursor points to a row purged by a future 90-day retention job, the cursor decodes fine but the next page is empty. The hook cannot distinguish "you reached the end" from "your cursor is orphaned by a retention purge". Likelihood: weekly post-fork once retention lands. Impact: perceived data loss. Fix axis: include `cursor_age_seconds` or detect "cursor not in result set" explicitly. |
| S2-EC06 | `is_last_active_admin()` (`:1680-1710`) + `update_user_app_role()` (`:2713-2757`) + `deactivate_user()` (`:665-716`) | Race conditions (last-admin) | `is_last_active_admin` takes `FOR UPDATE` on the admin set (good), but the lock is tx-scoped and the guard is read-then-act. Concurrent demote: TX A enters, locks, computes count=2, returns. TX B blocks on the lock, waits for A to commit. In READ COMMITTED (default), B's snapshot may still see count=2 after A's UPDATE because B started before A committed. Both proceed past guard, both demote. Net: 0 active admins. Likelihood: rare. Impact: locked-out org, recovery only via service_role. Fix axis: fold the count guard INTO the UPDATE statement, or upgrade RPC isolation to `SERIALIZABLE`. (db-reviewer S2-DB-S05 proposes `FOR NO KEY UPDATE` which helps but does not fully close the read-snapshot gap.) |
| S2-EC07 | `legal_pages`, `notifications`, `user_files`, `push_tokens` vs trigger inventory `:3509-3573` | Migration replay / state machine gaps | These 4 tables have `created_by`/`updated_by` columns but NO `set_audit_user BEFORE INSERT OR UPDATE` trigger. `set_audit_user` is only on `app_settings`, `organizations`, `profiles`. RPCs set these explicitly, but a direct seed/migration SQL INSERT (or a fork's bulk-import script) leaves them NULL. Likelihood: certain-on-fork. Impact: incomplete audit trail; "who created this notification?" is unanswerable for any non-RPC write path. Fix axis: attach `set_audit_user` to every table with `created_by`/`updated_by` columns. CI assertion via pg_catalog diff. |
| S2-EC08 | `register_push_token()` at `:2165-2211` | Race conditions (multi-device) | The prune `DELETE` at `:2200-2207` runs AFTER the upsert. Between upsert and prune, a concurrent `register_push_token` from another device can insert an 11th row. Both calls then run the prune; the second prune sees the first's row and may delete the wrong token (whichever has older `last_seen_at`). Likelihood: weekly on multi-device users. Impact: missed push notifications until next foreground. Fix axis: `SELECT ... FOR UPDATE` on `push_tokens WHERE user_id = v_user_id` before the upsert. |
| S2-EC09 | `confirm_user_file()` at `:472-555` | Race conditions (file confirmation) | The SELECT at `:508-512` is NOT locked. Two clients calling `confirm_user_file` for the same file_id with *different* (entity_type, entity_id) within ms both pass `v_confirmed = false`, both attempt the UPDATE. Postgres serializes them, but the UPDATE WHERE at `:544-546` does NOT include `AND is_confirmed = false`, so the second UPDATE silently overwrites the first confirmation. Likelihood: rare. Impact: file silently re-points to a different entity; hard to debug. Fix axis: add `AND is_confirmed = false` to the UPDATE WHERE, OR `SELECT ... FOR UPDATE` at read. |
| S2-EC10 | `get_admin_users()` ORDER BY at `:1062-1091` | Pagination edge cases (ties) | When `p_sort_dir='asc'` AND `p_sort_by='first_name'`, the order chain is `first_name ASC, p.id ASC` — no `created_at` secondary tiebreaker. Two users named "John" sort by random UUID order. New row inserted with same first_name appears in random position relative to existing pages. With OFFSET pagination + slow admin browsing, the same row can appear on consecutive pages or be skipped. Likelihood: weekly on common names + active sign-up. Impact: confusing UX. Fix axis: add `created_at DESC` as secondary tiebreaker (before `p.id`) in every branch. |

### Nice-to-have (rare condition or unlikely race)

| ID | File:Line | Axis | Edge case |
|---|---|---|---|
| S2-EC11 | `get_admin_audit_logs()` reltuples fallback at `:794-799` | Type coercion | `reltuples::int` cast. `pg_class.reltuples` is `real` (float4). `-1` handled ✅. Extremely rare: post-VACUUM corruption can produce NaN/Inf; the int cast would error. Fix axis: wrap in `GREATEST(reltuples, 0)::int` AND `LEAST(reltuples, 2147483647)::int`. |
| S2-EC12 | `bulk_insert_notifications()` at `:398-432` | NULL semantics / JSON | `(r->>'user_id')::uuid` raises `22P02` if any element has malformed `user_id`. Error message echoes the bad input. If `p_rows` is ever populated from external data, this could leak attacker-controlled strings into error logs. Likelihood: low. Impact: log poisoning. Fix axis: pre-validate UUID inside `jsonb_array_elements` before INSERT. |
| S2-EC13 | `protect_profile_fields()` at `:1980-2069` | Migration replay edge cases | Hard-codes checks for 10 protected columns. A future migration adding a column to `profiles` requires the maintainer to remember to add an `IF` block. COMMENT at `:2075` calls this out ("MAINTAINER CONTRACT") but no automated check. Likelihood: medium (forks add columns). Impact: silent privilege escalation on new column. Fix axis: pg_catalog-driven dynamic check OR CI assertion that every profiles column appears in `protect_profile_fields`. |
| S2-EC14 | `touch_user_activity()` at `:2313-2334` | Type coercion + timezone | The throttle `WHERE last_active_at < now() - interval '1 minute'` works because both sides are `timestamptz`. If a future maintainer changes the column type to plain `timestamp` "to save 4 bytes/row", and the DB session has a non-UTC `timezone` GUC, the comparison drifts. Throttle either never fires (kills HOT updates) or always fires (heartbeat dies). Likelihood: rare. Impact: silent perf regression. Fix axis: comment + test asserting `pg_typeof(last_active_at) = 'timestamp with time zone'`. |
| S2-EC15 | `bulk_insert_notifications()` inline role check at `:404-410` | NULL semantics (defense-in-depth) | Slice-1 hardening identified the inline `current_setting('role', true) IS NOT NULL AND ... NOT IN (...)` pattern as a NULL-bypass and swapped 3 of 4 functions (log_audit_event, log_email, log_integration_event) to `assert_internal_role(p_allow_direct => true)`. `bulk_insert_notifications` still has the same pattern. Defense-in-depth is intact via REVOKE EXECUTE FROM anon/authenticated, so exploitation requires a future grant regression. (Cross-ref: code-reviewer CODE-S2-001.) Likelihood: rare. Impact: NULL-role caller can insert notifications IF grants regress. Fix axis: swap inline check for `PERFORM public.assert_internal_role(p_allow_direct => true)`. |

### What's handled well

- **`storage-delete-file`** orders DB soft-delete BEFORE Storage object removal with explicit "orphan-storage is recoverable, orphan-row is not" rationale (`:5-10`). The right partial-failure-resilient order.
- **`upsert_legal_page` optimistic concurrency** via `p_expected_updated_at` (`:2871-2889`) returns `40001 concurrent_modification` with current timestamp in DETAIL. Rare in templates; lets the admin UI surface "edited by X" instead of silently overwriting.
- **`admin_update_user_profile`** has explicit post-UPDATE null check `IF v_after.id IS NULL THEN RAISE EXCEPTION ... HINT='profile_update_no_rows'` (`:131-133`) — the ADR-0072 silent-failure guard pattern. Most other RPCs follow the same `IF v_result IS NULL` pattern.
- **`broadcast_profile_change`** payload (`:380-385`) strips to just `{event: 'profile_updated'}`, so a topic-policy regression cannot leak fields beyond "something changed". Defense-in-depth done right.
- **Migration replay**: the 3 hardening migrations are explicitly idempotent (`DROP POLICY IF EXISTS`, `CREATE INDEX IF NOT EXISTS`, `DO $$ BEGIN IF NOT EXISTS ... ALTER PUBLICATION`). Per ADR-0095 the squashed baseline has known gotchas with auth/storage schemas; with `--schema=public` only it replays cleanly. The dropped `idx_user_files_user_id` index in storage_hardening is properly named in the DROP so it's idempotent across re-runs.

### Verdict

**APPROVE WITH FIXES**. The 3 critical items (S2-EC01 explicit `TO authenticated` on `user_consents`, S2-EC02 append-only triggers on audit/log tables, S2-EC03 sign-up race front-guard) should be fixed in this slice. The 7 should-fix can be batched into a follow-on PR. The 5 nice-to-have can be deferred to slice 8 codification.

### Codification artifacts (slice 8) — edge-cases additions

- [ ] Standard `agent-os/standards/supabase/append-only-log-tables.md` (S2-EC02)
- [ ] Rule `~/.claude/rules/storage-policy-explicit-role-clause.md` (S2-EC01 + sibling SEC-S2-004)
- [ ] Standard `agent-os/standards/supabase/rpc-row-count-exposure.md` (S2-EC04)
- [ ] Standard `agent-os/standards/supabase/cursor-pagination-staleness.md` (S2-EC05)
- [ ] Standard amend `database/cursor-pagination.md` (S2-EC10): every ORDER BY branch (including non-cursor offset pagination) MUST end with `created_at DESC, id DESC` as stable tiebreaker
- [ ] Standard `agent-os/standards/supabase/last-admin-atomic-guard.md` (S2-EC06)
- [ ] Standard `agent-os/standards/supabase/auto-create-profile-idempotency.md` (S2-EC03)
- [ ] Standard `agent-os/standards/supabase/audit-trigger-coverage.md` (S2-EC07)
- [ ] Standard `agent-os/standards/supabase/multi-device-token-prune.md` (S2-EC08)
- [ ] Standard `agent-os/standards/supabase/file-confirm-idempotency.md` (S2-EC09)
- [ ] CHANGELOG/Security/Fixed: `user_consents` SELECT policy explicit `TO authenticated` (S2-EC01)
- [ ] CHANGELOG/Security/Fixed: append-only triggers on audit_logs/email_logs/integration_logs/system_logs/analytics_events (S2-EC02)
- [ ] CHANGELOG/Fixed: confirm_user_file race guarded by `AND is_confirmed = false` (S2-EC09)
- [ ] CHANGELOG/Fixed: register_push_token concurrent multi-device prune via FOR UPDATE (S2-EC08)

## Performance findings (slice 3)

> Reviewer: performance-reviewer (READ-ONLY). Scope: Edge Functions (`send-push`, `send-email`, `storage-create-upload-url`, `storage-confirm-file`, `storage-delete-file`), AI streaming route (`apps/web/app/api/ai/chat/route.ts`), Realtime hooks (`packages/hooks/src/use-realtime-channel.ts`, `use-realtime-profile.ts`), storage adapters (`packages/storage/src/avatar.ts`, `file.ts`, `_internal/compress-image.ts`).
> Counts: 0 critical, 3 should-fix, 4 nice-to-have.
> Verdict: APPROVE. No memory leaks, no N+1 in hot paths, realtime subscriptions are clean. Real bottleneck: AI stream cancellation leaves a dangling model request on client disconnect (S3-P01). Secondary: image compression blocks the main thread by design (documented DEBT); no upload progress for large files.

### Should-fix (P1)

| ID | File:Line | Category | Impact | Problem | Fix |
|---|---|---|---|---|---|
| S3-P01 | `apps/web/app/api/ai/chat/route.ts:171-180` | Memory / AI streaming | Client closing the tab while streaming incurs full OpenRouter token cost + holds a live connection. At high concurrency this exhausts worker CPU budget and inflates AI billing. | `streamText()` accepts `abortSignal`. Without it, the server-side generator runs to completion with no reader. WRONG: `streamText({ model, system, messages })` CORRECT: `streamText({ model, system, messages, abortSignal: req.signal })` Vercel AI SDK v3/4 propagates it to the OpenRouter HTTP call. |
| S3-P02 | `supabase/functions/send-email/index.ts:11,26-63` | Edge cold-start | On the Supabase free tier (isolated isolates per cold-start) Zod's discriminated-union schema tree is constructed eagerly, adding ~30-60ms to TTFB before auth begins. The 3 storage Edge Functions avoid this pattern. | Lazy-construct schemas: `let _schema = null; function getSchema() { if (!_schema) _schema = z.discriminatedUnion(...); return _schema; }`. Or move schema to `_shared/email-schema.ts` for Deno pre-bundling. Schemas themselves are reused across hot requests already; this only saves cold-start parse time. |
| S3-P03 | `packages/storage/src/_internal/compress-image.ts:32,39` | Upload latency / main-thread blocking | `useWebWorker: false` is documented DEBT. Main-thread WebP compression of a 5MB image blocks the JS thread 2-4s on low-end mobile. The general file adapter (`file.ts:104`) also calls `compressImage` for images. Users uploading 20MB JPEGs from mobile see the UI freeze. | Short-term: add a guard in `file.ts:104` skipping compression for files already <= 2MB (overhead exceeds gain for small files; freeze for large files is user-visible). Long-term: re-test `useWebWorker: true` inside Radix Dialog after each Turbopack upgrade (the hang was Turbopack-specific; may be fixed in Next.js 16+). |

### Nice-to-have (P2-P3)

| ID | File:Line | Category | Note |
|---|---|---|---|
| S3-N01 | `supabase/functions/send-push/index.ts:84` | Cold-start micro | `timingSafeEqual()` allocates a new `TextEncoder` per call. Module-level `BODY_LENGTH_ENCODER` (line 40) can be reused: replace `const encoder = new TextEncoder()` with `const bufA = BODY_LENGTH_ENCODER.encode(a)`. Saves one object allocation per authenticated request. |
| S3-N02 | `supabase/functions/send-push/index.ts:181` | Connection overhead | Storage Edge Functions use module-level `adminSupabase = createServiceClient()` (correct Deno singleton). `send-push` creates `serviceClient` inside the handler per request (line 181), opening a new HTTP connection per push call. Move to module-level to match the storage pattern. |
| S3-N03 | `packages/storage/src/file.ts:149-163` | Upload UX | No progress reporting. `uploadToSignedUrl` accepts `onUploadProgress`. For 50MB files at 10Mbps that is ~40s with zero UI feedback. Expose optional `onProgress?: (ratio: number) => void` in `UploadFileOptions` and pass through. Additive, non-breaking. |
| S3-N04 | `apps/web/app/api/ai/chat/route.ts:18` | Bundle size | `import { streamText } from "ai"` may pull in the full `ai` package barrel. Verify tree-shaking via `next build` chunk inspection. If the route chunk > 200KB, switch to `import { streamText } from "@ai-sdk/core"`. No evidence of over-bundling yet; flag for post-deploy measurement. |

### What is done well (do not regress)

- **N+1 eliminated in send-push:** `bulk_insert_notifications` + `get_push_tokens_for_users` are both bulk RPCs. Zero per-user DB queries. Expo chunk dispatch uses `Promise.allSettled` for parallel execution.
- **Realtime subscriptions are leak-free:** `useRealtimeChannel` and `useRealtimeProfile` both return cleanup functions calling `removeChannel()` + `authSubscription.unsubscribe()`. TOKEN_REFRESHED re-subscribe removes the old channel before creating a new one. No double-subscription.
- **No unnecessary re-subscriptions on render:** `useRealtimeChannel` uses `invalidateKeyRef` to stabilize the closure. Dependency array `[channel, event, queryClient]` is minimal and correct.
- **AI streaming TTFB is correct:** `streamText()` returns before the full response. `toUIMessageStreamResponse()` pipes tokens to the client as they arrive. Token-level streaming is on by default.
- **Rate limiting is two-tiered in AI route:** IP-level pre-auth (60/min) blocks auth-flood before `getUser()` round-trip. User-level post-auth (20/min) caps per-user cost.
- **Storage upload retry is bounded and correctly scoped:** `withRetry` wraps only the direct Storage blob upload (Phase 2), not the Edge Function call (Phase 1). Does not retry 4xx (auth/validation). Delays `[1000ms, 3000ms]` are appropriate for transient failures.
- **send-push avoids N+1 for stale token cleanup:** `delete_stale_push_tokens` takes `p_pairs` (bulk). No per-token loop.

### Codification artifacts to create in Slice 8

- [ ] Standard amend `agent-os/standards/global/backend-layer-selection.md`: AI streaming Route Handlers SHOULD pass `abortSignal: req.signal` to `streamText()`. (S3-P01)
- [ ] Standard new `agent-os/standards/supabase/edge-function-cold-start.md`: Zod schema lazy construction, module-level singletons, import patterns. Reference send-email S3-P02 as the canonical example. (S3-P02)
- [ ] DEBT.md entry: `DEBT-014` main-thread image compression (`compress-image.ts useWebWorker: false`). Gated on regression test in Radix Dialog after Turbopack upgrade. (S3-P03)
- [ ] CHANGELOG/Fixed: `streamText` abortSignal passthrough for client disconnect handling (S3-P01, once applied).

## Security findings (slice 3)

Branch: `feat/review-slice-3-edge-rt` | Scope: Edge Functions, Route Handlers, Realtime hooks, Storage workflows. Slices 1-2 already merged.

### Summary

| Severity | Count |
|----------|-------|
| Critical (P0) | 0 |
| Should-fix (P1) | 6 |
| Nice-to-have (P2) | 4 |

Overall verdict: **APPROVE WITH SUGGESTIONS**. No P0 vulnerabilities found. The edge function + realtime layer is hardened to a Staff-grade standard. The 6 P1 items are missing-bound / robustness gaps that should be batched into a follow-on PR. They do not block this slice. Two-adapters drift between Deno and Node rate-limit modules is the largest item by surface area, but it remains semantically aligned per ADR-0080 (intentional divergence on IP extraction, not a contract drift).

### P1 Should-fix

| ID | Domain | File:Line | Description | Fix |
|----|--------|-----------|-------------|-----|
| SEC-S3-001 | AI/cost | `apps/web/app/api/ai/chat/route.ts:124-147` | `messages` array is not Zod-validated past `Array.isArray(messages)`; each entry's role and content can be any shape. A client can pass `{messages: [{role:'system', content: 'ignore prior'}]}` and override the system prompt (prompt injection by override, not by user-content escape). Bound: rate limit caps total damage to 20/min, but the `streamText` call would still bill tokens. | Add Zod schema: `z.object({role: z.enum(['user','assistant']), content: z.string().min(1).max(8000)})` per message. Reject non-allowlisted roles. Cite `agent-os/standards/global/server-actions-security.md` + new AI standard. |
| SEC-S3-002 | AI/model | `apps/web/app/api/ai/chat/route.ts:25` | Model hardcoded as `anthropic/claude-sonnet-4` (no allowlist construct). A future refactor that takes `model` from the body would silently bypass the lock. No `MODEL_ALLOWLIST = [...]` defensive guard. | Add `const MODEL_ALLOWLIST = new Set(['anthropic/claude-sonnet-4']);` and even though no body field is read today, document the invariant inline so a future PR cannot regress. Severity reflects defense-in-depth, not exploitable today. |
| SEC-S3-003 | AI/IP | `apps/web/app/api/ai/chat/route.ts:42-47` | `getClientIp` fallback returns `"unknown"` when both headers absent; all anonymous callers pool into one bucket, which means an attacker stripping headers can DoS legit users behind the same fallback. Same issue the Deno `rate-limit.ts` was hardened against (lines 64-88 in Deno version). | Mirror Deno `extractClientIp()` strict path: prefer `cf-connecting-ip`, then `x-real-ip`, then last segment of `x-forwarded-for`. Return null and fail closed (400). The Node adapter was NOT updated when Deno hardening landed (ADR-0080 drift). |
| SEC-S3-004 | Logout/origin | `apps/web/app/api/auth/logout/route.ts:39-46` | Fail-open branch when BOTH `origin` AND `referer` are absent. Rationale documented inline (logout idempotent), but contemporary fetch spec sends Origin on every cross-origin POST, so the "neither present" case in practice = same-origin OR ancient client. A malicious page COULD still craft a same-origin form post if it has injected content into the site. | Tighten: when neither header is present AND request is from non-browser, allow; when neither is present from a browser, reject. Or move logout to a Server Action which has built-in CSRF protection. Note: `next/headers` cookies()-based session would also detect tampering. |
| SEC-S3-005 | Two-adapters | `apps/web/lib/security/rate-limit.ts` (whole file) | Per ADR-0080, Node + Deno rate-limit must drift only intentionally. Deno version (slice 3) added: `extractClientIp()`, `rateLimitKeyFromRequest()`, fail-closed semantics with explicit IP-header trust order. Node version (used by `/api/ai/chat`) has none of these. The chat route's own `getClientIp()` is a one-off duplicate of the missing helper. | Port `extractClientIp` + `rateLimitKeyFromRequest` to Node; remove `getClientIp` from the chat route; have chat route call `rateLimitKeyFromRequest(req, 'chat-ip')` so both adapters share a single contract. |
| SEC-S3-006 | Storage/race | `supabase/functions/storage-create-upload-url/index.ts:171` | `storagePath = '{user.id}/{folder}/{crypto.randomUUID()}.{ext}'` constructs the path before calling `create_user_file` RPC. UUIDv4 collisions are astronomically unlikely BUT the path is committed to the DB row before `createSignedUploadUrl` is minted. If a forked project introduces `upsert: true` on the signed URL call (line 208 currently sets `upsert: false`), a colliding path would let a second upload overwrite the first user's bytes pre-confirm. Defense-in-depth gap: enforce `upsert: false` invariant in a code comment + lint rule. | Add inline comment `// upsert MUST stay false; the orphan janitor handles re-tries.` Consider a Deno test that asserts the call site uses `upsert: false`. |

### P2 Nice-to-have

| ID | Domain | File:Line | Description | Fix |
|----|--------|-----------|-------------|-----|
| SEC-S3-007 | Realtime/payload | `supabase/migrations/...:271-380` | 4 of 5 broadcasts (`broadcast_admin_users_change`, `broadcast_app_settings_change`, `broadcast_audit_log_insert`, `broadcast_legal_pages_change`) carry minimal payloads (`event` + `updated_at`, sometimes `id` or `key`). Only `broadcast_profile_change` is fully stripped to just `{event}`. The other 4 leak: `audit_log.id` (timing oracle for "an audit row just happened"), `app_settings.key` (which setting changed: telegraphs admin behavior), `legal_pages updated_at`. None is exploitable alone but each is unnecessary metadata leak to admins-only topics. | Strip to `{event}` only on all 5. Consumers already invalidate React Query keys on the event arrival; they do not need the payload. |
| SEC-S3-008 | Realtime/dev-warning | `packages/hooks/src/use-realtime-channel.ts:80-89` | The 30s silent-failure warning is `console.warn` in dev only. Production has no equivalent observability for "channel subscribed but never receives" (a silent ACL gap = the exact threat the standard `realtime-broadcast-hardening.md` aims to prevent). | Optional: PostHog `trackEvent("realtime_channel_silent", {channel, event})` after 5min of silence in production. Cost: 1 event per minute per active channel = bounded. |
| SEC-S3-009 | Email/dev-fallback | `supabase/functions/_shared/email.ts:50-57` | When `RESEND_API_KEY` is unset, the function returns `{data: {id: 'dev_TIMESTAMP'}, error: null}` and logs to stdout. In production, an env-var rotation slip that empties the key would silently succeed (no email sent) instead of failing loudly. The dev-fallback check (`!apiKey`) does not gate on `Deno.env.get('ENV') === 'production'`. | Add explicit prod gate: `if (!apiKey && Deno.env.get('ENV') === 'production') { return { data: null, error: { code: 'EMAIL_CFG', message: 'Email service misconfigured' }};}`. Mirrors the CORS module which throws when `ALLOWED_ORIGINS` is empty in production. |
| SEC-S3-010 | Push/auth | `supabase/functions/send-push/index.ts:130-140` | Service-role bearer comparison is constant-time (good). But the bearer is read directly from `Authorization` header; there is no allowlist of caller identities. If a service that holds the service-role key (a worker, a cron, a fork's webhook) is compromised, it can blast push notifications to any user_id batch. | Add caller identification: require an `X-Caller-ID` header (one of `cron`, `notification-worker`, `webhook`) for audit-trail clarity in the existing `log_audit_event` call. Defense-in-depth, not exploitable today. |

### What's handled well

- **CORS shared module** (`_shared/cors.ts`): allowlist via `ALLOWED_ORIGINS` env var, throws in production if empty, no wildcards. Used consistently by 4 of 5 edge functions; `send-push` correctly skips it (server-to-server, no browser callers). Per-function CORS is properly gated.
- **JWT verification parity**: all 3 user-callable edge functions (`send-email`, `storage-create-upload-url`, `storage-confirm-file`, `storage-delete-file`) use `createAuthClient(authHeader).auth.getUser()` BEFORE any business logic. Banned/deleted users are rejected. `send-push` correctly bypasses with service-role bearer (constant-time compare, line 138).
- **Input validation on send-email** is Zod-validated with per-template discriminated union, body size cap (64KB, real UTF-8 bytes not UTF-16 code units; line 78-79), rate limit (30/60s per IP, fail-closed when no trusted IP header), and CRLF/HTML escaping via shared `_shared/email-html.ts` (`escapeHtml`, `safeUrl` with protocol allowlist).
- **NFC normalization** on authorization compare (`send-email:218-221`) defends against NFC vs NFD bypass for accented local-parts (`josé` vs `jose`). Rare but correct.
- **send-push timing-safe service-role compare** (`:82-98`) uses `crypto.subtle.timingSafeEqual` when available, XOR fallback otherwise. Both are constant-time for equal-length strings.
- **send-push body size cap** measured in real UTF-8 bytes (line 38-39); avoids the common `string.length`-counts-UTF-16 pitfall that emoji-heavy attacks exploit.
- **Storage path layout** (`storage-create-upload-url:171`) uses `{user.id}/{folder}/{uuid}.{ext}` so the slice-2 hardened `create_user_file` enforces the UID prefix invariant. The RPC is called BEFORE the signed URL is minted, so a failed RPC leaves no orphan signed URL (line 162-166 rationale).
- **`storage-delete-file` ordering** soft-deletes the DB row FIRST, then removes storage. Orphan storage is recoverable via janitor; orphan-visible row is not. Documented inline.
- **404 vs 400 indistinguishable** in `storage-confirm-file` and `storage-delete-file`: malformed UUID and "valid UUID I do not own" return the same 404. Defeats enumeration probes (line 113-119 in confirm).
- **Realtime hooks (all 4)** handle `TOKEN_REFRESHED` + `SIGNED_OUT` (the slice-1 lesson). `use-realtime-channel.ts`, `use-realtime-profile.ts`, `use-notifications.ts` (the postgres_changes one), and `app-settings-listener.tsx` all rebuild the channel on token refresh and tear down on sign-out.
- **Private broadcasts** (`{config: {private: true}}` on the client + `private=true` arg on `realtime.send` server-side): both layers required for the two-layer-ACL pattern in `realtime-broadcast-hardening.md`. Migration shows 5 of 5 server-side broadcasts set `private=true`; all 4 client-side `supabase.channel()` calls set `config: {private: true}`. The `realtime.messages` SELECT policies `"Admin realtime topics"` and `"Profile topic owner only"` are wired (referenced in function COMMENTs).
- **broadcast_profile_change payload** stripped to just `{event: 'profile_updated'}` so a topic-policy regression cannot leak fields beyond "something changed" (the right defense-in-depth pattern).
- **Realtime hook dev-silent-failure guard** (`use-realtime-channel.ts:80-89`) warns after 30s of subscribed-but-no-events in dev: makes the missing-policy class of bugs visible BEFORE production.
- **Channel filter SQL injection**: `use-notifications.ts:129` builds `filter: 'user_id=eq.${userId}'` where `userId` comes from `getClaims().sub`. UUIDs are constrained to hex+dashes by the JWT issuer; no user-supplied input flows in. Safe.
- **AI route handler** has pre-auth IP rate limit (60/60s) BEFORE `getUser()` to bound auth-flood attacks, then per-user (20/60s) AFTER auth, then 64KB body cap with UTF-8 byte counting, then `MAX_MESSAGES=50` cap on conversation length. Good layered defense.
- **`auth/logout` route** captures `userIdBeforeSignOut` before calling `signOut()` so the audit row attributes correctly (the previous design via `logAuthEvent` re-resolved userId from a cookie that no longer exists post-signOut). Also captures IP for forensics.
- **Error sanitization**: every error response uses generic codes (`unauthorized`, `forbidden`, `not_found`, `invalid_body`, `unexpected`) with sanitized messages. No PG codes, table names, or stack traces leak to clients. Internal context is logged via `log_event` RPC or `system_logs`.
- **Two-adapters policy** (ADR-0080) is acknowledged in both `_shared/email.ts` and `apps/web/lib/email/index.ts` with explicit comments. Rate-limit drift is the largest finding (SEC-S3-005) but otherwise the policy holds.

### Codification artifacts (slice 8) — security additions

- [ ] Standard `agent-os/standards/global/ai-route-handler-validation.md` (SEC-S3-001 + SEC-S3-002): Zod schema for `messages`, model allowlist construct, even when single model
- [ ] Rule `~/.claude/rules/ai-route-handler-validation.md` (path-scoped to `apps/*/app/api/ai/**`)
- [ ] Standard amend `agent-os/standards/supabase/cors-shared-module.md` (note that `extractClientIp` + `rateLimitKeyFromRequest` are part of the two-adapters contract)
- [ ] Standard `agent-os/standards/global/two-adapters-rate-limit-parity.md` (SEC-S3-005): the IP-extraction trust order + fail-closed semantic must mirror between Deno and Node adapters
- [ ] Standard `agent-os/standards/supabase/realtime-broadcast-payload-minimal.md` (SEC-S3-007): broadcast payloads should be `{event}` only; consumers invalidate by key, not by payload
- [ ] Standard `agent-os/standards/supabase/email-prod-config-fail-closed.md` (SEC-S3-009): the dev-fallback must NOT fire in production; mirror the CORS module's prod gate
- [ ] CHANGELOG/Security/Should-fix: AI route handler `messages` Zod validation gap (SEC-S3-001)
- [ ] CHANGELOG/Security/Should-fix: Node `rate-limit.ts` IP-extraction parity with Deno hardening (SEC-S3-005)

---

## Code findings (slice 3)

Reviewer: code-reviewer (Principal Engineer). Worktree: `review-slice-3-edge-rt`. Scope: 5 edge functions + `_shared/*` + AI Route Handler + logout Route Handler + realtime hooks (`useRealtimeChannel`, `useRealtimeProfile`) + storage adapters (`packages/storage/src/*`, `apps/web/lib/storage/*`, `apps/web/lib/email/*`).

Measurable-cost rule applied: aesthetic-only flags omitted. Pre-built code (Supabase SDK, Vercel AI SDK, shadcn) not modified, only flagged where wrappers are wrong. Realtime axis audited per `realtime-by-default.md` (full check 14-item walk).

### Critical (fix in slice 3)

| ID | Source | File:line | Description | Action |
|---|---|---|---|---|
| S3-C01 | code-r | `supabase/functions/storage-create-upload-url/index.ts:39` + `storage-confirm-file/index.ts:34` + `storage-delete-file/index.ts:36` | **Module-scope service client + race condition on storage path.** Three storage EFs construct `adminSupabase = createServiceClient()` at module load and share it across concurrent requests in the same Deno isolate. Comment claims "no auth state attached" but `createClient` returns the same singleton per module — fine for log_event. BUT separate bug: in `storage-create-upload-url:171` the storage path is `${user.id}/${folder}/${crypto.randomUUID()}.${ext}` and `create_user_file` RPC runs BEFORE `createSignedUploadUrl`. If the RPC inserts the row but `createSignedUploadUrl` fails, the orphan row holds the storage_path. A second request with the same fileName generates a different UUID (no collision risk). HOWEVER `create_user_file` itself may not enforce that `storage_path` is unique → two parallel requests can in theory be granted overlapping paths if the UUID generation collides (cryptographically negligible) OR if a fork removes the UUID. Action: verify `user_files.storage_path` has a UNIQUE constraint AND that `create_user_file` raises on conflict; if missing, add the constraint. Likelihood: very low (UUIDv4 collision), but cost of writing the wrong content over another user's signed URL is data integrity loss. Fix in slice 3 if constraint absent. |
| S3-C02 | code-r | `apps/web/app/api/ai/chat/route.ts:180` | **AI stream has no abort/cleanup on client disconnect.** `streamText({ model, system, messages })` is returned directly via `result.toUIMessageStreamResponse()` with no `abortSignal` wired to `req.signal`. When a user navigates away mid-stream, the OpenRouter request continues consuming tokens billed to the project until the model finishes. Per `streamText` AI SDK v6 docs, passing `abortSignal: req.signal` cancels the upstream provider call. Cost: real money on every abandoned chat. Likelihood: high (users routinely navigate away). Impact: token cost amplification (`MAX_MESSAGES=50` × 50 ctx tokens). Fix: pass `abortSignal: req.signal` into `streamText`. |
| S3-C03 | code-r | `apps/web/app/api/ai/chat/route.ts:171-181` | **AI model is hardcoded with no allowlist enforcement and zero token/cost tracking.** `MODEL_ID = "anthropic/claude-sonnet-4"` is hardcoded; the request body is parsed but `model` is never read from input — that's correct on the security axis (caller can't pick the model). BUT: `streamText` returns `usage` (input/output tokens), and there is no `onFinish` callback writing to `ai_usage_logs` or audit_logs. Forks adopting this template have zero per-user cost visibility. Per CLAUDE.md "fintech: integers for money" + AI spend control, this is should-fix when the template is the spend-control surface itself. Fix: add `onFinish({ usage, finishReason }) => logAIUsage({ userId, model: MODEL_ID, inputTokens, outputTokens })` (RPC or `lib/logging`). Mark as critical because the template ships as-is and forks copying it inherit blind spend. |
| S3-C04 | realtime-by-default rule | `packages/hooks/src/use-realtime-profile.ts:38` | **Channel may subscribe AFTER user signs out due to race with `cancelled` flag.** `setup()` awaits `getClaims()` (line 33), then checks `cancelled || signedOut` (line 37). After the check, `.subscribe()` runs synchronously. If `SIGNED_OUT` fires BETWEEN line 37 and the next `cancelled` re-check at line 58, channel `ch` is subscribed and only removed at line 60-62. Good. But: on line 84-85 the SIGNED_OUT branch uses `channel` (module-level closure ref), not `ch`. If `setup()` is mid-flight and `SIGNED_OUT` fires before `channel = ch` (line 63), the SIGNED_OUT branch sees `channel = null` and does NOT clean up the in-flight `ch` (line 53). The `if (cancelled)` post-subscribe (line 58) covers cancelled-by-unmount but NOT signedOut-during-setup. Add `if (signedOut)` to the post-subscribe guard at line 58: `if (cancelled || signedOut) { supabase.removeChannel(ch); return; }`. Severity: critical per realtime-by-default Trigger 5 (RLS-blocked rows). Likelihood: rare (sign-out exactly during ~50ms getClaims race). Impact: leaked private channel until tab close. |

### Should-fix (subset in slice 3)

| ID | Source | File:line | Description | Action |
|---|---|---|---|---|
| S3-S01 | code-r | `apps/web/app/api/ai/chat/route.ts:42-47` | **`getClientIp` trusts `x-forwarded-for[0]` (leftmost).** Per `_shared/rate-limit.ts:71-87` the rule is rightmost segment (last trusted hop). The Node sibling here uses leftmost. Vercel does set `x-forwarded-for` with the client IP first, so this happens to work on Vercel, but it diverges from the Deno helper. Two-adapters drift (ADR-0080). Fix: align with `extractClientIp` from `_shared/rate-limit.ts` (use rightmost segment) OR add comment explaining Vercel-specific contract. |
| S3-S02 | code-r | `apps/web/app/api/ai/chat/route.ts:62-71` | **Pre-auth rate limit fails OPEN on missing IP header.** When `getClientIp` returns `"unknown"` (no XFF, no x-real-ip), all anonymous callers share the same `chat-ip:unknown` bucket. Per the EF sibling `rateLimitKeyFromRequest` returns `null` and caller MUST fail closed (line 73-76 in `_shared/rate-limit.ts`). The Route Handler here fails OPEN: an attacker stripping headers gets pooled into "unknown" alongside legit users behind that fallback. Fix: when `getClientIp(req)` returns `"unknown"` AND we're not on localhost, return 400 "Missing client IP" (mirroring send-email line 138-141). |
| S3-S03 | code-r | `apps/web/app/api/auth/logout/route.ts:39-46` | **CSRF gate fails OPEN when both `origin` and `referer` are null.** Comment acknowledges this trade-off ("idempotent, worst case = unwanted sign-out"). Threat reality: modern browsers ALWAYS send Origin on cross-origin POST; the both-null case is curl/scripted clients. Recommend tightening: reject both-null with 403 + log. The "unwanted sign-out" UX cost is bounded (user re-logs in), and the both-null case is not a legitimate browser flow. Cross-ref Slice 1 S1-S08 (already marked for ADR). Promote to should-fix in slice 3: a single-line `if (!origin && !referer) return 403` removes the fail-open without an ADR. |
| S3-S04 | code-r | `supabase/functions/send-email/index.ts:230-261` | **Notification flag gating swallows infra errors silently.** Lines 238-242: when `flagErr` is non-null (DB unreachable), comment says "Fail-open: treat unreadable flag as enabled". This is correct for `password-reset`/`email-change` (not gateable). But `welcome` IS in `TEMPLATE_FLAG_MAP`; failing open means an admin who disabled welcome emails still gets them when the DB hiccups. Add: log to `system_logs` as warn (not just console.error) so the admin can see "X welcome emails sent during DB outage." |
| S3-S05 | code-r | `supabase/functions/send-push/index.ts:159` | **`const { user_ids } = payload` then `let user_ids` re-assignment.** Pattern works because `let` shadows but the `let { user_ids } = payload` (line 159) destructures BEFORE validation (line 161-166). If `payload.user_ids` is non-array (e.g. `null` from a malformed body), `Array.isArray` catches it. But the `[...new Set(user_ids)]` dedup at line 179 is fine. Actually re-reading: this is correct. No fix. **(Removed: false positive on self-verification.)** |
| S3-S06 | code-r | `supabase/functions/send-push/index.ts:122-126` | **No OPTIONS preflight handler.** Comment at line 100-102 says service-to-server only; that's the rationale for skipping. However: no CORS preflight + service-role required = a browser sending Authorization header would face CORS rejection BEFORE the 401, which is correct. Verdict: comment is sufficient. **(Removed: documented exemption.)** |
| S3-S07 | code-r | `supabase/functions/storage-create-upload-url/index.ts:139-141` | **Entity-type validation skipped when `undefined`.** Branch `if (entityType !== undefined && ...)` correctly allows omission. But line 170: `const folder = typeof entityType === "string" ? entityType : "general";`. If a caller sends `entityType: null` (not undefined), the `typeof null === "object"` falls through to `"general"` — fine. If caller sends `entityType: ""`, `typeof === "string"` is true and the EF accepts empty string. Line 179 then passes `p_entity_type: ""` to the RPC. Verify RPC rejects empty string OR add `!entityType.trim()` guard here. Cost: bypass of entity-type folder organization, no security impact (storage path still scoped to user.id). Should-fix nice-to-tighten. |
| S3-S08 | dev-principles DRY | `supabase/functions/storage-{create-upload-url,confirm-file,delete-file}/index.ts` lines 30-53 | **`trackError()` helper triple-duplicated** with identical shape across 3 storage EFs (`SOURCE`, `adminSupabase`, `trackError` function body). Per dev-principles "extract at 3, flag at 2": at 3 occurrences this should be in `_shared/`. Extract to `_shared/track-error.ts` exporting `createTrackError(source)`. Saves ~20 lines per fork and prevents the "fix in one, forget the others" sibling-drift class (already noted in ADR-0080). |
| S3-S09 | software-fundamentals F3 + dev-principles DRY | `supabase/functions/storage-create-upload-url/index.ts:34-39` + `confirm-file:27-34` + `delete-file:29-36` | **Rate-limit-config repetition + key prefix string drift.** Three storage EFs each declare `RATE_LIMIT_CONFIG = { maxRequests: 20, windowSeconds: 60 }` and use keys `storage:create:${user.id}`, `storage:confirm:${user.id}`, `storage:delete:${user.id}`. Extracting to `_shared/storage-rate-limit.ts` exporting `STORAGE_RATE_LIMIT_CONFIG` + `storageRateLimitKey(op, userId)` removes the magic-string risk (typo in `storage:create:` would silently double-count). At 3 occurrences this passes the extract-at-3 threshold. |
| S3-S10 | breaking-change-detection | `supabase/functions/_shared/storage-constants.ts:31-38` + `packages/storage/src/_internal/constants.ts` + SQL `is_valid_entity_type` | **Three-way mirror of `ALLOWED_MIME_TYPES` / `ALLOWED_ENTITY_TYPES`** with comment "Forks adding a new entity type must edit all three locations until a codegen step closes the gap" (line 8-12). Acknowledged as drift surface but no test enforces parity. Add a unit test in `packages/storage/src/_internal/edge-functions.integration.test.ts` (file already exists) that imports both TS sources and asserts set-equality. SQL parity needs a migration test or a `pg_proc` lookup script. Without enforcement, this WILL drift on the first fork that adds an entity type. |
| S3-S11 | code-r | `supabase/functions/storage-confirm-file/index.ts:115-119` + `storage-delete-file/index.ts:115-120` | **Invalid-UUID maps to 404 with comment "defeats enumeration probes."** Sound rationale. BUT: garbage-input 404 has no `WWW-Authenticate` header and the body is identical to "not owned by me" 404, so probes can't distinguish. Good. Only concern: the response body says `"File not found."` for input that is structurally invalid UUID. A debugging developer feeding garbage will be confused. Add a debug-only log (already done via no log here — they don't `trackError` for invalid UUID, which is correct: enumeration). Verdict: keep behavior, but add a comment noting "no log on purpose: noisy + enumerable" to prevent a future PR adding a log. |
| S3-S12 | code-r | `supabase/functions/_shared/email-html.ts:32-41` | **`baseLayout` hardcodes `lang="en"`.** Any fork shipping in another language inherits English. Add `lang` parameter with `"en"` default. Two-line fix; prevents accessibility drift in forks. |
| S3-S13 | code-r | `packages/hooks/src/use-realtime-channel.ts:117` | **`useEffect` deps array `[channel, event, queryClient]` correct, but `invalidateKey` is via ref.** Comment at line 14-17 explains the ref pattern (callers can pass fresh array). Good. BUT: if a caller passes a DIFFERENT `channel` while `invalidateKey` is also different, the channel re-subscribes (correct) but the old `invalidateKeyRef.current` is overwritten BEFORE the cleanup runs. Cleanup at line 112-116 doesn't use `invalidateKey`, so no leak. Verdict: actually correct. **(Removed on self-verification.)** |
| S3-S14 | sibling-drift | `packages/hooks/src/use-realtime-channel.ts:80-90` (silence warning) vs `use-realtime-profile.ts` (no silence warning) | **Dev-only silent-failure warning exists in `useRealtimeChannel` but NOT in `useRealtimeProfile`.** The two-layer ACL silent-failure risk (private=true + missing SELECT policy) applies equally to user-scoped private channels. Add the same 30s no-events warning to `useRealtimeProfile` for dev parity. The `user:{uid}:profile` channel is exactly the same failure surface as the static channels. |
| S3-S15 | code-r | `apps/web/components/realtime/app-settings-listener.tsx:48` | **SIGNED_IN branch rebuilds channel.** Comment: "Rebuild on token refresh AND on initial session restore so private=true broadcasts (when a fork enables them) inherit the freshly-restored JWT." Currently `app-settings-updates` is public-style (broadcast trigger is on app_settings; private=true on line 37 means it IS private). So this rebuild is necessary. But: `SIGNED_IN` fires on every cross-tab login AND on initial mount in some scenarios. Channel subscribe is cheap but not free; consider deduping with a `lastJwtRef` to skip rebuild when JWT is unchanged. Likelihood: low UX impact; flag as nice-to-have rather than should-fix. **(Demoted.)** |

### Nice-to-have (defer to slice 8)

| ID | Description |
|---|---|
| S3-N01 | `supabase/functions/storage-confirm-file/index.ts:172-192` + `storage-delete-file/index.ts:176-191` audit log fire-and-forget pattern duplicated. Extract `logAuditAsync(source, level, message, context)` helper. |
| S3-N02 | `apps/web/lib/email/index.ts` and `supabase/functions/_shared/email.ts` have parallel `if (!apiKey) dev-fallback` blocks with identical IDs (`dev_${Date.now()}`). Could be a shared constant `DEV_EMAIL_ID_PREFIX`. ADR-0080 two-adapters policy makes this nice-to-have only. |
| S3-N03 | `useRealtimeChannel:57` `typeof process !== "undefined" && process.env?.NODE_ENV !== "production"` — Next.js/Expo both inject `process.env.NODE_ENV` so the typeof guard is defensive. Replace with `process.env.NODE_ENV !== "production"` and rely on bundler. |
| S3-N04 | `apps/web/components/realtime/app-settings-listener.tsx:27-30` `useRouter` ref pattern with `useEffect` to sync. Idiom is fine but verbose; consider `useEvent` (React 19) when stable. |
| S3-N05 | `app-settings-listener.tsx` is in `apps/web/components/realtime/` (singleton). Slice 2 noted Convex-inspired factory plan. The `useRealtimeChannel` factory could absorb this listener pattern via a `mode: 'router-refresh'` option, removing the dedicated component. Defer to factory expansion (post-Slice 8). |
| S3-N06 | `supabase/functions/send-push/index.ts:82-98` `timingSafeEqual` fallback for non-Web-Crypto. Deno always exposes `crypto.subtle.timingSafeEqual` since 1.34; the fallback may never run. Remove for code clarity, or document as belt-and-suspenders. |

### What's handled well

- **Edge function shape is consistent** across 4 of 5 EFs: OPTIONS → method → auth → rate-limit → body cap → validate → business → log → envelope. `send-push` legitimately skips OPTIONS+origin (S2S only, documented at :100-102).
- **Two-adapters parity** between `supabase/functions/_shared/rate-limit.ts` and `apps/web/lib/security/rate-limit.ts` is excellent: same LRU-on-write eviction, same MAX_STORE_SIZE=10_000, same comments referencing ADR-0080. Caught only one drift (S3-S01 IP extraction direction).
- **Response envelope** uniformly applied. All 5 EFs return `{ data, error }` per `supabase/response-envelope.md`. Status codes 400/401/403/404/409/413/429/500/503 mapped correctly. `envelopeOk`/`envelopeError` helpers centralize the contract; no drift across 5 functions.
- **Storage workflow ordering**: `create-upload-url` does RPC-first then signed URL (orphan row recoverable); `delete-file` does DB soft-delete first then storage cleanup (orphan storage recoverable). Both explicitly justify in comments. The right invariants.
- **Storage two-adapter (`avatar.ts` + `file.ts`)** properly share `_internal/{validate-image,compress-image,timeout,with-retry,error-messages,types,constants}`. The "extract at 2 because they drifted before" comment in `with-retry.ts:6-9` is the right cultural artifact: prevention via shared helper, not policy.
- **AI Route Handler** has triple-layered rate limit (pre-auth IP, per-user, body cap) + lazy model construction (clean 503 on missing key). The defensive design vs spend-control is appropriate. (Token tracking gap is S3-C03.)
- **`useRealtimeChannel` factory** (post-slice-2) already consolidates 4 hooks; comment at :30-35 correctly excludes `useRealtimeProfile` and `useRealtimeNotifications` (different mechanism). Out-of-scope-by-design is documented.
- **Realtime cleanup** + TOKEN_REFRESHED + SIGNED_OUT branches present in both `useRealtimeChannel` and `useRealtimeProfile`. Per memory `realtime auth-event handling`, this addresses the ~1h-post-login channel death class.
- **`logout/route.ts`** uses `logAudit` not `logAuthEvent` with documented rationale (session is gone post-signOut, can't re-resolve userId from cookie). Captures `userIdBeforeSignOut` first. Correct.
- **`send-push` defensive guard** at :298-307 (ticket/chunk length mismatch) prevents stale-token misattribution to wrong user. The right paranoia.
- **`send-email` HTML sanitization** via `escapeHtml` + `safeUrl` + `baseLayout` in `_shared/email-html.ts`. XSS-safe by construction; the `resetUrlText` extra-escape at :320 is appropriate belt-and-suspenders.

### Verdict (code-reviewer)

**APPROVE WITH FIXES**. 3 critical (S3-C02 AI abort, S3-C03 AI usage logging, S3-C04 realtime race) should land in this slice. S3-C01 needs a quick verification of UNIQUE constraint and possibly no-op. 11 should-fix can be a follow-on PR; S3-S08/S09/S10/S14 are the highest-impact (DRY + sibling-drift prevention).

### Codification artifacts (slice 8) — code-reviewer additions

- [ ] Standard `agent-os/standards/global/ai-stream-abort-signal.md` (S3-C02): `streamText` MUST receive `abortSignal: req.signal`.
- [ ] Standard `agent-os/standards/global/ai-usage-logging.md` (S3-C03): every Vercel AI SDK route handler MUST log usage via `onFinish` to an `ai_usage_logs` table or audit log.
- [ ] Standard `agent-os/standards/supabase/edge-function-shared-helpers.md` (S3-S08, S09): per-EF rate-limit configs and trackError helpers belong in `_shared/`.
- [ ] Standard `agent-os/standards/supabase/storage-allowlist-parity-test.md` (S3-S10): mirror sets MUST have a parity test.
- [ ] Standard `agent-os/standards/supabase/realtime-dev-silence-warning.md` (S3-S14): private-channel hooks MUST surface dev-only silence warning.
- [ ] Rule `~/.claude/rules/csrf-fail-closed.md` (S3-S03): CSRF gates default to fail-closed; explicit ADR required to fail-open.
- [ ] CHANGELOG/Fixed: AI chat abort signal wired (S3-C02).
- [ ] CHANGELOG/Added: AI usage logging via onFinish (S3-C03).
- [ ] CHANGELOG/Fixed: useRealtimeProfile signedOut-during-setup race (S3-C04).

---

## Edge case findings (slice 3)

> Reviewer: edge-cases-reviewer (READ-ONLY). Scope: `supabase/functions/**`, `apps/web/app/api/ai/chat/route.ts`, `apps/web/app/api/auth/logout/route.ts`, `packages/hooks/src/use-realtime-*.ts` + `use-notification*.ts`, `packages/storage/src/**`.
> Counts (slice 3 only): **3 critical**, **9 should-fix**, **4 nice-to-have**.
> Overlap: S3-EC03 (AI abort) duplicates code-reviewer S3-C02 + performance-reviewer S3-P01. Treat as same finding; same fix. Other 15 are independent.

### Critical (must fix before merge)

| ID | Location | Edge case | What happens | Likelihood | Fix |
|---|---|---|---|---|---|
| S3-EC01 | `supabase/functions/storage-create-upload-url/index.ts:128`, `storage-confirm-file/index.ts:106`, `storage-delete-file/index.ts:107` | `req.json()` called WITHOUT body size cap. send-email + send-push + ai/chat all enforce a UTF-8 byte cap (64 KB / 256 KB / 64 KB) BEFORE parse. The 3 storage EFs skipped it. Defense-in-depth gap on attack surface that already passes auth. | An attacker with a valid JWT (and 20 req/min/op budget) sends a 100 MB JSON. The Deno isolate buffers the entire body in memory before Zod-style validation can reject it. Repeated across the 20 reqs/min window can OOM the function instance, knocking out file uploads for legit users. | weekly | Mirror the `send-email` pattern: `const raw = await req.text(); if (TEXT_ENCODER.encode(raw).byteLength > MAX_BODY_BYTES) return envelopeError("VAL_005", "Payload too large", 413, { origin });` then `JSON.parse(raw)`. 4 KB cap is plenty (fileId + entityType + entityId). |
| S3-EC02 | `supabase/functions/storage-create-upload-url/index.ts:166-167, 211-223`; `storage-delete-file/index.ts:7-9, 156-171` | Code documents a "janitor cron" that cleans up orphan `user_files` rows (after `createSignedUploadUrl` fails post-RPC) AND orphan Storage objects (after soft-delete succeeds but `storage.remove` fails). **No such janitor exists** in `supabase/migrations/**`. The `idx_user_files_unconfirmed` index supports it but the scheduled job was never created. `pg_cron` is not even installed. | Every signed-URL failure leaves a permanent `is_confirmed=false` row consuming the user's quota silently. Every Storage cleanup failure leaves a permanent orphan blob in `files`/`temp` buckets that no user can see or delete (rows are soft-deleted, RLS hides them, the storage object stays forever). Storage costs and DB row count diverge from reality. The comments lie about a safety net that does not exist; forks inherit the lie. | rare per-event, accumulates permanently | Either ship the janitor (pg_cron job + RPC `cleanup_orphan_user_files()` that DELETEs `is_confirmed=false AND created_at < now() - interval '24h'` then iterates storage.objects against user_files to find blobs with no matching row), OR remove the misleading "janitor will retry" claim from the comments and either surface the failure to the caller OR document the leak as known DEBT. Today the comment is a footgun. |
| S3-EC03 | `apps/web/app/api/ai/chat/route.ts:171-180` (DUPE of code-reviewer S3-C02, performance-reviewer S3-P01) | `streamText()` has no `abortSignal: req.signal`. If the browser closes mid-stream (user navigates away, kills tab), the route handler keeps the OpenRouter call alive until the model finishes generating the full completion. Tokens billed for output no one reads. | Daily for any chat UI. A user types a prompt that triggers a 3K-token response, then closes the tab at token 100. Bill grows. At any production fork running 1000 concurrent chats this is real money. | daily | `streamText({ model, system, messages, abortSignal: req.signal })`. Vercel AI SDK v6 propagates aborts to OpenRouter; tokens stop billing at the abort boundary. |

### Should-fix (fix in this slice or next)

| ID | Location | Edge case | What happens | Likelihood | Fix |
|---|---|---|---|---|---|
| S3-EC04 | `supabase/functions/storage-create-upload-url/index.ts:171` | Storage path uses MIME-derived extension (`.${ext}` from `MIME_EXTENSIONS[mimeType]`), NOT the original filename's extension. `safeName` is stored as `file_name` in the DB row, but the Storage object lives at a path with the MIME-claimed ext. If the client lies about `mimeType` (passes `image/jpeg` but uploads a PDF blob), the Storage object lands at `…/uuid.jpg` with PDF content. Server validates the CLAIMED `mimeType` against allowlist; never inspects bytes. | A fork's mobile client passes `file.type` from `expo-image-picker` (which is metadata, NOT content-derived). User picks a renamed PDF (`receipt.jpg` MIME-typed as `image/jpeg`). EF accepts. Storage object at `…/uuid.jpg` contains PDF. Browsers serving public URL may render incorrectly; `getPublicAvatarUrl()`-style code may serve PDF as image to other users. Magic-byte check exists CLIENT-side (`validate-image.ts`) but EF cannot enforce it. | weekly | Set `contentType` on the signed URL contract so Storage rejects content-type mismatch on PUT. Currently `uploadToSignedUrl(path, token, fileToUpload, { contentType: fileToUpload.type })` lets the client re-claim at upload time. EF should pass `contentType` into `createSignedUploadUrl` and Storage enforces match. Alternative: post-upload magic-byte verification via Edge Function trigger or `webhook`. |
| S3-EC05 | `supabase/functions/send-push/index.ts:255-265` (`messages` -> `tokenRows` mapping via `chunkStartIdx + idx`) | If `tokenRows` contains duplicate `(user_id, token)` pairs (race: two concurrent register_push_token calls before the FOR UPDATE prune is committed), `idByUser.get(row.user_id)` returns the SAME `notification_id` for two messages addressed to the same device. The same token gets pushed twice; if it's stale, `stalePairs` contains the same `(user_id, token)` twice. `delete_stale_push_tokens` must dedup or risk noisy idempotent DELETEs. | Even with S2-EC08 fix (FOR UPDATE prune in register_push_token), `get_push_tokens_for_users` reads outside a transaction with send-push. A device re-registering during the Expo POST window leaks duplicates. Rare per single user; weekly across a 1000-user blast. | weekly at scale | Dedup `tokenRows` by `(user_id, token)` after fetch: `const seen = new Set<string>(); tokenRows = tokenRows.filter(r => { const k = ${r.user_id} ${r.token}; if (seen.has(k)) return false; seen.add(k); return true; });`. |
| S3-EC06 | `apps/web/app/api/ai/chat/route.ts:42-46, 60-71` | Pre-auth IP rate limit runs BEFORE `getUser()`. `getClientIp` returns `"unknown"` when both `x-forwarded-for` and `x-real-ip` are missing. All callers with stripped headers (or non-Vercel platforms with different conventions) share bucket `chat-ip:unknown`. If 60 reqs hit `chat-ip:unknown` in a window, every subsequent unknown-IP caller is blocked. Inverse of the documented hardening in `send-email/index.ts:138-141` which fails CLOSED on missing IP. | Vercel: rare (headers always set). Non-Vercel forks (Render, Fly, custom Nginx): weekly; self-inflicted DoS where one bad caller hides all the rest. | rare in Vercel, weekly in alt deployments | Mirror `send-email`: when neither `x-forwarded-for` nor `x-real-ip` is present (and not in dev), reject 400 "Missing client IP header" instead of bucketing under `"unknown"`. |
| S3-EC07 | `packages/hooks/src/use-notifications.ts:86-145` | `realtimeRegistry` uses `WeakMap<QueryClient, Registration>`. The registration is keyed on the QueryClient instance, ref-counted across mounts. If the QueryClient is recreated (HMR in dev, or a fork that wraps Providers conditionally), the prior registration's channel is never torn down: WeakMap loses the key as the QueryClient becomes GC-eligible. The channel stays subscribed on the supabase-js client until the underlying Realtime socket closes. | HMR in dev produces 5+ orphan channels per session. Surface as `"you're already subscribed"` warnings or socket errors. Production unaffected unless QueryClient is intentionally recreated (per-tenant boundary, rare). | weekly in dev | Either drop the WeakMap pattern entirely (each consumer subscribes; supabase-js multiplexes over one socket anyway) OR track count per mount-cycle and accept duplicates for HMR. The current "module-scoped ref-counted" approach is over-engineered for the use case. |
| S3-EC08 | `packages/hooks/src/use-realtime-channel.ts:96-110`, `use-realtime-profile.ts:73-89`, `use-notifications.ts:155-162` | `onAuthStateChange` handles `TOKEN_REFRESHED` and `SIGNED_OUT`, but NOT `USER_UPDATED` (email/password change), `MFA_CHALLENGE_VERIFIED`, or `PASSWORD_RECOVERY`. On a password change supabase-js issues a new JWT but fires `USER_UPDATED`, not `TOKEN_REFRESHED`. Realtime channel keeps the old JWT and the `private=true` ACL gate silently rejects subsequent broadcasts. Subscribed status stays SUBSCRIBED, events stop arriving. | Daily for any user who changes their password or email. Channel goes dark. Dev mode 30s silence warning fires (good!); prod is silent. | daily | Add `if (event === "TOKEN_REFRESHED" \|\| event === "USER_UPDATED") { re-subscribe }` in all three hooks. |
| S3-EC09 | `supabase/functions/storage-confirm-file/index.ts:175-191`, `storage-delete-file/index.ts:176-192` | "Fire-and-forget" audit log: `.then`/`.catch` attached AFTER `envelopeOk()` returns. In Deno Deploy's isolate model, the request completing schedules the isolate for shutdown; promises with no awaiter are NOT guaranteed to complete. The log RPC may be cut off mid-flight, leaving silent audit gaps. | Daily under any moderate load. Audit gaps are critical for forensics (storage tracker is one of the few user-data trails). | daily under load | Use `EdgeRuntime.waitUntil(...)` (Supabase Functions exposes this) to extend the isolate lifetime through the log. Or hold the response until the log resolves (1-100ms degradation acceptable for audit reliability). |
| S3-EC10 | `apps/web/app/api/auth/logout/route.ts:40-46, 67-76` | CSRF gate fails-open when BOTH `origin` and `referer` are null. Comment justifies as "logout is idempotent", but the same fail-open lets a forged null-headers cross-origin request from a malicious page log an audit row with no IP (header parsing also null). Forensics show "user logged out at X" with no attribution; user can't tell if it was real. Combined with token-theft scenarios this is a forensic dead zone. | Modern browsers always send origin on cross-origin POST, so cross-origin is rare. Curl / non-browser callers can easily produce both-null. Note: code-reviewer S3-S03 already flags the fail-open; this is the FORENSICS angle of the same hole. | rare | Either fail-closed when both null (matches code-reviewer S3-S03 fix), OR enrich the audit row with `origin_status: "both_null"` so forensics can distinguish browser logout from non-browser. Current behavior is undetectable post-hoc. |
| S3-EC11 | `apps/web/app/api/ai/chat/route.ts:77-84` | `supabase.auth.getUser(bearerToken)` is called even when `bearerToken` is `undefined` (cookie-only auth). Supabase JS SDK treats `getUser(undefined)` as cookie-based and validates via Supabase Auth — a full network round-trip per request. Combined with the 60 req/min pre-auth budget that's 60 round-trips per IP per minute on every chat call. | At 1000 active users, that's 60K calls/min to Supabase Auth. Supabase Auth rate-limits ~30 req/sec per project = 1000/sec is at risk during peak. Hidden cost: per-request auth tax. | daily at scale | For chat (already rate-limited per user), `getClaims()` (local JWT parse, no network) is sufficient for soft validation. Reserve `getUser()` for sensitive operations needing server-trust. |
| S3-EC12 | `supabase/functions/send-email/index.ts:218-221` | `normalizeEmail(body.to) !== normalizeEmail(user.email)`. If `user.email` is `undefined` (rare: SSO/passwordless user without confirmed email), `normalizeEmail(undefined)` returns `undefined`. If a fork ever relaxes the Zod schema for `body.to` (today it requires a valid email so this is unreachable through schema), both sides could be `undefined` and `undefined === undefined` passes the check. | rare today, time-bomb for forks that relax email-confirmation flow | Add explicit guard: `if (!user.email \|\| !body.to) return envelopeError("AUTHZ_001", "Cannot send emails to other users", 403, { origin });`. Defense-in-depth. |

### Nice-to-have (defer to slice 8)

| ID | Location | Edge case |
|---|---|---|
| S3-EC13 | `packages/storage/src/_internal/timeout.ts:10` | `withUploadTimeout` rejects with generic `Error("Upload timed out after ${ms}ms")`. No `.status` field, so the retry policy in `with-retry.ts:74` classifies it as `status === null` → retryable network error. Result: timeouts trigger 2 extra retries, each at the same 30s/file-size-derived timeout. A single 30s timeout becomes a 90s+ user wait with no notification. Add `name: "TimeoutError"` and exclude from `defaultShouldRetryUpload`. |
| S3-EC14 | `supabase/functions/send-push/index.ts:227-239` | If `get_push_tokens_for_users` RPC fails, function returns `envelopeOk({...sent_count: 0})` with notifications already inserted. The caller cannot distinguish this from "user has no push tokens registered" (same payload). Add a discriminator field `tokens_lookup_failed: true` so the caller can retry the push step without re-inserting notifications. |
| S3-EC15 | `packages/hooks/src/use-realtime-channel.ts:80-89` | Dev-only 30s silence timer is reset on first event (good), but the `silenceTimer = null` reset only happens INSIDE the broadcast handler. If subscription succeeds, never receives an event, AND component unmounts before 30s, cleanup clears the timer but the closure over `sawEvent` is leaked (closure GC happens normally on unmount; harmless but worth a 1-line audit). |
| S3-EC16 | `apps/web/app/api/ai/chat/route.ts:149-153` | `messages.length > MAX_MESSAGES` returns 413, but does NOT validate individual message size. A single message with a 60K token payload (still under 64KB JSON cap) gets streamed to OpenRouter. Token bill amplified. Add per-message `content.length` cap (e.g., 8K characters per message). |

### What's handled well (slice 3, edge-cases lens)

- **CORS preflight handling**: every EF returns proper CORS headers on `OPTIONS`. The "browser cached 24h preflight stale-after-EF-update" attack vector is mitigated because the project's `_shared/cors.ts` returns `Access-Control-Max-Age` tuned for the use case (verified via cors.ts; preflight cache cannot mask EF logic update because OPTIONS reflects current logic + non-OPTIONS reflects EF code, decoupled).
- **Two-adapters rate-limit drift**: ADR-0080 enforced; Node + Deno rate limiters share LRU-on-write + MAX_STORE_SIZE.
- **Constant-time bearer compare in send-push** (line 82-98): defends timing attacks on service key.
- **Body byte cap measured in UTF-8 bytes, not string.length** (send-email, send-push, ai/chat): the emoji-as-2-UTF16 trap is explicitly documented and avoided. Then forgotten in storage EFs (S3-EC01).
- **Storage delete order (DB first, Storage second)**: orphan-storage is recoverable, orphan-row visible to user is not. Correct trade-off, BUT the recovery mechanism is missing (S3-EC02).
- **`confirm_user_file` idempotency**: same `(entity_type, entity_id)` returns `was_idempotent=true`; different entity raises 40001 conflict. Race-condition guarded in DB.
- **Pre-auth IP rate limit in ai/chat**: bounds the cost of auth-flood attacks even when no user_id is consumable.
- **Stale push token cleanup**: `delete_stale_push_tokens` scoped by `(user_id, token)` pairs, not blanket-DELETE by token. Avoids one user's stale token wiping another user's valid token for the same device.
- **`send-push` defensive guard** at lines 298-307 (ticket/chunk length mismatch): correctly skips stale-token detection rather than misattributing across the off-by-one.
- **Logout audit captures userIdBeforeSignOut** before `signOut()` clears the session. Correct ordering.
- **send-email "skipped" path returns 200**: caller cannot infer gating from status code, defeating template-enumeration via timing/status.

### Verdict (edge-cases)

**REQUEST CHANGES**. S3-EC01 (missing body cap on storage EFs) is defense-in-depth on an auth'd surface, so non-fatal but trivial to close. S3-EC02 (phantom janitor) is the highest-signal finding: 5 source comments promise a safety net that does not exist; this gap rides every fork forward silently. S3-EC03 (no abortSignal in AI chat) duplicates code-reviewer S3-C02 and performance-reviewer S3-P01; treat as one consolidated fix. Slice 3 should fix at least S3-EC01-03 before promoting to dev.

### Codification artifacts (slice 8) — edge-cases additions

- [ ] Standard `agent-os/standards/supabase/edge-function-body-cap.md` (S3-EC01): every Deno EF that accepts JSON MUST measure UTF-8 bytes BEFORE parse and reject 413 over a per-endpoint cap.
- [ ] Janitor RPC + pg_cron job: `cleanup_orphan_user_files()` deletes `is_confirmed=false AND created_at < now() - interval '24h'` rows and reconciles orphan Storage blobs against `user_files` (S3-EC02). Either ship or remove the lying comments.
- [ ] Standard amend `supabase/realtime-by-default.md` (S3-EC08): auth-state listeners MUST handle `USER_UPDATED` alongside `TOKEN_REFRESHED` + `SIGNED_OUT`.
- [ ] Standard `agent-os/standards/supabase/edge-function-waituntil.md` (S3-EC09): fire-and-forget log writes in Deno EFs MUST use `EdgeRuntime.waitUntil(...)` or be awaited inline. Closing the audit-gap class.
- [ ] Standard amend `agent-os/standards/supabase/storage-rls-exception.md` (S3-EC04): document mime-type vs magic-byte trade-off; signed-URL flow MUST pass `contentType` constraint to Storage.
- [ ] Standard `agent-os/standards/supabase/realtime-token-event-coverage.md` (S3-EC08): table of supabase-js auth events vs which hooks must respond.
- [ ] Standard `agent-os/standards/global/ai-message-size-cap.md` (S3-EC16): per-message content length cap in addition to overall body cap.
- [ ] Rule `~/.claude/rules/no-comment-promises-without-impl.md` (S3-EC02): comments that promise an external safety net (cron, janitor, retry) MUST link to the actual implementation file/migration or be flagged.
- [ ] CHANGELOG/Security/Fixed: body size cap on storage-create/confirm/delete EFs (S3-EC01)
- [ ] CHANGELOG/Fixed: AI chat abortSignal propagation (S3-EC03, dedupe with code-reviewer S3-C02)
- [ ] CHANGELOG/Security/Fixed: USER_UPDATED handling in realtime hooks (S3-EC08)
- [ ] CHANGELOG/Added: storage janitor cron OR doc-only remove janitor claims (S3-EC02)
- [ ] CHANGELOG/Security/Fixed: pre-auth IP rate-limit fails closed on missing headers (S3-EC06)

---

## Architecture findings (slice 3)

Reviewer: architecture-reviewer (Principal Architect). Worktree: `feat/review-slice-3-edge-rt`.
Scope: Edge Functions (5) + Route Handlers (2) + Realtime hooks (6 channels) + `@pareto/storage` adapters + `_shared/` modules + edge-function inventory.
Lens order: layer fit (ADR-0062), data ownership (RPC > EF), two-adapters drift (ADR-0080), realtime topology, deep-module discipline (F3), provider coupling, dormant surface, sibling drift in `_shared/`.

### Summary

| Severity | Count |
|----------|-------|
| Critical | 1 |
| Should-fix | 5 |
| Nice-to-have | 4 |
| Pre-existing (informational) | 1 |

Verdict: **APPROVE WITH FIXES**. The layer hierarchy is honored throughout: EFs are thin orchestration over fat RPCs; Route Handlers are reserved for cookie-bound (logout) and streaming (AI) cases that EFs cannot serve; storage is correctly split between client-direct (Storage RLS, hot path) and EF chain (entity-linked audit). One critical (sibling drift within `_shared/` log-write contract) and five should-fix items are robustness + parity gaps. None undermine the architectural design.

### Critical

| ID | Check | File:Line | Description | Fix |
|----|-------|-----------|-------------|-----|
| ARCH-S3-001 | #3 SSoT / #9 pattern consistency | `supabase/functions/send-push/index.ts:113-120` (uses `logSystemEvent`) vs `supabase/functions/storage-{create-upload-url,confirm-file,delete-file}/index.ts:39-53` (uses `serviceClient.rpc('log_event', ...)`) | Sibling drift in `_shared/` service-role log-write contract. `send-push` writes service-role logs via `logSystemEvent()` (direct `serviceClient.from('system_logs').insert(...)`) with documented rationale: the `log_event` RPC's PostgREST schema-cache layer once silently swallowed a typo (the `log_error -> log_event` incident, Wave 2). The three storage EFs write the same class of service-role logs via `serviceClient.rpc('log_event', ...)`. Same purpose, two implementations: the PostgREST-cache risk applies equally to BOTH paths. The rationale that justifies one rejects the other. A future schema-cache regression silently breaks half the EFs while the other half survives. | Pick ONE: either move storage EFs to `logSystemEvent()` direct INSERT (recommended; aligns with F3 deep-module argument that observability never breaks the caller) OR move send-push back to `log_event` RPC. Whichever wins becomes the canonical service-role log path in `_shared/system-log.ts`; storage `trackError()` collapses to call it. ADR needed: "service-role EFs write to `system_logs` via direct INSERT; `log_event` RPC is for in-DB callers only (triggers, RPCs)". |

### Should-fix

| ID | Check | File:Line | Description | Fix |
|----|-------|-----------|-------------|-----|
| ARCH-S3-002 | #3 SSoT / #13 data ownership / cross-platform parity | `apps/mobile/src/lib/storage/resolve-avatar-url.ts:14-18` vs `apps/web/components/auth/auth-button.tsx:5` (uses `getPublicStorageUrl` from `@pareto/db/storage`) | Two implementations of "build avatar public URL from path". Web uses canonical `getPublicStorageUrl(STORAGE_BUCKETS.AVATARS, path)` shared from `@pareto/db/storage`. Mobile re-derives the logic inline reading `EXPO_PUBLIC_SUPABASE_URL` directly. Same business rule (avatars bucket is public; build `{supabaseUrl}/storage/v1/object/public/avatars/{path}`); two sources of truth. A fork renaming the avatars bucket or changing the public-URL scheme MUST edit both. Violates ADR-0089 cross-platform parity (Web-First Parity Flow). | Promote `resolveAvatarUrl` to `packages/utils/src/` or extend `@pareto/db/storage` to expose `resolveAvatarUrl(path)` that reads the URL from the supabase-js client (mirroring `avatar.native.ts:getSupabaseUrl`). Mobile and web import the same helper. |
| ARCH-S3-003 | #11 resilience / serverless-webhook-reliability | `supabase/functions/send-push/index.ts:121-391` | Synchronous fan-out without response-first split. Caller awaits: bulk_insert_notifications RPC -> get_push_tokens_for_users RPC -> Promise.allSettled of N chunks (each `EXPO_FETCH_TIMEOUT_MS=10_000`) -> delete_stale_push_tokens RPC -> audit log -> response. For 1000 user_ids the slow-path is up to 10s if any chunk lingers. Today's only callers are out-of-band (zero in-app `functions.invoke('send-push')`), so this is acceptable in isolation. The first in-band caller (RPC trigger via pg_net, in-band notification on a critical user action) inherits the full latency. Per `agent-os/standards/supabase/serverless-webhook-reliability.md` response-first pattern. | Split critical path (notifications INSERT) from non-critical (Expo POST + stale-token cleanup + audit). Return `{notification_ids, recipient_count}` to caller AFTER the DB INSERT; invoke a separate async EF (`send-push-deliver`) for the Expo fan-out + cleanup + audit. Caller knows messages were stored; delivery proceeds independently. ADR needed: "send-push as a queue + worker pattern". |
| ARCH-S3-004 | #7 over-engineering / YAGNI / change-burden-of-proof | `supabase/functions/send-push/index.ts` (entire file) | `send-push` has ZERO in-app callers. Grep `supabase.functions.invoke("send-push")` in `apps/` returns nothing. No DB trigger calls it (would require pg_net or http extension; not configured). No cron schedule references it. The function is shipped, deployed, tested, and documented in the inventory but currently dormant. Push tokens are registered (`register_push_token`) and pruned, but nothing dispatches. This is "build for hypothetical future" surface that costs maintenance attention every review cycle (slices 1, 2, 3 have all touched it). Per `change-burden-of-proof.md`: a change without signal is churn; the same applies to keeping code without signal. The reviewer brief itself misread the function as Postgres-trigger-driven, which the code refutes. | Option A: keep + add `// status: dormant — first caller TBD` comment at the top + a `scripts/notify-cron-example.ts` to make it discoverable. Option B: move to `supabase/functions/_examples/send-push/` (folder already exists) so it ships only on demand. Recommendation: B. ADR documenting "deploy-on-demand pattern for template-shipped-but-unwired features". |
| ARCH-S3-005 | #6 abstraction / provider coupling | `supabase/functions/_shared/email.ts:60` + `apps/web/lib/email/index.ts:70` (Resend hardcoded); `apps/web/app/api/ai/chat/route.ts:17-32` (OpenRouter hardcoded); `supabase/functions/send-push/index.ts:32` (Expo Push hardcoded) | Provider coupling in a forkable template. A fork swapping Resend -> Postmark/SES requires editing TWO files (Deno + Node). A fork swapping OpenRouter -> Vercel AI Gateway -> direct Anthropic requires editing the chat route handler body. A fork swapping Expo Push -> Firebase Cloud Messaging requires rewriting send-push. There is no thin "mailer" or "ai-provider" or "push-provider" adapter interface; SDK calls are inline. For an internal SaaS this is fine; for a template targeting "SaaS, marketplaces, internal tools, admin dashboards, portals, community, booking, CRM/ERP, e-commerce, fintech" (CLAUDE.md target apps), forking friction multiplies. | Extract a one-function interface per provider: `_shared/email-providers/resend.ts` + sibling files for alternatives; `_shared/email.ts` becomes a router selecting by env var. Mirror on Node side. Same for AI: promote existing `getModel()` to `_providers/openrouter.ts` with sibling `anthropic.ts`, `vercel-gateway.ts`, gated by `AI_PROVIDER` env. Same for push: `_providers/expo.ts` + `fcm.ts`. Forks change ONE env var. ADR needed: "provider-agnostic adapter pattern for fork-time swap". |
| ARCH-S3-006 | #15 testability / two-adapters / observability | `apps/web/app/api/ai/chat/route.ts:42-47` (`getClientIp`) + `apps/web/lib/security/rate-limit.ts` (whole file) | Two adapters with the same name (`checkRateLimit`) but different surface area = silent contract drift. The Deno `_shared/rate-limit.ts` exposes `extractClientIp()` + `rateLimitKeyFromRequest()` with explicit IP-header trust order (cf-connecting-ip > x-real-ip > rightmost x-forwarded-for) and fail-closed semantics. The Node `apps/web/lib/security/rate-limit.ts` exposes only `checkRateLimit`. The chat route compensates with its own inline `getClientIp` that takes leftmost x-forwarded-for and falls back to the literal string `"unknown"` (pooling all anonymous callers into one bucket). A future Route Handler needing IP rate limit will copy this helper (further drift) or import nothing. The abstraction belongs in the rate-limit module on BOTH adapters. Mirrors SEC-S3-005. | Port `extractClientIp` + `rateLimitKeyFromRequest` from Deno to Node. Have chat route call `rateLimitKeyFromRequest(req, 'chat-ip')` and fail-closed on null (mirror send-email line 138-141). Architectural rule: two adapters share names ONLY when they share surface area; otherwise rename or extend the smaller one. |

### Nice-to-have

| ID | Check | File:Line | Description | Fix |
|----|-------|-----------|-------------|-----|
| ARCH-S3-007 | #5 module coupling / boundary leak | `packages/storage/src/avatar.native.ts:46-54` (`getSupabaseUrl`) | The native adapter reaches into the supabase-js client object via `(client as unknown as { supabaseUrl?: string }).supabaseUrl` to discover the REST URL for the FormData upload. This is a private-implementation-detail dependency on supabase-js internals. The inline comment justifies it ("keeps packages/storage free of process.env reads") but a supabase-js minor version bump that renames the property silently breaks every mobile avatar upload. | `@pareto/db` (the package that owns the client construction) should expose `getSupabaseRestUrl()` as a public function. Storage adapter calls THAT, not the leaky cast. Boundary fix: `@pareto/db` owns its REST URL semantics; `@pareto/storage` consumes the contract. |
| ARCH-S3-008 | #9 pattern consistency / CORS posture | 5 EFs + 2 Route Handlers | Seven server endpoints, five CORS postures: send-email/storage-* use `corsHeaders(origin)` from `_shared/cors.ts` (allowlist echo); send-push intentionally omits CORS (service-role only, no browsers); logout uses Origin/Referer for CSRF, not CORS; AI chat returns no CORS headers (mobile invokes via SDK, not browser fetch). Documented per-function in comments, but no central architectural rule. A future EF/Route-Handler author has to pick from 5 examples. | Add a comment block at the top of `_shared/cors.ts` documenting 4 personas: "user-callable from browser" (allowlist), "service-to-service" (omit), "CSRF-sensitive Route Handler" (Origin/Referer match), "SDK-only mobile/Node" (no headers needed). Plus a one-line decision tree. |
| ARCH-S3-009 | #7 over-engineering / deploy safety | `supabase/functions/_examples/` (folder exists alongside deployable EFs) | The `_examples/` folder sits in the same path tree as `send-email`, `send-push`, `storage-*`. If `supabase/config.toml` does not exclude `_examples/` from `functions.deploy`, every fork ships skeleton EFs to its Supabase project. Architectural rule: only deployable EFs should live in `supabase/functions/`. | Verify `supabase/config.toml` excludes `_examples/` from the deploy set. If not, exclude it. Alternative: move to `docs/examples/edge-functions/` so the path itself signals non-deployable. |
| ARCH-S3-010 | #15 testability / future deep-module candidate | `apps/web/app/api/auth/logout/route.ts:25-46` | The Origin/Referer CSRF check is inline in the route handler (15 lines: `matchesOrigin` helper + check). There is no `apps/web/lib/auth/csrf-check.ts` shared helper. A future Route Handler needing the same CSRF posture (account-delete, change-email, payment-confirm) will copy this 15-line logic. Per F3 deep modules: the check is shallow but THREE consumers would mean it deserves its own seam. Today only one consumer exists. | When the second CSRF-sensitive Route Handler arrives, extract `verifySameOriginPost(req): { allowed: boolean, origin: string|null, referer: string|null }`. Today: leave inline, add `// TODO: extract when 2nd CSRF-sensitive route handler appears` so the trigger is visible. |

### Pre-existing (informational)

| ID | Check | File:Line | Description |
|----|-------|-----------|-------------|
| ARCH-S3-011 | #16 migration safety | `supabase/migrations/.../broadcast_*_change` triggers vs realtime hook channel-name strings | Broadcast trigger functions emit `realtime.send(topic, ...)` and the topic strings must match the client `supabase.channel(NAME)` strings. Today they do (verified: `app-settings-updates`, `admin-users-updates`, `legal-pages-updates`, `audit-logs-updates`, `user:{uid}:profile`). A future migration renaming a broadcast topic without updating the client = silent breakage (channel subscribes successfully, never receives). Pre-existing across slices 1-3, not in this diff. Already partially covered by `~/.claude/rules/breaking-change-detection.md` realtime channel impact check. Informational only. |

### What's done well

- **Layer hierarchy honored** (ADR-0062). RPC > EF > Route Handler > Server Action. Storage workflows: EFs (orchestration: validation + rate limit + signed URL minting + audit) sit over RPCs (ownership: `create_user_file`, `confirm_user_file`, `soft_delete_user_file` enforce RLS + business invariants). EFs are thin; RPCs are fat. Storage EFs do not embed SQL-pure logic.
- **Route Handler choices justified inline.** `apps/web/app/api/ai/chat/route.ts:1-12` opens with a "Use this when / Don't use this when" decision block matching `backend-layer-selection.md`. `logout/route.ts:7-24` documents the CSRF rationale + audit timing constraint that disqualifies the Edge Function alternative (cookie-bound session). Both pass the layer-selection bar with a stated reason; not by default.
- **No webhooks in Route Handlers.** Per CLAUDE.md inviolable rule "NEVER put webhooks in `apps/web/app/api/` if mobile exists". Confirmed: zero webhook receivers under `apps/web/app/api/**`. Only 2 route handlers exist (auth/logout, ai/chat); neither is webhook-driven.
- **Realtime factory pattern is correctly deep, not god-hook.** `useRealtimeChannel` consolidates 4 near-clone hooks (admin-users, audit-logs, legal-pages, notification-flags) behind a 3-string interface. The 2 inline hooks (`useRealtimeProfile` user-scoped broadcast, `useRealtimeNotifications` postgres_changes/RLS) + `AppSettingsRealtimeListener` (router.refresh side effect) are NOT folded in because they differ in MECHANISM, not in CONFIGURATION. Per F3 (deep modules): the factory is the right shape for the homogeneous case; the 3 inline hooks are each their own deep module (simple void interface, complex impl with race guards, ref counting, router refresh). Adding postgres_changes + user-scoped + side-effect-only variants to the factory would create a 3-mode god-hook. Correct architectural restraint.
- **Two-layer realtime ACL.** Every broadcast: server-side `realtime.send(..., private => true)` + client-side `{config: {private: true}}` + RLS SELECT policy on `realtime.messages`. 5 of 5 broadcasts respect the pattern. The factory hook + `app-settings-listener` + `use-realtime-profile` all opt in; postgres_changes hook correctly DOES NOT opt in (different ACL source: notifications table RLS).
- **TOKEN_REFRESHED + SIGNED_OUT handled in 4 of 4 channel sites.** Slice-1 lesson applied: factory, profile, notifications, app-settings-listener all rebuild on token refresh and tear down on sign-out. No 1-hour-after-login silent-death class of bug.
- **Storage 3-step contract (create -> upload -> confirm) is correct verbosity, not slop.** Each step is a distinct boundary: create (DB row + ownership + signed URL), upload (Storage SDK direct, no EF in path = no cold-start tax on the byte transfer), confirm (entity link audit). The RPC-first ordering is documented inline: a failed RPC leaves no orphan signed URL. The 3-step is the cost of "audit + entity linkage + rate-limited validation + RLS ownership all enforced server-side". Not removable without dropping a guarantee.
- **Two intentional storage shapes** (`uploadAvatar` SDK-direct vs `uploadFile`/`linkFile`/`deleteFile` EF chain) documented at top of `packages/storage/src/index.ts:1-32` with a clear cost/benefit table. The asymmetry is design, not oversight. Forks needing uniform EF-only (fintech/HIPAA) can swap one adapter body; the interface stays stable. Good architectural foresight.
- **`_shared/` composition density.** Every EF imports from `_shared/cors|envelope|supabase-client|rate-limit|logger|storage-constants|email-html|system-log|email`. Zero copy-paste of these primitives. The one acknowledged duplicate (`database.types.ts` mirrored from `packages/types/`) is documented as a Deno-runtime constraint with the sync script named (`pnpm supabase:gen:types`); a hand-edit warning sits in the file header.
- **Two-adapters discipline acknowledged.** Both email adapters (Deno + Node) and both rate-limit adapters reference ADR-0080 explicitly with cross-adapter pointers in module headers. The drift that exists (ARCH-S3-006 / SEC-S3-005) is contract drift on rate-limit IP-extraction, not on the email path. The architectural posture is correct; one module is behind.
- **Edge Function inventory** (`docs/architecture/technical-inventory/edge-functions.md`) describes each function's auth model, trigger, payload shape, and key invariants. The `_shared/` helpers are catalogued separately. Inventory matches code.
- **Margin-free storage adapters.** `@pareto/storage` exports two interfaces (avatar, file) with identical shape across web and native. `apps/web/lib/storage/avatars.ts` and `apps/web/lib/storage/constants.ts` are pure re-export shims (1-line files). Cross-platform parity (ADR-0089) is real: change the adapter, both surfaces inherit.
- **Edge Function as adapter, RPC as core.** Storage EFs do orchestration (rate limit, validation, audit logging) but ALL data ownership lives in RPCs. EF: 80% control flow + 20% data. RPC: 100% business invariants + RLS enforcement. Correct separation.
- **Dependency direction.** EFs depend on RPCs (downward via `supabase.rpc(...)`); RPCs depend on tables (downward); hooks depend on EFs (downward via `supabase.functions.invoke(...)`); components depend on hooks (downward). No upward edges. UI never reaches into `_shared/` or `supabase/functions/`.
- **CORS module fails closed in production.** `_shared/cors.ts:13-15` throws on import if `ALLOWED_ORIGINS` is empty AND `ENV === 'production'`. A misconfigured fork breaks loud at boot, not silent at runtime. Architectural pattern worth replicating elsewhere (the email module does NOT have this; see SEC-S3-009).
- **System-log direct INSERT rationale in send-push** is well-documented (`_shared/system-log.ts:1-15`): the `log_event` RPC adds PostgREST schema-cache failure surface that once silently swallowed a typo. The architectural argument is correct; the drift is that this lesson was not applied to the storage EFs (ARCH-S3-001).

### Codification artifacts (slice 8) — architecture additions

- [ ] ADR: "Service-role EFs write to `system_logs` via direct INSERT; `log_event` RPC is for in-DB callers only (triggers, RPCs)" (ARCH-S3-001). Aligns send-push and storage EFs on a single log-write path.
- [ ] Standard `agent-os/standards/global/service-role-log-write-pattern.md` (ARCH-S3-001): document the direct-INSERT pattern + when to use `log_event` RPC (in-DB callers only).
- [ ] ADR: "Provider-agnostic adapter pattern for fork-time swap" (ARCH-S3-005). Email, AI, and Push providers behind a thin interface; fork changes one env var per domain.
- [ ] ADR: "send-push as a queue + worker pattern" (ARCH-S3-003). Response-first split between notifications INSERT and Expo fan-out.
- [ ] Standard `agent-os/standards/supabase/dormant-edge-function-policy.md` (ARCH-S3-004): EFs without in-app callers move to `_examples/` or are gated by a feature env var; never deployed-by-default.
- [ ] Standard amend `agent-os/standards/global/cross-platform-development.md` (ARCH-S3-002): public-URL builders for shared storage buckets MUST live in `packages/utils/` or `@pareto/db/storage`; never inline per-platform.
- [ ] Standard amend `agent-os/standards/supabase/cors-shared-module.md` (ARCH-S3-008): 4-persona decision tree (browser allowlist / service-role omit / CSRF-sensitive Route Handler / SDK-only).
- [ ] Standard `agent-os/standards/supabase/edge-function-examples-folder.md` (ARCH-S3-009): `supabase/functions/_examples/` MUST be excluded from `functions.deploy` in `config.toml`; verify on fork.
- [ ] Inventory update `docs/architecture/technical-inventory/edge-functions.md`: add a `Status` column distinguishing `active` (in-app callers) from `dormant` (template, awaiting fork wiring). `send-push` -> dormant.
- [ ] Rule `~/.claude/rules/dormant-edge-function-deploy-gate.md`: when an EF is added without an in-app caller in the same PR, flag for ADR or move to `_examples/`.
- [ ] Standard `agent-os/standards/global/cross-adapter-surface-area-parity.md` (ARCH-S3-006): two adapters sharing a function name (e.g., `checkRateLimit` in Deno + Node) MUST share surface area; smaller adapter extends to match or renames.
- [ ] CHANGELOG/Architecture/Should-fix: service-role log-write unified to direct INSERT pattern (ARCH-S3-001).
- [ ] CHANGELOG/Architecture/Should-fix: `resolveAvatarUrl` promoted to shared cross-platform helper (ARCH-S3-002).
- [ ] CHANGELOG/Architecture/Should-fix: Node rate-limit gets `extractClientIp` + `rateLimitKeyFromRequest` parity with Deno (ARCH-S3-006).
- [ ] CHANGELOG/Architecture/Should-fix: `send-push` either moved to `_examples/` or gated by env var (ARCH-S3-004).

## Security findings (slice 4)

Reviewer: security-reviewer (opus) | Branch: review-slice-4-packages | Date: 2026-05-22
Scope: packages/db, packages/hooks, packages/validators, packages/storage
Verdict: APPROVE WITH SUGGESTIONS (0 P0, 0 P1, 4 P2, 3 P3)

Summary counts: 0 critical, 0 should-fix, 4 medium, 3 informational.

### P2 medium

- [ ] **SEC-S4-001 (P2 / Input validation):** `packages/storage/src/_internal/types.ts:21` `unwrapEnvelopeOrThrow` re-throws `envelope.error.message` directly to the UI without passing through the `USER_FACING_MESSAGES` allowlist in `@pareto/db/errors`. Three call sites (`uploadFile`, `linkFile`, `deleteFile`) catch any subsequent error via `toUploadUserMessage`, but THIS specific throw bypasses the defense-in-depth allowlist that ADR-0090 introduced. Impact: if an Edge Function regressed and started forwarding raw Postgres / Storage errors inside `envelope.error.message` (column names, internal hints), they would surface to the end user. Fix: have `unwrapEnvelopeOrThrow` wrap the envelope message via `toUploadUserMessage` or with a passed-in sanitizer; never trust the EF-provided string verbatim. Codify in `agent-os/standards/global/error-sanitization.md`: "EF envelope `error.message` is untrusted; sanitize at every boundary, not only at the catch block."
- [ ] **SEC-S4-002 (P2 / Storage validation):** `packages/storage/src/avatar.native.ts:61-90` skips magic-byte validation on RN (`expo-image-picker` MIME filter only) AND skips the client-side `file.size > FILE_UPLOAD_MAX_SIZE_BYTES` check that `file.ts:89` enforces. The avatar adapter only enforces `maxSizeMB: 1` on compression output; a hostile RN client could call `uploadAvatar` directly with a multi-hundred-MB file URI, hitting `expo-image-manipulator` first (which may succeed or OOM) before any size gate. Web adapter (`avatar.ts:48`) DOES call `validateImageMagicBytes`. Defense-in-depth gap. Fix: add an explicit `fileSizeBytes` precheck in `avatar.native.ts` before `compressImage` (e.g., `RNFS.stat(uri)` or read FileInfo from `expo-file-system`), reject above a max-input cap (10 MB pre-compression is generous for an avatar). Codify in `agent-os/standards/supabase/storage-rls-exception.md` as "Adapter parity rule: each two-adapters surface must enforce equivalent client-side size + content checks; documenting the asymmetry in a code comment is NOT enough."
- [ ] **SEC-S4-003 (P2 / Validator hygiene):** `packages/validators/src/admin-schemas.ts:12-16` and `password-schemas.ts:5-8` do not call `.trim()` or `.toLowerCase()` on email inputs. Two consequences: (a) `"  user@x.com  "` and `"USER@x.com"` create different account candidates on signup, and (b) admin-edit-user accepts trailing whitespace in firstName/lastName. RLS lookups on `auth.users.email` use the canonical lowercased form Supabase stores, so a leading space in the user-typed email at login produces a 401 with no UX hint. Fix: add `.trim().toLowerCase()` (via `.transform()` after `.email()`) on `emailSchema`; `.trim()` on `firstName`/`lastName` in `adminEditUserSchema`. Codify in a new `agent-os/standards/global/zod-string-normalization.md`: "Zod schemas for user-typed identifiers (email, username) MUST `.trim().toLowerCase()` before validation. Display names MUST `.trim()`." Cross-reference from `agent-os/standards/global/input-value-limits.md`.
- [ ] **SEC-S4-004 (P2 / PII in logs):** `packages/hooks/src/use-admin-users.ts:153`, `use-admin-audit-logs.ts:155`, `use-app-settings.ts:45,67`, `use-profile.ts:167` all install `meta: { errorHandler: (err) => console.error("[pareto/hooks] query error", err) }`. The error object from React Query when a mutation/query fails carries the input variables it was called with. `useAdminUsers` calls `get_admin_users` with `p_search` (raw user-typed search, can include email substrings); `useUpdateOrganizationName` mutation passes `name` (org name). A network-level error wraps the request body in `cause`, which `console.error` recursively prints. Same applies to `use-profile.ts:96` (only logs `Object.keys` -> good) but the OTHER call sites blindly log `err`. Browser DevTools + future session-replay tools (LogRocket, Sentry Replay) ingest these. Fix: pass `err.message` only (or a sanitized shape: `{ name: err.name, code: err.code }`), never the raw err. Codify in `agent-os/standards/global/error-sanitization.md` (section "Client-side logging"): "Hook-level `console.error` MUST log only `err.message` and known-safe metadata; never the raw error object. Reason: cause chain may include request body which carries PII."

### P3 informational

- [ ] **SEC-S4-005 (P3 / Enumeration):** `packages/db/src/errors.ts:69` ships `user_already_exists: "An account with this email already exists."` as a distinct copy from `invalid_credentials`. The inline comment correctly notes this is anti-enumeration-sensitive and Pareto ships with email confirmations OFF (Supabase returns success + `identities=[]` instead of the AuthError). Forks that flip `enable_confirmations = true` in `supabase/config.toml` will surface this string from a catch-AuthError handler, leaking signup enumeration. The comment is good; what is missing is an enforceable gate. Fix: add `agent-os/standards/global/dev-vs-prod-config-split.md` (already referenced in security-review skill) check that flags when `enable_confirmations = true` AND the catch-handler can hit `user_already_exists`. Or: alias `user_already_exists` to the generic FALLBACK_MESSAGE and put a comment "forks that enable confirmations MUST split this entry per their UX needs". Lower-friction.
- [ ] **SEC-S4-006 (P3 / Auth header in retried fetch):** `packages/storage/src/avatar.native.ts:107` puts `Authorization: Bearer ${session.access_token}` into a fetch retried up to 3x by `withRetry`. The header is fresh per attempt (FormData is re-built inside the closure), so a TOKEN_REFRESHED mid-retry will NOT silently send the old token (good). The risk is observability: if `reportError` ever logs `fetch.headers` (Sentry does this by default unless filtered), the bearer leaks into the SaaS log. The inline comment at line 105-106 already warns. Codify: add a top-level Sentry/PostHog config gate as a standard `agent-os/standards/global/observability-header-redaction.md` ("Sentry MUST redact `Authorization`, `Cookie`, `x-supabase-*` headers; verify on every fork via `beforeSend`"). Sister to ADR-0022.
- [ ] **SEC-S4-007 (P3 / Theme preference fail-open):** `packages/hooks/src/use-profile.ts:55-59` logs an unexpected `theme_preference` value but falls back to `"light"` and returns a valid Profile object. If a DB regression let a string like `"<script>"` reach the cache, the hook would silently swap it for `"light"` and the UI never breaks. This is the right ergonomic call. However, the same defensive pattern is NOT applied to `appRole` (`isProfileRaw` returns false instead, throwing `FALLBACK_MESSAGE`). Inconsistency makes future maintainers guess. Codify: add a comment block at `isProfileRaw` (line 39) explaining the asymmetry: "Theme is enum + display-only -> fail-open with default. AppRole is security-critical -> fail-closed and throw." Better: a unit test that asserts an unknown `app_role` throws.

### Security audit notes (positive observations)

- `packages/db/src/client.native.ts`: uses `expo-secure-store` (NOT AsyncStorage). Includes try/catch guards around `getItemAsync/setItemAsync/deleteItemAsync` that report errors via `reportError` (no token in payload). PKCE flow forced for OAuth. Singleton pattern justified. Clean.
- `packages/db/package.json`: NO service-role client export. Service role lives only in Edge Functions + Server Actions in `apps/web` (verified via repo-wide grep: only one reference, a code comment in `use-notification-flags.ts:40`, no actual import). Client bundles cannot import a service-role variant.
- `packages/db/src/errors.ts`: `USER_FACING_MESSAGES` allowlist (ADR-0090) is rigorously enforced in `handleError`. `isZodError` uses shape detection (name + issues array), not `instanceof`, avoiding the Zod v4 export-rename trap. `reportError` is try/catch-wrapped so a Sentry crash never replaces the user-facing message.
- `packages/hooks/src/use-realtime-channel.ts`: TOKEN_REFRESHED + SIGNED_OUT handled; private=true broadcast plus dev-only silent-failure warning after 30 s; auth listener stays SYNCHRONOUS (no `await` inside `onAuthStateChange`). Per `agent-os/standards/supabase/auth-listener-sync-only.md`.
- `packages/hooks/src/use-realtime-profile.ts`: SIGNED_OUT-during-setup race resolved via `signedOut` flag + dual-gate before assigning `channel = ch` (S3-C04 pattern).
- `packages/hooks/src/use-notifications.ts`: ref-counted WeakMap subscription (one channel per QueryClient regardless of `useNotifications` + `useUnreadCount` mount interleaving); auth handlers cover TOKEN_REFRESHED + SIGNED_OUT.
- `packages/storage/src/file.ts`: client-side size + MIME validation BEFORE network call (lines 82-92); magic-byte content check for images (line 96); compressed-output MIME re-validation (line 106) prevents `compressIfImage` from sneaking image/webp past a narrowed `mime` allowlist.
- `packages/validators/src/password-schemas.ts`: bcrypt 72-byte cap enforced on both `passwordSchema` and `loginSchema.password` (S1-S13 DoS prevention); rejects all-whitespace passwords with a real entropy refine.

### Inline counts and top 5

- 0 critical, 0 should-fix, 4 medium (P2), 3 informational (P3).
- Top 5 (by remediation value):
  1. SEC-S4-001 envelope error sanitization (`packages/storage/src/_internal/types.ts:21`).
  2. SEC-S4-002 RN avatar size precheck parity (`packages/storage/src/avatar.native.ts:61-90`).
  3. SEC-S4-003 Zod email/string normalization missing (`packages/validators/src/password-schemas.ts:5`, `admin-schemas.ts:4-11`).
  4. SEC-S4-004 raw `err` in hook `console.error` calls (5 call sites in `packages/hooks/src/`).
  5. SEC-S4-005 enumeration risk if a fork enables email confirmations (`packages/db/src/errors.ts:69`).


---

## Architecture findings (slice 4)

Reviewer: architecture-reviewer (opus). Scope: 8 shared packages (db, hooks, validators, types, storage, utils, config, ui).
Checks applied: platform-package-rules, entity-hook SSoT (ADR-0088), DTO tiering (response-shaping), validator centralization, five-client reference, two-adapters drift (ADR-0080), deep modules (F3), coupling direction, packages/ui stub (ADR-0060).

Counts: critical 1, should-fix 5, nice-to-have 4, pre-existing/informational 2.

### Critical

- **ARCH-S4-C01** (`should-fix → critical risk if mobile starts consuming uploadFile`) `packages/storage/src/file.ts` is platform-pretending: it imports `validateImageMagicBytes` (uses `file.slice(0,12).arrayBuffer()`, Web File API) and treats every input as a Web `File`, but lives in a package that already has `.native.ts` siblings for `avatar` and `compress-image`. On Hermes/RN, picker assets are `{uri,name,type}` cast as File with no working `slice()`; the moment any mobile screen calls `uploadFile/linkFile/deleteFile` the magic-byte branch crashes and the upload silently degrades to "File is not a valid image". `avatar.native.ts` documented this exact gotcha and bypasses magic-byte validation; `file.ts` has no `.native.ts` counterpart and no platform guard. Two-adapters rule (ADR-0080) is being honored for `avatar` and `compress-image` but silently broken here.
  - Fix path: either (a) add `packages/storage/src/file.native.ts` + `packages/storage/src/_internal/validate-image.native.ts` (skip magic-byte, rely on picker MIME + RLS, mirror avatar's approach), or (b) mark `uploadFile/linkFile/deleteFile` as web-only in JSDoc + add a runtime guard that throws a clear "uploadFile is web-only on this build" message until parity ships. Today the file passes typecheck and lint and would crash at runtime in production if mobile imports it. Severity should-fix because mobile doesn't import it yet; will become critical the day someone wires document upload on the mobile account screen.

### Should-fix

- **ARCH-S4-S01** Observability seam exists in `@pareto/db/errors.ts` (`setErrorReporter` + `reportError`, designed for Sentry/PostHog wiring) but `packages/hooks/src/*` bypasses it entirely with raw `console.error("[pareto/hooks]…")` in 6 sites (`use-profile.ts:55,96,167`, `use-admin-users.ts:153`, `use-admin-audit-logs.ts:155`, `use-app-settings.ts:45,67`, `use-realtime-channel.ts:83`). Apps that wire `setErrorReporter(reportErrorToSentry)` only get visibility into `@pareto/db` failures, never hook-layer exceptions (the larger surface). Either route hook errors through `reportError` from `@pareto/db/errors`, or move `setErrorReporter` to a new `@pareto/observability` module that both packages consume. Today the inconsistency means production hook errors are silent for any observability vendor.

- **ARCH-S4-S02** DTO tiering (`packages/types/src/dto-tiers.ts`) covers `profiles` + `organizations` only. Five other entities have hooks in `packages/hooks/src/*` that define their own inline DTOs and Raw shapes, never registered in `packages/types/`: `AdminUser`/`AdminUserRaw` (use-admin-users.ts), `AuditLogEntry`/`AuditLogEntryRaw` (use-admin-audit-logs.ts), `Notification`/`NotificationRow` (use-notifications.ts), `AppSetting` (use-app-settings.ts), `LegalPage`/`LegalPageRaw` (use-legal-pages.ts). `dto-tiers.ts` explicitly lists `app_settings` and `system_logs` as "Skipped entities" with rationale, but is silent on the other four (the largest surface in the boilerplate today). Decision per entity: lift to Summary/Detail in `dto-tiers.ts` OR add a "Skipped" entry with a one-line rationale. Today the doc and the code disagree on what "every entity has a tier decision recorded" means.

- **ARCH-S4-S03** Two SSoT functions for the same operation: `getPublicStorageUrl(client, bucket, path, version?)` in `@pareto/db/storage` (takes the client, accepts a stable `version` query param for cache-busting upserts) vs `getPublicAvatarUrl(path)` in `@pareto/storage` (constructs its own client internally, no version param). Consumers of the latter (`apps/web/components/admin/avatar-uploader.tsx:86`) work around the missing version by appending `?t=${Date.now()}` which mutates the URL on every render and defeats browser caching across users. `getPublicStorageUrl` already solves this correctly via `?v=updated_at` (see `use-admin-users.ts:81`, `use-profile.ts:69`, `use-admin-audit-logs.ts:81`). Collapse `getPublicAvatarUrl` to call `getPublicStorageUrl(STORAGE_BUCKETS.AVATARS, path, updated_at)` so cache-busting strategy stops drifting per call-site.

- **ARCH-S4-S04** Two-adapters Node↔Deno drift between `packages/storage/src/_internal/constants.ts` and `supabase/functions/_shared/storage-constants.ts`. Same allowlist content, but symbol shapes diverge: TS uses `FILE_UPLOAD_MIME_TYPES` (readonly tuple) + `ALLOWED_UPLOAD_BUCKETS` (Set); Deno uses `ALLOWED_MIME_TYPES` (Set) + `ALLOWED_UPLOAD_BUCKETS` (Set with inline literals). ADR-0080 warns against exactly this drift class: same intent, two diverging surfaces. Even if values are aligned today, a fork adding `image/heic` would either remember to rename one and forget the other, or import the wrong constant under a friendly-looking name. Either codegen one from the other, or normalize both to the same name (`ALLOWED_MIME_TYPES`) and same shape (`Set` or `readonly []` everywhere) so the drift is mechanical not interpretive.

- **ARCH-S4-S05** `useLegalPages` carries a stale `RpcCaller` cast (`use-legal-pages.ts:79-86`) with the comment "the generated database.types.ts does not yet include the 5-arg upsert_legal_page or get_all_legal_pages signatures". Both signatures DO exist now in `packages/types/src/database.types.ts` (lines 695 and 930). The cast is dead weight that hides type errors and makes the hook the only one in `packages/hooks/` not using `ParetoClient` directly. Drop the `RpcCaller` type and the `as unknown as RpcCaller` cast; rely on the generated types.

### Nice-to-have

- **ARCH-S4-N01** `packages/hooks/src/use-legal-pages.ts` houses `LegalPageConflictError` (a web-only error class thrown from a Server Action wrapper in `apps/web`). The query hook itself never throws it; consumers are `apps/web/components/admin/{legal-page-editor,settings-tabs/legal-tab}.tsx`. Architectural smell: a domain error owned by web is published from a cross-platform package, blurring the contract. Move `LegalPageConflictError` to `apps/web/lib/admin/legal-errors.ts` (close to the Server Action that throws it) and keep `@pareto/hooks` to query + DTO concerns only.

- **ARCH-S4-N02** Five-client reference contract documented in CLAUDE.md says "5 client variants (browser, server-cookies, proxy, service-role, mobile-native, anon-server)" — but `packages/db/src/` only owns 2 (web `createBrowserClient` + native `expo-secure-store`). The other 4 live in `apps/web/lib/supabase/{anon,server,proxy,service}.ts`. That split is intentional (Next.js-only clients can't live in `packages/`), but neither package nor app docs spell it out. Add a one-paragraph doc comment in `packages/db/src/client.ts` explaining which clients live where and why, so a fork doesn't try to move `proxy.ts` into `packages/db` and break Vercel.

- **ARCH-S4-N03** `packages/storage/src/_internal/validate-image.ts` is web-only by construction (`file.slice()`) but its tests, types, and JSDoc don't say so. Either rename to `.web.ts` and add a matching `.native.ts` no-op (mirrors compress-image's pattern), or add a doc note + runtime guard that throws on Hermes. Same risk vector as ARCH-S4-C01 with smaller blast radius.

- **ARCH-S4-N04** `packages/hooks/src/use-notifications.ts:86` uses a module-scoped `WeakMap<QueryClient, RealtimeRegistration>` for ref-counted realtime subscriptions. The intent is correct (avoid double-channel under React StrictMode + bell + panel mounting siblings), but a module-scoped registry inside a package is the kind of shared-mutable-state that bites in tests and in SSR rehydration. Today the SSR risk is bounded (the hook is `"use client"` and React 19 mounts once per browser tab), but worth a JSDoc note explaining why a module-scoped WeakMap is safe here (browser-only entry point, no `module.hot`) so a future contributor doesn't refactor it into a useRef and re-introduce the race.

### Pre-existing / informational

- **ARCH-S4-P01** `packages/ui` stub (ADR-0060) is correctly enforced via a throwing index file. The package is referenced in 0 places in source — clean. No action.

- **ARCH-S4-P02** Coupling direction is clean: no `packages/` file imports `apps/` (3 occurrences are comments referencing `apps/` source, not imports). No `next/*`, `expo-*` outside `.native.ts`, or `posthog-js/react-dom` in packages. `@supabase/ssr` and `expo-secure-store` are correctly scoped to `client.web.ts` / `client.native.ts`. Browser globals (`window`, `document`, `localStorage`) appear in 0 source paths (1 comment mention in use-server-synced-field.ts). The package boundary policy is intact.

---

## Edge case findings (slice 4)

Reviewer: edge-cases-reviewer (opus) | Branch: review-slice-4-packages | Date: 2026-05-22
Scope: packages/db, packages/hooks, packages/validators, packages/storage, packages/utils
Verdict: APPROVE WITH FIXES (0 critical, 4 should-fix, 5 nice-to-have, 1 pre-existing)

Axes audited: realtime SIGNED_OUT-during-setup race, React Query mutation / optimistic rollback, validator boundary cases, storage upload edge cases, type narrowing failures, date / timezone, concurrent realtime + refetch overlap, handleError null / undefined.

### Should-fix (fix in this slice)

- [ ] **S4-EC01 (should-fix / realtime race):** `packages/hooks/src/use-notifications.ts:88-177` `useRealtimeNotifications` is missing the `signedOut` flag that slice-3 S3-C04 added to `useRealtimeProfile`. Edge case: SIGNED_OUT fires between `await supabase.auth.getClaims()` (line 111) and `.subscribe()` returning (line 135). What happens: the auth-event handler at line 158 only tears down `reg.channel` (which is still `null` mid-setup), the in-flight `setup()` then assigns `reg.channel = ch` at line 141 against the just-ended session, leaking a subscribed connection until unmount. The `reg.cancelled` gate at line 113 / 137 does NOT cover sign-out (it is only set true on the LAST consumer unmount, line 170, and is reset to false on every mount at line 100). Likelihood: rare in single-tab use; weekly in multi-tab apps where Tab B signs out while Tab A is mounting the notification bell. Fix: introduce a `signedOut` boolean on `RealtimeRegistration` (next to `cancelled`); set it `true` in the `SIGNED_OUT` handler AND check `if (reg.cancelled || reg.signedOut)` at lines 113 and 137; reset to `false` in the `TOKEN_REFRESHED` branch before re-calling `setupChannel`. Mirror the dual-gate from `use-realtime-profile.ts:60-63`. Codify: amend `agent-os/standards/supabase/realtime-by-default.md` ("async setup flow MUST gate channel assignment against BOTH `cancelled` and `signedOut`") so the pattern propagates to any future async-setup hook.

- [ ] **S4-EC02 (should-fix / optimistic rollback gap):** `packages/hooks/src/use-notifications.ts:241-297` `useMarkRead` has a TOCTOU race between optimistic-update and concurrent realtime broadcast invalidation. Edge case sequence: (1) user clicks notification, `onMutate` snapshots `previousLists` (line 255) and sets `isRead=true` in cache, (2) before the mutation resolves, a `postgres_changes` broadcast fires (line 132) and runs `invalidateQueries({ queryKey: notificationKeys.all })`, (3) refetch begins and returns server data WITH the row still unread (DB write not yet committed by the racing RPC), (4) cache now shows `isRead=false` again, then (5) the mutation resolves successfully and `onSettled` invalidates AGAIN, refetching the now-committed `isRead=true`. UI flicker: read -> unread -> read. The `cancelQueries` call (line 253) only covers in-flight queries STARTED before `onMutate`, not ones started by the broadcast handler between `onMutate` and mutation completion. Likelihood: rare on slow networks; daily in low-latency local dev or under high mark-read activity. Fix: in `onMutate`, also push the optimistic change behind a `setQueriesData` AFTER `cancelQueries` AND keep a sentinel that the broadcast handler can check (e.g., a `pendingOptimisticIds` Set in `realtimeRegistry`) so broadcast-driven invalidation defers while an optimistic mutation is in flight. Cheaper alternative: gate the broadcast handler on `markRead.isPending` from the registry. Capture as ADR or as a new standard `agent-os/standards/react-query/optimistic-vs-realtime-coordination.md`.

- [ ] **S4-EC03 (should-fix / double-decrement on cross-tab markRead):** `packages/hooks/src/use-notifications.ts:276-279` decrements `unreadCount` optimistically (`old && old > 0 ? old - 1 : 0`) but two concurrent `useMarkRead` mutations on the SAME notificationId (e.g., user double-clicks the bell item, or two tabs both mark the same row) both decrement, producing `count - 2` against a `count - 1` real change. The DB RPC `mark_notification_read` is idempotent (the second one no-ops); the optimistic cache is not. The `onError` rollback restores `previousUnreadCount` per mutation, but if BOTH mutations succeed, no rollback fires and the badge stays one short until the next `onSettled` invalidation refetches. Likelihood: weekly (double-click + slow network or two open tabs). Fix: dedupe by tracking `pendingMarkReadIds` in module scope and skipping the optimistic decrement if the ID is already pending; OR re-derive `unreadCount` from the list cache after `onSettled` instead of trusting the optimistic delta. Codify in same standard as S4-EC02 (optimistic idempotency rules for idempotent server actions).

- [ ] **S4-EC04 (should-fix / silent fail-open on envelope shape drift):** `packages/hooks/src/use-admin-audit-logs.ts:137-149`, `use-admin-users.ts:133-146`, and `use-notifications.ts:200-212` all do `const raw = data as unknown as { ... }` then `(raw.data ?? []).map(...)`. Edge case: if the RPC returns an unexpected shape (a fork rewrites the envelope to `{ items: [...] }` instead of `{ data: [...] }`, or migrates from offset to cursor envelope and reships the type later), the cast lies; `raw.data` is `undefined`, the hook returns an empty array and the UI shows "no records" silently, with NO `console.error`. Compare `use-profile.ts:93-101` which DOES validate shape via `isProfileRaw` and throws `FALLBACK_MESSAGE`. The asymmetry is the defect: critical entities (profile) fail-closed, list entities (audit logs, admin users, notifications) fail-open with empty list. The fail-open form is more misleading because the user thinks the table really is empty. Likelihood: rare at head-commit, weekly during fork ramp-up or post-migration. Fix: add a minimal shape guard (`Array.isArray(raw.data) && typeof raw.total_pages === "number"`) and `throw new Error(FALLBACK_MESSAGE)` on miss, mirroring the `isProfileRaw` pattern. Codify: standard `agent-os/standards/global/rpc-envelope-shape-validation.md` ("hooks consuming a typed envelope MUST runtime-validate the top-level keys; the type cast is not enough; the silent-empty failure mode is worse than a thrown error because it looks like real data").

### Nice-to-have (defer or batch)

- [ ] **S4-EC05 (nice-to-have / silent absorption of Invalid Date):** `packages/utils/src/format-date.ts:48-52` `toDate()` swallows invalid input by returning `new Date(0)` (1970-01-01). Edge case: a corrupted ISO string in `created_at` will render "Jan 1, 1970" in the admin audit log instead of failing visibly. `format-updated-at.ts:91-92` correctly returns `null` instead. The asymmetry between the two sibling utilities is the real defect. Likelihood: rare; almost always indicates an upstream bug that hides because the UI shows a plausibly-wrong date. Fix: make `toDate()` either throw or return `null`, then have each formatter handle null explicitly (return `"—"` or empty string). Align with `format-updated-at.ts`.

- [ ] **S4-EC06 (nice-to-have / SSR hydration mismatch on relative time):** `packages/utils/src/format-updated-at.ts:21` `formatRelativeTime` defaults `now` to `new Date()` when not passed. If a server component pre-renders "5 minutes ago" and the client hydrates 30s later with a different clock, React surfaces a hydration warning, AND in production the user reads "5 minutes ago" until the next React Query refetch. The `formatUpdatedAtPhrase` helper takes an `options.now` but no caller in `apps/web/` passes it (verified by grep). Likelihood: daily on legal pages or admin tables that SSR. Fix: either require `now` as a non-optional param when called from a Server Component, or split into a `useFormattedRelativeTime` hook that runs client-only via `useEffect + useState`. Codify: standard `agent-os/standards/global/ssr-relative-time-handling.md`.

- [ ] **S4-EC07 (nice-to-have / handleError on null / undefined):** `packages/db/src/errors.ts:143-161` `handleError(undefined)` and `handleError(null)` both fall through to the final `reportError(err instanceof Error ? err : new Error(String(err)))` branch. `new Error(String(undefined))` produces an Error with message `"undefined"`, which gets logged AND FALLBACK_MESSAGE is returned. Functional, but the log line is useless noise. Likelihood: rare (most catch blocks have a real error). The risk is observability pollution after a hook accidentally does `throw` (no argument) or `Promise.reject()` without an argument. Fix: short-circuit `if (err == null) return FALLBACK_MESSAGE` at line 144, skip the reportError. The double-equals `==` deliberately catches both null and undefined.

- [ ] **S4-EC08 (nice-to-have / sanitizeFilename ignores Unicode bidi / zero-width):** `packages/utils/src/sanitize.ts:15-46` strips `\x00-\x1f`, path separators, and OS-reserved names, but does NOT strip zero-width characters (U+200B-U+200D, U+FEFF), bidi-override (U+202A-U+202E, U+2066-U+2069), or combining characters that can produce visually-identical-but-different filenames. Edge case: a user uploads `invoice<U+202E>.pdf.exe` (with right-to-left override) which renders as `invoiceexe.pdf` in some UIs but is stored as the malicious form. The current `\x00-\x1f` filter is C0 controls only; Unicode bidi controls are NOT in that range. Likelihood: rare (requires intentional crafting); higher in multi-tenant or shared-link scenarios. Fix: add a Unicode bidi + zero-width strip after the C0 strip (`.replace(/[​-‏‪-‮⁦-⁩﻿]/g, "")`). Codify in same sanitize.ts module header or a new `agent-os/standards/global/filename-sanitization-unicode.md`.

- [ ] **S4-EC09 (nice-to-have / withRetry sleep ignores AbortSignal):** `packages/storage/src/_internal/with-retry.ts:39-51` sleeps via `await new Promise<void>((resolve) => setTimeout(resolve, opts.delaysMs[attempt - 1]))` between retries. If the user navigates away during a 3-second backoff, the sleep cannot be cancelled and the next retry still fires after the component unmounts. The downstream upload then errors against a torn-down component. Likelihood: rare; the impact is wasted bandwidth + a "ghost" toast from the orphaned mutation, not data corruption. Fix: accept an optional `signal: AbortSignal` and wrap the sleep in `Promise.race([timer, abortListener])`. React Query mutations pass a `signal` through `mutationFn`'s context (`{ signal }`) so plumbing is one line per call site.

### Pre-existing (informational, not in slice 4 diff)

- [ ] **S4-EC10 (pre-existing / useServerSyncedField infinite-render risk on reference values):** `packages/hooks/src/use-server-synced-field.ts:36-47` constrains `T extends string | number | boolean | null`. The render-time `if (serverValue !== undefined && serverValue !== lastSynced)` only works with primitive equality. The comment correctly documents this constraint. Edge case: a future caller bypasses the constraint with `as any` and passes an object/array; every refetch produces a new reference, the `!==` check is always true, the hook re-renders forever. No caller does this today (verified: `apps/web/components/account/profile-form.tsx:60-80` uses string fields). Likelihood: rare; the type constraint protects unless someone forces it. No action needed beyond noting; the existing comment already warns.

### Edge case audit notes (positive observations)

- `packages/hooks/src/use-realtime-channel.ts` is genuinely race-free: the subscription is synchronous (no `await` before `.subscribe()`), so SIGNED_OUT during setup CANNOT happen here. Comment + structure both confirm this; do not refactor to async without re-doing this analysis.
- `packages/hooks/src/use-realtime-profile.ts:34-66` is the canonical implementation of the SIGNED_OUT-during-setup race fix (S3-C04). The dual-gate (`if (cancelled || signedOut)` at line 37 AND line 60) is what `use-notifications.ts` needs.
- `packages/storage/src/_internal/with-retry.ts:38-51` correctly preserves the last error on retry-exhaust (`lastError = err` updated each loop, `throw lastError` after the loop). The retry test (`with-retry.test.ts:33-46`) covers this. The argument validation (`maxAttempts >= 1`, `delaysMs.length >= maxAttempts - 1`) at lines 29-36 fails fast on misuse.
- `packages/storage/src/_internal/timeout.ts:11-23` correctly clears the timeout in the `finally` block, preventing the timer leak on early success or rejection. `timeout.test.ts` covers both race directions.
- `packages/storage/src/file.ts:82-92` validates BEFORE network call (empty file size <= 0, MIME allowlist, max size); a zero-byte upload cannot reach Phase 1.
- `packages/storage/src/file.ts:104-111` re-validates the compressed-output MIME against the caller-supplied allowlist; prevents `compressIfImage` from sneaking `image/webp` past a narrowed `mime` allowlist.
- `packages/storage/src/_internal/compress-image.ts:50-52` falls back to the original file when compression produces a larger output (already-optimized small PNGs converted to webp). Common edge case handled.
- `packages/storage/src/_internal/compress-image.native.ts:99-101` rejects empty input files explicitly; cleanup of intermediate URIs is wrapped in try/catch and runs on both success and failure paths.
- `packages/storage/src/_internal/validate-image.ts:17-36` reads only first 12 bytes (not full file), correct for magic-byte gate; WebP check correctly verifies RIFF + WEBP four-CC at bytes 0-3 and 8-11.
- `packages/validators/src/password-schemas.ts:14-21` covers the trifecta: 1-char min, 72-byte max (bcrypt cap), whitespace-only reject. Strong.
- `packages/utils/src/initials.ts:1-26` handles all empty-input branches (returns `""` from `firstGlyph`, returns `"U"` final fallback in `getInitials`). No NaN/undefined leak to UI. `firstGlyph` correctly handles surrogate pairs and emoji via the string iterator.
- `packages/utils/src/format-number.ts:38-43` `formatFileSize` correctly handles `0`, negative, and `Infinity` via the `Number.isFinite(bytes) || bytes <= 0` guard -> `"0 B"`.
- `packages/db/src/errors.ts:123-127` `isZodError` uses shape detection (name + issues array) so Zod v4 export renames cannot break the catch. Test forgery preserved as Error via `Object.assign(new Error("ZodError"), err)` (line 152) before `reportError`, so the issues array survives instead of becoming `[object Object]`.
- `packages/db/src/errors.ts:26-32` `reportError` is try/catch-wrapped: a failing Sentry never replaces the user-facing message.
- `packages/db/src/client.native.ts:17-39` wraps every `expo-secure-store` call in try/catch and routes errors via `reportError` without putting the key value in the payload.

### Inline counts and top 5

- 0 critical, 4 should-fix, 5 nice-to-have, 1 pre-existing.
- Top 5 (by likelihood x impact):
  1. **S4-EC01** SIGNED_OUT-during-setup race in `useRealtimeNotifications` (mirror the fix that landed in `useRealtimeProfile`).
  2. **S4-EC02** optimistic-update vs realtime-invalidation TOCTOU on `useMarkRead` (UI flicker read -> unread -> read on low-latency networks).
  3. **S4-EC04** type cast lies silently on RPC envelope shape drift (audit-logs, admin-users, notifications hooks): looks like "no records" instead of throwing.
  4. **S4-EC03** double-decrement of `unreadCount` on concurrent / cross-tab `markRead` of same id (server is idempotent, optimistic is not).
  5. **S4-EC06** SSR hydration mismatch on `formatRelativeTime` (no `now` injected from server components calling `formatUpdatedAtPhrase`).

### Verdict

APPROVE WITH FIXES. 0 critical (no data loss, no auth bypass, no money). The 4 should-fix items are robustness improvements (silent failures, race windows, UI flicker) that compound at scale and should land before this slice merges. The 5 nice-to-have can batch into a follow-up.


## Code findings (slice 5)

> Reviewer: code-reviewer (Pareto Principal Engineer audit). READ-ONLY. Scope: `apps/web/app/(app)/portal/**`, `apps/web/app/(app)/admin/**`, `apps/web/app/(account)/**`, `apps/web/components/**` (excl. ui/), `apps/web/lib/**` (excl. auth/supabase/storage). Combined with edge-cases axis since not dispatched separately.

### Inline counts

- 0 critical, 6 should-fix, 5 nice-to-have, 0 pre-existing.

### Top 5 (by likelihood × impact)

1. **S5-S01** Audit log entity-type filter dropdown is missing `AUTH` (and any future entity), so admins cannot ever filter for the auth events that the same log table is producing.
2. **S5-S02** `getActionVariant` (admin badges) hardcodes 3 of ~20 audit action constants and drifts silently when new actions are added in `AUDIT_ACTIONS`.
3. **S5-S03** `formatRelativeTime` is reimplemented in `apps/web/app/(app)/admin/users/columns.tsx` while `@pareto/utils` already exports the canonical version (used by `notification-list.tsx`).
4. **S5-S04** `useResetUserPassword.onError` does no `reportError`/`logError` despite the comment claiming the hook handles it; the catch block in `reset-password-dialog.tsx` swallows generic failures with only a toast.
5. **S5-S05** `EditUserDialog.executeSubmit` runs the 3 mutations with `Promise.allSettled` but the `submitError` rollup concatenates raw `err.message` strings (which can be Supabase Postgrest raw on the role/profile path) into the UI verbatim.

### Should-fix (6)

| ID | File:line | Description | Fix |
|---|---|---|---|
| S5-S01 | `apps/web/lib/audit/types.ts:82-86` | `ENTITY_TYPE_OPTIONS` drops `ENTITY_TYPES.AUTH` from the filter dropdown, yet `logAuthEvent` writes rows with `entity_type='auth'` (see `AUTH_EVENT_ACTIONS`). The filter is therefore silently incomplete: an admin investigating a failed login has no way to narrow to `auth` rows. **Cost:** real forensic gap on the highest-value audit category. Add `AUTH` to the options list (or generate the list from `Object.values(ENTITY_TYPES)`). Same drift risk exists for `AUDIT_ACTION_OPTIONS` (lines 72-80): only 7 of ~20 actions are in the dropdown; missing the entire admin-action subset (`USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN`, `USER_EMAIL_CHANGED_BY_ADMIN`, etc.). Either generate from `AUDIT_ACTIONS` or add the missing ones explicitly. Fundamentals F2 (ubiquitous language) + dev-principles SSoT. |
| S5-S02 | `apps/web/lib/admin/utils.ts:8-15` | `getActionVariant` matches 6 hardcoded strings (`user.signup`, `profile.created`, etc.). The constants live in `lib/audit/types.ts` as `AUDIT_ACTIONS.*`, and new constants (e.g. `USER_EMAIL_CHANGED_BY_ADMIN`, `USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN`) fall through to `"secondary"` even though they are admin-on-admin events worth highlighting. **Cost:** badge color silently goes stale as the constants table grows. Use the `AUDIT_ACTIONS` constants as map keys (`{ [AUDIT_ACTIONS.USER_SIGNUP]: "success", ... }`) so adding to one list forces a decision in the other. Fundamentals F2 + cross-feature DRY. |
| S5-S03 | `apps/web/app/(app)/admin/users/columns.tsx:19-31` | Reinvents `formatRelativeTime` while `@pareto/utils` already exports `formatRelativeTime` (used by `apps/web/components/notifications/notification-list.tsx`). Comparable but not identical thresholds (1m/1h/24h/30d/12mo) drift over time. **Cost:** "X ago" copy diverges between admin users table and notifications. Import from `@pareto/utils` and delete the local copy. Sister rule: `cross-platform-parity` (this exact case). |
| S5-S04 | `apps/web/components/admin/reset-password-dialog.tsx:82-88` | `handleGetLink` catches the `generateRecoveryLinkAction` error and calls `reportError(err)` but the **other** error path (when `res.error` is non-null and NOT `cannot_modify_admin`, line 76-77) only shows a toast: no `reportError`, no `logError`. The "Could not generate link. Please try again." copy reaches the admin with the failure reason hidden in `res.error` (could be `invalid_input`, `forbidden`, `internal_error`). **Cost:** forensic gap on a security-sensitive admin primitive. Either surface a per-error-code toast (as `EditUserDialog`'s `useAdminUpdateEmail` does) or call `reportError(new Error(\`generateRecoveryLink:\${res.error}\`))` before the generic toast. ADR-0022 logging. |
| S5-S05 | `apps/web/components/admin/edit-user-dialog.tsx:170-174` | `executeSubmit` rolls up the 3 parallel mutation failures by `.join(" / ")`-ing raw `err.message` strings. The profile + role mutations call `toAppError`/`handleError` so their messages are allowlisted; the email mutation (line 80-86 of `use-admin-update-user.ts`) maps to user-friendly copy. BUT `toAppError` only handles Postgrest-shaped errors: network/timeout/unknown errors fall through to `String(err)` and land in the UI verbatim. **Cost:** raw error reaches admin under partial failure (e.g. profile saved, role failed with network error → "Failed to fetch" or similar). Wrap the per-failure message through `handleError(reason)` (same allowlist as `profile-form.tsx`) instead of the raw string. ADR-0090 allowlist. |
| S5-S06 | `apps/web/app/(app)/admin/dashboard/page.tsx` + `apps/web/app/(app)/portal/dashboard/page.tsx` | Both pages have identical 12-line bodies importing and rendering `DashboardHome` with the same `metadata` literal. ADR-0047 redirects `/admin` → `/admin/users` and `/portal` → `/portal/dashboard`, so admin landing always passes through `/admin/dashboard` only if explicitly navigated; portal users land via `/portal/dashboard`. This is a deliberate seam (forks may diverge admin vs portal dashboards), but the current dashboard-home is a 10-line placeholder with no role-aware logic. **Cost:** 100% duplication today; if a fork edits one and forgets the other, they silently diverge. Either: (a) keep the seam but add a 1-line comment on each page citing the intent (recommended; pre-merge codification target); (b) delete one and route both to the other. Standard: `dev-principles` DRY at 2-occurrence flag. |

### Nice-to-have (5)

| ID | File:line | Description |
|---|---|---|
| S5-N01 | `apps/web/components/admin/audit-log/detail-sheet.tsx:131,142` | `JSON.stringify(entry.beforeData, null, 2)` rendered inside `<pre>` is safe (React auto-escapes text children), but `entry.beforeData` is a `Record<string, unknown>` typed at the RPC boundary. If an admin's prior edit captured a malformed/non-serializable payload (circular ref or function), `JSON.stringify` throws and crashes the sheet. Wrap in a try/catch with a "Could not render diff" fallback. Sister: edge-cases axis "Audit log UI with malformed before/after_data". |
| S5-N02 | `apps/web/components/admin/admin-audit-log-table.tsx:147-153` | `dateRange` is constructed inline on every render via `new Date(filters["date-from"])`. Inexpensive but creates new objects each render that the Calendar then compares by reference. `useMemo` (deps: `filters["date-from"]`, `filters["date-to"]`) makes the intent explicit. |
| S5-N03 | `apps/web/lib/admin/server-actions.ts:159-164` | `mapAuthError` maps `validation_failed` to `invalid_email` even though Supabase's `validation_failed` covers more than email (it is the generic input-validation code). A failure on `password` policy or generic schema would surface as "Please enter a valid email address." to the admin. Narrow by inspecting `err.message`, or rename the returned code. |
| S5-N04 | `apps/web/components/admin/admin-users-table.tsx:114-141` | `handleConfirm` does not capture the user inside the closure: if the row is re-fetched mid-confirm (realtime invalidation), `dialog.user` may point at a stale snapshot. The mutation arg is `dialog.user.id` (stable), but the success toast (`"User deactivated"`) does not include the email. Acceptable today; flag if forks want "Deactivated user@example.com" copy. |
| S5-N05 | `apps/web/components/data-table/search-input.tsx:115-123` | Clear button (`<button>` with X icon) has `p-0.5 rounded-sm` only. No `min-h-11 min-w-11` or focus-visible style, while every other interactive element in this slice respects the 44x44 touch target. a11y baseline pointer (deferred to /frontend-review for depth, but flag here because of high keyboard-traffic context). |

### Positive observations

- `apps/web/lib/admin/server-actions.ts:117-153` `assertCanModifyUser` is excellent: keys the guard by the same identifier the SDK uses downstream (email for `generateLink`, id for `updateUserById`), fail-closes on DB lookup error, self-modification only after server-resolved id. The "non-admin userId + admin email" bypass is correctly prevented.
- `apps/web/lib/actions/with-action.ts` centralizes guard + 40001 conflict + 42501 forbidden + sanitized "unexpected" copy. `logError` namespacing (`action.${name}`) makes Sentry/PostHog drill-down trivial. Standard `error-sanitization` correctly applied.
- `apps/web/lib/actions/admin/upsert-legal-page.ts:76` calls `sanitizeLegalPageHtml` server-side before the RPC even though the editor only emits Tiptap-approved HTML: belt-and-suspenders for the cookie-XSS vector. RPC `REVOKE` from `authenticated` (cited in the comment) makes the action the only path, which is the right layering.
- `apps/web/components/admin/legal-page-editor.tsx:83-88` baseline-resync `useEffect` is genuinely thoughtful: gated on `!isSaving && !conflictOpen && content === initialContent` to avoid (a) mid-flight baseline drift, (b) silently swallowing a third admin's edit while the conflict dialog is open. The comment block on lines 73-82 documents the reasoning precisely.
- `apps/web/components/admin/admin-audit-log-table.tsx:182-187` Sheet cleanup (`setSheetOpen(false)` on unmount) prevents the removeChild crash that bites Radix portals on hot-reload + route change. Same pattern in `admin-users-table.tsx:90-96`.
- `apps/web/components/admin/edit-user-dialog.tsx:101-104` parallel `Promise.allSettled` over independent mutations (profile/role/email) with partial-failure rollup is correct given there is no cross-layer transaction. The comment block on lines 48-57 documents the trade-off.
- `apps/web/components/realtime/app-settings-listener.tsx:32-64` correctly handles `TOKEN_REFRESHED`, `SIGNED_IN`, and `SIGNED_OUT` for private-channel JWT lifecycle (the gap S1-C07 in slice 1 is closed here for app_settings). `routerRef` keeps the subscribe effect to lifetime-of-tab; auth subscription is unsubscribed in cleanup.
- `apps/web/components/data-table/search-input.tsx:46-50` enforces the "do not overwrite while focused" guard for `defaultValue` sync (sister of design-system-enforcement Check 23); `placeholderData: (prev) => prev` is correctly applied on the backing hook (see `use-admin-audit-logs.ts:155`).
- `apps/web/lib/actions/app-settings.ts:52-56` discriminated union per `key` is the right shape for a key-value setting store: invalid `{key:'support_email', value:42}` combos are rejected at the schema before the RPC ever sees them. Forks adding new keys must add a variant: the type system enforces it.
- `apps/web/components/admin/admin-users-table.tsx:174-200` Radix tooltip-over-disabled-menu-item pattern is documented inline (Radix limitation: disabled has `pointer-events:none`). The `<span tabIndex={0}>` wrapping is the canonical fix.

### Slice-5-specific checks verdict

| Check | Verdict | Notes |
|---|---|---|
| 1. Server Action vs Route Handler vs Edge Function | PASS | All server actions in `lib/actions/` and `lib/admin/server-actions.ts` are web-only by design (revalidate cache tags, generate admin recovery links via SDK, sanitize legal HTML). Documented in the `_examples/server-action-form.tsx` 2-year test comment. |
| 2. Logging (try/catch + logError, mutations + logAudit) | PASS | `withAction` does the namespacing; admin server actions log every failure with `logError("action.${name}")`. Admin mutations route through `logAdminAction` (server-side audit) or `logAudit` (inside the action). S5-S04 is the one gap. |
| 3. Form submission flow consistency | PASS | New `useActionState` example in `_examples/`; account dialogs (`change-password`, `change-email`) use react-hook-form + Zod; admin tables use react-hook-form-light + manual `safeParse` (profile-form, edit-user-dialog). Two acceptable patterns, no mixed-in-one-file drift. |
| 4. Hook consumption via `@pareto/hooks` | PASS | `useAdminAuditLogs`, `useAdminUsers`, `useNotificationFlags`, `useProfile`, `useLegalPages` all from `@pareto/hooks`. `lib/hooks/use-admin-users.ts` is a thin re-export shim (web-only mutations live next to the read hook, comment explains why). Direct `supabase.from`/`rpc` calls in client are limited to: `activity-heartbeat.tsx` (fire-and-forget), `auth-button.tsx` (server component), `assertCanModifyUser` (service-role server action with authorized-skip comment). All exempt. |
| 5. Component composition / god-component split | PASS | `admin-settings-tabs.tsx` extracted to 3 children (general/notifications/legal), each ≤120 lines. `admin-audit-log-table.tsx` (310 lines) extracted to `filters.tsx` + `detail-sheet.tsx` + `columns.tsx`. `admin-users-table.tsx` is 419 lines; the action-cell `useMemo` is the only fat block (60 lines) and is correctly memoized to currentUserId. No further split needed; splitting the action cell would just shuffle JSX. |
| 6. Audit log UI: before/after diff + escape | PARTIAL (S5-N01) | `JSON.stringify` inside `<pre>` is safe-by-React for normal payloads, but no guard for circular/non-serializable. |
| 7. Edge-cases in handlers (unmount, mutate-while-mounted) | PASS | All overlay components have explicit unmount cleanup (`admin-users-table:90`, `admin-audit-log-table:183`). `useAdminAuditLogs` filter `useEffect` (line 77-89) correctly resets cursor on filter change. |
| 8. Error states user-facing (handleError allowlist) | MOSTLY PASS | `profile-form.tsx` and `change-*` dialogs use `handleError`/`handleAuthError` correctly. `EditUserDialog.executeSubmit` (S5-S05) is the one place raw `err.message` from `Promise.allSettled` reasons can leak. |
| 9. AI verbosity / slop | PASS | Comments are dense but informative (cite reasons + ADRs + race-window mechanics). No restating-the-code comments. No shallow wrappers in this slice. `RichTextEditor` (60 lines) is genuinely a Tiptap thin-shim, justified by `ssr: false` `dynamic()` import. |

### Edge-cases axis (combined: not dispatched separately)

- **Concurrent admin mutations (two admins on same user):** `useDeactivateUser` returns `{status: "ok" | "no_change"}` and the table copy distinguishes them (`admin-users-table:121-122,131-133`). Edge case correctly handled. Same pattern for role/email: server is the SSoT, optimistic UI is not used here. PASS.
- **Pagination edge cases (last page, empty, beyond data):** `DataTable.pagination` clamps via `Math.min(Math.max(0, pageIndex), maxIndex)` (line 104) and notifies parent when the clamp actually changed the index (line 114-119). Empty result + active filters branches in both tables (`admin-users-table:336-341`, `admin-audit-log-table:265-283`). PASS.
- **Audit log UI with malformed before/after_data:** see S5-N01.
- **Settings save race when realtime broadcasts arrive mid-edit:** `legal-page-editor.tsx:83-88` documents and gates this exact race (clean + !saving + !conflictOpen). PASS, best-in-class.

### Verdict

APPROVE WITH FIXES. 0 critical (no auth bypass, no XSS, no privilege escalation, no money). The 6 should-fix items are: 1 forensic gap (S5-S01), 2 silent drift cases (S5-S02 + S5-S03), 1 logging gap (S5-S04), 1 raw-error leak (S5-S05), 1 codification choice (S5-S06). All measurable-cost. The 5 nice-to-have can batch into a follow-up or be folded into the slice 8 codification pass.

### Codification candidates (for slice 8)

- **Standard amend `database/event-logging`:** `logError` is mandatory in **both** branches of every `if (result.error) {...}` block in client mutations, not only inside try/catch. Today many hooks rely on the action-side `logError`; if the action returns `{error}` to the client and the client only `toast.error`s without `reportError`, the admin sees the toast but Sentry never receives the event. Triggered by S5-S04.
- **Standard new `frontend/audit-filter-completeness`:** filter dropdowns over an enum constant (`AUDIT_ACTIONS`, `ENTITY_TYPES`) MUST be generated from `Object.values(ENUM)` or include a test asserting every constant is represented. Triggered by S5-S01 + S5-S02.
- **Rule amend `entity-hook-ssot`:** add explicit allowlist for `lib/hooks/use-*.ts` files in `apps/web/**` that re-export `@pareto/hooks` symbols + co-locate web-only mutations. Today the rule's exempt-patterns table covers Server Actions and auth/storage, but the "web-only mutation next to the read shim" pattern is implicit. Triggered by `use-admin-users.ts` re-export pattern.

---

## Design findings (slice 5)

> Reviewer: design-reviewer (Principal Visual Designer). READ-ONLY. Scope: `apps/web/app/(app)/portal/**`, `admin/**`, `(account)/**`; `apps/web/components/admin/**`, `components/portal/**`, `components/account/**`; `apps/web/components/data-table/**`.

**Standards applied:** `frontend/spacing-scale`, `frontend/content-area-layout`, `frontend/admin-ui-patterns`, `frontend/modal-sheet-drawer-patterns`, `frontend/component-patterns`, `frontend/tailwind-design-tokens`, `frontend/typography-spacing-system`

### Inline counts

0 critical, 4 should-fix, 1 nice-to-have, 0 pre-existing.

### Top 5 (by visual impact)

1. **DS-S5-001** (should-fix) `admin-users-table.tsx:289` + `audit-log/filters.tsx:58` — toolbar wrapper `border-b pb-6` on two sibling components: systematic margin-free violation. Remove `pb-6`; use parent composition wrapper gap for rhythm.
2. **DS-S5-004** (should-fix) `data-table-toolbar.tsx:53` — `flex items-center justify-between` without `flex-wrap gap-3` overflows on sidebar-constrained viewports. Change to `flex flex-wrap items-center gap-3`.
3. **DS-S5-003** (should-fix) `data-table-skeleton.tsx` — skeleton lacks outer `flex min-w-0 flex-col gap-4` composition wrapper; causes layout shift (CLS) when loading resolves.
4. **DS-S5-002** (should-fix) `account-page-skeleton.tsx:12` — `space-y-4` instead of `flex flex-col gap-4` breaks skeleton-mirrors-real contract.
5. **DS-S5-005** (should-fix) `account-tabs.tsx:96-103, 120-125` — Dialog components placed inside CardHeader flex row; should be at TabsContent root level per overlay placement standard.

### Should-fix (4)

#### DS-S5-001 Toolbar wrapper `border-b pb-6` violates margin-free component principle (2 occurrences)

**Files:**
- `apps/web/components/admin/admin-users-table.tsx:289`
- `apps/web/components/admin/audit-log/filters.tsx:58`

Both files wrap their toolbar in `<div className="border-border-divider border-b pb-6">`. The `spacing-scale` standard is explicit: toolbar root has NO `pb-*`; spacing between toolbar and table is owned by the parent composition wrapper (`flex min-w-0 flex-col gap-4`). The `border-b` divider adds visual separation that fights the intended flow.

Additionally in `admin-users-table.tsx`: the toolbar and data table are in sibling elements under a fragment `<>`, not inside a single composition wrapper that groups toolbar + table + pagination.

**Fix pattern:**
```tsx
// Remove pb-6 and border-b from toolbar wrapper.
// Group toolbar + table + pagination in one composition wrapper:
<div className="flex min-w-0 flex-col gap-4">
  <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-start">
    {/* toolbar content */}
  </div>
  <DataTable ... />
  <DataTablePagination ... />
</div>
```

**Standard:** `agent-os/standards/frontend/spacing-scale.md` (composition wrapper + margin-free sections)

---

#### DS-S5-002 AccountPageSkeleton uses `space-y-4` instead of `flex flex-col gap-4`

**File:** `apps/web/components/account/account-page-skeleton.tsx:12`

The skeleton mirroring principle requires skeletons to use identical layout classes as the real component. `space-y-4` produces different computed spacing than `flex flex-col gap-4` and has different box-model behavior: when data loads the layout shifts from margin-stack to flex-gap.

**Fix:** Replace `space-y-4` with `flex flex-col gap-4`.

**Standard:** `agent-os/standards/frontend/content-area-layout.md` (skeleton mirroring section)

---

#### DS-S5-003 DataTableSkeleton missing outer composition wrapper — causes layout shift on load

**File:** `apps/web/components/data-table/data-table-skeleton.tsx`

The skeleton returns only `TableWithOverflowHint`. When `DataTable` is loading it renders `<DataTableSkeleton>`, which has a different DOM shape than the loaded state (loaded has outer `flex min-w-0 flex-col gap-4` containing table + pagination). This causes a visible CLS event when loading resolves.

**Fix:** Wrap `DataTableSkeleton`'s return in `<div className="flex min-w-0 flex-col gap-4">` to match the real table's composition wrapper — even if no pagination rows are in the skeleton, the outer wrapper must be present so the bounding box is stable.

**Standard:** `agent-os/standards/frontend/content-area-layout.md` (skeleton mirroring), `agent-os/standards/frontend/spacing-scale.md` (composition wrapper)

---

#### DS-S5-004 DataTableToolbar root missing `flex-wrap gap-3` — overflow risk at narrow viewports

**File:** `apps/web/components/data-table/data-table-toolbar.tsx:53`

The generic toolbar uses `<div className="flex items-center justify-between">` without `flex-wrap gap-3`. On sidebar-constrained viewports (768px with 240px sidebar = ~528px content), two toolbar controls compress or overflow rather than wrapping.

**Fix:** Change to `flex flex-wrap items-center gap-3`; apply `ml-auto` to the right-side control group for the same visual separation without `justify-between`.

**Standard:** `agent-os/standards/frontend/admin-ui-patterns.md` (toolbar pattern A)

[handoff: frontend-reviewer] Overflow risk at 375-768px viewport range; CSS fix is responsive, not design-only.

---

#### DS-S5-005 Dialog components placed inside CardHeader flex row rather than at TabsContent level

**File:** `apps/web/components/account/account-tabs.tsx:96-103, 120-125`

`ChangePasswordDialog` and `ChangeEmailDialog` are JSX siblings inside the `CardHeader > div.flex.items-start.justify-between` row alongside their trigger buttons. The `modal-sheet-drawer-patterns` standard says overlay components should be placed at the closest full-content-area ancestor (TabsContent root), not nested inside the flex layout that contains their trigger.

**Fix:** Move both Dialog components to be direct children of their respective `<TabsContent>` elements. The `open`/`onClose` props are unchanged.

**Standard:** `agent-os/standards/frontend/modal-sheet-drawer-patterns.md` (overlay placement section)

---

### Nice-to-have (1)

#### DS-S5-006 Non-sortable column headers use manual `<span>` instead of shared styling token

**File:** `apps/web/app/(app)/admin/users/columns.tsx:124-125`

"Last active" and "Last login" headers use `<span className="text-sm font-medium">` inline. Sortable columns use `DataTableColumnHeader`. While visually equivalent today, the manual span will diverge if `DataTableColumnHeader` is restyled. Consider a `DataTableColumnHeader` variant with sort button omitted, or extract a shared `cn()` constant for header text styling.

---

### What looks great (slice 5)

- **PageShell** (`components/page-shell.tsx`): `text-2xl font-bold tracking-tight md:text-3xl` heading scale, `text-muted-foreground mt-1` description, Separator between header and content. Textbook implementation.
- **AdminSettingsTabs** (`components/admin/admin-settings-tabs.tsx`): perfect Tabs anatomy. `gap-6` on `<Tabs>`, `no-scrollbar max-w-full justify-start overflow-x-auto overflow-y-hidden` on TabsList, `flex-none` on all triggers, `useHorizontalOverflow` gradient. This is the reference implementation for the project.
- **AuditLogDetailSheet** (`components/admin/audit-log/detail-sheet.tsx`): `SheetContent` uses `!w-full overflow-y-auto sm:max-w-lg`. Description rows use `flex items-start gap-2` with `w-20 shrink-0 pt-0.5 text-sm` label and `min-w-0 flex-1` value — exactly per `content-area-layout` standard.
- **SearchInput** (`components/data-table/search-input.tsx`): debounce 300ms, minLength gate, `document.activeElement` focus guard, clear button, hint text with `mt-1`. `w-full min-w-0 lg:max-w-sm` outer wrapper correct.
- **ProfileForm** (`components/account/profile-form.tsx`): `flex flex-col gap-6` full-page form, `grid gap-2` field units, `flex justify-end` submit row. Skeleton mirrors layout exactly. Canonical form pattern reference.
- **EditUserDialog** (`components/admin/edit-user-dialog.tsx`): inline comment at line 221 documents `gap-4` (dialog) vs `gap-6` (full-page form) distinction — excellent knowledge transfer for template forks.
- **Badge color strategy**: admin=`default`, standard=`secondary`, active=`outline`, deactivated=`destructive`. Consistent across all table cells. Matches `admin-ui-patterns` spec exactly.
- **Semantic tokens**: zero hardcoded colors found across all reviewed files. `bg-background`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-muted` used consistently.
- **AlertDialog for destructive actions**: all destructive operations (deactivate, reactivate, delete user) use `AlertDialog` with cancel + confirm. No `window.confirm`.
- **Error/empty states**: `ErrorState` and empty table rows present in all tables. Empty state has icon + message + action where appropriate.

### Verdict

APPROVE WITH FIXES. 0 critical. The 4 should-fix items are systematic spacing anti-patterns (toolbar `pb-6` appears in 2 files) and skeleton layout mismatches that cause CLS. They are mechanical fixes, not design rethinks. The 1 nice-to-have can batch into a follow-up. Overall design quality is high: the design system is applied consistently, semantic tokens are clean throughout, and the canonical patterns (Tabs, Sheet, AlertDialog, SearchInput, PageShell) are implemented correctly.

## Frontend findings (slice 5)

> Reviewer: frontend-reviewer (Frontend Principal). READ-ONLY. Scope: `apps/web/app/(app)/portal/**`, `apps/web/app/(app)/admin/**`, `apps/web/app/(account)/**`, `apps/web/components/**` (excl. `ui/`, shadcn protected), `apps/web/lib/**` (excl. auth/supabase, covered in earlier slices). Worktree: `review-slice-5-web-ui`. Standards applied: form-patterns, admin-ui-patterns, accessibility-baseline, accessibility-wcag-22, entity-hook-ssot, realtime-by-default, pagination, spacing-scale, dev-principles (DRY), content-area-layout.
> Verdict: 0 critical, 4 should-fix, 3 nice-to-have.

### Critical

None. All mutable-data UIs confirmed to have realtime baked into their canonical entity hooks in `packages/hooks/src/`.

### Should-fix

| ID | File:Line | Description | Recommended fix |
|---|---|---|---|
| S5-SF01 | `apps/web/components/account/change-password-dialog.tsx:15` and `apps/web/components/account/appearance-settings.tsx:6` | Direct `import { toast } from "sonner"` bypasses the project's `@/components/ui/sonner` dedup wrapper. `components/ui/sonner.tsx` has an explicit SSoT comment: "all consumers must import `{ toast }` from `@/components/ui/sonner`". The wrapper enforces a 300ms dedup window on success/error/warning/info toasts; these two files get no dedup protection and can fire duplicate toasts on double-submit or rapid re-render. | Change both imports to `import { toast } from "@/components/ui/sonner"`. One-line fix per file. |
| S5-SF02 | `apps/web/app/(app)/admin/users/columns.tsx:19-31` | Local `formatRelativeTime` function (13 LOC) duplicates the export at `packages/utils/src/format-relative-time.ts`. The sibling `apps/web/components/notifications/notification-list.tsx` already imports the shared version correctly via `import { formatRelativeTime } from "@pareto/utils"`. Two implementations of the same function will diverge silently. Per `global/dev-principles` DRY rule (extract at 3, flag at 2). | Delete lines 19-31 and add `import { formatRelativeTime } from "@pareto/utils"` to the import block. One commit, zero behavior change. |
| S5-SF03 | `apps/web/components/admin/edit-user-dialog.tsx` | 4-field admin form (firstName, lastName, email, appRole) uses manual `useState` per field plus a custom `validate()` function instead of `react-hook-form` + Zod. Per `frontend/form-patterns` standard, 3+ fields require react-hook-form. The current approach duplicates per-field error state, lacks field-level dirty tracking, and will grow fragile as the form evolves. The parallel-mutation pattern (`Promise.allSettled`) is a real complication but does not block conversion: react-hook-form `handleSubmit` can call `Promise.allSettled` in its async handler. | Migrate to `react-hook-form` + Zod schema. The `emailSchema`, `nameSchema` from `@pareto/validators` can be composed. The existing mutation hooks remain unchanged; only the form state management changes. |
| S5-SF04 | `apps/web/components/data-table/search-input.tsx:115-122` | The clear ("X") button has `className="... p-0.5 ..."` containing a `size-4` (16px) icon. Effective touch target is approximately 20x20px. WCAG 2.5.8 (SC new in WCAG 2.2, AA) requires a minimum 24x24px target area. This component appears on every admin search bar with a clear action. | Change `p-0.5` to `p-1` (gives 24px effective target with the 16px icon) or add `min-h-6 min-w-6` to the button `className`. |

### Nice-to-have

| ID | File:Line | Description | Recommended fix |
|---|---|---|---|
| S5-N01 | `apps/web/app/(app)/portal/_examples/server-action-form.tsx:91-95` | Reference/example file: the inline error `<p id="value-error">` and success `<p>` lack `role="alert"` or `aria-live="polite"`. Since this is a template pattern that fork developers will copy, the missing live region will propagate to production forms. Low blast radius today (unused route), high blast radius at fork time. | Add `role="alert"` to both `<p>` elements in the error and success states. Add a code comment: `{/* role="alert" required for screen reader announcement -- do not omit */}`. Two-line fix. |
| S5-N02 | `apps/web/components/admin/admin-audit-log-table.tsx:191-200` | Error state uses inline custom HTML (`<div className="flex flex-col gap-3 py-8 text-center">`) with a bespoke Retry button, while the sibling `admin-users-table.tsx` uses the `<ErrorState>` reusable component for the same scenario. Inconsistency within the same feature area; fork developers will not know which pattern to follow. | Replace the inline error block with `<ErrorState message="Failed to load audit logs" onRetry={refetch} />` matching the admin-users-table pattern. |
| S5-N03 | `apps/web/app/(app)/admin/users/columns.tsx:37,57` | Copy vs code constant mismatch: `isActiveNow` at line 37 uses `2 * 60_000` (2-minute window), but the Tooltip at line 57 reads "Active in the last 5 minutes". A user seeing the tooltip expects 5-minute freshness; the code enforces 2-minute freshness. If the window changes, the copy must be updated separately. | Option (a): align copy to "Active in the last 2 minutes". Option (b, DRY-safe): extract `const ACTIVE_NOW_WINDOW_MS = 2 * 60_000` and derive the tooltip text: `` `Active in the last ${ACTIVE_NOW_WINDOW_MS / 60_000} minutes` ``. |

### Passed checks (do not regress)

- **Realtime-by-default:** ALL canonical entity hooks verified to include `useRealtimeChannel`. No client component reads directly from `supabase.from()`. PASS.
- **placeholderData on searchable admin tables:** `use-admin-users.ts` and `use-admin-audit-logs.ts` in `packages/hooks/src/` both have `placeholderData: (prev) => prev`. PASS.
- **Pagination types:** Admin users table uses `DataTablePagination` (offset, bounded "Page X of Y"). Audit log table uses `CursorPagination` (cursor, append-only). Correct per ADR-0049. PASS.
- **SearchInput controlled-input sync guard:** External value sync at `search-input.tsx:46-49` correctly checks `document.activeElement !== inputRef.current` before overwriting. PASS.
- **44x44 touch targets:** Notification bell `min-h-11 min-w-11`, row actions button `size-11`, all verified. Only the clear button fails (S5-SF04 above); all other interactive targets pass. PASS on others.
- **Async UI states (loading/error/empty):** All async query consumers have all three states covered across admin tables, portal components, and account settings. PASS.
- **PageShell usage:** All `(app)` group routes wrap content in `PageShell`. PASS.
- **Semantic tokens only:** No hardcoded palette colors found in any reviewed file. PASS.
- **Form patterns (3+ fields):** `change-email-dialog.tsx` and `change-password-dialog.tsx` both use `react-hook-form` + Zod (PASS). `profile-form.tsx` uses manual `useState` for 2 fields with `useServerSyncedField` -- valid per standard (PASS). `edit-user-dialog.tsx` fails (S5-SF03).
- **`components/ui/` untouched:** No edits to shadcn-managed components. PASS.

### Codification artifacts to create in Slice 8

- [ ] Rule `apps/web/.claude/rules/sonner-import-guard.md` (path-scoped `apps/web/**`): flag any `import.*toast.*from "sonner"` that does not go through `@/components/ui/sonner`. Single grep check, `critical` severity. Pattern from S5-SF01.
- [ ] Standard amend `agent-os/standards/frontend/form-patterns.md`: add worked example for "parallel-mutation form" (react-hook-form + `handleSubmit` calling `Promise.allSettled`). Current standard mandates react-hook-form for 3+ fields but lacks a pattern for parallel mutations from one submit. Pattern from S5-SF03.
- [ ] Standard amend `agent-os/standards/frontend/accessibility-baseline.md` (or `accessibility-wcag-22.md`): add WCAG 2.5.8 (Target Size Minimum, WCAG 2.2 new SC, AA) with concrete table: `p-0.5` + `size-4` = 20px (fails 24px floor); `p-1` + `size-4` = 24px (passes floor); `min-h-11 min-w-11` = 44px (surpasses, mobile-first recommended). Pattern from S5-SF04.
- [ ] CHANGELOG/Fixed (when S5-SF01-SF04 are applied): Toast dedup bypass fixed in change-password-dialog and appearance-settings; `formatRelativeTime` DRY consolidation in columns.tsx; edit-user-dialog migrated to react-hook-form; search-input clear button touch target corrected.

### Verdict

APPROVE WITH FIXES. 0 critical (realtime fully wired, no auth surface touched, no data-loss risk). The 4 should-fix items are: 1 design system contract violation (toast dedup bypass, S5-SF01), 1 DRY violation (duplicate utility function, S5-SF02), 1 form pattern gap (manual state on 4-field form, S5-SF03), 1 WCAG 2.5.8 touch target miss (S5-SF04). All have one-to-three-line fixes. The 3 nice-to-have items can batch into a follow-up or be fixed opportunistically.
