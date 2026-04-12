# Turbopack Stale Route Cache

When adding new route files (`page.tsx`) while the Next.js 16 dev server is running, Turbopack's incremental compilation may not pick up new route segments. The dev server returns 404 for routes that have valid `page.tsx` files.

## Fix

1. Stop dev server (Ctrl+C)
2. Delete `.next/` directory: `rm -rf .next`
3. Restart: `pnpm dev`

## Why This Matters

The 404 is indistinguishable from a genuine missing route (HTTP 404 from server). Can waste significant debugging time. The `[...not-found]` catch-all incorrectly matches routes that should have specific pages.

## When It Happens

After creating new route directories or pages while the dev server is running. Most common when adding multiple route segments in a batch.
