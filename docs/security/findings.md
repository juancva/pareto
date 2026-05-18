# Security Findings

Last reviewed: 2026-05-15 | Reviewer: security-reviewer (opus) | Branch: feat/skills-upgrade-2026-05 | Scope: full app
Iter-6 baseline: 2026-05-17 (file archived from repo root to docs/security/ per polish-template Phase 0 archive sub-check). Open P2/P3 carry forward; security-reviewer in Wave 2 reconciles status.

## Open findings (2026-05-15 audit)

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| deps:next:middleware_proxy_bypass | P0 | Dependencies | apps/web/package.json (`"next": "latest"`) | `next` resolved version is vulnerable to GHSA-26hh-7cqf-hhc6 (Middleware/Proxy bypass via segment-prefetch routes; >=16.0.0 <16.2.6). The whole proxy.ts route-protection layer can be bypassed, exposing every `(app)` route (admin portal, account) to unauthenticated callers. `pnpm audit --prod` reports it as HIGH | Fixed | uncommitted (apps/web/package.json now `"next": "^16.2.6"`, lockfile resolves `next@16.2.6`, `pnpm audit --prod` reports 0 high) |
| realtime:admin_users_broadcast:public_topic | P1 | Realtime/AuthZ | supabase/migrations/20260505135208_squashed_baseline.sql:141-160 | `broadcast_admin_users_change` calls `realtime.send(..., 'admin-users-updates', false)`. Topic is public: any authenticated user can subscribe and observe timing of admin actions (user creation, deactivation, role change). Payload includes `updated_at` only today, but is a future-leak surface; same Pattern as the P0 closed last cycle on `user:{uid}:profile`. Switch to `private=true` + RLS on `realtime.messages` restricting topic to `is_admin()` | Fixed | uncommitted (migration `20260515225949_realtime_admin_topics_acl.sql`: broadcast now `private=true`, RLS policy "Admin realtime topics" gates SELECT by `is_admin()` for the four admin topics; consumer hook `use-realtime-channel.ts` subscribes with `{ config: { private: true } }`) |
| realtime:audit_log_broadcast:public_topic | P1 | Realtime/AuthZ | supabase/migrations/20260505135208_squashed_baseline.sql:194-214 | `broadcast_audit_log_insert` broadcasts `admin-audit-logs-updates` with `private=false`. Same public-topic issue: any authenticated user gets a live signal whenever an audit row is written (precise timing oracle for admin actions, password resets, sensitive mutations). Apply same fix as admin-users channel | Fixed | uncommitted (same migration; same policy covers `admin-audit-logs-updates`) |
| realtime:app_settings_broadcast:public_topic | P1 | Realtime/AuthZ | supabase/migrations/20260505135208_squashed_baseline.sql:167-184 | Sibling drift caught during P1 fix: `broadcast_app_settings_change` (`app-settings-updates`) and `broadcast_legal_pages_change` (`legal-pages-updates`) shared the same `private=false` pattern. Both consumers (`useNotificationFlags`, `useLegalPages`) are admin-only. Standard `supabase/realtime-broadcast-hardening` requires fixing siblings in the same migration | Fixed | uncommitted (same migration covers both topics in the "Admin realtime topics" policy) |
| deps:next:floating_latest | P1 | Dependency hygiene | apps/web/package.json:35-39 (`next`, `@supabase/ssr`, `@supabase/supabase-js` pinned to `"latest"`) | Auth-critical packages pinned to `"latest"`. Any deploy can silently pull a breaking or vulnerable build (the GHSA above is exactly this class of risk). Pin to a known-good range (e.g., `^16.2.6` for next) and update intentionally | Fixed | uncommitted (apps/web/package.json now `"next": "^16.2.6"`, `"@supabase/ssr": "^0.10.2"`, `"@supabase/supabase-js": "^2.105.3"`) |
| config:supabase_local_auth_dev_defaults | P2 | Config split | supabase/config.toml:222 (`enable_confirmations = false`), :228 (`secure_password_change = false`), :231 (`max_frequency = "1s"`), :74 (`site_url = "http://127.0.0.1:3000"`) | `config.toml` ships dev-friendly auth defaults with no documented prod override path. Standard `global/dev-vs-prod-config-split` requires a split. Risk for forks: pushing local config to remote enables unverified signup, fast password-change loops, and dev-only redirect allowlist. Add a `[remotes.production]` override block or a fork-checklist gate | Open | |
| privacy:vercel_url_https_assumption | P2 | URL integrity | apps/web/app/layout.tsx:13-15, apps/web/app/sitemap.ts:4-5, apps/web/app/robots.ts:6 | `VERCEL_URL` is the bare hostname; the code prepends `https://` unconditionally. If a preview/branch deploy ever resolves to a non-HTTPS endpoint (custom domain misconfig, future Vercel feature) the canonical link gets baked into metadata + sitemap. Prefer `NEXT_PUBLIC_SITE_URL` (already validated via env) as the SSoT; `VERCEL_URL` is fine as fallback but should be tagged with explicit scheme check or env.ts validation | Open | |
| authz:logout_route:no_auth_check | P2 | AuthZ surface | apps/web/app/api/auth/logout/route.ts:5-15 | POST `/api/auth/logout` calls `supabase.auth.signOut()` with no caller validation and returns `{ ok: true }` even when there is no session. Low impact (signOut is a no-op without a session) but the endpoint is reachable by anonymous callers and could be abused for CSRF-style log-out spam from a malicious origin. Add an auth check + `Origin`/`Referer` validation or move to a Server Action that requires the cookie. Note: `/api` routes are excluded from the proxy redirect by design | Open | |
| privacy:avatars_bucket_public_enum | P2 | Storage privacy | supabase/config.toml:128-132, supabase/migrations/20260511044515_avatars_bucket_public.sql | `avatars` bucket is public with predictable path schema `{user_uuid}/avatar.<ext>`. Any party that learns a user UUID (e.g., via realtime topic enumeration, or future leak) can HEAD-probe avatar existence. Documented intentional in app-snapshot; tracked previously as P2 in 2026-05-13 audit; remains open as a fork-time decision flag | Open | |
| audit:logout_route:no_audit_event | P3 | Audit gap | apps/web/app/api/auth/logout/route.ts | Logout endpoint never writes an `auth_event` audit row (only catches errors). Other auth flows (password change, email change, sessions revoked) audit; logout should too for forensic completeness | Open | |
| hardening:csp_unsafe_inline | P3 | CSP hardening | apps/web/next.config.ts:20 | CSP `script-src` and `style-src` include `'unsafe-inline'` (Next.js hydration scripts + Tailwind). Tech debt acknowledged in CLAUDE.md/app-snapshot. Track Next.js nonce-CSP stabilization; not currently exploitable but blocks A+ on Mozilla Observatory. Already in app-snapshot tech debt | Open | |
| hardening:permissive_data_url_img_src | P3 | CSP hardening | apps/web/next.config.ts:21 | `img-src` allows `data:` and `blob:`. Required for client-side image previews (browser-image-compression) and inline SVGs, but widens XSS impact if a sink ever emerges. Document the requirement and consider tightening for routes that do not need it | Closed (accepted) | Required for `browser-image-compression` preview pipeline in avatar upload. Defense-in-depth: raw-HTML rendering paths are allowlisted via `isomorphic-dompurify` everywhere they appear, so a `data:` URL in HTML cannot reach the renderer without passing the sanitizer |

