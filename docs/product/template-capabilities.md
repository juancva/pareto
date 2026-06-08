---
TITLE: Template Capabilities
AI_CONTEXT: Load when documenting what Pareto provides, writing marketing copy, comparing to alternatives, or checking if a capability already exists before building. Comprehensive reference of all template capabilities with AI-verifiable counts.
DEPENDENCIES:
  - ./app-snapshot.md
  - ../../agent-os/standards/index.yml
  - ../../README.md
TECH: [domain]
verification:
  shadcn_components: "components/ui/*.tsx"
  standards: "agent-os/standards/index.yml"
  adrs: "docs/decisions/0*.md"
  test_files: "tests/**/*.test.{ts,tsx}"
  rpc_functions: "docs/architecture/technical-inventory/db-functions.md"
  routes: "docs/architecture/technical-inventory/routes.md"
  hooks: "docs/architecture/technical-inventory/hooks.md"
  error_boundaries: "app/**/error.tsx"
  skeleton_components: "components/**/*skeleton*"
  guard_functions: "lib/auth/guards.ts"
  query_key_factories: "packages/hooks/src/query-keys/*.ts"
---

# Template Capabilities

Everything Pareto gives you out of the box. This is the comprehensive reference, organized by value dimension. Updated every time a new capability ships (via `/ship-feature`).

AI tools: use the `verification` paths in frontmatter to programmatically verify counts. When updating this doc, glob/grep the verification paths to get current numbers.

---

## Quality Bar: Staff-grade Pareto

Pareto is built to a single, explicit quality bar: **Staff-grade Pareto**.

- **Staff-grade** = the level of an experienced Staff Engineer (the senior+ individual contributor ceiling in US tech, just below engineering management). Code is performant, secure, modular, and scalable by default. No weak solutions, no slop.
- **Pareto** = cover 80% of real-world app needs with 20% of the effort. Lean scope, opinionated defaults, no enterprise ceremony.
- **Never enterprise** (no over-engineering, no premature abstractions, no ceremony for its own sake).
- **Never junior** (no copy-paste, no insecure defaults, no "good enough" workarounds).
- **The floor is excellent, not the ceiling.** The minimum acceptable quality is already high; everything you fork inherits that floor.

**En espanol:** calidad nivel Staff Engineer (el techo individual senior+ en la industria tech US, antes de management) aplicada con esfuerzo Pareto: cubrir el 80% de los casos con el 20% del esfuerzo, pero ese 20% es excelente. Nunca enterprise, nunca junior. El piso ya es excelente, no es el techo. Cuando forkeas Pareto heredas ese piso por defecto.

Every capability listed below is held to this bar. If a feature could not meet it, it is not in the template.

---

## How to read this document

Sections **1–25** below are ordered by **product value** (what the template delivers), not by priority or by stack layer.

### Implementation status

Each section heading carries a status tag:

| Tag | Meaning |
| --- | --- |
| `[Shipped]` | Available in the template today. Fork and use immediately. |
| `[Roadmap]` | Standards or scaffolding are defined; full implementation is a planned next step. |
| `[Backlog]` | Not yet scoped. Intended for a future iteration. |

### Priority tiers (macro)

Use these when scoping a **fork** or **MVP**. They name **capability areas**, not individual files or RPCs.

| Tier   | Meaning                                                                                                                                                                             |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0** | Without this, the template is not a coherent authenticated multi-tenant app with safe data access and baseline observability. Do not remove unless you replace the whole subsystem. |
| **P1** | Shipped product surfaces many apps use (admin, notifications, email pipeline, storage uploads). Remove only if the fork explicitly drops that product area.                         |
| **P2** | Tooling, documentation depth, or optional integrator context. Valuable for DX; safe to trim in a minimal fork.                                                                      |

**Per-RPC and per-trigger priority** lives in the technical inventory (for example tier blocks in [`db-functions.md`](../architecture/technical-inventory/db-functions.md)). This file does not duplicate that list.

### Stack layer × tier (index)

| Layer                | Tier | Sections (see below)                                                       | Drill-down                                                                                                                                                                                                 |
| -------------------- | ---- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Database**         | P0   | 2, 3 (tenancy, RLS, triggers, Tier P0 RPC families)                        | [`db-functions.md`](../architecture/technical-inventory/db-functions.md), [`triggers.md`](../architecture/technical-inventory/triggers.md), [`supabase-foundation.md`](../database/supabase-foundation.md) |
| **Database**         | P1   | 3 (Tier P1 RPCs), 4 (storage tables and RLS)                               | Same paths                                                                                                                                                                                                 |
| **Backend / API**    | P0   | 1 (session, guards), 8 (logging contract)                                  | `lib/logging/`, `proxy.ts`                                                                                                                                                                                 |
| **Backend / API**    | P1   | 5 (email Edge Function), 6 (notification server path)                      | [`edge-functions.md`](../architecture/technical-inventory/edge-functions.md)                                                                                                                               |
| **Frontend**         | P0   | 1 (auth and account UI), 10 (app shell, design system)                     | [`routes.md`](../architecture/technical-inventory/routes.md), [`components.md`](../architecture/technical-inventory/components.md)                                                                         |
| **Frontend**         | P1   | 7 (admin), 4 (upload UI), 6 (notification bell UI)                         | Same                                                                                                                                                                                                       |
| **Docs / standards** | P1   | 13 (DAC), 14 (agent-os)                                                    | [`index.yml`](../index.yml), `agent-os/standards/`                                                                                                                                                         |
| **DX / tooling**     | P1   | 11 (tests), 12 (scripts, types)                                            | `package.json`, `vitest.config.ts`                                                                                                                                                                         |
| **DX / tooling**     | P2   | 15 (AI ecosystem), 25 (monitoring standards without shipped `/api/health`) | Local machine setup                                                                                                                                                                                        |

### Testing & Quality Assurance

See [`test-coverage-matrix.md`](../architecture/technical-inventory/test-coverage-matrix.md) for the SSoT of unit tests + E2E user flows (28 flows seeded; TestSprite discovery layer + agent-browser execution).

E2E architecture decisions: [ADR-0108](../decisions/0108-testsprite-e2e-discovery-layer.md) (TestSprite as discovery layer, own runners as execution) and [ADR-0109](../decisions/0109-mailpit-primary-email-link-testing.md) (Mailpit-primary email-link testing). The coverage matrix is produced by `/testsprite absorb` and consumed by `/generate-qa-tests` and `/template-readiness` (Dimension 11).

---

## 1. Authentication & Account Management `[Shipped]`

Complete auth flows, not just a login form.

- **Email/password flows:** sign up, login, forgot password, update password — all using react-hook-form + Zod v4
- **Magic link (passwordless) login:** `MagicLinkForm` with 4 async states (idle, loading, success, error), anti-enumeration protection, 60s resend cooldown
- **OAuth providers (Apple, GitHub):** `OAuthButtons` component driven by `NEXT_PUBLIC_AUTH_PROVIDERS` env var; PKCE callback at `/callback`
- **Auth modal:** `AuthModal` controlled Dialog for in-page auth without navigation; `LoginToggle` manages password vs magic-link toggle on `/login`
- **Two-panel auth layout:** `AuthSplitLayout` with branded left panel (logo + dot-grid pattern), form on right; mobile hides left panel
- **Session management** via `proxy.ts` (Next.js 16 pattern): refreshes JWT on every request with zero database calls using `getClaims()`
- **Four Supabase client variants:** browser (client components), server (Server Components/Route Handlers), proxy (proxy.ts only), service (for logging RPCs)
- **Route protection:** `PUBLIC_ROUTES` array in proxy.ts; everything else requires authentication
- **Account management page** (`/account`): 3-tab interface (Profile, Security, Appearance) with nuqs URL state. Profile: avatar upload with WebP compression, name. Security: `ChangePasswordDialog` (re-auth + signOut others, OWASP) and `ChangeEmailDialog` (re-auth + Supabase OTP confirmation) — both plain centered `Dialog` (not responsive bottom-sheet). Appearance: `AppearanceSettings` theme switcher (light/dark/system) with write-on-change DB persistence via `useUpdateProfile` (`p_theme_preference`). `ThemeSync` component hydrates next-themes from `profiles.theme_preference` on `(app)` layout mount. SessionsList and DangerZone removed; session revocation is implicit via password-change signOut(others).
- **Deactivation blocking login state:** after deactivation, `/login?reason=deactivated` shows a blocking Alert screen (no login form) with the support email from `get_public_app_settings()` and a "sign in with different account" link. `requireActiveUser()` redirects deactivated users attempting protected routes.
- **Password UI components:** `PasswordInput` (eye toggle), `PasswordStrengthMeter` (4-segment bar), `PasswordRequirementsChecklist` (animated) — all consume `PASSWORD_RULES` as SSoT
- **returnUrl support** on login: whitelist-validated to prevent open redirect
- **GDPR consent system:** `user_consents` table (append-only), `record_consent` + `check_user_consent` RPCs, feature-flagged T&C checkbox on sign-up (disabled by default)
- **Legal pages:** `/legal/terms` (9 sections) and `/legal/privacy` (7 sections, GDPR/CCPA rights) with canonical URLs. Cookie consent banner links to `/legal/privacy`.
- **Auth form skeletons:** Suspense fallback on all 4 auth pages via `AuthFormSkeleton` (`apps/web/components/auth/auth-form-skeleton.tsx`)
- **User-friendly error messages:** maps Supabase auth error codes to clear, actionable text (login form, signup form, password reset)
- **Auth guards:** `requireAuth()` (JWT check), `requireActiveUser()` (deactivation check), `requireRole()` (role-based access)
- **Guard caching strategy:** `requireActiveUser()` is wrapped in React `cache()` — multiple Server Components in one render tree share a single DB call. `requireAuth()` is intentionally uncached (JWT-only, zero network overhead). `requireRole()` delegates to `requireActiveUser()` and inherits its cache.
- **Zero-friction signup default (`enable_confirmations = false`):** out of the box, sign-up immediately returns a session — user lands on `/portal/dashboard` without an email step. The confirmation-ON path is a config toggle (set `enable_confirmations = true` in `supabase/config.toml`), fully covered by `signup-confirmation.spec.ts`.
- **Required-field `aria-required` indicators (web + mobile):** all required fields carry `aria-required="true"`. Shadcn `Label` and `FormLabel` extended with additive `required?` prop (renders a visual asterisk when mixed required/optional forms ship). Mobile `TextInput` and `FormField` carry the same prop pair (`required?`/`showRequiredMarker?`). Per `form-patterns.md` "mark the minority": current forms are all-required so no visual asterisk renders; assistive tech announces required status correctly. Check #32 in `design-system-enforcement.md` prevents regression.
- **Centralized error-mapping API** (`lib/supabase/errors.ts`): `toAppError()` maps PostgREST error codes (23505 unique violation, 23503 FK violation, 42501 RLS, PGRST116 not found, etc.) to user-friendly strings; `toAuthError()` covers Auth error codes; `handleAuthError()` handles unknown catch-block throws. Unexpected codes forward to PostHog via `reportError()`.
- **Consent feature-flag config** (`lib/auth/consent-config.ts`): `CONSENT_CONFIG` is the SSoT for enabling the consent gate (`NEXT_PUBLIC_TERMS_VERSION` presence), version strings, and legal URLs. Set `NEXT_PUBLIC_TERMS_VERSION` in **`apps/web/.env.local`** to activate the T&C checkbox on sign-up.
- **`logAuthEvent()` server action** (`lib/auth/server-actions.ts`): records 8 auth lifecycle events (login, signup, password_reset_requested/completed, password_changed, email_change_requested, sessions_revoked, magic_link_request) to `audit_logs`; login and signup also write to `analytics_events`. `userId` resolved server-side from session cookie — not spoofable from client.
- **Logout page** (`/logout`) with shared `performLogout()` helper
- Files: `lib/auth/`, `lib/supabase/`, `components/`, `app/(auth)/`, `app/legal/`

