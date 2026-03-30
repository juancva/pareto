# Radix Portal and Slot Gotchas

## Portal + Unmount = removeChild Errors

Radix UI portals (Sheet, Popover, Select) race with React unmount. Symptom: `removeChild` errors in console.

**Fix:** Close portals on unmount (`useEffect(() => () => setOpen(false), [])`). Use ternary + `key` props for mutually exclusive states (never render two portals that swap).

## Button asChild Empty in Server Components

`Button asChild` with `Link` uses `Slot.Root` which renders EMPTY HTML in Server Components (Radix bug: radix-ui/primitives#3542, still in radix-ui@1.4.3).

**Rule:** Any component using `Button asChild` with `Link` MUST be a Client Component (`"use client"`). This includes `not-found.tsx` pages (see `frontend/nextjs-not-found-route-groups`).

`buttonVariants()` alone is not enough: CVA concatenates without twMerge, and Tailwind v4 CSS layer ordering can override in Server Components.

## React Query Cache Collision

Two hooks sharing the same `queryKey` but different `queryFn` cause unpredictable cache behavior.

**Fix:** One canonical `queryFn` per queryKey. Consumer hooks use `select` for transformations.

## SessionStorage Leaking Across Auth

`sessionStorage` persists within a browser tab across login/logout.

**Fix:** Shallow-merge stored values with defaults. Clamp paginated values. Clear filter/pagination state on logout.

## browser-image-compression Hangs on SVGs

`browser-image-compression` rasterizes SVGs to canvas and hangs indefinitely.

**Fix:** Early-return for SVGs in any `compressImage()` utility: check `file.type === 'image/svg+xml'`.