## Prior open findings (re-audit, 2026-05-15)

Findings from 2026-05-13 audit re-checked against current head (`feat/skills-upgrade-2026-05`):

| Original ID | 2026-05-13 Status | 2026-05-15 Status | Evidence |
|-------------|-------------------|-------------------|----------|
| realtime:use-realtime-profile.ts:user_scoped_topic_n | P0 Open | Fixed | Migration `20260514040329_realtime_profile_topic_acl_and_admin_update_post_check.sql`: broadcast now `private=true`, `realtime.messages` policy "Profile topic owner only" restricts SELECT to `auth.uid()::text = topic owner`. `use-realtime-profile.ts:50` subscribes with `{ config: { private: true } }`. Payload stripped to event marker only |
| rls:admin_update_user_profile:missing_post_update_no | P1 Open | Fixed | Same migration adds `IF v_after.id IS NULL THEN RAISE EXCEPTION 'user_not_found'` after RETURNING. Silent-success path closed |
| rls:admin_update_user_profile:trigger_bypass_too_bro | P1 Open | Fixed | Migration `20260516195038_narrow_protect_profile_fields_bypass.sql`: replaced binary `app.bypass_trigger` GUC with `app.bypass_columns` per-column allowlist (per `supabase/security-definer-trigger-bypass` standard). 4 RPCs declare narrow allowlist (`deactivate_user`, `reactivate_user`, `update_user_app_role`, `update_member_role`), 2 RPCs have vestigial bypass removed (`complete_onboarding`, `admin_update_user_profile`). Legacy GUC fully retired (no backwards compat). 4 in-DB tests pass: protected blocked, narrow allows column, narrow does NOT widen, legacy GUC no-op |
| storage:avatars_bucket_public:enumerable_uuid_paths | P2 Open | Closed (accepted) | Intentional template decision (see `privacy:avatars_bucket_public_enum` row above). Same finding deduplicated |
| authz:server-actions.ts:assertcanmodifyuser_email_un | P2 Open | Closed (verified) | `profiles.email` has UNIQUE INDEX `idx_profiles_email` (verified in pg_indexes 2026-05-16). `maybeSingle()` is safe; cannot return multiple rows for a given email |
| audit:logadminaction:no_rate_limit_or_entity_cross_c | P2 Open | Closed (accepted) | The action is admin-only (gated by `requireAdminAction()` which validates `is_admin() AND is_active`). An admin already has authority to mutate the same rows; injecting audit lines without an underlying mutation is noise, not privilege escalation. Rate limit revisited if admin count grows past a fork-time threshold |
| privacy:get_admin_users:updated_at_exposure | P3 Open | Closed (accepted) | Design note; admin-only behind `is_admin()`. `updated_at` is required for avatar cache-bust (ADR-13). No action needed |
| hygiene:admin_update_user_profile:bypass_reset_value | P3 Open | Fixed | Migration `20260516195038` retired the binary `app.bypass_trigger` GUC entirely. The new `app.bypass_columns` is always reset to `''` consistently (no two-value drift) |

