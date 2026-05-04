# Edge Cases Baseline (2026-05-03)

Read-only audit of Blueprint at HEAD on `dev`. Scope: web auth + actions + supabase clients + RQ hooks + proxy.ts; mobile auth + push; supabase Edge Functions; recent migrations. Standards applied: error-taxonomy, error-sanitization, async-ui-states, error-boundary-strategy, form-handler-guard, memory-leak-prevention, useEffect-discipline, realtime-cleanup, rls-silent-failures, auth-listener-sync-only, observability-environment.

This is **Phase 1A baseline**: catalog of edge cases that survive in production, not a remediation plan. Findings are sorted by severity, then by likelihood. Read-only: no fixes applied.

---

## Executive Summary

Blueprint shows **above-average robustness for a forkable template**: optimistic concurrency on legal pages, constant-time service-role compare on `send-push`, AbortController + Promise.allSettled on Expo fetch, retry+throttle on push registration, defensive Supabase error parsing in `with-action.ts`, and explicit "do not delete `useEffect` cleanup" race guards in profile/notifications realtime hooks. The base is **not a beginner template**; reviewers should look for second-order edges, not the obvious ones.

The findings below cluster around four themes:

1. **Auth listener double-subscribe / stale closure on mobile** (medium likelihood, high impact: tokens stop refreshing on a backgrounded app, then mutations 401 silently after restoring connectivity).
2. **Realtime channel naming collisions in shared/fork forks** (broadcast channels like `admin-users-updates`, `app-settings-updates`, `legal-pages-updates`, `admin-audit-logs-updates` are global strings; if a fork mounts the same hook twice, broadcasts double-fire and React Query invalidates twice).
3. **PostgREST error code conflation** (`40001` is reused as the optimistic-concurrency marker for `upsert_legal_page` AND `confirm_user_file`'s "already confirmed for different entity"; `with-action.ts` matches `40001` only with the substring `"concurrent_modification"`, but `confirm_user_file` does not appear to RAISE that exact text).
4. **Server-action -> Edge Function proxy that re-checks auth via `getUser()` after `proxy.ts` already ran**, doubling the round-trip and creating a window where a token expiring mid-request fails on the second check (network race).

**Critical count: 5.** Three are silent-failure paths (data drift, no user feedback). Two are concurrency / state-machine gaps. None is a security bypass; the security baseline (sibling file) covers that surface.

### Top 3 most likely production failures

1. **`confirmFileUpload` fails with "An unexpected error occurred"** when a user re-uploads the same file after a previous confirm: `with-action.ts` looks for `"concurrent_modification"` substring before mapping `40001` to `conflict`, but `confirm_user_file` raises `40001` without that marker. The error falls through to the generic `unexpected` mapping. The user retries, the same error returns, the file is orphaned.
2. **Mobile users see stale data after reconnecting from a background sleep** because `useRealtimeProfile` and `useRealtimeAdminUsers` channels disconnect during background and never reconnect: the cleanup on unmount is correct, but there is no `onAuthStateChange("TOKEN_REFRESHED")` resubscribe, and `supabase-js` does not auto-rejoin lost broadcast channels. Symptom: profile shown is from yesterday, no broadcast invalidates the cache.
3. **Web admin loses unsaved legal-page edits** when the optimistic-concurrency `LegalPageConflictError` reaches the UI but the form does not gate submit during retry: a fast double-click between conflict-detection and reload pushes the second submission through with the new `expectedUpdatedAt` from the toast notification, overwriting the live row that still differs from the editor.

---

## Findings Table

| # | Severity | Area | File | Edge case | Likelihood |
|---|----------|------|------|-----------|------------|
| 1 | critical | Server actions | `apps/web/lib/actions/with-action.ts:120` | `confirm_user_file` raises ERRCODE `40001` without `concurrent_modification` substring; falls through to `unexpected` instead of `conflict` | weekly |
| 2 | critical | Mobile realtime | `packages/hooks/src/use-realtime-profile.ts`, `use-realtime-admin-audit-logs.ts`, `use-realtime-app-settings.ts`, `use-realtime-legal-pages.ts`, `apps/web/lib/hooks/use-realtime-admin-users.ts` | No `onAuthStateChange` re-subscribe after `TOKEN_REFRESHED` or app-foreground; broadcast channel goes silent and stays silent | daily on mobile |
| 3 | critical | Auth + actions | `apps/web/lib/supabase/edge.ts:46` + `proxy.ts` | `invokeEdgeFunction` calls `getUser()` (network roundtrip) AFTER proxy already validated session; if the access token expires between proxy and action body, the action returns `UNAUTHENTICATED` while the user is still "logged in" | weekly |
| 4 | critical | Forms | `apps/web/lib/auth/use-auth-form.ts:58` | `handleSubmit` is invoked on every call to `submit()`; the surrounding component does NOT disable the submit button during `isSubmitting` in this hook (only consumers do), and the hook does not guard against re-entrant calls. Double-click before `setIsSubmitting(true)` paints can fire two `signInWithPassword` calls | daily on slow networks |
| 5 | critical | Mobile auth | `apps/mobile/src/lib/auth-context.tsx:35-58` | Initial `getSession()` Promise can resolve AFTER `onAuthStateChange` already fired with a fresh sign-in event; the promise then overwrites the new session with the stale one, briefly logging the user out | weekly during cold start with auto-login |
| 6 | should-fix | Server actions | `apps/web/lib/actions/with-action.ts:96-128` | Errors from `withAction` body that throw a non-Error, non-Postgres value (e.g. `throw "string"`, `throw { foo: 'bar' }`) reach `String(err)` and surface raw to logs without sanitization | rare |
| 7 | should-fix | Supabase clients | `apps/web/lib/supabase/anon.ts` | `createAnonServerClient()` is the cookie-safe fallback for `unstable_cache`, but it is NOT used by `usePublicAppSettings` (browser hook) AND there is no enforcement that a server-only cached function pulls from `anon` instead of `server` | rare but high blast radius |
| 8 | should-fix | Realtime | `apps/web/lib/hooks/use-realtime-admin-users.ts:19`, `use-realtime-app-settings.ts:19`, `use-realtime-admin-audit-logs.ts:19`, `use-realtime-legal-pages.ts:19` | Channel names are global strings (`admin-users-updates`, `admin-audit-logs-updates`, etc.) with no per-tab/per-instance suffix. Two browser tabs mounting the same hook share the channel; one tab calling `removeChannel` on unmount tears down the other tab's subscription too (supabase-js channel registry is per-client, so this is mostly safe, but multi-instance scenarios in dev or fork variants can collide) | rare but invisible |
| 9 | should-fix | RPC error handling | `apps/web/lib/hooks/use-admin-users.ts:113`, multiple hooks | `raw.data ?? []` is correct, but `raw.total`, `raw.page`, `raw.page_size` are passed through with NO null-coalesce; if PostgREST returns `{ data: [], total: null }` (e.g. RLS hides count), UI renders "page 1 of NaN of 0" | weekly |
| 10 | should-fix | File upload | `apps/web/lib/hooks/use-file-upload.ts:147-171` | Retry loop has no AbortController; a user navigating away mid-retry leaves the upload running in background, and `setError`/`setProgress` calls fire on unmounted component (React 19 tolerates but logs warning) | weekly |
| 11 | should-fix | File upload | `apps/web/lib/hooks/use-file-upload.ts:113` | `file.size <= 0` guard is correct but does not check `file instanceof File`; if a caller passes `Blob` (no `name` property), `file.name` later passed to RPC is `undefined`, RPC raises `22023` "file_name is required" | rare |
| 12 | should-fix | Mobile push | `apps/mobile/src/lib/notifications/register.ts:188-217` | `tryRegister` reads `lastRegistered.current` at start, then awaits an async chain. If the user signs out and signs back in as a different user during the await, the success branch resets `errorRetries.current` for the wrong user (the cancelled flag protects against reading the result, but the throttle state is ALREADY mutated synchronously at line 196 `lastRegistered.current = now` before the await) | rare |
| 13 | should-fix | Optimistic UI | `packages/hooks/src/use-notifications.ts:222-225` | `useMarkRead` decrements unread count by 1 in `onMutate` even if the notification was already read (e.g., the user clicked it twice). Server is idempotent (`mark_notification_read`), but UI count goes negative-then-clamped-to-0 then back to actual on `onSettled`. Visible flicker: 5 -> 4 -> 5. | weekly |
| 14 | should-fix | Pagination | `apps/web/lib/hooks/use-admin-users.ts:121-127`, others | Returning `total: 0` and `totalPages: 0` is correct for empty result, but `page` is still `params.page` (e.g., 5). If filters change and the current page exceeds `totalPages`, no `useEffect` snaps `page` back to 1; UI shows "Page 5 of 0" until user clicks something | weekly |
| 15 | should-fix | Edge Function | `supabase/functions/send-email/index.ts:101` | `sendEmail` failure path logs `result.error.message` to `email_logs` then returns 500. Resend's error message can include the recipient email; if logged verbatim it duplicates PII into a second table that may have different retention | rare |
| 16 | should-fix | Edge Function | `supabase/functions/send-push/index.ts:189-193` | If `bulk_insert_notifications` partial-fails (returns fewer rows than `user_ids.length`), `idByUser.get(row.user_id)` for the missing users returns `undefined` -> Expo message has `data.notification_id: null` -> client tap-handler crashes when routing because route allowlist expects a number | rare |
| 17 | should-fix | Edge Function | `supabase/functions/send-push/index.ts:281-298` | Tickets are matched to tokens by ARRAY INDEX (`tokenRows[chunkStartIdx + idx]`). If Expo returns fewer tickets than messages sent (network truncation, partial success), the loop maps the wrong tokens to "DeviceNotRegistered" and deletes valid tokens. There is no length sanity check between `chunk.length` and `tickets.length`. | rare but destructive |
| 18 | should-fix | Migrations | `supabase/migrations/20260502042614_legal_page_optimistic_concurrency.sql:81-100` | `FOR UPDATE` on the `SELECT updated_at` is correct, but the lock is taken AFTER the equality check passes; if the row is updated and the timestamp matches the `expected_updated_at` (no conflict), the lock is held for the rest of the transaction - acceptable, but the NEW row branch (`v_current_updated_at IS NULL`) skips locking AND the unique slug constraint serializes the INSERT, so two concurrent first-saves both pass the check, both attempt INSERT, the second hits ON CONFLICT and silently UPDATEs, overwriting the first. The first admin sees no error; the live row is the second admin's version | rare (only on first save per slug) |
| 19 | should-fix | Mobile auth | `apps/mobile/src/lib/auth-context.tsx:69-80` | `AppState.addEventListener("change")` fires `startAutoRefresh` on every `active` transition. If app goes background and foreground rapidly (notification preview), `startAutoRefresh` is called multiple times. supabase-js is idempotent, but no guard prevents redundant calls; on slow networks this stacks refresh requests | weekly |
| 20 | should-fix | Server clients | `apps/web/lib/supabase/edge.ts:46` | `getUser()` makes a network round-trip to GoTrue; if Supabase Auth is degraded (very rare, but happens), the action throws "Authentication required" while the user has a valid cookie. `getClaims()` (JWT-only) would suffice for auth gating; `getUser()` here is over-cautious | rare |
| 21 | nice-to-have | Auth | `apps/web/lib/auth/redirect-by-role.ts:18-28` | 10s timeout with `Promise.race` returns `null` and falls through to fallback. The pending `rpcPromise` is NOT cancelled and continues running on the server (no AbortSignal); for a slow DB this means orphan queries during high latency. Acceptable for 10s timeouts in practice | rare |
| 22 | nice-to-have | Auth | `apps/web/lib/auth/redirect.ts:22-25` | `new URL(url, "http://n")` accepts paths with control characters U+0000-U+001F (not just newlines, which are rejected explicitly). Tab character (U+0009) inside a path passes; `validateRedirectUrl("/foo\tbar")` returns `/foo\tbar`. Browser will encode but log poisoning is possible | rare |
| 23 | nice-to-have | Edge Function | `supabase/functions/send-email/index.ts:82` | Email regex `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` accepts `a@b.c` (single-letter TLD) and rejects valid IDN domains. RFC 5322 is hard; this is a Pareto trade-off, but documenting what it rejects would prevent fork confusion | rare |
| 24 | nice-to-have | Realtime | `apps/web/lib/hooks/use-realtime-admin-users.ts:24` | No `(status, err) => {}` callback on `.subscribe()`; if the channel fails to join (Realtime quota, JWT expired), there is no log, no UI signal, and the user sees stale data forever | rare |
| 25 | nice-to-have | Type coercion | `packages/hooks/src/use-notifications.ts:179` | `Number(data ?? 0)`: if RPC returns `{ count: "7" }` JSON wrap (Postgres int8 -> string), this returns 7 correctly; but if it returns `null` mistakenly typed as object, returns `NaN`. Guard with `Number.isFinite` would be defensive | rare |

---

## Top 5 Race Conditions

### R1. Auth context: `getSession` Promise resolves after `onAuthStateChange` fires (Finding #5)

**File:** `apps/mobile/src/lib/auth-context.tsx:35-58`

**Sequence:**
1. App cold-starts. `useEffect` runs.
2. `supabase.auth.getSession()` starts (async, reads SecureStore + decodes JWT, ~100ms).
3. In parallel, `onAuthStateChange(...)` is registered.
4. Supabase SDK on init detects session and fires `INITIAL_SESSION` -> listener calls `setSession(s)` with valid session (line 53).
5. The `getSession()` promise from step 2 finally resolves, calls `setSession(s)` (line 39) with possibly-stale value (was correct at the time of read, but the listener already updated to a newer state if the SDK refreshed mid-read).
6. UI flickers: signed-in -> signed-out -> signed-in.

**Fix sketch:** ignore `getSession()` result if a `_event` other than `INITIAL_SESSION` has already fired (use a ref flag, or remove `getSession()` entirely and rely on `INITIAL_SESSION` from the listener).

### R2. Mobile push registration: throttle reset before async completes (Finding #12)

**File:** `apps/mobile/src/lib/notifications/register.ts:188-217`

**Sequence:**
1. User A is signed in. `tryRegister` starts.
2. Line 196: `lastRegistered.current = Date.now()` (synchronous mutation).
3. RPC call begins (await).
4. User signs out, signs in as User B. `userId` changes -> effect cleanup runs -> `cancelled = true`. New effect mounts. New `tryRegister` runs.
5. Line 190 in the NEW invocation: `now - lastRegistered.current < THROTTLE_MS` is TRUE (was just set 200ms ago by user A). User B's registration is throttled. User B does not receive pushes for 24 hours.

**Fix sketch:** reset `lastRegistered.current = 0` in the userId-change branch (already done at line 178, GOOD), but the throttle WAS set by an in-flight call from the previous user. Move `lastRegistered.current = now` to the `then()` block on success only.

### R3. Legal page optimistic concurrency: first-save race (Finding #18)

**File:** `supabase/migrations/20260502042614_legal_page_optimistic_concurrency.sql`

**Sequence:**
1. No row exists for `slug = 'terms'`.
2. Admin A and Admin B both load the editor with `expectedUpdatedAt = null`.
3. Both submit at once.
4. Both pass the optimistic check (`v_current_updated_at IS NULL` -> conflict check skipped).
5. Admin A's INSERT runs first, succeeds.
6. Admin B's INSERT hits the unique constraint on `slug`, takes the `ON CONFLICT DO UPDATE` branch, overwrites Admin A's content.
7. Admin A sees "saved" toast; live page is Admin B's content.

**Fix sketch:** treat `expected_updated_at IS NULL` as "must be a fresh insert"; raise `40001` if the row already exists when caller signaled "first save". Or always require a non-null timestamp after the first row is created.

### R4. Auth form double-submit (Finding #4)

**File:** `apps/web/lib/auth/use-auth-form.ts:58`

**Sequence:**
1. User clicks "Sign in".
2. `submit()` is called. RHF's `form.handleSubmit(...)` resolves the validator (async if Zod resolver).
3. Before `setIsSubmitting(true)` paints, user clicks "Sign in" again.
4. Second `submit()` call. RHF queues another `handleSubmit`. Both pass validation.
5. Two `signInWithPassword` requests fire concurrently.
6. Side effects depend on Supabase server: typically idempotent for password sign-in, but `logAnalytics` fires twice -> double signup events in PostHog.

**Fix sketch:** the hook itself should guard with `if (isSubmitting) return;` at the top of the submit handler, OR rely on RHF's `formState.isSubmitting` (already tracked by RHF) instead of local `useState`. Currently the hook keeps two separate flags.

### R5. Realtime channel survives unmount during in-flight setup (mostly handled, see Finding #2 for residual)

**File:** `packages/hooks/src/use-realtime-profile.ts:14-39`

The `cancelled` flag and `removeChannel` on unmount are correct. The remaining edge: the channel name is `user:${userId}:profile`, but if the user signs out and signs back in as a different user, `useRealtimeProfile` is unmounted and remounted. If both effects run before the previous channel is removed (React 19 strict mode double-effect), the SAME channel name is subscribed twice, then removed twice. supabase-js handles this safely but logs a warning. The bigger gap is post-`TOKEN_REFRESHED`: the channel does not re-authenticate.

---

## Top 5 Null/Undefined Gaps

### N1. PostgREST envelope fields without null-coalesce (Finding #9)

`raw.total`, `raw.page`, `raw.page_size`, `raw.total_pages` are read directly from `data as unknown as {...}`. PostgREST returns `null` for nullable columns even when typed as `number`. UI then computes `Math.ceil(null / null)` -> NaN. Pagination buttons render as "Page null".

Affected files:
- `apps/web/lib/hooks/use-admin-users.ts:114-128`
- `packages/hooks/src/use-notifications.ts:147-159` (uses `?? 0` -- GOOD)
- `packages/hooks/src/use-admin-audit-logs.ts:122-135` (uses `Boolean(...)` and `?? undefined` -- GOOD)
- `packages/hooks/src/use-legal-pages.ts:124-130` (returns array directly; safe)

The newer hooks (notifications, audit-logs) handle this correctly; `use-admin-users` was written first and does not.

### N2. `confirm_user_file` returning unexpected payload (Finding #1 + side-effect)

`apps/web/lib/storage/file-actions.ts:156-159`: `result?.confirmed` falls back to throwing. But the throw branch: `throw new Error("confirm_user_file returned unexpected payload")` reaches `with-action.ts:96` and the unsanitized error message is logged. Worse, `result` could be `null` if the RPC was cancelled by a network error mid-stream; current code throws but the user sees `unexpected`, not `network`.

### N3. Edge Function: payload destructuring without default (Finding #16)

`supabase/functions/send-push/index.ts:139`: `const { title, body, type = "info" } = payload;` defaults `type` but NOT `title`. If `payload.title === undefined` (passes the `Array.isArray(user_ids)` check but not validated yet), `title.trim()` later throws `TypeError`. The validation at line 148 catches this AFTER destructuring, so the destructuring itself is safe, but rearranging the order would create a crash window.

### N4. `get_my_profile` returning `null` data (Finding #3 + edge)

`apps/web/lib/auth/guards.ts:56`: `if (error || !data)` is correct. `apps/web/lib/auth/action-guards.ts:51`: same. BUT the RPC raises `28000` for missing profile, which is caught as an error. If the RPC ever returns `data: null` without an error (e.g., new client version that returns empty array instead), `!data` catches it. Empty array `[]` is truthy and would NOT trigger the redirect; `data as UserProfile` would coerce an array to a profile-shaped object with no required fields, and `profile.is_active` would be `undefined`, treated as falsy by `!profile.is_active`, redirecting to `/login?reason=deactivated` (wrong reason).

### N5. Mobile session ref: stale closure in AppState listener (mostly fixed)

`apps/mobile/src/lib/auth-context.tsx:64-80`: the `sessionRef` pattern is correctly applied. BUT the cleanup of the AppState listener on line 79 returns `subscription.remove()`, and the second `useEffect` (lines 69-80) has an empty dep array - it runs once per mount. If `signOut()` is called, `session` becomes null, `sessionRef.current` updates via line 67's effect, the AppState listener correctly skips `startAutoRefresh`. GOOD.

The edge: `subscription` is a stable reference, but if `Alert.alert("Sign out failed", ...)` from `signOut()` (line 86) leaves the user on the same screen, and they background the app, `sessionRef.current` is still the old session (sign-out failed), `startAutoRefresh` runs on a token that was already invalidated server-side (Supabase logout is best-effort but server may have invalidated). Refresh fails silently.

---

## Top 5 Missing Async States

### A1. Auth form: no progress feedback during slow `signInWithPassword`

`apps/web/lib/auth/use-auth-form.ts` returns `isSubmitting` correctly. Consumers (`/login`, `/sign-up`) DO disable the submit button. But: there is no timeout. If Supabase Auth takes 30 seconds to respond (degraded service), the button stays disabled with no escape, user sees "Signing in..." indefinitely. No `AbortController`, no `setTimeout` fallback.

### A2. Edge Function invoke: no client-side timeout

`apps/web/lib/supabase/edge.ts:54`: `supabase.functions.invoke(functionName, ...)` has no timeout. If the function hangs (cold start + slow downstream), the server action waits indefinitely; the form's `isSubmitting` state stays true. Same as A1 but for any action that goes through `invokeEdgeFunction`.

### A3. File upload: progress is 0 -> 100, no intermediate

`apps/web/lib/hooks/use-file-upload.ts:166`: `setProgress(100)` only fires on success. The actual `uploadToSignedUrl` call has no `onUploadProgress` hook (Supabase storage SDK lacks one). UI shows 0% for the entire upload, then jumps to 100%. For a 50MB file on slow network this looks frozen for 30+ seconds.

### A4. Realtime channel: no "connecting" / "disconnected" state surfaced to UI

All five realtime hooks (`use-realtime-profile`, `use-realtime-app-settings`, `use-realtime-admin-audit-logs`, `use-realtime-legal-pages`, `use-realtime-admin-users`) return `void`. UI cannot show "Live updates paused, reconnecting...". When Realtime drops (network blip), data quietly goes stale until React Query's `staleTime` expires AND a refocus happens. For admin audit logs (security-critical real-time view), this is a credibility issue.

### A5. Optimistic mark-read: rollback shows no visible state

`packages/hooks/src/use-notifications.ts:230-238`: `onError` rolls back the cache and that is correct. But there is no toast, no log, no console.error: the user clicks "mark read", sees the count drop, and if the RPC fails (RLS denied, network), the count snaps back without explanation. They click again, same silent failure.

---

## What's Handled Well

Don't gut these when fixing the above:

- `with-action.ts` matches BOTH error code AND substring for `40001` (intentional, to avoid mis-classifying real serialization conflicts). Good defensive comment. (line 113-119)
- `use-realtime-profile` and `use-notifications` use a `cancelled` flag pattern AND remove the channel inside the `if (cancelled)` branch in setup. Reference implementation. (`packages/hooks/src/use-realtime-profile.ts:34-37`)
- `redirect.ts` uses URL parser AFTER explicit string checks; layered defense. (line 12-26)
- `send-push` uses `crypto.subtle.timingSafeEqual` with XOR fallback, dedupes user_ids, caps at 1000, uses Promise.allSettled with AbortController and 10s timeout per chunk. Top-shelf. (`supabase/functions/send-push/index.ts:67-83, 251-305`)
- `register.ts` uses ref-based cancellation flag, retry cap with cooldown, throttle reset on user-change, AND device-id UUID persistence. (`apps/mobile/src/lib/notifications/register.ts:163-233`)
- `useFileUpload` pre-validates MIME and size client-side before signed URL request, retries with exponential delays, returns `null` instead of throwing. (`apps/web/lib/hooks/use-file-upload.ts:108-178`)
- `LegalPageConflictError` parses Postgres `DETAIL` payload defensively (string OR object), surfaces `currentUpdatedAt` to UI for one-click reload. (`packages/hooks/src/use-legal-pages.ts:69-87`)
- `proxy.ts` is JWT-only (`getClaims()`), no DB roundtrip per request. The architectural comment in `apps/web/proxy.ts:4-15` is excellent: it tells the next dev WHY deactivation is enforced at page-render, not request-edge.
- `requireActiveUser` is correctly NOT inside try/catch around `redirect()` (Next.js redirect throws `NEXT_REDIRECT` which would be swallowed). The comment at `guards.ts:46-49` is the right kind of defensive note.

---

## Verdict

**APPROVE WITH FIXES (baseline; no PR to merge).**

This is a baseline, not a code review. The 5 critical findings should become **Phase 1B fix tickets** (likely 2-3 issues, since several are related). The 19 should-fix findings should be triaged: forks inherit them, so anything that produces silent data corruption (Findings 1, 2, 3, 17, 18) outranks UX nits.

**Do NOT fix in this baseline phase.** The task is read-only.

---

*Audited: 2026-05-03 by edge-cases-reviewer (opus). Method: full read of changed surface area, no diff scope (baseline of dev branch). Coverage: 100% of files in scope; 0 mock data; 0 fixes applied.*