## 2. Multi-Tenant Database Architecture `[Shipped]`

Multi-tenancy built in from day one.

- **7 core tables** with `organization_id` scoping: organizations, profiles, app_settings, system_logs, audit_logs, analytics_events, integration_logs
- **Two-tier role system:** app-level (`profiles.app_role`: admin/standard) for platform-wide permissions + org-level (`profiles.org_role`: owner/admin/member) for organization-scoped access
- **Automatic org creation on signup:** `auto_create_profile` trigger creates organization + profile + owner role in a single transaction
- **Smart org naming:** `is_name_custom` flag; org name auto-updates with `first_name` until user manually sets one
- **Organization-scoped RLS:** every SELECT policy filters by `get_my_organization_id()`; one org can never see another's data
- **Role management RPC:** `update_member_role()` with owner-only escalation prevention, self-revocation guard, and last-owner guard
- Files: `supabase/migrations/`, `docs/database/supabase-foundation.md`

## 3. Database Infrastructure `[Shipped]`

Production-grade database setup.

- **Extensions:** `pg_trgm` (fuzzy search), `unaccent` (accent-insensitive search via `immutable_unaccent()` wrapper), `pg_stat_statements` (query monitoring), `index_advisor` + `hypopg` (index recommendations, guarded for local dev)
- **Audit fields on all tables:** `created_at`, `created_by`, `updated_at`, `updated_by`, `deleted_at`, `deleted_by` (exception: append-only logging tables)
- **Trigger functions (6 shipped):** `set_updated_at()`, `set_audit_user()`, `auto_create_profile()`, `protect_profile_fields()`, `broadcast_app_settings_change()`, `set_notifications_updated_at()`
- **42 RPC functions + 1 helper** (16 Tier P0 + 22 Tier P1 + 4 user_files domain + `is_valid_entity_type()` IMMUTABLE helper; `touch_user_activity` added for presence tracking; `cleanup_orphan_user_files` pg_cron janitor added; see [`db-functions.md`](../architecture/technical-inventory/db-functions.md)): profile CRUD, org management, org role update, app settings CRUD, four service_role logging RPCs, two consent RPCs, admin user/audit/role RPCs (with direct `audit_logs` INSERT on role mutations via `log_audit_event()`), four user notification RPCs plus `create_notification` (service_role), `log_email`, four push notification RPCs (`register_push_token`, `get_push_tokens_for_users`, `bulk_insert_notifications`, `delete_stale_push_tokens`), three legal page RPCs, three user_files mutation RPCs (`create_user_file`, `confirm_user_file`, `soft_delete_user_file`), plus `cleanup_orphan_user_files` janitor (pg_cron, Direction A only). All 51 SECURITY DEFINER RPCs use `SET search_path = ''` (ADR-0101). List RPCs use flat snake_case response envelope (`data` + `total` + `page` + `page_size` + `total_pages` for offset; `data` + `has_more` + `next_cursor` + `total_count` for cursor). Standard: `supabase/response-envelope`.
- **Storage entity_type allowlist (defense in depth):** `create_user_file` and `confirm_user_file` validate `p_entity_type` against `is_valid_entity_type()` helper (`general`, `documents`, `invoices`, `receipts`, `avatars`, `attachments`). Direct RPC callers cannot bypass the Edge Function with arbitrary values. ERRCODE 22023 on invalid. Forks extend by editing one helper instead of N inline lists. Migration `20260517163827`. ADR-0090 Amendment.
- **Storage Edge Function integration test (gated):** `packages/storage/src/_internal/edge-functions.integration.test.ts` — 7 tests covering the HTTP chain through the 3 storage EFs (`storage-create-upload-url` + `storage-confirm-file` + `storage-delete-file`) with allowlist positive/negative/null + idempotency + delete. Gated by `SUPABASE_INTEGRATION=1` env var (default `pnpm test` skips). Manual curl runbook in `docs/qa/2026-05-17-storage-edge-functions-smoke.md`. Forks wire to CI by adding `supabase start` step + env var to a GitHub Actions job.
- **3 RLS helper functions:** `get_my_organization_id()`, `is_admin()`, `is_org_admin()`
- **Primary key strategy:** UUID by default, bigint GENERATED ALWAYS AS IDENTITY only for internal append-only tables
- **Soft deletes by default:** `deleted_at` timestamp, filtered in queries and RLS
- **FORCE ROW LEVEL SECURITY** on every table (even table owner obeys policies)
- **Global settings store:** `app_settings` table with `value_type` CHECK constraint, `is_public` flag for anonymous access, CRUD via RPCs
- Files: `supabase/migrations/`, `docs/architecture/technical-inventory/db-functions.md`, `docs/architecture/technical-inventory/triggers.md`

## 4. Storage `[Shipped]`

Cross-platform upload module with avatar and file flows shipped. Web + mobile share the same code (ADR-0090).

### What the template gives you

- **`@repo/storage` package:** single import point for both `uploadAvatar` and `uploadFile`/`linkFile`/`deleteFile`. Web (`apps/web`) and mobile (`apps/mobile`, when its UI lands) consume the same exports. No fork between platforms.
- **Three storage Edge Functions** (`storage-create-upload-url`, `storage-confirm-file`, `storage-delete-file`): rollback-safe Deno endpoints with JWT auth via `supabase.auth.getUser()`, response envelope `{ data, error }`, and rate limit 20 req/min per user out of the box. Replace the previous Server Actions (ADR-0064 Decision 2 superseded).
- **`avatars` bucket:** public, 1MB limit, WebP after compression, 4 RLS policies (path = `{userId}/avatar.webp`). `uploadAvatar(file, userId)` returns the storage path; `getPublicAvatarUrl(path)` composes the public URL synchronously.
- **`files` + `temp` buckets:** private, user-scoped folders (`{userId}/{entityType}/{uuid}.{ext}`). `uploadFile(file, opts)` returns `{ fileId, path }`; `linkFile(fileId, entity)` confirms entity binding for two-step form flows.
- **`user_files` table:** metadata tracking (name, size, MIME, bucket path, entity link, organization scope). Soft deletes via `soft_delete_user_file` RPC, audit fields, RLS. `is_confirmed` flag backed by shipped `cleanup_orphan_user_files()` pg_cron janitor (daily 03:00 UTC, Direction A only — DB soft-delete only, never touches `storage.objects`).

### Seven hardening lessons baked in (so forks do not re-suffer them)

1. **Web worker disabled in image compression** by default. `browser-image-compression` hangs inside Radix Dialog portals when worker mode is on. Main-thread compression of a 400px WebP is ~500ms desktop, ~2-4s low-end mobile. Trade documented as DEBT in `app-snapshot.md`.
2. **`cacheControl: "60"` for upsert flows**, not the Supabase default of 3600. Otherwise upserted avatars stay stale in browsers for up to an hour.
3. **User-friendly error mapping** (`toUploadUserMessage`): RLS denials, payload-too-large, bucket-not-found, network, timeout all map to copy a non-technical user can act on.
4. **30s timeout safety net** wraps every storage operation. Prevents the "Uploading..." infinite state when a signed URL silently expires.
5. **Magic-byte validation** (`validateImageMagicBytes`): never trusts the browser's MIME header. Reads first 12 bytes and rejects non-image content regardless of extension or `file.type`.
6. **Rate limit on every EF**: 20 uploads/min per user (`storage:{userId}` key). Closes the DoS vector forks would have inherited open.
7. **Storage RLS exception header comment**: code that does `supabase.storage.from(...)` from the client carries a comment explaining why this is not precedent for `supabase.from()` from the client. Reviewers and future devs see the rationale at the use site.

### File layout (after refactor)

- `packages/storage/src/{avatar,avatar.native,file,index}.ts` (adapters + exports; `avatar.native.ts` is the React Native parity adapter — uses `fetch + FormData {uri, name, type}` instead of supabase-js `.upload()`, which serializes as JSON on Hermes and produces 0-byte uploads. Interface matches `avatar.ts` exactly so callers import from `@repo/storage` without platform branching. DEBT-014 resolved 2026-05-19.)
- `packages/storage/src/_internal/{constants,validate-image,compress-image,compress-image.native,error-messages,timeout,with-retry,types}.ts` (shared core; `compress-image.native.ts` uses `expo-image-manipulator` for real compression — `maxSizeMB` and `maxWidthOrHeight` honored end-to-end. DEBT-013 resolved 2026-05-19. `with-retry.ts` = generic retry-with-backoff used by both upload adapters)
- `supabase/functions/storage-{create-upload-url,confirm-file,delete-file}/index.ts` (Edge Functions)
- `supabase/functions/_shared/storage-constants.ts` (Deno-importable allowlists: upload buckets, entity types, MIME types, file size cap; mirrors `packages/storage/src/_internal/constants.ts` and `is_valid_entity_type()` SQL helper; three-location sync required when extending)
- `apps/web/lib/storage/{avatars,constants}.ts` (re-export shims, zero behavior; can be removed in a future cleanup)
- `apps/web/lib/hooks/use-file-upload.ts` (thin React wrapper: state, progress, retry; delegates to `@repo/storage`)
- `apps/web/components/file-upload.tsx` and `components/admin/avatar-uploader.tsx` (callers, unchanged by the refactor)
- Standard: `agent-os/standards/supabase/storage-and-images.md`. Two-adapters rule: `agent-os/standards/global/two-adapters-drift.md`.

## 5. Email Infrastructure `[Shipped]`

Transactional email ready to use, with dev fallback for local development.

- **Resend SDK wrapper** (`lib/email/`): `sendEmail({ to, subject, react })` with `logIntegration()` on every call, `logError()` + `reportError()` on failure
- **Dev fallback:** when `RESEND_API_KEY` is not set, logs email content to console and returns success (no crash, no external dependency for local dev)
- **3 React Email templates:** welcome, password-reset, email-change (generic branding via props, easy to customize per fork)
- **Edge Function `send-email`:** POST endpoint that renders templates as HTML, sends via Resend, logs to `email_logs`. Auth-restricted (users can only send to their own email). XSS prevention via `escapeHtml()` + URL validation
- **`email_logs` table:** append-only log of all email attempts (sent, failed, delivered, bounced). Admin-only SELECT. `log_email` SECURITY DEFINER RPC (service_role only)
- **Edge Function shared modules:** `_shared/cors.ts` (origin whitelisting), `_shared/supabase-client.ts` (service + auth client factories), `_shared/email.ts` (Resend wrapper for Deno), `_shared/logger.ts` (structured JSON logger for Deno with level-gated output and `requestId` correlation), `_shared/rate-limit.ts` (in-memory sliding-window rate limiter with `rateLimitKeyFromRequest()` helper)
- **`invokeEdgeFunction<T>()` typed wrapper** (`lib/supabase/edge.ts`): server-side helper that calls a Supabase Edge Function, parses the `{ data, error }` RORO envelope, and throws a typed `EdgeFunctionError` (carries `functionName`, HTTP `status`, and `code`) on failure. Prevents ad-hoc `functions.invoke()` calls with inconsistent error handling.
- **Dual-runtime architecture:** React Email components for Next.js (Server Actions), inline HTML generators for Deno Edge Functions (runtime limitation)
- Files: `lib/email/`, `lib/supabase/edge.ts`, `supabase/functions/send-email/`, `supabase/functions/_shared/`, `supabase/migrations/*_email_logs.sql`

## 6. In-App Notifications `[Shipped]`

Bell icon, unread count, Realtime updates, mark-as-read.