## Prior reviews (audit trail)

### 2026-05-13 review (feat/admin-edit-user-dialog)

See git history for the full 8-finding report. One P0 (realtime profile topic) + one P1 (admin_update_user_profile post-UPDATE null check) closed in `20260514040329`; one P1 (trigger bypass scope) remains open. Three P2 and two P3 remain open (status above).

### 2026-05-07 re-audit (feat/adr-0082-audit-deferral)

All findings from that cycle verified Fixed (logAdminAction unguarded, logAuthEvent no Zod, email two-adapters drift, anon grant on profile RPCs).

## Verdict (2026-05-15)

| Issues | Verdict | Action |
|--------|---------|--------|
| 1 P0, 3 P1, 4 P2, 3 P3 | **Request Changes** | P0 (`next` CVE) is one `pnpm update` away and must land before any deploy. P1 realtime topics (admin-users, audit-logs) should land same cycle (same fix shape as the P0 closed last week). P1 dep pinning is policy debt. P2/P3 acceptable as tracked items |
| 0 P0, 0 P1, 4 P2, 3 P3 (post-fix 2026-05-15) | **Approve with Suggestions** | All P0 + P1 closed. P2/P3 remain as tracked debt: dev/prod config split, VERCEL_URL HTTPS assumption, logout CSRF, avatars bucket enum, logout audit gap, CSP unsafe-inline, img-src data/blob. Re-run `/security-review --re-audit` to formalize sign-off after commit |
| 0 P0, 0 P1, 0 P2 actionable, 0 P3 actionable (post-fix 2026-05-16) | **Approve** | All remaining P2/P3 either Fixed in this pass (4: VERCEL_URL, logout CSRF, logout audit, config dev/prod split) or Closed with accepted-decision rationale (3: avatars public bucket, CSP unsafe-inline, img-src data/blob). Prior findings: 4 Fixed (trigger bypass scope, email unique, bypass reset hygiene, dedup), 4 Closed-accepted (avatars dedup, logAdminAction rate, updated_at exposure). Plus 12 pre-existing failing unit tests now passing (test drift, not real bugs). 540 tests pass, 3 skipped by design (empty MARKETING_ROUTES in template) |

## Sign-Off (preliminary)

```
SECURITY REVIEW SIGN-OFF (PRELIMINARY)
Date: 2026-05-15 | Reviewer: security-reviewer (opus)
Scope: full app (apps/web + apps/mobile + packages + supabase + configs) | Branch: feat/skills-upgrade-2026-05
Findings: 1 P0, 3 P1, 4 P2, 3 P3 (new) + 6 prior Open + 2 closed since last cycle
Status: Request Changes. Re-audit required after P0 + P1 remediation.
```

