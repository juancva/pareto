# Security Baseline (2026-05-03)

Reviewer: security-reviewer (opus) | Branch: dev | Scope: full app
Phase: 1A baseline before architecture overhaul Phase 3 deepening.
Goal: lock the current security posture so future PRs can be measured against it.

> **Status update (2026-05-05):** P0-1 and P0-2 are CLOSED.
> Fix: migration `20260504015505_security_p0_revoke_authenticated_grants.sql`.
> Closure record: `2026-05-05-phase-5-closure.md` (Findings closed table).
> Independent verification (live psql exploit tests + body-gate-only test + 478 tests green): `2026-05-05-p0-migration-independent-audit.md`.

## Executive Summary

Blueprint's security posture is **strong** for a forkable boilerplate. The Wave 3 hardening (April 2026) closed the previously known P0s: anon grants on admin/logging RPCs, search_path on SECURITY DEFINER, auto_create_profile execute, and the legal_pages devtools-bypass. The proxy.ts session pattern, server-action `withAction` wrapper, redirect validation, mobile auth (PKCE + expo-secure-store), and CSP headers all match or exceed the standards.

The remaining risks are concentrated in a small set of SECURITY DEFINER RPCs that are reachable by `authenticated` (or `anon`) but lack an internal auth gate and rely on an "internal-only" comment instead of a hard role check. These are exploitable by any logged-in user via raw `supabase.rpc(...)` calls from devtools, exactly the pattern Wave 3F closed for `upsert_legal_page`. Two of them (`bulk_insert_notifications`, `delete_stale_push_tokens`) are P0 because they let a regular user forge notifications for any other user (phishing surface) and delete arbitrary push tokens (DoS surface).

Counts:

- **P0 critical:** 2
- **P1 high:** 3
- **P2 medium:** 3
- **P3 low / informational:** 4
- **Pre-existing strengths confirmed:** 8

RLS INSERT/UPDATE parity status: **clean** for user-data tables (profiles, organizations, push_tokens, user_files, notifications, user_consents, app_settings). Append-only tables (audit_logs, system_logs, analytics_events, email_logs, integration_logs, stripe_webhook_events) correctly expose only SELECT (or nothing) and write through SECURITY DEFINER RPCs; there is no parity gap to exploit.

Top 3 critical findings:

1. **`bulk_insert_notifications` reachable by `authenticated`** (P0). Any logged-in user can spam notifications to any `user_id` (phishing/social engineering vector).
2. **`delete_stale_push_tokens` reachable by `anon` and `authenticated`** (P0). Any caller can delete arbitrary `(user_id, token)` rows. Push notification DoS for any user.
3. **`auto_create_profile` still has GRANT ALL to anon/authenticated/service_role in the BASE migration** (P1, partly mitigated). The Wave 3D hardening migration (20260502161530) revokes execute from PUBLIC/anon/authenticated, so the final state is correct. Flagged because the stale GRANTs in the base migration are confusing during squash-to-main; verify post-squash that the revoke survives.

The P0s are not theoretical. The exact threat model that drove Wave 3F (`upsert_legal_page` devtools bypass) applies here: the comment "Internal: called by send-push Edge Function only" does NOT enforce anything. The RPC inspects no JWT role and no calling identity. A grep for `internal` in function comments returns 4 candidates; only some have a role check inside.

---

## Findings

### P0 Critical

| ID | File:Line | Description | Standard | Fix |
|----|-----------|-------------|----------|-----|
| P0-1 | `supabase/migrations/20260412172855_legal_pages_default_content.sql:274-302` and grants at line ~3838 | `bulk_insert_notifications(p_rows jsonb)` is `SECURITY DEFINER`, has no internal auth check, and `authenticated` retains EXECUTE (only `anon` was revoked in 20260412211135). Any logged-in user can call it from devtools and insert notification rows for any `user_id` with arbitrary `title`/`body`/`type`. The `notifications_select_own` policy lets the target user read it. Consequences: phishing inside the app shell (rendered by trusted UI), abuse of admin "system" type, push delivery via `send-push` reusing the inserted row, audit-log noise. | `supabase/rls-pragmatic`, `supabase/security-definer-trigger-bypass`, server-actions-security (defense-in-depth). | Add `IF current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres') THEN RAISE 'service_role required' USING ERRCODE = '42501'; END IF;` at the top (mirrors `check_and_record_webhook_event:319-323`). Also `REVOKE EXECUTE ON FUNCTION public.bulk_insert_notifications(jsonb) FROM authenticated;` so direct callers fail at the grant layer too. The Edge Function (`send-push`) already uses the service client, so no caller breaks. |
| P0-2 | `supabase/migrations/20260412172855_legal_pages_default_content.sql:548-568` and grants at lines 3914-3917 | `delete_stale_push_tokens(p_pairs jsonb)` is `SECURITY DEFINER`, has no internal auth gate, and grants are `GRANT ALL ... TO anon, authenticated, service_role`. An anonymous request can delete arbitrary `(user_id, token)` pairs. The DELETE matches by both columns, so blind deletion needs the token, but tokens leak through bulk re-registration patterns and through the `push_tokens` RLS for the owning user. Even without leaked tokens, an attacker who learns their own tokens can wipe them after device loss (loss prevention is fine, but the same caller can be an attacker for a friend-of-friend pattern). More importantly: Wave 3 missed this revoke entirely (no `REVOKE` of authenticated/anon in any later migration). | `supabase/security-definer-trigger-bypass`, `supabase/rls-pragmatic`. | Same pattern as P0-1: add internal `current_setting('role')` gate AND `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;`. The `send-push` Edge Function uses the service client; nothing else calls this RPC. |

