# Mobile (Expo / React Native)

> Cross-links: monorepo workspace/turbo -> reference/monorepo-conventions.md | web shadcn UI -> reference/frontend-ui.md | data-fetching factory/queryOptions -> reference/data-fetching.md

> **Scope (avoid drift):** this file is ONLY the Pareto-specific mechanism (cross-platform parity, package dep matrix, Supabase auth wiring, push via Edge Function, env). Generic Expo/RN HOW lives in the auto-invoked skills and is NOT duplicated here: `building-native-ui` (UI/navigation/animations), `react-native-best-practices` + `react-native-guidelines` (perf/FPS/lists/memory), `native-data-fetching` (fetch/React Query/offline), `expo-tailwind-setup` (NativeWind setup), `native-auth-flow` (auth scaffold). When generic RN advice and this file disagree, the pack wins; this file wins only on the Pareto-specific rows below.

---

## Source layout

All mobile source lives under `apps/mobile/src/`. Three configs must be aligned:

```ts
// tsconfig.json, paths
"@/*": ["./src/*"],  "@/assets/*": ["./assets/*"]

// tailwind.config.ts, content glob must cover src/
content: ["./src/**/*.{ts,tsx}"]  // BAD: ./app/**/* misses src/components/

// metro.config.js, NativeWind CSS entry
withNativeWind(config, { input: "./src/global.css" })
```

Missing any one causes NativeWind to silently purge classes or imports to fail.

---

## Expo Router patterns

Route groups mirror the web structure:

```
src/app/
├── (auth)/_layout.tsx   # Stack, no header
├── (app)/_layout.tsx    # Tabs + auth guard
│   └── (tabs)/
└── +not-found.tsx
```

Rules:
- Every route group needs a `_layout.tsx` with a navigator type (Stack or Tabs).
- Auth guard lives in `(app)/_layout.tsx` via `<Redirect>`, never in individual screens.
- Use `Tabs` (bottom) for main navigation; mobile has no sidebar.
- Tab icons use `lucide-react-native` (matches web `lucide-react`).
- Enable typed routes: `"experiments": { "typedRoutes": true }` in `app.json`.
- `+not-found.tsx` at app root for 404 fallback.
- Screen options (title, presentation, headerShown) belong in layout files, not screens.
- `router` from `expo-router` for programmatic navigation; never RN `navigation.navigate`.

---

## Auth flow (3-part pattern, all required)

```ts
// Part 1: hydrate from SecureStore on mount
supabase.auth
  .getSession()
  .then(({ data: { session: s } }) => setSession(s))
  .catch(() => setSession(null))
  .finally(() => setIsLoading(false));

// Part 2: live listener, SYNC ONLY, never async inside
const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
  setSession(s); // sync only, no await, no fetch
});
// cleanup: return () => subscription.unsubscribe()

// Part 3: AppState token refresh
AppState.addEventListener("change", (state) => {
  if (!session) return;
  state === "active"
    ? supabase.auth.startAutoRefresh()
    : supabase.auth.stopAutoRefresh();
});
```

BAD: `async` inside `onAuthStateChange` causes race conditions.

AuthGate in root layout:

```tsx
function AuthGate() {
  const { session, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    const inAuth = segments[0] === "(auth)";
    if (!session && !inAuth) router.replace("/(auth)/login");
    else if (session && inAuth) router.replace("/(app)");
    SplashScreen.hideAsync(); // AFTER navigation decision
  }, [session, isLoading, segments, router]);

  if (isLoading) return null; // keep native splash visible
  return <Slot />;
}
```

Provider order: `QueryClientProvider` > `AuthProvider` > `AuthGate`.

Rules:
- All three parts (getSession + onAuthStateChange + AppState) required together.
- Return `null` while loading; never a spinner (native splash screen provides UX).
- `SplashScreen.hideAsync()` only AFTER the navigation decision.
- Tokens in `expo-secure-store`; ❌ NEVER `AsyncStorage` for sensitive data.
- PKCE for OAuth flows via `expo-auth-session` + `expo-web-browser`.