- **`notifications` table:** user_id-scoped, 5 types (info, success, warning, error, system), CHECK constraint, audit fields
- **5 RPCs:** `get_my_notifications` (paginated, flat snake_case response envelope with `data` + `total` + `page` + `page_size` + `total_pages`), `mark_notification_read`, `mark_all_notifications_read`, `get_unread_notification_count`, `create_notification` (service_role only)
- **RLS:** users see own notifications, admins see all. No INSERT/UPDATE/DELETE policies (writes via RPCs or service_role)
- **4 React Query hooks:** `useNotifications(page)` (paginated), `useUnreadCount()` (staleTime 0 for Realtime), `useMarkRead()` (optimistic update with rollback), `useMarkAllRead()` (optimistic)
- **Realtime subscription:** `postgres_changes` on notifications table filtered by user_id, channel cleanup on unmount, cancelled flag for race condition prevention
- **UI components:** `NotificationBell` (bell icon + unread badge, popover trigger, a11y labels), `NotificationList` (scrollable list, mark-as-read, 4 async states, relative time display)
- **Server utility:** `createNotification()` in `lib/notifications/` (server-only, fire-and-forget, uses service_role)
- **App settings Realtime broadcast:** DB trigger on `app_settings` UPDATE broadcasts via `realtime.send()`. Cache invalidation handled by `useRealtimeChannel` (`packages/hooks/src/use-realtime-channel.ts`; Phase 3 S1: the four near-clone broadcast hooks collapsed into one deep hook with `{ channel, event, invalidateKey }` config; ADR-0079)
- **Realtime by Default (6 entities):** broadcast triggers on profiles (user-scoped `user:{id}:profile`), admin users (flat `admin-users-updates`, fires on role/status changes only), audit logs (INSERT-only `admin-audit-logs-updates`), legal pages (global `legal-pages-updates`), plus existing app_settings and notifications. All triggers use SECURITY DEFINER + `SET search_path = ''` + REVOKE from public/anon/authenticated/service_role. Minimal payload (`{event, id, updated_at}`, no PII); cache invalidation via React Query `invalidateQueries`. `useUnreadCount` self-mounts its own realtime subscription. `useRealtimeProfile` (user-scoped) and `useRealtimeNotifications` (postgres_changes) stay bespoke (ADR-0079).
- **Push notification infrastructure (Wave 3 Phase 6):** `push_tokens` table (user_id + token + platform + device_name, RLS: users manage own tokens, service_role reads all). 8 RPCs: `register_push_token`, `get_push_tokens_for_users`, `bulk_insert_notifications`, `delete_stale_push_tokens`, `get_my_notifications` (reused), `mark_notification_read`, `mark_all_notifications_read`, `get_unread_notification_count`. All push RPCs have `REVOKE FROM PUBLIC` as defense-in-depth.
- **`send-push` Edge Function:** HTTP POST (service-role only, `timingSafeEqual` header check). Payload `{ user_ids, title, body?, type? }`. Inserts `notifications` rows first (audit-first pattern), fetches `push_tokens` via RPC, batches in chunks of 100 to Expo Push API. Handles `DeviceNotRegistered` by calling `delete_stale_push_tokens`. 10s `AbortController` timeout per batch.
- **`usePushRegistration()` mobile hook:** requests APNs/FCM permission on mount and on `AppState` resume (24h throttle). Fetches `ExpoPushToken`, calls `register_push_token` RPC. Errors via `reportError`. Dev Client mandatory (APNs/FCM requires native modules).
- **`NotificationBell` mobile component:** bell icon with unread badge in the tab header. Wired to `useUnreadCount()`. Tap navigates to `/(app)/notifications`. WCAG 2.5.8: 44dp touch target.
- Files: `packages/hooks/src/use-realtime-channel.ts` (deep broadcast hook; Phase 3 S1), `packages/hooks/src/use-realtime-profile.ts` (bespoke; ADR-0079), `lib/notifications/`, `components/notifications/`, `apps/mobile/src/lib/notifications/register.ts`, `apps/mobile/src/components/notification-bell.tsx`, `supabase/functions/send-push/`

## 7. Admin Portal `[Shipped]`

Platform administration built in, not bolted on.

- **User management** (`/admin/users`): paginated user list with accent-insensitive search (name, email, UUID; descriptive placeholder, X clear, Escape, `minLength` gate with passive hint); "martinez" finds "Martínez"; role filter, status filter; sortable column headers; assign `app_role` (admin/standard); activate/deactivate accounts with confirmation dialogs; real-time audit logging on every action. **Last active + Last login columns**: relative time (`5m ago`) + exact-timestamp tooltip; green dot indicator for activity within last 2 minutes. Three-layer presence system: proxy middleware ping (route changes) + `ActivityHeartbeat` client component (60s while tab visible) + SQL throttle in `touch_user_activity()` RPC (1 write/min max via ON CONFLICT WHERE). HOT-update friendly `user_activity` table (`fillfactor 80`, no secondary index). `last_sign_in_at` from native `auth.users` (zero new writes). Full design: `docs/features/admin/user-activity-tracking.md`.
- **Audit logs viewer** (`/admin/audit-logs`; `/admin/audit-log` redirects): cursor-paginated log viewer with keyset pagination on `(created_at DESC, id DESC)`, `total_count` in response envelope for "Showing X of Y results", shared numbered rail pagination; 5 filter dimensions (user, action, entity type, date range); text search (user name/email, action, entity type/ID, audit log UUID) with accent-insensitive matching on name/email columns; sortable columns; Sheet detail panel displaying before/after JSON data snapshots
- **Admin settings** (`/admin/settings`): 3-tab settings interface (General, Notifications, Legal); tabs sync to **`?tab=`** via nuqs. General tab: `app_name` CRUD via `upsert_app_setting` RPC; value propagates to root `<title>`, sidebar, marketing layout via `getPublicAppSettings()` + Realtime listener (`AppSettingsRealtimeListener`) so every server-rendered consumer refreshes live. Notifications tab: `email_welcome_enabled` toggle. Legal tab: Tiptap legal page editor.
- **Uniform table styling:** all admin tables follow spacing standard (`min-h-13` rows, `px-3 py-2` cells), flex-based cells with `min-w-0` + `truncate` to prevent column expansion
- **`/admin` redirect:** permanent 308 redirect to `/admin/users` via `next.config.ts`
- **Role-gated access:** all `/admin/*` routes enforced by `requireRole("admin")` guard in layout; non-admin users receive a 403/redirect
- **Admin hooks:** `useAdminUsers` (query), `useUpdateUserRole` (mutation), `useDeactivateUser` (mutation), `useReactivateUser` (mutation), `useAdminAuditLogs` (cursor-paginated query) — all with `adminKeys` query key factory
- **`logAdminAction` server action:** fire-and-forget audit trail from client hooks; resolves `userId` server-side from session cookie
- **Admin components:** `AdminUsersTable`, `AdminAuditLogTable`, `AdminSettingsTabs` in `components/admin/`
- **Admin utilities:** `apps/web/lib/admin/utils.ts` (display helpers), `apps/web/lib/admin/server-actions.ts` (server action), `packages/hooks/src/query-keys/admin.ts` (query key factory)
- Files: `apps/web/app/(app)/admin/`, `apps/web/components/admin/`, `apps/web/lib/hooks/use-admin-users.ts`, `apps/web/lib/hooks/use-admin-audit-logs.ts`, `apps/web/lib/admin/`, `packages/hooks/src/query-keys/admin.ts`

## 8. Observability & Logging `[Shipped]`

DB-first logging (always-on baseline) + PostHog (opt-in complement).

- **4-table logging system:** `system_logs` (debug/error), `audit_logs` (compliance trail), `analytics_events` (product metrics), `integration_logs` (third-party API calls)
- **Server-side logging library** (`lib/logging/`): 7 functions (`logError`, `logWarn`, `logInfo`, `logDebug`, `logAudit`, `logAnalytics`, `logIntegration`)
- **PII/secret sanitizer** (`lib/logging/sanitizer.ts`): `sanitize()` recursively redacts sensitive keys (password, token, secret, _key, email, cvv, ssn, phone, address, dob, national_id, iban, ...) before any log RPC. Email partial-mask `jua***@example.com` by default for debug correlation; `LOG_STRICT_PII=true|1|yes` forces full `[REDACTED]`. `scrubMessage()` regex-scrubs emails + JWTs from freeform `p_message` strings. JSON-shaped string values get parsed, recursed, re-stringified (closes the bypass where callers pass `JSON.stringify(payload)`). SAFE_KEYS allowlist preserves correlation tokens (`idempotency_key`, `request_id`, `trace_id`). 33 dedicated tests under `tests/unit/logging/sanitizer.test.ts`. Standard: `agent-os/standards/global/logging-parameter-sanitizer.md`. ADR addendum: 0022.
- **Append-only audit tables:** once written, cannot be modified or deleted
- **PostHog observability layer** (`lib/observability/`): `reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`. Activates only when env vars are set; app works fully without it (ADR-0022)
- **Environment gating:** observability OFF by default in localhost; toggle via `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true`. All events tagged with `environment` property
- **Error boundary** (`app/error.tsx`): catches unhandled React errors, reports via `reportError()`
- **DB-first philosophy (ADR-0020):** DB logging is the always-on baseline for all server-side operations. PostHog complements with session replay, funnels, and client-side tracking
- **Audit action constants** (`lib/audit/types.ts`): `AUDIT_ACTIONS` and `ENTITY_TYPES` enums for consistent `logAudit()` call signatures; safe for client and server imports
- **`logAuthEvent()` writes to both audit and analytics:** auth lifecycle events flow into `audit_logs` (compliance trail) AND `analytics_events` (product funnel). Separate from `logAdminAction` which covers admin mutations only.
- Files: `lib/logging/`, `lib/observability/`, `lib/audit/`, `lib/auth/server-actions.ts`, `app/error.tsx`

## 9. Security Hardening `[Shipped]`

Production-grade security applied from the start.

