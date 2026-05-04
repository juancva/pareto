# Mobile Baseline (Phase 1A)

**Date:** 2026-05-03
**Scope:** `apps/mobile/**`, `packages/db/src/client.native.ts`, `packages/hooks/src/**`, `packages/config/tailwind/tokens.ts`
**Reviewer:** mobile-reviewer (read-only)
**Status:** Architecture overhaul Phase 1A baseline. No fixes applied.
**Stack:** Expo SDK 55 + Expo Router (typed routes) + React Native 0.83.4 + React 19.2 + NativeWind 4.1 + react-native-reusables (Slot/avatar/progress/separator) + TanStack Query 5 + Supabase JS 2.49 + Lucide RN.

---

## Executive Summary

Mobile foundation is **strong on auth correctness, security, and structural patterns**, but ships with **gaps that block fork-readiness and dark-mode parity with web**. The 3-part auth pattern (`getSession` + `onAuthStateChange` + `AppState`) is correctly implemented (`auth-context.tsx`). PKCE OAuth is wired correctly (does not generate verifier client-side). expo-secure-store is the canonical token storage. Push notifications include device-id rotation on user change, retry caps with cooldown, and an open-redirect-safe deep-link allowlist. React Query bridges (`focusManager` ↔ `AppState`, `onlineManager` ↔ `NetInfo`) are idempotent and cold-start-safe.

**Critical findings (3):** dark mode is non-functional in NativeWind despite `darkMode: "class"` (no class propagation, only `useColorScheme()` for tab tint); `app.json` `expo.owner` is the placeholder `"blueprint-owner"` and `_fork_checklist.tabBarIcon` note is stale (icons already shipped); offline cache persistence (MMKV / AsyncStorage + `persistQueryClient`) is not wired despite `mobile-offline-sync` standard requiring it for forks shipping in real network conditions.

**P0 auth correctness verdict: PASS.** All 7 items in `mobile-auth-pattern` rule are honored. No `@supabase/ssr`, no `next/headers`, no `'use server'`, no `localStorage`, no session polling. PKCE flow is correct.

**Top 3 findings:**
1. **[critical]** `tailwind.config.ts` only loads `tokens.light` colors; `dark:` variants render the same as light → `darkMode: "class"` is dead code on mobile (`apps/mobile/tailwind.config.ts:14-77`).
2. **[critical]** No offline cache (`persistQueryClient` not configured); breaks `frontend/mobile-offline-sync` standard. Users on poor networks see empty states after backgrounding instead of cached data.
3. **[should-fix]** Universal hooks in `packages/hooks/src/*.ts` carry `"use client"` directive (`use-profile`, `use-notifications`, etc.) → harmless on mobile but signals web-bias; the hook for `useUpdateProfile` casts `supabase as any` (`use-profile.ts:101`), bypassing the typed `Database` generic.

**Fork-readiness verdict: NOT READY.** `app.json.expo.owner = "blueprint-owner"`, `bundleIdentifier`/`package` use the literal `com.blueprint.mobile` placeholder, EAS `projectId` is missing, and `_fork_checklist` mentions "Install lucide-react-native" though it is already a dep. See Fork Checklist section.

---

## Findings

### Severity legend

- **Critical:** Blocks fork or breaks documented behavior (dark mode, offline cache, fork placeholder pollution).
- **Should-fix:** Standard violations or correctness debt that will compound.
- **Nit:** Minor polish, never blocks merge.

### Critical (3)

