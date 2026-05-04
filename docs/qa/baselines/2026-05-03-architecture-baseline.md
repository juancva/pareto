---
TITLE: Architecture Baseline 2026-05-03
AI_CONTEXT: Phase 1A baseline of Blueprint architecture before the Phase 3 deepening overhaul. Read-only audit using Pocock/Ousterhout vocabulary (module, interface, depth, seam, adapter, leverage, locality). Use to measure Phase 3 progress.
DEPENDENCIES:
  - agent-os/standards/global/software-fundamentals.md
  - agent-os/standards/global/architecture-vocabulary.md
  - agent-os/standards/global/backend-layer-selection.md
  - agent-os/standards/global/monorepo-conventions.md
  - agent-os/standards/global/platform-package-rules.md
  - docs/decisions/0059-monorepo-structure-lock-contract.md
  - docs/decisions/0060-packages-ui-stub-vs-real.md
  - docs/decisions/0062-backend-layer-selection.md
  - docs/decisions/0071-auth-guards-defense-in-depth.md
TECH: [global, nextjs, supabase, expo, monorepo]
---

# Blueprint Architecture Baseline 2026-05-03

Phase 1A read-only audit. Vocabulary: module / interface / implementation / depth / seam / adapter / leverage / locality (per `architecture-vocabulary.md`). Findings are tagged for Phase 3 categories: **deepen**, **extract**, **merge**, **delete**, **leave-alone**. Severity is independent of category.

## 1. Executive Summary

- **5 near-clone realtime hooks** (`packages/hooks/use-realtime-*.ts` + `apps/web/lib/hooks/use-realtime-admin-users.ts`) are the highest-leverage shallow modules in the repo: 30-line side-effect hooks that differ only in a channel name and a query key. **5 callers, 1 pattern.** Top Phase 3 candidate.
- **Two SSoT for the web Supabase browser client.** `apps/web/lib/supabase/client.ts` and `packages/db/src/client.web.ts` both export `createClient()` over `@supabase/ssr`, with apps/web split roughly 50/50 between them. Real risk: drift in cookie/session config that silently logs users out.
- **Cross-app hook-package leakage.** `apps/web/lib/hooks/use-admin-users.ts` (web-only) and `packages/hooks/src/use-admin-audit-logs.ts` (universal) are sibling implementations of the same admin-list pattern but live in different layers. Re-using an admin pattern on mobile means rewriting it; this defeats the point of `@blueprint/hooks`.
- **`auth/` is a flat directory of 9 mostly-shallow modules** (`logout.ts` 11 LOC, `login-reasons.ts` 11 LOC, `redirect-by-role.ts` 28 LOC, `redirect.ts` 29 LOC, `consent-config.ts` 18 LOC). Each has a real reason to exist, but they fragment the auth surface. Candidates for **merge** into `lib/auth/index.ts` with a richer interface.
- **Healthy deep modules exist.** `withAction()` (auth + revalidate + error mapping), `requireRole()` (cache + redirect + role gate), `proxy.ts` (session refresh + public-route allowlist), `client.native.ts` (SecureStore adapter + singleton + env validation) all hide real complexity behind small interfaces. Phase 3 should preserve these; the goal is to raise the median, not flatten the ceiling.

**Severity counts:** Critical 2 | Should-fix 7 | Nice-to-have 6 | Pre-existing 3.

## 2. Findings by Severity

### Critical

#### C1. Two SSoT for web Supabase browser client
- **Location:** `apps/web/lib/supabase/client.ts` (9 LOC) and `packages/db/src/client.web.ts` (23 LOC).
- **Problem (vocab):** Two modules with the same interface `createClient(): SupabaseClient`. Both wrap `createBrowserClient` from `@supabase/ssr` with the same env vars. Callers split: `lib/supabase/client.ts` is imported by 16 web files (auth forms, account components, hooks); `@blueprint/db` (web target) is imported by 19 web files (most admin hooks, legal-realtime-watcher) and all mobile files. Net: same module, two seams.
- **Impact (now or at scale):** A future change to cookie/session options (e.g., `auth.flowType`, custom cookie domain) lands in only one of the two. Symptom would be intermittent silent logouts on the half of the app that uses the un-updated client. Also forces every reviewer to remember which client a given file uses.
- **Phase 3 category:** **delete** (`apps/web/lib/supabase/client.ts`) or **merge into** `@blueprint/db`.
- **Leverage:** ~35 callers (16 + 19).

