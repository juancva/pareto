# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), [Semantic Versioning](https://semver.org/).

> **Forking this template?** Development history is archived at
> `docs/archive/dev-history/changelog-dev-history.md`.
> Your project changelog starts below from your fork date.

## [Unreleased]

Capabilities developed since the [1.0.0] baseline. All items below are included in
the template when you fork.

### Changed
- **Email logo served from Storage, derived from `SUPABASE_URL`** (ADR-0130): transactional emails shipped a broken logo because `app_settings.logo_url` was the relative `"/email-logo.png"`, resolved against `NEXT_PUBLIC_SITE_URL` (= `localhost:3000` in the Edge Function), so real Resend sends embedded an `<img>` pointing at a host no recipient could reach. The email logo must live on a public, frontend-independent URL: Supabase Storage provides one in every environment. It is now a CONSTANT, not a setting (single-brand apps ship a fixed logo): a public `app-assets` bucket is declared in `config.toml` and the PNG seeded reproducibly via `objects_path` (`supabase/storage/app-assets/branding/email-logo.png`); `getBrand` (both ADR-0080 twins) derives `logoUrl` from `SUPABASE_URL` (template-safe, no project-ref baked in) and auto-corrects per environment (local `127.0.0.1`, remote `<ref>.supabase.co`). `resolveLogoUrl` and the `logo_url` DB read are removed; the `logo_url` seed row is dropped; an empty base URL falls back to the text wordmark. Local dev rewrites the internal `kong:8000` gateway to `127.0.0.1:54321` so Mailpit previews load the logo, and a guard warns on real sends with a local Storage URL. Supersedes the prior relative-path approach (the "Logo absent from GoTrue auth emails" fix below). Branding SSoT (3 fixed assets: app SVG, favicon, email PNG) documented in `docs/fork-guide.md`. Verified: db reset seeds the bucket, logo serves 200 image/png, local recovery email captured by Mailpit renders the `<img>` at the host-reachable URL (fetch 200); Node 11 + Deno 5 unit tests.
- **Data API grants aligned with Supabase's new default** (ADR-0128): Supabase no longer auto-exposes `public` tables/functions to the Data API (PostgREST / supabase-js / GraphQL) — new projects since 2026-05-30, all projects from 2026-10-30. The squashed baseline captured the OLD `ALTER DEFAULT PRIVILEGES ... GRANT ALL TO anon, authenticated, service_role`, so a fork would re-introduce the deprecated auto-grant behavior. Migration `20260607120000_data_api_grant_alignment.sql` brings the schema to the new default: (1) `REVOKE ALL` default privileges on tables/sequences/functions from the three API roles + `EXECUTE` on functions from `PUBLIC` (forward-only; existing objects keep their ACLs, nothing breaks); (2) `anon` revoked from every user table, re-granted `SELECT` only on the two public-readable tables (`app_settings`, `legal_pages`); (3) `authenticated` reduced from `ALL` to CRUD on user-data tables, `SELECT`-only preserved on read-only/log tables. `service_role` and the logging-hardening tables are left intact (TRUNCATE floor for retention). Codified for forks: a "New Object Grants" section in `agent-os/standards/database/migration-safety.md` and a path-scoped `.claude/rules/data-api-grant-alignment.md` that flags any new `CREATE TABLE` / client-callable `CREATE FUNCTION` lacking an explicit grant. Pareto is RPC-first so runtime was never at risk; this keeps the template's schema identical to a pristine new Supabase project. Verified: db reset clean, 674 unit + 7 RLS + 2 admin integration tests green, `FOR ROLE postgres` default ACL empty for the API roles.
- **E2E job promoted to a conditional staging gate** (DEBT-018 closed): the `web-ci.yml` e2e job was `continue-on-error: true` (non-blocking everywhere) while the CI-Linux email delivery path was being stabilized. It now uses `continue-on-error: ${{ github.event_name == 'pull_request' }}`: blocking on push-to-dev (the post-merge state that feeds the squash-to-main release, i.e. the staging gate per `ci-test-gates`), non-blocking on PRs (unit + integration remain the fast PR gate). The `email-change` + `password-recovery` specs that historically timed out on the ubuntu runner are green across 8+ consecutive Linux runs since the delivery fixes landed (`functions/.env` written in the job + inbucket container-name networking + `SEND_EMAIL_HOOK_SECRET` placeholder); no per-spec change was needed (the prior fixes were sufficient, the failure premise was stale).
- **Workspace scope neutral `@repo/*`** (ADR-0127): renamed the internal monorepo package scope from `@pareto/*` to `@repo/*` (Turborepo convention). The scope is brand-neutral so forks never need to rename it: nothing to rename, nothing to break. Removed the broken partial-rename line in `create-project.sh` (it renamed `@pareto/web` only in `dev-start.sh`, leaving the rest pointing at a non-existent package). Added a CI regression guard (`web-ci.yml` step `Scope regression check`) that fails if `@pareto/` reappears outside historical docs, a `.claude/rules/workspace-scope-neutral.md` rule, and a `FORK-GUIDE.md` section. Historical docs (ADRs, archive, research, qa, security) intentionally keep `@pareto/` as immutable records.

