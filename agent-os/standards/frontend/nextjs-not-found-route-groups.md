# Next.js not-found in Route Groups

`app/(group)/not-found.tsx` does NOT activate passively for unmatched URLs. Only root `app/not-found.tsx` handles passive 404s.

## Pattern

Every route group with an async layout needs a catch-all:

```
app/(app)/[...not-found]/page.tsx   → calls notFound()
app/(app)/not-found.tsx             → renders 404 UI inside group layout
```

The catch-all page is ~5 lines: just calls `notFound()`. The group's `not-found.tsx` renders the actual 404 UI within the group's layout (sidebar, auth guard, etc.).

## Why

Without the catch-all, unmatched URLs in a route group with an async server layout (e.g., `await requireActiveUser()`) cause Turbopack to send a corrupted response ("This page isn't working, localhost sent an invalid response").

## Rules

- Root `app/not-found.tsx` handles public/unauthenticated 404s (no sidebar)
- Group `not-found.tsx` handles scoped 404s within the group layout
- Both need `"use client"` if using `Button asChild` with `Link` (Radix Slot bug, see `frontend/radix-portal-gotchas`)