---

## NativeWind conventions

```tsx
// GOOD: className drives tokens
<View className="bg-background p-4 dark:bg-background" />

// BAD: StyleSheet.create bypasses token system
const styles = StyleSheet.create({ container: { backgroundColor: '#fff' } })
```

- `darkMode:"class"` is a silent no-op in RN (no DOM). Omit it; drive dark theme via `useColorScheme()` and tokens in `packages/config/tailwind/tokens.ts`.
- `ios:` / `android:` prefixes only when platforms need different values.
- Import tokens from `@repo/config/tailwind/tokens`; never hardcode hex.
- NativeWind v4: no CSS runtime vars; set `tokens.light.*` as static; use `dark:` per component.

---

## UI component order (mobile)

`react-native-reusables` → Expo built-ins → custom. Copy primitives into `apps/mobile/src/components/ui/`; treat as read-only (same policy as shadcn on web).

Component rules:
- `FlatList` (not `ScrollView` + `.map()`) for lists with 10+ items.
- `expo-image` over RN `Image` (caching, placeholder).
- `Pressable` over `TouchableOpacity` (better a11y, ripple).
- `SafeAreaView` on every top-level screen.
- `KeyboardAvoidingView` on every form screen.
- `accessibilityRole` + `accessibilityLabel` on every interactive element.
- Touch targets 44pt minimum (`min-h-11 min-w-11` on icon buttons). ⚠️ WCAG 2.5.8.

---

## Performance

Generic RN perf (FPS, TTI, lists, memory, re-renders, Hermes) lives in the `react-native-best-practices` skill (auto-invoked). Do not duplicate it here. Only the always-true baseline: dispose every subscription/timer in cleanup (a leak here is a Critical review finding, see severity table below).

---

## Cross-platform parity (ADR-0089)

Web-first order. Skipping steps creates drift.

```
1. DB migration (RPC + RLS)        -> supabase/migrations/
2. Type generation                 -> pnpm supabase:gen:types
3. Validator (Zod)                 -> packages/validators/src/
4. Hook (TanStack Query)           -> packages/hooks/src/       ← shared by BOTH surfaces
5. Web UI                          -> apps/web/components/ + apps/web/app/
6. Mobile UI                       -> apps/mobile/src/components/ + apps/mobile/src/app/
```

❌ Anti-patterns (flag on review):
- Hook created in `apps/web/hooks/` or `apps/mobile/src/hooks/` instead of `packages/hooks/`.
- Validator duplicated in both apps instead of `packages/validators/`.
- `supabase.from()` / `supabase.rpc()` called directly from a screen (must go through entity hook).
- `"use server"` for logic mobile will also need (Vercel-only, blocks parity).
- Import from `packages/ui/` (stub only per ADR-0060; tokens are the SSoT, not components).

Platform-split files require a shared base interface:

```ts
// packages/db/client.ts, base interface
export interface SupabaseClientFactory { createClient(): SupabaseClient }
// packages/db/client.web.ts + client.native.ts, implementations
```

Split files live in `packages/` or `lib/`; never in `components/` directories.

---

## Package dependency matrix

| Package | Allowed | Forbidden |
|---|---|---|
| `packages/config` | none (zero runtime) | any runtime |
| `packages/types` | none (zero runtime) | any runtime |
| `packages/validators` | `zod` (v4) | platform deps |
| `packages/utils` | `clsx`, `tailwind-merge` | platform deps |
| `packages/db` | `@supabase/supabase-js` direct | `next`, `react-native` |
| `packages/hooks` | `@tanstack/react-query`, `@repo/db`, `@repo/types`, `@repo/utils` | `next`, `react-native` |