### Added
- **Real-time deactivation kick-out** (`DeactivationGuard`): client component added to `(app)/layout.tsx` that immediately signs out and redirects users to `/login?reason=deactivated` when an admin deactivates their account. Reuses the existing `useProfile()` realtime subscription (no new Supabase channel). Covered in `docs/features/auth/session/realtime-kick-out.md`.
- **Email delivery mode switch** (`pnpm email:mailpit` / `email:resend` / `email:status`): toggles `LOCAL_EMAIL_CAPTURE` in `supabase/functions/.env` and reloads the edge runtime so the send-email-hook routes auth/welcome mail to Mailpit (local capture, test-safe default) or Resend (real inbox, copies `RESEND_API_KEY` from `apps/web/.env.local` if missing). `pnpm test:e2e` now fails fast (`scripts/assert-email-mode.sh`) when not in Mailpit mode, so the email-link specs never silently time out against an empty Mailpit. Prevents the "forgot to switch back" footgun.
- **Send Email Hook** (ADR-0126): Deno Edge Function `send-email-hook` intercepts ALL GoTrue auth emails (signup confirmation, password recovery, magic link, email change, reauthentication) and renders them with branded React Email templates at runtime. Dynamic sender name (`${appName} <address>`) and logo (`logo_url` resolved from relative path via `NEXT_PUBLIC_SITE_URL`) in every auth email. `LOCAL_EMAIL_CAPTURE=true` routes all email (GoTrue + welcome) to Mailpit; unset routes to Resend. Standard Webhooks HMAC-SHA256 signature verification; fail-loud 5xx on any failure so GoTrue retries. `_shared/send-email-transport.ts` (Mailpit/Resend router) and `_shared/get-brand.ts` (Deno ADR-0080 mirror) added as shared utilities.

### Fixed
- **Admin avatar upload RLS regression restored** (migration `20260608010633`): the `OR public.is_admin()` write clause on INSERT/UPDATE/DELETE policies for the `avatars` Storage bucket was lost during the post-squash hardening migration (`20260531011802` Section C). Admins could no longer upload avatars for other users via Edit User. The clause is restored; the 3-case RLS integration test (admin cross-user upload OK, standard user blocked on foreign folder, standard user OK on own folder) is now P0-gated.
- **Raw Postgrest/RLS errors no longer leak from storage uploads**: `getUploadErrorMessage` in `@repo/storage` previously fell back to passing through the raw error string when no pattern matched. Allowlist-only mapping is now enforced (ADR-0090 parity). New 7-case unit test suite with a regression guard for the raw-error passthrough.
- **Avatar file-type validation tightened**: `AvatarUploader` `accept` attribute was `image/*` (allowed SVG). Now gated to explicit `image/jpeg,image/png,image/webp,image/gif`. Migration note added to `docs/database/supabase-foundation.md` sync.

### Changed
- **Hover edit affordance on `AvatarUploader`**: pencil overlay appears on avatar hover, making the image itself clickable as an affordance in addition to the Upload/Change button below it.