| # | File:line | Category | Standard | Finding | Fix |
|---|-----------|----------|----------|---------|-----|
| C1 | `apps/mobile/tailwind.config.ts:14-77` | NativeWind | `frontend/nativewind-conventions`, `frontend/design-tokens-sync` | Only `tokens.light.*` is fed into the config. `darkMode: "class"` is set but nothing toggles a `dark` class on the root and no `vars()` / `cssInterop` propagation exists. Result: every `dark:` className in the codebase silently no-ops. The `(app)/_layout.tsx` *does* read `useColorScheme()` for `tabBarActiveTintColor`, but the rest of the UI (cards, buttons, inputs) renders identical in light/dark. | Either (a) wire NativeWind's `vars()` API: provide `tokens.light` + `tokens.dark` as `vars()` styles on the root view driven by `useColorScheme()`; or (b) declare `darkMode: "media"` and use Tailwind's CSS-variable strategy with `tokens.dark` in `:root .dark { ... }` plus `useColorScheme` propagation. Reference: `agent-os/standards/frontend/design-tokens-sync.md`. |
| C2 | `apps/mobile/src/lib/query-client.ts` (entire file) | Performance / UX | `frontend/mobile-offline-sync`, `react-query/mobile-query-client` | `setupQueryClientBridges()` correctly wires `focusManager` + `onlineManager` (NetInfo). However, `persistQueryClient` is NOT configured, and no `react-native-mmkv` or AsyncStorage adapter is installed. The standard mandates persistence so backgrounded users see cached data on resume; without it, every cold-start hits the network. | Add `@tanstack/react-query-persist-client` + `react-native-mmkv` (or `@react-native-async-storage/async-storage` for Expo Go compatibility), wrap `QueryClientProvider` with `PersistQueryClientProvider`, persist `STABLE`/`STATIC` tier queries only, exclude `auth.*` keys. Standard reference: `mobile-offline-sync` (NetInfo + MMKV + persistQueryClient). |
| C3 | `apps/mobile/app.json:11,13,29` | Fork-readiness / Security | `frontend/fork-checklist-mobile` | `expo.owner: "blueprint-owner"` is a literal placeholder that EAS will reject on first build. `bundleIdentifier` / `package` use generic `com.blueprint.mobile` (publishing under this identifier collides with the template). No `extra.eas.projectId` → `Notifications.getExpoPushTokenAsync({ projectId })` resolves to `undefined`, which silently fails on Expo SDK 53+ (push tokens require an EAS project). The `_fork_checklist` field is informational but stale: `lucide-react-native` *is* already in `package.json` and `tabBarIcon` *is* already wired in `(app)/_layout.tsx`. | (a) Add a fork command (`scripts/fork-mobile.sh`) that prompts for owner/slug/scheme/identifier and rewrites `app.json`. (b) Document the EAS project-init step in `_fork_checklist`. (c) Drop the obsolete `lucide-react-native` install instruction. Cross-ref `frontend/fork-checklist-mobile` standard. |

### Should-fix (8)