#### C2. Edge Function proxy via Server Action (Trigger D)
- **Location:** `apps/web/lib/supabase/edge.ts` (94 LOC, `"use server"` at line 1).
- **Problem (vocab):** Server Action whose primary action is `supabase.functions.invoke(...)`. The interface is "server-side typed Edge invoker", but the implementation is a thin proxy: auth check + invoke + envelope normalization. The seam adds a network hop (browser -> Vercel SA -> Supabase Edge) for what could be `supabase.functions.invoke()` from the client (Edge Function already enforces JWT). The `ALLOWED_FUNCTIONS = ["generate-upload-url"] as const` whitelist is fed by zero callers in current code (grep returns no callsites of `invokeEdgeFunction`).
- **Impact:** Standard violation (`backend-layer-selection.md` Trigger D, "never proxy RH/SA -> EF"). Doubles cold-start cost. Couples the Edge Function URL to the Vercel deploy, so a Vercel rollback breaks any feature using this path on mobile-equivalent flows. Fork who copies this for a real flow inherits the anti-pattern.
- **Phase 3 category:** **delete** (no current consumer) or document as `_examples/`.
- **Leverage:** 0 production callers.

### Should-fix

#### S1. Realtime hook family is a near-perfect copy-paste seam
- **Locations:**
  - `packages/hooks/src/use-realtime-profile.ts` (42 LOC, broadcast)
  - `packages/hooks/src/use-realtime-app-settings.ts` (31 LOC, broadcast)
  - `packages/hooks/src/use-realtime-legal-pages.ts` (31 LOC, broadcast)
  - `packages/hooks/src/use-realtime-admin-audit-logs.ts` (31 LOC, broadcast)
  - `packages/hooks/src/use-notifications.ts:73-124` (`useRealtimeNotifications`, postgres_changes, 51 LOC)
  - `apps/web/lib/hooks/use-realtime-admin-users.ts` (32 LOC, broadcast)
- **Problem (vocab):** Six near-clone modules, each shallow (30-50 LOC). The interface that callers exercise is uniform: "subscribe + invalidate query key on event". The implementation differs only in the channel name, the event name, and the queryKey. The deletion test passes: collapse them to one deep `useRealtimeInvalidate({ channel, event, queryKey })` and the complexity disappears at the call site (one line each instead of an extra file each).
- **Impact:** A bug fix that landed in `useRealtimeNotifications` (cancellation race during `setup`, lines 78-115) does NOT exist in the broadcast variants. Net result: 5 places where the same race is dormant. Adding a new realtime entity means writing a 31-line file again instead of one line.
- **Phase 3 category:** **merge** into `packages/hooks/src/use-realtime-channel.ts` with `kind: "broadcast" | "postgres_changes"` selector, then **delete** the six callsites' files.
- **Leverage:** 6 hooks, ~6 callers each (every list/detail screen).

#### S2. Hook duplication across `apps/web/lib/hooks/` and `packages/hooks/`
- **Locations:**
  - `apps/web/lib/hooks/use-admin-users.ts` (218 LOC, web-only)
  - `apps/web/lib/hooks/use-app-settings.ts` (77 LOC, web-only)
  - vs `packages/hooks/src/use-admin-audit-logs.ts` (141 LOC, universal)
  - vs `packages/hooks/src/use-profile.ts` (139 LOC, universal)