### Fixed
- **Misleading password error + redundant inline message on sign-up / reset / change-password**: typing a short password (e.g. `"12"`) showed "Password cannot consist only of whitespace" even with no whitespace, because the shared `passwordSchema` conflated length and whitespace in one `.refine()`. Removed that refine; the live requirements checklist (`PasswordRequirementsChecklist`) is now the single source of truth for password complexity, so the schema has no standalone length message (length is enforced by `PASSWORD_RULES` and surfaced live by the checklist). Short/weak passwords now yield the generic "Password does not meet all requirements", and the `FormMessage` was moved directly under the input (above the checklist) so it reads as a header that frames the list instead of duplicating a row. Propagates to all three forms via the shared `PasswordFieldGroup`. The error-message contract is pinned by tests.
- **Zero-bugs certification remediation (audit-cert 2026-06-02)**: closed the full actionable backlog from the Fase 1 audit (`docs/qa/2026-06-02-audit-cert-findings.md`). a11y: `noValidate` on EditUser + ChangePassword dialog forms (custom validation is the single surface); notification "mark all read" + navbar auth buttons meet the 44px touch target; notification buttons announce read/unread state + action; auth logo link accessible name matches visible text (WCAG 2.5.3); CTA description uses `text-accent-foreground` for AA contrast; legal seed content uses `<h2>` sections (no `h1->h3` jump). SEO: `metadata` on admin/portal/legal redirect pages; `public/llms.txt` for AI crawler discovery. Correctness: `adminUsersQueryOptions` pagination fields fall back to `0` (no NaN); ERRCODE `40001` maps to a reload-and-retry message. DB hardening: `REVOKE ALL ON profiles FROM anon` (dead privilege; RLS already neutralized); narrowed the `confirm_user_file` T3-5 comment; documented the `get_email_delivery_status` N+1 hazard. Test infra: E2E `hookTimeout` raised so agent-browser teardown no longer fails specs. Dead weight: removed unused dark wordmark SVGs + the unused `rollup` dev-dep; declared an explicit `packages-no-apps` dependency-cruiser rule; fixed stale inventory/ADR cross-refs. Each fix shipped with its regression test where unit-testable.
- **Auth email links pointed to `:54321` instead of `:3000`** (Bug 1): `send-email-hook` uses `NEXT_PUBLIC_SITE_URL` as the base URL, not `email_data.site_url` (which GoTrue populates with its own auth API origin). All auth email buttons now land on the Next.js app at the correct environment URL.
- **GoTrue emails went to Mailpit with no opt-out** (Bug 2/4): `LOCAL_EMAIL_CAPTURE=false` (or unset) routes GoTrue auth emails through Resend so human developers receive real emails locally. AI agents set `LOCAL_EMAIL_CAPTURE=true` to capture in Mailpit with zero Resend quota consumed.
- **Auth email sender showed raw address with no display name** (Bug 1/4): all auth and welcome emails now use `"${appName} <address>"` sender format derived from `getBrand().appName`.
- **Logo absent from GoTrue auth emails** (Bug 1): `getBrand()` (Deno adapter) resolves `logo_url` from `app_settings` at runtime; relative path `/email-logo.png` expands to an absolute URL via `NEXT_PUBLIC_SITE_URL`.
- **Auth UI: "Use password instead" and "Back to login" buttons** (Bug 5): both links now use `text-foreground` token instead of `text-muted-foreground`; "Use password instead" is centered; "Back to login" is left-aligned.
- **Rate limit error copy** (Bug 3): `over_email_send_rate_limit` message updated to communicate the ~1 minute wait without confirming whether the address is registered (anti-enumeration preserved).
- **Email change confirmation reached the OLD address, never the new one** (BUG-006, auth): `send-email-hook` sent every confirmation to `user.email` (the current address) and always used `token_hash`, ignoring the declared `token_hash_new`. Under `double_confirm_changes=false` the single confirmation must reach the NEW mailbox (proves the user controls it), so email change could never complete. Fix: recipient + link token are action-aware; `email_change` targets `user.new_email` and prefers `token_hash_new` only when non-empty (GoTrue leaves it `""` in single-confirm, so `??` kept the empty string and broke the link), else `token_hash`. Fail-closed 400 if GoTrue omits `new_email`. Verified by the email-change E2E (now green: confirm mail lands at the new address).
- **Password recovery showed "Link expired", password field never rendered** (BUG-007, auth): recovery via `/confirm` verifies the token server-side, putting the session in the cookie before the client mounts, so the client saw `INITIAL_SESSION`-with-session (not `PASSWORD_RECOVERY`) and the update-password form could not tell "arrived to reset" from "already signed in". Fix: `/confirm` appends `?recovery=1` to the recovery redirect (informational; the session was already verified) and the page reads it into `cameViaRecovery`, unlocking the form. Verified by the password-recovery E2E (now green).
- **`send-email-hook` templates floated `npm:react@19`** (BUG-008, edge): Fase 3 pinned `index.ts` to the exact `19.2.0` to stop the `pnpm test:functions` (`--node-modules-dir=auto`) react clobber, but the 4 Deno templates it imports still floated `@19`, leaving the footgun open. Fix: all 5 files in the hook module graph pin `19.2.0`.