- **FORCE ROW LEVEL SECURITY** on every table (even `postgres` role obeys policies)
- **`(SELECT auth.uid())` wrapping in RLS policies:** all 7 RLS policies that previously used bare `auth.uid()` comparisons were updated to `(SELECT auth.uid())` — this forces Postgres to evaluate the auth function once per statement instead of once per row, eliminating a privilege escalation vector on multi-row operations and improving query performance
- **INSERT/UPDATE policy parity:** every INSERT policy has a matching UPDATE policy to prevent privilege escalation
- **Role escalation prevention:** only owners can assign/revoke the owner role (ADR-0015, ADR-0016, superseded by ADR-0028)
- **Self-revocation guard:** admins/owners cannot revoke their own admin or owner role
- **Last-owner guard:** prevents orphaning an organization by removing its only owner
- **Service-role-only logging:** users cannot write to log tables directly; all logging goes through SECURITY DEFINER RPCs
- **OAuth redirect protection:** callback handler only redirects to allowed paths
- **Password validation (both sides):** same rules (8+ chars, uppercase, lowercase, digit) enforced in frontend forms and Supabase config
- **Input validation on all DB functions:** length limits, URL format checks, type validation, ILIKE wildcard escaping
- **`search_path` injection prevention (ADR-0101):** all 51 SECURITY DEFINER functions use `SET search_path = ''` (maximum restriction; all references are schema-qualified). Non-DEFINER functions use `SET search_path = pg_temp, pg_catalog, public`. Phase 1 hardening applied in migration `20260524031623`.
- **`protect_profile_fields()` trigger:** prevents users from modifying `email`, `app_role`, `org_role`, `organization_id`, `is_active` via direct PostgREST UPDATE. Hardened in iter-10 cleanup wave: `SET search_path = ''`, FQN refs (`public.profiles`, `public.get_my_organization_id()`), `REVOKE EXECUTE FROM PUBLIC / anon / authenticated`, `GRANT EXECUTE TO service_role` only. Closes search-path injection and privilege escalation vectors.
- **HTTP security headers:** CSP (dynamic PostHog domains, object-src 'none', frame-ancestors 'none'), HSTS (2-year preload), X-Content-Type-Options, Referrer-Policy, Permissions-Policy, X-XSS-Protection: 0, COOP (`same-origin`). Forks extend CSP for social auth avatars and web fonts.
- **Password max length:** 128-character upper bound on `passwordSchema` / `signUpPasswordSchema` prevents DoS via hash amplification on extremely long inputs.
- **OTP log sanitization:** token masked before logging in `app/(auth)/confirm/route.ts` to prevent accidental leakage in server logs.
- **Server action Zod validation:** `recordConsentAction` validates all inputs before reaching the RPC layer.
- **Avatar MIME magic bytes validation:** client-side file header check (JPEG, PNG, WebP, GIF) before upload
- **Redirect URL sanitization** (`lib/auth/redirect.ts`): `validateRedirectUrl()` blocks protocol-relative paths (`//`), backslash traversal, newline/CR injection (`%0a`/`%0d`), and URL-encoding tricks (`%2F%2F`) before any redirect is issued. Defense-in-depth on top of the `PUBLIC_ROUTES` allowlist.
- **Input sanitization utilities** (`lib/utils/sanitize.ts`): `sanitizeSearchQuery()` escapes SQL ILIKE wildcards (`%`, `_`) client-side before RPC calls; `sanitizeFilename()` strips path traversal, control characters, URL-encoded sequences, and Windows reserved names before storage.
- **Error message allowlist** (`packages/db/src/errors.ts`, ADR-0093): `handleError()` and `handleAuthError()` map SDK errors through `USER_FACING_MESSAGES` (derived from `ERROR_MESSAGES` + `AUTH_ERROR_MESSAGES` + `FALLBACK_MESSAGE`). Unmapped messages fall back to `FALLBACK_MESSAGE` and are reported via observability. Defense-in-depth: a future hook that bypasses the mapping helpers cannot leak raw PostgrestError details (column names, query hints, stack traces) to UI toasts.
- **Tightened auth rate limits** (`supabase/config.toml`, `[auth.rate_limit]`): `sign_in_sign_ups` and `token_verifications` set to 10 / 5 min per IP (vs Supabase defaults of 30). Slows credential stuffing and OTP grinding without breaking legitimate retry flows. `token_refresh` left at 150 (SDK chatter, not a brute-force vector). Inline comments document rationale so forks understand what they are loosening if they raise the values.
- **P0 grant closure on service-role RPCs:** `create_notification` and `log_analytics_event` were SECURITY DEFINER but had GRANT ALL to `anon` and `authenticated` with no role gate. Anonymous visitors could inject phishing notifications or poison analytics without authentication. Both RPCs now carry `assert_internal_role(p_allow_direct => true)` gates, REVOKEs from PUBLIC/anon/authenticated, and retain only `service_role` + `postgres`. `log_analytics_event` additionally caps `event_name` at 200 chars and `properties` at 64KB. Migration: `20260518195330`.
- **Direct audit log on role mutations (P1-7):** `update_user_app_role` and `update_member_role` now call `log_audit_event()` directly with `before_data` and `after_data` for the role change, bypassing the async server-action layer. Narrow bypass via `app.bypass_columns` (single column only) instead of full `app.bypass_trigger` GUC. Migrations: `20260524032436` + `20260524034939`.
- **Janitor jobs (pg_cron):** `cleanup_orphan_user_files()` scheduled daily 03:00 UTC. Direction A only (DB soft-delete; never touches `storage.objects`). Execution logged to `system_logs`. Idempotent reschedule pattern (unschedule-before-schedule). Migration: `20260524032255` + `20260524035450`.
- **FORCE RLS on `legal_pages` + `user_activity`:** both tables were previously missing explicit FORCE ROW LEVEL SECURITY. Added in Phase 2 hardening (ADR-0092 extended). Migration: `20260524031623`.
- **Client/server boundary guard for route allowlists** (`lib/auth/routes.ts`, ADR-0106): route constants (`PUBLIC_AUTH_ROUTES`, `PUBLIC_ROUTES`, `PUBLIC_FILES`, `isPublicRoute`, `isApiRoute`) live in a client-safe module with zero server-only imports. Client Components import directly from `lib/auth/routes.ts`; `proxy.ts` re-exports the same constants for back-compat. Forks inherit the pattern: any constant intended for shared client+server use MUST NOT live next to `import "server-only"` modules.
- Files: `supabase/migrations/`, `next.config.ts`, `lib/auth/password-schemas.ts`, `lib/auth/redirect.ts`, `lib/auth/routes.ts`, `lib/utils/sanitize.ts`, `packages/db/src/errors.ts`, `supabase/config.toml`, `docs/database/supabase-foundation.md` (Sections 4-5), `docs/decisions/0093-handle-error-allowlist-defense-in-depth.md`

### CI security scanning (PR #52, 2026-05-23)

Closes SE-01 from build-new reverse engineering. Every fork inherits these from commit zero.

- **`.github/workflows/security.yml`:** two parallel jobs. `codeql` runs static analysis on JS/TS source (security-extended queries; scanned 499 TS + 26 JS + 6 Actions files on first run). `audit` runs `pnpm audit --prod --audit-level=high` and blocks merges on high or critical CVEs in production dependencies.
- **Triggers:** PR + push to `dev`/`main`, daily 06:00 UTC schedule (catches CVEs that appear without commits), workflow_dispatch for manual reruns. Uses `pull_request` not `pull_request_target` so secrets stay safe from fork PRs.
- **`.github/dependabot.yml`:** weekly auto-PRs against `dev` for npm + github-actions ecosystems. Capped at 5 npm + 3 actions PRs, grouped minor + patch to reduce avalanche.
- **`.github/SECURITY.md`:** private vulnerability disclosure policy. SLAs (72h ack, 7d assessment, 30d/90d fix) plus a "what we care about most" list aimed at template-level patterns (RLS, auth, webhooks, payment idempotency, secrets, CI exploits).
- **Standard:** `agent-os/standards/global/ci-security-scanning.md` (now indexed in `agent-os/standards/index.yml`, documents pnpm/npm/yarn/bun variants and why `pull_request_target` is unsafe).
- **CodeQL while repo is private:** SARIF upload to the Security tab requires GitHub Advanced Security on private repos. The analyze step uses `continue-on-error` until the repo flips to public; the audit job is the real merge gate today.

## 10. UI & Design System `[Shipped]`

Consistent, theme-aware design system.

- **shadcn/ui component library** (`radix-vega` preset, OKLCH format): 43 primitives pre-installed (accordion, alert, alert-dialog, avatar, badge, breadcrumb, button, calendar, card, chart, checkbox, command, dialog, drawer, dropdown-menu, empty, field, file-upload, form, input-group, input, label, navigation-menu, pagination, popover, progress, radio-group, scroll-area, select, separator, sheet, sidebar, skeleton, slider, sonner, spinner, switch, table, tabs, textarea, toggle-group, toggle, tooltip). Verify: `components/ui/*.tsx`
- **Neutral palette by default:** achromatic grayscale OKLCH tokens (stone base color), no brand colors baked in. Fork and replace values in `globals.css`. Preset code for forks: `b1Z5tkzpI` (blue accent default), `bIkeymG` (neutral gray alternative).
- **App name (admin portal):** `app_name` is the only runtime brand setting. Configured under `/admin/settings?tab=general`, persisted via `upsert_app_setting` RPC, propagated to root `<title>`, sidebar header, and marketing layout via `getPublicAppSettings()` and an `AppSettingsRealtimeListener` that triggers `router.refresh()` on broadcast. All other brand identity (primary color, font, radius, logo) is fork-time per `docs/fork-checklist-brand.md` (ADR-0083).
- **Semantic design tokens only:** `bg-background`, `text-foreground`, `border-border`. No hardcoded colors anywhere
- **Tailwind v4** with CSS-based configuration (no `tailwind.config.ts`; customization lives in `globals.css` via `@theme inline {}`)
- **DB-persisted theme preference** via `profiles.theme_preference` (`'light'|'dark'|'system'`, default `'light'`). `ThemeSync` component reads the DB value on `(app)` layout mount and hands it to next-themes. `AppearanceSettings` writes on change. `defaultTheme="light"` is the fallback before hydration.
- **Authenticated app shell (`(app)` layout):** `SidebarProvider` + collapsible `AppSidebar` (portal + admin nav, role-gated) + `SidebarInset` + `SiteHeader` with breadcrumbs. On small viewports the global sidebar uses a Sheet; in-sidebar `Link` navigation calls `setOpenMobile(false)` so the overlay closes after the user selects a route (agent-os `navigation-patterns`). Scroll containment: `SidebarProvider` uses `h-svh overflow-hidden` so the sidebar stays fixed while the main content area scrolls independently via `overflow-y-auto` (standard: `frontend/sidebar-scroll-containment`).
- **`PageShell`** (`components/page-shell.tsx`): standard page wrapper for all `app/(app)/` routes — applies consistent `max-w-5xl`/`max-w-2xl` centering, responsive padding (`px-4 py-6 lg:px-6 lg:py-8`), `<h1>` + muted description, and a `<Separator>`. Use instead of hand-rolling the outer layout on each page.
- **Pareto-built components:**
  - `UserAvatar`: Radix Avatar with 5-level initials fallback cascade, no flash bug
  - `ErrorState`: reusable error display with icon, title, description, and retry action
  - `DataTable`: generic server-side-ready table with sub-components (`DataTablePagination`, `DataTableToolbar`, `DataTableSkeleton`), sorting, filtering, row selection, column visibility, and empty state (ADR-0023). Two pagination strategies: offset (`DataTablePagination` with compact **`{n} results`**, optional rows-per-page UI flag, **`FIXED_ADMIN_TABLE_PAGE_SIZE` 10**, "Page X of Y") for bounded tables; cursor (`CursorPagination`) for append-only tables (ADR-0049). **Runbook:** `docs/architecture/patterns/admin-table-pagination.md`; repo search **`PARETO_PAGINATION_RANGE_COPY`**, **`PARETO_ADMIN_ROWS_PER_PAGE_UI`**. **Wide tables:** `TableWithOverflowHint` + `useHorizontalOverflow` (meaningful overflow **+8px**) + `HorizontalOverflowHint` above the bordered scrollport; agent-os **`scrollbar-overflow-patterns`**. **`SearchInput`:** debounced, `minLength=3` gate with passive hint, focus guard on `defaultValue` sync effect (prevents URL state changes from overwriting active user input), `placeholderData` on backing hook keeps toolbar mounted during filter changes. Pagination nav rail auto-hides when there is only one page (eliminates the "Page 1 of 1" dead control). Sidebar-aware `scrollToTop`: on pagination click, scrolls the `[data-sidebar-inset]` container (not `document`) so the sidebar chrome stays fixed.
  - `AccountPageSkeleton`: loading skeleton for account settings page
  - Toast notifications via Sonner
