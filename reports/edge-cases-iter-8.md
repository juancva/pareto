# Edge Cases Review (iter-8)

Reviewer: edge-cases-reviewer (opus)
Date: 2026-05-18
Branch: dev (ca8ff54)
Baseline: main
Scope: 108 security-sensitive files in dev vs main (auth, storage refactor, edge functions, RLS migrations, mobile auth, packages/db error mapper, packages/hooks)

## Verdict

**Approve with Suggestions.**

The hardening pass (iter-5 through iter-7) is genuinely solid. Almost every realistic race condition, cleanup ordering, and null path has a defensive guard with a citing comment. I found 1 should-fix, 3 nits, and 1 pre-existing nit. No critical issues; nothing blocks the dev to main merge from an edge-case standpoint.

Counts: critical=0, should-fix=1, nit=3, pre-existing=1.

## Findings

### Should Fix

#### EC-1 (should-fix) apps/web/components/realtime/app-settings-listener.tsx:29 - subscribes WITHOUT `private: true`, so broadcasts never arrive

Edge case: The server-side trigger (`broadcast_app_settings_change` in migration `20260515225949_realtime_admin_topics_acl.sql`) was switched to emit with `private=true`, gated by the "Admin realtime topics" SELECT policy on `realtime.messages`. Every other consumer that talks to the same `app-settings-updates` topic was updated to subscribe with `{ config: { private: true } }` (see `packages/hooks/src/use-realtime-channel.ts:70` and `use-app-settings.ts`, `use-notification-flags.ts`). This listener was created on May 9 (commit `d90404f`) and never updated when the hardening landed on May 15.

What happens: the `.channel("app-settings-updates")` call opens a public subscription. The server emits private broadcasts. Result: `router.refresh()` is never called for any user (admin or not). The comment on the file claims "every server-rendered consumer picks up the new value live" but that is not true at runtime. Server-rendered surfaces (sidebar, marketing navbar/footer, legal navbar/footer, root `<title>`) only pick up app-name changes on full navigation. Worse: the dev-only silent-failure warning lives in `use-realtime-channel.ts` (lines 79-89), not here, so the regression never surfaces in dev logs either.

Reproduction sketch: Open two browser tabs as admin. In tab A, edit `app_name` via the Notifications/General tab and Save. Tab B's sidebar, navbar, and tab title do NOT refresh until manual reload. (Same behavior even for the editing admin in tab A: the in-tab `router.refresh()` is triggered by the tab's own save flow, not by this listener.)

Likelihood: weekly (any time an admin changes app_name from a different tab; affects the very capability this file was built for).

Fix: Add `{ config: { private: true } }` to the `.channel()` call, mirroring `use-realtime-channel.ts:70`. Also consider moving this listener to call `useRealtimeChannel` directly so the dev-only silence warning catches future regressions; the only reason it stays inline is to call `router.refresh()` instead of invalidating a React Query key.

Note: this is technically out of scope of the iter-5 to iter-7 hardening (which only checked the hooks in `packages/hooks/`), but the edge case is a direct consequence of that hardening pass not enumerating consumers in `apps/web/components/`.

### Nits

#### EC-2 (nit) packages/db/src/errors.ts:23-25 - `reportError` does not isolate a throwing reporter

Edge case: `setErrorReporter(fn)` accepts any function. Default is console-only and cannot throw. Mobile's intended override (`apps/mobile/src/lib/observability/index.ts`) wraps everything in try/catch internally and cannot throw. But once a fork swaps in a real PostHog/Sentry reporter (the documented purpose of this swap point), the reporter CAN throw on init failures, on network errors before queue is set up, or on circular-reference scrubber bugs.

What happens: a throwing reporter bubbles up through `reportError` -> `toAppError` / `toAuthError` / `handleError` -> the calling hook's `catch (err) { throw toAppError(err) }`. Since toAppError now throws BEFORE returning, the mutation `onError` never fires. React Query treats the mutation as still-pending or surfaces the meta-error. Hooks that swallow `onError` lose the original error context. Hooks like `useAuthForm.submit` that catch in user code would see the meta-error message instead of the auth error.