### Security
- Logging/audit subsystem hardening (ADR-0122, ADR-0123): retention purge with per-table windows (system/integration 90d, analytics/email/email_events 180d; `audit_logs` + `user_consents` KEEP-forever) via `purge_*` SECURITY DEFINER fns + pg_cron. The `enforce_append_only` purge bypass (`app.purge_context`) is whitelisted to the 5 purgeable tables only, so the KEEP-forever forensic + consent tables raise `42501` on UPDATE/DELETE even under the purge GUC (closed a gap where the bypass was table-agnostic). `REVOKE` of all 6 write privileges `FROM PUBLIC` (in addition to anon/authenticated) on the 7 append-only log tables; `verify-post-squash-hardening.sql` Class F now also asserts the PUBLIC revoke via `aclexplode`, and `verify-append-only-keep-tables.sql` proves the KEEP guarantee. `bulk_insert_notifications` now gates with fail-closed `assert_internal_role`. Email-change audit stores the full old+new email in `audit_logs` for forensic completeness (`unsafeAuditFullEmail`, ADR-0123; right-to-erasure obligation tracked as DEBT-017). Admin audit-logs UI: a11y pass (filters stay reachable while loading, focus returns to the triggering row on detail-sheet close, keyboard-scrollable JSON, `--warning` badge text now meets WCAG AA contrast).
- Post-squash REVOKE guard: `verify-post-squash-hardening.sql` probe documents which REVOKEs to re-apply after every `pg_dump`-based migration squash.
- FORCE RLS on `legal_pages` + `user_activity` tables.
- CI security scanning: CodeQL (static analysis on JS/TS), `pnpm audit` on every PR + daily schedule, Dependabot, `SECURITY.md` with disclosure SLAs.
- 44 SECURITY DEFINER functions hardened to `SET search_path = ''` (ADR-0101).
- `profiles` table: length CHECK constraints + INSERT/UPDATE policy parity (privilege-escalation prevention).
- CORS bypass requires explicit `ENV=development` in Edge Functions (no silent fallback to `*`).

### Added
- Unified transactional-email design-system (ADR-0121): one React Email layer (`EmailLayout` + 6 primitives over `apps/web/lib/email/styles.ts` token SSoT) feeds both the runtime welcome email (Node) and the 4 GoTrue auth templates (baked to HTML at build time via `scripts/build-auth-templates.sh`). Brand header renders a hosted logo when `logo_url` is set, otherwise an `appName` wordmark; GoTrue auth emails are wordmark-only (text-first for deliverability). Standards: `frontend/transactional-email-templates` (design-system) + `integrations/email-template-quality` (L1-L4 review checklist). Two ecosystem skills: `email-design` (compose) + `/email-review` (2-layer review, auto-invoked by `/full-review` on email paths).
- Email brand settings: `getBrand()` (Node + Deno mirror, ADR-0080 parity) now exposes optional `logoUrl` and `postalAddress`, read from two new public `app_settings` keys (`logo_url`, `postal_address`, empty by default). Absent/empty returns `undefined` (not `""`) so the layout falls back to wordmark / omits the footer address instead of rendering a broken image. Welcome subject centralized in a `welcomeSubject()` helper co-located with the template.
- Avatar changes (upload/remove) are now staged until Save changes on web and mobile (ADR-0120). No immediate persistence on selection; the parent form uploads atomically inside the Save handler together with name fields.
- Form field persistence model standard: stage file edits until Save, dirty-gate the Save button, show busy state during upload window. Documented in `agent-os/standards/frontend/form-patterns.md` and ADR-0120 (`docs/decisions/0120-form-field-persistence-model.md`).