- **Overlay consistency (ADR-0053):** all overlays (Dialog, AlertDialog, Sheet, Drawer) share `bg-black/50` backdrop with no blur, `data-[state=open]:animate-in data-[state=closed]:animate-out` fade timing, title `text-base font-semibold leading-none tracking-tight`, close button before children, header `px-4 pt-4`, footer `px-4 pb-4`. Right Sheet default for sidebar layouts with `!w-full sm:max-w-lg` mobile pattern. `ResponsiveDialog` composite (7 named exports: `ResponsiveDialog`, `ResponsiveDialogContent`, `…Header`, `…Title`, `…Description`, `…Footer`, `…Close`) auto-switches between Dialog (desktop) and bottom Drawer (mobile) using `useIsMobile()` (768px, matches Tailwind `sm:`). SSR and first render default to Dialog (hydration-safe). Standard: `frontend/modal-sheet-drawer-patterns` (7-row component matrix, bottom Drawer, right Drawer vs Sheet decision).
- **Sentence-case UI copy:** all visible English text (nav labels, headings, buttons, toasts) uses sentence case. Standard: `frontend/ui-text-capitalization`. Fork checklist: `docs/product/fork-checklist-ui-copy.md`.
- **Content-area layout standard:** 10-section reference covering tabs, forms, cards, overlays, feedback (alert/toast/banner/empty), menus, skeletons, and table cells. Gap over space-y for composition wrappers. Standard: `frontend/content-area-layout`.
- Files: `components/ui/`, `components/`, `app/(app)/`, `app/globals.css`

## 11. Marketing Landing Page `[Shipped]`

Ships with a real landing page, not a placeholder.

- **`(marketing)` route group:** `app/(marketing)/layout.tsx` + `app/(marketing)/page.tsx`. Public, no auth, no sidebar. Completely separate from the authenticated app shell.
- **Three shadcnblocks components installed:** `Navbar2` (responsive nav with desktop NavigationMenu dropdowns and mobile Sheet menu), `Hero10` (headline + subheading + dual CTA + hero image), `Footer7` (multi-column link groups + social icons + copyright).
- **Two new shadcn/ui primitives added:** `Accordion` (used by Navbar2 mobile FAQ-style nav) and `NavigationMenu` (used by Navbar2 desktop dropdowns).
- **`lib/marketing/site-config.ts`:** SSoT for all marketing content — `MARKETING_ROUTES` (drives nav + footer + proxy allowlist), nav links, footer sections, social links (typed `SocialPlatform`), legal links, copyright text, and `MARKETING_PUBLIC_PREFIXES` consumed by `lib/supabase/proxy.ts`. All components read from this file; no hardcoded strings in the blocks. Forks edit one file to customize copy without touching component internals.
- **Marketing reduced to a single landing page (2026-05-09):** the routes `/features`, `/pricing`, `/docs`, `/changelog`, `/support` were removed along with their dedicated blocks (feature250, feature158, feature108, pricing28, faq1, faq10, hero7, changelog5, help1, help4, MarketingPlaceholder, SupportForm, MarketingSocialIcon, social-icon). The boilerplate ships only `/` (landing) with `Hero10`, `Feature190`, `Cta11`. Forks reintroduce specific marketing pages with their own content rather than ripping out 5 placeholder pages. `MARKETING_ROUTES` in `site-config.ts` is now empty by default; populate it to drive nav and footer links.
- **All internal nav/footer links use `<Link>`:** `navbar2.tsx` and `footer7.tsx` route through `next/link` for client-side navigation; external `href`s fall back to `<a>` via an `isInternalHref` discriminator. Disabled social icon wrappers meet WCAG 2.5.8 (`min-h-11 min-w-11`).
- **Self-hosted brand logos:** shadcn, Vercel, Supabase, Tailwind, and Pareto wordmarks live in `public/marketing/logos/`. Background pattern SVG in `public/marketing/patterns/`. Served via `next/image` with no CDN dependency; simplifies CSP (`imgSrc` no longer needs a third-party CDN origin).
- **Fork path:** replace or extend `Navbar2`, `Hero10`, `Footer7` in `components/marketing/` with your brand. Update `site-config.ts` for copy. The layout stays; only the components change.
- **Parallel route conflict resolved (BUG-005, 2026-05-24):** `app/(marketing)/legal/` and `app/legal/[slug]/` both resolved to `/legal`, causing Next.js to 500 every route in dev and CI. Fixed by deleting the `(marketing)/legal/` tree (commit 1362c462). The canonical `app/legal/[slug]/page.tsx` is kept: it has `generateStaticParams`, canonical `alternates`, slug allowlist, and `LastUpdatedCaption`. Trade-off: the `(marketing)/legal/` variant had inline JSON-LD structured data; porting that to `[slug]/page.tsx` is a deferred follow-up.
- Files: `app/(marketing)/`, `components/marketing/`, `lib/marketing/site-config.ts`, `public/marketing/`, `components/ui/accordion.tsx`, `components/ui/navigation-menu.tsx`

## 12. Testing Foundation `[Shipped]`

Tests that run, not just a framework installed.