| # | File:line | Category | Standard | Finding | Fix |
|---|-----------|----------|----------|---------|-----|
| S1 | `packages/hooks/src/use-profile.ts:1`, `use-notifications.ts:1`, +7 others | Cross-platform | `global/cross-platform-development`, `frontend/universal-component-pattern` | All hooks declare `"use client"` at the top of the file. RSC-only directive. Harmless on mobile (Metro ignores it), but it leaks Next.js-bias into the SSoT package, contradicting the package's universal contract. | Drop the `"use client"` directives. The hooks are universal by virtue of using only `@blueprint/db` (platform-resolved) and TanStack Query. The two web consumers must mark their parent screen file as `"use client"` already. |
| S2 | `packages/hooks/src/use-profile.ts:101` | Type safety | `global/code-quality` | `await (supabase as any).rpc("update_my_profile", ...)` casts the typed Supabase client to `any`. Defeats the `Database` generic for the most-mutated table in the app. | Generate the RPC types via `pnpm supabase:gen:types` and remove the cast. If the RPC is missing from the typed surface, the cast hides a real defect (RPC not in `database.types.ts`). |
| S3 | `apps/mobile/src/app/(app)/notifications.tsx:231-242` | Performance | `frontend/react-native-patterns` (list-performance-virtualize) | `FlatList` lacks `getItemLayout` and `estimatedItemSize`. Notification rows render with variable height (1-3 lines body), so layout thrash on first render is acceptable, but `initialNumToRender={15}` + `removeClippedSubviews` is a Pareto floor. For the SSoT template, prefer `FlashList` (Shopify) with `estimatedItemSize` so forks scale to long feeds without re-architecting. | Add `@shopify/flash-list` to template deps and swap `FlatList` → `FlashList` with `estimatedItemSize={84}`. Same applies to `admin/users.tsx`. Standard: `react-native-best-practices` js-lists-flatlist-flashlist. |
| S4 | `apps/mobile/src/app/(app)/account.tsx:225` | Performance | `frontend/react-native-patterns` (ui-expo-image) | `<Image>` uses `cachePolicy="none"` to bypass CDN cache after avatar update. Combined with the `key={avatarVersion}` remount, this hits the network on every screen mount even if the URL is unchanged. The intent is legit (force re-fetch after upsert) but the cache policy is set on every render, not only after a save. | Set `cachePolicy="memory-disk"` (default) and only bump `key` on save success. Cache invalidation is already handled by the version bump; double-disabling cache is wasteful. |
| S5 | `apps/mobile/src/lib/observability/index.ts:1-40` | Observability | `frontend/mobile-observability`, `integrations/observability-environment` | The observability shim is a `console.error`/`console.info` placeholder. The file comment promises Phase 6 swaps to `posthog-react-native` + Sentry. Until that lands, all production errors silently drop and PostHog dashboards have no mobile data. The doc rule mandates `EXPO_PUBLIC_POSTHOG_KEY` registration (zero references in the mobile bundle). | Phase 1A scope: keep the shim, but document the gap loudly in `app-snapshot.md` App Health and add a `// TODO(observability)` in `observability/index.ts` with a Linear ticket reference. Phase next-up: install `posthog-react-native` + `@sentry/react-native`, register `environment` tag (`EXPO_PUBLIC_OBSERVABILITY_ENV`), wire `reportError`/`trackEvent` through both. |
| S6 | `apps/mobile/src/components/ui/progress.tsx:50` | NativeWind | `frontend/nativewind-conventions` (no inline styles) | `<View style={{ transform: ... }}>` is the only inline `style={{ }}` in the codebase. Acceptable per the rule's exception for dynamic computed values, but missing the `{/* ds-exception: dynamic value */}` comment that Check 3 of `design-system-enforcement` mandates. | Add the `{/* ds-exception: dynamic transform from progress value */}` comment. |
| S7 | `apps/mobile/src/app/(app)/_layout.tsx:36-46` | Code quality | `global/code-quality` | `safeRequire` swallows ALL resolution errors silently (`catch {}`). If `expo-notifications` is partially installed (e.g., a fork bumps Expo SDK and forgets to re-`pnpm install`), the bell icon will permanently show no-op behavior with zero observability signal. | Log a structured warning via `reportError(new Error('expo-notifications not resolved'), { scope: 'safeRequire' })` inside the catch, gated behind `__DEV__`. Production users still get the silent fallback; devs see the breakage immediately. |
| S8 | `apps/mobile/src/app/(app)/index.tsx:90` | Type safety | `frontend/expo-router-patterns` (typed routes) | `router.push("/(app)/account")` uses a string path. Typed routes are enabled (`app.json.experiments.typedRoutes: true`), but the calls are not using `Href<...>` literals. Non-blocking because the strings happen to match real routes today. Forks renaming routes will not get a compiler error. | Change to `router.push({ pathname: "/(app)/account" })` or rely on Expo Router 5's typed `Href` literal so a route rename triggers `tsc --noEmit` failure. Same in `notifications.tsx:130`, `account.tsx:308,317`. |

### Nit (4)

