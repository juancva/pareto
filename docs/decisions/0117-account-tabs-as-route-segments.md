---
ID: ADR-0117
TITLE: Account Tabs as Route Segments (not query params)
AI_CONTEXT: Load when working on Account settings routing, adding a new Account tab, or deciding URL strategy for a settings-style page with tabs. Records why Account moved from ?tab= to /tab route segments, including the deliberate deviation from the pattern standard and the known inconsistency with Admin Settings.
DEPENDENCIES:
  - docs/decisions/0115-area-relative-navigation.md
  - docs/decisions/0116-breadcrumb-omits-area-root.md
TECH: [nextjs]
---

# 0117. Account Tabs as Route Segments

**Date:** 2026-05-31
**Status:** accepted

## Context and Problem Statement

Account settings (Profile / Security / Appearance) started on `?tab=` (nuqs query param),
consistent with Admin Settings (`/admin/settings?tab=general`). Both pages work correctly for
deep-linking (a shared URL with `?tab=security` opens the right section).

The `?tab=` approach has one limitation: the breadcrumb cannot reflect the active tab.
With ADR-0116 in place (breadcrumb omits the area root), `/admin/account` shows `Account`
in the breadcrumb and Profile/Security/Appearance appear only as tab labels inside the page.
There is no way for `buildCrumbs` to know which tab is active from `?tab=` alone (it only
reads the pathname). A user on Security has no breadcrumb that says `Account > Security`.

The feature request was: URL-navigable tabs where the breadcrumb reflects the active tab.

## Considered Options

- **Route segments via `[[...tab]]` (chosen):** `/admin/account/profile`,
  `/admin/account/security`, `/admin/account/appearance`. Bare `/admin/account` redirects
  to `/profile`. `buildCrumbs` sees the path and produces `Account > Profile`. Three shared
  `page.tsx` files become three `[[...tab]]/page.tsx` files (one per area root), same component.

- **Keep `?tab=` and enhance `buildCrumbs`:** pass the full URL (pathname + search) to
  `buildCrumbs` and add a mapping for tab query params. Rejected: `buildCrumbs` would need
  to know about Account-specific query params. Couples a generic breadcrumb function to a
  specific page's URL contract.

- **Keep `?tab=`; skip breadcrumb:** the breadcrumb shows `Account`, tabs are unlabeled in
  the trail. Rejected: user requested breadcrumb context per tab.

## Decision Outcome

**Chosen:** route segments via `[[...tab]]`.

### What was built

1. `ACCOUNT_TABS`, `AccountTab`, `DEFAULT_ACCOUNT_TAB` in `lib/routes.ts` as the SSoT.
2. Three `[[...tab]]/page.tsx` files (admin/portal/legacy twins) that redirect bare paths
   to `/profile` and call `notFound()` for invalid tabs.
3. `AccountSettingsView` accepts `activeTab: AccountTab` and `basePath: string` props
   (was zero-prop); passes them to `AccountTabs`.
4. `AccountTabs` replaced `useQueryState` (nuqs) with `router.push(${basePath}/${tab})`
   in `onValueChange`; tabs are controlled by the `activeTab` prop from the Server Component.
5. `SEGMENT_LABELS` in `lib/navigation/breadcrumbs.ts` extended with `profile`, `security`,
   `appearance` labels (hardcoded for KISS; tab names are stable).
6. `useNavState.accountUrl` now includes `/${DEFAULT_ACCOUNT_TAB}` so the avatar menu lands
   on Profile directly.

### Deviation from standard

`navigation-patterns.md` Pattern 1 recommends route segments for "sections with independent
data requirements or heavy content." Account tabs are lightweight and share data context
(the user's email, etc.). The deviation is deliberate: the driving requirement here is
deep-link + breadcrumb-per-tab, which `?tab=` cannot provide. The standard has been updated
to reflect this clarified condition.

### Known inconsistency with Admin Settings

`/admin/settings` continues to use `?tab=`. Migrating it would be a separate PR with its own
test surface. The inconsistency is acknowledged and tracked here; do not use the current state
of `/admin/settings` as the reference pattern for new settings pages. See "Note" in
`navigation-patterns.md` Pattern 1 URL routing table.

### Consequences

- `/admin/account` and `/portal/account` redirect to `.../profile` (no 200 on bare path).
- Back/forward button works; refreshing a tab stays on that tab.
- Tab URLs are shareable and bookmarkable.
- Breadcrumb shows `Account > Profile`, `Account > Security`, `Account > Appearance`.
- Adding a new tab requires: (1) add to `ACCOUNT_TABS` in `routes.ts`, (2) add a label to
  `SEGMENT_LABELS` in `breadcrumbs.ts`, (3) add a `<TabsContent>` in `AccountTabs`.
  No page files need to change (the `[[...tab]]` pattern validates against `ACCOUNT_TABS`).

## Implementing standard

`agent-os/standards/frontend/navigation-patterns.md` Pattern 1 (URL routing table) documents
the updated guidance. This ADR records the WHY.

## Revisit triggers

1. A future tab needs its own independent data (a heavy async section). At that point,
   consider a proper nested layout instead of the catch-all `[[...tab]]`.
2. `/admin/settings` migration to route segments (deferred follow-up; this ADR tracks the gap).