❌ Forbidden in any `packages/*`: `next`, `next-themes`, `@supabase/ssr` (direct), `posthog-*`, `expo-*` (direct), `react-dom`, `react-native`, `nuqs`, `@radix-ui/*`.

Platform adapters go as optional `peerDependencies` (`@supabase/ssr` web-only, `expo-secure-store` mobile-only). Never install optional peers as `devDependencies` in the package itself.

---

## Env vars

- Mobile: `EXPO_PUBLIC_*` prefix. ❌ NEVER `NEXT_PUBLIC_*` in mobile code.
- After changing `apps/web/.env.local`, run `pnpm sync-env:mobile` (ADR-0061).
- Validate at startup with plain Zod `safeParse` + throw; import as side-effect in root layout.
- `packages/ui` stub intentional (ADR-0060): tokens unify via `packages/config/tailwind/tokens.ts`.

---

## Offline sync

```ts
// apps/mobile/src/lib/query-client.ts, wire ONCE at app startup
NetInfo.addEventListener((state) => {
  onlineManager.setOnline(state.isConnected ?? true);
});
AppState.addEventListener("change", (status) => {
  focusManager.setFocused(status === "active");
});

// Cache persistence with MMKV (preferred over AsyncStorage: sync, 10x faster)
persistQueryClient({ queryClient, persister, maxAge: 1000 * 60 * 60 * 24 }); // 24h max
```

Optimistic mutations must implement `onError` rollback:

```ts
useMutation({
  onMutate: async (newItem) => {
    await queryClient.cancelQueries({ queryKey: ["items"] });
    const previous = queryClient.getQueryData(["items"]);
    queryClient.setQueryData(["items"], (old) => [...old, newItem]);
    return { previous };
  },
  onError: (_err, _newItem, context) => {
    queryClient.setQueryData(["items"], context?.previous); // rollback
  },
  onSettled: () => queryClient.invalidateQueries({ queryKey: ["items"] }),
});
```

---

## Push notifications (Expo + Supabase)

```ts
// GOOD: token stored server-side via upsert; sends go through Edge Function
await supabase.from("push_tokens").upsert(
  { user_id, token, platform, device_id },
  { onConflict: "user_id,device_id" }
);
// From server context only:
await supabase.functions.invoke("send-push", {
  body: { user_ids: [userId], title, body,
          idempotency_key: crypto.randomUUID() }, // required
});

// BAD: calling Expo Push API directly from the client
await fetch("https://exp.host/--/api/v2/push/send", { body: JSON.stringify({ to: token }) });
```

Rules:
- ❌ Never expose push tokens to the client or call `send-push` from client code.
- `idempotency_key` required on every `send-push` call; use `crypto.randomUUID()` at call site.
- Fetch only active tokens (`revoked_at IS NULL`); revoke via `UPDATE`, not `DELETE`.
- Skip registration in simulator (`if (!Device.isDevice) return`).
- `expo-notifications` requires Dev Client build; will not work in Expo Go.
- Rate limit: 1 push per user per 60s for the same `data.type` (enforced in Edge Function).

---

## Mobile review severity reference

| Severity | Examples |
|---|---|
| ❌ Critical | Token in `AsyncStorage`, `"use server"` in mobile, `NEXT_PUBLIC_` prefix in mobile, memory leak (undisposed subscription) |
| ⚠️ Should-fix | `StyleSheet.create` in new code, missing `KeyboardAvoidingView`, `ScrollView + .map()` for dynamic list, missing error/empty state |
| Nit | Missing `accessibilityHint` on clear button, minor perf opportunity |

---

## See also

- `./monorepo-conventions.md` (parity flow, platform split rules, dep matrix)
- ADR-0060 (`packages/ui` stub), ADR-0061 (env sync), ADR-0089 (cross-platform parity)
- reference/data-fetching.md (queryOptions factory, HydrationBoundary, entity hook)
- reference/monorepo-conventions.md (workspace structure, turbo pipeline)