| # | File:line | Finding |
|---|-----------|---------|
| N1 | `apps/mobile/src/app/(auth)/login.tsx:24` | Module-scope `const supabase = createClient()` is repeated in 4 files (login, sign-up, forgot-password, update-password, oauth.ts). Per `packages/db/client.native.ts`, the client is already a singleton. The repetition is harmless but wastes 4 lines per file; could be a single barrel re-export. |
| N2 | `apps/mobile/src/app/(app)/account.tsx:108-110,118-122` | Manual `.trim()` on every save. Could move to a `trimNullable()` util in `@blueprint/utils`. |
| N3 | `apps/mobile/src/app/(app)/notifications.tsx:46-49` | `relativeTime()` returns `${months}mo ago` for the 30-365 day band, then `${years}y ago` for the >1y band. The intermediate band `if (days < 365)` should compute `months = Math.floor(days/30)` once. Minor logic shadowing. |
| N4 | `apps/mobile/__mocks__/@blueprint/db.ts` | The mock auth doubles for both authenticated (signInWithPassword resolves with a session) and anonymous tests. A test that needs the unauthenticated path must `mockResolvedValueOnce({ data: { session: null }, error: null })` per call, which is brittle. Could ship two mock factories: `mockAuthenticated()` / `mockAnonymous()`. |

### Pre-existing observations (non-blocking)

- `apps/mobile/src/components/ui/button.tsx`, `input.tsx`, `text.tsx` use `Platform.select({ web: ... })` even though this is a React Native app. These are reusables-shipped templates that include web fallbacks for `expo-router` web exports. Harmless if `apps/mobile/web` is never published; flag here only because the `apps/mobile/components.json` declares `"rsc": false` while still maintaining web variants. Decide whether to drop web branches when the mobile target is iOS+Android only.

---

## 6-Category Review Checklist Results

### M1: Component quality

| Check | Status | Evidence |
|-------|--------|----------|
| FlatList over ScrollView+map for dynamic lists | PASS | `notifications.tsx`, `admin/users.tsx` use `FlatList`. Dashboard `ScrollView` is fixed-content (welcome + stats + 2 quick actions). |
| SafeAreaView on every screen | PASS | All `(app)/*` and `(auth)/*` screens wrap in `SafeAreaView` from `react-native-safe-area-context` with explicit `edges={["bottom"]}` where header is shown. |
| Pressable over TouchableOpacity | PASS | Zero TouchableOpacity in `apps/mobile/src/`. All interactive primitives use `Pressable`. |
| expo-image (not RN Image) | PASS | Single image consumer is `account.tsx` and uses `expo-image`. |
| KeyboardAvoidingView on form screens | PASS | login, sign-up, forgot-password, update-password, account all wrap in `KeyboardAvoidingView` with iOS `padding` and `keyboardShouldPersistTaps="handled"`. |
| InteractionManager for post-nav heavy work | N/A | No heavy post-navigation work. |
| Splash hide after navigation decision | PASS | `_layout.tsx:54` `SplashScreen.hideAsync()` runs after `router.replace`. |

### M2: NativeWind compliance

| Check | Status | Evidence |
|-------|--------|----------|
| className over StyleSheet.create | PASS | Zero `StyleSheet.create` usage. |
| No inline `style={{}}` | PASS (1 exception) | Only `progress.tsx:50` (dynamic transform). Missing `ds-exception` comment (S6). |
| No arbitrary Tailwind values | PASS | Spot check: only scale values (`p-4`, `gap-6`, `min-h-11`, `h-24`, `w-9`). |
| Semantic tokens only | PASS | `bg-card`, `text-muted-foreground`, `bg-primary`, `text-destructive` everywhere. No `bg-blue-500` etc. |
| `dark:` variants work | **FAIL** | `darkMode: "class"` set but tokens.dark not loaded into config (C1). All `dark:` variants are no-ops. |
| Platform prefixes (`ios:`/`android:`) | PASS | Used in `button.tsx`, `input.tsx` via `Platform.select`. |

### M3: Performance

