# Route Group Index Guard

When creating a route group with child routes, ensure a sibling `page.tsx` exists at the group root.

## Trigger

You just created a `layout.tsx` with child route directories (e.g., `app/legal/layout.tsx` with `app/legal/terms/` and `app/legal/privacy/`), OR you created a new child route inside an existing group.

## Check

Verify that a `page.tsx` exists at the same level as the `layout.tsx`. If missing, surface:

```
[improvement: should-fix] Route group {path} has layout.tsx and child routes but no page.tsx.
Visiting {url} directly will crash. Add a page.tsx that either:
1. Redirects to the default child route (e.g., redirect("/legal/terms"))
2. Renders an index/landing view for the group
```

## Existing pattern

See `apps/web/app/(app)/portal/page.tsx` (redirects to the organization to open).

## Skip when

- Route group has no child route directories (single-page layout)
- `page.tsx` already exists at the group root
- The layout is a root layout (`app/layout.tsx`)
- Route group uses `[...catchAll]` that handles the index case