### P1 High

| ID | File:Line | Description | Standard | Fix |
|----|-----------|-------------|----------|-----|
| P1-1 | `supabase/migrations/20260412172855_legal_pages_default_content.sql:3846-3848` | Base migration grants `auto_create_profile()` EXECUTE to anon, authenticated, service_role. The Wave 3D migration (`20260502161530_security_hardening_search_path_and_revokes.sql:56-61`) revokes from PUBLIC, anon, authenticated and re-grants only service_role, so the **final** post-migration state is correct. Risk: when `dev` is squashed into `main` (the documented `supabase migration squash` workflow), if the squash collapses both migrations, a forker re-running `db reset` could end up with the loose grants if the squash output keeps the base GRANTs and drops the corrective REVOKEs. Verify after every squash. | `supabase/security-definer-trigger-bypass`. | Add a smoke test (`pnpm test:critical`) that asserts `auto_create_profile` has zero EXECUTE for authenticated/anon. Document the post-squash verification step in `scripts/squash-to-main.sh`. |
| P1-2 | `apps/web/lib/auth/guards.ts:26-35` (`requireAuth`) | Page-level guard uses `getClaims()` (JWT-only, no DB call). The user-state-verification standard requires `getUser()` for **mutations** and any flow where `is_active`, `deleted_at`, or `app_role` matters. `requireAuth` is documented as "session presence only" and `requireActiveUser`/`requireRole` correctly use the `get_my_profile` RPC. Risk: a deactivated or banned user retains a valid JWT until expiry; pages that gate on `requireAuth()` alone (rather than `requireActiveUser`) keep working. The architecture note in `proxy.ts:4-15` documents this trade-off explicitly. | `global/user-state-verification.md`. | Audit every protected page/layout. Pages that show user data, mutate data, or trigger billing must use `requireActiveUser()` or `requireRole()`. Add a lint rule or unit test that flags `requireAuth()` usage outside generic landing pages. The current admin/account/portal layouts already use `requireRole`/`requireActiveUser`, so the bar is "no future regressions". |
| P1-3 | `supabase/functions/send-email/index.ts:64-94` | The Edge Function reads request body without size cap, only validates `template`/`to` strings exist and a regex on email format. `body.to` is checked against `user.email` so cross-user spam is blocked, but the `props` object is passed unvalidated into HTML templates; values render after `escapeHtml(...)` which mitigates XSS in the email, but does not bound the size of `props.userName`, `props.dashboardUrl`, etc. A 50 MB JSON payload would consume Edge Function memory before failing. Also: no rate limit on this endpoint despite the in-memory limiter being available in `_shared/rate-limit.ts`. | `global/server-actions-security.md` (input bounds), `supabase/serverless-webhook-reliability` (rate limit). | Add `if (raw.length > 64_000) throw VAL_001;` before `req.json()`. Add a Zod schema for body, and per-template prop schemas. Add `checkRateLimit(rateLimitKeyFromRequest(req, 'send-email'), { maxRequests: 30, windowSeconds: 60 })` at the top of the handler. |

### P2 Medium