### Changed
- `AvatarUploader` is now a staged widget: new props `onFileStaged(file)` + `onAvatarRemoved()` replace `userId`, `onAvatarChange`, `onUploadStateChange`. The component holds a local object-URL preview and does not upload; the parent uploads via `uploadAvatar` inside the Save handler.
- Account profile page deduplicated: three area-specific twins (`/portal/account`, `/admin/account`, `/account`) now render a shared `AccountRoutePage` component (`components/account/account-route-page.tsx`).
- Mobile avatar: `pickAvatar()` split out of `pickAndUploadAvatar()` in `apps/mobile/src/lib/storage/avatar.native.ts`; mobile account screen stages the picked asset and uploads in `handleSave`.

### Fixed (all forks inherit)
- Hydration mismatch on the account profile page: server-skeleton vs. client-form divergence resolved via `mounted` gate (`useState(false)` + `useEffect`) in `profile-form.tsx`, combined with RSC prefetch + `HydrationBoundary` in `account-settings-view.tsx`.
- Upload-window double-submit guard + `aria-busy` on Save button during avatar upload.
- `edit-user-dialog` now uses the `uploadAvatar` return value and restores `reportError` call.
- Persistent avatar validation alert: cleared only on successful re-upload or explicit removal.
- Blob URL cleanup via `ref`-based revoke on component unmount to prevent memory leaks.
- Mobile avatar: dynamic `accessibilityLabel` reflects staged vs. uploaded avatar state.
- Admin legal page save crashed on every attempt (supabase-js `rpc` method binding). Regression test added.
- Email confirmation link now exchanges the PKCE code (users no longer land on login page after confirming).
- Password recovery no longer shows "Link expired" for PKCE-based recovery links.
- Consent recorded for confirmed-email signups (was only recorded on the direct signup path).
- Client/server boundary: `PUBLIC_ROUTES` allowlist extracted to `lib/auth/routes.ts` (no more `import "server-only"` chain pulling into client bundle).
- `QueryCache.onError` replaces the dead per-query `meta.errorHandler` (removed in TanStack Query v5).
- `onAuthStateChange` now handles `TOKEN_REFRESHED` + `SIGNED_OUT` (realtime channels no longer die ~1h post-login).
- Sign-up screen `mountedRef` guard prevents `setState`-after-unmount in async consent flow.
- Admin legal page save (supabase-js `rpc` binding) + regression test.
- `organizations` table comment corrected: it referenced a non-existent `organization_members` table and an `is_active` column. Real model: `org_role` on `profiles`, soft-delete via `deleted_at`.

### Added
- **Membership model decision (ADR-0118)**: single-org-per-user is the documented default; multi-org-per-user is a fork-time opt-in with a re-plannable blueprint (`docs/specs/multi-org-readiness.md`) surfaced as a "Product architecture decisions" step in the fork guide. Role values/naming (`owner/admin/member`, `admin/standard`) validated against industry; no boolean role flags, no `member`->`standard` rename. Rationale in `docs/context/domain-rules/roles-permissions.md`.
- **Area-relative navigation**: Account page stays in the caller's area (admins stay in admin shell, portal users stay in portal). Breadcrumbs on portal pages. Smart role-based redirects on neutral pages. Standard: `agent-os/standards/global/navigation-patterns.md`.
- **Email activation**: transactional welcome email + branded AUTH emails via Resend SMTP + optional delivery webhook. Brand name/sender configurable from Admin Settings at runtime (no code changes needed).
- **Post-fork provider setup**: `/setup-providers` skill (Supabase remote + Vercel + Resend; CLI-first, idempotent, resumable via `.pareto/setup-state.json`).
- **TestSprite E2E discovery**: autonomous E2E test generation layer. Fork setup under 10 minutes. ADR-0108.
- **E2E coverage**: signup-confirmation, password-recovery, email-change, zero-friction signup via agent-browser + Mailpit (bundled at port 54324, no external service needed).
- **Per-worktree Supabase isolation**: `dev-start.sh` auto-assigns a port slot per worktree so parallel Claude Code agents don't collide. ADR-0102.
- **PII/secret sanitizer** for all DB log calls (`lib/logging/sanitizer.ts`, 33 tests). Partial email mask by default; `LOG_STRICT_PII=true` for full redaction.
- Push notifications: `push_notifications` table + `register_push_token` RPC for APNs/FCM token storage.
- Storage janitor cron (`cleanup_orphan_user_files`, daily 03:00 UTC). Closes unconfirmed-upload leak.
- Semantic HTML base styles (`h1-h6`, `label`, `blockquote`, `a`, `ul`, `ol`) in `globals.css`. Content-heavy pages no longer need utility classes on every heading.
- Required-field `aria-required` on all auth/account forms (web + mobile). WCAG 2.2 AA.
- **Canonical module patterns** (`docs/architecture/patterns/canonical-module-patterns.md`): best exemplar per module category so AI + devs build by analogy (table, cursor feed, search, form, dialog, sheet).
- **Resend integration docs** (`docs/integrations/email-resend.md`): free-plan limits, domain-verification restrictions, CLI/MCP tooling, AI-automatable vs manual actions at fork-time.
- `AuditLogFilters`, `AuditLogDetailSheet`, `GeneralTab`, `NotificationsTab`, `LegalTab` components (god-component splits).

