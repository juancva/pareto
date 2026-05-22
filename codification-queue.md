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