| ID | File:Line | Description | Standard | Fix |
|----|-----------|-------------|----------|-----|
| P2-1 | `apps/web/next.config.ts:29-33` | CSP includes `'unsafe-inline'` for both `script-src` and `style-src`. Documented with TODO for nonce migration. Acceptable for Next.js hydration today but eliminates the strongest XSS defense layer. | `global/security-headers.md`. | Track Next.js nonce-CSP support. When stable, switch to nonce + `'strict-dynamic'`. Today, accept the trade-off and note that the legal-pages HTML pipeline already sanitizes user content (DOMPurify whitelist), so the realistic stored-XSS surface is small. |
| P2-2 | `supabase/functions/send-push/index.ts:251-305` | Per-chunk parallel POST to Expo with no per-recipient rate cap and no idempotency key. A misbehaving service caller (or a leaked service role key, mitigated by it being server-only) could blast millions of pushes. The `MAX_USER_IDS = 1000` and dedupe partially mitigate, but `recipient_count` has no daily/hourly limit. | `supabase/serverless-webhook-reliability` (rate limiting on outbound providers). | Add a per-day push budget per `user_id` enforced inside `bulk_insert_notifications` (or a new pre-check RPC). Example: refuse if `count(*) FROM notifications WHERE user_id = X AND created_at > now() - interval '1 hour' >= 50`. |
| P2-3 | `apps/web/app/api/ai/chat/route.ts:50-80` | Route handler authenticates and validates JSON shape, but does not bound message count, total token estimate, or per-user request rate. AI endpoints are the highest-cost surface; an authenticated attacker can run up the OpenRouter bill. | `global/security-first.md`, AI cost protection. | Add a per-user rate limiter (e.g., 30 messages/min, 1000/day) backed by `system_logs` or a small `ai_usage` table. Add a `messages.length <= 50` check and a `messages.reduce(len) <= 100_000` char cap before calling `streamText`. |

### P3 Low / Informational

| ID | File:Line | Description | Standard | Fix |
|----|-----------|-------------|----------|-----|
| P3-1 | `apps/web/app/(auth)/callback/route.ts:21`, `confirm/route.ts:31` | `redirect(next)` after `validateRedirectUrl` is correct. The fallback for the confirm route is `/` (line 21) which is a public marketing page; intent appears to be "anywhere". Consider `/portal/dashboard` (the `DEFAULT_AUTHENTICATED_ROUTE`) for confirm, since OTP confirmation implies a logged-in user. | `global/redirect-security.md`. | Change confirm fallback to `DEFAULT_AUTHENTICATED_ROUTE`. |
| P3-2 | `apps/web/lib/auth/redirect-by-role.ts:19` | `Promise.race([rpc, timeout])` returns `null` after 10 s and falls through to the user-supplied fallback. If an attacker can pass `?return-url=` to force a slow path, they cannot escalate (`validateRedirectUrl` blocks open-redirects), but they can race the admin redirect and land on a non-admin page. Low-impact: the attacker is the user; only their own UX is degraded. | `global/redirect-security.md`. | Reduce timeout to 3 s (RPC is a single-row select on `profiles`). Log the timeout via `logError` for observability. |
| P3-3 | `apps/web/lib/storage/avatars-server.ts:14` | `getAvatarSignedUrl` does not verify the caller owns the avatar path (relies on RLS on the `avatars` bucket policies). The `Authenticated users can view avatars` policy lets any authenticated user view any avatar, which is presumably intentional (avatars are public-ish), but document the assumption. | `supabase/rls-pragmatic`. | Add a comment to `avatars-server.ts` noting the public-avatars assumption. If avatars are intended to be private, change the bucket policy to scope SELECT by user-id folder. |
| P3-4 | `apps/web/lib/auth/logout.ts:1-11` | `performLogout` swallows all errors silently. Acceptable for UX (the cookie is cleared on the next request anyway), but a sustained sign-out failure is a signal of session corruption that we currently never log. | `global/error-sanitization.md`. | Add `void logError("auth.logout", err.message)` inside the catch (still no throw to the caller). |

### Strengths confirmed (positive observations)

- **Server actions discipline:** `lib/actions/with-action.ts` enforces auth -> validate -> authorize for every action via `withAction({ guard: 'auth'|'active'|'admin' })`. Postgres `42501`/`PGRST301` mapped to `forbidden`, generic errors sanitized to `unexpected`. This is the textbook pattern.
- **`upsert_legal_page` defense-in-depth:** server action sanitizes HTML (DOMPurify whitelist) -> withAction guard='admin' -> service-role RPC re-checks `app_role` on the verified actor id -> grants revoked from `authenticated`. Three independent layers, any one of which catches the attack.
- **Mobile auth contract clean:** `apps/mobile/src/lib/auth-context.tsx` follows the 3-part pattern (getSession + onAuthStateChange + AppState). No `localStorage`, no `next/headers`, no Server Actions. PKCE OAuth via `expo-web-browser` + `expo-auth-session` (`oauth.ts`) with `skipBrowserRedirect: true`. Tokens never logged.
- **Anon-server client correctly used in cache scope:** `lib/settings/get-public-app-settings.ts:20` wraps `unstable_cache` and uses `createAnonServerClient()` (no cookies), satisfying the no-cookies-in-cache-scope rule.
- **Service-role client properly fenced:** `lib/supabase/service.ts:1` declares `import "server-only"`, throws if env var missing, and is only imported from logging, notifications, and `upsertLegalPageAction`.
- **Stripe webhook idempotency primitive present:** `check_and_record_webhook_event(p_stripe_event_id, p_event_type)` does service-role gate + atomic ON CONFLICT DO NOTHING. Consumer not yet wired (no Stripe Edge Function in `supabase/functions/`), but the primitive matches the standard.
- **Search path hardened on SECURITY DEFINER:** Wave 3D set `pg_temp` first on every SECURITY DEFINER function, blocking the temp-table-shadowing attack.
- **CORS via shared module with origin allowlist:** `_shared/cors.ts` reads `ALLOWED_ORIGINS` env var and refuses to start in production without it. No wildcards.

