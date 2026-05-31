# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), [Semantic Versioning](https://semver.org/).

> **Forking this template?** Development history is archived at
> `docs/archive/dev-history/changelog-dev-history.md`.
> Your project changelog starts below from your fork date.

## [Unreleased]

### Added: Area-relative navigation (admin/portal twin routes) (2026-05-31)

- **`useNavState(role)` hook** (`apps/web/lib/hooks/use-nav-state.ts`): single reader for nav state across AppSidebar and all three user-menu surfaces. Returns `isOnAdmin`, `isOnPortal`, `showAdminLink`, `showPortalLink`, `accountUrl`, `dashboardUrl`. Owns both switcher visibility and area-relative URL resolution; replaces per-component pathname checks. ADR-0115.
- **Area-relative Account twins** (`/portal/account`, `/admin/account`): both render `AccountSettingsView` so users never leave their current shell. `useNavState.accountUrl` resolves to the twin matching the user's current area; neutral pages fall back by role.
- **Reusable breadcrumbs**: `buildCrumbs(pathname)` pure function + `<AppBreadcrumbs pathname />` component. Root portal/admin crumb links to that area's dashboard. Returns null when pathname has no segments, so callers need no conditional wrapper.
- **`requireRole` redirect fix**: `requireRole` now defaults to `DEFAULT_AUTHENTICATED_ROUTE` (`/portal/dashboard`) on role mismatch rather than the marketing home.
- **Portal link fix**: `showPortalLink` is now `!isOnPortal` (any user not in the portal), restoring the "enter the app" affordance for standard users on marketing pages that was accidentally hidden in a prior unification.

### Fixed: Admin legal page save crashed for every admin (2026-05-31)

The "Save" button in Admin > Settings > Legal failed with "Failed to save Terms of Service. Please try again." on every attempt. Root cause: the `upsertLegalPageAction` server action detached the supabase-js `rpc` method (`const rpc = service.rpc; rpc(...)`), losing `this`; supabase-js runs `this.rest.rpc(...)`, so the unbound call threw "Cannot read properties of undefined (reading 'rest')". Fix calls `service.rpc(...)` directly (bound), removes an obsolete `as unknown as` cast (the function is in the generated types), and passes `undefined` instead of `null` for the optional `p_expected_updated_at`. Added a regression test asserting the method stays bound to the client.

### Security: Restore post-squash REVOKE on upsert_legal_page (2026-05-31)

The 2026-05-24 `pg_dump` squash silently re-GRANTed `upsert_legal_page` to `anon` + `authenticated`, losing its Wave 3F REVOKE. Because HTML sanitization lives only in the server action (not the RPC), a logged-in admin could call the RPC directly from devtools with raw HTML, bypassing the XSS gate (stored XSS). Added `upsert_legal_page` to the `20260531011802_post_squash_security_hardening` migration (REVOKE EXECUTE from anon + authenticated; service_role retained) and to the `verify-post-squash-hardening.sql` probe. Caller analysis confirmed zero client/edge callers; client-callable admin functions (`touch_user_activity`, `deactivate_user`, etc.) remain executable by authenticated. Documented invariant: never put sensitive data in an `app_settings` key name (key names travel in the `app-settings-updates` broadcast to all authenticated subscribers).

### Added: Ousterhout/APoSD principles completion + Outhouse principle (Section 5 of foundations axis) (2026-05-31)

- **`software-fundamentals.md` F3 enriched:** Ousterhout complexity definition formalized (complexity = anything that makes code hard to understand or modify, C = sum of cp * tp), four design-time principles added (define-errors-out-of-existence, pull-complexity-downward, information-hiding vs leakage, general-purpose modules), and full APoSD principle coverage map. The Clarity Triad now has an authoritative source mapping to the APoSD chapter structure.
- **`outhouse-principle.md` new standard:** resilience/SPOF lens for the review axis; classifies modules by single-point-of-failure blast radius and flags missing circuit breakers, retry budgets, and fallback paths.
- **`review-foundations-axis.md` updated:** Section 5 (Outhouse/resilience) added; Section 1 broadened to include the full Ousterhout complexity definition and APoSD principle map. All review skills, reviewer agents, and plan skills inherit the expanded bar via the always-on axis.

### Added: Canonical module patterns reference library (2026-05-30)

- New `docs/architecture/patterns/canonical-module-patterns.md`: names the best exemplar module per major category so AI and developers have a concrete starting point rather than deriving patterns from scratch.
- Six categories covered: offset-paginated table (Admin Users), cursor-paginated feed (Admin Audit Logs with realtime broadcast), search input (SearchInput + debounce + minLength), profile form (Profile tab, react-hook-form + Zod v4 + RPC), entity edit dialog (Edit User Dialog, optimistic updates), and detail sheet (Audit Log Detail Sheet, AuditLogDetailSheet + HtmlRenderer). Dashboard gap noted explicitly (no canonical widget example yet).
- Indexed in `docs/index.yml`. Pattern SSoT section in CLAUDE.md has a "START HERE" pointer to this file.

### Added: Foundations axis Wave 2: guaranteed across every review, build, and plan path (2026-05-30)

- **Coverage closed:** the `review-foundations-axis` (code-shape core: Clarity Triad + 7 proxies, DRY/KISS/YAGNI/guard-clauses, staff-grade-pareto pillars; plus realtime-by-default) now applies in EVERY review skill, reviewer agent, builder agent, and plan skill, not just the 3 that carried an inline axis before. The bar is Code-as-Context for the FUTURE (understand/maintain/build-on-top), NOT conformity to current code (pre-existing bad patterns are surfaced as CaC-debt, never the conformity target).
- **Review path:** standardized "Foundations axis" pointer added to `security-review`, `performance-review`, `edge-cases-review`, `architecture-review`, `plan-refine-self-review`; the 3 prior axes (`code-review`, `frontend-review`, `db-review`) re-aligned to the same wording (lead pointer + domain emphasis). Reviewer agents (`security-reviewer`, `edge-cases-reviewer`, `performance-reviewer`, `frontend-reviewer`) got the inline pointer; `code-reviewer`/`architecture-reviewer`/`db-reviewer` aligned. Orchestrator `full-review-loop` + `panoramic-review` state every dispatched reviewer applies the axis.
- **Build path:** 11 builder agents (`builder`, `ui-builder`, `mobile-builder`, `universal-builder`, `supabase-specialist`, `nextjs-specialist`, `ai-specialist`, `email-specialist`, `stripe-specialist`, `migrator`, `refactorer`) + the `ui-builder`/`mobile-builder` SKILLs got the write-time pointer ("the code you produce must be excellent Code-as-Context for the future, not just pass tests").
- **Plan path:** `shape-spec` ALWAYS bakes `review-foundations-axis` into every task's `standards:`; `plan-review-loop` Dim 8 broadened to the full axis (rejects plans whose code shape would be poor Code-as-Context); `audit-plan` check 7b flags any task whose `standards:` lacks the axis.
- **Safety-net:** CLAUDE.md (this repo + user-scope) carries the CaC-for-future bar + axis pointer; `standards-injection-coverage` notes the axis is always-on (build + review) and the copies are sync-maintained. All 15 changed skills scored >=90 (no regression). Wave 1 (axis SSoT + engine always-on + `sync-foundations-axis.sh` + drift rule + 13 mirrored copies) unchanged.

### Added: Clarity Triad Ola B: /clarity-census engine + polish-template --clarity (2026-05-30)

- **`/clarity-census` skill** (user-scope): exhaustive clarity/complexity census of the whole codebase. Enumerates every artifact (276 inventoried + 71 drift = 347 items), tier-1 scores ALL deterministically (7 binary proxies via grep + dependency-cruiser hop-depth), deep-evaluates only suspects via parallel sub-agents, resumable. Scored 95/100 (A) via /artifact-scorer.
- **`dependency-cruiser`** added as the objective indirection tool (devDependency + `.dependency-cruiser.cjs` + `tsconfig.depcruise.json` resolving the `@/` alias + `@pareto/*` workspaces). Clean run: 370 modules. Demonstrated hop-depth 5 on the profile-form -> storage flow (>3 flagged). ADR-0114 (depcruise over graphify).
- **`polish-template --clarity`** mode: delegates to /clarity-census and maps findings into the Tier 1/2/3 gate; new gate Check 1b (the junior/no-coder test) enforces the human side of Code-as-Context.
- **First census run** (`docs/qa/clarity-census/report-2026-05-30.md` + `cleanup-plan.md`): re-detected the ground-truth findings (mobile `account.tsx` 11-piece state + missing `useServerSyncedField` reuse; `update_my_profile` 9-param dual-semantics RPC) and surfaced 71 uninventoried files (mobile screens) + a stale inventory row.

### Added: Clarity Triad quality lens (Ola A: concept + standards + reviewers + inventory sync) (2026-05-30)

