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
