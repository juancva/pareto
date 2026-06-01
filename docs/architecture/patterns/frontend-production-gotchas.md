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

*Last updated: 2026-03-24*
