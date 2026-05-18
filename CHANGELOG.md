# Changelog

All notable changes to this project are documented here.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Versioning: `YYYY-MM-DD-name` — date-first for chronological sorting, name for semantic context.

> **For forked projects:** Keep this file and add your own entries below the boilerplate history.
> Your project's changes start from the fork date forward.

## [Unreleased]

### Changed (2026-05-18, fork-readiness polish iter-9)

- **`knip.json` now suppresses template-pattern false positives.** Default knip run flagged ~50 unused files; ~95% were patterns it cannot trace statically (Edge Functions deployed at runtime, QA scripts invoked via CLI, React Email templates loaded dynamically by `send-email`, `.native.ts` resolved by Metro per platform). Ignores added for `scripts/qa/**`, `**/*.native.{ts,tsx}`, `apps/web/lib/email/templates/**`, and `supabase/functions/_examples` + `_shared` workspaces. Forkers running `pnpm dlx knip` now see ~30 actionable findings instead of 50+.

### Removed (2026-05-18, fork-readiness polish iter-9)

- **`apps/web/package.json` drops 7 genuinely unused deps:** `@dnd-kit/core`, `@dnd-kit/modifiers`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `culori`, `@types/culori`, `motion`. Each verified with grep across `.ts/.tsx/.js/.mjs/.json/.css/.cjs/.html` (0 source matches each). The `motion` package was kept by knip false-confidence: the only project occurrences are `motion-safe:` / `motion-reduce:` Tailwind core utility class names, not the npm package. `react-colorful` kept (used by `components/color-picker.tsx`, consumed by tiptap color section).
- **`apps/web/package.json` drops `clsx` and `tailwind-merge` from direct deps.** Both are consumed by `packages/utils/src/cn.ts` only; apps/web has zero direct imports. They resolve transitively when apps/web imports `cn` from `@pareto/utils`. Removed to keep `apps/web/package.json` honest about its actual surface.

### Security (2026-05-18, iter-8 security re-audit, depth-first)

- **Iter-8 re-audit found no P0/P1 regressions; ADR-0092 holds.** Three reviewers (security + edge-cases + db, all opus, read-only) ran in parallel against `dev @ ca8ff54` with explicit briefing not to re-litigate ADR-0092 decisions (FORCE RLS asymmetry, public avatars bucket, DEBT-014 mobile avatar EF bypass). All 8 iter-7 findings remain resolved. New findings are forward-looking hardening; 4 were fixed in this PR (1 functional should-fix + 3 nits). 3 P3 hardening items remain open for a separate batch (no exploitation today). Reports: `reports/security-iter-8.md`, `reports/edge-cases-iter-8.md`, `reports/db-iter-8.md`.

### Fixed (2026-05-18, iter-8 follow-ups)

- **Realtime app-settings listener now subscribes with `private:true` (EC-1).** `apps/web/components/realtime/app-settings-listener.tsx` was created May 9 and missed by the May 15 broadcast hardening (`20260515225949_realtime_admin_topics_acl.sql`). The server emits private; the listener was subscribing public, so `router.refresh()` never fired and admins editing `app_name` saw stale values across tabs until a hard reload. RLS policy on `realtime.messages` scopes the topic to admins; non-admins continue to see updates on next navigation via `revalidateTag` (unchanged behavior). Closes the cross-tab regression introduced by hardening + new listener landing in the same week.
- **`reportError` is best-effort, never bubbles a reporter exception into the call site (EC-2).** `packages/db/src/errors.ts` wraps the registered `_reporter` call in try/catch. Default `console.error` cannot throw; a future Sentry/PostHog reporter that throws during init (buffer full, transport down) no longer replaces the real auth/postgres error with a meta-error like `"BUFFER_FULL"` on a sign-in failure.
- **Mobile observability is wired to `@pareto/db` reportError at app start (EC-3).** `apps/mobile/src/app/_layout.tsx` calls `setErrorReporter(reportError)` from `@/lib/observability`. Today behavior is identical (console shim); contract holds so PostHog RN wiring (Phase 6+) becomes a single-file swap. Closes the rotting swap point promised by ADR-0090 CHANGELOG.
- **`packages/hooks/src/use-profile.ts` no longer logs PII to console.** The "Unexpected profile shape from get_my_profile RPC" diagnostic was dumping the full payload (email, names, org id). Now logs only `Object.keys()` so future session-replay tools (LogRocket/FullStory/Sentry Replay) cannot ingest the values.

### Discovered pre-existing (not fixed in this PR)

- **Mobile OAuth callback skip-guard is a no-op.** `apps/mobile/src/app/_layout.tsx:57` reads `segments[1]` against a `[string]` tuple of length 1 (`segments[1]` is always `undefined`). The "Skip redirect during OAuth callback to avoid racing with code exchange" branch never fires; OAuth callback always redirects. TS error TS2493 visible on `pnpm turbo typecheck @pareto/mobile`. Predates `ca8ff54`. Tracked in `security-findings.md`; needs deliberate fix with OAuth flow re-test in a separate mobile session.

### Security (2026-05-18, db-review-loop Waves 1-3)

- **`get_push_tokens_for_users` role gate inverted to positive allowlist** (`20260518045919_db_review_wave1_followup_fixes.sql`). Old pattern `IF role IS NOT NULL AND role NOT IN (...)` fell open when `current_setting('role', true)` returned NULL. New pattern `IF role IS NULL OR role NOT IN ('service_role', 'supabase_admin', 'postgres')` fails closed. Also dropped non-standard `'none'` allowlist entry. PostgREST cannot set role today; pure defense-in-depth.
- **`realtime.messages` policies wrap `auth.uid()` and `is_admin()` in `(SELECT ...)`** (same migration). Per-query auth caching: planner evaluates once per query instead of per row. Aligns with the project convention used in every other RLS policy.
- **`delete_stale_push_tokens` sibling fix** (`20260518053213_db_review_wave3_delete_stale_push_tokens_fail_closed.sql`). Same positive-allowlist gate inversion + `'none'` drop as `get_push_tokens_for_users`. Closes the sibling deferred in Wave 1B per the original migration's commit note.
- **`send-push` Edge Function logs errors to a real RPC** (`supabase/functions/send-push/index.ts`). Previous code called `serviceClient.rpc("log_error", ...)` but `log_error` does not exist (only `log_event` does). All push notification failures were silently failing observability for an unknown period. Now calls `log_event` with `{ p_level: 'error', p_source: 'edge.send-push', p_message: ..., p_context: ... }` matching the canonical signature.

### Fixed (2026-05-18, db-review-loop Wave 1A)