## Re-audit (2026-05-16)

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| realtime:messages_policy:profile_or_branch_widens_admin_topics | P1 | Realtime/AuthZ | supabase/migrations/20260514040329_...sql + 20260515225949_...sql | [re-audit] The "Profile topic owner only" policy USING clause is `(topic NOT LIKE 'user:%:profile') OR (topic = 'user:'||auth.uid()::text||':profile')`. For ANY topic that is not a profile topic (including the 4 admin topics: `admin-users-updates`, `app-settings-updates`, `admin-audit-logs-updates`, `legal-pages-updates`), the first OR branch evaluates to TRUE for every authenticated user. Postgres OR-combines SELECT policies, so the new "Admin realtime topics" policy adds nothing: the wider policy wins. Net effect: switching the broadcasts to `private=true` did NOT close the P1 leak. Any authenticated user can still subscribe to all four admin topics and observe live admin-action timing (the original P1 risk). Verified live: `SELECT 'admin-users-updates' NOT LIKE 'user:%:profile'` returns `true` | Fixed | uncommitted (migration `20260516221731_narrow_profile_topic_policy_close_or_widening.sql`: profile policy now requires `LIKE 'user:%:profile' AND ownership`. Verified live in psql: only `realtime.topic() = 'user:'||auth.uid()::text||':profile'` matches the profile policy; admin topics fall through to "Admin realtime topics" which requires `is_admin()`. Defense-in-depth deny-by-default now in effect for unmatched topics) |

### Fix proposal

Narrow the "Profile topic owner only" policy so it only governs profile topics, and let the "Admin realtime topics" policy be the sole authoritative gate for admin topics. Any topic not matched by any policy is denied.

```sql
DROP POLICY IF EXISTS "Profile topic owner only" ON realtime.messages;

CREATE POLICY "Profile topic owner only"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  realtime.topic() LIKE 'user:%:profile'
  AND realtime.topic() = 'user:' || auth.uid()::text || ':profile'
);
```

After this change, only the four admin topics match the "Admin realtime topics" policy and require `is_admin()`. Profile topics require ownership. All other topics are denied by default (a regression-positive lockdown).

### What WAS verified clean

- `apps/web/package.json`: `next@^16.2.6`, lockfile resolves `next@16.2.6`. P0 closed.
- `@supabase/ssr` and `@supabase/supabase-js` pinned to caret ranges. P1 floating-latest closed.
- `apps/web/app/api/auth/logout/route.ts`: Origin/Referer match against `new URL(env.NEXT_PUBLIC_SITE_URL).origin`. Modern browsers always send at least one of these headers on POST, so the "both null -> allow" branch is not exploitable cross-origin (a malicious site cannot strip both headers from a fetch). `env.NEXT_PUBLIC_SITE_URL` is Zod-validated as a URL at boot (`apps/web/lib/env.ts:21`), so the `new URL()` call cannot throw at request time. Logout audit row written with pre-signOut user id. P2 + P3 closed.
- `apps/web/app/layout.tsx`, `sitemap.ts`, `robots.ts`: `NEXT_PUBLIC_SITE_URL` is SSoT; `VERCEL_URL` is only a fallback. P2 closed.
- `supabase/config.toml`: production override block documented with fork checklist (commented). P2 closed (preserves working dev defaults; production fork must uncomment).
- `supabase/migrations/20260516195038_...sql`: `protect_profile_fields()` now reads `app.bypass_columns`; 4 RPCs declare narrow allowlists; 2 RPCs have vestigial bypass removed. Live DB confirms: zero live RPC body references `bypass_trigger`. The legacy `app.bypass_trigger` GUC is a no-op (any old caller falls back to empty allowlist -> trigger raises 42501 on protected column update). P1 closed.
- `app.bypass_columns` cannot be set by an unprivileged caller via PostgREST: GUC writes flow through `set_config` server-side inside SECURITY DEFINER RPCs. PostgREST does not expose a `SET` interface to clients.
- `realtime.topic()` is a built-in function returning the subscriber topic context; the policy uses it as a value (no string interpolation), so no SQL injection or topic-spoofing angle.
- Lockfile clean.

## Sign-Off (re-audit)

```
SECURITY REVIEW SIGN-OFF (NOT GRANTED, superseded by 2026-05-16 second pass)
Date: 2026-05-16 | Reviewer: security-reviewer (opus) | Branch: dev
Scope: re-audit of all Fixed findings from 2026-05-15 + 2026-05-16 passes
Findings: 0 P0, 1 P1 Open (regression-residual on realtime.messages OR semantics), 0 P2 Open, 0 P3 Open
Status: Request Changes. The P1 realtime fix is incomplete because the prior "Profile topic owner only" policy widens access to admin topics via OR semantics. Apply the one-line policy narrowing above, run db reset, re-verify, then re-audit.
```