| Check | Status | Evidence |
|-------|--------|----------|
| FlatList `keyExtractor` | PASS | All FlatLists set `keyExtractor`. |
| FlatList `getItemLayout` / `estimatedItemSize` | **MISSING** | No FlashList; FlatList lacks `getItemLayout` (S3). |
| `removeClippedSubviews` on FlatList | PASS | Both lists set it. |
| `initialNumToRender` tuned | PASS | 15 in both list screens. |
| `React.memo` on row components | PASS | `NotificationRow`, `UserRow` both memoized. |
| `useCallback` on row handlers | PASS | `handleRowPress` in `notifications.tsx`, `renderItem` in both. |
| Lazy imports for heavy screens | N/A | Tree is small enough that lazy is unnecessary. |
| No expensive ops in render | PASS | `getGreeting()` runs once per render but is O(1). |
| Subscriptions disposed | PASS | Auth, AppState, NetInfo, Notifications listeners all return cleanup. |
| Timers cleaned up | PASS | `notifications.tsx:152-159` clears `navigateTimerRef` on unmount; `update-password.tsx:80-87` clears fallback timer. |
| Persistent cache (MMKV/AsyncStorage) | **MISSING** | No `persistQueryClient` (C2). |

### M4: Auth and security

| Check | Status | Evidence |
|-------|--------|----------|
| `getSession` + `onAuthStateChange` + `AppState` (3-part) | PASS | `auth-context.tsx:35-80` honors all three. `sessionRef` correctly avoids stale closure on AppState listener. |
| expo-secure-store for tokens | PASS | `client.native.ts:15-38` adapter wraps `SecureStore.getItemAsync/setItemAsync/deleteItemAsync` with try/catch. |
| Never AsyncStorage for sensitive data | PASS | No `@react-native-async-storage/async-storage` import in any auth flow. |
| PKCE OAuth | PASS | `oauth.ts:43-52` uses `signInWithOAuth({ skipBrowserRedirect: true })`; SDK owns the verifier. Comment on lines 4-9 documents the rationale. |
| Deep-link allowlist (open redirect prevention) | PASS | `notifications/route-allowlist.ts` blocks protocol-relative, path traversal (literal + percent + double-percent encoded), control chars, backslash, query/fragment, admin routes. Strong. |
| EXPO_PUBLIC_ prefix only | PASS | Only `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` referenced. Zero `NEXT_PUBLIC_*` strings. |
| No server actions / `next/headers` | PASS | None found. |
| No hardcoded secrets | PASS | Env-only. |
| Recovery session security (PASSWORD_RECOVERY event) | PASS | `update-password.tsx:43-66` correctly relies ONLY on `PASSWORD_RECOVERY` event (not `getSession()`), preventing account takeover on shared devices. The 15-second fallback timer is cancelled when the event arrives. Strong design. |
| Sign-out invalidates other sessions | PASS | `update-password.tsx:118` calls `signOut({ scope: "others" })` after password change. |
| Push device-id rotation on user change | PASS | `register.ts:175-180` resets throttle and retry counters on user change. Cancellation flag prevents stale completions. |
| Push retry cap with cooldown | PASS | `MAX_ERROR_RETRIES=3`, `RETRY_COOLDOWN_MS=30min`. |
| Realtime cleanup | PASS | `use-realtime-profile.ts:32` calls `supabase.removeChannel(channel)` on unmount. |
| Avatar upload uses fetch+FormData (not `supabase.storage.upload`) | PASS | `avatar.native.ts:101-120` correctly uses `fetch` with FormData multipart to bypass the Hermes blob bug. Documented inline. |

### M5: Accessibility (WCAG 2.2 AA tier)

