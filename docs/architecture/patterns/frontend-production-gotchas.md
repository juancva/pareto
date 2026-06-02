---
TITLE: Frontend Production Gotchas
AI_CONTEXT: Load when debugging unexpected frontend behavior, especially around caching, auth state, or image processing
DEPENDENCIES:
  - ../technical-inventory/functions.md
TECH: [nextjs, react-query]
STATUS: active
---

# Frontend production gotchas

Production-tested issues from medprosshare (React + Supabase, 2025-2026). Each gotcha includes the root cause, symptoms, and fix.

## 1. React Query cache collision

**Root cause:** Two hooks share the same `queryKey` but use different `queryFn` implementations. Example: `useDownloads` and `useCart` both using `['library', userId]`.

**Symptoms:** Invalidation affects both hooks randomly. Data from one hook appears in the other. Stale data persists after mutations.

**Fix:** One canonical `queryFn` per queryKey. Consumer hooks derive their data using `select` for transformations. Never duplicate queryKeys across hooks.

**Detection:** If two hooks fetch different data but invalidation seems to affect both randomly, check for shared queryKeys.

## 2. SessionStorage leaking across auth sessions

**Root cause:** `sessionStorage` persists within a browser tab across login/logout cycles. Filter state (pagination page, search term, sort order) from User A leaks to User B when they log in on the same tab.

**Symptoms:** A newly logged-in user sees stale filter/search/pagination state from the previous session.

**Fix:**
- `useFilterPersistence` (or equivalent) must shallow-merge stored values with defaults: `{ ...defaults, ...stored }`
- Clamp paginated values to valid bounds on every restore (prevents page 5 of a 2-page result set)
- Clear filter/pagination state on logout via `sessionStorage.clear()` or targeted removal of known keys

## 3. browser-image-compression hangs on SVGs

**Root cause:** The `browser-image-compression` library tries to rasterize SVGs to a canvas element and hangs indefinitely. No timeout, no error thrown.

**Symptoms:** Upload flow freezes when a user selects an SVG file. No error in console. The Promise never resolves.

**Fix:** Early-return for SVGs in any `compressImage()` utility:

```ts
if (file.type === "image/svg+xml" || file.name.endsWith(".svg")) {
  return file; // Skip compression, SVGs are already small vectors
}
```

## 4. HydrationBoundary does not fix mismatches for client components inside a streamed Suspense boundary

**Root cause:** `HydrationBoundary` warms the React Query cache on the client, but it does NOT control what the server renders inside a `<Suspense>` boundary. A client component that conditionally renders different root elements based on `useQuery` loading state (e.g., skeleton vs. form) produces different markup in SSR vs. the first client render, because the RSC prefetch cache does not reliably reach the nested client component during streamed SSR. The client's first render uses the warm cache (form), while the server rendered the skeleton — hydration mismatch.

**Trigger:** Any client component that renders different root-level elements (`<Skeleton>` vs. `<Form>`, `<Loading>` vs. `<Content>`) depending on React Query `isLoading` state, when mounted inside a `<Suspense>` boundary.

**Symptoms:** React hydration warning in the console: "Hydration failed because the initial UI does not match what was rendered on the server." The form flickers or briefly shows mismatched markup on first paint.

**Fix:** Add a `mounted` gate to the client component:

```tsx
// In profile-form.tsx (or any client component with conditional root elements)
const [mounted, setMounted] = useState(false);
useEffect(() => { setMounted(true); }, []);

if (!mounted || isLoading) return <ProfileFormSkeleton />;
return <ActualForm />;
```

This makes server and client first renders deterministically identical (both render the skeleton), then upgrades to the real content after hydration. Keep `HydrationBoundary` in the RSC wrapper — it still warms the cache so the form appears almost immediately after mount.

**Pattern precedent:** `appearance-settings.tsx` uses the same `mounted` gate for the same reason.

**Both needed:** `HydrationBoundary` (warms cache, prevents skeleton flash post-mount) + `mounted` gate (prevents the mismatch itself). Neither alone is sufficient.

**Reference:** `apps/web/components/account/profile-form.tsx`, `apps/web/components/account/account-settings-view.tsx`. ADR: none (pattern-level fix, not an architectural decision).

*Last updated: 2026-05-31*