- **Problem (vocab):** Two parallel module families with the same interface shape (`useEntity()` returning RPC-backed React Query hook + Realtime subscription). One lives in `packages/hooks`, the other in `apps/web/lib/hooks`. The classifier appears to be "calls a server action?" (web-only) vs "pure RPC?" (universal). But that classifier is leaky: `useUpdateUserRole` and `useDeactivateUser` are pure RPC mutations and could live in `@blueprint/hooks`; only `logAdminAction` (`apps/web/lib/admin/server-actions.ts`) is web-coupled. Same for `useAppSettings`: only `useUpsertAppSetting` (which calls a Server Action) needs to be web-only. The current carve fragments the package boundary.
- **Impact:** Mobile cannot reuse the admin user list/deactivate/role-change UI without rewriting. Forks pay this every time they want admin parity. Standard violation: per `monorepo-conventions.md`, `packages/hooks` should be the SSoT for query hooks; `apps/web/lib/hooks` should hold only web-coupled hooks (Server Actions, `next/navigation`).
- **Phase 3 category:** **extract** the pure-RPC parts of `use-admin-users.ts` and `use-app-settings.ts` into `@blueprint/hooks`; keep the Server-Action-coupled mutations as thin web-only wrappers.
- **Leverage:** 4 callers each.

#### S3. `lib/admin/utils.ts` mixes 3 unrelated badge helpers
- **Location:** `apps/web/lib/admin/utils.ts` (25 LOC).
- **Problem (vocab):** `getActionVariant`, `getRoleBadgeVariant`, `getStatusBadgeVariant` are three independent string-to-badge mappers in one module named `utils`. The interface is "import three unrelated functions from `admin/utils`". Three callers (audit-logs columns, users columns, audit-log table). The "admin/utils" name carries no leverage; it is an inbox.
- **Impact:** Adds a fake taxonomy ("admin utilities"). Future admin display logic accretes here without owners. Equivalent of medical-records "miscellaneous" folder.
- **Phase 3 category:** **merge** into `components/admin/badge-variants.ts` co-located with the components that use them, OR **extract** to typed maps in `lib/audit/types.ts` (where `AUDIT_ACTIONS` already lives).
- **Leverage:** 3 callers.

#### S4. `lib/auth/` is a flat directory of fragmented small modules
- **Locations (LOC):**
  - `consent-config.ts` (18) - 1 caller (sign-up-form)
  - `login-reasons.ts` (11) - 2 callers (login-form, login-toggle)
  - `logout.ts` (11) - 3 callers (logout-button, logout/page, test)
  - `redirect-by-role.ts` (28) - 1 caller (login-form)
  - `redirect.ts` (29) - 7 callers (oauth-buttons, sign-up-form, login-form, callback, confirm, plus tests)
  - `use-auth-form.ts` (72) - 6 callers (every auth form)
  - `guards.ts` (101) + `action-guards.ts` (78) - already deep, leave-alone
  - `server-actions.ts` (78) - already deep, leave-alone
- **Problem (vocab):** The directory acts like a flat namespace. Each file is a module with its own interface, but the modules are not orthogonal: `redirect-by-role` calls `ADMIN_ROUTES`; `redirect.ts` reads `appConfig`; `consent-config.ts` reads `env`. Callers must learn which file holds which export. The deletion test for several is borderline (`logout.ts` is a `try/catch` around `signOut` - pure indirection; `login-reasons.ts` is a constants pair). Together they form 9 import lines for what could be 2 deep modules: "auth-flow guards" (server-side) and "auth-form shared" (client-side).
- **Impact:** New auth flows in forks scatter across this directory; future maintainers grep for "logout" in 3 places. Increases cognitive load without locality benefit.
- **Phase 3 category:** **merge** the small client-side files (`logout`, `login-reasons`, `redirect-by-role`, `redirect`, `consent-config`) into a single `lib/auth/client-flow.ts` (or barrel under `lib/auth/index.ts`). **Leave-alone:** `guards.ts`, `action-guards.ts`, `server-actions.ts`, `use-auth-form.ts` (all deep enough on their own).
- **Leverage:** ~14 unique callers across the 5 small files.

#### S5. `getCursorVirtualPageCount` and `canActivateCursorPageIndex` are shallow companions
- **Location:** `apps/web/lib/data-table/pagination-pages.ts` (66 LOC, 3 functions).
- **Problem (vocab):** `getOffsetPaginationItems` is genuinely deep (the `1 ... 4 5 6 ... 20` algorithm has real complexity, 30 LOC). The other two are a 1-line `pageIndex + 1 + (hasMore ? 1 : 0)` and a 5-line conjunction. They are pure-function adapters at the edge of the table component, but the seam adds no leverage; calling sites already have these values inline.
- **Impact:** Minor. Adds two interfaces to learn for what is one deep function (offset pagination items) and a couple of inline expressions.
- **Phase 3 category:** **delete** the two cursor helpers (inline at callsite); keep `getOffsetPaginationItems`.
- **Leverage:** 1-2 callers each.