Reproduction sketch: a fork registers `setErrorReporter((e) => Sentry.captureException(e))`. Sentry SDK is not yet flushed/initialized -> `captureException` throws "BUFFER_FULL" or similar -> next failed sign-in shows a generic "BUFFER_FULL" message in the form's `root` error instead of "Invalid email or password."

Likelihood: rare today (default reporter never throws); guaranteed-to-bite on first real PostHog/Sentry integration.

Fix: wrap the `_reporter(error, context)` call in `reportError` with try/catch. Observability MUST be best-effort and never throw into the call site (the mobile observability wrapper already follows this principle internally; the central helper should enforce it for all reporters). One-line change:

```ts
export function reportError(error: unknown, context?: Record<string, unknown>): void {
  try { _reporter(error, context); } catch { /* observability is best-effort */ }
}
```

#### EC-3 (nit) packages/db/src/client.native.ts - `setErrorReporter` swap point never wired in mobile bootstrap

Edge case: `apps/mobile/src/app/_layout.tsx` does NOT call `setErrorReporter(mobileReportError)`. The CHANGELOG entry (`packages/db/src/errors.ts` change in iter-7) explicitly says "once mobile wires its reporter" the SecureStore degradation paths in `client.native.ts:20,27,34` will reach the platform crash reporter. That wiring never happened.

What happens: when `expo-secure-store` fails (corrupted keychain, biometric prompt timeout, keystore replaced after OS upgrade), the failure is logged via `console.error` only and never reaches the eventual mobile observability stack. The user experiences silent session loss; ops has zero signal. The swap point exists; nobody calls it.

Reproduction sketch: corrupt the iOS keychain entry for the app; observe in `expo start` console "[pareto/db] Unexpected error ..." messages; observe in mobile observability (when wired): nothing.

Likelihood: rare (keystore corruption is uncommon); high impact when it does happen.

Fix: in `apps/mobile/src/app/_layout.tsx` `useEffect` (alongside `setupQueryPersistence`/`setupQueryClientBridges`), call `setErrorReporter(mobileReportError)` where `mobileReportError` imports from `@/lib/observability`. Single line. Today's mobile observability is a console shim so the behavior is identical; the wiring matters for Phase 6+ when PostHog RN lands. Worth flagging now because the swap point will silently rot otherwise.

#### EC-4 (nit) packages/hooks/src/use-realtime-profile.ts:73-89 - TOKEN_REFRESHED after rapid SIGNED_OUT can revive a stale-session channel briefly

Edge case: sequence TOKEN_REFRESHED(1) -> setup#1 starts (awaits getClaims) -> SIGNED_OUT (sets signedOut=true, removes channel) -> TOKEN_REFRESHED(2) (resets signedOut=false) -> setup#1 finishes. setup#1 reads the cached/stale userId from getClaims (if the JWT was still in local storage at the time the await resolved) and creates a channel for the OLD user. setup#2 then runs, removes that channel, creates a new one for the new user. Net effect: brief (sub-second) stale-user subscription that an attacker cannot exploit (RLS on `realtime.messages` re-checks via `realtime.topic() = 'user:{uid}:profile'` and the JWT carries the new user). Benign in security terms; consumes one channel slot and emits a no-op cleanup.

What happens: 1 extra channel-create + channel-remove round-trip in the edge case above. No data leak (RLS enforces). No security impact.

Likelihood: rare (requires SIGNED_OUT between two TOKEN_REFRESHED inside the ~50ms getClaims latency window).

Fix: optional. If wanted, also set `signedOut=false` only after verifying current user matches expected. Not blocking; the realtime layer is RLS-protected.

### Pre-existing

#### EC-5 (pre-existing nit) apps/mobile/src/lib/storage/avatar.native.ts:97-120 - access token captured at button-press; not refreshed mid-upload

Edge case: `pickAndUploadAvatar(userId, accessToken)` receives `accessToken` from `useAuth().session.access_token`, captured by the consumer's `useCallback`. If the user picks a large image and the upload takes longer than the remaining JWT TTL, the Authorization header sends an expired token. Supabase Storage returns 401, and `pickAndUploadAvatar` correctly maps that to "Session expired. Please sign in again." However, this is a confusing message: the user IS signed in (the SDK auto-refreshes the token transparently in the background; only this manual fetch missed it).