| Check | Status | Evidence |
|-------|--------|----------|
| `accessibilityLabel` on Pressable | PASS | All Pressables have labels. |
| `accessibilityRole` set | PASS | `button`, `image`, `summary`, `progressbar`, `alert`, `heading` all used appropriately. |
| Touch target ≥ 44pt | PASS (mostly) | 8 occurrences of `min-h-11`/`min-w-11` in tappable rows + bell. Quick actions on dashboard use `p-4` on a `flex-row` with `h-9 w-9` icon container; effective height is ~57pt (PASS). Account admin links use explicit `min-h-11`. |
| `accessibilityHint` for non-obvious actions | PARTIAL | Set on notification rows. Missing on quick-action cards (dashboard) and admin shortcuts (account). Nice-to-have. |
| `accessibilityLiveRegion` for status messages | PASS | `account.tsx:289` "Saved." has `accessibilityLiveRegion="polite"`. Form errors use `accessibilityRole="alert"`. |
| Form labels linked to inputs | PASS | `FormField` uses `nativeID` + context-propagated `accessibilityLabelledBy`. Wrapped inputs read the id from `useFormFieldLabelId()` so wrapping does not break linkage. Strong design. |
| Heading hierarchy | PASS | `Text variant="h1"`-`h4"` set `role="heading"` and `aria-level`. Mobile screens use the variants consistently. |
| Color contrast ≥ 4.5:1 | UNVERIFIED | Tokens are inherited from web (verified there per design-tokens-sync). Not re-measured on iOS/Android Simulator. Add a P2 task to spot-check `text-muted-foreground` over `bg-card` in dark mode (once C1 is fixed). |
| Focus management after navigation | N/A | RN does not have web focus model; `screenOptions.headerShown` and `Tabs` handle focus. |

### M6: UX states (loading / error / empty / offline)

| Screen | Loading | Error | Empty | Offline |
|--------|---------|-------|-------|---------|
| Dashboard (`(app)/index.tsx`) | ✅ ActivityIndicator | ✅ Retry button | N/A (welcome card always shows) | NetInfo wired (queries pause), but no offline UI banner |
| Account (`(app)/account.tsx`) | ✅ AI | ✅ Retry button | N/A | Offline → updateProfile mutation queues but no UX hint |
| Notifications (`(app)/notifications.tsx`) | ✅ AI | ✅ Retry button | ✅ Bell icon + "No notifications yet" + "You're all caught up!" | Same as above |
| Admin Users (`(app)/admin/users.tsx`) | ✅ AI with `accessibilityRole="progressbar"` | ✅ Retry button | ✅ "No users found." | Same |
| Login / Sign-up / Forgot / Update password | ✅ ActivityIndicator in button | ✅ FormError | N/A | No explicit offline UX |
| OAuth callback | ✅ Spinner | Routes to login on session=null | N/A | Will retry on AppState=active |
| +not-found | N/A | N/A | ✅ "This screen does not exist" + Go home link | N/A |
| Pull-to-refresh on lists | ✅ | ✅ | ✅ | N/A |
| AppState bg/fg transitions | ✅ AppState listener for token refresh + NetInfo for queries | ✅ | ✅ | ✅ |
| Deep link cold start | ✅ `(auth)/auth/callback.tsx` handles cold-start; `(app)/_layout.tsx` notification deep link uses `addNotificationResponseReceivedListener` (warm + cold) | | | |

**Gap:** No offline banner/toast. `frontend/mobile-offline-sync` SHOULD warn the user when `NetInfo.isConnected === false`. Today the screen just sits with stale data (or empty if no cache). Combined with C2 (no persistQueryClient), offline UX is the weakest M6 axis.

---

## Mobile vs Web parity gaps