#### S6. `validation/string-validation.ts` is a 2-helper file
- **Location:** `apps/web/lib/validation/string-validation.ts` (24 LOC, `trimmedString` + `nonWhitespaceString`).
- **Problem (vocab):** Two thin Zod wrappers in their own module. Standard validation primitives like this belong in `packages/validators` per `platform-package-rules.md` so mobile schemas can reuse them.
- **Impact:** Mobile forms cannot import these without web-only path resolution. Leakage of cross-platform code into the web app.
- **Phase 3 category:** **extract** to `packages/validators/src/string.ts`.
- **Leverage:** Currently web only; would unlock mobile parity.

#### S7. Mobile storage is a parallel implementation of web storage
- **Locations:** `apps/mobile/src/lib/storage/avatar.native.ts` (referenced from `account.tsx:28`) vs `apps/web/lib/storage/avatars.ts` (73 LOC) + `apps/web/lib/storage/avatars-server.ts` (17 LOC) + `apps/web/lib/storage/file-actions.ts` (231 LOC) + `apps/web/lib/storage/constants.ts` (65 LOC).
- **Problem (vocab):** The avatar/file upload pipeline is implemented twice: once for web (browser File API + image-compression npm) and once for native (Expo ImagePicker + native upload). The shared concept is "validate, compress, upload, link to entity". Today the only shared module is `constants.ts` (web-only path). The native side reaches into `EXPO_PUBLIC_SUPABASE_URL` directly to construct a public URL (`account.tsx:40`), bypassing any abstraction.
- **Impact:** Two paths drift; a future change to MIME allowlist or path scheme must be applied twice. The avatar bucket structure (`{userId}/avatar.webp`) is duplicated as a string literal across both files, which is an SSoT violation.
- **Phase 3 category:** **extract** path scheme + MIME constants to `@blueprint/config/storage` or `packages/db/src/storage.ts`. Leave the platform-specific upload runtimes platform-specific (real seam, two real adapters).
- **Leverage:** Cross-platform: 2 platforms, 4-5 callers per platform.

### Nice-to-have

#### N1. `lib/admin/server-actions.ts` is one fire-and-forget audit helper
- **Location:** `apps/web/lib/admin/server-actions.ts` (41 LOC, single export `logAdminAction`).
- **Problem:** The file lives in `lib/admin/` but the only function inside is a logging helper. Named "server-actions" (plural) but holds one. **Deletion test:** if removed, callers (`use-admin-users.ts`) would call `logAudit(...)` directly via a server-side wrapper. Borderline: keep, but it should live in `lib/logging/admin.ts` next to its peers.
- **Phase 3 category:** **merge** into `lib/logging/` or **leave-alone** if explicit "server-action audit" surface is wanted.
- **Leverage:** 1 caller (use-admin-users).

#### N2. `audit/types.ts` is constants only, not types
- **Location:** `apps/web/lib/audit/types.ts` (29 LOC, exports `AUDIT_ACTIONS`, `ENTITY_TYPES` and 2 derived types).
- **Problem:** Naming. The file is called `types.ts` but is mostly constants. Convention drift: `lib/storage/constants.ts` and `lib/audit/types.ts` carry similar payloads under different names. Minor.
- **Phase 3 category:** **leave-alone** or rename to `audit/constants.ts`.