- **Concept codified in `software-fundamentals` F3** (canonical `~/.claude/...` + Pareto mirror): clarity is one principle with three payoffs at once (a deep module is easy to change, readable by a junior dev or no-coder from the interface alone, and lets an AI generate correct code by analogy), measured by 7 binary pass/fail proxies, not a fuzzy judgment. "Confusing to a newcomer" is a defect.
- **Propagated:** `staff-grade-pareto` inverts the polarity of "junior" in the Modularity pillar (junior-quality = reject, junior-comprehension = require); `dev-principles` makes "recurrent confusion" objective via the proxies; `pocock-fundamentals` rule and both CLAUDE.md files carry a one-line safety-net.
- **Reviewers gained the lens:** `code-review` Principle 0 extended with the Ousterhout frame + junior test; `frontend-review` and `db-review` cite-the-proxy-by-number (db calibrated to catch many-param / dual-semantics RPCs); `architecture-reviewer` and `refactorer` apply the junior test as the complement to the deletion test.
- **Inventory freshness:** `technical-inventory-sync` rule extended from create-only to create/update/delete + React components + hooks + a `/capture-capability` nudge; `update-docs` Phase 5.7 now runs whenever `template-capabilities.md` exists (not template-only); a new read-only `post-edit-inventory-nudge` hook fires only on NEW untracked artifact files (premortem-hardened: untracked gate, per-file dedup, <100ms, exit 0 always).
- **Decision recorded:** ADR-0114 (Clarity Triad lens; dependency-cruiser over graphify for objective indirection). Ola B (the `/clarity-census` engine + `polish-template --clarity`) builds on this.

### Added: Resend integration SSoT doc with verified limits + AI fork-time playbook (2026-05-30)

- New `docs/integrations/email-resend.md`: source-cited reference (Resend docs URLs) for free-plan limits (100/day, 3000/month, 5 req/s, 30-day log retention, 1 verified domain), domain-verification restrictions (no "sandbox" terminology), `onboarding@resend.dev` default sender behavior, `*@resend.dev` test addresses for bounce/complaint flows, official CLI (`resend-cli`) and MCP (`resend-mcp`), and the AI-automatable vs human-only action map for fork-time setup.
- Fixed `docs/integrations/README.md` which falsely claimed "no external integrations exist yet"; added an inventory table listing Supabase, Resend, Vercel with SSoT links.
- Extended `docs/operations-sop/email-resend-setup.md` with a "Limits, restrictions & troubleshooting" shortlist pointing to the SSoT.
- Added `docs/index.yml` entry so AI loads the doc at fork-time when working on email flows or test design.
- Added `.claude/rules/email-integration-sync.md` (path-scoped to `apps/web/lib/email/**`, `apps/web/app/api/auth/post-signup-email/**`, `supabase/config.toml`): edit-time reminder to keep the integration doc in sync. Sister of `supabase-foundation-sync.md`.
- Added a fork-time note to top-level README.md flagging the domain-verification trap (sends to non-owner addresses silently fail on a fresh free-plan account).

### Changed: Canonical data-fetching pattern (queryOptions factory + RSC prefetch) (2026-05-26)

- **Every entity now fetches through ONE server-safe `queryOptions` factory** in `packages/hooks/src/queries/<entity>.ts` (no `"use client"`), shared by the RSC prefetch and the thin browser hook. Param defaults live inside the factory so the server and client `queryKey` match exactly. Migrated: legal, profile, app-settings, notification-flags, notifications, admin-users, admin-audit-logs.
- **Admin users + audit-logs pages server-render their first paint** via `getQueryClient` + `prefetchQuery` + `HydrationBoundary`, reading the same nuqs params the client reads (shared `search-params.ts` SSoT) so the prefetch is never wasted. No more skeleton flash on these list pages. Verified in browser (admin login), including a filtered URL.
- **Hooks are now thin:** `useRealtimeChannel(...)` + `useQuery(factory(createClient(), params))`. Public hook APIs unchanged.
- **Governance:** new standard `global/data-fetching-strategy`, extended `global/entity-hook-ssot`, hardened `.claude/rules/entity-hook-ssot.md` (flags raw `as <Entity>` casts in Server Components). ADR-0113.

### Added: Zero-friction signup E2E + email-change E2E + required-field a11y (2026-05-26)