| Surface | Web | Mobile | Gap |
|---------|-----|--------|-----|
| Auth (email/password, forgot, reset) | ✅ | ✅ | None |
| Auth (OAuth Apple/GitHub) | ✅ | ✅ (PKCE) | None |
| Account profile edit (name, timezone, avatar) | ✅ | ✅ | None |
| Avatar upload | ✅ (Storage SDK) | ✅ (fetch+FormData REST) | Documented; mobile can't use SDK |
| Notifications list + mark read + bell badge | ✅ | ✅ | None |
| Push notifications (Expo push token + register_push_token RPC) | ❌ (web has no native push) | ✅ | Mobile-only by design |
| Admin users list | ✅ | ✅ | None |
| Admin app settings | ✅ (full CRUD) | ❌ (info card only) | Intentional; "managed on web" copy |
| Admin audit logs | ✅ | ❌ | Not built; defer or never |
| Legal pages (terms, privacy) | ✅ | ❌ | Intentional? Mobile fork must add or link out via WebView |
| Dark mode | ✅ (next-themes + system) | ❌ functional | C1: `darkMode: "class"` declared but inert |
| Realtime (mutable data invalidation) | ✅ | ✅ for profile (auto-loaded by useProfile); other entities not loaded yet on any mobile screen | useNotifications does NOT compose `useRealtimeNotifications` (uses RQ refetchInterval implicit). Audit later. |
| Offline cache | partial (Next ISR) | ❌ | C2: persistQueryClient missing |
| Observability | PostHog enabled | console-only | S5 |
| Search / filter on lists | URL state via nuqs | N/A on mobile lists today | Lists are short; OK for now |
| Pagination | offset / cursor | offset (page=1 hardcoded in notifications) | Mobile lists do NOT paginate beyond page 1. Forks shipping >100 notifs need infinite scroll. Track as roadmap, not Phase 1A. |

---

## Fork-readiness checklist

Cross-ref `app.json.expo.extra._fork_checklist`. Items that must change before a forker can publish:

| Item | Current | Target | Source of truth |
|------|---------|--------|-----------------|
| `expo.owner` | `"blueprint-owner"` | Real EAS account / org slug | `app.json:11` |
| `expo.slug` | `"blueprint-mobile"` | Project-specific slug | `app.json:4` |
| `expo.scheme` | `"blueprint"` | Project scheme (impacts deep links: oauth callback, password recovery) | `app.json:8`; also referenced in `oauth.ts`, `forgot-password.tsx`, `update-password.tsx` |
| `ios.bundleIdentifier` | `"com.blueprint.mobile"` | Project bundle ID | `app.json:13` |
| `android.package` | `"com.blueprint.mobile"` | Project package | `app.json:29` |
| `expo.name` | `"Blueprint"` | Project display name | `app.json:3` |
| Brand color `#208AEF` | `splash`, `adaptiveIcon.backgroundColor` | Project brand | `app.json:25,42` |
| `extra.eas.projectId` | **missing** | EAS-provided UUID after `eas init` | Not set; required by `register.ts:104-106` for push tokens |
| `MAESTRO_APP_ID` default | `com.blueprint.mobile` | Project bundle | `e2e/config.yaml`, `e2e/login.yaml` |
| `_fork_checklist` text | Mentions "Install lucide-react-native" + "add tabBarIcon" | These are already done; rewrite | `app.json:54` |
| Splash assets / app icon | `assets/images/icon.png`, `splash-icon.png`, adaptive variants | Project brand assets | `assets/images/` |
| Resend / push templates env | N/A on mobile (server-side) | Verify backend channel matches `default` Android channel | `register.ts:71-77` |
| Deep-link safe routes | hardcoded `/(app)`, `/(app)/account`, `/(app)/notifications` | If fork adds new routes, update `SAFE_ROUTES` | `route-allowlist.ts:9-13` |
| Toggle Dev Client vs Expo Go | Defaults to either; native modules (push, secure-store advanced, RevenueCat in future) require Dev Client | Document in `agent-os/standards/frontend/expo-dev-client-vs-go.md` | `eas.json` development profile is correctly set |

**Fork tooling gap:** `scripts/create-project.sh` (referenced by Blueprint CLAUDE.md) does NOT yet rewrite mobile placeholders. Blocking for `main`-branch fork-from-Blueprint workflow.

---

## Monorepo integration health

### Metro config

`apps/mobile/metro.config.js` is correct: `unstable_enablePackageExports = true` (required for `@blueprint/db` `.web.ts`/`.native.ts` resolution), `watchFolders` set to monorepo root, `nodeModulesPaths` includes both `apps/mobile/node_modules` and the root (pnpm hoisting). `withNativeWind({ input: "./src/global.css" })` wraps the config. **PASS.**

### Babel

`babel.config.js` declares `babel-preset-expo` with `jsxImportSource: "nativewind"` plus `nativewind/babel`. **PASS.**