- **DROP `public.complete_onboarding()`** (`20260518040300_db_review_wave1_safe_fixes.sql`). The function referenced column `onboarding_completed_at` which migration `20260507154906` dropped along with the function body. Migration `20260516195038` inadvertently resurrected the function while updating `protect_profile_fields` bypass; any authenticated call raised `42703` at runtime. The feature is intentionally dead.
- **`touch_user_activity` grant hygiene.** REVOKE EXECUTE from anon (PUBLIC revoke alone did not strip anon's inherited grant in observed state) + GRANT EXECUTE to service_role (parity with sibling RPCs). The authenticated grant (proxy.ts heartbeat caller) is preserved.
- **NOT applied per ADR-0092:** an earlier draft of Wave 1A added `FORCE ROW LEVEL SECURITY` on `legal_pages` and `user_activity` "for parity with the other user-data tables". ADR-0092 (accepted 2026-05-17, in dev via PR #22) explicitly documents the asymmetry as intentional: both tables have zero INSERT/UPDATE policies, and their SECURITY DEFINER writers (`upsert_legal_page`, `touch_user_activity`) carry their own authorization. With FORCE on, those writers fall into the `rls-silent-failures` pattern. The `/full-review-loop` security pass caught the contradiction before merge and reverted the FORCE statements.

### Added (2026-05-18, fork-readiness polish iter-8)

- **Web CI workflow** (`.github/workflows/web-ci.yml`). Runs lint, typecheck, the full unit-test tier, and a production build on every PR to `dev` and on every push to `dev`. Path filter scopes CI to `apps/web/**` plus consumed packages (`config`, `db`, `hooks`, `storage`, `types`, `utils`, `validators`), the lockfile, root `package.json`, `.npmrc`, and turbo config. All three `NEXT_PUBLIC_*` build vars honor matching repo Secrets (URL + key must be overridden together). Forks now inherit the same PR protection the mobile app already had via the four EAS workflows.
- **Canonical `test` script on `@pareto/web`.** Every other workspace (mobile, hooks, utils) declared `test`; the web app was the lone outlier, so `pnpm test` at the root silently skipped 510 web unit tests. New script is `vitest run` (matches `test:unit`) so any new test file gets picked up by default; `test:pr` remains the explicit `tests/unit/` subset for the PR gate.

### Fixed (2026-05-18, fork-readiness polish iter-8)

- **`@pareto/hooks` vitest drift (5 tests across 3 files).** All five were pre-existing assertion drift from shipped source updates: two channel tests still asserted the single-arg `channel(name)` signature after the broadcast-hardening switch to `channel(name, { config: { private: true } })`; two `useUpdateProfile` tests still expected `?? null` payload values after commit f30247c moved to `?? undefined` (functionally equivalent: `update_my_profile` declares every param `DEFAULT NULL`); the `caches data` test raced React Query's commit and lacked a `@pareto/db/storage` mock so `getPublicStorageUrl` blew up the profile mapper. `pnpm --filter @pareto/hooks test` is 49 of 49 green. Source comment in `use-profile.ts` updated so the rationale matches the code. The `keep-existing-semantics` assertion now pins the full clear-flag contract across all four nullable fields.

### Removed (2026-05-18, fork-readiness polish iter-8)

- **`.archive/CLAUDE.md.20260510-171556`.** Stale May 10 backup of `CLAUDE.md` sitting in tracked tree. Forks should ship a clean root; backups live in git history, not on disk.

### Security (2026-05-17, iter-7 security review follow-up)

- **ADR-0092 records FORCE RLS asymmetry decision for `legal_pages` and `user_activity`.** Security review (full `dev` vs `main` audit, 108 files) flagged both tables as missing `FORCE ROW LEVEL SECURITY` (sibling of the iter-5 `push_tokens` hardening). Re-analysis showed naive application would break the admin Legal editor (`upsert_legal_page` SECURITY DEFINER has no INSERT/UPDATE policies); per `rls-pragmatic.md` FORCE is not needed when only `authenticated`/`anon` query and the SECURITY DEFINER writer carries its own authorization. ADR-0092 documents the intentional asymmetry, fork-time triggers to revisit, and consolidates two related fork-readiness notes (avatars bucket PII fork warning, mobile avatar EF bypass DEBT-014).
- **`reportError` reporter is now overridable.** `packages/db/src/errors.ts` exports `reportError` + `setErrorReporter(fn)` so platform-specific impls (e.g. mobile observability wrapper) can replace the default console transport at app startup. `client.native.ts` SecureStore failure paths now route through it instead of bare `console.error`, so token-storage degradation reaches the platform crash reporter once mobile wires its reporter.

### Changed (2026-05-17, iter-7 config fork-readiness)

- **`supabase/config.toml` documents production session override.** Added commented `[remotes.production.auth.sessions]` block in the prod-override section with three profile recommendations (fintech 8h/30m, internal admin 12h/1h, consumer SaaS keeps 24h/8h baseline). Forks holding sensitive data have a one-line tightening path.
- **`supabase/config.toml` documents CAPTCHA enable triggers.** Inline criteria above the commented `[auth.captcha]` block: enable when >10k MAU, processing payments/PII, or observing credential stuffing in logs. Forks now know WHEN to enable instead of guessing.

### Fixed (2026-05-17, ADR-0090 post-merge review Group B)

- **Cross-platform compress-image (mobile parity restored).** `packages/storage/src/_internal/compress-image.ts` split into `.ts` (web, unchanged) + `.native.ts` (mobile stub). Metro auto-resolves the platform variant; web bundlers pick the `.ts`. `browser-image-compression` moved from `dependencies` to optional `peerDependencies` so mobile installs nothing extra. Closes the ADR-0090 cross-platform claim regression: Metro would previously crash with `document is undefined`. Tracked as DEBT-013 (replace native stub with `expo-image-manipulator` when mobile uploads images).
- **Upload retry restored in both adapters.** Pre-refactor `use-file-upload.ts` retried signed-URL uploads up to 3 times with `[1000, 3000]` ms backoff; the refactor silently dropped the loop. New `_internal/with-retry.ts` helper provides the wrapper; `defaultShouldRetryUpload` policy retries network errors + HTTP 5xx/408/429 and surfaces 4xx immediately (no auth-bug masking). Applied symmetrically to `file.ts` and `avatar.ts` per ADR-0080 two-adapters rule. 11 unit tests for the helper + 1 integration test per adapter (58 storage tests pass).

### Fixed (2026-05-17, ADR-0090 post-merge review Group A)

- **FileUpload indeterminate progress is now animated and announced.** Replaced static `<Progress />` (which rendered an empty bar with no `value` prop) with a custom `role="progressbar"` div + `@keyframes indeterminate` in `globals.css`. Adds `aria-valuetext="Uploading"` + `aria-busy="true"` so screen readers announce activity. `prefers-reduced-motion` block neutralizes the animation for opted-out users.
- **FileUpload error state announced to screen readers.** Added `role="alert" aria-live="assertive"` to the error branch in `file-upload.tsx`. Previously a user with focus elsewhere waiting for an upload to finish heard nothing on failure.
- **Edge Functions performance and hygiene.** `trackError` in all 3 storage EFs now fire-and-forget (was blocking error responses on a Postgres round-trip, ~20-50ms). `corsHeaders` omits `Access-Control-Allow-Origin` entirely on disallowed origins instead of reflecting an empty string.
- **Storage allowlists extracted to `_shared/storage-constants.ts`.** Entity-type, MIME, bucket, and MIME-extension sets were duplicated across `storage-create-upload-url` and `storage-confirm-file`. Single Deno source now; TS sister copy and SQL `is_valid_entity_type` remain in their respective layers.
- **Two-adapters drift cleanup.** `avatar.ts` no longer caches the Supabase client at module scope (`file.ts` did not); per-call `createClient()` aligns both adapters on the same client lifecycle (ADR-0080). `apps/web/lib/storage/constants.ts` no longer leaks the package-internal `UPSERT_CACHE_CONTROL` through its compatibility shim.
- **`useFileUpload` types and JSDoc clarified.** `progress` is now typed `0 | 100` with a doc comment explaining the binary nature (signed-URL upload exposes no byte-level events). `optsRef` init comment rewritten to clarify React 19 allows first-render ref writes.

### Security (2026-05-17, storage RPC hardening)

- **`entity_type` allowlist in `create_user_file` + `confirm_user_file`** (migration `20260517163827`). Both RPCs now raise ERRCODE 22023 (`invalid_parameter_value`) for any `entity_type` value outside the known set: `general`, `documents`, `invoices`, `receipts`, `avatars`, `attachments`. NULL remains valid in `create_user_file` (unlinked upload flow). Defense in depth: closes the case where an authenticated caller bypasses the Edge Function and passes arbitrary entity_type values directly to the RPC. ADR-0090 post-review-loop hardening.

### Changed (2026-05-17, storage post-review-loop polish, ADR-0090)

- **`EdgeFunctionEnvelope<T>` type** extracted to `packages/storage/src/_internal/types.ts`. Three inlined envelope casts in `file.ts` replaced with the shared generic. DRY at 3.
- **Dynamic upload timeout**: `uploadFile` now uses `Math.max(30_000, fileSizeBytes / 1_000)` (~1s per KB, 30s floor). Covers mobile slow connections for large files.
- **Conditional retry button** in `file-upload.tsx`: Retry is hidden for validation errors (wrong MIME, size limit) and shown only for network/server errors. `VALIDATION_ERROR_MESSAGES` exported from `@pareto/storage` makes the coupling explicit.
- **`file.test.ts` seam refactor**: mocks moved from internal `_internal/` modules to external seams (`@pareto/db` + `browser-image-compression`). Real magic bytes via `withArrayBuffer` helper. 45 tests pass.
- **Deno IDE diagnostics**: `supabase/functions/deno.json` added. Silences "Cannot find name 'Deno'" across all Edge Functions in IDE without touching source files.
- **Pre-existing `react-hooks/set-state-in-effect` warnings resolved**: 5 project-code files use inline `eslint-disable-next-line` with reason comments; 3 Tiptap vendor files use ESLint glob override to avoid merge-conflict risk on upgrades. Lint: 0 errors, 0 warnings.

### Changed (2026-05-17, storage shared core + Edge Functions, ADR-0090)

- **New `@pareto/storage` package**: cross-platform upload module (web + mobile). Two adapters (`uploadAvatar`, `uploadFile`/`linkFile`/`deleteFile`) share a private `_internal/` core (validate-image, compress-image, error-messages, timeout, constants). Both adapters inherit the seven hardening lessons from avatar upload by construction.
- **Three new Edge Functions** (`storage-create-upload-url`, `storage-confirm-file`, `storage-delete-file`): Deno endpoints with Bearer JWT auth via `supabase.auth.getUser()`, response envelope `{ data, error }`, and rate limit 20 req/min per user via `_shared/rate-limit.ts`. Pattern from `_examples/business-logic/index.ts`.
- **Three Server Actions deleted** (`createUploadUrl`, `confirmFileUpload`, `deleteFile` in `lib/storage/file-actions.ts`). Replaced by Edge Functions. ADR-0064 Decision 2 superseded; Decisions 1, 3, 4, 5 remain in force.
- **`apps/web/lib/storage/avatars.ts` and `constants.ts`** become re-export shims pointing at `@pareto/storage`. Zero changes at caller sites (`admin/avatar-uploader.tsx`, `components/file-upload.tsx`).
- **`useFileUpload` hook**: thinned to a React-state wrapper over `uploadFile`. Progress simplifies to 0 -> 100 (no granular byte progress; documented as known limitation).
- **Rate limit (NEW)**: storage endpoints reject 20+ uploads/min per user with HTTP 429 + `Retry-After`. **Per-operation keys** (`storage:create:{user.id}`, `storage:confirm:{user.id}`, `storage:delete:{user.id}`) prevent a flood on one operation from starving sibling operations. Previously unrate-limited; closes a DoS vector forks would have inherited open.
- **Upload URL ordering hardened**: `storage-create-upload-url` now calls `create_user_file` RPC first, then mints the signed URL. Eliminates orphan signed URLs when the RPC fails on auth or RLS.
- **Audit logs in confirm + delete are fire-and-forget**: the response no longer blocks on best-effort `log_event` RPC latency. Failures still surface via `logger.warn` for observability.
- **`avatar.ts` memoizes the Supabase client at module scope**: callers rendering many avatars (admin user list, comment threads) no longer rebuild the client per call.
- **`useFileUpload` hook stabilized**: `upload` callback identity is now stable (empty deps); inputs flow via a ref synced in `useEffect`. Consumers passing inline `accept` arrays no longer trigger re-wiring of the dropzone on every parent render.
- **Deprecated `getClientSignedUrl` removed** (no production callers; deprecated alias of `getPublicAvatarUrl`).
### Security (2026-05-17, iter-6 Wave 2)

- **`get_push_tokens_for_users` RPC hardened** (`20260518004403_harden_get_push_tokens_for_users.sql`). Function was `SECURITY DEFINER` with no role gate and granted EXECUTE to `anon` AND `authenticated`. Any caller could fetch (token, platform, user_id) by supplying UUIDs, enabling push-token enumeration and downstream push-spam via the Expo public send endpoint. Fix mirrors sibling `delete_stale_push_tokens`: adds `current_setting('role', true)` gate, REVOKEs anon + authenticated, keeps `service_role` only. Grants verified post-reset.
- **5 prior P2/P3 findings closed naturally** (re-audited in Wave 2): `privacy:vercel_url_https_assumption`, `authz:logout_route:no_auth_check`, `audit:logout_route:no_audit_event`, `config:supabase_local_auth_dev_defaults`. Findings ledger archived from repo root to `docs/security/findings.md` (root visibility signaled AI slop to forks).

### Fixed (2026-05-17, iter-6 Wave 3)

- **`useRealtimeNotifications` post-token-refresh subscription loss.** The `postgres_changes` channel was set up on first mount and never re-subscribed on `TOKEN_REFRESHED` (Supabase rotates JWT every ~1h). The badge silently stopped delivering events for the rest of the session. Now subscribes to `onAuthStateChange`: re-creates channel on `TOKEN_REFRESHED`, tears down on `SIGNED_OUT`. Mirrors `useRealtimeChannel` and `useRealtimeProfile`.
- **`usePublicAppSettings` Realtime skip authorization comment.** Public/unauthenticated routes cannot establish authenticated channels; `STABLE` cache tier (5 min) bounds drift. Added inline `// realtime: skipped` comment per `realtime-by-default` rule.
- **`auth/confirm/route.ts` dead code.** Final `redirect("/error?reason=invalid-params")` was unreachable (every prior branch throws via `redirect()`). Inverted early-return guard.

### Changed (2026-05-17, iter-6 Wave 1: fork-readiness)

- **`docs/index.yml` filtered at fork time** (`scripts/create-project.sh`). Forks inherited a broken Master Map: index.yml referenced 13 Pareto-internal ADRs + 6 QA baseline images that `.templateignore` excluded from rsync. Script now runs a Python post-rsync step that drops `- path:` blocks whose paths match `.templateignore` rules. Smoke verified: 19 entries removed cleanly.
- **`security-findings.md` archived** to `docs/security/findings.md`; `docs/security/` added to `.templateignore`. Per the new `polish-template` step 6.
- **`.templateignore` defensive additions:** `.archive`, `trees`, `plan-status.yml` (all `.gitignore`d but lacked layered defense).
- **`CLAUDE.md.template` enriched with parity-shipped rules.** Was 3.5 KB vs project CLAUDE.md 10.5 KB. Added commands (`dev:mobile`, `dev:all`, `sync-env:mobile`, `test:*`, `supabase:gen:types`), expanded Security Rules CRITICAL block (RLS parity, redirect validation, webhook signature), added Realtime by Default + Logging Strategy sections.
- **`README.md` accuracy:** test count 399 -> 528+, RPC count 30 -> 31+, marketing routes claim corrected (single-page landing, not 5 inner routes), Admin Portal "planned" -> "shipped".
- **`CONTEXT.md`:** removed Onboarding glossary entry (feature dropped in migration `20260507154906`).
- **`docs/fork-guide.md`:** `pnpm supabase:reset` (was raw CLI); added `pnpm sync-env:mobile` step + `[remotes.production]` uncomment reminder.
- **`docs/fork-checklist-brand.md`:** `PartoLogo` typo -> `ParetoLogo`.

### Changed (2026-05-17, iter-6 Phase A: skill ecosystem)

- **`~/.claude/skills/polish-template/SKILL.md` step 6 added: archive in-root debt files.** Before Phase A audit, glob root for `*-findings.md`, `*-audit.md`, `*-review.md`, `security-*.md` and archive to `docs/<topic>/` with `.templateignore` update + commit BEFORE reviewers run. Race-safe.
- **`~/.claude/skills/full-review-loop/SKILL.md` ancestry + clean-tree gate prepended.** Verifies `git status --porcelain` empty and `git merge-base --is-ancestor <base> HEAD` before dispatching. Iter-3 PR #10 burned ~1h on stale branch; 30s gate prevents the class of waste.

### Security (2026-05-17, iter-5 security hardening migration)

- **`push_tokens` FORCE ROW LEVEL SECURITY** (`20260517163000_security_hardening_iter_5.sql`). `push_tokens` was the only user-data table without FORCE RLS applied. Now consistent with all other data tables. Closing the last gap in the template FORCE RLS coverage.
- **8 FKs to `auth.users` changed from ON DELETE CASCADE / RESTRICT to ON DELETE SET NULL.** Affected columns: `analytics_events.user_id`, `audit_logs.user_id`, `notifications.created_by`, `notifications.updated_by`, `user_consents.created_by`, `user_files.created_by`, `user_files.deleted_by`, `user_files.updated_by`. SET NULL preserves the log/audit records when a user is deleted; CASCADE was silently deleting compliance-grade data.
- **Auth email confirmations enabled** (`supabase/config.toml`): `[auth.email] enable_confirmations = true` (was false) and `max_frequency = "60s"` (was "1s"). Prevents email enumeration and OTP flooding. Prod-safe defaults for forks.
- **Session security defaults configured** (`supabase/config.toml`): `[auth.sessions] timebox = "24h"`, `inactivity_timeout = "8h"`. Limits session lifetime and enforces re-auth after 8 hours of inactivity. Template ships with sensible security defaults instead of Supabase's unlimited defaults.

### Added (2026-05-17, iter-5 code quality)

- **`NotFoundView` shared component** (`apps/web/components/not-found-view.tsx`). Deduplicates the two `not-found.tsx` implementations (public `/` and authenticated `(app)/`). Both not-found pages now import from this single component, eliminating copy-paste drift risk.
- **`dev-principles.md` standard** (`agent-os/standards/global/dev-principles.md`). Sister of `software-fundamentals.md`; codifies the KISS/YAGNI/DRY axis with explicit priority ordering (KISS > YAGNI > DRY), the measurable-cost anti-spam rule for reviewers, composition-over-inheritance, guard clauses, naming conventions, and the backend layer hierarchy. Referenced in CLAUDE.md Code quality section.

### Removed (2026-05-17, iter-5 dead code)

- **`apps/web/lib/schemas/legal-page.ts` deleted.** Dead code with 0 imports. The legal page schema was superseded by the hook-layer validation. No consumers; no replacement needed.

### Changed (2026-05-17, iter-5 utility improvements)

- **`formatCurrency` and `formatPrice`** now accept optional `locale` and `currency` parameters (defaults: `en-US` / `USD` unchanged). Forks targeting non-US markets can pass locale/currency without forking the utility.
- **`sanitizeSearchQuery` JSDoc corrected.** Previous docstring said "strips" special characters; the function escapes them for SQL LIKE patterns. Clarified to avoid misuse.
- **`proxy.ts` matcher comment trimmed.** Removed stale inline comments that referenced removed routes.

### Security (2026-05-17, handleError allowlist hardening)

- **`handleError` (`packages/db/src/errors.ts`) now allowlists user-facing messages.** Previous logic returned any `err.message` for plain `Error` instances on the trust convention "hooks throw via `toAppError` / `toAuthError`." `/full-review-loop` (Phase 3) flagged this as a structural info-disclosure vector: a future hook bypassing the mapping helpers would leak raw PostgrestError messages (column names, query hints, stack traces) to UI toasts. New behavior: `USER_FACING_MESSAGES` set derived from `ERROR_MESSAGES` + `AUTH_ERROR_MESSAGES` + `FALLBACK_MESSAGE`; any `Error.message` outside the set falls back to `FALLBACK_MESSAGE` with `reportError` telemetry. Current call sites unchanged (all pass through mapping helpers); defense-in-depth against template regressions. Companion comments added to `supabase/config.toml` `email_sent = 2` (SMTP cap warning) and `apps/web/components/account/profile-form.tsx` (toast vs. setSubmitError rationale).

### Roadmap (2026-05-17, PKO security trifecta closed)

- **PKO-216 + PKO-217 + PKO-218 all closed.** `docs/product/roadmap-ideas.md` Security hardening row moved from `backlog` to `shipped` (100% coverage). Linear tickets transitioned to Done in workspace PKO with resolution comments. Iter-3 polish pass verified the work landed.

### Docs (2026-05-17, stale tech-debt cleanup)

- **PKO-216 closed in scope: user_files already RPC-first.** Verification during the iter-3 polish pass confirmed `apps/web/lib/storage/file-actions.ts` mutates `user_files` exclusively through `create_user_file`, `confirm_user_file`, and `soft_delete_user_file` (migration `20260502030938_user_files_rpcs.sql`). No `supabase.from('user_files')` calls remain; the only `.from()` references in the storage layer are Supabase Storage API (`supabase.storage.from(bucket)`), which targets S3 buckets, not the `user_files` table, and therefore does not bypass RLS. Technical inventory already reflects the three RPCs. Removed the matching tech-debt item from `docs/product/app-snapshot.md`; Linear ticket close deferred to session-end batch.

### Security (2026-05-17, auth brute-force baseline)

- **Supabase Auth rate limits tightened** (`supabase/config.toml`, `[auth.rate_limit]`). `sign_in_sign_ups` and `token_verifications` lowered from the Supabase defaults of 30 / 5 min per IP to 10 / 5 min per IP (120/h). Legitimate users rarely need more than 2-3 attempts; 10 leaves room for typos while making credential stuffing and OTP grinding visibly slower. `token_refresh` left at 150 (not a brute-force vector; SDK chatter). Inline comments document the rationale so forks understand what they are loosening if they raise the values. Resolves the "Application-level rate limiting missing on auth endpoints" tech-debt item (PKO-217); no application middleware or CAPTCHA dependency required.

### Fixed (2026-05-17, account form error humanization)

- **`ProfileForm` raw SDK errors humanized** (`apps/web/components/account/profile-form.tsx`). Both the avatar update toast and the profile-save inline alert previously discarded the mapped error message from `useUpdateProfile` and rendered a hardcoded "Failed to update profile. Please try again." string. They now surface the message produced by the new `handleError()` mapper, so RLS denials, validation errors, and rate limits read like the auth form messages instead of a generic fallback. `EmailChangeForm` and `PasswordForm` (account dialogs) already routed through `handleAuthError`; this closes the parity gap flagged by the App Health tech-debt item.
- **`handleError(err)` exported from `@pareto/db/errors`**. Unified mapper that covers `AuthError` (delegates to `toAuthError`), already-mapped `Error` instances (uses `err.message`, trusting hooks to throw via `toAppError`), and unknown values (`reportError` + `FALLBACK_MESSAGE`). Sibling to `handleAuthError`; use it in mutation catch blocks where both auth and PostgREST errors can surface.

### Added (2026-05-16, Mobile Parity Week Phases 4-6)

- **Mobile legal pages (Phase 4):** `apps/mobile/src/app/(app)/legal/[slug].tsx` — dynamic route rendering DB-driven legal content (terms, privacy) via `useLegalPages` canonical hook. `htmlparser2` + `domhandler` parse the server HTML into a React Native `ScrollView` tree (no WebView). Deep-link accessible from account screen. P1 tests (7): loading, error, content render, empty/unpublished fallback.
- **Mobile admin dashboard (Phase 5):** `apps/mobile/src/app/(app)/admin/dashboard.tsx` — welcome placeholder mirroring web `/admin/dashboard`. Role gate enforced by `admin/_layout.tsx` (`useProfile` + redirect for non-admin/error). Stack.Screen registered for `dashboard` and `audit-logs`. Account screen updated with admin section links (Dashboard, Audit logs).
- **Mobile admin audit logs (Phase 6, realtime):** `apps/mobile/src/app/(app)/admin/audit-logs.tsx` — cursor-paginated audit log viewer with Previous/Next navigation, parity with web `AdminAuditLogTable`. Consumes canonical `useAdminAuditLogs` from `@pareto/hooks` which subscribes to the `admin-audit-logs-updates` broadcast channel (`event: audit_log_created`, `staleTime: REALTIME`). Actor label fallback: full name → email → "System". P1 tests (8): loading, error, empty, list render, actor fallback, cursor advance/return, disabled states, canonical hook consumption (entity-hook-ssot contract).
- **Mobile Parity Week — cumulative:** 14 suites / 78 tests (up from 12/69 pre-week). 8 PRs merged (#6-#13). Screens ported: auth flows, auth error, sign-up success, legal pages, admin dashboard, admin audit logs. All hooks consumed from `packages/hooks/` (entity-hook-ssot). Realtime applied to every mutable-data screen (audit logs) per `realtime-by-default` rule.
### Security (2026-05-16, realtime broadcast ACL hardening)

- **`realtime.messages` RLS policy: `realtime_broadcast_private`** (migration `20260515225949`). Requires `private = true` on every message sent via `realtime.send()`. Prevents unauthenticated or cross-tenant listeners from subscribing to arbitrary broadcast channels. All 4 broadcast trigger functions (`broadcast_profile_change`, `broadcast_admin_users_change`, `broadcast_audit_log_insert`, `broadcast_legal_pages_change`) already passed `private: true`; this policy enforces it as a transport-level constraint.
- **`realtime.messages` RLS policy: `realtime_admin_topics_service_role_only`** (migration `20260516195038`). Any topic matching the `admin-%` pattern (`admin-users-updates`, `admin-audit-logs-updates`) may only be published by `service_role`. Closes the vector where an authenticated non-admin caller could publish fake `user_updated` or `audit_log_created` events to admin channels, triggering cache invalidation or UI glitches in other admin sessions. Standard: `agent-os/standards/supabase/realtime-broadcast-hardening.md`.
- **`protect_profile_fields` trigger bypass narrowed** (migration `20260516195038`). The GUC bypass condition now validates that `current_setting('app.bypass_trigger', true)` equals exactly `'true'` (not merely non-null). Defense-in-depth against misconfigured callers setting the GUC to a truthy-but-wrong value.
- **Dependency pinning resolved (PKO-218)**. Core dependencies updated to semver ranges. Floating versions in `package.json` eliminated for the template's primary dependencies. PKO-218 closed.

### Fixed (2026-05-16, realtime channel `private` flag)

- **`use-realtime-channel` hook** (`packages/hooks/src/use-realtime-channel.ts`) updated to pass `private: true` when subscribing to channels. Aligns the client-side subscription with the new `realtime_broadcast_private` RLS policy. Without this flag, channels that enforce `private = true` on send would reject subscriptions from anonymous clients at the policy level, causing silent subscription failures.

### Changed (2026-05-16, security hardening)

- **Broadcast trigger functions** (`broadcast_profile_change`, `broadcast_admin_users_change`, `broadcast_audit_log_insert`, `broadcast_legal_pages_change`) documented with explicit `private: true` channel references and ACL migration pointers in `docs/architecture/technical-inventory/triggers.md`.
- **Admin RPCs** (`deactivate_user`, `reactivate_user`, `update_user_app_role`) documentation updated to explicitly reference `app.bypass_trigger = 'true'` (custom GUC, ADR-0034) rather than the generic "bypass_trigger GUC" shorthand.

### Fixed (2026-05-12, admin avatar upload flow)

- **Avatar upload stuck on "Uploading..."**: The Radix Dialog web worker blocked the upload progress event, causing the UI to hang indefinitely. Resolved by using a direct upload path that does not depend on the Dialog's execution context. Root causes also included a missing `avatars` Storage bucket and raw storage paths being passed directly as `<img src>` (no public URL composition).
- **Signed URLs replaced with public URLs for avatars**: The `avatars` bucket is now public (was private with signed URLs). Signed URLs expired after 300 seconds, causing avatars to break on page re-visit. Public bucket URLs are permanent and composable in hook mappers without a client round-trip. ADR-0087.
- **`getPublicStorageUrl` helper added** to `packages/db/src/storage.ts` (exported as `@pareto/db/storage`): composes a permanent public URL from a bucket name + storage path using only the Supabase project URL. No async call required. Used by `useAdminUsers`, `useProfile`, and `useAdminAuditLogs` mappers to compose avatar URLs at the data layer instead of the UI layer.
- **ADR-0087 and `agent-os/standards/supabase/storage-url-composition.md`** added: documents when to use public vs. signed URLs and the mapper-level URL composition pattern.

### Fixed (2026-05-12, admin confirm dialog UX)

- **Edit user -- email confirm dialog:** Stacked overlay anti-pattern removed. Parent "Edit user" dialog now hides (stays mounted, form state preserved) while the email-change confirm is open; only one overlay visible at a time. On Cancel the form reappears with the user's in-progress changes intact.
- **Edit user -- "Skip email change" false success:** Clicking Skip previously called `executeSubmit({ includeEmail: false })` which fired `toast.success("Changes saved.")` even when no mutations ran (e.g., only email was changed). Replaced with a pure Cancel: no mutations, no toast.
- **Edit user -- button labels:** "Skip email change" → "Cancel", "Yes, change email" → "Change email". Matches the imperative-verb convention used by all other admin confirm dialogs.
- **All admin confirm dialogs -- emphasis typography:** Variable values (email addresses) inside `AlertDialogDescription` now use `<span className="text-foreground font-medium">` instead of bare `<strong>` (which inherited `muted-foreground` and rendered as bold-gray) or `text-foreground` alone. Pattern codified in `agent-os/standards/frontend/modal-sheet-drawer-patterns.md`.
- **Deactivate/Reactivate confirm -- button label:** Action button changed from "Confirm" to "Deactivate" / "Reactivate". Consistent with imperative-verb standard.

### Added (2026-05-11, user activity tracking)

Three-layer tracking system for presence and login visibility in the admin portal. Full design + rationale: `docs/features/admin/user-activity-tracking.md`.

- **`user_activity` table** (one row per user: `user_id` PK + `last_active_at`). `fillfactor 80` + no secondary index for HOT (Heap-Only Tuple) updates: every UPDATE happens in-place without rewriting any index. Isolates write amplification away from `profiles` (which has heavy GIN/btree indexes for search). Migration `20260511035408_user_activity_tracking.sql`.
- **`touch_user_activity()` RPC** (SECURITY DEFINER). Throttled writer: ON CONFLICT WHERE clause skips the UPDATE if the row was written less than 1 minute ago. No-op for unauthenticated callers. Achieves ~99% write reduction vs an un-throttled per-request UPDATE.
- **`apps/web/lib/supabase/proxy.ts`** now calls `touch_user_activity` fire-and-forget after every authenticated, non-public, non-API request (server-side; captures route navigations and Server Actions).
- **`ActivityHeartbeat` component** (`apps/web/components/activity-heartbeat.tsx`) mounted under `(app)` layout. Pings `touch_user_activity` every 60 seconds while `document.visibilityState === "visible"`. Captures presence that the proxy middleware misses: React Query refetches that hit Supabase directly, modal interactions, time spent reading a single page.
- **`get_admin_users` RPC** now returns `last_sign_in_at` (LEFT JOIN `auth.users`, native Supabase auth column) and `last_active_at` (LEFT JOIN `user_activity`) per row. Sort whitelist unchanged: those two columns are intentionally not sortable (any btree on them would invalidate the HOT-update guarantee).
- **Admin users table** shows Last active and Last login columns with relative time (`5m ago` / `2h ago`) + tooltip with exact local timestamp. Activity within the last 2 minutes renders a green dot indicator (`bg-success` 8px circle) next to the relative time. Last login never shows the dot (login is a discrete event, not a presence signal).

### Added (2026-05-10, admin edit user + reset password)

- **Edit user dialog** (`components/admin/edit-user-dialog.tsx`): admin can edit profile fields (first name, last name), role (admin/standard), and email for any user from `/admin/users`. DRY `AvatarUploader` component shared between account page and admin dialog. Mutations: `changeUserEmailAction` + `update_user_app_role` RPC + `admin_update_user_profile` RPC.
- **Admin reset password** (`components/admin/reset-password-dialog.tsx`): dual-CTA dialog — "Send reset email" (dispatches email via Server Action) or "Get reset link" (admin copies one-time link). Both paths enforce admin-on-admin guard (`assertCanModifyUser`). Recovery link shown in read-only input with copy + check icon.
- **P0 test: `adoptHashSession`** (`tests/unit/auth/update-password-form.test.tsx`, 7 tests): covers happy path, wrong type, missing tokens, `setSession` error, no-hash, SSR guard. Closes P0 auth-flow coverage gap identified by `/test-audit diff`.

### Fixed (2026-05-10, admin password reset security + UX)

- **`sendPasswordResetEmailAction` Server Action** added to `lib/admin/server-actions.ts`. Moves the "send reset email" path from client-side `resetPasswordForEmail` + client-side `logAdminAction` to a Server Action that: (1) enforces `assertCanModifyUser` admin-on-admin guard, (2) writes the audit row server-side with the server-resolved `entity_id` (closes audit-log-forgery vector via DevTools). Consumed by refactored `useResetUserPassword` hook.
- **`UpdatePasswordForm` hash-adoption effect**: admin-generated OTP recovery links carry `#access_token + #refresh_token + #type=recovery` in the URL hash. `@supabase/ssr` ignores hash fragments (hardcoded `flowType: "pkce"`). A `useEffect` now parses the hash on mount, calls `supabase.auth.setSession`, and cleans the hash via `history.replaceState`. Without this, admin-initiated recovery links landed on `/update-password` with no session and returned `AuthApiError: Auth session missing`.
- **Radix Tooltip on disabled "Reset password" action** in admin users table. Replaced native HTML `title` attribute (1.5s browser delay, unstyled) with a Radix `Tooltip` wrapped in a focusable `<span>` (bypasses `pointer-events: none` on disabled `DropdownMenuItem`). Tooltip "Cannot reset another admin's password" now renders in ~150ms with project design system styling.

### Changed (2026-05-10, SiteHeader DRY + account standalone layout)

- **`SiteHeader` consolidated to single component with `hasSidebar` + `compact` props** (ADR-0086). One source of truth across portal/admin/account/marketing-auth layouts: `hasSidebar=true` renders trigger + breadcrumbs + compact NavUser (when sidebar collapsed or mobile); `hasSidebar=false` renders ParetoLogo + appName link + compact NavUser always. New layouts must consume this component, not fork a third variant.
- **`/account` moved to dedicated `(account)/` route group** without `SidebarProvider`. URLs unchanged (`/account`, legacy `/portal/account` and `/admin/account` still redirect). Layout uses `h-svh` wrapper for scroll containment since there is no `SidebarProvider` to provide height bounds. Future settings-style sub-flows (billing, security, organization) should follow this pattern.
- **`NavUserMenu` adds `compact` mode** (avatar + chevron only, no name/email). Used universally in headers across viewports; full-width `NavUserMobile` only in non-compact placements (currently only the desktop sidebar footer).
- **`ParetoLogo` replaces `CommandIcon` in `AppSidebar`.** Brand mark now consistent across marketing, sidebar, and standalone header. `CommandIcon` was shadcn demo scaffolding, not a design recommendation.
- **`Navbar2` gains `mobileTopBarSlot` prop.** Optional `React.ReactNode` injected into the mobile top bar alongside the hamburger. Sheet/hamburger renders only when `menu.length > 0` (hidden on auth-only pages). Marketing and legal layouts pass `AuthButtonCompact` in Suspense as the slot value.
- **`AuthButtonCompact` added to `components/auth/auth-button.tsx`.** Handles both states: unauthenticated (Login + Sign up inline buttons) and authenticated (compact `NavUserMenu` with avatar + chevron). Uses `getAuthSession()` extracted with `React.cache()` so the session fetch is deduplicated per request when both `AuthButton` and `AuthButtonCompact` render in the same tree. `AuthButton` itself now renders desktop `NavUserMenu` only; mobile menu responsibility moved to `AuthButtonCompact`.

### Fixed (2026-05-10, auth split layout token)

- **`auth-split-layout.tsx` left panel background changed from `bg-foreground` to `bg-muted`.** `bg-foreground` rendered black in light mode and white in dark mode, colliding with text. `bg-muted` is the correct semantic token for a muted surface panel.

### Fixed (2026-05-10, mobile avatar visibility)

- **Avatar now renders in `SiteHeader` on mobile regardless of sidebar state.** Previous condition (`state === "collapsed" && !isMobile`) blocked the avatar because the mobile sidebar is `offcanvas` Sheet, so `isMobile=true` was always set. New condition: `isMobile || state === "collapsed"`. Users on mobile can now reach the user menu without opening the sidebar Sheet. Accepted edge case: when the mobile Sheet is open, the avatar appears in both the header and the sidebar footer.

### Added (2026-05-10, theme persistence)

- **`profiles.theme_preference` column** (`text NOT NULL DEFAULT 'light' CHECK IN (light, dark, system)`). Stores the user's UI theme choice as the server-of-record so it survives logout, follows the user across devices, and hydrates correctly on first login from a new browser. Migration `20260510193122_add_theme_preference_to_profiles.sql`.
- **`get_my_profile()` returns `theme_preference`** and **`update_my_profile(...)` accepts `p_theme_preference`** (validates value IN `light | dark | system`, defense-in-depth REVOKE from PUBLIC/anon re-applied per ADR-0072). Migration `20260510193143_extend_profile_rpcs_theme.sql`.
- **`ThemeSync` component** (`apps/web/components/theme-sync.tsx`): mounted under `(app)` layout; reads `useProfile()` once per mount and calls `setTheme(profile.themePreference)` to override the localStorage value `next-themes` loaded. Anon users keep the default + localStorage path unchanged.
- **`AppearanceSettings` persists on change**: `onValueChange` now calls `updateProfile.mutate({ themePreference })`. Theme is applied client-side first (`setTheme`) so the UI never waits on the round-trip. Confirmation via `sonner`: `toast.success("Theme updated")` on persist; `toast.error("Couldn't save theme preference")` with a description on failure (cross-device sync won't apply, local theme still active). Errors are also logged via `logError` for observability.
- **`useUpdateProfile` accepts `themePreference`** in `packages/hooks/src/use-profile.ts`. `Profile` DTO now exposes `themePreference: ThemePreference`. New `ThemePreference` union type in `@pareto/types/auth`.

### Changed (2026-05-10, default theme)

- **Root `<ThemeProvider>` `defaultTheme` changed from `system` to `light`.** New users (anon + first login) now arrive in light mode by default. `system` remains a user-selectable option in `/portal/account?tab=appearance`. Rationale: the template targets apps where a deliberate light entry point reads more product-y than respecting OS dark mode (which surprises users on auto-switch).

### Added (2026-05-09)

- **Admin General Settings tab** (`/admin/settings?tab=general`): `app_name` CRUD via `upsert_app_setting` RPC. Value propagates to root `<title>`, sidebar header (`AppSidebar`), and marketing navbar/footer (`Navbar2`, `Footer7`) via the cached `getPublicAppSettings()` server fetch. `AppSettingsRealtimeListener` (new side-effect component in `components/realtime/`) subscribes to the `app-settings-updates` broadcast channel in the root layout and calls `router.refresh()` so all server-rendered consumers update live across open tabs. Previously, the General tab had been removed per ADR-0083; this re-adds it with a focused, real scope.
- **`border-divider` semantic token**: added to `packages/config/tailwind/tokens.ts`, `apps/web/app/globals.css`, `apps/mobile/src/global.css`, and `apps/mobile/tailwind.config.ts`. Light: `oklch(0.91 0.003 48.717)`, dark: `oklch(1 0 0 / 15%)`. Use as the Tailwind utility `border-border-divider` (the `border-` prefix is Tailwind's, the `border-divider` suffix is the token) for separator lines inside cards (tab bars, settings sections) that need less contrast than the default `border` token.
- **Marketing surface reduced to single landing page**: removed `/features`, `/pricing`, `/docs`, `/changelog`, `/support` routes and their 13 shadcnblocks components (changelog5, faq1/10, feature108/158/250, help1/4, hero7, marketing-placeholder, pricing28, social-icon, support-form). Landing page (`/`) now renders `HeroMain` + `FeatureShowcase` + `CtaSection` (hero10, feature190, cta11). `site-config.ts` simplified; `MARKETING_SUPPORT_CHANNELS` removed.
- **ADR-0085**: records consent storage decision (append-only `user_consents` audit table vs. boolean on `profiles`). Confirms GDPR Article 7 compliance rationale and SOC 2 readiness.

### Changed (2026-05-09, terms acceptance ON by default)

- **Terms of Service + Privacy Policy acceptance checkbox now ON by default in the template.** `apps/web/.env.example` ships with `NEXT_PUBLIC_TERMS_VERSION=1.0` and `NEXT_PUBLIC_PRIVACY_VERSION=1.0` uncommented (previously commented out, leaving fresh forks with a signup flow that bypassed consent). The full consent system (append-only `user_consents` audit table, `record_consent` RPC, `check_user_consent` RPC, `legal_pages` seed with placeholders, signup checkbox + clickable links to `/legal/terms` and `/legal/privacy`, server action wired to `onAuthStateChange("SIGNED_IN")`) was already implemented; this change activates it. ADR-0085 records the choice of audit-table storage over a boolean column on `profiles` (GDPR Article 7, SOC 2 readiness, asymmetric reversibility). Forks that explicitly want a consent-free signup must comment the two env vars back out.

### Changed (2026-05-09, security-alerts toggle removed)

- **`Security alerts` toggle removed from `/admin/settings` Notifications tab.** Password-reset and email-change confirmation are mandatory security-alert flows: gating them would let an admin lock users out (forgotten password) or hide credential changes from the legitimate account owner. Both now emit unconditionally. The `email_security_alert_enabled` flag is removed from the migration seed, RPC whitelist (`update_notification_flag` `v_allowed_keys`), `NOTIFICATION_FLAG_KEYS`, the `NotificationFlags` interface, and `TEMPLATE_FLAG_MAP` in the `send-email` edge function. Notifications tab now ships exactly one functional toggle (`Welcome email`). ADR-0083 updated.

### Fixed (2026-05-09, post-review-loop)

- **`ChangePasswordDialog` and `ChangeEmailDialog` now use plain `Dialog` (centered modal) instead of `ResponsiveDialog`.** `ResponsiveDialog` switches to a bottom-sheet `Drawer` when viewport drops below 768px; with DevTools open on a typical laptop, this threshold is easily crossed and account security forms rendered as bottom sheets on desktop. Account security forms are always behind auth and accessed on desktop-like surfaces, so a centered Dialog is the correct primitive. `ResponsiveDialog` stays reserved for marketing-facing overlays (e.g. `AuthModal`) where mobile is the expected audience. Padding `px-4 sm:px-0` removed from the form wrappers (it was a Drawer-vs-Dialog compensation, no longer needed inside `DialogContent`'s own `p-6`).

### Changed (2026-05-08, /portal/account simplification)

- **`SessionsList` and `DangerZone` removed from `/portal/account`.** Both were placeholder UIs without a complete backing flow. Session revocation is now implicit (covered by `ChangePasswordDialog`'s `signOut({ scope: "others" })` after re-auth). Account deactivation kept its `deactivate_my_account()` RPC dropped via migration `20260508130000_drop_deactivate_my_account.sql`; restoration is a fork-time decision once GDPR/cascade rules are defined per project. Component files deleted: `apps/web/components/account/sessions-list.tsx`, `danger-zone.tsx`.
- **Notifications tab replaced with Appearance tab in `/portal/account`.** New `AppearanceSettings` component houses theme switching (light/dark/system). User-level notification preferences are out of scope until a per-user `notification_preferences` table is designed; admin-level email gating already exists via `app_settings`. `NotificationsTab` component deleted (`apps/web/components/account/notifications-tab.tsx`); `ACCOUNT_TABS` reduced to `["profile", "security", "appearance"]`; the query param `?tab=notifications` falls back to default `profile` via `parseAsStringLiteral` validation.
- **`sessions_revoked` `AuthEventType` removed** (`apps/web/lib/auth/server-actions.ts`) and **`SESSION_REVOKED` audit action removed** (`apps/web/lib/audit/types.ts`). No remaining emitters after `SessionsList` deletion.
- **Test blocks for removed code:** `deactivate_my_account RPC contract` (`apps/web/tests/unit/admin/admin-rpcs.test.ts`), the `SESSION_REVOKED` expectation (`apps/web/tests/unit/audit/audit-constants.test.ts`), and `deactivate_my_account` from the SECURITY DEFINER allow-list (`apps/web/tests/unit/security/security-definer-grants.test.ts`).

### Fixed (2026-05-08, mobile drawer UX polish)

- **Mobile user drawer redesign.** Collapsible profile section (`NavUserMobile`), Admin Portal link inside the user accordion, removed underlines from profile links, sticky footer for destructive actions, standard downward expansion (matches platform conventions).

### Changed (2026-05-08, ADR-0083 admin settings cleanup)

- **`/admin/settings` reduced from 5 tabs to 2 (Notifications, Legal).** Brand form (app name, primary color, font, border radius, logo), Auth & Security tab, Roles & Permissions tab, and Reset data Danger zone all removed as orphaned UI (persisted nothing or never wired). Brand identity is now fork-time per `docs/fork-checklist-brand.md`. ADR-0083.
- **Notifications tab now real.** Two functional toggles backed by `app_settings`: `email_welcome_enabled` (gates welcome template) and `email_security_alert_enabled` (gates password-reset and email-change templates). Edge function `send-email` reads flags via service-role-only `get_notification_flag` RPC and skips with `email_logs.status='skipped'` when disabled. Optimistic UI + Realtime sync between admin sessions.
- **Migration `20260508120000_admin_settings_cleanup.sql`:** drops `organizations.brand_settings` column, `update_brand_settings` and `get_my_brand_settings` RPCs; adds `get_notification_flags`, `update_notification_flag`, `get_notification_flag` RPCs.
- **Deleted files:** `brand-settings-form.tsx`, `brand-settings-fields.tsx`, `use-token-preview.ts`, `lib/actions/brand-settings.ts`, `types/brand-settings.ts`, `tests/unit/actions/brand-settings.test.ts`. Seed updated to remove `brand_settings` from `organizations` insert.

### Added (2026-05-08)

- **`docs/fork-checklist-brand.md`:** SSoT table of every place a forker replaces brand identity tokens (app name, primary color, font, border radius, logo). Designed as input for a future clone-time skill that uses `AskUserQuestion` to substitute.
- **Server action `lib/actions/notification-flags.ts`** + **hook `lib/hooks/use-notification-flags.ts`** (`useNotificationFlags`, `useToggleNotificationFlag`).

### Fixed

- **`/admin/account` keeps admin URL context:** removed server redirect to `/portal/account`; admin and portal routes render the same account UI via `AccountSettingsView`. Nav Account `href` remains pathname-aware (`isOnAdmin`). Docs: ADR-0067 amendment, app-snapshot, inventory.

### Added (feat/adr-0082-audit-deferral, 2026-05-07/08)

- **Account security: password and email change moved to modal dialogs with current-password re-authentication.** `ChangePasswordDialog` and `ChangeEmailDialog` replace the old inline `PasswordForm` / `EmailChangeForm`. Both dialogs require re-auth via `signInWithPassword` before the change is applied (OWASP defense-in-depth). Password change also revokes all other active sessions. Old inline form components removed.

- **`logAudit` on `update_brand_settings` server action (`ac6a32e`):** brand setting mutations now write to `audit_logs` (fire-and-forget, matching the `logAdminAction` pattern). Completes the admin-action audit trio: brand settings + legal pages + admin user mutations all audited.
- **`logAudit` on `upsert_app_setting` and `upsert_legal_page` (`55efe13`):** partial restoration of admin-mutation audit coverage per ADR-0082 scope narrowing.
- **Mutation Routing decision matrix in `agent-os/standards/global/backend-layer-selection.md`:** documents when to choose RPC vs Edge Function vs Route Handler vs Server Action, with the mobile-parity caveat.

### Fixed (feat/adr-0082-audit-deferral, 2026-05-07/08)

- **P1 `logAdminAction` injection vector closed (`85e2d68`):** `logAdminAction` server action now gates on `requireAdminAction()` + validates the `action` field against the `AUDIT_ACTIONS` whitelist via Zod, preventing an authenticated non-admin from poisoning the audit log with arbitrary action strings.
- **P2 `logAuthEvent` Zod runtime validation (`85e2d68`):** auth event logging now validates the event shape at runtime, not just at compile time.
- **P2 email two-adapters drift (ADR-0080, `ae5d964`):** Deno shim in `supabase/functions/_shared/` brought to parity with the Node `lib/email/` adapter. Both adapters now share identical caller-facing semantics per the two-adapters policy.
- **P3 anon grants on profile RPCs (`85e2d68`, migration `20260508003322`):** `REVOKE EXECUTE` on `get_my_profile()` and `update_my_profile(...)` from `PUBLIC` and `anon`. Defense-in-depth: both functions already rejected anon callers at runtime via `auth.uid() IS NULL` guard (ERRCODE 28000); the GRANT layer now enforces the same at the DB level, per ADR-0072. Total privileged RPCs with anon grants revoked: 16 (was 14).

### Refactor (feat/adr-0082-audit-deferral, 2026-05-07/08)

- **Ghost `useUpsertLegalPage` hook removed (`f45cac6`):** hook was unused after the optimistic-concurrency refactor; removing it closes the stale export.
- **Marketing mobile auth sheet flattened (`928a2c3`):** Navbar mobile sheet no longer nests the auth CTA in a sub-section; links are now flat for simpler rendering on small screens.

### Squash to main (2026-05-07)

- **Architecture overhaul 2026-05 squashed to `main` as commit `4bf31e9`.** Tag `v0.5-architecture-overhaul-squashed` marks the milestone. 10 dev migrations consolidated into single baseline `20260505135208_squashed_baseline.sql` (4797 lines).
- **CLI upgrade + workaround:** Supabase CLI bumped from v2.84.2 to v2.98.2. The `supabase migration squash` bug (broken table-creation order) persists in v2.98.2, so `scripts/squash-to-main.sh` now performs a manual squash: `supabase db dump --local` (public schema, ordered correctly) + auth/storage tail extracted from the previous main baseline + `RESET search_path` so seed.sql resolves unqualified table names. Re-test `migration squash` quarterly; replace the script when the upstream bug is fixed.
- **Verified:** `supabase db reset` clean, 118 critical tests pass post-squash. App-snapshot blocker downgraded from `should-fix` to `nice-to-have` (re-test cadence).

### Architecture Overhaul Phase 6 (Post-Closure Convergence, 2026-05-05)

Final review-loop pass after Phase 6 closure baseline. Four commits closed 4 should-fix + 2 nit + 2 P3 advisory items surfaced by parallel code + security reviewers. Test count: 552 → 568 (504 web + 64 mobile). No new ADRs or standards (tactical fixes only; ADR-0078/0079/0080 already cover the design decisions).

- **`69e7706` Phase 6 final review-loop convergence (`apps/web/app/api/ai/chat/route.ts`, `apps/web/lib/auth/logout.ts`, `supabase/functions/send-email/index.ts`, `supabase/functions/send-push/index.ts`, tests):** UTF-8 byte caps via `TextEncoder` on all 3 Edge Functions + AI chat route (string.length under-counts surrogate pairs, halving the effective cap on emoji-heavy payloads); lazy-construct OpenRouter client in AI chat (missing key surfaces as 503, not module crash); collapse bearer/cookie auth split into one `supabase.auth.getUser(token?)` call; case-insensitive own-email check in send-email (NFC normalization bypass defense); collapse success/failure `log_email` branches into one client + one RPC call; `performLogout()` now logs failed `signOut()` via `logError()` instead of silently swallowing. +2 logout regression tests + +10 Deno rate-limit parity tests.
- **`3d18fe3` Cache hydration + obsolete TODO follow-ups (`packages/hooks/src/use-legal-pages.ts`, `packages/hooks/src/use-realtime-profile.ts`):** `useUseLegalPages` sets `initialDataUpdatedAt = Date.now()` when hydrating SSR `initialData` — without it React Query treats `initialData` as age=0 and immediately refetches on mount, silently defeating the SSR prefetch. `useRealtimeProfile` TODO replaced with ADR-0079 Pattern B rationale so future readers understand the deliberate non-consolidation.
- **`3a6aa9a` Mobile AppState/NetInfo cleanup fix (`apps/mobile/src/lib/query-client.ts`):** `setupQueryClientBridges()` cleanup now removes the AppState subscription, the NetInfo subscription, and React Query's focus/online event listeners. Previously only flipped `bridgesInstalled = false`, leaving stale handlers firing into unmounted component closures on Fast Refresh.
- **`7d88c6d` NTH-A type deduplication + byte-correct body caps (`apps/web/lib/hooks/use-admin-users.ts`, `packages/hooks/src/use-admin-users.ts`, `supabase/functions/send-email/index.ts`):** `AdminUsersResponse` interface exported from `packages/hooks`, imported by the web shell — one canonical shape. send-email body cap also switched to `TextEncoder` byte measurement in this commit.

### Architecture Overhaul Phase 6 (Closure, 2026-05-05)

- **Phase 6 PASS recorded in `docs/qa/baselines/2026-05-05-phase-6-closure.md`.** Bundle size 0% delta vs `2026-05-03-perf-baseline.md` (4.2 MB static / 46 MB server, target was <= +5%). 488 web + 64 mobile PR tests green; 97/97 critical. `pnpm lint` and `pnpm typecheck` 0 errors.
- **`/iterate --max 5 --verify` skipped under the diminishing-returns gate.** Phase 5 closure entered with 0 critical / 0 should-fix; Phase 5B already ran the full review loop. The plan's iter-N <5% improvement rule fires at iter 0 with 0 findings, so a new pass would burn budget without signal. Closure baseline records the rationale so future re-runs gate against it.
- **No new standards files created.** Phase 2 anti-fragmentation policy held end-to-end; the standards refresh consisted of UPDATEs to existing files (`software-fundamentals.md`, `architecture-vocabulary.md`, `nextjs-app-router-conventions.md`, pgTAP RLS examples in `testing-strategy.md`). Cross-project propagation is therefore inherited via the `next-supabase` profile rather than via a discrete propagate run.
- **Stale ADR reference fixed in `packages/hooks/src/use-realtime-channel.ts`:** docstring `(see ADR-0077)` corrected to `(see ADR-0078, S1 entry)`. ADR-0077 is about audit log placement; ADR-0078 records the realtime family deepening scope (Pattern A merged, Patterns B + C kept inline by design).
- **Phase 6A architecture second pass (`ee2f0fe`):** `architecture-reviewer` re-ran on the cumulative diff and surfaced SF-A, an architectural drift the closure-time review missed: Phase 5B-3 hardened the Node-side `lib/security/rate-limit.ts` (LRU-on-write + `MAX_STORE_SIZE` + `maybeCleanup`) without porting the same change to `supabase/functions/_shared/rate-limit.ts`. Both adapters must hold the same caller-facing semantics. Ported the LRU + size cap to Deno with cross-reference comments. Added 6 regression tests at `apps/web/tests/unit/security/rate-limit.test.ts` (LRU-on-write under flood + `MAX_STORE_SIZE` eviction order). Test count: web critical 97 → 103, web all 488 → 494, total monorepo 635 → 644.
- **Phase 6B ADR audit (`f49d056`):** recorded three load-bearing decisions that were implicit in Phase 3-5 but had no ADR. ADR-0079 captures the realtime hooks family (deep `useRealtimeChannel` + two intentional exceptions) so future fusion attempts must read the mechanism-vs-config distinction first. ADR-0080 turns the SF-A drift catch into the explicit two-adapters policy with a maintenance rule. ADR-0081 records the hooks carve (pure-RPC in `@pareto/hooks`, Server-Action mutations in `apps/web/lib/hooks/`).

### Architecture Overhaul Phase 5 (Security Hardening + Cleanup, 2026-05-05)

- **9 commits on dev, all Phase 5 P0/P1/P2 findings closed (`docs/qa/baselines/2026-05-05-phase-5-closure.md`).** 635 tests passing across web + mobile + packages; 0 net new criticals; 0 AI slop; full carry-over backlog documented in the closure record.
- **5A.1 Edge Function hardening:** `send-email` body cap (64 KB) + Zod discriminated union + per-IP rate limit (`f1f8903`); `send-push` body cap (256 KB, `a9fccf7`); AI chat per-user rate limit (20/60s) + body cap + new `lib/security/rate-limit.ts` (`3a3ef49`).
- **5A.2 SECURITY DEFINER smoke test:** `apps/web/tests/unit/security/security-definer-grants.test.ts` enforces no public RPC is callable by anon/authenticated outside an explicit allow-list (`10316a3`); wired into `pnpm test:critical`. Audit RPC migration aligned to the same gate. Closes the post-squash regression vector for `auto_create_profile` grants.
- **5A.4 Realtime SIGNED_OUT teardown + AI MAX_MESSAGES cap (`19592f7`):** `useRealtimeChannel` and `useRealtimeProfile` now tear down channels on `SIGNED_OUT` so a sign-out from another tab does not leak a subscribed connection in this tab until unmount. AI chat capped at `MAX_MESSAGES = 50` to close the sustained-max-rate finding from the second-pass baseline.
- **5B-2 simplify pass (`d5a427c`):** rate-limit Map size capped at 10_000 with LRU eviction (closes the unbounded-Map perf finding); `VAL_005` collision in send-push fixed by renaming the type-validation code to `VAL_006`; XSS HTML primitives extracted to `supabase/functions/_shared/email-html.ts` so new email templates inherit safe-by-default.
- **5B-3 full-review-loop pass 1 (`972018c`):** rate-limit LRU now updates on access (CRIT-1 flood-bypass closed); pre-auth IP rate limit added to `/api/ai/chat` (CRIT-2 auth-flood bypass closed); Expo ticket-count guard, URL-text escaped via `escapeHtml`, SIGNED_OUT-during-setup race guard in `useRealtimeProfile`, double `removeChannel` on stale ref fixed, Zod fallback message for missing-field errors.
- **5C scope decisions documented in the closure record:** `/visual-qa-loop` skipped (zero UI changes; backend-only phase), `/smoke-test --local` skipped (488 web tests cover the same critical paths; HTTP smoke is a fork-operator pre-merge ritual, not a phase 5 gate), `/generate-qa-tests` skipped (new endpoints exercised by unit tests + the SECURITY DEFINER regression smoke).

### Architecture Overhaul Phase 4 (Test Surface Expansion, 2026-05-05)

- **126 new tests across 10 files (P0 deploy gate + P1 PR gate).** Closes the highest-risk untested interfaces from the 2026-05-03 test-coverage baseline. Tests target the public interface (Pocock principle: interface IS the test surface), not internals, so they survive future refactors. Mocks are limited to SDK boundaries (Supabase JS, expo-router, next/server, next/cache); no internal-module mocks.
- **Batch 1 P0 web infra (`9e6bd40`, 66 tests):** `apps/web/lib/supabase/proxy.ts` (`isPublicRoute`, `updateSession`, `PUBLIC_ROUTES`, `PUBLIC_FILES` now exported as the testable public surface), `packages/hooks/src/use-realtime-channel.ts` (post Phase 3 S1: subscribe lifecycle, `TOKEN_REFRESHED` re-subscribe, `invalidateKey` ref pattern), `supabase/functions/_shared/envelope.ts` (Edge Function response contract). Added `apps/web/types/deno.d.ts` minimal Deno namespace stub so `tsc` resolves Deno-side imports.
- **Batch 2 P0 mobile auth (`a5851c7`, 15 tests):** `apps/mobile/src/lib/auth-context.tsx` (initial-mount with/without session, `SIGNED_IN`/`SIGNED_OUT` transitions, AppState background-refresh, `INITIAL_SESSION` race guard from finding #5, subscription cleanup), `apps/mobile/src/app/(auth)/auth/callback.tsx` (loading state, redirect with/without session). Note: the callback file is a thin routing shim, not a PKCE exchanger; tests reflect the actual interface.
- **Batch 3 P1 web actions+settings (`3433be6`, 45 tests):** `brand-settings` action (auth/admin guard, 5 schema rejections, happy paths, RPC error mapping), `onboarding` action (guard, schema, RPC, side-effect resilience), `logAdminAction` (user resolution, `logAudit` shape, error swallowing per ADR-0077), `redirect-by-role` (admin/standard/null/timeout/RPC-error), `getPublicAppSettings` (anon-client cache-safe path, `supportEmail` extraction, error fallback).
- **S2 regression fix (`a457ecc`):** added `auth.onAuthStateChange` to the `@pareto/db` mock in `tests/unit/hooks/use-app-settings.test.ts`. Phase 3 S2 moved `useAppSettings` to `packages/hooks/`, where it imports `useRealtimeChannel` via a relative path (not via `@pareto/hooks`); the `vi.mock("@pareto/hooks")` in the test did not intercept the relative import, so the real hook ran and crashed on the missing auth method. Closed 5 failures.
- **Coverage gate met:** P0 ≈ 16/17 files (~94%, target ≥70%), P1 ≈ 28/31 files (~90%, target ≥50%), full critical-suite wall time ~6s (target <60s). Remaining P1 gaps tracked for a follow-up Phase 4-bis: `useFileUpload`, `api/ai/chat` route handler, mobile `notifications/handler.ts`, mobile `(auth)/update-password.tsx`, mobile `(app)/notifications.tsx`, mobile `(app)/admin/settings.tsx`.

### Architecture Overhaul Phase 3 (Deepening Closure, 2026-05-05)

- **Phase 3 closed with 6 candidates deepened, 7 declined under the leverage<3 + anti-fragmentation rules (ADR-0078, `b0ff3d6`).** The 13-candidate list from `docs/qa/baselines/2026-05-03-architecture-baseline.md` was processed end-to-end. Skipped items remain in the codebase exactly as they were on 2026-05-03; ADR-0078 records each skip's leverage measurement and the condition that would reopen it.
- **S1 — Realtime hook merge (`9d173bd`):** four near-clone broadcast hooks (`useRealtimeAppSettings`, `useRealtimeLegalPages`, `useRealtimeAdminAuditLogs`, `useRealtimeAdminUsers`) collapsed into a single deep `useRealtimeChannel({ channel, event, invalidateKey })`. Six near-clone files (4 hooks + 4 caller wires) become one deep hook + four one-line config calls. `useRealtimeProfile` (user-scoped) and `useRealtimeNotifications` (`postgres_changes`) stay bespoke per JSDoc-documented design. `TOKEN_REFRESHED` re-subscribe is built in (broadcast channels do not auto-rejoin).
- **S2 — Pure-RPC query hooks extracted to `packages/hooks/` (`091c96d`):** `useAdminUsers` + `AdminUser` type and `useAppSettings` + `usePublicAppSettings` + `AppSetting` type now live universally. Web-only mutation wrappers (`useUpdateUserRole`, `useDeactivateUser`, `useReactivateUser`, `useUpsertAppSetting`) stay in `apps/web/lib/hooks/` because they call Server Actions. Resolved 2 pre-existing TS errors in `apps/mobile/src/app/(app)/admin/users.tsx` (the mobile screen was already importing from `@pareto/hooks` expecting them to live there). Existing web caller imports unchanged via re-exports.

### Security (Wave 3 — review-driven sweep, milestone `cae1a15`)

- **Wave 3A — Zod discriminated union for `app_settings` server action ([PKO-265](https://linear.app/pko/issue/PKO-265), `7117e7a`):** each settings shape is validated independently rather than as a permissive merged object, closing an input-validation gap from the Wave 2 security review.
- **Wave 3B — Server-side HTML sanitization for legal pages ([PKO-266](https://linear.app/pko/issue/PKO-266), `7938cbb`):** sanitization now runs in the upsert path so admin-authored content cannot inject unsafe markup. Defense in depth on top of the editor-side sanitizer.
- **Wave 3C — `NEXT_PUBLIC_SITE_URL` required for canonical URLs ([PKO-267](https://linear.app/pko/issue/PKO-267), `5c9b12a`):** env var is now required so canonical URLs and JSON-LD do not silently fall back to localhost in production. Resolves the cache-scope incompatibility of `headers()` inside `unstable_cache` / `'use cache'`.
- **Wave 3D — `search_path` hardening + `REVOKE auto_create_profile` ([PKO-268](https://linear.app/pko/issue/PKO-268), `d174782`):** SECURITY DEFINER functions now use `SET search_path = ''` with fully qualified schema references (ADR-0034); `auto_create_profile` execute revoked from public roles so it is callable only via the auth trigger.
- **Wave 3E — Marketing pages WCAG 2.2 AA compliance ([PKO-269](https://linear.app/pko/issue/PKO-269), `7eaf6d6`):** navbar, hero, footer, and landing sections brought to WCAG 2.2 AA (contrast, focus-visible, accessible names, target sizes).
- **Wave 3F — `REVOKE upsert_legal_page` from `authenticated` + `service_role` ([PKO-270](https://linear.app/pko/issue/PKO-270), `e948cfe`):** closes a direct-RPC bypass; all writes now flow through the admin server action which enforces the role check before invoking the RPC.

### Fixed

- **2 pre-existing TypeScript errors in `apps/mobile/src/app/(app)/admin/users.tsx` resolved (Phase 3 S2, `091c96d`):** `useAdminUsers` and `AdminUser` type were expected in `@pareto/hooks` but lived in `apps/web/lib/hooks/`. Extracting them to `packages/hooks/` as part of the pure-RPC carve closed both import errors. Mobile admin screen now compiles cleanly with `pnpm exec tsc --noEmit -p apps/mobile/tsconfig.json`.
- **Test drift swept (4 files, 9 pre-existing failures resolved):** `pagination-pages.test.ts` (assertions updated to current `getOffsetPaginationItems` output that anchors first+last+ellipsis), `admin-ui.test.ts` (audit-log column count 4 → 5 after column added), `avatars.test.ts` (jsdom File mock now provides `slice().arrayBuffer()` chain for magic-byte validation), `use-admin-users.test.ts` (mock now covers `@/lib/supabase/client` and the `supabase.channel()` realtime subscription). `pnpm test:pr` now 363/363 green.
- **Optimistic concurrency hardening — Wave 2 closing review (`ac72388`):** `upsert_legal_page` RPC updated with `SELECT … FOR UPDATE` row lock, tighter `SET search_path = ''`, and RAISE DETAIL including `current_updated_at=<iso>` so the hook can surface the remote timestamp. `LegalPageEditor` `useEffect` re-syncs `expectedUpdatedAt` from external prop (guarded by `document.activeElement` to avoid clearing active input). `instanceof LegalPageConflictError` replaces `.code === "conflict"` checks. `GRANT EXECUTE` to `authenticated` (replaces `GRANT ALL`).

### Changed

- **`LegalPageConflictError` constructor signature:** `(currentUpdatedAt: string | null = null, message?: string)` — `currentUpdatedAt` is now the first parameter (parsed from Postgres DETAIL via `parseConflictDetail`). Callers that pass only a message must update call sites.
- **`useLegalPages` stale time:** Changed from `CACHE_TIERS.STABLE` to `CACHE_TIERS.STANDARD` (60s) — keeps a Realtime failsafe so a missed broadcast still refreshes within 60s.

### Security

- **`with-action` 40001 mapping tightened (`ac72388`):** ERRCODE `40001` now maps to `"conflict"` only when the error message also includes `"concurrent_modification"`. Prevents real Postgres serialization-isolation failures from being silently swallowed as UI conflict prompts.
- **`GRANT EXECUTE` over `GRANT ALL` on `upsert_legal_page`:** Narrows privilege granted to `authenticated` role on the legal page RPC.
- **Tighter `search_path` on `upsert_legal_page`:** Migrated to `SET search_path = ''` with fully-qualified schema references.
- **`send-email` runtime type validation (`ac72388`):** `to` and `template` fields are now validated with `typeof` + `length` checks before any processing; returns 400 on invalid input.

### Added

- **`LegalPageMissingState` empty-state component:** Inline component in `admin-settings-tabs.tsx`. Renders when a legal page record (terms or privacy) does not yet exist. Inner `TabsList` gains `aria-label="Legal pages"`; `PermissionBadge` icons marked `aria-hidden`.
- **Visual QA baselines for admin settings and general views:** PNG screenshots committed at `docs/qa/baselines/legal/{mobile,tablet,desktop}.png` and `docs/qa/baselines/general/{mobile,tablet,desktop}.png` for regression comparison.

### Refactor

- **Shared envelope helper for Edge Function response contract (C8, `01f7f10` + `266c1a4`):** Extracted `envelopeOk<T>` and `envelopeError` into `supabase/functions/_shared/envelope.ts`, making the `{ data, error }` contract an enforced SSoT across all Edge Functions. `send-email` and `send-push` migrated from local `jsonResponse`/`jsonOk`/`jsonError` helpers to the shared module. `envelopeError` type guard tightened with `typeof` check for stricter inference. Exports `Envelope<T>`, `EnvelopeSuccess<T>`, `EnvelopeFailure`, `EnvelopeError` types. Cross-ref: `agent-os/standards/supabase/response-envelope.md`.

### Security (Wave 2 closeout — verify-only)

- **C6 verify: `forgot-password` redirect is not user-controllable.** `validateRedirectUrl` is not needed in the forgot-password flow because `redirectTo` is hardcoded as `${SITE_URL}/update-password` — no user input involved. Closed by Wave 1F design. No code change required.
- **C7 verify: `nav-user.tsx` portal/admin link conditions are correct (`650fcf8`).** `showPortalLink` renders on `/admin/*` routes for admins; `showAdminLink` renders on `/portal/*` routes for admins. Both conditions were already correct. No code change required.

### Added

- **Optimistic concurrency guard for legal page editor (Wave 2D):** `upsert_legal_page` extended with optional 5th parameter `p_expected_updated_at timestamptz DEFAULT NULL`. When provided, the RPC compares it against the row's current `updated_at` and raises ERRCODE `40001` (serialization_failure) if they differ, preventing last-write-wins races between concurrent admin sessions. `useUpsertLegalPage` now returns `LegalPageRaw` so callers receive the fresh `updated_at`; ERRCODE `40001` is intercepted before `toAppError` and rethrown as `LegalPageConflictError` (exported, code `"conflict"`). `LegalPageEditor` tracks a `expectedUpdatedAt` baseline state, uses a `savingRef` (useRef) double-submit guard (S13), advances the baseline on each successful save, and opens an AlertDialog conflict-resolution flow on `LegalPageConflictError`. `withAction` maps ERRCODE `40001` to `actionFail("conflict", ...)`. `admin-settings-tabs.tsx` `onSave` closures return `{ updatedAt: raw.updated_at }` to feed the baseline. Migration: `supabase/migrations/20260502042614_legal_page_optimistic_concurrency.sql`. 8 new P1 unit tests (4 hook + 4 component).

### Added

- **3 user_files RPCs — `create_user_file`, `confirm_user_file`, `soft_delete_user_file` (`b867040`):** SECURITY DEFINER functions that encapsulate all `user_files` mutations. `create_user_file` inserts an unconfirmed tracking row and returns `{file_id}`. `confirm_user_file` links the file to an entity; idempotent (re-confirming same entity returns `was_idempotent: true`, skipping re-audit). `soft_delete_user_file` soft-deletes and returns `{bucket, storage_path}` for caller-managed Storage cleanup. All three: ADR-0034 `search_path`, `REVOKE` from `anon`/`PUBLIC`, `GRANT EXECUTE` to `authenticated` only. Audit logging stays in the server action layer (canonical Pareto pattern). Migration: `supabase/migrations/20260502030938_user_files_rpcs.sql`. Plan: `~/.claude/plans/pero-planea-primero-dreamy-nest.md` Wave 2A. Resolves audit finding C1.

### Refactor

- **`file-actions.ts` migrated to RPC layer (`5289120`):** Replaced 5 direct `supabase.from("user_files")` calls with `supabase.rpc("create_user_file")`, `supabase.rpc("confirm_user_file")`, and `supabase.rpc("soft_delete_user_file")`. DB soft delete now precedes Storage removal in `deleteFile` (C2 fix: orphan-storage is recoverable via janitor; orphan-row visible to the user is not). `confirmFileUpload` skips `logAudit` on `was_idempotent = true` to prevent duplicate audit entries (C3 fix). Typed error-code mapping for RPC ERRCODE `40001` (conflict) and `P0002` (not found). Plan: Wave 2B. Resolves audit findings C2 and C3.

### Refactor (Wave 1)

- **Server actions DRY infrastructure (`7c4994e`):** introduced `withAction` wrapper (`lib/actions/with-action.ts`), non-redirecting auth guards (`lib/auth/action-guards.ts`), unified discriminated `ActionResult<T>` with `ActionErrorCode` union, and `actionFail`/`actionOk` helpers. Migrated 4 server actions (`app-settings`, `brand-settings`, `onboarding`, `recordConsent`) to the new wrapper, removing ~80 lines of repeated try/catch + admin-check + revalidate boilerplate. Updated callers in `use-app-settings`, `brand-settings-form`, `onboarding-flow`, `sign-up-form` to the new shape (`result.error === null` instead of `result.success`). Tests: 27 new in `tests/unit/actions/with-action.test.ts`, `tests/unit/auth/action-guards.test.ts`, `tests/unit/auth/use-auth-form.test.tsx`. Plan: `~/.claude/plans/pero-planea-primero-dreamy-nest.md` Wave 1A-1E.
- **Auth-form submit pipeline extracted and adopted (`7c4994e`, `ae3f272`):** new `useAuthForm<T>` hook (`lib/auth/use-auth-form.ts`) and `<AuthFormError>` component (`components/auth/auth-form-error.tsx`) encapsulate the shared `useForm + zodResolver + onTouched + try/catch + setError("root")` pattern. All 5 auth forms (login, sign-up, forgot-password, update-password, magic-link) migrated to consume them; the hook forces `mode: "onTouched"` (ADR-0075) so every form gets consistent inline-validation behavior. Side effect: `forgot-password-form` now inherits `onTouched` (previously had no mode declared), resolving C6 from the dev->main audit. Plan: Wave 1E + Wave 1F.

### Security

- **Anon grants revoked from 14 privileged RPCs (`20260412211135`):** `log_event`, `log_audit_event`, `log_analytics_event`, `log_integration_event`, `log_email` — anon removed, `authenticated` added (logging DoS vector closed). `deactivate_user`, `reactivate_user`, `update_user_app_role`, `get_admin_users`, `get_admin_audit_logs`, `upsert_legal_page`, `bulk_insert_notifications`, `complete_onboarding`, `update_brand_settings` — anon removed; `authenticated` + `service_role` remain. Eliminates fake audit trail risk and privilege escalation surface in the forkable template.
- **Auth guards on server actions (`app-settings.ts`, `brand-settings.ts`, `onboarding.ts`):** Each Server Action now calls `supabase.auth.getUser()` and short-circuits with `{ success: false, error: "Authentication required." }` when no session exists. Defense-in-depth: the RPCs already enforce auth, but Server Actions reachable via POST must also check at the application layer.
- **search_path hardening on 10 SECURITY DEFINER functions (`20260412204401`):** `bulk_insert_notifications`, `delete_stale_push_tokens`, `get_my_notifications`, `get_push_tokens_for_users`, `get_unread_notification_count`, `mark_all_notifications_read`, `mark_notification_read`, `register_push_token`, `get_alert_email`, and `get_legal_page` upgraded from `SET search_path = pg_temp, pg_catalog, public` to `SET search_path = ''` (empty — eliminates public schema from function lookup path entirely). All internal object references audited to use explicit schema qualification.
- **RPC-first enforcement across proxy.ts, auth forms, and server actions:** All remaining direct `supabase.from()` calls in `apps/web/lib/supabase/proxy.ts`, legal page routes, and server actions replaced with typed RPC wrappers (`get_brand_settings`, `get_my_profile`, `complete_onboarding`, `update_brand_settings`, `get_legal_page`). Prevents bypassing RLS-enforced RPC layer.
- **Edge invoker `edge.ts` hardcoded service-role fallback removed:** `apps/web/lib/supabase/edge.ts` previously fell back to `SERVICE_ROLE_KEY` when no auth header was present — anonymous callers could silently invoke Edge Functions with elevated privileges. Removed the fallback; unauthenticated invocations now fail explicitly.
- **Auth guard on `invokeEdgeFunction` and `recordConsent` (`edge.ts`, `server-actions.ts`):** Both functions now call `supabase.auth.getUser()` and reject unauthenticated callers early with an explicit error before any privileged operation runs. `invokeEdgeFunction` previously had no session check despite invoking Edge Functions on the caller's behalf. `recordConsent` in `server-actions.ts` joins `app-settings.ts`, `brand-settings.ts`, and `onboarding.ts` as the fourth Server Action with this defense-in-depth guard.
- **Error sanitization in `invokeEdgeFunction` (`edge.ts`):** Edge Function error-only responses (responses with `error` key but no `data` key) now log the raw error message server-side and return a generic user-facing message. Previously raw backend errors could leak to callers.
- **Null-safe error access in `file-actions.ts` delete flow:** `dbError.message` replaced with `dbError?.message ?? "RLS blocked or row not found"` to prevent null dereference when RLS silently blocks a delete operation (error is null but data is also null).

### Added

- **Adopt Base UI as default primitive for new projects (ADR-0076):** `docs/decisions/0076-intent-migrate-base-ui.md` records the intent to migrate to Base UI (base-vega preset) for all greenfield projects. ADR-0036 superseded. New cross-project standard `agent-os/standards/frontend/design-system-primitive.md` documents the selection criteria and migration path. `docs/product/roadmap-ideas.md` updated with Base UI Migration entry under new "Infrastructure / Tech Migrations" section.
- **Role-based post-login redirect in `login-form.tsx`:** After successful authentication, admin users (`app_role === "admin"`) are redirected to `/admin/users` instead of the default authenticated route. Standard users continue to `DEFAULT_AUTHENTICATED_ROUTE` (`/portal/dashboard`). Resolved via `get_my_profile` RPC call after sign-in; fallback to default route on RPC error.
- **`ActionResult<T>` shared type SSoT (`lib/actions/types.ts`):** Common `{ data: T | null; error: string | null }` interface extracted from three Server Actions (`brand-settings.ts`, `app-settings.ts`, `onboarding.ts`) that previously each defined a local copy. Prevents interface drift across action files.

### Fixed

- **A11y: `OnboardingFlow` dialog accessible title (`VisuallyHidden` + `DialogTitle`):** Radix `Dialog` requires every dialog to have an accessible title or Radix throws a console warning and screen readers lack context. `OnboardingFlow` now wraps `DialogTitle` in `VisuallyHidden` ("Onboarding setup") satisfying the a11y requirement without a visible heading.
- **A11y: `NotificationBell` touch target (`min-h-11 min-w-11`):** Icon-only button was below the WCAG 2.5.8 44×44px minimum. Added `min-h-11 min-w-11` classes per the touch-target-minimum standard.
- **Marketing: `feature250` motion-dom lazy-loaded via dynamic import:** `apps/web/app/(marketing)/features/page.tsx` now imports `Feature250` with `next/dynamic({ ssr: false })` so the Framer Motion animation payload is excluded from the SSR bundle. Reduces server HTML size on the `/features` route; motion loads only in the browser where it is needed.
- **Marketing: JSON-LD `WebPage` schema on legal pages:** `/legal/privacy` and `/legal/terms` now emit an inline `<script type="application/ld+json">` block with `@type: WebPage` metadata. Improves AEO citation potential for AI search engines (ChatGPT, Perplexity, Claude).
- **Marketing: `feature158` contrast fix and padding normalization:** Text contrast on the differentiators section raised to meet WCAG AA minimum; padding tokens normalized to design scale equivalents.
- **Marketing: FILL_IN comments added to `pricing28.tsx`:** Pricing tier values (plan names, prices, feature lists) are annotated with `// FILL_IN: <description>` comments so fork owners know exactly which values to replace. Prevents accidental shipping of Pareto placeholder pricing.
- **Logout menu item styling normalized (`NavUserMenu` + `NavUser`):** Destructive logout action now uses consistent `text-destructive` + `focus:text-destructive` token across both the marketing navbar dropdown and the sidebar footer dropdown. Previously one component used a raw color class.
- **`use-minimal-tiptap.ts`: unused parameter cleanup:** Removed unused `setEditorInstance` parameter from the hook signature. No runtime behavior change; eliminates a TypeScript lint warning in the rich text editor hook.
- **`packages/db/src/client.native.ts`: SecureStore log sanitization:** Debug log in the Expo SecureStore adapter no longer prints raw storage values; only keys are logged. Prevents accidental token leakage in development console output.
- **Marketing components: semantic tokens replace hardcoded colors (9 files):** `components/marketing/*.tsx` — `text-gray-*`, `bg-white`, `text-black` and similar palette literals replaced with semantic tokens (`text-foreground`, `text-muted-foreground`, `bg-background`, `bg-muted`). Affects `changelog5`, `cta11`, `feature108`, `feature158`, `feature190`, `feature250`, `footer7`, `hero10`, `navbar2` (and others). Dark mode correctness restored on all marketing pages.
- **Marketing components: heading hierarchy corrected (H2 not H1 in section components):** Several shadcnblocks section components used `<h1>` inside page-level section blocks where an `<h2>` is correct (only one `<h1>` per page, at the hero). Fixed across impacted marketing components.
- **A11y: `changelog5` disabled pagination uses `<button disabled>` instead of `<a aria-disabled>`:** `aria-disabled` on native `<a>` does not prevent activation (click/Enter still fires). Replaced with semantic `<button type="button" disabled>`.
- **A11y: `help4` success banner has `role="alert" aria-live="polite"`:** WCAG 4.1.3 requires dynamic status messages to be announced to screen readers. The "message sent" banner now has proper live region attributes.
- **`faq10` stable Accordion keys:** FAQ items now use stable `id` fields as React keys and Accordion values instead of array index. Prevents unnecessary remounts on data changes.
- **`logout-button` error resilience:** `performLogout()` wrapped in try/finally to ensure `setIsLoading(false)` runs even if the logout or navigation throws.
- **`magic-link-form` fallback for missing `NEXT_PUBLIC_SITE_URL`:** OTP redirect URL now falls back to `window.location.origin` when the env var is not set, preventing broken magic links in development.
- **Legal pages JSON-LD `url` field:** Privacy and Terms pages now include the `url` property in their WebPage JSON-LD schema, improving AEO structured data completeness.
- **`use-legal-pages` mutation: removed misleading empty `onError` callback:** The empty callback suppressed React Query's default error handling without providing an alternative. Removed to restore correct behavior.
- **Marketing components: arbitrary Tailwind values replaced with scale equivalents:** `text-[14px]` → `text-sm`, `gap-[12px]` → `gap-3`, etc. Improves design token consistency and reduces bundle specificity weight.
- **`use-admin-users.ts` (web): `placeholderData` added to prevent SearchInput focus loss:** React Query without `placeholderData` causes a brief unmount/remount of the table on filter change, resetting DOM focus and clearing the active `SearchInput`. Added `placeholderData: (prev) => prev` to maintain stale data during refetch. Matching fix already applied to the mobile hook.
- **Duplicate `packages/hooks/src/use-admin-users.ts` removed:** This hook belonged at the app layer (web-only, uses `next/navigation`) per ADR-0052 (no web-specific imports in shared packages). The canonical version lives at `apps/web/lib/hooks/use-admin-users.ts`. `packages/hooks/src/index.ts` exports updated.
- **`seed.sql` legal pages upsert: `is_published` now included in `ON CONFLICT DO UPDATE`:** Re-seeding (`supabase db reset`) no longer silently reverts `is_published` to `false` for published legal pages.
- **`file-actions.ts` `deleteFile`: null-safe `dbError.message` access:** When RLS blocks the storage metadata update, `dbError` can be null. Accessing `.message` on null threw an unhandled runtime error. Fixed with optional chaining (`dbError?.message`).
- **`use-legal-pages.ts`: empty `onError` callback removed:** The mutation's `onError` callback was a no-op (empty body). Error state already propagates through the mutation result object. Removed the dead callback to reduce noise.
- **`.claude/rules/supabase.md` paths corrected for monorepo:** RPC-first rule trigger paths updated to include `apps/web/**/*.ts` and `apps/web/**/*.tsx` so the rule fires on files inside the monorepo app directory, not just `lib/**`.

### Fixed

- **A11y: Slider `aria-label` forwarded to Thumb:** `components/ui/slider.tsx` — `aria-label` and `aria-labelledby` props now pass to both `SliderPrimitive.Root` and each `SliderPrimitive.Thumb`. Previously the Root received the label but the interactive Thumb (the actual focusable DOM node) did not, breaking WCAG SC 1.3.1 for screen readers.
- **A11y: FileUpload hidden dropzone input labeled:** `components/file-upload.tsx` — the `react-dropzone` hidden `<input>` now carries `aria-label="Upload file"`. Previously the input was entirely unlabeled; screen readers announced it as a generic file control with no context.
- **Perf: `react-icons` removed (−430KB JS bundle):** `react-icons/fa` (CommonJS, no tree-shaking) replaced with zero-cost inline SVG paths from Simple Icons (MIT license) in `components/marketing/social-icon.tsx`. Dependency fully removed from `apps/web/package.json`. Eliminates the top Lighthouse "Reduce unused JavaScript" finding and cuts LCP Load Delay on the landing page.
- **Routing: stale legal page duplicates deleted:** `app/(marketing)/legal/layout.tsx`, `terms/page.tsx`, and `privacy/page.tsx` were shadowing the canonical `app/legal/[slug]/page.tsx`. Static routes always win in Next.js App Router — users were getting the inferior old implementation (no `generateStaticParams`, no canonical URLs, no `LastUpdatedCaption`, bare `<div>` wrapper). Deleted the three files; all `/legal/*` traffic now routes to the newer implementation.
- **UX: docs page false affordance removed:** Placeholder `Card` components on `/docs` had `cursor-pointer` + hover styles with no click handler or `<a>` wrapper — visual deception for keyboard/screen reader users expecting interactive behavior. Removed hover and cursor classes.

### Changed

- **Legal pages text justification:** Paragraphs on `/legal/terms` and `/legal/privacy` now render with `text-align: justify` via CSS selector `[&_.prose_p]:text-justify` on the article container in `app/(marketing)/legal/layout.tsx`. Applied at the CSS render layer (not TipTap TextAlign extension) so the stored HTML remains presentation-agnostic. Standard: `frontend/ai-design-system-gotchas` §8.
- **Removed sticky toolbar pattern (ADR-0066 superseded):** Filter bars on admin data tables (Users, Audit logs) and tab bars on Settings and Account pages no longer stick to the top when scrolling. All toolbar wrappers reverted from `sticky top-0 z-10 border-b border-border/40 bg-background pb-4` to `border-border/40 border-b pb-6`. Sidebar nav provides persistent wayfinding.
- **Marketing navbar is now sticky with on-scroll border (ADR-0070):** `Navbar2` root gets `sticky top-0 z-50 bg-background/95 backdrop-blur-sm`. Border (`border-b border-border/40`) appears only after scrolling 10px via `useScrolled()` hook (Linear/Stripe pattern). Covers all marketing pages via `MarketingLayout`. New reusable hook: `lib/hooks/use-scrolled.ts`.

### Added

- **Legal pages public Realtime watcher:** `LegalRealtimeWatcher` client component subscribes to `legal-pages-updates` broadcast channel and calls `router.refresh()` so public visitors on `/legal/terms` and `/legal/privacy` see admin content updates without manual reload. Mounted once in `app/legal/layout.tsx`. Also fixed CSP `connect-src` to include `ws://` for local Supabase (WebSocket is a distinct CSP scheme from HTTP; without it, Realtime subscriptions fail with `CHANNEL_ERROR` in local dev). Standard updated: `global/security-headers` (new Local Development section).
- **Legal pages header/footer consistency:** `/legal/terms` and `/legal/privacy` now render the full marketing `Navbar` and `Footer` (matching the landing page). The custom mini-nav ("← Back to home" + inline legal links) was replaced by `LegalNav`, a route-scoped client component that renders underline-style tabs with active state detection via `usePathname()`. Layout: `app/legal/layout.tsx`, nav component: `app/legal/legal-nav.tsx`.
- **Nav user menu: Portal/Admin Portal link and role-aware Account routing:** `NavUserMenu` (marketing navbar) and `NavUser` (sidebar footer dropdown) both show contextual quick-nav links based on role and current path. Admin users outside `/admin/*` see "Admin Portal" (to `/admin/users`); on admin routes they see "Portal" (to `/portal/dashboard`). Marketing navbar: admins see only "Admin Portal", standard users see only "Portal" (no duplicate links). Sidebar admin section (Users, Audit logs, Settings) only renders on admin routes, keeping portal identical for all roles. The Account link is role-aware: admins route to `/admin/account`, standard users to `/portal/account`. See ADR-0067.
- **Marketing navbar avatar dropdown for authenticated users (commits 25f8794, 0e71ccc):** `NavUserMenu` client component renders in the marketing `Navbar2` when a session exists. Shows user avatar with initials fallback, account link, inline `ThemeSwitcher`, and logout. `AuthButton` (server) delegates to `NavUserMenu` when authenticated instead of a plain email+logout button. Components: `components/auth/nav-user-menu.tsx` (new), `components/auth-button.tsx` (updated).

### Fixed

- **Mobile review loop hardening (10 iterations, `dev` branch):** Error message sanitization on account and notifications screens (never expose raw `err.message` in UI). Double-submit guard via `savingRef` on account profile form. Module-level Supabase singleton removed from `register.ts` (per-call client, no stale auth state). Retry cooldown for push token registration (`MAX_ERROR_RETRIES` + `RETRY_COOLDOWN_MS` constants). Realtime channel leak fix on fast unmount in `use-notifications.ts`. `KeyboardAvoidingView` Android behavior corrected (`height` on Android, `padding` on iOS). `handleAvatarUpload` wrapped in `useCallback`. `placeholderData: (prev) => prev` added to `useNotifications` (prevents SearchInput focus loss on re-render). `relativeTime` boundary fix (days < 365 capped correctly). A11y: `accessibilityLabel` added to interactive elements, `accessible={false}` on decorative avatar image. Files: `apps/mobile/src/app/(app)/account.tsx`, `notifications.tsx`, `(auth)/update-password.tsx`, `src/lib/notifications/register.ts`, `packages/hooks/src/use-notifications.ts`, `use-admin-users.ts`.
- **Mobile review loop fixes (push, auth, a11y, hooks):** Fallback timer ref in update-password prevents race condition on unmount. Push registration guards null deviceId. Route allowlist removes `/admin` from safe routes and blocks query/fragment injection. Admin users hook maps snake_case to camelCase with singleton client. Admin query keys get typed filters interface.
- **Sidebar footer dropdown missing navigation links:** `NavUser` (sidebar footer) had no Portal/Admin Portal links; admin users on portal could not navigate to admin area and vice versa. Added `appRole` prop, pathname-based logic, and conditional links matching the marketing navbar pattern.
- **Marketing components CDN image replacement (5 components):** Replaced broken `deifkwefumgah.cloudfront.net` shadcnblocks CDN image URLs in `changelog5.tsx`, `feature108.tsx`, `feature158.tsx`, `feature190.tsx`, and `feature250.tsx` with Lucide icons and shadcn `AvatarFallback` components. CDN was returning 404s, breaking image display on `/features` and `/changelog` routes. New global rule `~/.claude/rules/shadcnblocks-cdn-images.md` prevents recurrence.

### Changed

- **Sticky toolbar pattern for admin data tables and tabbed settings (ADR-0066):** Filter bars on `AdminUsersTable` and `AdminAuditLogTable`, plus tab bars on `AdminSettingsTabs` and `AccountTabs`, now use `sticky top-0 z-10 border-b border-border/40 bg-background pb-4`. Page title + description scroll away; the breadcrumb in `SiteHeader` provides persistent wayfinding (matches Supabase/Vercel/Linear convention). `top-0` is relative to `<main id="main-content">` (per `sidebar-scroll-containment`), not the viewport. Standards updated: `frontend/modular-layout` (Position Conventions table + Sticky Toolbar Pattern block) and `frontend/content-area-layout` (new Sticky tab bar subsection under Section 2).
- **Mobile avatar security hardening and a11y (commits 5b9efb9 + f620b4d):** `pickAndUploadAvatar()` (renamed from `uploadAvatar`) now accepts `accessToken` from the caller instead of silently falling back to the anon key — eliminates an unauthenticated upload path. Added `EXPO_PUBLIC_SUPABASE_URL` env guard (returns `{ok: false}` instead of crashing). 401 response now surfaces "Session expired. Please sign in again." rather than a generic error. Stable filename pattern (`avatar.{ext}` with `upsert: true`) replaces timestamp filenames; consumer bumps `avatarVersion` to force CDN re-fetch without persisting a cache-buster query string to the DB. `account.tsx` a11y improvements: `aria-label` on the avatar upload `Pressable`, NativeWind `className` replaces inline style on `<Image>`, `avatarLoadError` flicker fix. Storage standard (`agent-os/standards/supabase/storage-and-images.md`) documents the full React Native upload pattern: FormData REST API, expo-image-picker, ATS gotcha, stable path strategy, and 6 RN-specific rules.

### Added

- **Realtime by Default (5 hooks):** broadcast triggers + React Query cache invalidation for profiles (user-scoped channel), admin users (role/status changes only), audit logs (INSERT-only), and legal pages (global). `useUnreadCount` fixed to mount its own realtime subscription. 4 new SQL migrations with SECURITY DEFINER + `SET search_path = ''` + REVOKE from all roles. 4 new hooks (`useRealtimeProfile`, `useRealtimeAdminUsers`, `useRealtimeAdminAuditLogs`, `useRealtimeLegalPages`). All broadcasts use minimal payload (`{event, id, updated_at}`, no PII); refetch goes through RPC with RLS.

- **Monorepo structure audit and cleanup (ADR-0063, 2026-04-09):** 33 findings resolved across 23 commits. Key changes: deleted ghost `.next/` (4243 files) + legacy root files (`README.original.md`, `REVIEW.md`, `TASK.md`, `.env.local.bak`); moved `.env.example` to `apps/web/` (ADR-0063 rule: each app owns its env example); consolidated tests — hook tests to `packages/hooks/__tests__/`, validator tests to `packages/validators/__tests__/`, utils tests to `packages/utils/__tests__/` (new vitest runner); moved `.npmrc` to own `node-linker=hoisted` (removed invalid `nodeLinker` from `pnpm-workspace.yaml`); extended `apps/web/tsconfig.json` to inherit from `@pareto/config/typescript/nextjs`; consolidated hooks into `apps/web/lib/hooks/` (deleted `apps/web/hooks/`); replaced numeric settings components with semantic ones; added semantic alias barrel for marketing blocks (`components/marketing/index.ts`); `packages/ui` now loud-fails with ADR-0060 message instead of silently exporting nothing; `turbo.json` has explicit `inputs` for web/utils/hooks test tasks; mobile `package.json` has `test:critical`/`test:pr` for turbo compatibility. Structure contract (11 rules, including root cleanliness first-impression test) codified in `docs/decisions/0063-monorepo-structure-audit-cleanup.md`.
- **Backend layer selection strategy (ADR-0062):** `agent-os/standards/global/backend-layer-selection.md` documents the 4-layer hierarchy (RPC > Edge Function > Route Handler > Server Action), decision matrix, anti-patterns, and 4 code scaffolds (`supabase/functions/_examples/`, `apps/web/app/api/ai/chat/route.ts`, `apps/web/app/(app)/portal/_examples/server-action-form.tsx`). `docs/decisions/0062-backend-layer-selection.md` records the rationale. Rule `~/.claude/rules/backend-layer-selection.md` enforces the hierarchy across agent workflows. 4 builder/specialist agents updated to reference the standard.
- **Stripe webhook idempotency scaffold** (`supabase/migrations/20260409233649_stripe_webhook_events.sql`): `stripe_webhook_events` table + `check_and_record_webhook_event(stripe_event_id, event_type)` SECURITY DEFINER RPC. Atomic `INSERT ON CONFLICT DO NOTHING` returns `true` (new, process) or `false` (duplicate, skip). service_role only; REVOKE from public/authenticated/anon. Demonstrates backend-layer-selection standard: SQL-pure idempotency belongs at the RPC layer, not in the Edge Function body.
- **4 vendor skills installed** (`accessibility`, `nodejs-best-practices`, `expo-api-routes`, `use-dom`): absorbed into `~/.claude/skills/` with Pareto Project Overrides. All scored 93.7 A post-fix via vendor-skill-fix-template.
- **3 new mobile standards** (`frontend/nativewind-conventions`, `frontend/expo-router-error-boundaries`, `react-query/mobile-query-client`): captured from Wave 3 mobile audit learnings. Registered in `agent-os/standards/index.yml`.
- **`frontend/accessibility-wcag-22` standard**: comprehensive WCAG 2.2 standard (POUR principles, new SCs, contrast tables, tiered checklist A/AA/AAA). Complements `frontend/accessibility-baseline` (quick Pareto). Elevated mobile a11y testing P2 to P1 in `mobile-testing-strategy`.

### Documentation

- **Webhook dev tools onboarding (`machine-setup.md` section 6 + `fork-guide.md` phase D+):** `docs/operations-sop/machine-setup.md` now includes a dedicated section 6 for webhook development tools: `stripe-cli` (Stripe-native, auto-HMAC) and `cloudflared` (any service, zero-config quick tunnels, optional named tunnels for fixed URL with free Cloudflare account). `docs/fork-guide.md` adds stripe-cli + cloudflared to the prerequisites table and a new "Phase D+: Webhook Dev Tools" section guiding forks with external webhooks to `/local-tunnel` skill. `docs/product/template-capabilities.md` section 16 documents the `/local-tunnel` skill. ADR count updated to 64.

- **ADR-0061 (web + mobile Supabase env):** `docs/decisions/0061-web-mobile-supabase-env-split.md` records the two-file env model, `pnpm sync-env:mobile`, and physical-device vs `127.0.0.1` guidance. `docs/index.yml` updated. Related updates: `docs/database/supabase-foundation.md`, `docs/operations-sop/local-setup.md`, `docs/architecture/mobile/expo-architecture.md`, `agent-os/standards/supabase/client-selection.md`, `.cursor/rules/supabase.mdc` (mobile globs), `docs/product/template-capabilities.md`, `README.md`.

- **Template onboarding and Vercel:** README, SOPs, `supabase-foundation` checklist, `fork-guide`, `template-capabilities`, `app-snapshot`, `CLAUDE.md`, and `AGENTS.md` now consistently use **`apps/web/.env.local`** and **`apps/mobile/.env.local`**. Replaced the README "Deploy with Vercel" one-click link (it targeted Vercel's minimal Next.js + Supabase example, not this monorepo) with a Root Directory + Install Command table. Extended `docs/operations-sop/deployment.md` with a **Vercel (monorepo)** section. `agent-os/standards/supabase/env-variables.md` and `index.yml` entry describe per-app env file locations.
- **`agent-os/standards/index.yml`:** Reconciled with all `*.md` files under `agent-os/standards/` (182 entries). Removed four stale index keys whose files no longer exist (`global/agent-model-selection`, `global/test-scripts`, `global/test-file-conventions`, `supabase/vitest-config`) and one duplicate `frontend/expo-dev-client-vs-go` block.

### Added

- **`pnpm sync-env:mobile`:** `scripts/sync-mobile-env.mjs` copies `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from `apps/web/.env.local` into `apps/mobile/.env.local` as `EXPO_PUBLIC_*`.

- **Mobile unit tests + Maestro E2E (Wave 3 Phase 8B/C):** Jest + RNTL infrastructure (`jest-expo/ios` preset, `__mocks__/` centralized per module, `jest.setup.ts` + `jest.setup.matchers.ts` split). 36 tests across 7 suites: auth screens (login, sign-up, forgot-password, OAuth PKCE), account/profile, notifications (register + bell). Coverage: double-submit prevention, network rejection, PKCE edge cases (browser throw, missing code param), push registration permission-denied path. 4 Maestro E2E YAML flows (`login`, `signup`, `account-update`, `logout`) with `runFlow:` DRY reuse. Nightly CI workflow (`.github/workflows/mobile-e2e.yml`) with `supabase db reset`, seed env var injection, and `maestro test apps/mobile/e2e/`. Turborepo `@pareto/mobile#test` override with `dependsOn: ["^build"]` for build cache. Docs: migration playbook Phase 8B/C section, `testing-strategy.md` Mobile Testing expansion (P0/P1/P2 tier table, gotchas, Maestro conventions), `apps/mobile/__tests__/README.md` contributor guide.

- **Mobile email/password auth (Wave 3 Phase 5):** Login, sign-up, forgot-password, and update-password screens using `@pareto/validators` Zod schemas (`safeParse`) and margin-free `FormField`/`FormInput`/`FormError` form primitives. Deep-link password reset via `pareto://update-password`. `friendlyAuthError()` maps Supabase auth error codes to user-readable messages.
- **Mobile OAuth PKCE (Apple + GitHub):** `supabase-js` owns the PKCE verifier internally; code is never generated manually. `openAuthSessionAsync` callback parses both query string and URL fragment for the `code` parameter. State validated on return. `exchangeCodeForSession` completes the exchange without ever logging the token, code, or verifier.
- **Mobile profile management and avatar upload:** `(app)/account.tsx` backed by `useProfile` + `useUpdateProfile` (same `get_my_profile` / `update_my_profile` RPCs as the web). Avatar upload uses `expo-image-picker` with the `FormData {uri, name, type}` object pattern (required for Hermes compatibility). Stable `{userId}/avatar.ext` filename with `upsert: true` prevents orphaned objects; cache-bust via `?t=` query param on display URL. Password change calls `signOut({ scope: 'others' })` to invalidate other sessions.
- **Mobile observability shim:** `src/lib/observability/index.ts` exposes `reportError` + `trackEvent` backed by `console.error`/`console.log`. Phase 6 will swap for `posthog-react-native` without changing any caller.

### Fixed

- **PKCE verifier ownership (iter-1 Critical C1):** Removed manual `code_verifier` generation and `base64url` encode. `supabase-js` manages the verifier internally when calling `signInWithOAuth`. Passing a manually generated verifier to `exchangeCodeForSession` caused "invalid code verifier" errors.
- **PASSWORD_RECOVERY race guard (iter-1 Critical C2):** `update-password.tsx` now calls `supabase.auth.getSession()` on mount in addition to the `PASSWORD_RECOVERY` auth-state event. Without the mount-time fallback, fast deep-link resolution could fire before `onAuthStateChange` was ready, causing a premature redirect to login.
- **Hermes FormData pattern for avatar upload (iter-1 Critical C3):** Replaced `(await fetch(fileUri)).blob()` with `FormData.append('file', { uri, name, type } as any)`. `blob()` on `fetch` responses throws on Android's Hermes JS engine. React Native's `fetch` accepts the `{uri, name, type}` object shape natively.
- **OAuth URL fragment parsing for GitHub (iter-2 S3):** Extended callback parser to check `url.hash` after `searchParams`. GitHub delivers the PKCE `code` in the fragment depending on redirect URI registration.
- **Stable avatar filename prevents orphan accumulation (iter-2 S6):** Changed from `avatar-${Date.now()}.jpg` to `avatar.jpg` with `upsert: true`. Timestamped filenames created a new Storage object on every upload, leaving orphans the user still owned but that accumulated indefinitely. Cache invalidation moved to `?t=` query param on the display URL.
- **Separated upload/save try/catch blocks (iter-2 S5):** Avatar upload and profile RPC save now have independent error handling. A Storage 413 (file too large) no longer prevents the profile name from being saved.
- **Other-session invalidation after password change (iter-2 S8):** Added `supabase.auth.signOut({ scope: 'others' })` immediately after a successful `updateUser({ password })` call. JWTs are stateless; changing the password alone does not revoke existing tokens.

- **Monorepo config polish** (`package.json`, `turbo.json`, `.nvmrc`): `dev:mobile` (starts Expo dev client via filter) and `dev:all` (Expo + Next.js concurrently) root scripts; `turbo.json` `start` task for `@pareto/web`; `.nvmrc` pins Node 22; `engines.node >= 22` field in root `package.json`; root `.env.example` aggregating vars from all apps; `.gitignore` entry for `.turbo/` cache directory.
- **`packages/ui` workspace stub** (`@pareto/ui`): empty workspace with `package.json` and `README.md` documenting the component-library strategy — web uses shadcn/ui, mobile uses react-native-reusables, shared design tokens flow via `@pareto/config`. No exports yet; placeholder for a future shared primitives layer.
- **Monorepo architecture docs** (commits `bc21b4e`): `docs/architecture/monorepo-topology.md` (workspace topology, package purposes, dependency graph, platform resolution, Structure Lock Contract); `docs/architecture/mobile/expo-architecture.md` (Expo Router, NativeWind, shared packages, dev workflow); `docs/decisions/0059-monorepo-structure-lock-contract.md` (ADR-0059: frozen paths, change protocol, rationale); entries registered in `docs/index.yml`.
- **ADR-0059: Monorepo Structure Lock Contract** (`docs/decisions/0059-monorepo-structure-lock-contract.md`): freezes workspace topology (all `apps/*` and `packages/*` paths) to prevent accidental restructuring during active dev; defines the change protocol (proposal + review + ADR update required). Companion to ADRs 0050, 0051, 0052.
- **`README.md` dual-platform rewrite** (commit `333d63d`): updated hero line, feature bullets, and tech stack table to reflect monorepo + Expo mobile scaffold.

- **Monorepo Phase 3: Mobile app bootstrap** (`apps/mobile/`): Expo SDK 55 + React Native 0.83 + NativeWind v4 + TanStack Query. `AuthProvider` with `onAuthStateChange`, `AppState` token refresh (gated on session), `getSession()` error handling (`.catch` prevents stuck splash). `ExpoSecureStoreAdapter` with per-method try/catch resilience. `queryClient` imports `CACHE_TIERS` from `@pareto/hooks` (SSoT). Zod env validation via side-effect import in `_layout.tsx`. Tab navigation (home + account) with tokens from `@pareto/config`. Metro config enables `unstable_enablePackageExports` for `@pareto/db` platform resolution. EAS profiles: development (simulator), preview (internal), production (store). Template infrastructure only; no real Expo account needed.
- **Migration playbook Phase 3 hardened** (`docs/archive/2026-05/migration-playbook.md`): added review-tested patterns for SecureStore adapter resilience, `createContext` null default, `getSession()` error handling, AppState auto-refresh gating, signOut error handling, AuthGate isLoading guard, CACHE_TIERS import, side-effect env import, zod direct dependency. 5 new gotchas (9-13).

- **Phase 6: Push Notifications** (`supabase/migrations/20260409004028_push_notifications.sql`, `supabase/functions/send-push/`, `apps/mobile/src/lib/notifications/`): `push_tokens` table with `register_push_token` RPC (token length cap 512, prune-to-10-latest per user). `send-push` Edge Function: Expo Push API integration with RPC-first data access, `timingSafeEqual` service-role auth, chunked dispatch (100/batch), `AbortController` 10s timeout, `DeviceNotRegistered` token cleanup. 3 internal SECURITY DEFINER RPCs (`bulk_insert_notifications`, `get_push_tokens_for_users`, `delete_stale_push_tokens`) with `REVOKE ALL FROM PUBLIC`. Mobile: push registration with 24h throttle + `isMounted` guard, `safeRouteFromPayload` route allowlist for deep-link security, WCAG 2.5.8 touch targets (44dp), a11y roles on notification rows. Pre-existing fix: `update_member_role` `FOR UPDATE` incompatible with `COUNT(*)` aggregate (migration `20260409013440`).

- **Marketing routes with real content** (`/features`, `/pricing`, `/docs`, `/changelog`, `/support`): replaced 5 placeholder shells with composed shadcnblocks Tier 1 blocks. Features: feature250 (motion hero) + feature190 (6 pillars) + feature158 (3 differentiators) + cta11 (Fork CTA). Pricing: pricing28 trimmed to 3 tiers (Free/$0, Pro, Enterprise) with no toggle + faq1. Docs: hero7 + 6-card grid with `<Link>` navigation. Changelog: changelog5 with 3 real Pareto entries (v0.1–v0.3). Support: help1 (3 channels from site-config) + faq10 + SupportForm client wrapper with sonner toast stub. All pages: `robots: noindex`, no vendor lorem-ipsum, semantic tokens only, sentence case. `MARKETING_SUPPORT_CHANNELS` added to `lib/marketing/site-config.ts` as placeholder URLs for Discord, GitHub Discussions, and GitHub Issues. `motion` dep added (required by feature250 animated hero). `components/marketing/support-form.tsx` thin client wrapper isolates `onSubmit` handler from server page.

- **`ParetoLogo` inline SVG component** (`components/pareto-logo.tsx`): brand logo as an inline React SVG using `fill="currentColor"` for automatic dark mode adaptation. Placed on auth pages — desktop split-panel left column and mobile header. Replaces the previous `next/image` logo on auth pages, which was invisible in dark mode because CSS `color` does not affect `<img>` replaced elements. New `agent-os/standards/frontend/svg-color-inheritance.md` documents the pattern and the `next/image` gotcha.
- **Marketing layout standards + visual rhythm enforcement**: new `agent-os/standards/frontend/marketing-layout-rhythm.md` (navbar/footer `py-*` ratio 1:1 to 1:3 max; shadcnblocks footers ship `py-20` assuming `py-20` navbar, producing 1:5 dead space against compact navbars) and `agent-os/standards/frontend/tailwind-v4-container.md` (Tailwind v4 dropped auto-center on the default `container` utility; `app/globals.css` must declare `@utility container { margin-inline: auto; ... }` or navbar/hero glue to the left edge). Registered both in `agent-os/standards/index.yml`. New `design-system-enforcement` Check 29 flags marketing layouts whose Navbar/Footer `py-*` ratio exceeds 1:3, with suggested mappings. CLAUDE.md updated to point at both standards. Hero10 CTA order swapped (primary right, secondary left) and CTA labels unified to "Log in" across `auth-button.tsx`, `hero10.tsx`, and `navbar2.tsx`.
- **Marketing route placeholders + SSoT**: 5 new public routes (`/features`, `/pricing`, `/docs`, `/changelog`, `/support`) backed by a shared `MarketingPlaceholder` component. New `lib/marketing/site-config.ts` is the single source of truth for marketing nav, footer sections, social links (typed `SocialPlatform`), legal links, and `MARKETING_PUBLIC_PREFIXES` (consumed by `lib/supabase/proxy.ts` so the proxy allowlist stays in lockstep). New `components/marketing/social-icon.tsx` Client Component resolves social icons across the RSC/Client boundary so the marketing layout no longer imports `react-icons` server-side.
- **`lib/settings/get-public-app-settings.ts`** (NEW): server-only cached helper `getPublicAppSettings()` that fetches `app_settings` rows with `is_public = true` via `get_public_app_settings` RPC. Wrapped in `unstable_cache` with tag `PUBLIC_APP_SETTINGS_TAG` (`"public-app-settings"`) and a 5-minute TTL. Auth pages now call this helper instead of calling the RPC directly, eliminating a per-request round-trip and enabling Next.js Data Cache reuse across server renders.
- **`lib/actions/app-settings.ts`** (NEW): `upsertAppSettingAction` Server Action routes `app_settings` mutations through a server boundary. Calls `upsert_app_setting` RPC then calls `revalidateTag(PUBLIC_APP_SETTINGS_TAG)` when the upserted setting is public, ensuring cached reads stay fresh without a full page reload. `useUpsertAppSetting` hook now invokes this action instead of calling the RPC directly from the browser.
- **`app/(auth)/loading.tsx`** (NEW): route-segment loading skeleton for the `(auth)` group. Mirrors `AuthSplitLayout` structure so the browser paints the correct two-column grid before page JS hydrates, eliminating layout shift on auth route navigations.
- **`LoginToggle` wrapped in `<Suspense>`** with inline `LoginToggleSkeleton` on `/login/page.tsx`: prevents CLS when the login page hydrates; skeleton matches the form's measured height.

### Fixed

- **Marketing navbar/footer logo invisible in dark mode**: `next/image` renders a CSS replaced element (`<img>`); `color` and `fill` CSS properties have no effect on it, so a logo that relies on `currentColor` was invisible in dark mode. Fixed by replacing the `next/image` logo with the `ParetoLogo` inline SVG component, which inherits `currentColor` correctly. Standard: `frontend/svg-color-inheritance`.
- **`cookies()` inside `unstable_cache` runtime crash on `/login`**: `getPublicAppSettings()` previously called `createClient()` from `lib/supabase/server` (cookie-bound) inside `unstable_cache`, which Next.js 16 rejects at runtime ("Route X used cookies() inside a function cached with unstable_cache()"). New `lib/supabase/anon.ts` exports `createAnonServerClient()`, a cache-safe Supabase server client built with the publishable key and a no-op cookie adapter. `get-public-app-settings.ts` now uses it and types `PublicAppSetting` directly off `Database["public"]["Functions"]["get_public_app_settings"]["Returns"]`. New `.claude/rules/no-cookies-in-cache-scope.md` (mirrored to `.cursor/rules/`) catches the same anti-pattern at edit time and points to the 6-variant `supabase/client-selection` standard.
- **Marketing nav/footer dead links and RSC icon imports**: navbar2/footer7 swapped all internal `<a href>` to `<Link>` for client-side navigation; disabled social icon wrappers now meet WCAG 2.5.8 (`min-h-11 min-w-11`); proxy `PUBLIC_ROUTES` derives marketing prefixes from the marketing SSoT (`MARKETING_PUBLIC_PREFIXES`) instead of duplicating them; dropped vendor `defaultMenu` / `defaultSocialLinks` so unused lucide and react-icons no longer ship in the marketing bundle.
- **`LoginForm` email-in-href anti-pattern removed**: `signUpHref` is now static or carries only `return-url`. Previously the sign-up link included the typed email as a URL param, which could be sniffed from browser history or server logs. No functional change for users.

### Changed

- **ESLint-disable suppressions on vendor/compiler-generated files** (`theme-switcher`, `auth-modal`, `color-picker`, `search-input`, `data-table`, `admin-audit-log-table`, `file-upload`): added `/* eslint-disable */` suppression comments for pre-existing React Compiler and vendor warnings. No logic changes; keeps CI lint output clean without modifying platform code.

- **Marketing landing page (`(marketing)` route group):** `app/(marketing)/layout.tsx` (Navbar2 + Footer7 wrapper, no auth), `app/(marketing)/page.tsx` (Hero10 + OG/canonical metadata). Deleted the previous root `app/page.tsx` redirect. Three shadcnblocks blocks: `Navbar2` (desktop NavigationMenu dropdowns, mobile Sheet with SheetClose + `aria-label`, 44px touch targets), `Hero10` (headline, dual CTAs, hero image via `next/image`), `Footer7` (logo, social icons via `react-icons`, column link groups, legal links). `lib/marketing/site-config.ts` — SSoT for all marketing content (nav links, footer sections, social links, legal links, copyright text); components consume from here, no hardcoded strings.
- **Self-hosted marketing assets:** brand logos (shadcn, Vercel, Supabase, Tailwind, Pareto) and background pattern moved to `public/marketing/`. Removed `deifkwefumgah.cloudfront.net` from `next.config.ts` CSP `imgSrc` (CDN no longer needed). `next/image` serves all assets directly from the app.
- **CSP hardening:** CDN entry removed from `imgSrc` after self-hosting logos. CSP surface area reduced; fewer third-party origins in the allowlist.

- **Admin-editable legal pages (Settings > Legal tab):** `LegalPageEditor` component with rich text editor (Minimal Tiptap), preview dialog, and publish toggle. Content stored in `legal_pages` table with `get_legal_page`, `get_all_legal_pages`, and `upsert_legal_page` RPCs.
- **Public `/legal/terms` and `/legal/privacy` with DB-driven content:** pages now render published content from `legal_pages` table; fall back to placeholder when no published content exists.
- **`RichTextEditor` reusable component:** wrapper around Minimal Tiptap with dynamic import (`ssr: false`), toolbar, and controlled `content`/`onChange` API. Ready for reuse in blog posts, help articles, or email previews.
- **`HtmlRenderer` reusable component:** sanitized HTML display using `sanitizeHtml()` (`isomorphic-dompurify`). XSS prevention for any user-generated HTML content.
- **HTML sanitization via DOMPurify:** `lib/sanitize-html.ts` with `sanitizeHtml()` function; `jsdom@25.0.1` override for Vercel ESM compatibility.

- **Onboarding wizard (3-step Dialog modal):** `OnboardingFlow` (`components/onboarding/onboarding-flow.tsx`) renders on first login when `profiles.onboarding_completed_at IS NULL` (injected in `(app)/layout.tsx`). Three steps: Welcome, Brand Setup (reuses `BrandSettingsFields`), Done. Generic `StepWizard` shell (`components/onboarding/step-wizard.tsx`) provides progress bar, step counter, and next/back/skip footer. `BrandSettingsFields` (`components/admin/brand-settings-fields.tsx`) extracted from `BrandSettingsForm` as a controlled component with `onChange` callbacks and `hidePreview` prop, enabling reuse across both admin settings and the onboarding wizard. `completeOnboardingAction` server action (`lib/actions/onboarding.ts`) calls the new `complete_onboarding()` SECURITY DEFINER RPC which uses `app.bypass_trigger` GUC to set `profiles.onboarding_completed_at = now()`.

- **Account Notifications tab (shadcnblocks):** `NotificationsTab` (`components/account/notifications-tab.tsx`) replaced the empty state placeholder with a 3-category Switch-based notification preferences UI (Activity, Updates, Account — 6 items total). Sourced from shadcnblocks `settings-notifications3` block. Defaults are hardcoded; fork enhancement: wire switches to user DB preferences. `AccountTabs` wraps the tab in a Card for consistency with Profile and Security tabs. 3 shadcnblocks reference blocks registered: `settings-profile1.tsx`, `settings-profile2.tsx`, `settings-notifications3.tsx`.

- **Account deactivation UX (self-service):** `DangerZone` component moved to Account > Security tab and wired to `deactivate_my_account()` RPC. On success, session is signed out and user is redirected.
- **Login blocking screen:** `LoginForm` now detects `?reason=deactivated` (and any future blocking reason) and replaces the form with a full blocking state screen showing a support email. Magic link option is hidden via `LoginToggle` when a blocking reason is active.
- **`lib/auth/login-reasons.ts`** (NEW): SSoT module for login blocking states. Exports `BLOCKING_REASONS` string union and `REASON_MESSAGES` map (title + description per reason). Single place to add new blocking reasons.
- **`support_email` is_public flag** (migration `20260405220000`): `app_settings` row `support_email` promoted to `is_public = true` so `get_public_app_settings()` can return it to unauthenticated pages (login blocking screen).
- **`docs/features/account-deactivation.md`** (NEW): fork decision doc covering what the boilerplate provides, what each fork must decide (visibility, content cascade, emails, delete vs. deactivate), the JWT window security consideration, and the `requireActiveUser()` enforcement requirement for new route groups.

### Fixed

- **`deactivate_my_account` RLS silent failure** (migration `20260405221214`): added `IF NOT FOUND` guard after UPDATE so a blocked RLS operation raises P0002 instead of silently succeeding. Also revoked `EXECUTE` on `is_last_active_admin` from `authenticated` role (SECURITY DEFINER callers run as owner and don't need the grant; the previous grant allowed any user to probe org admin structure).
- **Sidebar scroll (BUG-001):** sidebar now stays fixed while only the main content area scrolls. SidebarProvider constrained to `h-svh overflow-hidden`, main content gets `overflow-y-auto`. `scrollToTop()` updated to target `#main-content` instead of `[data-sidebar-inset]`.
- **`Navbar2` mobile Sheet trailing slot touch target (WCAG 2.5.8):** wrapped the trailing slot `div` in a `min-h-11` container so the mobile sheet close area meets the 44px minimum touch target requirement.

### Added

- **`lib/config/app.ts`** (NEW): central `appConfig` object with fork-time toggles — `defaultAuthenticatedRoute` string and feature flags (`magicLink`, `oauth`, `twoFactor`, `impersonation`, `notifications`, `files`). `DEFAULT_AUTHENTICATED_ROUTE` in `lib/auth/redirect.ts` now reads from `appConfig` as SSoT.
- **`lib/supabase/edge.ts`** (NEW): typed `invokeEdgeFunction<T>()` wrapper around `supabase.functions.invoke()` returning a RORO `{ data, error }` envelope. Includes `EdgeFunctionError` custom error class with HTTP `status` and string `code`.
- **`lib/utils/format-date.ts`** (NEW): `formatDate`, `formatTime`, `formatDateTime` — locale-aware date/time formatters via `Intl.DateTimeFormat`. Accepts `Date`, ISO string, or Unix timestamp.
- **`lib/utils/sanitize.ts`** (NEW): `sanitizeSearchQuery` (escapes SQL LIKE special chars, returns empty string for blank) and `sanitizeFilename` (URL-decode, strip control chars and path separators, truncate to 255 by default).
- **`lib/validation/string-validation.ts`** (NEW): reusable Zod helpers `trimmedString(min?)` (trims then validates length) and `nonWhitespaceString` (rejects all-whitespace strings). SSoT for name field validation.
- **`supabase/functions/_shared/logger.ts`** (NEW): structured JSON logger for Deno Edge Functions. Exports `log(level, message, context?)` plus `logInfo`, `logWarn`, `logError` helpers. Outputs JSON to stdout for Supabase log aggregation.
- **`supabase/functions/_shared/rate-limit.ts`** (NEW): in-memory token-bucket rate limiter for Edge Functions. `InMemoryRateLimiter({ maxRequests, windowMs })` + `rateLimitKeyFromRequest(req)` helper. State resets on cold starts — suitable for soft limits.
- **`tests/helpers/security.ts`** (NEW): shared test fixtures for security assertions — SQL injection strings, XSS payloads, path traversal strings, and `inspectErrorForLeaks()` helper that asserts error messages do not expose internal paths, DB identifiers, or raw stack traces.
- **`lib/utils/format-number.ts`**: added `formatPrice(value, currency?)` (integer cents to locale currency string) and `formatFileSize(bytes)` (byte count to human-readable string with binary prefixes).
- **RLS `auth.uid()` wrap** (migration `20260404044911`): wrapped bare `auth.uid()` in `(SELECT auth.uid())` across 7 RLS policies — query-planner evaluates once per statement instead of once per row. Policies: SELECT on `profiles`, `organizations`, `system_logs`; INSERT/UPDATE/DELETE on storage `avatars` bucket.
- **`app/error.tsx`**: chunk error detection for stale Next.js deploys — catches `ChunkLoadError` and `Loading chunk N failed` messages and shows a "new version available" banner with a hard refresh button instead of a generic error state.
- **Pagination UX**: hide page navigation controls when result set fits on a single page (`totalPages <= 1`). Reduces visual noise on small datasets (`components/data-table/data-table-pagination.tsx`).
- **Sidebar-aware scroll-to-top** (`components/data-table/table-pagination-shared.tsx`): `scrollToTop()` now detects sidebar layout and scrolls the `main` element instead of `window`, preventing double-scroll when the sidebar has its own scroll context.
- **Toast deduplication** (`components/ui/sonner.tsx`): monkey-patch on `sonner` prevents identical toasts from stacking within a 300ms window. Eliminates duplicate toasts from optimistic update + server confirmation firing in rapid succession.

- **`components/responsive-dialog.tsx`**: ResponsiveDialog composite component that renders Dialog on desktop and bottom Drawer on mobile using `useIsMobile`. Exports: `ResponsiveDialog`, `ResponsiveDialogContent`, `ResponsiveDialogHeader`, `ResponsiveDialogTitle`, `ResponsiveDialogDescription`, `ResponsiveDialogFooter`, `ResponsiveDialogClose`. Follows the official shadcn responsive dialog pattern.
- **Brand settings in admin portal** (`/admin/settings` General tab): app name, primary color (react-colorful hex picker with OKLCH conversion via culori), font family selector with live preview, border radius slider, logo upload via FileUpload. Live CSS preview via `useTokenPreview` hook (converts hex to OKLCH, derives foreground contrast, sets `--primary`, `--primary-foreground`, `--radius`, `fontFamily` on `<html>`, restores on unmount). JSONB shape validation in RPC (required keys, types, hex regex, range 0-16). Persists to `organizations.brand_settings` JSONB via `update_brand_settings` / `get_my_brand_settings` SECURITY DEFINER RPCs. `ColorPicker` reusable component wraps react-colorful in a Popover with hex input validation and external value sync with focus guard.
- **Overlay standard expansion** (`modal-sheet-drawer-patterns.md`): richer 7-row content-type decision matrix, Bottom Drawer guidance (mobile-native patterns, snap points), Right Drawer vs Right Sheet comparison (gesture behavior), ResponsiveDialog pattern documentation, Typography Inside Overlays reference table (9 element types), Dialog/AlertDialog spacing section.
- **shadcnblocks ecosystem updates** (`third-party-registries.md`, `shadcn-ecosystem.md`): documented Base UI support (Feb 2026, `base-vega` style) and Figma Kit v2 (Mar 2026). Pareto stays on `radix-vega` per ADR-0036.
- **`content-area-layout` standard** (`agent-os/standards/frontend/content-area-layout.md`): 10-section reference covering composition principles, tab panel anatomy, form anatomy, Card ownership, content density zones, overlay containers (Dialog/Sheet/Drawer), description rows, feedback containers, navigation menus, loading skeletons, and data table cell spacing (`h-13` on `<td>`, `px-3 py-2` cells). Design-system-enforcement Checks 9 (form/content spacing) and 10 (table cell/row spacing) reference this standard.
- **Design-system-enforcement Checks 11 and 12:** Check 11 flags sparse Sheet content (right/left side sheets with fewer than 3 distinct sections or no scrollable container); Check 12 flags `bg-black/30` or lower backdrop opacity on Sheet/Drawer overlays (correct threshold `bg-black/50`). References `modal-sheet-drawer-patterns` standard.
- **Design-system-enforcement Check 13:** Flags `flex items-center` on Sheet/Drawer description rows (label+value) where the value may wrap; fix: `items-start` + `pt-0.5` on label + `min-w-0 flex-1` on value. Codifies `content-area-layout` Section 6.
- **ADR-0053 Overlay component consistency:** All four overlay components (Sheet, Drawer, Dialog, AlertDialog) standardized: `bg-black/50` backdrop (no blur), `text-base font-semibold leading-none tracking-tight` title typography, close button before children in DOM (WCAG 2.4.3 focus order), header `px-4 pt-4`, footer `px-4 pb-4`. Sidebar layout rule: right Sheet default for detail views, `!w-full sm:max-w-lg` mobile full-width.
- **`frontend-review` 4 new overlay checks:** sparse content-fit (P1), internal padding consistency (P1), backdrop contrast (P2), mobile width for code/JSON content (P2). `modal-sheet-drawer-patterns` standard updated with sizing strategy, backdrop intensity, and internal spacing sections.

- **Search `minLength` gate** (`components/data-table/search-input.tsx`): `SearchInput` now enforces `minLength={3}` (default) before firing server-side search queries. pg_trgm indexes need 3-char trigrams for selectivity; shorter queries degrade to full scans. Passive hint in `text-muted-foreground` when below threshold. Clears stale results when user deletes below threshold. Standard: `frontend/data-table-interactivity`.
- **Audit log trgm indexes** (migration `20260403225618`): GIN trigram indexes on `audit_logs.action`, `entity_type`, `entity_id` for sub-ms ILIKE search on 1M+ rows. Optimized `get_admin_audit_logs` RPC: removed `CAST(id AS text) ILIKE` anti-pattern, fixed unnecessary CAST on entity_id.
- **`formatCompactNumber` utility** (`lib/utils/format-number.ts`): compact number formatter for pagination counts (1,234 / 12.3K / 1.2M). Standard: `frontend/number-formatting`.
- **Bulk seed script** (`scripts/seed-bulk-audit-logs.sh`): seeds 100K-1M audit log rows in 10K batches for local performance testing. Default seed reduced to 50 functional rows.
- **ADR-0056: UNION split COUNT for GIN activation** — multi-table ILIKE search COUNT on `get_admin_audit_logs` restructured to UNION split so GIN trgm indexes activate on both `audit_logs` and `profiles` independently. Benchmarked on 1M audit_logs: COUNT 2085ms → 210ms (10x), data fetch 500ms → 17ms (29x). Also: UUID-aware search (exact equality when UUID-shaped, no `id::text ILIKE`), count-once-cache (skip COUNT on cursor pages), `pg_class.reltuples` for unfiltered first page. Same UUID fix applied to `get_admin_users`.
- **Accent-insensitive search** (migrations `20260404013626`, `20260404013709`): `unaccent` extension + `immutable_unaccent()` IMMUTABLE wrapper for functional GIN index expressions. 3 profiles GIN trgm indexes recreated as functional indexes on `immutable_unaccent(column)`. 3 audit_logs indexes kept as raw-column (controlled values, no accents). Both search RPCs (`get_admin_audit_logs`, `get_admin_users`) wrap all ILIKE conditions with `immutable_unaccent()`. Searching "martinez" finds "Martínez", "munoz" finds "Muñoz". Standard: `database/accent-insensitive-search`.

### Changed

- **Pagination responsive layout for large page counts:** page number chips now use `min-w-9 px-2` (auto-grow) instead of fixed `size="icon"`. Numbers >= 1,000 show locale separators (101,000). `siblingCount=0` when `pageCount >= 100` at all breakpoints. Mobile with >= 100 pages shows only the current page chip. Summary text takes full width below `lg` breakpoint (`basis-full`) to prevent truncation on tablet with sidebar. Rail uses `flex-nowrap` to prevent line breaks.
- **Filter toolbar sidebar-aware breakpoints:** both admin tables (Users, Audit logs) and `SearchInput` now use `lg:` instead of `sm:` for inline filter layout and max-width. At tablet (768px) with sidebar, the content area is only ~428px; filters stack until `lg` (1024px, ~684px content area). Audit log selects grouped in `grid-cols-2` for tablet (matches Users pattern). New `design-system-enforcement` Check 21 prevents regression.

### Fixed

- **Audit logs "10 of -1 results"** (`get_admin_audit_logs`): `pg_class.reltuples` returns `-1` on tables never ANALYZEd (common after `db reset` + seed). Added `COUNT(*)` fallback when estimate is negative. Standard `database/count-strategies` updated with the gotcha and fallback pattern.
- **Search input focus loss on filter change** (`lib/hooks/use-admin-audit-logs.ts`): added `placeholderData: (prev) => prev` to `useAdminAuditLogs`. Without it, typing 3+ chars triggered a query key change where `data` became `undefined`, causing the `isLoading && !data` early return to render a skeleton and unmount the `SearchInput`. New rule: `react-query-enforcement` anti-pattern #9; new standard section: `frontend/data-table-interactivity` (Search Input Stability); new Check 22 in `design-system-enforcement.md`.
- **Search input text cleared when deleting back below minLength** (`components/data-table/search-input.tsx`): added `inputRef` guard to the `defaultValue` sync effect — when the user is actively typing (input has focus), external URL state changes no longer overwrite local input state. Previously, deleting from 3 to 2 chars fired `droppedBelowThreshold` which cleared the URL, which in turn cleared the input via the unguarded `useEffect([defaultValue])`.
- **SearchInput hint spacing:** wrapper div pattern (outer sizing > inner relative > hint in flow) prevents hint text from overlapping with the table below. Parent toolbar changed from `items-center` to `items-start` so sibling controls stay top-aligned.

### Changed

- **Audit log filter bar responsive layout:** search input now uses `sm:flex-1` to fill available horizontal space; action, entity type, and date range controls use `w-full sm:w-*` for mobile stacking. All 4 controls fit in a single row on desktop. Date picker width: `w-full sm:w-60`.
- **Audit log action badges unified to `secondary`:** removed per-action color variants (success/warning/destructive). All action type badges use the same neutral `secondary` variant. Avoids color noise when many distinct action types are present. Standard updated: `frontend/admin-ui-patterns`.
- **Audit log entity column improved:** entity type shown in `font-medium`, entity ID uses 12-char truncation with Tooltip showing the full ID on hover.
- **Audit log table chevron affordance:** added `ChevronRight` icon column to communicate row clickability.
- **Badge `success` variant added** (`components/ui/badge.tsx`): `bg-success/10 text-success border-success/20`. Available for non-audit badge use cases.

- **Pagination rail redesign (Option A):** Last-page chip conditionally suppressed when active page is far from end (`pagesAfterNeighborhood > siblingCount + 2`), producing compact rails like `1 … 7 8 9` instead of `1 … 7 8 9 … 20`. First-page chip uses `text-muted-foreground` when inactive. Previous/Next text always visible at all breakpoints (via `[&_span]:block` override). Algorithm: `getOffsetPaginationItems` v2. Cursor pagination unaffected.
- **Overlay fade timing standardized:** `DrawerOverlay` now includes `duration-100` to match Sheet, Dialog, and AlertDialog overlays. All four overlays share identical fade-in/fade-out timing.
- **Dialog optical center positioning:** `DialogContent` and `AlertDialogContent` changed from `top-1/2` (geometric center) to `top-[45%]` (optical center). The ~5% upward shift compensates for human visual perception bias toward the upper visual field, producing perceived vertical balance.
- **Table row height and cell padding:** `TableCell` uses `h-13` (52px, acts as min-height in CSS table layout) for uniform row height across mixed-content rows (avatar+text alongside plain-text). Moved from `min-h-13` on `<tr>` (CSS no-op) to `h-13` on `<td>`. `TableCell` defaults to `h-13 px-3 py-2`. Both values align with `content-area-layout` Section 10 and `spacing-scale` compact tier. `DataTable`, `DataTableSkeleton`, and admin settings roles matrix updated to match.
- **Badge color strategy simplified:** Admin badge helpers (`lib/admin/utils.ts`) reduced from multi-tier variants to 2 tiers max: `secondary` (neutral, default state) and `destructive` (exceptions needing attention). New helpers `getRoleBadgeVariant` and `getStatusBadgeVariant` centralize variant logic. Principle: "color = exception, neutral = expected state." Standard: `frontend/admin-ui-patterns`.
- **Tabs gap migration:** `account-tabs`, `admin-settings-tabs`, and `files-tab` (where applicable) migrated from `space-y-*` to `flex flex-col gap-*` for tab content composition. Aligns with `content-area-layout` Section 2 (gap over space-y) and design-system-enforcement Check 9.
- **Admin audit log detail panel:** migrated from bottom `Drawer` to right-side `Sheet` (`SheetContent side="right"`, `sm:max-w-lg`). Preserves page context on desktop; Sheet is the correct overlay for sidebar-based admin layouts per `modal-sheet-drawer-patterns`. Detail rows use `items-start` + `pt-0.5` label alignment per `content-area-layout` Section 6.

- **`auth-modal.tsx`**: migrated from Dialog to ResponsiveDialog (Dialog on desktop, bottom Drawer on mobile). Added portal cleanup `useEffect`.
- **`danger-zone.tsx`**: added portal cleanup `useEffect` (was missing per `modal-sheet-drawer-patterns` standard).
- **`sessions-list.tsx`**: reverted `AlertDialogContent` to `size="default"` (centered iOS-style layout mismatched desktop admin context).
- **`admin-users-table.tsx`**: added portal cleanup `useEffect`; reverted `AlertDialogContent` to `size="default"` (same reason).
- **`admin-settings-tabs.tsx`**: `AlertDialogAction` now uses `variant="destructive"` prop instead of inline className override.

### Fixed

- **`SearchInput` toolbar alignment:** hint text (`min-h-5` spacer div) was inflating the component's height to ~56px in flex toolbar rows, causing `items-center` to misalign it vs `h-9` Select triggers. Fixed by removing the static spacer and positioning the hint text with `absolute top-full` so it appears below the input without affecting the parent layout height.
- **Audit log detail Sheet label alignment:** label + value rows now use `items-start` / `pt-0.5` / `min-w-0 flex-1` so wrapped timestamps, entity text, and Before/After JSON blocks align correctly; user email on its own line; JSON blocks share `bg-muted`. Prevents floating label bug on multiline values.

### Fixed (full-review-loop 2026-04-03, 20 findings across 19 files)

- **`get_admin_users` RPC sort allowlist:** `is_active` was missing from the sort allowlist — `p_sort_by = 'is_active'` silently fell back to `created_at`. Now included. Migration: `20260403222749`.
- **`get_my_notifications` REVOKE:** anon role was able to call the function; `REVOKE ALL FROM PUBLIC` + `GRANT TO authenticated` added for defense-in-depth. Migration: `20260403222749`.
- **`SearchInput` debounce:** rewritten with ref-based debounce pattern (avoids stale closure bugs). Now syncs value from URL state on mount; X clear cancels pending debounce and fires immediately.
- **`ResponsiveDialog` Context refactor:** internal `useIsMobile` calls replaced with a React Context that shares open state — eliminates N-fold hook calls per render and prevents hook-count mismatches when conditionally rendering Dialog vs Drawer.
- **`DataTablePagination` useMemo:** page items now derived with `useMemo` instead of `useEffect` + `setState` — removes one render cycle on every pagination prop change.
- **`DataTableSkeleton` header row:** skeleton now includes a header row so column widths are stable during load (previously the header appeared only after real data arrived).
- **Dialog/Sheet close button DOM order:** close button moved before children in all overlay variants (Dialog, AlertDialog, Sheet, Drawer) for WCAG 2.4.3 focus order compliance.
- **`HorizontalOverflowHint` aria-hidden:** element is now `aria-hidden="true"` — purely decorative chevron hint was being announced by screen readers.
- **`NavUser` route constants:** hard-coded `/account` string replaced with `PORTAL_ROUTES.account` from `lib/routes.ts` for route SSoT compliance.
- **Audit log columns `DataTableColumnHeader`:** audit log table columns now use shared `DataTableColumnHeader` instead of plain text headers — consistent sort affordance with users table.
- Various small fixes: TypeScript type corrections, spacing alignment, icon size standardization, null guards on optional fields.

### Added

- **Data table interactivity standard:** `frontend/data-table-interactivity` covering search (descriptive placeholder, X clear, Escape, Pareto columns), column header sort (DataTableColumnHeader, CASE/WHEN RPC), structured filters, context-aware empty states, and ARIA live regions. Enforced via `frontend-review`, `code-review`, and `check-what-needs-updating` skills.
- **Shared components:** `DataTableColumnHeader` (sortable column headers with chevron indicators) and `SearchInput` (debounced search with clear button and Escape handler) in `components/data-table/`.
- **Admin users sort:** column header sorting on User, Role, Status, Joined columns; `get_admin_users` RPC now accepts `p_sort_by`/`p_sort_dir` with CASE/WHEN injection prevention; pg_trgm GIN indexes on `profiles(first_name, last_name, email)`.
- **Admin users search UX:** descriptive placeholder ("Search by name or email..."), "Clear filters" button, context-aware empty states (filtered vs truly empty), ARIA `role="status"` live region.
- **Cursor pagination:** optional **`onGoToFirst`** on **`CursorPagination`** (audit log table clears cursor stack); shared **`getPageLinkAriaLabel`** for chip **1** → **Go to first page**; exported **`canActivateCursorPageIndex`** in `lib/data-table/pagination-pages.ts` with Vitest coverage.
- **Horizontal table overflow hint:** `Table` supports optional **`horizontalOverflowHint`** (measured with `useHorizontalOverflow` + **Scroll** between chevrons). Enabled on **`DataTable`**, **Admin audit logs**, and **Admin settings** roles matrix. Tests: `tests/unit/hooks/use-horizontal-overflow.test.ts`.
- **Standards:** `agent-os/standards/frontend/ui-text-capitalization.md` (sentence case default for nav, titles, buttons, dialogs). **DAC:** `docs/product/fork-checklist-ui-copy.md` (human checklist for fork teams: sentence vs hybrid vs title case). Indexed in `agent-os/standards/index.yml` and `docs/index.yml`.

### Changed

- **RPC response envelope (notifications):** `get_my_notifications` migrated from `RETURNS TABLE` with `total_count` per row to `RETURNS json` with flat `{data, total, page, page_size, total_pages}` envelope. Aligned with `supabase/response-envelope` standard. All list RPCs now use the same envelope pattern.
- **Data table page composition:** Filters + table + pagination now wrapped in a single `flex min-w-0 flex-col gap-4` div in `AdminAuditLogTable`, `AdminUsersTable`, and `DataTableToolbar`. Removed `pb-4`/`py-4` anti-pattern (margin-free components). Standards updated: `spacing-scale`, `content-area-layout`, `admin-ui-patterns`, `design-system-enforcement`.

### Fixed

- **Admin audit log detail sheet:** label + value rows use **`items-start`** / **`pt-0.5`** / **`min-w-0 flex-1`** so wrapped timestamps and entity text align correctly; user email on its own line; Before/After JSON blocks share **`bg-muted`**. Enforcement: **`design-system-enforcement`** Checks 10 (multiline table cells) and 13 (Sheet description rows); **`frontend-review`** skill checklist aligned; **`content-area-layout`** documents the pattern.
- **Table:** header rows use **`TableRow suppressHover`** in `DataTable` and audit log table so column labels no longer pick up body row hover styles.
- **Admin tables:** read-only **`Badge`** cells (Users role/status, Audit action) use **`pointer-events-none cursor-default`** to avoid button-like hover affordance.

### Changed

- **UI copy:** sentence case across admin nav, breadcrumbs, audit/settings pages, roles matrix row labels, auth `metadata.title`, legal placeholders, consent/cookie links, password-reset email CTA, and related tests. Cross-refs in `naming-conventions`, `admin-ui-patterns`, `app-snapshot`, `template-capabilities`, and `routes` inventory aligned.
- **RPC response envelopes:** `get_admin_users` and `get_organization_members` renamed `users`/`members` to `data`, `pages` to `total_pages`, added `page_size`. `get_admin_audit_logs` flattened from nested `pagination.{hasMore, cursor}` to flat `has_more`/`next_cursor` (snake_case). `get_organization_members` now accepts `p_page_size` (default 20, max 100). Aligned with `supabase/response-envelope` standard.
- **Horizontal overflow hint:** treat overflow as visible only when **`scrollWidth` exceeds `clientWidth` by more than 8px**; hint sits **above** the bordered table frame (same vertical group, **no** divider line); default frame is **`rounded-md border`** on the scrollport ( **`overflowScrollFrameClassName=""`** in **Card** contexts, e.g. settings matrix).
- **Table:** export **`TableWithOverflowHint`** (`Table` + measured overflow hint) so data grids do not repeat `horizontalOverflowHint`; **`DataTable`**, **`DataTableSkeleton`**, audit log table, and settings roles matrix use it.
- **Docs:** `template-capabilities.md` adds **How to read this document** (macro P0/P1/P2, stack-layer index, link to per-RPC tiers). `db-functions.md` regroups RPCs into **Tier P0 / Tier P1 / Tier P2**, fixes RLS helper table markup, and moves trigger-only `broadcast_app_settings_change` reference to `triggers.md` only. `app-snapshot.md` RPC and Vitest counts aligned with inventory.
- **Docs:** `app-snapshot.md` + `template-capabilities.md` document measured table overflow affordance and **Vitest 31 files / 393 tests**; `scrollbar-overflow-patterns.md` surface matrix **Table** row matches **+8px** threshold and hint placement.
- **Standards:** New `scrollbar-overflow-patterns.md` (levels A/B/C, chrome vs data, optional measured table hint). `navigation-patterns` and `responsive-design-patterns` tab-strip recipes now include **`no-scrollbar`** and **`overflow-y-hidden`** (extends prior Pareto horizontal-overflow + mobile tabs work). `agent-os/standards/index.yml` indexed.
- **Tooling:** `frontend-review` skill references `scrollbar-overflow-patterns`; `create-agentos-standard` adds aliases **create-standard**, **createstandard**.

- **Route SSoT:** `lib/routes.ts` exports **`ADMIN_ROUTES`**, **`PORTAL_ROUTES`**, **`ADMIN_BREADCRUMB_SEGMENTS`**; consumed by `app-sidebar`, `site-header`, `next.config` redirects, and **`DEFAULT_AUTHENTICATED_ROUTE`** (`lib/auth/redirect.ts` → `PORTAL_ROUTES.dashboard`). Documented in `agent-os/standards/global/naming-conventions.md` and technical inventory `utilities.md`.
- Admin audit viewer URL: canonical path **`/admin/audit-logs`** (folder `app/(app)/admin/audit-logs/`); **`/admin/audit-log`** and **`/admin/audit-log/`** → **`/admin/audit-logs`** permanent redirects in `next.config.ts`. Sidebar, breadcrumbs (`audit-logs` segment), and column imports updated.
- Admin **Audit logs** screen: nav, page title, metadata, site header breadcrumb, and Roles matrix row label use **Audit logs** (plural, sentence case), aligned with `audit_logs`. Documented in `agent-os/standards/global/naming-conventions.md` (UI copy, admin list screens) and `admin-ui-patterns.md`. Detail sheet title: **Audit log entry** (single row).
- Admin table pagination: shared **`TablePaginationSummaryText`** for left footer copy (offset, cursor, row selection); same typography and `truncate`/`min-w-0` as Users.
- **Offset admin pagination (phase 2):** `DataTablePagination` uses **`PaginationLinkButton`**, **`PaginationPreviousButton`**, and **`PaginationNextButton`** (`components/ui/pagination.tsx`) with **`getOffsetPaginationItems`**: **`pageCount === 0`** → no page buttons; **`=== 1`** → single active **1**; multi-page → ellipsis. Rail at **all** breakpoints; redundant **"Page X of Y"** removed; active page click **no-op**. **`TablePaginationShell`** stays a plain flex bar (no decorative border/fill).
- **Docs:** DAC runbook **`docs/architecture/patterns/admin-table-pagination.md`** (file map, restore checklists, search strings); indexed in `docs/index.yml`; cross-linked from ADR-0049, `admin-ui-patterns.md`, `pagination.md`, technical inventory, `template-capabilities.md`.
- Admin pagination copy: **compact** footer totals (`No results`, `1 result`, `{n} results`); full **"Showing …"** behind flags (search **`PARETO_PAGINATION_RANGE_COPY`**). **Rows-per-page:** with **`SHOW_ADMIN_ROWS_PER_PAGE_SELECT`** **`true`** (current default), the control is visible from **`lg`** up; **Users** and **Audit logs** use nuqs **`page-size`** and pass it to hooks/RPCs. With the flag **`false`**, **`RowsPerPageSelect`** renders nothing and fetches should use **`FIXED_ADMIN_TABLE_PAGE_SIZE` (10)**. Hints: **`PARETO_ADMIN_ROWS_PER_PAGE_UI`**.
- Admin table pagination **visual hierarchy**: summary uses `text-muted-foreground`; “Rows per page” and numeric rail use `text-foreground` + `font-medium` where applicable. Documented in `admin-ui-patterns.md` and `pagination.md`.
- Account page: unified cross-tab consistency (section wrappers, headings, separators, spacing).
- Session management: action button moved inside Card for consistency with Danger Zone pattern.

### Security

- FORCE RLS on `user_consents` and `user_files` tables: both tables now enforce `ALTER TABLE ... FORCE ROW LEVEL SECURITY` so the `postgres` role also obeys RLS policies (migration `20260331035653`).
- `search_path` hardened on all existing RPC functions and trigger functions that were missing explicit `SET search_path` declaration — prevents schema-injection attacks (migration `20260331035654`).
- COOP header added to `next.config.ts`: `Cross-Origin-Opener-Policy: same-origin` isolates the browsing context from cross-origin popups, enabling SharedArrayBuffer and improving security posture.
- Password max length: `passwordSchema` and `signUpPasswordSchema` in `lib/auth/password-schemas.ts` now enforce a 128-character maximum to prevent DoS via hashing extremely long strings.
- `recordConsentAction` server action hardened with Zod validation on all inputs (`consent_type`, `version`, IP, user-agent) — rejects malformed data before it reaches the RPC.
- OTP token sanitized in `app/(auth)/confirm/route.ts` log output: token is now masked before logging to prevent accidental token leakage in server logs.

### Fixed

- **Admin Settings** (`/admin/settings`): `TabsList` adds **`no-scrollbar`** and **`overflow-y-hidden`** so the horizontal tab strip scrolls without a native scrollbar track (wheel/trackpad/touch unchanged).
- **Admin Settings** (`/admin/settings`): prevent document horizontal scroll on narrow viewports by making the tab list scroll internally (`Tabs` `min-w-0 w-full`, `TabsList` `max-w-full overflow-x-auto`) and by stacking label/control rows on small screens with `min-w-0` on copy blocks.
- **Admin Settings** tabs: `TabsList` uses **`justify-start`** (shadcn default `justify-center` centered overflow content and hid **General** off the left); each **`TabsTrigger`** uses **`flex-none`** so default `flex-1` does not break scroll. Standards (`responsive-design-patterns`, `navigation-patterns`) and global UI skills updated to match.

- Admin table pagination: rows-per-page **hidden below `lg`** (tablet + sidebar relief); Users **Joined** column **`hideBelowLg`**; pagination nav `min-w-0` / flex fixes; chevron SVGs `block` for optical centering. `DataTable` column `meta` supports `hideBelowLg`; empty-state `colSpan` uses visible leaf columns.
- `CookieConsentBanner`: added `pointer-events-none` to non-interactive wrapper elements to prevent invisible click traps blocking the page content behind the banner.
- `NavUser` component: added Account link to the user dropdown menu for direct navigation to `/account` from any page in the app shell.

### Added

- Admin pagination consistency: created `CursorPagination` component (`components/data-table/cursor-pagination.tsx`) for cursor-based tables (Audit Logs). Both `DataTablePagination` and `CursorPagination` now share the same `<nav>` wrapper structure with results count on the left ("Showing X-Y of Z" / "No results" for offset, "Showing X results" / "No results" for cursor) and optional "Rows per page" selector. `CursorPagination` accepts `pageSize` + `onPageSizeChange` props; the Audit Logs page stores `page-size` in URL state via nuqs. Added ADR-0049 (cursor pagination for append-only tables). Added `totalCount` prop to `DataTable`/`DataTablePagination` for offset result display. Updated standards: `admin-ui-patterns.md` (pagination components + column width constraints), `spacing-scale.md` (pagination anti-patterns), `design-system-enforcement.md` (auto-flag inline nav and `py-4` on pagination).

### Fixed

- Pagination components (`DataTablePagination`, `CursorPagination`): removed `pt-4` internal spacing; parent wrapper now controls gap via `flex flex-col gap-4` (margin-free component pattern). Fixed inconsistency where Audit Logs table + pagination were siblings without a wrapper while Users had one via DataTable.
- `DataTablePagination`: removed `min-h-11` from pagination select (was forcing visual height to 44px, breaking density).
- Admin Users + Audit Logs table User columns: added `min-w-0` + `truncate` to prevent long names/emails from expanding column widths unexpectedly.
- Actions column header: changed `header: ""` to `header: () => <span className="sr-only">Actions</span>` for screen reader accessibility.

### Added

- Spacing system standardization: extracted `PageShell` component (`components/page-shell.tsx`) for all `app/(app)/` pages with title+description+Separator pattern. Fixed double padding (removed `p-4 lg:p-6` from layout `<main>`). Unified Users toolbar (search + filters same row, `flex flex-wrap gap-3`). Fixed Tabs tab-to-content gap (`className="gap-6"` on Account tabs). Added `agent-os/standards/frontend/spacing-scale.md` (8px grid reference). Updated `design-system-enforcement.md` with checks 6 and 7 (spacing scale violations, tab spacing override).

- Unit test suite expanded to 28 files, 300+ tests (up from 6 files, 78 tests): added P0 tests for auth security gaps (callback route, confirm route, logout, password schemas, redirect validation, server actions, password validation), P1 tests for business logic (consent, error mapping, all 4 admin/profile/settings hooks, create-notification, observability facade, server-side avatar signed URL, file-actions Server Actions), and P2 tests for utilities (audit constants, observability environment detection, cn() class merger). Fixed 5 pre-existing broken test files. Added 5 agent-os standards extracted from memory (nextjs-not-found-route-groups, radix-portal-gotchas, turbopack-cache-gotchas, worktree-safety, reactquery-devtools-production-gating).

### Changed

- `PostHogProvider` (Phase 17): initialization is now consent-gated — PostHog only inits after user grants cookies. Calls `posthog.opt_out_capturing()` + `posthog.reset()` on revoke and `posthog.opt_in_capturing()` on re-grant. Cross-tab consent changes handled via `subscribeToConsentChanges()`.

### Added

- Phase 13 Auth Enhancements: magic-link (passwordless) login via `MagicLinkForm` + `signInWithOtp` (4 async states); `LoginToggle` client component manages toggle between password and magic-link methods on `/login`.
- OAuth provider support: `OAuthButtons` (Apple + GitHub) reads `NEXT_PUBLIC_AUTH_PROVIDERS` env var; PKCE callback route at `app/(auth)/callback/route.ts` exchanges code for session.
- `AuthModal` component: controlled Dialog overlay rendering `LoginForm` or `SignUpForm` for in-page auth flow without full navigation.
- `AuthSplitLayout` left panel upgraded with branding copy + `dot-grid-pattern` CSS class (defined in `globals.css`).
- `lib/auth/server-actions.ts`: added `logAuthEvent` helper for `magic_link_request` events.
- `.env.example`: added `NEXT_PUBLIC_AUTH_PROVIDERS` env var documentation.
- Cookie consent system (Phase 17): `CookieConsentBanner` component + `lib/consent/` utilities (`getConsentStatus`, `setConsentStatus`, `subscribeToConsentChanges`). SSR-safe, cross-tab sync, localStorage-backed. CONSENT_GRANTED_EVENT bridges banner to PostHog.
- Legal pages expanded (Phase 17): `/legal/privacy` (7 sections, GDPR/CCPA rights) and `/legal/terms` (9 sections) with canonical URL metadata.
- Custom 404 pages: `app/not-found.tsx` (public, "Back to home") and `app/(app)/not-found.tsx` (authenticated, inside sidebar layout, "Back to portal"). Catch-all `app/(app)/[...not-found]/page.tsx` activates the route-group 404 via explicit `notFound()` call.
- `app/(app)/layout.tsx`: wrapped `SidebarProvider` with `TooltipProvider` (required because sidebar internals use `<Tooltip>`).
- `app/layout.tsx`: added `bg-background text-foreground` to `<body>` (fixes transparent background) and `suppressHydrationWarning` (prevents browser extension hydration crashes).

- Email infrastructure (Phase 2): `lib/email/` with Resend SDK wrapper (`sendEmail`), dev fallback (logs to console when no API key), 3 React Email templates (welcome, password-reset, email-change), `send-email` Edge Function with HTML escaping + URL validation + auth restriction, `email_logs` table with `log_email` SECURITY DEFINER RPC
- In-app notifications (Phase 2): `notifications` table with RLS (users see own, admins see all), 5 RPCs (`get_my_notifications`, `mark_notification_read`, `mark_all_notifications_read`, `get_unread_notification_count`, `create_notification`), React Query hooks with optimistic updates, `NotificationBell` + `NotificationList` UI components, Realtime subscription via `postgres_changes`
- App settings Realtime broadcast (Phase 2): `broadcast_app_settings_change` trigger + `useRealtimeAppSettings` hook for instant cache invalidation
- Edge Function shared modules: `_shared/cors.ts` (origin whitelisting), `_shared/supabase-client.ts` (service + auth client factories), `_shared/email.ts` (Resend wrapper for Deno)
- Storage architecture: avatars bucket changed to private (signed URLs, 300s expiry), new `app-assets` public bucket for admin-managed branding. Entity-based bucket naming convention. ADR-0033.
- `lib/storage/avatars-server.ts`: server-side signed URL generation for avatar display.
- `lib/storage/constants.ts`: shared storage constants (AVATARS_BUCKET, SIGNED_URL_EXPIRY_SECONDS).
- Admin RPCs (Phase 1D): `is_last_active_admin`, `deactivate_my_account`, `deactivate_user`, `reactivate_user`, `get_admin_users` — full account deactivation layer with last-admin guard and TOCTOU-safe locking.
- `lib/audit/types.ts`: `AUDIT_ACTIONS` and `ENTITY_TYPES` constants for consistent `logAudit()` call signatures across the codebase.
- `danger-zone.tsx` now wired to `deactivate_my_account()` RPC — account deactivation fully functional.

### Fixed

- CSP: added local Supabase URL to `connect-src` and `worker-src blob:` for image compression workers. Login and avatar upload were silently blocked in local dev.
- `update_my_profile` RPC: updated avatar_url validation from `https://` prefix to storage path format (required after private bucket migration).
- PG17 compatibility: replaced `set_config('role', 'service_role', true)` trigger bypass pattern with custom GUC `app.bypass_trigger` in all SECURITY DEFINER functions that modify protected profile fields (`deactivate_my_account`, `deactivate_user`, `reactivate_user`, `update_member_role`). See ADR-0034.

### Security

- CSP headers in `next.config.ts`: `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `Strict-Transport-Security (HSTS)`.
- Avatar upload: magic bytes MIME validation in `lib/storage/avatars.ts` (JPEG, PNG, WebP, GIF). Rejects spoofed content-type files before compression.
- `user_consents.document_version` capped at 50 chars via DB constraint (`document_version_max_length`) to prevent abuse.

### Fixed

- Server Actions moved from `app/(auth)/actions.ts` to `lib/auth/server-actions.ts` — proper Server Action layer separation; no business logic in the `app/` directory.
- `logAuthEvent` try/catch added — fire-and-forget auth event logging no longer propagates errors to callers.
- `lib/logging/index.ts`: dev `console.error` fallback on RPC failure for local visibility.
- `lib/observability/index.ts`: dev `console.warn` fallback when PostHog is not configured.
- Auth forms: persistent `aria-live` regions (not conditional) for correct screen reader announcements.
- CSP `font-src` directive added for Google Fonts support when used in forks.
- `AuthFormSkeleton`: `variant` prop + `aria-busy` attribute for correct loading semantics.
- Consent timing: consent recorded after successful sign-up (not before) to avoid orphan records.

### Added

- Auth UI/UX improvements (Phase 1A): all 5 auth forms migrated to react-hook-form + Zod v4; shared `passwordSchema` + `signUpPasswordSchema` in `lib/auth/password-schemas.ts`.
- `PasswordInput` component: reusable Input wrapper with eye toggle for show/hide password.
- `PasswordStrengthMeter` component: 4-segment colored bar showing password strength, consuming `PASSWORD_RULES` as SSoT.
- `PasswordRequirementsChecklist` component: animated checklist of password requirements per rule.
- `AuthFormSkeleton` component: shared Suspense fallback for all 4 auth pages.
- GDPR consent system: `user_consents` table (append-only), `record_consent` + `check_user_consent` RPCs, feature-flagged T&C checkbox on sign-up (disabled by default via `CONSENT_CONFIG`).
- `recordConsentAction` Server Action in `app/(auth)/actions.ts`: captures real IP + user-agent for consent audit trail.
- Legal placeholder pages: `/legal/terms` and `/legal/privacy` with `<main>` landmark layout. Ready for fork customization.
- `returnUrl` support on login form with whitelist validation to prevent open redirect.
- `lib/auth/consent-config.ts`: feature flag (`ENABLE_TOS_CONSENT`) + consent version SSoT.
- Feature Registry scaffold: `features/registry.json` (module schema), `features/README.md` (philosophy + CLI roadmap), `features/social-auth/README.md` (manual install guide for Google OAuth). Registry designed for future `npx pareto add <feature>` CLI automation. See ADR-0027.
- `ErrorState` reusable component: Alert-based error display with title, description, and optional retry button. Used by all error boundaries.
- `useReportBoundaryError` hook: DRY pattern for error boundary observability reporting. Replaces duplicated `useEffect` + `reportError` in error.tsx files.
- `PASSWORD_RULES` shared array in `lib/auth/validate-password.ts`: SSoT for password policy consumed by both validator and strength UI.
- t3-env validation (`lib/env.ts`): all env vars validated at build time via Zod. Replaces `process.env.X!` non-null assertions across all Supabase clients and observability modules.
- SEO baseline: `app/robots.ts` and `app/sitemap.ts` for search engine discoverability.
- Husky + lint-staged: pre-commit hooks for eslint + prettier on staged files.

### Fixed

- WCAG AA contrast: `text-destructive` token adjusted for both light mode (45% L) and dark mode (65% L) to meet 4.5:1 minimum ratio.
- Open redirect in `/confirm` route: `safeRedirectPath` validates relative paths, blocks backslash bypasses and encoded variants.
- Auth error page: replaced raw error codes with user-friendly message map + "Back to login" link. Now uses `ErrorState` component.
- Accessibility: added `<main>` landmark to auth layout, `aria-label` to nav and theme switcher, `sr-only` + `aria-label` on file input, fixed stale `aria-describedby` on password field.
- Email change form: added same-email guard, fixed nearly invisible ghost button.
- `performLogout` now best-effort (swallows errors, always redirects).
- Sessions sign-out dialog: disabled button during loading.
- Avatar upload: added `compressed.size === 0` guard for corrupt file detection.
- Logout page: shows "Signing out..." instead of blank screen.

### Changed

- All 4 auth page.tsx files wrapped in Suspense with `AuthFormSkeleton` fallback.
- `UpdatePasswordForm`: now redirects to `/login` with 5-second countdown (was redirect to `/protected`).
- `ForgotPasswordForm`: email persisted and shown in success state.
- `components/account/password-form.tsx`: migrated to shared password components (PasswordInput, PasswordStrengthMeter, PasswordRequirementsChecklist) for consistency.
- `app/(auth)/sign-up-success/page.tsx`: added "Back to login" CTA.
- `lib/supabase/proxy.ts`: added `/legal` prefix to PUBLIC_ROUTES.
- Env vars migrated from `process.env.X!` to t3-env validated `env.X` across all 4 Supabase clients + observability. Removed `hasEnvVars` tutorial leftover.
- DangerZone section hidden on account page until `deactivate_my_account` RPC ships (Phase 1D).
- Observability flags module: client-only with dynamic import (was static `posthog-js` import).
- OTP type validation: `/confirm` route now validates against known `EmailOtpType` values.
- Simplified role system: collapsed `roles` + `user_roles` tables into `profiles.app_role` + `profiles.org_role` columns (ADR-0028). Consolidated `assign_role` + `revoke_role` into single `update_member_role` function.
- Reordered `profiles` columns using semantic grouping: PK, identity, tenancy, status, optional, lifecycle, audit (ADR-0029). Updated `column-ordering` standard from rigid FK-first to semantic grouping.
- Renamed seed users and orgs: App Admin / Standard Org Owner / Standard Org Member in Northwind + Acme (names communicate roles at a glance)
- `scripts/dev-start.sh`: removed `--no-backup` flag from `supabase stop` to preserve local data across restarts
- `supabase/config.toml`: disabled Google OAuth provider (no credentials in base; aligns with ADR-0027). Section present for reference but `enabled = false`.
- `components/login-form.tsx` and `components/sign-up-form.tsx`: removed `OAuthButton` + Separator (OAuth moved to `features/social-auth` feature module per ADR-0027).

### Removed

- `roles` and `user_roles` tables (replaced by `profiles.org_role` column)
- `assign_role()` and `revoke_role()` functions (replaced by `update_member_role()`)
- `components/auth/oauth-button.tsx` — moved to feature module (install via `features/social-auth/README.md`)
- `app/(auth)/callback/route.ts` — moved to feature module (install via `features/social-auth/README.md`)
- `tests/unit/auth/oauth-callback.test.ts` — OAuth callback tests removed with the feature
- `/callback` removed from `PUBLIC_ROUTES` in `lib/supabase/proxy.ts`

### Added

- `supabase/migrations/20260318151511_org_auto_create.sql` — org auto-create on signup: `auto_create_profile()` rewritten to create org → profile → owner role in one transaction; `is_name_custom` flag on `organizations` (false = auto-updates with first_name, true = locked).
- `update_my_organization_name(p_name)` RPC — sets org name and locks auto-naming permanently (`is_name_custom = true`); SECURITY DEFINER; validates 2–100 chars.
- `useUpdateOrganizationName()` hook (`lib/hooks/use-profile.ts`) — mutation wrapper for `update_my_organization_name`; invalidates profile cache on success.
- `agent-os/standards/database/cursor-pagination.md` — keyset pagination standard: decision table, Shopify benchmarks (444x speedup at 100K depth), compound sort OR pattern, opaque cursor encoding, bidirectional navigation, RPC skeleton.
- `agent-os/standards/global/description-writing-style.md` — description writing standard: active voice, entity + action + domain, AI-searchable, ASCII-only.
- `agent-os/standards/global/spec-driven-development.md` — SDD standard: Spec → Tests → Implementation order, mandatory spec triggers, minimal spec template, SDD+TDD relationship.
- Admin portal (Phase 16): `/admin/users` user management table with role change, deactivate/reactivate actions and audit logging. Audit Logs viewer at **`/admin/audit-logs`** (legacy **`/admin/audit-log`** redirects with 308) with cursor pagination, nuqs URL filters (action, entity type, date range), and Sheet detail panel with JSON diff. `/admin/settings` with 4 tabs (General + Danger Zone, Auth & Security, Notifications, Roles & Permissions read-only per ADR-0046). All admin routes protected by `requireRole("admin")`. New RPCs: `update_user_app_role`, `get_admin_audit_logs`. Composite index on `audit_logs(created_at DESC, id DESC)` for cursor pagination. 53 unit tests.

### Changed

- Foundation cleanup: removed 11 demo/tutorial components (hero, logos, deploy button, env warning, tutorial steps, data-table-demo), rewrote landing and protected pages as minimal fork-ready placeholders
- Toaster configured with `richColors`, `closeButton`, `position="bottom-right"` in root layout
- `error.tsx` raw button replaced with shadcn `Button`; custom skeleton divs replaced with `Skeleton` component in `update-password-form`
- `aria-invalid` and `aria-describedby` added to all auth and account form inputs (login, sign-up, forgot-password, update-password, password, email-change)
- Protected layout restructured: `<nav>` moved outside `<main>` into `<header>` for correct WCAG 1.3.6 landmark nesting
- Suspense fallback skeletons added for AuthButton in landing and protected layout
- Auth pages migrated to `(auth)` route group: clean URLs (`/login`, `/sign-up`, `/forgot-password`), shared centered layout, explicit `PUBLIC_ROUTES` allowlist in `proxy.ts` ([ADR-0025](docs/decisions/0025-auth-route-group.md))
- `update_my_profile()` RPC promoted from SECURITY INVOKER to SECURITY DEFINER — required to write `organizations.name` when `first_name` changes.
- `get_my_profile()` now returns `organization_name` (LEFT JOIN organizations) in addition to existing fields.
- `lib/auth/types.ts` — `UserProfile` interface gains `organization_name: string | null` field.
- `lib/hooks/use-profile.ts` — `Profile` type gains `organizationName` field; `toProfile()` mapper updated; staleTime corrected to `CACHE_TIERS.STABLE`.
- `agent-os/standards/frontend/pagination.md` — updated with Previous/Next/jump navigation rules, backend strategy table (offset vs cursor vs `useInfiniteQuery`), code examples, cross-references to `database/cursor-pagination`.
- `supabase/seed.sql` — organizations seed row includes `is_name_custom = true` for the dev org.

---

## [2026-03-16-phase1c-account-oauth-avatars]

### Added

- Account management page (`/account`) — profile form (avatar upload/remove, first/last name), email change with OTP confirmation, password change with 4-rule strength indicator, active sessions list with revoke-others, danger zone with typed-DELETE confirmation.
- Google OAuth — `OAuthButton` component, `[auth.external.google]` config in `supabase/config.toml`, `/auth/callback` route handler (code exchange, `identifyUser`, `trackEvent`).
- Avatar storage — `avatars` Supabase Storage bucket (public, 5 MB, image/\* MIME), 4 RLS policies (owner upload/update/delete via `split_part` path ownership check, public read). Migration: `20260316045508_avatar_storage.sql`.
- `lib/storage/avatars.ts` — `uploadAvatar()` (WebP compression via `browser-image-compression`), `removeAvatar()` (no-op by design), `getAvatarPublicUrl()`.
- `lib/utils/initials.ts` — `getInitials()` with 5-level fallback cascade (first+last → first 2 → first 1 → last 2 → last 1 → email[0] → "U").
- `UserAvatar` component (`components/ui/user-avatar.tsx`) — Radix Avatar wrapper with initials fallback; bypasses Radix when `src` is null to avoid AvatarFallback flash timing bug.
- `lib/supabase/service.ts` — service-role Supabase client for server-only admin operations (bypasses RLS).
- Tests: `tests/unit/auth/oauth-callback.test.ts` (5 tests), `tests/unit/storage/avatars.test.ts` (7 tests), `tests/unit/utils/initials.test.ts` (13 tests, 100% branch coverage).

### Changed

- `components/login-form.tsx` and `components/sign-up-form.tsx` — added `OAuthButton` + Separator for Google OAuth.
- `supabase/config.toml` — added `[auth.external.google]` section with env var refs.
- `.env.local.example` — added `SUPABASE_AUTH_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_GOOGLE_SECRET`.
- `agent-os/standards/supabase/service-role-client.md` — new standard documenting service-role client usage and restrictions.
- `app/account/page.tsx` — switched from `requireAuth()` (JWT-only) to `requireActiveUser()` (DB round-trip) to enforce deactivation checks on the account page.
- `lib/storage/avatars.ts` — added `"use client"` directive; `uploadAvatar` accepts explicit `userId` param instead of reading from auth context.
- `lib/logging/index.ts` — uses `reportError()` from `lib/observability/` instead of `console.error` for server-side error surfacing.

### Fixed

- `danger-zone.tsx` — calls `signOut()` and redirects to `/auth/login` after deactivation (previously did not sign out).
- `oauth-button.tsx` — added error recovery state and `aria-hidden` on decorative SVGs for a11y compliance.
- `profile-form.tsx` — added `role=alert` + `aria-describedby` on error messages; Save button disabled during avatar upload.
- `auth/callback/route.ts` — replaced `console.error` with `reportError()` + `logError()` for production-grade error surfacing.
- `sessions-list.tsx` — destructive "revoke others" action now uses `AlertDialog` for confirmation.
- `update-password-form.tsx` — uses `onAuthStateChange` with `PASSWORD_RECOVERY` event check to avoid race condition on session state.
- `user-avatar.tsx` — corrected contrast tokens to use semantic design system values.
- `password-form.tsx` — strength indicator uses semantic design tokens instead of hardcoded color classes.

---

## [2026-03-16-logging-security-fixes]

### Changed

- Revoked `EXECUTE` on `log_audit_event()`, `log_analytics_event()`, `log_integration_event()` from the `authenticated` role — these RPCs are now `service_role` only, matching the `log_event()` pattern.
- Added `FORCE ROW LEVEL SECURITY` to `audit_logs`, `analytics_events`, `integration_logs`.
- Hardened SELECT policies on the three logging tables to explicitly target `TO authenticated` (defense-in-depth).

### Fixed

- Route guard in `proxy.ts` now correctly preserves `returnUrl` for post-login redirect.
- Auth forms now use `handleAuthError()` for safe `unknown` error handling in catch blocks.

---

## [2026-03-15-phase1b-logging-auth-tailwind]

### Added

- `lib/logging/` — 7-function server-side logging library (`logError`, `logWarn`, `logInfo`, `logDebug`, `logAudit`, `logAnalytics`, `logIntegration`) wrapping the four logging RPCs. Errors swallowed silently — logging never crashes app flow.
- `lib/logging/types.ts` — TypeScript payload types for all four log categories (`LogLevel`, `SystemLogPayload`, `AuditEventPayload`, `AnalyticsEventPayload`, `IntegrationLogPayload`).
- Three new DB tables + RPCs: `audit_logs` (`log_audit_event()`), `analytics_events` (`log_analytics_event()`), `integration_logs` (`log_integration_event()`) — all append-only, admin-only read, SECURITY DEFINER insert.
- Frontend password validation in `sign-up-form.tsx` and `update-password-form.tsx` — min 8 chars, at least one uppercase, one lowercase, one digit.

### Changed

- Supabase auth config (`supabase/config.toml`) — `minimum_password_length = 8`, `password_requirements = "lower_upper_letters_digits"`, `double_confirm_changes = false` (email confirmation disabled for faster dev onboarding).
- Tailwind v4 CSS-based config: deleted `tailwind.config.ts`, moved all design tokens to `app/globals.css` `@theme` block. Updated `postcss.config.mjs`. Updated `agent-os/standards/frontend/tailwind-design-tokens.md` and `agent-os/standards/global/tailwind-conventions.md`.
- `docs/database/supabase-foundation.md` — added Section 8 documenting auth configuration and password requirements.

### Fixed

- Resolved tech debt: `reportError()` now has server-side logging path via `logError()` in `lib/logging/`.

---

## [Unreleased — carried forward]

### Added

- `get_public_app_settings()` RPC — SECURITY INVOKER, returns public settings (`is_public = true`), granted to anon + authenticated
- `app_settings` columns: `value_type` (text, CHECK: string|integer|boolean|json) and `is_public` (boolean) for granular access control
- `profiles` columns: `deactivated_at` (timestamptz) and `deactivated_by` (uuid FK) for soft-deactivation
- `auto_create_profile()` trigger now also assigns default 'member' role in `user_roles`

### Changed

- Master plan restructured: testing distributed progressively across tiers — Vitest in 1B, E2E in 3F, AI testing in 4C (ADR-0019). 18 phases, 51 tasks.
- Phase 1B renamed to "Vitest + Logging + Route Guards" (was "Testing + Logging")
- `app_settings` RLS: split single SELECT policy into `app_settings_select_public` (anon+authenticated, is_public=true) and `app_settings_select_admin` (authenticated, is_admin())
- `upsert_app_setting()` RPC now accepts `p_value_type` and `p_is_public` params
- `get_organization_members()` RPC now filters out deactivated profiles (`deactivated_at IS NULL`)
- `protect_profile_fields()` trigger now also protects `deactivated_at` and `deactivated_by`
- Restructured master plan from 10 phases to 16 focused phases, reordered by "what makes the boilerplate forkable fastest". Key changes: split old 1C (Core Features) into 1C (Essential UX) + 1D (Admin + Audit), moved Stripe to Phase 4A (last), moved AI to Phase 4B, dissolved old 1D (Stripe + File Uploads — files moved to 2B, Stripe to 4A), split old 3B (13 tasks) into 3D (UI Library) + 3E (Integrations). Total: 48 tasks across 16 phases.

### Added

- 5 new agent-os standards imported from medprosshare production learnings: `database/trigger-naming`, `database/function-security`, `frontend/form-submission-patterns`, `global/mocking-strategy`, `global/testing-file-organization`
- Enhanced `supabase/edge-function-design` with Client-Side Auth Pattern (`invokeEdgeFunction` helper)
- `docs/context/domain-rules/auth-flow.md` — edge function auth reference
- `docs/database/supabase-foundation.md` — trigger naming and function security standard references
- `memory/frontend-production-gotchas.md` — 3 production gotchas (React Query cache collision, sessionStorage auth leak, SVG compression hang)

### Changed

- Renamed `tenants` to `organizations` for industry-standard naming
- Restructured profiles: `first_name`/`last_name` instead of `display_name`, added `email`/`timezone`/`role` columns
- Simplified roles to global definitions with slug (`owner`/`admin`/`member`) — removed per-tenant scoping and `viewer` role
- Simplified app_settings to global-only (removed tenant scoping)
- Added two-tier role system: app-level (`profiles.role`: admin/standard) + org-level (`user_roles` with `organization_id`)
- New RLS helpers: `get_my_organization_id()`, `is_admin()` (app-level), `is_org_admin(p_org_id)` (org-level)
- Updated all RPC signatures: `get_organization_members(org_id, page, search)`, `assign_role(user_id, role_slug, org_id)`, `revoke_role(user_id, role_slug, org_id)`, `update_my_profile(first_name, last_name, avatar_url, timezone, ...)`
- `auto_create_profile` trigger now inserts `email`, `first_name` (from metadata), `role = 'standard'`
- `protect_profile_fields` trigger now guards `role` and `organization_id` (instead of `tenant_id`)

---

## [2026-03-15-quality-gates-docs]

### Changed

- `CLAUDE.md` — added explicit pre-merge quality gates checklist (lint, deslop, full-review, visual QA) before `feat/*` → `dev`; fixed `/sync-status` command reference
- `agent-os/standards/global/ci-test-gates.md` — replaced "PR" gate with "Pre-merge" gate reflecting local branching model; moved E2E to staging gate
- `docs/operations-sop/local-setup.md` — documented quality gates inline in merge rules section
- `docs/product/app-snapshot.md` — restructured tech debt into structured App Health table with severity, Linear links, and planned phase

---

## [2026-03-14-pareto-master-plan]

### Added

- `agent-os/specs/pareto-master/plan.md` — master executable plan: 43 YAML task blocks across 10 phases (Phase 0 → 1A → 1B → 1C → 1D → 2A/2B/2C → 3A/3B). Includes Airdev Canvas gap analysis and rejected features rationale.
- `agent-os/specs/pareto-master/plan-status.yml` — execution tracking file; Phase 0 completed, phases 1A–3B not-started. Connected to Linear (workspace: PKO, project: Pareto Boilerplate).
- `docs/index.yml` — registered planning spec artifacts for AI discovery (pointer to `agent-os/specs/pareto-master/`)

---

## [2026-03-14-phase0-supabase-local]

### Added

- Supabase CLI local development setup: `supabase/config.toml` with local service ports
- Idempotent `supabase/seed.sql` — pre-wired stubs for roles, app_settings, tenant, and test users (commented until Phase 1 tables exist)
- `.env.local.example` — local env template with all required keys and inline comments
- `types/database.types.ts` — placeholder for Supabase-generated TypeScript types; regenerated via `pnpm supabase:gen:types` after schema changes
- 10 `pnpm supabase:*` scripts: `start`, `stop`, `status`, `reset`, `migration:new`, `migration:up`, `db:diff`, `db:push`, `db:lint`, `gen:types`

### Changed

- `docs/operations-sop/local-setup.md` — added Supabase local dev section (first-time setup, full migration workflow, test users table, branch strategy)

---

## [2026-03-08-browser-tools]

### Added

- Browser tools integration: Chrome DevTools MCP configured for testing and debugging
- `.env.example` with required environment variables for quick project setup
- Hookify local rules and env-example sync hook

---

## [2026-03-08-lifecycle-docs]

### Added

- `docs/decisions/` folder — Architecture Decision Records (ADRs) using MADR 4.0 minimal format
- `docs/decisions/README.md` — ADR conventions, template, and rules
- ADR 0001: Four-table logging system
- ADR 0002: Testing setup in Phase 1
- ADR 0003: Multi-tenant architecture in Phase 1
- ADR 0004: User location, SMS, and Impersonation in Phase 1
- ADR 0005: PostHog first, Sentry in Phase 2
- `docs/product/app-snapshot.md` — present-state snapshot (what the app does today)
- `CHANGELOG.md` — this file; project timeline using `YYYY-MM-DD-name` format
- Lifecycle `Status` column in `docs/product/roadmap-ideas.md` (tracks feature from idea → shipped)
- Optional `Ticket` column in `docs/product/roadmap-ideas.md` (PM-tool-agnostic URL field)
- `/record-decision` skill (user-level) — creates ADRs conversationally from any project
- `/ship-feature` skill (user-level) — post-ship docs sync checklist for any project

### Changed

- `agent-os/product/roadmap.md` — Decision Log table extracted to `docs/decisions/` ADRs

---

## [2026-03-07-auth-foundation]

### Added

- Email/password authentication: sign up, login, forgot password, update password flows
- Session management via `proxy.ts` (Next.js 16 App Router pattern — replaces `middleware.ts`)
- Route protection: `/` and `/auth/*` public; all other routes require authenticated session
- Three Supabase client variants: browser (`lib/supabase/client.ts`), server (`lib/supabase/server.ts`), proxy (`lib/supabase/proxy.ts`)
- PostHog observability layer: `reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()` via `lib/observability/`
- Error boundary (`app/error.tsx`) calling `reportError()` on unhandled React errors
- PostHog provider (`components/providers/posthog-provider.tsx`) wrapping root layout
- Feature flags: `lib/observability/flags.ts` — client (`getFeatureFlag`) and server (`getFeatureFlagServer`)
- PostHog source maps via `@posthog/nextjs-config`
- shadcn/ui component library (New York style): Button, Card, Input, Label, Badge, Checkbox, DropdownMenu
- Dark mode via `next-themes` with `defaultTheme="system"` and CSS variables
- DAC documentation structure: `docs/` with `index.yml` master manifest + 7-pillar architecture
- agent-os standards: 90+ cross-project coding conventions in `agent-os/standards/`
- `agent-os/product/` files: `mission.md`, `tech-stack.md`, `roadmap.md` (Phases 1-3)
- `docs/product/roadmap-ideas.md` — 27-feature backlog across 23 target app types