#### N3. `marketing/site-config.ts` mixes nav, footer, social, copyright, support channels
- **Location:** `apps/web/lib/marketing/site-config.ts` (115 LOC).
- **Problem (vocab):** Single deep module covers 6 distinct concerns (logo, primary nav, footer sections, public-prefix allowlist, social links, copyright). The interface is rich, but the implementation mixes data the proxy edge-runtime reads (`MARKETING_PUBLIC_PREFIXES`) with data only the footer reads (`MARKETING_LEGAL_LINKS`). The file already warns "keep this file free of cookie/server imports" because of the proxy dependency. That warning is the smell: the file has two audiences.
- **Impact:** A typo in a footer link cannot break the proxy, but the coupling means any edit must consider both.
- **Phase 3 category:** **extract** `MARKETING_PUBLIC_PREFIXES` + `MARKETING_ROUTES` to `lib/marketing/routes.ts` (proxy-safe), keep the rest in `site-config.ts` (UI-only).

#### N4. `lib/notifications/index.ts` is one fire-and-forget RPC wrapper
- **Location:** `apps/web/lib/notifications/index.ts` (59 LOC, single export `createNotification`).
- **Problem:** The "module" is one function around `supabase.rpc('create_notification', ...)`. It adds: service-client construction + try/catch + `logError` namespacing. **Deletion test:** moderate. The error namespacing is real, but it is the same pattern as `withAction`'s catch block. Could be expressed as a generic `safeServiceRpc(name, args)` deep helper used across all `lib/{domain}/` fire-and-forget wrappers.
- **Phase 3 category:** **deepen** by introducing `lib/logging/safe-service-rpc.ts` (or similar) and **merge** the per-domain wrappers (`createNotification`, parts of `logging/index.ts`) into it.
- **Leverage:** 1 direct caller (so far), but the pattern recurs.

#### N5. `lib/observability/` posthog wrappers are very thin
- **Location:** `apps/web/lib/observability/posthog-client.ts` (7 LOC, `getPostHogClient()` returns the imported singleton). Similarly `posthog-server.ts` (21 LOC) wraps `new PostHog(...)`.
- **Problem (vocab):** `posthog-client.ts` is 1 line of real code. Its only function is to add a layer of indirection between `index.ts` and `posthog-js`. The dynamic-import pattern in `index.ts` already gates the SDK; the singleton wrapper is redundant.
- **Phase 3 category:** **delete** `posthog-client.ts`, inline `import posthog from 'posthog-js'` in `index.ts`. **Leave-alone** `posthog-server.ts` (it adds singleton + `flushAt: 1` config).
- **Leverage:** 1 caller (index.ts).

#### N6. `lib/data-table/column-meta.ts` is one 9-line function
- **Location:** `apps/web/lib/data-table/column-meta.ts` (10 LOC).
- **Problem:** Single tiny function `columnMetaResponsiveHideClass`. Lives alone in `lib/data-table/`. Better collocated with `components/data-table/data-table.tsx` which is its only caller chain.
- **Phase 3 category:** **merge** into `components/data-table/`.

### Pre-existing (informational, not blocking)

#### P1. `packages/ui` intentional stub (ADR-0060)
- **Location:** `packages/ui/src/index.ts` (loud-fail throw).
- **Status:** Documented decision. Stub communicates the token-sharing strategy. Leave-alone.

#### P2. `apps/web/lib/supabase/edge.ts` flagged in CHANGELOG
- See C2 above; flagged as `"use server"` proxy. ADR/standard already covers the anti-pattern. Treated here as Critical because Phase 3 is the right moment to act on it; the rule has surfaced the issue but no action has been taken.

#### P3. `apps/web/lib/onboarding/run-completion.ts` is good shallow indirection
- **Location:** `apps/web/lib/onboarding/run-completion.ts` (38 LOC).
- **Comment:** Pure orchestration function with explicit dependency injection. Looks shallow but the seam is intentional and testable (interface IS the test surface). **Leave-alone.**

## 3. Top Shallow Module Candidates Ranked by Leverage

Ranked for Phase 3 input. Leverage = number of distinct call sites that benefit from deepening.