### Changed
- Test seed users migrated from `@test.com` to `@example.com` (RFC 2606-reserved, IANA-controlled). `test.com` is a real registered domain that causes hard bounces and damages sender reputation. Standard: `agent-os/standards/global/test-user-conventions.md`.
- Added typed seed user fixture at `apps/web/tests/fixtures/test-users.ts` with `relatedTables` per persona (AI-readable registry).
- Added `MEMORY.md § Test Accounts` section: canonical lookup source for `/generate-qa-tests`, `/visual-qa`, and other QA skills.
- Added `.claude/test-identity.local.yml.example` stub for per-project personal inbox config.
- Added user-level rule `~/.claude/rules/test-identity-resolution.md` for proactive AI credential resolution.
- **Account tabs are now URL-navigable** (ADR-0117): `/admin/account/profile`, `/admin/account/security`, `/admin/account/appearance`. Bare `/admin/account` redirects to Profile. Breadcrumb shows `Account > Profile`. Avatar "Account" link lands directly on Profile. Back/forward and sharing work.
- **User menu has one content source** (`useNavMenuItems`): Admin Portal / Portal / Account / Log out items defined once; sidebar, header desktop, and mobile surface consume the same data. No more divergence between surfaces.
- **Breadcrumb omits the area root** (ADR-0116): the header breadcrumb shows location within the area, not the area itself. `/admin/account` -> `Account` (was `Admin > Account`); deep paths keep the trail (`Users > 123 > Sessions`). Removes the area-dashboard self-link on `/admin/dashboard`.
- **Data fetching** (ADR-0113): every entity uses a server-safe `queryOptions` factory in `packages/hooks/src/queries/<entity>.ts` shared by RSC prefetch + browser hook. Admin list pages server-render first paint via `HydrationBoundary`. No skeleton flash.
- AI chat route logs per-request token usage to `integration_logs` (fork inherits per-user AI spend visibility without extra plumbing).
- `robots.ts` disallows `/admin/`, `/portal/`, `/api/` (closes bot traffic to auth-gated routes).
- Mobile auth screens now lazily create the Supabase client inside handlers (prevents SecureStore adapter race on cold start).
- `admin-audit-log-table.tsx` 552 -> 314 lines; `admin-settings-tabs.tsx` 372 -> 66 lines.

### Removed
- `stripe_webhook_events` table + `check_and_record_webhook_event()` RPC (template is auth-only; Stripe pattern docs preserved in `docs/integrations/stripe-integration.md`). ADR-0094.
- `logAIUsage()` function (the backing RPC was never migrated; silently failing on every AI prompt). ADR-0094.

## [1.0.0] - YYYY-MM-DD

Replace YYYY-MM-DD with your fork date and update entries to reflect your project.

### Added
- Auth-only template: Next.js 16 + Supabase + Expo monorepo
- Auth flows: login, signup, OAuth (Google), password reset, magic link
- Admin portal: user management, audit logs, settings, legal pages editor
- Realtime notifications (bell icon, mark-read, preferences)
- Push notifications: iOS + Android via Expo Notifications
- Legal pages: Terms, Privacy, Cookie Policy, DPA with publish workflow
- Row-level security on all tables
- DB-first logging: system_logs + audit_logs tables
- PostHog observability (opt-in, disabled by default)
- Cross-platform: shared hooks, validators, types in packages/