What happens: occasional 401 after long uploads on slow networks; user retries and it works on the second attempt (with the now-refreshed token). The session was never actually lost. Error message is technically incorrect.

Likelihood: rare (requires near-end-of-TTL token at upload start + slow upload exceeding remaining TTL). Documented context: this is part of DEBT-014 (the mobile bypass of the storage Edge Function); when mobile is rewired through the EF, the EF auto-uses the SDK's current token via `supabase.functions.invoke` which always sends the freshest JWT.

Fix: not in scope for this iter; resolves naturally with DEBT-014. If keeping the manual fetch indefinitely, call `supabase.auth.refreshSession()` immediately before the upload POST and use the returned token, or use the SDK's `supabase.storage.from('avatars').upload(...)` API which handles refresh.

## Surfaces explicitly checked + clean

This is a depth review (iter-8). The following surfaces were specifically probed and found robust:

- **`packages/db/src/errors.ts` allowlist semantics:** `handleError` correctly returns `FALLBACK_MESSAGE` for any non-allowlisted Error message, including the new edge where `err instanceof Error` but `err.message` is a raw PostgrestError string. The `USER_FACING_MESSAGES` set is computed at module load from `ERROR_MESSAGES` + `AUTH_ERROR_MESSAGES`; no race possible.
- **`setErrorReporter(undefined)`:** correctly resets to the default impl per the `??` fallback (line 17-19). No null/undefined crash possible.
- **Mobile auth context (`apps/mobile/src/lib/auth-context.tsx`):** the `initialSessionFiredRef` guard correctly prevents the documented stale-overwrite race between `getSession()` Promise and `onAuthStateChange("INITIAL_SESSION")`. AppState handler uses `sessionRef` to avoid stale closure capture. TOKEN_REFRESHED handling is in the SDK's auto-refresh (started/stopped on AppState change). No async work inside the auth listener (auth-listener-sync-only standard followed).
- **`useRealtimeChannel` cleanup ordering:** SIGNED_OUT removes channel AND nulls the ref, so unmount cleanup does not double-call `removeChannel`. TOKEN_REFRESHED removes-then-resubscribes synchronously; no double-subscribe possible.
- **`useRealtimeProfile` SIGNED_OUT-during-setup race:** the `signedOut` flag short-circuits an in-flight `setup()` after sign-out; the `cancelled` flag short-circuits after unmount. Both paths checked twice (before getClaims, after).
- **`useRealtimeNotifications` ref-counted shared channel:** WeakMap keyed on QueryClient correctly prevents per-consumer channels. SIGNED_OUT correctly nulls `reg.channel` without crashing the count-tracking flow. Last-consumer unmount sets `cancelled=true` so in-flight setup short-circuits.
- **Admin RPC silent failures (deactivate/reactivate/role change):** all four RPCs explicitly RAISE 42501/P0002 on not-found or unauthorized rather than silently UPDATE 0 rows. `update_user_app_role` checks `IF NOT FOUND` after UPDATE and raises. `deactivate_user`/`reactivate_user` first SELECT then mutate, raising "User not found" if missing.
- **Admin mutation cache invalidation (`use-admin-users.ts` web wrapper):** all mutations call `queryClient.invalidateQueries({ queryKey: adminKeys.users() })` on success. The audit-log path correctly skips writing audit rows on `status: "no_change"` (stale UI click on already-deactivated user).
- **PostgREST page_size caps:** `get_admin_users`, `get_admin_audit_logs`, `get_my_notifications`, `get_organization_members` all clamp `p_page_size` to LEAST(input, 100) GREATEST 1. No silent truncation at PostgREST default 1000 because we never approach it.
- **`get_app_settings` / `get_all_legal_pages` (non-paginated):** small tables (app_settings has ~5 keys, legal_pages has terms/privacy). Cannot exceed PostgREST 1000-row default cap in any realistic fork. Not flagged.
- **Realtime admin topics ACL:** SELECT policy on `realtime.messages` correctly gates by topic IN-list AND `is_admin()`. A non-admin who subscribes (with `private: true`) silently receives zero events. Per ADR-0092 this is acceptable presence-leak posture (only confirms topic exists in the IN-list, which is published in source anyway). No enumeration risk beyond the known design.
- **Storage Edge Functions (create/confirm/delete):** rate limiter is per-operation (`storage:create:`, `storage:confirm:`, `storage:delete:`), so a flood of one op cannot exhaust the bucket for siblings. UUID format validation maps to 404 (not 400) so attackers cannot distinguish garbage input from valid-but-unowned UUIDs. Soft-delete-then-storage-remove ordering correctly favors user-visible-correct over orphan-recoverable. `was_idempotent` audit skip correctly avoids duplicate audit rows on re-confirm.
- **Rate limiter cleanup (`_shared/rate-limit.ts`):** hard cap of 10,000 entries with LRU-on-write eviction prevents memory inflation under distinct-key floods. IP extractor fails closed (returns null) when no trusted header present; callers must reject (currently storage EFs use userId-keyed rate limits, not IP-keyed, so this is defense for any future IP-keyed callers).
- **`avatar.native.ts` cancel/empty/over-size paths:** cancel returns `{ok: false, cancelled: true}` so the consumer can branch on cancel-vs-error. Zero-byte file rejected pre-upload. iCloud-optimized photos (fileSize=null) bypass client check with a reported warning; server-side 413 catches the actual oversize.
- **`avatar.native.ts` upload status branches:** 401, 413, 415, 5xx, and fallback all return distinct user-friendly messages. No raw SDK message leaks to UI.
- **`apps/mobile/src/lib/storage/avatar.native.ts` upsert + stable filename:** stable `avatar.{ext}` filename per user + `x-upsert: true` correctly prevents orphan growth; `avatarVersion` cache-bust avoids stale CDN. No path-traversal risk: userId is server-validated UUID; ext is from a hard-coded allowlist.
- **`protect_profile_fields` per-column GUC allowlist (migration 20260516195038):** `SET LOCAL` (transaction-scoped) means a constraint violation during UPDATE auto-clears the GUC via transaction rollback. The explicit `set_config('app.bypass_columns', '', true)` reset before RAISE in `update_user_app_role` is defensive but redundant given LOCAL scope. No cross-function GUC leakage because the trigger function does not UPDATE anything itself (it only calls `realtime.send`), so the bypass cannot escape the originating RPC's intent. Future maintenance contract documented in migration comment.
- **PageData mappers (`.data ?? []` pattern):** every hook that maps RPC envelope data uses `(raw.data ?? []).map(...)` not `raw.data.map(...)`. `useAdminUsers`, `useAdminAuditLogs`, `useNotifications`, `useLegalPages`, `useAppSettings` all follow this. No `.map` on potentially null array.
- **`useProfile` shape validation:** `isProfileRaw` runtime guard prevents a malformed RPC response from corrupting cache. Invalid `theme_preference` falls back to "light" with a console.error (not a throw); UI continues to render.
- **OAuth PKCE flow (mobile):** `signInWithOAuth` correctly relies on the SDK-owned verifier (does not generate its own). Cancel and dismiss correctly return `cancelled: true`. Fragment-vs-query code extraction handles GitHub's `#code=` quirk. No token logging.
- **`useUpdateProfile` null vs undefined semantics:** `firstName === null` -> `p_clear_first_name: true` (clear to NULL); `firstName === undefined` -> `p_clear: false` + value undefined (keep existing); per RPC contract.
- **`useMarkRead` / `useMarkAllRead` optimistic updates:** correct rollback via `onError` context, correct `onSettled` invalidation, and `placeholderData: (prev) => prev` on backing queries prevents UI flicker on cache-miss-driven refetch.
- **`get_admin_audit_logs` cursor pagination edges:** `has_more` derived server-side; `next_cursor` is null on last page. Client uses `Boolean(raw.has_more)` which handles null/undefined defensively. Empty result set returns `{data: [], has_more: false, next_cursor: null}` correctly.
- **CSP/proxy public files vs routes:** out-of-scope for this review (covered by security-reviewer). Spot-checked: no public-route additions in iter-7 diff that would affect edge-case reasoning.

## Notes on what was NOT re-examined

Per the don't-re-litigate instruction:
- ADR-0090 storage refactor + ADR-0092 RLS asymmetry + DEBT-014 mobile avatar EF bypass: not re-flagged.
- 8 iter-7-closed findings: not re-examined.
- Security verdict / RLS policy correctness: deferred to security-reviewer and db-reviewer running in parallel.