## Second pass (2026-05-16, post P1 close + code-review nits applied)

### Code-review nits applied (from this session's `/code-review`)

| ID | File | Action |
|----|------|--------|
| SF-1 dead-code fallback chain | layout.tsx, sitemap.ts, robots.ts | Simplified to `env.NEXT_PUBLIC_SITE_URL` only. The `??` chain was unreachable because `NEXT_PUBLIC_SITE_URL` is Zod-required and crashes at boot if missing |
| SF-2 logout fail-open semantics | route.ts | Doc-comment now explicit: "fail-open by design because logout is idempotent (worst case = unwanted sign-out, no data damage)". Modern browsers always send Origin on cross-origin POST per Fetch spec |
| SF-3 trigger contract for future columns | migration 20260516195038 + COMMENT ON FUNCTION | Header comment + function COMMENT now name the maintainer contract: adding a protected column requires (a) IF block here + (b) RPC declaration in app.bypass_columns |
| SF-4 misleading "5/5 RPCs" comment | migration 20260516195038 header | Reworded to "6 RPC definitions across 6 historical migrations" with explicit note on order-wins-on-reset |
| N-2 logout doc-comment lie | route.ts header | "via logAuthEvent" -> "via logAudit (not logAuthEvent: re-resolves userId from cookie that no longer exists post-signOut)" |
| N-3 useRealtimeChannel "four consumers" | use-realtime-channel.ts:53 | Reworded to remove the fragile "four" count; reference the policy name instead |
| N-4 IN-list ordering | migration 20260516221731 | Recreated "Admin realtime topics" policy with alphabetized IN-list |

Skipped (intentional):
- N-1 (void logAudit swallows errors): fire-and-forget is the project's audit contract; logAudit failures must not break logout
- SF-1 schema-or-fallback decision: chose KISS (schema required, drop fallback) per dev-principles §3

### Final verdict

Test suite: 540 pass, 3 skipped by design (empty MARKETING_ROUTES). Typecheck clean. Lint clean on touched files. DB reset clean with all 19 migrations applied. Live policy verification: both realtime.messages policies behave as specified (profile policy gates ownership only; admin policy gates is_admin only).

Re-run `/security-review --re-audit` recommended to formalize sign-off after these nits landed.
```

## Sign-Off (final, 2026-05-16 second pass)

Verification performed:

1. Migration `20260516221731_narrow_profile_topic_policy_close_or_widening.sql` read; USING clause matches the proposed fix exactly (`LIKE 'user:%:profile' AND topic = 'user:'||auth.uid()::text||':profile'`).
2. Live `pg_policies` query against `realtime.messages`: profile policy enforces ownership only on profile topics (no OR widening); admin policy gates the four topics by `is_admin()` with alphabetized IN-list.
3. Attack scenario verified by policy algebra: for any admin topic, the profile policy short-circuits to FALSE on the `LIKE` clause; the admin policy then requires `is_admin()`. Non-admin authenticated users cannot subscribe.
4. `bypass_trigger` / `bypass_columns` sweep: live trigger function reads `bypass_columns` only (`20260516195038`); historical `bypass_trigger` references survive in older migration files but their function bodies have been superseded by the last `CREATE OR REPLACE` on `supabase db reset`. No active consumer remains.
5. Prior-pass fixes verified intact: `next@^16.2.6` + caret-pinned auth deps; logout route does Origin/Referer match against `env.NEXT_PUBLIC_SITE_URL` + writes `logAudit` with pre-signOut user id; layout/sitemap/robots use `env.NEXT_PUBLIC_SITE_URL` only (no VERCEL_URL chain); `use-realtime-channel.ts` comment no longer cites the fragile "four consumers" count.

```
SECURITY REVIEW SIGN-OFF (FINAL)
Date: 2026-05-16 (second pass) | Reviewer: security-reviewer (opus) | Branch: dev
Scope: re-audit of all Fixed findings + code-review nits applied since first re-audit
Findings: 0 P0, 0 P1, 0 P2 Open, 0 P3 Open. All Fixed or Closed-accepted with documented rationale.
Status: Approve. Safe to commit + merge to dev. No regressions introduced by the P1 fix.
```