### TypeScript path alias `@/*`

`tsconfig.json` (not re-read here) maps `@/*` → `src/*`. Jest mirrors via `moduleNameMapper` (`jest.config.js:6-9`). **PASS.**

### Platform-resolved files

| Pair | Files | Status |
|------|-------|--------|
| `@blueprint/db` | `client.web.ts` + `client.native.ts` + `client.ts` (shared types) | ✅ via `package.json` `exports` field |
| `@blueprint/utils` | own `vitest` runner per docs | not audited in this pass; OK for Phase 1A |

### Universal hooks (`@blueprint/hooks`)

- All hooks consume `@blueprint/db` (platform-resolved) and TanStack Query. No web globals (`window`, `document`, `localStorage`). **PASS.**
- `"use client"` directives at file top are noise on mobile but harmless (S1).
- No direct `react-native` import → portable.
- No `next/*` import → portable.

### Forbidden imports check (per `monorepo-import-guard` rule)

`grep -rn "next/\|posthog-js\|react-dom" packages/{hooks,db,utils,validators,types}/src` returns **zero hits**. **PASS.**

### Universal hooks consumed by mobile

- `useProfile`, `useUpdateProfile` (account screen)
- `useAdminUsers` (admin users)
- `useNotifications`, `useMarkRead`, `useMarkAllRead`, `useUnreadCount` (notifications + bell)

All are universal; web and mobile share the SSoT. **Strong.**

### packages/ui

`packages/ui` is intentionally a loud-fail stub (ADR-0060). Mobile does not import it; mobile reusables live at `apps/mobile/src/components/ui/*`. **PASS.**

---

## Enforcement of project rules

| Rule | Verified | Notes |
|------|----------|-------|
| `mobile-auth-pattern.md` | ✅ all 7 items honored | See M4 |
| `expo-env-prefix.md` | ✅ EXPO_PUBLIC_ only | See M4 |
| `expo-dev-client-default.md` | ✅ EAS dev client profile present (`eas.json:6-13`); native modules (expo-secure-store, expo-notifications, expo-image-picker) require dev client; Expo Go fallback is supported via `safeRequire` for `expo-notifications` | |
| `platform-file-pair.md` | ✅ `client.web.ts`/`client.native.ts` pair complete | |
| `monorepo-import-guard.md` | ✅ no forbidden imports in packages/ | |

---

## Recommended next steps (ordered by ROI)

1. **C1 (dark mode):** wire `tokens.dark` into NativeWind via `vars()` + `useColorScheme` propagation. Without this, every fork ships with dead `dark:` variants. ~2h.
2. **C3 (fork tooling):** ship `scripts/create-project.sh` extension that rewrites mobile placeholders + prompts for EAS init. Unblocks main-branch fork. ~3h.
3. **C2 (offline cache):** add `persistQueryClient` with MMKV adapter (or AsyncStorage for Expo Go compat). Document tier-based persistence in `mobile-offline-sync` standard. ~3h.
4. **S1 (drop "use client"):** sweep `packages/hooks/src/*.ts`. ~15min.
5. **S5 (observability):** install `posthog-react-native` + `@sentry/react-native`, wire env-tagged events. ~2h.
6. **S3 (FlashList):** swap FlatList → FlashList in 2 screens. ~1h.
7. **S2 (drop `as any` cast):** regenerate Supabase types, update `use-profile.ts:101`. ~30min.

Total Phase 1B: ~12h.

---

## Sign-off

Mobile baseline is **APPROVED with critical-blocking findings**. Auth, security, and core mobile patterns (3-part auth, PKCE, expo-secure-store, push device-id rotation, deep-link allowlist, KAV+ScrollView discipline, FlatList row memoization, RQ bridges) meet Staff-grade Pareto. Dark mode and offline cache are documented gaps. Fork-readiness is blocked on `app.json` placeholders and missing EAS project init tooling.

**Re-baseline trigger:** after C1 + C2 + C3 land, OR after any Expo SDK upgrade.