- **`signup-direct-entry.spec.ts` (P0 E2E):** agent-browser test covering the zero-friction signup default (`enable_confirmations = false`): form submit returns a session immediately, user lands on `/portal/dashboard`, welcome email confirmed via `has_welcome_email` RPC. Gate `E2E=1`. Coverage matrix flow #28 (signup-direct-entry).
- **`email-change.spec.ts` (P0 E2E, TC011 gap):** agent-browser test covering the email-change happy path: login, open `ChangeEmailDialog` via `change-email-trigger` test id, request change, read real "Confirm your new email" from Mailpit (`:54324`), follow link, assert new address via admin lookup. Gate `E2E=1`. Closes the TC011 BLOCKED status in coverage matrix (flow #31).
- **Required-field a11y indicators (web, 12 forms):** `aria-required="true"` added to all required fields across auth and account forms. Extended shadcn `Label` and `FormLabel` primitives with an additive `required?` prop. Per `form-patterns.md` "mark the minority" principle: all current forms are all-required so no visual asterisk renders, but screen readers and assistive tech now announce required status correctly.
- **Required-field a11y indicators (mobile):** `aria-required` on `TextInput` across auth forms; `FormField` extended with `required?` and `showRequiredMarker?` props (visual asterisk opt-in for future forms with mixed required/optional fields).

### Fixed: 2 drifted mobile auth tests (2026-05-26)

- **Welcome-email guard contract:** mobile `sign-up.tsx` test updated to reflect the `EXPO_PUBLIC_SITE_URL` guard (welcome call skipped when unset in the template default). Test was asserting the fetch was called; now asserts it is correctly skipped.
- **`AsyncStorage` jest mock:** centralized mock in `apps/mobile/__mocks__/` was shadowing a test-specific mock override, causing intermittent failures. Resolved by aligning mock scope.

### Fixed: Email/auth review follow-ups + non-auth E2E coverage (2026-05-25)

Post-merge review fixes for the email-link auth + email-activation features, plus TestSprite coverage of the non-auth flows.

- **Welcome email now fires on the confirmation-ON path.** `/callback` was discarding the exchanged session; it now captures it and, when the sign-up confirmation link carries the new `welcome=1` marker, awaits `triggerWelcomeEmail`. Awaited (not fire-and-forget) because a server-side `redirect()` kills an in-flight fetch; idempotent via `has_welcome_email`, so it never double-sends. Guarded by a new assertion in the `signup-confirmation` E2E.
- **Mobile welcome email guards `EXPO_PUBLIC_SITE_URL`.** The template ships it undefined; the prior non-null assertion would point the welcome call at `undefined/api/...` and error on every fork signup. Now skipped when unset.
- **a11y:** sign-up submit `aria-describedby` keyed on `termsError` (when `#terms-error` actually renders), not `!termsAccepted`; `update-password-form` hoists a single persistent `aria-live` region (was duplicated per conditional branch, so screen readers never announced the success); `sign-up-success` wrapped in `AuthSplitLayout` for visual consistency with the rest of the auth flow.
- **Observability:** consent-RPC failure at `/callback` escalates to `reportError` (a missing GDPR consent record is now alertable, not just DB-logged).
- **`send-email` Edge Function kept (not deleted).** Confirmed it is a deliberate fork extension point (empty `TEMPLATES`/`TEMPLATE_FLAG_MAP` by design, full security hardening, a consistency test parses it, doc-comments point forks to it), not dead code.
- **Non-auth E2E coverage (TestSprite, 19 flows):** 10 passed (landing, legal index/privacy/terms, profile, theme, admin app-name, admin search-users, admin reactivate, visitor-legal), the rest BLOCKED/inconclusive due to a known harness limitation (sequential suite against one shared admin account trips GoTrue's login rate-limit and mutates shared state). Matrix updated; admin stateful flows need isolated runs to validate. SSoT: `docs/architecture/technical-inventory/test-coverage-matrix.md` (§ TestSprite run 2026-05-25).

### Added: Email activation — transactional welcome email + branded AUTH emails + delivery tracking (2026-05-25)

- Transactional welcome email sent immediately after sign-up via `POST /api/auth/post-signup-email` Route Handler (Node runtime, Bearer JWT). Fire-and-forget from sign-up; does not block session or redirect.
- DRY trigger `triggerWelcomeEmail(accessToken, baseUrl)` in `packages/utils/src/trigger-welcome-email.ts` called identically from `sign-up-form.tsx` (web) and `sign-up.tsx` (mobile) for full cross-platform parity. CORS `ALLOWED_ORIGINS` env var allowlists mobile origin.
- Idempotency: `has_welcome_email(user_id)` pre-check RPC + `email_logs_welcome_per_user` partial unique index + `23505` catch in Route Handler. Welcome email sent exactly once per user regardless of concurrent calls or retries.
- `log_email()` RPC updated to 8-arg signature: adds `p_user_id uuid DEFAULT NULL` to support idempotency pre-check and unique index. Migration: `20260525185828_welcome_email_idempotency.sql`.
- Branded AUTH emails (confirmation, password reset, email-change): custom HTML templates in `supabase/templates/*.html.tmpl` with `{{APP_NAME}}` / `{{SUPPORT_EMAIL}}` tokens; `scripts/build-auth-templates.sh` substitutes values from `get_public_app_settings()` and `dev-start.sh` bakes them before `supabase start`.
- AUTH email SMTP: local stays Mailpit; staging/prod use Resend SMTP via the native Resend↔Supabase integration (not local `config.toml`). ADR-0109/ADR-0111.
- `getBrand()` reads `app_name` + `support_email` from `get_public_app_settings()` at runtime; brand is configurable from Admin Settings without code changes. Node adapter: `apps/web/lib/email/get-brand.ts`; Deno mirror `supabase/functions/_shared/get-brand.ts` (ADR-0080 two-adapters scope).
- In-memory rate limiter (`apps/web/lib/security/rate-limit.ts`) guards `POST /api/auth/post-signup-email`. See DEBT-016 for the documented upgrade path to RPC-based limiting on multi-region deploy.
- Resend delivery webhook (`resend-webhook` Edge Function): Svix HMAC-SHA256 verification, 300s replay window, response-first 200, appends to `email_events` table. Optional Track C — app functions without it.
- `email_events` table: append-only Resend delivery event log with `svix_id` UNIQUE for dedup. `record_email_event()` and `get_email_delivery_status()` RPCs. `append_only_email_events` trigger prevents mutation. Migration: `20260525194545_email_events.sql`.
- `get_email_delivery_status()` derives current status from `email_events` by precedence (`complained > bounced > opened > delivered > delivery_delayed > sent`). Never mutates `email_logs.status`.
- Resend CLI-first tooling policy codified: `tool-cli-first-policy.md` rule added; Resend CLI as default driver for operations where CLI coverage exists (ADR-0111 Decision 8).
- ADR-0111 (`docs/decisions/0111-email-activation-and-dry-strategy.md`): locks eight decisions covering Track A/B/C split, brand-at-runtime, append-only idempotency, web/mobile DRY trigger, two-adapters scope, transport strategy, optional webhook, and in-memory rate limiting upgrade path.
- Test coverage: P0 Deno gate `supabase/functions/resend-webhook/test.ts` (Svix verify + guard ordering, 8 cases) runnable via `pnpm test:functions`; P1 units `get-brand` + `trigger-welcome-email`; P1 integration `welcome-idempotency.integration.test.ts` (gated by `SUPABASE_INTEGRATION=1`).
- Install UX: `/setup-providers` SKILL gained brand prompts (Step 3b), auth-template bake + native transport wiring + optional Track C webhook (Step 4b), `smoke_email` (Mailpit local + Resend CLI staging), and a `docs/fork-guide.md` email section.

### Fixed: Email confirmation + recovery auth flows (2026-05-25)

Three auth bugs that affected every fork with email confirmation enabled (`enable_confirmations = true`). Surfaced by the ADR-0109 Mailpit E2E tests. Reference: ADR-0110.

- **Signup confirmation link now logs the user in.** The confirmation email previously pointed straight at the dashboard; Supabase's PKCE code was never exchanged, so users confirmed and landed back on the login page. Fix: `emailRedirectTo` now routes through `/callback?next=`, which exchanges the code and redirects to the destination. Post-submit goes to `/sign-up-success` while confirmation is pending.
- **Password recovery no longer shows "Link expired".** The recovery form was locked for all PKCE-based recovery links because the `?code=` is stripped before client-side JS runs. Fix: the update-password page reads `searchParams.code` server-side and passes a `cameViaRecovery` prop to the form; the form unlocks on that signal, on `PASSWORD_RECOVERY` events, or on the legacy hash-link flow. This also closes a hole where any logged-in session could previously reach the password-change form.
- **Consent now recorded for confirmed-email signups.** With confirmation ON, the sign-up form has no session to record consent (the user hasn't clicked yet). Fix: the sign-up form tags its confirmation link with `consent=1`; the `/callback` handler records terms + privacy consent via `record_consent` RPC on the newly created session.
- **Sign-up-success page now tells the user to check their email.** With confirmation ON this is the only page reached after signup, but it read "You're in, you can access your account" (misleading: the user must confirm first). Surfaced by a TestSprite re-run (TC007 went from failing to passing). Fix: copy now reads "Check your email" and explains the confirmation link.

### Added: Email-link auth E2E tests + rate-limit raise (2026-05-25)

- agent-browser E2E tests for signup-confirmation and password-recovery using Mailpit (per ADR-0109): `apps/web/tests/e2e/auth/signup-confirmation.spec.ts` and `password-recovery.spec.ts`. Full suite green.
- `email_sent` rate limit raised from 2/h to 30/h in `supabase/config.toml`. The 2/h default locked out legitimate users on the third email and blocked E2E test runs. See `agent-os/standards/global/rate-limits.md` + ADR-0109.

### Added: TestSprite E2E test discovery integration (2026-05-25)

- TestSprite wired as the autonomous E2E test discovery layer (ADR-0108): generates + first-runs tests against the local dev server; Playwright/agent-browser handle long-term execution.
- Email-link E2E strategy locked: Mailpit (bundled at port 54324) is primary for local + CI; Resend API optional for staging smoke; `generateLink` demoted to unit-tests-only (ADR-0109).
- Fork setup SOP: `docs/operations-sop/testing-testsprite-setup.md` (prerequisites, API key placement, `/testsprite prd/run/absorb` workflow, bootstrap wizard gotcha, migration note on skill scope).
- Coverage SSoT: `docs/architecture/technical-inventory/test-coverage-matrix.md` (section `### User Flows (E2E)`).
- Migration note: `/testsprite` skill and `unblock-bootstrap.sh` currently user-scope (`~/.claude/`); repo-side pieces (SOP, ADRs, coverage matrix, `.mcp.json` entry) travel with forks. Future decision: migrate skill to repo `.claude/` for full fork portability vs. keeping user-scope for cross-project reuse.

### Added: Post-fork provider setup automation (2026-05-24)

- `/setup-providers` orchestrator skill plus `/setup-supabase`, `/setup-vercel`, `/setup-resend` sub-skills. CLI-first, sequential dispatch, idempotency scan, resumable via `.pareto/setup-state.json` (gitignored, secret-refusing).
- Flags: `--dry-run`, `--resume`, `--only=<provider>`, `--force`.
- Replaces manual env-plumbing across Phase C (email) and Phase E (hosting) in `docs/fork-guide.md`.
- ADR-0107 locks v1 scope (Supabase remote + Vercel + Resend; Stripe / PostHog / Expo / GitHub deferred to v2).
- ADR-0105 codifies browser-engine policy (`agent-browser` default; `claude --chrome` fallback on 4 signals) consumed by setup skills.
- DAC entry: `docs/integrations/setup-providers.md`.

### Fork-readiness review loop (2026-05-24, iter-12, 5 waves A-E)

29 commits landing across Security/Auth, Data Layer, Web UI, Mobile, and Packages waves, plus 1 standards harvest. All changes enforce existing ADRs; no new ADRs needed.

**Security / Auth (Wave A):**
- Security: CORS bypass when `CORS_ORIGIN` env unset in Edge Functions now requires explicit `ENV=development` for local-only bypass. Previously fell through to `*` when env was absent.
- Security: Supabase env vars validated at module load (not first request) in all Edge Functions to fail fast on misconfiguration.
- Security: CORS `Authorization` header added to `allowedHeaders` in Edge Function CORS setup.
- Fix: Husky pre-commit hook executable bit set via `git update-index --chmod=+x` (was not propagated to git index; forks cloning on Linux/CI would skip hooks silently).
- Fix: `.vscode/settings.json` + `.vscode/extensions.json` force-added despite user-global gitignore exclusion, shipping Deno LSP scope for Edge Function development.

**Data Layer (Wave B):**
- Refactor: `PaginatedOffsetEnvelope` + `PaginatedCursorEnvelope` types added to `@pareto/types` (retires 3x inline casts in admin hooks).
- Refactor: `packages/db` gets explicit barrel `index.ts` + renames `client.ts` -> `types.ts` to match exported name.
- Refactor: Admin query-key factories split per entity (ADR-0088 compliance).
- Refactor: `validatePassword` error message derived from `PASSWORD_RULES` constant (single source of truth).
- Refactor: Email validation consolidated to single source in `@pareto/validators`.
- Fix: Realtime registry typed against `QueryClient` explicitly (was `any`).
- Fix: Callback param types explicit on hook callbacks to silence strict TS7006.

**Web UI (Wave C):**
- Fix: 7 `page.tsx` files now export full metadata (description + openGraph) covering admin/users, portal/dashboard, portal/account, and legal slug pages — fork-readiness SEO baseline.
- Fix: Marketing landing page `<meta description>` trimmed to 160-char limit.
- Fix: `/legal` redirect page gets `noindex` meta to prevent duplicate indexing.
- Fix: Sidebar nav emits `aria-current="page"` on active items for screen readers (WCAG 2.2 AA).
- Refactor: `adminActionErrorMessage` helper extracted from inline admin error logic.
- Refactor: `admin-audit-log-table` uses canonical `ErrorState` component.
- Refactor: Pass-through re-export of `useUpdateUserRole` dropped (import from source directly).
- Refactor: Namespace `React` imports converted to named imports across web app.

**Mobile (Wave D):**
- Fix: React Query `AsyncStorage` persist excludes sensitive queries (admin, profile, notifications, audit) to prevent PII landing in device storage.
- Fix: `sign-up` screen `mountedRef` guard prevents `setState`-after-unmount in async consent flow (regression from Wave A).
- Chore: EAS build profiles get explicit flags + `eas.json` cli config for fork-ready builds.
- Chore: Redundant `tsconfig` overrides removed from Expo profile.

**Packages / Shared (Wave E):**
- Fix: `formatDate` returns empty string on invalid date input instead of Unix epoch (2026-01-01 00:00:00 UTC).
- Fix: `uploadAvatar` in storage package checks session BEFORE paying image compression cost on auth failure.
- Fix: `storage-create-upload-url` Edge Function surfaces real error message instead of generic fallback.
- Fix: `"use client"` directive removed from shared `@pareto/storage` package source (breaks Server Component imports).
- Refactor: `VALIDATION_ERROR_PREFIXES` moved out of `_internal/` module to close public-subpath leak.
- Refactor: `_internal/constants` inlined into `apps/web` to close public-subpath leak (same pattern).

**Documentation:**
- NQU engineering principles harvested into `agent-os/standards/` DB and schema standards (13402f01).

### Fixed: Client/server boundary leak in middleware (2026-05-24)

- Fixed: Client Components (`sign-up-form`, `login-form`, `oauth-buttons`) could not import `PUBLIC_AUTH_ROUTES` from `lib/supabase/proxy.ts` because that module transitively imports `lib/logging/index.ts`, which carries `import "server-only"`. The chain dragged server-only into the client bundle, causing production build failures (6 errors). Route allowlists (`PUBLIC_AUTH_ROUTES`, `PUBLIC_ROUTES`, `PUBLIC_FILES`, `isPublicRoute`, `isApiRoute`) extracted to `apps/web/lib/auth/routes.ts`, a client-safe module with zero server-only imports. `proxy.ts` re-exports from `routes.ts` for back-compat. Production build passes clean. ADR-0106. (commits `4290f4ff`, `0e58a48c`)
- Docs: fork-readiness exit report added at `docs/qa/full-review-loop/2026-05-24-fork-readiness-exit-report.md` (commit `6b99db7d`).

### Fixed: Parallel route conflict on /legal (BUG-005, 2026-05-23)

Both `apps/web/app/legal/page.tsx` AND `apps/web/app/(marketing)/legal/page.tsx` resolved to `/legal`, causing Next.js to return 500 for every route in dev (router could not build tree). Surfaced by SSR smoke test (PR #58). Decision: Option A from BUG-005 description. Kept the canonical `app/legal/[slug]/page.tsx` (has `generateStaticParams` + `LastUpdatedCaption` + `alternates.canonical` + dynamic slug allowlist); deleted the slice-6 `(marketing)/legal/` tree (privacy + terms + layout + index). Trade-off: lost per-page JSON-LD structured data from slice-6; gained better SEO baseline + working dev server. JSON-LD port deferred (requires a sanitized inline-script component to satisfy the security hook on inline HTML injection).

### Security + Quality hardening pass 2 (2026-05-23, review-loop Phase 2)

Review-loop pass 2 findings applied across security, storage, accessibility, React Query, and mobile. 11 fixes in pass 1 (commit `52623edf`) + 2 regressions fixed in pass 2 (commit `56c122dc`) + cron hardening (commit `3f6cb827`).

**DB / Security:**
- FORCE RLS on `legal_pages` + `user_activity` tables (migration `20260524032123`). Both tables were missing explicit FORCE ROW LEVEL SECURITY, meaning the table owner could bypass policies.
- `cleanup_orphan_user_files()` pg_cron janitor shipped: soft-deletes `user_files` rows where `is_confirmed=false AND created_at < now() - 24h`. Scheduled daily 03:00 UTC. Direction A only (DB only; never touches `storage.objects`). Execution logged to `system_logs`. Idempotent reschedule pattern (unschedule-before-reschedule). Migrations `20260524032255` + `20260524035450`. **DEBT-015 resolved.**
- `update_user_app_role` and `update_member_role` now call `log_audit_event()` directly with `action`, `before_data`, and `after_data` for role changes. Narrow bypass via `app.bypass_columns` (single column) instead of full `app.bypass_trigger` GUC. Migrations `20260524032436` + `20260524034939`.
- `confirm_user_file` T3-5 KNOWN GAP documented: function does not verify that `p_entity_id` belongs to an entity owned by the caller. COMMENT added in migration `20260524033149`. Deferred until entity-ownership API exists.

**Storage:**
- `withUploadTimeout` now uses `AbortController.abort()` to actually cancel the pending upload on timeout (previously only rejected the promise wrapper but left the upload running). Storage constants centralized; `uploadTimeoutMs` capped.
- `email.safeUrl()` now returns the normalized `href` from `URL()` instead of the raw input string. Prevents XSS via crafted values that pass the URL parse but retain unsafe characters.

**React Query:**
- Global `QueryCache.onError` replaces the dead per-query `meta.errorHandler` pattern. `onError` on QueryObserver options was removed in TanStack Query v5; existing calls were silently no-ops.
- QueryKey factories scrubbed of PII: `email` removed from admin query keys where it appeared as a filter parameter (keys are serialized to devtools + persisted cache).

**Accessibility (5 WCAG 2.2 AA fixes):**
- Touch target size raised to `min-h-11` on 2 action buttons.
- `role="alert"` added to form error live regions that were missing it.
- Focus ring visibility restored on 1 interactive element where `outline-none` was incorrectly applied.
- `aria-describedby` linked correctly on 1 input where the description ID was mismatched.
- Icon-only button: visible `<span class="sr-only">` label added.

**Mobile:**
- `sign-up` screen: `mountedRef` guard prevents `setState`-after-unmount in the async post-signup consent recording flow.

### Docs polish — PKO leaks scrubbed (2026-05-23, Phase 3)

- `README.md`: screenshot `<img>` placeholder replaces a PKO-specific project URL that would be confusing to forks.
- `README.md`: ADR count bumped to 94 (through ADR-0102).
- Minor copy tightening for fork-readiness.

### Added: Security hardening for all DEFINER functions (2026-05-23, ADR-0101)

Closes residual `pg_temp` shadowing surface on 44 SECURITY DEFINER functions in `public`. Migration `20260524011120_harden_definer_searchpath_empty.sql` upgrades from `SET search_path TO 'pg_temp', 'pg_catalog', 'public'` to `SET search_path = ''` via `ALTER FUNCTION` (one statement per function, bodies untouched). Pre-flight audit (`docs/qa/phase-1-definer-audit-2026-05-23.md`) verified all targeted bodies already schema-qualify refs. Post-migration: 50/50 public DEFINER functions report `proconfig = search_path=""`. Validated via E2E signup smoke (`auto_create_profile` trigger chain). Standards updated: `database/function-security.md`, `docs/database/supabase-foundation.md`, `docs/architecture/technical-inventory/db-functions.md`.

### Added: Semantic HTML base styles (2026-05-23, PR #60)

Closes DS-01 / handoff #05 from build-new reverse engineering. `apps/web/app/globals.css` now ships `@layer base` rules for `h1-h6`, `label`, `blockquote`, plus `:not([class])`-scoped rules for `a`, `ul`, `ol`. Content-heavy pages (legal, MDX, marketing) no longer require utility classes on every heading or list.

- `<p>` is INTENTIONALLY omitted to avoid regressing `<p>{text}</p>` inside Radix `TooltipContent` (3 sites: admin/users columns x2 + minimal-tiptap toolbar). Long-form copy should opt in via `@tailwindcss/typography` `prose` or an explicit className. Trigger to flip the rule is documented in the standard.
- Auth form headings (sign-up, magic-link, etc.) keep their visible size via the utility cascade (`text-2xl` beats base `text-4xl` per-property); they pick up `tracking-tight` (-0.025em, imperceptible) and `text-foreground`. No visible regression.
- Standard `frontend/semantic-html-base-styling` updated: clarified when `:not([class])` is actually needed (behavior-changing defaults only; cascade handles per-property overrides otherwise) and documented the `<p>` exception.

### Added: Per-worktree Supabase isolation (2026-05-23, PR #57)

Closed CP-01 / handoff #02 from build-new reverse engineering. Worktrees can now run Supabase Local in parallel without port collisions or schema contention.

- **`scripts/dev-start.sh`:** detects a numeric slot (0-9) per worktree, rewrites every port in `supabase/config.toml` with offset `SLOT * 10`, suffixes `project_id` with `-N`, then `git update-index --skip-worktree` so the mutation never lands in a commit. Detection precedence: explicit `SUPABASE_WORKTREE_SLOT` env > existing config marker > path-based candidate (`trees/phase-N`, trailing digit, basename hash) > docker-aware first-free slot walk including sibling-worktree marker scan (TOCTOU race mitigation). Atomic temp-file rewrite + trap for SIGINT safety. Post-rewrite assertion catches any port line that lands outside the expected decade (future Supabase CLI additions).
- **`.env.worktree.template`:** documented override file (ships in git via `!.env.worktree.template` exception in `.gitignore`).
- **ADR-0102:** `docs/decisions/0102-per-worktree-supabase-isolation.md` records the four alternatives weighed (`--project-id` only, `--workdir`, cloud preview branches, untracked overlay), the chosen mechanism, the upstream config drift caveat, and the realistic 3-4 slot RAM ceiling on 16-32 GB dev Macs.
- **Standard `supabase/worktree-db-isolation` rewritten** to match shipped mechanism. Previous content prescribed the rejected `--project-id`-only alternative and would have misled forks.
- **Smoke-validated** with three coexisting Supabase instances (slot 0 + foreign project on slot 1 + this worktree on slot 2). Slot 4 dry-run hit all expected ports (54360-54369 + inspector 8123) and passed the post-rewrite assertion.
- **Review:** `/full-review-loop --max 2` ran 4 reviewers (code, security, architecture, edge-cases); 4 critical + 10 should-fix from pass 1 resolved, 2 should-fix + 2 nice-to-have from pass 2 regression check resolved.

### Added: PII/secret sanitizer for DB logs (2026-05-23, PR #54)

Closes CP-03 + SE-02 from build-new reverse engineering. Every log call that passes JSON-typed payloads now runs them through a recursive sanitizer before the data reaches any of the four DB log tables (`system_logs`, `audit_logs`, `analytics_events`, `integration_logs`).

- **`apps/web/lib/logging/sanitizer.ts`:** new module (~180 LOC). `sanitize(obj)` recursively walks any JSON-compatible value and redacts values whose keys match a canonical sensitive-key list (case-insensitive substring): `passw`, `token`, `secret`, `_key`, `crypt`, `salt`, `certificate`, `otp`, `ssn`, `cvv`, `cvc`, `authorization`, `bearer`, `cookie`, `credit_card`, `card_number`, `phone`, `address`, `dob`, `national_id`, `iban`, `passcode`, `mfa_code`. `REDACTED` constant is the canonical replacement string. `scrubMessage(str)` applies regex patterns to redact PII that may appear inline in log message strings (JWTs, bearer tokens, API keys with common prefixes).
- **`apps/web/lib/logging/index.ts` (wired):** `sanitize()` applied to all JSON-typed payload fields (`context`, `before`, `after`, `properties`, `request_summary`, `response_summary`); `scrubMessage()` applied to the `p_message` string argument in all 7 log functions.
- **Email handling:** partial mask `jua***@example.com` by default (preserves 3 chars of local part + domain for support triage). `LOG_STRICT_PII=true` env var forces full `[REDACTED]` for compliance-heavy contexts.
- **`apps/web/tests/unit/logging/sanitizer.test.ts`:** 33 tests covering recursive redaction, partial email mask, idempotency on safe objects, nested arrays, and `LOG_STRICT_PII` toggle.
- **`agent-os/standards/global/logging-parameter-sanitizer.md` (updated):** canonical sensitive-key list expanded; behavior section documents partial email mask + `LOG_STRICT_PII`; idempotency allowlist documented.
- **ADR-0022 addendum:** decision to partial-mask email (vs full redact) recorded in `docs/decisions/0022-posthog-optional-db-logging-default.md`.
- **`.claude/rules/log-sanitization.md`:** edit-time rule flags unsanitized sensitive fields at logging call sites.

### Added: CI security scanning baseline (2026-05-23, PR #52)

Closed SE-01 from build-new reverse engineering. The Pareto template now ships the full forkable security baseline. Every fork inherits these from commit zero.

- **`.github/workflows/security.yml`:** two parallel jobs. `codeql` runs static analysis on JS/TS source (security-extended queries, 499 TS + 26 JS + 6 Actions files scanned). `audit` runs `pnpm audit --prod --audit-level=high` and gates merges on high or critical CVEs in production dependencies.
- **Triggers:** pull_request + push to `dev`/`main`, daily 06:00 UTC schedule (catches CVEs without commits), workflow_dispatch for manual reruns. Uses `pull_request` (NOT `pull_request_target`) to keep secrets safe from fork PRs.
- **`.github/dependabot.yml`:** weekly auto-PRs for npm + github-actions ecosystems. Capped at 5 npm + 3 actions PRs, grouped minor + patch to reduce avalanche, target branch `dev` to match git topology.
- **`.github/SECURITY.md`:** private vulnerability disclosure policy. 72h ack, 7d assessment, 30d/90d fix SLA. Highlights template-level patterns (RLS, auth, webhook signatures, payment idempotency).
- **Standard `global/ci-security-scanning` expanded:** now requires all three companion files (workflow + dependabot + SECURITY.md). Added pnpm / yarn / bun variants. Documented why `pull_request_target` is unsafe and indexed in `agent-os/standards/index.yml` so sub-agents pick it up via `standards-for-agent`.
- **Note on CodeQL while repo is private:** CodeQL upload requires GitHub Advanced Security on private repos. The workflow uses `continue-on-error` on the analyze step until the repo flips to public; the audit job is the real merge gate today.

### Build-new reverse engineering (2026-05-23)

Codification sprint triggered by reverse-engineering how Pareto would be rebuilt from scratch. Added 7 new agent-os standards, 2 project-level rules, and 9 handoff prompts for capabilities that need follow-up implementation work. One of the standards (`ci-security-scanning`) has since shipped fully (see "Added" entry above).

- **7 new standards:** `global/ci-security-scanning` (CodeQL + pnpm audit + Dependabot + SECURITY.md; SHIPPED 2026-05-23 via PR #52), `global/logging-parameter-sanitizer` (PII field allowlist for structured logs), `frontend/mandatory-page-metadata` (SSR `<title>` + `description` + OG contract), `frontend/semantic-html-base-styling` (base element styles via `@layer components`), `frontend/admin-design-system-route` (`/admin/design-system` visual QA route pattern), `frontend/tailwind-layer-components` (layer discipline), `supabase/worktree-db-isolation` (per-worktree Supabase instance for parallel agent work)
- **2 standards updated:** `global/testing-strategy` (added SSR smoke tier for metadata drift detection), `supabase/rate-limiting-tiers` (added auth endpoint rate limit requirements)
- **2 new project rules:** `.claude/rules/mandatory-page-metadata` (enforces metadata on new routes), `.claude/rules/log-sanitization` (blocks PII field names at call sites)
- **9 handoff prompts** (`docs/research/2026-05-23-handoffs/`): security CI scanning (now SHIPPED, marked at top of file), worktree DB isolation, SSR smoke test, log sanitizer, semantic HTML, admin design system route, Playwright system tests, README redesign, fork light profile
- **Research doc:** `docs/research/2026-05-23-build-new-reverse-engineering.md` (full gap analysis)

### Mobile hardening (slice 7 review 2026-05-22)

Findings from async 3-reviewer slice 7 (mobile · security · edge-cases). 0 critical + 3 should-fix applied. Slice 7 already at staff-grade; remaining ~11 should-fix items deferred to slice 8 (FlatList perf, badge contrast token, retry semantics polish).

- **S7-EC01:** `usePushRegistration` now gates on `session?.access_token` not just `userId`. iOS cold-start with FaceID-locked keychain rehydrates userId from RQ persist BEFORE the JWT is restored from SecureStore; the RPC would hit RLS unauth and burn retry budget silently. Effect dep array includes `accessToken` to re-run after keychain unlock.
- **S7-EC08:** new `clearPersistedCache()` helper in `lib/query-client.ts`; `auth-context` calls it on `SIGNED_OUT`. Clears React Query in-memory cache + AsyncStorage persisted cache. Prevents User A's profile/admin data flashing while User B's network response is in flight on a shared device. The `auth`-prefix exclusion in persistQueryClient only covered auth queries.
- **S7-SEC01:** migration `20260523021455_slice7_push_token_revoke_anon.sql` REVOKEs EXECUTE on `register_push_token` from anon (function is auth-gated internally but squashed baseline granted to anon). Least privilege: authenticated + service_role only.

### Web UI hardening (slice 5 review 2026-05-22)

Findings from async 3-reviewer slice 5 (frontend · code · design). 0 critical + 4 should-fix applied.

- **S5-S01:** `AUDIT_ACTION_OPTIONS` filter dropdown now includes all 25 `AUDIT_ACTIONS` keys (auth events, admin-on-admin, user lifecycle, setting). Previously omitted the entire auth subset and admin-on-admin actions, leaving admins unable to filter to the highest-value forensic categories.
- **S5-S03:** `apps/web/app/(app)/admin/users/columns.tsx` now imports `formatRelativeTime` from `@pareto/utils` instead of duplicating the 13-line function locally. Sister callsite (notification-list) already used the canonical version.
- **S5-S04:** `reset-password-dialog` now calls `reportError()` on unexpected `res.error` branches (not just inside the catch block). Sister catch path already had it; if-branch was silently swallowing observability signal.
- **S5-SF01:** 2 callsites (`change-password-dialog`, `appearance-settings`) now import toast from `@/components/ui/sonner` wrapper (300ms dedup) instead of direct `"sonner"`.

### Marketing + SEO hardening (slice 6 review 2026-05-22)

Findings from async 3-reviewer slice 6 (design · frontend+SEO · performance). 3 critical + 3 should-fix applied.

- **S6-D01 / S6-F02 / PERF-S6-001 (critical):** 4 hero logo `<Image>` in `hero10.tsx` now have `priority` + `sizes` props. LCP improvement on marketing landing (without priority, Next.js defers preload). `sizes` hint prevents 100vw default for fixed-width SVG logos.
- **S6-F01 (critical):** `robots.ts` now disallows `/admin/`, `/portal/`, `/api/`. Closes SEO + cost-burn surface where bot traffic was hitting auth-gated 401 routes.
- **S6-D02 (should-fix):** `CtaSection` on landing now has 2 conversion buttons (View on GitHub, Read the docs). Previously the closing card had heading + description but no action.
- **S6-F03 (should-fix):** `sitemap.ts` now includes `/legal/terms` + `/legal/privacy` and demotes auth utilities to priority 0.2.
- **S6-F05 (should-fix):** new `/legal/page.tsx` redirects to `/legal/terms`. Previously `/legal` rendered empty `<main>`.
- **S6-D05 / S6-F04 (should-fix):** removed dead "Explore all features" Button in `feature190.tsx` (no href = WCAG 2.1.1 violation). Fork guidance comment replaces it.

### Packages hardening (slice 4 review 2026-05-22)

Findings from async 4-reviewer slice 4 (architecture · code · security · edge-cases). 2 critical + 3 should-fix applied; 1 critical deferred (option b documented).

- **S4-C01 + S4-EC01:** 3 realtime hooks (`useRealtimeChannel`, `useRealtimeProfile`, `useNotifications`) now handle `SIGNED_IN` in addition to `TOKEN_REFRESHED` + `SIGNED_OUT`. supabase-js fires `SIGNED_IN` (not `TOKEN_REFRESHED`) on initial sign-in; cross-tab SIGNED_OUT -> SIGNED_IN would leave channels torn down until page reload. `useNotifications` also gains the `signedOut` flag pattern (slice-3 S3-C04) closing the SIGNED_OUT-during-setup race.
- **S4-S01:** `useAdminUsers` and `useAdminAuditLogs` lowered `staleTime` from `CACHE_TIERS.REALTIME` (0ms) to `CACHE_TIERS.FRESH` (30s). Realtime broadcast remains the freshness driver; staleTime is the failsafe window for channel reconnects. Closes double-invalidation surface.
- **S4-S03:** `confirmPassword` and `currentPassword` Zod schemas now have `.max(72)` (matching `passwordSchema` slice-1 S1-S13 bcrypt cap). Closes asymmetric DoS surface: Zod parses full string before reaching cross-field `.refine()`.
- **ARCH-S4-C01 (option b documented):** `packages/storage/src/file.ts` marked web-only in module header. Web File API dependency (`file.slice + arrayBuffer` for magic-byte validation) has no `.native.ts` sibling yet. Today no mobile caller; future mobile feature must create `file.native.ts` mirroring `avatar.native.ts`. Option (a) creating native adapter now: deferred to slice 8 (no current mobile caller).

### Security (Edge + Realtime hardening 2026-05-22, slice 3 review)

Findings from async 5-reviewer slice 3 (security · code · performance · edge-cases · architecture). Four critical fixes + 1 DEBT entry.

- **S3-EC03 / S3-C02 / S3-P01:** `apps/web/app/api/ai/chat/route.ts` now passes `abortSignal: req.signal` to `streamText`. When the client closes the tab or navigates away, the OpenRouter generation stops, billed tokens stop accruing, and the server generator releases its CPU budget. Flagged concurrently by edge-cases, code-reviewer, and performance-reviewer.
- **S3-C03:** AI chat route now writes per-request token usage to `integration_logs` via `logIntegration({ service: "openrouter", ... })` on `onFinish`. Forks inherit per-user AI spend visibility (input_tokens, output_tokens, total_tokens, finish_reason, duration_ms) without needing additional plumbing.
- **S3-EC01:** Storage Edge Functions (`storage-create-upload-url`, `storage-confirm-file`, `storage-delete-file`) now enforce a 32 KB UTF-8 byte cap on the request body BEFORE `req.json()`. Closes a defense-in-depth gap where an authenticated caller with 20 req/min/op budget could OOM the Deno isolate with a 100 MB JSON payload. New helper `supabase/functions/_shared/body-cap.ts` exports `readWithBodyCap()` (DRY at 3+ callsites per dev-principles).
- **S3-C04:** `packages/hooks/src/use-realtime-profile.ts` post-subscribe guard now checks `signedOut` in addition to `cancelled`. If `SIGNED_OUT` fires between the pre-subscribe check and `.subscribe()` resolution, the channel for the just-ended session is removed instead of leaking until unmount.

### Tech debt logged

- **DEBT-015:** Storage janitor cron missing. 5 comments in storage EFs reference a janitor that does not exist. Supporting partial index `idx_user_files_unconfirmed` exists; no `pg_cron` job is wired. Forks targeting compliance must implement the cron (~1-2h work); template-default option is to drop the cleanup comments. Tracked in App Health.

### Security (DB hardening 2026-05-22, slice 2 review)

Findings from async 5-reviewer slice 2 (security · db · code · architecture · edge-cases). Six critical findings consolidated in `supabase/migrations/20260522230314_slice2_db_hardening.sql`.

- **SEC-S2-001:** `profiles` table now has length CHECK constraints on `first_name` (<=100), `last_name` (<=100), `avatar_url` (<=2048), `timezone` (<=100). Closes "never trust frontend" gap: `update_my_profile` RPC validated 2-100 chars but was bypassable via direct `supabase.from('profiles').update({...})` from the browser (own-row RLS passes, `protect_profile_fields` trigger does not touch these columns). Table-level CHECK is the contract; the RPC is a soft guard above it.
- **SEC-S2-002:** `create_user_file` now requires `p_storage_path` to start with the caller's UID prefix (`auth.uid()::text || '/'`). Defense-in-depth: storage policies already enforce binary-layer ownership at `{uid}/<path>`; this matches the contract at the metadata layer. Without it, a caller could register a `user_files` row pointing at another user's storage path; any downstream RPC deriving a download URL from `user_files.storage_path` without re-checking would leak.
- **S2-DB-C01:** `get_admin_audit_logs` now wraps text predicates with `public.immutable_unaccent()` matching the 3 functional GIN indexes on `profiles.{first_name,last_name,email}` (`idx_profiles_*_trgm`). Raw `ILIKE` could not hit them, forcing Seq Scan on every audit search. Hot path. Also makes search accent-insensitive (cafe vs café), consistent with `get_admin_users`.
- **S2-EC01:** `users_read_own_consents` policy on `user_consents` now explicit `TO authenticated`. Sibling `users_insert_own_consents` already had it; the SELECT did not. `NULL = uid()` returned NULL (deny) so no leak today, but the inconsistency was one regression away from GDPR consent log exposure.
- **S2-EC02:** New `enforce_append_only()` trigger function attached as `BEFORE UPDATE OR DELETE` on 6 immutable tables: `audit_logs`, `email_logs`, `integration_logs`, `system_logs`, `analytics_events`, `user_consents`. Defense-in-depth alongside RLS (no INSERT/UPDATE/DELETE policies on these tables) + `REVOKE EXECUTE` on `log_*` RPCs. UPDATE/DELETE raises `42501` even if a future migration adds permissive policies "to fix admin tooling". GDPR Article 7 immutability covered for `user_consents`.
- **S2-EC03:** `auto_create_profile()` trigger now has `IF EXISTS (SELECT 1 FROM profiles WHERE id = NEW.id) RETURN NEW` front-guard before the org+profile INSERTs. Idempotency insurance for retry/replay paths in forks. Slice-1 EXCEPTION block (C05) still handles INSERT failures.

### Security (iter-9 audit 2026-05-22)
- **P0 (post-squash regression):** `supabase/migrations/20260522181729_post_squash_security_hardening.sql` re-applies 8 `REVOKE EXECUTE` statements on internal-only `SECURITY DEFINER` functions (`log_audit_event`, `log_email`, `log_event`, `log_integration_event`, `log_analytics_event`, `bulk_insert_notifications`, `create_notification`, `get_push_tokens_for_users`). The 2026-05-19 `pg_dump`-based squash emitted its default `GRANT ALL ... TO anon, authenticated, service_role` and silently discarded the intentional REVOKEs from prior iter-7/iter-8 hardening. Inline `assert_internal_role()` / `current_setting('role')` gates inside each function body held at runtime, so this was not exploitable today, but the two-layer defense (REVOKE + inline gate) was broken to one layer.
- **P0 (post-squash regression):** Same migration re-creates two `realtime.messages` SELECT policies: `Admin realtime topics` (gates 4 admin topics behind `is_admin()`) and `Profile topic owner only` (`user:{uid}:profile`). `pg_dump --schema=public` does not export policies in the `realtime` schema, so both policies were silently lost in the squash. All 5 admin realtime features (admin user list refresh, audit log live append, app settings sync, legal pages live update, profile across-tab sync) were silently broken on a fresh `db reset` until this fix.
- **P3 follow-on:** 3 avatar storage policies (INSERT/UPDATE/DELETE) re-issued with explicit `TO authenticated` (the squash regressed them to default `{public}`). The SELECT policy was already correctly scoped.
- **P1 (env validation gap):** `OPENROUTER_API_KEY` added to `apps/web/lib/env.ts` server schema and `apps/web/.env.example` (was read by `/api/ai/chat/route.ts` with no breadcrumb in the schema or example file).
- **P1 (env validation gap):** `NEXT_PUBLIC_AUTH_PROVIDERS` added to `apps/web/lib/env.ts` client schema (was in `.env.example` but not validated; a typo silently rendered zero OAuth buttons).
- **P1 (silently-broken realtime watcher):** Deleted `apps/web/app/legal/legal-realtime-watcher.tsx` and removed its mount from both `app/(marketing)/legal/layout.tsx` and `app/legal/layout.tsx`. The component subscribed to a `private=true` channel without passing `{ config: { private: true } }` (silently never received events) AND was mounted on public marketing routes where the admin SELECT policy could never grant access. Public visitors do not need realtime updates of legal pages (read-once content). The canonical `useLegalPages` hook in `packages/hooks/src/` still provides admin live editor preview via `useRealtimeChannel`.
- **P2 (fork-time traps, 5 quick wins):**
  - **CSP hardening:** `apps/web/next.config.ts` adds `form-action 'self'` (blocks credential theft via injected `<form action="evil.com">`) and `base-uri 'self'` (blocks `<base href="evil.com">` redirecting all relative URLs). Closes two CSP gaps the existing `frame-ancestors 'none'` did not cover.
  - **Permissions-Policy completeness:** same file adds `payment=(), usb=(), interest-cohort=(), sensors=()` to the existing camera/microphone/geolocation/browsing-topics deny-list. A fork that later integrates Stripe/WebAuthn/IoT must explicitly opt in instead of inheriting browser defaults.
  - **ALLOWED_ORIGINS documentation:** `apps/web/.env.example` now documents the server-side `ALLOWED_ORIGINS` CORS allow-list with the canonical `supabase secrets set` command. `README.md` Backend Layer Strategy section mirrors the hint. A missing or wildcard `ALLOWED_ORIGINS` in prod is a CSRF/data-exfil risk; this surfaces the variable so forks set it before going live.
  - **SMTP placeholder genericization:** `supabase/config.toml` SMTP block changes `admin_email = "no-reply@mail.findmyhome.dev"` to `"no-reply@mail.example.com"` with an inline FORK comment explaining the verified-Resend-domain requirement. Removes a per-project domain leak from the template.
  - **`enable_signup` invite-only hint:** `supabase/config.toml` `[remotes.production]` block now documents when to flip `enable_signup = false` (internal/closed-beta apps, post-launch lockdown after credential stuffing or spam signups). The override is commented but ready to uncomment.
### Security (auth hardening 2026-05-22)

Findings from async 7-reviewer slice (code · security · frontend · mobile · perf · edge-cases · db). 14 commits; 25 IDs addressed.

**Critical fixes (C):**
- C03: `PUBLIC_ROUTES` prefix-match now uses exact segments. `/portal/dashboard` no longer matches `/portal-admin` routes (regex anchor fix in `proxy.ts`).
- C04: `profiles` INSERT policy now mirrors UPDATE policy — prevents privilege escalation by newly-created users setting `app_role` on themselves. Migration `20260522182446`.
- C05: `protect_profile_fields()` trigger now raises a structured exception instead of silently ignoring mutations on locked columns. Migration `20260522182446`.
- C06: `assert_internal_role()` gate added to `update_user_app_role` RPC — rejects direct calls from `anon`/`authenticated` roles. Migration `20260522182446`.
- C07: `onAuthStateChange` now handles `TOKEN_REFRESHED` and `SIGNED_OUT` on web auth-context and sign-up form — prevents realtime channels dying ~1h post-login after token expiry.

**Auth flow fixes (S1):**
- S1-S01: Hidden `<h1 className="sr-only">` page headings added to `update-password-form` (3 states), `forgot-password-form` (2 states) — WCAG 2.2 heading landmark.
- S1-S02: Removed `aria-atomic="true"` from password-requirements live region — screen readers no longer re-read the full list on each keystroke.
- S1-S03: `OAuthButtons` error region is now persistent (`{error ?? ""}` fallback) so `role="alert"` fires once on error, not every render.
- S1-S04: `LoginToggle` and `MagicLinkForm` buttons now meet 44×44px touch target (`min-h-11`).
- S1-S05: Magic-link success sent state now has an `sr-only` live region announcement.
- S1-S06: Nested `aria-live/aria-atomic` inside `role="progressbar"` removed from `PasswordStrengthMeter`.
- S1-S07: `PUBLIC_ROUTES` and `PUBLIC_FILES` split is now enforced in proxy: exact-path files no longer need the prefix check.
- S1-S09: `/confirm` route now redirects `type=recovery` to `/update-password` instead of `/` — recovery links land on the correct form.
- S1-S10: External URL redirect blocked in `/confirm`: `validateRedirectUrl()` fallback now uses type-appropriate default (`/update-password` for recovery, `/portal/dashboard` otherwise).
- S1-S11: All mobile auth screens (`login`, `forgot-password`, `update-password`, `auth-context`, `oauth`) now lazily construct the Supabase client inside handlers, not at module scope — prevents SecureStore adapter initialization race on cold start.
- S1-S12: Redirect parameter in web auth forms migrated from legacy `returnUrl` to canonical `return-url` (ADR-0043).
- S1-S13: `passwordSchema` max length reduced from 128 → 72 (bcrypt truncation guard). Whitespace-only passwords rejected via `.refine()`. `loginSchema.password` capped at 72 to prevent bcrypt DoS.
- S1-S14: `SplashScreen.hideAsync()` now only fires when navigation is NOT pending — prevents splash-screen flash on cold start with stale session.
- S1-S15: Duplicate `router.replace("/(app)")` removed from `login.tsx` `handleSubmit` — AuthGate in `_layout.tsx` owns all navigation post-SIGNED_IN.
- S1-S16: `AppState` token refresh handler now only stops refresh on `"background"` (not `"inactive"`) — iOS transient states (notification bar, app switcher) no longer interrupt auth.
- S1-S17: `getPublicAppSettings()` wrapped with `React.cache()` — deduplicates DB calls within an RSC request when both `login/page.tsx` and `AuthSplitLayout` call it.
- S1-S21: Sign-up consent listener now binds to the specific `user.id` captured at `signUp()` time via `pendingUserIdRef` — concurrent SIGNED_IN from another tab cannot hijack consent recording.
- S1-S23: Forgot-password always shows success state regardless of Supabase error — prevents email enumeration via UI timing difference.
- S1-S24: Duplicate-email detection now checks `identities?.length === 0` (works regardless of email-confirm fork setting) with fork-time comment guiding config path.
- S1-S25: `login.tsx` `handleSubmit` and OAuth handler now guard all state updates with `mountedRef` — prevents state updates after component unmounts during long async operations.

### Fixed
- BUG-005 follow-up (2026-05-22 audit): the `provisionOAuthFixture` helper imported by `apps/web/tests/e2e/auth/oauth-callback.spec.ts` was missing from PR #40 because `apps/web/tests/e2e/auth/fixtures/.gitignore` matched `oauth-session*` (too broad, swallowed the `.ts` helper). PR #40's "3/3 passing" claim only held on the author's machine. The .gitignore now scopes to runtime artifacts only (`*.json`, `*.cookies`, `oauth-session.local.*`); the helper is checked in with byte-exact `@supabase/ssr` cookie parity via `MAX_CHUNK_SIZE`/`createChunks` imports. Per-test `testTimeout` bumped to 60s (cold Chrome launch via agent-browser exceeds Vitest's 5s default). Verified fresh: `E2E=1 pnpm --filter @pareto/web test:e2e` -> 3/3 pass, exit 0, 8.98s; `sb-127-auth-token` cookie observed in Case 3.
- BUG-005: OAuth callback E2E shipped. `apps/web/tests/e2e/auth/oauth-callback.spec.ts` exercises 3 cases via the agent-browser CLI: missing code (`/error?reason=invalid-params`), invalid code (`/error?reason=oauth-failed`), and authenticated session reaches `/portal/dashboard` with the `sb-127-auth-token` cookie family set. The Case 3 fixture mints a real Supabase JWT via `signInWithPassword` and serialises it into the @supabase/ssr cookie shape (`base64-` prefix, base64url, chunked at 3180 chars). Gated by `E2E=1` (default `pnpm test`, `pnpm test:critical`, and `pnpm test:pr` continue to skip). Wire-up: `apps/web/tests/e2e/auth/{fixtures,helpers}/`, new script `pnpm --filter @pareto/web test:e2e`. The handler's positive PKCE branch (`exchangeCodeForSession(code) -> success`) still requires a real OAuth provider to round-trip; unit coverage in `tests/unit/auth/callback-route.test.ts` continues to cover that path with mocks.

### Fixed (cleanup wave 2026-05-19)
- Admin settings tab bar on mobile now shows a right-side fade indicator when tab content overflows horizontally (BUG-002). Uses `useHorizontalOverflow` hook + `bg-gradient-to-l from-background` (semantic token, dark-mode safe).
- `template-polish-discipline.md` Phase 0 verify-premise now includes "check PM tool (Linear/ClickUp/Jira) for already-closed ticket status". Closes the iter-3 failure mode where PKO-216 was Done in Linear but the roadmap row was stale (no code-visible signal).
- Mobile image compression is no longer a stub (DEBT-013). `compress-image.native.ts` now uses `expo-image-manipulator` with resize + iterative compression loop (start at 0.8, decrement to 0.3, max 5 iterations) and matches the web sibling interface exactly. WEBP/PNG/JPEG support. Mobile uploads now respect `maxSizeMB` and `maxWidthOrHeight` from day one.
- Mobile avatar upload now goes through `@pareto/storage` (DEBT-014). New `packages/storage/src/avatar.native.ts` provides the same `uploadAvatar(file, userId)` interface as the web adapter, using Hermes-safe `fetch + FormData` internally (supabase-js `.upload()` is broken on Hermes). Mobile gets the shared retry, timeout, and error handling. `apps/mobile/src/lib/storage/avatar.native.ts` simplified to picker-only logic; `accessToken` parameter removed (session resolved internally). ADR-0090 comment updated to document RN adapter parity.
- `apps/web/app/api/ai/chat/route.ts` now has 21 unit tests covering rate limiting, auth, missing API key, malformed body, oversized payload, and the streaming happy path (BUG-003). Mocks isolate OpenRouter so tests run offline.
- `apps/web/tests/integration/rls/multi-user-rls.integration.test.ts`: real Supabase multi-user RLS smoke (5 cases across `profiles`, `notifications`, `audit_logs`, `legal_pages`). Gated by `SUPABASE_INTEGRATION=1` so default `pnpm test` skips it. Runbook in `docs/qa/2026-05-19-rls-real-smoke.md` (BUG-004).
- `AUTH_ERROR_MESSAGES` SSoT now actually exports `user_already_exists` and `over_email_send_rate_limit` (previous CHANGELOG claimed it did; the export keyword + 2 codes were missing, so 2 tests had been silently falling back to `FALLBACK_MESSAGE`).

### Removed
- `apps/mobile/src/app/(auth)/error.tsx`: unused error boundary placeholder with no callers (PKO-278, YAGNI).

### Added
- `docs/qa/2026-05-19-oauth-callback-e2e-spec.md`: spec for the OAuth callback E2E (BUG-005). Three cases (missing-code negative, invalid-code negative, valid round-trip positive) and a fixture trade-off matrix (real Google OAuth / Supabase test-mode JWT / service-role cookie injection). agent-browser CLI is wired-ready; the remaining blocker is the fixture decision (~2-4h). ADR-0021 amended to record the gap. BUG-005 row in `docs/product/app-snapshot.md` updated with spec link; row stays open until Case 3 ships.
- `AuditLogFilters` component (`components/admin/audit-log/filters.tsx`): standalone filter bar for the audit log table extracted from the god-component split.
- `AuditLogDetailSheet` component (`components/admin/audit-log/detail-sheet.tsx`): right-side Sheet with before/after diff, extracted from the god-component split.
- `GeneralTab`, `NotificationsTab`, `LegalTab` components under `components/admin/settings-tabs/`: three focused settings tab components extracted from the admin-settings-tabs god-component.
- `AUDIT_ACTION_OPTIONS` and `ENTITY_TYPE_OPTIONS` exported constants in `lib/audit/types.ts`: `{label, value}` arrays built from the existing enums; used by audit log filter dropdowns.
- `AUTH_ERROR_MESSAGES` exported from `packages/db/src/errors.ts` (was internal). Two new auth error codes added: `user_already_exists` and `over_email_send_rate_limit`.
- 2 new unit test cases in `apps/web/tests/unit/errors/supabase-errors.test.ts` covering the two new auth error codes.
- `docs/qa/pattern-audit/`: 9 files rescued from orphan worktree `feat/pattern-audit-2026-05-19`. Captures 2026-05-19 code-as-context audit methodology, findings (5 categories: architecture, code, db, frontend, inventory-drift), fix plan, and architectural proposals deferred from that session. Preserved for archeology; most recommendations were superseded by slices 1-8.
- `docs/decisions/0100-pagination-and-url-state-criteria.md` (ADR-0100): criteria for choosing offset vs cursor pagination and URL state management. Renumbered from 0096 (collision with `post-squash-hardening` ADR).
- `docs/qa/2026-05-23-worktree-rescue-inventory.md`: forensic inventory of the 2026-05-19 orphan worktrees incident (13 worktrees, 27 unmerged commits). Per-worktree dossier with triage classification (P0-P3) and recovery decisions.
- `agent-os/standards/global/git-workflow.md`: Worktree lifecycle section propagated from user-scope SSoT. Covers native cleanup behavior, required guardrails, non-interactive runs, failure-path cleanup, and post-implementation handoff requirements.
- `docs/research/2026-05-23-build-new-raw-outputs/` and `docs/research/2026-05-23-build-new-reverse-engineering.md`: 7 parallel research agent outputs + synthesis from a 2026-05-23 build-new tooling reverse-engineering session. Preserved to prevent loss; not tied to an open feature.

### Changed
- `use-horizontal-overflow` hook moved from `packages/hooks/src/` to `apps/web/hooks/` — the hook uses DOM APIs (`ResizeObserver`, `scrollWidth`) and is not cross-platform. Mobile cannot use it; keeping it in the universal package was misleading. Corresponding test moved from `packages/hooks/__tests__/` to `apps/web/tests/unit/hooks/`.
- `apps/mobile/src/lib/utils.ts` converted to a re-export shim from `@pareto/utils` (cross-platform parity: eliminates mobile-local duplicate).
- Mobile auth screens (login, sign-up, forgot-password, update-password) migrated from local `friendlyAuthError` to canonical `handleAuthError` from `@pareto/db/errors`. Single error-handling path for both platforms.
- `apps/mobile/src/lib/auth/oauth.ts`: OAuth init error now sanitized via `handleAuthError` instead of raw error propagation.
- `apps/mobile/src/app/(auth)/sign-up.tsx`: silent-duplicate guard now uses canonical SSoT error code (`user_already_exists`).
- `admin-audit-log-table.tsx` reduced from 552 to 314 lines (god-component split into shell + `AuditLogFilters` + `AuditLogDetailSheet`).
- `admin-settings-tabs.tsx` reduced from 372 to 66 lines (god-component split into shell + three dedicated tab components).

#### Standards curation 2026-05-19
- Consolidate forms cluster into single SSoT: `agent-os/standards/frontend/form-patterns.md` (407 lines) now absorbs `form-submission-patterns.md` and `react-19-forms.md`. Covers react-hook-form (3+ fields), useActionState (1-2 fields, React 19), useFormStatus, useOptimistic, Zod shared schema, client+server validation flow, error display, submit states, multi-step, async validation, shadcn FieldGroup/Field, validation modes. Net -146 lines, zero info loss.
- Normalize ADR-0076 and ADR-0088 frontmatter to canonical pattern (ID + TITLE + AI_CONTEXT + TECH + DEPENDENCIES). ADR-0088 previously had no YAML frontmatter at all.
- Archive 2 superseded ADRs to `docs/decisions/archive/`: ADR-0013 (two-tier-role-system, superseded by ADR-0028) and ADR-0036 (stay-radix-defer-base-ui, superseded by ADR-0076). 8 cross-references updated to archive/ path; `archive/README.md` added as policy + supersession trail.
- CLAUDE.md adds "Critical Standards by Role" + "ADRs Hot by Domain" tables for discoverability (28 critical standards + 27 hot ADRs as fast lookup vs `index.yml` deep discovery).
- Add `standards:` frontmatter field to 4 Pareto rules (`backend-layer-selection`, `cross-platform-parity`, `entity-hook-ssot`, `proxy-public-files`) and 3 global rules (in `~/.claude/`) for declarative SSoT pointers.
- `mobile-builder` agent gets `standards-for-agent` skill (was the only of the top 5 builders missing it).

### Removed

#### Standards curation 2026-05-19
- 7 orphan standards (Tier A high-certainty + Tier B borderline, user-approved) covered by skills or CLAUDE.md: `global/build-process`, `global/deployment-basics`, `global/spec-driven-development`, `global/ai-assisted-testing`, `global/ai-code-review-checklist`, `global/e2e-playwright-patterns` (0 Playwright usage in Pareto stack), `global/package-management`. Net -706 lines. All gates documented (G2 Obsoleto, G3 Cubierto).
- Standards inventory: 194 -> 185 (-9 = 2 forms + 7 orphans).

### Removed
- `apps/web/lib/validation/string-validation.ts` (`trimmedString`, `nonWhitespaceString`): 0 callers found. Cross-platform equivalents should live in `packages/validators/src/` if needed.
- `apps/mobile/src/lib/storage/resolve-avatar-url.ts`: was a no-op. `useProfile` already composes the avatar URL via `getPublicStorageUrl` in the hook mapper.
- `apps/mobile/src/lib/auth/error-messages.ts` (`friendlyAuthError`): replaced by canonical `handleAuthError` from `@pareto/db/errors` across all mobile auth screens.
- `stripe_webhook_events` table, `check_and_record_webhook_event()` RPC, and `supabase/functions/_examples/stripe-webhook/` scaffold. Template is auth-only per CLAUDE.md; Stripe lives in `roadmap-ideas.md` for future. Pattern docs preserved in `integrations/stripe-integration.md` and spec in project memory. ADR-0094.
- `logAIUsage()` function, `AIUsagePayload` type, and its single callsite in `/api/ai/chat/route.ts`. The `log_ai_usage_event` RPC was never migrated to the database, causing silent failures on every AI prompt. ADR-0094.

### Changed
- Re-squashed database migration baseline: 3 files (`20260518185121_squashed_baseline.sql`, `20260518195330_security_p0_close_open_grants_and_realtime_acl.sql`, `20260518221649_drop_dead_logging_features.sql`) consolidated into a single `20260519015130_squashed_baseline.sql`. Absorbs the 2 P0 security fixes (`assert_internal_role` gate + REVOKE on `create_notification` + `log_analytics_event`, plus 2 SELECT policies on `realtime.messages`) and the ADR-0094 drops into the canonical baseline. Closes DEBT-015: forks now clone one migration with no insecure-schema window. ADR-0095.
- `AUDIT_ACTIONS` enum in `apps/web/lib/audit/types.ts` is now the single source of truth for auth event names. Removed the duplicate Zod schema in `lib/auth/server-actions.ts`; the schema is now built from `AUTH_EVENT_ACTIONS` (subset of the enum). `AUDIT_ACTIONS.LOGOUT` added, `ENTITY_TYPES.AUTH` added.
- `/api/auth/logout` uses `AUDIT_ACTIONS.LOGOUT` and `ENTITY_TYPES.AUTH` (previously hardcoded strings).

### Security
- Hardened `protect_profile_fields()` trigger function search_path from `'pg_temp', 'pg_catalog', 'public'` to `''` + fully qualified refs (`pg_catalog.current_setting`, `pg_catalog.string_to_array`). Defense-in-depth per standard `supabase/security-definer-trigger-bypass`. Migration `20260523190000_harden_protect_profile_fields_searchpath.sql`. Resolves PKO-279.
- Closed 2 P0 grant holes in `create_notification` and `log_analytics_event` (anon/authenticated had GRANT ALL with no role gate; any visitor could inject phishing notifications or poison analytics). Added `assert_internal_role(p_allow_direct => true)` gate + REVOKE from PUBLIC/anon/authenticated + explicit GRANT TO service_role. Now in baseline: `20260519015130`.
- Restored 2 missing SELECT policies on `realtime.messages` for private broadcasts: `"Admin realtime topics"` (4 admin channels, `is_admin()` gate) and `"Profile topic owner only"` (per-user profile channel, `auth.uid()` gate). Now in baseline: `20260519015130`.

### Fixed
- Test path for `notification-flag-consistency` updated to point to re-squashed baseline migration (`20260519015130`).

#### Cleanup wave 2026-05-19
- `pnpm test:critical` deploy gate now covers `packages/validators` (validate-password + password-schemas, P0), `packages/hooks` (use-realtime-channel + use-profile + use-realtime-profile, P0/P1 auth), and `packages/utils` (sanitize, P0 security). A regression in these critical paths will now fail the deploy gate. Resolves DEBT-016.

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