| Rank | Candidate | LOC | Callers | Phase 3 category | Why it tops the list |
|------|-----------|-----|---------|------------------|----------------------|
| 1 | Realtime hook family (S1) | 6 files * 30-50 LOC | ~30 | **merge** | Six near-clones; one bug-fix gap already exists. Highest mechanical leverage. |
| 2 | Web Supabase client SSoT collision (C1) | 9 + 23 LOC | ~35 | **delete** one side | Real divergence risk. Cheapest critical to close. |
| 3 | `apps/web/lib/hooks/` vs `packages/hooks/` family (S2) | ~300 LOC across 4 hooks | 8+ direct, every fork | **extract** pure-RPC parts | Unblocks mobile parity for admin features; fork ergonomics multiplier. |
| 4 | `lib/auth/` flat fragmentation (S4) | 9 files * 11-101 LOC | ~14 | **merge** small files | High footprint (every auth form touches it). |
| 5 | Mobile vs web storage parallel impl (S7) | 73 + 17 + 231 + ? LOC | 8+ | **extract** shared constants | Cross-platform SSoT; future RevenueCat/file-attach features will copy the seam again. |
| 6 | `lib/admin/utils.ts` (S3) | 25 LOC | 3 | **merge** | Mislabeled inbox; cheap to absorb. |
| 7 | Edge Function proxy SA (C2) | 94 LOC | 0 | **delete** | Zero callers; zero risk of removal. |
| 8 | `posthog-client.ts` indirection (N5) | 7 LOC | 1 | **delete** | Trivial cleanup. |
| 9 | `marketing/site-config.ts` two-audience module (N3) | 115 LOC | 4 | **extract** proxy-safe subset | Keeps the `pure-imports` warning enforceable. |
| 10 | Pagination cursor helpers (S5) | 28 LOC of 66 | 1-2 | **delete** | Two trivial helpers next to one real algorithm. |

## 4. Module Map: Deep / Shallow / Uncertain

### Deep modules (preserve in Phase 3)

| Module | Why deep |
|--------|----------|
| `lib/actions/with-action.ts` | One interface, encapsulates auth + revalidate + error mapping + sanitization across 7 server actions. Real locality. |
| `lib/auth/guards.ts` | `requireAuth` (JWT-only), `requireActiveUser` (cached, deactivation), `requireRole` (role gate). Three functions, but the interface composition is the deep part. |
| `lib/auth/action-guards.ts` | Symmetric counterpart for server-action context. Returns `ActionError | Context`. |
| `lib/auth/server-actions.ts` | `logAuthEvent` + `recordConsent` with header-based IP/UA capture. |
| `lib/supabase/proxy.ts` | Session refresh + public-route allowlist, edge-runtime safe. |
| `packages/db/src/client.native.ts` | SecureStore adapter + singleton + env validation. |
| `packages/db/src/errors.ts` | `toAppError`, `toAuthError`, `handleAuthError`. Maps PostgREST/Auth codes to user-friendly strings. |
| `packages/hooks/src/use-notifications.ts` | Real query+mutation+optimistic+realtime+pagination logic. Complexity is intrinsic, not artificial. |
| `apps/web/lib/storage/file-actions.ts` | createUploadUrl + confirmFileUpload + deleteFile with idempotency. |
| `supabase/functions/send-push/index.ts` | Real Edge Function depth: bulk insert + token fetch + Expo batching + stale-token cleanup + audit log. |
| `lib/observability/index.ts` | Centralized observability with dynamic-import gating. |

### Shallow modules (Phase 3 candidates) -- see Section 3

### Uncertain (need a deletion test)

| Module | Why uncertain |
|--------|----------------|
| `lib/onboarding/run-completion.ts` | 38 LOC, pure DI orchestrator. Shallow on its face, but the interface design is intentional for testability. Leave-alone unless callers prove otherwise. |
| `lib/marketing/site-config.ts` | One audience would call it deep; with two it splits. See N3. |
| `lib/audit/types.ts` | Constants + types. Stable, low leverage. |
| `lib/data-table/pagination-pages.ts` | One deep + two shallow. See S5. |

## 5. Cross-Package Coupling Concerns