---

## Database Security Advisors (Supabase)

`get_advisors` MCP not invoked in this baseline (read-only static review). Recommendation: run `mcp__supabase__get_advisors --type=security` against the local DB after applying migrations and append the output here as Section "DB Advisors 2026-05-03".

Expected findings based on static review:

- 2 P0 advisor flags (`bulk_insert_notifications` and `delete_stale_push_tokens` SECURITY DEFINER without internal role check) — same as P0-1, P0-2 above.
- 0 RLS-disabled tables (every public table has `ENABLE` and `FORCE` ROW LEVEL SECURITY).
- 0 missing search_path (all SECURITY DEFINER functions hardened in Wave 3D).

---

## Checklist Results

| Check | Status | Notes |
|-------|--------|-------|
| RLS INSERT/UPDATE parity | PASS | All user-data tables have matching INSERT/UPDATE policies. Append-only tables correctly expose SELECT only or nothing. |
| Redirect validation everywhere | PASS | `callback/route.ts`, `confirm/route.ts`, `login-form.tsx`, `sign-up-form.tsx`, `oauth-buttons.tsx` all use `validateRedirectUrl`. |
| Server actions: 3 mandatory checks | PASS | `withAction` enforces auth, validation (Zod), authorization (guard). All consumed actions reviewed. |
| `getUser()` for mutations | PASS | `requireAuthAction` uses `getUser()`. `getClaims()` only in proxy.ts and `requireAuth()` (page-level session presence). |
| Anon client not in cache scope | PASS | Only `get-public-app-settings.ts` uses `unstable_cache` and it correctly uses `createAnonServerClient`. |
| Webhooks: signature + replay prevention | PASS (primitive) | No live webhook in repo; `check_and_record_webhook_event` RPC and `_examples/stripe-webhook` follow the pattern. |
| Secrets scan (`sk_live`, `whsec_`, JWT literals) | PASS | Only matches: `apps/web/.env.example` (commented placeholder) and `.github/workflows/mobile-e2e.yml` (Supabase **demo** anon key for local CI; iss=`supabase-demo`, role=`anon`). |
| Error sanitization at API boundaries | PASS | `withAction` returns generic codes; mobile `friendlyAuthError` maps Supabase strings; Edge Functions use `envelopeError` with codes not stack traces. |
| Service-role client server-only | PASS | `import "server-only"` directive; only imported from `logging`, `notifications`, `upsert-legal-page`. |
| Security headers | PASS (with caveat) | All recommended headers present. `unsafe-inline` in CSP is a documented trade-off (P2-1). |
| Mobile auth pattern | PASS | No Server Actions, no cookies(), no localStorage. expo-secure-store + onAuthStateChange + AppState. PKCE OAuth. |

---

## Recommended action plan

1. **Now (P0, blocking):** Add internal role gate + REVOKE on `bulk_insert_notifications` and `delete_stale_push_tokens`. One migration, ~20 lines. No caller change required (Edge Function uses service client).
2. **Phase 3 entry (P1):** Add a `pnpm test:critical` smoke test that asserts no SECURITY DEFINER function in `public` is callable by `anon` or `authenticated` without an explicit allow-list. This becomes the regression gate for the architecture overhaul.
3. **Phase 3 entry (P1):** Audit every protected layout/page for `requireAuth()` vs `requireActiveUser()` vs `requireRole()` and document the choice per route in `docs/architecture/route-protection.md`.
4. **Phase 3 entry (P1):** Add request-body size cap and Zod schema to `send-email` and `send-push`. Add per-user AI rate limit to `/api/ai/chat`.

---

## Re-baseline trigger

Re-run `/security-review` when any of:

- A new SECURITY DEFINER function is added to `public.` schema
- A new server action is added to `apps/web/lib/actions/**`
- A new Edge Function is added to `supabase/functions/**`
- `proxy.ts` or `lib/supabase/**` is modified
- A new route is added under `/admin/**` or any `(app)` group
- Mobile auth files in `apps/mobile/src/**/auth*` change
- Any change to RLS policies on existing tables

Compare findings against this baseline. Net new P0/P1 findings since 2026-05-03 = regression.