- **Vitest + React Testing Library** configured and passing
- **Security test helpers** (`tests/helpers/security.ts`): reusable payloads and inspectors for security-focused tests — SQL injection strings, XSS payloads, path traversal sequences, and `assertNoErrorLeaks()` (checks that a response does not expose PostgREST PGRST codes or stack traces). Import in any test that touches search, file paths, or error surfaces.
- **78 test files** (63 web + packages + 15 mobile; 15 mobile Jest suites + 4 Maestro E2E + 1 web E2E) covering: auth (guards, password schemas, redirects, server actions, callback/confirm routes, logout, redirect-by-role, action-guards, auth form, proxy-public-routes, update-password-form), admin (RPCs, users hook, audit logs hook, pagination helpers, app-settings, legal page editor, log-admin-action, upsert-legal-page, brand-settings), consent, email (dev fallback, error handling), errors (Supabase error mapping, Zod sanitization), hooks (profile, app settings, horizontal overflow, realtime channel, realtime profile, query config), logging, notifications (hooks, server create), observability (environment, tracking), RPCs (core contracts), security (rate-limit Node+Deno parity, SECURITY DEFINER grants smoke test), storage (avatars client/server, file actions), utilities (cn, initials, sanitize, format-updated-at), data-table (pagination pages, cursor pagination helpers), edge (envelope contract), AI chat streaming (21 cases — happy path, error propagation, auth guard), multi-user RLS integration (5 cases; gated by `SUPABASE_INTEGRATION=1`), settings (get-public-app-settings), supabase (proxy). Mobile suites added in Parity Week (2026-05-16): legal pages, admin dashboard, admin audit logs. Web E2E (agent-browser): oauth-callback (3 cases, P0). Verify: `tests/**/*.test.{ts,tsx}`. Current baseline: 63 web+packages test files (2026-05-22); 78 mobile tests (Mobile Parity Week).
- **Test patterns** ready to extend: factory helpers, mocking strategy (mock external boundaries, not internal logic), colocated tests
- **SSR metadata smoke test** (`apps/web/tests/integration/ssr-metadata.integration.test.ts`): fetches raw HTML from 3 public routes (`/`, `/login`, `/sign-up`) and asserts `<title>`, `<meta name="description">`, `<meta property="og:title">`, `<meta property="og:description">` are present in the server-rendered output. Closes the SEO drift gap where a misconfigured layout or Suspense boundary can silently strip head tags without any test catching it. Gated by `SSR_SMOKE=1` (no server prerequisite on default `pnpm test`). Run via `SSR_SMOKE=1 TEST_BASE_URL=http://localhost:3000 pnpm test:ssr`. Shipped: PR #58 (2026-05-24, commit 8645a704, CP-04).
- **Progressive testing strategy (ADR-0019):** P0 (unit, auth/payments) in Phase 1, P1 (integration) in Phase 2, P2 (E2E) in Phase 3. E2E shipped in Slice 1 (2026-05-22) using agent-browser CLI (`tests/e2e/auth/oauth-callback.spec.ts`), not Playwright.
- **`signup-direct-entry.spec.ts` (P0 E2E):** zero-friction signup coverage (gate `E2E=1`): submit form → immediate session → `/portal/dashboard` → welcome confirmed via `has_welcome_email` RPC (coverage matrix flow #28).
- **`email-change.spec.ts` (P0 E2E, TC011):** email-change happy path (gate `E2E=1`): login → `ChangeEmailDialog` → Mailpit confirm link → new address verified by admin lookup. Closes the TC011 BLOCKED gap (coverage matrix flow #31).
- **`server-only` mock shim** (`tests/__mocks__/server-only.ts`): stub that satisfies Next.js `import 'server-only'` in jsdom, enabling unit tests for server utilities without a full Next.js runtime. `passWithNoTests: true` set so empty suites never fail (safe for forks that haven't added tests yet).
- Files: `tests/unit/`, `tests/__mocks__/`, `vitest.config.ts`
- **Mobile: Jest + RNTL** (`jest-expo/ios` preset, `setupFiles`/`setupFilesAfterEnv` split, `__mocks__/` centralized): 36 tests / 7 suites covering auth screens (login, sign-up, forgot-password, OAuth PKCE), account profile, push notification registration and bell. Patterns: double-submit prevention, network rejection, PKCE edge cases. `__resetStore()` sentinel in `expo-secure-store` mock prevents inter-test state leaks.
- **Mobile: Maestro E2E flows** (4 YAML files in `apps/mobile/e2e/`): `login`, `signup` (`${random}` unique email), `account-update`, `logout`. DRY `runFlow: login.yaml` reuse. Nightly CI workflow with `supabase db reset` + seed env var injection + `maestro test apps/mobile/e2e/`.
- Files: `apps/mobile/__tests__/`, `apps/mobile/__mocks__/`, `apps/mobile/jest.config.js`, `apps/mobile/e2e/`, `.github/workflows/mobile-e2e.yml`

## 13. Developer Experience `[Shipped]`

One command to start, many scripts to manage.

- **`pnpm dev:start`:** one command that checks Docker, starts Supabase, frees port 3000, and launches the dev server
- **`pnpm sync-env:mobile`:** regenerates `apps/mobile/.env.local` from `apps/web/.env.local` (`NEXT_PUBLIC_SUPABASE_*` → `EXPO_PUBLIC_*`) so rotating web keys does not leave mobile stale. Script: `scripts/sync-mobile-env.mjs`.
- **38 root pnpm scripts:** includes `dev`, `dev:start`, `dev:fresh`, `dev:mobile`, `dev:all`, `sync-env:mobile`, `build`, `start`, `lint`, `typecheck`, `typecheck:web`, `typecheck:mobile`, `test`, `test:critical`, `test:pr`, `test:ci`, `test:all`, `test:mobile`, `test:functions`, `clean:next`, `email:mailpit`, `email:resend`, `email:status`, Supabase CLI wrappers, `supabase:gen:types`, `depcruise`, `restore`, `prepare`. Full list: root `package.json`.
- **Tiered test scripts:** `test:critical` (P0 auth — deploy gate), `test:pr` (all unit — pre-PR), `test:ci` (auth + rpcs + logging — CI gate), `test:all` (full suite). Names and gates are documented in `CLAUDE.md` and root `package.json`.
- **`prepare` hook:** runs `husky` on `pnpm install` — pre-commit hooks activate for all developers without manual setup. The pre-commit hook executable bit is set via `git update-index --chmod=+x` so Linux/CI runners honour the hook out of the box (disk-level `chmod` is not enough; git index must track the bit separately).
- **IDE config baked in:** `.vscode/settings.json` + `.vscode/extensions.json` configure the Deno LSP scope for `supabase/functions/**` so Edge Function files get correct TypeScript diagnostics without affecting the rest of the monorepo. Files are force-added to git despite user-global gitignore patterns so forks receive the config immediately.
- **Test user seeding:** `admin@example.com` (admin/owner) and `member@example.com` (standard/member) auto-seeded on `supabase:reset`. Idempotent, data-preserving
- **Data-preserving restarts:** `pnpm dev:start` preserves existing local data (no implicit reset)
- **`.env.example` sync hook:** auto-syncs new env vars with `.env.local` via Claude Code hook
- **`proxy.ts` session pattern:** Next.js 16 pattern (replaces `middleware.ts`), refreshes session via `getClaims()` (JWT-only, no network call)
- **Type generation:** `pnpm supabase:gen:types` generates TypeScript types from local schema
- **squash-to-main workflow:** `scripts/squash-to-main.sh` automates migration squash + merge
- **Fork-light profile** (`scripts/create-project-light.sh`): second fork profile that archives ~80 historical ADRs into `docs/archive/` and retains only ~10 foundational ones (`scripts/fork-profiles/foundational-adrs.txt`). Run `./scripts/create-project-light.sh <name>` instead of `create-project.sh` when starting a side project, POC, or when the full ADR history would overwhelm a new team. The default batteries-included profile is unchanged. See `docs/fork-guide.md` "Choosing a Fork Profile" and ADR-0103.
- Files: `scripts/`, `scripts/sync-mobile-env.mjs`, `scripts/create-project-light.sh`, `scripts/fork-profiles/foundational-adrs.txt`, `package.json`, `proxy.ts`, `supabase/seed.sql`

## 14. Documentation System (DAC) `[Shipped]`

Documentation-as-Context designed for AI consumption.

- **`docs/index.yml`:** master manifest with priority, status, and tech classification for every doc file. AI tools check this first.
- **Technical inventory** (DRY Guard, 8 files): components, hooks, routes, utilities, db-functions, edge-functions, triggers, test-coverage-matrix. Check before creating new artifacts.
- **104 Architecture Decision Records** (through ADR-0111; some numbers intentionally skipped): immutable records of every architectural choice with context, alternatives, and consequences. ADR-0101: SECURITY DEFINER `SET search_path = ''` hardening. ADR-0102: per-worktree Supabase isolation. ADR-0103: fork-light profile. ADR-0104: ecosystem knowledge harvest routing. ADR-0105: browser engine policy. ADR-0106: client/server route allowlist boundary. ADR-0107: /setup-providers v1 scope. ADR-0108: TestSprite E2E discovery layer. ADR-0109: Mailpit-primary email-link testing. ADR-0110: email confirmation + recovery auth fixes. ADR-0111: email activation and DRY strategy. Verify: `docs/decisions/0*.md`
- **Past/Present/Future system:** app-snapshot (present), ADRs (past), roadmap-ideas (future), CHANGELOG (timeline)
- **Feature docs** (`docs/features/`): per-feature documentation with auth flow, state transitions, domain rules
- **Domain rules and state transitions** (`docs/context/`): data dictionary stubs, domain rules, auth flow documentation
- **Operations SOPs** (`docs/operations-sop/`): local setup, deployment procedures
- **Design system docs** (`docs/design-system/`): 6 files covering ecosystem, tokens, upstream comparison, migration notes, brand setup, third-party registries
- Files: `docs/`, `docs/index.yml`

## 15. Coding Standards (agent-os) `[Shipped]`

Cross-project conventions that enforce consistency.

- **207 standards** across 6 domains. Verify: `agent-os/standards/index.yml`
  - **database (20):** audit fields, naming, migrations, soft deletes, primary keys, function security, triggers, pagination, validation
  - **frontend (69):** accessibility (baseline + wcag-22 comprehensive), async UI states, forms, responsive design, SEO, state management, component patterns, dark mode, design-first workflow, route protection patterns, content-area-layout, modal-sheet-drawer-patterns, overlay consistency, UI text capitalization, horizontal overflow prevention, admin-ui-patterns, data-table interactivity, touch targets, Expo/React Native patterns (NativeWind conventions, error boundaries, offline sync), navigation patterns, marketing-layout-rhythm, tailwind-v4-container, mandatory-page-metadata (SSR `<title>` + `description` + OG contract), semantic-html-base-styling (base element styles via `@layer components`), admin-design-system-route (`/admin/design-system` for fork-time visual QA), tailwind-layer-components (layer discipline: components vs utilities)
  - **global (68):** backend layer selection (ADR-0062), code quality, testing strategy (now includes SSR smoke tier for metadata drift detection), git workflow, error handling, logging, security, deployment, documentation structure, user state verification, cross-platform development, platform package rules, monorepo/RN standards, worktree safety, ci-security-scanning (CodeQL + pnpm audit + Dependabot + SECURITY.md; SHIPPED 2026-05-23 via PR #52, see `.github/workflows/security.yml`), logging-parameter-sanitizer (structured log field allowlist to prevent PII leakage in server logs), design-system-enforcement (token violation guard on `.tsx`, check #32 for required-field `data-testid` conventions)
  - **integrations (8):** observability environment, fintech, AI provider, Stripe, email
  - **react-query (7):** mutation validation, optimistic updates, query key factory, request dedup, staletime tiers, devtools production gating, mobile query client (AppState focus + NetInfo online manager)
  - **supabase (35):** auth flow, RLS patterns, storage, Edge Functions, webhooks, type generation, session proxy, response envelope, security definer trigger bypass, worktree-db-isolation (per-worktree Supabase instance pattern for parallel agent work without DB collision), rate-limiting-tiers (now covers auth endpoints: `/auth/login`, `/auth/sign-up`, `/auth/forgot-password`)
- **Declarative format:** rule first, BAD/GOOD examples, Rules section with cross-references
- Files: `agent-os/standards/`, `agent-os/standards/index.yml`

## 16. AI Developer Ecosystem `[Shipped]`

Comprehensive AI tooling for development, review, and operations.

- **25+ specialized agents** (`~/.claude/agents/`): builder, ui-builder, debugger, error-fixer, migrator, security-reviewer, code-reviewer, architecture-reviewer, and more. Registry: `~/.claude/agents/index.yml`
- **100+ skills** (`~/.claude/skills/`): planning pipeline, QA tools, code review, documentation sync, browser automation, PM integration, and more
- **Auto-triggered rules** (`~/.claude/rules/` + `.claude/rules/`): design-first workflow, protect pre-built code, logging enforcement, technical inventory sync, session health check
- **30 project-level rules** (`.claude/rules/`): beyond the named examples, notable rules include `technical-inventory-sync` (updates inventory on file creation), `post-migration-doc-sync` (docs sync after migrations), `pareto-readme-sync` (README sync on capability changes), `suggest-qa-tests` / `suggest-smoke-test` / `suggest-web-qa` (proactive QA prompts post-feature), `design-system-enforcement` (token violation guard on `.tsx`), `migration-timestamp` (14-digit UTC enforcement), `mandatory-page-metadata` (enforces `<title>` + `description` + OG on every new route), `log-sanitization` (blocks PII field names in `logError`/`logInfo` call sites), `edge-functions` (Edge Function patterns guard), `expo-env-prefix` (`EXPO_PUBLIC_*` enforcement), `monorepo-import-guard` (prevents cross-app direct imports), `no-cookies-in-cache-scope` (prevents auth cookies in Next.js cache), `platform-file-pair` (enforces `.native.ts` parity when adding platform-specific files), and other cross-platform development guards.
- **`capture-capability` project skill** (`.claude/skills/capture-capability/`): project-local skill for documenting newly shipped capabilities into `template-capabilities.md` — with tier detection, count verification, and a comprehensive catalog of what AI tends to miss. The self-documentation loop for the boilerplate itself.
- **`AGENTS.md` cross-tool convention file:** lean (~100 line) subset of `CLAUDE.md` — same stack, commands, architecture, security rules, and DB conventions, stripped of Claude Code-specific syntax (`/commands`, skills, MCPs, `~/.claude/` references). Consumed by Codex, Cursor, OpenCode, Windsurf, and any AI tool that respects the AGENTS.md open standard (backed by Anthropic/OpenAI/Google/AWS). Kept in sync with `CLAUDE.md` via `/agents-md` skill + `agents-md-sync.sh` hook.
- **Hooks:** `.env.example` sync, pre-commit validation, `agents-md-sync.sh` (detects CLAUDE.md staleness)
- **`/local-tunnel` webhook dev skill** (`~/.claude/skills/local-tunnel/`): guided workflow for exposing localhost to the internet during webhook development. Covers Stripe (stripe-cli native alt), n8n, Supabase Edge Functions, RevenueCat, Resend, GitHub, Twilio, Shopify, and OAuth. Handles HMAC signature warnings, tool detection (cloudflared + ngrok + localtunnel + serveo), service-specific dashboard instructions, health check diagnostics, and cleanup protocol. Installed tools: `stripe-cli` + `cloudflared`. See `docs/operations-sop/machine-setup.md` section 6 and `docs/fork-guide.md` phase D+.
- **6 GitHub Actions workflows** (`.github/workflows/`): `web-ci.yml` (TypeScript + lint + full test suite on every PR to `dev`/`main`), `security.yml` (CodeQL static analysis + `pnpm audit` CVE gate, daily schedule + PR trigger), `eas-update.yml` (OTA update to the preview Expo channel on push to `dev`), `mobile-preview.yml` (EAS build for internal distribution), `mobile-production.yml` (EAS build for App Store / Play Store), `mobile-e2e.yml` (nightly Maestro E2E suite with `supabase db reset`). Plus `.github/dependabot.yml` for weekly npm + GitHub Actions dependency PRs (capped 5 npm + 3 actions, grouped minor/patch).
- **Planning pipeline:** `/plan-product` to `/product-discovery` to `/intake-spec` to `/shape-spec` to `/audit-plan` to `/execute-plan`
- **QA tools:** `/generate-qa-tests` (E2E scripts), `/visual-qa` (5 viewports), `/web-qa` (Lighthouse), `/smoke-test` (critical paths), `/dogfood` (exploratory)
- **Browser automation:** agent-browser (headless E2E), claude --chrome (real session), Chrome DevTools MCP (debugging)
- **PM integration:** Linear (PKO workspace), bidirectional sync via `/sync-project-status`, retroactive ticket tracking
- Files: `~/.claude/agents/`, `~/.claude/skills/`, `~/.claude/rules/`, `.claude/rules/`

## 17. Code Patterns `[Shipped]`

Established patterns used across the template.

- **RPC-first pattern:** no `supabase.from()` from frontend; always through RPC functions or Edge Functions
- **Response shaping:** max 3 DTO tiers (Ref, Summary, Detail)
- **Form patterns:** client-side + server-side validation, shared Zod schema (planned), error display strategy
- **Error handling:** user-friendly messages for auth, loading/error/empty states for every async operation
- **Auth guards:** composable guards for JWT check, active user, role-based access
- **Feature flags:** client (`PostHogFeatureFlag`) + server (`isFeatureEnabled()`) via PostHog (opt-in)
- **17+ React Query hooks** split by ADR-0088 (entity-hook SSoT): shared queries live in `packages/hooks/` (consumed by web + mobile), web-only mutations live in `apps/web/lib/hooks/`. CACHE_TIERS stale-time presets, optimistic updates, query key factories. Verify: `docs/architecture/technical-inventory/hooks.md`
  - **Shared queries (`packages/hooks/`):** `useProfile`, `useUpdateProfile`, `useAppSettings`, `usePublicAppSettings`, `useAdminUsers`, `useAdminAuditLogs`, `useLegalPages`, `useNotifications`, `useUnreadCount`, `useMarkRead`, `useMarkAllRead`, `useNotificationFlags`, `useHorizontalOverflow`, `useServerSyncedField`, `useRealtimeChannel`, `useRealtimeProfile`
  - **Web-only mutations (`apps/web/lib/hooks/`):** `useFileUpload`, `useAdminUpdateProfile`, `useAdminUpdateEmail`, `useUpsertAppSetting`, `useUpdateUserRole`, `useDeactivateUser`, `useReactivateUser`, `useUpdateOrganizationName`. Web-only because the file-upload / admin-mutation surfaces are web-only today.
  - **`useRealtimeChannel` (universal broadcast invalidation):** replaces the 4 near-clone realtime hooks (ADR-0078). Pass `channel`, `event`, `invalidateKey`; the hook handles `TOKEN_REFRESHED` re-subscribe, `SIGNED_OUT` teardown, and `private: true` ACL flag.
  - **`useServerSyncedField` (controlled input helper):** syncs a field value from the server without clobbering an active user input. The `document.activeElement` guard prevents the classic React bug where a parent refetch wipes what the user is typing.
  - **`useNotificationFlags` (admin toggles):** read/update `app_settings` flags like `email_welcome_enabled`. Backs the Notifications tab in `/admin/settings`.
- **5 query key factories** (`packages/hooks/src/query-keys/`): `profileKeys`, `appSettingsKeys`, `notificationKeys`, `adminKeys`, `legalKeys`. No raw string keys anywhere in `useQuery` calls. Verify: `packages/hooks/src/query-keys/*.ts`
- **Path aliases:** always `@/` (never relative `../`)
- **Named exports:** all components use named exports (no `export default`)
- Files: `apps/web/lib/hooks/`, `apps/web/lib/auth/`, `packages/hooks/`

## 18. Configuration & Infrastructure `[Shipped]`

Ready-to-use project configuration.

- **Supabase `config.toml`:** auth config (email confirmation disabled, 8-char password minimum, uppercase+lowercase+digit requirement), rate limits, storage buckets. `max_rows = 1000` API guard prevents accidental large payloads. `schemas` array controls which schemas are exposed via the REST API — forks adding a new schema must append it here.
- **Environment variables:** web in **`apps/web/.env.local`** (`NEXT_PUBLIC_*`, `SUPABASE_SERVICE_ROLE_KEY` for server/Edge); mobile in **`apps/mobile/.env.local`** (`EXPO_PUBLIC_*`). **`apps/web/.env.example`** catalogs all vars and is auto-copied by `pnpm dev:start` into `apps/web/.env.local` when missing.
- **`.env.example`:** template with all required and optional vars, auto-synced via hook
- **`next.config.ts`:** TypeScript strict config, App Router
- **TypeScript:** strict mode with `noUncheckedIndexedAccess`
- **ESLint:** configured with React Compiler lint rules (warn mode, ADR-0024)
- **`.mcp.json`:** shadcn MCP server for real-time component search across registries
- **`supabase/seed.sql`:** idempotent seed data with test users
- **Package manager:** pnpm with lockfile enforced
- Files: `supabase/config.toml`, `apps/web/.env.example`, `apps/mobile/.env.example`, `next.config.ts`, `tsconfig.json`, `.eslintrc.json`, `.mcp.json`, `package.json`

---

## 19. Performance Patterns `[Shipped]`

Optimization patterns baked into the template, not bolted on later.

- **CACHE_TIERS stale-time presets** (`packages/hooks/src/query-config.ts`): frozen constant with `STATIC`, `SLOW`, `NORMAL`, `FAST`, `REALTIME` tiers for React Query `staleTime` configuration. Prevents ad-hoc cache durations.
- **Font optimization:** `next/font` with `font-display: swap` for zero layout shift on custom fonts
- **React Query devtools gating** (`apps/web/components/providers/query-provider.tsx`): lazy-loaded only in development, saving ~200KB from production bundle
- **WebP image compression:** client-side compression via `browser-image-compression` before upload (avatar flow), reducing storage and bandwidth
- **Skeleton loading states:** `AccountPageSkeleton`, `DataTableSkeleton` for perceived performance during data fetches
- **JWT-only session refresh:** `proxy.ts` uses `getClaims()` (zero network calls) instead of `getUser()` (database round-trip) on every request
- **React Query retry:1:** single retry on failed queries (default is 3), reducing unnecessary network calls on permanent failures
- **Query optimization (benchmarked on 1M rows):** UNION split COUNT for multi-table ILIKE search (GIN activation on each table independently), count-once-cache pattern (skip COUNT on cursor pages, frontend caches), `pg_class.reltuples` for instant unfiltered counts, UUID search detection (exact equality instead of `uuid::text ILIKE`). Benchmarked: COUNT 2085ms to 210ms (10x), data fetch 500ms to 17ms (29x). Standards: `database/count-strategies`, `database/query-anti-patterns`. ADR-0056.
- **Accent-insensitive search:** `immutable_unaccent()` wrapper + functional GIN indexes on 3 profiles columns (user-generated text). Audit_logs columns keep raw indexes (controlled values). Searching "martinez" finds "Martínez", "munoz" finds "Muñoz". Handles all Latin diacritics (é, ñ, ü, ç, etc.). Default for all search RPCs. No client-side changes needed. Standard: `database/accent-insensitive-search`.
- **pg_trgm GIN indexes:** 6 functional trigram indexes (3 on profiles, 3 on audit_logs) with `minLength=3` enforcement on frontend `SearchInput`. ILIKE wildcard escaping in RPCs prevents injection.
- Files: `packages/hooks/src/query-config.ts`, `apps/web/components/providers/query-provider.tsx`, `apps/web/lib/supabase/proxy.ts`, `apps/web/components/account/`, `apps/web/components/data-table/`, `supabase/migrations/20260404*`

## 20. Error Handling and Resilience `[Shipped]`

Systematic error handling from day one, not added after the first production incident.

- **ErrorState component** (`components/error-state.tsx`): reusable error display with icon, title, description, and optional retry action. Used across all error boundaries and inline error states.
- **Error boundaries:** `app/error.tsx` (global) catches unhandled React errors, reports via `reportError()`, renders recovery UI. Detects stale-deploy chunk load errors (`ChunkLoadError` / `Loading chunk` pattern) and shows a "Reload page" CTA instead of a generic error message — prevents user confusion after a new deployment.
- **Auth error mapping:** `toAuthError()` and `toAppError()` (`lib/auth/errors.ts`) map raw Supabase error codes to user-friendly, actionable messages
- **`useReportBoundaryError` hook:** automatically reports error boundary catches to observability layer
- **Loading/error/empty states:** every async operation has all three states handled (enforced by `agent-os/standards/frontend/async-ui-states.md`)
- **Skeleton loading:** shimmer placeholders instead of spinners for perceived performance
- **AlertDialog for destructive actions:** confirmation dialogs before account deactivation, session revocation, and other irreversible operations
- **Toast notifications:** success/error feedback via Sonner for all user-initiated mutations. Position: top-right with a visible close button. Toast deduplication (300ms window): identical message + type combinations are suppressed so rapid retries or double-clicks never show stacked toasts.
- Files: `components/error-state.tsx`, `app/error.tsx`, `lib/auth/errors.ts`, `lib/hooks/`, `components/ui/sonner.tsx`

## 21. Code Quality Patterns `[Shipped]`

Architectural patterns that keep the codebase maintainable as it grows.

- **Auth guards** (`lib/auth/guards.ts`): `requireAuth()`, `requireActiveUser()`, `requireRole()` as composable guard clauses for server-side route protection
- **DTO tiers:** max 3 response shapes (Ref, Summary, Detail) via `Pick`/`Omit` from `Database` types. No leaking full DB rows to UI.
- **Dependency direction:** UI components -> hooks -> RPC/services -> database. Never the reverse.
- **RPC-first:** no `supabase.from()` from frontend; all data access through RPC functions or Edge Functions
- **Observability barrel module** (`lib/observability/`): never import `posthog-js` or `posthog-node` directly. All calls go through `reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`.
- **No business logic in UI:** logic lives in hooks, services, or RPC functions. Components handle rendering only.
- **Named exports everywhere:** all components use named exports (no `export default`), enabling tree-shaking and grep-ability
- **Path aliases:** always `@/` (never relative `../`), enforced project-wide
- **Data-table utilities** (`lib/data-table/`): `column-meta.ts` (typed `ColumnMeta` helpers for TanStack Table column definitions); `pagination-pages.ts` (`getPaginationPages()` computes the visible page range for the numbered rail). Keep table logic in `lib/data-table/`, not inside page components.
- Files: `lib/auth/guards.ts`, `lib/observability/`, `lib/hooks/`, `lib/logging/`, `lib/data-table/`

## 22. DRY and Single Source of Truth `[Shipped]`

Constants, rules, and configuration defined once and referenced everywhere.

- **PASSWORD_RULES SSoT** (`packages/validators/src/validate-password.ts`): password validation rules (8+ chars, uppercase, lowercase, digit) defined once, consumed by sign-up form, update-password form, and Supabase `config.toml`
- **Canonical routes** (`apps/web/lib/routes.ts`): `PORTAL_ROUTES`, `ADMIN_ROUTES`, and `ADMIN_BREADCRUMB_SEGMENTS` as pathname SSoT for sidebar links, `next.config` redirects, and breadcrumb labels (see `naming-conventions` standard).
- **Query key factories** (`packages/hooks/src/query-keys/`): centralized query key definitions for React Query cache management. One factory per domain (profile, organization, settings).
- **CACHE_TIERS frozen const** (`packages/hooks/src/query-config.ts`): stale-time presets defined once, used by all hooks. No magic numbers in `useQuery` calls.
- **`cn()` utility** (`packages/utils/src/cn.ts`): single className merging function (clsx + tailwind-merge) used across all components
- **FALLBACK_MESSAGE** (`packages/db/src/errors.ts`): single fallback error message for unmapped error codes
- **Semantic design tokens:** colors defined once in `apps/web/app/globals.css` via CSS variables, referenced via semantic names (`bg-background`, not `bg-white`)
- **`appConfig` SSoT** (`apps/web/lib/config/app.ts`): fork-time toggles — `defaultAuthenticatedRoute` and boolean feature flags. `DEFAULT_AUTHENTICATED_ROUTE` wired from `appConfig`, not hardcoded.
- **Format utility suite** (`packages/utils/src/format-date.ts`, `packages/utils/src/format-number.ts`): `formatDate`, `formatTime`, `formatDateTime` (locale-aware), `formatPrice` (cents to currency), `formatFileSize` (bytes to human-readable). No ad-hoc `Intl` calls in components.
- **Sanitization suite** (`packages/utils/src/sanitize.ts`): `sanitizeSearchQuery` (SQL LIKE escaping) and `sanitizeFilename` (path-safe, URL-decoded, truncated). Centralize all user-input cleaning.
- **Zod string helpers** (`apps/web/lib/validation/string-validation.ts`): `trimmedString` and `nonWhitespaceString` — reusable primitives, import instead of repeating `.trim().min(1)` refinements.
- **`getInitials` utility** (`packages/utils/src/initials.ts`): `getInitials(firstName, lastName, email)` derives display initials via a 6-level cascade (first+last initials, first only, last only, email prefix, "U"). Used by `UserAvatar`. Never duplicate this logic in components.
- Files: `packages/validators/src/validate-password.ts`, `apps/web/lib/routes.ts`, `packages/hooks/src/query-keys/`, `packages/hooks/src/query-config.ts`, `packages/utils/src/cn.ts`, `apps/web/lib/config/app.ts`, `packages/utils/src/format-date.ts`, `packages/utils/src/format-number.ts`, `packages/utils/src/sanitize.ts`, `packages/utils/src/initials.ts`, `apps/web/lib/validation/string-validation.ts`, `apps/web/app/globals.css`

## 23. Type Safety `[Shipped]`

TypeScript strict mode with runtime validation at system boundaries.

- **Strict mode + `noUncheckedIndexedAccess`:** catches null/undefined access at compile time
- **Environment validation** (`lib/env.ts`): `t3-env` + Zod schemas validate all env vars at build time. Missing or malformed vars fail the build, not production.
- **`JwtClaims` derived type:** typed JWT payload extracted from Supabase session, used across proxy and guards
- **DTO types via `Pick`/`Omit` from `Database`:** response types derived from the generated Supabase types, not manually redefined
- **Zod schemas for form validation:** shared between client and server (password rules, profile updates)
- **`database.types.ts` auto-generation:** `pnpm supabase:gen:types` generates types from local schema, ensuring DB and TypeScript stay in sync
- Files: `lib/env.ts`, `lib/auth/`, `database.types.ts`, `tsconfig.json`

## 24. Accessibility (a11y) `[Shipped]`

WCAG 2.1 AA patterns built into the template's components and pages.

- **`aria-labelledby`:** section headings linked to their content regions (account page sections)
- **`aria-describedby`:** error messages linked to their form inputs for screen reader context
- **`role="alert"`:** dynamic error messages announced immediately by screen readers
- **`sr-only` patterns:** visually hidden text for icon-only buttons and status indicators
- **`aria-invalid`:** form inputs marked invalid when validation fails
- **`autoComplete` attributes:** `current-password`, `new-password`, `email` on all auth forms for password manager support
- **`lang="en"`:** document language set on `<html>` element for screen reader pronunciation
- **Semantic HTML:** headings hierarchy (h1-h3), `<main>`, `<section>`, `<form>`, `<label>` used correctly throughout
- **`focus-visible` keyboard rings:** all shadcn/ui interactive primitives use `focus-visible:ring-3` (not `focus:ring`), so focus indicators appear only for keyboard/sequential navigation, never on mouse click. Satisfies WCAG 2.4.11 Focus Appearance without visual noise for pointer users.
- **`aria-invalid` ring variant on form controls:** button and input primitives include `aria-invalid:border-destructive aria-invalid:ring-destructive/20` variants — the focus ring color shifts to destructive red when `aria-invalid="true"`, reinforcing error state visually and for AT users simultaneously.
- Files: `app/layout.tsx`, `components/auth/`, `components/account/`, `components/ui/`

## 25. Data Privacy and Compliance `[Shipped]`

- **Cookie consent system:** `CookieConsentBanner` (GDPR/CCPA, fixed bottom, accept/decline), `lib/consent/` utilities (`getConsentStatus`, `setConsentStatus`, `subscribeToConsentChanges`). SSR-safe. Cross-tab sync via StorageEvent. CONSENT_GRANTED_EVENT bridges banner to PostHog.
- **Consent-gated analytics:** PostHog only initializes after explicit user consent. `opt_out_capturing()` + `reset()` on revocation. `opt_in_capturing()` on re-grant. Environment property preserved across revoke/re-grant.
- **Legal pages:** `/legal/privacy` (7 sections: collection, use, cookies, retention, third parties, GDPR/CCPA rights, contact) and `/legal/terms` (9 sections) with canonical URL metadata. Accessible without auth.
- **Standards defined:** `agent-os/standards/global/data-privacy.md` (PII handling, data retention, right-to-erasure patterns), `agent-os/standards/global/error-sanitization.md` (never expose internal errors to users)
- **Soft deletes by default:** `deleted_at` field on all tables supports future right-to-erasure compliance
- **Audit logs:** append-only `audit_logs` table provides compliance trail for who changed what, when
- **DB-backed consent (fork guidance):** `lib/consent/index.ts` uses localStorage (sufficient for most forks). Forks targeting EU users requiring server-side consent proof should store the decision in the database with a timestamp when the user is authenticated.
- Files: `lib/consent/index.ts`, `components/cookie-consent-banner.tsx`, `components/providers/posthog-provider.tsx`, `app/legal/`

## 26. Monitoring and Health Checks `[Roadmap]`

Standards defined, implementation pending.

- **Standards defined:** `agent-os/standards/global/monitoring-health-checks.md` (health endpoints, uptime monitoring, alerting), `agent-os/standards/global/correlation-ids.md` (request tracing across services)
- **Environment gating shipped:** observability layer tags all events with `environment` property; alert rules only fire for preview + production
- **Implementation pending:** `/api/health` endpoint, uptime monitoring integration, correlation ID middleware, structured logging with request IDs. Add when deploying to production.

## 27. Cross-Platform (Monorepo + Mobile) `[Shipped]`

Turborepo monorepo with shared packages and Expo mobile scaffold.

- **Turborepo + pnpm workspaces:** `apps/web/` (Next.js), `apps/mobile/` (Expo), `packages/*` (8 shared packages). Build, lint, typecheck orchestrated via turbo.json
- **8 shared packages:** `@repo/config` (TS configs, design tokens), `@repo/types` (database.types.ts, DTOs, `PaginatedOffsetEnvelope<T>` + `PaginatedCursorEnvelope<T>` generic types that match the response-envelope standard — retires inline casts in hook layers), `@repo/validators` (Zod schemas, single-source email + password validation), `@repo/utils` (cn, formatters), `@repo/db` (platform-resolved Supabase client), `@repo/hooks` (TanStack Query hooks, CACHE_TIERS), `@repo/storage` (cross-platform avatar + file upload core; web adapter uses `@supabase/ssr`, React Native adapter uses `fetch + FormData {uri, name, type}` to bypass Hermes JSON serialization; see §4 for the full module), `@repo/ui` (component strategy stub; web=shadcn/ui, mobile=react-native-reusables, tokens from config)
- **Structure Lock Contract (ADR-0059):** workspace topology is frozen. Renaming or adding apps/packages requires explicit proposal + team review + ADR update. Prevents accidental restructuring during active multi-platform development.
- **Platform resolution:** `packages/db` uses `package.json` exports field (`react-native` condition routes to `client.native.ts` with expo-secure-store; `browser`/`default` routes to `client.web.ts` with @supabase/ssr cookies)
- **Expo mobile scaffold** (`apps/mobile/`): SDK 55, React Native 0.83, NativeWind v4 (Tailwind CSS v3), TanStack Query, expo-secure-store for encrypted auth tokens
- **Mobile auth infrastructure:** `AuthProvider` context with `onAuthStateChange`, `AppState` listener (start/stop auto-refresh gated on session), `getSession()` with `.catch` error handling, try/catch `signOut` with Alert. `AuthGate` returns null while loading (prevents route flash). `createContext<T | null>(null)` for proper null guard
- **Mobile auth parity (Wave 3 Phase 5):** Full email/password flows (login, sign-up, forgot password, update password) using `@repo/validators` Zod schemas. Margin-free `FormField`/`FormInput`/`FormError` form primitives. `friendlyAuthError()` maps Supabase auth error codes to actionable user text.
- **OAuth PKCE (Apple + GitHub) on mobile:** `supabase-js` owns the PKCE verifier (never generate manually). `openAuthSessionAsync` callback parses both query params and URL fragment for the `code` (GitHub delivers code in fragment). State validated before exchange. `exchangeCodeForSession` completes the flow. Never logs token, code, or verifier.
- **PASSWORD_RECOVERY race guard:** `update-password.tsx` calls `getSession()` on mount in addition to listening for `PASSWORD_RECOVERY` event. Prevents premature redirect when deep-link resolves before the auth state listener fires.
- **Avatar upload on mobile:** `expo-image-picker` -> Supabase Storage `avatars` bucket via `pickAndUploadAvatar(userId, accessToken)`. Uses `FormData {uri, name, type}` against the REST API directly (supabase-js `.upload()` serializes as JSON on Hermes/Android; `blob()` produces 0-byte uploads). Stable filename (`{userId}/avatar.{ext}` with `upsert: true`) prevents orphaned objects. Returns storage path; consumer bumps `avatarVersion` key to force image re-fetch without a cache-buster query string in the DB. MIME allowlist (JPEG/PNG/WebP) + 5 MB cap + 401 handling. Upload and profile save in separate try/catch blocks so a Storage failure does not block profile name save.
- **Profile management on mobile:** `(app)/account.tsx` backed by `useProfile` + `useUpdateProfile` from `@repo/hooks` (same `get_my_profile` / `update_my_profile` RPCs as the web app). Password change calls `signOut({ scope: 'others' })` after success to revoke other sessions.
- **Mobile observability shim:** `src/lib/observability/index.ts` exports `reportError` + `trackEvent` backed by `console`. Swap for `posthog-react-native` without touching callers.
- **Mobile push notifications (Wave 3 Phase 6):** `usePushRegistration()` hook requests APNs/FCM permission on mount and on `AppState` resume (24h throttle). Registers token via `register_push_token` RPC. `NotificationBell` component in tab header shows unread count. Wired to `useUnreadCount()` from `@repo/hooks`. `send-push` Edge Function handles server-side delivery (audit-first, batched 100/request, stale token cleanup). Dev Client mandatory for native push modules.
- **Zod env validation:** `env.ts` imported as side-effect in `_layout.tsx` for fail-fast startup. `zod` is a direct dependency (not transitive)
- **EAS configuration:** 3 profiles (development/simulator, preview/internal, production/store). Template infrastructure; forks create their own Expo account
- **Mobile admin portal (Mobile Parity Week, Phases 5-6):** `apps/mobile/src/app/(app)/admin/` with `dashboard.tsx`, `users.tsx`, `audit-logs.tsx`, `settings.tsx`. Role gate centralized in `_layout.tsx` (useProfile + redirect, fail-closed on error). Audit logs use cursor pagination + Realtime invalidation via canonical `useAdminAuditLogs` hook (`admin-audit-logs-updates` broadcast channel).
- **Pattern: mobile-admin defers mutations to web.** Settings screen on mobile renders a "managed on web" info card instead of duplicating the mutation forms. Reusable for forks that extend the admin surface without rewriting forms per platform. Aligned with `agent-os/standards/global/cross-platform-development.md` (Web-First Parity Flow).
- **Mobile legal pages (Mobile Parity Week, Phase 4):** `apps/mobile/src/app/(app)/legal/[slug].tsx` renders DB-driven legal content via `useLegalPages` + a custom `legal-html-renderer.tsx` (htmlparser2 + domhandler turn server-sanitized HTML into a React Native ScrollView tree, no WebView dependency). Realtime broadcast invalidates the cache so admin edits propagate live.
- **Mobile auth parity screens (Mobile Parity Week):** `(auth)/error.tsx` (deep-link error landing with friendly code mapping), `(auth)/sign-up-success.tsx` (post-signup confirmation when email verification is enabled), native `Alert.alert` sign-out confirmation on account screen (parity with web `AlertDialog`).
- **Migration playbook** (`docs/archive/2026-05/migration-playbook.md`): 5-phase step-by-step guide tested on Pareto, reusable for forks. Phase 5 includes 13 gotchas covering PKCE ownership, race guards, Hermes FormData workaround, and stable avatar filenames
- **Structure Audit (ADR-0063, 2026-04-09):** 33 findings cleaned. Tests consolidated per package (own vitest runners for hooks + utils). `.npmrc` owns pnpm config. All tsconfigs extend shared base. Marketing blocks have semantic aliases. packages/ui is a loud-fail stub. 11-rule structure contract enforced (including root cleanliness first-impression test).
- **ADRs:** 0050 (React Native adoption), 0051 (monorepo with Turborepo), 0052 (universal code sharing strategy), 0059 (structure lock contract), 0063 (structure audit cleanup), 0065 (route group index page convention), 0078 (`useRealtimeChannel` consolidation), 0088 (entity-hook SSoT), 0089 (cross-platform feature parity)
- Files: `apps/mobile/`, `packages/`, `turbo.json`, `pnpm-workspace.yaml`, `.npmrc`

---

> **Open-ended:** This document grows with the template. When shipping a feature
> that adds a new engineering dimension not covered above, add a new section.
> AI tools: proactively suggest new sections when code patterns don't fit
> existing categories.