| Concern | Evidence | Risk |
|---------|----------|------|
| Web app uses 2 SSoT for Supabase browser client | apps/web split between `lib/supabase/client.ts` (16 files) and `@blueprint/db` (19 files) | Critical (C1) |
| Web-only hooks shadow `@blueprint/hooks` | `apps/web/lib/hooks/use-admin-users.ts` and `use-app-settings.ts` mix pure-RPC + Server-Action mutations | Mobile-parity blocker (S2) |
| Mobile reaches into `EXPO_PUBLIC_SUPABASE_URL` directly | `apps/mobile/src/app/(app)/account.tsx:40` constructs avatar URL via env var | Bypasses any future bucket abstraction |
| Storage path scheme duplicated across web + mobile | `{userId}/avatar.webp` literal in both `lib/storage/avatars.ts` and mobile equivalent | SSoT drift (S7) |
| Validation helpers stuck on web | `apps/web/lib/validation/string-validation.ts` not in `packages/validators` | Mobile schemas cannot reuse (S6) |
| `@blueprint/hooks` re-exports `adminKeys`, `CACHE_TIERS` consumed by `apps/web/lib/hooks` | `apps/web/lib/hooks/use-admin-users.ts:7-8` | Not a problem yet, but signals the carve is artificial |
| `packages/db` exports both `createClient` (universal via platform resolution) AND apps/web has `lib/supabase/{server,proxy,service,anon,edge}.ts` | Platform resolution covers browser+native; server variants are app-only by necessity | Acceptable: server clients are Next.js-coupled by design |
| `lib/marketing/site-config.ts` is read by `lib/supabase/proxy.ts` (edge runtime) | Sets a hidden import-purity invariant | Latent: a future contributor could break the proxy with an innocent edit (N3) |

## 6. Phase 3 Suggested Sequencing (input only, not a plan)

A non-binding ordering for the deepening work, based on leverage * risk * effort:

1. **Quick wins (low risk, high signal):** Delete `posthog-client.ts` indirection (N5). Delete `lib/supabase/edge.ts` if no caller materializes (C2). Inline pagination cursor helpers (S5). Inline `column-meta.ts` (N6).
2. **High-leverage merges:** Realtime hook family -> `useRealtimeChannel` (S1). `lib/auth/` small-file merge (S4). `lib/admin/utils.ts` collocation (S3).
3. **SSoT consolidation:** Pick one web Supabase browser client (C1). Extract storage constants + path scheme to a shared location (S7). Extract validation helpers to `packages/validators` (S6).
4. **Cross-package re-carve:** Move pure-RPC parts of `apps/web/lib/hooks/` into `@blueprint/hooks` (S2). This unblocks mobile admin parity for forks.
5. **Two-audience extraction:** Split `marketing/site-config.ts` into proxy-safe routes module + UI-only config (N3).

## 7. ADR Recommendations

- **New ADR (proposed):** "Hook ownership: pure-RPC hooks live in `@blueprint/hooks`; web-only Server-Action-coupled hooks live in `apps/web/lib/hooks`. Realtime invalidation is ONE deep hook." This formalizes the carve violated by S1+S2.
- **Update ADR-0059** (`monorepo-structure-lock-contract`): add rule "exactly one Supabase browser client export across the workspace; web app re-exports from `@blueprint/db` rather than maintaining a parallel `lib/supabase/client.ts`." Closes C1 future-proof.

## 8. What Is Done Well (to preserve)

- `withAction()` is a textbook deep module: hides auth + error mapping + revalidation behind a single callsite.
- `requireRole()` composition (`requireAuth -> requireActiveUser -> requireRole`) is a clean dependency chain with each layer adding one verifiable invariant.
- ADR-0060 (`packages/ui` loud-fail stub) and ADR-0062 (`backend-layer-selection`) show evidence of architectural thinking; both are referenced in code comments and rules.
- The five Supabase client variants (browser, server, proxy, service, anon, mobile) are each justified by a real seam (cookies vs cookieless cached vs service-role bypass vs SecureStore). This is depth, not duplication.
- Edge Function `send-push` is a model of vertical-slice depth: one callsite, multi-step orchestration, audit log + reconciliation. Exemplar for future Edge Functions.

---

**Verdict:** Baseline established. ~10 shallow module candidates with concrete leverage estimates. Top 3 candidates (realtime family, web Supabase client SSoT, hook-package leakage) are concentrated and high-impact -- ideal first targets for Phase 3. Median module quality is acceptable; the goal of Phase 3 is to lift the median, not flatten the deep modules already in place.
